import {evaluateCnNativeFormula} from './cnNativeFormula';

// Entry skill 203 -> own 215 -> permanent child injections 214, 750.
// Children are not owned by the short-lived wrapper's removal lifecycle.
export function compileCnEntryBuffEffects({receipt,index,element,nodes,formulas,grade}) {
  const f=element.data.fields,s=element.source,fp=f.formulaParams?.fields;
  const refs=f.notDelElementDataList;
  if(s.type!=='ConfigTBuffElementParams'||s.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010215.asset'||s.localId!=='0'||
      f.combineType?.rawValue!==3||f.time!==100||f.injectElementDataList?.length||f.elementEffectsList?.length||f.conditionElements?.length||
      f.injectElementList?.length||f.notDelElementList?.length||refs?.length!==2||fp?.function_1!==120001||fp.function_2!==0||
      fp.formulaParamValues[11]!==2||fp.formulaParamValues[6]!==10000||!Number.isInteger(grade)||grade<0||grade>6)
    throw new Error('CN entry package requires the current grade-two wrapper source');
  const conditions=formulas.filter(p=>p.id===fp.function_1);
  if(conditions.length!==1)throw new Error('CN entry grade condition source missing');
  const evaluation=evaluateCnNativeFormula({program:conditions[0],parameters:fp.formulaParamValues,resolveProperty:p=>{
    if(p.typeInt!==-19||p.targetType!==1||p.prefix!==1||p.isFilter)throw new Error('CN entry grade operand unsupported');return grade;
  }});
  if(![0,1].includes(evaluation.value))throw new Error('CN entry grade condition must be boolean');
  const path=[...receipt.sourceSequencePath,index],id=`${receipt.id}:entry-buff:${index}`;
  const condition={id,actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:path,grade,evaluation,admitted:!!evaluation.value};
  if(!evaluation.value)return {condition,properties:[],gains:[],commands:[]};
  const children=refs.map(ref=>{const o=nodes.get(`${ref.assetPath}|${ref.localId}`);
    if(ref.null!==false||!o)throw new Error('CN entry permanent child source missing');return o;});
  const [layer,wind]=children,targetRef=layer.data.fields.injectElementDataList?.[0];
  const property=targetRef&&nodes.get(`${targetRef.assetPath}|${targetRef.localId}`);
  if(layer.source.type!=='ConfigTLayerControlElementParams'||layer.data.fields.elementConfigId!==101010214||
      property?.source.type!=='ConfigTChangePropertyElementParams'||property.data.fields.elementConfigId!==101010207||
      wind.source.type!=='ConfigTStackElementParams'||wind.data.fields.elementConfigId!==750||wind.data.fields.combineType?.rawValue!==4||
      wind.data.fields.combineNumber!==5||wind.data.fields.formulaParams?.fields.function_1!==1||
      wind.data.fields.formulaParams.fields.formulaParamValues[6]!==10000)
    throw new Error('CN entry child order must be ATK layer control followed by wind');
  return {condition,properties:[{id:`${id}:property:0`,actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
      sourceSequencePath:[...path,0],element:property,layerControl:layer,formulas,grade}],
    gains:[{id:`${receipt.id}:entry-wind:${index}:1`,element:'wind',amount:1,actorId:receipt.actorId,actionId:receipt.actionId,
      timeMs:receipt.timeMs,sourceSequencePath:[...path,1],sourceIdentity:wind.source}],
    commands:[{id,effectId:`cn-source-buff:${s.assetPath}|${s.localId}`,effectName:'入场定弦Buff包',operation:'apply',
      sourceActionId:receipt.actionId,sourceActorId:receipt.actorId,targetKind:'actor',targetId:receipt.actorId,timeMs:receipt.timeMs,durationMs:f.time,
      sourceSequencePath:path,stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],sourceStatus:'verified-battle-effect-generated',
      generatedVerified:true,appliedToCalculators:true,sourceIdentity:{asset:s.assetPath,localId:s.localId,sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'}}]};
}
