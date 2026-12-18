import { CompileProjectError } from './compileProject';
import { normalizeCombatScenario } from '../../domain/combatScenario';
import { attachActionSourceSequence, compareActionSourceSequence } from '../../domain/actionSourceSequence';
import { THREE_VALUE_STATE_EFFECT_BY_TRACK_KEY } from '../mechanics/threeValueMechanicsProfile';
import { compileVerifiedStaticActorProperties } from '../mechanics/verifiedCombatStaticProperties';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build,isCnRuntimeIdentity,resolveCnSourceSnapshot} from './cnSourceSnapshot';
import {createCnLive35102511DamageProfile,createCnPublicBetaDamageProfile} from '../mechanics/cnCombatCalculations';
import {compileCnProtocolAttributes} from '../mechanics/cnProtocolAttributes';
import {compileCnCultivationAttributes} from '../mechanics/cnCultivationAttributes';
import {compileCnGradeAttributes,resolveCnGradeSkillId} from '../mechanics/cnGradeAttributes';
import {resolveCnSkillConfiguration} from '../mechanics/cnSkillLevels';
import {isImmutableRuntimeDefinition,snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {getCnHeroSpecialResources,normalizeCnInitialSpecialResources} from '../../domain/cnHeroSpecialResources';
import {isCnHandoffProbeInput} from '../mechanics/cnHandoffProbe';

const fail = (path, message) => { throw new CompileProjectError([{ code: 'cn-project-invalid', path, message }]); };
const finite = (value, min = 0) => Number.isFinite(value) && value >= min;
const bundleSkillIndexCache = new WeakMap();
const logicRowsIndexCache = new WeakMap();

function getBundleSkillIndex(bundle) {
  if (!bundle?.skills) return null;
  if (isImmutableRuntimeDefinition(bundle)) {
    let cached = bundleSkillIndexCache.get(bundle);
    if (cached) return cached;
    cached = buildBundleSkillIndex(bundle);
    bundleSkillIndexCache.set(bundle, cached);
    return cached;
  }
  return buildBundleSkillIndex(bundle);
}

function buildBundleSkillIndex(bundle) {
  const bySkillId = new Map();
  for (const skill of bundle.skills) {
    const levelMap = new Map();
    for (const level of skill.levels) {
      const lv = level.sourceRow?.level;
      if (!levelMap.has(lv)) levelMap.set(lv, []);
      levelMap.get(lv).push(level);
    }
    const entry = { skill, levelMap };
    if (!bySkillId.has(skill.skillId)) bySkillId.set(skill.skillId, []);
    bySkillId.get(skill.skillId).push(entry);
  }
  return bySkillId;
}

function getLogicRowsIndex(rows) {
  if (!Array.isArray(rows)) return null;
  if (isImmutableRuntimeDefinition(rows)) {
    let cached = logicRowsIndexCache.get(rows);
    if (cached) return cached;
    cached = buildLogicRowsIndex(rows);
    logicRowsIndexCache.set(rows, cached);
    return cached;
  }
  return buildLogicRowsIndex(rows);
}

function buildLogicRowsIndex(rows) {
  const map = new Map();
  for (const row of rows) {
    let list = map.get(row.skillId);
    if (!list) { list = []; map.set(row.skillId, list); }
    list.push(row);
  }
  return map;
}

function clonePreservingImmutable(value) {
  if (value === null || typeof value !== 'object' || isImmutableRuntimeDefinition(value)) return value;
  if (Array.isArray(value)) return value.map(clonePreservingImmutable);
  const out = {};
  for (const key of Object.keys(value)) out[key] = clonePreservingImmutable(value[key]);
  return out;
}
const integer = (value, min = 0) => Number.isSafeInteger(value) && value >= min;

function assertProject(project) {
  if (!project?.id || !integer(project.time?.durationMs, 1) || !integer(project.time?.fps, 1) ||
      project.time.unit !== 'ms' || !Array.isArray(project.actors) || !project.actors.length ||
      !Array.isArray(project.actions)) fail('project', 'Explicit project, actors, actions and clock required');
  if (project.initialRuntimeState != null || project.actionRelations?.length || project.cycleBoundaries?.length)
    fail('project', 'CN initial state, relations and cycles require native compilation');
}

function compileStaticProject(project, gameData) {
  const sourceSnapshot=resolveCnSourceSnapshot(gameData);
  if (gameData?.kind !== 'cn-headless-source' || !isCnRuntimeIdentity(gameData) ||
      !Array.isArray(gameData.heroBundles)) fail('gameData', 'Current CN hero bundles required');
  const cnDamageProfile=gameData.build===CN_PUBLIC_BETA_BUILD?createCnPublicBetaDamageProfile(gameData.nativeDamageGameTable):
    isCnLive35102511Build(gameData.build)?createCnLive35102511DamageProfile(gameData.nativeDamageGameTable):null;
  assertProject(project);
  const bundles = new Map();
  for (const bundle of gameData.heroBundles) {
    if (bundle.kind !== 'cn-hero-intake-bundle' || bundle.build !== gameData.build || bundle.rulesetId !== gameData.rulesetId ||
        bundle.ownerKey !== `hero:${bundle.hero?.id}` || bundles.has(bundle.hero.id) || !Array.isArray(bundle.skills))
      fail('gameData.heroBundles', 'Mixed, duplicate or invalid CN bundle');
    bundles.set(bundle.hero.id, bundle);
  }
  const actors = project.actors.map(actor => {
    const bundle = bundles.get(actor.characterId);
    if (!actor.id || !bundle || !integer(actor.level, 1) || !actor.baselineSource ||
        !finite(actor.stats?.maxSp) || !finite(actor.initialEnergy) || actor.initialEnergy > actor.stats.maxSp)
      fail('actors', 'Actor requires current identity, level and explicit energy baseline/source');
    const protocol=actor.staticScope==='protocol-attributes';
    const cultivated=actor.staticScope==='native-cultivation';
    const capturedOpening=actor.cnReferenceAttributes?.kind==='captured-opening-panel'?actor.cnReferenceAttributes:null;
    if(capturedOpening&&!Array.isArray(capturedOpening.attributes))
      fail('actors.cnReferenceAttributes','CN captured opening panel requires attributes');
    const gradeOnly=(actor.staticScope==null||protocol)&&actor.cultivation!=null&&Object.keys(actor.cultivation).length===1&&
      Object.hasOwn(actor.cultivation,'grade')&&integer(actor.cultivation.grade)&&actor.cultivation.grade<=6;
    if (actor.loadout != null&&!cultivated || actor.cultivation != null && actor.staticScope !== 'native-actor-base'&&!gradeOnly&&!cultivated)
      fail('actors', 'Automatic cultivation/loadout compilation is not available in this explicit-baseline entry');
    let cnStaticProperties;
    let cnProtocolAttributes;
    const cnCultivationAttributes=cultivated?compileCnCultivationAttributes({actor,catalog:gameData.nativeCultivationCatalog,loadoutCatalog:gameData.nativeLoadoutCatalog}):null;
    if(cnCultivationAttributes?.loadout&&!cnCultivationAttributes.loadout.complete)
      fail('actors.loadout',`CN loadout effects not bound: ${cnCultivationAttributes.loadout.issues.map(i=>i.code).join(', ')}`);
    const cnGradeAttributes=gradeOnly&&!protocol&&gameData.nativeCultivationCatalog?.kind==='cn-planning-cultivation-catalog'?
      compileCnGradeAttributes({actor,catalog:gameData.nativeCultivationCatalog}):null;
    if(cnGradeAttributes&&!capturedOpening&&Object.keys(cnGradeAttributes.attributes).some(id=>![21,229,231].includes(Number(id))&&!(Number(id)>=51&&Number(id)<=60)))
      fail('actors.cultivation.grade','该定弦含生命、回能等永久属性，需使用完整培养面板');
    if(protocol) {
      const catalog=gameData.nativeCultivationCatalog;
      if(catalog?.build!==gameData.build||catalog.rulesetId!==gameData.rulesetId)fail('actors.staticScope','Protocol attribute definitions require the matching catalog');
      cnProtocolAttributes=compileCnProtocolAttributes({binding:actor.protocolAttributes,battleInfo:catalog.tables.battle_info,skillEntries:catalog.tables.skill_entry});
    }
    if (actor.staticScope != null&&!protocol&&!cultivated) {
      const catalog = gameData.nativeCultivationCatalog;
      if (actor.staticScope !== 'native-actor-base' || !actor.cultivation ||
          ['rank', 'grade', 'breakLevel'].some(key => actor.cultivation[key] !== 0) ||
          catalog?.build !== gameData.build || catalog?.rulesetId !== gameData.rulesetId)
        fail('actors.staticScope', 'Native actor base currently requires current catalog and rank/grade/break zero');
      cnStaticProperties = compileVerifiedStaticActorProperties({ actor,
        mechanicsPackage: { rulesetId: gameData.rulesetId, nativeCultivationCatalog: catalog } });
      const base = cnStaticProperties.staticComponents?.find(c => c.kind === 'native-actor-base');
      if (!cnStaticProperties.selectionValid || !base?.attributes.some(a => a.id === 1) || base.unresolvedAttributeIds.includes(1) ||
          cnStaticProperties.unresolved.some(i => i.code === 'native-static-component-unresolved') ||
          !finite(cnStaticProperties.knownSourcePanel?.core?.ATK?.effectiveValue))
        fail('actors.staticScope', `Native actor base attributes could not be resolved completely: ${JSON.stringify(cnStaticProperties.unresolved)}`);
    }
    const effectiveCnCultivationAttributes=cnCultivationAttributes&&capturedOpening?{
      ...cnCultivationAttributes,
      kind:'captured-opening-panel',
      staticAttributeSource:'captured-opening-panel',
      source:structuredClone(capturedOpening.source??cnCultivationAttributes.source),
      attributes:structuredClone(capturedOpening.attributes),
      ...(capturedOpening.propertyPrecision?{propertyPrecision:capturedOpening.propertyPrecision}:{}),
      ...(capturedOpening.propertyBounds?{propertyBounds:structuredClone(capturedOpening.propertyBounds)}:{}),
      ...(capturedOpening.elementPropertyIds?{elementPropertyIds:structuredClone(capturedOpening.elementPropertyIds)}:{}),
    }:cnCultivationAttributes;
    const resolvedMaxHp=effectiveCnCultivationAttributes?.attributes?.find(a=>a.id===5)?.effectiveValue
      ??capturedOpening?.attributes?.find(a=>a.id===5)?.effectiveValue;
    const {initialSpecialResources:declaredResources,...actorInput}=actor;
    const initialSpecialResources=normalizeCnInitialSpecialResources(actor.characterId,declaredResources,sourceSnapshot?.id??null);
    return { ...structuredClone(actorInput), name: bundle.name,
      ...(Object.keys(initialSpecialResources).length?{initialSpecialResources}:{}),
      ...(cnStaticProperties ? { cnStaticProperties } : {}),
      ...(cnProtocolAttributes?{cnProtocolAttributes}:{}),
      ...(cnGradeAttributes?{cnGradeAttributes}:{}),
      ...(effectiveCnCultivationAttributes?{cnCultivationAttributes:effectiveCnCultivationAttributes}:{}),
      ...(Number.isFinite(resolvedMaxHp)&&resolvedMaxHp>0?{stats:{...actor.stats,maxHp:resolvedMaxHp}}:{}),
      source: { character: structuredClone(bundle.hero), build: bundle.build,...(sourceSnapshot?{sourceSnapshotId:sourceSnapshot.id,dataBuild:sourceSnapshot.dataBuild}:{}) },
    };
  });
  const byId = new Map(actors.map(actor => [actor.id, actor]));
  if (byId.size !== actors.length) fail('actors', 'Duplicate actor identity');
  const enemy = structuredClone(project.enemy);
  if (!enemy?.id || !enemy.baselineSource || !finite(enemy.stats?.maxHp, 1) ||
      !finite(enemy.stats?.maxToughness) || !finite(enemy.stats?.initialToughness) ||
      enemy.stats.initialToughness > enemy.stats.maxToughness) fail('enemy', 'Explicit target HP/toughness baseline and source required');
  if (enemy.hpMultiplier != null && enemy.hpMultiplier !== 1) fail('enemy.hpMultiplier', 'CN baseline must already include HP scaling');
  if (enemy.hpBars != null && (!Array.isArray(enemy.hpBars) || enemy.hpBars.length < 2 ||
      enemy.hpBars.some(hp => !integer(hp, 1)) || enemy.hpBars[0] !== enemy.stats.maxHp ||
      !Number.isSafeInteger(enemy.hpBars.reduce((total, hp) => total + hp, 0))))
    fail('enemy.hpBars', 'Whole positive bar capacities and a matching first bar are required');
  enemy.hpMultiplier = 1;
  return { sourceSnapshot, cnDamageProfile, bundles, actors, byId, enemy };
}

// Compile explicit CN scenario baselines, never read the installed legacy package.
// Action events remain supplied by the current native contract, not inferred here.
export function compileCnProject(project, gameData, options) {
  return compileActions(project, gameData, compileStaticProject(project, gameData), options);
}

// Builds the native static panel once for a privately owned immutable base.
// Candidate scenarios receive their own actor and target records.
export function createCnStaticProjectCompiler(project, gameData) {
  if(![project,gameData].every(isImmutableRuntimeDefinition))
    throw new TypeError('CN static compilation requires immutable project and source definitions');
  return bindCnProjectCompiler(project,gameData);
}

// The synchronous expander owns this compiler. Its input actor and enemy
// references stay fixed for that expansion, including all bridge candidates.
export function bindCnExpansionCompiler(project,gameData,compile){
  return compile===compileCnProject?bindCnProjectCompiler(project,gameData):compile;
}

function bindCnProjectCompiler(project,gameData){
  const prepared = compileStaticProject(project, gameData);
  const { sourceSnapshot } = prepared;
  const frozenSnapshot = sourceSnapshot ? snapshotRuntimeDefinition(sourceSnapshot) : sourceSnapshot;
  const immutableLogicRowsIndex = getLogicRowsIndex(gameData.nativeSkillLogicRows);
  const frozenActors=prepared.actors.map(actor=>{
    const shared={};
    for(const key of ['cnCultivationAttributes','cnGradeAttributes','cnProtocolAttributes','cnStaticProperties','source']){
      if(actor[key]!=null)shared[key]=snapshotRuntimeDefinition(actor[key]);
    }
    return {...actor,...shared};
  });
  return (candidate, candidateData, options) => {
    assertProject(candidate);
    if (candidate.actors !== project.actors || candidate.enemy !== project.enemy || candidateData !== gameData)
      fail('project', 'CN static compilation requires the prepared actor, enemy and source definitions');
    const actors = clonePreservingImmutable(frozenActors);
    const enemy = clonePreservingImmutable(prepared.enemy);
    const byId = new Map(actors.map(actor => [actor.id, actor]));
    return compileActions(candidate, gameData, { ...prepared, sourceSnapshot: frozenSnapshot, actors, byId, enemy, logicRowsIndex: immutableLogicRowsIndex }, options);
  };
}

function compileActions(project, gameData, {sourceSnapshot,cnDamageProfile,bundles,actors,byId,enemy,logicRowsIndex},
  {cnActionCostPolicy,cnInstantCounterSources=[]}={}) {
  const ids = new Set();
  const logicIndex = logicRowsIndex ?? getLogicRowsIndex(gameData.nativeSkillLogicRows);
  const actions = project.actions.map((action, index) => {
    const actor = byId.get(action.actorId);
    const requestedSkillId=action.skillId,skillId=resolveCnGradeSkillId(actor,requestedSkillId);
    if(skillId!==requestedSkillId)action={...action,skillId,requestedSkillId};
    const bundle = bundles.get(actor?.characterId);
    const skillIndex = bundle ? getBundleSkillIndex(bundle) : null;
    const matches = skillIndex?.get(action.skillId) ?? [];
    if (!action.id || ids.has(action.id) || action.type !== 'skill' || !actor || matches.length !== 1 ||
        action.targetId !== enemy.id || !integer(action.startMs) || !integer(action.durationMs, cnInstantCounterSources.includes(action.id)?0:1) ||
        action.startMs + action.durationMs > project.time.durationMs || !integer(action.skillLevel, 1))
      fail(`actions.${index}`, 'Unique source-bound skill, target, level and explicit timing required');
    const { skill, levelMap } = matches[0];
    const replacement=(actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes)?.skillReplacements?.find(pair=>pair.targetSkillId===action.skillId);
    if(replacement){
      const configuration=resolveCnSkillConfiguration({skill,owned:actor.nativeOwnedSkills});
      action={...action,skillLevel:configuration.configurationLevel,effectiveSkillLevel:configuration.level};
    }
    const levels = levelMap.get(action.skillLevel) ?? [];
    if (levels.length !== 1) fail(`actions.${index}.skillLevel`, 'Exact native skill level required');
    const row = levels[0].sourceRow;
    const logicRows=replacement?logicIndex?.get(levels[0].controlId??action.skillId):null;
    if(replacement&&logicRows?.length!==1)fail(`actions.${index}`,'定弦替换缺少实际控制冷却来源');
    const cooldownMs=replacement?logicRows[0].coolDown:row.coolDown;
    if (!integer(row.heroLevel) || !integer(row.heroRank) || actor.level < row.heroLevel ||
        row.heroRank > 0 && (!integer(actor.cultivation?.rank) || actor.cultivation.rank < row.heroRank))
      fail(`actions.${index}.skillLevel`, 'Native skill level cultivation prerequisites are missing or unmet');
    if (row.skillId !== action.skillId || !integer(row.spCost) || row.spCost !== 0 && cnActionCostPolicy!=='source-base-sp-cost' || !finite(row.coolDown))
      fail(`actions.${index}`, 'Native energy costs need action-resource compilation before this skill can execute');
    if (action.spCost != null && action.spCost !== 0 ||
        ['effectCommands', 'damageSegments', 'derivedAction', 'autoCast', 'switchTriggerBinding'].some(key => action[key] != null))
      fail(`actions.${index}`, 'Effects, costs and derivations must come from the CN runtime contract');
    ids.add(action.id);
    const clonedSkillRow = isImmutableRuntimeDefinition(levels[0].sourceRow) ? levels[0].sourceRow : structuredClone(levels[0].sourceRow);
    const clonedControlLookup = levels[0].controlLookup
      ? (isImmutableRuntimeDefinition(levels[0].controlLookup) ? levels[0].controlLookup : structuredClone(levels[0].controlLookup))
      : null;
    return {
      ...attachActionSourceSequence(structuredClone(action), index),
      name: action.name ?? String(skill.skillId), actor, target: enemy,
      endMs: action.startMs + action.durationMs, spCost: 0,
      nativeSpCost:isCnHandoffProbeInput(action.id)?0:row.spCost, cooldownMs,
      ...(cnInstantCounterSources.includes(action.id)&&action.durationMs===0?{cnInstantCounterSource:true}:{}),
      source: { skill: clonedSkillRow, controlId:levels[0].controlId??action.skillId,
        ...(skillId!==requestedSkillId?{gradeSkillReplacement:{sourceSkillId:requestedSkillId,targetSkillId:skillId,
          policy:'native-grade-before-skin-skill-mapping'}}:{}),
        ...(clonedControlLookup?{controlLookup:clonedControlLookup}:{}),build: bundle.build, ownerKey: bundle.ownerKey,
        ...(sourceSnapshot?{sourceSnapshotId:sourceSnapshot.id,dataBuild:sourceSnapshot.dataBuild}:{}) },
      damageSegments: [], selectedDamageSegment: null, hpOperandSourceBinding: null,
    };
  }).sort((a, b) => a.startMs - b.startMs || compareActionSourceSequence(a, b));
  const tracks = Object.fromEntries(['enemyHpDamage', 'enemyToughnessDamage', 'selfEnergyChange'].map(key => [key, {
    stateEffect: THREE_VALUE_STATE_EFFECT_BY_TRACK_KEY[key], appliedLayers: [], unappliedLayers: [],
  }]));
  const activeEffects=actors.flatMap(actor=>Object.entries(actor.initialSpecialResources??{}).map(([elementId,stacks])=>{
    const definition=getCnHeroSpecialResources(actor.characterId,sourceSnapshot?.id).find(row=>String(row.elementId)===elementId);
    const asset=`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${elementId}.asset`;
    const sourceKey=`${asset}|0`;
    return {
      effectId:`cn-native-counter:${sourceKey}`,effectName:definition.name,
      targetKind:'actor',targetId:actor.id,sourceActorId:actor.id,stacks,maxStacks:definition.capacity,
      remainingDurationMs:null,appliedToCalculators:true,sourceStatus:'verified-battle-effect-generated',
      confidence:'verified',trackingStatus:'applied',tags:['cn-native-counter'],modifiers:[],
      sourceIdentity:{asset,localId:'0',elementConfigId:Number(elementId),packageId:sourceSnapshot.id,
        effectIdentity:sourceKey,actionBindingIdentity:'declared-initial-special-resource'},
    };
  }));
  return {
    rulesetId: gameData.rulesetId, build: gameData.build,
    ...(cnDamageProfile?{cnDamageProfile}:{}),
    ...(sourceSnapshot?{sourceSnapshot}:{}),
    schemaVersion: 1, sourceProject: { id: project.id, name: project.name, schemaVersion: project.schemaVersion, metadata: project.metadata ?? {} },
    time: structuredClone(project.time), actors, enemy, actions,
    team: { slots: actors.map(actor => ({ actorId: actor.id, characterId: actor.characterId })) },
    combatScenario: normalizeCombatScenario(project.combatScenario),
    mechanicsProfile: { schemaVersion: 1, contractName: 'AzPrMechanicsProfile', contractVersion: 2,
      profileId: `${gameData.rulesetId}-native-packets`, profileVersion: 1,
      sourceKind: 'cn-native-contract', ready: true, operandKinds: {}, supportedOperandKinds: [], tracks },
    actionRelations: [], cycleBoundaries: [], runtimeSampleCaptures: [], initialRuntimeState: activeEffects.length?{activeEffects}:null,
    diagnostics: { validationWarnings: [{ code: 'cn-explicit-event-input', message: 'Native event input; full action generation not implied' }], missingTimingActionIds: [] },
  };
}
