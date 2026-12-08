import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {supportsCnTargetCommonMarkCheck,resolveCnSourceConsumePack} from '../../simulation/mechanics/cnMarkEventCompiler';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8'));
const element=source.summonSource.objects.find(o=>o.data.fields.elementConfigId===107001158);
const nodes=new Map([...source.objects,...source.summonSource.objects].map(o=>[o.key,o]));
it.each([0,2,3,5])('uses the source Player-stock check and correct branch at %i wind without removing marks',count=>{
  expect(element.data.fields.checkTarget).toBe(2);
  expect(supportsCnTargetCommonMarkCheck(element,source.formulas,nodes)).toBe(true);
  const result=resolveCnSourceConsumePack({element,inventory:{750:count},canConsume:false,admitted:true});
  expect(result.consumedCount).toBe(0);expect(result.selectedCount).toBe(count>=3?3:0);
  expect(result.injections.map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`).data.fields.elementConfigId))
    .toEqual([count>=3?107001159:107001138]);
});
