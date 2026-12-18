<template>
  <Teleport to="body">
    <div v-if="open" class="lab-overlay" @click.self="emit('close')">
      <section
        class="lab"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cn-battle-lab-title"
        data-testid="cn-battle-lab"
        @keydown.stop
        @keydown.esc="emit('close')"
      >
        <header class="lab-header">
          <div>
            <h2 id="cn-battle-lab-title">实验室</h2>
            <p class="lab-subtitle">固定轴换装复算与国服战斗回执</p>
          </div>
          <button ref="closeButton" type="button" class="lab-btn" aria-label="关闭实验室" @click="emit('close')">关闭</button>
        </header>

        <div class="lab-tabs" role="group" aria-label="实验室内容">
          <button type="button" class="lab-tab" :aria-pressed="view === 'builds'" @click="view = 'builds'">装配对比</button>
          <button type="button" class="lab-tab" :aria-pressed="view === 'log'" @click="view = 'log'">国服日志</button>
        </div>

        <template v-if="view === 'builds'">
          <div class="lab-actions">
            <button type="button" class="lab-btn" data-testid="cn-lab-freeze" :disabled="running" @click="freezeAxis">锁定当前轴</button>
            <button type="button" class="lab-btn" data-testid="cn-lab-read-loadout" :disabled="!frozen || running" @click="readWorkbenchLoadout">取工作台装配与奇波</button>
            <button type="button" class="lab-btn primary" data-testid="cn-lab-run" :disabled="!frozen || running" @click="runComparison">复算比较</button>
            <button v-if="running" type="button" class="lab-btn" @click="cancelComparison">取消计算</button>
          </div>

          <div v-if="frozen" class="lab-meta-row">
            <p class="lab-meta-text" data-testid="cn-lab-frozen-axis">
              {{ frozen.planning.source.dataBuild }} · {{ formatInt(frozen.actions.length) }} 条输入 · {{ formatSeconds(frozen.observationMs) }}
              <span v-if="frozen.baseline.targetEnemyPreset"> · 目标 {{ frozen.baseline.targetEnemyPreset.enemyId }}</span>
            </p>
            <CnCritModeControl
              :model-value="frozen.baseline?.ordinaryCritical ?? 0"
              :seed="frozen.baseline?.ordinaryCriticalSeed ?? 12345"
              locked
              locked-reason="锁定基线暴击口径"
              compact
            />
          </div>

          <p v-if="progress" class="lab-status" role="status">{{ progress }}</p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>

          <details v-if="candidateBuild" open :key="candidateId" class="lab-card">
            <summary>比较方案装配</summary>
            <fieldset :disabled="running">
              <div class="lab-setup">
                <label>角色
                  <select v-model.number="candidateId" data-testid="cn-lab-hero">
                    <option v-for="id in characterIds" :key="id" :value="id">{{ heroName(id) }}</option>
                  </select>
                </label>
                <label class="lab-check">
                  <input
                    type="checkbox"
                    :checked="Boolean(candidateBuild.nativePanel)"
                    data-testid="cn-lab-cultivation"
                    @change="updateCandidatePanel($event.target.checked)"
                  />
                  按养成面板
                </label>
                <label v-if="!candidateBuild.nativePanel">攻击力
                  <input
                    type="number"
                    min="1"
                    :value="candidateBuild.attack"
                    data-testid="cn-lab-attack"
                    @input="updateCandidate({ key: 'attack', value: $event.target.valueAsNumber })"
                  />
                </label>
              </div>
              <CnPlanningLoadoutPanel
                v-if="candidateBuild.nativePanel"
                :baseline="candidateBuild"
                :character-id="candidateId"
                :catalog="loadoutCatalog"
                :load-error="loadoutError"
                :show-support="false"
                @update-baseline="updateCandidate"
                @load-catalog="emit('load-catalog')"
              />
              <p v-if="petBuilds?.length" class="lab-meta-text">奇波 {{ petBuilds.map(row => petName(row.petId)).join(' · ') }}</p>
            </fieldset>
          </details>

          <template v-if="comparisonRows.length">
            <div class="lab-result-heading">
              <h3>结算对比</h3>
              <label>伤害窗口
                <select v-model.number="windowMs" data-testid="cn-lab-window">
                  <option v-for="option in windows" :key="option.durationMs" :value="option.durationMs">{{ formatSeconds(option.durationMs) }}</option>
                </select>
              </label>
            </div>
            <div class="lab-scroll">
              <table data-testid="cn-lab-results">
                <thead><tr><th>指标</th><th>基线</th><th>比较方案</th><th>变化</th></tr></thead>
                <tbody>
                  <tr v-for="row in comparisonRows" :key="row.label" :data-metric="row.key">
                    <th scope="row">{{ row.label }}</th>
                    <td>{{ metricValue(row.base, row.unit) }}</td>
                    <td>{{ metricValue(row.candidate, row.unit) }}</td>
                    <td>{{ metricDiff(row) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="baseMetric?.phaseChanges || candidateMetric?.phaseChanges" class="lab-meta-text">
              换条时刻 · 基线 {{ phaseTimes(baseMetric) }} · 比较方案 {{ phaseTimes(candidateMetric) }}
            </p>
          </template>
        </template>

        <template v-else>
          <div class="lab-actions">
            <label v-if="battleLog" class="lab-file-btn">
              <span>重新导入国服回执</span>
              <input
                type="file"
                accept=".json,.jsonl,application/json,application/x-ndjson"
                data-testid="cn-lab-log-file"
                @change="readLog"
              />
            </label>
            <label v-if="battleLog?.abyssRounds?.length > 1">轮次
              <select v-model.number="roundIndex" data-testid="cn-lab-abyss-round" @change="resetLogFilters">
                <option v-for="(round, index) in battleLog.abyssRounds" :key="round.recoveredAbyss.startLine" :value="index">
                  {{ index + 1 }} · {{ round.battle.name }}
                </option>
              </select>
            </label>
            <button v-if="battleLog" type="button" class="lab-btn" @click="clearLog">清除记录</button>
            <button
              v-if="recoveredLog && createAxis"
              type="button"
              class="lab-btn primary"
              :disabled="creatingAxis"
              data-testid="cn-lab-create-axis"
              @click="createAxisFromLog"
            >{{ creatingAxis ? '正在创建方案' : '从战报创建排轴' }}</button>
            <button
              v-if="canReplayAbyss"
              type="button"
              class="lab-btn"
              :disabled="replayRunning"
              data-testid="cn-lab-abyss-recalculate"
              @click="recalculateAbyss"
            >{{ replayRunning ? '正在复算' : '复算当前目标' }}</button>
          </div>

          <p v-if="logLoading" class="lab-status" role="status">正在解析战报文件...</p>
          <p v-if="logError" class="error" role="alert">{{ logError }}</p>

          <div
            v-if="!battleLog"
            class="lab-dropzone"
            :class="{ 'is-dragging': draggingLog }"
            data-testid="cn-lab-dropzone"
            @dragover.prevent="draggingLog = true"
            @dragleave.self="draggingLog = false"
            @drop.prevent="onDropLog"
          >
            <p class="lab-dropzone-title">导入国服战斗报告 JSON 或整理后的回执 JSONL</p>
            <p class="lab-dropzone-hint">文件仅在本机浏览器内存读取与解析，不上传外部网络。</p>
            <label class="lab-file">
              <span class="lab-btn primary">选择本地战报文件</span>
              <input
                type="file"
                accept=".json,.jsonl,application/json,application/x-ndjson"
                data-testid="cn-lab-log-file"
                @change="readLog"
              />
            </label>
          </div>

          <template v-else>
            <template v-if="recoveredLog">
              <div class="lab-meta-row">
                <p class="lab-meta-text" data-testid="cn-lab-log-source">国服战斗报告 · {{ recoveredLog.battle.name }}
                  <template v-if="recoveredLog.recoveredAbyss"> · 房间 {{ recoveredLog.battle.dungeonId }}</template>
                  <template v-else> · 副本 {{ recoveredLog.battle.dungeonId }} / 关卡 {{ recoveredLog.battle.stageId }}</template>
                  <template v-if="!recoveredLog.source.complete"> · 部分字段缺失</template>
                </p>
                <CnCritModeControl :model-value="1" locked locked-reason="沿用实录暴击态" compact />
              </div>
              <p class="lab-meta-text">{{ recoveredLog.source.dataBuild ? `战斗构建 ${recoveredLog.source.dataBuild}` : '战斗构建未确认' }}
                <template v-if="recoveredLog.source.referenceBuild"> · 配置参照 {{ recoveredLog.source.referenceBuild }}</template>
                · 到包观察 {{ formatSeconds(recoveredLog.battle.captureMs) }}
                <template v-if="recoveredLog.pauseWindows.length"> · 副本停表 {{ formatSeconds(recoveredLog.battle.pauseDurationMs) }}</template>
              </p>
              <dl class="log-metrics" data-testid="cn-lab-log-metrics">
                <template v-if="logTarget">
                  <div><dt>目标实扣</dt><dd>{{ formatStat(capturedMetrics.hpDamage) }}</dd></div>
                  <div><dt>首次观测破韧</dt><dd>{{ formatSeconds(capturedMetrics.firstBreakMs) }}</dd></div>
                  <div><dt>观测换条</dt><dd>{{ capturedMetrics.phaseChanges }} 次</dd></div>
                  <div><dt>击杀回执</dt><dd>{{ formatSeconds(capturedMetrics.firstLethalMs) }}</dd></div>
                </template>
                <template v-else>
                  <div><dt>服务器通关</dt><dd>{{ formatSeconds(recoveredLog.battle.clearMs) }}</dd></div>
                  <div><dt>敌方实扣</dt><dd>{{ formatStat(capturedMetrics.hpDamage) }}</dd></div>
                  <div><dt>通关平均 DPS</dt><dd>{{ formatStat(capturedMetrics.averageDps) }}</dd></div>
                  <div><dt>确认击败</dt><dd>{{ capturedMetrics.defeated }} / {{ recoveredLog.targets.length }}</dd></div>
                </template>
              </dl>
              <p class="lab-meta-text" data-testid="cn-lab-capture-counts">
                {{ capturedMetrics.confirmed }} 笔服务器伤害回执 ·
                {{ capturedMetrics.unconfirmed }} 笔仅客户端上报 · {{ capturedMetrics.toughnessSamples }} 条韧性同步
                <template v-if="!logTarget"> · {{ capturedMetrics.phaseChanges }} 次观测换条</template>
              </p>
              <p v-if="capturedMetrics.damageMatchesServer !== null" class="lab-meta-text" data-testid="cn-lab-capture-damage-check">
                服务器累计 {{ formatStat(recoveredLog.battle.serverDamage) }} ·
                {{ capturedMetrics.damageMatchesServer ? '与敌方逐击实扣一致' : '与敌方逐击实扣有差异' }}
              </p>

              <template v-if="replayResult">
                <dl class="lab-abyss-cards" data-testid="cn-lab-abyss-cards">
                  <div><dt>接触</dt><dd>{{ formatInt(replayResult.audit.contactCount) }}</dd></div>
                  <div><dt>可复算</dt><dd>{{ formatInt(replayResult.audit.rows.length) }}</dd></div>
                  <div><dt>一致</dt><dd class="is-ok">{{ formatInt(replayResult.audit.exactCount) }}</dd></div>
                </dl>
                <p class="lab-meta-text" data-testid="cn-lab-abyss-calculation">
                  {{ replayResult.target }} · {{ formatInt(replayResult.audit.contactCount) }} 笔接触
                  · {{ formatInt(replayResult.audit.rows.length) }} 笔可复算
                  · {{ formatInt(replayResult.audit.exactCount) }} 笔一致<template v-if="replayPendingCount > 0"> · {{ formatInt(replayPendingCount) }} 笔待定（不计入一致）</template>
                  · 同批实扣 {{ formatStat(replayResult.audit.observedDamageCompared) }} · 计算 {{ formatStat(replayResult.audit.calculatedDamageCompared) }}<template v-if="replayResult.audit.referenceLevels?.length"> · 部分角色等级采用参考值</template>
                </p>
              </template>
            </template>

            <template v-else>
              <p class="lab-meta-text" data-testid="cn-lab-log-source">文件声明国服官方服务器 · {{ battleLog.source.dataBuild }} · {{ battleLog.source.encounterId }}
                <template v-if="!battleLog.source.complete"> · 片段</template>
              </p>
              <p class="lab-meta-text">目标 {{ battleLog.target.enemyId }}<template v-if="battleLog.target.level"> Lv.{{ battleLog.target.level }}</template> · {{ formatSeconds(battleLog.observationMs) }}
                <template v-if="battleLog.target.hpBars"> · {{ battleLog.target.hpBars.length }} 条血</template>
              </p>
              <dl class="log-metrics" data-testid="cn-lab-log-metrics">
                <div><dt>记录 DPS</dt><dd>{{ formatStat(officialMetrics.dps) }}</dd></div>
                <div><dt>记录扣血</dt><dd>{{ formatStat(officialMetrics.hpDamage) }}</dd></div>
                <div><dt>首次破韧</dt><dd>{{ formatSeconds(officialMetrics.firstBreakMs) }}</dd></div>
                <div><dt>首次致死</dt><dd>{{ formatSeconds(officialMetrics.firstLethalMs) }}</dd></div>
              </dl>
              <p v-if="logHasMatchingReference" class="lab-meta-text" data-testid="cn-lab-log-vs-reference">
                {{ formatSeconds(baseMetric.durationMs) }} 窗 · 回执 {{ formatStat(officialWindow.dps) }} DPS · 基线 {{ formatStat(baseMetric.dps) }} DPS
              </p>
              <p v-else-if="baseReport && battleLog.source.dataBuild !== baseReport.identity.dataBuild" class="lab-meta-text">
                计算核心使用 {{ baseReport.identity.dataBuild }}，此记录按导入构建查看。
              </p>
            </template>

            <div class="lab-result-heading">
              <h3>结算事件</h3>
              <div class="lab-actions">
                <label v-if="recoveredLog">目标
                  <select v-model="logTarget" data-testid="cn-lab-log-target" @change="eventPage = 0">
                    <option value="">整场</option>
                    <option v-for="(target,index) in recoveredLog.targets" :key="target.unitId" :value="target.unitId">
                      {{ target.name }} #{{ index + 1 }}{{ target.maxHp ? ` · ${formatInt(target.maxHp)} HP` : '' }}
                    </option>
                  </select>
                </label>
                <label>类型
                  <select v-model="eventFilter" data-testid="cn-lab-log-filter" @change="eventPage = 0">
                    <option value="">全部</option>
                    <option v-for="(label,type) in recoveredLog ? cnRecoveredEventNames : eventTypes" :key="type" :value="type">{{ label }}</option>
                  </select>
                </label>
              </div>
            </div>

            <p v-if="!filteredEvents.length" class="lab-meta-text">这个筛选条件下没有回执。</p>
            <div v-else class="lab-events-section">
              <p v-show="eventTableOverflow" class="lab-scroll-hint" data-testid="cn-lab-scroll-hint">
                {{ eventTableScrolledEnd ? '已到最右列' : '左右滑动查看「逐击复算」与「详情」»' }}
              </p>
              <div class="lab-scroll-wrap">
                <div
                  ref="eventScrollContainer"
                  class="lab-scroll lab-events-scroll"
                  data-testid="cn-lab-events-scroll"
                  @scroll="updateEventScrollState"
                >
                  <table class="lab-events-table">
                    <thead>
                      <tr>
                        <th class="lab-sticky-col">{{ recoveredLog ? '轴上时间' : '时间' }}</th>
                        <th>事件</th>
                        <th v-if="recoveredLog">目标</th>
                        <th>回执值</th>
                        <th>{{ recoveredLog ? '原行 / 条目' : '顺序' }}</th>
                        <th v-if="replayResult">逐击复算</th>
                        <th v-if="recoveredLog">详情</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in visibleEvents" :key="row.sequence" :data-event-type="row.type">
                        <td class="lab-sticky-col">{{ formatSeconds(recoveredLog ? row.axisMs : row.timeMs) }}</td>
                        <td>{{ (recoveredLog ? cnRecoveredEventNames : eventTypes)[row.type] }}</td>
                        <td v-if="recoveredLog">{{ targetNames?.get(row.targetId) ?? recoveredLog.participants.get(row.targetId) ?? '—' }}</td>
                        <td class="lab-event-value">
                          <template v-for="(item, idx) in eventValueParts(row)" :key="idx">
                            <span v-if="idx > 0" class="lab-sep"> · </span>
                            <template v-if="item.kind === 'skill'">
                              <span v-if="item.label.named" class="skill-name">{{ item.label.name }}</span>
                              <span v-else class="skill-chip-dashed">{{ item.label.category }}</span>
                              <code v-if="item.label.idText" class="skill-id-mono">{{ item.label.idText }}</code>
                            </template>
                            <template v-else>{{ item.text }}</template>
                          </template>
                        </td>
                        <td>{{ recoveredLog ? [row.sourceLine, row.entryIndex].filter(value => value != null).join(' / ') : row.sequence }}</td>
                        <td v-if="replayResult">{{ replayDamageLabel(row) }}</td>
                        <td v-if="recoveredLog">
                          <button type="button" class="lab-btn" :aria-pressed="selectedEvent === row" @click="selectedEvent = selectedEvent === row ? null : row">查看</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div
                  v-show="eventTableOverflow && !eventTableScrolledEnd"
                  class="lab-scroll-fade"
                  data-testid="cn-lab-scroll-fade"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div class="lab-actions" v-if="filteredEvents.length > pageSize" aria-label="日志分页">
              <button type="button" class="lab-btn" :disabled="eventPage === 0" @click="eventPage--">上一页</button>
              <span class="lab-meta-text">{{ eventPage + 1 }} / {{ Math.ceil(filteredEvents.length / pageSize) }}</span>
              <button type="button" class="lab-btn" :disabled="(eventPage + 1) * pageSize >= filteredEvents.length" @click="eventPage++">下一页</button>
            </div>
            <CnRecoveredEventDetail
              v-if="selectedEvent && recoveredLog"
              :key="selectedEvent.sequence"
              :event="selectedEventForDetail"
              :participants="recoveredLog.participants"
            />
          </template>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { parseCnOfficialBattleLog, summarizeCnOfficialBattleLog } from '../../domain/cnOfficialBattleLog';
import { summarizeCnRecoveredBattleReport } from '../../domain/cnRecoveredBattleReport';
import { cnRecoveredEventNames, summarizeRecoveredEvent } from '../../domain/cnRecoveredBattleEvents';
import { parseCnWorkbenchBattleReport } from '../../domain/cnRecoveredAbyssRounds';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import { createCnPlanningWorkerClient } from './cnHeadlessWorkerClient';
import { formatInt, formatSeconds, formatSkillLabel, formatStat } from './cnDisplayFormat';
import CnCritModeControl from './CnCritModeControl.vue';
import CnPlanningLoadoutPanel from './CnPlanningLoadoutPanel.vue';
import CnRecoveredEventDetail from './CnRecoveredEventDetail.vue';

const props = defineProps({
  open: Boolean,
  prepareInput: { type: Function, required: true },
  heroes: { type: Array, required: true },
  pets: { type: Array, default: () => [] },
  loadoutCatalog: Object,
  loadoutError: String,
  createAxis: Function,
  attachedLog: Object,
  openLog: Boolean,
  planningCatalog: Object,
});
const emit = defineEmits(['close', 'load-catalog']);
const recordedAbyssCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID);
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
const replayPendingCount = computed(() => {
  const audit = replayResult.value?.audit;
  if (!audit) return 0;
  return audit.pending?.length ?? Math.max(0, (audit.contactCount ?? 0) - (audit.rows?.length ?? 0));
});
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
  await nextTick();
  updateEventScrollState();
}, { immediate: true });

