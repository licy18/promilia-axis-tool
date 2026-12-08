import assert from 'node:assert/strict';

export function verifyPetNativeRange(report){
  const accepted=report.bulletSpatialConditions.filter(row=>row.policy==='source-fixed-boss-range-cylinder'&&row.admitted);
  const births=new Map(report.bulletSpawns.map(row=>[row.instanceId,row]));
  const poses=new Map(report.bulletPoses.map(row=>[row.bulletInstanceId,row]));
  const emissions=new Map(report.bulletEmissions.map(row=>[row.id,row.shooterEmission]));
  const rangeChildren=report.bulletSpawns.filter(row=>row.nativeRangeTargetId);
  const links=report.bulletRangeLinks;
  assert(accepted.length>0&&(rangeChildren.length>0||links.length>0));
  const children=rangeChildren.map(child=>{
    const parent=births.get(child.parentBulletInstanceId),launch=poses.get(parent?.instanceId)?.launchRoot;
    const actuatedAt=emissions.get(child.id)?.createdTimeMs??child.requestTimeMs;
    const pulse=accepted.find(row=>row.bulletInstanceId===parent?.instanceId&&row.timeMs===actuatedAt);
    assert(parent?.bulletId===500249001&&child.bulletId===500249003&&launch?.policy==='source-pet-sampled-animation-shooter-reference');
    assert(pulse?.ageMs>2000&&pulse.elapsedMs>=4000&&pulse.targetId===child.nativeRangeTargetId);
    const earlier=accepted.find(row=>row.bulletInstanceId===parent.instanceId&&row.ageMs===0&&row.count===1);
    assert(earlier&&earlier.targetId===child.nativeRangeTargetId&&pulse.count>earlier.count);
    const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetBulletInstanceId===child.instanceId);
    assert(hits.length>0&&hits.every(row=>row.sourceIdentity.elementConfigId===500249002&&row.delta>0));
    return {emitterAt:parent.bornTimeMs,initialCheckAt:earlier.timeMs,acceptedAt:pulse.timeMs,elapsedRangeMs:pulse.elapsedMs,
      projectileAt:child.bornTimeMs,targetId:pulse.targetId,damage:hits.reduce((sum,row)=>sum+row.delta,0)};
  });
  const chain=links.map(link=>{
    const source=births.get(link.bulletInstanceId),transfer=births.get(source?.parentBulletInstanceId);
    const first=accepted.find(row=>row.bulletInstanceId===link.bulletInstanceId&&row.ageMs===0&&row.count===1);
    const pulse=accepted.find(row=>row.bulletInstanceId===link.bulletInstanceId&&row.timeMs===link.timeMs);
    assert(link.elementId===50705202&&source?.bulletId===50705203&&transfer?.bulletId===50705202);
    assert(poses.get(transfer.instanceId)?.launchRoot?.boneName==='Spell'&&first&&pulse?.ageMs>500&&pulse.targetId===link.targetId);
    assert.deepEqual(link.targetElementIds,[50705203,600072,600073]);
    const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.elementConfigId===50705204&&
      row.sourceIdentity.sourceListenerId===`${link.id}:element:0`);
    assert(hits.length<=3&&hits.every((hit,index)=>hit.delta>0&&hit.sourceIdentity.sourceTimeTrigger?.count===index+1&&
      hit.timeMs>link.timeMs&&hit.timeMs<link.timeMs+link.durationMs));
    return {initialCheckAt:first.timeMs,linkedAt:link.timeMs,targetId:link.targetId,ticks:hits.map(row=>row.timeMs),
      damage:hits.reduce((sum,row)=>sum+row.delta,0)};
  });
  if(chain.length)assert(chain[0].ticks.length===3,'首条连线需要在观察窗内实际完成三次周期伤害');
  return {rangeChecks:accepted.length,children,chain};
}
