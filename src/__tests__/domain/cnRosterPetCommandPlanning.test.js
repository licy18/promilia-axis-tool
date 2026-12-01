import {afterAll,expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/CnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,CN_PLANNING_MODE,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {CN_2451868_PLANNING_CATALOG} from '../../data/cnCurrentPlanningCatalog';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import ordinarySource from '../../data/generated/cnPetSignatureReference.json';
import commands from '../../data/generated/cnHeroPetCommandActions.json';
import roster from '../../data/cnPlayablePlanningRoster.json';

const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_2451868_PLANNING_CATALOG}),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,maxHp:100000000,targetToughness:100000};
const loadSource=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
const worker=createCnPlanningWorkerRuntime({loadCharacterSource:loadSource});
const ordinaryCastProof=[];

afterAll(()=>{
  if(process.env.PROMILIA_CAPTURE_PET_ORDINARY_HITS==='1'&&ordinaryCastProof.length)
    writeFileSync('work/cn-team-switch/roster-pet-ordinary-hit-proof.json',JSON.stringify({
      sourceSnapshotId:roster.sourceSnapshotId,scope:'当前固定 Boss 参考，每角实际公开普攻、搭档响应、弹体出生及 HP 结算',
      rows:ordinaryCastProof,wholeRosterAccepted:false},null,2)+'\n');
});

function simulateOrdinary(input,deployments,commands=[]){
  const scoped=applyCnBossReleaseScope(input,{deployments,commands,sources:[ordinarySource]});
  return createCanonicalHeadlessCombatCore({gameData:scoped.gameData}).simulate(scoped);
}
const runOrdinary=(...args)=>createCnResultReport(simulateOrdinary(...args));

const petFor=(characterId,initialSp=0)=>({ownerActorId:`actor-${characterId}`,petId:ordinarySource.pet.id,petLevel:1,initialSp});
const normal=(id,characterId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,startMs,
  skillId:roster.characters.find(hero=>hero.characterId===characterId).actions.find(a=>a.actionKind==='normal-attack').skillId});
const ordinaryHits=report=>report.deltas.filter(r=>r.trackKey==='enemyHpDamage'&&r.sourceIdentity?.nativePetBulletInstanceId);

it('includes one sourced command for every playable Hero',()=>{
  expect(commands.actions.map(row=>row.characterId)).toEqual(roster.characters.map(row=>row.characterId));
});

it.each(commands.actions)('runs the actual Hero $characterId command before its independent companion output',async row=>{
  const {characterId,skillId,controlId,planningDurationFrames}=row,actorId=`actor-${characterId}`;
  const draft=createCnPlanningActionDraft({catalog,id:'command',characterId,skillId,startMs:0});
  const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline,
    actions:[draft],teamSlots:[{characterId}],observationMs:10000,petDeployments:[
      {ownerActorId:actorId,petId:500005,petLevel:1,initialSp:100}]}});
  expect(result.ok,result.error).toBe(true);
  const report=result.report;
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='command')).toMatchObject({skillId,controlId,playerStopApplied:true,
    configuredFrameCount:planningDurationFrames});
  expect(report.nativePets.receipts.filter(row=>row.kind==='native-pet-command-receipt'))
    .toMatchObject([{heroActionId:'command',actorId,admitted:true}]);
  expect(report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.nativePetInstanceId)).toHaveLength(3);
},90000);

