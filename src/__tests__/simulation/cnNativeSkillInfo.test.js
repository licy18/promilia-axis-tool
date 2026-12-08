import {it,expect} from 'vitest';
import {resolveCnNativeSkillInfo} from '../../simulation/mechanics/cnSkillLevels';
it('keeps native skill zero empty even if the triggering action is an E',()=>{
 expect(resolveCnNativeSkillInfo({skillId:0,skillTagsByControlId:{123:[3]}})).toEqual({skillId:0,hasSkillInfo:false,skillTags:[]});
});
it('retains registered empty tags as real SkillInfo for the native 222 branch',()=>{
 expect(resolveCnNativeSkillInfo({skillId:123,skillTagsByControlId:{123:[]}})).toEqual({skillId:123,hasSkillInfo:true,skillTags:[]});
 expect(resolveCnNativeSkillInfo({skillId:123,skillLogicRows:[{skillId:123,skillTag:''}]}).hasSkillInfo).toBe(true);
});
it('reads actual skill identity and distinguishes complete absence from an incomplete source subset',()=>{
 expect(resolveCnNativeSkillInfo({skillId:123,skillTagsByControlId:{123:[3],124:[1]}}).skillTags).toEqual([3]);
 expect(resolveCnNativeSkillInfo({skillId:999,skillTagsByControlId:{123:[3]}})).toEqual({skillId:999,hasSkillInfo:false,skillTags:[]});
 expect(()=>resolveCnNativeSkillInfo({skillId:999,skillLogicRows:[{skillId:123,skillTag:'3'}]})).toThrow('来源未闭合');
});
