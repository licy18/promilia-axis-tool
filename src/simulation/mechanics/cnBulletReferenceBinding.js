import {transformCnBulletFrameOffset} from './cnBulletShootClock';

// Shared declared stationary/default-hit reference construction. Hero, Item
// and Enemy emitters use the same native shooter and bullet lifecycle.
function creatorColliderReference(owner){
  const b=owner?.unitBinding,r=b?.runtimeCollider,m=b?.modelColliderSource,u=b?.unit;
  if(!r||!m||!u)return null;
  if(m.policy!=='source-default-model-empty-colliders'||m.colliderCount!==0||m.initialTriggerCount!==0||u.modelScale!=='1|1|1')return null;
  if(typeof owner.actorId!=='string'||!owner.actorId||r.id!==u.id||m.unitId!==u.id||
      m.sourceSnapshotId!==owner.sourceSnapshotId||m.modelPath!==u.model?.split(',')[0])
    throw new Error('CN creator collider source identities do not match');
  const values=typeof r.colliderList==='string'?r.colliderList.split('|').map(value=>value.trim()===''?NaN:Number(value)):[];
  if(values.length!==4||!values.every(value=>Number.isFinite(Math.fround(value)))||values[2]<0||values[3]<=0)
    throw new Error('CN creator collider requires its native four-value runtime capsule');
  const [x,z,radius,height]=values.map(Math.fround);
  return {policy:'source-stationary-creator-collider-reference',sourceSnapshotId:owner.sourceSnapshotId,
    actorId:owner.actorId,unitId:u.id,colliderIndex:0,shapeType:'CapsuleCollider',
    localCenter:{x,y:Math.fround(height/2),z},radius:Math.min(radius,Math.fround(height/2)),height,
    runtimeTable:'unit_collider_runtime',modelSource:structuredClone(m),geometryObserved:false};
}

// Native line movement with zero speed leaves the contact sphere at its
// birth point in the declared fixed-formation Pet reference.
function petBulletCamp(request,definition){
  const filter=definition.bulletFilterType?.rawValue;
  return filter===0?({2:'ally',3:'any'})[request.nativePetSkillTargetType]:
    ({2:'ally',3:'ally-no-self',4:'self',5:'any',6:'any-no-self'})[filter];
}

function resolveBoundSphere(definition,sourcePose){
  const geometry=definition.collision?.geometry;
  const toggles=sourcePose?.nativeCreatorFollow===true;
  if(!sourcePose?.nativeDescendantPose||(!(toggles&&geometry?.collision===false)&&geometry?.collision!==true)||
      geometry.collisionType?.rawValue!==1||geometry.bulletCollisionState?.rawValue!==0||geometry.keyBulletCollisionInfos?.length!==0||
      !Number.isFinite(geometry.radius)||geometry.radius<=0||!['x','y','z'].every(axis=>Number.isFinite(geometry.colliderOffset?.[axis]))||
      definition.branches.some(branch=>branch.actions.some(action=>action.actionType===10||action.actionType===9&&
        !(toggles&&action.colliderModification?.modifyColliderInfo===false&&typeof action.colliderModification.collider==='boolean'))))return null;
  return {radius:geometry.radius,offset:geometry.colliderOffset};
}

export function resolveCnSweptPetBulletContact({request,definition,sourcePose}){
  const camp=petBulletCamp(request,definition),sphere=resolveBoundSphere(definition,sourcePose);
  if(!camp||!sphere)return null;
  return {policy:'source-fixed-camp-swept-sphere-reference',camp,...sphere};
}

const battleRecipientMasks={hero:2n,pet:2048n,enemy:16384n};
export function acceptsCnBulletElementRecipient(element,kind){
  // BaseElement.Parse reads affectedEntityTypeData; EntityUtility tests
  // the bit for the actual executor. NONE leaves the executor unrestricted.
  const bit=battleRecipientMasks[kind],raw=element?.data?.fields?.affectedEntityTypeData;
  if(!bit||!(typeof raw==='string'&&/^-?\d+$/.test(raw)||Number.isSafeInteger(raw)))
    throw new Error('CN mixed-camp element requires its source mask and resolved recipient');
  const mask=BigInt(raw);
  return mask===0n||(mask&bit)!==0n;
}

