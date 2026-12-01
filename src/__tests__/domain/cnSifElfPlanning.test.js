import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const source=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function run(firstPassiveStartup,observationMs=6000){
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,observationMs,teamSlots:[{characterId:107001}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup,initialEnergy:100},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0})]},source));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

let weakPointPartner;
function weakPointRun(grade,ownSource=source){
  weakPointPartner??=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8')),
    d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,
    teamSlots:[{characterId:107001},{characterId:107002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:0,firstPassiveStartup:1,initialEnergy:100,
      grade,targetToughness:1,maxHp:1000000},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0})]},[ownSource,weakPointPartner]));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it.each([0,6])('resolves actual Elf SkillInfo during real weak-point exposure at grade %i without borrowing Hero tags',grade=>{
  const report=weakPointRun(grade),ids=[48005601,48005602,48005603,48005604];
  expect(source.sourceTables.skillsub_logic.find(row=>row.skillId===48005601).skillTag).toBe('0');
  expect(report.targetWeakBreak.maximumPoint).toBe(1);
  expect(report.targetWeakBreak.transitions.some(row=>row.to==='breaking')).toBe(true);
  expect(report.targetWeakBreak.elementTransitions.some(row=>row.operation==='apply'&&row.elementId===40)).toBe(true);
  expect(report.targetWeakBreak.elementTransitions.filter(row=>row.operation==='consume').some(row=>ids.includes(row.skillId))).toBe(false);
  expect(report.effects.layers.some(row=>row.kind==='native-coffin-cast-request'&&row.skillId===48005601)).toBe(true);
  expect(report.summonedItemSettlements.some(row=>row.nativeAgent==='ElfItem'&&row.totals.enemyHpDamage>0)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);
  expect(report.unhandled.targetEffects).toEqual([]);expect(report.unhandled.gradeElements).toEqual([]);
  expect(report.passiveStartup.every(row=>row.secondPassive==='uniformly-unwired')).toBe(true);
  writeFileSync(`work/cn-team-switch/sif-weak-point-skill-info-${grade}.json`,JSON.stringify({identity:report.identity,grade,
    sourceSkillInfo:source.sourceTables.skillsub_logic.filter(row=>ids.includes(row.skillId)).map(row=>({skillId:row.skillId,skillTag:row.skillTag})),
    totals:report.totals,transitions:report.targetWeakBreak.transitions,pointElements:report.targetWeakBreak.elementTransitions,
    elfSettlements:report.summonedItemSettlements,wholeCharacterAccepted:false},null,2)+'\n');
},30000);

