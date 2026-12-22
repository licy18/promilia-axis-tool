<template>
  <section class="cn-selection-detail" data-testid="cn-selection-damage-detail">
    <div v-if="mode !== 'top' && mode !== 'hit'" class="detail-topbar">
      <button type="button" class="detail-back-btn" data-testid="cn-detail-clear-focus" @click="clearFocus">
        ← 返回全队概览
      </button>
    </div>

    <!-- Mode: Buff / Debuff / Stance -->
    <article v-if="mode === 'buff' && focusedBuff" class="detail-card" :class="{ 'is-stance-card': isFocusedStance, 'is-core-buff-card': isFocusedCoreBuff }" data-testid="cn-detail-buff">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">
            {{
              isFocusedStance
                ? '角色形态详情 · 联动 rDPS'
                : (isFocusedCoreBuff
                  ? '核心增益详情 · 联动 rDPS'
                  : (isFocusedDebuff ? '敌方减益（Debuff）详情 · 联动 rDPS' : '角色 / 奇波增益（Buff）详情 · 联动 rDPS'))
            }}
          </span>
          <h4>{{ focusedBuff.label }}</h4>
        </div>
        <div class="detail-badge-group">
          <span
            class="detail-badge"
            :class="isFocusedStance ? 'is-stance' : (isFocusedDebuff ? 'is-debuff' : 'is-focus')"
            data-testid="cn-detail-buff-kind-badge"
          >
            {{
              isFocusedStance
                ? '角色形态'
                : (isFocusedCoreBuff
                  ? '核心增益'
                  : (isFocusedDebuff ? `敌方减益 · ${buffSourceKindLabel(focusedBuff)}` : buffSourceKindLabel(focusedBuff)))
            }}
          </span>
          <span
            v-if="focusedBuffStackBadgeText"
            class="detail-badge"
            data-testid="cn-detail-buff-stack-badge"
          >{{ focusedBuffStackBadgeText }}</span>
          <span
            v-if="isFocusedCoreBuffInherited"
            class="detail-badge is-focus"
            data-testid="cn-detail-buff-inherited-badge"
          >切人继承</span>
        </div>
      </header>

      <dl class="detail-source-grid" data-testid="cn-detail-buff-source-grid">
        <div class="source-cell">
          <dt>来源类别</dt>
          <dd>{{ isFocusedStance ? '角色形态' : (isFocusedCoreBuff ? '核心机制增益' : buffSourceKindLabel(focusedBuff)) }}</dd>
        </div>
        <div class="source-cell">
          <dt>施加者</dt>
          <dd>{{ buffApplierLabel(focusedBuff) }}</dd>
        </div>
        <div class="source-cell is-wide">
          <dt>来源技能 / 载体</dt>
          <dd>
            <span>{{ focusedBuffCarrierLabel }}</span>
            <template v-if="!isFocusedStance && !isFocusedCoreBuff && !focusedBuffAbyssMeta">
              <span v-if="focusedBuff.sourceSkillId != null" class="source-id-chip">技能 #{{ focusedBuff.sourceSkillId }}</span>
              <span v-if="focusedBuff.elementId != null" class="source-id-chip">元素 #{{ focusedBuff.elementId }}</span>
              <span v-if="focusedBuff.effectId" class="source-id-chip">{{ focusedBuff.effectId }}</span>
            </template>
          </dd>
        </div>
        <div class="source-cell is-wide">
          <dt>触发动作</dt>
          <dd class="source-action-row">
            <template v-if="focusedBuffActionMeta">
              <span>{{ focusedBuffActionMeta.name }}（{{ formatSeconds(focusedBuffActionMeta.startMs) }}）</span>
              <button
                type="button"
                class="detail-jump-btn"
                data-testid="cn-detail-jump-action"
                @click="jumpToAction(focusedBuffActionId, focusedBuff.sourceSkillId)"
              >
                定位来源动作 ↗
              </button>
            </template>
            <span v-else class="detail-muted">开局装配 / 常驻被动 / 自动触发</span>
          </dd>
        </div>
        <div class="source-cell">
          <dt>接收目标</dt>
          <dd>{{ recipientLabel(focusedBuff) }}</dd>
        </div>
        <div class="source-cell">
          <dt>生效窗口</dt>
          <dd data-testid="cn-detail-buff-window">
            {{ formatSeconds(focusedBuffWindowMeta.startMs) }} – {{ formatSeconds(focusedBuffWindowMeta.endMs) }}
            · 持续 {{ formatSeconds(Math.max(0, (focusedBuffWindowMeta.endMs ?? 0) - (focusedBuffWindowMeta.startMs ?? 0))) }}
            <template v-if="!isFocusedStance || Number(focusedBuff.stacks) > 1"> · {{ focusedBuff.stacks }} 层</template>
            · {{ focusedBuffWindowMeta.endReasonText }}
            <span
              v-if="focusedBuffWindowMeta.truncatedRawEndMs != null"
              class="source-id-chip"
              data-testid="cn-detail-stance-raw-end"
            >
              原计划结束 {{ formatSeconds(focusedBuffWindowMeta.truncatedRawEndMs) }}
            </span>
          </dd>
        </div>
      </dl>

      <div class="detail-section">
        <span class="detail-section-title">具体效果与属性修正</span>
        <p v-if="focusedBuffDisplaySummary" class="detail-summary-box" data-testid="cn-detail-buff-summary">{{ focusedBuffDisplaySummary }}</p>
        <p v-if="isBuffFunctionalOnly" class="detail-functional-note" data-testid="cn-detail-buff-functional-note">
          {{ focusedBuffAbyssMeta?.isSupportShield ? '固定 Boss 无来袭攻击 · 20s 周期减伤窗口不计入输出乘区' : '功能／生存／控制状态（不直接计入伤害乘区）' }}
        </p>
        <p v-if="focusedBuffStackChangesText" class="detail-sub" data-testid="cn-detail-buff-stack-changes">
          层数变化：{{ focusedBuffStackChangesText }}
        </p>
        <p v-if="focusedBuff.refreshTimesMs?.length" class="detail-sub">
          刷新／叠层时刻：{{ focusedBuff.refreshTimesMs.map(ms => formatSeconds(ms)).join('、') }}
        </p>
      </div>

      <div class="detail-section">
        <span class="detail-section-title">关联 rDPS 贡献（{{ focusedBuffEffectiveProvider?.providerName || providerName(focusedBuff.providerKey) }}）</span>
        <p v-if="!linkedBuffAttribution.length" class="detail-muted">当前无外部 rDPS 分账明细或为自身常驻加成。</p>
        <ul v-else class="detail-list">
          <li v-for="(item, idx) in linkedBuffAttribution" :key="idx" class="detail-list-row">
            <span>{{ item.label }} → {{ item.toHeroName }}</span>
            <strong class="mono">+{{ formatInt(item.value) }}</strong>
          </li>
        </ul>
      </div>

      <details
        v-if="(isFocusedStance || isFocusedCoreBuff) && (focusedBuff.sourceSkillId != null || focusedBuff.elementId != null || focusedBuff.effectId)"
        class="detail-source-evidence"
        data-testid="cn-detail-buff-source-evidence"
      >
        <summary>源表证据</summary>
        <dl class="detail-evidence-grid">
          <div v-if="focusedBuff.sourceSkillId != null">
            <dt>技能编号</dt>
            <dd class="mono">{{ focusedBuff.sourceSkillId }}</dd>
          </div>
          <div v-if="focusedBuff.elementId != null || focusedBuff.relatedElementIds?.length">
            <dt>状态元素</dt>
            <dd class="mono">
              {{
                focusedBuff.relatedElementIds?.length > 1
                  ? focusedBuff.relatedElementIds.join(' / ')
                  : focusedBuff.elementId
              }}
            </dd>
          </div>
          <div v-if="focusedBuff.effectId">
            <dt>内部标识</dt>
            <dd class="mono">{{ focusedBuff.effectId }}</dd>
          </div>
        </dl>
      </details>
    </article>

    <!-- Mode: Elemental Mark -->
    <article v-else-if="mode === 'mark' && focusedMark" class="detail-card" data-testid="cn-detail-mark">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">元素印记轨迹与 rDPS 归属</span>
          <h4>{{ markDisplayName(focusedMark.segment?.element, focusedMark.segment?.elementId ?? focusedMark.track?.elementId) }}印记</h4>
        </div>
        <span class="detail-badge is-focus">rDPS 归属施加者</span>
      </header>
      <dl v-if="focusedMark.segment" class="detail-source-grid" data-testid="cn-detail-mark-source-grid">
        <div class="source-cell">
          <dt>来源类别</dt>
          <dd>公共元素印记</dd>
        </div>
        <div class="source-cell">
          <dt>施加者</dt>
          <dd>{{ resolveActorName(focusedMark.segment.applierActorId ?? focusedMark.segment.providerKey) }}</dd>
        </div>
        <div class="source-cell is-wide">
          <dt>来源元素 / 归属</dt>
          <dd>
            <span>{{ markDisplayName(focusedMark.segment.element, focusedMark.segment.elementId ?? focusedMark.track?.elementId) }}印记</span>
            <span v-if="(focusedMark.segment.elementId ?? focusedMark.track?.elementId) != null" class="source-id-chip">
              元素 #{{ focusedMark.segment.elementId ?? focusedMark.track?.elementId }}
            </span>
            <span class="source-id-chip">rDPS 归属施加者</span>
          </dd>
        </div>
        <div class="source-cell is-wide">
          <dt>触发动作</dt>
          <dd class="source-action-row">
            <template v-if="focusedMarkActionMeta">
              <span>{{ focusedMarkActionMeta.name }}（{{ formatSeconds(focusedMarkActionMeta.startMs) }}）</span>
              <button
                type="button"
                class="detail-jump-btn"
                data-testid="cn-detail-jump-action"
                @click="jumpToAction(focusedMarkActionId, focusedMarkActionMeta.skillId)"
              >
                定位来源动作 ↗
              </button>
            </template>
            <span v-else class="detail-muted">由共同印记容器 / 非直接动作事件写入</span>
          </dd>
        </div>
        <div class="source-cell is-wide">
          <dt>生效窗口与层数</dt>
          <dd>
            {{ formatSeconds(focusedMark.segment.startMs) }} – {{ formatSeconds(focusedMark.segment.endMs) }}
            · 持续 {{ formatSeconds(Math.max(0, (focusedMark.segment.endMs ?? 0) - (focusedMark.segment.startMs ?? 0))) }}
            · ×{{ focusedMark.segment.stacks }} / {{ focusedMark.track?.maxStacks ?? focusedMark.segment.maxStacks ?? focusedMark.segment.stacks }}
            · {{ markEndLabel(focusedMark.segment) }}
          </dd>
        </div>
      </dl>
      <div v-if="focusedMark.track?.events?.length" class="detail-section">
        <span class="detail-section-title">获取与消耗序列</span>
        <ul class="detail-list">
          <li v-for="(ev, idx) in focusedMark.track.events" :key="idx" class="detail-list-row">
            <span>{{ formatSeconds(ev.timeMs) }} · {{ resolveActorName(ev.actorId) }} · {{ ev.kind === 'consume' ? '消耗' : ev.kind === 'expiry' ? '期满' : '变化' }}</span>
            <span class="mono">{{ ev.stacksBefore }} → {{ ev.stacksAfter }}</span>
          </li>
        </ul>
      </div>
      <div class="detail-section">
        <span class="detail-section-title">施加者 rDPS 印记贡献</span>
        <p v-if="!linkedMarkAttribution.length" class="detail-muted">该段印记暂未分得外部 rDPS 贡献值。</p>
        <ul v-else class="detail-list">
          <li v-for="(item, idx) in linkedMarkAttribution" :key="idx" class="detail-list-row">
            <span>{{ item.label }} → 给 {{ item.toHeroName }} 贡献</span>
            <strong class="mono">+{{ formatInt(item.value) }}</strong>
          </li>
        </ul>
      </div>
    </article>

    <!-- Mode: Cooldown Bar -->
    <article v-else-if="mode === 'cd' && focusedCd" class="detail-card" data-testid="cn-detail-cd">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">技能冷却明细</span>
          <h4>{{ resolveActionName(focusedCd.actionId, focusedCd.skillId) }}</h4>
        </div>
        <span class="detail-badge">充能 {{ focusedCd.chargesBefore }} → {{ focusedCd.chargesAfter }}</span>
      </header>
      <dl class="detail-source-grid" data-testid="cn-detail-cd-source-grid">
        <div class="source-cell">
          <dt>所属角色 / 奇波</dt>
          <dd>{{ focusedCd.petId != null ? resolvePetName(null, focusedCd.petId) : resolveActorName(focusedCd.actorId) }}</dd>
        </div>
        <div class="source-cell">
          <dt>来源技能</dt>
          <dd>
            <span>{{ resolveActionName(focusedCd.actionId, focusedCd.skillId) }}</span>
            <span v-if="focusedCd.skillId != null" class="source-id-chip">技能 #{{ focusedCd.skillId }}</span>
          </dd>
        </div>
        <div class="source-cell is-wide">
          <dt>触发动作</dt>
          <dd class="source-action-row">
            <template v-if="focusedCd.actionId && focusedCdActionMeta">
              <span>{{ focusedCdActionMeta.name }}（{{ formatSeconds(focusedCdActionMeta.startMs) }}）</span>
              <button
                type="button"
                class="detail-jump-btn"
                data-testid="cn-detail-jump-action"
                @click="jumpToAction(focusedCd.actionId, focusedCd.skillId)"
              >
                定位来源动作 ↗
              </button>
            </template>
            <span v-else class="detail-muted">独立冷却追踪窗口</span>
          </dd>
        </div>
        <div class="source-cell is-wide">
          <dt>冷却与就绪窗口</dt>
          <dd>
            触发 {{ formatSeconds(focusedCd.startMs) }} · 原就绪 {{ formatSeconds(focusedCd.baseEndMs) }} · 实际就绪 {{ formatSeconds(focusedCd.readyMs) }}
          </dd>
        </div>
      </dl>
      <div v-if="focusedCd.conflict?.detected" class="detail-alert" data-testid="cn-detail-cd-conflict">
        <strong>CD 未就绪 −{{ formatSeconds(focusedCd.conflict.remainingMs) }}</strong>
        <p>该次排入位于冷却恢复前，建议延后至 {{ formatSeconds(focusedCd.readyMs) }} 之后再施放。</p>
      </div>
      <div v-if="focusedCd.modifications?.length" class="detail-section">
        <span class="detail-section-title">减冷却触发节点</span>
        <ul class="detail-list">
          <li v-for="(mod, idx) in focusedCd.modifications" :key="idx" class="detail-list-row">
            <span>{{ formatSeconds(mod.timeMs) }} · {{ mod.reason }}</span>
            <span class="mono">{{ formatMs(mod.deltaMs) }}</span>
          </li>
        </ul>
      </div>
    </article>

    <!-- Mode: Single Hit Upgrading from edit-fast to formal full -->
    <article
      v-else-if="mode === 'hit-upgrading'"
      class="detail-card detail-hit-upgrading"
      role="status"
      data-testid="cn-detail-hit-upgrading"
    >
      <header class="detail-header">
        <div class="detail-header-main">
          <span class="detail-eyebrow">按需补算完整伤害账本</span>
          <h4>{{ focusItem?.data?.skillName || '单笔命中详情' }}</h4>
        </div>
        <button
          type="button"
          class="detail-back-btn"
          data-testid="cn-detail-hit-upgrading-back"
          @click="emit('clear-focus')"
        >
          ← 返回全队概览
        </button>
      </header>
      <p class="detail-muted">
        当前时间轴处于极速校准结果，正在按需执行完整核验以展开该笔命中的伤害乘区与来源图…
      </p>
    </article>

    <!-- Mode: Single Hit Drill-down Ledger -->
    <article v-else-if="mode === 'hit'" class="detail-hit-ledger-wrap" data-testid="cn-detail-hit">
      <CnHitDamageLedger
        :report="report"
        :report-revision="effectiveReportRevision"
        :selection="focusedHitSelection"
        :siblings="focusedHitSiblings"
        :theme="theme"
        :stale="stale"
        :updating="updating"
        :actors="actors"
        :actions="actions"
        origin="panel"
        :show-back-button="true"
        :back-label="focusedHitBackLabel"
        @select-hit="handleLedgerSelectHit"
        @back="handleLedgerBack"
        @open-graph="emit('open-graph', $event)"
        @locate-source="emit('locate-source', $event)"
      />
    </article>

    <!-- Mode: Action -->
    <article v-else-if="mode === 'action' && actionSummary" class="detail-card" data-testid="cn-detail-action">
      <header class="detail-header">
        <div class="detail-header-main">
          <span class="detail-eyebrow" data-testid="cn-detail-action-source">
            {{ actionSummary.display ? actionSummary.casterName : `${actionSummary.casterName} · 技能 ${actionSummary.skillId ?? '—'}` }}
          </span>
          <div class="detail-title-row">
            <span
              v-if="actionSummary.display?.badge"
              class="detail-form-badge"
              :class="actionSummary.display.variantKey === 'special-heavy' ? 'is-outlined' : 'is-solid'"
              data-testid="cn-detail-action-form-badge"
            >{{ actionSummary.display.badge }}</span>
            <h4 data-testid="cn-detail-action-title">{{ actionSummary.name }}</h4>
          </div>
          <small
            v-if="actionSummary.flavorName && actionSummary.flavorName !== actionSummary.name"
            class="detail-flavor"
            data-testid="cn-detail-action-flavor"
          >
            {{ actionSummary.flavorName }}
          </small>
        </div>
        <div class="detail-badge-group is-right">
          <span class="detail-badge" :class="actionOriginBadgeClass(actionSummary.originKind)" data-testid="cn-detail-action-origin">
            {{ actionSummary.originLabel }}
          </span>
          <span class="detail-time-mono" data-testid="cn-detail-action-time">
            <template v-if="selectedActionDiagnosticView">
              起点 {{ formatSeconds(actionSummary.startMs) }} · {{ selectedActionDiagnosticView.severity === 'uncertain' ? '待确认' : '未生效' }}
            </template>
            <template v-else>
              {{ formatSeconds(actionSummary.startMs) }} – {{ actionSummary.endMs != null ? formatSeconds(actionSummary.endMs) : '—' }}
              <template v-if="actionSummary.durationMs != null"> · {{ formatSeconds(actionSummary.durationMs) }}</template>
            </template>
          </span>
        </div>
      </header>

      <section
        v-if="selectedActionDiagnosticView"
        class="detail-diagnostic-card"
        :class="selectedActionDiagnosticView.severity === 'uncertain' ? 'is-uncertain' : 'is-rejected'"
        :data-diagnostic-severity="selectedActionDiagnosticView.severity"
        :data-diagnostic-code="selectedActionDiagnosticView.code"
        data-testid="cn-detail-action-diagnostic-card"
        role="alert"
      >
        <div class="detail-diagnostic-head">
          <span class="detail-diagnostic-pill">{{ selectedActionDiagnosticView.severityLabel }}</span>
          <strong class="detail-diagnostic-title" data-testid="cn-detail-action-diagnostic-title">
            {{ selectedActionDiagnosticView.title }}
          </strong>
        </div>
        <p
          v-if="selectedActionDiagnosticView.detail"
          class="detail-diagnostic-line"
          data-testid="cn-detail-action-diagnostic-detail"
        >
          {{ selectedActionDiagnosticView.detail }}
        </p>
        <p class="detail-diagnostic-footnote" data-testid="cn-detail-action-diagnostic-footnote">
          {{ autoCalc
            ? '该动作未计入部分结算伤害；调整时点或前置条件后将自动重新核验。'
            : '该动作未计入部分结算伤害；调整时点或前置条件后，点击「立即计算」重新核验。' }}
        </p>
        <div
          v-if="selectedActionDiagnosticView.relatedActions.length"
          class="detail-diagnostic-related"
          data-testid="cn-detail-action-diagnostic-related"
        >
          <span class="detail-diagnostic-related-label">关联动作：</span>
          <button
            v-for="rel in selectedActionDiagnosticView.relatedActions"
            :key="rel.id"
            type="button"
            class="detail-diagnostic-locate-btn"
            data-testid="cn-detail-diagnostic-locate-btn"
            @click="emit('select-action', rel.id)"
          >
            {{ rel.name }}（{{ formatSeconds(rel.startMs) }}）→
          </button>
        </div>
      </section>

      <section
        v-if="actionChargeConfig"
        class="detail-charge-card"
        data-testid="cn-detail-charge-section"
      >
        <div class="detail-charge-head">
          <span class="detail-section-title">蓄力时长</span>
          <span class="detail-charge-active-label mono" data-testid="cn-detail-charge-active-label">
            {{ actionChargeConfig.chargeDurationMs == null ? '自动' : `${actionChargeConfig.chargeDurationMs}ms` }}
          </span>
        </div>
        <div class="detail-charge-controls">
          <div
            v-if="actionChargeConfig.presets.length"
            class="detail-charge-presets"
            role="group"
            aria-label="蓄力档位快捷切换"
            data-testid="cn-detail-charge-presets"
          >
            <button
              v-for="preset in actionChargeConfig.presets"
              :key="preset.key"
              type="button"
              class="detail-charge-chip"
              :class="{ 'is-active': (preset.chargeDurationMs ?? null) === actionChargeConfig.chargeDurationMs }"
              :aria-pressed="(preset.chargeDurationMs ?? null) === actionChargeConfig.chargeDurationMs ? 'true' : 'false'"
              :disabled="chargeEditDisabled"
              :data-preset-key="preset.key"
              :data-charge-ms="preset.chargeDurationMs ?? 'auto'"
              :data-cn-tooltip="`${preset.label} · ${preset.description}`"
              data-testid="cn-detail-charge-tier-chip"
              @click="selectDetailChargePreset(preset)"
            >
              {{ preset.label }}
            </button>
          </div>
          <label class="detail-charge-input-wrap">
            <span>自定义 (ms)</span>
            <input
              type="number"
              min="0"
              step="20"
              placeholder="自动"
              data-testid="cn-detail-charge-ms"
              data-cn-tooltip="留空按来源自动释放或持续"
              :disabled="chargeEditDisabled"
              :value="detailChargeText"
              @input="detailChargeText = $event.target.value"
              @change="commitDetailChargeInput($event.target.value)"
            />
          </label>
        </div>
      </section>

      <section
        v-if="!selectedActionDiagnosticView && actionCompletionNotice"
        class="detail-completion-card"
        :class="actionCompletionCardClass"
        :data-completion-kind="actionCompletionNotice.kind"
        data-testid="cn-detail-action-completion-card"
        :role="actionCompletionNotice.kind === 'interrupted' || actionCompletionNotice.kind === 'blocked' ? 'alert' : 'status'"
      >
        <strong class="detail-completion-title" data-testid="cn-detail-action-completion-title">
          {{ actionCompletionNotice.title }}
        </strong>
        <p
          v-if="actionCompletionNotice.summaryLine"
          class="detail-completion-line"
          data-testid="cn-detail-action-completion-summary"
        >
          {{ actionCompletionNotice.summaryLine }}
        </p>
        <p
          v-if="actionCompletionNotice.guidanceLine"
          class="detail-completion-line is-guidance"
          data-testid="cn-detail-action-completion-guidance"
        >
          {{ actionCompletionNotice.guidanceLine }}
        </p>
      </section>

      <section
        v-if="!selectedActionDiagnosticView && selectedActionTacticalNotice"
        class="detail-tactical-note"
        :class="`is-${selectedActionTacticalNotice.kind}`"
        :data-tactical-kind="selectedActionTacticalNotice.kind"
        data-testid="cn-detail-action-tactical-note"
        role="note"
      >
        <strong class="detail-tactical-title" data-testid="cn-detail-action-tactical-title">
          {{ selectedActionTacticalNotice.title }}
        </strong>
        <p class="detail-tactical-line" data-testid="cn-detail-action-tactical-body">
          {{ selectedActionTacticalNotice.text }}
        </p>
      </section>

      <p
        v-if="!selectedActionDiagnosticView && partial && !report"
        class="detail-functional-note"
        data-testid="cn-detail-partial-accepted-note"
        role="status"
      >
        该动作已在部分结算中生效；修正轴内待处理冲突后可查看完整逐击伤害明细与来源图。
      </p>

      <p
        v-if="!selectedActionDiagnosticView && !(partial && !report) && actionPostKillNotice"
        class="detail-post-kill-note"
        data-testid="cn-detail-action-post-kill-note"
        role="status"
      >
        {{ actionPostKillNotice.message }}
      </p>

      <dl
        v-if="!selectedActionDiagnosticView && !(partial && !report)"
        class="detail-tri-metrics"
        data-testid="cn-detail-action-kpi-strip"
      >
        <div class="tri-cell is-primary">
          <dt>动作总伤</dt>
          <dd data-testid="cn-detail-action-total">{{ formatInt(actionSummary.totalDamage) }}</dd>
        </div>
        <div class="tri-cell">
          <dt>全队占比</dt>
          <dd data-testid="cn-detail-action-share">{{ formatPercent(actionSummary.teamSharePct) }}</dd>
        </div>
        <div class="tri-cell">
          <dt>{{ actionSummary.hasDistinctCounts ? '动作 / 结算' : '命中段数' }}</dt>
          <dd data-testid="cn-detail-action-hits">
            <template v-if="actionSummary.hasDistinctCounts">
              {{ formatInt(actionSummary.actionHitCount) }} 段 / {{ formatInt(actionSummary.settledHitCount) }} 笔
            </template>
            <template v-else>
              {{ actionSummary.hitCount != null ? `${formatInt(actionSummary.hitCount)} 段` : '—' }}
            </template>
          </dd>
        </div>
      </dl>

      <p
        v-if="!selectedActionDiagnosticView && !(partial && !report) && actionSummary.isZeroDamageAction && !actionSummary.perfectParryMeta && !actionPostKillNotice?.allPostKill && actionCompletionNotice?.kind !== 'interrupted'"
        class="detail-functional-note"
        data-testid="cn-detail-action-zero-dmg-note"
      >
        本动作为功能／增益／切人动作，未产生直接敌方扣血
      </p>

      <p
        v-if="!selectedActionDiagnosticView && !(partial && !report) && !actionSummary.hits.length && actionCompletionNotice?.kind === 'interrupted'"
        class="detail-muted"
        data-testid="cn-detail-action-no-hits"
      >
        没有已结算的命中
      </p>

      <div
        v-if="!selectedActionDiagnosticView && !(partial && !report) && actionSummary.hits.length"
        class="detail-section"
        data-testid="cn-detail-action-hits-section"
      >
        <div class="detail-section-head">
          <span class="detail-section-title">逐段命中（点击查看单笔账本）</span>
          <span class="detail-section-count mono">
            {{ actionSummary.hasDistinctCounts
              ? `动作 ${actionSummary.actionHitCount} 段 · 结算 ${actionSummary.hits.length} 笔`
              : `${actionSummary.hits.length} 笔结算` }}
          </span>
        </div>
        <ul class="detail-hit-rows" role="list">
          <li
            v-for="(hit, idx) in actionSummary.hits"
            :key="`${hit.snapshotIndex ?? idx}:${hit.hitKey}`"
            class="detail-hit-row"
            :class="{ 'is-active': highlightedActionHitKey === hit.hitKey }"
          >
            <button
              type="button"
              class="hit-row-main-btn"
              data-testid="cn-detail-hit-pill"
              :data-hit-key="hit.hitKey"
              :data-snapshot-index="hit.snapshotIndex ?? ''"
              :aria-label="hitRowAriaLabel(hit, idx)"
              @click="selectHit(hit)"
              @keydown.down.prevent="moveActionHitFocus(idx + 1, $event)"
              @keydown.up.prevent="moveActionHitFocus(idx - 1, $event)"
            >
              <span class="hit-col-ord mono">#{{ idx + 1 }}</span>
              <span class="hit-col-time mono">{{ formatTimePrecise(hit.timeMs) }}</span>
              <span class="hit-col-type">
                <span class="hit-micro-badges">
                  <span
                    class="hit-micro-badge is-mode"
                    :style="hitModeBadgeStyle(hit)"
                    :data-damage-mode="hitModeBadge(hit).key"
                    data-testid="cn-detail-hit-mode-badge"
                  >{{ hitModeBadge(hit).label }}</span>
                  <span
                    class="hit-micro-badge is-element"
                    :style="hitElementBadgeStyle(hit)"
                    :data-element-key="hitElementBadge(hit).key"
                    data-testid="cn-detail-hit-element-badge"
                  >{{ hitElementBadge(hit).label }}</span>
                </span>
                <span v-if="hitDecisionLabel(hit)" class="hit-decision-chip">
                  <span v-if="hit.critical" class="crit-dot" data-cn-tooltip="普通暴击" data-testid="cn-detail-hit-crit-dot" />
                  <span>{{ hitDecisionLabel(hit) }}</span>
                </span>
              </span>
              <strong class="hit-col-dmg mono">{{ formatInt(hit.damage) }}</strong>
            </button>
            <button
              type="button"
              class="hit-row-graph-btn"
              data-testid="cn-detail-hit-graph-btn"
              :aria-label="`查看第 ${idx + 1} 段来源图`"
              :data-cn-tooltip="`查看第 ${idx + 1} 段来源图`"
              @click.stop="openHitGraphDirectly(hit, $event)"
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <circle cx="3.2" cy="8" r="2" fill="currentColor" />
                <circle cx="12.5" cy="3.8" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4" />
                <circle cx="12.5" cy="12.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4" />
                <path d="M5.2 7.1L10.7 4.6M5.2 8.9L10.7 11.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
              </svg>
            </button>
          </li>
        </ul>
      </div>

      <div
        v-if="!selectedActionDiagnosticView && !(partial && !report)"
        class="detail-section"
        data-testid="cn-detail-attribution-split"
      >
        <span class="detail-section-title">外部增益贡献拆分</span>
        <p v-if="!attributionSplit.available" class="detail-muted">当前战报未包含外部增益贡献拆分，不重算自身与外部增伤。</p>
        <div v-else class="detail-list">
          <div class="detail-list-row">
            <span>自身裸伤 + 自拐</span>
            <strong class="mono">{{ formatInt(attributionSplit.selfDamage) }}</strong>
          </div>
          <div v-for="(ext, idx) in attributionSplit.external" :key="idx" class="detail-list-row">
            <span>{{ providerName(ext.providerKey) }} · {{ ext.label }}</span>
            <strong class="mono is-gain">+{{ formatInt(ext.value) }}</strong>
          </div>
          <p v-if="!attributionSplit.external.length" class="detail-muted">无外部提供者增伤贡献。</p>
        </div>
      </div>

      <div
        v-if="actionLinkedEffects.hasAny"
        class="detail-section"
        data-testid="cn-detail-action-effects"
      >
        <span class="detail-section-title">本动作关联效果与资源变化</span>
        <div v-if="actionLinkedEffects.resourceRows.length" class="detail-resource-chips">
          <span
            v-for="(res, idx) in actionLinkedEffects.resourceRows"
            :key="idx"
            class="resource-chip"
            data-testid="cn-detail-action-resource-chip"
          >
            {{ res.label }} <strong class="mono">{{ res.valueText }}</strong>
          </span>
        </div>
        <div v-if="actionLinkedEffects.primaryPills.length || actionLinkedEffects.internalPills.length" class="detail-effect-pills">
          <button
            v-for="pill in actionLinkedEffects.primaryPills"
            :key="pill.key"
            type="button"
            class="effect-link-pill"
            :class="pill.badgeClass"
            data-testid="cn-detail-action-effect-pill"
            @click="focusLinkedOverlay(pill)"
          >
            <span class="pill-kind">{{ pill.subKind }}</span>
            <span class="pill-name">{{ pill.label }}</span>
            <span v-if="pill.count > 1" class="pill-count">×{{ pill.count }}</span>
            <span class="pill-arrow" aria-hidden="true">→</span>
          </button>
          <button
            v-if="actionLinkedEffects.internalPills.length"
            type="button"
            class="internal-effects-toggle"
            data-testid="cn-detail-action-internal-toggle"
            :aria-expanded="showInternalActionEffects"
            @click="showInternalActionEffects = !showInternalActionEffects"
          >
            {{ showInternalActionEffects ? '收起控制/免疫/打断态' : `+${actionLinkedEffects.internalTotalCount} 项控制/免疫/打断态` }}
          </button>
          <template v-if="showInternalActionEffects">
            <button
              v-for="pill in actionLinkedEffects.internalPills"
              :key="pill.key"
              type="button"
              class="effect-link-pill is-internal"
              :class="pill.badgeClass"
              data-testid="cn-detail-action-effect-pill"
              @click="focusLinkedOverlay(pill)"
            >
              <span class="pill-kind">{{ pill.subKind }}</span>
              <span class="pill-name">{{ pill.label }}</span>
              <span v-if="pill.count > 1" class="pill-count">×{{ pill.count }}</span>
              <span class="pill-arrow" aria-hidden="true">→</span>
            </button>
          </template>
        </div>
      </div>

      <details
        v-if="actionSummary.rawName || actionSummary.evidence"
        class="detail-source-evidence"
        data-testid="cn-detail-source-evidence"
      >
        <summary>源表证据</summary>
        <dl class="detail-evidence-grid">
          <div v-if="actionSummary.skillId != null">
            <dt>技能 ID</dt>
            <dd class="mono">{{ actionSummary.skillId }}</dd>
          </div>
          <div v-if="actionSummary.rawName">
            <dt>原表名</dt>
            <dd>{{ actionSummary.rawName }}</dd>
          </div>
          <div v-if="actionSummary.evidence?.controlId != null">
            <dt>控制技能</dt>
            <dd class="mono">{{ actionSummary.evidence.controlId }}</dd>
          </div>
          <div v-if="actionSummary.evidence?.formIndex != null">
            <dt>形态槽位</dt>
            <dd class="mono">{{ actionSummary.evidence.formIndex }}</dd>
          </div>
        </dl>
      </details>
    </article>

    <!-- Partial Overview Mode (no focused item while in edit-partial-v1) -->
    <div v-else-if="partial && editOverlay" class="detail-top is-partial" data-testid="cn-detail-partial-overview">
      <div class="detail-top-header">
        <h4>部分结算 · 待修正动作</h4>
        <span class="detail-muted">仅含已生效动作</span>
      </div>
      <p class="detail-partial-intro">
        已接纳 {{ editOverlay.acceptedIds?.length ?? 0 }} 项动作（时间轴 Buff、印记、CD、停表与曲线保持实时显示）；以下 {{ partialDiagnosticsList.length }} 项动作未生效，点击即可定位：
      </p>
      <ul v-if="partialDiagnosticsList.length" class="detail-partial-diag-list" data-testid="cn-detail-partial-diagnostics-list">
        <li v-for="item in partialDiagnosticsList" :key="item.rootActionId">
          <button
            type="button"
            class="detail-partial-diag-btn"
            :class="item.severity === 'uncertain' ? 'is-uncertain' : 'is-rejected'"
            :data-diagnostic-code="item.code"
            data-testid="cn-detail-partial-diag-row"
            @click="emit('select-action', item.rootActionId)"
          >
            <div class="detail-partial-diag-row-head">
              <span class="detail-diagnostic-pill">{{ item.severityLabel }}</span>
              <strong>{{ item.actionName }}</strong>
              <span v-if="item.timeMs != null" class="mono detail-muted">{{ formatSeconds(item.timeMs) }}</span>
            </div>
            <span class="detail-partial-diag-summary">{{ item.summary }}</span>
          </button>
        </li>
      </ul>
    </div>

    <!-- Default Mode: Composition + Top 6 Skills + Key Status Summary -->
    <div v-else class="detail-top" data-testid="cn-detail-top-skills">
      <slot name="composition" />
      <div class="detail-top-header">
        <h4>本轴 Top 技能伤害</h4>
        <span class="detail-muted">点击选中动作</span>
      </div>

      <p v-if="!hasAttributionByAction" class="detail-muted" data-testid="cn-top-skills-missing">
        当前战报未包含核心动作归因，不从原始扣血列表拟合排行。
      </p>
      <p v-else-if="!topSkills.length" class="detail-muted">当前窗口暂无动作归因伤害。</p>
      <ul v-else class="top-skill-list">
        <li v-for="(row, idx) in topSkills" :key="row.key">
          <button
            type="button"
            class="top-skill-btn"
            data-testid="cn-top-skill-row"
            @click="onSelectTopSkill(row)"
          >
            <div class="top-skill-head">
              <span class="top-skill-rank">{{ idx + 1 }}.</span>
              <span class="top-skill-name">{{ row.name }}</span>
              <span class="top-skill-actor">{{ row.actorName }}</span>
              <strong class="top-skill-dmg mono">{{ formatInt(row.damage) }}</strong>
              <small class="top-skill-pct mono">{{ formatPercent(row.sharePct) }}</small>
            </div>
            <div class="top-skill-bar-track">
              <div class="top-skill-bar-fill" :style="{ width: `${row.barPct}%` }" />
            </div>
          </button>
        </li>
      </ul>

      <section class="detail-status-summary" data-testid="cn-detail-status-summary">
        <span class="detail-section-title">关键状态摘要</span>
        <div class="status-grid">
          <div class="status-item">
            <span class="status-label">破韧窗口</span>
            <strong class="mono">{{ statusSummary.breakText }}</strong>
          </div>
          <div class="status-item">
            <span class="status-label">满能 100 SP</span>
            <strong class="mono">{{ statusSummary.fullSpText }}</strong>
          </div>
          <div v-if="statusSummary.unhandledCount > 0" class="status-item is-warn">
            <span class="status-label">待接项提示</span>
            <strong class="mono">{{ statusSummary.unhandledCount }} 项未处理</strong>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import { CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import { listCnChargeTierPresets } from '../../domain/cnChargeTierPresets';
import { getCnPlanningActionPresentation, resolveCnStaticHandoffGuide } from '../../domain/cnPlanningTimeline';
import { lookupCnStaticHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import { getCnHitIndex, listActionHits, projectHitDetail } from '../../simulation/projection/cnHitProvenanceProjection';
import { formatInt, formatMs, formatPercent, formatSeconds } from './cnDisplayFormat';
import { formatCnActionDiagnosticText } from './cnWorkbenchStateHelpers';
import {
  formatCnCoreBuffStackSummary,
  formatCnHandoffPreservedEffectsSummary,
  getCnCoreBuffMeta,
  hasCnVerifiedEffectSafe,
  isCnDeveloperPlaceholderName,
  resolveCnAbyssEnvironmentMeta,
  resolveCnBuffEffectiveProvider,
  resolveCnBuffEndReason,
  resolveCnDodgeAttackPresentation,
  resolveCnPerfectParryPresentation,
  resolveCnPublicBetaDerivedActionLabel,
} from './cnCoreBuffPresentation';
import CnHitDamageLedger from './CnHitDamageLedger.vue';

const props = defineProps({
  report: { type: Object, default: null },
  reportRevision: { type: [String, Number], default: '' },
  editOverlay: { type: Object, default: null },
  partial: { type: Boolean, default: false },
  hitUpgrading: { type: Boolean, default: false },
  autoCalc: { type: Boolean, default: false },
  actionDiagnosticsById: { type: [Object, Map], default: null },
  theme: { type: String, default: 'light' },
  stale: { type: Boolean, default: false },
  updating: { type: Boolean, default: false },
  focusItem: { type: Object, default: null },
  selectedActionId: { type: String, default: null },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  firstLethal: { type: Object, default: null },
  clockBasis: { type: String, default: 'elapsed' },
  readonly: { type: Boolean, default: false },
  chargeEditDisabled: { type: Boolean, default: false },
  baseline: { type: Object, default: null },
  baselinesByCharacter: { type: Object, default: () => ({}) },
});

const emit = defineEmits([
  'select-action',
  'seek-ms',
  'update:focusItem',
  'clear-focus',
  'open-graph',
  'locate-source',
  'update-action-charge',
]);

const fallbackRevisions = new WeakMap();
let fallbackRevSeq = 0;
const effectiveReportRevision = computed(() => {
  if (props.reportRevision !== '' && props.reportRevision != null) return props.reportRevision;
  if (!props.report) return 'detail-rev-none';
  let rev = fallbackRevisions.get(props.report);
  if (!rev) {
    rev = `detail-rev-${++fallbackRevSeq}`;
    fallbackRevisions.set(props.report, rev);
  }
  return rev;
});

const cnHitIndex = computed(() => (
  props.report ? getCnHitIndex(props.report, effectiveReportRevision.value) : null
));

const lastActionHitByActionId = ref(new Map());
watch(effectiveReportRevision, () => {
  lastActionHitByActionId.value = new Map();
});

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function parsePetIdFromInstance(petInstId) {
  const m = /^pet:[^:]+:(\d+)$/.exec(String(petInstId ?? '').trim());
  return m ? Number(m[1]) : null;
}

function parsePetIdFromKiboKey(key) {
  const m = /^kibo:(\d+)$/.exec(String(key ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolvePetName(petInstId, petId) {
  const resolvedId = petId ?? parsePetIdFromInstance(petInstId);
  const pet = props.report?.nativePets?.instances?.find(
    p => (petInstId && p.instanceId === petInstId) || (resolvedId != null && p.petId === resolvedId),
  );
  if (pet?.name) return pet.name;
  if (resolvedId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catPet = getCnPlanningPets(catalog?.sourceSnapshotId).find(p => p.id === resolvedId);
      if (catPet?.name) return catPet.name;
    }
    return `奇波 #${resolvedId}`;
  }
  return '奇波';
}

function resolveHeroName(rawActorId) {
  const heroId = normalizeHeroNumericId(rawActorId);
  const rawKey = String(rawActorId ?? '').trim();
  for (const a of props.actors ?? []) {
    const candidateRaw = a.actorId ?? a.characterId ?? a.id;
    const candidateId = normalizeHeroNumericId(candidateRaw);
    if ((heroId != null && candidateId === heroId) || (rawKey && String(candidateRaw ?? '').trim() === rawKey)) {
      return a.displayName ?? a.name ?? (heroId != null ? String(heroId) : rawKey);
    }
  }
  const roster = props.report?.playerSwitchState?.roster ?? [];
  const r = roster.find(row => {
    const rowRaw = row.actorId ?? row.characterId;
    return (heroId != null && normalizeHeroNumericId(rowRaw) === heroId) || (rawKey && String(rowRaw ?? '').trim() === rawKey);
  });
  if (r?.displayName ?? r?.name) return r.displayName ?? r.name;
  const p = (props.report?.passiveStartup ?? []).find(
    row => heroId != null && normalizeHeroNumericId(row.actorId ?? row.characterId) === heroId,
  );
  if (p?.characterName) return p.characterName;
  if (heroId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catalogHero = (catalog?.characters ?? []).find(c => normalizeHeroNumericId(c.characterId) === heroId);
      if (catalogHero?.name) return catalogHero.name;
    }
    return `角色 #${heroId}`;
  }
  return rawKey || '未知角色';
}

function resolveAbyssName(rawRoomId) {
  const abyss = props.report?.targetEnemyPreset?.abyss;
  const envName = abyss?.environment?.name ?? abyss?.environmentName ?? '';
  if (abyss?.name && envName) return `${abyss.name} · ${envName}`;
  if (abyss?.name) return abyss.name;
  if (envName) return `深渊环境 · ${envName}`;
  const roomId = String(rawRoomId ?? '').replace(/^abyss:/, '').trim();
  return roomId && roomId !== 'unknown' ? '深渊环境' : '深渊环境';
}

function resolveActorName(rawId) {
  if (!rawId) return '未知角色';
  const str = String(rawId).trim();
  if (str === 'enemy') return props.report?.targetEnemyPreset?.name ?? '敌方目标';
  if (str.startsWith('pet:')) return resolvePetName(str, null);
  const kiboId = parsePetIdFromKiboKey(str);
  if (kiboId != null) return resolvePetName(null, kiboId);
  if (str.startsWith('abyss:')) return resolveAbyssName(str);
  return resolveHeroName(rawId);
}

function providerName(providerKey) {
  if (!providerKey) return '未知来源';
  if (providerKey.startsWith('kibo:')) {
    return resolvePetName(null, Number(providerKey.slice('kibo:'.length)));
  }
  if (providerKey.startsWith('abyss:')) return resolveAbyssName(providerKey);
  return resolveActorName(providerKey);
}

const ORIGIN_LABELS = Object.freeze({
  manual: '手动输入',
  'switch-entry': '切人入场星携',
  'switch-exit': '切人退场星携',
  'kibo-command': '奇波特技',
  'kibo-auto': '奇波自动响应',
  derived: '连段派生',
});

function resolveActionMeta(actionId, skillId, sampleSnap = null) {
  const fromProp = actionId != null ? (props.actions ?? []).find(a => a.id === actionId) : null;
  const fromReport = actionId != null ? (props.report?.actions ?? []).find(a => a.id === actionId) : null;
  const resolvedSkillId = skillId ?? fromProp?.skillId ?? fromReport?.skillId ?? sampleSnap?.skillId ?? null;
  const pres = resolvedSkillId != null ? props.report?.planningAdapter?.actionPresentations?.[resolvedSkillId] : null;
  const inputName = resolvedSkillId != null ? props.report?.planningAdapter?.inputSkillNames?.[resolvedSkillId] : null;
  let startMs = null;
  let endMs = null;
  let durationMs = null;
  if (fromProp && Number.isFinite(fromProp.startMs)) {
    startMs = fromProp.startMs;
    if (Number.isFinite(fromProp.endMs) && fromProp.endMs >= startMs) {
      endMs = fromProp.endMs;
      durationMs = Math.max(0, endMs - startMs);
    } else if (Number.isFinite(fromProp.sourceDurationMs) && fromProp.sourceDurationMs >= 0) {
      durationMs = fromProp.sourceDurationMs;
      endMs = startMs + durationMs;
    } else if (Number.isFinite(fromProp.durationMs) && fromProp.durationMs > 0) {
      durationMs = fromProp.durationMs;
      endMs = startMs + durationMs;
    } else if (
      fromReport &&
      Number.isFinite(fromReport.startMs) &&
      Number.isFinite(fromReport.endMs) &&
      fromReport.endMs >= fromReport.startMs
    ) {
      startMs = fromReport.startMs;
      endMs = fromReport.endMs;
      durationMs = Math.max(0, endMs - startMs);
    } else if (Number.isFinite(fromProp.durationMs) && fromProp.durationMs === 0) {
      durationMs = 0;
      endMs = startMs;
    }
  } else if (fromReport && Number.isFinite(fromReport.startMs)) {
    startMs = fromReport.startMs;
    if (Number.isFinite(fromReport.endMs) && fromReport.endMs >= startMs) {
      endMs = fromReport.endMs;
      durationMs = Math.max(0, endMs - startMs);
    } else if (Number.isFinite(fromReport.durationMs) && fromReport.durationMs >= 0) {
      durationMs = fromReport.durationMs;
      endMs = startMs + durationMs;
    }
  } else {
    startMs = sampleSnap?.timeMs ?? 0;
  }

  const actorId = fromProp?.actorId ?? fromReport?.actorId ?? sampleSnap?.actorId ?? null;
  const petCasts = Array.isArray(props.report?.nativePets?.casts) ? props.report.nativePets.casts : [];
  const petInstances = Array.isArray(props.report?.nativePets?.instances) ? props.report.nativePets.instances : [];
  const petCast = actionId != null
    ? petCasts.find(c => c.actionId === actionId || c.castId === actionId) ?? null
    : null;
  const petInstId = sampleSnap?.sourceIdentity?.nativePetInstanceId ??
    petCast?.nativePetInstanceId ??
    null;
  const rawPetId = fromProp?.petId ?? fromReport?.petId ?? petCast?.petId ?? parsePetIdFromInstance(petInstId) ?? null;

  const switchExitsList = Array.isArray(props.report?.playerSwitchExits)
    ? props.report.playerSwitchExits
    : (Array.isArray(props.report?.playerSwitchExits?.exits) ? props.report.playerSwitchExits.exits : []);
  const switchReleasesList = Array.isArray(props.report?.teamSwitches?.releases)
    ? props.report.teamSwitches.releases
    : [];
  const triggeredCastsList = Array.isArray(props.report?.triggeredSkillCasts)
    ? props.report.triggeredSkillCasts
    : [];
  const triggeredFragmentsList = Array.isArray(props.report?.triggeredSkillFragments)
    ? props.report.triggeredSkillFragments
    : [];

  let originKind = 'manual';
  const exitMatch = actionId != null && (
    switchExitsList.some(e => e.actionId === actionId || e.exitActionId === actionId) ||
    switchReleasesList.some(r => r.actionId === actionId && /exit/i.test(String(r.triggerPhase ?? r.kind ?? r.phase ?? r.role ?? '')))
  );
  const entryMatch = actionId != null && switchReleasesList.some(r => r.actionId === actionId);
  const derivedMatch = actionId != null && (
    triggeredCastsList.some(t => t.actionId === actionId) ||
    triggeredFragmentsList.some(f => f.actionId === actionId) ||
    fromProp?.derivedFromActionId != null ||
    fromProp?.sourceTriggeredFragment === true
  );

  const skillMod100 = Number.isSafeInteger(resolvedSkillId) ? resolvedSkillId % 100 : null;
  const isPetAction = Boolean(
    petInstId ||
    rawPetId != null ||
    fromProp?.type === 'pet-command' ||
    fromProp?.origin?.field === 'petCommand' ||
    /奇波/.test(String(fromProp?.name ?? pres?.standardName ?? '')),
  );

  if (exitMatch || fromProp?.switchRole === 'exit' || fromProp?.origin?.kind === 'switch-exit' || resolvedSkillId === 199001 || skillMod100 === 22) {
    originKind = 'switch-exit';
  } else if (entryMatch || fromProp?.switchRole === 'entry' || fromProp?.origin?.kind === 'switch-entry' || skillMod100 === 21 || skillMod100 === 23) {
    originKind = 'switch-entry';
  } else if (isPetAction) {
    originKind = (actionId != null && (fromProp?.type === 'pet-command' || fromProp?.origin?.field === 'petCommand' || petCast?.command != null || fromProp != null || fromReport != null))
      ? 'kibo-command'
      : 'kibo-auto';
  } else if (derivedMatch) {
    originKind = 'derived';
  }

  let casterName = resolveActorName(actorId);
  if (rawPetId != null || petInstId) {
    const kiboName = resolvePetName(petInstId, rawPetId);
    casterName = actorId ? `${kiboName}（${resolveHeroName(actorId)}）` : kiboName;
  } else if (originKind === 'kibo-command' && actorId) {
    const ownedPet = petInstances.find(p => p.ownerActorId === actorId);
    if (ownedPet?.name) casterName = `${resolveHeroName(actorId)} · ${ownedPet.name}`;
  }

  const reportLife = actionId
    ? (props.report?.mainSkillLifecycles ?? []).find(row => row?.actionId === actionId) ?? null
    : null;
  const triggerGroup = actionId
    ? (props.report?.triggeredSkillGroups ?? []).find(g => g?.actionId === actionId) ?? null
    : null;
  const groupFinalAction = triggerGroup?.finalActionId && triggerGroup.finalActionId !== actionId
    ? (props.report?.actions ?? []).find(a => a?.id === triggerGroup.finalActionId) ?? null
    : null;
  const groupFinalLife = triggerGroup?.finalActionId && triggerGroup.finalActionId !== actionId
    ? (props.report?.mainSkillLifecycles ?? []).find(l => l?.actionId === triggerGroup.finalActionId) ?? null
    : null;
  const isDodgePreserved = Boolean(
    fromProp?.dodgePreservedContinuation ||
    (reportLife &&
      Number(reportLife.controlId ?? fromReport?.skillId) % 100 === 15 &&
      groupFinalLife &&
      Number(groupFinalLife.controlId ?? groupFinalAction?.skillId) !== Number(reportLife.controlId ?? fromReport?.skillId)),
  );
  const effectiveLife = isDodgePreserved ? (groupFinalLife ?? reportLife) : reportLife;
  const effectiveSkillId = isDodgePreserved
    ? (groupFinalAction?.skillId ?? fromProp?.skillId ?? resolvedSkillId)
    : resolvedSkillId;
  const effectivePres =
    (effectiveSkillId != null ? props.report?.planningAdapter?.actionPresentations?.[effectiveSkillId] : null) ??
    pres;
  const sourceSnapshotId = fromProp?.sourceSnapshotId ?? props.report?.identity?.sourceSnapshotId;
  const fallbackPresentation = effectiveSkillId != null && effectiveLife?.controlId != null
    ? getCnPlanningActionPresentation(
        effectiveSkillId,
        effectiveLife.formIndex ?? 0,
        effectivePres,
        sourceSnapshotId,
        effectiveLife.controlId,
      )
    : null;
  const projectedDisplay =
    fromProp?.display ??
    fromReport?.display ??
    fallbackPresentation?.display ??
    null;
  const dodgeAttackMeta = isDodgePreserved
    ? null
    : (resolveCnDodgeAttackPresentation(fromProp ?? fromReport, { report: props.report }) ??
      (effectiveLife
        ? resolveCnDodgeAttackPresentation(
            {
              mainLifecycle: effectiveLife,
              skillId: effectiveSkillId,
              inputSkillId: fromProp?.inputSkillId,
              inputActionKind: fromProp?.inputActionKind,
              actorId: fromProp?.actorId ?? fromReport?.actorId,
            },
            { report: props.report },
          )
        : null));
  const perfectParryMeta =
    resolveCnPerfectParryPresentation(fromProp ?? fromReport) ??
    (effectiveLife
      ? resolveCnPerfectParryPresentation({
          mainLifecycle: effectiveLife,
          skillId: effectiveSkillId,
          inputSkillId: fromProp?.inputSkillId,
          inputActionKind: fromProp?.inputActionKind,
          actorId: fromProp?.actorId ?? fromReport?.actorId,
        })
      : null);
  const derivedLabel =
    dodgeAttackMeta ??
    resolveCnPublicBetaDerivedActionLabel(fromProp ?? fromReport) ??
    (effectiveLife ? resolveCnPublicBetaDerivedActionLabel({ mainLifecycle: effectiveLife, skillId: effectiveSkillId }) : null);
  const cleanCandidate = value => (isCnDeveloperPlaceholderName(value) ? '' : String(value).trim());
  const baseName =
    cleanCandidate(derivedLabel?.variantName) ||
    cleanCandidate(projectedDisplay?.variantName) ||
    cleanCandidate(fromProp?.name) ||
    cleanCandidate(effectivePres?.standardName) ||
    cleanCandidate(inputName) ||
    (effectiveSkillId != null ? `技能 #${effectiveSkillId}` : actionId ?? '动作');
  const shortCode = cleanCandidate(projectedDisplay?.shortName ?? fromProp?.shortName);
  const name = isDodgePreserved && shortCode && !baseName.includes(shortCode)
    ? `${baseName} · ${shortCode}`
    : baseName;
  const rawFlavor = fromProp?.flavorName ?? fromReport?.flavorName ?? effectivePres?.name ?? '';
  const candidateFlavor =
    dodgeAttackMeta?.flavorText ||
    cleanCandidate(derivedLabel?.familyName) ||
    cleanCandidate(rawFlavor) ||
    cleanCandidate(projectedDisplay?.familyName) ||
    '';
  const baseFlavor = (derivedLabel?.variantName || projectedDisplay?.variantName)
    ? (candidateFlavor && candidateFlavor !== name && candidateFlavor !== baseName ? candidateFlavor : '')
    : (candidateFlavor && candidateFlavor !== name ? candidateFlavor : '');
  const flavorName = isDodgePreserved
    ? [baseFlavor, '闪避保段续接'].filter(Boolean).join(' · ')
    : baseFlavor;
  return {
    name,
    flavorName,
    display: projectedDisplay,
    dodgeAttackMeta,
    perfectParryMeta,
    dodgePreservedContinuation: isDodgePreserved,
    rawName: dodgeAttackMeta?.nativeSkillName ?? projectedDisplay?.rawName ?? null,
    evidence: projectedDisplay?.evidence ?? null,
    skillId: effectiveSkillId,
    startMs,
    endMs,
    durationMs,
    actorId,
    casterName,
    originKind,
    originLabel: ORIGIN_LABELS[originKind] ?? '手动输入',
  };
}

function resolveActionName(actionId, skillId) {
  return resolveActionMeta(actionId, skillId).name;
}

const hpSnapshots = computed(() => (props.report?.snapshots ?? []).filter(s => s.trackKey === 'enemyHpDamage'));
const hpDeltas = computed(() => (props.report?.deltas ?? []).filter(d => d.trackKey === 'enemyHpDamage'));
const hasAttributionByAction = computed(() => Array.isArray(props.report?.damageAttribution?.byAction));
const totalTeamDamage = computed(() => (
  props.report?.damageAttribution?.total ??
  props.report?.damageCurve?.total ??
  props.report?.totals?.enemyHpDamage ??
  props.report?.appliedTotals?.enemyHpDamage ??
  null
));

const effectiveTimelineOverlays = computed(() =>
  props.editOverlay?.timelineOverlays ?? props.report?.timelineOverlays ?? null
);
const effectiveStanceWindows = computed(() =>
  props.editOverlay?.stanceWindows ?? props.report?.stanceWindows ?? []
);

const focusedBuff = computed(() => {
  if (props.focusItem?.kind !== 'buff') return null;
  const overlays = effectiveTimelineOverlays.value;
  if (!overlays) return null;
  const fromBars = [...(overlays.buffBars ?? []), ...(overlays.enemyDebuffs ?? [])].find(
    b => b.id === props.focusItem.id,
  );
  if (!fromBars) return null;
  const stanceWindows = effectiveStanceWindows.value;
  if (fromBars.isStance && Array.isArray(stanceWindows) && stanceWindows.length && fromBars.applicationId != null) {
    const matchedWindow = stanceWindows.some(w => w.applicationId === fromBars.applicationId);
    if (!matchedWindow) return null;
  }
  return fromBars;
});

const focusedMark = computed(() => {
  if (props.focusItem?.kind !== 'mark') return null;
  const tracks = effectiveTimelineOverlays.value?.markTracks;
  if (!Array.isArray(tracks)) return null;
  for (const track of tracks) {
    const seg = (track.segments ?? []).find(s => s.id === props.focusItem.id);
    if (seg) return { track, segment: seg };
  }
  return null;
});

const focusedCd = computed(() => {
  if (props.focusItem?.kind !== 'cd') return null;
  const bars = effectiveTimelineOverlays.value?.cooldownBars;
  if (!Array.isArray(bars)) return null;
  return bars.find(b => b.id === props.focusItem.id || b.actionId === props.focusItem.id) ?? null;
});

const isFocusedStance = computed(() => Boolean(focusedBuff.value?.isStance || focusedBuff.value?.coreBuffRole === 'core-stance'));
const isFocusedCoreBuff = computed(() => Boolean(focusedBuff.value?.isCoreBuff && !isFocusedStance.value));
const focusedCoreBuffMeta = computed(() => (focusedBuff.value ? getCnCoreBuffMeta(focusedBuff.value) : null));
const focusedBuffStackBadgeText = computed(() => {
  const b = focusedBuff.value;
  if (!b) return '';
  if (isFocusedCoreBuff.value) {
    const coreSummary = formatCnCoreBuffStackSummary(b);
    if (coreSummary) return coreSummary;
  }
  if ((!isFocusedStance.value && !isFocusedCoreBuff.value) || Number(b.stacks) > 1) {
    return `${b.stacks} 层`;
  }
  return '';
});
const focusedBuffEffectiveProvider = computed(() => {
  const b = focusedBuff.value;
  if (!b) return null;
  return resolveCnBuffEffectiveProvider(b, {
    actors: props.actors,
    report: props.report,
    actions: props.actions,
    allBars: effectiveTimelineOverlays.value?.buffBars ?? [],
  });
});
const isFocusedCoreBuffInherited = computed(() => Boolean(
  focusedBuff.value &&
  isFocusedCoreBuff.value &&
  focusedBuffEffectiveProvider.value?.inheritedOnSwitch,
));
const focusedBuffStackChangesText = computed(() => {
  const changes = focusedBuff.value?.stackChanges;
  if (!Array.isArray(changes) || !changes.length) return '';
  const shown = changes.slice(0, 8).map(row => `${formatSeconds(row.timeMs)} → ${row.stacks} 层`);
  if (changes.length > 8) shown.push(`等共 ${changes.length} 次变化`);
  return shown.join(' · ');
});

const focusedBuffCarrierLabel = computed(() => {
  const b = focusedBuff.value;
  if (!b) return '';
  if (isFocusedStance.value || isFocusedCoreBuff.value) {
    const itemName = String(b.sourceItemName ?? '').trim();
    const looksRaw = !itemName || /^(?:buff|ast_|cn-|\d+$)/i.test(itemName);
    return looksRaw ? (b.label || '核心状态') : itemName;
  }
  return b.sourceItemName || b.label;
});

const focusedStanceWindow = computed(() => {
  const b = focusedBuff.value;
  if (!b?.isStance) return null;
  const windows = effectiveStanceWindows.value;
  return windows.find(w =>
    (b.applicationId != null && w.applicationId === b.applicationId) ||
    (w.elementId === b.elementId && w.startMs === b.startMs && w.endMs === b.endMs && w.actorId === (b.targetId ?? b.ownerActorId))
  ) ?? null;
});

const isFocusedDebuff = computed(() => {
  const b = focusedBuff.value;
  if (!b || b.isStance) return false;
  return Boolean(b.isDebuff || b.targetKind === 'enemy' || b.category === 'debuff');
});

const focusedBuffActionId = computed(() => focusedBuff.value?.actionId ?? focusedStanceWindow.value?.actionId ?? null);

const focusedBuffActionMeta = computed(() => {
  const b = focusedBuff.value;
  const aid = focusedBuffActionId.value;
  if (!aid) return null;
  return resolveActionMeta(aid, b?.sourceSkillId);
});

const focusedBuffWindowMeta = computed(() => {
  const b = focusedBuff.value;
  const sw = focusedStanceWindow.value;
  const startMs = sw?.startMs ?? b?.startMs ?? 0;
  const endMs = sw?.endMs ?? b?.endMs ?? startMs;
  const rawEndMs = sw?.rawEndMs ?? b?.rawEndMs ?? null;
  const reason = sw?.reason ?? b?.endReason ?? null;
  const truncatedRawEndMs = isFocusedStance.value && Number.isFinite(rawEndMs) && rawEndMs > endMs ? rawEndMs : null;
  const endReasonText = isFocusedStance.value ? stanceEndReasonLabel(reason, b) : endReasonLabel(reason, b);
  return { startMs, endMs, truncatedRawEndMs, endReasonText };
});

const focusedBuffAbyssMeta = computed(() =>
  focusedBuff.value ? resolveCnAbyssEnvironmentMeta(focusedBuff.value, { report: props.report }) : null,
);

const focusedBuffDisplaySummary = computed(() => {
  const b = focusedBuff.value;
  if (!b) return '';
  const abyssMeta = focusedBuffAbyssMeta.value;
  const rawSummary = String(b.effectSummary ?? '').trim();
  if (abyssMeta?.summary) {
    if (
      abyssMeta.isSupportShield ||
      !rawSummary ||
      rawSummary === String(b.label ?? '').trim() ||
      rawSummary.includes('无直接属性修正')
    ) {
      return abyssMeta.summary;
    }
    return rawSummary.includes(abyssMeta.summary) ? rawSummary : `${abyssMeta.summary}（${rawSummary}）`;
  }
  return rawSummary;
});

const isBuffFunctionalOnly = computed(() => {
  const b = focusedBuff.value;
  if (!b) return false;
  if (focusedBuffAbyssMeta.value?.isSupportShield || focusedBuffAbyssMeta.value?.displayOnly) return true;
  if (b.isCoreBuff || b.isStance || b.coreBuffRole === 'core-stance') return false;
  if (b.hasDirectAttributeModifiers === false) return true;
  if (b.hasDirectAttributeModifiers === true) return false;
  const summary = String(b.effectSummary ?? '').trim();
  if (!summary) return true;
  if (summary.includes('无直接属性修正')) return true;
  return summary === String(b.label ?? '').trim();
});

const focusedMarkActionId = computed(() => {
  const seg = focusedMark.value?.segment;
  if (!seg) return null;
  if (seg.actionId) return seg.actionId;
  const ev = (focusedMark.value?.track?.events ?? []).find(e => e.timeMs === seg.startMs && e.actionId);
  return ev?.actionId ?? null;
});

const focusedMarkActionMeta = computed(() => {
  if (!focusedMarkActionId.value) return null;
  return resolveActionMeta(focusedMarkActionId.value, null);
});

const focusedCdActionMeta = computed(() => {
  const cd = focusedCd.value;
  if (!cd?.actionId) return null;
  return resolveActionMeta(cd.actionId, cd.skillId);
});

function buffSourceKindLabel(bar) {
  if (bar?.sourceKindLabel) return bar.sourceKindLabel;
  const map = {
    self: '角色技能',
    kibo: '奇波被动',
    loadout: '装配 / 灵子效果',
    env: '深渊环境',
    debuff: '技能减益',
  };
  return map[bar?.category] ?? '战斗状态';
}

function buffApplierLabel(bar) {
  if (!bar) return '未知施加者';
  const effective = bar === focusedBuff.value && focusedBuffEffectiveProvider.value
    ? focusedBuffEffectiveProvider.value
    : resolveCnBuffEffectiveProvider(bar, {
        actors: props.actors,
        report: props.report,
        actions: props.actions,
        allBars: props.report?.timelineOverlays?.buffBars ?? [],
      });
  if (effective?.providerName && effective.providerName !== '未知来源') {
    return effective.providerName;
  }
  if (bar?.providerKey) {
    const resolved = providerName(bar.providerKey);
    if (resolved && resolved !== '未知来源') return resolved;
  }
  if (bar?.sourceActorId) return resolveActorName(bar.sourceActorId);
  return '未知施加者';
}

function actionOriginBadgeClass(originKind) {
  if (originKind === 'switch-entry' || originKind === 'switch-exit') return 'is-focus';
  if (originKind === 'kibo-command' || originKind === 'kibo-auto') return 'is-kibo';
  if (originKind === 'derived') return 'is-derived';
  return '';
}

function actionExistsInCurrentReport(aid) {
  if (aid == null || aid === '') return false;
  if ((props.actions ?? []).some(a => a.id === aid)) return true;
  if ((props.report?.actions ?? []).some(a => a.id === aid)) return true;
  if ((props.report?.damageAttribution?.byAction ?? []).some(a => a.actionId === aid)) return true;
  if ((props.report?.damageAttribution?.hits ?? []).some(h => h.actionId === aid)) return true;
  if (hpSnapshots.value.some(s => s.actionId === aid)) return true;
  if (hpDeltas.value.some(d => d.actionId === aid)) return true;
  return false;
}

const effectiveActionId = computed(() => {
  if (props.focusItem?.kind === 'hit') {
    const snap = hpSnapshots.value.find(s => s.hitKey === props.focusItem.id);
    if (snap?.actionId != null) return snap.actionId;
    const attrHit = (props.report?.damageAttribution?.hits ?? []).find(h => h.hitKey === props.focusItem.id);
    if (attrHit?.actionId != null) return attrHit.actionId;
    return null;
  }
  if (props.focusItem?.kind === 'action') {
    return actionExistsInCurrentReport(props.focusItem.id) ? props.focusItem.id : null;
  }
  if (!props.focusItem && props.selectedActionId) {
    return actionExistsInCurrentReport(props.selectedActionId) ? props.selectedActionId : null;
  }
  return null;
});

const mode = computed(() => {
  if (props.focusItem?.kind === 'buff' && focusedBuff.value) return 'buff';
  if (props.focusItem?.kind === 'mark' && focusedMark.value) return 'mark';
  if (props.focusItem?.kind === 'cd' && focusedCd.value) return 'cd';
  if (props.focusItem?.kind === 'hit') {
    const snapIndex = props.focusItem.data?.snapshotIndex ?? props.focusItem.data?.selection?.snapshotIndex;
    const hasHitInReport =
      (snapIndex != null && props.report?.snapshots?.[snapIndex]?.trackKey === 'enemyHpDamage') ||
      hpSnapshots.value.some(s => s.hitKey === props.focusItem.id) ||
      (props.report?.damageAttribution?.hits ?? []).some(h => h.hitKey === props.focusItem.id);
    if (hasHitInReport) return 'hit';
    if (props.hitUpgrading || props.report?.kind === 'cn-edit-fast-report' || props.focusItem.data?.editFastMarker) {
      return 'hit-upgrading';
    }
    return 'top';
  }
  if (effectiveActionId.value != null) return 'action';
  return 'top';
});

const focusedHitSelection = computed(() => {
  if (mode.value !== 'hit') return null;
  const data = props.focusItem?.data ?? {};
  const explicitSel = data.selection ?? null;
  const hitKey = explicitSel?.hitKey ?? data.hitKey ?? props.focusItem?.id ?? null;
  if (hitKey == null) return null;
  let snapshotIndex = explicitSel?.snapshotIndex ?? data.snapshotIndex ?? null;
  let targetId = explicitSel?.targetId ?? data.targetId ?? null;
  if (snapshotIndex == null) {
    const snaps = props.report?.snapshots ?? [];
    const matching = [];
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i];
      if (s?.trackKey === 'enemyHpDamage' && s.hitKey === hitKey) {
        if (targetId == null || s.targetId == null || s.targetId === targetId) matching.push(i);
      }
    }
    if (matching.length === 1) {
      snapshotIndex = matching[0];
      targetId = targetId ?? snaps[snapshotIndex]?.targetId ?? null;
    }
  } else if (targetId == null) {
    targetId = props.report?.snapshots?.[snapshotIndex]?.targetId ?? null;
  }
  return {
    reportRevision: effectiveReportRevision.value,
    trackKey: 'enemyHpDamage',
    hitKey,
    targetId,
    snapshotIndex,
  };
});

const focusedHitActionId = computed(() => {
  if (mode.value !== 'hit') return null;
  const sel = focusedHitSelection.value;
  if (sel?.snapshotIndex != null) {
    const snap = props.report?.snapshots?.[sel.snapshotIndex];
    if (snap?.actionId != null) return snap.actionId;
  }
  return effectiveActionId.value;
});

const focusedHitSiblings = computed(() => {
  if (mode.value !== 'hit' || focusedHitActionId.value == null || !cnHitIndex.value) return [];
  return listActionHits(cnHitIndex.value, focusedHitActionId.value);
});

const focusedHitBackLabel = computed(() => (
  focusedHitActionId.value != null ? '返回动作' : '返回全队概览'
));

watch(
  [() => props.report, () => props.focusItem, mode],
  ([report, focusItem, currentMode]) => {
    if (report && focusItem && currentMode === 'top') {
      emit('update:focusItem', null);
    }
  },
  { flush: 'post' },
);

function resolveSemanticGroupActionIds(aid) {
  if (aid == null || aid === '') return new Set();
  const ids = new Set([aid]);
  for (const group of props.report?.triggeredSkillGroups ?? []) {
    if (group?.actionId === aid) {
      for (const memberId of group.sourceActionIds ?? []) {
        if (memberId != null) ids.add(memberId);
      }
    }
  }
  return ids;
}

function aggregateByActionForSemanticId(byActionList, aid) {
  const groupIds = resolveSemanticGroupActionIds(aid);
  const matched = (byActionList ?? []).filter(a => a && groupIds.has(a.actionId));
  if (!matched.length) return null;
  if (matched.length === 1) return matched[0];
  const extByKey = new Map();
  for (const row of matched) {
    for (const item of row.extByProvider ?? []) {
      const k = `${item.providerKey ?? ''}|${item.label ?? ''}`;
      const existing = extByKey.get(k);
      if (existing) {
        existing.value = (Number(existing.value) || 0) + (Number(item.value) || 0);
      } else {
        extByKey.set(k, { ...item, value: Number(item.value) || 0 });
      }
    }
  }
  return {
    actionId: aid,
    total: matched.reduce((sum, row) => sum + (Number(row.total) || 0), 0),
    selfTotal: matched.reduce((sum, row) => sum + (Number(row.selfTotal) || 0), 0),
    hitCount: matched.reduce((sum, row) => sum + (Number(row.hitCount) || 0), 0),
    extByProvider: [...extByKey.values()],
  };
}

const actionSummary = computed(() => {
  if (mode.value !== 'action') return null;
  const aid = effectiveActionId.value;
  const snaps = props.report?.snapshots ?? [];
  const snapIndexByHit = new Map();
  const snapByHit = new Map();
  for (let i = 0; i < snaps.length; i++) {
    const s = snaps[i];
    if (s?.trackKey === 'enemyHpDamage' && s.hitKey && !snapByHit.has(s.hitKey)) {
      snapByHit.set(s.hitKey, s);
      snapIndexByHit.set(s.hitKey, i);
    }
  }
  const deltaByHit = new Map(hpDeltas.value.map(d => [d.hitKey, d]));
  const attr = props.report?.damageAttribution ?? null;
  const projectedRows = aid != null && cnHitIndex.value ? listActionHits(cnHitIndex.value, aid) : [];

  if (attr) {
    const groupIds = aid != null ? resolveSemanticGroupActionIds(aid) : null;
    const attrHits = aid != null
      ? (attr?.hits ?? []).filter(h => groupIds.has(h.actionId))
      : (props.focusItem?.kind === 'hit' ? (attr?.hits ?? []).filter(h => h.hitKey === props.focusItem.id) : []);
    const byAct = aid != null ? aggregateByActionForSemanticId(attr?.byAction, aid) : null;

    const attrHitByKey = new Map(attrHits.map(h => [h.hitKey, h]));
    const hits = projectedRows.length
      ? projectedRows.map(row => {
          const snap = snaps[row.selection.snapshotIndex] ?? null;
          const attrHit = attrHitByKey.get(row.selection.hitKey) ?? null;
          const decision = row.crit?.decision ?? 'unknown';
          const isLegacyCrit = decision === 'unknown' && Boolean(snap?.critical);
          const detail = cnHitIndex.value ? projectHitDetail(cnHitIndex.value, row.selection) : null;
          return {
            hitKey: row.selection.hitKey,
            snapshotIndex: row.selection.snapshotIndex,
            targetId: row.selection.targetId ?? null,
            selection: row.selection,
            timeMs: row.timeMs ?? snap?.timeMs ?? 0,
            damage: Number.isFinite(attrHit?.final) ? attrHit.final : (row.applied?.raw ?? null),
            critical: decision === 'critical' || isLegacyCrit,
            critDecision: isLegacyCrit ? 'critical' : decision,
            critMode: row.crit?.mode ?? 'unknown',
            damageMode: row.damageMode ?? detail?.context?.damageMode ?? null,
            damageModeLabel: row.damageModeLabel ?? detail?.context?.damageModeLabel ?? null,
            elementKey: row.elementKey ?? detail?.context?.elementKey ?? detail?.context?.element ?? null,
            elementLabel: row.elementLabel ?? detail?.context?.elementLabel ?? null,
            skillId: row.skill?.id ?? snap?.skillId ?? null,
            snapshot: snap,
          };
        })
      : attrHits.map(h => {
          const snap = snapByHit.get(h.hitKey) ?? null;
          const sIdx = snapIndexByHit.get(h.hitKey) ?? null;
          const d = deltaByHit.get(h.hitKey) ?? null;
          const selection = {
            reportRevision: effectiveReportRevision.value,
            trackKey: 'enemyHpDamage',
            hitKey: h.hitKey,
            targetId: snap?.targetId ?? null,
            snapshotIndex: sIdx,
          };
          const detail = cnHitIndex.value ? projectHitDetail(cnHitIndex.value, selection) : null;
          return {
            hitKey: h.hitKey,
            snapshotIndex: sIdx,
            targetId: snap?.targetId ?? null,
            selection,
            timeMs: snap?.timeMs ?? d?.timeMs ?? 0,
            damage: Number.isFinite(h.final) ? h.final : null,
            critical: Boolean(snap?.critical ?? d?.critical),
            critDecision: (snap?.critical ?? d?.critical) ? 'critical' : 'non-critical',
            critMode: 'unknown',
            damageMode: detail?.context?.damageMode ?? null,
            damageModeLabel: detail?.context?.damageModeLabel ?? null,
            elementKey: detail?.context?.elementKey ?? detail?.context?.element ?? null,
            elementLabel: detail?.context?.elementLabel ?? null,
            skillId: snap?.skillId ?? d?.skillId ?? null,
            snapshot: snap,
          };
        });

    const firstHit = hits[0];
    const firstSnap = firstHit?.snapshot ?? (aid != null ? hpSnapshots.value.find(s => s.actionId === aid) : null) ?? null;
    const meta = resolveActionMeta(aid, firstHit?.skillId, firstSnap);
    const hasNoEnemyHits = hits.length === 0 && (byAct == null || byAct.total === 0);
    const isZeroDamageAction = Boolean(aid != null && hasNoEnemyHits);
    const summedAttrHits = hits.length > 0 && hits.every(h => Number.isFinite(h.damage))
      ? hits.reduce((sum, h) => sum + h.damage, 0)
      : null;
    const totalDamage = byAct
      ? byAct.total
      : (props.focusItem?.kind === 'hit'
        ? (hits[0]?.damage ?? null)
        : (summedAttrHits != null ? summedAttrHits : (isZeroDamageAction ? 0 : null)));
    const completionRow = aid != null
      ? (props.report?.actionCompletions ?? []).find(c => c.actionId === aid) ?? null
      : null;
    const resolvedHitCount = byAct?.hitCount ?? (attrHits.length || hits.length || (isZeroDamageAction ? 0 : null));
    const actionHitCount = Number.isFinite(completionRow?.observedHitCount)
      ? completionRow.observedHitCount
      : resolvedHitCount;
    const settledHitCount = hits.length || actionHitCount;
    const hasDistinctCounts = Boolean(
      Number.isFinite(actionHitCount) &&
      Number.isFinite(settledHitCount) &&
      actionHitCount !== settledHitCount &&
      hits.length > 0,
    );
    const hitCount = resolvedHitCount;
    const teamSharePct = (
      Number.isFinite(totalDamage) &&
      Number.isFinite(totalTeamDamage.value) &&
      totalTeamDamage.value > 0
    )
      ? (totalDamage / totalTeamDamage.value) * 100
      : (isZeroDamageAction ? 0 : null);

    return {
      actionId: aid,
      ...meta,
      actorName: resolveActorName(meta.actorId ?? deltaByHit.get(firstHit?.hitKey)?.actorId),
      hits,
      hitCount,
      actionHitCount,
      settledHitCount,
      hasDistinctCounts,
      totalDamage,
      teamSharePct,
      isZeroDamageAction,
    };
  }

  // Legacy/incomplete report without damageAttribution: do not aggregate raw deltas
  const focusSnap = props.focusItem?.kind === 'hit' ? snapByHit.get(props.focusItem.id) : null;
  const focusDelta = props.focusItem?.kind === 'hit' ? deltaByHit.get(props.focusItem.id) : null;
  const singleHits = focusSnap || focusDelta
    ? [{
        hitKey: focusSnap?.hitKey ?? focusDelta?.hitKey,
        timeMs: focusSnap?.timeMs ?? focusDelta?.timeMs ?? 0,
        damage: Number.isFinite(focusDelta?.delta) ? focusDelta.delta : null,
        critical: Boolean(focusSnap?.critical ?? focusDelta?.critical),
        skillId: focusSnap?.skillId ?? focusDelta?.skillId ?? null,
        snapshot: focusSnap ?? null,
      }]
    : [];
  const meta = resolveActionMeta(aid, singleHits[0]?.skillId, focusSnap);
  return {
    actionId: aid,
    ...meta,
    actorName: resolveActorName(meta.actorId ?? focusSnap?.actorId ?? focusDelta?.actorId),
    hits: singleHits,
    hitCount: singleHits.length ? 1 : null,
    totalDamage: singleHits[0]?.damage ?? null,
    teamSharePct: null,
    isZeroDamageAction: false,
  };
});

const resolvedFirstLethal = computed(() => {
  if (props.firstLethal && Number.isFinite(props.firstLethal.elapsedMs)) {
    return props.firstLethal;
  }
  const elapsed = props.report?.metricsByBasis?.elapsed?.firstLethal;
  if (elapsed && Number.isFinite(elapsed.elapsedMs)) return elapsed;
  const ks = props.report?.fixedBossMetrics?.multiBarKill ?? props.report?.fixedBossMetrics?.singleBarKill;
  if (ks?.status === 'killed' && Number.isFinite(ks.firstLethal?.timeMs)) {
    return { elapsedMs: ks.firstLethal.timeMs, campaignMs: null };
  }
  return null;
});

const COMPLETE_COMPLETION_STATUSES = new Set(['complete', 'natural-end', 'complete-follow-through']);
const INTERRUPTED_TERMINATIONS = new Set(['source-input-interruption', 'source-player-switch-stop']);

function compareSourceSequencePaths(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const va = Number(a[i] ?? 0);
    const vb = Number(b[i] ?? 0);
    if (va !== vb) return va - vb;
  }
  return 0;
}

