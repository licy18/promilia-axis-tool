const f=Math.fround;

export function compareNativeFloat(a,b,method,tolerance){
  a=f(a);b=f(b);tolerance=f(tolerance);
  switch(method){case 0:return Math.abs(f(a-b))<=tolerance;case 1:return a>b;case 2:return a<b;case 3:return a>=b;case 4:return a<=b;default:return true;}
}

// Only these source tasks are world-independent. Entity selection, casts,
// state/property queries and movement must be bound by the shared world.
export function createBlackboardTaskHandlers({random}){
  if(typeof random!=='function')throw new Error('行为树黑板随机必须显式提供');
  return (source,bindings,control)=>{
    const type=source.$type?.split('.').at(-1),read=bindings.read,write=bindings.write;
    if(type==='SetBoolean')return {onStart(){
      const mode=source.setTo??1;write(source.boolVariable,mode===2?!read(source.boolVariable,false):mode===1);control.end(true);
    }};
    if(type==='SetFloatRandom')return {onStart(){
      const min=f(read(source.minValue)),max=f(read(source.maxValue)),sample=f(random());
      if(sample<0||sample>1)throw new Error('显式随机值越界');
      write(source.floatVariable,f(min+f(f(max-min)*sample)));control.end(true);
    }};
    if(type==='Wait')return {onUpdate(){
      const duration=source.waitTime==null?1:read(source.waitTime,0);
      if(control.elapsedSeconds()>=f(duration))control.end((source.finishStatus??1)===1);
    }};
    if(type==='CheckBoolean')return {onCheck(){
      const b=source.valueB==null?true:read(source.valueB,false);
      return read(source.valueA,false)===b;
    }};
    if(type==='CheckFloat')return {onCheck(){return compareNativeFloat(read(source.valueA),read(source.valueB),source.checkType??0,source.differenceThreshold??.05);}};
    return null;
  };
}
