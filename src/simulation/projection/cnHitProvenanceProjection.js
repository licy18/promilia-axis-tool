import { msToFrame } from '../../domain/timebase';
import { getCnPlanningActionPresentation } from '../../domain/cnPlanningTimeline';
import { CN_MARK_ELEMENT_NAMES, CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import { describeCnNativeProperty, formatCnNativePropertyDelta } from '../../data/cnBattlePropertyDisplay';
import propertyDisplay from '../../data/cnBattlePropertyDisplay.json';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_BUILD, CN_PUBLIC_BETA_SOURCE_ID, isCnLive35102511Build } from '../compiler/cnSourceSnapshot';
import { formatCnSkillNameWithHitLabel, resolveCnSpecialHitLabel } from '../../domain/cnSpecialHitLabels';

const HP = 'enemyHpDamage';
const empty = Object.freeze([]);
const freeze = Object.freeze;
const indexes = new WeakMap();
const compositions = new WeakMap();

export const CN_HIT_ORIGIN_RELATIONS = freeze({
  producedBy:'产生', originCast:'来源施放', causedBy:'触发', acquiredFrom:'取得', carriedBy:'承载',
  spawnedBy:'生成', bulletFrom:'弹体来源', modifiedBy:'修正', providedBy:'提供', scaledBy:'基数',
  equippedBy:'装备归属', previousState:'前态', stackedBy:'叠层', consumedMark:'消耗印记',
  ownedBy:'归属', runtimeSource:'执行来源',
});
const production = ['producedBy','originCast','causedBy','acquiredFrom','carriedBy','spawnedBy','bulletFrom'];
const modifiers = ['modifiedBy','providedBy','scaledBy','equippedBy'];
export const CN_HIT_ORIGIN_FILTERS = freeze([
  ['default','产生与战斗增益',[...production,...modifiers,'consumedMark','ownedBy','runtimeSource']],
  ['all','全部上游',Object.keys(CN_HIT_ORIGIN_RELATIONS)],
  ['production','产生者',production], ['modifiers','战斗修正',modifiers],
  ['history','叠层历史',['previousState','stackedBy']], ['marks','印记消耗',['consumedMark']],
  ['ownership','归属',['ownedBy','runtimeSource']],
].map(([id,label,relations])=>freeze({id,key:id,label,relations:freeze(relations)})));

const key = (...parts) => JSON.stringify(parts);
const rows = value => Array.isArray(value) ? value : empty;
const one = values => values.length === 1 ? values[0] : null;
const has = (row, field) => Object.hasOwn(row ?? {}, field);
const number = value => Number.isFinite(value) ? value : null;
const present = value => value != null && (typeof value !== 'number' || Number.isFinite(value));
const formatHp = new Intl.NumberFormat('zh-CN');
const damageModeKeys = new Map([
  ['direct','direct'],['normal','direct'],['overdrive','overdrive'],['overlimit','overdrive'],['real','real'],
]);
const damageTypeKeys = new Map([[1,'direct'],[2,'direct'],[3,'direct'],[4,'direct'],[6,'real'],[10,'overdrive']]);
const damageModeLabels = freeze({direct:'直伤',overdrive:'超限',real:'真伤',other:'未归类'});
const elementLabels = freeze({...CN_MARK_LABELS,physical:'物理',unknown:'未记录'});
const unassignedActor = 'unassigned';

function elementKeyOf(raw) {
  const name=Number.isSafeInteger(raw)?CN_MARK_ELEMENT_NAMES[raw]:raw;
  if(typeof name!=='string')return null;
  if(name==='none')return 'physical';
  return name==='physical'||has(CN_MARK_LABELS,name)?name:null;
}

function classifyHit(s,delta,identity,mark,light,trace) {
  const elementContext=trace.find(step=>step.name==='element')?.stepContext;
  const tagStep=trace.find(step=>step.name==='source-property-tags');
  const tags=[identity.tags,s.calculationBreakdown?.propertyTags?.tags,tagStep?.tags,delta?.sourceIdentity?.tags];
  // Native elemental tags are 30 + the elemental enum. Zero padding and
  // the 300-series action/damage tags do not describe a hit's element.
  const elementalTags=new Set(tags.flatMap(list=>rows(list).filter(tag=>Number.isSafeInteger(tag)&&tag>=30&&tag<=39)));
  const elementKey=elementKeyOf(mark?.element)??elementKeyOf(light?.element)??
    elementKeyOf(identity.elementKey??identity.elementType)??elementKeyOf(s.elementKey??s.elementType)??
    elementKeyOf(elementContext?.elementKey??elementContext?.elementType)??
    (elementalTags.size===1?elementKeyOf([...elementalTags][0]-30):null);
  const damageType=identity.damageType??s.damageType??mark?.damageType??elementContext?.damageType;
  // Light's additional true-damage packet retains its light mark provenance
  // even though its native calculation bypasses the elemental bucket.
  const damageMode=mark?.kind==='light-real'?'real':
    damageModeKeys.get(mark?.damageMode)??damageModeKeys.get(identity.damageMode)??damageTypeKeys.get(damageType)??
    (trace.some(step=>step.name==='mastery-critical')?'overdrive':trace.some(step=>step.name==='ordinary-critical')?'direct':null);
  return {damageMode,damageModeLabel:damageModeLabels[damageMode??'other'],elementKey,
    elementLabel:elementKey==null?null:elementLabels[elementKey]};
}

const developerSkillName = /^(?:ski+l{1,2}|被动(?:技能)?$|重击\s*未蓄力$|\p{Nd}+$)/iu;
// Public names for the actual 3217420 control/form, including inputs that
// share a skill ID with their base action or are filed under another slot.
const publicBetaDerivedNames = {
  10700210: { familyName:'生花', standardName:'重击', forms:{1:'派生重击'} },
  10700310: { familyName:'阿比快打', standardName:'重击', forms:{1:'重击第二型',2:'重击第三型'} },
  10900143: { familyName:'涌雷动之跃', standardName:'星鸣技追击', forms:{0:'星鸣技追击'} },
  11100105: { familyName:'疾风投羽', standardName:'普攻', forms:{3:'追击第1段',4:'追击第2段',5:'追击第3段'} },
  11200210: { familyName:'慈爱的惩戒', standardName:'重击', forms:{1:'派生重击',3:'派生重击'} },
  19900101: { familyName:'跃动之星', standardName:'普攻', forms:{1:'突刺'} },
  19900110: { familyName:'跃动之星', standardName:'重击', forms:{1:'派生重击'} },
  19900201: { familyName:'跃动之星', standardName:'普攻', forms:{1:'突刺'} },
  19900210: { familyName:'跃动之星', standardName:'重击', forms:{1:'派生重击'} },
};

function displayName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && !developerSkillName.test(name) ? name : null;
}

function skillPresentation(report, skillId, action, controlId, formIndex, identity = null) {
  const presentations=report.planningAdapter?.actionPresentations;
  const source=presentations?.[skillId];
  if(report.identity?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&Math.floor(skillId/100)===104001){
    const inputKind=source?.actionKind;
    const labels={1:'普攻',2:'普攻',3:'普攻',4:'普攻',5:'普攻',10:'重击',12:'星鸣技',13:'星决技',
      16:'奇波特技',21:'入场星携',26:'合击',27:'鬼手',61:'第一被动'};
    const standardName=displayName(source?.standardName)??labels[skillId%100]??'源千代技能';
    const familyName=displayName(source?.name);
    const hitLabel=resolveCnSpecialHitLabel(identity);
    if(hitLabel){
      const baseName=familyName??standardName;
      return {name:formatCnSkillNameWithHitLabel(baseName,hitLabel),variantName:hitLabel,familyName,kind:inputKind??null,standardName,hitLabel};
    }
    return {name:familyName??standardName,variantName:standardName,familyName,kind:inputKind??null,standardName};
  }
  const isPublicBeta=report.identity?.build===CN_PUBLIC_BETA_BUILD;
  const isLive35102511=isCnLive35102511Build(report.identity?.build)||report.identity?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID;
  const supportsDerivedNames=isPublicBeta||isLive35102511;
  if(supportsDerivedNames&&skillId===10900241&&[0,1,2].includes(formIndex)&&(controlId==null||controlId===10900241)){
    const name=formIndex===0?'重击突刺':'勇毅投枪';
    return {name,variantName:name,familyName:'重击',kind:'charged-attack',standardName:'重击'};
  }
  const derivedForm=supportsDerivedNames&&controlId===skillId&&Number.isSafeInteger(formIndex)?publicBetaDerivedNames[controlId]:null;
  const publicName=derivedForm?.forms[formIndex];
  if(publicName){
    const {familyName,standardName}=derivedForm;
    return {name:`${publicName} · ${familyName}`,variantName:publicName,familyName,
      kind:source?.actionKind??null,standardName};
  }
  // Full reports preserve the execution control and form even when no UI display has been projected.
  const derived=skillId===10101042&&controlId===skillId&&Number.isSafeInteger(formIndex)&&
    supportsDerivedNames?
    getCnPlanningActionPresentation(skillId,formIndex,source,
      report.identity?.sourceSnapshotId??(isLive35102511?CN_LIVE_35102511_SOURCE_ID:CN_PUBLIC_BETA_SOURCE_ID),controlId):null;
  const projected=action?.display;
  const provesOtherForm=formIndex!=null&&projected?.evidence?.formIndex!=null&&projected.evidence.formIndex!==formIndex||
    controlId!=null&&projected?.evidence?.controlId!=null&&projected.evidence.controlId!==controlId;
  const display=(provesOtherForm?null:projected)??derived?.display;
  const standardName=displayName(source?.standardName);
  const sourceName=displayName(source?.name);
  const isBaseHeavy=source?.actionKind==='charged-attack'&&skillId%100===10;
  const variantName=displayName(display?.variantName)??(isBaseHeavy&&!sourceName?standardName:null);
  const familyName=(provesOtherForm?null:displayName(action?.flavorName))??
    (derived?.display?displayName(derived.name):null)??displayName(display?.familyName)??
    (isBaseHeavy&&!sourceName?displayName(presentations?.[skillId-9]?.name):null);
  const withFamily=variantName&&familyName&&familyName!==variantName?`${variantName} · ${familyName}`:variantName;
  const fallback=sourceName??standardName??(skillId===10101042?`技能 #${skillId}`:null);
  return {name:withFamily??fallback,variantName,familyName,kind:source?.actionKind??null,standardName:variantName??standardName??null};
}

function add(map, id, value) {
  if (id == null) return;
  const bucket = map.get(id);
  if (bucket) bucket.push(value);
  else map.set(id, [value]);
}

function indexed(records, field) {
  const map = new Map();
  const positions = new WeakMap();
  for (const [i,row] of rows(records).entries()) {
    if (!row || typeof row !== 'object') continue;
    add(map, row[field], row);
    if (!positions.has(row)) positions.set(row, i);
  }
  return {map,positions};
}

const findRows = (table, id) => id == null ? empty : table?.map.get(id) ?? empty;
const findRow = (table, id) => one(findRows(table,id));
function ref(table, index, extra = {}) {
  return freeze({table,...(index == null ? {} : {index}),...extra});
}
function tableRef(index, table, row, extra) {
  return ref(table, index.tables[table]?.positions.get(row), extra);
}
const snapshotRef = (entry, extra) => ref('snapshots',entry.snapshotIndex,extra);

