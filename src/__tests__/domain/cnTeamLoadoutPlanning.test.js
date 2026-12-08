import {it,expect} from 'vitest';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import kata from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

const loadout={...attributes,effects},planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const sources=[kata,xiaoyu,aeniss,ruby,sif].map(raw=>createImmutableRuntimeSource(raw,
 v=>[v.bundle,v.programs,v.objects,v.formulas,v.bulletGraph,v.sourceTables,v.roster,v.summonSource,v.actionPresentations,v.gradeSource,v.runtimeElementDependencies]));
const gear=ids=>ids.map(id=>({id,level:0,quality:0,grade:0}));
const outputGear=gear([1370111,1370211,1370311,1370411]),supportGear=gear([1371711,1371811,1371911,1372011]);
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,nativeEquipment:outputGear};
const skill=(characterId,skillId,startMs,id)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const swap=(actorCharacterId,targetCharacterId,startMs,id)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
function options(third=false){return {planning,teamSlots:[108005,101010,...(third?[112002]:[])].map(characterId=>({characterId})),
 initialActorId:'actor-108005',baseline,actions:[skill(108005,10800513,0,'kata-Q'),swap(108005,101010,6000,'to-xiaoyu'),
  skill(101010,10101012,10000,'xiaoyu-E'),...(third?[swap(101010,112002,14000,'to-aeniss'),skill(112002,11200212,18000,'aeniss-E')]:[])]};}
function runtime(){return createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(s=>s.bundle.hero.id===id),loadLoadout:async()=>loadout});}
const run=async value=>{const result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
 expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);return result.report;};

