import {readFileSync} from 'node:fs';
import {afterAll,expect,it,vi} from 'vitest';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {cnHandoffNextActionKey,indexCnHandoffGuides,indexCnStaticHandoffHints,observeCnHandoffCandidates,
  verifyCnHandoffGuide,withCnHandoffProbe} from '../../simulation/projection/cnHandoffGuides';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,CN_PLANNING_MODE,normalizeCnPlanning} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {projectCnHandoffRuler,projectCnPlanningTimeline,resolveCnStaticHandoffGuide,snapCnHandoffRuler} from '../../domain/cnPlanningTimeline';

vi.hoisted(()=>vi.stubEnv('MODE','cn-boss-public-beta'));
vi.setConfig({testTimeout:30000});
afterAll(()=>vi.unstubAllEnvs());

const sourceSnapshotId='cn-pc-3217420-planning';
const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===sourceSnapshotId);
const loaded=new Map();
const sourceFor=characterId=>{
  if(!loaded.has(characterId)){
    const file=`src/data/generated/cn-character-sources/${sourceSnapshotId}/cnCharacterSource_${characterId}.json`;
    loaded.set(characterId,createImmutableRuntimeSource(JSON.parse(readFileSync(file,'utf8')),source=>[
      source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,
      source.roster,source.summonSource,source.actionPresentations,source.gradeSource,source.runtimeElementDependencies,
    ]));
  }
  return loaded.get(characterId);
};
const skill=(characterId,type)=>characterId*100+[0,1,10,12,13][type];
const action=(characterId,skillId,startMs,id)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});

function fixture(characterId,first,nextType,observationMs=12000,settings={}){
  const actorId=`actor-${characterId}`,nextSkillId=skill(characterId,nextType);
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),teamSlots:[{characterId}],observationMs,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,...settings.baseline},
    actions:settings.actions??[action(characterId,first,0,'a0')]};
  const bind=actions=>applyCnBossReleaseScope(createCnCharacterPlanningInput({...options,actions},sourceFor(characterId)));
  const input=bind(options.actions);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const query={actorId,actionId:'a0',next:{actorId,inputType:nextType,skillId:nextSkillId}};
  const fullOptions={simulationOptions:{captureCnTimelineReview:true}};
  const result=core.replayCnHandoffInput(input,fullOptions);
  const replay=({inputAtMs})=>{
    try{
      return {result:withCnHandoffProbe('a1',()=>core.replayCnHandoffInput(
        bind([...options.actions,action(characterId,nextSkillId,inputAtMs,'a1')]),fullOptions)),actionId:'a1'};
    }catch(error){
      if(error.message==='CN insufficient SP for action a1')return {rejected:true,reason:'insufficient-sp'};
      if(!/来源许可窗口|受到来源输入屏蔽限制|来源冷却尚未恢复/.test(error.message))throw error;
      return {rejected:true};
    }
  };
  return {core,bind,input,result,query,replay};
}

it.each([
  [101003,10100310,3,480],
  [101014,10101412,1,1020],
  [101014,10101413,1,4640],
  [108002,10800213,1,3940],
])('matches the detached source after a real %i follow-up',async(characterId,first,next,at)=>{
  const f=fixture(characterId,first,next,30000);
  const guide=await verifyCnHandoffGuide({...f,query:{...f.query,anchorMs:at-20},maxReplays:2});
  expect(guide).toMatchObject({status:'verified',safe:{inputAtMs:at},missingHitKeys:[],tailContinues:true});
  const deltas=result=>result.simulation.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas
    .filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='a0');
  const branch=characterId===101003?':item:':characterId===101014?':coffin:cast:':':enemy:cast:';
  const independent=rows=>rows.filter(row=>row.hitKey.includes(branch));
  const reference=independent(deltas(f.result));
  const actual=independent(deltas(f.replay({inputAtMs:at}).result));
  expect(reference.length).toBeGreaterThan(0);
  expect(actual).toHaveLength(reference.length);
});

it.each([[4,2080],[5,3180]])('retains Han normal %i item hits after the source stop',async(stage,at)=>{
  const actions=[0,320,960,1500,2360].slice(0,stage).map((time,index)=>({
    ...action(101003,10100301,time,index===stage-1?'a0':`normal-${index}`),normalInputMode:'tap',
  }));
  const f=fixture(101003,10100301,3,30000,{actions});
  const check=(anchorMs,maxReplays)=>verifyCnHandoffGuide({...f,query:{...f.query,anchorMs},maxReplays});
  expect(await check(at-20,1)).toMatchObject({safe:null});
  expect(await check(at-20,2)).toMatchObject({safe:{inputAtMs:at},tailContinues:true,status:'verified'});
});

