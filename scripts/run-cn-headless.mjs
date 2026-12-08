import {readFile,writeFile,mkdir,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';
import {tmpdir} from 'node:os';

const root=fileURLToPath(new URL('../',import.meta.url));
let bundleDirectory,bundlePath;
try {
  const {values}=parseArgs({options:{input:{type:'string'},out:{type:'string'},help:{type:'boolean'}}});
  if(values.help) console.log('用法：npm run client:simulate -- --input <input.json> --out <result.json>');
  else {
    if(!values.input||!values.out) throw new Error('必须提供 --input 和 --out');
    const inputPath=resolve(values.input),outputPath=resolve(values.out);
    if(inputPath.toLowerCase()===outputPath.toLowerCase()) throw new Error('输出不能覆盖输入文件');
    const envelope=JSON.parse((await readFile(inputPath,'utf8')).replace(/^\uFEFF/,''));
    if(envelope.gameData?.kind!=='cn-headless-source'||!envelope.project||!envelope.cnCombatContract)
      throw new Error('输入必须包含当前 CN gameData、project 和 cnCombatContract');
    bundleDirectory=await mkdtemp(resolve(tmpdir(),'azpr-cn-core-'));
    bundlePath=resolve(bundleDirectory,'core.mjs');
    await build({stdin:{resolveDir:root,contents:[
      'export {createCanonicalHeadlessCombatCore} from "./src/simulation/headless/canonicalHeadlessCombatCore.js";',
      'export {createCnResultReport} from "./scripts/client/cn-result-report.mjs";',
    ].join('\n')},outfile:bundlePath,
      bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
    const {createCanonicalHeadlessCombatCore,createCnResultReport}=await import(pathToFileURL(bundlePath).href);
    const core=createCanonicalHeadlessCombatCore({gameData:envelope.gameData});
    const result=core.simulate({project:envelope.project,cnCombatContract:envelope.cnCombatContract});
    await mkdir(dirname(outputPath),{recursive:true});
    await writeFile(outputPath,JSON.stringify(createCnResultReport(result,inputPath),null,2)+'\n','utf8');
    const cn=result.trace.cnCombat;
    console.log(JSON.stringify({output:outputPath,identity:cn.identity,
      damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0),
      unhandledActionEffects:cn.cnUnhandledActionEffects?.length??0,
      unhandledProgramOperations:cn.cnActionProgramRuns?.unhandled?.length??0,
      wholeCharacterAccepted:false},null,2));
  }
} catch(error) {
  console.error(error.stack??String(error));process.exitCode=1;
} finally {
  if(bundlePath) await unlink(bundlePath).catch(()=>{});
  if(bundleDirectory) await rmdir(bundleDirectory).catch(()=>{});
}
