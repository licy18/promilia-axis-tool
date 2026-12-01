// Current entity implementation: RVA 1c70b50 / 1c71460, build 2160028.
// Initial lists are observed runtime order. Dynamic grants use the native comparer.
export function createCnShieldSettlement(shields = []) {
  const seen = new Set();
  const validEndTime=value=>typeof value==='string'&&/^-?\d+$/.test(value)&&
    BigInt(value)>=-9223372036854775808n&&BigInt(value)<=9223372036854775807n;
  const validateShield = s => {
    if (!s.id || seen.has(s.id) || !['hit-count','value'].includes(s.kind) ||
        !Number.isSafeInteger(s.remaining) || s.remaining <= 0 ||
        !Array.isArray(s.damageTypes) || !s.damageTypes.length ||
        !Array.isArray(s.elementTypes) || s.elementTypes.length !== s.damageTypes.length ||
        ![...s.damageTypes,...s.elementTypes].every(Number.isInteger) ||
        !s.sourceIdentity?.asset || typeof s.sourceIdentity.localId !== 'string')
      throw new TypeError('CN shield requires unique identity, positive integer capacity and paired type filters');
    if (s.endTimeMs != null && (!Number.isFinite(s.endTimeMs) || s.endTimeMs < 0))
      throw new TypeError('invalid CN shield expiry');
    if(s.nativeOrder && (!validEndTime(s.nativeOrder.endTimeQ16)||
        ![s.nativeOrder.elementId,s.nativeOrder.instanceId].every(n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647)))
      throw new TypeError('invalid CN native shield ordering tuple');
    return {...s,damageTypes:[...s.damageTypes],elementTypes:[...s.elementTypes],sourceIdentity:{...s.sourceIdentity},
      ...(s.nativeOrder?{nativeOrder:{...s.nativeOrder}}:{})};
  };
  const state = shields.map(s=>{const value=validateShield(s);seen.add(s.id);return value;});
  const history = [];
  let lastTime = -1;
  const advance=timeMs=>{
    if(!Number.isFinite(timeMs)||timeMs<lastTime) throw new TypeError('CN shield events require ordered native clocks');
    lastTime=timeMs;
  };
  const capacities=()=>state.map(s=>({id:s.id,remaining:s.remaining}));
  const sortNativePeers=peers=>{
    if(peers.length<2)return peers;
    if(peers.some(s=>!s.nativeOrder))throw new Error('CN mixed shield grant requires native ordering tuples');
    if(new Set(peers.map(s=>`${s.nativeOrder.endTimeQ16}|${s.nativeOrder.elementId}|${s.nativeOrder.instanceId}`)).size!==peers.length)
      throw new Error('CN shield native ordering identities are duplicated');
    return peers.sort((a,b)=>{
      const at=BigInt(a.nativeOrder.endTimeQ16),bt=BigInt(b.nativeOrder.endTimeQ16);
      return at<bt?-1:at>bt?1:a.nativeOrder.elementId-b.nativeOrder.elementId||a.nativeOrder.instanceId-b.nativeOrder.instanceId;
    });
  };
  return {history, snapshot:()=>state.map(s=>({...s,damageTypes:[...s.damageTypes],elementTypes:[...s.elementTypes],sourceIdentity:{...s.sourceIdentity},
    ...(s.nativeOrder?{nativeOrder:{...s.nativeOrder}}:{})})),
    grant({shield,combineMode,timeMs,eventId}) {
      if(combineMode!=='cover') throw new Error('CN dynamic shield requires supported native Cover mode');
      if(!Number.isFinite(timeMs)||timeMs<lastTime||!eventId||shield?.endTimeMs!=null&&shield.endTimeMs<=timeMs)
        throw new Error('invalid CN shield grant clock, identity or expiry');
      const next=validateShield(shield),before=capacities();
      const sameConfig=s=>s.sourceIdentity.asset===next.sourceIdentity.asset&&s.sourceIdentity.localId===next.sourceIdentity.localId;
      // AddShield sorts each native shield list: endTime, elementId, id.
      // endTime here is the native sort key, not the element expiry/forever flag.
      const peers=sortNativePeers([...state.filter(s=>s.kind===next.kind&&s.remaining>0&&(s.endTimeMs==null||timeMs<s.endTimeMs)&&!sameConfig(s)),next]);
      advance(timeMs);seen.add(next.id);
      // Cover retires the old instance; it never adds remaining capacities.
      const replaced=[];
      for(const current of state) if(current.sourceIdentity.asset===next.sourceIdentity.asset&&current.sourceIdentity.localId===next.sourceIdentity.localId) {
        if(current.remaining>0&&(current.endTimeMs==null||timeMs<current.endTimeMs)) replaced.push(current.id);
        current.remaining=0;
      }
      state.push(next);
      if(peers.length>1) {const others=state.filter(s=>!peers.includes(s));state.splice(0,state.length,...others,...peers);}
      const record={operation:'grant',eventId,timeMs,shieldId:next.id,combineMode,replaced,before,after:capacities()};
      history.push(record);return record;
    },
    overlie({shieldId,added,maximum,nativeEndTimeQ16,timeMs,eventId}) {
      const index=state.findIndex(s=>s.id===shieldId),shield=state[index];
      if(shield?.kind!=='value'||shield.remaining<=0||shield.endTimeMs!=null||!shield.nativeOrder||!eventId||
          ![added,maximum].every(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647)||!validEndTime(nativeEndTimeQ16))
        throw new Error('CN overlying value shield requires a live permanent instance, capacity and native sort time');
      const next={...shield,remaining:Math.min(shield.remaining+added,maximum),nativeOrder:{...shield.nativeOrder,endTimeQ16:nativeEndTimeQ16}};
      const peers=sortNativePeers([...state.filter(s=>s!==shield&&s.kind==='value'&&s.remaining>0&&(s.endTimeMs==null||timeMs<s.endTimeMs)),next]);
      const before=capacities();advance(timeMs);state[index]=next;
      if(peers.length>1){const others=state.filter(s=>!peers.includes(s));state.splice(0,state.length,...others,...peers);}
      const record={operation:'overlie',eventId,timeMs,shieldId,added,maximum,before,after:capacities()};history.push(record);return record;
    },
    remove({shieldId,timeMs,eventId}) {
      const shield=state.find(s=>s.id===shieldId);
      if(!shield||!eventId) throw new Error('CN shield removal requires a known instance and event identity');
      advance(timeMs);const before=capacities();shield.remaining=0;
      const record={operation:'remove',eventId,timeMs,shieldId,before,after:capacities()};history.push(record);return record;
    },
    settle({damage,damageType,elementType,timeMs,hitKey}) {
    if (!Number.isSafeInteger(damage) || damage < 0 || !Number.isInteger(damageType) ||
        !Number.isInteger(elementType) || !Number.isFinite(timeMs) || timeMs < lastTime)
      throw new TypeError('CN shield settlement requires ordered integer damage and native type bindings');
    lastTime = timeMs;
    const before = state.map(s=>({id:s.id,remaining:s.remaining}));
    const matches = s => s.remaining > 0 && (s.endTimeMs == null || timeMs < s.endTimeMs) &&
      (s.damageTypes[0] === -1 || damageType === 11 || s.damageTypes.some((t,i)=>
        (t === damageType || t === 9) && (s.elementTypes[i] === elementType || s.elementTypes[i] === 10)));
    // Native loops through every matching count shield, then suppresses HP
    // and skips the value-shield pass even when the last charge is exhausted.
    const countShields = state.filter(s=>s.kind === 'hit-count' && matches(s));
    let remainingDamage = damage;
    if (countShields.length) {
      countShields.forEach(s=>s.remaining--);
      remainingDamage = 0;
    } else {
      for (const s of state) {
        if (remainingDamage <= 0) break;
        if (s.kind !== 'value' || !matches(s)) continue;
        const absorbed = Math.min(s.remaining,remainingDamage);
        s.remaining -= absorbed;
        remainingDamage -= absorbed;
      }
    }
    const record = {hitKey,timeMs,requestedDamage:damage,remainingDamage,before,
      after:state.map(s=>({id:s.id,remaining:s.remaining})),countShieldBlocked:countShields.length>0};
    history.push(record);
    return record;
  }};
}
