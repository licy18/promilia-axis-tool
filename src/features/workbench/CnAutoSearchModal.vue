<template>
  <Teleport to="body">
    <div class="cn-search-backdrop" :data-theme="theme" @click.self="emit('close')">
      <section ref="dialog" class="cn-search-modal" role="dialog" aria-modal="true"
        aria-labelledby="cn-auto-search-title" tabindex="-1" data-testid="cn-auto-search-modal">
        <header class="search-header">
          <div>
            <h2 id="cn-auto-search-title">自动搜轴</h2>
            <p>{{ teamLabel || '尚未选择出战角色' }} · {{ enemyLabel }} · {{ critLabel }}</p>
          </div>
          <button ref="closeButton" type="button" aria-label="关闭自动搜轴" @click="emit('close')">✕</button>
        </header>

        <p v-if="blockedReason" class="search-notice" role="status">{{ blockedReason }}</p>
        <template v-else>
          <form class="search-config" @submit.prevent="start">
            <fieldset :disabled="running">
              <legend>搜索目标</legend>
              <div class="search-switches" role="group" aria-label="搜索目标">
                <button v-for="mode in objectives" :key="mode.key" type="button"
                  :aria-pressed="objective === mode.key" :data-testid="'cn-search-objective-' + mode.key"
                  @click="objective = mode.key">{{ mode.label }}</button>
              </div>
            </fieldset>
            <fieldset :disabled="running">
              <legend>时间口径</legend>
              <div class="search-switches" role="group" aria-label="时间口径">
                <button type="button" data-testid="cn-search-basis-elapsed" :aria-pressed="basis === 'elapsed'" @click="basis = 'elapsed'">真实经过</button>
                <button type="button" data-testid="cn-search-basis-campaign" :aria-pressed="basis === 'campaign'" @click="basis = 'campaign'">扣停表 · 表显</button>
              </div>
              <p class="search-hint">表显按原表估算扣除动画停表。技能冷却仍按原生时钟。</p>
            </fieldset>
            <fieldset :disabled="running">
              <legend>{{ isCycle ? '单轮时长' : '计分窗口' }}</legend>
              <CnLevelSliderInput v-model="seconds" :min="5" :max="maxSeconds" unit="秒"
                input-test-id="cn-search-window" input-aria-label="计分窗口秒数" />
            </fieldset>
            <fieldset v-if="isCycle" :disabled="running">
              <legend>循环轮数（末轮计分）</legend>
              <CnLevelSliderInput v-model="cycles" :min="2" :max="8" unit="轮"
                input-test-id="cn-search-cycles" input-aria-label="循环轮数" />
            </fieldset>
            <fieldset :disabled="running">
              <legend>搜索档位</legend>
              <div class="search-switches" role="group" aria-label="搜索档位">
                <button v-for="tier in tiers" :key="tier.budget" type="button" :aria-pressed="budget === tier.budget"
                  :data-testid="'cn-search-budget-' + tier.budget" @click="budget = tier.budget">
                  {{ tier.label }} <small>{{ tier.budget }} 次</small>
                </button>
              </div>
            </fieldset>
            <div class="search-run-controls">
              <label>
                <input v-model="includeCurrent" type="checkbox" data-testid="cn-search-seed"
                  :disabled="running || !seedProject.actionDrafts.length" />
                从当前轴起步
              </label>
              <button v-if="running" type="button" :disabled="stopping" data-testid="cn-search-stop" @click="stop">
                {{ stopping ? '正在停止…' : '停止并查看已有最优' }}
              </button>
              <button v-else type="submit" class="search-primary" data-testid="cn-search-start">开始搜轴</button>
            </div>
          </form>

          <div v-if="running || report" class="search-status" data-testid="cn-search-progress">
            <div role="status">
              <strong>{{ statusLabel }}</strong>
              <span>{{ evaluated }} / {{ activeConfiguration?.budget }} 次评估 · {{ formatSeconds(elapsedMs) }}</span>
              <span v-if="progress.best">当前最优 {{ primaryText(progress.best, activeConfiguration) }}</span>
            </div>
            <progress :value="evaluated" :max="activeConfiguration?.budget" aria-label="已评估候选数" />
          </div>
          <p v-if="error" class="search-notice" role="alert" data-testid="cn-search-error">{{ error }}</p>

          <section v-if="report" class="search-results" aria-label="候选时间轴">
            <p v-if="!report.top.length" class="search-notice" data-testid="cn-search-empty-results">
              {{ report.unrankedCount ? '暂无可排名的候选。部分轴的表显计分不可用。' : '暂无可应用的合法候选。' }}
              <small v-if="report.issues?.length">{{ report.issues[0] }}</small>
            </p>
            <template v-else>
              <div class="results-heading">
                <div class="results-title">
                  <h3>候选轴（{{ report.top.length }}）</h3>
                  <small v-if="report.mergedCount" data-testid="cn-search-merged">已合并 {{ report.mergedCount }} 个重复轴</small>
                </div>
                <span v-if="activeConfiguration.includeCurrent && report.baseline?.legal">起始轴 {{ primaryText(report.baseline, activeConfiguration) }}</span>
                <span v-else>限本次搜索预算</span>
              </div>
              <article v-for="(row, index) in report.top" :key="index" class="search-result" data-testid="cn-search-candidate">
                <header>
                  <strong>第 {{ index + 1 }} 名 <span>{{ primaryText(row, activeConfiguration) }}</span></strong>
                  <small>观察总伤 {{ formatInt(row.totalDamage) }}</small>
                </header>
                <p v-if="row.difference" class="candidate-difference" data-testid="cn-search-difference">
                  对比第 1 名 · 差异：{{ row.difference }}
                </p>
                <dl class="candidate-metrics">
                  <div v-for="time in timeBases" :key="time.key" :data-clock-basis="time.key">
                    <dt>{{ time.label }} · {{ formatStat(report.clockWindowMs / 1000) }}s 窗</dt>
                    <dd v-if="row[time.key].window?.status === 'complete'">
                      {{ formatDps(row[time.key].window.dps) }} DPS · 实扣 {{ formatInt(row[time.key].window.hpDamage) }}
                    </dd>
                    <dd v-else>{{ row[time.key].window?.status === 'incomplete' ? '计分窗口不足' : '口径待确认' }}</dd>
                    <dd>首杀 {{ formatSeconds(row[time.key].firstLethalMs) }}</dd>
                  </div>
                </dl>
                <p v-if="row.cycle" class="cycle-summary">
                  {{ cycleLabels[row.cycle.status] || '循环闭合待确认' }} · 第 {{ row.cycle.measureCycle }} 轮
                  <span v-if="row.cycle.reasons?.length"> · {{ row.cycle.reasons[0] }}</span>
                </p>
                <details class="candidate-sequence">
                  <summary tabindex="0">{{ row.cycle ? '单轮操作' : '操作序列' }} · {{ row.actions.length }} 步</summary>
                  <ol>
                    <li v-for="(action, step) in row.actions" :key="step">
                      <kbd v-if="action.key">{{ action.key }}{{ action.hold ? ' (Hold)' : '' }}</kbd>
                      <span class="candidate-step-time">{{ formatSeconds(action.timeMs) }}</span>
                      <span class="candidate-step-actor"> · {{ action.actorName }}</span>
                      <span :class="{ 'candidate-step-switch': action.isSwitch }"> {{ action.name }}</span>
                    </li>
                  </ol>
                </details>
                <footer class="candidate-commands">
                  <button type="button" data-testid="cn-search-export" @click="emit('export', { row, rank: index + 1 })">导出 JSON</button>
                  <button type="button" data-testid="cn-search-apply" class="search-primary"
                    @click="emit('apply', { row, basis: report.clockBasis, windowMs: report.clockWindowMs })">应用到时间轴</button>
                </footer>
              </article>
            </template>
          </section>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { useCnLoadoutModalFocus } from './CnDirectLoadoutModal.vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import { formatDps, formatInt, formatSeconds, formatStat } from './cnDisplayFormat';
