import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import catalog from '../../data/cnCharacterCultivationCatalog.json';
import roster from '../../data/cnPlayablePlanningRoster.json';
import {projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {compileCnGradeAttributes} from '../../simulation/mechanics/cnGradeAttributes';
import {compileCnCultivationAttributes} from '../../simulation/mechanics/cnCultivationAttributes';

const role=id=>JSON.parse(readFileSync(new URL(`../../data/generated/cn-character-sources/cnCharacterSource_${id}.json`,import.meta.url),'utf8'));
const sourceCatalog=source=>projectCnPlanningSourceData({...catalog,gradeSourcesByHero:{[source.bundle.hero.id]:source.gradeSource}},source.sourceSnapshotId);
const actor=(id,grade)=>({id:'a',characterId:id,level:50,cultivation:{grade,rank:5,breakLevel:0,runeIds:[]}});

it.each(roster.characters)('declares all seven current grade stages for $name without duplicating initial lists',hero=>{
  const source=role(hero.characterId),data=sourceCatalog(source);
  for(let grade=0;grade<=6;grade++){
    const declaration=compileCnGradeAttributes({actor:actor(hero.characterId,grade),catalog:data});
    const stage=source.gradeSource.stages[grade];
    expect(declaration.initialElementIds).toEqual(stage.initialElementIds);
    expect(declaration.skillReplacements).toEqual(stage.skillReplacements);
    expect(new Set(declaration.initialElementIds).size).toBe(declaration.initialElementIds.length);
    expect(declaration.components).toHaveLength(grade+1);
    expect(declaration.serverModuleCompared).toBe(false);
  }
});

it('aggregates actual HP/healing/recovery rows through native modules and keeps incoming mitigation distinct',()=>{
  const misa=role(107002),data=sourceCatalog(misa);
  const base=compileCnCultivationAttributes({actor:actor(107002,0),catalog:data}),high=compileCnCultivationAttributes({actor:actor(107002,6),catalog:data});
  expect(high.gradeAttributes.attributes).toEqual({3:60,5:1600,23:2400,105:500});
  const value=(panel,id)=>panel.attributes.find(property=>property.id===id).effectiveValue;
  expect(value(high,5)-value(base,5)).toBe(1600);expect(value(high,23)).toBe(2400);expect(value(high,105)).toBe(500);
  const pepe=compileCnGradeAttributes({actor:actor(101008,3),catalog:sourceCatalog(role(101008))});
  expect(pepe.attributes[22]).toBe(500);
  expect(data.tables.battle_info.find(row=>row.attrVal===22).attrID).toBe('SUFFER_DMGDOWN');
});

it('refuses a mismatched source stage while preserving the raw table mapping',()=>{
  const source=role(101003),data=sourceCatalog(source),wrong=structuredClone(data);
  wrong.gradeSourcesByHero[101003].stages[2].initialElementIds=[];
  expect(()=>compileCnGradeAttributes({actor:actor(101003,2),catalog:wrong})).toThrow('current table mapping');
});
