// CN numeric stages. The timeline adapter owns HP protection,
// integerization and shield settlement.
import { qFromFloat, qFromInt, qMul, qDiv, qAdd, qToNumber } from './verifiedCombatFormulaRuntime.js';
import {CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_RULESET,CN_LIVE_35102511_BUILD} from '../compiler/cnSourceSnapshot.js';

export const CN_COMBAT_RULESET = 'cn-pc-0.3.0.6';
// Current CombatNumericalCalculationEnv.Init skips miscellaneous for these formulas.
export const CN_NATIVE_MISCELLANEOUS_BLOCKED_FORMULA_IDS=Object.freeze([103,104,106,107,108,109,40011001,40011002]);
const f = Math.fround;
const add = (a,b) => f(f(a)+f(b));
const mul = (a,b) => f(f(a)*f(b));
const div = (a,b) => f(f(a)/f(b));
function number(value,name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isFinite(f(value)))
    throw new TypeError(`CN finite number required: ${name}`);
  return value;
}
function scalar(input,name,fallback) { return number(input[name] ?? fallback,name); }
function result(mode,value,trace,extra={},profile=null) {
  if (!Number.isFinite(value)) throw new RangeError('CN calculation overflow');
  return {rulesetId:profile?.rulesetId??CN_COMBAT_RULESET,build:profile?.build??'2160028',mode,value,trace,...extra};
}

export function createCnPublicBetaDamageProfile(gameTable) {
  return createCnNativeDamageProfile(gameTable,CN_PUBLIC_BETA_BUILD);
}

export function createCnLive35102511DamageProfile(gameTable) {
  return createCnNativeDamageProfile(gameTable,CN_LIVE_35102511_BUILD);
}

function createCnNativeDamageProfile(gameTable,build) {
  if(gameTable?.source?.build!==build||gameTable.source.directory!=='native-table-data'||!Array.isArray(gameTable.rows))
    throw new Error(build===CN_PUBLIC_BETA_BUILD?'公测伤害超限强度系数需要 3217420 原生 game 表':
      '正式版伤害超限强度系数需要 35102511 原生 game 表');
  const divisor=title=>{
    const rows=gameTable.rows.filter(row=>row.title===title);
    const value=Math.fround(rows.length===1?Number(rows[0].value):NaN);
    if(!Number.isFinite(value)||value<=0)throw new Error(`公测超限强度系数缺失或无效：${title}`);
    return value;
  };
  return Object.freeze({rulesetId:CN_PUBLIC_BETA_RULESET,build,
    overlimitMasteryDivisor:divisor('MASTERY_CONSTANT'),directMasteryDivisor:divisor('MASTERY_CONSTANT_1')});
}

// Current native RoundToInt uses ties-to-even after float32 conversion.
export function roundCnNativeCombatInt(value) {
  const v=f(number(value,'rounded combat value'));
  if(v < -2147483648 || v > 2147483647)throw new RangeError('CN combat integer outside int32');
  const absolute=Math.abs(v),floor=Math.floor(absolute),fraction=absolute-floor;
  const rounded=fraction===.5?floor+(floor%2):Math.floor(absolute+.5);
  return v<0&&rounded!==0?-rounded:rounded;
}
export function integerizeCnCombatValue(value) {
  const v=f(number(value,'combat value'));
  if(v<0)throw new RangeError('CN combat integer outside supported positive int32 domain');
  return roundCnNativeCombatInt(v);
}