it.each([
  [103002,10300210,520,540,800,103002047],
  [199008,19900812,900,920,1020,199008026],
])('preserves %i source effects without certifying HP',async(characterId,first,early,onTime,normalAt,elementId)=>{
  const f=fixture(characterId,first,4,30000);
  const check=(fixture,anchorMs,maxReplays)=>verifyCnHandoffGuide({...fixture,
    query:{...fixture.query,anchorMs},maxReplays});
  expect(await check(f,early,1)).toMatchObject({safe:null,effectSafe:null,preservedEffects:{status:'changed'}});
  const retained=await check(f,early,2);
  expect(retained).toMatchObject({safe:null,effectSafe:{inputAtMs:onTime},preservedEffects:{
    status:'preserved',effects:expect.arrayContaining([expect.objectContaining({elementId,after:1})]),
  }});
  const normal=fixture(characterId,first,1,30000);
  expect(await check(normal,normalAt,1)).toMatchObject({safe:null,effectSafe:{inputAtMs:normalAt}});
  if(characterId===103002){
    expect(normal.replay({inputAtMs:540})).toEqual({rejected:true});
    expect(normal.replay({inputAtMs:800}).result.simulation.cnActionProgramRuns.mainSkillLifecycles.at(-1))
      .toMatchObject({controlId:10300201,formIndex:1});
    expect(retained.preservedEffects.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({elementId:103002087,after:1}),
      expect.objectContaining({kind:'skill-qualification',slot:1,formIndex:1}),
    ]));
  }else{
    const actions=[action(199008,19900810,0,'before'),action(199008,19900812,720,'a0')];
    const recast=fixture(199008,19900812,3,30000,{actions});
    expect(recast.replay({inputAtMs:4800}).result.simulation.cnActionProgramRuns.mainSkillLifecycles.at(-1))
      .toMatchObject({controlId:19900812,formIndex:1});
    const qualification=recast.result.simulation.cnSkillIndices;
    expect(qualification).toEqual(expect.arrayContaining([expect.objectContaining({
      actorId:'actor-199008',operation:'apply',slot:3,skillId:19900812,index:1,applied:true,
    })]));
  }
});

it('keeps the off-cooldown probe at the action boundary while real cooldown still rejects it',async()=>{
  const f=fixture(101010,10101012,3,30000);
  const native=f.result.simulation.cnCooldownReadiness.find(row=>row.inputSkillId===10101012);
  expect(native).toMatchObject({ready:false,fromMs:4640});
  const replay=vi.fn(f.replay);
  const guide=await verifyCnHandoffGuide({...f,replay});
  expect(guide.reasons).not.toContain('candidate-replay-limit');
  expect(guide.earliest.inputAtMs).toBeLessThan(native.nextReadyAtMs);
  expect(()=>f.core.replayCnHandoffInput(f.bind([
    action(101010,10101012,0,'a0'),action(101010,10101012,guide.earliest.inputAtMs,'a1'),
  ]))).toThrow('冷却尚未恢复');
});

it('probes a following Lanxiangzi R without removing the preceding R cost',async()=>{
  const f=fixture(101014,10101413,4,30000);
  const replay=vi.fn(f.replay);
  const life=f.result.simulation.cnActionProgramRuns.mainSkillLifecycles.find(row=>row.actionId==='a0');
  const guide=await verifyCnHandoffGuide({...f,replay,maxReplays:1,query:{...f.query,anchorMs:life.stoppedAtMs}});
  expect(guide.earliest).not.toBeNull();
  expect(guide.reasons).not.toContain('handoff-insufficient-sp');
  const actions=[action(101014,10101413,0,'a0'),action(101014,10101413,guide.earliest.inputAtMs,'a1')];
  expect(()=>f.core.replayCnHandoffInput(f.bind(actions))).toThrow('CN insufficient SP for action a1');
  const replayed=replay({inputAtMs:guide.earliest.inputAtMs}).result;
  const costs=replayed.compilation.scenario.actions.filter(row=>row.skillId===10101413);
  expect(costs.map(row=>[row.id,row.nativeSpCost])).toEqual([['a0',100],['a1',0]]);
});

