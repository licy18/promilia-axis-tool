import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolveCnSourceSpecialStack} from '../../simulation/mechanics/cnMarkEventCompiler';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199001.json','utf8'));
const element=source.objects.find(row=>row.key.endsWith('/ast_199001260.asset|0'));
const catalog=source.runtimeElementDependencies;
const run=(recentElementId,counts={},sample=9999,objects=source.objects)=>resolveCnSourceSpecialStack({element,catalog,objects,recentElementId,
  readCount:id=>counts[id]??0,randomSample:()=>sample});
it('executes no addition without a current player record',()=>{
  const result=run(0);expect(result.additions).toEqual([]);expect(result.comparisonPassed).toBe(false);
});
it('repeats an existing recent type with recording paused and no random branch below five',()=>{
  const result=run(750,{750:2});expect(result.before).toBe(2);expect(result.draw).toBeUndefined();
  expect(result.additions).toMatchObject([{elementId:750,amount:1,recordPlayerResonance:false}]);
});
it('uses the actual enum order and excludes full types before the random child, then repeats the captured original type',()=>{
  const result=run(750,{750:5});expect(result.draw.candidates).toEqual([150,250,350,450,550,650,850,950]);
  expect(result.additions).toMatchObject([{elementId:950,recordPlayerResonance:true,skillId:0},{elementId:750,recordPlayerResonance:false}]);
});
it('does not draw when every type is full and still executes the original capped repeat',()=>{
  const result=run(750,Object.fromEntries(catalog.randomStackElementIds.map(id=>[id,5])));
  expect(result.draw.candidates).toEqual([]);expect(result.additions).toMatchObject([{elementId:750,recordPlayerResonance:false}]);
});
it('keeps the actual 407 prerequisite instead of silently accepting a copied inline element',()=>{
  expect(()=>run(750,{750:5},0,source.objects.filter(row=>!row.key.endsWith('/ast_407.asset|0')))).toThrow('407');
});
