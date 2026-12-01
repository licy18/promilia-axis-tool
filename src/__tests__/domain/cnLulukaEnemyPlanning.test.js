import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const sources=[luluka,xiaoyu].map(raw=>createImmutableRuntimeSource(raw,data=>[
  data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
function run(skillLevel=1,firstPassiveStartup=1,nativePanel=0,switchMs=8000,grade=0,targetDefense=0,xiaoyuStartMs=14000,contactPolicy=null,combatFrame=false,missingOwnerPanel=false){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel,grade:0,firstPassiveStartup,initialEnergy:100,skillLevel,targetDefense,npcCombatFrame:combatFrame?1:0};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:108002},{characterId:101010}],
    baseline,baselinesByCharacter:{108002:{...baseline,grade},101010:baseline},actions:[
      createCnPlanningActionDraft({catalog,id:'luluka-Q',characterId:108002,skillId:10800213,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:108002,targetCharacterId:101010,startMs:switchMs}),
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:xiaoyuStartMs}),
    ]},sources));
  if(contactPolicy)input.cnCombatContract.automaticSummonedItems.reference.npcTargetContactPolicy=contactPolicy;
  if(combatFrame)input.cnCombatContract.automaticSummonedItems.reference.npcCombatFrame={
    policy:'stationary-assumed-arrival-facing-target-reference',initialDistanceMeters:2,geometryObserved:false};
  if(missingOwnerPanel)for(const actor of input.project.actors)delete actor.cnReferenceAttributes;
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
function weakPointInput(grade,ownSource=sources[0],loadoutCatalog){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
      grade:0,targetToughness:1,maxHp:1000000,
      ...(loadoutCatalog?{nativeLoadout:1,soulessenceId:10132,soulessenceLevel:50,soulessenceRank:2}:{} )};
  return applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,
    teamSlots:[{characterId:108002},{characterId:101010}],baseline,
    baselinesByCharacter:{108002:{...baseline,grade},101010:{...baseline,nativeLoadout:0}},
    ...(loadoutCatalog?{loadoutCatalog}:{}),
    actions:[createCnPlanningActionDraft({catalog,id:'weak-point-Q',characterId:108002,skillId:10800213,startMs:0})]},
    [ownSource,sources[1]]));
}
it.each([0,6])('uses actual Enemy SkillInfo after exposing weak points at grade %i',grade=>{
  const input=weakPointInput(grade),report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)),
    entity=report.summonedEnemies[0],nativeSkills=luluka.summonSource.enemySources['310283'].skills.map(row=>row.skillId),
    hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.hitKey.startsWith(entity.instanceId+':'));
  expect(luluka.summonSource.enemySources['310283'].sourceTables.skillsub_logic.find(row=>row.skillId===31028304).skillTag).toBe('0');
  expect(report.targetWeakBreak.transitions.some(row=>row.to==='breaking')).toBe(true);
  expect(report.targetWeakBreak.elementTransitions.some(row=>row.operation==='apply'&&row.elementId===40)).toBe(true);
  expect(report.targetWeakBreak.elementTransitions.some(row=>row.operation==='consume'&&nativeSkills.includes(row.skillId))).toBe(false);
  expect(hits.length).toBeGreaterThan(1);expect(hits.reduce((n,row)=>n+row.delta,0)).toBeGreaterThan(0);
  expect(entity.casts.find(row=>row.skillId===31028304).directDamage.settledHits).toHaveLength(1);
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);
  expect(report.unhandled.targetEffects).toEqual([]);expect(report.unhandled.gradeElements).toEqual([]);
  expect(report.passiveStartup.every(row=>row.secondPassive==='uniformly-unwired')).toBe(true);
  writeFileSync(`work/cn-team-switch/luluka-weak-point-skill-info-${grade}.json`,JSON.stringify({grade,totals:report.totals,
    transitions:report.targetWeakBreak.transitions,pointElements:report.targetWeakBreak.elementTransitions,hits,
    wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('keeps Enemy SkillInfo local when the real loadout catalog supplies a Hero tag dictionary',()=>{
  const loadoutCatalog=JSON.parse(readFileSync('src/data/cnPlanningLoadoutCatalog.json','utf8'));
  loadoutCatalog.effects=JSON.parse(readFileSync('src/data/cnPlanningLoadoutEffects.json','utf8'));
  const input=weakPointInput(0,sources[0],loadoutCatalog),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),
    report=createCnResultReport(result),entity=report.summonedEnemies[0],
    traces=result.trace.cnCombat.threeValue.runtimeDeltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.hitKey.startsWith(entity.instanceId+':'))
      .flatMap(row=>row.runtimeCalculatorInvocation.output.calculationTrace??[]).filter(row=>row.name==='source-weakness-skill-info');
  expect(traces.length).toBeGreaterThan(0);
  expect(traces.find(row=>row.skillId===31028304)).toMatchObject({hasSkillInfo:true,skillTags:[0]});
  expect(report.pendingDamageActions).toEqual([]);
},60000);
it('rejects incomplete Enemy SkillInfo even if a conflicting Hero row is present',()=>{
  const changed=structuredClone(luluka),enemy=changed.summonSource.enemySources['310283'],
    actual=enemy.sourceTables.skillsub_logic.find(row=>row.skillId===31028304);
  changed.sourceTables.skillsub_logic.push({...actual,skillTag:'1'});
  delete actual.skillTag;
  const input=weakPointInput(0,changed);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('实际SkillInfo来源未闭合：31028304');
},60000);
it('previews a lone Q in the real two-member Workbench input and keeps its independent birth damage',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:108002},{characterId:101010}],baseline,
    baselinesByCharacter:{108002:baseline,101010:{...baseline,firstPassiveStartup:0}},actions:[
      createCnPlanningActionDraft({catalog,id:'lone-Q',characterId:108002,skillId:10800213,startMs:0})]},sources));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),preview=core.previewTimeline(input);
  expect(preview.report.kind).toBe('cn-headless-timeline-preview');
  expect(preview.report.mainSkillLifecycles.some(row=>row.actionId==='lone-Q')).toBe(true);
  const report=createCnResultReport(core.simulate(input)),entity=report.summonedEnemies[0];
  expect(entity.state.behavior.blackboard.Master).toMatchObject({entityId:'actor-108002'});
  expect(entity.state.instance.ownerActorId).toBe('actor-108002');
  expect(entity.casts.find(row=>row.skillId===31028304).directDamage.settledHits).toHaveLength(1);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('does not claim that registered self bounds alone resolve the point-scene AI facing deadlock',()=>{
  const report=run(1,1,1,8000,0,0,14000,'declared-target-hit-point-source-self-bounds-reference');
  writeFileSync('work/cn-team-switch/luluka-Q-source-contact-AI-result.json',JSON.stringify(report,null,2));
  const entity=report.summonedEnemies[0];
  expect(entity.state.aiBlocked).toBe(false);
  expect(entity.casts.some(cast=>[31028301,31028302,31028303].includes(cast.skillId))).toBe(false);
  expect(entity.state.aiAdmission.admitted).toBe(0);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('runs the source AI and settles ordinary Enemy output in the declared stationary arrived-and-facing combat reference',()=>{
  const report=run(1,1,1,8000,0,0,14000,null,true);writeFileSync('work/cn-team-switch/luluka-Q-stationary-combat-reference-result.json',JSON.stringify(report,null,2));
  const entity=report.summonedEnemies[0];
  expect(entity.state.aiBlocked).toBe(false);expect(entity.state.aiAdmission.admitted).toBeGreaterThan(0);
  expect(entity.state.programState.propertyExtras['113']).toBe(29);
  expect(entity.casts.every(cast=>cast.unhandled.length===0)).toBe(true);
  expect(entity.referenceDamageIntegrated).toBe(true);
  expect(entity.casts.every(cast=>!cast.damageSettlementPending)).toBe(true);
  expect(entity.damageReadiness.settledHitCount).toBe(entity.casts.reduce((sum,cast)=>sum+cast.directDamage.settledHits.length,0));
  writeFileSync('work/cn-team-switch/luluka-Q-observed-damage-integrated.json',JSON.stringify(report,null,2));
  expect(entity.casts.some(cast=>[31028301,31028302,31028303].includes(cast.skillId))).toBe(true);
  expect(report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':enemy:cast:')).length).toBeGreaterThan(1);
  expect(entity.state.combatFrame).toMatchObject({policy:'stationary-assumed-arrival-facing-target-reference',
    appliesTo:'AI-target-queries-only',physicalPoseApplied:false,geometryObserved:false});
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('keeps a genuinely missing Owner panel pending instead of fabricating inherited damage',()=>{
  const report=run(1,1,0,8000,0,0,14000,null,false,true);writeFileSync('work/cn-team-switch/luluka-Q-native-first-result.json',JSON.stringify(report,null,2));
  expect(report.summonedEnemies).toHaveLength(1);const entity=report.summonedEnemies[0];
  expect(entity).toMatchObject({nativeEntityKind:'enemy',unitId:310283,actorId:'actor-108002',sourceSkillId:10800213,
    skillLevel:1,mechanicsComplete:false,combatWorldIntegrated:false,observationIncomplete:true,
    initialPose:{position:{x:0,y:10,z:3},geometryObserved:false}});
  expect(entity.state.dead).toBe(false);expect(entity.state.aiBlocked).toBe(false);
  expect(entity.state.cooldowns['4'].cooldownMs).toBe(4000);
  expect(entity.state.unresolved).toEqual([]);
  expect(entity.state.behavior.nodeStates['31']).toBe(0);
  expect(entity.state.behavior.blackboard.Master).toMatchObject({entityId:'actor-101010',isMain:true});
  expect(entity.state.instance.ownerActorId).toBe('actor-108002');
  expect(report.effects.layers.find(row=>row.elementId===108002032)).toMatchObject({kind:'native-presentation-source',
    presentationKind:'camera-shake',admitted:false,presentationRendered:false,numericalSideEffects:false,
    actorId:'actor-108002',controllingActorId:'actor-101010',reason:'source-attacker-not-controlling'});
  expect(entity.state.movement).toMatchObject({geometryObserved:false,animatorPhaseObserved:false});
  expect(entity.state.aiAdmission.reasonCounts['source-out-of-skill-angle']).toBeGreaterThan(0);
  expect(entity.state.aiAdmission.lastBySkill['31028301']).toMatchObject({reason:'source-out-of-skill-angle',angle:180});
  expect(entity.casts[0]).toMatchObject({skillId:31028304,slot:1001,skillLevel:1,programCompleted:true,damageSettlementPending:true});
  expect(entity.casts[0].interruptedAtMs).toBeUndefined();
  expect(entity.state.instance.position.y).toBeCloseTo(0,4);
  expect(entity.state.instance.position.z).toBeGreaterThan(7);expect(entity.state.instance.position.z).toBeLessThan(8);
  expect(entity.casts[0].directDamage.attributePendingEvents).toBeGreaterThan(0);
  expect(entity.casts[0].directDamage.settledHits).toEqual([]);
  expect(entity.ownEffects.find(effect=>effect.elementId===310283074)).toMatchObject({status:'source-trigger-admission-rejected',
    admission:{admitted:false,probability:0}});
  const own=entity.ownEffects.find(effect=>effect.elementId===510010);
  expect(own).toMatchObject({timeMs:3280,selfEntityId:'actor-108002',sourceEntityId:'actor-108002',
    executionEntityId:entity.instanceId,targetEntityId:'actor-108002',useSelfSource:false});
  expect(report.effects.sourceBuffs.find(buff=>buff.id===own.id)).toMatchObject({timeMs:3280,durationMs:1020,targetId:'actor-108002'});
  expect(report.effects.layers.find(row=>row.id===`${own.id}:expiry`)).toMatchObject({timeMs:4300,kind:'native-element-expiry',applied:true});
  expect(entity.areas[0].journal.slice(0,2).map(row=>row.timeMs)).toEqual([4860,5880]);
  expect(report.effects.targetElements.find(row=>row.kind==='target-taunt-reference')).toMatchObject({timeMs:4860,
    elementId:108002103,tauntTargetId:entity.instanceId,durationMs:2020,geometryObserved:false});
  expect(entity.ownEffects.find(effect=>effect.elementId===310283066)).toMatchObject({selfEntityId:entity.instanceId,
    sourceEntityId:'actor-108002',useSelfSource:true,status:'bound-to-shared-native-area'});
  expect(report.pendingDamageActions.some(row=>row.actionId==='luluka-Q'&&row.reason==='summoned-behavior-combat-unimplemented')).toBe(true);
  expect(entity.referenceDamageIntegrated).toBe(false);
  expect(report.summonedItems.some(item=>item.unitId===310283)).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('registers the actual grade-six Enemy listener using Owner grade and keeps the second passive unwired',()=>{
  const report=run(1,1,1,8000,6);writeFileSync('work/cn-team-switch/luluka-Q-grade-six-listener-result.json',JSON.stringify(report,null,2));
  const entity=report.summonedEnemies[0],trigger=entity.ownEffects.find(effect=>effect.elementId===310283074);
  expect(trigger).toMatchObject({status:'registered-source-enemy-after-damage',eventType:2,targetEntityId:entity.instanceId,
    selfEntityId:'actor-108002',sourceEntityId:'actor-108002',admission:{admitted:true,probability:1}});
  expect(report.passiveStartup.some(event=>event.skillId===10800262)).toBe(false);
  expect(report.effects.summonTriggers.find(event=>event.kind==='native-enemy-target-property-trigger')).toMatchObject({
    timeMs:3280,instanceId:entity.instanceId,elementId:310283074,damageElementId:108002102,passed:true});
  expect(report.effects.targetElements.find(event=>event.kind==='target-property-apply'&&event.elementId===310283075))
    .toMatchObject({timeMs:3280,attributeId:3,valueRaw:-2000});
  expect(report.effects.targetElements.find(event=>event.kind==='target-element-remove'&&event.elementId===310283075))
    // The incoming Xiaoyu star-carry Cull also holds native element duration.
    .toMatchObject({timeMs:10300,reason:'source-lifetime'});
  expect(entity.mechanicsComplete).toBe(false);
},30000);
it('applies the Enemy grade-six defense reduction only after its triggering HP result and benefits the next foreground hero hit',()=>{
  const base=run(1,1,1,5000,0,1000,8000),six=run(1,1,1,5000,6,1000,8000);
  const npc=report=>report.deltas.find(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':enemy:cast:'));
  expect(npc(six).delta).toBe(npc(base).delta);
  const next=report=>report.deltas.find(delta=>delta.actionId==='xiaoyu-E'&&delta.trackKey==='enemyHpDamage');
  expect(next(six).timeMs).toBeLessThan(9300);expect(next(six).delta).toBeGreaterThan(next(base).delta);
  writeFileSync('work/cn-team-switch/luluka-Q-six-after-hp-proof.json',JSON.stringify({
    triggeringHit:{base:npc(base),six:npc(six)},followingHit:{base:next(base),six:next(six)},
    triggers:six.effects.summonTriggers.filter(event=>event.kind==='native-enemy-target-property-trigger'),
    debuff:six.effects.targetElements.filter(event=>event.elementId===310283075)},null,2));
},30000);
it('keeps the source camera lock separate from star-carry cooldown availability',()=>{
  expect(()=>run(1,1,1,4000)).toThrow('CN owner switch is blocked by its executed source skill timeline');
},30000);
it('does not create the future Enemy or its aura when the source Q is stopped before its birth frame',()=>{
  const report=run(1,1,1,2000);writeFileSync('work/cn-team-switch/luluka-Q-before-birth-switch-result.json',JSON.stringify(report,null,2));
  expect(report.summonedEnemies).toEqual([]);
  expect(report.actions.find(action=>action.id==='luluka-Q').endMs).toBe(2000);
  expect(report.mainSkillLifecycles.find(action=>action.actionId==='luluka-Q')).toMatchObject({
    termination:'source-player-switch-stop',stoppedAtMs:2000});
  expect(report.effects.targetElements.some(row=>row.elementId===108002103)).toBe(false);
  expect(report.teamSwitches.foregroundWindows[1]).toMatchObject({actorId:'actor-101010',startMs:2000});
},30000);
it('retains a born Q summon when its owner switches out after the camera ends but before the original main action ends',()=>{
  const report=run(1,1,1,5000);writeFileSync('work/cn-team-switch/luluka-Q-early-switch-result.json',JSON.stringify(report,null,2));
  expect(report.summonedEnemies).toHaveLength(1);
  const entity=report.summonedEnemies[0];
  expect(entity.timeMs).toBeLessThan(5000);
  expect(entity.state.instance).toMatchObject({alive:true,ownerActorId:'actor-108002',campType:'player'});
  expect(entity.state.behavior.blackboard.Master).toMatchObject({entityId:'actor-101010',isMain:true});
  expect(entity.destroyedAtMs).toBeGreaterThan(report.observationEndMs);
  expect(entity.casts[0].interruptedAtMs).toBeUndefined();
  expect(entity.mechanicsComplete).toBe(false);
  expect(report.effects.targetElements.some(row=>row.kind==='target-taunt-reference'&&row.timeMs>5000)).toBe(true);
  expect(report.actions.find(action=>action.id==='luluka-Q').endMs).toBe(5000);
  expect(report.mainSkillLifecycles.find(action=>action.actionId==='luluka-Q')).toMatchObject({
    termination:'source-player-switch-stop',stoppedAtMs:5000});
  expect(report.teamSwitches.foregroundWindows[1]).toMatchObject({actorId:'actor-101010',startMs:5000});
},30000);
it('preserves the source double creation and capacity replacement when the first-passive track whitelist is explicitly disabled',()=>{
  const report=run(1,0),entities=report.summonedEnemies;
  expect(entities).toHaveLength(2);
  expect(entities[0]).toMatchObject({destructionReason:'source-capacity',destroyedAtMs:entities[0].timeMs});
  expect(entities[0].state.dead).toBe(true);expect(entities[1].destroyedAtMs).toBeGreaterThan(entities[1].timeMs);
},30000);
it('reads the real cultivated Owner panel at creation and keeps non-inherited Enemy template attributes separate',()=>{
  const report=run(1,1,1);writeFileSync('work/cn-team-switch/luluka-Q-native-panel-result.json',JSON.stringify(report,null,2));
  const entity=report.summonedEnemies[0],snapshot=entity.state.attributeSnapshot;
  expect(snapshot.attributes.find(row=>row.id===1).source).toBe('explicit-inheritance');
  expect(snapshot.attributes.find(row=>row.id===5).source).toBe('explicit-inheritance');
  expect(snapshot.attributes.find(row=>row.id===229).source).toBe('template');
  expect(snapshot.attributes.find(row=>row.id===8).baseValue).toBeGreaterThanOrEqual(10000);
  expect(snapshot.complete).toBe(true);
  expect(snapshot.copiesAllOwnerAttributes).toBe(false);
  const hits=report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(`${entity.instanceId}:cast:`));
  expect(hits).toHaveLength(1);expect(hits[0]).toMatchObject({timeMs:3280,delta:796});
  expect(entity.casts[0].directDamage.settledHits).toHaveLength(1);
  expect(entity.casts[0].damageSettlementPending).toBe(false);
  expect(entity.referenceDamageIntegrated).toBe(true);
  expect(entity.damageReadiness.settledHitCount).toBe(1);
  expect(report.pendingDamageActions.some(row=>row.actionId==='luluka-Q'&&row.reason==='summoned-behavior-combat-unimplemented')).toBe(false);
  expect(entity.casts[0].directDamage.settledHits[0]).toMatchObject({timeMs:3280,delta:796,skillLevel:1,
    sourceIdentity:{nativeEnemyInstanceId:entity.instanceId,attackerEntityId:entity.instanceId,sourceEntityId:entity.instanceId},
    attributeBinding:{kind:'source-enemy-creation-attributes',copiesAllOwnerAttributes:false}});
  expect(report.deltas.filter(delta=>delta.hitKey===hits[0].hitKey&&delta.trackKey!=='enemyHpDamage').map(delta=>delta.delta)).toEqual([0,0]);
},30000);
it('keeps Enemy initial skill level one distinct from the creation hero Q level twelve',()=>{
  const report=run(12);const entity=report.summonedEnemies[0];
  expect(entity).toMatchObject({skillLevel:1,sourceSkillLevel:12,actorId:'actor-108002'});
  expect(entity.state.aiBlocked).toBe(false);
  expect(entity.casts.every(cast=>!cast.damageSettlementPending)).toBe(true);
  expect(entity.referenceDamageIntegrated).toBe(true);
  expect(entity.state.attributeSnapshot).toMatchObject({complete:false,unresolvedAttributeIds:[4,7,8]});
  const hit=entity.casts.flatMap(cast=>cast.directDamage.settledHits)[0];
  expect(hit.attributeBinding).toMatchObject({damageAttributeReadiness:{complete:true,criticalPolicy:'non-critical-reference'},
    unresolvedNonDamageAttributeIds:[4,7,8]});
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
