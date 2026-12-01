import {qFromInt,qFromFloat,qDiv,qSub,qAdd,qMul,qToNumber,qMax} from './verifiedCombatFormulaRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {resolveActiveEffectsAt} from '../runtime/effectRuntimeTimeline';

// CoolDown.Default/Charge share RefreshCoolTime. Source-bound callers provide
// already admitted increments; this controller never evaluates combat effects.
export function createCnSkillCooldownPool({cooldownMs,maximum=0,resolvePeriod}){
  if(!Number.isSafeInteger(cooldownMs)||cooldownMs<0||!Number.isSafeInteger(maximum)||maximum<0)
    throw new Error('冷却池需要实际来源周期与充能上限');
  const charge=maximum>0,basePeriod=qDiv(qFromInt(cooldownMs),qFromInt(1000));
  let count=maximum,remaining=0n;
  const period=()=>resolvePeriod?resolvePeriod():basePeriod;
  const inCd=()=>charge?(count<maximum||remaining>0n):remaining>0n;
  const refresh=delta=>{
    if(charge&&count>=maximum)return;
    remaining=qSub(remaining,delta);
    if(charge&&remaining<=0n&&count<maximum){remaining=period();count++;}
  };
  return {inCd,ready:()=>charge?count>0:remaining<=0n,
    update(deltaSeconds){if(inCd())refresh(qFromFloat(deltaSeconds));},
    modify(value,proportional=false){
      if(!Number.isFinite(value)||typeof proportional!=='boolean')throw new Error('冷却修改需要已求值的原生增量');
      const amount=proportional?qMul(remaining,qFromFloat(value)):qFromFloat(value);
      refresh(-amount);
      return {valueRawQ16:amount.toString(),remainingRawQ16:remaining.toString()};
    },
    setCurrent(value,useBasePeriod=false){
      if(charge||!Number.isFinite(value)||value<0)throw new Error('技能索引冷却设置需要非充能技能和非负剩余时间');
      remaining=useBasePeriod?basePeriod:qFromFloat(value);
    },
    cast(){
      if(charge){if(count<=0)throw new Error('已有动作在充能耗尽时释放');count--;if(remaining<=0n)remaining=period();}
      else{if(remaining>0n)throw new Error('已有动作在来源冷却中释放');remaining=period();}
    },
    snapshot:()=>({count,maximum,ready:charge?count>0:remaining<=0n,remainingMs:qToNumber(remaining)*1000,
      remainingRawQ16:remaining.toString(),cooldownMs,mode:charge?'charge':'default'})};
}

// SkillUtility.GetSkill / CoolDown.Charge, with an explicit idle-recovered
// initial reference. Server SkillCDManager state is not inferred from defaults.
export function resolveCnSkillCooldown({scenario,contract,actor,skillId,timeMs,controlId,modifications=[],requireCharge=false,effectTimeline,slot,findReadyUntilMs=null}){
  const binding=contract.sourceSkillCooldown;
  if(binding?.policy!=='source-idle-recovered-charge-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.stepMs!==20||binding.noCooldownModifiers!==true&&binding.modifierPolicy!=='source-native-cooldown-properties-reference'||timeMs%20)
    throw new Error('充能技能需要当前来源及明确的闲置回满参考');
  if(!Array.isArray(modifications)||modifications.some(event=>!Number.isSafeInteger(event.timeMs)||event.timeMs<0||event.timeMs%20||
      !Number.isFinite(event.value)||!Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length))
    throw new Error('冷却增量需要当前来源网格时点、值和顺序');
  const rows=contract.automaticActionBridges?.cooldownSources?.logicRows.filter(row=>row.skillId===controlId)??[];
  if(rows.length!==1)throw new Error('充能技能缺少实际控制冷却来源');
  const row=rows[0];
  if(!Number.isSafeInteger(row.coolDown)||row.coolDown<0||!Number.isSafeInteger(row.coolDownCount)||row.coolDownCount<0||requireCharge&&row.coolDownCount<1||
      row.coolDownHint!==0||row.rndCoolDownMax!==0||row.selfCDGroup||row.selfCD||row.publicCDGroup||row.publicCD||row.GCD)
    throw new Error('该技能的充能、随机或公共冷却类型尚未接入');
  let gridMs=0,settlingPath=[0];
  const basePeriod=qDiv(qFromInt(row.coolDown),qFromInt(1000));
  const receipt={policy:binding.policy,controlId,initialReference:'idle-recovered',serverStateObserved:false,
    ...(binding.localCooldownReference?{localCooldownReference:binding.localCooldownReference}:{})};
  const resolvePeriod=()=>{
    if(binding.noCooldownModifiers===true)return basePeriod;
    if(!effectTimeline||!Number.isSafeInteger(binding.minimumCooldownBasisPoints)||binding.minimumCooldownBasisPoints<0||
        binding.minimumCooldownBasisPoints>10000||!Number.isSafeInteger(slot))throw new Error('冷却动态上限需要原生属性、槽位与最小比例');
    // The source getter reads dynamic extra and percent fields. Equipment
    // attributes stay in the external fields of the actor panel.
    const ids=[115,...(slot===206?[158]:slot>0&&slot+115<=120?[slot+115]:[])];let percent=0n;
    for(const effect of resolveActiveEffectsAt(effectTimeline,gridMs,{targetKind:'actor',targetId:actor.id,calculatorOnly:true,settlingSourceSequencePath:settlingPath}))
      for(const modifier of effect.modifiers??[])if(ids.includes(modifier.attributeId)){
        if(modifier.propertyTags?.length)throw new Error('有条件冷却属性尚未接入');
        const value=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1);
        percent=qAdd(percent,modifier.bucket==='dynamicPercent'?qDiv(qFromFloat(value),qFromInt(10000)):qFromFloat(value));
      }
    return qMax(qMul(basePeriod,qAdd(qFromInt(1),percent)),qMul(basePeriod,qDiv(qFromInt(binding.minimumCooldownBasisPoints),qFromInt(10000))));
  };
  const maximum=row.coolDownCount,pool=createCnSkillCooldownPool({cooldownMs:row.coolDown,maximum,resolvePeriod});
  const applyModification=event=>{
    if(event.onlyInCooldown===true&&!pool.inCd())return;
    if(event.setCurrent===true)pool.setCurrent(event.value,event.useBasePeriod===true);
    else pool.modify(event.value,event.proportional===true);
  };
  const advance=target=>{
    for(let tick=gridMs+20;tick<=target;tick+=20){
      gridMs=tick;settlingPath=[tick/20,4,Number.MAX_SAFE_INTEGER];
      pool.update(.02);
    }
    gridMs=target;
  };
  const events=[...scenario.actions.filter(action=>action.actorId===actor.id&&action.skillId===skillId&&action.startMs<timeMs)
    .map(action=>({kind:'cast',timeMs:action.startMs,sourceSequencePath:action.sourceSequencePath??[action.startMs/20,1]})),
    ...modifications.filter(event=>event.timeMs<timeMs).map(event=>({...event,kind:'modify'}))]
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  for(const event of events){
    advance(event.timeMs);
    settlingPath=event.kind==='cast'?[event.timeMs/20,0,Number.MAX_SAFE_INTEGER,Math.max(0,scenario.actions.findIndex(action=>action.startMs===event.timeMs&&action.skillId===skillId))]:event.sourceSequencePath;
    if(event.kind==='cast')pool.cast();
    else applyModification(event);
  }
  advance(timeMs);
  const atTime=pool.snapshot();
  if(findReadyUntilMs!=null){
    if(!Number.isSafeInteger(findReadyUntilMs)||findReadyUntilMs<timeMs||findReadyUntilMs%20)throw new Error('冷却候选窗口需当前来源网格');
    const future=modifications.filter(event=>event.timeMs>=timeMs&&event.timeMs<findReadyUntilMs)
      .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));let cursor=0;
    while(!pool.ready()&&gridMs<findReadyUntilMs){
      const next=gridMs+20;
      while(cursor<future.length&&future[cursor].timeMs<next){
        const event=future[cursor++];settlingPath=event.sourceSequencePath;
        applyModification(event);
      }
      advance(next);
    }
    return {...atTime,nextReadyAtMs:pool.ready()?gridMs:null,...receipt};
  }
  return {...atTime,...receipt};
}

