<template>
  <section v-if="detail" class="review-detail" aria-label="复盘详情" data-testid="cn-timeline-review-detail">
    <header>
      <strong>{{ detail.title ?? (detail.kind === 'hit' ? '命中结算' : '状态变化') }} · {{ formatTime(detail.timeMs) }}</strong>
      <button type="button" aria-label="关闭复盘详情" @click="emit('close')">关闭</button>
    </header>
    <div v-if="entries.length > 1" class="event-selector">
      <span class="event-selector-label">{{ eventSelectorName }}</span>
      <div
        class="event-selector-list"
        role="listbox"
        :aria-label="eventSelectorName"
        data-testid="cn-timeline-review-event"
      >
        <button
          v-for="(entry, i) in entries"
          :key="entry.id"
          type="button"
          role="option"
          class="event-selector-btn"
          :class="{ 'is-active': index === i }"
          :aria-selected="index === i"
          :data-entry-index="i"
          @click="index = i"
        >
          {{ i + 1 }} · {{ entry.title ?? entry.sourceName ?? entry.changes?.[0]?.label }}<template v-if="eventSelectorName === '附近回执'"> · {{ formatTime(entry.timeMs) }}</template>
        </button>
      </div>
    </div>
    <CnRecoveredEventDetail v-if="detail.capturedEvent" :key="detail.id" :event="detail.capturedEvent" :participants="detail.participants" />
    <dl v-if="!detail.capturedEvent || sourceAction">
      <template v-if="detail.sourceName"><dt>施放者</dt><dd>{{ detail.sourceName }}</dd></template>
      <template v-if="detail.targetName"><dt>目标</dt><dd>{{ detail.targetName }}</dd></template>
      <template v-if="sourceAction || detail.sourceSkillId">
        <dt>来源</dt>
        <dd>
          {{ sourceAction?.name ?? '技能' }}<small v-if="detail.sourceSkillId"> · {{ detail.sourceSkillId }}</small>
          <button v-if="sourceAction" type="button" data-testid="cn-timeline-review-locate"
            @click="emit('locate', sourceAction.id)">定位动作</button>
        </dd>
      </template>
      <template v-if="detail.endMs != null">
        <dt>{{ detail.activeAtScenarioEnd ? '已观察到' : '结束' }}</dt>
        <dd>{{ formatTime(detail.endMs) }}<small v-if="detail.activeAtScenarioEnd"> · {{ detail.kind === 'cooldown' ? '轴末仍在恢复' : '轴末仍有效' }}</small></dd>
      </template>
      <template v-for="(change, i) in detail.changes" :key="i">
        <dt>{{ change.label }}</dt>
        <dd>
          {{ format(change.before) }} → {{ format(change.after) }}
          <small v-if="detail.kind === 'hit' && change.calculated != null">
            · 计算量 {{ format(change.calculated) }} · 实际减少 {{ format(change.before - change.after) }}
          </small>
        </dd>
      </template>
      <template v-if="detail.baseDurationMs != null">
        <dt>基础冷却</dt><dd>{{ formatTime(detail.baseDurationMs) }}</dd>
      </template>
      <template v-if="detail.sourceElementId"><dt>来源元素</dt><dd>{{ detail.sourceElementId }}</dd></template>
      <template v-if="detail.causedByHitKey || detail.sourceListenerId || detail.condition">
        <dt>触发条件</dt>
        <dd data-testid="cn-timeline-review-condition">
          <span v-if="detail.causedByHitKey">来源命中 {{ detail.causedByHitKey }}</span>
          <span v-if="detail.sourceListenerId"> · 监听 {{ detail.sourceListenerId }}</span>
          <span v-if="detail.condition">{{ printCondition(detail.condition) }}</span>
        </dd>
      </template>
    </dl>
    <details v-if="detail.lifecycle?.length || detail.cooldownTransitions?.length || detail.hitKey || detail.sourceKey">
      <summary>结算回执</summary>
      <ul v-if="detail.lifecycle?.length">
        <li v-for="event in detail.lifecycle" :key="event.eventId">
          {{ formatTime(event.timeMs) }} · {{ effectEventName[event.type] ?? event.type }}
          {{ format(event.stackBefore) }} → {{ format(event.stackAfter) }} 层
        </li>
      </ul>
      <ul v-if="detail.cooldownTransitions?.length">
        <li v-for="(row, position) in detail.cooldownTransitions" :key="position">
          {{ formatTime(row.timeMs) }} · {{ cooldownEventName[row.kind] }}
          <template v-if="row.after.mode === 'charge'">
            {{ row.before.count }} → {{ row.after.count }}/{{ row.after.maximum }} 层充能
          </template>
          <template v-else>{{ formatTime(Math.max(0, row.before.remainingMs)) }} → {{ formatTime(Math.max(0, row.after.remainingMs)) }}</template>
        </li>
      </ul>
      <p v-if="detail.hitKey">{{ detail.hitKey }}</p>
      <p v-if="detail.sourceKey">{{ detail.sourceKey }}</p>
    </details>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import CnRecoveredEventDetail from './CnRecoveredEventDetail.vue';

