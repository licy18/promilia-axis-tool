<template>
  <section
    class="cn-hit-ledger"
    :class="[`is-origin-${origin}`, { 'is-stale': stale, 'is-updating': updating }]"
    :data-theme="theme"
    :data-ledger-status="resolvedDetail?.status ?? 'missing'"
    data-testid="cn-hit-damage-ledger"
  >
    <header v-if="showBackButton || siblingState.total > 0" class="ledger-nav" data-testid="cn-ledger-nav">
      <button
        v-if="showBackButton"
        type="button"
        class="ledger-back-btn"
        data-testid="cn-ledger-back"
        @click="emit('back')"
      >
        <span aria-hidden="true">‹</span>
        <span>{{ backLabel }}</span>
      </button>
      <span class="ledger-nav-title">伤害详情</span>
      <div v-if="siblingState.total > 0" class="ledger-stepper" data-testid="cn-ledger-stepper">
        <button
          type="button"
          class="ledger-step-btn"
          :disabled="!siblingState.prev"
          aria-label="上一笔命中"
          data-testid="cn-ledger-prev-hit"
          @click="siblingState.prev && emit('select-hit', siblingState.prev.selection)"
        >
          ‹
        </button>
        <button
          v-if="showBackButton"
          type="button"
          class="ledger-step-count"
          :data-cn-tooltip="'返回逐段清单'"
          aria-label="返回逐段清单"
          @click="emit('back')"
        >
          {{ siblingState.index + 1 }}/{{ siblingState.total }}
        </button>
        <span v-else class="ledger-step-count is-static">{{ siblingState.index + 1 }}/{{ siblingState.total }}</span>
        <button
          type="button"
          class="ledger-step-btn"
          :disabled="!siblingState.next"
          aria-label="下一笔命中"
          data-testid="cn-ledger-next-hit"
          @click="siblingState.next && emit('select-hit', siblingState.next.selection)"
        >
          ›
        </button>
      </div>
    </header>

    <div v-if="updating" class="ledger-status-strip is-updating" role="status" data-testid="cn-ledger-updating">
      更新中 · 上次结果
    </div>
    <div v-else-if="stale" class="ledger-status-strip is-stale" role="status" data-testid="cn-ledger-stale">
      旧结果 · 待重算（仅供回看）
    </div>

    <!-- Ambiguous selection: show candidate choices without auto-picking -->
    <div
      v-if="resolvedDetail?.status === 'ambiguous' && resolvedDetail.candidates?.length"
      class="ledger-empty-box"
      data-testid="cn-ledger-ambiguous"
    >
      <strong>存在多笔同键命中，请指定其中一笔</strong>
      <ul class="ledger-candidate-list">
        <li v-for="(cand, idx) in resolvedDetail.candidates" :key="`${cand.selection.snapshotIndex}-${idx}`">
          <button
            type="button"
            class="ledger-candidate-btn"
            data-testid="cn-ledger-ambiguous-option"
            @click="emit('select-hit', cand.selection)"
          >
            <span class="mono">{{ formatTimeMs(cand.timeMs) }}</span>
            <span>快照 #{{ cand.selection.snapshotIndex + 1 }}</span>
            <span class="muted">{{ cand.actionId || '无关联动作' }}</span>
          </button>
        </li>
      </ul>
    </div>

    <!-- Stale / Missing -->
    <div
      v-else-if="!resolvedDetail || resolvedDetail.status === 'missing' || resolvedDetail.status === 'stale'"
      class="ledger-empty-box"
      data-testid="cn-ledger-empty"
    >
      <strong>{{ resolvedDetail?.status === 'stale' ? '所选命中不属于当前报告版本' : '未找到该笔敌方扣血记录' }}</strong>
      <p>{{ resolvedDetail?.status === 'stale' ? '报告已更新，请重新选择当前时间轴或列表中的命中。' : '当前定位键在同版报告的敌方生命扣血快照中无唯一匹配。' }}</p>
    </div>

    <!-- Full Ledger Body -->
    <div v-else class="ledger-scroll-body">
      <div v-if="resolvedDetail.warnings?.length" class="ledger-warnings" role="status" data-testid="cn-ledger-warnings">
        <span v-for="(warn, idx) in resolvedDetail.warnings" :key="idx" class="ledger-warning-line">
          ! {{ warn }}
        </span>
      </div>

      <!-- Hero First Screen: Damage Mode + Element Badges + Applied Amount -->
      <section class="ledger-section ledger-result ledger-hero" data-testid="cn-ledger-result">
        <div class="ledger-main-number" data-testid="cn-ledger-hero-row">
          <div class="ledger-hero-badges" data-testid="cn-ledger-hero-badges">
            <span
              class="ledger-badge is-mode"
              :style="modeBadgeStyle"
              :data-damage-mode="damageModeBadge.key"
              data-testid="cn-ledger-mode-badge"
            >
              {{ damageModeBadge.label }}
            </span>
            <span
              class="ledger-badge is-element"
              :style="elementBadgeStyle"
              :data-element-key="elementBadge.key"
              data-testid="cn-ledger-element-badge"
            >
              {{ elementBadge.label }}
            </span>
          </div>
          <div class="ledger-hero-amount">
            <span class="ledger-main-label">{{ appliedLabel }}</span>
            <strong
              class="ledger-main-value mono"
              data-testid="cn-ledger-applied"
              :data-cn-tooltip="exactTooltip(resolvedDetail.result.applied)"
            >
              {{ formatLedgerValue(resolvedDetail.result.applied) }}
            </strong>
          </div>
        </div>

        <div
          v-if="hasSettlementMismatch"
          class="ledger-mismatch-row"
          role="alert"
          data-testid="cn-ledger-mismatch"
        >
          <span>结算记录不一致：</span>
          <span class="mono">回执 {{ formatLedgerValue(resolvedDetail.result.delta) }}</span>
          <span class="sep">/</span>
          <span class="mono">归属 {{ formatLedgerValue(resolvedDetail.result.attributionFinal) }}</span>
        </div>
      </section>

      <!-- Context Block (Timestamp + Target / Source / Skill) -->
      <section class="ledger-section ledger-context" data-testid="cn-ledger-context">
        <div class="ledger-timestamp-line mono" data-testid="cn-ledger-timestamp">
          <span>{{ formatTimeMs(resolvedDetail.context.timeMs) }}</span>
          <template v-if="resolvedDetail.context.frame != null">
            <span class="sep">·</span>
            <span>{{ resolvedDetail.context.frame }}F</span>
          </template>
          <span class="sep">·</span>
          <span>快照 #{{ resolvedDetail.context.snapshotIndex + 1 }}</span>
          <template v-if="resolvedDetail.context.runtimeSequenceIndex != null">
            <span class="sep">·</span>
            <span>事件序 #{{ resolvedDetail.context.runtimeSequenceIndex }}</span>
          </template>
        </div>

        <dl class="ledger-kv-list">
          <div class="ledger-kv-row">
            <dt>目标</dt>
            <dd>
              <span>{{ targetDisplay }}</span>
              <span v-if="resolvedDetail.context.target?.id != null" class="ledger-id-tag mono">#{{ resolvedDetail.context.target.id }}</span>
            </dd>
          </div>
          <div class="ledger-kv-row">
            <dt>来源</dt>
            <dd>
              <span>{{ sourceDisplay }}</span>
              <span v-if="ownerDisplay && ownerDisplay !== sourceDisplay" class="muted">（归属 {{ ownerDisplay }}）</span>
            </dd>
          </div>
          <div class="ledger-kv-row">
            <dt>技能</dt>
            <dd>
              <span>{{ skillDisplay }}</span>
              <span v-if="resolvedDetail.context.skill?.level != null" class="ledger-id-tag mono">Lv.{{ resolvedDetail.context.skill.level }}</span>
              <span v-if="resolvedDetail.context.formIndex != null" class="ledger-id-tag mono">形态 {{ resolvedDetail.context.formIndex }}</span>
            </dd>
          </div>
        </dl>
      </section>

      <!-- Ordinary Critical Comparison -->
      <section
        v-if="resolvedDetail.result.critMode !== 'not-applicable'"
        class="ledger-section ledger-crit-section"
      >
        <div
          class="ledger-crit-compare"
          data-testid="cn-ledger-crit-compare"
        >
          <div class="crit-compare-grid">
            <div class="crit-compare-cell" :class="{ 'is-active': resolvedDetail.result.decision === 'critical' }">
              <span class="crit-compare-label">暴击</span>
              <strong class="mono">{{ formatCritSide(resolvedDetail.result.comparison.critical) }}</strong>
            </div>
            <span class="crit-compare-sep" aria-hidden="true">|</span>
            <div class="crit-compare-cell" :class="{ 'is-active': resolvedDetail.result.decision === 'non-critical' }">
              <span class="crit-compare-label">非暴击</span>
              <strong class="mono">{{ formatCritSide(resolvedDetail.result.comparison.nonCritical) }}</strong>
            </div>
          </div>
          <p v-if="resolvedDetail.result.critMode === 'expected'" class="ledger-crit-note" data-testid="cn-ledger-expected-note">
            本报告只记录本次口径
            <template v-if="resolvedDetail.result.crit?.expectedMultiplier != null">
              · 期望倍率 <span class="mono" :data-cn-tooltip="`精确原值 ${resolvedDetail.result.crit.expectedMultiplier}`">{{ formatFactor(resolvedDetail.result.crit.expectedMultiplier) }}</span>
            </template>
            <template v-if="resolvedDetail.result.crit?.criticalChance != null">
              · 暴击率 <span class="mono">{{ formatRatio(resolvedDetail.result.crit.criticalChance) }}</span>
            </template>
            <template v-if="resolvedDetail.result.crit?.effectiveCriticalDamage != null">
              · 暴伤 <span class="mono">{{ formatFactor(resolvedDetail.result.crit.effectiveCriticalDamage) }}</span>
            </template>
          </p>
          <p v-else-if="resolvedDetail.result.critMode === 'seed'" class="ledger-crit-note" data-testid="cn-ledger-seed-note">
            {{ resolvedDetail.result.decision === 'critical' ? '本次暴击' : resolvedDetail.result.decision === 'non-critical' ? '本次非暴击' : '固定种子' }}
            <template v-if="resolvedDetail.result.crit?.seed != null"> · 种子 {{ resolvedDetail.result.crit.seed }}</template>
            <template v-if="resolvedDetail.result.crit?.randomRaw != null && resolvedDetail.result.crit?.chanceRaw != null">
              · 抽样 {{ resolvedDetail.result.crit.randomRaw }} / 阈值 {{ resolvedDetail.result.crit.chanceRaw }}
            </template>
          </p>
        </div>
      </section>

      <!-- Settlement Chain (Shield / Mercy Floor / Lethal / Post-Kill / Applied) -->
      <section
        v-if="visibleSettlementRows.length"
        class="ledger-section ledger-settlement"
        data-testid="cn-ledger-settlement"
      >
        <h5 class="ledger-group-static-title">结算过程</h5>
        <ul class="ledger-tree-list">
          <li
            v-for="row in visibleSettlementRows"
            :key="row.id"
            class="ledger-row is-leaf"
            :class="{
              'is-lethal': row.settlementKind === 'first-lethal',
              'is-post-kill': row.settlementKind === 'post-kill',
              'is-applied-row': row.id === 'applied',
            }"
            :data-settlement-id="row.id"
          >
            <div class="ledger-row-main">
              <span class="ledger-row-label">{{ row.label }}</span>
              <span v-if="row.summary" class="ledger-row-summary">{{ row.summary }}</span>
              <span v-else-if="row.id === 'shield-absorbed' && Number.isFinite(row.shieldBefore) && Number.isFinite(row.shieldAfter)" class="ledger-row-summary mono">
                护盾 {{ formatInt(row.shieldBefore) }} → {{ formatInt(row.shieldAfter) }}
              </span>
              <span v-else-if="row.id === 'target-hp' && row.before?.raw != null && row.value?.raw != null" class="ledger-row-summary mono">
                生命 {{ formatInt(row.before.raw) }} → {{ formatInt(row.value.raw) }}
              </span>
            </div>
            <div class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(row.value)">
              {{ formatSettlementValue(row) }}
            </div>
          </li>
        </ul>
      </section>

      <!-- Base Tree (Collapsible Group, open by default) -->
      <section v-if="resolvedDetail.baseRows?.length" class="ledger-section" data-testid="cn-ledger-base">
        <button
          type="button"
          class="ledger-group-toggle"
          :aria-expanded="isExpanded('group:base', true)"
          :aria-controls="`${uid}-base-body`"
          data-testid="cn-ledger-base-toggle"
          @click="toggleExpanded('group:base', true)"
        >
          <span class="ledger-chevron" :class="{ 'is-open': isExpanded('group:base', true) }" aria-hidden="true">▸</span>
          <span class="ledger-group-title">基础</span>
          <span v-if="!isExpanded('group:base', true)" class="ledger-group-collapsed-meta mono">{{ baseCollapsedSummary }}</span>
        </button>

        <ul v-if="isExpanded('group:base', true)" :id="`${uid}-base-body`" class="ledger-tree-list">
          <li v-for="row in resolvedDetail.baseRows" :key="row.id" class="ledger-tree-node" :data-base-row="row.id">
            <button
              v-if="hasRowDetails(row)"
              type="button"
              class="ledger-row is-expandable"
              :aria-expanded="isExpanded(`base:${row.id}`, false)"
              :aria-controls="`${uid}-base-${row.id}`"
              @click="toggleExpanded(`base:${row.id}`, false)"
            >
              <div class="ledger-row-main">
                <span class="ledger-row-head">
                  <span class="ledger-chevron" :class="{ 'is-open': isExpanded(`base:${row.id}`, false) }" aria-hidden="true">▸</span>
                  <span class="ledger-row-label">{{ row.label }}</span>
                </span>
                <span v-if="row.summary" class="ledger-row-summary">{{ row.summary }}</span>
              </div>
              <div
                class="ledger-row-value mono"
                :class="{
                  'is-not-applicable': row.value?.availability === 'not-applicable',
                  'is-missing': !row.value || row.value.availability === 'missing' || (row.value.availability !== 'not-applicable' && row.value.raw == null),
                }"
                :data-availability="row.value?.availability ?? 'missing'"
                :data-cn-tooltip="exactTooltip(row.value)"
              >
                {{ formatLedgerValue(row.value) }}
              </div>
            </button>
            <div v-else class="ledger-row is-leaf">
              <div class="ledger-row-main">
                <span class="ledger-row-label">{{ row.label }}</span>
                <span v-if="row.summary" class="ledger-row-summary">{{ row.summary }}</span>
              </div>
              <div
                class="ledger-row-value mono"
                :class="{
                  'is-not-applicable': row.value?.availability === 'not-applicable',
                  'is-missing': !row.value || row.value.availability === 'missing' || (row.value.availability !== 'not-applicable' && row.value.raw == null),
                }"
                :data-availability="row.value?.availability ?? 'missing'"
                :data-cn-tooltip="exactTooltip(row.value)"
              >
                {{ formatLedgerValue(row.value) }}
              </div>
            </div>

            <!-- Level-2 Children inside Base Row -->
            <ul v-if="hasRowDetails(row) && isExpanded(`base:${row.id}`, false)" :id="`${uid}-base-${row.id}`" class="ledger-sub-list is-depth-1">
              <li v-for="child in row.children" :key="child.id" class="ledger-tree-node">
                <button
                  v-if="hasRowDetails(child)"
                  type="button"
                  class="ledger-row is-expandable is-sub"
                  :aria-expanded="isExpanded(`base:${row.id}:${child.id}`, false)"
                  :aria-controls="`${uid}-base-${row.id}-${child.id}`"
                  @click="toggleExpanded(`base:${row.id}:${child.id}`, false)"
                >
                  <div class="ledger-row-main">
                    <span class="ledger-row-head">
                      <span class="ledger-chevron" :class="{ 'is-open': isExpanded(`base:${row.id}:${child.id}`, false) }" aria-hidden="true">▸</span>
                      <span class="ledger-row-label">{{ child.label }}</span>
                    </span>
                    <span v-if="child.summary" class="ledger-row-summary">{{ child.summary }}</span>
                  </div>
                  <div class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(child.value)">
                    {{ formatLedgerValue(child.value) }}
                  </div>
                </button>
                <div v-else class="ledger-row is-leaf is-sub">
                  <div class="ledger-row-main">
                    <span class="ledger-row-label">{{ child.label }}</span>
                    <span v-if="child.summary" class="ledger-row-summary">{{ child.summary }}</span>
                  </div>
                  <div class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(child.value)">
                    {{ formatLedgerValue(child.value) }}
                  </div>
                </div>

                <!-- Level-3 Leaf Items (panel components / battle bucket inputs) -->
                <ul v-if="hasRowDetails(child) && isExpanded(`base:${row.id}:${child.id}`, false)" :id="`${uid}-base-${row.id}-${child.id}`" class="ledger-sub-list is-depth-2">
                  <li v-for="leaf in child.children" :key="leaf.id" class="ledger-row is-leaf is-detail">
                    <div class="ledger-row-main">
                      <span class="ledger-row-label">{{ leaf.label }}</span>
                      <span v-if="leaf.summary" class="ledger-row-summary">{{ leaf.summary }}</span>
                    </div>
                    <div class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(leaf.value)">
                      {{ formatLedgerValue(leaf.value) }}
                    </div>
                  </li>
                  <li v-for="(inp, inpIdx) in child.inputs" :key="inp.id || inpIdx" class="ledger-row is-leaf is-detail">
                    <div class="ledger-row-main">
                      <span class="ledger-row-label">{{ formatInputTitle(inp) }}</span>
                      <span v-if="formatInputMeta(inp)" class="ledger-row-summary">{{ formatInputMeta(inp) }}</span>
                    </div>
                    <div class="ledger-row-value-wrap">
                      <span class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(inp.value)">
                        {{ inp.formattedValue || formatLedgerValue(inp.value) }}
                      </span>
                      <button
                        v-if="canOpenGraph && modifierNodeIdForInput(inp)"
                        type="button"
                        class="ledger-node-jump-btn"
                        data-testid="cn-ledger-modifier-graph-btn"
                        :aria-label="`在来源图中查看 ${formatInputTitle(inp)}`"
                        :data-cn-tooltip="`在来源图中查看 ${formatInputTitle(inp)}`"
                        @click.stop="openGraphAtNode(modifierNodeIdForInput(inp), $event)"
                      >
                        ↗
                      </button>
                    </div>
                  </li>
                </ul>
              </li>

              <li v-for="(inp, inpIdx) in row.inputs" :key="inp.id || inpIdx" class="ledger-row is-leaf is-sub">
                <div class="ledger-row-main">
                  <span class="ledger-row-label">{{ formatInputTitle(inp) }}</span>
                  <span v-if="formatInputMeta(inp)" class="ledger-row-summary">{{ formatInputMeta(inp) }}</span>
                </div>
                <div class="ledger-row-value-wrap">
                  <span class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(inp.value)">
                    {{ inp.formattedValue || formatLedgerValue(inp.value) }}
                  </span>
                  <button
                    v-if="canOpenGraph && modifierNodeIdForInput(inp)"
                    type="button"
                    class="ledger-node-jump-btn"
                    data-testid="cn-ledger-modifier-graph-btn"
                    :aria-label="`在来源图中查看 ${formatInputTitle(inp)}`"
                    :data-cn-tooltip="`在来源图中查看 ${formatInputTitle(inp)}`"
                    @click.stop="openGraphAtNode(modifierNodeIdForInput(inp), $event)"
                  >
                    ↗
                  </button>
                </div>
              </li>
            </ul>
          </li>
        </ul>
      </section>

      <!-- Multiplier Steps Tree (Exact calculationTrace order, no synthetic ratios) -->
      <section v-if="visibleSteps.length" class="ledger-section" data-testid="cn-ledger-steps">
        <button
          type="button"
          class="ledger-group-toggle"
          :aria-expanded="isExpanded('group:steps', true)"
          :aria-controls="`${uid}-steps-body`"
          data-testid="cn-ledger-steps-toggle"
          @click="toggleExpanded('group:steps', true)"
        >
          <span class="ledger-chevron" :class="{ 'is-open': isExpanded('group:steps', true) }" aria-hidden="true">▸</span>
          <span class="ledger-group-title">乘区</span>
          <span v-if="!isExpanded('group:steps', true)" class="ledger-group-collapsed-meta mono">{{ visibleSteps.length }} 项步骤</span>
        </button>

        <ul v-if="isExpanded('group:steps', true)" :id="`${uid}-steps-body`" class="ledger-tree-list">
          <li
            v-for="step in visibleSteps"
            :key="step.id"
            class="ledger-tree-node"
            :data-step-kind="step.stepKind || step.id"
            data-testid="cn-ledger-step-row"
          >
            <button
              v-if="hasRowDetails(step)"
              type="button"
              class="ledger-row is-expandable is-formula"
              :aria-expanded="isExpanded(`step:${step.id}`, false)"
              :aria-controls="`${uid}-step-${step.id}`"
              @click="toggleExpanded(`step:${step.id}`, false)"
            >
              <div class="ledger-row-main">
                <span class="ledger-row-head">
                  <span class="ledger-chevron" :class="{ 'is-open': isExpanded(`step:${step.id}`, false) }" aria-hidden="true">▸</span>
                  <span class="ledger-row-label">{{ step.label }}</span>
                </span>
                <span v-if="stepSummaryText(step)" class="ledger-row-summary">{{ stepSummaryText(step) }}</span>
              </div>
              <div class="ledger-step-nums mono">
                <strong
                  v-if="hasKnownFactor(step)"
                  class="ledger-factor"
                  :class="{ 'is-neutral': isNeutralFactor(step.factor.raw) }"
                  :data-factor-neutral="isNeutralFactor(step.factor.raw) ? 'true' : 'false'"
                  :data-cn-tooltip="`精确原值 ${step.factor.raw}`"
                >
                  {{ formatFactor(step.factor.raw) }}
                </strong>
                <span
                  class="ledger-cumulative"
                  :class="{ 'is-primary': !hasKnownFactor(step) }"
                  :data-cn-tooltip="exactTooltip(step.value)"
                >
                  累计 {{ formatLedgerValue(step.value) }}
                </span>
              </div>
            </button>
            <div v-else class="ledger-row is-leaf is-formula">
              <div class="ledger-row-main">
                <span class="ledger-row-label">{{ step.label }}</span>
                <span v-if="stepSummaryText(step)" class="ledger-row-summary">{{ stepSummaryText(step) }}</span>
              </div>
              <div class="ledger-step-nums mono">
                <strong
                  v-if="hasKnownFactor(step)"
                  class="ledger-factor"
                  :class="{ 'is-neutral': isNeutralFactor(step.factor.raw) }"
                  :data-factor-neutral="isNeutralFactor(step.factor.raw) ? 'true' : 'false'"
                  :data-cn-tooltip="`精确原值 ${step.factor.raw}`"
                >
                  {{ formatFactor(step.factor.raw) }}
                </strong>
                <span
                  class="ledger-cumulative"
                  :class="{ 'is-primary': !hasKnownFactor(step) }"
                  :data-cn-tooltip="exactTooltip(step.value)"
                >
                  累计 {{ formatLedgerValue(step.value) }}
                </span>
              </div>
            </div>

            <ul v-if="hasRowDetails(step) && isExpanded(`step:${step.id}`, false)" :id="`${uid}-step-${step.id}`" class="ledger-sub-list is-depth-1">
              <li v-for="child in step.children" :key="child.id" class="ledger-row is-leaf is-sub">
                <div class="ledger-row-main">
                  <span class="ledger-row-label">{{ child.label }}</span>
                  <span v-if="child.summary" class="ledger-row-summary">{{ child.summary }}</span>
                </div>
                <div class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(child.value)">
                  {{ formatLedgerValue(child.value) }}
                </div>
              </li>
              <li
                v-for="(inp, inpIdx) in step.inputs"
                :key="inp.id || inpIdx"
                class="ledger-row is-leaf is-sub is-input-row"
                data-testid="cn-ledger-step-input"
              >
                <div class="ledger-row-main">
                  <span class="ledger-row-label">{{ formatInputTitle(inp) }}</span>
                  <span v-if="formatInputMeta(inp)" class="ledger-row-summary">{{ formatInputMeta(inp) }}</span>
                </div>
                <div class="ledger-row-value-wrap">
                  <span class="ledger-row-value mono" :data-cn-tooltip="exactTooltip(inp.value)">
                    {{ inp.formattedValue || formatLedgerValue(inp.value) }}
                  </span>
                  <button
                    v-if="canOpenGraph && modifierNodeIdForInput(inp)"
                    type="button"
                    class="ledger-node-jump-btn"
                    data-testid="cn-ledger-modifier-graph-btn"
                    :aria-label="`在来源图中查看 ${formatInputTitle(inp)}`"
                    :data-cn-tooltip="`在来源图中查看 ${formatInputTitle(inp)}`"
                    @click.stop="openGraphAtNode(modifierNodeIdForInput(inp), $event)"
                  >
                    ↗
                  </button>
                </div>
              </li>
            </ul>
          </li>
        </ul>
      </section>

      <!-- Attribution Split -->
      <section class="ledger-section" data-testid="cn-ledger-attribution">
        <h5 class="ledger-group-static-title">归属分列</h5>
        <p v-if="!resolvedDetail.attribution" class="ledger-muted-line">此报告未记录归属拆分</p>
        <template v-else>
          <p v-if="!resolvedDetail.attribution.canTotal" class="ledger-warning-line">
            结算记录不一致，已暂停归属合计
          </p>
          <ul class="ledger-tree-list">
            <li class="ledger-row is-leaf">
              <div class="ledger-row-main">
                <span class="ledger-row-label">自身（含自身增益）</span>
                <span v-if="resolvedDetail.attribution.selfKey" class="ledger-row-summary">{{ resolveProviderName(resolvedDetail.attribution.selfKey) }}</span>
              </div>
              <div class="ledger-row-value mono">{{ formatLedgerValue(resolvedDetail.attribution.selfValue) }}</div>
            </li>
            <li
              v-for="(ext, idx) in resolvedDetail.attribution.extRows"
              :key="`${ext.providerKey}:${ext.effectId ?? idx}:${idx}`"
              class="ledger-row is-leaf"
              data-testid="cn-ledger-attribution-ext"
            >
              <div class="ledger-row-main">
                <span class="ledger-row-label">{{ resolveProviderName(ext.providerKey) }} · {{ resolveOriginName(ext.origin) }}</span>
                <span class="ledger-row-summary">
                  {{ stepNameLabel(ext.stepKey) }}
                  <template v-if="ext.effectId"> · {{ ext.effectId }}</template>
                </span>
              </div>
              <div class="ledger-row-value mono is-gain">+{{ formatLedgerValue(ext.amount) }}</div>
            </li>
          </ul>
        </template>
      </section>

      <!-- Collapsed Evidence -->
      <details class="ledger-evidence" data-testid="cn-ledger-evidence">
        <summary>来源依据（{{ resolvedDetail.evidence?.length ?? 0 }} 条记录）</summary>
        <dl class="ledger-evidence-grid">
          <div>
            <dt>hitKey</dt>
            <dd class="mono">{{ resolvedDetail.selection?.hitKey ?? '—' }}</dd>
          </div>
          <div>
            <dt>快照序号</dt>
            <dd class="mono">#{{ (resolvedDetail.context?.snapshotIndex ?? 0) + 1 }}（下标 {{ resolvedDetail.context?.snapshotIndex ?? 0 }}）</dd>
          </div>
          <div v-if="resolvedDetail.context?.actionId">
            <dt>关联动作</dt>
            <dd class="mono">{{ resolvedDetail.context.actionId }}</dd>
          </div>
          <div v-if="resolvedDetail.context?.skillId != null">
            <dt>技能编号</dt>
            <dd class="mono">{{ resolvedDetail.context.skillId }}</dd>
          </div>
          <div v-if="resolvedDetail.context?.elementId != null">
            <dt>命中叶</dt>
            <dd class="mono">{{ resolvedDetail.context.elementId }}</dd>
          </div>
        </dl>
        <ul v-if="resolvedDetail.evidence?.length" class="ledger-evidence-refs mono">
          <li v-for="(ev, idx) in resolvedDetail.evidence" :key="idx">
            {{ formatEvidenceRef(ev) }}
          </li>
        </ul>
      </details>
    </div>

    <!-- Sticky Bottom Action Bar (52px) -->
    <footer v-if="showGraphButton" class="ledger-footer" data-testid="cn-ledger-footer">
      <button
        ref="openGraphBtnRef"
        type="button"
        class="ledger-graph-btn"
        :class="{ 'is-disabled': !canOpenGraph }"
        :aria-disabled="!canOpenGraph ? 'true' : undefined"
        :data-cn-tooltip="!canOpenGraph ? graphDisabledReason : undefined"
        data-testid="cn-ledger-open-graph"
        @click="handleOpenGraphClick"
      >
        <svg class="ledger-graph-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="3.2" cy="8" r="2.1" fill="currentColor" />
          <circle cx="12.5" cy="3.8" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4" />
          <circle cx="12.5" cy="12.2" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4" />
          <path d="M5.4 7.1L10.6 4.6M5.4 8.9L10.6 11.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
        </svg>
        <span>查看伤害来源图</span>
      </button>
      <p v-if="!canOpenGraph && graphDisabledReason" class="ledger-footer-reason">{{ graphDisabledReason }}</p>
    </footer>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import { getCnHitIndex, projectHitDetail } from '../../simulation/projection/cnHitProvenanceProjection';
