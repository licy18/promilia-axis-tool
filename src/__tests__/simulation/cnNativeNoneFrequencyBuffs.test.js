import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-native-none-frequency-buffs-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const setup=(entry,element=entry.element)=>{
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:3000},actors:[{id:'a',characterId:entry.characterId}],
    actions:[{id:'E',actorId:'a',startMs:0,type:'skill'}],enemy:{id:'e'}};
  const state=compileCnNativeLayerState({scenario,binding:{objects:entry.queryCandidates,formulas:entry.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}},
    bound:{nativeBuffApplications:[{id:'source-buff',actorId:'a',actionId:'E',timeMs:100,sourceSequencePath:[0,0],
      element,selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000}]}});
  const parameters=Array(26).fill(0);parameters[12]=element.data.fields.elementConfigId;
  return {state,query:timeMs=>state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    parameters,actorId:'a',timeMs,sourceSequencePath:[9]})};
};
it.each(source.entries)('counts the actual $characterId skill-hit Buff without treating frequency as an interval',entry=>{
  const {state,query}=setup(entry);
  expect(query(99)).toBe(0);expect(query(101)).toBe(1);expect(query(699)).toBe(1);expect(query(701)).toBe(0);
  expect(state.buffCommands).toHaveLength(1); // The alternative definition is not another acquired instance.
  expect(state.unhandled).toEqual([]);
  expect(state.buffJournal[0]).toMatchObject({frequency:1,frequencyType:0,countEventPolicy:'native-combat-events-only-reference'});
});
it('keeps a real count-limited callback dependency unsupported until its event stream is connected',()=>{
  const entry=source.entries[0],element=structuredClone(entry.element);element.data.fields.frequencyType.rawValue=1;
  const {state,query}=setup(entry,element);
  expect(state.unhandled).toHaveLength(1);
  expect(()=>query(101)).toThrow('unimplemented Buff effects');
});
