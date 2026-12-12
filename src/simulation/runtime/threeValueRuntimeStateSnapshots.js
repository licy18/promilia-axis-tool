import {
  createRuntimeAppliedDeltaFromInvocation,
  createThreeValueRuntimeCalculatorInvocation,
  summarizeThreeValueRuntimeCalculatorInvocations,
} from './threeValueRuntimeCalculatorInvocation';
import {createCnNativePacketDeltas} from '../generation/threeValueGenerationLayer';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

export const THREE_VALUE_RUNTIME_STATE_SNAPSHOT_CONTRACT_NAME =
  'AzPrThreeValueRuntimeStateSnapshot';

export function createThreeValueRuntimeStateSnapshots({
  scenario = {},
  appliedDeltas = [],
  threeValueMechanicsAdapterRegistry = null,
} = {}) {
  const enemyBaseline = createThreeValueRuntimeEnemyBaseline(scenario);
  const hpBars = scenario.enemy?.hpBars;
  const remainingAfterBar = hpBars?.map((_, index) =>
    hpBars.slice(index + 1).reduce((total, hp) => total + hp, 0));
  const readHpBar = hp => {
    const active = remainingAfterBar.findIndex(remaining => hp > remaining);
    const index = active < 0 ? hpBars.length - 1 : active;
    return { index, maxHp: hpBars[index], remainingHp: Math.max(0, hp - remainingAfterBar[index]) };
  };
  const actorRecords = new Map(
    (scenario?.actors ?? []).map((actor, index) => [
      actor.id,
      { actor, order: index },
    ])
  );
  const enemyHpState = createRuntimeStateAccumulator({
    baseline: enemyBaseline.hp,
    deltaDirection: 'decrease',
  });
  const enemyToughnessState = createRuntimeStateAccumulator({
    baseline: enemyBaseline.toughness,
    deltaDirection: 'decrease',
    preservePrecision:threeValueMechanicsAdapterRegistry?.adaptersByTrack?.enemyToughnessDamage?.numericPrecision==='exact',
  });
  const selfEnergyStateByActor = new Map();
  const preserveEnergyPrecision=threeValueMechanicsAdapterRegistry?.adaptersByTrack?.selfEnergyChange?.numericPrecision==='exact';
  const actorHpStateByActor=new Map();
  for(const [actorId,baseline] of Object.entries(scenario.cnActorHpBaselines??{})) {
    if(!actorRecords.has(actorId)||!Number.isFinite(baseline.initialHp)||!Number.isFinite(baseline.maxHp)||
        baseline.maxHp<=0||baseline.initialHp<0||baseline.initialHp>baseline.maxHp)
      throw new Error('explicit CN actor HP baseline required');
    actorHpStateByActor.set(actorId,createRuntimeStateAccumulator({baseline:{initialValue:baseline.initialHp,maxValue:baseline.maxHp,
      sourceStatus:'cn-explicit-actor-hp'},deltaDirection:'decrease',
      preservePrecision:threeValueMechanicsAdapterRegistry?.adaptersByTrack?.actorHpDamage?.numericPrecision==='exact'}));
  }

  for (const { actor, order } of actorRecords.values()) {
    selfEnergyStateByActor.set(
      actor.id,
      createRuntimeSelfEnergyActorState({ actor, order, scenario,preservePrecision:preserveEnergyPrecision })
    );
  }

  const runtimeDeltas = [];
  const calculatorInvocations = [];
  const stateAdvances=[];
  const advanceToughness=timeMs=>{
    const advance=threeValueMechanicsAdapterRegistry?.adaptersByTrack?.enemyToughnessDamage?.advanceState;
    if(typeof advance!=='function')return;
    for(const update of advance({timeMs,currentPoint:enemyToughnessState.currentValue})??[]){
      if(update.metric!=='enemyToughness'||!Number.isFinite(update.value)||update.value<0||update.value>enemyToughnessState.maxValue)
        throw new Error('运行期韧性时钟必须返回有效的明确资源值');
      const before=enemyToughnessState.currentValue;
      applyRuntimeStateDelta(enemyToughnessState,before-update.value);
      stateAdvances.push({...update,before,after:enemyToughnessState.currentValue});
    }
  };
  const snapshots=[];
  let queue=appliedDeltas,callbackOrdinal=appliedDeltas.length,callbackActions;
  for(let index=0;index<queue.length;index++){
    // Keep old packet ordinals for simulations without runtime insertions.
    const delta=callbackActions?{...queue[index],runtimeSequenceIndex:index}:queue[index];
    advanceToughness(delta.timeMs);
    const hpTargetActorId=delta.trackKey==='actorHpDamage'?(delta.mechanismContext?.ownership?.hpTargetActorId??delta.actorId):null;
    const actorHpState=hpTargetActorId?actorHpStateByActor.get(hpTargetActorId):null;
    if(hpTargetActorId&&!actorHpState) throw new Error('CN received damage has no actor HP baseline');
    const energyOwnerActorId = resolveRuntimeEnergyOwnerActorId(delta);
    const energyActorState = ensureRuntimeSelfEnergyActorState({
      delta,
      energyOwnerActorId,
      actorRecords,
      selfEnergyStateByActor,
      scenario,
      preservePrecision:preserveEnergyPrecision,
    });
    const before = createRuntimeStateSnapshotValues({
      enemyHpState,
      enemyToughnessState,
      energyActorState,
      actorHpState,hpTargetActorId,
    });
    if (hpBars && delta.trackKey === 'enemyHpDamage') before.enemyHpBar = readHpBar(enemyHpState.currentValue);
    const targetEnemyId = hpTargetActorId?null:
      delta.mechanismContext?.ownership?.targetEnemyId ??
      (scenario?.enemy ? (scenario.enemy.id ?? 'scenario-enemy') : null) ??
      null;
    const runtimeCalculatorInvocation =
      createThreeValueRuntimeCalculatorInvocation({
        delta,
        stateBefore: before,
        runtimeOwnership: { energyOwnerActorId, targetEnemyId,hpTargetActorId },
        threeValueMechanicsAdapterRegistry,
      });
    const runtimeDelta = createRuntimeAppliedDeltaFromInvocation(
      delta,
      runtimeCalculatorInvocation
    );
    runtimeDeltas.push(runtimeDelta);
    calculatorInvocations.push(runtimeCalculatorInvocation);
    const stateEffectProposal = runtimeCalculatorInvocation.stateEffectProposal;
    const primaryMetricKey = stateEffectProposal.ready
      ? stateEffectProposal.writeMetric
      : 'unknown';
    const deltaValues =
      createRuntimeStateSnapshotDeltaValues(stateEffectProposal);

    // ChangeHP clamps a damaging hit to LocalHp before requesting a phase change.
    // Keep the state ledger in total HP and keep the current bar visible to the calculator.
    const appliedHp = before.enemyHpBar
      ? Math.min(deltaValues.enemyHp, before.enemyHpBar.remainingHp)
      : deltaValues.enemyHp;
    applyRuntimeStateDelta(enemyHpState, appliedHp);
    applyRuntimeStateDelta(enemyToughnessState, deltaValues.enemyToughness);
    if(actorHpState) applyRuntimeStateDelta(actorHpState,deltaValues.actorHp);
    if (energyActorState) {
      applyRuntimeStateDelta(energyActorState.state, deltaValues.selfEnergy);
    }

    const after = createRuntimeStateSnapshotValues({
      enemyHpState,
      enemyToughnessState,
      energyActorState,
      actorHpState,hpTargetActorId,
    });
    if (before.enemyHpBar) after.enemyHpBar = readHpBar(enemyHpState.currentValue);
    const afterApply=threeValueMechanicsAdapterRegistry?.adaptersByTrack?.[delta.trackKey]?.afterApply;
    if(stateEffectProposal.ready&&typeof afterApply==='function'){
      const response=afterApply({delta:runtimeDelta,before,after});
      const emitted=response?.nativeCallbackPackets;
      if(emitted?.length){
        if(delta.sourceKind!=='cn-native-packet'||emitted.some(p=>{
          if(p.timeMs!==delta.timeMs||p.sourceIdentity?.causedByHitKey!==delta.hitKey||p.damage||p.weakness||p.incomingDamage)return true;
          if(p.energy?.nativeOwnElement&&!p.healing)return false;
          const defeat=p.sourceIdentity?.nativeDefeat;
          return !(p.healing&&!p.energy&&defeat?.policy==='source-local-settled-death-reference'&&
            defeat.hitKey===delta.hitKey&&defeat.beforeHp>0&&defeat.afterHp===0&&after.enemyHp?.currentValue===0&&
            defeat.targetId===targetEnemyId&&defeat.killerActorId===p.actorId&&p.targetId===p.actorId);
        }))throw new Error('原生回调载荷必须由刚完成的同刻结算包发出');
        if(!callbackActions){
          queue=[...queue];callbackActions=new Map(scenario.actions.map(action=>[action.id,action]));
        }
        const added=[...emitted].sort((a,b)=>compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)).flatMap(packet=>
          createCnNativePacketDeltas({scenario,actionsById:callbackActions,packet,index:callbackOrdinal++}));
        // Native callbacks execute after the committed HP/weakness, before
        // the next scheduled phase of the original hit.
        queue.splice(index+1,0,...added);
      }
      const passive=response?.nativePetPassiveDamage;
      if(passive){
        const {source,additions,removals,readSourcePath,dotCovers}=passive;
        const later=packet=>packet.timeMs>delta.timeMs||packet.timeMs===delta.timeMs&&
          compareSourceSequencePaths(packet.sourceSequencePath,source.sourceSequencePath)>0;
        const valid=packet=>{
          const identity=packet.sourceIdentity,passive=identity?.nativeFixedPetPassive;
          return packet.actionId===null&&packet.damage&&!packet.healing&&!packet.energy&&!packet.incomingDamage&&
            packet.targetId===targetEnemyId&&identity?.nativePetInstanceId&&identity.nativePetCastId&&
            Array.isArray(passive?.lineage)&&passive.lineage.at(-1)===passive.skillId&&
            new Set(passive.lineage).size===passive.lineage.length&&
            (passive.causeHitKey&&passive.causeHitKey===identity.causedByHitKey||
              passive.causeStopId&&passive.causeStopCastId)&&later(packet);
        };
        const validDotRemoval=packet=>{
          const cover=dotCovers?.get(packet.hitKey),identity=packet.sourceIdentity;
          const {application,removal}=cover??{};
          return packet.actionId===null&&packet.damage&&!packet.healing&&!packet.energy&&!packet.incomingDamage&&
            packet.targetId===targetEnemyId&&packet.timeMs>delta.timeMs&&identity?.nativePetInstanceId&&identity.nativePetCastId&&
            identity.sourceTimeTrigger?.policy==='source-target-dot-loop-reference'&&
            identity.sourceTimeTrigger.elementId===identity.elementConfigId&&
            removal?.kind==='target-element-remove'&&removal.reason==='cover-replaced'&&
            removal.id===`${identity.sourceListenerId}:cover-replaced`&&removal.elementId===identity.elementConfigId&&
            application?.kind==='target-dot-apply'&&application.elementId===removal.elementId&&application.effectId===removal.effectId&&
            application.nativePetInstanceId&&application.nativePetCastId&&application.causedByHitKey===delta.hitKey&&
            application.timeMs===delta.timeMs&&removal.timeMs===delta.timeMs&&
            compareSourceSequencePaths(application.sourceSequencePath,removal.sourceSequencePath)===0&&
            compareSourceSequencePaths(application.sourceSequencePath,source.sourceSequencePath)>0;
        };
        if(delta.sourceKind!=='cn-native-packet'||source.hitKey!==delta.hitKey||
            additions.some(packet=>!valid(packet))||removals.some(packet=>!valid(packet)&&!validDotRemoval(packet)))
          throw new Error('奇波被动伤害需要真实结算来源及尚未结算的有序位置');
        if(!callbackActions){
          queue=[...queue];callbackActions=new Map(scenario.actions.map(action=>[action.id,action]));
        }
        const removed=new Set(removals.map(packet=>packet.hitKey));
        for(let next=queue.length-1;next>index;next--)if(removed.has(queue[next].hitKey))queue.splice(next,1);
        for(const packet of additions){
          let next=index+1;
          while(next<queue.length&&(queue[next].timeMs<packet.timeMs||queue[next].timeMs===packet.timeMs&&
            compareSourceSequencePaths(readSourcePath(queue[next].hitKey)??[],packet.sourceSequencePath)<=0))next++;
          const added=createCnNativePacketDeltas({scenario,actionsById:callbackActions,packet,index:callbackOrdinal++});
          queue.splice(next,0,...added);
        }
      }
    }
    const primaryState = before[primaryMetricKey] ?? null;
    const baselineConfirmed = primaryState?.baselineConfirmed === true;

    snapshots.push({
      schemaVersion: 2,
      sourceKind: 'azpr-three-value-runtime-state-snapshot',
      contractName: THREE_VALUE_RUNTIME_STATE_SNAPSHOT_CONTRACT_NAME,
      status: baselineConfirmed
        ? 'runtime-state-snapshot-ready'
        : 'runtime-state-snapshot-pending-baseline',
      sourceDeltaId: delta.id ?? delta.sourceDeltaId ?? null,
      runtimeSequenceIndex: delta.runtimeSequenceIndex ?? index,
      actionId: delta.actionId ?? null,
      hitKey: delta.hitKey ?? null,
      frameIndex: strictRuntimeNumberOrNull(delta.frameIndex),
      timeMs: strictRuntimeNumberOrNull(delta.timeMs),
      trackKey: delta.trackKey ?? null,
      primaryMetricKey,
      changedMetricKeys: [primaryMetricKey].filter(
        metricKey => metricKey !== 'unknown'
      ),
      energyOwnerActorId,
      targetEnemyId,
      ...(hpTargetActorId?{hpTargetActorId}:{}),
      mechanismContextStatus:
        delta.mechanismContextStatus ?? delta.mechanismContext?.status ?? null,
      runtimeCalculatorInvocation,
      stateEffectProposal,
      runtimeCalculatorAdapterKey: runtimeCalculatorInvocation.adapter.key,
      runtimeCalculationChanged: runtimeCalculatorInvocation.changed,
      baselineConfirmed,
      before,
      delta: deltaValues,
      after,
      applied: stateEffectProposal.ready,
    });
  }

  const selfEnergyByActor = [...selfEnergyStateByActor.values()]
    .sort((left, right) => left.order - right.order)
    .map(actorState => ({
      actorId: actorState.actorId,
      actorName: actorState.actorName,
      resource: 'sp',
      baseline: actorState.baseline,
      finalState: createRuntimeStateSnapshotValue(actorState.state, {
        actorId: actorState.actorId,
      }),
    }));
  advanceToughness(scenario.time?.durationMs??appliedDeltas.at(-1)?.timeMs??0);
  const finalEnemyHp = createRuntimeStateSnapshotValue(enemyHpState);
  const finalEnemyToughness =
    createRuntimeStateSnapshotValue(enemyToughnessState);
  const readySnapshotCount = snapshots.filter(
    snapshot => snapshot.baselineConfirmed
  ).length;
  const calculatorInvocationSummary =
    summarizeThreeValueRuntimeCalculatorInvocations(calculatorInvocations);

  return {
    ...(stateAdvances.length?{stateAdvances}:{}),
    schemaVersion: 2,
    sourceKind: 'azpr-three-value-runtime-state-snapshots',
    contractName: THREE_VALUE_RUNTIME_STATE_SNAPSHOT_CONTRACT_NAME,
    status:
      snapshots.length > 0
        ? 'runtime-state-snapshots-ready'
        : 'runtime-state-snapshots-ready-no-applied-deltas',
    baseline: {
      enemy: enemyBaseline,
      selfEnergyByActor,
    },
    snapshots,
    runtimeDeltas,
    ...(actorHpStateByActor.size?{actorHpByActor:[...actorHpStateByActor].map(([actorId,state])=>({actorId,finalState:createRuntimeStateSnapshotValue(state,{actorId})}))}:{}),
    calculatorInvocations,
    calculatorInvocationSummary,
    summary: {
      snapshotCount: snapshots.length,
      readySnapshotCount,
      pendingBaselineSnapshotCount: snapshots.length - readySnapshotCount,
      enemyHpInitial: finalEnemyHp.initialValue,
      enemyHpFinal: finalEnemyHp.currentValue,
      enemyToughnessInitial: finalEnemyToughness.initialValue,
      enemyToughnessFinal: finalEnemyToughness.currentValue,
      selfEnergyActorCount: selfEnergyByActor.length,
      selfEnergyBaselineReadyActorCount: selfEnergyByActor.filter(
        actor => actor.finalState.baselineConfirmed
      ).length,
      selfEnergyFinalByActor: selfEnergyByActor.map(actor => ({
        actorId: actor.actorId,
        actorName: actor.actorName,
        initialValue: actor.finalState.initialValue,
        delta: actor.finalState.cumulativeDelta,
        currentValue: actor.finalState.currentValue,
        baselineStatus: actor.finalState.baselineStatus,
      })),
      runtimeCalculatorInvocationCount:
        calculatorInvocationSummary.invocationCount,
      runtimeCalculatorPassthroughInvocationCount:
        calculatorInvocationSummary.passthroughInvocationCount,
      runtimeCalculatorReplacedInvocationCount:
        calculatorInvocationSummary.replacedInvocationCount,
      runtimeCalculatorFallbackInvocationCount:
        calculatorInvocationSummary.fallbackInvocationCount,
      runtimeCalculatorCustomAdapterInvocationCount:
        calculatorInvocationSummary.customAdapterInvocationCount,
      mechanicsAdapterContractName:
        calculatorInvocationSummary.mechanicsAdapterContractName,
      mechanicsAdapterContractVersion:
        calculatorInvocationSummary.mechanicsAdapterContractVersion,
      mechanicsAdapterRegistrationKeys:
        calculatorInvocationSummary.registrationKeys,
      mechanicsProfileIds: calculatorInvocationSummary.mechanicsProfileIds,
      mechanicsProfileVersions:
        calculatorInvocationSummary.mechanicsProfileVersions,
      mechanicsProfileStatuses:
        calculatorInvocationSummary.mechanicsProfileStatuses,
      mechanicsProfileFallbackInvocationCount:
        calculatorInvocationSummary.mechanicsProfileFallbackInvocationCount,
      mechanicsProfileCapabilityReadyInvocationCount:
        calculatorInvocationSummary.mechanicsProfileCapabilityReadyInvocationCount,
      mechanicsProfileCapabilityMissingInvocationCount:
        calculatorInvocationSummary.mechanicsProfileCapabilityMissingInvocationCount,
      operandSourceBindingRequiredInvocationCount:
        calculatorInvocationSummary.operandSourceBindingRequiredInvocationCount,
      operandSourceBindingReadyInvocationCount:
        calculatorInvocationSummary.operandSourceBindingReadyInvocationCount,
      operandSourceBindingInvalidInvocationCount:
        calculatorInvocationSummary.operandSourceBindingInvalidInvocationCount,
      operandSourceBindingCompatibleUnboundInvocationCount:
        calculatorInvocationSummary.operandSourceBindingCompatibleUnboundInvocationCount,
      operandSourceBindingStates:
        calculatorInvocationSummary.operandSourceBindingStates,
      operandSourceBindingKinds:
        calculatorInvocationSummary.operandSourceBindingKinds,
      operandSourceBindingIssueCodes:
        calculatorInvocationSummary.operandSourceBindingIssueCodes,
      stateEffectProposalReadyInvocationCount:
        calculatorInvocationSummary.stateEffectProposalReadyInvocationCount,
      stateEffectProposalMissingInvocationCount:
        calculatorInvocationSummary.stateEffectProposalMissingInvocationCount,
      runtimeCalculatorAdapterKeys: calculatorInvocationSummary.adapterKeys,
      runtimeCalculatorInvocationStatuses: calculatorInvocationSummary.statuses,
      runtimeMechanismConfigurationReadyInvocationCount:
        calculatorInvocationSummary.mechanismConfigurationReadyInvocationCount,
      runtimeMechanismConfigurationMissingInvocationCount:
        calculatorInvocationSummary.mechanismConfigurationMissingInvocationCount,
      runtimeMechanismConfigurationStatuses:
        calculatorInvocationSummary.mechanismConfigurationStatuses,
      runtimeConfigurationInstanceIds:
        calculatorInvocationSummary.configurationInstanceIds,
      runtimeConfigurationReplayIdentities:
        calculatorInvocationSummary.configurationReplayIdentities,
      configurationRuntimeBindingReadyInvocationCount:
        calculatorInvocationSummary.configurationRuntimeBindingReadyInvocationCount,
      configurationRuntimeBindingMissingInvocationCount:
        calculatorInvocationSummary.configurationRuntimeBindingMissingInvocationCount,
      applied: true,
    },
    applied: true,
  };
}

