import betaData from '../data/cn3217420HandoffCatalog.json';
import liveData from '../data/cn35102511HandoffCatalog.json';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';

if(liveData&&(liveData.schemaVersion!==1||liveData.sourceSnapshotId!=='cn-pc-35102511'||
  liveData.reference?.planningSourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID)){
  throw new Error('衔接目录与正式服来源版本不一致');
}

const inputKinds = { 1: 'normal-attack', 2: 'charged-attack', 3: 'star-skill', 4: 'ultimate',
  7: 'dodge', 101: 'dodge', 209: 'perfect-parry', 11: 'plunging-attack', 301: 'plunging-attack', switch: 'switch' };
const inputTypes = { 'normal-attack': 1, 'charged-attack': 2, 'star-skill': 3, ultimate: 4,
  dodge: 101, 'perfect-parry': 209, 'plunging-attack': 301, switch: 'switch' };
const keyOf = (...parts) => parts.join(':');
const noKeys = Object.freeze([]);

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export const CN_STATIC_HANDOFF_CATALOG = freeze(betaData);

// Ordered 3217420 normal-input witnesses. Each editable press carries its
// offset, control and form, followed by any source-scheduled child phases.
const normalRouteWitnesses = [
  [101003,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[320,2,0],[960,3,0],[1500,4,0],[2360,5,0]]],
  [101003,"charged-attack",[0],4140,[[0,1,0],[320,2,0],[960,3,0],[1500,4,0],[2360,5,0]],0,1020],
  [101003,"star-skill",[0],1560,[[0,1,0],[320,2,0],[960,3,0],[1500,4,0],[2360,5,0]],0],
  [101003,"ultimate",[0],4080,[[0,1,0],[320,2,0],[960,3,0],[1500,4,0],[2360,5,0]],100],
  [101007,"open",[0,1,2,3,4,5,6],0,[[0,1,0,[160,2,0]],[820,3,0],[1440,4,0],[1660,4,1],[2280,4,2],[2880,4,3],[3480,4,4],[4080,4,5],[5480,5,0]]],
  [101007,"charged-attack",[0],720,[[0,1,0,[160,2,0]],[820,3,0],[1440,4,0],[1660,4,1],[2280,4,2],[2880,4,3],[3480,4,4],[4080,4,5],[5480,5,0]],0],
  [101007,"star-skill",[0],3540,[[0,1,0,[160,2,0]],[820,3,0],[1440,4,0],[1660,4,1],[2280,4,2],[2880,4,3],[3480,4,4],[4080,4,5],[5480,5,0]],0],
  [101007,"ultimate",[0],5620,[[0,1,0,[160,2,0]],[820,3,0],[1440,4,0],[1660,4,1],[2280,4,2],[2880,4,3],[3480,4,4],[4080,4,5],[5480,5,0]],100],
  [101008,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[360,2,0],[1120,3,0],[1920,4,0]]],
  [101008,"charged-attack",[0],1100,[[0,1,0],[360,2,0],[1120,3,0],[1920,4,0]],0],
  [101008,"star-skill",[0],1920,[[0,46,0,[20,42,0],[40,1,0]],[400,42,1,[20,2,0]],[1180,42,2,[20,3,0]],[2000,42,3,[20,4,0]]],0],
  [101008,"ultimate",[0],4200,[[0,46,0,[20,42,0],[40,1,0]],[400,42,1,[20,2,0]],[1180,42,2,[20,3,0]],[2000,42,3,[20,4,0]]],100],
  [101010,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[360,2,0],[980,3,0],[1780,4,0],[2300,5,0]]],
  [101010,"charged-attack",[0],5240,[[0,1,0],[360,2,0],[980,3,0],[1780,4,0],[2300,5,0]],0],
  [101010,"star-skill",[0],2300,[[0,1,0],[360,2,0],[980,3,0],[1780,4,0],[2300,5,0]],0],
  [101010,"ultimate",[0],5720,[[0,1,1],[1220,4,1],[2660,5,1]],100,5160],
  [101014,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[300,2,0],[940,3,0],[1620,4,0]]],
  [101014,"charged-attack",[0],1020,[[0,1,0],[300,2,0],[940,3,0],[1620,4,0]],0],
  [101014,"star-skill",[0],1020,[[0,1,0],[300,2,0],[940,3,0],[1620,4,0]],0],
  [101014,"ultimate",[0],4640,[[0,1,0],[300,2,0],[940,3,0],[1620,4,0]],100],
  [102001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[360,2,0],[1080,3,0],[1940,4,0],[2820,5,0]]],
  [102001,"charged-attack",[0],1120,[[0,1,0],[360,2,0],[1080,3,0],[1940,4,0],[2820,5,0]],0],
  [102001,"star-skill",[0],1700,[[0,1,0],[360,2,0],[1080,3,0],[1940,4,0],[2820,5,0]],0],
  [102001,"ultimate",[0],4800,[[0,1,0],[360,2,0],[1080,3,0],[1940,4,0],[2820,5,0]],100],
  [103002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[260,2,0],[660,3,0]]],
  [103002,"charged-attack",[0],3500,[[0,1,1],[420,1,0],[680,2,0],[1080,3,0]],0],
  [103002,"star-skill",[0],1380,[[0,1,0],[260,2,0],[660,3,0]],0],
  [103002,"ultimate",[0],5800,[[0,1,0],[260,2,0],[660,3,0]],100],
  [107001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[340,2,4],[740,3,4]]],
  [107001,"charged-attack",[0],2760,[[0,1,0],[340,2,4],[740,3,4]],0,640],
  [107001,"star-skill",[0],2560,[[0,1,0],[340,2,4],[740,3,4]],0],
  [107001,"ultimate",[0],3080,[[0,1,0],[340,2,4],[740,3,4]],100],
  [107002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[240,2,0],[1800,3,0],[3280,4,0]]],
  [107002,"charged-attack",[0],1740,[[0,1,0],[240,2,0],[1800,3,0],[3280,4,0]],0],
  [107002,"star-skill",[0],1840,[[0,1,0],[240,2,0],[1800,3,0],[3280,4,0]],0],
  [107002,"ultimate",[0],3620,[[0,1,0],[240,2,0],[1800,3,0],[3280,4,0]],100],
  [107003,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[580,2,0],[1160,3,0],[1860,4,0]]],
  [107003,"charged-attack",[0],1440,[[0,1,0],[580,2,0],[1160,3,0],[1860,4,0]],0],
  [107003,"star-skill",[0],2600,[[0,1,0],[580,2,0],[1160,3,0],[1860,4,0]],0],
  [107003,"ultimate",[0],4720,[[0,1,0],[580,2,0],[1160,3,0],[1860,4,0]],100],
  [108001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[300,2,0],[860,3,0],[1940,4,0],[3120,5,0]]],
  [108001,"charged-attack",[0],1180,[[0,1,0],[300,2,0],[860,3,0],[1940,4,0],[3120,5,0]],0],
  [108001,"star-skill",[0],1660,[[0,1,0],[300,2,0],[860,3,0],[1940,4,0],[3120,5,0]],0],
  [108001,"ultimate",[0],2360,[[0,1,0],[300,2,0],[860,3,0],[1940,4,0],[3120,5,0]],100],
  [108002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[380,2,0],[880,3,0]]],
  [108002,"charged-attack",[0],3420,[[0,1,0],[520,2,0],[1020,3,0]],0],
  [108002,"star-skill",[0],920,[[0,1,0],[380,2,0],[880,3,0]],0],
  [108002,"ultimate",[0],3940,[[0,1,0],[380,2,0],[880,3,0]],100],
  [108003,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[600,2,0],[1440,3,0]]],
  [108003,"charged-attack",[0],1540,[[0,1,0],[600,2,0],[1440,3,0]],0],
  [108003,"star-skill",[0],2140,[[0,1,0],[600,2,0],[1440,3,0]],0],
  [108003,"ultimate",[0],3340,[[0,1,0],[600,2,0],[1440,3,0]],100],
  [108005,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[620,2,0],[1820,3,0]]],
  [108005,"charged-attack",[0],3420,[[0,1,0],[620,2,0],[1820,3,0]],0],
  [108005,"star-skill",[0],2540,[[0,1,0],[620,2,0],[1820,3,0]],0],
  [108005,"ultimate",[0],4460,[[0,1,0],[620,2,0],[1820,3,0]],100],
  [109001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[320,2,0],[960,3,0],[2060,4,0],[3240,5,0]]],
  [109001,"charged-attack",[0],1720,[[0,1,0],[320,2,0],[960,3,0],[2060,4,0],[3240,5,0]],0],
  [109001,"star-skill",[0],680,[[0,43,0],[700,4,0],[1880,5,0]],0],
  [109001,"ultimate",[0],3920,[[0,1,0],[320,2,0],[960,3,0],[2060,4,0],[3240,5,0]],100],
  [109002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[380,2,0],[740,2,1],[1540,3,0],[2460,4,0],[3620,5,0]]],
  [109002,"charged-attack",[0],2040,[[0,1,0],[380,2,0],[740,2,1],[1540,3,0],[2460,4,0],[3620,5,0]],0],
  [109002,"star-skill",[0],1800,[[0,1,0],[380,2,0],[740,2,1],[1540,3,0],[2460,4,0],[3620,5,0]],0],
  [109002,"ultimate",[0],4580,[[0,1,0],[380,2,0],[740,2,1],[1540,3,0],[2460,4,0],[3620,5,0]],100],
  [111001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[400,2,0],[1200,3,0],[2160,4,0],[3140,5,0],[4000,5,1],[5440,4,0]]],
  [111001,"charged-attack",[0],1660,[[0,1,0],[400,2,0],[1200,3,0],[2160,4,0],[3140,5,0],[4000,5,1],[5440,4,0]],0],
  [111001,"star-skill",[0],1880,[[0,5,3],[860,5,4],[2320,5,5]],0],
  [111001,"ultimate",[0],4460,[[0,1,0],[400,2,0],[1200,3,0],[2160,4,0],[3140,5,0],[4000,5,1],[5440,4,0]],100],
  [112001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[380,2,0],[1380,3,0],[2620,4,0],[3460,5,0]]],
  [112001,"charged-attack",[0],2020,[[0,1,0],[380,2,0],[1380,3,0],[2620,4,0],[3460,5,0]],0],
  [112001,"star-skill",[0],1780,[[0,1,0],[380,2,0],[1380,3,0],[2620,4,0],[3460,5,0]],0],
  [112001,"ultimate",[0],4820,[[0,1,0],[380,2,0],[1380,3,0],[2620,4,0],[3460,5,0]],100],
  [112002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[200,2,0],[620,3,0]]],
  [112002,"charged-attack",[0],1100,[[0,1,0],[200,2,0],[620,3,0]],0],
  [112002,"star-skill",[0],980,[[0,1,0],[200,2,0],[620,3,0]],0],
  [112002,"ultimate",[0],2940,[[0,1,0],[200,2,0],[620,3,0]],100],
  [199001,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[340,2,0],[1040,3,0],[1900,4,0],[2700,5,0]]],
  [199001,"charged-attack",[0],960,[[0,1,0],[340,2,0],[1040,3,0],[1900,4,0],[2700,5,0]],0],
  [199001,"star-skill",[0],900,[[0,1,1],[380,3,0],[1240,4,0],[2040,5,0]],0],
  [199001,"ultimate",[0],3420,[[0,1,0],[340,2,0],[1040,3,0],[1900,4,0],[2700,5,0]],100],
  [199002,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[340,2,0],[1000,3,0],[1840,4,0],[2600,5,0]]],
  [199002,"charged-attack",[0],960,[[0,1,0],[340,2,0],[1000,3,0],[1840,4,0],[2600,5,0]],0],
  [199002,"star-skill",[0],920,[[0,1,1],[380,3,0],[1220,4,0],[1980,5,0]],0],
  [199002,"ultimate",[0],3420,[[0,1,0],[340,2,0],[1000,3,0],[1840,4,0],[2600,5,0]],100],
  [199003,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[500,2,0],[1180,3,0],[2220,4,0],[3000,5,0]]],
  [199003,"charged-attack",[0],3320,[[0,1,0],[500,2,0],[1180,3,0],[2220,4,0],[3000,5,0]],0],
  [199003,"star-skill",[0],4320,[[0,1,0],[500,2,0],[1180,3,0],[2220,4,0],[3000,5,0]],0,2320],
  [199003,"ultimate",[0],8600,[[0,1,0],[500,2,0],[1180,3,0],[2220,4,0],[3000,5,0]],100,3440],
  [199008,"open",[0,1,2,3,4,5,6],0,[[0,1,0],[480,2,0],[1320,3,0],[2000,4,0]]],
  [199008,"charged-attack",[0],1220,[[0,1,0],[560,2,0],[1400,3,0],[2080,4,0]],0],
  [199008,"star-skill",[0],1020,[[0,1,0],[480,2,0],[1320,3,0],[2000,4,0]],0],
  [199008,"ultimate",[0],3300,[[0,1,0],[480,2,0],[1320,3,0],[2000,4,0]],100],
];

