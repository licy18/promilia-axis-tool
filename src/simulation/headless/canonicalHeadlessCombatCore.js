import {
  CompileProjectError,
  compileProject,
} from '../compiler/compileProject';
import { simulateScenario } from '../engine/simulateScenario';
import { compileCnProject } from '../compiler/compileCnProject';
import { expandCnBridgeSuccessors } from '../compiler/expandCnBridgeSuccessors';
import { expandCnCounterSuccessors } from '../compiler/expandCnCounterSuccessors';
import { expandCnPostCounterInputs,expandCnSourceInputSequence } from '../compiler/expandCnPostCounterInputs';
import {expandCnTeamInputs} from '../compiler/expandCnTeamInputs';
import {CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK} from '../mechanics/cnAutomaticLoadoutElements';
import {isCnRuntimeIdentity,resolveCnSourceSnapshot} from '../compiler/cnSourceSnapshot';
import {cloneRuntimeData, isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import { normalizeCnInitialSpecialResources } from '../../domain/cnHeroSpecialResources';
import {withCnNativePrefixReadCache} from '../mechanics/cnNativePrefixReadCache';
import {projectCnNormalContinuations} from '../projection/cnNormalContinuations';
import {projectCnHandoffGuides} from '../projection/cnHandoffGuides';
import {projectCnHeroSpecialResources,projectCnStanceWindows} from '../projection/projectCnHeroSpecialResources';
import {projectCnActionCompletions,getCnContextualDamageHitKeys,projectCnStableDamageIdentities,projectCnCompletionStops,projectCnHandoffSourceContexts} from '../projection/cnActionCompletions';
import {projectCnControlBindings,projectCnSummonedItems,projectCnTriggeredSkillGroups,projectCnTriggeredSkillFragments,projectCnTeamSwitches,projectCnNormalInputGestures} from '../projection/cnHeadlessResultReport';
import {IS_CN_BOSS_RELEASE} from '../../domain/buildProfile';
import {
  CANONICAL_HASH_ALGORITHM,
  canonicalizeValue,
  hashCanonicalValue,
} from './canonicalSerialization';
import {
  normalizeCombatCriticalScenario,
  validateCombatCriticalScenario,
} from '../../domain/combatCriticalPolicy';
import { getInstalledVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import {
  assertCharacterIsOptimizationReady,
  getCharacterAcceptanceCatalog,
  getCharacterAcceptanceEntry,
} from '../../character-acceptance/characterAcceptanceCatalog';
import {
  isAuthoritativeKiboAutoCastDerivationRegistry,
  projectKiboAutoCastDerivationRegistry,
} from '../../domain/verifiedBackgroundActionDerivation';
import { projectVerifiedSwitchExitTailPolicy } from '../generation/verifiedSwitchExitTailPolicy';
import { isAuthoritativeSwitchTriggerGeneration } from '../generation/switchTriggeredActionGeneration';
import { getVerifiedNormalAttackInputAuthorityDescriptor } from '../../domain/verifiedNormalAttackInputAuthority';

export const CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION = 1;
export const CANONICAL_HEADLESS_COMBAT_CORE_CONTRACT =
  'AzPrCanonicalHeadlessCombatCore';
export const CANONICAL_HEADLESS_COMBAT_INPUT_KIND =
  'azpr-canonical-headless-combat-input';
export const CANONICAL_HEADLESS_COMBAT_COMPILATION_KIND =
  'azpr-canonical-headless-combat-compilation';
export const CANONICAL_HEADLESS_COMBAT_RUN_KIND =
  'azpr-canonical-headless-combat-run';

// Only an unchanged, privately retained preview prefix may be extended.
// All new input permissions, effects and final output still run in the core.
function sameCnTimelineDefinition(a,b,path=''){
  if(path==='project.metadata.planningAdapter'||path==='cnCombatContract.sourceInputSequence.inputs'||
      path==='cnCombatContract.normalInputGestures.inputs'||
      /^cnCombatContract\.teamSourcesByActorId\.[^.]+\.normalInputGestures\.inputs$/.test(path))return true;
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Object.getPrototypeOf(a)!==Object.getPrototypeOf(b)||
    ![Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(a)))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameCnTimelineDefinition(a[key],b[key],path?`${path}.${key}`:key));
}
// Ignore the growing tap-id list only after proving every retained input is
// unchanged and the sole new marker belongs to the newly appended action.
function canExtendCnNormalInputGestures(previous,next,actionId){
  if(sameCnTimelineDefinition(previous,next))return true;
  if(!Array.isArray(previous?.inputs)||!Array.isArray(next?.inputs)||next.inputs.length!==previous.inputs.length+1||
      next.inputs.at(-1).actionId!==actionId||!previous.inputs.every((input,index)=>sameCnTimelineDefinition(input,next.inputs[index])))return false;
  return sameCnTimelineDefinition({...previous,inputs:[]},{...next,inputs:[]});
}
function canExtendCnChargingInputs(previous,next,actionId){
  if(sameCnTimelineDefinition(previous,next))return true;
  if(!Array.isArray(previous?.inputs)||!Array.isArray(next?.inputs)||
      next.inputs.length!==previous.inputs.length+1||next.inputs.at(-1).actionId!==actionId||
      !previous.inputs.every((input,index)=>sameCnTimelineDefinition(input,next.inputs[index])))return false;
  return sameCnTimelineDefinition({...previous,inputs:[]},{...next,inputs:[]});
}
function sameCnExtendedInput(previous,next,oldEnd,newEnd){
  if(sameCnTimelineDefinition(previous,next))return true;
  if(newEnd<=oldEnd)return false;
  const {durationMs:oldDuration,...old}=previous,{durationMs:newDuration,...current}=next;
  const start=old.timeMs??old.startMs;
  return oldDuration===oldEnd-start&&newDuration===newEnd-start&&sameCnTimelineDefinition(old,current);
}
function withoutCnPetObservationEnd(contract,endMs){
  const pet=contract.nativePetCommands;
  // The Boss adapter copies the project horizon here. Keep every deployment,
  // command and other setting in the equivalence check.
  return pet?.observationMs===endMs?{...contract,nativePetCommands:{...pet,observationMs:0}}:contract;
}
function canExtendCnSettledWorld(previous,last,added,newEnd){
  const {scenario,pendingDamageActions,lifecycles}=previous;
  if(added.timeMs>=scenario.time.durationMs||
      scenario.actions.some(action=>action.startMs>last.timeMs))return false;
  if(newEnd===scenario.time.durationMs)return true;
  return pendingDamageActions?.length===0&&lifecycles?.length>0&&
    lifecycles.every(life=>life.stoppedAtMs!=null)&&
    (scenario.cnTimelineDisplayFacts??[]).every(fact=>fact.observationComplete!==false);
}
function canExtendCnTimelinePrefix(previous,input){
  const a=previous?.input?.cnCombatContract?.sourceInputSequence,b=input.cnCombatContract?.sourceInputSequence;
  const oldEnd=previous?.input.project.time.durationMs,newEnd=input.project.time.durationMs;
  const added=b?.inputs.at(-1);
  if(a?.policy!=='standing-general-source-input-sequence'||b?.policy!==a.policy||a.autoNormalChain||b.autoNormalChain||
      a.initialEntry||b.initialEntry||input.cnCombatContract.playerSwitches||b.inputs.length!==a.inputs.length+1||
      !added||added.timeMs<=previous.scenario.actions.at(-1).startMs||
      !a.inputs.every((item,index)=>sameCnExtendedInput(item,b.inputs[index],oldEnd,newEnd))||
      !canExtendCnSettledWorld(previous,a.inputs.at(-1)??{timeMs:previous.input.project.actions[0].startMs},added,newEnd)||
      !canExtendCnNormalInputGestures(previous.input.cnCombatContract.normalInputGestures,input.cnCombatContract.normalInputGestures,added.actionId)||
      !canExtendCnChargingInputs(previous.input.cnCombatContract.automaticChargingInputs,input.cnCombatContract.automaticChargingInputs,added.actionId))return false;
  if(newEnd<oldEnd||a.counterDurationMs!==oldEnd||b.counterDurationMs!==newEnd)return false;
  const oldRoot=previous.input.project.actions[0],newRoot=input.project.actions[0];
  if(!sameCnExtendedInput(oldRoot,newRoot,oldEnd,newEnd))return false;
  const definition=value=>({...value,project:{...value.project,time:{...value.project.time,durationMs:0},
    actions:value.project.actions.map(action=>({...action,durationMs:0}))},cnCombatContract:{
      ...withoutCnPetObservationEnd(value.cnCombatContract,value.project.time.durationMs),
      automaticChargingInputs:null,
      sourceInputSequence:{...value.cnCombatContract.sourceInputSequence,counterDurationMs:0}}});
  return sameCnTimelineDefinition(definition(previous.input),definition(input));
}

export function sameCnTeamPreviewGameData(a,b){
  return a?.kind==='cn-headless-source'&&b?.kind===a.kind&&sameCnTimelineDefinition(a,b);
}

function selectCnTeamTimelinePrefix(previous,input,batchNormals,compileOptions){
  const a=previous?.input?.cnCombatContract,b=input.cnCombatContract;
  if(!a?.teamSwitches||!b?.teamSwitches||a.teamNormalChain||b.teamNormalChain||
      !Array.isArray(a.teamInputs)||b.teamInputs?.length!==a.teamInputs.length+1||
      !a.teamInputs.length||input.project.time.durationMs<previous.scenario.time.durationMs)return null;
  const last=a.teamInputs.at(-1),added=b.teamInputs.at(-1);
  const checkpoint=previous.switchCheckpoint;
  const afterSwitch=checkpoint&&added.timeMs>checkpoint.timeMs&&input.project.time.durationMs===checkpoint.scenario.time.durationMs&&
    batchNormals===checkpoint.batchNormals&&sameCnTimelineDefinition(compileOptions,checkpoint.compileOptions);
  const normalAppend=last.inputType===1&&added.inputType===1&&added.actorId===last.actorId&&added.skillId===last.skillId&&
    previous.scenario.actions.at(-1)?.id===last.actionId&&
    !previous.scenario.actions.some(action=>action.actorId!==added.actorId&&action.endMs>added.timeMs);
  const sameActorAppend=a.teamSwitches.inputs.length===0&&b.teamSwitches.inputs.length===0&&
    added.actorId===last.actorId&&previous.scenario.actions.at(-1)?.id===last.actionId&&
    previous.scenario.actions.every(action=>action.actorId===added.actorId)&&
    canExtendCnSettledWorld(previous,last,added,input.project.time.durationMs);
  if((!afterSwitch&&!normalAppend&&!sameActorAppend)||added.timeMs<=last.timeMs||a.teamSwitches.inputs.some(switchInput=>switchInput.timeMs>=added.timeMs)||
      !a.teamInputs.every((item,index)=>sameCnTimelineDefinition(item,b.teamInputs[index]))||
      !canExtendCnChargingInputs(a.automaticChargingInputs,b.automaticChargingInputs,added.actionId)||
      !canExtendCnNormalInputGestures(a.normalInputGestures,b.normalInputGestures,added.actionId)||
      !Object.entries(a.teamSourcesByActorId??{}).every(([id,member])=>canExtendCnNormalInputGestures(
        member.normalInputGestures,b.teamSourcesByActorId?.[id]?.normalInputGestures,added.actionId)))return null;
  const oldActions=previous.input.project.actions,newActions=input.project.actions;
  if(newActions.length!==oldActions.length+1||newActions.at(-1).id!==added.actionId)return null;
  // At a switch boundary this can be the actual incoming star-carry,
  // rather than the last authored input of the departing actor.
  const priorOwner=afterSwitch?oldActions.findLast(action=>action.actorId===added.actorId)?.id:last.actionId;
  for(const [index,old]of oldActions.entries()){
    const next=newActions[index];
    const {durationMs:oldDuration,...oldFields}=old,{durationMs:newDuration,...newFields}=next;
    if(!sameCnTimelineDefinition(oldFields,newFields))return null;
    if(oldDuration!==newDuration&&!(old.id===priorOwner&&newDuration===added.timeMs-old.startMs)&&
      !(old.startMs+oldDuration===previous.input.project.time.durationMs&&next.startMs+newDuration===input.project.time.durationMs))return null;
  }
  const definition=value=>{
    const c=value.cnCombatContract,p=value.project;
    const members=Object.fromEntries(Object.entries(c.teamSourcesByActorId??{}).map(([id,member])=>[id,{...member,
      ...(member.sourceInputSequence?{sourceInputSequence:{...member.sourceInputSequence,counterDurationMs:0}}:{})}]));
    return {...value,project:{...p,time:{...p.time,durationMs:0},actions:[]},cnCombatContract:{
      ...withoutCnPetObservationEnd(c,p.time.durationMs),
      teamInputs:[],teamSwitchState:null,teamSourcesByActorId:members,automaticChargingInputs:null,
      ...(c.passiveStartup?{passiveStartup:{...c.passiveStartup,foregroundWindows:[]}}:{})}};
  };
  if(!sameCnTimelineDefinition(definition(previous.input),definition(input)))return null;
  return afterSwitch?{input:previous.input,scenario:checkpoint.scenario,displayFacts:checkpoint.displayFacts,afterSwitch:true}:previous;
}

