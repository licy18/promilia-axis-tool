import {createCnActionProgramLifecycle} from './cnActionProgramLifecycle';
import {bindCnActionLayerInjections} from './cnLayerInjections';
import {compileCnNativeLayerState} from './cnNativeLayerState';

// A source-declared preload reference for the fixed controlling actor. Native
// validity is AND: Awary(3) returns true; Hero Goonstage(4) compares the owner
// with ControllingHeroEntity. Empty/unknown conditions are not accepted.
export function compileCnPassiveStartup({scenario,binding,catalog,gradePreloaded=false,sourcePlayer}) {
  if(!binding)return {receipts:[],journal:[],unhandled:[]};
  if(binding.policy==='source-team-first-passive-foreground-reference'){
    if(binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||!Array.isArray(binding.foregroundWindows))
      throw new Error('队伍第一被动需要当前来源的实际前台窗口');
    const result={receipts:[],journal:[],unhandled:[]},executed=new Set();
    const runTeamEntry=(entry,timeMs,foregroundStartMs)=>{
      const actor=scenario.actors.find(actor=>actor.id===entry.actorId);
      const local=compileCnPassiveStartup({scenario:{...scenario,actors:[actor]},gradePreloaded,sourcePlayer,
        binding:{...binding,policy:'source-controlled-first-passive-preload-reference',entries:[entry],controllingActorId:actor.id,
          catalog:binding.catalogsByActorId[actor.id]}});
      const order=scenario.actors.indexOf(actor);
      for(const key of ['receipts','journal','unhandled'])for(const event of local[key])result[key].push({...event,
        ...(event.id?{id:`${event.id}:foreground:${foregroundStartMs}`}:{}) ,timeMs,
        ...(event.sourceSequencePath?{sourceSequencePath:[timeMs/20,0,1,order,...event.sourceSequencePath]}:{}),
        controlPolicy:binding.policy,foregroundStartMs,hostPhaseObserved:false});
      executed.add(entry.actorId);
    };
    // Always-valid passives (Awary=3 without Goonstage=4, e.g. Lanxiangzi 10101461)
    // initialize once at battle start regardless of initial foreground slot and never reset on switch.
    for(const entry of binding.entries){
      if(!Array.isArray(entry.validityConditions)||entry.validityConditions.includes(4))continue;
      runTeamEntry(entry,0,0);
    }
    for(const window of binding.foregroundWindows){
      const entry=binding.entries.find(entry=>entry.actorId===window.actorId);
      if(!entry||!entry.validityConditions?.includes(4))continue;
      // CheckCastPassiveSkill resets exected on validity loss unless tag 200
      // persists it. Goonstage(4) therefore starts tag-zero P1 again on entry.
      if(executed.has(entry.actorId)&&binding.skillTagsByActorId[entry.actorId].includes(200))continue;
      // A transition at world time zero is still an entry, rather than the
      // initial foreground preload. Use the same next-update rule as later entries.
      const timeMs=window.startMs===0&&!window.sourceTransitionId?0:window.startMs+20;
      if(timeMs>scenario.time.durationMs||timeMs>=window.endMs)continue;
      runTeamEntry(entry,timeMs,window.startMs);
    }
    return result;
  }
  catalog=binding.catalog??catalog;
  if(binding.policy!=='source-controlled-first-passive-preload-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.initializedAtMs!==0||binding.aliveReference!==true||scenario.actors.length!==1||
      binding.controllingActorId!==scenario.actors[0].id||!Array.isArray(binding.entries)||binding.entries.length!==1)
    throw new Error('CN passive startup requires the declared alive controlling-actor source reference');
  const receipts=[],journal=[],unhandled=[];
  for(const entry of binding.entries){
    const actor=scenario.actors.find(actor=>actor.id===entry.actorId),hero=actor?.source?.character;
    const system=String(hero?.skillSystem??'').split('|').filter(Boolean).map(Number);
    const passive=String(hero?.passiveSkillList??'').split('|').filter(Boolean).map(Number);
    if(!actor||actor.initialHp===0||hero.id!==actor.characterId||entry.skillId!==system[4]||entry.skillId===system[5]||
        !passive.includes(entry.skillId)||entry.skillLevel!==1||entry.formIndex!==0||entry.logicType!==6||
        !Array.isArray(entry.validityConditions)||!entry.validityConditions.length||entry.validityConditions.some(value=>![3,4].includes(value))||
        catalog?.ownerKey!==`hero:${actor.characterId}`)
      throw new Error('CN first-passive ownership, validity or uniform second-passive exclusion is not bound');
    const programs=catalog.programs.filter(program=>program.controlId===entry.controlId&&program.formIndex===0);
    if(!programs.length&&entry.emptyFormZeroControl===true){
      journal.push({actorId:entry.actorId,characterId:actor.characterId,characterName:entry.characterName??String(actor.characterId),
        skillId:entry.skillId,controlId:entry.controlId,timeMs:0,skillLevel:entry.skillLevel,
        validityConditions:entry.validityConditions.map(type=>({type,passed:true})),admitted:true,receiptCount:0,pendingCount:0,
        emptyNativeProgram:true,policy:binding.policy,serverReceiptObserved:false,secondPassive:'uniformly-unwired'});
      continue;
    }
    if(programs.length!==1)throw new Error('CN first-passive native program missing or ambiguous');
    const program=programs[0];
    if(!program.instructions.length||program.instructions.some(instruction=>instruction.opcode!=='inject-own'||instruction.startFrame!==0||
        ![0,15].includes(instruction.fields.directInjectTargetType?.rawValue)||instruction.fields.removeElementOnEnd!==false))
      throw new Error('CN passive startup requires its actual frame-zero persistent self-injection program');
    const lifecycle=createCnActionProgramLifecycle({program,selectedOrdinals:program.instructions.map(instruction=>instruction.ordinal)});
    const frame=lifecycle.beginFrame(0);
    let pendingCount=0,receiptCount=0;
    for(const op of frame.starts){
      const occurrence={id:`passive:${entry.actorId}:${entry.skillId}:start:${op.ordinal}`,
        kind:'native-first-passive-startup',passiveSkillId:entry.skillId,actorId:entry.actorId,actionId:null,
        controlId:entry.controlId,formIndex:0,ordinal:op.ordinal,frameIndex:0,timeMs:0,
        sourceSequencePath:gradePreloaded?[0,0,1,scenario.actors.indexOf(actor),op.ordinal]:[0,0,scenario.actors.indexOf(actor),op.ordinal],ownInjectionAdmitted:true};
      if(op.instruction.fields.directInjectTargetType.rawValue===15){
        if(sourcePlayer){
          const members=sourcePlayer.policy==='single-observed-controlled-player-no-incoming-reference'?[sourcePlayer.actorId]:
            sourcePlayer.policy==='source-team-controlled-player-no-incoming-reference'?sourcePlayer.actorIds:null;
          if(!sourcePlayer.id||scenario.actors.some(a=>a.id===sourcePlayer.id)||sourcePlayer.initialElementState!=='declared-empty'||
              !Array.isArray(members)||!members.includes(actor.id))throw new Error('第一被动Player接收声明不能使用英雄或未知玩家');
          receipts.push({...occurrence,injectionReceiver:{kind:'player',id:sourcePlayer.id,actorId:actor.id}});receiptCount++;
        }else{pendingCount++;unhandled.push({...occurrence,targetScope:'native-player-entity',
          reason:'passive-player-target-binding-unimplemented',elements:op.instruction.ownElements});}
      }else{receipts.push(occurrence);receiptCount++;}
    }
    lifecycle.endFrame();
    journal.push({actorId:entry.actorId,characterId:actor.characterId,characterName:entry.characterName??String(actor.characterId),
      skillId:entry.skillId,controlId:entry.controlId,timeMs:0,skillLevel:entry.skillLevel,
      validityConditions:entry.validityConditions.map(type=>({type,passed:true})),admitted:true,receiptCount,pendingCount,
      policy:binding.policy,serverReceiptObserved:false,secondPassive:'uniformly-unwired'});
  }
  return {receipts,journal,unhandled};
}

