import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';

const empty = Object.freeze([]);
export const CN_HERO_SPECIAL_RESOURCES = Object.freeze({
  101010: Object.freeze([Object.freeze({
    elementId: 101010115, name: '缘结值', min: 0, capacity: 100, editableInitial: true,
  })]),
  103002: Object.freeze([Object.freeze({
    elementId: 103002047, name: '弹药', min: 0, capacity: 12, editableInitial: false,
  })]),
  107001: Object.freeze([Object.freeze({
    elementId: 107001006, name: '风语', min: 0, capacity: 10, editableInitial: false,
  })]),
  111001: Object.freeze([Object.freeze({
    elementId: 111001553, name: '追击', min: 0, capacity: 6, editableInitial: false, minimumGrade: 1,
  })]),
});

const editableResources = Object.freeze(Object.fromEntries(Object.entries(CN_HERO_SPECIAL_RESOURCES)
  .map(([id, rows]) => [id, Object.freeze(rows.filter(row => row.editableInitial))])));
const liveHellfire=Object.freeze([Object.freeze({
  elementId:104001132,name:'业火',min:0,capacity:6,editableInitial:false,
})]);

// Existing callers use this getter to create initial-value controls and inputs.
export function getCnHeroSpecialResources(characterId, sourceSnapshotId = CN_PUBLIC_BETA_SOURCE_ID, { includeReadOnly = false } = {}) {
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&Number(characterId)===104001)return includeReadOnly?liveHellfire:empty;
  const registry = includeReadOnly ? CN_HERO_SPECIAL_RESOURCES : editableResources;
  return [CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(sourceSnapshotId) && Object.hasOwn(registry, characterId)
    ? registry[characterId] : empty;
}

export function normalizeCnInitialSpecialResources(characterId, value, sourceSnapshotId) {
  if (value === undefined) return {};
  if (!value || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw new Error('初始专属资源必须按元素编号提供');
  const definitions = getCnHeroSpecialResources(characterId, sourceSnapshotId);
  const nonzero = {};
  for (const [elementId, amount] of Object.entries(value)) {
    const definition = definitions.find(row => String(row.elementId) === elementId);
    if (!definition) throw new Error(`角色 ${characterId} 的初始专属资源未登记：${elementId}`);
    if (!Number.isSafeInteger(amount) || amount < definition.min || amount > definition.capacity)
      throw new Error(`初始${definition.name}需为 ${definition.min} 至 ${definition.capacity} 的整数`);
    if (amount !== 0) nonzero[elementId] = amount;
  }
  return nonzero;
}

export function normalizeCnPlanningResourceBaselines(options) {
  const normalize = (characterId, row) => {
    if (!row || !Object.hasOwn(row, 'initialSpecialResources')) return row;
    const { initialSpecialResources, ...baseline } = row;
    const values = normalizeCnInitialSpecialResources(characterId, initialSpecialResources, options.planning?.source?.sourceSnapshotId ?? null);
    return Object.keys(values).length ? { ...baseline, initialSpecialResources: values } : baseline;
  };
  const characterId = options.teamSlots?.find(slot => slot.characterId != null)?.characterId;
  const baseline = normalize(characterId, options.baseline);
  const byCharacter = options.baselinesByCharacter;
  const resourcesByCharacter = byCharacter && Object.values(byCharacter).some(row => row && Object.hasOwn(row, 'initialSpecialResources'));
  if (baseline === options.baseline && !resourcesByCharacter) return options;
  return { ...options, baseline, ...(resourcesByCharacter ? {
    baselinesByCharacter: Object.fromEntries(Object.entries(byCharacter).map(([id, row]) => [id, normalize(id, row)])),
  } : {}) };
}
