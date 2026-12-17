import {afterAll,expect,it,vi} from 'vitest';
import {createCnPlanningWorkerRuntime,defaultCharacterSource} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,createCurrentCnPlanning} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {withCnHandoffProbe} from '../../simulation/mechanics/cnHandoffProbe';
import * as checkpoints from '../../simulation/compiler/cnCompileCheckpoints';

vi.hoisted(()=>vi.stubEnv('MODE','cn-boss-public-beta'));
afterAll(()=>vi.unstubAllEnvs());

const summer=109002,xiaoyu=101010,anise=112002,luluka=108002;
const sourceSnapshotId='cn-pc-3217420-planning';
const gear={nativeLoadout:1,soulessenceId:10014,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0,
  nativeEquipment:[1010211,1020111,1030111,1040111,1050111].map(id=>({id,level:0,quality:0,grade:0}))};

function axis(team=false,offset=0){
  const roster=team?[xiaoyu,anise,luluka]:[summer],actions=[];
  const add=(characterId,slot,startMs)=>actions.push(createCnPlanningActionDraft({characterId,skillId:characterId*100+slot,
    startMs,id:`a${actions.length}`,...(slot===1?{normalInputMode:'tap'}:{})}));
  const swap=(actorCharacterId,targetCharacterId,startMs)=>actions.push(createCnPlanningSwitchDraft({
    actorCharacterId,targetCharacterId,startMs,id:`a${actions.length}`,
  }));
  if(team){
    for(const start of [0,3880])for(const d of [0,360,980,1780,2300])add(xiaoyu,1,start+d);
    add(xiaoyu,12,6800);swap(xiaoyu,anise,8600);
    for(const start of [11200,13520])for(const d of [0,200,620])add(anise,1,start+d);
    add(anise,12,15100);swap(anise,luluka,17400);
    for(const start of [20000,22340])for(const d of [0,380,880])add(luluka,1,start+d);
    add(luluka,12,24000);add(luluka,13,25400+offset);
  }else{
    [0,1800,5200,6360,7440,10840,12000,13080,18400,20800+offset]
      .forEach((at,i)=>add(summer,[12,10,1,1,10,1,1,10,12,13][i],at));
  }
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:team?100:50,
    grade:team?6:0,initialEnergy:100,maxHp:10000000,...(team?gear:{})};
  return {planning:createCurrentCnPlanning(),teamSlots:roster.map(characterId=>({characterId})),
    baseline,actions,observationMs:30000,...(team?{
      baselinesByCharacter:Object.fromEntries(roster.map(id=>[id,{...baseline}])),
      petDeployments:[500001,500537,500092].map((petId,i)=>({ownerActorId:`actor-${roster[i]}`,
        petId,petLevel:100,initialSp:100})),
    }:{})};
}

const query=(options,extra={})=>({kind:'cn-planning',bossScope:true,resultMode:'full',options,...extra});
function compareReports(warm,cold){
  expect(warm.ok,warm.error).toBe(true);
  expect(cold.ok,cold.error).toBe(true);
  const hp=report=>report.deltas.filter(hit=>hit.trackKey==='enemyHpDamage').map(hit=>[hit.hitKey,hit.timeMs,hit.delta]);
  expect(hp(warm.report)).toEqual(hp(cold.report));
  for(const key of ['actions','mainSkillLifecycles','actionCompletions','displayFacts','clockTrace','timelineOverlays',
    'resourceCurves','stanceWindows','specialResources','sourceHandoffContexts'])
    expect(warm.report[key],key).toEqual(cold.report[key]);
}

function recordHits(){
  const hits=[],create=checkpoints.createCnCompileCheckpointAccess;
  const spy=vi.spyOn(checkpoints,'createCnCompileCheckpointAccess').mockImplementation((cache,context)=>{
    const access=create(cache,context);
    return access&&{...access,get(key){
      const value=access.get(key);
      if(value)hits.push(value.linear?'terminal':context[1][0]);
      return value;
    }};
  });
  return {hits,restore:()=>spy.mockRestore()};
}

it.each([false,true])('matches cold compilation after moving the terminal R, team=%s',async team=>{
  const observed=recordHits();
  try{
    const runtime=createCnPlanningWorkerRuntime();
    const seed=await runtime(query(axis(team)));
    expect(seed.ok,seed.error).toBe(true);
    const options=axis(team,20);
    const warm=await runtime(query(options));
    expect(observed.hits).toEqual(team?expect.arrayContaining(['team','terminal']):expect.arrayContaining(['linear']));
    compareReports(warm,await createCnPlanningWorkerRuntime()(query(options)));
  }finally{observed.restore();}
},180000);

