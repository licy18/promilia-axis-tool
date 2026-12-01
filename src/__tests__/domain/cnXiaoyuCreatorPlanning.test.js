import {it,expect} from 'vitest';
import xiao from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import sceneTemplate from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

async function run(grade,leave){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const worker=createCnPlanningWorkerRuntime({loadTemplate:async()=>sceneTemplate,loadCharacterSource:async id=>id===101010?xiao:misa});
 const options={planning,teamSlots:[{characterId:101010},...(leave?[{characterId:107002}]:[])],observationMs:8000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},actions:[],
  normalChain:{characterId:101010,startMs:0,ids:['A1','A2','A3','A4','A5']}};
 const plan=await worker({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options});expect(plan.ok,plan.error).toBe(true);
 const actions=plan.report.normalChainPlan.actions.slice(0,leave?3:5);
 if(leave)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave-xiao',actorCharacterId:101010,targetCharacterId:107002,startMs:2000}));
 const request={kind:'cn-planning',bossScope:true,options:{...options,actions,normalChain:undefined}};
 const display=await worker({...request,resultMode:'timeline'});expect(display.ok,display.error).toBe(true);
 const full=await worker({...request,resultMode:'full'});
 expect(full.ok,full.error).toBe(true);return {report:full.report,display:display.report};
}

it.each([0,6])('executes real Xiao grade %s Creator return through the current public normal chain',async grade=>{
 const {report:r,display}=await run(grade,false),spawns=r.bulletSpawns.filter(b=>b.bulletId===101010003);
 expect(spawns).toHaveLength(1);expect(spawns[0].poseBindingPending).toBe(false);
 const change=r.bulletMovementChanges.find(b=>b.bulletInstanceId===spawns[0].instanceId);
 expect(change).toMatchObject({trajectoryPending:false,
   referenceState:{bulletTargetType:3,trackMode:'dynamic-target',trajectoryPending:false}});
 expect(r.bulletPoses.find(p=>p.bulletInstanceId===spawns[0].instanceId)).toMatchObject({geometryObserved:false,
   creatorTarget:{actorId:'actor-101010',position:{x:0,y:Math.fround(Math.fround(1.7)/2),z:Math.fround(.05)}}});
 expect(r.unhandled.bullets.some(b=>b.bulletInstanceId===spawns[0].instanceId&&b.reason==='movement-trajectory-required')).toBe(false);
 expect(display.actionCompletions).toHaveLength(5);expect(display.actionCompletions.every(c=>!c.missingHitKeys.length)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);expect(r.wholeCharacterAccepted).toBe(false);
},30000);

it('preserves the actual A3 tail and shared owner-exit lifecycle when Xiao switches to Misa',async()=>{
 const {report:r,display}=await run(0,true),spawn=r.bulletSpawns.find(b=>b.bulletId===101010003);
 expect(spawn.poseBindingPending).toBe(false);expect(r.teamSwitches.requests[0].accepted).toBe(true);
 const exit=r.playerSwitchExits.exits.find(e=>e.actorId==='actor-101010');expect(exit.entityLeft).toBe(true);
 const stop=r.bulletStops.find(s=>s.bulletInstanceId===spawn.instanceId);
 expect(stop).toMatchObject({state:2,destructionDelayMs:2000});expect(stop.timeMs).toBeGreaterThan(exit.leftAtMs);
 const samples=r.bulletCreatorTargets.filter(s=>s.bulletInstanceId===spawn.instanceId);
 expect(samples[0]).toMatchObject({valid:true,colliderEnabled:true,geometryObserved:false});
 expect(samples.find(s=>!s.colliderEnabled)).toMatchObject({timeMs:exit.leftAtMs,valid:true,position:{x:0,y:0,z:0},
   policy:'source-formation-field-collider-reference',geometryObserved:false});
 expect(display.actionCompletions.every(c=>!c.missingHitKeys.length)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);
},30000);