export function resolveCnChargeSkillCooldown(options){return resolveCnSkillCooldown({...options,requireCharge:true});}

export function selectCnSkillCooldownModifications({events,actorId,skillId,skillIndices,hero}){
  const slots=String(hero.skillList??'').split('|').map(token=>token.split('#').map(Number));
  return (events??[]).filter(event=>{
    if(event.actorId!==actorId)return false;
    if(event.skillId!=null)return event.skillId===skillId;
    if(event.slot<0)return true;
    const fallbackSkillId=slots.find(pair=>pair[0]===event.slot)?.[1];
    return skillIndices.resolveSlot({actorId,slot:event.slot,fallbackSkillId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath})===skillId;
  });
}

export function projectCnSkillCooldownReadiness({scenario,contract,effectTimeline,modifications,skillIndices,lifecycles}){
  if(!contract.sourceSkillCooldown||!contract.nativeSkillBindings?.catalog)return [];
  const bundle=contract.nativeSkillBindings.catalog;
  const actionIds=new Set(scenario.actions.map(action=>action.id));
  const lastEnd=Math.max(0,...lifecycles.filter(life=>actionIds.has(life.actionId)).map(life=>life.stoppedAtMs??0),...scenario.actions.map(action=>action.startMs));
  const fromMs=Math.ceil((lastEnd+20)/20)*20,endMs=Math.floor(scenario.time.durationMs/20)*20;
  if(fromMs>endMs)return [];
  const rows=[];
  for(const actor of scenario.actors){
    const hero=bundle.heroesByActorId?.[actor.id]??bundle.hero;
    for(const [slot,publicSkillId]of String(hero.skillList??'').split('|').map(token=>token.split('#').map(Number))){
    if(![3,4].includes(slot))continue;
    const skillId=skillIndices.resolveSlot({actorId:actor.id,slot,fallbackSkillId:publicSkillId,timeMs:fromMs,sourceSequencePath:[fromMs/20,0]});
    const skill=bundle.skills.find(skill=>skill.skillId===skillId),controlId=skill?.levels[0]?.controlId;
    const logic=contract.automaticActionBridges?.cooldownSources?.logicRows.find(row=>row.skillId===controlId);
    if(!logic||logic.coolDownHint!==0||logic.selfCDGroup||logic.selfCD||logic.publicCDGroup||logic.publicCD||logic.GCD)continue;
    const events=selectCnSkillCooldownModifications({events:modifications,actorId:actor.id,skillId,skillIndices,hero});
    const state=resolveCnSkillCooldown({scenario,contract,actor,skillId,controlId,timeMs:fromMs,effectTimeline,slot,
      modifications:events,findReadyUntilMs:endMs});
    rows.push({actorId:actor.id,inputSkillId:publicSkillId,skillId,slot,fromMs,...state});
  }
  }
  return rows;
}
