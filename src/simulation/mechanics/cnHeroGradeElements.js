import {evaluateCnNativeFormula} from './cnNativeFormula';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';

// Initial elements are an explicit table-declared reference, not a replay of a
// captured server response. BeforeDamage observes an already computed output:
// DamageElement.Execute caches GetOutput before the dispatch/HP stage.
export function createCnHeroGradeElementRuntime({scenario,binding,objects=[],onCommand,playerSwitchState=null}) {
  const actors=scenario.actors.filter(a=>{
    const grade=a.cnCultivationAttributes?.gradeAttributes??a.cnGradeAttributes;
    return grade?.initialElementIds?.length&&grade.initialElementRuntime!=='native-source-preload';
  });
  const journal=[],unhandled=[],profiles=new Map(),seen=new Set();
  if(!actors.length) {
    if(binding)throw new Error('CN initial grade reference has no declared grade elements');
    return {journal,unhandled,beforeHp:()=>false};
  }
  if(binding?.policy!=='preloaded-source-declared-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Array.isArray(binding.actors)||binding.actors.length!==actors.length)
    throw new Error('CN grade-six requires explicit source-declared initial elements');
  if((scenario.actors.length>1||playerSwitchState?.worldUpdatePhase)&&binding.controlPolicy!=='source-player-switch-state-reference')
    throw new Error('CN grade-six under player switching requires source player-control routing');
  if(binding.controlPolicy!=null&&(binding.controlPolicy!=='source-player-switch-state-reference'||!playerSwitchState))
    throw new Error('CN grade-six player-control source is missing');
  const sourceNodes=new Map(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
  for(const actor of actors) {
    const grade=actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes;
    const admission=binding.actors.find(a=>a.actorId===actor.id);
    if(!admission||admission.initializedAtMs!==0||typeof admission.controlled!=='boolean'||
        admission.elementIds?.join('|')!==grade.initialElementIds.join('|'))throw new Error('CN initial grade element admission differs from its source declarations');
    const nodes=new Map(grade.initialElementObjects.map(o=>[o.data.fields.elementConfigId,o]));
    const trigger=nodes.get(101010222),property=nodes.get(101010223),presentation=nodes.get(101010226);
    const f=trigger?.data?.fields,p=property?.data?.fields,c=f?.triggerConditionList?.map(c=>c.fields),effect=f?.triggerEffectList?.[0]?.fields;
    // Native ConditionFactory treats 8 as event element type and 14 as
    // Self stay type. The public source retains only the first check.
    const currentSource=[CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(binding.sourceSnapshotId);
    const expectedConditions=currentSource?[[8,43]]:[[14,0],[8,43]];
    if(trigger?.source.type!=='ConfigTTriggerElementParams'||trigger.source.localId!=='0'||
        trigger.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010222.asset'||
        f.triggerType?.rawValue!==1||f.triggerParam1!==1||f.triggerConditionType?.rawValue!==0||f.combineType?.rawValue!==3||
        f.formulaParams?.fields?.function_1!==1||f.formulaParams.fields.function_2!==0||f.formulaParams.fields.formulaParamValues[6]!==10000||
        f.triggerCounter!==-1||f.triggerFrequency!==0||f.triggerInv!==0||f.triggerIntervalTimes!==1||f.duration!==-1||
        f.timeExeFirstFrame!==false||c?.length!==expectedConditions.length||
        c.some((condition,index)=>condition.conditionParam1!==expectedConditions[index][0]||
          condition.conditionParam2!==expectedConditions[index][1]||condition.conditionParam3!==0||
          condition.conditionParam4!==0||condition.conditionParamList?.length)||
        f.triggerEffectList?.length!==1||effect?.effectType?.rawValue!==0||effect.targetType?.rawValue!==0||
        effect.targetElementUID?.assetPath!==property?.source.assetPath||effect.targetElementUID?.localId!=='0'||
        property?.source.type!=='ConfigTChangePropertyElementParams'||property.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010223.asset'||p.elementConfigId!==101010223||
        p.attributeID?.rawValue!==231||p.calculateType?.rawValue!==1||p.changeType?.rawValue!==0||
        p.combineType?.rawValue!==3||p.time!==15000||p.defaultPropertyTags?.length||p.defaultConditions?.length||
        p.changePeopertyConditionArrayDatas?.length||p.formulaParams?.fields?.function_1!==1||p.formulaParams.fields.function_2!==5||p.formulaParams.fields.formulaParamValues[6]!==10000||
        presentation?.source.type!=='ConfigTBuffElementParams'||presentation.data.fields.elementConfigId!==101010226||
        presentation.data.fields.injectElementDataList?.length||presentation.data.fields.notDelElementDataList?.length)
      throw new Error('CN initial grade trigger or child source layout unsupported');
    const programs=grade.initialElementFormulas.filter(p=>p.id===5);
    if(programs.length!==1)throw new Error('CN grade property formula source missing');
    const conditions=grade.initialElementFormulas.filter(p=>p.id===1);
    if(conditions.length!==1||evaluateCnNativeFormula({program:conditions[0],parameters:f.formulaParams.fields.formulaParamValues}).value!==1)
      throw new Error('CN grade listener condition formula source missing or unsupported');
    const evaluation=evaluateCnNativeFormula({program:programs[0],parameters:p.formulaParams.fields.formulaParamValues});
    if(evaluation.value!==1500)throw new Error('CN grade mastery critical source amount unsupported');
    const requiresControl=c.some(row=>row.conditionParam1===14);
    profiles.set(actor.id,{actor,admission,trigger,property,evaluation,requiresControl});
    journal.push({id:`grade-initial:${actor.id}`,actorId:actor.id,timeMs:0,operation:'reference-initialization',elementIds:[...admission.elementIds],
      admitted:true,serverReceiptObserved:false,policy:binding.policy});
    unhandled.push({actorId:actor.id,elementId:101010226,type:'grade-presentation-effect',sourceKey:`${presentation.source.assetPath}|0`,
      sourceIssues:structuredClone(presentation.data.issues)});
  }
  return {journal,unhandled,beforeHp(packet) {
    if(packet.sourceIdentity?.nativeEnemyInstanceId)return false;
    const profile=profiles.get(packet.actorId);
    if(!profile||!packet.damage?.propertyTags?.includes(43))return false;
    if(seen.has(packet.hitKey))throw new Error('CN grade BeforeDamage event executed twice');
    seen.add(packet.hitKey);
    const leaf=sourceNodes.get(`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`),f=leaf?.data?.fields;
    if(packet.damage.mode!=='overlimit'||leaf?.source.type!=='ConfigTDamageElementParams'||f.damageType?.rawValue!==10||
        typeof f.ignoreDamageEvent!=='boolean'||f.types?.join('|')!==packet.damage.propertyTags.join('|'))
      throw new Error('CN grade BeforeDamage requires the actual linked-damage element source');
    const control=binding.controlPolicy==='source-player-switch-state-reference'?
      resolveCnPlayerControlAt(playerSwitchState,packet.timeMs,packet.sourceSequencePath):null;
    const admitted=(!profile.requiresControl||(control?control.actorId===packet.actorId:profile.admission.controlled))&&!f.ignoreDamageEvent;
    const event={id:`grade-before-hp:${packet.hitKey}`,hitKey:packet.hitKey,actorId:packet.actorId,actionId:packet.actionId,
      timeMs:packet.timeMs,sourceSequencePath:[...packet.sourceSequencePath,0,1],operation:'before-damage',admitted,
      triggerElementId:101010222,elementId:101010223,calculationPhase:'before-output',affectsTriggeringOutput:true};
    event.damageElementId=f.elementConfigId;
    if(control)event.playerControl=control;
    journal.push(event);
    if(!admitted)return false;
    const {property,evaluation}=profile;
    onCommand({id:event.id,effectId:`cn-grade-property:${property.source.assetPath}|0`,effectName:'六弦超限会心',operation:'apply',
      timeMs:packet.timeMs,durationMs:property.data.fields.time,sourceActionId:packet.actionId,sourceActorId:packet.actorId,
      targetKind:'actor',targetId:packet.actorId,stackMode:'replace',stackDelta:1,maxStacks:1,
      sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,confidence:'verified',trackingStatus:'applied',
      sourceSequencePath:event.sourceSequencePath,sourceIdentity:{asset:property.source.assetPath,localId:'0',triggerElementId:101010222,
        causedByHitKey:packet.hitKey,triggerEvent:'BeforeDamage',calculationPhase:event.calculationPhase,
        sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'},
      modifiers:[{kind:'battle-property',attributeId:231,bucket:'dynamicExtra',valueRaw:evaluation.value,propertyTags:[],scaleWithStacks:false,
        requiresRawPropertyBaseline:true}]});
    return true;
  }};
}