it.each([
  [0,[0,1800,5200,6360,7440,10840,12000,13080],15900,16400],
  [6,[0,1800,6220,7380,8460,12880,14040,15120],18980,19200],
])('keeps the third Summer spear handoff at %i grade with a new or already authored E',async(grade,times,safeMs,placedMs)=>{
  const characterId=109002,actorId='actor-109002';
  const slots=[12,10,1,1,10,1,1,10];
  const actions=slots.map((slot,index)=>({
    ...action(characterId,characterId*100+slot,times[index],`input-${index}`),
    ...(slot===1?{normalInputMode:'tap'}:{}),
  }));
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),actions,
    observationMs:30000,teamSlots:[{characterId}],baseline:{
      ...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:0,grade,nativePanel:grade?1:0,characterLevel:50,
    }};
  const next={actorId,inputType:3,skillId:10900212};
  const handoffQuery={actorId,actionId:'input-7',next};
  const runtime=createCnPlanningWorkerRuntime();
  const run=(successorAt)=>runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options:{
    ...options,actions:successorAt==null?actions:[...actions,action(characterId,next.skillId,successorAt,'move-e')],
  }});
  for(const placed of [null,placedMs]){
    const result=await run(placed);
    expect(result.ok,result.error).toBe(true);
    // While dragging, the planner compares the axis without the moving E
    // against the current report, which still includes it.
    const guide=resolveCnStaticHandoffGuide({...options,current:true,report:result.report,handoffQuery});
    expect(guide).toMatchObject({status:'verified',controlId:10900241,formIndex:grade?2:1,safe:{inputAtMs:safeMs}});
    const ruler=projectCnHandoffRuler({guide,timeToPx:time=>time/20});
    expect(snapCnHandoffRuler(ruler,safeMs/20)).toMatchObject({kind:'safe',inputAtMs:safeMs,snapEligible:true});
    const ultimate=resolveCnStaticHandoffGuide({...options,current:true,report:result.report,
      handoffQuery:{...handoffQuery,next:{actorId,inputType:4,skillId:10900213}}});
    expect(ultimate).toMatchObject({status:'verified',safe:{inputAtMs:safeMs}});
  }
  const real=await run(safeMs);
  if(grade===0)expect(real).toMatchObject({ok:false,error:expect.stringContaining('冷却尚未恢复')});
  else{
    expect(real.ok,real.error).toBe(true);
    expect(real.report.actionCompletions.find(row=>row.actionId==='input-7')).toMatchObject({
      observedHitCount:16,confirmedMissingCount:0,
    });
  }
});

it.each([[10800112,5380],[10800113,5340]])('settles Terara %i → H with the native Lv.100 panel', (first,at)=>{
  const f=fixture(108001,first,2,30000,{baseline:{nativePanel:1,characterLevel:100}});
  const {result}=f.replay({inputAtMs:at});
  const s=result.simulation;
  expect(s.cnActionProgramRuns.mainSkillLifecycles.slice(-2)).toMatchObject([
    {controlId:10800110,formIndex:0,startedAtMs:at,stoppedAtMs:at+20},
    {controlId:10800110,formIndex:1,startedAtMs:at+20},
  ]);
  expect(s.cnActorHealing.some(row=>row.generated>0)).toBe(true);
  const characterId=108001,actorId='actor-108001',baseline={nativePanel:1,characterLevel:100,grade:0};
  const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
  const actions=[action(characterId,first,0,'a0'),action(characterId,10800110,at,'a1')];
  const report=createCnResultReport(f.core.simulateForCnReport(f.bind(actions)),'terara-compound',
    {requestedWindowMs:30000,teamSlots:[{characterId}]});
  const readOptions={planning,report,actions,baseline,current:true};
  const projected=projectCnPlanningTimeline(readOptions).find(row=>row.id==='a1');
  expect(projected).toMatchObject({displayDurationMs:3420,compoundHandoff:{tailStartDeltaMs:20,tailFormIndex:1}});
  expect(resolveCnStaticHandoffGuide({...readOptions,actorId,actionKind:'normal-attack',skillId:10800101}))
    .toMatchObject({actionId:'a1',status:'verified',safe:{inputAtMs:at+3420}});
});

it('uses observed, gapped Update pairs and retains duplicate updates',()=>{
  const f=fixture(101010,10101010,1);
  const query={...f.query,next:{...f.query.next,gesture:'repeat'}};
  const observed=observeCnHandoffCandidates({...f,query,prefixKey:'same'});
  expect(observed.guide.earliest).toMatchObject({inputAtMs:1320,route:'cast'});
  expect(observed.candidates.filter(point=>point.inputAtMs===1320).map(point=>point.frame)).toEqual([75,76]);
  expect(observed.candidates.some(point=>point.inputAtMs===1300)).toBe(false);
  expect(observed.guide.sustained).toMatchObject({inputAtMs:1320,gesture:'repeat'});
  expect(observed.guide.holdAttackConditions).toContainEqual(expect.objectContaining({
    ordinal:2,firstUpdateMs:1320,updateCount:6,conditionalAtMs:1400,targetSkillId:10101010,targetFormIndex:1,
  }));
  const hints=indexCnStaticHandoffHints(sourceFor(101010))(10101010,0);
  expect(hints).toContainEqual(expect.objectContaining({ordinal:2,holdAttackFrames:6}));
  expect(hints.every(hint=>!Object.hasOwn(hint,'inputAtMs'))).toBe(true);
});

