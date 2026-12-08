import { describe, it, expect } from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import heroBundle from '../../../fixtures/client-intake/cn-xiaoyu-headless-source-2160028.json';
import cultivation from '../../../fixtures/client-intake/cn-xiaoyu-base-cultivation-2160028.json';
import a1 from '../../../fixtures/client-intake/cn-xiaoyu-a1-program-2160028.json';
import a1Property from '../../../fixtures/client-intake/cn-xiaoyu-a1-property-instruction-2160028.json';
import a2 from '../../../fixtures/client-intake/cn-xiaoyu-a2-program-2160028.json';
import a3Emitter from '../../../fixtures/client-intake/cn-xiaoyu-a3-emitter-program-2160028.json';
import a3Bullet from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
import a3Elements from '../../../fixtures/client-intake/cn-xiaoyu-a3-element-sources-2160028.json';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { compileProject } from '../../simulation/compiler/compileProject';
import { createWorkbenchProject, DEFAULT_WORKBENCH_SELECTION, getWorkbenchGameData } from '../../domain/workbenchProjectFactory';
import legacyPackage from '../../data/generated/verified-combat-mechanics-package.json';
import { installVerifiedCombatMechanicsPackage, clearInstalledVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';

function fixture() {
  const gameData = getWorkbenchGameData();
  const project = createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION);
  const scenario = compileProject(project, gameData);
  const action = scenario.actions.find(a => a.type === 'skill');
  const actor = scenario.actors.find(a => a.id === action.actorId);
  actor.characterId = 101010;
  scenario.enemy.stats = { ...scenario.enemy.stats, maxHp: 10000, maxToughness: 1000, initialToughness: 1000 };
  scenario.enemy.hpMultiplier = 1;
  const binding = source.levels[0];
  const [asset, localId] = binding.sourceKey.split('|');
  const contract = {
    rulesetId: 'cn-pc-0.3.0.6', build: '2160028', shieldPolicy: 'none', scheduling: 'native-packets',
    packets: [{ hitKey: 'first-contact', timeMs: 210, sourceSequencePath: [0],
      actorId: actor.id, actionId: action.id, targetId: scenario.enemy.id,
      sourceIdentity: { asset, localId },
      damage: { mode: 'normal', nativeFormula: source.formulaProgram, formulaParameters: binding.formulaParameters,
        formulaContext: { selfActorId: actor.id, sourceActorId: actor.id, sourceHeroGrade: 0 },
        attack: 1000, attackerLevel: 50, targetDefense: 0, critical: false },
    }],
  };
  // Source-bound hit test; does not claim automatic action/collision compilation.
  const core = createCanonicalHeadlessCombatCore({ gameData, compileProjectImpl: () => scenario });
  return { core, project, contract };
}

