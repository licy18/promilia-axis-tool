import {compileCnNativeActorBaseComponent} from './cnNativeActorBaseAttributes';
import {compileCnClientAttributeModules} from './cnProtocolAttributes';
import {compileCnGradeAttributes,bindCnGradeDamagePacket,CN_SUPPORTED_XIAOYU_GRADES} from './cnGradeAttributes';
import {compileCnLoadoutAttributes} from './cnLoadoutAttributes';
import {qFromFloat,qFromInt,qDiv,qToNumber,qAdd,qMul,qMax,Q16_ZERO} from './verifiedCombatFormulaRuntime';
import {matchesCnPlanningSourceMetadata} from '../../data/cnPlanningSourceData';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';
import {createDeterministicCriticalRandomSource} from '../runtime/criticalRandomSource';
import {resolveCnHeroFavorabilityBonus,resolveCnHomeTotemBonuses,resolveCnPetFavorabilityEffects} from '../../domain/cnPanelCultivation';

// Source construction mirrors current heroTpl.getHeroConfigAtt and
// heroManager.getHeroStarGiftByHeroIdAndRank, then uses native bucket units.
export function compileCnCultivationAttributes({actor,catalog,loadoutCatalog}) {
  if(catalog?.kind!=='cn-planning-cultivation-catalog'||!matchesCnPlanningSourceMetadata(catalog))
    throw new Error('CN cultivation requires the current source catalog');
  const tables=catalog.tables,c=actor.cultivation;
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  if(!integer(actor.level)||actor.level<1||!c||!integer(c.rank)||!CN_SUPPORTED_XIAOYU_GRADES.includes(c.grade)||c.breakLevel!==0||!Array.isArray(c.runeIds))
    throw new Error('CN source cultivation requires explicit level, talent rank, rune IDs, grade 0..6 and break zero');
  const one=(name,predicate)=>{const rows=tables[name]?.filter(predicate)??[];if(rows.length!==1)throw new Error(`CN cultivation source missing or ambiguous: ${name}`);return rows[0];};
  const hero=one('hero',r=>r.id===actor.characterId);
  const gradeAttributes=compileCnGradeAttributes({actor,catalog});
  one('hero_level',r=>r.lv===actor.level);
  const rank=one('talent_rank',r=>r.heroId===hero.id&&r.rank===c.rank);
  // 公测锁定配置独立同步 hero_lv 与 hero_rank。星赋阶段不限制战斗面板等级。
  const rankLimitsLevel=catalog.sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID;
  if(rankLimitsLevel&&actor.level>rank.rankLevelLimit)throw new Error('角色等级超过当前星赋阶段的来源上限');
  const components=[],sources=[],bonuses=new Map();
  sources.push(...gradeAttributes.sources);
  const parse=raw=>{
    if(raw==='')return [];
    if(typeof raw!=='string')throw new Error('CN cultivation attribute source missing');
    return raw.split('|').map(token=>{if(!/^\d+#-?\d+$/.test(token))throw new Error('CN cultivation attribute pair unsupported');
      const [id,value]=token.split('#').map(Number);if(!Number.isSafeInteger(id)||!Number.isSafeInteger(value))throw new Error('CN cultivation integer attribute required');return {id,value};});
  };
  const base=compileCnNativeActorBaseComponent({actor,catalog});
  if([1,5,229,230].some(id=>base.unresolvedAttributeIds.includes(id)))throw new Error('CN cultivated core combat attributes are unresolved');
  components.push(base);sources.push(...base.sources.map(source=>({source,usage:'level-base'})));
  const rune=(id,stage,usage)=>{
    const row=one('talent_rune',r=>r.id===id);
    components.push({kind:'native-talent-rune',attributes:parse(row.runeAttribute),stage,runeId:id});
    sources.push({table:'talent_rune',rowId:row.id,stage,usage});
    for(const pair of parse(row.runeSkill))bonuses.set(pair.id,(bonuses.get(pair.id)??0)+pair.value);
  };
  for(const previous of tables.talent_rank.filter(r=>r.heroId===hero.id&&r.rank<c.rank).sort((a,b)=>a.rank-b.rank)) {
    components.push({kind:'native-completed-talent-rank',stage:previous.rank,attributes:parse(previous.attribute)});
    sources.push({table:'talent_rank',rowId:previous.id,usage:'completed-rank'});
    for(const id of previous.rankBreakthroughItem.split('|').filter(Boolean).map(Number))rune(id,previous.rank,'completed-rank-rune');
  }
  const allowed=rank.rankBreakthroughItem.split('|').filter(Boolean).map(Number),selected=new Map();
  for(const id of c.runeIds) {
    const count=(selected.get(id)??0)+1;
    if(!integer(id)||count>allowed.filter(value=>value===id).length)throw new Error('星赋节点不属于当前阶段或数量超过来源节点数');
    selected.set(id,count);rune(id,rank.rank,'selected-current-rune');
  }
  components.push(...gradeAttributes.components);
  const loadout=compileCnLoadoutAttributes({actor,catalog:loadoutCatalog,hero});
  if(loadout){components.push(...loadout.components);sources.push(...loadout.sources);}
  const panelSelection=catalog.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID&&actor.cnReferenceAttributes?.kind!=='captured-opening-panel'
    ?actor.cnPanelCultivation:null;
  let heroUpstreamAttributes;
  if(panelSelection){
    const add=(kind,moduleType,attributes,propertyId=id=>id)=>{
      const pairs=Object.entries(attributes).map(([id,value])=>({id:propertyId(Number(id)),value}));
      if(pairs.length)components.push({kind,moduleType,attributes:pairs});
    };
    const heroFavor=resolveCnHeroFavorabilityBonus({characterId:hero.id,level:panelSelection.heroFavorabilityLevel});
    const totems=resolveCnHomeTotemBonuses(panelSelection.cnHomeTotems);
    const petFavor=resolveCnPetFavorabilityEffects({petId:panelSelection.petSelection?.petId,
      level:panelSelection.petSelection?.petFavorabilityLevel});
    add('native-hero-favorability',0,heroFavor.attributes);
    // Home totem HP is an additive contribution. The source table and
    // module 12 identify the property as 5, while the client extra bucket is 2005.
    add('native-home-totems',12,totems.attributes,id=>id===5?2005:id);
    if(petFavor.level!==null){
      heroUpstreamAttributes={};
      for(const component of components)for(const {id,value} of component.attributes)
        heroUpstreamAttributes[id]=Math.fround((heroUpstreamAttributes[id]??0)+Math.fround(value));
      add('native-pet-favorability-return',11,petFavor.heroReturnAttributes);
    }
  }
  const binding={kind:'cn-client-attribute-modules',source:{kind:'current-cultivation-sources',sourceSnapshotId:catalog.sourceSnapshotId,
    characterId:actor.characterId,level:actor.level,talentRank:c.rank,grade:c.grade,runeIds:[...c.runeIds]},modules:[0,10].map(moduleType=>({moduleType,
      subModules:components.filter(component=>(component.moduleType??(component.kind==='native-hero-grade'?10:0))===moduleType).map((component,id)=>({
        id,attributes:component.attributes.map(a=>({attrId:a.id,attrVal:a.value})),skills:[]}))}))};
  for(const moduleType of [1,2,11,12])if(components.some(c=>c.moduleType===moduleType))binding.modules.push({moduleType,
    subModules:components.filter(c=>c.moduleType===moduleType).map((component,id)=>({id,
      attributes:component.attributes.map(a=>({attrId:a.id,attrVal:a.value})),skills:[]}))});
  binding.modules.sort((a,b)=>a.moduleType-b.moduleType);
  const panel=compileCnClientAttributeModules({binding,battleInfo:tables.battle_info});
  return {...panel,scope:'source-level-and-talent-cultivation',components,sources,
    ...(heroUpstreamAttributes?{heroUpstreamAttributes}:{}),
    levelLimit:rankLimitsLevel?rank.rankLevelLimit:Math.max(...tables.hero_level.map(row=>row.lv)),
    ...(loadout?{loadout}:{}),elementPropertyIds:Object.fromEntries(tables.battle_info.filter(r=>r.attrVal>=51&&r.attrVal<=60).map(r=>[r.elementType,r.attrVal])),
    gradeAttributes,unresolvedAttributeIds:base.unresolvedAttributeIds,skillLevelBonuses:Object.fromEntries(bonuses),enabledGrades:[...CN_SUPPORTED_XIAOYU_GRADES],secondPassiveWired:false};
}

const resolvePlannedPanel=actor=>actor?.cnCultivationAttributes??
  (actor?.cnReferenceAttributes?.kind==='captured-opening-panel'?actor.cnReferenceAttributes:null);

export function bindCnCultivationDamagePacket(packet,actor) {
  const panel=resolvePlannedPanel(actor);
  if(!panel)return bindCnGradeDamagePacket(packet,actor);
  if(packet.damage?.cultivationAttributeBinding)throw new Error('CN source panel cannot be applied twice');
  const value=id=>panel.attributes.find(a=>a.id===id)?.effectiveValue??0;
  const ratio=raw=>qToNumber(qDiv(qFromFloat(raw),qFromInt(10000)));
  const binding={source:panel.source,sourceSnapshotId:panel.loadout?.sourceSnapshotId??panel.source.sourceSnapshotId,serverModuleCompared:false};
  let damage=packet.damage;
  if(damage) {
    damage={...damage,cultivationAttributeBinding:binding};
    if(damage.mode!=='real') {
      const elementId=panel.elementPropertyIds[damage.elementType];
      if(!Number.isInteger(elementId)||damage.elementPropertyId!=null&&damage.elementPropertyId!==elementId)
        throw new Error('CN loadout elemental stats require the native damage elemental type');
      damage={...damage,elementPropertyId:elementId,damageUp:(damage.damageUp??0)+ratio(value(21)),
        elementUp:(damage.elementUp??0)+ratio(value(elementId)),penetration:(damage.penetration??0)+ratio(value(29)),
        flatPenetration:(damage.flatPenetration??0)+value(107)};
      if(damage.mode==='normal') {
        damage.criticalChance=ratio(value(7));damage.criticalDamage=value(8);
        const observedRoll=packet.recordedContact?.criticalRollRaw;
        const observed=Number.isSafeInteger(observedRoll)&&observedRoll>=0&&observedRoll<10000;
        let criticalSample=observed?{randomRaw:observedRoll,sampleKey:packet.hitKey,
          reference:'recorded-element-critical-roll',clientRandomObserved:true}:null;
        if(!observed&&actor.loadoutCriticalPolicy==='native-random-sample'&&actor.ordinaryCriticalSeed!=null){
          if(!Number.isSafeInteger(actor.ordinaryCriticalSeed)||actor.ordinaryCriticalSeed<0||actor.ordinaryCriticalSeed>4294967295||!packet.hitKey)
            throw new Error('CN ordinary critical requires a declared seed and unique hit identity');
          const random=createDeterministicCriticalRandomSource({seed:`${actor.ordinaryCriticalSeed}|${packet.hitKey}`}),
            sample=random.nextSample(10000,{actionId:packet.actionId,hitIdentity:packet.hitKey});
          criticalSample={seed:actor.ordinaryCriticalSeed,randomRaw:sample.value,sampleKey:packet.hitKey,
            algorithm:random.algorithm,reference:'seeded-hit-identity-reference',clientRandomObserved:false};
        }
        if(criticalSample){
          damage.criticalRandom=criticalSample.randomRaw/10000;
          if(!observed)damage.criticalPolicy='native-random-sample';
          damage.ordinaryCriticalChanceRaw=value(7);
          const criticalDamage=panel.attributes.find(a=>a.id===8);
          damage.ordinaryCriticalDamageRaw=criticalDamage&&Number.isFinite(criticalDamage.baseValue)
            ? qToNumber(qMax(Q16_ZERO,qAdd(qMul(qFromFloat(criticalDamage.baseValue),
              qAdd(qFromInt(1),qFromFloat(criticalDamage.percent??0))),qFromFloat(criticalDamage.extraValue??0))))
            : (criticalDamage?.baseRawValue??value(8));
          damage.ordinaryCriticalSample=criticalSample;
        }else if(!observed&&actor.loadoutCriticalPolicy==='expected-critical-reference'){
          damage.criticalPolicy='expected-critical-reference';
          damage.ordinaryCriticalChanceRaw=value(7);
          const criticalDamage=panel.attributes.find(a=>a.id===8);
          damage.ordinaryCriticalDamageRaw=criticalDamage&&Number.isFinite(criticalDamage.baseValue)
            ? qToNumber(qMax(Q16_ZERO,qAdd(qMul(qFromFloat(criticalDamage.baseValue),
              qAdd(qFromInt(1),qFromFloat(criticalDamage.percent??0))),qFromFloat(criticalDamage.extraValue??0))))
            : (criticalDamage?.baseRawValue??value(8));
        }
        if((actor.loadoutCriticalPolicy??'non-critical-reference')==='non-critical-reference'&&damage.critical===false)damage.criticalPolicy='non-critical-reference';
        else if(actor.loadoutCriticalPolicy==='native-random-sample'&&Number.isFinite(damage.criticalRandom)&&damage.criticalRandom>=0&&damage.criticalRandom<=1)
          damage.critical=damage.criticalRandom<damage.criticalChance;
        else if(actor.loadoutCriticalPolicy==='expected-critical-reference'){
          damage.criticalPolicy='expected-critical-reference';
          if(typeof damage.critical!=='boolean')damage.critical=false;
        }
        else throw new Error('CN loadout requires an explicit ordinary critical policy');
      }
      if(damage.mode==='overlimit') {
        damage.masteryCriticalChanceRaw=(damage.masteryCriticalChanceRaw??(damage.masteryCriticalChance??0)*10000)+value(231);
        delete damage.masteryCriticalChance;
      }
    }
  }
  let weakness=packet.weakness;
  if(weakness) {
    // Permanent module attributes have no selective tags. Property 222 already
    // includes the native 10000 baseline; it is a multiplier, not a bonus.
    if(weakness.skillMultiplier!=null&&weakness.skillMultiplier!==1)throw new Error('CN loadout weakness multiplier conflicts with the source panel');
    weakness={...weakness,skillMultiplier:ratio(value(222)),skillMultiplierRaw:value(222)};
  }
  return {...packet,...(damage?{damage}:{}),...(weakness?{weakness}:{}),
    ...(packet.energy?{energy:{...packet.energy,generalBonus:(packet.energy.generalBonus??0)+ratio(value(105))}}:{})};
}

export function resolveCnCultivationContexts({scenario,contract}) {
  if(!scenario.actors.some(resolvePlannedPanel))return contract;
  const result={...contract};
  for(const [key,map] of [['targetInjections','contextsByActor'],['automaticWindConsumption','damageByActor'],['automaticLightConsumption','contextsByActor']])
    if(contract[key]?.[map])result[key]={...contract[key],[map]:structuredClone(contract[key][map])};
  if(contract.automaticLightAfterDamage)result.automaticLightAfterDamage=structuredClone(contract.automaticLightAfterDamage);
  const apply=(actorId,context)=>{
    const actor=scenario.actors.find(a=>a.id===actorId);
    const panel=resolvePlannedPanel(actor);
    if(!panel)return;
    const value=id=>{const v=panel.attributes.find(a=>a.id===id)?.effectiveValue;
      if(!Number.isFinite(v))throw new Error(`CN cultivation combat attribute ${id} unresolved`);return v;};
    const damage=context.damage??context;
    damage.attack=value(1);damage.actorDefense=value(3);damage.attackerLevel=actor.level;
    damage.mastery=value(229);
    if(context.weakness)context.weakness.breakValue=value(230);
    damage.basePanelBinding={kind:panel.kind??'native-cultivation',actorId,source:panel.source};
    if(context.realDamage){context.realDamage.attack=value(1);context.realDamage.basePanelBinding=damage.basePanelBinding;}
  };
  for(const [key,map] of [['targetInjections','contextsByActor'],['automaticWindConsumption','damageByActor'],['automaticLightConsumption','contextsByActor']])
    for(const [actorId,context] of Object.entries(result[key]?.[map]??{}))apply(actorId,context);
  if(result.automaticLightAfterDamage)apply(result.automaticLightAfterDamage.actorId,result.automaticLightAfterDamage.damage);
  return result;
}
