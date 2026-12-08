import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {resolveCnSourceConsumePack,compileCnMarkEvents} from '../../simulation/mechanics/cnMarkEventCompiler';
import {createCnKeyFrameSingleTargetInjection} from '../../simulation/mechanics/cnKeyFrameInjection';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const element=source.objects.find(object=>object.data.fields.elementConfigId===111001504);
const run=(inventory,canConsume=true,admitted=true)=>resolveCnSourceConsumePack({element,inventory,canConsume,admitted});
it('selects the first eligible shared element in source order and emits the real selected branch',()=>{
 expect(run({750:0,250:0})).toMatchObject({selectedElementId:null,selectedCount:0,consumedCount:0});
 expect(run({750:0,250:0}).injections.map(ref=>ref.assetPath)).toEqual([expect.stringContaining('ast_111001505.asset')]);
 expect(run({750:2,250:3})).toMatchObject({selectedElementId:750,selectedCount:1,consumedCount:1});
 expect(run({750:0,250:3})).toMatchObject({selectedElementId:250,selectedCount:1,consumedCount:1});
 expect(run({750:1,250:1}).injections.map(ref=>ref.assetPath)).toEqual([
  expect.stringContaining('ast_111001506.asset'),expect.stringContaining('ast_799.asset'),expect.stringContaining('ast_111001569.asset')]);
});
it('preserves injection when runtime removal is disabled and refuses missing runtime data',()=>{
 expect(element.data.fields.canConsume).toBe(false);
 expect(run({750:1,250:0},false)).toMatchObject({selectedElementId:750,selectedCount:1,consumedCount:0});
 expect(run({750:1,250:0},false).injections).toEqual(run({750:1,250:0},true).injections);
 expect(run({750:1,250:0},true,false).injections).toEqual([]);
 expect(()=>run({750:0})).toThrow('库存');
 expect(()=>run({750:1})).toThrow('库存');
 expect(()=>resolveCnSourceConsumePack({element,inventory:{750:1,250:0},admitted:true})).toThrow('运行消费标志');
});
// Native injection stage with real decoded instructions. This deliberately
// does not stand in for a complete world-program / settlement acceptance.
function replay({wind=1,thunder=0,canConsume=true,times=[500,1000],nativeBuffs=[],listenerAt=null,ignoreDamageEvent=false}={}){
 const objects=ignoreDamageEvent?source.objects.map(object=>object.source.assetPath.endsWith('ast_796.asset')?
  {...object,data:{...object.data,fields:{...object.data.fields,ignoreDamageEvent:true}}}:object):source.objects;
 const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:2000,fps:60},
  actors:[{id:'a',characterId:111001}],enemy:{id:'boss'},actions:[{id:'chase3',actorId:'a',skillId:11100105,type:'skill',startMs:0,endMs:2000}]};
 const program=source.programs.programs.find(program=>program.controlId===11100105&&program.formIndex===5);
 const instruction=program.instructions.find(instruction=>instruction.ordinal===183);
 const receipts=times.flatMap((timeMs,index)=>{
  const update=createCnKeyFrameSingleTargetInjection({instruction,actorId:'a',actionId:'chase3',controlId:11100105,formIndex:5,lastInjectTimeSeconds:-1});
  return update({id:`hit${index}`,frameIndex:25,timeMs,fixedDeltaSeconds:1/60,reachedOwnPhase:true,targetEligible:true,
   sourceSequencePath:[timeMs/20,2,0]}).ownReceipts.map(receipt=>({...receipt,consumePackCanConsume:canConsume}));
 });
 const binding={catalog:source.programs,objects,formulas:source.formulas.map(formula=>formula.nativeProgram??formula),
  gradeByActor:{a:1},skillAvailabilityByActor:{a:{}},receipts,commonMarkAcquisition:true,
  randomSource:{policy:'seeded-reference',seed:12345},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
   initialWindCount:0,sourceConsumePacks:{policy:'source-wind-thunder-pack-reference',initialThunderCount:0,
    damageEventPolicy:'source-common-pack-no-extra-immunity-reference'},
   updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
 const bound=bindCnActionLayerInjections({scenario,binding});
 const gains=[[750,'wind',wind],[250,'thunder',thunder]].filter(([, ,amount])=>amount>0).map(([id,element,amount],index)=>({
  id:`gain${id}`,actorId:'a',actionId:'chase3',element,amount,timeMs:100,sourceSequencePath:[5,2,index],
  sourceIdentity:source.objects.find(object=>object.source.assetPath===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`).source}));
 const state=compileCnNativeLayerState({scenario,binding,bound:{...bound,commonMarkGains:gains,
  nativeTriggerApplications:[...bound.nativeTriggerApplications,...(listenerAt===null?[]:[{id:'listener336',sourceKey:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_111001336.asset|0',
   element:source.objects.find(object=>object.data.fields.elementConfigId===111001336),actorId:'a',actionId:'chase3',timeMs:listenerAt,
   sourceSequencePath:[listenerAt/20,1],randomSample:5000}])],
  nativeBuffApplications:[...bound.nativeBuffApplications,...nativeBuffs.map(([elementId,timeMs],index)=>({
   id:`buff${index}`,element:source.objects.find(object=>object.data.fields.elementConfigId===elementId),actorId:'a',actionId:'chase3',
   timeMs,sourceSequencePath:[timeMs/20,1,index],randomSample:5000,propertyChildSamples:{'notDelElementDataList:0':5000}}))]}});
 const count=(id,timeMs=1200)=>{const parameters=Array(26).fill(0);parameters[12]=id;return state.resolveProperty({
  item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId:'a',timeMs,sourceSequencePath:[Math.floor(timeMs/20),2,0]});};
 return {state,scenario,bound,count};
}
it('commits source-selected inventory before the next actual pack and emits ordered real payloads',()=>{
 const {state,count,bound}=replay({wind:1,thunder:1});
 expect(bound.nativeConsumePackApplications).toHaveLength(2);
 expect(bound.unhandled.some(row=>row.sourceKey?.includes('ast_111001504.asset'))).toBe(false);
 expect(state.journal.filter(row=>row.kind==='native-consume-pack').map(row=>[row.selectedElementId,row.selectedCount,row.consumedCount])).toEqual([[750,1,1],[250,1,1]]);
 expect(count(750)).toBe(0);expect(count(250)).toBe(0);
 expect(state.markExecutions.map(row=>row.element)).toEqual(['wind','thunder']);
 expect(state.consumePackEvents.flatMap(event=>event.targetElements.map(ref=>ref.elementId))).toEqual([111001506,111001569,111001506,111001570]);
});
it('uses the empty branch on the second pack and does not spend inventory when runtime permission is off',()=>{
 const normal=replay(),disabled=replay({canConsume:false});
 expect(normal.state.journal.filter(row=>row.kind==='native-consume-pack').map(row=>row.selectedElementId)).toEqual([750,null]);
 expect(normal.state.consumePackEvents.at(-1).targetElements[0].elementId).toBe(111001505);
 expect(disabled.state.journal.filter(row=>row.kind==='native-consume-pack').map(row=>row.consumedCount)).toEqual([0,0]);
 expect(disabled.state.markExecutions).toHaveLength(2);expect(disabled.count(750)).toBe(1);
});
it('lowers admitted source mark executions through the original damage and extra-effect compiler',()=>{
 const {state,scenario}=replay({wind:1,thunder:1});
 const input={scenario,consumptions:state.markExecutions.map(event=>({...event,
  damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:40,masteryCriticalChance:0,criticalRandom:1}})),
  propertyTagSource:'element-types',elementSources:source.objects};
 // These are actual transient target containers, not bare damage coefficients.
 // Keep the required clock boundary explicit instead of bypassing admission.
 expect(()=>compileCnMarkEvents(input)).toThrow('印记消费容器需要当前独立实例与原生更新时钟');
 const result=compileCnMarkEvents({...input,elementClock:{policy:'source-unscaled-grid-reference',stepMs:20,
  sourceSnapshotId:source.sourceSnapshotId}});
 expect(result.packets.filter(packet=>packet.damage).map(packet=>packet.sourceIdentity.asset)).toEqual([
  expect.stringContaining('ast_796.asset'),expect.stringContaining('ast_296.asset')]);
 expect(result.packets.filter(packet=>packet.damage).every(packet=>packet.damage.propertyTags.includes(43))).toBe(true);
 expect(result.packets.filter(packet=>packet.damage).every(packet=>packet.sourceDamageEventsEnabled===true)).toBe(true);
 expect(result.packets.find(packet=>packet.energy)?.energy.amount).toBe(0.3);
 expect(result.commands.find(command=>command.modifiers.some(modifier=>modifier.attributeId===29))).toBeTruthy();
});
it('reads the real cooldown marker before a later wind-child acquisition and pack selection',()=>{
 const {state}=replay({wind:0,times:[500,1500],nativeBuffs:[[111001576,100],[111001514,140],[111001576,1000],[111001514,800]]});
 expect(state.commonMarkGains.filter(event=>event.element==='wind')).toHaveLength(1);
 expect(state.journal.filter(row=>row.kind==='native-consume-pack').map(row=>[row.selectedElementId,row.consumedCount])).toEqual([[750,1],[null,0]]);
 expect(state.buffJournal.filter(row=>row.id==='buff2')).toMatchObject([{admitted:false}]);
 expect(state.buffJournal.find(row=>row.id==='buff3')).toMatchObject({admitted:false,reason:'source-existing-block-marker'});
 expect(state.buffCommands.filter(command=>command.sourceIdentity.targetAsset.includes('ast_111001514.asset')&&command.operation==='apply')).toHaveLength(1);
});
it('emits the real common-damage event before later queries and expires the injected success marker',()=>{
 const {state,count}=replay({listenerAt:0,times:[500]});
 expect(count(111001336,100)).toBe(1);expect(count(111001337,400)).toBe(0);expect(count(111001337,600)).toBe(1);
 const marker=state.buffJournal.find(row=>row.id.includes(':after:'));
 expect(marker?.lifetime?.sourceDurationMs).toBe(800);
 expect(count(111001337,marker.lifetime.expiresAtMs+20)).toBe(0);
 expect(state.journal.filter(row=>row.kind==='native-after-damage-marker')).toHaveLength(1);
 expect(state.sourceDamageEvents[0]).toMatchObject({elementId:796,tags:expect.arrayContaining([43])});
});
it('requires an executed event-enabled leaf and a live listener for success',()=>{
 expect(replay({wind:0,listenerAt:0}).state.journal.some(row=>row.kind==='native-after-damage-marker')).toBe(false);
 expect(replay({listenerAt:0,times:[1500]}).state.journal.some(row=>row.kind==='native-after-damage-marker')).toBe(false);
 expect(replay({listenerAt:0,ignoreDamageEvent:true}).state.journal.some(row=>row.kind==='native-after-damage-marker')).toBe(false);
});
it('carries the real KeyFrame own-injection permission instead of reading the config default',()=>{
 const program=source.programs.programs.find(program=>program.controlId===11100105&&program.formIndex===5);
 const instruction=program.instructions.find(instruction=>instruction.ordinal===183);
 const create=()=>createCnKeyFrameSingleTargetInjection({instruction,actorId:'a',actionId:'chase3',controlId:11100105,formIndex:5,lastInjectTimeSeconds:-1});
 const sample={id:'hit',frameIndex:25,timeMs:500,fixedDeltaSeconds:1/60,reachedOwnPhase:true,targetEligible:true,sourceSequencePath:[25,2]};
 const result=create()(sample);expect(result.ownReceipts).toHaveLength(1);
 expect(result.ownReceipts[0].consumePackCanConsume).toBe(true);
 expect(element.data.fields.canConsume).toBe(false);
 expect(create()({...sample,targetEligible:false}).ownReceipts).toEqual([]);
});