import { isCnDeveloperPlaceholderName } from './cnCoreBuffPresentation';
import { formatInt, formatStat } from './cnDisplayFormat';

let ledgerUidSeq = 0;

const props = defineProps({
  report: { type: Object, default: null },
  reportRevision: { type: [String, Number], default: '' },
  selection: { type: Object, default: null },
  detail: { type: Object, default: null },
  siblings: { type: Array, default: () => [] },
  theme: { type: String, default: 'light' },
  origin: { type: String, default: 'panel' },
  stale: { type: Boolean, default: false },
  updating: { type: Boolean, default: false },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  showBackButton: { type: Boolean, default: false },
  backLabel: { type: String, default: '返回动作' },
  showGraphButton: { type: Boolean, default: true },
});

const emit = defineEmits(['select-hit', 'back', 'open-graph', 'locate-source']);

const uid = `cn-hit-ledger-${++ledgerUidSeq}`;
const openGraphBtnRef = ref(null);
const fallbackRevisions = new WeakMap();
let fallbackRevisionSeq = 0;

const effectiveRevision = computed(() => {
  if (props.reportRevision !== '' && props.reportRevision != null) return props.reportRevision;
  if (props.detail?.selection?.reportRevision != null) return props.detail.selection.reportRevision;
  if (props.selection?.reportRevision != null) return props.selection.reportRevision;
  if (!props.report) return 'rev-none';
  let assigned = fallbackRevisions.get(props.report);
  if (!assigned) {
    assigned = `ledger-rev-${++fallbackRevisionSeq}`;
    fallbackRevisions.set(props.report, assigned);
  }
  return assigned;
});

