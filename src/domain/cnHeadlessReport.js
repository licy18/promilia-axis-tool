import {isCnRuntimeIdentity} from '../simulation/compiler/cnSourceSnapshot';

export function parseCnHeadlessReport(raw) {
  try {
    const r=typeof raw==='string'?JSON.parse(raw.replace(/^\uFEFF/,'')):raw;
    if(r?.kind!=='cn-headless-result-report'||r.schemaVersion!==1||
        !isCnRuntimeIdentity({...r.identity,build:r.identity?.build??'2160028'})||
        !Array.isArray(r.actions)||!Array.isArray(r.snapshots)||!Array.isArray(r.deltas)||!r.unhandled||typeof r.unhandled!=='object') return null;
    const passiveItem=item=>item?.actionId===null&&item.nativeAgent==='ElfItem'&&
      r.passiveStartup?.some(startup=>startup.actorId===item.actorId&&startup.skillId===item.sourceSkillId&&startup.timeMs<=item.timeMs);
    const sourceOutput=entry=>r.actions.some(action=>action.id===entry.actionId&&
      (entry.actorId==null||action.actorId===entry.actorId))||entry.actionId===null&&r.summonedItems?.some(item=>passiveItem(item)&&
        entry.actorId===item.actorId&&[entry.hitKey,entry.bulletInstanceId,entry.id].some(id=>
          typeof id==='string'&&id.startsWith(`${item.instanceId}:`)));
    if(r.worldTimeScale!=null){const clock=r.worldTimeScale;
      if(clock.policy!=='source-cull-manager-before-entities-reference'||typeof clock.sourceSnapshotId!=='string'||
        clock.hostOrderObserved!==false||clock.cooldownPolicy!=='source-raw-global-delta'||!Array.isArray(clock.connectedTimeDomains)||
        !Array.isArray(clock.sources)||clock.sources.some(row=>!sourceOutput(row)||typeof row.sourceKey!=='string'||
          !/^\d+$/.test(row.campMask)||!/^\d+$/.test(row.entityMask)||!Number.isInteger(row.priority)||row.priority<0||row.priority>7||typeof row.ignoreSelf!=='boolean'||
          !Number.isSafeInteger(row.startMs)||row.startMs<0||row.startMs>r.observationEndMs||
          row.endMs!=null&&(!Number.isSafeInteger(row.endMs)||row.endMs<row.startMs||row.endMs>r.observationEndMs))||
        !Array.isArray(clock.localScaleChanges)||!clock.localScaleChanges.length||clock.localScaleChanges.some((row,index,rows)=>
          !Number.isSafeInteger(row.timeMs)||row.timeMs<0||row.timeMs>r.observationEndMs||index>0&&row.timeMs<rows[index-1].timeMs||
          !Number.isFinite(row.localScale)||row.localScale<0))return null;
    }
    if(new Set(r.actions.map(a=>a.actorId)).size>1&&!r.teamSwitches) return null;
    if(r.targetWeakBreak!=null&&(!['none','breaking','ending','little-breaking','little-ending'].includes(r.targetWeakBreak.state)||
      !Number.isFinite(r.targetWeakBreak.maximumPoint)||r.targetWeakBreak.maximumPoint<1||
      !Number.isFinite(r.targetWeakBreak.currentPoint)||r.targetWeakBreak.currentPoint<0||
      r.targetWeakBreak.currentPoint>r.targetWeakBreak.maximumPoint||
      !['breakSeconds','endSeconds'].every(key=>Number.isFinite(r.targetWeakBreak.parameters?.[key])&&r.targetWeakBreak.parameters[key]>=0)||
      !Array.isArray(r.targetWeakBreak.transitions)||!Array.isArray(r.targetWeakBreak.gaugeUpdates)||
      r.targetWeakBreak.transitions.some(row=>!Number.isFinite(row.timeMs))||
      r.targetWeakBreak.gaugeUpdates.some(row=>!Number.isFinite(row.timeMs)||!Number.isFinite(row.value))))return null;
    if(r.teamSwitches){
      const team=r.teamSwitches;
      if(team.policy!=='source-team-switch-actions-reference'||!Array.isArray(team.foregroundWindows)||!Array.isArray(team.releases)||
          !Array.isArray(r.playerSwitchState?.roster)||r.playerSwitchState.roster.length<2||r.playerSwitchState.roster.length>3)return null;
      const actors=new Set(r.playerSwitchState.roster.map(member=>member.actorId));
      if(r.actions.some(action=>!actors.has(action.actorId))||team.foregroundWindows.some(window=>!actors.has(window.actorId)||
          !Number.isFinite(window.startMs)||window.startMs<0||!Number.isFinite(window.endMs)||window.endMs<window.startMs))return null;
      if(team.releases.some(release=>!release||!actors.has(release.actorId)||typeof release.triggered!=='boolean'||
          !['on-enter','on-exit'].includes(release.triggerPhase)||!Number.isFinite(release.timeMs)||release.timeMs<0||
          release.triggered&&!r.actions.some(action=>action.id===release.actionId&&action.actorId===release.actorId&&
            action.skillId===release.skillId&&action.startMs===release.actualStartMs)))return null;
    }
    if(r.triggeredSkillFragments!=null&&(!Array.isArray(r.triggeredSkillFragments)||r.triggeredSkillFragments.some(fragment=>!fragment||
      !r.actions.some(action=>action.id===fragment.actionId&&action.skillId===fragment.skillId)||
      !r.actions.some(action=>action.id===fragment.sourceInputActionId)||!r.actions.some(action=>action.id===fragment.interruptedActionId)||
      !Number.isFinite(fragment.startMs)||fragment.stoppedAtMs!=null&&!Number.isFinite(fragment.stoppedAtMs))))return null;
    if(r.triggeredSkillCasts!=null&&(!Array.isArray(r.triggeredSkillCasts)||r.triggeredSkillCasts.some(event=>!event||
      typeof event.id!=='string'||(['zero','time','event'].includes(event.triggerPhase)?
        event.policy!==({zero:'source-zero-execute-main-skill-cast-reference',time:'source-time-once-main-skill-cast-reference',event:'source-owner-element-event-main-skill-cast-reference'})[event.triggerPhase]||typeof event.causedByOwnEventId!=='string':
        typeof event.causedByHitKey!=='string')||!Number.isSafeInteger(event.timeMs)||event.timeMs<0||
      event.triggerPhase==='event'&&(typeof event.sourceEventId!=='string'||!Number.isSafeInteger(event.triggeringElementId)||event.triggeringElementId<=0)||
      !['expanded-action','pending-main-skill-cast','rejected-current-slot','rejected-background-owner'].includes(event.executionStatus)||
      !r.actions.some(action=>action.id===event.listenerActionId&&action.actorId===event.actorId)||
      event.executionStatus==='expanded-action'&&!r.actions.some(action=>action.id===event.actionId&&action.skillId===event.skillId))))return null;
    if(r.triggeredSkillGroups!=null&&(!Array.isArray(r.triggeredSkillGroups)||r.triggeredSkillGroups.some(group=>!group||
      !r.actions.some(action=>action.id===group.actionId)||!Array.isArray(group.sourceActionIds)||
      group.sourceActionIds.some(id=>!r.actions.some(action=>action.id===id))||
      !group.sourceActionIds.includes(group.finalActionId)||group.stoppedAtMs!=null&&!Number.isFinite(group.stoppedAtMs))))return null;
    if(r.normalInputGestures!=null&&(!Array.isArray(r.normalInputGestures)||r.normalInputGestures.some(input=>!input||
      input.policy!=='source-control-normal-short-release-reference'||!Number.isSafeInteger(input.stepMs)||input.stepMs<=0||
      !Number.isSafeInteger(input.timeMs)||input.timeMs<input.stepMs||!Number.isSafeInteger(input.formIndex)||input.formIndex<0||
      !r.actions.some(action=>action.id===input.actionId&&action.actorId===input.actorId)||
      !r.actions.some(action=>action.id===input.pressActionId&&action.actorId===input.actorId&&action.skillId===input.skillId)||
      !Array.isArray(input.events)||input.events.length!==3||input.events.some((event,index)=>!event||
        event.callback!==['key-down','key-press','trigger-charge'][index]||event.timeMs!==(index===0?input.timeMs-input.stepMs:input.timeMs))||
      input.events[1].pressedTimeSeconds!==Math.fround(input.stepMs/1000))))return null;
    if(r.gradeSkillReplacements!=null&&(!Array.isArray(r.gradeSkillReplacements)||r.gradeSkillReplacements.some(event=>!event||
      !r.actions.some(action=>action.id===event.actionId&&action.actorId===event.actorId&&action.skillId===event.targetSkillId)||
      !Number.isFinite(event.timeMs)||event.timeMs<0||![event.sourceSkillId,event.targetSkillId,event.configurationLevel,event.effectiveLevel,event.maximum].every(value=>Number.isSafeInteger(value)&&value>0)||
      ![event.chargeBefore,event.chargeAfter].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=event.maximum))))return null;
    if(r.controlBindings!=null&&(!Array.isArray(r.controlBindings)||r.controlBindings.some(binding=>!binding||
      !r.actions.some(action=>action.id===binding.actionId&&action.actorId===binding.actorId&&action.skillId===binding.skillId)||
      !Number.isSafeInteger(binding.controlId)||binding.controlId<=0||typeof binding.policy!=='string'||
      binding.legacySubSkillId!=null&&!Number.isSafeInteger(binding.legacySubSkillId))))return null;
    if(r.actions.some(a=>typeof a.id!=='string'||!a.id||typeof a.actorId!=='string'||!a.actorId||
        !Number.isFinite(a.startMs)||a.startMs<0||!Number.isFinite(a.endMs)||a.endMs<a.startMs)) return null;
    let previous=-1;
    for(const s of r.snapshots) {
      if(!Number.isFinite(s.timeMs)||s.timeMs<0||s.timeMs<previous||!s.before||!s.after) return null;
      previous=s.timeMs;
      for(const values of [s.before,s.after]) for(const key of ['enemyHp','enemyToughness','selfEnergy'])
        if(values[key]?.currentValue!=null&&!Number.isFinite(values[key].currentValue)) return null;
    }
    if(Object.values(r.unhandled).some(v=>!Array.isArray(v))) return null;
    if(r.passiveStartup!=null&&(!Array.isArray(r.passiveStartup)||r.passiveStartup.some(entry=>!entry||
        typeof entry.actorId!=='string'||!Number.isSafeInteger(entry.skillId)||
        entry.timeMs!==0&&(entry.controlPolicy!=='source-team-first-passive-foreground-reference'||!Number.isFinite(entry.timeMs)||entry.timeMs<0)||
        !Array.isArray(entry.validityConditions))))return null;
    if(r.spatialProjections!=null&&(!Array.isArray(r.spatialProjections)||r.spatialProjections.some(entry=>!entry||
      typeof entry.id!=='string'||!sourceOutput(entry)||!Number.isFinite(entry.timeMs)||entry.timeMs<0||
      !Number.isSafeInteger(entry.branchIndex)||entry.branchIndex<0||entry.passed!==null||!entry.proof||
      entry.proof.spatialOutcomeResolved!==false||entry.proof.trajectoryAccepted!==false||
      !Number.isSafeInteger(entry.proof.targetEventCount)||entry.proof.targetEventCount<0)))return null;
    if(r.pendingDamageActions!=null&&(!Array.isArray(r.pendingDamageActions)||r.pendingDamageActions.some(entry=>!entry||
      !r.actions.some(action=>action.id===entry.actionId)||!['summoned-combat-unimplemented','summoned-behavior-combat-unimplemented','bullet-emission-unimplemented','bullet-firing-observation-incomplete','summoned-item-observation-incomplete','native-passive-program-observation-incomplete','charging-source-release-unresolved'].includes(entry.reason))))return null;
    if(r.chargingInputs!=null&&(!Array.isArray(r.chargingInputs)||r.chargingInputs.some(input=>
      !r.actions.some(action=>action.id===input.actionId&&action.actorId===input.actorId)||
      input.semanticActionId!=null&&(!r.actions.some(action=>action.id===input.semanticActionId&&action.actorId===input.actorId&&
        action.startMs===input.semanticInputStartMs)||!Number.isSafeInteger(input.semanticInputStartMs)||input.semanticInputStartMs<0)||
      !['automatic-source-final-stage','automatic-source-hold','explicit-duration'].includes(input.mode)||
      !['source-release-resolved','source-release-unresolved','source-release-ignored','cancelled-before-release','source-hold-body'].includes(input.status)||
      input.durationMs!=null&&(!Number.isSafeInteger(input.durationMs)||input.durationMs<0||input.durationMs%20)||
      input.status==='source-hold-body'&&(input.mode!=='automatic-source-hold'||input.durationMs!=null||
        input.stoppedAtMs!=null&&(!Number.isSafeInteger(input.stoppedAtMs)||input.stoppedAtMs<0))||
      input.status==='source-release-ignored'&&(input.mode!=='explicit-duration'||input.durationMs==null||
        !['no-active-source-window','source-followup-started-before-release'].includes(input.reason)||!Number.isSafeInteger(input.requestedReleaseMs)||input.requestedReleaseMs<0||
        !Number.isSafeInteger(input.inputTimeMs)||input.inputTimeMs<0||
        !Number.isSafeInteger(input.stoppedAtMs)||input.stoppedAtMs<0||
        input.reason==='source-followup-started-before-release'&&(
          input.sourceFollowupStartedAtMs!==input.stoppedAtMs||input.sourceFollowupStartedAtMs>=input.requestedReleaseMs||
          !r.actions.some(action=>action.id===input.sourceFollowupActionId&&action.actorId===input.actorId&&action.startMs===input.sourceFollowupStartedAtMs)||
          !r.triggeredSkillGroups?.some(group=>group.actionId===(input.semanticActionId??input.actionId)&&group.sourceActionIds.includes(input.sourceFollowupActionId))))||
      input.status==='source-release-resolved'&&(!Number.isSafeInteger(input.timeMs)||input.timeMs<0||!Number.isSafeInteger(input.inputTimeMs)||input.inputTimeMs<0||
        !Number.isSafeInteger(input.targetSkillId)||input.targetSkillId<=0||!Number.isSafeInteger(input.targetSkillIndex)||input.targetSkillIndex<0))))return null;
    if(r.rejectedDamageHits!=null&&(!Array.isArray(r.rejectedDamageHits)||r.rejectedDamageHits.some(hit=>!hit||
      !sourceOutput(hit)||typeof hit.hitKey!=='string'||!hit.hitKey||
      !Number.isSafeInteger(hit.timeMs)||hit.timeMs<0||hit.reason!=='source-element-admission-rejected')))return null;
    if(r.supersededDamageHits!=null&&(!Array.isArray(r.supersededDamageHits)||r.supersededDamageHits.some(hit=>!hit||
      !sourceOutput(hit)||typeof hit.hitKey!=='string'||!hit.hitKey||!Number.isSafeInteger(hit.timeMs)||hit.timeMs<0||
      hit.reason!=='source-fire-timer-replaced'||!hit.replacement||!sourceOutput(hit.replacement)||
      !Number.isSafeInteger(hit.replacement.timeMs)||hit.replacement.timeMs<0||hit.replacement.timeMs>hit.timeMs)))return null;
    if(r.summonedItems!=null&&(!Array.isArray(r.summonedItems)||r.summonedItems.some(item=>!item||
      !r.actions.some(action=>action.id===item.actionId&&action.actorId===item.actorId)&&!passiveItem(item)||
      typeof item.instanceId!=='string'||!Number.isSafeInteger(item.timeMs)||item.timeMs<0||
      !Number.isSafeInteger(item.destroyedAtMs)||item.destroyedAtMs<item.timeMs||
      !Number.isSafeInteger(item.skillLevel)||item.skillLevel<1||item.hostPhaseObserved!==false||
      item.policy!=='preloaded-common-item-cast-reference'||typeof item.observationIncomplete!=='boolean')))return null;
    if(r.summonedItems?.some(item=>item.motionReference&&(
      !['source-follow-target-flat-ground-reference','source-elf-fixed-distance-standing-reference'].includes(item.motionReference.policy)||
      item.motionReference.policy==='source-elf-fixed-distance-standing-reference'&&
        (item.nativeAgent!=='ElfItem'||item.motionReference.cameraRotationReference!=='identity-unobserved-reference')||
      item.motionReference.geometryObserved!==false||
      ![item.motionReference.position,item.motionReference.targetPosition,item.finalPose?.position].every(position=>
        position&&['x','y','z'].every(axis=>Number.isFinite(position[axis])))||
      item.finalPose?.geometryObserved!==false||!Array.isArray(item.motionJournal)||item.motionJournal.some(row=>
        !row||row.instanceId!==item.instanceId||row.actionId!==item.actionId||!Number.isSafeInteger(row.timeMs)||
        row.timeMs<item.timeMs||row.timeMs>item.destroyedAtMs||
        (!['summoned-motion-teleport','summoned-rotation-follow'].includes(row.kind)&&(!Number.isSafeInteger(row.frameIndex)||row.frameIndex<0))||
        !(item.nativeAgent==='ElfItem'?['summoned-motion-start','summoned-motion-pre-frame','summoned-motion-end',
          'summoned-motion-teleport','summoned-rotation-start','summoned-rotation-update','summoned-rotation-follow']:
          ['summoned-motion-start','summoned-motion-pre-frame','summoned-motion-end']).includes(row.kind)))))return null;
    if(r.summonedItemSettlements!=null&&(!Array.isArray(r.summonedItemSettlements)||r.summonedItemSettlements.some(row=>!row||
      !r.summonedItems?.some(item=>item.instanceId===row.instanceId&&item.actorId===row.actorId&&item.actionId===null)||
      !Number.isSafeInteger(row.hitCount)||row.hitCount<1||!Number.isFinite(row.firstTimeMs)||row.firstTimeMs<0||
      !Number.isFinite(row.lastTimeMs)||row.lastTimeMs<row.firstTimeMs||
      !['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'].every(track=>Number.isFinite(row.totals?.[track])))))return null;
    if(r.summonedEnemies!=null&&(!Array.isArray(r.summonedEnemies)||r.summonedEnemies.some(entity=>!entity||
      entity.nativeEntityKind!=='enemy'||!r.actions.some(action=>action.id===entity.actionId&&action.actorId===entity.actorId)||
      !Number.isSafeInteger(entity.unitId)||!Number.isSafeInteger(entity.timeMs)||!Number.isSafeInteger(entity.destroyedAtMs)||
      entity.destroyedAtMs<entity.timeMs||typeof entity.mechanicsComplete!=='boolean'||typeof entity.combatWorldIntegrated!=='boolean'||
      typeof entity.observationIncomplete!=='boolean'||entity.referenceDamageIntegrated!=null&&typeof entity.referenceDamageIntegrated!=='boolean'||
      entity.damageReadiness!=null&&(!entity.damageReadiness||typeof entity.damageReadiness.complete!=='boolean'||
        entity.damageReadiness.complete!==entity.referenceDamageIntegrated||!Number.isSafeInteger(entity.damageReadiness.settledHitCount)||
        entity.damageReadiness.settledHitCount<0||!Array.isArray(entity.damageReadiness.unresolved))||
      !entity.state||!Array.isArray(entity.state.unresolved))))return null;
    if(['recoveryItems','recoveryPickups'].some(key=>r[key]!=null&&(!Array.isArray(r[key])||r[key].some(item=>!item||
      !r.actions.some(action=>action.id===item.actionId&&action.actorId===item.actorId)||
      !Number.isFinite(item.timeMs)||item.timeMs<0||typeof item.instanceId!=='string'||!item.instanceId))))return null;
    if(r.bulletShooters!=null&&(!Array.isArray(r.bulletShooters)||r.bulletShooters.some(shooter=>!shooter||
      !sourceOutput(shooter)||shooter.policy!=='native-shooter-global-grid-reference'||
      shooter.hostPhaseObserved!==false||shooter.ownerPolicy!=='valid-alive-reference'||typeof shooter.complete!=='boolean'||
      !Number.isSafeInteger(shooter.bornCount)||shooter.bornCount<1||!Number.isSafeInteger(shooter.delayedBornCount)||
      shooter.delayedBornCount<0||shooter.delayedBornCount>shooter.bornCount)))return null;
    if(r.effects!=null&&(typeof r.effects!=='object'||Array.isArray(r.effects)||Object.values(r.effects).some(items=>!Array.isArray(items)||
      items.some(e=>!e||typeof e!=='object'||e.timeMs!=null&&(!Number.isFinite(e.timeMs)||e.timeMs<0))))) return null;
    if(r.independentSkillRequests!=null&&(!Array.isArray(r.independentSkillRequests)||r.independentSkillRequests.some(request=>
      !request||typeof request!=='object'||typeof request.id!=='string'||!request.id||
      !Number.isFinite(request.timeMs)||request.timeMs<0||
      request.lifecycle!=null&&(typeof request.lifecycle!=='object'||Array.isArray(request.lifecycle)||
        ['selectedProgramCompletedAtMs','playerStoppedAtMs','skillStopThresholdAtMs'].some(key=>request.lifecycle[key]!=null&&
          (!Number.isFinite(request.lifecycle[key])||request.lifecycle[key]<request.timeMs)))))) return null;
    if(r.inputControls!=null) {
      const controls=r.inputControls;
      if(typeof controls!=='object'||Array.isArray(controls)||controls.policy!=='source-skill-timeline-input-reference'||
          !['source-timeline-immediate-reference','disabled-skill-timeline-reference'].includes(controls.cameraPolicy)||
          !Array.isArray(controls.cameraWindows)||!Array.isArray(controls.ignoreWindows))return null;
      for(const window of [...controls.cameraWindows,...controls.ignoreWindows])
        if(!window||typeof window!=='object'||typeof window.id!=='string'||!window.id||
            !Number.isFinite(window.startMs)||window.startMs<0||!Number.isFinite(window.endMs)||window.endMs<window.startMs)return null;
      for(const window of controls.ignoreWindows)
        if(!Array.isArray(window.blockedInputNames)||window.blockedInputNames.some(name=>typeof name!=='string')||
            !Array.isArray(window.blockedUpdateTimes)||window.blockedUpdateTimes.some(time=>!Number.isFinite(time)||time<window.startMs||time>=window.endMs)||
            ['firstBlockedAtMs','lastBlockedAtMs'].some(key=>window[key]!=null&&(!Number.isFinite(window[key])||window[key]<window.startMs||window[key]>=window.endMs)))return null;
    }
    if(r.playerSwitchState!=null) {
      const state=r.playerSwitchState;
      const validSnapshot=s=>s&&Number.isSafeInteger(s.controlledSlot)&&s.controlledSlot>=0&&typeof s.controlledEntityId==='string'&&
        Number.isSafeInteger(s.energy)&&s.energy>=0&&Number.isFinite(s.recoverTimerSeconds)&&s.recoverTimerSeconds>=0&&
        Number.isFinite(s.formationDeadlineSeconds)&&typeof s.stateCooldownActive==='boolean'&&Number.isFinite(s.stateCooldownSeconds);
      if(state.policy!=='source-declared-player-switch-state-reference'||!Array.isArray(state.requests)||
          !Array.isArray(state.releases)||!Array.isArray(state.journal)||!validSnapshot(state.final))return null;
      for(const request of state.requests)if(!request||typeof request.id!=='string'||!request.id||
          !Number.isFinite(request.timeMs)||request.timeMs<0||typeof request.accepted!=='boolean'||
          !validSnapshot(request.before)||!validSnapshot(request.after))return null;
    }
    if(r.playerSwitchExits!=null) {
      const exits=r.playerSwitchExits;
      if(!['source-hero-main-no-leave-skill-reference','source-hero-main-owned-leave-skill-reference'].includes(exits.policy)||exits.worldUpdatePhase!=='after-main-before-independent-reference'||
          !Array.isArray(exits.exits)||!Array.isArray(exits.journal))return null;
      for(const exit of exits.exits)if(!exit||typeof exit.requestId!=='string'||!exit.requestId||typeof exit.actorId!=='string'||!exit.actorId||
          !Number.isFinite(exit.timeMs)||exit.timeMs<0||typeof exit.canSwapAtSwitch!=='boolean'||typeof exit.entityLeft!=='boolean'||
          !['waiting-active-skill','graph-delay','left','leave-skill-ready','leave-skill-active'].includes(exit.stage)||
          ['waitEndedAtMs','leftAtMs'].some(key=>exit[key]!=null&&(!Number.isFinite(exit[key])||exit[key]<exit.timeMs))||
          exit.entityLeft&&(exit.stage!=='left'||!Number.isFinite(exit.leftAtMs)))return null;
      if(exits.journal.some(e=>!e||!Number.isFinite(e.timeMs)||e.timeMs<0||typeof e.operation!=='string'))return null;
    }
    if(r.groundDodge!=null) {
      const dodge=r.groundDodge;
      if(dodge.policy!=='source-ground-tap-dodge-reference'||dodge.sourceCooldownType!=='Hint'||
          dodge.bothSlotsChargedOnCast!==true||!Array.isArray(dodge.pools)||dodge.pools.length!==2||
          !Array.isArray(dodge.casts)||!Array.isArray(dodge.journal)||!Array.isArray(dodge.finalPools))return null;
      const pools=new Map();
      for(const pool of dodge.pools) {
        if(!pool||![101,102].includes(pool.sourceSlot)||pools.has(pool.sourceSlot)||!Number.isSafeInteger(pool.skillId)||pool.skillId<=0||
            !Number.isSafeInteger(pool.maxCount)||pool.maxCount<1||!Number.isFinite(pool.hintMs)||pool.hintMs<=0||
            !Number.isFinite(pool.cooldownMs)||pool.cooldownMs<0)return null;
        pools.set(pool.sourceSlot,pool);
      }
      const validState=state=>state&&pools.has(state.sourceSlot)&&state.skillId===pools.get(state.sourceSlot).skillId&&
        Number.isSafeInteger(state.count)&&state.count>=0&&state.count<=pools.get(state.sourceSlot).maxCount&&
        Number.isFinite(state.remainingMs)&&typeof state.ready==='boolean';
      const validStates=states=>states.length===2&&new Set(states.map(state=>state?.sourceSlot)).size===2&&states.every(validState);
      if(!validStates(dodge.finalPools))return null;
      for(const cast of dodge.casts)if(!cast||typeof cast.actionId!=='string'||!cast.actionId||
          !Number.isFinite(cast.timeMs)||cast.timeMs<0||![101,102].includes(cast.sourceSlot)||
          !Array.isArray(cast.poolsAfter)||!validStates(cast.poolsAfter))return null;
      for(const event of dodge.journal)if(!event||!Number.isFinite(event.timeMs)||event.timeMs<0||
          !Number.isSafeInteger(event.count)||event.count<0||!Number.isFinite(event.remainingMs)||
          !['cast','cooldown-recovered'].includes(event.operation))return null;
    }
    if(r.sourceContentReuse!=null&&(r.sourceContentReuse.policy!=='decoded-containers-byte-identical'||
        typeof r.sourceContentReuse.baselineSnapshotId!=='string'||typeof r.sourceContentReuse.baselineDataBuild!=='string'||
        !Array.isArray(r.sourceContentReuse.containers)||r.sourceContentReuse.containers.length!==4||
        r.sourceContentReuse.containers.some(c=>typeof c.logicalName!=='string'||!Number.isSafeInteger(c.decodedBytes)||c.decodedBytes<=0)))return null;
    return r;
  } catch {return null;}
}

export function parseCnHeadlessInput(raw) {
  try {
    const value=typeof raw==='string'?JSON.parse(raw.replace(/^\uFEFF/,'')):raw;
    if(value?.gameData?.kind!=='cn-headless-source'||!isCnRuntimeIdentity(value.gameData)||
        value.cnCombatContract?.rulesetId!==value.gameData.rulesetId||!Array.isArray(value.project?.actors)||value.project.actors.length!==1||
        !Array.isArray(value.project.actions)) return null;
    return value;
  } catch {return null;}
}
