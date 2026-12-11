import {parseCnNativeAttributePairs,scaleCnEnemyTemplateAttribute} from './cnNativeActorBaseAttributes';
import {qFromFloat,qFromInt,qDiv,qMul,qToNumber,qAdd,qMin,qMax} from './verifiedCombatFormulaRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createDeterministicCriticalRandomSource} from '../runtime/criticalRandomSource';

export function compileCnEnemyAttributes({source,level,attributeData,readOwnerAttribute}){
  const a=source.attributeSource;
  if(a?.policy!=='source-monster-template-then-explicit-inheritance'||!Number.isSafeInteger(level)||level<1||typeof readOwnerAttribute!=='function')
    throw new Error('Enemy属性需要当前模板来源、真实等级和Owner属性查询');
  const growth=a.growthTemplates.filter(row=>row.id===(3000+a.templateType)*1000+level);
  if(growth.length!==1)throw new Error('Enemy等级属性来源缺失');
  const base=parseCnNativeAttributePairs(a.baseTemplate.baseAttribute),factor=parseCnNativeAttributePairs(growth[0].baseAttribute);
  const values=new Map(),journal=[],missing=[];
  for(const [id,value]of base){
    if(!factor.has(id))continue;
    const divisor=a.ratioFilter.includes(id)?10000:1;
    values.set(id,{id,baseValue:scaleCnEnemyTemplateAttribute(value,factor.get(id),divisor),percent:0,extraValue:0,source:'template'});
  }
  const inherited=new Set();
  for(const row of attributeData){
    const read=key=>{const value=row[key];if(value?.fractionalBits!==16)throw new Error('Enemy继承配置缺少Q16向量');return Number(BigInt(value._serializedValue))/65536;};
    const kind=read('x'),id=read('y'),raw=read('z');
    if(!Number.isSafeInteger(id)||id<1||inherited.has(id))throw new Error('Enemy继承属性ID缺失或重复');
    inherited.add(id);
    const owner=kind===1?null:readOwnerAttribute(id);
    if(kind!==1&&!Number.isFinite(owner)){missing.push(id);values.delete(id);journal.push({id,kind,operation:'inheritance-unresolved'});continue;}
    const multiplier=qDiv(qFromFloat(raw),qFromInt(1000));
    const value=kind===1?multiplier:qMul(qFromFloat(owner),multiplier);
    values.set(id,{id,baseValue:qToNumber(value),percent:0,extraValue:0,source:'explicit-inheritance'});
    journal.push({id,kind,ownerValue:owner,multiplierRawQ16:multiplier.toString(),value:qToNumber(value),operation:'inheritance-overwrite'});
  }
  for(const row of a.battleInfo){
    if(!Number.isSafeInteger(row.attrVal))throw new Error('BattleInfo缺少原生属性ID');
    if(!values.has(row.attrVal)&&!missing.includes(row.attrVal)&&row.attrDefault!==-10000)
      values.set(row.attrVal,{id:row.attrVal,baseValue:row.attrDefault,percent:0,extraValue:0,source:'native-default'});
  }
  return {kind:'source-enemy-creation-attributes',level,baseTemplateId:a.baseTemplate.id,growthTemplateId:growth[0].id,
    attributes:[...values.values()],journal,unresolvedAttributeIds:missing,complete:missing.length===0,
    copiesAllOwnerAttributes:false};
}

// Current BattlePropertyData.GetPropertyValue and AliveProperty's MAXHP cast.
// Scalar units remain raw unless the actual caller requests ratio conversion.
export function resolveCnEnemyAttribute({snapshot,source,attributeId,isRatio=false,modifiers=[]}){
  const value=snapshot.attributes.find(row=>row.id===attributeId),definition=source.attributeSource?.battleInfo.find(row=>row.attrVal===attributeId);
  if(!value||!definition)throw new Error(`Enemy属性${attributeId}尚未解析`);
  const ratio=definition.isCalRatio===1?10000:definition.isCalRatio===2?1000:1;
  let percent=qFromFloat(value.percent),extra=qFromFloat(value.extraValue);
  for(const modifier of modifiers){
    if(modifier.attributeId!==attributeId)continue;
    if(modifier.kind!=='battle-property'||!Number.isFinite(modifier.valueRaw)||modifier.propertyTags?.length||modifier.calculationCondition||
        !['dynamicPercent','dynamicExtra'].includes(modifier.bucket))throw new Error('Enemy友方属性修正的原生桶尚未接入');
    if(modifier.bucket==='dynamicPercent')percent=qAdd(percent,qDiv(qFromFloat(modifier.valueRaw),qFromInt(10000)));
    else extra=qAdd(extra,qFromFloat(modifier.valueRaw));
  }
  let raw=qAdd(qMul(qFromFloat(value.baseValue),qAdd(qFromInt(1),percent)),extra);
  if(isRatio)raw=qDiv(raw,qFromInt(ratio));
  if(definition.useMininumValue)raw=qMax(raw,qDiv(qFromFloat(definition.minimumValue),qFromInt(ratio)));
  if(definition.useMaximumValue)raw=qMin(raw,qDiv(qFromFloat(definition.maximumValue),qFromInt(ratio)));
  const number=qToNumber(raw);return attributeId===5?Math.trunc(number):number;
}

