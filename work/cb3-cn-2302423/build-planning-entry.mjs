import {writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {buildEntryReferenceInput} from './build-entry-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),input=await buildEntryReferenceInput(0);
const temp=await mkdtemp(resolve(root,'work/visual-continuation/entry-bundle-')),entry=resolve(temp,'core.mjs');
try {
  await build({entryPoints:[resolve(root,'src/simulation/headless/canonicalHeadlessCombatCore.js')],outfile:entry,bundle:true,platform:'node',format:'esm',logLevel:'silent',alias:{'@':resolve(root,'src')},define:{'import.meta.env':'{}'}});
  const {createCanonicalHeadlessCombatCore}=await import(pathToFileURL(entry).href),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const own=core.simulate(input).trace.cnCombat.cnBulletRuns.ownEvents;
  input.cnCombatContract.automaticBulletOwnInjections={admissionById:Object.fromEntries(own.map(e=>[e.id,true]))};
  core.simulate(input);
  await writeFile(resolve(root,'src/data/cnPlanningSupportedEntry.json'),JSON.stringify(input)+'\n');
} finally {await unlink(entry).catch(()=>{});await rmdir(temp).catch(()=>{});}
