import {readFile,writeFile} from 'node:fs/promises';
import {resolveCnCommonStackSource} from '../../src/domain/cnCommonMarks.js';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const automaticEvents=[1,2,5,6,10,25,44],controlledEvents=[...automaticEvents,34,35];
const hasBoundTargetConditions=rules=>rules.every(r=>!r.conditions.some(c=>c.conditionParam1===12)||
  r.triggerKind==='event'&&[1,2,25].includes(r.eventType));
const nativePropertyIds=new Set([1,7,8,21,22,23,29,51,52,53,54,55,56,57,58,59,60,105,107,222,229,230,231]);
const boundProperty=(effect,modifier)=>['dynamicExtra','dynamicPercent'].includes(modifier.bucket)&&
  (nativePropertyIds.has(modifier.attributeId)||modifier.attributeId===202&&effect.targetType===1&&
    modifier.bucket==='dynamicExtra'&&!modifier.propertyTags?.length);
const boundProperties=p=>{
 const effects=[...(p.initialEffects??[]),...(p.rules??[]).flatMap(r=>r.effects)];
 return effects.length>0&&effects.every(e=>!e.kind&&Array.isArray(e.modifiers)&&e.modifiers.length>0&&e.modifiers.every(m=>boundProperty(e,m)));
};
const boundAfterHealEffects=p=>{
 const program=p.nativeAfterHealEffects,rules=p.rules??[];
 return program?.policy==='source-after-heal-effect-graph-reference'&&program.skillDefinition?.id===p.skillId&&
  Array.isArray(p.overrides)&&p.overrides.every(row=>row.overrideDuration===0)&&
  !p.initialEffects?.length&&rules.length>0&&program.rootSources.length===rules.length&&rules.every(r=>
   r.triggerKind==='event'&&r.eventType===44&&r.registrationTargetType===0&&r.counterLimit===-1&&!r.clearOnExitBattle&&
   r.conditionMode===0&&r.conditions.every(c=>c.conditionParam1===11&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>=0)&&
   program.rootSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(r.source))&&r.effects.length>0&&r.effects.every(e=>
    program.elementSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(e.source))&&(e.kind==='direct-sp'?
      e.targetType===0&&Number.isFinite(e.amount)&&e.amount>=0:
      e.kind==='native-sp'?e.targetType===0&&[3,5].includes(e.formulaId)&&Array.isArray(e.formulaParameters):
      !e.kind&&[1,15].includes(e.targetType)&&e.clearType===0&&e.durationMs>0&&e.modifiers?.length&&e.modifiers.every(m=>boundProperty(e,m)))));
};
const boundSwitchProperties=p=>{
 const program=p.nativeSwitchProperties,rules=p.rules?.filter(r=>r.eventType===34)??[];
 return program?.policy==='source-switch-enter-property-graph-reference'&&program.skillDefinition?.id===p.skillId&&
  Array.isArray(p.overrides)&&p.overrides.every(row=>row.overrideDuration===0)&&!p.initialEffects?.length&&
  rules.length>0&&program.rootSources.length===rules.length&&rules.every(r=>r.triggerKind==='event'&&
   r.registrationTargetType===0&&r.counterLimit===-1&&!r.clearOnExitBattle&&!r.conditions.length&&
   program.rootSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(r.source))&&r.effects.length>0&&r.effects.every(e=>
    program.elementSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(e.source))&&!e.kind&&[0,15].includes(e.targetType)&&
    (e.clearType===0||e.targetType===0&&e.clearType===66)&&e.durationMs>0&&e.stackMode==='replace'&&
    e.modifiers?.length&&e.modifiers.every(m=>boundProperty(e,m))));
};
const ownedBuffRules=p=>p.nativeOwnedBuff?.rootSource?
  p.rules?.filter(r=>sourceKeyOf(r.source)===sourceKeyOf(p.nativeOwnedBuff.rootSource))??[]:[];
const boundOwnedBuff=p=>{
 const rules=ownedBuffRules(p);
 return p.nativeOwnedBuff?.policy==='source-self-owned-buff-before-skill-reference'&&
 rules.length===1&&rules[0].eventType===5&&rules[0].effects.length===1&&
 rules[0].effects.every(e=>e.kind==='native-owned-buff'&&e.targetType===0&&e.durationMs>0&&e.children?.length===1&&
   e.children.every(c=>c.durationMs===null&&c.clearType===e.clearType&&c.modifiers?.length&&c.modifiers.every(m=>boundProperty(c,m)))&&
   (e.clearType===74&&e.stackMode==='replace'||e.clearType===0&&e.stackMode==='stack'&&Number.isSafeInteger(e.maxStacks)&&e.maxStacks>0&&
    e.children.every(c=>c.stackMode==='stack'&&c.maxStacks===e.maxStacks&&Number.isSafeInteger(c.frequency)&&c.frequencyType===0&&
      c.modifiers.every(m=>m.scaleWithStacks===true))));
};
const boundAfterDamageOwnedBuff=p=>{
 const rules=ownedBuffRules(p);
 return p.nativeOwnedBuff?.policy==='source-self-owned-buff-after-damage-reference'&&
 !p.initialEffects?.length&&rules.length===1&&rules[0].eventType===2&&rules[0].registrationTargetType===0&&rules[0].counterLimit===-1&&
 rules[0].conditions.length===1&&rules[0].conditions[0].conditionParam1===8&&rules[0].effects.length===1&&
 rules[0].effects.every(e=>e.kind==='native-owned-buff'&&e.targetType===0&&e.durationMs>0&&e.clearType===0&&
  e.children?.length===1&&e.children.every(c=>c.durationMs===null&&c.clearType===0&&Number.isSafeInteger(c.frequency)&&c.frequencyType===0&&
   c.countEventPolicy==='native-combat-events-only-reference'&&c.modifiers?.length&&c.modifiers.every(m=>boundProperty(c,m))));
};
const boundAnyOwnedBuff=p=>boundOwnedBuff(p)||boundAfterDamageOwnedBuff(p);
const boundBeforeSkillPartyProperty=p=>{
 const native=p.nativeBeforeSkillEffects,r=p.rules?.[0],e=r?.effects?.[0];
 return native?.policy==='source-before-skill-party-effects-reference'&&native.skillDefinition?.id===p.skillId&&
  native.elementSources?.length===2&&!p.initialEffects?.length&&p.rules?.length===1&&r.triggerKind==='event'&&
  r.eventType===5&&r.registrationTargetType===0&&r.counterLimit===-1&&!r.clearOnExitBattle&&[0,1].includes(r.conditionMode)&&
  r.conditions.length>0&&r.conditions.every(c=>c.conditionParam1===11&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0)&&
  r.effects.length===1&&!e.kind&&e.targetType===15&&e.clearType===0&&e.durationMs>0&&e.modifiers?.length===1&&boundProperties(p);
};
const boundBeforeSkillPartyEffects=p=>boundBeforeSkillPartyProperty(p)||p.nativeBeforeSkillEffects?.policy==='source-before-skill-party-effects-reference'&&
 !p.initialEffects?.length&&p.rules?.length===1&&p.rules[0].eventType===5&&p.rules[0].conditionMode===1&&
 p.rules[0].registrationTargetType===0&&p.rules[0].counterLimit===-1&&p.rules[0].conditions.length===2&&
 p.rules[0].conditions.every(c=>c.conditionParam1===11&&[8,22].includes(c.conditionParam2))&&
 new Set(p.rules[0].conditions.map(c=>c.conditionParam2)).size===2&&p.rules[0].effects.length===2&&
 p.rules[0].effects.filter(e=>e.kind==='native-heal'&&e.formulaId===108&&e.targetType===15).length===1&&
 p.rules[0].effects.filter(e=>!e.kind&&e.targetType===15&&e.durationMs===24000&&e.clearType===0&&e.stackMode==='replace'&&
  e.modifiers.length===1&&e.modifiers.every(m=>m.attributeId===1&&m.bucket==='dynamicPercent'&&!m.propertyTags.length&&boundProperty(e,m))).length===1;
const boundBeforeSkillSelfProperty=p=>{
 const native=p.nativeBeforeSkillEffects,r=p.rules?.[0],condition=r?.conditions?.[0],effect=r?.effects?.[0],modifier=effect?.modifiers?.[0];
 return native?.policy==='source-before-skill-self-property-reference'&&native.skillDefinition?.id===p.skillId&&
  native.elementSources?.length===2&&!p.initialEffects?.length&&p.rules?.length===1&&r.eventType===5&&[0,1].includes(r.conditionMode)&&
  r.registrationTargetType===0&&r.counterLimit===-1&&r.conditions.length>0&&r.conditions.every(c=>
    c.conditionParam1===11&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0)&&
  r.effects.length===1&&!effect.kind&&effect.targetType===0&&effect.modifiers.length===1&&!modifier.propertyTags.length&&
  (effect.clearType===0&&r.conditionMode===0&&r.conditions.length===1&&condition.conditionParam2===2&&effect.durationMs===6000&&
    effect.stackMode==='stack'&&effect.maxStacks===4&&modifier.attributeId===229&&modifier.bucket==='dynamicPercent'||
   effect.clearType===74&&p.sourceLifetimeReference?.policy==='source-owner-clear-flags-reference'&&
    effect.sourceClearPolicy==='source-owner-clear-flags-reference'&&effect.durationMs>0&&effect.stackMode==='replace'&&boundProperty(effect,modifier));
};
const boundBeforeSkillSharedShield=p=>{
 const native=p.nativeBeforeSkillEffects,r=p.rules?.[0],e=r?.effects?.[0];
 return native?.policy==='source-before-skill-shared-shield-reference'&&native.skillDefinition?.id===p.skillId&&
  native.elementSources?.length===2&&!p.initialEffects?.length&&p.rules?.length===1&&r.triggerKind==='event'&&r.eventType===5&&
  r.registrationTargetType===0&&r.counterLimit===-1&&[0,1].includes(r.conditionMode)&&r.conditions.length>0&&
  r.conditions.every(c=>c.conditionParam1===11&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0)&&
  r.effects.length===1&&e.kind==='native-team-shield'&&[0,100].includes(e.targetType)&&[108,305].includes(e.formulaId)&&
  e.durationFormulaId===12&&e.maximumFormulaId===263&&
  e.formulaParameters?.[0]>=0&&[-1,114514].includes(e.formulaParameters?.[1])&&e.formulaParameters[2]>0;
};
const boundBeforeSkillPartyPayload=p=>boundBeforeSkillPartyEffects(p)||boundBeforeSkillSharedShield(p);
const boundAfterSkillPartyEffects=p=>{
 const r=p.rules?.[0],condition=r?.conditions?.[0],property=r?.effects.find(e=>!e.kind),heal=r?.effects.find(e=>e.kind==='native-heal');
 if(p.nativeAfterSkillEffects?.policy!=='source-after-skill-party-effects-reference'||p.initialEffects?.length||p.rules.length!==1||
   r.eventType!==6||r.conditionMode!==0||r.registrationTargetType!==0||r.counterLimit!==-1||r.conditions.length!==1||
   condition.conditionParam1!==11||r.effects.length!==2||!property||!heal||heal.targetType!==15||property.targetType!==15||
   property.clearType!==0||property.stackMode!=='replace'||property.modifiers.length!==1)return false;
 const modifier=property.modifiers[0];
 return !modifier.propertyTags.length&&boundProperty(property,modifier)&&(
   condition.conditionParam2===8&&heal.formulaId===104&&property.durationMs===24000&&modifier.attributeId===1&&modifier.bucket==='dynamicPercent'||
   condition.conditionParam2===3&&heal.formulaId===108&&property.durationMs===15000&&modifier.attributeId===8&&modifier.bucket==='dynamicExtra');
};
const boundBeforeDamageSelfProperty=p=>p.nativeBeforeDamageProperty?.policy==='source-before-damage-self-property-reference'&&
 p.nativeOwnerQuerySources?.length>0&&!p.initialEffects?.length&&p.rules?.length>0&&p.rules.every(r=>r.triggerKind==='event'&&
  r.eventType===1&&r.registrationTargetType===0&&r.counterLimit===-1&&r.conditions.some(c=>c.conditionParam1===10000)&&
  r.conditions.every(c=>c.conditionParam1===11||c.conditionParam1===10000&&Object.values(c.nativeOwnerQueries??{}).length>0&&
   Object.values(c.nativeOwnerQueries).every(q=>q.policy==='source-native-self-common-layer-reference'))&&
  r.effects.length>0&&r.effects.every(e=>!e.kind&&e.targetType===0&&e.clearType===0&&e.durationMs===50&&e.stackMode==='stack'&&e.maxStacks===1&&
   e.modifiers.length>0&&e.modifiers.every(m=>m.attributeId===59&&m.bucket==='dynamicExtra'&&!m.propertyTags.length&&boundProperty(e,m))));
