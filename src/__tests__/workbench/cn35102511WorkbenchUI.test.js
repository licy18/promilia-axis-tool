// @vitest-environment jsdom
import {existsSync} from 'node:fs';
import {URL as FileURL} from 'node:url';
import {enableAutoUnmount,mount,flushPromises} from '@vue/test-utils';
import {afterEach,describe,expect,it,vi} from 'vitest';
import CnDirectLoadoutModal from '../../features/workbench/CnDirectLoadoutModal.vue';
import CnPlanningCharacterSelect from '../../features/workbench/CnPlanningCharacterSelect.vue';
import {CN_NEW_PLANNING_CATALOG,CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {getCnPlanningPets} from '../../domain/cnPetPlanning';
import {getWorkbenchCharacterPortraitUrl,getWorkbenchLiveSoulessenceIconUrl} from '../../data/cnCharacterPortraits';
import liveLoadout from '../../data/cn35102511LoadoutCatalog.json';
import betaLoadout from '../../data/cn3217420LoadoutCatalog.json';
import liveArt from '../../data/cn35102511OfficialAssets.json';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCurrentCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {createCnBossReleaseDraft} from '../../domain/cnBossRelease';
import {inspectCnCharacterPlanning} from '../../domain/cnCharacterPlanning';
import {createWorkbenchDraftSnapshot,createWorkbenchProjectFileSnapshot,parseWorkbenchDraft,parseWorkbenchProjectFile}
  from '../../domain/workbenchDraftStorage';

vi.mock('../../domain/buildProfile',async original=>({...await original(),IS_CN_PUBLIC_BETA:true}));
enableAutoUnmount(afterEach);
const live='cn-pc-35102511-planning',beta='cn-pc-3217420-planning';

describe('35102511 workbench selection',()=>{
  it('starts new public plans on the live snapshot while retaining both rosters',()=>{
    const draft=createCnBossReleaseDraft({teamSlots:[{}, {}, {}]},'blank-team',CN_NEW_PLANNING_CATALOG);
    const planning=draft.cnPlanning;
    expect(planning.source.sourceSnapshotId).toBe(live);
    expect(planning.source.packageBuilds.static_package).toBe('2868078');
    expect(resolveCnPlanningSource(planning).heroes).toHaveLength(24);
    expect(getCnPlanningPets(live)).toHaveLength(217);
    expect(getCnPlanningPets(beta)).toHaveLength(216);
    expect(createCurrentCnPlanning().source.sourceSnapshotId).toBe(beta);
    expect(getCnPlanningPets(live).find(row=>row.id===500639)?.name).toBe('薄金鬼');
  });

  it('restores and imports unmarked beta plans only with a matching beta source identity',()=>{
    const betaCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===beta);
    const draft=createCnBossReleaseDraft({teamSlots:[{}, {}, {}]},'eq',betaCatalog);
    draft.actionDrafts=draft.actionDrafts.filter(row=>row.skillId===10101012);
    for(const [write,read] of [
      [createWorkbenchDraftSnapshot,parseWorkbenchDraft],
      [createWorkbenchProjectFileSnapshot,parseWorkbenchProjectFile],
    ]){
      const payload=write(draft);
      for(const row of [payload,...payload.scenarioWorkspace.scenarios.map(scenario=>scenario.draft)]){
        delete row.cnPlanning.source.sourceSnapshotId;
      }
      const restored=read(JSON.stringify(payload));
      expect(restored?.cnPlanning?.source?.sourceSnapshotId).toBe(beta);
      expect(resolveCnPlanningSource(restored.cnPlanning).status).toBe('ready');
      expect(restored.actionDrafts.map(row=>row.skillId)).toEqual(draft.actionDrafts.map(row=>row.skillId));
      expect(inspectCnCharacterPlanning({planning:restored.cnPlanning,actions:restored.actionDrafts,
        teamSlots:restored.teamSlots,baseline:restored.projectTransport.cnPlanningReferenceBaseline}).issues).toEqual([]);
      payload.cnPlanning.source.packageBuilds.default_package='35089360';
      expect(read(JSON.stringify(payload))).toBeNull();
    }
  });

  it('offers 源千代 in the actual picker and resolves versioned assets to files',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const picker=mount(CnPlanningCharacterSelect,{props:{index:0,slots:[{characterId:null}],heroes:catalog.characters,sourceSnapshotId:live}});
    expect(picker.find('option[value="hero:104001"]').text()).toBe('源千代');
    expect(getWorkbenchCharacterPortraitUrl(104001,live)).toBe('/assets/35102511/characters/tex_hero_head_big_104001.png');
    for(const asset of liveArt.assets)expect(existsSync(new FileURL(`../../../public/${asset.path}`,import.meta.url)),asset.path).toBe(true);
  });

  it('renders the new soul cards with official icons and keeps the beta catalogue separate',async()=>{
    const wrapper=mount(CnDirectLoadoutModal,{props:{visible:true,theme:'dark',mode:'soulessence',characterId:104001,
      characterName:'源千代',baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1},
      catalog:liveLoadout}});
    await flushPromises();
    const modal=document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modal).toBeTruthy();
    for(const [id,name] of [[10086,'庭有时雨'],[10148,'不思议集市'],[10164,'斩尽妖影']]){
      const card=modal.querySelector(`[data-item-id="${id}"]`);
      expect(card?.textContent).toContain(name);
      expect(card?.querySelector('img')?.getAttribute('src')).toBe(getWorkbenchLiveSoulessenceIconUrl(id));
    }
    await wrapper.setProps({catalog:betaLoadout,characterId:101010,characterName:'涂山小玉'});
    await flushPromises();
    expect(document.body.querySelectorAll('[data-item-id="10086"], [data-item-id="10148"], [data-item-id="10164"]'))
      .toHaveLength(0);
  });

  it('Wave 2: hides all 12 auto-triggered entry star-carries from library while preserving switch-derived blocks and clean Chinese summaries for all 20 abyss environments', async () => {
    const [{ isCnLibraryHiddenAction, formatCnAbyssEnvironmentSummary, resolveCnDodgeAttackPresentation }, { getCnAbyssRooms }] = await Promise.all([
      import('../../features/workbench/cnCoreBuffPresentation'),
      import('../../data/cnEnemyPresets'),
    ]);
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === live);
    const entryActions = liveCatalog.characters.flatMap(hero => hero.actions.filter(a => a.inputType === 203));
    expect(entryActions).toHaveLength(12);
    expect(entryActions.every(action => isCnLibraryHiddenAction(action))).toBe(true);
    for (const hero of liveCatalog.characters) {
      const visibleKinds = hero.actions.filter(a => !isCnLibraryHiddenAction(a)).map(a => a.actionKind);
      expect(visibleKinds).toContain('dodge');
      expect(visibleKinds).toContain('perfect-parry');
      expect(visibleKinds).toContain('plunging-attack');
      expect(visibleKinds).not.toContain('entry');
    }

    // Dodge-attack 204#XX15 presentation helper identifies 闪A across all 24 heroes
    for (const hero of liveCatalog.characters) {
      const pres = resolveCnDodgeAttackPresentation({
        actorCharacterId: hero.characterId,
        skillId: hero.characterId * 100 + 15,
        inputSkillId: hero.characterId * 100 + 1,
        inputActionKind: 'normal-attack',
      });
      expect(pres?.shortName, `hero ${hero.characterId}`).toBe('闪A');
    }

    // All 14 permanent + 6 rotating abyss environments produce non-empty Chinese summaries without raw IDs
    const rooms = getCnAbyssRooms(live);
    const permanentEnvs = new Map();
    const rotatingEnvs = new Map();
    for (const room of rooms) {
      if (room.environment) permanentEnvs.set(room.environment.id, room.environment);
      for (const env of room.selectableEnvironments ?? []) rotatingEnvs.set(env.id, env);
    }
    expect(permanentEnvs.size).toBe(14);
    expect(rotatingEnvs.size).toBe(6);
    for (const env of [...permanentEnvs.values(), ...rotatingEnvs.values()]) {
      const text = formatCnAbyssEnvironmentSummary(env);
      expect(text.length, env.name).toBeGreaterThan(4);
      expect(text).not.toMatch(/1700\d{4}|10100\d\d|10200\d\d|abyss:/);
    }
    const supportEnv = permanentEnvs.get(1020007);
    expect(formatCnAbyssEnvironmentSummary(supportEnv)).toContain('20s 周期');
    expect(formatCnAbyssEnvironmentSummary(supportEnv)).toContain('无来袭攻击');
  });

  it('8-way detail transparency: renders 209 perfect-parry fixed-target notice, 204 闪A native names (109001 闪避 / 199001 冲刺攻击), effectSafe tactical successors, and verified-only ruler sanitizer', async () => {
    const [
      { default: CnSelectionDamageDetail },
      {
        CN_PERFECT_PARRY_FIXED_TARGET_NOTICE,
        resolveCnDodgeAttackPresentation,
        resolveCnPerfectParryPresentation,
        sanitizeCnHandoffRuler,
      },
    ] = await Promise.all([
      import('../../features/workbench/CnSelectionDamageDetail.vue'),
      import('../../features/workbench/cnCoreBuffPresentation'),
    ]);

    // 1) Pure presentation helpers: 109001 -> 原生「闪避」, 199001 -> 原生「冲刺攻击」, 104001 -> 原生「闪A」
    expect(resolveCnDodgeAttackPresentation({
      actorCharacterId: 109001,
      skillId: 10900115,
      inputSkillId: 10900101,
      inputActionKind: 'normal-attack',
    })).toMatchObject({
      shortName: '闪A',
      nativeSkillName: '闪避',
      nativeSkillHint: '原生技能名：闪避',
    });
    expect(resolveCnDodgeAttackPresentation({
      actorCharacterId: 199001,
      skillId: 19900115,
      inputSkillId: 19900101,
      inputActionKind: 'normal-attack',
    })).toMatchObject({
      shortName: '闪A',
      nativeSkillName: '冲刺攻击',
      nativeSkillHint: '原生技能名：冲刺攻击',
    });
    expect(resolveCnPerfectParryPresentation({
      actorCharacterId: 104001,
      skillId: 10400127,
      actionKind: 'perfect-parry',
    })).toMatchObject({
      actionKind: 'perfect-parry',
      noticeText: CN_PERFECT_PARRY_FIXED_TARGET_NOTICE,
    });

    // 2) Verified-only sanitizer drops synthetic safe & disables snapping for unknown/candidate static guides
    const sanitizedUnknown = sanitizeCnHandoffRuler(
      {
        points: [
          { kind: 'earliest', label: '最早可断', inputAtMs: 420, xPx: 42, evidence: 'static', snapEligible: true },
          { kind: 'safe', label: '不丢伤最佳衔接', inputAtMs: 2660, xPx: 266, evidence: 'static', snapEligible: true },
        ],
        markers: [
          { inputAtMs: 420, xPx: 42, labels: ['最早可断'], points: [{ kind: 'earliest', label: '最早可断', inputAtMs: 420, xPx: 42, deltaMs: 0, evidence: 'static', snapEligible: true }] },
          { inputAtMs: 2660, xPx: 266, labels: ['不丢伤最佳衔接'], points: [{ kind: 'safe', label: '不丢伤最佳衔接', inputAtMs: 2660, xPx: 266, deltaMs: 0, evidence: 'static', snapEligible: true }] },
        ],
        status: 'unknown',
      },
      { source: 'static-catalog', status: 'unknown' },
    );
    expect(sanitizedUnknown.points).toHaveLength(1);
    expect(sanitizedUnknown.points[0]).toMatchObject({ kind: 'earliest', snapEligible: false, unverified: true });
    expect(sanitizedUnknown.markers).toHaveLength(1);
    expect(sanitizedUnknown.markers[0].points[0].snapEligible).toBe(false);

    // 3) CnSelectionDamageDetail renders 209 fixed-target notice & 204 闪A native names
    const actions = [
      {
        id: 'parry-1',
        type: 'skill',
        actorId: 'actor-104001',
        actorCharacterId: 104001,
        skillId: 10400127,
        inputSkillId: 10400127,
        actionKind: 'perfect-parry',
        inputActionKind: 'perfect-parry',
        name: '格挡',
        shortName: '挡',
        startMs: 0,
        durationMs: 2660,
        displayDurationMs: 2660,
        sourceSnapshotId: live,
      },
      {
        id: 'da-109001',
        type: 'skill',
        actorId: 'actor-109001',
        actorCharacterId: 109001,
        skillId: 10900115,
        inputSkillId: 10900101,
        actionKind: 'dodge-attack',
        inputActionKind: 'normal-attack',
        name: '闪A',
        shortName: '闪A',
        startMs: 20,
        durationMs: 160,
        displayDurationMs: 160,
        sourceSnapshotId: live,
      },
      {
        id: 'da-199001',
        type: 'skill',
        actorId: 'actor-199001',
        actorCharacterId: 199001,
        skillId: 19900115,
        inputSkillId: 19900101,
        actionKind: 'dodge-attack',
        inputActionKind: 'normal-attack',
        name: '闪A',
        shortName: '闪A',
        startMs: 20,
        durationMs: 400,
        displayDurationMs: 400,
        sourceSnapshotId: live,
      },
      {
        id: 'ruby-h',
        type: 'skill',
        actorId: 'actor-103002',
        actorCharacterId: 103002,
        skillId: 10300210,
        inputSkillId: 10300210,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '重击',
        shortName: 'H',
        startMs: 0,
        durationMs: 3500,
        displayDurationMs: 3500,
        sourceSnapshotId: live,
      },
      {
        id: 'ruby-dodge',
        type: 'skill',
        actorId: 'actor-103002',
        actorCharacterId: 103002,
        skillId: 10300214,
        inputSkillId: 10300214,
        actionKind: 'dodge',
        inputActionKind: 'dodge',
        name: '闪避',
        shortName: '闪',
        startMs: 540,
        durationMs: 20,
        displayDurationMs: 20,
        sourceSnapshotId: live,
      },
    ];
    const detail = mount(CnSelectionDamageDetail, {
      props: {
        actors: [
          { id: 'actor-104001', characterId: 104001, name: '源千代' },
          { id: 'actor-109001', characterId: 109001, name: '末音' },
          { id: 'actor-199001', characterId: 199001, name: '星临者' },
          { id: 'actor-103002', characterId: 103002, name: '红宝石' },
        ],
        actions,
        report: null,
        selectedActionId: 'parry-1',
        focusItem: { kind: 'action', id: 'parry-1' },
        baseline: { grade: 0, firstPassiveStartup: 0 },
        baselinesByCharacter: { 103002: { grade: 0, firstPassiveStartup: 0 } },
      },
    });
    expect(detail.get('[data-testid="cn-detail-action-tactical-note"]').text()).toContain(
      '固定靶无来袭场景下仅建模主动架势与取消后摇，不含极限格挡/弹反伤害',
    );

    await detail.setProps({ selectedActionId: 'da-109001', focusItem: { kind: 'action', id: 'da-109001' } });
    expect(detail.get('[data-testid="cn-detail-action-title"]').text()).toBe('闪A');
    expect(detail.get('[data-testid="cn-detail-action-flavor"]').text()).toContain('原生技能名：闪避');
    expect(detail.get('[data-testid="cn-detail-action-tactical-note"]').text()).toContain('闪避');

    await detail.setProps({ selectedActionId: 'da-199001', focusItem: { kind: 'action', id: 'da-199001' } });
    expect(detail.get('[data-testid="cn-detail-action-title"]').text()).toBe('闪A');
    expect(detail.get('[data-testid="cn-detail-action-flavor"]').text()).toContain('原生技能名：冲刺攻击');
    expect(detail.get('[data-testid="cn-detail-action-tactical-note"]').text()).toContain('冲刺攻击');

    // Ruby H@0 -> dodge@540 resolves verified effectSafe (+0.54s) via expanded EFFECT_SAFE_INPUT_TYPES
    await detail.setProps({ selectedActionId: 'ruby-h', focusItem: { kind: 'action', id: 'ruby-h' } });
    const effectCard = detail.get('[data-testid="cn-detail-action-completion-card"]');
    expect(effectCard.attributes('data-completion-kind')).toBe('effect-safe');
    expect(effectCard.text()).toContain('0.540 秒');
    expect(effectCard.text()).toContain('+0.54s');
  });

  it('r56 P1: renders Chiyo dodge-preserve continuation as A2 with 3 hits (never 闪A or —) while keeping genuine 闪A, and renders Ruby 01/2 as 普攻2 / 普攻 · 第2段 across edit-fast and full', async () => {
    const [
      { default: CnSelectionDamageDetail },
      { default: TimelineGridPreview },
      { createCnPlanningWorkerRuntime },
      { createCnPlanningActionDraft, CN_PLANNING_MODE, normalizeCnPlanning },
      { getCnPlanningActionPresentation, projectCnPlanningTimeline },
    ] = await Promise.all([
      import('../../features/workbench/CnSelectionDamageDetail.vue'),
      import('../../features/workbench/TimelineGridPreview.vue'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningTimeline'),
    ]);

    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === live);
    const planning = normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: liveCatalog });
    const runtime = createCnPlanningWorkerRuntime();
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 };

    // 1) Chiyo dodge-preserve continuation: A1@0 -> dodge@400 -> A@600 (both edit-fast & full)
    const chiyoPreserveActions = [
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'chiyo-a1', characterId: 104001, skillId: 10400101, startMs: 0, normalInputMode: 'tap' }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'chiyo-dodge', characterId: 104001, skillId: 10400114, startMs: 400 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'chiyo-cont-a2', characterId: 104001, skillId: 10400101, startMs: 600, normalInputMode: 'tap' }),
    ];
    let chiyoFullReport = null;
    let chiyoFullProjected = null;
    for (const resultMode of ['edit-fast', 'full']) {
      const res = await runtime({
        kind: 'cn-planning',
        bossScope: true,
        resultMode,
        options: {
          planning,
          teamSlots: [{ characterId: 104001 }],
          initialActorId: 'actor-104001',
          baseline,
          actions: chiyoPreserveActions,
          observationMs: 10000,
        },
      });
      expect(res.ok, `${resultMode}: ${res.error}`).toBe(true);
      const projected = projectCnPlanningTimeline({
        planning,
        actions: chiyoPreserveActions,
        report: res.report,
        current: true,
        baseline,
        teamSlots: [{ characterId: 104001 }],
        initialActorId: 'actor-104001',
      });
      const cont = projected.find(a => a.id === 'chiyo-cont-a2');
      expect(cont, resultMode).toMatchObject({
        skillId: 10400102,
        actionKind: 'normal-attack',
        shortName: 'A2',
        name: '普攻 2段',
        timelineName: '普攻 2段',
        dodgePreservedContinuation: true,
      });
      expect(cont.name).not.toContain('闪A');
      if (resultMode === 'full') {
        chiyoFullReport = res.report;
        chiyoFullProjected = projected;
      }
    }

    // Verify TimelineGridPreview block & hover tooltip for Chiyo dodge-preserve A2
    const chiyoTimeline = mount(TimelineGridPreview, {
      props: {
        planningMode: true,
        compactPlanning: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代' }],
        actions: chiyoFullProjected,
        selectedActionId: 'chiyo-cont-a2',
        selectedActionIds: ['chiyo-cont-a2'],
      },
    });
    const contBlock = chiyoTimeline.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-cont-a2"]');
    const contTooltip = contBlock.attributes('data-cn-tooltip') || '';
    expect(contTooltip).toContain('普攻 2段');
    expect(contTooltip).toContain('A2');
    expect(contTooltip).toContain('闪避保段续接');
    expect(contTooltip).not.toContain('闪A');

    // Verify CnSelectionDamageDetail for Chiyo dodge-preserve A2: title A2, no 闪A tactical card, hitCount = 3 段!
    const chiyoDetail = mount(CnSelectionDamageDetail, {
      props: {
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代' }],
        actions: chiyoFullProjected,
        report: chiyoFullReport,
        selectedActionId: 'chiyo-cont-a2',
        focusItem: { kind: 'action', id: 'chiyo-cont-a2' },
        baseline,
      },
    });
    expect(chiyoDetail.get('[data-testid="cn-detail-action-title"]').text()).toContain('A2');
    expect(chiyoDetail.get('[data-testid="cn-detail-action-title"]').text()).not.toContain('闪A');
    expect(chiyoDetail.get('[data-testid="cn-detail-action-flavor"]').text()).toContain('闪避保段续接');
    expect(chiyoDetail.find('[data-testid="cn-detail-action-tactical-note"]').exists()).toBe(false);
    expect(chiyoDetail.get('[data-testid="cn-detail-action-hits"]').text()).toBe('3 段');
    expect(chiyoDetail.findAll('[data-testid="cn-detail-hit-pill"]')).toHaveLength(3);
    expect(Number(chiyoDetail.get('[data-testid="cn-detail-action-total"]').text().replace(/,/g, ''))).toBeGreaterThan(0);

    // 2) Chiyo empty-axis dodge@0 -> A@20 still renders genuine 闪A (both edit-fast & full)
    const chiyoGenuineDaActions = [
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'chiyo-open-dodge', characterId: 104001, skillId: 10400114, startMs: 0 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'chiyo-open-da', characterId: 104001, skillId: 10400101, startMs: 20, normalInputMode: 'tap' }),
    ];
    for (const resultMode of ['edit-fast', 'full']) {
      const res = await runtime({
        kind: 'cn-planning',
        bossScope: true,
        resultMode,
        options: {
          planning,
          teamSlots: [{ characterId: 104001 }],
          initialActorId: 'actor-104001',
          baseline,
          actions: chiyoGenuineDaActions,
          observationMs: 10000,
        },
      });
      expect(res.ok, `genuine-da ${resultMode}: ${res.error}`).toBe(true);
      const projected = projectCnPlanningTimeline({
        planning,
        actions: chiyoGenuineDaActions,
        report: res.report,
        current: true,
        baseline,
        teamSlots: [{ characterId: 104001 }],
        initialActorId: 'actor-104001',
      });
      const da = projected.find(a => a.id === 'chiyo-open-da');
      expect(da.actionKind).toBe('dodge-attack');
      expect(da.shortName).toBe('闪A');
      expect(da.dodgePreservedContinuation).toBeUndefined();
      if (resultMode === 'full') {
        const daDetail = mount(CnSelectionDamageDetail, {
          props: {
            actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代' }],
            actions: projected,
            report: res.report,
            selectedActionId: 'chiyo-open-da',
            focusItem: { kind: 'action', id: 'chiyo-open-da' },
            baseline,
          },
        });
        expect(daDetail.get('[data-testid="cn-detail-action-title"]').text()).toBe('闪A');
        expect(daDetail.get('[data-testid="cn-detail-action-tactical-note"]').text()).toContain('闪A');
      }
    }

    // 3) Ruby reloaded enhanced normal dodge-preserve: H@0 -> H@780 -> A@1580 (01/1) -> dodge@1980 -> A@2280 (01/2)
    const rubyActions = [
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'ruby-h1', characterId: 103002, skillId: 10300210, startMs: 0 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'ruby-h2', characterId: 103002, skillId: 10300210, startMs: 780 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'ruby-a1', characterId: 103002, skillId: 10300201, startMs: 1580, normalInputMode: 'tap' }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'ruby-dodge', characterId: 103002, skillId: 10300214, startMs: 1980 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'ruby-a2', characterId: 103002, skillId: 10300201, startMs: 2280, normalInputMode: 'tap' }),
    ];
    let rubyFullReport = null;
    let rubyFullProjected = null;
    for (const resultMode of ['edit-fast', 'full']) {
      const res = await runtime({
        kind: 'cn-planning',
        bossScope: true,
        resultMode,
        options: {
          planning,
          teamSlots: [{ characterId: 103002 }],
          initialActorId: 'actor-103002',
          baseline,
          actions: rubyActions,
          observationMs: 10000,
        },
      });
      expect(res.ok, `ruby ${resultMode}: ${res.error}`).toBe(true);
      const projected = projectCnPlanningTimeline({
        planning,
        actions: rubyActions,
        report: res.report,
        current: true,
        baseline,
        teamSlots: [{ characterId: 103002 }],
        initialActorId: 'actor-103002',
      });
      expect(projected.find(a => a.id === 'ruby-a1'), `ruby-a1 ${resultMode}`).toMatchObject({
        name: '普攻 · 第1段',
        timelineName: '普攻1',
        shortName: 'A1',
        mainLifecycle: expect.objectContaining({ controlId: 10300201, formIndex: 1 }),
      });
      expect(projected.find(a => a.id === 'ruby-a2'), `ruby-a2 ${resultMode}`).toMatchObject({
        name: '普攻 · 第2段',
        timelineName: '普攻2',
        shortName: 'A2',
        mainLifecycle: expect.objectContaining({ controlId: 10300201, formIndex: 2 }),
      });
      if (resultMode === 'full') {
        rubyFullReport = res.report;
        rubyFullProjected = projected;
      }
    }

    const rubyTimeline = mount(TimelineGridPreview, {
      props: {
        planningMode: true,
        compactPlanning: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [{ id: 'actor-103002', characterId: 103002, name: '红宝石' }],
        actions: rubyFullProjected,
        selectedActionId: 'ruby-a2',
        selectedActionIds: ['ruby-a2'],
      },
    });
    const rubyA2Block = rubyTimeline.get('[data-testid="workbench-timeline-action"][data-action-id="ruby-a2"]');
    expect(rubyA2Block.attributes('data-cn-tooltip') || '').toContain('普攻 · 第2段');
    expect(rubyA2Block.attributes('data-cn-tooltip') || '').not.toContain('普攻 · 第1段');

    const rubyDetail = mount(CnSelectionDamageDetail, {
      props: {
        actors: [{ id: 'actor-103002', characterId: 103002, name: '红宝石' }],
        actions: rubyFullProjected,
        report: rubyFullReport,
        selectedActionId: 'ruby-a1',
        focusItem: { kind: 'action', id: 'ruby-a1' },
        baseline,
      },
    });
    expect(rubyDetail.get('[data-testid="cn-detail-action-title"]').text()).toBe('普攻 · 第1段');
    await rubyDetail.setProps({ selectedActionId: 'ruby-a2', focusItem: { kind: 'action', id: 'ruby-a2' } });
    expect(rubyDetail.get('[data-testid="cn-detail-action-title"]').text()).toBe('普攻 · 第2段');
    expect(rubyDetail.get('[data-testid="cn-detail-action-hits"]').text()).toBe('3 段');

    // All 12 Ruby enhanced normal forms map sequentially 1..12
    const expectedRubyForms = [
      [10300201, 1, 1], [10300201, 2, 2], [10300201, 3, 3],
      [10300202, 1, 4], [10300202, 2, 5], [10300202, 3, 6],
      [10300203, 1, 7], [10300203, 2, 8], [10300203, 3, 9],
      [10300204, 0, 10], [10300204, 1, 11], [10300204, 2, 12],
    ];
    for (const [ctrl, form, stage] of expectedRubyForms) {
      const pres = getCnPlanningActionPresentation(ctrl, form, null, live, ctrl);
      expect(pres.display, `${ctrl}#${form}`).toMatchObject({
        variantName: `普攻 · 第${stage}段`,
        timelineName: `普攻${stage}`,
        shortName: `A${stage}`,
        stage,
      });
    }
  }, 180000);

  it('r58 Wave 1B: Workbench unifies lane build/level/slot entries into 4-tab CnDirectLoadoutModal and applies Chiyo max-level defaults & Star Archive recommendations', async () => {
    window.localStorage.clear();
    const { default: Workbench } = await import('../../views/Workbench.vue');
    const wrapper = mount(Workbench, {
      attachTo: document.body,
      global: { stubs: { RouterLink: true } },
    });
    await flushPromises();

    // Select 源千代 (104001) in slot 0 of fresh blank public-live scenario
    const slot0Select = wrapper.get('[data-testid="workbench-cn-character"]');
    await slot0Select.setValue('hero:104001');
    await flushPromises();

    // Lane header reflects Lv.100 default immediately
    const levelChip = wrapper.get('[data-testid="cn-lane-level-chip"]');
    expect(levelChip.text()).toContain('Lv.100');

    // Clicking ⚙ opens unified CnDirectLoadoutModal on role tab with ZERO duplicate testids
    await wrapper.get('[data-testid="cn-lane-build"]').trigger('click');
    await flushPromises();
    const modal = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modal).toBeTruthy();
    expect(modal.querySelector('[data-testid="cn-modal-mode-role"]').getAttribute('aria-selected')).toBe('true');
    expect(modal.querySelector('[data-testid="cn-modal-panel-role"]')).toBeTruthy();
    expect(document.body.querySelectorAll('[data-testid="cn-character-level"]')).toHaveLength(1);
    expect(modal.querySelector('[data-testid="cn-character-level"]').value).toBe('100');
    expect(modal.querySelector('[data-testid="cn-talent-rank"]').value).toBe('12');
    expect(modal.querySelector('[data-testid="cn-grade"]').value).toBe('0');
    expect(modal.querySelector('[data-testid="cn-hero-favorability-level"]').value).toBe('0');
    expect(modal.querySelector('[data-testid="cn-talent-rune-67"]').checked).toBe(true);
    expect(modal.querySelector('[data-testid="cn-talent-rune-75"]').checked).toBe(true);
    expect(modal.querySelector('[data-testid="cn-talent-rune-count-76"]').value).toBe('3');

    const statStrip = modal.querySelector('[data-testid="cn-modal-stat-strip"]');
    expect(statStrip.textContent).toContain('Lv.100 · 12阶 · 0弦');

    // Editing grade inside modal immediately refreshes live stat strip
    modal.querySelector('[data-testid="cn-modal-grade-1"]').click();
    await flushPromises();
    expect(statStrip.textContent).toContain('Lv.100 · 12阶 · 1弦');

    // Wait for loadout catalog to finish loading, then switch to 灵子 & equip top official recommendation
    modal.querySelector('[data-testid="cn-modal-mode-soulessence"]').click();
    await vi.waitFor(() => {
      const m = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
      expect(m?.querySelectorAll('[data-testid="cn-modal-item-card"]').length).toBeGreaterThan(0);
    }, { timeout: 10000 });
    const soulPinned = modal.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(soulPinned?.textContent).toContain('官方核心推荐');
    soulPinned.querySelector('[data-testid="cn-modal-item-card"]').click();
    await flushPromises();
    expect(modal.querySelector('[data-testid="cn-modal-soul-level"]').value).toBe('100');
    expect(modal.querySelector('[data-testid="cn-modal-soul-grade-0"]').classList.contains('active')).toBe(true);

    // Switch to 装备（5 槽） & equip top official slot-1 weapon -> max level + quality 5 (传奇) + 0星
    modal.querySelector('[data-testid="cn-modal-mode-equipment"]').click();
    await flushPromises();
    const equipPinned = modal.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(equipPinned?.textContent).toContain('高级装备');
    const topWeaponCard = equipPinned.querySelector('[data-testid="cn-modal-item-card"]');
    const topWeaponId = Number(topWeaponCard.dataset.itemId);
    const expectedMaxEqLv = Math.max(
      ...liveLoadout.tables.accessory_level.filter(r => r.accessoryId === topWeaponId).map(r => r.level),
    );
    topWeaponCard.click();
    await flushPromises();
    expect(modal.querySelector('[data-testid="cn-modal-equip-level"]').value).toBe(String(expectedMaxEqLv));
    expect(modal.querySelector('[data-testid="cn-modal-equip-quality-5"]').classList.contains('active')).toBe(true);
    expect(modal.querySelector('[data-testid="cn-modal-equip-grade-0"]').classList.contains('active')).toBe(true);

    // Switch to 奇波 -> 「源千代的国服推荐」 includes #500558 黑白无安 -> deploy defaults to Lv.100 & empty signatureLevel
    modal.querySelector('[data-testid="cn-modal-mode-pet"]').click();
    await flushPromises();
    const petPinned = modal.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(petPinned?.textContent).toContain('源千代的国服推荐');
    const wuanCard = petPinned.querySelector('[data-testid="cn-modal-item-card"][data-item-id="500558"]');
    expect(wuanCard).toBeTruthy();
    expect(wuanCard.textContent).toContain('暗印记辅助');
    wuanCard.click();
    await flushPromises();
    expect(modal.querySelector('[data-testid="cn-modal-pet-level"]').value).toBe('100');
    expect(modal.querySelector('[data-testid="cn-modal-pet-signature"]').value).toBe('');

    // Close modal & verify clicking [灵], [武], and level chip open the same unified modal on their tabs
    modal.querySelector('[data-testid="cn-modal-close"]').click();
    await flushPromises();
    expect(document.body.querySelector('[data-testid="cn-direct-loadout-modal"]')).toBeNull();

    await wrapper.get('[data-testid="cn-lane-slot-soulessence"]').trigger('click');
    await flushPromises();
    expect(document.body.querySelector('[data-testid="cn-modal-mode-soulessence"]').getAttribute('aria-selected')).toBe('true');

    await wrapper.get('[data-testid="cn-lane-slot-equip-1"]').trigger('click');
    await flushPromises();
    expect(document.body.querySelector('[data-testid="cn-modal-mode-equipment"]').getAttribute('aria-selected')).toBe('true');

    await wrapper.get('[data-testid="cn-lane-level-chip"]').trigger('click');
    await flushPromises();
    expect(document.body.querySelector('[data-testid="cn-modal-mode-role"]').getAttribute('aria-selected')).toBe('true');

    wrapper.unmount();
  }, 60000);
});
