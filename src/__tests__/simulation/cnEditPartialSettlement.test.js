import {afterAll,describe,expect,it,vi} from 'vitest';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,createCurrentCnPlanning} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {getCnJointStrikeAction,getCnPetCommandAction} from '../../domain/cnPetPlanning';
import * as editProjection from '../../simulation/projection/cnEditOverlayProjection';
import * as canonicalCore from '../../simulation/headless/canonicalHeadlessCombatCore';
import {cnActionRejection} from '../../domain/cnActionRejection';

vi.hoisted(()=>vi.stubEnv('MODE','cn-boss-public-beta'));
afterAll(()=>vi.unstubAllEnvs());

const summer=109002,xiaoyu=101010,anise=112002;
const sourceSnapshotId='cn-pc-3217420-planning';
const heroAction=(characterId,slot,startMs,id)=>createCnPlanningActionDraft({
  characterId,skillId:characterId*100+slot,startMs,id,...(slot===1?{normalInputMode:'tap'}:{}),
});
const swap=(actorCharacterId,targetCharacterId,startMs,id)=>createCnPlanningSwitchDraft({actorCharacterId,targetCharacterId,startMs,id});
const summerActions=()=>[0,1800,5200,6360,7440,10840,12000,13080,18400,20800]
  .map((at,index)=>heroAction(summer,[12,10,1,1,10,1,1,10,12,13][index],at,`a${index}`));
const options=(actions,characterIds=[xiaoyu],baseline={})=>({
  planning:createCurrentCnPlanning(),teamSlots:characterIds.map(characterId=>({characterId})),
  observationMs:30000,actions,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:50,
    initialEnergy:100,maxHp:10000000,...baseline},
});
const request=(options,extra={})=>({kind:'cn-planning',bossScope:true,resultMode:'full',options,...extra});
const edit=(runtime,opts,extra={})=>runtime(request(opts,{policy:'edit-partial-v1',revision:17,...extra}));

function partial(result){
  expect(result,result.error).toMatchObject({ok:true,partial:true,policy:'edit-partial-v1',report:null,
    editOverlay:{kind:'cn-edit-overlay',complete:false,revision:17,observationEndMs:30000,contextHash:expect.any(String)}});
  return result.editOverlay;
}

async function sameSubset(runtime,overlay,opts,settledReport){
  const accepted=new Set(overlay.acceptedIds);
  const strict=await runtime(request({...opts,actions:opts.actions.filter(row=>accepted.has(row.id)),
    ...(opts.petCommands?{petCommands:opts.petCommands.filter(row=>accepted.has(row.id))}:{})}));
  expect(strict.ok,strict.error).toBe(true);
  for(const key of ['clockTrace','timelineOverlays','resourceCurves','damageCurve','stanceWindows',
    'specialResources','actions','mainSkillLifecycles','totals','appliedTotals'])
    expect(overlay[key],key).toEqual(strict.report[key]??null);
  if(settledReport){
    const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
    expect(hp(settledReport)).toEqual(hp(strict.report));
  }
}

