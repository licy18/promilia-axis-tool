import assert from 'node:assert/strict';
import { createCnNodeSources, createCnSearchDraft } from '../../cn-search/cnSearchNodeEntry';
import { createCnSearchEvaluator } from '../../cn-search/cnSearchEvaluator';
import { createCnSearchPlanningOptions, exportCnSearchWorkbenchProject } from '../../cn-search/cnWorkbenchExport';
import { CN_CURRENT_PLANNING_CATALOG as catalog } from '../../data/cnCurrentPlanningCatalog';
import { createCnPlanningActionDraft, createCnPlanningSwitchDraft } from '../../domain/cnPlanningDraft';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { compileCnGradeAttributes } from '../../simulation/mechanics/cnGradeAttributes';
import { createCnHeroGradeElementRuntime } from '../../simulation/mechanics/cnHeroGradeElements';
import publicCultivation from '../../data/cn3217420CultivationCatalog.json';

const actionTypes = [[1, '普攻'], [2, '重击'], [3, '星鸣技 E'], [4, '星决技 R'], [8, '奇波特技 Q']];
const pet = { petId: 500185, petLevel: 33, initialSp: 100, signatureLevel: 1 };

function createTeam(characters, grade, windowMs = 8000) {
  const draft = createCnSearchDraft({ windowMs, ordinaryCritical: 0 });
  const transport = draft.projectTransport;
  Object.assign(transport.cnPlanningReferenceBaseline, { nativePanel: 1, initialEnergy: 100, grade });
  transport.cnPlanningBaselinesByCharacter = Object.fromEntries(characters.slice(1)
    .map(id => [id, { grade: 0, characterLevel: 50 }]));
  transport.cnPlayerSwitchPlan = { initialCharacterId: characters[0] };
  transport.cnPlanningPetByCharacter = { [characters[0]]: pet };
  draft.teamSlots = characters.map(characterId => ({ characterId }));
  draft.actionDrafts = [];
  return draft;
}

function ability(hero, inputType, startMs = 0, prefix = 'grade') {
  const row = hero.actions.find(action => action.inputType === inputType);
  return row ? createCnPlanningActionDraft({ catalog, characterId: hero.characterId, skillId: row.skillId,
    id: `${prefix}:${row.skillId}`, startMs, ...(inputType === 1 ? { normalInputMode: 'tap' } : {}) }) : null;
}

async function checkHero(root, characterId, grades) {
  const hero = catalog.characters.find(row => row.characterId === characterId);
  assert.equal(hero.secondPassive.policy, 'uniformly-unwired');
  const partner = characterId === 199001 ? 101003 : 199001;
  const makeSwitch = (from, to, startMs) => createCnPlanningSwitchDraft({
    catalog, id: `grade:switch:${startMs}`, actorCharacterId: from, targetCharacterId: to, startMs,
  });
  const sources = createCnNodeSources(root);
  const loaded = await sources({ characterIds: [characterId, partner], petIds: [pet.petId], needsLoadout: false });
  const results = [];
  for (const grade of grades) {
    const draft = createTeam([characterId, partner], grade);
    const evaluate = await createCnSearchEvaluator({ draft, startSources: async () => loaded, cacheSize: 0 });
    const actions = actionTypes.map(([type, name]) => [name, [ability(hero, type)].filter(Boolean)]);
    actions.push(['切人', [makeSwitch(characterId, partner, 0), makeSwitch(partner, characterId, 5000)]]);
    for (const [name, axis] of actions) {
      if (!axis.length) {
        results.push({ grade, name, absent: true });
        continue;
      }
      const { legal, issues, totalDamage } = evaluate(axis);
      results.push({ grade, name, legal, issues, totalDamage });
    }
  }
  return results;
}

function createEquippedXiaoyuDraft() {
  const draft = createTeam([101010, 107002, 199001], 6);
  Object.assign(draft.projectTransport.cnPlanningReferenceBaseline, {
    characterLevel: 100, nativeLoadout: 1, soulessenceId: 10014, soulessenceLevel: 1, soulessenceRank: 1, soulessenceGrade: 0,
    nativeEquipment: [1010211, 1020111, 1030111, 1040111, 1050111].map(id => ({ id, level: 0, quality: 0, grade: 0 })),
  });
  return draft;
}

