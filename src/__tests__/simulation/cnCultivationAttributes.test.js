import {it,expect} from 'vitest';
import catalog from '../../data/cnXiaoyuCultivation.json';
import publicCatalog from '../../data/cn3217420CultivationCatalog.json';
import {compileCnCultivationAttributes,resolveCnCultivationContexts} from '../../simulation/mechanics/cnCultivationAttributes';
import {compileCnNativeActorBaseComponent} from '../../simulation/mechanics/verifiedCombatStaticProperties';
const actor=(level=50,rank=5,runeIds=[])=>({id:'a',characterId:101010,level,staticScope:'native-cultivation',cultivation:{rank,grade:0,breakLevel:0,runeIds}});
it('uses completed talent stages and their runes, and only selected current-stage nodes',()=>{
  const a=actor(),panel=compileCnCultivationAttributes({actor:a,catalog});
  const base=compileCnNativeActorBaseComponent({actor:a,catalog});
  const attack=panel.attributes.find(a=>a.id===1).effectiveValue;
  expect(attack-base.attributes.find(a=>a.id===1).value).toBe(88);
  expect(panel.skillLevelBonuses).toEqual({0:3,1:2,2:2,3:3});
  const selected=compileCnCultivationAttributes({actor:actor(50,5,[24,35]),catalog});
  expect(selected.attributes.find(a=>a.id===1).effectiveValue).toBe(attack+4);
  expect(selected.attributes.find(a=>a.id===229).effectiveValue-panel.attributes.find(a=>a.id===229).effectiveValue).toBe(13);
  expect(selected.skillLevelBonuses[0]).toBe(4);
  expect(panel.sources.some(s=>s.table==='hero_rank')).toBe(false);
  const c={targetInjections:{contextsByActor:{a:{damage:{attack:1000,attackerLevel:50},weakness:{breakValue:375}}}}};
  a.cnCultivationAttributes=panel;
  expect(resolveCnCultivationContexts({scenario:{actors:[a]},contract:c}).targetInjections.contextsByActor.a.damage.attack).toBe(attack);
  expect(c.targetInjections.contextsByActor.a.damage.attack).toBe(1000);
});
it('supports the current level cap and rejects illegal rank, level or rune selections',()=>{
  expect(compileCnCultivationAttributes({actor:actor(100,9),catalog}).levelLimit).toBe(100);
  expect(()=>compileCnCultivationAttributes({actor:actor(51,1),catalog})).toThrow('来源上限');
  expect(()=>compileCnCultivationAttributes({actor:actor(101,9),catalog})).toThrow('hero_level');
  expect(()=>compileCnCultivationAttributes({actor:actor(50,5,[1]),catalog})).toThrow('星赋节点');
  expect(()=>compileCnCultivationAttributes({actor:actor(50,5,[24,24]),catalog})).toThrow('星赋节点');
});
it('uses the independent public-beta level of a real locked build',()=>{
  const source=publicCatalog.tables.talent_rank.find(row=>row.heroId===101010&&row.rank===7);
  expect(source.rankLevelLimit).toBe(80);
  const panel=compileCnCultivationAttributes({actor:actor(90,7),catalog:publicCatalog});
  expect(panel.source).toMatchObject({level:90,talentRank:7});
  expect(panel.levelLimit).toBe(100);
  expect(()=>compileCnCultivationAttributes({actor:actor(101,7),catalog:publicCatalog})).toThrow('hero_level');
});