const props = defineProps({
  entries: { type: Array, required: true },
  actions: { type: Array, required: true },
});
const emit = defineEmits(['close', 'locate']);
const index = ref(0);
watch(() => props.entries, () => { index.value = 0; });
const detail = computed(() => props.entries[index.value] ?? props.entries[0]);
const eventSelectorName = computed(() => props.entries.some(entry => entry.timeMs !== props.entries[0]?.timeMs) ? '附近回执' : '同刻事件');
const sourceAction = computed(() => props.actions.find(action => action.id === detail.value?.sourceActionId));
const numbers = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const format = value => Number.isFinite(value) ? numbers.format(value) : '—';
const formatTime = timeMs => format(timeMs / 1000) + ' 秒';
const printCondition = condition => typeof condition === 'string' ? condition : JSON.stringify(condition);
const effectEventName = {
  EFFECT_INHERITED: '继承', EFFECT_APPLIED: '施加', EFFECT_REFRESHED: '刷新',
  EFFECT_TRANSFERRED: '转移', EFFECT_REMOVED: '移除', EFFECT_EXPIRED: '到期',
};
const cooldownEventName = { initial: '初始冷却', cast: '施放', modify: '实际冷却调整', tick: '恢复' };
</script>

<style scoped>
.review-detail {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--line-strong, #526573);
  border-radius: var(--r-card, 6px);
  background: var(--surface, #202b33);
  color: var(--ink, #e8eef2);
  font-family: var(--f-sans, inherit);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.review-detail header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.review-detail strong { color: var(--ink, #ffddbb); font-weight: 700; }
.review-detail button {
  padding: 2px 7px;
  border: 1px solid var(--line-field, #61747e);
  border-radius: var(--r-btn, 4px);
  background: var(--panel, #263841);
  color: var(--ink, #e8eef2);
  font: inherit;
  cursor: pointer;
}
.event-selector {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 8px;
}
.event-selector-label {
  font-size: 11px;
  color: var(--muted, #9fb0ba);
}
.event-selector-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.event-selector-btn.is-active {
  border-color: var(--mark, #b8332a);
  background: var(--mark-soft, rgba(184, 51, 42, 0.14));
  color: var(--mark, #b8332a);
  font-weight: 600;
}
.review-detail button:hover,
.review-detail button:focus-visible {
  border-color: var(--focus, #79c7b9);
  background: var(--focus-soft, rgba(121, 199, 185, 0.14));
  outline: none;
}
.review-detail button, .review-detail summary { cursor: pointer; }
.review-detail dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 10px; margin: 8px 0 4px; }
.review-detail dt, .review-detail small { color: var(--muted, #afc4cd); }
.review-detail dd { margin: 0; color: var(--body, inherit); }
.review-detail dd button { margin-inline-start: 6px; }
.review-detail ul { padding-inline-start: 18px; margin: 4px 0; color: var(--body, inherit); }
.review-detail p { margin: 4px 0; color: var(--body, inherit); }
</style>