const hitIndex = computed(() => {
  if (!props.report) return null;
  return getCnHitIndex(props.report, effectiveRevision.value);
});

const normalizedSelection = computed(() => {
  if (!props.selection) return null;
  return {
    reportRevision: props.selection.reportRevision ?? effectiveRevision.value,
    trackKey: props.selection.trackKey ?? 'enemyHpDamage',
    hitKey: props.selection.hitKey,
    targetId: props.selection.targetId ?? null,
    snapshotIndex: props.selection.snapshotIndex ?? null,
    ...(Object.hasOwn(props.selection, 'actionId') ? { actionId: props.selection.actionId } : {}),
  };
});

const resolvedDetail = computed(() => {
  if (props.detail) return props.detail;
  if (!hitIndex.value || !normalizedSelection.value) return null;
  return projectHitDetail(hitIndex.value, normalizedSelection.value);
});

const expandedState = reactive(new Map());
watch(effectiveRevision, () => {
  expandedState.clear();
});

const currentSelectionKey = computed(() => {
  const sel = resolvedDetail.value?.selection ?? normalizedSelection.value;
  if (!sel) return 'none';
  return `${effectiveRevision.value}:${sel.snapshotIndex ?? ''}:${sel.hitKey ?? ''}:${sel.targetId ?? ''}`;
});