export function resolveCnPetTerrainContact(definition,sourcePose){
  const sphere=resolveBoundSphere(definition,sourcePose),groundHeight=sourcePose?.groundHeight;
  if(!sphere||!Number.isFinite(groundHeight)||!Number.isFinite(definition.repeatObstacleTime)||definition.repeatObstacleTime<0||
    !definition.branches.some(branch=>branch.conditions.some(c=>c.conditionType?.rawValue===12&&(c.collisionEntityType&8))))return null;
  return {policy:'source-fixed-terrain-swept-sphere-reference',groundHeight,repeatMs:definition.repeatObstacleTime,...sphere};
}

export function resolveCnStationaryPetBulletContact({request,definition,fieldFrame}){
  const camp=petBulletCamp(request,definition);
  const parent=request.nativePetParentEmitterFrame;
  const origin=request.parentBulletInstanceId?parent:request.nativePetPlacement;
  if(!camp||!origin||!Number.isFinite(fieldFrame?.groundHeight)||
    request.parentBulletInstanceId&&parent.bulletInstanceId!==request.parentBulletInstanceId)return null;
  const shoot=request.shooter,movement=definition.initialMovement,geometry=definition.collision?.geometry;
  const zero=vector=>vector?.x===0&&vector.y===0&&vector.z===0;
  const anchor=request.nativePetAreaAnchor;
  if(shoot.bindBone!==false&&(!anchor||anchor.boneName!==shoot.boneNameVS?.value||parent||shoot.isBakeBones!==false)||
      shoot.worldCenter!==false||shoot.isLocalRotation!==false||shoot.positionType?.rawValue!==0||
      shoot.lookAtType?.rawValue!==0||shoot.shotLayoutType?.rawValue!==1||!Number.isSafeInteger(shoot.bulletCount)||shoot.bulletCount<1||
      !Number.isSafeInteger(request.shootSlotId)||request.shootSlotId<0||request.shootSlotId>=shoot.bulletCount||
      !Number.isFinite(shoot.horDistance)||movement?.bulletMoveType?.rawValue!==0||movement.bulletTargetType?.rawValue!==0||
      movement.speedType?.rawValue!==0||movement.speed!==0||movement.baseShooter!==false||
      geometry?.collisionType?.rawValue!==1||geometry.bulletCollisionState?.rawValue!==0||
      geometry.keyBulletCollisionInfos?.length!==0||!Number.isFinite(geometry.radius)||geometry.radius<=0||
      !zero(geometry.colliderOffset)&&!zero(shoot.shootDir))return null;
  const ground=movement.bulletAdGroundParameter?.fields;
  const parallel=Math.fround((request.shootSlotId-(shoot.bulletCount-1)/2)*shoot.horDistance);
  if(parallel!==0&&!zero(shoot.shootDir))return null;
  const axes=['x','y','z'];
  if(!axes.every(axis=>Number.isFinite(shoot.shootOffset?.[axis])&&Number.isFinite(geometry.colliderOffset?.[axis])))return null;
  const position=transformCnBulletFrameOffset(origin,Object.fromEntries(axes.map(axis=>[axis,
    Math.fround(shoot.shootOffset[axis]+(anchor?.boneLocalPosition[axis]??0)+(axis==='x'?parallel:0))])));
  if(ground?.adhereGroundType?.rawValue===1){
    // ForwardFollowGround casts 30 m down from y + 10 on the first move.
    // A zero-speed line on the reference plane stays at the resulting height.
    const elevation=fieldFrame.groundHeight+ground.groundHeight;
    if(!Number.isFinite(elevation)||Math.abs(position.y-elevation)>5||position.y+10-fieldFrame.groundHeight>30||
        position.y+10<fieldFrame.groundHeight)return null;
    position.y=Math.fround(elevation);
  }else if(ground?.adhereGroundType?.rawValue!==0)return null;
  for(const branch of definition.branches){
    if(branch.conditions.some(condition=>condition.conditionType?.rawValue!==3&&!(condition.conditionType?.rawValue===12&&
      condition.collisionEntityType>0&&(condition.collisionEntityType&~7)===0)))return null;
    for(const action of branch.actions){
      if(action.maxCount===0)continue;
      if(action.actionType===0){
        if(!branch.conditions.some(condition=>condition.conditionType?.rawValue===12)||!action.elements.length||
          action.elements.some(element=>element.status!=='unique'||!['ConfigTChangePropertyElementParams','ConfigTBuffElementParams',
            'ConfigTDamageElementParams','ConfigTTriggerElementParams','ConfigTShieldElementParams'].includes(element.sources?.[0]?.type)))return null;
      }else if(![2,7,11].includes(action.actionType)&&!(action.actionType===9&&action.colliderModification?.modifyColliderInfo===false))return null;
    }
  }
  const center=transformCnBulletFrameOffset({...origin,position},geometry.colliderOffset);
  return {policy:'source-fixed-position-pet-sphere-contact-reference',camp,center,radius:geometry.radius};
}

