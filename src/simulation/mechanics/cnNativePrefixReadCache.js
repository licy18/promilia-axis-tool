import {isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';

// A synchronous compilation owns this cache. Nothing is retained between
// requests, and only scalar reads of exactly equal inputs are reused.
let currentScope=null;
const unsupported=Symbol('uncacheable-native-read');
const observedSourceRecords=new WeakSet();

// Only finalized observations preceding a selector are transferred here.
// Only detached past lifecycle snapshots qualify; current players, actor state
// and pending requests are never transferred as observations.
export function sealCnObservedSourceRecord(record){
  if(!currentScope?.active||!currentScope.observedOwner?.acceptsObservations()||!record||typeof record!=='object'||observedSourceRecords.has(record))return record;
  try{signature(record,{checkOnly:true,referenceMode:true});}catch{return record;}
  const seen=new WeakSet();
  const seal=value=>{
    if(!value||typeof value!=='object'||seen.has(value)||isImmutableRuntimeDefinition(value)||observedSourceRecords.has(value))return;
    seen.add(value);
    const values=Object.values(value);
    for(let i=0;i<values.length;i++)seal(values[i]);
    Object.freeze(value);
  };
  seal(record);observedSourceRecords.add(record);return record;
}

export function withCnNativePrefixReadCache(run,{enabled=true,limit=128,onUncacheable}={}){
  const previous=currentScope,scope={enabled,limit,onUncacheable,active:true,entries:new Map(),definitions:new WeakMap(),nextDefinition:0,
    sealedDescriptions:new WeakMap(),stats:{enabled,hits:0,misses:0,uncacheable:0,peakEntries:0}};
  currentScope=scope;
  try{return {value:run(),statistics:scope.stats};}
  finally{scope.active=false;scope.observedOwner?.retire();scope.entries.clear();currentScope=previous;}
}

// Reuse source observations before clock functions are compiled. The legacy
// whole-input cache above remains independently opt-in and unchanged.
export function createCnObservedSourceReadMemo({sourceContext,limit=2048,keyCharLimit=8_000_000}={}){
  const scope=currentScope,entries=new Map();
  const statistics={enabled:false,hits:0,misses:0,uncacheable:0,bounded:0,peakEntries:0,peakKeyChars:0,largestPrefixChars:0,observations:0,rejected:[]};
  if(!scope?.active)return {statistics,forPrefix:(_context,read)=>read};
  scope.observedOwner?.retire();
  const total=scope.stats.observedSourceReads??={owners:0,qualifiedOwners:0,hits:0,misses:0,uncacheable:0,bounded:0,peakEntries:0,peakKeyChars:0,largestPrefixChars:0,observations:0,rejected:[]};
  total.owners++;
  let active=true,keyChars=0,recordChars=0;
  const keyScope={definitions:scope.definitions,get nextDefinition(){return scope.nextDefinition;},set nextDefinition(v){scope.nextDefinition=v;},
    sealedDescriptions:scope.sealedDescriptions,
    referenceMode:true,observationIds:new WeakMap(),observationKeys:new Map(),encodingObservations:new WeakSet(),onUncacheable:row=>{
    if(statistics.rejected.length<3)statistics.rejected.push(row);
    if(total.rejected.length<3)total.rejected.push(row);
  }};
  const count=name=>{statistics[name]++;total[name]++;};
  const peak=()=>{statistics.peakKeyChars=Math.max(statistics.peakKeyChars,keyChars+recordChars);
    total.peakKeyChars=Math.max(total.peakKeyChars,statistics.peakKeyChars);};
  keyScope.internObservation=(record,description)=>{
    let id=keyScope.observationKeys.get(description);
    if(id===undefined){
      if(keyScope.observationKeys.size>=limit*4||keyChars+recordChars+description.length>keyCharLimit){count('bounded');throw unsupported;}
      id=keyScope.observationKeys.size;keyScope.observationKeys.set(description,id);recordChars+=description.length;count('observations');peak();
    }
    keyScope.observationIds.set(record,id);return id;
  };
  const key=value=>{
    try{return signature(value,keyScope);}
    catch{count('uncacheable');return null;}
  };
  const retire=()=>{active=false;entries.clear();keyScope.observationKeys.clear();keyChars=0;recordChars=0;};
  scope.observedOwner={retire,acceptsObservations:()=>statistics.enabled&&live()};
  const live=()=>active&&scope.active&&currentScope===scope;
  keyScope.checkOnly=true;statistics.enabled=key(sourceContext)!==null;keyScope.checkOnly=false;
  if(statistics.enabled)total.qualifiedOwners++;
  return {statistics,forPrefix(context,read){
    if(!statistics.enabled||!live())return read;
    const prefix=key(context);
    if(prefix===null)return read;
    statistics.largestPrefixChars=Math.max(statistics.largestPrefixChars,prefix.length);
    total.largestPrefixChars=Math.max(total.largestPrefixChars,prefix.length);
    if(prefix.length>keyCharLimit)return query=>{if(live()){count('misses');count('bounded');}return read(query);};
    return query=>{
      if(!live())return read(query);
      const suffix=key(query);
      if(suffix===null)return read(query);
      const identity=prefix+'|'+suffix;
      if(entries.has(identity)){count('hits');return entries.get(identity);}
      count('misses');const value=read(query);
      if(typeof value==='number'&&Number.isFinite(value)){
        if(entries.size<limit&&keyChars+recordChars+identity.length<=keyCharLimit){
          entries.set(identity,value);keyChars+=identity.length;
          statistics.peakEntries=Math.max(statistics.peakEntries,entries.size);
          peak();
          total.peakEntries=Math.max(total.peakEntries,statistics.peakEntries);
        }else count('bounded');
      }
      return value;
    };
  }};
}

export function isCnObservedSourceData(value){
  try{signature(value,{checkOnly:true});return true;}catch{return false;}
}

function signature(value,scope,reportPath=false){
  const ancestors=new WeakSet(),references=scope.referenceMode||scope.checkOnly?new WeakMap():null;let nextReference=0;
  let hadNestedObservation=false;
  const reject=(path,target,reason)=>{
    if(!reportPath&&scope.onUncacheable){
      try{signature(value,{...scope,onUncacheable:scope.onUncacheable},true);}catch{}
    }else if(reportPath){
      scope.onUncacheable?.({path,type:typeof target,reason});
    }
    throw unsupported;
  };
  const encode=(val,path='$')=>{
    if(val===null)return scope.checkOnly?true:'["null"]';
    const type=typeof val;
    if(type==='undefined')return scope.checkOnly?true:'["undefined"]';
    if(type==='string')return scope.checkOnly?true:`["string",${JSON.stringify(val)}]`;
    if(type==='boolean')return scope.checkOnly?true:(val?'["boolean",true]':'["boolean",false]');
    if(type==='number')return scope.checkOnly?true:`["number",${Object.is(val,-0)?'"-0"':Number.isFinite(val)?val:JSON.stringify(String(val))}]`;
    if(type==='bigint')return scope.checkOnly?true:`["bigint",${JSON.stringify(String(val))}]`;
    if(type!=='object')return reject(path,val,'non-data-value');
    if(isImmutableRuntimeDefinition(val)){
      if(scope.checkOnly)return true;
      let defId=scope.definitions.get(val);
      if(defId===undefined){defId=scope.nextDefinition++;scope.definitions.set(val,defId);}
      return `["definition",${defId}]`;
    }
    if(scope.referenceMode&&observedSourceRecords.has(val)&&!scope.encodingObservations?.has(val)){
      if(scope.checkOnly)return true;
      hadNestedObservation=true;
      if(scope.observationIds.has(val))return `["observation",${scope.observationIds.get(val)}]`;
      let description=scope.sealedDescriptions?.get(val);
      if(description===undefined){
        scope.encodingObservations.add(val);
        let childNested=false;
        try{
          const inner=signatureWithMeta(val,scope,reportPath);
          description=inner.text;childNested=inner.hadNestedObservation;
        }finally{scope.encodingObservations.delete(val);}
        if(!childNested&&scope.sealedDescriptions)scope.sealedDescriptions.set(val,description);
      }
      return `["observation",${scope.internObservation(val,description)}]`;
    }
    const prototype=Object.getPrototypeOf(val);
    if(!Array.isArray(val)&&prototype!==Object.prototype&&prototype!==null||
        Object.getOwnPropertySymbols(val).length||ancestors.has(val))return reject(path,val,'prototype-symbol-or-cycle');
    if(references?.has(val))return scope.checkOnly?true:`["reference",${references.get(val)}]`;
    const reference=nextReference++;references?.set(val,reference);
    ancestors.add(val);
    let result;
    if(Array.isArray(val)){
      const parts=scope.checkOnly?null:[];
      for(let i=0;i<val.length;i++){
        const descriptor=Object.getOwnPropertyDescriptor(val,String(i));
        if(!descriptor||!Object.hasOwn(descriptor,'value'))return reject(reportPath?`${path}[${i}]`:'$',val,'array-accessor-or-hole');
        const encoded=encode(descriptor.value,reportPath?`${path}[${i}]`:'$');
        if(!scope.checkOnly)parts.push(encoded);
      }
      result=scope.checkOnly?true:(scope.referenceMode?`["array",${reference},[${parts.join(',')}]]`:`["array",[${parts.join(',')}]]`);
    }else{
      const keys=Object.keys(val);
      const parts=scope.checkOnly?null:[];
      for(let i=0;i<keys.length;i++){
        const key=keys[i];
        const descriptor=Object.getOwnPropertyDescriptor(val,key);
        if(!Object.hasOwn(descriptor,'value'))return reject(reportPath?`${path}.${key}`:'$',val,'object-accessor');
        const encoded=encode(descriptor.value,reportPath?`${path}.${key}`:'$');
        if(!scope.checkOnly)parts.push(`[${JSON.stringify(key)},${encoded}]`);
      }
      result=scope.checkOnly?true:(scope.referenceMode?`["object",${reference},[${parts.join(',')}]]`:`["object",[${parts.join(',')}]]`);
    }
    ancestors.delete(val);return result;
  };
  const signatureWithMeta=(v,s,rp)=>{
    const inner=signatureResult(v,s,rp);
    return inner;
  };
  const encoded=encode(value);
  return scope.checkOnly?encoded:encoded;
}
function signatureResult(value,scope,reportPath=false){
  const ancestors=new WeakSet(),references=scope.referenceMode||scope.checkOnly?new WeakMap():null;let nextReference=0;
  let hadNestedObservation=false;
  const reject=(path,target,reason)=>{
    if(!reportPath&&scope.onUncacheable){
      try{signatureResult(value,{...scope,onUncacheable:scope.onUncacheable},true);}catch{}
    }else if(reportPath){
      scope.onUncacheable?.({path,type:typeof target,reason});
    }
    throw unsupported;
  };
  const encode=(val,path='$')=>{
    if(val===null)return '["null"]';
    const type=typeof val;
    if(type==='undefined')return '["undefined"]';
    if(type==='string')return `["string",${JSON.stringify(val)}]`;
    if(type==='boolean')return val?'["boolean",true]':'["boolean",false]';
    if(type==='number')return `["number",${Object.is(val,-0)?'"-0"':Number.isFinite(val)?val:JSON.stringify(String(val))}]`;
    if(type==='bigint')return `["bigint",${JSON.stringify(String(val))}]`;
    if(type!=='object')return reject(path,val,'non-data-value');
    if(isImmutableRuntimeDefinition(val)){
      let defId=scope.definitions.get(val);
      if(defId===undefined){defId=scope.nextDefinition++;scope.definitions.set(val,defId);}
      return `["definition",${defId}]`;
    }
    if(scope.referenceMode&&observedSourceRecords.has(val)&&!scope.encodingObservations?.has(val)){
      hadNestedObservation=true;
      if(scope.observationIds.has(val))return `["observation",${scope.observationIds.get(val)}]`;
      let description=scope.sealedDescriptions?.get(val);
      if(description===undefined){
        scope.encodingObservations.add(val);
        let res;
        try{res=signatureResult(val,scope,reportPath);}finally{scope.encodingObservations.delete(val);}
        description=res.text;
        if(!res.hadNestedObservation&&scope.sealedDescriptions)scope.sealedDescriptions.set(val,description);
      }
      return `["observation",${scope.internObservation(val,description)}]`;
    }
    const prototype=Object.getPrototypeOf(val);
    if(!Array.isArray(val)&&prototype!==Object.prototype&&prototype!==null||
        Object.getOwnPropertySymbols(val).length||ancestors.has(val))return reject(path,val,'prototype-symbol-or-cycle');
    if(references?.has(val))return `["reference",${references.get(val)}]`;
    const reference=nextReference++;references?.set(val,reference);
    ancestors.add(val);
    let result;
    if(Array.isArray(val)){
      const parts=[];
      for(let i=0;i<val.length;i++){
        const descriptor=Object.getOwnPropertyDescriptor(val,String(i));
        if(!descriptor||!Object.hasOwn(descriptor,'value'))return reject(reportPath?`${path}[${i}]`:'$',val,'array-accessor-or-hole');
        parts.push(encode(descriptor.value,reportPath?`${path}[${i}]`:'$'));
      }
      result=scope.referenceMode?`["array",${reference},[${parts.join(',')}]]`:`["array",[${parts.join(',')}]]`;
    }else{
      const keys=Object.keys(val);
      const parts=[];
      for(let i=0;i<keys.length;i++){
        const key=keys[i];
        const descriptor=Object.getOwnPropertyDescriptor(val,key);
        if(!Object.hasOwn(descriptor,'value'))return reject(reportPath?`${path}.${key}`:'$',val,'object-accessor');
        parts.push(`[${JSON.stringify(key)},${encode(descriptor.value,reportPath?`${path}.${key}`:'$')}]`);
      }
      result=scope.referenceMode?`["object",${reference},[${parts.join(',')}]]`:`["object",[${parts.join(',')}]]`;
    }
    ancestors.delete(val);return result;
  };
  return {text:encode(value),hadNestedObservation};
}

export function createCnNativePrefixReader(inputs,read){
  const scope=currentScope;
  if(!scope?.enabled)return read;
  if(!isImmutableRuntimeDefinition(inputs.binding?.objects)){scope.stats.uncacheable++;return read;}
  let base;
  try{base=signature(inputs,scope);}
  catch(error){if(error!==unsupported)throw error;scope.stats.uncacheable++;return read;}
  return query=>{
    if(!scope.active||currentScope!==scope)return read(query);
    let key;
    try{key=base+'|'+signature(query,scope);}
    catch(error){if(error!==unsupported)throw error;scope.stats.uncacheable++;return read(query);}
    if(scope.entries.has(key)){
      const value=scope.entries.get(key);scope.entries.delete(key);scope.entries.set(key,value);scope.stats.hits++;return value;
    }
    scope.stats.misses++;
    const value=read(query);
    if(typeof value==='number'&&Number.isFinite(value)){
      scope.entries.set(key,value);
      if(scope.entries.size>scope.limit)scope.entries.delete(scope.entries.keys().next().value);
      scope.stats.peakEntries=Math.max(scope.stats.peakEntries,scope.entries.size);
    }
    return value;
  };
}
