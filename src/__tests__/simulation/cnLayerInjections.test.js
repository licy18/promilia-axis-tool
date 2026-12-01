import {describe,it,expect} from 'vitest';
import fixture from '../../../fixtures/client-intake/cn-xiaoyu-layer-injections-2160028.json';
import actionFixture from '../../../fixtures/client-intake/cn-xiaoyu-heavy-action-layers-2160028.json';
import fullCounter from '../../../fixtures/client-intake/cn-xiaoyu-full-counter-condition-2160028.json';
import burstProgram from '../../../fixtures/client-intake/cn-xiaoyu-burst-heavy-program-2160028.json';
import dispelSource from '../../../fixtures/client-intake/cn-xiaoyu-counter-dispel-2160028.json';
import ownStart from '../../../fixtures/client-intake/cn-xiaoyu-burst-own-start-2160028.json';
import listenerProgram from '../../../fixtures/client-intake/cn-xiaoyu-heavy-listener-program-2160028.json';
import eSource from '../../../fixtures/client-intake/cn-xiaoyu-e-source-2160028.json';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const scenario={time:{durationMs:5000},enemy:{id:'e'},actors:[{id:'a',characterId:101010}],
  actions:[{id:'heavy',actorId:'a',type:'skill',startMs:0}]};
const object=id=>fixture.objects.find(o=>o.data.fields.elementConfigId===id);
const event=(id,index,grade)=>({id:`${id}-${index}`,build:'2160028',actorId:'a',actionId:'heavy',
  timeMs:100+index*100,sourceSequencePath:[index,id],element:object(id),targets:[object(101010115)],
  formulas:fixture.formulas,selfHeroGrade:grade,randomSample:5000});
const run=(events,actionExecutionPlan)=>createCnCombatTimelineAdapter({scenario,actionExecutionPlan,
  contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],layerInjections:events}});
const stacks=(result,time=4999,path)=>resolveActiveEffectsAt(result.effectTimeline,time,
  {targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:path}).reduce((n,e)=>n+e.stacks,0);