export function calculateCnHealing(input) {
  const current=number(input.currentHp,'current actor HP'),maximum=number(input.maxHp,'maximum actor HP');
  if(current<0||maximum<=0||current>maximum||typeof input.systemHeal!=='boolean')throw new Error('CN healing requires explicit HP and system-tag binding');
  const base=Math.max(f(number(input.baseHealing,'base healing')),1),trace=[{name:'base-minimum',value:base}];
  const boosted=input.systemHeal?base:mul(base,add(add(1,scalar(input,'healingUp',0)),scalar(input,'receivedHealingUp',0)));
  const generated=roundCnNativeCombatInt(input.miscellaneousApplies===false?boosted:mul(boosted,scalar(input,'miscellaneous',1)));
  trace.push({name:'healing-bonus',value:boosted},{name:'generated-healing',value:generated});
  const before=f(current),cap=f(maximum),sum=add(before,generated);
  let proposed,overHeal;
  if(sum>=cap){overHeal=add(sum,-cap);proposed=before<cap?Math.max(1,add(cap,-before)):add(cap,-before);}
  else {proposed=add(sum,-before);overHeal=0;}
  const requested=proposed>0?Math.trunc(proposed):0;
  if(proposed>0)overHeal=add(overHeal,add(proposed,-requested));
  trace.push({name:'native-heal-cap',proposed,requested,overHeal});
  return result('actor-healing',requested,trace,{generated,overHeal,stage:'before-native-change-hp'});
}

export function calculateCnDamage(input,profile=null) {
  // Both sources verify the same DamageElement arithmetic. Each still
  // resolves the divisors from the game table of its own snapshot.
  const publicBeta=profile?.rulesetId===CN_PUBLIC_BETA_RULESET&&
    [CN_PUBLIC_BETA_BUILD,CN_LIVE_35102511_BUILD].includes(profile.build);
  if(profile&&!publicBeta)throw new Error('未知国服伤害规则版本');
  if(publicBeta&&input?.mode==='zero'&&input.damageType===12)
    return result('zero',0,[{name:'source-zero-damage',value:0}],{stage:'native-zero-output'},profile);
  if (!['normal','overlimit','real'].includes(input?.mode)) throw new TypeError('CN normal/overlimit/real branch required');
  let value = f(number(input.baseDamage,'baseDamage'));
  const trace=[];
  const set=(name,x)=>{value=f(x);trace.push({name,value});};
  const times=(name,x)=>{
    const factor=f(x);
    value=mul(value,factor);
    trace.push({name,value,factor});
  };
  const mastery=divisor=>add(1,div(number(input.mastery,'mastery'),divisor));
  const masteryCritical=()=>{
    const probability=number(input.masteryCriticalChance,'masteryCriticalChance');
    const random=number(input.criticalRandom,'criticalRandom');
    if (random<0 || random>1) throw new RangeError('criticalRandom outside probability scale');
    times('mastery-critical',probability>random ? 2 : 1);
  };
  set('base-minimum',Math.max(value,1));
  times('world',scalar(input,'worldMultiplier',1));
  if (input.mode !== 'real') {
    const level=number(input.attackerLevel,'attackerLevel');
    if (!Number.isInteger(level) || level < 1) throw new RangeError('invalid attacker level');
    const defense=number(input.targetDefense,'targetDefense');
    const effective=Math.max(mul(add(defense,-scalar(input,'flatPenetration',0)),add(1,-scalar(input,'penetration',0))),0);
    const numerator=mul(5,add(level,100));
    times('unified-defense',div(numerator,add(numerator,effective)));
    if(publicBeta&&input.mode==='overlimit')masteryCritical();
    const elementFactor=div(scalar(input,'elementCalFactor',10000),10000);
    const elementUp=scalar(input,'elementUp',0),elementDown=scalar(input,'elementDown',0);
    const damageUp=scalar(input,'damageUp',0),damageDown=scalar(input,'damageDown',0);
    const element=publicBeta?add(add(1,mul(elementFactor,elementUp)),-mul(elementFactor,elementDown)):
      add(1,mul(add(elementUp,-elementDown),elementFactor));
    const general=publicBeta?add(add(1,damageUp),-damageDown):add(1,add(damageUp,-damageDown));
    times('element',Math.max(element,0));
    times('general',Math.max(general,0));
    if (input.mode === 'normal') {
      if(publicBeta)times('mastery',mastery(profile.directMasteryDivisor));
      times('hit-location',scalar(input,'hitLocationMultiplier',1));
      if (input.criticalPolicy === 'expected-critical-reference') {
        const effectiveCd=Math.max(add(number(input.criticalDamage,'criticalDamage'),-scalar(input,'criticalDamageReduction',0)),1);
        const cr=input.critical===true?1:Math.min(Math.max(scalar(input,'criticalChance',0),0),1);
        const expectedMult=add(1,mul(f(cr),f(Math.max(0,add(effectiveCd,-1)))));
        times('ordinary-critical',expectedMult);
      } else {
        if (typeof input.critical !== 'boolean') throw new TypeError('ordinary critical outcome required');
        times('ordinary-critical',input.critical ? Math.max(add(number(input.criticalDamage,'criticalDamage'),-scalar(input,'criticalDamageReduction',0)),1) : 1);
      }
    } else {
      times('mastery',Math.max(mastery(publicBeta?profile.overlimitMasteryDivisor:40),1));
      if(!publicBeta)masteryCritical();
    }
    times('hp-level-pressure',scalar(input,'levelPressure',1));
    const restraint=scalar(input,'restraintDelta',0);
    const restraintBonus=publicBeta&&restraint>0?add(number(input.restraintDamageRate,'restraintDamageRate'),
      number(input.beRestrainedDamageRate,'beRestrainedDamageRate')):0;
    times('restraint',publicBeta?add(add(1,restraint),restraintBonus):add(1,restraint));
  }
  if (input.mode==='real') {
    times('hit-location',scalar(input,'hitLocationMultiplier',1));
    if(publicBeta)times('mastery',mastery(profile.directMasteryDivisor));
  } else set('post-minimum',Math.max(value,1));
  times('miscellaneous',scalar(input,'miscellaneous',1));
  if (input.inBreak===true&&(publicBeta||input.mode!=='overlimit')) {
    times(publicBeta?'break':input.mode==='real'?'real-break':'ordinary-break',add(1,number(input.breakDamageUp,'breakDamageUp')));
    if(publicBeta&&input.mode!=='overlimit')times('direct-break',add(1,number(input.breakDirectDamageUp,'breakDirectDamageUp')));
  }
  const stage=input.mode==='real'&&!publicBeta?'before-hp-protection-integerization':'before-shield-integerization';
  return result(input.mode,value,trace,{stage,settlementRequired:true},profile);
}

