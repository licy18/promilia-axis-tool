import {readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
const {values:args}=parseArgs({options:{tables:{type:'string'},profile:{type:'string'},roster:{type:'string'},output:{type:'string'}}});
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const base=args.tables?pathToFileURL(resolve(args.tables)+sep):new URL('./tables/Assets/',import.meta.url);
const profile=args.profile?await read(resolve(args.profile)):{id:'cn-pc-2302423-planning',rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028',dataBuild:'2302423'};
const names=['accessory','accessory_level','accessory_main','accessory_quality','accessory_upgrade','accessory_skillEntry',
  'accessory_set','skill_entry','skill','skill_level','skillsub_attrup','skillsub_ele_value','battle_info',
  'soulessence','soulessence_level','soulessence_rank','soulessence_grade','soulessence_value','hero'];
const docs=Object.fromEntries(await Promise.all(names.map(async name=>[name,await read(new URL(`ResourcesAssets/Config/NewTable/${name}.json`,base))])));
const roster=await read(args.roster?resolve(args.roster):new URL('../../src/data/cnPlayablePlanningRoster.json',import.meta.url));
if(args.profile&&(roster.sourceSnapshotId!==profile.id||roster.dataBuild!==profile.dataBuild||roster.mechanicsBuild!==profile.mechanicsBuild))
  throw new Error('Roster and loadout source profile differ');
const sourceBuild=profile.contentReuse?.baselineDataBuild??profile.dataBuild;
for(const [name,doc] of Object.entries(docs))if(doc.source.build!==sourceBuild||doc.source.directory!=='native-table-data')
  throw new Error('Current loadout source required: '+name);
const tables=Object.fromEntries(names.map(name=>[name,docs[name].rows]));
// Preserve the original first hero for existing source consumers, then append
// current playable heroes in roster order. No stats or profession is inferred.
const heroIds=[101010,...roster.characters.map(hero=>hero.characterId).filter(id=>id!==101010)];
tables.hero=heroIds.map(id=>{
  const rows=docs.hero.rows.filter(row=>row.id===id);
  if(rows.length!==1)throw new Error('Current playable hero source missing or ambiguous: '+id);
  return rows[0];
});
const languages={};
for(const name of ['accessory','accessory_set','accessory_quality','soulessence','skill_entry','skill_level','battle_info']) {
  const doc=await read(new URL(`ResourcesLang/chs/Table/lang_${name}.json`,base));
  if(doc.source.build!==sourceBuild||doc.source.directory!=='native-table-data')throw new Error('Current loadout language required: '+name);
  languages[name]=new Map(doc.rows.map(r=>[String(r.id),r.value]));
}
for(const name of ['accessory','accessory_set','accessory_quality','soulessence'])tables[name]=tables[name].map(row=>({...row,
  displayName:languages[name].get(String(row.name))??'',displayDescription:languages[name].get(String(row.desc))??''}));
tables.battle_info=tables.battle_info.map(row=>({...row,displayName:languages.battle_info.get(String(row.name))??''}));
tables.skill_entry=tables.skill_entry.map(row=>({...row,displayName:languages.skill_entry.get(String(row.skillName))??'',
  displayDescription:languages.skill_entry.get(String(row.skillDesc))??''}));
const skillIds=new Set(tables.accessory_set.flatMap(r=>r.skill.split('|').map(p=>Number(p.split('#')[1]))));
for(const entry of tables.skill_entry)if(entry.skillId)skillIds.add(entry.skillId);
tables.skill=tables.skill.filter(r=>skillIds.has(r.id));
tables.skill_level=tables.skill_level.filter(r=>skillIds.has(r.skillId)).map(row=>({...row,
  displayDescription:languages.skill_level.get(String(row.skillDescribeDetail))??'',
  displaySummary:languages.skill_level.get(String(row.skillDescribe))??''}));
tables.skillsub_ele_value=tables.skillsub_ele_value.filter(r=>skillIds.has(r.skillId));
const subIds=new Set(tables.skill_level.map(r=>r.subSkillId));
tables.skillsub_attrup=tables.skillsub_attrup.filter(r=>subIds.has(r.id));
const catalog={kind:'cn-planning-loadout-catalog',rulesetId:profile.rulesetId,build:profile.mechanicsBuild,dataBuild:profile.dataBuild,
  sourceSnapshotId:profile.id,tables,sources:Object.fromEntries(names.map(name=>[name,docs[name].source])),
  scope:'Current source-table loadout reference; table isValid is preserved, not proof of acquisition or server inventory; effects require native execution bindings'};
const output=args.output?resolve(args.output):new URL('../../src/data/cnPlanningLoadoutCatalog.json',import.meta.url);
await writeFile(output,JSON.stringify(catalog)+'\n');
console.log(JSON.stringify({output:args.output?output:output.pathname,tables:Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.length]))}));