const actionChargeConfig = computed(() => {
  if (props.readonly || mode.value !== 'action') return null;
  const aid = actionSummary.value?.actionId;
  if (aid == null || aid === '') return null;
  const propAction = (props.actions ?? []).find(a => a.id === aid) ?? null;
  if (
    !propAction ||
    propAction.type === 'switch' ||
    propAction.type === 'kiboEvent' ||
    propAction.sourceTriggeredFragment ||
    propAction.derivedReadonly ||
    propAction.nativePetAi
  ) {
    return null;
  }
  const kind = propAction.inputActionKind ?? propAction.actionKind;
  if (kind !== 'charged-attack') return null;
  const characterId = normalizeHeroNumericId(propAction.actorCharacterId ?? propAction.actorId);
  const inputSkillId = Number(propAction.inputSkillId ?? propAction.skillId);
  const presets = Number.isSafeInteger(characterId) && Number.isSafeInteger(inputSkillId)
    ? listCnChargeTierPresets(characterId, inputSkillId,propAction.sourceSnapshotId)
    : [];
  const chargeDurationMs = Number.isSafeInteger(propAction.chargeDurationMs) ? propAction.chargeDurationMs : null;
  return {
    actionId: propAction.id,
    characterId,
    inputSkillId,
    chargeDurationMs,
    presets,
  };
});

