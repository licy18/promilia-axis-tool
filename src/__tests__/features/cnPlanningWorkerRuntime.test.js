import {afterEach,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnPlanningWorkerClient} from '../../features/workbench/cnHeadlessWorkerClient';
import {cnHandoffNextActionKey,indexCnHandoffGuides} from '../../simulation/projection/cnHandoffGuides';

function options(){
  return {planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010},{characterId:null},{characterId:null}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[[10101012,0],[10101013,20]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}))};
}
it('reuses the team timeline context for repeated normal-chain requests',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  const [drafts,calc,workers,sources]=await Promise.all([
    import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation'),
    import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../data/cnCharacterRuntimeSource'),
  ]);
  const loadCharacterSource=vi.fn(sources.loadCnCharacterRuntimeSource);
  const runtime=workers.createCnPlanningWorkerRuntime({loadCharacterSource});
  const options={planning:drafts.createCurrentCnPlanning(),teamSlots:[{characterId:101010},{characterId:101003}],observationMs:60000,
    baseline:{...calc.CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1},
    actions:[drafts.createCnPlanningActionDraft({id:'opening-e',characterId:101010,skillId:10101012,startMs:0})]};
  const request={kind:'cn-planning',bossScope:true,options};
  const timeline=await runtime({...request,resultMode:'timeline'});
  expect(timeline.ok,timeline.error).toBe(true);
  for(const tag of ['a','b']){
    const normalChain={characterId:101010,startMs:6000,ids:Array.from({length:7},(_,i)=>`${tag}-${i}`)};
    const result=await runtime({...request,resultMode:'normal-chain',options:{...options,normalChain}});
    expect(result.ok,result.error).toBe(true);
    const actions=result.report.normalChainPlan.actions;
    expect(actions.map(row=>row.startMs)).toEqual([6000,6360,6980,7780,8300]);
    expect(result.performance.normalChainPreviews).toHaveLength(1);
    const replay=await runtime({...request,resultMode:'timeline',options:{...options,actions:[...options.actions,...actions]}});
    expect(replay.ok,replay.error).toBe(true);
    expect(replay.report.actions).toEqual(result.report.actions);
    expect(replay.report.mainSkillLifecycles).toEqual(result.report.mainSkillLifecycles);
    expect(loadCharacterSource).toHaveBeenCalledTimes(2);
  }
},60000);

