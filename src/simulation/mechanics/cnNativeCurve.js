import {qDiv,qMul,qFromFloat,qToNumber} from './verifiedCombatFormulaRuntime';
const ONE=65536n;
function cubicBezier(start,controlOut,controlIn,end,t) {
  const remaining=1-t;
  return remaining**3*start+3*remaining**2*t*controlOut+3*remaining*t**2*controlIn+t**3*end;
}

function sampleWeightedSegment(a,b,time) {
  const defaultWeight=Math.fround(1/3);
  const outgoing=(a.weightedMode&2)===0?defaultWeight:a.outWeight;
  const incoming=(b.weightedMode&1)===0?defaultWeight:b.inWeight;
  const span=b.time-a.time,progress=(time-a.time)/span;
  let low=0,high=1;
  // Solve for the curve parameter on its time axis before sampling the value.
  for(let step=0;step<34;step++){
    const middle=(low+high)/2;
    if(cubicBezier(0,outgoing,1-incoming,1,middle)<progress)low=middle;
    else high=middle;
  }
  return Math.fround(cubicBezier(a.value,a.value+a.outTangent*span*outgoing,
    b.value-b.inTangent*span*incoming,b.value,(low+high)/2));
}

// Reference sampling for Unity AnimationCurve source weights and tangents.
// ClampForever and the public client's Loop pre-wrap use float32 Hermite.
export function evaluateCnAnimationCurve(curve,timeSeconds) {
  const f=Math.fround;
  if(!Number.isFinite(timeSeconds)||!Number.isFinite(f(timeSeconds))||![2,8].includes(curve?.preWrapMode?.rawValue)||curve?.postWrapMode?.rawValue!==8||
      !Array.isArray(curve.keys)||!curve.keys.length) throw new Error('CN animation curve requires clamp and source keys');
  const keys=curve.keys;
  const validWeight=value=>Number.isFinite(value)&&value>=0&&value<=1;
  if(keys.some((k,i)=>![0,1,2,3].includes(k.weightedMode)||(k.weightedMode&1)!==0&&!validWeight(k.inWeight)||
      (k.weightedMode&2)!==0&&!validWeight(k.outWeight)||![k.time,k.value,k.inTangent,k.outTangent].every(n=>Number.isFinite(n)&&Number.isFinite(f(n)))||
      i>0&&f(k.time)<=f(keys[i-1].time))) throw new Error('CN weighted, stepped or unordered animation curve unsupported');
  let t=f(timeSeconds);
  if(curve.preWrapMode.rawValue===2&&keys.length>1&&t<keys[0].time){
    const first=keys[0].time,span=keys.at(-1).time-first,offset=t-first;
    t=f(first+(offset-Math.floor(offset/span)*span));
  }
  const result=value=>({value:f(value),method:'unweighted-hermite-float32-reference'});
  if(t<=keys[0].time) return result(keys[0].value);
  if(t>=keys.at(-1).time) return result(keys.at(-1).value);
  const right=keys.findIndex(k=>k.time>=t),a=keys[right-1],b=keys[right];
  if(t===b.time) return result(b.value);
  if((a.weightedMode&2)!==0||(b.weightedMode&1)!==0)
    return {value:sampleWeightedSegment(a,b,t),method:'weighted-bezier-float32-reference'};
  const span=f(b.time-a.time),u=f(f(t-a.time)/span),u2=f(u*u),u3=f(u2*u);
  const h0=f(f(f(2*u3)-f(3*u2))+1),h1=f(f(u3-f(2*u2))+u),h2=f(u3-u2),h3=f(f(3*u2)-f(2*u3));
  return result(f(f(f(h0*a.value)+f(h1*f(a.outTangent*span)))+f(f(h2*f(b.inTangent*span))+f(h3*b.value))));
}
function raw(value) {
  if(value?.fractionalBits!==16||typeof value._serializedValue!=='string'||!/^[-]?\d+$/.test(value._serializedValue))
    throw new Error('CN curve requires source Q16 values');
  const n=BigInt(value._serializedValue);
  if(n<-(1n<<31n)||n>=(1n<<31n)) throw new Error('CN curve large/stepped/sentinel values are not bound');
  return n;
}

