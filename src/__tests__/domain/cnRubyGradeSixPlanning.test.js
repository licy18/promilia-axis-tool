import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

it.each([3,4,6])('reports the incoming Ruby grade %s charge pool from her own slot with another first-slot hero',async grade=>{
 const current=createCurrentCnPlanning(),index=resolveCnPlanningSource(current).catalog;
 const options={planning:current,observationMs:70000,teamSlots:[{characterId:101003},{characterId:103002}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},actions:[
   createCnPlanningSwitchDraft({catalog:index,id:'incoming-ruby',actorCharacterId:101003,targetCharacterId:103002,startMs:0}),
   createCnPlanningActionDraft({catalog:index,id:'ruby-E',characterId:103002,skillId:10300212,startMs:6000}),
   createCnPlanningActionDraft({catalog:index,id:'ruby-E-again',characterId:103002,skillId:10300212,startMs:40000})]};
 const sources=new Map([[101003,han],[103002,source]]);
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const request={kind:'cn-planning',bossScope:true,options};
 const preview=await worker({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
 const result=await worker({...request,resultMode:'full'});expect(result.ok,result.error).toBe(true);
 const report=result.report,actual=report.actions.find(a=>a.id==='ruby-E');expect(actual.skillId).toBe(grade>=4?10300243:10300212);
 expect(report.gradeSkillReplacements).toEqual(grade>=4?['ruby-E','ruby-E-again'].map(actionId=>expect.objectContaining({actionId,actorId:'actor-103002',
  sourceSkillId:10300212,targetSkillId:10300243,chargeBefore:2,chargeAfter:1,maximum:2})):[]);
 expect(report.actionCompletions.find(c=>c.actionId==='ruby-E').missingHitKeys).toEqual([]);
 expect(report.pendingDamageActions).toEqual([]);
},60000);

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const rubyId='actor-103002',rubyAllyId='actor-101003',rubyPetId='pet:actor-101003:500005';
async function runRubySharedLayers({grade=4,zero=false,pet=true,solo=false}={}){
 const ruby=zero?{...source,objects:source.objects.map(o=>{
   if(o.data.fields.elementConfigId!==103002416)return o;
   const copy=structuredClone(o),f=copy.data.fields;
   f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })}:source;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
   grade:0,maxHp:1000000,targetToughness:100000,targetDefense:500};
 const members=new Map([[103002,ruby],...(solo?[]:[[101003,han],[101008,pepe]])]),
   receiver=solo?103002:101003,ownerActorId=`actor-${receiver}`;
 const options={planning,baseline:solo?{...baseline,grade}:baseline,observationMs:36000,teamSlots:[...members.keys()].map(characterId=>({characterId})),
   baselinesByCharacter:{103002:{...baseline,grade}},actions:[
     action('ruby-share-q',103002,10300213,0),
     ...(solo?[]:[createCnPlanningSwitchDraft({catalog,id:'ruby-share-switch',actorCharacterId:103002,targetCharacterId:101003,startMs:8000})]),
     ...(pet?[action('ruby-share-pet',receiver,receiver*100+16,10500)]:[]),
     action('ruby-share-active',receiver,receiver*100+1,13000),action('ruby-share-expired',receiver,receiver*100+1,26000)
   ],
   ...(pet?{petDeployments:[{ownerActorId,petId:500005,petLevel:1,initialSp:100}]}:{})};
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>members.get(id)});
 const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options});
 expect(result.ok,result.error).toBe(true);return result.report;
}
const sharedRubyRows=r=>r.effects.layers.filter(e=>[103002286,103002289,103002416].includes(e.elementId));
const rubyLayerApplications=(r,elementId)=>sharedRubyRows(r).filter(e=>e.elementId===elementId&&e.applied&&
 ['native-player-property-execution','native-property-layer-injection'].includes(e.kind));