async function checkEquippedXiaoyu(root) {
  const draft = createEquippedXiaoyuDraft();
  const load = createCnNodeSources(root);
  const runtime = createCnPlanningWorkerRuntime({
    loadCharacterSource: async id => (await load({ characterIds: [id], petIds: [] })).characters[0],
    loadPetSource: async id => (await load({ characterIds: [], petIds: [id] })).pets[0],
    loadLoadout: async () => (await load({ characterIds: [], petIds: [], needsLoadout: true })).loadout,
  });
  const hero = catalog.characters.find(row => row.characterId === 101010);
  const damage = {};
  let observedSixString = false;
  for (const [type, name] of actionTypes.filter(([type]) => type !== 8)) {
    const action = ability(hero, type);
    const response = await runtime({ id: type, kind: 'cn-planning', bossScope: true,
      options: createCnSearchPlanningOptions(draft, [action]) });
    assert.equal(response.ok, true, `${name}：${response.error}`);
    assert(response.report.deltas.some(row => row.trackKey === 'enemyHpDamage' && row.delta > 0 && row.actorId === 'actor-101010'), name);
    observedSixString ||= response.report.effects.heroGradeElements.some(row => row.operation === 'before-damage' && row.admitted);
    damage[name] = response.report.damageCurve.total;
  }
  assert(observedSixString, '公测六弦监听须实际触发');
  const { characters: [source] } = await load({ characterIds: [101010], petIds: [] });
  const actor = { id: 'actor-101010', characterId: 101010, cultivation: { grade: 6 } };
  actor.cnGradeAttributes = compileCnGradeAttributes({ actor, catalog: {
    ...publicCultivation, gradeSourcesByHero: { 101010: source.gradeSource },
  } });
  const leaf = source.objects.find(row => row.source.type === 'ConfigTDamageElementParams' &&
    row.data.fields.damageType?.rawValue === 10 && row.data.fields.types?.includes(43) && row.data.fields.ignoreDamageEvent === false);
  assert(leaf, '须有公测标签 43 的实际伤害源');
  const commands = [];
  const gradeRuntime = createCnHeroGradeElementRuntime({
    scenario: { sourceSnapshot: { id: catalog.sourceSnapshotId }, actors: [actor] },
    binding: { policy: 'preloaded-source-declared-reference', sourceSnapshotId: catalog.sourceSnapshotId,
      actors: [{ actorId: actor.id, initializedAtMs: 0, controlled: false, elementIds: [101010222, 101010226] }] },
    objects: [leaf], onCommand: command => commands.push(command),
  });
  const hit = { hitKey: 'background-43', actionId: 'xiaoyu', actorId: actor.id, timeMs: 1000, sourceSequencePath: [50],
    sourceIdentity: { asset: leaf.source.assetPath, localId: leaf.source.localId },
    damage: { mode: 'overlimit', propertyTags: leaf.data.fields.types } };
  assert.equal(gradeRuntime.beforeHp({ ...hit, damage: { mode: 'overlimit', propertyTags: [22] } }), false);
  assert.equal(gradeRuntime.beforeHp(hit), true);
  assert.equal(commands[0].modifiers[0].valueRaw, 1500);
  return damage;
}

const [root, mode, stageList] = process.argv.slice(2);
if (mode === 'roster') console.log(JSON.stringify(catalog.characters.map(row => row.characterId)));
else if (mode === 'xiaoyu') console.log(JSON.stringify(await checkEquippedXiaoyu(root)));
else if (mode === 'xiaoyu-project') console.log(exportCnSearchWorkbenchProject(createEquippedXiaoyuDraft(), { legal: true, actions: [] }));
else console.log(JSON.stringify(await checkHero(root, Number(mode), (stageList ?? '0,1,2,3,4,5,6').split(',').map(Number))));