// Bind the actual Enemy's creation panel to the same three-value packet.
// actorId remains the player's attribution; it is not the attacker's panel.
export function inspectCnEnemyDamageAttributes(snapshot,{nonCritical=false}={}){
  const required=[1,3,21,29,105,107,222,229,230,...Array.from({length:10},(_,index)=>51+index),...(!nonCritical?[7,8]:[])];
  const missing=required.filter(id=>{
    const row=snapshot?.attributes?.find(row=>row.id===id);
    return !row||![row.baseValue,row.percent,row.extraValue].every(Number.isFinite);
  });
  return {complete:missing.length===0,requiredAttributeIds:required,unresolvedAttributeIds:missing,
    criticalPolicy:nonCritical?'non-critical-reference':'source-critical-stats-required'};
}
export function bindCnEnemyDamagePacket(packet,instance,owner){
  if(!packet.sourceIdentity?.nativeEnemyInstanceId)return packet;
  const seeded=owner?.loadoutCriticalPolicy==='native-random-sample'&&owner.ordinaryCriticalSeed!=null;
  const expected=owner?.loadoutCriticalPolicy==='expected-critical-reference';
  const nonCritical=packet.damage?.criticalPolicy==='non-critical-reference'&&!seeded&&!expected;
  const readiness=inspectCnEnemyDamageAttributes(instance?.attributes,{nonCritical});
  if(!instance||instance.actorId!==packet.actorId||!readiness.complete||packet.damage?.nativeEnemyAttributeBinding)
    throw new Error('Enemy伤害需要完整的实际实例属性，且只能绑定一次');
  const reference=packet.sourceIdentity.nativeEnemyPropertyReference;
  if(reference&&(reference.policy!=='source-live-enemy-element-properties-reference'||reference.instanceId!==packet.sourceIdentity.nativeEnemyInstanceId||
      reference.timeMs!==packet.timeMs||!Array.isArray(reference.modifiers)||
      compareSourceSequencePaths(reference.sourceSequencePath,packet.sourceSequencePath)!==0))throw new Error('Enemy属性修正缺少对应命中时点和真实实例');
  const modifiers=reference?.modifiers??[];
  const value=(id,ratio=false)=>resolveCnEnemyAttribute({snapshot:instance.attributes,source:instance.source,attributeId:id,isRatio:ratio,modifiers});
  const damage={...packet.damage};
  for(const key of ['attackSource','masterySource','criticalStatsSource','cultivationAttributeBinding'])delete damage[key];
  const binding={kind:'source-enemy-creation-attributes',instanceId:packet.sourceIdentity.nativeEnemyInstanceId,
    ownerActorId:instance.actorId,sourceSnapshotId:instance.source.sourceSnapshotId,baseTemplateId:instance.attributes.baseTemplateId,
    growthTemplateId:instance.attributes.growthTemplateId,copiesAllOwnerAttributes:false,damageAttributeReadiness:readiness,
    unresolvedNonDamageAttributeIds:instance.attributes.unresolvedAttributeIds.filter(id=>!readiness.requiredAttributeIds.includes(id))};
  if(reference)binding.propertyReference=structuredClone(reference);
  Object.assign(damage,{attack:value(1),actorDefense:value(3),attackerLevel:instance.attributes.level,mastery:value(229),
    damageUp:value(21,true),elementUp:value(damage.elementPropertyId,true),
    penetration:value(29,true),flatPenetration:value(107),basePanelBinding:binding,nativeEnemyAttributeBinding:binding,
    formulaContext:{selfActorId:binding.instanceId,sourceActorId:binding.instanceId,sourceHeroGrade:0}});
  if(instance.attributes.attributes.some(row=>row.id===7)&&instance.attributes.attributes.some(row=>row.id===8))
    Object.assign(damage,{criticalChance:value(7)/10000,criticalDamage:value(8,true)});
  else {delete damage.criticalChance;delete damage.criticalDamage;}
  if(seeded&&damage.mode==='normal'){
    if(!Number.isSafeInteger(owner.ordinaryCriticalSeed)||owner.ordinaryCriticalSeed<0||owner.ordinaryCriticalSeed>4294967295||!packet.hitKey)
      throw new Error('Enemy普通暴击需要有效种子和实际命中身份');
    const random=createDeterministicCriticalRandomSource({seed:`${owner.ordinaryCriticalSeed}|${packet.hitKey}`}),
      sample=random.nextSample(10000,{actionId:packet.actionId,hitIdentity:packet.hitKey});
    damage.criticalRandom=sample.value/10000;damage.criticalPolicy='native-random-sample';
    damage.ordinaryCriticalChanceRaw=value(7);
    damage.ordinaryCriticalDamageRaw=value(8);
    damage.ordinaryCriticalSample={seed:owner.ordinaryCriticalSeed,randomRaw:sample.value,sampleKey:packet.hitKey,
      algorithm:random.algorithm,reference:'seeded-hit-identity-reference',clientRandomObserved:false};
  }else if(expected&&damage.mode==='normal'){
    damage.criticalPolicy='expected-critical-reference';
    damage.ordinaryCriticalChanceRaw=value(7);
    damage.ordinaryCriticalDamageRaw=value(8);
  }
  if(nonCritical||expected)damage.critical=false;
  else if(Number.isFinite(damage.criticalRandom))damage.critical=damage.criticalRandom<damage.criticalChance;
  else throw new Error('Enemy普通伤害需要明确暴击参考');
  const weakness={...packet.weakness,breakValue:value(230),skillMultiplier:value(222,true),skillMultiplierRaw:value(222)};
  delete weakness.breakValueSource;
  if(packet.energy?.recoverSp!==0)throw new Error('Enemy独立非零回能尚未接入，不能授予Owner');
  return {...packet,damage,weakness,energy:{...packet.energy,generalBonus:value(105,true)}};
}