/** Index the immutable publication. Reusing its report and revision returns the same index. */
export function getCnHitIndex(report, reportRevision) {
  if (!report || typeof report !== 'object' || reportRevision == null) return null;
  const prior = indexes.get(report);
  if (prior?.reportRevision === reportRevision) return prior;
  const byTrack = new Map(), byTarget = new Map(), byHitKey = new Map(), byActionId = new Map();
  const snapshots = rows(report.snapshots), bySnapshotIndex = new Map(), hpEntries = [];
  for (const [snapshotIndex,snapshot] of snapshots.entries()) {
    if (!snapshot?.trackKey || !present(snapshot.hitKey)) continue;
    const entry = {snapshot,snapshotIndex};
    add(byTrack, snapshot.trackKey, entry);
    add(byTarget, key(snapshot.trackKey,snapshot.targetId), entry);
    add(byHitKey, key(snapshot.trackKey,snapshot.hitKey), entry);
    bySnapshotIndex.set(snapshotIndex,entry);
    if (snapshot.trackKey === HP) {
      hpEntries.push(entry);
      add(byActionId,key(snapshot.actionId??null),entry);
    }
  }
  const effects = report.effects ?? {}, pets = report.nativePets ?? {};
  const tables = Object.fromEntries(Object.entries({
    deltas:[report.deltas,'hitKey'], actions:[report.actions,'id'],
    mainSkillLifecycles:[report.mainSkillLifecycles,'actionId'], controlBindings:[report.controlBindings,'actionId'],
    actionCompletions:[report.actionCompletions,'actionId'], triggeredSkillGroups:[report.triggeredSkillGroups,'actionId'],
    triggeredSkillCasts:[report.triggeredSkillCasts,'actionId'], triggeredSkillFragments:[report.triggeredSkillFragments,'actionId'],
    completionStops:[report.completionStops,'actionId'], postCounterInputs:[report.postCounterInputs,'actionId'],
    interruptRequests:[report.interruptRequests,'id'], damageIdentities:[report.damageIdentities,'hitKey'],
    'damageAttribution.hits':[report.damageAttribution?.hits,'hitKey'],
    'damageAttribution.byProvider':[report.damageAttribution?.byProvider,'providerKey'],
    'enemyShields.history':[report.enemyShields?.history,'hitKey'], ordinaryCriticalHits:[report.ordinaryCriticalHits,'hitKey'],
    'timelineReview.runtimeStateCurves.enemy.points':[report.timelineReview?.runtimeStateCurves?.enemy?.points,'hitKey'],
    'effects.sourceDamageEvents':[effects.sourceDamageEvents,'hitKey'], 'effects.commonMarkHits':[effects.commonMarkHits,'hitKey'],
    'effects.sourceLightHits':[effects.sourceLightHits,'hitKey'], 'effects.commonMarks':[effects.commonMarks,'id'],
    'effects.afterDamageTriggers':[effects.afterDamageTriggers,'id'],
    'effects.sourceBuffAcquisitions':[effects.sourceBuffAcquisitions,'id'], 'effects.consumePacks':[effects.consumePacks,'id'],
    'effects.buffLifecycles':[effects.buffLifecycles,'instanceKey'],
    'effects.independentAttributeSnapshots':[effects.independentAttributeSnapshots,'id'],
    'nativePets.instances':[pets.instances,'instanceId'], 'nativePets.receipts':[pets.receipts,'nativePetCastId'],
    'nativePets.hitSources':[pets.hitSources,'hitKey'], summonedItems:[report.summonedItems,'instanceId'],
    independentSkillRequests:[report.independentSkillRequests,'instanceId'], bulletSpawns:[report.bulletSpawns,'instanceId'],
    cultivationAttributes:[report.cultivationAttributes,'actorId'], protocolAttributes:[report.protocolAttributes,'actorId'],
    gradeAttributes:[report.gradeAttributes,'actorId'],
  }).map(([name,[list,field]])=>[name,indexed(list,field)]));
  const effectsByInterval = indexed(effects.buffLifecycles,'instanceId');
  const buffBarsByInstance = indexed(report.timelineOverlays?.buffBars,'instanceId');
  const detailsByHit = indexed(Object.values(report.timelineReview?.details??{}),'hitKey');
  const names = new Map();
  const catalog=CN_PLANNING_CATALOGS.find(row=>row.dataBuild===report.identity?.build);
  for(const row of rows(catalog?.characters))names.set(`actor-${row.characterId}`,row.name);
  for(const row of rows(report.playerSwitchState?.roster)){
    if(row.actorId&&row.displayName)names.set(row.actorId,row.displayName);
  }
  for (const source of rows(report.damageAttribution?.bySource)) {
    if (source.actorId && source.name) names.set(source.actorId,source.name);
  }
  const index = freeze({report,reportRevision,tables,byTrack,byTarget,byHitKey,bySnapshotIndex,byActionId,
    hpEntries:freeze(hpEntries),effectsByInterval,buffBarsByInstance,detailsByHit,names});
  indexes.set(report,index);
  return index;
}

const currentIndex = index => index && indexes.get(index.report) === index;
const hitEntries = (index,hitKey) => index.byHitKey.get(key(HP,hitKey))??empty;

// A unique row must identify this particular snapshot, not merely share
// a hit key that is repeated on an otherwise indistinguishable HP record.
function compatible(row, entry) {
  const {snapshot:s,snapshotIndex} = entry;
  return (!has(row,'snapshotIndex')||row.snapshotIndex==null||row.snapshotIndex===snapshotIndex) &&
    ['targetId','actorId','timeMs'].every(field=>row[field] == null || s[field] == null || row[field] === s[field]) &&
    (row.actionId===undefined||s.actionId===undefined||row.actionId===s.actionId);
}
function join(index, table, entry, filter = () => true) {
  const candidates = hitEntries(index,entry.snapshot.hitKey);
  return one(findRows(index.tables[table],entry.snapshot.hitKey).filter(row=>
    filter(row) && compatible(row,entry) &&
    (candidates.length === 1 || one(candidates.filter(peer=>compatible(row,peer))) === entry)));
}

const selectionOf = (index, entry) => freeze({
  reportRevision:index.reportRevision,trackKey:HP,hitKey:entry.snapshot.hitKey,
  targetId:entry.snapshot.targetId??null,snapshotIndex:entry.snapshotIndex,
});
function resolveSelection(index, selection) {
  if (!index) return {status:'missing'};
  if (!currentIndex(index) || index.reportRevision !== selection?.reportRevision) return {status:'stale'};
  if (selection.trackKey !== HP || !present(selection.hitKey)) return {status:'missing'};
  let matches = hitEntries(index,selection.hitKey);
  if (selection.snapshotIndex != null) {
    const entry = index.bySnapshotIndex.get(selection.snapshotIndex);
    matches = matches.includes(entry) ? [entry] : empty;
  }
  matches = matches.filter(entry=>{
    const s=entry.snapshot;
    const targetId=s.targetId??join(index,'deltas',entry,row=>row.trackKey===HP)?.targetId;
    return (selection.targetId==null || targetId==null || selection.targetId===targetId) &&
      (!has(selection,'actionId') || selection.actionId===(s.actionId??null));
  });
  const actorId = selection.actorId ?? selection.characterId;
  if (actorId != null) matches = matches.filter(entry=>{
    const actual = entry.snapshot.actorId ?? join(index,'deltas',entry,row=>row.trackKey===HP)?.actorId ??
      findRow(index.tables.actions,entry.snapshot.actionId)?.actorId;
    return actual != null && (actual===actorId || actual===`actor-${actorId}`);
  });
  if (!matches.length) return {status:'missing'};
  if (matches.length>1) return {status:'ambiguous',candidates:freeze(matches.map(entry=>freeze({
    selection:selectionOf(index,entry),timeMs:entry.snapshot.timeMs??null,actionId:entry.snapshot.actionId??null,
  })))};
  return {status:matches[0].snapshot.targetId==null?'partial':'ok',entry:matches[0]};
}

function readHitBindings(index, entry) {
  const s = entry.snapshot;
  const delta = join(index,'deltas',entry,row=>row.trackKey===HP);
  const attribution = join(index,'damageAttribution.hits',entry);
  const sourceEvent = join(index,'effects.sourceDamageEvents',entry);
  const mark = join(index,'effects.commonMarkHits',entry);
  const light = join(index,'effects.sourceLightHits',entry);
  const petHit = join(index,'nativePets.hitSources',entry);
  const identity = s.sourceIdentity ?? delta?.sourceIdentity ?? petHit?.sourceIdentity ?? {};
  const identityRef = s.sourceIdentity!=null?snapshotRef(entry,{field:'sourceIdentity'}):
    delta?.sourceIdentity!=null?tableRef(index,'deltas',delta,{field:'sourceIdentity'}):
      petHit?.sourceIdentity!=null?tableRef(index,'nativePets.hitSources',petHit,{field:'sourceIdentity'}):null;
  const petCast = one(findRows(index.tables['nativePets.receipts'],identity.nativePetCastId)
    .filter(row=>row.kind==='native-pet-skill-start'));
  const pet = findRow(index.tables['nativePets.instances'],identity.nativePetInstanceId??petCast?.nativePetInstanceId);
  const summon = findRow(index.tables.summonedItems,identity.summonedItemInstanceId);
  const independent = findRow(index.tables.independentSkillRequests,identity.independentInstanceId);
  const action = findRow(index.tables.actions,s.actionId);
  const actorId = s.actorId ?? delta?.actorId ?? sourceEvent?.actorId ?? action?.actorId ?? null;
  const ownerActorId = identity.ownerActorId??pet?.ownerActorId??(petCast?.nativePetInstanceId ? petCast.actorId : null) ??
    summon?.actorId??independent?.actorId??(identity.nativePetInstanceId?null:actorId);
  const trace = rows(s.calculationTrace);
  return {s,delta,attribution,sourceEvent,mark,light,identity,identityRef,petCast,pet,summon,independent,action,
    actorId,ownerActorId,trace,classification:classifyHit(s,delta,identity,mark,light,trace),
    applied:number(delta?.delta)??number(attribution?.final)};
}

function readHit(index, entry) {
  const bindings=readHitBindings(index,entry);
  const {s,delta,attribution,sourceEvent,mark,light,identity,petCast,pet,summon,independent,action,actorId,ownerActorId,trace}=bindings;
  const review = join(index,'timelineReview.runtimeStateCurves.enemy.points',entry,row=>row.trackKey===HP);
  const life = findRow(index.tables.mainSkillLifecycles,s.actionId);
  const binding = findRow(index.tables.controlBindings,s.actionId);
  const skillId = identity.skillId ?? s.skillId ?? delta?.skillId ?? sourceEvent?.skillId ?? petCast?.skillId ?? null;
  const direct = Boolean(action && action.actorId === actorId && action.skillId === skillId && !mark &&
    !identity.causedByHitKey && !identity.acquisitionId && !pet && !summon && !independent &&
    !identity.nativePetInstanceId && !identity.summonedItemInstanceId && !identity.independentInstanceId &&
    (life && (!life.skillId||life.skillId===skillId) && (!life.actorId||life.actorId===actorId) ||
      binding?.skillId===skillId&&binding.actorId===actorId));
  const targetId = s.targetId ?? null;
  const detail = one(findRows(index.detailsByHit,s.hitKey).filter(row=>hitEntries(index,s.hitKey).length===1&&
    (row.timeMs==null||row.timeMs===s.timeMs)));
  const timeMs = number(s.timeMs);
  const crit = readCritical(index,entry,trace);
  const mismatch = number(delta?.delta)!=null && number(attribution?.final)!=null && delta.delta!==attribution.final;
  const executionEntityId = identity.executionEntityId ?? pet?.instanceId ?? summon?.instanceId ??
    independent?.instanceId ?? (!identity.nativePetInstanceId&&!identity.summonedItemInstanceId&&!identity.independentInstanceId ? actorId : null);
  const source = freeze({id:executionEntityId,actorId,ownerActorId,executionEntityId,
    attackerEntityId:identity.attackerEntityId??null,sourceEntityId:identity.sourceEntityId??null,
    kind:identity.nativePetInstanceId?'pet':identity.summonedItemInstanceId?'summon':identity.independentInstanceId?'independent':actorId?'actor':null,
    name:pet?.name??detail?.sourceName??index.names.get(actorId)??executionEntityId});
  const controlId=identity.controlId??petCast?.controlId??(direct?life?.controlId??binding?.controlId:null)??null;
  const formIndex=identity.formIndex??(direct?life?.formIndex:null)??null;
  const namedAction=action?.skillId===skillId&&action.actorId===actorId?action:null;
  const skill = freeze({id:skillId,...skillPresentation(index.report,skillId,namedAction,controlId,formIndex,identity),
    level:identity.skillLevel??petCast?.skillLevel??(direct?action.skillLevel:null),controlId,formIndex,
    levelSourceSkillId:identity.levelSourceSkillId??null,overrideRowIds:identity.overrideRowIds??empty});
  const target = freeze({id:targetId,name:detail?.targetName??(index.report.timelineReview?.enemy?.id===targetId?
    index.report.timelineReview.enemy.name:null)??targetId});
  return {...bindings,review,life,binding,direct,targetId,timeMs,detail,crit,mismatch,source,skill,target,
    position:{timeMs,runtimeSequenceIndex:s.runtimeSequenceIndex??review?.runtimeSequenceIndex,
      sourceSequencePath:s.sourceSequencePath??delta?.sourceSequencePath??mark?.sourceSequencePath??light?.sourceSequencePath??
        sourceEvent?.packetSourceSequencePath??detail?.sourceSequencePath}};
}

