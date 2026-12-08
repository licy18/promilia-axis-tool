<template>
  <Teleport to="body">
    <div v-if="open" class="lab-overlay" @click.self="emit('close')">
      <section class="lab" role="dialog" aria-modal="true" aria-labelledby="cn-battle-lab-title"
        data-testid="cn-battle-lab" @keydown.stop @keydown.esc="emit('close')">
        <header>
          <div><h2 id="cn-battle-lab-title">实验室</h2><p>固定轴换装复算与国服战斗回执</p></div>
          <button ref="closeButton" type="button" aria-label="关闭实验室" @click="emit('close')">关闭</button>
        </header>
        <div class="lab-tabs" role="group" aria-label="实验室内容">
          <button type="button" :aria-pressed="view === 'builds'" @click="view = 'builds'">装配对比</button>
          <button type="button" :aria-pressed="view === 'log'" @click="view = 'log'">国服日志</button>
        </div>

        <template v-if="view === 'builds'">
          <div class="lab-actions">
            <button type="button" data-testid="cn-lab-freeze" :disabled="running" @click="freezeAxis">锁定当前轴</button>
            <button type="button" data-testid="cn-lab-read-loadout" :disabled="!frozen || running" @click="readWorkbenchLoadout">取工作台装配与奇波</button>
            <button type="button" class="primary" data-testid="cn-lab-run" :disabled="!frozen || running" @click="runComparison">复算比较</button>
            <button v-if="running" type="button" @click="cancelComparison">取消计算</button>
          </div>
          <p v-if="frozen" data-testid="cn-lab-frozen-axis">
            {{ frozen.planning.source.dataBuild }} · {{ frozen.actions.length }} 条输入 · {{ seconds(frozen.observationMs) }} 秒
            <span v-if="frozen.baseline.targetEnemyPreset"> · 目标 {{ frozen.baseline.targetEnemyPreset.enemyId }}</span>
          </p>
          <p v-if="progress" role="status">{{ progress }}</p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>

          <details v-if="candidateBuild" open :key="candidateId">
            <summary>比较方案装配</summary>
            <fieldset :disabled="running">
              <div class="lab-setup">
                <label>角色
                  <select v-model.number="candidateId" data-testid="cn-lab-hero">
                    <option v-for="id in characterIds" :key="id" :value="id">{{ heroName(id) }}</option>
                  </select>
                </label>
                <label class="lab-check">
                  <input type="checkbox" :checked="Boolean(candidateBuild.nativePanel)"
                    data-testid="cn-lab-cultivation" @change="updateCandidatePanel($event.target.checked)" />
                  按养成面板
                </label>
                <label v-if="!candidateBuild.nativePanel">攻击力
                  <input type="number" min="1" :value="candidateBuild.attack" data-testid="cn-lab-attack"
                    @input="updateCandidate({ key: 'attack', value: $event.target.valueAsNumber })" />
                </label>
              </div>
              <CnPlanningLoadoutPanel v-if="candidateBuild.nativePanel" :baseline="candidateBuild"
                :character-id="candidateId" :catalog="loadoutCatalog" :load-error="loadoutError"
                :show-support="false" @update-baseline="updateCandidate" @load-catalog="emit('load-catalog')" />
              <p v-if="petBuilds?.length">奇波 {{ petBuilds.map(row => petName(row.petId)).join(' · ') }}</p>
            </fieldset>
          </details>

          <template v-if="comparisonRows.length">
            <div class="lab-result-heading">
              <h3>结算对比</h3>
              <label>伤害窗口 <select v-model.number="windowMs" data-testid="cn-lab-window">
                <option v-for="option in windows" :key="option.durationMs" :value="option.durationMs">{{ seconds(option.durationMs) }} 秒</option>
              </select></label>
            </div>
            <div class="lab-scroll">
              <table data-testid="cn-lab-results">
                <thead><tr><th>指标</th><th>基线</th><th>比较方案</th><th>变化</th></tr></thead>
                <tbody><tr v-for="row in comparisonRows" :key="row.label" :data-metric="row.key">
                  <th scope="row">{{ row.label }}</th>
                  <td>{{ metricValue(row.base, row.unit) }}</td>
                  <td>{{ metricValue(row.candidate, row.unit) }}</td>
                  <td>{{ metricDiff(row) }}</td>
                </tr></tbody>
              </table>
            </div>
            <p v-if="baseMetric?.phaseChanges || candidateMetric?.phaseChanges">
              换条时刻 · 基线 {{ phaseTimes(baseMetric) }} · 比较方案 {{ phaseTimes(candidateMetric) }}
            </p>
          </template>
        </template>

        <template v-else>
          <div class="lab-actions">
            <label class="lab-file">导入国服回执
              <input type="file" accept=".json,.jsonl,application/json,application/x-ndjson"
                data-testid="cn-lab-log-file" @change="readLog" />
            </label>
            <label v-if="battleLog?.abyssRounds?.length > 1">轮次
              <select v-model.number="roundIndex" data-testid="cn-lab-abyss-round" @change="resetLogFilters">
                <option v-for="(round, index) in battleLog.abyssRounds" :key="round.recoveredAbyss.startLine" :value="index">
                  {{ index + 1 }} · {{ round.battle.name }}
                </option>
              </select>
            </label>
            <button v-if="battleLog" type="button" @click="clearLog">清除记录</button>
            <button v-if="recoveredLog && createAxis" type="button" class="primary" :disabled="creatingAxis"
              data-testid="cn-lab-create-axis" @click="createAxisFromLog">{{ creatingAxis ? '正在创建方案' : '从战报创建排轴' }}</button>
            <button v-if="canReplayAbyss" type="button" :disabled="replayRunning"
              data-testid="cn-lab-abyss-recalculate" @click="recalculateAbyss">
              {{ replayRunning ? '正在复算' : '复算当前目标' }}
            </button>
          </div>
          <p v-if="logError" class="error" role="alert">{{ logError }}</p>
          <p v-if="!battleLog">选择战斗报告 JSON 或整理后的回执 JSONL，文件在本机读取。</p>
          <template v-else>
            <template v-if="recoveredLog">
              <p data-testid="cn-lab-log-source">国服战斗报告 · {{ recoveredLog.battle.name }}
                <template v-if="recoveredLog.recoveredAbyss"> · 房间 {{ recoveredLog.battle.dungeonId }}</template>
                <template v-else> · 副本 {{ recoveredLog.battle.dungeonId }} / 关卡 {{ recoveredLog.battle.stageId }}</template>
                <template v-if="!recoveredLog.source.complete"> · 部分字段缺失</template>
              </p>
              <p>{{ recoveredLog.source.dataBuild ? `战斗构建 ${recoveredLog.source.dataBuild}` : '战斗构建未确认' }}
                <template v-if="recoveredLog.source.referenceBuild"> · 配置参照 {{ recoveredLog.source.referenceBuild }}</template>
                · 到包观察 {{ time(recoveredLog.battle.captureMs) }}
                <template v-if="recoveredLog.pauseWindows.length"> · 副本停表 {{ time(recoveredLog.battle.pauseDurationMs) }}</template>
              </p>
              <dl class="log-metrics" data-testid="cn-lab-log-metrics">
                <template v-if="logTarget">
                  <div><dt>目标实扣</dt><dd>{{ number(capturedMetrics.hpDamage) }}</dd></div>
                  <div><dt>首次观测破韧</dt><dd>{{ time(capturedMetrics.firstBreakMs) }}</dd></div>
                  <div><dt>观测换条</dt><dd>{{ capturedMetrics.phaseChanges }} 次</dd></div>
                  <div><dt>击杀回执</dt><dd>{{ time(capturedMetrics.firstLethalMs) }}</dd></div>
                </template>
                <template v-else>
                  <div><dt>服务器通关</dt><dd>{{ time(recoveredLog.battle.clearMs) }}</dd></div>
                  <div><dt>敌方实扣</dt><dd>{{ number(capturedMetrics.hpDamage) }}</dd></div>
                  <div><dt>通关平均 DPS</dt><dd>{{ number(capturedMetrics.averageDps) }}</dd></div>
                  <div><dt>确认击败</dt><dd>{{ capturedMetrics.defeated }} / {{ recoveredLog.targets.length }}</dd></div>
                </template>
              </dl>
              <p data-testid="cn-lab-capture-counts">{{ capturedMetrics.confirmed }} 笔服务器伤害回执 ·
                {{ capturedMetrics.unconfirmed }} 笔仅客户端上报 · {{ capturedMetrics.toughnessSamples }} 条韧性同步
                <template v-if="!logTarget"> · {{ capturedMetrics.phaseChanges }} 次观测换条</template>
              </p>
              <p v-if="capturedMetrics.damageMatchesServer !== null" data-testid="cn-lab-capture-damage-check">
                服务器累计 {{ number(recoveredLog.battle.serverDamage) }} ·
                {{ capturedMetrics.damageMatchesServer ? '与敌方逐击实扣一致' : '与敌方逐击实扣有差异' }}
              </p>
              <p v-if="replayResult" data-testid="cn-lab-abyss-calculation">
                {{ replayResult.target }} · {{ replayResult.audit.rows.length }} / {{ replayResult.audit.contactCount }} 笔可复算
                · {{ replayResult.audit.exactCount }} 笔一致
                · 同批实扣 {{ number(replayResult.audit.observedDamageCompared) }} · 计算 {{ number(replayResult.audit.calculatedDamageCompared) }}
                <template v-if="replayResult.audit.referenceLevels?.length"> · 部分角色等级采用参考值</template>
              </p>
            </template>
            <template v-else>
              <p data-testid="cn-lab-log-source">文件声明国服官方服务器 · {{ battleLog.source.dataBuild }} · {{ battleLog.source.encounterId }}
                <template v-if="!battleLog.source.complete"> · 片段</template>
              </p>
              <p>目标 {{ battleLog.target.enemyId }}<template v-if="battleLog.target.level"> Lv.{{ battleLog.target.level }}</template> · {{ seconds(battleLog.observationMs) }} 秒
                <template v-if="battleLog.target.hpBars"> · {{ battleLog.target.hpBars.length }} 条血</template>
              </p>
              <dl class="log-metrics" data-testid="cn-lab-log-metrics">
                <div><dt>记录 DPS</dt><dd>{{ number(officialMetrics.dps) }}</dd></div>
                <div><dt>记录扣血</dt><dd>{{ number(officialMetrics.hpDamage) }}</dd></div>
                <div><dt>首次破韧</dt><dd>{{ time(officialMetrics.firstBreakMs) }}</dd></div>
                <div><dt>首次致死</dt><dd>{{ time(officialMetrics.firstLethalMs) }}</dd></div>
              </dl>
              <p v-if="logHasMatchingReference" data-testid="cn-lab-log-vs-reference">
                {{ seconds(baseMetric.durationMs) }} 秒窗 · 回执 {{ number(officialWindow.dps) }} DPS · 基线 {{ number(baseMetric.dps) }} DPS
              </p>
              <p v-else-if="baseReport && battleLog.source.dataBuild !== baseReport.identity.dataBuild">计算核心使用 {{ baseReport.identity.dataBuild }}，此记录按导入构建查看。</p>
            </template>
            <div class="lab-result-heading">
              <h3>结算事件</h3>
              <div class="lab-actions">
                <label v-if="recoveredLog">目标 <select v-model="logTarget" data-testid="cn-lab-log-target" @change="eventPage = 0">
                  <option value="">整场</option>
                  <option v-for="(target,index) in recoveredLog.targets" :key="target.unitId" :value="target.unitId">
                    {{ target.name }} #{{ index + 1 }}{{ target.maxHp ? ` · ${number(target.maxHp)} HP` : '' }}
                  </option>
                </select></label>
                <label>类型 <select v-model="eventFilter" data-testid="cn-lab-log-filter" @change="eventPage = 0">
                  <option value="">全部</option>
                  <option v-for="(label,type) in recoveredLog ? cnRecoveredEventNames : eventTypes" :key="type" :value="type">{{ label }}</option>
                </select></label>
              </div>
            </div>
            <p v-if="!filteredEvents.length">这个筛选条件下没有回执。</p>
            <div v-else class="lab-scroll">
              <table><thead><tr><th>{{ recoveredLog ? '轴上时间' : '时间' }}</th><th>事件</th>
                  <th v-if="recoveredLog">目标</th><th>回执值</th><th>{{ recoveredLog ? '原行 / 条目' : '顺序' }}</th>
                  <th v-if="replayResult">逐击复算</th><th v-if="recoveredLog">详情</th>
                </tr></thead>
                <tbody><tr v-for="row in visibleEvents" :key="row.sequence" :data-event-type="row.type">
                  <td>{{ time(recoveredLog ? row.axisMs : row.timeMs) }}</td><td>{{ (recoveredLog ? cnRecoveredEventNames : eventTypes)[row.type] }}</td>
                  <td v-if="recoveredLog">{{ targetNames?.get(row.targetId) ?? recoveredLog.participants.get(row.targetId) ?? '—' }}</td>
                  <td>{{ eventValue(row) }}</td>
                  <td>{{ recoveredLog ? [row.sourceLine, row.entryIndex].filter(value => value != null).join(' / ') : row.sequence }}</td>
                    <td v-if="replayResult">{{ replayDamageLabel(row) }}</td>
                  <td v-if="recoveredLog"><button type="button" :aria-pressed="selectedEvent === row"
                    @click="selectedEvent = selectedEvent === row ? null : row">查看</button></td>
                </tr></tbody>
              </table>
            </div>
            <div class="lab-actions" v-if="filteredEvents.length > pageSize" aria-label="日志分页">
              <button type="button" :disabled="eventPage === 0" @click="eventPage--">上一页</button>
              <span>{{ eventPage + 1 }} / {{ Math.ceil(filteredEvents.length / pageSize) }}</span>
              <button type="button" :disabled="(eventPage + 1) * pageSize >= filteredEvents.length" @click="eventPage++">下一页</button>
            </div>
            <CnRecoveredEventDetail v-if="selectedEvent && recoveredLog" :key="selectedEvent.sequence"
              :event="selectedEvent" :participants="recoveredLog.participants" />
          </template>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { parseCnOfficialBattleLog, summarizeCnOfficialBattleLog } from '../../domain/cnOfficialBattleLog';
