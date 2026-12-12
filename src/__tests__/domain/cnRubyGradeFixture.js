import { createCnNodeSources, createCnSearchDraft } from '../../cn-search/cnSearchNodeEntry';
import { createCnSearchPlanningOptions } from '../../cn-search/cnWorkbenchExport';
import { CN_CURRENT_PLANNING_CATALOG as catalog } from '../../data/cnCurrentPlanningCatalog';
import { createCnPlanningActionDraft, createCnPlanningSwitchDraft } from '../../domain/cnPlanningDraft';
import { getCnPetCommandAction } from '../../domain/cnPetPlanning';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { createCnAccumulatedConsumeProfile } from '../../simulation/mechanics/cnAccumulatedConsume';

const ruby = 103002;
const han = 101003;
const [root, gradeText, variant = 'heavy'] = process.argv.slice(2);
const source = createCnNodeSources(root);
if (variant === 'threshold') {
  const { characters: [character] } = await source({ characterIds: [ruby], petIds: [] });
  const objects = character.gradeSource.objects;
  const element = objects.find(row => row.data.fields.elementConfigId === 103002422);
  const profile = createCnAccumulatedConsumeProfile({ element, objects, sourceSnapshotId: catalog.sourceSnapshotId });
  const burst = (oldCount, newCount, controlledActorId = 'ruby', elementType = 1) =>
    profile.onBurst({ ownerActorId: 'ruby', controlledActorId, elementType, oldCount, newCount });
  console.log(JSON.stringify([burst(2,2),burst(3,1,'han'),burst(3,0),burst(1,0,'ruby',7)]));
  process.exit(0);
}
const runtime = createCnPlanningWorkerRuntime({
  loadCharacterSource: async id => (await source({ characterIds: [id], petIds: [] })).characters[0],
  loadPetSource: async id => (await source({ characterIds: [], petIds: [id] })).pets[0],
});
const draft = createCnSearchDraft({ windowMs: 24000, ordinaryCritical: 2 });
const baseline = draft.projectTransport.cnPlanningReferenceBaseline;
Object.assign(baseline, { grade: Number(gradeText), initialEnergy: 100 });
draft.projectTransport.cnPlanningBaselinesByCharacter = { [han]: { grade: 0, initialEnergy: 100 } };
draft.projectTransport.cnPlayerSwitchPlan = { initialCharacterId: variant === 'empty' ? ruby : han };
const petConsumption = variant === 'pet' || variant === 'pet-loaded';
draft.projectTransport.cnPlanningPetByCharacter = petConsumption
  ? { [ruby]: { petId: 500058, petLevel: 33, initialSp: 100, signatureLevel: 5 } }
  : {};
draft.teamSlots = [ruby, han].map(characterId => ({ characterId }));
const skill = (id, characterId, skillId, startMs, extra = {}) =>
  createCnPlanningActionDraft({ catalog, id, characterId, skillId, startMs, ...extra });
const axis = [
  ...(variant === 'empty' ? [] : [
    skill('han-e', han, 10100312, 0),
    createCnPlanningSwitchDraft({ catalog, id: 'ruby-in', actorCharacterId: han, targetCharacterId: ruby, startMs: 4000 }),
  ]),
  ...(petConsumption ? [
    ...(variant === 'pet-loaded' ? [skill('ruby-reload', ruby, 10300210, 6000)] : []),
    skill('ruby-q', ruby, getCnPetCommandAction(ruby, catalog.sourceSnapshotId).skillId, 7500),
    skill('ruby-normal', ruby, 10300201, 10000, { normalInputMode: 'tap' }),
  ] : [skill('ruby-e', ruby, 10300212, 6000)]),
];
if (variant === 'heavy') axis.push(skill('ruby-heavy', ruby, 10300210, 7600));
if (variant === 'expired') axis.push(skill('ruby-heavy', ruby, 10300210, 8000));
if (variant === 'normal') axis.push(skill('ruby-normal', ruby, 10300201, 8200, { normalInputMode: 'tap' }));
if (variant === 'repeat') axis.push(skill('ruby-r', ruby, 10300213, 8200));
const response = await runtime({ id: 1, kind: 'cn-planning', bossScope: true,
  options: createCnSearchPlanningOptions(draft, axis) });
if (!response.ok) {
  console.log(JSON.stringify(response));
} else {
  const { report } = response;
  const { effects } = report;
  const selectors = [103002218, 103002219, 103002243, 103002270].map(id => `ast_${id}.asset|0`);
  console.log(JSON.stringify({
    ok: true,
    damage: report.damageCurve.total,
    actions: report.actions,
    normalForm: report.mainSkillLifecycles.find(row => row.actionId === 'ruby-normal')?.formIndex,
    hits: report.deltas.filter(row => row.actorId === 'actor-103002' && row.trackKey === 'enemyHpDamage')
      .map(({ actionId, skillId, elementId, timeMs, delta }) => ({ actionId, skillId, elementId, timeMs, delta })),
    criticalHits: report.ordinaryCriticalHits.filter(row => row.actorId === 'actor-103002'),
    casts: report.triggeredSkillCasts.filter(row => row.elementId === 103002459),
    packs: effects.consumePacks.filter(row => row.consumedCount > 0),
    indices: effects.skillIndices.filter(row => selectors.some(key => row.sourceKey?.endsWith(key))),
    layers: effects.layers.filter(row => [103002422, 103002419, 103002459].includes(row.elementId)),
    buffs: effects.sourceBuffs.filter(row => /ast_103002(442|283|432)\.asset/.test(row.effectId)),
  }));
}
