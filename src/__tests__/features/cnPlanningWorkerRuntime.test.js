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

function options(){
  return {planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010},{characterId:null},{characterId:null}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[[10101012,0],[10101013,20]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}))};
}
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

