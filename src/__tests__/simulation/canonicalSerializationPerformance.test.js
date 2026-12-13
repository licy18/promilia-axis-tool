import {describe,it,expect} from 'vitest';
import {canonicalizeValue,hashCanonicalValue,stableStringify} from '../../simulation/headless/canonicalSerialization';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';

function originalHash(value){
  let hash=0xcbf29ce484222325n;
  for(const byte of new TextEncoder().encode(stableStringify(value))){
    hash^=BigInt(byte);hash=BigInt.asUintN(64,hash*0x100000001b3n);
  }
  return hash.toString(16).padStart(16,'0');
}
describe('canonical FNV byte compatibility',()=>{
  it('matches ECMA-262 array-index key sorting and undefined serialization of canonicalizeValue + JSON.stringify',()=>{
    const cases=[
      undefined,
      null,
      {2:'b',10:'j'},
      {'02':'c',2:'b',10:'j',a:1,z:undefined,'1':[undefined,undefined,3]},
      [undefined],
      [undefined,1,{10:'x',2:'y',u:undefined}],
      new Map([['b',undefined],['2',3],['10',4]]),
      new Set([undefined,null,{2:'b',10:'j'}]),
    ];
    for(const value of cases){
      expect(stableStringify(value)).toBe(JSON.stringify(canonicalizeValue(value)));
      expect(hashCanonicalValue(value)).toBe(originalHash(value));
    }
    expect(stableStringify({2:'b',10:'j'})).toBe('{"2":"b","10":"j"}');
    expect(stableStringify([undefined])).toBe('[null]');
    expect(stableStringify(undefined)).toBeUndefined();
    expect(hashCanonicalValue(undefined)).toBe('cbf29ce484222325');
    // Sparse array holes match Array.prototype.map -> JSON.stringify
    const sparse=[undefined,,{10:'x',2:'y',u:undefined}];
    expect(stableStringify(sparse)).toBe(JSON.stringify(canonicalizeValue(sparse)));
    expect(hashCanonicalValue(sparse)).toBe(originalHash(sparse));
  });
  it('keeps prefix-checkpoint hashing bit-identical when top-level contracts mutate between calls',()=>{
    const shared=snapshotRuntimeDefinition({nested:{10:'x',2:'y',list:[1,2,undefined]}});
    const first={project:{id:'p1',actions:[1]},cnCombatContract:{a:shared,b:{tail:1}}};
    const second={project:{id:'p1',actions:[1,2]},cnCombatContract:{a:shared,b:{tail:2}}};
    expect(hashCanonicalValue(first)).toBe(originalHash(first));
    expect(hashCanonicalValue(second)).toBe(originalHash(second));
  });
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
