import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const arg=(key,fallback)=>{const i=process.argv.indexOf(key);return i<0?fallback:process.argv[i+1];};
const root=arg('--tables','work/cb3-cn-2302423/tables/Assets');
const read=async relative=>JSON.parse(await readFile(path.join(root,relative),'utf8'));
const roster=JSON.parse(await readFile(arg('--roster','src/data/cnPlayablePlanningRoster.json'),'utf8'));
const table=await read('ResourcesAssets/Config/NewTable/battle_info.json');
const language=await read('ResourcesLang/chs/Table/lang_battle_info.json');
const texts=new Map(language.rows.map(row=>[String(row.id),row.value])),properties={};
const cultivation=JSON.parse(await readFile('src/data/cnCharacterCultivationCatalog.json','utf8'));
const ids=new Set([1,3,5,7,8,21,23,24,29,35,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,105,107,113,115,118,202,203,228,229,230,231]);
for(const grade of cultivation.tables.hero_grade)for(const pair of grade.mainAttr.split('|').filter(Boolean))ids.add(Number(pair.split('#')[0]));
for(const id of [...ids].sort((a,b)=>a-b)){
  const rows=table.rows.filter(row=>row.attrVal===id);
  if(rows.length!==1||!texts.has(rows[0].name))throw new Error(`属性显示来源缺失或不唯一：${id}`);
  const row=rows[0],text=texts.get(row.name);
  const obsoleteMagic=id===203&&row.attrID==='WDM_MAGIC'&&row.isObsolete===true;
  properties[id]={name:obsoleteMagic&&text==='-'?'旧魔法削韧倍率':text,isRatio:row.isRatio===1,sourceNameId:row.name,
    ...(obsoleteMagic?{obsolete:true,sourceAttributeName:row.attrID}:{})};
}
await writeFile(arg('--output','src/data/cnBattlePropertyDisplay.json'),JSON.stringify({sourceSnapshotId:roster.sourceSnapshotId,
  sourceTables:['battle_info','lang_battle_info'],contentReuse:roster.contentReuse,properties},null,2)+'\n');
