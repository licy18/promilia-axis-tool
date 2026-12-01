import {readFile,writeFile} from 'node:fs/promises';
const base=new URL('./tables/Assets/ResourcesAssets/Config/NewTable/',import.meta.url);
const names=['hero','hero_level','unit_property','template_hero','template_value','talent_rank','talent_rune','battle_info','hero_grade','hero_grade_effect'];
const docs=Object.fromEntries(await Promise.all(names.map(async name=>[name,JSON.parse(await readFile(new URL(name+'.json',base),'utf8'))])));
for(const [name,doc] of Object.entries(docs))if(doc.source.build!=='2302423'||doc.source.directory!=='native-table-data')throw new Error('Current cultivation source required: '+name);
const hero=docs.hero.rows.find(r=>r.id===101010),unit=docs.unit_property.rows.find(r=>r.id===hero.propertyId);
const templateIds=new Set([unit.baseAttributeId,...docs.template_hero.rows.map(r=>r.baseAttribute)]);
const tables=Object.fromEntries(names.map(name=>[name,docs[name].rows]));
tables.hero=[hero];tables.unit_property=[unit];tables.template_value=tables.template_value.filter(r=>templateIds.has(r.id));
tables.talent_rank=tables.talent_rank.filter(r=>r.heroId===101010);
tables.hero_grade=tables.hero_grade.filter(r=>r.heroId===101010);tables.hero_grade_effect=tables.hero_grade_effect.filter(r=>r.heroId===101010);
const runeIds=new Set(tables.talent_rank.flatMap(r=>r.rankBreakthroughItem.split('|').filter(Boolean).map(Number)));
tables.talent_rune=tables.talent_rune.filter(r=>runeIds.has(r.id));
const gradeElements=JSON.parse(await readFile(new URL('../visual-continuation/grade-six-elements-2302423-20261016.json',import.meta.url),'utf8'));
if(gradeElements.dataBuild!=='2302423'||gradeElements.missing.length)throw new Error('Current grade-declared elements required');
const gradeFormulas=JSON.parse(await readFile(new URL('../visual-continuation/grade-initial-formulas-2302423-20261017.json',import.meta.url),'utf8'));
if(gradeFormulas.dataBuild!=='2302423'||gradeFormulas.programs.map(p=>p.id).sort((a,b)=>a-b).join('|')!=='1|5')
  throw new Error('Current grade formula dependencies required');
await writeFile(new URL('../../src/data/cnXiaoyuCultivation.json',import.meta.url),JSON.stringify({kind:'cn-planning-cultivation-catalog',
  rulesetId:'cn-pc-0.3.0.6',build:'2160028',dataBuild:'2302423',sourceSnapshotId:'cn-pc-2302423-planning',tables,
  sources:Object.fromEntries(names.map(name=>[name,docs[name].source])),
  gradeElementObjects:gradeElements.objects,
  gradeElementFormulas:gradeFormulas.programs,gradeElementFormulaSource:gradeFormulas.source,
  scope:'level and talent attributes; grades 0..6 use unlocked source rows and explicitly preloaded grade-element reference; server initialization payload not observed; break effects pending'})+'\n');
