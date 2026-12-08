import assert from 'node:assert/strict';
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import {build} from 'vite';

const stage=dirname(fileURLToPath(import.meta.url));
const [, , serviceFile, candidateName]=process.argv;
assert(/^[a-z][a-z0-9-]*\.json$/.test(serviceFile??'')&&/^[a-z][a-z0-9-]*$/.test(candidateName??''),
  '需要在当前验收目录指定活动服务回执与候选目录名称');
const previous=JSON.parse(await readFile(resolve(stage,serviceFile),'utf8'));
const roots=[previous.root,...previous.previousAssetFallbacks];
const outDir=resolve(stage,candidateName);
assert(!roots.includes(outDir),'候选目录需要独立于活动资源目录');

const results=await build({root:resolve(stage,'../..'),mode:'cn-boss-public-beta',build:{
  outDir,write:false,copyPublicDir:false,emptyOutDir:false,terserOptions:{maxWorkers:2},
}});
const assets={changedFiles:0,changedBytes:0,reusedFiles:0,reusedBytes:0};
for(const {output} of (Array.isArray(results)?results:[results]))for(const item of output){
  const buffer=Buffer.from(item.type==='chunk'?item.code:item.source);
  let reused=false;
  if(item.fileName.startsWith('assets/'))for(const root of roots){
    const old=resolve(root,item.fileName);
    const prior=await stat(old).catch(error=>{
      if(error.code==='ENOENT')return null;
      throw error;
    });
    if(!prior?.isFile())continue;
    reused=prior.size===buffer.length&&buffer.equals(await readFile(old));
    break;
  }
  if(reused){
    assets.reusedFiles++;
    assets.reusedBytes+=buffer.length;
    continue;
  }
  const file=resolve(outDir,item.fileName);
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,buffer);
  assets.changedFiles++;
  assets.changedBytes+=buffer.length;
}
const html=await readFile(resolve(outDir,'index.html'),'utf8');
const entry=html.match(/\/assets\/index-[^"]+\.js/)?.[0];
assert(entry,'候选预览缺少工作台入口');
const receipt={output:outDir,entry,previous:previous.root,...assets,sourceBuild:previous.build};
await writeFile(resolve(stage,`${candidateName}-build.json`),JSON.stringify(receipt,null,2)+'\n','utf8');
console.log(JSON.stringify(receipt));