const identityFieldRef = (hit,field) => hit.identityRef?freeze({...hit.identityRef,field:`sourceIdentity.${field}`}):null;

function value(raw, unit, evidenceRef, availability = present(raw)?'known':'missing') {
  return freeze({raw:present(raw)?raw:null,unit,availability,evidenceRef:evidenceRef??null});
}
function line(id,label,val,{summary=null,children=empty,inputs=empty,factor=null,evidence=empty,...extra}={}) {
  return freeze({id,label,summary,value:val,children:freeze(children),inputs:freeze(inputs),evidence:freeze(evidence),
    ...(factor?{factor}:{}),...extra});
}

function readCritical(index,entry,trace) {
  const at = trace.findIndex(step=>step.name==='ordinary-critical');
  const sourceAt = trace.findIndex(step=>step.name==='source-ordinary-critical');
  const ordinary = at<0?null:trace[at];
  const context = ordinary?.stepContext;
  const breakdown = entry.snapshot.calculationBreakdown?.ordinaryCriticalDecision;
  const receipt = join(index,'ordinaryCriticalHits',entry);
  const explicit = sourceAt>=0?trace[sourceAt]:null;
  const available = Boolean(ordinary||explicit||breakdown||receipt||present(entry.snapshot.calculationBreakdown?.ordinaryCritical));
  const policy = explicit?.policy??context?.criticalPolicy??breakdown?.policy??receipt?.policy;
  const expected = present(explicit?.expectedMultiplier??breakdown?.expectedMultiplier??receipt?.expectedMultiplier)||
    policy==='expected-critical-reference';
  const sampled = present(explicit?.randomRaw??breakdown?.randomRaw??receipt?.randomRaw)||policy==='native-random-sample';
  const mode = !available?'not-applicable':expected?'expected':sampled?'seed':index.report.criticalConfiguration?.critMode??
    ['none','seed','expected'][index.report.criticalConfiguration?.mode]??'unknown';
  const evidenceRef = sourceAt>=0?snapshotRef(entry,{stepOrdinal:sourceAt}):at>=0?snapshotRef(entry,{stepOrdinal:at}):
    breakdown?snapshotRef(entry,{field:'calculationBreakdown.ordinaryCriticalDecision'}):receipt?
      tableRef(index,'ordinaryCriticalHits',receipt):null;
  const facts = [explicit?.critical,context?.critical,breakdown?.critical,receipt?.critical].filter(v=>typeof v==='boolean');
  const conflicting = mode!=='expected'&&new Set(facts).size>1;
  const critical = conflicting||mode==='expected'||!available?null:facts[0]??(mode==='none'?false:null);
  const decision = !available?'not-applicable':mode==='expected'?'expected':critical===true?'critical':
    critical===false?'non-critical':'unknown';
  return freeze({mode,decision,critical,evidenceRef,conflicting,
    seed:explicit?.seed??breakdown?.seed??receipt?.seed??null,
    randomRaw:explicit?.randomRaw??breakdown?.randomRaw??receipt?.randomRaw??null,
    chanceRaw:explicit?.chanceRaw??breakdown?.chanceRaw??receipt?.chanceRaw??null,
    criticalChance:explicit?.criticalChance??context?.effectiveCriticalChance??breakdown?.criticalChance??receipt?.criticalChance??null,
    effectiveCriticalDamage:explicit?.effectiveCriticalDamage??context?.effectiveCriticalDamage??
      breakdown?.effectiveCriticalDamage??receipt?.effectiveCriticalDamage??null,
    expectedMultiplier:explicit?.expectedMultiplier??breakdown?.expectedMultiplier??receipt?.expectedMultiplier??null,
    criticalDamageBeforeEvent:explicit?.criticalDamageBeforeEvent??breakdown?.criticalDamageBeforeEvent??receipt?.criticalDamageBeforeEvent??null,
    criticalDamageAfterEvent:explicit?.criticalDamageAfterEvent??breakdown?.criticalDamageAfterEvent??receipt?.criticalDamageAfterEvent??null,
    event25Dispatched:explicit?.event25Dispatched??breakdown?.event25Dispatched??receipt?.event25Dispatched??null,
  });
}

function comparePosition(left,right) {
  if (Number.isFinite(left?.timeMs)&&Number.isFinite(right?.timeMs)&&left.timeMs!==right.timeMs) return left.timeMs-right.timeMs;
  if (!Number.isFinite(left?.timeMs)||!Number.isFinite(right?.timeMs)) return null;
  const a=left.sourceSequencePath,b=right.sourceSequencePath;
  if (a?.length&&b?.length) {
    const n=Math.min(a.length,b.length);
    for(let i=0;i<n;i++)if(a[i]!==b[i])return Number.isFinite(a[i])&&Number.isFinite(b[i])?a[i]-b[i]:null;
    if(a.length!==b.length)return a.length-b.length;
  }
  if(Number.isFinite(left.runtimeSequenceIndex)&&Number.isFinite(right.runtimeSequenceIndex))
    return left.runtimeSequenceIndex-right.runtimeSequenceIndex;
  return null;
}

/** List settled HP records for an action or its declared derived group. */
export function listActionHits(index, actionId) {
  if (!currentIndex(index)) return empty;
  const groups = findRows(index.tables.triggeredSkillGroups,actionId);
  const group = one(groups);
  const ids = new Set([actionId??null,...rows(group?.sourceActionIds)]);
  const entries = [...ids].flatMap(id=>index.byActionId.get(key(id))??empty);
  const completion = findRow(index.tables.actionCompletions,actionId);
  const sorted = entries.map(entry=>({entry,hit:readHit(index,entry)}))
    .sort((a,b)=>(comparePosition(a.hit.position,b.hit.position)??0)||a.entry.snapshotIndex-b.entry.snapshotIndex);
  return freeze(sorted.map(({entry,hit},i)=>freeze({
    selection:selectionOf(index,entry),ordinal:i+1,timeMs:hit.timeMs,source:hit.source,skill:hit.skill,target:hit.target,
    ...hit.classification,
    actionId:hit.s.actionId??null,crit:hit.crit,applied:value(hit.applied,'hp',
      hit.delta?tableRef(index,'deltas',hit.delta):hit.attribution?tableRef(index,'damageAttribution.hits',hit.attribution):null),
    status:hit.applied==null||!hit.targetId||hit.mismatch?'partial':'ok',completion:completion??null,
  })));
}

function damageCompositionBuckets() {
  return {totalDamage:0,hitCount:0,unavailableHitCount:0,modes:new Map(),elements:new Map()};
}

function accumulateDamageComposition(group,hit,applied) {
  if(applied==null){group.unavailableHitCount++;return;}
  group.totalDamage+=applied;
  group.hitCount++;
  for(const [map,id] of [[group.modes,hit.classification.damageMode??'other'],[group.elements,hit.classification.elementKey??'unknown']]){
    const row=map.get(id);
    if(row){row.damage+=applied;row.hitCount++;}
    else map.set(id,{key:id,damage:applied,hitCount:1});
  }
}

function projectDamageCompositionBuckets(group) {
  const {totalDamage,hitCount,unavailableHitCount}=group;
  const distribution=(map,labels)=>freeze([...map.values()].sort((a,b)=>b.damage-a.damage||a.key.localeCompare(b.key))
    .map(row=>freeze({...row,label:labels[row.key],share:totalDamage>0?row.damage/totalDamage:0})));
  return freeze({totalDamage,hitCount,unavailableHitCount,
    byDamageMode:distribution(group.modes,damageModeLabels),byElement:distribution(group.elements,elementLabels)});
}

/** Applied HP damage by the owning actor, including that actor's pets and summons. */
export function projectCnDamageComposition(index,{actorId=null}={}) {
  if(!currentIndex(index))return null;
  let projected=compositions.get(index);
  if(!projected){
    const team=damageCompositionBuckets(),actors=new Map();
    for(const [snapshotIndex,snapshot] of rows(index.report.snapshots).entries()){
      if(snapshot?.trackKey!==HP)continue;
      const hit=readHitBindings(index,index.bySnapshotIndex.get(snapshotIndex)??{snapshot,snapshotIndex});
      const self=typeof hit.attribution?.selfKey==='string'?/^hero:(\d+)$/.exec(hit.attribution.selfKey):null;
      const owner=hit.ownerActorId??hit.actorId??(self?`actor-${self[1]}`:unassignedActor);
      const before=number(snapshot.before?.enemyHp?.currentValue),after=number(snapshot.after?.enemyHp?.currentValue);
      const applied=hit.applied??(before!=null&&after!=null?before-after:null);
      if(!actors.has(owner))actors.set(owner,damageCompositionBuckets());
      accumulateDamageComposition(team,hit,applied);
      accumulateDamageComposition(actors.get(owner),hit,applied);
    }
    const actorOptions=freeze([freeze({id:null,label:'全队',totalDamage:team.totalDamage}),...[...actors]
      .filter(([,group])=>group.hitCount>0)
      .sort((a,b)=>b[1].totalDamage-a[1].totalDamage||String(a[0]).localeCompare(String(b[0])))
      .map(([id,group])=>freeze({id,label:id===unassignedActor?'归属未记录':index.names.get(id)??
        String(id).replace(/^actor-(\d+)$/, '角色 #$1'),totalDamage:group.totalDamage}))]);
    const result=(id,group)=>freeze({actorId:id,scope:id==null?'team':'actor',attributionBasis:'owner-actor',
      actorOptions,...projectDamageCompositionBuckets(group)});
    projected={team:result(null,team),actors:new Map([...actors].map(([id,group])=>[id,result(id,group)])),result};
    compositions.set(index,projected);
  }
  return actorId==null?projected.team:projected.actors.get(actorId)??projected.result(actorId,damageCompositionBuckets());
}