const boundBeforeDamagePartyProperty=p=>p.nativeBeforeDamageProperty?.policy==='source-before-damage-party-property-reference'&&
 !p.initialEffects?.length&&p.initialElementSources?.length===1&&p.rules?.length===1&&p.rules.every(r=>r.triggerKind==='event'&&
  r.eventType===1&&r.registrationTargetType===0&&r.counterLimit===-1&&r.cooldownMs===100&&r.conditionMode===0&&
  r.conditions.length===1&&r.conditions[0].conditionParam1===8&&r.conditions[0].conditionParam2===35&&r.effects.length===1&&
  r.effects.every(e=>!e.kind&&e.targetType===15&&e.clearType===0&&e.durationMs===6000&&e.stackMode==='replace'&&e.maxStacks===1&&
   e.modifiers.length===1&&e.modifiers.every(m=>m.attributeId===229&&m.bucket==='dynamicExtra'&&!m.propertyTags.length&&boundProperty(e,m))));
const boundBeforeDamageProperty=p=>boundBeforeDamageSelfProperty(p)||boundBeforeDamagePartyProperty(p);
const boundAfterDamageProperty=p=>p.nativeAfterDamageProperty?.policy==='source-after-damage-self-property-reference'&&
 !p.initialEffects?.length&&p.rules?.length>0&&
 p.rules.every(r=>r.triggerKind==='event'&&r.eventType===2&&r.registrationTargetType===0&&r.counterLimit===-1&&
  r.effects.length>0&&r.effects.every(e=>!e.kind&&e.targetType===0&&e.durationMs>0&&e.modifiers.length>0&&e.modifiers.every(m=>boundProperty(e,m)))&&
  (p.sourceLifetimeReference?.policy==='source-owner-clear-flags-reference'&&r.conditions.some(c=>c.conditionParam1===12)&&
   r.conditions.every(c=>[11,12].includes(c.conditionParam1)&&(c.conditionParam1!==12||
     p.nativeAfterDamageProperty.targetElementSources?.some(ref=>ref.elementId===c.conditionParam2)))&&
   r.effects.every(e=>e.clearType===74&&e.sourceClearPolicy==='source-owner-clear-flags-reference'&&e.stackMode==='replace')||
   r.conditions.some(c=>c.conditionParam1===6)&&r.conditions.every(c=>[6,11].includes(c.conditionParam1)&&
     Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>=0)&&r.effects.every(e=>e.clearType===0&&
     (e.stackMode==='replace'||e.stackMode==='stack'&&Number.isSafeInteger(e.maxStacks)&&e.maxStacks>0))));
const boundThreeValueTiming=rules=>rules.every(r=>!r.effects.some(e=>(e.modifiers??[]).some(m=>[105,230].includes(m.attributeId)))||
  r.triggerKind==='event'&&[1,2].includes(r.eventType));
const boundAfterGetProperty=p=>!p.initialEffects?.length&&p.rules?.length>0&&boundProperties(p)&&p.rules.every(r=>
  r.triggerKind==='event'&&r.eventType===10&&r.registrationTargetType===0&&r.counterLimit===-1&&r.conditions.every(c=>
    [8,13].includes(c.conditionParam1)||c.conditionParam1===14&&c.conditionParam2===0));
const boundNativeLevel=(p,program)=>{
  const direct=program?.directSkillLevel;
  return direct?program.skillDefinition==null&&Number.isSafeInteger(direct.id)&&direct.id>0&&direct.skillId===p.skillId&&
    direct.level===p.level&&direct.subSkillId===p.subSkillId:program?.skillDefinition?.id===p.skillId;
};
const boundDiscoveredSingleRoot=(p,program,leaves)=>{
  if(!boundNativeLevel(p,program)||!program.rootSource||p.initialElementSources?.length!==1||
      p.rules?.length!==1||p.initialEffects?.length||p.overrides.some(row=>row.overrideDuration!==0))return false;
  const root=sourceKeyOf(program.rootSource);
  if(sourceKeyOf(p.initialElementSources[0])!==root||sourceKeyOf(p.rules[0].source)!==root)return false;
  const expected=new Set([program.rootSource,...leaves].map(sourceKeyOf));
  return expected.size===1+leaves.length&&program.elementSources?.length===expected.size&&
    new Set(program.elementSources.map(sourceKeyOf)).size===expected.size&&program.elementSources.every(ref=>expected.has(sourceKeyOf(ref)));
};
const boundDiscoveredOwnedBuff=p=>boundAnyOwnedBuff(p)&&
  boundDiscoveredSingleRoot(p,p.nativeOwnedBuff,p.rules.flatMap(r=>r.effects.flatMap(e=>[e.source,...e.children.map(c=>c.source)])));
const boundInitialProperties=p=>{
  const program=p.nativeInitialProperties,initial=p.initialEffects??[],roots=p.initialElementSources??[];
  return program?.policy==='source-preloaded-owner-property-reference'&&boundNativeLevel(p,program)&&
    p.rules?.length===0&&initial.length>0&&roots.length===initial.length&&
    program.rootSources?.length===roots.length&&program.elementSources?.length===roots.length&&
    roots.every((r,index)=>sourceKeyOf(r)===sourceKeyOf(program.rootSources[index]))&&
    p.overrides.every(row=>row.overrideDuration===0)&&initial.every(e=>
      roots.some(r=>sourceKeyOf(r)===sourceKeyOf(e.source))&&program.elementSources.some(r=>sourceKeyOf(r)===sourceKeyOf(e.source))&&
      !e.kind&&e.targetType===0&&e.durationMs===null&&e.stackMode==='replace'&&e.maxStacks===1&&
      (e.clearType===0||e.clearType===74&&p.sourceLifetimeReference?.policy==='source-owner-clear-flags-reference')&&
      e.modifiers?.length===1&&e.modifiers.every(m=>!m.nativeFormula&&boundProperty(e,m)));
};
const completeOwnerPropertyRoots=(p,program,targetTypes,conditionModes=[0])=>{
  if(!boundNativeLevel(p,program)||program.rootSources?.length!==p.rules.length||!program.elementSources?.length)return false;
  const roots=new Set(program.rootSources.map(sourceKeyOf)),elements=new Set(program.elementSources.map(sourceKeyOf));
  return p.initialElementSources.length===roots.size&&p.initialElementSources.every(r=>roots.has(sourceKeyOf(r)))&&
    p.rules.every(r=>conditionModes.includes(r.conditionMode)&&!r.clearOnExitBattle&&roots.has(sourceKeyOf(r.source))&&elements.has(sourceKeyOf(r.source))&&
      r.effects.length>0&&r.effects.every(e=>!e.kind&&targetTypes.includes(e.targetType)&&elements.has(sourceKeyOf(e.source))));
};
const boundAfterGetGraph=p=>p.nativeAfterGetEffects?.policy==='source-after-element-get-property-reference'&&
  boundAfterGetProperty(p)&&p.rules.every(r=>r.conditions.some(c=>[8,13].includes(c.conditionParam1)))&&
  completeOwnerPropertyRoots(p,p.nativeAfterGetEffects,[0,15]);
const boundCriticalGraph=p=>p.nativeCriticalProperties?.policy==='source-before-critical-property-reference'&&
  !p.initialEffects?.length&&p.rules?.length>0&&boundProperties(p)&&
  p.rules.every(r=>r.triggerKind==='event'&&r.eventType===25&&r.registrationTargetType===0&&r.counterLimit===-1&&
    r.conditions.every(c=>c.conditionParam1===11&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0)&&
    r.effects.every(e=>[0,66].includes(e.clearType)))&&completeOwnerPropertyRoots(p,p.nativeCriticalProperties,[0]);
const boundDamageGraph=p=>{
  const program=p.nativeDamageProperties,ownedRules=ownedBuffRules(p),
    rules=p.rules?.filter(r=>[1,2].includes(r.eventType)&&!ownedRules.includes(r));
  if(program?.policy!=='source-owner-damage-property-graph-reference'||p.initialEffects?.length||!rules?.length||
     !program.rootClearFlags?.length||program.rootClearFlags.some(flags=>![0,2].includes(flags)))return false;
  const roots=new Set(rules.map(r=>sourceKeyOf(r.source))),scope={...p,rules,
    initialElementSources:p.initialElementSources.filter(ref=>roots.has(sourceKeyOf(ref)))};
  const targetSources=program.targetElementSources??[],
    targetIds=new Set(rules.flatMap(r=>r.conditions.filter(c=>c.conditionParam1===12&&c.conditionParam2!==40).map(c=>c.conditionParam2)));
  if(targetIds.size!==targetSources.length||new Set(targetSources.map(ref=>ref.elementId)).size!==targetIds.size||
     targetSources.some(ref=>!targetIds.has(ref.elementId)||ref.source?.type!=='ConfigTBuffElementParams')||
     (targetIds.size>0||rules.some(r=>r.effects.some(e=>e.targetType===1)))!==(program.requiresTargetState===true))return false;
  return boundProperties(scope)&&rules.every(r=>r.triggerKind==='event'&&[0,2].includes(r.registrationTargetType)&&r.counterLimit===-1&&
    r.conditions.every(c=>Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>=([6,11].includes(c.conditionParam1)?0:1)&&
      ([6,8,11,12,13].includes(c.conditionParam1)||c.conditionParam1===10000&&r.eventType===1&&
       r.conditionMode===0&&r.registrationTargetType===0&&r.conditions.every(c=>[11,10000].includes(c.conditionParam1))&&
       boundOwnerCount(p,program,c)))&&r.effects.every(e=>e.targetType===1?
       r.eventType===2&&[0,66].includes(e.clearType)&&e.modifiers.every(m=>m.attributeId===202&&m.bucket==='dynamicExtra'&&!m.propertyTags?.length):
       e.clearType===0||e.clearType===66&&e.targetType===0||
       e.clearType===74&&r.eventType===2&&e.targetType===0&&e.sourceClearPolicy==='source-owner-clear-flags-reference'&&
         p.sourceLifetimeReference?.policy===e.sourceClearPolicy&&r.conditions.some(c=>c.conditionParam1===12&&targetIds.has(c.conditionParam2))))&&
    completeOwnerPropertyRoots(scope,program,[0,1,15],[0,1]);
};
const boundAfterGetSp=p=>{
 const native=p.nativeAfterGetEffects,r=p.rules?.[0],effect=r?.effects?.[0];
 return native?.policy==='source-after-element-get-sp-reference'&&native.skillDefinition?.id===p.skillId&&
  native.elementSources?.length===2&&!p.initialEffects?.length&&p.rules?.length===1&&r.triggerKind==='event'&&r.eventType===10&&
  r.registrationTargetType===0&&r.counterLimit===-1&&r.cooldownMs===0&&!r.clearOnExitBattle&&[0,1].includes(r.conditionMode)&&
  r.conditions.some(c=>[8,14].includes(c.conditionParam1))&&r.conditions.every(c=>[8,13].includes(c.conditionParam1)&&
    Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0||c.conditionParam1===14&&c.conditionParam2===0)&&
  r.effects.length===1&&effect.kind==='native-sp'&&effect.targetType===0&&[3,5].includes(effect.formulaId)&&
  effect.formulaParameters?.[6]===10000&&Number.isFinite(effect.formulaParameters[0])&&effect.formulaParameters[0]>=0;
};
const boundDiscoveredAfterGetSp=p=>boundAfterGetSp(p)&&
  boundDiscoveredSingleRoot(p,p.nativeAfterGetEffects,p.rules[0].effects.map(e=>e.source));