export function createThreeValueRuntimeEnemyBaseline(scenario) {
  const enemy = scenario?.enemy ?? {};
  const inheritedEnemyCandidate = scenario?.initialRuntimeState?.enemy ?? null;
  const inheritedEnemy =
    !inheritedEnemyCandidate?.enemyId ||
    inheritedEnemyCandidate.enemyId === enemy.id
      ? inheritedEnemyCandidate
      : null;
  const inheritedHp = strictRuntimeNumberOrNull(
    inheritedEnemy?.hp?.currentValue
  );
  const inheritedToughness = strictRuntimeNumberOrNull(
    inheritedEnemy?.toughness?.currentValue
  );
  const baseHp = firstRuntimeNumber(
    enemy.hpBars?.reduce((total, hp) => total + hp, 0),
    enemy.stats?.maxHp,
    enemy.maxHp,
    enemy.baseHp,
    enemy.source?.enemy?.stats?.maxHp,
    enemy.source?.enemy?.maxHp
  );
  const hpMultiplier = firstRuntimeNumber(enemy.hpMultiplier, 1) ?? 1;
  const defaultHpInitial = Number.isFinite(baseHp)
    ? roundRuntimeStateValue(baseHp * hpMultiplier)
    : null;
  const hpInitial = inheritedHp ?? defaultHpInitial;
  const defaultToughnessInitial = firstRuntimeNumber(
    enemy.stats?.initialToughness,
    enemy.toughness?.initialValue,
    enemy.initialToughness
  );
  const toughnessInitial = inheritedToughness ?? defaultToughnessInitial;
  const toughnessMax = firstRuntimeNumber(
    enemy.stats?.maxToughness,
    enemy.toughness?.maxValue,
    enemy.maxToughness
  );
  const toughnessBase = firstRuntimeNumber(
    enemy.toughness?.baseMax,
    enemy.baseAttributes?.find(item => item.key === 'WEAKNESS_POINT_MAX')?.value
  );
  const toughnessMultiplier = firstRuntimeNumber(
    enemy.toughness?.maxMultiplier,
    enemy.toughnessMultiplier,
    1
  );

  return {
    hp: {
      sourceKind:
        inheritedHp == null
          ? 'scenario-enemy-hp-baseline'
          : 'inherited-runtime-enemy-hp-baseline',
      sourceStatus:
        inheritedHp != null
          ? 'baseline-inherited-from-cycle-boundary'
          : hpInitial == null
            ? 'baseline-pending-missing-scenario-enemy-max-hp'
            : 'baseline-derived-from-scenario-enemy-max-hp',
      sourcePath:
        inheritedHp == null
          ? (enemy.hpBars ? 'scenario.enemy.hpBars' : 'scenario.enemy.stats.maxHp * scenario.enemy.hpMultiplier')
          : 'scenario.initialRuntimeState.enemy.hp.currentValue',
      initialValue: hpInitial,
      maxValue:
        inheritedHp == null
          ? null
          : (strictRuntimeNumberOrNull(inheritedEnemy?.hp?.maxValue) ??
            defaultHpInitial),
      baseValue: Number.isFinite(baseHp) ? baseHp : null,
      multiplier: Number.isFinite(hpMultiplier) ? hpMultiplier : null,
      valueUnit: 'hp',
      applied: hpInitial != null,
    },
    toughness: {
      sourceKind:
        inheritedToughness == null
          ? 'scenario-enemy-toughness-baseline'
          : 'inherited-runtime-enemy-toughness-baseline',
      sourceStatus:
        inheritedToughness != null
          ? 'baseline-inherited-from-cycle-boundary'
          : toughnessInitial == null
            ? 'baseline-pending-missing-WEAKNESS_POINT_MAX'
            : 'baseline-derived-from-scenario-enemy-WEAKNESS_POINT_MAX',
      sourcePath:
        inheritedToughness != null
          ? 'scenario.initialRuntimeState.enemy.toughness.currentValue'
          : toughnessInitial == null
            ? 'scenario.enemy.baseAttributes[WEAKNESS_POINT_MAX] missing'
            : 'scenario.enemy.stats.initialToughness',
      initialValue:
        toughnessInitial == null
          ? null
          : roundRuntimeStateValue(toughnessInitial),
      maxValue:
        strictRuntimeNumberOrNull(inheritedEnemy?.toughness?.maxValue) ??
        (toughnessMax == null ? null : roundRuntimeStateValue(toughnessMax)),
      baseValue:
        toughnessBase == null ? null : roundRuntimeStateValue(toughnessBase),
      multiplier:
        toughnessMultiplier == null
          ? null
          : roundRuntimeStateValue(toughnessMultiplier),
      initialRatio: enemy.toughness?.initialRatio ?? null,
      valueUnit: 'toughness',
      applied: toughnessInitial != null,
    },
  };
}