const stepLabels = {
  'native-base-formula':'基础伤害', 'base-minimum':'基础保底', world:'世界修正',
  'unified-defense':'防御区', 'mastery-critical':'超限会心', element:'属性增减', general:'通用增减',
  mastery:'超限强度', 'hit-location':'命中部位', 'ordinary-critical':'普通暴击',
  'hp-level-pressure':'等级压制', restraint:'克制', 'post-minimum':'结算前保底',
  miscellaneous:'其他修正', break:'击破增伤', 'direct-break':'直伤击破',
  'source-zero-damage':'原生零伤害', 'native-mastery-critical-property':'超限会心属性',
};
const contextLabels = {
  stat:'基数属性',attributeId:'属性编号',baseValue:'战前基数',fullValue:'实际基数',
  attackerLevel:'攻击者等级',baseTargetDefense:'目标原防御',effectiveTargetDefense:'目标生效防御',
  basePenetration:'原比例穿透',effectivePenetration:'生效比例穿透',
  baseFlatPenetration:'原固定穿透',effectiveFlatPenetration:'生效固定穿透',
  elementCalFactor:'属性系数',baseElementUp:'原属性增幅',effectiveElementUp:'生效属性增幅',
  baseElementDown:'原属性减幅',effectiveElementDown:'生效属性减幅',
  baseDamageUp:'原通用增伤',effectiveDamageUp:'生效通用增伤',baseDamageDown:'原通用减伤',effectiveDamageDown:'生效通用减伤',
  baseMastery:'原超限强度',effectiveMastery:'生效超限强度',masteryDivisor:'强度除数',
  criticalPolicy:'暴击口径',critical:'普通暴击',criticalChance:'有效暴击率',effectiveCriticalChance:'有效暴击率',
  baseCriticalChance:'原暴击率',rawCriticalChance:'未截断暴击率',baseCriticalDamage:'原暴伤',
  effectiveCriticalDamage:'生效暴伤',baseCriticalDamageReduction:'原暴伤减免',effectiveCriticalDamageReduction:'生效暴伤减免',
  criticalDamageBeforeEvent:'事件前暴伤',criticalDamageAfterEvent:'事件后暴伤',seed:'随机种子',
  randomRaw:'本次抽样原值',chanceRaw:'概率阈值原值',restraintDelta:'克制差',
  expectedMultiplier:'期望倍率',event25Dispatched:'暴伤事件已触发',
};
const ratioFields=new Set(['basePenetration','effectivePenetration','baseElementUp','effectiveElementUp','baseElementDown','effectiveElementDown',
  'baseDamageUp','effectiveDamageUp','baseDamageDown','effectiveDamageDown','criticalChance','effectiveCriticalChance','baseCriticalChance',
  'rawCriticalChance','baseCriticalDamageReduction','effectiveCriticalDamageReduction','baseRestraintDamageRate','effectiveRestraintDamageRate',
  'baseBeRestrainedDamageRate','effectiveBeRestrainedDamageRate']);
const factorFields=new Set(['elementCalFactor','baseCriticalDamage','effectiveCriticalDamage','criticalDamageBeforeEvent',
  'criticalDamageAfterEvent','expectedMultiplier']);
const settlementSteps = new Set(['hp-settlement','source-mercy-hp-floor','recorded-impact-settlement']);
const metadataSteps = new Set(['source-ordinary-critical','source-property-tags','source-cultivation-static-attributes',
  'source-damage-property-conditions','independent-creation-attributes']);
const breakdownSteps = {nativeBaseFormula:'native-base-formula',baseMinimum:'base-minimum',world:'world',unifiedDefense:'unified-defense',
  element:'element',general:'general',mastery:'mastery',hitLocation:'hit-location',ordinaryCritical:'ordinary-critical',hpLevelPressure:'hp-level-pressure',
  restraint:'restraint',break:'break',postMinimum:'post-minimum',miscellaneous:'miscellaneous',directBreak:'direct-break'};

function readingRows(prefix, context, evidenceRef) {
  return Object.entries(context??{}).filter(([,raw])=>present(raw)&&['number','string','boolean'].includes(typeof raw)).map(([field,raw])=>
    line(`${prefix}:${field}`,contextLabels[field]??field,value(raw,ratioFields.has(field)?'ratio':factorFields.has(field)?'factor':'raw',
      freeze({...evidenceRef,field}),field==='critical'&&context.criticalPolicy==='expected-critical-reference'?'not-applicable':'known')));
}

function formatBucketInput(input) {
  const definition=propertyDisplay.properties[input.attributeId];
  const calcType=input.bucket==='dynamicPercent'?2:input.bucket==='dynamicExtra'?1:null;
  const unit=calcType===2||definition?.isRatio&&!([115,118].includes(input.attributeId))?'basis-points':
    calcType===1&&definition?.isRatio?'ratio':calcType===1&&definition?'attribute':'raw';
  const formattedValue=unit!=='raw'&&number(input.value)!=null?formatCnNativePropertyDelta({
    attributeId:input.attributeId,calculateType:calcType,valueRaw:input.value,
  }):null;
  return {unit,formattedValue};
}

function bucketRows(entry, step, ordinal) {
  return rows(step.bucketInputs).map((input,i)=>{
    const evidenceRef = snapshotRef(entry,{stepOrdinal:ordinal,inputOrdinal:i,field:'bucketInputs'});
    const {unit,formattedValue}=formatBucketInput(input);
    return line(`step:${ordinal}:input:${i}`,input.label??describeCnNativeProperty({attributeId:input.attributeId}),
      value(input.value,unit,evidenceRef),{summary:input.bucket==='dynamicPercent'?'百分比修正':input.bucket==='dynamicExtra'?'固定修正':null,
        formattedValue,
        evidence:[evidenceRef],side:input.side??null,bucket:input.bucket??null,attributeId:input.attributeId??null,
        effectId:input.effectId??null,instanceKey:input.instanceKey??null,providerKey:input.providerKey??null,origin:input.origin??null,
        sourceSkillId:input.sourceSkillId??null});
  });
}

function projectSteps(hit,entry) {
  if (!hit.trace.length) return Object.entries(breakdownSteps).flatMap(([field,name])=>{
    const recorded = hit.s.calculationBreakdown?.[field];
    const raw = typeof recorded==='object'?recorded?.value:recorded;
    if (!present(raw)) return [];
    const evidenceRef=snapshotRef(entry,{field:`calculationBreakdown.${field}`});
    return [line(name,stepLabels[name],value(raw,'damage',evidenceRef),{
      factor:value(null,'factor',evidenceRef),stepKind:name,evidence:[evidenceRef],summary:'步骤顺序未记录'})];
  });
  return hit.trace.flatMap((step,ordinal)=>{
    if (metadataSteps.has(step.name)||settlementSteps.has(step.name)) return [];
    const evidenceRef = snapshotRef(entry,{stepOrdinal:ordinal});
    const isCrit = step.name==='ordinary-critical';
    const factorSource=['base-minimum','post-minimum'].includes(step.name)?null:[
      ['factor',step.factor],['multiplier',step.multiplier],['stepContext.factor',step.stepContext?.factor],
      ['stepContext.multiplier',step.stepContext?.multiplier],
    ].find(([,raw])=>number(raw)!=null);
    const factor = factorSource?value(factorSource[1],'factor',snapshotRef(entry,{stepOrdinal:ordinal,field:factorSource[0]})):
      isCrit&&present(hit.crit.expectedMultiplier)?value(hit.crit.expectedMultiplier,'factor',hit.crit.evidenceRef):
      value(null,'factor',evidenceRef);
    const context = isCrit&&hit.crit.mode==='expected'?Object.fromEntries(Object.entries(step.stepContext??{}).filter(([k])=>k!=='critical')):
      step.stepContext;
    const inputs = bucketRows(entry,step,ordinal);
    const children = readingRows(`step:${ordinal}`,context,evidenceRef);
    if(isCrit){
      const keys=['seed','randomRaw','chanceRaw','criticalDamageBeforeEvent','criticalDamageAfterEvent','event25Dispatched'];
      children.push(...readingRows(`step:${ordinal}:decision`,Object.fromEntries(keys.map(k=>[k,hit.crit[k]])),hit.crit.evidenceRef??evidenceRef));
    }
    if(step.name==='mastery-critical'){
      const propAt=hit.trace.findIndex(row=>row.name==='native-mastery-critical-property');
      const property=hit.trace[propAt],propertyRef=snapshotRef(entry,{stepOrdinal:propAt});
      if(property)children.push(line('mastery-critical:chance','超限会心概率',value(property.value,'ratio',propertyRef)));
    }
    return [line(`step:${ordinal}`,stepLabels[step.name]??step.name,
      value(step.value,step.name==='native-mastery-critical-property'?'ratio':'damage',evidenceRef),
      {factor,inputs,children,evidence:[evidenceRef],stepKind:step.name,stepOrdinal:ordinal,
        summary:isCrit?({expected:'期望',critical:'本次暴击','non-critical':'本次非暴击'}[hit.crit.decision]??null):null})];
  });
}

const panelLabels = {
  'native-actor-base':'基础等级成长','native-completed-talent-rank':'临阶','native-talent-rune':'星赐',
  'native-hero-grade':'定弦','native-hero-favorability':'角色好感度','native-soulessence-base':'灵子基础',
  'native-soulessence-entry':'灵子词条','native-equipment-static':'装备属性',
  'native-pet-favorability-return':'奇波好感返还','native-home-totems':'家园图腾',
};

function basisOf(index,hit) {
  const attributeSnapshotStep=hit.trace.find(row=>row.name==='independent-creation-attributes');
  const creation=findRow(index.tables['effects.independentAttributeSnapshots'],attributeSnapshotStep?.snapshotId) ??
    hit.summon?.attributeSnapshot??hit.independent?.attributeSnapshot;
  if (creation) return {creation,panel:null};
  if (!hit.actorId || hit.source.kind!=='actor' || hit.source.executionEntityId!==hit.actorId) return {};
  const table=findRow(index.tables.cultivationAttributes,hit.actorId)?'cultivationAttributes':'protocolAttributes';
  return {panel:findRow(index.tables[table],hit.actorId),table};
}

function panelContributions(panel, attributeId, panelRef) {
  const wanted = new Set([attributeId,attributeId+1000,attributeId+2000]);
  const read = (attributes,label,path,summary=null)=>rows(attributes).flatMap((a,i)=>{
    if(!wanted.has(a.id)||!present(a.value)||a.value===0)return [];
    const evidenceRef=freeze({...panelRef,path:[...path,'attributes',i]});
    const bucket=a.id===attributeId?'基础':a.id===attributeId+1000?'百分比':'固定额外';
    return [line(key(path,i),label,value(a.value,bucket==='百分比'?'basis-points':'attribute',evidenceRef),
      {summary:summary??bucket,evidence:[evidenceRef],attributeId:a.id})];
  });
  const equipment=panel.loadout?.equipment;
  const lines=rows(panel.components).flatMap((component,i)=>{
    if(component.kind==='native-equipment-static'&&equipment?.items?.length)return [];
    return read(component.attributes,panelLabels[component.kind]??'已编译属性来源',['components',i]);
  });
  for(const [section,label] of [['items','装备属性'],['mergedSkillEntries','装备星级词条'],['setActivations','装备套装']]){
    for(const [i,item] of rows(equipment?.[section]).entries())lines.push(...read(item.attributes,item.item?.displayName??label,
      ['loadout','equipment',section,i]));
  }
  if (!lines.length) {
    for(const [i,event] of rows(panel.journal).entries()){
      if(!wanted.has(event.attributeId)||!present(event.rawValue)||event.rawValue===0)continue;
      const evidenceRef=freeze({...panelRef,path:['journal',i]});
      lines.push(line(`module:${i}`,'已记录属性模块',value(event.rawValue,'raw',evidenceRef),
        {summary:event.moduleType!=null?`模块 ${event.moduleType}`:null,evidence:[evidenceRef]}));
    }
  }
  return lines;
}

function groupPanelContributions(parts) {
  const groups=new Map();
  for(const part of parts){
    const path=part.value.evidenceRef.path;
    const component=path[0]==='components'?part.label:part.id;
    add(groups,key(component,part.attributeId),part);
  }
  return [...groups].map(([id,rows])=>{
    const first=rows[0];
    if(rows.length===1)return first;
    const refs=rows.flatMap(row=>row.evidence);
    return line(id,first.label,value(rows.reduce((sum,row)=>sum+row.value.raw,0),first.value.unit,first.value.evidenceRef),
      {summary:first.summary,children:rows,evidence:refs,attributeId:first.attributeId});
  });
}

