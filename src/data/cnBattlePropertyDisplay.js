import source from './cnBattlePropertyDisplay.json';
const nativePropertyNumberFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});

export function formatCnNativePropertyDelta({attributeId,calculateType,valueRaw}) {
  const property=source.properties[attributeId];
  const percent=calculateType===2||property?.isRatio;
  const value=percent?([115,118].includes(attributeId)&&calculateType===1?valueRaw*100:valueRaw/100):valueRaw;
  const formatted=`${nativePropertyNumberFormat.format(value)}${percent?'%':''}`;
  return calculateType===0?`固定为 ${formatted}`:`${value>=0?'+':''}${formatted}`;
}

export function describeCnNativeProperty({attributeId,calculateType,valueRaw,propertyTags=[]}) {
  const property=source.properties[attributeId];
  const prefix=propertyTags.length===1&&propertyTags[0]===301?'重击':
    propertyTags.length===1&&propertyTags[0]===307?'超限':propertyTags.length?'限定效果·':'';
  const name=prefix+(property?.name??`原生属性 ${attributeId}`)+(property?.obsolete?'（已弃用）':'');
  if(!Number.isFinite(valueRaw))return name;
  return `${name} ${formatCnNativePropertyDelta({attributeId,calculateType,valueRaw})}`;
}