export function createThreeValueRuntimeSelfEnergyBaseline(actor, scenario, preservePrecision=false) {
  const inheritedEnergy = findInheritedSelfEnergyState(actor, scenario);
  const defaultInitialValue = firstRuntimeNumber(
    actor?.initialSp,
    actor?.initialEnergy,
    actor?.resourceState?.sp,
    actor?.resources?.sp,
    actor?.stats?.sp
  );
  const initialValue =
    strictRuntimeNumberOrNull(inheritedEnergy?.currentValue) ??
    defaultInitialValue;
  const defaultMaxValue = firstRuntimeNumber(
    actor?.stats?.maxSp,
    actor?.maxSp,
    actor?.baseAttributes?.find(item => item.key === 'MAXSP')?.value
  );
  const maxValue =
    strictRuntimeNumberOrNull(inheritedEnergy?.maxValue) ?? defaultMaxValue;

  return {
    sourceKind: inheritedEnergy
      ? 'inherited-runtime-actor-self-energy-baseline'
      : 'scenario-actor-self-energy-baseline',
    sourceStatus: inheritedEnergy
      ? 'baseline-inherited-from-cycle-boundary'
      : initialValue == null
        ? 'baseline-pending-azpr-initial-self-energy'
        : 'baseline-derived-from-scenario-actor-self-energy',
    sourcePath: inheritedEnergy
      ? 'scenario.initialRuntimeState.selfEnergyByActor.currentValue'
      : initialValue == null
        ? 'pending battle start/current SP evidence'
        : 'scenario.actor.initialSp|initialEnergy|resourceState.sp',
    initialValue:
      initialValue == null ? null : preservePrecision?initialValue:roundRuntimeStateValue(initialValue),
    maxValue: maxValue == null ? null : preservePrecision?maxValue:roundRuntimeStateValue(maxValue),
    maxValueSourceStatus:
      maxValue == null ? 'max-sp-missing' : 'max-sp-derived-from-actor-stats',
    valueUnit: 'sp',
    applied: initialValue != null,
  };
}

