import {build} from 'esbuild';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const repo=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const temporary=await mkdtemp(join(repo,'work/visual-continuation/dodge-input-builder-'));
const modulePath=join(temporary,'planning.mjs');
try {
  // Use the production planning adapter; do not handcraft a second input or
  // numerical model for CLI acceptance.
  const contents=`
    import template from './src/data/cnPlanningSupportedFreeInput.json';
    import {createCurrentCnPlanning,createCnPlanningActionDraft} from './src/domain/cnPlanningDraft';
    import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from './src/domain/cnPlanningCalculation';
    export default createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),template,teamSlots:[{characterId:101010}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,skillLevel:12},
      actions:[[10101014,0],[10101001,100]].map(([skillId,startMs],index)=>createCnPlanningActionDraft({id:'cli-dodge-'+index,skillId,startMs}))});
  `;
  const compiled=await build({stdin:{contents,resolveDir:repo,loader:'js'},bundle:true,write:false,platform:'node',format:'esm',
    logLevel:'silent',alias:{'@':join(repo,'src')},define:{'import.meta.env':'{}'}});
  if(compiled.outputFiles.length!==1)throw new Error('输入生成器输出不唯一');
  await writeFile(modulePath,compiled.outputFiles[0].contents);
  const input=(await import(pathToFileURL(modulePath).href)).default;
  const out=join(repo,'work/cb3-cn-2451868/dodge-cli-generated-input.json');
  await writeFile(out,JSON.stringify(input)+'\n','utf8');
  console.log(JSON.stringify({output:out,sourceSnapshotId:input.gameData.sourceSnapshot.id,
    rootSkillId:input.project.actions[0].skillId,inputs:input.cnCombatContract.sourceInputSequence.inputs}));
} finally {
  await unlink(modulePath).catch(()=>{});
  await rmdir(temporary).catch(()=>{});
}