onBeforeUnmount(() => {
  cancelComparison();
  cancelAbyssReplay();
  client?.dispose();
  if (typeof window !== 'undefined') window.removeEventListener('resize', updateEventScrollState);
});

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

const battleLog = shallowRef(null), logError = ref(''), logLoading = ref(false), draggingLog = ref(false);
const logTarget = ref(''), eventFilter = ref(''), eventPage = ref(0);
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

const eventScrollContainer = ref(null);
const eventTableOverflow = ref(false);
const eventTableScrolledEnd = ref(false);

function updateEventScrollState(scrollEvent) {
  const el = scrollEvent?.currentTarget ?? eventScrollContainer.value;
  if (!el) {
    eventTableOverflow.value = false;
    eventTableScrolledEnd.value = false;
    return;
  }
  const hasOverflow = el.scrollWidth - el.clientWidth > 2;
  eventTableOverflow.value = hasOverflow;
  eventTableScrolledEnd.value = hasOverflow ? (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) : false;
}

watch([visibleEvents, view, replayResult, recoveredLog], async () => {
  await nextTick();
  updateEventScrollState();
});

onMounted(() => {
  if (typeof window !== 'undefined') window.addEventListener('resize', updateEventScrollState);
});

const knownCatalogSkills = computed(() => {
  const map = new Map();
  for (const hero of props.planningCatalog?.characters ?? props.heroes ?? []) {
    for (const action of hero.actions ?? []) {
      const label = action.standardName ?? action.name;
      if (action.skillId != null && label) map.set(action.skillId, label);
    }
  }
  return map;
});