export function createThreeValueRuntimeStateMetric({
  key,
  label,
  valueUnit,
  baseline,
  delta,
  deltaDirection,
  stateLabel,
}) {
  const initialValue = strictRuntimeNumberOrNull(baseline?.initialValue);
  const normalizedDelta = normalizeRuntimeStateNumber(delta) ?? 0;
  const baselineConfirmed = Number.isFinite(initialValue);
  const rawCurrentValue = baselineConfirmed
    ? roundRuntimeStateValue(
        deltaDirection === 'decrease'
          ? initialValue - normalizedDelta
          : initialValue + normalizedDelta
      )
    : null;
  const maxValue = normalizeRuntimeStateNumber(baseline?.maxValue);
  const currentValue =
    rawCurrentValue != null && deltaDirection === 'decrease'
      ? Math.max(0, rawCurrentValue)
      : rawCurrentValue != null && maxValue != null
        ? Math.min(maxValue, rawCurrentValue)
        : rawCurrentValue;

  return {
    key,
    label,
    stateLabel,
    valueUnit: baseline?.valueUnit ?? valueUnit,
    initialValue: baselineConfirmed ? initialValue : null,
    maxValue: baseline?.maxValue ?? null,
    delta: normalizedDelta,
    rawCurrentValue,
    currentValue,
    overrunValue:
      rawCurrentValue != null && deltaDirection === 'decrease'
        ? Math.max(0, roundRuntimeStateValue(-rawCurrentValue))
        : 0,
    remainingValue: deltaDirection === 'decrease' ? currentValue : null,
    deltaDirection,
    baselineConfirmed,
    baselineStatus:
      baseline?.sourceStatus ??
      (baselineConfirmed ? 'baseline-confirmed' : 'baseline-pending'),
    stateStatus: baselineConfirmed
      ? 'state-derived-from-baseline-and-applied-delta'
      : 'state-baseline-pending',
    sourceKind: baseline?.sourceKind ?? null,
    sourcePath: baseline?.sourcePath ?? null,
    baseValue: baseline?.baseValue ?? null,
    multiplier: baseline?.multiplier ?? null,
    applied: baselineConfirmed,
  };
}

