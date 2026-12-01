// Shared by the installed runtime, the recipe compiler and client intake.
// Numeric enum defaults describe the installed CB2 adapter, not an unknown client.
export const ACTION_INPUT_SEMANTICS = Object.freeze({
  IMMEDIATE_INTERRUPT: 'immediate-interrupt',
  BUFFERED_UNTIL_FRAME: 'buffered-until-frame',
  IMMEDIATE_CONTINUOUS: 'immediate-continuous',
  UNRESOLVED: 'unresolved',
});

// Current CN PlayerSkillInputAction. The caller supplies actual input/update
// order and the result of OnKeyPress; no wall clock or mouse duration is guessed.
export function stepCnPlayerSkillInput(state, event) {
  if (!['none', 'pressed'].includes(state?.keyState) ||
      !Number.isFinite(state.pressedTimeSeconds) || state.pressedTimeSeconds < 0)
    throw new Error('当前技能输入需要明确按键状态');
  let next = {...state}, callback = null, callbackState = null;
  if (event?.kind === 'key') {
    if (typeof event.isPress !== 'boolean') throw new Error('按键事件需要按下或松开');
    if (event.isPress && event.forbidden === true) return {state: next, callback, callbackState};
    if (next.keyState === 'none') {
      callback = event.isPress ? 'key-down' : 'trigger-charge';
      callbackState = {...next};
      if (event.isPress) next = {keyState: 'pressed', pressedTimeSeconds: 0};
    } else if (!event.isPress) {
      next.keyState = 'none';
      callback = 'key-up'; callbackState = {...next};
    }
  } else if (event?.kind === 'update') {
    if (!Number.isFinite(event.deltaSeconds) || event.deltaSeconds < 0 || typeof event.pressAccepted !== 'boolean')
      throw new Error('输入 Update 需要实际时间增量与 Press 结果');
    if (next.keyState === 'pressed') {
      next.pressedTimeSeconds = Math.fround(next.pressedTimeSeconds + Math.fround(event.deltaSeconds));
      callback = 'key-press'; callbackState = {...next};
      if (event.pressAccepted) next.keyState = 'none';
    }
  } else throw new Error('不支持的技能输入事件');
  return {state: next, callback, callbackState};
}

export function normalizeCnNormalInputMode(value, generationBatch) {
  if(value==null)return generationBatch?.source==='cn-normal-input-chain'?'tap':null;
  if(value!=='tap'&&value!=='down')throw new Error('普攻输入方式只能为 tap 或 down');
  return value;
}

export function createCnNormalTapReference({downTimeMs,pressTimeMs,stepMs}) {
  if(!Number.isSafeInteger(downTimeMs)||downTimeMs<0||!Number.isSafeInteger(stepMs)||stepMs<=0||pressTimeMs-downTimeMs!==stepMs)
    throw new Error('短按需要一次明确来源采样');
  const down=stepCnPlayerSkillInput({keyState:'none',pressedTimeSeconds:0},{kind:'key',isPress:true});
  const press=stepCnPlayerSkillInput(down.state,{kind:'update',deltaSeconds:stepMs/1000,pressAccepted:true});
  const up=stepCnPlayerSkillInput(press.state,{kind:'key',isPress:false});
  return {policy:'source-control-normal-short-release-reference',stepMs,events:[{timeMs:downTimeMs,callback:down.callback},
    {timeMs:pressTimeMs,callback:press.callback,pressedTimeSeconds:press.callbackState.pressedTimeSeconds},
    {timeMs:pressTimeMs,callback:up.callback}]};
}

export function createCnNormalTapBinding({actions, sourceSnapshotId, stepMs}) {
  return {policy: 'source-control-normal-short-release-reference', sourceSnapshotId, stepMs,
    inputs: actions.filter(action => normalizeCnNormalInputMode(action.normalInputMode,action.generationBatch)==='tap')
      .map(action => ({actionId: action.id}))};
}

