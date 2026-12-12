<template>
  <Teleport to="body">
    <div v-if="visible" class="team-bonus-backdrop" :data-theme="theme"
      @click.self="emit('close')">
      <section ref="dialog" class="team-bonus-dialog" role="dialog" aria-modal="true" tabindex="-1" aria-label="队伍图腾与图鉴"
        data-testid="cn-team-bonus-modal">
        <header class="dialog-head">
          <h3>图腾·图鉴</h3>
          <button ref="closeButton" class="close-button" type="button" aria-label="关闭图腾与图鉴" @click="emit('close')">✕</button>
        </header>
        <nav class="bonus-tabs" role="tablist" aria-label="队伍加成">
          <button v-for="option in tabs" :key="option.id" type="button" role="tab" class="bonus-button"
            :aria-selected="tab === option.id" :data-testid="`cn-team-bonus-tab-${option.id}`" @click="tab = option.id">
            {{ option.label }}
          </button>
        </nav>
        <p v-if="locked" class="scope-note">沿用实录面板，不重复叠加</p>

        <template v-if="tab === 'totems'">
          <div class="bonus-toolbar">
            <div class="toolbar-line">
              <strong>图腾配置预览</strong>
              <button type="button" class="bonus-button" data-testid="cn-totem-max-all" :disabled="locked" @click="maxTotems">一键全满 15 级</button>
              <button type="button" class="bonus-button" data-testid="cn-totem-clear-all" :disabled="locked" @click="setTotems({})">一键清空</button>
            </div>
            <div class="totem-scope" data-testid="cn-totem-scope">
              <span v-if="totemRecipientCount !== null">可计入图腾的队员 {{ totemRecipientCount }} / {{ teamMemberCount }}。 </span>
              <span>图腾仅计入未锁定的公测原表角色。</span>
            </div>
            <div class="bonus-summary" data-testid="cn-totem-summary" aria-live="polite">
              <span v-for="row in totems.displayRows" :key="row.attrId">{{ row.name }} {{ formatBonus(row.value, row.isRatio) }}</span>
              <span v-if="!totems.totalActiveCount">尚未配置图腾等级</span>
            </div>
          </div>
          <div class="bonus-scroll totem-grid" role="tabpanel" aria-label="家园图腾">
            <section v-for="totem in totems.totems" :key="totem.buildId" class="bonus-card">
              <header class="card-head">
                <strong>{{ totem.name }}</strong>
                <small>{{ totem.displayRows.map(row => formatBonus(row.value, row.isRatio)).join(' · ') || totem.description }}</small>
              </header>
              <CnLevelSliderInput :model-value="totem.level" :min="0" :max="totem.maxLevel" unit="级"
                :input-test-id="`cn-totem-level-${totem.buildId}`" :input-aria-label="`${totem.name}等级`"
                :disabled="locked" @update:model-value="setTotems({ ...totems.levelsByBuildId, [totem.buildId]: $event })" />
            </section>
          </div>
        </template>

        <template v-else>
          <div class="bonus-toolbar">
            <div class="toolbar-line">
              <strong>原表候选奖励参考</strong>
              <button type="button" class="bonus-button" data-testid="cn-codex-max-team" :disabled="locked || !teamSpecies.length" @click="setSpeciesBatch(teamSpecies, true)">一键拉满本队图鉴</button>
              <button type="button" class="bonus-button" data-testid="cn-codex-clear-team" :disabled="locked || !teamSpecies.length" @click="setSpeciesBatch(teamSpecies, false)">清空本队</button>
            </div>
            <input v-model="search" type="search" class="species-search" data-testid="cn-codex-search"
              aria-label="搜索其他奇波物种" placeholder="搜索其他物种的名称或 ID" />
          </div>
          <div class="bonus-scroll codex-list" role="tabpanel" aria-label="奇波图鉴">
            <p v-if="!teamSpecies.length" class="scope-note">当前队伍没有出战奇波</p>
            <p v-if="search.trim() && !otherSpecies.length" class="scope-note">没有匹配的其他物种</p>
            <section v-for="species in visibleSpecies" :key="species.speciesId" class="bonus-card"
              :data-testid="`cn-codex-species-${species.speciesId}`">
              <header class="card-head">
                <strong>{{ species.name }} <small v-if="species.inTeam" class="team-tag">本队出战</small></strong>
                <button type="button" class="bonus-button" :disabled="locked || !species.availableRewards.length"
                  @click="setSpeciesBatch([species.speciesId], true)">一键拉满</button>
              </header>
              <small v-if="species.hasDuplicateSourceRows" class="species-note">{{ species.scopeNotice }} 批量拉满跳过有多个候选的等级。</small>
              <small v-if="!species.availableRewards.length" class="species-note">当前物种无原表候选奖励</small>
              <div v-for="[level, candidates] in species.byLevel" :key="level" class="reward-row">
                <small>{{ level }} 级</small>
                <button v-for="reward in candidates" :key="reward.rewardId" type="button" class="bonus-button"
                  :aria-pressed="species.claimedRewardIds.includes(reward.rewardId)" :disabled="locked"
                  :data-testid="`cn-codex-reward-${species.speciesId}-${reward.rewardId}`"
                  @click="toggleReward(species, reward, candidates)">
                  {{ formatReward(reward.attributes) }}{{ candidates.length > 1 ? ` · #${reward.rewardId}` : '' }}
                </button>
              </div>
            </section>
          </div>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import {
  getCnPanelCultivationCatalog,
  normalizeCnHomeTotems,
  normalizeCnPetCodex,
  resolveCnHomeTotemBonuses,
  resolveCnPetCodexBonus,
} from '../../domain/cnPanelCultivation';
import { formatStat } from './cnDisplayFormat';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import { useCnLoadoutModalFocus } from './CnDirectLoadoutModal.vue';