const detailChargeText = ref('');
watch(
  () => [actionChargeConfig.value?.actionId, actionChargeConfig.value?.chargeDurationMs],
  ([id, duration]) => {
    detailChargeText.value = id && duration != null ? String(duration) : '';
  },
  { immediate: true },
);

function selectDetailChargePreset(preset) {
  if (props.chargeEditDisabled || !actionChargeConfig.value) return;
  const next = preset?.chargeDurationMs == null ? null : Number(preset.chargeDurationMs);
  detailChargeText.value = next == null ? '' : String(next);
  emit('update-action-charge', {
    actionId: actionChargeConfig.value.actionId,
    chargeDurationMs: next,
  });
}

function commitDetailChargeInput(rawValue) {
  if (props.chargeEditDisabled || !actionChargeConfig.value) return;
  const trimmed = String(rawValue ?? '').trim();
  if (trimmed === '') {
    detailChargeText.value = '';
    emit('update-action-charge', {
      actionId: actionChargeConfig.value.actionId,
      chargeDurationMs: null,
    });
    return;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    const current = actionChargeConfig.value.chargeDurationMs;
    detailChargeText.value = current == null ? '' : String(current);
    return;
  }
  const snapped = Math.round(parsed / 20) * 20;
  detailChargeText.value = String(snapped);
  emit('update-action-charge', {
    actionId: actionChargeConfig.value.actionId,
    chargeDurationMs: snapped,
  });
}

