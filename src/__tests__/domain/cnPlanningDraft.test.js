import { describe, expect, it } from 'vitest';
import { createWorkbenchProjectPngMetadata } from '../../domain/workbenchPngProject';
import {
  createWorkbenchDraftFromPreset,
  createWorkbenchPresetSnapshot,
  loadWorkbenchPresetLibrary,
  saveWorkbenchPresetLibrary,
} from '../../domain/workbenchPresetStorage';
import { CN_CURRENT_PLANNING_CATALOG, CN_2243147_PLANNING_CATALOG } from '../../data/cnCurrentPlanningCatalog';
import { DEFAULT_WORKBENCH_TEAM_SLOTS, DEFAULT_WORKBENCH_SELECTION } from '../../domain/workbenchProjectFactory';
import {
  CN_PLANNING_MODE,
  LEGACY_PREVIEW_MODE,
  createCurrentCnPlanning,
  createCnPlanningActionDraft,
  resolveCnPlanningSource,
  normalizeCnPlanning,
  validateCnPlanningActions,
} from '../../domain/cnPlanningDraft';
import {
  WORKBENCH_DRAFT_SCHEMA_VERSION,
  WORKBENCH_DRAFT_STORAGE_KEY,
  createWorkbenchDraftSnapshot,
  createWorkbenchProjectFileSnapshot,
  createWorkbenchProjectShareCode,
  parseWorkbenchProjectFile,
  parseWorkbenchProjectShareCode,
  loadWorkbenchDraft,
} from '../../domain/workbenchDraftStorage';

const makeDraft = () => createWorkbenchDraftSnapshot({
  cnPlanning: createCurrentCnPlanning(),
  teamSlots: DEFAULT_WORKBENCH_TEAM_SLOTS.map((slot, index) => index === 0 ? { ...slot, characterId: 101010 } : slot),
  selection: { ...DEFAULT_WORKBENCH_SELECTION, characterId: 101010, skillId: 10101012 },
  actionDrafts: [createCnPlanningActionDraft({ id: 'cn-e', startMs: 500 })],
  selectedActionId: 'cn-e',
}, null);