const props = defineProps({
  visible: Boolean,
  locked: Boolean,
  opener: { type: Object, default: null },
  totemRecipientCount: { type: Number, default: null },
  teamMemberCount: { type: Number, default: 0 },
  theme: { type: String, default: 'light' },
  cnHomeTotems: { type: Object, default: null },
  cnPetCodex: { type: Object, default: null },
  petDeployments: { type: Array, default: () => [] },
  pets: { type: Array, default: () => [] },
});
const emit = defineEmits(['close', 'update-totems', 'update-codex']);

const tabs = [{ id: 'totems', label: '家园图腾' }, { id: 'codex', label: '奇波图鉴' }];
const tab = ref('totems');
const search = ref('');
const dialog = ref(null);
const closeButton = ref(null);
useCnLoadoutModalFocus(dialog, {
  initialFocus: closeButton,
  opener: () => props.opener,
  close: () => emit('close'),
});
const { attributeLabels, petCodex } = getCnPanelCultivationCatalog();
const totems = computed(() => resolveCnHomeTotemBonuses(props.cnHomeTotems));
const codex = computed(() => normalizeCnPetCodex(props.cnPetCodex));
const teamSpecies = computed(() => [...new Set(props.petDeployments.map(row => row.petId))]);
const petNames = computed(() => new Map(props.pets.map(pet => [pet.id, pet.name])));
const otherSpecies = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return [];
  return Object.keys(petCodex.rewardsBySpeciesId).map(Number).filter(id =>
    !teamSpecies.value.includes(id) &&
    (String(id).includes(query) || petNames.value.get(id)?.toLowerCase().includes(query)),
  );
});

function groupRewards(availableRewards) {
  const byLevel = new Map();
  for (const reward of availableRewards) {
    if (!byLevel.has(reward.level)) byLevel.set(reward.level, []);
    byLevel.get(reward.level).push(reward);
  }
  return byLevel;
}

const visibleSpecies = computed(() => [...teamSpecies.value, ...otherSpecies.value].map(petId => {
  const resolved = resolveCnPetCodexBonus({ petId, cnPetCodex: codex.value });
  return {
    ...resolved,
    name: petNames.value.get(petId) ?? `物种 #${petId}`,
    inTeam: teamSpecies.value.includes(petId),
    byLevel: groupRewards(resolved.availableRewards),
  };
}));

watch(() => props.visible, visible => {
  if (!visible) return;
  tab.value = 'totems';
  search.value = '';
}, { immediate: true });

function formatBonus(value, isRatio) {
  return `${value >= 0 ? '+' : ''}${formatStat(isRatio ? value / 100 : value)}${isRatio ? '%' : ''}`;
}

function formatReward(attributes) {
  return Object.entries(attributes).map(([id, value]) => {
    const label = attributeLabels[id];
    return `${label?.name ?? id} ${formatBonus(value, label?.isRatio)}`;
  }).join(' · ');
}

