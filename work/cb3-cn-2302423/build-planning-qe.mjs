import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
export async function buildPlanningQE() {
  const input=await read('work/cb3-cn-2243147/xiaoyu-q-e-input.json');
  const current=await read('src/data/cnPlanningSupportedE.json');
  const tableRoot='work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/';
  const [heroes,levels]=await Promise.all(['hero','skill_level'].map(async name=>(await read(tableRoot+name+'.json')).rows));
  for(const bundle of [input.gameData.heroBundles[0],input.cnCombatContract.nativeSkillBindings.catalog]) {
    if(!isDeepStrictEqual(bundle.hero,heroes.find(h=>h.id===101010)))throw new Error('Q/E current hero differs');
    for(const skill of bundle.skills)for(const level of skill.levels)
      if(!isDeepStrictEqual(level.sourceRow,levels.find(r=>r.id===level.sourceRow.id)))throw new Error('Q/E current skill level differs');
    bundle.sourceSnapshotId=current.gameData.sourceSnapshot.id;
  }
  input.gameData.sourceSnapshot=structuredClone(current.gameData.sourceSnapshot);
  input.gameData.sourceSnapshot.scope='current same-content Q/E subset; explicit stationary zero-grade reference panel and mark admission; no full-character parity';
  input.gameData.sourceSnapshot.evidence.push('work/cb3-cn-2302423/build-planning-qe.mjs');
  input.cnCombatContract.sourceSnapshotId=current.gameData.sourceSnapshot.id;
  input.project.actors[0].cultivation.grade=0;
  input.project.metadata={scope:'2302423零弦Q/E已支持机制的参考输入，非整角验收',assumptions:['固定参考面板','风印记获取显式准入','静止单目标默认命中','未支持效果保留诊断']};
  return input;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await writeFile(resolve(root,'src/data/cnPlanningSupportedQE.json'),JSON.stringify(await buildPlanningQE())+'\n');
