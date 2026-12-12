// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CnAutoSearchModal from '../../features/workbench/CnAutoSearchModal.vue';
import { startCnAutoSearch } from '../../features/workbench/cnAutoSearchWorkerRuntime';
import { projectCnAutoSearchCandidates } from '../../features/workbench/cnAutoSearchWorker';

const get = id => document.body.querySelector(`[data-testid="${id}"]`);
const click = async id => {
  expect(get(id), id).toBeTruthy();
  get(id).click();
  await flushPromises();
};
const seed = { durationMs: 15000, actionDrafts: [{ id: 'seed' }] };
const warm = { window: { durationMs: 15000, status: 'complete', hpDamage: 18000, dps: 1200 }, firstLethalMs: 15400 };
const candidate = {
  elapsed: warm, campaign: { window: { status: 'incomplete' }, firstLethalMs: 13900 },
  scoreWindow: warm.window, totalDamage: 18000, actions: [{ key: 'R', timeMs: 200, actorName: '涂山小玉', name: '星决' }],
  projectText: '{"actionDrafts":[]}',
};

class FakeWorker {
  static instances = [];
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor(url) {
    this.url = String(url);
    FakeWorker.instances.push(this);
  }
  reply(data) { this.onmessage({ data }); }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  FakeWorker.instances = [];
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('CnAutoSearchModal', () => {
  it('keeps the highest ranked exact sequence and annotates timing or action differences for ties', () => {
    const skill = { type: 'skill', actorCharacterId: 101010, skillId: 10101012, startMs: 100, durationMs: 300 };
    const swap = { type: 'switch', actorCharacterId: 101010, targetCharacterId: 109002, startMs: 500, durationMs: 0 };
    const row = (id, actions, dps = 30) => ({ id, actions, scoreWindow: { dps } });
    const report = { objective: 'fixed-window-dps', clockBasis: 'elapsed', clockWindowMs: 15000, top: [
      row('first', [skill, swap]),
      row('duplicate', [{ ...skill, id: 'different-id', timingSourceIdentity: 'cache', endMs: 400 }, swap]),
      row('later', [skill, { ...swap, startMs: 540 }]),
      row('different-end', [{ ...skill, durationMs: 320 }, swap]),
      row('different-skill', [{ ...skill, skillId: 10101013 }, swap]),
      row('lower-score', [skill], 20),
    ] };
    const project = vi.fn(candidate => candidate.id);
    const result = projectCnAutoSearchCandidates(report,
      action => ({ key: action.skillId === 10101013 ? 'R' : 'E' }), project);
    expect(result.mergedCount).toBe(1);
    expect(result.top.map(candidate => [candidate.projectText, candidate.difference])).toEqual([
      ['first', null], ['later', '第 2 步 +40ms'], ['different-end', '第 1 步结束 +20ms'],
      ['different-skill', '第 1 步改为 R'], ['lower-score', null],
    ]);
    expect(project).toHaveBeenCalledTimes(5);
  });

  it('configures a search without selects, reports progress, stops and exposes a candidate', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const wrapper = mount(CnAutoSearchModal, { props: { seedProject: seed, teamLabel: '涂山小玉（柯瑞夏）', enemyLabel: '木桩' } });
    expect(get('cn-auto-search-modal').querySelector('select')).toBeNull();
    expect(get('cn-search-window').value).toBe('15');
    await click('cn-search-objective-steady-state-cyclic-dps');
    expect(get('cn-search-cycles').value).toBe('3');
    await click('cn-search-objective-fixed-window-dps');
    expect(get('cn-search-cycles')).toBeNull();
    await click('cn-search-basis-campaign');
    await click('cn-search-budget-96');
    await click('cn-search-seed');
    await click('cn-search-start');
    const worker = FakeWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'search', seedProject: seed,
      configuration: { objective: 'fixed-window-dps', clockBasis: 'campaign', windowMs: 15000, cycles: 3, budget: 96, includeCurrent: false } });
    worker.reply({ kind: 'progress', state: { evaluations: 23, best: candidate } });
    await flushPromises();
    expect(get('cn-search-progress').textContent).toContain('23 / 96');
    expect(get('cn-search-progress').textContent).toContain('1,200.000 DPS');
    await click('cn-search-stop');
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'stop' });
    const tied = { ...candidate, difference: '第 2 步 +40ms', actions: [
      { key: '2', timeMs: 540, actorName: '艾妮丝', name: '切至涂山小玉', isSwitch: true },
    ] };
    worker.reply({ kind: 'result', report: { top: [candidate, tied], mergedCount: 1, clockWindowMs: 15000, clockBasis: 'campaign', stopped: true,
      statistics: { evaluations: 24 } } });
    await flushPromises();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(get('cn-search-candidate').textContent).toContain('计分窗口不足');
    expect(get('cn-search-candidate').querySelector('kbd').textContent).toBe('R');
    expect(get('cn-search-merged').textContent).toContain('已合并 1 个重复轴');
    expect(get('cn-search-difference').textContent).toContain('第 2 步 +40ms');
    expect(get('cn-auto-search-modal').querySelector('.candidate-step-switch').textContent).toContain('切至涂山小玉');
    await click('cn-search-export');
    await click('cn-search-apply');
    expect(wrapper.emitted('export')[0][0]).toEqual({ row: candidate, rank: 1 });
    expect(wrapper.emitted('apply')[0][0]).toEqual({ row: candidate, basis: 'campaign', windowMs: 15000 });
    wrapper.unmount();
  });

  it('traps keyboard focus, restores the opener and gates locked drafts', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    let wrapper;
    wrapper = mount(CnAutoSearchModal, { props: {
      blockedReason: '实录轴已锁定', opener, onClose: () => wrapper.unmount(),
    } });
    await flushPromises();
    const dialog = get('cn-auto-search-modal');
    const close = dialog.querySelector('button');
    close.getClientRects = () => [{ width: 10, height: 10 }];
    expect(dialog.textContent).toContain('实录轴已锁定');
    expect(get('cn-search-start')).toBeNull();
    expect(document.activeElement).toBe(close);
    for (const shiftKey of [true, false]) {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true, bubbles: true });
      close.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(close);
    }
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true }));
    await flushPromises();
    expect(get('cn-auto-search-modal')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('cleans up immediately on close, timeout or worker error', async () => {
    vi.useFakeTimers();
    const worker = new FakeWorker('worker');
    const first = startCnAutoSearch(seed, {}, { createWorker: () => worker });
    const cancelled = expect(first.promise).rejects.toMatchObject({ name: 'AbortError' });
    first.cancel();
    await cancelled;
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.onmessage).toBeNull();

    const slow = new FakeWorker('worker');
    const second = startCnAutoSearch(seed, {}, { createWorker: () => slow, timeoutMs: 20 });
    const timedOut = expect(second.promise).rejects.toThrow('已停止后台任务');
    vi.advanceTimersByTime(20);
    await timedOut;
    expect(slow.terminate).toHaveBeenCalledOnce();

    const failed = new FakeWorker('worker');
    const third = startCnAutoSearch(seed, {}, { createWorker: () => failed });
    failed.reply({ kind: 'error', message: '来源加载失败' });
    await expect(third.promise).rejects.toThrow('来源加载失败');
    expect(failed.terminate).toHaveBeenCalledOnce();
  });

  it.each([null, 8000])('isolates dialog keys and restores the prior score window (%s) on undo/redo', async previousWindow => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    class WorkbenchWorker extends FakeWorker {
      postMessage = vi.fn(request => {
        if (!request.resultMode) return;
        queueMicrotask(() => this.onmessage?.({ data: { id: request.id, ok: true, report: {
          kind: request.resultMode === 'full' ? 'cn-headless-result-report' : 'cn-headless-timeline-preview',
          actions: [], snapshots: [], mainSkillLifecycles: [],
          displayFacts: [], actionCompletions: [], controlBindings: [], cooldownReadiness: [],
        } } }));
      });
    }
    vi.stubGlobal('Worker', WorkbenchWorker);
    vi.resetModules();
    const { default: Workbench } = await import('../../views/Workbench.vue');
    const wrapper = mount(Workbench, { attachTo: document.body,
      global: { stubs: { RouterLink: true, CnCombatReportDialog: true } } });
    try {
      await vi.dynamicImportSettled();
      await flushPromises();
      await click('cn-qs-load-and-calc');
      await vi.waitFor(() => expect(document.querySelectorAll('[data-testid="workbench-timeline-operation-marker"]')).toHaveLength(5));
      wrapper.vm.updateCnTeamBonus('cnHomeTotems', { levelsByBuildId: { 140010: 8 } });
      await flushPromises();
      wrapper.vm.cnScoreWindowMs = previousWindow;
      const resultStrip = wrapper.getComponent({ name: 'CnResultStrip' });
      const axis = () => [...document.querySelectorAll('[data-testid="workbench-timeline-operation-marker"]')]
        .map(element => [element.textContent.trim(), Number(element.dataset.startMs)]);
      await wrapper.get('[data-testid="workbench-timeline-operation-marker"]').trigger('click');
      const originalAxis = axis();
      const historyCount = () => get('workbench-undo-edit').dataset.historyCount;
      const originalHistoryCount = historyCount();
      const keydown = (key, modifiers = {}, target = document.activeElement) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers }));
      const verifyBlockedKeys = async (fn = () => document.activeElement) => {
        for (const [key, modifiers] of [
          ['Delete'], ['Backspace'], ['ArrowRight'], ['ArrowLeft'],
          ['z', { ctrlKey: true }], ['z', { ctrlKey: true, shiftKey: true }], ['y', { ctrlKey: true }],
        ]) {
          keydown(key, modifiers, fn());
          await flushPromises();
          expect(axis(), key).toEqual(originalAxis);
          expect(historyCount(), key).toBe(originalHistoryCount);
        }
      };
      const opener = get('cn-open-auto-search');
      opener.click();
      expect(keydown('Escape', {}, opener)).toBe(false);
      await flushPromises();
      expect(get('cn-auto-search-modal')).toBeNull();
      opener.click();
      keydown('Delete', {}, opener);
      expect(axis()).toEqual(originalAxis);
      await vi.dynamicImportSettled();
      await vi.waitFor(() => expect(get('cn-search-start'), get('cn-auto-search-modal')?.textContent ?? '没有自动搜轴浮窗').toBeTruthy());
      const closeControl = () => get('cn-auto-search-modal').querySelector('button[aria-label="关闭自动搜轴"]');
      expect(document.activeElement).toBe(closeControl());
      await verifyBlockedKeys();
      const windowInput = get('cn-search-window');
      windowInput.focus();
      expect(keydown('Backspace', {}, windowInput)).toBe(true);
      await click('cn-search-basis-campaign');
      await click('cn-search-start');
      closeControl().focus();
      await verifyBlockedKeys();
      const search = FakeWorker.instances.find(worker => worker.url.includes('cnAutoSearchWorker'));
      const searchInput = search.postMessage.mock.calls[0][0];
      expect(searchInput.seedProject.projectTransport.cnHomeTotems.levelsByBuildId[140010]).toBe(8);
      expect(searchInput.seedProject.projectTransport.cnPlanningPetByCharacter[109002].petId).toBe(500537);
      expect(searchInput.seedProject.actionDrafts).toHaveLength(5);
      expect(searchInput.configuration.clockBasis).toBe('campaign');
      const replacement = { ...searchInput.seedProject.actionDrafts[0], id: 'selected-candidate' };
      const row = { ...candidate, projectText: JSON.stringify({ durationMs: 15000, actionDrafts: [replacement],
        projectTransport: { cnSearchClock: { clockBasis: 'campaign', basisVersion: 1, clockWindowMs: 10000 } } }) };
      search.reply({ kind: 'result', report: { top: [row], clockWindowMs: 10000, clockBasis: 'campaign', statistics: { evaluations: 36 } } });
      await flushPromises();
      await verifyBlockedKeys();
      await click('cn-search-apply');
      await vi.waitFor(() => {
        const requests = FakeWorker.instances.filter(worker => worker.url.includes('cnHeadlessWorker'))
          .flatMap(worker => worker.postMessage.mock.calls.map(([request]) => request));
        expect(requests).toContainEqual(expect.objectContaining({ resultMode: 'full', options: expect.objectContaining({
          actions: [expect.objectContaining({ id: 'selected-candidate' })],
          cnHomeTotems: { levelsByBuildId: { 140010: 8 } },
          baseline: expect.objectContaining({ requestedClockWindowMs: 10000 }),
        }) }));
      });
      expect(get('cn-auto-search-modal')).toBeNull();
      expect(resultStrip.props()).toMatchObject({ clockBasis: 'campaign', windowMs: 10000 });
      expect(axis()).toEqual([originalAxis[0]]);
      expect(Number(historyCount())).toBe(Number(originalHistoryCount) + 1);
      const fullRequests = () => FakeWorker.instances.filter(worker => worker.url.includes('cnHeadlessWorker'))
        .flatMap(worker => worker.postMessage.mock.calls.map(([request]) => request))
        .filter(request => request.resultMode === 'full');
      keydown('Escape');
      await flushPromises();
      const appliedCount = fullRequests().length;
      await click('workbench-undo-edit');
      await vi.waitFor(() => expect(fullRequests()).toHaveLength(appliedCount + 1));
      expect(fullRequests().at(-1).options.actions).toHaveLength(5);
      expect(axis()).toEqual(originalAxis);
      expect(resultStrip.props()).toMatchObject({ clockBasis: 'elapsed', windowMs: previousWindow });
      await click('workbench-redo-edit');
      await vi.waitFor(() => expect(fullRequests()).toHaveLength(appliedCount + 2));
      expect(fullRequests().at(-1).options.actions).toMatchObject([{ id: 'selected-candidate' }]);
      expect(axis()).toEqual([originalAxis[0]]);
      expect(resultStrip.props()).toMatchObject({ clockBasis: 'campaign', windowMs: 10000 });
      await click('workbench-undo-edit');
      await click('cn-open-auto-search');
      await vi.dynamicImportSettled();
      await flushPromises();
      keydown('Escape');
      await flushPromises();
      expect(get('cn-auto-search-modal')).toBeNull();
      expect(document.activeElement).toBe(opener);
      keydown('Delete');
      await flushPromises();
      expect(axis()).toEqual(originalAxis.slice(1));
    } finally {
      wrapper.unmount();
      vi.resetModules();
    }
  }, 30000);
});