// CN CastNormalSkill (0x1841a40), after StateSkillLagTimeCheck and
// SkillCastCheck. Flags must be sampled after DispatchInterruptEvent and the
// pre-input reset/notification callbacks. This selects a route, not execution.
export function selectCnNormalAttackRoute({
  slot, inContinuousAttack, eventBridgeInterrupt, stateSkillLagTimeAllowed, skillCastAllowed,
} = {}) {
  if (typeof stateSkillLagTimeAllowed !== 'boolean')
    return { status: 'unresolved', reason: 'state-skill-lag-check-required' };
  if (!stateSkillLagTimeAllowed)
    return { status: 'blocked', reason: 'state-skill-lag-check-failed' };
  if (typeof skillCastAllowed !== 'boolean')
    return { status: 'unresolved', reason: 'skill-cast-check-required' };
  if (!skillCastAllowed)
    return { status: 'blocked', reason: 'skill-cast-check-failed' };
  if (!Number.isInteger(slot) || slot < 0 || typeof inContinuousAttack !== 'boolean')
    return { status: 'unresolved', reason: 'normal-attack-route-state-required' };
  if (inContinuousAttack && slot !== 207)
    return { status: 'resolved', route: 'skill-event', skillEventType: 0 };
  if (typeof eventBridgeInterrupt !== 'boolean')
    return { status: 'unresolved', reason: 'interrupt-bridge-state-required' };
  return eventBridgeInterrupt
    ? { status: 'resolved', route: 'skill-event', skillEventType: 3, inputEventType: 1 }
    : { status: 'resolved', route: 'direct-skill-cast', slot };
}

// Native threshold event state: OnEvent uses >, Update uses ==.
// Callers supply the observed update order; this does not infer a frame clock.
export function stepBufferedActionInput(state, event) {
  if (
    !Number.isInteger(state?.currentFrame) || state.currentFrame < 0 ||
    !Number.isInteger(state?.bufferUntilFrame) || state.bufferUntilFrame < 0 ||
      typeof state?.ready !== 'boolean' ||
      state.updateAfterThreshold!=null&&typeof state.updateAfterThreshold!=='boolean' ||
      state.allowFrameRewind!=null&&typeof state.allowFrameRewind!=='boolean' ||
    !['input', 'update'].includes(event?.kind)
  ) return { status: 'unresolved', reason: 'invalid-buffer-event-state' };
  let { currentFrame, bufferUntilFrame, ready } = state;
  let execute = false;
  if (event.kind === 'input') {
    ready = true;
    execute = currentFrame > bufferUntilFrame;
  } else {
    if (!Number.isInteger(event.frame) || event.frame < 0 || event.frame < currentFrame&&!state.allowFrameRewind)
      return { status: 'unresolved', reason: 'non-monotonic-buffer-update' };
    currentFrame = event.frame;
    execute = ready && (state.updateAfterThreshold?currentFrame > bufferUntilFrame:currentFrame === bufferUntilFrame);
  }
  if (execute) ready = false;
  return {
    status: 'resolved',
    state: { currentFrame, bufferUntilFrame, ready,
      ...(state.updateAfterThreshold!=null?{updateAfterThreshold:state.updateAfterThreshold}:{}),
      ...(state.allowFrameRewind!=null?{allowFrameRewind:state.allowFrameRewind}:{}) },
    executionFrame: execute ? currentFrame : null,
  };
}

export function createBufferedActionInputInstance({
  instanceId, startFrame, bufferUntilFrame, initialReady, consumeAttackPreInputOnUpdate,updateAfterThreshold,allowFrameRewind,
}) {
  if (typeof instanceId !== 'string' || !instanceId.trim() ||
      !Number.isInteger(startFrame) || startFrame < 0 ||
      !Number.isInteger(bufferUntilFrame) || bufferUntilFrame < 0 ||
      typeof initialReady !== 'boolean' ||
      (consumeAttackPreInputOnUpdate !== undefined && typeof consumeAttackPreInputOnUpdate !== 'boolean')||
      updateAfterThreshold!==undefined&&typeof updateAfterThreshold!=='boolean'||allowFrameRewind!==undefined&&typeof allowFrameRewind!=='boolean')
    return { status: 'unresolved', reason: 'explicit-instance-initial-state-required' };
  return {
    status: 'resolved',
    instance: { instanceId, active: true,
      ...(consumeAttackPreInputOnUpdate === undefined ? {} : { consumeAttackPreInputOnUpdate }),
      buffer: { currentFrame: startFrame, bufferUntilFrame, ready: initialReady,
        ...(updateAfterThreshold!==undefined?{updateAfterThreshold}:{}),...(allowFrameRewind!==undefined?{allowFrameRewind}:{}) } },
  };
}

