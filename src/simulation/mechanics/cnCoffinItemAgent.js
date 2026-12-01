// Current CoffinItem lifecycle. Effects and skills are delegated to the SAME
// native queue/program host; this agent owns no independent Buff inventory.
export function createCnCoffinItemAgent({item,grade,bornTimeMs,resourceReadyAtMs,readOwnerLayer,findTarget,inject,cast}) {
  if(item?.itemType!==5||!Number.isInteger(grade)||grade<0||grade>6||
      !Number.isSafeInteger(bornTimeMs)||!Number.isSafeInteger(resourceReadyAtMs)||resourceReadyAtMs<bornTimeMs)
    throw new Error('CoffinItem requires its actual type, grade and preloaded callback reference');
  const f=Math.fround,parameters=Object.fromEntries(item.param.split('|').map(pair=>{
    const [key,value]=pair.split('#');return [key,f(Number(value))];
  })),slots=new Map(item.skillList.split('|').filter(Boolean).map(pair=>pair.split('#').map(Number)));
  if(!['IntervalTime','CheckTargetRadius','BornEffectDelay1','BornEffectDelay2'].every(key=>Number.isFinite(parameters[key])&&parameters[key]>0))
    throw new Error('CoffinItem source parameters missing');
  let elapsed=f(0),lastTimeMs=bornTimeMs,dead=false,bornCast=false,bornEffect=false,layer=0,bornDelay=0,registered=false;
  const issue=(slot,timeMs,reason)=>{
    const skillId=slots.get(slot);
    cast({slot,skillId:skillId??null,timeMs,reason,admitted:skillId!=null});
  };
  const injectOwner=(elementId,timeMs,reason)=>inject({elementId,target:'owner',timeMs,reason});
  const callback=timeMs=>{
    if(dead||bornCast||timeMs<resourceReadyAtMs)return;
    findTarget(parameters.CheckTargetRadius,timeMs);
    const alternate=readOwnerLayer(101014087,timeMs)>0;
    issue((grade>=2?7:5)+(alternate?1:0),timeMs,'source-born-slot');
    bornDelay=parameters[alternate?'BornEffectDelay2':'BornEffectDelay1'];bornCast=true;registered=true;
  };
  return {
    start(){
      if(grade>=1)inject({elementId:101014130,target:'item',timeMs:bornTimeMs,reason:'source-grade-one'});
      injectOwner(480141024,bornTimeMs,'source-OnBorn');callback(bornTimeMs);
    },
    update(timeMs,entityDeltaSeconds){
      if(!Number.isSafeInteger(timeMs)||timeMs<lastTimeMs)throw new Error('CoffinItem clock regressed');
      const delta=f(entityDeltaSeconds??(timeMs-lastTimeMs)/1000);lastTimeMs=timeMs;
      if(!Number.isFinite(delta)||delta<0)throw new Error('CoffinItem requires a finite nonnegative entity delta');
      if(dead)return;
      elapsed=f(elapsed+delta);callback(timeMs);
      if(bornCast&&!bornEffect&&elapsed>=bornDelay){layer=readOwnerLayer(101014086,timeMs);bornEffect=true;}
      if(bornEffect&&elapsed>=parameters.IntervalTime&&findTarget(parameters.CheckTargetRadius,timeMs)){
        issue(layer,timeMs,'source-periodic-layer-slot');elapsed=f(0);
      }
    },
    ownerElementEvent({elementId,eventType,timeMs}){
      if(!registered||elementId!==101014086)return;
      if(eventType===12){layer=readOwnerLayer(elementId,timeMs);return;}
      if(eventType!==10||dead)return;
      const current=readOwnerLayer(elementId,timeMs);
      if(current===layer)return;
      injectOwner(grade>=6?101014137:101014129,timeMs,'source-layer-upgrade');layer=current;
    },
    startDie(timeMs){
      if(dead)return;
      injectOwner(480141025,timeMs,'source-StartDie');dead=true;
    },
    snapshot:()=>({dead,bornCast,bornEffect,layer,elapsed,lastTimeMs,registered,resourceCallbackObserved:false}),
  };
}
