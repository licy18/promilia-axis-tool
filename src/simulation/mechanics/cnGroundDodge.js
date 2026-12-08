import source from '../../data/cnPlanningDodgeSource.json';
import {qFromInt,qFromFloat,qDiv,qSub,qToNumber} from './verifiedCombatFormulaRuntime';

const policy='source-ground-tap-dodge-reference';
const dodgeIds=source.logicRows.filter(r=>r.skillLogicType===5).map(r=>r.skillId);
const relevantLogic=['skillLogicType','coolDown','coolDownHint','coolDownCount','coolDownDefault','coolDownCountDefault',
  'rndCoolDownMax','rndCoolDownDefaultMax','spCost','conditionType','conditionValue','selfCDGroup','selfCD','publicCDGroup','publicCD','GCD'];

// This is a declared grounded input scenario. It does not infer the initial
// server cooldown state, incoming attacks, WitchTime or a held sprint input.
export function bindCnGroundDodge({scenario,contract}) {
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
  if(sourceStopped||!dodgeIds.includes(parent.skillId))return null;
  const {attackSkillId}=bindCnGroundDodge({scenario,contract});
  return {skillId:attackSkillId,skillLevel:1,sourceSlot:204,skillSelection:'ground-dodge-state-slot-204',fsmStateType:32};
}

export function resolveCnDodgeInputSkill({scenario,contract,input}) {
  const {pools}=bindCnGroundDodge({scenario,contract});
  const pool=pools.find(p=>p.slot===input.sourceSlot);
  if(!pool)throw new Error('CN dodge input requires an explicit resolved-direction slot 101 or 102');
  return {skillId:pool.skillId,skillLevel:1,sourceSlot:pool.slot,skillSelection:'resolved-dodge-direction-slot',
    directionPolicy:pool.slot===101?'nonzero-resolved-skill-direction-reference':'zero-resolved-skill-direction-reference'};
}

export function compileCnGroundDodge({scenario,contract,actionExecutionPlan}) {
  const actions=scenario.actions.filter(a=>dodgeIds.includes(a.skillId));
  if(!actions.length)return null;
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