import { startCnAutoSearch } from './cnAutoSearchWorkerRuntime';

const props = defineProps({
  seedProject: { type: Object, default: null },
  blockedReason: { type: String, default: '' },
  teamLabel: { type: String, default: '' },
  enemyLabel: { type: String, default: '' },
  critLabel: { type: String, default: '' },
  theme: { type: String, default: 'light' },
  opener: { type: Object, default: null },
});
const emit = defineEmits(['close', 'apply', 'export']);
const objectives = [
  { key: 'fixed-window-dps', label: '固定窗口最高 DPS' },
  { key: 'fastest-kill', label: '最速击杀' },
  { key: 'steady-state-cyclic-dps', label: '稳态循环最高 DPS' },
];
const timeBases = [{ key: 'elapsed', label: '真实经过' }, { key: 'campaign', label: '扣停表' }];
const tiers = [{ label: '快速', budget: 36 }, { label: '标准', budget: 96 }, { label: '深度', budget: 200 }];
const cycleLabels = { closed: '已闭合', 'finite-window': '有限窗参考', unclosed: '未闭合' };

const dialog = ref(null);
const closeButton = ref(null);
useCnLoadoutModalFocus(dialog, {
  initialFocus: closeButton, opener: () => props.opener, close: () => emit('close'),
});

