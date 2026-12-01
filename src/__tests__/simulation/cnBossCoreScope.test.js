import {it,expect,vi} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {createCnCharacterSourceInput} from '../../domain/cnCharacterSourceInput';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

vi.mock('../../domain/buildProfile',()=>({IS_CN_BOSS_RELEASE:true,IS_CN_PUBLIC_BETA:false}));

it('allows creating the shared catalog facade at startup while rejecting legacy combat execution',()=>{
  const core=createCanonicalHeadlessCombatCore({gameData:{}});
  expect(()=>core.compile({})).toThrow('只接受当前国服来源');
});

it('uses the existing CN compiler and simulator without consulting the legacy compiler in fixed-Boss mode',()=>{
  const legacy=vi.fn(()=>{throw new Error('legacy compiler must not be reached');});
  const input=createCnCharacterSourceInput({...source,actions:[{id:'E',skillId:10100312,startMs:0}]});
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData,compileProjectImpl:legacy});
  const result=core.previewTimeline({project:input.project,cnCombatContract:input.cnCombatContract});
  expect(result.report.actions[0].skillId).toBe(10100312);
  expect(result.report.wholeCharacterAccepted).toBe(false);
  expect(legacy).not.toHaveBeenCalled();
});