const EFFECT_SAFE_INPUT_TYPES = Object.freeze({
  'normal-attack': 1,
  'charged-attack': 2,
  'star-skill': 3,
  ultimate: 4,
  dodge: 101,
  'perfect-parry': 209,
  'plunging-attack': 301,
});

function reportMatchesActionPrefix(report, prefixActions, propStartMs, stale) {
  if (!report || !Array.isArray(report.actions)) return false;
  if (!stale) return true;
  const outputs = new Map(report.actions.map(row => [row.id, row]));
  const switches = new Map((report.teamSwitches?.requests ?? []).map(row => [row.id, row]));
  const charges = new Map(
    (report.chargingInputs ?? [])
      .filter(row => row?.mode === 'explicit-duration')
      .map(row => [row.semanticActionId ?? row.actionId, row.durationMs]),
  );
  const inputs = Array.isArray(report.planningAdapter?.actions) ? report.planningAdapter.actions : null;
  if (inputs) {
    const observed = [];
    for (const input of inputs) {
      const switched = switches.get(input.actionId);
      const output = outputs.get(input.actionId);
      const startMs = switched?.timeMs ?? output?.startMs;
      if (!Number.isFinite(startMs)) return false;
      if (startMs <= propStartMs) observed.push({ input, switched, output, startMs });
    }
    if (observed.length !== prefixActions.length) return false;
    observed.sort((a, b) => a.startMs - b.startMs);
    return prefixActions.every((action, idx) => {
      const { input, switched, output, startMs } = observed[idx];
      if (action.id !== input.actionId || Number(action.startMs ?? 0) !== Number(startMs)) return false;
      const charId = normalizeHeroNumericId(action.actorCharacterId ?? action.actorId);
      const actorId = charId != null ? `actor-${charId}` : action.actorId;
      if (switched) {
        const targetCharId = normalizeHeroNumericId(action.targetCharacterId ?? action.targetActorId);
        const targetActorId = targetCharId != null ? `actor-${targetCharId}` : action.targetActorId;
        return action.type === 'switch' && actorId === switched.sourceActorId && targetActorId === switched.targetActorId;
      }
      return (
        action.type !== 'switch' &&
        (!output?.actorId || actorId === output.actorId) &&
        Number(action.inputSkillId ?? action.skillId) === Number(input.skillId) &&
        (action.chargeDurationMs ?? null) === (charges.get(action.id) ?? null)
      );
    });
  }
  const prefixSkills = prefixActions.filter(a => a.type !== 'switch');
  const prefixSwitches = prefixActions.filter(a => a.type === 'switch');
  const reportedSkillsBefore = report.actions.filter(
    a => a && !a.sourceTriggeredFragment && !a.derivedReadonly && !a.nativePetAi && a.type !== 'kiboEvent' && a.type !== 'switch' && Number(a.startMs ?? 0) <= propStartMs,
  );
  if (reportedSkillsBefore.length !== prefixSkills.length) return false;
  for (const a of prefixSkills) {
    const out = outputs.get(a.id);
    if (!out || Number(out.startMs) !== Number(a.startMs)) return false;
  }
  const reportedSwitchesBefore = (report.teamSwitches?.requests ?? []).filter(r => Number(r?.timeMs ?? 0) <= propStartMs);
  if (reportedSwitchesBefore.length !== prefixSwitches.length) return false;
  for (const sw of prefixSwitches) {
    const req = switches.get(sw.id);
    if (!req || Number(req.timeMs) !== Number(sw.startMs)) return false;
  }
  return true;
}