it('builds the same current character source report in the worker and preserves replay behavior',async()=>{
  const loadTemplate=vi.fn(async()=>template),runtime=createCnPlanningWorkerRuntime({loadTemplate});
  const request={id:1,kind:'cn-planning',options:options(),bossScope:true,fileName:'test'};
  const actual=await runtime(request);expect(actual.ok).toBe(true);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(request.options,source));
  const expected=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate({project:input.project,cnCombatContract:input.cnCombatContract}),'test');
  expect(actual.report.deltas).toEqual(expected.deltas);expect(actual.report.actions).toEqual(expected.actions);
  expect(actual.report.mainSkillLifecycles).toEqual(expected.mainSkillLifecycles);expect(actual.report.totals).toEqual(expected.totals);
  expect(actual.report.totals.enemyHpDamage).toBe(7904);
  const cached=await runtime({...request,id:2,fileName:'manual'});expect(cached.performance.cacheHit).toBe(true);
  expect(cached.report.inputPath).toBe('manual');expect(loadTemplate).not.toHaveBeenCalled();
  const changed=await runtime({...request,id:3,options:{...request.options,baseline:{...request.options.baseline,attack:2000}}});
  expect(changed.ok).toBe(true);expect(changed.performance.cacheHit).toBe(false);expect(changed.report.hashes.input).not.toBe(actual.report.hashes.input);
  expect(changed.report.totals.enemyHpDamage).toBe(15808);
},30000);
it('does not cache invalid inputs and retries a transient character source load failure',async()=>{
  const loadCharacterSource=vi.fn().mockRejectedValueOnce(new Error('temporary read failed')).mockResolvedValue(source);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource}),request={id:1,kind:'cn-planning',options:options(),bossScope:true,fileName:'test'};
  expect(await runtime(request)).toMatchObject({ok:false,error:'temporary read failed'});
  expect(await runtime({...request,id:2})).toMatchObject({ok:true});
  const invalid=options();invalid.actions[1].startMs=1;
  expect(await runtime({...request,id:3,options:invalid})).toMatchObject({ok:false});
  expect(await runtime({...request,id:4})).toMatchObject({ok:true,performance:{cacheHit:true}});
  expect(loadCharacterSource).toHaveBeenCalledTimes(3);
});
it('projects exact lifetimes through the same core and generates full diagnostics only when requested',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
  for(const inputs of [[[10101012,0],[10101013,20]],[[10101001,0],[10101001,600],[10101001,1500],[10101001,2600]]]){
    const current=options();current.actions=inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}));
    const request={kind:'cn-planning',options:current,bossScope:true,fileName:'test'};
    const preview=await runtime({...request,id:1,resultMode:'timeline'});
    expect(preview.ok).toBe(true);expect(preview.report.kind).toBe('cn-headless-timeline-preview');expect(preview.report).not.toHaveProperty('hashes');
    const full=await runtime({...request,id:2,resultMode:'full'});
    expect(full.ok).toBe(true);expect(full.report.kind).toBe('cn-headless-result-report');expect(full.performance.cacheHit).toBe(false);
    expect(preview.report.actions).toEqual(full.report.actions);expect(preview.report.mainSkillLifecycles).toEqual(full.report.mainSkillLifecycles);
    expect(preview.report.identity).toEqual(full.report.identity);
    const display=await runtime({...request,id:3,resultMode:'timeline'});
    expect(display.performance.cacheHit).toBe(true); // Full diagnostics preserve the matching display evidence.
    expect(display.report.displayFacts.length).toBeGreaterThan(0);
    if(inputs[0][0]===10101012){
      expect(display.report.displayFacts.find(f=>f.actionId==='action-0').naturalDurationMs).toBeGreaterThan(4000);
      expect(display.report.mainSkillLifecycles.find(f=>f.actionId==='action-0').stoppedAtMs).toBe(20);
    }
    expect((await runtime({...request,id:4,resultMode:'timeline'})).performance.cacheHit).toBe(true);
  }
},30000);
it('distinguishes complete damage handoffs from lost source hits and retains that evidence after full calculation',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
  for(const [inputs,status,missing] of [
    [[[10101012,0],[10101013,20]],'damage-interrupted',8],
    [[[10101013,0],[10101012,6000]],'complete-follow-through',0],
  ]){
    const current=options();current.actions=inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}));
    const request={kind:'cn-planning',options:current,bossScope:true};
    const preview=await runtime({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
    expect(preview.report.actionCompletions[0].status).toBe(status);
    expect(preview.report.actionCompletions[0].missingHitKeys).toHaveLength(missing);
    const full=await runtime({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);
    expect(full.report.actionCompletions).toEqual(preview.report.actionCompletions);
    expect(full.report.mainSkillLifecycles[0].termination).toBe('source-input-interruption');
  }
},30000);

