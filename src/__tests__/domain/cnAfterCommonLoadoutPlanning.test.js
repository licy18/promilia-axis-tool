import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import fixture from '../../../fixtures/client-intake/cn-after-common-souls-2451868.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import roster from '../../data/cnPlayablePlanningRoster.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
 data={...attributes,effects},
 legacy={...data,effects:{...effects,gradeSkills:effects.gradeSkills.map(p=>p.nativeSkillProperties?
   fixture.planningProfiles.find(f=>f.skillEntryId===p.skillEntryId&&f.level===p.level)??p:p)}},
 draft=(id,c,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+slot,startMs,
  ...(slot===10?{chargeDurationMs:0}:{})}),
 swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs}),
 worker=d=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>[ruby,han].find(s=>s.bundle.hero.id===id),loadLoadout:async()=>d}),
 track=(r,key)=>r.deltas.filter(d=>d.trackKey===key).map(d=>[d.hitKey,d.timeMs,d.delta]);
async function prepare(entry,grade=0,{offField=false,heroGrade=0,firstPassive=true}={}){
 const soul=entry===1900220?10149:entry===1900240?10154:10155,wearer=entry===1900220?101003:103002,
  base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,ordinaryCritical:1,ordinaryCriticalSeed:12345,
   firstPassiveStartup:firstPassive?1:0,nativeLoadout:0,initialEnergy:100,maxHp:100000000,targetToughness:100000,grade:0},
  equipped={...base,grade:heroGrade,nativeLoadout:1,soulessenceId:soul,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade},
  options={planning,observationMs:60000,teamSlots:[{characterId:101003},{characterId:103002}],baseline:base,
   baselinesByCharacter:{101003:wearer===101003?equipped:base,103002:wearer===103002?equipped:base},
   actions:offField?[swap('off-to-ruby',101003,103002,1000),draft('Ruby-E',103002,12,5000)]:[
    draft('Han-E',101003,12,0),swap('to-ruby',101003,103002,5000)]},runtime=worker(data),normalIds=[];
 // A future Q changes ammo/heat for the late batch. Plan every public chain
 // against the complete existing axis, including that already scheduled Q.
 if(!offField)options.actions.push(draft('Ruby-Q',103002,13,18000));
 for(const [prefix,startMs]of (offField?[]:[['early',9000],['late',30000]])){
  const count=roster.characters.find(c=>c.characterId===103002).normalChain.maxInputs,ids=Array.from({length:count},(_,i)=>`${prefix}-A${i+1}`),
   response=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...options,normalChain:{characterId:103002,startMs,ids}}});
  expect(response.ok,response.error).toBe(true);const chain=response.report.normalChainPlan.actions;
  expect(chain.length).toBeGreaterThan(0);expect(chain.length).toBeLessThanOrEqual(count);
  expect(response.report.normalChainPlan.actions[0].generationBatch.variantCount).toBe(chain.length);
  options.actions.push(...chain);normalIds.push(...chain.map(a=>a.id));
 }
 return {options,normalIds,wearer};
}
async function simulate(options,loadout=data,verifyTimeline=true){
 const runtime=worker(loadout);
 if(verifyTimeline){
  const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  expect(timeline.ok,timeline.error).toBe(true);
 }
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
 expect(full.report.pendingDamageActions).toEqual([]);return full.report;
}
function neutral(entry,{property=true,consume=true}={}){
 const value=structuredClone(data);
 for(const p of value.effects.gradeSkills.filter(p=>p.skillId===entry)){
   if(property&&(p.nativeAfterGetEffects||p.nativeSkillProperties)){
    const leaves=new Set(p.rules.flatMap(r=>r.effects.map(e=>e.elementId)));
    for(const row of p.overrides.filter(r=>leaves.has(r.elementId)))
      row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0');
   }
   else if(property)for(const r of p.rules)for(const e of r.effects)for(const m of e.modifiers??[])m.valueRaw=0;
  if(consume&&p.nativeAccumulatedConsume)for(const r of p.overrides.filter(r=>r.elementId===19002406))
   r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
 }return value;
}
function save(name,value){if(process.env.PROMILIA_CAPTURE_AFTER_GET_PROOFS==='1')
 writeFileSync(`work/cn-team-switch/after-common-${name}-proof.json.gz`,gzipSync(JSON.stringify(value)));}