it('shares read-only, prefix-scoped candidates across canonical preview and full reports',()=>{
  const f=fixture(101010,10101012,4);
  const options={handoffQueries:[f.query]};
  const preview=f.core.previewTimeline(f.input,options).report;
  const full=createCnResultReport(f.core.simulateForCnReport(f.input,options));
  expect(preview.handoffGuides).toEqual(full.handoffGuides);
  const [guide]=full.handoffGuides;
  expect(guide).toMatchObject({naturalStopMs:4620,earliest:{inputAtMs:20},safe:null,
    status:'candidate',sustained:{inputAtMs:20,gesture:'buffer'}});
  expect(Object.isFrozen(guide.earliest)).toBe(true);
  const read=indexCnHandoffGuides(preview.handoffGuides);
  const key=cnHandoffNextActionKey(f.query.next);
  expect(read(f.query.actorId,'a0',key,guide.prefixKey)).toBe(preview.handoffGuides[0]);
  expect(read(f.query.actorId,'a0',key,'stale')).toBeNull();
  const other=f.core.previewTimeline({...f.input,project:{...f.input.project,name:'another prefix'}},options);
  expect(other.report.handoffGuides[0].prefixKey).not.toBe(guide.prefixKey);
});

it('indexes every anchor of the same preview binding independently of request order',()=>{
  const f=fixture(101010,10101012,4);
  const handoffQueries=[20,1480].map(anchorMs=>({...f.query,anchorMs}));
  const {handoffGuides}=f.core.previewTimeline(f.input,{handoffQueries}).report;
  expect(handoffGuides).toMatchObject([
    {anchorMs:20,earliest:{inputAtMs:20}},
    {anchorMs:1480,earliest:{inputAtMs:1480}},
  ]);
  const [first,second]=handoffGuides;
  expect(second.prefixKey).toBe(first.prefixKey);
  expect(second.nextActionKey).toBe(first.nextActionKey);
  const args=[first.actorId,first.actionId,first.nextActionKey,first.prefixKey];
  expect(indexCnHandoffGuides([first])(...args)).toBe(first);
  for(const guides of [handoffGuides,[second,first]]){
    const read=indexCnHandoffGuides(guides);
    expect(read(...args,20)).toBe(first);
    expect(read(...args,1480)).toBe(second);
    expect(read(...args,0)).toBeNull();
    expect(read(...args)).toBeNull();
    expect(read(...args,null)).toBeNull();
    expect(read(first.actorId,first.actionId,first.nextActionKey,'stale',20)).toBeNull();
  }
  const repeatQuery={...f.query,next:{...f.query.next,gesture:'buffer'},anchorMs:20};
  const extra=f.core.previewTimeline(f.input,{handoffQueries:[f.query,repeatQuery]}).report.handoffGuides;
  const read=indexCnHandoffGuides([...handoffGuides,...extra]);
  expect(read(...args)).toBe(extra[0]);
  expect(read(...args,null)).toBe(extra[0]);
  expect(read(first.actorId,first.actionId,cnHandoffNextActionKey(repeatQuery.next),first.prefixKey,20)).toBe(extra[1]);
});

it('finds the first safe point by replaying the exact ordered permission set',async()=>{
  const f=fixture(112002,11200201,3);
  const cache=new Map();
  const guide=await verifyCnHandoffGuide({...f,prefixKey:'prefix',cache});
  expect(guide).toMatchObject({earliest:{inputAtMs:20},safe:{inputAtMs:120},status:'verified',tailContinues:true});
  expect(await verifyCnHandoffGuide({...f,prefixKey:'prefix',cache,replay:()=>{throw Error('cached');}})).toBe(guide);
  const otherInput={...f.query,next:{...f.query.next,skillId:11200213}};
  expect(await verifyCnHandoffGuide({...f,prefixKey:'prefix',query:otherInput,maxReplays:1})).toMatchObject({
    earliest:null,safe:null,
  });
});

it('allows idle at the observed stop tick and rejects mismatched replay prefixes',async()=>{
  const f=fixture(101010,10101012,4);
  const query={...f.query,anchorMs:4620};
  const verified=await verifyCnHandoffGuide({...f,query,prefixKey:'idle',maxReplays:1});
  expect(verified).toMatchObject({earliest:{inputAtMs:4620,route:'idle'},safe:{inputAtMs:4620},status:'verified'});
  const wrong=fixture(101010,10101012,4,14000);
  expect(await verifyCnHandoffGuide({...f,query,prefixKey:'idle',replay:wrong.replay,maxReplays:1})).toMatchObject({
    status:'unknown',safe:null,reasons:expect.arrayContaining(['replay-evidence-unavailable']),
  });
});

