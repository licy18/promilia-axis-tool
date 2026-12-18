import {afterAll,describe,expect,it,vi} from 'vitest';
import {createCnPlanningWorkerRuntime,defaultCharacterSource} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnPlanningWorkerClient} from '../../features/workbench/cnHeadlessWorkerClient';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,createCurrentCnPlanning} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import * as canonicalCore from '../../simulation/headless/canonicalHeadlessCombatCore';
import {getCnHitIndex} from '../../simulation/projection/cnHitProvenanceProjection';
import {packCnEditFastResponse,unpackCnEditFastResponse} from '../../simulation/projection/cnEditOverlayProjection';

vi.hoisted(()=>vi.stubEnv('MODE','cn-boss-public-beta'));
afterAll(()=>vi.unstubAllEnvs());

const summer=109002,xiaoyu=101010,anise=112002,lulu=108002;
const heroAction=(characterId,slot,startMs,id)=>createCnPlanningActionDraft({
  characterId,skillId:characterId*100+slot,startMs,id,...(slot===1?{normalInputMode:'tap'}:{}),
});

function scenario(team=false){
  const ids=team?[xiaoyu,anise,lulu]:[summer];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:team?100:50,
    grade:team?6:0,initialEnergy:100,maxHp:10000000};
  const actions=[];
  const add=(id,slot,timeMs)=>actions.push(heroAction(id,slot,timeMs,`a${actions.length}`));
  const swap=(actorCharacterId,targetCharacterId,startMs)=>actions.push(createCnPlanningSwitchDraft({
    actorCharacterId,targetCharacterId,startMs,id:`a${actions.length}`,
  }));
  if(team){
    Object.assign(baseline,{
      nativeLoadout:1,soulessenceId:10014,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0,
      nativeEquipment:[1010211,1020111,1030111,1040111,1050111].map(id=>({id,level:0,quality:0,grade:0})),
    });
    for(const start of [0,3880]) for(const offset of [0,360,980,1780,2300]) add(xiaoyu,1,start+offset);
    add(xiaoyu,12,6800);
    swap(xiaoyu,anise,8600);
    for(const start of [11200,13520]) for(const offset of [0,200,620]) add(anise,1,start+offset);
    add(anise,12,15100);
    swap(anise,lulu,17400);
    for(const start of [20000,22340]) for(const offset of [0,380,880]) add(lulu,1,start+offset);
    add(lulu,12,24000);
    add(lulu,13,25400);
  }else{
    const slots=[12,10,1,1,10,1,1,10,12,13];
    [0,1800,5200,6360,7440,10840,12000,13080,18400,20800].forEach((at,index)=>add(summer,slots[index],at));
  }
  return {planning:createCurrentCnPlanning(),teamSlots:ids.map(characterId=>({characterId})),
    actions,baseline,observationMs:30000,...(team?{
      baselinesByCharacter:Object.fromEntries(ids.map(id=>[id,{...baseline}])),
      petDeployments:[500001,500537,500092].map((petId,index)=>({
        ownerActorId:`actor-${ids[index]}`,petId,petLevel:100,initialSp:100,
      })),
    }:{})};
}

const ask=(runtime,options,resultMode,extra={})=>runtime({
  kind:'cn-planning',bossScope:true,resultMode,options,...extra,
});
const equalFields=['identity','observationEndMs','totals','appliedTotals','actions','mainSkillLifecycles','clockTrace',
  'timelineOverlays','resourceCurves','damageCurve','stanceWindows','specialResources','metricsByBasis',
  'triggeredSkillGroups','triggeredSkillFragments','chargingInputs','normalInputGestures','teamSwitches','playerSwitchExits',
  'sourceHandoffContexts'];

function verifyTimeline(report,full){
  for(const field of equalFields) expect(report[field],field).toEqual(full[field]);
  if(full.planningAdapter?.actions) expect(report.planningAdapter?.actions).toEqual(full.planningAdapter.actions);
  expect(report.hitMarkers).toEqual(full.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>({
    timeMs:row.timeMs,actionId:row.actionId??null,actorId:row.actorId??null,targetId:row.targetId??null,
  })));
}