export function createCanonicalHeadlessCombatCore({
  gameData,
  compileOptions = {},
  simulationOptions = {},
  compileProjectImpl = IS_CN_BOSS_RELEASE ? null : compileProject,
  simulateScenarioImpl = simulateScenario,
} = {}) {
  assertGameData(gameData);
  const authoritativeCompilations = new WeakSet();
  const unhashedCompilations = new WeakSet();
  let timelinePrefix=null,extendedInputPrefix=false,prefixCacheRejectReason=null;

  function catalog() {
    const value = createCatalogProjection(gameData);
    return {
      schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
      contractName: CANONICAL_HEADLESS_COMBAT_CORE_CONTRACT,
      kind: 'azpr-canonical-combat-catalog',
      hashAlgorithm: CANONICAL_HASH_ALGORITHM,
      catalogHash: hashCanonicalValue(value),
      ...value,
    };
  }

  function compile(input, options = {}) {
    return compileInternal(input,options,true);
  }

  let nativePrefixReadStatistics;
  function compileInternal(input, options = {}, fingerprints = true, previewObservations) {
    if(gameData.kind!=='cn-headless-source')return compileInternalBody(input,options,fingerprints);
    // 未完成完整等价与网页验收的缓存试改，仅供显式诊断启用。
    const result=withCnNativePrefixReadCache(()=>compileInternalBody(input,options,fingerprints,previewObservations),
      {enabled:options.nativePrefixReadCache===true,onUncacheable:options.onUncacheableNativePrefixRead});
    nativePrefixReadStatistics=result.statistics;return result.value;
  }

  function compileInternalBody(input, options = {}, fingerprints = true, previewObservations) {
    extendedInputPrefix=false;
    prefixCacheRejectReason=null;
    if(IS_CN_BOSS_RELEASE&&gameData.kind!=='cn-headless-source')
      throw new Error('固定 Boss 工作台只接受当前国服来源');
    const computeHashes = fingerprints && options.skipFingerprints !== true && options.skipCanonicalHashes !== true;
    let cnCombatContract = resolveCnHeadlessContract(input, options, simulationOptions);
    if (isCompilation(input)) {
      if (!authoritativeCompilations.has(input)) {
        throw new CanonicalHeadlessCombatValidationError([
          {
            code: 'canonical-compilation-not-authoritative',
            path: 'input.kind',
            message:
              'Compilation objects must be minted and remain unchanged inside this canonical core instance',
          },
        ]);
      }
      assertScenarioDerivationAuthority(input.scenario);
      if (computeHashes && unhashedCompilations.has(input)) {
        const compilation = {...input,...projectCompilationFingerprints(input.scenario,input.input,true)};
        authoritativeCompilations.add(compilation);
        return compilation;
      }
      return input;
    }
    const projectInput = input?.project ?? input;
    const criticalValidation = validateCombatCriticalScenario(
      resolveCoreCriticalInput(input),
      { actions: projectInput?.actions }
    );
    if (!criticalValidation.valid) {
      throw new CanonicalHeadlessCombatValidationError(
        criticalValidation.issues
      );
    }
    const normalizedInput = normalizeCoreInput(input);
    if (cnCombatContract) {
      if (options.trustedContract === true) {
        normalizedInput.cnCombatContract = { ...cnCombatContract };
      } else {
        cnCombatContract=prepareCnRuntimeDefinitions({cnCombatContract}).cnCombatContract;
        normalizedInput.cnCombatContract=cloneRuntimeData(cnCombatContract);
      }
    }
    const resolvedCompileOptions = {
      ...compileOptions,
      ...(options.compileOptions ?? {}),
      ...(gameData.kind==='cn-headless-source'?{cnActionCostPolicy:cnCombatContract?.actionCosts?.policy}:{}),
    };
    if (gameData.kind === 'cn-headless-source' && !cnCombatContract) {
      throw new CanonicalHeadlessCombatValidationError([{ code: 'cn-contract-required', path: 'cnCombatContract', message: 'CN source requires its runtime contract' }]);
    }
    const cnProjectCompiler = options.compileProject ?? compileCnProject;
    const scenarioCompiler = IS_CN_BOSS_RELEASE || gameData.kind === 'cn-headless-source' ? cnProjectCompiler : compileProjectImpl;
    let scenario = scenarioCompiler(
      normalizedInput.project,
      gameData,
      resolvedCompileOptions
    );
    if (gameData.kind === 'cn-headless-source') {
      const observedProperties=cnCombatContract.recordedPropertyEffects;
      if(observedProperties){
        if(observedProperties.policy!=='recorded-native-property-instances'||cnCombatContract.sourceSnapshotId!==scenario.sourceSnapshot?.id)
          throw new Error('日志属性时间轴需要匹配的原生来源');
        scenario.cnObservedPropertyEffects=observedProperties;
      }
      if(cnCombatContract.teamSwitchState){
        scenario.cnTeamSwitchState=cnCombatContract.teamSwitchState;
        scenario.cnTeamInputIds=(cnCombatContract.teamInputs??[]).map(input=>input.actionId);
      }
      if(cnCombatContract.recoveredAbyssCasts?.policy==='observed-native-casts'){
        if(!cnCombatContract.teamSwitches||!normalizedInput.project.metadata?.targetEnemyPreset?.abyss)
          throw new Error('实战施放需绑定深渊关卡和队伍切换');
      }else if(cnCombatContract.teamSwitches){
        const batchNormals=options.batchTeamNormals===true;
        const prefix=fingerprints?null:selectCnTeamTimelinePrefix(timelinePrefix,normalizedInput,batchNormals,resolvedCompileOptions);
        scenario=expandCnTeamInputs({project:normalizedInput.project,scenario,gameData,contract:cnCombatContract,collectTimelineDisplayFacts:!fingerprints||options.collectTimelineDisplayFacts===true,prefix,
          batchNormals,compile:cnProjectCompiler,
          ...(options.expandPrefixCache?{prefixCache:options.expandPrefixCache,prefixCacheScope:options.expandPrefixCacheScope}:{}),
          onSwitchCheckpoint:previewObservations?checkpoint=>{
            previewObservations.switchCheckpoint={...checkpoint,batchNormals,compileOptions:structuredClone(resolvedCompileOptions)};
          }:undefined});
        extendedInputPrefix=prefix!=null;
        if(previewObservations&&!prefix)prefixCacheRejectReason=timelinePrefix?'team-prefix-not-equivalent':'no-prior-preview';
      }else if(cnCombatContract.sourceInputSequence!=null){
        const prefix=!fingerprints&&canExtendCnTimelinePrefix(timelinePrefix,normalizedInput)?timelinePrefix:null;
        scenario=expandCnSourceInputSequence({project:normalizedInput.project,scenario,gameData,contract:cnCombatContract,collectTimelineDisplayFacts:!fingerprints||options.collectTimelineDisplayFacts===true,prefix,compile:cnProjectCompiler,
          prefixCache:options.expandPrefixCache,prefixCacheScope:options.expandPrefixCacheScope});
        extendedInputPrefix=prefix!=null;
        if(previewObservations&&!prefix)prefixCacheRejectReason=timelinePrefix?'source-prefix-not-equivalent':'no-prior-preview';
      }
      else {
        scenario=expandCnBridgeSuccessors({project:normalizedInput.project,scenario,gameData,contract:cnCombatContract});
        scenario=expandCnCounterSuccessors({project:normalizedInput.project,scenario,gameData,contract:cnCombatContract});
        scenario=expandCnPostCounterInputs({project:normalizedInput.project,scenario,gameData,contract:cnCombatContract,compile:cnProjectCompiler});
      }
    }
    assertScenarioDerivationAuthority(scenario);
    const compilation = {
      schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
      contractName: CANONICAL_HEADLESS_COMBAT_CORE_CONTRACT,
      kind: CANONICAL_HEADLESS_COMBAT_COMPILATION_KIND,
      input: normalizedInput,
      project: normalizedInput.project,
      scenario,
      diagnostics: options.canonicalizeTrace === false ? (scenario.diagnostics ?? {}) : canonicalizeValue(scenario.diagnostics ?? {}),
      ...projectCompilationFingerprints(scenario,normalizedInput,computeHashes),
    };
    if (fingerprints && options.skipCanonicalHashes === true) unhashedCompilations.add(compilation);
    authoritativeCompilations.add(compilation);
    return compilation;
  }

  function projectCompilationFingerprints(scenario,normalizedInput,computeHashes) {
    const cnCombatContract = normalizedInput.cnCombatContract;
    const dataIdentity = computeHashes ? createDataIdentity({ scenario, gameData }) : {};
    if (cnCombatContract) dataIdentity.cnCombat = {
      rulesetId: cnCombatContract.rulesetId,
      build: cnCombatContract.build,
      scheduling: cnCombatContract.scheduling,
      ...(scenario.sourceSnapshot?{sourceSnapshotId:scenario.sourceSnapshot.id,dataBuild:scenario.sourceSnapshot.dataBuild,mechanicsBuild:scenario.sourceSnapshot.mechanicsBuild,packageBuilds:scenario.sourceSnapshot.packageBuilds}:{}),
    };
    // hashCanonicalValue canonicalizes once. Pre-canonicalizing the same
    // multi-megabyte contract here duplicated that work on every edit.
    const inputProjection = computeHashes ? {
      schemaVersion: normalizedInput.schemaVersion,
      project: createCanonicalProjectInput(
        normalizedInput.project,
        gameData.kind === 'cn-headless-source' ? scenario.sourceSnapshot?.id ?? null : undefined,
      ),
      critical: scenario.combatScenario?.critical ?? null,
      dataIdentity,
      kiboAutoCastDerivationAuthority: projectKiboAutoCastDerivationRegistry(scenario.kiboAutoCastDerivationRegistry),
      switchTriggerGenerationAuthority: projectSwitchTriggerGenerationAuthority(scenario.switchTriggerGeneration),
      ...(cnCombatContract ? { cnCombatContract: normalizedInput.cnCombatContract } : {}),
    } : null;
    return {
      hashes: {
        algorithm: CANONICAL_HASH_ALGORITHM,
        input: computeHashes ? hashCanonicalValue(inputProjection) : null,
        data: computeHashes ? hashCanonicalValue(dataIdentity) : null,
      },
      dataIdentity,
    };
  }

  function validate(input, options = {}) {
    try {
      const compilation = compile(input, options);
      return {
        schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
        kind: 'azpr-canonical-headless-combat-validation',
        valid: true,
        issues: [],
        warnings: compilation.scenario.diagnostics?.validationWarnings ?? [],
        inputHash: compilation.hashes.input,
        dataHash: compilation.hashes.data,
      };
    } catch (error) {
      const issues = normalizeValidationIssues(error);
      return {
        schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
        kind: 'azpr-canonical-headless-combat-validation',
        valid: false,
        issues,
        warnings: [],
        inputHash: null,
        dataHash: null,
      };
    }
  }

  function simulate(input, options = {}) {
    const compilation = compile(input, options);
    const simulation = executeSimulation(compilation,options);
    const trace = createCanonicalCombatTrace({ compilation, simulation });
    const evaluation = createCanonicalCombatEvaluation(simulation);
    const computeHashes = options.skipCanonicalHashes !== true;
    const traceHash = computeHashes ? hashCanonicalValue(trace) : null;
    const buildHash = computeHashes ? hashCanonicalValue({
      objectiveContract:
        compilation.scenario.combatScenario?.objectiveContract ?? null,
      optimizationScenarioPolicy:
        compilation.scenario.combatScenario?.optimizationScenarioPolicy ?? null,
      jointAttackRuntime:
        compilation.scenario.combatScenario?.jointAttackRuntime ?? null,
      enemyProfile: compilation.scenario.enemy?.profile ?? null,
      kiboAutoCastDerivationAuthority:
        compilation.dataIdentity?.kiboAutoCastDerivationAuthority ?? null,
      switchTriggerGenerationAuthority:
        compilation.dataIdentity?.switchTriggerGenerationAuthority ?? null,
      headlessAssumptionContracts:
        compilation.dataIdentity.headlessAssumptionContracts ?? [],
      inputHash: compilation.hashes.input,
      dataHash: compilation.hashes.data,
      traceHash,
    }) : null;
    return {
      schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
      contractName: CANONICAL_HEADLESS_COMBAT_CORE_CONTRACT,
      kind: CANONICAL_HEADLESS_COMBAT_RUN_KIND,
      compilation,
      simulation,
      trace,
      evaluation,
      hashes: {
        ...compilation.hashes,
        trace: traceHash,
        evaluation: computeHashes ? hashCanonicalValue(evaluation) : null,
        build: buildHash,
      },
      traceHash,
      inputHash: compilation.hashes.input,
      dataHash: compilation.hashes.data,
    };
  }

  function simulateForCnReport(input,options={}){
    if(gameData.kind!=='cn-headless-source')throw new Error('CN combat reports require current CN source data');
    let at=performance.now();
    const compilation=compile(input,options);
    const compileMs=performance.now()-at;at=performance.now();
    const simulation=executeSimulation(compilation,options);
    const rawTrace=projectCnCombatTrace({compilation,simulation});
    const trace={cnCombat:options.canonicalizeTrace===false?rawTrace:canonicalizeValue(rawTrace)};
    const handoffGuides=projectHandoffs(compilation,simulation,options);
    return {compilation,simulation,trace,...(handoffGuides?{handoffGuides}:{}),
      performance:{compileMs,simulateMs:performance.now()-at}};
  }

  function handoffPrefixKey(compilation,options={}){
    const {captureCnTimelineReview:_captureCnTimelineReview,...semanticSimulationOptions}={
      ...simulationOptions,
      ...options.simulationOptions,
    };
    // The default Worker binds the authored request to fixed source assets.
    const requested=options.handoffKeyInput?.();
    const identity=options.handoffRequestIdentity?{
      source:compilation.scenario.sourceSnapshot,request:options.handoffRequestIdentity,
      observationMs:options.handoffObservationMs??compilation.project.time.durationMs,
    }:{
      project:createCanonicalProjectInput(
        requested ? normalizeCoreInput(requested).project : compilation.project,
        gameData.kind === 'cn-headless-source' ? compilation.scenario.sourceSnapshot?.id ?? null : undefined,
      ),
      contract:requested?.cnCombatContract??compilation.input.cnCombatContract,
    };
    return hashCanonicalValue({
      ...identity,
      compileOptions:{...compileOptions,...options.compileOptions},
      simulationOptions:semanticSimulationOptions,
    });
  }

  function projectHandoffs(compilation,simulation,options){
    if(!options.handoffQueries?.length)return null;
    const authoredWindow=options.handoffObservationMs;
    const extended=options.preferExtendedHandoffWindow&&authoredWindow!=null&&authoredWindow<compilation.scenario.time.durationMs;
    const lifecycles=simulation.cnActionProgramRuns?.mainSkillLifecycles;
    const deltas=simulation.threeValueRuntimeProjection?.runtimeStateSnapshots?.runtimeDeltas;
    // An extension used only for display can share the effective window's key.
    // Keep the short key and view when that window cuts off prefix evidence.
    const truncated=extended&&(compilation.scenario.actions.some(action=>action.startMs>=authoredWindow)||
      lifecycles?.some(life=>life.stoppedAtMs==null||life.stoppedAtMs>authoredWindow)||
      deltas?.some(delta=>delta.timeMs>authoredWindow));
    const handoffOptions=extended&&!truncated?{
      ...options,handoffObservationMs:undefined,handoffKeyInput:undefined,
    }:options;
    const prefixKey=handoffPrefixKey(compilation,handoffOptions);
    return projectCnHandoffGuides({result:{compilation,simulation},prefixKey,
      queries:options.handoffQueries,observationMs:handoffOptions.handoffObservationMs});
  }

  // On-demand full settlement for handoff verification without serializing
  // the report or reusing a preview checkpoint.
  function replayCnHandoffInput(input,options={}){
    if(gameData.kind!=='cn-headless-source')throw new Error('CN handoff replay requires current CN source data');
    const previous=timelinePrefix;
    timelinePrefix=null;
    try{
      const compilation=compileInternal(input,options,false);
      return {compilation,simulation:executeSimulation(compilation,options)};
    }finally{timelinePrefix=previous;}
  }

  // Same compiler, source-input validation and simulation as simulate().
  // Interactive editors need the resulting main lifetimes, not a second
  // serialization/hash of the full source contract and combat trace.
  function previewTimeline(input,options={}){
    if(gameData.kind!=='cn-headless-source')throw new Error('Timeline preview requires CN source data');
    let at=performance.now();
    const observations={};
    const compilation=compileInternal(input,options,false,observations);
    const compileMs=performance.now()-at;at=performance.now();
    const compileReadStatistics=nativePrefixReadStatistics;
    const previewOptions={...options,simulationOptions:{cnPreplanConstantBeforeDamage:true,...options.simulationOptions}};
    const simulated=withCnNativePrefixReadCache(()=>executeSimulation(compilation,previewOptions),{enabled:false});
    const simulation=simulated.value;
    const pets=simulation.cnActionProgramRuns?.nativePetCommands;
    const simulateMs=performance.now()-at;
    // The ordinary source DTO is small; do not compare against caller edits
    // to a project that was already observed by the previous compilation.
    timelinePrefix={...compilation,...observations,pendingDamageActions:simulation.cnPendingDamageActions,
      lifecycles:simulation.cnActionProgramRuns?.mainSkillLifecycles,...(observations.switchCheckpoint?
      {input:{...compilation.input,project:structuredClone(compilation.input.project)}}:{})};
    const projectAction=action=>Object.fromEntries(['id','actorId','skillId','skillLevel','startMs','endMs','durationMs']
      .filter(key=>action[key]!==undefined).map(key=>[key,action[key]]));
    return {report:{
      schemaVersion:1,kind:'cn-headless-timeline-preview',identity:compilation.dataIdentity.cnCombat,
      observationEndMs:compilation.scenario.time.durationMs,
      planningAdapter:structuredClone(compilation.scenario.sourceProject?.metadata?.planningAdapter??null),
      actions:compilation.scenario.actions.map(projectAction),
      controlBindings:projectCnControlBindings(compilation.scenario.actions),
      triggeredSkillCasts:structuredClone(simulation.cnTriggeredSkillCasts??[]),
      chargingInputs:structuredClone(simulation.cnActionBridges?.chargingPlans??[]),
      ...(pets?{nativePets:{receipts:pets.receipts.filter(row=>row.kind==='native-pet-skill-start'||row.kind==='native-pet-command-receipt'),
        stops:pets.stops},postCounterInputs:compilation.scenario.cnPostCounterInputDerivations?.filter(row=>row.jointStrike)}:{}),
      normalInputGestures:projectCnNormalInputGestures({scenario:compilation.scenario}),
      triggeredSkillGroups:projectCnTriggeredSkillGroups({scenario:compilation.scenario,lifecycles:simulation.cnActionProgramRuns?.mainSkillLifecycles}),
      triggeredSkillFragments:projectCnTriggeredSkillFragments({scenario:compilation.scenario,lifecycles:simulation.cnActionProgramRuns?.mainSkillLifecycles}),
      mainSkillLifecycles:structuredClone(simulation.cnActionProgramRuns?.mainSkillLifecycles??[]),
      sourceHandoffContexts:projectCnHandoffSourceContexts(compilation.scenario,simulation.cnActionProgramRuns?.mainSkillLifecycles),
      teamSwitches:projectCnTeamSwitches(compilation.scenario),
      playerSwitchState:simulation.cnActionProgramRuns?.playerSwitchState??null,
      playerSwitchExits:simulation.cnActionProgramRuns?.playerSwitchExits??null,
      displayFacts:structuredClone(compilation.scenario.cnTimelineDisplayFacts??[]),
      actionCompletions:projectCnActionCompletions({lifecycles:simulation.cnActionProgramRuns?.mainSkillLifecycles,
        displayFacts:compilation.scenario.cnTimelineDisplayFacts,
        deltas:simulation.threeValueRuntimeProjection?.runtimeStateSnapshots?.runtimeDeltas,pendingDamageActions:simulation.cnPendingDamageActions,
        rejectedDamageHits:simulation.cnRejectedTargetDamageHits,
        supersededDamageHits:simulation.cnSupersededDamageHits,
        contextualDamageHitKeys:getCnContextualDamageHitKeys({sourceDamageEvents:simulation.cnSourceDamageEvents,markPackets:simulation.cnCommonMarkPackets}),
        damageIdentities:projectCnStableDamageIdentities(simulation.cnBulletRuns?.journal),
        completionStops:projectCnCompletionStops(compilation.scenario,simulation.cnActionProgramRuns?.mainSkillLifecycles),
        observationEndMs:compilation.scenario.time.durationMs,
        nativePassiveCasts:simulation.cnActionProgramRuns?.journal??[],
        chargingInputs:simulation.cnActionBridges?.chargingPlans,
        triggeredSkillGroups:projectCnTriggeredSkillGroups({scenario:compilation.scenario,lifecycles:simulation.cnActionProgramRuns?.mainSkillLifecycles})}),
      pendingDamageActions:structuredClone(simulation.cnPendingDamageActions??[]),
      summonedItems:projectCnSummonedItems(simulation.cnActionProgramRuns?.journal),
      rejectedDamageHits:structuredClone(simulation.cnRejectedTargetDamageHits??[]),
      supersededDamageHits:structuredClone(simulation.cnSupersededDamageHits??[]),
      bulletShooters:(simulation.cnActionProgramRuns?.bulletShooters??[]).map(({updates,...shooter})=>({...shooter,updateCount:updates.length})),
      normalContinuations:projectCnNormalContinuations({scenario:compilation.scenario,contract:compilation.input.cnCombatContract,simulation}),
      handoffGuides:projectHandoffs(compilation,simulation,options)??Object.freeze([]),
      nativeCounters:structuredClone(simulation.cnNativeCounters??[]),
      stanceWindows:projectCnStanceWindows(compilation.scenario,simulation.cnBuffSkillIndices?.elementWindows),
      specialResources:projectCnHeroSpecialResources(compilation.scenario,simulation.cnNativeCounters),
      cooldownReadiness:structuredClone(simulation.cnCooldownReadiness??[]),
      spatialProjections:structuredClone(simulation.cnBulletRuns?.spatialProjections??[]),
      scope:'同一核心的占轴投影；完整战斗报告按需生成',wholeCharacterAccepted:false,
    },performance:{compileMs,simulateMs,extendedInputPrefix,prefixCacheRejectReason,nativePrefixReads:compileReadStatistics,
      simulatedSourceReads:simulated.statistics.observedSourceReads??null,
      ...(simulation.cnConstantBeforeDamagePlanStatistics?{constantBeforeDamagePlan:simulation.cnConstantBeforeDamagePlanStatistics}:{})}};
  }

  function executeSimulation(compilation,options){
    const executionOptions={
      ...simulationOptions,
      ...(options.simulationOptions ?? {}),
      ...(compilation.input.cnCombatContract
        ? { cnCombatContract: options.trustedContract === true ? compilation.input.cnCombatContract : cloneRuntimeData(compilation.input.cnCombatContract) } : {}),
    };
    if(executionOptions.cnPreplanConstantBeforeDamage&&(executionOptions.criticalRandomSource||executionOptions.actionCooldownEvaluationAdapter))
      executionOptions.cnPreplanConstantBeforeDamage=false;
    try{return simulateScenarioImpl(compilation.scenario,executionOptions);}
    catch(error){
      if(!executionOptions.cnPreplanConstantBeforeDamage||error.code!==CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK)throw error;
      // A late or omitted packet invalidates only the static event plan. The
      // same canonical engine reruns its original incremental callbacks.
      const result=simulateScenarioImpl(compilation.scenario,{...executionOptions,cnPreplanConstantBeforeDamage:false,
        cnCombatContract:cloneRuntimeData(compilation.input.cnCombatContract)});
      return {...result,cnConstantBeforeDamagePlanStatistics:{enabled:false,fallback:true,reason:error.message}};
    }
  }

  function evaluate(input, options = {}) {
    return isRun(input)
      ? input.evaluation
      : createCanonicalCombatEvaluation(
          isSimulationResult(input)
            ? input
            : simulate(input, options).simulation
        );
  }

  function explain(input, selector = {}, options = {}) {
    const run = isRun(input) ? input : simulate(input, options);
    return createCanonicalCombatExplanation(run, selector);
  }

  function acceptanceCatalog() {
    return getCharacterAcceptanceCatalog();
  }

  function acceptanceFor(ownerId) {
    return getCharacterAcceptanceEntry(ownerId);
  }

  function assertOptimizationReady(ownerId) {
    return assertCharacterIsOptimizationReady(ownerId);
  }

  return Object.freeze({
    schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
    contractName: CANONICAL_HEADLESS_COMBAT_CORE_CONTRACT,
    catalog,
    compile,
    validate,
    simulate,
    simulateForCnReport,
    handoffPrefixKey,
    replayCnHandoffInput,
    previewTimeline,
    evaluate,
    explain,
    acceptanceCatalog,
    acceptanceFor,
    assertOptimizationReady,
  });
}

