import {it,expect,vi} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {resolveCnOwnerEventSkillCastProfile} from '../../simulation/mechanics/cnTriggeredSkillCasts';

const objects=[...source.objects,...source.gradeSource.objects],element=objects.find(o=>o.data.fields.elementConfigId===109002383);
it('uses the source NOT-HasSelf condition, counts an actual event once and never treats param2 as a delay',()=>{
 expect(resolveCnOwnerEventSkillCastProfile(element)).toMatchObject({eventType:10,conditionMode:2,conditionElementIds:[109002414],skillId:10900241,formIndex:1});
 const runtime=createCnActorSourceTrigger({element,objects,ownerStateReference:true});
 const event=(id,timeMs,hasSelfElement)=>({id,eventType:10,timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs/20,4,0],hasSelfElement});
 expect(runtime.execute(event('marked',20,()=>true))).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(event('unmarked',40,()=>false))).toMatchObject({passed:true,count:1,finished:true,injections:[{mainSkill:{skillId:10900241,formIndex:1,triggerPhase:'event'}}]});
 expect(runtime.execute(event('second',60,()=>false))).toMatchObject({passed:false,reason:'count'});
});

const summer=109002,summerActor='actor-109002';

it('executes the heavy follow-up after loss of control while Summer is still on field',async()=>{
 vi.stubEnv('MODE','cn-boss-public-beta');
 vi.resetModules();
 try{
  const {createCurrentCnPlanning,resolveCnPlanningSource}=await import('../../domain/cnPlanningDraft');
  const {createCnPlanningWorkerRuntime}=await import('../../features/workbench/cnPlanningWorkerRuntime');
  const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
  expect(catalog.dataBuild).toBe('3217420');
  const aeniss=112002,at=2640;
  const star=createCnPlanningActionDraft({catalog,id:'star',characterId:summer,skillId:10900212,startMs:0});
  const heavy=createCnPlanningActionDraft({catalog,id:'heavy',characterId:summer,skillId:10900210,startMs:1920});
  const swap=createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:summer,targetCharacterId:aeniss,startMs:at});
  const normal=createCnPlanningActionDraft({catalog,id:'incoming-normal',characterId:aeniss,skillId:11200201,startMs:2740,normalInputMode:'tap'});
  const runtime=createCnPlanningWorkerRuntime();
  const options={planning,actions:[star,heavy,swap,normal],observationMs:7000,initialActorId:summerActor,
   teamSlots:[{characterId:summer},{characterId:aeniss}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1}};
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(result.ok,result.error).toBe(true);
  const report=result.report;
  expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'swap',timeMs:at,accepted:true}));
  const followup=report.triggeredSkillCasts.find(row=>row.elementId===109002383);
  expect(followup,JSON.stringify({casts:report.triggeredSkillCasts,heavy:report.chargingInputs,exits:report.playerSwitchExits.exits}))
   .toMatchObject({actorId:summerActor,sourceActionId:'heavy',skillId:10900241,formIndex:1,
   triggeringElementId:109002384,executionStatus:'expanded-action'});
  expect(followup.timeMs).toBeGreaterThan(at);
  const exit=report.playerSwitchExits.exits.find(row=>row.requestId==='swap');
  expect(exit).toMatchObject({canSwapAtSwitch:true,entityLeft:true});
  expect(exit.leftAtMs).toBeGreaterThan(followup.timeMs);
  expect(report.mainSkillLifecycles.find(row=>row.actionId===followup.actionId)).toMatchObject({skillId:10900241,formIndex:1});
  expect(report.deltas.some(row=>row.actionId===followup.actionId&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(report.actions).toContainEqual(expect.objectContaining({id:'incoming-normal',actorId:'actor-112002'}));

  const lateHeavy={...heavy,id:'manual-background-heavy',startMs:followup.timeMs};
  const rejected=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:[...options.actions,lateHeavy]}});
  expect(rejected).toMatchObject({ok:false,error:expect.stringContaining('前台窗口')});
 }finally{
  vi.unstubAllEnvs();
  vi.resetModules();
 }
},30000);
