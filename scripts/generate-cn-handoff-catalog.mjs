import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const repository = fileURLToPath(new URL('../', import.meta.url));
const sourceSnapshotId = 'cn-pc-3217420-planning';
const successorKinds = ['normal-attack', 'charged-attack', 'star-skill', 'ultimate', 'switch'];
const observationMs = 30000;
const stepMs = 20;
// These inputs are the short, legal source witnesses in the 3217420 audit.
// Each selected player and its predecessor are checked against execution.
const xiaoyuDerivedWitnesses = [
  { inputs: [[12,0],[10,1740]], control: 42, form: 0, source: 12 },
  { inputs: [[1,0],[1,360],[1,980],[1,1780],[1,2300],[10,3160]], control: 42, form: 0, source: 5 },
  { inputs: [[13,0],[10,5160]], control: 42, form: 1, source: 13 },
  { inputs: [[13,0],[12,5200],[10,6940]], control: 42, form: 1, source: 12 },
  { inputs: [[10,0],[10,1320]], control: 10, form: 1, source: 10 },
  { inputs: [[13,0],[10,5800]], control: 10, form: 2, source: 13 },
  { inputs: [[13,0],[1,5800]], control: 1, form: 1, source: 13 },
  { inputs: [[13,0],[1,5800],[1,7020]], control: 4, form: 1, source: 1 },
  { inputs: [[13,0],[1,5800],[1,7020],[1,8500]], control: 5, form: 1, source: 4 },
  { inputs: [[13,0],[1,5800],[1,7020],[1,8500],[1,9400]], control: 42, form: 1, source: 5 },
];
const witnessBatchSize = 5;
const witnessOffsets = xiaoyuDerivedWitnesses.flatMap((_, index) => index % witnessBatchSize === 0 ? [index] : []);
const intermediateGrades = [1, 2, 3, 4, 5];
const summerGrades = [0, ...intermediateGrades, 6];
const pepeNormalPrefix = [[3,0],[1,1920],[1,2320],[1,3100],[1,3920]];
const evidenceWitnesses = {
  101003: [{ grade:6, inputs:[[3,0]], control:43, form:0 }],
  101007: [{ grade:0, inputs:[[1,0]], control:2, form:0, compound:true }],
  101008: [
    { grade:0, inputs:[[3,0],[2,1920]], control:43, form:0, compound:true },
    ...[1,2,3,4].map(stage=>({grade:0,inputs:pepeNormalPrefix.slice(0,stage+1),control:stage,form:0,compound:true})),
  ],
  103002: [{ grade:0, inputs:[[2,0],[1,800]], control:1, form:1 }],
  107001: [
    { grade:0, inputs:[[3,0]], control:42, form:0, compound:true },
    { grade:0, inputs:[[3,0],[2,2560]], control:10, form:4 },
    { grade:0, inputs:[[4,0],[2,3080]], control:10, form:4 },
    { grade:0, inputs:[[2,0],[1,640]], control:41, form:4 },
  ],
  107002: [{grade:6,inputs:[[4,0],[2,3620]],control:10,form:1}],
  107003: [
    {grade:0,inputs:[[3,0],[2,2120]],control:10,form:1},
    {grade:0,inputs:[[1,0],[1,580],[1,1160],[2,1580]],control:10,form:2},
  ],
  108001: [0,6].flatMap(grade=>[
    { grade, inputs:[[3,0],[2,5380]], control:10, form:1, compound:true },
    { grade, inputs:[[4,0],[2,5340]], control:10, form:1, compound:true },
  ]),
  108002: [
    { grade:0, inputs:[[2,0,120]], control:10, form:1, compound:true },
    { grade:0, inputs:[[2,0,2000]], control:10, form:2, compound:true },
    { grade:0, inputs:[[1,0],[1,380],[1,880],[2,1680]], control:10, form:3 },
    { grade:0, inputs:[[3,0],[2,1660]], control:10, form:4 },
    { grade:0, inputs:[[3,0],[2,1660,120]], control:10, form:1, compound:true },
    { grade:0, inputs:[[3,0],[2,1660,1200]], control:10, form:2, compound:true },
    { grade:6, inputs:[[4,0],[1,6500]], control:42, form:0 },
  ],
  108003: [[null,42,0],[120,10,1],[600,41,0],[1200,42,0],[2000,42,0]]
    .map(([hold,control,form])=>({grade:0,inputs:[[2,0,hold]],control,form,compound:true})),
  108005: [null,20,120,600,1200,2000,3000]
    .map(hold=>({grade:0,inputs:[[2,0,hold]],control:10,form:1,compound:true})),
  109001: [{grade:0,inputs:[[3,0],[1,680]],control:43,form:0}],
  111001: [1880,2740,4200].map((_,i,times)=>({grade:0,
    inputs:[[3,0],...times.slice(0,i+1).map(time=>[1,time])],control:5,form:3+i})),
  112001: [
    { grade:0, inputs:[[3,0],[2,1460]], control:41, form:1, compound:true },
    { grade:0, inputs:[[4,0],[2,4760]], control:41, form:3, compound:true },
    { grade:6, inputs:[[3,0],[2,1460]], control:41, form:3, compound:true },
    { grade:6, inputs:[[4,0],[2,4760]], control:41, form:3, compound:true },
  ],
  112002: [
    {grade:0,inputs:[[3,0],[2,920]],control:10,form:3},
    {grade:0,inputs:[[1,0],[1,200],[1,620],[2,2120]],control:10,form:1},
  ],
  199001: [
    {grade:0,inputs:[[3,0],[1,900]],control:1,form:1},
    {grade:0,inputs:[[1,0],[1,340],[1,1040],[1,1900],[2,2580]],control:10,form:1},
  ],
  199002: [
    {grade:0,inputs:[[3,0],[1,920]],control:1,form:1},
    {grade:0,inputs:[[1,0],[1,340],[1,1000],[1,1840],[2,2480]],control:10,form:1},
  ],
  199003: [
    ...[[null,43],[120,41],[600,41],[1200,42],[2000,43]]
      .map(([hold,control])=>({grade:0,inputs:[[2,0,hold]],control,form:0,compound:true})),
    { grade:0, inputs:[[3,0],[1,2320]], control:43, form:1 },
  ],
  199008: [{ grade:0, inputs:[[2,0],[3,720],[3,4800]], control:12, form:1 }],
};
const newCompoundCharacters = new Set([101007,101008,107001,108003,108005,109002,112001,199003]);
const exactFormWitnessCharacters = new Set([...newCompoundCharacters,107002,107003,109001,111001,112002,199001,199002]);
const xiaoyuA5WitnessOffset = xiaoyuDerivedWitnesses.findIndex(witness =>
  witness.control === 42 && witness.form === 0 && witness.source === 5);