function resolveActionEffectSafeInfo(propAction) {
  if (!propAction || propAction.type === 'switch' || propAction.type === 'kiboEvent') return null;
  const charId = normalizeHeroNumericId(propAction.actorCharacterId ?? propAction.actorId);
  const skillId = Number(propAction.inputSkillId ?? propAction.skillId);
  if (!Number.isSafeInteger(charId) || !Number.isSafeInteger(skillId)) return null;
  const entry = lookupCnStaticHandoffEntry({
    sourceSnapshotId: propAction.sourceSnapshotId ?? props.report?.identity?.sourceSnapshotId,
    characterId: charId,
    skillId,
    controlId: propAction.mainLifecycle?.controlId != null ? Number(propAction.mainLifecycle.controlId) : undefined,
    formIndex: propAction.mainLifecycle?.formIndex ?? 0,
    actionKind: propAction.inputActionKind ?? propAction.actionKind,
    sourceContext: propAction.sourceHandoffContext,
  });
  if (!entry || entry.bestCutoffDeltaMs != null) return null;
  const effectTransitions = Object.entries(entry.transitions ?? {}).filter(
    ([, t]) => Number.isFinite(t?.effectSafeDeltaMs) && Array.isArray(t?.preservedEffects) && t.preservedEffects.length > 0,
  );
  if (!effectTransitions.length) return null;

  const actorId = `actor-${charId}`;
  const semantic = (props.actions ?? [])
    .filter(a => a && !a.sourceTriggeredFragment && !a.derivedReadonly && !a.nativePetAi && a.type !== 'kiboEvent')
    .slice()
    .sort((a, b) => Number(a.startMs ?? 0) - Number(b.startMs ?? 0));

  const propStartMs = Number(propAction.startMs ?? 0);
  let nextAction = null;
  for (const candidate of semantic) {
    if (candidate.id === propAction.id || Number(candidate.startMs ?? 0) <= propStartMs) continue;
    if (candidate.type === 'switch') {
      const targetCharId = normalizeHeroNumericId(candidate.targetCharacterId ?? candidate.targetActorId);
      if (targetCharId != null && targetCharId !== charId) {
        nextAction = candidate;
      }
      break;
    }
    const candCharId = normalizeHeroNumericId(candidate.actorCharacterId ?? candidate.actorId);
    if (candCharId === charId) {
      nextAction = candidate;
      break;
    }
  }

  if (!nextAction) {
    return { mode: 'category-only' };
  }

  let nextSpec = null;
  if (nextAction.type === 'switch') {
    const targetCharId = normalizeHeroNumericId(nextAction.targetCharacterId ?? nextAction.targetActorId);
    if (targetCharId != null && targetCharId !== charId) {
      nextSpec = {
        actorId,
        inputType: 'switch',
        targetActorId: `actor-${targetCharId}`,
        gesture: 'command',
        heldSinceMs: null,
      };
    }
  } else {
    const nextKind = nextAction.inputActionKind ?? nextAction.actionKind;
    const inputType = EFFECT_SAFE_INPUT_TYPES[nextKind];
    const nextSkillId = Number(nextAction.inputSkillId ?? nextAction.skillId);
    if (inputType && Number.isSafeInteger(nextSkillId)) {
      nextSpec = {
        actorId,
        inputType,
        skillId: nextSkillId,
        gesture: 'tap',
        heldSinceMs: null,
      };
    }
  }
  if (!nextSpec) {
    return { mode: 'unverified-successor' };
  }

  const prefixActions = semantic.filter(a => Number(a.startMs ?? 0) <= propStartMs);
  const reportCoversPrefix = reportMatchesActionPrefix(props.report, prefixActions, propStartMs, props.stale);
  const guide = resolveCnStaticHandoffGuide({
    sourceSnapshotId: propAction.sourceSnapshotId ?? props.report?.identity?.sourceSnapshotId,
    actions: prefixActions,
    projectedActions: prefixActions,
    report: reportCoversPrefix ? props.report : null,
    baseline: props.baseline,
    baselinesByCharacter: props.baselinesByCharacter,
    actorId,
    handoffQuery: { actorId, actionId: propAction.id, next: nextSpec },
    prefixKey: 'static-catalog',
    observationMs: Number.isFinite(props.report?.observationEndMs) ? props.report.observationEndMs : 30000,
  });

  if (!hasCnVerifiedEffectSafe(guide)) {
    return { mode: 'unverified-successor' };
  }

  const effectSafeAtMs = guide.effectSafe.inputAtMs;
  const deltaMs = effectSafeAtMs - propStartMs;
  const nextStartMs = Number(nextAction.startMs ?? 0);
  const nextName = nextAction.timelineName || nextAction.name || (nextAction.type === 'switch' ? '切人' : '后继动作');
  return {
    mode: 'verified-successor',
    effectSafeAtMs,
    deltaMs,
    nextStartMs,
    nextName,
    satisfied: nextStartMs >= effectSafeAtMs,
    preservedSummary: formatCnHandoffPreservedEffectsSummary(guide),
  };
}

