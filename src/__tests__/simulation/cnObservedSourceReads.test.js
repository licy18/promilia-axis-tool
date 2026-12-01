import {it,expect} from 'vitest';
import {createCnObservedSourceReadMemo,createCnNativePrefixReader,sealCnObservedSourceRecord,withCnNativePrefixReadCache,isCnObservedSourceData} from '../../simulation/mechanics/cnNativePrefixReadCache';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {finishCnMainSkillLifetime} from '../../simulation/mechanics/cnMainSkillLifecycle';

const query={actorId:'a',timeMs:20,sourceSequencePath:[1,0],item:{typeInt:-1,customInt:-12},parameters:[0,1]};
const prefix=()=>({actionId:'A',sample:{timeMs:20,sourceSequencePath:[1,0]},receipts:[{id:'gain',amount:1}],
  targetEvents:[],operations:[],lifecycles:[{actionId:'A',playerStopApplied:false}],freezes:[],playerSwitchExits:[]});

it('reuses only an identical observed prefix and query with the legacy cache disabled',()=>{
  let reads=0;
  const result=withCnNativePrefixReadCache(()=>{
    const memo=createCnObservedSourceReadMemo({sourceContext:{actors:['a'],grade:4}});
    const read=p=>memo.forPrefix(p,()=>++reads)(structuredClone(query));
    const original=prefix();expect(read(original)).toBe(1);expect(read(structuredClone(original))).toBe(1);
    const changes=[p=>p.receipts[0].amount++,p=>p.sample.sourceSequencePath.push(1),p=>p.targetEvents.push({id:'hit'}),
      p=>p.operations.push({id:'freeze'}),p=>p.lifecycles[0].playerStopApplied=true,
      p=>p.freezes.push({durationMs:100}),p=>p.playerSwitchExits.push({actorId:'a'})];
    for(const [index,change]of changes.entries()){const changed=prefix();change(changed);expect(read(changed)).toBe(index+2);}
    const reader=memo.forPrefix(prefix(),()=>++reads),changed=structuredClone(query);changed.parameters[1]=2;
    expect(reader(changed)).toBe(9);expect(reader(query)).toBe(1);
  },{enabled:false});
  expect(result.statistics).toMatchObject({enabled:false,hits:0,misses:0,observedSourceReads:{hits:2,misses:9,qualifiedOwners:1}});
});

it('snapshots mutable source contents and keeps immutable definition identities distinct',()=>{
  withCnNativePrefixReadCache(()=>{
    const memo=createCnObservedSourceReadMemo({sourceContext:{}});let calls=0;
    const p=prefix(),read=()=>memo.forPrefix(p,()=>++calls)(query);
    expect(read()).toBe(1);p.receipts[0].amount=2;expect(read()).toBe(2);
    const first=createImmutableRuntimeSource({definition:{id:1}},v=>[v.definition]);
    const second=createImmutableRuntimeSource({definition:{id:1}},v=>[v.definition]);
    p.definition=first.definition;expect(read()).toBe(3);expect(read()).toBe(3);
    p.definition=second.definition;expect(read()).toBe(4);
  },{enabled:false});
});

it('does not skip callbacks or accessors by treating them as equal data',()=>{
  withCnNativePrefixReadCache(()=>{
    let calls=0,getters=0;
    const memo=createCnObservedSourceReadMemo({sourceContext:{}});
    const contexts=[{callback:()=>1},Object.defineProperty({},'value',{enumerable:true,get(){getters++;return 1;}}),new Map([['a',1]])];
    const cyclic={};cyclic.self=cyclic;contexts.push(cyclic);
    for(const context of contexts)expect(isCnObservedSourceData(context)).toBe(false);
    expect(isCnObservedSourceData({actors:['a'],values:[1,undefined,-0]})).toBe(true);
    for(const context of contexts){const read=memo.forPrefix(context,()=>++calls);expect(read(query)).toBe(calls);read(query);}
    expect(calls).toBe(8);expect(getters).toBe(0);expect(memo.statistics.uncacheable).toBe(4);
    const unsupported=createCnObservedSourceReadMemo({sourceContext:{clock:()=>1}});
    expect(unsupported.statistics.enabled).toBe(false);const fallback=unsupported.forPrefix({},()=>++calls);
    fallback(query);fallback(query);expect(calls).toBe(10);
  },{enabled:false});
});

it('recomputes failed and non-finite reads instead of recording a substitute result',()=>{
  withCnNativePrefixReadCache(()=>{
    const memo=createCnObservedSourceReadMemo({sourceContext:{}});let calls=0;
    const failed=memo.forPrefix(prefix(),()=>{calls++;throw new Error('source missing');});
    expect(()=>failed(query)).toThrow('source missing');expect(()=>failed(query)).toThrow('source missing');
    const infinite=memo.forPrefix(prefix(),()=>{calls++;return Infinity;});
    expect(infinite(query)).toBe(Infinity);expect(infinite(query)).toBe(Infinity);
    expect(calls).toBe(4);expect(memo.statistics.hits).toBe(0);
  },{enabled:false});
});

it('retires the previous source owner and stops reuse after compilation ends',()=>{
  let calls=0,oldRead,read;
  withCnNativePrefixReadCache(()=>{
    const previous=createCnObservedSourceReadMemo({sourceContext:{}});
    oldRead=previous.forPrefix(prefix(),()=>++calls);expect(oldRead(query)).toBe(1);expect(oldRead(query)).toBe(1);
    const next=createCnObservedSourceReadMemo({sourceContext:{}});
    expect(oldRead(query)).toBe(2);read=next.forPrefix(prefix(),()=>++calls);
    expect(read(query)).toBe(3);expect(read(query)).toBe(3);
  },{enabled:false});
  expect(read(query)).toBe(4);expect(oldRead(query)).toBe(5);
});

