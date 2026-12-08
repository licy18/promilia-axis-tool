import {cnProgramBridgeId,resolveCnSourceInterruptTarget,resolveCnNormalPressOnlyInput} from '../mechanics/cnActionBridges';
import {assertCnSourceInputAllowed} from '../mechanics/cnInputControls';

// Executed Skill1 Cast windows may advance a short Attack tap even when its
// Down cannot cast. Keep the private slot reader here; export plain receipts.
export function projectCnNormalPressContinuations({scenario,contract,programRuns,skillIndices,actionBridges}){
  const binding=contract.normalInputGestures;if(!binding)return [];
  if(binding.policy!=='source-control-normal-short-release-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.stepMs!==contract.automaticActionPrograms?.stepMs)throw new Error('普攻按压窗口需要当前来源采样合同');
  const zero=new Set((contract.automaticActionBridges?.cooldownSources?.logicRows??[]).filter(row=>row.inputTriggerType===1&&
    Number.isFinite(row.holdTriggerTime)&&Math.fround(row.holdTriggerTime*.001)<=Math.fround(binding.stepMs/1000)).map(row=>row.skillId));
  if(!zero.size)return [];
  return programRuns.interruptWindows.flatMap(window=>{
    if(window.dispatchKind!=='cast-source-skill'||!window.inputPermissions.heavy)return [];
    const action=scenario.actions.find(action=>action.id===window.actionId);if(!action)return [];
    const template=contract.automaticActionPrograms.templates.find(template=>template.skillId===action.skillId&&
      template.ownerKey===`hero:${action.actor.characterId}`&&template.program.formIndex===window.formIndex);
    const instruction=template?.program.instructions.find(instruction=>instruction.ordinal===window.ordinal&&template.selectedOrdinals.includes(instruction.ordinal));
    const target=resolveCnSourceInterruptTarget(instruction?.fields,contract.automaticActionPrograms.scenePolicy);
    if(!target||!contract.automaticActionPrograms.templates.some(template=>template.skillId===target.targetSkillId&&
      template.ownerKey===`hero:${action.actor.characterId}`&&zero.has(template.program.controlId)))return [];
    const timesMs=[...new Set(window.observedUpdateTimes)].filter(timeMs=>timeMs>action.startMs&&timeMs%binding.stepMs===0&&
      resolveCnNormalPressOnlyInput({scenario,contract,state:{programRuns,skillIndices,actionBridges},action,timeMs})).sort((a,b)=>a-b);
    return timesMs.length?[{actionId:action.id,skillId:action.skillId,formIndex:window.formIndex,nextSkillId:target.targetSkillId,
      nextSkillIndex:target.targetSkillIndex,kind:'source-normal-press-continuation',sourceKey:window.sourceKey,timesMs,inputLeadMs:binding.stepMs}]:[];
  });
}

// Observed ContinuousAttack opportunities only. No UI duration or legacy
// frame conversion may invent the next input time. The ordinary core still
// validates each proposed continuation and selects its actual skill/form.
export function projectCnNormalContinuations({scenario,contract,simulation}){
  const runs=simulation.cnActionProgramRuns;
  if(!runs)return [];
  const forms=new Map((runs.formSelections??[]).map(row=>[row.actionId,row.formIndex]));
  const clocks=new Map((runs.clocks??[]).filter(row=>!row.independentInstanceId).map(row=>[row.actionId,row.journal]));
  const updates=new Map();
  for(const row of simulation.cnActionBridges?.journal??[])if(row.kind==='update-begin'){
    if(!updates.has(row.bridgeId))updates.set(row.bridgeId,new Set());updates.get(row.bridgeId).add(row.timeMs);
  }
  return scenario.actions.flatMap(action=>{
    const formIndex=forms.get(action.id),clock=clocks.get(action.id)??[];
    const frameByTime=new Map();for(const tick of clock)frameByTime.set(tick.timeMs,Math.max(frameByTime.get(tick.timeMs)??-1,tick.frameIndex));
    const templates=(contract.automaticActionPrograms?.templates??[]).filter(t=>t.skillId===action.skillId&&t.program.formIndex===formIndex);
    if(templates.length!==1)return [];
    const template=templates[0];
    const continuous=template.program.instructions.filter(i=>template.selectedOrdinals.includes(i.ordinal)&&
      i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge?.rawValue===0).flatMap(instruction=>{
      const times=updates.get(cnProgramBridgeId(action.id,instruction.ordinal));
      if(!times)return [];
      const eligible=[...times].filter(time=>time>action.startMs&&time%20===0&&
        (frameByTime.get(time)??-1)>=instruction.fields.frameIndex).filter(timeMs=>{
          try{assertCnSourceInputAllowed({controls:runs.inputControls,actorId:action.actorId,timeMs,inputType:1});return true;}catch{return false;}
        }).sort((a,b)=>a-b);
      return eligible.length?[{actionId:action.id,skillId:action.skillId,formIndex,nextSkillId:instruction.fields.skillId,nextSkillIndex:instruction.fields.skillIndex,
        sourceKey:instruction.sourceKey,timesMs:eligible}]:[];
    });
    const casts=(runs.interruptWindows??[]).filter(window=>window.actionId===action.id&&window.formIndex===formIndex&&
      window.dispatchKind==='cast-source-skill'&&window.inputPermissions.normalAttack).flatMap(window=>{
      const instruction=template.program.instructions.find(i=>i.ordinal===window.ordinal&&template.selectedOrdinals.includes(i.ordinal));
      const target=resolveCnSourceInterruptTarget(instruction?.fields,contract.automaticActionPrograms.scenePolicy);
      if(!target)return [];
      const eligible=[...new Set(window.observedUpdateTimes)].filter(time=>time>action.startMs&&time%20===0).filter(timeMs=>{
        try{assertCnSourceInputAllowed({controls:runs.inputControls,actorId:action.actorId,timeMs,inputType:1});return true;}catch{return false;}
      }).sort((a,b)=>a-b);
      return eligible.length?[{actionId:action.id,skillId:action.skillId,formIndex,nextSkillId:target.targetSkillId,nextSkillIndex:target.targetSkillIndex,
        kind:'source-interrupt-normal-continuation',sourceKey:window.sourceKey,timesMs:eligible,
        ...(target.inputTargetReference?{inputTargetReference:target.inputTargetReference}:{})}]:[];
    });
    // A finite resource can continue through a normal input permission,
    // without a ContinuousAttack jump. Require an observed decrement and
    // remaining stock, so ordinary restart windows cannot create an endless
    // auto chain. The canonical input path still selects the next actual form.
    const consumed=(simulation.cnNativeCounters??[]).filter(event=>event.actorId===action.actorId&&event.actionId===action.id&&
      event.before>event.after&&event.after>0&&Number.isSafeInteger(event.maxStacks));
    const repeats=consumed.length?(runs.interruptWindows??[]).filter(window=>window.actionId===action.id&&
      window.dispatchKind==='stop-current-skill'&&window.inputPermissions.normalAttack).flatMap(window=>{
      const eligible=[...new Set(window.observedUpdateTimes)].filter(time=>time>action.startMs&&time%20===0&&
        consumed.some(event=>event.timeMs<time)).filter(timeMs=>{
        try{assertCnSourceInputAllowed({controls:runs.inputControls,actorId:action.actorId,timeMs,inputType:1});return true;}catch{return false;}
      }).sort((a,b)=>a-b);
      return eligible.length?[{actionId:action.id,skillId:action.skillId,formIndex,nextSkillId:null,nextSkillIndex:null,
        kind:'source-resource-normal-repeat',sourceKey:window.sourceKey,timesMs:eligible,
        targetSelection:'current-normal-input-slot',
        resourceElementIds:[...new Set(consumed.map(event=>event.elementId))]}]:[];
    }):[];
    const semanticId=scenario.cnTriggeredSkillDerivations?.find(d=>d.actionId===action.id)?.semanticActionId;
    const presses=(simulation.cnNormalPressContinuations??[]).filter(window=>window.actionId===action.id);
    return [...continuous,...casts,...repeats,...presses].map(window=>semanticId?{...window,actionId:semanticId,executingActionId:action.id}:window);
  });
}
