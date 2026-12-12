import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-skill-index-2160028.json';
import dispel from '../../../fixtures/client-intake/cn-xiaoyu-counter-dispel-2160028.json';
import selection from '../../../fixtures/client-intake/cn-xiaoyu-heavy-form-selection-2160028.json';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';

describe('CN source skill-index mutation and dispel reset',()=>{
  const scenario={actors:[{id:'a',characterId:101010}],actions:[{id:'act',actorId:'a'}],enemy:{id:'e'},time:{durationMs:1000}};
  const event=(elementId,timeMs,index)=>({id:`s${index}`,build:'2160028',actorId:'a',actionId:'act',timeMs,
    sourceSequencePath:[index],operation:'apply',admitted:true,skillAvailable:true,
    element:source.objects.find(o=>o.data.fields.elementConfigId===elementId)});
  it('automatically applies heavy frame-eight switch and selects the next input form',()=>{
    const program=selection.catalog.programs.find(p=>p.formIndex===0);
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      actionLayerBindings:{...selection,formulas:[],skillAvailabilityByActor:{a:{10101010:true}}},
      actionProgramRuns:[{program,selectedOrdinals:[20],actorId:'a',actionId:'act',skillId:10101010,
        scenePolicy:'stationary-single-target-assumed-hit',frames:Array.from({length:9},(_,frameIndex)=>({frameIndex,
          timeMs:frameIndex*10,battleTimeSeconds:frameIndex*.01,sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))}]}});
    const select=timeMs=>result.resolveSkillProgram({actorId:'a',skillId:10101010,timeMs,sourceSequencePath:[99],
      catalog:selection.catalog,ownedSkillControls:{10101010:10101010}});
    expect(select(79).formIndex).toBe(0);expect(select(80).formIndex).toBe(1);
    expect(result.skillIndices.changes).toHaveLength(1);
  });
  it('resets to zero after dispelling an older switch, without resurrecting another active index',()=>{
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      skillIndexEvents:[event(101010113,100,1),event(101010116,200,2)],counterDispels:[{
        id:'clear',build:'2160028',actorId:'a',actionId:'act',timeMs:300,sourceSequencePath:[3],admitted:true,
        element:dispel.objects.find(o=>o.data.fields.elementConfigId===101010117),targets:dispel.objects.filter(o=>o.data.fields.elementConfigId!==101010117)}]}});
    const at=(timeMs,path)=>result.skillIndices.resolve({actorId:'a',skillId:10101010,timeMs,sourceSequencePath:path});
    expect(at(150,[9])).toBe(1);expect(at(250,[9])).toBe(2);
    expect(at(300,[2])).toBe(2);expect(at(300,[4])).toBe(0);
    expect(result.counterDispels.unhandled).toHaveLength(0);
  });
  it('does not change an unavailable skill',()=>{
    const e=event(101010140,100,1);e.skillAvailable=false;
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],skillIndexEvents:[e]}});
    expect(result.skillIndices.changes).toHaveLength(0);
  });
  it('does not accept an actionless skill index carrying only reported pet provenance',()=>{
    const rubyScenario={...scenario,build:'3217420',sourceSnapshot:{id:'cn-pc-3217420-planning'},
      actors:[{id:'a',characterId:103002}]};
    const forged={...event(101010140,100,1),build:rubyScenario.build,actionId:null,targetEntityId:'a',
      receiverPolicy:'source-ruby-grade-consume',nativePetCastId:'cast',nativePetBulletInstanceId:'bullet',
      causedByConsumptionId:'pack:remove'};
    expect(()=>compileCnSkillIndexState({scenario:rubyScenario,events:[forged]}))
      .toThrow('CN skill-index event requires supported ordered source');
  });
  it('clears source-exit flag on an applied actor switch, but retains unflagged skill indices',()=>{
    const switched={...scenario,actors:[...scenario.actors,{id:'b',characterId:1}],
      actions:[...scenario.actions,{id:'switch',type:'switch',actorId:'a',targetActorId:'b',startMs:300,sourceSequencePath:[3]}]};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      skillIndexEvents:[event(101010113,100,1),event(101010140,100,2)]};
    const result=createCnCombatTimelineAdapter({scenario:switched,contract});
    const at=(skillId,timeMs,path)=>result.skillIndices.resolve({actorId:'a',skillId,timeMs,sourceSequencePath:path});
    expect(at(10101010,299,[9])).toBe(1);
    expect(at(10101010,300,[2])).toBe(1);expect(at(10101010,300,[4])).toBe(0);
    expect(at(10101001,400,[4])).toBe(1);
    const skipped=createCnCombatTimelineAdapter({scenario:switched,contract,actionExecutionPlan:{actions:[{actionId:'switch',execute:false}]}});
    expect(skipped.skillIndices.resolve({actorId:'a',skillId:10101010,timeMs:400,sourceSequencePath:[4]})).toBe(1);
  });
});
