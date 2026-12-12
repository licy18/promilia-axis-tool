<template>
  <Teleport to="body">
    <div class="panel-detail-backdrop" :data-theme="theme" @click.self="emit('close')">
      <section ref="dialog" class="panel-detail-dialog" data-testid="cn-actor-panel-detail-modal"
        role="dialog" aria-modal="true" aria-labelledby="cn-panel-detail-heading" tabindex="-1">
        <header class="panel-detail-header">
          <div class="panel-detail-title">
            <h2 id="cn-panel-detail-heading">属性详情</h2>
            <strong>{{ detail.characterName }}</strong>
            <span class="mode-chip">{{ detail.modeLabel }}</span>
          </div>
          <div v-if="detail.petPanel" class="mode-switch" role="group" aria-label="属性详情页签">
            <button type="button" :aria-pressed="tab === 'hero'" data-testid="cn-panel-detail-tab-hero" @click="tab = 'hero'">角色属性</button>
            <button type="button" :aria-pressed="tab === 'pet'" data-testid="cn-panel-detail-tab-pet" @click="tab = 'pet'">奇波 · {{ detail.petPanel.name }}</button>
          </div>
          <button ref="closeButton" class="panel-close" type="button" aria-label="关闭属性详情"
            data-testid="cn-panel-detail-close" @click="emit('close')">✕</button>
        </header>
        <div class="panel-detail-columns" data-testid="cn-panel-detail-columns">
          <div class="detail-column stat-column" aria-label="属性加成">
            <h3>{{ showingPet ? `${detail.petPanel.name} · Lv.${detail.petPanel.level}` : '属性加成' }}</h3>
            <p v-if="showingPet && detail.petPanel.notice" class="detail-note">{{ detail.petPanel.notice }}</p>
            <section v-for="group in statGroups" :key="group.title" class="detail-section">
              <h4>{{ group.title }}</h4>
              <dl class="stat-list">
                <div v-for="row in group.rows" :key="row.id" class="stat-row" :class="{ 'highlight-stat': row.isHighlighted }"
                  :data-testid="`cn-panel-detail-stat-${row.id}`">
                  <dt>
                    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                      <path :d="statIcons[row.id] ?? 'M8 2.5 13.5 8 8 13.5 2.5 8Z'" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <span>{{ row.name }}</span>
                    <button v-if="row.explanation" type="button" class="explain-button"
                      :aria-label="`${row.name}说明`" :aria-expanded="help === row.id"
                      @click="help = help === row.id ? null : row.id">?</button>
                  </dt>
                  <dd>{{ row.formattedValue }}</dd>
                  <p v-if="row.explanation && help === row.id" class="explain-card">{{ row.explanation }}</p>
                </div>
              </dl>
            </section>
            <section v-if="showingPet" class="detail-section">
              <h4>潜能档位</h4>
              <dl class="compact-list">
                <div v-for="row in detail.petPanel.potential" :key="row.id">
                  <dt>{{ row.name }}</dt><dd>{{ row.value }}</dd>
                </div>
              </dl>
            </section>
          </div>
          <div v-if="!showingPet" class="detail-column skill-column" aria-label="角色生效技能">
            <h3>角色生效技能</h3>
            <section v-for="group in skillGroups" :key="group.id" class="detail-section">
              <h4>{{ group.title }} <small v-if="group.id === 'grade' && detail.activeSkills.gradeLevel !== null">{{ detail.activeSkills.gradeLevel }} 弦</small></h4>
              <p v-if="!group.rows.length" class="detail-note">暂无{{ group.title }}。</p>
              <ul v-else class="effect-list">
                <li v-for="skill in group.rows" :key="skill.id" class="effect-card">
                  <div class="effect-heading">
                    <strong>{{ skill.name }}</strong>
                    <span v-if="skill.badge" class="level-chip">{{ skill.badge }}</span>
                    <span class="status-chip" :class="{ 'status-ready': skill.status === '已接入' }">{{ skill.status }}</span>
                  </div>
                  <p v-if="skill.context" class="detail-note">{{ skill.context }}</p>
                  <p v-if="skill.description">{{ skill.description }}</p>
                  <p v-if="skill.note" class="detail-note">{{ skill.note }}</p>
                </li>
              </ul>
            </section>
            <p class="detail-note">条件触发的技能和词条按战斗事件结算。</p>
            <section class="detail-fold" data-testid="cn-panel-detail-sources">
              <button type="button" class="fold-toggle" :aria-expanded="showSources" aria-controls="cn-panel-source-list"
                @click="showSources = !showSources">
                <strong>属性来源明细</strong><span>{{ detail.sourceBreakdown.count }} 项来源 {{ showSources ? '⌃' : '⌄' }}</span>
              </button>
              <div v-if="showSources" id="cn-panel-source-list" class="source-list">
                <p v-if="!detail.sourceBreakdown.entries.length" class="detail-note">暂无可展示的属性来源。</p>
                <section v-for="entry in detail.sourceBreakdown.entries" :key="entry.id" class="effect-card">
                  <div class="effect-heading"><strong>{{ entry.label }}</strong><span class="detail-note">{{ entry.summary }}</span></div>
                  <dl class="compact-list">
                    <div v-for="item in entry.items" :key="item.attrId">
                      <dt>{{ item.name }}</dt><dd>{{ item.formattedValue }}</dd>
                    </div>
                  </dl>
                </section>
              </div>
            </section>
            <section class="detail-fold" data-testid="cn-panel-detail-methodology">
              <button type="button" class="fold-toggle" :aria-expanded="showMethod" aria-controls="cn-panel-calculation-notes"
                @click="showMethod = !showMethod">
                <strong>计算口径</strong><span>{{ showMethod ? '⌃' : '⌄' }}</span>
              </button>
              <ul v-if="showMethod" id="cn-panel-calculation-notes" class="method-list">
                <li v-for="note in detail.calculationNotes" :key="note">{{ note }}</li>
              </ul>
            </section>
          </div>
          <div v-else class="detail-column skill-column" aria-label="奇波培养加成">
            <h3>奇波培养加成</h3>
            <section class="detail-section">
              <h4>已装因子</h4>
              <p v-if="!detail.petPanel.genes.length" class="detail-note">暂无因子条目。</p>
              <ul v-else class="effect-list">
                <li v-for="gene in detail.petPanel.genes" :key="gene.slot" class="effect-card">
                  <div class="effect-heading">
                    <strong>{{ gene.name }}</strong>
                    <span class="level-chip">{{ gene.slot }} 槽</span><span class="status-chip">{{ gene.status }}</span>
                  </div>
                  <p v-if="gene.description">{{ gene.description }}</p>
                </li>
              </ul>
            </section>
            <section class="detail-section">
              <h4>奇波好感 <small v-if="detail.petPanel.favorability.level">{{ detail.petPanel.favorability.level }} 级</small></h4>
              <div class="effect-card">
                <strong>返还主人</strong>
                <dl v-if="detail.petPanel.favorability.returnItems.length" class="compact-list">
                  <div v-for="item in detail.petPanel.favorability.returnItems" :key="item.attrId">
                    <dt>{{ item.name }}</dt><dd>{{ item.formattedValue }}</dd>
                  </div>
                </dl>
                <p v-else class="detail-note">暂无返还条目。</p>
                <div class="effect-heading"><strong>继承主人</strong><span class="level-chip">{{ detail.petPanel.favorability.inheritRatio }}</span></div>
                <dl v-if="detail.petPanel.favorability.inheritItems.length" class="compact-list">
                  <div v-for="item in detail.petPanel.favorability.inheritItems" :key="item.attrId">
                    <dt>{{ item.name }}</dt><dd>{{ item.formattedValue }}</dd>
                  </div>
                </dl>
                <p class="detail-note">{{ detail.petPanel.favorability.note }}</p>
              </div>
            </section>
            <section class="detail-section">
              <h4>图鉴加成</h4>
              <p v-if="!detail.petPanel.codex.items.length" class="detail-note">暂无图鉴属性条目。</p>
              <dl v-else class="compact-list">
                <div v-for="item in detail.petPanel.codex.items" :key="item.attrId">
                  <dt>{{ item.name }}</dt><dd>{{ item.formattedValue }}</dd>
                </div>
              </dl>
              <p class="detail-note">{{ detail.petPanel.codex.note }}</p>
            </section>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useCnLoadoutModalFocus } from './CnDirectLoadoutModal.vue';

