import { describe,it,expect } from 'vitest';
import { createCnShieldSettlement } from '../../simulation/mechanics/cnShieldSettlement';
const sourceIdentity={asset:'current/shield.asset',localId:'0'};
const shield=(id,remaining,kind='value',extra={})=>({id,remaining,kind,damageTypes:[9],elementTypes:[10],sourceIdentity,...extra});
const hit=(damage,timeMs=0,extra={})=>({damage,timeMs,damageType:1,elementType:1,hitKey:`h${timeMs}`,...extra});
describe('2160028 native shield settlement',()=>{
  it('covers only the matching config, replaces capacity and sorts active instances by native keys',()=>{
    const order=(time,elementId,instanceId)=>({endTimeQ16:String(time*65536),elementId,instanceId});
    const s=createCnShieldSettlement([shield('old',30),shield('other',20,'value',{sourceIdentity:{asset:'other.asset',localId:'0'},nativeOrder:order(5,2,2)})]);
    s.settle(hit(10));
    s.grant({shield:shield('new',50,'value',{nativeOrder:order(10,1,3)}),combineMode:'cover',timeMs:1,eventId:'grant'});
    expect(s.snapshot().map(x=>[x.id,x.remaining])).toEqual([['old',0],['other',20],['new',50]]);
    expect(s.settle(hit(25,2)).remainingDamage).toBe(0);
    expect(s.snapshot().map(x=>x.remaining)).toEqual([0,0,45]);
    s.remove({shieldId:'new',timeMs:3,eventId:'remove'});
    expect(s.settle(hit(5,4)).remainingDamage).toBe(5);
  });
  it.each([[20,10,1],[10,20,1],[10,10,3]])('orders native shield keys lexicographically (%s, %s, %s), without guessing missing keys',(time,elementId,instanceId)=>{
    const old=shield('old',100,'value',{nativeOrder:{endTimeQ16:String(time*65536),elementId,instanceId}});
    const next=shield('new',50,'value',{sourceIdentity:{asset:'other.asset',localId:'0'},nativeOrder:{endTimeQ16:'655360',elementId:10,instanceId:2}});
    const s=createCnShieldSettlement([old]);
    expect(()=>s.grant({shield:{...next,nativeOrder:undefined},combineMode:'cover',timeMs:0,eventId:'missing'})).toThrow('ordering tuples');
    s.grant({shield:next,combineMode:'cover',timeMs:0,eventId:'valid'});
    s.settle(hit(60,1));
    expect(s.snapshot().map(x=>[x.id,x.remaining])).toEqual([['new',0],['old',90]]);
  });
  it('honors expiry for a dynamically granted shield and rejects invalid instance reuse',()=>{
    const s=createCnShieldSettlement();
    s.grant({shield:shield('new',50,'value',{endTimeMs:10}),combineMode:'cover',timeMs:1,eventId:'grant'});
    expect(s.settle(hit(5,9)).remainingDamage).toBe(0);
    expect(s.settle(hit(5,10)).remainingDamage).toBe(5);
    expect(()=>s.grant({shield:shield('new',50),combineMode:'cover',timeMs:11,eventId:'duplicate'})).toThrow('unique');
    expect(()=>s.remove({shieldId:'unknown',timeMs:11,eventId:'bad'})).toThrow('known instance');
    expect(()=>s.grant({shield:shield('second',50),combineMode:'stack',timeMs:11,eventId:'unsupported'})).toThrow('Cover');
  });
  it('absorbs through value shields in runtime order with overflow',()=>{
    const s=createCnShieldSettlement([shield('a',30),shield('b',100)]);
    expect(s.settle(hit(70)).remainingDamage).toBe(0);
    expect(s.snapshot().map(x=>x.remaining)).toEqual([0,60]);
    expect(s.settle(hit(80,1)).remainingDamage).toBe(20);
  });
  it('decrements every matching count shield and leaves values untouched',()=>{
    const s=createCnShieldSettlement([shield('a',2,'hit-count'),shield('b',1,'hit-count'),shield('v',100)]);
    expect(s.settle(hit(500)).remainingDamage).toBe(0);
    expect(s.snapshot().map(x=>x.remaining)).toEqual([1,0,100]);
  });
  it('pairs type and element filters instead of matching across different pairs',()=>{
    const s=createCnShieldSettlement([shield('a',40,'value',{damageTypes:[1,2],elementTypes:[2,1]})]);
    expect(s.settle(hit(50)).remainingDamage).toBe(50);
    expect(s.settle(hit(50,1,{elementType:2})).remainingDamage).toBe(10);
  });
  it('supports native wildcard and type 11 branches',()=>{
    const s=createCnShieldSettlement([shield('a',40,'value',{damageTypes:[-1],elementTypes:[0]}),
      shield('b',30,'value',{damageTypes:[2],elementTypes:[2]})]);
    expect(s.settle(hit(100,0,{damageType:11})).remainingDamage).toBe(30);
  });
  it('rejects unknown capacity/filter and out-of-order settlement',()=>{
    expect(()=>createCnShieldSettlement([shield('a',1.5)])).toThrow();
    const s=createCnShieldSettlement([shield('a',100)]);
    s.settle(hit(20,5));expect(()=>s.settle(hit(20,4))).toThrow('ordered');
  });
});