import { summarizeCnRecoveredBattleReport } from '../../domain/cnRecoveredBattleReport';
import { cnRecoveredEventNames, summarizeRecoveredEvent } from '../../domain/cnRecoveredBattleEvents';
import { parseCnWorkbenchBattleReport } from '../../domain/cnRecoveredAbyssRounds';
import { createCnPlanningWorkerClient } from './cnHeadlessWorkerClient';
import CnPlanningLoadoutPanel from './CnPlanningLoadoutPanel.vue';
import CnRecoveredEventDetail from './CnRecoveredEventDetail.vue';

const props = defineProps({
  open: Boolean, prepareInput: { type: Function, required: true }, heroes: { type: Array, required: true },
  pets: { type: Array, default: () => [] }, loadoutCatalog: Object, loadoutError: String,
  createAxis: Function, attachedLog: Object, openLog: Boolean, planningCatalog: Object,
});
const emit = defineEmits(['close', 'load-catalog']);
const closeButton = ref(null);
const view = ref('builds');
const frozen = shallowRef(null);
const builds = shallowRef({});
const petBuilds = shallowRef(null);
const candidateId = ref(null);
const baseReport = shallowRef(null);
const candidateReport = shallowRef(null);
const windowMs = ref(null);
const running = ref(false), progress = ref(''), error = ref('');
const replayRunning = ref(false), replayResult = shallowRef(null);
const replayDamageById = computed(() => new Map([
  ...(replayResult.value?.audit.rows ?? []), ...(replayResult.value?.audit.pending ?? []),
].map(row => [row.id, row])));
let client, job, runId = 0;
let replayId = 0, replayJob;
const characterIds = computed(() => roster(frozen.value));
const candidateBuild = computed(() => builds.value[candidateId.value]);
const heroName = id => props.heroes.find(hero => hero.characterId === id)?.name ?? String(id);
const petName = id => props.pets.find(pet => pet.petId === id || pet.id === id)?.name ?? String(id);
const roster = options => options?.teamSlots.flatMap(slot => slot.characterId == null ? [] : [slot.characterId]) ?? [];
const loadoutKeys = ['nativePanel', 'nativeLoadout', 'soulessenceId', 'soulessenceRank', 'soulessenceLevel', 'soulessenceGrade', 'nativeEquipment'];

