import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import {compileCnHeavyInterruptRequests} from '../../simulation/mechanics/cnActionBridges';

const instruction=source.programs.programs.find(p=>p.controlId===10700101&&p.formIndex===0).instructions.find(i=>i.ordinal===2);
function resolve({scenePolicy,fields=instruction.fields,inputType=1}={}){
  return compileCnHeavyInterruptRequests({scenePolicy,
    scenario:{actions:[{id:'A1',actorId:'actor-107001',skillId:10700101}]},
    operations:[{actionId:'A1',ordinal:instruction.ordinal,phase:'update',executionAllowed:true,timeMs:340,frameIndex:20,
      formIndex:0,sourceSequencePath:[17,1,0,0,2],instruction:{...instruction,fields}}],
    inputs:[{actionId:'A1',ordinal:instruction.ordinal,timeMs:340,skillEventType:3,inputType}]});
}
it('routes the current Sif normal CastSkill to its zero-vector form without copying the configured index',()=>{
  expect(instruction.fields).toMatchObject({skillId:10700102,skillIndex:4,baseOnInput:true,inputToIndex:true,allowAttack:true});
  expect(resolve({scenePolicy:'stationary-single-target-assumed-hit'})).toMatchObject([{
    targetSkillId:10700102,targetSkillIndex:4,timeMs:340,inputTargetReference:{policy:'source-zero-movement-input',
      movementInput:{x:0,y:0},inputToIndex:true},requestKind:'interrupt-cast-skill',stopNormalAttack:true,lockSkillCast:true}]);
  const changed={...instruction.fields,skillIndex:0};
  expect(resolve({fields:changed,scenePolicy:'stationary-single-target-assumed-hit'})[0].targetSkillIndex).toBe(4);
});
it('requires an explicit stationary input reference and keeps the actual input permission',()=>{
  expect(()=>resolve()).toThrow('fixed CastSkill source');
  expect(()=>resolve({scenePolicy:'moving-reference'})).toThrow('fixed CastSkill source');
  expect(()=>resolve({scenePolicy:'stationary-single-target-assumed-hit',inputType:2})).toThrow('fixed CastSkill source');
});
it('uses the source zero-vector skill-id offset when inputToIndex is false',()=>{
  // Unit-only counterfactual of the native switch; it does not declare this
  // alternate target to be an owned Sif skill or a playable movement branch.
  const [request]=resolve({fields:{...instruction.fields,inputToIndex:false},scenePolicy:'stationary-single-target-assumed-hit'});
  expect(request).toMatchObject({targetSkillId:10700106,targetSkillIndex:0,inputTargetReference:{inputToIndex:false}});
});
it('preserves the existing fixed-target result without a movement reference',()=>{
  const [request]=resolve({fields:{...instruction.fields,baseOnInput:false}});
  expect(request).toMatchObject({targetSkillId:10700102,targetSkillIndex:4});
  expect(request).not.toHaveProperty('inputTargetReference');
});