describe('current CN semantic planning draft', () => {
  it('loads the v18 local draft as v19 while preserving the old storage record',()=>{
    const prior={...makeDraft(),schemaVersion:18};
    const original=JSON.stringify(prior),items=new Map([['promilia-axis-tool:workbench-draft:v18',original]]);
    const restored=loadWorkbenchDraft({getItem:key=>items.get(key)});
    expect(restored.schemaVersion).toBe(19);expect(restored.actionDrafts[0].id).toBe('cn-e');
    expect(restored.actionDrafts[0]).not.toHaveProperty('chargeDurationMs');
    expect(items.get('promilia-axis-tool:workbench-draft:v18')).toBe(original);
  });
  it('preserves an explicit charging duration through JSON, share, PNG and presets',()=>{
    const action=createCnPlanningActionDraft({id:'held-heavy',characterId:101010,skillId:10101010,startMs:20,chargeDurationMs:5000});
    const draft=createWorkbenchDraftSnapshot({...makeDraft(),actionDrafts:[action],selectedActionId:action.id},null);
    const values=[parseWorkbenchProjectFile(JSON.stringify(createWorkbenchProjectFileSnapshot(draft))),
      parseWorkbenchProjectShareCode(createWorkbenchProjectShareCode(draft)),
      parseWorkbenchProjectShareCode(createWorkbenchProjectPngMetadata(draft).payload),
      createWorkbenchDraftFromPreset(createWorkbenchPresetSnapshot(draft,{name:'蓄力保存恢复'}))];
    for(const value of values)expect(value.actionDrafts[0]).toMatchObject({id:'held-heavy',startMs:20,chargeDurationMs:5000});
    expect(()=>createCnPlanningActionDraft({skillId:10101010,chargeDurationMs:-1})).toThrow('非负整数');
  });
  it('preserves a 20ms source input across JSON, share, PNG and presets without 60fps rounding',()=>{
    const draft=createWorkbenchDraftSnapshot({...makeDraft(),actionDrafts:[createCnPlanningActionDraft({id:'exact-source-time',startMs:20})]},null);
    expect(draft.actionDrafts[0].startMs).toBe(20);
    const values=[parseWorkbenchProjectFile(JSON.stringify(createWorkbenchProjectFileSnapshot(draft))),
      parseWorkbenchProjectShareCode(createWorkbenchProjectShareCode(draft)),
      parseWorkbenchProjectShareCode(createWorkbenchProjectPngMetadata(draft).payload),
      createWorkbenchDraftFromPreset(createWorkbenchPresetSnapshot(draft,{name:'来源精确时间'}))];
    for(const value of values)expect(value.actionDrafts[0].startMs).toBe(20);
  });
  it('preserves source-specific owners, skills, empty slots and active actor across all project carriers', () => {
    const catalog = CN_CURRENT_PLANNING_CATALOG;
    const heroes=[101010,101003].map(id=>catalog.characters.find(hero=>hero.characterId===id));
    const teamSlots = DEFAULT_WORKBENCH_TEAM_SLOTS.map((slot, index) => ({ ...slot, characterId: index < 2 ? heroes[index].characterId : null }));
    const actions = heroes.flatMap((hero, index) => hero.actions.map((action, actionIndex) =>
      createCnPlanningActionDraft({ id: `owner-${index}-${actionIndex}`, characterId: hero.characterId, skillId: action.skillId, startMs: (index * 4 + actionIndex) * 500 })));
    const draft = createWorkbenchDraftSnapshot({ ...makeDraft(), teamSlots, actionDrafts: actions,
      selection: { ...DEFAULT_WORKBENCH_SELECTION, characterId: 101003, skillId: 10100313 } }, null);
    const values = [parseWorkbenchProjectFile(JSON.stringify(createWorkbenchProjectFileSnapshot(draft))),
      parseWorkbenchProjectShareCode(createWorkbenchProjectShareCode(draft)),
      parseWorkbenchProjectShareCode(createWorkbenchProjectPngMetadata(draft).payload),
      createWorkbenchDraftFromPreset(createWorkbenchPresetSnapshot(draft, { name: '多轨' }))];
    for (const value of values) {
      expect(value.teamSlots.map(slot => slot.characterId)).toEqual([101010, 101003, null]);
      expect(value.selection).toMatchObject({ characterId: 101003, skillId: 10100313 });
      expect(value.actionDrafts.map(action => [action.id, action.actorCharacterId, action.skillId, action.startMs, action.timingSourceIdentity]))
        .toEqual(actions.map(action => [action.id, action.actorCharacterId, action.skillId, action.startMs, action.timingSourceIdentity]));
      expect(validateCnPlanningActions(value.cnPlanning, value.actionDrafts, value.teamSlots)).toEqual([]);
    }
    expect(validateCnPlanningActions(draft.cnPlanning, [{ ...actions[0], actorCharacterId: 101003 }], teamSlots)).not.toEqual([]);
  });

  it('restores an explicitly historical catalog without relabeling its source', () => {
    const planning = normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: CN_2243147_PLANNING_CATALOG });
    const resolved = resolveCnPlanningSource(planning);
    expect(resolved).toMatchObject({ status: 'ready', historical: true });
    expect(resolved.catalog.dataBuild).toBe('2243147');
    const action = createCnPlanningActionDraft({ id: 'historical', catalog: resolved.catalog });
    expect(validateCnPlanningActions(planning, [action], [{ characterId: 101010 }])).toEqual([]);
    expect(validateCnPlanningActions(createCurrentCnPlanning(), [action], [{ characterId: 101010 }])).not.toEqual([]);
  });

  it('keeps current-source identity separate from legacy same-ID skill', () => {
    const entry = CN_CURRENT_PLANNING_CATALOG.characters.find(hero=>hero.characterId===CN_CURRENT_PLANNING_CATALOG.defaultCharacterId).actions[0];
    expect(entry).toMatchObject({ skillId: 10101012, name: '落花影', controlId: 10101012 });
    expect(entry.origin).toMatchObject({ field: 'skillList', tokenIndex: 1 });
    const action = createCnPlanningActionDraft({ id: 'cn-e' });
    expect(action).toMatchObject({ skillId: 10101012, actorCharacterId: 101010, durationFrames: null,
      needsTimingData: true, timingStatus: 'unresolved', sourceEvidenceStatus: 'current-source-semantic-only' });
    expect(action.effectCommands).toEqual([]);
    expect(action.timingReasons).toContain('planning-duration-not-authoritative');
  });

  it('round-trips schema v19 and structured source through JSON and share code', () => {
    const draft = makeDraft();
    draft.projectTransport.cnPlanningReferenceBaseline={nativePanel:1,characterLevel:50,talentRank:5,talentRunes:[24,35],skillLevel:1,grade:6,
      skillBaseLevels:{10101001:3,10101012:5,10101013:7,10101021:2},skillTimelineEnabled:0,nativeLoadout:1,
      nativeEquipment:[{id:1010211,level:0,quality:1,grade:1}],soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0};
    expect(WORKBENCH_DRAFT_SCHEMA_VERSION).toBe(19);
    expect(WORKBENCH_DRAFT_STORAGE_KEY).toContain(':v19');
    expect(draft.cnPlanning.mode).toBe(CN_PLANNING_MODE);
    const file = createWorkbenchProjectFileSnapshot(draft);
    const parsed = parseWorkbenchProjectFile(JSON.stringify(file));
    const shared = parseWorkbenchProjectShareCode(createWorkbenchProjectShareCode(draft));
    for (const value of [parsed, shared]) {
      expect(value?.cnPlanning).toEqual(draft.cnPlanning);
      expect(value?.projectTransport.cnPlanningReferenceBaseline).toEqual(draft.projectTransport.cnPlanningReferenceBaseline);
      expect(value?.actionDrafts[0]).toMatchObject({ id: 'cn-e', skillId: 10101012,
        actorCharacterId: 101010, startMs: 500, timingSourceIdentity: draft.actionDrafts[0].timingSourceIdentity });
    }
  });

  it('shares one snapshot through PNG payload and presets, including v17 migration label', () => {
    const draft = makeDraft();
    draft.projectTransport.cnPlanningReferenceBaseline={skillLevel:1,skillTimelineEnabled:0,skillBaseLevels:{10101001:3,10101012:5,10101013:7,10101021:2}};
    const png = createWorkbenchProjectPngMetadata(draft);
    expect(png.projectSchemaVersion).toBe(19);
    expect(parseWorkbenchProjectShareCode(png.payload).cnPlanning).toEqual(draft.cnPlanning);
    expect(parseWorkbenchProjectShareCode(png.payload).projectTransport.cnPlanningReferenceBaseline).toEqual(draft.projectTransport.cnPlanningReferenceBaseline);
    const preset = createWorkbenchPresetSnapshot(draft, { name: '规划' });
    expect(preset.sourceProjectSchemaVersion).toBe(19);
    const items = new Map();
    const storage = { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
    saveWorkbenchPresetLibrary(storage, [preset]);
    const library = loadWorkbenchPresetLibrary(storage);
    expect(library.presets[0].compatibilityStatus).toBe('ready');
    expect(createWorkbenchDraftFromPreset(library.presets[0]).cnPlanning).toEqual(draft.cnPlanning);
    expect(createWorkbenchDraftFromPreset(library.presets[0]).projectTransport.cnPlanningReferenceBaseline).toEqual(draft.projectTransport.cnPlanningReferenceBaseline);
  });

  it('rejects corrupt planning source and future schema without accepting as legacy', () => {
    const file = createWorkbenchProjectFileSnapshot(makeDraft());
    expect(parseWorkbenchProjectFile({ ...file, cnPlanning: { mode: CN_PLANNING_MODE } })).toBeNull();
    expect(parseWorkbenchProjectFile({ ...file, schemaVersion: WORKBENCH_DRAFT_SCHEMA_VERSION+1 })).toBeNull();
    expect(resolveCnPlanningSource({ mode: CN_PLANNING_MODE, source: null }).status).toBe('source-unavailable');
    expect(resolveCnPlanningSource(createCurrentCnPlanning()).status).toBe('ready');
  });

  it('migrates legacy v17 without scaling absolute SP a second time', () => {
    const file = createWorkbenchProjectFileSnapshot(makeDraft());
    const prior = { ...file, schemaVersion: 17, cnPlanning: undefined,
      actorConfigs: file.actorConfigs.map(config => ({ ...config, initialSp: 60 })) };
    const parsed = parseWorkbenchProjectFile(prior);
    expect(parsed.cnPlanning.mode).toBe(LEGACY_PREVIEW_MODE);
    expect(parsed.actorConfigs[0].initialSp).toBe(60);
    const items = new Map([['promilia-axis-tool:workbench-draft:v17', JSON.stringify({ ...prior, type: 'workbench-draft' })]]);
    expect(loadWorkbenchDraft({ getItem: key => items.get(key) }).cnPlanning.mode).toBe(LEGACY_PREVIEW_MODE);
    const preset = createWorkbenchPresetSnapshot(parsed, { name: '旧稿' });
    preset.projectFile = prior;
    preset.sourceProjectSchemaVersion = 17;
    const storage = { getItem: () => undefined, setItem() {} };
    const library = saveWorkbenchPresetLibrary(storage, [preset]);
    expect(library.presets[0].compatibilityStatus).toBe('migrated-project-schema');
    expect(createWorkbenchDraftFromPreset(library.presets[0]).cnPlanning.mode).toBe(LEGACY_PREVIEW_MODE);
  });
});
