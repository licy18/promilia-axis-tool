import {createImmutableRuntimeSource} from '../domain/immutableRuntimeData';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';

const modules=import.meta.glob('./generated/cn-character-sources/cnCharacterSource_*.json');
const versioned=import.meta.glob('./generated/cn-character-sources/*/cnCharacterSource_*.json');
const pending=new Map();
export async function loadCnCharacterRuntimeSource(characterId,sourceSnapshotId='cn-pc-2451868-planning'){
  if(!Number.isSafeInteger(characterId))throw new Error('角色来源身份无效');
  const key=`${sourceSnapshotId}/${characterId}`;
  if(pending.has(key))return pending.get(key);
  const load=sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID
    ?versioned[`./generated/cn-character-sources/${sourceSnapshotId}/cnCharacterSource_${characterId}.json`]
    :modules[`./generated/cn-character-sources/cnCharacterSource_${characterId}.json`];
  if(!load)throw new Error('当前角色缺少已编译的来源缓存');
  const promise=load().then(module=>{
    if(module.default.sourceSnapshotId!==sourceSnapshotId)throw new Error('角色缓存与方案版本不一致');
    return createImmutableRuntimeSource(module.default,source=>[
      source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,source.roster,source.summonSource,source.actionPresentations,source.gradeSource,source.runtimeElementDependencies,
    ]);
  }).catch(error=>{pending.delete(key);throw error;});
  pending.set(key,promise);return promise;
}