it('bounds the public Worker handoff on a 30s axis and keeps the three report keys equal',async()=>{
  const runtime=createCnPlanningWorkerRuntime(),actorId='actor-101010';
  const handoffQueries=[10101001,10101010,10101012,10101013].map((skillId,index)=>({
    actorId,actionId:'E',next:{actorId,inputType:index+1,skillId},
  }));
  const request={kind:'cn-planning',bossScope:true,options:{
    planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),teamSlots:[{characterId:101010}],
    observationMs:30000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[action(101010,10101012,0,'E')],handoffQueries,
  }};
  const run=(resultMode,queries=handoffQueries,initialEnergy=100)=>runtime({...request,resultMode,options:{
    ...request.options,handoffQueries:queries,baseline:{...request.options.baseline,initialEnergy},
  }});
  const timeline=await run('timeline');
  expect(timeline).toMatchObject({ok:true,performance:{handoffReplayCount:0},report:{handoffGuides:[
    {status:'candidate',earliest:{inputAtMs:2300},sustained:{gesture:'repeat'}},
    {status:'candidate',earliest:{inputAtMs:1740}},
    {status:'candidate',earliest:{inputAtMs:1740}},
    {status:'candidate',earliest:{inputAtMs:20},sustained:{gesture:'buffer'}},
  ]}});
  const ultimate=handoffQueries.slice(-1);
  const verify=await run('verify-handoff',ultimate);
  expect(verify,verify.error).toMatchObject({ok:true,report:{handoffGuides:[{
    status:'verified',earliest:{inputAtMs:20},safe:{inputAtMs:1480},missingHitKeys:[],
  }]}});
  expect(verify.performance.handoffReplayCount).toBeLessThanOrEqual(12);
  const full=await run('full',ultimate);
  expect(full,full.error).toMatchObject({ok:true,report:{handoffGuides:[{prefixKey:verify.report.prefixKey}]}});
  expect(verify.report.prefixKey).toBe(timeline.report.handoffGuides[3].prefixKey);
  const empty=await run('verify-handoff',ultimate,0);
  expect(empty,empty.error).toMatchObject({ok:true,report:{handoffGuides:[{
    status:'verified',earliest:{inputAtMs:20},safe:{inputAtMs:1480},
  }]}});
});

it('does not certify a later safe point when its earlier boundary replay is unavailable',async()=>{
  const f=fixture(101010,10101012,4,30000);
  const times=[];
  const replay=point=>{
    times.push(point.inputAtMs);
    return point.inputAtMs===1460?{}:f.replay(point);
  };
  const guide=await verifyCnHandoffGuide({...f,prefixKey:'missing-edge',replay});
  expect(times).toEqual([20,1460,1480]);
  expect(guide).toMatchObject({status:'candidate',safe:{inputAtMs:1480},
    reasons:expect.arrayContaining(['replay-evidence-unavailable'])});
});

function workerHandoff(characterId,firstSkillId,startMs,observationMs,anchorMs,runtime=createCnPlanningWorkerRuntime()){
  const actorId=`actor-${characterId}`;
  const query={actorId,actionId:'first',next:{actorId,inputType:4,skillId:skill(characterId,4)},
    ...(anchorMs!=null?{anchorMs}:{})};
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),teamSlots:[{characterId}],
    observationMs,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[action(characterId,firstSkillId,startMs,'first')]};
  return (resultMode,withQuery=true,end=observationMs)=>runtime({kind:'cn-planning',bossScope:true,resultMode,
    options:{...options,observationMs:end,...(withQuery?{handoffQueries:[query]}:{})}});
}

it.each([
  [107002,10700212,null,20,960],
  [112002,11200212,null,20,180],
  [112002,11200212,180,180,180],
  [107002,10700210,null,20,1640],
  [101010,10101010,null,20,1120],
])('verifies the first safe point for %i/%i from anchor %s',async(characterId,firstSkillId,anchor,earliest,safe)=>{
  const result=await workerHandoff(characterId,firstSkillId,0,30000,anchor)('verify-handoff');
  expect(result,result.error).toMatchObject({ok:true,report:{handoffGuides:[{
    status:'verified',earliest:{inputAtMs:earliest},safe:{inputAtMs:safe},
  }]}});
  const [guide]=result.report.handoffGuides;
  if(characterId===112002){
    expect(guide.reasons).toContain('tail-continues-hit-keys-changed');
    expect(guide.missingHitKeys).toEqual([]);
  }
});

it('keeps the extended timeline display and verifies the original short handoff window',async()=>{
  const run=workerHandoff(112002,11200212,10000,12000);
  const plain=await run('timeline',false);
  const hinted=await run('timeline');
  const {handoffGuides:guides,...display}=hinted.report;
  expect(display).toEqual(Object.fromEntries(Object.entries(plain.report).filter(([key])=>key!=='handoffGuides')));
  expect(display.mainSkillLifecycles).toContainEqual(expect.objectContaining({
    actionId:'first',startedAtMs:10000,stoppedAtMs:14900,
  }));
  expect(display.displayFacts).toHaveLength(1);
  expect(guides[0]).toMatchObject({naturalStopMs:null,safe:null});
  expect(hinted.performance.handoffReplayCount).toBe(0);
  const full=await run('full');
  const repeatedTimeline=await run('timeline');
  expect(repeatedTimeline.report).toEqual(hinted.report);
  const verify=await run('verify-handoff');
  const longHint=await run('timeline',true,30000);
  expect(full,full.error).toMatchObject({ok:true,report:{handoffGuides:[{prefixKey:guides[0].prefixKey,naturalStopMs:null}]}});
  expect(verify,verify.error).toMatchObject({ok:true,report:{prefixKey:guides[0].prefixKey,handoffGuides:[{status:'unknown',safe:null}]}});
  expect(longHint.report.handoffGuides[0]).toMatchObject({naturalStopMs:14900});
  expect(longHint.report.handoffGuides[0].prefixKey).not.toBe(guides[0].prefixKey);
});

