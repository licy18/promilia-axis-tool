import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import terara from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const immutable=raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]);
const sources=[xiaoyu,misa].map(immutable),teraraSource=immutable(terara);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
it('keeps Misa as the pickup source while the active Xiaoyu receives its Buff and both heroes receive ShareAll SP',()=>{
  const options={planning,initialActorId:'actor-107002',teamSlots:[{characterId:101010},{characterId:107002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0,initialEnergy:0},actions:[
      createCnPlanningActionDraft({catalog,id:'misa-E',characterId:107002,skillId:10700212,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:107002,targetCharacterId:101010,startMs:100}),
    ]};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
  input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=1;
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.recoveryItems.some(item=>item.pickupActorId==='actor-101010')).toBe(true);
  const sp=report.effects.ownSpRecovery.filter(event=>event.elementId===107002215);
  expect(new Set(sp.map(event=>event.actorId))).toEqual(new Set(['actor-101010','actor-107002']));
  expect(sp.every(event=>event.amount===1&&event.delta===1&&!event.soleActorSharingReference)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.effects.sourceBuffs.some(event=>event.targetId==='actor-101010'&&event.sourceActorId==='actor-107002')).toBe(true);
},30000);

it('copies Xiaoyu’s shared pickup effects without firing the background Misa owner listener',()=>{
  const options={planning,initialActorId:'actor-107002',teamSlots:[{characterId:101010},{characterId:107002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:1,initialEnergy:0},actions:[
      createCnPlanningActionDraft({catalog,id:'misa-E',characterId:107002,skillId:10700212,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:107002,targetCharacterId:101010,startMs:100}),
    ]};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
  input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=1;
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.recoveryItems.some(item=>item.pickupActorId==='actor-101010')).toBe(true);
  const attempts=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&[53,55].includes(event.attributeId));
  const gains=attempts.filter(event=>event.applied);
  // The personal 286/292 listener leaves do not execute. The shared pickup
  // leaves are independent Tag1001 applications, even on the same attributes.
  expect(gains.filter(event=>[107002286,107002292].includes(event.elementId))).toEqual([]);
  writeFileSync('work/cn-team-switch/all-hero-misa-receiver-regression.json',JSON.stringify({gains,
    actors:input.project.actors.map(a=>({id:a.id,cultivation:a.cultivation})),grades:input.cnCombatContract.actionLayerBindings.gradeByActor,
    gradeEffects:report.activeHeroGradeEffects},null,2)+'\n');
  const originals=report.effects.layers.filter(e=>e.kind==='native-player-property-execution'&&e.applied&&[480041002,480041003].includes(e.elementId));
  expect(originals.length).toBeGreaterThan(0);
  expect(gains).toHaveLength(originals.length*2);
  for(const original of originals){
    const copies=gains.filter(e=>e.teamProperty?.id===original.teamProperty.id);
    expect(copies.map(e=>e.targetEntityId)).toEqual(['actor-101010','actor-107002']);
    expect(copies.every(e=>e.teamProperty.copiedToHero&&e.teamProperty.receivedFromActorId==='actor-101010'&&
      e.elementId===original.elementId&&e.valueRaw===800)).toBe(true);
  }
  writeFileSync('work/cn-team-switch/kat-misa-pickup-receiver-proof.json',JSON.stringify({gains,
    triggers:report.effects.layers.filter(event=>event.kind==='native-owner-event-trigger'&&event.actorId==='actor-107002'),
    pickups:report.recoveryItems,wholeCharacterAccepted:false},null,2)+'\n');
},30000);

