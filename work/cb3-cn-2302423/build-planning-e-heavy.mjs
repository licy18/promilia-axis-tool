import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildSpecialHeavyInput,loadSpecialHeavyCooldownSources} from './build-special-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const input=await buildSpecialHeavyInput(0),c=input.cnCombatContract;
const e=JSON.parse(await readFile(resolve(root,'src/data/cnPlanningSupportedE.json'),'utf8'));
const wind=JSON.parse(await readFile(resolve(root,'fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json'),'utf8'));
const t=e.cnCombatContract.automaticActionPrograms.templates[0];
const bridge=t.program.instructions.find(i=>i.fields?.skillId===10101042);
t.selectedOrdinals=[...t.program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal),bridge.ordinal];
delete t.selectionPolicy;
c.automaticActionPrograms.templates.unshift(t);c.automaticActionPrograms.formRouting='skill-index-state';
c.actionLayerBindings.catalog.programs.unshift(t.program);
const objects=[...new Map([...e.cnCombatContract.actionLayerBindings.objects,...c.actionLayerBindings.objects,...wind.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;
input.project.actions=e.project.actions;input.project.time.durationMs=5800;
c.automaticActionBridges={initialReady:false,cooldownSources:await loadSpecialHeavyCooldownSources(),
  inputs:[{actionId:'E',ordinal:bridge.ordinal,timeMs:1600,skillEventType:3,inputType:2}],
  successors:[{sourceActionId:'E',actionId:'special-heavy',durationMs:4000,skillLevel:1}]};
c.automaticWindConsumption={damageByActor:{xiaoyu:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}};
c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{},refundObserver:{
  injectionPolicy:'native-synchronous-execute',admissionByTriggerId:{},stackSource:wind.objects.find(o=>o.data.fields.elementConfigId===750),
  controllingActorPolicy:'single-actor-reference',clock:{policy:'stationary-unscaled-reference',phaseOrder:'after-source-events',stepMs:20}}};
const temp=await mkdtemp(resolve(root,'work/visual-continuation/e-heavy-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const observed=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  if(observed.length!==1||observed[0].actionId!=='special-heavy')throw new Error('Unexpected own receipt topology');
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(observed.map(o=>[o.id,true]))};
  core.simulate(input);
  input.project.metadata={scope:'落花影后重击输入的静止参考计算，非完整小玉验收',assumptions:[
    '零弦、单目标默认命中、空初始风库存','自身注入按本参考场景明确准入；无额外免疫','元素时钟不变速，更新在同刻来源事件之后','后继4000ms窗口是参考值']};
  await writeFile(resolve(root,'src/data/cnPlanningSupportedEHeavy.json'),JSON.stringify(input)+'\n');
  console.log(JSON.stringify({ownReceipts:observed.length,output:'src/data/cnPlanningSupportedEHeavy.json'}));
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
