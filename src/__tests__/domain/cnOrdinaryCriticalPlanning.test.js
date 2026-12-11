import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import lulu from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE,CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createDeterministicCriticalRandomSource} from '../../simulation/runtime/criticalRandomSource';
import {calculateCnDamage} from '../../simulation/mechanics/cnCombatCalculations';

const loadout={...attributes,effects},planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const options=()=>({planning,teamSlots:[{characterId:103002}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,
 ordinaryCritical:1,ordinaryCriticalSeed:12345,firstPassiveStartup:1,initialEnergy:100},
 actions:[createCnPlanningActionDraft({catalog,id:'ruby-E',characterId:103002,skillId:10300212,startMs:0})]});
const sources=[ruby,sif,lulu],runtime=(data=loadout)=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(s=>s.bundle.hero.id===id),loadLoadout:async()=>data});
const save=()=>{};
function muteCriticalProperty(data,profiles,attributeId){
 const refs=new Set(profiles.flatMap(p=>p.nativeCriticalProperties.elementSources).map(r=>`${r.assetPath}|${r.localId}`)),
  leaves=data.effects.nativeElementDefinitions.filter(o=>refs.has(o.key)&&o.data.fields.attributeID?.rawValue===attributeId);
 expect(leaves.length).toBeGreaterThan(0);
 for(const leaf of leaves){
   leaf.data.fields.formulaParams.fields.formulaParamValues[0]=0;
   for(const p of profiles)for(const row of p.overrides.filter(o=>o.elementId===leaf.data.fields.elementConfigId))
     row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0');
 }
}
// Select branch-covering test input from the real hit identity using the same
// sampler. Production never searches seeds or substitutes a forced outcome.
const criticalFixtureSeed=hit=>Array.from({length:1000},(_,seed)=>seed).find(seed=>
 createDeterministicCriticalRandomSource({seed:`${seed}|${hit.hitKey}`}).nextInt(10000)<hit.chanceRaw);
