import portraits from './cnCharacterPortraits.json';

export function getWorkbenchCharacterPortraitUrl(characterId){
  const id=Number(characterId);
  return Number.isSafeInteger(id)&&id>0?portraits.icons[id]??`/assets/characters/${id}.png`:'';
}
