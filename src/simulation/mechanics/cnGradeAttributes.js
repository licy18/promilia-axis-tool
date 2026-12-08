import {parseCnNativeAttributePairs} from './cnNativeActorBaseAttributes';
import {qFromFloat,qFromInt,qDiv,qToNumber} from './verifiedCombatFormulaRuntime';
import {matchesCnPlanningSourceMetadata} from '../../data/cnPlanningSourceData';

export const CN_SUPPORTED_HERO_GRADES=Object.freeze([0,1,2,3,4,5,6]);
export const CN_SUPPORTED_XIAOYU_GRADES=CN_SUPPORTED_HERO_GRADES;

// SkillProperty.GetSkill first applies the grade map (before the skin map).
export function resolveCnGradeSkillId(actor,skillId){
  const grade=actor?.cnCultivationAttributes?.gradeAttributes??actor?.cnGradeAttributes;
  return grade?.skillReplacements?.find(pair=>pair.sourceSkillId===skillId)?.targetSkillId??skillId;
}

// The client receives HeroAttrModuleType.HamtHeroGrade (10) from the server.
// The local source reference reconstructs the permanent unlocked grade rows;
// it does not claim to have compared an actual server module payload.
export function compileCnGradeAttributes({actor,catalog}) {
  const grade=actor.cultivation?.grade;
  if(catalog?.kind!=='cn-planning-cultivation-catalog'||!matchesCnPlanningSourceMetadata(catalog)||
      !CN_SUPPORTED_HERO_GRADES.includes(grade))
    throw new Error('CN grade attributes require a supported source binding and grade 0..6');
  const components=[],sources=[],values=new Map();
  let currentEffects=[];
  for(let current=0;current<=grade;current++) {
    const rows=catalog.tables.hero_grade.filter(r=>r.heroId===actor.characterId&&r.grade===current);
    if(rows.length!==1)throw new Error('CN unlocked grade row missing or ambiguous');
    const row=rows[0];
    const effects=String(row.mainSkill).split('|').filter(Boolean).map(id=>{
      const matches=catalog.tables.hero_grade_effect.filter(r=>r.id===Number(id)&&r.heroId===actor.characterId);
      if(matches.length!==1)throw new Error('CN grade skill mappings require an explicit native binding');
      return matches[0];
    });
    if(current===grade)currentEffects=effects;
    const attributes=[...parseCnNativeAttributePairs(row.mainAttr)].map(([id,value])=>{
      if(!Number.isSafeInteger(value))throw new Error('CN grade attribute source unsupported');
      const definitions=catalog.tables.battle_info.filter(d=>d.attrVal===id);
      if(definitions.length!==1)throw new Error('CN grade battle definition missing');
      values.set(id,(values.get(id)??0)+value);return {id,value};
    });
    components.push({kind:'native-hero-grade',grade:current,rowId:row.id,attributes});
    sources.push({table:'hero_grade',rowId:row.id,grade:current,usage:'unlocked-grade'});
    sources.push(...effects.map(r=>({table:'hero_grade_effect',rowId:r.id,grade:current,usage:'grade-skill-mapping'})));
  }
  const initialElementIds=[],replacements=new Map();
  for(const effect of currentEffects){
    for(const token of String(effect.gradeSkill).split('|').filter(Boolean)){
      if(!/^[1-9]\d*$/.test(token))throw new Error('CN grade initial element source cannot be parsed');
      if(!initialElementIds.includes(Number(token)))initialElementIds.push(Number(token));
    }
    for(const token of String(effect.switchSkill).split('|').filter(Boolean)){
      if(!/^[1-9]\d*#[1-9]\d*$/.test(token))throw new Error('CN grade skill replacement source cannot be parsed');
      const [sourceSkillId,targetSkillId]=token.split('#').map(Number);
      if(replacements.has(sourceSkillId)&&replacements.get(sourceSkillId)!==targetSkillId)throw new Error('CN grade skill replacements conflict');
      replacements.set(sourceSkillId,targetSkillId);
    }
  }
  const skillReplacements=[...replacements].map(([sourceSkillId,targetSkillId])=>({sourceSkillId,targetSkillId}));
  const gradeSource=catalog.gradeSourcesByHero?.[actor.characterId];
  if(gradeSource){
    const stage=gradeSource.stages?.find(stage=>stage.grade===grade),row=components.at(-1);
    if(gradeSource.kind!=='cn-character-grade-source'||gradeSource.ownerKey!==`hero:${actor.characterId}`||
      gradeSource.sourceSnapshotId!==catalog.sourceSnapshotId||gradeSource.build!==catalog.build||gradeSource.issues?.length||
      !stage||stage.gradeRowId!==row.rowId||stage.effectRowIds.join('|')!==currentEffects.map(effect=>effect.id).join('|')||stage.initialElementIds.join('|')!==initialElementIds.join('|')||
      JSON.stringify(stage.skillReplacements)!==JSON.stringify(skillReplacements)||
      !Array.isArray(gradeSource.objects)||!Array.isArray(gradeSource.formulas))
      throw new Error('CN grade element source differs from its current table mapping');
  }
  const initialElementObjects=initialElementIds.length?structuredClone(gradeSource?.objects??catalog.gradeElementObjects??[]):[];
  const initialElementFormulas=initialElementIds.length?(gradeSource?.formulas??catalog.gradeElementFormulas??[]).map(formula=>
    structuredClone(formula.nativeProgram?{...formula.nativeProgram,build:catalog.build}:formula)):[];
  const xiaoyuBeforeDamage=actor.characterId===101010&&initialElementIds.join('|')==='101010222|101010226'&&initialElementObjects.length;
  const initialElementRuntime=!initialElementIds.length?'none':xiaoyuBeforeDamage?'curated-before-damage':
    gradeSource?'native-source-preload':'unbound-source';
  const elementPropertyIds=Object.fromEntries(catalog.tables.battle_info.filter(r=>r.attrVal>=51&&r.attrVal<=60).map(r=>[r.elementType,r.attrVal]));
  return {source:{sourceSnapshotId:catalog.sourceSnapshotId,characterId:actor.characterId,grade},components,sources,
    attributes:Object.fromEntries(values),elementPropertyIds,attributePolicy:'cumulative-unlocked-source-rows',
    serverModuleCompared:false,moduleType:10,initialElementIds,skillReplacements,initialElementRuntime,
    initializationPolicy:'current-grade-declared-list-once-reference',initialElementObjects,initialElementFormulas,
    initialElementFormulaSource:initialElementIds.length?structuredClone(catalog.gradeElementFormulaSource??null):null};
}

export function bindCnGradeDamagePacket(packet,actor) {
  const cultivated=actor?.cnCultivationAttributes,grade=cultivated?.gradeAttributes??actor?.cnGradeAttributes;
  if(!grade||!packet.damage||packet.damage.mode==='real'||!Object.keys(grade.attributes).length)return packet;
  const original=packet.damage,raw=grade.attributes;
  if(original.gradeAttributeBinding)throw new Error('CN grade damage attributes cannot be applied twice');
  const elementId=grade.elementPropertyIds[original.elementType];
  if(Object.keys(raw).some(id=>Number(id)>=51&&Number(id)<=60)&&!Number.isInteger(original.elementType))throw new Error('CN grade elemental bonus requires the source damage elemental type');
  if(original.elementPropertyId!=null&&elementId!=null&&original.elementPropertyId!==elementId)throw new Error('CN grade source elemental property conflicts with the packet');
  const ratio=value=>qToNumber(qDiv(qFromFloat(value??0),qFromInt(10000)));
  const damage={...original,damageUp:(original.damageUp??0)+ratio(raw[21]),
    elementUp:(original.elementUp??0)+ratio(raw[elementId]),
    ...(elementId!=null?{elementPropertyId:elementId}:{}),
    gradeAttributeBinding:{...grade.source,attributePolicy:grade.attributePolicy,attributes:{...raw},serverModuleCompared:false}};
  if(original.mode==='overlimit') {
    damage.mastery=original.mastery+(cultivated?0:raw[229]??0);
    if(raw[231]) {
      damage.masteryCriticalChanceRaw=(original.masteryCriticalChanceRaw??(original.masteryCriticalChance??0)*10000)+raw[231];
      delete damage.masteryCriticalChance;
    }
  }
  return {...packet,damage};
}
