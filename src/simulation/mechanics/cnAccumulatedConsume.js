import {CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';

const rubyConsumeBuffSpecs=[
  {elementId:103002422,buffId:103002442,children:[103002218,103002219,103002243,103002270,103002283,103002419,103002459]},
  {elementId:103002451,buffId:103002452,children:[103002243,103002270,103002283,103002246,103002181,103002461]},
];

function isRubyGradeConsumeBuff({sourceSnapshotId,element,buff,objects}){
  if(sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID&&sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID)return false;
  if(element.data.fields.effectList.length!==1||String(element.source.localId)!=='0')return false;
  if(buff?.source.type!=='ConfigTBuffElementParams'||String(buff.source.localId)!=='0')return false;
  const parent=buff.data.fields,refs=parent?.notDelElementDataList;
  const spec=rubyConsumeBuffSpecs.find(row=>row.elementId===element.data.fields.elementConfigId&&row.buffId===parent.elementConfigId);
  return Boolean(spec&&
    element.source.assetPath.endsWith(`/ast_${spec.elementId}.asset`)&&
    buff.source.assetPath.endsWith(`/ast_${spec.buffId}.asset`)&&
    refs?.length===spec.children.length&&refs.every((ref,index)=>!ref.null&&
      objects.some(object=>object.source.assetPath===ref.assetPath&&object.source.localId===ref.localId&&
        object.data.fields.elementConfigId===spec.children[index])));
}

// AccumulatedConsumeElement listens to Player.StackElement.OnStackPointBurst.
// Its Hero executor must be controlled; the consuming attacker need not be.
export function createCnAccumulatedConsumeProfile({element,objects,allHeroReference=false,battleLifetime=false,sourceSnapshotId}){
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
  let rubyGradeBuff=false;
  const children=f.effectList.map(effect=>{
    const e=effect.fields,ref=e?.targetElementUID,target=e?.targetType?.rawValue,property=target===0||target===15&&allHeroReference;
    if(e?.effectType?.rawValue!==0||!property&&target!==100||!ref||ref.null)return null;
    const matches=objects.filter(object=>object.source.assetPath===ref.assetPath&&String(object.source.localId)===String(ref.localId));
    if(matches.length!==1)return null;
    if(target===0&&isRubyGradeConsumeBuff({sourceSnapshotId,element,buff:matches[0],objects})){
      rubyGradeBuff=true;
      return matches[0];
    }
    const stack=target===100?resolveCnCommonStackSource(matches[0]):null;
    const clearPolicy=battleLifetime&&target===0?CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY:false;
    return (property&&supportsCnNativeActorPropertySource(matches[0],1,null,clearPolicy)||stack&&!stack.additionalHit)?matches[0]:null;
  });
  if(children.some(child=>!child))return null;
  let totalCount=0,credit=0;
  return {policy:'source-controlled-hero-shared-consume-reference',children,effectTargets:f.effectList.map(effect=>effect.fields.targetType.rawValue),
    ...(rubyGradeBuff?{rubyGradeBuff:true}:{}),
    onBurst({ownerActorId,controlledActorId,elementType,oldCount,newCount}){
      if(!Number.isSafeInteger(oldCount)||!Number.isSafeInteger(newCount)||oldCount<0||newCount<0||
        !Number.isInteger(elementType)||elementType<0||elementType>30)throw new Error('累计消耗需要真实印记爆发前后层数');
      const consumedCount=oldCount-newCount;
      if(consumedCount<=0||ownerActorId!==controlledActorId||
        f.recordByElementType&&!(f.recorderDamageElementalType.rawValue&(1<<elementType)))
        return {counted:false,triggered:false,totalCount,credit};
      totalCount+=consumedCount;credit+=consumedCount;
      // BeforeExecute replaces the serialized isConsumeCount with effectList.Count>0.
      // 3217420 OnStackPointConsumed loops until the threshold credit is drained.
      // Use this rule for the public grade profile. Other profiles retain their
      // existing reference contract.
      if(rubyGradeBuff){
        const triggerCount=Math.floor(credit/f.consumeCount);
        credit-=triggerCount*f.consumeCount;
        return {counted:true,triggered:triggerCount>0,triggerCount,consumedCount,totalCount,credit};
      }
      const triggered=credit>=f.consumeCount;
      if(triggered)credit-=f.consumeCount;
      return {counted:true,triggered,consumedCount,totalCount,credit};
    }};
}