export class CanonicalHeadlessCombatValidationError extends Error {
  constructor(issues) {
    super('Canonical headless combat input is invalid');
    this.name = 'CanonicalHeadlessCombatValidationError';
    this.issues = issues;
  }
}

export function createCanonicalCombatTrace({ compilation, simulation }) {
  const effectiveScenario =
    simulation.effectiveActionTimeline?.scenario ?? compilation.scenario;
  const verifiedRuntime = simulation.verifiedCombatRuntime ?? {};
  const specialRuntime = verifiedRuntime.specialResourceRuntime ?? {};
  const targetStateRuntime =
    specialRuntime.targetStateRuntime ??
    verifiedRuntime.targetStateRuntime ??
    {};
  const effectTimeline = simulation.effectTimeline ?? {};
  const kiboPassiveRuntimeStates =
    simulation.verifiedKiboPassiveGeneration?.runtimeStates ?? [];
  const attackChainContinuityWindows = projectAttackChainContinuityWindows(
    simulation.verifiedActionVariantRuntime?.activeSwitchWindows
  );
  const normalAttackSpecialContinuationCandidates =
    projectNormalAttackSpecialContinuationCandidates(
      simulation.verifiedActionVariantRuntime
        ?.normalAttackSpecialContinuationCandidates
    );
  const trace = {
    schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
    kind: 'azpr-canonical-combat-trace',
    dataIdentity: compilation.dataIdentity,
    scenario: {
      projectId: simulation.scenario?.projectId ?? null,
      projectName: simulation.scenario?.projectName ?? null,
      durationMs: simulation.scenario?.durationMs ?? 0,
      frameRate: Number(effectiveScenario.time?.fps) || 60,
      enemyId: simulation.scenario?.enemyId ?? null,
      enemyProfile: projectEnemyProfileIdentity(
        effectiveScenario.enemy?.profile
      ),
      actorIds: (effectiveScenario.actors ?? []).map(actor => actor.id),
      ...(effectiveScenario.combatScenario?.target == null
        ? {}
        : { targetPolicy: effectiveScenario.combatScenario.target }),
      ...(effectiveScenario.combatScenario?.optimizationScenarioPolicy == null
        ? {}
        : {
            optimizationScenarioPolicy:
              effectiveScenario.combatScenario.optimizationScenarioPolicy,
          }),
      ...(effectiveScenario.combatScenario?.objectiveContract == null
        ? {}
        : {
            objectiveContract:
              effectiveScenario.combatScenario.objectiveContract,
          }),
      ...(effectiveScenario.combatScenario?.jointAttackRuntime == null
        ? {}
        : {
            jointAttackRuntime:
              effectiveScenario.combatScenario.jointAttackRuntime,
          }),
      ...(effectiveScenario.kiboAutoCastDerivationRegistry == null
        ? {}
        : {
            kiboAutoCastDerivationAuthority:
              projectKiboAutoCastDerivationRegistry(
                effectiveScenario.kiboAutoCastDerivationRegistry
              ),
          }),
      switchTriggerGenerationAuthority: projectSwitchTriggerGenerationAuthority(
        effectiveScenario.switchTriggerGeneration
      ),
    },
    critical: effectiveScenario.combatScenario?.critical ?? null,
    headlessAssumptionContracts:
      compilation.dataIdentity.headlessAssumptionContracts ?? [],
    actions: (effectiveScenario.actions ?? []).map(projectTraceAction),
    cinematicTimeScale: projectCinematicTimeScaleRuntime(
      simulation.cinematicTimeScaleRuntime
    ),
    executionPlan: projectExecutionPlan(simulation.actionExecutionPlan),
    readiness: projectReadinessTimeline(simulation.actionReadinessTimeline),
    events: (simulation.eventLog ?? []).map(projectRuntimeEvent),
    damage: (simulation.damageTimeline ?? []).map(projectDamageEvent),
    resources: {
      actors: simulation.resourceTimeline ?? [],
      kibos: simulation.kiboResourceTimeline ?? [],
      special: [
        ...(specialRuntime.resourceEvents ?? []).map(projectRuntimeEvent),
        ...(specialRuntime.stateEvents ?? []).map(projectRuntimeEvent),
      ],
      tuningMarks: (
        simulation.verifiedTuningMarkGeneration?.events ??
        verifiedRuntime.tuningMarkRuntime?.events ??
        []
      ).map(projectTuningMarkEvent),
      tuningAcquisitionGates: (
        simulation.verifiedTuningMarkGeneration?.acquisitionGateResults ??
        verifiedRuntime.tuningMarkRuntime?.acquisitionGateResults ??
        []
      ).map(projectTuningAcquisitionGate),
    },
    state: {
      initial: verifiedRuntime.initialState ?? null,
      final: verifiedRuntime.finalState ?? null,
      targetEvents: (targetStateRuntime.events ?? []).map(projectRuntimeEvent),
      conditionalHitGroups: (targetStateRuntime.groupResults ?? []).map(
        projectConditionalHitGroup
      ),
      tuningConditionalHitGroups: (
        simulation.verifiedTuningMarkGeneration?.conditionalDamageResults ??
        verifiedRuntime.tuningMarkRuntime?.conditionalDamageResults ??
        []
      ).map(projectTuningConditionalHitGroup),
      tuningConsumeJudgments: (
        simulation.verifiedTuningMarkGeneration?.consumeJudgmentResults ??
        verifiedRuntime.tuningMarkRuntime?.consumeJudgmentResults ??
        []
      ).map(projectTuningConsumeJudgment),
      ...(kiboPassiveRuntimeStates.length > 0
        ? {
            kiboPassives: kiboPassiveRuntimeStates.map(
              projectKiboPassiveRuntimeState
            ),
          }
        : {}),
    },
    effects: {
      events: (effectTimeline.events ?? []).map(projectEffectEvent),
      intervals: (effectTimeline.intervals ?? []).map(projectEffectInterval),
      summary: effectTimeline.summary ?? null,
    },
    controlledActors: projectControlledActorTimeline(
      simulation.controlledActorTimeline
    ),
    variants: {
      selections: projectVariantSelections(
        simulation.verifiedActionVariantRuntime?.selectionByActionId
      ),
      ...(attackChainContinuityWindows.length > 0
        ? { attackChainContinuityWindows }
        : {}),
      ...(normalAttackSpecialContinuationCandidates.length > 0
        ? { normalAttackSpecialContinuationCandidates }
        : {}),
      stateEvents: (
        simulation.verifiedActionVariantRuntime?.stateEvents ?? []
      ).map(projectRuntimeEvent),
      resourceEvents: (
        simulation.verifiedActionVariantRuntime?.resourceEvents ?? []
      ).map(projectRuntimeEvent),
      companionEvents: (
        simulation.verifiedActionVariantRuntime?.companionEvents ?? []
      ).map(projectRuntimeEvent),
      companionAttacks: (
        simulation.verifiedActionVariantRuntime?.companionAttackTransactions ??
        []
      ).map(projectCompanionAttack),
    },
    summary: simulation.summary,
    diagnostics: projectDiagnostics(simulation),
    ...(simulation.cnShieldSettlement ? {cnCombat:projectCnCombatTrace({compilation,simulation})} : {}),
  };
  return canonicalizeValue(trace);
}