it('requires source cultivation and an explicit valid seed for ordinary native sample mode',()=>{
 const value=options();value.baseline.nativePanel=0;
 expect(inspectCnPlanningCalculation(value).issues.join(' ')).toContain('普通暴击');
 value.baseline.nativePanel=1;value.baseline.ordinaryCriticalSeed=-1;
 expect(inspectCnPlanningCalculation(value).issues.join(' ')).toContain('种子');
});
it('carries the native critical mode to the real actor even when no equipment is selected',()=>{
 const value=options(),input=createCnCharacterPlanningInput(value,ruby);
 expect(input.project.actors[0].loadoutCriticalPolicy).toBe('native-random-sample');
 expect(input.project.actors[0].ordinaryCriticalSeed).toBe(12345);
 expect(value.baseline.nativeLoadout).toBe(0);
});
it('returns real per-hit decisions and reproduces them from saved semantic options',async()=>{
 const value=options(),worker=runtime(),result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
 expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
 expect(result.report.ordinaryCriticalHits.length).toBeGreaterThan(0);
 for(const h of result.report.ordinaryCriticalHits){expect(h.seed).toBe(12345);expect(h.randomRaw).toBeGreaterThanOrEqual(0);
  expect(h.randomRaw).toBeLessThan(10000);expect(h.critical).toBe(h.randomRaw<h.chanceRaw);expect(h.clientRandomObserved).toBe(false);}
 const restored=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:JSON.parse(JSON.stringify(value))});
 expect(restored.ok,restored.error).toBe(true);expect(restored.report.ordinaryCriticalHits).toEqual(result.report.ordinaryCriticalHits);
 expect(restored.report.deltas).toEqual(result.report.deltas);
},30000);
it('admits the actual before-critical set only after its automatic event path is implemented',async()=>{
 const value=options();Object.assign(value.baseline,{nativeLoadout:1,nativeEquipment:[1461711,1461811,1461911,1462211].map(id=>({id,level:0,quality:0,grade:0}))});
 expect(inspectCnPlanningCalculation({...value,loadoutCatalog:loadout}).issues).toEqual([]);
 const result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(result.ok,result.error).toBe(true);
 expect(result.report.ordinaryCriticalHits.length).toBeGreaterThan(0);
 const hits=result.report.ordinaryCriticalHits,crits=hits.filter(h=>h.critical),events=result.report.effects.equipment.filter(e=>e.eventType===25&&e.passed);
 expect(crits).toHaveLength(2);expect(events.map(e=>e.hitKey)).toEqual(crits.map(h=>h.hitKey));
 const grants=result.report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.nativeBeforeCriticalEventId&&e.type!=='EFFECT_EXPIRED');
 expect(grants.map(e=>e.sourceIdentity.nativeBeforeCriticalEventId)).toEqual(events.map(e=>e.nativeBeforeCriticalEventId));
 expect(crits.map(h=>h.criticalDamageAfterEvent)).toEqual([1.5349884033203125,1.5699920654296875]);
 expect(hits.every(h=>h.actorId==='actor-103002'&&h.event25Dispatched===h.critical)).toBe(true);
 const neutral=structuredClone(loadout);muteCriticalProperty(neutral,neutral.effects.sets.filter(s=>s.setId===9),8);
 const other=await runtime(neutral)({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(other.ok,other.error).toBe(true);
 const hp=(r,key)=>r.deltas.find(d=>d.hitKey===key&&d.trackKey==='enemyHpDamage').delta;
 for(const hit of hits)expect(hp(result.report,hit.hitKey)-hp(other.report,hit.hitKey)).toBe(hit.critical?4*(crits.indexOf(hit)+1):0);
 expect(other.report.ordinaryCriticalHits.map(h=>[h.hitKey,h.timeMs,h.randomRaw,h.critical])).toEqual(hits.map(h=>[h.hitKey,h.timeMs,h.randomRaw,h.critical]));
 expect(other.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(result.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 save('ordinary-critical-set9-observation',{
  ordinaryCriticalHits:result.report.ordinaryCriticalHits,equipment:result.report.effects.equipment,
  lifecycle:result.report.effects.loadoutLifecycle,snapshots:result.report.effects.independentAttributeSnapshots,
   deltas:result.report.deltas,neutralDeltas:other.report.deltas,pending:result.report.pendingDamageActions});
},30000);
it('keeps the actual Hero critical property through a normal switch and expires it on that owner only',async()=>{
 const value=options();
 Object.assign(value.baseline,{nativeLoadout:1,nativeEquipment:[1461711,1461811,1461911,1462211].map(id=>({id,level:0,quality:0,grade:0}))});
 value.teamSlots.push({characterId:108002});
 value.baselinesByCharacter={103002:value.baseline,108002:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1}};
 value.observationMs=26000;
 value.actions.push(createCnPlanningSwitchDraft({catalog,id:'ruby-to-lulu',actorCharacterId:103002,targetCharacterId:108002,startMs:5000}),
   createCnPlanningActionDraft({catalog,id:'lulu-E',characterId:108002,skillId:10800212,startMs:8000}));
 const result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
 expect(result.ok,result.error).toBe(true);const report=result.report;
 expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'ruby-to-lulu',accepted:true,targetActorId:'actor-108002'}));
 expect(report.deltas.some(d=>d.actorId==='actor-108002'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
 const life=report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('199999097'));
 expect(life.some(e=>e.type==='EFFECT_APPLIED'&&e.timeMs<5000)).toBe(true);
 expect(life.every(e=>e.targetId==='actor-103002'&&e.sourceIdentity.nativeSourceClearFlags===66)).toBe(true);
 expect(life.filter(e=>e.type==='EFFECT_REMOVED')).toEqual([]);
 expect(life.find(e=>e.type==='EFFECT_EXPIRED').timeMs).toBeGreaterThan(10000);
},90000);
it.each([[107001,10700112],[108002,10800213]])('samples actual summon attacker attributes for %i without sending Item critical hooks to its Hero',async(characterId,skillId)=>{
 const value=options();value.teamSlots=[{characterId}];value.actions=[createCnPlanningActionDraft({catalog,id:`summon-${characterId}`,characterId,skillId,startMs:0})];
 Object.assign(value.baseline,{nativeLoadout:1,nativeEquipment:[1461711,1461811,1461911,1462211].map(id=>({id,level:0,quality:0,grade:0}))});
 if(characterId===107001){
  const chain=await runtime()({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...value,normalChain:{characterId,startMs:3000,
   ids:Array.from({length:sif.roster.characters.find(h=>h.characterId===characterId).normalChain.maxInputs},(_,i)=>'sif-normal-'+i)}}});
  expect(chain.ok,chain.error).toBe(true);value.actions.push(...chain.report.normalChainPlan.actions);
 }
 let result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(result.ok,result.error).toBe(true);
 if(characterId===107001){
  value.baseline.ordinaryCriticalSeed=criticalFixtureSeed(result.report.ordinaryCriticalHits.find(h=>h.receiverEntityId===`actor-${characterId}`&&h.hitKey.startsWith('sif-normal-0:')));
  result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(result.ok,result.error).toBe(true);
 }
 save(`ordinary-critical-summon-${characterId}`,{hits:result.report.ordinaryCriticalHits,
   items:result.report.summonedItems,enemies:result.report.nativeEnemies,equipment:result.report.effects.equipment,pending:result.report.pendingDamageActions});
 expect(result.report.pendingDamageActions).toEqual([]);
 const itemHits=result.report.ordinaryCriticalHits.filter(h=>h.receiverEntityId!==`actor-${characterId}`);
 expect(itemHits.length).toBeGreaterThan(0);
 expect(itemHits.filter(h=>h.critical).length).toBeGreaterThan(0);
 expect(itemHits.every(h=>h.event25Dispatched===false)).toBe(true);
 if(characterId===107001){
  const ownerCrits=result.report.ordinaryCriticalHits.filter(h=>h.receiverEntityId===`actor-${characterId}`&&h.critical);
  expect(ownerCrits.length).toBeGreaterThan(0);
  expect(result.report.effects.equipment.some(e=>e.eventType===25&&e.passed)).toBe(true);
  expect(itemHits.some(h=>h.timeMs>ownerCrits[0].timeMs&&h.critical)).toBe(true);
  expect(itemHits.every(h=>h.criticalDamageBeforeEvent===1.5&&h.criticalDamageAfterEvent===1.5)).toBe(true);
 }
},90000);
it('keeps the current base formula frozen while critical-trigger ATK affects subsequent hits',async()=>{
 const value=options();value.actions=[];Object.assign(value.baseline,{nativeLoadout:1,
  nativeEquipment:[1461711,1461811,1462011,1462311].map(id=>({id,level:0,quality:0,grade:[1462011,1462311].includes(id)?4:0}))});
 const chain=await runtime()({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...value,normalChain:{characterId:103002,startMs:0,
  ids:Array.from({length:ruby.roster.characters.find(h=>h.characterId===103002).normalChain.maxInputs},(_,i)=>'trait-normal-'+i)}}});
 expect(chain.ok,chain.error).toBe(true);value.actions=chain.report.normalChainPlan.actions;
 const fixture=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(fixture.ok,fixture.error).toBe(true);
 value.baseline.ordinaryCriticalSeed=criticalFixtureSeed(fixture.report.ordinaryCriticalHits.find(h=>h.receiverEntityId==='actor-103002'));
 const reports=[];
 for(const muted of [null,1,8]){
  const data=structuredClone(loadout);
   if(muted!=null)muteCriticalProperty(data,data.effects.gradeSkills.filter(p=>p.skillEntryId===1025),muted);
  const result=await runtime(data)({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});expect(result.ok,result.error).toBe(true);reports.push(result.report);
 }
 const [actual,noAtk,noCritDamage]=reports,event=actual.effects.equipment.find(e=>e.eventType===25&&e.skillId===19991012&&e.passed);
 expect(event).toBeTruthy();
 const hp=(r,key)=>r.deltas.find(d=>d.hitKey===key&&d.trackKey==='enemyHpDamage').delta;
 expect(hp(actual,event.hitKey)).toBe(hp(noAtk,event.hitKey));
 expect(hp(actual,event.hitKey)).toBeGreaterThan(hp(noCritDamage,event.hitKey));
 expect(actual.deltas.some(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>event.timeMs&&d.delta>hp(noAtk,d.hitKey))).toBe(true);
 expect(actual.ordinaryCriticalHits.map(h=>[h.hitKey,h.critical])).toEqual(noAtk.ordinaryCriticalHits.map(h=>[h.hitKey,h.critical]));
 save('ordinary-critical-trait1025-proof',{options:value,event,
   actual:actual.deltas,noAtk:noAtk.deltas,noCritDamage:noCritDamage.deltas,hits:actual.ordinaryCriticalHits,lifecycle:actual.effects.loadoutLifecycle});
},90000);