function buildActionEffectSafeNotice(effectSafeInfo) {
  if (!effectSafeInfo) return null;
  if (effectSafeInfo.mode === 'verified-successor') {
    const deltaLabel = `+${(effectSafeInfo.deltaMs / 1000).toFixed(2)}s`;
    if (effectSafeInfo.satisfied) {
      return {
        kind: 'effect-safe',
        title: '保效果最佳衔接',
        summaryLine: `当前动作为效果／资源型技能（不以伤害段数判伤），后继「${effectSafeInfo.nextName}」（${formatSeconds(effectSafeInfo.nextStartMs)}）已满足纯两动作保效果衔接时点 ${formatSeconds(effectSafeInfo.effectSafeAtMs)}（${deltaLabel}）。`,
        guidanceLine: effectSafeInfo.preservedSummary
          ? `${effectSafeInfo.preservedSummary}（仅表动作衔接关系，实际释放仍以能量、冷却与完整结算为准）`
          : '仅表动作衔接关系，实际释放仍以能量、冷却与完整结算为准。',
      };
    }
    return {
      kind: 'effect-safe',
      title: '保效果最佳衔接 · 早于保效果时点',
      summaryLine: `当前动作为效果／资源型技能（不以伤害段数判伤），后继「${effectSafeInfo.nextName}」（${formatSeconds(effectSafeInfo.nextStartMs)}）早于纯两动作保效果衔接时点 ${formatSeconds(effectSafeInfo.effectSafeAtMs)}（${deltaLabel}），可能丢失核心效果。`,
      guidanceLine: `可将「${effectSafeInfo.nextName}」移至 ${formatSeconds(effectSafeInfo.effectSafeAtMs)} 后以保留核心效果（仅表动作衔接关系，实际释放仍以能量、冷却与完整结算为准）。`,
    };
  }
  if (effectSafeInfo.mode === 'unverified-successor') {
    return {
      kind: 'effect-safe',
      title: '保效果最佳衔接',
      summaryLine: '当前动作为效果／资源型技能（不以伤害段数判伤），当前动作形态与后继组合的保效果衔接时点未获核验，不借用其他后继或配队见证。',
      guidanceLine: '可在时间轴拖动后继以衔接标尺查看已核验保效果时点；实际释放条件仍以能量、冷却与完整结算为准。',
    };
  }
  return {
    kind: 'effect-safe',
    title: '保效果最佳衔接',
    summaryLine: '当前动作为效果／资源型技能（不以伤害段数判伤），保效果衔接时点取决于当前动作形态与具体后继动作，与能量／冷却释放条件独立。',
    guidanceLine: '拖入或拖动后续动作时，可在时间轴衔接标尺查看该后继对应的已核验保效果时点；实际释放条件以冷却条、能量曲线与完整结算为准。',
  };
}

const selectedActionDiagnostic = computed(() => {
  const aid = actionSummary.value?.actionId ?? effectiveActionId.value;
  if (aid == null || aid === '') return null;
  const propAction = (props.actions ?? []).find(a => a.id === aid) ?? null;
  const rootId = propAction?.sourceInputActionId ?? aid;
  const lookup = props.actionDiagnosticsById;
  if (lookup instanceof Map) {
    const found = lookup.get(aid) ?? lookup.get(rootId) ?? null;
    if (found) return found;
  } else if (lookup && typeof lookup === 'object') {
    const found = lookup[aid] ?? lookup[rootId] ?? null;
    if (found) return found;
  }
  const overlayList = Array.isArray(props.editOverlay?.diagnostics) ? props.editOverlay.diagnostics : [];
  return overlayList.find(d => d?.rootActionId === aid || d?.rootActionId === rootId) ?? null;
});

const selectedActionDiagnosticView = computed(() => {
  const diag = selectedActionDiagnostic.value;
  if (!diag) return null;
  const relatedIds = Array.isArray(diag.relatedActionIds) ? diag.relatedActionIds : [];
  const relatedActions = relatedIds
    .filter(id => id != null && id !== '' && id !== diag.rootActionId)
    .map(id => {
      const meta = resolveActionMeta(id, null);
      return {
        id,
        name: meta?.name || '关联动作',
        startMs: meta?.startMs ?? 0,
      };
    });
  const formatted = formatCnActionDiagnosticText(diag, {
    relatedActionNames: relatedActions.map(rel => rel.name),
  });
  return {
    severity: diag.severity === 'uncertain' ? 'uncertain' : 'rejected',
    code: diag.code ?? 'rejected-action',
    severityLabel: formatted.severityLabel,
    title: formatted.title,
    detail: formatted.detail,
    summary: formatted.summary,
    relatedActions,
  };
});

const partialDiagnosticsList = computed(() => {
  const list = Array.isArray(props.editOverlay?.diagnostics) ? props.editOverlay.diagnostics : [];
  return list
    .filter(d => d?.rootActionId)
    .map(diag => {
      const relatedActionNames = (Array.isArray(diag.relatedActionIds) ? diag.relatedActionIds : [])
        .filter(id => id != null && id !== '' && id !== diag.rootActionId)
        .map(id => resolveActionMeta(id, null)?.name)
        .filter(Boolean);
      const formatted = formatCnActionDiagnosticText(diag, { relatedActionNames });
      const meta = resolveActionMeta(diag.rootActionId, null);
      return {
        rootActionId: diag.rootActionId,
        severity: diag.severity === 'uncertain' ? 'uncertain' : 'rejected',
        code: diag.code ?? 'rejected-action',
        severityLabel: formatted.severityLabel,
        summary: formatted.summary,
        actionName: meta?.name || '动作',
        timeMs: diag.timeMs ?? meta?.startMs ?? null,
      };
    });
});

const actionCompletionNotice = computed(() => {
  const summary = actionSummary.value;
  const aid = summary?.actionId;
  if (aid == null || aid === '') return null;
  const propAction = (props.actions ?? []).find(a => a.id === aid) ?? null;
  if (propAction?.timingWarning && /(?:能量不足|资源不足|SP|冷却)/iu.test(String(propAction.timingWarning))) {
    return {
      kind: 'blocked',
      title: '资源不足 · 当前无法执行或衔接',
      summaryLine: String(propAction.timingWarning),
      guidanceLine: '请调整初始能量、前置回能动作或延后施放时点。',
    };
  }
  const fromPropAction = propAction?.completion ?? null;
  const fromReportAction = (props.report?.actions ?? []).find(a => a.id === aid)?.completion ?? null;
  const fromReportList = (props.report?.actionCompletions ?? []).find(c => c.actionId === aid) ?? null;
  const effectSafeInfo = resolveActionEffectSafeInfo(propAction);
  const isUnverifiedCompound = Boolean(
    propAction &&
    !effectSafeInfo &&
    (propAction.handoffVerification === 'unverified-derived-handoff' ||
      (propAction.provisionalDerived && propAction.optimalDisplayCutoffMs == null && Number.isFinite(propAction.optimalDisplayNaturalDurationMs)))
  );
  if (!fromPropAction && !fromReportAction && !fromReportList) {
    if (effectSafeInfo) {
      return buildActionEffectSafeNotice(effectSafeInfo);
    }
    if (isUnverifiedCompound) {
      return {
        kind: 'unverified-handoff',
        title: '自然结束 · 保伤待核',
        summaryLine: '当前复合／派生形态暂无已核验的提前保伤截点，时间轴按自然收招展示，不吸附未证 20ms 落点。',
        guidanceLine: '',
      };
    }
    return null;
  }
  const c = {
    ...(fromPropAction ?? {}),
    ...(fromReportAction ?? {}),
    ...(fromReportList ?? {}),
  };

  const lifecycles = Array.isArray(props.report?.mainSkillLifecycles) ? props.report.mainSkillLifecycles : [];
  const triggeredGroups = Array.isArray(props.report?.triggeredSkillGroups) ? props.report.triggeredSkillGroups : [];
  const semanticGroup = triggeredGroups.find(g => g?.actionId === aid) ?? null;
  const directLife = lifecycles.find(l => l?.actionId === aid) ?? null;
  const finalLife = semanticGroup?.finalActionId
    ? (lifecycles.find(l => l?.actionId === semanticGroup.finalActionId) ?? directLife)
    : directLife;
  const resolvedTermination = semanticGroup?.termination ?? finalLife?.termination ?? directLife?.termination ?? null;
  const lifecycleStopMs = Number.isFinite(semanticGroup?.stoppedAtMs)
    ? semanticGroup.stoppedAtMs
    : (Number.isFinite(finalLife?.stoppedAtMs)
      ? finalLife.stoppedAtMs
      : (Number.isFinite(directLife?.stoppedAtMs) ? directLife.stoppedAtMs : null));

  const observed = Number.isFinite(c.observedHitCount) ? Math.max(0, Math.trunc(c.observedHitCount)) : null;
  const expected = Number.isFinite(c.expectedHitCount) ? Math.max(0, Math.trunc(c.expectedHitCount)) : null;
  const confirmedMissing = Number.isFinite(c.confirmedMissingCount)
    ? Math.max(0, Math.trunc(c.confirmedMissingCount))
    : (c.status === 'damage-interrupted'
      ? (Number.isFinite(c.missingHitCount)
        ? Math.max(0, Math.trunc(c.missingHitCount))
        : (Array.isArray(c.missingHitKeys) && c.missingHitKeys.length > 0 ? c.missingHitKeys.length : null))
      : (COMPLETE_COMPLETION_STATUSES.has(c.status) ? 0 : null));
  const shiftedHits = Number.isFinite(c.shiftedHitCount) ? Math.max(0, Math.trunc(c.shiftedHitCount)) : 0;

  if ((confirmedMissing != null && confirmedMissing > 0) || (c.status === 'damage-interrupted' && confirmedMissing == null)) {
    const title = confirmedMissing != null && confirmedMissing > 0
      ? `! 提前打断 · 确认丢失 ${confirmedMissing} 段伤害`
      : '! 提前打断 · 伤害未打完';
    const summaryParts = [];
    if (observed != null && expected != null) {
      summaryParts.push(`实际结算 ${observed}/${expected} 段`);
    } else if (observed != null) {
      summaryParts.push(`实际结算 ${observed} 段`);
    }
    const stopMs = Number.isFinite(c.stoppedAtMs)
      ? c.stoppedAtMs
      : (Number.isFinite(c.interruptedAtMs)
        ? c.interruptedAtMs
        : (INTERRUPTED_TERMINATIONS.has(resolvedTermination) && lifecycleStopMs != null ? lifecycleStopMs : null));

    let interrupterId = c.interruptedByActionId != null && c.interruptedByActionId !== ''
      ? c.interruptedByActionId
      : null;
    let interrupterSkillId = null;

    if (!interrupterId && resolvedTermination === 'source-input-interruption' && stopMs != null) {
      const stopLife = finalLife ?? directLife;
      const stopPath = Array.isArray(stopLife?.stopSourceSequencePath) ? stopLife.stopSourceSequencePath : null;
      const actorId = stopLife?.actorId ?? null;
      if (actorId && stopPath && stopPath.length > 0) {
        const ownIds = new Set([
          aid,
          ...(semanticGroup?.sourceActionIds ?? []),
          ...(semanticGroup?.occupancyActionIds ?? []),
        ]);
        const sameTickSuccessors = lifecycles.filter(candidate => (
          candidate &&
          candidate.actionId != null &&
          !ownIds.has(candidate.actionId) &&
          candidate.actorId === actorId &&
          Number.isFinite(candidate.startedAtMs) &&
          candidate.startedAtMs === stopMs &&
          Array.isArray(candidate.startSourceSequencePath) &&
          candidate.startSourceSequencePath.length > 0 &&
          candidate.startSourceSequencePath[0] === stopPath[0] &&
          compareSourceSequencePaths(candidate.startSourceSequencePath, stopPath) > 0
        ));
        if (sameTickSuccessors.length === 1) {
          interrupterId = sameTickSuccessors[0].actionId;
          interrupterSkillId = sameTickSuccessors[0].skillId ?? null;
        }
      }
    }

    const interrupterName = interrupterId && (actionExistsInCurrentReport(interrupterId) || interrupterSkillId != null)
      ? resolveActionName(interrupterId, interrupterSkillId)
      : '';
    if (interrupterName && stopMs != null) {
      summaryParts.push(`于 ${formatSeconds(stopMs)} 被「${interrupterName}」打断`);
    } else if (interrupterName) {
      summaryParts.push(`被「${interrupterName}」打断`);
    } else if (stopMs != null) {
      summaryParts.push(`于 ${formatSeconds(stopMs)} 提前中止`);
    }
    const guidanceLine = Number.isFinite(c.safeInputAtMs)
      ? `完整保伤需将后招移至 ${formatSeconds(c.safeInputAtMs)} 后`
      : '完整保伤时点待确认';
    return {
      kind: 'interrupted',
      title,
      summaryLine: summaryParts.join(' · '),
      guidanceLine,
    };
  }

  if (
    COMPLETE_COMPLETION_STATUSES.has(c.status) &&
    confirmedMissing === 0 &&
    shiftedHits > 0 &&
    (expected == null || observed == null || observed >= expected)
  ) {
    const ratioText = observed != null && expected != null ? ` ${observed}/${expected} 段` : '';
    return {
      kind: 'shifted-complete',
      title: `已完整结算${ratioText}（其中 ${shiftedHits} 段受后续停表/动作顺延，未丢失伤害）`,
      summaryLine: '',
      guidanceLine: '',
    };
  }

  if (effectSafeInfo) {
    return buildActionEffectSafeNotice(effectSafeInfo);
  }

  if (isUnverifiedCompound) {
    return {
      kind: 'unverified-handoff',
      title: '自然结束 · 保伤待核',
      summaryLine: '当前复合／派生形态暂无已核验的提前保伤截点，时间轴按自然收招展示，不吸附未证 20ms 落点。',
      guidanceLine: '',
    };
  }

  return null;
});

const actionCompletionCardClass = computed(() => {
  const kind = actionCompletionNotice.value?.kind;
  if (kind === 'interrupted' || kind === 'blocked') return 'is-interrupted';
  if (kind === 'effect-safe') return 'is-effect-safe';
  return 'is-shifted';
});

const selectedActionTacticalNotice = computed(() => {
  const summary = actionSummary.value;
  if (!summary) return null;
  if (summary.perfectParryMeta) {
    return {
      kind: 'perfect-parry',
      title: summary.perfectParryMeta.title,
      text: summary.perfectParryMeta.noticeText,
    };
  }
  if (summary.dodgeAttackMeta) {
    return {
      kind: 'dodge-attack',
      title: '闪A · 闪避派生普攻',
      text: summary.dodgeAttackMeta.detailNote,
    };
  }
  return null;
});

const actionPostKillNotice = computed(() => {
  const summary = actionSummary.value;
  const lethal = resolvedFirstLethal.value;
  if (!summary || !lethal || !Number.isFinite(lethal.elapsedMs)) return null;
  const killElapsedMs = lethal.elapsedMs;
  const hits = summary.hits ?? [];
  const hasPostKillHit = hits.some(
    hit => Number.isFinite(hit.timeMs) && hit.timeMs > killElapsedMs
  );
  const allPostKill = Boolean(
    (hits.length > 0 && hits.every(hit => Number.isFinite(hit.timeMs) && hit.timeMs > killElapsedMs)) ||
    (Number(summary.totalDamage ?? 0) === 0 && Number.isFinite(summary.startMs) && summary.startMs >= killElapsedMs)
  );
  if (!hasPostKillHit && !allPostKill) return null;
  const displayMs = props.clockBasis === 'campaign' && Number.isFinite(lethal.campaignMs)
    ? lethal.campaignMs
    : killElapsedMs;
  return {
    killTimeText: `${(displayMs / 1000).toFixed(3)}s`,
    allPostKill,
    message: `目标已于 ${(displayMs / 1000).toFixed(3)}s 击杀，击杀后命中实扣为 0`,
  };
});

const INTERNAL_CONTROL_OVERLAY_RE = /(?:打断优先级|免疫控制|无敌状态|免疫伤害|霸体免疫|霸体|受击硬直)/u;
const showInternalActionEffects = ref(false);

function isInterruptPriorityOnly(bar) {
  const text = `${bar?.label ?? ''} ${bar?.effectSummary ?? ''}`.trim();
  if (!/打断优先级/u.test(text)) return false;
  const summary = String(bar?.effectSummary ?? '').trim();
  if (!summary) return true;
  const segments = summary.split(/[·|]/u).map(s => s.trim()).filter(Boolean);
  return segments.length > 0 && segments.every(seg => /打断优先级|无直接属性修正/u.test(seg));
}

function isInternalControlOverlay(bar) {
  if (!bar) return false;
  if (bar.isInternalControl === true) return true;
  if (isInterruptPriorityOnly(bar)) return true;
  if (bar.hasDirectAttributeModifiers === true) return false;
  const text = `${bar.label ?? ''} ${bar.effectSummary ?? ''}`;
  if (!INTERNAL_CONTROL_OVERLAY_RE.test(text)) return false;
  if (bar.hasDirectAttributeModifiers === false) return true;
  const summary = String(bar.effectSummary ?? '').trim();
  return !summary || summary.includes('无直接属性修正') || summary === String(bar.label ?? '').trim();
}