it('keys gestures, charge, source identity, and the entire inter-switch action sequence',()=>{
  const cache=new Map();
  const actions=[
    {kind:'skill',actionId:'start',skillId:10101001,timeMs:0},
    {kind:'skill',actionId:'middle',skillId:10101010,timeMs:360,chargeDurationMs:120},
    {kind:'switch',id:'switch',timeMs:5000,targetSlot:1,context:{inBattle:true}},
  ];
  const contract={normalInputGestures:{inputs:[{actionId:'start',mode:'tap'}]},
    automaticChargingInputs:{inputs:[{actionId:'middle',durationMs:120}]}};
  const create=(scope='strict',actors=[{initialEnergy:100,cultivation:{grade:0},loadout:{equipment:[]}}])=>
    checkpoints.createCnCompileCheckpointAccess(cache,checkpoints.cnCompileCheckpointContext({
      project:{actions:[],actors},gameData:{},contract,inputs:actions,scope,flags:['team'],
    }));
  const key=(access,rows=actions,binding=contract)=>access.key(checkpoints.cnCompileInputPrefix(binding,rows));
  const store=create(),original=key(store),checkpoint={actions:[]};
  store.set(original,checkpoint);
  expect(create().get(original)).toBe(checkpoint);
  for(const changed of [
    [{...actions[1],timeMs:380},contract],
    [{...actions[1],chargeDurationMs:600},contract],
    [{...actions[1],skillId:10101012},contract],
    [actions[1],{...contract,normalInputGestures:{inputs:[]}}],
  ])expect(store.get(key(store,[actions[0],changed[0],actions[2]],changed[1]))).toBeNull();
  expect(store.get(key(store,[...actions.slice(0,2),{...actions[2],targetSlot:2}]))).toBeNull();
  expect(store.get(key(create('edit-partial-v1')))).toBeNull();
  for(const actor of [
    {initialEnergy:0,cultivation:{grade:0},loadout:{equipment:[]}},
    {initialEnergy:100,cultivation:{grade:1},loadout:{equipment:[]}},
    {initialEnergy:100,cultivation:{grade:0},loadout:{equipment:[1010211]}},
    {initialEnergy:100,cultivation:{grade:0},loadout:{equipment:[]},ordinaryCriticalSeed:33},
  ])expect(store.get(key(create('strict',[actor])))).toBeNull();
  expect(withCnHandoffProbe('middle',()=>create())).toBeNull();
});

it('never records a probe checkpoint and strict SP rejection remains independent of the probe',async()=>{
  const source=await defaultCharacterSource(summer,sourceSnapshotId);
  const options=axis(false);
  options.baseline.initialEnergy=0;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const cache=new Map();
  const settle=()=>core.simulateForCnReport(input,{collectTimelineDisplayFacts:true,
    expandPrefixCache:cache,expandPrefixCacheScope:'strict'});
  expect(withCnHandoffProbe('a9',settle).compilation.scenario.actions.some(row=>row.id==='a9')).toBe(true);
  expect(cache.size).toBe(0);
  expect(settle).toThrow('CN insufficient SP for action a9');
},30000);

it('does not reuse a warm prefix after changing a charge hold in the real Summer axis',async()=>{
  const observed=recordHits();
  try{
    const runtime=createCnPlanningWorkerRuntime();
    const options=axis(false);
    const seed=await runtime(query(options));
    expect(seed.ok,seed.error).toBe(true);
    const altered=axis(false,20);
    altered.actions[1]={...altered.actions[1],chargeDurationMs:1560};
    const warm=await runtime(query(altered));
    const cold=await createCnPlanningWorkerRuntime()(query(altered));
    expect(observed.hits).not.toContain('linear');
    if(cold.ok)compareReports(warm,cold);
    else expect(warm).toMatchObject({ok:false,error:cold.error});
  }finally{observed.restore();}
},30000);

it('does not restore a switch checkpoint across an edited batched normal',async()=>{
  const observed=recordHits();
  try{
    const runtime=createCnPlanningWorkerRuntime();
    const options=axis(true);
    options.actions=options.actions.slice(0,13);
    const seed=await runtime(query(options));
    expect(seed.ok,seed.error).toBe(true);
    const altered={...options,actions:options.actions.map((row,index)=>index===6?{...row,normalInputMode:null}:row)};
    const warm=await runtime(query(altered));
    const strict=await createCnPlanningWorkerRuntime()(query(altered));
    expect(observed.hits).not.toContain('team');
    if(strict.ok)compareReports(warm,strict);
    else expect(warm).toMatchObject({ok:false,error:strict.error});
  }finally{observed.restore();}
},90000);
