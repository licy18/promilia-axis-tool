import {it,expect} from 'vitest';
import {bindCnMainSkillLifetime} from '../../simulation/mechanics/cnMainSkillLifecycle';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';

it('uses the native initial main group zero, keeping independent/alternative group counts separate',()=>{
  const input={scenario:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:'source'}},
    contract:{mainSkillLifecycle:{policy:'source-configured-main-frame-count-reference',frameGroupPolicy:'source-initial-main-group-zero-reference',sourceSnapshotId:'source'},
      nativeSkillBindings:{catalog:{controls:[{skillId:9,players:[{frameCountDict:[{key:0,frameCount:20},{key:1,frameCount:40}]}]}]}}},
    program:{controlId:9,formIndex:0}};
  expect(bindCnMainSkillLifetime(input)).toMatchObject({configuredFrameCount:20,stopAfterFrame:19});
  input.contract.mainSkillLifecycle.frameGroupPolicy='equal-declared-groups-reference';
  expect(()=>bindCnMainSkillLifetime(input)).toThrow('unbound group');
});

it('recognizes the complete current stop-only input bridge and leaves incomplete or payload-bearing sources unqualified',()=>{
  const original={scenario:{rulesetId:pepe.bundle.rulesetId,build:pepe.bundle.build,sourceSnapshot:{id:pepe.sourceSnapshotId}},
    contract:{mainSkillLifecycle:{policy:'source-configured-main-frame-count-reference',frameGroupPolicy:'source-initial-main-group-zero-reference',sourceSnapshotId:pepe.sourceSnapshotId},
      nativeSkillBindings:{catalog:{controls:[pepe.bundle.controls.find(control=>control.skillId===10100846)]}}},
    program:pepe.programs.programs.find(program=>program.controlId===10100846&&program.formIndex===0)};
  expect(bindCnMainSkillLifetime(original).sourceControlOnly).toBe(true);
  for(const change of [
    value=>value.contract.nativeSkillBindings.catalog.controls[0].missingReferences.push({missing:true}),
    value=>value.contract.nativeSkillBindings.catalog.controls[0].damageLeaves.push({damage:true}),
    value=>value.program.instructions.push({behaviorType:'ConfigInjectToOwnElementBehaviorData'}),
    value=>{value.program.instructions[0].fields.interruptBehavior.rawValue=2;},
    value=>value.program.instructions[0].unresolvedFields.push({field:'unknown'}),
    value=>{value.program.instructions[0].fields=undefined;},
    value=>{value.program.instructions[0].startFrame=1;},
  ]){const input=structuredClone(original);change(input);expect(bindCnMainSkillLifetime(input).sourceControlOnly).toBeUndefined();}
});
