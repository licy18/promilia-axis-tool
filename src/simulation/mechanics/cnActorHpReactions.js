import { evaluateCnNativeFormula } from './cnNativeFormula';
import { qFromFloat,qFromInt,qAdd,qMul,qDiv,qToInt } from './verifiedCombatFormulaRuntime';
import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { CN_PUBLIC_BETA_BUILD } from '../compiler/cnSourceSnapshot';

// ShieldElement.GetAddShieldHp: shared by equipment reactions and source
// element injections. Inputs for 122..124 are native normalized ratios.
export function resolveCnShieldCapacity({capacity,propertyValues}){
  const bonus=id=>{
    const value=propertyValues?.[id];
    if(!Number.isFinite(value)||!Number.isFinite(Math.fround(value)))throw new Error(`CN shield requires resolved property ${id}`);
    return qFromFloat(value);
  };
  if(!Number.isFinite(capacity))throw new Error('CN shield capacity formula is unresolved');
  const raw=qMul(qMul(qFromFloat(capacity),qAdd(qAdd(qFromInt(1),bonus(124)),bonus(123))),qAdd(qFromInt(1),bonus(122)));
  const amount=Math.max(1,Number(qToInt(raw)));
  if(!Number.isSafeInteger(amount)||amount>2147483647)throw new Error('CN shield amount outside native int32 range');
  return {amount,amountRawQ16:raw.toString()};
}

export function supportsCnCoverValueShield(element){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  return element?.source.type==='ConfigTShieldElementParams'&&f.teamShield===false&&f.snapshot===false&&
    f.calculateType?.rawValue===0&&f.combineType?.rawValue===3&&f.executeTargetType?.rawValue===0&&
    !!p&&Array.isArray(f.shieldParams)&&f.shieldParams.length>0&&(f.shieldParams.length===1||f.shieldParams.length%2===0);
}

// Public-beta 305 reads the caster's MaxHP. Formula 108 uses the receiver.
// Formula 263 reads the original caster for the capacity cap.
export function supportsCnNativeOverlyingTeamShield(element,sourceBuild){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  return element?.source.type==='ConfigTShieldElementParams'&&f.teamShield===true&&f.combineType?.rawValue===4&&
    f.calculateType?.rawValue===0&&f.snapshot===false&&f.elementType?.rawValue===7&&f.executeTargetType?.rawValue===0&&
    f.clearType?.rawValue===0&&f.inheritType?.rawValue===0&&f.mutuallyExclusiveId===0&&f.stateType===0&&!(f.cancelWithTags?.length)&&
    f.combineMaxShieldFuncId===263&&(p?.function_1===108||sourceBuild===CN_PUBLIC_BETA_BUILD&&p?.function_1===305)&&
    p.function_2===12&&p.formulaParamValues[0]>=0&&
    [-1,114514].includes(p.formulaParamValues[1])&&p.formulaParamValues[2]>0&&Array.isArray(f.shieldParams)&&f.shieldParams.length>0&&
    (f.shieldParams.length===1||f.shieldParams.length%2===0);
}