function freezeAxis() {
  error.value = '';
  try {
    const { options } = props.prepareInput();
    frozen.value = options;
    builds.value = Object.fromEntries(roster(options).map(id => [id, options.baselinesByCharacter[id] ?? options.baseline]));
    petBuilds.value = options.petDeployments ?? null;
    candidateId.value = roster(options)[0];
    baseReport.value = candidateReport.value = null;
    windowMs.value = null;
    emit('load-catalog');
  } catch (reason) { error.value = reason.message; }
}

function readWorkbenchLoadout() {
  error.value = '';
  try {
    const { options } = props.prepareInput();
    if (options.planning.source.sourceSnapshotId !== frozen.value.planning.source.sourceSnapshotId ||
        roster(options).join(',') !== characterIds.value.join(',')) throw new Error('取装配需要相同构建和队伍。');
    builds.value = Object.fromEntries(characterIds.value.map(id => {
      const current = options.baselinesByCharacter[id] ?? options.baseline;
      return [id, { ...builds.value[id], ...Object.fromEntries(loadoutKeys.map(key => [key, current[key]])) }];
    }));
    petBuilds.value = options.petDeployments ?? null;
    candidateReport.value = null;
  } catch (reason) { error.value = reason.message; }
}

function updateCandidate({ key, value }) {
  const build = { ...candidateBuild.value, [key]: value };
  if (key === 'nativePanel' && !value) build.nativeLoadout = 0;
  if (key === 'soulessenceId' || key === 'soulessenceRank') {
    const ranks = props.loadoutCatalog?.tables.soulessence_rank.filter(row => row.relatedId === build.soulessenceId) ?? [];
    const rank = ranks.find(row => row.rank === build.soulessenceRank) ?? ranks[0];
    if (rank) {
      build.soulessenceRank = rank.rank;
      build.soulessenceLevel = Math.min(build.soulessenceLevel, rank.rankLevelLimit);
    }
  }
  builds.value = { ...builds.value, [candidateId.value]: build };
  candidateReport.value = null;
}
function updateCandidatePanel(enabled) {
  updateCandidate({ key: 'nativePanel', value: enabled ? 1 : 0 });
  if (enabled) emit('load-catalog');
}

