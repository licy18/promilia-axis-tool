import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root='work/cn-all-characters';
const argument=(key,fallback)=>{const i=process.argv.indexOf(key);return i<0?fallback:process.argv[i+1];};
const output=argument('--output',root+'/normal-chain-census.json');
const selected=argument('--characters','').split(',').filter(Boolean).map(Number);
const firstPassiveStartup=process.argv.includes('--first-passive')?1:0;
const baselineFile=argument('--baseline-file','');
const rosterPath=argument('--roster','src/data/cnPlayablePlanningRoster.json');
const runtimeData=argument('--runtime-data','src/data/generated/cn-character-sources');
await build({stdin:{contents:[
  "export * from './src/features/workbench/cnPlanningWorkerRuntime.js';",
  "export * from './src/features/workbench/cnPlanningNormalChain.js';",
  "export * from './src/domain/cnPlanningDraft.js';",
  "export * from './src/domain/cnPlanningCalculation.js';",
  "export * from './src/domain/immutableRuntimeData.js';",
].join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:root+'/normal-chain-core.mjs',
  alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},logLevel:'silent',
  plugins:[{name:'planning-source-roster',setup(build){build.onResolve({filter:/cnPlayablePlanningRoster\.json$/},()=>({path:resolve(rosterPath)}));}}]});
const api=await import(pathToFileURL(resolve(root,'normal-chain-core.mjs')).href);
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const roster=await json(rosterPath),sources=new Map();
const baselineInput=baselineFile?await json(baselineFile):null;
if(baselineInput&&baselineInput.sourceSnapshotId!==roster.sourceSnapshotId)throw new Error('Census baseline belongs to a different source snapshot');
const runtime=api.createCnPlanningWorkerRuntime({loadTemplate:()=>json('src/data/cnPlanningSupportedFreeInput.json'),loadCharacterSource:async id=>{
  if(!sources.has(id))sources.set(id,api.createImmutableRuntimeSource(await json(`${runtimeData}/cnCharacterSource_${id}.json`),source=>[
    source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,source.roster,
  ]));return sources.get(id);
}});
const planning=api.createCurrentCnPlanning(),catalog=api.resolveCnPlanningSource(planning).catalog,records=[];
for(const hero of roster.characters){
  if(selected.length&&!selected.includes(hero.characterId))continue;
  const definition=api.getCnPlanningNormalChain(catalog,hero.characterId);
  const options={planning,actions:[],teamSlots:[{characterId:hero.characterId}],baseline:{...api.CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,firstPassiveStartup,
    ...baselineInput?.baseline,...baselineInput?.byCharacter?.[hero.characterId]},
    normalChain:{characterId:hero.characterId,startMs:0,ids:Array.from({length:definition.maxInputs},(_,i)=>`normal-${hero.characterId}-${i}`)}};
  const started=performance.now();
  const result=await runtime({id:hero.characterId,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options});
  const row={characterId:hero.characterId,name:hero.name,ok:result.ok,error:result.error,ms:performance.now()-started,
    inputTimes:result.report?.normalChainPlan?.actions.map(action=>action.startMs),actualSkills:result.report?.actions.map(action=>action.skillId),
    pendingDamageCount:result.report?.pendingDamageActions?.length??0,spatialProjectionCount:result.report?.spatialProjections?.length??0,
    wholeCharacterAccepted:false};
  records.push(row);console.log(JSON.stringify(row));
  await writeFile(output,JSON.stringify({sourceSnapshotId:roster.sourceSnapshotId,firstPassiveStartup,...(baselineFile?{baselineFile}:{}),records,wholeRosterAccepted:false},null,2)+'\n');
}