// These are actual table-declared initial element occurrences, not generated
// skills or frame-zero control programs. The regular own binder owns sampling.
export function compileCnGradePreload({scenario,binding}) {
  const actors=scenario.actors.filter(actor=>(actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes)?.initialElementRuntime==='native-source-preload');
  const receipts=[],journal=[];
  if(!actors.length){if(binding)throw new Error('定弦预载声明没有匹配的当前来源');return {receipts,journal};}
  if(binding?.policy!=='source-current-grade-initial-elements-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.initializedAtMs!==0||scenario.actors.length!==1&&binding.controlPolicy!=='source-team-switch-state-reference'||binding.actors?.length!==actors.length)
    throw new Error('定弦初始化需要当前来源及明确的单观察角色预载声明');
  for(const actor of actors){
    const grade=actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes;
    const declaration=binding.actors.find(entry=>entry.actorId===actor.id);
    if(!declaration||declaration.grade!==grade.source.grade||declaration.elementIds.join('|')!==grade.initialElementIds.join('|'))
      throw new Error('定弦预载元素与当前级列表不一致');
    const initialElementRefs=grade.initialElementIds.map(elementId=>{
      const key=`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${elementId}.asset|0`;
      const nodes=grade.initialElementObjects.filter(object=>(object.key??`${object.source.assetPath}|${object.source.localId}`)===key);
      if(nodes.length!==1||nodes[0].data.fields.elementConfigId!==elementId)throw new Error('定弦初始化默认元素来源缺失或重复');
      return {elementId,type:nodes[0].source.type,sourceKey:key,resolved:true};
    });
    const receipt={id:`grade-initial:${actor.id}:${declaration.grade}`,kind:'native-grade-initialization',actorId:actor.id,actionId:null,
      grade:declaration.grade,timeMs:0,sourceSequencePath:[0,0,0,scenario.actors.indexOf(actor)],ownInjectionAdmitted:true,initialElementRefs};
    receipts.push(receipt);journal.push({id:receipt.id,actorId:actor.id,grade:declaration.grade,timeMs:0,elementIds:[...declaration.elementIds],
      operation:'reference-initialization',policy:binding.policy,serverReceiptObserved:false,declared:true});
  }
  return {receipts,journal};
}

// Older curated source contracts can supply a small current-client passive
// catalog without replacing their existing active-skill/cultivation adapter.
export function compileCnSeparatePassivePreload({scenario,binding,startup}) {
  if(!binding?.catalog)return null;
  const own={catalog:binding.catalog,objects:binding.objects,formulas:binding.formulas,receipts:startup.receipts,passiveStartup:binding,
    gradeByActor:Object.fromEntries(scenario.actors.map(actor=>[actor.id,actor.cultivation?.grade??0])),
    randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',
      sourceSnapshotId:binding.sourceSnapshotId,actorIds:scenario.actors.map(actor=>actor.id),
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:binding.sourceSnapshotId}}};
  const bound=bindCnActionLayerInjections({scenario,binding:own});
  const state=compileCnNativeLayerState({scenario,binding:own,bound});
  return {...state,unhandled:[...bound.unhandled,...state.unhandled]};
}
