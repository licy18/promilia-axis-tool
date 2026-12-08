import {describe,it,expect} from 'vitest';
import {hashCanonicalValue,stableStringify} from '../../simulation/headless/canonicalSerialization';

function originalHash(value){
  let hash=0xcbf29ce484222325n;
  for(const byte of new TextEncoder().encode(stableStringify(value))){
    hash^=BigInt(byte);hash=BigInt.asUintN(64,hash*0x100000001b3n);
  }
  return hash.toString(16).padStart(16,'0');
}
describe('canonical FNV byte compatibility',()=>{
  it('matches the previous BigInt implementation for Unicode and canonical special values',()=>{
    const values=[null,true,false,0,-0,NaN,Infinity,-Infinity,undefined,'','蓝色星原🪭\ud800',
      {a:undefined,z:[-0,NaN,Infinity,3n],date:new Date('2026-10-17T00:00:00Z')},
      new Map([['涂山小玉',new Set([1,'a',undefined])],[3,{v:9n}]])];
    for(const value of values)expect(hashCanonicalValue(value)).toBe(originalHash(value));
  });
  it('matches independent 64-bit arithmetic across deterministic long inputs and carry boundaries',()=>{
    let seed=0x12345678;
    for(let i=0;i<300;i++){
      const values=Array.from({length:i%43+1},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;});
      const value={index:i,values,text:values.map(v=>String.fromCharCode(v&0xffff)).join('')};
      expect(hashCanonicalValue(value)).toBe(originalHash(value));
    }
    const long={text:'abc蓝色星原0123456789'.repeat(10000)};
    expect(hashCanonicalValue(long)).toBe(originalHash(long));
  });
});