describe('current Xiaoyu heavy layer injections in shared timeline',()=>{
  it('routes an admitted source Buff acquisition into an active native counter listener',()=>{
    const marker=eSource.objects.find(o=>o.data.fields.elementConfigId===510010);
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],automaticBuffLifecycles:true,
      layerInjections:Array.from({length:20},(_,i)=>({...event(101010189,i,0),timeMs:i===19?1950:100+i*80})),
      actionLayerBindings:{catalog:{...listenerProgram,programs:[listenerProgram.programs[0],eSource.catalog.programs[0]]},objects:[fullCounter.trigger,marker],formulas:[],
        receipts:[{id:'marker',actorId:'a',actionId:'heavy',controlId:10101012,formIndex:0,ordinal:24,frameIndex:46,timeMs:1980,sourceSequencePath:[50],ownInjectionAdmitted:true}]},
      actionProgramRuns:[{program:listenerProgram.programs[0],selectedOrdinals:[21],actorId:'a',actionId:'heavy',skillId:10101010,
        scenePolicy:'stationary-single-target-assumed-hit',frames:Array.from({length:6},(_,frameIndex)=>({frameIndex,timeMs:1900+frameIndex*20,
          battleTimeSeconds:1.9+frameIndex*.02,sourceSequencePath:[30,frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))}],
      counterTriggers:{listenerSource:'action-own-receipts',eventSource:'supported-own-acquisitions',cooldownInitialization:'native-reset',
        ownedSkillControlsByActor:{a:{10101010:10101010}},objects:[object(101010115)],formulas:[fullCounter.program],catalog:burstProgram}};
    const result=createCnCombatTimelineAdapter({scenario,contract});
    expect(result.counterTriggers.journal.map(j=>[j.timeMs,j.triggered])).toEqual([[1900,false],[1980,true]]);
    expect(result.layerInjections.sourceBuffAcquisitions).toMatchObject([{eventType:10,acquiredElementId:510010}]);
    expect(result.counterTriggers.pendingExecutions).toMatchObject([{skillId:10101010,startMs:1980}]);
    const skipped=createCnCombatTimelineAdapter({scenario,contract,actionExecutionPlan:{actions:[{actionId:'heavy',execute:false}]}});
    expect(skipped.layerInjections.sourceBuffCommands).toEqual([]);
    expect(skipped.layerInjections.sourceBuffAcquisitions).toEqual([]);
    expect(skipped.layerInjections.unhandledActionEffects).toEqual([]);
    expect(skipped.counterTriggers.pendingExecutions).toEqual([]);
    expect(skipped.programRuns.receipts).toEqual([]);
    expect(skipped.programRuns.skippedSourceInputs.runs).toHaveLength(1);
    expect(skipped.programRuns.skippedSourceInputs.ownReceipts).toHaveLength(1);
  });
  it('creates source-duration listeners from real heavy own receipts and ignores events outside them',()=>{
    const program=listenerProgram.programs[0];
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      actionLayerBindings:{catalog:listenerProgram,objects:[fullCounter.trigger],formulas:[]},
      actionProgramRuns:[{program,selectedOrdinals:[21,22],actorId:'a',actionId:'heavy',skillId:10101010,
        scenePolicy:'stationary-single-target-assumed-hit',frames:Array.from({length:75},(_,frameIndex)=>({frameIndex,timeMs:frameIndex*20,
          battleTimeSeconds:frameIndex*.02,sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))}],
      counterTriggers:{listenerSource:'action-own-receipts',lastTriggerTimeSecondsByActor:{a:-1},ownedSkillControlsByActor:{a:{10101010:10101010}},
        objects:[object(101010115)],formulas:[fullCounter.program],catalog:burstProgram,
        events:[10,100,1461,1560].map((timeMs,i)=>({id:`acquire-${i}`,actorId:'a',actionId:'heavy',eventType:10,
          timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[99,i]}))}};
    const result=createCnCombatTimelineAdapter({scenario,contract});
    expect(result.counterTriggers.listeners.map(l=>[l.startMs,l.endMs])).toEqual([[0,100],[1460,1560]]);
    expect(result.counterTriggers.journal.filter(j=>j.reason==='condition').map(j=>j.timeMs)).toEqual([10,1461]);
    expect(result.counterTriggers.journal.filter(j=>j.reason==='outside-listener-window').map(j=>j.timeMs)).toEqual([100,1560]);
    expect(result.layerInjections.unhandledActionEffects).toHaveLength(0);
    const reset=structuredClone(contract);
    delete reset.counterTriggers.lastTriggerTimeSecondsByActor;
    reset.counterTriggers.cooldownInitialization='native-reset';
    const resetRun=createCnCombatTimelineAdapter({scenario,contract:reset});
    expect(resetRun.counterTriggers.listeners.every(l=>l.lastTriggerTimeSeconds===-1&&l.cooldownInitialization==='native-reset')).toBe(true);
    expect(resetRun.counterTriggers.journal.filter(j=>j.reason==='condition')).toHaveLength(2);
    const acquired=structuredClone(reset);
    delete acquired.counterTriggers.events;
    acquired.counterTriggers.eventSource='listener-acquisition';
    acquired.layerInjections=Array.from({length:20},(_,i)=>({...event(101010189,i,0),timeMs:100+i*60}));
    const selfRun=createCnCombatTimelineAdapter({scenario,contract:acquired}).counterTriggers;
    expect(selfRun.events.map(e=>[e.eventType,e.timeMs])).toEqual([[10,0],[10,1460]]);
    expect(selfRun.journal.map(j=>j.triggered)).toEqual([false,true]);
    expect(selfRun.pendingExecutions).toMatchObject([{skillId:10101010,formIndex:2,startMs:1460}]);
    acquired.counterTriggers.events=[];
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:acquired})).toThrow('mix manual events');
    reset.counterTriggers.lastTriggerTimeSecondsByActor={a:0};
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:reset})).toThrow('mix manual initial');
    const mixed=structuredClone(contract);mixed.counterTriggers.listeners=[];
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:mixed})).toThrow('mix manual lifecycle');
  });
  it('compiles source trigger events against live counters and exposes the required derived cast',()=>{
    const counterTriggers={objects:[object(101010115)],formulas:[fullCounter.program],catalog:burstProgram,
      listeners:[{id:'heavy-listener',element:fullCounter.trigger,actorId:'a',startMs:0,endMs:5000,lastTriggerTimeSeconds:0,
        ownedSkillControls:{10101010:10101010}}],
      events:[{id:'full',listenerId:'heavy-listener',actorId:'a',eventType:10,timeMs:2000,battleTimeSeconds:2,sourceSequencePath:[20]},
        {id:'not-full',listenerId:'heavy-listener',actorId:'a',eventType:10,timeMs:1900,battleTimeSeconds:1.9,sourceSequencePath:[19]}]};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      layerInjections:Array.from({length:20},(_,i)=>event(101010189,i,0)),counterTriggers};
    const result=createCnCombatTimelineAdapter({scenario,contract}).counterTriggers;
    expect(result.journal.map(j=>j.triggered)).toEqual([false,true]);
    expect(result.requests.map(r=>r.kind)).toEqual(['inject-element','cast-skill']);
    expect(result.pendingExecutions).toMatchObject([{skillId:10101010,formIndex:2,startMs:2000,executionPending:true}]);
    const executing=structuredClone(contract);
    executing.counterTriggers.executeIndexDispel=true;
    executing.counterTriggers.objects.push(...fullCounter.dispelObjects);
    executing.counterTriggers.events.forEach(e=>{e.actionId='heavy';});
    const switchSource=fullCounter.dispelObjects.find(o=>o.data.fields.elementConfigId===101010113);
    executing.skillIndexEvents=[{id:'right-slide',build:'2160028',actorId:'a',actionId:'heavy',timeMs:100,
      sourceSequencePath:[0],operation:'apply',admitted:true,skillAvailable:true,element:switchSource}];
    const applied=createCnCombatTimelineAdapter({scenario,contract:executing});
    expect(applied.skillIndices.resolve({actorId:'a',skillId:10101010,timeMs:1999,sourceSequencePath:[99]})).toBe(1);
    expect(applied.skillIndices.resolve({actorId:'a',skillId:10101010,timeMs:2000,sourceSequencePath:[20,1]})).toBe(0);
    expect(applied.counterTriggers.requests[0].executionStatus).toBe('applied-index-dispel');
    expect(applied.counterTriggers.pendingExecutions[0].formIndex).toBe(2);
    const shortLived=structuredClone(executing);
    shortLived.counterTriggers.objects.find(o=>o.data.fields.elementConfigId===101010114).data.fields.formulaParams.fields.formulaParamValues[0]=1;
    // Formula 2 controls lifetime, not the number of layers removed by this
    // immediate sweep. A shorter lifetime still clears the one-layer switch.
    expect(createCnCombatTimelineAdapter({scenario,contract:shortLived}).skillIndices
      .resolve({actorId:'a',skillId:10101010,timeMs:2000,sourceSequencePath:[20,1]})).toBe(0);
    const wrong=structuredClone(executing);
    wrong.counterTriggers.objects.find(o=>o.data.fields.elementConfigId===101010114).data.fields.immuneLayerType.rawValue=2;
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:wrong})).toThrow('all-layer source');
    const invalid=structuredClone(contract);
    invalid.counterTriggers.events.push({...counterTriggers.events[0],id:'later',timeMs:2600,battleTimeSeconds:2.6});
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:invalid})).toThrow('pending cast execution');
    const missing=structuredClone(contract);missing.counterTriggers.listeners[0].ownedSkillControls={};
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:missing})).toThrow('owned skill');
  });
  it('automatically dispels counter at burst own-injection Start, without repeating on Update',()=>{
    const program=ownStart.catalog.programs[0],instruction=program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010117));
    expect(instruction.startFrame).toBe(0);
    const frames=[0,1].map(frameIndex=>({frameIndex,timeMs:250+frameIndex*20,battleTimeSeconds:.25+frameIndex*.02,
      sourceSequencePath:[5+frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}));
    const result=createCnCombatTimelineAdapter({scenario:{...scenario,actors:[{id:'a',characterId:101010}]},contract:{
      rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      layerInjections:[event(101010189,0,0)],actionLayerBindings:{...ownStart,formulas:[],gradeByActor:{a:0},randomSamples:{}},
      actionProgramRuns:[{program,selectedOrdinals:[instruction.ordinal],actorId:'a',actionId:'heavy',skillId:10101010,
        scenePolicy:'stationary-single-target-assumed-hit',frames}]}});
    expect(stacks(result,250,[4])).toBe(5);expect(stacks(result,250,[6])).toBe(0);
    expect(result.counterDispels.journal).toHaveLength(1);
    expect(result.programRuns.receipts).toHaveLength(1);
    expect(result.programRuns.unhandled).toHaveLength(0);
    expect(result.counterDispels.unhandled).toHaveLength(0);
  });
  it('dispels existing counter layers in source order without immunizing subsequent gains',()=>{
    const dispel={id:'burst-clear',build:'2160028',actorId:'a',actionId:'heavy',timeMs:250,sourceSequencePath:[5],admitted:true,
      element:dispelSource.objects.find(o=>o.data.fields.elementConfigId===101010117),targets:dispelSource.objects.filter(o=>o.data.fields.elementConfigId!==101010117)};
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      layerInjections:[event(101010189,0,0),event(101010189,1,0),event(101010189,2,0)],counterDispels:[dispel]}});
    expect(stacks(result,250,[4])).toBe(10);
    expect(stacks(result,250,[6])).toBe(0);
    expect(stacks(result,400,[8])).toBe(5);
    expect(result.counterDispels.unhandled).toHaveLength(0); // 101010113 reset is routed to the skill-index executor.
    const invalid=structuredClone(dispel);invalid.element.data.fields.immuneType.rawValue=0;
    expect(()=>createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],
      counterDispels:[invalid]}})).toThrow('all-layer source');
  });
  it('keeps V2 target cooldown separate from the own phase',()=>{
    const base=run([]),instruction=actionFixture.catalog.programs[0].instructions[0];
    const step=base.createSingleTargetInjection({instruction,actorId:'a',actionId:'heavy',controlId:10101010,formIndex:0,
      lastInjectTimeSeconds:-1});
    const first=step({id:'frame43',frameIndex:43,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,
      reachedOwnPhase:true,targetEligible:true});
    const second=step({id:'frame44',frameIndex:44,timeMs:117,sourceSequencePath:[1],fixedDeltaSeconds:1/60,
      reachedOwnPhase:true,targetEligible:true});
    expect(first.targetAdmitted).toBe(true);
    expect(first.targetElements.map(e=>e.elementId)).toEqual([101010004,101010137,101010168]);
    expect(second.targetAdmitted).toBe(false);
    expect(second.targetElapsedSeconds).toBe(Math.fround(1/60));
    expect(first.ownReceipts).toHaveLength(1);expect(second.ownReceipts).toHaveLength(1);
  });
  it('does not inject self effects or advance the own timer with an empty candidate list',()=>{
    const instruction=actionFixture.catalog.programs[0].instructions[0];
    const step=run([]).createSingleTargetInjection({instruction,actorId:'a',actionId:'heavy',controlId:10101010,formIndex:0,lastInjectTimeSeconds:-1});
    const first=step({id:'miss',frameIndex:43,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,reachedOwnPhase:true,targetEligible:false});
    expect(first).toMatchObject({targetAdmitted:false,ownPhaseReached:false,ownReceipts:[],lastOwnInjectTimeSeconds:-1});
    const second=step({id:'arrived',frameIndex:44,timeMs:117,sourceSequencePath:[1],fixedDeltaSeconds:1/60,reachedOwnPhase:true,targetEligible:true});
    expect(second.targetAdmitted).toBe(true);expect(second.ownReceipts).toHaveLength(1);
  });
  it('converts own interval milliseconds separately and admits its first negative-clock phase',()=>{
    const instruction=structuredClone(actionFixture.catalog.programs[0].instructions[0]);
    instruction.fields.toOwnInterval=1000;
    const own=run([]).createOwnInjectionPhase({instruction,actorId:'a',actionId:'heavy',controlId:10101010,formIndex:0,
      lastInjectTimeSeconds:-1});
    const input={frameIndex:43,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,reachedOwnPhase:true};
    expect(own({...input,id:'one'}).receipts).toHaveLength(1);
    expect(own({...input,id:'two',frameIndex:44}).receipts).toHaveLength(0);
  });
  it('generates V2 own receipts per admitted phase rather than imposing a lifetime cap',()=>{
    const base=run([]),instruction=actionFixture.catalog.programs[0].instructions[0];
    const own=base.createOwnInjectionPhase({instruction,actorId:'a',actionId:'heavy',controlId:10101010,formIndex:0,
      lastInjectTimeSeconds:-1});
    const update={id:'first',frameIndex:43,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,reachedOwnPhase:true};
    const a=own(update),b=own({...update,id:'next',frameIndex:44,timeMs:120,sourceSequencePath:[1]});
    expect(a.receipts).toHaveLength(1);expect(b.receipts).toHaveLength(1);
    const binding={...actionFixture,formulas:fixture.formulas,gradeByActor:{a:1},receipts:[...a.receipts,...b.receipts],
      randomSamples:{'first:own:0':{0:5000,1:5000},'next:own:0':{0:5000,1:5000}}};
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',
      shieldPolicy:'none',packets:[],actionLayerBindings:binding}});
    expect(stacks(result)).toBe(16);
    expect(()=>own(update)).toThrow('unique ordered');
  });
  it('does not spend the V2 own clock before reaching that execution phase',()=>{
    const base=run([]),instruction=actionFixture.catalog.programs[0].instructions[0];
    const own=base.createOwnInjectionPhase({instruction,actorId:'a',actionId:'heavy',controlId:10101010,formIndex:0,
      lastInjectTimeSeconds:-1});
    expect(own({id:'skipped',frameIndex:43,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,reachedOwnPhase:false}))
      .toEqual({receipts:[],lastInjectTimeSeconds:-1});
  });
  it('emits ordered full-counter requests only for admitted AfterGetElement events',()=>{
    const result=run(Array.from({length:20},(_,i)=>event(101010189,i,0)));
    const trigger=result.createCounterTrigger({element:fullCounter.trigger,actorId:'a',startMs:1900,endMs:2600,
      lastTriggerTimeSeconds:0,formulas:[fullCounter.program],objects:[object(101010115)]});
    const e={actorId:'a',eventType:10,timeMs:2000,battleTimeSeconds:2,sourceSequencePath:[19,101010189,1]};
    expect(trigger({...e,eventType:9})).toMatchObject({triggered:false,reason:'listener-or-event'});
    const first=trigger(e);
    expect(first.triggered).toBe(true);
    expect(first.requests.map(r=>r.kind)).toEqual(['inject-element','cast-skill']);
    expect(first.requests[0].fields.targetElementUID.assetPath).toContain('101010114');
    expect(first.requests[1].fields).toMatchObject({param1:10101010,param3:2});
    const binding={request:first.requests[1],catalog:burstProgram,ownedSkillControls:{10101010:10101010}};
    const selected=result.resolveTriggeredProgram(binding);
    expect(selected).toMatchObject({skillId:10101010,formIndex:2,startMs:2000,executionPending:true});
    expect(selected.program.instructions.filter(i=>i.opcode==='inject-window').map(i=>i.startFrame)).toEqual([20,31,36,41,46]);
    selected.program.instructions.length=0;
    expect(result.resolveTriggeredProgram(binding).program.instructions).toHaveLength(29);
    const running=result.startTriggeredProgram({...binding,selectedOrdinals:burstProgram.programs[0].instructions.map(i=>i.ordinal)});
    expect(running.lifecycle.beginFrame(0).starts.length).toBeGreaterThan(0);
    running.lifecycle.endFrame();
    expect(running.lifecycle.snapshot().frameIndex).toBe(0);
    expect(()=>result.resolveTriggeredProgram({...binding,ownedSkillControls:{}})).toThrow('owned skill');
    expect(()=>result.resolveTriggeredProgram({...binding,catalog:{...burstProgram,programs:[]}})).toThrow('form missing');
    expect(trigger({...e,timeMs:2499,battleTimeSeconds:2.499})).toMatchObject({triggered:false,reason:'cooldown'});
    expect(trigger({...e,timeMs:2500,battleTimeSeconds:2.5}).triggered).toBe(true);
    expect(trigger({...e,timeMs:2600,battleTimeSeconds:2.6})).toMatchObject({triggered:false,reason:'listener-or-event'});
    expect(()=>trigger(e)).toThrow('regressed');
  });
  it('evaluates the real full-counter formula against same-frame live stacks',()=>{
    const result=run(Array.from({length:20},(_,i)=>event(101010189,i,0)));
    const input={actorId:'a',timeMs:2000,sourceSequencePath:[19,101010189,0],
      program:fullCounter.program,parameters:fullCounter.trigger.data.fields.formulaParams.fields.formulaParamValues,
      objects:[object(101010115)]};
    const before=result.evaluateCounterCondition(input);
    expect(before).toMatchObject({value:0,passed:false,queries:[{elementId:101010115,count:95}]});
    const after=result.evaluateCounterCondition({...input,sourceSequencePath:[19,101010189,1]});
    expect(after).toMatchObject({value:10000,passed:true,queries:[{elementId:101010115,count:100}]});
    expect(()=>result.evaluateCounterCondition({...input,objects:[]})).toThrow('missing or ambiguous');
    expect(()=>result.evaluateCounterCondition({...input,objects:[object(101010115),object(101010115)]})).toThrow('ambiguous');
    expect(()=>result.evaluateCounterCondition({...input,actorId:'other'})).toThrow('actor');
  });
  const actionBinding=()=>({...actionFixture,formulas:fixture.formulas,gradeByActor:{a:1},
    receipts:actionFixture.catalog.programs[0].instructions.map((i,n)=>({id:`contact${n}`,actorId:'a',actionId:'heavy',
      controlId:10101010,formIndex:0,ordinal:i.ordinal,frameIndex:i.startFrame,timeMs:100+n*100,
      sourceSequencePath:[n],ownInjectionAdmitted:true})),
    randomSamples:Object.fromEntries(Array.from({length:5},(_,n)=>[`contact${n}`,{0:5000,1:5000}]))});
  it('derives all ten heavy layer events from actual form instructions without hand-authored resource events',()=>{
    const result=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',
      shieldPolicy:'none',packets:[],actionLayerBindings:actionBinding()}});
    expect(stacks(result)).toBe(40);
    expect(result.layerInjections.journal).toHaveLength(10);
    // 510009 is not a LayerControl effect and must remain visible to the other handlers.
    expect(result.layerInjections.unhandledActionEffects).toHaveLength(1);
  });
  it('uses own-injection admission and rejects a wrong form, frame or owner',()=>{
    const b=actionBinding();b.receipts[0].ownInjectionAdmitted=false;
    expect(bindCnActionLayerInjections({scenario,binding:b}).events).toHaveLength(8);
    b.receipts[0].frameIndex=0;
    expect(()=>bindCnActionLayerInjections({scenario,binding:b})).toThrow('source instruction');
    b.receipts[0].frameIndex=43;b.receipts[0].formIndex=1;
    expect(()=>bindCnActionLayerInjections({scenario,binding:b})).toThrow('source instruction');
    b.receipts[0].formIndex=0;b.receipts[0].actorId='other';
    expect(()=>bindCnActionLayerInjections({scenario,binding:b})).toThrow('owner mismatch');
  });
  it.each([[0,25],[1,40],[6,40]])('five heavy contacts at grade %i accumulate %i layers', (grade,total)=>{
    const events=Array.from({length:5},(_,i)=>[event(101010189,i,grade),event(101010212,i,grade)]).flat();
    const result=run(events);
    expect(stacks(result)).toBe(total);
    expect(result.layerInjections.journal.filter(e=>e.applied)).toHaveLength(grade?10:5);
  });
  it('caps the native counter and respects same-frame source visibility',()=>{
    const result=run(Array.from({length:30},(_,i)=>event(101010189,i,0)));
    expect(stacks(result)).toBe(100);
    expect(stacks(result,100,[0,101010189,0])).toBe(0);
    expect(stacks(result,100,[0,101010189,1])).toBe(5);
  });
  it('does not apply rejected actions or guess cultivation',()=>{
    expect(stacks(run([event(101010189,0,0)],{actions:[{actionId:'heavy',execute:false}]}))).toBe(0);
    expect(()=>run([event(101010212,0,undefined)])).toThrow('self hero grade');
    const e=structuredClone(event(101010189,0,0));e.targets=[];
    expect(()=>run([e])).toThrow('destination source missing');
  });
  it('preserves the native inclusive zero probability boundary',()=>{
    const e=event(101010212,0,0);e.randomSample=0;
    expect(stacks(run([e]))).toBe(3);
    delete e.randomSample;
    expect(()=>run([e])).toThrow('random sample');
  });
});
