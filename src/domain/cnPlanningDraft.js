import { CN_CURRENT_PLANNING_CATALOG, CN_NEW_PLANNING_CATALOG, CN_PLANNING_CATALOGS } from '../data/cnCurrentPlanningCatalog';
import { createWorkbenchActionDraft } from './workbenchProjectFactory';
import { frameToMs } from './timebase';
import {CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';

export const CN_PLANNING_MODE = 'cn-current-source-planning';
export const LEGACY_PREVIEW_MODE = 'legacy-preview';
export const isCnBossPlanningSnapshot=id=>id===CN_PUBLIC_BETA_SOURCE_ID||id===CN_LIVE_35102511_SOURCE_ID;

export function normalizeCnPlanning(value) {
  if (value?.mode !== CN_PLANNING_MODE) return { mode: LEGACY_PREVIEW_MODE };
  const requested = value?.source;
  if(requested!=null&&(typeof requested!=='object'||Array.isArray(requested))){
    return {mode:CN_PLANNING_MODE,source:null};
  }
  // Before the formal snapshot was selectable, public planning drafts could
  // omit the source ID. The old build hint pins those drafts to their authoring tables.
  const betaCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID);
  const betaHint=requested&&!requested.sourceSnapshotId&&[
    requested.dataBuild,requested.mechanicsBuild,requested.packageBuilds?.raw_base_package,
  ].includes(betaCatalog?.dataBuild);
  const source=betaHint?{...betaCatalog,...requested,sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID}:requested;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return { mode: CN_PLANNING_MODE, source: null };
  }
  return {
    mode: CN_PLANNING_MODE,
    source: {
      sourceSnapshotId: String(source.sourceSnapshotId ?? ''),
      rulesetId: String(source.rulesetId ?? ''),
      dataBuild: String(source.dataBuild ?? ''),
      mechanicsBuild: String(source.mechanicsBuild ?? ''),
      packageBuilds: Object.fromEntries(
        ['raw_base_package', 'raw_streaming_package', 'raw_nostreaming_package', 'default_package',
          ...(source.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?['static_package']:[])]
          .map(key => [key, String(source.packageBuilds?.[key] ?? '')])
      ),
      fixturePath: String(source.fixturePath ?? ''),
    },
  };
}

export function createCurrentCnPlanning() {
  const catalog = CN_CURRENT_PLANNING_CATALOG;
  return normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: catalog });
}

export function normalizeCnPlanningTeamSlots(slots = [], planning) {
  const source = resolveCnPlanningSource(planning);
  const used = new Set();
  return Array.from({ length: 3 }, (_, position) => {
    const slot = slots?.[position];
    const requested = Number(slot?.characterId);
    const characterId = source.heroes?.some(hero => hero.characterId === requested) && !used.has(requested) ? requested : null;
    if (characterId) used.add(characterId);
    return { slotId: slot?.slotId ?? `slot-${position + 1}`, position, characterId };
  });
}

export function normalizeCnPlanningSelection(selection = {}, slots, planning) {
  const source = resolveCnPlanningSource(planning);
  const ids = slots.map(slot => slot.characterId);
  const hero = source.heroes?.find(item => item.characterId === Number(selection?.characterId) && ids.includes(item.characterId))
    ?? source.heroes?.find(item => ids.includes(item.characterId)) ?? source.heroes?.[0];
  const action = hero?.actions.find(item => item.skillId === Number(selection?.skillId)) ?? hero?.actions[0];
  return { ...selection, characterId: hero?.characterId ?? null, skillId: action?.skillId ?? null };
}

export function normalizeCnPlanningActionDrafts(actions = []) {
  return Array.isArray(actions) ? actions.map(action => createWorkbenchActionDraft(action)) : [];
}

export function resolveCnPlanningSource(planning, requestedCatalog = null) {
  if (planning?.mode !== CN_PLANNING_MODE) return { status: 'legacy', action: null, issues: [] };
  const source = planning?.source;
  const catalog = requestedCatalog ?? CN_PLANNING_CATALOGS.find(item =>
    item.sourceSnapshotId === source?.sourceSnapshotId
  ) ?? CN_CURRENT_PLANNING_CATALOG;
  const issues = [];
  if (!catalog?.characters?.length) issues.push('角色来源缺失');
  const hero = catalog?.characters?.find(hero=>hero.characterId===catalog.defaultCharacterId)??catalog?.characters?.[0];
  const action = hero?.actions?.[0];
  if (!action) issues.push('动作来源缺失');
  if (!source) issues.push('规划来源身份缺失');
  for (const key of ['sourceSnapshotId', 'rulesetId', 'dataBuild', 'mechanicsBuild']) {
    if (source?.[key] !== catalog?.[key]) issues.push(`${key} 来源不匹配`);
  }
  for (const key of ['raw_base_package', 'raw_streaming_package', 'raw_nostreaming_package', 'default_package',
    ...(catalog?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?['static_package']:[])]) {
    if (source?.packageBuilds?.[key] !== catalog?.packageBuilds?.[key]) issues.push(`${key} 来源不匹配`);
  }
  return { status: issues.length ? 'source-unavailable' : 'ready', hero, action,
    catalog, heroes: catalog.characters ?? [],
    historical: catalog !== CN_NEW_PLANNING_CATALOG, issues };
}