function isExpanded(path, defaultOpen = false) {
  const fullKey = `${currentSelectionKey.value}:${path}`;
  return expandedState.has(fullKey) ? expandedState.get(fullKey) : defaultOpen;
}

function toggleExpanded(path, defaultOpen = false) {
  const fullKey = `${currentSelectionKey.value}:${path}`;
  expandedState.set(fullKey, !isExpanded(path, defaultOpen));
}

const siblingState = computed(() => {
  const list = Array.isArray(props.siblings) ? props.siblings : [];
  if (!list.length) return { total: 0, index: -1, prev: null, next: null };
  const sel = resolvedDetail.value?.selection ?? normalizedSelection.value;
  const idx = list.findIndex(item => {
    const s = item?.selection ?? item;
    if (!s || !sel) return false;
    if (s.snapshotIndex != null && sel.snapshotIndex != null) {
      return s.snapshotIndex === sel.snapshotIndex && s.hitKey === sel.hitKey;
    }
    return s.hitKey === sel.hitKey && (sel.targetId == null || s.targetId === sel.targetId);
  });
  return {
    total: list.length,
    index: idx >= 0 ? idx : 0,
    prev: idx > 0 ? list[idx - 1] : null,
    next: idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null,
  };
});

const visibleSteps = computed(() => {
  const steps = resolvedDetail.value?.steps ?? [];
  return steps.filter(s => s.stepKind !== 'native-base-formula' && s.stepKind !== 'base-minimum');
});