function projectBase(index,hit,entry) {
  const formulaIndex=hit.trace.findIndex(step=>step.name==='native-base-formula');
  const minimumIndex=hit.trace.findIndex(step=>step.name==='base-minimum');
  const basisIndex=formulaIndex>=0?formulaIndex:minimumIndex>=0?minimumIndex:hit.trace.findIndex(step=>step.name==='source-zero-damage');
  const basis=hit.trace[basisIndex], ctx=basis?.stepContext;
  const evidenceRef=basis?snapshotRef(entry,{stepOrdinal:basisIndex}):snapshotRef(entry);
  const output=[];
  if(ctx?.attributeId!=null){
    const {panel,table,creation}=basisOf(index,hit);
    const panelValues=rows(panel?.attributes);
    const found=one(panelValues.filter(row=>row.id===ctx.attributeId));
    const children=[];
    if (found) {
      const panelRef=tableRef(index,table,panel,{field:'attributes',attributeIndex:panelValues.indexOf(found)});
      const inputs=groupPanelContributions(panelContributions(panel,ctx.attributeId,panelRef));
      children.push(line('panel','面板',value(found.effectiveValue,'attribute',panelRef),{inputs,
        summary:inputs.length?null:'面板组成未记录',evidence:[panelRef],children:[
          line('panel:base','基础',value(found.baseValue,'attribute',panelRef)),
          line('panel:percent','百分比',value(found.percent,'ratio',panelRef)),
          line('panel:extra','固定额外',value(found.extraValue,'attribute',panelRef)),
        ]}));
    } else if (creation) {
      const snapshotId=creation.id??creation.instanceId??null;
      children.push(line('creation-panel','创建时属性快照',value(snapshotId,'text',evidenceRef),{evidence:[evidenceRef]}));
    } else if (present(ctx.baseValue)) {
      children.push(line('panel','锁定面板',value(ctx.baseValue,'attribute',evidenceRef),{summary:'组成未记录'}));
    }
    const inputs=bucketRows(entry,basis,basisIndex);
    if(inputs.length)children.push(line('battle-basis','战时变动',value(ctx.fullValue,'attribute',evidenceRef),{inputs,
      children:[...readingRows('battle-basis',ctx,evidenceRef)],evidence:[evidenceRef]}));
    output.push(line('actual-basis',describeCnNativeProperty({attributeId:ctx.attributeId,calculateType:1}),
      value(ctx.fullValue,'attribute',evidenceRef),{children,evidence:[evidenceRef]}));
  }

  const multiplier=basis?.skillMultiplierRatio??basis?.skillMultiplier??ctx?.skillMultiplier;
  const ratioBps=hit.mark?.attackRatioBasisPoints??hit.identity.attackRatioBasisPoints;
  const nativeMultiplierField=basis?.skillMultiplierAvailability==='not-applicable'?'skillMultiplierAvailability':
    basis?.skillMultiplierBasisPoints!=null?'skillMultiplierBasisPoints':basis?.skillMultiplierRatio!=null?'skillMultiplierRatio':null;
  const multiplierRef=nativeMultiplierField?freeze({...evidenceRef,field:nativeMultiplierField}):multiplier!=null?
    freeze({...evidenceRef,field:basis?.skillMultiplier!=null?'skillMultiplier':'stepContext.skillMultiplier'}):present(ratioBps)?
    hit.mark?.attackRatioBasisPoints!=null?tableRef(index,'effects.commonMarkHits',hit.mark,{field:'attackRatioBasisPoints'}):
      identityFieldRef(hit,'attackRatioBasisPoints'):evidenceRef;
  const metadata = [
    ['skillLevel','技能等级',hit.skill.level,hit.identity.skillLevel!=null?identityFieldRef(hit,'skillLevel'):
      hit.petCast?.skillLevel!=null?tableRef(index,'nativePets.receipts',hit.petCast,{field:'skillLevel'}):
        hit.direct?tableRef(index,'actions',hit.action,{field:'skillLevel'}):null],
    ['levelSourceSkillId','等级来源技能',hit.skill.levelSourceSkillId,identityFieldRef(hit,'levelSourceSkillId')],
    ['overrideRowIds','覆盖行',hit.skill.overrideRowIds.length?hit.skill.overrideRowIds.join('、'):null,identityFieldRef(hit,'overrideRowIds')],
    ['formulaId','公式编号',basis?.formulaId??hit.s.calculationBreakdown?.nativeBaseFormula?.formulaId],
    ['elementId','命中叶',hit.s.elementId??hit.identity.elementConfigId,hit.s.elementId!=null?
      snapshotRef(entry,{field:'elementId'}):identityFieldRef(hit,'elementConfigId')],
  ].filter(([, ,raw])=>present(raw)).map(([id,label,raw,proof])=>line(id,label,value(raw,'raw',proof??evidenceRef)));
  const notApplicable=basis?.skillMultiplierAvailability==='not-applicable';
  const multiplierRaw=notApplicable?null:basis?.skillMultiplierBasisPoints??multiplier??ratioBps;
  const multiplierUnit=!notApplicable&&(basis?.skillMultiplierBasisPoints!=null||multiplier==null&&ratioBps!=null)?'basis-points':'ratio';
  const multiplierReasons={'fixed-damage':'公式为固定值','zero-damage':'原生零伤害分支','nonlinear-formula':'公式无单一线性倍率'};
  const base = basis?.value??hit.s.calculationBreakdown?.nativeBaseFormula?.value??hit.s.calculationBreakdown?.baseMinimum;
  if(basis||metadata.length||present(ratioBps)||present(base))output.push(line('skill-multiplier','技能倍率',
    value(multiplierRaw,multiplierUnit,multiplierRef,notApplicable?'not-applicable':undefined),
    {children:metadata,evidence:multiplierRef?[multiplierRef]:[],summary:multiplierReasons[basis?.skillMultiplierReason]??null}));
  if(present(base))output.push(line('base-damage',formulaIndex>=0||hit.s.calculationBreakdown?.nativeBaseFormula?
    '基础伤害':'基础伤害（保底后）',value(base,'damage',evidenceRef),{evidence:[evidenceRef]}));
  if(formulaIndex>=0&&minimumIndex>=0){
    const minimumRef=snapshotRef(entry,{stepOrdinal:minimumIndex});
    output.push(line('base-minimum','基础保底',value(hit.trace[minimumIndex].value,'damage',minimumRef),{evidence:[minimumRef]}));
  }
  return freeze(output);
}

function lethalStatus(index,entry,hit) {
  const fixed=index.report.fixedBossMetrics;
  const tables=fixed?.multiBarKill?[['multiBarKill',fixed.multiBarKill]]:[['singleBarKill',fixed?.singleBarKill]];
  for(const [table,section] of tables){
    const lethal=section?.firstLethal, proof=index.bySnapshotIndex.get(lethal?.snapshotIndex)?.snapshot;
    if(!lethal||!proof||proof.trackKey!==HP||proof.hitKey!==lethal.hitKey||proof.targetId!==hit.targetId||
      !present(hit.targetId)||lethal.targetId!==hit.targetId||proof.timeMs!==lethal.timeMs||
      proof.before?.enemyHp?.currentValue!==lethal.beforeHp||!(lethal.beforeHp>0)||proof.after?.enemyHp?.currentValue!==0||
      lethal.afterHp!=null&&lethal.afterHp!==0)continue;
    const evidenceRef=ref(`fixedBossMetrics.${table}.firstLethal`,null,{snapshotIndex:lethal.snapshotIndex});
    if(entry.snapshotIndex===lethal.snapshotIndex)return {kind:'first-lethal',evidenceRef};
    const bar=hit.s.before?.enemyHpBar?.index, sourceBar=proof.before?.enemyHpBar?.index;
    if(bar!=null&&sourceBar!=null&&bar!==sourceBar)continue;
    const elapsedAfter=hit.timeMs>lethal.timeMs;
    const seqAfter=hit.timeMs===lethal.timeMs&&Number.isFinite(hit.position.runtimeSequenceIndex)&&
      Number.isFinite(lethal.runtimeSequenceIndex)&&hit.position.runtimeSequenceIndex>lethal.runtimeSequenceIndex;
    if((elapsedAfter||seqAfter)&&hit.applied===0&&hit.s.before?.enemyHp?.currentValue===0)
      return {kind:'post-kill',evidenceRef};
  }
  return null;
}

function readShieldBalances(shield) {
  if(!Array.isArray(shield?.before)||!Array.isArray(shield?.after))return {
    before:number(shield?.before)??number(shield?.remainingBefore),
    after:number(shield?.after)??number(shield?.remainingAfter),
  };
  const previous=new Map(shield.before.map(row=>[row?.id,number(row?.remaining)]));
  const current=new Map(shield.after.map(row=>[row?.id,number(row?.remaining)]));
  if(previous.size!==shield.before.length||current.size!==shield.after.length||previous.size!==current.size)
    return {before:null,after:null};
  let before=0,after=0;
  for(const [id,left] of previous){
    const right=current.get(id);
    if(id==null||left==null||left<0||right==null||right<0||right>left)return {before:null,after:null};
    // Count charges and HP never change in the same settlement pass.
    if(left>right){before+=left;after+=right;}
  }
  return before>0?{before,after}:{before:null,after:null};
}

function projectSettlement(index,hit,entry,warnings) {
  const out=[];
  const shield=join(index,'enemyShields.history',entry);
  const shieldRef=shield?tableRef(index,'enemyShields.history',shield):null;
  const stepRef = i=>i<0?null:snapshotRef(entry,{stepOrdinal:i});
  const hpAt = hit.trace.findIndex(row=>row.name==='hp-settlement');
  const hp = hit.trace[hpAt];
  const floorAt=hit.trace.findIndex(row=>row.name==='source-mercy-hp-floor'), floor=hit.trace[floorAt];
  const recordAt=hit.trace.findIndex(row=>row.name==='recorded-impact-settlement'), recorded=hit.trace[recordAt];
  const hpRef=stepRef(hpAt), floorRef=stepRef(floorAt), recordRef=stepRef(recordAt);
  const before=number(hit.s.before?.enemyHp?.currentValue), after=number(hit.s.after?.enemyHp?.currentValue);
  const lethal=lethalStatus(index,entry,hit);
  const incoming=number(shield?.requestedDamage)??number(hp?.damageBeforeAbsorption)??number(recorded?.generatedBeforeShield);
  const remaining=number(shield?.remainingDamage);
  const absorbed=number(hp?.shieldAbsorbed)??(incoming!=null&&remaining!=null?incoming-remaining:null);
  const shieldConflict=shield&&hp&&(present(shield.requestedDamage)&&present(hp.damageBeforeAbsorption)&&shield.requestedDamage!==hp.damageBeforeAbsorption||
    remaining!=null&&incoming!=null&&present(hp.shieldAbsorbed)&&incoming-remaining!==hp.shieldAbsorbed);
  const shieldProof=shieldRef??hpRef;
  if (shieldConflict)warnings.add('护盾历史与命中结算记录不一致');
  const state = lethal?.kind??(shield?.countShieldBlocked?'count-shield':
    !shieldConflict&&absorbed>0?(remaining===0||hit.applied===0?'shield-absorbed':'partial-shield'):null);
  if (incoming!=null)out.push(line('before-shield','盾前整数',value(incoming,'hp',shieldProof??recordRef,
    shieldConflict?'unverified':'known')));
  if (shield?.countShieldBlocked||absorbed>0){
    const {before:shieldBefore,after:shieldAfter}=readShieldBalances(shield);
    const summary=shieldBefore!=null&&shieldAfter!=null?
      `${shield.countShieldBlocked?'次数盾':'护盾'} ${formatHp.format(shieldBefore)} → ${formatHp.format(shieldAfter)}`:null;
    out.push(line('shield-absorbed',shield?.countShieldBlocked?'次数盾阻挡':'护盾吸收',
      value(shield?.countShieldBlocked?true:absorbed,shield?.countShieldBlocked?'boolean':'hp',shieldProof,shieldConflict?'unverified':'known'),
      {before:shieldBefore,after:shieldAfter,shieldBefore,shieldAfter,summary,evidence:[shieldProof]}));
  }
  if (remaining!=null&&(lethal?.kind!=='post-kill'||absorbed>0||shield?.countShieldBlocked))
    out.push(line('after-shield','过盾剩余',value(remaining,'hp',shieldRef,shieldConflict?'unverified':'known')));
  if (floor)out.push(line('hp-floor','保留目标生命',value(floor.value,'hp',floorRef),
    {children:[line('floor-before','结算前生命',value(floor.hpBefore,'hp',floorRef))],evidence:[floorRef]}));
  if (before!=null&&after!=null)out.push(line('target-hp',lethal?.kind==='first-lethal'?'击杀 · 扣除剩余生命':
    lethal?.kind==='post-kill'?'击杀后实扣为 0':'目标生命',value(after,'hp',lethal?.evidenceRef??snapshotRef(entry,{field:'after.enemyHp'})),
    {before:value(before,'hp',snapshotRef(entry,{field:'before.enemyHp'})),settlementKind:lethal?.kind??null}));
  if (recorded)out.push(line('recorded-reference','计算参考实扣',value(recorded.calculatedAppliedDamage,'hp',recordRef),
    {summary:'服务器实扣另列',evidence:[recordRef]}));
  out.push(line('applied','本击实扣',value(hit.applied,'hp',hit.delta?tableRef(index,'deltas',hit.delta):
    hit.attribution?tableRef(index,'damageAttribution.hits',hit.attribution):null, hit.mismatch?'unverified':undefined)));
  return {settlement:freeze(out),settlementKind:state};
}

