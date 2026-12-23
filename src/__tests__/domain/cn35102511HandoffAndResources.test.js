import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import betaEffects from '../../data/cn3217420LoadoutEffects.json';
import liveEffects from '../../data/cn35102511LoadoutEffects.json';
import liveGraph from '../../data/cn35102511LoadoutNativeSources.json';
import liveLoadout from '../../data/cn35102511LoadoutCatalog.json';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {resolveCnEnemyPreset} from '../../data/cnEnemyPresets';
import {getCnHeroSpecialResources,normalizeCnInitialSpecialResources} from '../../domain/cnHeroSpecialResources';
import {CN_PLANNING_MODE,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {loadCnCharacterRuntimeSource} from '../../data/cnCharacterRuntimeSource';
import {CN_STATIC_HANDOFF_CATALOG,lookupCnStaticHandoffEntry,lookupCnStaticNormalRoute} from '../../domain/cnStaticHandoffCatalog';
import {listCnChargeTierPresets} from '../../domain/cnChargeTierPresets';
import {projectCnHandoffRuler,projectCnPlanningTimeline,resolveCnActionSwitchSnapPoints,resolveCnCooldownReadySnapPoints,resolveCnNextPresentationHint,resolveCnPlanningAppendSuggestion,resolveCnStaticHandoffGuide,resolveCnStaticNormalChainPlan,snapCnHandoffRuler} from '../../domain/cnPlanningTimeline';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {projectCnHeroSpecialResources} from '../../simulation/projection/projectCnHeroSpecialResources';
import {getCnHitIndex,listActionHits,projectHitDetail,projectHitOrigins} from '../../simulation/projection/cnHitProvenanceProjection';
import {supportedCnEquipmentGradeSkills} from '../../simulation/mechanics/cnEquipmentEvents';
import {compileCnLoadoutAttributes} from '../../simulation/mechanics/cnLoadoutAttributes';
import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../../simulation/mechanics/cnPlayerSwitchState';
import {CN_LIVE_35102511_SOURCE_ID as live,CN_PUBLIC_BETA_SOURCE_ID as beta} from '../../simulation/compiler/cnSourceSnapshot';

describe('35102511 planning evidence',()=>{
  it('binds every previously admitted grade on the live graph and adds all 15 new ones',()=>{
    const bound=supportedCnEquipmentGradeSkills(liveEffects);
    const previous=supportedCnEquipmentGradeSkills(betaEffects);
    const controls=new Map(liveGraph.controls.map(row=>[row.controlId,row]));
    expect(bound).toHaveLength(previous.length+15);
    for(const old of previous){
      const current=bound.find(row=>row.skillId===old.skillId&&row.level===old.level&&row.entryRowId===old.entryRowId);
      const native=controls.get(current.subSkillId);
      expect(current).toMatchObject({controlSource:native.source,overrides:old.overrides??[],
        bindingEvidence:{sourceSnapshotId:live,controlId:native.controlId,objects:native.objectKeys.length}});
    }
    expect(liveEffects.sets.filter(row=>row.supported)).toHaveLength(betaEffects.sets.filter(row=>row.supported).length);
  });

  it('admits all 95 formerly pending 35102511 slots through the production loadout resolver',async()=>{
    const recovered=new Set([1900110,1900190,1900400,1900420,1900650,1900780,1900880,1901010,1901020,
      1901060,1901070,1901090,1901100,1901110,1901120,1901130,1901150,1901160,1901190]);
    const catalog=withCnBossLoadoutReference({...liveLoadout,effects:liveEffects});
    const nativeGrades=catalog.tables.soulessence_grade.filter(row=>recovered.has(row.skillId));
    expect(nativeGrades).toHaveLength(95);
    for(const grade of nativeGrades){
      const item=catalog.tables.soulessence.find(row=>row.id===grade.soulessenceId);
      const hero=catalog.tables.hero.find(row=>item.validProfession===0||item.validProfession===row.position);
      const admission=compileCnLoadoutAttributes({catalog,hero,actor:{
        playerSwitchPolicy:CN_CONTROLLED_HERO_ACTION_POLICY,
        loadout:{soulessenceId:item.id,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:grade.grade},
      }});
      expect(admission.resolvedEffects,`${item.displayName} 星${grade.grade}`).toContainEqual(expect.objectContaining({
        skillEntryId:grade.skillId,level:grade.skillLv,profile:expect.objectContaining({
          bindingEvidence:expect.objectContaining({sourceSnapshotId:live}),
        }),
      }));
    }
    const planningCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:planningCatalog});
    const failures=[];
    for(const grade of nativeGrades.filter(row=>row.grade===0)){
      const item=catalog.tables.soulessence.find(row=>row.id===grade.soulessenceId);
      const character=catalog.tables.hero.find(row=>item.validProfession===0||item.validProfession===row.position);
      const characterId=character.id;
      const hero=await loadCnCharacterRuntimeSource(characterId,live);
      const action=createCnPlanningActionDraft({catalog:planningCatalog,characterId,id:'cast',
        skillId:planningCatalog.characters.find(row=>row.characterId===characterId).actions.find(row=>row.actionKind==='star-skill').skillId});
      const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],
        actions:[action],observationMs:5000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,
          soulessenceId:item.id,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0}},hero,catalog));
      try{
        const settled=createCanonicalHeadlessCombatCore({gameData:input.gameData}).replayCnHandoffInput(input);
        expect(settled.simulation.cnActionProgramRuns.mainSkillLifecycles)
          .toContainEqual(expect.objectContaining({actionId:'cast'}));
      }catch(error){
        failures.push({skillId:grade.skillId,name:item.displayName,error:error.message});
      }
    }
    expect(failures).toEqual([]);
  });

  it('keeps authored old drafts and abyss rooms on their exact snapshots',()=>{
    const older=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===beta);
    const newer=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const oldDraft=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:{...older,sourceSnapshotId:undefined}});
    const newDraft=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:newer});
    expect(resolveCnPlanningSource(oldDraft).catalog).toBe(older);
    expect(resolveCnPlanningSource(newDraft).catalog).toBe(newer);
    expect(resolveCnPlanningSource(normalizeCnPlanning({mode:CN_PLANNING_MODE})).status)
      .toBe('source-unavailable');
    expect(resolveCnPlanningSource({...newDraft,source:{...newDraft.source,packageBuilds:older.packageBuilds}}).status)
      .toBe('source-unavailable');
    const boss={enemyId:400121,packId:20002019,level:100,abyssRoomId:35400,spawnObjectId:5};
    expect(()=>resolveCnEnemyPreset(beta,boss)).toThrow();
    expect(resolveCnEnemyPreset(live,boss)).toMatchObject({name:'森彩灵蝶',level:100,
      abyss:{roomId:35400,attributeMultipliers:{5:56000}}});
  });

  it('uses observed 业火 only, with no editable or invented opening amount',()=>{
    expect(getCnHeroSpecialResources(104001,beta,{includeReadOnly:true})).toEqual([]);
    expect(getCnHeroSpecialResources(104001,live)).toEqual([]);
    expect(getCnHeroSpecialResources(104001,live,{includeReadOnly:true})).toEqual([
      {elementId:104001132,name:'业火',capacity:6,min:0,editableInitial:false},
    ]);
    expect(normalizeCnInitialSpecialResources(101010,{'101010115':50},live)).toEqual({'101010115':50});
    expect(()=>normalizeCnInitialSpecialResources(104001,{'104001132':1},live)).toThrow();
    const event={elementId:104001132,actorId:'actor-104001',actionId:'skill',timeMs:200,sourceSequencePath:[10,0],
      before:0,after:4,kind:'native-counter'};
    const scenario={sourceSnapshot:{id:live},time:{durationMs:1500},actors:[{id:event.actorId,characterId:104001}]};
    expect(projectCnHeroSpecialResources(scenario,[])).toEqual([]);
    expect(projectCnHeroSpecialResources(scenario,[event])).toMatchObject([
      {name:'业火',editableInitial:false,initial:null,finalValue:4,samples:[{timeMs:200,delta:4}]},
    ]);
  });

  it('uses independently witnessed eight-way handoffs, A3 and both charge stages',()=>{
    const data=JSON.parse(readFileSync(new URL('../../data/cn35102511HandoffCatalog.json',import.meta.url),'utf8'));
    expect(data.reference.planningSourceSnapshotId).toBe(live);
    expect(data.characterIds).toHaveLength(24);
    for(const row of data.entries){
      const transitionKinds = ['normal-attack','charged-attack','star-skill','ultimate','dodge','perfect-parry','plunging-attack','switch'];
      expect(Object.keys(row.transitions)).toEqual(transitionKinds);
      for(const key of ['naturalStopDeltaMs','bestCutoffDeltaMs','lastDamageDeltaMs'])
        if(Number.isFinite(row[key]))expect(row[key] % 20).toBe(0);
      for(const guide of Object.values(row.transitions)){
        expect(guide.reasons??[]).not.toContain('handoff-insufficient-sp');
        expect(guide.reasons??[]).not.toContain('compound-successor-unmeasured');
        expect(guide.reasons??[]).not.toContain('damage-evidence-unbound');
        for(const key of ['safeDeltaMs','earliestDeltaMs','sustainedDeltaMs','predecessorStopDeltaMs','effectSafeDeltaMs'])
          if(Number.isFinite(guide[key]))expect(guide[key] % 20).toBe(0);
        if(guide.safeDeltaMs!=null)expect(guide.safeDeltaMs).toBeLessThanOrEqual(row.naturalStopDeltaMs);
      }
    }
    expect(lookupCnStaticHandoffEntry({sourceSnapshotId:beta,characterId:104001,controlId:10400103})).toBeNull();
    expect(lookupCnStaticHandoffEntry({sourceSnapshotId:live,characterId:104001,controlId:10400103})).not.toBeNull();
    expect(lookupCnStaticNormalRoute(104001,'open',0,live).steps.filter(([,control])=>control===3)
      .map(([, ,form])=>form)).toEqual([0,1,2,3]);
    expect(listCnChargeTierPresets(104001,10400110,live).map(row=>[row.chargeDurationMs,row.targetFormIndex]))
      .toEqual([[null,0],[120,1],[1200,2]]);
    expect(data.entries.filter(row=>row.characterId===104001&&row.compound?.inputControlId===10400110)
      .map(row=>[row.compound.chargeDurationMs,row.compound.tailFormIndex])).toEqual([[120,1],[1200,2]]);
  });

  it('consumes measured tactical handoffs and the exact opening dodge-attack without a report',()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const characterId=101003,actorId='actor-101003';
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,grade:0,firstPassiveStartup:0};
    const make=(skillId,id,startMs)=>createCnPlanningActionDraft({catalog,characterId,skillId,id,startMs,
      ...(skillId===10100301?{normalInputMode:'tap'}:{})});
    const guide=(actions,actionKind,skillId)=>resolveCnStaticHandoffGuide({actions,actionKind,skillId,
      sourceSnapshotId:live,actorId,baseline,observationMs:30000});
    expect(guide([make(10100301,'a',0)],'dodge',10100314)).toMatchObject({status:'verified',
      earliest:{inputAtMs:20},safe:{inputAtMs:220}});
    const dodge=make(10100314,'d',0);
    expect(guide([dodge],'normal-attack',10100301)).toMatchObject({status:'verified',safe:{inputAtMs:20}});
    const actions=[dodge,make(10100301,'da',20)];
    const projected=projectCnPlanningTimeline({planning,actions,baseline,teamSlots:[{characterId}]});
    expect(projected.find(row=>row.id==='da')).toMatchObject({provisionalDerived:true,
      display:{variantKey:'dodge-attack'},displayDurationMs:740});
    expect(guide(actions,'star-skill',10100312)).toMatchObject({status:'verified',
      earliest:{inputAtMs:40},safe:{inputAtMs:760}});
  });

  it('places the eight Chiyo normal inputs synchronously and matches the live Worker forms',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const characterId=104001,skillId=10400101;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100};
    const teamSlots=[{characterId}];
    const ids=Array.from({length:10},(_,i)=>`input-${i}`);
    const chain=resolveCnStaticNormalChainPlan({planning,characterId,skillId,startMs:2000,ids,baseline,teamSlots});
    expect(chain?.status).toBe('ready');
    expect(chain.actions.map(row=>row.startMs)).toEqual([2000,2260,2960,3500,4020,4400,5380,6300]);
    const preview=projectCnPlanningTimeline({planning,actions:chain.actions,baseline,teamSlots});
    expect(preview).toHaveLength(8);
    expect(preview.every(row=>row.displayDurationMs>0&&row.sourceSnapshotId===live)).toBe(true);
    const runtime=createCnPlanningWorkerRuntime();
    const result=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots,baseline,actions:chain.actions,observationMs:16000}});
    expect(result.ok,result.error).toBe(true);
    expect(result.report.identity.sourceSnapshotId).toBe(live);
    const actual=chain.actions.map(({id})=>result.report.mainSkillLifecycles.find(row=>row.actionId===id));
    expect(actual.map(row=>[row.startedAtMs,row.controlId,row.formIndex])).toEqual(chain.route
      .map(row=>[row.startMs,row.controlId,row.formIndex]));
    expect(resolveCnStaticHandoffGuide({sourceSnapshotId:beta,actions:chain.actions.slice(0,1),skillId,inputType:1})).toBeNull();
  });

  it('places Chiyo normals after a single E at the witnessed link or in the following idle window',async()=>{
    const characterId=104001,skillId=10400101;
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1};
    const teamSlots=[{characterId}];
    const opening=createCnPlanningActionDraft({catalog,id:'opening-e',characterId,skillId:10400112,startMs:0});
    const options={planning,baseline,teamSlots,actions:[opening],observationMs:30000};
    const ids=Array.from({length:8},(_,i)=>`normal-${i}`);
    const offsets=[0,260,960,1500,2020,2400,3380,4300];
    const runtime=createCnPlanningWorkerRuntime();

    for(const [startMs,expectedStartMs] of [[10000,10000],[3440,3440],[undefined,1520]]){
      const expectedTimes=offsets.map(offset=>expectedStartMs+offset);
      const taps=expectedTimes.map((time,index)=>createCnPlanningActionDraft({catalog,id:ids[index],characterId,
        skillId,startMs:time,normalInputMode:'tap'}));
      const replay=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{...options,actions:[opening,...taps]}});
      expect(replay.ok,replay.error).toBe(true);
      const actual=taps.map(({id})=>replay.report.mainSkillLifecycles.find(row=>row.actionId===id));
      const plan=resolveCnStaticNormalChainPlan({...options,characterId,skillId,ids,startMs});
      expect(plan?.status,`static start ${expectedStartMs}`).toBe('ready');
      expect(plan.actions.map(row=>row.startMs)).toEqual(expectedTimes);
      expect(plan.route.map(row=>[row.startMs,row.controlId,row.formIndex]))
        .toEqual(actual.map(row=>[row.startedAtMs,row.controlId,row.formIndex]));
      const preview=projectCnPlanningTimeline({...options,actions:[opening,...plan.actions]})
        .filter(row=>ids.includes(row.id));
      expect(preview).toHaveLength(8);
      expect(preview.every(row=>row.displayDurationMs>0)).toBe(true);
    }

    const late={...options,characterId,skillId,ids,startMs:10000};
    // Live 35102511 always activates P1 natively, so firstPassiveStartup:1 keeps the 0ms static plan.
    expect(resolveCnStaticNormalChainPlan({...late,baseline:{...baseline,firstPassiveStartup:1}})?.status).toBe('ready');
    for(const override of [
      {startMs:1500},{startMs:3420},{observationMs:14300},
      {baseline:{...baseline,grade:1}},
      {baseline:{...baseline,nativeLoadout:1}},
      {teamSlots:[...teamSlots,{characterId:101010}]},
      {petDeployments:[{ownerActorId:`actor-${characterId}`,petId:500639}]},
      {actions:[opening,{id:'another-input',type:'skill',actorCharacterId:characterId,skillId:10400112,startMs:8000}]},
    ]){
      expect(resolveCnStaticNormalChainPlan({...late,...override})).toBeNull();
    }
  });

  it('shows official names and live-only effects on actual Chiyo report and provenance rows',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const characterId=104001;
    const actions=[[12,0,'E'],[13,5000,'R']].map(([slot,startMs,id])=>
      createCnPlanningActionDraft({catalog,characterId,skillId:characterId*100+slot,startMs,id}));
    const runtime=createCnPlanningWorkerRuntime();
    const result=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,actions,
      teamSlots:[{characterId}],observationMs:14000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,
        initialEnergy:100,nativePanel:1,grade:4}}});
    expect(result.ok,result.error).toBe(true);
    const {report}=result;
    expect(report.specialResources).toContainEqual(expect.objectContaining({
      elementId:104001132,name:'业火',editableInitial:false,capacity:6,finalValue:6,
    }));
    expect(report.timelineOverlays.buffBars).toContainEqual(expect.objectContaining({
      elementId:104001605,sourceSnapshotId:live,label:'定弦 · 暴击率',isCoreBuff:true,isInternalControl:false,
    }));
    const index=getCnHitIndex(report,'live-Chiyo');
    const [{selection}]=listActionHits(index,'E');
    expect(projectHitDetail(index,selection).context).toMatchObject({
      skill:{name:'百斩·一瞬'},familyName:'百斩·一瞬',elementLabel:'暗',
    });
    expect(projectHitOrigins(index,selection).nodes.some(node=>[node.title,node.subtitle]
      .some(label=>label?.includes('百斩·一瞬')))).toBe(true);
  });

  it('executes the live grade-six Han and Terara derived moves',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    for(const [characterId,inputs,controlId,formIndex] of [
      [101003,[[12,0]],10100343,0],
      [108001,[[12,0],[10,5380]],10800110,1],
    ]){
      const actions=inputs.map(([slot,startMs],i)=>createCnPlanningActionDraft({catalog,characterId,
        skillId:characterId*100+slot,startMs,id:`input-${i}`}));
      const result=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,teamSlots:[{characterId}],
        actions,observationMs:14000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:6,nativePanel:1,characterLevel:50}}});
      expect(result.ok,result.error).toBe(true);
      expect(result.report.mainSkillLifecycles).toContainEqual(expect.objectContaining({controlId,formIndex}));
    }
  });

  it('retains edit-fast handoff cutoffs for Chiyo A8/E->H and Summer early-cut E->brave spear',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0};

    // 1. Chiyo E -> A1..A8 -> H -> E -> H in edit-fast: both H forms truncate to verified cutoffs.
    const route=lookupCnStaticNormalRoute(104001,'star-skill',0,live);
    const chiyoActions=[
      createCnPlanningActionDraft({catalog,characterId:104001,skillId:10400112,startMs:0,id:'e1'}),
      ...route.steps.map(([d],i)=>createCnPlanningActionDraft({
        catalog,characterId:104001,skillId:10400101,startMs:route.entryDeltaMs+d,id:`a${i+1}`,normalInputMode:'tap',
      })),
      createCnPlanningActionDraft({catalog,characterId:104001,skillId:10400110,startMs:7200,id:'h1'}),
      createCnPlanningActionDraft({catalog,characterId:104001,skillId:10400112,startMs:14000,id:'e2'}),
      createCnPlanningActionDraft({catalog,characterId:104001,skillId:10400110,startMs:15520,id:'h2'}),
    ];
    const chiyoRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',policy:'edit-partial-v1',
      options:{planning,teamSlots:[{characterId:104001}],actions:chiyoActions,observationMs:30000,baseline},
    });
    expect(chiyoRes.ok,chiyoRes.error).toBe(true);
    expect(chiyoRes.report.identity?.sourceSnapshotId).toBe(live);
    expect(chiyoRes.report.sourceHandoffContexts).toContainEqual(expect.objectContaining({
      actionId:'h1',predecessorControlId:10400105,
    }));
    expect(chiyoRes.report.sourceHandoffContexts).toContainEqual(expect.objectContaining({
      actionId:'h2',predecessorControlId:10400112,
    }));
    const chiyoProj=projectCnPlanningTimeline({
      planning,actions:chiyoActions,report:chiyoRes.report,current:true,baseline,
      baselinesByCharacter:{104001:baseline},teamSlots:[{characterId:104001}],initialActorId:'actor-104001',
    });
    const chiyoNormals=chiyoProj.filter(a=>a.id.startsWith('a'));
    expect(chiyoNormals.map(a=>a.shortName)).toEqual(['A1','A2','A3-1','A3-2','A3-3','A3-4','A4','A5']);
    expect(chiyoNormals.map(a=>a.timelineName)).toEqual([
      '普攻 1段','普攻 2段','普攻 3段·第1击','普攻 3段·第2击','普攻 3段·第3击','普攻 3段·第4击','普攻 4段','普攻 5段',
    ]);
    const staticChain=resolveCnStaticNormalChainPlan({
      planning,actions:[chiyoActions[0]],report:null,current:false,characterId:104001,skillId:10400101,
      ids:['sa1','sa2','sa3','sa4','sa5','sa6','sa7','sa8'],baseline,
      baselinesByCharacter:{104001:baseline},teamSlots:[{characterId:104001}],initialActorId:'actor-104001',
    });
    expect(staticChain?.status).toBe('ready');
    const staticProj=projectCnPlanningTimeline({
      planning,actions:[chiyoActions[0],...staticChain.actions],report:null,current:false,baseline,
      baselinesByCharacter:{104001:baseline},teamSlots:[{characterId:104001}],initialActorId:'actor-104001',
    }).filter(a=>a.id.startsWith('sa'));
    expect(staticProj.map(a=>a.shortName)).toEqual(['A1','A2','A3-1','A3-2','A3-3','A3-4','A4','A5']);
    const h1=chiyoProj.find(a=>a.id==='h1');
    const h2=chiyoProj.find(a=>a.id==='h2');
    expect(h1.optimalDisplayCutoffMs).toBe(1540);
    expect(h1.displayDurationMs).toBe(1540);
    expect(h2.optimalDisplayCutoffMs).toBe(1540);
    expect(h2.displayDurationMs).toBe(1540);
    const chiyoRSug=resolveCnPlanningAppendSuggestion({
      planning,actions:chiyoActions,projectedActions:chiyoProj,report:chiyoRes.report,current:true,
      staticHandoffCatalog:true,sourceSnapshotId:live,characterId:104001,skillId:10400113,
      baseline,baselinesByCharacter:{104001:baseline},teamSlots:[{characterId:104001}],initialActorId:'actor-104001',
    });
    expect(chiyoRSug.startMs).toBe(15520+1540);
    expect(chiyoRSug.source).toBe('safe');

    // 2. Summer E@0 -> H@1500 (E earliest cut, 300ms earlier than 1800ms) keeps brave-spear safe handoffs.
    const summerActions=[
      createCnPlanningActionDraft({catalog,characterId:109002,skillId:10900212,startMs:0,id:'se1'}),
      createCnPlanningActionDraft({catalog,characterId:109002,skillId:10900210,startMs:1500,id:'sh1'}),
    ];
    const summerRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',policy:'edit-partial-v1',
      options:{planning,teamSlots:[{characterId:109002}],actions:summerActions,observationMs:30000,baseline},
    });
    expect(summerRes.ok,summerRes.error).toBe(true);
    const summerProj=projectCnPlanningTimeline({
      planning,actions:summerActions,report:summerRes.report,current:true,baseline,
      baselinesByCharacter:{109002:baseline},teamSlots:[{characterId:109002}],initialActorId:'actor-109002',
    });
    const sh1=summerProj.find(a=>a.id==='sh1');
    expect(sh1.skillId).toBe(10900241);
    expect(sh1.optimalDisplayCutoffMs).toBe(2820);
    expect(sh1.displayDurationMs).toBe(2820);
    const summerASug=resolveCnPlanningAppendSuggestion({
      planning,actions:summerActions,projectedActions:summerProj,report:summerRes.report,current:true,
      staticHandoffCatalog:true,sourceSnapshotId:live,characterId:109002,skillId:10900201,
      baseline,baselinesByCharacter:{109002:baseline},teamSlots:[{characterId:109002}],initialActorId:'actor-109002',
    });
    expect(summerASug.source).toBe('safe');
    expect(summerASug.startMs).toBe(1500+3400);
    expect(summerASug.guide?.status).toBe('verified');
  },120000);

  it('provides non-adjacent cooldown-ready snaps and bidirectional action<->switch snaps (with & without entry skill)',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0};

    // 1. Non-adjacent cooldown-ready snap aligns upward to 20ms grid (16008.5144 -> 16020)
    //    and stays independent of pure two-action safe handoff (15900).
    const cdPoints=resolveCnCooldownReadySnapPoints({
      cooldownBars:[
        {actionId:'e1',ownerActionId:'e1',actorId:'actor-109002',skillId:10900212,startMs:0,readyMs:16008.5144},
        {actionId:'e2',ownerActionId:'e2',actorId:'actor-109002',skillId:10900212,startMs:16500,readyMs:32500},
      ],
      actorId:'actor-109002',skillId:10900212,type:'skill',
      excludedActionIds:new Set(['e2']),durationMs:30000,sourceSnapshotId:live,
    });
    expect(cdPoints).toHaveLength(1);
    expect(cdPoints[0]).toMatchObject({kind:'cooldownReady',inputAtMs:16020,snapEligible:true});

    const ruler=projectCnHandoffRuler({
      guide:{
        source:'static-catalog',status:'verified',
        next:{actorId:'actor-109002',inputType:3,skillId:10900212},
        safe:{inputAtMs:15900,effectiveAtMs:15900,evidence:'static'},
      },
      extraPoints:cdPoints,
      timeToPx:ms=>(ms/30000)*3000,
      minimumGapPx:12,
    });
    expect(snapCnHandoffRuler(ruler,(15900/30000)*3000)).toMatchObject({kind:'safe',inputAtMs:15900});
    expect(snapCnHandoffRuler(ruler,(16020/30000)*3000)).toMatchObject({kind:'cooldownReady',inputAtMs:16020});

    // 2. Action -> Switch snap works for any real teammate (not only 199001).
    const e1=createCnPlanningActionDraft({catalog,characterId:109002,skillId:10900212,startMs:0,id:'e1'});
    const actionToSwitchPoints=resolveCnActionSwitchSnapPoints({
      actions:[e1],projectedActions:[{...e1,optimalDisplayCutoffMs:1500}],
      type:'switch',actorId:'actor-109002',targetActorId:'actor-104001',
      referenceMs:1800,durationMs:30000,sourceSnapshotId:live,
    });
    expect(actionToSwitchPoints.map(p=>[p.label,p.inputAtMs])).toEqual([
      ['合轴切人',20],
      ['收招切人',1500],
    ]);

    // 3. Real 35102511 switch WITH entry skill (Summer 10900221) vs WITHOUT entry skill (Chiyo 24s carry CD).
    const teamSlots=[{characterId:109002},{characterId:104001}];
    const swActions=[
      e1,
      createCnPlanningSwitchDraft({catalog,id:'sw1',actorCharacterId:109002,targetCharacterId:104001,startMs:1800}),
      createCnPlanningSwitchDraft({catalog,id:'sw2',actorCharacterId:104001,targetCharacterId:109002,startMs:5000}),
      createCnPlanningSwitchDraft({catalog,id:'sw3',actorCharacterId:109002,targetCharacterId:104001,startMs:8000}),
    ];
    const swRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',policy:'edit-partial-v1',
      options:{planning,teamSlots,initialActorId:'actor-109002',actions:swActions,observationMs:30000,
        baseline,baselinesByCharacter:{109002:baseline,104001:baseline}},
    });
    expect(swRes.ok,swRes.error).toBe(true);
    const swProj=projectCnPlanningTimeline({
      planning,actions:swActions,report:swRes.report,current:true,baseline,
      baselinesByCharacter:{109002:baseline,104001:baseline},teamSlots,initialActorId:'actor-109002',
    });

    // Summer sw2@5000 triggered entry skill 10900221 -> truncated to 2280ms & verified handoff for E (+2320ms) / A (+2840ms)
    const summerEntry=swProj.find(a=>a.sourceInputActionId==='sw2'&&a.sourceSwitchTriggerPhase==='on-enter');
    expect(summerEntry).toBeTruthy();
    expect(summerEntry.optimalDisplayCutoffMs).toBe(2280);
    expect(summerEntry.displayDurationMs).toBe(2280);
    const afterSummerEntryE=resolveCnStaticHandoffGuide({
      actions:swActions.slice(0,3),projectedActions:swProj,report:swRes.report,current:true,
      sourceSnapshotId:live,actorId:'actor-109002',skillId:10900212,actionKind:'star-skill',observationMs:30000,
    });
    expect(afterSummerEntryE).toMatchObject({status:'verified',safe:{inputAtMs:5000+2320}});
    // Must NOT emit a no-entry switch snap at 5000ms since entry skill triggered.
    const summerSwitchPoints=resolveCnActionSwitchSnapPoints({
      actions:swActions.slice(0,3),projectedActions:swProj,report:swRes.report,
      type:'skill',actorId:'actor-109002',durationMs:30000,sourceSnapshotId:live,
    });
    expect(summerSwitchPoints).toHaveLength(0);

    // Chiyo sw3@8000 has NO entry skill (on 24s carry CD) -> snaps to earliest legal input frame 8000ms!
    const chiyoSwitchPoints=resolveCnActionSwitchSnapPoints({
      actions:swActions,projectedActions:swProj,report:swRes.report,
      type:'skill',actorId:'actor-104001',durationMs:30000,sourceSnapshotId:live,
    });
    expect(chiyoSwitchPoints).toContainEqual(expect.objectContaining({
      kind:'switchHandoff',label:'切入最早输入',inputAtMs:8000,snapEligible:true,
    }));
  },120000);

  it('keeps live normal-chain display blocks contiguous across route intervals after full and edit-fast reports',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0,nativePanel:1,characterLevel:50};
    const chainFor=(characterId,prefix=[])=>{
      const hero=catalog.characters.find(row=>row.characterId===characterId);
      const route=lookupCnStaticNormalRoute(characterId,'open',0,live);
      const ids=route.steps.map((_,index)=>`normal-${characterId}-${index}`);
      const plan=resolveCnStaticNormalChainPlan({planning,actions:prefix,characterId,
        skillId:hero.normalChain.entrySkillId,startMs:prefix.length?undefined:0,
        ids,autoStart:true,baseline,teamSlots:[{characterId}],initialActorId:`actor-${characterId}`,
        observationMs:30000});
      expect(plan?.status, String(characterId)).toBe('ready');
      return {route,actions:[...prefix,...plan.actions]};
    };
    const contiguous=(actions,report,current)=>{
      const projected=projectCnPlanningTimeline({planning,actions,report,current,baseline,
        teamSlots:[{characterId:actions[0].actorCharacterId}],initialActorId:`actor-${actions[0].actorCharacterId}`,
        observationMs:30000});
      const normal=projected.filter(row=>row.type==='skill'&&row.actionKind==='normal-attack')
        .sort((a,b)=>a.startMs-b.startMs);
      expect(normal.length).toBeGreaterThan(1);
      for(let i=0;i<normal.length-1;i+=1)
        expect(normal[i].startMs+normal[i].displayDurationMs).toBe(normal[i+1].startMs);
      return projected;
    };
    const cases=[
      [104001,[]],
      [104001,[createCnPlanningActionDraft({catalog,characterId:104001,skillId:10400112,startMs:0,id:'e'})]],
      [111001,[]],
    ];
    for(const characterId of CN_STATIC_HANDOFF_CATALOG.characterIds){
      const {actions}=chainFor(characterId);
      contiguous(actions,null,false);
    }
    for(const [characterId,prefix] of cases){
      const {route,actions}=chainFor(characterId,prefix);
      const entries=route.steps.map(([,control,form])=>lookupCnStaticHandoffEntry({
        sourceSnapshotId:live,characterId,controlId:characterId*100+control,formIndex:form,
        actionKind:'normal-attack',
      }));
      expect(entries.every(Boolean)).toBe(true);
      for(let i=0;i<route.steps.length-1;i+=1){
        const routeGap=route.steps[i+1][0]-route.steps[i][0];
        expect(routeGap).toBeGreaterThanOrEqual(entries[i].transitions['normal-attack'].safeDeltaMs);
      }
      contiguous(actions,null,false);
      const options={planning,teamSlots:[{characterId}],initialActorId:`actor-${characterId}`,
        actions,observationMs:30000,baseline};
      for(const resultMode of ['full','edit-fast']){
        const response=await runtime({kind:'cn-planning',bossScope:true,resultMode,options});
        expect(response.ok,response.error).toBe(true);
        contiguous(actions,response.report,true);
      }
    }
  },180000);

  it('keeps stale tactical static handoffs, full 500ms dodge occupancy, and decoupled 3-dodge cooldown bars/snaps',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0,nativePanel:1,characterLevel:50};
    const chiyoId=104001,actorId='actor-104001';
    const makeDodge=(id,startMs,characterId=chiyoId)=>createCnPlanningActionDraft({
      catalog,characterId,skillId:characterId*100+14,id,startMs,
    });
    const makeNormal=(id,startMs,characterId=chiyoId)=>createCnPlanningActionDraft({
      catalog,characterId,skillId:characterId*100+1,id,startMs,normalInputMode:'tap',
    });

    // 1. Stale tactical actions (dodge / perfect-parry / plunging-attack) retain verified static handoffs
    const staleDodge={...makeDodge('d1',0),actorId,actionKind:'dodge',inputActionKind:'dodge',timing:{status:'stale'}};
    expect(resolveCnStaticHandoffGuide({
      actions:[staleDodge],projectedActions:[staleDodge],report:null,current:false,
      sourceSnapshotId:live,actorId,skillId:10400114,actionKind:'dodge',observationMs:30000,
    })).toMatchObject({status:'verified',earliest:{inputAtMs:500},safe:{inputAtMs:500}});

    const staleParry={
      ...createCnPlanningActionDraft({catalog,characterId:chiyoId,skillId:10400127,id:'p1',startMs:0}),
      actorId,actionKind:'perfect-parry',inputActionKind:'perfect-parry',timing:{status:'stale'},
    };
    expect(resolveCnStaticHandoffGuide({
      actions:[staleParry],projectedActions:[staleParry],report:null,current:false,
      sourceSnapshotId:live,actorId,skillId:10400114,actionKind:'dodge',observationMs:30000,
    })).toMatchObject({status:'verified',safe:{inputAtMs:expect.any(Number)}});

    const stalePlunge={
      ...createCnPlanningActionDraft({catalog,characterId:chiyoId,skillId:10400111,id:'j1',startMs:0}),
      actorId,actionKind:'plunging-attack',inputActionKind:'plunging-attack',timing:{status:'stale'},
    };
    expect(resolveCnStaticHandoffGuide({
      actions:[stalePlunge],projectedActions:[stalePlunge],report:null,current:false,
      sourceSnapshotId:live,actorId,skillId:10400101,actionKind:'normal-attack',observationMs:30000,
    })).toMatchObject({status:'verified',safe:{inputAtMs:1020}});

    // 2. Dodge visual occupancy: 500ms standalone & consecutive (unsettled + settled + stale), 20ms when early-cut by A
    const soloDodgeUnsettled=projectCnPlanningTimeline({
      planning,actions:[makeDodge('d1',0)],baseline,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
    });
    expect(soloDodgeUnsettled.find(a=>a.id==='d1').displayDurationMs).toBe(500);

    const doubleDodgeActions=[makeDodge('d1',0),makeDodge('d2',500)];
    const doubleUnsettled=projectCnPlanningTimeline({
      planning,actions:doubleDodgeActions,baseline,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
    });
    expect(doubleUnsettled.find(a=>a.id==='d1').displayDurationMs).toBe(500);
    expect(doubleUnsettled.find(a=>a.id==='d2').displayDurationMs).toBe(500);

    const interruptedUnsettled=projectCnPlanningTimeline({
      planning,actions:[makeDodge('d1',0),makeNormal('a1',20)],baseline,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
    });
    expect(interruptedUnsettled.find(a=>a.id==='d1').displayDurationMs).toBe(20);

    // Xiaoyu (nat=1320, dodge->dodge=500) also displays 500ms standalone/consecutive and 100ms when cut by A@100
    const xiaoyuDouble=projectCnPlanningTimeline({
      planning,actions:[makeDodge('xd1',0,101010),makeDodge('xd2',500,101010)],baseline,
      teamSlots:[{characterId:101010}],initialActorId:'actor-101010',
    });
    expect(xiaoyuDouble.find(a=>a.id==='xd1').displayDurationMs).toBe(500);
    expect(xiaoyuDouble.find(a=>a.id==='xd2').displayDurationMs).toBe(500);
    const xiaoyuCut=projectCnPlanningTimeline({
      planning,actions:[makeDodge('xd1',0,101010),makeNormal('xa1',100,101010)],baseline,
      teamSlots:[{characterId:101010}],initialActorId:'actor-101010',
    });
    expect(xiaoyuCut.find(a=>a.id==='xd1').displayDurationMs).toBe(100);

    // 3. 3-dodge 1.0s cooldown bar projection (both edit-fast & full) + static/settled cooldown-ready snaps (native Q16 51 ticks = 1020ms -> 2020ms)
    const tripleDodgeActions=[makeDodge('d1',0),makeDodge('d2',500),makeDodge('d3',1000)];
    // 0-Worker static fallback
    expect(resolveCnCooldownReadySnapPoints({
      cooldownBars:[],actions:tripleDodgeActions,actorId,skillId:10400114,actionKind:'dodge',
      durationMs:30000,sourceSnapshotId:live,
    })).toEqual([expect.objectContaining({
      kind:'cooldownReady',label:'闪避冷却就绪',inputAtMs:2020,snapEligible:true,sourceActionId:'d3',
    })]);
    // Dragging d3 itself excludes d3 -> only 2 dodges remain -> no cooldown point
    expect(resolveCnCooldownReadySnapPoints({
      cooldownBars:[],actions:tripleDodgeActions,actorId,skillId:10400114,actionKind:'dodge',
      excludedActionIds:new Set(['d3']),durationMs:30000,sourceSnapshotId:live,
    })).toEqual([]);
    // 1.2s window reset (>1200ms gap between d1 and d3) -> no cooldown triggered
    expect(resolveCnCooldownReadySnapPoints({
      cooldownBars:[],actions:[makeDodge('d1',0),makeDodge('d2',500),makeDodge('d3',1220)],
      actorId,skillId:10400114,actionKind:'dodge',durationMs:30000,sourceSnapshotId:live,
    })).toEqual([]);

    for(const resultMode of ['edit-fast','full']){
      const res=await runtime({
        kind:'cn-planning',bossScope:true,resultMode,
        options:{planning,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,actions:tripleDodgeActions,observationMs:10000,baseline},
      });
      expect(res.ok,`triple dodge ${resultMode}: ${res.error}`).toBe(true);
      const dodgeCdBars=(res.report.timelineOverlays?.cooldownBars??[]).filter(
        bar=>bar.actorId===actorId&&(bar.actionKind==='dodge'||bar.skillSlot===101),
      );
      expect(dodgeCdBars,`dodge CD bar in ${resultMode}`).toHaveLength(1);
      expect(dodgeCdBars[0]).toMatchObject({
        actorId,skillId:10400114,skillSlot:101,actionKind:'dodge',startMs:1000,baseEndMs:2000,readyMs:2020,chargesAfter:0,maxCharges:3,
      });
      const settledProj=projectCnPlanningTimeline({
        planning,actions:tripleDodgeActions,report:res.report,current:true,baseline,
        teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
      });
      expect(settledProj.map(a=>a.displayDurationMs)).toEqual([500,500,500]);
      // Pure two-action handoff stays decoupled at 1500ms; independent cooldown snap sits at 2020ms
      const pureGuide=resolveCnStaticHandoffGuide({
        actions:tripleDodgeActions,projectedActions:settledProj,report:res.report,current:true,
        sourceSnapshotId:live,actorId,skillId:10400114,actionKind:'dodge',observationMs:10000,
      });
      expect(pureGuide).toMatchObject({status:'verified',earliest:{inputAtMs:1500},safe:{inputAtMs:1500}});
      const cdSnaps=resolveCnCooldownReadySnapPoints({
        cooldownBars:res.report.timelineOverlays.cooldownBars,actions:tripleDodgeActions,
        actorId,skillId:10400114,actionKind:'dodge',durationMs:10000,sourceSnapshotId:live,
      });
      expect(cdSnaps).toEqual([expect.objectContaining({
        kind:'cooldownReady',label:'闪避冷却就绪',inputAtMs:2020,snapEligible:true,
      })]);
      const ruler=projectCnHandoffRuler({guide:pureGuide,extraPoints:cdSnaps,timeToPx:ms=>ms/10});
      expect(snapCnHandoffRuler(ruler,200)?.inputAtMs).toBe(2020);
      expect(snapCnHandoffRuler(ruler,151)?.inputAtMs).toBe(1500);
    }

    // 4th dodge at exact snapped cooldown-ready 2020ms succeeds in real Worker (while 2000ms is rejected)
    const fourthTooEarly=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',
      options:{planning,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
        actions:[...tripleDodgeActions,makeDodge('d4',2000)],observationMs:10000,baseline},
    });
    expect(fourthTooEarly.ok).toBe(false);
    const fourthReady=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',
      options:{planning,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
        actions:[...tripleDodgeActions,makeDodge('d4',2020)],observationMs:10000,baseline},
    });
    expect(fourthReady.ok,fourthReady.error).toBe(true);

    // Settled interrupted dodge@0 -> A@20 retains 20ms displayDurationMs
    const cutRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',
      options:{planning,teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
        actions:[makeDodge('d1',0),makeNormal('a1',20)],observationMs:10000,baseline},
    });
    expect(cutRes.ok,cutRes.error).toBe(true);
    const cutProj=projectCnPlanningTimeline({
      planning,actions:[makeDodge('d1',0),makeNormal('a1',20)],report:cutRes.report,current:true,baseline,
      teamSlots:[{characterId:chiyoId}],initialActorId:actorId,
    });
    expect(cutProj.find(a=>a.id==='d1').displayDurationMs).toBe(20);
  },180000);

  it('r61: auto-appends Xiaoyu R->H->A1->A2->A3->H on safe points, preserves A3->H ruler/derivation preview across grades 0/4/6 (0-Worker & settled), and keeps dodge-attack intact',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const characterId=101010,actorId='actor-101010';
    const makeDraft=(id,skillId,startMs,extra={})=>createCnPlanningActionDraft({
      catalog,id,characterId,skillId,startMs,
      ...(skillId===10101001?{normalInputMode:'tap'}:{}),
      ...extra,
    });

    const expectedSequence=[
      {id:'r1',skillId:10101013,actionKind:'ultimate',startMs:0,controlId:10101013,formIndex:0,variantName:null,badge:null},
      {id:'h1',skillId:10101010,actionKind:'charged-attack',startMs:5160,controlId:10101042,formIndex:1,variantName:'强化特殊重击',badge:'强特'},
      {id:'a1',skillId:10101001,actionKind:'normal-attack',startMs:6180,controlId:10101001,formIndex:1,variantName:'强化普攻 1/3',badge:'强1'},
      {id:'a2',skillId:10101001,actionKind:'normal-attack',startMs:7400,controlId:10101004,formIndex:1,variantName:'强化普攻 2/3',badge:'强2'},
      {id:'a3',skillId:10101001,actionKind:'normal-attack',startMs:8840,controlId:10101005,formIndex:1,variantName:'强化普攻 3/3',badge:'强3'},
      {id:'h2',skillId:10101010,actionKind:'charged-attack',startMs:9740,controlId:10101042,formIndex:1,variantName:'强化特殊重击',badge:'强特'},
    ];

    for(const grade of [0,4,6]){
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1,grade};
      const baselinesByCharacter={[characterId]:baseline};

      // A. 0-Worker mode (no report): sequential click-append R -> H -> A -> A -> A -> H lands on exact safe points
      const zeroWorkerDrafts=[];
      for(const step of expectedSequence){
        const projected=projectCnPlanningTimeline({
          planning,actions:zeroWorkerDrafts,report:null,current:false,
          baseline,baselinesByCharacter,teamSlots:[{characterId}],initialActorId:actorId,
        });
        const suggestion=resolveCnPlanningAppendSuggestion({
          actions:zeroWorkerDrafts,projectedActions:projected,report:null,current:false,
          staticHandoffCatalog:true,sourceSnapshotId:live,actorId,characterId,
          skillId:step.skillId,actionKind:step.actionKind,
          baseline,baselinesByCharacter,observationMs:30000,
        });
        expect(suggestion.startMs,`grade ${grade} 0-Worker append ${step.id}`).toBe(step.startMs);
        if(step.startMs>0){
          expect(suggestion.source,`grade ${grade} 0-Worker source ${step.id}`).toBe('safe');
          expect(suggestion.guide?.status).toBe('verified');
          expect(suggestion.guide?.reasons??[]).not.toContain('unverified-derived-handoff');
        }
        zeroWorkerDrafts.push(makeDraft(step.id,step.skillId,suggestion.startMs));
      }

      // 0-Worker projected timeline displays all derived variant names, badges, and live sourceSnapshotId
      const zeroWorkerProj=projectCnPlanningTimeline({
        planning,actions:zeroWorkerDrafts,report:null,current:false,
        baseline,baselinesByCharacter,teamSlots:[{characterId}],initialActorId:actorId,
      });
      for(const step of expectedSequence.slice(1)){
        const row=zeroWorkerProj.find(a=>a.id===step.id);
        expect(row,`grade ${grade} 0-Worker row ${step.id}`).toMatchObject({
          provisionalDerived:true,
          skillId:step.controlId,
          name:step.variantName,
          timelineName:step.variantName,
          display:{variantName:step.variantName,badge:step.badge,evidence:{sourceSnapshotId:live}},
        });
        expect(row.displayDurationMs).toBeGreaterThan(0);
      }

      // 0-Worker live drag presentation hint past A3 (both raw drafts and projected actions)
      const draftsBeforeH2=zeroWorkerDrafts.slice(0,5);
      for(const actionList of [draftsBeforeH2,zeroWorkerProj.slice(0,5)]){
        expect(resolveCnNextPresentationHint({
          actions:actionList,report:null,current:false,targetStartMs:8860,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101010,formIndex:2,display:{variantName:'强化重击',badge:'强'}});
        expect(resolveCnNextPresentationHint({
          actions:actionList,report:null,current:false,targetStartMs:9740,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101042,formIndex:1,display:{variantName:'强化特殊重击',badge:'强特'}});
        expect(resolveCnNextPresentationHint({
          actions:actionList,report:null,current:false,targetStartMs:10280,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101010,formIndex:2,display:{variantName:'强化重击',badge:'强'}});
        expect(resolveCnNextPresentationHint({
          actions:actionList,report:null,current:false,targetStartMs:15000,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toBeNull();
      }

      // B. Real core Worker settlement (edit-fast + full)
      for(const resultMode of ['edit-fast','full']){
        const settledRes=await runtime({
          kind:'cn-planning',bossScope:true,resultMode,
          options:{planning,teamSlots:[{characterId}],initialActorId:actorId,
            actions:zeroWorkerDrafts,observationMs:30000,baseline,baselinesByCharacter},
        });
        expect(settledRes.ok,`grade ${grade} ${resultMode}: ${settledRes.error}`).toBe(true);
        const {report}=settledRes;
        for(const step of expectedSequence){
          const life=report.mainSkillLifecycles.find(row=>row.actionId===step.id);
          expect(life,`grade ${grade} ${resultMode} lifecycle ${step.id}`).toMatchObject({
            controlId:step.controlId,formIndex:step.formIndex,
          });
        }
        const settledProj=projectCnPlanningTimeline({
          planning,actions:zeroWorkerDrafts,report,current:true,
          baseline,baselinesByCharacter,teamSlots:[{characterId}],initialActorId:actorId,
        });
        for(const step of expectedSequence.slice(1)){
          const row=settledProj.find(a=>a.id===step.id);
          expect(row,`grade ${grade} ${resultMode} display ${step.id}`).toMatchObject({
            skillId:step.controlId,
            name:step.variantName,
            timelineName:step.variantName,
            display:{variantName:step.variantName,badge:step.badge,evidence:{sourceSnapshotId:live}},
          });
        }

        // Settled drag ruler for Heavy past Enhanced A3 (8840ms): earliest 8860ms & safe 9740ms, zero unverified degradation
        const dragGuide=resolveCnStaticHandoffGuide({
          actions:draftsBeforeH2,projectedActions:settledProj.slice(0,5),report,current:true,
          sourceSnapshotId:live,actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          baseline,baselinesByCharacter,observationMs:30000,
        });
        expect(dragGuide,`grade ${grade} ${resultMode} A3->H guide`).toMatchObject({
          status:'verified',
          earliest:{inputAtMs:8860},
          safe:{inputAtMs:9740},
        });
        expect(dragGuide.reasons).not.toContain('unverified-derived-handoff');
        const ruler=projectCnHandoffRuler({guide:dragGuide,timeToPx:ms=>ms/10});
        expect(ruler.points.map(p=>[p.kind,p.inputAtMs])).toEqual(expect.arrayContaining([
          ['earliest',8860],
          ['safe',9740],
        ]));

        // Settled live presentation hints across all 4 drag regions
        expect(resolveCnNextPresentationHint({
          actions:zeroWorkerDrafts,report,current:true,actionId:'h2',targetStartMs:8860,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101010,formIndex:2,display:{variantName:'强化重击',badge:'强'}});
        expect(resolveCnNextPresentationHint({
          actions:zeroWorkerDrafts,report,current:true,actionId:'h2',targetStartMs:9740,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101042,formIndex:1,display:{variantName:'强化特殊重击',badge:'强特'}});
        expect(resolveCnNextPresentationHint({
          actions:zeroWorkerDrafts,report,current:true,actionId:'h2',targetStartMs:10280,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toMatchObject({controlId:10101010,formIndex:2,display:{variantName:'强化重击',badge:'强'}});
        expect(resolveCnNextPresentationHint({
          actions:zeroWorkerDrafts,report,current:true,actionId:'h2',targetStartMs:15000,
          actorId,characterId,skillId:10101010,actionKind:'charged-attack',
          sourceSnapshotId:live,baseline,baselinesByCharacter,
        })).toBeNull();
      }
    }

    // C. Xiaoyu 35102511 dodge -> A (10101015 at verified 100ms) priority remains untouched
    const dodgeActions=[makeDraft('d1',10101014,0),makeDraft('da1',10101001,100)];
    const dodgeProj=projectCnPlanningTimeline({
      planning,actions:dodgeActions,report:null,current:false,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade:0,firstPassiveStartup:0},
      teamSlots:[{characterId}],initialActorId:actorId,
    });
    expect(dodgeProj.find(a=>a.id==='da1')).toMatchObject({
      provisionalDerived:true,
      skillId:10101015,
      actionKind:'dodge-attack',
      display:{variantKey:'dodge-attack',variantName:'闪避普攻',shortName:'闪A'},
    });
  },180000);

  it('r61-R2: grade-4 Xiaoyu R->H->normal-chain->H lands on exact 6180/7400/8840/9740ms with zero damage-interrupted in edit-fast and full, while genuine early cut stays flagged',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const characterId=101010,actorId='actor-101010';
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1,grade:4};
    const baselinesByCharacter={[characterId]:baseline};
    const makeDraft=(id,skillId,startMs)=>createCnPlanningActionDraft({
      catalog,id,characterId,skillId,startMs,
      ...(skillId===10101001?{normalInputMode:'tap'}:{}),
    });

    // 1. Start with R@0 -> H@5160, then run Worker resultMode: 'normal-chain'
    const prefix=[makeDraft('r1',10101013,0),makeDraft('h1',10101010,5160)];
    const startSug=resolveCnPlanningAppendSuggestion({
      actions:prefix,
      projectedActions:projectCnPlanningTimeline({planning,actions:prefix,report:null,baseline,baselinesByCharacter}),
      report:null,current:false,staticHandoffCatalog:true,sourceSnapshotId:live,
      actorId,characterId,skillId:10101001,actionKind:'normal-attack',
      baseline,baselinesByCharacter,observationMs:30000,
    });
    expect(startSug).toMatchObject({startMs:6180,source:'safe'});

    const normalChainIds=['nc-1','nc-2','nc-3','nc-4','nc-5','nc-6','nc-7'];
    const ncRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'normal-chain',
      options:{
        planning,teamSlots:[{characterId}],initialActorId:actorId,actions:prefix,
        observationMs:30000,baseline,baselinesByCharacter,
        normalChain:{ids:normalChainIds,characterId,skillId:10101001,startMs:startSug.startMs},
      },
    });
    expect(ncRes.ok,ncRes.error).toBe(true);
    expect(ncRes.report.kind).toBe('cn-headless-timeline-preview');
    expect(Array.isArray(ncRes.report.displayFacts)).toBe(true);
    const ncActions=ncRes.report.normalChainPlan.actions;
    expect(ncActions.map(a=>a.startMs)).toEqual([6180,7400,8840]);

    // 2. Append H after normal-chain -> lands at exact 9740ms (10101042/1 强化特殊重击)
    const afterChain=[...prefix,...ncActions];
    const h2Sug=resolveCnPlanningAppendSuggestion({
      actions:afterChain,
      projectedActions:projectCnPlanningTimeline({planning,actions:afterChain,report:ncRes.report,current:true,baseline,baselinesByCharacter}),
      report:ncRes.report,current:true,staticHandoffCatalog:true,sourceSnapshotId:live,
      actorId,characterId,skillId:10101010,actionKind:'charged-attack',
      baseline,baselinesByCharacter,observationMs:30000,
    });
    expect(h2Sug).toMatchObject({startMs:9740,source:'safe'});
    const fullActions=[...afterChain,makeDraft('h2',10101010,h2Sug.startMs)];

    // 3. Same-key edit-fast right after normal-chain preview (same runtime instance shares `last` cache!)
    const editFastChain=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',policy:'edit-partial-v1',
      options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:afterChain,observationMs:30000,baseline,baselinesByCharacter},
    });
    expect(editFastChain.ok,editFastChain.error).toBe(true);
    expect(editFastChain.report.kind).toBe('cn-edit-fast-report');
    const editFastChainProj=projectCnPlanningTimeline({
      planning,actions:afterChain,report:editFastChain.report,current:true,baseline,baselinesByCharacter,
    });
    expect(editFastChainProj.filter(a=>a.completion?.status==='damage-interrupted')).toEqual([]);

    // 4. Full report on R->H->A1->A2->A3->H: all 6 actions settled with 0 missing hits / 0 damage-interrupted
    const fullRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:fullActions,observationMs:30000,baseline,baselinesByCharacter},
    });
    expect(fullRes.ok,fullRes.error).toBe(true);
    expect(fullRes.report.kind).toBe('cn-headless-result-report');
    expect(fullRes.report.mainSkillLifecycles.filter(l=>fullActions.some(a=>a.id===l.actionId)).map(l=>[l.actionId,l.controlId,l.formIndex])).toEqual([
      ['r1',10101013,0],['h1',10101042,1],['nc-1',10101001,1],['nc-2',10101004,1],['nc-3',10101005,1],['h2',10101042,1],
    ]);
    for(const completion of fullRes.report.actionCompletions){
      expect(completion.status,completion.actionId).not.toBe('damage-interrupted');
      expect(completion.confirmedMissingCount,completion.actionId).toBe(0);
    }

    // 5. Genuine early cut (H2 dragged early to 8860ms, cutting A3 before its damage finishes) MUST still be flagged damage-interrupted in full
    const earlyCutActions=[...afterChain,makeDraft('h2',10101010,8860)];
    const earlyCutRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:earlyCutActions,observationMs:30000,baseline,baselinesByCharacter},
    });
    expect(earlyCutRes.ok,earlyCutRes.error).toBe(true);
    const a3Completion=earlyCutRes.report.actionCompletions.find(c=>c.actionId==='nc-3');
    expect(a3Completion).toMatchObject({status:'damage-interrupted'});
    expect(a3Completion.confirmedMissingCount).toBeGreaterThan(0);
  },180000);

  it('r62-R3: aligns hitstop-shifted live 35102511 static handoff guide with observed interruptWindows without coupling SP/CD',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const runtime=createCnPlanningWorkerRuntime();
    const characterId=101010,actorId='actor-101010';
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1,grade:4};
    const baselinesByCharacter={[characterId]:baseline};
    const makeDraft=(id,skillId,startMs)=>createCnPlanningActionDraft({
      catalog,id,characterId,skillId,startMs,
      ...(skillId===10101001?{normalInputMode:'tap'}:{}),
    });

    const prefix=[
      makeDraft('h0',10101010,0),
      ...[1740,2100,2720,3520,4040].map((ms,i)=>makeDraft(`a${i+1}`,10101001,ms)),
      makeDraft('d1',10101014,4540),
    ];
    const [fastRes,fullRes]=await Promise.all([
      runtime({kind:'cn-planning',bossScope:true,resultMode:'edit-fast',
        options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:prefix,observationMs:30000,baseline,baselinesByCharacter}}),
      runtime({kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:prefix,observationMs:30000,baseline,baselinesByCharacter}}),
    ]);
    expect(fastRes.ok,fastRes.error).toBe(true);
    expect(fullRes.ok,fullRes.error).toBe(true);

    for(const report of [fastRes.report,fullRes.report]){
      const guideE=resolveCnStaticHandoffGuide({
        actions:prefix,report,current:true,sourceSnapshotId:live,actorId,characterId,
        skillId:10101012,actionKind:'star-skill',baseline,baselinesByCharacter,observationMs:30000,
      });
      expect(guideE).toMatchObject({
        status:'verified',naturalStopMs:6100,
        earliest:{inputAtMs:4860},safe:{inputAtMs:4860},
      });
      // Pure two-action timing must remain decoupled from SP (0 SP still calibrates R to 4860ms)
      const zeroSpGuideR=resolveCnStaticHandoffGuide({
        actions:prefix,report,current:true,sourceSnapshotId:live,actorId,characterId,
        skillId:10101013,actionKind:'ultimate',
        baseline:{...baseline,initialEnergy:0},baselinesByCharacter:{[characterId]:{...baseline,initialEnergy:0}},
        observationMs:30000,
      });
      expect(zeroSpGuideR).toMatchObject({
        status:'verified',naturalStopMs:6100,
        earliest:{inputAtMs:4860},safe:{inputAtMs:4860},
      });
    }

    const withE=[...prefix,makeDraft('e1',10101012,4860)];
    const settledE=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',policy:'edit-partial-v1',
      options:{planning,teamSlots:[{characterId}],initialActorId:actorId,actions:withE,observationMs:30000,baseline,baselinesByCharacter},
    });
    expect(settledE,settledE.error).toMatchObject({ok:true,partial:false,editOverlay:null});
    for(const comp of settledE.report.actionCompletions){
      expect(comp.status,comp.actionId).not.toBe('damage-interrupted');
      expect(comp.confirmedMissingCount,comp.actionId).toBe(0);
    }
  },120000);
});