export function calculateCnWeakness(input) {
  const trace=[];
  if (input.inBreak === true || input.damageType === 8 || scalar(input,'worldMultiplier',1)<1)
    return result('normal-weakness',0,[{name:'early-exit',value:0}],{stage:'before-integerization'});
  let value=div(number(input.weakBreakDamageRate,'weakBreakDamageRate'),10000);
  const apply=(name,factor)=>{value=mul(value,factor);trace.push({name,value});};
  apply('break-value',number(input.breakValue,'breakValue'));
  apply('weakness-skill-tags',scalar(input,'skillMultiplier',1));
  apply('target-base-weakness',scalar(input,'targetBaseMultiplier',1));
  apply('target-element-weakness',scalar(input,'targetElementMultiplier',1));
  apply('break-level-pressure',scalar(input,'breakLevelPressure',1));
  const maximum=scalar(input,'maximum',0),minimum=scalar(input,'minimum',0);
  if (maximum>0) {value=Math.min(value,f(maximum));trace.push({name:'maximum',value});}
  if (minimum>0) {value=Math.max(value,f(minimum));trace.push({name:'minimum',value});}
  return result('normal-weakness',value,trace,{stage:'before-integerization'});
}

export function calculateCnSp(input) {
  const trace=[];
  const q = (name,fallback) => qFromFloat(scalar(input,name,fallback));
  let raw;
  if (input.mode==='auto') {
    // Tick rate is explicit so the caller supplies actual elapsed time.
    raw=qMul(qMul(q('ratePerSecond'),q('tickSeconds')),qAdd(qAdd(qFromInt(1),q('generalBonus',0)),q('autoBonus',0)));
  } else if (input.mode==='hit') {
    if (typeof input.intervalAllowed !== 'boolean') throw new TypeError('explicit hit-SP throttle result required');
    if (!input.intervalAllowed) return result('hit-sp',0,[{name:'interval-blocked',value:0}],{rawQ16:'0'});
    const base=number(input.recoverSp,'recoverSp');
    if (!Number.isSafeInteger(base)) throw new TypeError('recoverSp must be raw integer');
    const generated=mul(div(base,10000),add(add(1,scalar(input,'generalBonus',0)),scalar(input,'attackBonus',0)));
    return result('hit-sp',generated,[{name:'generated-hit-sp-float32',value:generated}],{stage:'before-recipient-add-cap-q16'});
    } else if (input.mode==='cost') {
      const amount=number(input.amount,'SP cost');
      if(!Number.isSafeInteger(amount)||amount<0) throw new Error('CN source SP cost must be a nonnegative integer');
      raw=-qFromInt(amount);
    } else if (input.mode==='direct') {
    if (typeof input.enhanceable !== 'boolean') throw new TypeError('explicit direct-SP enhancement flag required');
    const floorDirect=input.floorDirectSp===true;
    if (input.enhanceable) {
      if(!Number.isFinite(input.receiverRecoveryBonus))throw new Error('CN enhanced direct-SP branch requires native receiver contract');
      const unfloored=mul(number(input.amount,'amount'),add(1,input.receiverRecoveryBonus));
      const generated=floorDirect&&unfloored>0?Math.floor(unfloored):unfloored;
      return result('direct-sp',generated,[{name:floorDirect?'generated-enhanced-direct-sp-floored':'generated-enhanced-direct-sp',
        value:generated,...(floorDirect?{unfloored}:{})}],{stage:'before-recipient-add-cap-q16'});
    }
    if (floorDirect) {
      const unfloored=f(number(input.amount,'amount'));
      const generated=unfloored>0?Math.floor(unfloored):unfloored;
      return result('direct-sp',generated,[{name:'generated-direct-sp-floored',value:generated,unfloored}],
        {stage:'before-recipient-add-cap-q16'});
    }
    raw=q('amount');
  } else throw new TypeError('unknown CN SP mode');
  trace.push({name:'generated-sp',rawQ16:raw.toString(),value:qToNumber(raw)});
  return result(input.mode+'-sp',qToNumber(raw),trace,{rawQ16:raw.toString(),stage:'before-recipient-cap'});
}

