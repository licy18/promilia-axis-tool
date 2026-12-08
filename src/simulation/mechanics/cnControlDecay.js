// ElementControlTagDecayProperty / 2160028. The caller supplies the current
// game's Diminishing_Returns settings and resolved enemy enable flag.
export function createCnControlDecay({windowSeconds,percentBasisPoints}) {
  if (!Number.isFinite(windowSeconds)||windowSeconds<0 || !Array.isArray(percentBasisPoints)||
      !percentBasisPoints.length || !percentBasisPoints.every(n=>Number.isInteger(n)&&n>=0))
    throw new TypeError('current CN control-decay settings required');
  const history=new Map();
  let lastTime=-Infinity;
  return {record({timeSeconds,tags,elementId,enabled}) {
    if (!Number.isFinite(timeSeconds)||timeSeconds<lastTime || !Number.isInteger(elementId)||
        typeof enabled!=='boolean' || !Array.isArray(tags)||!tags.every(Number.isInteger))
      throw new TypeError('CN control decay requires ordered time, tags and explicit enemy policy');
    lastTime=timeSeconds;
    if (!enabled || !tags.includes(55)) return {applied:false,index:null,multiplier:1};
    const now=Math.fround(timeSeconds);
    let index=0;
    for (const tag of tags) {
      if (tag===55) continue;
      // TagRecorder clears the entire dictionary when any record of this
      // tag has endTime < now; it does not evict individual expired records.
      if ((history.get(tag) ?? []).some(r=>now>r.endTime)) history.clear();
      const records=history.get(tag) ?? [];
      records.push({elementId,startTime:now,endTime:Math.fround(now+Math.trunc(windowSeconds))});
      history.set(tag,records);
      index=Math.max(index,records.length-1);
    }
    const boundedIndex=Math.min(index,percentBasisPoints.length-1);
    return {applied:true,index,multiplier:Math.fround(Math.fround(percentBasisPoints[boundedIndex])*Math.fround(0.0001))};
  },snapshot:()=>[...history].map(([tag,records])=>({tag,records:records.map(r=>({...r}))}))};
}
