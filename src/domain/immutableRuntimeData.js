const definitions=new WeakSet();
const sources=new WeakSet();
const plain=value=>Array.isArray(value)||Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null;

export function isImmutableRuntimeDefinition(value){return definitions.has(value);}

function cloneDetachingMutable(value,copied){
  if(typeof value==='function'||typeof value==='symbol')return structuredClone(value);
  if(!value||typeof value!=='object'||definitions.has(value))return value;
  if(copied.has(value))return copied.get(value);
  if(!plain(value)){const copy=structuredClone(value);copied.set(value,copy);return copy;}
  const copy=Array.isArray(value)?new Array(value.length):{};
  copied.set(value,copy);
  for(const [key,child] of Object.entries(value)){
    const next=cloneDetachingMutable(child,copied);
    if(key==='__proto__')Object.defineProperty(copy,key,{value:next,enumerable:true,writable:true,configurable:true});
    else copy[key]=next;
  }
  return copy;
}

// Definition documents are immutable; actor/resources/runtime state are not.
// The markers live only in this realm and cannot be supplied by a JSON flag.
export function createImmutableRuntimeSource(value,selectDefinitions){
  const source=cloneDetachingMutable(value,new WeakMap());
  function freeze(value){
    if(!value||typeof value!=='object'||definitions.has(value))return;
    if(!plain(value))throw new TypeError('Immutable definitions require plain source data');
    definitions.add(value);
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
  }
  for(const definition of selectDefinitions(source))freeze(definition);
  const seen=new WeakSet();
  function mark(value){
    if(!value||typeof value!=='object'||definitions.has(value)||seen.has(value))return;
    seen.add(value);sources.add(value);for(const child of Object.values(value))mark(child);
  }
  mark(source);return source;
}

// Mutable callers still receive a detached snapshot. Only definitions deeply
// frozen by this realm's own preparer can be shared between runtime instances.
export function snapshotRuntimeDefinition(value){
  return definitions.has(value)?value:createImmutableRuntimeSource(value,source=>[source]);
}

export function cloneRuntimeData(value){
  if(!value||typeof value!=='object'||!sources.has(value)&&!definitions.has(value))return structuredClone(value);
  const copied=new WeakMap();
  function clone(value){
    if(typeof value==='function'||typeof value==='symbol')return structuredClone(value);
    if(!value||typeof value!=='object'||definitions.has(value))return value;
    if(copied.has(value))return copied.get(value);
    if(!plain(value)){const copy=structuredClone(value);copied.set(value,copy);return copy;}
    const copy=Array.isArray(value)?new Array(value.length):{};
    copied.set(value,copy);sources.add(copy);
    for(const [key,child] of Object.entries(value)){
      const next=clone(child);
      if(key==='__proto__')Object.defineProperty(copy,key,{value:next,enumerable:true,writable:true,configurable:true});
      else copy[key]=next;
    }
    return copy;
  }
  return clone(value);
}