it.each(roster.characters)('settles tracked companion hits from the actual $characterId normal',hero=>{
  const {characterId}=hero,actionId='normal-response',source=loadSource(characterId);
  const skillId=hero.actions.find(action=>action.actionKind==='normal-attack').skillId;
  const actions=[createCnPlanningActionDraft({catalog,id:actionId,characterId,skillId,startMs:0})];
  const pet=petFor(characterId),report=runOrdinary(createCnCharacterPlanningInput({planning,baseline,actions,
    teamSlots:[{characterId}],observationMs:8000},source),[pet]);
  const native=report.nativePets,responses=native.receipts.filter(r=>r.kind==='native-pet-ordinary-response'&&r.admitted);
  expect(responses).toMatchObject([{heroSourceActionId:actionId,actorId:pet.ownerActorId,eventType:1,responseTag:10,sourceKey:expect.any(String)}]);
  const response=responses[0],starts=native.receipts.filter(r=>r.kind==='native-pet-skill-start');
  expect(starts).toMatchObject([{slot:1,skillId:501051,skillLevel:1,spCost:0,nativePetResponseId:response.id,timeMs:response.timeMs}]);
  expect(starts[0].energyBefore).toBe(starts[0].energyAfter);
  const stop=native.stops.find(r=>r.slot===1);
  expect(stop).toMatchObject({nativePetCastId:starts[0].nativePetCastId,eventType:6,termination:'natural-end',skillTags:[13]});
  expect(native.pendingProjectiles).toEqual([]);
  expect(native.projectiles.map(r=>[r.frameIndex,r.bulletId])).toEqual([[11,50105101],[20,50105101]]);
  expect(native.projectiles.every(r=>r.nativePetCastId===stop.nativePetCastId&&r.timeMs>response.timeMs&&r.timeMs<stop.timeMs)).toBe(true);
  const hits=ordinaryHits(report);
  expect(hits).toHaveLength(2);
  for(const projectile of native.projectiles){
    const hit=hits.find(row=>row.sourceIdentity.nativePetBulletInstanceId===projectile.nativePetBulletInstanceId);
    expect(hit).toMatchObject({actorId:pet.ownerActorId,actionId:null,sourceIdentity:{heroSourceActionId:actionId,skillId:501051,
      projectileOriginTimeMs:projectile.timeMs,attackerEntityId:`pet:${pet.ownerActorId}:${pet.petId}`,nativePetCastId:stop.nativePetCastId}});
    expect(hit.timeMs).toBeGreaterThan(projectile.timeMs);
    expect(hit.delta).toBeGreaterThan(0);
  }
  ordinaryCastProof.push({characterId,skillId,response,startedAtMs:starts[0].timeMs,stoppedAtMs:stop.timeMs,
    projectiles:native.projectiles,hits:hits.map(({timeMs,delta,sourceIdentity})=>({timeMs,delta,birthId:sourceIdentity.nativePetBulletInstanceId}))});
},45000);

it('settles both tracked ordinary hits after actual Pet projectile birth on a normal input',()=>{
  const characterId=101010,pet=petFor(characterId),actions=[normal('fireling-normal',characterId,0)];
  const source=loadSource(characterId);
  const run=attack=>simulateOrdinary(createCnCharacterPlanningInput({planning,baseline:{...baseline,attack},actions,
    teamSlots:[{characterId}],observationMs:8000},source),[pet]);
  const result=run(1000),report=createCnResultReport(result),highAttack=createCnResultReport(run(10000));
  const pets=report.nativePets;
  expect(pets.pendingProjectiles).toEqual([]);
  expect(pets.projectiles.map(row=>[row.frameIndex,row.timeMs])).toEqual([[11,260],[20,400]]);
  const hits=ordinaryHits(report);
  expect(hits.map(r=>r.timeMs)).toEqual([780,860]);
  expect(hits.map(r=>r.delta)).toEqual([1,1]);
  expect(hits.every(r=>r.delta>0&&r.actionId===null&&r.sourceIdentity.skillId===501051&&
    r.sourceIdentity.attackerEntityId===`pet:${pet.ownerActorId}:${pet.petId}`&&r.sourceIdentity.heroSourceActionId===actions[0].id)).toBe(true);
  expect(highAttack.totals.enemyHpDamage).toBeGreaterThan(report.totals.enemyHpDamage);
  expect(ordinaryHits(highAttack).map(r=>r.delta)).toEqual(hits.map(r=>r.delta));
  expect(report.deltas.some(r=>r.trackKey==='selfEnergyChange'&&r.sourceIdentity?.nativePetBulletInstanceId)).toBe(false);
  if(process.env.PROMILIA_CAPTURE_PET_PACKET_PROOF==='1'){
    const formulaLevel=ordinarySource.slots[1].levels[0].bindings[0];
    const snapshots=result.trace.cnCombat.threeValue.snapshots;
    const trace=hits.map(hit=>({hit,calculation:snapshots.find(row=>row.hitKey===hit.hitKey&&row.trackKey==='enemyHpDamage').runtimeCalculatorInvocation.output}));
    writeFileSync('work/cn-team-switch/pet-ordinary-packet-proof.json',JSON.stringify({panel:pets.instances[0],formulaLevel,trace},null,2)+'\n');
  }
},45000);

