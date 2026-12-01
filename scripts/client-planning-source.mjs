import {readFile,writeFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const corePackages=['raw_base_package','raw_streaming_package','raw_nostreaming_package','default_package'];
const containers=['_azurconfig_','_sodata_','vstring_vstring','newtablemmap'];

export function buildPlanningSourceProfile({probe,decoded,baseline,sourceDirectory}) {
  const builds=[...new Set(decoded?.records?.map(r=>r.build))];
  if(probe?.issues?.length!==0||builds.length!==1||typeof builds[0]!=='string'||!/^\d+$/.test(builds[0])||
      decoded.comparisonBaseline!==baseline.dataBuild||decoded.records.length!==containers.length||
      containers.some(term=>decoded.records.filter(r=>r.logicalName.includes(term)).length!==1)||
      decoded.records.some(r=>r[`sameDecodedBytesAs${baseline.dataBuild}`]!==true||!Number.isSafeInteger(r.decodedBytes)||r.decodedBytes<=0))
    throw new Error('核心容器来源缺失或内容已变化，需要重新解析相应依赖，不能复用旧计算内容');
  const packages=Object.fromEntries(corePackages.map(name=>{
    const rows=probe.packages.filter(p=>p.name===name&&p.status==='indexed');
    if(rows.length!==1||typeof rows[0].build!=='string'||!/^\d+$/.test(rows[0].build))throw new Error('客户端分包版本缺失或歧义');
    return [name,rows[0].build];
  }));
  if(corePackages.slice(0,3).some(name=>packages[name]!==builds[0]))throw new Error('解码与原始数据包版本不一致');
  return {id:`cn-pc-${builds[0]}-planning`,rulesetId:baseline.rulesetId,dataBuild:builds[0],mechanicsBuild:baseline.mechanicsBuild,
    packageBuilds:packages,templateSourceSnapshotId:baseline.sourceSnapshotId,
    fixturePath:`${sourceDirectory}/decoded/report.json`,
    evidence:[`${sourceDirectory}/probe/probe.json`,`${sourceDirectory}/decoded/report.json`],
    observedPackageBuilds:Object.fromEntries(probe.packages.map(p=>[p.name,p.build])),
    contentReuse:{baselineSnapshotId:baseline.sourceSnapshotId,baselineDataBuild:baseline.dataBuild,policy:'decoded-containers-byte-identical',
      containers:decoded.records.map(r=>({logicalName:r.logicalName,decodedBytes:r.decodedBytes})),
      scope:'四个核心容器内容一致；业务脚本和其他Unity资源不在此复用声明内'}};
}

async function main() {
  const repo=resolve(fileURLToPath(new URL('..',import.meta.url))),source=resolve(process.argv[2]??'work/cb3-cn-2451868');
  const directory=relative(repo,source).replaceAll('\\','/');
  if(directory.startsWith('../')||directory==='..')throw new Error('来源报告必须在当前工作区中');
  const read=async p=>JSON.parse(await readFile(p,'utf8'));
  const baseline=await read(resolve(repo,'src/data/cn2302423PlanningCatalog.json'));
  const [probe,decoded]=await Promise.all([read(resolve(source,'probe/probe.json')),read(resolve(source,'decoded/report.json'))]);
  const next=buildPlanningSourceProfile({probe,decoded,baseline,sourceDirectory:directory});
  const target=resolve(repo,'src/data/cnPlanningSourceProfiles.json');
  let prior;try{prior=await read(target);}catch(error){if(error.code!=='ENOENT')throw error;}
  const base={id:baseline.sourceSnapshotId,rulesetId:baseline.rulesetId,dataBuild:baseline.dataBuild,mechanicsBuild:baseline.mechanicsBuild,
    packageBuilds:baseline.packageBuilds,templateSourceSnapshotId:baseline.sourceSnapshotId,fixturePath:baseline.fixturePath,
    evidence:['work/cb3-cn-2302423/decoded/report.json','work/cb3-cn-2302423/table-row-diff.json']};
  const profiles=new Map((prior?.profiles??[base]).map(p=>[p.id,p]));profiles.set(base.id,base);profiles.set(next.id,next);
  await writeFile(target,JSON.stringify({schemaVersion:1,currentSnapshotId:next.id,profiles:[...profiles.values()]},null,2)+'\n','utf8');
  console.log(JSON.stringify({currentSnapshotId:next.id,packageBuilds:next.packageBuilds,contentReuse:next.contentReuse.policy}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
