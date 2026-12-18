import registry from './cnPlanningSourceProfiles.json';
import playableRoster from './cnPlayablePlanningRoster.json';
import jointStrikeTargets from './cn3217420JointStrikeTargets.json';
import liveJointStrikeTargets from './cn35102511JointStrikeTargets.json';
import {cloneRuntimeData,createImmutableRuntimeSource} from '../domain/immutableRuntimeData';
import {IS_CN_PUBLIC_BETA} from '../domain/buildProfile';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';

let petSources=null;
function getPetSources() {
  if(!petSources)petSources=import.meta.glob('./generated/cn-pet-sources/*/pet-source-*.json');
  return petSources;
}

export const CN_CURRENT_SOURCE_SNAPSHOT_ID=IS_CN_PUBLIC_BETA?CN_PUBLIC_BETA_SOURCE_ID:registry.currentSnapshotId;
export const CN_NEW_PLANNING_SOURCE_SNAPSHOT_ID=IS_CN_PUBLIC_BETA?
  registry.publicPlanningSnapshotId??CN_CURRENT_SOURCE_SNAPSHOT_ID:CN_CURRENT_SOURCE_SNAPSHOT_ID;
export const getCnPlanningSourceProfile=id=>registry.profiles.find(p=>p.id===id)??null;
export const getCnJointStrikeTargetSource=id=>id===liveJointStrikeTargets.sourceSnapshotId
  ?liveJointStrikeTargets:id===jointStrikeTargets.sourceSnapshotId?jointStrikeTargets:null;
export function matchesCnPlanningSourceMetadata(value) {
  const profile=getCnPlanningSourceProfile(value?.sourceSnapshotId);
  return !!profile&&value.dataBuild===profile.dataBuild&&value.build===profile.mechanicsBuild&&
    (value.rulesetId==null||value.rulesetId===profile.rulesetId);
}

export function createCnSourcePlanningCatalogs(cachedCatalog,independentCatalogs=[]) {
  return registry.profiles.map(profile=>{
    const independent=independentCatalogs.find(catalog=>catalog.sourceSnapshotId===profile.id);
    if(independent){
      if(independent.rulesetId!==profile.rulesetId||independent.dataBuild!==profile.dataBuild||
        independent.mechanicsBuild!==profile.mechanicsBuild||
        Object.entries(profile.packageBuilds).some(([key,value])=>independent.packageBuilds?.[key]!==value))
        throw new Error('独立规划目录与客户端来源身份不同');
      return Object.freeze(independent);
    }
    if(profile.templateSourceSnapshotId!==cachedCatalog.sourceSnapshotId)throw new Error('来源语义目录需要对应内容缓存');
    if(profile.id===cachedCatalog.sourceSnapshotId)return Object.freeze(cachedCatalog);
    const projected={...cachedCatalog,sourceSnapshotId:profile.id,dataBuild:profile.dataBuild,mechanicsBuild:profile.mechanicsBuild,
      packageBuilds:profile.packageBuilds,fixturePath:profile.fixturePath,sourceDataReuse:profile.contentReuse,
      sourceScope:`${profile.dataBuild}当前清单；核心容器内容复用${profile.contentReuse.baselineDataBuild}解析，其他资源一致性未建立`};
    if(playableRoster.sourceSnapshotId===profile.id){
      projected.defaultCharacterId=playableRoster.defaultCharacterId;
      projected.characters=playableRoster.characters.map(hero=>{
        const previous=cachedCatalog.characters.find(character=>character.characterId===hero.characterId);
        const actions=new Map((previous?.actions??[]).map(action=>[action.skillId,action]));
        for(const action of hero.actions)actions.set(action.skillId,{...actions.get(action.skillId),...action});
        return {...previous,...hero,actions:[...actions.values()]};
      });
    }
    return Object.freeze(projected);
  });
}

