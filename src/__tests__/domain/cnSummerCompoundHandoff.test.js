import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {projectCnPlanningTimeline,projectCnHandoffRuler,resolveCnPlanningAppendSuggestion,
  resolveCnStaticHandoffGuide,resolveCnStaticNormalChainPlan,snapCnHandoffRuler} from '../../domain/cnPlanningTimeline';

const hero=109002,actorId='actor-109002',skillId=10900201;
const sourceSnapshotId='cn-pc-3217420-planning';
const ids=['next0','next1','next2','next3','next4','next5'];
const openingTimes=[0,380,740,1540,2460,3620];
const axis1=[0,1800,7640,8800,9880,15720,16880,17960,22540];
const axis2=[0,1800,5200,6360,7440,10840,12000,13080,17660];
let worker,drafts,reference,planning;

function draft(slot,startMs,id,chargeDurationMs=null){
  return drafts.createCnPlanningActionDraft({id,characterId:hero,skillId:hero*100+slot,startMs,chargeDurationMs,
    normalInputMode:slot===1?'tap':null});
}

function options(actions,{grade=0,nativePanel=grade>0?1:0,initialEnergy=100,teamSlots=[{characterId:hero}]}={}){
  return {planning,actions,teamSlots,initialActorId:actorId,observationMs:30000,
    baseline:{...reference,grade,nativePanel,initialEnergy,characterLevel:50}};
}

const run=(input,resultMode='timeline')=>worker({kind:'cn-planning',bossScope:true,resultMode,options:input});
const guide=(input,report=null,extra={})=>resolveCnStaticHandoffGuide({...input,report,actorId,skillId,
  actionKind:'normal-attack',sourceSnapshotId,...extra});
const view=(input,report=null)=>projectCnPlanningTimeline({...input,report,current:report!=null});
const plan=(input,startMs,report=null)=>resolveCnStaticNormalChainPlan({...input,characterId:hero,ids,startMs,report,current:report!=null});
const formed=(result,selected)=>result.report.mainSkillLifecycles.filter(life=>selected.includes(life.actionId))
  .map(life=>[life.controlId,life.formIndex,life.startedAtMs]);

