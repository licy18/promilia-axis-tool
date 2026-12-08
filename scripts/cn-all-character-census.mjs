import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root='work/cn-all-characters';
const argument=(key,fallback)=>{const i=process.argv.indexOf(key);return i<0?fallback:process.argv[i+1];};
const sourceRoot=argument('--source',root+'/source-complete-fields');
const output=argument('--output',root+'/runtime-census-fields.json');
const selectedIds=argument('--skills','').split(',').filter(Boolean).map(Number);
const withBullets=process.argv.includes('--with-bullets');
await mkdir(root,{recursive:true});
await build({stdin:{contents:"export * from './src/simulation/headless/canonicalHeadlessCombatCore.js';\nexport * from './src/domain/cnCharacterSourceInput.js';",resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'esm',outfile:root+'/census-core.mjs',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},logLevel:'silent'});
const {createCanonicalHeadlessCombatCore,createCnCharacterSourceInput}=await import(pathToFileURL(resolve(root,'census-core.mjs')).href);
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const roster=await json(root+'/roster.json'),formulas=await json('work/cb3-cn-0306/source-contracts-2160028-v5/formulas.json');
const records=[];
for(const hero of roster.characters){
  if(selectedIds.length&&!hero.actions.some(a=>selectedIds.includes(a.skillId)))continue;
  const source=`${sourceRoot}/hero-${hero.characterId}`;
  const [bundle,programs,compressed]=await Promise.all([json(source+'/intake.json'),json(source+'/action-programs.json'),readFile(source+'/objects.jsonl.gz')]);
  const objects=gunzipSync(compressed).toString('utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
  const bulletGraph=withBullets?await json(source+'/bullet-graph.json'):undefined;
  for(const action of hero.actions){
    if(selectedIds.length&&!selectedIds.includes(action.skillId))continue;
    let row;
    try{
      const input=createCnCharacterSourceInput({bundle,programs,objects,formulas,roster,bulletGraph,actions:[{id:'probe',skillId:action.skillId,startMs:0}]});
      const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate({project:input.project,cnCombatContract:input.cnCombatContract});
      const cn=result.trace.cnCombat;
      const unhandled=cn.cnActionProgramRuns?.unhandled??[];
      const kinds={};for(const operation of unhandled){const type=operation.instruction?.behaviorType??operation.reason??'unclassified';kinds[type]=(kinds[type]??0)+1;}
      row={characterId:hero.characterId,name:hero.name,skillId:action.skillId,standardName:action.standardName,status:'executed-reference',
        lifecycles:cn.cnActionProgramRuns?.mainSkillLifecycles,damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0),
        unhandledKinds:kinds,unhandledTargetCount:cn.cnUnhandledTargetEffects?.length??0,unhandledOwnCount:cn.cnUnhandledActionEffects?.length??0,
        bulletSpawnCount:cn.cnActionProgramRuns?.spawns?.length??0,bulletUnhandledCount:cn.cnBulletRuns?.unhandled?.length??0,
        runtimeAccepted:false};
    }catch(error){row={characterId:hero.characterId,name:hero.name,skillId:action.skillId,standardName:action.standardName,status:'blocked',error:error.message,
      errorStack:error.stack?.split('\n').slice(0,7),errorDetails:error.details??null,runtimeAccepted:false};}
    records.push(row);console.log(JSON.stringify({characterId:row.characterId,skillId:row.skillId,status:row.status,error:row.error}));
    await writeFile(output,JSON.stringify({sourceSnapshotId:roster.sourceSnapshotId,sourceRoot,withBullets,expectedCharacters:roster.characters.length,
      expectedInputs:selectedIds.length||roster.summary.inputCount,selectedIds,records,wholeRosterAccepted:false},null,2)+'\n');
  }
}
