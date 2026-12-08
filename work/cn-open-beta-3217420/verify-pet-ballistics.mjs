import assert from 'node:assert/strict';

export function verifyPetBallistics(report){
  const starts=new Map(report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.formIndex===1)
    .map(row=>[row.nativePetCastId,row]));
  const births=new Map(report.bulletSpawns.map(row=>[row.instanceId,row]));
  const poses=new Map(report.bulletPoses.map(row=>[row.bulletInstanceId,row]));
  const emissions=new Map(report.bulletEmissions.map(row=>[row.id,row.shooterEmission]));
  const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.elementConfigId===50802902&&row.delta>0);
  const castIds=new Set();
  assert(hits.length>0,'延迟派生的原生伤害叶应实际结算');
  const samples=hits.map(hit=>{
    const owner=starts.get(hit.sourceIdentity.nativePetCastId);
    const end=births.get(hit.sourceIdentity.nativePetBulletInstanceId);
    const shell=births.get(end?.parentBulletInstanceId),ring=births.get(shell?.parentBulletInstanceId),root=births.get(ring?.parentBulletInstanceId);
    assert(owner&&end?.bulletId===50802807&&shell?.bulletId===50802805&&[50802802,50802803,50802804].includes(ring?.bulletId)&&root?.bulletId===50802801);
    assert([root,ring,shell,end].every(birth=>birth.poseBindingPending===false&&poses.has(birth.instanceId)));
    assert(root.bornTimeMs>owner.timeMs&&root.bornTimeMs<ring.bornTimeMs&&ring.bornTimeMs<shell.bornTimeMs);
    const stop=report.bulletStops.find(row=>row.bulletInstanceId===shell.instanceId);
    assert(end.bornTimeMs-shell.bornTimeMs>=2300&&end.bornTimeMs<=stop?.timeMs&&hit.timeMs>=end.bornTimeMs);
    assert(end.scenarioPolicy.contactBasis==='assumed-overlap-with-native-repeat-admission');
    const draw=emissions.get(ring.id)?.ring,ringPose=poses.get(ring.instanceId),point=ringPose.targetPoint.position;
    const localRadius=Math.hypot(draw?.localPoint?.x,draw?.localPoint?.y);
    const emittedRadius=Math.hypot(ringPose.position.x-point.x,ringPose.position.z-point.z);
    assert(draw?.policy==='seeded-per-emitter-local-ring-reference'&&Math.abs(localRadius-emittedRadius)<.001);
    assert(poses.get(root.instanceId).launchRoot?.boneName==='Spell');
    const queries=report.bulletSpatialConditions.filter(row=>row.bulletInstanceId===shell.instanceId&&row.type===4);
    assert(queries.length>0&&queries.every(row=>row.policy==='source-fixed-boss-registered-capsule-ray'&&row.maxDistance===6.5));
    const checks=report.bulletControllerContacts.filter(row=>row.bulletInstanceId===shell.instanceId);
    assert(checks.length>1&&checks[0].initialLogic&&checks.every(row=>row.targetBodyEnemyId===311004&&row.contacts.length===0));
    const change=report.bulletMovementChanges.find(row=>row.bulletInstanceId===shell.instanceId&&row.speedAtChange.value===0);
    assert(change?.referenceState&&change.timeMs<end.bornTimeMs);
    castIds.add(owner.nativePetCastId);
    return {rootAt:root.bornTimeMs,ringAt:ring.bornTimeMs,shellAt:shell.bornTimeMs,settledAt:change.timeMs,
      childAt:end.bornTimeMs,hitAt:hit.timeMs,damage:hit.delta,ringRadius:emittedRadius,rayQueries:queries.length,
      rayHits:queries.filter(row=>row.passed).length,bodyChecks:checks.length};
  });
  return {castIds:[...castIds],samples};
}
