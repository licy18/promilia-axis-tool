import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const stage=dirname(fileURLToPath(import.meta.url));
const read=async path=>JSON.parse(await readFile(resolve(stage,path),'utf8'));
const previousDirectory='pet-batch-configured-192';
const candidateDirectory='pet-batch-configured-194';
const modes=['ordinary','signature','joint'];
const metrics=['damage','hits','healing','utility','recovery','heroSpGain','petSpGain'];
const diagnostics=new Set(['bullet-presentation-not-rendered','movement-trajectory-required',
  'spatial-predicate-unbound-branch-outcome-known','spatial-outcome-pending-combat-output-invariant']);
const added=[500043,500058];
const witnessFile='pet-bullet-consume-pack-witness.json';
const witness=await read(witnessFile);
assert.equal(witness.build,'3217420');
assert.deepEqual(witness.cases.map(row=>row.petId),[...added,500118]);
const samples=witness.cases.map(({petId,stackId,attempts})=>{
  const [empty,prepared]=attempts;
  assert(empty.prepareMark===false&&prepared.prepareMark===true);
  for(const state of attempts){
    assert(!state.error&&state.casts.length===1&&state.packs.length===1&&state.pending===0);
    assert(state.packs[0].hasExecutedTarget&&state.packs[0].nativePetBulletInstanceId);
  }
  assert(empty.packs[0].selectedCount===0&&empty.packs[0].consumedCount===0&&!empty.hits.length&&!empty.sp.length);
  const pack=prepared.packs[0];
  assert(pack.selectedElementId===stackId&&pack.selectedCount===1);
  const damage=prepared.hits.map(hit=>{
    assert.equal(hit.sourceIdentity.nativePetInstanceId,pack.nativePetInstanceId);
    assert.equal(hit.sourceIdentity.nativePetCastId,pack.nativePetCastId);
    return {kind:hit.kind,timeMs:hit.timeMs,damage:hit.enemyHpDamage};
  });
  const petSp=prepared.sp.reduce((sum,row)=>{
    assert(row.receiverKind==='pet'&&row.nativePetInstanceId===pack.nativePetInstanceId);
    return sum+row.applied;
  },0);
  return {petId,stackId,selected:pack.selectedCount,removed:pack.consumedCount,damage,petSp};
});
assert.deepEqual(samples.map(s=>s.removed),[0,1,1]);
assert.deepEqual(samples.map(s=>s.damage.map(d=>d.damage)),[[7],[11,3,3,3,3,3,3],[14,8]]);
assert(Math.abs(samples[0].petSp-.3)<1/65536&&samples[1].petSp===0&&samples[2].petSp===0);

const replayFiles=directory=>[1,2,3].map(i=>`${directory}/pet-catalogue-current-replay-${i}-3.json`);
const load=async(files,counts)=>{
  const parts=await Promise.all(files.map(read));
  for(const [index,row]of parts.entries()){
    assert(row.dataBuild==='3217420'&&row.complete&&row.cases.length===counts[index],files[index]);
    assert.deepEqual(row.cases.map(c=>c.petId),row.subjects);
  }
  return new Map(parts.flatMap(row=>row.cases.map(c=>[c.petId,c])));
};
const old=await load(replayFiles(previousDirectory),[64,64,64]);
const files=replayFiles(candidateDirectory);
const current=await load(files,[65,65,64]);
const matrix=await read('pet-batch-native-forms/pet-catalogue-acceptance.json');
const catalogue=await read('../../src/data/generated/cn3217420HeroPetCommandActions.json');
const expected=catalogue.pets.map(row=>row.id).sort((a,b)=>a-b);
assert.deepEqual([...current.keys()].sort((a,b)=>a-b),expected);
assert.deepEqual(matrix.accepted.map(row=>row.id).sort((a,b)=>a-b),expected);
assert.deepEqual(expected.filter(id=>!old.has(id)),added);
assert(old.size===192&&current.size===194&&matrix.blocked.length===22&&matrix.sourceGaps.length===3);
for(const [petId,row]of current)for(const mode of modes){
  const actual=row.results[mode],previous=old.get(petId)?.results[mode],label=`${petId} ${mode}`;
  assert(!actual.error&&actual.pending===0&&actual.starts.length&&actual.effectKinds.every(kind=>diagnostics.has(kind)),label);
  const expired=actual.terrainDeployments?.length>0&&actual.terrainDeployments.every(root=>
    root.resolved&&root.receivers.length===0&&root.children.every(child=>child.stopCause==='lifetime'));
  assert([actual.hits,actual.healing,actual.recovery,actual.utility].some(n=>n>0)||expired,label);
  if(previous)for(const metric of metrics)assert.equal(actual[metric],previous[metric],`${label} ${metric}`);
}
const comparison={build:matrix.build,sourceSnapshotId:catalogue.sourceSnapshotId,accepted:current.size,comparedPrior:old.size,
  numericDifferences:0,verifiedDistinctReplayCases:current.size*modes.length,verifiedPetIds:expected,added,
  remainingWithSource:matrix.blocked.length,sourceGaps:matrix.sourceGaps,fullConfiguredReplays:files,witness:witnessFile,samples};
await writeFile(resolve(stage,candidateDirectory,'replay-comparison.json'),JSON.stringify(comparison,null,2)+'\n','utf8');
console.log(JSON.stringify({accepted:comparison.accepted,cases:comparison.verifiedDistinctReplayCases,
  comparedPrior:comparison.comparedPrior,numericDifferences:0,remaining:comparison.remainingWithSource,
  markSamples:samples.map(s=>[s.petId,s.selected,s.removed,s.damage.length,s.petSp])}));