describe('P1-B edit-fast Worker reports',()=>{
  it.each([['Summer',false,100,10],['three heroes with full loadouts',true,256,28]])(
    'matches every full timeline field and stays within budget for %s',async(_name,team,kib,count)=>{
      const runtime=createCnPlanningWorkerRuntime();
      const options=scenario(team);
      expect(options.actions).toHaveLength(count);
      const full=await ask(runtime,options,'full',{fileName:'strict'});
      expect(full.ok,full.error).toBe(true);
      expect(full.report.hashes).toMatchObject({input:expect.stringMatching(/^[a-f0-9]{16}$/),data:expect.stringMatching(/^[a-f0-9]{16}$/)});
      const fast=await ask(runtime,options,'edit-fast',{fileName:'fast',requestKey:'current'});
      expect(fast,fast.error).toMatchObject({ok:true,requestKey:'current',performance:{cacheHit:false},
        report:{kind:'cn-edit-fast-report',inputPath:'fast'}});
      verifyTimeline(fast.report,full.report);
      for(const key of ['snapshots','deltas','damageIdentities','effects','hashes','nonCriticalReference','timelineReview']){
        expect(fast.report).not.toHaveProperty(key);
      }
      const wire=packCnEditFastResponse(fast);
      expect(Buffer.byteLength(JSON.stringify(wire))).toBeLessThanOrEqual(kib*1024);
      expect(unpackCnEditFastResponse(structuredClone(wire))).toStrictEqual(fast);
      const cachedFull=await ask(runtime,options,'full',{fileName:'strict'});
      expect(cachedFull.performance.cacheHit).toBe(true);
      expect(cachedFull.report).toEqual(full.report);
      const cachedFast=await ask(runtime,options,'edit-fast',{fileName:'cached'});
      expect(cachedFast).toMatchObject({performance:{cacheHit:true},report:{kind:'cn-edit-fast-report',inputPath:'cached'}});
    },120000);

  it('skips canonical hashes in legal editor full, retaining hit indexing by revision and strict hash identity',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const options=scenario();
    options.actions=options.actions.slice(0,1);
    const strict=await ask(runtime,options,'full');
    expect(strict.ok,strict.error).toBe(true);
    const edited=await ask(runtime,options,'full',{policy:'edit-partial-v1'});
    expect(edited).toMatchObject({ok:true,partial:false,performance:{cacheHit:false},
      report:{hashes:{input:null,data:null}}});
    expect(edited.report).toEqual({...strict.report,hashes:{...strict.report.hashes,input:null,data:null}});
    expect(getCnHitIndex(edited.report,1).reportRevision).toBe(1);
    expect(getCnHitIndex(edited.report,2).reportRevision).toBe(2);
    const explicit=await ask(runtime,options,'full',{skipCanonicalHashes:true});
    expect(explicit.report.hashes).toMatchObject({input:null,data:null});
    expect((await ask(runtime,options,'full')).report.hashes).toEqual(strict.report.hashes);
    const verified=await ask(runtime,options,'full',{policy:'edit-partial-v1',verifyCanonicalHashes:true});
    expect(verified.report.hashes).toEqual(strict.report.hashes);
  },60000);

  it('restores every canonical hash when a strict caller reuses an unhashed compilation',async()=>{
    const options=scenario();
    options.actions=options.actions.slice(0,1);
    options.observationMs=6000;
    const source=await defaultCharacterSource(summer,options.planning.source.sourceSnapshotId);
    const {gameData,project,cnCombatContract}=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source),null);
    const core=canonicalCore.createCanonicalHeadlessCombatCore({gameData});
    const input={project,cnCombatContract};
    const compiled=core.compile(input,{skipCanonicalHashes:true});
    const edit=core.simulate(compiled,{skipCanonicalHashes:true});
    expect(edit.hashes).toMatchObject({input:null,data:null,trace:null,build:null,evaluation:null});
    const restored=core.simulate(compiled);
    const fresh=core.simulate(input);
    expect(restored.hashes).toEqual(fresh.hashes);
    for(const name of ['input','data','trace','build','evaluation'])
      expect(restored.hashes[name]).toMatch(/^[a-f0-9]{16}$/);
    expect(restored.evaluation).toEqual(edit.evaluation);
  },60000);

  it('settles an edit-fast subset with SP, cooldown and malformed-draft diagnostics',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const options=scenario();
    options.baseline.initialEnergy=0;
    options.actions=[
      heroAction(summer,13,0,'no-sp'),heroAction(summer,12,20,'e'),
      heroAction(summer,12,10000,'cd'),heroAction(summer,1,13000,'a'),
      {...heroAction(summer,1,15000,'off-grid'),startMs:15001},
    ];
    const partial=await ask(runtime,options,'edit-fast',{policy:'edit-partial-v1',revision:17});
    expect(partial,partial.error).toMatchObject({ok:true,partial:true,report:null,
      editOverlay:{kind:'cn-edit-overlay',revision:17,acceptedIds:['e','a'],rejectedIds:['no-sp','cd','off-grid'],
        diagnostics:[{rootActionId:'no-sp',code:'insufficient-sp'},{rootActionId:'cd',code:'cooldown-not-ready'},
          {rootActionId:'off-grid',code:'invalid-draft'}]}});
    const strict=await ask(runtime,options,'edit-fast');
    expect(strict).toMatchObject({ok:false,performance:{cacheHit:false}});
    const subset=await ask(runtime,{...options,actions:options.actions.filter(row=>['e','a'].includes(row.id))},'full');
    expect(subset.ok,subset.error).toBe(true);
    verifyTimeline(partial.editOverlay,subset.report);
    expect(unpackCnEditFastResponse(structuredClone(packCnEditFastResponse(partial)))).toStrictEqual(partial);
  },60000);

  it('only runs the counterfactual when requested and keeps its cache separate',async()=>{
    const createCore=canonicalCore.createCanonicalHeadlessCombatCore;
    const runs=vi.fn();
    const factory=vi.spyOn(canonicalCore,'createCanonicalHeadlessCombatCore').mockImplementation(config=>{
      const core=createCore(config);
      return {...core,simulateForCnReport(input,opts){
        runs(opts);
        return core.simulateForCnReport(input,opts);
      }};
    });
    try{
      const runtime=createCnPlanningWorkerRuntime();
      const options=scenario();
      options.actions=options.actions.slice(0,1);
      options.baseline.ordinaryCritical=2;
      const fast=await ask(runtime,options,'edit-fast');
      expect(fast.ok,fast.error).toBe(true);
      expect(runs).toHaveBeenCalledTimes(1);
      expect(runs).toHaveBeenLastCalledWith(expect.objectContaining({skipCanonicalHashes:true}));
      const nonCrit=await ask(runtime,options,'edit-fast',{includeNonCriticalReference:true});
      expect(nonCrit.ok,nonCrit.error).toBe(true);
      expect(nonCrit.report.nonCriticalReference.curve.length).toBeGreaterThan(1);
      expect(runs).toHaveBeenCalledTimes(3);
      expect(runs).toHaveBeenLastCalledWith(expect.objectContaining({skipFingerprints:true}));
      const cached=await ask(runtime,options,'edit-fast');
      expect(cached.performance.cacheHit).toBe(true);
      expect(cached.report).not.toHaveProperty('nonCriticalReference');
    }finally{factory.mockRestore();}
  },60000);

  it('round-trips the editing mode through the Worker entry and client',async()=>{
    const clientWorker={terminate:vi.fn(),postMessage(data){void worker.onmessage({data:structuredClone(data)});}};
    const worker={postMessage:vi.fn(data=>clientWorker.onmessage({data:structuredClone(data)}))};
    const client=createCnPlanningWorkerClient({createWorker:()=>clientWorker});
    vi.stubGlobal('self',worker);
    try{
      await import('../../features/workbench/cnHeadlessWorker');
      const options=scenario();
      options.actions=options.actions.slice(0,1);
      const {promise}=client.start(options,'edit',{bossScope:true,resultMode:'edit-fast',policy:'edit-partial-v1',revision:67});
      const report=await promise;
      expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({editFastWireVersion:1,ok:true,partial:false}));
      expect(report).toMatchObject({kind:'cn-edit-fast-report',inputPath:'edit',totals:{enemyHpDamage:expect.any(Number)}});
      expect(report.timelineOverlays.buffBars[0]).toHaveProperty('startMs');
      expect(report.hitMarkers[0]).toMatchObject({timeMs:expect.any(Number),actorId:`actor-${summer}`});
    }finally{client.dispose();vi.unstubAllGlobals();}
  },60000);
});
