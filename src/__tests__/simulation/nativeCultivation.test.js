import { describe, it, expect } from 'vitest';
import { compileVerifiedStaticActorProperties } from '../../simulation/mechanics/verifiedCombatStaticProperties';

const catalog = () => ({ kind:'native-cultivation-catalog',rulesetId:'cn-pc-0.3.0.6',build:'test',tables:{
  hero:[{id:1,propertyId:9}],hero_level:[{lv:50},{lv:100}],
  unit_property:[{id:9,baseAttributeId:10}],template_hero:[{id:100,baseAttribute:11}],
  template_value:[{id:10,baseAttribute:'1#15000|5#15000|4#2|201#15000|230#15000|7#2'},
    {id:11,baseAttribute:'1#1|5#1|4#1.5|201#1|230#1|7#0.5|8#20'}],
  hero_rank:[{id:1,heroId:1,rank:0,rankLevelLimit:50,attribute:'1#5'},
    {id:2,heroId:1,rank:1,rankLevelLimit:100,attribute:'1#10'}],
  hero_grade:[{id:1,heroId:1,grade:0,mainSkill:'100'}],
  hero_grade_effect:[{id:100,heroId:1,gradeSkill:'200'}],hero_break:[{id:1,breakLimit:6}],
  accessory:[{id:10,type:1,mainAttr:77,elementAttr:0,setId:5},{id:11,type:2,mainAttr:77,elementAttr:0,setId:5}],
  accessory_level:[{Id:1,accessoryId:10,level:0},{Id:2,accessoryId:11,level:0}],
  accessory_main:[{id:1,groupId:77,mainAttrId:3,level:0,battleInfo:'2001',value:74}],
  accessory_set:[{id:5,skill:'2#400|4#401'}],
  battle_info:[{attrVal:1,attrID:'ATK',isRatio:0,attrGroup:'1|1'},
    {attrVal:1001,attrID:'PER_ATK',isRatio:1,attrGroup:'1|2'},
    {attrVal:2001,attrID:'EXTRA_ATK',isRatio:0,attrGroup:'1|3'},
    {attrVal:5,attrID:'MAXHP',isRatio:0,attrGroup:'5|1'},
    {attrVal:1005,attrID:'PER_MAXHP',isRatio:1,attrGroup:'5|2'},
    {attrVal:2005,attrID:'EXTRA_MAXHP',isRatio:0,attrGroup:'5|3'}],
}});
const actor = () => ({characterId:1,level:100,cultivation:{rank:1,grade:0,breakLevel:0},loadout:{equipment:[]}});
function compile(a=actor(), c=catalog()) {
  return compileVerifiedStaticActorProperties({actor:a,mechanicsPackage:{rulesetId:c.rulesetId,nativeCultivationCatalog:c}});
}
describe('CN cultivation through the existing static-property entry', () => {
  it('accepts level 100 from its own rank and never inherits legacy stats', () => {
    const r=compile();
    expect(r.levelLimit).toBe(100);expect(r.selectionValid).toBe(true);
    expect(r.sources.filter(s=>s.usage==='completed-rank-source').map(s=>s.rowId)).toEqual([1]);
    expect(r.sources.find(s=>s.table==='hero_grade_effect').raw.gradeSkill).toBe('200');
    expect(r.ready).toBe(false);expect(r.stats).toEqual({});
  });
  it('rejects illegal rank/level without silently clamping to 80', () => {
    const a=actor();a.cultivation.rank=0;
    expect(compile(a).unresolved.some(i=>i.code==='level-exceeds-rank-limit')).toBe(true);
    a.level=101;
    expect(compile(a).unresolved.some(i=>i.table==='hero_level')).toBe(true);
  });
  it('matches equipment by group and level and counts distinct slots', () => {
    const a=actor();a.loadout.equipment=[{id:10,level:0,mainAttrId:3},{id:11,level:0,mainAttrId:3}];
    const r=compile(a);
    expect(r.sources.filter(s=>s.table==='accessory_main')).toHaveLength(2);
    expect(r.equipmentSets.map(s=>[s.pieces,s.thresholdMet])).toEqual([[2,true],[4,false]]);
    expect(r.effectSkillReferences.map(s=>s.skillId)).toEqual([400]);
  });
  it('does not count duplicate slots or unknown equipment levels toward sets', () => {
    const a=actor();a.loadout.equipment=[{id:10,level:0,mainAttrId:3},{id:10,level:0,mainAttrId:3},{id:11,level:99,mainAttrId:3}];
    const r=compile(a);expect(r.effectSkillReferences).toEqual([]);
    expect(r.unresolved.some(i=>i.code==='duplicate-equipment-slot')).toBe(true);
  });
  it('rejects ambiguous main attributes instead of taking the first source row', () => {
    const a=actor();a.loadout.equipment=[{id:10,level:0,mainAttrId:3}];const c=catalog();
    c.tables.accessory_main.push({...c.tables.accessory_main[0],id:2});
    expect(compile(a,c).unresolved.some(i=>i.table==='accessory_main')).toBe(true);
  });
  it('preserves all components of a multi-attribute main group', () => {
    const a=actor();a.loadout.equipment=[{id:10,level:0}];const c=catalog();
    c.tables.accessory_main.push({...c.tables.accessory_main[0],id:2,mainAttrId:4,battleInfo:'1001'});
    expect(compile(a,c).sources.filter(s=>s.table==='accessory_main').map(s=>s.raw.battleInfo)).toEqual(['2001','1001']);
  });
  it('uses CN normalization and HP floor, not the CB2 MDEF normalization', () => {
    const r=compile();
    expect(r.staticComponents[0].attributes).toEqual([
      {id:1,value:2},{id:5,value:1},{id:4,value:3},{id:201,value:2},{id:230,value:2},{id:7,value:1},
    ]);
    expect(r.applied).toBe(false);expect(r.stats).toEqual({});
  });
  it('adds only the selected soul rank cumulative values then floors once', () => {
    const c=catalog(),a=actor();
    c.tables.soulessence=[{id:7,rarity:3,attribute:20}];
    c.tables.soulessence_level=[{Id:1,rarity:3,lv:10}];
    c.tables.soulessence_rank=[{id:1,relatedId:7,rank:1,rankLevelLimit:20,rankUpAttributeAll:'1#0.6|5#4'},
      {id:2,relatedId:7,rank:2,rankLevelLimit:30,rankUpAttributeAll:'1#100'}];
    c.tables.soulessence_grade=[{id:1,soulessenceId:7,grade:0,skillId:55,skillLv:1}];
    c.tables.soulessence_value=[{id:20010,baseAttribute:'1#1.6'}];
    a.loadout={soulessenceId:7,soulessenceLevel:10,soulessenceRank:1,soulessenceGrade:0};
    expect(compile(a,c).staticComponents.find(s=>s.kind==='native-soulessence-base').attributes).toEqual([{id:1,value:2},{id:5,value:4}]);
  });
  it('does not substitute level one for missing growth, or calculate illegal selections', () => {
    const c=catalog();c.tables.template_hero=[];
    expect(compile(actor(),c).staticComponents).toEqual([]);
    const a=actor();a.cultivation.rank=0;
    expect(compile(a).staticComponents).toEqual([]);
  });
  it('preserves absent source numbers instead of converting empty strings to zero', () => {
    const c=catalog();c.tables.template_value[1].baseAttribute+='|601#';
    c.tables.template_value[0].baseAttribute+='|601#4';
    const component=compile(actor(),c).staticComponents[0];
    expect(component.unresolvedAttributeIds).toEqual([601]);
    expect(component.complete).toBe(false);
    expect(component.attributes.some(a=>a.id===601)).toBe(false);
  });
  it('aggregates equipment percentage and flat terms after the base, preserving provenance', () => {
    const a=actor(),c=catalog();a.loadout.equipment=[{id:10,level:0}];
    c.tables.accessory_main.push({id:2,groupId:77,mainAttrId:4,level:0,battleInfo:'1001',value:2500});
    const r=compile(a,c);
    expect(r.knownSourcePanel.core.ATK.effectiveValue).toBe(76.5);
    expect(r.knownSourcePanel.core.ATK.displayValue).toBe(77);
    expect(r.knownSourcePanel.includedComponents).toContain('native-equipment-main');
    expect(r.knownSourcePanel.appliedToCombat).toBe(false);
    expect(r.stats).toEqual({});
  });
  it('rejects incomplete attribute groups instead of assuming missing group roles', () => {
    const c=catalog();c.tables.battle_info.pop();
    const r=compile(actor(),c);
    expect(r.knownSourcePanel).toBeUndefined();
    expect(r.unresolved.some(i=>i.reason==='native-battle-info-group-incomplete')).toBe(true);
  });
});
