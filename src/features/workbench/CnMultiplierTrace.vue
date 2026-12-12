<template>
  <section class="cn-multiplier-trace" data-testid="cn-multiplier-trace">
    <div v-if="!hasTrace" class="trace-empty">当前命中未携带乘区拆解 trace。</div>
    <template v-else>
      <div class="trace-formula" data-testid="cn-trace-formula">
        <span class="trace-formula-chip">基础 {{ formatStat(baseValue) }}</span>
        <template v-for="step in activeSteps" :key="step.key">
          <span class="trace-op">×</span>
          <span class="trace-formula-step">{{ step.label }} {{ formatMultiplier(step.multiplier) }}</span>
        </template>
        <span class="trace-op">=</span>
        <strong class="trace-formula-final">{{ formatInt(finalDamage) }}</strong>
      </div>

      <div class="trace-cards" data-testid="cn-trace-active-cards">
        <article class="trace-card is-base">
          <header>
            <span class="trace-card-label">基础伤害</span>
            <span v-if="formulaId != null" class="trace-card-meta">#{{ formulaId }}</span>
          </header>
          <strong class="trace-card-mult">{{ formatStat(baseValue) }}</strong>
          <div v-if="baseProviders.length" class="trace-pills">
            <span v-for="pill in baseProviders" :key="pill.id" class="trace-pill">{{ pill.text }}</span>
          </div>
        </article>

        <article
          v-for="step in activeSteps"
          :key="step.key"
          class="trace-card"
          :class="{ 'is-crit': step.key === 'ordinary-critical' && hit?.critical }"
          :data-trace-step="step.key"
        >
          <header>
            <span class="trace-card-label">{{ step.label }}</span>
            <span class="trace-card-meta">→ {{ formatStat(step.cumulative) }}</span>
          </header>
          <strong class="trace-card-mult">{{ formatMultiplier(step.multiplier) }}</strong>
          <div v-if="step.providers.length" class="trace-pills">
            <span v-for="pill in step.providers" :key="pill.id" class="trace-pill">{{ pill.text }}</span>
          </div>
        </article>
      </div>

      <details v-if="neutralSteps.length" class="trace-neutral-fold" data-testid="cn-trace-neutral-fold">
        <summary>中性乘区 ×1.000（{{ neutralSteps.length }} 项）</summary>
        <div class="trace-neutral-list">
          <span v-for="step in neutralSteps" :key="step.key" class="trace-neutral-chip">
            {{ step.label }} · {{ formatMultiplier(step.multiplier) }}
          </span>
        </div>
      </details>

      <div v-if="propertyTags.length" class="trace-tags">
        <span class="trace-tags-label">技能标签：</span>
        <span v-for="tag in propertyTags" :key="tag" class="trace-tag-chip">{{ tag }}</span>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { formatInt, formatMultiplier, formatStat } from './cnDisplayFormat';

const props = defineProps({
  hit: { type: Object, default: null },
  attributionHit: { type: Object, default: null },
  report: { type: Object, default: null },
  actors: { type: Array, default: () => [] },
});

const stepSpecs = [
  { key: 'base-minimum', breakdownKey: 'baseMinimum', label: '基础保底' },
  { key: 'world', breakdownKey: 'world', label: '世界缩放' },
  { key: 'unified-defense', breakdownKey: 'unifiedDefense', label: '防御区' },
  { key: 'element', breakdownKey: 'element', label: '属性区' },
  { key: 'general', breakdownKey: 'general', label: '通用增伤' },
  { key: 'mastery', breakdownKey: 'mastery', label: '超限强度' },
  { key: 'hit-location', breakdownKey: 'hitLocation', label: '部位区' },
  { key: 'ordinary-critical', breakdownKey: 'ordinaryCritical', label: '暴击区' },
  { key: 'mastery-critical', breakdownKey: null, label: '调谐会心' },
  { key: 'hp-level-pressure', breakdownKey: 'hpLevelPressure', label: '压级压制' },
  { key: 'restraint', breakdownKey: 'restraint', label: '克制区' },
  { key: 'break', breakdownKey: 'break', label: '击破易伤' },
  { key: 'direct-break', breakdownKey: null, label: '直破区' },
  { key: 'post-minimum', breakdownKey: 'postMinimum', label: '保底裁剪' },
  { key: 'miscellaneous', breakdownKey: 'miscellaneous', label: '其他修正' },
];