const chargedNormalInputs = new Set([10100341,10101042,10700141,19900343]);

export function classifyCnNormalRouteStage({characterId,controlId,definition,automatic=false}) {
  if(automatic)return 'forced-auto';
  if(chargedNormalInputs.has(controlId))return 'charged';
  if(characterId===101008&&(controlId===10100842||controlId===10100846))return 'normal-replacement';
  if(controlId===10900143)return 'follow-up';
  return definition.normalSkillIds.includes(controlId)||definition.sequenceBySkill?.[controlId]!=null?'normal':'unknown';
}

const normalRouteIndex=new Map();
for(const [characterId,kind,grades,entryDeltaMs,steps,minInitialEnergy,chargedEntryDeltaMs] of normalRouteWitnesses){
  for(const grade of grades)normalRouteIndex.set(keyOf(characterId,kind,grade),freeze({
    entryDeltaMs,steps,minInitialEnergy:minInitialEnergy??0,chargedEntryDeltaMs,
  }));
}

const ALL_GRADES = Object.freeze([0, 1, 2, 3, 4, 5, 6]);
const liveNormalRouteIndex=new Map();
for(const row of liveData?.normalRoutes??[]){
  const frozen=freeze(row);
  const grades=Array.isArray(row.grades)&&row.grades.length
    ?row.grades
    :(row.kind==='open'?ALL_GRADES:[row.grade]);
  for(const grade of grades){
    const k=keyOf(row.characterId,row.kind,grade);
    if(!liveNormalRouteIndex.has(k))liveNormalRouteIndex.set(k,frozen);
  }
}

