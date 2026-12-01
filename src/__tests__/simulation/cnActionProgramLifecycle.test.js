import {describe,it,expect} from 'vitest';
import catalog from '../../../fixtures/client-intake/cn-xiaoyu-burst-heavy-program-2160028.json';
import heavy from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
import emitter from '../../../fixtures/client-intake/cn-xiaoyu-a3-emitter-program-2160028.json';
import {createCnActionProgramLifecycle,compileCnActionFrameClock,compileCnV2ProgramRuns,createCnFeedbackProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';

describe('CN selected action program lifecycle',()=>{
  it('isolates caller definitions while keeping operation state separate from read-only instruction snapshots',()=>{
    const program={instructions:[{ordinal:0,startFrame:0,endFrame:2,sourceKey:'definition|0',opcode:'unhandled',
      behaviorType:'ConfigFxBehaviorData',fields:{timelineGroupIndex:0,nested:{value:4}}}]};
    const player=createCnActionProgramLifecycle({program,selectedOrdinals:[0]});
    program.instructions[0].fields.nested.value=99;
    const first=player.beginFrame(0);
    expect(first.updates[0].instruction.fields.nested.value).toBe(4);
    expect(()=>{first.updates[0].instruction.fields.nested.value=7;}).toThrow(TypeError);
    first.updates[0].phase='external-note';player.endFrame();
    const second=player.beginFrame(1);
    expect(second.updates[0].phase).toBe('update');expect(second.updates[0].instruction.fields.nested.value).toBe(4);
  });
  it('emits A3 source birth request once at frame 18 without inventing a bone pose',()=>{
    const program=emitter.programs[0],instruction=program.instructions.find(i=>i.opcode==='spawn-bullets');
    const frames=Array.from({length:20},(_,frameIndex)=>({frameIndex,timeMs:frameIndex*20,battleTimeSeconds:frameIndex*.02,
      sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}));
    const run={program,selectedOrdinals:[instruction.ordinal],actorId:'a',actionId:'a3',skillId:10101003,
      scenePolicy:'stationary-single-target-assumed-hit',frames};
    const result=compileCnV2ProgramRuns([run]);
    expect(result.spawns).toHaveLength(1);
    expect(result.spawns[0]).toMatchObject({bulletId:101010003,frameIndex:18,requestTimeMs:360,
      birthTimePending:true,poseBindingPending:true,shooter:{boneNameVS:{value:'LeftHandWeapon'}}});
    expect(result.unhandled).toHaveLength(0);
    frames[18].executionAllowed=false;expect(compileCnV2ProgramRuns([run]).spawns).toHaveLength(0);
  });
  it('retains live actor and enemy freeze across an explicitly interrupted successor',()=>{
    const instruction=heavy.instruction;
    const config={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
      objects:heavy.objects,enemyId:'e',entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
        enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
    const sample={timeMs:0,battleTimeSeconds:0,sourceSequencePath:[0],fixedDeltaSeconds:1/60,executionAllowed:true};
    const ticks=Array.from({length:37},(_,i)=>({timeMs:(i+1)*20,battleTimeSeconds:(i+1)*.02,sourceSequencePath:[i+1],
      deltaSeconds:.02,fixedDeltaSeconds:1/60,executionAllowed:true,globalScale:1,
      globalDeltaSeconds:.02,localDeltaSeconds:.02,maxFixedUpdateFrame:1}));
    const head={program:{controlId:10101010,formIndex:0,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],
      actorId:'a',actionId:'first',skillId:10101010,scenePolicy:'stationary-single-target-assumed-hit',
      initialOwnClockByOrdinal:{[instruction.ordinal]:-1},interruptAtEnd:true,
      clock:{initialFrame:{...sample,frameIndex:0},remainderSeconds:0,ticks,freezeFeedback:config}};
    const first=compileCnV2ProgramRuns([head]);
    expect(first.freezeRequests).toHaveLength(2);
    const session=createCnFeedbackProgramSession(head),parts=[session.drain()];
    for(const tick of ticks.slice(0,20))parts.push(session.advance(tick));
    expect(session.snapshot()).toMatchObject({lastTime:400,closed:false});
    expect(()=>session.advance(ticks[19])).toThrow('duplicate clock position');
    // The second batch resumes the same freeze and fractional frame state.
    for(const tick of ticks.slice(20))parts.push(session.advance(tick));
    const stepped=session.finish();
    for(const key of ['events','receipts','journal','freezeRequests','spawns']) {
      expect(stepped[key]).toEqual(first[key]);
      expect(parts.flatMap(p=>p[key])).toEqual(stepped[key]);
    }
    expect(stepped.clockJournal).toEqual(first.clocks[0].journal);
    expect(session.finish()).toBe(stepped);
    expect(session.drain().events).toEqual([]);
    expect(()=>session.advance(ticks.at(-1))).toThrow('stopped');
    const cut=createCnFeedbackProgramSession(head);cut.advance(ticks[0]);
    const ended=cut.finish();
    expect(cut.snapshot()).toMatchObject({lastTime:20,closed:true});
    expect(ended.unhandled.every(e=>e.timeMs<=20)).toBe(true);
    const end=ticks.at(-1);
    const tail={...head,actionId:'next',program:{...head.program,instructions:[]},selectedOrdinals:[],
      clock:{...head.clock,initialFrame:{...sample,timeMs:end.timeMs,battleTimeSeconds:end.battleTimeSeconds,frameIndex:0},
        ticks:ticks.slice(0,2).map((t,i)=>({...t,timeMs:end.timeMs+(i+1)*20,battleTimeSeconds:end.battleTimeSeconds+(i+1)*.02}))}};
    const chained=compileCnV2ProgramRuns([head,tail]),isolated=compileCnV2ProgramRuns([tail]);
    expect(chained.clocks[1].journal[0].freezeTicks).toHaveLength(2);
    expect(chained.clocks[1].finalFrame).toBeLessThan(isolated.clocks[0].finalFrame);
    expect(()=>compileCnV2ProgramRuns([{...head,interruptAtEnd:false},tail])).toThrow('explicit interruption');
    const gap=structuredClone(tail);gap.clock.initialFrame.timeMs++;
    expect(()=>compileCnV2ProgramRuns([head,gap])).toThrow('live freeze gap');
    const bypass=structuredClone(tail);delete bypass.clock.freezeFeedback;
    expect(()=>compileCnV2ProgramRuns([head,bypass])).toThrow('cannot bypass');
  });
  it('generates ordered frames from native budgets, retaining paused ticks and fractional remainder',()=>{
    const initialFrame={frameIndex:0,timeMs:0,battleTimeSeconds:0,sourceSequencePath:[0],fixedDeltaSeconds:1/60,executionAllowed:true};
    const tick={timeMs:20,battleTimeSeconds:.02,sourceSequencePath:[1],fixedDeltaSeconds:1/60,
      executionAllowed:true,deltaSeconds:.02,entityScale:1};
    const result=compileCnActionFrameClock({initialFrame,remainderSeconds:0,ticks:[
      tick,{...tick,timeMs:40,battleTimeSeconds:.04,sourceSequencePath:[2],entityScale:0},
      {...tick,timeMs:80,battleTimeSeconds:.08,sourceSequencePath:[3],deltaSeconds:.04}]});
    expect(result.frames.map(f=>f.frameIndex)).toEqual([0,1,2,3]);
    expect(result.journal[1].steps).toBe(0);
    expect(result.frames.slice(-2).map(f=>f.sourceSequencePath)).toEqual([[3,0],[3,1]]);
    expect(result.remainderSeconds).toBeGreaterThan(0);
    expect(()=>compileCnActionFrameClock({initialFrame,remainderSeconds:0,ticks:[{...tick,frameIndex:1}]})).toThrow('manual frame');
  });
  const program=catalog.programs[0];
  const selectedOrdinals=program.instructions.map(i=>i.ordinal);
  it('emits all five real burst windows and ends V2 before the terminal post-frame update',()=>{
    const player=createCnActionProgramLifecycle({program,selectedOrdinals});
    const starts=[],ends=[];
    for(let frame=0;frame<=47;frame++) {
      const phase=player.beginFrame(frame);
      starts.push(...phase.starts.filter(o=>o.instruction.opcode==='inject-window'));
      const ended=player.endFrame();
      for(const op of ended) expect(phase.updates.some(u=>u.ordinal===op.ordinal)).toBe(!op.beforePostUpdate);
      ends.push(...ended.filter(o=>o.instruction.opcode==='inject-window'));
    }
    expect(starts.map(o=>o.frameIndex)).toEqual([20,31,36,41,46]);
    expect(ends.map(o=>o.frameIndex)).toEqual([21,32,37,42,47]);
    expect(player.snapshot().pendingLateUpdate).toBe(false);
  });
  it('keeps the native explicit one-shot update for a zero-length post-frame behavior',()=>{
    const instruction={ordinal:0,startFrame:0,endFrame:0,sourceKey:'zero|0',opcode:'inject-window',behaviorType:'ConfigInjectToTargetBehaviorV2Data'};
    const player=createCnActionProgramLifecycle({program:{instructions:[instruction]},selectedOrdinals:[0]});
    expect(player.beginFrame(0).updates).toHaveLength(1);
    expect(player.endFrame()).toHaveLength(1);
    expect(player.beginFrame(1).updates).toEqual([]);player.endFrame();
  });
  it('interrupts active behaviors once without starting future windows',()=>{
    const player=createCnActionProgramLifecycle({program,selectedOrdinals});
    for(let f=0;f<20;f++) {player.beginFrame(f);player.endFrame();}
    const phase=player.beginFrame(20);
    const stopped=player.interrupt();
    expect(stopped.map(o=>o.ordinal)).toEqual(phase.updates.map(o=>o.ordinal));
    expect(stopped.every(o=>o.reason==='interrupted')).toBe(true);
    expect(player.interrupt()).toEqual([]);
    expect(()=>player.beginFrame(21)).toThrow('sequentially');
    expect(player.snapshot()).toMatchObject({stopped:true,activeOrdinals:[],remainingStarts:0});
  });
  it('requires explicit source selection and complete frame phases',()=>{
    expect(()=>createCnActionProgramLifecycle({program})).toThrow('selected');
    expect(()=>createCnActionProgramLifecycle({program,selectedOrdinals:[99999]})).toThrow('selection');
    const player=createCnActionProgramLifecycle({program,selectedOrdinals});
    expect(()=>player.beginFrame(1)).toThrow('sequentially');
    player.beginFrame(0);
    expect(()=>player.beginFrame(1)).toThrow('LateUpdate');
    player.endFrame();
    expect(()=>player.endFrame()).toThrow('no open frame');
  });
});
