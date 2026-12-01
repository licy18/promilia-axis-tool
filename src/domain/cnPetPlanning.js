import previousSource from '../data/generated/cnHeroPetCommandActions.json';
import publicBetaSource from '../data/generated/cn3217420HeroPetCommandActions.json';

export const CN_PET_COMMAND_INPUT=8;
export const CN_PET_COMMAND_SLOT=5;
export const CN_JOINT_STRIKE_INPUT=10;
export const CN_HERO_JOINT_STRIKE_SLOT=208;
export const CN_PET_JOINT_STRIKE_SLOT=601;
const sources=new Map([previousSource,publicBetaSource].map(source=>[source.sourceSnapshotId,source]));

export function getCnPlanningPets(sourceSnapshotId){
  return sources.get(sourceSnapshotId)?.pets??[];
}

export function getCnPetCommandAction(characterId,sourceSnapshotId){
  return sources.get(sourceSnapshotId)?.actions.find(row=>row.characterId===Number(characterId))??null;
}

export function isCnPlanningPetCommand(action,sourceSnapshotId){
  return action.type==='skill'&&getCnPetCommandAction(action.actorCharacterId,sourceSnapshotId)?.skillId===action.skillId;
}

export const CN_PET_COMMAND_REJECTION_TEXT={
  'no-pet':'角色未出战奇波',
  'owner-not-controlled':'搭档的角色不在前台',
  'pet-in-skill':'奇波仍在施技',
  'pet-energy-not-full':'奇波能量未满',
  'pet-skill-cooldown':'奇波技能冷却中',
};

export function getCnJointStrikeAction(characterId,sourceSnapshotId){
  return sources.get(sourceSnapshotId)?.jointStrikeActions?.find(row=>row.characterId===Number(characterId))??null;
}

export function withCnPetActions(hero,sourceSnapshotId){
  if(!hero)return hero;
  const additions=[getCnPetCommandAction(hero.characterId,sourceSnapshotId),getCnJointStrikeAction(hero.characterId,sourceSnapshotId)]
    .filter(action=>action&&!hero.actions.some(row=>row.skillId===action.skillId));
  return additions.length?{...hero,actions:[...hero.actions,...additions]}:hero;
}

export function collectCnPetDeployments(teamSlots,byCharacter={}){
  return teamSlots.flatMap(slot=>{
    const row=byCharacter[slot.characterId];
    return slot.characterId&&row?.petId!=null?[{ownerActorId:`actor-${slot.characterId}`,petId:row.petId,
      petLevel:row.petLevel,initialSp:row.initialSp}]:[];
  });
}

export function inspectCnPetPlanning({actions,teamSlots,petDeployments=[],sourceSnapshotId,petCatalogue=getCnPlanningPets(sourceSnapshotId)}){
  const issues=[],selected=new Set(teamSlots.map(slot=>`actor-${slot.characterId}`)),owners=new Set();
  for(const deployment of petDeployments){
    if(!selected.has(deployment.ownerActorId))continue;
    const pet=petCatalogue.find(row=>row.id===deployment.petId);
    if(!pet||owners.has(deployment.ownerActorId)||
        !Number.isSafeInteger(deployment.petLevel)||deployment.petLevel<1||deployment.petLevel>pet.maxLevel||
        !Number.isFinite(deployment.initialSp)||deployment.initialSp<0||Number.isFinite(pet.maxSp)&&deployment.initialSp>pet.maxSp){
      issues.push('出战奇波、等级或初始能量无效');continue;
    }
    owners.add(deployment.ownerActorId);
  }
  for(const action of actions){
    if(action.type!=='skill')continue;
    const command=getCnPetCommandAction(action.actorCharacterId,sourceSnapshotId);
    const joint=getCnJointStrikeAction(action.actorCharacterId,sourceSnapshotId);
    if(owners.has(`actor-${action.actorCharacterId}`))continue;
    if(command&&command.skillId===action.skillId)issues.push(`指挥 ${action.id} 需要该角色的出战奇波`);
    if(joint&&joint.skillId===action.skillId)issues.push(`星结合击 ${action.id} 需要该角色的出战奇波`);
  }
  return issues;
}