export function lookupCnStaticNormalRoute(characterId,kind='open',grade=0,sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID) {
  const index=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?liveNormalRouteIndex:
    sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID?normalRouteIndex:null;
  return index?.get(keyOf(characterId,kind,grade))??null;
}

export function getCnStaticChargeEvidence(characterId,skillId,sourceSnapshotId){
  if(sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID)return noKeys;
  return liveData?.chargeTiers?.filter(row=>row.characterId===characterId&&row.skillId===skillId)??noKeys;
}

const compoundInputKey = (characterId,{inputControlId,inputFormIndex,predecessorControlId=null,predecessorFormIndex=null,
  predecessorDeltaMs=null,grade,chargeDurationMs=null,inputWitness=null}) =>
  keyOf(characterId,inputControlId,inputFormIndex,predecessorControlId,predecessorFormIndex,predecessorDeltaMs,grade,chargeDurationMs,
    inputWitness==null?null:JSON.stringify(inputWitness));

const compoundExecutedKey = (characterId,{inputControlId,inputFormIndex,tailControlId,tailFormIndex,tailStartDeltaMs,grade,chargeDurationMs=null}) =>
  keyOf(characterId,inputControlId,inputFormIndex,tailControlId,tailFormIndex,tailStartDeltaMs,grade,chargeDurationMs);

const compoundExecutedNoGradeKey = (characterId,{inputControlId,inputFormIndex,tailControlId,tailFormIndex,tailStartDeltaMs,chargeDurationMs=null}) =>
  keyOf(characterId,inputControlId,inputFormIndex,tailControlId,tailFormIndex,tailStartDeltaMs,chargeDurationMs);