// MyCurve.EvaluateInternal 57f7740 / HermiteInterpolate 57f83c0.
// ClampForever Evaluate 57f7a50 and FindIndexForSampling 57f7e30:
// before the first knot the equal-index fallback returns its value; at/after
// Length the wrapper returns the final knot. Other wrap modes remain unbound.
export function evaluateCnNativeCurve(curve,timeRaw) {
  if(typeof timeRaw!=='bigint'||curve?.warpMode?.rawValue!==2||!Array.isArray(curve?.keys)||!curve.keys.length)
    throw new Error('CN curve requires keys and Q16 sample time');
  const keys=curve.keys.map(k=>({time:raw(k.time),value:raw(k.value),inSlope:raw(k.inSlope),outSlope:raw(k.outSlope)}));
  if(keys.some((k,i)=>i>0&&k.time<=keys[i-1].time)||raw(curve.Length)!==keys.at(-1).time)
    throw new Error('CN curve source knots or Length inconsistent');
  if(timeRaw<=keys[0].time)return {rawQ16:keys[0].value.toString(),value:qToNumber(keys[0].value)};
  if(timeRaw>=keys.at(-1).time)return {rawQ16:keys.at(-1).value.toString(),value:qToNumber(keys.at(-1).value)};
  const exact=keys.find(k=>k.time===timeRaw);
  if(exact)return {rawQ16:exact.value.toString(),value:qToNumber(exact.value)};
  const right=keys.findIndex(k=>k.time>timeRaw),a=keys[right-1],b=keys[right];
  const span=b.time-a.time,t=qDiv(timeRaw-a.time,span),t2=qMul(t,t),t3=qMul(t2,t);
  const m0=qMul(a.outSlope,span),m1=qMul(b.inSlope,span);
  const h0=2n*t3-3n*t2+ONE,h1=t3-2n*t2+t,h2=t3-t2,h3=-2n*t3+3n*t2;
  const value=qMul(h0,a.value)+qMul(h1,m0)+qMul(h2,m1)+qMul(h3,b.value);
  if(value<-(1n<<63n)||value>=(1n<<63n)) throw new Error('CN curve result overflow');
  return {rawQ16:value.toString(),value:qToNumber(value),segment:[right-1,right]};
}

export function sampleCnFreezeCurve(curve,remainingFrames,totalFrames) {
  if(!Number.isInteger(totalFrames)||totalFrames<=0||!Number.isInteger(remainingFrames)||remainingFrames<0||remainingFrames>totalFrames)
    throw new Error('CN freeze curve requires native remaining/total frame counts');
  const progress=Math.fround(1-Math.fround(Math.fround(remainingFrames)/Math.fround(totalFrames)));
  return sampleCnNativeCurveProgress(curve,progress);
}

export function sampleCnNativeCurveProgress(curve,progress) {
  if(!Number.isFinite(progress)||!Number.isFinite(Math.fround(progress)))throw new Error('CN curve progress must be finite float32');
  return evaluateCnNativeCurve(curve,qMul(qFromFloat(Math.fround(progress)),raw(curve.Length)));
}

function splitFixedBudget(budget,fixedDelta) {
  const remainder=Math.fround(budget%fixedDelta);
  const ratio=Math.fround(Math.fround(budget-remainder)/fixedDelta);
  const floor=Math.floor(ratio),part=ratio-floor;
  const steps=part===.5?floor+(Math.abs(floor%2)===1?1:0):Math.floor(ratio+.5);
  if(!Number.isSafeInteger(steps)||steps< -2147483648||steps>2147483647) throw new Error('CN fixed step count overflow');
  return {steps,remainderSeconds:remainder};
}

export function advanceCnNativeFrameBudget({deltaSeconds,remainderSeconds,fixedDeltaSeconds,entityScale,kind,maxFixedUpdateFrame}) {
  const values=[deltaSeconds,remainderSeconds,fixedDeltaSeconds,entityScale].map(Math.fround);
  // SubSkillPlayer.Update 1734824..1734856 multiplies the signed entity scale
  // and adds the prior remainder before the Q16 round trip. UpdateFrame keeps
  // signed fmod and skips the fixed-update loop when its count is <= 0
  // (17338b1..1733996 / 1733b76..1733bb6); it does not rewind action frames.
  const invalidSign=values[0]<0||values[2]<=0||!['action','passive','bullet'].includes(kind)&&(values[1]<0||values[3]<0);
  if(values.some(v=>!Number.isFinite(v))||invalidSign||!['action','passive','freeze','bullet','shooter'].includes(kind)){
    const error=new Error('CN frame budget requires finite native delta, remainder, step and scale');
    error.details={kind,deltaSeconds,remainderSeconds,fixedDeltaSeconds,entityScale};throw error;
  }
  let budget=Math.fround(Math.fround(values[0]*values[3])+values[1]);
  let budgetRawQ16=null;
  if(kind==='action') {
    const raw=qFromFloat(budget);
    if(raw< -9223372036854775808n||raw>9223372036854775807n) throw new Error('CN action frame budget overflow');
    budgetRawQ16=raw.toString();budget=Math.fround(qToNumber(raw));
  }
  const result=splitFixedBudget(budget,values[2]);
  // GlobalTimer.UpdateSkillFrame (1ca8c60), used by BulletShotAgent, has the
  // same single-step deferral as freeze updates, without the action Q16 cast.
  // BulletEntity.OnUpdate uses SkillUtility.UpdateSkillFrame too. An explicit
  // max frame context selects that method; the older unbounded bullet helper
  // remains available to callers that explicitly provide no such context.
  // PassiveSubSkillPlayer.UpdateFrame uses the same float budget and one-step
  // deferral, without ordinary SubSkillPlayer's Q16 round trip.
  if(kind==='passive'||kind==='freeze'||kind==='shooter'||kind==='bullet'&&maxFixedUpdateFrame!==undefined) {
    if(kind==='freeze'&&entityScale!==1||!Number.isSafeInteger(maxFixedUpdateFrame)||maxFixedUpdateFrame<0)
      throw new Error('CN freeze/shooter budget requires selected native delta and global max frame count');
    if(result.steps>maxFixedUpdateFrame) {
      result.steps--;result.remainderSeconds=Math.fround(result.remainderSeconds+values[2]);
    }
  }
  return {...result,budgetRawQ16};
}