const recoveredPetUnits = computed(() => new Set(
  (recoveredLog.value?.roster ?? []).filter(unit => unit.kind === 'pet').map(unit => unit.unitId),
));

function buildSkillTagForEvent(row) {
  if (row?.skillLabel) return formatSkillLabel(row.skillLabel);
  if (row?.skillId == null) return null;
  const knownName = recoveredLog.value?.skillNames?.get(row.skillId) ?? knownCatalogSkills.value.get(row.skillId) ?? '';
  const category = recoveredPetUnits.value.has(row.attackerId) ? '奇波轨' : (knownName ? undefined : '未命名技能');
  return formatSkillLabel({ name: knownName || undefined, category, skillId: row.skillId });
}

const selectedEventForDetail = computed(() => {
  const row = selectedEvent.value;
  if (!row) return null;
  const skillLabel = buildSkillTagForEvent(row);
  return skillLabel ? { ...row, skillLabel } : row;
});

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

async function loadLogFile(file) {
  if (!file) return;
  const id = ++logId;
  logError.value = '';
  logLoading.value = true;
  try {
    const log = parseCnOfficialBattleLog(await file.text(), {
      jsonLines: file.name.toLowerCase().endsWith('.jsonl'),
      parseRecoveredReport: report => parseCnWorkbenchBattleReport(report, recordedAbyssCatalog),
    });
    if (id !== logId) return;
    setBattleLog(log);
  } catch (reason) {
    if (id === logId) logError.value = reason.message;
  } finally {
    if (id === logId) logLoading.value = false;
  }
}