// Project only declared source identities. Cached rows, formulas, timings,
// original table provenance and historical action IDs remain intact.
export function projectCnPlanningSourceData(value,targetId) {
  const profile=getCnPlanningSourceProfile(targetId);
  const sourceId=value?.gameData?.sourceSnapshot?.id??value?.sourceSnapshotId;
  if(!profile||!sourceId)throw new Error('计算内容与规划来源不匹配');
  if(sourceId===targetId)return value;
  if(sourceId!==profile.templateSourceSnapshotId||profile.contentReuse?.policy!=='decoded-containers-byte-identical')
    throw new Error('来源内容尚无对应复用声明，不能重标旧数据');
  const copy=cloneRuntimeData(value);
  const projectedIdentities=new WeakSet();
  const identity=object=>{
    if(object?.sourceSnapshotId!=null) {
      if(projectedIdentities.has(object))return;
      if(object.sourceSnapshotId!==sourceId)throw new Error('内容缓存包含混合来源身份');
      projectedIdentities.add(object);
      object.sourceSnapshotId=targetId;
    }
  };
  const catalog=object=>{
    if(!object)return;
    identity(object);
    if(object.dataBuild!=null)object.dataBuild=profile.dataBuild;
    object.contentReuse=structuredClone(profile.contentReuse);
    if(object.effects)catalog(object.effects);
  };
  if(copy.gameData) {
    const data=copy.gameData,contract=copy.cnCombatContract;
    if(data.rulesetId!==profile.rulesetId||data.build!==profile.mechanicsBuild||contract?.sourceSnapshotId!==sourceId)
      throw new Error('计算模板与来源实现不一致');
    data.sourceSnapshot={...data.sourceSnapshot,id:profile.id,dataBuild:profile.dataBuild,packageBuilds:{...profile.packageBuilds},
      evidence:[...new Set([...data.sourceSnapshot.evidence,...profile.evidence])],contentReuse:structuredClone(profile.contentReuse)};
    for(const bundle of data.heroBundles)identity(bundle);
    for(const key of ['nativeCultivationCatalog','nativeLoadoutCatalog'])if(data[key])catalog(data[key]);
    identity(contract);
    for(const section of Object.values(contract))if(section&&typeof section==='object'&&!Array.isArray(section))identity(section);
    identity(contract.nativeSkillBindings?.catalog);
    identity(contract.automaticActionBridges?.cooldownSources);
    if(contract.automaticActionBridges?.cooldownSources?.dataBuild!=null)
      contract.automaticActionBridges.cooldownSources.dataBuild=profile.dataBuild;
  } else catalog(copy);
  return copy;
}

export function cloneCnPlanningSourceData(value,targetId) {
  const projected=projectCnPlanningSourceData(value,targetId);
  return projected===value?cloneRuntimeData(value):projected;
}

export async function loadCnPlanningSourceLoadout(sourceSnapshotId) {
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID){
    const [attributes,effects]=await Promise.all([import('./cn35102511LoadoutCatalog.json'),import('./cn35102511LoadoutEffects.json')]);
    if([attributes.default,effects.default].some(value=>value.sourceSnapshotId!==sourceSnapshotId||value.build!=='35102511'))
      throw new Error('配装数据与正式版方案来源不一致');
    return {...attributes.default,effects:effects.default};
  }
  if(sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID){
    const [attributes,effects]=await Promise.all([import('./cn3217420LoadoutCatalog.json'),import('./cn3217420LoadoutEffects.json')]);
    return {...attributes.default,effects:effects.default};
  }
  const [attributes,effects]=await Promise.all([import('./cnPlanningLoadoutCatalog.json'),import('./cnPlanningLoadoutEffects.json')]);
  return {...attributes.default,effects:effects.default};
}

export async function loadCnPlanningSourcePet(sourceSnapshotId,petId) {
  const profile=getCnPlanningSourceProfile(sourceSnapshotId);
  if(!Number.isSafeInteger(petId)||![CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(sourceSnapshotId))
    throw new Error('奇波方案来源或身份无效');
  const load=getPetSources()[`./generated/cn-pet-sources/${sourceSnapshotId}/pet-source-${petId}.json`];
  if(!load)throw new Error('当前版本缺少已编译的奇波来源缓存');
  const {default:source}=await load();
  if(source.pet?.id!==petId||source.sourceSnapshotId!==sourceSnapshotId||source.dataBuild!==profile.dataBuild||
      source.rulesetId!==profile.rulesetId||source.fieldSource?.defaultPackageBuild!==profile.packageBuilds.default_package)
    throw new Error('奇波缓存与方案版本不一致');
  return createImmutableRuntimeSource(source,value=>[
    value.pet,value.fieldSource,value.slots,value.controls,value.objects,value.sourceTables,value.attributeSource,
    value.alternateForms,value.linkedSkills,value.bulletGraph,value.summonSource,
  ]);
}