function bindHandoffCatalog(data){
  const isLive = data.reference?.planningSourceSnapshotId === CN_LIVE_35102511_SOURCE_ID;
  const byControl = new Map();
  const bySkill = new Map();
  const byKind = new Map();
  const byContext = new Map();
  const byContextConsensus = new Map();
  const byCompoundInput = new Map();
  const byCompoundExecuted = new Map();
  const byCompoundConsensus = new Map();
  const byCompoundExecutedNoGrade = new Map();
  const byCompoundConsensusNoGrade = new Map();
  const byInputWitness = new Map();
  const maxNaturalStopByInputSkill = new Map();
  const maxNaturalStopByActionKind = new Map();
  const compoundSkillInputs = new Set();
  const witnessedSkillInputs = new Set();
  const inputKindBySkill = new Map();
  const switchActorIds = new Set(data.characterIds.map(id => `actor-${id}`));

  for (const entry of data.entries) {
    const { characterId, skillId, controlId, formIndex, actionKind } = entry;
    if (Number.isFinite(entry.naturalStopDeltaMs) && entry.naturalStopDeltaMs > 0) {
      if (entry.inputSkillId != null) {
        const sk = keyOf(characterId, entry.inputSkillId);
        maxNaturalStopByInputSkill.set(sk, Math.max(maxNaturalStopByInputSkill.get(sk) ?? 0, entry.naturalStopDeltaMs));
      }
      if (actionKind) {
        const ak = keyOf(characterId, actionKind);
        maxNaturalStopByActionKind.set(ak, Math.max(maxNaturalStopByActionKind.get(ak) ?? 0, entry.naturalStopDeltaMs));
      }
    }
    const inputWitness=entry.inputWitness??entry.compound?.inputWitness;
    if(inputWitness){
      const grade=entry.compound?.grade??entry.sourceContext?.grade;
      const key=keyOf(characterId,grade,JSON.stringify(inputWitness));
      byInputWitness.set(key,byInputWitness.has(key)?null:entry);
      witnessedSkillInputs.add(keyOf(characterId,entry.inputSkillId));
    }
    if(entry.compound){
      const key=compoundInputKey(characterId,entry.compound);
      if(!byCompoundInput.has(key))byCompoundInput.set(key,[]);
      byCompoundInput.get(key).push(entry);
      const execKey=compoundExecutedKey(characterId,{
        inputControlId:entry.compound.inputControlId,
        inputFormIndex:entry.compound.inputFormIndex,
        tailControlId:entry.controlId,
        tailFormIndex:entry.formIndex,
        tailStartDeltaMs:entry.compound.tailStartDeltaMs,
        grade:entry.compound.grade,
        chargeDurationMs:entry.compound.chargeDurationMs??null,
      });
      if(!byCompoundExecuted.has(execKey))byCompoundExecuted.set(execKey,[]);
      byCompoundExecuted.get(execKey).push(entry);
      if (isLive) {
        const noGradeKey = compoundExecutedNoGradeKey(characterId, {
          inputControlId: entry.compound.inputControlId,
          inputFormIndex: entry.compound.inputFormIndex,
          tailControlId: entry.controlId,
          tailFormIndex: entry.formIndex,
          tailStartDeltaMs: entry.compound.tailStartDeltaMs,
          chargeDurationMs: entry.compound.chargeDurationMs ?? null,
        });
        if (!byCompoundExecutedNoGrade.has(noGradeKey)) byCompoundExecutedNoGrade.set(noGradeKey, []);
        byCompoundExecutedNoGrade.get(noGradeKey).push(entry);
      }
      compoundSkillInputs.add(keyOf(characterId,entry.inputSkillId));
      continue;
    }
    if(entry.sourceContext){
      for(const key of [keyOf(characterId,controlId,formIndex),keyOf(characterId,controlId,formIndex,actionKind)]){
        if(!byContext.has(key))byContext.set(key,[]);
        byContext.get(key).push(entry);
      }
      continue;
    }
    for (const [index, id] of [[byControl, controlId], [bySkill, skillId]]) {
      const defaultKey = keyOf(characterId, id, formIndex);
      if (!index.has(defaultKey)) index.set(defaultKey, entry);
      const kindKey = keyOf(defaultKey, actionKind);
      if (!index.has(kindKey)) index.set(kindKey, entry);
    }
    const kindKey = keyOf(characterId, actionKind, formIndex);
    if (!byKind.has(kindKey)) byKind.set(kindKey, entry);
    // Slot 204 is an executed successor of the normal input, not a second
    // authored input category. Keep its exact form index without replacing A.
    if(actionKind!=='dodge-attack')inputKindBySkill.set(keyOf(characterId, entry.inputSkillId), actionKind);
  }

  // Once the core has proved the exact executed compound form (root + tail +
  // hold offset + grade), its own handoff to the next action is a pure
  // two-action relation whenever every witness of that executed form agrees.
  const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const stripTransitionMetadata = row => row == null ? null : {
    status: row.status,
    earliestDeltaMs: row.earliestDeltaMs ?? null,
    earliestRoute: row.earliestRoute ?? null,
    sustainedDeltaMs: row.sustainedDeltaMs ?? null,
    sustainedEffectiveDeltaMs: row.sustainedEffectiveDeltaMs ?? null,
    sustainedGesture: row.sustainedGesture ?? null,
    safeDeltaMs: row.safeDeltaMs ?? null,
    safeEffectiveDeltaMs: row.safeEffectiveDeltaMs ?? null,
    safeRoute: row.safeRoute ?? null,
    effectSafeDeltaMs: row.effectSafeDeltaMs ?? null,
    effectSafeEffectiveDeltaMs: row.effectSafeEffectiveDeltaMs ?? null,
    effectSafeRoute: row.effectSafeRoute ?? null,
    stopsPredecessor: row.stopsPredecessor ?? null,
    predecessorStopDeltaMs: row.predecessorStopDeltaMs ?? null,
    presentation: row.presentation ?? null,
    preservedEffects: row.preservedEffects ?? null,
  };
  for (const [execKey, witnesses] of byCompoundExecuted) {
    const [first] = witnesses;
    if (witnesses.some(row =>
      row.skillId !== first.skillId ||
      row.inputSkillId !== first.inputSkillId ||
      row.actionKind !== first.actionKind ||
      row.bestCutoffDeltaMs !== first.bestCutoffDeltaMs ||
      row.naturalStopDeltaMs !== first.naturalStopDeltaMs ||
      !sameJson(row.compound.phases ?? null, first.compound.phases ?? null) ||
      (row.compound.effectiveHoldDurationMs ?? null) !== (first.compound.effectiveHoldDurationMs ?? null)
    )) continue;
    const transitions = Object.fromEntries(Object.entries(first.transitions).map(([kind, transition]) => [
      kind,
      transition.status === 'verified' && witnesses.every(row =>
        row.transitions[kind]?.status === 'verified' &&
        sameJson(stripTransitionMetadata(row.transitions[kind]), stripTransitionMetadata(transition))
      ) ? transition : {
        status: 'unknown', earliestDeltaMs: null, sustainedDeltaMs: null, safeDeltaMs: null,
        reasons: ['static-handoff-context-unverified'],
      },
    ]));
    const sharedNormalWindow = first.compound.normalWindow &&
      witnesses.every(row => sameJson(row.compound.normalWindow ?? null, first.compound.normalWindow))
      ? first.compound.normalWindow : undefined;
    const {
      predecessorControlId: _pc, predecessorFormIndex: _pf, predecessorDeltaMs: _pd,
      inputWitness: _iw, normalWindow: _nw, ...baseCompound
    } = first.compound;
    const { witness: _w, ...identity } = first;
    byCompoundConsensus.set(execKey, freeze({
      ...identity,
      compound: {
        ...baseCompound,
        consensus: true,
        ...(sharedNormalWindow ? { normalWindow: sharedNormalWindow } : {}),
      },
      transitions,
      lastDamageDeltaMs: Math.max(...witnesses.map(row => row.lastDamageDeltaMs ?? 0)),
    }));
  }

  if (isLive) {
    for (const [noGradeKey, witnesses] of byCompoundExecutedNoGrade) {
      const [first] = witnesses;
      if (witnesses.some(row =>
        row.skillId !== first.skillId ||
        row.inputSkillId !== first.inputSkillId ||
        row.actionKind !== first.actionKind ||
        row.bestCutoffDeltaMs !== first.bestCutoffDeltaMs ||
        row.naturalStopDeltaMs !== first.naturalStopDeltaMs ||
        !sameJson(row.compound.phases ?? null, first.compound.phases ?? null) ||
        (row.compound.effectiveHoldDurationMs ?? null) !== (first.compound.effectiveHoldDurationMs ?? null)
      )) continue;
      // Reject cross-grade consensus whenever any transition differs across witnesses.
      if (Object.entries(first.transitions).some(([kind, transition]) =>
        witnesses.some(row => !sameJson(row.transitions[kind], transition))
      )) continue;
      const sharedNormalWindow = first.compound.normalWindow &&
        witnesses.every(row => sameJson(row.compound.normalWindow ?? null, first.compound.normalWindow))
        ? first.compound.normalWindow : undefined;
      const distinctGrades = new Set(witnesses.map(row => row.compound.grade));
      const {
        predecessorControlId: _pc, predecessorFormIndex: _pf, predecessorDeltaMs: _pd,
        inputWitness: _iw, normalWindow: _nw, grade: _gr, ...baseCompound
      } = first.compound;
      const { witness: _w, ...identity } = first;
      byCompoundConsensusNoGrade.set(noGradeKey, freeze({
        ...identity,
        compound: {
          ...baseCompound,
          grade: distinctGrades.size === 1 ? first.compound.grade : null,
          consensus: true,
          ...(sharedNormalWindow ? { normalWindow: sharedNormalWindow } : {}),
        },
        transitions: first.transitions,
        lastDamageDeltaMs: Math.max(...witnesses.map(row => row.lastDamageDeltaMs ?? 0)),
      }));
    }
  }

  /** A compound record is keyed by the authored root and uses its time origin. */
  function lookupCnStaticCompoundHandoffEntry(characterId,compound) {
    if (!compound) return null;
    if (!compound.consensus) {
      const lookupInput = c => {
        const rows=byCompoundInput.get(compoundInputKey(characterId,c));
        return rows?.filter(entry=>(c.tailControlId==null||entry.controlId===c.tailControlId)&&
          (c.tailFormIndex==null||entry.formIndex===c.tailFormIndex)&&
          (c.tailStartDeltaMs==null||entry.compound.tailStartDeltaMs===c.tailStartDeltaMs)&&
          (c.inputSkillId==null||entry.inputSkillId===c.inputSkillId));
      };
      const matches=lookupInput(compound);
      if (matches?.length===1) return matches[0];
      if (matches?.length>1) return null;
      // Verified across grades 0..6 in 35102511 real core: Summer (109002) opening bare H
      // (no predecessor, no brave buff, no explicit hold) always executes 10900241/0 @ 1560ms.
      if (isLive && characterId === 109002 && compound.grade !== 0 &&
          compound.inputControlId === 10900210 && compound.inputFormIndex === 0 &&
          compound.predecessorControlId == null && compound.predecessorFormIndex == null &&
          compound.predecessorDeltaMs == null && (compound.chargeDurationMs ?? null) == null &&
          (compound.inputWitness ?? null) == null) {
        const openingMatches = lookupInput({ ...compound, grade: 0 });
        if (openingMatches?.length === 1) return openingMatches[0];
      }
    }
    if (compound.tailControlId != null && compound.tailFormIndex != null && compound.tailStartDeltaMs != null) {
      const consensus = byCompoundConsensus.get(compoundExecutedKey(characterId, {
        ...compound,
        chargeDurationMs: compound.chargeDurationMs ?? null,
      }));
      if (consensus && (compound.inputSkillId == null || consensus.inputSkillId === compound.inputSkillId)) {
        return consensus;
      }
      if (isLive) {
        const crossGradeConsensus = byCompoundConsensusNoGrade.get(compoundExecutedNoGradeKey(characterId, {
          ...compound,
          chargeDurationMs: compound.chargeDurationMs ?? null,
        }));
        if (crossGradeConsensus && (compound.inputSkillId == null || crossGradeConsensus.inputSkillId === compound.inputSkillId)) {
          return crossGradeConsensus;
        }
      }
    }
    return null;
  }

  function lookupCnStaticWitnessedHandoffEntry(characterId,grade,inputWitness){
    return byInputWitness.get(keyOf(characterId,grade,JSON.stringify(inputWitness)))??null;
  }

  function hasCnStaticCompoundSkillInput(characterId,inputSkillId){
    return compoundSkillInputs.has(keyOf(characterId,inputSkillId));
  }

  function hasCnStaticWitnessedSkillInput(characterId,inputSkillId){
    return witnessedSkillInputs.has(keyOf(characterId,inputSkillId));
  }

  // An executed control/form may have more than one witnessed entry path.
  // Share only timing and routes supported by every matching witness.
  const sameDerivationTarget = (left, right) =>
    left.gesture === right.gesture &&
    (left.requiresStanceElementId ?? null) === (right.requiresStanceElementId ?? null) &&
    (left.absentStanceElementId ?? null) === (right.absentStanceElementId ?? null) &&
    left.evidence === right.evidence &&
    left.target?.skillId === right.target?.skillId &&
    left.target?.controlId === right.target?.controlId &&
    left.target?.formIndex === right.target?.formIndex;

  for (const [key, witnesses] of byContext) {
    const [first] = witnesses;
    const kindlessKey = keyOf(first.characterId, first.controlId, first.formIndex);
    const allForms = byContext.get(kindlessKey);
    const allowKindlessMerge = isLive && key === kindlessKey;
    if ((!isLive && witnesses.length < 2) || allForms.some(row => row.bestCutoffDeltaMs !== first.bestCutoffDeltaMs ||
      row.naturalStopDeltaMs !== first.naturalStopDeltaMs) || witnesses.some(row => row.skillId !== first.skillId ||
      (!allowKindlessMerge && (row.inputSkillId !== first.inputSkillId || row.actionKind !== first.actionKind)) ||
      row.sourceContext.inputGesture !== first.sourceContext.inputGesture)) continue;

    const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
    // Conflicting verified routes require the exact preceding action.
    // Nonmatching ultimate witnesses only suppress that shared transition.
    if(Object.entries(first.transitions).some(([kind, row])=>kind!=='ultimate'&&
      witnesses.some(other=>(row.status==='verified'||other.transitions[kind]?.status==='verified')&&
        !same(row,other.transitions[kind]))))continue;
    const transitions = Object.fromEntries(Object.entries(first.transitions).map(([kind, transition]) => [
      kind, transition.status === 'verified' && witnesses.every(row => same(row.transitions[kind], transition))
        ? transition : {status:'unknown',earliestDeltaMs:null,sustainedDeltaMs:null,safeDeltaMs:null,
          reasons:['static-handoff-context-unverified']},
    ]));
    const derivationWindows = Object.fromEntries(Object.entries(first.derivationWindows??{}).map(([kind, windows]) => [
      kind,
      isLive
        ? windows.flatMap(window => {
            const matched = [];
            for (const row of witnesses) {
              const other = (row.derivationWindows?.[kind] ?? noKeys).find(candidate =>
                sameDerivationTarget(window, candidate) &&
                Math.max(window.minDeltaMs, candidate.minDeltaMs) <= Math.min(window.maxDeltaMs, candidate.maxDeltaMs)
              );
              if (!other) return [];
              matched.push(other);
            }
            const minDeltaMs = Math.max(...matched.map(row => row.minDeltaMs));
            const maxDeltaMs = Math.min(...matched.map(row => row.maxDeltaMs));
            if (minDeltaMs > maxDeltaMs) return [];
            const common = field => matched.every(row => row[field] === matched[0][field]) ? matched[0][field] : undefined;
            const bestCutoffDeltaMs = common('bestCutoffDeltaMs');
            const naturalStopDeltaMs = common('naturalStopDeltaMs');
            const merged = { ...window, minDeltaMs, maxDeltaMs };
            if (bestCutoffDeltaMs !== undefined) merged.bestCutoffDeltaMs = bestCutoffDeltaMs;
            else delete merged.bestCutoffDeltaMs;
            if (naturalStopDeltaMs !== undefined) merged.naturalStopDeltaMs = naturalStopDeltaMs;
            else delete merged.naturalStopDeltaMs;
            return [merged];
          })
        : windows.filter(window => witnesses.every(row => row.derivationWindows?.[kind]?.some(other => same(window, other)))),
    ]));
    const { sourceContext, witness, ...identity } = first;
    byContextConsensus.set(key,freeze({...identity,transitions,derivationWindows,
      lastDamageDeltaMs:Math.max(...witnesses.map(row=>row.lastDamageDeltaMs??0))}));
  }

  /**
   * Read the selected source form. Skill or action-kind queries can resolve the
   * default form before the action has a compiled control ID.
   * @returns {Readonly<object> | null}
   */
  function lookupCnStaticHandoffEntry({ characterId, skillId, controlId, formIndex = 0, actionKind, sourceContext } = {}) {
    const lookupKey = id => actionKind == null ? keyOf(characterId, id, formIndex) : keyOf(characterId, id, formIndex, actionKind);
    if (controlId != null) {
      const contextual = byContext.get(lookupKey(controlId));
      if (contextual) {
        const matchesSkill = entry => skillId==null||entry.skillId===skillId||entry.inputSkillId===skillId;
        const matches = contextual.filter(entry=>matchesSkill(entry)&&
          Object.entries(entry.sourceContext).every(([key,value])=>sourceContext?.[key]===value));
        if(matches.length===1)return matches[0];
        if(matches.length>1)return null;
        const consensus = byContextConsensus.get(lookupKey(controlId));
        const sameGesture = sourceContext?.inputGesture==null||sourceContext.inputGesture===contextual[0].sourceContext.inputGesture;
        const consensusMatchesSkill = consensus && (matchesSkill(consensus) || (isLive && actionKind == null && contextual.some(matchesSkill)));
        return consensusMatchesSkill && sameGesture ? consensus : null;
      }
      const entry = byControl.get(lookupKey(controlId));
      const matchesSkill = skillId == null || entry?.skillId === skillId || entry?.inputSkillId === skillId;
      return entry && matchesSkill ? entry : null;
    }
    if (skillId != null) return bySkill.get(lookupKey(skillId)) ?? null;
    return byKind.get(keyOf(characterId, actionKind, formIndex)) ?? null;
  }

  /**
   * Read the verified baseline occupancy cutoff and the uncut source duration.
   * A known action without an immediate, verified stop has a null cutoff.
   * An unmatched action or form returns null.
   */
  function lookupCnStaticActionBestCutoffMs(selector) {
    const entry = lookupCnStaticHandoffEntry(selector);
    if (!entry) return null;
    return Object.freeze({
      bestCutoffDeltaMs: entry.bestCutoffDeltaMs,
      naturalStopDeltaMs: entry.naturalStopDeltaMs,
      verified: entry.bestCutoffDeltaMs != null,
      entryKey: keyOf(entry.characterId, entry.skillId, entry.controlId, entry.formIndex, entry.actionKind),
    });
  }

  function lookupCnStaticDerivationWindow(selector,kind,deltaMs,{stanceActive=false,gesture='tap'}={}){
    const exact=lookupCnStaticHandoffEntry(selector);
    const key=keyOf(selector.characterId,selector.controlId,selector.formIndex);
    const contextual=byContext.get(selector.actionKind==null?key:keyOf(key,selector.actionKind))??noKeys;
    const nonGradeMatched = isLive && contextual.length && exact && !exact.sourceContext && selector.sourceContext
      ? contextual.filter(entry =>
          (selector.skillId==null||entry.skillId===selector.skillId||entry.inputSkillId===selector.skillId)&&
          Object.entries(selector.sourceContext).every(([k,value])=>k==='grade'||entry.sourceContext[k]===value))
      : noKeys;
    const entries=nonGradeMatched.length?nonGradeMatched:exact?[exact]:contextual.filter(entry=>
      (selector.skillId==null||entry.skillId===selector.skillId||entry.inputSkillId===selector.skillId)&&
      (selector.sourceContext==null||Object.entries(selector.sourceContext).every(([key,value])=>
        key==='grade'||entry.sourceContext[key]===value)));
    const windows=entries.map(entry=>(entry.derivationWindows?.[kind]??noKeys).filter(window=>
      window.gesture===gesture&&deltaMs>=window.minDeltaMs&&deltaMs<=window.maxDeltaMs&&
      (!window.requiresStanceElementId||stanceActive)&&(!window.absentStanceElementId||!stanceActive)));
    if(!windows.length||windows.some(rows=>!rows.length))return null;
    const candidates=windows.flat(),first=candidates[0];
    if(candidates.some(row=>row.target.skillId!==first.target.skillId||row.target.controlId!==first.target.controlId||
      row.target.formIndex!==first.target.formIndex))return null;
    const common=key=>candidates.every(row=>row[key]===first[key])?first[key]??null:null;
    return Object.freeze({...first,minDeltaMs:Math.max(...candidates.map(row=>row.minDeltaMs)),
      maxDeltaMs:Math.min(...candidates.map(row=>row.maxDeltaMs)),bestCutoffDeltaMs:common('bestCutoffDeltaMs'),
      naturalStopDeltaMs:common('naturalStopDeltaMs')});
  }

  /** Project a witnessed two-action relation onto the authored elapsed axis. */
  function buildCnStaticHandoffGuide({
    characterId, actorId, actionId, startedAtMs, skillId, controlId, formIndex, actionKind,
    next, prefixKey, sourceContext, compound, executingActionId=actionId,
    observationMs = Infinity, grade=data.reference.grade,
  } = {}) {
    if (!next || !Number.isSafeInteger(startedAtMs) || startedAtMs < 0 ||
      next.actorId != null && next.actorId !== actorId || next.petInstanceId != null) return null;
    const entry = compound ? lookupCnStaticCompoundHandoffEntry(characterId,compound) :
      lookupCnStaticHandoffEntry({ characterId, skillId, controlId, formIndex, actionKind, sourceContext });
    const kind = next.inputType == null
      ? next.actionKind ?? inputKindBySkill.get(keyOf(characterId, next.skillId)) : inputKinds[next.inputType];
    if (!Object.hasOwn(inputTypes, kind) || next.actionKind != null && next.actionKind !== kind) return null;
    const row = entry?.transitions[kind];
    if (!row) return null;

    const switching = kind === 'switch';
    const target = next.targetActorId;
    const inputSkillId = switching ? null : byKind.get(keyOf(characterId, kind, 0))?.inputSkillId;
    if (switching) {
      if (next.skillId != null || !switchActorIds.has(target) || target === actorId || target === `actor-${characterId}`) return null;
    } else if (inputSkillId == null || target != null || next.skillId != null && next.skillId !== inputSkillId) return null;
    const baseGesture = switching ? 'command' : 'tap';
    const nextInput = Object.freeze({ ...next, actorId, inputType: inputTypes[kind],
      gesture: next.gesture ?? baseGesture, ...(!switching ? { skillId: inputSkillId } : {}) });

    // Same fixed pair as the catalog generator: 199001, or 101003 for 199001.
    const partner = Number(characterId) === 199001 ? 'actor-101003' : 'actor-199001';
    const differentPartner = switching && target !== partner;
    const differentGesture = nextInput.gesture !== baseGesture;
    const unmeasured = differentPartner || differentGesture;
    const reasons = new Set(row.reasons);
    if (differentPartner) reasons.add('static-handoff-switch-target-unmeasured');
    if (differentGesture) reasons.add('static-handoff-gesture-unmeasured');
    let clipped = false;
    const point = (key, route, gesture) => {
      const delta = row[`${key}DeltaMs`];
      if (delta == null) return null;
      const inputAtMs = startedAtMs + delta;
      const effectiveAtMs = startedAtMs + (row[`${key}EffectiveDeltaMs`] ?? delta);
      if (inputAtMs >= observationMs || effectiveAtMs > observationMs) {
        clipped = true;
        return null;
      }
      return Object.freeze({ inputAtMs, effectiveAtMs, frame: null, evidence: 'static', sourceKey: null, ordinal: null,
        route, ...(gesture ? { gesture } : {}) });
    };
    const route = row.earliestRoute ?? (kind === 'switch' ? 'switch' : 'idle');
    const earliest = point('earliest', route);
    const sustained = point('sustained', row.sustainedGesture === 'hold' ? 'hold' : route, row.sustainedGesture);
    const rawSafe = unmeasured ? null : point('safe', row.safeRoute ?? route);
    const effectGrade=entry.sourceContext?.grade??(entry.compound&&Object.hasOwn(entry.compound,'grade')?entry.compound.grade:data.reference.grade);
    const rawEffectSafe=unmeasured||effectGrade==null||grade!==effectGrade||!row.preservedEffects?.length
      ?null:point('effectSafe',row.effectSafeRoute??route);
    if(row.preservedEffects?.length&&(effectGrade==null||grade!==effectGrade))reasons.add('static-handoff-effect-grade-unmeasured');
    const naturalEnd = entry.naturalStopDeltaMs == null ? null : startedAtMs + entry.naturalStopDeltaMs;
    const naturalStopMs = naturalEnd != null && naturalEnd <= observationMs ? naturalEnd : null;
    const observationIncomplete = rawSafe != null && (naturalStopMs == null ||
      startedAtMs + (entry.lastDamageDeltaMs ?? 0) > observationMs);
    const effectObservationIncomplete=rawEffectSafe!=null&&(naturalStopMs==null||row.preservedEffects.some(effect=>
      effect.expiresDeltaMs!=null&&startedAtMs+effect.expiresDeltaMs>observationMs));
    if (clipped || observationIncomplete || effectObservationIncomplete) reasons.add('static-handoff-observation-incomplete');
    const safe = observationIncomplete ? null : rawSafe;
    const effectSafe=effectObservationIncomplete?null:rawEffectSafe;
    const status = observationIncomplete || clipped && !safe ? 'unknown' :
      unmeasured && row.status === 'verified' ? 'candidate' : row.status;
    const holdAttackConditions = row.holdAttackConditions?.filter(condition =>
      startedAtMs + condition.conditionalDeltaMs < observationMs).map(condition => Object.freeze({
        executingActionId: actionId, ordinal: condition.ordinal, frame: condition.frame, updateCount: condition.updateCount,
        firstUpdateMs: startedAtMs + condition.firstUpdateDeltaMs, conditionalAtMs: startedAtMs + condition.conditionalDeltaMs,
        dispatchKind: condition.dispatchKind, targetSkillId: condition.targetSkillId, targetFormIndex: condition.targetFormIndex,
        sourceKey: null, evidence: 'static', gesture: 'hold',
      }));
    return Object.freeze({
      source: 'static-catalog', sourceSnapshotId: data.reference.planningSourceSnapshotId, prefixKey,
      actorId, actionId, anchorMs: null, executingActionId, controlId: entry.controlId, formIndex: entry.formIndex,
      ...(entry.compound?{compound:entry.compound}:{}),
      ...(Number.isFinite(row.uncertainDeltaMs)&&startedAtMs+row.uncertainDeltaMs<observationMs?
        {uncertainInputAtMs:startedAtMs+row.uncertainDeltaMs}:{}),
      next: nextInput, nextActionKey: JSON.stringify([nextInput.actorId, nextInput.inputType, nextInput.skillId,
        nextInput.targetActorId, nextInput.petInstanceId, nextInput.gesture, nextInput.heldSinceMs]),
      naturalStopMs, earliest, sustained, safe, status,
      ...(row.preservedEffects?{effectSafe,preservedEffects:effectSafe?Object.freeze({
        status:'preserved',evidence:'static-effect-witness',
        effects:Object.freeze(row.preservedEffects.map(({timeDeltaMs,expiresDeltaMs,...effect})=>Object.freeze({
          ...effect,timeMs:startedAtMs+timeDeltaMs,expiresAtMs:expiresDeltaMs==null?null:startedAtMs+expiresDeltaMs,
        }))),
      }):null}:{}),
      stopsPredecessor: (safe||effectSafe) ? row.stopsPredecessor : null,
      reasons: Object.freeze([...reasons]), missingHitKeys: noKeys, tailContinues: row.tailContinues ?? null,
      ...(row.presentation?.length&&!unmeasured&&!clipped?{
        presentation: Object.freeze(row.presentation.map(({inputDeltaMs,...form})=>Object.freeze({
          inputAtMs:startedAtMs+inputDeltaMs,...form,
        })).filter(form=>form.inputAtMs<observationMs)),
      }:{}),
      ...(holdAttackConditions?.length ? { holdAttackConditions: Object.freeze(holdAttackConditions) } : {}),
    });
  }

  function lookupCnStaticMaxNaturalStopMs({ characterId, skillId, actionKind } = {}) {
    if (characterId == null) return null;
    if (skillId != null) {
      const byInput = maxNaturalStopByInputSkill.get(keyOf(characterId, skillId));
      if (Number.isFinite(byInput) && byInput > 0) return byInput;
    }
    if (actionKind) {
      const byAct = maxNaturalStopByActionKind.get(keyOf(characterId, actionKind));
      if (Number.isFinite(byAct) && byAct > 0) return byAct;
    }
    return null;
  }

  return {lookupCnStaticCompoundHandoffEntry,lookupCnStaticWitnessedHandoffEntry,hasCnStaticCompoundSkillInput,hasCnStaticWitnessedSkillInput,lookupCnStaticHandoffEntry,lookupCnStaticActionBestCutoffMs,lookupCnStaticMaxNaturalStopMs,lookupCnStaticDerivationWindow,buildCnStaticHandoffGuide};
}