function createRuntimeSelfEnergyActorState({ actor, order, scenario,preservePrecision=false }) {
  const baseline = createThreeValueRuntimeSelfEnergyBaseline(actor, scenario,preservePrecision);
  return {
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? '未知角色',
    order,
    baseline,
    state: createRuntimeStateAccumulator({
      baseline,
      deltaDirection: 'increase',
      preservePrecision,
    }),
  };
}

function ensureRuntimeSelfEnergyActorState({
  delta,
  energyOwnerActorId,
  actorRecords,
  selfEnergyStateByActor,
  scenario,
  preservePrecision=false,
}) {
  if (!energyOwnerActorId) {
    return null;
  }
  if (selfEnergyStateByActor.has(energyOwnerActorId)) {
    return selfEnergyStateByActor.get(energyOwnerActorId);
  }

  const actor =
    actorRecords.get(energyOwnerActorId)?.actor ??
    createRuntimeActorFromMechanismContext(delta, energyOwnerActorId);
  const actorState = createRuntimeSelfEnergyActorState({
    actor,
    order: selfEnergyStateByActor.size,
    scenario,
    preservePrecision,
  });
  selfEnergyStateByActor.set(energyOwnerActorId, actorState);
  return actorState;
}

function findInheritedSelfEnergyState(actor, scenario) {
  const actorId = String(actor?.id ?? '').trim();
  const characterId = Number(actor?.characterId);
  return (
    scenario?.initialRuntimeState?.selfEnergyByActor?.find(state => {
      if (actorId && state.actorId === actorId) {
        return true;
      }
      return (
        Number.isFinite(characterId) &&
        Number(state.characterId) === characterId
      );
    }) ?? null
  );
}