async function runComparison() {
  const id = ++runId;
  running.value = true;
  error.value = '';
  candidateReport.value = null;
  client ??= createCnPlanningWorkerClient();
  const options = frozen.value;
  try {
    if (!baseReport.value) {
      progress.value = '正在结算基线';
      job = client.start(options, '实验室基线', { bossScope: true });
      const result = await job.promise;
      if (id !== runId) return;
      baseReport.value = retainComparisonReport(result);
      windowMs.value = result.fixedBossMetrics?.fixedWindowDps.defaultWindowMs ?? null;
    }
    progress.value = '正在结算比较方案';
    const { petDeployments, ...base } = options;
    const candidate = { ...base, baselinesByCharacter: builds.value,
      baseline: characterIds.value.length === 1 ? candidateBuild.value : base.baseline,
      ...(petBuilds.value?.length ? { petDeployments: petBuilds.value } : {}) };
    job = client.start(candidate, '实验室比较方案', { bossScope: true });
    const result = await job.promise;
    if (id === runId) candidateReport.value = retainComparisonReport(result);
  } catch (reason) {
    if (id === runId) error.value = reason.message;
  } finally {
    if (id === runId) {
      running.value = false;
      progress.value = '';
      job = null;
    }
  }
}
function cancelComparison() {
  runId++;
  job?.cancel({ terminateActive: true });
  job = null;
  running.value = false;
  progress.value = '';
}