const sources=new Map([betaData,liveData].filter(Boolean).map(data=>
  [data.reference.planningSourceSnapshotId,bindHandoffCatalog(freeze(data))]));
const sourceFor=id=>sources.get(id??CN_PUBLIC_BETA_SOURCE_ID);

export function lookupCnStaticCompoundHandoffEntry(characterId,compound,sourceSnapshotId){
  return sourceFor(sourceSnapshotId)?.lookupCnStaticCompoundHandoffEntry(characterId,compound)??null;
}
export function lookupCnStaticWitnessedHandoffEntry(characterId,grade,inputWitness,sourceSnapshotId){
  return sourceFor(sourceSnapshotId)?.lookupCnStaticWitnessedHandoffEntry(characterId,grade,inputWitness)??null;
}
export function hasCnStaticCompoundSkillInput(characterId,inputSkillId,sourceSnapshotId){
  return sourceFor(sourceSnapshotId)?.hasCnStaticCompoundSkillInput(characterId,inputSkillId)??false;
}
export function hasCnStaticWitnessedSkillInput(characterId,inputSkillId,sourceSnapshotId){
  return sourceFor(sourceSnapshotId)?.hasCnStaticWitnessedSkillInput(characterId,inputSkillId)??false;
}
export function lookupCnStaticHandoffEntry(selector={}){
  return sourceFor(selector.sourceSnapshotId)?.lookupCnStaticHandoffEntry(selector)??null;
}
export function lookupCnStaticActionBestCutoffMs(selector={}){
  return sourceFor(selector.sourceSnapshotId)?.lookupCnStaticActionBestCutoffMs(selector)??null;
}
export function lookupCnStaticMaxNaturalStopMs(selector={}){
  return sourceFor(selector.sourceSnapshotId)?.lookupCnStaticMaxNaturalStopMs(selector)??null;
}
export function lookupCnStaticDerivationWindow(selector,kind,deltaMs,context){
  return sourceFor(selector.sourceSnapshotId)?.lookupCnStaticDerivationWindow(selector,kind,deltaMs,context)??null;
}
export function buildCnStaticHandoffGuide(selector={}){
  return sourceFor(selector.sourceSnapshotId)?.buildCnStaticHandoffGuide(selector)??null;
}
