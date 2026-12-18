import sourceCatalog from '../data/generated/cn3217420PanelCultivation.json';
import geneSkillStatus from '../data/generated/cn3217420PetGeneSkillStatus.json';
import liveSourceCatalog from '../data/generated/cn35102511PanelCultivation.json';
import liveGeneSkillStatus from '../data/generated/cn35102511PetGeneSkillStatus.json';
import {CN_LIVE_35102511_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {snapshotRuntimeDefinition} from './immutableRuntimeData';
import {roundToEven} from '../simulation/mechanics/verifiedCombatFormulaRuntime';

const catalog=snapshotRuntimeDefinition(sourceCatalog);
const {heroFavorability,petPotential,petGenes,petFavorability,petCodex,homeTotems,attributeLabels,diagnostics}=catalog;
const genesById=new Map(petGenes.entries.map(gene=>[gene.id,gene]));
const livePetGenes=snapshotRuntimeDefinition(liveSourceCatalog.petGenes);
const liveGenesById=new Map(livePetGenes.entries.map(gene=>[gene.id,gene]));
const petFavorabilityByLevel=new Map(petFavorability.levels.map(row=>[row.level,row]));

const scaledTemplateIds=new Set([1,3,5,229,230]);
const f=Math.fround;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value:{};
const integer=value=>typeof value==='number'?value:
  typeof value==='string'&&/^\d+$/.test(value)?Number(value):NaN;
const inRange=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const own=(value,key)=>Object.hasOwn(value,key)?value[key]:undefined;

function sumAttributes(rows){
  const total={};
  for(const row of rows)for(const [attrId,value] of Object.entries(row))
    total[attrId]=(total[attrId]??0)+value;
  return total;
}

function displayAttributes(attributes){
  return Object.entries(attributes).map(([id,value])=>{
    const attrId=Number(id);
    const definition=attributeLabels[attrId];
    return {attrId,value,name:definition?.name??String(id),isRatio:definition?.isRatio??false};
  });
}

export const CN_PANEL_CULTIVATION_DEFAULTS=Object.freeze({
  baseline:Object.freeze({heroFavorabilityLevel:0}),
  petSelection:Object.freeze({
    potentialLevelsByAttrId:Object.freeze({}),geneSlots:Object.freeze([]),petFavorabilityLevel:null,
  }),
  projectTransport:Object.freeze({
    cnPetCodex:Object.freeze({mode:'unset',claimedRewardIdsBySpeciesId:Object.freeze({})}),
    cnHomeTotems:Object.freeze({levelsByBuildId:Object.freeze({})}),
  }),
});

export function getCnPanelCultivationCatalog(){
  return catalog;
}

export function normalizeCnHeroFavorabilityLevel(characterId,value){
  const maxLevel=own(heroFavorability,characterId)?.maxLevel??0;
  const level=integer(value);
  return inRange(level,0,maxLevel)?level:0;
}

export function normalizeCnPetPotentialLevels(raw){
  const input=record(raw);
  const levels={};
  for(const dimension of petPotential.dimensions){
    const level=integer(own(input,dimension.attrId));
    if(dimension.levels.some(row=>row.level===level))levels[dimension.attrId]=level;
  }
  return levels;
}

function inspectGeneSlots(raw,{genes=genesById,maxSlots=petGenes.maxSlots}={}){
  const slots=[],issues=[],occupied=new Set(),selectedGenes=new Set();
  for(const input of Array.isArray(raw)?raw:[]){
    const slot=integer(input?.slot),geneId=integer(input?.geneId),geneLevel=integer(input?.geneLevel??0);
    if(!inRange(slot,1,maxSlots)||!genes.has(geneId)||geneLevel!==0){
      issues.push({code:'invalid-gene-slot',slot,geneId,message:'奇波因子槽位、因子或个体等级无效'});
      continue;
    }
    if(occupied.has(slot)||selectedGenes.has(geneId)){
      issues.push({code:occupied.has(slot)?'duplicate-gene-slot':'duplicate-gene-id',slot,geneId,message:'奇波因子或槽位重复'});
      continue;
    }
    occupied.add(slot);selectedGenes.add(geneId);
    slots.push({slot,geneId,geneLevel});
  }
  return {slots:slots.sort((a,b)=>a.slot-b.slot),issues};
}

export function normalizeCnPetGeneSlots(raw){
  return inspectGeneSlots(raw).slots;
}

export function normalizeCnPetFavorabilityLevel(value){
  const level=integer(value);
  return petFavorabilityByLevel.has(level)?level:null;
}

export function normalizeCnPetCodex(raw){
  const mode=raw?.mode==='manual'?'manual':'unset';
  const claimedRewardIdsBySpeciesId={};
  for(const [key,input] of Object.entries(record(raw?.claimedRewardIdsBySpeciesId))){
    const speciesId=integer(key);
    const available=own(petCodex.rewardsBySpeciesId,speciesId);
    if(!available||!Array.isArray(input))continue;
    const byId=new Map(available.map(row=>[row.rewardId,row]));
    const levels=new Set(),claimed=[];
    for(const value of input){
      const reward=byId.get(integer(value));
      if(!reward||levels.has(reward.level))continue;
      levels.add(reward.level);claimed.push(reward);
    }
    if(claimed.length)claimedRewardIdsBySpeciesId[speciesId]=claimed.sort((a,b)=>a.level-b.level).map(row=>row.rewardId);
  }
  return {mode,claimedRewardIdsBySpeciesId};
}

export function normalizeCnHomeTotems(raw){
  const levelsByBuildId={};
  for(const [key,value] of Object.entries(record(raw?.levelsByBuildId))){
    const buildId=integer(key),level=integer(value);
    const totem=own(homeTotems,buildId);
    if(totem&&(level===0||totem.levels.some(row=>row.level===level)))levelsByBuildId[buildId]=level;
  }
  return {levelsByBuildId};
}

export function resolveCnHeroFavorabilityBonus({characterId,level:value}){
  const entry=own(heroFavorability,characterId);
  const maxLevel=entry?.maxLevel??0,supported=maxLevel>0;
  const level=normalizeCnHeroFavorabilityLevel(characterId,value);
  const attributes=sumAttributes((entry?.levels??[]).filter(row=>row.level<=level).map(row=>row.attributes));
  const issues=value!=null&&integer(value)!==level?[{
    code:supported?'invalid-hero-favorability-level':'hero-favorability-unavailable',
    message:supported?'角色好感度需为来源支持的整数等级':'该角色无公测好感度加成来源',
  }]:[];
  return {supported,maxLevel,level,attributes,displayRows:displayAttributes(attributes),issues};
}

export function resolveCnHomeTotemBonuses(cnHomeTotems){
  const {levelsByBuildId}=normalizeCnHomeTotems(cnHomeTotems);
  const totems=Object.values(homeTotems).map(entry=>{
    const level=levelsByBuildId[entry.buildId]??0;
    const attributes=entry.levels.find(row=>row.level===level)?.attributes??{};
    return {...entry,level,maxLevel:entry.levels.length,attributes,displayRows:displayAttributes(attributes)};
  });
  const attributes=sumAttributes(totems.map(row=>row.attributes));
  return {levelsByBuildId,attributes,totems,totalActiveCount:totems.filter(row=>row.level>0).length,
    displayRows:displayAttributes(attributes)};
}

export function resolveCnPetFavorabilityEffects({petId,level:value,heroUpstreamAttributes}){
  const level=own(petPotential.speciesTemplates,petId)?normalizeCnPetFavorabilityLevel(value):null;
  const row=petFavorabilityByLevel.get(level),petInheritRatioBps=row?.petInheritRatioBps??0;
  const petInheritAttributes={};
  if(row&&heroUpstreamAttributes){
    const ratio=petInheritRatioBps/10000;
    const sixDimensions=new Set(petPotential.dimensions.map(dimension=>dimension.attrId));
    const inherit=(id,value)=>{petInheritAttributes[id]=(petInheritAttributes[id]??0)+Math.floor(value*ratio);};
    for(const source of petFavorability.inheritance){
      const base=heroUpstreamAttributes[source.attrId]??0;
      if(sixDimensions.has(source.attrId)){
        const extra=heroUpstreamAttributes[source.petAttrId]??0;
        const percent=heroUpstreamAttributes[1000+source.attrId]??0;
        const extraAdjustment=petFavorability.inheritance.find(item=>item.attrId===source.petAttrId)?.adjustment??0;
        const add=Math.floor(f(f(f(base*percent)/10000)+extra));
        inherit(source.petAttrId,f(f(f(base+source.adjustment)+add)+extraAdjustment));
      }else{
        // GetHeroAttValue resolves the full group even for an extra ID,
        // then the provider writes that second contribution under the original key.
        const group=attributeLabels[source.attrId]?.attrGroup;
        const groupId=group?Number(group.split('|')[0]):null;
        const groupBase=heroUpstreamAttributes[groupId]??0;
        const percent=heroUpstreamAttributes[1000+groupId]??0;
        const extra=heroUpstreamAttributes[2000+groupId]??0;
        const total=group?roundToEven(f(f(groupBase+f(f(groupBase*percent)/10000))+extra)):Math.floor(base);
        inherit(source.attrId,total+source.adjustment);
      }
    }
  }
  return {level,heroReturnAttributes:row?.heroReturnAttributes??{},petInheritRatioBps,petInheritAttributes,
    scopeNotice:'主人继承使用开局上游属性的客户端公式参考，仍需独立服务器对照。'};
}

export function resolveCnPetPotentialAttributes({petId,petLevel,potentialLevelsByAttrId}){
  const configured=normalizeCnPetPotentialLevels(potentialLevelsByAttrId);
  const species=own(petPotential.speciesTemplates,petId);
  const growth=own(petPotential.growthTemplates,petLevel);
  const firstGrowth=petPotential.growthTemplates[1];
  // Every hobby in this snapshot has the same six factors.
  const hobby=petPotential.hobbies[0].factors;
  const available=Boolean(species&&growth),active=available&&Object.keys(configured).length>0;
  const baseAttributesByAttrId={},deltaVsDefault={};
  const dimensions=petPotential.dimensions.map((dimension,index)=>{
    const {attrId,isRatio}=dimension,level=configured[attrId]??null;
    const value=dimension.levels.find(row=>row.level===level)?.value??null;
    if(!available)return {...dimension,level,value,baseValue:null,defaultValue:null,delta:null};
    const divisor=scaledTemplateIds.has(attrId)?10000:1;
    const defaultValue=f(f(f((species.default??species.cultivation)[index])*f(firstGrowth[index]))/divisor);
    // GetPetConfigAtt widens the float inputs to double through multiplication and division.
    const templateValue=f(f(species.cultivation[index])*f(growth[index])/divisor);
    const hobbyFactor=hobby[index]/100,comprehension=value===null?1:value/100;
    const baseValue=active?f(isRatio?templateValue+100*hobbyFactor+100*comprehension:
      templateValue*hobbyFactor*comprehension):defaultValue;
    baseAttributesByAttrId[attrId]=baseValue;
    deltaVsDefault[attrId]=baseValue-defaultValue;
    return {...dimension,level,value,baseValue,defaultValue,delta:deltaVsDefault[attrId]};
  });
  return {active,dimensions,baseAttributesByAttrId,deltaVsDefault,
    scopeNotice:available?'客户端普通奇波潜能参考。启用后六维使用所选奇波等级，未设置的档位使用客户端缺省因子。':'缺少当前物种或等级的潜能源表。'};
}

export function resolveCnPetGeneEffects({geneSlots,sourceSkillIds=[],sourceSnapshotId}){
  const live=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID;
  const sourceGenes=live?liveGenesById:genesById;
  const statusCatalog=live?liveGeneSkillStatus:geneSkillStatus;
  const {slots,issues}=inspectGeneSlots(geneSlots,{genes:sourceGenes,maxSlots:live?livePetGenes.maxSlots:petGenes.maxSlots});
  const selections=slots.map(slot=>{
    const gene=sourceGenes.get(slot.geneId);
    return [{...slot,description:gene.description},gene];
  });
  const staticAttributes=sumAttributes(selections.map(([,gene])=>gene.attributes));
  const activeSkillIds=[],supportedSkillIds=[],pendingSkillGenes=[];
  const skillStatuses={};
  for(const [slot,gene] of selections){
    if(!gene.hasSkillEffect)continue;
    activeSkillIds.push(gene.skillId);
    const compiled=statusCatalog.entries[gene.skillId];
    const status=compiled?.status==='fixed-boss-inactive'?'fixed-boss-inactive':
      compiled?.status==='executable'||sourceSkillIds.includes(gene.skillId)?'supported':'pending';
    const reason=status==='supported'?null:compiled?.reason??'触发效果待接入';
    const label=status==='supported'?'触发已接入':status==='fixed-boss-inactive'?'固定木桩不触发':'触发待接入';
    skillStatuses[gene.skillId]={status,reason,label};
    if(status==='supported')supportedSkillIds.push(gene.skillId);
    else pendingSkillGenes.push({...slot,skillId:gene.skillId,name:gene.name,status,reason});
  }
  return {slots:selections.map(([slot])=>slot),staticAttributes,activeSkillIds,supportedSkillIds,pendingSkillGenes,skillStatuses,issues};
}

export function resolveCnPetCodexBonus({petId,cnPetCodex}){
  const speciesId=integer(petId),availableRewards=own(petCodex.rewardsBySpeciesId,speciesId)??[];
  const {mode,claimedRewardIdsBySpeciesId}=normalizeCnPetCodex(cnPetCodex);
  const claimedRewardIds=mode==='manual'?claimedRewardIdsBySpeciesId[speciesId]??[]:[];
  const attributes=sumAttributes(claimedRewardIds.map(id=>availableRewards.find(row=>row.rewardId===id).attributes));
  const hasDuplicateSourceRows=Object.hasOwn(diagnostics.duplicateCodexLevels,speciesId);
  const scopeNotice=hasDuplicateSourceRows
    ?'图鉴存在重复来源行，同一等级只采用显式选中的一项候选奖励。'
    :'图鉴仅使用手动确认的候选奖励，客户端实际领取条件待核对。';
  return {speciesId:Number.isSafeInteger(speciesId)?speciesId:null,availableRewards,claimedRewardIds,attributes,hasDuplicateSourceRows,scopeNotice};
}
