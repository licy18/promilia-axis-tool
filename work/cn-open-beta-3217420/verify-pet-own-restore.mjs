import assert from 'node:assert/strict';

export function verifyPetOwnRestore(report,petId){
  const expected={500574:{elementId:500574011,count:1},500575:{elementId:500575004,count:2}}[petId];
  assert(expected,'验证场景需要明确的自身恢复来源');
  const pet=report.nativePets.instances.find(row=>row.petId===petId);
  const cast=report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206&&row.nativePetInstanceId===pet?.instanceId);
  assert(pet&&cast);
  const restores=report.effects.actorHealing.filter(row=>row.elementId===expected.elementId&&row.nativePetHealingCastId===cast.nativePetCastId);
  assert.equal(restores.length,expected.count);
  for(const heal of restores){
    assert(heal.nativeEntityKind==='pet'&&heal.targetEntityId===pet.instanceId&&heal.nativePetHealingInstanceId===pet.instanceId);
    assert(heal.generated>0&&heal.beforeHp===heal.maxHp&&heal.appliedHealing===0&&heal.overHeal===heal.generated);
    assert(heal.formula?.formulaId===2&&heal.levelBinding?.overrideRowIds?.length>0);
    const sourceGrades=heal.formula.trace.filter(row=>row.itemType===1&&row.code===-19);
    assert(sourceGrades.length===4&&sourceGrades.every(row=>row.value===0));
  }
  const summary={label:pet.name,elementId:expected.elementId,restores:restores.map(row=>({timeMs:row.timeMs,
    generated:row.generated,applied:row.appliedHealing,overHeal:row.overHeal,level:row.levelBinding.effectiveLevel}))};
  if(petId!==500575)return summary;

  const poses=new Map(report.bulletPoses.map(row=>[row.bulletInstanceId,row]));
  const field=report.bulletSpawns.find(row=>row.bulletId===575105&&row.skillId===50057501);
  const pulse=report.bulletSpatialConditions.find(row=>row.bulletInstanceId===field?.instanceId&&row.policy==='source-fixed-boss-range-cylinder'&&row.admitted);
  const targeted=report.bulletSpawns.find(row=>row.bulletId===575104&&row.parentBulletInstanceId===field?.instanceId);
  assert(pulse&&targeted?.nativeRangeTargetId===pulse.targetId&&targeted.bornTimeMs===pulse.timeMs);
  const pose=poses.get(field.instanceId),anchor=poses.get(targeted.instanceId)?.nativeLockPoint;
  assert(pose?.direction?.y===0&&pose.rotationEuler?.x===0&&pose.rotationEuler?.z===0&&Number.isFinite(pose.rotationEuler.y));
  assert(anchor&&anchor.y>0);
  const relay=report.bulletSpawns.find(row=>row.bulletId===575106&&row.parentBulletInstanceId===targeted.instanceId);
  assert(relay);
  const flights=report.bulletSpawns.filter(row=>row.bulletId===575101&&row.parentBulletInstanceId===relay.instanceId);
  assert.equal(flights.length,6);
  for(const flight of flights){
    const sweep=report.bulletSweptContacts.find(row=>row.bulletInstanceId===flight.instanceId&&row.contacts.includes(pulse.targetId));
    const stop=report.bulletStops.find(row=>row.bulletInstanceId===flight.instanceId);
    assert(!flight.poseBindingPending&&poses.has(flight.instanceId)&&sweep&&stop?.timeMs===sweep.timeMs);
  }
  return {...summary,range:{targetId:pulse.targetId,fieldAt:field.bornTimeMs,summonAt:targeted.bornTimeMs,relayAt:relay.bornTimeMs,
    hitPoint:anchor,flights:flights.length}};
}