// Invoked only after the shared HP accumulator applies an incoming hit.
// This controller owns reactions, not another HP state or damage calculator.
export function createCnActorHpReactions({profilesByActor,onShield,onMarker,journal}) {
  const clocks=new Map();
  return ({packet,after})=>{
    for(const profile of profilesByActor.get(packet.actorId)??[]) {
      const rule=profile.actorHpReaction,ctx=packet.afterReceiveDamage,hp=after.actorHp;
      if(typeof ctx?.emitted!=='boolean') throw new Error('CN actor HP reaction requires native AfterReceiveDamage emission state');
      if(!ctx.emitted) {journal.push({hitKey:packet.hitKey,actorId:packet.actorId,skillEntryId:profile.skillEntryId,passed:false,reason:'native-event-not-emitted'});continue;}
      if(!ctx||!Number.isFinite(ctx.battleTimeSeconds)||ctx.battleTimeSeconds<0||
          !Array.isArray(ctx.sourceSequencePath)||!ctx.sourceSequencePath.length||!ctx.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
          compareSourceSequencePaths(ctx.sourceSequencePath,packet.sourceSequencePath)<=0||hp?.actorId!==packet.actorId)
        throw new Error('CN actor HP reaction requires bound post-hit source order and native battle clock');
      const key=`${packet.actorId}|${rule.source.assetPath}|${rule.source.localId}`;
      const state=clocks.get(key)??{last:qFromInt(rule.initialLastTriggerSeconds),observed:null};
      const now=qFromFloat(ctx.battleTimeSeconds);
      if(now>9223372036854775807n||state.observed!=null&&now<state.observed) throw new Error('CN reaction battle clock invalid or regressed');
      state.observed=now;clocks.set(key,state);
      const entry={hitKey:packet.hitKey,actorId:packet.actorId,skillEntryId:profile.skillEntryId,level:profile.level,phase:'after-actor-hp'};
      if(now-state.last<qDiv(qFromInt(rule.cooldownMs),qFromInt(1000))) {
        journal.push({...entry,passed:false,reason:'cooldown'});continue;
      }
      const resolver=parameters=>item=>{
        if(item.prefix!==1||item.isFilter) throw new Error('CN reaction property selector unsupported');
        if(item.targetType===1&&item.typeInt===-2&&item.customInt===0) return hp.currentValue;
        if([1,2].includes(item.targetType)&&item.typeInt===5&&item.customInt===0) return hp.maxValue;
        if(item.targetType===1&&item.typeInt===-1&&item.customInt<0) {
          const id=parameters[-item.customInt],count=ctx.externalElementLayers?.[id];
          if(!Number.isSafeInteger(id)||!Number.isSafeInteger(count)||count<0)
            throw new Error(`CN reaction requires explicit external element layers: ${id}`);
          return count;
        }
        throw new Error('CN reaction entity operand unsupported');
      };
      let passed=true;const conditionTrace=[];
      for(const program of rule.conditions) {
        const result=evaluateCnNativeFormula({program,parameters:rule.conditionParameters,resolveProperty:resolver(rule.conditionParameters)});
        conditionTrace.push({formulaId:program.id,value:result.value,trace:result.trace});
        if(qFromFloat(result.value)<=0n) {passed=false;break;}
      }
      if(!passed) {journal.push({...entry,passed:false,reason:'condition',hpAfter:hp.currentValue,conditionTrace});continue;}
      if(hp.currentValue<=0) throw new Error('CN shield reaction at zero HP requires native death-order binding');
      const s=rule.shield;
      const capacity=evaluateCnNativeFormula({program:s.capacityFormula,parameters:s.parameters,resolveProperty:resolver(s.parameters)});
      const lifetime=evaluateCnNativeFormula({program:s.durationFormula,parameters:s.parameters,resolveProperty:resolver(s.parameters)});
      if(lifetime.value!==-1) throw new Error('CN reaction shield lifetime is outside the verified permanent branch');
      const {amount,amountRawQ16}=resolveCnShieldCapacity({capacity:capacity.value,propertyValues:ctx.shieldPropertyValues});
      const id=`cn-actor-reaction:${packet.hitKey}:${profile.skillEntryId}`;
      const identity=source=>({asset:source.assetPath,localId:source.localId,skillEntryId:profile.skillEntryId,skillLevel:profile.level,
        causedByHitKey:packet.hitKey,sourceStatus:'cn-runtime-generated'});
      onShield({id:`${id}:shield`,operation:'grant',targetKind:'actor',targetId:packet.actorId,timeMs:packet.timeMs,
        sourceSequencePath:[...ctx.sourceSequencePath,0],combineMode:'cover',shield:{id:`${id}:shield-instance`,kind:'value',remaining:amount,
          damageTypes:s.damageTypes,elementTypes:s.elementTypes,sourceIdentity:identity(s.source),
          ...(ctx.shieldOrder?{nativeOrder:{...ctx.shieldOrder,elementId:s.elementId}}:{})}});
      const m=rule.marker,path=[...ctx.sourceSequencePath,1];
      onMarker({id:`${id}:marker`,effectId:`cn-equipment:${m.source.assetPath}|${m.source.localId}`,effectName:`品阶词条 ${profile.skillEntryId} 标记`,
        sourceActionId:packet.actionId,sourceActorId:packet.actorId,targetKind:'actor',targetId:packet.actorId,
        operation:'apply',timeMs:packet.timeMs,durationMs:m.durationMs,stackMode:'replace',stackDelta:1,maxStacks:1,
        sourceStatus:'verified-loadout-effect-generated',generatedVerified:true,appliedToCalculators:true,
        confidence:'verified',trackingStatus:'applied',tags:['cn-equipment'],modifiers:[],sourceSequencePath:path,
        sourceIdentity:{...identity(m.source),sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'}});
      state.last=now;
      journal.push({...entry,passed:true,hpAfter:hp.currentValue,maxHp:hp.maxValue,shieldAmount:amount,
        shieldAmountQ16:amountRawQ16,capacityTrace:capacity.trace,conditionTrace});
    }
  };
}
