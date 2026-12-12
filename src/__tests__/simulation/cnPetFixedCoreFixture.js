import { createCnNodeSources, createCnSearchDraft } from '../../cn-search/cnSearchNodeEntry';
import { createCnSearchPlanningOptions } from '../../cn-search/cnWorkbenchExport';
import { CN_CURRENT_PLANNING_CATALOG as catalog } from '../../data/cnCurrentPlanningCatalog';
import { createCnPlanningActionDraft } from '../../domain/cnPlanningDraft';
import { getCnPetCommandAction } from '../../domain/cnPetPlanning';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import fixedPassives from './fixtures/cn3217420FixedPetPassiveSources.json';

// The frozen production bundles omit these candidate slots. These deltas are
// the exact linked rows and reachable objects from the 3217420 candidate pass.
function addFixedPassives(source, preparePet) {
  const delta = fixedPassives[source.pet.id];
  if (!delta) return preparePet?.(source) ?? source;
  const merge = (base = [], extra, key) => [...new Map(
    [...base, ...extra].map(row => [key(row), row]),
  ).values()];
  const pet = {
    ...source,
    linkedSkills: merge(source.linkedSkills, delta.linkedSkills, row => `${row.slot}|${row.skillId}`),
    controls: merge(source.controls, delta.controls, row => row.controlId),
    objects: merge(source.objects, delta.objects, row => `${row.source.assetPath}|${row.source.localId}`),
    sourceTables: {
      ...source.sourceTables,
      skillsub_logic: merge(source.sourceTables.skillsub_logic, delta.skillsub_logic, row => row.skillId),
      skillsub_ele_value: merge(source.sourceTables.skillsub_ele_value, delta.skillsub_ele_value, row => row.id),
    },
  };
  return preparePet?.(pet) ?? pet;
}

export async function runCnPetFixedCoreFixture({
  root, petId, characterId = 199008, windowMs = 24000, enemyHp,
  ordinaryCritical = 2, criticalSeed, castQ = true, petLevel = 34, preparePet,
}) {
  const load = createCnNodeSources(root);
  const source = await load({ characterIds: [characterId], petIds: [petId] });
  const pet = addFixedPassives(source.pets[0], preparePet);
  const worker = createCnPlanningWorkerRuntime({
    loadCharacterSource: async () => source.characters[0],
    loadPetSource: async () => pet,
  });
  const draft = createCnSearchDraft({ windowMs, ordinaryCritical, enemyHp });
  if (criticalSeed != null) draft.projectTransport.cnPlanningReferenceBaseline.ordinaryCriticalSeed = criticalSeed;
  draft.teamSlots = [{ characterId }];
  draft.projectTransport.cnPlayerSwitchPlan = { initialCharacterId: characterId };
  draft.projectTransport.cnPlanningPetByCharacter = {
    [characterId]: { petId, petLevel, initialSp: 100, signatureLevel: 1 },
  };
  const action = (id, skillId, startMs) => createCnPlanningActionDraft({ catalog, id, characterId, skillId, startMs });
  const axis = [action('E', characterId * 100 + 12, 6900)];
  if (castQ) axis.push(action('Q', getCnPetCommandAction(characterId, catalog.sourceSnapshotId).skillId, 7900));
  const response = await worker({ kind: 'cn-planning', bossScope: true, options: createCnSearchPlanningOptions(draft, axis) });
  if (!response.ok) return response;
  const { report } = response;
  return {
    ok: true, damage: report.damageCurve.total, pending: report.unhandled.actionEffects,
    layers: report.effects.layers,
    modifiers: report.effects.petModifiers, targets: report.effects.targetElements,
    hits: report.deltas.filter(row => row.trackKey === 'enemyHpDamage' && row.sourceIdentity?.nativePetCastId),
    healing: report.effects.actorHealing,
    critical:report.ordinaryCriticalHits,nonCriticalReference:report.nonCriticalReference,
    pet:report.nativePets.instances[0],starts:report.nativePets.receipts,
    deltas:report.deltas,
  };
}