const visibleSettlementRows = computed(() => {
  const rows = resolvedDetail.value?.settlement ?? [];
  // Keep settlement block concise when only the trivial applied row exists with no shield/lethal/floor/recorded context
  const hasRich = rows.some(r => r.id !== 'applied');
  return hasRich ? rows : [];
});

const hasSettlementMismatch = computed(() =>
  Boolean(resolvedDetail.value?.warnings?.includes('结算记录不一致'))
);

const appliedLabel = computed(() => {
  const mode = resolvedDetail.value?.result?.critMode;
  if (mode === 'expected') return '期望实扣';
  if (mode === 'none') return '非暴击实扣';
  return '本次实扣';
});

const baseCollapsedSummary = computed(() => {
  const rows = resolvedDetail.value?.baseRows ?? [];
  const baseRow = rows.find(r => r.id === 'base-damage') ?? rows.at(-1);
  return baseRow ? `基础 ${formatLedgerValue(baseRow.value)}` : `${rows.length} 项`;
});

const canOpenGraph = computed(() => {
  const d = resolvedDetail.value;
  return Boolean(d && (d.status === 'ok' || d.status === 'partial') && d.selection?.hitKey != null);
});

const graphDisabledReason = computed(() => {
  const status = resolvedDetail.value?.status;
  if (status === 'stale') return '当前命中属于旧报告版本，无法打开来源图';
  if (status === 'ambiguous') return '存在多笔同键命中，请先选择唯一一笔';
  if (!resolvedDetail.value || status === 'missing') return '无有效命中记录，无法追溯来源图';
  return '';
});

function hasRowDetails(row) {
  return Boolean((row?.children?.length ?? 0) > 0 || (row?.inputs?.length ?? 0) > 0);
}

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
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
  return rawKey || '未知';
}

