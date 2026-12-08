import {evaluateCnNativeFormula} from './cnNativeFormula';
import {evaluateCnElementProbability} from './cnElementProbability';
import {resolveCnOwnedSkillLevel} from './cnSkillLevels';

// An inherited level keeps the actual child's override namespace. Empty
// decoded rows mean no override; an absent source is not an empty table.
export function bindCnOwnedElementLevelParameters({element,action,rows,skillDefinition,directSkillLevel,owned}){
  if(!Array.isArray(rows)||!Number.isSafeInteger(action?.skillId)||(!directSkillLevel&&skillDefinition?.id!==action.skillId))
    throw new Error('普通自身回能缺少技能等级或已解码参数表');
  // A native passive with its own matching skill_level uses that row without
  // consulting the optional TDSkill parent. Keep that path distinct.
  if(directSkillLevel&&(skillDefinition||!Number.isSafeInteger(directSkillLevel.id)||directSkillLevel.id<=0||
      directSkillLevel.skillId!==action.skillId||!Number.isSafeInteger(directSkillLevel.level)||
      directSkillLevel.level<1||owned?.levels?.[action.skillId]!==directSkillLevel.level))
    throw new Error('直接元素参数需要与实际拥有等级相符的当前技能等级行');
  const {level,levelSourceSkillId}=resolveCnOwnedSkillLevel({skillId:action.skillId,parentSkillId:skillDefinition?.parentSkill??0,owned});
  if(level<1)throw new Error('普通自身回能的来源技能未拥有');
  const selected=rows.filter(row=>row.skillId===action.skillId&&row.level===level&&row.elementId===element.data.fields.elementConfigId);
  if(selected.length>1)throw new Error('普通自身回能等级参数来源不唯一');
  if(selected.some(row=>row.overrideDuration))throw new Error('自身元素非零寿命覆盖尚未接入');
  const bound=bindCnElementParameterOverrides(element,selected);
  return {element:bound,skillId:action.skillId,effectiveLevel:level,levelSourceSkillId,overrideRowIds:selected.map(row=>row.id)};
}

