import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildQNormalHeavyReferenceInput} from './build-special-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),input=await buildQNormalHeavyReferenceInput(),c=input.cnCombatContract;
const temp=await mkdtemp(resolve(root,'work/visual-continuation/q-normal-heavy-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const window=core.simulate(input).trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='enhanced-a5'&&w.sourceSkillId===10101042);
  const timeMs=window.observedUpdateTimes.find(t=>t%100===0);
  if(timeMs===undefined)throw new Error('No editor-aligned enhanced heavy window');
  c.automaticActionBridges.inputs.push({actionId:'enhanced-a5',ordinal:window.ordinal,timeMs,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:'enhanced-a5',actionId:'enhanced-heavy',durationMs:4000,skillLevel:1});
  const own=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  if(own.length!==1)throw new Error('Unexpected enhanced-heavy own topology');
  const plain=JSON.parse(await readFile(resolve(root,'src/data/cnPlanningSupportedNormalHeavy.json'),'utf8'));
  c.automaticBulletOwnInjections={admissionById:{...plain.cnCombatContract.automaticBulletOwnInjections.admissionById,...Object.fromEntries(own.map(e=>[e.id,true]))}};
  const run=core.simulate(input);
  input.project.metadata={scope:'终结技增强三段接重击静止参考，非完整循环验收',assumptions:[
    '初始能量100、零弦、固定基础面板','独立尾段保留创建属性','共享世界20ms网格及显式实体顺序','风和自身注入按无额外免疫参考准入']};
  await writeFile(resolve(root,'src/data/cnPlanningSupportedQNormalHeavy.json'),JSON.stringify(input)+'\n');
  console.log(JSON.stringify({timeMs,damage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)}));
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