function projectCnCombatTrace({compilation,simulation}){
  const bulletRuns=simulation.cnBulletRuns;
  return {
    identity:compilation.dataIdentity.cnCombat??null,
    threeValue:simulation.threeValueRuntimeProjection?.runtimeStateSnapshots??null,
    ...Object.fromEntries(Object.entries(simulation).filter(([key])=>key.startsWith('cn'))),
    ...(bulletRuns?.journal?{cnBulletRuns:{...bulletRuns,journal:bulletRuns.journal.filter(row=>row.kind!=='source-bullet-actuation-identity')}}:{}),
  };
}

function projectCinematicTimeScaleRuntime(runtime) {
  if (!runtime) return null;
  return {
    schemaVersion: runtime.schemaVersion ?? null,
    contractName: runtime.contractName ?? null,
    status: runtime.status ?? null,
    wallClockPolicy: runtime.wallClockPolicy ?? null,
    scoreClockPolicy: runtime.scoreClockPolicy ?? null,
    dungeonTimerPolicy: runtime.dungeonTimerPolicy ?? null,
    actorClockPolicy: runtime.actorClockPolicy ?? null,
    enemyClockPolicy: runtime.enemyClockPolicy ?? null,
    actionOccupancyPolicy: runtime.actionOccupancyPolicy ?? null,
    disabledByRuntimeMode: runtime.disabledByRuntimeMode === true,
    windows: (runtime.windows ?? []).map(window => ({
      actionId: window.actionId ?? null,
      actorId: window.actorId ?? null,
      skillId: window.skillId ?? null,
      actionKind: window.actionKind ?? null,
      startMs: window.startMs ?? null,
      endMs: window.endMs ?? null,
      durationMs: window.durationMs ?? null,
      scaleMode: window.scaleMode ?? null,
      campTypeFilter: window.campTypeFilter ?? null,
      entityTypeFilter: window.entityTypeFilter ?? null,
      affectsEnemyMonsterClock: window.affectsEnemyMonsterClock === true,
      affectsPlayerHeroClock: window.affectsPlayerHeroClock === true,
      sourceIdentity: window.sourceIdentity ?? null,
    })),
    enemyPauseWindows: (runtime.enemyPauseWindows ?? []).map(window => ({
      startMs: window.startMs ?? null,
      endMs: window.endMs ?? null,
      durationMs: window.durationMs ?? null,
      sourceActionIds: window.sourceActionIds ?? [],
      sourceSkillIds: window.sourceSkillIds ?? [],
      sourceIdentities: window.sourceIdentities ?? [],
    })),
    unresolved: runtime.unresolved ?? [],
    complete: runtime.complete === true,
    applied: runtime.applied === true,
    summary: runtime.summary ?? null,
  };
}

function projectTraceAction(action) {
  const derivation = projectActionDerivation(action);
  return {
    id: action.id,
    type: action.type,
    name: action.name,
    actionKind: action.actionKind ?? null,
    actorId: action.actorId ?? null,
    targetId: action.targetId ?? null,
    skillId: action.skillId ?? null,
    startMs: action.startMs,
    durationMs: action.durationMs,
    sourceSequenceIndex: action.sourceSequenceIndex ?? null,
    sourceSequencePath: action.sourceSequencePath ?? null,
    sourceSequenceSource: action.sourceSequenceSource ?? null,
    controlSkillId:
      action.selectedActionForm?.controlSkillId ??
      action.actionVariantResolution?.controlSkillId ??
      action.attackInput?.controlSkillId ??
      null,
    subSkillIndex:
      action.selectedActionForm?.subSkillIndex ??
      action.attackInput?.selectedSubSkillIndex ??
      action.controlSubSkillIndex ??
      null,
    semanticName:
      action.actionVariantResolution?.semanticName ??
      action.selectedActionForm?.semanticName ??
      null,
    sourceEvidenceStatus: action.sourceEvidenceStatus ?? null,
    scenarioRuntimeStatus: action.scenarioRuntimeStatus ?? null,
    ...(derivation == null ? {} : { derivation }),
    ...(action.switchExitTailPolicy == null
      ? {}
      : {
          switchExitTailPolicy: projectVerifiedSwitchExitTailPolicy(
            action.switchExitTailPolicy
          ),
        }),
    ...(action.attackGroupId == null
      ? {}
      : {
          attackGroupId: action.attackGroupId,
          attackSequenceIndex: action.attackSequenceIndex ?? null,
          attackSequenceTotal: action.attackSequenceTotal ?? null,
          attackInputChainIdentity: action.attackInputChainIdentity ?? null,
          attackInputIdentity: action.attackInput?.identity ?? null,
          attackInputAnimationDurationFrames:
            action.attackInput?.animationDurationFrames ?? null,
          attackInputDurationBasis: action.attackInput?.durationBasis ?? null,
          attackInputSourceIdentity: action.attackInput?.sourceIdentity ?? null,
          attackInputLinkTimingStatus:
            action.attackInput?.linkTimingStatus ?? null,
          attackInputLinkWindow: action.attackInput?.linkWindow
            ? {
                kind: action.attackInput.linkWindow.kind ?? null,
                startFrame: action.attackInput.linkWindow.startFrame ?? null,
                endFrame: action.attackInput.linkWindow.endFrame ?? null,
                targetControlSkillId:
                  action.attackInput.linkWindow.targetControlSkillId ?? null,
                targetSubSkillIndex:
                  action.attackInput.linkWindow.targetSubSkillIndex ?? null,
                allowAttack: action.attackInput.linkWindow.allowAttack ?? null,
                sourceIdentity:
                  action.attackInput.linkWindow.sourceIdentity ?? null,
              }
            : null,
        }),
    hitOverrides: action.hitOverrides ?? {},
  };
}

function projectActionDerivation(action) {
  if (action?.autoCastRule != null) {
    const rule = action.autoCastRule;
    return {
      schemaVersion: rule.schemaVersion ?? null,
      contractName: rule.contractName ?? null,
      kind: rule.kind ?? null,
      source: rule.source ?? null,
      sourceIdentity: rule.sourceIdentity ?? null,
      derivationHash: rule.derivationHash ?? null,
      actionId: rule.actionId ?? null,
      ownerSlotId: rule.ownerSlotId ?? null,
      canonicalOwnerSlotId: rule.canonicalOwnerSlotId ?? null,
      ownerActorId: rule.ownerActorId ?? null,
      ownerCharacterId: rule.ownerCharacterId ?? null,
      kiboId: rule.kiboId ?? null,
      publicActionId: rule.publicActionId ?? null,
      actionKind: rule.actionKind ?? null,
      scheduledFrame: rule.scheduledFrame ?? null,
      sequenceIndex: rule.sequenceIndex ?? null,
      sourceSequencePath: rule.sourceSequencePath ?? null,
      sourceSequenceSource: rule.sourceSequenceSource ?? null,
      controlledIntervalIdentity: rule.controlledIntervalIdentity ?? null,
      controlledIntervalStartFrame: rule.controlledIntervalStartFrame ?? null,
      controlledIntervalEndFrame: rule.controlledIntervalEndFrame ?? null,
      switchExitTailStatus: rule.switchExitTailStatus ?? null,
      switchBoundaryFrame: rule.switchBoundaryFrame ?? null,
      switchTransitionId: rule.switchTransitionId ?? null,
      switchBoundarySourceSequencePath:
        rule.switchBoundarySourceSequencePath ?? null,
      switchExitTailPolicyHash: rule.switchExitTailPolicyHash ?? null,
      mappingIdentity: rule.mappingIdentity ?? null,
      mechanicsPackageId: rule.mechanicsPackageId ?? null,
      mechanicsPackageHash: rule.mechanicsPackageHash ?? null,
      catalogHash: rule.catalogHash ?? null,
      trigger: rule.trigger ?? null,
      triggerTag: rule.triggerTag ?? null,
      arbitrationPolicy: rule.arbitrationPolicy ?? null,
      evidenceStatus: rule.evidenceStatus ?? null,
    };
  }
  if (action?.derivedAction != null || action?.switchTriggerBinding != null) {
    const declaration = action.derivedAction ?? {};
    const binding = action.switchTriggerBinding ?? {};
    return {
      schemaVersion: declaration.schemaVersion ?? null,
      contractName: binding.contractName ?? null,
      kind: declaration.kind ?? null,
      parentActionId:
        declaration.parentActionId ?? action.parentActionId ?? null,
      bindingId: declaration.bindingId ?? binding.bindingId ?? null,
      triggerPhase: binding.triggerPhase ?? null,
      ownerActorId: binding.starCarryOwnerId ?? action.actorId ?? null,
      ownerCharacterId: binding.starCarryOwnerCharacterId ?? null,
      sourceIdentity: binding.sourceIdentity ?? null,
      sourceIdentities: [...(binding.sourceIdentities ?? [])],
      readOnly: declaration.readOnly === true && action.readOnly === true,
    };
  }
  return null;
}

function projectExecutionPlan(plan = {}) {
  return {
    status: plan.status ?? null,
    actions: (plan.actions ?? []).map(entry => ({
      actionId: entry.actionId,
      status: entry.status,
      execute: entry.execute,
      executionIndex: entry.executionIndex,
      sourceSequenceIndex: entry.sourceSequenceIndex ?? null,
      sourceSequencePath: entry.sourceSequencePath ?? null,
      sourceSequenceSource: entry.sourceSequenceSource ?? null,
      startMs: entry.startMs,
      durationMs: entry.durationMs,
      readinessStatus: entry.readinessStatus,
      diagnosticIds: entry.diagnosticIds ?? [],
      violationCodes: entry.violationCodes ?? [],
      unresolvedCodes: entry.unresolvedCodes ?? [],
      skipReason: entry.skipReason ?? null,
    })),
    summary: plan.summary ?? null,
  };
}