async function readLog(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  await loadLogFile(file);
}

async function onDropLog(event) {
  draggingLog.value = false;
  const file = event.dataTransfer?.files?.[0];
  await loadLogFile(file);
}

function clearLog() {
  logId++;
  logLoading.value = false;
  setBattleLog(null);
  logError.value = '';
}

async function createAxisFromLog() {
  creatingAxis.value = true;
  logError.value = '';
  try {
    await props.createAxis(recoveredLog.value);
  } catch (reason) {
    logError.value = reason.message;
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
  const catalog = recordedAbyssCatalog, id = ++replayId;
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
  } catch (reason) {
    if (id === replayId) logError.value = reason.message;
  } finally {
    if (id === replayId) { replayRunning.value = false; replayJob = null; }
  }
}

function replayDamageLabel(row) {
  if (row.type !== 'damage') return '';
  const hit = replayDamageById.value.get(`recorded-hurt:${row.sourceLine}:${row.entryIndex}`);
  if (!hit) return '—';
  return hit.reason ?? `${formatStat(hit.calculatedDamage)}（${hit.difference > 0 ? '+' : ''}${formatStat(hit.difference)}）`;
}

const metricValue = (value, unit) => unit === 'ms' ? formatSeconds(value) : formatStat(value);
const phaseTimes = metric => metric?.phaseChanges?.length
  ? metric.phaseChanges.map(row => formatSeconds(row.timeMs)).join(' / ') : '—';
