import portraits from './cnCharacterPortraits.json';
import officialLive from './cn35102511OfficialAssets.json';

const liveAssets=new Map(officialLive.assets.map(asset=>[asset.authoredName,`/${asset.path}`]));

export function getWorkbenchCharacterPortraitUrl(characterId,sourceSnapshotId){
  const id=Number(characterId);
  if(id===104001&&sourceSnapshotId===officialLive.sourceSnapshotId)return liveAssets.get('tex_hero_head_big_104001.png')??'';
  return Number.isSafeInteger(id)&&id>0?portraits.icons[id]??`/assets/characters/${id}.png`:'';
}

export function getWorkbenchLiveAssetUrl(filename){
  return liveAssets.get(filename)??'';
}

export function getWorkbenchLiveSoulessenceIconUrl(id){
  const suffix={10086:'086',10148:'148',10164:'164'}[id];
  return suffix?getWorkbenchLiveAssetUrl(`tex_icon_soulessences_104001_${suffix}.png`):'';
}