function createRuntimeActorFromMechanismContext(delta, actorId) {
  const sourceActor = delta.mechanismContext?.sourceActor ?? {};
  return {
    id: actorId,
    name: delta.actorName ?? '未知角色',
    initialSp: sourceActor.energy?.initialValue,
    stats: {
      maxSp: sourceActor.energy?.maxValue ?? sourceActor.stats?.maxSp,
    },
  };
}

function resolveRuntimeEnergyOwnerActorId(delta) {
  return (
    delta.mechanismContext?.ownership?.energyOwnerActorId ??
    delta.actorId ??
    null
  );
}

function createRuntimeStateAccumulator({ baseline, deltaDirection,preservePrecision=false }) {
  const initialValue = strictRuntimeNumberOrNull(baseline?.initialValue);
  return {
    initialValue,
    maxValue: strictRuntimeNumberOrNull(baseline?.maxValue),
    rawCurrentValue: initialValue,
    preservePrecision,
    currentValue: initialValue,
    cumulativeDelta: 0,
    overrunValue: 0,
    deltaDirection,
    baselineConfirmed: Number.isFinite(initialValue),
    baselineStatus: baseline?.sourceStatus ?? 'baseline-pending',
  };
}

function createRuntimeStateSnapshotValues({
  enemyHpState,
  enemyToughnessState,
  energyActorState,
  actorHpState=null,hpTargetActorId=null,
}) {
  return {
    ...(actorHpState?{actorHp:createRuntimeStateSnapshotValue(actorHpState,{actorId:hpTargetActorId})}:{}),
    enemyHp: createRuntimeStateSnapshotValue(enemyHpState),
    enemyToughness: createRuntimeStateSnapshotValue(enemyToughnessState),
    selfEnergy: energyActorState
      ? createRuntimeStateSnapshotValue(energyActorState.state, {
          actorId: energyActorState.actorId,
        })
      : createMissingRuntimeSelfEnergySnapshotValue(),
  };
}

