import legacySource from '../../data/cnIndependentLifecycleSource.json';
import publicBeta from '../../data/cn3217420RuntimeSources.json';
import liveSources from '../../data/cn35102511RuntimeSources.json';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

// Apply the source stop path to the existing preloaded reference clock. The
// entity update and conditional removal path stay pending until modelled.
export function compileCnIndependentStopLifecycle({ rulesetId, build, stopAtMs }) {
  const source=isCnLive35102511Build(build)?liveSources.independentSkillLifecycle:
    build===CN_PUBLIC_BETA_BUILD?publicBeta.independentSkillLifecycle:legacySource;
  if (rulesetId !== source.rulesetId || build !== source.mechanicsBuild) {
    throw new Error('CN independent lifecycle source profile mismatch');
  }
  if (stopAtMs != null && (!Number.isSafeInteger(stopAtMs) || stopAtMs < 0)) {
    throw new Error('CN independent stop requires an ordered integer clock time');
  }
  const stopped = stopAtMs != null;
  return {
    lifecycleSource: {
      id: source.id, mechanicsBuild: source.mechanicsBuild,
      reviewedClientPackageBuild: source.reviewedClientPackageBuild,
      scope: source.scope, evidence: source.evidence,
    },
    playerStopApplied: stopped,
    playerStoppedAtMs: stopAtMs ?? null,
    playerStateAfterStop: stopped ? { ...source.playerStop } : null,
    stopRequest: stopped ? { ...source.stopRequest } : null,
    entityRemovalEligible: stopped,
    entityRemoval: {
      ...source.entityRemoval,
      // Eligibility follows Stop=0; a clock sample alone is not a world update.
      requestObserved: false,
      entityUpdatePending: stopped,
    },
    entityDestructionPending: true,
  };
}
