// Data packages may hot-update independently while verified MMap mechanics
// retain their implementation profile. Keep both identities in every result.
export const CN_PUBLIC_BETA_BUILD='3217420';
export const CN_PUBLIC_BETA_RULESET='cn-pc-1.0.0.30';
export const CN_PUBLIC_BETA_SOURCE_ID='cn-pc-3217420-planning';
export const CN_LIVE_35102511_BUILD='35102511';
export const CN_LIVE_35102511_SOURCE_ID='cn-pc-35102511-planning';

export function isCnLive35102511Build(build) {
  return build===CN_LIVE_35102511_BUILD;
}

export function isCnLive35102511Snapshot(snapshotOrGameData) {
  const snapshot=snapshotOrGameData?.sourceSnapshot??snapshotOrGameData;
  return snapshot?.id===CN_LIVE_35102511_SOURCE_ID||
    isCnLive35102511Build(snapshot?.mechanicsBuild)||isCnLive35102511Build(snapshotOrGameData?.build);
}

export function isCnRuntimeBuild(build) {
  return build==='2160028'||build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(build);
}

export function isCnRuntimeIdentity(value) {
  return value?.build==='2160028'&&value.rulesetId==='cn-pc-0.3.0.6'||
    (value?.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(value?.build))&&value.rulesetId===CN_PUBLIC_BETA_RULESET;
}

export function resolveCnSourceSnapshot(gameData) {
  const snapshot=gameData?.sourceSnapshot;
  if(snapshot==null) {
    if(gameData?.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(gameData?.build)||gameData?.heroBundles?.some(b=>b.sourceSnapshotId!=null))
      throw new Error('CN source-labelled bundle requires its source snapshot');
    return null;
  }
  if(typeof snapshot.id!=='string'||!snapshot.id||snapshot.rulesetId!==gameData.rulesetId||snapshot.mechanicsBuild!==gameData.build||
      typeof snapshot.dataBuild!=='string'||!snapshot.dataBuild||
      snapshot.packageBuilds?.raw_base_package!==snapshot.dataBuild||snapshot.packageBuilds?.raw_streaming_package!==snapshot.dataBuild||
      !Array.isArray(snapshot.characterIds)||!snapshot.characterIds.every(id=>Number.isSafeInteger(id)&&id>0)||new Set(snapshot.characterIds).size!==snapshot.characterIds.length||
      gameData.heroBundles.some(b=>!snapshot.characterIds.includes(b.hero.id)||b.sourceSnapshotId!=null&&b.sourceSnapshotId!==snapshot.id||
        isCnLive35102511Build(b.build)&&b.build!==gameData.build)||
      !Array.isArray(snapshot.evidence)||!snapshot.evidence.length||!snapshot.evidence.every(e=>typeof e==='string'&&e.length>0))
    throw new Error('CN source snapshot requires consistent package, mechanics and character identities');
  if(isCnLive35102511Snapshot(gameData)||isCnLive35102511Snapshot(snapshot)) {
    const ids=new Set(gameData.heroBundles.map(bundle=>bundle.hero.id));
    if(snapshot.id!==CN_LIVE_35102511_SOURCE_ID||snapshot.mechanicsBuild!==CN_LIVE_35102511_BUILD||
        snapshot.dataBuild!==CN_LIVE_35102511_BUILD||snapshot.rulesetId!==CN_PUBLIC_BETA_RULESET||
        snapshot.packageBuilds.raw_nostreaming_package!==CN_LIVE_35102511_BUILD||
        snapshot.packageBuilds.default_package!=='35089360'||snapshot.packageBuilds.static_package!=='2868078'||
        snapshot.contentReuse!=null||ids.size!==gameData.heroBundles.length||ids.size!==snapshot.characterIds.length||
        gameData.heroBundles.some(bundle=>bundle.sourceSnapshotId!==snapshot.id||
          bundle.build!==CN_LIVE_35102511_BUILD||bundle.rulesetId!==CN_PUBLIC_BETA_RULESET))
      throw new Error('CN live source snapshot requires isolated 35102511 inputs');
  }
  return structuredClone(snapshot);
}