function resolvePetName(petInstId, petId) {
  const parsed = /^pet:[^:]+:(\d+)$/.exec(String(petInstId ?? '').trim());
  const resolvedId = petId ?? (parsed ? Number(parsed[1]) : null);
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

function resolveProviderName(providerKey) {
  if (!providerKey) return '来源未标注';
  const str = String(providerKey);
  if (str.startsWith('kibo:')) return resolvePetName(null, Number(str.slice(5)));
  if (str.startsWith('pet:')) return resolvePetName(str, null);
  if (str.startsWith('abyss:')) return `深渊环境 #${str.slice(6)}`;
  return resolveHeroName(str);
}

const ORIGIN_MAP = {
  mark: '印记',
  'kibo-passive': '奇波被动',
  soulessence: '灵子',
  'equipment-set': '装备套装',
  'equipment-grade': '装备品阶',
  skill: '技能',
  debuff: '减益',
  'abyss-entry': '深渊环境',
  'hero-grade': '定弦',
  self: '自身',
};

function resolveOriginName(origin) {
  return ORIGIN_MAP[origin] ?? (origin ? String(origin) : '增益');
}

const STEP_LABELS = {
  'native-base-formula': '基础伤害',
  'base-minimum': '基础保底',
  world: '世界修正',
  'unified-defense': '防御区',
  'mastery-critical': '超限会心',
  element: '属性增减',
  general: '通用增减',
  mastery: '超限强度',
  'hit-location': '命中部位',
  'ordinary-critical': '普通暴击',
  'hp-level-pressure': '等级压制',
  restraint: '克制',
  'post-minimum': '结算前保底',
  miscellaneous: '其他修正',
  break: '击破增伤',
  'direct-break': '直伤击破',
};

function stepNameLabel(stepKey) {
  return STEP_LABELS[stepKey] ?? (stepKey || '乘区');
}

const targetDisplay = computed(() => {
  const t = resolvedDetail.value?.context?.target;
  if (!t) return '目标未记录';
  if (t.name && String(t.name) !== String(t.id)) return t.name;
  return props.report?.targetEnemyPreset?.name ?? (t.id != null ? `目标 ${t.id}` : '目标未记录');
});

const sourceDisplay = computed(() => {
  const src = resolvedDetail.value?.context?.source;
  if (!src) return '未知来源';
  if (src.kind === 'pet') return resolvePetName(src.executionEntityId ?? src.id, null);
  if (src.kind === 'summon') return `召唤物 ${src.id ?? ''}`.trim();
  if (src.kind === 'independent') return `独立实例 ${src.id ?? ''}`.trim();
  return src.name && src.name !== src.id ? src.name : resolveHeroName(src.actorId ?? src.id);
});

const ownerDisplay = computed(() => {
  const ownerId = resolvedDetail.value?.context?.ownerActorId;
  if (!ownerId) return '';
  return resolveHeroName(ownerId);
});

const skillDisplay = computed(() => {
  const ctx = resolvedDetail.value?.context;
  const sk = ctx?.skill;
  const clean = s => {
    const t = String(s ?? '').trim();
    return t && !isCnDeveloperPlaceholderName(t) ? t : '';
  };
  const variant = clean(ctx?.variantName ?? sk?.variantName);
  const family = clean(ctx?.familyName ?? sk?.familyName);
  const standard = clean(sk?.standardName);
  const name = clean(sk?.name);
  if (variant && family && variant !== family) return `${variant} · ${family}`;
  if (variant) return variant;
  if (family && name && family !== name) return `${family} · ${name}`;
  if (family) return family;
  if (standard && name && standard !== name) return `${standard} · ${name}`;
  if (standard || name) return standard || name;
  const actName = clean(ctx?.associatedAction?.name);
  if (actName) return actName;
  return ctx?.skillId != null ? `技能 #${ctx.skillId}` : '未记录技能';
});

const DAMAGE_MODE_LABELS = {
  direct: '直伤',
  overdrive: '超限',
  real: '真伤',
  other: '未归类',
};

const DAMAGE_MODE_COLORS = {
  direct: 'var(--sec01)',
  overdrive: 'var(--cn-special)',
  real: 'var(--warn)',
  other: 'var(--muted)',
};

const ELEMENT_LABELS = {
  fire: '火', wind: '风', earth: '地', wood: '木', ice: '冰',
  water: '水', thunder: '雷', light: '光', dark: '暗', wu: '无', physical: '物理',
};

const ELEMENT_COLORS = {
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

const damageModeBadge = computed(() => {
  const ctx = resolvedDetail.value?.context;
  const rawMode = ctx?.damageMode;
  const key = rawMode === 'direct' || rawMode === 'overdrive' || rawMode === 'real' ? rawMode : 'other';
  const label = (typeof ctx?.damageModeLabel === 'string' && ctx.damageModeLabel.trim())
    ? ctx.damageModeLabel.trim()
    : (DAMAGE_MODE_LABELS[key] ?? '未归类');
  return { key, label, colorVar: DAMAGE_MODE_COLORS[key] ?? 'var(--muted)' };
});

const elementBadge = computed(() => {
  const ctx = resolvedDetail.value?.context;
  const rawKey = ctx?.elementKey ?? ctx?.element ?? null;
  const key = rawKey && Object.hasOwn(ELEMENT_COLORS, rawKey) ? rawKey : 'unknown';
  const label = (typeof ctx?.elementLabel === 'string' && ctx.elementLabel.trim())
    ? ctx.elementLabel.trim()
    : (rawKey && ELEMENT_LABELS[rawKey] ? ELEMENT_LABELS[rawKey] : '未记录');
  return { key, label, colorVar: ELEMENT_COLORS[key] ?? 'var(--muted)' };
});

const modeBadgeStyle = computed(() => ({
  backgroundColor: damageModeBadge.value.colorVar,
  borderColor: damageModeBadge.value.colorVar,
  color: 'var(--surface)',
}));

const elementBadgeStyle = computed(() => ({
  backgroundColor: 'var(--surface)',
  borderColor: elementBadge.value.colorVar,
  color: elementBadge.value.colorVar,
}));

function formatTimeMs(ms) {
  if (!Number.isFinite(Number(ms))) return '—';
  return `${(Number(ms) / 1000).toFixed(3)}s`;
}

function hasKnownFactor(step) {
  return Boolean(
    step?.factor?.availability === 'known' &&
    step.factor.raw != null &&
    Number.isFinite(Number(step.factor.raw)),
  );
}

function isNeutralFactor(raw) {
  const n = Number(raw);
  return Number.isFinite(n) && Math.abs(n - 1) <= 1e-6;
}

function formatFactor(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return '—';
  return `×${n.toFixed(3)}`;
}

function formatRatio(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return '—';
  const pct = n * 100;
  if (pct !== 0 && Math.abs(pct) < 0.01) return pct > 0 ? '<0.01%' : '>-0.01%';
  return `${Number(pct.toFixed(2))}%`;
}

function formatBps(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return '—';
  const pct = n / 100;
  if (pct !== 0 && Math.abs(pct) < 0.01) return pct > 0 ? '<0.01%' : '>-0.01%';
  return `${Number(pct.toFixed(2))}%`;
}

function formatRawNumber(raw, unit) {
  if (typeof raw === 'boolean') return raw ? '是' : '否';
  if (typeof raw === 'string') return raw;
  const n = Number(raw);
  if (!Number.isFinite(n)) return String(raw);
  if (unit === 'hp') return formatInt(n);
  if (unit === 'factor') return formatFactor(n);
  if (unit === 'ratio') return formatRatio(n);
  if (unit === 'basis-points') return formatBps(n);
  if (unit === 'damage' || unit === 'attribute') return formatStat(n);
  return formatStat(n);
}

function formatLedgerValue(val) {
  if (!val) return '— 未记录';
  if (val.availability === 'not-applicable') return '不适用';
  if (val.availability === 'missing' || val.raw == null) return '— 未记录';
  const formatted = formatRawNumber(val.raw, val.unit);
  if (val.availability === 'unverified') return `${formatted}（待确认）`;
  return formatted;
}

function formatCritSide(val) {
  if (!val || val.availability !== 'known' || val.raw == null) return '—';
  return formatInt(val.raw);
}

function formatSettlementValue(row) {
  if (row.id === 'shield-absorbed' && row.value?.unit === 'boolean' && row.value.raw === true) {
    return '次数盾阻挡';
  }
  return formatLedgerValue(row.value);
}

function exactTooltip(val) {
  if (!val || val.raw == null || typeof val.raw !== 'number') return undefined;
  const formatted = formatRawNumber(val.raw, val.unit);
  const rawStr = String(val.raw);
  return rawStr !== formatted ? `完整原值：${rawStr}` : undefined;
}

function stepSummaryText(step) {
  if (step.stepKind === 'ordinary-critical') {
    const crit = resolvedDetail.value?.result?.crit;
    const parts = [];
    if (step.summary) parts.push(step.summary);
    if (crit?.criticalChance != null) parts.push(formatRatio(crit.criticalChance));
    if (crit?.effectiveCriticalDamage != null) parts.push(`${Number(crit.effectiveCriticalDamage).toFixed(2)} 倍`);
    return parts.join(' · ');
  }
  if (step.summary) return step.summary;
  const count = step.inputs?.length ?? 0;
  return count > 0 ? `${count} 项战时修正` : '';
}

function formatInputTitle(inp) {
  const provider = inp.providerKey ? resolveProviderName(inp.providerKey) : '';
  const base = inp.label || '属性修正';
  return provider ? `${provider} · ${base}` : base;
}

function formatInputMeta(inp) {
  const parts = [];
  if (inp.side === 'attacker') parts.push('攻方');
  else if (inp.side === 'target') parts.push('目标');
  if (inp.summary) parts.push(inp.summary);
  if (inp.origin) parts.push(resolveOriginName(inp.origin));
  if (inp.effectId) parts.push(String(inp.effectId));
  return parts.join(' · ');
}

function modifierNodeIdForInput(inp) {
  const ev = inp?.value?.evidenceRef ?? inp?.evidence?.[0];
  if (!ev || ev.table !== 'snapshots' || ev.index == null || ev.stepOrdinal == null || ev.inputOrdinal == null) {
    return null;
  }
  const innerKey = JSON.stringify([ev.index, ev.stepOrdinal, ev.inputOrdinal]);
  return JSON.stringify([effectiveRevision.value, 'modifier', innerKey]);
}

function formatEvidenceRef(ev) {
  if (!ev || typeof ev !== 'object') return String(ev ?? '');
  const parts = [ev.table ?? 'record'];
  if (ev.index != null) parts.push(`#${ev.index}`);
  if (ev.stepOrdinal != null) parts.push(`step[${ev.stepOrdinal}]`);
  if (ev.inputOrdinal != null) parts.push(`in[${ev.inputOrdinal}]`);
  if (ev.field) parts.push(ev.field);
  return parts.join(' · ');
}

function handleOpenGraphClick(event) {
  if (!canOpenGraph.value) return;
  emit('open-graph', {
    selection: resolvedDetail.value.selection,
    origin: props.origin,
    opener: event?.currentTarget ?? openGraphBtnRef.value,
    nodeId: null,
  });
}

function openGraphAtNode(nodeId, event) {
  if (!canOpenGraph.value) return;
  emit('open-graph', {
    selection: resolvedDetail.value.selection,
    origin: props.origin,
    opener: event?.currentTarget ?? openGraphBtnRef.value,
    nodeId,
  });
}
</script>

<style scoped>
.cn-hit-ledger {
  position: relative;
  display: flex;
  flex-direction: column;
  container-type: inline-size;
  min-width: 0;
  min-height: 0;
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.ledger-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 32px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
}

.ledger-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 28px;
  padding: 2px 6px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.ledger-back-btn:hover {
  background: var(--panel);
  color: var(--ink);
}

.ledger-back-btn:focus-visible,
.ledger-step-btn:focus-visible,
.ledger-step-count:focus-visible,
.ledger-group-toggle:focus-visible,
.ledger-row.is-expandable:focus-visible,
.ledger-node-jump-btn:focus-visible,
.ledger-graph-btn:focus-visible,
.ledger-candidate-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.ledger-nav-title {
  font-family: var(--f-display);
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.ledger-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.ledger-step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  cursor: pointer;
}

.ledger-step-btn:hover:not(:disabled) {
  background: var(--panel);
}

.ledger-step-btn:disabled {
  color: var(--muted);
  border-color: var(--line);
  cursor: not-allowed;
}

.ledger-step-count {
  min-width: 34px;
  height: 26px;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  font-family: var(--f-mono);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ledger-step-count:hover:not(.is-static) {
  background: var(--panel);
  color: var(--ink);
}

.ledger-step-count.is-static {
  cursor: default;
}

.ledger-status-strip {
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: var(--r-btn);
  font-size: 12px;
  line-height: 18px;
  font-weight: 600;
}

.ledger-status-strip.is-stale {
  background: var(--warn-soft);
  color: var(--warn);
  border-left: 2px solid var(--warn);
}

.ledger-status-strip.is-updating {
  background: var(--focus-soft);
  color: var(--slot-a);
  border-left: 2px solid var(--slot-a);
}

.ledger-empty-box {
  padding: 12px 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--body);
}

.ledger-empty-box strong {
  color: var(--ink);
  font-weight: 600;
}

.ledger-empty-box p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.ledger-candidate-list {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ledger-candidate-btn {
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  cursor: pointer;
}

.ledger-candidate-btn:hover {
  background: var(--panel);
}

.ledger-scroll-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  padding-bottom: 12px;
  min-width: 0;
}

.ledger-warnings {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border-left: 3px solid var(--warn);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
  line-height: 18px;
}

.ledger-warning-line {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}

.ledger-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
  min-width: 0;
}

.ledger-timestamp-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  color: var(--muted);
}