describe('CN standard headless input', () => {
  it('compiles current hero data without a legacy game catalog or compiler override', () => {
    const gameData = { kind: 'cn-headless-source', rulesetId: heroBundle.rulesetId, build: heroBundle.build, heroBundles: [heroBundle] };
    const core = createCanonicalHeadlessCombatCore({ gameData });
    const project = { id: 'cn-source', name: 'CN explicit first contact', schemaVersion: 1,
      time: { unit: 'ms', fps: 60, durationMs: 1000 },
      actors: [{ id: 'xiaoyu', characterId: 101010, level: 50, initialEnergy: 0, stats: { maxSp: 100 }, baselineSource: 'explicit-test-scenario' }],
      enemy: { id: 'target', baselineSource: 'explicit-test-target', stats: { maxHp: 10000, maxToughness: 1000, initialToughness: 1000 } },
      actions: [{ id: 'a1', type: 'skill', actorId: 'xiaoyu', targetId: 'target', skillId: 10101001, skillLevel: 1, startMs: 0, durationMs: 800 }],
    };
    const binding = source.levels[0];
    const [asset, localId] = binding.sourceKey.split('|');
    const contract = { rulesetId: heroBundle.rulesetId, build: heroBundle.build,
      scheduling: 'native-packets', shieldPolicy: 'none', packets: [{
        hitKey: 'cn-a1-contact', timeMs: 210, sourceSequencePath: [0],
        actorId: 'xiaoyu', actionId: 'a1', targetId: 'target', sourceIdentity: { asset, localId },
        damage: { mode: 'normal', nativeFormula: source.formulaProgram, formulaParameters: binding.formulaParameters,
          formulaContext: { selfActorId: 'xiaoyu', sourceActorId: 'xiaoyu', sourceHeroGrade: 0 },
          attack: 1000, attackerLevel: 50, targetDefense: 0, critical: false },
      }] };
    const run = core.simulate({ project, cnCombatContract: contract });
    expect(run.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(9800);
    expect(run.compilation.scenario.actors[0].name).toBe('涂山小玉');
    expect(run.compilation.scenario.mechanicsProfile.profileId).toBe('cn-pc-0.3.0.6-native-packets');
    const generated = { ...contract, packets: [],
      nativeSkillBindings: { catalog: a1.skillCatalog, levelSource: 'scenario-actions' },
      actionLayerBindings: { catalog: a1.catalog, objects: a1.objects, formulas: [] },
      automaticActionPrograms: { build: heroBundle.build, scenePolicy: 'stationary-single-target-assumed-hit', stepMs: 20,
        templates: [{ ownerKey: heroBundle.ownerKey, skillId: 10101001, program: a1.catalog.programs[0],
          selectedOrdinals: [a1.instruction.ordinal], initialOwnClockByOrdinal: { [a1.instruction.ordinal]: -1 },
          recoveryIdsBySource: Object.fromEntries(a1.instruction.targetElements.map(r => [r.sourceKey, '7001'])) }] },
      targetInjections: { objects: a1.objects, formulas: [source.formulaProgram], events: [], contextsByActor: { xiaoyu: {
        damage: { attack: 1000, attackerLevel: 50, targetDefense: 0, critical: false,
          formulaContext: { selfActorId: 'xiaoyu', sourceActorId: 'xiaoyu', sourceHeroGrade: 0 } },
        weakness: { breakValue: 375 }, energy: {}, lockGetTimerSeconds: 0,
      } } },
    };
    const automatic = core.simulate({ project, cnCombatContract: generated });
    expect(automatic.trace.cnCombat.threeValue.runtimeDeltas.map(d => d.delta)).toEqual([200, 25, 43909 / 65536]);
    expect(automatic.trace.cnCombat.cnActionProgramRuns.clocks).toHaveLength(1);
    const withProperty=structuredClone(generated);
    const template=withProperty.automaticActionPrograms.templates[0];
    expect(template.program.instructions.find(i=>i.ordinal===a1Property.ordinal).sourceKey).toBe(a1Property.sourceKey);
    template.selectedOrdinals.push(a1Property.ordinal);
    template.interruptAtEnd=true;
    withProperty.automaticActionProperties={statesByActor:{xiaoyu:{113:{exists:true,readOnly:false,stableThroughEnd:true}}}};
    const propertyRun=core.simulate({project,cnCombatContract:withProperty});
    const propertyEvents=propertyRun.simulation.effectTimeline.events.filter(e=>e.effectId?.startsWith('cn-action-property:'));
    expect(propertyEvents.map(e=>e.timeMs)).toContain(800);
    const propertiesAt=time=>resolveActiveEffectsAt(propertyRun.simulation.effectTimeline,time,{targetKind:'actor',targetId:'xiaoyu',calculatorOnly:true})
      .filter(e=>e.effectId.startsWith('cn-action-property:'));
    expect(propertiesAt(400)[0].modifiers[0]).toMatchObject({attributeId:113,valueRaw:29});
    expect(propertiesAt(801)).toHaveLength(0);
    expect(propertyRun.trace.cnCombat.cnActionProgramRuns.unhandled.some(op=>op.instruction.behaviorType==='ConfigSpecialStateBehaviorData')).toBe(false);
    const bridgeInstruction=template.program.instructions.find(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge.rawValue===0);
    template.selectedOrdinals.push(bridgeInstruction.ordinal);
    withProperty.automaticActionBridges={initialReady:false,inputs:[{actionId:'a1',ordinal:bridgeInstruction.ordinal,timeMs:400}]};
    const bridged=core.simulate({project,cnCombatContract:withProperty});
    expect(bridged.trace.cnCombat.cnActionBridges.requests).toMatchObject([{targetSkillId:10101002,timeMs:400}]);
    withProperty.automaticActionBridges.inputs[0].timeMs=100;
    expect(()=>core.simulate({project,cnCombatContract:withProperty})).toThrow('no observed active bridge');
    withProperty.automaticActionBridges.inputs[0].timeMs=400;
    const comboContract=structuredClone(withProperty);
    comboContract.automaticActionBridges.successors=[{sourceActionId:'a1',actionId:'a2',durationMs:600,skillLevel:1}];
    comboContract.automaticActionPrograms.templates.push({ownerKey:heroBundle.ownerKey,skillId:10101002,program:a2.program,
      selectedOrdinals:a2.selectedOrdinals,interruptAtEnd:true,
      initialOwnClockByOrdinal:Object.fromEntries(a2.selectedOrdinals.map(id=>[id,-1])),
      recoveryIdsBySource:Object.fromEntries(a2.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7002']))});
    comboContract.nativeSkillBindings.catalog=a2.skillCatalog;
    const mergedObjects=[...new Map([...a1.objects,...a2.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
    comboContract.targetInjections.objects=mergedObjects;
    comboContract.actionLayerBindings.objects=mergedObjects;
    comboContract.actionLayerBindings.catalog.programs=[...new Map([...a1.catalog.programs,a2.program].map(p=>[`${p.controlId}:${p.formIndex}`,p])).values()];
    const comboCore=createCanonicalHeadlessCombatCore({gameData:{...gameData,heroBundles:[a2.skillCatalog]}});
    const combo=comboCore.simulate({project,cnCombatContract:comboContract});
    expect(combo.compilation.scenario.actions.map(a=>[a.id,a.skillId,a.startMs,a.endMs])).toEqual([
      ['a1',10101001,0,400],['a2',10101002,400,1000]]);
    expect(combo.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([200,200,100,100,100]);
    expect(project.actions).toHaveLength(1);
    expect(combo.trace.cnCombat.cnBridgeDerivations).toMatchObject([{actionId:'a2',sourceActionId:'a1',targetSkillId:10101002,timeMs:400}]);
    const tripleContract=structuredClone(comboContract),tripleProject=structuredClone(project);
    tripleContract.automaticActionPrograms.formRouting='skill-index-state';
    tripleProject.time.durationMs=2000;
    const secondTemplate=tripleContract.automaticActionPrograms.templates.find(t=>t.skillId===10101002);
    const secondBridge=secondTemplate.program.instructions.find(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge.rawValue===0);
    secondTemplate.selectedOrdinals.push(secondBridge.ordinal);
    tripleContract.automaticActionBridges.inputs.push({actionId:'a2',ordinal:secondBridge.ordinal,timeMs:1100});
    tripleContract.automaticActionBridges.successors[0].durationMs=1000;
    // Deliberately reverse dependency order; IDs do not determine execution order.
    tripleContract.automaticActionBridges.successors.unshift({sourceActionId:'a2',actionId:'a3',durationMs:500,skillLevel:1});
    const thirdProgram=a3Emitter.programs[0];
    tripleContract.automaticActionPrograms.templates.push({ownerKey:heroBundle.ownerKey,skillId:10101003,program:thirdProgram,
      selectedOrdinals:[thirdProgram.instructions.find(i=>i.opcode==='spawn-bullets').ordinal],interruptAtEnd:true,recoveryIdsBySource:{}});
    const triple=comboCore.simulate({project:tripleProject,cnCombatContract:tripleContract});
    expect(triple.compilation.scenario.actions.map(a=>[a.id,a.startMs,a.endMs])).toEqual([
      ['a1',0,400],['a2',400,1100],['a3',1100,1600]]);
    expect(triple.trace.cnCombat.cnActionProgramRuns.spawns).toMatchObject([{actionId:'a3',bulletId:101010003,birthTimePending:true}]);
    expect(triple.trace.cnCombat.cnBridgeDerivations.map(d=>d.actionId)).toEqual(['a2','a3']);
    expect(triple.trace.cnCombat.cnActionProgramRuns.formSelections.filter(s=>s.basis==='bridge-request').map(s=>s.actionId)).toEqual(['a2','a3']);
    expect(tripleProject.actions).toHaveLength(1);
    const automaticBullets=structuredClone(tripleContract);
    automaticBullets.targetInjections.objects=[...new Map([...mergedObjects,...a3Elements].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
    automaticBullets.automaticBulletBirths={policy:'preloaded-stationary-reference',stepMs:20,
      catalog:{kind:'cn-hero-bullet-source',build:heroBundle.build,ownerKey:heroBundle.ownerKey,bullets:[{bulletId:101010003,...a3Bullet}]},
      templates:[{bulletId:101010003,logicIntervalSeconds:.05,
        pose:{position:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}},
        motion:{phaseOrder:'before-logic',targetPosition:{x:0,y:0,z:0}},
        contactGeometry:{policy:'stationary-sphere-overlap-reference',initialSeconds:0,
          target:{shape:'sphere',center:{x:0,y:1.5,z:5},radius:.5}},
        recoveryIdsBySource:Object.fromEntries(a3Elements.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7003'])),conditions:{'2:1':false}}]};
    const withBullets=comboCore.simulate({project:tripleProject,cnCombatContract:automaticBullets});
    const damageValues=withBullets.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta);
    expect(damageValues.slice(0,5)).toEqual([200,200,100,100,100]);
    expect(damageValues.length).toBeGreaterThan(5);
    expect(damageValues.slice(5).every(d=>d===80)).toBe(true);
    expect(withBullets.trace.cnCombat.cnActionProgramRuns.spawns[0]).toMatchObject({birthTimePending:false,
      scenarioPolicy:{birthTimingBasis:'scenario-assumption',id:'preloaded-stationary-reference'}});
    automaticBullets.automaticBulletBirths.templates[0].contactGeometry.target.center.x=100;
    const outside=comboCore.simulate({project:tripleProject,cnCombatContract:automaticBullets});
    expect(outside.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([200,200,100,100,100]);
    expect(()=>comboCore.simulate({project:tripleProject,cnCombatContract:{...automaticBullets,bulletBirths:{}}})).toThrow('mix manual births');
    const cyclic=structuredClone(tripleContract);
    cyclic.automaticActionBridges.successors=[{sourceActionId:'loop',actionId:'loop',durationMs:100,skillLevel:1}];
    cyclic.automaticActionBridges.inputs=[];
    expect(()=>comboCore.simulate({project:tripleProject,cnCombatContract:cyclic})).toThrow('missing or cyclic');
    comboContract.nativeSkillBindings.levelSource='actor-owned-skills';
    project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:12}};
    project.actions[0].skillLevel=12;
    const inherited=comboCore.simulate({project,cnCombatContract:comboContract});
    expect(inherited.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([420,420,210,210,210]);
    expect(inherited.compilation.scenario.actions[1].skillLevel).toBe(1);
    project.actors[0].nativeOwnedSkills.complete=false;
    expect(()=>comboCore.simulate({project,cnCombatContract:comboContract})).toThrow('complete native');
    delete project.actors[0].nativeOwnedSkills;
    project.actions[0].skillLevel=1;
    comboContract.nativeSkillBindings.levelSource='scenario-actions';
    const frozenContract=structuredClone(comboContract);
    const frozenProject=structuredClone(project);
    frozenProject.time.durationMs=2000;
    frozenContract.automaticActionBridges.inputs[0].timeMs=600;
    frozenContract.automaticActionBridges.successors[0].durationMs=1000;
    for(const t of frozenContract.automaticActionPrograms.templates) t.freezeFeedback={controlEffects:'none',
      phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',objects:mergedObjects,enemyId:'target',
      entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
    const frozenCombo=comboCore.simulate({project:frozenProject,cnCombatContract:frozenContract});
    expect(frozenCombo.trace.cnCombat.cnBridgeDerivations[0].timeMs).toBe(600);
    expect(frozenCombo.trace.cnCombat.cnActionProgramRuns.freezeRequests.length).toBeGreaterThan(0);
    expect(frozenCombo.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([200,200,100,100,100]);
    comboContract.automaticActionBridges.successors[0].actionId='a1';
    expect(()=>comboCore.simulate({project,cnCombatContract:comboContract})).toThrow('unique explicit');
    template.interruptAtEnd=false;
    expect(()=>core.simulate({project,cnCombatContract:withProperty})).toThrow('observed Start');
    project.actions[0].skillLevel = 12;
    const upgraded = core.simulate({ project, cnCombatContract: generated });
    expect(upgraded.trace.cnCombat.threeValue.runtimeDeltas.filter(d => d.trackKey === 'enemyHpDamage').map(d => d.delta)).toEqual([420]);
    project.actions[0].skillLevel = 1;
    expect(() => core.simulate({ project, cnCombatContract: { ...generated,
      nativeSkillBindings: { ...generated.nativeSkillBindings, ownedByActor: {} },
    } })).toThrow('manual level maps');
    expect(() => core.simulate({ project, cnCombatContract: { ...generated, actionProgramRuns: [] } })).toThrow('mix manual');
    expect(core.catalog().characters[0].name).toBe('涂山小玉');
    expect(core.catalog().skills[0].runtimeReady).toBe(false);
    expect(run.compilation.dataIdentity.verifiedMechanicsPackageId).toBeUndefined();
    installVerifiedCombatMechanicsPackage(legacyPackage);
    try {
      const isolated = core.simulate({ project, cnCombatContract: contract });
      expect(isolated.trace).toEqual(run.trace);
    } finally { clearInstalledVerifiedCombatMechanicsPackage(); }
    expect(core.validate(project).valid).toBe(false);
    // Mutation tests exercise future source prerequisites without claiming
    // the current Xiaoyu row has these requirements (it declares zero).
    const changedData = structuredClone(gameData);
    const changedCore = createCanonicalHeadlessCombatCore({ gameData: changedData });
    const sourceRow = changedData.heroBundles[0].skills[0].levels[0].sourceRow;
    sourceRow.heroLevel = 51;
    expect(changedCore.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    sourceRow.heroLevel = 50;
    expect(changedCore.validate({ project, cnCombatContract: contract }).valid).toBe(true);
    sourceRow.heroRank = 1;
    expect(changedCore.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    sourceRow.heroRank = null;
    expect(changedCore.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    gameData.nativeCultivationCatalog = cultivation;
    project.actors[0].staticScope = 'native-actor-base';
    project.actors[0].cultivation = { rank: 0, grade: 0, breakLevel: 0 };
    delete contract.packets[0].damage.attack;
    contract.packets[0].damage.attackSource = 'native-actor-base';
    expect(core.validate({ project, cnCombatContract: contract }).issues).toEqual([]);
    const native = core.simulate({ project, cnCombatContract: contract });
    const attack = native.compilation.scenario.actors[0].cnStaticProperties.knownSourcePanel.core.ATK.effectiveValue;
    // Current template ATK 306 * hero factor 10954 / 10000 rounds to 335.
    expect(attack).toBe(335);
    expect(native.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(9933);
    delete generated.targetInjections.contextsByActor.xiaoyu.damage.attack;
    generated.targetInjections.contextsByActor.xiaoyu.damage.attackSource = 'native-actor-base';
    const nativeAutomatic = core.simulate({ project, cnCombatContract: generated });
    expect(nativeAutomatic.trace.cnCombat.threeValue.runtimeDeltas.filter(d => d.trackKey === 'enemyHpDamage').map(d => d.delta)).toEqual([67]);
    project.actions[0].skillLevel = 12;
    const nativeUpgraded = core.simulate({ project, cnCombatContract: generated });
    expect(nativeUpgraded.trace.cnCombat.threeValue.runtimeDeltas.filter(d => d.trackKey === 'enemyHpDamage').map(d => d.delta)).toEqual([141]);
    project.actions[0].skillLevel = 1;
    delete contract.packets[0].damage.attackerLevel;
    project.actors[0].level = 1;
    const levelOne = core.simulate({ project, cnCombatContract: contract });
    expect(levelOne.compilation.scenario.actors[0].cnStaticProperties.knownSourcePanel.core.ATK.effectiveValue).toBe(55);
    expect(levelOne.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(9989);
    project.actors[0].level = 50;
    contract.packets[0].damage.attack = 999999;
    expect(() => core.simulate({ project, cnCombatContract: contract })).toThrow('conflicting attack');
    delete contract.packets[0].damage.attack;
    project.actors[0].cultivation.rank = 1;
    expect(core.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    project.actors[0].cultivation.rank = 0;
    project.actions[0].skillLevel = 99;
    expect(core.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    project.actions[0].skillLevel = 1;
    project.actions[0].skillId = 10101013;
    expect(core.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    project.actions[0].skillId = 10101001;
    project.actors[0].loadout = { soulessenceId: 10122 };
    expect(core.validate({ project, cnCombatContract: contract }).valid).toBe(false);
    delete project.actors[0].loadout;
    delete project.enemy.baselineSource;
    expect(core.validate({ project, cnCombatContract: contract }).valid).toBe(false);
  });
  it('round-trips a source-bound CN hit through the real simulator and canonical trace', () => {
    const { core, project, contract } = fixture();
    const input = JSON.parse(JSON.stringify({ project, cnCombatContract: contract }));
    const run = core.simulate(input);
    expect(run.trace.cnCombat.identity).toEqual({ rulesetId: contract.rulesetId, build: contract.build, scheduling: 'native-packets' });
    expect(run.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(9800);
    expect(run.trace.cnCombat.cnUnhandledTargetEffects).toEqual([]);
    expect(run.trace.cnCombat.cnActionProgramRuns.spawns).toEqual([]);
    expect(core.simulate(input).traceHash).toBe(run.traceHash);
  });

  it('includes the contract in input identity and snapshots it on compilation', () => {
    const { core, project, contract } = fixture();
    const compiled = core.compile({ project, cnCombatContract: contract });
    contract.packets[0].damage.attack = 2000;
    expect(compiled.input.cnCombatContract.packets[0].damage.attack).toBe(1000);
    expect(core.compile({ project, cnCombatContract: contract }).hashes.input).not.toBe(compiled.hashes.input);
    expect(core.simulate(compiled).trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(9800);
    expect(core.validate(compiled, { simulationOptions: { cnCombatContract: contract } }).issues[0].code).toBe('cn-contract-conflict');
  });

  it('retains the options entry point but refuses mixed contracts and legacy scheduling', () => {
    const { core, project, contract } = fixture();
    const fromOptions = core.simulate(project, { simulationOptions: { cnCombatContract: contract } });
    const fromInput = core.simulate({ project, cnCombatContract: contract });
    expect(fromOptions.hashes.input).toBe(fromInput.hashes.input);
    expect(fromOptions.traceHash).toBe(fromInput.traceHash);
    expect(core.validate({ project, cnCombatContract: { ...contract, build: 'old' } }).valid).toBe(false);
    expect(core.validate({ project, cnCombatContract: { ...contract, scheduling: undefined } }).valid).toBe(false);
    expect(core.validate({ project, cnCombatContract: contract }, {
      simulationOptions: { cnCombatContract: { ...contract, packets: [] } },
    }).valid).toBe(false);
  });
});