/** Return the ledger for one original HP snapshot, or a resolution status. */
export function projectHitDetail(index, selection) {
  const located=resolveSelection(index,selection);
  if(!located.entry)return freeze({status:located.status,selection,...(located.candidates?{candidates:located.candidates}:{}),
    context:null,result:null,baseRows:empty,steps:empty,settlement:empty,attribution:null,evidence:empty,warnings:empty});
  const {entry}=located,hit=readHit(index,entry),warnings=new Set();
  if(located.status==='partial')warnings.add('命中目标未记录');
  if(!hit.trace.length)warnings.add('没有记录本击的计算步骤顺序');
  if(hit.applied==null)warnings.add('本击实扣未记录或关联不唯一');
  if(hit.mismatch)warnings.add('结算记录不一致');
  if(hit.crit.conflicting)warnings.add('普通暴击决策记录不一致');
  if(!hit.attribution)warnings.add('归属记录未找到或关联不唯一');
  const appliedRef=hit.delta?tableRef(index,'deltas',hit.delta):hit.attribution?tableRef(index,'damageAttribution.hits',hit.attribution):null;
  const applied=value(hit.applied,'hp',appliedRef,hit.mismatch?'unverified':undefined);
  const attributionRef=hit.attribution?tableRef(index,'damageAttribution.hits',hit.attribution):null;
  const attribution=hit.attribution?freeze({
    selfKey:hit.attribution.selfKey??null,self:hit.attribution.self??null,ext:rows(hit.attribution.ext),final:hit.attribution.final??null,
    availability:hit.mismatch?'unverified':'known',canTotal:!hit.mismatch,evidenceRef:attributionRef,
    selfValue:value(hit.attribution.self,'hp',attributionRef,hit.mismatch?'unverified':undefined),
    extRows:freeze(rows(hit.attribution.ext).map((row,i)=>freeze({...row,
      amount:value(row.value,'hp',freeze({...attributionRef,inputOrdinal:i,field:'ext'}),hit.mismatch?'unverified':undefined),
    }))),
  }):null;
  const {settlement,settlementKind}=projectSettlement(index,hit,entry,warnings);
  const critEvidence=hit.crit.evidenceRef;
  const comparisonValue=side=>hit.crit.decision===side&&!hit.mismatch?applied:
    value(null,'hp',critEvidence,hit.crit.decision==='not-applicable'?'not-applicable':'missing');
  const result=freeze({applied,delta:value(hit.delta?.delta,'hp',hit.delta?tableRef(index,'deltas',hit.delta):null),
    attributionFinal:value(hit.attribution?.final,'hp',attributionRef),critMode:hit.crit.mode,decision:hit.crit.decision,
    crit:hit.crit,comparison:freeze({critical:comparisonValue('critical'),nonCritical:comparisonValue('non-critical')}),settlementKind});
  const context=freeze({target:hit.target,source:hit.source,actorId:hit.actorId,ownerActorId:hit.source.ownerActorId,
    executionEntityId:hit.source.executionEntityId,actionId:hit.s.actionId??null,associatedAction:hit.action??null,
    skill:hit.skill,skillId:hit.skill.id,formIndex:hit.skill.formIndex,variantName:hit.skill.variantName,
    familyName:hit.skill.familyName,elementId:hit.s.elementId??hit.identity.elementConfigId??null,
    sourceIdentity:hit.identity,element:hit.classification.elementKey,...hit.classification,
    damageType:hit.identity.damageType??hit.mark?.damageType??null,
    timeMs:hit.timeMs,frame:hit.timeMs==null?null:msToFrame(hit.timeMs),snapshotIndex:entry.snapshotIndex,
    runtimeSequenceIndex:hit.position.runtimeSequenceIndex??null,
  });
  const identityProof=join(index,'damageIdentities',entry);
  const evidence=freeze([snapshotRef(entry),appliedRef,attributionRef,hit.identityRef,
    ...(hit.sourceEvent?[tableRef(index,'effects.sourceDamageEvents',hit.sourceEvent)]:[]),
    ...(hit.mark?[tableRef(index,'effects.commonMarkHits',hit.mark)]:[]),
    ...(hit.light?[tableRef(index,'effects.sourceLightHits',hit.light)]:[]),
    ...hit.trace.flatMap((step,stepOrdinal)=>metadataSteps.has(step.name)?[snapshotRef(entry,{stepOrdinal,name:step.name})]:[]),
    ...(identityProof?[tableRef(index,'damageIdentities',identityProof)]:[]),
  ].filter(Boolean));
  return freeze({status:warnings.size?'partial':located.status,selection:selectionOf(index,entry),context,result,
    baseRows:projectBase(index,hit,entry),steps:freeze(projectSteps(hit,entry)),settlement,attribution,evidence,warnings:freeze([...warnings])});
}

const effectPosition = row => ({timeMs:row.timeMs,sourceSequencePath:row.sourceSequencePath,runtimeSequenceIndex:row.runtimeSequenceIndex});

function buffLocatorId(index,row) {
  const fallback=row.instanceId;
  const segments=findRows(index.buffBarsByInstance,fallback);
  if(segments.length<2||!segments.every(bar=>Number.isSafeInteger(bar.sourceSegmentIndex))||
    !row.targetId||!row.effectId||!row.sourceActorId||!row.sourceIdentity?.asset||!Number.isFinite(row.timeMs))return fallback;
  const bar=one(segments.filter(bar=>bar.targetId===row.targetId&&bar.effectId===row.effectId&&
    bar.startMs<=row.timeMs&&row.timeMs<bar.endMs));
  if(!bar?.id||bar.sourceActorId!==row.sourceActorId||segments.some(peer=>peer!==bar&&peer.id===bar.id))return fallback;

  const anchor=one(findRows(index.effectsByInterval,fallback).filter(event=>
    event.timeMs===bar.startMs&&event.targetId===row.targetId&&event.effectId===row.effectId&&
    event.actionId===bar.actionId&&event.sourceActorId===bar.sourceActorId&&
    event.sourceIdentity?.asset===row.sourceIdentity.asset&&['apply','refresh'].includes(event.operation)));
  const action=findRow(index.tables.actions,row.actionId);
  const anchorAction=findRow(index.tables.actions,anchor?.actionId);
  if(!anchor||!action||!anchorAction||action.actorId!==bar.sourceActorId||anchorAction.actorId!==bar.sourceActorId||
    action.skillId!==bar.sourceSkillId||anchorAction.skillId!==bar.sourceSkillId)return fallback;

  // A refresh from the same caster and skill may sit inside a continuous segment.
  return anchor===row||row.operation==='refresh'&&row.timeMs>bar.startMs&&bar.refreshTimesMs?.includes(row.timeMs)
    ?bar.id:fallback;
}
function latestStrict(rows, cutoff) {
  let latest=null;
  for(const row of rows){
    const position=effectPosition(row);
    const order=comparePosition(position,cutoff);
    if(order==null&&position.timeMs===cutoff.timeMs)return null;
    if(!(order<0)||order==null)continue;
    if(latest){
      const compare=comparePosition(position,effectPosition(latest));
      if(compare==null||compare===0)return null;
      if(compare<0)continue;
    }
    latest=row;
  }
  return latest;
}

function boundEffect(index,hit,input,cutoff,creation) {
  const targetId=input.targetId??(input.side==='target'?hit.targetId:
    input.side==='attacker'?creation?.actorId??hit.source.attackerEntityId??hit.source.executionEntityId:null);
  if(!input.instanceKey||!input.effectId||!targetId)return null;
  const candidates=findRows(index.tables['effects.buffLifecycles'],input.instanceKey).filter(row=>
    row.targetId===targetId && row.effectId===input.effectId && (!input.instanceId||input.instanceId===row.instanceId));
  const explicit=input.effectEventId??input.eventId;
  const state=explicit==null?latestStrict(candidates,cutoff):one(candidates.filter(row=>row.eventId===explicit));
  if(!state||state.appliedToCalculators===false||['remove','expiry'].includes(state.operation)||
    !(state.stackAfter==null||state.stackAfter>0))return null;
  const order=comparePosition(effectPosition(state),cutoff);
  if(order>0||explicit==null&&(order==null||order===0))return null;
  if(explicit!=null&&candidates.some(row=>row.instanceId===state.instanceId&&
    ['remove','expiry'].includes(row.operation)&&!(comparePosition(effectPosition(row),cutoff)>0)))return null;
  return state;
}

function mergeCutoffs(left,right) {
  if(!left?.length)return right;
  if(!right.length||left[0].timeMs<right[0].timeMs)return left;
  if(right[0].timeMs<left[0].timeMs)return right;
  // Equal milliseconds can carry different ordering evidence. Retain both bounds.
  return [...new Set([...left,...right])];
}

const asCutoff = position => Number.isFinite(position?.timeMs)?[position]:empty;
const beforeCutoffs = (position,cutoffs,strict) => (!strict||cutoffs.length>0)&&cutoffs.every(cutoff=>{
  const order=comparePosition(position,cutoff);
  return strict?order!=null&&order<0:!(order>0);
});
const sourceTimingWarning='来源事件发生在读取之后或时序不可比';

function pruneUnprovenPaths(rootId,nodes,edges,outgoing,positions,strictEdges,warnings) {
  const incomingCount=new Map();
  for(const {to} of edges.values())incomingCount.set(to,(incomingCount.get(to)??0)+1);
  const cutoffs=new Map([[rootId,empty]]),ready=[rootId];
  // Visit after all incoming paths, so a shared node cannot expose a later read to an earlier one.
  for(let i=0;i<ready.length;i++){
    const from=ready[i],inherited=cutoffs.get(from);
    const cutoff=inherited&&mergeCutoffs(inherited,asCutoff(positions.get(from)));
    const kept=[];
    for(const edge of outgoing.get(from)??empty){
      const {to,relation}=edge;
      if(cutoff&&beforeCutoffs(positions.get(to),cutoff,strictEdges.has(edge))){
        cutoffs.set(to,mergeCutoffs(cutoffs.get(to),cutoff));
        kept.push(edge);
      }else{
        if(cutoff)warnings.add(sourceTimingWarning);
        edges.delete(key(from,to,relation));
      }
      const remaining=incomingCount.get(to)-1;
      incomingCount.set(to,remaining);
      if(remaining===0)ready.push(to);
    }
    outgoing.set(from,kept);
    if(!cutoff)nodes.delete(from);
  }
}

