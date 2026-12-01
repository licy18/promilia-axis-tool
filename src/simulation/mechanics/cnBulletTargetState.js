// Current BulletTriggerGetBulletTarget: exclusion list survives each action;
// a failed search clears it, excludes the current lock, and searches again.
// Sphere/camp/alive/selectability filtering belongs to the bound world query.
// Distances below are explicit owner-relative native Q16 inputs, not inferred
// from the default contact assumption or the unbound projectile trajectory.
export function createCnBulletTargetState({initialLockTargetId=null}={}) {
  if(initialLockTargetId!==null&&(typeof initialLockTargetId!=='string'||!initialLockTargetId))
    throw new Error('CN target lock requires an explicit entity ID or null');
  let lockTargetId=initialLockTargetId;
  const excluded=initialLockTargetId===null?[]:[initialLockTargetId];
  const select=candidates=>{
    let best=999n*65536n,selected=null;
    for(const candidate of candidates) {
      if(!candidate||typeof candidate.id!=='string'||!candidate.id||typeof candidate.ownerDistanceRawQ16!=='string'||
          !/^\d+$/.test(candidate.ownerDistanceRawQ16))throw new Error('CN target query requires eligible entities and native owner-relative distances');
      const distance=BigInt(candidate.ownerDistanceRawQ16);
      if(!excluded.includes(candidate.id)&&distance<best){best=distance;selected=candidate.id;}
    }
    return selected;
  };
  return {
    acquire(candidates) {
      if(!Array.isArray(candidates))throw new Error('CN target acquisition requires bound filtered sphere results');
      const previousLockTargetId=lockTargetId,before=[...excluded];
      let selected=select(candidates),retried=false;
      if(selected===null) {
        retried=true;excluded.length=0;excluded.push(lockTargetId);
        selected=select(candidates);
      }
      if(selected!==null)excluded.push(selected);
      lockTargetId=selected;
      return {previousLockTargetId,lockTargetId,excludedBefore:before,excludedAfter:[...excluded],retried,
        collisionTimeTargetId:selected};
    },
    snapshot:()=>({lockTargetId,excluded:[...excluded]}),
  };
}