export function createCnPlanningActionDraft({ id, startMs = 0, catalog = CN_CURRENT_PLANNING_CATALOG,
  characterId = catalog.defaultCharacterId??catalog.characters[0]?.characterId, skillId = null,
  chargeDurationMs = null, normalInputMode = null } = {}) {
  const hero = catalog.characters.find(item => Number(item.characterId) === Number(characterId));
  const action = skillId == null ? hero?.actions[0] : hero?.actions.find(item => Number(item.skillId) === Number(skillId));
  if (!hero || !action) throw new Error('角色或动作不属于规划来源');
  return createWorkbenchActionDraft({
    id,
    type: 'skill',
    actorCharacterId: hero.characterId,
    skillId: action.skillId,
    actionKind: action.actionKind,
    inputType: action.inputType,
    standardName: action.standardName,
    chargeDurationMs,
    normalInputMode,
    startMs,
    durationMs: frameToMs(action.planningDurationFrames),
    durationFrames: null,
    timingSource: CN_PLANNING_MODE,
    timingStatus: 'unresolved',
    timingReasons: ['planning-duration-not-authoritative'],
    timingSourceIdentity: `${catalog.sourceSnapshotId}:hero:${hero.characterId}:skill:${action.skillId}:control:${action.controlId}`,
    needsTimingData: true,
    sourceEvidenceStatus: 'current-source-semantic-only',
    scenarioRuntimeStatus: 'not-verified',
    note: `${hero.name} · ${action.name} · ${catalog.sourceSnapshotId}；编辑占位 ${action.planningDurationFrames}f，真实时序待确认；合法性未验证；数值未计算。`,
    effectCommands: [],
  });
}

export function createCnPlanningSwitchDraft({id,startMs=0,actorCharacterId,targetCharacterId,catalog=CN_CURRENT_PLANNING_CATALOG}){
  const target=catalog.characters.find(hero=>hero.characterId===Number(targetCharacterId));
  if(!target)throw new Error('切人目标不属于当前来源');
  return createWorkbenchActionDraft({id,type:'switch',actorCharacterId:Number(actorCharacterId),targetCharacterId:target.characterId,
    startMs,durationMs:0,durationFrames:0,timingSource:CN_PLANNING_MODE,timingStatus:'unresolved',
    timingSourceIdentity:`${catalog.sourceSnapshotId}:switch:${target.characterId}`,needsTimingData:true,
    note:`切至${target.name}；入场、退场星携由同一核心按冷却与离场状态自动派生`});
}

export function validateCnPlanningActions(planning, actions = [], teamSlots = []) {
  const source = resolveCnPlanningSource(planning);
  if (source.status !== 'ready') return source.issues;
  const issues = [];
  const owners = new Set(teamSlots.map(slot => Number(slot.characterId)));
  for (const draft of actions) {
    if(draft.type==='switch'){
      if(!owners.has(Number(draft.targetCharacterId))||draft.timingSource!==CN_PLANNING_MODE)
        issues.push(`切人 ${draft.id} 的目标或来源不匹配`);
      continue;
    }
    const hero = source.heroes.find(item => item.characterId === Number(draft.actorCharacterId));
    const action = hero?.actions.find(item => item.skillId === Number(draft.skillId));
    const identity = `${source.catalog.sourceSnapshotId}:hero:${hero?.characterId}:skill:${action?.skillId}:control:${action?.controlId}`;
    // The earlier exporter used the level row's legacy subSkillId for the
    // control label. Accept only that proven label for the same source/hero/
    // semantic input; execution still rebuilds timing from the current control.
    const legacyControl=action?.controlLookup?.policy==='native-skill-id-definition'?action.controlLookup.legacySubSkillId:null;
    const legacyIdentity=Number.isSafeInteger(legacyControl)?
      `${source.catalog.sourceSnapshotId}:hero:${hero?.characterId}:skill:${action?.skillId}:control:${legacyControl}`:null;
    if (!hero || !action || !owners.has(hero.characterId) || draft.timingSource !== CN_PLANNING_MODE ||
        draft.timingSourceIdentity !== identity&&(legacyIdentity===null||draft.timingSourceIdentity!==legacyIdentity)) issues.push(`动作 ${draft.id} 的角色、技能或来源不匹配`);
  }
  return issues;
}
