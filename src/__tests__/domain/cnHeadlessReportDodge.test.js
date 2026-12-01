import {it,expect} from 'vitest';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const state=sourceSlot=>({sourceSlot,skillId:sourceSlot===101?10101014:10101024,count:2,remainingMs:0,ready:true});
const report=()=>({kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],deltas:[],unhandled:{},
  groundDodge:{policy:'source-ground-tap-dodge-reference',sourceCooldownType:'Hint',bothSlotsChargedOnCast:true,
    pools:[101,102].map(sourceSlot=>({sourceSlot,skillId:state(sourceSlot).skillId,maxCount:3,hintMs:1200,cooldownMs:1000})),
    casts:[{actionId:'dodge',timeMs:0,sourceSlot:101,poolsAfter:[state(101),state(102)]}],journal:[],finalPools:[state(101),state(102)]}});

it('accepts a complete resource report with both independent native slots',()=>{
  const value=report();expect(parseCnHeadlessReport(value)).toBe(value);
  expect(parseCnHeadlessReport(JSON.stringify(value))).toEqual(value);
});
it.each(['null-definition','null-state','wrong-state','duplicate-slot','negative-count','extra-count','invalid-time','invalid-final'])
  ('rejects malformed nested dodge resource data before the viewer reads it: %s',kind=>{
    const value=report(),d=value.groundDodge;
    if(kind==='null-definition')d.pools[0]=null;
    if(kind==='null-state')d.casts[0].poolsAfter[0]=null;
    if(kind==='wrong-state')d.casts[0].poolsAfter[0]={};
    if(kind==='duplicate-slot')d.casts[0].poolsAfter[1]=state(101);
    if(kind==='negative-count')d.casts[0].poolsAfter[0].count=-1;
    if(kind==='extra-count')d.casts[0].poolsAfter[0].count=4;
    if(kind==='invalid-time')d.casts[0].poolsAfter[0].remainingMs='NaN';
    if(kind==='invalid-final')d.finalPools=[];
    expect(parseCnHeadlessReport(value)).toBeNull();
  });
