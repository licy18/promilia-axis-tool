// 2160028 native elemental enum; not a character-specific action rule.
export const CN_MARK_ELEMENT_NAMES=['none','fire','wind','earth','wood','ice','water','thunder','light','dark'];
export const CN_MARK_LABELS={wind:'风',light:'光',fire:'火',thunder:'雷',ice:'冰',dark:'暗',wood:'木',earth:'地',water:'水'};
export function resolveCnCommonStackSource(element){
  const f=element?.data?.fields,p=f?.formulaParams?.fields,s=element?.source;
  if(s?.type!=='ConfigTStackElementParams'||![150,250,350,450,550,650,750,850,950].includes(f?.elementConfigId))return null;
  const tags=f?.types?.filter(tag=>tag>=31&&tag<=39);
  if(s.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${f.elementConfigId}.asset`||s.localId!=='0'||
      f.combineType?.rawValue!==4||f.combineNumber!==5||tags?.length!==1||!f.types.includes(41)||f.types.includes(42)||
      p?.function_1!==1||p.function_2!==5||p.formulaParamValues[6]!==10000||
      !Array.isArray(f.layerInfoList)||!f.layerInfoList.length||f.layerInfoList.some(row=>row.fields.layerDisperseTime?._serializedValue!=='2621440'||row.fields.layerDisperse!==1))return null;
  const symbol=CN_MARK_ELEMENT_NAMES[tags[0]-30],light=symbol==='light';
  if(f.hasAdditionalHit!==light||p.formulaParamValues[0]!== (light?1000:-1))return null;
  return {elementId:f.elementConfigId,element:symbol,elementType:tags[0]-30,additionalHit:light,maximumStacks:5};
}
// InnerCalculate's Self layer operand uses either the literal element ID or a
// negative parameter index. Callers still have to bind the actual Stack source.
export function resolveCnSelfStackOperandId(item,parameters){
  if(item.elementType!==1||item.targetType!==1||item.typeInt!==-1||item.prefix!==1||item.isFilter!==0||
      !Number.isSafeInteger(item.customInt))return null;
  const id=item.customInt<0?parameters[-item.customInt]:item.customInt;
  return Number.isSafeInteger(id)&&id>0?id:null;
}
// 2160028 common resource definitions, not every character-specific mark.
const definitions = {
  fire:[['ATK','dynamic-percent',50]],
  thunder:[['CRI','extra',20],['CRI_DMG','extra',40]],
  ice:[['PENETRATION','extra',30]],
  dark:CN_MARK_ELEMENT_NAMES.map(e=>[`element-up:${e}`,'extra',40]),
  wood:[['MASTERY_INC','extra',20]],earth:[['WEAKNESS_BREAK_EFFICIENCY','extra',60]],
  wind:[['SPGETUP','extra',40]],water:[['SHOOT_DMGUP','extra',40]],light:[],
};
export function resolveCnCommonMarkHolding(element,count) {
  if (!Object.hasOwn(definitions,element) || !Number.isInteger(count) || count<0 || count>5)
    throw new TypeError('invalid CN common mark identity/count');
  return {build:'2160028',sourceStatus:'native-static-definition',executionReady:false,
    element,count,maximumStacks:5,decayIntervalMs:40000,decayStacks:1,
    modifiers:definitions[element].map(([property,operation,perStackRaw])=>({property,operation,rawBasisPoints:perStackRaw*count,target:'team'})),
    periodic:element==='light' && count>0 ? {trigger:'after-damage',readinessRefreshMs:5000,damageMode:'overlimit',coefficientPerStack:0.01,consumes:false,firstTick:'requires-source-context',autonomousDamage:false} : null,
    refreshPolicy:'requires-runtime-evidence'};
}

export function resolveCnCommonMarkConsumption(element,count) {
  resolveCnCommonMarkHolding(element,count);
  if (count===0) return {element,count,commonDamage:null,extra:[]};
  const extra={
    fire:{kind:'dot',target:'victim',damageMode:'overlimit',coefficient:0.1*count,intervalMs:1000,durationMs:6100,executeFirstFrame:false,firstTick:'requires-source-context'},
    thunder:{kind:'property',target:'source',property:'PENETRATION',operation:'extra',rawBasisPoints:30*count,durationMs:15000},
    ice:{kind:'freeze',target:'victim',durationMs:500*count,requiresControlEligibility:true},
    dark:{kind:'properties',target:'victim',properties:['none','fire','wind','earth','wood','ice','water','thunder','light','dark'].map(e=>`element-down:${e}`),operation:'extra',rawBasisPoints:-40*count,durationMs:15000},
    wood:{kind:'property',target:'source',property:'MASTERY',operation:'dynamic-percent',rawBasisPoints:60*count,durationMs:15000},
    earth:{kind:'property',target:'victim',property:'WDM_PHYSICAL',operation:'extra',rawBasisPoints:20*count,durationMs:15000},
    wind:{kind:'direct-sp',target:'source',amount:0.3*count,enhanceable:false,shareMode:'NoShare'},
    water:{kind:'property',target:'victim',property:'DEF',operation:'dynamic-percent',rawBasisPoints:-50*count,durationMs:15000},
    light:{kind:'damage',target:'victim',damageMode:'real',coefficient:0.3*count},
  }[element];
  return {element,count,commonDamage:{damageMode:'overlimit',coefficient:0.4*count},extra:[extra],
    triggerCount:'caller-supplied',executionReady:false};
}

export function resolveCnCommonMarkGainCount(element,count,amount) {
  const definition=resolveCnCommonMarkHolding(element,count);
  if(!Number.isSafeInteger(amount)||amount<1)throw new Error('CN common mark gain requires a positive source amount');
  return Math.min(definition.maximumStacks,count+amount);
}