watch(() => props.open, async open => {
  if (!open) {
    if (running.value) cancelComparison();
    cancelAbyssReplay();
    client?.dispose();
    client = undefined;
    return;
  }
  await nextTick();
  if (!props.open) return;
  if (props.openLog) {
    view.value = 'log';
    setBattleLog(props.attachedLog ?? null);
  } else if (!frozen.value) freezeAxis();
  closeButton.value?.focus();
}, { immediate: true });
onBeforeUnmount(() => { cancelComparison(); cancelAbyssReplay(); client?.dispose(); });

const windows = computed(() => baseReport.value?.fixedBossMetrics?.fixedWindowDps.windows ?? []);
const baseMetric = computed(() => summarizeSimulation(baseReport.value, windowMs.value));
const candidateMetric = computed(() => summarizeSimulation(candidateReport.value, windowMs.value));
const measures = [
  ['dps', 'DPS', ''], ['hpDamage', '窗口实际扣血', ''], ['toughnessDamage', '战斗削韧', ''],
  ['firstBreakMs', '首次破韧', 'ms'], ['breakCount', '破韧次数', ''], ['littleBreakCount', '小破韧次数', ''],
  ['firstLethalMs', '击杀时间', 'ms'],
];
const comparisonRows = computed(() => !baseMetric.value ? [] : measures.map(([key, label, unit]) => ({
  key, label, unit, base: baseMetric.value[key], candidate: candidateMetric.value?.[key] ?? null,
})));

