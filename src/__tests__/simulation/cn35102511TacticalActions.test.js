import { describe, expect, it } from 'vitest';
import planningCatalog from '../../data/cn35102511PlanningCatalog.json';
import handoffCatalog from '../../data/cn35102511HandoffCatalog.json';
import { resolveAzPrActionInputBinding } from '../../domain/azprInputCommandProfile';
import { lookupCnStaticHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import { loadCnCharacterRuntimeSource } from '../../data/cnCharacterRuntimeSource';
import { createCnTeamPlanningInput } from '../../domain/cnTeamPlanning';
import { createCnCharacterPlanningInput } from '../../domain/cnCharacterPlanning';
import { resolveCnPlanningSource, createCnPlanningActionDraft } from '../../domain/cnPlanningDraft';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { applyCnBossReleaseScope } from '../../domain/cnBossRelease';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { createCnResultReport } from '../../simulation/projection/cnHeadlessResultReport';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { verifyCnHandoffGuide, withCnHandoffProbe } from '../../simulation/projection/cnHandoffGuides';

const tacticalKinds = ['dodge', 'perfect-parry', 'plunging-attack'];

describe('35102511 tactical action contract', () => {
  it('publishes all three native actions for all 24 live heroes and hides entry carries', () => {
    expect(planningCatalog.characters).toHaveLength(24);
    expect(planningCatalog.characters.every(hero =>
      tacticalKinds.every(kind => hero.actions.some(action => action.actionKind === kind)))).toBe(true);
    expect(planningCatalog.characters.flatMap(hero => hero.actions.filter(action => tacticalKinds.includes(action.actionKind))))
      .toHaveLength(72);
    expect(planningCatalog.characters.flatMap(hero => hero.actions.filter(action => action.inputType === 203)))
      .toHaveLength(12);
    expect(planningCatalog.characters.flatMap(hero => hero.actions.filter(action => action.inputType === 203))
      .every(action => action.autoTriggeredOnly === true && action.libraryHidden === true)).toBe(true);
  });

  it('keeps source slots and blue-star key labels distinct', () => {
    const hero = planningCatalog.characters.find(row => row.characterId === 104001);
    expect(hero.actions.find(action => action.actionKind === 'dodge')).toMatchObject({ skillId: 10400114, inputType: 101 });
    expect(hero.actions.find(action => action.actionKind === 'perfect-parry')).toMatchObject({ skillId: 10400127, inputType: 209 });
    expect(hero.actions.find(action => action.actionKind === 'plunging-attack')).toMatchObject({ skillId: 10400111, inputType: 301 });
    expect(resolveAzPrActionInputBinding({ type: 'skill', actionKind: 'dodge' }).keyLabel).toBe('Shift');
    expect(resolveAzPrActionInputBinding({ type: 'skill', actionKind: 'perfect-parry' }).keyLabel).toBe('RMB');
    expect(resolveAzPrActionInputBinding({ type: 'skill', actionKind: 'plunging-attack' }).keyLabel).toBe('LMB');
  });

  it('provides static 0ms placement rows for every tactical action', () => {
    for (const hero of planningCatalog.characters) {
      for (const action of hero.actions.filter(row => tacticalKinds.includes(row.actionKind))) {
        const entry = lookupCnStaticHandoffEntry({
          sourceSnapshotId: planningCatalog.sourceSnapshotId,
          characterId: hero.characterId,
          skillId: action.skillId,
        });
        expect(entry).toMatchObject({ actionKind: action.actionKind, controlId: action.controlId, formIndex: 0 });
        expect(entry.naturalStopDeltaMs).toBeGreaterThan(0);
        expect(entry.bestCutoffDeltaMs == null || entry.bestCutoffDeltaMs <= entry.naturalStopDeltaMs).toBe(true);
      }
    }
  });

  it('keeps the live catalog tactical transitions core-witnessed in all eight directions', () => {
    const catalog = handoffCatalog;
    const directions = ['normal-attack', 'charged-attack', 'star-skill', 'ultimate',
      'dodge', 'perfect-parry', 'plunging-attack', 'switch'];
    const tactical = catalog.entries.filter(entry => tacticalKinds.includes(entry.actionKind));
    expect(tactical).toHaveLength(72);
    expect(catalog.entries.every(entry => directions.every(kind => entry.transitions?.[kind]))).toBe(true);
    expect(tactical.some(entry => entry.sourceEvidence?.includes('native-control-frame-duration'))).toBe(false);
    for (const entry of catalog.entries) {
      expect(entry.naturalStopDeltaMs == null || entry.naturalStopDeltaMs % 20===0).toBe(true);
      for (const transition of Object.values(entry.transitions ?? {})) {
        for (const [key,value] of Object.entries(transition)) if(key.endsWith('DeltaMs')&&Number.isFinite(value)) expect(value % 20).toBe(0);
        if (Number.isFinite(transition.safeDeltaMs) && Number.isFinite(entry.naturalStopDeltaMs))
          expect(transition.safeDeltaMs).toBeLessThanOrEqual(entry.naturalStopDeltaMs);
        expect(transition.reasons??[]).not.toEqual(expect.arrayContaining(['damage-evidence-unbound']));
        expect(transition.reasons??[]).not.toEqual(expect.arrayContaining(['compound-successor-unmeasured']));
        expect(transition.reasons??[]).not.toEqual(expect.arrayContaining(['handoff-insufficient-sp']));
      }
    }
  });

  it('contains one measured dodge-attack predecessor per live hero', () => {
    const catalog = handoffCatalog;
    const rows = catalog.entries.filter(entry => entry.actionKind === 'dodge-attack');
    expect(rows.map(row => row.characterId).sort((a, b) => a - b)).toEqual(catalog.characterIds.slice().sort((a, b) => a - b));
    expect(rows.every(row => row.transitions?.['perfect-parry'] &&
      !row.sourceEvidence?.includes('native-control-frame-duration'))).toBe(true);
  });

  it('keeps native programs available for dodge, parry and plunge', async () => {
    const source = await loadCnCharacterRuntimeSource(104001, 'cn-pc-35102511-planning');
    for (const skillId of [10400114, 10400127, 10400111]) {
      expect(source.bundle.skills.some(skill => skill.skillId === skillId)).toBe(true);
      expect(source.programs.programs.some(program => program.controlId === skillId)).toBe(true);
    }
  });

  it('executes one source-bound tactical action for every live hero', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const control = catalog.characters.find(hero => hero.characterId === 101003);
    const controlSource = await loadCnCharacterRuntimeSource(control.characterId, 'cn-pc-35102511-planning');
    for (const hero of catalog.characters) {
      const controlHero = hero.characterId === control.characterId
        ? catalog.characters.find(row => row.characterId !== control.characterId)
        : control;
      const source = await loadCnCharacterRuntimeSource(hero.characterId, 'cn-pc-35102511-planning');
      const controlRuntime = controlHero.characterId === control.characterId
        ? controlSource
        : await loadCnCharacterRuntimeSource(controlHero.characterId, 'cn-pc-35102511-planning');
      for (const kind of tacticalKinds) {
        const action = hero.actions.find(row => row.actionKind === kind);
        const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
          planning,
          teamSlots: [{ characterId: hero.characterId }, { characterId: controlHero.characterId }],
          baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 },
          actions: [createCnPlanningActionDraft({ catalog, id: `${kind}-${hero.characterId}`, characterId: hero.characterId, skillId: action.skillId, startMs: 0 })],
        }, [source, controlRuntime]));
        const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulate(input));
        expect(report.actions.some(row => row.skillId === action.skillId)).toBe(true);
        expect(report.pendingDamageActions).toEqual([]);
      }
    }
  }, 300000);

  it('derives dodge-attack from the real 204 slot and rejects a fourth charge-window dodge', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const hero = catalog.characters.find(row => row.characterId === 104001);
    const controlHero = catalog.characters.find(row => row.characterId === 101003);
    const source = await loadCnCharacterRuntimeSource(hero.characterId, 'cn-pc-35102511-planning');
    const controlSource = await loadCnCharacterRuntimeSource(controlHero.characterId, 'cn-pc-35102511-planning');
    const dodge = hero.actions.find(row => row.actionKind === 'dodge');
    const normal = hero.actions.find(row => row.actionKind === 'normal-attack');
    const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
      planning, teamSlots: [{ characterId: hero.characterId }, { characterId: controlHero.characterId }],
      baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 },
      actions: [
        createCnPlanningActionDraft({ catalog, id: 'dodge', characterId: hero.characterId, skillId: dodge.skillId, startMs: 0 }),
        createCnPlanningActionDraft({ catalog, id: 'dodge-follow-a', characterId: hero.characterId, skillId: normal.skillId, startMs: 200 }),
      ],
    }, [source, controlSource]));
    const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulate(input));
    expect(report.actions.some(row => row.skillId === hero.characterId * 100 + 15)).toBe(true);
    expect(() => {
      const rejected = applyCnBossReleaseScope(createCnTeamPlanningInput({
        planning, teamSlots: [{ characterId: hero.characterId }, { characterId: controlHero.characterId }],
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 },
        actions: [0, 20, 40, 60].map((startMs, index) => createCnPlanningActionDraft({ catalog, id: `dodge-${index}`, characterId: hero.characterId, skillId: dodge.skillId, startMs })),
      }, [source, controlSource]));
      createCanonicalHeadlessCombatCore({ gameData: rejected.gameData }).simulate(rejected);
    }).toThrow(/闪避/);
  }, 120000);

  it('keeps Chiyo normal-chain continuation through dodge while the 2000ms trigger is alive', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const hero = catalog.characters.find(row => row.characterId === 104001);
    const partner = catalog.characters.find(row => row.characterId !== hero.characterId);
    const [source, partnerSource] = await Promise.all([
      loadCnCharacterRuntimeSource(hero.characterId, 'cn-pc-35102511-planning'),
      loadCnCharacterRuntimeSource(partner.characterId, 'cn-pc-35102511-planning'),
    ]);
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 };
    const normal = hero.actions.find(row => row.actionKind === 'normal-attack');
    const dodge = hero.actions.find(row => row.actionKind === 'dodge');
    const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
      planning, teamSlots: [{ characterId: hero.characterId }, { characterId: partner.characterId }], baseline,
      actions: [
        createCnPlanningActionDraft({ catalog, id: 'a1', characterId: hero.characterId, skillId: normal.skillId, startMs: 0, normalInputMode: 'tap' }),
        createCnPlanningActionDraft({ catalog, id: 'dodge-after-a1', characterId: hero.characterId, skillId: dodge.skillId, startMs: 400 }),
        createCnPlanningActionDraft({ catalog, id: 'a-after-dodge', characterId: hero.characterId, skillId: normal.skillId, startMs: 600, normalInputMode: 'tap' }),
      ],
    }, [source, partnerSource]));
    const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulate(input));
    expect(report.actions.some(row => row.skillId === 10400102 && row.startMs >= 600)).toBe(true);
  }, 180000);

  it.each([
    [103002, [[10,0],[10,780],[1,1580],[14,1980],[1,2280]], 10300201, 2],
    [104001, [[1,0],[1,260],[14,600],[1,800]], 10400103, 0],
    [104001, [[1,0],[14,3000],[1,3200]], 10400115, 0],
    [101010, [[1,0],[14,200],[1,400],[1,6000]], 10101001, 0],
  ])('resolves the native dodge successor for %i', async (characterId, sequence, expectedControl, expectedForm) => {
    const catalog = resolveCnPlanningSource({ mode: 'cn-current-source-planning', source: planningCatalog }).catalog;
    const source = await loadCnCharacterRuntimeSource(characterId, planningCatalog.sourceSnapshotId);
    const partner = catalog.characters.find(hero => hero.characterId !== characterId);
    const partnerSource = await loadCnCharacterRuntimeSource(partner.characterId, planningCatalog.sourceSnapshotId);
    const actions = sequence.map(([slot,startMs],index) => createCnPlanningActionDraft({ catalog, characterId,
      id: `input-${index}`, skillId: characterId*100+slot, startMs, ...(slot===1?{normalInputMode:'tap'}:{}) }));
    const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
      planning: { mode: 'cn-current-source-planning', source: planningCatalog },
      teamSlots: [{ characterId }, { characterId: partner.characterId }],
      baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 }, actions,
    }, [source, partnerSource]));
    const result = createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulate(input);
    const lifecycles = result.simulation.cnActionProgramRuns.mainSkillLifecycles;
    expect(lifecycles.filter(life => life.actorId===`actor-${characterId}`).at(-1)).toMatchObject({
      controlId: expectedControl, formIndex: expectedForm,
    });
    if(characterId===101010){
      expect(lifecycles.find(life=>life.actionId==='input-2')).toMatchObject({controlId:10101015,formIndex:0});
    }
  }, 180000);

  it('retains Anise E to heavy form witness', async()=>{
    const characterId=112002,catalog=planningCatalog,source=await loadCnCharacterRuntimeSource(characterId,catalog.sourceSnapshotId);
    const planning={mode:'cn-current-source-planning',source:catalog};
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:6,nativePanel:1,characterLevel:50};
    const e=createCnPlanningActionDraft({catalog,characterId,id:'e',skillId:11200212,startMs:0});
    const bind=actions=>applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],baseline,actions,observationMs:30000},source));
    const alone=bind([e]),core=createCanonicalHeadlessCombatCore({gameData:alone.gameData});
    const base=core.replayCnHandoffInput(alone,{trustedContract:true});
    expect(base.simulation.cnActionProgramRuns.interruptWindows.some(row=>row.inputPermissions.heavy&&row.dispatchKind==='cast-source-skill'&&row.sourceSkillIndex===3)).toBe(true);
    const input=bind([e,createCnPlanningActionDraft({catalog,characterId,id:'h',skillId:11200210,startMs:920})]);
    const result=core.replayCnHandoffInput(input,{trustedContract:true});
    expect(result.simulation.cnActionProgramRuns.mainSkillLifecycles.find(life=>life.actionId==='h')).toMatchObject({controlId:11200210,formIndex:3});
  },180000);

  it('replays Chiyo tactical handoffs against the frozen eight-way catalog', async()=>{
    const characterId=104001,actorId=`actor-${characterId}`,catalog=planningCatalog;
    const source=await loadCnCharacterRuntimeSource(characterId,catalog.sourceSnapshotId);
    const planning={mode:'cn-current-source-planning',source:catalog};
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0};
    const make=(slot,id,startMs)=>createCnPlanningActionDraft({catalog,characterId,id,skillId:characterId*100+slot,startMs,
      ...(slot===1?{normalInputMode:'tap'}:{})});
    const bind=actions=>applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,baseline,actions,observationMs:30000,
      teamSlots:[{characterId}]},source));
    const initial=bind([make(12,'e',0)]),core=createCanonicalHeadlessCombatCore({gameData:initial.gameData});
    const run=actions=>core.replayCnHandoffInput(bind(actions),{trustedContract:true});
    const rows=handoffCatalog.entries.filter(row=>row.characterId===characterId);
    const dodge=rows.find(row=>row.actionKind==='dodge');
    const dodgeAt=dodge.transitions['normal-attack'].presentation.find(row=>row.controlId===10400115)?.inputDeltaMs;
    expect(Number.isInteger(dodgeAt)).toBe(true);
    const prefixes=[
      [[make(12,'e',0)],'star-skill',[[101,14,'dodge'],[209,27,'perfect-parry'],[301,11,'plunging-attack']]],
      [[make(14,'d',0)],'dodge',[[1,1,'normal-attack']]],
      [[make(14,'d',0),make(1,'da',dodgeAt)],'dodge-attack',[[1,1,'normal-attack'],[3,12,'star-skill']]],
      [[make(27,'p',0)],'perfect-parry',[[1,1,'normal-attack']]],
      [[make(11,'j',0)],'plunging-attack',[[1,1,'normal-attack']]],
    ];
    for(const [prefix,kind,successors] of prefixes){
      const result=run(prefix),predecessor=prefix.at(-1);
      const row=rows.find(entry=>entry.actionKind===kind&&!entry.sourceContext&&!entry.compound);
      const life=result.simulation.cnActionProgramRuns.mainSkillLifecycles.find(item=>item.actionId===predecessor.id);
      expect(life.controlId).toBe(row.controlId);
      for(const [inputType,slot,nextKind] of successors){
        const guide=await verifyCnHandoffGuide({result,query:{actorId,actionId:predecessor.id,next:{actorId,inputType,skillId:characterId*100+slot}},
          replay(point){
            try{return {actionId:'next',result:withCnHandoffProbe('next',()=>run([...prefix,make(slot,'next',point.inputAtMs)]))};}
            catch(error){if(error.code||/许可|冷却|CN /.test(error.message))return {rejected:true};throw error;}
          }});
        const measured=row.transitions[nextKind];
        expect(guide.earliest?.inputAtMs==null?null:guide.earliest.inputAtMs-predecessor.startMs).toBe(measured.earliestDeltaMs);
        expect(guide.status==='verified'&&guide.safe?guide.safe.inputAtMs-predecessor.startMs:null).toBe(measured.safeDeltaMs);
      }
    }
  },300000);

  it('measures the Chiyo dodge control exit with actual replay', async()=>{
    const characterId=104001,actorId=`actor-${characterId}`,catalog=planningCatalog;
    const source=await loadCnCharacterRuntimeSource(characterId,catalog.sourceSnapshotId);
    const planning={mode:'cn-current-source-planning',source:catalog};
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:0};
    const make=(skillId,id,startMs)=>createCnPlanningActionDraft({catalog,characterId,id,skillId,startMs,
      ...(skillId===10400101?{normalInputMode:'tap'}:{})});
    const dodge=make(10400114,'d',0);
    const bind=actions=>applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,baseline,actions,observationMs:30000,
      teamSlots:[{characterId}]},source));
    const input=bind([dodge]),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
    const run=actions=>core.replayCnHandoffInput(bind(actions),{trustedContract:true});
    const guide=await verifyCnHandoffGuide({result:run([dodge]),query:{actorId,actionId:'d',next:{actorId,inputType:1,skillId:10400101}},
      replay(point){return {actionId:'next',result:withCnHandoffProbe('next',()=>run([dodge,make(10400101,'next',point.inputAtMs)]))};}});
    expect(guide.status).toBe('verified');
    expect(guide.safe.inputAtMs).toBeLessThan(guide.naturalStopMs);
    expect(guide.safe.evidence).toBe('replayed');
  },180000);

  it('accepts tactical actions as independent Worker roots in full/edit-fast and a two-hero team', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const runtime = createCnPlanningWorkerRuntime();
    const hero = catalog.characters.find(row => row.characterId === 104001);
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 };
    for (const kind of tacticalKinds) {
      const action = hero.actions.find(row => row.actionKind === kind);
      for (const resultMode of ['edit-fast', 'full']) {
        const response = await runtime({ kind: 'cn-planning', bossScope: true, resultMode,
          options: { planning, teamSlots: [{ characterId: hero.characterId }], baseline,
            actions: [createCnPlanningActionDraft({ catalog, id: `worker-${kind}`, characterId: hero.characterId, skillId: action.skillId, startMs: 0 })] } });
        expect(response.ok, response.error).toBe(true);
      }
    }
    const partner = catalog.characters.find(row => row.characterId !== hero.characterId);
    const action = hero.actions.find(row => row.actionKind === 'plunging-attack');
    const response = await runtime({ kind: 'cn-planning', bossScope: true, resultMode: 'full', options: {
      planning, teamSlots: [{ characterId: hero.characterId }, { characterId: partner.characterId }], baseline,
      actions: [createCnPlanningActionDraft({ catalog, id: 'worker-team-plunge', characterId: hero.characterId, skillId: action.skillId, startMs: 0 })],
    } });
    expect(response.ok, response.error).toBe(true);
  }, 180000);

  it('strictly settles E-to-parry-to-A and plunge-to-A chains on the 20ms grid', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const runtime = createCnPlanningWorkerRuntime();
    const hero = catalog.characters.find(row => row.characterId === 104001);
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 };
    const action = kind => hero.actions.find(row => row.actionKind === kind);
    const chains = [
      [createCnPlanningActionDraft({ catalog, id: 'e', characterId: hero.characterId, skillId: action('star-skill').skillId, startMs: 0 }),
        createCnPlanningActionDraft({ catalog, id: 'parry', characterId: hero.characterId, skillId: action('perfect-parry').skillId, startMs: 2000 }),
        createCnPlanningActionDraft({ catalog, id: 'a-after-parry', characterId: hero.characterId, skillId: action('normal-attack').skillId, startMs: 5000 })],
      [createCnPlanningActionDraft({ catalog, id: 'plunge', characterId: hero.characterId, skillId: action('plunging-attack').skillId, startMs: 0 }),
        createCnPlanningActionDraft({ catalog, id: 'a-after-plunge', characterId: hero.characterId, skillId: action('normal-attack').skillId, startMs: 4600 })],
    ];
    for(const actions of chains)for(const resultMode of ['edit-fast','full']){
      const response=await runtime({kind:'cn-planning',bossScope:true,resultMode,options:{planning,teamSlots:[{characterId:hero.characterId}],baseline,actions}});
      expect(response.ok,response.error).toBe(true);
      expect(response.error??'').not.toContain('动作需位于观察窗内并按 20ms 对齐');
    }
  },180000);

  it('enforces 35102511 EvadeState 500ms dodgeRecoverTime freeze on consecutive dodge for 101010/102001/199008 and all 24 catalog heroes', async () => {
    const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-35102511-planning');
    const planning = { mode: 'cn-current-source-planning', source: liveCatalog };
    const catalog = resolveCnPlanningSource(planning).catalog;
    const runtime = createCnPlanningWorkerRuntime();
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, firstPassiveStartup: 0, initialEnergy: 100 };

    // All 24 heroes in the 35102511 handoff catalog must have dodge->dodge >= 500ms (101008 = 560ms, other 23 = 500ms)
    const dodgeEntries = handoffCatalog.entries.filter(row => row.actionKind === 'dodge');
    expect(dodgeEntries).toHaveLength(24);
    for (const entry of dodgeEntries) {
      const expected = entry.characterId === 101008 ? 560 : 500;
      expect(entry.transitions.dodge.status, `${entry.characterId}`).toBe('verified');
      expect(entry.transitions.dodge.earliestDeltaMs, `${entry.characterId}`).toBe(expected);
      expect(entry.transitions.dodge.safeDeltaMs, `${entry.characterId}`).toBe(expected);
      if (entry.characterId === 101010 || entry.characterId === 199008) {
        expect(entry.transitions.dodge.earliestRoute, `${entry.characterId}`).toBe('stop');
        expect(entry.transitions.dodge.stopsPredecessor, `${entry.characterId}`).toBe(true);
      } else if (entry.characterId === 102001) {
        expect(entry.transitions.dodge.earliestRoute, `${entry.characterId}`).toBe('idle');
        expect(entry.transitions.dodge.stopsPredecessor, `${entry.characterId}`).toBe(false);
      }
    }

    // Core rejects <500ms consecutive dodge and admits 500ms for 101010, 102001, 199008
    for (const [characterId, tooEarlyMs] of [[101010, 240], [102001, 140], [199008, 220]]) {
      const dodgeSkillId = characterId * 100 + 14;
      const make = (id, startMs) => createCnPlanningActionDraft({ catalog, characterId, id, skillId: dodgeSkillId, startMs });
      const earlyRes = await runtime({
        kind: 'cn-planning', bossScope: true, resultMode: 'full',
        options: { planning, teamSlots: [{ characterId }], baseline, actions: [make('d1', 0), make('d2', tooEarlyMs)], observationMs: 5000 },
      });
      expect(earlyRes.ok, `${characterId} @${tooEarlyMs}ms should be rejected`).toBe(false);
      expect(earlyRes.error).toMatch(/闪避硬直冻结|来源许可窗口/);

      const almostRes = await runtime({
        kind: 'cn-planning', bossScope: true, resultMode: 'full',
        options: { planning, teamSlots: [{ characterId }], baseline, actions: [make('d1', 0), make('d2', 480)], observationMs: 5000 },
      });
      expect(almostRes.ok, `${characterId} @480ms should be rejected`).toBe(false);

      const okRes = await runtime({
        kind: 'cn-planning', bossScope: true, resultMode: 'full',
        options: { planning, teamSlots: [{ characterId }], baseline, actions: [make('d1', 0), make('d2', 500)], observationMs: 5000 },
      });
      expect(okRes.ok, `${characterId} @500ms: ${okRes.error}`).toBe(true);
    }
  }, 180000);
});
