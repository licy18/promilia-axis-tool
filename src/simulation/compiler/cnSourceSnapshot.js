// Data packages may hot-update independently while verified MMap mechanics
// retain their implementation profile. Keep both identities in every result.
export const CN_PUBLIC_BETA_BUILD='3217420';
export const CN_PUBLIC_BETA_RULESET='cn-pc-1.0.0.30';
export const CN_PUBLIC_BETA_SOURCE_ID='cn-pc-3217420-planning';

export function isCnRuntimeBuild(build) {
  return build==='2160028'||build===CN_PUBLIC_BETA_BUILD;
}

export function isCnRuntimeIdentity(value) {
  return value?.build==='2160028'&&value.rulesetId==='cn-pc-0.3.0.6'||
    value?.build===CN_PUBLIC_BETA_BUILD&&value.rulesetId===CN_PUBLIC_BETA_RULESET;
}

export function resolveCnSourceSnapshot(gameData) {
  const snapshot=gameData?.sourceSnapshot;
  if(snapshot==null) {
    if(gameData?.build===CN_PUBLIC_BETA_BUILD||gameData?.heroBundles?.some(b=>b.sourceSnapshotId!=null))
      throw new Error('CN source-labelled bundle requires its source snapshot');
    return null;
  }
  if(typeof snapshot.id!=='string'||!snapshot.id||snapshot.rulesetId!==gameData.rulesetId||snapshot.mechanicsBuild!==gameData.build||
      typeof snapshot.dataBuild!=='string'||!snapshot.dataBuild||
      snapshot.packageBuilds?.raw_base_package!==snapshot.dataBuild||snapshot.packageBuilds?.raw_streaming_package!==snapshot.dataBuild||
      !Array.isArray(snapshot.characterIds)||!snapshot.characterIds.every(id=>Number.isSafeInteger(id)&&id>0)||new Set(snapshot.characterIds).size!==snapshot.characterIds.length||
      gameData.heroBundles.some(b=>!snapshot.characterIds.includes(b.hero.id)||b.sourceSnapshotId!=null&&b.sourceSnapshotId!==snapshot.id)||
      !Array.isArray(snapshot.evidence)||!snapshot.evidence.length||!snapshot.evidence.every(e=>typeof e==='string'&&e.length>0))
    throw new Error('CN source snapshot requires consistent package, mechanics and character identities');
  return structuredClone(snapshot);
}
