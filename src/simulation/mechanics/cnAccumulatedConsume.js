import {CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';

// AccumulatedConsumeElement listens to Player.StackElement.OnStackPointBurst.
// Its Hero executor must be controlled; the consuming attacker need not be.
export function createCnAccumulatedConsumeProfile({element,objects,allHeroReference=false,battleLifetime=false}){
  const f=element?.data?.fields;
  if(element?.source.type!=='ConfigTAccumulatedConsumeElementParams'||f.elementType?.rawValue!==35||
    f.countType?.rawValue!==0||f.combineType?.rawValue!==3||f.executeTargetType?.rawValue!==0||
    f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.mutuallyExclusiveId!==0||
    !Number.isSafeInteger(f.time)||!(f.time===-1||f.time>0)||
    !Number.isSafeInteger(f.consumeCount)||f.consumeCount<=0||typeof f.recordByElementType!=='boolean'||
    // Native masks are cast to uint before testing the elemental bit; -1
    // preserves every bit, even though the named All enum is 1023.
    !Number.isInteger(f.recorderDamageElementalType?.rawValue)||f.recorderDamageElementalType.rawValue< -1||
    !Array.isArray(f.clearTypes)||f.clearTypes.length||!Array.isArray(f.cancelWithTags)||f.cancelWithTags.length||
    !['count','effect'].every(prefix=>f[`${prefix}ConditionType`]?.rawValue===0&&
      Array.isArray(f[`${prefix}ConditionList`])&&!f[`${prefix}ConditionList`].length)||
    !Array.isArray(f.effectList)||!f.effectList.length||!f.formulaParams?.fields)return null;
  const children=f.effectList.map(effect=>{
    const e=effect.fields,ref=e?.targetElementUID,target=e?.targetType?.rawValue,property=target===0||target===15&&allHeroReference;
    if(e?.effectType?.rawValue!==0||!property&&target!==100||!ref||ref.null)return null;
    const matches=objects.filter(object=>object.source.assetPath===ref.assetPath&&String(object.source.localId)===String(ref.localId));
    if(matches.length!==1)return null;
    const stack=target===100?resolveCnCommonStackSource(matches[0]):null;
    const clearPolicy=battleLifetime&&target===0?CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY:false;
    return (property&&supportsCnNativeActorPropertySource(matches[0],1,null,clearPolicy)||stack&&!stack.additionalHit)?matches[0]:null;
  });
  if(children.some(child=>!child))return null;
  let totalCount=0,credit=0;
  return {policy:'source-controlled-hero-shared-consume-reference',children,effectTargets:f.effectList.map(effect=>effect.fields.targetType.rawValue),
    onBurst({ownerActorId,controlledActorId,elementType,oldCount,newCount}){
      if(!Number.isSafeInteger(oldCount)||!Number.isSafeInteger(newCount)||oldCount<0||newCount<0||
        !Number.isInteger(elementType)||elementType<0||elementType>30)throw new Error('累计消耗需要真实印记爆发前后层数');
      const consumedCount=oldCount-newCount;
      if(consumedCount<=0||ownerActorId!==controlledActorId||
        f.recordByElementType&&!(f.recorderDamageElementalType.rawValue&(1<<elementType)))
        return {counted:false,triggered:false,totalCount,credit};
      totalCount+=consumedCount;credit+=consumedCount;
      // BeforeExecute replaces the serialized isConsumeCount with effectList.Count>0.
      // One callback triggers at most once, even when it consumes several layers.
      const triggered=credit>=f.consumeCount;
      if(triggered)credit-=f.consumeCount;
      return {counted:true,triggered,consumedCount,totalCount,credit};
    }};
}
