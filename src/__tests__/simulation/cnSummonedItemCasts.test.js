import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import kungfu from '../../../fixtures/client-intake/cn-kungfu-soul-2451868.json';
import {compileCnSummonedItemCasts} from '../../simulation/compiler/compileCnSummonedItemCasts';
import {compileCnIndependentAttributeSnapshots} from '../../simulation/mechanics/cnIndependentAttributeSnapshots';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {bindCnSkillDamagePacket} from '../../simulation/mechanics/cnSkillLevels';

const node=source.objects.find(object=>object.data.fields.elementConfigId===101003180);
function input(times=[0],durationMs=10000){
  return {scenario:{actions:[{id:'normal4',actorId:'a',skillId:10100304,skillLevel:1}],time:{fps:60,durationMs}},
    binding:{policy:'preloaded-common-item-cast-reference',source:source.summonSource},objects:[node],
    bulletEvents:times.map((timeMs,index)=>({id:`birth:${index}`,actorId:'a',actionId:'normal4',skillId:10100304,
      timeMs,sourceSequencePath:[index,2,index],ownElements:[{type:node.source.type,sourceKey:node.key,elementId:101003180}]}))};
}
it('validates a real firework child without starting the owner equipped passives in the source-only preflight',()=>{
 const snapshot=source.sourceSnapshotId,summon=source.objects.find(o=>o.data.fields.elementConfigId===101003103),
  resolvedEffects=[{skillId:1900530,skillEntryId:1900530,level:1,profile:kungfu.profiles[0]}],
  current={scenario:{sourceSnapshot:{id:snapshot},actors:[{id:'a',characterId:101003,
    nativeOwnedSkills:{complete:true,levels:{10100310:1}},cnCultivationAttributes:{attributes:[],loadout:{resolvedEffects}}}],
    actions:[{id:'H',actorId:'a',skillId:10100310,skillLevel:1,startMs:0,endMs:10000}],time:{fps:60,durationMs:10000}},
   binding:{policy:'preloaded-common-item-cast-reference',controlPolicy:'single-controlled-hero-no-external-allies-reference',source:source.summonSource,
    ownerSkillCatalog:source.bundle},objects:source.objects,
   simpleCommonMarks:{policy:'source-admitted-before-first-decay-reference',initialFireCount:0},
   nativeBinding:{objects:source.objects,formulas:source.formulas,simpleCommonAcquisition:true,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
   bulletEvents:[{id:'firework',actorId:'a',actionId:'H',skillId:10100310,timeMs:100,sourceSequencePath:[5,2],
    ownElements:[{type:summon.source.type,sourceKey:summon.key,elementId:101003103}]}]},
  result=compileCnSummonedItemCasts(current);
 expect(result.requests).toHaveLength(1);expect(result.requests[0].unitId).toBe(480124);
 expect(result.events.some(e=>e.targetAdmitted)).toBe(true);
 expect(current.scenario.actors[0].cnCultivationAttributes.loadout.resolvedEffects).toBe(resolvedEffects);
 expect(resolvedEffects).toHaveLength(1);
});

it('holds the actual four-hit Item player and its summon lifetime in their separate native time domains',()=>{
  const current=input(),worldTimeScale={localDeltaAt:timeMs=>timeMs<=2000?0:Math.fround(.02),
    entityScaleAt:({timeMs,campType,entityType})=>campType===2&&entityType===6&&timeMs<=2000?0:1};
  current.nativeBinding={nativeLayerState:{updateClock:{worldTimeScale}}};
  const result=compileCnSummonedItemCasts(current),hits=result.events.filter(event=>event.targetAdmitted);
  expect(hits).toHaveLength(4);expect(hits.every(hit=>hit.timeMs>2000)).toBe(true);
  expect(result.requests[0].destroyedAtMs).toBeGreaterThan(4400);
  expect(result.requests[0].playerStopped).toBe(true);
});

it('executes four actual item hits after the source main action and captures its original skill level',()=>{
  const result=compileCnSummonedItemCasts(input());
  expect(result.events.filter(event=>event.targetAdmitted)).toHaveLength(4);
  // Source frames 4/25/34/43 use the 60 fps skill clock sampled every 20 ms.
  expect(result.events.filter(event=>event.targetAdmitted).map(event=>event.timeMs)).toEqual([80,420,580,720]);
  expect(result.events.every(event=>event.actionId==='normal4'&&event.skillId===48005901)).toBe(true);
  expect(result.requests[0]).toMatchObject({skillLevel:1,sourceSkillId:10100304,unitId:480059,playerStopped:true,
    expiresAtMs:2500,hostPhaseObserved:false,observationIncomplete:false});
  const event=result.events.find(event=>event.targetAdmitted),ref=event.targetElements[0],damage=source.summonSource.objects.find(object=>object.key===ref.sourceKey);
  const formula=source.formulas.find(formula=>(formula.nativeProgram??formula).id===damage.data.fields.formulaParams.fields.function_2);
  const packet={actorId:'a',actionId:'normal4',sourceIdentity:{asset:damage.source.assetPath,localId:damage.source.localId,
    skillId:48005901,summonedItemInstanceId:event.summonedItemInstanceId},damage:{useNativeSkillLevel:true,nativeFormula:formula.nativeProgram??formula}};
  const catalog={...source.bundle,skills:[...source.bundle.skills,...source.summonSource.skills]};
  const binding={catalog,ownedByActor:{a:{complete:true,levels:{10100301:12}}},instanceOwnedById:{
    [event.summonedItemInstanceId]:{actorId:'a',skillId:48005901,owned:{complete:true,levels:{48005901:1}}}}};
  expect(bindCnSkillDamagePacket(packet,binding).sourceIdentity.skillLevel).toBe(1);
  delete binding.instanceOwnedById;
  expect(()=>bindCnSkillDamagePacket(packet,binding)).toThrow('executed instance state');
});

it('enforces the real five-instance source-skill cap and cancels only the oldest remaining output',()=>{
  const result=compileCnSummonedItemCasts(input([0,20,40,60,80,100]));
  expect(result.requests).toHaveLength(6);
  expect(result.requests[0]).toMatchObject({destroyedAtMs:100,destructionReason:'source-capacity',counterId:10100304,capacity:5,
    finalFrame:4,playerStopped:false,playerStoppedAtMs:null});
  expect(result.events.filter(event=>event.summonedItemInstanceId===result.requests[0].instanceId).map(event=>event.timeMs)).toEqual([80]);
  expect(result.events.filter(event=>event.targetAdmitted&&event.summonedItemInstanceId===result.requests[5].instanceId)).toHaveLength(4);
  expect(new Set(result.events.map(event=>Object.values(event.recoveryIdsBySource)[0])).size).toBe(6);
  expect(new Set(result.events.map(event=>event.id)).size).toBe(result.events.length);
});

it('keeps fine-tuned input times rather than requiring item births on a 20 ms grid',()=>{
  const result=compileCnSummonedItemCasts(input([17]));
  expect(result.events.filter(event=>event.targetAdmitted).map(event=>event.timeMs)).toEqual([97,437,597,737]);
  expect(result.events.every(event=>event.sourceSequencePath.every(Number.isSafeInteger))).toBe(true);
});

it('distinguishes source lifetime destruction from an observation window that is too short',()=>{
  const short=input([0],100),observed=compileCnSummonedItemCasts(short);
  expect(observed.events.filter(event=>event.targetAdmitted)).toHaveLength(1);expect(observed.requests[0].observationIncomplete).toBe(true);
  const expired=input();expired.objects=[structuredClone(node)];expired.objects[0].data.fields.summonLifeTime=60;
  const result=compileCnSummonedItemCasts(expired);
  expect(result.events.filter(event=>event.targetAdmitted)).toHaveLength(0);expect(result.requests[0]).toMatchObject({destroyedAtMs:60,observationIncomplete:false});
});

it('retains unknown summon gameplay as pending instead of treating a different graph or extra effects as supported',()=>{
  const x=input();x.binding=structuredClone(x.binding);
  const program=x.binding.source.programs.find(program=>program.controlId===48005901);
  program.instructions.find(instruction=>instruction.targetElements?.length).targetElements[0].type='ConfigTBuffElementParams';
  const result=compileCnSummonedItemCasts(x);
  expect(result.requests).toEqual([]);expect(result.handled.size).toBe(0);
});

it('copies untagged ATK and SP bonus values at item birth, retaining them after owner expiry without copying tagged bonuses',()=>{
  const modifiers=[{kind:'battle-property',attributeId:1,bucket:'dynamicPercent',valueRaw:3000},
    {kind:'battle-property',attributeId:105,bucket:'dynamicExtra',valueRaw:1000},
    {kind:'battle-property',attributeId:228,bucket:'dynamicExtra',valueRaw:2000},
    {kind:'battle-property',attributeId:1,bucket:'dynamicPercent',valueRaw:9000,propertyTags:[22]}];
  const effect={effectId:'buff',active:true,targetKind:'actor',targetId:'a',appliedToCalculators:true,stacks:1,modifiers};
  const effectTimeline={events:[{timeMs:0,instanceKey:'buff',after:effect},{timeMs:100,instanceKey:'buff',after:{...effect,active:false}}]};
  const request={kind:'summoned-item-cast',instanceId:'item',actorId:'a',timeMs:50,sourceSequencePath:[1],
    attributeSnapshotPolicy:'creation-untagged-owner-properties'};
  const snapshot=compileCnIndependentAttributeSnapshots({requests:[request],effectTimeline,
    policy:{policy:'preloaded-shared-world-reference',attributeSnapshotPolicy:'creation-actor-battle-properties'}}).byId.get('item');
  expect(resolveActiveEffectsAt(effectTimeline,150,{targetKind:'actor',targetId:'a'})).toEqual([]);
  expect(snapshot.modifiers.map(modifier=>modifier.attributeId)).toEqual([1,105,228]);
  expect(snapshot.effects[0].modifiers).toHaveLength(3);
  expect(request.attributeSnapshot.policy).toBe('creation-untagged-owner-properties');
  expect(modifiers).toHaveLength(4);
});