function dedupeActionOverlayPills(items) {
  const bySemanticKey = new Map();
  const ordered = [];
  for (const item of items) {
    const semKey = `${item.kind}|${item.subKind}|${item.semanticLabel}`;
    const existing = bySemanticKey.get(semKey);
    if (existing) {
      existing.count += 1;
    } else {
      const entry = { ...item, count: 1 };
      bySemanticKey.set(semKey, entry);
      ordered.push(entry);
    }
  }
  return ordered;
}

const actionLinkedEffects = computed(() => {
  const aid = actionSummary.value?.actionId;
  if (aid == null) {
    return { hasAny: false, resourceRows: [], primaryPills: [], internalPills: [], internalTotalCount: 0 };
  }

  let toughnessSum = 0;
  let hasToughness = false;
  const spByEntity = new Map();
  for (const d of props.report?.deltas ?? []) {
    if (d.actionId !== aid || !Number.isFinite(d.delta)) continue;
    if (d.trackKey === 'enemyToughnessDamage') {
      toughnessSum += d.delta;
      hasToughness = true;
    } else if (d.trackKey === 'selfEnergyChange' || d.trackKey === 'kiboSpChange' || d.trackKey === 'petEnergyChange') {
      const petInst = d.sourceIdentity?.nativePetInstanceId;
      const entityKey = petInst ?? (d.trackKey !== 'selfEnergyChange' ? `kibo:${d.actorId}` : (d.energyOwnerActorId ?? d.actorId ?? 'unknown'));
      spByEntity.set(entityKey, (spByEntity.get(entityKey) ?? 0) + d.delta);
    }
  }

  const resourceRows = [];
  if (hasToughness && toughnessSum !== 0) {
    const absTough = Math.round(Math.abs(toughnessSum));
    resourceRows.push({ label: '敌方削韧', valueText: `${formatInt(absTough)}` });
  }
  for (const [entityKey, spDelta] of spByEntity.entries()) {
    if (spDelta === 0) continue;
    const isKibo = String(entityKey).startsWith('pet:') || String(entityKey).startsWith('kibo:');
    const name = resolveActorName(entityKey);
    const sign = spDelta > 0 ? '+' : '';
    resourceRows.push({
      label: `${name}${isKibo ? ' 奇波SP' : ' SP'}`,
      valueText: `${sign}${formatInt(Math.round(spDelta))}`,
    });
  }

  const primaryRaw = [];
  const internalRaw = [];
  const overlays = props.report?.timelineOverlays;
  for (const bar of overlays?.buffBars ?? []) {
    if (bar.actionId !== aid) continue;
    const isStanceBar = Boolean(bar.isStance);
    const item = {
      key: `buff:${bar.id}`,
      kind: 'buff',
      id: bar.id,
      subKind: isStanceBar ? '形态' : '增益',
      badgeClass: isStanceBar ? 'is-stance' : 'is-buff',
      label: bar.label,
      semanticLabel: bar.hasDirectAttributeModifiers ? `${bar.label}|${bar.effectSummary ?? ''}` : bar.label,
      data: bar,
    };
    if (!isStanceBar && isInternalControlOverlay(bar)) internalRaw.push(item);
    else primaryRaw.push(item);
  }
  for (const deb of overlays?.enemyDebuffs ?? []) {
    if (deb.actionId !== aid) continue;
    const item = {
      key: `debuff:${deb.id}`,
      kind: 'buff',
      id: deb.id,
      subKind: '减益',
      badgeClass: 'is-debuff',
      label: deb.label,
      semanticLabel: deb.hasDirectAttributeModifiers ? `${deb.label}|${deb.effectSummary ?? ''}` : deb.label,
      data: deb,
    };
    if (isInternalControlOverlay(deb)) internalRaw.push(item);
    else primaryRaw.push(item);
  }
  for (const track of overlays?.markTracks ?? []) {
    for (const seg of track.segments ?? []) {
      const matched = seg.actionId === aid ||
        seg.consumeActionId === aid ||
        (track.events ?? []).some(ev => ev.actionId === aid && ev.timeMs === seg.startMs);
      if (!matched) continue;
      const markLabel = `${markDisplayName(seg.element, seg.elementId ?? track.elementId)}印记 ×${seg.stacks}`;
      primaryRaw.push({
        key: `mark:${seg.id}`,
        kind: 'mark',
        id: seg.id,
        subKind: '印记',
        badgeClass: 'is-mark',
        label: markLabel,
        semanticLabel: markLabel,
        data: seg,
      });
    }
  }

  const primaryPills = dedupeActionOverlayPills(primaryRaw);
  const internalPills = dedupeActionOverlayPills(internalRaw);

  return {
    hasAny: resourceRows.length > 0 || primaryPills.length > 0 || internalPills.length > 0,
    resourceRows,
    primaryPills,
    internalPills,
    internalTotalCount: internalRaw.length,
  };
});

watch(
  () => actionSummary.value?.actionId,
  () => {
    showInternalActionEffects.value = false;
  },
);

const traceFoldOpen = ref(props.focusItem?.kind === 'hit');
watch(
  () => (
    props.focusItem?.kind === 'hit'
      ? `hit:${props.focusItem.id}`
      : `other:${props.focusItem?.kind ?? ''}:${props.focusItem?.id ?? ''}:${props.selectedActionId ?? ''}`
  ),
  (nextKey, prevKey) => {
    if (props.focusItem?.kind === 'hit') {
      traceFoldOpen.value = true;
    } else if (nextKey !== prevKey) {
      traceFoldOpen.value = false;
    }
  },
);
function onTraceFoldToggle(event) {
  traceFoldOpen.value = Boolean(event?.target?.open);
}

const selectedHit = computed(() => {
  const hits = actionSummary.value?.hits ?? [];
  if (!hits.length) return null;
  if (props.focusItem?.kind === 'hit') {
    return hits.find(h => h.hitKey === props.focusItem.id) ?? hits[0];
  }
  return hits[0];
});

const selectedHitIndex = computed(() => {
  const hits = actionSummary.value?.hits ?? [];
  return Math.max(0, hits.findIndex(h => h.hitKey === selectedHit.value?.hitKey));
});

const selectedHitAttribution = computed(() => {
  const hitKey = selectedHit.value?.hitKey;
  if (!hitKey) return null;
  return (props.report?.damageAttribution?.hits ?? []).find(h => h.hitKey === hitKey) ?? null;
});

const attributionSplit = computed(() => {
  const attr = props.report?.damageAttribution;
  if (!attr || !actionSummary.value) {
    return { available: false, selfDamage: null, external: [] };
  }
  if (props.focusItem?.kind === 'hit' && selectedHitAttribution.value) {
    const h = selectedHitAttribution.value;
    return {
      available: true,
      selfDamage: h.self,
      external: (h.ext ?? []).map(e => ({
        providerKey: e.providerKey,
        label: e.effectId ?? e.origin,
        value: e.value,
      })),
    };
  }
  const byAct = aggregateByActionForSemanticId(attr.byAction, actionSummary.value.actionId);
  if (byAct) {
    return {
      available: true,
      selfDamage: byAct.selfTotal,
      external: byAct.extByProvider ?? [],
    };
  }
  return { available: false, selfDamage: null, external: [] };
});

const linkedBuffAttribution = computed(() => {
  const bar = focusedBuff.value;
  const providers = props.report?.damageAttribution?.byProvider ?? [];
  if (!bar || !providers.length) return [];
  const effectiveKey = focusedBuffEffectiveProvider.value?.providerKey ?? bar.providerKey;
  const p = providers.find(row => row.providerKey === effectiveKey);
  if (!p) return [];
  const rows = [];
  for (const out of p.outgoing ?? []) {
    for (const item of out.items ?? []) {
      if (bar.effectId && item.effectId && item.effectId !== bar.effectId && item.origin !== 'kibo-passive') continue;
      rows.push({
        label: item.label ?? item.effectId,
        toHeroName: resolveActorName(out.toHeroId),
        value: item.value,
      });
    }
  }
  return rows;
});

const linkedMarkAttribution = computed(() => {
  const seg = focusedMark.value?.segment;
  const providers = props.report?.damageAttribution?.byProvider ?? [];
  if (!seg || !providers.length) return [];
  const key = seg.providerKey ?? (seg.applierActorId ? `hero:${normalizeHeroNumericId(seg.applierActorId)}` : null);
  const p = providers.find(row => row.providerKey === key);
  if (!p) return [];
  const rows = [];
  for (const out of p.outgoing ?? []) {
    for (const item of out.items ?? []) {
      if (item.origin !== 'mark') continue;
      rows.push({
        label: item.label ?? '元素印记',
        toHeroName: resolveActorName(out.toHeroId),
        value: item.value,
      });
    }
  }
  return rows;
});

const topSkills = computed(() => {
  const byAction = props.report?.damageAttribution?.byAction;
  if (!Array.isArray(byAction) || !byAction.length) return [];
  const attrHitByAction = new Map();
  for (const h of props.report.damageAttribution?.hits ?? []) {
    if (!attrHitByAction.has(h.actionId)) attrHitByAction.set(h.actionId, h.hitKey);
  }
  const snapByHit = new Map(hpSnapshots.value.map(s => [s.hitKey, s]));
  const rootByMember = new Map();
  for (const group of props.report?.triggeredSkillGroups ?? []) {
    if (!group?.actionId) continue;
    for (const memberId of group.sourceActionIds ?? []) {
      if (memberId != null && memberId !== group.actionId) {
        rootByMember.set(memberId, group.actionId);
      }
    }
  }
  const groupedByRoot = new Map();
  for (const a of byAction) {
    if (!Number.isFinite(a?.total) || a.total <= 0) continue;
    const mappedId = a.actionId != null ? (rootByMember.get(a.actionId) ?? a.actionId) : null;
    const key = mappedId ?? 'autonomous';
    const sampleSnap = snapByHit.get(attrHitByAction.get(a.actionId));
    const prev = groupedByRoot.get(key);
    if (prev) {
      prev.total += a.total;
      if (!prev.sampleSnap && sampleSnap) prev.sampleSnap = sampleSnap;
    } else {
      groupedByRoot.set(key, { actionId: mappedId, total: a.total, sampleSnap });
    }
  }
  const rows = [...groupedByRoot.values()].map(a => {
    const sampleSnap = a.sampleSnap;
    const meta = a.actionId != null
      ? resolveActionMeta(a.actionId, sampleSnap?.skillId)
      : {
          name: '奇波 / 独立衍生',
          actorId: sampleSnap?.sourceIdentity?.nativePetInstanceId ?? sampleSnap?.actorId ?? null,
          startMs: sampleSnap?.timeMs ?? 0,
        };
    return {
      key: a.actionId ?? 'autonomous',
      actionId: a.actionId ?? null,
      name: meta.name,
      actorName: resolveActorName(meta.actorId ?? sampleSnap?.actorId),
      damage: a.total,
      firstMs: sampleSnap?.timeMs ?? meta.startMs ?? 0,
    };
  });
  const sorted = rows.sort((a, b) => b.damage - a.damage).slice(0, 6);
  const maxDmg = sorted[0]?.damage ?? 0;
  const total = totalTeamDamage.value;
  return sorted.map(r => ({
    ...r,
    sharePct: Number.isFinite(total) && total > 0 ? (r.damage / total) * 100 : null,
    barPct: maxDmg > 0 ? (r.damage / maxDmg) * 100 : 0,
  }));
});

const statusSummary = computed(() => {
  const breakWins = props.report?.resourceCurves?.toughness?.breakWindows ?? [];
  const transitions = props.report?.targetWeakBreak?.transitions?.filter(t => t.to === 'breaking') ?? [];
  const firstBreakMs = breakWins[0]?.startMs ?? transitions[0]?.timeMs ?? null;
  const breakCount = Math.max(breakWins.length, transitions.length);
  const breakText = breakCount > 0 && firstBreakMs != null
    ? `${breakCount} 次（首破 ${formatSeconds(firstBreakMs)}）`
    : '未进入破韧';

  const spFullTimes = [];
  for (const series of props.report?.resourceCurves?.sp?.series ?? []) {
    const fullPt = (series.points ?? []).find(p => p.value >= 100);
    if (fullPt) spFullTimes.push(`${resolveActorName(series.actorId)} ${formatSeconds(fullPt.timeMs)}`);
  }
  const fullSpText = spFullTimes.length ? spFullTimes.slice(0, 2).join(' · ') : '未满 100';

  const unhandledCount = Object.values(props.report?.unhandled ?? {})
    .reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);

  return { breakText, fullSpText, unhandledCount };
});

function recipientLabel(bar) {
  if (bar.targetKind === 'enemy') {
    return props.report?.targetEnemyPreset?.name ?? props.report?.targetEnemyPreset?.enemyName ?? '敌方目标';
  }
  if (bar.targetKind === 'kibo') return resolvePetName(bar.targetId, bar.petId);
  return resolveActorName(bar.targetId ?? bar.ownerActorId);
}

function jumpToAction(actionId, skillId) {
  if (!actionId) return;
  emit('select-action', actionId);
  emit('update:focusItem', { kind: 'action', id: actionId });
}

function focusLinkedOverlay(pill) {
  if (!pill) return;
  emit('update:focusItem', { kind: pill.kind, id: pill.id, data: pill.data });
}

function endReasonLabel(reason, bar = null) {
  const resolved = resolveCnBuffEndReason(bar, {
    reason,
    allBars: props.report?.timelineOverlays?.buffBars ?? [],
    report: props.report,
    actions: props.actions,
  });
  if (resolved.kind === 'reapplied' || resolved.kind === 'consumed-brave-spear' || resolved.kind === 'expiry' || resolved.kind === 'remove') {
    return resolved.label;
  }
  return ({ end: '观察截止', 'observation-end': '观察截止' })[reason] ?? '观察记录';
}

function stanceEndReasonLabel(reason, bar = null) {
  const resolved = resolveCnBuffEndReason(bar, {
    reason,
    allBars: props.report?.timelineOverlays?.buffBars ?? [],
    report: props.report,
    actions: props.actions,
  });
  if (resolved.kind === 'reapplied' || resolved.kind === 'consumed-brave-spear' || resolved.kind === 'expiry') {
    return resolved.label;
  }
  if (resolved.kind === 'remove') {
    return Number(bar?.elementId) === 109002157 ? '提前清除' : '被清除/重挂';
  }
  return ({
    'observation-end': '持续至轴末',
    end: '持续至轴末',
  })[reason] ?? '观察记录';
}

function markDisplayName(element, elementId) {
  if (element && CN_MARK_LABELS[element]) return CN_MARK_LABELS[element];
  return ({ 150: '火', 250: '雷', 350: '冰', 450: '暗', 550: '木', 650: '地', 750: '风', 850: '水', 950: '光' })[elementId] ?? '元素';
}

function markEndLabel(seg) {
  if (seg.endKind === 'consume') return `消耗 −${seg.consumedStacks ?? 0}`;
  if (seg.endKind === 'expiry') return '自然期满';
  return '状态变更';
}

const highlightedActionHitKey = computed(() => {
  const summary = actionSummary.value;
  if (!summary?.hits?.length) return null;
  const remembered = summary.actionId != null ? lastActionHitByActionId.value.get(summary.actionId) : null;
  if (remembered && summary.hits.some(h => h.hitKey === remembered)) return remembered;
  return summary.hits[0].hitKey;
});

function formatTimePrecise(ms) {
  if (!Number.isFinite(Number(ms))) return '—';
  return `${(Number(ms) / 1000).toFixed(3)}s`;
}

const HIT_MODE_LABELS = {
  direct: '直伤',
  overdrive: '超限',
  real: '真伤',
  other: '未归类',
};

const HIT_MODE_COLORS = {
  direct: 'var(--sec01)',
  overdrive: 'var(--cn-special)',
  real: 'var(--warn)',
  other: 'var(--muted)',
};

const BRANCH_ELEMENT_SHORT = {
  fire: '火', wind: '风', earth: '地', wood: '木', ice: '冰',
  water: '水', thunder: '雷', light: '光', dark: '暗', wu: '无', physical: '物理',
};

const HIT_ELEMENT_COLORS = {
  wind: 'var(--el-wind)',
  light: 'var(--el-light)',
  fire: 'var(--el-fire)',
  water: 'var(--el-water)',
  wood: 'var(--el-wood)',
  thunder: 'var(--el-thunder)',
  ice: 'var(--el-ice)',
  earth: 'var(--el-earth)',
  dark: 'var(--el-dark)',
  physical: 'var(--env)',
  wu: 'var(--el-wu)',
  unknown: 'var(--muted)',
};

function hitModeBadge(hit) {
  const raw = hit?.damageMode;
  const key = raw === 'direct' || raw === 'overdrive' || raw === 'real' ? raw : 'other';
  const label = (typeof hit?.damageModeLabel === 'string' && hit.damageModeLabel.trim())
    ? hit.damageModeLabel.trim()
    : (HIT_MODE_LABELS[key] ?? '未归类');
  return { key, label, colorVar: HIT_MODE_COLORS[key] ?? 'var(--muted)' };
}

function hitElementBadge(hit) {
  const rawKey = hit?.elementKey ?? null;
  const key = rawKey && Object.hasOwn(HIT_ELEMENT_COLORS, rawKey) ? rawKey : 'unknown';
  const label = (typeof hit?.elementLabel === 'string' && hit.elementLabel.trim())
    ? hit.elementLabel.trim()
    : (rawKey && BRANCH_ELEMENT_SHORT[rawKey] ? BRANCH_ELEMENT_SHORT[rawKey] : '未记录');
  return { key, label, colorVar: HIT_ELEMENT_COLORS[key] ?? 'var(--muted)' };
}

function hitModeBadgeStyle(hit) {
  const c = hitModeBadge(hit).colorVar;
  return { backgroundColor: c, borderColor: c, color: 'var(--surface)' };
}

function hitElementBadgeStyle(hit) {
  const c = hitElementBadge(hit).colorVar;
  return { backgroundColor: 'var(--surface)', borderColor: c, color: c };
}

function hitDecisionLabel(hit) {
  if (hit.critDecision === 'expected' || hit.critMode === 'expected') return '期望';
  if (hit.critDecision === 'critical' || hit.critical) return '暴击';
  if (hit.critDecision === 'not-applicable') return '';
  return '常规';
}

function hitRowAriaLabel(hit, idx) {
  const modeText = hitModeBadge(hit).label;
  const elText = hitElementBadge(hit).label;
  const decision = hitDecisionLabel(hit);
  return [
    `第 ${idx + 1} 段`,
    formatTimePrecise(hit.timeMs),
    `${modeText} ${elText}`,
    decision || null,
    `实扣 ${formatInt(hit.damage)}`,
  ].filter(Boolean).join(' · ');
}