const objective = ref('fixed-window-dps');
const basis = ref('elapsed');
const seconds = ref(Math.max(5, Math.round((props.seedProject?.durationMs ?? 15000) / 1000)));
const maxSeconds = Math.max(30, seconds.value);
const cycles = ref(3);
const budget = ref(36);
const includeCurrent = ref(Boolean(props.seedProject?.actionDrafts?.length));
const isCycle = computed(() => objective.value === 'steady-state-cyclic-dps');
const running = ref(false);
const stopping = ref(false);
const activeConfiguration = shallowRef(null);
const report = shallowRef(null);
const error = ref('');
const progress = shallowRef({});
const elapsedMs = ref(0);
const evaluated = computed(() => report.value?.statistics.evaluations ?? progress.value.evaluations ?? 0);
const statusLabel = computed(() => report.value ? (report.value.stopped ? '已停止' : '搜索完成')
  : progress.value.evaluations ? '正在评估' : '正在准备来源数据');
let job;
let timer;

function primaryText(row, configuration) {
  if (configuration.objective === 'fastest-kill') {
    const time = row[configuration.clockBasis]?.firstLethalMs;
    return time == null ? '未击杀' : formatSeconds(time);
  }
  if (row.cycle) return `${formatDps(row.cycle.measuredCycleDps)} 循环 DPS`;
  return row.scoreWindow?.status === 'incomplete' ? '计分窗口不足' : `${formatDps(row.scoreWindow?.dps)} DPS`;
}

async function start() {
  if (running.value || props.blockedReason || !props.seedProject) return;
  const configuration = { objective: objective.value, clockBasis: basis.value, windowMs: Math.round(seconds.value) * 1000,
    cycles: Math.round(cycles.value), budget: budget.value, includeCurrent: includeCurrent.value };
  activeConfiguration.value = configuration;
  report.value = null;
  progress.value = {};
  error.value = '';
  running.value = true;
  elapsedMs.value = 0;
  const started = performance.now();
  timer = setInterval(() => { elapsedMs.value = performance.now() - started; }, 250);
  try {
    job = startCnAutoSearch(props.seedProject, configuration, { onProgress: state => { progress.value = state; } });
    report.value = await job.promise;
  } catch (cause) {
    if (cause.name !== 'AbortError') error.value = cause.message;
  } finally {
    elapsedMs.value = performance.now() - started;
    clearInterval(timer);
    job = null;
    running.value = false;
    stopping.value = false;
  }
}
function stop() {
  stopping.value = true;
  job?.stop();
}

onBeforeUnmount(() => {
  clearInterval(timer);
  job?.cancel();
});
</script>

<style scoped>
.cn-search-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3500;
  display: grid;
  place-items: center;
  padding: 12px;
  background: var(--overlay-backdrop);
}

