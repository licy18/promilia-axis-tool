// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { buildCnActorPanelDetail } from '../../domain/cnPanelDetailProjection';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { createWorkbenchDraftSnapshot, WORKBENCH_DRAFT_STORAGE_KEY } from '../../domain/workbenchDraftStorage';
import { inspectCnPlanningCultivation } from '../../domain/cnPlanningCultivation';
import { CN_PET_COMMAND_REFERENCE, inspectCnPetPanelAttributes, prepareCnPetCommands } from '../../simulation/mechanics/cnPetCommandRuntime';
import CnActorPanelDetailModal from '../../features/workbench/CnActorPanelDetailModal.vue';
import Workbench from '../../views/Workbench.vue';
import publicPlanningCatalog from '../../data/cn3217420PlanningCatalog.json';
import publicCultivationCatalog from '../../data/cn3217420CultivationCatalog.json';
import publicLoadoutCatalog from '../../data/cn3217420LoadoutCatalog.json';
import petSource from '../../data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-500537.json';

enableAutoUnmount(afterEach);
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const characterId = 101010;
const hero = publicPlanningCatalog.characters.find(row => row.characterId === characterId);
const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, characterLevel: 100, grade: 2 };
const sourceId = publicPlanningCatalog.sourceSnapshotId;
const toRows = values => Object.entries(values).map(([id, effectiveValue]) => ({ id: Number(id), effectiveValue }));
const nativeRows = { 1: 312.375, 3: 200, 5: 2019.25, 7: 500, 8: 1.5, 21: 310,
  29: 220, 51: 0, 52: 125, 53: 500, 59: 250, 105: 466, 115: 700, 118: 220, 222: 10120,
  229: 249.125, 230: 423, 231: 210 };
const deployed = { ownerActorId: 'actor-101010', petId: 500537, petLevel: 30, initialSp: 100,
  potentialLevelsByAttrId: { 1: 9, 3: 8 }, petFavorabilityLevel: 10,
  geneSlots: [{ slot: 8, geneId: 533001, geneLevel: 0 }, { slot: 1, geneId: 532091, geneLevel: 0 }],
  combatAttributes: { 1: 777 } };
const petBaseline = { source: petSource, name: '柯瑞夏' };
const catalog = { tables: {
  battle_info: publicLoadoutCatalog.tables.battle_info,
  accessory_set: [{ id: 3, displayName: '实测套装' }],
  skill_level: [{ skillId: 555, level: 1, displayDescription: '攻击命中后触发。' }],
} };
const panel = {
  source: { level: 100 }, attributes: toRows(nativeRows), heroUpstreamAttributes: { 1: 1000, 3: 500, 5: 2000 },
  components: [
    { kind: 'native-actor-base', attributes: [{ id: 1, value: 300 }, { id: 8, value: 15000 },
      ...[4, 38, 114, 203, 220].map(id => ({ id, value: 100 }))] },
    { kind: 'native-completed-talent-rank', attributes: [{ id: 2229, value: 5 }] },
    { kind: 'native-home-totems', attributes: [{ id: 52, value: 125 }] },
  ],
  gradeAttributes: { source: { grade: 2 }, components: [{ grade: 2, attributes: [{ id: 2229, value: 5 }] }],
    initialElementIds: [101010222], initialElementRuntime: 'native-source-preload', skillReplacements: [] },
  loadout: {
    soulessence: { item: { id: 77, displayName: '灵子示例' }, sameProfession: false, selection: { grade: 3 },
      skills: [{ entry: { Id: 4, skillId: 999, skillLv: 2 }, source: { skillName: '触发技能', displayDescription: '<b>原表技能描述</b>。攻击提高<color=#4d92e7>{0}</color>。' } }] },
    equipment: {
      items: [{ item: { id: 56, displayName: '样本上装' }, selection: { level: 20, grade: 2 }, quality: { displayName: '精制' }, attributes: [{ id: 5, value: 31 }] }],
      mergedSkillEntries: [{ skillEntryId: 88, level: 10, dynamic: false, mergeReady: true,
        row: { displayName: '暴击词条', displayDescription: '提高暴击率<color=#4d92e7>{0}</color>', displayParameters: ['0.15'] }, attributes: [{ id: 7, value: 100 }] }],
      setActivations: [{ setId: 3, pieces: 4, skillId: 555, level: 1, dynamic: true, attributes: [] }],
    },
    resolvedEffects: [{ origin: 'equipment-set', setId: 3, skillId: 555, level: 1, scopeNotice: '固定场景参考' }],
  },
};
const detail = (options = {}) => buildCnActorPanelDetail({
  characterId, hero, baseline, cultivation: { panel }, loadoutCatalog: catalog,
  cnHomeTotems: { levelsByBuildId: { 140001: 5 } }, ...options,
});
const dom = id => document.body.querySelector(`[data-testid="${id}"]`);

