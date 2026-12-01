import {it,expect} from 'vitest';
import {calculateCnHealing,integerizeCnCombatValue,roundCnNativeCombatInt} from '../../simulation/mechanics/cnCombatCalculations';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createThreeValueRuntimeStateSnapshots} from '../../simulation/runtime/threeValueRuntimeStateSnapshots';
import {createEffectRuntimeTimeline} from '../../simulation/runtime/effectRuntimeTimeline';

it('uses the native additive healing bonuses, minimum and system-tag bypass',()=>{
  const input={baseHealing:30,currentHp:500,maxHp:1000,healingUp:.2,receivedHealingUp:.3,systemHeal:false};
  expect(calculateCnHealing(input)).toMatchObject({value:45,generated:45,overHeal:0});
  expect(calculateCnHealing({...input,systemHeal:true})).toMatchObject({value:30,generated:30});
  expect(calculateCnHealing({...input,baseHealing:0,healingUp:0,receivedHealingUp:0})).toMatchObject({value:1,generated:1});
  expect(calculateCnHealing({...input,miscellaneous:2,miscellaneousApplies:false})).toMatchObject({value:45});
});
it('keeps full-health and partial-cap overheal instead of losing the event',()=>{
  const input={baseHealing:30,maxHp:1000,systemHeal:false};
  expect(calculateCnHealing({...input,currentHp:1000})).toMatchObject({value:0,generated:30,overHeal:30});
  expect(calculateCnHealing({...input,currentHp:990})).toMatchObject({value:10,overHeal:20});
  expect(calculateCnHealing({...input,currentHp:999.5})).toMatchObject({value:1,overHeal:29.5});
  expect(calculateCnHealing({...input,currentHp:500,receivedHealingUp:-2})).toMatchObject({value:0,generated:-30,overHeal:0});
});
it('preserves the same native rounding in damage and heal branches',()=>{
  expect([1.5,2.5,3.5,-1.5,-2.5,-3.5].map(roundCnNativeCombatInt)).toEqual([2,2,4,-2,-2,-4]);
  expect([1.5,2.5,3.5].map(integerizeCnCombatValue)).toEqual([2,2,4]);
  expect(()=>integerizeCnCombatValue(-1)).toThrow();
});

it.each([[500,30,530,0],[1000,0,1000,30],[999.5,1,1000,29.5]])('uses the existing actor-HP state accumulator from %f HP', (current,requested,after,overHeal)=>{
  const scenario={time:{durationMs:1000,fps:60},actors:[{id:'a',stats:{maxSp:100}}],
    enemy:{id:'e',stats:{maxHp:1000,initialToughness:100,maxToughness:100}},
    actions:[{id:'act',actorId:'a',type:'skill',startMs:0,durationMs:1000}]};
  const binding=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
    actorHpBaselines:{a:{initialHp:current,maxHp:1000}},packets:[{hitKey:'heal',actorId:'a',actionId:'act',targetId:'a',timeMs:100,
      sourceIdentity:{asset:'explicit-heal-fixture',localId:'0'},healing:{baseHealing:30,systemHeal:false,hpProtectionPolicy:'none'}}]}});
  scenario.cnActorHpBaselines=binding.actorHpBaselines;
  const result=createThreeValueRuntimeStateSnapshots({scenario,threeValueMechanicsAdapterRegistry:binding.registry,
    appliedDeltas:[{id:'heal-delta',hitKey:'heal',actorId:'a',actionId:'act',timeMs:100,trackKey:'actorHpDamage',delta:0,applied:true,
      mechanismContext:{action:{actionId:'act',actorId:'a',targetId:'a'},hit:{hitKey:'heal',timeMs:100},
        ownership:{hpTargetActorId:'a',energyOwnerActorId:'a'}}}]});
  expect(result.snapshots[0].after.actorHp.currentValue).toBe(after);
  expect(binding.healingJournal).toMatchObject([{requestedHealing:requested,overHeal,appliedHealing:after-current}]);
  binding.assertComplete();
});

it.each([[null,51],[3000,39]])('resolves received-healing Force %s before the existing base and extra bonuses', (force,generated)=>{
  const effects=[{effectId:'extra-reception',bucket:'dynamicExtra',valueRaw:5000},
    ...(force==null?[]:[{effectId:'forced-reception',bucket:'dynamicForce',valueRaw:force}])];
  const scenario={time:{durationMs:1000,fps:60},actors:[{id:'a',cnProtocolAttributes:{attributes:[{id:24,effectiveValue:2000}]} }],
    enemy:{id:'e',stats:{maxHp:1000,initialToughness:100,maxToughness:100}},
    actions:[{id:'act',actorId:'a',type:'skill',startMs:0,durationMs:1000}]};
  const binding=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
    actorHpBaselines:{a:{initialHp:500,maxHp:1000}},packets:[{hitKey:'heal',actorId:'a',actionId:'act',targetId:'a',timeMs:100,
      sourceIdentity:{asset:'explicit-force-composition-fixture',localId:'0'},healing:{baseHealing:30,systemHeal:false,hpProtectionPolicy:'none'}}]}});
  Object.assign(binding.effectTimeline,createEffectRuntimeTimeline({scenario,generatedCommands:effects.map(row=>({
    id:row.effectId,effectId:row.effectId,effectName:row.effectId,targetKind:'actor',targetId:'a',sourceActorId:'a',sourceActionId:'act',
    timeMs:0,durationMs:1000,operation:'apply',stackMode:'replace',stackDelta:1,maxStacks:1,
    generatedVerified:true,appliedToCalculators:true,sourceStatus:'verified-battle-effect-generated',
    modifiers:[{kind:'battle-property',attributeId:24,bucket:row.bucket,valueRaw:row.valueRaw}]}))}));
  scenario.cnActorHpBaselines=binding.actorHpBaselines;
  const result=createThreeValueRuntimeStateSnapshots({scenario,threeValueMechanicsAdapterRegistry:binding.registry,
    appliedDeltas:[{id:'heal-delta',hitKey:'heal',actorId:'a',actionId:'act',timeMs:100,trackKey:'actorHpDamage',delta:0,applied:true,
      mechanismContext:{action:{actionId:'act',actorId:'a',targetId:'a'},hit:{hitKey:'heal',timeMs:100},
        ownership:{hpTargetActorId:'a',energyOwnerActorId:'a'}}}]});
  expect(result.snapshots[0].after.actorHp.currentValue).toBe(500+generated);
  expect(binding.healingJournal[0].generated).toBe(generated);
  expect(binding.healingJournal[0].receivedHealingForceRaw??null).toBe(force);
});