function projectReadinessTimeline(timeline = {}) {
  return {
    status: timeline.status ?? null,
    actions: (timeline.actions ?? []).map(entry => ({
      actionId: entry.actionId,
      status: entry.status,
      executable: entry.executable,
      diagnosticIds: entry.diagnosticIds ?? [],
      violationCodes: entry.violationCodes ?? [],
      unresolvedCodes: entry.unresolvedCodes ?? [],
      cooldown: projectCooldownReadiness(entry.cooldown),
    })),
    cooldownWindows: (timeline.cooldownWindows ?? []).map(cooldownWindow => ({
      actionId: cooldownWindow.actionId,
      runtimeOwnerIdentity: cooldownWindow.runtimeOwnerIdentity ?? null,
      ownerId: cooldownWindow.ownerId ?? null,
      skillId: cooldownWindow.skillId ?? null,
      chargeIndex: cooldownWindow.chargeIndex ?? null,
      cooldownCount: cooldownWindow.cooldownCount ?? null,
      startMs: cooldownWindow.startMs,
      endMs: cooldownWindow.endMs,
      status: cooldownWindow.status ?? null,
      cooldownReductionTransactionIds:
        cooldownWindow.cooldownReductionTransactionIds ?? [],
    })),
    cooldownReductionTransactions: (
      timeline.cooldownReductionTransactions ?? []
    ).map(transaction => ({
      eventIdentity: transaction.eventIdentity ?? null,
      status: transaction.status ?? null,
      timeMs: transaction.timeMs ?? null,
      sourceActionId: transaction.sourceActionId ?? null,
      sourceElementId: transaction.sourceElementId ?? null,
      sourceSequencePath: transaction.sourceSequencePath ?? null,
      slot: transaction.slot ?? null,
      cdRecoveryType: transaction.cdRecoveryType ?? null,
      targetSkillId: transaction.targetSkillId ?? null,
      targetChargeIndex: transaction.targetChargeIndex ?? null,
      cooldownType: transaction.cooldownType ?? null,
      beforeChargeCount: transaction.beforeChargeCount ?? null,
      afterChargeCount: transaction.afterChargeCount ?? null,
      beforeCoolTimeMs: transaction.beforeCoolTimeMs ?? null,
      afterCoolTimeMs: transaction.afterCoolTimeMs ?? null,
      beforeSharedTimerRunning: transaction.beforeSharedTimerRunning ?? null,
      afterSharedTimerRunning: transaction.afterSharedTimerRunning ?? null,
      beforeReadyAtMs: transaction.beforeReadyAtMs ?? null,
      afterReadyAtMs: transaction.afterReadyAtMs ?? null,
      nextReadyAtMs: transaction.nextReadyAtMs ?? null,
      appliedReductionMs: transaction.appliedReductionMs ?? null,
      discardedReductionMs: transaction.discardedReductionMs ?? null,
      restoredChargeCount: transaction.restoredChargeCount ?? 0,
      consumed: transaction.consumed === true,
      appliedToSimulationResults:
        transaction.appliedToSimulationResults === true,
    })),
    cooldownState: (timeline.cooldownState ?? []).map(state => ({
      runtimeOwnerIdentity: state.runtimeOwnerIdentity ?? null,
      ownerId: state.ownerId ?? null,
      skillId: state.skillId ?? null,
      cooldownIdentity: state.cooldownIdentity ?? null,
      cooldownType: state.cooldownType ?? null,
      fullCooldownMs: state.fullCooldownMs ?? null,
      chargeMaxCount: state.chargeMaxCount ?? null,
      currentChargeCount: state.currentChargeCount ?? null,
      coolTimeMs: state.coolTimeMs ?? null,
      sharedTimerRunning: state.sharedTimerRunning === true,
      nextReadyAtMs: state.nextReadyAtMs ?? null,
      lastSettlementTimeMs: state.lastSettlementTimeMs ?? null,
      lastSettlementIdentity: state.lastSettlementIdentity ?? null,
      lastCooldownReductionTransactionId:
        state.lastCooldownReductionTransactionId ?? null,
      missingChargeSourceActionIds: state.missingChargeSourceActionIds ?? [],
      charges: (state.charges ?? []).map(charge => ({
        chargeIndex: charge.chargeIndex ?? null,
        readyAtMs: charge.readyAtMs ?? null,
        sourceActionId: charge.sourceActionId ?? null,
        cooldownReductionTransactionIds:
          charge.cooldownReductionTransactionIds ?? [],
      })),
    })),
    summary: timeline.summary ?? null,
  };
}

function projectCooldownReadiness(cooldown) {
  if (!cooldown) return null;
  const projectChargeState = state =>
    state
      ? {
          cooldownType: state.cooldownType ?? null,
          fullCooldownMs: state.fullCooldownMs ?? null,
          chargeMaxCount: state.chargeMaxCount ?? null,
          currentChargeCount: state.currentChargeCount ?? null,
          availableCount: state.availableCount ?? null,
          coolTimeMs: state.coolTimeMs ?? null,
          sharedTimerRunning: state.sharedTimerRunning === true,
          nextReadyAtMs: state.nextReadyAtMs ?? null,
          lastSettlementTimeMs: state.lastSettlementTimeMs ?? null,
          lastSettlementIdentity: state.lastSettlementIdentity ?? null,
          lastCooldownReductionTransactionId:
            state.lastCooldownReductionTransactionId ?? null,
          missingChargeSourceActionIds:
            state.missingChargeSourceActionIds ?? [],
          cooldownReductionTransactionIds:
            state.cooldownReductionTransactionIds ?? [],
        }
      : null;
  return {
    status: cooldown.status ?? null,
    cooldownMs: cooldown.cooldownMs ?? null,
    cooldownCount: cooldown.cooldownCount ?? null,
    cooldownType: cooldown.cooldownType ?? null,
    availableBefore: cooldown.availableBefore ?? null,
    availableAfter: cooldown.availableAfter ?? null,
    consumedChargeIndex: cooldown.consumedChargeIndex ?? null,
    nextReadyAtMs: cooldown.nextReadyAtMs ?? null,
    windowId: cooldown.windowId ?? null,
    chargeStateBefore: projectChargeState(cooldown.chargeStateBefore),
    chargeStateAfter: projectChargeState(cooldown.chargeStateAfter),
    cooldownReductionTransactionIds: (
      cooldown.cooldownReductionTransactions ?? []
    ).map(transaction => transaction.eventIdentity ?? null),
  };
}

function projectRuntimeEvent(event = {}) {
  return {
    id: event.id ?? event.eventId ?? null,
    type: event.type ?? event.kind ?? null,
    timeMs: event.timeMs ?? null,
    absoluteFrame: event.absoluteFrame ?? event.frameIndex ?? null,
    runtimePhase: event.runtimePhase ?? null,
    runtimePhasePriority: event.runtimePhasePriority ?? null,
    runtimePriority: event.runtimePriority ?? null,
    runtimeSequenceIndex: event.runtimeSequenceIndex ?? null,
    sourceSequencePath: event.sourceSequencePath ?? null,
    actionId: event.actionId ?? null,
    actorId: event.actorId ?? null,
    targetId: event.targetId ?? null,
    payload: projectRuntimePayload(event.payload),
  };
}

function projectRuntimePayload(payload = null) {
  if (!payload || typeof payload !== 'object') return payload;
  const result = {};
  const scalarKeys = [
    'eventType',
    'actionName',
    'actionType',
    'skillId',
    'ownerKind',
    'ownerId',
    'runtimeOwnerIdentity',
    'kiboId',
    'sourceActorId',
    'sourceKiboId',
    'sourceSlotId',
    'sourcePosition',
    'companionIdentity',
    'companionUnitId',
    'companionRevision',
    'attackIdentity',
    'attackCount',
    'startsAtMs',
    'targetActorId',
    'targetKind',
    'targetKiboId',
    'targetSlotId',
    'targetPosition',
    'fromActorId',
    'afterActorId',
    'resource',
    'resourceIdentity',
    'stateIdentity',
    'stateElementId',
    'stateName',
    'effectId',
    'effectIdentity',
    'rootEffectId',
    'rootElementId',
    'healElementId',
    'passiveSkillId',
    'passiveName',
    'elementId',
    'hitIdentity',
    'hitKey',
    'hitIndex',
    'hitSkillId',
    'operation',
    'reason',
    'status',
    'confidence',
    'change',
    'requestedChange',
    'requestedHeal',
    'appliedHeal',
    'overheal',
    'beforeValue',
    'afterValue',
    'currentValue',
    'maxValue',
    'maximum',
    'frameIndex',
    'tickIndex',
    'thresholdMs',
    'intervalMs',
    'conditionMatched',
    'coefficientRaw',
    'baseFormulaValue',
    'baseNominalHeal',
    'sourceMaxHp',
    'sourceShootHealUpRaw',
    'targetSufferHealUpRaw',
    'healUpFactor',
    'globalMultiplier',
    'roundingPolicy',
    'configuredPostFunctionRuntimeStatus',
    'sourceAttributionStatus',
    'sourceSelectionPolicy',
    'durationMs',
    'cooldownMs',
    'baseCooldownMs',
    'endsAtMs',
    'cooldownCount',
    'stateDurationMs',
    'expiresAtMs',
    'layers',
    'stacks',
    'appliedToCalculators',
    'applied',
    'watcherIdentity',
    'armHitIdentity',
    'armedAtMs',
    'triggerTimeMs',
    'remainingTriggerCount',
    'triggerEvent',
    'armOrder',
    'boundary',
    'effectBoundary',
    'effectDurationMs',
    'appliedAssumptionIdentity',
    'appliedAssumptionVersion',
    'appliedAssumptionHash',
    'pairIdentity',
    'actorActionId',
    'kiboActionId',
    'mappingIdentity',
    'kiboResolutionIdentity',
    'anchorHitIdentity',
    'anchorRelativeFrame',
    'anchorAbsoluteFrame',
    'threshold',
    'currentToughness',
    'forceBreak',
    'runtimeContractId',
    'runtimeContractHash',
    'runtimeBindingHash',
    'jointAttackCalculatedToughnessDamage',
    'jointAttackPairIdentity',
    'jointAttackAnchorFrame',
    'jointAttackKiboAnchorHit',
  ];
  for (const key of scalarKeys) {
    if (payload[key] !== undefined) result[key] = payload[key];
  }
  for (const key of [
    'diagnosticIds',
    'violationCodes',
    'unresolvedCodes',
    'unresolvedReasons',
  ]) {
    if (Array.isArray(payload[key])) result[key] = payload[key];
  }
  for (const key of [
    'appliedTargetIds',
    'appliedEffectIdentities',
    'candidateWindowIdentities',
    'anchorHitIdentities',
    'fallbackApplications',
    'settlementOrder',
    'costActionIds',
  ]) {
    if (Array.isArray(payload[key])) result[key] = payload[key];
  }
  if (payload.sourceIdentity != null) {
    result.sourceIdentity = projectSourceIdentity(payload.sourceIdentity);
  }
  if (Array.isArray(payload.contributingSources)) {
    result.contributingSources = payload.contributingSources.map(source => ({
      sourceActorId: source.sourceActorId ?? null,
      sourceActorName: source.sourceActorName ?? null,
      sourceKiboId: source.sourceKiboId ?? null,
      sourceSlotId: source.sourceSlotId ?? null,
      sourcePosition: source.sourcePosition ?? null,
    }));
  }
  if (payload.formulaSource != null) {
    result.formulaSource = payload.formulaSource;
  }
  if (Array.isArray(payload.valueShields)) {
    result.valueShields = payload.valueShields;
  }
  if (payload.formulaAttributeTrace != null) {
    result.formulaAttributeTrace = payload.formulaAttributeTrace;
  }
  if (payload.targetMaximumHpResolution != null) {
    result.targetMaximumHpResolution = payload.targetMaximumHpResolution;
  }
  if (payload.formulaAttributeResolution != null) {
    result.formulaAttributeResolution = payload.formulaAttributeResolution;
  }
  if (payload.sameTimeVitalOrderConflict != null) {
    result.sameTimeVitalOrderConflict = payload.sameTimeVitalOrderConflict;
  }
  if (payload.stateTransaction != null) {
    result.stateTransaction = payload.stateTransaction;
  }
  if (payload.admissionCursor != null) {
    result.admissionCursor = payload.admissionCursor;
  }
  if (payload.eligibilityCursor != null) {
    result.eligibilityCursor = payload.eligibilityCursor;
  }
  if (payload.before != null)
    result.before = projectEffectState(payload.before);
  if (payload.after != null) result.after = projectEffectState(payload.after);
  return result;
}

function projectDamageEvent(event = {}) {
  const formula = event.formulaBreakdown ?? {};
  const verifiedResult = formula.verifiedResult ?? {};
  return {
    eventType: event.eventType ?? null,
    stateEventKind: event.stateEventKind ?? null,
    timeMs: event.timeMs,
    absoluteFrame: event.absoluteFrame ?? null,
    runtimePhase: event.runtimePhase ?? null,
    runtimePhasePriority: event.runtimePhasePriority ?? null,
    runtimePriority: event.runtimePriority ?? null,
    runtimeSequenceIndex: event.runtimeSequenceIndex ?? null,
    actionId: event.actionId,
    actorId: event.actorId,
    targetId: event.targetId,
    hitIdentity:
      event.hitIdentity ??
      event.anchorHitIdentity ??
      formula.randomBranch?.hitIdentity ??
      null,
    hitKey: event.hitKey ?? null,
    hitIndex: event.hitIndex ?? null,
    hitSkillId: event.hitSkillId ?? null,
    elementId: event.elementId ?? null,
    elementalType: event.elementalType ?? null,
    sourceSequencePath: Array.isArray(event.sourceSequencePath)
      ? [...event.sourceSequencePath]
      : null,
    rawDamage: event.rawDamage ?? 0,
    requestedHpDamage: event.requestedHpDamage ?? null,
    effectiveHpDamage: event.effectiveHpDamage ?? event.rawDamage ?? 0,
    overkill: event.overkill ?? 0,
    inBreakForHpDamage: event.inBreakForHpDamage ?? null,
    hpDamageMultiplier: event.hpDamageMultiplier ?? null,
    toughnessBefore: event.toughnessBefore ?? null,
    toughnessAfter: event.toughnessAfter ?? null,
    breakTriggered: event.breakTriggered === true,
    deathTriggered: event.deathTriggered === true,
    deathState: event.deathState ?? null,
    pairIdentity: event.pairIdentity ?? event.jointAttackPairIdentity ?? null,
    jointAttackPairIdentity: event.jointAttackPairIdentity ?? null,
    jointAttackCalculatedToughnessDamage:
      event.jointAttackCalculatedToughnessDamage ?? null,
    jointAttackAnchorFrame: event.jointAttackAnchorFrame === true,
    jointAttackKiboAnchorHit: event.jointAttackKiboAnchorHit === true,
    mappingIdentity: event.mappingIdentity ?? null,
    kiboResolutionIdentity: event.kiboResolutionIdentity ?? null,
    sourceKiboId: event.sourceKiboId ?? null,
    passiveSkillId: event.passiveSkillId ?? null,
    battleEffectDot: event.battleEffectDot === true,
    kiboPassiveDerivedDot: event.kiboPassiveDerivedDot === true,
    tuningKind: event.tuningKind ?? null,
    tuningProfileKey: event.profileKey ?? null,
    tuningMarkId: event.markId ?? null,
    tuningMarkCount: event.markCount ?? null,
    anchorHitIdentity: event.anchorHitIdentity ?? null,
    ...(Array.isArray(event.anchorHitIdentities)
      ? { anchorHitIdentities: [...event.anchorHitIdentities] }
      : {}),
    anchorRelativeFrame: event.anchorRelativeFrame ?? null,
    anchorAbsoluteFrame: event.anchorAbsoluteFrame ?? null,
    runtimeContractId: event.runtimeContractId ?? null,
    runtimeContractHash: event.runtimeContractHash ?? null,
    runtimeBindingHash: event.runtimeBindingHash ?? null,
    stateTransaction: event.stateTransaction ?? null,
    ...(Array.isArray(event.settlementOrder)
      ? { settlementOrder: [...event.settlementOrder] }
      : {}),
    settlementCursor: event.settlementCursor ?? null,
    toughnessDamage: event.toughnessDamage ?? 0,
    formula: {
      version: event.formulaVersion ?? null,
      status: formula.status ?? null,
      expression: formula.expression ?? null,
      result: formula.result ?? null,
      randomBranch: formula.randomBranch ?? null,
      verifiedResult: {
        mode: verifiedResult.mode ?? null,
        value: verifiedResult.value ?? null,
        preDefenseValue:
          verifiedResult.trace?.find(
            step => step?.name === 'world_event_conflict'
          )?.value ?? null,
        raw: verifiedResult.raw ?? null,
        preShieldRaw: verifiedResult.preShieldRaw ?? null,
        integer: verifiedResult.integer ?? null,
        expectedCritical: verifiedResult.expectedCritical ?? null,
      },
      weaknessResult: projectNumericRecord(formula.weaknessResult),
      sourceIdentity: projectSourceIdentity(formula.sourceIdentity),
    },
  };
}