function metricDiff({ base, candidate, unit }) {
  if (!Number.isFinite(base) || !Number.isFinite(candidate)) return '—';
  const value = candidate - base;
  const formatted = unit === 'ms' ? formatSeconds(value) : formatStat(value);
  return value > 0 ? `+${formatted}` : formatted;
}

function eventValueParts(row) {
  const attacker = recoveredLog.value?.participants.get(row.attackerId);
  const skillTag = buildSkillTagForEvent(row);
  const textPart = text => ({ kind: 'text', text });
  switch (row.type) {
    case 'damage':
      return [
        textPart(formatStat(row.hpDamage)),
        row.barIndex != null ? textPart(`第 ${row.barIndex + 1} 条`) : null,
        (row.characterId ? heroName(row.characterId) : attacker) ? textPart(row.characterId ? heroName(row.characterId) : attacker) : null,
        skillTag ? { kind: 'skill', label: skillTag } : null,
        recoveredLog.value && row.hpAfter != null ? textPart(`剩余 ${formatStat(row.hpAfter)} HP`) : null,
        row.hpLocked ? textPart('锁血') : null,
      ].filter(Boolean);
    case 'unconfirmed-damage':
      return [
        textPart(`上报生命变化 ${formatStat(row.reportedHpChange)}`),
        attacker ? textPart(attacker) : null,
        skillTag ? { kind: 'skill', label: skillTag } : null,
      ].filter(Boolean);
    case 'toughness':
      return [
        textPart(recoveredLog.value
          ? [row.toughnessMax == null ? formatStat(row.after) : `${formatStat(row.after)} / ${formatStat(row.toughnessMax)}`,
            breakNames[row.state], row.breakCount != null ? `破韧累计 ${row.breakCount}` : null].filter(Boolean).join(' · ')
          : `${formatStat(row.before)} → ${formatStat(row.after)}`),
      ];
    case 'break-state':
      return [textPart(breakNames[row.state])];
    case 'hp-state':
      return [
        textPart([row.barIndex != null ? `第 ${row.barIndex + 1} 条` : null,
          row.maxHp != null ? `上限 ${formatStat(row.maxHp)} HP` : null,
          row.hpAfter != null ? `剩余 ${formatStat(row.hpAfter)} HP` : null,
          row.spAfter != null ? `能量原值 ${formatStat(row.spAfter)}` : null].filter(Boolean).join(' · ')),
      ];
    case 'hp-bar':
      return [
        textPart([`${row.fromIndex + 1} → ${row.toIndex + 1}`,
          row.maxHp != null ? `上限 ${formatStat(row.maxHp)} HP` : null,
          row.remainingHp != null ? `${formatStat(row.remainingHp)} HP` : null].filter(Boolean).join(' · ')),
      ];
    case 'defeat':
      return [textPart(attacker ? `0 HP · ${attacker}` : '战斗致死')];
    case 'buff': {
      const layer = row.payload?.buff?.layer != null ? `${row.payload.buff.layer} 层` : null;
      return [
        attacker ? textPart(attacker) : null,
        row.label ? textPart(row.label) : null,
        row.buffId ? textPart(`Buff ${row.buffId}`) : null,
        layer ? textPart(layer) : null,
        skillTag ? { kind: 'skill', label: skillTag } : null,
      ].filter(Boolean);
    }
    default:
      if (skillTag) {
        return [
          attacker ? textPart(attacker) : null,
          { kind: 'skill', label: skillTag },
        ].filter(Boolean);
      }
      return [textPart([attacker, summarizeRecoveredEvent(row)].filter(Boolean).join(' · '))];
  }
}
</script>