const boundAccumulatedConsume=p=>p.nativeAccumulatedConsume?.policy==='source-controlled-hero-shared-consume-reference'&&
  p.nativeAccumulatedConsume.skillDefinition?.id===p.skillId&&p.nativeAccumulatedConsume.rootSources?.length>0&&
  p.nativeAccumulatedConsume.rootSources.every(s=>s.type==='ConfigTAccumulatedConsumeElementParams'&&
    p.initialElementSources.some(ref=>ref.assetPath===s.assetPath&&ref.localId===s.localId)&&
    p.nativeAccumulatedConsume.elementSources.some(ref=>ref.assetPath===s.assetPath&&ref.localId===s.localId))&&
  p.initialElementSources.every(ref=>[...p.rules.map(r=>r.source),...p.nativeAccumulatedConsume.rootSources]
    .some(s=>ref.assetPath===s.assetPath&&ref.localId===s.localId));
const boundAccumulatedOnly=p=>Array.isArray(p.rules)&&!p.rules.length&&!p.initialEffects?.length&&boundAccumulatedConsume(p);
const sourceKeyOf=ref=>`${ref.assetPath}|${ref.localId}`;
const boundFixedSceneLoadout=p=>{
  const program=p.nativeFixedSceneEffects;
  if(program?.policy!=='source-fixed-boss-effect-graph-reference'||program.skillDefinition?.id!==p.skillId||
    !Array.isArray(program.rootSources)||!program.elementSources?.length||!program.excluded?.length||!p.initialElementSources?.length)return false;
  const keys=new Set(program.elementSources.map(sourceKeyOf));
  const active=new Set(program.rootSources.map(sourceKeyOf));
  const excluded=new Set(program.excluded.map(row=>sourceKeyOf(row.source)));
  return keys.size===program.elementSources.length&&excluded.size===program.excluded.length&&
    program.rootSources.every(s=>['ConfigTTriggerElementParams','ConfigTBuffElementParams'].includes(s.type)&&keys.has(sourceKeyOf(s))&&
      p.initialElementSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(s)))&&
    p.initialElementSources.every(s=>active.has(sourceKeyOf(s))||excluded.has(sourceKeyOf(s)))&&
    program.excluded.every(row=>row.source.type==='ConfigTTriggerElementParams'&&keys.has(sourceKeyOf(row.source))&&
      (row.reason==='pet-effect-suffix-without-receiver'?Number.isSafeInteger(row.keptEffectCount)&&row.keptEffectCount>0:
        ['pet-listener-without-receiver','pet-effects-without-receiver','enemy-does-not-attack','parry-success-excluded'].includes(row.reason)));
};
const boundOwnedLayerTimer=p=>{
  const timer=p.nativeTimedProperty,root=timer?.rootSource,layers=timer?.propertyLayerSources;
  if(timer?.policy!=='source-timed-owner-property-reference'||!boundNativeLevel(p,timer)||!root||!layers?.length||
     timer.rootSources?.length!==1||sourceKeyOf(timer.rootSources[0])!==sourceKeyOf(root)||timer.commonSources?.length!==0||
     !timer.propertySources?.length||!timer.elementSources?.length||!p.initialElementSources?.some(s=>sourceKeyOf(s)===sourceKeyOf(root)))return false;
  const rule=p.rules?.find(r=>sourceKeyOf(r.source)===sourceKeyOf(root));
  if(rule?.triggerKind!=='timer-attempt'||rule.registrationTargetType!==0||rule.counterLimit!==-1||!rule.conditions.length||
      !rule.effects.length||rule.effects.some(e=>e.kind||e.targetType!==0||e.clearType!==0||!timer.propertySources.some(s=>sourceKeyOf(s)===sourceKeyOf(e.source))))return false;
  const layerKeys=new Set(layers.map(sourceKeyOf)),refs=new Set(timer.elementSources.map(sourceKeyOf));
  return refs.size===1+layers.length+timer.propertySources.length&&root.type==='ConfigTTriggerElementParams'&&refs.has(sourceKeyOf(root))&&
    [...layers,...timer.propertySources].every(r=>r.type==='ConfigTChangePropertyElementParams'&&refs.has(sourceKeyOf(r)))&&
    rule.conditions.every(c=>c.conditionParam1===10000&&c.nativeFormula?.id===c.conditionParam2&&Object.values(c.layerQueries??{}).length>0&&
      Object.values(c.layerQueries).every(ref=>layerKeys.has(sourceKeyOf(ref))));
};
const boundOwnerCount=(profile,program,condition)=>{
  const formula=condition.nativeFormula,operands=formula?.formula?.filter(item=>item.elementType===1);
  if(formula?.id!==condition.conditionParam2||operands?.length!==1)return false;
  const item=operands[0],index=-item.customInt,id=condition.formulaParameters?.[index],
    property=condition.layerQueries?.[index],common=condition.nativeOwnerQueries?.[index];
  if(item.targetType!==1||item.typeInt!==-1||item.prefix!==1||item.isFilter!==0||
      !Number.isSafeInteger(index)||index<=0||!Number.isSafeInteger(id)||id<=0)return false;
  if(property&&!common)return property.type==='ConfigTChangePropertyElementParams'&&
    program.elementSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(property))&&
    profile.rules.some(rule=>rule.effects.some(effect=>effect.elementId===id&&sourceKeyOf(effect.source)===sourceKeyOf(property)));
  return !property&&common?.policy==='source-native-self-common-layer-reference'&&common.elementId===id&&
    common.source?.type==='ConfigTStackElementParams'&&profile.nativeOwnerQuerySources?.some(ref=>sourceKeyOf(ref)===sourceKeyOf(common.source));
};
const boundSkillProperties=p=>{
  const program=p.nativeSkillProperties,other=p.nativeDamageProperties,consume=p.nativeAccumulatedConsume,
    mixedTimer=boundOwnedLayerTimer(p)?p.nativeTimedProperty:null;
  if(other&&!boundDamageGraph(p)||consume&&!boundAccumulatedConsume(p)||p.nativeTimedProperty?.propertyLayerSources&&!mixedTimer)return false;
  const otherRoots=new Set([other,mixedTimer,consume].flatMap(p=>p?.rootSources??[]).map(sourceKeyOf)),
    roots=p.initialElementSources?.filter(ref=>!otherRoots.has(sourceKeyOf(ref))),
    rules=(p.rules??[]).filter(r=>!otherRoots.has(sourceKeyOf(r.source)));
  if(program?.policy!=='source-skill-property-graph-reference'||!boundNativeLevel(p,program)||
    !rules.length||p.initialEffects?.length||!boundProperties(p)||
    !Array.isArray(program.rootSources)||program.rootSources.length!==roots?.length||
    !program.rootSources.every((ref,i)=>ref.type==='ConfigTTriggerElementParams'&&sourceKeyOf(ref)===sourceKeyOf(roots[i])))return false;
  const keys=new Set([...rules.map(r=>r.source),...rules.flatMap(r=>r.effects.map(e=>e.source))].map(sourceKeyOf));
  const battleLifetime=rules.some(r=>r.effects.some(e=>e.clearType===66));
  return battleLifetime===(program.requiresBattleLifecycle===true)&&
    (!mixedTimer||mixedTimer.propertyLayerSources.every(ref=>keys.has(sourceKeyOf(ref))))&&
    rules.length===program.rootSources.length&&program.rootSources.every(ref=>rules.some(r=>sourceKeyOf(r.source)===sourceKeyOf(ref)))&&
    program.elementSources?.length===keys.size&&new Set(program.elementSources.map(sourceKeyOf)).size===keys.size&&
    program.elementSources.every(ref=>keys.has(sourceKeyOf(ref)))&&rules.every(r=>r.triggerKind==='event'&&[5,6].includes(r.eventType)&&
      r.registrationTargetType===0&&(r.counterLimit===-1||mixedTimer&&r.eventType===5&&Number.isSafeInteger(r.counterLimit)&&r.counterLimit>0&&
        r.effects.every(e=>e.targetType===0))&&r.conditions.length>0&&
      r.conditions.every(c=>[6,11].includes(c.conditionParam1)||c.conditionParam1===10000&&r.conditionMode===0&&r.counterLimit===-1&&boundOwnerCount(p,program,c))&&
      r.effects.every(e=>[0,15].includes(e.targetType)&&
        (e.clearType===0||e.clearType===66&&e.stackMode==='replace'&&r.counterLimit===-1)&&e.durationMs>0));
};
const timedProgram=p=>p.nativeTimedDamage??p.nativeTimedProperty;
const boundTimedEffect=p=>{
  const program=timedProgram(p),damage=!!p.nativeTimedDamage;
  if(!program||p.nativeTimedDamage&&p.nativeTimedProperty||
      program.policy!==(damage?'source-timed-owner-damage-window-reference':'source-timed-owner-property-reference')||program.skillDefinition?.id!==p.skillId||
      p.rules?.length!==0||p.initialEffects?.length||p.initialElementSources?.length!==1||
      program.rootSource?.type!=='ConfigTTriggerElementParams'||sourceKeyOf(program.rootSource)!==sourceKeyOf(p.initialElementSources[0])||
      !Array.isArray(program.commonSources)||damage&&!program.commonSources.length)return false;
  const payload=damage?program.listenerSources:program.propertySources;
  if(!payload?.length||!Array.isArray(program.elementSources))return false;
  const refs=new Set(program.elementSources.map(sourceKeyOf));
  return [program.rootSource,...payload,...program.commonSources].every(ref=>refs.has(sourceKeyOf(ref)))&&
    payload.every(ref=>ref.type===(damage?'ConfigTTriggerElementParams':'ConfigTChangePropertyElementParams'))&&
    program.commonSources.every(ref=>ref.type==='ConfigTStackElementParams');
};
const boundAcquisition=p=>{
  const program=p.nativeAcquisitionEffects,eventType=program?.eventType;
  if(program?.policy!=='source-owner-acquisition-property-reference'||![9,40].includes(eventType)||program.skillDefinition?.id!==p.skillId||
      p.initialEffects?.length||p.initialElementSources?.length!==1||!program.listenerSources?.length||
      !p.rules?.length||program.rootSource.type!==(eventType===9?'ConfigTBuffElementParams':'ConfigTTriggerElementParams')||
      sourceKeyOf(program.rootSource)!==sourceKeyOf(p.initialElementSources[0])||!boundProperties(p))return false;
  const sources=new Set(program.elementSources.map(sourceKeyOf)),listenerKeys=new Set(program.listenerSources.map(sourceKeyOf)),
    commonKeys=new Set(program.commonSources.map(sourceKeyOf));
  return sources.has(sourceKeyOf(program.rootSource))&&p.rules.length===listenerKeys.size&&
    (eventType===9?commonKeys.size===p.rules.length:commonKeys.size===0)&&
    [...listenerKeys,...commonKeys].every(key=>sources.has(key))&&p.rules.every(r=>
      r.eventType===eventType&&r.triggerKind==='event'&&r.registrationTargetType===0&&r.conditionMode===0&&r.counterLimit===-1&&
      !r.cooldownMs&&!r.clearOnExitBattle&&listenerKeys.has(sourceKeyOf(r.source))&&
      r.conditions.length===(eventType===9?2:1)&&r.conditions.some(c=>c.conditionParam1===14&&c.conditionParam2===(eventType===9?0:2))&&
      (eventType!==9||r.conditions.some(c=>c.conditionParam1===13&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0))&&
      r.effects.length&&r.effects.every(e=>sources.has(sourceKeyOf(e.source))&&[0,15].includes(e.targetType)&&e.clearType===0&&
        e.stackMode==='replace'&&e.durationMs>0));
};
const boundMarkers=p=>{
  const program=p.nativeMarkerEffects;
  if(program?.policy!=='source-owner-marker-consumption-reference'||program.skillDefinition?.id!==p.skillId||
      p.rules?.length!==0||p.initialEffects?.length||!program.rootSources?.length||!program.markerSources?.length||
      program.rootSources.length!==p.initialElementSources?.length)return false;
  const refs=new Set(program.elementSources.map(sourceKeyOf)),roots=new Set(p.initialElementSources.map(sourceKeyOf));
  return program.rootSources.every(ref=>ref.type==='ConfigTTriggerElementParams'&&roots.has(sourceKeyOf(ref))&&refs.has(sourceKeyOf(ref)))&&
    (!program.timerSource||program.rootSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(program.timerSource)))&&
    program.markerSources.every(ref=>ref.type==='ConfigTBuffElementParams'&&refs.has(sourceKeyOf(ref)));
};
const boundDamageChain=p=>{
  const program=p.nativeDamageChainEffects;
  if(program?.policy!=='source-owner-damage-chain-reference'||program.skillDefinition?.id!==p.skillId||
      p.rules?.length!==0||p.initialEffects?.length||!program.rootSources?.length||!program.listenerSources?.length||
      program.rootSources.length!==p.initialElementSources?.length||
      !Array.isArray(program.commonTargetElementIds)||program.commonTargetElementIds.some(id=>!Number.isSafeInteger(id)||id<1))return false;
  const refs=new Set(program.elementSources.map(sourceKeyOf)),roots=new Set(p.initialElementSources.map(sourceKeyOf)),
    listeners=new Set(program.listenerSources.map(sourceKeyOf));
  return program.rootSources.every(ref=>roots.has(sourceKeyOf(ref))&&listeners.has(sourceKeyOf(ref)))&&
    program.listenerSources.every(ref=>ref.type==='ConfigTTriggerElementParams'&&refs.has(sourceKeyOf(ref)));
};
const boundDefeat=p=>{
  const program=p.nativeOnDefeatEffects;
  return program?.policy==='source-owner-settled-defeat-heal-reference'&&program.skillDefinition?.id===p.skillId&&
    p.rules?.length===0&&!p.initialEffects?.length&&p.initialElementSources?.length===1&&program.rootSource?.type==='ConfigTTriggerElementParams'&&
    sourceKeyOf(program.rootSource)===sourceKeyOf(p.initialElementSources[0])&&program.elementSources?.length===2&&
    program.elementSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(program.rootSource))&&
    program.elementSources.some(ref=>ref.type==='ConfigTDamageElementParams');
};
const boundFixedBattle=p=>{
  const program=p.nativeFixedBattleEffects;
  if(program?.policy!=='source-fixed-battle-owner-property-reference'||program.skillDefinition?.id!==p.skillId||
      program.validityCondition!==2||program.noIncomingReference!==true||p.sourceLifetimeReference?.validityCondition!==2||
      p.rules?.length!==0||p.initialEffects?.length||program.rootSources?.length!==2||p.initialElementSources?.length!==2||
      program.elementSources?.length!==4)return false;
  const refs=new Set(program.elementSources.map(sourceKeyOf)),roots=new Set(p.initialElementSources.map(sourceKeyOf));
  return [program.timerSource,program.receiveSource].every(ref=>ref?.type==='ConfigTTriggerElementParams'&&
    refs.has(sourceKeyOf(ref))&&roots.has(sourceKeyOf(ref))&&program.rootSources.some(root=>sourceKeyOf(root)===sourceKeyOf(ref)))&&
    sourceKeyOf(program.timerSource)!==sourceKeyOf(program.receiveSource)&&program.propertySource?.type==='ConfigTChangePropertyElementParams'&&
    refs.has(sourceKeyOf(program.propertySource))&&program.elementSources.some(ref=>ref.type==='ConfigTImmuneElementParams');
};
const boundTimedTargetBreak=p=>{
  const graph=p.nativeTimedTargetBreak,[timer,listener]=p.rules??[],root=graph?.rootSources?.[0],
    child=graph?.listenerSource,grant=timer?.effects?.[0],leaf=listener?.effects?.[0];
  if(graph?.policy!=='source-owner-time-loop-target-break-reference'||!boundNativeLevel(p,graph)||p.rules.length!==2||
      p.initialEffects?.length||p.initialElementSources?.length!==1||graph.rootSources?.length!==1||
      graph.elementSources?.length!==3||!root||!child||!grant||!leaf)return false;
  const keys=new Set(graph.elementSources.map(sourceKeyOf));
  return root.type==='ConfigTTriggerElementParams'&&child.type==='ConfigTTriggerElementParams'&&
    leaf.source.type==='ConfigTChangePropertyElementParams'&&keys.size===3&&[root,child,leaf.source].every(r=>keys.has(sourceKeyOf(r)))&&
    sourceKeyOf(root)===sourceKeyOf(timer.source)&&sourceKeyOf(root)===sourceKeyOf(p.initialElementSources[0])&&
    sourceKeyOf(child)===sourceKeyOf(listener.source)&&sourceKeyOf(child)===sourceKeyOf(grant.source)&&
    timer.triggerKind==='timer-attempt'&&timer.registrationTargetType===0&&timer.effects.length===1&&grant.kind==='enemy-break-listener'&&
    listener.triggerKind==='event'&&listener.temporaryListener&&listener.eventType===27&&listener.registrationTargetType===17&&
    listener.effects.length===1&&leaf.targetType===0&&leaf.clearType===0&&leaf.modifiers?.length===1&&
    leaf.modifiers[0].attributeId===3&&leaf.modifiers[0].bucket==='dynamicPercent'&&!leaf.modifiers[0].propertyTags?.length;
};
const previewNativeSupport=process.argv.includes('--preview-native-event-support');
const updateNativeSupport=process.argv.includes('--update-native-event-support');
if(!updateNativeSupport&&!previewNativeSupport&&['--event-profiles','--persistent-profiles','--base-effects','--native-element-definitions',
  '--native-target-definitions','--native-owner-query-definitions'].some(flag=>process.argv.includes(flag)))
  throw new Error('增量参数需要显式使用 --update-native-event-support 或 --preview-native-event-support');
