import {createCnFeedbackProgramSession,compileCnV2ProgramRuns} from '../mechanics/cnActionProgramLifecycle';
import {createCnSharedFreezeWorld} from '../mechanics/cnFreezeClock';
import {resolveCnCultivationContexts} from '../mechanics/cnCultivationAttributes';
import {prepareCnIndependentRun,finishCnIndependentRequest,resolveCnIndependentOwnExecution} from './cnIndependentProgramSource';
import {finishCnMainSkillLifetime} from '../mechanics/cnMainSkillLifecycle';
import {createCnPlayerSwitchExitRuntime} from '../mechanics/cnPlayerSwitchExit';
import {createCnSharedBulletRuntime,CN_BULLET_WORLD_TIME_FLAGS} from './cnSharedBulletRuntime';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {createCnStandingHeroCapsule,intersectsCnRecoverBallBoxCapsule,projectCnContactCapsules,intersectsCnContactSphere,intersectsCnSweptContactSphere,
  createCnFixedV2ContactArea,intersectsCnFixedV2ContactArea} from '../mechanics/cnCollisionGeometry';
import {transformCnBulletFrameOffset} from '../mechanics/cnBulletShootClock';
import {createCnWorldTimeScaleSession} from '../mechanics/cnWorldTimeScale';
import {bindCnPetOrdinaryBulletSources,createCnPetCommandRuntime,prepareCnPetCommands} from '../mechanics/cnPetCommandRuntime';
import {resolveCnNativeAreaSource} from '../mechanics/cnNativeAreaElement';
import {getCnPetCommandAction} from '../../domain/cnPetPlanning';
import betaPetContactCatalogue from '../../data/generated/cn3217420PetContactCapsules.json';
import livePetContactCatalogue from '../../data/generated/cn35102511PetContactCapsules.json';
import {isCnLive35102511Build} from './cnSourceSnapshot';