function checkNormals(report,ids){
 for(const id of ids){const c=report.actionCompletions.find(c=>c.actionId===id);expect(c,id).toBeDefined();
  expect(c.missingHitKeys,id).toEqual([]);expect(['natural-end','complete-follow-through']).toContain(c.status);}
}
function verifySharedStop({actual,reference,entry,elementId,level,expectedValue}){
 const callbacks=actual.effects.equipment.filter(e=>e.skillId===entry&&e.eventType===6&&e.passed),
  applications=actual.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.applied&&e.elementId===elementId);
 expect(callbacks.length).toBeGreaterThan(0);
 expect(applications).toHaveLength(callbacks.length);
 expect(new Set(callbacks.map(e=>e.actionId)).size).toBe(callbacks.length);
 for(const e of callbacks){
  const stop=actual.mainSkillLifecycles.find(s=>s.actionId===e.actionId);
  expect(e).toMatchObject({timeMs:stop.stoppedAtMs,stoppedSkillId:stop.skillId,nativeAfterSkillEffectsEventId:expect.any(String),
    sourcePolicy:'source-skill-property-graph-reference'});
  expect(applications).toContainEqual(expect.objectContaining({actionId:e.actionId,timeMs:e.timeMs,valueRaw:expectedValue}));
 }
 const lifetime=report=>report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===elementId).map(e=>
   [e.type,e.timeMs,e.targetId,e.sourceIdentity.elementLifetime?.sourceDurationMs]);
 expect(lifetime(actual)).toEqual(lifetime(reference));
 for(const key of ['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'])expect(track(actual,key)).toEqual(track(reference,key));
 expect(actual.effects.commonMarks).toEqual(reference.effects.commonMarks);
 const report=actual.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===elementId&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
 expect(report).toHaveLength(callbacks.length);
 expect(report.every(e=>e.sourceIdentity.skillLevel===level&&e.sourceIdentity.nativeAfterSkillEffectsEventId)).toBe(true);
}
it('applies Flight from the controlled Han fire copy, preserves shared inventory, and changes actual later overlimit damage',async()=>{
 const {options,normalIds}=await prepare(1900220),actual=await simulate(options),zero=await simulate(options,neutral(1900220));
 save('flight',{options,normalIds,actual,zero});checkNormals(actual,normalIds);
 const callbacks=actual.effects.equipment.filter(e=>e.skillId===1900220&&e.passed);
 expect(callbacks.length).toBeGreaterThan(0);expect(callbacks.every(e=>e.actorId==='actor-101003'&&e.holderOnField&&e.holderAlive&&e.elementId===150)).toBe(true);
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(zero.totals.enemyHpDamage);
 for(const key of ['enemyToughnessDamage','selfEnergyChange'])expect(track(actual,key)).toEqual(track(zero,key));
 expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
},180000);
it('does not proc Flight when its living wearer only receives a background fire copy',async()=>{
 const {options}=await prepare(1900220,0,{offField:true}),actual=await simulate(options),zero=await simulate(options,neutral(1900220));
 save('flight-off-field',{options,actual,zero});expect(actual.effects.equipment.filter(e=>e.skillId===1900220&&e.passed)).toEqual([]);
 expect(actual.effects.equipment.some(e=>e.skillId===1900220&&e.holderOnField===false&&e.elementId===150)).toBe(true);
 expect(actual.totals).toEqual(zero.totals);
},180000);
it('runs both Moon roots together and consumes real shared fire before applying its owned critical property',async()=>{
 const {options,normalIds}=await prepare(1900240),actual=await simulate(options),
  zero=await simulate(options,neutral(1900240,{consume:false}),false),reference=await simulate(options,legacy,false);
 verifySharedStop({actual,reference,entry:1900240,elementId:19002402,level:1,expectedValue:850});
 save('moon',{options,normalIds,actual,zero});checkNormals(actual,normalIds);
 const stops=actual.effects.equipment.filter(e=>e.skillId===1900240&&e.eventType===6&&e.passed),
  consume=actual.effects.layers.filter(e=>e.kind==='native-accumulated-consume'&&e.elementId===19002408&&e.triggered),
  critical=actual.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillId===1900240&&e.sourceIdentity?.elementConfigId===19002406);
 expect(stops.length).toBeGreaterThan(0);expect(consume.length).toBeGreaterThan(0);expect(critical.length).toBeGreaterThan(0);
 expect(consume.every(e=>e.element==='fire'&&e.controlledActorId==='actor-103002')).toBe(true);
 expect(critical.some(e=>e.sourceIdentity.skillLevel===1&&e.sourceIdentity.overrideRowIds.includes(200046)&&e.sourceIdentity.causedByConsumptionId)).toBe(true);
 expect(critical).toEqual(zero.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===19002406));
 expect(actual.activeLoadoutEffects.find(e=>e.effectId.includes('ast_19002408.asset'))).toMatchObject({permanent:true,expiresAtMs:null});
 const normalBuff=actual.effects.loadoutLifecycle.filter(e=>e.effectId.includes('ast_19002402.asset'));
 expect(normalBuff.length).toBeGreaterThan(0);expect(normalBuff.every(e=>e.sourceIdentity.elementLifetime?.sourceDurationMs===5000&&
  e.sourceIdentity.elementLifetime.policy==='source-unscaled-grid-reference')).toBe(true);
 expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
 for(const key of ['enemyToughnessDamage','selfEnergyChange'])expect(track(actual,key)).toEqual(track(zero,key));
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(zero.totals.enemyHpDamage);
},180000);
it('applies Mischief from complete native normal chains and changes fire HP without changing weakness, SP, or hit completeness',async()=>{
 const {options,normalIds}=await prepare(1900250,4),actual=await simulate(options),
  zero=await simulate(options,neutral(1900250),false),reference=await simulate(options,legacy,false);
 verifySharedStop({actual,reference,entry:1900250,elementId:19002502,level:5,expectedValue:700});
 save('mischief',{options,normalIds,actual,zero});checkNormals(actual,normalIds);
 expect(actual.effects.equipment.some(e=>e.skillId===1900250&&e.eventType===6&&e.passed)).toBe(true);
 const normalBuff=actual.effects.loadoutLifecycle.filter(e=>e.effectId.includes('ast_19002502.asset'));
 expect(normalBuff.length).toBeGreaterThan(0);expect(normalBuff.every(e=>e.sourceIdentity.elementLifetime?.sourceDurationMs===5000&&
  e.sourceIdentity.elementLifetime.policy==='source-unscaled-grid-reference')).toBe(true);
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(zero.totals.enemyHpDamage);
 for(const key of ['enemyToughnessDamage','selfEnergyChange'])expect(track(actual,key)).toEqual(track(zero,key));
 expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
},180000);