export function createCnBulletReferenceBinding({bulletGraph,targetObjects,owner}){
  const hasCreator=bulletGraph.bullets.some(b=>b.initialMovement?.bulletTargetType?.rawValue===3||
    b.branches.some(branch=>branch.actions.some(a=>a.actionType===4&&a.movement?.bulletTargetType?.rawValue===3)));
  const creator=hasCreator?creatorColliderReference(owner):null;
  const presentationElements=new Set(targetObjects.filter(object=>object.source.type==='ConfigTFxElementParams'&&
    [0,1].includes(object.data.fields.fxElementType?.rawValue)&&object.data.fields.stateType===0)
    .map(object=>object.data.fields.elementConfigId));
  const objectsBySource=new Map(targetObjects.map(object=>[object.key??`${object.source.assetPath}|${object.source.localId}`,object]));
  const resolveRangeLink=(element,branch)=>{
    if(element.status!=='unique'||element.sources?.length!==1||element.sources[0].type!=='ConfigTLinkElementParams')return null;
    const source=element.sources[0],fields=objectsBySource.get(`${source.assetPath}|${source.localId}`)?.data?.fields;
    if(!fields||fields.startPointType?.rawValue!==1||fields.endPointType?.rawValue!==1||fields.maxLimit<1||
        fields.deleteChildElement!==false||!Number.isSafeInteger(fields.time)||fields.time<=0||
        !branch.conditions.some(condition=>condition.conditionType?.rawValue===11&&condition.intervalTime>=fields.time)||
        !fields.injectElementDataList?.length)return null;
    const targets=fields.injectElementDataList.map(ref=>{
      const key=`${ref.assetPath}|${ref.localId}`,object=objectsBySource.get(key);
      const elementId=object?.data?.fields?.elementConfigId;
      return !ref.null&&Number.isSafeInteger(elementId)&&elementId>0?
        {elementId,type:object.source.type,sourceKey:key,resolved:true}:null;
    });
    return targets.every(Boolean)?{elementId:element.elementId,durationMs:fields.time,targets}:null;
  };
  return {policy:'preloaded-stationary-reference',stepMs:20,
    ...(creator?{creatorTargetsByActorId:{[creator.actorId]:creator}}:{}),
    shooterClock:{policy:'native-shooter-global-grid-reference',stepMs:20,phaseOrder:'next-world-update-after-creation',
      globalTimePolicy:'float32-world-seconds-reference',ownerPolicy:'valid-alive-reference',campEntityGlobalScale:1,
      ignoreGlobalTimeScale:false,maxFixedUpdateFrame:1,
      ringReference:{policy:'seeded-per-emitter-local-ring-reference',seed:12345,worldPoseObserved:false,randomStateObserved:false}},
    catalog:{...bulletGraph,bullets:bulletGraph.bullets.map(({data,...bullet})=>({...bullet,
      ...(data?.fields?.bulletFilterType?{bulletFilterType:data.fields.bulletFilterType}:{}),
      ...(data?.fields?.repeatObstacleTime!=null?{repeatObstacleTime:data.fields.repeatObstacleTime}:{}),
      ...(data?.fields?.bulletType?.rawValue===1?{linkBulletInfo:data.fields.linkBulletInfo?.fields}:{}),
      branches:bullet.branches.map(branch=>({...branch,actions:branch.actions.map(action=>{
        if(action.actionType===1&&action.elements.length){
          const links=action.elements.map(element=>resolveRangeLink(element,branch));
          if(links.every(Boolean))return {...action,nativeRangeLinks:links};
        }
        if(action.actionType!==12||action.customVariableChanges)return action;
        const raw=data?.fields?.bulletLogicObjects?.[branch.index]?.fields?.actionObjects?.[action.ordinal]?.fields;
        if(raw?.actionType?.rawValue!==12)throw new Error('CN bullet variable change has no matching source action');
        return {...action,customVariableChanges:raw.actionModifyCustomVariable?.fields?.customVariables??[]};
      })})),
      presentationElementIds:[...new Set(bullet.branches.flatMap(branch=>branch.actions.filter(action=>[0,1].includes(action.actionType))
        .flatMap(action=>action.elements.map(element=>element.elementId).filter(id=>presentationElements.has(id)))))],
      initialRotation:Object.fromEntries(['bulletRotateTargetType','angularSpeedType','angularSpeed']
        .filter(key=>data?.fields?.[key]!=null).map(key=>[key,data.fields[key]])),initialMovement:{...bullet.initialMovement,
      ...Object.fromEntries(['shooterOffset','forceToDecoyTarget','followMainControl',
        ...(bullet.initialMovement?.bulletMoveType?.rawValue===1?['g']:[]),
        ...(bullet.initialMovement?.bulletMoveType?.rawValue===3?
          ['bulletTransformTargetType','bulletRotateTargetType','targetOffset','targetEur','maxTransformDistance','decoyTargetDistance']:[])]
        .filter(key=>data?.fields?.[key]!=null).map(key=>[key,data.fields[key]]))}}))},
    templates:bulletGraph.bullets.map(bullet=>{
      const p=bullet.initialMovement;
      const lineDistance=p?.bulletMoveType?.rawValue===0&&p.bulletTargetType?.rawValue===0&&p.speedType?.rawValue===0&&
        Number.isFinite(p.speed)&&p.baseShooter===false&&p.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0&&
        bullet.branches.some(branch=>branch.conditions.some(c=>c.conditionType?.rawValue===2&&c.moveValueType?.rawValue===0&&Number.isFinite(c.moveDistance)))&&
        !bullet.branches.some(branch=>branch.actions.some(action=>action.actionType===4));
      return {bulletId:bullet.bulletId,contactPolicy:'stationary-assumed-contact-reference',entityTypeMask:1,
      conditionState:'source-bullet-instance',
      ...(lineDistance||[0,2,3].includes(p?.bulletMoveType?.rawValue)&&bullet.branches.some(branch=>branch.conditions.some(c=>c.conditionType?.rawValue===5))?
        {motion:{clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0,...(lineDistance?{lineDistanceReference:true}:{})}}:{}),
      logicIntervalSeconds:.02,conditions:{},recoveryIdsBySource:Object.fromEntries(targetObjects.map(object=>[
        object.key??`${object.source.assetPath}|${object.source.localId}`,String(bullet.bulletId)]))};}),
    descendants:{maxDepth:64,maxInstances:512}};
}
