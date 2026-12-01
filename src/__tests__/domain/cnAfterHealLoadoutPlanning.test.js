import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import lulu from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import kata from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,loadout={...attributes,effects};
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,nativeLoadout:1,
 soulessenceId:10132,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0};
const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),
 swap=(id,from,to,time)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs:time});
const worker=(data=loadout,changed=null)=>createCnPlanningWorkerRuntime({loadLoadout:async()=>data,
 loadCharacterSource:async id=>changed?.bundle.hero.id===id?changed:[aeniss,lulu,xiaoyu,misa,lan,kata].find(s=>s.bundle.hero.id===id)});
const zeroHealModifier=(data,elementId)=>{
 const f=data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===elementId).data.fields;
 f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
 for(const profile of data.effects.gradeSkills)for(const row of profile.overrides)
  if(row.elementId===elementId)row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/g,(_,prefix)=>`${prefix}1#0`);
};
it.each([44,100])('applies the real heal-target soul after admitted healing at %i percent HP, including capped healing',async hp=>{
 const options={planning,teamSlots:[{characterId:112002}],baseline:{...baseline,actorInitialHpPercent:hp},actions:[skill('E',112002,11200212,0)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const r=result.report,heals=r.effects.actorHealing,events=r.effects.equipment.filter(e=>e.eventType===44&&e.passed),
  applied=r.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('19004303'));
 writeFileSync(`work/cn-team-switch/after-heal-aeniss-${hp}-proof.json`,JSON.stringify({heals,events,lifecycle:r.effects.loadoutLifecycle,
  cultivation:r.cultivationAttributes},null,2)+'\n');
 expect(heals).toHaveLength(1);expect(events).toHaveLength(1);expect(applied).toHaveLength(1);
 expect(applied[0]).toMatchObject({timeMs:heals[0].timeMs,actorId:'actor-112002',targetId:'actor-112002',appliedToCalculators:true});
 expect(applied[0].modifiers).toContainEqual(expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:750}));
 expect(applied[0].sourceIdentity.nativeDurationMs).toBe(8000);
 if(hp===100){expect(heals[0].appliedHealing).toBe(0);expect(heals[0].beforeHp).toBe(heals[0].afterHp);
  // MyFloat MaxHP can be fractional; the native float subtraction preserves
  // a small residual in the diagnostic overheal, while applied HP is zero.
  expect(heals[0].overHeal).toBeCloseTo(heals[0].generated,2);}
},30000);
it('keeps the Item healer owner distinct from the new foreground recipient across a real switch',async()=>{
 const options={planning,teamSlots:[{characterId:108002},{characterId:101010}],baseline,baselinesByCharacter:{101010:{...baseline,nativeLoadout:0}},actions:[
  skill('lulu-A',108002,10800201,0),swap('to-target',108002,101010,6000),skill('target-E',101010,10101012,14000)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const r=result.report,heals=r.effects.actorHealing.filter(h=>h.actorId==='actor-101010'),applied=r.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19004303'));
 writeFileSync('work/cn-team-switch/after-heal-item-party-proof.json',JSON.stringify({allHeals:r.effects.actorHealing,heals,applied,
  events:r.effects.equipment.filter(e=>e.eventType===44)},null,2)+'\n');
 expect(heals.length).toBeGreaterThan(0);
 for(const h of heals)expect(applied.some(e=>e.timeMs===h.timeMs&&e.targetId==='actor-101010'&&e.actorId==='actor-108002')).toBe(true);
 for(const event of r.effects.equipment.filter(e=>e.eventType===44&&e.passed))expect(r.effects.actorHealing.some(h=>
  h.hitKey===event.hitKey&&h.actorId===event.receiverEntityId&&h.sourceActorId===event.actorId)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);
},60000);
it.each([[11200212,false],[11200213,true]])('uses the actual healing SkillInfo for conditional soul on skill %i',async(skillId,expected)=>{
 const options={planning,teamSlots:[{characterId:112002}],baseline:{...baseline,soulessenceId:10175},actions:[skill('cast',112002,skillId,0)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const r=result.report,events=r.effects.equipment.filter(e=>e.eventType===44&&e.skillId===1900140);
 expect(r.effects.actorHealing.length).toBeGreaterThan(0);expect(events.length).toBeGreaterThan(0);
 expect(events.every(e=>e.healingSkillId===skillId&&e.skillTags.includes(expected?4:3)&&e.passed===expected)).toBe(true);
 expect(r.effects.loadoutLifecycle.some(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('19001402'))).toBe(expected);
 writeFileSync(`work/cn-team-switch/after-heal-skill-${skillId}-proof.json`,JSON.stringify({events,heals:r.effects.actorHealing,lifecycle:r.effects.loadoutLifecycle},null,2)+'\n');
},60000);
it('keeps the recovery ball ownSkillId on both the Player execution and the capped Hero pickup',async()=>{
 const options={planning,teamSlots:[{characterId:107002}],baseline:{...baseline,soulessenceId:10175},actions:[0,240,1800].map((t,i)=>skill(`A${i}`,107002,10700201,t))};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const r=result.report,heals=r.effects.actorHealing,events=r.effects.equipment.filter(e=>e.eventType===44&&e.skillId===1900140);
 const heroEvents=events.filter(event=>event.healingReceiverKind==='hero');
 const playerEvents=events.filter(event=>event.healingReceiverKind==='player');
 expect(heals).toHaveLength(3);
 expect(heroEvents.map(event=>event.hitKey)).toEqual(heals.map(heal=>heal.hitKey));
 expect(playerEvents.map(event=>event.timeMs)).toEqual(heals.map(heal=>heal.timeMs));
 expect(events).toHaveLength(heroEvents.length+playerEvents.length);
 expect(events.every(e=>e.skillTags.includes(1)&&!e.passed&&e.healingSkillId>0)).toBe(true);
 expect(r.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19001402'))).toEqual([]);
 writeFileSync('work/cn-team-switch/after-heal-recovery-proof.json',JSON.stringify({heals,events,items:r.recoveryItems},null,2)+'\n');
},60000);
it('applies the real heal target buff to a friendly Coffin instance instead of either Hero owner',async()=>{
 const bare={...baseline,nativeLoadout:0,grade:0},options={planning,observationMs:49000,teamSlots:[{characterId:101014},{characterId:108002},{characterId:107002}],
  baseline:bare,baselinesByCharacter:{108002:{...baseline,grade:6}},actions:[skill('lan-E',101014,10101412,0),swap('to-lulu',101014,108002,6000),
   skill('lulu-A',108002,10800201,9000),swap('to-misa',108002,107002,12000)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const r=result.report,item=r.summonedItems.find(i=>i.unitId===480141),applied=r.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19004303')&&e.targetId===item?.instanceId);
 expect(item).toBeTruthy();expect(applied.some(e=>e.type==='EFFECT_APPLIED'&&e.actorId==='actor-108002')).toBe(true);
 expect(applied.some(e=>e.type==='EFFECT_REMOVED'&&e.timeMs===item.releasedAtMs)).toBe(true);
 expect(applied.some(e=>e.timeMs>item.releasedAtMs)).toBe(false);
 expect(r.effects.equipment.some(e=>e.eventType===44&&e.receiverEntityId===item.instanceId&&e.passed)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/after-heal-coffin-proof.json',JSON.stringify({item,applied,events:r.effects.equipment.filter(e=>e.eventType===44),deltas:r.deltas},null,2)+'\n');
},90000);
it('does not infer healing from a support profession or from property changes',async()=>{
 const options={planning,teamSlots:[{characterId:108005}],baseline,actions:[skill('E',108005,10800512,0)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 expect(result.report.effects.actorHealing).toEqual([]);expect(result.report.effects.equipment.filter(e=>e.eventType===44)).toEqual([]);
 expect(result.report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19004303'))).toEqual([]);
},30000);
it('does not dispatch an equipment callback when the actual heal probability rejects execution',async()=>{
 const changed=structuredClone(aeniss),element=changed.objects.find(o=>o.data.fields.elementConfigId===112002099),f=element.data.fields;
 f.formulaParams.fields.formulaParamValues[6]=0;f.functionParams[6]=0;
 const options={planning,teamSlots:[{characterId:112002}],baseline,actions:[skill('E',112002,11200212,0)]};
 const result=await worker(loadout,changed)({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 expect(result.report.effects.actorHealing).toEqual([]);expect(result.report.effects.equipment.filter(e=>e.eventType===44)).toEqual([]);
 expect(result.report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19004303'))).toEqual([]);
},30000);
it('checks the healing Item skill rather than the Hero action for a conditional soul',async()=>{
 const options={planning,teamSlots:[{characterId:108002},{characterId:101010}],baseline:{...baseline,soulessenceId:10175},
  baselinesByCharacter:{101010:{...baseline,nativeLoadout:0}},actions:[skill('lulu-A',108002,10800201,0),swap('to-target',108002,101010,6000),skill('target-E',101010,10101012,14000)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const events=result.report.effects.equipment.filter(e=>e.eventType===44&&e.skillId===1900140);
 expect(events).toHaveLength(7);expect(events.every(e=>e.healingSkillId===48006601&&e.skillTags.join('|')==='0'&&!e.passed)).toBe(true);
 expect(result.report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19001402'))).toEqual([]);
},60000);
it('changes only later recipient damage, keeps capped healing intact, and loses the benefit after the real expiry',async()=>{
 const options={planning,observationMs:60000,teamSlots:[{characterId:108002},{characterId:101010}],baseline,
  baselinesByCharacter:{101010:{...baseline,nativeLoadout:0}},actions:[skill('lulu-A',108002,10800201,0),swap('to-target',108002,101010,6000),
   skill('target-E',101010,10101012,14000),skill('late-E',101010,10101012,30020)]};
 const neutral=structuredClone(loadout);zeroHealModifier(neutral,19004303);
 const actual=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options}),zero=await worker(neutral)({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const a=actual.report,z=zero.report,hp=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId===id).reduce((n,d)=>n+d.delta,0);
 expect(hp(a,'target-E')).toBeGreaterThan(hp(z,'target-E'));expect(hp(a,'late-E')).toBe(hp(z,'late-E'));expect(hp(a,'lulu-A')).toBe(hp(z,'lulu-A'));
 expect(a.effects.actorHealing).toEqual(z.effects.actorHealing);expect(a.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 expect(a.deltas.map(d=>[d.hitKey,d.actionId,d.timeMs,d.trackKey])).toEqual(z.deltas.map(d=>[d.hitKey,d.actionId,d.timeMs,d.trackKey]));
 writeFileSync('work/cn-team-switch/after-heal-party-causal-proof.json',JSON.stringify({options,actual:a.deltas,neutral:z.deltas,heals:a.effects.actorHealing,
  lifecycle:a.effects.loadoutLifecycle,wholeCharacterAccepted:false},null,2)+'\n');
},120000);
for(const [soulId,skillId,elementId]of [[10132,11200212,19004303],[10175,11200213,19001402]])
for(const [grade,valueRaw]of [[0,750],[1,937],[2,1125],[3,1312],[4,1500]])
it(`binds source soul ${soulId} copy grade ${grade} to the actual triggered value`,async()=>{
 const options={planning,teamSlots:[{characterId:112002}],baseline:{...baseline,soulessenceId:soulId,soulessenceGrade:grade},actions:[skill('cast',112002,skillId,0)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const entries=result.report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes(`ast_${elementId}.asset`));
 expect(entries.length).toBeGreaterThan(0);expect(entries.every(e=>e.sourceIdentity.skillLevel===grade+1&&e.modifiers.some(m=>m.attributeId===1&&m.valueRaw===valueRaw))).toBe(true);
 expect(result.report.pendingDamageActions).toEqual([]);
},60000);
it('settles targeted Coffin attack buffs without changing earlier or same-frame damage and clears only that instance',async()=>{
 const bare={...baseline,nativeLoadout:0,grade:0},options={planning,observationMs:49000,teamSlots:[{characterId:101014},{characterId:108002},{characterId:107002}],
  baseline:bare,baselinesByCharacter:{108002:{...baseline,grade:6}},actions:[skill('lan-E',101014,10101412,0),swap('to-lulu',101014,108002,6000),
   skill('lulu-A',108002,10800201,9000),swap('to-misa',108002,107002,12000)]};
 const neutral=structuredClone(loadout);zeroHealModifier(neutral,19004303);
 const a=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options}),z=await worker(neutral)({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(a.ok,a.error).toBe(true);expect(z.ok,z.error).toBe(true);
 const item=a.report.summonedItems.find(i=>i.unitId===480141),hits=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.startsWith(item.instanceId+':')),
  first=a.report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.targetId===item.instanceId&&e.effectId.includes('19004303'));
 const ah=hits(a.report),zh=hits(z.report);expect(ah.map(h=>[h.hitKey,h.timeMs])).toEqual(zh.map(h=>[h.hitKey,h.timeMs]));
 expect(ah.filter(h=>h.timeMs<=first.timeMs)).toEqual(zh.filter(h=>h.timeMs<=first.timeMs));
 expect(ah.some((h,i)=>h.timeMs>first.timeMs&&h.delta>zh[i].delta)).toBe(true);
 expect(a.report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_REMOVED'&&e.timeMs===item.releasedAtMs&&e.targetId==='actor-107002')).toEqual([]);
 expect(a.report.effects.actorHealing).toEqual(z.report.effects.actorHealing);
 expect(a.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(z.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 writeFileSync('work/cn-team-switch/after-heal-coffin-causal-proof.json',JSON.stringify({item,first,actual:ah,neutral:zh,lifecycle:a.report.effects.loadoutLifecycle},null,2)+'\n');
},180000);
it('feeds the conditional Q heal buff into a later E while preserving the real healing and resource output',async()=>{
 const options={planning,teamSlots:[{characterId:112002}],baseline:{...baseline,soulessenceId:10175},actions:[skill('Q',112002,11200213,0),skill('E',112002,11200212,10000)]},
  neutral=structuredClone(loadout);
 zeroHealModifier(neutral,19001402);
 const a=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options}),z=await worker(neutral)({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(a.ok,a.error).toBe(true);expect(z.ok,z.error).toBe(true);
 const hp=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId===id).reduce((n,d)=>n+d.delta,0);
 expect(hp(a.report,'E')).toBeGreaterThan(hp(z.report,'E'));expect(a.report.effects.actorHealing).toEqual(z.report.effects.actorHealing);
 expect(a.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(z.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 writeFileSync('work/cn-team-switch/after-heal-Q-causal-proof.json',JSON.stringify({options,actual:a.report.deltas,neutral:z.report.deltas,
  events:a.report.effects.equipment.filter(e=>e.eventType===44)},null,2)+'\n');
},90000);
it.each([[10132,11200212],[10175,11200213]])('keeps the high-cultivation chord-six soul %i reference on the same source chain',async(soulId,skillId)=>{
 const rank=cultivation.tables.talent_rank.find(r=>r.heroId===112002&&r.rank===12),options={planning,teamSlots:[{characterId:112002}],
  baseline:{...baseline,soulessenceId:soulId,soulessenceGrade:4,characterLevel:100,talentRank:12,grade:6,skillLevel:2,
   talentRunes:rank.rankBreakthroughItem.split('|').map(Number)},actions:[skill('cast',112002,skillId,0)]};
 const result=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 expect(result.report.effects.equipment.some(e=>e.eventType===44&&e.passed)).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
 expect(result.report.passiveStartup.every(p=>p.secondPassive==='uniformly-unwired')).toBe(true);
},90000);
it('keeps a healed native Enemy instance as the attack buff recipient and numerical consumer',async()=>{
 const bare={...baseline,nativeLoadout:0,grade:0},options={planning,observationMs:49000,teamSlots:[{characterId:108002},{characterId:107002}],baseline:bare,
  baselinesByCharacter:{108002:{...baseline,grade:6}},actions:[skill('lulu-Q',108002,10800213,0),skill('lulu-A',108002,10800201,9000),swap('to-misa',108002,107002,12000)]};
 const neutral=structuredClone(loadout);zeroHealModifier(neutral,19004303);
 const actual=await worker()({kind:'cn-planning',resultMode:'full',bossScope:true,options}),zero=await worker(neutral)({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const r=actual.report,events=r.effects.equipment.filter(e=>e.eventType===44&&e.healingReceiverKind==='enemy'&&e.passed);
 expect(events.length).toBeGreaterThan(0);const id=events[0].receiverEntityId;
 expect(events.every(e=>e.receiverEntityId===id&&e.actorId==='actor-108002')).toBe(true);
 const hp=report=>report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.startsWith(id+':')).reduce((n,d)=>n+d.delta,0);
 expect(hp(r)).toBeGreaterThan(hp(zero.report));expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(zero.report.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 writeFileSync('work/cn-team-switch/after-heal-native-enemy-proof.json',JSON.stringify({options,id,events,actual:r.deltas,neutral:zero.report.deltas,
  lifecycle:r.effects.loadoutLifecycle.filter(e=>e.targetId===id)},null,2)+'\n');
},120000);
it('uses current loadout definitions after equipment is added and removed in an existing runtime',async()=>{
 const frozen=createImmutableRuntimeSource(aeniss,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,
  s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]),runtime=createCnPlanningWorkerRuntime({loadLoadout:async()=>loadout,loadCharacterSource:async()=>frozen});
 const options={planning,teamSlots:[{characterId:112002}],baseline,actions:[skill('E',112002,11200212,0)]},bare={...options,baseline:{...baseline,nativeLoadout:0}};
 const manual={...bare,baseline:{...bare.baseline,nativePanel:0}};
 const reference=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:manual});expect(reference.ok,reference.error).toBe(true);
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:bare});expect(preview.ok,preview.error).toBe(true);
 const equipped=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(equipped.ok,equipped.error).toBe(true);
 expect(equipped.report.effects.equipment.some(e=>e.eventType===44&&e.passed)).toBe(true);
 const removed=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:bare});expect(removed.ok,removed.error).toBe(true);
 expect(removed.report.effects.loadoutLifecycle).toEqual([]);
 const referenceAgain=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:manual});expect(referenceAgain.ok,referenceAgain.error).toBe(true);
 const restored=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(restored.ok,restored.error).toBe(true);
 expect(restored.report.deltas).toEqual(equipped.report.deltas);expect(restored.report.effects.loadoutLifecycle).toEqual(equipped.report.effects.loadoutLifecycle);
},60000);