it('validates targetAvailableAtMs and sanitizes petDeployments capturedModuleSkills as static config identity',async()=>{
  const pet537=JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-500537.json`,'utf8'));
  const runtime=createCnPlanningWorkerRuntime({
    loadTemplate:async()=>template,
    loadCharacterSource:async()=>source,
    loadPetSource:async()=>pet537,
  });
  const baseOpts=options();
  expect(await runtime({id:10,kind:'cn-planning',bossScope:true,options:{...baseOpts,targetAvailableAtMs:-50}}))
    .toMatchObject({ok:false,error:'目标可攻击出场时刻必须为非负有限数'});
  expect(await runtime({id:11,kind:'cn-planning',bossScope:true,options:{
    ...baseOpts,targetAvailableAtMs:500,
    petDeployments:[{ownerActorId:'actor-101010',petId:500537,petLevel:1,initialSp:100,capturedModuleSkills:'invalid'}],
  }})).toMatchObject({ok:false,error:'奇波附属模块技能声明格式无效'});
  expect(await runtime({id:12,kind:'cn-planning',bossScope:true,options:{
    ...baseOpts,targetAvailableAtMs:500,
    petDeployments:[{ownerActorId:'actor-101010',petId:500537,petLevel:1,initialSp:100,capturedModuleSkills:[{moduleType:5,skillId:-1,skillLv:1}]}],
  }})).toMatchObject({ok:false,error:'奇波附属模块技能声明缺少有效的静态配置字段'});

  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCurrentCnPlanning,createCnPlanningActionDraft},{CN_PLANNING_REFERENCE_BASELINE:pbBase},{createCnPlanningWorkerRuntime:createPbWorker},{loadCnCharacterRuntimeSource},{default:cultivation}]=await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../data/cnCharacterRuntimeSource'),
      import('../../data/cn3217420CultivationCatalog.json'),
    ]);
    const pbRuntime=createPbWorker({
      loadCharacterSource:(id,snapshot)=>loadCnCharacterRuntimeSource(id,snapshot),
      loadPetSource:async()=>pet537,
    });
    const elementPropertyIds=Object.fromEntries(cultivation.tables.battle_info
      .filter(row=>row.attrVal>=51&&row.attrVal<=60).map(row=>[row.elementType,row.attrVal]));
    const openingPanel={
      kind:'captured-opening-panel',
      source:{kind:'captured-opening-snapshot',sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,line:1},
      attributes:[
        {id:1,effectiveValue:2000},{id:3,effectiveValue:200},{id:5,effectiveValue:5000},
        {id:7,effectiveValue:0},{id:8,effectiveValue:1.5},{id:21,effectiveValue:0},
        {id:29,effectiveValue:0},...[51,52,53,54,55,56,57,58,59,60].map(id=>({id,effectiveValue:id===59?1000:0})),
        {id:105,effectiveValue:0},{id:107,effectiveValue:0},{id:222,effectiveValue:10000},
        {id:229,effectiveValue:100},{id:230,effectiveValue:500},
      ],
      elementPropertyIds,
    };
    const invalidPanel=await pbRuntime({id:12.5,kind:'cn-planning',bossScope:true,options:{
      planning:createCurrentCnPlanning(),teamSlots:[{characterId:109002}],
      baseline:{...pbBase,initialEnergy:100,capturedOpeningPanel:{kind:'wrong'}},
      actions:[createCnPlanningActionDraft({id:'act-0',characterId:109002,skillId:10900201,startMs:0})],
    }});
    expect(invalidPanel).toMatchObject({ok:false,error:'开局捕获面板声明格式无效'});

    const res=await pbRuntime({id:13,kind:'cn-planning',bossScope:true,resultMode:'full',options:{
      planning:createCurrentCnPlanning(),
      teamSlots:[{characterId:109002}],
      baseline:{...pbBase,initialEnergy:100,capturedOpeningPanel:openingPanel},
      actions:[createCnPlanningActionDraft({id:'act-0',characterId:109002,skillId:10900201,startMs:1200})],
      targetAvailableAtMs:1200,
      petDeployments:[{
        ownerActorId:'actor-109002',petId:500537,petLevel:30,initialSp:100,signatureLevel:1,
        capturedModuleSkills:[{moduleType:5,subModuleId:0,skillId:536012,skillLv:1,rogueField:'ignored'}],
      }],
    }});
    expect(res.ok,res.error).toBe(true);
    expect(res.report.totals.enemyHpDamage).toBeGreaterThan(0);
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
},30000);

it('forwards handoffQueries in timeline/full and completes end-to-end verifyHandoff via real worker client + runtime',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [
      {createCurrentCnPlanning,createCnPlanningActionDraft},
      {CN_PLANNING_REFERENCE_BASELINE:pbBase},
      {createCnPlanningWorkerRuntime:createPbWorker},
      {createCnPlanningWorkerClient:createPbClient},
      {loadCnCharacterRuntimeSource},
    ]=await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../features/workbench/cnHeadlessWorkerClient'),
      import('../../data/cnCharacterRuntimeSource'),
    ]);
    const pbRuntime=createPbWorker({
      loadCharacterSource:(id,snapshot)=>loadCnCharacterRuntimeSource(id,snapshot),
    });
    const client=createPbClient({
      createWorker:()=>{
        const worker={
          terminate:vi.fn(),
          onmessage:null,
          onerror:null,
          onmessageerror:null,
          postMessage(msg){
            pbRuntime(msg).then(reply=>{worker.onmessage?.({data:reply});});
          },
        };
        return worker;
      },
    });
    const makeSingleOpts=(characterId,firstSkillId,extra={})=>({
      planning:createCurrentCnPlanning(),
      teamSlots:[{characterId},{characterId:null},{characterId:null}],
      observationMs:extra.observationMs??12000,
      baseline:{...pbBase,initialEnergy:100,...extra},
      actions:[createCnPlanningActionDraft({id:'a0',characterId,skillId:firstSkillId,startMs:0})],
    });
    // 1. Xiaoyu E -> R 1480ms verified end-to-end + timeline/full prefixKey parity & window boundary
    const xiaoyu39s=makeSingleOpts(101010,10101012,{observationMs:39000});
    const xiaoyuQuery={actorId:'actor-101010',actionId:'a0',next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
    const timeline39s=await client.start(xiaoyu39s,'xiaoyu-timeline-39s',{bossScope:true,resultMode:'timeline',handoffQueries:[xiaoyuQuery]}).promise;
    const full39s=await client.start(xiaoyu39s,'xiaoyu-full-39s',{bossScope:true,resultMode:'full',handoffQueries:[xiaoyuQuery]}).promise;
    const verified39s=await client.verifyHandoff(xiaoyu39s,'xiaoyu-verify-39s',{bossScope:true,query:xiaoyuQuery}).promise;
    const tlKey39s=timeline39s.handoffGuides[0].prefixKey;
    expect(timeline39s.observationEndMs).toBe(39000);
    expect(full39s.observationEndMs).toBe(39000);
    expect(full39s.handoffGuides[0].prefixKey).toBe(tlKey39s);
    expect(verified39s.prefixKey).toBe(tlKey39s);
    expect(verified39s.handoffGuides[0]).toMatchObject({
      prefixKey:tlKey39s,actorId:'actor-101010',actionId:'a0',
      nextActionKey:cnHandoffNextActionKey(xiaoyuQuery.next),status:'verified',safe:{inputAtMs:1480},
    });
    expect(indexCnHandoffGuides(verified39s.handoffGuides)(
      'actor-101010','a0',cnHandoffNextActionKey(xiaoyuQuery.next),tlKey39s
    )).toMatchObject({status:'verified',safe:{inputAtMs:1480}});

    // Different effective observation windows (12s vs 30s vs 39s timeline preview) stay strictly separated
    const xiaoyu30s=makeSingleOpts(101010,10101012,{observationMs:30000});
    const full30s=await client.start(xiaoyu30s,'xiaoyu-full-30s',{bossScope:true,resultMode:'full',handoffQueries:[xiaoyuQuery]}).promise;
    expect(full30s.observationEndMs).toBe(30000);
    expect(full30s.handoffGuides[0].prefixKey).not.toBe(tlKey39s);

    const xiaoyuOpts=makeSingleOpts(101010,10101012);
    const previewReport=await client.start(xiaoyuOpts,'xiaoyu-preview',{bossScope:true,resultMode:'timeline',handoffQueries:[xiaoyuQuery]}).promise;
    expect(previewReport.observationEndMs).toBe(39000);
    expect(previewReport.handoffGuides[0].prefixKey).toBe(tlKey39s);
    expect(previewReport.handoffGuides).toMatchObject([{
      actorId:'actor-101010',actionId:'a0',naturalStopMs:4620,earliest:{inputAtMs:20},status:'candidate',
    }]);
    const fullReport=await client.start(xiaoyuOpts,'xiaoyu-full',{bossScope:true,resultMode:'full',handoffQueries:[xiaoyuQuery]}).promise;
    expect(fullReport.observationEndMs).toBe(12000);
    expect(fullReport.handoffGuides).toMatchObject([{
      actorId:'actor-101010',actionId:'a0',naturalStopMs:4620,earliest:{inputAtMs:20},status:'candidate',
    }]);
    const xiaoyuVerified=await client.verifyHandoff(xiaoyuOpts,'xiaoyu-verify',{bossScope:true,query:xiaoyuQuery}).promise;
    expect(fullReport.handoffGuides[0].prefixKey).toBe(xiaoyuVerified.prefixKey);
    expect(xiaoyuVerified.prefixKey).not.toBe(full30s.handoffGuides[0].prefixKey);
    expect(previewReport.handoffGuides[0].prefixKey).not.toBe(xiaoyuVerified.prefixKey);
    expect(previewReport.handoffGuides[0].prefixKey).toBe(tlKey39s);
    expect(indexCnHandoffGuides(xiaoyuVerified.handoffGuides)(
      'actor-101010','a0',cnHandoffNextActionKey(xiaoyuQuery.next),previewReport.handoffGuides[0].prefixKey
    )).toBeNull();
    expect(indexCnHandoffGuides(xiaoyuVerified.handoffGuides)(
      'actor-101010','a0',cnHandoffNextActionKey(xiaoyuQuery.next),tlKey39s
    )).toBeNull();
    expect(xiaoyuVerified.handoffGuides[0]).toMatchObject({
      actorId:'actor-101010',actionId:'a0',nextActionKey:cnHandoffNextActionKey(xiaoyuQuery.next),
      status:'verified',safe:{inputAtMs:1480},
    });

    // The default source uses the request-identity fast path.
    const defaultRuntime=createPbWorker();
    const defaultOptions={...xiaoyuOpts,handoffQueries:[xiaoyuQuery]};
    const runDefault=(resultMode,observationMs)=>defaultRuntime({
      id:`default-${resultMode}-${observationMs}`,kind:'cn-planning',bossScope:true,resultMode,
      options:{...defaultOptions,observationMs},
    });
    const defaultPreview=await runDefault('timeline',12000);
    const defaultTimeline=await runDefault('timeline',39000);
    const defaultFull=await runDefault('full',39000);
    const defaultVerify=await runDefault('verify-handoff',39000);
    const defaultShort=await runDefault('verify-handoff',12000);
    for(const reply of [defaultPreview,defaultTimeline,defaultFull,defaultVerify,defaultShort]){
      expect(reply.ok,reply.error).toBe(true);
    }
    const defaultKey=defaultTimeline.report.handoffGuides[0].prefixKey;
    expect(defaultPreview.report.handoffGuides).toEqual(defaultTimeline.report.handoffGuides);
    expect(defaultFull.report.handoffGuides[0].prefixKey).toBe(defaultKey);
    expect(defaultVerify.report.prefixKey).toBe(defaultKey);
    expect(defaultShort.report.prefixKey).not.toBe(defaultKey);

    // 2. Ennis A1 -> E 120ms and A1 -> A2 200ms verified end-to-end
    const ennisOpts=makeSingleOpts(112002,11200201);
    const ennisEQuery={actorId:'actor-112002',actionId:'a0',next:{actorId:'actor-112002',inputType:3,skillId:11200212}};
    const ennisEVerified=await client.verifyHandoff(ennisOpts,'ennis-e',{bossScope:true,query:ennisEQuery}).promise;
    expect(ennisEVerified.handoffGuides[0]).toMatchObject({status:'verified',earliest:{inputAtMs:20},safe:{inputAtMs:120}});

    const ennisA2Query={actorId:'actor-112002',actionId:'a0',next:{actorId:'actor-112002',inputType:1,skillId:11200201}};
    const ennisA2Verified=await client.verifyHandoff(ennisOpts,'ennis-a2',{bossScope:true,query:ennisA2Query}).promise;
    expect(ennisA2Verified.handoffGuides[0]).toMatchObject({status:'verified',earliest:{inputAtMs:200,route:'combo'},safe:{inputAtMs:200}});

    // 3. Ruby Heavy -> R unknown (still returns valid resultMode:'verify-handoff' report without throwing)
    const rubyOpts=makeSingleOpts(103002,10300210);
    const rubyQuery={actorId:'actor-103002',actionId:'a0',next:{actorId:'actor-103002',inputType:4,skillId:10300213}};
    const rubyResult=await client.verifyHandoff(rubyOpts,'ruby-heavy',{bossScope:true,query:rubyQuery}).promise;
    expect(rubyResult.handoffGuides[0]).toMatchObject({
      status:'unknown',safe:null,reasons:expect.arrayContaining(['no-comparable-source-damage']),
    });

    // 4. Direct runtime verify-handoff rejects missing queries explicitly (never downgrades to full)
    expect(await pbRuntime({id:'bad-empty',kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:xiaoyuOpts}))
      .toMatchObject({ok:false,error:'衔接验证需要至少一条 handoffQueries'});

    // 5. Team verify-handoff reuses teamStaticContexts & invalidates prefixKey on cultivation/action edits
    const teamBase={
      planning:createCurrentCnPlanning(),
      teamSlots:[{characterId:112002},{characterId:101010},{characterId:109002}],
      observationMs:15000,
      baseline:{...pbBase,initialEnergy:100},
      actions:[createCnPlanningActionDraft({id:'team-a0',characterId:112002,skillId:11200201,startMs:0})],
    };
    const teamQuery={actorId:'actor-112002',actionId:'team-a0',next:{actorId:'actor-112002',inputType:3,skillId:11200212}};
    const teamFull=await pbRuntime({id:'team-full',kind:'cn-planning',bossScope:true,resultMode:'full',options:{...teamBase,handoffQueries:[teamQuery]}});
    expect(teamFull.ok,teamFull.error).toBe(true);
    const teamVerify1=await pbRuntime({id:'team-v1',kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:{...teamBase,handoffQueries:[teamQuery]}});
    expect(teamVerify1).toMatchObject({ok:true,resultMode:'verify-handoff'});
    expect(teamVerify1.performance.prepareInputMs).toBeLessThan(25);
    expect(teamVerify1.report.handoffGuides[0]).toMatchObject({
      prefixKey:teamFull.report.handoffGuides[0].prefixKey,
      status:'verified',safe:{inputAtMs:120},
    });
    // Cultivation / attack change invalidates static context & prefixKey
    const teamAttackMutated={...teamBase,baseline:{...teamBase.baseline,attack:2200},handoffQueries:[teamQuery]};
    const teamVerifyMutated=await pbRuntime({id:'team-v2',kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:teamAttackMutated});
    expect(teamVerifyMutated).toMatchObject({ok:true,resultMode:'verify-handoff'});
    expect(teamVerifyMutated.report.prefixKey).not.toBe(teamVerify1.report.prefixKey);
    expect(teamVerifyMutated.report.handoffGuides[0]).toMatchObject({status:'verified',safe:{inputAtMs:120}});
    // Action prefix change invalidates prefixKey while keeping static prepare < 25ms
    const teamShifted={...teamBase,actions:[createCnPlanningActionDraft({id:'team-a0',characterId:112002,skillId:11200201,startMs:20})],handoffQueries:[teamQuery]};
    const teamVerifyShifted=await pbRuntime({id:'team-v3',kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:teamShifted});
    expect(teamVerifyShifted).toMatchObject({ok:true,resultMode:'verify-handoff'});
    expect(teamVerifyShifted.performance.prepareInputMs).toBeLessThan(25);
    expect(teamVerifyShifted.report.prefixKey).not.toBe(teamVerify1.report.prefixKey);
    expect(teamVerifyShifted.report.handoffGuides[0]).toMatchObject({status:'verified',safe:{inputAtMs:140}});
    const team39s={...teamBase,observationMs:39000,handoffQueries:[teamQuery]};
    const teamTimeline39s=await pbRuntime({id:'team-tl-39s',kind:'cn-planning',bossScope:true,resultMode:'timeline',options:team39s});
    const teamVerify39s=await pbRuntime({id:'team-vh-39s',kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:team39s});
    expect(teamTimeline39s.ok,teamTimeline39s.error).toBe(true);
    expect(teamVerify39s.ok,teamVerify39s.error).toBe(true);
    expect(teamTimeline39s.report.observationEndMs).toBe(39000);
    const teamTlKey=teamTimeline39s.report.handoffGuides[0].prefixKey;
    expect(teamVerify39s.report.prefixKey).toBe(teamTlKey);
    expect(teamVerify39s.report.prefixKey).not.toBe(teamVerify1.report.prefixKey);
    expect(indexCnHandoffGuides(teamVerify39s.report.handoffGuides)(
      'actor-112002','team-a0',cnHandoffNextActionKey(teamQuery.next),teamTlKey
    )).toMatchObject({status:'verified',safe:{inputAtMs:120}});
    client.dispose();
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
},120000);

