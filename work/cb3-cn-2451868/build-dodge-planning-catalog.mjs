import {readFile,writeFile} from 'node:fs/promises';
const catalogUrl=new URL('../../src/data/cn2302423PlanningCatalog.json',import.meta.url);
const catalog=JSON.parse(await readFile(catalogUrl,'utf8'));
const input=JSON.parse(await readFile(new URL('../../src/data/cnPlanningSupportedFreeInput.json',import.meta.url),'utf8'));
const bundle=input.gameData.heroBundles[0],hero=catalog.characters.find(h=>h.characterId===bundle.hero.id);
if(!hero||catalog.sourceSnapshotId!==bundle.sourceSnapshotId)throw new Error('Dodge editing catalog requires matching cached source');
const slots=String(bundle.hero.skillList).split('|').map(v=>v.split('#').map(Number));
for(const slot of [101,102]) {
  const tokenIndex=slots.findIndex(v=>v[0]===slot),skillId=slots[tokenIndex]?.[1];
  const skill=bundle.skills.find(s=>s.skillId===skillId),level=skill?.levels[0],name=level?.text.skillName;
  if(!level||level.sourceRow.level!==1||name.status!=='resolved')throw new Error('Dodge slot name/level missing');
  if(!hero.actions.some(a=>a.skillId===skillId))hero.actions.push({skillId,controlId:level.controlId,
    name:`${name.text}（${slot===101?'有方向':'无方向'}）`,origin:{kind:'hero-entry',field:'skillList',tokenIndex,slot,
      scope:'input-candidate',activationPolicy:'explicit-ground-dodge-reference'},
    evidence:`hero[${bundle.hero.id}]/skillList;skill[${skillId}];skill_level[${level.sourceRow.id}];lang_skill[${name.id}]`,planningDurationFrames:30});
}
catalog.calculationSupport.groundDodge={sourceSlots:[101,102],attackSlot:204,policy:'source-ground-tap-dodge-reference',
  directionPolicy:'explicit-resolved-skill-direction-reference'};
await writeFile(catalogUrl,JSON.stringify(catalog)+'\n','utf8');
console.log(JSON.stringify({owner:hero.characterId,actions:hero.actions.map(a=>a.skillId)}));
