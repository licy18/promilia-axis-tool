import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const repo=resolve(fileURLToPath(new URL('../..',import.meta.url))),output=resolve(fileURLToPath(new URL('.',import.meta.url)));
const temp=await mkdtemp(resolve(output,'cli-binding-')),entry=resolve(temp,'binding.mjs');
try {
  await build({stdin:{contents:`export {createCurrentCnPlanning,createCnPlanningActionDraft} from './src/domain/cnPlanningDraft.js';
    export {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from './src/domain/cnPlanningCalculation.js';`,
    resolveDir:repo,sourcefile:'cli-source-binding.js',loader:'js'},outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',
    alias:{'@':resolve(repo,'src')},define:{'import.meta.env':'{}'}});
  const api=await import(pathToFileURL(entry).href),template=JSON.parse(await readFile(resolve(repo,'src/data/cnPlanningSupportedFreeInput.json'),'utf8'));
  const input=api.createCnPlanningCalculationInput({planning:api.createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,inputPolicy:'source-windows',
    baseline:{...api.CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[[10101012,0],[10101013,20]].map(([skillId,startMs],i)=>api.createCnPlanningActionDraft({id:`cli-current-${i}`,skillId,startMs}))});
  await writeFile(resolve(output,'current-cli-input.json'),JSON.stringify(input)+'\n','utf8');
  console.log(JSON.stringify({input:resolve(output,'current-cli-input.json'),source:input.gameData.sourceSnapshot.id}));
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
