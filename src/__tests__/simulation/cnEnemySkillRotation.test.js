import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {runCnEnemySkillProgram,runCnEnemyProjectiles} from '../../simulation/mechanics/cnEnemySkillProgram';
import {signedAngleCnBulletVectors} from '../../simulation/mechanics/cnBulletSteering';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
import {compileCnEnemyAttributes,bindCnEnemyDamagePacket} from '../../simulation/mechanics/cnEnemyAttributes';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
const enemy=source.summonSource.enemySources['310283'];
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},
  actors:[{id:'owner',characterId:108002}],actions:[{id:'Q',actorId:'owner',skillId:10800213}],enemy:{id:'boss'},time:{fps:60,durationMs:6000}};
function run(locked=true,skillId=31028301,options={}){
  const instance={instance:{position:{x:0,y:0,z:0},forward:{x:0,y:0,z:1},lockTargetId:locked?'boss':null}};
  const request={id:'born',actorId:'owner',actionId:'Q',instanceId:'npc',source:enemy,timeMs:0,destroyedAtMs:40000,
    sceneReference:{groundHeight:0,targetPoint:{position:{x:2,y:0,z:0}}}};
  return runCnEnemySkillProgram({scenario,request,cast:{id:'npc:cast:1',skillId,timeMs:0,sourceSequencePath:[0,5]},rank:0,instance,...options});
}
function incremental(skillId){
  const config={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',objects:enemy.objects,enemyId:'boss',
    entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
  const world=createCnSharedFreezeWorld({entityFlags:config.entityFlags});
  const program=run(true,skillId,{incremental:true,feedbackClock:{world,config}});
  return {program,advance(timeMs){
    const tick={timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
      fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[Math.floor(timeMs/20),5,0]};
    return program.advance(tick,world.beginFrame(tick));
  }};
}
it('stops the real long Enemy program before its first shot without emitting future bullets or motion',()=>{
  const complete=run(true,31028303),firstShot=complete.spawns[0].requestTimeMs;
  expect(firstShot).toBeGreaterThan(200);
  const {program,advance}=incremental(31028303),rows=[program.drain()];
  for(let timeMs=20;timeMs<=200;timeMs+=20)rows.push(advance(timeMs));
  const beforeStop=program.session.snapshot();
  expect(beforeStop.lastTime).toBe(200);
  program.session.finish({interruptSample:{timeMs:210,battleTimeSeconds:.21,sourceSequencePath:[10,4,0]}});
  rows.push(program.drain());
  expect(rows.flatMap(row=>row.spawns)).toEqual([]);
  expect(rows.flatMap(row=>row.journal).every(row=>row.timeMs==null||row.timeMs<=210)).toBe(true);
  expect(rows.at(-1).programCompleted).toBe(false);
  expect(complete.spawns.some(row=>row.requestTimeMs>210)).toBe(true);
});
it('preserves all real Enemy shots and target injections when the incremental skill reaches its natural end',()=>{
  const complete=run(true,31028303),{program,advance}=incremental(31028303),rows=[program.drain()];
  for(let timeMs=20;timeMs<=6000&&!program.session.snapshot().stopThresholdReached;timeMs+=20)rows.push(advance(timeMs));
  program.session.finish();rows.push(program.drain());
  expect(rows.flatMap(row=>row.spawns)).toEqual(complete.spawns);
  expect(rows.flatMap(row=>row.events)).toEqual(complete.events);
  expect(rows.at(-1).programCompleted).toBe(true);
  expect(rows.at(-1).programStoppedAtMs).toBe(complete.programStoppedAtMs);
});
it('runs the actual ordinary-skill FixedSpeed rotation immediately at Start and in later source pre-frames',()=>{
  const result=run(),poses=result.journal.filter(row=>row.kind==='native-enemy-motion-update');
  expect(poses.length).toBeGreaterThan(1);
  expect(poses[0]).toMatchObject({timeMs:0,frameIndex:0,pose:{orientationApplied:true,geometryObserved:false}});
  const first=signedAngleCnBulletVectors({x:0,y:0,z:1},poses[0].pose.forward);
  expect(first).toBeGreaterThan(0);expect(first).toBeLessThan(5);
  expect(poses.at(-1).pose.forward.x).toBeGreaterThan(.99);
  expect(result.unhandled.some(row=>row.instruction.behaviorType==='ConfigRotateBehaviorData')).toBe(false);
  expect(result.spawns.length).toBeGreaterThan(0);
  expect(result.spawns.every(row=>row.executionPose.forward.x>.99)).toBe(true);
});
it('preserves the real no-lock forward fallback instead of turning toward the default-hit Boss',()=>{
  const result=run(false),poses=result.journal.filter(row=>row.kind==='native-enemy-motion-update');
  expect(poses.every(row=>row.pose.forward.x===0&&row.pose.forward.z===1)).toBe(true);
  expect(poses.every(row=>row.pose.orientationApplied===false)).toBe(true);
});
it('uses the same original shooter, birth and descendant pipeline for the ordinary Enemy skill projectiles',()=>{
  const result=run(),bullets=runCnEnemyProjectiles({scenario,source:enemy,requests:result.spawns});
  writeFileSync('work/cn-team-switch/luluka-Q-projectile-origin-shapes.json',JSON.stringify({roots:bullets.rootSpawns,
    spawns:bullets.spawns,events:bullets.events.map(event=>({id:event.id,bulletInstanceId:event.bulletInstanceId}))},null,2));
  expect(bullets.unhandled).toEqual([]);expect(bullets.ownEvents).toEqual([]);
  expect(new Set([...bullets.rootSpawns,...bullets.spawns].map(row=>row.bulletId)).size).toBe(2);
  expect(bullets.events.some(event=>event.targetElements.some(ref=>ref.type==='ConfigTDamageElementParams'))).toBe(true);
});
it('binds actual descendant damage with the Enemy level-one namespace and instance panel',()=>{
  const result=run(true,31028303),bullets=runCnEnemyProjectiles({scenario,source:enemy,requests:result.spawns});
  const events=bullets.events.map(event=>({...event,nativeEnemyInstanceId:'npc',nativeEnemyCastId:'npc:cast:1',
    selfEntityId:'npc',sourceEntityId:'npc'}));
  const compiled=compileCnTargetInjectionPackets({scenario,skillBindings:{catalog:{...source.bundle,skills:[...source.bundle.skills,...enemy.skills]},
    ownedByActor:{owner:{complete:true,levels:{31028303:9}}},enemyOwnedById:{npc:{actorId:'owner',skillIds:enemy.skills.map(s=>s.skillId),
      owned:{complete:true,levels:Object.fromEntries(enemy.skills.map(s=>[s.skillId,1]))}}}},
    binding:{objects:enemy.objects,formulas:source.formulas.map(f=>f.nativeProgram??f),events,
      propertyTagSource:'element-types',damagePropertySource:'native-element-type',contextsByActor:{owner:{
        damage:{attack:9999,attackerLevel:99,targetDefense:0,critical:false,criticalPolicy:'non-critical-reference'},
        weakness:{breakValue:999},energy:{},lockGetTimerSeconds:0}}}});
  expect(compiled.unhandled).toEqual([]);expect(compiled.packets.length).toBeGreaterThan(1);
  const values={1:1000,3:500,4:600,5:10000,7:500,8:15000};
  const attributeData=source.objects.find(o=>o.data.fields.summonUnitId===310283).data.fields.attributeData;
  const attributes=compileCnEnemyAttributes({source:enemy,level:50,attributeData,readOwnerAttribute:id=>values[id]});
  const packets=compiled.packets.map(packet=>bindCnEnemyDamagePacket(packet,{actorId:'owner',source:enemy,attributes}));
  expect(packets.every(packet=>packet.sourceIdentity.skillLevel===1&&packet.damage.attack===1000&&packet.damage.attackerLevel===50)).toBe(true);
  expect(packets.every(packet=>packet.sourceIdentity.nativeEnemyInstanceId==='npc'&&!packet.sourceIdentity.summonedItemInstanceId)).toBe(true);
});
it('executes the real long ordinary skill and all of its emitted descendant projectile variants',()=>{
  const result=run(true,31028303),bullets=runCnEnemyProjectiles({scenario,source:enemy,requests:result.spawns});
  expect(bullets.unhandled).toEqual([]);expect(bullets.ownEvents).toEqual([]);
  expect(new Set([...bullets.rootSpawns,...bullets.spawns].map(row=>row.bulletId)).size).toBe(10);
  expect(bullets.events.filter(event=>event.targetElements.some(ref=>ref.type==='ConfigTDamageElementParams')).length).toBeGreaterThan(1);
});