it('uses the authored window in the full contract key for injected character sources',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sourceFor(id)});
  const run=workerHandoff(112002,11200212,10000,12000,null,runtime);
  const preview=await run('timeline');
  const full=await run('full');
  expect(preview,preview.error).toMatchObject({ok:true,report:{observationEndMs:49000,
    handoffGuides:[{prefixKey:full.report?.handoffGuides?.[0]?.prefixKey,naturalStopMs:null}]}});
  expect(full,full.error).toMatchObject({ok:true,report:{observationEndMs:12000}});
});

const boundaries=[
  [101010,1,4,3600,20,220], [101010,2,4,5220,20,1120], [101010,3,4,4620,20,1480], [101010,4,3,7800,5160,5160],
  [112002,1,3,4100,20,120], [112002,2,3,4820,20,620], [112002,3,1,4900,980,980], [112002,4,3,4120,2940,2940],
  [107002,1,3,3400,20,120], [107002,2,4,5620,20,1640], [107002,3,4,5680,20,960], [107002,4,3,4960,3620,3620],
  [103002,1,3,3660,20,200], [103002,2,4,3500,20,null], [103002,3,4,3620,20,1380], [103002,4,3,8260,5800,5800],
  [109002,1,4,5580,20,200], [109002,2,4,3520,20,1800], [109002,3,4,5300,20,1800], [109002,4,3,6080,4240,4580],
];

it.each(boundaries)('projects %i input %i → %i and replays both sides of its damage boundary',async(character,first,next,stop,earliest,safe)=>{
  const f=fixture(character,skill(character,first),next);
  const {guide}=observeCnHandoffCandidates({...f,prefixKey:'case'});
  expect(guide).toMatchObject({naturalStopMs:stop,earliest:{inputAtMs:earliest}});
  expect(guide.sustained?.gesture??null).toBe(next===4?'buffer':next===1?'repeat':null);
  const check=(anchorMs,maxReplays)=>verifyCnHandoffGuide({...f,prefixKey:'case',query:{...f.query,anchorMs},maxReplays});
  if(safe==null){
    expect(await check(earliest,1)).toMatchObject({earliest:{inputAtMs:earliest},safe:null,status:'unknown',
      reasons:expect.arrayContaining(['no-comparable-source-damage'])});
    return;
  }
  if(earliest===safe)expect(f.replay({inputAtMs:safe-20})).toEqual({rejected:true});
  else expect(await check(safe-20,1)).toMatchObject({safe:null});
  const checked=await check(safe-20,2);
  expect(checked,JSON.stringify(checked)).toMatchObject({safe:{inputAtMs:safe,evidence:'replayed'},status:'verified'});
});

it('binds A1→A2 separately from E and projects a 250ms physical heavy hold on the observed grid',async()=>{
  const combo=fixture(112002,11200201,1);
  const guide=await verifyCnHandoffGuide({...combo,prefixKey:'same-a1',maxReplays:3});
  expect(guide).toMatchObject({earliest:{inputAtMs:200,route:'combo'},safe:{inputAtMs:200},sustained:{gesture:'repeat'}});
  const heavy=fixture(112002,11200201,2);
  const query={...heavy.query,next:{...heavy.query.next,gesture:'hold',heldSinceMs:0}};
  expect(observeCnHandoffCandidates({...heavy,query,prefixKey:'same-a1'}).guide).toMatchObject({
    earliest:{inputAtMs:20},sustained:{inputAtMs:0,effectiveAtMs:260,gesture:'hold'},
  });
});

it('retains unbound slot-based held Attack only as a conditional diagnostic',()=>{
  const f=fixture(103002,10300212,1);
  const {guide,candidates}=observeCnHandoffCandidates({...f,prefixKey:'ruby'});
  expect(guide.holdAttackConditions).toContainEqual(expect.objectContaining({
    ordinal:15,conditionalAtMs:1220,dispatchKind:'unbound',targetSkillId:null,
  }));
  expect(candidates.some(point=>point.inputAtMs===1220)).toBe(false);
  expect(guide.earliest.inputAtMs).toBe(1300);
});

