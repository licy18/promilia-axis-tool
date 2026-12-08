import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const stage=dirname(fileURLToPath(import.meta.url));
const read=async path=>JSON.parse(await readFile(resolve(stage,path),'utf8'));
const write=(path,value)=>writeFile(resolve(stage,path),JSON.stringify(value,null,2)+'\n');
const previousDirectory='pet-batch-configured-189';
const candidateDirectory='pet-batch-configured-192';
const modes=['ordinary','signature','joint'];
const settledMetrics=['damage','hits','healing','utility','recovery','heroSpGain','petSpGain'];
const diagnostics=new Set(['bullet-presentation-not-rendered','movement-trajectory-required',
  'spatial-predicate-unbound-branch-outcome-known','spatial-outcome-pending-combat-output-invariant']);
const added=[500419,500420,500421];
const matrix=await read('pet-batch-native-forms/pet-catalogue-acceptance.json');
const catalogue=await read('../../src/data/generated/cn3217420HeroPetCommandActions.json');
const witnessFile='pet-batch-native-forms/pet-batch-retry-terrain-seed-resolved-1-1.json';
const witness=await read(witnessFile);
assert(witness.dataBuild==='3217420'&&witness.complete);
assert.deepEqual(witness.cases.map(row=>row.petId),added);
const replayFiles=(directory,pattern)=>[1,2,3].map(i=>`${directory}/pet-catalogue-current-replay-${pattern}${i}-3.json`);
const load=async(files,expectedCounts)=>{
  const shards=await Promise.all(files.map(read));
  for(const [index,row]of shards.entries()){
    assert(row.dataBuild==='3217420'&&row.complete&&row.cases.length===expectedCounts[index],files[index]);
    assert.deepEqual(row.cases.map(c=>c.petId),row.subjects);
  }
  return new Map(shards.flatMap(row=>row.cases.map(c=>[c.petId,c])));
};
const previous=await load(replayFiles(previousDirectory,'verified-'),[63,63,63]);
const candidateFiles=replayFiles(candidateDirectory,'');
const candidate=await load(candidateFiles,[64,64,64]);
const expectedIds=catalogue.pets.map(row=>row.id).sort((a,b)=>a-b);
assert.deepEqual([...candidate.keys()].sort((a,b)=>a-b),expectedIds);
assert.deepEqual(matrix.accepted.map(row=>row.id).sort((a,b)=>a-b),expectedIds);
assert.deepEqual(expectedIds.filter(id=>!previous.has(id)),added);
assert(previous.size===189&&candidate.size===192&&matrix.blocked.length===24&&matrix.sourceGaps.length===3);

for(const [petId,row]of candidate){
  for(const mode of modes){
    const current=row.results[mode],label=`${petId} ${mode}`;
    assert(!current.error&&current.pending===0&&current.starts.length>0&&current.effectKinds.every(kind=>diagnostics.has(kind)),label);
    const expired=current.terrainDeployments?.length>0&&current.terrainDeployments.every(root=>
      root.resolved&&root.receivers.length===0&&root.children.every(child=>child.stopCause==='lifetime'));
    assert([current.hits,current.healing,current.recovery,current.utility].some(n=>n>0)||expired,label);
    const prior=previous.get(petId)?.results[mode];
    if(prior)for(const key of settledMetrics)assert.equal(current[key],prior[key],`${label} ${key}`);
  }
}

const signatureSamples=witness.cases.map(row=>{
  const sig=row.results.signature,actual=candidate.get(row.petId).results.signature;
  assert.deepEqual(actual.terrainDeployments,sig.terrainDeployments);
  assert.equal(actual.heroSpGain,sig.heroSpGain);
  return {petId:row.petId,terrainImpacts:sig.terrainDeployments.length,
    observedMs:actual.observedMs,healing:sig.healingTargets.filter(event=>event.nativePetHealingCastId?.includes(':command:206'))
      .reduce((sum,event)=>sum+event.appliedHealing,0),heroSp:sig.heroSpGain,
    descendantStops:sig.terrainDeployments.flatMap(root=>root.children.map(child=>child.stoppedAtMs))};
});
assert.deepEqual(signatureSamples.map(s=>[s.terrainImpacts,s.healing,s.heroSp]),[[1,84,2],[3,48,2],[5,0,0]]);
const comparison={build:matrix.build,sourceSnapshotId:catalogue.sourceSnapshotId,accepted:candidate.size,comparedPrior:previous.size,
  numericDifferences:0,verifiedDistinctReplayCases:candidate.size*modes.length,verifiedPetIds:expectedIds,
  added,remainingWithSource:matrix.blocked.length,sourceGaps:matrix.sourceGaps,
  fullConfiguredReplays:candidateFiles,witness:witnessFile,signatureSamples};
await write(`${candidateDirectory}/replay-comparison.json`,comparison);
console.log(JSON.stringify({accepted:comparison.accepted,cases:comparison.verifiedDistinctReplayCases,
  comparedPrior:comparison.comparedPrior,numericDifferences:0,remaining:comparison.remainingWithSource,signatureSamples}));
