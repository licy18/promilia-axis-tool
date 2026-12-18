import {createCnV2SingleTargetInjection} from './cnLayerInjections';
import {advanceCnNativeFrameBudget} from './cnNativeCurve';
import {createCnFreezeClock} from './cnFreezeClock';
import {createCnKeyFrameSingleTargetInjection} from './cnKeyFrameInjection';
import {resolveCnKeyFrameContactAdmission} from './cnCollisionGeometry';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {isCnBulletShootSourceSupported,getCnBulletShootBorn} from './cnBulletShootClock';
import {snapshotRuntimeDefinition,isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

function compileFeedbackRun(run,sharedState) {
  const session=createCnFeedbackProgramSession(run,sharedState);
  for(const tick of run.clock.ticks) {
    if(session.snapshot().stopThresholdReached)break;
    session.advance(tick);
  }
  return session.finish();
}

// Direct and bullet injections share the native element and control rules;
// the caller supplies their distinct attacker/source/creator identities.
const freezeSourceIndexes=new WeakMap();
export function createCnFreezeElementConsumer({run,config,freezeWorld,freeze,live,output}) {
  const immutable=isImmutableRuntimeDefinition(config.objects);
  let nodes=immutable?freezeSourceIndexes.get(config.objects):null;
  if(!nodes){
    nodes=new Map(config.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
    if(nodes.size!==config.objects.length)throw new Error('CN feedback freeze source ambiguous');
    if(immutable)freezeSourceIndexes.set(config.objects,nodes);
  }
  return (event,ref,sample,instruction=null,identity=null)=>{
    const object=nodes.get(ref.sourceKey),f=object?.data?.fields,bulletOwn=identity?.policy==='source-bullet-own-owner-control-reference',own=instruction!=null||bulletOwn;
    const bullet=bulletOwn||identity?.policy==='source-bullet-owner-control-reference';
    if(identity&&(!bullet||instruction!=null||!identity.attackerEntityId||!identity.creatorEntityId||!identity.sourceEntityId||bulletOwn&&!identity.executorEntityId))
      throw new Error('CN bullet freeze requires explicit attacker/source/creator identity');
    if(!object||object.source.type!==ref.type||f.elementConfigId!==ref.elementId)
      throw new Error('CN feedback requires bound native freeze element');
    const entities=run.freezeEntityReference;
    // EnterFreezeFrame passes the configured interpolation only for Source.
    // Target explicitly gets -1; the creator Bullet uses the default -1.
    // FreezeObject.CheckFreezeFrameEnd clears iFrame before Complete on natural expiry.
    const invalidSourceInterpolation=f.freezeSource&&!Number.isSafeInteger(f.interpolateFrameCount);
    const companionBullet=identity?.nativePetInstanceId!=null&&identity.nativePetInstanceId===identity.attackerEntityId;
    const unboundBulletInterpolation=f.freezeSource&&f.interpolateFrameCount>0&&!companionBullet;
    // AliveElementSystem only applies mutual exclusion and cancel tags to lasting elements.
    const unboundLayerRules=f.isLasting!==false&&(f.cancelWithTags?.length||f.mutuallyExclusiveId!==0);
    const keyframeOwn=instruction?.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData'&&instruction.opcode==='inject-window'&&
      (run.executionEntityId??run.actorId)===run.actorId;
    if(bullet&&(!entities||f.maxCount>0||unboundLayerRules||invalidSourceInterpolation||unboundBulletInterpolation))return false;
    if(own&&(!entities||!bulletOwn&&(!keyframeOwn&&instruction.fields.directInjectTargetType?.rawValue!==0||
        ![0,1023].includes(instruction.fields.elementalType?.rawValue))||invalidSourceInterpolation||
        !Number.isSafeInteger(f.freezeFrameCount)||f.freezeFrameCount<=0||f.maxCount>0||unboundLayerRules))return false;
    if(bulletOwn&&(!entities.heroActorIds.includes(identity.attackerEntityId)||identity.attackerEntityId!==identity.executorEntityId||identity.sourceEntityId!==identity.attackerEntityId))return false;
    if(invalidSourceInterpolation)throw new Error('CN feedback freeze needs its native interpolation count');
    if(!own&&!bulletOwn&&event.targetId!=null&&event.targetId!==config.enemyId)
      throw new Error(`CN target freeze enemyId mismatch: admitted ${event.targetId} vs config ${config.enemyId}`);
    let attackerId=run.executionEntityId??run.actorId,executorId=bulletOwn?identity.executorEntityId:own?attackerId:(event.targetId??config.enemyId),controlling=true;
    if(entities){
      if(entities.policy!=='source-direct-behavior-owner-control-reference'||!Array.isArray(entities.heroActorIds)||
          !entities.heroActorIds.includes(entities.ownerActorId))throw new Error('CN freeze source owner reference missing');
      attackerId=bullet?identity.attackerEntityId:own&&instruction.fields.useSelfSource===true?(run.executionEntityId??run.actorId):entities.ownerActorId;
      if(entities.heroActorIds.includes(attackerId)){
        const state=entities.playerControlState;
        const controlPath=identity?.controlSourceSequencePath??sample.sourceSequencePath;
        const observedPhase=state?.worldUpdatePhase==='after-main-before-independent-reference'&&controlPath[0]===sample.timeMs/20;
        const controlled=state?resolveCnPlayerControlAt(state,sample.timeMs,observedPhase?controlPath:null)?.actorId:
          entities.singleControlledActorId;
        if(controlled==null&&!state){if(own)return false;throw new Error('CN freeze requires a current Hero controller');}
        controlling=controlled===attackerId;
      }else{
        if(typeof entities.nonHeroBackground!=='boolean')throw new Error('CN non-Hero freeze requires its background reference');
        controlling=!entities.nonHeroBackground;
      }
      output.journal.push({id:`${event.id}:freeze-admission:${ref.elementId}`,kind:'source-freeze-admission',
        actorId:run.actorId,actionId:run.actionId,timeMs:sample.timeMs,sourceSequencePath:event.sourceSequencePath,
        sourceKey:ref.sourceKey,elementId:ref.elementId,attackerEntityId:attackerId,executorEntityId:executorId,
        admitted:controlling,reason:controlling?'source-controlling-reference':'source-attacker-not-controlling',
        injectionKind:bulletOwn?'bullet-own':bullet?'bullet-target':own?'own':'target',policy:identity?.policy??entities.policy,hostPhaseObserved:false,
        ...(identity?.controlSourceSequencePath?{controlSourceSequencePath:identity.controlSourceSequencePath}:{}),
        ...(bullet?{sourceEntityId:identity.sourceEntityId,creatorEntityId:identity.creatorEntityId}:{})});
    }
    if(!controlling)return true;
    if(bullet&&f.freezeBullet){
      if(!config.entityFlags?.bullet)throw new Error('CN bullet self freeze requires explicit bullet clock flags');
      freezeWorld?.assertClockPolicy(config.entityFlags);
    }
    const sameEntitySourceAndTarget=own&&executorId===attackerId&&f.freezeSource===true&&f.freezeTarget===true;
    // Native FreezeFrameElement.EnterFreezeFrame invokes FreezeManager.Start for freezeSource
    // (configured interpolateFrameCount) then freezeTarget (-1). When both target the same entity
    // (own / bullet-own with executorId === attackerId), FreezeObject.Start (>=) overwrites the
    // same FreezeObject in place without accumulating frames, leaving final iFrame === -1.
    const freezeTargets=[
      ['actor',attackerId,f.freezeSource,f.freezeSourceIgnoreGlobalScale,f.interpolateFrameCount,'source'],
      [own?'actor':'enemy',executorId,f.freezeTarget,f.freezeSourceIgnoreGlobalScale,-1,'target'],
    ];
    if(bullet)freezeTargets.push(['bullet',identity.creatorEntityId,f.freezeBullet,false,-1,'bullet']);
    const emitted=[];
    for(const [kind,id,enabled,ignoreGlobalScale,interpolateFrameCount,freezeRole]of freezeTargets){
      if(typeof enabled!=='boolean')throw new Error('CN feedback freeze target flags missing');
      if(!enabled)continue;
      // Current Parse copies freezeSourceIgnoreGlobalScale into BOTH fields.
      const admission=(freezeWorld??freeze).start({kind,id,frameCount:f.freezeFrameCount,curve:f.timeScaleCurve?.fields,
        ignoreGlobalScale,interpolateFrameCount});
      if(!freezeWorld)live.set(`${kind}|${id}`,{kind,id});
      const record={eventId:event.id,timeMs:sample.timeMs,sourceSequencePath:event.sourceSequencePath,
        actorId:run.actorId,actionId:run.actionId,elementId:ref.elementId,sourceKey:ref.sourceKey,kind,id,
        freezeRole,attackerEntityId:attackerId,executorEntityId:executorId,ignoreGlobalScale,
        configuredInterpolateFrameCount:f.interpolateFrameCount,interpolateFrameCount,
        ...(sameEntitySourceAndTarget&&freezeRole!=='bullet'?{sameEntityDualFlag:true}:{}),
        ...(identity?.controlSourceSequencePath?{controlSourceSequencePath:identity.controlSourceSequencePath}:{}),
        injectionKind:bulletOwn?'bullet-own':bullet?'bullet-target':own?'own':'target',
        ...(bullet?{sourceEntityId:identity.sourceEntityId,creatorEntityId:identity.creatorEntityId}:{}),...admission};
      emitted.push(record);
      output.freezeRequests.push(record);
    }
    if(sameEntitySourceAndTarget){
      const sourceRecord=emitted.find(r=>r.freezeRole==='source');
      const targetRecord=emitted.find(r=>r.freezeRole==='target');
      if(sourceRecord?.accepted&&targetRecord?.accepted)sourceRecord.supersededBySameEntityTarget=true;
    }
    return true;
  };
}

// Each session retains its action cursor; freeze ownership stays in the world.
export function createCnFeedbackProgramSession(run,sharedState={freeze:createCnFreezeClock(),live:new Map()},{freezeWorld,resolveFriendlyTargets,resolveEnemyContact}={}) {
  const {clock}=run,config=clock.freezeFeedback;
  if(config.controlEffects!=='none'||config.phaseOrder!=='freeze-before-action'||
      config.completedPolicy!=='release-before-action'||!Array.isArray(config.objects)||!config.enemyId)
    throw new Error('CN feedback clock requires explicit phase policy and native freeze sources');
  const signature=JSON.stringify([config.phaseOrder,config.completedPolicy,
    ...['actor','enemy'].flatMap(kind=>[config.entityFlags?.[kind]?.ignoreEntityGlobalScale,config.entityFlags?.[kind]?.ignoreSelfTimeScale])]);
  if(sharedState.signature!==undefined) {
    if(sharedState.signature!==signature) throw new Error('CN chained freeze clock policy changed');
    if(clock.initialFrame.timeMs<sharedState.lastTime||clock.initialFrame.battleTimeSeconds<sharedState.lastBattle)
      throw new Error('CN feedback runs overlap or regress');
    if(sharedState.unfinished) throw new Error('CN previous program requires an explicit interruption before successor');
    if(sharedState.live.size&&(clock.initialFrame.timeMs!==sharedState.lastTime||clock.initialFrame.battleTimeSeconds!==sharedState.lastBattle))
      throw new Error('CN live freeze gap requires explicit clock ticks before successor');
  }
  const freeze=sharedState.freeze,live=sharedState.live,runner=createCnV2ProgramRunner({...run,resolveFriendlyTargets,
    ...(resolveEnemyContact?{resolveEnemyContact}:{})});
  if(freezeWorld){freezeWorld.assertClockPolicy(config.entityFlags);freezeWorld.assertBirthTime(clock.initialFrame.timeMs);}
  const output={events:[],receipts:[],unhandled:[],journal:[],clockJournal:[],freezeRequests:[],spawns:[]};
  const freezeElement=createCnFreezeElementConsumer({run,config,freezeWorld,freeze,live,output});
  const accept=sample=>{
    const result=runner.advanceFrame(sample);
    for(const receipt of result.receipts){
      const instruction=run.program.instructions.find(instruction=>instruction.ordinal===receipt.ordinal);
      if(!receipt.ownInjectionAdmitted||instruction?.behaviorType!=='ConfigInjectToOwnElementBehaviorData')continue;
      for(const ref of instruction.ownElements??[])if(ref.type==='ConfigTFreezeFrameElementParams'&&freezeElement(receipt,ref,sample,instruction))
        receipt.clockHandledFreezeSources=[...(receipt.clockHandledFreezeSources??[]),ref.sourceKey];
    }
    for(const event of result.events) {
      if(event.targetAdmitted)for(const ref of event.targetElements) {
        if(ref.type!=='ConfigTFreezeFrameElementParams')continue;
        freezeElement(event,ref,sample);
        event.clockHandledFreezeSources=[...(event.clockHandledFreezeSources??[]),ref.sourceKey];
      }
      // Native KeyFrame dispatch executes target elements before its ToOwn
      // list. The own receipt already proves the target-count/interval gate.
      for(const receipt of result.receipts){
        if(!receipt.ownInjectionAdmitted||!receipt.id.startsWith(`${event.id}:own:`))continue;
        const instruction=run.program.instructions.find(i=>i.ordinal===receipt.ordinal);
        if(instruction?.behaviorType!=='ConfigInjectToTargetKeyFrameBehaviorData'||instruction.opcode!=='inject-window')continue;
        for(const ref of instruction.ownElements??[])if(ref.type==='ConfigTFreezeFrameElementParams'&&freezeElement(receipt,ref,sample,instruction))
          receipt.clockHandledFreezeSources=[...(receipt.clockHandledFreezeSources??[]),ref.sourceKey];
      }
    }
    output.events.push(...result.events);output.receipts.push(...result.receipts);output.journal.push(...result.journal);
    output.spawns.push(...result.spawns);
    output.unhandled.push(...result.unhandled.map(o=>({...o,actionId:run.actionId})));
    return result.frameControl;
  };
  // Validate the explicit initial state using the same non-feedback clock entry.
  compileCnActionFrameClock({...clock,ticks:[]});
  accept(clock.initialFrame);
  let frame=clock.initialFrame.frameIndex,remainder=clock.remainderSeconds,lastTime=clock.initialFrame.timeMs,lastBattle=clock.initialFrame.battleTimeSeconds;
  let closed=false,finished,lastSample=clock.initialFrame;
  const usedTicks=new Set();
  const offsets=Object.fromEntries(Object.keys(output).map(k=>[k,0]));
  const drain=()=>Object.fromEntries(Object.entries(output).map(([key,items])=>{
    const delta=items.slice(offsets[key]);offsets[key]=items.length;return [key,delta];
  }));
  const advance=(tick,worldPhase)=>{
    if(closed||frame===clock.stopAfterFrame)throw new Error('CN feedback session is stopped');
    if(tick.entityScale!=null||tick.frameIndex!=null||!Number.isInteger(tick.timeMs)||tick.timeMs<lastTime||
        !Number.isFinite(tick.battleTimeSeconds)||tick.battleTimeSeconds<lastBattle||
        typeof tick.executionAllowed!=='boolean'||!Array.isArray(tick.sourceSequencePath)||!tick.sourceSequencePath.length||
        !tick.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN feedback ticks require ordered clock without manual scale/frames');
    const position=`${tick.timeMs}|${tick.sourceSequencePath.join('.')}`;
    if(usedTicks.has(position))throw new Error('CN feedback session duplicate clock position');
    const firstPassiveTick=clock.initialFramePolicy==='passive-source-frame'&&usedTicks.size===0&&
      tick.timeMs===clock.initialFrame.timeMs&&compareSourceSequencePaths(tick.sourceSequencePath,clock.initialFrame.sourceSequencePath)>0;
    if(freezeWorld&&tick.timeMs===lastTime&&!firstPassiveTick)throw new Error('CN feedback session already observed this world time');
    const freezeTicks=freezeWorld?freezeWorld.readPhase(worldPhase,tick):[];
    usedTicks.add(position);
    if(!freezeWorld)for(const [key,entity] of live) {
      const result=freeze.tick({...entity,globalDeltaSeconds:tick.globalDeltaSeconds,localDeltaSeconds:tick.localDeltaSeconds,
        ignoreEntityGlobalScale:config.entityFlags?.[entity.kind]?.ignoreEntityGlobalScale,
        fixedDeltaSeconds:tick.fixedDeltaSeconds,maxFixedUpdateFrame:tick.maxFixedUpdateFrame});
      freezeTicks.push({...entity,...result});
      if(result.complete) {freeze.release(entity);live.delete(key);}
    }
    const entityScale=(freezeWorld??freeze).entityScale({kind:'actor',id:run.executionEntityId??run.actorId,globalScale:tick.globalScale,...config.entityFlags?.actor});
    const step=advanceCnNativeFrameBudget({kind:clock.initialFramePolicy==='passive-source-frame'?'passive':'action',
      deltaSeconds:tick.deltaSeconds,remainderSeconds:remainder,fixedDeltaSeconds:tick.fixedDeltaSeconds,entityScale,
      ...(clock.initialFramePolicy==='passive-source-frame'?{maxFixedUpdateFrame:tick.maxFixedUpdateFrame}:{})});
    remainder=step.remainderSeconds;lastTime=tick.timeMs;lastBattle=tick.battleTimeSeconds;lastSample=tick;
    for(let index=0;index<step.steps&&(clock.stopAfterFrame==null||frame<clock.stopAfterFrame);index++){
      const sample={frameIndex:frame+1,timeMs:tick.timeMs,battleTimeSeconds:tick.battleTimeSeconds,
        executionAllowed:tick.executionAllowed,fixedDeltaSeconds:tick.fixedDeltaSeconds,sourceSequencePath:[...tick.sourceSequencePath,index]};
      const control=accept(sample);frame=control?.frameIndex??sample.frameIndex;
    }
    output.clockJournal.push({timeMs:tick.timeMs,frameIndex:frame,executionAllowed:tick.executionAllowed,sourceSequencePath:[...tick.sourceSequencePath],entityScale,freezeTicks,...step});
    return drain();
  };
  return {advance,drain,
    snapshot:()=>({frameIndex:frame,remainderSeconds:remainder,lastTime,closed,stopThresholdReached:frame===clock.stopAfterFrame}),
    finish({interruptSample}={}) {
      if(closed)return finished;
      if(interruptSample){
        if(!Number.isSafeInteger(interruptSample.timeMs)||interruptSample.timeMs<lastTime||
            !Number.isFinite(interruptSample.battleTimeSeconds)||interruptSample.battleTimeSeconds<lastBattle||
            !Array.isArray(interruptSample.sourceSequencePath)||!interruptSample.sourceSequencePath.length)
          throw new Error('CN feedback interruption requires its actual ordered source time');
        lastSample={...lastSample,...interruptSample};lastTime=interruptSample.timeMs;lastBattle=interruptSample.battleTimeSeconds;
      }
      if(run.interruptAtEnd===true)output.unhandled.push(...runner.interrupt({...lastSample,frameIndex:frame}).map(o=>({...o,actionId:run.actionId})));
      const snapshot=runner.snapshot();
      Object.assign(sharedState,{signature,lastTime,lastBattle,unfinished:snapshot.activeOrdinals.length>0||snapshot.remainingStarts>0});
      closed=true;finished={...output,finalFrame:frame,remainderSeconds:remainder};return finished;
    }};
}

// AliveSkillSystem loads these logic-6 skills on the actual receiving Hero.
// The authored player runs alongside the main player; no action is inserted or
// interrupted. Empty validity stops the manual player on controlling switches.
export function createCnTriggeredPassiveProgramSession({scenario,template,cast,freezeWorld,freezeFeedback}){
  const logic=template?.logic,program=template?.program,counts=template?.configuredFrameCounts?.filter(row=>row.key===0);
  const live=isCnLive35102511Build(scenario.build);
  const override=live&&cast.elementId===104001638&&cast.skillId===10400161&&cast.playIndexOverride===1&&cast.switchSkillIndex===false;
  const loop=live&&cast.loopOnCompletion===true&&String(logic?.skillValidityCondition).split('|').includes('6');
  const validPlayback=override?program?.formIndex===cast.playIndexOverride:loop?program?.formIndex===cast.formIndex:
    logic?.skillValidityCondition===''&&program?.formIndex===0;
  if(logic?.skillLogicType!==6||!validPlayback||String(logic.skillTag).split('|').map(Number).includes(200)||
      template.skillId!==cast.skillId||counts?.length!==1||!Number.isSafeInteger(counts[0].frameCount)||counts[0].frameCount<=0)
    throw new Error('手动逻辑被动需要当前程序、空自动条件和真实停止帧');
  const frameCount=counts[0].frameCount;
  const run={...template,actorId:cast.actorId,actionId:cast.actionId,skillId:cast.skillId,nativeSkillId:cast.skillId,
    executionInstanceId:cast.id,scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
    clock:{initialFramePolicy:'passive-source-frame',stopAfterFrame:frameCount,passivePlayerLifetime:{configuredFrameCount:frameCount},
      remainderSeconds:0,initialFrame:{frameIndex:0,timeMs:cast.timeMs,battleTimeSeconds:cast.timeMs/1000,
        fixedDeltaSeconds:1/scenario.time.fps,executionAllowed:true,sourceSequencePath:cast.sourceSequencePath},ticks:[],freezeFeedback}};
  const session=createCnFeedbackProgramSession(run,undefined,{freezeWorld});
  const project=delta=>({...delta,unhandled:delta.unhandled.filter(operation=>
    !['ConfigAudioBehaviorData','ConfigEffectBehaviorData'].includes(operation.instruction?.behaviorType)),
    own:delta.receipts.flatMap(receipt=>{const instruction=program.instructions.find(instruction=>instruction.ordinal===receipt.ordinal);
      return instruction?.opcode==='inject-own'?[{...receipt,instruction}]:[];})});
  return {session,frameCount,drain:()=>project(session.drain()),advance:(tick,phase)=>project(session.advance(tick,phase))};
}

export function compileCnActionFrameClock(clock) {
  const main=clock?.initialFramePolicy==='main-source-frame';
  const passive=clock?.initialFramePolicy==='passive-source-frame';
  if(main&&(!clock.mainPlayerLifetime||clock.mainPlayerLifetime.stopAfterFrame!==clock.stopAfterFrame||
      clock.mainPlayerLifetime.configuredFrameCount!==clock.stopAfterFrame+1))throw new Error('CN main clock requires its source lifetime binding');
  if(passive&&(!clock.passivePlayerLifetime||clock.passivePlayerLifetime.configuredFrameCount!==clock.stopAfterFrame))
    throw new Error('CN passive clock requires its actual source frame count');
  if(clock?.stopAfterFrame!=null&&(!['independent-source-frame','main-source-frame','passive-source-frame'].includes(clock.initialFramePolicy)||
      !Number.isSafeInteger(clock.stopAfterFrame)||clock.stopAfterFrame<=clock.initialFrame?.frameIndex))
    throw new Error('CN clock stop frame requires independent source lifetime or an explicit main binding');
  if((clock?.initialFrame?.frameIndex!==0&&clock?.initialFramePolicy!=='independent-source-frame')||
      !Number.isSafeInteger(clock?.initialFrame?.frameIndex)||clock.initialFrame.frameIndex<0||!Array.isArray(clock.ticks)||
      !Number.isFinite(clock.remainderSeconds)||clock.remainderSeconds<0)
    throw new Error('CN action clock requires explicit frame-zero state and remainder');
  const frames=[structuredClone(clock.initialFrame)],journal=[];
  let frame=clock.initialFrame.frameIndex,remainder=clock.remainderSeconds,lastTime=clock.initialFrame.timeMs;
  let lastBattle=clock.initialFrame.battleTimeSeconds;
  for(const tick of clock.ticks) {
    if(tick.frameIndex!=null||!Number.isInteger(tick.timeMs)||tick.timeMs<lastTime||
        !Number.isFinite(tick.battleTimeSeconds)||tick.battleTimeSeconds<lastBattle||
        typeof tick.executionAllowed!=='boolean'||!Array.isArray(tick.sourceSequencePath)||!tick.sourceSequencePath.length||
        !tick.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN action clock requires ordered ticks without manual frame numbers');
    const step=advanceCnNativeFrameBudget({kind:passive?'passive':'action',deltaSeconds:tick.deltaSeconds,
      remainderSeconds:remainder,fixedDeltaSeconds:tick.fixedDeltaSeconds,entityScale:tick.entityScale,
      ...(passive?{maxFixedUpdateFrame:tick.maxFixedUpdateFrame}:{})});
    remainder=step.remainderSeconds;lastTime=tick.timeMs;lastBattle=tick.battleTimeSeconds;
    for(let index=0;index<step.steps&&(clock.stopAfterFrame==null||frame<clock.stopAfterFrame);index++) frames.push({frameIndex:++frame,timeMs:tick.timeMs,
      battleTimeSeconds:tick.battleTimeSeconds,executionAllowed:tick.executionAllowed,
      fixedDeltaSeconds:tick.fixedDeltaSeconds,sourceSequencePath:[...tick.sourceSequencePath,index]});
    journal.push({timeMs:tick.timeMs,frameIndex:frame,...step});
    if(frame===clock.stopAfterFrame)break;
  }
  return {frames,journal,finalFrame:frame,remainderSeconds:remainder};
}

// Authored-frame lifecycle for an already selected native action program.
// Clock advancement and behavior opcode execution remain with the caller.
export function createCnActionProgramLifecycle({program,selectedOrdinals,initialFrameIndex=0,resolveTrackGroupSelection,onStartOperation,initialTrackGroups,loopPolicy}) {
  if(!Array.isArray(program?.instructions)||!Array.isArray(selectedOrdinals))
    throw new Error('CN action lifecycle requires source program and selected track instructions');
  const source=snapshotRuntimeDefinition(program.instructions),byOrdinal=new Map(source.map(i=>[i.ordinal,i]));
  if(byOrdinal.size!==source.length||new Set(selectedOrdinals).size!==selectedOrdinals.length||
      selectedOrdinals.some(n=>!byOrdinal.has(n))) throw new Error('CN action instruction selection missing or ambiguous');
  const instructions=selectedOrdinals.map(n=>byOrdinal.get(n)).sort((a,b)=>a.ordinal-b.ordinal);
  if(instructions.some(i=>!Number.isSafeInteger(i.ordinal)||i.ordinal<0||!Number.isInteger(i.startFrame)||
      !Number.isInteger(i.endFrame)||i.startFrame<0||i.endFrame<i.startFrame||!i.sourceKey))
    throw new Error('CN action lifecycle requires valid source windows');
  if(!Number.isSafeInteger(initialFrameIndex)||initialFrameIndex<0||instructions.some(i=>i.startFrame<initialFrameIndex))
    throw new Error('CN initial frame cannot skip selected behavior starts');
  if(loopPolicy!=null&&loopPolicy!=='source-charging-count-loop-reference')throw new Error('CN Loop需要明确的当前来源计数循环');
  let frame=initialFrameIndex-1,pending=false,stopped=false,loopIteration=0,frameControl=null,pendingLoop=null;
  const loopCounts=new Map();
  let earlyEnds=[];
  const active=new Map();
  let forbiddenGroupMask=initialTrackGroups?.forbiddenGroupMask??0;
  const forbiddenGroupMaskLocked=initialTrackGroups?.locked??false;
  if(!Number.isInteger(forbiddenGroupMask)||forbiddenGroupMask<-2147483648||forbiddenGroupMask>2147483647||typeof forbiddenGroupMaskLocked!=='boolean')
    throw new Error('CN initial track group state requires a native int32 mask and explicit lock');
  const operation=(phase,instruction,reason)=>({phase,frameIndex:frame,ordinal:instruction.ordinal,
    sourceKey:instruction.sourceKey,instruction,...(reason?{reason}:{})});
  return {
    beginFrame(nextFrame) {
      if(stopped||pending||nextFrame!==frame+1) throw new Error('CN action frame must advance sequentially after LateUpdate');
      frame=nextFrame;pending=true;frameControl=null;
      pendingLoop=loopPolicy?[...active.values()].find(i=>i.behaviorType==='ConfigLoopBehaviorData'&&i.endFrame===frame&&
        (loopCounts.get(i.ordinal)??0)<i.fields.loopParam):null;
      // Native RunBehaviorsAtFrame returns before other starts/ends when a
      // terminal Loop can repeat. Post updates still run before LateUpdate.
      if(pendingLoop)return {starts:[],updates:[...active.values()].map(i=>operation('update',i)),groupSelections:[]};
      // V2 / KeyFrame / EventBridge / InputIgnore are PostFrameUpdate;
      // SkillTimeline is PostFrameTimeUpdate. Both end before post updates.
      // (016c6091 / 016d2641 / 016b0e51).
      // RunBehaviorsAtFrame ends and
      // removes its terminal-frame entry before UpdatePostStateBehaviors.
      // Zero-length behaviors receive the native explicit one-shot update.
      earlyEnds=[...active.values()].filter(i=>['ConfigInjectToTargetBehaviorV2Data','ConfigInjectToTargetKeyFrameBehaviorData','ConfigEventBridgeBehaviorData',
        'ConfigInputIgnoreData','ConfigSkillTimelineData','ConfigCullEntityTimeScaleData'].includes(i.behaviorType)&&i.endFrame===frame&&i.startFrame<frame);
      for(const i of earlyEnds)active.delete(i.ordinal);
      const starts=[],groupSelections=[];
      for(const i of instructions.filter(i=>i.startFrame===frame)) {
        if(loopPolicy&&active.has(i.ordinal))continue;
        const group=i.fields?.timelineGroupIndex??0;
        if(!Number.isSafeInteger(group)||group<0)throw new Error('CN track group index missing or invalid');
        // StartSingleBehavior 0170be62 calls IsForbiddenSkillGroup;
        // 0598c36f..c3c7 uses an int32 mask and signed > 0.
        if(((1<<(group&31))&forbiddenGroupMask)>0)continue;
        if(loopPolicy&&i.behaviorType==='ConfigLoopBehaviorData'){
          const f=i.fields;
          if(f.loopType?.rawValue!==0||!Number.isSafeInteger(f.loopParam)||f.loopParam<0||
              !Number.isSafeInteger(f.goToFrame)||f.goToFrame<0||f.goToFrame>i.endFrame)
            throw new Error('Charging循环仅接当前Count与来源回跳帧');
          loopCounts.set(i.ordinal,0);
        }
        if(i.behaviorType==='ConfigTrackGroupSelectBehaviorData') {
          if(typeof resolveTrackGroupSelection!=='function')throw new Error('CN track group selector requires bound formula evaluation');
          const result=resolveTrackGroupSelection(structuredClone(i),frame);
          if(!Number.isInteger(result?.forbiddenGroupMask)||result.forbiddenGroupMask< -2147483648||result.forbiddenGroupMask>2147483647)
            throw new Error('CN track group selection requires int32 forbidden mask');
          if(!forbiddenGroupMaskLocked)forbiddenGroupMask=result.forbiddenGroupMask;
          groupSelections.push({...operation('start',i),...result,forbiddenGroupMask,
            ...(forbiddenGroupMaskLocked?{groupMaskLocked:true,requestedForbiddenGroupMask:result.forbiddenGroupMask}:{})});
        }
        starts.push(i);active.set(i.ordinal,i);
        onStartOperation?.(operation('start',i));
      }
      return {starts:starts.map(i=>operation('start',i)),
        updates:[...active.values()].map(i=>operation('update',i)),groupSelections};
    },
    endFrame() {
      if(stopped||!pending) throw new Error('CN action LateUpdate has no open frame');
      if(pendingLoop){
        const loop=pendingLoop,fromFrame=frame,targetFrame=loop.fields.goToFrame-1;
        const ended=[...active.values()].filter(i=>i.endFrame<=targetFrame);
        for(const i of ended)active.delete(i.ordinal);
        frame=targetFrame;pending=false;pendingLoop=null;loopIteration++;
        const count=(loopCounts.get(loop.ordinal)??0)+1;loopCounts.set(loop.ordinal,count);
        frameControl={kind:'source-count-loop',ordinal:loop.ordinal,fromFrame,frameIndex:frame,goToFrame:loop.fields.goToFrame,
          count,maximum:loop.fields.loopParam,loopIteration};
        return ended.map(i=>operation('end',i,'loop-rewind'));
      }
      const ended=[...active.values()].filter(i=>i.endFrame===frame);
      for(const i of ended) active.delete(i.ordinal);
      pending=false;
      const result=[...earlyEnds.map(i=>({...operation('end',i,'window-end'),beforePostUpdate:true})),...ended.map(i=>operation('end',i,'window-end'))];
      earlyEnds=[];return result;
    },
    interrupt() {
      if(stopped) return [];
      const ended=[...earlyEnds.map(i=>({...operation('end',i,'window-end'),beforePostUpdate:true})),...[...active.values()].map(i=>operation('end',i,'interrupted'))];
      earlyEnds=[];
      active.clear();pending=false;stopped=true;return ended;
    },
    snapshot() {
      return {frameIndex:frame,pendingLateUpdate:pending,stopped,forbiddenGroupMask,activeOrdinals:[...active.keys()],
        remainingStarts:instructions.filter(i=>i.startFrame>frame&&!stopped).length,
        ...(loopPolicy?{loopIteration,...(frameControl?{frameControl}:{})}:{})};
    },
  };
}

export function createCnV2ProgramRunner({program,selectedOrdinals,actorId,actionId,skillId,nativeSkillId=skillId,enemyId=null,
  initialOwnClockByOrdinal,recoveryIdsBySource,scenePolicy,clock,trackGroupSelection,executionInstanceId,executionEntityId,initialTrackGroups,
  sourcePlayerReceiver,freezeEntityReference,entityMotion,loopPolicy,resolveFriendlyTargets,resolveEnemyContact,enemyContactGeometry,targetAvailableAtMs=0,resolveDirectOwnReceiver,assumedTransformOverlap=false}) {
  if(!['stationary-single-target-assumed-hit','source-keyframe-contact-admission'].includes(scenePolicy))
    throw new Error('CN V2 runner requires explicit standard-hit or keyframe contact admission policy');
  const resolvedTargetAvailableAtMs=Number.isFinite(targetAvailableAtMs)&&targetAvailableAtMs>0?targetAvailableAtMs:0;
  const expectedEnemyId=enemyId??clock?.freezeFeedback?.enemyId??null;
  const resolveGeometrySample=(source,ctx)=>{
    if(typeof source==='function')return source(ctx);
    if(source&&Array.isArray(source.samples)){
      let picked=null;
      for(const item of source.samples){
        if(!Number.isFinite(item?.timeMs))continue;
        if(item.timeMs<=ctx.timeMs&&(picked==null||item.timeMs>=picked.timeMs))picked=item;
      }
      return picked;
    }
    return source;
  };
  const eventPrefix=executionInstanceId??actionId;let loopIteration=0;
  const occurrencePrefix=()=>loopIteration?eventPrefix+':loop:'+loopIteration:eventPrefix;
  const receiptHistory=[],targetEventHistory=[],operationHistory=[];let frameReceipts;
  const unboundFriendlyOrdinals=new Set(),pendingContactOrdinals=new Set();
  const controllingHeroReceiver=instruction=>{
    if(instruction.fields.directInjectTargetType?.rawValue!==1||instruction.fields.useSelfSource!==false||!sourcePlayerReceiver)return null;
    const state=freezeEntityReference?.playerControlState,path=[...lastSample.sourceSequencePath,0,instruction.ordinal];
    const observed=state?.worldUpdatePhase==='after-main-before-independent-reference'&&path[0]===lastSample.timeMs/20;
    const controlled=state?resolveCnPlayerControlAt(state,lastSample.timeMs,observed?path:null)?.actorId:
      freezeEntityReference?.singleControlledActorId??(sourcePlayerReceiver.policy==='single-observed-controlled-player-no-incoming-reference'?sourcePlayerReceiver.actorId:null);
    const heroes=sourcePlayerReceiver.actorIds??[sourcePlayerReceiver.actorId];
    if(!controlled||!heroes.includes(controlled))return null;
    return {kind:'controlling-hero',actorId:controlled,playerId:sourcePlayerReceiver.id,timeMs:lastSample.timeMs,
      policy:'source-observed-controlling-hero-reference'};
  };
  const ownReceiver=instruction=>resolveDirectOwnReceiver?.(instruction,lastSample)!=null||
    instruction.fields.directInjectTargetType?.rawValue===0||
    controllingHeroReceiver(instruction)!=null||
    [3,15,16].includes(instruction.fields.directInjectTargetType?.rawValue)&&instruction.fields.useSelfSource===false&&
    (sourcePlayerReceiver?.policy==='single-observed-controlled-player-no-incoming-reference'&&sourcePlayerReceiver.actorId===actorId||
      sourcePlayerReceiver?.policy==='source-team-controlled-player-no-incoming-reference'&&sourcePlayerReceiver.actorIds.includes(actorId));
  const startOwnReceipt=op=>({id:`${occurrencePrefix()}:start:${op.ordinal}`,actorId,actionId,controlId:program.controlId,formIndex:program.formIndex,
    ordinal:op.ordinal,frameIndex:lastSample.frameIndex,timeMs:lastSample.timeMs,
    sourceSequencePath:[...lastSample.sourceSequencePath,0,op.ordinal],ownInjectionAdmitted:lastSample.executionAllowed,
    ...(nativeSkillId!=null?{nativeSkillId}:{}),
    ...(op.instruction.fields.directInjectTargetType?.rawValue===1?{injectionReceiver:controllingHeroReceiver(op.instruction)}:{}),
    ...(op.instruction.fields.directInjectTargetType?.rawValue===15?{injectionReceiver:{kind:'player',id:sourcePlayerReceiver.id,actorId}}:{}),
     // AllyHero can include co-op in the client. Here the source Player
     // reference declares the local hero roster as the full observed set.
     ...([3,16].includes(op.instruction.fields.directInjectTargetType?.rawValue)&&sourcePlayerReceiver?{injectionReceiver:{kind:'all-heroes',playerId:sourcePlayerReceiver.id,
       actorIds:sourcePlayerReceiver.actorIds??[sourcePlayerReceiver.actorId],
       ...(op.instruction.fields.directInjectTargetType.rawValue===16?{sourceTargetType:16}:{})}}:{}),
    ...(resolveDirectOwnReceiver?{injectionReceiver:resolveDirectOwnReceiver(op.instruction,lastSample)}:{})});
  const lifecycle=createCnActionProgramLifecycle({program,selectedOrdinals,initialFrameIndex:clock?.initialFrame?.frameIndex??0,initialTrackGroups,loopPolicy,
    onStartOperation:trackGroupSelection?.includeCurrentReceipts?op=>{
      if(op.instruction.opcode==='inject-own'&&ownReceiver(op.instruction)&&op.instruction.fields.removeElementOnEnd===false)
        frameReceipts.push(startOwnReceipt(op));
    }:undefined,
    resolveTrackGroupSelection:trackGroupSelection?instruction=>{
      const f=instruction.fields,evaluations=[];
      if(!Array.isArray(f.conditions)||!Array.isArray(f.functionParam)||!Array.isArray(trackGroupSelection.formulas))
        throw new Error('CN track group source conditions or formulas missing');
      const propertyContext=()=>({actorId,actionId,instruction,
        ...(trackGroupSelection.sourcePrefixContext?{sourcePrefix:trackGroupSelection.sourcePrefixContext}:{}),
        ...(clock?.mainPlayerLifetime?{activeMainPlayer:{actorId,actionId,startedAtMs:clock.initialFrame.timeMs,
          startSourceSequencePath:[...clock.initialFrame.sourceSequencePath],playerStopApplied:false}}:{}),
        sample:{...lastSample,sourceSequencePath:[...lastSample.sourceSequencePath,0,instruction.ordinal]},
        receipts:[...(trackGroupSelection.readWorldReceipts?.()??[]),...receiptHistory,...(frameReceipts??[])],
         bulletOwnEvents:trackGroupSelection.readWorldBulletOwnEvents?.(),
        targetEvents:[...(trackGroupSelection.readWorldTargetEvents?.()??[]),...targetEventHistory],
        operations:[...(trackGroupSelection.readWorldOperations?.()??[]),...operationHistory]});
      // A selector is synchronous: all operands read the same admitted prefix.
      // The resolver belongs to this evaluation and is discarded before the
      // next selector/frame, where receipts and resource state may differ.
      let evaluationPropertyResolver;
      let forbiddenGroupMask=f.defaultSelectGroup;
      for(const [conditionIndex,condition] of f.conditions.entries()) {
        const formulas=trackGroupSelection.formulas.filter(p=>p.id===condition.x);
        if(formulas.length!==1)throw new Error('CN track group source formula missing or ambiguous');
        const result=evaluateCnNativeFormula({program:formulas[0],parameters:f.functionParam,
          resolveProperty:(item,index)=>{
            const observed=trackGroupSelection.readObservedProperty?.({actorId,actionId,entityId:executionEntityId??actorId,
              instruction,conditionIndex,formulaId:formulas[0].id,index,item,
              sample:{...lastSample,sourceSequencePath:[...lastSample.sourceSequencePath,0,instruction.ordinal]}});
            if(Number.isFinite(observed?.value))return observed.value;
            if(typeof trackGroupSelection.createPropertyResolver==='function'){
              evaluationPropertyResolver??=trackGroupSelection.createPropertyResolver(propertyContext());
              if(typeof evaluationPropertyResolver!=='function')throw new Error('CN track group entity resolver missing');
              return evaluationPropertyResolver(item,index);
            }
            if(typeof trackGroupSelection.resolveProperty!=='function')throw new Error('CN track group entity resolver missing');
            return trackGroupSelection.resolveProperty({item,index,...propertyContext()});
          }});
        evaluations.push(result);
        if(result.value>0){forbiddenGroupMask=condition.y;break;}
      }
      return {forbiddenGroupMask,evaluations};
    }:undefined}),steps=new Map();
  const ownBehaviors=new Set();
  let lastTime=-1,lastBattleTime=-1;
  let lastSample;
  const stamp=(op,sample)=>({...op,controlId:program.controlId,formIndex:program.formIndex,timeMs:sample.timeMs,executionAllowed:sample.executionAllowed,
    sourceSequencePath:[...sample.sourceSequencePath,op.beforePostUpdate?0:{start:0,update:1,end:2}[op.phase],op.ordinal]});
  return {
    advanceFrame(sample) {
      if(!Number.isInteger(sample.timeMs)||sample.timeMs<lastTime||!Number.isFinite(sample.battleTimeSeconds)||
          sample.battleTimeSeconds<lastBattleTime||typeof sample.executionAllowed!=='boolean'||
          !Number.isFinite(sample.fixedDeltaSeconds)||sample.fixedDeltaSeconds<=0||
          !Array.isArray(sample.sourceSequencePath)||!sample.sourceSequencePath.length||
          !sample.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
        throw new Error('CN V2 runner requires ordered clock and execution state');
      lastTime=sample.timeMs;lastBattleTime=sample.battleTimeSeconds;
      lastSample=sample;
      const unhandled=[],events=[],receipts=[],journal=[],spawns=[];
      loopIteration=lifecycle.snapshot().loopIteration??0;
      frameReceipts=receipts;
      // Native PreFrameUpdate moves existing behaviors before this frame's
      // starts/ends. Newly started motion first updates on the next frame.
      if(entityMotion)journal.push(...entityMotion.beforeFrame(sample));
      const phase=lifecycle.beginFrame(sample.frameIndex);
      journal.push(...phase.groupSelections.map(op=>({...stamp(op,sample),kind:'track-group-selection',actorId,actionId})));
      for(const op of phase.starts) {
        if(entityMotion?.supports(op.instruction)) {
          ownBehaviors.add(op.ordinal);journal.push(entityMotion.start(op.instruction,sample));
        } else if(op.instruction.behaviorType==='ConfigTrackGroupSelectBehaviorData'||loopPolicy&&op.instruction.behaviorType==='ConfigLoopBehaviorData') {
          ownBehaviors.add(op.ordinal);
        } else if(['ConfigInjectToTargetBehaviorV2Data','ConfigInjectToTargetKeyFrameBehaviorData'].includes(op.instruction.behaviorType)) {
          const createStep=op.instruction.behaviorType==='ConfigInjectToTargetBehaviorV2Data'?createCnV2SingleTargetInjection:createCnKeyFrameSingleTargetInjection;
          steps.set(op.ordinal,createStep({instruction:op.instruction,actorId,actionId,
            controlId:program.controlId,formIndex:program.formIndex,lastInjectTimeSeconds:initialOwnClockByOrdinal?.[op.ordinal],
            nativeSkillId,assumedTransformOverlap}));
        } else if(op.instruction.opcode==='inject-own'&&ownReceiver(op.instruction)&&
            op.instruction.fields.removeElementOnEnd===false) {
          ownBehaviors.add(op.ordinal);
          if(!trackGroupSelection?.includeCurrentReceipts)receipts.push(startOwnReceipt(op));
        } else if(op.instruction.behaviorType==='ConfigSummonBehaviorData') {
          if(sample.executionAllowed)journal.push({id:`${occurrencePrefix()}:summon:${op.ordinal}`,kind:'summon-behavior-request',
            actorId,actionId,skillId,nativeSkillId,timeMs:sample.timeMs,frameIndex:sample.frameIndex,
            sourceSequencePath:[...sample.sourceSequencePath,0,op.ordinal],sourceKey:op.sourceKey,
            controlId:program.controlId,formIndex:program.formIndex,ordinal:op.ordinal,instruction:op.instruction,
            instancePending:true});
          unhandled.push(op);
        } else if(op.instruction.behaviorType==='ConfigIndependentSkillBehaviorData') {
          const fields=op.instruction.fields;
          if(!Number.isSafeInteger(fields.setIndependentSkillGroup)||fields.setIndependentSkillGroup<0||
              !Number.isSafeInteger(fields.startFrame)||fields.startFrame!==op.instruction.startFrame)
            throw new Error('CN independent skill requires source group and start frame');
          ownBehaviors.add(op.ordinal);
          if(sample.executionAllowed) {
            const request={id:`${occurrencePrefix()}:independent:${op.ordinal}`,kind:'independent-skill-request',actorId,actionId,skillId,
              formIndex:program.formIndex,independentSkillGroup:fields.setIndependentSkillGroup,startFrame:fields.startFrame,
              independentInstructionOrdinals:program.instructions.filter(i=>i.fields?.independentUse===true&&
                i.fields.independentSkillGroup===fields.setIndependentSkillGroup).map(i=>i.ordinal),
              timeMs:sample.timeMs,sourceKey:op.sourceKey,sourceSequencePath:[...sample.sourceSequencePath,0,op.ordinal],
              instancePending:true,sourceScope:'native-create-request'};
            journal.push(request);
            unhandled.push({...op,reason:'independent-entity-initialization-required',requestId:request.id});
          }
        } else if(op.instruction.opcode==='spawn-bullets') {
          const shooters=op.instruction.fields.bulletShootDataConfigs;
          if(!Array.isArray(shooters)||!shooters.length||shooters.some(s=>!isCnBulletShootSourceSupported(s.fields))) {unhandled.push(op);continue;}
          ownBehaviors.add(op.ordinal);
          if(sample.executionAllowed) for(const [index,shooter] of shooters.entries()) {
            const born=getCnBulletShootBorn(shooter.fields);
            if(!Number.isSafeInteger(born.bulletId)||born.bulletId<=0) throw new Error('CN bullet emitter source ID missing');
            spawns.push({id:`${occurrencePrefix()}:emitter:${op.ordinal}:${index}`,actorId,actionId,skillId,
              bulletId:born.bulletId,shootSlotId:born.shootSlotId,requestTimeMs:sample.timeMs,frameIndex:sample.frameIndex,
              sourceSequencePath:[...sample.sourceSequencePath,0,op.ordinal,index],sourceKey:op.sourceKey,
              shooter:structuredClone(shooter.fields),birthTimePending:true,poseBindingPending:true,
              ...(entityMotion?{executionPose:entityMotion.pose()}:{} )});
          }
        } else unhandled.push(op);
      }
      for(const op of phase.updates) {
        const step=steps.get(op.ordinal);
        if(!step) {if(!ownBehaviors.has(op.ordinal)) unhandled.push(op);continue;}
        if(unboundFriendlyOrdinals.has(op.ordinal)||pendingContactOrdinals.has(op.ordinal))continue;
        const id=`${occurrencePrefix()}:frame:${sample.frameIndex}:instruction:${op.ordinal}`;
        const path=[...sample.sourceSequencePath,1,op.ordinal];
        const friendly=op.instruction.behaviorType==='ConfigInjectToTargetBehaviorV2Data'&&op.instruction.fields.targetType?.rawValue===2&&
          (!executionEntityId||executionEntityId===actorId||assumedTransformOverlap);
        if(friendly&&typeof resolveFriendlyTargets!=='function')throw new Error('友方V2注入需要真实英雄目标参考，不能转给Boss');
        const recipients=friendly?resolveFriendlyTargets({instruction:op.instruction,frameIndex:sample.frameIndex,
          timeMs:sample.timeMs,sourceSequencePath:[...path,0]}):null;
        if(sample.executionAllowed&&recipients?.unboundTargetIds?.length){
          // Contact admission may have changed a target's interval in this
          // frame. Keep the previously verified prefix of this window.
          unboundFriendlyOrdinals.add(op.ordinal);
          unhandled.push({...stamp(op,sample),id,actorId,actionId,reason:'pet-v2-contact-field-unbound',
            sourceSequencePath:[...path,0],unboundTargetIds:recipients.unboundTargetIds});
          continue;
        }
        const targets=recipients?.targets;
        const isKeyFrameBehavior=op.instruction.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData';
        let enemyContactAdmission=null;
        if(!friendly){
          if(resolvedTargetAvailableAtMs>0&&sample.timeMs<resolvedTargetAvailableAtMs){
            enemyContactAdmission={eligible:false,pending:false,status:'miss',
              policy:'target-not-yet-available',geometryObserved:false,
              reason:'target-before-available-time',targetAvailableAtMs:resolvedTargetAvailableAtMs,timeMs:sample.timeMs,
              ...(expectedEnemyId!=null?{expectedTargetId:expectedEnemyId,admittedTargetId:null}:{})};
          }else if(!isKeyFrameBehavior){
            // KeyFrame-scoped contact admission must never intercept V2 enemy injections;
            // keep V2 on fixed-reference compatibility and explicitly document the policy gap.
            if(scenePolicy==='source-keyframe-contact-admission'||enemyContactGeometry!=null||typeof resolveEnemyContact==='function'){
              enemyContactAdmission={eligible:true,pending:false,status:'assumed-hit',
                policy:'stationary-single-target-assumed-hit',geometryObserved:false,
                reason:'non-keyframe-v2-fixed-reference',evidenceGap:'v2-behavior-outside-keyframe-contact-admission',
                ...(expectedEnemyId!=null?{expectedTargetId:expectedEnemyId,admittedTargetId:expectedEnemyId}:{})};
            }
          }else{
            const fallbackPolicy=scenePolicy==='source-keyframe-contact-admission'?'source-keyframe-geometry-pending':'stationary-single-target-assumed-hit';
            const executionPose=entityMotion?.pose?.();
            const firstKeyFrame=op.instruction.fields?.keyFrameDatas?.[0]?.fields?.frame;
            const localFrame=sample.frameIndex-op.instruction.startFrame;
            if(Number.isSafeInteger(firstKeyFrame)&&firstKeyFrame>=0&&(localFrame<0||localFrame<firstKeyFrame)){
              enemyContactAdmission=resolveCnKeyFrameContactAdmission({instruction:op.instruction,frameIndex:sample.frameIndex,
                geometry:null,expectedTargetId:expectedEnemyId,fallbackPolicy});
            }else if(typeof resolveEnemyContact==='function'){
              const resolved=resolveEnemyContact({instruction:op.instruction,actorId,actionId,skillId,enemyId:expectedEnemyId,
                frameIndex:sample.frameIndex,timeMs:sample.timeMs,battleTimeSeconds:sample.battleTimeSeconds,
                sourceSequencePath:[...path,0],executionPose});
              if(resolved?.geometry!==undefined&&resolved?.eligible===undefined&&resolved?.pending!==true){
                enemyContactAdmission=resolveCnKeyFrameContactAdmission({instruction:op.instruction,frameIndex:sample.frameIndex,
                  geometry:resolved.geometry,expectedTargetId:expectedEnemyId,fallbackPolicy:resolved.fallbackPolicy??fallbackPolicy});
              }else if(resolved&&resolved.pending===true){
                enemyContactAdmission={...resolved,eligible:false,pending:true,status:'pending',
                  ...(expectedEnemyId!=null?{expectedTargetId:expectedEnemyId,admittedTargetId:null}:{})};
              }else if(resolved&&typeof resolved.eligible==='boolean'){
                const resolvedTargetMismatch=expectedEnemyId!=null&&resolved.eligible&&(
                  (resolved.targetId!=null&&resolved.targetId!==expectedEnemyId)||
                  (resolved.admittedTargetId!=null&&resolved.admittedTargetId!==expectedEnemyId)||
                  (Array.isArray(resolved.admittedTargetIds)&&!resolved.admittedTargetIds.includes(expectedEnemyId)));
                enemyContactAdmission=resolvedTargetMismatch
                  ? {...resolved,eligible:false,pending:false,status:'miss',reason:'target-id-mismatch',
                    expectedTargetId:expectedEnemyId,admittedTargetId:null}
                  : {...resolved,pending:false,status:resolved.eligible?'hit':'miss',
                    ...(expectedEnemyId!=null?{expectedTargetId:expectedEnemyId,admittedTargetId:resolved.eligible?expectedEnemyId:null}:{})};
              }else{
                enemyContactAdmission=resolveCnKeyFrameContactAdmission({instruction:op.instruction,frameIndex:sample.frameIndex,
                  geometry:null,expectedTargetId:expectedEnemyId,fallbackPolicy});
              }
            }else if(enemyContactGeometry!=null||scenePolicy==='source-keyframe-contact-admission'){
              const geometry=resolveGeometrySample(enemyContactGeometry,{instruction:op.instruction,actorId,actionId,skillId,
                enemyId:expectedEnemyId,frameIndex:sample.frameIndex,timeMs:sample.timeMs,
                battleTimeSeconds:sample.battleTimeSeconds,executionPose});
              enemyContactAdmission=resolveCnKeyFrameContactAdmission({instruction:op.instruction,frameIndex:sample.frameIndex,
                geometry,expectedTargetId:expectedEnemyId,fallbackPolicy});
            }else{
              enemyContactAdmission={eligible:true,pending:false,status:'assumed-hit',
                policy:'stationary-single-target-assumed-hit',geometryObserved:false,
                localFrame,
                reason:'assumed-hit-fixed-reference',evidenceGap:'contact-geometry-missing',
                ...(expectedEnemyId!=null?{expectedTargetId:expectedEnemyId,admittedTargetId:expectedEnemyId}:{})};
            }
            if(enemyContactAdmission?.pending===true){
              // In strict mode missing geometry/pose/target collider on an active contact frame
              // must stay explicitly pending, never masquerading as a real geometry miss.
              if(sample.executionAllowed){
                pendingContactOrdinals.add(op.ordinal);
                const pendingReason=enemyContactAdmission.pendingReason??enemyContactAdmission.reason;
                const freezeRefs=[...(op.instruction.targetElements??[]),...(op.instruction.ownElements??[])]
                  .filter(ref=>ref?.type==='ConfigTFreezeFrameElementParams');
                const freezeObjects=clock?.freezeFeedback?.objects;
                const actorFreezeRefs=freezeRefs.filter(ref=>{
                  if(!Array.isArray(freezeObjects))return true;
                  const node=freezeObjects.find(o=>`${o.source.assetPath}|${o.source.localId}`===ref.sourceKey);
                  const fields=node?.data?.fields;
                  return !fields||(fields.freezeSource===true&&Number.isSafeInteger(fields.freezeFrameCount)&&fields.freezeFrameCount>0);
                });
                const affectsActorFreeze=actorFreezeRefs.length>0;
                const freezeElementIds=actorFreezeRefs.map(ref=>ref.elementId).filter(Number.isSafeInteger);
                const freezeFrameCount=actorFreezeRefs.reduce((max,ref)=>{
                  const node=Array.isArray(freezeObjects)?freezeObjects.find(o=>`${o.source.assetPath}|${o.source.localId}`===ref.sourceKey):null;
                  return Math.max(max,node?.data?.fields?.freezeFrameCount??0);
                },0);
                const freezeMeta=affectsActorFreeze?{affectsActorFreeze:true,freezeElementIds,freezeFrameCount}:{affectsActorFreeze:false};
                unhandled.push({...stamp(op,sample),id,actorId,actionId,reason:'keyframe-contact-geometry-pending',
                  pendingReason,contactAdmission:enemyContactAdmission,...freezeMeta,sourceSequencePath:[...path,0]});
                journal.push({id,kind:'keyframe-contact-admission-pending',frameIndex:sample.frameIndex,
                  actorId,actionId,skillId,ordinal:op.ordinal,pending:true,pendingReason,contactAdmission:enemyContactAdmission,...freezeMeta});
              }
              continue;
            }
          }
        }
        const targetEligible=friendly?(targets??recipients.actorIds).length>0:(enemyContactAdmission?enemyContactAdmission.eligible:true);
        const result=step({id,frameIndex:sample.frameIndex,timeMs:sample.timeMs,sourceSequencePath:[...path,1],
          fixedDeltaSeconds:sample.fixedDeltaSeconds,reachedOwnPhase:sample.executionAllowed,
          targetEligible,eligibleTargets:targets,
          ...(enemyContactAdmission?{contactAdmission:enemyContactAdmission}:{})});
        const admittedEnemyTargetId=!friendly&&result.targetAdmitted?(enemyContactAdmission?.admittedTargetId??expectedEnemyId??null):null;
        events.push({id,actorId,actionId,skillId,...(nativeSkillId!=null?{nativeSkillId}:{}),timeMs:sample.timeMs,battleTimeSeconds:sample.battleTimeSeconds,
          sourceSequencePath:[...path,0],targetAdmitted:friendly?false:result.targetAdmitted,targetElements:friendly?[]:result.targetElements,recoveryIdsBySource,
          ...(admittedEnemyTargetId!=null?{targetId:admittedEnemyTargetId}:{}),
          ...(enemyContactAdmission?{contactAdmission:enemyContactAdmission}:{}),
          ...(friendly?{friendlyTargetAdmitted:result.targetAdmitted,
            ...(targets?{}:{friendlyTargetActorIds:recipients.actorIds})}:{}),
          ...(entityMotion?{executionPose:entityMotion.pose()}:{} )});
        if(friendly&&result.targetAdmitted){
          const delivery={actorId,actionId,controlId:program.controlId,formIndex:program.formIndex,
          ordinal:op.ordinal,frameIndex:sample.frameIndex,timeMs:sample.timeMs,sourceSequencePath:[...path,0],nativeSkillId,
          ownInjectionAdmitted:true,friendlyTargetInjection:true};
          if(targets){
            for(const [index,target] of result.admittedTargets.entries())receipts.push({...delivery,
              id:`${id}:friendly:${index}`,sourceKey:op.sourceKey,sourceSequencePath:[...path,0,index],
              targetId:target.id,targetKind:target.kind,injectionReceiver:{kind:recipients.kind,policy:recipients.policy,
                area:recipients.area,geometryObserved:recipients.geometryObserved}});
          }else receipts.push({...delivery,id:`${id}:friendly`,injectionReceiver:recipients});
        }
        receipts.push(...result.ownReceipts);journal.push({id,frameIndex:sample.frameIndex,...result});
      }
      const ends=lifecycle.endFrame();
      const frameControl=lifecycle.snapshot().frameControl;
      if(frameControl){
        if(steps.size)throw new Error('循环回跳跨越活跃注入，需要当前ISkillLoopListener.ResetTime接线');
        journal.push({...frameControl,actorId,actionId,timeMs:sample.timeMs,sourceSequencePath:[...sample.sourceSequencePath,3,frameControl.ordinal]});
      }
      for(const op of ends) {
        if(entityMotion?.supports(op.instruction))journal.push(entityMotion.end(op.instruction,sample));
        if(!steps.has(op.ordinal)&&!ownBehaviors.has(op.ordinal)) unhandled.push(op);steps.delete(op.ordinal);ownBehaviors.delete(op.ordinal);
        unboundFriendlyOrdinals.delete(op.ordinal);pendingContactOrdinals.delete(op.ordinal);
      }
      const observedOperations=unhandled.map(op=>stamp(op,sample));
      if(trackGroupSelection?.includeCurrentReceipts){receiptHistory.push(...receipts);targetEventHistory.push(...events);
        operationHistory.push(...observedOperations.filter(op=>op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData').map(op=>({...op,actionId})));}
      return {events,receipts,unhandled:observedOperations,journal,spawns,...(frameControl?{frameControl}:{})};
    },
    interrupt(sample=lastSample) {
      const ends=lifecycle.interrupt();steps.clear();
      return ends.map(op=>({...stamp(op,sample),...(entityMotion?.supports(op.instruction)?{motionTermination:entityMotion.end(op.instruction,sample)}:{})}));
    },
    snapshot:lifecycle.snapshot,
  };
}

export function compileCnV2ProgramRuns(runs=[]) {
  if(!Array.isArray(runs)) throw new Error('CN program runs must be an array');
  const events=[],receipts=[],unhandled=[],journal=[],clocks=[],freezeRequests=[],spawns=[],feedbackStates=new Map();
  for(const run of runs) {
    if(run.clock&&run.frames) throw new Error('CN program run cannot mix clock and manual frames');
    for(const [key,state] of feedbackStates) {
      const [owner,enemy]=JSON.parse(key);
      if(owner===run.actorId&&state.live.size&&!run.clock?.freezeFeedback)
        throw new Error('CN successor cannot bypass a live feedback clock');
      if(owner!==run.actorId&&enemy===run.clock?.freezeFeedback?.enemyId&&state.live.size)
        throw new Error('CN shared enemy freeze requires a merged multi-actor clock');
    }
    if(run.clock?.freezeFeedback) {
      const key=JSON.stringify([run.actorId,run.clock.freezeFeedback.enemyId]);
      if(!feedbackStates.has(key)) feedbackStates.set(key,{freeze:createCnFreezeClock(),live:new Map()});
      const result=compileFeedbackRun(run,feedbackStates.get(key));
      events.push(...result.events);receipts.push(...result.receipts);unhandled.push(...result.unhandled);journal.push(...result.journal);
      freezeRequests.push(...result.freezeRequests);
      spawns.push(...result.spawns);
      clocks.push({actionId:run.actionId,journal:result.clockJournal,finalFrame:result.finalFrame,remainderSeconds:result.remainderSeconds,
        phaseOrder:run.clock.freezeFeedback.phaseOrder,completedPolicy:run.clock.freezeFeedback.completedPolicy});
      continue;
    }
    const clock=run.clock?compileCnActionFrameClock(run.clock):null;
    const frames=clock?.frames??run.frames;
    if(!Array.isArray(frames)) throw new Error('CN program run frame samples missing');
    if(clock) clocks.push({actionId:run.actionId,journal:clock.journal,finalFrame:clock.finalFrame,remainderSeconds:clock.remainderSeconds});
    const runner=createCnV2ProgramRunner(run);
    for(const frame of frames) {
      const result=runner.advanceFrame(frame);
      events.push(...result.events);receipts.push(...result.receipts);
      unhandled.push(...result.unhandled.map(op=>({...op,actionId:run.actionId})));
      journal.push(...result.journal);
      spawns.push(...result.spawns);
    }
    if(run.interruptAtEnd===true) unhandled.push(...runner.interrupt(run.clock?.ticks.at(-1)??frames.at(-1)).map(op=>({...op,actionId:run.actionId})));
  }
  return {events,receipts,unhandled,journal,clocks,freezeRequests,spawns,formSelections:runs.flatMap(r=>r.formSelection?[r.formSelection]:[])};
}