<style scoped>
.lab-overlay {
  position: fixed;
  inset: 0;
  z-index: 2050;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--overlay-backdrop);
}

.lab {
  box-sizing: border-box;
  width: min(940px, 100%);
  max-height: calc(100dvh - 32px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 18px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
}

.lab-header,
.lab-result-heading,
.lab-actions,
.lab-tabs,
.lab-setup,
.lab-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.lab-header,
.lab-result-heading,
.lab-meta-row {
  justify-content: space-between;
}

h2,
h3,
p {
  margin: 0;
}

h2 {
  font-family: var(--f-display);
  font-size: 20px;
  color: var(--ink);
}

h3 {
  font-family: var(--f-display);
  font-size: 16px;
  color: var(--ink);
}

.lab-subtitle,
.lab-meta-text,
fieldset > p {
  color: var(--muted);
  font-size: 13px;
}

.lab-meta-row,
.lab-meta-text {
  margin: 6px 0;
}

.lab-status {
  margin: 6px 0;
  padding: 6px 10px;
  border: 1px solid var(--focus);
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--ink);
  font-size: 13px;
}

.lab-tabs {
  border-bottom: 1px solid var(--line);
  padding: 6px 0 0;
  margin-bottom: 12px;
}

.lab-tab {
  min-height: 32px;
  padding: 4px 12px 6px;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: var(--r-flush);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity var(--motion-duration) var(--motion-ease);
}