function captureRubyLayers(r,name){
 if(!process.env.PROMILIA_CAPTURE_RUBY_SHARED_LAYERS)return;
 writeFileSync(`work/cn-team-switch/ruby-shared-layers-${name}.json`,JSON.stringify({
   rows:sharedRubyRows(r),deltas:r.deltas.filter(d=>d.actionId?.startsWith('ruby-share-')||d.sourceIdentity?.nativePetInstanceId),
   switches:r.teamSwitches?.requests??[],nativePets:r.nativePets,
   pending:r.pendingDamageActions,unhandled:r.unhandled.actionEffects,totals:r.totals,wholeRosterAccepted:false
 },null,2)+'\n');
}
it('copies all nine real Ruby damage stacks to the party and the other hero actual companion',async()=>{
 const r=await runRubySharedLayers(),zero=await runRubySharedLayers({zero:true});
 captureRubyLayers(r,'actual');captureRubyLayers(zero,'zero');
 const rows=rubyLayerApplications(r,103002416);
 for(const x of [r,zero])expect(x.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0].accepted).toBe(true);
 expect(rows.every(e=>e.layerCount===9&&e.valueRaw===200&&e.timeMs===1920&&e.lifetime.expiresAtMs===16920)).toBe(true);
 expect(rows.map(e=>e.targetEntityId)).toEqual([`cn-source-player:${rubyId}`,rubyId,rubyAllyId,'actor-101008',rubyPetId]);
 expect(rows.at(-1).teamProperty).toMatchObject({copiedToPet:true,copiedToHero:false,receivedFromActorId:rubyId});
 expect(rubyLayerApplications(r,103002289)).toEqual([expect.objectContaining({actorId:rubyId,layerCount:9,valueRaw:800})]);
 expect(sharedRubyRows(r).filter(e=>e.elementId===103002416&&e.kind==='native-element-expiry').map(e=>[e.timeMs,e.targetEntityId]).sort())
   .toEqual(rows.map(e=>[16920,e.targetEntityId]).sort());
 const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').map(d=>d.delta),
  signature=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.nativePetInstanceId===rubyPetId&&
    d.sourceIdentity.skillId===50000502);
 expect(hp(r,'ruby-share-active')).toEqual([59]);expect(hp(zero,'ruby-share-active')).toEqual([50]);
 expect(hp(r,'ruby-share-expired')).toEqual(hp(zero,'ruby-share-expired'));
 expect(signature(r).map(d=>d.delta)).toEqual([16,16,16]);expect(signature(zero).map(d=>d.delta)).toEqual([13,13,13]);
 expect(signature(r).map(d=>d.hitKey)).toEqual(signature(zero).map(d=>d.hitKey));
 expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
},90000);

it('shares only with present recipients and does not give Ruby damage stacks below grade four',async()=>{
 const r=await runRubySharedLayers({pet:false}),below=await runRubySharedLayers({grade:3,pet:false});
 captureRubyLayers(r,'no-pet');captureRubyLayers(below,'grade3');
 expect(r.pendingDamageActions).toEqual([]);expect(below.pendingDamageActions).toEqual([]);
 expect(rubyLayerApplications(r,103002416).map(e=>e.targetEntityId)).toEqual([`cn-source-player:${rubyId}`,rubyId,rubyAllyId,'actor-101008']);
 expect(rubyLayerApplications(below,103002416)).toEqual([]);
 expect(r.nativePets?.instances??[]).toEqual([]);
},90000);

it('keeps the same source and stack count in a single Hero reference with its actual companion',async()=>{
 const r=await runRubySharedLayers({solo:true});captureRubyLayers(r,'solo-pet');
 expect(r.pendingDamageActions).toEqual([]);
 const rows=rubyLayerApplications(r,103002416);
 expect(rows.map(e=>e.targetEntityId)).toEqual([`cn-source-player:${rubyId}`,rubyId,`pet:${rubyId}:500005`]);
 expect(rows.every(e=>e.layerCount===9&&e.valueRaw===200)).toBe(true);
 expect(r.deltas.filter(e=>e.trackKey==='enemyHpDamage'&&e.sourceIdentity?.nativePetInstanceId===`pet:${rubyId}:500005`&&
   e.sourceIdentity.skillId===50000502).map(e=>e.delta)).toEqual([16,16,16]);
},90000);

