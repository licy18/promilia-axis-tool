import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root='work/cn-all-characters';
const argument=(key,fallback)=>{const i=process.argv.indexOf(key);return i<0?fallback:process.argv[i+1];};
const output=argument('--output',`${root}/planning-runtime-census.json`);
const ids=argument('--characters','').split(',').filter(Boolean).map(Number);
const skillIds=argument('--skills','').split(',').filter(Boolean).map(Number);
const nativePanel=process.argv.includes('--native-panel')?1:0;
const firstPassiveStartup=process.argv.includes('--first-passive')?1:0;
const baselineFile=argument('--baseline-file','');
const rosterPath=argument('--roster','src/data/cnPlayablePlanningRoster.json');
const runtimeData=argument('--runtime-data','src/data/generated/cn-character-sources');
await mkdir(root,{recursive:true});
await build({stdin:{contents:[
  "export * from './src/features/workbench/cnPlanningWorkerRuntime.js';",
  "export * from './src/domain/cnPlanningDraft.js';",
  "export * from './src/domain/cnPlanningCalculation.js';",
  "export * from './src/domain/immutableRuntimeData.js';",
].join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:`${root}/planning-census-core.mjs`,
  alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},logLevel:'silent',
  plugins:[{name:'planning-source-roster',setup(build){build.onResolve({filter:/cnPlayablePlanningRoster\.json$/},()=>({path:resolve(rosterPath)}));}}]});
const api=await import(pathToFileURL(resolve(`${root}/planning-census-core.mjs`)).href);
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const roster=await json(rosterPath),sources=new Map(),records=[];
const baselineInput=baselineFile?await json(baselineFile):null;
if(baselineInput&&baselineInput.sourceSnapshotId!==roster.sourceSnapshotId)throw new Error('Census baseline belongs to a different source snapshot');
const runtime=api.createCnPlanningWorkerRuntime({loadTemplate:()=>json('src/data/cnPlanningSupportedFreeInput.json'),loadCharacterSource:async id=>{
  if(!sources.has(id))sources.set(id,api.createImmutableRuntimeSource(await json(`${runtimeData}/cnCharacterSource_${id}.json`),source=>[
    source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,source.roster,
  ]));return sources.get(id);
}});
const planning=api.createCurrentCnPlanning(),catalog=api.resolveCnPlanningSource(planning).catalog;
for(const hero of roster.characters){
  if(ids.length&&!ids.includes(hero.characterId))continue;
  for(const action of hero.actions){
    if(skillIds.length&&!skillIds.includes(action.skillId))continue;
    const draft=api.createCnPlanningActionDraft({catalog,id:'probe',characterId:hero.characterId,skillId:action.skillId,startMs:0});
    const options={planning,actions:[draft],teamSlots:[{characterId:hero.characterId}],baseline:{...api.CN_PLANNING_REFERENCE_BASELINE,nativePanel,firstPassiveStartup,initialEnergy:100,
      ...baselineInput?.baseline,...baselineInput?.byCharacter?.[hero.characterId]}};
    const result=await runtime({id:`${hero.characterId}:${action.skillId}`,kind:'cn-planning',resultMode:'full',bossScope:true,options});
    const report=result.report,unhandled=report?.unhandled??{},operations={};
    for(const item of unhandled.programOperations??[]){const type=item.instruction?.behaviorType??item.kind??'unclassified';operations[type]=(operations[type]??0)+1;}
    const row={characterId:hero.characterId,name:hero.name,skillId:action.skillId,standardName:action.standardName,
      status:result.ok?'executed-reference':'blocked',error:result.error,ms:result.performance?.totalMs,
      totals:report?.totals,actualSkills:report?.actions.map(action=>action.skillId),unhandledOperations:operations,
      firstPassiveStartupCount:report?.passiveStartup?.length??0,
      pendingDamageCount:report?.pendingDamageActions?.length??0,spatialProjectionCount:report?.spatialProjections?.length??0,
      unhandledCounts:Object.fromEntries(Object.entries(unhandled).map(([key,items])=>[key,items.length])),
      runtimeAccepted:false};
    if(options.baseline.nativeLoadout){const panel=report?.cultivationAttributes?.find(actor=>actor.characterId===hero.characterId)?.loadout??report?.cultivationAttributes?.[0]?.loadout;
      row.loadout={complete:panel?.complete??false,equipmentIds:panel?.equipment?.items.map(item=>item.item.id)??[],
        soulessenceId:panel?.soulessence?.item.id??null,triggerEventCount:report?.effects.equipment?.length??0};}
    records.push(row);console.log(JSON.stringify({characterId:row.characterId,skillId:row.skillId,status:row.status,error:row.error}));
    await writeFile(output,JSON.stringify({sourceSnapshotId:roster.sourceSnapshotId,interface:'cn-planning-worker-full',nativePanel,firstPassiveStartup,
      ...(baselineFile?{baselineFile}:{}),records,wholeRosterAccepted:false},null,2)+'\n');
  }
}
