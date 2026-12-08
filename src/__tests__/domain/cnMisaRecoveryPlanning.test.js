import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;

it('shares the actual Misa Source-target mark-check parent without duplicating its grade variant',async()=>{
 const misaId=107002,sifId=107001,cast=(id,characterId,skillId,startMs)=>
   createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const actions=[cast('misa-share-E',misaId,10700212,0),cast('misa-share-Q',misaId,10700213,10000),
   createCnPlanningSwitchDraft({catalog,id:'misa-share-switch',actorCharacterId:misaId,targetCharacterId:sifId,startMs:18000}),
   {...cast('misa-share-active',sifId,10700101,22000),normalInputMode:'tap'},
   {...cast('misa-share-expired',sifId,10700101,51000),normalInputMode:'tap'}];
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000,
   targetToughness:100000,targetDefense:1000};
 const zero={...raw,objects:raw.objects.map(o=>{
   if(![107002284,107002285].includes(o.data.fields.elementConfigId))return o;
   const copy=structuredClone(o),f=copy.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })};
 const runParty=async misaSource=>{
   const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===misaId?misaSource:sif});
   const x=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,actions,observationMs:62000,baseline,
     teamSlots:[{characterId:misaId},{characterId:sifId}],
     baselinesByCharacter:{[misaId]:{...baseline,grade:4},[sifId]:{...baseline,grade:0,firstPassiveStartup:0}}}});
   expect(x.ok,x.error).toBe(true);return x.report;
 };
 const r=await runParty(source),z=await runParty(zero),
  rows=r.effects.layers.filter(e=>[107002283,107002265,107002284,107002285].includes(e.elementId));
 const hp=(x,id)=>x.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);
 if(process.env.PROMILIA_CAPTURE_MISA_CHECK_PARENT)writeFileSync('work/cn-team-switch/misa-source-check-parent-team.json',JSON.stringify({
   rows,packs:r.effects.consumePacks.filter(e=>e.elementId===107002272),switches:r.teamSwitches.requests,
   hits:['misa-share-active','misa-share-expired'].map(id=>[id,hp(r,id),hp(z,id)]),
   pending:r.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
 expect(r.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0].accepted).toBe(true);
 expect(r.effects.consumePacks.find(e=>e.elementId===107002272)).toMatchObject({executeTarget:2,selectedElementId:550,consumedCount:0});
 const parents=rows.filter(e=>e.kind==='native-team-buff-application');
 expect(parents.map(e=>[e.elementId,e.targetEntityId])).toEqual([[107002283,'cn-source-player:actor-107002'],
   [107002283,'actor-107002'],[107002283,'actor-107001']]);
 expect(rows.filter(e=>e.kind==='native-property-layer-injection'&&e.targetEntityId==='actor-107001')
   .map(e=>[e.elementId,e.valueRaw])).toEqual([[107002284,3000],[107002285,3000]]);
 expect(hp(r,'misa-share-active')).toBeGreaterThan(hp(z,'misa-share-active'));
 expect(hp(r,'misa-share-expired')).toBe(hp(z,'misa-share-expired'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
},120000);

const options=(passive=1,native=1)=>({planning,teamSlots:[{characterId:107002}],actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:107002,skillId:10700212,startMs:0})],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:native,firstPassiveStartup:passive,initialEnergy:0}});
const run=options=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source})({kind:'cn-planning',bossScope:true,resultMode:'full',options});
it('creates the six actual Q recovery items at self-relative points without forcing far-away pickups in the stationary two-meter scene',async()=>{
  const value=options();value.baseline.initialEnergy=100;
  value.actions=[createCnPlanningActionDraft({catalog,id:'Q',characterId:107002,skillId:10700213,startMs:0})];
  const result=await run(value);expect(result.ok,result.error).toBe(true);
  const report=result.report;
  expect(report.recoveryItems).toHaveLength(6);
  expect(report.recoveryItems.filter(item=>item.unitId===480041)).toHaveLength(3);
  expect(report.recoveryItems.filter(item=>item.unitId===480042)).toHaveLength(3);
  expect(report.recoveryItems.every(item=>item.pickupAtMs===null&&item.referenceOnly&&item.geometryObserved===false)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  // Q's own periodic healing is separate from item pickup healing.
  expect(report.effects.actorHealing).toHaveLength(5);
  expect(report.effects.actorHealing.every(event=>event.elementId===107002022&&event.generated===162&&
    event.beforeHp===2248&&event.afterHp===2248&&event.appliedHealing===0&&event.overHeal===162)).toBe(true);
  expect(report.effects.ownSpRecovery).toEqual([]);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('executes actual E energy-ball contacts and writes direct SP and pickup Buffs to the same core',async()=>{
  const result=await run(options());writeFileSync('work/cn-all-characters/misa-summon/misa-E-first-result.json',JSON.stringify(result,null,2));
  expect(result.ok,result.error).toBe(true);const report=result.report;
  expect(report.recoveryItems.filter(item=>item.createdCount===1)).toHaveLength(4);
  expect(report.recoveryItems.every(item=>item.pickupAtMs===null)).toBe(true);
  expect(report.recoveryItems.every(item=>item.unitId===480041)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(report.effects.actorHealing).toEqual([]);
  expect(report.effects.ownSpRecovery).toEqual([]);
},30000);
it('supports explicit manual-reference own HP without using Boss HP as the healing base',async()=>{
  const value=options(0,0);value.actions=[0,240,1800].map((startMs,index)=>createCnPlanningActionDraft({catalog,id:`A${index}`,characterId:107002,skillId:10700201,startMs}));
  value.baseline.actorMaxHp=10000;value.baseline.maxHp=1000000;
  const result=await run(value);expect(result.ok,result.error).toBe(true);
  writeFileSync('work/cn-all-characters/misa-summon/misa-A3-first-result.json',JSON.stringify(result,null,2));
  expect(result.report.effects.actorHealing.length).toBeGreaterThan(0);
  expect(result.report.effects.actorHealing.every(event=>event.generated===300&&event.maxHp===10000)).toBe(true);
},30000);

it('actually picks up E energy balls with an explicit alternate reference stream and applies P1 gains',()=>{
  const value=options(),input=applyCnBossReleaseScope(createCnCharacterPlanningInput(value,source));
  input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=1;
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  writeFileSync('work/cn-all-characters/misa-summon/misa-E-seed1-result.json',JSON.stringify(report,null,2));
  expect(report.recoveryItems.some(item=>item.pickupAtMs!==null)).toBe(true);
  expect(report.effects.ownSpRecovery.length).toBeGreaterThan(0);
  expect(report.effects.ownSpRecovery.every(event=>event.amount===1&&event.delta>0)).toBe(true);
  expect(report.effects.layers.some(event=>[53,55].includes(event.attributeId))).toBe(true);
  const windExpiry=report.effects.layers.filter(event=>event.kind==='native-element-expiry'&&event.sourceKey?.includes('480041003'));
  expect(windExpiry.length).toBeGreaterThan(0);expect(windExpiry.every(event=>event.timeMs>25000)).toBe(true);
},30000);

it('picks the same E energy source without granting the P1 elemental bonuses when startup is disabled',()=>{
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options(0),source));
  input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=1;
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.effects.ownSpRecovery).toHaveLength(4);
  expect(report.effects.layers.some(event=>[53,55].includes(event.attributeId))).toBe(false);
},30000);

it('copies each real picked seed property once through the Player to the whole local team',async()=>{
  const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const actions=[0,240,1800].map((time,i)=>({...draft(`A${i}`,107002,10700201,time),normalInputMode:'tap'}));
  actions.push(createCnPlanningSwitchDraft({catalog,id:'to-yu',actorCharacterId:107002,targetCharacterId:101010,startMs:6000}),
    draft('early',101010,10101012,9500),draft('late',101010,10101012,40000));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,actorInitialHpPercent:40,maxHp:1000000,initialEnergy:100,ordinaryCritical:0};
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?source:xiaoyu});
  const replay=async firstPassiveStartup=>{
    const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,initialActorId:'actor-107002',
      teamSlots:[{characterId:107002},{characterId:101010}],observationMs:55000,baseline,
      baselinesByCharacter:{107002:{...baseline,firstPassiveStartup},101010:{...baseline,firstPassiveStartup:0}},actions}});
    expect(result.ok,result.error).toBe(true);return result.report;
  };
  const on=await replay(1),off=await replay(0);
  const pickups=r=>r.recoveryItems.filter(e=>e.pickupAtMs!=null).map(e=>[e.unitId,e.pickupAtMs,e.pickupActorId]);
  expect(pickups(on)).toEqual([[480042,2600,'actor-107002'],[480042,2700,'actor-107002'],[480042,3020,'actor-107002']]);
  expect(pickups(on)).toEqual(pickups(off));expect(on.effects.actorHealing).toEqual(off.effects.actorHealing);
  const rows=r=>r.effects.layers.filter(e=>[480041002,480041003].includes(e.elementId)&&e.teamProperty&&e.applied);
  const playerRows=rows(on).filter(e=>!e.teamProperty.copiedToHero);
  expect(playerRows).toHaveLength(6);expect(rows(off)).toEqual([]);
  for(const p of playerRows){
    const copies=rows(on).filter(e=>e.teamProperty.id===p.teamProperty.id&&e.teamProperty.copiedToHero);
    expect(copies.map(e=>e.targetEntityId).sort()).toEqual(['actor-101010','actor-107002']);
    expect(copies.every(e=>e.actorId==='actor-107002'&&e.valueRaw===800&&e.timeMs===p.timeMs)).toBe(true);
  }
  const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0);
  expect([hp(on,'early'),hp(off,'early')]).toEqual([1961,1582]);
  expect([hp(on,'late'),hp(off,'late')]).toEqual([1522,1522]);
  expect(on.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(off.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
  expect(on.pendingDamageActions).toEqual([]);expect(on.unhandled.actionEffects).toEqual([]);
  writeFileSync('work/cn-team-switch/misa-p1-shared-property-proof.json',JSON.stringify({actions,
    pickups:pickups(on),deliveries:rows(on),early:[hp(on,'early'),hp(off,'early')],late:[hp(on,'late'),hp(off,'late')]},null,2)+'\n');
},90000);

it('restores actual injured actor HP through real A3 recovery source, rather than only logging overheal',()=>{
  const value=options(0,0);value.actions=[0,240,1800].map((startMs,index)=>createCnPlanningActionDraft({catalog,id:`A${index}`,characterId:107002,skillId:10700201,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(value,source));
  input.cnCombatContract.actorHpBaselines['actor-107002'].initialHp=5000;
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.effects.actorHealing.length).toBeGreaterThan(0);
  expect(report.effects.actorHealing.every(event=>event.appliedHealing===300&&event.overHeal===0)).toBe(true);
  const last=report.effects.actorHealing.at(-1);expect(last.afterHp).toBe(5000+300*report.effects.actorHealing.length);
},30000);
