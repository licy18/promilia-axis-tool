// An autonomous ordinary cast can begin at the end of a fixed observation.
// Match only its own open emitters. Retain every other pending result.
export function readPetObservationRemainder(report){
  const ordinaryIds=new Set(report.nativePets?.receipts.filter(row=>row.kind==='native-pet-skill-start'&&
    row.slot<200&&row.nativePetAi&&!row.nativePetSkillTrigger).map(row=>row.nativePetCastId));
  const openOrdinary=report.bulletShooters.filter(row=>!row.complete&&!row.cancelled&&ordinaryIds.has(row.nativePetCastId));
  const ordinaryAtObservation=[],pending=[];
  for(const row of report.pendingDamageActions){
    const index=row.reason==='bullet-firing-observation-incomplete'?openOrdinary.findIndex(shooter=>
      shooter.actionId===row.actionId&&shooter.actorId===row.actorId&&shooter.sourceKey===row.sourceKey):-1;
    if(index<0)pending.push(row);
    else{
      const [shooter]=openOrdinary.splice(index,1);
      ordinaryAtObservation.push({castId:shooter.nativePetCastId,sourceKey:shooter.sourceKey,createdTimeMs:shooter.createdTimeMs,
        observedMs:row.timeMs});
    }
  }
  return {ordinaryAtObservation,pending};
}