const specByTraceKey = new Map(stepSpecs.map(s => [s.key, s]));

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolveProviderName(providerKey) {
  if (!providerKey) return '外部增益';
  if (providerKey.startsWith('kibo:')) {
    const petId = Number(providerKey.slice('kibo:'.length));
    const pet = props.report?.nativePets?.instances?.find(p => p.petId === petId);
    return pet?.name ?? `奇波 #${petId}`;
  }
  if (providerKey.startsWith('abyss:')) {
    return `深渊 #${providerKey.slice('abyss:'.length)}`;
  }
  const heroId = normalizeHeroNumericId(providerKey);
  for (const a of props.actors ?? []) {
    if (normalizeHeroNumericId(a.actorId ?? a.characterId ?? a.id) === heroId) {
      return a.displayName ?? a.name ?? String(heroId);
    }
  }
  const rosterMatch = props.report?.playerSwitchState?.roster?.find(
    r => normalizeHeroNumericId(r.actorId ?? r.characterId) === heroId,
  );
  if (rosterMatch?.displayName) return rosterMatch.displayName;
  const passiveMatch = props.report?.passiveStartup?.find(
    p => normalizeHeroNumericId(p.actorId ?? p.characterId) === heroId,
  );
  return passiveMatch?.characterName ?? (heroId != null ? `#${heroId}` : providerKey);
}

function resolveOriginName(origin) {
  return ({
    mark: '印记',
    'kibo-passive': '奇波',
    soulessence: '灵子',
    'equipment-set': '套装',
    'equipment-grade': '品阶',
    skill: '技能',
    debuff: '减益',
    'abyss-entry': '深渊',
  })[origin] ?? '增益';
}

function collectStepProviders(traceStep, stepKey) {
  const pills = [];
  const extItems = (props.attributionHit?.ext ?? []).filter(e => e.stepKey === stepKey);
  if (extItems.length > 0) {
    for (let i = 0; i < extItems.length; i++) {
      const item = extItems[i];
      pills.push({
        id: `ext:${item.providerKey}:${item.effectId ?? i}`,
        text: `${resolveProviderName(item.providerKey)} · ${resolveOriginName(item.origin)} +${formatInt(item.value)}`,
      });
    }
    return pills;
  }
  const selfKey = props.attributionHit?.selfKey ?? null;
  for (let i = 0; i < (traceStep?.bucketInputs ?? []).length; i++) {
    const input = traceStep.bucketInputs[i];
    if (!input || !input.providerKey || (selfKey && input.providerKey === selfKey)) continue;
    pills.push({
      id: `bucket:${input.providerKey}:${input.effectId ?? i}`,
      text: `${resolveProviderName(input.providerKey)} · ${input.label ?? resolveOriginName(input.origin)}`,
    });
  }
  return pills;
}