const props = defineProps({
  detail: { type: Object, required: true },
  theme: { type: String, default: 'light' },
  opener: { type: Object, default: null },
});
const emit = defineEmits(['close']);
const dialog = ref(null);
const closeButton = ref(null);
const tab = ref('hero');
const help = ref(null);
const showSources = ref(false);
const showMethod = ref(false);

useCnLoadoutModalFocus(dialog, { initialFocus: closeButton, opener: () => props.opener, close: () => emit('close') });
const showingPet = computed(() => tab.value === 'pet' && Boolean(props.detail.petPanel));
watch(() => props.detail.characterId, () => {
  tab.value = 'hero';
  help.value = null;
  showSources.value = false;
  showMethod.value = false;
});

const statIcons = {
  5: 'M8 13.5 3 8.6C.2 5.9 3.8 2.4 6.3 4.9L8 6.5l1.7-1.6c2.5-2.5 6.1 1 3.3 3.7z',
  1: 'm3 13 9-9 1-1-1 5-5 5M4 10l2 2',
  3: 'M8 2.5 13 4v4c0 2.5-2.3 4.4-5 5.5C5.3 12.4 3 10.5 3 8V4z',
  7: 'M8 2v12M2 8h12M4.5 4.5l7 7m0-7-7 7',
  8: 'M8 2.5v11m-5-5.5h10M5 5l6 6m0-6-6 6',
  105: 'M8.6 2.5 4 9h3l-.5 4.5L12 7h-3z',
  115: 'M8 3a5 5 0 1 0 5 5m-5-2v3l2 1M11.5 3.5l1.5 1.5',
};
const statGroups = computed(() => showingPet.value ? [{ title: '基础属性', rows: props.detail.petPanel.basicStats }] : [
  { title: '基础属性', rows: props.detail.basicStats },
  { title: '进阶属性', rows: props.detail.advancedStats },
  { title: '元素属性', rows: props.detail.elementStats },
]);
const skillGroups = computed(() => [
  { id: 'soulessence', title: '灵子专属技能', rows: props.detail.activeSkills.soulessence },
  { id: 'equipment', title: '普通装备技能', rows: props.detail.activeSkills.equipment },
  { id: 'grade', title: '定弦', rows: props.detail.activeSkills.grade },
]);
</script>