export function dispatchBufferedActionInput(instance, event) {
  if (!instance || typeof instance.active !== 'boolean' ||
      typeof instance.instanceId !== 'string' || event?.instanceId !== instance.instanceId)
    return { status: 'unresolved', reason: 'input-instance-mismatch' };
  if (!instance.active)
    return { status: 'ignored', reason: 'input-instance-retired', instance, executionFrame: null };
  if (event.kind === 'end' || event.kind === 'reset')
    return { status: 'resolved', instance: { ...instance, active: false }, executionFrame: null };
  if (event.kind === 'update' &&
      (instance.consumeAttackPreInputOnUpdate === true || instance.pendingUpdateFrame != null))
    return { status: 'unresolved', reason: 'pre-input-update-phases-required' };
  const result = stepBufferedActionInput(instance.buffer, event);
  if (result.status !== 'resolved') return result;
  return { status: 'resolved',
    instance: { ...instance, buffer: result.state }, executionFrame: result.executionFrame };
}

// CN Update writes the clock and clears the one-shot flag before calling the
// player's input router. The caller routes real events between these phases.
export function beginBufferedActionInputUpdate(instance, event) {
  if (event?.kind !== 'update' || event?.instanceId !== instance?.instanceId ||
      typeof instance?.consumeAttackPreInputOnUpdate !== 'boolean' ||
      instance.pendingUpdateFrame != null)
    return { status: 'unresolved', reason: 'explicit-pre-input-update-state-required' };
  if (!instance.active) return dispatchBufferedActionInput(instance, event);
  const checked = stepBufferedActionInput(instance.buffer, event);
  if (checked.status !== 'resolved') return checked;
  if (!instance.consumeAttackPreInputOnUpdate) return dispatchBufferedActionInput(instance, event);
  return { status: 'awaiting-pre-input-routing', executionFrame: null,
    instance: { ...instance, consumeAttackPreInputOnUpdate: false,
      pendingUpdateFrame: event.frame,
      buffer: { ...instance.buffer, currentFrame: event.frame } } };
}

export function finishBufferedActionInputUpdate(instance, { instanceId } = {}) {
  if (instanceId !== instance?.instanceId || !Number.isInteger(instance?.pendingUpdateFrame))
    return { status: 'unresolved', reason: 'pending-pre-input-update-required' };
  const { pendingUpdateFrame, ...resumed } = instance;
  return dispatchBufferedActionInput(resumed, { instanceId, kind: 'update', frame: pendingUpdateFrame });
}

export function classifyActionInputSemantics(
  window,
  codes = { interrupt: 3, continuous: 0, wait: 0, immediately: 1 }
) {
  const bridge = Number(window?.bridgeType);
  const continuous = Number(window?.continuousAttackType);
  if (bridge === codes.interrupt)
    return ACTION_INPUT_SEMANTICS.IMMEDIATE_INTERRUPT;
  if (bridge === codes.continuous && continuous === codes.wait)
    return ACTION_INPUT_SEMANTICS.BUFFERED_UNTIL_FRAME;
  if (bridge === codes.continuous && continuous === codes.immediately)
    return ACTION_INPUT_SEMANTICS.IMMEDIATE_CONTINUOUS;
  return ACTION_INPUT_SEMANTICS.UNRESOLVED;
}

export function resolveActionInputExecutionOffset({
  inputSemantics,
  inputOffsetFrame,
  bufferUntilFrame = null,
}) {
  if (!Number.isInteger(inputOffsetFrame) || inputOffsetFrame < 0) return null;
  if (inputSemantics === ACTION_INPUT_SEMANTICS.BUFFERED_UNTIL_FRAME) {
    if (!Number.isInteger(bufferUntilFrame) || bufferUntilFrame < 0)
      return null;
    return Math.max(inputOffsetFrame, bufferUntilFrame);
  }
  if (
    inputSemantics === ACTION_INPUT_SEMANTICS.IMMEDIATE_INTERRUPT ||
    inputSemantics === ACTION_INPUT_SEMANTICS.IMMEDIATE_CONTINUOUS
  )
    return inputOffsetFrame;
  return null;
}

export function resolveActionInputWindow({
  startFrame,
  endFrame,
  inputFrame,
  inputSemantics,
  bufferUntilFrame = null,
}) {
  if (
    ![startFrame, endFrame, inputFrame].every(Number.isInteger) ||
    startFrame < 0 ||
    endFrame <= startFrame ||
    inputFrame < startFrame ||
    inputFrame >= endFrame
  )
    return { status: 'unresolved', reason: 'input-outside-half-open-window' };
  const executionFrame = resolveActionInputExecutionOffset({
    inputSemantics,
    inputOffsetFrame: inputFrame,
    bufferUntilFrame,
  });
  return executionFrame == null
    ? { status: 'unresolved', reason: 'input-execution-semantics-unresolved' }
    : {
        status: 'resolved',
        inputFrame,
        executionFrame,
        predecessorEndFrame: executionFrame,
        interval: '[start,end)',
        inputSemantics,
      };
}