// SPSystem.RecoverSP: current MyFloat -> float, add generated float, clamp,
// then float -> MyFloat. Quantizing the generated delta first is incorrect.
export function settleCnHitSp({currentValue,maxValue,generated}) {
  number(currentValue,'current SP');number(maxValue,'maximum SP');number(generated,'generated SP');
  if(currentValue<0||maxValue<0||currentValue>maxValue) throw new RangeError('invalid CN SP baseline');
  const current=qToNumber(qFromFloat(currentValue));
  const maximum=qToNumber(qFromFloat(maxValue));
  const raw=qFromFloat(Math.min(Math.max(add(current,generated),0),f(maximum)));
  const after=qToNumber(raw);
  return {delta:after-currentValue,after,rawQ16:raw.toString()};
}

export function distributeCnSp({amount,shareMode,recipientIds}) {
  number(amount,'amount');
  const rates={NoShare:0,ShareHalf:0.5,ShareAll:1};
  if (!(shareMode in rates) || !Array.isArray(recipientIds) ||
      recipientIds.some(id=>typeof id!=='string'||!id) || new Set(recipientIds).size!==recipientIds.length)
    throw new TypeError('explicit eligible recipient identities and share mode required');
  return recipientIds.map(id=>({recipientId:id,amount:qToNumber(qMul(qFromFloat(amount),qFromFloat(rates[shareMode])))}));
}

// Count is the context consumed by this specific execution, not the number of
// triggers. The caller schedules each event separately.
export function cnCommonMarkBase({attack,count,kind}) {
  number(attack,'attack');
  if (!Number.isInteger(count)||count<0||count>5) throw new RangeError('common mark count outside 0..5');
  const coefficients={consumed:0.4,heldLight:0.01,lightExtraReal:0.3,fireDot:0.1};
  if (!(kind in coefficients)) throw new TypeError('unknown common mark effect');
  return mul(mul(count,attack),coefficients[kind]);
}