describe('公测属性详情投影和交互', () => {
  it('按核心有效值区分暴伤倍率、万分比、额外属性和架势基准', () => {
    const model = detail();
    expect(model.modeLabel).toBe('公测原表');
    expect(model.basicStats.map(row => row.id)).toEqual([5, 1, 3, 7, 8]);
    expect(model.basicStats.find(row => row.id === 7).formattedValue).toBe('5.0%');
    expect(model.basicStats.find(row => row.id === 8).formattedValue).toBe('150.0%');
    expect(model.advancedStats.map(row => row.id)).toEqual([231, 229, 230, 105, 115, 21, 29, 222]);
    expect(model.advancedStats.find(row => row.id === 115).formattedValue).toBe('通用 7.0% · 星鸣技 2.2%');
    expect(model.advancedStats.find(row => row.id === 222).formattedValue).toBe('101.2%');
    expect(model.advancedStats.find(row => row.id === 229).name).toBe('超限强度');
    expect(model.elementStats.map(row => row.id)).toEqual([51,52,53,54,55,56,57,58,59,60]);
    expect(model.elementStats[0]).toMatchObject({ formattedValue: '0.0%', isHighlighted: false });
    expect(model.elementStats[1]).toMatchObject({ formattedValue: '1.25%', isHighlighted: true });
    expect(model.sourceBreakdown.entries.find(row => row.id === 'level').items.find(row => row.attrId === 8).formattedValue).toBe('150.0%');
    expect(model.sourceBreakdown.entries.find(row => row.id === 'talent').items[0]).toMatchObject({ attrId: 2229, name: '超限强度' });
    const base = detail({ cultivation: { panel: { attributes: toRows({ 222: 10000, 8: 1.5, 118: 500 }) } } });
    expect(base.advancedStats.map(row => row.id)).toEqual([231,229,230,105,115]);
    expect(base.advancedStats.at(-1).formattedValue).toBe('星鸣技 5.0%');
  });

  it('呈现灵子适配状态、合并装备、激活套装和定弦，同时保留模式边界', () => {
    const model = detail();
    expect(model.activeSkills.soulessence[0]).toMatchObject({ name: '触发技能', status: '职业不匹配', badge: '3 星' });
    expect(model.activeSkills.equipment).toMatchObject([
      { badge: 'Lv.10', status: '已接入' }, { name: '实测套装', badge: '4 件套', status: '已接入' },
    ]);
    expect(model.activeSkills.grade).toMatchObject([
      { badge: '2 弦' }, { description: '原表开场元素 #101010222', status: '已接入' },
    ]);
    expect(model.sourceBreakdown.entries.map(row => row.id)).toContain('equipment-56');
    expect(model.calculationNotes).toContain('角色第二被动（P2）当前暂未接入。');
    expect(model.calculationNotes.join(' ')).not.toContain('uniformly-unwired');
    const custom = detail({ baseline: { ...baseline, nativePanel: 0, grade: 0, attack: 4321 } });
    expect(custom).toMatchObject({ modeLabel: '自定义面板', activeSkills: { soulessence: [], equipment: [], grade: [] } });
    expect(custom.basicStats.find(row => row.id === 1).value).toBe(4321);
    expect(custom.basicStats.find(row => row.id === 8).value).toBeNull();
    expect(custom.sourceBreakdown.entries[0].label).toBe('自定义基线');
    const captured = detail({ baseline: { ...baseline, capturedOpeningPanel: { attributes: toRows({ 1: 999, 8: 1.8 }) } }, isRecoveredReplay: true });
    expect(captured.modeLabel).toBe('实战锁定');
    expect(captured.basicStats.find(row => row.id === 8).formattedValue).toBe('180.0%');
    expect(captured.activeSkills.equipment).toEqual([]);
    expect(captured.activeSkills.gradeLevel).toBeNull();
  });

  it('用准确等级的原表文案参数取代标签、分数和多位占位符', () => {
    const tables = publicLoadoutCatalog.tables;
    const soul = panel.loadout.soulessence;
    const entry = tables.skill_entry.find(row => row.skillEntryId === 1900110 && row.skillLv === 1);
    const source = tables.skill_level.find(row => row.skillId === entry.skillId && row.level === entry.skillLv);
    const equipment = panel.loadout.equipment;
    const equipmentEntry = tables.skill_entry.find(row => row.skillEntryId === 1018 && row.skillLv === 10);
    const model = detail({ cultivation: { panel: { ...panel, loadout: {
      ...panel.loadout,
      soulessence: { ...soul, skills: [{ entry, source }] },
      equipment: { ...equipment, mergedSkillEntries: [{ skillEntryId: equipmentEntry.skillEntryId, level: 10, row: equipmentEntry }] },
    } } } });
    expect(source.value).toBe('89.3%');
    expect(model.activeSkills.soulessence[0].description).toBe(
      '携带者施放入场型星携技后6秒内，自身重击时的架势破坏效率提高18%。携带者消耗水印记或木印记时，使全队重击伤害提高14%，持续24秒。',
    );
    expect(model.activeSkills.equipment[0].description).toContain('生命值降低5.5%，防御穿透提高22%');
  });

  it('奇波面板读取与指挥准备逐项一致，并保留潜能、因子和覆写', () => {
    const owner = { id: 'actor-101010', initialHp: 5000, cnCultivationAttributes: panel };
    const scenario = {
      sourceSnapshot: { id: sourceId }, actors: [owner],
      sourceProject: { metadata: { cnBossScenario: { defaultHit: true, initialDistanceMeters: 2, enemyAttacks: false, enemyMoves: false } } },
      time: { durationMs: 1000 }, enemy: { id: 'target' },
    };
    const binding = { policy: CN_PET_COMMAND_REFERENCE, observationMs: 1000, sourceSnapshotId: sourceId,
      sources: [petSource], deployments: [deployed], commands: [] };
    const runtime = prepareCnPetCommands({ scenario, binding, stepMs: 20 }).byOwner.get(owner.id);
    const preview = inspectCnPetPanelAttributes({ owner, deployment: deployed, source: petSource });
    expect(preview.panel).toEqual(runtime.panel);
    expect(preview.cultivation).toEqual(runtime.panelCultivation);
    expect(preview.panel.get(1)).toBe(777);
    const model = detail({ petDeployment: deployed, petBaseline });
    expect(model.petPanel.basicStats.find(row => row.id === 1).value).toBe(777);
    expect(model.petPanel.basicStats.find(row => row.id === 8).value).toBeCloseTo(runtime.panel.get(8) / 10000, 8);
    expect(model.petPanel.potential).toHaveLength(6);
    expect(model.petPanel.genes.map(row => row.status)).toEqual(['固定木桩不触发', '静态属性']);
    expect(model.petPanel.favorability.inheritRatio).toBe('18.0%');
  });

  it('展开来源、口径和属性说明，切换奇波并支持键盘闭环与回焦', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    const visible = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{ width: 20 }]);
    const modal = mount(CnActorPanelDetailModal, { props: { detail: detail({ petDeployment: deployed, petBaseline }), theme: 'dark', opener } });
    try {
      await flushPromises();
      const root = dom('cn-actor-panel-detail-modal');
      const close = dom('cn-panel-detail-close');
      const first = dom('cn-panel-detail-tab-hero');
      const last = dom('cn-panel-detail-methodology').querySelector('button');
      expect(root.querySelectorAll('select')).toHaveLength(0);
      expect(root.parentElement.dataset.theme).toBe('dark');
      expect(document.activeElement).toBe(close);
      first.focus();
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(last);
      last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(first);
      opener.focus();
      expect(document.activeElement).toBe(close);
      dom('cn-panel-detail-sources').querySelector('button').click();
      last.click();
      dom('cn-panel-detail-stat-229').querySelector('button').click();
      await flushPromises();
      expect(root.textContent).toContain('基础等级成长');
      expect(root.textContent).toContain('角色第二被动（P2）当前暂未接入');
      expect(root.textContent).not.toMatch(/<color=|\{\d+\}|uniformly-unwired|进攻token|Braek_End|engage速度|属性 #(?:4|203)/u);
      expect(root.textContent).toContain('参与超限伤害结算');
      expect(root.textContent).toContain('原表技能描述。攻击提高。（数值待确认）');
      expect(root.textContent).toContain('提高暴击率15%');
      expect(root.textContent).toContain('Lv.10');
      dom('cn-panel-detail-tab-pet').click();
      await flushPromises();
      expect(root.textContent).toContain('9 档');
      expect(root.textContent).toContain('固定木桩不触发');
      expect(root.textContent).toContain('18.0%');
      expect(root.textContent).not.toContain('精通');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      expect(modal.emitted('close')).toHaveLength(1);
      modal.unmount();
      await flushPromises();
      expect(document.activeElement).toBe(opener);
    } finally {
      opener.remove();
      visible.mockRestore();
    }
  });

  it('从轴头打开目标角色的原表详情，关窗回焦，另一角色显示自定义空态', async () => {
    const draft = createWorkbenchDraftSnapshot({
      cnPlanning: { mode: 'cn-current-source-planning', source: publicPlanningCatalog },
      selection: { characterId: 109002 }, teamSlots: [{ characterId }, { characterId: 109002 }, { characterId: null }],
      actionDrafts: [], projectTransport: { cnPlanningBaselinesByCharacter: {
        [characterId]: { ...baseline, grade: 0 },
        109002: { ...CN_PLANNING_REFERENCE_BASELINE, attack: 4321 },
      } },
    });
    localStorage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    const view = mount(Workbench, { attachTo: document.body, global: { stubs: { RouterLink: true } } });
    const triggers = view.findAll('[data-testid="cn-lane-panel-detail"]');
    expect(triggers).toHaveLength(2);
    await triggers[0].trigger('click');
    await flushPromises();
    let root = dom('cn-actor-panel-detail-modal');
    expect(root.textContent).toContain('涂山小玉');
    expect(root.textContent).toContain('公测原表');
    const compiled = inspectCnPlanningCultivation({ ...baseline, grade: 0 }, null, sourceId, null,
      { characterId, sourceCatalog: publicCultivationCatalog });
    const expected = buildCnActorPanelDetail({ characterId, baseline, cultivation: compiled });
    expect(dom('cn-panel-detail-stat-1').querySelector('dd').textContent).toBe(expected.basicStats[1].formattedValue);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await flushPromises();
    expect(document.activeElement).toBe(triggers[0].element);
    await triggers[1].trigger('click');
    await flushPromises();
    root = dom('cn-actor-panel-detail-modal');
    expect(root.textContent).toContain('自定义面板');
    expect(root.textContent).toContain('暂无灵子专属技能。');
    expect(dom('cn-panel-detail-stat-1').textContent).toContain('4,321');
    root.parentElement.click();
    await flushPromises();
    expect(dom('cn-actor-panel-detail-modal')).toBeNull();
    await vi.dynamicImportSettled();
  });
});
