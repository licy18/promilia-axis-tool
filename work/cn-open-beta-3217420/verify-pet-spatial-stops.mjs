import assert from 'node:assert/strict';

export function verifyPetSpatialStops(report) {
  const proved=report.spatialProjections.filter(row=>row.trace.some(condition=>condition.type===4&&condition.passed===null)&&
    row.proof.sameTickMotionSwitchAfterChildEmission===true);
  const births=new Map(report.bulletSpawns.map(row=>[row.instanceId,row]));
  const ownCastIds=new Set(report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot<200)
    .map(row=>row.nativePetCastId));
  const ordinaryCasts=new Set();
  assert(proved.length>0,'需要实际经过条件尚未绑定且子弹已发出的回放');
  const samples=proved.map(row=>{
    const parent=births.get(row.bulletInstanceId),proof=row.proof;
    assert(parent?.bulletId===row.bulletId&&parent.bornTimeMs<row.timeMs);
    assert.deepEqual(row.pendingActionTypes,[4]);
    assert.equal(proof.lastTargetEventMs,row.timeMs);
    assert.equal(proof.knownStopMs,row.timeMs);
    assert(report.bulletStops.some(stop=>stop.bulletInstanceId===parent.instanceId&&stop.timeMs===row.timeMs));
    const children=[...births.values()].filter(birth=>birth.parentBulletInstanceId===parent.instanceId);
    assert.equal(children.length,proof.childSpawnCount);
    assert(children.every(child=>child.requestTimeMs===row.timeMs&&child.bornTimeMs===row.timeMs));
    const hits=report.deltas.filter(hit=>hit.trackKey==='enemyHpDamage'&&hit.sourceIdentity?.nativePetBulletInstanceId===parent.instanceId);
    assert(hits.length>0&&hits.every(hit=>hit.timeMs===row.timeMs&&hit.delta>0));
    for(const hit of hits)if(ownCastIds.has(hit.sourceIdentity.nativePetCastId))ordinaryCasts.add(hit.sourceIdentity.nativePetCastId);
    return {instanceId:parent.instanceId,projectile:row.bulletId,bornAt:parent.bornTimeMs,stoppedAt:row.timeMs,
      childProjectiles:children.map(child=>child.bulletId),hitElements:hits.map(hit=>hit.sourceIdentity.elementConfigId),
      damage:hits.reduce((sum,hit)=>sum+hit.delta,0)};
  });
  assert(ordinaryCasts.size>0,'共用普通技应在报告中有实际命中');
  return {samples,ordinaryCasts:[...ordinaryCasts]};
}