it('preserves every shared loadout table row instead of folding unrelated entries and levels by skillId',()=>{
 const input=createCnTeamPlanningInput(options(),sources,loadout);
 expect(input.gameData.nativeLoadoutCatalog.tables).toEqual(attributes.tables);
 expect(input.gameData.nativeLoadoutCatalog.effects.gradeSkills).toEqual(effects.gradeSkills);
 expect(input.project.actors.map(a=>a.loadout.nativeEquipment)).toEqual([outputGear,outputGear]);
});
it('settles equipped two-hero actions while transferring the one actual Player shield on switch',async()=>{
 const report=await run(options()),original=report.actorShields['actor-108005'].history.find(h=>h.operation==='grant'),
  transferred=report.actorShields['actor-101010'].history.find(h=>h.operation==='grant');
 expect(original.after[0].remaining).toBeGreaterThan(0);
 expect(transferred).toMatchObject({timeMs:6000,after:[{remaining:original.after[0].remaining}]});
 expect(report.sourcePlayer.elements.filter(e=>e.elementId===108005160&&e.count===1)).toHaveLength(1);
 expect(report.cultivationAttributes.every(a=>a.loadout.complete&&a.loadout.equipment.items.length===4)).toBe(true);
},30000);
it('keeps three equipped heroes, a shared shield and the independent Player receive listener in one canonical settlement',async()=>{
 const report=await run(options(true));expect(report.cultivationAttributes).toHaveLength(3);
 const aenissShield=report.actorShields['actor-112002'].history.find(h=>h.operation==='grant');
 expect(aenissShield.timeMs).toBe(14000);expect(aenissShield.after[0].remaining).toBeGreaterThan(0);
 expect(report.playerReceiveListeners).toHaveLength(1);
 expect(report.playerReceiveListeners[0]).toMatchObject({actorId:'actor-112002',timeMs:14020,eventType:4,executionDeferred:true});
 expect(report.playerReceiveListeners[0].playerId).toBe(report.playerReceiveListeners[0].targetEntityId);
 expect(report.playerReceiveListeners[0].playerId).not.toBe('actor-112002');
 expect(report.effects.layers.some(e=>e.kind==='native-owner-receive-damage-trigger')).toBe(false);
},30000);
it('retains two actual levels of the same soul skill and applies each casting owner own modifiers',async()=>{
 const value={planning,teamSlots:[{characterId:101010},{characterId:103002}],initialActorId:'actor-101010',baseline,
  baselinesByCharacter:Object.fromEntries([[101010,0],[103002,4]].map(([id,soulessenceGrade])=>[id,{...baseline,
   soulessenceId:10121,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade}])),
  actions:[skill(101010,10101012,0,'xiaoyu-E'),swap(101010,103002,6000,'to-ruby'),skill(103002,10300212,10000,'ruby-E')]};
 const report=await run(value),actors=report.cultivationAttributes;
 expect(actors.map(a=>a.loadout.soulessence.selection.grade)).toEqual([0,4]);
 const casts=report.effects.equipment.filter(e=>e.skillId===1900580&&e.eventType===5&&e.passed);
 expect(casts).toHaveLength(2);
 expect(new Set(casts.map(e=>e.actorId))).toEqual(new Set(['actor-101010','actor-103002']));
 const applications=report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('ast_19005806.asset'));
 expect(applications).toHaveLength(2);
 for(const e of applications)expect(e.sourceIdentity.nativeBeforeSkillEffectsEventId)
  .toBe(casts.find(cast=>cast.actorId===e.targetId)?.nativeBeforeSkillEffectsEventId);
 expect(casts.every(e=>typeof e.nativeBeforeSkillEffectsEventId==='string')).toBe(true);
 expect(new Set(applications.map(e=>e.targetId))).toEqual(new Set(['actor-101010','actor-103002']));
 expect(applications.filter(e=>e.targetId==='actor-101010').some(e=>e.modifiers.some(m=>m.attributeId===53&&m.valueRaw===600))).toBe(true);
 expect(applications.filter(e=>e.targetId==='actor-103002').some(e=>e.modifiers.some(m=>m.attributeId===53&&m.valueRaw===1200))).toBe(true);
},30000);
it('applies the actual support four-piece to both party members before the receiving hero damage',async()=>{
 const value=options();value.actions[0]=skill(108005,10800512,0,'kata-E');
 value.baselinesByCharacter={108005:{...baseline,nativeEquipment:supportGear},101010:baseline};
 const report=await run(value),buffs=report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId?.includes('199999109'));
 expect(buffs).toHaveLength(2);
 expect(new Set(buffs.map(e=>e.targetId))).toEqual(new Set(['actor-108005','actor-101010']));
 expect(buffs.every(e=>e.actorId==='actor-108005'&&e.appliedToCalculators)).toBe(true);
 const receipt=report.effects.equipment.find(e=>e.setId===11&&e.passed);
 expect(receipt).toMatchObject({actionId:'kata-E',eventType:5,timeMs:0});
 for(const buff of buffs){
  expect(buff.sourceIdentity.nativeBeforeSkillEffectsEventId).toBe(receipt.nativeBeforeSkillEffectsEventId);
  expect(buff.modifiers.map(m=>[m.attributeId,m.valueRaw])).toEqual(Array.from({length:10},(_,i)=>[51+i,1400]));
 }
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,sources,loadout));
 const settled=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 const snapshot=settled.trace.cnCombat.threeValue.snapshots.find(s=>s.actionId==='xiaoyu-E'&&s.trackKey==='enemyHpDamage');
 const trace=snapshot.runtimeCalculatorInvocation.output.calculationTrace;
 expect(trace.find(t=>t.name==='element').value/trace.find(t=>t.name==='unified-defense').value).toBeCloseTo(1.14,5);
},30000);
it('requires the actual team switch lifecycle for equipped multi-hero settlement',()=>{
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options(),sources,loadout));
 delete input.cnCombatContract.automaticLoadoutElements.switchEventPolicy;
 expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('switch effects require the executed player-switch lifecycle');
});
for(const [name,selections,eventType]of [['before',outputGear,1],['after',[
 {id:1372411,grade:3},{id:1466711,grade:0},{id:1466811,grade:0},{id:1370311,grade:3},{id:1371611,grade:3}
].map(g=>({...g,level:0,quality:0})),2]])it(`settles the equipped Sif elf ${name}-damage callback with the actual summon skill tags`,()=>{
 const value={planning,teamSlots:[{characterId:108005},{characterId:107001}],initialActorId:'actor-108005',baseline,
  baselinesByCharacter:{107001:{...baseline,nativeEquipment:selections}},
  actions:[skill(108005,10800512,0,'kata-E'),swap(108005,107001,6000,'to-sif'),skill(107001,10700112,10000,'sif-E')]};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,sources,loadout));
 const settled=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 const hp=settled.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
 expect(hp.length).toBeGreaterThan(2);
 const elf=settled.trace.cnCombat.cnEquipmentEvents.filter(e=>e.actionId===null&&e.damageSkillId!=null);
 expect(elf.some(e=>e.eventType===eventType)).toBe(true);
 expect(elf.length).toBeGreaterThan(2);
 expect(elf.every(e=>e.actorId==='actor-107001'&&e.skillTags.join('|')==='0'&&
  sif.summonSource.skills.some(s=>s.skillId===e.damageSkillId))).toBe(true);
 if(eventType===2){expect(elf.some(e=>e.eventType===2&&e.skillId===19991001&&e.passed)).toBe(true);
   const panel=settled.compilation.scenario.actors.find(a=>a.characterId===107001).cnCultivationAttributes.loadout;
   expect(panel.equipment.mergedSkillEntries.find(e=>e.skillEntryId===1001).level).toBe(10);}
},30000);
