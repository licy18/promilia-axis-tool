import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildOrdinaryHeavyReferenceInput} from './build-ordinary-heavy-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),input=await buildOrdinaryHeavyReferenceInput(),c=input.cnCombatContract;
input.project.actions=input.project.actions.slice(0,1);input.project.time.durationMs=10000;
const temp=await mkdtemp(resolve(root,'work/visual-continuation/ordinary-heavy-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  for(let i=2;i<=3;i++) {
    c.automaticActionBridges.inputs.push({actionId:`ordinary-heavy-${i-1}`,routing:'active-cast-skill',skillEventType:3,inputType:2,timeMs:(i-1)*1400});
    c.automaticActionBridges.successors.push({sourceActionId:`ordinary-heavy-${i-1}`,actionId:`ordinary-heavy-${i}`,durationMs:4000,skillLevel:1});
  }
  const own=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(own.map(e=>[e.id,true]))};
  const request=core.simulate(input).trace.cnCombat.cnCounterTriggers.requests.find(r=>r.kind==='cast-skill');
  if(request?.sourceActionId!=='ordinary-heavy-3')throw new Error('Unexpected ordinary-heavy counter trigger');
  c.counterTriggers.successors=[{sourceActionId:request.sourceActionId,actionId:'burst',durationMs:4000,skillLevel:1}];
  const burst=c.automaticActionPrograms.templates.find(t=>t.program.formIndex===2).program;
  const buffOwn=burst.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010129));
  const index=buffOwn.ownElements.findIndex(e=>e.elementId===101010129);
  c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,
    admissionById:Object.fromEntries([0,1].map(n=>[`burst:start:${buffOwn.ordinal}:buff:${index}:persistent-mark:${n}`,true]))};
  const enhanced=JSON.parse(await readFile(resolve(root,'src/data/cnPlanningSupportedQNormalHeavy.json'),'utf8')).cnCombatContract;
  const followTemplates=enhanced.automaticActionPrograms.templates.filter(t=>[10101001,10101003,10101004,10101005,10101042].includes(t.skillId));
  const plainA5=followTemplates.find(t=>t.skillId===10101005&&t.program.formIndex===0);
  const lateHeavy=plainA5.program.instructions.find(i=>i.fields?.skillId===10101010&&i.fields.bridge?.rawValue===3&&
    i.fields.interruptBehavior?.rawValue===1&&i.startFrame>=100);
  if(!lateHeavy)throw new Error('Ordinary A5 late heavy restart source missing');
  plainA5.selectedOrdinals.push(lateHeavy.ordinal);
  c.automaticActionPrograms.templates.push(...followTemplates);c.actionLayerBindings.catalog.programs.push(...followTemplates.map(t=>t.program));
  const objects=[...new Map([...c.actionLayerBindings.objects,...enhanced.actionLayerBindings.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;c.counterTriggers.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
  const bulletIds=new Set(c.automaticBulletBirths.catalog.bullets.map(b=>b.bulletId));
  c.automaticBulletBirths.catalog.bullets.push(...enhanced.automaticBulletBirths.catalog.bullets.filter(b=>!bulletIds.has(b.bulletId)));
  c.automaticBulletBirths.templates.push(...enhanced.automaticBulletBirths.templates.filter(b=>!bulletIds.has(b.bulletId)));
  c.automaticBulletBirths.descendants=enhanced.automaticBulletBirths.descendants;
  c.independentPrograms=enhanced.independentPrograms;
  for(const key of ['automaticWindConsumption','automaticLightConsumption','automaticLightMarks','automaticLightAfterDamage'])c[key]=enhanced[key];
  c.automaticWindMarks.refundObserver=enhanced.automaticWindMarks.refundObserver;
  for(const [id,value] of Object.entries(enhanced.automaticWindMarks.admissionById))if(id.startsWith('A5:'))c.automaticWindMarks.admissionById[id]=value;
  Object.assign(c.automaticBulletOwnInjections.admissionById,enhanced.automaticBulletOwnInjections.admissionById);
  for(const key of ['skillRows','logicRows','levelRows']) {
    const identity=key==='skillRows'?'id':key==='logicRows'?'skillId':'id';
    c.automaticActionBridges.cooldownSources[key]=[...new Map([...c.automaticActionBridges.cooldownSources[key],...enhanced.automaticActionBridges.cooldownSources[key]].map(r=>[r[identity],r])).values()];
  }
  core.simulate(input);
  input.project.metadata.scope='普通重击三次真实窗口续接与自动爆发参考，非完整角色验收';
  await writeFile(resolve(root,'src/data/cnPlanningSupportedOrdinaryHeavy.json'),JSON.stringify(input)+'\n');
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