function createRuntimeStateSnapshotValue(state, { actorId = null } = {}) {
  return {
    actorId,
    initialValue: state.initialValue,
    maxValue: state.maxValue,
    currentValue: state.currentValue,
    rawCurrentValue: state.rawCurrentValue,
    cumulativeDelta: state.cumulativeDelta,
    overrunValue: state.overrunValue,
    baselineConfirmed: state.baselineConfirmed,
    baselineStatus: state.baselineStatus,
  };
}

function createMissingRuntimeSelfEnergySnapshotValue() {
  return {
    actorId: null,
    initialValue: null,
    maxValue: null,
    currentValue: null,
    rawCurrentValue: null,
    cumulativeDelta: 0,
    overrunValue: 0,
    baselineConfirmed: false,
    baselineStatus: 'baseline-pending-missing-energy-owner',
  };
}

function createRuntimeStateSnapshotDeltaValues(proposal) {
  const values = { enemyHp: 0, enemyToughness: 0, selfEnergy: 0 };
  if(proposal?.writeMetric==='actorHp') values.actorHp=0;
  if (proposal?.ready && proposal.writeMetric in values) {
    values[proposal.writeMetric] =
      (proposal.numericPrecision==='exact'?strictRuntimeNumberOrNull(proposal.delta):normalizeRuntimeStateNumber(proposal.delta)) ?? 0;
  }
  return values;
}