describe('3217420 Summer compound heavy and normal inputs',()=>{
  beforeAll(async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    const [runtime,draftApi,calculation]=await Promise.all([import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation')]);
    worker=runtime.createCnPlanningWorkerRuntime();
    drafts=draftApi;
    reference=calculation.CN_PLANNING_REFERENCE_BASELINE;
    planning=drafts.createCurrentCnPlanning();
  });
  afterAll(()=>{vi.unstubAllEnvs();vi.resetModules();});

  it('follows the two registered buff lifetimes and trims every witnessed heavy on both audit axes',async()=>{
    for(const starts of [axis1,axis2]){
      const actions=[12,10,1,1,10,1,1,13,10].map((slot,i)=>draft(slot,starts[i],`p${i}`));
      const input=options(actions);
      expect(view(input).filter(row=>row.inputSkillId===10900210).map(row=>row.displayDurationMs)).toEqual([3400,3400,3400]);
      const result=await run(input,'full');
      expect(result.ok,result.error).toBe(true);
      const rows=view(input,result.report).filter(row=>row.inputSkillId===10900210);
      expect(rows.map(row=>[row.startMs,row.displayDurationMs,row.optimalDisplayNaturalDurationMs])).toEqual(
        [1,4,8].map(index=>[starts[index],3400,5840]));
      expect(rows.every(row=>row.display.variantKey==='brave-spear'&&row.compoundHandoff?.tailFormIndex===1)).toBe(true);
      if(starts!==axis1)continue;
      const bars=result.report.timelineOverlays.buffBars;
      expect(bars.filter(row=>row.elementId===109002157).map(row=>[row.startMs,row.endMs])).toEqual([
        [0,3360],[8800,11440],[16880,22060],[22060,24100],
      ]);
      const courage=bars.filter(row=>row.elementId===109002157),bonus=bars.find(row=>row.elementId===109002438);
      expect(courage.every(row=>row.label==='勇毅'&&row.isCoreBuff&&row.coreBuffRole==='core-stance'&&!row.isInternalControl)).toBe(true);
      expect(bonus).toMatchObject({label:'投枪伤害提高',isCoreBuff:true,coreBuffRole:'core-buff',isInternalControl:false,startMs:0,endMs:8020});
      expect(bonus.effectSummary).toContain('印记');
      const internal=bars.filter(row=>[109002379,109002383,109002384,109002393,109002415].includes(row.elementId));
      expect(internal.some(row=>row.elementId===109002379)).toBe(true);
      expect(internal.every(row=>row.isInternalControl&&!row.isCoreBuff)).toBe(true);
    }
  });

  it.each([0,1,2,3,4,5,6])('uses the grade %s composite clock starting at H for E and R',async grade=>{
    for(const [slot,start] of [[12,1800],[13,4580]]){
      const actions=[draft(slot,0,'prefix'),draft(10,start,'heavy')];
      const input=options(actions,{grade});
      const cutoff=grade===0?3400:4420,natural=grade===0?5840:6120,tailForm=grade===0?1:2;
      const safeAt=start+cutoff;
      const row=view(input).at(-1);
      expect(row).toMatchObject({startMs:start,displayDurationMs:cutoff,optimalDisplayNaturalDurationMs:natural,
        display:{variantName:'重击 · 勇毅投枪'},compoundHandoff:{tailFormIndex:tailForm,grade,tailStartDeltaMs:1560},
        effectiveHoldDurationMs:1560,effectiveHoldEvidence:{inputActionId:'heavy',inputStartMs:start,source:'static-verified-release'}});
      const staticGuide=guide(input);
      expect(staticGuide).toMatchObject({status:'verified',actionId:'heavy',naturalStopMs:start+natural,
        safe:{inputAtMs:safeAt},presentation:[{skillId:10900204,formIndex:0}]});
      expect(snapCnHandoffRuler(projectCnHandoffRuler({guide:staticGuide,timeToPx:ms=>ms/10}),safeAt/10))
        .toMatchObject({kind:'safe',inputAtMs:safeAt});
      const chain=plan(input,safeAt);
      expect(plan(input,safeAt-20)).toMatchObject({status:'blocked',nextReadyMs:safeAt});
      expect(chain).toMatchObject({status:'ready'});
      expect(chain.actions.map(row=>row.startMs)).toEqual([safeAt,safeAt+1160]);
      const rejected=await run({...input,actions:[...actions,draft(1,safeAt-20,'too-early')]});
      expect(rejected.ok).toBe(false);
      const accepted=await run({...input,actions:[...actions,...chain.actions]});
      expect(accepted.ok,accepted.error).toBe(true);
      expect(formed(accepted,ids)).toEqual([[10900204,0,safeAt],[10900205,0,safeAt+1160]]);
      const tail=accepted.report.triggeredSkillGroups.find(row=>row.actionId==='heavy').finalActionId;
      expect(formed(accepted,[tail])).toEqual([[10900241,tailForm,start+1560]]);
      expect(guide(input,accepted.report,{handoffQuery:{actorId,actionId:tail,next:{actorId,skillId,inputType:1}}}))
        .toMatchObject({actionId:'heavy',executingActionId:tail,safe:{inputAtMs:safeAt}});
      const later=await run({...input,actions:[...actions,draft(1,safeAt+20,'after')]});
      expect(later.ok,later.error).toBe(true);
      expect(formed(later,['after'])).toEqual([[10900204,0,safeAt+20]]);
    }
  });

  it.each([
    [0, [0,1800,5200,6360,7440], 10260, 13280, 16020],
    [6, [0,1800,6220,7380,8460], 12320, 12880, 15020],
  ])('binds grade %s second spear to the measured prefix and its five successors',async (grade,starts,r,h,e)=>{
    const actions=[12,10,1,1,10].map((slot,index)=>draft(slot,starts[index],`second-${index}`));
    const input=options(actions,{grade});
    const root=actions.at(-1);
    const staticR=guide(input,null,{skillId:10900213,actionKind:'ultimate'});
    expect(staticR).toMatchObject({status:'verified',uncertainInputAtMs:root.startMs+1560,safe:{inputAtMs:r}});
    expect(snapCnHandoffRuler(projectCnHandoffRuler({guide:staticR,timeToPx:ms=>ms/10}),r/10))
      .toMatchObject({kind:'safe',inputAtMs:r});
    expect(view(input).at(-1)).toMatchObject({displayDurationMs:r-root.startMs,effectiveHoldDurationMs:1560});
    const full=await run(input,'full');
    expect(full.ok,full.error).toBe(true);
    expect(view(input,full.report).at(-1)).toMatchObject({displayDurationMs:r-root.startMs,effectiveHoldDurationMs:1560});
    expect(guide(input,full.report,{current:true,skillId:10900213,actionKind:'ultimate'}))
      .toMatchObject({status:'verified',safe:{inputAtMs:r}});
    expect(resolveCnPlanningAppendSuggestion({...input,actorId,skillId:10900213,actionKind:'ultimate',
      staticHandoffCatalog:true,report:full.report,current:true})).toMatchObject({startMs:r,source:'safe'});
    const cooldownMods=full.report.effects.cooldownModifications;
    if(grade===6)expect(cooldownMods).toEqual(expect.arrayContaining([expect.objectContaining({actorId,slot:3})]));
    const modified={...full.report,effects:{...full.report.effects,cooldownModifications:[...cooldownMods,{actorId,slot:4}]}};
    expect(guide(input,modified,{current:true,skillId:10900213,actionKind:'ultimate'})).toMatchObject({status:'candidate'});
    expect(view(input,modified).at(-1).displayDurationMs).toBe(grade?4420:3400);
    expect(guide(input,null,{skillId:10900210,actionKind:'charged-attack'})).toMatchObject({status:'verified',safe:{inputAtMs:h}});
    expect(guide(input,null,{skillId:10900212,actionKind:'star-skill'})).toMatchObject({status:'verified',safe:{inputAtMs:e}});
    expect(guide(input,null,{type:'switch',targetCharacterId:199001})).toMatchObject({status:'verified',safe:{inputAtMs:root.startMs+20}});
    const rQuery={actorId,actionId:root.id,next:{actorId,inputType:4,skillId:10900213,gesture:'tap'}};
    for(const report of [null,full.report]){
      const blocks=view(input,report);
      expect(blocks[2]).toMatchObject({skillId:10900204,inputSkillId:10900201,normalInputMode:'tap'});
      expect(blocks[3]).toMatchObject({skillId:10900205,inputSkillId:10900201,normalInputMode:'tap'});
      const fromBlocks=extra=>resolveCnStaticHandoffGuide({...input,actions:blocks,report,current:report!=null,
        handoffQuery:rQuery,...extra});
      expect(snapCnHandoffRuler(projectCnHandoffRuler({guide:fromBlocks({}),timeToPx:ms=>ms/10}),r/10))
        .toMatchObject({kind:'safe',inputAtMs:r});
      for(const edit of [{normalInputMode:null},{inputSkillId:10900204},{startMs:blocks[2].startMs+20}]){
        expect(fromBlocks({actions:blocks.map((block,index)=>index===2?{...block,...edit}:block)}))
          .not.toMatchObject({status:'verified',safe:{inputAtMs:r}});
      }
      if(report)expect(fromBlocks({current:false})).not.toMatchObject({status:'verified',safe:{inputAtMs:r}});
    }
    const acceptedR={...input,actions:[...actions,draft(13,r,'stop')]};
    const rReport=await run(acceptedR,'full');
    expect(rReport.ok,rReport.error).toBe(true);
    expect(view(acceptedR,rReport.report).find(row=>row.id===root.id))
      .toMatchObject({optimalDisplayCutoffMs:r-root.startMs,displayDurationMs:r-root.startMs});

    const zero={...input,baseline:{...input.baseline,initialEnergy:0}};
    const zeroFull=await run(zero,'full');
    expect(zeroFull.ok,zeroFull.error).toBe(true);
    const aDelta=grade?4420:3400,aAt=root.startMs+aDelta;
    for(const report of [null,zeroFull.report]){
      expect(view(zero,report).at(-1)).toMatchObject({displayDurationMs:aDelta,optimalDisplayCutoffMs:aDelta});
      expect(guide(zero,report,{current:report!=null,skillId:10900213,actionKind:'ultimate'}))
        .toMatchObject({status:'candidate',safe:null});
      expect(guide(zero,report,{current:report!=null})).toMatchObject({status:'verified',safe:{inputAtMs:aAt}});
    }
    expect(await run({...zero,actions:[...actions,draft(13,r,'rejected-r')]},'full'))
      .toMatchObject({ok:false,error:expect.stringContaining('CN insufficient SP')});
    const acceptedA=await run({...zero,actions:[...actions,draft(1,aAt,'stop-a')]},'full');
    expect(acceptedA.ok,acceptedA.error).toBe(true);
    expect(acceptedA.report.actionCompletions.find(row=>row.actionId===root.id))
      .toMatchObject({confirmedMissingCount:0});
  });

  it('leaves the spear cast running after switching and excludes an R that spent its opening SP',async()=>{
    const actions=[12,10,1,1,10].map((slot,i)=>draft(slot,[0,1800,5200,6360,7440][i],`sp-${i}`));
    const switched=drafts.createCnPlanningSwitchDraft({id:'leave',actorCharacterId:hero,targetCharacterId:199001,startMs:7460});
    const team=options([...actions,switched],{initialEnergy:0,teamSlots:[{characterId:hero},{characterId:199001}]});
    const teamResult=await run(team,'full');
    expect(teamResult.ok,teamResult.error).toBe(true);
    expect(view(team).find(row=>row.id==='sp-4')).toMatchObject({displayDurationMs:3400,optimalDisplayCutoffMs:3400});
    expect(teamResult.report.teamSwitches.requests).toMatchObject([{id:'leave',timeMs:7460,accepted:true}]);
    // Leaving changes the observed phase boundary. Keep that occupancy when
    // the solo compound witness no longer matches the reported group.
    expect(view(team,teamResult.report).find(row=>row.id==='sp-4'))
      .toMatchObject({displayDurationMs:3300,sourceDurationMs:3300,optimalDisplayCutoffMs:null});

    const spentActions=[draft(13,0,'opening-r'),...actions.map(action=>({...action,startMs:action.startMs+5200}))];
    const spent=options(spentActions);
    const spentFull=await run(spent,'full');
    expect(spentFull.ok,spentFull.error).toBe(true);
    for(const report of [null,spentFull.report]){
      expect(view(spent,report).at(-1)).toMatchObject({displayDurationMs:3400,optimalDisplayCutoffMs:3400});
      expect(guide(spent,report,{current:report!=null,skillId:10900213,actionKind:'ultimate'}))
        .toMatchObject({status:'candidate',safe:null});
    }
    expect(await run({...spent,actions:[...spentActions,draft(13,15460,'second-r')]},'full'))
      .toMatchObject({ok:false,error:expect.stringContaining('CN insufficient SP')});
    const allowed=await run({...spent,actions:[...spentActions,draft(1,16040,'next-a')]},'full');
    expect(allowed.ok,allowed.error).toBe(true);
  });

  it.each([
    [0,[0,1800,5200,6360,7440],10260,16020],
    [6,[0,1800,6220,7380,8460],12320,15020],
  ])('uses the grade %s prefix before an existing R or E is moved',async (grade,starts,rAt,eAt)=>{
    const actions=[12,10,1,1,10].map((slot,i)=>draft(slot,starts[i],`move-prefix-${i}`));
    const input=options(actions,{grade});
    for(const [slot,at] of [[13,rAt],[12,eAt]]){
      const oldAxis={...input,actions:[...actions,draft(slot,at+20,'move')]};
      const old=await run(oldAxis,'full');
      expect(old.ok,old.error).toBe(true);
      const proposed={...input,actions:[...actions,draft(slot,at,'move')]};
      const settled=await run(proposed,'full');
      expect(settled.ok,settled.error).toBe(true);
      const blocks=view(oldAxis,old.report).filter(row=>row.id!=='move'&&!row.sourceTriggeredFragment&&row.startMs<=at);
      const next={actorId,inputType:slot===13?4:3,skillId:10900200+slot,gesture:'tap'};
      const read=extra=>resolveCnStaticHandoffGuide({...input,actions:blocks,report:old.report,current:true,
        handoffQuery:{actorId,actionId:actions.at(-1).id,next},...extra});
      const snap=value=>snapCnHandoffRuler(projectCnHandoffRuler({guide:value,timeToPx:ms=>ms/20}),at/20);
      expect(read({})).toMatchObject({status:'verified',safe:{inputAtMs:at}});
      expect(snap(read({}))).toMatchObject({kind:'safe',inputAtMs:at});
      expect(read({report:settled.report})).not.toMatchObject({status:'verified',safe:{inputAtMs:at}});
      expect(read({current:false})).not.toMatchObject({status:'verified',safe:{inputAtMs:at}});
      expect(read({actions:blocks.map((row,i)=>i===0?{...row,id:'changed-opening'}:row)}))
        .not.toMatchObject({status:'verified',safe:{inputAtMs:at}});
      if(slot===13){
        const priorSpend={actorId,actionId:actions[0].id,timeMs:0,trackKey:'selfEnergyChange',delta:-100};
        expect(read({report:{...old.report,deltas:[...old.report.deltas,priorSpend]}}))
          .toMatchObject({status:'candidate',safe:null});
        expect(read({baseline:{...input.baseline,initialEnergy:0}})).toMatchObject({status:'candidate',safe:null});
      }else{
        expect(read({report:{...old.report,timelineReview:null,cooldownReadiness:[]}}))
          .toMatchObject({status:'unknown',safe:null});
        const cooldownReadiness=[{actorId,slot:3,inputSkillId:10900212,ready:false,fromMs:at,nextReadyAtMs:at+20}];
        expect(read({cooldownReadiness})).toMatchObject({status:'candidate',safe:{inputAtMs:at+20}});
        const effects=old.report.effects;
        for(const conflict of [
          {...effects,cooldownModifications:[...effects.cooldownModifications,{actorId,slot:3,actionId:'other',timeMs:at-20}]},
          {...effects,skillIndices:[...effects.skillIndices,{actorId,slot:3,applied:true,timeMs:at-20}]},
        ])expect(read({report:{...old.report,effects:conflict}})).toMatchObject({status:'unknown',safe:null});
      }
    }
  });

  it('distinguishes naked and short heavy and preserves the same-tick uncertainty',async()=>{
    for(const [hold,safeAt,natural,displayDurationMs] of [[null,2040,3520,2040],[120,600,2080,340]]){
      const input=options([draft(10,0,'heavy',hold)],{initialEnergy:0});
      expect(view(input)[0]).toMatchObject({displayDurationMs,optimalDisplayNaturalDurationMs:natural,
        display:{variantName:'重击 · 突刺'},effectiveHoldDurationMs:hold??1560});
      expect(guide(input)).toMatchObject({status:'verified',safe:{inputAtMs:safeAt},naturalStopMs:natural});
      for(const offset of [-20,0,20]){
        const result=await run({...input,actions:[...input.actions,draft(1,safeAt+offset,'after')]});
        expect(result.ok,result.error).toBe(offset>=0);
        if(result.ok)expect(formed(result,['after'])).toEqual([[skillId,0,safeAt+offset]]);
      }
    }
    const full=options([draft(10,0,'heavy')]);
    for(const [next,actionKind,inputType] of [[10900212,'star-skill',3],[10900213,'ultimate',4]]){
      const uncertain=guide(full,null,{skillId:next,actionKind});
      expect(uncertain).toMatchObject({status:'candidate',naturalStopMs:3520,safe:null,skipVerification:true,
        uncertainInputAtMs:1560,
        reasons:expect.arrayContaining(['same-tick-trigger-order-unproven'])});
      expect(projectCnHandoffRuler({guide:uncertain,timeToPx:ms=>ms/10}).points.every(point=>!point.snapEligible)).toBe(true);
      const result=await run({...full,actions:[...full.actions,draft(inputType===3?12:13,1560,'same-tick')]});
      expect(result).toMatchObject({ok:false,error:expect.stringContaining('同帧，需要明确先后顺序')});
    }
    const empty=options([draft(13,0,'r'),draft(10,4580,'heavy')],{initialEnergy:0});
    expect(guide(empty)).toMatchObject({status:'candidate',safe:null});
    expect(await run(empty)).toMatchObject({ok:false,error:expect.stringContaining('CN insufficient SP')});
    const short=options([draft(12,0,'e'),draft(10,1800,'heavy',120)],{grade:6});
    expect(guide(short)).toMatchObject({safe:{inputAtMs:2400},compound:{tailFormIndex:0,tailStartDeltaMs:120}});
    const released=await run({...short,actions:[...short.actions,draft(1,2400,'after')]});
    expect(released.ok,released.error).toBe(true);
    const tail=released.report.triggeredSkillGroups.find(row=>row.actionId==='heavy').finalActionId;
    expect(formed(released,[tail,'after'])).toEqual([[10900241,0,1920],[skillId,0,2400]]);
  });

  it('opens the full six-stage route and resolves an A6 to heavy without a report',async()=>{
    const input=options([]);
    const chain=plan(input,0);
    expect(chain.actions.map(row=>row.startMs)).toEqual(openingTimes);
    expect(chain.presentationHints.map(row=>row.display.stage)).toEqual([1,2,3,4,5,6]);
    const actions=[...chain.actions,draft(10,4700,'heavy')];
    const next={...input,actions};
    expect(view(next)[2].display).toMatchObject({variantName:'普攻 3段',stage:3});
    expect(guide(next)).toMatchObject({safe:{inputAtMs:8100}});
    const result=await run(next);
    expect(result.ok,result.error).toBe(true);
    expect(formed(result,ids)).toEqual(openingTimes.map((ms,i)=>[[10900201,10900202,10900202,10900203,10900204,10900205][i],i===2?1:0,ms]));
    expect(view(next,result.report).find(row=>row.id==='heavy')).toMatchObject({displayDurationMs:3400});
    for(const offset of [-20,0,20]){
      const after=await run({...next,actions:[...actions,draft(1,8100+offset,'after')]});
      expect(after.ok,after.error).toBe(offset>=0);
      if(after.ok)expect(formed(after,['after'])).toEqual([[10900204,0,8100+offset]]);
    }
  });

  it('keeps exact append and explicit time, using the terminal window only when proved',async()=>{
    const input=options([draft(12,0,'e'),draft(10,1800,'heavy')]);
    const suggest=extra=>resolveCnPlanningAppendSuggestion({...input,actorId,skillId,actionKind:'normal-attack',
      sourceSnapshotId,staticHandoffCatalog:true,...extra});
    expect(suggest({})).toMatchObject({startMs:5200,source:'safe'});
    expect(suggest({startMs:5180})).toMatchObject({startMs:5180,source:'explicit'});
    expect(plan(input,7640).presentationHints.map(row=>row.display.stage)).toEqual([5,6]);
    expect(plan(input,7660).presentationHints.map(row=>row.display.stage)).toEqual([1,2,3,4,5,6]);
    const native=options(input.actions,{nativePanel:1,initialEnergy:0});
    const result=await run({...native,actions:[...native.actions,draft(1,5200,'after')]});
    expect(result.ok,result.error).toBe(true);
    expect(formed(result,['after'])).toEqual([[10900204,0,5200]]);
  });

  it('keeps the 30s three-person static projection below 1ms at P95 with full and empty opening SP',()=>{
    const characterIds=[hero,101010,112002];
    const teamSlots=characterIds.map(characterId=>({characterId}));
    for(const initialEnergy of [100,0]){
      const input=options([draft(12,0,'e'),draft(10,1800,'heavy')],{grade:6,initialEnergy,teamSlots});
      const baseline={...input.baseline,characterLevel:100,nativeLoadout:1,soulessenceId:10014,soulessenceLevel:1,
        soulessenceRank:1,soulessenceGrade:0,nativeEquipment:[1010211,1020111,1030111,1040111,1050111]
          .map(id=>({id,level:0,quality:0,grade:0}))};
      input.baselinesByCharacter=Object.fromEntries(characterIds.map(id=>[id,baseline]));
      input.petDeployments=[500001,500537,500092].map((petId,i)=>({petId,ownerActorId:`actor-${characterIds[i]}`,petLevel:100,initialSp:100}));
      const project=()=>[view(input),guide(input),plan(input,6220)];
      for(let i=0;i<100;i++)project();
      const elapsed=[];
      for(let i=0;i<400;i++){
        const started=performance.now();
        project();
        elapsed.push(performance.now()-started);
      }
      const [rows,handoff,chain]=project();
      expect(rows.at(-1).displayDurationMs).toBe(4420);
      expect(handoff.safe.inputAtMs).toBe(6220);
      expect(chain.actions.map(row=>row.startMs)).toEqual([6220,7380]);
      const p95=elapsed.sort((a,b)=>a-b)[379];
      console.log(`Summer 30s / 3 actors / ${initialEnergy} SP P95 ${p95.toFixed(3)}ms`);
      expect(p95).toBeLessThan(1);
    }
  });
});
