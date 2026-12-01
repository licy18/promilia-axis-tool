// Source selection for the CN adapter. Raw attributes never enter the legacy
// attribute reducer: their units and activation rules need current semantics.
export function resolveNativeCultivation({ actor, catalog } = {}) {
  const result = { schemaVersion: 1, contractName: 'AzPrVerifiedStaticActorProperties', characterId: actor?.characterId,
    ready: false, applied: false, complete: false, sources: [], unresolved: [],
    effectSkillReferences: [], equipmentSets: [], setSkillActivations: [], unapplied: [], attributes: [], core: {}, stats: {} };
  const issue = (code, detail = {}) => result.unresolved.push({ kind:'native-cultivation', code, reason:code, ...detail });
  if (catalog?.kind !== 'native-cultivation-catalog' || catalog.rulesetId !== 'cn-pc-0.3.0.6') {
    issue('native-cultivation-catalog-required');
    return result;
  }
  result.rulesetId = catalog.rulesetId;
  result.build = catalog.build;
  const tables = catalog.tables;
  const rows = name => tables?.[name] ?? [];
  const one = (name, predicate, context) => {
    const matches = rows(name).filter(predicate);
    if (matches.length !== 1) { issue('source-row-missing-or-ambiguous', { table: name, ...context }); return null; }
    return matches[0];
  };
  const source = (table, row, usage) => {
    if (row) result.sources.push({ table, rowId: row.id ?? row.Id ?? row.lv, usage, raw: row });
    return row;
  };
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const hero = one('hero', r => r.id === actor?.characterId, { characterId: actor?.characterId });
  if (!hero) return result;
  source('hero',hero,'identity');
  const c = actor?.cultivation ?? {};
  if (!integer(actor?.level) || actor.level < 1 || !integer(c.rank) || !integer(c.grade) || !integer(c.breakLevel)) {
    issue('explicit-native-cultivation-dimensions-required');
    return result;
  }
  source('hero_level', one('hero_level', r => r.lv === actor.level, { level: actor.level }), 'level');
  const rank = source('hero_rank',one('hero_rank',r => r.heroId === hero.id && r.rank === c.rank,{ rank:c.rank }),'rank-limit');
  if (rank) {
    result.levelLimit = rank.rankLevelLimit;
    if (actor.level > rank.rankLevelLimit) issue('level-exceeds-rank-limit',{ level:actor.level,limit:rank.rankLevelLimit });
  }
  // Preserve prior rank rows for the native accumulator; do not add the current
  // row's next-breakthrough attributes or silently apply old CB2 rune rules.
  for (const row of rows('hero_rank').filter(r => r.heroId === hero.id && r.rank < c.rank))
    source('hero_rank',row,'completed-rank-source');
  source('hero_grade',one('hero_grade',r => r.heroId === hero.id && r.grade === c.grade,{ grade:c.grade }),'grade');
  for (const row of rows('hero_grade').filter(r => r.heroId === hero.id && r.grade <= c.grade)) {
    source('hero_grade',row,'grade-history-source');
    for (const id of String(row.mainSkill || '').split('|').filter(Boolean))
      source('hero_grade_effect',one('hero_grade_effect',r => r.id === Number(id),{ gradeEffectId:id }),'grade-effect-source');
  }
  const breaks = source('hero_break',one('hero_break',r => r.id === hero.id,{ characterId:hero.id }),'break-source');
  if (breaks && c.breakLevel > breaks.breakLimit) issue('break-level-exceeds-limit');

  const loadout = actor.loadout ?? {};
  if (loadout.soulessenceId != null) {
    const soul = source('soulessence',one('soulessence',r => r.id === loadout.soulessenceId,{ soulId:loadout.soulessenceId }),'soulessence');
    if (!integer(loadout.soulessenceLevel) || loadout.soulessenceLevel < 1 ||
        !integer(loadout.soulessenceRank) || !integer(loadout.soulessenceGrade)) issue('explicit-soulessence-dimensions-required');
    else if (soul) {
      source('soulessence_level',one('soulessence_level',r => r.rarity === soul.rarity && r.lv === loadout.soulessenceLevel,{}),'soulessence-level');
      const sr = source('soulessence_rank',one('soulessence_rank',r => r.relatedId === soul.id && r.rank === loadout.soulessenceRank,{}),'soulessence-rank');
      if (sr && loadout.soulessenceLevel > sr.rankLevelLimit) issue('soulessence-level-exceeds-rank-limit');
      for (const row of rows('soulessence_grade').filter(r => r.soulessenceId === soul.id && r.grade === loadout.soulessenceGrade)) {
        source('soulessence_grade',row,'soulessence-effect-source');
        result.effectSkillReferences.push({ origin:'soulessence', skillId:row.skillId,level:row.skillLv });
      }
      if (!result.sources.some(s => s.table === 'soulessence_grade')) issue('soulessence-grade-missing');
      issue('soulessence-profession-and-effect-semantics-pending');
    }
  }
  const slots = new Set(), setCounts = new Map();
  for (const selection of (loadout.nativeEquipment ? [] : Array.isArray(loadout.equipment) ? loadout.equipment : [])) {
    const item = one('accessory',r => r.id === selection.id,{ equipmentId:selection.id });
    if (!item) continue;
    if (slots.has(item.type)) { issue('duplicate-equipment-slot',{ slot:item.type }); continue; }
    slots.add(item.type);
    if (!integer(selection.level)) { issue('explicit-equipment-level-required'); continue; }
    const level = one('accessory_level',r => r.accessoryId === item.id && r.level === selection.level,{ equipmentId:item.id,level:selection.level });
    if (!level) continue;
    source('accessory',item,'equipment');source('accessory_level',level,'equipment-level');
    for (const field of ['mainAttr','elementAttr']) {
      if (!item[field]) continue;
      // The native accessor returns the complete group/level list. mainAttrId
      // identifies components, not a choice that discards the other attributes.
      const group = rows('accessory_main').filter(r => r.groupId === item[field] && r.level === selection.level);
      if (!group.length || new Set(group.map(r => r.mainAttrId)).size !== group.length) {
        issue('source-row-missing-or-ambiguous',{ table:'accessory_main',equipmentId:item.id,group:item[field],level:selection.level });
        continue;
      }
      for (const row of group) source('accessory_main',row,'equipment-'+field);
    }
    if (item.subAttr || item.subParameter) issue('equipment-subattributes-require-instance-values',{ equipmentId:item.id });
    if (item.setId) setCounts.set(item.setId,(setCounts.get(item.setId) ?? 0)+1);
  }
  for (const [id,count] of setCounts) {
    const set = source('accessory_set',one('accessory_set',r => r.id === id,{ setId:id }),'equipment-set');
    if (!set) continue;
    for (const token of String(set.skill || '').split('|').filter(Boolean)) {
      const parts = token.split('#').map(Number);
      if (parts.length !== 2 || !parts.every(n => Number.isSafeInteger(n) && n > 0)) { issue('invalid-equipment-set-entry',{ setId:id });continue; }
      const [pieces,skillId] = parts;
      result.equipmentSets.push({ setId:id,count,pieces,skillId,thresholdMet:count >= pieces,applied:false });
      if (count >= pieces) result.effectSkillReferences.push({ origin:'equipment-set',setId:id,skillId,level:null });
    }
  }
  result.selectionValid = result.unresolved.every(i => ['soulessence-profession-and-effect-semantics-pending','equipment-subattributes-require-instance-values'].includes(i.code));
  issue('native-attribute-aggregation-and-effect-execution-pending');
  result.status = 'native-cultivation-partial';
  return result;
}