// Explicit fixed-panel world reference. Main entity updates precede independent
// entities in birth order. This does not infer the client's global entity order.
export function compileCnSharedIndependentPrograms({runs,scenario,contract,petEnergyContext,captureCnTimelineReview}) {
  contract=resolveCnCultivationContexts({scenario,contract});
  const policy=contract.independentPrograms,step=policy.stepMs;
  const snapshots=policy.attributeSnapshotPolicy==='creation-actor-battle-properties';
  const team=contract.teamSwitches?.policy==='source-team-switch-actions-reference';
  if(policy.attributeSnapshotPolicy!=null&&!snapshots)throw new Error('CN independent attribute snapshot policy is not bound');
  if(!Number.isSafeInteger(step)||step<1||step>1000||!Number.isSafeInteger(policy.maxInstances)||policy.maxInstances<1||
      policy.entityOrder!=='main-before-independent-birth-order'||!team&&scenario.actors.length!==1||
      !Number.isSafeInteger(scenario.time.durationMs)||scenario.time.durationMs%step!==0||
      (contract.automaticActorProperties||contract.automaticBuffSkillIndices)&&!snapshots||contract.nativeEquipment||
      scenario.actors.some(a=>a.staticScope!=null&&!(snapshots&&a.staticScope==='native-cultivation'&&a.cnCultivationAttributes)))
    throw new Error('CN shared independent world requires fixed panels, grid clock, explicit entity order and instance bound');
  // A switch-only team prefix still advances the original exit graph. An
  // incoming action must not be required to discover an outgoing idle cast.
  if(!runs.length&&!team&&!contract.nativePetCommands)return compileCnV2ProgramRuns([]);
  const originals=new Map(runs.map(r=>[r.actionId,r])),actions=scenario.actions.filter(a=>originals.has(a.id)).sort((a,b)=>a.startMs-b.startMs);
  if(originals.size!==runs.length||actions.length!==runs.length||actions.some((a,i)=>!team&&a.actorId!==scenario.actors[0].id||
      a.startMs%step!==0||a.endMs%step!==0||a.endMs<a.startMs||a.endMs===a.startMs&&a.cnInstantCounterSource!==true||
      actions.slice(0,i).some(previous=>previous.actorId===a.actorId&&a.startMs<previous.endMs)))
    throw new Error('CN shared independent main actions require unique sequential source actions on the world grid');
  const config=runs[0]?.clock?.freezeFeedback??((team||contract.nativePetCommands)?contract.automaticActionPrograms?.freezeFeedback:null);
  if(!config||runs.some(r=>r.clock?.freezeFeedback?.enemyId!==config.enemyId||r.executionEntityId&&r.executionEntityId!==r.actorId))
    throw new Error('CN shared independent world requires common native freeze feedback');
  const preparedPets=prepareCnPetCommands({scenario,binding:contract.nativePetCommands,stepMs:step});
  const live=isCnLive35102511Build(scenario.build);
  const petContactCatalogue=live?livePetContactCatalogue:betaPetContactCatalogue;
  const bulletBinding=bindCnPetOrdinaryBulletSources(preparedPets,contract.automaticBulletBirths);
  const entityFlags={...config.entityFlags,...(bulletBinding?{bullet:CN_BULLET_WORLD_TIME_FLAGS}:{})};
  const timeScaleClock=createCnWorldTimeScaleSession({scenario,clock:{stepMs:step}});
  const world=createCnSharedFreezeWorld({entityFlags,timeScaleClock,readEntityTimeReference:({kind,id})=>({campType:kind==='enemy'?1:2,
    entityType:kind==='bullet'?20:kind==='enemy'?14:scenario.actors.some(actor=>actor.id===id)?1:preparedPets?.byId.has(id)?11:17})});
  for(const action of actions) {
    const r=originals.get(action.id),ticks=r.clock.ticks;
    world.assertClockPolicy(r.clock.freezeFeedback.entityFlags);
    if(r.clock.initialFrame.timeMs!==action.startMs||r.clock.initialFrame.frameIndex!==0||r.interruptAtEnd!==true||
        ticks.length!==(action.endMs-action.startMs)/step||ticks.some((t,i)=>t.timeMs!==action.startMs+(i+1)*step||
          t.executionAllowed!==true||t.globalScale!==1||t.deltaSeconds!==step/1000||t.globalDeltaSeconds!==step/1000||t.localDeltaSeconds!==step/1000||
          t.fixedDeltaSeconds!==1/scenario.time.fps||t.maxFixedUpdateFrame!==1))
      throw new Error('CN shared independent world cannot replace incompatible action clocks');
  }
  const output={events:[],receipts:[],unhandled:[],journal:[],clocks:[],freezeRequests:[],spawns:[],mainSkillLifecycles:[],
    formSelections:runs.flatMap(r=>r.formSelection?[r.formSelection]:[])};
  const jointRequests=(scenario.cnPostCounterInputDerivations??[]).flatMap(row=>row.jointStrike?[row.jointStrike]:[]);
  const jointByTime=new Map(jointRequests.map(request=>[request.timeMs,request]));
  const jointByCast=new Map(jointRequests.map(request=>[request.castAtMs,request]));
  const active=[],children=[],seen=new Set(),worldTimeScaleOperations=[];let exitRuntime;
  const fieldHeroAt=(actor,timeMs,sourceSequencePath)=>actor.initialHp!==0&&
    (exitRuntime?exitRuntime.isActorOnField(actor.id,timeMs,sourceSequencePath):actor.id===scenario.actors[0].id);
  const petContactCapsule=pet=>{
    const source=pet?.source.unitSource,capsule=petContactCatalogue.unitCapsules[source?.id];
    if(!pet?.placement||!capsule||capsule.assetPath!==`Assets/ResourcesAssets/${source.model.split(',')[0]}`)return null;
    const modelScale=capsule.modelScale??(live?source.modelScale:'1|1|1');
    if(modelScale!==source.modelScale)return null;
    if(!live||capsule.modelScale)return capsule;
    const scales=modelScale.split('|').map(Number);
    return scales.length===3&&scales.every(value=>Number.isFinite(value)&&value>0&&value===scales[0])?
      {...capsule,modelScale}:null;
  };
  const petModelScale=capsule=>Number(capsule.modelScale?.split('|')[0]??1);
  const projectPetCapsule=(capsule,placement)=>{
    const halfYaw=placement.rotationEuler.y*Math.PI/360;
    const rotation={x:0,y:Math.fround(Math.sin(halfYaw)),z:0,w:Math.fround(Math.cos(halfYaw))};
    const capsules=[capsule,...(capsule.additionalCapsules??[])].map(body=>({...body,axis:1}));
    return projectCnContactCapsules({capsules,position:placement.position,rotation,scale:petModelScale(capsule)});
  };
  const readPetContactCandidates=({camp,instanceId,allowMissing=false,includeOffField=false,creatorPlacement,readCreatorPlacement})=>{
    const heroSource=contract.automaticActionPrograms?.friendlyTargetReference,field=preparedPets?.fixedOwnerFrame;
    if(heroSource?.sourceSnapshotId!==scenario.sourceSnapshot?.id||field?.sourceSnapshotId!==scenario.sourceSnapshot?.id||
        petContactCatalogue.build!==scenario.build||!preparedPets.byId.get(instanceId)?.placement||
        !allowMissing&&!petContactCapsule(preparedPets.byId.get(instanceId)))return null;
    const candidates=[];
    if(camp!=='self')for(const actor of scenario.actors){
      if(actor.initialHp===0)continue;
      const raw=heroSource.collidersByActorId?.[actor.id];
      if(!raw){
        if(!allowMissing)return null;
        candidates.push({id:actor.id,kind:'hero',actor,capsules:null});
        continue;
      }
      const {radius,height,rootTransformOffset:o,pose}=createCnStandingHeroCapsule(raw);
      candidates.push({id:actor.id,kind:'hero',actor,capsules:projectCnContactCapsules({capsules:[{radius,height,axis:1,
        center:{x:o.x,y:Math.fround(o.y+Math.fround(height*.5)),z:o.z}}],...pose})});
    }
    for(const pet of preparedPets.byId.values()){
      if(camp==='self'&&pet.id!==instanceId||camp.endsWith('no-self')&&pet.id===instanceId)continue;
      const capsule=petContactCapsule(pet);
      if(!capsule){
        if(!allowMissing)return null;
        candidates.push({id:pet.id,kind:'pet',pet,capsules:null});
        continue;
      }
      const placement=pet.id===instanceId&&creatorPlacement?.instanceId===pet.id?creatorPlacement:pet.placement;
      candidates.push({id:pet.id,kind:'pet',pet,sourceCapsule:capsule,capsules:projectPetCapsule(capsule,placement)});
    }
    if(camp.startsWith('any')){
      const target=field.targetPoint,body=target?.body;
      if(!target||target.id!==scenario.enemy.id)return null;
      const capsules=body?projectCnContactCapsules({capsules:body.capsules,position:target.position,
        rotation:target.rotation,scale:body.modelScale}):[{start:target.position,end:target.position,radius:0}];
      candidates.unshift({id:target.id,kind:'enemy',capsules});
    }
    return (timeMs,sourceSequencePath)=>{
      if(includeOffField)return candidates;
      const visible=candidates.filter(candidate=>{
        if(candidate.kind==='hero'&&!fieldHeroAt(candidate.actor,timeMs,sourceSequencePath))return false;
        if(candidate.kind==='pet'&&(!candidate.pet.field.visible||candidate.pet.banish))return false;
        return true;
      });
      const placement=readCreatorPlacement?.(timeMs);
      return placement?visible.map(candidate=>candidate.id===instanceId&&candidate.sourceCapsule?
        {...candidate,capsules:projectPetCapsule(candidate.sourceCapsule,placement)}:candidate):visible;
    };
  };
  const readPetContactScene=selection=>{
    const candidates=readPetContactCandidates(selection);
    if(!candidates)return null;
    return (sphere,timeMs,path)=>candidates(timeMs,path).filter(candidate=>sphere.start?
      intersectsCnSweptContactSphere(sphere,candidate.capsules):intersectsCnContactSphere(sphere,candidate.capsules))
      .map(({id,kind})=>({id,kind}));
  };
  const petV2Contacts=new Map();
  const resolvePetFriendlyTargets=({instance,instruction,frameIndex,timeMs,sourceSequencePath})=>{
    if(!petV2Contacts.has(instance.id)){
      const candidates=readPetContactCandidates({camp:'friendly',instanceId:instance.id,allowMissing:true});
      if(!candidates)throw new Error('奇波友方V2注入缺少当前队伍出战胶囊参考');
      petV2Contacts.set(instance.id,{candidates,areas:new WeakMap()});
    }
    const {candidates,areas}=petV2Contacts.get(instance.id);
    if(!areas.has(instruction))areas.set(instruction,createCnFixedV2ContactArea({instruction,placement:instance.placement,
      groundHeight:preparedPets.fixedOwnerFrame.groundHeight}));
    const area=areas.get(instruction)(frameIndex);
    const onField=candidates(timeMs,sourceSequencePath);
    const unboundTargetIds=onField.filter(candidate=>!candidate.capsules).map(candidate=>candidate.id);
    // TargetPriorityComparer considers these Hero/Pet pairs equal. The fixed
    // field uses its declared formation order for eligible collider ties.
    const targets=onField.filter(candidate=>candidate.capsules&&intersectsCnFixedV2ContactArea(area,candidate.capsules))
      .map(({id,kind})=>({id,kind}));
    return {kind:'pet-v2-contact',policy:'source-pet-v2-contact-reference',targets,area,geometryObserved:false,unboundTargetIds};
  };
  const petRuntime=createCnPetCommandRuntime({prepared:preparedPets,scenario,contract,world,
    freezeConfig:{...config,entityFlags},stepMs:step,output,energyContext:petEnergyContext,resolveFriendlyTargets:resolvePetFriendlyTargets,
    captureCnTimelineReview,
    elementDeltaAt:timeScaleClock.elementDeltaAt,
    emitProjectile:request=>bulletRuntime.addEmitter(request,request.nativePetInstanceId),
    observeTimeScale:operation=>{
      output.unhandled.push(operation);
      worldTimeScaleOperations.push(operation);
      timeScaleClock.observe([operation]);
    }});
  const bulletFreezeObjects=contract.targetInjections?.objects??config.objects;
  const sharedFreezeObjects=preparedPets?Array.from(new Map([...bulletFreezeObjects,...preparedPets.objects.values()]
    .map(object=>[`${object.source.assetPath}|${object.source.localId}`,object])).values()):bulletFreezeObjects;
  const bulletRuntime=bulletBinding?createCnSharedBulletRuntime({scenario,binding:bulletBinding,
    freezeWorld:world,freezeConfig:{...config,entityFlags,objects:sharedFreezeObjects},
    projectOutput:preparedPets?.ordinaryProjectiles?petRuntime.projectProjectile:undefined,
    readOwnerCastStopped:petRuntime?.isCastStopped,
    readOwnerBulletBoardCast:petRuntime?.hasBulletBoardCast,
    readPetLaunchPose:petRuntime?.readLaunchPose,
    readPetFixedAreaAnchor:petRuntime?.readFixedAreaAnchor,
    applyFriendlyBulletResources:petRuntime?.applyFriendlyBulletResources,
    readPetContactScene,
    readPetCreatorFrame:(instanceId,creatorPlacement)=>{
      const pet=preparedPets?.byId.get(instanceId),capsule=petContactCapsule(pet);
      if(!capsule||capsule.additionalCapsules?.length||!pet.field.visible)return null;
      const placement=creatorPlacement?.instanceId===pet.id?creatorPlacement:pet.placement;
      const scale=petModelScale(capsule);
      const center=Object.fromEntries(Object.entries(capsule.center).map(([axis,value])=>[axis,Math.fround(value*scale)]));
      return {position:transformCnBulletFrameOffset(placement,center),rotationEuler:placement.rotationEuler};
    },
    readCreatorCollider:({actorId,timeMs})=>{
      const hero=scenario.actors.find(actor=>actor.id===actorId);
      const sourceSequencePath=[timeMs/step,exitRuntime?.independentPhase??3];
      return {valid:!!hero&&hero.initialHp!==0,
        enabled:!!hero&&(exitRuntime?exitRuntime.isActorOnField(actorId,timeMs,sourceSequencePath):actorId===scenario.actors[0].id),
        policy:'source-formation-field-collider-reference',sourceSequencePath,hostPhaseObserved:false};
    },
    readFreezeReference:(actorId,petId)=>{
      const pet=preparedPets?.byId.get(petId);
      return pet?.batch?{policy:'source-direct-behavior-owner-control-reference',ownerActorId:pet.ownerActorId,
        heroActorIds:scenario.actors.map(actor=>actor.id),nonHeroBackground:false}:
        runs.find(run=>run.actorId===actorId)?.freezeEntityReference;
    },
    readOwnerState:entityId=>{
      const hero=scenario.actors.find(actor=>actor.id===entityId);
      if(hero)return {exists:true,valid:true,active:true,isMainControl:true,entityType:'Hero',
        ownerEntityId:hero.id,policy:'stationary-local-player-valid-alive-reference'};
      const pet=preparedPets?.byId.get(entityId);
      if(pet)return {exists:true,valid:true,active:true,isMainControl:true,entityType:'Pet',
        ownerEntityId:pet.ownerActorId,policy:'stationary-living-pet-owner-reference'};
      const child=children.find(entry=>entry.prepared.instanceId===entityId);
      if(child)return {exists:true,valid:true,active:true,isMainControl:true,entityType:'Independent',ownerEntityId:child.run.actorId,
        policy:'independent-present-reference-entity-removal-phase-unresolved'};
      return {exists:false,valid:false,active:false,isMainControl:true,entityType:'Unknown'};
    }}):null;
  const trackObservations={readWorldReceipts:()=>output.receipts,readWorldTargetEvents:()=>output.events,
    readWorldOperations:()=>worldTimeScaleOperations,readWorldBulletOwnEvents:()=>bulletRuntime?.readOwnEvents()??[]};
  const decorate=(entry,key,item)=>entry.prepared?{...item,independentInstanceId:entry.prepared.instanceId,
    ...(key==='spawns'&&entry.prepared.ownerFrameReference?{independentOwnerFrame:entry.prepared.ownerFrameReference}:{}),
    ...(key==='spawns'&&entry.prepared.bulletOwnerReference?{independentBulletOwner:entry.prepared.bulletOwnerReference}:{}),
    ...(key==='receipts'?{injectionTargetActorId:entry.run.actorId,injectionOwnerRouting:'native-owner-or-self',
      independentOwnExecution:resolveCnIndependentOwnExecution(entry.prepared,item),
      ownElementCount:entry.run.program.instructions.find(i=>i.ordinal===item.ordinal)?.ownElements?.length??0}:{})}:item;
  const append=(entry,delta,lifecycles=[])=>{
    for(const key of ['events','receipts','unhandled','journal','freezeRequests','spawns'])
      output[key].push(...(key==='unhandled'&&petRuntime?delta[key].filter(item=>!petRuntime.observeHeroCommandFrame(item)&&
        (entry.prepared||!petRuntime.observeHeroResponseFrame(item,entry.run.actorId))):delta[key])
        .map(item=>decorate(entry,key,item)));
    const culls=delta.unhandled.filter(op=>op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData').map(op=>decorate(entry,'unhandled',op));
    worldTimeScaleOperations.push(...culls);timeScaleClock.observe(culls,lifecycles);
    if(bulletRuntime&&contract.automaticBulletBirths)for(const request of delta.spawns)bulletRuntime.addEmitter(decorate(entry,'spawns',request),
      entry.prepared?.instanceId??entry.run.actorId);
    if(exitRuntime&&!entry.prepared)exitRuntime.observe({actorId:entry.run.actorId,operations:delta.unhandled});
    for(const request of delta.journal.filter(j=>j.kind==='independent-skill-request')) {
      if(entry.prepared||seen.has(request.id)||seen.size>=policy.maxInstances)throw new Error('CN shared independent birth identity or bound violated');
      seen.add(request.id);
      const base=originals.get(request.actionId),original=base.resolveSourcePrefixRun?entry.original:base;
      const prepared=prepareCnIndependentRun({request,original,scenario,contract,policy,withTicks:false});
      if(prepared.child.program.instructions.some(i=>prepared.child.selectedOrdinals.includes(i.ordinal)&&i.startFrame<=request.startFrame))
        throw new Error('CN shared independent reference requires deferred source windows after birth');
      const child={run:prepared.child,prepared,request,birth:request.timeMs,rank:children.length,closed:false};
      if(child.run.trackGroupSelection?.includeCurrentReceipts)child.run.trackGroupSelection={...child.run.trackGroupSelection,...trackObservations};
      child.session=createCnFeedbackProgramSession(child.run,undefined,{freezeWorld:world});
      children.push(child);active.push(child);
      Object.assign(request,{instancePending:false,instanceId:prepared.instanceId,creationPanel:structuredClone(prepared.context)});
      if(request.skillId===11200213){
        // The protocol observes a separate cast for this summon. Its scoring
        // candidate does not select any extra instructions in the child.
        for(const track of original.program.instructions.filter(row=>row.behaviorType==='ConfigCullEntityTimeScaleData'&&
          row.fields.independentUse===false&&row.fields.frameCount>0)){
          output.journal.push({kind:'cn-independent-clock-candidate',timeMs:request.timeMs+track.startFrame*1000/60,
            frames:track.fields.frameCount,reference:{skillId:request.skillId,castId:request.id,
              executionEntityId:prepared.instanceId,sourceKey:track.sourceKey,ordinal:track.ordinal}});
        }
      }
      output.unhandled=output.unhandled.filter(o=>o.requestId!==request.id);
      append(child,child.session.drain());
    }
  };
  const close=(entry,playerSwitchStop=null)=>{
    if(entry.closed)return;
    const result=entry.session.finish();entry.closed=true;
    const clock={actionId:entry.run.actionId,journal:result.clockJournal,finalFrame:result.finalFrame,remainderSeconds:result.remainderSeconds,
      phaseOrder:'shared-freeze-before-action',completedPolicy:'release-before-action'};
    output.clocks.push(decorate(entry,'clocks',clock));
    let lifecycle;
    if(!entry.prepared) {
      const sourceInputInterrupted=[...(scenario.cnBridgeDerivations??[]),...(scenario.cnCounterDerivations??[]),
        ...(scenario.cnPostCounterInputDerivations??[]),...(scenario.cnTriggeredSkillDerivations??[])].some(d=>d.sourceActionId===entry.run.actionId);
      lifecycle=finishCnMainSkillLifetime({run:entry.run,clock,sourceInputInterrupted,playerSwitchStop});
      if(lifecycle)output.mainSkillLifecycles.push(lifecycle);
    }
    if(entry.prepared)finishCnIndependentRequest({request:entry.request,prepared:entry.prepared,clock,scenario,contract,policy,
      scope:snapshots?'single-owner-creation-attributes-shared-world-reference':'single-owner-fixed-panel-shared-world-reference'});
    append(entry,entry.session.drain(),lifecycle?[lifecycle]:[]);
  };
  exitRuntime=createCnPlayerSwitchExitRuntime({scenario,contract,sourceActions:actions,
    readMainSkill:actorId=>{
      const entry=active.find(e=>!e.closed&&!e.prepared&&e.run.actorId===actorId);
      return entry?{...entry.run,frameIndex:entry.session.snapshot().frameIndex}:null;
    },
    stopMainSkill:(actorId,stop)=>{
      const entry=active.find(e=>!e.closed&&!e.prepared&&e.run.actorId===actorId);
      if(entry)close(entry,stop);
    }});
  const resolveFriendlyTargets=({instruction,timeMs,sourceSequencePath})=>{
    const reference=contract.automaticActionPrograms?.friendlyTargetReference,f=instruction.fields;
    if(reference?.policy!=='source-active-standing-hero-capsules-reference'||reference.sourceSnapshotId!==scenario.sourceSnapshot?.id||
        instruction.behaviorType!=='ConfigInjectToTargetBehaviorV2Data'||f.targetType?.rawValue!==2||f.injectType?.rawValue!==0||
        f.frameCount!==1||!Number.isSafeInteger(f.interval)||f.interval<0||f.maxTargetCount!==0||f.lockType?.rawValue!==0||f.positionType?.rawValue!==0||
        f.useRaycast!==false||f.verticalFollowTarget!==false||f.toGround!==false||
        !Number.isSafeInteger(f.toOwnMaxCount)||f.toOwnMaxCount<0||f.detectCountStructs?.length||
        !instruction.targetElements?.every(element=>['ConfigTBuffElementParams','ConfigTChangePropertyElementParams'].includes(element.type)))
      throw new Error('友方范围注入尚未绑定此来源形态');
    const vector=value=>Object.fromEntries(['x','y','z'].map(axis=>{
      const field=value?.[axis];if(field?.fractionalBits!==16||!/^[-]?\d+$/.test(field._serializedValue))throw new Error('友方范围缺少真实Q16几何');
      return [axis,Math.fround(Number(BigInt(field._serializedValue))/65536)];
    }));
    if(Object.values(vector(f.euler)).some(value=>value!==0))throw new Error('友方范围旋转尚未绑定');
    const box={size:vector(f.size),offset:vector(f.offset),pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1}};
    if(Object.values(box.size).some(value=>value<=0))throw new Error('友方范围需要实际非空源Box');
    const exits=exitRuntime?.snapshot().exits??[],controlled=team?resolveCnPlayerControlAt(contract.teamSwitchState.state,timeMs,sourceSequencePath)?.actorId:scenario.actors[0].id;
    const candidates=scenario.actors.filter(actor=>actor.initialHp!==0&&(actor.id===controlled||exits.some(exit=>
      exit.actorId===actor.id&&exit.timeMs<=timeMs&&timeMs<(exit.leftAtMs??Infinity))));
    const actorIds=candidates.filter(actor=>intersectsCnRecoverBallBoxCapsule({box,
      capsule:createCnStandingHeroCapsule(reference.collidersByActorId[actor.id])})).map(actor=>actor.id);
    return {kind:'native-v2-friendly-overlap',actorIds,box,policy:reference.policy,
      candidateActorIds:candidates.map(actor=>actor.id),bossAdmitted:false,geometryObserved:false};
  };
  const teamExitReleaseActionIds=team?new Set(contract.teamSwitchState.releases.filter(release=>release.triggered&&release.triggerPhase==='on-exit').map(release=>release.actionId)):null;
  const actionStartById=new Map(actions.map(a=>[a.id,a.startMs]));
  const teamExitReleaseByActorTime=team?new Map(contract.teamSwitchState.releases.filter(release=>release.triggered&&release.triggerPhase==='on-exit'&&actionStartById.has(release.actionId)).map(release=>[`${release.actorId}|${actionStartById.get(release.actionId)}`,release])):null;
  const acceptedSwitchByActorTime=team?new Set(contract.teamSwitchState.state.requests.filter(request=>request.accepted).map(request=>`${request.sourceActorId}|${request.timeMs}`)):null;
  const actionsByStartMs=new Map();
  for(const [index,action] of actions.entries()){
    const exitFlag=Boolean(teamExitReleaseActionIds?.has(action.id));
    let bucket=actionsByStartMs.get(action.startMs);
    if(!bucket){bucket=[];actionsByStartMs.set(action.startMs,bucket);}
    bucket.push({index,action,exitFlag});
  }
  const openAt=(timeMs,worldIndex,exitPhase=false)=>{
    const bucket=actionsByStartMs.get(timeMs);
    if(!bucket)return;
    for(const {index,action,exitFlag} of bucket)if(!team||exitFlag===exitPhase) {
      exitRuntime?.assertCanOpen(action,timeMs,worldIndex);
      let original=originals.get(action.id);
      if(original.resolveSourcePrefixRun){
        const playerSwitchExits=exitRuntime?.snapshot();
        original=original.resolveSourcePrefixRun({receipts:output.receipts.slice(),targetEvents:output.events.slice(),
          operations:worldTimeScaleOperations.slice(),mainSkillLifecycles:output.mainSkillLifecycles.slice(),
          freezeRequests:output.freezeRequests.slice(),playerSwitchExits,
          legacyRequired:false});
        const selection=output.formSelections.findIndex(form=>form.actionId===action.id);
        if(selection<0)output.formSelections.push(original.formSelection);else output.formSelections[selection]=original.formSelection;
      }
      const run={...original,selectedOrdinals:original.selectedOrdinals.filter(n=>original.program.instructions.find(i=>i.ordinal===n)?.fields?.independentUse!==true),
        clock:{...original.clock,initialFrame:{...original.clock.initialFrame,sourceSequencePath:[worldIndex,exitPhase?3:1,index]}}};
      const actor=scenario.actors.find(row=>row.id===action.actorId);
      const command=getCnPetCommandAction(actor?.characterId,scenario.sourceSnapshot?.id);
      if(command?.skillId===action.skillId){
        if(!petRuntime||run.program.controlId!==command.controlId)throw new Error('英雄指挥缺少出战搭档或当前控制轨');
        petRuntime.receiveHeroCommand({action,ordinal:index,path:run.clock.initialFrame.sourceSequencePath});
      }
      const entry={run,original,action,birth:timeMs,rank:index,closed:false};
      if(run.trackGroupSelection?.includeCurrentReceipts)run.trackGroupSelection={...run.trackGroupSelection,...trackObservations};
      entry.session=createCnFeedbackProgramSession(run,undefined,{freezeWorld:world,resolveFriendlyTargets});active.push(entry);append(entry,entry.session.drain());
      if(action.cnInstantCounterSource===true)close(entry);
    }
  };
  openAt(0,0);
  exitRuntime?.update(0);
  if(team)openAt(0,0,true);
  petRuntime?.update({timeMs:0},null,0);
  petRuntime?.applySkillTriggers(0,0);
  for(let timeMs=step,index=1;timeMs<=scenario.time.durationMs;timeMs+=step,index++) {
    const tick={timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:step/1000,globalDeltaSeconds:step/1000,localDeltaSeconds:step/1000,
      globalScale:1,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1,executionAllowed:true};
    timeScaleClock.beginFrame(timeMs);
    const phase=world.beginFrame(tick);
    bulletRuntime?.beginFrame(tick,phase);
    const advance=(entry,stage)=>{
      append(entry,entry.session.advance({...tick,sourceSequencePath:[index,stage,entry.rank]},phase));
      if(entry.session.snapshot().stopThresholdReached)close(entry);
    };
    for(let ai=0;ai<active.length;ai++){
      const entry=active[ai];
      if(entry.closed||entry.prepared||entry.action.endMs!==timeMs)continue;
      // A control-window cutoff is not the native SkillStop. Keep the main
      // player available to this frame's exit graph, which decides whether
      // to stop it or retain it under the executed swap state.
      if(acceptedSwitchByActorTime?.has(`${entry.run.actorId}|${timeMs}`))continue;
      advance(entry,0);
      const leaving=teamExitReleaseByActorTime?.get(`${entry.run.actorId}|${timeMs}`)??null;
      close(entry,leaving?{timeMs,requestId:leaving.switchActionId,reason:'hero-main-before-leave-skill-node'}:null);
    }
    const joint=jointByTime.get(timeMs),jointCast=jointByCast.get(timeMs);
    if(joint)petRuntime.beginJointStrike(joint,[index,0,Number.MAX_SAFE_INTEGER]);
    if(jointCast)petRuntime.castJointStrike(jointCast,[index,0,Number.MAX_SAFE_INTEGER]);
    openAt(timeMs,index);
    for(let ai=0;ai<active.length;ai++){const entry=active[ai];if(!entry.closed&&!entry.prepared&&entry.birth<timeMs)advance(entry,2);}
    exitRuntime?.update(timeMs);
    if(team)openAt(timeMs,index,true);
    for(let ci=0;ci<children.length;ci++){const entry=children[ci];if(!entry.closed&&entry.birth<timeMs)advance(entry,exitRuntime?.independentPhase??3);}
    petRuntime?.update(tick,phase,index);
    if(bulletRuntime){
      bulletRuntime.advance(tick,phase);const feedback=bulletRuntime.drainFeedback();
      if(feedback){output.freezeRequests.push(...feedback.freezeRequests);output.journal.push(...feedback.journal);}
    }
    petRuntime?.applySkillTriggers(timeMs,index);
  }
  for(const entry of active)close(entry);
  if(petRuntime){
    output.nativePetCommands=petRuntime.finish();
    const caster=[...preparedPets.byId.values()].find(pet=>pet.source.objects.some(element=>
      resolveCnNativeAreaSource(element)?.mode==='stationary-friendly-owned'));
    if(caster){
      const candidates=readPetContactCandidates({camp:'friendly',instanceId:caster.id,allowMissing:true,includeOffField:true});
      if(candidates)output.nativePetCommands.areaContactReference={groundHeight:preparedPets.fixedOwnerFrame.groundHeight,
        candidates:candidates().map(({id,kind,capsules})=>({id,kind,capsules}))};
    }
  }
  if(bulletRuntime){
    const {result,rootSpawns}=bulletRuntime.finish();output.bulletWorldRuns=result;
    output.spawns=contract.automaticBulletBirths?rootSpawns:[...output.spawns,...rootSpawns];
    const feedback=bulletRuntime.drainFeedback();if(feedback){output.freezeRequests.push(...feedback.freezeRequests);output.journal.push(...feedback.journal);}
  }
  if(exitRuntime)output.playerSwitchExits=exitRuntime.snapshot();
  output.worldClock={policy:policy.policy,stepMs:step,entityOrder:policy.entityOrder,phases:world.journal(),
    ...(bulletRuntime?{bulletEntityOrder:'birth-order-reference',bulletUpdatePhase:'after-main-and-independent-reference',
      bulletInstanceCount:bulletRuntime.snapshot().bulletCount,bulletTimeFlagsPolicy:'base-data-default-stationary-reference'}:{}),
    ...(snapshots?{attributeSnapshotPolicy:policy.attributeSnapshotPolicy}:{}),
    scope:'explicit-grid-and-entity-order-reference',independentInstanceCount:children.length};
  return output;
}