it('requires the complete observation window for independently summoned damage',async()=>{
  const check=async end=>{
    const f=fixture(108002,10800212,4,end);
    return verifyCnHandoffGuide({...f,prefixKey:String(end),query:{...f.query,anchorMs:500},maxReplays:2});
  };
  expect(await check(12000)).toMatchObject({status:'unknown',safe:null,
    reasons:expect.arrayContaining(['summoned-item-observation-incomplete'])});
  expect(await check(30000)).toMatchObject({status:'verified',safe:{inputAtMs:520},tailContinues:true});
  const f=fixture(108002,10800212,4,30000);
  expect(await verifyCnHandoffGuide({...f,prefixKey:'summon-unanchored'})).toMatchObject({
    status:'verified',safe:{inputAtMs:520},tailContinues:true,
  });
});

it('verifies shifted independent damage by its stable source and retains the raw-key diagnostic',async()=>{
  const f=fixture(112002,11200212,4);
  const check=(anchorMs,maxReplays)=>verifyCnHandoffGuide({...f,prefixKey:'rekey',query:{...f.query,anchorMs},maxReplays});
  expect(await check(160,1)).toMatchObject({safe:null});
  const original=f.result.simulation.cnSourceDamageEvents.filter(event=>event.actionId==='a0');
  const shifted=f.replay({inputAtMs:180}).result.simulation.cnSourceDamageEvents.filter(event=>event.actionId==='a0');
  expect(shifted.map(event=>event.hitKey)).not.toEqual(original.map(event=>event.hitKey));
  expect(await check(180,1)).toMatchObject({safe:{inputAtMs:180},status:'verified',tailContinues:true,
    reasons:expect.arrayContaining(['tail-continues-hit-keys-changed']),missingHitKeys:[]});
});

it('requires the real switch-state recovery tick, including the 380/400ms boundary',async()=>{
  const team=[101010,112002,107002];
  const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),
    teamSlots:team.map(characterId=>({characterId})),observationMs:12000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[action(101010,10101012,0,'a0'),swap('first',101010,112002,1000)]};
  const bind=actions=>applyCnBossReleaseScope(createCnTeamPlanningInput({...options,actions},team.map(sourceFor)));
  const input=bind(options.actions);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const result=core.replayCnHandoffInput(input);
  const firstExit=result.simulation.cnActionProgramRuns.playerSwitchExits.exits.find(exit=>exit.requestId==='first');
  expect(firstExit).toMatchObject({canSwapAtSwitch:true,timeMs:1000});
  expect(firstExit.waitEndedAtMs).toBeGreaterThan(firstExit.timeMs);
  const query={actorId:'actor-112002',actionId:null,anchorMs:1380,
    next:{actorId:'actor-112002',targetActorId:'actor-107002',inputType:'switch'}};
  const at=inputAtMs=>core.replayCnHandoffInput(bind([...options.actions,swap('second',112002,107002,inputAtMs)]));
  const replay=({inputAtMs})=>{
    try{return {result:at(inputAtMs),actionId:'second'};}
    catch(error){
      if(!error.message.includes('native-switch-state-cooldown'))throw error;
      return {rejected:true};
    }
  };
  expect(replay({inputAtMs:1380})).toEqual({rejected:true});
  const guide=await verifyCnHandoffGuide({result,query,prefixKey:'switch',maxReplays:2,
    replay:({inputAtMs})=>({result:withCnHandoffProbe('second',()=>at(inputAtMs)),actionId:'second'})});
  expect(guide).toMatchObject({earliest:{inputAtMs:1380,route:'switch'},safe:null,sustained:null});
  expect(replay({inputAtMs:1380})).toEqual({rejected:true});
});

it('finds the damage-preserving switch after the enhanced second normal from native hit edges',async()=>{
  const team=[101010,199001],actorId='actor-101010',targetActorId='actor-199001';
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),
    teamSlots:team.map(characterId=>({characterId})),observationMs:30000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[
      action(101010,10101013,0,'r'),
      {...action(101010,10101001,5800,'a1'),normalInputMode:'tap'},
      {...action(101010,10101001,7020,'a2'),normalInputMode:'tap'},
    ]};
  const bind=actions=>applyCnBossReleaseScope(createCnTeamPlanningInput({...options,actions},team.map(sourceFor)));
  const input=bind(options.actions);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const result=core.replayCnHandoffInput(input,{batchTeamNormals:true});
  const query={actorId,actionId:'a2',anchorMs:7040,next:{actorId,targetActorId,inputType:'switch'}};
  const guide=await verifyCnHandoffGuide({result,query,replay:({inputAtMs})=>{
    const switchInput=createCnPlanningSwitchDraft({catalog,id:'next-switch',actorCharacterId:101010,
      targetCharacterId:199001,startMs:inputAtMs});
    const candidate=bind([...options.actions,switchInput]);
    return {actionId:switchInput.id,result:withCnHandoffProbe(switchInput.id,
      ()=>core.replayCnHandoffInput(candidate,{batchTeamNormals:true}))};
  }});
  expect(guide).toMatchObject({controlId:10101004,formIndex:1,status:'verified',
    earliest:{inputAtMs:7040},safe:{inputAtMs:7980},missingHitKeys:[]});
});

