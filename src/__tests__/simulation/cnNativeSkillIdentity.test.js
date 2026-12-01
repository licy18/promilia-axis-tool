import {it,expect} from 'vitest';
import light from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {resolveCnNativeSkillIdentity} from '../../simulation/mechanics/cnSkillLevels';
import {createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';

it('reverses skin then grade identity without applying an unrelated parent-level link',()=>{
  const result=resolveCnNativeSkillIdentity({skillId:900001,skinReplacements:[{sourceSkillId:10300243,targetSkillId:900001}],
    gradeReplacements:[{sourceSkillId:10300212,targetSkillId:10300243}]});
  expect(result).toEqual({actualSkillId:900001,nativeSkillId:10300212});
  expect(resolveCnNativeSkillIdentity({skillId:10100302})).toEqual({actualSkillId:10100302,nativeSkillId:10100302});
  expect(()=>resolveCnNativeSkillIdentity({skillId:10300243,gradeReplacements:[
    {sourceSkillId:10300212,targetSkillId:10300243},{sourceSkillId:10300213,targetSkillId:10300243}]})).toThrow('不唯一');
});
it('carries the actual light acquisition native identity through an admitted direct-own receipt',()=>{
  const program=light.programs.programs.find(program=>program.controlId===19900812&&program.formIndex===0);
  const runner=createCnV2ProgramRunner({program,selectedOrdinals:[19],actorId:'a',actionId:'semantic-E',skillId:19900812,
    nativeSkillId:19900812,scenePolicy:'stationary-single-target-assumed-hit',initialOwnClockByOrdinal:{},recoveryIdsBySource:{}});
  let result;
  for(let frameIndex=0;frameIndex<=52;frameIndex++)result=runner.advanceFrame({frameIndex,timeMs:frameIndex*20,
    battleTimeSeconds:frameIndex*.02,executionAllowed:true,fixedDeltaSeconds:1/60,sourceSequencePath:[frameIndex,2]});
  expect(result.receipts).toContainEqual(expect.objectContaining({actorId:'a',actionId:'semantic-E',controlId:19900812,nativeSkillId:19900812,ordinal:19}));
});