it('bounds both entry count and retained key content without changing uncached reads',()=>{
  withCnNativePrefixReadCache(()=>{
    let calls=0;const memo=createCnObservedSourceReadMemo({sourceContext:{},limit:2,keyCharLimit:100000});
    const read=index=>memo.forPrefix({index},()=>++calls)(query);
    expect(read(0)).toBe(1);expect(read(1)).toBe(2);expect(read(2)).toBe(3);expect(read(0)).toBe(1);expect(read(2)).toBe(4);
    expect(memo.statistics).toMatchObject({peakEntries:2,bounded:2});
    const small=createCnObservedSourceReadMemo({sourceContext:{},keyCharLimit:1});
    const fallback=small.forPrefix({},()=>++calls);fallback(query);fallback(query);
    expect(small.statistics).toMatchObject({peakEntries:0,peakKeyChars:0,bounded:2});
  },{enabled:false});
});

it('keeps repeated object references compact while detecting changes to shared contents',()=>{
  let value={amount:1};for(let depth=0;depth<16;depth++)value={left:value,right:value};
  withCnNativePrefixReadCache(()=>{
    const memo=createCnObservedSourceReadMemo({sourceContext:{shared:Array(100).fill(value)},keyCharLimit:10000});let calls=0;
    const read=p=>memo.forPrefix(p,()=>++calls)(query);
    expect(read(value)).toBe(1);expect(read(structuredClone(value))).toBe(1);
    expect(memo.statistics).toMatchObject({bounded:0,peakEntries:1,hits:1});
    expect(memo.statistics.largestPrefixChars).toBeLessThan(10000);
    let leaf=value;for(let depth=0;depth<16;depth++)leaf=leaf.left;leaf.amount=2;
    expect(read(value)).toBe(2);
  },{enabled:false});
});

it('keeps the legacy opt-in reader encoding and callback rejection unchanged',()=>{
  const source=createImmutableRuntimeSource({objects:[{id:1}]},v=>[v.objects]);let calls=0;
  const known=withCnNativePrefixReadCache(()=>{
    const read=createCnNativePrefixReader({binding:{objects:source.objects}},()=>++calls);
    expect(read(query)).toBe(1);expect(read(structuredClone(query))).toBe(1);
  },{enabled:true});
  expect(known.statistics).toEqual({enabled:true,hits:1,misses:1,uncacheable:0,peakEntries:1});
  const unsupported=withCnNativePrefixReadCache(()=>{
    const read=createCnNativePrefixReader({binding:{objects:source.objects},clock:()=>1},()=>++calls);
    read(query);read(query);
  },{enabled:true});
  expect(unsupported.statistics).toEqual({enabled:true,hits:0,misses:0,uncacheable:1,peakEntries:0});
  expect(calls).toBe(3);
});

it('interns separate finalized observations by exact content without freezing mutable context',()=>{
  withCnNativePrefixReadCache(()=>{
    const memo=createCnObservedSourceReadMemo({sourceContext:{}});let calls=0;
    const record=sealCnObservedSourceRecord({id:'hit',targetElements:[{id:1}],amount:2});
    const second=sealCnObservedSourceRecord({id:'hit',targetElements:[{id:1}],amount:2});
    expect(Object.isFrozen(record.targetElements[0])).toBe(true);expect(()=>{record.amount=3;}).toThrow();
    const mutable={events:[record],lifecycles:[{playerStopApplied:false}]};
    const read=context=>memo.forPrefix(context,()=>++calls)(query);
    expect(read(mutable)).toBe(1);expect(read({...mutable,events:[second]})).toBe(1);
    mutable.lifecycles[0].playerStopApplied=true;expect(read(mutable)).toBe(2);
    const changed=sealCnObservedSourceRecord({id:'hit',targetElements:[{id:1}],amount:3});
    expect(read({...mutable,events:[changed]})).toBe(3);expect(memo.statistics.observations).toBe(2);
    const callback={fn:()=>1};expect(sealCnObservedSourceRecord(callback)).toBe(callback);expect(Object.isFrozen(callback)).toBe(false);
  },{enabled:false});
  const outside={id:'outside'};expect(sealCnObservedSourceRecord(outside)).toBe(outside);expect(Object.isFrozen(outside)).toBe(false);
});

it('seals detached past lifecycle snapshots without freezing the current player binding or later closure',()=>{
  const run={actionId:'A',actorId:'a',skillId:1,clock:{initialFrame:{timeMs:0,sourceSequencePath:[0]},mainPlayerLifetime:{stopAfterFrame:5}}};
  const clock={finalFrame:5,journal:[{timeMs:100,sourceSequencePath:[5,0]}]};
  withCnNativePrefixReadCache(()=>{
    createCnObservedSourceReadMemo({sourceContext:{}});
    const first=sealCnObservedSourceRecord(finishCnMainSkillLifetime({run,clock}));
    expect(Object.isFrozen(first)).toBe(true);expect(first.finalFrame).toBe(5);
    run.clock.mainPlayerLifetime.stopAfterFrame=6;clock.finalFrame=6;clock.journal.push({timeMs:120,sourceSequencePath:[6,0]});
    const later=finishCnMainSkillLifetime({run,clock});
    expect(later.finalFrame).toBe(6);expect(later.stoppedAtMs).toBe(120);expect(first.stoppedAtMs).toBe(100);
    expect(Object.isFrozen(run.clock.mainPlayerLifetime)).toBe(false);expect(later).not.toBe(first);
  },{enabled:false});
});
