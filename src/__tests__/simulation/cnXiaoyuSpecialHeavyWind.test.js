import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json';
import {resolveCnWindConsumeRequest,compileCnWindMarkGains,compileCnMarkEvents} from '../../simulation/mechanics/cnMarkEventCompiler';

const element=id=>source.objects.find(o=>o.data.fields.elementConfigId===id);
const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1};
const request=(id,grade)=>({id:`consume-${id}`,actorId:'a',actionId:'heavy',timeMs:10,
  sourceSequencePath:[1,id],admitted:true,grade,formulas:source.formulas,consumeElement:element(id),damage});

describe('CN special-heavy grade-dependent wind consumption',()=>{
  it.each([0,1,2,3,4,5,6])('selects exactly one source branch for grade %i',grade=>{
    const counts=[101010218,101010220].map(id=>resolveCnWindConsumeRequest({availableCount:5,request:request(id,grade)}).count);
    expect(counts).toEqual(grade===6?[2,0]:[0,1]);
  });
  it.each([0,1,2,3,5])('caps grade-six consumption by available inventory %i',availableCount=>{
    expect(resolveCnWindConsumeRequest({availableCount,request:request(101010218,6)}).count).toBe(Math.min(2,availableCount));
  });
  it('requires grade, real formula operands, source limits and execution admission',()=>{
    const r=request(101010218,6);
    expect(resolveCnWindConsumeRequest({availableCount:5,request:{...r,admitted:false}}).count).toBe(0);
    expect(()=>resolveCnWindConsumeRequest({availableCount:5,request:{...r,grade:undefined}})).toThrow('grade');
    expect(()=>resolveCnWindConsumeRequest({availableCount:5,request:{...r,formulas:[]}})).toThrow('formula');
    const changed=structuredClone(r);changed.consumeElement.data.fields.consumeLayerMaxNum=5;
    expect(()=>resolveCnWindConsumeRequest({availableCount:5,request:changed})).toThrow('source');
  });
  it('uses shared inventory and scales overlimit damage by two consumed marks without inventing the pending refund',()=>{
    const scenario={actors:[{id:'a'}],actions:[{id:'heavy',actorId:'a'}],enemy:{id:'e'},time:{durationMs:1000}};
    const gains=[0,1,2].map(i=>({id:`g${i}`,actorId:'a',actionId:'heavy',element:'wind',amount:1,timeMs:i,
      sourceSequencePath:[0,i],sourceIdentity:{assetPath:'explicit-admitted-gain',localId:'0'}}));
    const state=compileCnWindMarkGains({scenario,gains,requests:[request(101010218,6),request(101010220,6)],
      binding:{policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{g0:true,g1:true,g2:true}}});
    expect(state.resolvedConsumptions.map(r=>r.count)).toEqual([2]);
    expect(state.journal.at(-1).after).toBe(1);
    const packets=compileCnMarkEvents({scenario,consumptions:state.resolvedConsumptions}).packets.filter(p=>p.generatedMarkKind==='consumed');
    expect(packets).toHaveLength(1);
    expect(packets[0].damage.attackRatioBasisPoints).toBe(8000);
    // The source identifies the refund leaf, but its observer lifecycle is not yet executed here.
    expect(element(101010219).data.fields.effectList[0].fields.targetElementUID.assetPath).toContain('/ast_750.asset');
  });
});