function moveActionHitFocus(nextIdx, event) {
  const list = event?.currentTarget?.closest('.detail-hit-rows');
  if (!list) return;
  const btns = [...list.querySelectorAll('.hit-row-main-btn')];
  if (nextIdx >= 0 && nextIdx < btns.length) btns[nextIdx]?.focus();
}

function selectHit(hit) {
  if (actionSummary.value?.actionId != null && hit?.hitKey) {
    lastActionHitByActionId.value.set(actionSummary.value.actionId, hit.hitKey);
  }
  const selection = hit.selection ?? {
    reportRevision: effectiveReportRevision.value,
    trackKey: 'enemyHpDamage',
    hitKey: hit.hitKey,
    targetId: hit.targetId ?? null,
    snapshotIndex: hit.snapshotIndex ?? null,
  };
  emit('update:focusItem', {
    kind: 'hit',
    id: selection.hitKey,
    data: { ...selection, selection, actionId: actionSummary.value?.actionId ?? null },
  });
}

function openHitGraphDirectly(hit, event) {
  if (actionSummary.value?.actionId != null && hit?.hitKey) {
    lastActionHitByActionId.value.set(actionSummary.value.actionId, hit.hitKey);
  }
  const selection = hit.selection ?? {
    reportRevision: effectiveReportRevision.value,
    trackKey: 'enemyHpDamage',
    hitKey: hit.hitKey,
    targetId: hit.targetId ?? null,
    snapshotIndex: hit.snapshotIndex ?? null,
  };
  emit('open-graph', {
    selection,
    origin: 'panel',
    opener: event?.currentTarget ?? null,
    nodeId: null,
  });
}

function handleLedgerSelectHit(selection) {
  if (!selection) return;
  if (focusedHitActionId.value != null && selection.hitKey) {
    lastActionHitByActionId.value.set(focusedHitActionId.value, selection.hitKey);
  }
  emit('update:focusItem', {
    kind: 'hit',
    id: selection.hitKey,
    data: { ...selection, selection, actionId: focusedHitActionId.value ?? null },
  });
}

function handleLedgerBack() {
  if (focusedHitActionId.value != null) {
    emit('update:focusItem', { kind: 'action', id: focusedHitActionId.value });
    return;
  }
  clearFocus();
}

function onSelectTopSkill(row) {
  if (row.actionId) {
    emit('select-action', row.actionId);
    emit('update:focusItem', { kind: 'action', id: row.actionId });
  }
}

function clearFocus() {
  emit('update:focusItem', null);
  emit('clear-focus');
}
</script>

<style scoped>
.cn-selection-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.detail-topbar {
  display: flex;
  justify-content: flex-start;
}

.detail-back-btn {
  min-height: 24px;
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.detail-back-btn:hover {
  border-color: var(--ink);
  color: var(--ink);
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.detail-eyebrow {
  display: block;
  font-size: 11px;
  color: var(--muted);
}

.detail-card h4,
.detail-top-header h4 {
  margin: 2px 0 0;
  font-family: var(--f-display);
  font-size: 15px;
  color: var(--ink);
}

.detail-flavor {
  font-size: 11px;
  color: var(--muted);
}

.detail-header-main {
  min-width: 0;
}

.detail-time-mono {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
  white-space: normal;
  text-align: right;
}

.detail-badge {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 11px;
  color: var(--ink);
  white-space: nowrap;
}

.detail-badge.is-focus {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.detail-sub {
  margin: 0;
  font-size: 12px;
  color: var(--body);
  line-height: 1.45;
}

.detail-summary-box {
  margin: 0;
  padding: 6px 8px;
  border-radius: var(--r-btn);
  background: var(--panel);
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink);
}

.detail-alert {
  padding: 8px;
  border: 1px solid var(--mark);
  border-radius: var(--r-btn);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-size: 12px;
}

.detail-alert p {
  margin: 4px 0 0;
}

.detail-tri-metrics {
  display: grid;
  grid-template-columns: 40% 30% 30%;
  align-items: center;
  min-height: 48px;
  margin: 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: transparent;
}

.detail-tri-metrics > .tri-cell {
  min-width: 0;
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.detail-tri-metrics > .tri-cell:first-child {
  padding-left: 0;
}

.detail-tri-metrics > .tri-cell + .tri-cell {
  border-left: 1px solid var(--line);
}

.detail-tri-metrics dt {
  font-size: 11px;
  line-height: 15px;
  color: var(--muted);
}

.detail-tri-metrics dd {
  margin: 2px 0 0;
  font-family: var(--f-mono);
  font-size: 13px;
  line-height: 18px;
  font-weight: 650;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 4px;
  border-top: 1px solid var(--line);
}

.detail-section-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.detail-hit-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.hit-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 11px;
  cursor: pointer;
}

.hit-pill.is-active {
  border-color: var(--mark);
  background: var(--wash);
}

.crit-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mark);
}

.detail-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-list-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--body);
}

.detail-trace-fold {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 12px;
}

.detail-trace-fold summary {
  cursor: pointer;
  color: var(--ink);
  font-weight: 600;
  margin-bottom: 6px;
}

.detail-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-top-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.top-skill-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.top-skill-btn {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.top-skill-btn:hover {
  border-color: var(--ink);
  background: var(--wash);
}

.top-skill-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}

.top-skill-rank {
  color: var(--muted);
  font-family: var(--f-mono);
}

.top-skill-name {
  font-weight: 600;
  color: var(--ink);
}

.top-skill-actor {
  flex: 1;
  color: var(--muted);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.top-skill-dmg {
  color: var(--ink);
}

.top-skill-pct {
  color: var(--muted);
  font-size: 11px;
}

.top-skill-bar-track {
  height: 4px;
  border-radius: 2px;
  background: var(--panel);
  overflow: hidden;
}

.top-skill-bar-fill {
  height: 100%;
  background: var(--focus);
}

.detail-status-summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.status-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
}

.status-label {
  color: var(--muted);
}

.status-item.is-warn strong {
  color: var(--warn);
}

.detail-muted {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.mono {
  font-family: var(--f-mono);
}

.is-gain {
  color: var(--ok);
}

button:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.detail-badge-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.detail-badge-group.is-right {
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.detail-badge.is-debuff {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-weight: 600;
}

.detail-badge.is-stance {
  border-color: var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
  font-weight: 700;
}

.effect-link-pill.is-stance {
  border-color: var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
}

.detail-source-evidence {
  padding: 5px 8px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 11px;
  color: var(--muted);
}

.detail-source-evidence summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--body);
}

.detail-evidence-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 8px;
  margin: 6px 0 0;
}

.detail-evidence-grid dt {
  font-size: 10px;
  color: var(--muted);
}

.detail-evidence-grid dd {
  margin: 1px 0 0;
  font-size: 11px;
  color: var(--ink);
  word-break: break-word;
}

.detail-badge.is-kibo {
  border-color: var(--kibo-1);
  background: var(--panel);
  color: var(--kibo-1);
  font-weight: 600;
}

.detail-badge.is-derived {
  border-color: var(--sec02);
  background: var(--panel);
  color: var(--sec02);
  font-weight: 600;
}

.detail-source-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
}

.source-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.source-cell.is-wide {
  grid-column: 1 / -1;
}

.source-cell dt {
  font-size: 10px;
  color: var(--muted);
}

.source-cell dd {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--ink);
  word-break: break-word;
}

.source-id-chip {
  padding: 1px 5px;
  border: 1px solid var(--line);
  border-radius: 2px;
  background: var(--surface);
  color: var(--muted);
  font-family: var(--f-mono);
  font-size: 10px;
}

.source-action-row {
  justify-content: space-between;
}

.detail-jump-btn {
  padding: 2px 7px;
  border: 1px solid var(--focus);
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--ink);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.detail-jump-btn:hover {
  background: var(--focus);
  color: var(--on-sel);
}

.detail-functional-note {
  margin: 0;
  padding: 5px 8px;
  border-left: 2px solid var(--line-strong);
  background: var(--panel);
  color: var(--muted);
  font-size: 11px;
}

.detail-resource-chips,
.detail-effect-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.resource-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
}

.effect-link-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 11px;
  cursor: pointer;
}

.effect-link-pill:hover {
  border-color: var(--focus);
  background: var(--wash);
}

.effect-link-pill.is-debuff {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}

.effect-link-pill.is-buff {
  border-color: var(--ok);
  background: var(--ok-soft);
  color: var(--ok);
}

.effect-link-pill.is-mark {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}

.pill-kind {
  font-size: 10px;
  font-weight: 700;
}

.pill-count {
  padding: 0 4px;
  border-radius: 2px;
  background: var(--wash);
  font-family: var(--f-mono);
  font-size: 10px;
  font-weight: 700;
}

.pill-arrow {
  opacity: 0.7;
}

.internal-effects-toggle {
  display: inline-flex;
  align-items: center;
  padding: 3px 7px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}

.internal-effects-toggle:hover {
  border-color: var(--ink);
  color: var(--ink);
}

.effect-link-pill.is-internal {
  border-style: dashed;
  background: var(--panel);
  color: var(--body);
  border-color: var(--line-strong);
}

.detail-completion-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 7px 9px;
  border-radius: var(--r-btn, 4px);
  font-size: 11.5px;
  line-height: 1.45;
}

.detail-completion-card.is-interrupted {
  border: 1px solid color-mix(in srgb, var(--mark) 48%, transparent);
  background: var(--mark-soft);
  color: var(--body);
}

.detail-completion-card.is-interrupted .detail-completion-title {
  color: #962729;
  font-weight: 700;
}

:global([data-theme='dark'] .cn-selection-detail .detail-completion-card.is-interrupted) {
  border-color: color-mix(in srgb, var(--mark) 55%, transparent);
  background: #3a201f;
  color: var(--ink);
}

:global([data-theme='dark'] .cn-selection-detail .detail-completion-card.is-interrupted .detail-completion-title) {
  color: #ff9f98;
}

.detail-completion-card.is-shifted {
  border: 1px solid color-mix(in srgb, var(--focus) 38%, transparent);
  background: var(--focus-soft);
  color: var(--body);
}

.detail-completion-card.is-shifted .detail-completion-title {
  color: var(--ink);
  font-weight: 600;
}

.detail-completion-card.is-effect-safe {
  border: 1px solid color-mix(in srgb, #1d4ed8 42%, transparent);
  background: color-mix(in srgb, #1d4ed8 10%, var(--surface));
  color: var(--body);
}

.detail-completion-card.is-effect-safe .detail-completion-title {
  color: #1d4ed8;
  font-weight: 700;
}

:global([data-theme='dark'] .cn-selection-detail .detail-completion-card.is-effect-safe) {
  border-color: color-mix(in srgb, #60a5fa 48%, transparent);
  background: color-mix(in srgb, #60a5fa 14%, var(--surface));
  color: var(--ink);
}

:global([data-theme='dark'] .cn-selection-detail .detail-completion-card.is-effect-safe .detail-completion-title) {
  color: #93c5fd;
}

.detail-tactical-note {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 7px 9px;
  border: 1px solid color-mix(in srgb, var(--focus) 36%, var(--line));
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
  color: var(--body);
  font-size: 11.5px;
  line-height: 1.45;
}

.detail-tactical-title {
  color: var(--ink);
  font-weight: 700;
}

.detail-tactical-line {
  margin: 0;
  color: var(--body);
}

:global([data-theme='dark'] .cn-selection-detail .detail-tactical-note) {
  border-color: color-mix(in srgb, var(--focus) 48%, var(--line));
  background: color-mix(in srgb, var(--focus) 12%, var(--surface));
  color: var(--ink);
}

:global([data-theme='dark'] .cn-selection-detail .detail-tactical-note .detail-tactical-line) {
  color: var(--body);
}

.detail-charge-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
}

.detail-charge-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.detail-charge-active-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink);
}

.detail-charge-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.detail-charge-presets {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.detail-charge-chip {
  height: 24px;
  padding: 0 7px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn, 3px);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.detail-charge-chip:hover:not(:disabled) {
  border-color: var(--ink);
}

.detail-charge-chip.is-active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}

.detail-charge-chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.detail-charge-input-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 11px;
  color: var(--body);
  white-space: nowrap;
}

.detail-charge-input-wrap input {
  width: 64px;
  height: 24px;
  padding: 0 5px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn, 3px);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

:global([data-theme='dark'] .cn-selection-detail .detail-charge-chip.is-active) {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}

.detail-completion-line {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
}

.detail-diagnostic-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: var(--r-card, 6px);
  border: 1px solid #b42318;
  background: color-mix(in srgb, #b42318 10%, var(--surface));
  color: var(--ink);
}

.detail-diagnostic-card.is-uncertain {
  border-color: #b45309;
  border-style: dashed;
  background: color-mix(in srgb, #d97706 11%, var(--surface));
}

:global([data-theme='dark'] .cn-selection-detail .detail-diagnostic-card.is-rejected) {
  border-color: #f87171;
  background: color-mix(in srgb, #ef4444 18%, var(--surface));
  color: var(--ink);
}

:global([data-theme='dark'] .cn-selection-detail .detail-diagnostic-card.is-uncertain) {
  border-color: #fbbf24;
  background: color-mix(in srgb, #f59e0b 16%, var(--surface));
  color: var(--ink);
}

.detail-diagnostic-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.detail-diagnostic-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  background: #b42318;
  color: #ffffff;
  white-space: nowrap;
}

.is-uncertain .detail-diagnostic-pill {
  background: #92400e;
  color: #ffffff;
}

:global([data-theme='dark'] .cn-selection-detail .detail-diagnostic-pill) {
  background: #f87171;
  color: #1c1010;
}

:global([data-theme='dark'] .cn-selection-detail .is-uncertain .detail-diagnostic-pill) {
  background: #fbbf24;
  color: #1f1608;
}

.detail-diagnostic-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #912018;
}

.is-uncertain .detail-diagnostic-title {
  color: #92400e;
}

:global([data-theme='dark'] .cn-selection-detail .detail-diagnostic-title) {
  color: #fecaca;
}

:global([data-theme='dark'] .cn-selection-detail .is-uncertain .detail-diagnostic-title) {
  color: #fde68a;
}

.detail-diagnostic-line {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink);
}

.detail-diagnostic-footnote {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}

.detail-diagnostic-related {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding-top: 4px;
  border-top: 1px solid color-mix(in srgb, var(--line) 75%, transparent);
}

.detail-diagnostic-related-label {
  font-size: 11px;
  color: var(--muted);
}

.detail-diagnostic-locate-btn {
  padding: 2px 7px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
  color: var(--ink);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.detail-diagnostic-locate-btn:hover {
  border-color: var(--focus);
  color: var(--focus);
}

.detail-partial-intro {
  margin: 0 0 8px;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--body);
}

.detail-partial-diag-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-partial-diag-btn {
  width: 100%;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 7px 9px;
  border-radius: var(--r-btn, 4px);
  border: 1px solid color-mix(in srgb, #b42318 45%, var(--line));
  background: color-mix(in srgb, #b42318 8%, var(--surface));
  color: var(--ink);
  cursor: pointer;
}

.detail-partial-diag-btn.is-uncertain {
  border-color: color-mix(in srgb, #b45309 50%, var(--line));
  background: color-mix(in srgb, #d97706 9%, var(--surface));
}

:global([data-theme='dark'] .cn-selection-detail .detail-partial-diag-btn.is-rejected) {
  border-color: color-mix(in srgb, #f87171 55%, var(--line));
  background: color-mix(in srgb, #ef4444 16%, var(--surface));
}

:global([data-theme='dark'] .cn-selection-detail .detail-partial-diag-btn.is-uncertain) {
  border-color: color-mix(in srgb, #fbbf24 55%, var(--line));
  background: color-mix(in srgb, #f59e0b 14%, var(--surface));
}

.detail-partial-diag-row-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.detail-partial-diag-summary {
  font-size: 11px;
  color: var(--body);
}

.detail-completion-line.is-guidance {
  font-weight: 600;
}

.detail-post-kill-note {
  margin: 0;
  padding: 6px 8px;
  border: 1px solid color-mix(in srgb, var(--mark) 38%, transparent);
  border-radius: var(--r-btn, 4px);
  background: var(--mark-soft);
  color: #a82427;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.45;
}

:global([data-theme='dark'] .detail-post-kill-note) {
  color: var(--mark);
}

.detail-hit-ledger-wrap {
  min-width: 0;
}

.detail-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.detail-form-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  height: 16px;
  min-width: 16px;
  padding: 0 3px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.detail-form-badge.is-outlined {
  border: 1px solid var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
}

.detail-form-badge.is-solid {
  border: 1px solid var(--cn-special);
  background: var(--cn-special);
  color: var(--cn-on-special);
}

.detail-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.detail-section-count {
  font-size: 11px;
  color: var(--muted);
}

.detail-hit-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail-hit-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32px;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  border-radius: var(--r-btn);
  border-left: 2px solid transparent;
}

.detail-hit-row:hover {
  background: var(--panel);
}

.detail-hit-row.is-active {
  background: var(--focus-soft);
  border-left-color: var(--mark);
}

.hit-row-main-btn {
  min-width: 0;
  min-height: 32px;
  padding: 4px;
  border: 0;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  display: grid;
  grid-template-columns: 28px 60px minmax(0, 1fr) 72px;
  align-items: center;
  gap: 4px;
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.hit-row-main-btn:focus-visible,
.hit-row-graph-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.hit-col-ord {
  color: var(--muted);
  font-size: 11.5px;
}

.hit-col-time {
  color: var(--body);
  font-size: 11.5px;
}

.hit-col-type {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 4px;
  min-width: 0;
  color: var(--body);
  font-size: 11px;
  line-height: 16px;
}

.hit-micro-badges {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
}

.hit-micro-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  padding: 0 3px;
  border: 1px solid currentColor;
  border-radius: 3px;
  font-size: 11px;
  line-height: 16px;
  font-weight: 700;
  white-space: nowrap;
  box-sizing: border-box;
}

.hit-decision-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--body);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.hit-col-dmg {
  text-align: right;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
}

.hit-row-graph-btn {
  width: 32px;
  height: 32px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.hit-row-graph-btn:hover {
  background: var(--surface);
  border-color: var(--line-field);
  color: var(--ink);
}
</style>
