import {createCnBulletShootAgent,getCnBulletShootEmissionId,getCnBulletShootCounts} from '../mechanics/cnBulletShootClock';

// The native manager/skill update order is not observed. This explicit offline
// reference samples the global timer on the world grid, first AFTER creation.
// Owners stay valid/alive in the stationary, non-attacking boss scenario.
export function compileCnBulletShootRequests({scenario,requests,binding}) {
  if(!binding) {
    if(requests.some(r=>r.shooter.shotLayoutType.rawValue===4||r.shooter.bulletCount!==1||r.shooter.bullets[0].fields.delayTime!==0))
      throw new Error('CN delayed/batch firing requires an explicit native shooter clock reference');
    return {spawns:requests,shooters:[]};
  }
  if(binding.policy!=='native-shooter-global-grid-reference'||binding.phaseOrder!=='next-world-update-after-creation'||
      binding.globalTimePolicy!=='float32-world-seconds-reference'||binding.ownerPolicy!=='valid-alive-reference'||
      binding.campEntityGlobalScale!==1||binding.ignoreGlobalTimeScale!==false||binding.maxFixedUpdateFrame!==1||
      !Number.isSafeInteger(binding.stepMs)||binding.stepMs<=0||!Number.isInteger(scenario.time.durationMs))
    throw new Error('CN shooter clock requires explicit global grid, owner state, scale and phase reference');
  const spawns=[],shooters=[];
  for(const [rank,request] of requests.entries()) {
    if(!Number.isSafeInteger(request.requestTimeMs)||request.requestTimeMs<0||request.requestTimeMs>scenario.time.durationMs||
        !Array.isArray(request.sourceSequencePath)||!request.sourceSequencePath.length||
        !scenario.actors.some(actor=>actor.id===request.actorId))throw new Error('CN shooter creation identity or time invalid');
    const agent=createCnBulletShootAgent(request.shooter,{ringReference:binding.ringReference}),updates=[];
    const emit=(shots,timeMs,path,phase)=>{
      for(const shot of shots)spawns.push({...request,
        id:getCnBulletShootEmissionId(request,shot),
        bulletId:shot.bulletId,shootSlotId:shot.shootSlotId,bornIndex:shot.bornIndex,
        requestTimeMs:timeMs,sourceSequencePath:[...path,shot.updateStepIndex??0,shot.bornIndex],
        shooterEmission:{...shot,emitterId:request.id,createdTimeMs:request.requestTimeMs,phase,
          policy:binding.policy,hostPhaseObserved:false,ownerPolicy:binding.ownerPolicy}});
    };
    emit(agent.init(),request.requestTimeMs,[...request.sourceSequencePath,0],'init');
    for(let timeMs=(Math.floor(request.requestTimeMs/binding.stepMs)+1)*binding.stepMs;
      timeMs<=scenario.time.durationMs&&!agent.snapshot().complete;timeMs+=binding.stepMs) {
      const update=agent.advance({globalTimeSeconds:Math.fround(timeMs/1000),globalScale:binding.campEntityGlobalScale,
        ignoreGlobalTimeScale:binding.ignoreGlobalTimeScale,canShoot:true,skillOwnerValid:true,
        fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:binding.maxFixedUpdateFrame});
      const {emitted,...clock}=update;updates.push({timeMs,...clock});
      emit(emitted,timeMs,[timeMs/binding.stepMs,4,rank,...(request.parentBulletInstanceId?request.sourceSequencePath:[])],'fixed-update');
    }
    shooters.push({id:request.id,actionId:request.actionId,actorId:request.actorId,sourceKey:request.sourceKey,
      createdTimeMs:request.requestTimeMs,...getCnBulletShootCounts(request.shooter),policy:binding.policy,
      phaseOrder:binding.phaseOrder,hostPhaseObserved:false,ownerPolicy:binding.ownerPolicy,
      ...agent.snapshot(),updates});
  }
  return {spawns,shooters};
}