const rejectedTiming = [
  /来源许可窗口|受到来源输入屏蔽限制|未通过：|前台窗口释放|同刻释放|冷却尚未恢复/,
  /cooldown .* is not ready|已有切人派生技能|离场过程尚未结束|CN owner switch is blocked by its executed source/,
  /CN source input requires an active predecessor or a source-stopped main player|CN insufficient SP for action/,
];
const unavailableTiming = /存在未证实接触的卡肉冻结|已触发爆发|同帧，需要明确先后顺序|自动追击还缺少主技能切换顺序/;
const unboundReplay = error => error.name === 'Error' &&
  (/^CN /.test(error.message) || error.message === '队伍退场派生未在真实切人数量内收敛');

async function sources() {
  const [{ createCnNodeSources }, { CN_CURRENT_PLANNING_CATALOG: catalog }, draft, calculation, character, team, boss, engine, handoff, definitions, compiler, completion, resources] =
    await Promise.all([
      import('../src/cn-search/cnSearchNodeEntry.js'), import('../src/data/cnCurrentPlanningCatalog.js'),
      import('../src/domain/cnPlanningDraft.js'), import('../src/domain/cnPlanningCalculation.js'),
      import('../src/domain/cnCharacterPlanning.js'), import('../src/domain/cnTeamPlanning.js'),
      import('../src/domain/cnBossRelease.js'), import('../src/simulation/headless/canonicalHeadlessCombatCore.js'),
      import('../src/simulation/projection/cnHandoffGuides.js'), import('../src/domain/immutableRuntimeData.js'),
      import('../src/simulation/compiler/compileCnProject.js'),
      import('../src/simulation/projection/cnActionCompletions.js'),
      import('../src/simulation/projection/projectCnHeroSpecialResources.js'),
    ]);
  assert.equal(catalog.sourceSnapshotId, sourceSnapshotId);
  return { catalog, draft, base: calculation.CN_PLANNING_REFERENCE_BASELINE,
    ...character, ...team, ...boss, ...engine, ...handoff, ...definitions, ...compiler, ...completion, ...resources,
    load: createCnNodeSources(workerData.root) };
}

function relativePoint(entry, key, point, startMs) {
  entry[`${key}DeltaMs`] = point?.inputAtMs == null ? null : point.inputAtMs - startMs;
  if (point?.effectiveAtMs != null && point.effectiveAtMs !== point.inputAtMs)
    entry[`${key}EffectiveDeltaMs`] = point.effectiveAtMs - startMs;
}

function compactGuide(guide, startMs) {
  const row = { status: guide?.status ?? 'unknown' };
  relativePoint(row, 'earliest', guide?.earliest, startMs);
  if (guide?.earliest) row.earliestRoute = guide.earliest.route;
  relativePoint(row, 'sustained', guide?.sustained, startMs);
  if (guide?.sustained) row.sustainedGesture = guide.sustained.gesture;
  relativePoint(row, 'safe', guide?.status === 'verified' ? guide.safe : null, startMs);
  if (row.safeDeltaMs != null) row.safeRoute = guide.safe.route;
  if(guide?.effectSafe){
    relativePoint(row,'effectSafe',guide.effectSafe,startMs);
    row.effectSafeRoute=guide.effectSafe.route;
    row.preservedEffects=guide.preservedEffects.effects.map(({actionId,receiptId,timeMs,expiresAtMs,sourceSequencePath,...effect})=>({
      ...effect,witnessReceiptId:receiptId,timeDeltaMs:timeMs-startMs,
      expiresDeltaMs:expiresAtMs==null?null:expiresAtMs-startMs,
    }));
  }
  if (guide?.holdAttackConditions?.length) row.holdAttackConditions = guide.holdAttackConditions.map(condition => ({
    ordinal: condition.ordinal, frame: condition.frame, updateCount: condition.updateCount,
    firstUpdateDeltaMs: condition.firstUpdateMs - startMs, conditionalDeltaMs: condition.conditionalAtMs - startMs,
    dispatchKind: condition.dispatchKind, targetSkillId: condition.targetSkillId, targetFormIndex: condition.targetFormIndex,
  }));
  if (guide?.reasons?.length) row.reasons = [...new Set(guide.reasons)];
  if (guide?.tailContinues === true) row.tailContinues = true;
  return row;
}

function createRunner(api, bind, runOptions = {}) {
  let core, count = 0;
  return {
    get count() { return count; },
    run(actions, extra = {}) {
      const input = bind(actions, extra);
      core ??= api.createCanonicalHeadlessCombatCore({ gameData: input.gameData });
      count++;
      return core.replayCnHandoffInput(input, runOptions);
    },
  };
}

const lifeFor = (result, id) => result.simulation.cnActionProgramRuns.mainSkillLifecycles.find(row => row.actionId === id);