it('probes a parallel Q at the same input and signature times with full or low energy',async()=>{
  const characterId=101003,actorId='actor-101003',petId=500005,petInstanceId=`pet:${actorId}:${petId}`;
  const pet=JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${sourceSnapshotId}/pet-source-${petId}.json`,'utf8'));
  const query={actorId,actionId:'a0',next:{actorId,inputType:'pet',petInstanceId}};
  const bind=(initialSp,commands=[])=>{
    const deployments=[{ownerActorId:actorId,petId,petLevel:1,initialSp}];
    const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),teamSlots:[{characterId}],
      observationMs:12000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
      petDeployments:deployments,petCatalogue:[pet.pet],petCommands:commands,
      actions:[action(characterId,10100312,0,'a0')]};
    return applyCnBossReleaseScope(createCnCharacterPlanningInput(options,sourceFor(characterId)),
      {deployments,sources:[pet],commands});
  };
  for(const initialSp of [100,20]){
    const input=bind(initialSp);
    const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
    const result=core.replayCnHandoffInput(input);
    const runCommand=inputAtMs=>core.replayCnHandoffInput(bind(initialSp,[{id:'q',ownerActorId:actorId,timeMs:inputAtMs}]));
    const replay=({inputAtMs})=>({result:withCnHandoffProbe('q',()=>runCommand(inputAtMs)),actionId:'q'});
    const guide=await verifyCnHandoffGuide({result,query,replay,prefixKey:`pet-${initialSp}`,maxReplays:1});
    const signaturePoint={inputAtMs:0,effectiveAtMs:80,route:'pet'};
    expect(guide).toMatchObject({earliest:signaturePoint,safe:signaturePoint,sustained:null,status:'verified'});
    const receipts=runCommand(0).simulation.cnActionProgramRuns.nativePetCommands.receipts;
    if(initialSp===20){
      expect(receipts.find(row=>row.kind==='native-pet-command-receipt'&&row.id==='q'))
        .toMatchObject({admitted:false,reason:'pet-energy-not-full'});
      continue;
    }
    const starts=answer=>answer.result.simulation.cnActionProgramRuns.nativePetCommands.receipts
      .filter(row=>row.kind==='native-pet-skill-start'&&row.nativePetCommandId==='q');
    expect(starts(replay({inputAtMs:0}))).toMatchObject([
      {slot:205,timeMs:0,spCost:0},{slot:206,timeMs:80,spCost:0},
    ]);
    expect(receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.nativePetCommandId==='q')).toMatchObject([
      {slot:205,timeMs:0,spCost:0},{slot:206,timeMs:80,spCost:100},
    ]);
    const repeated=()=>core.replayCnHandoffInput(bind(initialSp,[
      {id:'q',ownerActorId:actorId,timeMs:0},{id:'later-q',ownerActorId:actorId,timeMs:6000},
    ])).simulation.cnActionProgramRuns.nativePetCommands.receipts;
    expect(repeated().find(row=>row.id==='later-q')).toMatchObject({admitted:false});
    expect(withCnHandoffProbe('later-q',repeated).filter(row=>row.kind==='native-pet-skill-start'&&row.slot===206))
      .toMatchObject([{nativePetCommandId:'q',spCost:100},{nativePetCommandId:'later-q',spCost:0}]);
    const lateQuery={...query,anchorMs:11980};
    expect(starts(replay({inputAtMs:11980}))).toMatchObject([{slot:205,timeMs:11980,spCost:0}]);
    const late=await verifyCnHandoffGuide({result,query:lateQuery,replay,prefixKey:'pet-100',maxReplays:1});
    expect(late).toMatchObject({
      anchorMs:11980,earliest:{inputAtMs:11980,effectiveAtMs:null,route:'pet'},safe:null,status:'unknown',
      reasons:expect.arrayContaining(['pet-signature-start-unobserved']),
    });
    const unrelated=replay({inputAtMs:0});
    const runs=unrelated.result.simulation.cnActionProgramRuns;
    runs.nativePetCommands={...runs.nativePetCommands,receipts:runs.nativePetCommands.receipts.map(row=>
      row.kind==='native-pet-skill-start'&&row.slot===206?{...row,nativePetCommandId:'another-q'}:row)};
    expect(await verifyCnHandoffGuide({result,query,replay:()=>unrelated,prefixKey:'unrelated-206',maxReplays:1})).toMatchObject({
      earliest:{inputAtMs:0,effectiveAtMs:null},safe:null,status:'unknown',
    });
  }
});
