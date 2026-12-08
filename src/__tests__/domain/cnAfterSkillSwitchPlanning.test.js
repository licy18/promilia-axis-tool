import {it,expect} from 'vitest';
import summer from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
 sources=new Map([summer,han].map(raw=>[raw.bundle.hero.id,createImmutableRuntimeSource(raw,
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])])),
 loadout={...attributes,effects},base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
  maxHp:100000000,targetToughness:100000,nativeLoadout:1,soulessenceId:10094,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0};
const skill=(id,c,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+slot,startMs,...(slot===10?{chargeDurationMs:0}:{})}),
 swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
function options(stay){return {planning,observationMs:40000,teamSlots:[{characterId:109002},{characterId:101003}],baseline:base,
 baselinesByCharacter:{109002:base,101003:{...base,nativeLoadout:0,soulessenceId:null}},actions:stay?
  [skill('E',109002,12,0),skill('H',109002,10,5400),swap('out',109002,101003,6000),skill('Han-E',101003,12,9000),
   swap('back',101003,109002,15000),skill('H-return',109002,10,19000),skill('H-late',109002,10,30000)]:
  [skill('E',109002,12,0),swap('out',109002,101003,2300),skill('Han-E',101003,12,5000),swap('back',101003,109002,9000),
   skill('H',109002,10,12000),skill('H-late',109002,10,30000)]};}
async function run(o,data=loadout){const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id),loadLoadout:async()=>data}),
 result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:o});expect(result.ok,result.error).toBe(true);
 expect(result.report.pendingDamageActions).toEqual([]);return result.report;}
it('lets the real exit runtime stop a clipped main player and emit its AfterSkill before the owner returns',async()=>{
 const o=options(false),r=await run(o),life=r.mainSkillLifecycles.find(l=>l.actionId==='E'),exit=r.playerSwitchExits.exits[0],
  callback=r.effects.equipment.find(e=>e.actionId==='E'&&e.eventType===6);
 expect(exit).toMatchObject({timeMs:2300,canSwapAtSwitch:false,leftAtMs:2760});
 expect(life).toMatchObject({stoppedAtMs:2300,playerStopApplied:true,termination:'source-player-switch-stop',
  playerSwitchStop:{requestId:'out',timeMs:2300,reason:'switch-exit-idle-state'}});
 expect(callback).toMatchObject({timeMs:2300,passed:true,stoppedSkillId:10900212});
 expect(callback.sourceSequencePath.slice(0,life.stopSourceSequencePath.length)).toEqual(life.stopSourceSequencePath);
 expect(r.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED')).toMatchObject({timeMs:2300,stackAfter:1,
  sourceIdentity:{nativeAfterSkillEffectsEventId:callback.nativeAfterSkillEffectsEventId}});
 const zero=structuredClone(loadout);for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900660))
  for(const row of p.overrides.filter(r=>r.elementId===19006602))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
 const neutral=await run(o,zero);expect(r.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
 expect(r.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);expect(r.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
},90000);
it('settles a stopped ultimate on the shared queue and grants one property layer to each actual team member',async()=>{
 const o=options(false);
 o.baselinesByCharacter[109002]={...base,soulessenceId:10055};
 o.actions=[skill('E',109002,12,0),skill('Q',109002,13,6200),swap('out',109002,101003,15500),skill('Han-E',101003,12,19000)];
 const r=await run(o),stop=r.mainSkillLifecycles.find(l=>l.actionId==='Q'),
  callbacks=r.effects.equipment.filter(e=>e.skillEntryId===1900930&&e.eventType===6),
  receipt=callbacks.find(e=>e.passed);
 expect(callbacks.filter(e=>e.passed)).toHaveLength(1);
 expect(callbacks).toContainEqual(expect.objectContaining({actionId:'E',passed:false}));
 expect(receipt).toMatchObject({actionId:'Q',timeMs:stop.stoppedAtMs,stoppedSkillId:10900213,stoppedSkillSlot:4});
 const buffs=r.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.sourceIdentity.elementConfigId===19009302);
 expect(buffs.map(e=>e.targetId).sort()).toEqual(['actor-101003','actor-109002']);
 for(const buff of buffs){
  expect(buff).toMatchObject({timeMs:stop.stoppedAtMs,sourceIdentity:{nativeAfterSkillEffectsEventId:receipt.nativeAfterSkillEffectsEventId}});
  expect(buff.modifiers).toContainEqual(expect.objectContaining({attributeId:229,valueRaw:effects.gradeSkills
    .find(p=>p.skillEntryId===1900930&&p.level===1).rules[0].effects[0].modifiers[0].valueRaw}));
 }
},90000);
it('retains the executed heavy followup under swap and waits for the actual graph stop instead of ending it at the switch input',async()=>{
 const r=await run(options(true)),exit=r.playerSwitchExits.exits[0],life=r.mainSkillLifecycles.find(l=>l.skillId===10900241&&l.startedAtMs<6000),
  callback=r.effects.equipment.find(e=>e.actionId===life.actionId&&e.eventType===6);
 expect(exit).toMatchObject({timeMs:6000,canSwapAtSwitch:true,waitEndedAtMs:6140,leftAtMs:6600});
 expect(life).toMatchObject({stoppedAtMs:6600,playerStopApplied:true,termination:'source-player-switch-stop',
  playerSwitchStop:{timeMs:6600,reason:'hero-main-stop-skill-node'}});
 expect(callback).toMatchObject({timeMs:6600,stoppedSkillId:10900241,passed:false});
 expect(r.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED').map(e=>e.timeMs)).toEqual([5300]);
},90000);