if(updateNativeSupport||previewNativeSupport){
  // Update only the existing projected event capability. Preserve current
  // snapshot/table/tag provenance; do not replace it with the older raw audit.
  const baseIndex=process.argv.indexOf('--base-effects'),baseEffects=baseIndex<0?await read('../../src/data/cnPlanningLoadoutEffects.json'):
    JSON.parse(await readFile(process.argv[baseIndex+1],'utf8'));
  const output=baseEffects.projection??baseEffects,catalog=await read('../../src/data/cnPlanningLoadoutCatalog.json');
  if(output.kind!=='cn-equipment-event-effects'||output.sourceSnapshotId!==catalog.sourceSnapshotId||output.dataBuild!==catalog.dataBuild)
    throw new Error('Current projected loadout source metadata must match');
  const persistentIndex=process.argv.indexOf('--persistent-profiles');
  const eventIndex=process.argv.indexOf('--event-profiles');
  if(persistentIndex>=0&&eventIndex>=0)throw new Error('有限来源增量一次只处理一类');
  let discoveredSkillProperties=false,discoveredTeamEffects=false,discoveredFixedScene=false;
  if(persistentIndex>=0||eventIndex>=0){
    const file=process.argv[(persistentIndex>=0?persistentIndex:eventIndex)+1],audit=JSON.parse(await readFile(file,'utf8'));
    const registry=await read('../../src/data/cnPlanningSourceProfiles.json'),current=registry.profiles.find(p=>p.id===registry.currentSnapshotId);
    discoveredSkillProperties=eventIndex>=0&&audit.selectionPolicy==='discover-native-skill-properties';
    discoveredTeamEffects=eventIndex>=0&&audit.selectionPolicy==='discover-native-team-effects';
    const discoveredNativeEffects=discoveredSkillProperties||discoveredTeamEffects;
    if(process.argv.includes('--initial-properties-only')){
      if(!discoveredTeamEffects)throw new Error('开场属性增量需要批量队伍效果审计');
      audit.gradeSkills=audit.gradeSkills.filter(p=>p.nativeInitialProperties);
      audit.sets=audit.sets.filter(p=>p.nativeInitialProperties);
      audit.selectedEntries=[...new Set(audit.gradeSkills.map(p=>p.skillEntryId))];
    }
    discoveredFixedScene=eventIndex>=0&&audit.selectionPolicy==='discover-fixed-boss-effects';
    if(audit.kind!==output.kind||audit.dataBuild!==current.dataBuild||audit.sourceSnapshotId!==current.id||
        current.templateSourceSnapshotId!==output.sourceSnapshotId||current.contentReuse?.policy!=='decoded-containers-byte-identical'||
        !audit.expressionSource||!audit.selectedEntries?.length&&!(discoveredNativeEffects&&audit.sets?.length))
      throw new Error('属性增量必须绑定当前有限图');
     if(discoveredNativeEffects&&[...audit.gradeSkills,...audit.sets].some(p=>!p.supported||p.issues.length||
          p.nativeSkillProperties&&!boundSkillProperties(p)||p.nativeDamageProperties&&!boundDamageGraph(p)||
          p.nativeTimedTargetBreak&&!boundTimedTargetBreak(p)||
           p.nativeInitialProperties&&!boundInitialProperties(p)||
          !(boundSkillProperties(p)||discoveredTeamEffects&&(boundInitialProperties(p)||boundAfterHealEffects(p)||boundSwitchProperties(p)||
            boundAfterGetGraph(p)||boundDiscoveredAfterGetSp(p)||boundCriticalGraph(p)||boundDamageGraph(p)||
            boundTimedTargetBreak(p)||boundDiscoveredOwnedBuff(p)))))
      throw new Error('批量队伍效果需要完整的事件、收件人和原始载荷图');
    if(discoveredFixedScene&&(audit.sets?.length||audit.gradeSkills.some(p=>!boundFixedSceneLoadout(p))))
      throw new Error('固定 Boss 装配投影缺少实际根、载荷或作用域依据');
    const accumulatedOnlyAudit=eventIndex>=0&&audit.gradeSkills.length>0&&audit.gradeSkills.every(p=>p.supported&&boundAccumulatedOnly(p));
    if(audit.gradeSkills.some(p=>p.supported&&boundAccumulatedOnly(p))&&!accumulatedOnlyAudit)
      throw new Error('纯累计消耗根需要单独按原生记录器增量');
    const nativeTriggerSets=eventIndex>=0?(audit.sets??[]).filter(p=>p.supported&&(boundBeforeSkillPartyProperty(p)||boundBeforeSkillSharedShield(p)||
       boundBeforeSkillSelfProperty(p)||boundSkillProperties(p)||boundAfterHealEffects(p)||boundSwitchProperties(p)||boundCriticalGraph(p)||boundDamageGraph(p)||
         boundAnyOwnedBuff(p)||boundAfterGetSp(p)||boundAfterGetGraph(p)||boundTimedEffect(p)||boundAcquisition(p)||boundMarkers(p)||boundDamageChain(p)||boundDefeat(p)||boundFixedBattle(p)||boundTimedTargetBreak(p)||boundInitialProperties(p))):[];
    const eventProfiles=[...audit.gradeSkills,...nativeTriggerSets];
    const acquisitionAudit=eventIndex>=0&&eventProfiles.length>0&&eventProfiles.every(p=>p.supported&&boundAcquisition(p));
    const markerOnlyAudit=eventIndex>=0&&eventProfiles.length>0&&eventProfiles.every(p=>p.supported&&boundMarkers(p));
    const damageChainAudit=eventIndex>=0&&eventProfiles.length>0&&eventProfiles.every(p=>p.supported&&boundDamageChain(p));
    const battleReferenceAudit=eventIndex>=0&&eventProfiles.length>0&&eventProfiles.every(p=>p.supported&&(boundDefeat(p)||boundFixedBattle(p)));
    const hasFixedBattle=eventProfiles.some(boundFixedBattle);
    const timedPolicies=new Set(eventProfiles.map(p=>timedProgram(p)?.policy));
    const timedOnlyAudit=eventIndex>=0&&timedPolicies.size===1&&eventProfiles.every(p=>p.supported&&boundTimedEffect(p));
    const rootOnlyAudit=accumulatedOnlyAudit||timedOnlyAudit||markerOnlyAudit||damageChainAudit||battleReferenceAudit;
    if(eventProfiles.some(p=>p.supported&&boundTimedEffect(p))&&!timedOnlyAudit)throw new Error('原生计时效果需要同类来源增量');
    let refreshed=0;
    for(const p of eventProfiles){
       const targetBreak=boundTimedTargetBreak(p);
       const shape=persistentIndex>=0?p.initialEffects?.length&&!p.rules.length:rootOnlyAudit||acquisitionAudit||boundInitialProperties(p)||boundSkillProperties(p)||boundAfterGetProperty(p)||boundAfterGetSp(p)||boundAfterHealEffects(p)||boundSwitchProperties(p)||boundCriticalGraph(p)||boundDamageGraph(p)||boundBeforeSkillPartyPayload(p)||boundAfterSkillPartyEffects(p)||boundBeforeDamageProperty(p)||boundAfterDamageProperty(p)||boundAfterDamageOwnedBuff(p)||
        !p.initialEffects?.length&&p.rules.length&&p.rules.every(r=>r.triggerKind==='event'&&[5,6].includes(r.eventType)&&
          r.registrationTargetType===0&&r.counterLimit===-1&&r.conditions.every(c=>c.conditionParam1===11||
            c.conditionParam1===6&&r.eventType===6&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>=0||
            c.conditionParam1===10000&&Object.values(c.nativeOwnerQueries??{}).length>0&&
            Object.values(c.nativeOwnerQueries).every(q=>q.policy==='source-native-self-common-layer-reference')));
       if(!discoveredFixedScene&&!targetBreak&&(!p.supported||p.issues.length||!shape||p.nativeAccumulatedConsume&&!boundAccumulatedConsume(p)||
          !rootOnlyAudit&&!boundProperties(p)&&!boundAnyOwnedBuff(p)&&!boundBeforeSkillPartyPayload(p)&&!boundAfterSkillPartyEffects(p)&&!boundAfterGetSp(p)&&!boundAfterHealEffects(p)))continue;
      const candidates=p.setId==null?output.gradeSkills.filter(old=>old.skillEntryId===p.skillEntryId&&old.level===p.level&&old.entryRowId===p.entryRowId&&old.subSkillId===p.subSkillId):
        output.sets.filter(old=>old.setId===p.setId&&old.pieces===p.pieces&&old.skillId===p.skillId&&old.level===p.level&&old.subSkillId===p.subSkillId);
      if(candidates.length!==1)throw new Error('属性增量没有唯一当前条目');
      const current=candidates[0];
       if(boundInitialProperties(p)){
         // The source graph claims the same preload; retain the old explicit
         // input for calls without an initialized native world.
         const stableEffect=e=>[sourceKeyOf(e.source),e.targetType,e.durationMs,e.clearType,e.modifiers];
         if(current.initialEffects?.length&&(
            JSON.stringify(current.initialEffects.map(stableEffect))!==JSON.stringify(p.initialEffects.map(stableEffect))||
            JSON.stringify(current.overrides)!==JSON.stringify(p.overrides)))
           throw new Error('开场属性原生图与当前已接档位不一致');
         if(current.initialEffects?.length&&current.supported&&!current.rules.length){
           current.nativeInitialProperties=structuredClone(p.nativeInitialProperties);
           refreshed++;
           continue;
         }
       }
      if(discoveredFixedScene){
         if(current.automaticSupported||current.controlledAutomaticSupported)
           throw new Error('固定场景投影不能取代已支持的自动装配效果');
         if(current.supported){
           // Explicit receive-event rules can coexist with scoped no-incoming
           // admission. Keep the existing input and payload untouched.
           const roots=current.initialElementSources;
           if(!current.controlSource||sourceKeyOf(current.controlSource)!==sourceKeyOf(p.controlSource)||
             roots?.length!==p.initialElementSources.length||
             roots.some((ref,index)=>sourceKeyOf(ref)!==sourceKeyOf(p.initialElementSources[index]))||
             JSON.stringify(current.overrides)!==JSON.stringify(p.overrides))
             throw new Error('固定场景投影与已有显式来源不一致');
         }else for(const key of ['initialElementSources','controlSource','overrides'])current[key]=structuredClone(p[key]);
         current.nativeFixedSceneEffects=structuredClone(p.nativeFixedSceneEffects);
        refreshed++;
        continue;
      }
      // Keep the old, already verified native bindings during incremental discovery.
      if(discoveredNativeEffects&&p.nativeSkillProperties&&(current.nativeBeforeSkillEffects||current.nativeAfterSkillEffects||
        current.nativeOwnedBuff||current.nativeAccumulatedConsume&&!p.nativeAccumulatedConsume)){
        refreshed++;
        continue;
      }
      const displayEffect=boundBeforeSkillPartyProperty(p)?current.rules?.[0]?.effects?.find(e=>e.elementId===p.rules[0].effects[0].elementId):null;
      const names=discoveredNativeEffects?new Map(current.rules.flatMap(r=>r.effects.map(e=>[sourceKeyOf(e.source),e.name]))):null;
      for(const key of ['supported','rules','issues','controlSource','initialElementSources','overrides','sourceWarnings'])current[key]=structuredClone(p[key]);
      if(displayEffect?.name!=null)current.rules[0].effects[0].name=displayEffect.name;
      if(names)for(const r of current.rules)for(const e of r.effects)if(names.get(sourceKeyOf(e.source))!=null)e.name=names.get(sourceKeyOf(e.source));
      if(p.nativeSkillProperties){
        current.nativeSkillProperties=structuredClone(p.nativeSkillProperties);
        // The same raw stop listener is now preloaded by the actor runtime.
        // Do not also leave its previous stop callback subscribed.
        if(current.nativeAfterSkillProperty&&current.rules.every(r=>r.eventType===6&&
            p.nativeSkillProperties.rootSources.some(ref=>sourceKeyOf(ref)===sourceKeyOf(r.source))))
          delete current.nativeAfterSkillProperty;
      }
      if(p.nativeAfterHealEffects)current.nativeAfterHealEffects=structuredClone(p.nativeAfterHealEffects);
      if(p.nativeSwitchProperties)current.nativeSwitchProperties=structuredClone(p.nativeSwitchProperties);
      if(p.nativeCriticalProperties)current.nativeCriticalProperties=structuredClone(p.nativeCriticalProperties);
      if(p.nativeDamageProperties)current.nativeDamageProperties=structuredClone(p.nativeDamageProperties);
       if(targetBreak)current.nativeTimedTargetBreak=structuredClone(p.nativeTimedTargetBreak);
      if(p.initialEffects)current.initialEffects=structuredClone(p.initialEffects);
      if(p.sourceLifetimeReference)current.sourceLifetimeReference=structuredClone(p.sourceLifetimeReference);
      if(p.nativeOwnedBuff)current.nativeOwnedBuff=structuredClone(p.nativeOwnedBuff);
      if(p.nativeOwnerQuerySources)current.nativeOwnerQuerySources=structuredClone(p.nativeOwnerQuerySources);
      if(p.nativeOwnerEffectSources)current.nativeOwnerEffectSources=structuredClone(p.nativeOwnerEffectSources);
      if(p.nativeAfterDamageProperty)current.nativeAfterDamageProperty=structuredClone(p.nativeAfterDamageProperty);
      if(p.nativeBeforeDamageProperty)current.nativeBeforeDamageProperty=structuredClone(p.nativeBeforeDamageProperty);
      if(p.rootInjectionBranches)current.rootInjectionBranches=structuredClone(p.rootInjectionBranches);
      if(p.nativeBeforeSkillEffects)current.nativeBeforeSkillEffects=structuredClone(p.nativeBeforeSkillEffects);
      if(p.nativeAfterSkillEffects)current.nativeAfterSkillEffects=structuredClone(p.nativeAfterSkillEffects);
      if(p.nativeAfterGetEffects)current.nativeAfterGetEffects=structuredClone(p.nativeAfterGetEffects);
      if(p.nativeAccumulatedConsume)current.nativeAccumulatedConsume=structuredClone(p.nativeAccumulatedConsume);
      if(p.nativeTimedDamage)current.nativeTimedDamage=structuredClone(p.nativeTimedDamage);
      if(p.nativeTimedProperty)current.nativeTimedProperty=structuredClone(p.nativeTimedProperty);
      if(p.nativeAcquisitionEffects)current.nativeAcquisitionEffects=structuredClone(p.nativeAcquisitionEffects);
      if(p.nativeMarkerEffects)current.nativeMarkerEffects=structuredClone(p.nativeMarkerEffects);
      if(p.nativeDamageChainEffects)current.nativeDamageChainEffects=structuredClone(p.nativeDamageChainEffects);
      if(p.nativeOnDefeatEffects)current.nativeOnDefeatEffects=structuredClone(p.nativeOnDefeatEffects);
      if(p.nativeFixedBattleEffects)current.nativeFixedBattleEffects=structuredClone(p.nativeFixedBattleEffects);
      if(p.nativeAfterSkillProperty)current.nativeAfterSkillProperty=structuredClone(p.nativeAfterSkillProperty);
       if(p.nativeInitialProperties)current.nativeInitialProperties=structuredClone(p.nativeInitialProperties);
      current.automaticIssues=current.automaticIssues.filter(i=>!['source-expression-incomplete','empty-effect-profile'].includes(i));
      current.controlledAutomaticIssues=current.controlledAutomaticIssues.filter(i=>!['source-expression-incomplete','empty-effect-profile'].includes(i));
      refreshed++;
    }
    if(!refreshed)throw new Error('有限图中没有可接入的属性');
    const eventTypes=[...new Set(eventProfiles.filter(p=>p.supported).flatMap(p=>p.rules.map(r=>r.eventType)))];
    if(eventIndex>=0&&!discoveredNativeEffects&&!discoveredFixedScene&&!rootOnlyAudit&&!acquisitionAudit&&(eventTypes.length!==1||![5,6].includes(eventTypes[0])&&
      !(eventTypes[0]===10&&eventProfiles.every(p=>boundAfterGetProperty(p)||boundAfterGetSp(p)))&&
      !(eventTypes[0]===1&&audit.gradeSkills.every(boundBeforeDamageProperty))&&
      !(eventTypes[0]===2&&audit.gradeSkills.every(p=>boundAfterDamageProperty(p)||boundAfterDamageOwnedBuff(p)))))throw new Error('技能事件增量需要同一种已接回调');
    const hasOwnedBuff=audit.gradeSkills.some(boundOwnedBuff);
    const hasAfterDamageOwnedBuff=audit.gradeSkills.some(boundAfterDamageOwnedBuff);
    const hasBeforeDamageProperty=audit.gradeSkills.some(boundBeforeDamageProperty);
    const hasBeforeDamagePartyProperty=audit.gradeSkills.some(boundBeforeDamagePartyProperty);
    const hasBeforeSkillPartyEffects=eventProfiles.some(boundBeforeSkillPartyEffects);
    const hasBeforeSkillSharedShield=eventProfiles.some(boundBeforeSkillSharedShield);
    const hasAfterSkillPartyEffects=audit.gradeSkills.some(boundAfterSkillPartyEffects);
    const hasAfterGetSp=eventProfiles.some(boundAfterGetSp);
    const hasOwnerQueries=audit.gradeSkills.some(p=>p.nativeOwnerQuerySources?.length);
    const sourceKey=discoveredFixedScene?'fixedSceneLoadoutEffects':discoveredTeamEffects?'discoveredTeamEffects':discoveredSkillProperties?'discoveredSkillProperties':battleReferenceAudit?(hasFixedBattle?'fixedBattleEffects':'settledDefeatHealing'):damageChainAudit?'damageChains':markerOnlyAudit?'markerConsumption':acquisitionAudit?'acquisitionProperties':timedOnlyAudit?(eventProfiles[0].nativeTimedProperty?'timedOwnerProperties':'timedDamageWindows'):accumulatedOnlyAudit?'accumulatedConsumeProperties':persistentIndex>=0?'persistentProperties':hasAfterGetSp?'afterGetSp':eventTypes[0]===10?'afterGetProperties':hasAfterSkillPartyEffects?'afterSkillPartyEffects':hasBeforeSkillSharedShield?'beforeSkillNativePayloads':hasBeforeSkillPartyEffects?'beforeSkillPartyEffects':hasBeforeDamagePartyProperty?'beforeDamagePartyProperties':hasBeforeDamageProperty?'beforeDamageProperties':hasAfterDamageOwnedBuff?'afterDamageOwnedBuffs':eventTypes[0]===2?'afterDamageProperties':hasOwnerQueries?'afterSkillOwnerQueries':hasOwnedBuff?'beforeSkillOwnedBuffs':eventTypes[0]===5?'beforeSkillProperties':'afterSkillProperties',prior=output.source[sourceKey];
    output.source[sourceKey]={dataBuild:audit.dataBuild,evidence:audit.expressionSource,profileAudit:file,
      profileAudits:[...new Set([...(prior?.profileAudits??[]),...(prior?.profileAudit?[prior.profileAudit]:[]),file])],
      entries:[...new Set([...(prior?.entries??[]),...audit.gradeSkills.filter(p=>p.supported).map(p=>p.skillEntryId)])],
      ...(nativeTriggerSets.length?{sets:[...new Set([...(prior?.sets??[]),...nativeTriggerSets.map(p=>p.setId)])]}:{}),
      ...(eventIndex>=0?{policy:battleReferenceAudit?(hasFixedBattle?'source-fixed-battle-loadout-reference':eventProfiles[0].nativeOnDefeatEffects.policy):damageChainAudit?eventProfiles[0].nativeDamageChainEffects.policy:markerOnlyAudit?eventProfiles[0].nativeMarkerEffects.policy:acquisitionAudit?eventProfiles[0].nativeAcquisitionEffects.policy:timedOnlyAudit?timedProgram(eventProfiles[0]).policy:accumulatedOnlyAudit?'source-controlled-hero-shared-consume-reference':hasAfterGetSp?'source-after-element-get-sp-reference':eventTypes[0]===10?'source-native-element-get-reference':hasAfterSkillPartyEffects?'source-after-skill-party-effects-reference':hasBeforeSkillSharedShield?'source-owner-before-skill-reference':hasBeforeSkillPartyEffects?'source-before-skill-party-effects-reference':hasBeforeDamagePartyProperty?'source-before-damage-party-property-reference':hasBeforeDamageProperty?'source-before-damage-self-property-reference':hasAfterDamageOwnedBuff?'source-self-owned-buff-after-damage-reference':eventTypes[0]===2?'source-after-damage-self-property-reference':hasOwnedBuff?'source-self-owned-buff-before-skill-reference':eventTypes[0]===5?'source-owner-before-skill-reference':'source-main-player-stop-reference'}:{})};
  }
  if(discoveredSkillProperties)output.source.discoveredSkillProperties.policy='source-skill-property-graph-reference';
  if(discoveredTeamEffects)output.source.discoveredTeamEffects.policy='source-native-team-effect-discovery';
  if(discoveredFixedScene)Object.assign(output.source.fixedSceneLoadoutEffects,{policy:'source-fixed-boss-effect-graph-reference',
    entries:[...new Set(output.gradeSkills.filter(p=>p.nativeFixedSceneEffects).map(p=>p.skillEntryId))]});
  const changed=[];
  for(const p of [...output.sets,...output.gradeSkills]){
    const before=[p.automaticSupported,p.controlledAutomaticSupported];
    const ownedLayerTimer=boundOwnedLayerTimer(p)&&boundSkillProperties(p);
    const available=allowed=>ownedLayerTimer||boundAcquisition(p)||(p.rules??[]).every(r=>r.triggerKind==='event'&&allowed.includes(r.eventType)&&
      (r.eventType!==10||boundAfterGetGraph(p)||boundAfterGetSp(p))&&(r.eventType!==44||boundAfterHealEffects(p))&&(r.eventType!==34||boundSwitchProperties(p)));
    // TriggerCounter.GetTriggerCount reads triggerCounter for TriggerEvent;
    // triggerFrequency belongs to TimeEvent and does not limit these events.
    if(ownedLayerTimer||(p.rules??[]).every(r=>r.triggerKind==='event'&&r.counterLimit===-1)){
      p.automaticIssues=p.automaticIssues.filter(i=>i!=='finite-trigger-lifecycle-pending');
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='finite-trigger-lifecycle-pending');
    }
    if(available(automaticEvents))p.automaticIssues=p.automaticIssues.filter(i=>i!=='native-event-stream-pending');
    if(available(controlledEvents))p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='native-event-stream-pending');
    if(p.supported&&hasBoundTargetConditions(p.rules??[])){
      p.automaticIssues=p.automaticIssues.filter(i=>i!=='target-element-ledger-pending');
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='target-element-ledger-pending');
    }
    if(p.supported&&(boundProperties(p)||boundAccumulatedOnly(p)||boundTimedEffect(p)||boundMarkers(p)||boundDamageChain(p)||boundAfterGetSp(p))){
      p.automaticIssues=p.automaticIssues.filter(i=>i!=='native-property-binding-pending');
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='native-property-binding-pending');
    }
    if(p.supported&&(boundAfterHealEffects(p)||boundAfterGetSp(p))){
      p.automaticIssues=p.automaticIssues.filter(i=>i!=='non-property-effect-scheduling-pending');
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='non-property-effect-scheduling-pending');
    }
    if(p.supported&&(boundAnyOwnedBuff(p)||boundBeforeSkillPartyPayload(p))){
      p.automaticIssues=p.automaticIssues.filter(i=>!['native-property-binding-pending','non-property-effect-scheduling-pending'].includes(i));
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>!['native-property-binding-pending','non-property-effect-scheduling-pending'].includes(i));
    }
    if(p.supported&&boundThreeValueTiming(p.rules??[])){
      p.automaticIssues=p.automaticIssues.filter(i=>i!=='three-value-output-event-timing-pending');
      p.controlledAutomaticIssues=p.controlledAutomaticIssues.filter(i=>i!=='three-value-output-event-timing-pending');
    }
    p.automaticSupported=p.supported&&p.automaticIssues.length===0;
    p.controlledAutomaticSupported=p.supported&&p.controlledAutomaticIssues.length===0;
    for(const r of p.rules??[])if(r.eventType===25)for(const e of r.effects)if(e.name?.includes('暴击率')&&e.modifiers?.some(m=>m.attributeId===8)&&!e.modifiers.some(m=>m.attributeId===7)){
      e.sourceDebugName??=e.name;e.name=e.name.replaceAll('暴击率','暴击伤害');
    }
    if(before[0]!==p.automaticSupported||before[1]!==p.controlledAutomaticSupported)
      changed.push({setId:p.setId,entry:p.skillEntryId,level:p.level,automatic:p.automaticSupported,controlled:p.controlledAutomaticSupported});
  }
  const definitionIndex=process.argv.indexOf('--native-element-definitions');
  if(definitionIndex>=0){
    const definitions=JSON.parse(await readFile(process.argv[definitionIndex+1],'utf8')),required=new Set(),ownedRequired=new Set(),afterOwnedRequired=new Set(),beforeSkillRequired=new Set(),afterSkillRequired=new Set(),beforeDamageRequired=new Set(),beforeDamagePartyRequired=new Set(),damageRequired=new Set(),targetRequired=new Map(),
      priorDefinitions=output.nativeElementDefinitions??[];
    if(discoveredSkillProperties&&definitions.sourceBuild!==output.source.discoveredSkillProperties.dataBuild)
      throw new Error('批量技能属性的原生定义必须来自同一当前容器');
    if(discoveredTeamEffects&&definitions.sourceBuild!==output.source.discoveredTeamEffects.dataBuild)
      throw new Error('批量队伍效果的原生定义必须来自同一当前容器');
    if(discoveredFixedScene&&definitions.sourceBuild!==output.source.fixedSceneLoadoutEffects.dataBuild)
      throw new Error('固定场景装配定义必须来自同一当前容器');
     for(const p of [...output.sets,...output.gradeSkills])if(boundInitialProperties(p))
       for(const ref of p.nativeInitialProperties.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.nativeSkillProperties)
      for(const ref of p.nativeSkillProperties.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.nativeAfterHealEffects)
      for(const ref of p.nativeAfterHealEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.nativeSwitchProperties)
      for(const ref of p.nativeSwitchProperties.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.nativeCriticalProperties)
      for(const ref of p.nativeCriticalProperties.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.nativeDamageProperties)
      for(const ref of p.nativeDamageProperties.elementSources)required.add(sourceKeyOf(ref));
     for(const p of [...output.sets,...output.gradeSkills])if(p.nativeTimedTargetBreak)
       for(const ref of p.nativeTimedTargetBreak.elementSources)required.add(sourceKeyOf(ref));
    for(const p of output.gradeSkills)if(p.nativeFixedSceneEffects)
      for(const ref of p.nativeFixedSceneEffects.elementSources)required.add(sourceKeyOf(ref));
    const targetIndex=process.argv.indexOf('--native-target-definitions'),targetDefinitions=targetIndex<0?null:JSON.parse(await readFile(process.argv[targetIndex+1],'utf8'));
    const ownerIndex=process.argv.indexOf('--native-owner-query-definitions'),ownerDefinitions=ownerIndex<0?null:JSON.parse(await readFile(process.argv[ownerIndex+1],'utf8'));
    if(targetDefinitions&&targetDefinitions.sourceSnapshotId!=='cn-pc-'+output.source.afterDamageProperties.dataBuild+'-planning')throw new Error('目标条件定义需要当前快照');
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&(p.rules??[]).some(r=>r.eventType===10)&&boundProperties(p))
      for(const r of p.rules){required.add(`${r.source.assetPath}|${r.source.localId}`);for(const e of r.effects)required.add(`${e.source.assetPath}|${e.source.localId}`);}
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&(boundAfterGetSp(p)||boundAfterGetGraph(p)))
      for(const ref of p.nativeAfterGetEffects.elementSources)required.add(`${ref.assetPath}|${ref.localId}`);
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&(boundTimedEffect(p)||boundOwnedLayerTimer(p)))
      for(const ref of timedProgram(p).elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundAcquisition(p))
      for(const ref of p.nativeAcquisitionEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundMarkers(p))
      for(const ref of p.nativeMarkerEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundDamageChain(p))
      for(const ref of p.nativeDamageChainEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundDefeat(p))
      for(const ref of p.nativeOnDefeatEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundFixedBattle(p))
      for(const ref of p.nativeFixedBattleEffects.elementSources)required.add(sourceKeyOf(ref));
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundOwnedBuff(p))for(const ref of p.nativeOwnedBuff.elementSources){
      const key=`${ref.assetPath}|${ref.localId}`;required.add(key);ownedRequired.add(key);
    }
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundAfterDamageOwnedBuff(p))for(const ref of p.nativeOwnedBuff.elementSources){
      const key=`${ref.assetPath}|${ref.localId}`;required.add(key);afterOwnedRequired.add(key);
    }
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundBeforeSkillPartyEffects(p))for(const ref of p.nativeBeforeSkillEffects.elementSources){
      const key=`${ref.assetPath}|${ref.localId}`;required.add(key);beforeSkillRequired.add(key);
    }
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundBeforeSkillSharedShield(p))
      for(const ref of p.nativeBeforeSkillEffects.elementSources)required.add(`${ref.assetPath}|${ref.localId}`);
    for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&boundBeforeSkillSelfProperty(p))
      for(const ref of p.nativeBeforeSkillEffects.elementSources)required.add(`${ref.assetPath}|${ref.localId}`);
    for(const p of output.gradeSkills)if(p.supported&&boundAfterSkillPartyEffects(p))for(const ref of p.nativeAfterSkillEffects.elementSources){
      const key=`${ref.assetPath}|${ref.localId}`;required.add(key);afterSkillRequired.add(key);
    }
    for(const p of output.gradeSkills)if(p.supported){
      if(boundAccumulatedConsume(p))for(const ref of p.nativeAccumulatedConsume.elementSources)required.add(`${ref.assetPath}|${ref.localId}`);
      if(p.nativeAfterSkillProperty?.policy==='source-main-player-stop-property-reference'){
        if(p.nativeAfterSkillProperty.skillDefinition?.id!==p.skillId)throw new Error('实际停止属性缺少当前技能定义');
        for(const ref of p.nativeAfterSkillProperty.elementSources)required.add(`${ref.assetPath}|${ref.localId}`);
      }
      for(const ref of [...(p.nativeOwnerEffectSources??[]),...(p.nativeOwnerQuerySources??[])])required.add(`${ref.assetPath}|${ref.localId}`);
      if(boundBeforeDamageProperty(p))for(const ref of p.nativeBeforeDamageProperty.elementSources){
        const key=`${ref.assetPath}|${ref.localId}`;required.add(key);(boundBeforeDamagePartyProperty(p)?beforeDamagePartyRequired:beforeDamageRequired).add(key);
      }
      if(boundAfterDamageProperty(p))for(const ref of p.nativeAfterDamageProperty.elementSources){
        const key=`${ref.assetPath}|${ref.localId}`;required.add(key);damageRequired.add(key);
      }
      for(const ref of [...(p.nativeAfterDamageProperty?.targetElementSources??[]),...(p.nativeDamageProperties?.targetElementSources??[])]){
        const key=`${ref.source.assetPath}|${ref.source.localId}`;required.add(key);targetRequired.set(key,ref.elementId);
      }
    }
    const rows=[...new Map([...priorDefinitions,...definitions.records,...(targetDefinitions?.objects??[]),...(ownerDefinitions?.objects??[])].map(r=>[`${r.source.assetPath}|${r.source.localId}`,r])).values()]
      .filter(r=>required.has(`${r.source.assetPath}|${r.source.localId}`));
    if(new Set(rows.map(r=>`${r.source.assetPath}|${r.source.localId}`)).size!==required.size)throw new Error('当前获取事件缺少原始元素定义');
    output.nativeElementDefinitions=rows.map(r=>{
      const key=`${r.source.assetPath}|${r.source.localId}`,prior=priorDefinitions.find(o=>`${o.source.assetPath}|${o.source.localId}`===key);
      return prior&&JSON.stringify(prior.data)===JSON.stringify(r.data)&&JSON.stringify(prior.source)===JSON.stringify(r.source)?prior:{source:r.source,data:r.data,key};
    });
    const definitionsUnchanged=(source,required)=>source?.elementSources?.length===required.size&&source.elementSources.every(key=>required.has(key)&&
      ['data','source'].every(field=>JSON.stringify(priorDefinitions.find(o=>`${o.source.assetPath}|${o.source.localId}`===key)?.[field])===
        JSON.stringify(rows.find(o=>`${o.source.assetPath}|${o.source.localId}`===key)?.[field])));
    if(ownedRequired.size){if(!definitionsUnchanged(output.nativeOwnedBuffDefinitionsSource,ownedRequired))output.nativeOwnedBuffDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...ownedRequired],scope:'当前有限装配父子Buff原生定义；原获取定义来源保留'};}
    else output.nativeElementDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],scope:'当前原生获取回调与属性定义'};
    if(afterOwnedRequired.size&&!definitionsUnchanged(output.nativeAfterDamageOwnedBuffDefinitionsSource,afterOwnedRequired))output.nativeAfterDamageOwnedBuffDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...afterOwnedRequired],policy:'source-self-owned-buff-after-damage-reference'};
    if(beforeDamageRequired.size&&!definitionsUnchanged(output.nativeBeforeDamagePropertyDefinitionsSource,beforeDamageRequired))output.nativeBeforeDamagePropertyDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...beforeDamageRequired],policy:'source-before-damage-self-property-reference'};
    if(beforeDamagePartyRequired.size&&!definitionsUnchanged(output.nativeBeforeDamagePartyPropertyDefinitionsSource,beforeDamagePartyRequired))output.nativeBeforeDamagePartyPropertyDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...beforeDamagePartyRequired],policy:'source-before-damage-party-property-reference'};
    if(beforeSkillRequired.size&&!definitionsUnchanged(output.nativeBeforeSkillEffectDefinitionsSource,beforeSkillRequired))output.nativeBeforeSkillEffectDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...beforeSkillRequired],policy:'source-before-skill-party-effects-reference'};
    if(afterSkillRequired.size&&!definitionsUnchanged(output.nativeAfterSkillEffectDefinitionsSource,afterSkillRequired))output.nativeAfterSkillEffectDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...afterSkillRequired],policy:'source-after-skill-party-effects-reference'};
    if(damageRequired.size&&!definitionsUnchanged(output.nativeAfterDamagePropertyDefinitionsSource,damageRequired))output.nativeAfterDamagePropertyDefinitionsSource={dataBuild:definitions.sourceBuild,evidence:process.argv[definitionIndex+1],
      elementSources:[...damageRequired],policy:'source-after-damage-self-property-reference'};
    if(targetRequired.size){
      if(rows.filter(o=>targetRequired.has(`${o.source.assetPath}|${o.source.localId}`)).some(o=>o.source.type!=='ConfigTBuffElementParams'||
          o.data.fields.elementConfigId!==targetRequired.get(`${o.source.assetPath}|${o.source.localId}`)))throw new Error('目标条件原始定义与ID不符');
      if(targetDefinitions)output.nativeTargetConditionDefinitionsSource={sourceSnapshotId:targetDefinitions.sourceSnapshotId,
        evidence:process.argv[targetIndex+1],elementSources:[...targetRequired.keys()],scope:'目标条件的当前共享定义；不预置实际持有状态'};
    }
  }
  const ownerDefinitionIndex=process.argv.indexOf('--native-owner-query-definitions');
  if(ownerDefinitionIndex>=0){
    const file=process.argv[ownerDefinitionIndex+1],definitions=JSON.parse(await readFile(file,'utf8')),
      required=new Set(output.gradeSkills.filter(p=>p.supported).flatMap(p=>p.nativeOwnerQuerySources??[]).map(r=>`${r.assetPath}|${r.localId}`)),
      rows=definitions.objects.filter(o=>required.has(`${o.source.assetPath}|${o.source.localId}`));
    if(definitions.sourceSnapshotId!=='cn-pc-'+(output.source.beforeDamageProperties?.dataBuild??output.source.afterSkillOwnerQueries?.dataBuild)+'-planning'||rows.length!==required.size||
        rows.some(o=>!resolveCnCommonStackSource(o)))throw new Error('Self查询需要当前已解析的共同Stack定义');
    output.nativeElementDefinitions=[...new Map([...(output.nativeElementDefinitions??[]),...rows].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
    output.nativeOwnerConditionDefinitionsSource={sourceSnapshotId:definitions.sourceSnapshotId,evidence:file,elementSources:[...required],
      policy:'source-native-self-common-layer-reference'};
  }
  if(discoveredTeamEffects||ownerDefinitionIndex>=0){
    // A full source discovery also refreshes existing Self queries. Recover
    // their compatibility metadata from the bound common Stack, not old IDs.
    const definitions=new Map((output.nativeElementDefinitions??[]).map(o=>[sourceKeyOf(o.source),o]));
    for(const p of [...output.sets,...output.gradeSkills])for(const r of p.rules??[])
      for(const c of r.conditions)for(const q of Object.values(c.nativeOwnerQueries??{})){
        const stack=resolveCnCommonStackSource(definitions.get(sourceKeyOf(q.source)));
        if(!stack)throw new Error('Self查询缺少当前共同Stack定义');
        q.element=stack.element;
      }
  }
  if(output.gradeSkills.some(p=>p.supported&&p.nativeOwnerQuerySources?.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId))))throw new Error('Self查询缺少原生定义');
  if(output.gradeSkills.some(p=>p.supported&&p.nativeAfterDamageProperty?.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId))))throw new Error('伤后属性缺少原生定义');
  if(output.gradeSkills.some(p=>p.supported&&p.nativeBeforeDamageProperty?.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId))))throw new Error('伤前属性缺少原生定义');
  if(output.gradeSkills.some(p=>p.automaticSupported&&p.nativeAccumulatedConsume?.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId))))throw new Error('累计消耗缺少原生记录器或子效果定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&timedProgram(p)&&
      (!boundTimedEffect(p)&&!boundOwnedLayerTimer(p)||timedProgram(p).elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type&&
        (ref.type!=='ConfigTStackElementParams'||resolveCnCommonStackSource(o)))))))
    throw new Error('原生计时伤后窗口缺少当前计时器、监听、印记或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeAcquisitionEffects&&
      (!boundAcquisition(p)||p.nativeAcquisitionEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type&&
        (ref.type!=='ConfigTStackElementParams'||resolveCnCommonStackSource(o)))))))
    throw new Error('原生获取事件缺少当前监听、印记或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeMarkerEffects&&
      (!boundMarkers(p)||p.nativeMarkerEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('自有标记消费缺少当前监听、标记、驱散或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeDamageChainEffects&&
      (!boundDamageChain(p)||p.nativeDamageChainEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('伤害链缺少当前原生监听、属性或驱散定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeOnDefeatEffects&&
      (!boundDefeat(p)||p.nativeOnDefeatEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('击杀恢复缺少当前死亡监听或治疗定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeFixedBattleEffects&&
      (!boundFixedBattle(p)||p.nativeFixedBattleEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
        sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('在战周期装配缺少当前计时、受击监听或载荷定义');
  if([...output.sets,...output.gradeSkills].some(p=>(p.automaticSupported||p.controlledAutomaticSupported)&&p.nativeBeforeSkillEffects?.policy==='source-before-skill-self-property-reference'&&
      (!boundBeforeSkillSelfProperty(p)||p.nativeBeforeSkillEffects.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId)))))
    throw new Error('重击开始属性缺少原生触发器或子效果定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeBeforeSkillEffects?.policy==='source-before-skill-party-effects-reference'&&
      (!boundBeforeSkillPartyEffects(p)||p.nativeBeforeSkillEffects.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId)))))
    throw new Error('技能开始队伍效果缺少原生触发器或子效果定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeBeforeSkillEffects?.policy==='source-before-skill-shared-shield-reference'&&
      (!boundBeforeSkillSharedShield(p)||p.nativeBeforeSkillEffects.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>o.source.assetPath===s.assetPath&&o.source.localId===s.localId)))))
    throw new Error('技能开始共享盾缺少原生触发器或子效果定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.supported&&p.nativeAfterGetEffects&&
      (!(boundAfterGetSp(p)||boundAfterGetGraph(p))||p.nativeAfterGetEffects.elementSources.some(s=>
      !output.nativeElementDefinitions?.some(o=>sourceKeyOf(o.source)===sourceKeyOf(s)&&o.source.type===s.type)))))
    throw new Error('获取元素效果缺少原生触发器或子效果定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeSkillProperties&&(!boundSkillProperties(p)||
    p.nativeSkillProperties.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('批量技能属性缺少当前原生触发器或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeAfterHealEffects&&(!boundAfterHealEffects(p)||
    p.nativeAfterHealEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('治疗后效果缺少当前原生触发器或载荷定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeSwitchProperties&&(!boundSwitchProperties(p)||
    p.nativeSwitchProperties.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('切入属性缺少当前原生触发器或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeCriticalProperties&&(!boundCriticalGraph(p)||
    p.nativeCriticalProperties.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('会心属性缺少当前原生触发器或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeDamageProperties&&(!boundDamageGraph(p)||
    p.nativeDamageProperties.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type))||
    p.nativeDamageProperties.targetElementSources?.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref.source)&&o.source.type===ref.source.type&&o.data.fields.elementConfigId===ref.elementId)))))
    throw new Error('伤害属性缺少当前原生触发器或属性定义');
  if([...output.sets,...output.gradeSkills].some(p=>p.nativeTimedTargetBreak&&(!boundTimedTargetBreak(p)||
    p.nativeTimedTargetBreak.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('限时敌方监听缺少完整当前来源图');
  if(output.gradeSkills.some(p=>p.nativeFixedSceneEffects&&(!boundFixedSceneLoadout(p)||
    p.nativeFixedSceneEffects.elementSources.some(ref=>!output.nativeElementDefinitions?.some(o=>
      sourceKeyOf(o.source)===sourceKeyOf(ref)&&o.source.type===ref.type)))))
    throw new Error('固定场景装配缺少当前原生完整定义');
  if(!previewNativeSupport)await writeFile(new URL('../../src/data/cnPlanningLoadoutEffects.json',import.meta.url),JSON.stringify(output)+'\n');
  console.log(JSON.stringify({previewOnly:previewNativeSupport,sourceSnapshotId:output.sourceSnapshotId,dataBuild:output.dataBuild,changed,
    ...(previewNativeSupport&&process.argv.includes('--include-projection')?{projection:output}:{})}));
}else{
const pathFor=flag=>{const index=process.argv.indexOf(flag);return index<0?null:process.argv[index+1];};
const readInput=async(flag,fallback)=>pathFor(flag)?JSON.parse(await readFile(pathFor(flag),'utf8')):read(fallback);
const audit=await readInput('--audit','./loadout-effect-profiles-2302423.json');
const source=await readInput('--raw-source','./loadout-native-sources-2302423.json');
const logic=await readInput('--skill-logic','./tables/Assets/ResourcesAssets/Config/NewTable/skillsub_logic.json');
const publicIntake=audit.build==='3217420';
const outputPath=pathFor('--output');
if(publicIntake){
  if(!outputPath||audit.dataBuild!=='3217420'||source.build!==audit.build||source.dataBuild!==audit.dataBuild||
      source.sourceSnapshotId!==audit.sourceSnapshotId||logic.source.build!==audit.dataBuild)
    throw new Error('公测装配投影需要同版效果、控制、标签表与独立输出路径');
}else if(audit.dataBuild!=='2302423'||source.dataBuild!=='2302423'||logic.source.build!=='2302423')throw new Error('Current loadout effects required');
const objects=new Map((source.records??source.objects).map(o=>[sourceKeyOf(o.source),o]));

// Public profiles are compiled afresh. Reuse the same source-shape checks as
// historical discovery and only enable an activation with all roots bound.
const nativeProgramChecks={
  nativeInitialProperties:boundInitialProperties,
  nativeCriticalProperties:boundCriticalGraph,nativeAfterHealEffects:boundAfterHealEffects,nativeSwitchProperties:boundSwitchProperties,
  nativeBeforeSkillEffects:p=>boundBeforeSkillPartyPayload(p)||boundBeforeSkillSelfProperty(p),
  nativeAfterSkillEffects:boundAfterSkillPartyEffects,nativeOwnedBuff:boundAnyOwnedBuff,
  nativeAfterGetEffects:p=>boundAfterGetGraph(p)||boundAfterGetSp(p),nativeAccumulatedConsume:boundAccumulatedConsume,
  nativeTimedProperty:p=>boundTimedEffect(p)||boundOwnedLayerTimer(p),nativeTimedDamage:boundTimedEffect,
  nativeBeforeDamageProperty:boundBeforeDamageProperty,nativeAfterDamageProperty:boundAfterDamageProperty,
  nativeAcquisitionEffects:boundAcquisition,nativeMarkerEffects:boundMarkers,nativeDamageChainEffects:boundDamageChain,
  nativeOnDefeatEffects:boundDefeat,nativeFixedBattleEffects:boundFixedBattle,nativeTimedTargetBreak:boundTimedTargetBreak,
  nativeSkillProperties:boundSkillProperties,nativeDamageProperties:boundDamageGraph,
};
const compatibilityPrograms=new Set(['nativeBeforeDamageProperty','nativeAfterDamageProperty']);
const hasDefinitions=program=>program.elementSources?.length>0&&program.elementSources.every(ref=>objects.get(sourceKeyOf(ref))?.source.type===ref.type)&&
  (program.targetElementSources??[]).every(ref=>objects.get(sourceKeyOf(ref.source))?.data.fields.elementConfigId===ref.elementId);
const projectCurrentPrograms=(p,issues,eventIssues,switchIssues)=>{
  const roots=(p.initialElementSources??[]).map(sourceKeyOf),bound=new Set(),registered=new Set();
  for(const [name,check]of Object.entries(nativeProgramChecks)){
    const program=p[name];
    if(!program)continue;
    if(!check(p)||!hasDefinitions(program)){
      delete p[name];
      continue;
    }
    const keys=(program.rootSources??[program.rootSource]).filter(Boolean).map(sourceKeyOf);
    if(!compatibilityPrograms.has(name)){
      // Prefer the more specific handler when discovery recognizes the same
      // authored trigger through both that handler and generic skill rules.
      if(keys.some(key=>registered.has(key))){delete p[name];continue;}
      for(const key of keys)registered.add(key);
    }
    for(const key of keys)bound.add(key);
  }
  if(p.nativeFixedSceneEffects&&(!boundFixedSceneLoadout(p)||!hasDefinitions(p.nativeFixedSceneEffects)))delete p.nativeFixedSceneEffects;
  if(p.supported&&roots.length>0&&roots.every(key=>bound.has(key))){
    delete p.nativeFixedSceneEffects;
    return {automaticIssues:[],controlledAutomaticIssues:[],automaticSupported:true,controlledAutomaticSupported:true};
  }
  const compatibilityRoots=new Set([...(p.initialEffects??[]).map(effect=>effect.source),...p.rules.map(rule=>rule.source)].map(sourceKeyOf));
  if(roots.length===0||roots.some(key=>!bound.has(key)&&!compatibilityRoots.has(key)))issues.push('native-root-scheduling-pending');
  if(bound.size>0)issues.push('mixed-native-and-compatibility-roots-pending');
  const automaticIssues=[...new Set([...issues,...eventIssues])],controlledAutomaticIssues=[...new Set([...issues,...switchIssues])];
  return {automaticIssues,controlledAutomaticIssues,automaticSupported:automaticIssues.length===0,
    controlledAutomaticSupported:controlledAutomaticIssues.length===0};
};
const project=profile=>{
  const p=structuredClone(profile),issues=[],eventIssues=[],switchIssues=[];
  p.rules??=[];
  p.overrides??=[];
  p.initialElementSources??=[];
  if(!p.supported)issues.push('source-expression-incomplete');
  if(p.actorHpReaction)issues.push('actor-shield-reaction-scheduling-pending');
  const effects=[...(p.initialEffects??[])];
  for(const r of p.rules??[]) {
    const lacksNativeStream=r.eventType===10&&!p.supported||r.eventType===44&&!boundAfterHealEffects(p)||r.eventType===34&&!boundSwitchProperties(p);
    if(r.triggerKind!=='event'||!automaticEvents.includes(r.eventType)||lacksNativeStream)eventIssues.push('native-event-stream-pending');
    if(r.triggerKind!=='event'||!controlledEvents.includes(r.eventType)||lacksNativeStream)switchIssues.push('native-event-stream-pending');
    if([34,35].includes(r.eventType)&&r.conditions.some(c=>[8,11,12,13].includes(c.conditionParam1)))
      switchIssues.push('switch-event-condition-binding-pending');
    if(r.counterLimit!==-1||r.triggerKind!=='event'&&r.sourceFrequency!==0)issues.push('finite-trigger-lifecycle-pending');
    if(!hasBoundTargetConditions([r]))issues.push('target-element-ledger-pending');
    if(!boundThreeValueTiming([r]))
      issues.push('three-value-output-event-timing-pending');
    effects.push(...r.effects);
  }
  for(const e of effects) {
    const object=objects.get(`${e.source.assetPath}|${e.source.localId}`);
    e.name=object?.data.fields.elementNameVS?.value;
    if(!boundAfterHealEffects(p)&&(e.kind||!Array.isArray(e.modifiers)||!e.modifiers.length))issues.push('non-property-effect-scheduling-pending');
    for(const m of e.modifiers??[]) {
      if(!boundProperty(e,m))issues.push('native-property-binding-pending');
      if(m.bucket==='dynamicPercent'&&![1,229].includes(m.attributeId))issues.push('native-percent-property-binding-pending');
      if(m.nativeFormula?.formula.some(f=>f.elementType===1))issues.push('property-formula-entity-binding-pending');
    }
  }
  if(!effects.length)issues.push('empty-effect-profile');
  const inherited=[],visited=new Set();
  const visit=uid=>{
    if(!uid?.assetPath||uid.localId==null)return;
    const key=`${uid.assetPath}|${uid.localId}`;if(visited.has(key))return;visited.add(key);
    const object=objects.get(key);if(!object)return;
    const f=object.data.fields;
    if(['ConfigTBuffElementParams','ConfigTStackElementParams','ConfigTGuideMoveStateElementParams','ConfigTPartyStateElementParams'].includes(object.source.type)&&
        f.inheritType?.rawValue!==0)inherited.push(key);
    const walk=value=>{if(!value||typeof value!=='object')return;
      if(value.assetPath&&value.localId!=null){visit(value);return;}
      for(const child of Object.values(value))walk(child);};
    walk(f);
  };
  for(const uid of [...(p.initialElementSources??[]),...p.rules.map(r=>r.source),...effects.map(e=>e.source)])visit(uid);
  if(inherited.length)switchIssues.push('inherited-effect-transfer-pending');
  delete p.sourceBranches;
  if(publicIntake){
    const support=projectCurrentPrograms(p,issues,eventIssues,switchIssues);
    return {...p,...support,controlledInheritedSources:inherited};
  }
  const automaticIssues=[...new Set([...issues,...eventIssues])],controlledIssues=[...new Set([...issues,...switchIssues])];
  return {...p,automaticIssues,automaticSupported:automaticIssues.length===0,
    controlledAutomaticIssues:controlledIssues,controlledAutomaticSupported:controlledIssues.length===0,
    controlledInheritedSources:inherited};
};
const skillTagsByControlId={};
for(const row of logic.rows) {
  if(row.skillTag!==''&&!/^\d+(?:\|\d+)*$/.test(row.skillTag))throw new Error('Skill tag source unresolved');
  if(Object.hasOwn(skillTagsByControlId,row.skillId))throw new Error('Skill tag source ambiguous');
  skillTagsByControlId[row.skillId]=row.skillTag===''?[]:row.skillTag.split('|').map(Number);
}
const output={kind:'cn-equipment-event-effects',build:audit.build,dataBuild:audit.dataBuild,sourceSnapshotId:audit.sourceSnapshotId,
  sets:audit.sets.map(project),gradeSkills:audit.gradeSkills.map(project),skillTagsByControlId,
  source:{nativeObjects:pathFor('--raw-source')??'loadout-native-sources-2302423.json',skillTagTable:logic.source,
    ...(publicIntake?{effectAudit:pathFor('--audit')}:{elementIdCheckerRva:'0x1608fb0',skillTagProviderRva:'0x1a74520'})},
  inputContract:'source-actions-and-damage-output-reference',initialPolicy:'preloaded-source-declared-reference',
  switchInputContract:'source-player-switch-lifecycle-reference',runtimeReadyWithoutEvents:false};
const nativeElementKeys=new Set();
for(const p of [...output.sets,...output.gradeSkills])if(p.supported&&(p.rules??[]).some(r=>r.eventType===10)&&boundProperties(p))
  for(const r of p.rules){nativeElementKeys.add(`${r.source.assetPath}|${r.source.localId}`);for(const e of r.effects)nativeElementKeys.add(`${e.source.assetPath}|${e.source.localId}`);}
output.nativeElementDefinitions=[...objects.values()].filter(o=>publicIntake?o.source.type.endsWith('ElementParams'):nativeElementKeys.has(sourceKeyOf(o.source)))
  .map(o=>({...o,key:`${o.source.assetPath}|${o.source.localId}`}));
if(!publicIntake&&output.nativeElementDefinitions.length!==nativeElementKeys.size)throw new Error('获取事件原始来源不完整');
output.nativeElementDefinitionsSource={dataBuild:source.dataBuild,evidence:pathFor('--raw-source')??'work/cb3-cn-2302423/loadout-native-sources-2302423.json',scope:'装配触发器和实际载荷来源'};
await writeFile(outputPath??new URL('../../src/data/cnPlanningLoadoutEffects.json',import.meta.url),JSON.stringify(output)+'\n');
console.log(JSON.stringify({sets:output.sets.filter(p=>p.automaticSupported).length,
  entries:output.gradeSkills.filter(p=>p.automaticSupported).length,
  xiaoyuSouls:output.gradeSkills.filter(p=>[1900570,1900580].includes(p.skillEntryId)).map(p=>({id:p.skillEntryId,level:p.level,ready:p.automaticSupported,issues:p.automaticIssues}))}));
}
