// Native ElfItem state only; the existing Item host owns skill execution,
// projectiles, attributes, damage and cancellation.
export function createCnElfItemAgent({item,profile,bornTimeMs,inBattle,animatorAvailable,readOwnerSlot,readTarget,cast,teleport=()=>{},follow=()=>{}}){
  if(item?.itemType!==11||profile?.agent!=='ElfItem'||profile.policy!=='source-preloaded-elf-item-reference'||
      typeof inBattle!=='boolean'||typeof animatorAvailable!=='boolean'||!Number.isSafeInteger(bornTimeMs)||
      !Number.isFinite(profile.normalCooldownSeconds)||profile.normalCooldownSeconds<=0||
      ![2,3,4].every(slot=>Number.isFinite(profile.slotDurationSeconds?.[slot])&&profile.slotDurationSeconds[slot]>0))
    throw new Error('ElfItem requires its current source and explicit loaded-model reference');
  const f=Math.fround,slots=new Map(item.skillList.split('|').filter(Boolean).map(pair=>pair.split('#').map(Number)));
  if(![1,2,3,4].every(slot=>slots.has(slot)))throw new Error('ElfItem source skill slots missing');
  let dead=false,delayBorn=false,hasTarget=false,castingSkill=false,castingUltraSkill=false;
  let normalTimer=f(0),skillTimer=f(0),lastTimeMs=bornTimeMs,started=false;
  const issue=(slot,timeMs,reason)=>{
    if(dead||!hasTarget&&slot!==profile.bornSlot)return false;
    if(animatorAvailable){
      if(slot===3)castingUltraSkill=true;
      else if(slot===2||slot===4)castingSkill=true;
      if(profile.slotDurationSeconds[slot]!=null)skillTimer=f(profile.slotDurationSeconds[slot]);
    }
    cast({slot,skillId:slots.get(slot),timeMs,reason,admitted:true});return true;
  };
  return {
    start(){
      if(started)throw new Error('ElfItem OnBorn repeated');started=true;
      normalTimer=f(profile.normalCooldownSeconds);delayBorn=inBattle;
      if(!delayBorn)issue(profile.bornSlot,bornTimeMs,'source-OnBorn');
    },
    update(timeMs,deltaSeconds){
      if(!started||!Number.isSafeInteger(timeMs)||timeMs<lastTimeMs||!Number.isFinite(deltaSeconds)||deltaSeconds<0)
        throw new Error('ElfItem requires a monotonic native entity clock');
      lastTimeMs=timeMs;if(dead)return;
      if(delayBorn){
        if(profile.delayedOwnerSlots.includes(readOwnerSlot(timeMs)))return;
        delayBorn=false;teleport({timeMs,reason:'source-delay-born'});issue(profile.bornSlot,timeMs,'source-delay-born-owner-skill');
      }
      hasTarget=readTarget(timeMs)!=null;
      const delta=f(deltaSeconds);normalTimer=f(normalTimer+delta);
      if(castingSkill||castingUltraSkill){
        skillTimer=f(skillTimer-delta);
        if(skillTimer<=0){
          castingSkill=false;
          if(castingUltraSkill){teleport({timeMs,reason:'source-ultra-finished'});issue(profile.bornSlot,timeMs,'source-ultra-finished');}
          castingUltraSkill=false;
        }
      }else if(normalTimer>=f(profile.normalCooldownSeconds)){
        normalTimer=f(0);issue(profile.normalSlot,timeMs,'source-normal-clock');
      }
      if(!castingUltraSkill)follow({timeMs,deltaSeconds:delta});
    },
    broadcast({eventType,value,timeMs}){
      if(dead||eventType!==profile.broadcastEventType)return false;
      if(value===2&&!castingUltraSkill)return issue(2,timeMs,'source-PetSkillFire');
      if(value===3)return issue(3,timeMs,'source-PetSkillFire');
      return false;
    },
    startDie(timeMs){dead=true;lastTimeMs=timeMs;},
    snapshot:()=>({dead,delayBorn,hasTarget,castingSkill,castingUltraSkill,normalTimer,skillTimer,lastTimeMs}),
  };
}
