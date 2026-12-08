import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {supportsCnSourceCommonConsumption,resolveCnSourceConsumePack} from '../../simulation/mechanics/cnMarkEventCompiler';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8'));
const element=source.objects.find(node=>node.key.endsWith('/ast_107001283.asset|0'));
const nodes=new Map(source.objects.map(node=>[node.key,node]));
it('continues actual mark consumption and injection while explicitly suppressing the uniformly unwired second passive',()=>{
  expect(supportsCnSourceCommonConsumption(element,source.formulas,nodes)).toBe(false);
  expect(supportsCnSourceCommonConsumption(element,source.formulas,nodes,[10700162])).toBe(true);
  const result=resolveCnSourceConsumePack({element,inventory:{750:3},canConsume:true,admitted:true,suppressedPassiveSkillIds:[10700162]});
  expect(result).toMatchObject({selectedElementId:750,selectedCount:2,consumedCount:2,suppressedPassiveSkillId:10700162,
    suppressionPolicy:'uniformly-unwired-second-passive'});
  expect(result.injections.map(ref=>ref.assetPath)).toEqual(['Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_799.asset']);
  expect(()=>resolveCnSourceConsumePack({element,inventory:{750:3},canConsume:true,admitted:true})).toThrow();
});
it('does not invent a passive call without selected stock or when admission fails',()=>{
  const empty=resolveCnSourceConsumePack({element,inventory:{750:0},canConsume:true,admitted:true,suppressedPassiveSkillIds:[10700162]});
  expect(empty.consumedCount).toBe(0);expect(empty.suppressedPassiveSkillId).toBeUndefined();
  const rejected=resolveCnSourceConsumePack({element,inventory:{750:3},canConsume:true,admitted:false,suppressedPassiveSkillIds:[10700162]});
  expect(rejected.injections).toEqual([]);expect(rejected.suppressedPassiveSkillId).toBeUndefined();
});
