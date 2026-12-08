import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compileCnNativeActorPropertyInjection} from '../../simulation/mechanics/cnActorPropertyEffects';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createEffectRuntimeTimeline} from '../../simulation/runtime/effectRuntimeTimeline';
import {createThreeValueRuntimeStateSnapshots} from '../../simulation/runtime/threeValueRuntimeStateSnapshots';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8'));
const element=id=>source.objects.find(row=>row.source.assetPath===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`&&row.source.localId==='0');
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:20000,fps:60},
  actors:[{id:'sif',characterId:107001}],enemy:{id:'boss'},actions:[{id:'cast',type:'skill',actorId:'sif',skillId:10700101,startMs:0,endMs:20000}]};
const binding={objects:source.objects,formulas:source.formulas,commonMarkAcquisition:true,randomSource:{policy:'seeded-reference',seed:17},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['sif'],initialWindCount:0,
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}}};
const application=(id,timeMs,layerCount=1,grade=0)=>({id:`${id}:${timeMs}`,actorId:'sif',actionId:'cast',element:element(id),timeMs,
  sourceSequencePath:[timeMs/20,1,0],randomSample:5000,layerCount,selfHeroGrade:grade,sourceHeroGrade:grade,
  propertyChildSamples:{'injectElementDataList:1':0}});
const count=(state,id,timeMs)=>state.resolveProperty({actorId:'sif',timeMs,sourceSequencePath:[Math.floor(timeMs/20),9],
  parameters:[0,0,0,0,0,0,0,0,0,id],item:{elementType:1,targetType:1,typeInt:-1,customInt:-9,prefix:1,isFilter:0}});

it('uses the actual >9 admission and leaves the short input without a fabricated carry buff',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(107001006,0,9),application(107001133,100)]}});
  expect(state.unhandled).toEqual([]);expect(count(state,107001006,200)).toBe(9);
  expect(state.buffJournal.find(row=>row.id==='107001133:100')).toMatchObject({admitted:false});
  expect(state.commonMarkGains).toEqual([]);
});
it.each([0,2])('removes all ten real counter layers and holds the owned immunity only for the grade %i parent lifetime',grade=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(107001006,0,10,grade),
    application(107001133,100,1,grade),application(107001006,200,1,grade),application(107001006,15200,1,grade)]}});
  expect(state.unhandled).toEqual([]);expect(count(state,107001006,100)).toBe(0);expect(count(state,107001006,200)).toBe(0);
  expect(count(state,107001006,15200)).toBe(1);
  const filter=state.journal.find(row=>row.kind==='native-timed-specific-filter');
  expect(filter).toMatchObject({elementId:107001132,allLayers:true,removedLayers:10,remaining:-2,parentElementId:107001133});
  expect(state.journal.some(row=>row.kind==='native-timed-element-filtered'&&row.timeMs===200)).toBe(true);
  expect(state.journal.filter(row=>row.kind==='native-buff-presentation-source')).toHaveLength(2);
  const properties=state.journal.filter(row=>row.kind==='native-property-layer-injection');
  expect(properties.some(row=>row.attributeId===21&&row.applied)).toBe(true);
  expect(properties.filter(row=>row.attributeId===229)).toHaveLength(grade===2?1:0);
  expect(new Set(properties.map(row=>row.id)).size).toBe(properties.length);
  expect(state.commonMarkGains.filter(row=>row.element==='wind')).toHaveLength(grade===2?2:1);
});
it('clears the parent and its owned filter at the actual hero-left event and retains its independent wind child',()=>{
  const state=compileCnNativeLayerState({scenario,binding:{...binding,playerSwitchExits:{journal:[
    {operation:'hero-left',requestId:'switch',actorId:'sif',timeMs:400}]}},bound:{nativeBuffApplications:[
      application(107001006,0,10),application(107001133,100),application(107001006,300),application(107001006,500)]}});
  expect(state.unhandled).toEqual([]);expect(count(state,107001133,300)).toBe(1);expect(count(state,107001133,400)).toBe(0);
  expect(count(state,107001006,300)).toBe(0);expect(count(state,107001006,500)).toBe(1);
  expect(state.journal.find(row=>row.kind==='native-executor-exit-buff-clear')).toMatchObject({elementId:107001133,timeMs:400});
  expect(state.commonMarkGains.filter(row=>row.element==='wind')).toHaveLength(1);
  expect(state.journal.some(row=>row.kind==='native-owned-property-remove'&&row.timeMs===400)).toBe(true);
});
it('applies the authored percentage to the existing damage-up base and keeps dynamic extra outside that multiplier',()=>{
  const s={...scenario,enemy:{id:'boss',stats:{maxHp:10000}}};
  const generated=compileCnNativeActorPropertyInjection({scenario:s,element:element(107001262),layerCount:1,index:0,
    event:{...application(107001262,0),targetRandomSamples:{0:5000}},clock:binding.nativeLayerState.updateClock,
    evaluate:(id,parameters)=>evaluateCnNativeFormula({program:source.formulas.find(row=>row.id===id),parameters})});
  expect(generated.command.modifiers).toMatchObject([{attributeId:21,bucket:'dynamicPercent'}]);
  const adapter=createCnCombatTimelineAdapter({scenario:s,contract:{rulesetId:s.rulesetId,build:s.build,shieldPolicy:'none',packets:[{
    hitKey:'percentage-hit',timeMs:100,actorId:'sif',actionId:'cast',targetId:'boss',
    sourceIdentity:{asset:'declared-reference-hit',localId:'0'},damage:{mode:'normal',baseDamage:1000,attackerLevel:50,targetDefense:0,
      critical:false,damageUp:0.2,propertyTags:[...element(107001262).data.fields.defaultPropertyTags]}}]}});
  const extra={...generated.command,id:'declared-extra',effectId:'declared-extra',modifiers:[{kind:'battle-property',attributeId:21,
    bucket:'dynamicExtra',valueRaw:1000,propertyTags:[],scaleWithStacks:false}]};
  adapter.commands.push(generated.command,extra);
  Object.assign(adapter.effectTimeline,createEffectRuntimeTimeline({scenario:s,generatedCommands:adapter.commands}));
  const result=createThreeValueRuntimeStateSnapshots({scenario:s,threeValueMechanicsAdapterRegistry:adapter.registry,appliedDeltas:[{
    id:'hit-delta',hitKey:'percentage-hit',actionId:'cast',actorId:'sif',timeMs:100,trackKey:'enemyHpDamage',delta:0,applied:true,
    mechanismContext:{action:{actionId:'cast',actorId:'sif',targetId:'boss'},hit:{hitKey:'percentage-hit',timeMs:100},
      ownership:{energyOwnerActorId:'sif',targetEnemyId:'boss'}}}]});
  expect(result.runtimeDeltas[0].delta).toBe(1336);
});
