import { describe,it,expect } from 'vitest';
import { calculateCnDamage,calculateCnWeakness,calculateCnSp,distributeCnSp,cnCommonMarkBase } from '../../simulation/mechanics/verifiedCombatRuntime';
import { resolveCnCommonMarkHolding,resolveCnCommonMarkConsumption } from '../../simulation/mechanics/verifiedTuningMarkGeneration';
import {createCnPublicBetaDamageProfile,settleCnHitSp} from '../../simulation/mechanics/cnCombatCalculations';

const over = (extra={}) => calculateCnDamage({mode:'overlimit',baseDamage:cnCommonMarkBase({attack:1000,count:2,kind:'consumed'}),
  attackerLevel:50,targetDefense:500,mastery:40,masteryCriticalChance:0,criticalRandom:0.5,...extra});
describe('CN numerical core stages',()=>{
  it('keeps hit SP float until receiver addition, clamp and final Q16 conversion',()=>{
    const generated=calculateCnSp({mode:'hit',recoverSp:6700,generalBonus:.2,attackBonus:.3,intervalAllowed:true});
    expect(generated.value).toBe(1.0049999952316284);
    expect(settleCnHitSp({currentValue:0,maxValue:100,generated:generated.value}).rawQ16).toBe('65863');
    expect(settleCnHitSp({currentValue:99,maxValue:100,generated:generated.value})).toEqual({after:100,delta:1,rawQ16:'6553600'});
    // Early quantization would erase this gain at both baselines. Native f32
    // addition rounds up to one Q16 unit at 50, but remains below one at 0.
    expect(settleCnHitSp({currentValue:0,maxValue:100,generated:.000015}).delta).toBe(0);
    expect(settleCnHitSp({currentValue:50,maxValue:100,generated:.000015}).delta).toBe(1/65536);
    expect(()=>settleCnHitSp({currentValue:undefined,maxValue:100,generated:1})).toThrow();
  });
  it('matches the revised overlimit examples',()=>{
    expect(over().value).toBeCloseTo(960,3);
    expect(over({elementUp:0.3}).value).toBeCloseTo(1248,3);
    expect(over({elementUp:0.3,masteryCriticalChance:0.6}).value).toBeCloseTo(2496,3);
    expect(over({elementUp:0.3,elementCalFactor:0}).value).toBeCloseTo(960,3);
  });
  it('does not apply ordinary critical, hit location, or Break to overlimit',()=>{
    expect(over({critical:true,criticalDamage:10,hitLocationMultiplier:5,inBreak:true,breakDamageUp:1}).value).toBe(over().value);
    expect(over({masteryCriticalChance:0.5,criticalRandom:0.5}).value).toBe(over().value);
  });
  it('uses attacker level and unified DEF without legacy magic or tag factors',()=>{
    const input={mode:'normal',baseDamage:200,attackerLevel:50,targetDefense:500,critical:false};
    expect(calculateCnDamage(input).value).toBeCloseTo(120,4);
    expect(calculateCnDamage({...input,targetLevel:1000,targetMagicDefense:99999,skillTags:[100],physicalRatio:20}).value).toBe(calculateCnDamage(input).value);
    const defense=calculateCnDamage({...input,baseDamage:1000,flatPenetration:100,penetration:0.2});
    expect(defense.value).toBeCloseTo(1000*750/1070,3);
  });
  it('keeps ordinary critical and Break on their normal path',()=>{
    expect(calculateCnDamage({mode:'normal',baseDamage:200,attackerLevel:50,targetDefense:500,
      critical:true,criticalDamage:1.5,inBreak:true,breakDamageUp:1}).value).toBeCloseTo(360,3);
  });
  it('uses the public-beta mastery rows and separate Break damage factors',()=>{
    const profile=createCnPublicBetaDamageProfile({source:{build:'3217420',directory:'native-table-data'},rows:[
      {title:'MASTERY_CONSTANT',value:'100'},{title:'MASTERY_CONSTANT_1',value:'4000'},
    ]});
    const direct={baseDamage:100,attackerLevel:50,targetDefense:0,mastery:400,critical:false};
    expect(calculateCnDamage({...direct,mode:'normal'},profile)).toMatchObject({build:'3217420',rulesetId:'cn-pc-1.0.0.30'});
    expect(calculateCnDamage({...direct,mode:'normal'},profile).value).toBeCloseTo(110,4);
    expect(calculateCnDamage({...direct,mode:'real'},profile).value).toBeCloseTo(110,4);
    expect(calculateCnDamage({...direct,mode:'normal'}).value).toBe(100);
    const afterBreak={inBreak:true,breakDamageUp:.25,breakDirectDamageUp:.5};
    expect(calculateCnDamage({...direct,...afterBreak,mode:'normal'},profile).value).toBeCloseTo(206.25,4);
    expect(calculateCnDamage({...direct,mastery:0,mode:'normal',inBreak:true,
      breakDamageUp:2.2,breakDirectDamageUp:0},profile).value).toBeCloseTo(320,4);
    expect(calculateCnDamage({...direct,...afterBreak,mode:'real'},profile)).toMatchObject({stage:'before-shield-integerization'});
    const overlimit=calculateCnDamage({...direct,...afterBreak,mode:'overlimit',mastery:100,masteryCriticalChance:.51,criticalRandom:.5},profile);
    expect(overlimit.value).toBe(500);
    expect(overlimit.trace.map(row=>row.name)).not.toContain('direct-break');
    expect(calculateCnDamage({...direct,mode:'normal',restraintDelta:.2,restraintDamageRate:.15,beRestrainedDamageRate:.05},profile).value).toBeCloseTo(154,4);
  });
  it('keeps numerical output separate from final settlement',()=>{
    expect(over().settlementRequired).toBe(true);
    expect(over()).not.toHaveProperty('raw');
    expect(calculateCnDamage({mode:'real',baseDamage:50}).value).toBe(50);
    expect(()=>over({attackerLevel:undefined})).toThrow();
  });
  it('uses the independent real chain with no second minimum, DEF or critical factors',()=>{
    expect(calculateCnDamage({mode:'real',baseDamage:50,targetDefense:99999,damageUp:9,
      elementUp:9,critical:true,criticalDamage:9,mastery:1000,
      hitLocationMultiplier:2,worldMultiplier:0.5,miscellaneous:2,inBreak:true,breakDamageUp:1}).value).toBe(200);
    expect(calculateCnDamage({mode:'real',baseDamage:0,worldMultiplier:0.5,hitLocationMultiplier:0.5}).value).toBe(0.25);
  });
  it('computes weakness from BREAK_VALUE regardless of HP damage',()=>{
    const input={breakValue:375,weakBreakDamageRate:1050};
    expect(calculateCnWeakness(input).value).toBe(39.375);
    expect(calculateCnWeakness({...input,outputDamage:999999}).value).toBe(39.375);
    expect(calculateCnWeakness({...input,targetElementMultiplier:0.5}).value).toBe(19.6875);
    expect(calculateCnWeakness({...input,maximum:10,minimum:20}).value).toBe(20);
    expect(calculateCnWeakness({...input,maximum:0,minimum:0}).value).toBe(39.375);
  });
  it.each([{inBreak:true},{damageType:8},{worldMultiplier:0.5}])('observes weakness early exits %j',flags=>{
    expect(calculateCnWeakness({...flags,breakValue:375,weakBreakDamageRate:1050}).value).toBe(0);
  });
  it('auto SP merges optional generalBonus additively while hit SP adds general and attack bonus',()=>{
    const auto={mode:'auto',ratePerSecond:2,tickSeconds:0.1,autoBonus:0.5};
    expect(calculateCnSp(auto).value).toBeCloseTo(0.3,4);
    expect(calculateCnSp({...auto,generalBonus:0.36,autoBonus:0.3}).value).toBeCloseTo(2*0.1*(1+0.36+0.3),4);
    expect(calculateCnSp({mode:'hit',recoverSp:10700,generalBonus:0.2,attackBonus:0.3,intervalAllowed:true}).value).toBeCloseTo(1.605,4);
    expect(calculateCnSp({mode:'hit',intervalAllowed:false}).value).toBe(0);
    expect(()=>calculateCnSp({mode:'hit',recoverSp:10700})).toThrow();
  });
  it('floors positive direct SP on 35102511 without touching 3217420 float or hit-SP fractional accumulation',()=>{
    // Wind vortex ast_793 (0.3/mark, enhanceable: false): 1-3 marks -> 0, 4-5 marks -> 1 on 35102511; 3217420 stays float
    for(const [marks,expectedLive] of [[1,0],[2,0],[3,0],[4,1],[5,1]]){
      const amount=marks*0.3;
      expect(calculateCnSp({mode:'direct',amount,enhanceable:false,floorDirectSp:true}).value).toBe(expectedLive);
      expect(calculateCnSp({mode:'direct',amount,enhanceable:false}).value).toBeCloseTo(amount,3);
    }
    // Enhanceable direct SP thresholds & exact float32 integer boundaries (no 3.9999998 under-floor)
    for(const [amount,bonus,expected] of [
      [2,0.36,2],[2,0.5,3],
      [5,0.2,6],[5,0.4,7],
      [3.2,0.25,4],[3.2,0.36,4],[3.2,0.5625,5],[3.2,0.875,6],
      [3,0.008,3],[3,0.3333,3],[3,0.3334,4],[3,0.6666,4],[3,0.6667,5],[3,1,6],
    ]){
      expect(calculateCnSp({mode:'direct',amount,enhanceable:true,receiverRecoveryBonus:bonus,floorDirectSp:true}).value)
        .toBe(expected);
    }
    // 3217420 (floorDirectSp omitted) keeps unfloored float
    expect(calculateCnSp({mode:'direct',amount:3,enhanceable:true,receiverRecoveryBonus:0.008}).value).toBeCloseTo(3.024,3);
    // Discarded remainder does not enter a hidden fractional pool and preserves existing fractional SP from hit SP
    const floored=calculateCnSp({mode:'direct',amount:2,enhanceable:true,receiverRecoveryBonus:0.36,floorDirectSp:true}).value;
    expect(floored).toBe(2);
    expect(settleCnHitSp({currentValue:10.25,maxValue:100,generated:floored}).after).toBeCloseTo(12.25,5);
    expect(settleCnHitSp({currentValue:99,maxValue:100,generated:3}).after).toBe(100);
    // mode: 'hit' never floors fractional gains even if floorDirectSp is passed
    const a4Hit=calculateCnSp({mode:'hit',recoverSp:2500,generalBonus:0,attackBonus:0,intervalAllowed:true,floorDirectSp:true});
    const a5Hit=calculateCnSp({mode:'hit',recoverSp:1500,generalBonus:0,attackBonus:0,intervalAllowed:true,floorDirectSp:true});
    expect(a4Hit.value).toBeCloseTo(0.25,5);
    expect(a5Hit.value).toBeCloseTo(0.15,5);
    const afterA4=settleCnHitSp({currentValue:0,maxValue:100,generated:a4Hit.value});
    const afterA5=settleCnHitSp({currentValue:afterA4.after,maxValue:100,generated:a5Hit.value});
    expect(afterA5.after).toBeCloseTo(0.4,4);
  });
  it('does not amplify ordinary direct energy or divide sharing by recipients',()=>{
    expect(calculateCnSp({mode:'direct',amount:10,enhanceable:false,generalBonus:8}).value).toBe(10);
    expect(distributeCnSp({amount:10,shareMode:'ShareHalf',recipientIds:['a','b']})).toEqual([{recipientId:'a',amount:5},{recipientId:'b',amount:5}]);
    expect(()=>calculateCnSp({mode:'direct',amount:10,enhanceable:true})).toThrow();
  });
});