function run({grade=6,neutral=false,critical=true,partySwitch=false,donor=true}={}){
  const raw=neutral?structuredClone(source):source;
  if(neutral){const node=[...raw.objects,...raw.gradeSource.objects].find(o=>o.data.fields.elementConfigId===103002408);
    node.data.fields.formulaParams.fields.formulaParamValues[0]=0;node.data.fields.functionParams[0]=0;}
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:0,grade:0};
  const ids=!donor?[103002]:partySwitch?[101003,103002,101008]:[101003,103002];
  const follow=partySwitch?[
    createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:103002,targetCharacterId:101008,startMs:7000}),
    action('ally-in-buff',101008,10100801,10000),
    createCnPlanningSwitchDraft({catalog,id:'back-to-ruby',actorCharacterId:101008,targetCharacterId:103002,startMs:12000})]:[
    action('ruby-in-buff',103002,10300201,8000),action('ruby-next',103002,10300201,10000)];
  const options={planning,teamSlots:ids.map(characterId=>({characterId})),
    baseline,baselinesByCharacter:{101003:baseline,103002:{...baseline,grade,firstPassiveStartup:1}},observationMs:38000,
    actions:!donor?[action('solo-E',103002,10300212,0),action('solo-A',103002,10300201,5000),
      action('solo-A-next',103002,10300201,7000),action('solo-A-late',103002,10300201,20000)]:[
      action('gain-fire',101003,10100312,0),
      createCnPlanningSwitchDraft({catalog,id:'to-ruby',actorCharacterId:101003,targetCharacterId:103002,startMs:2000}),
      action('consume-fire',103002,10300212,4000),...follow,action('ruby-after-first-expiry',103002,10300201,15000),
      action('ruby-after-expiry',103002,10300201,24000)]};
  const input=applyCnBossReleaseScope(donor?createCnTeamPlanningInput(options,partySwitch?[han,raw,pepe]:[han,raw]):
    createCnCharacterPlanningInput(options,raw));
  if(critical){for(const actor of input.project.actors)actor.loadoutCriticalPolicy='native-random-sample';
    for(const context of Object.values(input.cnCombatContract.targetInjections.contextsByActor))
      Object.assign(context.damage,{criticalPolicy:'native-random-sample',criticalRandom:0});}
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it('triggers the actual grade-six self critical-damage property after real teammate fire acquisition and Ruby consumption',()=>{
  const actual=run(),neutral=run({neutral:true});
  const triggers=actual.effects.layers.filter(r=>r.kind==='native-owner-event-trigger'&&r.elementId===103002288);
  const properties=actual.effects.layers.filter(r=>r.kind==='native-property-layer-injection'&&r.elementId===103002408);
  writeFileSync('work/cn-team-switch/ruby6-first-current-source-proof.json',JSON.stringify({totals:actual.totals,neutralTotals:neutral.totals,
    pending:actual.pendingDamageActions,unhandled:actual.unhandled.actionEffects,marks:actual.effects.commonMarks,
    markHits:actual.effects.commonMarkHits,triggerLayers:triggers,
    properties,hp:actual.deltas.filter(r=>r.trackKey==='enemyHpDamage'),neutralHp:neutral.deltas.filter(r=>r.trackKey==='enemyHpDamage'),
    wholeCharacterAccepted:actual.wholeCharacterAccepted},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)===actual).toBe(true);expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-ruby',accepted:true}));
  expect(triggers.filter(r=>r.passed).map(r=>[r.timeMs,r.damageElementId])).toEqual([[3100,196],[4620,196]]);
  expect(actual.effects.commonMarkHits.filter(r=>r.kind==='consumed').map(r=>[r.timeMs,r.element]))
    .toEqual([[3100,'fire'],[4620,'fire']]);
  expect(properties).toContainEqual(expect.objectContaining({targetEntityId:'actor-103002',attributeId:8,valueRaw:3000,applied:true}));
  expect(properties.map(r=>[r.timeMs,r.layerCount,r.combineType,r.lifetime.expiresAtMs])).toEqual([[3100,1,3,15100],[4620,1,3,16620]]);
  const hp=(report,id)=>report.deltas.filter(r=>r.trackKey==='enemyHpDamage'&&r.actionId===id).reduce((s,r)=>s+r.delta,0);
  expect(hp(actual,'ruby-in-buff')).toBeGreaterThan(hp(neutral,'ruby-in-buff'));
  expect(hp(actual,'ruby-after-first-expiry')).toBeGreaterThan(hp(neutral,'ruby-after-first-expiry'));
  expect(hp(actual,'ruby-after-expiry')).toBe(hp(neutral,'ruby-after-expiry'));
  for(const hit of actual.deltas.filter(r=>r.trackKey==='enemyHpDamage'&&r.timeMs<=3100))
    expect(hit.delta).toBe(neutral.deltas.find(other=>other.hitKey===hit.hitKey&&other.trackKey===hit.trackKey).delta);
  expect(actual.deltas.filter(r=>r.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(r=>r.trackKey!=='enemyHpDamage'));
  expect(actual.passiveStartup.some(r=>r.skillId===10300262)).toBe(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
},60000);

it.each([0,5])('does not apply the sixth-chord effect at grade %i despite the same real fire consumption',grade=>{
  const actual=run({grade}),neutral=run({grade,neutral:true});
  expect(actual.effects.commonMarkHits.some(r=>r.kind==='consumed')).toBe(true);
  expect(actual.effects.layers.some(r=>r.elementId===103002408&&r.applied)).toBe(false);
  expect(actual.totals).toEqual(neutral.totals);expect(actual.pendingDamageActions).toEqual([]);
},60000);

it('retains the non-critical Workbench reference while still recording both self-property refreshes',()=>{
  const actual=run({critical:false}),neutral=run({critical:false,neutral:true});
  expect(actual.effects.layers.filter(r=>r.kind==='native-property-layer-injection'&&r.elementId===103002408)).toHaveLength(2);
  expect(actual.totals).toEqual(neutral.totals);expect(actual.deltas).toEqual(neutral.deltas);
},60000);

it('does not fabricate a qualifying damage event when no teammate has actually acquired fire',()=>{
  const actual=run({donor:false});
  expect(actual.effects.commonMarkHits.some(r=>r.kind==='consumed')).toBe(false);
  expect(actual.effects.layers.some(r=>r.kind==='native-owner-event-trigger'&&r.elementId===103002288&&r.passed)).toBe(false);
  expect(actual.effects.layers.some(r=>r.elementId===103002408&&r.applied)).toBe(false);
  expect(actual.pendingDamageActions).toEqual([]);
},60000);

it('keeps the self property on Ruby across a real third-member switch and does not grant it to the foreground ally',()=>{
  const actual=run({partySwitch:true}),neutral=run({partySwitch:true,neutral:true});
  const hp=(report,id)=>report.deltas.filter(r=>r.trackKey==='enemyHpDamage'&&r.actionId===id).reduce((s,r)=>s+r.delta,0);
  expect(actual.teamSwitches.requests.filter(r=>r.accepted).map(r=>r.id)).toEqual(['to-ruby','to-pepe','back-to-ruby']);
  expect(actual.effects.layers.filter(r=>r.kind==='native-property-layer-injection'&&r.elementId===103002408).map(r=>r.targetEntityId))
    .toEqual(['actor-103002','actor-103002']);
  expect(hp(actual,'ally-in-buff')).toBe(hp(neutral,'ally-in-buff'));
  expect(hp(actual,'ruby-after-first-expiry')).toBeGreaterThan(hp(neutral,'ruby-after-first-expiry'));
  expect(hp(actual,'ruby-after-expiry')).toBe(hp(neutral,'ruby-after-expiry'));
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/ruby6-third-member-switch-proof.json',JSON.stringify({totals:actual.totals,neutralTotals:neutral.totals,
    switches:actual.teamSwitches.requests,properties:actual.effects.layers.filter(r=>r.elementId===103002408),
    hp:actual.deltas.filter(r=>r.trackKey==='enemyHpDamage'),neutralHp:neutral.deltas.filter(r=>r.trackKey==='enemyHpDamage'),
    wholeCharacterAccepted:actual.wholeCharacterAccepted},null,2)+'\n');
},60000);
