import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createCnElementReferenceRandom} from '../mechanics/cnLayerInjections';
import {evaluateCnNativeFormula} from '../mechanics/cnNativeFormula';
import {evaluateCnElementProbability} from '../mechanics/cnElementProbability';
import {intersectsCnRecoverBallBoxCapsule,createCnStandingHeroCapsule} from '../mechanics/cnCollisionGeometry';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {qFromFloat} from '../mechanics/verifiedCombatFormulaRuntime';
import {CN_PUBLIC_BETA_BUILD} from './cnSourceSnapshot';

const f=Math.fround,axes=['x','y','z'],identity={x:0,y:0,z:0,w:1};
const sourceKey=object=>object.key??`${object.source.assetPath}|${object.source.localId}`;
const pairs=raw=>Object.fromEntries(raw.split('|').filter(Boolean).map(token=>token.split('#')));
const fixedVector=vector=>Object.fromEntries(axes.map(axis=>{
  if(vector?.[axis]?.fractionalBits!==16||!/^[-]?\d+$/.test(vector[axis]._serializedValue))throw new Error('CN recovery point requires source Q16 vector');
  return [axis,f(Number(BigInt(vector[axis]._serializedValue))/65536)];
}));

// Dedicated native item lowering; no generic graph or editable player action.
export function compileCnRecoveryBallItems({scenario,binding,ownEvents,formulas,behaviorRequests=[],objects=[],playerControlState,playerSwitchExits,timeScaleClock}) {
  const output={requests:[],pickups:[],nativeBuffApplications:[],nativePropertyApplications:[],spApplications:[],handled:new Set()};
  if(!binding?.reference)return output;
  const {source,reference}=binding;
  const team=binding.teamReference?.policy==='source-team-active-standing-capsules-reference'&&playerControlState;
  if(binding.policy!=='preloaded-native-recovery-ball-reference'||source?.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      source.nativeRecovery?.agent!=='MiShaRecoverBall'||!team&&scenario.actors.length!==1||
      reference.policy!=='stationary-owner-local-unit-scale-reference'||reference.targetPoint?.id!==scenario.enemy.id||
      reference.targetPoint.rotation?.y!==1||reference.targetPoint.rotation?.w!==0||reference.groundHeight!==0)
    throw new Error('CN recovery items require the declared single standing actor, target and flat-ground reference');
  const receivers=scenario.actors.map(actor=>{
    const collider=team?binding.teamReference.collidersByActorId[actor.id]:source.nativeRecovery.actorColliderTableSource;
    return {actor,collider,capsule:createCnStandingHeroCapsule(collider)};
  });
  const active=(actorId,timeMs)=>!team||resolveCnPlayerControlAt(playerControlState,timeMs)?.actorId===actorId||
    (playerSwitchExits?.exits??[]).some(exit=>exit.actorId===actorId&&exit.timeMs<=timeMs&&timeMs<(exit.leftAtMs??Infinity));
  const random=definition=>{
    if(definition?.policy!=='seeded-reference'||!Number.isSafeInteger(definition.seed)||definition.seed<1||definition.seed>0xffffffff)
      throw new Error('CN recovery items require explicit reference random streams');
    return createCnElementReferenceRandom(definition.seed);
  };
  const spawnSample=random(binding.randomSource),effectSample=random(binding.effectRandomSource);
  const nodes=new Map([...objects,...source.objects].map(object=>[sourceKey(object),object]));
  const events=[...ownEvents.flatMap(event=>event.ownElements.map((ref,index)=>({event,ref,index})))
    .filter(({ref})=>source.nativeRecovery.summonSourceKeys.includes(ref.sourceKey)),
    ...behaviorRequests.filter(event=>source.items.some(item=>item.id===event.instruction.fields.summonUnitId&&item.itemType===2))
      .map(event=>({event,behavior:true,index:0,ref:{sourceKey:event.sourceKey}}))]
    .sort((a,b)=>a.event.timeMs-b.event.timeMs||compareSourceSequencePaths(a.event.sourceSequencePath,b.event.sourceSequencePath)||a.index-b.index);
  const instances=[];let cursor=0;
  const evaluate=(id,parameters)=>{
    const choices=formulas.filter(formula=>formula.id===id);
    if(choices.length!==1)throw new Error('CN recovery source formula missing or ambiguous');
    return evaluateCnNativeFormula({program:choices[0],parameters});
  };
  const entityDelta=(item,timeMs,delta)=>f(f(delta)*(timeScaleClock?.entityScaleAt({timeMs,campType:2,entityType:6,entityId:item.id})??1));
  const die=(item,timeMs,reason)=>{
    if(item.dyingAtMs!==null)return;
    item.dyingAtMs=timeMs;item.removedAtMs=timeMs+f(item.corpseSeconds*1000);
    if(timeScaleClock){
      // Entity.OnDying subtracts Q16 corpseTime using entity deltaTimeFrame.
      // Keep the existing declared death-phase update, including this frame.
      let remaining=qFromFloat(item.corpseSeconds),next=timeMs,steps=0;
      while(remaining>0n){
        remaining-=qFromFloat(next<=scenario.time.durationMs?entityDelta(item,next,.02):f(.02));
        if(++steps>1000000)throw new Error('恢复球死亡阶段超出参考时钟');
        if(remaining<=0n)break;next+=20;
      }
      item.removedAtMs=next;item.corpseClockPolicy='source-q16-entity-dying-phase-reference';
    }
    if(!item.counterDetached)item.counterReleasedAtMs=item.removedAtMs;
    item.stopReason=reason;
  };
  for(let timeMs=0;timeMs<=scenario.time.durationMs;timeMs+=20){
    while(cursor<events.length&&events[cursor].event.timeMs<=timeMs){
      const {event,ref,index,behavior=false}=events[cursor++],element=nodes.get(ref.sourceKey),field=element?.data.fields;
      const table=source.items.find(item=>item.id===field?.summonUnitId),param=table&&pairs(table.param),strings=table&&pairs(table.stringParam);
      if(behavior){
        if(!table||table.itemType!==2||table.skillList!==''||field.summonEntityType?.rawValue!==1||field.summonInheritType?.rawValue!==0||
            field.summonCountType?.rawValue!==1||field.summonPositionType?.rawValue!==2||field.summonPointType?.rawValue!==0||
            !Number.isSafeInteger(field.summonCount)||field.summonCount<1||field.summonCount>field.summonTotalMaxCount||
            field.useFindPoint!==false||field.ground!==true||field.dieWithOwner!==false||field.dieWithChangeHero!==false||
            field.dieWithOwnerSkill!==0||field.dieWithChangeHeroSkill!==0||field.dieOutTimeSkill!==0||field.dieOutMaxCountSkill!==0||
            !Number.isSafeInteger(field.summonLifeTime)||field.summonLifeTime<=0||!Number.isSafeInteger(field.summonTotalMaxCount)||field.summonTotalMaxCount<1||
            param.TargetType!=='2'||strings.EntityType!=='1'||param.DieWithInject!=='1')continue;
      }else if(!table||table.itemType!==2||table.skillList!==''||field.summonType?.rawValue!==1||field.summonCountType?.rawValue!==2||
          field.summonPositionType?.rawValue!==1||field.summonPointType!==2||field.summonCount!==1||field.isGetTargetList!==true||
          field.useFindPoint!==false||field.ground!==true||field.dieWithOwner!==false||field.dieWithChangeHero!==false||
          field.dieOutTimeSkill!==0||field.dieOutMaxCountSkill!==0||field.isLasting!==false||
          !Number.isSafeInteger(field.summonLifeTime)||field.summonLifeTime<=0||!Number.isSafeInteger(field.summonTotalMaxCount)||field.summonTotalMaxCount<1||
          param.TargetType!=='2'||strings.EntityType!=='1'||param.DieWithInject!=='1')
        throw new Error('CN recovery source needs its native item, geometry, count or lifetime implementation');
      const rot=fixedVector(field.rotOffset);
      if(axes.some(axis=>rot[axis]!==0))throw new Error('CN recovery source rotation offset is not bound');
      const admitted=behavior?{admitted:true}:evaluateCnElementProbability({probability:evaluate(field.baseIntParams[0],field.functionParams).value,randomSample:spawnSample()});
      output.handled.add(`${event.id}|${ref.sourceKey}`);
      if(behavior)output.handled.add(event.id);
      const id=`${event.id}:recovery:${index}`,base={id,instanceId:id,kind:'native-recovery-ball',actorId:event.actorId,actionId:event.actionId,
        skillId:event.nativeSkillId??event.skillId,unitId:table.id,sourceKey:ref.sourceKey,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],
        admitted:admitted.admitted,capacity:field.summonTotalMaxCount,counterType:field.summonCountType.rawValue,sourceLifeTimeMs:field.summonLifeTime,
        capsuleReference:{policy:team?'source-team-active-standing-capsules-reference':'unit-table-standing-capsule-reference',
          ...(team?{actors:receivers.map(({actor,collider,capsule})=>({actorId:actor.id,tableId:collider.id,...capsule}))}:
            {tableId:receivers[0].collider.id,...receivers[0].capsule})},
        referenceOnly:true,geometryObserved:false};
      if(!admitted.admitted){output.requests.push({...base,status:'source-condition-rejected'});continue;}
      const registered=instances.filter(item=>item.actorId===event.actorId&&item.unitId===table.id&&item.counterType===base.counterType&&!item.removed&&!item.counterDetached);
      const count=registered.length;
      if(!behavior&&count>=field.summonTotalMaxCount){output.requests.push({...base,status:'native-new-count-clamped',createdCount:0});continue;}
      if(behavior)for(const oldest of registered.slice(0,Math.max(0,count+field.summonCount-field.summonTotalMaxCount))){
        oldest.counterDetached=true;oldest.counterReleasedAtMs=event.timeMs;die(oldest,event.timeMs,'native-capacity-replacement');
      }
      const points=(behavior?field.spawnVector3s:field.summonPoints).map(fixedVector);
      for(let spawnIndex=0;spawnIndex<(behavior?field.summonCount:1);spawnIndex++){
      const sample=behavior?null:spawnSample(),pointIndex=behavior?Math.min(spawnIndex,points.length-1):Math.floor(sample*points.length/10000),
        point=points[pointIndex]??(behavior&&points.length===0?{x:0,y:0,z:0}:null);
      if(!point)throw new Error('CN recovery item has no source summon point');
      // The declared Boss faces the actor (Y=180); native ground projection uses the reference plane.
      const position=behavior?{x:point.x,y:reference.groundHeight,z:point.z}:
        {x:f(reference.targetPoint.position.x-point.x),y:reference.groundHeight,z:f(reference.targetPoint.position.z-point.z)};
      const instanceId=behavior?`${id}:${spawnIndex}`:id;
      const item={...base,id:instanceId,instanceId,sourceSequencePath:behavior?[...base.sourceSequencePath,spawnIndex]:base.sourceSequencePath,status:'alive-reference',createdCount:1,
        pointIndex,pointSample:sample,position,rotation:behavior?identity:{x:0,y:1,z:0,w:0},
        corpseSeconds:f(Number(param.DyingTime)),remainingSeconds:f(field.summonLifeTime/1000),scanSeconds:0,lastUpdateMs:event.timeMs,
        checks:0,dyingAtMs:null,counterReleasedAtMs:null,removedAtMs:null,pickupAtMs:null,removed:false,counterDetached:false,
        box:{size:Object.fromEntries(axes.map(axis=>[axis,f(Number(param[`BoxSize${axis.toUpperCase()}`]??1))])),
          offset:Object.fromEntries(axes.map(axis=>[axis,f(Number(param[`BoxOffset${axis.toUpperCase()}`]??0))]))},
        injectElementIds:strings.InjectElements.split('_').map(Number)};
      output.requests.push(item);instances.push(item);
      }
    }
    for(const [rank,item] of instances.entries()){
      if(item.removed||item.dyingAtMs!==null||timeMs<=item.timeMs)continue;
      const rawDelta=f((timeMs-item.lastUpdateMs)/1000),delta=entityDelta(item,timeMs,rawDelta);item.lastUpdateMs=timeMs;
      item.remainingSeconds=f(item.remainingSeconds-(timeScaleClock?.localDeltaAt(timeMs)??rawDelta));
      if(timeScaleClock)item.clockPolicy='source-item-scan-and-cached-local-summon-lifetime-reference';
      if(item.remainingSeconds<=0){die(item,timeMs,'native-life-time');continue;}
      item.scanSeconds=f(item.scanSeconds+delta);if(item.scanSeconds<f(.1))continue;item.scanSeconds=0;item.checks++;
      const receiver=receivers.find(({actor,capsule})=>active(actor.id,timeMs)&&
        intersectsCnRecoverBallBoxCapsule({box:{...item.box,pose:{position:item.position,rotation:item.rotation,scale:1}},capsule}));
      item.lastContact=!!receiver;if(!receiver)continue;
      const actor=receiver.actor,owner=scenario.actors.find(actor=>actor.id===item.actorId);
      item.pickupActorId=actor.id;
      item.pickupAtMs=timeMs;item.status='picked-reference';
      const path=[Math.floor(timeMs/20),3,rank];
      for(const [index,id] of item.injectElementIds.entries()){
        const element=nodes.get(`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`);
        if(!element)throw new Error('CN recovery pickup source missing');
        const fields=element.data.fields,application={id:`${item.id}:pickup:${index}`,actorId:item.actorId,targetEntityId:actor.id,
          actionId:item.actionId,skillId:item.skillId,nativeSkillId:item.skillId,timeMs,sourceSequencePath:[...path,index],element,sourceKey:sourceKey(element),
          randomSample:effectSample(),selfHeroGrade:owner.cultivation?.grade,sourceHeroGrade:owner.cultivation?.grade,
          propertyChildSamples:Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>(fields[name]??[]).map((_,i)=>[`${name}:${i}`,effectSample()]))) };
        if(element.source.type==='ConfigTBuffElementParams')output.nativeBuffApplications.push({...application,
          receiverPolicy:'source-recovery-pickup-hero-reference'});
        else if(element.source.type==='ConfigTChangePropertyElementParams')output.nativePropertyApplications.push(application);
        else if(element.source.type==='ConfigTSpElementParams'){
          const share=fields.shareType.rawValue;
          if(team&&![0,2].includes(share))throw new Error('Team recovery SP sharing needs its source percentage binding');
          const enhancedExecutorReference=scenario.build===CN_PUBLIC_BETA_BUILD&&fields.enhanceable===true&&[0,2].includes(share);
          for(const recipient of team&&share===2?scenario.actors:[actor])output.spApplications.push({...application,
            id:team?`${application.id}:receiver:${recipient.id}`:application.id,
            resourceReceiverActorId:recipient.id,grade:owner.cultivation?.grade,executorGrade:actor.cultivation?.grade,
            ...(enhancedExecutorReference?{enhancedExecutorReference:true,executorBoundReference:true,
              selfEntityId:owner.id,sourceEntityId:owner.id,sourceGrade:owner.cultivation?.grade}:{}),
            ...(team?{teamSharingReference:true}:{soleActorSharingReference:true}),
            recovery:{id:String(item.unitId),battleTimeSeconds:timeMs/1000,intervalMs:0,lockGetTimerSeconds:0}});
        }
        else throw new Error('CN recovery pickup effect handler not implemented');
        output.pickups.push({id:application.id,instanceId:item.id,actorId:item.actorId,targetActorId:actor.id,actionId:item.actionId,timeMs,
          sourceSequencePath:application.sourceSequencePath,elementId:id,sourceKey:sourceKey(element),type:element.source.type});
      }
      die(item,timeMs,'native-die-with-inject');
    }
    // Counter removal follows the declared corpse interval, after this frame's source actions.
    for(const item of instances)if(!item.removed&&item.removedAtMs!==null&&item.removedAtMs<=timeMs){item.removed=true;if(item.pickupAtMs===null)item.status='expired-reference';}
  }
  return output;
}