async function generateHero(api, { characterId, witnessGrade, witnessOffset, witnessCount = witnessBatchSize, summerGrade }) {
  const hero = api.catalog.characters.find(row => row.characterId === characterId);
  assert(hero, `未找到公测角色 ${characterId}`);
  const actorId = `actor-${characterId}`;
  const partner = characterId === 199001 ? 101003 : 199001;
  const { characters: [source, partnerSource] } = await api.load({ characterIds: [characterId, partner], petIds: [] });
  const standard = successorKinds.slice(0, 4).map(kind => hero.actions.find(row => row.actionKind === kind));
  assert(standard.every(Boolean), `角色 ${characterId} 缺少四个标准输入入口`);
  const [normal] = standard;
  const options = {
    planning: api.draft.createCurrentCnPlanning(), observationMs,
    baseline: { ...api.base, initialEnergy: 100, grade: witnessGrade ?? 0,
      ...(witnessGrade>0||characterId===108001?{nativePanel:1,characterLevel:100}:{}) },
    teamSlots: [{ characterId }],
  };
  const draft = (skillId, id, startMs, tap = false) => api.draft.createCnPlanningActionDraft({
    catalog: api.catalog, characterId, skillId, id, startMs, ...(tap ? { normalInputMode: 'tap' } : {}),
  });
  const members = [source, partnerSource];
  const runners = (reference) => {
    const solo = createRunner(api, (actions, extra) => api.applyCnBossReleaseScope(
      api.createCnCharacterPlanningInput({ ...reference, ...extra, actions }, source)));
    const teamOptions = { ...reference, teamSlots: [{ characterId }, { characterId: partner }] };
    const teamBase = api.snapshotRuntimeDefinition(api.prepareCnTeamPlanningBase({ ...teamOptions, actions: [] }, members));
    const compileProject = api.createCnStaticProjectCompiler(teamBase.project, teamBase.gameData);
    const team = createRunner(api, actions => api.applyCnBossReleaseScope(
      api.bindCnTeamPlanningActions({ ...teamOptions, actions }, teamBase, members, compileProject)),
    { batchTeamNormals: true, compileProject, trustedContract: true });
    return {solo,team};
  };
  const {solo,team}=runners(options);
  const entries = [];
  const seen = new Set();
  const replayErrors = new Set();
  let witnessReplays=0;

  function measureDerivationWindows(prefix,result,kind,requireStance=false){
    const predecessor=prefix.at(-1),life=lifeFor(result,predecessor.id),start=life.startedAtMs;
    const inputType=successorKinds.indexOf(kind)+1,skillId=standard[inputType-1].skillId;
    const stance=api.projectCnStanceWindows(result.compilation.scenario,result.simulation.cnBuffSkillIndices?.elementWindows);
    const stanceAt=time=>stance.some(row=>row.actorId===actorId&&time>row.startMs&&time<row.endMs);
    const observed=api.observeCnHandoffCandidates({result,query:{actorId,actionId:predecessor.id,next:{actorId,inputType,skillId,gesture:'tap'}}});
    const position=new Map();
    for(const point of observed?.candidates??[]){
      if(point.route==='hold'||point.route==='idle'||point.effectiveAtMs!==point.inputAtMs)continue;
      if(!position.has(point.inputAtMs))position.set(point.inputAtMs,[]);
      position.get(point.inputAtMs).push([point.route,point.ordinal,point.sourceKey]);
    }
    // The core admits idle inputs once the main player stops. Bound this
    // extra observation to the measured stance, where the form can differ.
    const stop=observed?.guide.naturalStopMs;
    if(stop!=null)for(const window of stance){
      for(let t=Math.max(stop,window.startMs+stepMs);t<window.endMs;t+=stepMs)
        if(!position.has(t))position.set(t,[['idle']]);
    }
    const changed=new Set([
      ...(result.simulation.cnNativeCounters??[]).map(row=>row.timeMs),
      ...(result.simulation.cnSkillIndices??[]).map(row=>row.timeMs),
    ]);
    const segments=[];
    for(const [time,points] of [...position].sort(([a],[b])=>a-b)){
      const active=stanceAt(time);
      if(requireStance&&!active)continue;
      const key=JSON.stringify([points,active]),tail=segments.at(-1);
      if(tail?.key===key&&tail.times.at(-1)+stepMs===time&&!changed.has(time)&&!changed.has(time-stepMs))tail.times.push(time);
      else segments.push({key,active,times:[time]});
    }
    const replayed=new Map();
    const read=time=>{
      if(replayed.has(time))return replayed.get(time);
      let form=null;
      try{
        const successor=api.withCnHandoffProbe('window-next',()=>lifeFor(
          solo.run([...prefix,draft(skillId,'window-next',time,inputType===1)]),'window-next'));
        if(successor?.startedAtMs===time)form=[successor.skillId,successor.controlId,successor.formIndex];
      }catch(error){
        if(!rejectedTiming.some(pattern=>pattern.test(error.message))&&!unavailableTiming.test(error.message)&&!unboundReplay(error))
          throw error;
      }
      replayed.set(time,form);
      return form;
    };
    const rows=[];
    const record=(times,active)=>{
      const first=times[0],last=times.at(-1),middle=Math.floor(times.length/2);
      const form=read(first),middleForm=read(times[middle]),lastForm=read(last);
      const signature=JSON.stringify(form);
      if(signature!==JSON.stringify(middleForm)||signature!==JSON.stringify(lastForm)){
        record(times.slice(0,middle),active);
        record(times.slice(middle),active);
        return;
      }
      if(!form||form[0]===skillId&&form[2]===0)return;
      const [targetSkillId,controlId,formIndex]=form;
      const row={minDeltaMs:first-start,maxDeltaMs:last-start,gesture:'tap',
        ...(active?{requiresStanceElementId:101010129}:{absentStanceElementId:101010129}),
        target:{skillId:targetSkillId,controlId,formIndex},evidence:'source-window-replay'};
      const previous=rows.at(-1);
      if(previous&&previous.maxDeltaMs+stepMs===row.minDeltaMs&&
          previous.requiresStanceElementId===row.requiresStanceElementId&&JSON.stringify(previous.target)===JSON.stringify(row.target))
        previous.maxDeltaMs=row.maxDeltaMs;
      else rows.push(row);
    };
    for(const {active,times} of segments)record(times,active);
    return rows;
  }

  async function emit(prefix, kind, result = solo.run(prefix), sourceContext, witnessRun) {
    const predecessor = prefix.at(-1);
    const rootLife = lifeFor(result, predecessor.id);
    const readGroup = replay => api.projectCnSemanticMainSkillGroups({scenario:replay.compilation.scenario,
      lifecycles:replay.simulation.cnActionProgramRuns.mainSkillLifecycles}).find(row=>row.actionId===predecessor.id);
    const compoundGrade=witnessRun?.compoundGrade;
    const group=compoundGrade!=null?readGroup(result):null;
    const life = compoundGrade!=null ? lifeFor(result,group?.finalActionId) : rootLife;
    assert(life && Number.isSafeInteger(life.formIndex), `${hero.name}/${predecessor.id} 未获得执行形态`);
    const previous = prefix.length>1 ? lifeFor(result,prefix.at(-2).id) : null;
    const hasNewCompound=compoundGrade!=null&&newCompoundCharacters.has(characterId);
    const inputWitness=prefix.map(action=>[action.skillId,action.startMs-rootLife.startedAtMs,
      action.normalInputMode??null,action.chargeDurationMs??null]);
    const charge=result.simulation.cnActionBridges?.chargingPlans?.find(row=>row.actionId===predecessor.id);
    const releasedAtMs=charge?.mode==='explicit-duration'&&charge.status==='source-release-resolved'?charge.durationMs:
      charge?.mode==='automatic-source-final-stage'&&charge.status==='source-release-resolved'?charge.inputTimeMs-rootLife.startedAtMs:
      charge?.mode==='automatic-source-hold'&&charge.status==='source-hold-body'&&charge.stoppedAtMs===life.startedAtMs?
        charge.stoppedAtMs-rootLife.startedAtMs:
      characterId===109002&&compoundGrade!=null&&rootLife.stoppedAtMs===life.startedAtMs?life.startedAtMs-rootLife.startedAtMs:null;
    const compound = compoundGrade!=null ? {
      inputControlId:rootLife.controlId,inputFormIndex:rootLife.formIndex,tailControlId:life.controlId,tailFormIndex:life.formIndex,
      tailStartDeltaMs:life.startedAtMs-rootLife.startedAtMs,predecessorControlId:previous?.controlId??null,
      predecessorFormIndex:previous?.formIndex??null,predecessorDeltaMs:previous?rootLife.startedAtMs-previous.startedAtMs:null,
      grade:compoundGrade,chargeDurationMs:predecessor.chargeDurationMs??null,
      ...(witnessRun?.requiresExactPrefix?{inputWitness}:{}),
      ...(hasNewCompound?{phases:group.sourceActionIds.map(id=>lifeFor(result,id)).filter(Boolean)
        .map(row=>({controlId:row.controlId,formIndex:row.formIndex,startDeltaMs:row.startedAtMs-rootLife.startedAtMs})),
        ...(kind==='charged-attack'&&Number.isSafeInteger(releasedAtMs)&&releasedAtMs>0?{effectiveHoldDurationMs:releasedAtMs}:{})}:{}),
    } : null;
    const identity = `${characterId}:${life.skillId}:${life.controlId}:${life.formIndex}:${kind}` +
      (sourceContext || compound ? ':' + JSON.stringify(sourceContext??compound) : '');
    if (seen.has(identity)) return;
    seen.add(identity);
    const { startedAtMs: startMs } = rootLife;
    const transitions = {};
    async function guideFor(next, base, runner, anchorMs, maxReplays) {
      const stops = new Map();
      const successorForms = new Map();
      const unavailable = new Set();
      let uncertainAtMs=null;
      const guide = await api.verifyCnHandoffGuide({
        result: base, prefixKey: identity,
        maxReplays,
        query: { actorId, actionId: predecessor.id, next, ...(anchorMs != null ? { anchorMs } : {}) },
        replay(point) {
          const actionId = 'next';
          const input = next.inputType === 'switch'
            ? api.draft.createCnPlanningSwitchDraft({
              catalog: api.catalog, id: actionId, actorCharacterId: characterId, targetCharacterId: partner, startMs: point.inputAtMs,
            })
            : draft(next.skillId, actionId, point.inputAtMs, next.inputType === 1);
          let result;
          try { result = api.withCnHandoffProbe(actionId,()=>runner.run([...prefix, input])); }
          catch (error) {
            // An unresolved native ordering cannot rule the candidate out.
            if (error.message === 'CN healing source ATK is missing') {
              unavailable.add('source-healing-attack-unbound');
              return {};
            }
            if (unavailableTiming.test(error.message)) {
              if(newCompoundCharacters.has(characterId)&&/同帧，需要明确先后顺序|自动追击还缺少主技能切换顺序/.test(error.message)){
                unavailable.add('same-tick-trigger-order-unproven');
                uncertainAtMs=Math.min(uncertainAtMs??Infinity,point.inputAtMs);
              }
              return {};
            }
            if (rejectedTiming.some(pattern => pattern.test(error.message)))
              return { rejected: true };
            if (unboundReplay(error)) {
              unavailable.add(next.inputType === 'switch' ? 'source-switch-lifecycle-unresolved' : 'source-replay-unresolved');
              return {};
            }
            // A candidate runtime failure is missing evidence for this input.
            // Baseline and generator errors outside this replay still fail the run.
            replayErrors.add(`${identity} → ${next.inputType}: ${error.message}`);
            unavailable.add(error.message === 'sharedShieldOrdinal is not defined'
              ? 'source-shield-order-unavailable' : 'source-replay-runtime-error');
            return {};
          }
          const lives = result.simulation.cnActionProgramRuns.mainSkillLifecycles;
          const group = api.projectCnSemanticMainSkillGroups({ scenario: result.compilation.scenario, lifecycles: lives })
            .find(row => row.actionId === predecessor.id);
          stops.set(point.inputAtMs, group ? group.stoppedAtMs : lifeFor(result, predecessor.id)?.stoppedAtMs);
          const successor = lifeFor(result, actionId);
          if (successor) successorForms.set(point.inputAtMs, {
            skillId: successor.skillId, controlId: successor.controlId, formIndex: successor.formIndex,
          });
          return { actionId, result };
        },
      });
      return { guide, stoppedAtMs: stops.get((guide?.safe??guide?.effectSafe)?.inputAtMs), unavailable, successorForms, uncertainAtMs };
    }
    let naturalStopDeltaMs = null;
    function record(successorKind, { guide, stoppedAtMs, unavailable, successorForms, uncertainAtMs, laterSafe }) {
      const row = compactGuide(guide, startMs);
      if (unavailable.size) row.reasons = [...new Set([...(row.reasons ?? []), ...unavailable])];
      if(uncertainAtMs!=null){
        row.uncertainDeltaMs=uncertainAtMs-startMs;
        if(!laterSafe&&(row.safeDeltaMs==null||startMs+row.safeDeltaMs>=uncertainAtMs)){
          row.status='candidate';
          row.safeDeltaMs=null;
          delete row.safeRoute;
          delete row.safeEffectiveDeltaMs;
        }
      }
      if (row.safeDeltaMs != null||row.effectSafeDeltaMs!=null) {
        const observedStop = Number.isSafeInteger(stoppedAtMs);
        if (observedStop) row.predecessorStopDeltaMs = stoppedAtMs - startMs;
        row.stopsPredecessor = observedStop && stoppedAtMs <= (guide.safe??guide.effectSafe).inputAtMs &&
          naturalStopDeltaMs != null && row.predecessorStopDeltaMs < naturalStopDeltaMs;
      }
      if ((characterId === 101010 || characterId === 109002) && guide) {
        const hints = new Map();
        for (const point of [guide.earliest,guide.safe,guide.effectSafe]) {
          const form = successorForms?.get(point?.inputAtMs);
          if (form && point?.effectiveAtMs === point.inputAtMs) hints.set(point.inputAtMs, {
            inputDeltaMs: point.inputAtMs-startMs,...form,
          });
        }
        if (hints.size) row.presentation = [...hints.values()];
      }
      transitions[successorKind] = row;
    }
    for (const [index, next] of standard.entries()) {
      const run=witnessRun?.solo??solo;
      const input={
        actorId, inputType: index + 1, skillId: next.skillId,
        ...(index === 1 ? { heldSinceMs: startMs } : {}),
      };
      const measured = await guideFor(input,result,run);
      if(compound&&characterId===109002&&measured.guide?.status!=='verified'){
        const at=measured.guide?.safe?.inputAtMs;
        if(Number.isSafeInteger(at)&&at>(measured.uncertainAtMs??startMs)){
          // A specific later input can be demonstrated even when the release
          // tick has no sound ordering proof. Keep that earlier tick pending.
          const later=await guideFor(input,result,run,at,1);
          if(later.guide?.status==='verified'&&later.guide.safe?.inputAtMs===at){
            measured.guide={...measured.guide,...later.guide,
              earliest:measured.guide?.earliest??later.guide.earliest,
              reasons:[...new Set([...(measured.guide?.reasons??[]),...(later.guide.reasons??[])])]};
            measured.stoppedAtMs=later.stoppedAtMs;
            measured.laterSafe=true;
            measured.unavailable.add('later-input-verified');
          }
        }
      }
      const sameTickProbe=compound&&(characterId===101007&&index>=2||characterId===107001&&index===3||
        characterId===109002&&!previous&&predecessor.chargeDurationMs==null&&index>=2);
      if(sameTickProbe&&measured.uncertainAtMs!==life.startedAtMs){
        try{api.withCnHandoffProbe('same-tick',()=>run.run([...prefix,draft(next.skillId,'same-tick',life.startedAtMs)]));}
        catch(error){
          if(/同帧，需要明确先后顺序|自动追击还缺少主技能切换顺序/.test(error.message)){
            measured.unavailable.add('same-tick-trigger-order-unproven');
            measured.uncertainAtMs=Math.min(measured.uncertainAtMs??Infinity,life.startedAtMs);
            if(characterId===109002&&measured.guide?.status==='verified'&&
                measured.guide.safe?.inputAtMs>life.startedAtMs){
              measured.laterSafe=true;
              measured.unavailable.add('later-input-verified');
            }
          } else if(!rejectedTiming.some(pattern=>pattern.test(error.message))&&!unavailableTiming.test(error.message))throw error;
        }
      }
      naturalStopDeltaMs ??= measured.guide?.naturalStopMs == null ? null : measured.guide.naturalStopMs - startMs;
      record(successorKinds[index], measured);
    }
    {
      let teamResult;
      const teamRunner=witnessRun?.team??team;
      try { teamResult = teamRunner.run(prefix); }
      catch (error) { if (!unboundReplay(error)) throw error; }
      const teamLife = teamResult && lifeFor(teamResult, compound?readGroup(teamResult)?.finalActionId:predecessor.id);
      const sameForm = teamLife && teamLife.controlId === life.controlId &&
        teamLife.formIndex === life.formIndex && teamLife.startedAtMs === life.startedAtMs;
      const switched = sameForm
        ? await guideFor({ actorId, inputType: 'switch', targetActorId: `actor-${partner}` }, teamResult, teamRunner, startMs + stepMs)
        : { guide: null, unavailable: new Set(['source-switch-prefix-unresolved']) };
      record('switch', switched);
    }
    const cutoffs = Object.values(transitions).filter(row => row.status === 'verified' && row.stopsPredecessor &&
      Number.isSafeInteger(row.safeDeltaMs) && row.safeDeltaMs > 0).map(row => row.safeDeltaMs);
    const bestCutoffDeltaMs = naturalStopDeltaMs == null || !cutoffs.length ? null : Math.min(naturalStopDeltaMs, ...cutoffs);
    const deltas = result.simulation.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    const damageTimes = deltas.filter(row => row.actorId === actorId && row.trackKey === 'enemyHpDamage' && row.timeMs >= startMs&&
      (!compound||group.sourceActionIds.includes(row.actionId)));
    const lastDamageDeltaMs = damageTimes.length ? Math.max(...damageTimes.map(row => row.timeMs)) - startMs : null;
    const derivationWindows=characterId===101010
      ?Object.fromEntries(successorKinds.slice(0,4).map(kind=>[kind,measureDerivationWindows(prefix,result,kind)])):undefined;
    const stanceWindows=characterId===101010?api.projectCnStanceWindows(result.compilation.scenario,
      result.simulation.cnBuffSkillIndices?.elementWindows).filter(window=>window.actionId===predecessor.id)
      .map(window=>({elementId:window.elementId,startDeltaMs:window.startMs-startMs,endDeltaMs:window.endMs-startMs})):undefined;
    if(compound&&characterId===109002){
      assert.equal(compound.inputControlId,10900210);
      assert.equal(compound.tailControlId,10900241);
      const transition=transitions['normal-attack'];
      const verifiedTarget=transition.presentation?.find(row=>row.inputDeltaMs===transition.safeDeltaMs);
      if(verifiedTarget){
        const {candidates}=api.observeCnHandoffCandidates({result,query:{actorId,actionId:predecessor.id,
          next:{actorId,inputType:1,skillId:normal.skillId,gesture:'tap'}}});
        const point=candidates.find(row=>row.inputAtMs===startMs+transition.safeDeltaMs&&row.route===transition.safeRoute);
        if(point?.route==='cast'){
          const times=new Set(candidates.filter(row=>row.route===point.route&&row.sourceKey===point.sourceKey&&
            row.ordinal===point.ordinal&&row.executingActionId===point.executingActionId).map(row=>row.inputAtMs));
          let end=point.inputAtMs;
          while(times.has(end+stepMs))end+=stepMs;
          compound.normalWindow={minDeltaMs:transition.safeDeltaMs,maxDeltaMs:end-startMs,target:verifiedTarget};
        }
      }
    }
    entries.push({ characterId, skillId: life.skillId, inputSkillId: predecessor.skillId, actionKind: kind,
      controlId: life.controlId, formIndex: life.formIndex, naturalStopDeltaMs, bestCutoffDeltaMs, lastDamageDeltaMs,
      ...(compound?{compound}:characterId===109002&&kind==='normal-attack'?{normalStage:prefix.length}:{}),
      ...(exactFormWitnessCharacters.has(characterId)&&characterId!==109002&&(compound||sourceContext)?{
        inputWitness,
      }:{}),
      ...(sourceContext ? { sourceContext, witness: prefix.map(action=>[action.skillId,action.startMs,action.normalInputMode??null]) } : {}),
      ...(derivationWindows?{derivationWindows}:{}),...(stanceWindows?.length?{stanceWindows}:{}),
      transitions });
  }

  if (witnessGrade == null) {
    const chain = hero.normalChain;
    const chainIds = Array.from({ length: chain.maxInputs }, (_, index) => `normal-${index + 1}`);
    const seed = draft(normal.skillId, chainIds[0], 0, true);
    const planned = solo.run([seed], { normalChainAuto: { seedActionId: seed.id, ids: chainIds,
      ...(chain.repeatCounters?.length ? {} : { policy: 'source-window-bounded-normal-inputs' }) } });
    const actualNormals = planned.compilation.scenario.actions.filter(row => chainIds.includes(row.id));
    assert(actualNormals.length, `${hero.name} 未跑出普攻`);
    const prefix = actualNormals.map(action=>draft(normal.skillId,action.id,action.startMs,true));
    if(summerGrade!=null){
      await emit(prefix,normal.actionKind);
      const a6HeavyDelta=entries.pop().transitions['charged-attack'].safeDeltaMs;
      assert(Number.isSafeInteger(a6HeavyDelta),'夏儿 A6 接重击的基准见证未证实');
      const a6HeavyAt=prefix.at(-1).startMs+a6HeavyDelta;
      const reference={...options,baseline:{...options.baseline,grade:summerGrade,
        ...(summerGrade>0?{nativePanel:1,characterLevel:50}:{})}};
      const run=summerGrade===0?{solo,team}:runners(reference);
      const e=draft(standard[2].skillId,'e',0),r=draft(standard[3].skillId,'r',0);
      for(const [before,at,chargeDurationMs] of [
        [[],0,null],[[e],1800,null],[[r],4580,null],[prefix,a6HeavyAt,null],
        [[],0,120],[[e],1800,120],
      ]){
        const h={...draft(standard[1].skillId,'h',at),chargeDurationMs};
        const actions=[...before,h];
        await emit(actions,'charged-attack',run.solo.run(actions),null,{...run,compoundGrade:summerGrade});
      }
      const eHeavy=entries.find(row=>row.compound.predecessorControlId===e.skillId&&row.compound.chargeDurationMs==null);
      const a5Delta=eHeavy.transitions['normal-attack'].safeDeltaMs;
      assert(Number.isSafeInteger(a5Delta),'夏儿勇毅投枪接 A5 的基准见证未证实');
      const a5At=1800+a5Delta;
      const a6At=a5At+prefix.at(-1).startMs-prefix.at(-2).startMs;
      const repeated=[e,draft(standard[1].skillId,'first-h',1800),draft(normal.skillId,'a5',a5At,true),
        draft(normal.skillId,'a6',a6At,true),draft(standard[1].skillId,'repeat-h',a6At+a6HeavyDelta)];
      await emit(repeated,'charged-attack',run.solo.run(repeated),null,
        {...run,compoundGrade:summerGrade,requiresExactPrefix:true});
      const nextA5At=repeated.at(-1).startMs+a5Delta;
      const nextA6At=nextA5At+(a6At-a5At);
      const third=[...repeated,draft(normal.skillId,'second-a5',nextA5At,true),
        draft(normal.skillId,'second-a6',nextA6At,true),draft(standard[1].skillId,'third-h',nextA6At+a6HeavyDelta)];
      await emit(third,'charged-attack',run.solo.run(third),null,
        {...run,compoundGrade:summerGrade,requiresExactPrefix:true});
      return {characterId,summerGrade,entries,replays:solo.count+team.count+(summerGrade===0?0:run.solo.count+run.team.count),
        replayErrors:[...replayErrors]};
    }
    for(let length=1;length<=prefix.length;length++)await emit(prefix.slice(0,length),normal.actionKind);
    for (const move of standard.slice(1)) await emit([draft(move.skillId, 'first', 0)], move.actionKind);
    const extraRunners=new Map([[0,{solo,team}]]);
    for(const witness of evidenceWitnesses[characterId]??[]){
      if(!extraRunners.has(witness.grade))extraRunners.set(witness.grade,runners({...options,baseline:{
        ...options.baseline,grade:witness.grade,nativePanel:1,characterLevel:100,
      }}));
      const run=extraRunners.get(witness.grade);
      const actions=witness.inputs.map(([inputType,startMs,chargeDurationMs],index)=>({
        ...draft(standard[inputType-1].skillId,`witness-${index}`,startMs,inputType===1),
        ...(chargeDurationMs!=null?{chargeDurationMs}:{}),
      }));
      const result=run.solo.run(actions);
      const root=actions.at(-1);
      const lives=result.simulation.cnActionProgramRuns.mainSkillLifecycles;
      const tail=witness.compound?api.projectCnSemanticMainSkillGroups({scenario:result.compilation.scenario,lifecycles:lives})
        .find(group=>group.actionId===root.id)?.finalActionId:root.id;
      const life=lifeFor(result,tail),previous=lifeFor(result,actions.at(-2)?.id);
      assert(life?.controlId===characterId*100+witness.control&&life.formIndex===witness.form,
        `公测 ${characterId} 派生见证偏离 ${JSON.stringify(witness)}`);
      const compiledContext=!witness.compound&&exactFormWitnessCharacters.has(characterId)?
        api.projectCnHandoffSourceContexts(result.compilation.scenario,lives).find(row=>row.actionId===root.id):null;
      const sourceContext=witness.compound?undefined:{predecessorControlId:compiledContext?.predecessorControlId??previous?.controlId??null,
        predecessorFormIndex:compiledContext?.predecessorFormIndex??previous?.formIndex??null,inputGesture:'tap',grade:witness.grade};
      const kind=successorKinds[witness.inputs.at(-1)[0]-1];
      await emit(actions,kind,result,sourceContext,{...run,compoundGrade:witness.compound?witness.grade:null});
    }
    witnessReplays=[...extraRunners.entries()].filter(([grade])=>grade!==0)
      .reduce((count,[,run])=>count+run.solo.count+run.team.count,0);
    if (characterId === 101010) {
      const enhancedE=[draft(10101013,'stance-r',0),draft(10101012,'stance-e',5200)];
      const enhancedResult=solo.run(enhancedE),e=entries.find(entry=>entry.controlId===10101012&&entry.formIndex===0);
      for(const kind of successorKinds.slice(0,4))
        e.derivationWindows[kind].push(...measureDerivationWindows(enhancedE,enhancedResult,kind,true));
    }
  } else {
    for (const witness of xiaoyuDerivedWitnesses.slice(witnessOffset,witnessOffset+witnessCount)) {
      const actions = witness.inputs.map(([slot,timeMs],index)=>draft(10101000+slot,`derived-${index}`,timeMs,slot===1));
      const result = solo.run(actions);
      const life = lifeFor(result,actions.at(-1).id), previous = lifeFor(result,actions.at(-2).id);
      assert(life?.controlId===10101000+witness.control && life.formIndex===witness.form &&
        previous?.controlId===10101000+witness.source,`小玉 ${witnessGrade} 弦见证执行偏离 ${JSON.stringify(witness)}`);
      const inputKind = standard.find(row=>row.skillId===actions.at(-1).skillId).actionKind;
      await emit(actions,inputKind,result,{predecessorControlId:previous.controlId,predecessorFormIndex:previous.formIndex,
        inputGesture:'tap',grade:witnessGrade});
    }
  }
  return { characterId, witnessGrade, witnessOffset, entries, replays:solo.count+team.count+witnessReplays, replayErrors:[...replayErrors] };
}

