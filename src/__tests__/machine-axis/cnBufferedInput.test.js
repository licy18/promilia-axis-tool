import { describe, expect, it } from 'vitest';
import { selectCnNormalAttackRoute, beginBufferedActionInputUpdate, finishBufferedActionInputUpdate, createBufferedActionInputInstance, dispatchBufferedActionInput, stepBufferedActionInput } from '../../domain/actionInputSemantics.js';

const initial = (currentFrame = 8) => ({ currentFrame, bufferUntilFrame: 10, ready: false });

describe('CN normal attack route selection', () => {
  const allowed = { slot: 1, stateSkillLagTimeAllowed: true, skillCastAllowed: true };
  it('checks prerequisites in native order without assuming missing checks pass', () => {
    expect(selectCnNormalAttackRoute().status).toBe('unresolved');
    expect(selectCnNormalAttackRoute({ stateSkillLagTimeAllowed: false }).reason).toBe('state-skill-lag-check-failed');
    expect(selectCnNormalAttackRoute({ stateSkillLagTimeAllowed: true }).status).toBe('unresolved');
    expect(selectCnNormalAttackRoute({ ...allowed, skillCastAllowed: false }).status).toBe('blocked');
  });
  it('gives continuous attack priority over interrupt', () => {
    expect(selectCnNormalAttackRoute({ ...allowed, inContinuousAttack: true, eventBridgeInterrupt: true }).skillEventType).toBe(0);
  });
  it('bypasses continuous attack for slot 207 and preserves the remaining branches', () => {
    const special = { ...allowed, slot: 207, inContinuousAttack: true };
    expect(selectCnNormalAttackRoute({ ...special, eventBridgeInterrupt: true }).skillEventType).toBe(3);
    expect(selectCnNormalAttackRoute({ ...special, eventBridgeInterrupt: false }).route).toBe('direct-skill-cast');
  });
  it('does not send direct casts or unknown bridge state into the buffered window', () => {
    expect(selectCnNormalAttackRoute({ ...allowed, inContinuousAttack: false }).status).toBe('unresolved');
    expect(selectCnNormalAttackRoute({ ...allowed, inContinuousAttack: false, eventBridgeInterrupt: false }).route).toBe('direct-skill-cast');
  });
});

describe('CN first Update pre-input routing', () => {
  const create = () => createBufferedActionInputInstance({ instanceId: 'a', startFrame: 8,
    bufferUntilFrame: 10, initialReady: false, consumeAttackPreInputOnUpdate: true }).instance;
  const update = frame => ({ instanceId: 'a', kind: 'update', frame });
  it('routes at the new clock before the equality check and consumes only once', () => {
    const begun = beginBufferedActionInputUpdate(create(), update(10));
    expect(begun.status).toBe('awaiting-pre-input-routing');
    const routed = dispatchBufferedActionInput(begun.instance, { instanceId: 'a', kind: 'input' });
    expect(routed.executionFrame).toBeNull();
    const done = finishBufferedActionInputUpdate(routed.instance, { instanceId: 'a' });
    expect(done.executionFrame).toBe(10);
    expect(beginBufferedActionInputUpdate(done.instance, update(11)).executionFrame).toBeNull();
  });
  it('executes routed input immediately when the first Update skips the threshold', () => {
    const begun = beginBufferedActionInputUpdate(create(), update(12));
    const routed = dispatchBufferedActionInput(begun.instance, { instanceId: 'a', kind: 'input' });
    expect(routed.executionFrame).toBe(12);
    expect(finishBufferedActionInputUpdate(routed.instance, { instanceId: 'a' }).executionFrame).toBeNull();
  });
  it('does not fabricate input when the player router produces no event', () => {
    const begun = beginBufferedActionInputUpdate(create(), update(10));
    expect(finishBufferedActionInputUpdate(begun.instance, { instanceId: 'a' }).executionFrame).toBeNull();
  });
  it('stops after the router retires the behavior, even with an already queued input', () => {
    const begun = beginBufferedActionInputUpdate({ ...create(), buffer: initial() }, update(10));
    const queued = dispatchBufferedActionInput(begun.instance, { instanceId: 'a', kind: 'input' });
    const ended = dispatchBufferedActionInput(queued.instance, { instanceId: 'a', kind: 'end' });
    expect(finishBufferedActionInputUpdate(ended.instance, { instanceId: 'a' }).status).toBe('ignored');
  });
  it('rejects bypass, nested updates, foreign completion, and missing routing state', () => {
    expect(dispatchBufferedActionInput(create(), update(10)).status).toBe('unresolved');
    const begun = beginBufferedActionInputUpdate(create(), update(10));
    expect(beginBufferedActionInputUpdate(begun.instance, update(11)).status).toBe('unresolved');
    expect(dispatchBufferedActionInput(begun.instance, update(10)).status).toBe('unresolved');
    expect(finishBufferedActionInputUpdate(begun.instance, { instanceId: 'b' }).status).toBe('unresolved');
    expect(beginBufferedActionInputUpdate({ ...create(), consumeAttackPreInputOnUpdate: undefined }, update(10)).status).toBe('unresolved');
  });
});