describe('CN common mark declarations',()=>{
  it('keeps only light periodic damage and 40-second single-stack decay',()=>{
    for (const name of ['fire','thunder','ice','dark','wood','earth','wind','water']) {
      const p=resolveCnCommonMarkHolding(name,5);
      expect(p.periodic).toBeNull();expect(p.decayIntervalMs).toBe(40000);expect(p.decayStacks).toBe(1);
    }
    expect(resolveCnCommonMarkHolding('light',3).periodic).toMatchObject({trigger:'after-damage',readinessRefreshMs:5000,autonomousDamage:false});
    expect(cnCommonMarkBase({attack:1000,count:3,kind:'heldLight'})).toBe(30);
    expect(over({baseDamage:30} ).value).toBe(36);
  });
  it('preserves the ten distinct dark element modifiers without summing them for one hit',()=>{
    const modifiers=resolveCnCommonMarkHolding('dark',5).modifiers;
    expect(modifiers).toHaveLength(10);expect(modifiers.every(m=>m.rawBasisPoints===200)).toBe(true);
  });
  it('separates consumed marks from trigger counts and scoped side effects',()=>{
    const wind=resolveCnCommonMarkConsumption('wind',5);
    expect(wind.commonDamage.coefficient).toBe(2);
    expect(wind.extra[0]).toMatchObject({amount:1.5,enhanceable:false,shareMode:'NoShare',target:'source'});
    expect(resolveCnCommonMarkConsumption('wood',5).extra[0]).toMatchObject({operation:'dynamic-percent',rawBasisPoints:300});
    expect(resolveCnCommonMarkConsumption('light',5).extra[0].damageMode).toBe('real');
    expect(resolveCnCommonMarkConsumption('fire',0).commonDamage).toBeNull();
    expect(()=>resolveCnCommonMarkHolding('fire',6)).toThrow();
  });
});
