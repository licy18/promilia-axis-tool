import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnSummonedEntityMotion} from '../../simulation/mechanics/cnSummonedEntityMotion';
import {runCnCoffinSkillProgram} from '../../simulation/mechanics/cnCoffinSkillProgram';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8')).summonSource;
const program=source.programs.find(program=>program.controlId===48005603&&program.formIndex===0);
const back=program.instructions.find(i=>i.ordinal===7),front=program.instructions.find(i=>i.ordinal===6),rotate=program.instructions.find(i=>i.ordinal===5);
const reference={policy:'source-elf-fixed-distance-standing-reference',geometryObserved:false,
  position:{...source.nativeElf.followOffset},forward:{x:0,y:0,z:1},followPoint:{...source.nativeElf.followOffset},
  followRotationSpeed:source.nativeElf.followRotationSpeed,cameraRotationReference:'identity-unobserved-reference',
  targetId:'boss',targetPosition:{x:0,y:0,z:2},ground:{policy:'declared-flat-ground-no-obstacles-reference',height:0}};
const sample=frameIndex=>({frameIndex,timeMs:frameIndex*20,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[frameIndex,5,0]});

it('applies the real negative fixed-distance retreat, target rotation and eighteen-meter forward segment on one layer',()=>{
  const motion=createCnSummonedEntityMotion({reference,instanceId:'elf',actionId:null});
  const start=motion.pose().position;let backEnd,frontStart,peak=start.y;
  for(let frame=0;frame<=front.endFrame;frame++){
    motion.beforeFrame(sample(frame));peak=Math.max(peak,motion.pose().position.y);
    if(frame===back.startFrame)motion.start(back,sample(frame));
    if(frame===rotate.startFrame)motion.start(rotate,sample(frame));
    if(frame===back.endFrame){backEnd=motion.pose().position;motion.end(back,sample(frame));}
    if(frame===rotate.endFrame)motion.end(rotate,sample(frame));
    if(frame===front.startFrame){frontStart=motion.pose().position;motion.start(front,sample(frame));}
    if(frame===front.endFrame)motion.end(front,sample(frame));
  }
  expect(Math.hypot(backEnd.x-start.x,backEnd.z-start.z)).toBeCloseTo(3,3);
  expect(backEnd.z).toBeLessThan(start.z);expect(peak).toBeGreaterThan(start.y+.3);
  const end=motion.pose();expect(Math.hypot(end.position.x-frontStart.x,end.position.z-frontStart.z)).toBeCloseTo(18,3);
  expect(end.position.y).toBeCloseTo(backEnd.y,3);expect(end.position.y).toBeCloseTo(start.y+.5,3);
  expect(end.geometryObserved).toBe(false);expect(end.orientationApplied).toBe(true);
  expect(motion.resetFollowPoint({timeMs:4000,sourceSequencePath:[200,5,0]}).pose.position)
    .toEqual(Object.fromEntries(Object.entries(reference.followPoint).map(([k,v])=>[k,Math.fround(v)])));
});

it('removes interrupted motion from the shared controller before the next real source skill session',()=>{
  const motion=createCnSummonedEntityMotion({reference,instanceId:'elf',actionId:null});
  const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
  const world=createCnSharedFreezeWorld({entityFlags:flags,initialTimeMs:0});
  const feedbackClock={config:{entityFlags:flags,objects:source.objects,enemyId:'boss',controlEffects:'none',
    phaseOrder:'freeze-before-action',completedPolicy:'release-before-action'},world};
  const scenario={time:{fps:60,durationMs:2000}},request={actorId:'owner',actionId:null,instanceId:'elf',timeMs:0,destroyedAtMs:10000};
  const run=(skillId,timeMs,id)=>runCnCoffinSkillProgram({scenario,source,request,rank:0,feedbackClock,entityMotion:motion,incremental:true,
    cast:{id,skillId,timeMs,sourceSequencePath:[timeMs/20,5,0]}});
  const tick=timeMs=>({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
    fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,5,0]});
  const first=run(48005603,0,'ultra');first.drain();
  for(let ms=20;ms<=400;ms+=20){const t=tick(ms);first.advance(t,world.beginFrame(t));}
  const stopped=motion.pose().position;expect(stopped.z).not.toBe(reference.position.z);
  const end=first.session.finish({interruptSample:{timeMs:420,battleTimeSeconds:.42,sourceSequencePath:[21,5,0]}});
  expect(end.unhandled.some(op=>op.phase==='end'&&op.motionTermination?.timeMs===420)).toBe(true);
  world.beginFrame(tick(420));const next=run(48005604,420,'born');next.drain();
  for(let ms=440;ms<=700;ms+=20){const t=tick(ms);next.advance(t,world.beginFrame(t));}
  expect(motion.pose().position).toEqual(stopped);
});
