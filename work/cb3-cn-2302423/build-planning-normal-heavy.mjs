import {writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildNormalHeavyReferenceInput} from './build-special-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),input=await buildNormalHeavyReferenceInput(),c=input.cnCombatContract;
const temp=await mkdtemp(resolve(root,'work/visual-continuation/normal-heavy-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const window=core.simulate(input).trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='A5'&&w.sourceSkillId===10101042);
  c.automaticActionBridges.inputs.push({actionId:'A5',ordinal:window.ordinal,timeMs:4200,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:'A5',actionId:'normal-heavy',durationMs:4000,skillLevel:1});
  const own=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  if(own.length!==1)throw new Error('Unexpected normal-heavy own topology');
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(own.map(e=>[e.id,true]))};
  core.simulate(input);
  input.project.metadata={scope:'普通五段接重击的静止参考，非完整循环验收',assumptions:[
    '零弦，初始风为空，默认接触且保留原生重复命中间隔','A5尾段复制创建时属性；后续攻击增益不追溯','共享世界使用20ms网格及主动作优先的显式实体顺序','风和自身注入按无额外免疫的参考场景准入','位移与世界实体最终销毁保留诊断']};
  await writeFile(resolve(root,'src/data/cnPlanningSupportedNormalHeavy.json'),JSON.stringify(input)+'\n');
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