.ledger-kv-list {
  margin: 2px 0 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ledger-kv-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 8px;
  align-items: baseline;
  min-height: 22px;
  font-size: 13px;
  line-height: 20px;
}

.ledger-kv-row dt {
  color: var(--muted);
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
}

.ledger-kv-row dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  word-break: break-word;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
}

.ledger-id-tag {
  font-size: 12px;
  color: var(--muted);
}

.ledger-result {
  padding-top: 2px;
  gap: 6px;
}

.ledger-hero {
  container-name: cn-ledger-hero;
  container-type: inline-size;
}

.ledger-main-number {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 8px;
  min-height: 38px;
  padding: 2px 0;
}

.ledger-hero-badges {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  flex: 0 0 auto;
}

.ledger-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 8px;
  border: 1px solid currentColor;
  border-radius: 4px;
  font-family: var(--f-sans);
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  white-space: nowrap;
  box-sizing: border-box;
}

.ledger-badge.is-mode {
  min-width: 48px;
}

.ledger-badge.is-element {
  min-width: 34px;
}

.ledger-hero-amount {
  display: inline-flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  margin-left: auto;
  min-width: 0;
}

@container cn-ledger-hero (max-width: 320px) {
  .ledger-hero-amount {
    flex-basis: 100%;
    margin-left: 0;
    justify-content: space-between;
  }
}