function retainComparisonReport(report) {
  const { identity, fixedBossMetrics, targetEnemyPreset, targetWeakBreak } = report;
  if (!fixedBossMetrics) throw new Error('此结算缺少当前固定 Boss 统计。');
  const kill = fixedBossMetrics.multiBarKill ?? fixedBossMetrics.singleBarKill;
  const lethal = kill.firstLethal;
  const laterSameTick = new Set();
  if (lethal) {
    for (let index = lethal.snapshotIndex + 1; index < report.snapshots.length; index++) {
      const row = report.snapshots[index];
      if (row.timeMs !== lethal.timeMs) break;
      if (row.trackKey === 'enemyToughnessDamage') laterSameTick.add(row.hitKey);
    }
  }
  const transitions = targetWeakBreak?.transitions.filter(row =>
    !lethal || (row.timeMs <= lethal.timeMs && !laterSameTick.has(row.causedByHitKey)));
  const breaks = transitions?.filter(row => row.to === 'breaking');
  return { identity, fixedBossMetrics, targetEnemyPreset, firstLethalMs: lethal?.timeMs ?? null,
    toughnessDamage: (kill.appliedTotals ?? report.appliedTotals)?.enemyToughnessDamage ?? null,
    firstBreakMs: breaks?.[0]?.timeMs ?? null, breakCount: breaks?.length ?? null,
    littleBreakCount: transitions?.filter(row => row.to === 'little-breaking').length ?? null };
}
function summarizeSimulation(report, durationMs) {
  if (!report) return null;
  const { fixedBossMetrics, ...observed } = report;
  const window = fixedBossMetrics.fixedWindowDps.windows.find(row => row.durationMs === durationMs);
  return { ...observed, ...window, phaseChanges: fixedBossMetrics.hpBars?.changes };
}

const battleLog = shallowRef(null), logError = ref(''), logTarget = ref(''), eventFilter = ref(''), eventPage = ref(0);
const selectedEvent = shallowRef(null), creatingAxis = ref(false), roundIndex = ref(0);
const pageSize = 80;
let logId = 0;
const eventTypes = { damage: '扣血', toughness: '韧性变化', 'break-state': '破韧状态', 'hp-bar': '换血条', defeat: '击杀' };
const breakNames = { none: '正常', breaking: '破韧', ending: '恢复尾段', 'little-breaking': '小破韧', 'little-ending': '小破韧尾段' };
const recoveredLog = computed(() => battleLog.value?.abyssRounds?.[roundIndex.value] ??
  (battleLog.value?.battle ? battleLog.value : null));
const canReplayAbyss = computed(() => Boolean(props.planningCatalog && recoveredLog.value?.recoveredAbyss));
const capturedMetrics = computed(() => recoveredLog.value
  ? summarizeCnRecoveredBattleReport(recoveredLog.value, logTarget.value) : null);
const targetNames = computed(() => recoveredLog.value && new Map(recoveredLog.value.targets.map((target, index) =>
  [target.unitId, `${target.name} #${index + 1}`])));
const officialMetrics = computed(() => battleLog.value && !recoveredLog.value ? summarizeCnOfficialBattleLog(battleLog.value) : null);
const logHasMatchingReference = computed(() => {
  const log = battleLog.value, target = baseReport.value?.targetEnemyPreset, window = baseMetric.value;
  return Boolean(!recoveredLog.value && log?.source.complete && target && window && window.durationMs <= log.observationMs &&
    log.source.dataBuild === baseReport.value.identity.dataBuild && log.target.enemyId === target.enemyId &&
    log.target.packId === target.packId && log.target.level === target.level);
});
const officialWindow = computed(() => logHasMatchingReference.value
  ? summarizeCnOfficialBattleLog(battleLog.value, baseMetric.value.durationMs) : null);
const filteredEvents = computed(() => (recoveredLog.value ?? battleLog.value)?.events.filter(row =>
  (!eventFilter.value || row.type === eventFilter.value) && (!logTarget.value || row.targetId === logTarget.value)) ?? []);
const visibleEvents = computed(() => filteredEvents.value.slice(eventPage.value * pageSize, (eventPage.value + 1) * pageSize));
watch([logTarget, eventFilter, eventPage], () => { selectedEvent.value = null; });
watch(logTarget, cancelAbyssReplay);