.cn-search-modal {
  width: min(720px, 100%);
  max-height: min(86dvh, 800px);
  overflow: auto;
  box-sizing: border-box;
  padding: 15px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  background: var(--surface);
  color: var(--ink);
  font: 13px var(--f-sans);
  box-shadow: 0 18px 44px rgb(63 45 28 / .18), 0 2px 8px rgb(63 45 28 / .08);
}

.cn-search-backdrop[data-theme='dark'] .cn-search-modal {
  box-shadow: 0 18px 42px -12px rgb(0 0 0 / .65), 0 2px 8px rgb(0 0 0 / .35);
}

.search-header, .results-heading, .search-result header, .candidate-commands, .search-run-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.search-header { border-inline-start: 3px solid var(--mark); padding-inline-start: 10px; }
.search-header h2 { margin: 0; font: 700 21px var(--f-display); }
.search-header p, .search-hint { margin: 3px 0 0; color: var(--body); font-size: 12px; }
.search-config, .candidate-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 12px 0;
}

fieldset { min-inline-size: 0; margin: 0; padding: 7px; border: 1px solid var(--line); border-radius: var(--r-card); }
legend { padding-inline: 3px; font-size: 12px; font-weight: 600; }
.search-switches { display: flex; flex-wrap: wrap; gap: 4px; }
button {
  padding: 4px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font: inherit;
  cursor: pointer;
}
button[aria-pressed='true'] { border-color: var(--accent); background: var(--sel); color: var(--on-sel); font-weight: 600; }
button:hover:not(:disabled) { border-color: var(--mark); }
button:focus-visible, summary:focus-visible { outline: var(--focus-ring); outline-offset: 1px; }
button:disabled { opacity: .55; cursor: default; }
.search-primary { color: var(--on-accent); background: var(--accent); border-color: var(--accent); font-weight: 600; }
.search-run-controls { grid-column: 1 / -1; align-self: end; }
.search-run-controls button { margin-inline-start: auto; }
.search-run-controls label { display: inline-flex; align-items: center; gap: 3px; color: var(--body); }
.search-run-controls input, progress { accent-color: var(--mark); }

.search-status { padding: 7px 9px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--panel); }
.search-status div { display: flex; flex-wrap: wrap; gap: 5px 10px; }
.search-status progress { display: block; width: 100%; height: 8px; margin-top: 5px; }
.search-status span, .results-heading span, .search-result small { color: var(--body); font-size: 12px; }
.search-notice { padding: 8px; border: 1px solid var(--line); border-radius: var(--r-card); color: var(--body); }
.search-notice small { display: block; margin-top: 4px; }
.results-heading { margin-top: 10px; }
.results-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; }
.results-heading h3 { margin: 0; font-size: 14px; }
.results-title small { color: var(--muted); font-size: 11px; }
.candidate-difference { margin: 4px 0 0; color: var(--mark-deep); font-size: 12px; }
.search-result { margin-top: 7px; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--panel); }
.search-result strong span { margin-inline-start: 5px; color: var(--mark-deep); font-variant-numeric: tabular-nums; }
.candidate-metrics { margin: 7px 0; }
.candidate-metrics dt { color: var(--body); font-size: 11px; }
.candidate-metrics dd { margin: 0; font-variant-numeric: tabular-nums; }
.cycle-summary { margin: 5px 0; color: var(--body); }
.candidate-sequence { color: var(--body); }
.candidate-sequence summary { width: fit-content; cursor: pointer; }
.candidate-sequence ol {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
  gap: 4px 14px;
  padding-inline-start: 20px;
}
.candidate-step-time, .candidate-step-actor, .candidate-step-switch { white-space: nowrap; }
.candidate-sequence kbd { margin-inline-end: 4px; }
kbd { display: inline-block; border: 1px solid var(--line-strong); border-radius: var(--r-btn); background: var(--surface); padding-inline: 3px; font: 11px var(--f-mono); }
.candidate-commands { justify-content: end; margin-top: 7px; }

@media (max-width: 560px) {
  .search-config { grid-template-columns: 1fr; }
}
</style>
