import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-freeze-2160028.json';
import {evaluateCnNativeCurve,sampleCnFreezeCurve,advanceCnNativeFrameBudget,evaluateCnAnimationCurve} from '../../simulation/mechanics/cnNativeCurve';
import bullet from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
const curve=source.object.data.fields.timeScaleCurve.fields;
describe('CN exported float animation curve reference',()=>{
  const speed=bullet.branches[1].actions[0].movement.speedCurve.fields;
  it('uses the A3 return curve, including clamp and unweighted tangents',()=>{
    expect(evaluateCnAnimationCurve(speed,0).value).toBe(12);
    expect(evaluateCnAnimationCurve(speed,.15).value).toBeCloseTo(20.9625,5);
    expect(evaluateCnAnimationCurve(speed,.3).value).toBe(30);
    expect(evaluateCnAnimationCurve(speed,2).value).toBe(30);
    expect(evaluateCnAnimationCurve(speed,-1).value).toBe(12);
  });
  it('wraps samples before the first knot when the native pre-wrap is Loop',()=>{
    const looping={preWrapMode:{rawValue:2},postWrapMode:{rawValue:8},keys:[
      {time:.25,value:0,inTangent:1,outTangent:1,weightedMode:0},
      {time:1.25,value:1,inTangent:1,outTangent:1,weightedMode:0},
    ]};
    expect(evaluateCnAnimationCurve(looping,0).value).toBe(.75);
    expect(evaluateCnAnimationCurve(looping,.25).value).toBe(0);
    expect(evaluateCnAnimationCurve(looping,2).value).toBe(1);
  });
  it('samples the asymmetric Fire Eagle speed segment against Unity 2022.3.62f3c1',()=>{
    const source={preWrapMode:{rawValue:8},postWrapMode:{rawValue:8},keys:[
      {time:1.7100000381469727,value:24,inTangent:27.012630462646484,outTangent:8.632889747619629,
        weightedMode:2,inWeight:1,outWeight:0.8140092492103577},
      {time:2,value:24,inTangent:-7.374873638153076,outTangent:-99.9999771118164,
        weightedMode:0,inWeight:0.2875649034976959,outWeight:0.3333333432674408},
    ]};
    expect(evaluateCnAnimationCurve(source,1.85).value).toBeCloseTo(25.000131607055664,5);
    expect(evaluateCnAnimationCurve(source,1.9).value).toBeCloseTo(25.06281280517578,5);
    expect(evaluateCnAnimationCurve(source,2).value).toBe(24);
  });
  it('rejects invalid enabled weights and keeps the Q16 freeze format separate',()=>{
    const invalid=structuredClone(speed);
    invalid.keys[0].weightedMode=2;
    invalid.keys[0].outWeight=-.1;
    expect(()=>evaluateCnAnimationCurve(invalid,.1)).toThrow('weighted');
    expect(()=>evaluateCnAnimationCurve(curve,.1)).toThrow('clamp');
  });
});
describe('CN native Q16 freeze curve',()=>{
  it('preserves signed source-scale debt without inventing a negative frame update',()=>{
    const reduced=advanceCnNativeFrameBudget({kind:'action',deltaSeconds:.02,remainderSeconds:.00726318359375,
      fixedDeltaSeconds:1/60,entityScale:-4/65536});
    expect(reduced.steps).toBe(0);expect(reduced.remainderSeconds).toBeLessThan(.00726318359375);
    expect(reduced.remainderSeconds).toBeGreaterThan(0);
    const debt=advanceCnNativeFrameBudget({kind:'action',deltaSeconds:.02,remainderSeconds:0,fixedDeltaSeconds:1/60,entityScale:-1});
    expect(debt.steps).toBe(-1);expect(debt.budgetRawQ16).toBe('-1310');expect(debt.remainderSeconds).toBeLessThan(0);
    const next=advanceCnNativeFrameBudget({kind:'action',deltaSeconds:.02,remainderSeconds:debt.remainderSeconds,fixedDeltaSeconds:1/60,entityScale:1});
    expect(next.steps).toBeGreaterThanOrEqual(0);
    expect(()=>advanceCnNativeFrameBudget({kind:'freeze',deltaSeconds:.02,remainderSeconds:0,fixedDeltaSeconds:1/60,entityScale:-1,maxFixedUpdateFrame:1})).toThrow();
  });
  it('carries action remainder across Q16 round trips instead of rounding delta times 60',()=>{
    const args={kind:'action',deltaSeconds:1/60,remainderSeconds:0,fixedDeltaSeconds:1/60,entityScale:1};
    const first=advanceCnNativeFrameBudget(args);
    expect(first.steps).toBe(0);expect(first.budgetRawQ16).toBe('1092');
    const second=advanceCnNativeFrameBudget({...args,remainderSeconds:first.remainderSeconds});
    expect(second.steps).toBe(1);expect(second.budgetRawQ16).toBe('2184');
  });
  it('uses the native one-step catch-up adjustment rather than clamping to the maximum',()=>{
    expect(advanceCnNativeFrameBudget({kind:'freeze',deltaSeconds:1,remainderSeconds:0,fixedDeltaSeconds:.25,
      entityScale:1,maxFixedUpdateFrame:2})).toEqual({steps:3,remainderSeconds:.25,budgetRawQ16:null});
  });
  it('preserves source knots and native half-progress Hermite result',()=>{
    expect([0n,32768n,44157n,65536n].map(t=>evaluateCnNativeCurve(curve,t).rawQ16)).toEqual(['6553','12995','22898','65536']);
    expect([2,1,0].map(remaining=>sampleCnFreezeCurve(curve,remaining,2).rawQ16)).toEqual(['6553','12995','65536']);
  });
  it('uses native ClampForever boundaries, including a nonzero first knot and a single key',()=>{
    expect(evaluateCnNativeCurve(curve,65537n).rawQ16).toBe('65536');
    const later=structuredClone(curve);later.keys[0].time._serializedValue='1000';
    expect(evaluateCnNativeCurve(later,0n).rawQ16).toBe(later.keys[0].value._serializedValue);
    expect(evaluateCnNativeCurve(later,-1n).rawQ16).toBe(later.keys[0].value._serializedValue);
    const single={...later,keys:[later.keys.at(-1)]};
    expect(evaluateCnNativeCurve(single,0n).rawQ16).toBe('65536');
  });
  it('does not guess other wrapping modes, sentinel tangents or invalid frame counts',()=>{
    const bad=structuredClone(curve);bad.keys[0].outSlope._serializedValue='9223372036854775807';
    expect(()=>evaluateCnNativeCurve(bad,32768n)).toThrow('sentinel');
    expect(()=>sampleCnFreezeCurve(curve,3,2)).toThrow('frame counts');
    expect(()=>evaluateCnNativeCurve({...curve,warpMode:{rawValue:1}},0n)).toThrow();
  });
});