function setTotems(levelsByBuildId) {
  if (!props.locked) emit('update-totems', normalizeCnHomeTotems({ levelsByBuildId }));
}

function maxTotems() {
  setTotems(Object.fromEntries(totems.value.totems.map(row => [row.buildId, row.maxLevel])));
}

function setCodex(claimedRewardIdsBySpeciesId) {
  if (props.locked) return;
  const next = normalizeCnPetCodex({ mode: 'manual', claimedRewardIdsBySpeciesId });
  if (codex.value.mode === 'manual' && JSON.stringify(next) === JSON.stringify(codex.value)) return;
  if (codex.value.mode === 'unset' && !Object.keys(next.claimedRewardIdsBySpeciesId).length) return;
  emit('update-codex', next);
}

function toggleReward(species, reward, candidates) {
  const otherLevelIds = species.claimedRewardIds.filter(id => !candidates.some(row => row.rewardId === id));
  if (!species.claimedRewardIds.includes(reward.rewardId)) otherLevelIds.push(reward.rewardId);
  setCodex({ ...codex.value.claimedRewardIdsBySpeciesId, [species.speciesId]: otherLevelIds });
}

function setSpeciesBatch(speciesIds, max) {
  const next = { ...codex.value.claimedRewardIdsBySpeciesId };
  for (const petId of speciesIds) {
    if (!max) {
      delete next[petId];
      continue;
    }
    const { availableRewards, claimedRewardIds } = resolveCnPetCodexBonus({ petId, cnPetCodex: codex.value });
    next[petId] = [...claimedRewardIds, ...Array.from(groupRewards(availableRewards).values())
      .filter(candidates => candidates.length === 1)
      .map(([reward]) => reward.rewardId)];
  }
  setCodex(next);
}
</script>

<style scoped>
.team-bonus-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: grid;
  place-items: center;
  padding: 12px;
  background: var(--overlay-backdrop);
  font-family: var(--f-sans);
  color: var(--ink);
}
.team-bonus-dialog {
  --focus: var(--mark);
  --focus-soft: var(--mark-soft);
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: min(85dvh, 720px);
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  background: var(--surface);
  box-shadow: 0 18px 44px var(--line-strong);
}
.team-bonus-backdrop[data-theme='dark'] > .team-bonus-dialog {
  box-shadow: 0 18px 42px -12px rgb(0 0 0 / .65), 0 2px 8px rgb(0 0 0 / .35);
}
.dialog-head, .bonus-tabs, .bonus-toolbar {
  padding: 9px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.dialog-head, .card-head, .toolbar-line, .bonus-tabs, .bonus-summary, .reward-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dialog-head, .card-head { justify-content: space-between; }
.dialog-head h3 { margin: 0; font-size: 16px; }
.bonus-toolbar, .bonus-card { display: grid; gap: 8px; }
.toolbar-line strong { margin-inline-end: auto; }
.bonus-button, .close-button, .species-search {
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  padding: 4px 8px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
}
.bonus-button, .close-button { cursor: pointer; }
.bonus-button:focus-visible, .close-button:focus-visible, .species-search:focus-visible {
  outline: 2px solid var(--mark);
  outline-offset: 1px;
}
.bonus-button:disabled { cursor: default; opacity: .6; }
.bonus-button[aria-selected="true"], .bonus-button[aria-pressed="true"] {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}
.bonus-summary, .totem-scope { color: var(--muted); font-size: 12px; }
.bonus-summary { gap: 4px 9px; }
.bonus-scroll {
  min-height: 0;
  overflow: auto;
  display: grid;
  gap: 8px;
  padding: 10px 12px 12px;
}
.totem-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); }
.bonus-card {
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
}
.bonus-card strong, .toolbar-line strong { font-size: 13px; }
.bonus-card small, .scope-note { color: var(--muted); font-size: 12px; }
.scope-note { margin: 0; padding: 6px 12px; }
.team-tag {
  margin-inline-start: 4px;
  padding: 0 4px;
  border-radius: var(--r-btn);
  background: var(--mark-soft);
}
.bonus-card .team-tag { color: var(--mark-deep); }
.reward-row small { min-width: 2.8em; }
.species-search { min-width: 0; }
</style>
