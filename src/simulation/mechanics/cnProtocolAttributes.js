import {qFromFloat,qFromInt,qToNumber,qToFloat32,qAdd,qMul,qDiv,qMax,Q16_ONE,Q16_ZERO} from './verifiedCombatFormulaRuntime';
const scaled=new Set([1,3,5,201,229,230]);
const f=Math.fround;
function finalAttribute(v) {
  if(v.id>=1000)return {};
  const raw=qMax(Q16_ZERO,qAdd(qMul(qFromFloat(v.baseValue),qAdd(Q16_ONE,qFromFloat(v.percent))),qFromFloat(v.extraValue)));
  // GetOutputDamage requests CRI without ratio conversion, CRI_DMG with it.
  return {effectiveValue:v.id===8?qToFloat32(qDiv(raw,qFromInt(10000))):qToNumber(raw)};
}

function compileAttributeModules({binding,battleInfo,skillEntries=[]},clientRaw=false) {
  if(binding?.kind!==(clientRaw?'cn-client-attribute-modules':'cn-fight-attribute-modules')||!binding.source||!Array.isArray(binding.modules)||!Array.isArray(battleInfo))
    throw new Error('CN protocol attributes require explicit source modules and battle definitions');
  const definitions=new Map(battleInfo.map(r=>[r.attrVal,r]));
  if(definitions.size!==battleInfo.length) throw new Error('CN protocol attribute definitions ambiguous');
  const values=new Map(),journal=[],moduleIds=new Set();
  const get=id=>values.get(id)??{id,baseValue:0,percent:0,extraValue:0};
  const add=(id,raw,source)=>{
    if(id===0)return;
    if(!Number.isInteger(id)||id<1||id>=3000||!(clientRaw?Number.isFinite(raw)&&Number.isFinite(f(raw)):Number.isSafeInteger(raw))||!definitions.has(id))
      throw new Error('CN protocol attribute ID/value or definition unsupported');
    const value=get(id),bucket=Math.trunc(id/1000);
    let amount=f(raw);if(!clientRaw&&scaled.has(id))amount=f(amount/10000);
    if(bucket===0)value.baseValue=f(value.baseValue+amount);
    if(bucket===1)value.percent=f(value.percent+f(amount/10000));
    if(bucket===2)value.extraValue=f(value.extraValue+amount);
    const group=definitions.get(id).attrGroup;
    if(group) {
      const [baseId,type]=group.split('|').map(Number);
      if(!definitions.has(baseId)||![1,2,3].includes(type)) throw new Error('CN protocol attribute group unsupported');
      if(baseId!==id) {
        const base=get(baseId);
        if(type===2)base.percent=value.percent;
        if(type===3)base.extraValue=value.extraValue;
        values.set(baseId,base);
      }
    }
    values.set(id,value);journal.push({attributeId:id,rawValue:raw,...(clientRaw?{units:'client-raw'}:{}),...source});
  };
  for(const module of binding.modules) {
    // HeroAttrModuleType also includes Pet Favor (11) and Home Totem (12).
    if(!Number.isInteger(module.moduleType)||module.moduleType<0||module.moduleType>12||moduleIds.has(module.moduleType)||!Array.isArray(module.subModules))
      throw new Error('CN protocol module identity invalid');
    moduleIds.add(module.moduleType);
    if(module.moduleType===7) {journal.push({moduleType:7,operation:'excluded-battle-element-module'});continue;}
    const seen=new Set();
    for(const sub of module.subModules) {
      if(!Number.isSafeInteger(sub.id)||seen.has(sub.id)||!Array.isArray(sub.attributes)||!Array.isArray(sub.skills)) throw new Error('CN protocol submodule invalid');
      seen.add(sub.id);
      for(const a of sub.attributes)add(a.attrId,a.attrVal,{moduleType:module.moduleType,subModuleId:sub.id,sourceKind:'fight-attr'});
      for(const skill of sub.skills) {
        if(!Number.isInteger(skill.skillId)||!Number.isInteger(skill.skillLv))throw new Error('CN protocol skill identity invalid');
        if(skill.skillId<=0)continue;
        const rows=skillEntries.filter(r=>r.skillEntryId===skill.skillId&&r.skillLv===skill.skillLv);
        if(rows.length!==1)throw new Error('CN protocol skill mainAttr source missing or ambiguous');
        if(!rows[0].mainAttr)continue;
        for(const pair of rows[0].mainAttr.split('|')) {
          if(!/^\d+#-?\d+$/.test(pair))throw new Error('CN protocol skill attribute pair invalid');
          const [id,value]=pair.split('#').map(Number);
          add(id,value,{moduleType:module.moduleType,subModuleId:sub.id,sourceKind:'skill-entry-main-attr',sourceRowId:rows[0].Id});
        }
      }
    }
  }
  return {source:binding.source,scope:clientRaw?'explicit-client-raw-modules':'explicit-protocol-modules',journal,attributes:[...values.values()].map(v=>({...v,
    // AliveProperty.SetBaseAttribute converts each bucket separately;
    // BattlePropertyData.RefreshBaseProperty combines them in MyFloat.
    ...finalAttribute(v)}))};
}

// Server attrVal integers and locally calculated float32 accessory values have
// different wire units. Both enter the same native bucket reducer above.
export function compileCnProtocolAttributes(options) {
  return compileAttributeModules(options);
}

export function compileCnClientAttributeModules(options) {
  return compileAttributeModules(options,true);
}
