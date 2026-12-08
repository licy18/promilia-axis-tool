import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it('uses the actual summoned fireworks Buff and its finite owned property, including frequency=-1, until the parent expires',()=>{
  const objects=[...new Map([...source.objects,...source.summonSource.objects].map(object=>[object.key,object])).values()];
  const element=objects.find(object=>object.data.fields.elementConfigId===480124006);
  const snapshot=source.sourceSnapshotId,scenario={sourceSnapshot:{id:snapshot},actors:[{id:'a',characterId:101003}],
    enemy:{id:'boss'},actions:[{id:'H',actorId:'a',type:'skill',skillId:10100310,startMs:0,endMs:30000,durationMs:30000}],time:{durationMs:30000}};
  const result=compileCnNativeLayerState({scenario,binding:{objects,formulas:source.formulas.map(formula=>formula.nativeProgram??formula),
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
      initialFireCount:0,initialWindCount:0,updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:snapshot}}},
    bound:{nativeBuffApplications:[{id:'from-item',actorId:'a',actionId:'H',timeMs:100,sourceSequencePath:[5,5,0],
      element,randomSample:5000,propertyChildSamples:{'injectElementDataList:0':5000}}]}});
  expect(result.unhandled).toEqual([]);
  const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
  const property=resolveActiveEffectsAt(timeline,200,{targetKind:'actor',targetId:'a',calculatorOnly:true})
    .flatMap(effect=>effect.modifiers).find(modifier=>modifier.attributeId===52);
  expect(property).toMatchObject({bucket:'dynamicExtra',valueRaw:1000});
  expect(resolveActiveEffectsAt(timeline,29000,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toEqual([]);
  expect(result.journal.filter(entry=>entry.kind==='native-owned-property-remove')).toHaveLength(1);
});
