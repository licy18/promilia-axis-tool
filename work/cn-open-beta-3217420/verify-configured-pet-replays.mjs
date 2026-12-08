import assert from 'node:assert/strict';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const stage=dirname(fileURLToPath(import.meta.url));
const [, , previousDirectory, candidateDirectory, ...args]=process.argv;
const read=async file=>JSON.parse(await readFile(join(stage,file),'utf8'));
const catalogue=await read('../../src/data/generated/cn3217420HeroPetCommandActions.json');
const matrix=await read('pet-batch-native-forms/pet-catalogue-acceptance.json');
const proofPrefix='--recipient-mask-proof=';
const expectedAdded=args.filter(value=>!value.startsWith(proofPrefix));
const proofFile=args.find(value=>value.startsWith(proofPrefix))?.slice(proofPrefix.length);
const proof=proofFile?await read(proofFile):null;
if(proof)assert(proof.complete&&proof.dataBuild===matrix.build);
const modes=['ordinary','signature','joint'];
const metrics=['damage','hits','healing','utility','recovery','heroSpGain','petSpGain'];
const diagnostics=new Set(['bullet-presentation-not-rendered','movement-trajectory-required',
  'spatial-predicate-unbound-branch-outcome-known','spatial-outcome-pending-combat-output-invariant']);
const sorted=values=>[...values].sort((a,b)=>a-b);

async function loadShards(directory){
  const pattern=/^pet-catalogue-current-replay-(\d+)-(\d+)\.json$/;
  const files=(await readdir(join(stage,directory))).filter(name=>pattern.test(name)).sort();
  assert(files.length>0,`没有回放分片 ${directory}`);
  const paths=files.map(name=>join(directory,name));
  const parts=await Promise.all(paths.map(read)),cases=new Map(),partIds=new Set();
  for(const [index,part] of parts.entries()){
    const [,partId,total]=pattern.exec(files[index]).map(Number);
    assert(total===files.length&&partId>=1&&partId<=total&&!partIds.has(partId),paths[index]);
    partIds.add(partId);
    assert(part.complete&&part.dataBuild===matrix.build,paths[index]);
    assert.deepEqual(part.cases.map(row=>row.petId),part.subjects,paths[index]);
    for(const row of part.cases){
      assert(!cases.has(row.petId),`重复回放 ${row.petId}`);
      cases.set(row.petId,row);
    }
  }
  assert(parts.every(part=>part.publicCompiled===cases.size),`回放目录覆盖数量不符 ${directory}`);
  return {cases,paths};
}

const [baseline,candidate]=await Promise.all([loadShards(previousDirectory),loadShards(candidateDirectory)]);
const ids=sorted(catalogue.pets.map(row=>row.id));
assert.deepEqual(sorted(candidate.cases.keys()),ids);
assert.deepEqual(sorted(matrix.accepted.map(row=>row.id)),ids);
assert([...baseline.cases.keys()].every(id=>candidate.cases.has(id)),'已验收奇波出现回退');
const added=ids.filter(id=>!baseline.cases.has(id));
if(expectedAdded.length)assert.deepEqual(added,sorted(expectedAdded.map(Number)));

const correctedRecipientFilters=[];
let numericDifferences=0;
for(const [petId,row] of candidate.cases)for(const mode of modes){
  const actual=row.results[mode],prior=baseline.cases.get(petId)?.results[mode],label=`${petId} ${mode}`;
  assert(!actual.error&&actual.pending===0&&actual.starts.length&&actual.effectKinds.every(kind=>diagnostics.has(kind)),label);
  const expired=actual.terrainDeployments?.length>0&&actual.terrainDeployments.every(root=>
    root.resolved&&root.receivers.length===0&&root.children.every(child=>child.stopCause==='lifetime'));
  assert([actual.hits,actual.healing,actual.recovery,actual.utility].some(value=>value>0)||expired,label);
  if(prior)for(const metric of metrics){
    if(actual[metric]===prior[metric])continue;
    const witness=proof?.cases.find(entry=>entry.petId===petId)?.results[mode];
    assert(metric==='utility'&&actual.utility<prior.utility&&witness,`${label} ${metric}: ${prior[metric]} → ${actual[metric]}`);
    for(const field of metrics)assert.equal(witness[field],actual[field],`${label} proof ${field}`);
    const rejected=(witness.recipientFilters??[]).filter(event=>event.kind==='bullet-element-recipient-filter'&&event.targetKind==='enemy');
    const applications=new Map();
    for(const event of rejected){
      const key=`${event.nativePetCastId}:${event.elementId}:${event.targetEntityId}`;
      if(!applications.has(key)||event.timeMs<applications.get(key).timeMs)applications.set(key,event);
    }
    assert.equal(applications.size,prior.utility-actual.utility,`${label} removed property applications`);
    const source=await read(`../../src/data/generated/cn-pet-sources/${catalogue.sourceSnapshotId}/pet-source-${petId}.json`);
    for(const event of applications.values()){
      const element=source.bulletGraph.elementSources.find(row=>row.data.fields.elementConfigId===event.elementId);
      const fields=element?.data.fields;
      // Block keeps one existing application despite repeated contacts.
      assert(element?.source.type==='ConfigTChangePropertyElementParams'&&fields.combineType.rawValue===5,`${label} source property`);
      const mask=BigInt(fields.affectedEntityTypeData);
      assert(mask!==0n&&(mask&16384n)===0n,`${label} source recipient mask`);
      correctedRecipientFilters.push({petId,mode,elementId:event.elementId,before:prior.utility,after:actual.utility,
        targetId:event.targetEntityId,mask:fields.affectedEntityTypeData,firstRejectedAtMs:event.timeMs,proof:proofFile});
    }
    numericDifferences++;
  }
}

const receipt={build:matrix.build,sourceSnapshotId:catalogue.sourceSnapshotId,accepted:ids.length,
  comparedPrior:baseline.cases.size,numericDifferences,correctedRecipientFilters,
  verifiedDistinctReplayCases:ids.length*modes.length,
  verifiedPetIds:ids,added,remainingWithSource:matrix.blocked.length,sourceGaps:matrix.sourceGaps,
  fullConfiguredReplays:candidate.paths};
await writeFile(join(stage,candidateDirectory,'replay-comparison.json'),JSON.stringify(receipt,null,2)+'\n','utf8');
console.log(JSON.stringify({accepted:receipt.accepted,comparedPrior:receipt.comparedPrior,numericDifferences:receipt.numericDifferences,correctedRecipientFilters,
  verifiedDistinctReplayCases:receipt.verifiedDistinctReplayCases,added,remainingWithSource:receipt.remainingWithSource}));