function projectEffectEvent(event = {}) {
  return {
    eventId: event.eventId ?? event.id ?? null,
    actionId: event.actionId ?? null,
    timeMs: event.timeMs ?? null,
    absoluteFrame: event.absoluteFrame ?? event.frameIndex ?? null,
    runtimePhase: event.runtimePhase ?? null,
    runtimePriority: event.runtimePriority ?? null,
    runtimeSequenceIndex: event.runtimeSequenceIndex ?? null,
    sourceSequencePath: Array.isArray(event.sourceSequencePath)
      ? [...event.sourceSequencePath]
      : null,
    sameFrameVisibility: event.sameFrameVisibility ?? null,
    effectId: event.effectId ?? null,
    effectName: event.effectName ?? null,
    operation: event.operation ?? event.kind ?? null,
    ownerId: event.ownerId ?? null,
    targetKind: event.targetKind ?? null,
    targetId: event.targetId ?? null,
    previousTargetId: event.previousTargetId ?? event.before?.targetId ?? null,
    nextTargetId: event.nextTargetId ?? event.after?.targetId ?? null,
    controlledActorTransitionId: event.controlledActorTransitionId ?? null,
    stackChange: event.stackChange ?? null,
    appliedAssumptionIdentity: event.appliedAssumptionIdentity ?? null,
    appliedAssumptionVersion: event.appliedAssumptionVersion ?? null,
    appliedAssumptionHash: event.appliedAssumptionHash ?? null,
    before: projectEffectState(event.before),
    after: projectEffectState(event.after),
    modifiers: (event.modifiers ?? []).map(projectEffectModifier),
    sourceIdentity: projectSourceIdentity(event.sourceIdentity),
  };
}

function projectEffectInterval(interval = {}) {
  return {
    intervalId: interval.intervalId ?? interval.id ?? null,
    actionId: interval.actionId ?? null,
    effectId: interval.effectId ?? null,
    effectName: interval.effectName ?? null,
    ownerId: interval.ownerId ?? null,
    targetKind: interval.targetKind ?? null,
    targetId: interval.targetId ?? null,
    startMs: interval.startMs ?? null,
    endMs: interval.endMs ?? null,
    stacks: interval.stacks ?? interval.stackCount ?? null,
    status: interval.status ?? null,
    sourceIdentity: projectSourceIdentity(interval.sourceIdentity),
  };
}

function projectEffectState(state = null) {
  if (!state || typeof state !== 'object') return state;
  return {
    targetId: state.targetId ?? null,
    stacks: state.stacks ?? null,
    expiresAtMs: state.expiresAtMs ?? null,
    inheritType: state.inheritType ?? null,
    formulaSourceActorId: state.formulaSourceActorId ?? null,
    effectAdderActorId: state.effectAdderActorId ?? null,
    effectInstanceId: state.effectInstanceId ?? null,
    appliedAssumptionIdentity: state.appliedAssumptionIdentity ?? null,
    appliedAssumptionVersion: state.appliedAssumptionVersion ?? null,
    appliedAssumptionHash: state.appliedAssumptionHash ?? null,
  };
}

function projectEffectModifier(modifier = {}) {
  return {
    kind: modifier.kind ?? null,
    attributeId: modifier.attributeId ?? null,
    bucket: modifier.bucket ?? null,
    valueRaw: modifier.valueRaw ?? null,
    formulaFamily: modifier.formulaResult?.family ?? null,
    formulaValue: modifier.formulaResult?.value ?? null,
  };
}

function projectTuningMarkEvent(event = {}) {
  return {
    eventIdentity: event.eventIdentity ?? event.id ?? null,
    actionId: event.actionId ?? null,
    timeMs: event.timeMs ?? null,
    frameIndex: event.frameIndex ?? null,
    kind: event.kind ?? null,
    profileKey: event.profileKey ?? null,
    markId: event.markId ?? null,
    before: event.before ?? null,
    delta: event.delta ?? null,
    after: event.after ?? null,
    maximum: event.maximum ?? null,
    sourceSequencePath: event.sourceSequencePath ?? null,
    sourceIdentity: projectSourceIdentity(event.sourceIdentity),
  };
}

function projectTuningAcquisitionGate(result = {}) {
  return {
    actionId: result.actionId ?? null,
    effectIdentity: result.effectIdentity ?? null,
    timeMs: result.timeMs ?? null,
    gateKind: result.gate?.kind ?? null,
    groupIdentity: result.gate?.groupIdentity ?? null,
    hitIndex: result.gate?.hitIndex ?? null,
    hitIdentities: [...(result.hitIdentities ?? [])],
    candidateCount: result.candidateCount ?? null,
    landedCount: result.landedCount ?? null,
    passed: result.passed === true,
    sourceIdentity: projectSourceIdentity(result.sourceIdentity),
  };
}

function projectTuningConditionalHitGroup(result = {}) {
  return {
    actionId: result.actionId ?? null,
    actorId: result.actorId ?? null,
    groupIdentity: result.groupIdentity ?? null,
    timeMs: result.timeMs ?? null,
    hitIndex: result.hitIndex ?? null,
    sourceKind: result.sourceKind ?? null,
    sourceHitIdentity: result.sourceHitIdentity ?? null,
    markId: result.markId ?? null,
    markCountAtJudgment: result.markCountAtJudgment ?? null,
    minimumStacks: result.minimumStacks ?? null,
    selectedBranch: result.selectedBranch ?? null,
    selectedElementId: result.selectedElementId ?? null,
    landed: result.landed === true,
    applied: result.applied === true,
    companionUnitId: result.companionUnitId ?? null,
    ownership: result.ownership ?? null,
    status: result.status ?? null,
    sourceIdentity: projectSourceIdentity(result.sourceIdentity),
  };
}

function projectTuningConsumeJudgment(result = {}) {
  return {
    eventIdentity: result.eventIdentity ?? null,
    actionId: result.actionId ?? null,
    actorId: result.actorId ?? null,
    timeMs: result.timeMs ?? null,
    absoluteFrame: result.absoluteFrame ?? null,
    controlSkillId: result.controlSkillId ?? null,
    subSkillIndex: result.subSkillIndex ?? null,
    effectIdentity: result.effectIdentity ?? null,
    judgmentGroupIdentity: result.judgmentGroupIdentity ?? null,
    judgmentElementId: result.judgmentElementId ?? null,
    judgmentPathId: result.judgmentPathId ?? null,
    triggerFrame: result.triggerFrame ?? null,
    behaviorPathId: result.behaviorPathId ?? null,
    markId: result.markId ?? null,
    markCountAtJudgment: result.markCountAtJudgment ?? null,
    minimumStacks: result.minimumStacks ?? null,
    maximumStacks: result.maximumStacks ?? null,
    consumedCount: result.consumedCount ?? 0,
    selectedPriorityCandidate: result.selectedPriorityCandidate ?? null,
    candidateStates: structuredClone(result.candidateStates ?? []),
    executed: result.executed === true,
    applied: result.applied === true,
    status: result.status ?? null,
    sourceIdentity: projectSourceIdentity(result.sourceIdentity),
  };
}

function projectCompanionAttack(transaction = {}) {
  return {
    transactionIdentity: transaction.transactionIdentity ?? null,
    actionId: transaction.actionId ?? null,
    actorId: transaction.actorId ?? null,
    ownerId: transaction.ownerId ?? null,
    timeMs: transaction.timeMs ?? null,
    attackKind: transaction.attackKind ?? null,
    attackIdentity: transaction.attackProfile?.attackIdentity ?? null,
    companionIdentity: transaction.companionIdentity ?? null,
    companionUnitId: transaction.companionUnitId ?? null,
    companionRevision: transaction.companionRevision ?? null,
    hitIndex: transaction.hitIndex ?? null,
    targetKind: transaction.targetKind ?? null,
    ownership: transaction.ownership ?? null,
    status: transaction.status ?? null,
    applied: transaction.applied === true,
    sourceIdentity: projectSourceIdentity(transaction.sourceIdentity),
  };
}

function projectKiboPassiveRuntimeState(state = {}) {
  return {
    stateIdentity: state.stateIdentity ?? null,
    passiveKey: state.passiveKey ?? null,
    actorId: state.actorId ?? null,
    slotId: state.slotId ?? null,
    kiboId: state.kiboId ?? null,
    skillId: state.skillId ?? null,
    internalCooldownMs: state.internalCooldownMs ?? 0,
    lastTriggerAtMs: state.lastTriggerAtMs ?? null,
    cooldownReadyAtMs: state.cooldownReadyAtMs ?? null,
    triggerCount: state.triggerCount ?? 0,
    configuredTriggerCounter: state.configuredTriggerCounter ?? null,
    triggerLifetime: state.triggerLifetime ?? null,
    triggerLifetimeBasis: state.triggerLifetimeBasis ?? null,
    maxTriggerCount: state.maxTriggerCount ?? null,
    remainingTriggerCount: state.remainingTriggerCount ?? null,
    triggerLimitScope: state.triggerLimitScope ?? null,
    sourceIdentity: projectSourceIdentity(state.sourceIdentity),
  };
}

function projectConditionalHitGroup(result = {}) {
  return {
    actionId: result.actionId ?? null,
    groupIdentity: result.groupIdentity ?? null,
    timeMs: result.timeMs ?? null,
    stateIdentity: result.stateIdentity ?? null,
    beforeStacks: result.beforeStacks ?? null,
    consumedStacks: result.consumedStacks ?? null,
    afterStacks: result.afterStacks ?? null,
    status: result.status ?? null,
    applied: result.applied === true,
  };
}

function projectControlledActorTimeline(timeline = {}) {
  return {
    status: timeline.status ?? null,
    initialActorId: timeline.initialActor?.actorId ?? null,
    transitions: (timeline.transitions ?? []).map(transition => ({
      id: transition.id ?? transition.transitionId ?? null,
      actionId: transition.actionId ?? null,
      timeMs: transition.timeMs ?? null,
      beforeActorId: transition.beforeActor?.actorId ?? null,
      afterActorId: transition.afterActor?.actorId ?? null,
      status: transition.status ?? null,
      applied: transition.applied === true,
    })),
    segments: (timeline.segments ?? []).map(segment => ({
      actorId: segment.actorId ?? null,
      startMs: segment.startMs ?? null,
      endMs: segment.endMs ?? null,
    })),
    summary: timeline.summary ?? null,
  };
}

