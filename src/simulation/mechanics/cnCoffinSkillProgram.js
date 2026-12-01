import {runCnSummonedSkill} from './cnSummonedSkillProgram';

export function runCnCoffinSkillProgram({scenario,source,request,cast,rank,feedbackClock,entityMotion,incremental=false}){
  const programs=source.programs.filter(program=>program.controlId===cast.skillId&&program.formIndex===0);
  const controls=source.controls.filter(control=>control.skillId===cast.skillId);
  const counts=controls[0]?.players?.[0]?.frameCountDict?.filter(row=>row.key===0);
  if(programs.length!==1||controls.length!==1||counts?.length!==1||!Number.isSafeInteger(counts[0].frameCount))
    throw new Error('CoffinItem cast requires its actual source program and frame count');
  const program=programs[0],frameCount=counts[0].frameCount,nativeElf=source.nativeElf?.agent==='ElfItem',run=runCnSummonedSkill({scenario,source,program,frameCount,rank,feedbackClock,entityMotion,incremental,
    request:{...request,skillId:cast.skillId,timeMs:cast.timeMs,sourceSequencePath:cast.sourceSequencePath,
      programInstanceId:cast.id,clockSubphase:0,destroyedAtMs:cast.deathSkill?scenario.time.durationMs+1:request.destroyedAtMs}});
  if(incremental){
    const project=delta=>projectCnItemSkillOutput({run:{...delta,clocks:[{finalFrame:run.session.snapshot().frameIndex,
      journal:delta.clockJournal,timeMs:run.session.snapshot().lastTime}]},program,frameCount,nativeElf});
    return {session:run.session,drain:()=>project(run.session.drain()),
      advance:(tick,phase)=>project(run.session.advance(tick,phase))};
  }
  return projectCnItemSkillOutput({run,program,frameCount,nativeElf});
}

function projectCnItemSkillOutput({run,program,frameCount,nativeElf}){
  const model=op=>nativeElf&&op.instruction?.behaviorType==='ConfigSpecialStateBehaviorData'&&
    op.instruction.fields.specialStateType?.rawValue===8&&op.instruction.fields.elementList?.length===0;
  const presentation=run.unhandled.filter(op=>model(op)&&['start','end'].includes(op.phase)).map(op=>({
    kind:'native-item-model-visibility',actionId:op.actionId,timeMs:op.timeMs,sourceSequencePath:op.sourceSequencePath,
    sourceKey:op.sourceKey,operation:op.phase==='start'?'hide':'show',presentationRendered:false,numericalSideEffects:false}));
  const own=[];
  for(const receipt of run.receipts){
    const instruction=program.instructions.find(instruction=>instruction.ordinal===receipt.ordinal);
    if(instruction?.opcode==='inject-own')own.push({...receipt,instruction});
  }
  for(const operation of run.unhandled)if(operation.phase==='start'&&operation.instruction.opcode==='inject-own')
    own.push({...operation,instruction:operation.instruction});
  const unhandled=run.unhandled.filter(operation=>operation.phase==='start'&&
    !model(operation)&&!['ConfigAudioBehaviorData','ConfigEffectBehaviorData','ConfigInjectToOwnElementBehaviorData'].includes(operation.instruction.behaviorType));
  const interruptedMotion=run.unhandled.flatMap(operation=>operation.motionTermination?[operation.motionTermination]:[]);
  return {...run,journal:[...run.journal,...interruptedMotion,...presentation],own,unhandled,program,frameCount};
}