<style scoped>
.panel-detail-backdrop {
  position: fixed;
  z-index: 2500;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--overlay-backdrop);
  color: var(--ink);
  font-family: var(--f-sans);
}
.panel-detail-dialog {
  width: min(920px, 100%);
  display: flex;
  flex-direction: column;
  max-height: min(82dvh, 740px);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  background: var(--surface);
  box-shadow: 0 18px 44px var(--line-strong);
  overflow: hidden;
}
.panel-detail-header, .panel-detail-title, .mode-switch, .effect-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.panel-detail-backdrop[data-theme='dark'] > .panel-detail-dialog {
  box-shadow: 0 18px 42px -12px rgb(0 0 0 / .65), 0 2px 8px rgb(0 0 0 / .35);
}
.panel-detail-header {
  position: relative;
  padding: 10px 13px 10px 17px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.panel-detail-header::before {
  position: absolute;
  inset: 10px auto 10px 8px;
  width: 3px;
  content: '';
  background: var(--mark);
}
.panel-detail-title { margin-inline-end: auto; }
.panel-detail-title h2 { margin: 0; font: 700 18px/1.4 var(--f-display); }
.panel-detail-title strong { font-size: 13px; }
.mode-chip, .level-chip, .status-chip {
  padding: 1px 5px;
  border-radius: var(--r-btn);
  font-size: 11px;
  line-height: 1.5;
}
.mode-chip { background: var(--warn-soft); color: var(--warn); }
.level-chip { background: var(--wash); color: var(--body); }
.status-chip { background: var(--warn-soft); color: var(--warn); }
.status-ready { background: var(--ok-soft); color: var(--ok); }
.mode-switch { gap: 4px; }
.mode-switch button, .panel-close, .explain-button, .fold-toggle {
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  color: var(--ink);
  background: var(--surface);
  cursor: pointer;
  font: inherit;
}
.mode-switch button, .panel-close { padding: 3px 7px; font-size: 12px; }
.mode-switch button[aria-pressed='true'], .mode-switch button:hover, .panel-close:hover {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}
button:focus-visible { outline: 2px solid var(--mark); outline-offset: 1px; }
.panel-detail-columns {
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 46fr) minmax(0, 54fr);
}
.detail-column {
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 10px 14px 14px;
  font-size: 12px;
}
.stat-column { border-inline-end: 1px solid var(--line); }
.detail-column h3 { font: 700 15px/1.4 var(--f-display); margin: 0 0 6px; }
.detail-section { margin-block: 8px 12px; }
.detail-section h4 {
  display: flex;
  gap: 6px;
  align-items: baseline;
  font-size: 12px;
  margin: 0 0 4px;
  color: var(--mark-deep);
}
.detail-section h4::before { content: '—'; color: var(--mark); }
.detail-section h4 small { margin-inline-start: auto; color: var(--muted); }
.stat-list, .compact-list { margin: 0; }
.stat-row, .compact-list div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 5px;
  align-items: center;
  padding: 4px 2px;
  border-bottom: 1px solid var(--line);
}
.stat-row dt { display: flex; align-items: center; gap: 5px; }
.stat-row svg { color: var(--muted); flex: none; }
.stat-row dd, .compact-list dd {
  margin: 0;
  color: var(--ink);
  font-family: var(--f-mono);
  font-variant-numeric: tabular-nums;
  text-align: end;
}
.highlight-stat { padding-inline: 5px; background: var(--mark-soft); color: var(--mark-deep); }
.highlight-stat dd, .highlight-stat svg { color: var(--mark-deep); }
.explain-button { padding: 0; width: 16px; height: 16px; font-size: 10px; }
.explain-card { grid-column: 1 / -1; margin: 0; padding: 4px 6px; background: var(--wash); color: var(--body); }
.effect-list, .method-list { margin: 0; padding: 0; }
.effect-list { display: grid; gap: 6px; list-style: none; }
.effect-card {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  overflow-wrap: anywhere;
}
.effect-heading { gap: 4px 6px; }
.effect-card p, .detail-note { margin: 3px 0; }
.effect-card p { color: var(--body); white-space: pre-line; }
.detail-note, .method-list { color: var(--muted); }
.detail-fold { margin-top: 8px; }
.fold-toggle { width: 100%; display: flex; justify-content: space-between; padding: 6px 8px; gap: 5px; }
.fold-toggle span { color: var(--muted); }
.source-list { display: grid; gap: 5px; padding: 6px 0; }
.method-list { padding: 4px 0 4px 19px; }
.method-list li { margin-block: 3px; }
@media (max-width: 779px) {
  .panel-detail-columns { grid-template-columns: minmax(0, 1fr); overflow: auto; }
  .detail-column { overflow: visible; }
  .stat-column { border-inline-end: 0; border-bottom: 1px solid var(--line); }
}
</style>