.ledger-main-label {
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  color: var(--body);
  white-space: nowrap;
}

.ledger-main-value {
  font-size: 24px;
  line-height: 30px;
  font-weight: 700;
  color: var(--mark-deep);
  text-align: right;
  white-space: nowrap;
}

.ledger-crit-section {
  padding-top: 2px;
}

.ledger-mismatch-row {
  padding: 6px 8px;
  border-left: 3px solid var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-size: 12px;
  line-height: 18px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ledger-crit-compare {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.crit-compare-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}

.crit-compare-cell {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  color: var(--muted);
}

.crit-compare-cell.is-active {
  color: var(--ink);
}

.crit-compare-cell strong {
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--ink);
}

.crit-compare-sep {
  color: var(--line-field);
}

.ledger-crit-note {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.ledger-group-static-title {
  margin: 0;
  min-height: 28px;
  display: flex;
  align-items: center;
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  color: var(--ink);
}

.ledger-group-toggle {
  width: 100%;
  min-height: 32px;
  padding: 2px 0;
  border: 0;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--f-sans);
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}

.ledger-group-toggle:hover {
  background: var(--panel);
}

.ledger-group-title {
  flex: 1 1 auto;
}

.ledger-group-collapsed-meta {
  font-size: 12px;
  color: var(--muted);
  font-weight: 600;
}

.ledger-chevron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  flex: 0 0 14px;
  color: var(--muted);
  font-size: 11px;
  transition: transform var(--motion-duration) var(--motion-ease);
}

.ledger-chevron.is-open {
  transform: rotate(90deg);
}

.ledger-tree-list,
.ledger-sub-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.ledger-sub-list.is-depth-1 {
  padding-left: 10px;
  border-left: 1px solid var(--line);
  margin-left: 6px;
}

.ledger-sub-list.is-depth-2 {
  padding-left: 10px;
  border-left: 1px solid var(--line);
  margin-left: 6px;
}

.ledger-tree-node {
  min-width: 0;
}

.ledger-row {
  width: 100%;
  min-height: 28px;
  padding: 4px 2px;
  border: 0;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px;
  gap: 8px;
  align-items: center;
  text-align: left;
  font-family: var(--f-sans);
}

.ledger-row.is-formula {
  min-height: 40px;
}

.ledger-row.is-sub,
.ledger-row.is-detail {
  min-height: 24px;
  padding: 3px 2px;
}

.ledger-row.is-expandable {
  cursor: pointer;
}

.ledger-row.is-expandable:hover {
  background: var(--panel);
}

.ledger-row.is-lethal {
  background: var(--mark-soft);
  color: var(--mark-deep);
  padding-inline: 6px;
}

.ledger-row.is-post-kill {
  background: var(--mark-soft);
  color: var(--mark-deep);
  padding-inline: 6px;
}

.ledger-row.is-applied-row .ledger-row-label,
.ledger-row.is-applied-row .ledger-row-value {
  font-weight: 700;
  color: var(--mark-deep);
}

.ledger-row-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.ledger-row-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ledger-row-label {
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: inherit;
  word-break: break-word;
}

.ledger-row.is-detail .ledger-row-label,
.ledger-row.is-sub .ledger-row-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--body);
}

.ledger-row-summary {
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  color: var(--muted);
  word-break: break-word;
}

.ledger-row-value {
  text-align: right;
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.ledger-row-value.is-gain {
  color: var(--slot-a);
}

.ledger-row-value.is-not-applicable {
  color: var(--muted);
  font-weight: 500;
}

.ledger-row-value.is-missing {
  color: var(--muted);
  font-weight: 400;
}

.ledger-row-value-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  min-width: 0;
}

.ledger-node-jump-btn {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ledger-node-jump-btn:hover {
  background: var(--panel);
  color: var(--ink);
  border-color: var(--muted);
}

.ledger-step-nums {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  min-width: 0;
}

.ledger-factor {
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--slot-a);
  white-space: nowrap;
}

.ledger-factor.is-neutral {
  font-weight: 500;
  color: var(--muted);
}

.ledger-cumulative {
  font-size: 11.5px;
  line-height: 16px;
  color: var(--muted);
  white-space: nowrap;
}

.ledger-cumulative.is-primary {
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--ink);
}

.ledger-muted-line {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.ledger-evidence {
  font-size: 12px;
  color: var(--muted);
}

.ledger-evidence summary {
  min-height: 28px;
  display: flex;
  align-items: center;
  cursor: pointer;
  color: var(--body);
  font-weight: 500;
}

.ledger-evidence-grid {
  margin: 6px 0 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ledger-evidence-grid > div {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 6px;
}

.ledger-evidence-grid dt {
  color: var(--muted);
}

.ledger-evidence-grid dd {
  margin: 0;
  color: var(--body);
  word-break: break-all;
}

.ledger-evidence-refs {
  margin: 6px 0 0;
  padding-left: 16px;
  font-size: 11px;
  line-height: 16px;
  color: var(--muted);
  word-break: break-all;
}

.ledger-footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  min-height: 52px;
  padding: 8px 0;
  background: var(--surface);
  border-top: 1px solid var(--line);
  box-shadow: 0 14px 0 var(--surface);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ledger-graph-btn {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--sel);
  border-radius: var(--r-btn);
  background: var(--sel);
  color: var(--on-sel);
  font-family: var(--f-sans);
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background var(--motion-duration) var(--motion-ease), border-color var(--motion-duration) var(--motion-ease);
}

.ledger-graph-btn:hover:not(.is-disabled) {
  filter: brightness(1.08);
}

.ledger-graph-btn:active:not(.is-disabled) {
  box-shadow: inset 0 0 0 1px var(--on-sel);
}

.ledger-graph-btn.is-disabled {
  background: var(--panel);
  border-color: var(--line-field);
  color: var(--muted);
  cursor: not-allowed;
}

.ledger-graph-icon {
  flex: 0 0 16px;
}

.ledger-footer-reason {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.mono {
  font-family: var(--f-mono);
}

.muted {
  color: var(--muted);
}

.sep {
  color: var(--muted);
}

@container (max-width: 320px) {
  .ledger-nav {
    flex-wrap: wrap;
  }

  .ledger-kv-row {
    grid-template-columns: 56px minmax(0, 1fr);
    gap: 6px;
  }

  .ledger-node-jump-btn,
  .ledger-step-btn {
    min-width: 32px;
    min-height: 32px;
  }
}

@container (max-width: 272px) {
  .ledger-kv-row,
  .ledger-row {
    grid-template-columns: 1fr;
    gap: 2px;
  }

  .ledger-row-value,
  .ledger-step-nums {
    text-align: left;
    align-items: flex-start;
  }
}
</style>