it('does not restart a running ordinary cast on the next real normal, and starts again after its stop',()=>{
  const characterId=101010,pet=petFor(characterId),actions=[normal('first',characterId,0),normal('while-active',characterId,1200),normal('after-stop',characterId,3500)];
  const report=runOrdinary(createCnCharacterPlanningInput({planning,baseline,actions,
    teamSlots:[{characterId}],observationMs:8000},loadSource(characterId)),[pet]);
  const pets=report.nativePets;
  expect(pets.receipts.filter(r=>r.kind==='native-pet-ordinary-response')).toMatchObject([
    {heroSourceActionId:'first',admitted:true},{heroSourceActionId:'while-active',admitted:false,reason:'pet-ordinary-skill-active'},
    {heroSourceActionId:'after-stop',admitted:true}]);
  expect(pets.stops.map(r=>r.termination)).toEqual(['natural-end','natural-end']);
  expect(pets.projectiles.map(r=>[r.heroSourceActionId,r.frameIndex])).toEqual([
    ['first',11],['first',20],['after-stop',11],['after-stop',20]]);
  expect(ordinaryHits(report)).toHaveLength(4);
  const start=pets.receipts.find(r=>r.kind==='native-pet-skill-start'&&r.heroSourceActionId==='after-stop');
  const prior=pets.hitRecovery.filter(r=>r.timeMs<start.timeMs&&r.applied>0).at(-1);
  expect(prior?.after).toBeGreaterThan(0);
  expect(start).toMatchObject({energyBefore:prior.after,energyAfter:prior.after});
},45000);

it('lets a received manual command stop the ordinary skill and preserves only the already emitted projectile',()=>{
  const characterId=101010,pet=petFor(characterId,100),actions=[normal('first',characterId,0)],timeMs=360;
  const report=runOrdinary(createCnCharacterPlanningInput({planning,baseline,actions,
    teamSlots:[{characterId}],observationMs:8000},loadSource(characterId)),[pet],[{id:'manual',ownerActorId:pet.ownerActorId,timeMs}]);
  const pets=report.nativePets,starts=pets.receipts.filter(r=>r.kind==='native-pet-skill-start');
  expect(pets.receipts).toContainEqual(expect.objectContaining({kind:'native-pet-command-receipt',id:'manual',timeMs,admitted:true}));
  expect(starts.map(r=>[r.slot,r.spCost])).toEqual([[1,0],[205,0],[206,100]]);
  expect(pets.stops[0]).toMatchObject({slot:1,timeMs,termination:'manual-command',nativePetCastId:starts[0].nativePetCastId});
  expect(pets.projectiles).toMatchObject([{frameIndex:11,bulletId:50105101,heroSourceActionId:'first',nativePetCastId:starts[0].nativePetCastId}]);
  expect(pets.projectiles[0].timeMs).toBeLessThan(timeMs);
  expect(ordinaryHits(report)).toMatchObject([{sourceIdentity:{nativePetCastId:starts[0].nativePetCastId}}]);
  expect(ordinaryHits(report)[0].timeMs).toBeGreaterThan(timeMs);
  expect(report.deltas.filter(r=>r.trackKey==='enemyHpDamage'&&r.sourceIdentity?.nativePetCommandId)).toMatchObject(
    Array.from({length:3},()=>({sourceIdentity:{nativePetCastId:starts[2].nativePetCastId,nativePetCommandId:'manual'}})));
},45000);

it('uses the actual foreground owner after a switch and lets the prior ordinary cast run independently',()=>{
  const yu=101010,han=101003,pet=petFor(yu),teammate=petFor(han),switchMs=780;
  const options={planning,baseline,teamSlots:[{characterId:yu},{characterId:han}],initialActorId:pet.ownerActorId,observationMs:8000,
    actions:[normal('before-switch',yu,0),createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:yu,targetCharacterId:han,startMs:switchMs}),
      normal('after-switch',han,4400)]};
  const report=runOrdinary(createCnTeamPlanningInput(options,[loadSource(yu),loadSource(han)]),[pet,teammate]);
  const pets=report.nativePets;
  expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch',accepted:true}));
  expect(pets.receipts.filter(r=>r.kind==='native-pet-ordinary-response'&&r.admitted)).toMatchObject([
    {heroSourceActionId:'before-switch',actorId:pet.ownerActorId},{heroSourceActionId:'after-switch',actorId:teammate.ownerActorId}]);
  expect(pets.stops[0]).toMatchObject({slot:1,termination:'natural-end',actorId:pet.ownerActorId});
  expect(pets.stops[0].timeMs).toBeGreaterThan(switchMs);
  expect(pets.fieldEvents).toContainEqual(expect.objectContaining({kind:'native-pet-exit-start',actorId:pet.ownerActorId,timeMs:switchMs}));
  expect(pets.fieldEvents.some(row=>row.kind==='native-pet-switch-ignored-during-ultimate')).toBe(false);
  const hits=ordinaryHits(report);
  expect(hits.filter(r=>r.actorId===pet.ownerActorId)).toHaveLength(2);
  expect(hits.filter(r=>r.actorId===teammate.ownerActorId)).toHaveLength(2);
  expect(hits.some(r=>r.actorId===pet.ownerActorId&&r.timeMs>switchMs)).toBe(true);
},45000);
