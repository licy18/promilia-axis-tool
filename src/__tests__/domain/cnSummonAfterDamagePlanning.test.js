import {it,expect} from 'vitest';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,
  data.bulletGraph,data.sourceTables,data.roster,data.summonSource]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const runtime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
const options=inputs=>({planning,teamSlots:[{characterId:101003}],
  actions:inputs.map(([skillId,startMs],index)=>createCnPlanningActionDraft({catalog,id:`input:${index}`,characterId:101003,skillId,startMs})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0}});
async function run(inputs){
  const result=await runtime()({id:'test',kind:'cn-planning',resultMode:'full',bossScope:true,options:options(inputs)});
  expect(result.error).toBeUndefined();expect(result.ok).toBe(true);return result.report;
}
const hp=(report,id)=>report.deltas.filter(delta=>delta.actionId===id&&delta.trackKey==='enemyHpDamage').map(delta=>delta.delta);

it('runs only base explosions without a mark, and fires the actual two-effect AfterDamage listener once with the mark',async()=>{
  const plain=await run([[10100310,0]]),marked=await run([[10100312,0],[10100310,2000]]);
  expect(hp(plain,'input:0')).toHaveLength(4);expect(plain.effects.summonTriggers).toEqual([]);
  expect(plain.rejectedDamageHits).toHaveLength(5);
  expect(hp(marked,'input:1')).toHaveLength(9);expect(marked.pendingDamageActions).toEqual([]);
  expect(marked.effects.summonTriggers.map(event=>[event.triggerElementId,event.elementId,event.targetType,event.timeMs]))
    .toEqual([[101003154,101003205,23,2560],[101003154,480124006,3,2560]]);
  expect(new Set(marked.effects.summonTriggers.map(event=>event.causedByHitKey)).size).toBe(1);
  expect(marked.wholeCharacterAccepted).toBe(false);expect(parseCnHeadlessReport(marked)).not.toBeNull();
},30000);

it('refreshes across repeated summons, keeps old item snapshots unchanged and removes the owner gain only at the new expiry',async()=>{
  const inputs=[[10100312,0],[10100310,2000],[10100310,8000]],
    active=await run([...inputs,[10100301,30000]]),expired=await run([...inputs,[10100301,34000]]),base=await run([[10100301,0]]);
  expect(active.effects.summonTriggers).toHaveLength(4);
  expect(new Set(active.effects.summonTriggers.map(event=>event.instanceId)).size).toBe(2);
  expect(hp(active,'input:1')).toEqual(hp(expired,'input:1'));
  expect(hp(active,'input:2')).toEqual(hp(expired,'input:2'));
  // CreateSummonItem resolves the creating heavy's effective owned level (4),
  // then assigns it to the item slot; its configuration row level (1) is not
  // the item level. The first captured +1% ATK survives later owner changes.
  expect(active.summonedItems.map(item=>item.skillLevel)).toEqual([4,4]);
  expect(hp(active,'input:1').slice(1)).toEqual(Array(8).fill(70));
  expect(hp(active,'input:2').slice(1)).toEqual(Array(8).fill(77));
  expect(hp(active,'input:3')[0]).toBeGreaterThan(hp(base,'input:0')[0]);
  expect(hp(expired,'input:3')[0]).toBeGreaterThan(hp(base,'input:0')[0]);
  expect(expired.effects.layers.some(event=>event.kind==='native-element-expiry'&&
    event.sourceKey==='cn-native-counter:Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_480124006.asset|0'&&event.timeMs>30000&&event.timeMs<34000)).toBe(true);
  const snapshots=active.effects.independentAttributeSnapshots.filter(snapshot=>snapshot.kind==='summoned-item-cast');
  expect(snapshots).toHaveLength(2);expect(snapshots[0].modifiers.some(modifier=>modifier.attributeId===52)).toBe(false);
  expect(snapshots[0].modifiers).toContainEqual(expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:100}));
  expect(snapshots[1].modifiers).toContainEqual(expect.objectContaining({attributeId:52,valueRaw:1000}));
  expect(active.effects.layers.some(event=>event.reason==='superseded-element-expiry')).toBe(true);
},30000);

