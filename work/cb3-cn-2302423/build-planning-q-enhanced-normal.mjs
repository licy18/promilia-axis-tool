import {writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildQEnhancedNormalReferenceInput} from './build-special-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),input=await buildQEnhancedNormalReferenceInput(),c=input.cnCombatContract;
const temp=await mkdtemp(resolve(root,'work/visual-continuation/q-normal-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  let run=core.simulate(input);
  for(const [sourceActionId,actionId] of [['enhanced-a1','enhanced-a4'],['enhanced-a4','enhanced-a5']]) {
    const update=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.bridgeId.includes(`"${sourceActionId}"`)&&j.kind==='update-begin'&&j.timeMs%100===0);
    if(!update)throw new Error('No frame-aligned source continuation for enhanced normal');
    const ordinal=JSON.parse(update.bridgeId.slice('program-bridge:'.length))[1];
    c.automaticActionBridges.inputs.push({actionId:sourceActionId,ordinal,timeMs:update.timeMs});
    c.automaticActionBridges.successors.push({sourceActionId,actionId,durationMs:3600,skillLevel:1});
    run=core.simulate(input);
  }
  input.project.metadata={scope:'终结技后三次增强普攻输入参考，非完整循环验收',assumptions:[
    '零弦、初始能量100、静止默认命中','三次普攻按来源派生增强A1→A4→A5','共享世界20ms网格与显式实体顺序','两个独立尾段保留创建时属性，位移和世界销毁未验收']};
  await writeFile(resolve(root,'src/data/cnPlanningSupportedQNormal.json'),JSON.stringify(input)+'\n');
  console.log(JSON.stringify(run.compilation.scenario.actions.map(a=>({id:a.id,startMs:a.startMs,skillId:a.skillId}))));
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