function projectVariantSelections(value) {
  const entries = value instanceof Map ? [...value.entries()] : [];
  return entries.map(([actionId, selection]) => ({
    actionId,
    ownerId: selection?.ownerId ?? null,
    semanticName: selection?.semanticName ?? null,
    controlSkillId:
      selection?.executionControlSkillId ?? selection?.controlSkillId ?? null,
    subSkillIndex: selection?.selectedSubSkillIndex ?? null,
    actualDurationFrames: selection?.actualDurationFrames ?? null,
    edgeIdentity: selection?.edgeIdentity ?? null,
    contextActionId: selection?.contextActionId ?? null,
    ...(selection?.attackGroupId == null
      ? {}
      : {
          attackGroupId: selection.attackGroupId,
          attackInputChainIdentity: selection.attackInputChainIdentity ?? null,
          attackSequenceIndex:
            selection.attackChainSequenceIndex ??
            selection.attackSequenceIndex ??
            null,
          attackSequenceTotal: selection.attackSequenceTotal ?? null,
          attackInputIdentity: selection.attackInputIdentity ?? null,
          attackInputAnimationDurationFrames:
            selection.attackInputAnimationDurationFrames ??
            selection.animationDurationFrames ??
            null,
          attackInputDurationBasis: selection.attackInputDurationBasis ?? null,
          attackInputLinkTimingStatus:
            selection.attackInputLinkTimingStatus ?? null,
          attackInputLinkWindow: selection.attackInputLinkWindow
            ? {
                kind: selection.attackInputLinkWindow.kind ?? null,
                startFrame: selection.attackInputLinkWindow.startFrame ?? null,
                endFrame: selection.attackInputLinkWindow.endFrame ?? null,
                targetControlSkillId:
                  selection.attackInputLinkWindow.targetControlSkillId ?? null,
                targetSubSkillIndex:
                  selection.attackInputLinkWindow.targetSubSkillIndex ?? null,
                allowAttack:
                  selection.attackInputLinkWindow.allowAttack ?? null,
                sourceIdentity:
                  selection.attackInputLinkWindow.sourceIdentity ?? null,
              }
            : null,
        }),
    contextualInputScheduling: selection?.contextualInputScheduling
      ? {
          status: selection.contextualInputScheduling.status ?? null,
          applied: selection.contextualInputScheduling.applied === true,
          resolutionKind:
            selection.contextualInputScheduling.resolutionKind ?? null,
          inputSemantics:
            selection.contextualInputScheduling.inputSemantics ?? null,
          inputFrame: selection.contextualInputScheduling.inputFrame ?? null,
          inputOffsetFrame:
            selection.contextualInputScheduling.inputOffsetFrame ?? null,
          executionStartFrame:
            selection.contextualInputScheduling.executionStartFrame ?? null,
          predecessorEffectiveEndFrame:
            selection.contextualInputScheduling.predecessorEffectiveEndFrame ??
            null,
          inputWindow: selection.contextualInputScheduling.inputWindow
            ? {
                startFrame:
                  selection.contextualInputScheduling.inputWindow.startFrame ??
                  null,
                endFrame:
                  selection.contextualInputScheduling.inputWindow.endFrame ??
                  null,
                interval:
                  selection.contextualInputScheduling.inputWindow.interval ??
                  null,
              }
            : null,
        }
      : null,
    chargingRelease: selection?.chargingRelease ?? null,
    appliedAssumptionIdentity: selection?.appliedAssumptionIdentity ?? null,
    appliedAssumptionVersion: selection?.appliedAssumptionVersion ?? null,
    appliedAssumptionHash: selection?.appliedAssumptionHash ?? null,
    sourceKind: selection?.sourceKind ?? null,
    sourceIdentity: projectSourceIdentity(selection?.sourceIdentity),
  }));
}

function projectAttackChainContinuityWindows(value) {
  return (value ?? [])
    .filter(
      window =>
        window?.relationType === 'attack-chain-continuity-window' &&
        window.applied === true
    )
    .map(window => ({
      edgeIdentity: window.edgeIdentity ?? null,
      actorId: window.actorId ?? null,
      ownerId: window.ownerId ?? null,
      sourceActionId: window.sourceActionId ?? null,
      sourceControlSkillId: window.sourceControlSkillId ?? null,
      sourceSubSkillIndex: window.sourceSubSkillIndex ?? null,
      targetControlSkillId: window.targetControlSkillId ?? null,
      targetSubSkillIndex: window.targetSubSkillIndex ?? null,
      targetChainIdentity: window.targetChainIdentity ?? null,
      targetSequenceIndex: window.targetSequenceIndex ?? null,
      startsAtMs: window.startsAtMs ?? null,
      endsAtMs: window.endsAtMs ?? null,
      inputWindow: window.inputWindow
        ? {
            startFrame: window.inputWindow.startFrame ?? null,
            endFrame: window.inputWindow.endFrame ?? null,
            durationFrames: window.inputWindow.durationFrames ?? null,
          }
        : null,
      inputCommand: window.inputCommand ?? null,
      sourceIdentity: window.sourceIdentity ?? null,
      status: window.status ?? null,
      applied: true,
    }))
    .sort(
      (left, right) =>
        Number(left.startsAtMs ?? 0) - Number(right.startsAtMs ?? 0) ||
        String(left.edgeIdentity).localeCompare(
          String(right.edgeIdentity),
          'en'
        )
    );
}

function projectNormalAttackSpecialContinuationCandidates(value) {
  return (value ?? [])
    .filter(candidate => candidate?.applied === true)
    .map(candidate => ({
      actorId: candidate.actorId ?? null,
      sourceKind: candidate.sourceKind ?? null,
      sourceActionId: candidate.sourceActionId ?? null,
      targetActionId: candidate.targetActionId ?? null,
      sourceIdentity: candidate.sourceIdentity ?? null,
      chainIdentity: candidate.chainIdentity ?? null,
      sequenceIndex: candidate.sequenceIndex ?? null,
      controlSkillId: candidate.controlSkillId ?? null,
      subSkillIndex: candidate.subSkillIndex ?? null,
      groupId: candidate.groupId ?? null,
      startsAtMs: candidate.startsAtMs ?? null,
      endsAtMs: candidate.endsAtMs ?? null,
      applied: true,
    }))
    .sort(
      (left, right) =>
        Number(left.startsAtMs ?? 0) - Number(right.startsAtMs ?? 0) ||
        String(left.sourceActionId).localeCompare(
          String(right.sourceActionId),
          'en'
        ) ||
        String(left.targetActionId).localeCompare(
          String(right.targetActionId),
          'en'
        )
    );
}

function projectDiagnostics(simulation) {
  const rules = simulation.actionRuleDiagnostics ?? {};
  return {
    validationWarnings: (simulation.diagnostics?.validationWarnings ?? []).map(
      warning => ({
        code: warning.code ?? null,
        message: warning.message ?? null,
        actionId: warning.actionId ?? null,
      })
    ),
    actionRules: {
      status: rules.status ?? null,
      diagnostics: (rules.diagnostics ?? []).map(diagnostic => {
        const runtimeBlock = diagnostic.runtimeBlock ?? {};
        return {
          id: diagnostic.id ?? null,
          code: diagnostic.code ?? null,
          status: diagnostic.status ?? null,
          severity: diagnostic.severity ?? null,
          actionId: diagnostic.actionId ?? null,
          actionIds: diagnostic.actionIds ?? [],
          actorId: diagnostic.actorId ?? null,
          controlledActorId: diagnostic.controlledActorId ?? null,
          blockingActionId: diagnostic.blockingActionId ?? null,
          pairedActionId: diagnostic.pairedActionId ?? null,
          targetId: diagnostic.targetId ?? null,
          pairIdentity: diagnostic.pairIdentity ?? null,
          mappingIdentity: diagnostic.mappingIdentity ?? null,
          runtimeBindingHash: diagnostic.runtimeBindingHash ?? null,
          sourceKind:
            diagnostic.sourceKind ??
            diagnostic.source?.sourceKind ??
            runtimeBlock.sourceKind ??
            null,
          sourceIdentity:
            diagnostic.sourceIdentity ??
            diagnostic.source?.sourceIdentity ??
            runtimeBlock.sourceIdentity ??
            null,
          sourceSequencePath:
            diagnostic.sourceSequencePath ??
            runtimeBlock.sourceSequencePath ??
            null,
          reason:
            diagnostic.reason ??
            runtimeBlock.reason ??
            diagnostic.source?.sourceStatus ??
            null,
          reasons: diagnostic.reasons ?? runtimeBlock.reasons ?? [],
          formIdentity:
            diagnostic.formIdentity ?? runtimeBlock.formIdentity ?? null,
          attackInputChainIdentity:
            diagnostic.attackInputChainIdentity ??
            runtimeBlock.attackInputChainIdentity ??
            null,
          expectedAttackInput:
            diagnostic.expectedAttackInput ??
            runtimeBlock.expectedAttackInput ??
            null,
          actualAttackInput:
            diagnostic.actualAttackInput ??
            runtimeBlock.actualAttackInput ??
            null,
          timeMs: diagnostic.timeMs ?? null,
          message: diagnostic.message ?? null,
        };
      }),
      summary: rules.summary ?? null,
    },
  };
}

function projectSourceIdentity(value) {
  if (value == null || typeof value !== 'object') return value ?? null;
  const result = {
    identity: value.identity ?? value.sourceIdentity ?? null,
    sourceKind: value.sourceKind ?? null,
    sourcePath: value.sourcePath ?? value.path ?? null,
    elementId: value.elementId ?? null,
    pathId: value.pathId ?? null,
    packageId: value.packageId ?? null,
    packageHash: value.packageHash ?? null,
  };
  for (const key of [
    'catalogKind',
    'actionBindingIdentity',
    'effectIdentity',
    'triggerEvent',
    'kiboId',
    'passiveSkillId',
    'triggerElementId',
    'triggerPathId',
    'effectElementId',
    'effectPathId',
    'directInjectTargetType',
    'directInjectTargetName',
    'sourceSlotId',
    'sourcePosition',
    'projectedFromContainer',
    'projectionScope',
    'teamElementTag',
    'teamElementTagName',
    'finalTargetKind',
    'finalTargetId',
    'finalTargetActorId',
    'finalTargetKiboId',
    'sourceSelectionPolicy',
    'sourceAttributionStatus',
  ]) {
    if (value[key] !== undefined) result[key] = value[key];
  }
  if (Array.isArray(value.provenance)) {
    result.provenance = [...value.provenance];
  }
  if (Array.isArray(value.contributingSources)) {
    result.contributingSources = value.contributingSources.map(source => ({
      ...source,
    }));
  }
  return result;
}

function projectNumericRecord(value) {
  if (!value || typeof value !== 'object') return value ?? null;
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, entry]) =>
        entry == null ||
        typeof entry === 'number' ||
        typeof entry === 'string' ||
        typeof entry === 'boolean'
    )
  );
}

export function createCanonicalCombatEvaluation(simulation) {
  const byAction = new Map();
  const byActor = new Map();
  const totals = createEmptyCombatContribution('totals');
  for (const event of simulation.damageTimeline ?? []) {
    const actionId = String(event.actionId ?? 'unattributed');
    const actorId = String(event.actorId ?? 'unattributed');
    accumulateContribution(byAction, actionId, event);
    accumulateContribution(byActor, actorId, event);
    accumulateContributionValue(totals, event);
  }
  return canonicalizeValue({
    schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
    kind: 'azpr-canonical-combat-evaluation',
    durationMs: simulation.scenario?.durationMs ?? 0,
    totals: {
      hpDamage: totals.hpDamage,
      toughnessDamage: totals.inflictedToughnessDamage,
      combatHitCount: totals.combatHitCount,
      stateEventCount: totals.stateEventCount,
      inflictedToughnessDamage: totals.inflictedToughnessDamage,
      recoveredToughness: totals.recoveredToughness,
      netToughnessDamage:
        totals.inflictedToughnessDamage - totals.recoveredToughness,
      selfEnergyDelta: simulation.summary?.totalSelfEnergyDelta ?? 0,
      projectedHitCount: totals.combatHitCount,
      executedActionCount: simulation.summary?.executedActionCount ?? 0,
      skippedActionCount: simulation.summary?.skippedActionCount ?? 0,
    },
    byAction: [...byAction.values()],
    byActor: [...byActor.values()],
  });
}

export function createCanonicalCombatExplanation(run, selector = {}) {
  const actionId = normalizeText(selector.actionId);
  const hitIdentity = normalizeText(selector.hitIdentity);
  const effectId = normalizeText(selector.effectId);
  const frame = finiteNumberOrNull(selector.frame);
  const frameRate = Number(run.compilation.scenario.time?.fps) || 60;
  const frameTimeMs = frame == null ? null : (frame * 1000) / frameRate;
  const matches = value => {
    if (actionId && String(value?.actionId ?? value?.id ?? '') !== actionId) {
      return false;
    }
    if (
      hitIdentity &&
      ![
        value?.hitIdentity,
        value?.hitKey,
        value?.payload?.hitIdentity,
        value?.payload?.hitKey,
        value?.formula?.randomBranch?.hitIdentity,
      ]
        .map(normalizeText)
        .includes(hitIdentity)
    ) {
      return false;
    }
    if (
      effectId &&
      ![value?.effectId, value?.payload?.effectId, value?.stateIdentity]
        .map(normalizeText)
        .includes(effectId)
    ) {
      return false;
    }
    if (
      frameTimeMs != null &&
      Math.abs(Number(value?.timeMs ?? value?.startMs ?? -1) - frameTimeMs) >
        0.001
    ) {
      return false;
    }
    return true;
  };
  const effects = run.trace.effects?.intervals ?? [];
  return canonicalizeValue({
    schemaVersion: CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
    kind: 'azpr-canonical-combat-explanation',
    selector: { actionId, hitIdentity, effectId, frame },
    inputHash: run.inputHash,
    traceHash: run.traceHash,
    actions: run.trace.actions.filter(
      action => !actionId || String(action.id ?? '') === actionId
    ),
    events: run.trace.events.filter(event => matches(event)),
    damage: run.trace.damage.filter(event => matches(event)),
    actorResources: run.trace.resources.actors.filter(event => matches(event)),
    kiboResources: run.trace.resources.kibos.filter(event => matches(event)),
    effects: effects.filter(effect => matches(effect)),
    summary: run.trace.summary,
  });
}

function resolveCnHeadlessContract(input, options, defaults) {
  const compiled = isCompilation(input);
  const bound = compiled ? input.input?.cnCombatContract : input?.cnCombatContract;
  const override = options.simulationOptions?.cnCombatContract;
  const fallback = defaults.cnCombatContract;
  const values = [bound, override, fallback].filter(value => value != null);
  if (!values.length) return null;
  const contract = values[0];
  if (compiled && !bound || values.some(value => value !== contract &&
    JSON.stringify(canonicalizeValue(value)) !== JSON.stringify(canonicalizeValue(contract)))) {
    throw new CanonicalHeadlessCombatValidationError([{
      code: 'cn-contract-conflict', path: 'cnCombatContract',
      message: 'CN input and simulation options must use the same contract; recompile to change it',
    }]);
  }
  if (!isCnRuntimeIdentity(contract) ||
      !Array.isArray(contract.packets) ||
      !['none', 'native-ordered'].includes(contract.shieldPolicy) ||
      contract.scheduling !== 'native-packets') {
    throw new CanonicalHeadlessCombatValidationError([{
      code: 'cn-contract-invalid', path: 'cnCombatContract',
      message: 'Headless CN input requires current build, packets, explicit shield policy and native-packets scheduling',
    }]);
  }
  return contract;
}

