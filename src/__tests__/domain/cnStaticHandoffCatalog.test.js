import { describe, expect, it } from 'vitest';
import roster from '../../data/cn3217420PlanningCatalog.json';
import { CN_STATIC_HANDOFF_CATALOG, buildCnStaticHandoffGuide,
  lookupCnStaticActionBestCutoffMs, lookupCnStaticCompoundHandoffEntry, lookupCnStaticDerivationWindow,
  lookupCnStaticHandoffEntry, lookupCnStaticWitnessedHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import { CN_LIVE_35102511_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import {projectCnHandoffRuler,projectCnPlanningTimeline,resolveCnNextPresentationHint,resolveCnPlanningAppendSuggestion,
  resolveCnStaticHandoffGuide,resolveCnStaticNormalChainPlan,snapCnHandoffRuler} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_MODE,createCnPlanningActionDraft,createCnPlanningSwitchDraft,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';

const kinds = ['normal-attack', 'charged-attack', 'star-skill', 'ultimate', 'switch'];
const lookup = (characterId, skillId) => lookupCnStaticHandoffEntry({ characterId, skillId });

describe('frozen 3217420 handoff catalog', () => {
  it('contains only measured in-window damage points and keeps resource gating out of the roster',()=>{
    const rejectedReasons=new Set(['handoff-insufficient-sp','compound-successor-unmeasured','damage-evidence-unbound']);
    const invalid=CN_STATIC_HANDOFF_CATALOG.entries.flatMap(entry=>Object.entries(entry.transitions)
      .filter(([,row])=>row.safeDeltaMs!=null&&row.safeDeltaMs>entry.naturalStopDeltaMs||
        row.reasons?.some(reason=>rejectedReasons.has(reason)))
      .map(([kind])=>[entry.characterId,entry.controlId,entry.formIndex,kind]));
    expect(invalid).toEqual([]);
  });

  it('lays out complete normal batches from frozen continuations without a report',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const ids=Array.from({length:7},(_,i)=>`n${i}`);
    const r=createCnPlanningActionDraft({catalog:roster,id:'r',characterId:101010,skillId:10101013});
    for(const {characterId,actions,startMs,times,forms,badges} of [
      {characterId:101010,actions:[],startMs:0,times:[0,360,980,1780,2300],forms:[10101001,10101002,10101003,10101004,10101005],badges:[null,null,null,null,null]},
      {characterId:101010,actions:[r],startMs:5800,times:[0,1220,2660],forms:[10101001,10101004,10101005],badges:['强1','强2','强3']},
      {characterId:112002,actions:[],startMs:0,times:[0,200,620],forms:[11200201,11200202,11200203]},
    ]){
      const result=resolveCnStaticNormalChainPlan({planning,actions,characterId,startMs,ids});
      expect(result).toMatchObject({status:'ready',groupId:'cn-normal-n0',startMs});
      expect(result.actions.map(row=>row.startMs-startMs)).toEqual(times);
      for(const row of result.actions)expect(row).toMatchObject({normalInputMode:'tap',generationBatch:{
        batchId:result.groupId,source:'cn-normal-input-chain',actorCharacterId:characterId,variantCount:times.length}});
      const view=projectCnPlanningTimeline({planning,actions:[...actions,...result.actions],report:null}).slice(actions.length);
      expect(view.map(row=>row.skillId)).toEqual(forms);
      if(badges)expect(view.map(row=>row.display?.badge)).toEqual(badges);
      else expect(view.map(row=>row.name)).toEqual(['普攻 · 第1段','普攻 · 第2段','普攻 · 第3段']);
      for(const row of view){
        expect(row.displayDurationMs).toBeGreaterThan(0);
        expect(row.sourceDurationMs).toBeNull();
      }
    }
    const afterR=resolveCnStaticNormalChainPlan({planning,actions:[r],characterId:101010,ids});
    expect(afterR).toMatchObject({status:'ready',startMs:5720});
    expect(afterR.actions.map(row=>row.startMs)).toEqual([5720,6940,8380]);
    expect(afterR.presentationHints.map(row=>row.controlId)).toEqual([10101001,10101004,10101005]);
    expect(resolveCnStaticNormalChainPlan({planning,actions:[r],characterId:101010,ids,startMs:5160}))
      .toMatchObject({status:'blocked',nextReadyMs:5720});
    const e=createCnPlanningActionDraft({catalog:roster,id:'e',characterId:101010,skillId:10101012});
    for(const [predecessor,startMs] of [[e,6000],[r,15000]]){
      const resumed=resolveCnStaticNormalChainPlan({planning,actions:[predecessor],characterId:101010,ids,startMs});
      expect(resumed.actions.map(row=>row.startMs-startMs)).toEqual([0,360,980,1780,2300]);
    }
    const ruby=resolveCnStaticNormalChainPlan({planning,characterId:103002,startMs:0,ids});
    expect(ruby).toMatchObject({status:'ready'});
    expect(ruby.route.map(row=>[row.controlId,row.formIndex,row.startMs])).toEqual([
      [10300201,0,0],[10300202,0,260],[10300203,0,660],
    ]);
    expect(resolveCnStaticNormalChainPlan({planning,characterId:101010,startMs:0,observationMs:1780,ids})).toBeNull();
  });

  it('shares only agreeing contextual timing and keeps the grade-dependent heavy exact',()=>{
    const characterId=101010,actorId='actor-101010';
    for(const [controlId,formIndex,bestCutoffDeltaMs,naturalStopDeltaMs,ultimateSafeDeltaMs] of [
      [10101010,2,1000,4380,1000],[10101001,1,1100,3600,1100],
      [10101004,1,960,4680,null],[10101005,1,500,3400,500],
    ]){
      const selector={characterId,controlId,formIndex,sourceContext:{predecessorControlId:10101012,
        predecessorFormIndex:0,inputGesture:'tap',grade:3}};
      const entry=lookupCnStaticHandoffEntry(selector);
      const status=ultimateSafeDeltaMs==null?'unknown':'verified';
      expect(entry).toMatchObject({bestCutoffDeltaMs,naturalStopDeltaMs,transitions:{
        'normal-attack':{status:'verified'},ultimate:{status,safeDeltaMs:ultimateSafeDeltaMs},
      }});
      expect(entry).not.toHaveProperty('sourceContext');
      expect(entry.derivationWindows['normal-attack']).not.toHaveLength(0);
      expect(buildCnStaticHandoffGuide({...selector,actorId,actionId:'phase',startedAtMs:8600,
        next:{actorId,inputType:4,skillId:10101013}})).toMatchObject({
        status,safe:ultimateSafeDeltaMs==null?null:{inputAtMs:8600+ultimateSafeDeltaMs},
      });
    }
    const heavy={characterId,controlId:10101010,formIndex:1};
    const sourceContext={predecessorControlId:10101010,predecessorFormIndex:0,inputGesture:'tap'};
    expect(lookupCnStaticHandoffEntry(heavy)).toBeNull();
    expect(lookupCnStaticHandoffEntry({...heavy,sourceContext:{...sourceContext,grade:1}})).toBeNull();
    expect(lookupCnStaticHandoffEntry({...heavy,sourceContext:{...sourceContext,grade:0}}).bestCutoffDeltaMs).toBe(1120);
    expect(lookupCnStaticHandoffEntry({...heavy,sourceContext:{...sourceContext,grade:6}})).toMatchObject({
      bestCutoffDeltaMs:2280,transitions:{switch:{status:'verified',safeDeltaMs:2280}},
    });
  });

  it('uses static display widths for ordinary inputs following an unresolved special heavy',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const actions=[[12,4060],[10,5800],[10,7320],[12,13000]].map(([slot,startMs],i)=>
      createCnPlanningActionDraft({catalog:roster,id:`a${i}`,characterId:101010,skillId:10101000+slot,startMs}));
    const view=projectCnPlanningTimeline({planning,actions,report:null});
    expect(view[1]).toMatchObject({provisionalDerived:true,display:{variantKey:'special-heavy'}});
    expect(view[2]).toMatchObject({skillId:10101010,displayDurationMs:1120,sourceDurationMs:null});
    expect(view[3]).toMatchObject({skillId:10101012,startMs:13000,displayDurationMs:1480,sourceDurationMs:null});
    expect(resolveCnStaticHandoffGuide({actions:actions.slice(0,3),actorId:'actor-101010',skillId:10101012,actionKind:'star-skill'}))
      .toMatchObject({status:'candidate',safe:null});
  });

  it('restarts a complete static batch at the observed normal restart without a report',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const ids=tag=>Array.from({length:7},(_,i)=>`${tag}-${i}`);
    const input={planning,characterId:101010};
    const first=resolveCnStaticNormalChainPlan({...input,ids:ids('first'),startMs:0});
    const append={...input,actions:first.actions,ids:ids('second')};
    expect(resolveCnStaticNormalChainPlan({...append,startMs:2320})).toMatchObject({status:'blocked',nextReadyMs:3880});
    const second=resolveCnStaticNormalChainPlan({...append,startMs:2320,autoStart:true});
    expect(second.actions.map(row=>row.startMs)).toEqual([3880,4240,4860,5660,6180]);
    expect(resolveCnStaticNormalChainPlan({...append,startMs:6000}).actions.map(row=>row.startMs))
      .toEqual([6000,6360,6980,7780,8300]);
    const actions=[...first.actions,...second.actions];
    expect(resolveCnStaticNormalChainPlan({...input,actions,ids:ids('third') })).toMatchObject({status:'ready',startMs:7760});
    expect(projectCnPlanningTimeline({planning,actions}).slice(5).map(row=>row.display.stage)).toEqual([1,2,3,4,5]);
    expect(resolveCnStaticNormalChainPlan({...append,startMs:6000,actions:first.actions.map((row,i)=>i===2?{...row,startMs:1000}:row)}))
      .toBeNull();
    expect(resolveCnStaticNormalChainPlan({...append,startMs:6000,ids:ids('first')})).toBeNull();
  });

  it('keeps unknown stock, charged inputs and unexplained earlier switches out of the ordinary restart proof',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const base={planning,characterId:101010,ids:Array.from({length:7},(_,i)=>`n${i}`),startMs:10000};
    const draft=(id,slot,startMs,options)=>createCnPlanningActionDraft({catalog:roster,id,characterId:101010,
      skillId:10101000+slot,startMs,...options});
    const heavy=draft('h',10,0);
    const a=draft('a',1,0,{normalInputMode:'tap'});
    expect(resolveCnStaticNormalChainPlan({...base,actions:[heavy],baseline:{initialSpecialResources:{101010115:100}}})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...base,actions:[heavy],baseline:{initialSpecialResources:{101010115:0}},
      baselinesByCharacter:{101010:{initialSpecialResources:{101010115:100}}}})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...base,actions:[draft('h',10,0,{chargeDurationMs:800})]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...base,actions:[a,draft('h',10,5000)]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...base,actions:[a,draft('next',1,200,{normalInputMode:'tap'})]})).toBeNull();
    const swap=createCnPlanningSwitchDraft({id:'in',catalog:roster,actorCharacterId:112002,targetCharacterId:101010,startMs:0});
    expect(resolveCnStaticNormalChainPlan({...base,actions:[swap,draft('h',10,1000)]})).toBeNull();
  });

  it('reuses the ordinary prefix with an inactive teammate and falls back for unproved inputs',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const characterId=101010,teammate=112002,actorId=`actor-${characterId}`;
    const make=(id,skillId,startMs,owner=characterId)=>createCnPlanningActionDraft({
      catalog:roster,id,characterId:owner,skillId,startMs,normalInputMode:skillId===10101001?'tap':null,
    });
    const actions=[make('a',10101001,0),make('e',10101012,5000)];
    const plan={planning,characterId,actions,teamSlots:[{characterId},{characterId:teammate}],initialActorId:actorId,startMs:10000,
      ids:Array.from({length:7},(_,i)=>`team-${i}`)};
    expect(resolveCnStaticNormalChainPlan(plan).actions.map(row=>row.startMs)).toEqual([10000,10360,10980,11780,12300]);
    expect(resolveCnStaticNormalChainPlan({...plan,initialActorId:`actor-${teammate}`})).toMatchObject({status:'blocked'});
    for(const at of [6000,10000,11000]){
      expect(resolveCnStaticNormalChainPlan({...plan,actions:[...actions,make('other',11200201,at,teammate)]})).toBeNull();
    }
    const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({id,catalog:roster,actorCharacterId:from,targetCharacterId:to,startMs});
    expect(resolveCnStaticNormalChainPlan({...plan,actions:[...actions,swap('out',characterId,teammate,6000),
      swap('back',teammate,characterId,6400)]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...plan,actions:[...actions,{id:'pet',type:'kiboEvent',actorId,startMs:9000}]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...plan,petDeployments:[{petId:500005,ownerActorId:actorId}]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...plan,baselinesByCharacter:{[teammate]:{firstPassiveStartup:1}}})).toBeNull();
  });

  it('plans for the supplied foreground and allows a same-tick legal switch',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const teamSlots=[{characterId:112002},{characterId:101010}];
    const options={planning,characterId:101010,startMs:0,teamSlots,ids:Array.from({length:7},(_,i)=>`n${i}`)};
    expect(resolveCnStaticNormalChainPlan(options)).toMatchObject({status:'blocked',reason:expect.stringContaining('前台窗口')});
    expect(resolveCnStaticNormalChainPlan({...options,characterId:112002})).toMatchObject({status:'ready'});
    expect(resolveCnStaticNormalChainPlan({...options,initialActorId:'actor-101010'})).toMatchObject({status:'ready'});
    const enter=createCnPlanningSwitchDraft({id:'switch-in',catalog:roster,actorCharacterId:101010,targetCharacterId:112002,startMs:0});
    const teammate={...options,characterId:112002,initialActorId:'actor-101010'};
    expect(resolveCnStaticNormalChainPlan({...teammate,actions:[enter]})).toMatchObject({status:'ready',startMs:0});
    const exit=createCnPlanningSwitchDraft({id:'switch-out',catalog:roster,actorCharacterId:112002,targetCharacterId:101010,startMs:400});
    expect(resolveCnStaticNormalChainPlan({...teammate,actions:[enter,exit]})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...options,actions:[{...exit,startMs:0}]})).toBeNull();
  });

  it('gives pending hero inputs and both lanes of F immediate display widths',()=>{
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const {catalog,heroes}=resolveCnPlanningSource(planning);
    expect(heroes).toHaveLength(23);
    for(const hero of heroes){
      const actions=hero.actions.map(({skillId},i)=>createCnPlanningActionDraft({catalog,id:`a${i}`,skillId,
        characterId:hero.characterId,startMs:i*5000}));
      const view=projectCnPlanningTimeline({planning,actions,report:null});
      for(const action of view){
        expect(action.sourceDurationMs).toBeNull();
        expect(action.displayDurationMs).toBeGreaterThan(0);
      }
      if(hero.characterId===101010){
        expect(view.find(row=>row.actionKind==='pet-command')).toMatchObject({type:'kiboEvent',durationMs:0,sourceDurationMs:null});
        expect(view.filter(row=>row.actionKind==='joint-attack').map(row=>row.type)).toEqual(['skill','kiboEvent']);
        expect(view.find(row=>row.pairedJointAttack)).toMatchObject({durationMs:0,sourceDurationMs:null});
      }
    }
  });

  it('covers all public heroes with bounded source-derived times and cutoffs', () => {
    const { entries, characterIds, sourceSnapshotId, schemaVersion, reference } = CN_STATIC_HANDOFF_CATALOG;
    expect(schemaVersion).toBe(1);
    expect(sourceSnapshotId).toBe('cn-pc-3217420');
    expect(characterIds).toEqual(roster.characters.map(hero => hero.characterId).sort((a, b) => a - b));
    expect(characterIds).toHaveLength(23);
    expect(entries.filter(entry=>!entry.sourceContext&&!entry.compound)).toHaveLength(173);
    expect(new Set(entries.filter(entry=>entry.compound).map(entry=>entry.characterId)))
      .toEqual(new Set([101007,101008,107001,108001,108002,108003,108005,109002,112001,199003]));
    const identities = new Set();
    const assertTime = value => {
      expect(Number.isSafeInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(reference.observationMs);
    };
    for (const entry of entries) {
      const identity = JSON.stringify([entry.characterId, entry.skillId, entry.controlId, entry.formIndex, entry.actionKind,
        entry.sourceContext??entry.compound]);
      expect(identities.has(identity)).toBe(false);
      identities.add(identity);
      if (entry.naturalStopDeltaMs != null) assertTime(entry.naturalStopDeltaMs);
      if (entry.lastDamageDeltaMs != null) assertTime(entry.lastDamageDeltaMs);
      expect(Object.keys(entry.transitions)).toEqual(kinds);
      const safe = [];
      for (const row of Object.values(entry.transitions)) {
        expect(['verified', 'candidate', 'unknown', 'blocked']).toContain(row.status);
        expect(row.reasons??[]).not.toContain('compound-successor-unmeasured');
        for (const [field, value] of Object.entries(row))
          if (field.endsWith('DeltaMs') && value != null) assertTime(value);
        for (const hold of row.holdAttackConditions ?? []) {
          assertTime(hold.firstUpdateDeltaMs);
          assertTime(hold.conditionalDeltaMs);
          expect(hold.conditionalDeltaMs).toBeGreaterThanOrEqual(hold.firstUpdateDeltaMs);
        }
        if (row.safeDeltaMs != null) {
          expect(row.status).toBe('verified');
          expect(typeof row.stopsPredecessor).toBe('boolean');
          if (row.safeDeltaMs > 0 && row.stopsPredecessor) safe.push(row.safeDeltaMs);
        }
      }
      const best = safe.length && entry.naturalStopDeltaMs != null
        ? Math.min(entry.naturalStopDeltaMs, ...safe) : null;
      expect(entry.bestCutoffDeltaMs).toBe(best);
    }
    expect(new Set(entries.map(entry => entry.characterId))).toEqual(new Set(characterIds));
    for (const characterId of characterIds) expect(new Set(entries.filter(row => row.characterId === characterId)
      .map(row => row.actionKind))).toEqual(new Set(kinds.slice(0, 4)));
  });

  it('records each witnessed phase without borrowing a different hold or authored prefix',()=>{
    const {entries}=CN_STATIC_HANDOFF_CATALOG;
    const byHero=characterId=>entries.filter(entry=>entry.characterId===characterId);
    const cases=[
      [101007,['1/0','2/0','4/1','4/2','4/3','4/4','4/5']],
      [101008,['42/0','42/1','42/2','42/3','43/0','46/0']],
      [107001,['12/0','42/0','10/4','41/4']],
      [108003,['10/0','10/1','41/0','42/0']],
      [108005,['10/0','10/1']],
      [112001,['10/1','10/3','10/4','41/1','41/3']],
      [199003,['10/0','41/0','42/0','43/0','43/1']],
    ];
    for(const [characterId,expected] of cases){
      const forms=byHero(characterId).flatMap(row=>[row,...(row.compound?.phases??[])]);
      expect(forms.map(row=>`${row.controlId%100}/${row.formIndex}`)).toEqual(expect.arrayContaining(expected));
    }
    const summer=byHero(109002).filter(row=>row.compound);
    expect(summer.filter(row=>!row.compound.inputWitness)).toHaveLength(42);
    expect(summer.filter(row=>row.compound.inputWitness?.length===5)).toHaveLength(7);
    expect(summer.filter(row=>row.compound.inputWitness?.length===8)).toHaveLength(7);
    for(const row of summer.filter(row=>row.formIndex>0)){
      const spearSafe=row.compound.grade===0?2820:3860;
      expect(row.transitions['star-skill']).toMatchObject({status:'verified',safeDeltaMs:spearSafe});
      expect(row.transitions.ultimate).toMatchObject({status:'verified',safeDeltaMs:spearSafe});
      expect(row.transitions['normal-attack']).toMatchObject({status:'verified',
        safeDeltaMs:row.compound.grade===0?3400:4420});
    }
    expect(summer.filter(row=>row.compound.chargeDurationMs==null).every(row=>row.compound.effectiveHoldDurationMs===1560)).toBe(true);
    expect(summer.filter(row=>row.compound.chargeDurationMs===120).every(row=>row.compound.effectiveHoldDurationMs===120)).toBe(true);
    for(const [characterId,releases] of [[108003,[[120,10,1],[600,41,0],[1200,42,0],[2000,42,0]]],
      [199003,[[120,41,0],[600,41,0],[1200,42,0],[2000,43,0]]]]){
      for(const [hold,end,form] of releases){
        const skillId=characterId*100+10;
        const row=lookupCnStaticWitnessedHandoffEntry(characterId,0,[[skillId,0,null,hold]]);
        expect(row).toMatchObject({controlId:characterId*100+end,formIndex:form,
          compound:{chargeDurationMs:hold,tailStartDeltaMs:hold,effectiveHoldDurationMs:hold}});
        expect(lookupCnStaticWitnessedHandoffEntry(characterId,0,[[skillId,0,null,hold+20]])).toBeNull();
      }
    }
    for(const row of byHero(108005).filter(row=>row.compound))expect(row.bestCutoffDeltaMs).toBeNull();
  });

  it.each([
    [101007, null, 160, ['star-skill','ultimate']],
    [107001, null, 60, ['ultimate']],
    [108005, 20, 20, ['switch']],
  ])('keeps the same-tick boundary for hero %s out of verified snapping',(characterId,chargeDurationMs,uncertainDeltaMs,nextKinds)=>{
    const row=CN_STATIC_HANDOFF_CATALOG.entries.find(entry=>entry.characterId===characterId&&entry.compound&&
      entry.compound.chargeDurationMs===chargeDurationMs);
    for(const kind of nextKinds)expect(row.transitions[kind]).toMatchObject({status:'candidate',safeDeltaMs:null,uncertainDeltaMs,
      reasons:expect.arrayContaining(['same-tick-trigger-order-unproven'])});
  });

  it('uses five measured transitions for every new form and keys charge releases exactly',()=>{
    const ids=[101003,101014,103002,108001,108002,199008];
    const rows=CN_STATIC_HANDOFF_CATALOG.entries.filter(entry=>ids.includes(entry.characterId));
    for(const entry of rows){
      expect(Object.keys(entry.transitions)).toEqual(kinds);
      expect(Object.values(entry.transitions).flatMap(transition=>transition.reasons??[]))
        .not.toContain('compound-successor-unmeasured');
    }
    const forms=(id)=>new Set(rows.filter(row=>row.characterId===id).map(row=>`${row.controlId%100}/${row.formIndex}`));
    for(const [id,witnessed] of [[101003,['43/0']],[103002,['1/1']],[108001,['10/1']],
      [108002,['10/1','10/2','10/3','10/4','42/0']],[199008,['12/1']]])
      expect([...forms(id)]).toEqual(expect.arrayContaining(witnessed));
    for(const [chargeDurationMs,formIndex,tailStartDeltaMs] of [[120,1,520],[2000,2,2000]]){
      const compound={inputControlId:10800210,inputFormIndex:0,grade:0,chargeDurationMs};
      const row=lookupCnStaticCompoundHandoffEntry(108002,compound);
      expect(row?.compound).toMatchObject({tailFormIndex:formIndex,tailStartDeltaMs,chargeDurationMs});
      expect(lookupCnStaticCompoundHandoffEntry(108002,{...compound,chargeDurationMs:chargeDurationMs+20})).toBeNull();
    }
    for(const [id,controls] of [[101003,[4,5,10]],[101014,[12,13]],[108002,[13]]]){
      const relevant=rows.filter(row=>row.characterId===id&&controls.includes(row.controlId%100)&&row.formIndex===0);
      expect(relevant).toHaveLength(controls.length);
      expect(relevant.flatMap(row=>Object.values(row.transitions).flatMap(row=>row.reasons??[])))
        .not.toContain('damage-evidence-unbound');
    }
  });

  it.each([[103002,10300210,540,103002047],[199008,19900812,920,199008026]])(
    'keeps %i effect snap points independent of HP safety',(characterId,skillId,deltaMs,elementId)=>{
      const actorId=`actor-${characterId}`,startedAtMs=1000;
      const options={characterId,actorId,skillId,actionId:'previous',startedAtMs,
        next:{actorId,inputType:4,skillId:characterId*100+13}};
      const guide=buildCnStaticHandoffGuide(options);
      expect(guide).toMatchObject({safe:null,effectSafe:{inputAtMs:startedAtMs+deltaMs},preservedEffects:{
        status:'preserved',evidence:'static-effect-witness',
        effects:expect.arrayContaining([expect.objectContaining({elementId,timeMs:startedAtMs+deltaMs})]),
      }});
      const ruler=projectCnHandoffRuler({guide,timeToPx:ms=>ms/20});
      expect(snapCnHandoffRuler(ruler,(startedAtMs+deltaMs)/20))
        .toMatchObject({kind:'effectSafe',label:'保效果',snapEligible:true});
      expect(ruler.points.some(point=>point.kind==='safe')).toBe(false);
      expect(buildCnStaticHandoffGuide({...options,observationMs:1500}).effectSafe).toBeNull();
      expect(buildCnStaticHandoffGuide({...options,cooldownReadiness:[{actorId,slot:4,skillId:characterId*100+13,
        ready:false,nextReadyAtMs:3000}]}).effectSafe).toEqual(guide.effectSafe);
      expect(buildCnStaticHandoffGuide({...options,grade:6}).effectSafe).toBeNull();
      expect(buildCnStaticHandoffGuide({...options,next:{actorId,inputType:1,skillId:characterId*100+1}}).effectSafe).not.toBeNull();
    });

  it('preserves the seven witnessed Xiaoyu forms and keeps different predecessors separate',()=>{
    const entries=CN_STATIC_HANDOFF_CATALOG.entries.filter(entry=>entry.characterId===101010);
    const derived=entries.filter(entry=>entry.sourceContext);
    expect(entries.filter(entry=>!entry.sourceContext)).toHaveLength(8);
    expect(new Set(derived.map(entry=>`${entry.controlId}/${entry.formIndex}`))).toEqual(new Set([
      '10101042/0','10101042/1','10101010/1','10101010/2','10101001/1','10101004/1','10101005/1',
    ]));
    expect(derived.filter(entry=>entry.controlId===10101042&&entry.formIndex===0)
      .map(entry=>entry.sourceContext.predecessorControlId).filter((id,index,ids)=>ids.indexOf(id)===index).sort()).toEqual([10101005,10101012]);
    expect(derived.filter(entry=>entry.controlId===10101042&&entry.formIndex===1)
      .map(entry=>entry.sourceContext.predecessorControlId).filter((id,index,ids)=>ids.indexOf(id)===index).sort()).toEqual([10101005,10101012,10101013]);
    expect(new Set(derived.map(entry=>entry.sourceContext.grade))).toEqual(new Set([0,1,2,3,4,5,6]));
    for(const entry of entries){
      expect(Object.keys(entry.derivationWindows)).toEqual(kinds.slice(0,4));
      for(const windows of Object.values(entry.derivationWindows))for(const window of windows){
        expect(window.minDeltaMs).toBeGreaterThanOrEqual(0);
        expect(window.maxDeltaMs).toBeGreaterThanOrEqual(window.minDeltaMs);
        expect(window.maxDeltaMs%20).toBe(0);
        if(window.bestCutoffDeltaMs!=null)expect(window.bestCutoffDeltaMs).toBeLessThanOrEqual(window.naturalStopDeltaMs);
      }
    }
    const shared=lookupCnStaticHandoffEntry({characterId:101010,controlId:10101042,formIndex:0,actionKind:'charged-attack'});
    expect(shared).not.toHaveProperty('sourceContext');
    expect(shared.transitions.ultimate).toMatchObject({status:'verified',safeDeltaMs:900});
    expect(lookupCnStaticHandoffEntry({characterId:101010,controlId:10101042,formIndex:0,actionKind:'charged-attack',
      sourceContext:{predecessorControlId:10101012,predecessorFormIndex:0,inputGesture:'hold',grade:0}})).toBeNull();
  });

  it('only exposes verified special-heavy cutoffs and bound leaves from the measured sources', () => {
    const entries = CN_STATIC_HANDOFF_CATALOG.entries.filter(entry => entry.controlId === 10101042);
    const a5 = entries.filter(entry => entry.formIndex === 0 && entry.sourceContext.predecessorControlId === 10101005);
    const enhanced = entries.filter(entry => entry.formIndex === 1);
    expect(a5.map(entry => entry.sourceContext.grade).sort()).toEqual([0,1,2,3,4,5,6]);
    expect(enhanced).toHaveLength(6);
    for (const entry of [...a5, ...enhanced]) {
      expect(lookupCnStaticHandoffEntry(entry)).toBe(entry);
      expect(entry.bestCutoffDeltaMs).toBeGreaterThan(0);
      expect(entry.bestCutoffDeltaMs).toBeLessThan(entry.naturalStopDeltaMs);
      for (const transition of Object.values(entry.transitions))
        expect(transition.reasons ?? []).not.toContain('damage-evidence-unbound');
    }
    for (const entry of a5) {
      for (const kind of kinds) {
        expect(entry.transitions[kind].status).toBe('verified');
        expect(entry.transitions[kind].safeDeltaMs).toBeGreaterThan(0);
      }
    }
  });

  it('resolves drag-time forms synchronously at measured bridge and stance boundaries',()=>{
    const actorId='actor-101010';
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const move=(id,skillId,startMs=0)=>createCnPlanningActionDraft({catalog:roster,id,skillId,startMs,characterId:101010});
    const e=move('e',10101012),r=move('r',10101013);
    const h=(actions,targetStartMs,extra={})=>resolveCnNextPresentationHint({actions,targetStartMs,actorId,
      next:{actorId,inputType:2,skillId:10101010},prefixKey:'axis',...extra});
    expect(h([e],1740)).toMatchObject({controlId:10101042,formIndex:0,windowMinMs:1740,windowMaxMs:2400,
      display:{variantKey:'special-heavy'},prefixKey:'axis'});
    expect(h([e],2400)).toMatchObject({controlId:10101042,formIndex:0});
    expect(h([e],1720)).toBeNull();
    expect(h([e],2420)).toBeNull();
    const opener=[0,360,980,1780,2300].map((startMs,index)=>move('opening-'+index,10101001,startMs));
    const a5=opener.at(-1);
    expect(h(opener,3160,{report:{
      actions:[{id:a5.id,startMs:2300,skillId:10101005}],
      mainSkillLifecycles:[{actionId:a5.id,controlId:10101005,formIndex:0}],
    }})).toMatchObject({controlId:10101042,formIndex:0,display:{variantKey:'special-heavy'}});
    expect(h([r,move('e',10101012,5200)],6940)).toMatchObject({controlId:10101042,formIndex:1,display:{variantKey:'enhanced-special-heavy'}});
    expect(h([r],5160)).toMatchObject({controlId:10101042,formIndex:1});
    expect(h([r],5700)).toMatchObject({controlId:10101042,formIndex:1,windowMinMs:5160,windowMaxMs:5700});
    expect(h([r],5720)).toMatchObject({controlId:10101010,formIndex:2});
    expect(h([r],5160,{report:{actions:[],stanceWindows:[],observationEndMs:30000}}))
      .toMatchObject({controlId:10101042,formIndex:1});
    expect(h([move('h0',10101010),move('e',10101012,2000)],3740,
      {report:{actions:[],stanceWindows:[],observationEndMs:30000}})).toBeNull();
    expect(h([r],5800)).toMatchObject({controlId:10101010,formIndex:2});
    const normal=targetStartMs=>resolveCnNextPresentationHint({actions:[r],targetStartMs,actorId,
      next:{actorId,inputType:1,skillId:10101001}});
    expect(normal(5160)).toMatchObject({controlId:10101042,formIndex:1});
    expect(normal(5700)).toMatchObject({controlId:10101042,formIndex:1,windowMinMs:5160,windowMaxMs:5700});
    expect(normal(5720)).toMatchObject({controlId:10101001,formIndex:1});
    expect(normal(5800)).toMatchObject({controlId:10101001,formIndex:1});
    expect(h([e],1740,{gesture:'hold'})).toBeNull();
    const actions=[e,move('h',10101010,1740)];
    const result=projectCnPlanningTimeline({planning,actions});
    expect(result.find(action=>action.id==='h')).toMatchObject({provisionalDerived:true,skillId:10101042,
      display:{variantKey:'special-heavy'},presentationHint:{naturalDurationMs:4660}});
    const settled=projectCnPlanningTimeline({planning,actions,current:true,report:{
      actions:[{id:'h',skillId:10101042,startMs:1740}],
      mainSkillLifecycles:[{actionId:'h',controlId:10101042,formIndex:0,stoppedAtMs:6400,termination:'configured-frame-count'}],
    }}).find(action=>action.id==='h');
    expect(settled).toMatchObject({skillId:10101042,display:{variantKey:'special-heavy'},timing:{status:'computed'}});
    expect(settled).not.toHaveProperty('provisionalDerived');
    const chain=projectCnPlanningTimeline({planning,actions:[r,
      ...[5800,7020,8500,9400].map((startMs,index)=>move('combo-'+index,10101001,startMs))]});
    expect(chain.slice(1).map(action=>action.presentationHint?.controlId)).toEqual([10101001,10101004,10101005,10101042]);
  });

  it('keeps an unresolved derived form out of the verified base-heavy and switch rows',()=>{
    const actorId='actor-101010';
    const actions=[{id:'h',actorId,type:'skill',skillId:10101042,inputSkillId:10101010,startMs:1000,
      inputActionKind:'charged-attack',mainLifecycle:{controlId:10101042,formIndex:42,stoppedAtMs:5000,termination:'configured-frame-count'}}];
    const selector={actorId,actions,observationMs:30000};
    for(const next of [{type:'skill',skillId:10101013,actionKind:'ultimate'},{type:'switch',targetCharacterId:199001}]){
      expect(resolveCnStaticHandoffGuide({...selector,...next})).toMatchObject({
        status:'candidate',reason:'unverified-derived-handoff',skipVerification:true,safe:null,naturalStopMs:5000,
      });
    }
  });

  it('finds the verified special-heavy handoffs with only authored inputs or a provisional projection', () => {
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const actorId='actor-101010';
    const normal='normal-attack', heavy='charged-attack', star='star-skill';
    const opening=[[1,0],[1,360],[1,980],[1,1780],[1,2300],[10,3160]];
    const cases=[
      [opening,star,12,4060,0],
      [[[12,0],[10,1740]],'ultimate',13,2640,0],
      [[[13,0],[10,5160]],star,12,5680,1],
      [[[13,0],[12,5200],[10,6940]],normal,1,7960,1],
      [[[13,0],[12,5200],[10,6940]],heavy,10,7960,1],
      [[[13,0],[1,5800],[1,7020],[1,8500],[1,9400]],star,12,9920,1],
    ];
    for(const [axis,actionKind,skill,at,formIndex] of cases) {
      const actions=axis.map(([slot,startMs],i)=>createCnPlanningActionDraft({catalog:roster,id:'a'+i,
        characterId:101010,skillId:10101000+slot,startMs,...(slot===1?{normalInputMode:'tap'}:{})}));
      const projectedActions=projectCnPlanningTimeline({planning,actions,report:null});
      const selector={actions,report:null,actorId,actionKind,skillId:10101000+skill,baseline:{grade:1},
        baselinesByCharacter:{101010:{grade:6}},observationMs:30000};
      expect(projectedActions.at(-1)).toMatchObject({provisionalDerived:true,presentationHint:{controlId:10101042,formIndex}});
      for(const guide of [resolveCnStaticHandoffGuide(selector),resolveCnStaticHandoffGuide({...selector,projectedActions}),
        resolveCnStaticHandoffGuide({...selector,actions:projectedActions})]) {
        expect(guide).toMatchObject({source:'static-catalog',status:'verified',controlId:10101042,formIndex,safe:{inputAtMs:at}});
        const ruler=projectCnHandoffRuler({guide,timeToPx:ms=>ms/20});
        expect(snapCnHandoffRuler(ruler,at/20+1)).toMatchObject({kind:'safe',inputAtMs:at,label:'不丢伤最佳衔接'});
      }
      expect(resolveCnStaticHandoffGuide({...selector,baselinesByCharacter:{101010:{grade:1}}}))
        .toMatchObject({status:'verified',safe:{inputAtMs:at}});
      if(axis[1]?.[0]===12&&actionKind===normal){
        expect(resolveCnStaticHandoffGuide({...selector,actions:actions.slice(1),projectedActions}))
          .toMatchObject({status:'verified',formIndex:0,safe:{inputAtMs:8460}});
      }
    }
  });

  it('uses the pure relation when a legacy live guide only contains a release rejection',()=>{
    const actorId='actor-101010',actionId='e';
    const actions=[createCnPlanningActionDraft({id:actionId,skillId:10101012,startMs:0,characterId:101010})];
    const options={actions,actorId,skillId:10101013,actionKind:'ultimate',observationMs:30000,
      prefixKey:'no-energy',staticHandoffCatalog:true};
    const opening=resolveCnStaticHandoffGuide(options);
    expect(opening).toMatchObject({status:'verified',safe:{inputAtMs:1480}});
    const blocked={...opening,source:'core',status:'blocked',safe:null,earliest:null,reasons:['handoff-insufficient-sp']};
    expect(resolveCnPlanningAppendSuggestion({...options,handoffGuides:[blocked],
      handoffQuery:{actorId,actionId,next:opening.next}}))
      .toMatchObject({startMs:1480,source:'safe'});
  });

  it.each([
    [101010, 10101012, 'ultimate', 1480],
    [112002, 11200201, 'star-skill', 120],
    [112002, 11200201, 'normal-attack', 200],
    [112002, 11200212, 'normal-attack', 980],
    [107002, 10700212, 'ultimate', 960],
    [108002, 10800212, 'ultimate', 520],
  ])('keeps the executable reference timing for %i/%i → %s', (characterId, skillId, kind, safeDeltaMs) => {
    expect(lookup(characterId, skillId)?.transitions[kind]).toMatchObject({ status: 'verified', safeDeltaMs });
  });

  it('uses a real cutoff for Xiaoyu E and leaves unknown Ruby damage unset', () => {
    expect(lookupCnStaticActionBestCutoffMs({ characterId: 101010, skillId: 10101012 })).toMatchObject({
      bestCutoffDeltaMs: 1480, naturalStopDeltaMs: 4620, verified: true,
    });
    expect(lookup(101010, 10101012)?.transitions.switch).toMatchObject({ status: 'verified', safeDeltaMs: 20, stopsPredecessor: false });
    expect(lookup(103002, 10300210)?.transitions.ultimate).toMatchObject({ status: 'unknown', safeDeltaMs: null });
  });

  it('resolves the default action kind and accepts the matching exact continuation form', () => {
    const first = lookup(112002, 11200201);
    expect(lookupCnStaticHandoffEntry({ characterId: 112002, actionKind: 'normal-attack' })).toBe(first);
    expect(first.formIndex).toBe(0);
    const second = lookup(112002, 11200202);
    expect(second).toBeTruthy();
    const exact = { characterId: 112002, controlId: second.controlId, formIndex: second.formIndex };
    expect(lookupCnStaticHandoffEntry({ ...exact, skillId: 11200201 })).toBe(second);
    expect(lookupCnStaticHandoffEntry({ ...exact, formIndex: 257 })).toBeNull();
    expect(Object.isFrozen(second.transitions.ultimate)).toBe(true);
  });

  it('converts relative points and withholds clipped tail verification', () => {
    const actorId = 'actor-101010';
    const next = { actorId, inputType: 4, skillId: 10101013 };
    const selector = { characterId: 101010, actorId, actionId: 'first', startedAtMs: 2000,
      skillId: 10101012, next, prefixKey: 'axis', observationMs: 30000 };
    const guide = buildCnStaticHandoffGuide(selector);
    expect(guide).toMatchObject({ source: 'static-catalog', prefixKey: 'axis', naturalStopMs: 6620, status: 'verified',
      earliest: { inputAtMs: 2020 }, sustained: { inputAtMs: 2020, gesture: 'buffer' }, safe: { inputAtMs: 3480 } });
    expect(Object.isFrozen(guide.safe)).toBe(true);
    const aligned = buildCnStaticHandoffGuide({ ...selector,
      cooldownReadiness: [{ actorId, inputSkillId: 10101013, ready: false, nextReadyAtMs: 3701 }] });
    expect(aligned).toEqual(guide);
    const luluka = buildCnStaticHandoffGuide({ ...selector, characterId: 108002, actorId: 'actor-108002',
      skillId: 10800212, observationMs: 12000, next: { actorId: 'actor-108002', inputType: 4, skillId: 10800213 } });
    expect(luluka).toMatchObject({ status: 'unknown', safe: null,
      reasons: expect.arrayContaining(['static-handoff-observation-incomplete']) });
  });

  it('keeps the same points under different readiness snapshots', () => {
    const actorId = 'actor-112002';
    const selector = {
      characterId: 112002, actorId, actionId: 'A1', skillId: 11200201, startedAtMs: 22000, observationMs: 30000,
      next: { actorId, inputType: 3, skillId: 11200212 },
    };
    // Default 3217420 Worker after E@0 and A1 tap@22000. Appending E at
    // 22120 is rejected, while 24020 and 26100 are accepted.
    const readiness = { actorId, inputSkillId: 11200212, skillId: 11200212, slot: 3,
      ready: true, fromMs: 26120, nextReadyAtMs: 26120, remainingMs: -6.805419921875 };
    const guide = readiness => buildCnStaticHandoffGuide({ ...selector, cooldownReadiness: [readiness] });
    expect(guide(readiness)).toMatchObject({status:'verified',earliest:{inputAtMs:22020},safe:{inputAtMs:22120}});
    expect(guide({ ...readiness, fromMs: 22000, nextReadyAtMs: 22000 }))
      .toMatchObject({ status: 'verified', earliest: { inputAtMs: 22020 }, safe: { inputAtMs: 22120 } });
    expect(guide({ ...readiness, actorId: 'actor-101010' }))
      .toMatchObject({ status: 'verified', safe: { inputAtMs: 22120 } });
  });

  it.each([
    [101010, 10101012, 10101013, 4, 4620, 0, 1480],
    [112002, 11200201, 11200212, 3, 4100, 24000, 120],
  ])('keeps the frozen opening for %i with the corresponding live ready snapshot', (
    characterId, skillId, nextSkillId, inputType, naturalStopMs, cooldownMs, safeMs,
  ) => {
    const actorId = `actor-${characterId}`, actionId = 'first';
    const fromMs = naturalStopMs + 20;
    const readiness = {
      actorId, inputSkillId: nextSkillId, skillId: nextSkillId, slot: inputType, cooldownMs, mode: 'default',
      ready: true, initialReference: 'idle-recovered', remainingRawQ16: '0', fromMs, nextReadyAtMs: fromMs,
    };
    const report = {
      identity: { sourceSnapshotId: 'cn-pc-3217420-planning' }, planningAdapter: { characterId },
      actions: [{ id: actionId, actorId, skillId, skillLevel: 1, startMs: 0, endMs: naturalStopMs }],
      mainSkillLifecycles: [{ actionId, controlId: skillId, formIndex: 0, startedAtMs: 0 }],
      triggeredSkillCasts: [], teamSwitches: null, cooldownReadiness: [readiness],
    };
    const baseline = { initialEnergy: 100, grade: 0, nativePanel: 0, nativeLoadout: 0, firstPassiveStartup: 0 };
    const selector = {
      characterId, actorId, actionId, startedAtMs: 0, skillId, observationMs: 30000,
      next: { actorId, inputType, skillId: nextSkillId },
    };
    const guide = (report, baseline) => buildCnStaticHandoffGuide({ ...selector, cooldownContext: { report, baseline } });
    const candidate = { status: 'verified', safe: { inputAtMs: safeMs }, stopsPredecessor: true };
    expect(guide(report, baseline)).toMatchObject({
      status: 'verified', safe: { inputAtMs: safeMs }, stopsPredecessor: true,
    });
    expect(buildCnStaticHandoffGuide({ ...selector, cooldownReadiness: [readiness] })).toMatchObject(candidate);
    expect(guide({ ...report, actions: [...report.actions, { id: 'previous', actorId, skillId: nextSkillId }] }, baseline))
      .toMatchObject(candidate);
    expect(guide({ ...report, effects: { cooldownModifications: [{ actorId, skillId: nextSkillId, setCurrent: true }] } }, baseline))
      .toMatchObject(candidate);
    expect(guide(report, { ...baseline, grade: 6 })).toMatchObject(candidate);
    expect(buildCnStaticHandoffGuide({ ...selector, observationMs: naturalStopMs - 20, cooldownContext: { report, baseline } }))
      .toMatchObject({ status: 'unknown', safe: null, naturalStopMs: null });
  });

  it('binds a hero guide to the public skill of the measured successor', () => {
    const actorId = 'actor-101010';
    const guide = next => buildCnStaticHandoffGuide({
      characterId: 101010, actorId, actionId: 'E', skillId: 10101012, startedAtMs: 0, next,
    });
    for (const next of [
      { inputType: 4, skillId: 10101013 },
      { actionKind: 'ultimate', inputType: undefined, skillId: 10101013 },
      { skillId: 10101013 },
      { inputType: 4 },
    ]) {
      expect(guide(next)).toMatchObject({ status: 'verified', next: { inputType: 4, skillId: 10101013 },
        safe: { inputAtMs: 1480 } });
      expect(JSON.parse(guide(next).nextActionKey)).toEqual([actorId, 4, 10101013, null, null, 'tap', null]);
    }
    expect(guide({ inputType: 4, skillId: 11200213 })).toBeNull();
    expect(guide({ inputType: 4, skillId: 10101012 })).toBeNull();
    expect(guide({ inputType: 4, actionKind: 'star-skill', skillId: 10101013 })).toBeNull();
    expect(guide({ inputType: 9, actionKind: 'ultimate', skillId: 10101013 })).toBeNull();
    expect(guide({ inputType: 4, skillId: 10101013, gesture: 'hold' })).toMatchObject({
      status: 'candidate', safe: null, stopsPredecessor: null,
    });
  });

  it('reserves verified switch points for the distinct replayed partner', () => {
    const actorId = 'actor-101010';
    const guide = (targetActorId, extra) => buildCnStaticHandoffGuide({
      characterId: 101010, actorId, actionId: 'E', skillId: 10101012, startedAtMs: 0,
      next: { inputType: 'switch', targetActorId, ...extra },
    });
    expect(guide('actor-199001')).toMatchObject({
      status: 'verified', safe: { inputAtMs: 20 }, stopsPredecessor: false,
    });
    expect(guide('actor-112002')).toMatchObject({
      status: 'candidate', safe: null, earliest: { inputAtMs: 20 }, stopsPredecessor: null,
    });
    expect(guide(actorId)).toBeNull();
    expect(guide('actor-999999')).toBeNull();
    expect(guide(undefined)).toBeNull();
    expect(guide('actor-199001', { skillId: 10101013 })).toBeNull();
  });

  it('r61: builds single-witness contextual consensus and kindless 10101042/1 lookup on 35102511 without altering 3217420 or forging cross-grade effect/compound conflicts', () => {
    const live = CN_LIVE_35102511_SOURCE_ID;
    // 1. Single-witness derived forms on 35102511 resolve across grades & predecessors via consensus
    for (const [controlId, formIndex, actionKind, bestCutoffDeltaMs, naturalStopDeltaMs] of [
      [10101001, 1, 'normal-attack', 1100, 3600],
      [10101004, 1, 'normal-attack', 960, 4680],
      [10101005, 1, 'normal-attack', 500, 3400],
      [10101010, 1, 'charged-attack', 1120, 3880],
      [10101010, 2, 'charged-attack', 1000, 4380],
    ]) {
      const consensus = lookupCnStaticHandoffEntry({
        sourceSnapshotId: live,
        characterId: 101010,
        controlId,
        formIndex,
        actionKind,
        sourceContext: { predecessorControlId: 10101042, predecessorFormIndex: 1, inputGesture: 'tap', grade: 4 },
      });
      expect(consensus, `${controlId}/${formIndex}`).toMatchObject({
        bestCutoffDeltaMs,
        naturalStopDeltaMs,
      });
      expect(consensus).not.toHaveProperty('sourceContext');
    }
    // 10101005/1 -> charged-attack verified earliest +20 / safe +900 across grades
    const a3ToHeavyGuide = buildCnStaticHandoffGuide({
      sourceSnapshotId: live,
      characterId: 101010,
      actorId: 'actor-101010',
      actionId: 'a3',
      startedAtMs: 8840,
      controlId: 10101005,
      formIndex: 1,
      actionKind: 'normal-attack',
      sourceContext: { predecessorControlId: 10101004, predecessorFormIndex: 1, inputGesture: 'tap', grade: 4 },
      next: { actorId: 'actor-101010', inputType: 2, skillId: 10101010 },
      grade: 4,
    });
    expect(a3ToHeavyGuide).toMatchObject({
      status: 'verified',
      earliest: { inputAtMs: 8860 },
      safe: { inputAtMs: 9740 },
      naturalStopMs: 8840 + 3400,
    });

    // 2. Kindless lookup (actionKind == null) on 10101042/1 succeeds for charged-attack, normal-attack and skillId 10101042
    for (const skillId of [10101010, 10101001, 10101042, undefined]) {
      const entry = lookupCnStaticHandoffEntry({
        sourceSnapshotId: live,
        characterId: 101010,
        controlId: 10101042,
        formIndex: 1,
        ...(skillId != null ? { skillId } : {}),
      });
      expect(entry, `10101042/1 skillId=${skillId}`).toMatchObject({
        bestCutoffDeltaMs: 520,
        naturalStopDeltaMs: 3420,
        transitions: {
          'normal-attack': { status: 'verified', earliestDeltaMs: 1020, safeDeltaMs: 1020 },
          'charged-attack': { status: 'verified', earliestDeltaMs: 1020, safeDeltaMs: 1020 },
        },
      });
    }
    // Cross-grade derivation window on 10101042/1 preserves R predecessor's 9480ms bound and intersects for unwitnessed predecessors
    const afterRGrade4Win = lookupCnStaticDerivationWindow(
      {
        sourceSnapshotId: live,
        characterId: 101010,
        controlId: 10101042,
        formIndex: 1,
        actionKind: 'charged-attack',
        sourceContext: { predecessorControlId: 10101013, predecessorFormIndex: 0, inputGesture: 'tap', grade: 4 },
      },
      'normal-attack',
      8500,
      { stanceActive: true, gesture: 'tap' },
    );
    expect(afterRGrade4Win?.target).toMatchObject({ skillId: 10101001, controlId: 10101001, formIndex: 1 });
    const afterA3Grade4Win = lookupCnStaticDerivationWindow(
      {
        sourceSnapshotId: live,
        characterId: 101010,
        controlId: 10101042,
        formIndex: 1,
        actionKind: 'charged-attack',
        sourceContext: { predecessorControlId: 10101005, predecessorFormIndex: 1, inputGesture: 'tap', grade: 4 },
      },
      'normal-attack',
      1020,
      { stanceActive: true, gesture: 'tap' },
    );
    expect(afterA3Grade4Win?.target).toMatchObject({ skillId: 10101001, controlId: 10101001, formIndex: 1 });

    // 3. Cross-grade compound lookup on 35102511 admits agreeing forms (112001/3 at grade 4) and strictly rejects differing ones (108001, 109002/0/120)
    const agreeingCompound = lookupCnStaticCompoundHandoffEntry(112001, {
      inputControlId: 11200110,
      inputFormIndex: 3,
      tailControlId: 11200141,
      tailFormIndex: 3,
      tailStartDeltaMs: 1880,
      grade: 4,
      chargeDurationMs: null,
    }, live);
    expect(agreeingCompound).toMatchObject({
      controlId: 11200141,
      formIndex: 3,
      bestCutoffDeltaMs: 3560,
      naturalStopDeltaMs: 6620,
    });
    const differing108001 = lookupCnStaticCompoundHandoffEntry(108001, {
      inputControlId: 10800110,
      inputFormIndex: 0,
      tailControlId: 10800110,
      tailFormIndex: 1,
      tailStartDeltaMs: 20,
      grade: 4,
      chargeDurationMs: null,
    }, live);
    expect(differing108001).toBeNull();
    const differingSummerShort = lookupCnStaticCompoundHandoffEntry(109002, {
      inputControlId: 10900210,
      inputFormIndex: 0,
      tailControlId: 10900241,
      tailFormIndex: 0,
      tailStartDeltaMs: 120,
      grade: 4,
      chargeDurationMs: 120,
    }, live);
    expect(differingSummerShort).toBeNull();

    // 4. Strict effectSafe cross-grade gate remains enforced on 35102511 (grade 4 != witnessed grade 0)
    const effectGuide0 = buildCnStaticHandoffGuide({
      sourceSnapshotId: live,
      characterId: 103002,
      actorId: 'actor-103002',
      skillId: 10300210,
      actionId: 'ruby-h',
      startedAtMs: 0,
      grade: 0,
      next: { actorId: 'actor-103002', inputType: 4, skillId: 10300213 },
    });
    const effectGuide4 = buildCnStaticHandoffGuide({
      sourceSnapshotId: live,
      characterId: 103002,
      actorId: 'actor-103002',
      skillId: 10300210,
      actionId: 'ruby-h',
      startedAtMs: 0,
      grade: 4,
      next: { actorId: 'actor-103002', inputType: 4, skillId: 10300213 },
    });
    expect(effectGuide0?.effectSafe).not.toBeNull();
    expect(effectGuide4?.effectSafe).toBeNull();
    expect(effectGuide4?.reasons).toContain('static-handoff-effect-grade-unmeasured');

    // 5. 3217420 frozen behavior remains strictly unchanged (conflicting 10101010/1 stays null without exact grade)
    expect(lookupCnStaticHandoffEntry({ characterId: 101010, controlId: 10101010, formIndex: 1 })).toBeNull();
    expect(lookupCnStaticHandoffEntry({
      characterId: 101010,
      controlId: 10101010,
      formIndex: 1,
      sourceContext: { predecessorControlId: 10101010, predecessorFormIndex: 0, inputGesture: 'tap', grade: 1 },
    })).toBeNull();
  });
});
