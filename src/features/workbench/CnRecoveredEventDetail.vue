<template>
  <section class="capture-detail" aria-label="原始战斗事件" data-testid="cn-capture-event-detail">
    <dl>
      <template v-for="[label, value] in fields" :key="label">
        <dt>{{ label }}</dt>
        <dd v-if="label === '技能' && skillTag">
          <span v-if="skillTag.named" class="skill-name">{{ skillTag.name }}</span>
          <span v-else class="skill-chip-dashed">{{ skillTag.category }}</span>
          <code v-if="skillTag.idText" class="skill-id-mono">{{ skillTag.idText }}</code>
        </dd>
        <dd v-else>{{ value }}</dd>
      </template>
    </dl>
    <details v-if="event.payload" @toggle="rawOpen = $event.target.open">
      <summary>原始字段</summary>
      <pre v-if="rawOpen">{{ JSON.stringify(event.payload, null, 2) }}</pre>
    </details>
    <details v-if="event.compressedPayload" @toggle="compressedOpen = $event.target.open">
      <summary>压缩字段</summary>
      <pre v-if="compressedOpen">{{ JSON.stringify(event.compressedPayload, null, 2) }}</pre>
    </details>
    <details v-if="event.observations?.length > 1" @toggle="observationsOpen = $event.target.open">
      <summary>双向原始观测</summary>
      <pre v-if="observationsOpen">{{ JSON.stringify(event.observations, null, 2) }}</pre>
    </details>
    <details v-if="event.damageElement?.evidence" @toggle="elementOpen = $event.target.open">
      <summary>伤害元素关联依据</summary>
      <pre v-if="elementOpen">{{ JSON.stringify(event.damageElement.evidence, null, 2) }}</pre>
    </details>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { describeRecoveredEvent } from '../../domain/cnRecoveredBattleEvents';
import { formatSkillLabel } from './cnDisplayFormat';

const props = defineProps({ event: { type: Object, required: true }, participants: Map });
const fields = computed(() => describeRecoveredEvent(props.event, props.participants));
const skillTag = computed(() => {
  const row = props.event;
  if (!row?.skillLabel && row?.skillId == null) return null;
  return formatSkillLabel(row.skillLabel ?? { skillId: row.skillId });
});
const rawOpen = ref(false), compressedOpen = ref(false), observationsOpen = ref(false), elementOpen = ref(false);
</script>

<style scoped>
.capture-detail {
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--f-sans);
  font-size: 12px;
  color: var(--body);
  font-variant-numeric: tabular-nums;
}

dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 10px;
  margin: 8px 0;
}

dt {
  color: var(--muted);
}

dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.skill-chip-dashed {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px dashed var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  line-height: 1.3;
}

.skill-id-mono {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
}

details {
  margin: 6px 0;
  padding: 6px 9px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
  color: var(--body);
}

summary {
  cursor: pointer;
  color: var(--ink);
  font-weight: 500;
}

pre {
  margin: 6px 0;
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--ink);
}
</style>
