import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-action-property-2160028.json';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {compileCnActionPropertyWindows} from '../../simulation/mechanics/cnActionProperties';

describe('CN native action dynamic property window',()=>{
  const scenario={time:{durationMs:1000},enemy:{id:'e'},actors:[{id:'a'}],actions:[{id:'act',actorId:'a',type:'skill',startMs:0}]};
  const window=()=>({id:'posture',build:'2160028',actorId:'a',actionId:'act',behavior:source.object,
    startMs:0,endMs:200,startPath:[0],endPath:[2],propertyState:{exists:true,readOnly:false,stableThroughEnd:true}});
  const run=windows=>createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],actionPropertyWindows:windows}});
  it('applies the real interruption property and removes it in source order at interruption',()=>{
    const result=run([window()]);
    const at=(time,path)=>resolveActiveEffectsAt(result.effectTimeline,time,{targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:path});
    expect(at(100,[1])[0].modifiers[0]).toMatchObject({attributeId:113,bucket:'dynamicExtra',valueRaw:29});
    expect(at(200,[1])).toHaveLength(1);
    expect(at(200,[3])).toHaveLength(0);
  });
  it('keeps overlapping behavior contributions independent',()=>{
    const a=window(),b={...window(),id:'other',startMs:100,endMs:300,startPath:[1],endPath:[3]};
    const result=run([a,b]);
    expect(resolveActiveEffectsAt(result.effectTimeline,250,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(1);
  });
  it('skips unavailable/read-only properties and rejects unresolved state or force override',()=>{
    const w=window();w.propertyState.readOnly=true;expect(run([w]).commands).toHaveLength(0);
    delete w.propertyState;expect(()=>run([w])).toThrow('stable property');
    const force=window();force.behavior=structuredClone(source.object);force.behavior.data.fields.boolParam=true;
    expect(()=>run([force])).toThrow('native source');
    expect(compileCnActionPropertyWindows({scenario,windows:[window()],actionExecutionPlan:{actions:[{actionId:'act',execute:false}]}}).commands).toHaveLength(0);
  });
});