function attachXiaoyuDerivationLengths(entries) {
  for (const entry of entries) {
    const windows = Object.values(entry.derivationWindows).flat();
    for (const window of windows) {
      const targets = entries.filter(other => other.controlId === window.target.controlId &&
        other.formIndex === window.target.formIndex && (!other.sourceContext ||
          (other.sourceContext.predecessorControlId === entry.controlId &&
          other.sourceContext.predecessorFormIndex === entry.formIndex &&
          other.sourceContext.grade === (entry.sourceContext?.grade ?? 0))));
      const lengths = new Set(targets.map(row => JSON.stringify([row.bestCutoffDeltaMs,row.naturalStopDeltaMs])));
      if (lengths.size === 1) {
        [window.bestCutoffDeltaMs, window.naturalStopDeltaMs] = JSON.parse([...lengths][0]);
      }
    }
  }
}

function runInThread(bundle, root, batches, onResult) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(bundle, { workerData: { root, batches } });
    worker.on('message', onResult);
    worker.once('error', reject);
    worker.once('exit', code => code === 0 ? resolve() : reject(new Error(`生成线程退出 ${code}`)));
  });
}

async function main() {
  const { values } = parseArgs({ options: {
    jobs: { type: 'string' }, character: { type: 'string', multiple: true },
    output: { type: 'string' }, check: { type: 'boolean' },
  } });
  const jobs = Number(values.jobs ?? Math.min(8, availableParallelism()));
  assert(Number.isSafeInteger(jobs) && jobs >= 1, '--jobs 必须为正整数');
  assert(!values.character || values.output || values.check, '--character 抽样需要提供独立的 --output');
  const catalogPath = resolve(repository, 'src/data/cn3217420HandoffCatalog.json');
  const output = values.output ? resolve(values.output) : catalogPath;
  const checkFrozenSubset = values.check && values.character && !values.output;
  assert(!values.character || output !== catalogPath || checkFrozenSubset, '抽样不能覆盖完整目录');
  const frozen = JSON.parse(await readFile(resolve(repository, 'src/data/cn3217420PlanningCatalog.json'), 'utf8'));
  assert.equal(frozen.sourceSnapshotId, sourceSnapshotId);
  const roster = frozen.characters.map(row => row.characterId).sort((a, b) => a - b);
  assert.equal(roster.length, 23);
  const ids = values.character ? [...new Set(values.character.map(Number))].sort((a, b) => a - b) : roster;
  assert(ids.every(id => roster.includes(id)), '包含未知公测角色');
  const started = performance.now();
  const temporary = await mkdtemp(resolve(tmpdir(), 'azpr-handoff-catalog-'));
  const bundle = resolve(temporary, 'generate.mjs');
  try {
    const { build } = await import('esbuild');
    await build({ entryPoints: [fileURLToPath(import.meta.url)], outfile: bundle,
      bundle: true, platform: 'node', format: 'esm', logLevel: 'error',
      define: { 'import.meta.env': JSON.stringify({ MODE: 'cn-boss-public-beta' }) },
      alias: { '@': resolve(repository, 'src') },
      external: ['esbuild', '../../data/generated/cn-pet-sources/*', '*cnPlanningSupportedFreeInput.json'],
    });
    // Schedule Xiaoyu's independent witness batches first. Assemble rows in
    // roster, witness-grade and source order regardless of completion order.
    const batches = [
      ...(ids.includes(109002)?summerGrades.map(summerGrade=>({characterId:109002,summerGrade})):[]),
      ...(ids.includes(101010)?[...[6,0].flatMap(witnessGrade=>witnessOffsets.map(witnessOffset=>({characterId:101010,witnessGrade,witnessOffset}))),
        ...intermediateGrades.map(witnessGrade => ({
          characterId:101010,witnessGrade,witnessOffset:xiaoyuA5WitnessOffset,witnessCount:1,
        }))]:[]),
      ...ids.map(characterId=>({characterId})),
    ];
    const lanes = Array.from({ length: Math.min(batches.length, jobs) }, () => []);
    batches.forEach((batch, index) => lanes[index % lanes.length].push(batch));
    const completed = new Map();
    const errors = [];
    const batchKey = (characterId,witnessGrade,witnessOffset=0) => `${characterId}:${witnessGrade??'base'}:${witnessOffset}`;
    const summerKey=grade=>`109002:compound:${grade}`;
    const runs = await Promise.allSettled(lanes.map(lane => runInThread(bundle, repository, lane, result => {
      if (result.error) {
        errors.push(result.error);
        console.error(result.error);
        return;
      }
      completed.set(result.summerGrade==null?batchKey(result.characterId,result.witnessGrade,result.witnessOffset):summerKey(result.summerGrade),result);
      if (result.replayErrors.length) console.error(result.replayErrors.join('\n'));
      const grade=result.summerGrade!=null?` ${result.summerGrade} 弦复合`:
        result.witnessGrade==null?'':` ${result.witnessGrade} 弦 #${result.witnessOffset+1}`;
      console.error(`${completed.size}/${batches.length} ${result.characterId}${grade} · ${result.entries.length} 形态 · ${result.replays} 次回放`);
    })));
    for (const run of runs) if (run.status === 'rejected') errors.push(run.reason);
    assert(!errors.length, `已完成 ${completed.size}/${batches.length}，剩余批次生成失败`);
    assert.equal(completed.size, batches.length);
    const entries = ids.flatMap(id => {
      const base=completed.get(batchKey(id)).entries;
      if (id === 109002) {
        const witnesses = summerGrades.flatMap(grade => completed.get(summerKey(grade)).entries);
        return [...base, ...witnesses.filter(row => !row.compound.inputWitness),
          ...witnesses.filter(row => row.compound.inputWitness)];
      }
      if(id!==101010)return base;
      const derived=[0,6].flatMap(grade=>witnessOffsets.flatMap(offset=>completed.get(batchKey(id,grade,offset)).entries));
      const intermediate = intermediateGrades.flatMap(grade =>
        completed.get(batchKey(id,grade,xiaoyuA5WitnessOffset)).entries);
      const combined=[...base,...derived,...intermediate];
      attachXiaoyuDerivationLengths(combined);
      return combined;
    });
    const header = { schemaVersion: 1, sourceSnapshotId: 'cn-pc-3217420',
      reference: { planningSourceSnapshotId: sourceSnapshotId, observationMs, stepMs, attackSpeed: 1, initialEnergy: 100, grade: 0 },
      characterIds: ids };
    const serializedRows = entries.map(row => JSON.stringify(row));
    const serialized = `${JSON.stringify(header).slice(0, -1)},\n"entries":[\n${serializedRows.join(',\n')}\n]}\n`;
    if (values.check) {
      const existing = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
      if (checkFrozenSubset) {
        const frozenRows = existing.split('\n').filter(line => line.startsWith('{"characterId":'))
          .map(line => line.replace(/,$/, ''));
        const selectedRows = frozenRows.filter(line => ids.includes(JSON.parse(line).characterId));
        assert.deepEqual(serializedRows, selectedRows, '重生成的角色条目与冻结目录不同');
      } else {
        assert.equal(existing, serialized, '生成结果与冻结目录不同');
      }
    } else {
      await mkdir(dirname(output), { recursive: true });
      const pending = `${output}.${process.pid}.tmp`;
      await writeFile(pending, serialized, { encoding: 'utf8', flag: 'wx' });
      await rename(pending, output);
    }
    const statuses = Object.fromEntries(['verified', 'candidate', 'unknown', 'blocked'].map(value => [value, 0]));
    for (const entry of entries) for (const guide of Object.values(entry.transitions)) statuses[guide.status]++;
    console.log(JSON.stringify({ output, characters: ids.length, entries: entries.length, statuses,
      bytes: Buffer.byteLength(serialized), elapsedMs: Math.round(performance.now() - started) }));
  } finally {
    await unlink(bundle).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(temporary);
  }
}

if (isMainThread) await main();
else {
  const api = await sources();
  for (const batch of workerData.batches) {
    try {
      parentPort.postMessage(await generateHero(api, batch));
    } catch (error) {
      parentPort.postMessage({ error: `角色 ${batch.characterId}：${error.stack??error.message}${error.cause ? '\n' + error.cause.message : ''}` });
    }
  }
}