function applyRuntimeStateDelta(state, delta) {
  const normalize=state.preservePrecision?strictRuntimeNumberOrNull:normalizeRuntimeStateNumber;
  const round=state.preservePrecision?Number:roundRuntimeStateValue;
  const normalizedDelta = normalize(delta) ?? 0;
  state.cumulativeDelta = round(
    state.cumulativeDelta + normalizedDelta
  );
  if (!state.baselineConfirmed) {
    return;
  }
  const rawCurrentValue = round(
    state.deltaDirection === 'decrease'
      ? state.currentValue - normalizedDelta
      : state.currentValue + normalizedDelta
  );
  state.rawCurrentValue = rawCurrentValue;
  const maxValue = normalize(state.maxValue);
  state.currentValue =
    state.deltaDirection === 'decrease'
      ? Math.max(0, rawCurrentValue)
      : maxValue != null
        ? Math.min(maxValue, rawCurrentValue)
        : rawCurrentValue;
  state.overrunValue =
    state.deltaDirection === 'decrease'
      ? Math.max(0, roundRuntimeStateValue(-rawCurrentValue))
      : 0;
}

function firstRuntimeNumber(...values) {
  for (const value of values) {
    const number = strictRuntimeNumberOrNull(value);
    if (Number.isFinite(number)) {
      return number;
    }
  }
  return null;
}

function strictRuntimeNumberOrNull(value) {
  if (value == null || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeRuntimeStateNumber(value) {
  const number = strictRuntimeNumberOrNull(value);
  return Number.isFinite(number) ? roundRuntimeStateValue(number) : null;
}

function roundRuntimeStateValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Number(number.toFixed(6)) : 0;
}