describe('P0-A edit-partial-v1',()=>{
  it('keeps full strict output for a legal edit and separates strict and editor result caches',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const opts=options([heroAction(xiaoyu,12,0,'e'),heroAction(xiaoyu,13,1480,'r')]);
    const strict=await runtime(request(opts,{id:1,fileName:'same'}));
    expect(strict.ok,strict.error).toBe(true);
    const legal=await runtime(request({...opts,policy:'edit-partial-v1',revision:1},{id:2,fileName:'same'}));
    expect(legal).toMatchObject({ok:true,partial:false,editOverlay:null,policy:'edit-partial-v1',performance:{cacheHit:false}});
    expect(legal.report).toEqual({...strict.report,hashes:{...strict.report.hashes,input:null,data:null}});
    const invalid={...opts,actions:[...opts.actions,heroAction(xiaoyu,13,8000,'early-r')]};
    expect((await edit(runtime,invalid)).partial).toBe(true);
    expect((await runtime(request(invalid))).ok).toBe(false);
    expect(await runtime(request(opts,{id:3}))).toMatchObject({ok:true,performance:{cacheHit:true}});
  });

  it('excludes the early second E and preserves the strict suffix and all tracks',async()=>{
    const actions=summerActions();
    actions[8]={...actions[8],startMs:15500};
    const opts=options(actions,[summer]);
    const runtime=createCnPlanningWorkerRuntime();
    expect(await runtime(request(opts))).toMatchObject({ok:false,error:expect.stringContaining('冷却尚未恢复')});
    const projection=vi.spyOn(editProjection,'projectCnEditOverlay');
    try{
      const overlay=partial(await edit(runtime,opts));
      expect(overlay.rejectedIds).toEqual(['a8']);
      expect(overlay.acceptedIds).toContain('a9');
      expect(overlay.diagnostics[0]).toMatchObject({rootActionId:'a8',actorId:`actor-${summer}`,
        severity:'rejected',code:'cooldown-not-ready',remainingMs:expect.closeTo(509,0),readyAtMs:expect.closeTo(16009,0)});
      expect(overlay.timelineOverlays.buffBars.length).toBeGreaterThan(0);
      expect(overlay.timelineOverlays.cooldownBars.length).toBeGreaterThan(0);
      expect(overlay.clockTrace.intervals.length).toBeGreaterThan(0);
      await sameSubset(runtime,overlay,opts,projection.mock.calls[0][0].report);
    }finally{projection.mockRestore();}
  });

  it('proves the earlier insufficient SP before deleting a later draft or permission error',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const opts=options([
      heroAction(summer,13,0,'empty-r'),
      heroAction(summer,12,20,'valid-e'),
      heroAction(summer,1,9000,'valid-a'),
      {...heroAction(summer,12,11000,'off-grid'),startMs:11001},
    ],[summer],{initialEnergy:0});
    const overlay=partial(await edit(runtime,opts));
    expect(overlay.acceptedIds).toEqual(['valid-e','valid-a']);
    expect(overlay.diagnostics).toEqual([
      expect.objectContaining({rootActionId:'empty-r',code:'insufficient-sp',available:0,required:100,severity:'rejected'}),
      expect.objectContaining({rootActionId:'off-grid',code:'invalid-draft',timeMs:11001,severity:'rejected'}),
    ]);
    await sameSubset(runtime,overlay,opts);
  });

  it.each([
    [3840,'permission-window','rejected',5200],
    [3360,'same-tick-uncertain','uncertain',null],
  ])('attributes Summer H → A at %i to the authored followup',async(at,code,severity,nextPermissionMs)=>{
    const actions=summerActions().slice(0,3);
    actions[2]={...actions[2],startMs:at};
    const opts=options(actions,[summer]);
    const runtime=createCnPlanningWorkerRuntime();
    const overlay=partial(await edit(runtime,opts));
    expect(overlay.acceptedIds).toEqual(['a0','a1']);
    expect(overlay.diagnostics[0]).toMatchObject({rootActionId:'a2',code,severity,nextPermissionMs});
    expect(overlay[severity==='uncertain'?'uncertainIds':'rejectedIds']).toEqual(['a2']);
    await sameSubset(runtime,overlay,opts);
  });

  it('keeps the first input and rejects the later draft at the same timestamp',async()=>{
    const opts=options([heroAction(xiaoyu,12,0,'first'),heroAction(xiaoyu,13,0,'second')]);
    const runtime=createCnPlanningWorkerRuntime();
    const overlay=partial(await edit(runtime,opts));
    expect(overlay.diagnostics[0]).toMatchObject({rootActionId:'second',code:'duplicate-timestamp',relatedActionIds:['first']});
    expect(overlay.acceptedIds).toEqual(['first']);
    await sameSubset(runtime,overlay,opts);
  });

  it('drops a cooling switch and its star carries, then rechecks the real foreground',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const opts=options([
      heroAction(xiaoyu,12,0,'e'),
      swap(xiaoyu,anise,6000,'switch-in'),
      swap(anise,xiaoyu,6100,'switch-back'),
      heroAction(xiaoyu,1,11200,'off-field'),
      heroAction(anise,1,12000,'still-in-field'),
    ],[xiaoyu,anise]);
    const overlay=partial(await edit(runtime,opts));
    expect(overlay.acceptedIds).toEqual(['e','switch-in','still-in-field']);
    expect(overlay.diagnostics).toEqual([
      expect.objectContaining({rootActionId:'switch-back',code:'switch-cooldown',remainingMs:expect.any(Number)}),
      expect.objectContaining({rootActionId:'off-field',code:'not-foreground',actorId:`actor-${xiaoyu}`}),
    ]);
    expect(overlay.actions.some(row=>row.id.startsWith('switch-back:'))).toBe(false);
    await sameSubset(runtime,overlay,opts);
  });

  it('keeps a real empty solo baseline when every draft is rejected',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const opts=options([heroAction(xiaoyu,13,0,'empty-r'),{...heroAction(xiaoyu,12,100,'off-grid'),startMs:101}],
      [xiaoyu],{initialEnergy:15});
    const overlay=partial(await edit(runtime,opts));
    expect(overlay.acceptedIds).toEqual([]);
    expect(overlay.rejectedIds).toEqual(['empty-r','off-grid']);
    expect(overlay.actions).toEqual([]);
    expect(overlay.resourceCurves.sp.series[0]).toMatchObject({actorId:`actor-${xiaoyu}`,points:[{timeMs:0,value:15}]});
    expect(overlay.resourceCurves.toughness.points[0]).toMatchObject({timeMs:0});
    expect(overlay.totals.enemyHpDamage).toBe(0);
    expect(Object.isFrozen(overlay.resourceCurves.sp.series)).toBe(true);
    expect((await runtime(request({...opts,actions:[]}))).ok).toBe(false);
  });

  it('excludes an unavailable Q and F and preserves manual Q refusal receipts as diagnostics',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const q=getCnPetCommandAction(xiaoyu,sourceSnapshotId).skillId%100;
    const f=getCnJointStrikeAction(xiaoyu,sourceSnapshotId).skillId%100;
    const noPet=options([heroAction(xiaoyu,q,0,'q'),heroAction(xiaoyu,f,500,'f'),heroAction(xiaoyu,12,2000,'e')]);
    const overlay=partial(await edit(runtime,noPet));
    expect(overlay.acceptedIds).toEqual(['e']);
    expect(overlay.diagnostics.map(row=>[row.rootActionId,row.code])).toEqual([['q','pet-unavailable'],['f','pet-unavailable']]);
    const lowSp={...options([heroAction(xiaoyu,12,2000,'e')]),
      petDeployments:[{ownerActorId:`actor-${xiaoyu}`,petId:500537,petLevel:72,initialSp:0}],
      petCommands:[{id:'manual-q',ownerActorId:`actor-${xiaoyu}`,timeMs:0}]};
    const low=partial(await edit(runtime,lowSp));
    expect(low.rejectedIds).toEqual(['manual-q']);
    expect(low.diagnostics[0]).toMatchObject({code:'pet-unavailable',available:0,required:100,sourceEvidence:'pet-energy-not-full'});
    await sameSubset(runtime,low,lowSp);
  });

  it('keeps untyped asset errors, repeated identities and non-full requests out of partial settlement',async()=>{
    const opts=options([heroAction(xiaoyu,12,0,'e')]);
    const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>{
      throw new Error('CN insufficient SP for action e');
    }});
    expect(await edit(runtime,opts)).toMatchObject({ok:false,partial:false,policy:'edit-partial-v1',report:null,editOverlay:null,
      error:'CN insufficient SP for action e'});
    const normalRuntime=createCnPlanningWorkerRuntime();
    expect(await edit(normalRuntime,{...opts,actions:[opts.actions[0],opts.actions[0]]}))
      .toMatchObject({ok:false,partial:false,editOverlay:null});
    const invalid={...opts,actions:[{...opts.actions[0],startMs:1}]};
    expect(await edit(normalRuntime,invalid,{resultMode:'timeline'})).toMatchObject({ok:false});
    const forged={...opts,actions:[{...opts.actions[0],timingSourceIdentity:'not-a-bound-source'}]};
    expect(await edit(normalRuntime,forged)).toMatchObject({ok:false,partial:false,editOverlay:null,
      error:expect.stringContaining('来源不匹配')});
    expect(await runtime(request(opts))).not.toHaveProperty('editOverlay');
  });

  it('sends the edit envelope through the real worker entry with the request revision and key',async()=>{
    const worker={postMessage:vi.fn(value=>structuredClone(value))};
    vi.stubGlobal('self',worker);
    try{
      await import('../../features/workbench/cnHeadlessWorker');
      const opts=options([heroAction(xiaoyu,12,0,'e'),heroAction(xiaoyu,13,0,'conflict')]);
      await worker.onmessage({data:structuredClone(request({...opts,policy:'edit-partial-v1',revision:42},{
        id:9,requestKey:'active-draft',
      }))});
      expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        id:9,requestKey:'active-draft',ok:true,partial:true,policy:'edit-partial-v1',report:null,
        editOverlay:expect.objectContaining({revision:42,acceptedIds:['e'],rejectedIds:['conflict']}),
      }));
    }finally{vi.unstubAllGlobals();}
  });

  it('does not attribute a counterfactual failure to an input the actual run accepted',async()=>{
    const createCore=canonicalCore.createCanonicalHeadlessCombatCore;
    const factory=vi.spyOn(canonicalCore,'createCanonicalHeadlessCombatCore').mockImplementation(config=>{
      const core=createCore(config);
      return {...core,simulateForCnReport(input,execution){
        if(execution.skipFingerprints)throw cnActionRejection('counterfactual SP failure','e','insufficient-sp');
        return core.simulateForCnReport(input,execution);
      }};
    });
    try{
      const opts=options([heroAction(xiaoyu,12,0,'e')],[xiaoyu],{ordinaryCritical:2});
      const result=await edit(createCnPlanningWorkerRuntime(),opts);
      expect(result).toMatchObject({ok:false,partial:false,editOverlay:null,report:null,error:'counterfactual SP failure'});
      expect(result.performance.settlementAttempts).toBe(1);
    }finally{factory.mockRestore();}
  });
});
