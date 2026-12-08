import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory=path.dirname(fileURLToPath(import.meta.url));
const rootIndex=process.argv.indexOf('--root');
const root=rootIndex<0?path.join(directory,'web'):path.resolve(process.argv[rootIndex+1]??'');
const fallbackRoots=process.argv.flatMap((value,index)=>value==='--fallback-root'&&process.argv[index+1]?[path.resolve(process.argv[index+1])]:[]);
const portIndex=process.argv.indexOf('--port');
const port=portIndex<0?5186:Number(process.argv[portIndex+1]);
if(!Number.isSafeInteger(port)||port<1||port>65535)throw new Error('端口必须为 1 至 65535 的整数');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg',
  '.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff'};
const server=createServer(async(req,res)=>{
  try {
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
    const url=new URL(req.url,'http://127.0.0.1');
    let pathname=decodeURIComponent(url.pathname);
    if(pathname.includes('\0')||pathname.includes('\\')){res.writeHead(400);res.end();return;}
    if(pathname==='/')pathname='/index.html';
    let target,info;
    const candidates=pathname.startsWith('/assets/')?[root,...fallbackRoots]:[root];
    for(const base of candidates){
      const candidate=path.resolve(base,'.'+pathname),relative=path.relative(base,candidate);
      if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403);res.end();return;}
      try{const item=await stat(candidate);if(item.isFile()){target=candidate;info=item;break;}}
      catch(error){if(!['ENOENT','ENOTDIR'].includes(error.code))throw error;}
    }
    if(!info){res.writeHead(404);res.end();return;}
    const extension=path.extname(target).toLowerCase();
    const gzip=info.size>16384&&['.html','.js','.json','.css','.svg'].includes(extension)&&/\bgzip\b/.test(req.headers['accept-encoding']??'');
    const headers={'Content-Type':types[extension]??'application/octet-stream','Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff',Vary:'Accept-Encoding'};
    if(gzip)headers['Content-Encoding']='gzip';else headers['Content-Length']=info.size;
    res.writeHead(200,headers);
    if(req.method==='HEAD'){res.end();return;}
    if(gzip)await pipeline(createReadStream(target),createGzip(),res);else await pipeline(createReadStream(target),res);
  }catch(error){
    if(res.headersSent){res.destroy();return;}
    res.writeHead(['ENOENT','ENOTDIR'].includes(error.code)?404:400);res.end('资源不存在或请求无效');
  }
});
server.on('error',error=>{console.error(`网页服务启动失败：${error.message}`);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`小玉固定 Boss 验收版：http://127.0.0.1:${port}/#/workbench`));
