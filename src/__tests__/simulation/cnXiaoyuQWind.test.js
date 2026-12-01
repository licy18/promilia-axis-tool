import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-q-wind-windows-2160028.json';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnWindMarkGains,compileCnMarkEvents} from '../../simulation/mechanics/cnMarkEventCompiler';

describe('CN Q wind consumption windows',()=>{
  it('derives three requests from real Q own receipts and stops consuming once inventory is empty',()=>{
    const actor={id:'a',characterId:101010};
    const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:5000,fps:60},enemy:{id:'e'},actors:[actor],
      actions:[{id:'q',actorId:'a',actor,skillId:10101013,startMs:0,endMs:5000}]};
    const program=source.catalog.programs[0];
    const runs=compileCnActionProgramInputs({scenario,binding:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,
      templates:[{ownerKey:'hero:101010',skillId:10101013,program,selectedOrdinals:source.selectedOrdinals,recoveryIdsBySource:{},
        initialOwnClockByOrdinal:Object.fromEntries(source.selectedOrdinals.map(i=>[i,-1]))}]}});
    const result=compileCnV2ProgramRuns(runs);
    expect(result.receipts.map(r=>r.frameIndex)).toEqual([219,225,231]);
    const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1};
    const binding={...source,formulas:[],receipts:result.receipts,windConsumptionContexts:{a:damage}};
    const injected=bindCnActionLayerInjections({scenario,binding});
    expect(injected.windConsumeRequests).toHaveLength(3);expect(injected.unhandled).toHaveLength(0);
    // Two explicitly admitted prior gains exercise the source windows. This
    // does not validate Q energy cost or its other damage/status instructions.
    const gains=[0,1].map(i=>({id:`g${i}`,actorId:'a',actionId:'q',element:'wind',amount:1,timeMs:i,sourceSequencePath:[0],
      sourceIdentity:{assetPath:'explicit-prior-gain',localId:'0'}}));
    const state=compileCnWindMarkGains({scenario,gains,requests:injected.windConsumeRequests,
      binding:{policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{g0:true,g1:true}}});
    expect(state.resolvedConsumptions.map(c=>c.count)).toEqual([1,1]);
    expect(state.resolvedConsumptions[0].timeMs).toBe(result.receipts[0].timeMs);
    expect(state.resolvedConsumptions[1].timeMs).toBe(result.receipts[1].timeMs);
    const compiled=compileCnMarkEvents({scenario,consumptions:state.resolvedConsumptions});
    expect(compiled.packets.filter(p=>p.generatedMarkKind==='consumed')).toHaveLength(2);
    expect(state.journal.at(-1)).toMatchObject({kind:'consume-request',count:0,after:0});
    binding.windConsumptionContexts={};
    expect(()=>bindCnActionLayerInjections({scenario,binding})).toThrow('overlimit context');
  });
});
