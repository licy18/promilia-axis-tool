import {writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildQHeavyReferenceInput} from './build-special-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const input=await buildQHeavyReferenceInput(),c=input.cnCombatContract;
const temp=await mkdtemp(resolve(root,'work/visual-continuation/q-heavy-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const window=core.simulate(input).trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.sourceSkillId===10101042);
  c.automaticActionBridges.inputs=[{actionId:'Q',ordinal:window.ordinal,timeMs:5200,skillEventType:3,inputType:2}];
  c.automaticActionBridges.successors=[{sourceActionId:'Q',actionId:'enhanced-heavy',durationMs:4000,skillLevel:1}];
  const observed=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  if(observed.length!==1||observed[0].actionId!=='enhanced-heavy')throw new Error('Unexpected Q-heavy own receipt topology');
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(observed.map(o=>[o.id,true]))};
  core.simulate(input);
  input.project.metadata={scope:'终结技后重击输入的静止参考计算，非完整小玉验收',assumptions:[
    '零弦、初始能量100、初始风为空','结缘获得风及后段自身注入按本参考场景明确准入','默认接触且保留原生重复命中间隔','后继4000ms窗口与不变速元素时钟为参考假设']};
  await writeFile(resolve(root,'src/data/cnPlanningSupportedQHeavy.json'),JSON.stringify(input)+'\n');
  console.log(JSON.stringify({output:'src/data/cnPlanningSupportedQHeavy.json',ownReceipts:observed.length}));
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