export function bindCnElementParameterOverrides(element,selected) {
  if(!selected.length)return element;
  const parameters=[...element.data.fields.formulaParams.fields.formulaParamValues],seen=new Set();
  for(const row of selected)for(const token of String(row.valueParam).split('|').filter(Boolean)){
    if(!/^[1-9]\d*#-?\d+$/.test(token))throw new Error('普通自身回能等级参数无效');
    const [index,value]=token.split('#').map(Number);
    if(!Number.isSafeInteger(value)||index>parameters.length||seen.has(index))throw new Error('普通自身回能等级参数越界或重复');
    seen.add(index);parameters[index-1]=value;
  }
  return {...element,data:{...element.data,fields:{...element.data.fields,functionParams:parameters,
    formulaParams:{...element.data.fields.formulaParams,fields:{...element.data.fields.formulaParams.fields,formulaParamValues:parameters}}}}};
}
export const bindCnOwnSpLevelParameters=bindCnOwnedElementLevelParameters;

export function resolveCnPetElementLevelParameters({instance,cast}){
  return {action:{skillId:cast.skillId},rows:instance.source.sourceTables.skillsub_ele_value??[],
    skillDefinition:(cast.profile??instance.slots.get(cast.slot).profile).definition,
    owned:{complete:true,levels:{[cast.skillId]:cast.ownedLevel}}};
}

// SPSystem shares the original RecoverSP amount with the other living local
// heroes. This is the existing declared no-incoming team, not arbitrary actors
// that happen to be present in a scenario.
export function resolveCnOwnSpSharingActors({scenario,sourcePlayer,actorId,recovery}){
  const members=sourcePlayer?.actorIds;
  if(recovery?.sharingPolicy!=='source-player-observed-team-heroes-reference'||recovery.lockGetTimerSeconds!==0||
      sourcePlayer?.policy!=='source-team-controlled-player-no-incoming-reference'||!Array.isArray(members)||
      members.length<2||members.length>3||new Set(members).size!==members.length||!members.includes(actorId)||
      members.some(id=>!scenario.actors.some(actor=>actor.id===id))||scenario.actors.find(actor=>actor.id===actorId)?.initialHp===0)return null;
  return [actorId,...members.filter(id=>id!==actorId)].filter(id=>scenario.actors.find(actor=>actor.id===id).initialHp!==0);
}

export function supportsCnOwnCooldownSource({element,formulas,playerSharingReference=false}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  return element?.source.type==='ConfigTSpElementParams'&&f.recoverType?.rawValue===3&&f.cdRecoveryType?.rawValue===0&&
    f.executeTargetType?.rawValue===0&&(f.stopSharing===true||playerSharingReference===true&&f.stopSharing===false)&&f.snapshot===false&&f.isLasting===false&&
    Number.isSafeInteger(f.slot)&&f.slot>=-1&&f.mutuallyExclusiveId===0&&f.stateType===0&&!(f.cancelWithTags?.length)&&
    Array.isArray(p?.formulaParamValues)&&[p.function_1,p.function_2].every(id=>{
      const matches=formulas.filter(row=>row.id===id);
      return matches.length===1&&matches[0].formula.every(item=>item.elementType!==1||
        item.prefix===1&&item.isFilter===0&&[1,2,3].includes(item.targetType)&&
        (item.typeInt===-19&&item.customInt===0||item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0));
    });
}

// Own injection binds attacker/executor to the hero owner. Sharing requires
// either the declared single-hero reference or the observed local team.
export function supportsCnOwnSpSource({element,formulas,soleActorSharingReference=false,teamSharingReference=false,enhancedExecutorReference=false}) {
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  return element?.source.type==='ConfigTSpElementParams'&&f.elementType?.rawValue===9&&
    f.recoverType?.rawValue===0&&f.executeTargetType?.rawValue===0&&
    (f.enhanceable===false||enhancedExecutorReference&&f.enhanceable===true&&[0,2].includes(f.shareType?.rawValue))&&
    (f.shareType?.rawValue===0||soleActorSharingReference&&[1,2].includes(f.shareType?.rawValue)||teamSharingReference&&f.shareType?.rawValue===2)&&f.petShareType?.rawValue===0&&f.mainPetShareType?.rawValue===0&&
    [1,3,4].includes(f.combineType?.rawValue)&&f.inheritType?.rawValue===0&&f.snapshot===false&&f.isLasting===false&&
    f.mutuallyExclusiveId===0&&f.stateType===0&&f.maxCount===0&&!(f.cancelWithTags?.length)&&
    Array.isArray(p?.formulaParamValues)&&Array.isArray(f.baseIntParams)&&
    f.baseIntParams[0]===p.function_1&&f.baseIntParams[1]===p.function_2&&
    JSON.stringify(f.functionParams)===JSON.stringify(p.formulaParamValues)&&
    [p.function_1,p.function_2].every(id=>{
      const matches=formulas.filter(formula=>formula.id===id);
      return matches.length===1&&matches[0].formula.every(item=>item.elementType!==1||
        item.prefix===1&&item.isFilter===0&&[1,2,3].includes(item.targetType)&&
        (item.typeInt===-19&&item.customInt===0||item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0));
    });
}

export function evaluateCnOwnSpRecovery({request,formulas,resolveProperty}) {
  if(!supportsCnOwnSpSource({element:request.element,formulas,soleActorSharingReference:request.soleActorSharingReference===true,
    teamSharingReference:request.teamSharingReference===true,enhancedExecutorReference:request.enhancedExecutorReference===true}))
    throw new Error('CN own SP source is not bound');
  const p=request.element.data.fields.formulaParams.fields;
  const evaluate=id=>evaluateCnNativeFormula({program:formulas.find(formula=>formula.id===id),parameters:p.formulaParamValues,
    resolveProperty:item=>{
      if(item.typeInt===-19){
        const grade=request.executorBoundReference?(item.targetType===2?request.executorGrade:item.targetType===3?request.sourceGrade:request.grade):
          request.teamSharingReference&&item.targetType===2?request.executorGrade:request.grade;
        if(!Number.isInteger(grade)||grade<0||grade>6)throw new Error('CN own SP hero grade missing');
        return grade;
      }
      // Native targetType 2 is the executor, also the hero for this route.
      return resolveProperty({item:request.teamSharingReference||request.executorBoundReference?item:{...item,targetType:1},parameters:p.formulaParamValues,event:request});
    }});
  const condition=evaluate(p.function_1),probability=evaluateCnElementProbability({probability:condition.value,randomSample:request.randomSample});
  const amount=probability.admitted?evaluate(p.function_2):null;
  return {admitted:probability.admitted,amount:amount?.value??0,condition,probability,amountEvaluation:amount};
}

// SPSystem.OnTransmit 17278c9..172795b: per receiver / RecoverSPArgs.id,
// float clock promoted to double, inclusive elapsed threshold. The timestamp is
// stored before RecoverSP checks m_lockGetTimer (1728540).
export function createCnSpRecoveryAdmission() {
  const receivers=new Map();
  return ({actorId,recovery})=>{
    if(typeof actorId!=='string'||!actorId||!recovery||typeof recovery.id!=='string'||
        !/^(0|[1-9]\d*)$/.test(recovery.id)||BigInt(recovery.id)>18446744073709551615n||
        !Number.isFinite(recovery.battleTimeSeconds)||recovery.battleTimeSeconds<0||
        !Number.isSafeInteger(recovery.intervalMs)||recovery.intervalMs<0||recovery.intervalMs>2147483647||
        !Number.isFinite(recovery.lockGetTimerSeconds)||recovery.lockGetTimerSeconds<0)
      throw new Error('CN hit recovery requires native receiver, ulong ID, clock, interval and lock timer');
    const now=Math.fround(recovery.battleTimeSeconds);
    const interval=Math.fround(Math.fround(recovery.intervalMs)/1000);
    if(!Number.isFinite(now)) throw new Error('CN recovery float clock overflow');
    const state=receivers.get(actorId)??{observed:null,lastById:new Map()};
    if(state.observed!=null&&now<state.observed) throw new Error('CN recovery receiver clock regressed');
    state.observed=now;receivers.set(actorId,state);
    const last=state.lastById.get(recovery.id);
    if(last!=null&&now-last<interval) return {allowed:false,reason:'native-sp-interval',now,last,interval};
    state.lastById.set(recovery.id,now);
    return {allowed:Math.fround(recovery.lockGetTimerSeconds)<=0,
      reason:Math.fround(recovery.lockGetTimerSeconds)>0?'native-sp-locked':'native-sp-admitted',now,last:last??null,interval};
  };
}
