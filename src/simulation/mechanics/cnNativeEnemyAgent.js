import {createEnemyBehaviorAgent} from './cnEnemyBehavior/enemy-behavior-agent';
import {createSpawnSkillMotion} from './cnEnemyBehavior/spawn-skill-motion';
import {createCnSkillCooldownPool} from './cnSkillCooldown';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {evaluateCnNativeCurve} from './cnNativeCurve';
import {qFromFloat,qMul,qToNumber} from './verifiedCombatFormulaRuntime';
import {normalizeCnBulletVector,distanceCnBulletPositions} from './cnBulletSteering';
import {compileCnEnemyAttributes,resolveCnEnemyAttribute} from './cnEnemyAttributes';
import {createNativeGroundMovement} from './cnEnemyBehavior/native-ground-movement';
import {createNativeEnemySkillAdmission} from './cnEnemyBehavior/native-skill-admission';

// A real Enemy summon instance on the existing Native timeline. This holder
// owns instance clocks/AI only; effects, properties and HP stay in that world.
export function createCnNativeEnemyAgent({scenario,request,playerControlState,worldBindings={}}){
  const source=request.source;
  if(source?.nativeEntityKind!=='enemy'||source.enemy.id!==request.unitId||source.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      request.nativeEntityKind!=='enemy'||request.geometryObserved!==false||!source.aiGraph)
    throw new Error('Enemy Agent需要实际实体类型、当前源与明确空间参考');
  const journal=[],unresolved=[],rows=new Map(source.sourceTables.skillsub_logic.map(row=>[row.skillId,row]));
  const attributes=compileCnEnemyAttributes({source,level:request.ownerLevel,attributeData:request.inheritance.attributeData,
    readOwnerAttribute:id=>worldBindings.readOwnerAttribute?.(request.actorId,id,request)});
  const slots=new Map(source.enemy.skillList.split('|').filter(Boolean).map(token=>{
    const [slot,id]=token.split('#').map(Number),row=rows.get(id);
    if(!row||row.coolDownCount||row.coolDownHint||row.rndCoolDownMax||row.rndCoolDownDefaultMax||row.selfCDGroup||row.publicCDGroup||row.GCD)
      throw new Error('Enemy技能CD配置尚未绑定');
    const cooldown=createCnSkillCooldownPool({cooldownMs:row.coolDown});
    if(row.coolDownDefault)cooldown.modify(row.coolDownDefault/1000);
    return [slot,{id,slot,row,level:1,targetType:row.targetType,aiCastPriority:row.castPriority,
      aiCastWeight:row.castPriorityWeight,skillDistance:row.useDirection,cooldown}];
  }));
  const instance={id:request.instanceId,entityKind:'enemy',campType:'player',sourceCampActorId:request.actorId,ownerActorId:request.actorId,unitId:request.unitId,
    position:{...request.initialPose.position},forward:{x:0,y:0,z:1},alive:true,active:true};
  const entities=new Map([[instance.id,instance],...scenario.actors.map(actor=>[actor.id,{id:actor.id,entityKind:'hero',
    characterId:actor.characterId,position:{x:0,y:0,z:0},alive:true,active:true}]),
    [scenario.enemy.id,{id:scenario.enemy.id,entityKind:'enemy',position:{...request.sceneReference.targetPoint.position},alive:true,active:true}]]);
  const currentControl=context=>{
    if(playerControlState)return resolveCnPlayerControlAt(playerControlState,context.timeMs,context.sourceSequencePath)?.actorId;
    return scenario.actors.length===1?scenario.actors[0].id:null;
  };
  const combatReference=request.sceneReference.npcCombatFrame;
  if(combatReference&&(combatReference.policy!=='stationary-assumed-arrival-facing-target-reference'||
      combatReference.initialDistanceMeters!==request.sceneReference.initialDistanceMeters||combatReference.geometryObserved!==false))
    throw new Error('召唤战斗参考需要明确到位/朝向假设与当前距离');
  const combatEntity=entity=>{
    if(!combatReference||entity?.id!==instance.id)return entity;
    const target=entities.get(scenario.enemy.id),owner=entities.get(request.actorId),forward=normalizeCnBulletVector({
      x:target.position.x-owner.position.x,y:0,z:target.position.z-owner.position.z});
    const distance=combatReference.initialDistanceMeters;
    return {...entity,forward,position:{x:Math.fround(target.position.x-forward.x*distance),y:owner.position.y,
      z:Math.fround(target.position.z-forward.z*distance)},combatFramePolicy:combatReference.policy};
  };
  let current=null,lastTime=request.timeMs,dead=false,aiBlocked=false;
  const programWindows=new Map(),programPropertyExtras=new Map(),immuneCounts=new Map();let hiddenWindows=0;
  const supportsProgramState=instruction=>{
    const fields=instruction.fields;
    if(instruction.behaviorType!=='ConfigSpecialStateBehaviorData')return false;
    const type=fields.specialStateType?.rawValue;
    if(type===1)return fields.battlePropertyType?.rawValue===113&&fields.boolParam===false&&Number.isSafeInteger(fields.intParam)&&
      attributes.attributes.some(row=>row.id===113);
    if(type===8)return fields.elementList?.length===0;
    // These exact defensive states are represented for the user's declared
    // no-incoming scene; enabling incoming attacks needs the native immunities.
    return type===0&&request.sceneReference.enemyAttacks===false&&Number.isSafeInteger(fields.specialState?.rawValue)&&fields.elementList?.length===0;
  };
  const applyProgramState=(instruction,phase,sample,cast)=>{
    if(!supportsProgramState(instruction))throw new Error('Enemy技能状态需要当前已接来源形态');
    const key=`${cast.id}:${instruction.ordinal}`,type=instruction.fields.specialStateType.rawValue,starting=phase==='start',sign=starting?1:-1;
    if(starting===programWindows.has(key))throw new Error('Enemy技能状态Start/End未配对');
    if(starting)programWindows.set(key,{castId:cast.id,skillId:cast.skillId,ordinal:instruction.ordinal,type});else programWindows.delete(key);
    let value;
    if(type===1){
      const id=instruction.fields.battlePropertyType.rawValue;
      programPropertyExtras.set(id,(programPropertyExtras.get(id)??0)+sign*instruction.fields.intParam);
      value=resolveCnEnemyAttribute({snapshot:attributes,source,attributeId:id})+programPropertyExtras.get(id);
    }else if(type===8){hiddenWindows+=sign;value=hiddenWindows===0;}
    else {for(const flag of [2,4,8])if((instruction.fields.specialState.rawValue&flag)===flag)
      immuneCounts.set(flag,(immuneCounts.get(flag)??0)+sign);value=[...immuneCounts].filter(([,count])=>count>0).map(([flag])=>flag);}
    const record={id:`${key}:${phase}`,kind:type===1?'native-enemy-program-property':type===8?'native-enemy-model-visibility':'native-enemy-defensive-state-reference',
      instanceId:instance.id,castId:cast.id,skillId:cast.skillId,timeMs:sample.timeMs,sourceSequencePath:sample.sourceSequencePath,
      sourceKey:instruction.sourceKey,operation:phase,value,...(type===1?{attributeId:113,delta:sign*instruction.fields.intParam}:{}),
      ...(type===8?{presentationRendered:false,numericalSideEffects:false}:{}),...(type===0?{incomingDamage:false,referenceOnly:true}:{} )};
    journal.push(record);return record;
  };
  const aiAdmission={checks:0,admitted:0,reasonCounts:{},lastBySkill:{}};
  const unavailable=(capability,context)=>{
    const record={id:`${request.id}:pending:${capability}`,kind:'native-enemy-world-unimplemented',
      actorId:request.actorId,actionId:request.actionId,instanceId:instance.id,timeMs:context?.timeMs??lastTime,
      capability,reason:'native-enemy-world-capability-required'};
    if(!unresolved.some(row=>row.capability===capability))unresolved.push(record);
    throw new Error(`Enemy世界能力尚未接线：${capability}`);
  };
  const delegate=(name,args,context)=>typeof worldBindings[name]==='function'?worldBindings[name](...args):unavailable(name,context);
  const world={entityKind:'enemy',selfId:instance.id,ownerId:request.actorId,
    getEntity:id=>entities.get(id)??null,getControllingEntity:context=>entities.get(currentControl(context))??null,
    getMainPlayerTarget:()=>entities.get(scenario.enemy.id),getLockTarget:entity=>entities.get(entity.lockTargetId)??null,
    getSkillSlots:entity=>entity.id===instance.id?slots:worldBindings.getActorSkillSlots?.(entity)??null,
    entityState:(entity,context)=>({valid:entities.has(entity.id),alive:entity.alive,active:entity.id===instance.id?!dead:
      entity.entityKind!=='hero'||currentControl(context)===entity.id}),
    getUnitProperty:(entity,key)=>{
      const property=source.sourceTables.unit_property.find(row=>row.id===source.enemy.propertyId);
      if(entity.id!==instance.id||!property||!Number.isFinite(property[key]))return unavailable('unitProperty:'+key);
      return property[key];
    },
    currentSkill:()=>current,isNormalAttackInterrupt:()=>worldBindings.isNormalAttackInterrupt?.(request)??false,
    setLockTarget:(entity,target)=>{entity.lockTargetId=target?.id??null;},setLockPosition:(entity,position)=>{entity.lockPosition={...position};},
    globalTimeSeconds:context=>Math.fround(context.timeMs/1000),
    stopSkill:args=>{if(current)worldBindings.stopSkill?.({...args,instanceId:instance.id,skillId:current.skillId});current=null;},
    startSkill:args=>{
      const result=delegate('startSkill',[{...args,instanceId:instance.id,ownerActorId:request.actorId,skillLevel:1}],args.context);
      if(result?.started){current={skillId:args.skill.id,stopAtMs:result.stopAtMs??null};args.skill.cooldown.cast();}
    },
    checkAiSkill:args=>{
      let result;
      if(!args.skill)result={admitted:false,reason:'source-skill-not-exist'};
      else if(!args.skill.cooldown.ready())result={admitted:false,reason:'source-skill-cooldown'};
      else if(current&&!world.isNormalAttackInterrupt(instance,args.context))result={admitted:false,reason:'source-casting-skill'};
      else result=typeof worldBindings.checkAiSkill==='function'?worldBindings.checkAiSkill({...args,instance:combatEntity(instance)}):
        admission({...args,instance:combatEntity(instance)});
      const reason=result.reason??'source-admitted';aiAdmission.checks++;
      if(result.admitted)aiAdmission.admitted++;aiAdmission.reasonCounts[reason]=(aiAdmission.reasonCounts[reason]??0)+1;
      if(args.skill)aiAdmission.lastBySkill[args.skill.id]={...result,slot:args.skill.slot,timeMs:args.context.timeMs};
      return result;
    },admitAiCast:args=>delegate('admitAiCast',[{...args,instance}],args.context),
    resolveAiTargetPosition:args=>args.target?{...args.target.position}:{x:0,y:0,z:0},
    hasElement:(...args)=>delegate('hasElement',args,args.at(-1)),
    queryEntityDistanceSquared:args=>delegate('queryEntityDistanceSquared',[{...args,self:combatEntity(args.self),target:combatEntity(args.target)}],args.context),
    queryEntityVectorAngle:args=>delegate('queryEntityVectorAngle',[{...args,start1:combatEntity(args.start1),end1:combatEntity(args.end1),
      start2:combatEntity(args.start2),end2:combatEntity(args.end2)}],args.context),
    queryEightDirectionLayer:args=>delegate('queryEightDirectionLayer',[args],args.context),
    resolveMovementParameters:args=>movement.resolveMovementParameters(args),
    startMovement:args=>movement.startMovement(args),movementValid:(...args)=>movement.movementValid(...args),
    movementFinished:(...args)=>movement.movementFinished(...args),updateMovementTarget:args=>movement.updateMovementTarget(args),
    killMovement:(...args)=>movement.killMovement(...args),setAiTarget:(entity,target)=>{entity.aiTargetId=target?.id??null;},
    subscribeCastSkill:(...args)=>delegate('subscribeCastSkill',args,args.at(-1)),
  };
  const movement=createNativeGroundMovement({source,request,instance,attributes,world,currentSkill:()=>current,onEvent:row=>journal.push(row)});
  const admission=createNativeEnemySkillAdmission({request,world});
  const behavior=createEnemyBehaviorAgent({graph:source.aiGraph,world,random:request.random});
  return {instance,slots,supportsProgramState,applyProgramState,
    start(context){journal.push({kind:'native-enemy-born',timeMs:context.timeMs,instanceId:instance.id,nativeEntityKind:'enemy',skillLevels:Object.fromEntries([...slots.values()].map(s=>[s.id,s.level]))});
      const result=behavior.advance(context);aiBlocked=unresolved.length>0||behavior.hasUnresolved();return result;},
    markSourceSkillStopped(skillId,timeMs){
      if(current?.skillId===skillId)current.stopAtMs=timeMs;
    },
    update(context){
      if(dead)return;
      if(context.timeMs<=lastTime)throw new Error('Enemy实例时钟必须向前推进');
      const delta=(context.timeMs-lastTime)/1000;lastTime=context.timeMs;
      for(const skill of slots.values())skill.cooldown.update(delta);
      if(current?.stopAtMs!=null&&context.timeMs>=current.stopAtMs)current=null;
      if(aiBlocked)return;
      behavior.expireConditionYields();const result=behavior.advance(context);aiBlocked=unresolved.length>0||behavior.hasUnresolved();
      if(!aiBlocked)movement.update(context);return result;
    },
    die(context){if(dead)return;dead=true;instance.alive=false;instance.active=false;behavior.stop(context);movement.stop(context);
      journal.push({kind:'native-enemy-die',timeMs:context.timeMs,instanceId:instance.id,reason:request.destructionReason});},
    snapshot(){return {instance:{...instance,position:{...instance.position}},dead,aiBlocked,currentSkill:current,attributeSnapshot:attributes,
      programState:{propertyExtras:Object.fromEntries(programPropertyExtras),modelVisible:hiddenWindows===0,
        immuneFlags:[...immuneCounts].filter(([,count])=>count>0).map(([flag])=>flag),activeWindows:[...programWindows.values()],incomingDamage:false},
      cooldowns:Object.fromEntries([...slots].map(([slot,skill])=>[slot,skill.cooldown.snapshot()])),
      behavior:behavior.snapshot(),movement:movement.snapshot(),aiAdmission:structuredClone(aiAdmission),
      ...(combatReference?{combatFrame:{...combatReference,appliesTo:'AI-target-queries-only',physicalPoseApplied:false}}:{}),
      unresolved:[...unresolved,...behavior.snapshot().unresolved],
      mechanicsComplete:false,combatWorldIntegrated:false};},
    journal:()=>[...journal,...behavior.journal],
    // Reused by the shared source program host when the birth program starts.
    createBirthMotion(instruction,groundQuery,position=instance.position){return createSpawnSkillMotion({instruction,position,forward:instance.forward,
      fixedDeltaSeconds:1/scenario.time.fps,groundQuery,math:{evaluateCnNativeCurve,qFromFloat,qMul,qToNumber,normalizeCnBulletVector,distanceCnBulletPositions}});},
    applyPose(position,forward){instance.position={...position};if(forward)instance.forward={...forward};},
  };
}
