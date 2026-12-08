import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import parent from '../../../fixtures/client-intake/cn-xiaoyu-a4-parent-bullet-2160028.json';
import child from '../../../fixtures/client-intake/cn-xiaoyu-a4-child-bullet-2160028.json';
import {createCnSharedBulletRuntime} from '../../simulation/compiler/cnSharedBulletRuntime';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
import {createCnFreezeElementConsumer} from '../../simulation/mechanics/cnActionProgramLifecycle';

const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
  bullet:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:400,fps:60},actors:[{id:'hero',characterId:101010}],enemy:{id:'boss'}};
const shooterClock={policy:'native-shooter-global-grid-reference',stepMs:20,phaseOrder:'next-world-update-after-creation',
  globalTimePolicy:'float32-world-seconds-reference',ownerPolicy:'valid-alive-reference',campEntityGlobalScale:1,ignoreGlobalTimeScale:false,maxFixedUpdateFrame:1};
function setup(active=()=>true,{clock=false,rootDelay=0,parentDefinition=parent,isEmitterAdmitted}={}){
  const world=createCnSharedFreezeWorld({entityFlags:flags});
  const binding={policy:'preloaded-stationary-reference',stepMs:20,descendants:{maxDepth:4,maxInstances:16},
    ...(clock?{shooterClock}:{}),catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets:[parentDefinition,child]},
    templates:[parentDefinition,child].map(definition=>({bulletId:definition.bulletId,contactPolicy:'source-condition-reference',
      logicIntervalSeconds:.02,recoveryIdsBySource:{},conditions:definition.bulletId===parent.bulletId?
        {'0:0':false,'0:1':true,'1:0':true}:{'0:0':true,'1:0':true}}))};
  const runtime=createCnSharedBulletRuntime({scenario,binding,freezeWorld:world,freezeConfig:{objects:[],enemyId:'boss',entityFlags:flags},isEmitterAdmitted,
    readFreezeReference:()=>({policy:'source-direct-behavior-owner-control-reference',heroActorIds:['hero'],ownerActorId:'hero',
      singleControlledActorId:'hero',nonHeroBackground:false}),
    readOwnerState:(_id,timeMs)=>({exists:true,valid:true,active:active(timeMs),isMainControl:true,entityType:'Hero',ownerEntityId:'hero'})});
  runtime.addEmitter({id:'parent',actorId:'hero',actionId:'a4',skillId:10101004,bulletId:parent.bulletId,requestTimeMs:0,
    sourceSequencePath:[0,1,0],shooter:{bulletCount:1,shotLayoutType:{rawValue:2},linkBulletId:0,buildLink:false,
      bullets:[{fields:{bulletId:parent.bulletId,shootSlotId:0,delayTime:rootDelay}}]}},'hero');
  const advance=timeMs=>{
    const tick={timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
      fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1};
    const phase=world.beginFrame(tick);runtime.beginFrame(tick,phase);runtime.advance(tick,phase);
  };
  return {world,runtime,advance};
}
it('creates the real A4 descendant inside the current world after the parent hit, without an all-future replay',()=>{
  const {runtime,advance}=setup();
  for(let timeMs=20;timeMs<=240;timeMs+=20)advance(timeMs);
  const {result,rootSpawns}=runtime.finish();
  expect(rootSpawns).toMatchObject([{instanceId:'parent:bullet',bornTimeMs:0,birthTimePending:false}]);
  expect(result.spawns).toHaveLength(1);expect(result.spawns[0]).toMatchObject({bulletId:101010002,parentBulletInstanceId:'parent:bullet',birthTimePending:false});
  expect(result.spawns[0].bornTimeMs).toBeGreaterThan(0);
  expect(result.stops.some(stop=>stop.bulletInstanceId==='parent:bullet')).toBe(true);
  expect(runtime.snapshot()).toMatchObject({bulletCount:2,closed:true});
});
it('checks a lost owner only on an admitted native fixed substep, then cancels later birth and injection',()=>{
  const {world,runtime,advance}=setup(timeMs=>timeMs===0);
  const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_112002.json','utf8'));
  const curve=source.objects.find(node=>node.data.fields.elementConfigId===112002098).data.fields.timeScaleCurve.fields;
  world.start({kind:'bullet',id:'parent:bullet',frameCount:6,curve,ignoreGlobalScale:false});
  for(let timeMs=20;timeMs<=200;timeMs+=20)advance(timeMs);
  const {result}=runtime.finish();
  expect(result.events).toHaveLength(0);expect(result.spawns).toHaveLength(0);
  expect(result.stops).toMatchObject([{reason:'source-owner-not-valid-active',ownerEntityId:'hero'}]);
  expect(result.stops[0].timeMs).toBeGreaterThan(80);
  expect(result.fixedClockPlans[0].updates.some(update=>update.steps===0&&update.remainderSeconds<0)).toBe(true);
});
it('cancels an unlaunched delayed root when its cast is interrupted',()=>{
  const {runtime,advance}=setup(()=>true,{clock:true,rootDelay:100,isEmitterAdmitted:(_root,timeMs)=>timeMs<60});
  for(let timeMs=20;timeMs<=240;timeMs+=20)advance(timeMs);
  const {result,rootSpawns}=runtime.finish();expect(rootSpawns).toHaveLength(0);expect(result.spawns).toHaveLength(0);
  expect(result.shooters).toMatchObject([{cancelled:true,cancelledAtMs:60}]);
});
it('lets an already-launched real A4 root create its delayed descendant after the initiating cast is interrupted',()=>{
  const authored=structuredClone(parent);
  const summon=authored.branches.flatMap(branch=>branch.actions).find(action=>action.actionType===3);
  summon.summon.bulletShootDataConfigs[0].fields.bullets[0].fields.delayTime=100;
  const {runtime,advance}=setup(()=>true,{clock:true,parentDefinition:authored,isEmitterAdmitted:(_root,timeMs)=>timeMs<60});
  for(let timeMs=20;timeMs<=300;timeMs+=20)advance(timeMs);
  const {result,rootSpawns}=runtime.finish();expect(rootSpawns).toHaveLength(1);expect(result.spawns).toHaveLength(1);
  expect(result.spawns[0].bornTimeMs).toBeGreaterThan(60);
  expect(result.shooters.filter(shooter=>shooter.cancelled)).toHaveLength(0);
});
it('feeds the actual Aeniss target-only freeze into the original shared bullet budget rather than only recording a receipt',()=>{
  // An explicit kernel composition, not a claim that Xiaoyu owns Aeniss' skill.
  const frozen=setup(),control=setup(),raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_112002.json','utf8'));
  const element=raw.objects.find(node=>node.data.fields.elementConfigId===112002095),output={journal:[],freezeRequests:[]};
  const consume=createCnFreezeElementConsumer({run:{actorId:'hero',actionId:'a4',freezeEntityReference:{
    policy:'source-direct-behavior-owner-control-reference',heroActorIds:['hero'],ownerActorId:'hero',singleControlledActorId:'hero',nonHeroBackground:false}},
    config:{objects:[element],enemyId:'boss',entityFlags:flags},freezeWorld:frozen.world,output});
  expect(consume({id:'native-095',sourceSequencePath:[0,4]},
    {sourceKey:element.key,elementId:112002095,type:element.source.type},{timeMs:0,sourceSequencePath:[0,4]},null,
    {policy:'source-bullet-owner-control-reference',attackerEntityId:'hero',sourceEntityId:'hero',creatorEntityId:'parent:bullet'})).toBe(true);
  for(let timeMs=20;timeMs<=240;timeMs+=20){frozen.advance(timeMs);control.advance(timeMs);}
  const actual=frozen.runtime.finish().result,neutral=control.runtime.finish().result;
  expect(output.freezeRequests.map(row=>row.kind)).toEqual(['enemy','bullet']);
  expect(actual.fixedClockPlans[0].updates[0].steps).toBe(0);expect(neutral.fixedClockPlans[0].updates[0].steps).toBe(1);
  expect(actual.events[0].timeMs).toBeGreaterThan(neutral.events[0].timeMs);
});