function setBattleLog(log) {
  battleLog.value = log;
  roundIndex.value = 0;
  resetLogFilters();
}

function resetLogFilters() {
  logTarget.value = '';
  eventFilter.value = '';
  eventPage.value = 0;
  selectedEvent.value = null;
  logError.value = '';
  cancelAbyssReplay();
}

async function readLog(event) {
  const file = event.target.files[0], id = ++logId;
  event.target.value = '';
  if (!file) return;
  logError.value = '';
  try {
    const log = parseCnOfficialBattleLog(await file.text(), { jsonLines: file.name.toLowerCase().endsWith('.jsonl'),
      parseRecoveredReport: report => parseCnWorkbenchBattleReport(report, props.planningCatalog) });
    if (id !== logId) return;
    setBattleLog(log);
  } catch (reason) {
    if (id === logId) logError.value = reason.message;
  }
}
function clearLog() {
  logId++;
  setBattleLog(null);
  logError.value = '';
}

async function createAxisFromLog() {
  creatingAxis.value = true;
  logError.value = '';
  try {
    await props.createAxis(recoveredLog.value);
  } catch (error) {
    logError.value = error.message;
  } finally {
    creatingAxis.value = false;
  }
}

function cancelAbyssReplay() {
  replayId++;
  replayJob?.cancel();
  replayJob = null;
  replayRunning.value = false;
  replayResult.value = null;
}

async function recalculateAbyss() {
  const log = recoveredLog.value;
  const round = { log, ...log.recoveredAbyss };
  const target = round.enemies.find(row => row.unitId === logTarget.value) ?? round.enemies[0];
  if (logTarget.value !== target.unitId) {
    logTarget.value = target.unitId;
    await nextTick();
    if (recoveredLog.value !== log || logTarget.value !== target.unitId) return;
  }
  const catalog = props.planningCatalog, id = ++replayId;
  replayRunning.value = true;
  logError.value = '';
  replayResult.value = null;
  try {
    const [{ prepareCnRecoveredAbyssOptions }, { default: cultivation }, { loadCnPlanningSourceLoadout }] = await Promise.all([
      import('../../domain/cnRecoveredAbyssCalculation'), import('../../data/cn3217420CultivationCatalog.json'),
      import('../../data/cnPlanningSourceData'),
    ]);
    const { tables: { skill_entry: skillEntries } } = await loadCnPlanningSourceLoadout(catalog.sourceSnapshotId);
    if (id !== replayId) return;
    const options = prepareCnRecoveredAbyssOptions({ round, catalog, cultivation, skillEntries, target, recordedContacts: true });
    client ??= createCnPlanningWorkerClient();
    replayJob = client.start(options, '深渊战报复算', { bossScope: true });
    const report = await replayJob.promise;
    if (id !== replayId) return;
    replayResult.value = { target: target.name, audit: report.recordedDamageAudit };
    eventFilter.value = 'damage';
    eventPage.value = 0;
  } catch (error) {
    if (id === replayId) logError.value = error.message;
  } finally {
    if (id === replayId) { replayRunning.value = false; replayJob = null; }
  }
}

function replayDamageLabel(row) {
  if (row.type !== 'damage') return '';
  const hit = replayDamageById.value.get(`recorded-hurt:${row.sourceLine}:${row.entryIndex}`);
  if (!hit) return '—';
  return hit.reason ?? `${number(hit.calculatedDamage)}（${hit.difference > 0 ? '+' : ''}${number(hit.difference)}）`;
}

const formatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const number = value => Number.isFinite(value) ? formatter.format(value) : '—';
const seconds = ms => number(ms / 1000);
const time = ms => Number.isFinite(ms) ? `${seconds(ms)} 秒` : '—';
const metricValue = (value, unit) => unit === 'ms' ? time(value) : number(value);
const phaseTimes = metric => metric?.phaseChanges?.length
  ? metric.phaseChanges.map(row => time(row.timeMs)).join(' / ') : '—';