function makeGraph(index,rootEntry) {
  const nodes=new Map(),edges=new Map(),outgoing=new Map(),parents=new Map(),warnings=new Set(),queue=[];
  const positions=new Map(),strictEdges=new Set();
  const version=index.reportRevision;
  const hitCache=new Map();
  const getHit=entry=>{
    if(!hitCache.has(entry))hitCache.set(entry,readHit(index,entry));
    return hitCache.get(entry);
  };
  const wrap=(kind,identity,title,recordRef,fields,position,expand,locator,subtitle=null)=>{
    const timeMs=number(position?.timeMs);
    const timeLabel=kind==='staticSource'||kind==='modifier'?
      timeMs==null?'时刻未记录':`${kind==='staticSource'?'创建':'读取'} ${(timeMs/1000).toFixed(3)}s`:null;
    const node=freeze({id:key(version,kind,identity),kind,title,subtitle,timeMs,timeLabel,recordRef,
      fields:freeze(fields??{}),evidence:recordRef?freeze([recordRef]):empty,...(locator?{locator:freeze(locator)}:{})});
    return {node,position,expand};
  };
  const locator=(kind,id,timeMs)=>({reportRevision:version,kind,id,timeMs});
  const entity=(id,pet)=>{
    if(!present(id))return null;
    const evidenceRef=pet?tableRef(index,'nativePets.instances',pet):null;
    return wrap('entity',id,pet?.name??index.names.get(id)??String(id),evidenceRef,{entityId:id,petId:pet?.petId??null},null,
      pet?.ownerActorId?offer=>offer(entity(pet.ownerActorId),'ownedBy',evidenceRef):null);
  };
  const cast = (id,action)=>{
    if(!action||!present(id))return null;
    const life=findRow(index.tables.mainSkillLifecycles,id),binding=findRow(index.tables.controlBindings,id);
    if(!life&&!binding)return null;
    const evidenceRef=life?tableRef(index,'mainSkillLifecycles',life):tableRef(index,'controlBindings',binding);
    const triggered=findRow(index.tables.triggeredSkillCasts,id);
    const trigger=triggered??findRow(index.tables.triggeredSkillFragments,id);
    const request=trigger?.requestId==null?null:findRow(index.tables.interruptRequests,trigger.requestId);
    const stop=one(findRows(index.tables.completionStops,id).filter(row=>row.timeMs===action.startMs));
    const counter=one(findRows(index.tables.postCounterInputs,id).filter(row=>row.timeMs===action.startMs));
    const sources=[
      [triggered?'triggeredSkillCasts':'triggeredSkillFragments',trigger,trigger?.triggerActionId??trigger?.sourceActionId??trigger?.sourceInputActionId],
      ['interruptRequests',request,request?.sourceActionId],
      ['completionStops',stop,stop?.sourceActionId],
      ['postCounterInputs',counter,counter?.sourceActionId],
    ].filter(([,row,parentId])=>row&&parentId!=null);
    const controlId=life?.controlId??binding?.controlId??null,formIndex=life?.formIndex??null;
    const {name,variantName,familyName}=skillPresentation(index.report,action.skillId,action,controlId,formIndex);
    return wrap('cast',id,name??`施放 #${action.skillId}`,evidenceRef,{actorId:action.actorId,skillId:action.skillId,
      formIndex,controlId,actionId:id,variantName,familyName},
    {timeMs:action.startMs,sourceSequencePath:life?.startSourceSequencePath},offer=>{
      offer(entity(action.actorId),'runtimeSource',evidenceRef);
      const parents=new Set(sources.map(([, ,parentId])=>parentId));
      if(parents.size>1)warnings.add('来源施放外键不一致');
      if(parents.size!==1)return;
      const [parentId]=parents;
      const origin=findRow(index.tables.actions,parentId);
      if(origin)offer(cast(parentId,origin),'originCast',sources.map(([table,row])=>tableRef(index,table,row)));
    },locator('action',id,action.startMs),variantName?familyName:null);
  };
  const heroAction=(row)=>{
    if(!row)return null;
    const evidenceRef=tableRef(index,'actions',row);
    const life=findRow(index.tables.mainSkillLifecycles,row.id),binding=findRow(index.tables.controlBindings,row.id);
    const {name,variantName,familyName}=skillPresentation(index.report,row.skillId,row,life?.controlId??binding?.controlId,life?.formIndex);
    return wrap('action',row.id,name??`动作 ${row.id}`,
      evidenceRef,{actionId:row.id,actorId:row.actorId,skillId:row.skillId,variantName,familyName},{timeMs:row.startMs},
      offer=>offer(cast(row.id,row),'originCast',evidenceRef),locator('action',row.id,row.startMs),variantName?familyName:null);
  };
  const exactCause=(hitKey,targetId)=>{
    const byTarget=hitEntries(index,hitKey).filter(({snapshot})=>!targetId||snapshot.targetId===targetId);
    const entry=one(byTarget);
    if(!entry&&present(hitKey))warnings.add('触发命中未找到或关联不唯一');
    return entry?rootNode(entry):null;
  };
  const petCastNode=(row,pet)=>{
    if(!row)return null;
    const evidenceRef=tableRef(index,'nativePets.receipts',row);
    return wrap('cast',row.nativePetCastId,pet?.name?`${pet.name}施放`:`奇波施放 #${row.skillId}`,evidenceRef,
      {skillId:row.skillId,controlId:row.controlId,nativePetInstanceId:row.nativePetInstanceId},effectPosition(row),offer=>{
        offer(entity(row.nativePetInstanceId,pet),'runtimeSource',evidenceRef);
        const origin=findRow(index.tables.actions,row.heroSourceActionId);
        if(origin)offer(cast(origin.id,origin),'originCast',evidenceRef);
      });
  };
  const instance=(row,kind,table)=>{
    if(!row)return null;
    const evidenceRef=tableRef(index,table,row);
    const entityId=row.instanceId;
    return wrap(kind,entityId,kind==='summon'?`召唤物 #${row.unitId??row.skillId}`:`独立实例 #${row.skillId}`,evidenceRef,
      {instanceId:entityId,skillId:row.skillId,actorId:row.actorId,createdAtMs:row.timeMs,
        attributeSnapshotId:row.attributeSnapshot?.id??null},effectPosition(row),offer=>{
        const origin=findRow(index.tables.actions,row.actionId);
        if(origin&&(!row.actorId||origin.actorId===row.actorId))offer(cast(origin.id,origin),'spawnedBy',evidenceRef);
        offer(entity(row.actorId),'ownedBy',evidenceRef);
      });
  };
  const bullet=(row)=>{
    if(!row)return null;
    if(row.birthTimePending)return null;
    const evidenceRef=tableRef(index,'bulletSpawns',row);
    return wrap('bullet',row.instanceId,`弹体 #${row.bulletId}`,evidenceRef,{instanceId:row.instanceId,bulletId:row.bulletId,
      parentBulletInstanceId:row.parentBulletInstanceId??null,actionId:row.actionId},
    {timeMs:row.bornTimeMs??row.requestTimeMs,sourceSequencePath:row.sourceSequencePath,runtimeSequenceIndex:row.runtimeSequenceIndex},offer=>{
      if(row.parentBulletInstanceId){
        const parent=findRow(index.tables.bulletSpawns,row.parentBulletInstanceId);
        if(!parent)warnings.add('父弹体实例未记录或关联不唯一');
        offer(bullet(parent),'bulletFrom',evidenceRef);
      }
      const action=findRow(index.tables.actions,row.actionId);
      if(action&&(!row.actorId||row.actorId===action.actorId))offer(cast(action.id,action),'spawnedBy',evidenceRef);
    });
  };
  const acquisition=(row,table)=>{
    if(!row)return null;
    const evidenceRef=tableRef(index,table,row);
    return wrap('mark',key(table,row.id),row.element?`${row.element}印记取得`:'已记录取得',evidenceRef,
      {acquisitionId:row.id,actorId:row.actorId,actionId:row.actionId,element:row.element,amount:row.amount},effectPosition(row),offer=>{
        const action=findRow(index.tables.actions,row.actionId);
        if(action&&(!row.actorId||row.actorId===action.actorId))offer(cast(action.id,action),'originCast',evidenceRef);
      });
  };
  const pack=(row)=>{
    if(!row)return null;
    const evidenceRef=tableRef(index,'effects.consumePacks',row);
    return wrap('mark',key('pack',row.id),'印记消费包',evidenceRef,
      {packId:row.id,selectedElementId:row.selectedElementId,consumedCount:row.consumedCount},effectPosition(row),offer=>{
        for(const [i,consumed] of rows(row.consumedEntries).entries()){
          const source=findRow(index.tables['effects.commonMarks'],consumed.acquisitionId);
          if(source)offer(acquisition(source,'effects.commonMarks'),'consumedMark',freeze({...evidenceRef,field:'consumedEntries',inputOrdinal:i}),true);
        }
      });
  };
  function offerCauses(hit,entry,offer,evidenceRef) {
    const causes=new Set([hit.identity.causedByHitKey,hit.sourceEvent?.causedByHitKey,
      hit.mark?.sourceIdentity?.causedByHitKey,hit.light?.causedByHitKey]);
    causes.delete(undefined);causes.delete(null);
    if(causes.size>1)warnings.add('触发命中外键不一致');
    else if(causes.size===1){
      const cause=[...causes][0];
      const refs=[
        ...(hit.identity.causedByHitKey===cause?[identityFieldRef(hit,'causedByHitKey')]:[]),
        ...(hit.sourceEvent?.causedByHitKey===cause?[tableRef(index,'effects.sourceDamageEvents',hit.sourceEvent,{field:'causedByHitKey'})]:[]),
        ...(hit.mark?.sourceIdentity?.causedByHitKey===cause?[tableRef(index,'effects.commonMarkHits',hit.mark,{field:'sourceIdentity.causedByHitKey'})]:[]),
        ...(hit.light?.causedByHitKey===cause?[tableRef(index,'effects.sourceLightHits',hit.light,{field:'causedByHitKey'})]:[]),
      ];
      offer(exactCause(cause,hit.targetId),'causedBy',refs.length?refs:evidenceRef);
    }
    const acquisitionId=hit.identity.acquisitionId??hit.mark?.sourceIdentity?.acquisitionId??hit.sourceEvent?.acquisitionId??hit.light?.acquisitionId;
    if(acquisitionId!=null){
      const found=one(['effects.commonMarks','effects.sourceBuffAcquisitions'].flatMap(table=>
        findRows(index.tables[table],acquisitionId).map(row=>({row,table}))));
      if(found)offer(acquisition(found.row,found.table),'acquiredFrom',hit.identity.acquisitionId!=null?
        identityFieldRef(hit,'acquisitionId'):evidenceRef);
      else warnings.add('取得事件未记录或关联不唯一');
    }
    const markPackId=hit.mark?.consumePackId??hit.mark?.packId??hit.mark?.sourceIdentity?.consumePackId;
    const packId=markPackId??hit.identity.consumePackId;
    if(packId!=null){
      const row=findRow(index.tables['effects.consumePacks'],packId);
      if(row)offer(pack(row),'consumedMark',markPackId==null?identityFieldRef(hit,'consumePackId'):evidenceRef);
      else warnings.add('印记消费包未记录或关联不唯一');
    }else if(hit.mark?.kind==='consumed'||hit.mark?.kind==='light-real')warnings.add('印记消费包外键未记录');
    const triggerId=hit.identity.afterDamageTriggerId??hit.sourceEvent?.afterDamageTriggerId;
    const trigger=findRow(index.tables['effects.afterDamageTriggers'],triggerId);
    if(trigger){
      const triggerRef=tableRef(index,'effects.afterDamageTriggers',trigger);
      offer(wrap('mark',key('trigger',trigger.id),'命中后触发',triggerRef,
        {actionId:trigger.actionId,elementId:trigger.damageElementId},effectPosition(trigger),
        next=>next(exactCause(trigger.causedByHitKey,hit.targetId),'causedBy',triggerRef)),'causedBy',
      hit.identity.afterDamageTriggerId!=null?identityFieldRef(hit,'afterDamageTriggerId'):evidenceRef);
    }
  }
  const stateNode=(row)=>{
    if(!row||!row.instanceId)return null;
    const evidenceRef=tableRef(index,'effects.buffLifecycles',row);
    return wrap('effectState',key(row.instanceId,row.eventId??evidenceRef.index),row.effectName??'效果状态',evidenceRef,
      {instanceId:row.instanceId,eventId:row.eventId,actionId:row.actionId,sourceActorId:row.sourceActorId,
        targetId:row.targetId,operation:row.operation,stackBefore:row.stackBefore,stackAfter:row.stackAfter},effectPosition(row),offer=>{
        if(row.stackBefore>0){
          const candidates=findRows(index.effectsByInterval,row.instanceId).filter(peer=>peer!==row&&
            !['remove','expiry'].includes(peer.operation)&&peer.effectId===row.effectId&&peer.targetId===row.targetId);
          const prev=latestStrict(candidates,effectPosition(row));
          if(prev?.stackAfter===row.stackBefore)offer(stateNode(prev),'previousState',evidenceRef,true);
          else warnings.add('效果叠层的前态未记录或时序不可比');
        }
        const action=findRow(index.tables.actions,row.actionId);
        if(action&&(!row.sourceActorId||action.actorId===row.sourceActorId))
          offer(cast(action.id,action),row.operation==='stack'?'stackedBy':'acquiredFrom',evidenceRef);
        offer(entity(row.sourceActorId),'providedBy',evidenceRef);
      },locator('buff',buffLocatorId(index,row),row.timeMs));
  };
  function offerCreationSnapshot(hit,entry,offer) {
    const stepOrdinal=hit.trace.findIndex(row=>row.name==='independent-creation-attributes');
    if(stepOrdinal<0)return;
    const receipt=hit.trace[stepOrdinal];
    const {creation}=basisOf(index,hit);
    const id=receipt.snapshotId??creation?.id??creation?.instanceId;
    if(id==null)return;
    const base=(hit.trace.find(step=>step.name==='native-base-formula')??
      hit.trace.find(step=>step.name==='base-minimum'))?.stepContext;
    const evidenceRef=snapshotRef(entry,{stepOrdinal});
    offer(wrap('staticSource',key('creation',id,base?.attributeId),'创建时属性快照',evidenceRef,
      {snapshotId:id,attributeId:base?.attributeId??null,value:base?.baseValue??null},effectPosition(creation??receipt)),
    'scaledBy',evidenceRef);
  }
  function offerModifiers(hit,entry,offer) {
    const {creation}=hit.trace.some(row=>row.name==='independent-creation-attributes')?basisOf(index,hit):{};
    for(const [ordinal,step] of hit.trace.entries()){
      for(const [i,input] of rows(step.bucketInputs).entries()){
        const fromCreation=input.side==='attacker'?creation:null;
        const cutoff=fromCreation?effectPosition(fromCreation):hit.position;
        const property=describeCnNativeProperty({attributeId:input.attributeId});
        const {formattedValue,unit}=formatBucketInput(input);
        const evidenceRef=snapshotRef(entry,{stepOrdinal:ordinal,inputOrdinal:i,field:'bucketInputs',raw:input.value,unit});
        offer(wrap('modifier',key(entry.snapshotIndex,ordinal,i),input.label??property,evidenceRef,
          {attributeId:input.attributeId,bucket:input.bucket,value:formattedValue??input.value,raw:input.value,side:input.side,
            providerKey:input.providerKey,effectId:input.effectId,instanceKey:input.instanceKey,readAtMs:number(cutoff.timeMs)},
          cutoff,next=>{
            const state=boundEffect(index,hit,input,cutoff,fromCreation);
            if(state?.instanceId)next(stateNode(state),'providedBy',evidenceRef);
            else if(input.instanceKey)warnings.add('修正读取的效果状态未记录或无法定序');
            if(input.sourceActorId)next(entity(input.sourceActorId),'providedBy',evidenceRef);
          },null,formattedValue?`${property} ${formattedValue}`:null),'modifiedBy',evidenceRef);
      }
    }
  }
  function rootNode(entry) {
    const hit=getHit(entry),evidenceRef=snapshotRef(entry);
    return wrap('hit',key(HP,hit.s.hitKey,hit.targetId,entry.snapshotIndex),'本次命中',evidenceRef,
      {selection:selectionOf(index,entry),applied:hit.applied,actionId:hit.s.actionId??null,
        skillId:hit.skill.id,targetId:hit.targetId,elementId:hit.s.elementId??hit.identity.elementConfigId??null},hit.position,offer=>{
        if(hit.direct)offer(heroAction(hit.action),'producedBy',evidenceRef);
        else if(hit.action&&!hit.mark&&!hit.summon&&!hit.independent&&!hit.petCast)
          warnings.add('关联动作存在，实际产生技能未确认');
        if(hit.petCast)offer(petCastNode(hit.petCast,hit.pet),'producedBy',identityFieldRef(hit,'nativePetCastId'));
        if(hit.summon)offer(instance(hit.summon,'summon','summonedItems'),'carriedBy',identityFieldRef(hit,'summonedItemInstanceId'));
        else if(hit.identity.summonedItemInstanceId)warnings.add('召唤实例未记录或关联不唯一');
        if(hit.independent)offer(instance(hit.independent,'independent','independentSkillRequests'),'carriedBy',identityFieldRef(hit,'independentInstanceId'));
        else if(hit.identity.independentInstanceId&&!hit.summon)warnings.add('独立实例未记录或关联不唯一');
        const bulletId=hit.identity.nativePetBulletInstanceId??hit.identity.bulletInstanceId;
        if(bulletId){
          const spawn=findRow(index.tables.bulletSpawns,bulletId);
          if(spawn)offer(bullet(spawn),'bulletFrom',identityFieldRef(hit,hit.identity.nativePetBulletInstanceId!=null?
            'nativePetBulletInstanceId':'bulletInstanceId'));
          else warnings.add('弹体实例未记录或关联不唯一');
        }else if(findRows(index.tables.damageIdentities,hit.s.hitKey).length)warnings.add('命中有来源身份，弹体实例外键未记录');
        if(hit.mark){
          const markRef=tableRef(index,'effects.commonMarkHits',hit.mark);
          const markElementKey=elementKeyOf(hit.mark.element);
          const markElementLabel=markElementKey?elementLabels[markElementKey]:hit.mark.element;
          offer(wrap('mark',key('packet',entry.snapshotIndex),markElementLabel?`${markElementLabel}印记命中`:'印记命中',markRef,
            {kind:hit.mark.kind,element:hit.mark.element,actionId:hit.mark.actionId},hit.position,
            next=>offerCauses(hit,entry,next,markRef)),'producedBy',markRef);
        }else offerCauses(hit,entry,offer,evidenceRef);
        if(hit.source.executionEntityId&&hit.source.kind!=='summon'&&hit.source.kind!=='independent')
          offer(entity(hit.source.executionEntityId,hit.pet),'runtimeSource',hit.identity.executionEntityId!=null?
            identityFieldRef(hit,'executionEntityId'):evidenceRef);
        if(hit.source.ownerActorId)offer(entity(hit.source.ownerActorId),'ownedBy',evidenceRef);
        offerModifiers(hit,entry,offer);
        offerCreationSnapshot(hit,entry,offer);
      });
  }

  function reaches(from,to) {
    const visited=new Set(),pending=[from];
    while(pending.length){
      const id=pending.pop();
      if(id===to)return true;
      if(visited.has(id))continue;
      visited.add(id);
      for(const edge of outgoing.get(id)??empty)pending.push(edge.to);
    }
    return false;
  }

  const root=rootNode(rootEntry);
  const rootId=root.node.id;
  const rootCutoff=asCutoff(root.position);
  nodes.set(rootId,root.node);
  positions.set(rootId,root.position);
  queue.push({descriptor:root,path:new Set([rootId])});
  for(let i=0;i<queue.length;i++){
    const {descriptor,path}=queue[i];
    const from=descriptor.node.id;
    const localCutoff=mergeCutoffs(rootCutoff,asCutoff(descriptor.position));
    descriptor.expand?.((other,relation,evidence,strict=false)=>{
      if(!other)return;
      const to=other.node.id;
      if(!beforeCutoffs(other.position,localCutoff,strict)){
        warnings.add(sourceTimingWarning);
        return;
      }
      const edgeKey=key(from,to,relation);
      const existing=edges.get(edgeKey);
      if(!existing&&(path.has(to)||reaches(to,from))){
        warnings.add('已省略循环来源关系');
        return;
      }
      const refs=Array.isArray(evidence)?evidence:[evidence];
      if(!existing){
        const edge={from,to,relation,label:CN_HIT_ORIGIN_RELATIONS[relation],order:edges.size,evidenceRef:[]};
        edges.set(edgeKey,edge);add(outgoing,from,edge);
      }
      const edge=edges.get(edgeKey);
      if(strict)strictEdges.add(edge);
      for(const evidenceRef of refs.filter(Boolean)){
        if(!edge.evidenceRef.some(previous=>key(previous)===key(evidenceRef)))edge.evidenceRef.push(evidenceRef);
      }
      if(!nodes.has(to)){
        nodes.set(to,other.node);positions.set(to,other.position);
        queue.push({descriptor:other,path:new Set([...path,to])});
      }
    });
  }
  pruneUnprovenPaths(rootId,nodes,edges,outgoing,positions,strictEdges,warnings);
  for(const edge of edges.values())if(!parents.has(edge.to))parents.set(edge.to,edge);
  return {rootId,nodes,edges,outgoing,parents,warnings};
}

