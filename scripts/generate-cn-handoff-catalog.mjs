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

async function generateHero(api, { characterId, witnessGrade, witnessOffset, witnessCount = witnessBatchSize }) {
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
      ...(witnessGrade>0?{nativePanel:1,characterLevel:100}:{}) },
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
        const successor=lifeFor(solo.run([...prefix,draft(skillId,'window-next',time,inputType===1)]),'window-next');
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

  async function emit(prefix, kind, result = solo.run(prefix), sourceContext, summerCompound) {
    const predecessor = prefix.at(-1);
    const rootLife = lifeFor(result, predecessor.id);
    const group = summerCompound && api.projectCnSemanticMainSkillGroups({scenario:result.compilation.scenario,
      lifecycles:result.simulation.cnActionProgramRuns.mainSkillLifecycles}).find(row=>row.actionId===predecessor.id);
    const life = summerCompound ? lifeFor(result,group?.finalActionId) : rootLife;
    assert(life && Number.isSafeInteger(life.formIndex), `${hero.name}/${predecessor.id} 未获得执行形态`);
    const previous = prefix.length>1 ? lifeFor(result,prefix.at(-2).id) : null;
    const compound = summerCompound ? {
      inputControlId:rootLife.controlId,inputFormIndex:rootLife.formIndex,tailControlId:life.controlId,tailFormIndex:life.formIndex,
      tailStartDeltaMs:life.startedAtMs-rootLife.startedAtMs,predecessorControlId:previous?.controlId??null,
      predecessorFormIndex:previous?.formIndex??null,predecessorDeltaMs:previous?rootLife.startedAtMs-previous.startedAtMs:null,
      grade:summerCompound.grade,chargeDurationMs:predecessor.chargeDurationMs??null,
    } : null;
    const identity = `${characterId}:${life.skillId}:${life.controlId}:${life.formIndex}:${kind}` +
      (sourceContext || compound ? ':' + JSON.stringify(sourceContext??compound) : '');
    if (seen.has(identity)) return;
    seen.add(identity);
    const { startedAtMs: startMs } = rootLife;
    const transitions = {};
    async function guideFor(next, base, runner, anchorMs) {
      const stops = new Map();
      const successorForms = new Map();
      const unavailable = new Set();
      const guide = await api.verifyCnHandoffGuide({
        result: base, prefixKey: identity,
        query: { actorId, actionId: predecessor.id, next, ...(anchorMs != null ? { anchorMs } : {}) },
        replay(point) {
          const actionId = 'next';
          const input = next.inputType === 'switch'
            ? api.draft.createCnPlanningSwitchDraft({
              catalog: api.catalog, id: actionId, actorCharacterId: characterId, targetCharacterId: partner, startMs: point.inputAtMs,
            })
            : draft(next.skillId, actionId, point.inputAtMs, next.inputType === 1);
          let result;
          try { result = runner.run([...prefix, input]); }
          catch (error) {
            // An unresolved native ordering cannot rule the candidate out.
            if (error.message === 'CN healing source ATK is missing') {
              unavailable.add('source-healing-attack-unbound');
              return {};
            }
            if (unavailableTiming.test(error.message)) {
              if(characterId===109002&&/同帧，需要明确先后顺序/.test(error.message))
                unavailable.add('same-tick-trigger-order-unproven');
              return {};
            }
            if (rejectedTiming.some(pattern => pattern.test(error.message)))
              return { rejected: true, ...(error.message === `CN insufficient SP for action ${actionId}` ? { reason: 'insufficient-sp' } : {}) };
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
      return { guide, stoppedAtMs: stops.get(guide?.safe?.inputAtMs), unavailable, successorForms };
    }
    let naturalStopDeltaMs = null;
    function record(successorKind, { guide, stoppedAtMs, unavailable, successorForms }) {
      const row = compactGuide(guide, startMs);
      if (unavailable.size) row.reasons = [...new Set([...(row.reasons ?? []), ...unavailable])];
      if (row.safeDeltaMs != null) {
        const observedStop = Number.isSafeInteger(stoppedAtMs);
        if (observedStop) row.predecessorStopDeltaMs = stoppedAtMs - startMs;
        row.stopsPredecessor = observedStop && stoppedAtMs <= guide.safe.inputAtMs &&
          naturalStopDeltaMs != null && row.predecessorStopDeltaMs < naturalStopDeltaMs;
      }
      if ((characterId === 101010 || characterId === 109002) && guide) {
        const hints = new Map();
        for (const point of [guide.earliest,guide.safe]) {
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
      if(compound&&index!==0){
        transitions[successorKinds[index]]=summerCompound.reference?.transitions[successorKinds[index]]??
          {status:'unknown',earliestDeltaMs:null,sustainedDeltaMs:null,safeDeltaMs:null,reasons:['compound-successor-unmeasured']};
        continue;
      }
      const measured = await guideFor({
        actorId, inputType: index + 1, skillId: next.skillId,
        ...(index === 1 ? { heldSinceMs: startMs } : {}),
      }, result, summerCompound?.runner??solo);
      naturalStopDeltaMs ??= measured.guide?.naturalStopMs == null ? null : measured.guide.naturalStopMs - startMs;
      record(successorKinds[index], measured);
    }
    let teamResult;
    if(!compound){
      try { teamResult = team.run(prefix); }
      catch (error) { if (!unboundReplay(error)) throw error; }
      const teamLife = teamResult && lifeFor(teamResult, predecessor.id);
      const sameForm = teamLife && teamLife.controlId === life.controlId &&
        teamLife.formIndex === life.formIndex && teamLife.startedAtMs === startMs;
      const switched = sameForm
        ? await guideFor({ actorId, inputType: 'switch', targetActorId: `actor-${partner}` }, teamResult, team, startMs + stepMs)
        : { guide: null, unavailable: new Set(['source-switch-prefix-unresolved']) };
      record('switch', switched);
    }else transitions.switch={status:'unknown',earliestDeltaMs:null,sustainedDeltaMs:null,safeDeltaMs:null,reasons:['compound-successor-unmeasured']};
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
    if(compound){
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
    const prefix = [];
    for (const action of actualNormals) {
      prefix.push(draft(normal.skillId, action.id, action.startMs, true));
      await emit(prefix, normal.actionKind);
    }
    for (const move of standard.slice(1)) await emit([draft(move.skillId, 'first', 0)], move.actionKind);
    if(characterId===109002){
      const naked=entries.find(row=>row.controlId===10900210);
      const last=entries.find(row=>row.normalStage===actualNormals.length);
      const a6HeavyAt=actualNormals.at(-1).startMs+last.transitions['charged-attack'].safeDeltaMs;
      for(let grade=0;grade<=6;grade++){
        const reference={...options,baseline:{...options.baseline,grade,...(grade>0?{nativePanel:1,characterLevel:50}:{})}};
        const runner=createRunner(api,(actions,extra)=>api.applyCnBossReleaseScope(
          api.createCnCharacterPlanningInput({...reference,...extra,actions},source)));
        const move=(inputType,id,startMs)=>draft(standard[inputType-1].skillId,id,startMs);
        const e=move(3,'e',0),r=move(4,'r',0);
        const witnesses=[
          [[],0,null],[[e],1800,null],[[r],4580,null],[prefix,a6HeavyAt,null],
          [[],0,120],[[e],1800,120],
        ];
        for(const [before,at,chargeDurationMs] of witnesses){
          const h={...move(2,'h',at),chargeDurationMs};
          const actions=[...before,h];
          const result=runner.run(actions);
          let nakedReference=null;
          if(!before.length&&chargeDurationMs==null){
            const group=api.projectCnSemanticMainSkillGroups({scenario:result.compilation.scenario,
              lifecycles:result.simulation.cnActionProgramRuns.mainSkillLifecycles}).find(row=>row.actionId==='h');
            const sameTick=lifeFor(result,group?.finalActionId)?.startedAtMs;
            assert(Number.isSafeInteger(sameTick));
            const transitions={};
            for(const inputType of [3,4]){
              const next={actorId,inputType,skillId:standard[inputType-1].skillId};
              const {guide}=api.observeCnHandoffCandidates({result,query:{actorId,actionId:'h',next}});
              const kind=successorKinds[inputType-1];
              try{runner.run([...actions,move(inputType,'same-tick',sameTick)]);}
              catch(error){
                if(!/同帧，需要明确先后顺序/.test(error.message))throw error;
                transitions[kind]={...compactGuide(guide,at),uncertainDeltaMs:sameTick-at,
                  reasons:[...new Set([...(guide.reasons??[]),'same-tick-trigger-order-unproven'])]};
              }
              if(grade===0&&transitions[kind])transitions[kind]={...naked.transitions[kind],
                uncertainDeltaMs:sameTick-at};
            }
            nakedReference={transitions};
          }
          await emit(actions,'charged-attack',result,null,{runner,grade,reference:nakedReference});
        }
      }
    }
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
  return { characterId, witnessGrade, witnessOffset, entries, replays:solo.count+team.count, replayErrors:[...replayErrors] };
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
    const batches = ids.includes(101010)
      ? [...[6,0].flatMap(witnessGrade=>witnessOffsets.map(witnessOffset=>({characterId:101010,witnessGrade,witnessOffset}))),
        { characterId:101010 },
        ...intermediateGrades.map(witnessGrade => ({
          characterId:101010,witnessGrade,witnessOffset:xiaoyuA5WitnessOffset,witnessCount:1,
        })),
        ...ids.filter(id=>id!==101010).map(characterId=>({characterId}))]
      : ids.map(characterId=>({characterId}));
    const lanes = Array.from({ length: Math.min(batches.length, jobs) }, () => []);
    batches.forEach((batch, index) => lanes[index % lanes.length].push(batch));
    const completed = new Map();
    const errors = [];
    const batchKey = (characterId,witnessGrade,witnessOffset=0) => `${characterId}:${witnessGrade??'base'}:${witnessOffset}`;
    const runs = await Promise.allSettled(lanes.map(lane => runInThread(bundle, repository, lane, result => {
      if (result.error) {
        errors.push(result.error);
        console.error(result.error);
        return;
      }
      completed.set(batchKey(result.characterId,result.witnessGrade,result.witnessOffset), result);
      if (result.replayErrors.length) console.error(result.replayErrors.join('\n'));
      const grade=result.witnessGrade==null?'':` ${result.witnessGrade} 弦 #${result.witnessOffset+1}`;
      console.error(`${completed.size}/${batches.length} ${result.characterId}${grade} · ${result.entries.length} 形态 · ${result.replays} 次回放`);
    })));
    for (const run of runs) if (run.status === 'rejected') errors.push(run.reason);
    assert(!errors.length, `已完成 ${completed.size}/${batches.length}，剩余批次生成失败`);
    assert.equal(completed.size, batches.length);
    const entries = ids.flatMap(id => {
      const base=completed.get(batchKey(id)).entries;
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
