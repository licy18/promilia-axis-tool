// Current heroTpl.getHeroConfigAtt. Pure source-table math, shared by the
// original static-property adapter and the CN cultivation compiler.
export function parseCnNativeAttributePairs(raw) {
  const map=new Map();
  if(raw==='')return map;
  if(typeof raw!=='string')throw new Error('native-attribute-source-not-string');
  for(const token of raw.split('|')) {
    const fields=token.split('#');
    if(fields.length!==2||!/^[1-9]\d*$/.test(fields[0])||
      (fields[1]!==''&&!/^-?\d+(?:\.\d+)?$/.test(fields[1])))throw new Error('native-attribute-pair-invalid');
    const [id,value]=fields.map(Number);
    if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(value)||map.has(id))throw new Error('native-attribute-pair-invalid');
    map.set(id,fields[1]===''?null:value);
  }
  return map;
}

// FormulaUtility.CalculateAttribute multiplies and divides as separate floats.
export function scaleCnEnemyTemplateAttribute(base, growth, divisor) {
  const f = Math.fround;
  return f(f(f(base) * f(growth)) / divisor);
}
export function compileCnNativeActorBaseComponent({actor,catalog}) {
  const unique=(name,predicate)=>{
    const rows=(catalog.tables[name]??[]).filter(predicate);
    if(rows.length!==1)throw new Error(`native-attribute-source-ambiguous:${name}`);
    return rows[0];
  };
  const hero=unique('hero',r=>r.id===actor.characterId),unit=unique('unit_property',r=>r.id===hero.propertyId);
  const level=unique('template_hero',r=>r.id===actor.level),base=unique('template_value',r=>r.id===level.baseAttribute);
  const factor=unique('template_value',r=>r.id===unit.baseAttributeId);
  const factors=parseCnNativeAttributePairs(factor.baseAttribute),attributes=[],missing=[];
  const scaled=new Set([1,3,5,201,229,230]);
  for(const [id,value] of parseCnNativeAttributePairs(base.baseAttribute)) {
    if(!factors.has(id))continue;
    if(value===null||factors.get(id)===null){missing.push(id);continue;}
    const product=value*factors.get(id),raw=scaled.has(id)?product/10000:product;
    const finalValue=id===5?Math.floor(raw):Math.floor(raw+.5);
    if(!Number.isSafeInteger(finalValue))throw new Error('native-attribute-result-not-safe-integer');
    attributes.push({id,value:finalValue});
  }
  return {kind:'native-actor-base',attributes,units:'client-raw',unresolvedAttributeIds:missing,complete:missing.length===0,
    appliedToFinalStats:false,sources:[`unit_property:${unit.id}`,`template_hero:${level.id}`,`template_value:${base.id}`,`template_value:${factor.id}`]};
}