function pickupHealAxis({shared=true}={}){
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0,initialEnergy:0,actorMaxHp:10000};
  const options={planning,initialActorId:'actor-107002',teamSlots:[101010,107002,108001].map(characterId=>({characterId})),baseline,
    baselinesByCharacter:{101010:{...baseline,actorMaxHp:20000},107002:baseline,108001:{...baseline,actorMaxHp:15000}},actions:[
      ...[0,240,1800].map((startMs,index)=>createCnPlanningActionDraft({catalog,id:`misa-A${index}`,characterId:107002,skillId:10700201,startMs})),
      createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:107002,targetCharacterId:101010,startMs:2500}),
    ]};
  let misaSource=sources[1];
  if(!shared){
    const raw=structuredClone(misa),parents=[...raw.objects,...raw.summonSource.objects].filter(o=>o.data.fields.elementConfigId===480042006);
    expect(parents.length).toBeGreaterThan(0);
    for(const {data:{fields}} of parents)fields.types=fields.types.filter(t=>t!==1001);
    misaSource=immutable(raw);
  }
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[sources[0],misaSource,teraraSource]));
  input.cnCombatContract.actorHpBaselines['actor-101010'].initialHp=10000;
  input.cnCombatContract.actorHpBaselines['actor-108001'].initialHp=14500;
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it('keeps Misa MAXHP through two actual pickup heals and caps each party recipient separately',()=>{
  const actual=pickupHealAxis(),control=pickupHealAxis({shared:false}),heroes=['actor-101010','actor-107002','actor-108001'];
  const pickupHeals=r=>r.effects.actorHealing.filter(e=>e.elementId===107002216),heals=pickupHeals(actual);
  const pickups=r=>r.recoveryItems.filter(e=>e.pickupAtMs!=null&&e.injectElementIds?.includes(480042006));
  const receipts=actual.effects.layers.filter(e=>e.elementId===107002216&&['native-player-heal-execution','native-after-heal-event'].includes(e.kind));
  const parents=actual.effects.layers.filter(e=>e.elementId===480042006);
  if(process.env.PROMILIA_CAPTURE_MISA_PICKUP_HEAL==='1')writeFileSync('work/cn-team-switch/misa-pickup-heal-team-probe.json',JSON.stringify({
    picks:pickups(actual),heals,control:pickupHeals(control),receipts,parents,
    pending:actual.pendingDamageActions},null,2)+'\n');
  expect(pickups(actual)).toHaveLength(2);
  expect(pickups(actual).map(e=>[e.pickupAtMs,e.pickupActorId])).toEqual([[3620,heroes[0]],[3620,heroes[0]]]);
  expect(pickups(actual)).toEqual(pickups(control));
  expect(heals.map(e=>e.actorId)).toEqual([...heroes,...heroes]);
  expect(heals.every(e=>e.timeMs===3620&&e.sourceActorId===heroes[1]&&e.generated===300&&e.parentElementId===480042006&&
    e.teamBuff.receivedFromActorId===heroes[0])).toBe(true);
  expect(heals.map(e=>e.maxHp)).toEqual([20000,10000,15000,20000,10000,15000]);
  expect(heals.map(e=>[e.appliedHealing,e.overHeal])).toEqual([[300,0],[0,300],[100,200],[300,0],[0,300],[0,300]]);
  expect(heals.filter(e=>e.actorId===heroes[0]).map(e=>e.afterHp)).toEqual([10700,11000]);
  expect(pickupHeals(control).map(e=>[e.actorId,e.generated,e.afterHp])).toEqual([[heroes[0],300,10700],[heroes[0],300,11000]]);
  expect(actual.effects.actorHealing.filter(e=>e.elementId===107002240).map(e=>[e.timeMs,e.actorId,e.generated])).toEqual(
    control.effects.actorHealing.filter(e=>e.elementId===107002240).map(e=>[e.timeMs,e.actorId,e.generated]));
  const playerReceipts=receipts.filter(e=>e.kind==='native-player-heal-execution'),afterHeal=receipts.filter(e=>e.kind==='native-after-heal-event');
  expect(playerReceipts.map(e=>e.appliedHealing)).toEqual([0,0]);
  expect(afterHeal.map(e=>[e.actorId,e.targetEntityId,e.healingReceiverKind])).toEqual(playerReceipts.flatMap(e=>[
    [heroes[1],e.targetEntityId,'player'],...heroes.map(id=>[heroes[1],id,'hero'])]));
  expect(pickups(actual).map(p=>heals.filter(e=>e.teamBuff.id.startsWith(`${p.instanceId}:pickup:`)).map(e=>e.actorId))).toEqual([heroes,heroes]);
  expect(parents.filter(e=>e.kind==='native-team-buff-application')).toHaveLength(8);
  expect(parents.filter(e=>e.kind==='native-element-expiry').map(e=>e.timeMs)).toEqual(Array(8).fill(3640));
  const otherDeltas=r=>r.deltas.filter(e=>['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'].includes(e.trackKey))
    .map(({id,...e})=>e);
  expect(otherDeltas(actual)).toEqual(otherDeltas(control));
  expect(actual.pendingDamageActions).toEqual([]);expect(control.pendingDamageActions).toEqual([]);
},45000);