it('keeps item output after an allowed normal cancel and reports complete follow-through',async()=>{
  const execute=runtime(),value=options([[10100312,0],[10100310,2000],[10100301,3060]]);
  const preview=await execute({id:'preview',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:value});
  expect(preview.error).toBeUndefined();expect(preview.ok).toBe(true);
  const result=await execute({id:'full',kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
  expect(result.error).toBeUndefined();expect(result.ok).toBe(true);
  expect(hp(result.report,'input:1')).toHaveLength(9);
  expect(result.report.actions.map(action=>action.skillId)).toEqual([10100312,10100310,10100341]);
  expect(result.report.summonedItems.map(item=>item.unitId)).toEqual([480124,480125]);
  expect(result.report.effects.summonTriggers).toHaveLength(5);
  const self=result.report.effects.summonTriggers.find(event=>event.targetType===0);
  expect(self.targetActorId).toBeNull();expect(self.targetInstanceId).toBe(result.report.summonedItems[1].instanceId);
  expect(result.report.effects.commonMarks.filter(event=>event.element==='fire').map(event=>[event.timeMs,event.before,event.after]))
    .toEqual([[1060,0,1],[1180,1,2],[3660,2,3]]);
  const later=result.report.deltas.find(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':frame:11:instruction:2:'));
  const first=result.report.deltas.find(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':frame:3:instruction:1:'));
  expect(later.delta).toBeGreaterThan(first.delta);
  expect(result.report.effects.layers.some(event=>event.kind==='native-owned-property-remove'&&
    event.targetEntityId===self.targetInstanceId&&event.timeMs===result.report.summonedItems[1].destroyedAtMs)).toBe(true);
  expect(result.report.actionCompletions.find(action=>action.actionId==='input:1'))
    .toMatchObject({status:'complete-follow-through',tailContinues:true,missingHitKeys:[]});
},30000);

it('runs the actual A5 bullet own SP condition without granting a grade-four bonus to the zero-grade chain',async()=>{
  const execute=runtime(),input={...options([]),normalChain:{ids:['a1','a2','a3','a4','a5'],characterId:101003,startMs:0}};
  const planned=await execute({id:'chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  expect(planned.ok,planned.error).toBe(true);
  const result=await execute({id:'full-chain',kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{...input,normalChain:undefined,actions:planned.report.normalChainPlan.actions}});
  expect(result.ok,result.error).toBe(true);
  const ownSp=result.report.deltas.filter(delta=>delta.trackKey==='selfEnergyChange'&&delta.hitKey.includes(':native-sp:'));
  expect(ownSp).toHaveLength(1);expect(ownSp[0].delta).toBe(0);
  expect(result.report.effects.ownSpRecovery).toMatchObject([{timeMs:3220,elementId:101003208,admitted:false,amount:0,delta:0}]);
  expect(result.report.unhandled.actionEffects.some(event=>event.sourceKey?.includes('ast_101003208.asset'))).toBe(false);
},30000);

it('does not refresh the hero fire Buff when the second-stage effect is applied to the item itself',async()=>{
  const inputs=[[10100312,0],[10100310,2000],[10100301,3060]],
    active=await run([...inputs,[10100301,25000]]),expired=await run([...inputs,[10100301,27000]]);
  expect(hp(active,'input:3')[0]).toBeGreaterThan(hp(expired,'input:3')[0]);
  expect(active.effects.commonMarks.filter(event=>event.element==='fire')).toHaveLength(3);
  expect(expired.effects.commonMarks.filter(event=>event.element==='fire')).toHaveLength(3);
  expect(active.effects.sourceBuffs.filter(event=>event.operation==='apply'&&event.targetId==='actor-101003'&&
    event.sourceIdentity.asset==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_480124006.asset').map(event=>event.timeMs)).toEqual([2560]);
},30000);

it('preserves semantic JSON replay and the existing invalid heavy input-window rejection',async()=>{
  const original=options([[10100312,0],[10100310,2000],[10100310,8000]]),restored=JSON.parse(JSON.stringify(original));
  const execute=options=>runtime()({id:'replay',kind:'cn-planning',resultMode:'full',bossScope:true,options});
  const a=await execute(original),b=await execute(restored);
  expect(a.ok).toBe(true);expect(b.ok).toBe(true);expect(a.report.totals).toEqual(b.report.totals);
  expect(a.report.effects.summonTriggers).toEqual(b.report.effects.summonTriggers);
  const invalid=await execute(options([[10100312,0],[10100310,2000],[10100310,6000]]));
  expect(invalid.ok).toBe(false);expect(invalid.error).toContain('未经过来源许可窗口');
},30000);