function metricDiff({ base, candidate, unit }) {
  if (!Number.isFinite(base) || !Number.isFinite(candidate)) return '—';
  const value = candidate - base;
  const formatted = unit === 'ms' ? time(value) : number(value);
  return value > 0 ? `+${formatted}` : formatted;
}
function eventValue(row) {
  const attacker = recoveredLog.value?.participants.get(row.attackerId);
  const skill = row.skillId ? `技能 ${row.skillId}` : null;
  switch (row.type) {
    case 'damage':
      return [number(row.hpDamage), row.barIndex != null ? `第 ${row.barIndex + 1} 条` : null,
        row.characterId ? heroName(row.characterId) : attacker, skill,
        recoveredLog.value && row.hpAfter != null ? `剩余 ${number(row.hpAfter)} HP` : null,
        row.hpLocked ? '锁血' : null].filter(Boolean).join(' · ');
    case 'unconfirmed-damage':
      return [`上报生命变化 ${number(row.reportedHpChange)}`, attacker, skill].filter(Boolean).join(' · ');
    case 'toughness':
      return recoveredLog.value ? [row.toughnessMax == null ? number(row.after) : `${number(row.after)} / ${number(row.toughnessMax)}`,
        breakNames[row.state], row.breakCount != null ? `破韧累计 ${row.breakCount}` : null].filter(Boolean).join(' · ')
        : `${number(row.before)} → ${number(row.after)}`;
    case 'break-state': return breakNames[row.state];
    case 'hp-state':
      return [row.barIndex != null ? `第 ${row.barIndex + 1} 条` : null,
        row.maxHp != null ? `上限 ${number(row.maxHp)} HP` : null,
        row.hpAfter != null ? `剩余 ${number(row.hpAfter)} HP` : null,
        row.spAfter != null ? `能量原值 ${number(row.spAfter)}` : null].filter(Boolean).join(' · ');
    case 'hp-bar':
      return [`${row.fromIndex + 1} → ${row.toIndex + 1}`,
        row.maxHp != null ? `上限 ${number(row.maxHp)} HP` : null,
        row.remainingHp != null ? `${number(row.remainingHp)} HP` : null].filter(Boolean).join(' · ');
    case 'defeat': return attacker ? `0 HP · ${attacker}` : '战斗致死';
    default: return [attacker, summarizeRecoveredEvent(row)].filter(Boolean).join(' · ');
  }
}
</script>

<style scoped>
.lab-overlay{position:fixed;inset:0;z-index:2050;display:grid;place-items:center;padding:16px;background:#080d12c4}
.lab{box-sizing:border-box;width:min(920px,100%);max-height:calc(100dvh - 32px);overflow:auto;overscroll-behavior:contain;padding:18px;color:#e2edf3;background:#171f26;border:1px solid #40545e;border-radius:10px}
header,.lab-result-heading,.lab-actions,.lab-tabs,.lab-setup{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
header,.lab-result-heading{justify-content:space-between}
h2,h3,p{margin:0}
header p,.lab>p,fieldset>p{color:#b0c2cf;font-size:13px;margin:6px 0}
.lab-tabs{border-bottom:1px solid #324550;padding:9px 0;margin-bottom:12px}
button,select,input[type=number]{min-height:32px;padding:4px 8px;color:inherit;background:#202d35;border:1px solid #526773;border-radius:5px;font:inherit;font-size:13px}
button{cursor:pointer}
button:hover:not(:disabled),button[aria-pressed=true]{border-color:#80c9ba;background:#284445}
button.primary{background:#315c5a;border-color:#639f95}
button:disabled{opacity:.55;cursor:default}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #89cebd;outline-offset:2px}
.lab .error{color:#ffb4a8}
details,.log-metrics{margin:12px 0;padding:9px;border:1px solid #324550;border-radius:6px}
summary{cursor:pointer}
fieldset{margin:6px 0 0;padding:4px;border:0;min-width:0}
label{font-size:13px}
.lab-check{display:flex;align-items:center;gap:4px}
.lab-file input{display:block;margin:4px 0;max-width:100%;font:inherit}
.lab-result-heading{margin:8px 0}
.lab-scroll{overflow:auto;max-height:360px;margin-bottom:8px}
table{width:100%;font-size:13px;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:8px 6px;border-bottom:1px solid #344550;text-align:left;white-space:nowrap}
thead th{position:sticky;top:0;background:#233139}
.log-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
dt{color:#b0c2cf;font-size:12px}
dd{margin:4px 0 0;font-weight:650;font-variant-numeric:tabular-nums}
@media(max-width:560px){.lab-overlay{padding:6px}.lab{padding:10px;max-height:calc(100dvh - 12px)}.log-metrics{grid-template-columns:repeat(2,1fr)}}
</style>
