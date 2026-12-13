import {readFileSync} from 'node:fs';
import {afterAll,expect,it,vi} from 'vitest';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {cnHandoffNextActionKey,indexCnHandoffGuides,indexCnStaticHandoffHints,observeCnHandoffCandidates,
  verifyCnHandoffGuide} from '../../simulation/projection/cnHandoffGuides';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,CN_PLANNING_MODE,normalizeCnPlanning} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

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

function fixture(characterId,first,nextType,observationMs=12000){
  const actorId=`actor-${characterId}`,nextSkillId=skill(characterId,nextType);
  const options={planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog}),teamSlots:[{characterId}],observationMs,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[action(characterId,first,0,'a0')]};
  const bind=actions=>applyCnBossReleaseScope(createCnCharacterPlanningInput({...options,actions},sourceFor(characterId)));
  const input=bind(options.actions);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const query={actorId,actionId:'a0',next:{actorId,inputType:nextType,skillId:nextSkillId}};
  const fullOptions={simulationOptions:{captureCnTimelineReview:true}};
  const result=core.replayCnHandoffInput(input,fullOptions);
  const replay=({inputAtMs})=>{
    try{
      return {result:core.replayCnHandoffInput(bind([...options.actions,action(characterId,nextSkillId,inputAtMs,'a1')]),fullOptions),actionId:'a1'};
    }catch(error){
      if(!/来源许可窗口|受到来源输入屏蔽限制/.test(error.message))throw error;
      return {rejected:true};
    }
  };
  return {core,input,result,query,replay};
}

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
});

it('keeps a diagnostic for continuing damage with changed keys and verifies the stricter point',async()=>{
  const f=fixture(112002,11200212,4);
  const check=(anchorMs,maxReplays)=>verifyCnHandoffGuide({...f,prefixKey:'rekey',query:{...f.query,anchorMs},maxReplays});
  expect(await check(180,1)).toMatchObject({safe:null,tailContinues:true,
    reasons:expect.arrayContaining(['tail-continues-hit-keys-changed']),missingHitKeys:expect.arrayContaining([expect.any(String)])});
  expect(await check(1800,2)).toMatchObject({safe:{inputAtMs:1820},status:'verified'});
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
  const guide=await verifyCnHandoffGuide({result,replay,query,prefixKey:'switch',maxReplays:2});
  expect(guide).toMatchObject({earliest:{inputAtMs:1400,route:'switch'},safe:null,sustained:null});
});

it('separates a parallel Q input from its own signature skill start, and rejects a command without energy',async()=>{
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
    const replay=({inputAtMs})=>({result:core.replayCnHandoffInput(bind(initialSp,[{id:'q',ownerActorId:actorId,timeMs:inputAtMs}])),actionId:'q'});
    const guide=await verifyCnHandoffGuide({result,query,replay,prefixKey:`pet-${initialSp}`,maxReplays:1});
    if(initialSp===20){
      expect(guide).toMatchObject({earliest:null,safe:null});
      continue;
    }
    const signaturePoint={inputAtMs:0,effectiveAtMs:80,route:'pet'};
    expect(guide).toMatchObject({earliest:signaturePoint,safe:signaturePoint,sustained:null,status:'verified'});
    const starts=answer=>answer.result.simulation.cnActionProgramRuns.nativePetCommands.receipts
      .filter(row=>row.kind==='native-pet-skill-start'&&row.nativePetCommandId==='q');
    expect(starts(replay({inputAtMs:0}))).toMatchObject([
      {slot:205,timeMs:0,spCost:0},{slot:206,timeMs:80,spCost:100},
    ]);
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