it('exports CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL=2 while preserving default 0 for omitted baseline, and evaluates expected-critical bounds natively',()=>{
 expect(CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL).toBe(2);
 expect(CN_PLANNING_REFERENCE_BASELINE.ordinaryCritical).toBe(0);
 const base={mode:'normal',baseDamage:1000,attackerLevel:50,targetDefense:0,mastery:0,critical:false,criticalPolicy:'expected-critical-reference',criticalChance:0.5,criticalDamage:1.5};
 expect(calculateCnDamage(base).value).toBeCloseTo(1250,4);
 expect(calculateCnDamage({...base,criticalChance:0}).value).toBeCloseTo(1000,4);
 expect(calculateCnDamage({...base,criticalChance:1.35,criticalDamage:2.0}).value).toBeCloseTo(2000,4);
 expect(calculateCnDamage({...base,criticalChance:-0.2,criticalDamage:2.0}).value).toBeCloseTo(1000,4);
 expect(calculateCnDamage({...base,criticalChance:0.8,criticalDamage:0.8}).value).toBeCloseTo(1000,4);
 expect(calculateCnDamage({...base,critical:true,criticalChance:0.1,criticalDamage:1.8}).value).toBeCloseTo(1800,4);
 expect(calculateCnDamage({...base,mode:'real',criticalChance:1,criticalDamage:2}).value).toBeCloseTo(1000,4);
 expect(calculateCnDamage({...base,mode:'overlimit',masteryCriticalChance:0,criticalRandom:1,criticalChance:1,criticalDamage:2}).value).toBeCloseTo(1000,4);
});

