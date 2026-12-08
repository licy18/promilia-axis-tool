import {it,expect} from 'vitest';
import maple from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

it.each([0,6])('runs the real Maple grade %s exit Ring through the same world and current child lifetime',async grade=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const options={planning,teamSlots:[{characterId:199008},{characterId:107002}],observationMs:10000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},
  actions:[createCnPlanningSwitchDraft({catalog,id:'exit-maple',actorCharacterId:199008,targetCharacterId:107002,startMs:0})]};
 const sources=new Map([[199008,maple],[107002,misa]]),worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const request={kind:'cn-planning',bossScope:true,options};
 const display=await worker({...request,resultMode:'timeline'});expect(display.ok,display.error).toBe(true);
 const full=await worker({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);const r=full.report;
 const children=r.bulletSpawns.filter(s=>s.bulletId===199008013),shots=r.bulletEmissions.filter(s=>s.bulletId===199008013);
 expect(children).toHaveLength(5);expect(new Set(children.map(s=>s.id)).size).toBe(5);
 expect(shots.map(s=>s.shooterEmission.ring.roundIndex)).toEqual([0,1,2,3,4]);
 expect(children.every(c=>!c.birthTimePending&&c.poseBindingPending&&c.scenarioPolicy.poseBasis==='unbound-condition-reference')).toBe(true);
 const ids=new Set(children.map(c=>c.instanceId));expect(r.bulletStops.filter(s=>ids.has(s.bulletInstanceId))).toHaveLength(5);
 expect(r.bulletShooters.filter(s=>s.ring)).toMatchObject([{bornCount:5,complete:true,ring:{totalRounds:5,roundCount:5,actualBornCount:5,worldPoseObserved:false,randomStateObserved:false}}]);
 expect(r.unhandled.bullets.filter(b=>b.reason==='summoned-shooter-configuration-unbound')).toEqual([]);
 expect(r.unhandled.actionEffects).toEqual([]);expect(r.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0].accepted).toBe(true);expect(r.wholeCharacterAccepted).toBe(false);
},30000);