const parsedTrace = computed(() => {
  const hit = props.hit;
  if (!hit) return null;
  const breakdown = hit.calculationBreakdown;
  const trace = Array.isArray(hit.calculationTrace) ? hit.calculationTrace : [];
  const traceByName = new Map(trace.map(t => [t.name, t]));
  const baseStep = traceByName.get('native-base-formula');
  const baseValue = breakdown?.nativeBaseFormula?.value ?? baseStep?.value ?? null;
  if (!Number.isFinite(baseValue)) return null;

  const steps = [];
  let prev = baseValue;

  if (trace.length > 0 && trace.some(t => specByTraceKey.has(t.name))) {
    for (const rawStep of trace) {
      const spec = specByTraceKey.get(rawStep.name);
      if (!spec || !Number.isFinite(rawStep.value)) continue;
      const multiplier = prev > 0 ? rawStep.value / prev : (rawStep.value === prev ? 1 : 0);
      const isNeutral = Math.abs(multiplier - 1) < 0.0005;
      steps.push({
        key: spec.key,
        label: spec.label,
        cumulative: rawStep.value,
        multiplier,
        isNeutral,
        providers: collectStepProviders(rawStep, spec.key),
      });
      prev = rawStep.value;
    }
  } else if (breakdown) {
    for (const spec of stepSpecs) {
      if (!spec.breakdownKey) continue;
      const val = breakdown[spec.breakdownKey];
      if (!Number.isFinite(val)) continue;
      const multiplier = prev > 0 ? val / prev : (val === prev ? 1 : 0);
      const isNeutral = Math.abs(multiplier - 1) < 0.0005;
      steps.push({
        key: spec.key,
        label: spec.label,
        cumulative: val,
        multiplier,
        isNeutral,
        providers: collectStepProviders(traceByName.get(spec.key), spec.key),
      });
      prev = val;
    }
  }

  return {
    formulaId: breakdown?.nativeBaseFormula?.formulaId ?? baseStep?.formulaId ?? null,
    baseValue,
    baseProviders: collectStepProviders(baseStep, 'native-base-formula'),
    steps,
    activeSteps: steps.filter(s => !s.isNeutral),
    neutralSteps: steps.filter(s => s.isNeutral),
    propertyTags: breakdown?.propertyTags?.tags ?? [],
  };
});

const hasTrace = computed(() => Boolean(parsedTrace.value));
const formulaId = computed(() => parsedTrace.value?.formulaId ?? null);
const baseValue = computed(() => parsedTrace.value?.baseValue ?? null);
const baseProviders = computed(() => parsedTrace.value?.baseProviders ?? []);
const activeSteps = computed(() => parsedTrace.value?.activeSteps ?? []);
const neutralSteps = computed(() => parsedTrace.value?.neutralSteps ?? []);
const propertyTags = computed(() => parsedTrace.value?.propertyTags ?? []);
const finalDamage = computed(() => {
  const hit = props.hit;
  if (Number.isFinite(props.attributionHit?.final)) return props.attributionHit.final;
  if (Number.isFinite(hit?.delta)) return hit.delta;
  return null;
});
</script>

<style scoped>
.cn-multiplier-trace {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.trace-empty {
  padding: 10px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
  color: var(--muted);
  font-size: 12px;
}

.trace-formula {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 8px 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  font-family: var(--f-mono);
  font-size: 12px;
  color: var(--body);
}

.trace-formula-chip,
.trace-formula-step {
  padding: 2px 6px;
  border-radius: var(--r-btn);
  background: var(--surface);
  border: 1px solid var(--line);
}

.trace-formula-final {
  color: var(--ink);
  font-size: 13px;
}

.trace-op {
  color: var(--muted);
}

.trace-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.trace-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
}

.trace-card.is-base {
  background: var(--panel);
}

.trace-card.is-crit {
  border-color: var(--mark);
}

.trace-card header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.trace-card-label {
  font-size: 12px;
  color: var(--muted);
}

.trace-card-meta {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
}

.trace-card-mult {
  font-family: var(--f-mono);
  font-size: 15px;
  color: var(--ink);
}

.trace-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.trace-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px solid var(--focus);
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--ink);
  font-size: 11px;
}

.trace-neutral-fold {
  padding: 6px 10px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 12px;
  color: var(--muted);
}

.trace-neutral-fold summary {
  cursor: pointer;
  color: var(--body);
}

.trace-neutral-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.trace-neutral-chip {
  padding: 2px 6px;
  border-radius: var(--r-btn);
  background: var(--surface);
  border: 1px solid var(--line);
  font-family: var(--f-mono);
  font-size: 11px;
}

.trace-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 11px;
  color: var(--muted);
}

.trace-tag-chip {
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  font-family: var(--f-mono);
}
</style>
