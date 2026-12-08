import assert from 'node:assert/strict';
import {copyFile, readdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const directory=dirname(fileURLToPath(import.meta.url));
const stage=resolve(directory,process.argv[2]??'pet-batch-current');
const repo=resolve(directory,'../..');
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const sourceReport=await read(resolve(stage,'pet-source-report.json'));
const knownFixedSceneDiagnostics=new Set([
  'bullet-presentation-not-rendered',
  'movement-trajectory-required',
  'spatial-predicate-unbound-branch-outcome-known',
  'spatial-outcome-pending-combat-output-invariant',
]);
assert.equal(sourceReport.dataBuild,'3217420');

const receipts=new Map();
const files=await readdir(stage);
for(const file of files.filter(name=>/^pet-batch-public-replay-\d+-\d+\.json$/.test(name))){
  const receipt=await read(resolve(stage,file));
  assert.equal(receipt.dataBuild,sourceReport.dataBuild);
  if(receipt.complete===false)continue;
  const [,part,total]=/^pet-batch-public-replay-(\d+)-(\d+)\.json$/.exec(file).map(Number);
  const expected=sourceReport.exported.filter(row=>row.publicIdentity).filter((_,index)=>index%total===part-1).map(row=>row.petId);
  assert.deepEqual(receipt.cases.map(row=>row.petId),receipt.subjects??expected);
  for(const row of receipt.cases){
    assert(!receipts.has(row.petId),`奇波 ${row.petId} 的已完成回放重复`);
    receipts.set(row.petId,row);
  }
}
const retries=process.argv.filter(value=>value.startsWith('--retry=')).map(value=>value.slice('--retry='.length));
for(const retry of retries){
  assert(/^[a-z0-9-]+$/.test(retry));
  const reconsidered=new Set();
  const pattern=new RegExp(`^pet-batch-retry-${retry}-\\d+-\\d+\\.json$`);
  for(const file of files.filter(name=>pattern.test(name))){
    const receipt=await read(resolve(stage,file));
    if(receipt.complete!==true)continue;
    assert.equal(receipt.dataBuild,sourceReport.dataBuild);
    assert.deepEqual(receipt.cases.map(row=>row.petId),receipt.subjects);
    for(const row of receipt.cases){
      assert(!reconsidered.has(row.petId),`奇波 ${row.petId} 的补测回执重复`);
      reconsidered.add(row.petId);
      receipts.set(row.petId,row);
    }
  }
}

const accepted=[],blocked=[],effectGroups=new Map();
for(const row of sourceReport.exported.filter(row=>row.publicIdentity)){
  const {petId}=row,receipt=receipts.get(petId);
  const issues=[];
  assert(Number.isSafeInteger(petId)&&row.file===`pet-source-${petId}.json`);
  if(!receipt)issues.push('完整固定 Boss 回放待完成');
  const source=await read(resolve(stage,row.file));
  for(const kind of ['ordinary','signature','joint']){
    const replay=receipt?.results[kind];
    if(!replay){if(receipt)issues.push(`${kind} 缺少回放`);continue;}
    const terrainExpired=kind==='signature'&&replay.terrainDeployments?.length&&replay.terrainDeployments.every(row=>
      row.resolved&&row.receivers.length===0&&row.children.every(child=>child.stopCause==='lifetime'));
    if(replay.error)issues.push(`${kind} ${replay.error}`);
    else if(!replay.starts.length||replay.hits<=0&&replay.healing<=0&&!(replay.recovery>0)&&!(replay.utility>0)&&!terrainExpired)
      issues.push(`${kind} 缺少实际结算`);
    if(replay.pending>0)issues.push(`${kind} 待结算 ${replay.pending}`);
    for(const effect of replay.effectKinds??[]){
      if(!knownFixedSceneDiagnostics.has(effect))issues.push(`${kind} ${effect??'未知效果来源'}`);
    }
  }
  if(source.unresolvedAncillarySkills?.length)issues.push(`当前原表缺附加技能 ${source.unresolvedAncillarySkills.join('、')}`);
  if(source.alternateForms?.length){
    const replay=receipt?.results.forms;
    if(replay?.error)issues.push(`forms ${replay.error}`);
    else if(!(replay?.alternateHits>0||replay?.alternateHealing>0||replay?.alternateRecovery>0||replay?.alternateUtility>0))issues.push('非默认形态缺少实际结算');
    else if(replay.pending>0||replay.effectKinds.some(effect=>!knownFixedSceneDiagnostics.has(effect)))
      issues.push('非默认形态仍有结算缺项');
  }
  const signature=receipt?.results.signature;
  // Earlier batch receipts declare a 100 SP start. A successful command requires
  // that value both to be within the source cap and to fill the gauge.
  const maxSp=receipt?.maxSp??signature?.maxSp??(signature?.starts?.length?100:null);
  if(!Number.isFinite(maxSp)||maxSp<=0)issues.push('初始能量上限待核对');
  if(issues.length){
    blocked.push({id:petId,name:source.pet.name,issues});
    const objects=[...source.objects,...(source.bulletGraph?.elementSources??[])];
    const effects=new Set(Object.values(receipt?.results??{}).flatMap(replay=>replay.effectSources??[]));
    for(const line of effects){
      const [type,key,reason]=line.split(' / ');
      const definition=objects.find(row=>row.source.type===type&&
        (`${row.source.assetPath}|${row.source.localId}`===key||String(row.data.fields.elementConfigId)===key));
      if(!definition)continue;
      const f=definition.data.fields;
      const shape=type==='ConfigTTriggerElementParams'?{triggerType:f.triggerType?.rawValue,triggerParam1:f.triggerParam1,
        triggerTargetType:f.triggerTargetType?.rawValue,
        effectTypes:[...(f.zeroEffectList??[]),...(f.triggerEffectList??[]),...(f.finishEffectList??[])].map(row=>row.fields.effectType?.rawValue)}:
        type==='ConfigTChangePropertyElementParams'?{attributeId:f.attributeID?.rawValue,checkType:f.checkType?.rawValue,
          calculateType:f.calculateType?.rawValue,clearType:f.clearType?.rawValue}:{};
      const classification={type,reason,...shape},identity=JSON.stringify(classification);
      if(!effectGroups.has(identity))effectGroups.set(identity,{...classification,petIds:new Set(),elementIds:new Set()});
      const group=effectGroups.get(identity);
      group.petIds.add(petId);group.elementIds.add(f.elementConfigId);
    }
  }else accepted.push({id:petId,name:source.pet.name,initialLevel:1,maxLevel:source.pet.maxLevel,maxSp,jointStrike:true});
}

const report={build:sourceReport.dataBuild,compiled:accepted.length+blocked.length,accepted,blocked,
  sourceGaps:sourceReport.uncompiled.filter(row=>row.publicIdentity),
  unresolvedEffectGroups:[...effectGroups.values()].sort((a,b)=>b.petIds.size-a.petIds.size)
    .map(group=>({...group,petIds:[...group.petIds],elementIds:[...group.elementIds]}))};
if(process.argv.includes('--dry-run')){
  const current=await read(resolve(stage,'pet-catalogue-acceptance.json'));
  const previousIds=new Set(current.accepted.map(row=>row.id)),nextIds=new Set(accepted.map(row=>row.id));
  console.log(JSON.stringify({build:report.build,compiled:report.compiled,accepted:nextIds.size,
    added:[...nextIds].filter(id=>!previousIds.has(id)),removed:[...previousIds].filter(id=>!nextIds.has(id)),
    blocked:blocked.length,sourceGaps:report.sourceGaps.length}));
  process.exit(0);
}
await writeFile(resolve(stage,'pet-catalogue-acceptance.json'),JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--apply')){
  const cataloguePath=resolve(repo,'src/data/generated/cn3217420HeroPetCommandActions.json');
  const destination=resolve(repo,'src/data/generated/cn-pet-sources/cn-pc-3217420-planning');
  const catalogue=await read(cataloguePath),byId=new Map(catalogue.pets.map(pet=>[pet.id,pet]));
  assert.equal(catalogue.sourceSnapshotId,'cn-pc-3217420-planning');
  for(const pet of accepted){
    const existing=byId.get(pet.id);
    if(!existing){
      const file=`pet-source-${pet.id}.json`;
      await copyFile(resolve(stage,file),resolve(destination,file));
    }
    byId.set(pet.id,{...pet,...existing});
  }
  catalogue.pets=[...byId.values()].sort((left,right)=>left.id-right.id);
  await writeFile(cataloguePath,JSON.stringify(catalogue)+'\n');
  report.workbenchPets=catalogue.pets.length;
}
console.log(JSON.stringify({build:report.build,compiled:report.compiled,accepted:accepted.length,blocked:blocked.length,
  sourceGaps:report.sourceGaps.length,workbenchPets:report.workbenchPets}));
