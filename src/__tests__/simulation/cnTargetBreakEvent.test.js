import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';

const sourceRefs=source.programs.programs.find(row=>row.controlId===11100112&&row.formIndex===0)
  .instructions.find(row=>row.ordinal===6).targetElements;
const damage=sourceRefs.find(row=>row.elementId===111001061),listener=sourceRefs.find(row=>row.elementId===111001510);
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},
  actors:[{id:'a',characterId:111001}],enemy:{id:'boss'},actions:[{id:'E',actorId:'a',skillId:11100112}],time:{durationMs:20000,fps:60}};
function compile(listenerFirst){
  const damageIndex=listenerFirst?1:0;
  return compileCnTargetInjectionPackets({scenario,skillBindings:{catalog:source.bundle,ownedByActor:{a:{complete:true,levels:{11100112:1}}}},
    binding:{objects:source.objects,formulas:source.formulas.map(row=>row.nativeProgram??row),propertyTagSource:'element-types',damagePropertySource:'native-element-type',
      contextsByActor:{a:{damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,criticalPolicy:'non-critical-reference'},
        weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}},
      elementState:{policy:'declared-empty-target-element-reference',sourceSnapshotId:source.sourceSnapshotId,targetId:'boss',abnormalResistance:0,
        randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}},
      events:[{id:'authored-injection',actorId:'a',actionId:'E',skillId:11100112,timeMs:100,battleTimeSeconds:.1,sourceSequencePath:[5,2],targetAdmitted:true,
        targetElements:listenerFirst?[listener,damage]:[damage,listener]}],
      sourceEvents:[{id:'actual-break-event',eventType:27,actorId:'a',targetId:'boss',timeMs:100,
        sourceSequencePath:[5,2,damageIndex,1],causedByHitKey:'breaking-hit',attackerEntityId:'a'}]},resolveActorProperty:()=>0});
}
it('does not trigger a marker attached after the breaking damage element in the same injection',()=>{
  const result=compile(false);expect(result.unhandled).toEqual([]);expect(result.packets).toHaveLength(1);
  expect(result.journal.some(row=>row.kind==='target-event-listener'&&row.elementId===111001510)).toBe(true);
  expect(result.journal.some(row=>row.kind==='target-property-apply'&&row.elementId===111001512)).toBe(false);
});
it('fires an already attached marker once and leaves its independent ten-second property alive',()=>{
  const result=compile(true);expect(result.unhandled).toEqual([]);
  expect(result.journal.filter(row=>row.kind==='target-source-event-trigger'&&row.passed)).toHaveLength(1);
  const property=result.journal.find(row=>row.kind==='target-property-apply'&&row.elementId===111001512);
  expect(property).toMatchObject({timeMs:100,attributeId:22,valueRaw:-1500});
  const removal=result.journal.find(row=>row.kind==='target-element-remove'&&row.elementId===111001512);
  expect(removal).toMatchObject({timeMs:10100,reason:'source-lifetime'});
});