.lab-tab:hover {
  color: var(--ink);
}

.lab-tab[aria-pressed='true'] {
  color: var(--ink);
  font-weight: 600;
  border-bottom-color: var(--mark);
}

.lab-btn,
select,
input[type='number'] {
  min-height: 32px;
  padding: 4px 10px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  font: inherit;
  font-size: 13px;
}

.lab-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: opacity var(--motion-duration) var(--motion-ease);
}

.lab-btn:hover:not(:disabled) {
  background: var(--wash);
  border-color: var(--ink);
}

.lab-btn.primary {
  background: var(--accent);
  color: var(--on-accent);
  border-color: var(--accent);
  font-weight: 600;
}

.lab-btn.primary:hover:not(:disabled) {
  opacity: 0.9;
}

.lab-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

button:focus-visible,
input:focus-visible,
select:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.lab .error {
  margin: 8px 0;
  padding: 8px 10px;
  color: var(--mark-deep);
  background: var(--mark-soft);
  border: 1px solid var(--mark);
  border-radius: var(--r-btn);
  font-size: 13px;
}

.lab-card,
.log-metrics {
  margin: 10px 0;
  padding: 10px 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
}

.lab-abyss-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 10px 0 6px;
}

.lab-abyss-cards > div {
  padding: 8px 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
}

