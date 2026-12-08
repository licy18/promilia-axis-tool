import {it,expect} from 'vitest';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import abi from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnActionProgramLifecycle,compileCnActionFrameClock} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {compileCnChargingInputRequests,compileCnAutomaticChargingInputs} from '../../simulation/mechanics/cnActionBridges';
import {createBufferedActionInputInstance,dispatchBufferedActionInput} from '../../domain/actionInputSemantics';

function observe(source,controlId,maxFrame,whitelist,formIndex=0){
 const program=source.programs.programs.find(p=>p.controlId===controlId&&p.formIndex===formIndex);
 const player=createCnActionProgramLifecycle({program,selectedOrdinals:program.instructions.map(i=>i.ordinal),
  ...(whitelist==null?{}:{initialTrackGroups:{forbiddenGroupMask:~whitelist,locked:true}})});
 const ops=[];
 const clock=compileCnActionFrameClock({initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,sourceSequencePath:[0],
  fixedDeltaSeconds:1/60,executionAllowed:true},remainderSeconds:0,ticks:Array.from({length:Math.ceil((maxFrame+2)*1000/60/20)},(_,i)=>({
   timeMs:(i+1)*20,battleTimeSeconds:(i+1)*.02,deltaSeconds:.02,fixedDeltaSeconds:1/60,entityScale:1,
   executionAllowed:true,sourceSequencePath:[i+1]}))});
 for(const sample of clock.frames.filter(sample=>sample.frameIndex<=maxFrame)){
  const frame=sample.frameIndex,timeMs=sample.timeMs,stamp=op=>({...op,actionId:'H',formIndex,timeMs,executionAllowed:true,
   sourceSequencePath:[timeMs/20,0,frame,op.beforePostUpdate?0:{start:0,update:1,end:2}[op.phase],op.ordinal]});
  const r=player.beginFrame(frame);ops.push(...r.starts.map(stamp),...r.updates.map(stamp),...player.endFrame().map(stamp));
 }
 return ops;
}
const scenario={time:{durationMs:4000},actions:[{id:'H',actorId:'hero',startMs:0,endMs:4000}]};
const execute=(operations,timeMs,extra={})=>compileCnChargingInputRequests({scenario,operations,
 inputs:[{actionId:'H',timeMs,skillEventType:4,...extra}]});

it('records an actual ignored release after the finite source Charging windows have ended',()=>{
 const id=luluka.roster.sourceSnapshotId,operations=observe(luluka,10800210,350,null);
 const result=compileCnAutomaticChargingInputs({scenario:{...scenario,time:{durationMs:8000},sourceSnapshot:{id}},operations,
  lifecycles:[{actionId:'H',controlId:10800210,formIndex:0,sourceConfiguredStopReached:true,stoppedAtMs:5800,finalFrame:339}],
  programs:luluka.programs.programs,binding:{policy:'source-semantic-charging-reference',sourceSnapshotId:id,inputs:[{actionId:'H',durationMs:5000}]}});
 expect(result.requests).toEqual([]);expect(result.journal).toContainEqual(expect.objectContaining({kind:'charging-input',status:'no-active-source-window',timeMs:5000}));
 expect(result.plans).toEqual([expect.objectContaining({actionId:'H',mode:'explicit-duration',status:'source-release-ignored',
  reason:'no-active-source-window',requestedReleaseMs:5000,inputTimeMs:5000,stoppedAtMs:5800})]);
});

it('keeps an incomplete body or a charging Loop unresolved despite an empty dispatch window',()=>{
 for(const [source,controlId,complete]of[[luluka,10800210,false],[pepe,10100842,true]]){
  const id=source.roster.sourceSnapshotId,result=compileCnAutomaticChargingInputs({
   scenario:{...scenario,time:{durationMs:8000},sourceSnapshot:{id}},operations:[],
   lifecycles:[{actionId:'H',controlId,formIndex:0,sourceConfiguredStopReached:complete,stoppedAtMs:8000,finalFrame:300}],
   programs:source.programs.programs,binding:{policy:'source-semantic-charging-reference',sourceSnapshotId:id,inputs:[{actionId:'H',durationMs:5000}]}});
  expect(result.requests).toEqual([]);expect(result.plans[0].status).toBe('source-release-unresolved');
 }
});

it.each([2,4])('retains actual Abi held body %i instead of automatically taking its empty recovery form',formIndex=>{
 const operations=observe(abi,10700310,240,null,formIndex),id=abi.roster.sourceSnapshotId;
 const run=(durationMs,selectedOperations=operations)=>compileCnAutomaticChargingInputs({scenario:{...scenario,sourceSnapshot:{id}},operations:selectedOperations,
  lifecycles:[{actionId:'H',controlId:10700310,formIndex,sourceConfiguredStopReached:true,stoppedAtMs:4000,finalFrame:239}],
  programs:abi.programs.programs,binding:{policy:'source-semantic-charging-reference',sourceSnapshotId:id,inputs:[{actionId:'H',durationMs}]}});
 expect(run(null)).toMatchObject({requests:[],plans:[{actionId:'H',mode:'automatic-source-hold',status:'source-hold-body'}]});
 // The production bridge receives unhandled operations; already compiled
 // damage windows are absent, and a temporal prefix may not reach them yet.
 expect(run(null,operations.filter(op=>op.instruction.behaviorType==='ConfigEventBridgeBehaviorData')))
  .toMatchObject({requests:[],plans:[{status:'source-hold-body'}]});
 expect(run(0).requests).toEqual([expect.objectContaining({targetSkillId:10700310,targetSkillIndex:3,timeMs:20})]);
});