function normalizeCoreInput(input) {
  const project = input?.project ?? input;
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    throw new CanonicalHeadlessCombatValidationError([
      {
        code: 'headless-project-required',
        field: 'project',
        message: 'A project is required',
      },
    ]);
  }
  const critical = normalizeCombatCriticalScenario(
    resolveCoreCriticalInput(input)
  );
  return {
    schemaVersion:
      Number(input?.schemaVersion) ||
      CANONICAL_HEADLESS_COMBAT_CORE_SCHEMA_VERSION,
    kind: CANONICAL_HEADLESS_COMBAT_INPUT_KIND,
    project: {
      ...project,
      combatScenario: {
        ...(project.combatScenario ?? {}),
        critical,
      },
    },
  };
}

function createCanonicalProjectInput(project, cnSourceSnapshotId) {
  const metadata = { ...(project?.metadata ?? {}) };
  delete metadata.createdAt;
  delete metadata.updatedAt;
  delete metadata.transport;
  const canonical = {
    ...project,
    actions: (project?.actions ?? []).map(createCanonicalActionInput),
    metadata,
  };
  // The CN compiler drops zero stock. Give both fingerprints the same input.
  if (cnSourceSnapshotId !== undefined && project.actors?.some(actor => Object.hasOwn(actor, 'initialSpecialResources'))) {
    canonical.actors = project.actors.map(actor => {
      if (!Object.hasOwn(actor, 'initialSpecialResources')) return actor;
      const { initialSpecialResources, ...actorInput } = actor;
      const values = normalizeCnInitialSpecialResources(actor.characterId, initialSpecialResources, cnSourceSnapshotId);
      return Object.keys(values).length ? { ...actorInput, initialSpecialResources: values } : actorInput;
    });
  }
  return canonical;
}

function createCanonicalActionInput(action) {
  const value = { ...action };
  delete value.startFrame;
  delete value.endFrame;
  delete value.durationFrames;
  if (value.timing && typeof value.timing === 'object') {
    value.timing = { ...value.timing };
    delete value.timing.animationTimeMs;
  }
  return value;
}

function resolveCoreCriticalInput(input) {
  const project = input?.project ?? input;
  const override = input?.critical ?? input?.criticalPolicy;
  if (typeof override === 'string') return { policy: override };
  return override ?? project?.combatScenario?.critical ?? null;
}

function createCatalogProjection(gameData) {
  if (gameData.kind === 'cn-headless-source') {
    const sourceSnapshot=resolveCnSourceSnapshot(gameData);
    const characters = (gameData.heroBundles ?? []).map(b => ({ id: b.hero.id, name: b.name, elementId: b.hero.element }));
    const cultivation=gameData.nativeCultivationCatalog;
    if(cultivation) {
      if(cultivation.build!==gameData.build||cultivation.rulesetId!==gameData.rulesetId) throw new Error('CN cultivation catalog identity mismatch');
      for(const character of characters) {
        const hero=cultivation.tables?.hero?.find(h=>h.id===character.id);
        if(!hero) continue;
        character.cultivation={status:'source-extracted',runtimeReady:false,
          levels:(cultivation.tables.template_hero??[]).filter(r=>r.type===hero.levelUpType).map(r=>r.level).sort((a,b)=>a-b),
          rankLevelLimits:(cultivation.tables.hero_rank??[]).filter(r=>r.heroId===character.id).sort((a,b)=>a.rank-b.rank)
            .map(r=>({rank:r.rank,maximumLevel:r.rankLevelLimit,sourceRowId:r.id})),
          sourceTables:['template_hero','hero_rank']};
      }
    }
    const skills = (gameData.heroBundles ?? []).flatMap(b => b.skills.map(s => ({
      id: s.skillId, characterId: b.hero.id, levels: s.levels.map(l => l.sourceRow.level),
      status: 'source-extracted', runtimeReady: false,
    })));
    return { rulesetId: gameData.rulesetId, build: gameData.build,...(sourceSnapshot?{sourceSnapshot}:{}), characters, skills, enemies: [], elements: [],
      summary: { characterCount: characters.length, skillCount: skills.length, enemyCount: 0, elementCount: 0 } };
  }
  return canonicalizeValue({
    characters: (gameData.characters ?? []).map(character => ({
      id: character.id,
      name: character.name ?? character.displayName ?? null,
      elementId: character.elementId ?? null,
    })),
    skills: (gameData.skills ?? []).map(skill => ({
      id: skill.id,
      characterId: skill.characterId ?? null,
      name: skill.displayName ?? skill.name ?? null,
      actionKind: skill.actionKind ?? null,
      cooldownMs: skill.cooldownMs ?? null,
      spCost: skill.spCost ?? null,
    })),
    enemies: (gameData.enemies ?? []).map(enemy => ({
      id: enemy.id,
      name: enemy.name ?? enemy.displayName ?? null,
      level: enemy.level ?? null,
    })),
    elements: (gameData.elements ?? []).map(element => ({
      id: element.id,
      name: element.name ?? element.displayName ?? null,
    })),
    summary: {
      characterCount: gameData.characters?.length ?? 0,
      skillCount: gameData.skills?.length ?? 0,
      enemyCount: gameData.enemies?.length ?? 0,
      elementCount: gameData.elements?.length ?? 0,
    },
  });
}

const immutableSourceDataHashCache = new WeakMap();

function getCnSourceDataHash(gameData) {
  if (isImmutableRuntimeDefinition(gameData)) {
    let cached = immutableSourceDataHashCache.get(gameData);
    if (cached !== undefined) return cached;
    cached = hashCanonicalValue(gameData);
    immutableSourceDataHashCache.set(gameData, cached);
    return cached;
  }
  return hashCanonicalValue(gameData);
}

function createDataIdentity({ scenario, gameData }) {
  if (gameData.kind === 'cn-headless-source') return canonicalizeValue({
    rulesetId: gameData.rulesetId, build: gameData.build,
    ...(scenario.sourceSnapshot?{sourceSnapshot:scenario.sourceSnapshot}:{}),
    sourceKind: gameData.kind, sourceDataHash: getCnSourceDataHash(gameData),
    mechanicsProfileId: scenario.mechanicsProfile.profileId,
    mechanicsProfileVersion: scenario.mechanicsProfile.profileVersion,
    headlessAssumptionContracts: [],
    actorBaselines: scenario.actors.map(a => ({ id: a.id, source: a.baselineSource, stats: a.stats })),
    enemyBaseline: { id: scenario.enemy.id, source: scenario.enemy.baselineSource, stats: scenario.enemy.stats },
  });
  const mechanicsPackage = getInstalledVerifiedCombatMechanicsPackage();
  const scenarioOwnerIds = new Set(
    (scenario.actors ?? []).map(actor => Number(actor.characterId))
  );
  const headlessAssumptionContracts = (
    mechanicsPackage?.actionVariantGraph?.headlessAssumptionContracts ?? []
  )
    .filter(contract => scenarioOwnerIds.has(Number(contract.ownerId)))
    .map(projectHeadlessAssumptionContractIdentity);
  return canonicalizeValue({
    verifiedMechanicsPackageId: mechanicsPackage?.packageId ?? null,
    verifiedMechanicsPackageHash: mechanicsPackage?.packageHash ?? null,
    mechanicsProfileId: scenario.mechanicsProfile?.profileId ?? null,
    mechanicsProfileVersion: scenario.mechanicsProfile?.profileVersion ?? null,
    mechanicsCatalogId: scenario.mechanicsProfileCatalog?.catalogId ?? null,
    mechanicsCatalogVersion:
      scenario.mechanicsProfileCatalog?.catalogVersion ?? null,
    optimizationScenarioPolicy:
      scenario.combatScenario?.optimizationScenarioPolicy ?? null,
    objectiveContract: scenario.combatScenario?.objectiveContract ?? null,
    normalAttackInputAuthority:
      getVerifiedNormalAttackInputAuthorityDescriptor(),
    jointAttackRuntime: scenario.combatScenario?.jointAttackRuntime ?? null,
    kiboAutoCastDerivationAuthority: projectKiboAutoCastDerivationRegistry(
      scenario.kiboAutoCastDerivationRegistry
    ),
    switchTriggerGenerationAuthority: projectSwitchTriggerGenerationAuthority(
      scenario.switchTriggerGeneration
    ),
    switchExitTailPolicies: (scenario.actions ?? [])
      .filter(action => action.switchExitTailPolicy != null)
      .map(action =>
        projectVerifiedSwitchExitTailPolicy(action.switchExitTailPolicy)
      ),
    headlessAssumptionContracts,
    enemyProfile: projectEnemyProfileIdentity(scenario.enemy?.profile),
    gameDataReferenceIdentity:
      scenario.gameDataCatalog?.referenceIdentity ?? null,
    gameDataSummary: {
      characterCount: gameData.characters?.length ?? 0,
      skillCount: gameData.skills?.length ?? 0,
      enemyCount: gameData.enemies?.length ?? 0,
      elementCount: gameData.elements?.length ?? 0,
    },
  });
}

function projectSwitchTriggerGenerationAuthority(value) {
  if (!value || typeof value !== 'object') return null;
  return {
    schemaVersion: value.schemaVersion ?? null,
    contractName: value.contractName ?? null,
    sourceKind: value.sourceKind ?? null,
    status: value.status ?? null,
    generationHash: value.generationHash ?? null,
    mechanicsPackage: value.mechanicsPackage ?? null,
    summary: value.summary ?? null,
  };
}

function projectHeadlessAssumptionContractIdentity(contract) {
  return {
    ownerId: Number(contract.ownerId),
    contractIdentity: contract.contractIdentity,
    policyAuthority: contract.policyAuthority,
    clientParityReady: contract.clientParityReady === true,
    assumptionVersion: contract.assumptionVersion,
    assumptionHash: contract.assumptionHash,
    assumptionIdentities: (contract.assumptions ?? []).map(
      assumption => assumption.identity
    ),
    settlementContract: contract.settlementContract ?? null,
    futureClientEvidencePolicy: contract.futureClientEvidencePolicy,
    status: contract.status,
  };
}

function projectEnemyProfileIdentity(profile) {
  if (!profile || typeof profile !== 'object') return null;
  return {
    schemaVersion: profile.schemaVersion ?? null,
    contractName: profile.contractName ?? null,
    profileId: profile.profileId ?? null,
    profileHash: profile.profileHash ?? null,
    enemyId: profile.enemyId ?? null,
    level: profile.level ?? null,
    sourceStatus: profile.source?.status ?? null,
    sourceIdentity: profile.source?.identity ?? null,
    sourceHash: profile.source?.hash ?? null,
  };
}

function accumulateContribution(target, identity, event) {
  const current =
    target.get(identity) ?? createEmptyCombatContribution(identity);
  accumulateContributionValue(current, event);
  target.set(identity, current);
}

function createEmptyCombatContribution(identity) {
  return {
    identity,
    hpDamage: 0,
    toughnessDamage: 0,
    hitCount: 0,
    combatHitCount: 0,
    stateEventCount: 0,
    inflictedToughnessDamage: 0,
    recoveredToughness: 0,
    netToughnessDamage: 0,
  };
}

function accumulateContributionValue(current, event) {
  const toughnessDamage = Number(event.toughnessDamage) || 0;
  if (event.stateEventKind) {
    current.stateEventCount += 1;
    if (event.stateEventKind === 'joint-attack-attached-toughness-clear') {
      current.inflictedToughnessDamage += Math.max(0, toughnessDamage);
    } else {
      current.recoveredToughness += Math.max(0, -toughnessDamage);
    }
  } else {
    current.hpDamage += Number(event.rawDamage) || 0;
    current.combatHitCount += 1;
    current.hitCount += 1;
    current.inflictedToughnessDamage += Math.max(0, toughnessDamage);
  }
  current.toughnessDamage = current.inflictedToughnessDamage;
  current.netToughnessDamage =
    current.inflictedToughnessDamage - current.recoveredToughness;
}

function normalizeValidationIssues(error) {
  if (
    !IS_CN_BOSS_RELEASE && error instanceof CompileProjectError ||
    error instanceof CanonicalHeadlessCombatValidationError
  ) {
    return canonicalizeValue(error.issues ?? []);
  }
  return [
    {
      code: 'headless-combat-unexpected-error',
      message: String(error?.message ?? error),
    },
  ];
}

function assertScenarioDerivationAuthority(scenario) {
  const issues = [];
  if (
    scenario?.kiboAutoCastDerivationRegistry != null &&
    !isAuthoritativeKiboAutoCastDerivationRegistry(
      scenario.kiboAutoCastDerivationRegistry
    )
  ) {
    issues.push({
      code: 'canonical-kibo-auto-cast-registry-not-authoritative',
      path: 'scenario.kiboAutoCastDerivationRegistry',
      message:
        'Kibo background authority must be materialized by this compilation scheduler',
    });
  }
  if (
    scenario?.switchTriggerGeneration != null &&
    !isAuthoritativeSwitchTriggerGeneration(scenario.switchTriggerGeneration)
  ) {
    issues.push({
      code: 'canonical-switch-trigger-generation-not-authoritative',
      path: 'scenario.switchTriggerGeneration',
      message:
        'Switch-derived authority must be materialized by the canonical compiler',
    });
  }
  if (issues.length > 0) {
    throw new CanonicalHeadlessCombatValidationError(issues);
  }
}

function isCompilation(value) {
  return value?.kind === CANONICAL_HEADLESS_COMBAT_COMPILATION_KIND;
}

function isRun(value) {
  return value?.kind === CANONICAL_HEADLESS_COMBAT_RUN_KIND;
}

function isSimulationResult(value) {
  return value?.runtimeOutputs != null && value?.actionExecutionPlan != null;
}

function assertGameData(gameData) {
  if (!gameData || typeof gameData !== 'object') {
    throw new TypeError('Canonical headless combat core requires gameData');
  }
}

function normalizeText(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

function finiteNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