function edgesForFilter(graph,filter) {
  const relations=new Set(filter.relations);
  const matched=new Set(),bridges=new Set();
  for(const edge of graph.edges.values())if(relations.has(edge.relation))matched.add(edge);
  for(const edge of matched){
    let parent=graph.parents.get(edge.from);
    while(parent&&!bridges.has(parent)){
      bridges.add(parent);
      parent=graph.parents.get(parent.from);
    }
  }
  for(const edge of matched)bridges.delete(edge);
  return {matched,bridges};
}

/** Project one root on demand. Edges point upstream; layout belongs to the caller. */
export function projectHitOrigins(index,selection,filter='default',limit=128) {
  const located=resolveSelection(index,selection);
  if(!located.entry)return freeze({status:located.status,rootId:null,nodes:empty,edges:empty,
    availableFilters:freeze(CN_HIT_ORIGIN_FILTERS.map(item=>freeze({...item,directCount:0,bridgeCount:0,disabled:true,disabledReason:'本击无记录'}))),
    truncated:false,warnings:empty,...(located.candidates?{candidates:located.candidates}:{})});
  const graph=makeGraph(index,located.entry);
  const chosen=CN_HIT_ORIGIN_FILTERS.find(item=>item.id===filter)??CN_HIT_ORIGIN_FILTERS[0];
  const included=new Map();
  const availableFilters=CN_HIT_ORIGIN_FILTERS.map(item=>{
    const selection=edgesForFilter(graph,item);
    included.set(item.id,selection);
    return freeze({...item,directCount:selection.matched.size,bridgeCount:selection.bridges.size,
      disabled:selection.matched.size===0,disabledReason:selection.matched.size===0?'本击无记录':null});
  });
  const {matched,bridges}=included.get(chosen.id);
  const cap=Number.isSafeInteger(limit)?Math.max(1,Math.min(limit,128)):128;
  const kept=new Set([graph.rootId]),queue=[graph.rootId],edges=[];
  let truncated=false;
  for(let i=0;i<queue.length;i++){
    for(const edge of graph.outgoing.get(queue[i])??empty){
      const isBridge=bridges.has(edge);
      if(!isBridge&&!matched.has(edge))continue;
      if(!kept.has(edge.to)){
        if(kept.size>=cap){truncated=true;continue;}
        kept.add(edge.to);queue.push(edge.to);
      }
      edges.push(freeze({...edge,evidenceRef:freeze(edge.evidenceRef),isBridge}));
    }
  }
  if(truncated)graph.warnings.add(`已显示 ${kept.size} 个节点 · 更远来源已省略`);
  if(!matched.size&&graph.edges.size)graph.warnings.add('当前关系无记录 · 查看全部上游');
  return freeze({status:located.status==='partial'||graph.warnings.size?'partial':'ok',rootId:graph.rootId,
    nodes:freeze(queue.map(id=>graph.nodes.get(id))),edges:freeze(edges),availableFilters:freeze(availableFilters),
    truncated,warnings:freeze([...graph.warnings])});
}