.lab-abyss-cards dd.is-ok {
  color: var(--ok);
}

summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--ink);
}

fieldset {
  margin: 8px 0 0;
  padding: 4px;
  border: 0;
  min-width: 0;
}

label {
  font-size: 13px;
  color: var(--body);
}

.lab-check {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lab-dropzone {
  margin: 12px 0;
  padding: 24px 16px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-card);
  background: var(--panel);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.lab-dropzone.is-dragging {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.lab-dropzone-title {
  color: var(--ink);
  font-weight: 600;
  font-size: 14px;
}

.lab-dropzone-hint {
  color: var(--muted);
  font-size: 12px;
}

.lab-file,
.lab-file-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.lab-file input,
.lab-file-btn input {
  font-size: 12px;
  max-width: 100%;
  color: var(--body);
}

.lab-file-btn span {
  padding: 5px 10px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
}

.lab-result-heading {
  margin: 10px 0 6px;
}

.lab-scroll-hint {
  margin: 4px 0;
  font-size: 12px;
  color: var(--muted);
  text-align: right;
}

.lab-scroll-wrap {
  position: relative;
}

.lab-scroll {
  overflow: auto;
  max-height: 360px;
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
}

.lab-scroll-fade {
  position: absolute;
  top: 1px;
  right: 1px;
  bottom: 9px;
  width: 40px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent, var(--surface));
  border-radius: 0 var(--r-card) var(--r-card) 0;
}

table {
  width: 100%;
  font-size: 13px;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

.lab-events-table {
  min-width: 720px;
  white-space: nowrap;
}

th,
td {
  padding: 8px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
  color: var(--ink);
}

thead th {
  position: sticky;
  top: 0;
  z-index: 3;
  background: var(--panel);
  color: var(--ink);
  font-weight: 600;
}

.lab-sticky-col {
  position: sticky;
  left: 0;
  z-index: 2;
  background: var(--surface);
  border-right: 1px solid var(--line);
}

thead .lab-sticky-col {
  z-index: 4;
  background: var(--panel);
}

.lab-event-value {
  white-space: nowrap;
}

.lab-sep {
  color: var(--muted);
}

.skill-chip-dashed {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px dashed var(--line-field);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  line-height: 1.3;
}

.skill-id-mono {
  margin-left: 4px;
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
}

.log-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

dt {
  color: var(--muted);
  font-size: 12px;
}

dd {
  margin: 4px 0 0;
  font-weight: 650;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 560px) {
  .lab-overlay {
    padding: 6px;
  }
  .lab {
    padding: 12px;
    max-height: calc(100dvh - 12px);
  }
  .log-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