describe('CN native buffered event ordering', () => {
  it('buffers before the threshold and consumes once on its exact update', () => {
    const queued = stepBufferedActionInput(initial(), { kind: 'input' });
    expect(queued.executionFrame).toBeNull();
    const executed = stepBufferedActionInput(queued.state, { kind: 'update', frame: 10 });
    expect(executed.executionFrame).toBe(10);
    expect(stepBufferedActionInput(executed.state, { kind: 'update', frame: 10 }).executionFrame).toBeNull();
  });
  it('does not invent execution after the threshold update already happened', () => {
    const queued = stepBufferedActionInput(initial(10), { kind: 'input' });
    expect(queued.executionFrame).toBeNull();
    expect(stepBufferedActionInput(queued.state, { kind: 'update', frame: 11 }).executionFrame).toBeNull();
  });
  it('executes a newly arriving input after the threshold immediately', () => {
    expect(stepBufferedActionInput(initial(11), { kind: 'input' }).executionFrame).toBe(11);
  });
  it('preserves missed exact threshold updates', () => {
    const queued = stepBufferedActionInput(initial(), { kind: 'input' });
    expect(stepBufferedActionInput(queued.state, { kind: 'update', frame: 12 }).executionFrame).toBeNull();
  });
  it('rejects unknown order and malformed state', () => {
    expect(stepBufferedActionInput(initial(), { kind: 'update', frame: 7 }).status).toBe('unresolved');
    expect(stepBufferedActionInput({ ...initial(), ready: 1 }, { kind: 'input' }).status).toBe('unresolved');
  });
});

describe('CN input instance lifecycle', () => {
  const create = (id, ready = false) => createBufferedActionInputInstance({
    instanceId: id, startFrame: 8, bufferUntilFrame: 10, initialReady: ready,
  }).instance;
  it('uses the source start frame without subtracting it from the threshold', () => {
    const queued = dispatchBufferedActionInput(create('a'), { instanceId: 'a', kind: 'input' });
    expect(dispatchBufferedActionInput(queued.instance, { instanceId: 'a', kind: 'update', frame: 10 }).executionFrame).toBe(10);
  });
  it.each(['end', 'reset'])('retires on %s without inventing a native ready reset', kind => {
    const ended = dispatchBufferedActionInput(create('a', true), { instanceId: 'a', kind });
    expect(ended.instance.buffer.ready).toBe(true);
    const late = dispatchBufferedActionInput(ended.instance, { instanceId: 'a', kind: 'update', frame: 10 });
    expect(late.status).toBe('ignored');
    expect(late.executionFrame).toBeNull();
  });
  it('isolates action instances and requires explicit initialization', () => {
    expect(dispatchBufferedActionInput(create('b'), { instanceId: 'a', kind: 'input' }).status).toBe('unresolved');
    expect(dispatchBufferedActionInput(create('b'), { instanceId: 'b', kind: 'update', frame: 10 }).executionFrame).toBeNull();
    expect(createBufferedActionInputInstance({ instanceId: 'c', startFrame: 8, bufferUntilFrame: 10 }).status).toBe('unresolved');
  });
});
