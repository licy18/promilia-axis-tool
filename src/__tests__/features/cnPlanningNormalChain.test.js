import {it,expect,vi} from 'vitest';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import template from '../../data/cnPlanningSupportedFreeInput.json';
const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
const options=inputs=>({planning:createCurrentCnPlanning(),baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
  teamSlots:[{characterId:101010}],actions:inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`existing-${i}`,skillId,startMs}))});
it('plans an entire current-source normal chain as one request and preserves ordinary core execution',async()=>{
  const input=options([]);input.normalChain={ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:0};
  const result=await runtime({id:1,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  expect(result.ok,result.error).toBe(true);expect(result.report.normalChainPlan.actions).toHaveLength(5);
  expect(result.report.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005]);
  expect(result.report.actionCompletions.map(a=>a.status)).toEqual(['complete-follow-through','complete-follow-through','complete-follow-through','complete-follow-through','natural-end']);
  expect(result.report.actionCompletions.map(a=>a.observedHitCount)).toEqual([1,4,21,4,8]);
  expect(result.report.actionCompletions[2].tailContinues).toBe(true);
  const actions=result.report.normalChainPlan.actions;expect(actions.every(a=>a.startMs%20===0)).toBe(true);
  expect(new Set(actions.map(a=>a.generationBatch.batchId)).size).toBe(1);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...input,normalChain:undefined,actions}});
  expect(full.ok,full.error).toBe(true);expect(full.report.actions).toEqual(result.report.actions);
},30000);
it('uses the real enhanced successor chain after R and returns no partial success for an illegal drop',async()=>{
  const input=options([[10101013,0]]);input.normalChain={ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:9500};
  const result=await runtime({id:2,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  expect(result.ok,result.error).toBe(true);expect(result.report.normalChainPlan.actions).toHaveLength(3);
  expect(result.report.actions.slice(1).map(a=>a.skillId)).toEqual([10101001,10101004,10101005]);
  expect(result.report.actionCompletions.slice(1).map(a=>a.status)).toEqual(['complete-follow-through','complete-follow-through','natural-end']);
  input.normalChain.startMs=1000;
  expect(await runtime({id:3,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input})).toMatchObject({ok:false});
});

it('requests the actual first normal input and uses its verified start before laying out the batch',async()=>{
  const input=options([[10101012,0]]);
  const actorId='actor-101010',skillId=10101001;
  const next={actorId,inputType:1,skillId,gesture:'tap'};
  const handoffQuery={actorId,actionId:'existing-0',next};
  const ids=['n1','n2','n3','n4','n5'];
  const handoffGuides=[{actorId,actionId:handoffQuery.actionId,next,nextActionKey:cnHandoffNextActionKey(next),prefixKey:'current',
    sourceSnapshotId:'cn-pc-2451868-planning',naturalStopMs:4620,status:'verified',reasons:[],safe:{inputAtMs:1480,effectiveAtMs:1480,evidence:'replayed'}}];
  const preview=vi.fn(async nextOptions=>nextOptions.handoffQueries?{handoffGuides}:{actions:[...nextOptions.actions]});
  const request={ids,characterId:101010,skillId,handoffQuery};
  const result=await planCnNormalChain({options:input,request,preview,sourceWindowChain:true});
  expect(preview.mock.calls[0][0]).toMatchObject({handoffQueries:[handoffQuery],actions:input.actions});
  const seed=preview.mock.calls[1][0].actions.at(-1);
  expect(seed).toMatchObject({id:'n1',skillId,startMs:1480,normalInputMode:'tap'});
  expect(result.normalChainPlan.actions[0]).toMatchObject({skillId,startMs:1480,generationBatch:{skillId,source:'cn-normal-input-chain'}});
  expect(input.actions).toHaveLength(1);

  preview.mockClear();
  await planCnNormalChain({options:input,request,report:{handoffGuides},prefixKey:'current',preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions.at(-1)).toMatchObject({skillId,startMs:1480});

  preview.mockClear();
  await planCnNormalChain({options:input,request:{...request,startMs:4800},preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions.at(-1)).toMatchObject({skillId,startMs:4800});
  await expect(planCnNormalChain({options:input,request:{...request,skillId:10101013},preview})).rejects.toThrow('起手技能');
});

it('keeps a same-tick switch in the prefix when the first normal starts in the new lane',async()=>{
  const input=options([]);
  const swap={id:'swap',type:'switch',startMs:400};
  input.actions=[swap];
  const preview=vi.fn(async next=>({actions:next.actions}));
  await planCnNormalChain({options:input,request:{ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:400},
    preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions).toMatchObject([swap,{id:'n1',skillId:10101001,startMs:400}]);
});

it('revalidates the current 3217420 prefix when Anise A1 keeps its ID but moves from 0 to 20ms',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [drafts,{loadCnCharacterRuntimeSource},{createCnCharacterPlanningInput},{applyCnBossReleaseScope},
      {createCanonicalHeadlessCombatCore},{verifyCnHandoffGuide}]=await Promise.all([
      import('../../domain/cnPlanningDraft'),import('../../data/cnCharacterRuntimeSource'),import('../../domain/cnCharacterPlanning'),
      import('../../domain/cnBossRelease'),import('../../simulation/headless/canonicalHeadlessCombatCore'),
      import('../../simulation/projection/cnHandoffGuides'),
    ]);
    const characterId=112002,skillId=11200201,actorId='actor-112002';
    const planning=drafts.createCurrentCnPlanning(),catalog=drafts.resolveCnPlanningSource(planning).catalog;
    expect(catalog.sourceSnapshotId).toBe('cn-pc-3217420-planning');
    const source=await loadCnCharacterRuntimeSource(characterId,catalog.sourceSnapshotId);
    const first=drafts.createCnPlanningActionDraft({catalog,id:'a0',characterId,skillId,startMs:0});
    const previous={planning,teamSlots:[{characterId}],observationMs:12000,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:[first]};
    const current={...previous,actions:[{...first,startMs:20}]};
    const bind=opts=>applyCnBossReleaseScope(createCnCharacterPlanningInput(opts,source));
    const core=createCanonicalHeadlessCombatCore({gameData:bind(previous).gameData});
    const query={actorId,actionId:first.id,next:{actorId,inputType:1,skillId}};
    const ids=['n1','n2','n3','n4','n5'];
    const appendAt=(opts,startMs)=>({...opts,actions:[...opts.actions,
      drafts.createCnPlanningActionDraft({catalog,id:'n1',characterId,skillId,startMs})]});
    async function verify(opts){
      const input=bind(opts);
      const {report}=core.previewTimeline(input,{handoffQueries:[query]});
      const [{prefixKey}]=report.handoffGuides;
      const result=core.replayCnHandoffInput(input);
      const guide=await verifyCnHandoffGuide({result,prefixKey,query,replay:({inputAtMs})=>({
        result:core.replayCnHandoffInput(bind(appendAt(opts,inputAtMs))),actionId:'n1',
      })});
      return {...report,handoffGuides:[guide]};
    }

    const staleReport=await verify(previous),activeReport=await verify(current);
    const [stale]=staleReport.handoffGuides,[active]=activeReport.handoffGuides;
    expect(stale).toMatchObject({status:'verified',safe:{inputAtMs:200}});
    expect(active).toMatchObject({status:'verified',safe:{inputAtMs:220}});
    expect(active.prefixKey).not.toBe(stale.prefixKey);
    expect(()=>core.previewTimeline(bind(appendAt(current,200)))).toThrow(/来源许可窗口/);

    const request={ids,characterId,skillId,handoffQuery:query};
    const preview=vi.fn(async opts=>{
      if(opts.handoffQueries){
        expect(opts.actions).toEqual(current.actions);
        return activeReport;
      }
      return core.previewTimeline(bind(opts)).report;
    });
    const fresh=await planCnNormalChain({options:current,request,preview,report:staleReport,sourceWindowChain:true});
    expect(preview.mock.calls[0][0].handoffQueries).toEqual([query]);
    expect(fresh.normalChainPlan.actions[0]).toMatchObject({id:'n1',startMs:220});
    expect(fresh.actions.find(action=>action.id==='n1')).toMatchObject({skillId:11200202,startMs:220});

    preview.mockClear();
    const bound=await planCnNormalChain({options:current,request,preview,report:activeReport,prefixKey:active.prefixKey,sourceWindowChain:true});
    expect(preview.mock.calls[0][0].handoffQueries).toBeUndefined();
    expect(bound.normalChainPlan.actions[0].startMs).toBe(220);
  }finally{
    vi.unstubAllEnvs();
  }
});

it('uses the current projected stop when a refreshed prefix has no guide',async()=>{
  const input=options([[10101012,20]]);
  const actorId='actor-101010',skillId=10101001,actionId=input.actions[0].id;
  const next={actorId,inputType:1,skillId};
  const handoffQuery={actorId,actionId,next};
  const staleReport={handoffGuides:[{actorId,actionId,next,nextActionKey:cnHandoffNextActionKey(next),
    anchorMs:null,prefixKey:'earlier',status:'unknown',naturalStopMs:4620}]};
  const actualReport={handoffGuides:[],actions:[{id:actionId,skillId:10101012,startMs:20}],
    mainSkillLifecycles:[{actionId,formIndex:0,stoppedAtMs:4640}]};
  const preview=vi.fn(async opts=>opts.handoffQueries?actualReport:{actions:opts.actions});
  const request={ids:['n1','n2','n3','n4','n5'],characterId:101010,skillId,handoffQuery};
  const result=await planCnNormalChain({options:input,request,report:staleReport,preview,sourceWindowChain:true});
  expect(result.normalChainPlan.actions[0].startMs).toBe(4660);
  expect(preview).toHaveBeenCalledTimes(2);
});

it('auto-advances live 35102511 Xiaoyu H@0 click normal-chain past the 1320..1720ms heavy window and permits Ruby dodge-attack',async()=>{
  const [{CN_PLANNING_CATALOGS},{CN_LIVE_35102511_SOURCE_ID},{CN_PLANNING_MODE,normalizeCnPlanning,resolveCnPlanningSource},
    {buildCnNewHeroDefaultBaseline},{default:liveCultivation}]=await Promise.all([
    import('../../data/cnCurrentPlanningCatalog'),
    import('../../simulation/compiler/cnSourceSnapshot'),
    import('../../domain/cnPlanningDraft'),
    import('../../domain/cnLoadoutDefaults'),
    import('../../data/cn35102511CultivationCatalog.json'),
  ]);
  const liveCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID);
  const livePlanning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:liveCatalog});
  const liveSource=resolveCnPlanningSource(livePlanning);
  const liveWorker=createCnPlanningWorkerRuntime();

  const xiaoyu=liveSource.heroes.find(row=>row.characterId===101010);
  const xiaoyuIds=Array.from({length:xiaoyu.normalChain.maxInputs},(_,i)=>`live-xy-${i}`);
  const xiaoyuBase=buildCnNewHeroDefaultBaseline(liveCultivation,101010,{grade:4,initialEnergy:100,maxHp:1e8,targetToughness:100000,ordinaryCritical:0});
  const h0=createCnPlanningActionDraft({catalog:liveCatalog,id:'h0',characterId:101010,skillId:10101010,startMs:0});
  const handoffQuery={actorId:'actor-101010',actionId:'h0',next:{actorId:'actor-101010',inputType:1,skillId:10101001,gesture:'tap'}};

  const clicked=await liveWorker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',options:{
    planning:livePlanning,teamSlots:[{characterId:101010}],actions:[h0],observationMs:30000,baseline:xiaoyuBase,
    normalChain:{ids:xiaoyuIds,characterId:101010,skillId:10101001,startMs:1320,handoffQuery},
  }});
  expect(clicked.ok,clicked.error).toBe(true);
  expect(clicked.report.normalChainPlan.actions.map(action=>action.startMs)).toEqual([1740,2100,2720,3520,4040]);

  const dropped=await liveWorker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',options:{
    planning:livePlanning,teamSlots:[{characterId:101010}],actions:[h0],observationMs:30000,baseline:xiaoyuBase,
    normalChain:{ids:xiaoyuIds,characterId:101010,skillId:10101001,startMs:1320},
  }});
  expect(dropped).toMatchObject({ok:false,error:expect.stringContaining('派生重击')});

  const ruby=liveSource.heroes.find(row=>row.characterId===103002);
  const rubyIds=Array.from({length:ruby.normalChain.maxInputs},(_,i)=>`live-ruby-${i}`);
  const rubyBase=buildCnNewHeroDefaultBaseline(liveCultivation,103002,{grade:0,initialEnergy:100,maxHp:1e8,targetToughness:100000,ordinaryCritical:0});
  const d0=createCnPlanningActionDraft({catalog:liveCatalog,id:'d0',characterId:103002,skillId:10300214,startMs:0});
  const rubyDodge=await liveWorker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',options:{
    planning:livePlanning,teamSlots:[{characterId:103002}],actions:[d0],observationMs:30000,baseline:rubyBase,
    normalChain:{ids:rubyIds,characterId:103002,skillId:10300201,startMs:40},
  }});
  expect(rubyDodge.ok,rubyDodge.error).toBe(true);
  expect(rubyDodge.report.actions.find(action=>action.id===rubyIds[0])?.skillId).toBe(10300215);
},60000);