it('evaluates ordinaryCritical=2 end-to-end in worker without requiring a seed and returns exact nonCriticalReference',async()=>{
 const expOpts=options();
 expOpts.baseline.ordinaryCritical=2;
 delete expOpts.baseline.ordinaryCriticalSeed;
 expect(inspectCnPlanningCalculation(expOpts).issues).toEqual([]);
 const input=createCnCharacterPlanningInput(expOpts,ruby);
 expect(input.project.actors[0].loadoutCriticalPolicy).toBe('expected-critical-reference');

 const nonCritOpts=options();
 nonCritOpts.baseline.ordinaryCritical=0;
 const worker=runtime();
 const [expRes,nonCritRes]=await Promise.all([
   worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:expOpts}),
   worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:nonCritOpts}),
 ]);
 expect(expRes.ok,expRes.error).toBe(true);
 expect(nonCritRes.ok,nonCritRes.error).toBe(true);
 expect(expRes.report.ordinaryCriticalHits.length).toBeGreaterThan(0);
 for(const h of expRes.report.ordinaryCriticalHits){
   expect(h.policy).toBe('expected-critical-reference');
   expect(h.expectedMultiplier).toBeGreaterThan(1);
 }
 expect(expRes.report.totals.enemyHpDamage).toBeGreaterThan(nonCritRes.report.totals.enemyHpDamage);
 expect(expRes.report.nonCriticalReference).toEqual(nonCritRes.report.nonCriticalReference);
 expect(expRes.report.nonCriticalReference.total).toBe(nonCritRes.report.totals.enemyHpDamage);
 expect(expRes.report.nonCriticalReference.curve.at(-1).cumulativeDamage).toBe(nonCritRes.report.totals.enemyHpDamage);
 expect(expRes.report.damageAttribution.critMode).toBe('expected');
 expect(expRes.report.damageAttribution.conservation).toEqual({
   providerSum:expRes.report.totals.enemyHpDamage,
   total:expRes.report.totals.enemyHpDamage,
   ok:true,
 });
},60000);