it('continues to reject missing actual Elf SkillInfo instead of treating it as an empty tag list',()=>{
  const stale=createImmutableRuntimeSource({...source,sourceTables:{...source.sourceTables,
    skillsub_logic:source.sourceTables.skillsub_logic.filter(row=>![48005601,48005602,48005603,48005604].includes(row.skillId))}},
    d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
  expect(()=>weakPointRun(0,stale)).toThrow('破绽消耗缺少实际技能48005601的标签');
},30000);

it('settles real P1 Item damage without inventing a foreground action or attributing autonomous hits to E',()=>{
  const off=run(0),on=run(1),autonomous=on.deltas.filter(delta=>delta.actionId===null&&delta.trackKey==='enemyHpDamage');
  expect(autonomous.length).toBeGreaterThan(0);
  expect(autonomous.every(delta=>delta.actorId==='actor-107001'&&delta.delta>=0)).toBe(true);
  expect(autonomous.reduce((sum,delta)=>sum+delta.delta,0)).toBe(on.totals.enemyHpDamage-off.totals.enemyHpDamage);
  expect(on.totals.enemyHpDamage).toBe(3350);expect(off.totals.enemyHpDamage).toBe(806);
  expect(on.actions.map(action=>action.skillId)).toEqual([10700112,10700142]);
  expect(on.summonedItems).toMatchObject([{nativeAgent:'ElfItem',sourceSkillId:10700161,skillLevel:1,actionId:null}]);
  expect(on.summonedItemSettlements).toMatchObject([{actorId:'actor-107001',nativeAgent:'ElfItem',totals:{enemyHpDamage:2544}}]);
  expect(on.summonedItemSettlements[0].hitCount).toBe(new Set(autonomous.map(delta=>delta.hitKey)).size);
  const item=on.summonedItems[0];
  expect(item.motionJournal.filter(row=>row.kind==='summoned-motion-start')).toHaveLength(2);
  expect(item.motionJournal.some(row=>row.kind==='summoned-motion-teleport'&&row.timeMs===3960)).toBe(true);
  expect(item.finalPose).toMatchObject({geometryObserved:false,cameraRotationReference:'identity-unobserved-reference'});
  const restored=parseCnHeadlessReport(JSON.stringify(on));
  expect(restored?.totals).toEqual(on.totals);
  expect(restored?.summonedItemSettlements).toEqual(on.summonedItemSettlements);
  const missingOrigin=JSON.parse(JSON.stringify(on));missingOrigin.passiveStartup=[];
  expect(parseCnHeadlessReport(missingOrigin)).toBeNull();
  const missingZeroOrigin=JSON.parse(JSON.stringify(on));delete missingZeroOrigin.triggeredSkillCasts[0].causedByOwnEventId;
  expect(parseCnHeadlessReport(missingZeroOrigin)).toBeNull();
  const wrongMotion=JSON.parse(JSON.stringify(on));wrongMotion.summonedItems[0].motionJournal[0].instanceId='not-this-item';
  expect(parseCnHeadlessReport(wrongMotion)).toBeNull();
  expect(on.effects.layers).toContainEqual(expect.objectContaining({kind:'native-elf-broadcast',timeMs:1220,triggered:true}));
  expect(on.unhandled.actionEffects).toEqual([]);expect(on.unhandled.targetEffects).toEqual([]);
  const checks=on.effects.consumePacks.filter(row=>row.elementId===107001158);
  expect(checks.map(row=>row.timeMs)).toEqual([2640,2740,2820,2900]);
  expect(checks.every(row=>row.consumedCount===0&&row.injectedElementIds.includes(107001138))).toBe(true);
  expect(on.wholeCharacterAccepted).toBe(false);
},30000);

it.each([40,2800])('ends the real P1 Item at the observed immediate owner switch at %i ms',timeMs=>{
  const xiaoyu=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101010.json','utf8')),
    d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:8000,
    teamSlots:[{characterId:107001},{characterId:101010}],baseline,
    baselinesByCharacter:{107001:baseline,101010:{...baseline,firstPassiveStartup:0}},actions:[
      createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0}),
      {id:'switch',type:'switch',actorCharacterId:107001,targetCharacterId:101010,startMs:timeMs},
      createCnPlanningActionDraft({catalog,id:'target-A',characterId:101010,skillId:10101001,startMs:6000})]},[source,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  const [item]=report.summonedItems,casts=report.effects.layers.filter(row=>row.kind==='native-coffin-cast-request'&&row.instanceId===item.instanceId);
  writeFileSync(`work/cn-team-switch/sif-elf-switch-${timeMs}-diagnostic.json`,JSON.stringify({timeMs,item,casts,
    unhandled:report.unhandled.actionEffects,targetUnhandled:report.unhandled.targetEffects},null,2)+'\n');
  expect(item).toMatchObject({nativeAgent:'ElfItem',actionId:null,destroyedAtMs:timeMs,destructionReason:'observed-owner-switch',
    lifecyclePending:false,observationIncomplete:false,lifecycleEvidence:{kind:'user-playtest-observation',behavior:'immediate-owner-switch-despawn'}});
  expect(casts.every(row=>row.timeMs<timeMs)).toBe(true);
  expect(item.motionJournal.every(row=>row.timeMs<=timeMs)).toBe(true);
  if(timeMs===2800){
    // The real front motion spans 2480..2940; the camera lock ends at 2760.
    expect(item.motionJournal.some(row=>row.kind==='summoned-motion-end'&&row.timeMs===timeMs)).toBe(true);
    expect(report.effects.consumePacks.filter(row=>row.elementId===107001158).map(row=>row.timeMs)).toEqual([2640,2740]);
  }
  expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
  expect(parseCnHeadlessReport(JSON.stringify(report))?.totals).toEqual(report.totals);
  expect(report.wholeCharacterAccepted).toBe(false);
  writeFileSync(`work/cn-team-switch/sif-elf-switch-${timeMs}.json`,JSON.stringify({ok:true,timeMs,item,casts,totals:report.totals,
    unhandled:report.unhandled.actionEffects,wholeCharacterAccepted:false},null,2)+'\n');
},30000);