it.each([0,3,4])('retains the authored final Luluka projectile tier in finite heavy form %i',formIndex=>{
 const id=luluka.roster.sourceSnapshotId;
 const result=compileCnAutomaticChargingInputs({scenario:{...scenario,sourceSnapshot:{id}},operations:[],
  lifecycles:[{actionId:'H',controlId:10800210,formIndex,sourceConfiguredStopReached:true,stoppedAtMs:4000,finalFrame:239}],
  programs:luluka.programs.programs,binding:{policy:'source-semantic-charging-reference',sourceSnapshotId:id,inputs:[{actionId:'H',durationMs:null}]}});
 expect(result).toMatchObject({requests:[],plans:[{mode:'automatic-source-hold',status:'source-hold-body'}]});
});

it('buffers a frame-zero Charging event until >0 while leaving ordinary equality semantics unchanged',()=>{
 const make=charging=>createBufferedActionInputInstance({instanceId:'x',startFrame:0,bufferUntilFrame:0,initialReady:false,
  consumeAttackPreInputOnUpdate:false,...(charging?{updateAfterThreshold:true,allowFrameRewind:true}:{})}).instance;
 const released=dispatchBufferedActionInput(make(true),{instanceId:'x',kind:'input'});
 expect(released.executionFrame).toBeNull();
 expect(dispatchBufferedActionInput(released.instance,{instanceId:'x',kind:'update',frame:0}).executionFrame).toBeNull();
 expect(dispatchBufferedActionInput(released.instance,{instanceId:'x',kind:'update',frame:1}).executionFrame).toBe(1);
 const ordinary=dispatchBufferedActionInput(make(false),{instanceId:'x',kind:'input'});
 expect(dispatchBufferedActionInput(ordinary.instance,{instanceId:'x',kind:'update',frame:0}).executionFrame).toBe(0);
 const later=dispatchBufferedActionInput(make(true),{instanceId:'x',kind:'update',frame:90});
 expect(dispatchBufferedActionInput(later.instance,{instanceId:'x',kind:'update',frame:60}).status).toBe('resolved');
 expect(dispatchBufferedActionInput(make(false),{instanceId:'x',kind:'update',frame:1}).instance.buffer).not.toHaveProperty('allowFrameRewind');
});

it('routes actual Pepe short/full windows and defers the equality boundary rather than inventing a hit',()=>{
 const ops=observe(pepe,10100842,120);
 expect(execute(ops,0).requests).toEqual([expect.objectContaining({targetSkillId:10100801,frameIndex:1,timeMs:20,requestKind:'charging-release-skill'})]);
 const buffered=execute(ops,0).requests[0];
 expect(buffered.chargingInputTimeMs).toBe(0);expect(buffered.chargingInputSourceSequencePath[0]).toBe(0);
 expect(buffered.sourceSequencePath[0]).toBe(1);
 expect(execute(ops,480).requests).toEqual([expect.objectContaining({targetSkillId:10100801,frameIndex:28,timeMs:480})]);
 expect(execute(ops,500).requests).toEqual([expect.objectContaining({targetSkillId:10100801,frameIndex:29,timeMs:500})]);
 expect(execute(ops,520).requests).toEqual([expect.objectContaining({targetSkillId:10100843,timeMs:520,lockSkillCast:false})]);
 expect(execute(ops,2040).requests).toEqual([]);
});

it('uses current Miti P1 group data and native registration order across overlapping charge tiers',()=>{
 const whitelist=miti.objects.find(o=>o.data.fields.elementConfigId===108003166).data.fields.whitelistTrackGroups;
 const ops=observe(miti,10800310,90,whitelist);
 const overlap=execute(ops,1000).requests;
 expect(overlap).toEqual([expect.objectContaining({targetSkillId:10800341,targetSkillIndex:0})]);
 expect(overlap[0].frameIndex).toBeGreaterThanOrEqual(52);expect(overlap[0].frameIndex).toBeLessThan(67);
 expect(execute(ops,1140).requests).toEqual([expect.objectContaining({targetSkillId:10800342,targetSkillIndex:0,frameIndex:68})]);
 const groupZero=observe(miti,10800310,50,1);
 expect(execute(groupZero,200).requests).toEqual([expect.objectContaining({targetSkillId:10800310,targetSkillIndex:1})]);
 expect(()=>execute(ops,1000,{ordinal:8})).toThrow('不允许手选');
});

it('rewinds the actual source Loop before its configured stop without restarting retained long behaviors',()=>{
 const program=structuredClone(pepe.programs.programs.find(p=>p.controlId===10100842&&p.formIndex===0));
 program.instructions.find(i=>i.behaviorType==='ConfigLoopBehaviorData').fields.loopParam=2;
 const player=createCnActionProgramLifecycle({program,selectedOrdinals:program.instructions.map(i=>i.ordinal),
  loopPolicy:'source-charging-count-loop-reference'});
 const starts=new Map(),loops=[];let frame=0;
 for(let step=0;step<250;step++){
  const phase=player.beginFrame(frame);for(const op of phase.starts)starts.set(op.ordinal,(starts.get(op.ordinal)??0)+1);
  player.endFrame();const snapshot=player.snapshot();if(snapshot.frameControl)loops.push(snapshot.frameControl);
  frame=snapshot.frameIndex+1;
 }
 expect(loops.map(loop=>[loop.fromFrame,loop.frameIndex,loop.count])).toEqual([[119,59,1],[119,59,2]]);
 expect(starts.get(1)).toBe(1); // retained 60..120 animation is not restarted
 expect(starts.get(10)).toBe(3); // ended 60..61 own event restarts per cycle
 expect(player.snapshot().frameIndex).toBe(129);
 player.interrupt();expect(player.snapshot().stopped).toBe(true);
});
