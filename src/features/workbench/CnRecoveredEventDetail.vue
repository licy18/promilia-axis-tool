<template>
  <section class="capture-detail" aria-label="原始战斗事件" data-testid="cn-capture-event-detail">
    <dl>
      <template v-for="[label, value] in fields" :key="label">
        <dt>{{ label }}</dt><dd>{{ value }}</dd>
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

const props = defineProps({ event: { type: Object, required: true }, participants: Map });
const fields = computed(() => describeRecoveredEvent(props.event, props.participants));
const rawOpen = ref(false), compressedOpen = ref(false), observationsOpen = ref(false), elementOpen = ref(false);
</script>

<style scoped>
.capture-detail{min-width:0;overflow-wrap:anywhere;font-size:12px}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:4px 10px;margin:8px 0}
dt{color:#b0c2cf}dd{margin:0;min-width:0}
details{margin:6px 0;padding:4px 7px;border:1px solid #40545e;border-radius:4px}
summary{cursor:pointer}pre{margin:6px 0;max-height:240px;overflow:auto;white-space:pre-wrap}
</style>