it('executes the full original 39-second window with real motion and repeated autonomous damage',()=>{
  const report=run(1,39000);
  const casts=report.effects.layers.filter(row=>row.kind==='native-coffin-cast-request');
  expect(casts.some(row=>row.skillId===48005603&&row.timeMs===1220)).toBe(true);
  expect(casts.some(row=>row.skillId===48005601&&row.timeMs>30000)).toBe(true);
  expect(report.deltas.some(delta=>delta.actionId===null&&delta.timeMs>30000&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
  expect(parseCnHeadlessReport(JSON.stringify(report))?.summonedItemSettlements[0].lastTimeMs).toBeGreaterThan(30000);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);

it('applies the first-chord tuning property to real Sif bursts before and after reentry, without sharing it with Misa or the Elf',()=>{
  const sif=107001,misa=107002,owner='actor-107001',ally='actor-107002',property=107001280;
  const partner=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8'));
  const cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[cast('misa-E',misa,12,0),swap('to-sif',misa,sif,5000),cast('sif-E',sif,12,10000),
    swap('leave-sif',sif,misa,16000),cast('misa-Q',misa,13,18000),swap('sif-return',misa,sif,24500),
    cast('sif-H',sif,10,26000),cast('sif-Q',sif,13,30000)];
  const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
    ordinaryCritical:0,maxHp:10000000,targetToughness:100000,targetDefense:1000};
  const run=(grade,neutral=false)=>{
    const raw=neutral?structuredClone(source):source;
    if(neutral)for(const o of [...raw.objects,...raw.gradeSource.objects])if(o.data.fields.elementConfigId===property){
      o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;
    }
    const options={planning,observationMs:40000,initialActorId:ally,teamSlots:[{characterId:misa},{characterId:sif}],baseline:base,actions,
      baselinesByCharacter:{[misa]:{...base,firstPassiveStartup:0,grade:0},[sif]:{...base,grade}}};
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[partner,raw]));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    return {report:createCnResultReport(result),result};
  };
  const {report:actual,result}=run(1);
  const gains=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===property&&e.applied);
  const hp=r=>r.deltas.filter(e=>e.trackKey==='enemyHpDamage');
  const bursts=r=>r.effects.commonMarkHits.filter(e=>e.kind==='consumed'&&e.enemyHpDamage>0);
  const ownBuffAt=(targetId,timeMs)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId,calculatorOnly:true})
    .filter(e=>e.effectId.includes(`ast_${property}.asset`));
  const evidence=(r)=>({bursts:bursts(r),grants:gains(r),consumptions:r.effects.consumePacks.filter(e=>e.consumedCount>0||['sif-H','sif-Q'].includes(e.actionId)),
    marks:r.effects.commonMarks,wind:r.effects.wind,containers:r.effects.commonMarkContainers,pending:r.pendingDamageActions,unknown:r.unhandled.targetEffects,
    hits:hp(r).filter(e=>e.actionId===null||bursts(r).some(b=>b.hitKey===e.hitKey)),
    items:r.summonedItems.map(i=>({id:i.instanceId,start:i.timeMs,end:i.destroyedAtMs,reason:i.destructionReason,attributes:i.attributeSnapshot})),
    elfSettlements:r.summonedItemSettlements});
  const {report:below}=run(0),{report:zero}=run(1,true);
  if(process.env.PROMILIA_CAPTURE_SIF_CHORD==='1')writeFileSync('work/cn-team-switch/sif-chord1-team-proof.json',JSON.stringify({actions,
    controls:actual.mainSkillLifecycles,requests:actual.teamSwitches.requests,releases:actual.teamSwitches.releases,
    active:[20,12000,19000,28000].map(t=>[t,ownBuffAt(owner,t),ownBuffAt(ally,t)]),variants:[actual,below,zero].map(evidence),
    heavy:{hits:hp(actual).filter(e=>e.actionId==='sif-H'),bullets:actual.bulletSpawns.filter(e=>e.actionId==='sif-H'),
      groups:result.simulation.cnActionProgramRuns.journal.filter(e=>e.actionId==='sif-H'&&e.kind==='track-group-selection')}
  },null,2)+'\n');
  expect(gains(actual)).toEqual([expect.objectContaining({timeMs:0,attributeId:21,valueRaw:1200,actorId:owner})]);
  expect(gains(below)).toEqual([]);expect(gains(zero).map(e=>e.valueRaw)).toEqual([0]);
  expect(actual.teamSwitches.requests.every(e=>e.accepted)).toBe(true);
  expect(actual.teamSwitches.releases.find(e=>e.switchActionId==='sif-return'&&e.actorId===owner))
    .toMatchObject({triggered:false,reason:'star-carry-cooldown'});
  for(const t of [20,12000,19000,28000]){
    expect(ownBuffAt(owner,t).flatMap(e=>e.modifiers)).toContainEqual(expect.objectContaining({attributeId:21,valueRaw:1200,propertyTags:[307]}));
    expect(ownBuffAt(ally,t)).toEqual([]);
  }
  for(const r of [actual,below,zero]){
    expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);expect(r.unhandled.gradeElements).toEqual([]);
    expect(r.passiveStartup.every(p=>p.secondPassive==='uniformly-unwired')).toBe(true);
  }
  const allBursts=bursts(actual),sifBursts=allBursts.filter(e=>e.actorId===owner),allyBursts=allBursts.filter(e=>e.actorId===ally),
    zeroBursts=new Map(bursts(zero).map(e=>[e.hitKey,e.enemyHpDamage]));
  expect(sifBursts.some(e=>e.timeMs<16000)).toBe(true);expect(sifBursts.some(e=>e.actionId==='sif-Q')).toBe(true);
  expect(hp(actual).some(e=>e.actionId==='sif-H'&&e.delta>0)).toBe(true);
  expect(sifBursts.some(e=>e.actionId==='sif-H')).toBe(false);
  expect(allyBursts.some(e=>e.timeMs>16000&&e.timeMs<24500)).toBe(true);
  expect(sifBursts.every(e=>e.enemyHpDamage>zeroBursts.get(e.hitKey))).toBe(true);
  expect(allyBursts.every(e=>e.enemyHpDamage===zeroBursts.get(e.hitKey))).toBe(true);
  expect(hp(actual).map(e=>e.hitKey)).toEqual(hp(zero).map(e=>e.hitKey));
  const changed=new Set(sifBursts.map(e=>e.hitKey));
  expect(hp(actual).filter(e=>!changed.has(e.hitKey))).toEqual(hp(zero).filter(e=>!changed.has(e.hitKey)));
  expect(actual.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
  const items=actual.summonedItems.filter(i=>i.nativeAgent==='ElfItem');
  expect(items[0]).toMatchObject({destroyedAtMs:16000,destructionReason:'observed-owner-switch'});
  expect(items[1].timeMs).toBeGreaterThan(24500);
  expect(hp(actual).some(e=>e.actorId===owner&&e.actionId===null&&e.delta>0)).toBe(true);
  expect(actual.summonedItemSettlements).toEqual(zero.summonedItemSettlements);
},120000);
