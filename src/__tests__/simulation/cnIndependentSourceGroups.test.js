import {it,expect} from 'vitest';
import {prepareCnIndependentRun,resolveCnIndependentOwnExecution} from '../../simulation/compiler/cnIndependentProgramSource';

function setup(){
  const program={controlId:1,instructions:[{ordinal:1,startFrame:12,endFrame:13,opcode:'inject-own'},
    {ordinal:2,startFrame:13,endFrame:14,opcode:'spawn-bullets'},{ordinal:3,startFrame:14,endFrame:20,opcode:'native-behavior'}]};
  return {request:{id:'birth',actorId:'actor',formIndex:0,startFrame:10,timeMs:200,independentInstructionOrdinals:[1,2,3],sourceSequencePath:[0]},
    original:{program,selectedOrdinals:[1,2,3],clock:{fixedDeltaSeconds:1/60}},scenario:{time:{durationMs:1000,fps:60}},
    policy:{stepMs:20},contract:{targetInjections:{contextsByActor:{actor:{damage:{attack:1000}}}},
      nativeSkillBindings:{catalog:{controls:[{skillId:1,players:[{frameCountDict:[{key:0,frameCount:30}]}]}]}}}};
}
it('keeps own injections, emitters and unhandled presentation instructions in the authored independent group',()=>{
  const input=setup(),run=prepareCnIndependentRun(input);
  expect(run.child.selectedOrdinals).toEqual([1,2,3]);expect(run.child.program).toEqual(input.original.program);
  expect(run.lastEndFrame).toBe(20);expect(run.child.clock.initialFrame.frameIndex).toBe(10);
  const empty=setup();empty.request.independentInstructionOrdinals=[];
  expect(prepareCnIndependentRun(empty).lastEndFrame).toBe(10);
  const longer=setup();longer.original.program.instructions[2].endFrame=40;
  expect(prepareCnIndependentRun(longer)).toMatchObject({configuredFrameCount:30,lastEndFrame:40,nativeFrameCount:41});
});
it('still rejects instructions that started before birth and identities outside the selected group',()=>{
  const early=setup();early.original.program.instructions[0].startFrame=9;
  expect(()=>prepareCnIndependentRun(early)).toThrow('after birth');
  const missing=setup();missing.request.independentInstructionOrdinals.push(99);
  expect(()=>prepareCnIndependentRun(missing)).toThrow('selected instructions');
});

it('preserves independent Self and the native attacker/source/creator split for a direct Hero owner',()=>{
  const x=setup();x.original.actorId='actor';x.scenario.actors=[{id:'actor'}];
  x.original.freezeEntityReference={policy:'source-direct-behavior-owner-control-reference',ownerActorId:'actor',heroActorIds:['actor']};
  expect(prepareCnIndependentRun(x).bulletOwnerReference).toEqual({policy:'native-independent-bullet-owner-reference',instanceId:'birth:instance',ownerActorId:'actor'});
  const instruction=x.original.program.instructions[0];
  instruction.fields={directInjectTargetType:{rawValue:0},useSelfSource:false};
  const identity=()=>resolveCnIndependentOwnExecution(prepareCnIndependentRun(x),{ordinal:1});
  expect(identity()).toEqual({policy:'native-independent-own-executor-reference',ownerActorId:'actor',
    attackerEntityId:'actor',executorEntityId:'birth:instance',sourceEntityId:'actor',creatorEntityId:'actor'});
  instruction.fields.useSelfSource=true;
  expect(identity()).toMatchObject({attackerEntityId:'birth:instance',executorEntityId:'birth:instance',
    sourceEntityId:'actor',creatorEntityId:'birth:instance'});
  x.original.executionEntityId='independent-item';expect(identity()).toBeNull();expect(prepareCnIndependentRun(x).bulletOwnerReference).toBeNull();
  delete x.original.executionEntityId;x.request.independentInstanceId='nested-owner';expect(identity()).toBeNull();expect(prepareCnIndependentRun(x).bulletOwnerReference).toBeNull();
  delete x.request.independentInstanceId;x.original.freezeEntityReference.heroActorIds=['other'];expect(identity()).toBeNull();
  x.original.freezeEntityReference.heroActorIds=['actor'];x.original.freezeEntityReference.ownerActorId='other';expect(identity()).toBeNull();
  x.original.freezeEntityReference.ownerActorId='actor';instruction.fields.directInjectTargetType.rawValue=3;expect(identity()).toBeNull();
});
