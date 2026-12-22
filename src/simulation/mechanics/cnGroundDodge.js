import source from '../../data/cnPlanningDodgeSource.json';
import {CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';
import {isCnHandoffProbeInput} from './cnHandoffProbe';
import {qFromInt,qFromFloat,qDiv,qSub,qToNumber} from './verifiedCombatFormulaRuntime';

const policy='source-ground-tap-dodge-reference';
const dodgeIds=source.logicRows.filter(r=>r.skillLogicType===5).map(r=>r.skillId);
const relevantLogic=['skillLogicType','coolDown','coolDownHint','coolDownCount','coolDownDefault','coolDownCountDefault',
  'rndCoolDownMax','rndCoolDownDefaultMax','spCost','conditionType','conditionValue','selfCDGroup','selfCD','publicCDGroup','publicCD','GCD'];

const isLiveDodgeScenario=scenario=>isCnLive35102511Build(scenario?.build)||scenario?.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID;
function liveHeroFor(contract,actorId){
  return contract?.nativeSkillBindings?.catalog?.heroesByActorId?.[actorId]??
    contract?.nativeSkillBindings?.catalog?.hero??null;
}
function liveDodgeContext({scenario,contract,actorId}){
  const hero=liveHeroFor(contract,actorId);
  const rows=contract?.automaticActionBridges?.cooldownSources?.logicRows??[];
  const slots=new Map(String(hero?.skillList??'').split('|').map(token=>token.split('#').map(Number)));
  const pools=[101,102].map(slot=>{
    const skillId=slots.get(slot),row=rows.find(item=>item.skillId===skillId);
    return Number.isSafeInteger(skillId)&&row?.skillLogicType===5?{slot,skillId,row}:null;
  }).filter(Boolean);
  return {hero,pools,attackSkillId:slots.get(204)};
}

// This is a declared grounded input scenario. It does not infer the initial
// server cooldown state, incoming attacks, WitchTime or a held sprint input.
export function bindCnGroundDodge({scenario,contract}) {
  if(isLiveDodgeScenario(scenario)){
    const actor=scenario.actors?.[0],context=liveDodgeContext({scenario,contract,actorId:actor?.id});
    if(!actor||context.pools.length!==2||!Number.isSafeInteger(context.attackSkillId))
      throw new Error('35102511 闪避需要当前角色的 101/102/204 原生槽位');
    for(const pool of context.pools)if(pool.row.coolDown!==1000||pool.row.coolDownCount!==3||pool.row.coolDownHint!==1200||
      pool.row.conditionType!==0||pool.row.spCost!==0)throw new Error('35102511 闪避冷却合同与原生逻辑表不一致');
    return {binding:{policy:'source-live-ground-dodge-reference',sourceSnapshotId:scenario.sourceSnapshot?.id,
      grounded:true,witchTime:false,incomingAttacks:false,heldSprint:false,initialMarkerCount:0,stepMs:20,
      initialHintState:'idle-ready-reference',clockPolicy:'unscaled-global-grid-before-input-reference'},actor,
      pools:context.pools,attackSkillId:context.attackSkillId,live:true};
  }
  const binding=contract?.groundDodge;
  if(!binding||binding.policy!==policy||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      scenario.build!==source.mechanicsBuild||scenario.rulesetId!=='cn-pc-0.3.0.6'||scenario.actors.length!==1||
      binding.grounded!==true||binding.witchTime!==false||binding.incomingAttacks!==false||binding.heldSprint!==false||
      binding.initialMarkerCount!==0||binding.initialHintState!=='idle-ready-reference'||
      binding.clockPolicy!=='unscaled-global-grid-before-input-reference'||binding.stepMs!==20||
      contract.automaticActionPrograms?.stepMs!==binding.stepMs||contract.inputControls?.inKiBoBattle!==false)
    throw new Error('CN dodge requires a source-bound grounded tap, no incoming attack and explicit idle-ready cooldown reference');
  const catalog=contract.nativeSkillBindings?.catalog;
  const actor=scenario.actors[0];
  if(catalog?.hero?.id!==actor.characterId||catalog.sourceSnapshotId!==binding.sourceSnapshotId)
    throw new Error('CN dodge requires the same actor and native hero skill slots');
  const slots=new Map(String(catalog.hero.skillList).split('|').map(v=>v.split('#').map(Number)));
  const pools=[101,102].map(slot=>{
    const skillId=slots.get(slot),row=source.logicRows.find(r=>r.skillId===skillId);
    const actual=contract.automaticActionBridges?.cooldownSources?.logicRows.filter(r=>r.skillId===skillId)??[];
    if(!dodgeIds.includes(skillId)||!row||actual.length!==1||relevantLogic.some(key=>actual[0][key]!==row[key])||
        row.coolDownCount<=0||row.coolDownHint<=0||row.conditionType!==0||row.conditionValue!=='0'||row.spCost!==0||
        row.selfCDGroup||row.publicCDGroup||row.GCD)
      throw new Error('CN dodge Hint cooldown requires both native slot logic rows without extra CD groups or costs');
    return {slot,skillId,row};
  });
  const attackSkillId=slots.get(204);
  if(!source.programs.some(p=>p.controlId===attackSkillId)||
      catalog.skills.find(s=>s.skillId===attackSkillId)?.levelResolution?.parentSkillId!==catalog.hero.attackSkill)
    throw new Error('CN dodge attack requires its native slot 204 and normal parent-level binding');
  if((contract.actionLayerBindings?.receipts?.length??0)||(contract.layerInjections?.length??0))
    throw new Error('CN grounded dodge marker reference cannot mix manual own-element receipts');
  // The selected grounded programs cannot acquire the aerial sprint marker.
  // An aerial/held-input implementation must bind its real lifecycle instead.
  for(const action of scenario.actions) {
    const templates=contract.automaticActionPrograms.templates.filter(t=>t.skillId===action.skillId);
    if(templates.some(t=>t.program.instructions.some(i=>t.selectedOrdinals?.includes(i.ordinal)&&
        i.ownElements?.some(e=>e.elementId===101010019))))
      throw new Error('CN grounded dodge requires a bound sprint-marker lifecycle before aerial or held input can be used');
  }
  return {binding,actor,pools,attackSkillId};
}

export function resolveCnDodgeNormalSkill({scenario,contract,parent,sourceStopped}) {
  const live=isLiveDodgeScenario(scenario),isDodge=live?
    liveDodgeContext({scenario,contract,actorId:parent?.actorId}).pools.some(pool=>pool.skillId===parent?.skillId):
    dodgeIds.includes(parent?.skillId);
  if(sourceStopped||!isDodge)return null;
  if(live){
    const context=liveDodgeContext({scenario,contract,actorId:parent.actorId});
    if(!Number.isSafeInteger(context.attackSkillId))throw new Error('35102511 闪避后闪A缺少原生204槽位');
    return {skillId:context.attackSkillId,skillLevel:1,sourceSlot:204,skillSelection:'ground-dodge-state-slot-204',fsmStateType:32};
  }
  const {attackSkillId}=bindCnGroundDodge({scenario,contract});
  return {skillId:attackSkillId,skillLevel:1,sourceSlot:204,skillSelection:'ground-dodge-state-slot-204',fsmStateType:32};
}

export function resolveCnDodgeInputSkill({scenario,contract,input}) {
  const {pools}=isLiveDodgeScenario(scenario)?liveDodgeContext({scenario,contract,actorId:input.actorId}):bindCnGroundDodge({scenario,contract});
  const pool=pools.find(p=>p.slot===input.sourceSlot);
  if(!pool)throw new Error('CN dodge input requires an explicit resolved-direction slot 101 or 102');
  return {skillId:pool.skillId,skillLevel:1,sourceSlot:pool.slot,skillSelection:'resolved-dodge-direction-slot',
    directionPolicy:pool.slot===101?'nonzero-resolved-skill-direction-reference':'zero-resolved-skill-direction-reference'};
}

// Live 35102511 EvadeState.EnterDefaultPose freezes slot 101 until
// DodgeBehavior.Start's dodgeHitRecoverTime expires in EvadeState.OnUpdate.
// Keep 3217420 untouched; only gate consecutive dodge while EvadeState holds.
export function resolveCnLiveDodgeRecoverBlock({scenario,contract,programRuns,parent,timeMs}) {
  if(!isLiveDodgeScenario(scenario)||!parent||!Number.isFinite(timeMs))return null;
  const context=liveDodgeContext({scenario,contract,actorId:parent.actorId});
  if(!context.pools.some(pool=>pool.skillId===parent.skillId))return null;
  const ops=(programRuns?.unhandled??[]).filter(op=>
    op.actionId===parent.id&&op.phase==='start'&&op.executionAllowed&&
    op.instruction?.behaviorType==='ConfigDodgeBehaviorData'&&
    Number.isFinite(op.instruction.fields?.dodgeHitRecoverTime)&&
    op.instruction.fields.dodgeHitRecoverTime>0);
  if(!ops.length)return null;
  const latest=ops.reduce((best,cur)=>cur.timeMs>=best.timeMs?cur:best,ops[0]);
  const recoverMs=Math.round(latest.instruction.fields.dodgeHitRecoverTime);
  const readyAtMs=latest.timeMs+recoverMs;
  if(timeMs>=readyAtMs)return null;
  return {actionId:parent.id,actorId:parent.actorId,startedAtMs:latest.timeMs,recoverMs,readyAtMs,
    remainingMs:readyAtMs-timeMs,sourceKey:latest.sourceKey??latest.instruction.sourceKey??'source-dodge-recover-freeze'};
}

export function compileCnGroundDodge({scenario,contract,actionExecutionPlan}) {
  const live=isLiveDodgeScenario(scenario);
  const liveContexts=live?new Map(scenario.actors.map(actor=>[actor.id,liveDodgeContext({scenario,contract,actorId:actor.id})])):null;
  const actions=live?scenario.actions.filter(a=>liveContexts.get(a.actorId)?.pools.some(pool=>pool.skillId===a.skillId)):
    scenario.actions.filter(a=>dodgeIds.includes(a.skillId));
  if(!actions.length)return null;
  if(live){
    const contexts=liveContexts,journal=[],casts=[];
    const skipped=new Set((actionExecutionPlan?.actions??[]).filter(a=>a.execute===false).map(a=>a.actionId??a.id));
    const states=[...contexts].flatMap(([actorId,context])=>context.pools.map(pool=>Object.assign(pool,{actorId,
      count:pool.row.coolDownCountDefault,remaining:0n,lastCast:null})));
    const snapshot=p=>({actorId:p.actorId,sourceSlot:p.slot,skillId:p.skillId,count:p.count,
      remainingRawQ16:p.remaining.toString(),remainingMs:qToNumber(p.remaining)*1000,lastWindowStartSeconds:p.lastCast,ready:p.remaining<=0n});
    let gridMs=0;
    const advance=timeMs=>{
      if(!Number.isSafeInteger(timeMs)||timeMs<gridMs||timeMs%20)throw new Error('CN dodge cooldown requires ordered source-grid input times');
      for(let t=gridMs+20;t<=timeMs;t+=20)for(const p of states){
        if(p.remaining<=0n)continue;
        p.remaining=qSub(p.remaining,qFromFloat(.02));
        if(p.remaining<=0n){
          p.count=p.row.coolDownCount;
          p.lastCast=Math.fround(Math.fround(t/1000)-Math.fround(p.row.coolDownHint/1000));
          journal.push({operation:'cooldown-recovered',timeMs:t,...snapshot(p)});
        }
      }
      gridMs=timeMs;
    };
    for(const action of actions){
      if(skipped.has(action.id))continue;
      const context=contexts.get(action.actorId),pool=context?.pools.find(item=>item.skillId===action.skillId);
      if(!pool)throw new Error('35102511 闪避动作未绑定 101/102 原生槽位');
      advance(action.startMs);
      if(!isCnHandoffProbeInput(action.id)&&context.pools.some(p=>p.remaining>0n))
        throw new Error(`${action.startMs}ms闪避连续使用次数耗尽，来源冷却尚未恢复`);
      const beforeCount=pool.count,now=Math.fround(action.startMs/1000);
      for(const p of context.pools){
        const elapsed=p.lastCast==null?Infinity:Math.fround(now-p.lastCast);
        const reset=elapsed>Math.fround(p.row.coolDownHint/1000),beforeCount=p.count;
        if(reset){p.count=p.row.coolDownCount;p.lastCast=now;}
        p.count=Math.max(0,p.count-1);
        if(p.count===0)p.remaining=qDiv(qFromInt(p.row.coolDown),qFromInt(1000));
        journal.push({operation:'cast',actionId:action.id,timeMs:action.startMs,beforeCount,windowReset:reset,
          elapsedSeconds:Number.isFinite(elapsed)?elapsed:null,...snapshot(p)});
      }
      casts.push({actionId:action.id,actorId:action.actorId,skillId:action.skillId,timeMs:action.startMs,sourceSlot:pool.slot,
        beforeCount,poolsAfter:context.pools.map(snapshot)});
    }
    advance(Math.floor(scenario.time.durationMs/20)*20);
    const pools=states.map(pool=>({actorId:pool.actorId,sourceSlot:pool.slot,skillId:pool.skillId,maxCount:pool.row.coolDownCount,
      hintMs:pool.row.coolDownHint,cooldownMs:pool.row.coolDown,initialCount:pool.row.coolDownCountDefault}));
    return {policy:'source-live-ground-dodge-reference',sourceSnapshotId:scenario.sourceSnapshot?.id,initialHintState:'idle-ready-reference',
      clockPolicy:'unscaled-global-grid-before-input-reference',stepMs:20,grounded:true,witchTime:false,incomingAttacks:false,heldSprint:false,
      markerCount:0,sourceCooldownType:'Hint',bothSlotsChargedOnCast:true,pools,casts,journal,
      finalPools:states.map(snapshot),scope:'35102511 全角色原生 101/102 闪避池，固定 Boss 无来袭反击'};
  }
  const {binding,actor,pools}=bindCnGroundDodge({scenario,contract});
  const skipped=new Set((actionExecutionPlan?.actions??[]).filter(a=>a.execute===false).map(a=>a.actionId??a.id));
  const states=pools.map(p=>({...p,count:p.row.coolDownCountDefault,remaining:0n,lastCast:null}));
  const journal=[],casts=[];
  let gridMs=0;
  const snapshot=p=>({sourceSlot:p.slot,skillId:p.skillId,count:p.count,remainingRawQ16:p.remaining.toString(),
    remainingMs:qToNumber(p.remaining)*1000,lastWindowStartSeconds:p.lastCast,ready:p.remaining<=0n});
  const advance=timeMs=>{
    if(!Number.isSafeInteger(timeMs)||timeMs<gridMs||timeMs%binding.stepMs)
      throw new Error('CN dodge cooldown requires ordered source-grid input times');
    for(let t=gridMs+binding.stepMs;t<=timeMs;t+=binding.stepMs)for(const p of states) {
      // Skill.Update calls RefreshCoolTime only while InCD is true. A ready
      // Hint pool must not refill on every tick merely because coolTime is 0.
      if(p.remaining<=0n)continue;
      p.remaining=qSub(p.remaining,qFromFloat(binding.stepMs/1000));
      if(p.remaining<=0n) {
        p.count=p.row.coolDownCount;
        p.lastCast=Math.fround(Math.fround(t/1000)-Math.fround(p.row.coolDownHint/1000));
        journal.push({operation:'cooldown-recovered',timeMs:t,actorId:actor.id,...snapshot(p)});
      }
    }
    gridMs=timeMs;
  };
  for(const action of actions) {
    if(skipped.has(action.id))continue;
    if(action.actorId!==actor.id||action.skillLevel!==1)
      throw new Error('CN dodge action requires the grounded actor and raw owned level 1');
    advance(action.startMs);
    if(states.some(p=>p.remaining>0n))
      throw new Error(`${action.startMs}ms闪避连续使用次数耗尽，来源冷却尚未恢复`);
    const now=Math.fround(action.startMs/1000);
    for(const p of states) {
      const elapsed=p.lastCast==null?Infinity:Math.fround(now-p.lastCast);
      const reset=elapsed>Math.fround(p.row.coolDownHint/1000);
      const beforeCount=p.count;
      if(reset){p.count=p.row.coolDownCount;p.lastCast=now;}
      p.count=Math.max(0,p.count-1);
      if(p.count===0)p.remaining=qDiv(qFromInt(p.row.coolDown),qFromInt(1000));
      journal.push({operation:'cast',actionId:action.id,timeMs:action.startMs,actorId:actor.id,beforeCount,windowReset:reset,
        elapsedSeconds:Number.isFinite(elapsed)?elapsed:null,...snapshot(p)});
    }
    casts.push({actionId:action.id,actorId:actor.id,skillId:action.skillId,timeMs:action.startMs,
      sourceSlot:pools.find(p=>p.skillId===action.skillId).slot,poolsAfter:states.map(snapshot)});
  }
  // Keep a useful resource view through the same scenario observation window.
  advance(Math.floor(scenario.time.durationMs/binding.stepMs)*binding.stepMs);
  return {policy,sourceSnapshotId:binding.sourceSnapshotId,initialHintState:binding.initialHintState,
    clockPolicy:binding.clockPolicy,stepMs:binding.stepMs,grounded:true,witchTime:false,incomingAttacks:false,heldSprint:false,
    markerCount:0,sourceCooldownType:'Hint',bothSlotsChargedOnCast:true,
    pools:pools.map(p=>({sourceSlot:p.slot,skillId:p.skillId,maxCount:p.row.coolDownCount,hintMs:p.row.coolDownHint,cooldownMs:p.row.coolDown,
      initialCount:p.row.coolDownCountDefault})),casts,journal,finalPools:states.map(snapshot),
    source:{id:source.id,nativeMethods:source.nativeMethods,evidence:source.evidence},
    scope:'地面点按、无来袭／魔女时间／空中冲刺标记；初始闲置与全局20ms先更新冷却均为显式参考，未对照服务器初始化'};
}
