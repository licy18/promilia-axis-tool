import { describe,it,expect } from 'vitest';
import { createCnControlDecay } from '../../simulation/mechanics/cnMarkEventCompiler';
const create=()=>createCnControlDecay({windowSeconds:20,percentBasisPoints:[10000,5000,0]});
const hit=(timeSeconds,tags=[55,102],enabled=true)=>({timeSeconds,tags,enabled,elementId:394});
describe('CN control diminishing returns',()=>{
  it('uses the current percentage sequence with a strict expiry boundary',()=>{
    const decay=create();
    expect([0,1,2,20,20.001].map(t=>decay.record(hit(t)).multiplier)).toEqual([1,0.5,0,0,1]);
  });
  it('clears all tag histories when an expired record is encountered',()=>{
    const decay=create();
    decay.record(hit(0));decay.record(hit(10,[55,103]));
    decay.record(hit(20.01));
    expect(decay.record(hit(20.02,[55,103])).multiplier).toBe(1);
  });
  it('does not record disabled enemies or effects without the decay tag',()=>{
    const decay=create();
    expect(decay.record(hit(0,[55,102],false)).applied).toBe(false);
    expect(decay.record(hit(1,[102])).applied).toBe(false);
    expect(decay.snapshot()).toEqual([]);
  });
  it('rejects missing policy and reordered clocks instead of resetting silently',()=>{
    const decay=create();decay.record(hit(2));
    expect(()=>decay.record(hit(1))).toThrow('ordered');
    expect(()=>createCnControlDecay({windowSeconds:20,percentBasisPoints:[]})).toThrow();
  });
});
