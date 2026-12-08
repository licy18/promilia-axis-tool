import {it,expect,vi} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import roster from '../../data/cnPlayablePlanningRoster.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {resolveCnOwnerEventSkillCastProfile} from '../../simulation/mechanics/cnTriggeredSkillCasts';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const objects=[...source.objects,...source.gradeSource.objects],element=objects.find(o=>o.data.fields.elementConfigId===109002383);
it('uses the source NOT-HasSelf condition, counts an actual event once and never treats param2 as a delay',()=>{
 expect(resolveCnOwnerEventSkillCastProfile(element)).toMatchObject({eventType:10,conditionMode:2,conditionElementIds:[109002414],skillId:10900241,formIndex:1});
 const runtime=createCnActorSourceTrigger({element,objects,ownerStateReference:true});
 const event=(id,timeMs,hasSelfElement)=>({id,eventType:10,timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs/20,4,0],hasSelfElement});
 expect(runtime.execute(event('marked',20,()=>true))).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(event('unmarked',40,()=>false))).toMatchObject({passed:true,count:1,finished:true,injections:[{mainSkill:{skillId:10900241,formIndex:1,triggerPhase:'event'}}]});
 expect(runtime.execute(event('second',60,()=>false))).toMatchObject({passed:false,reason:'count'});
});
it.each([0,1,2,3,4,5,6])('replays actual Q then public heavy through the original Worker, grade %i',async grade=>{
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:1,initialEnergy:100};
 const actions=[[10900213,0,'Q'],[10900210,6100,'H']].map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:109002,skillId,startMs}));
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===109002?source:misa});
 const options={planning,actions,teamSlots:[{characterId:109002},{characterId:107002}],baseline,
  baselinesByCharacter:{109002:baseline,107002:{...baseline,grade:0,firstPassiveStartup:0}}};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const report=result.report;
 expect(parseCnHeadlessReport(report)===report).toBe(true);expect(report.pendingDamageActions).toEqual([]);
 expect(report.unhandled.actionEffects.some(row=>row.elementId===109002383)).toBe(false);
 expect(report.triggeredSkillCasts).toContainEqual(expect.objectContaining({elementId:grade?109002415:109002383,
  skillId:10900241,formIndex:grade?2:1,triggerPhase:'event',executionStatus:'expanded-action',triggeringElementId:109002384,timeMs:7660}));
 expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-owner-event-trigger',elementId:grade?109002415:109002383,
  conditionMode:grade?0:2,conditionElementIds:[109002414],passed:true}));
 expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
 const completion=report.actionCompletions.find(row=>row.actionId==='H');expect(completion.expectedHitCount).toBeGreaterThan(0);
 expect(completion.observedHitCount).toBe(completion.expectedHitCount);
 const group=report.triggeredSkillGroups.find(row=>row.actionId==='H');expect(group).toBeDefined();
 expect(report.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.delta>0&&group.sourceActionIds.includes(row.actionId))).toBe(true);
 expect(report.passiveStartup.some(row=>row.skillId===10900262)).toBe(false);expect(report.wholeCharacterAccepted).toBe(false);
 const proof=grade===0||grade===6?report:{identity:report.identity,scope:'当前Q后6100ms公开重击；不是整角验收',grade,
  actions:report.actions,mainSkillLifecycles:report.mainSkillLifecycles,triggeredSkillCasts:report.triggeredSkillCasts,
  actionCompletions:report.actionCompletions,totals:report.totals,pendingDamageActions:report.pendingDamageActions,wholeCharacterAccepted:false};
 writeFileSync(`work/cn-team-switch/summer-event-cast-grade${grade}-proof.json`,JSON.stringify(proof,null,2)+'\n');
},60000);

const summer=109002,partner=107002,summerActor='actor-109002';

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

const resourceAction=(id,skillId,startMs,chargeDurationMs)=>createCnPlanningActionDraft({
 catalog,id,characterId:Math.floor(skillId/100),skillId,startMs,...(chargeDurationMs==null?{}:{chargeDurationMs})});
const resourceSwap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
async function summerChordResourceAxis({grade=4,actions,actorSource=source,normalChain}){
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:1,initialEnergy:100,
  maxHp:100000000,targetToughness:100000},
  options={planning,actions,observationMs:42000,teamSlots:[{characterId:summer},{characterId:partner}],baseline,
   baselinesByCharacter:{[partner]:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:0}},
   ...(normalChain?{normalChain}:{})},
  runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===summer?actorSource:misa});
 if(normalChain)return runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options});
 const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 if(!timeline.ok)return timeline;
 return runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
}
function summerChordReceipts(report){
 return {
  heavy:report.triggeredSkillCasts.filter(e=>e.skillId===10900241),
  applied:report.effects.cooldownModifications.filter(e=>e.elementId===109002407),
  recovery:report.effects.ownSpRecovery.filter(e=>e.elementId===109002425),
  clock:report.effects.layers.filter(e=>[109002406,109002407,109002426].includes(e.elementId)),
  ready:report.cooldownReadiness.find(e=>e.actorId===summerActor&&e.inputSkillId===10900212),
  lives:report.mainSkillLifecycles.map(e=>({actionId:e.actionId,actorId:e.actorId,skillId:e.skillId,formIndex:e.formIndex,startedAtMs:e.startedAtMs,stoppedAtMs:e.stoppedAtMs})),
  switches:report.teamSwitches.requests,
 };
}
const saveSummerChord=(name,r)=>{if(process.env.PROMILIA_CAPTURE_SUMMER_CHORD==='1')
 writeFileSync(`work/cn-team-switch/summer-chord-resource-${name}.json`,JSON.stringify(r,null,2)+'\n');};
const summerChordPrefix=()=>[resourceAction('Q',10900213,0),resourceAction('first-E',10900212,6200),resourceAction('first-heavy',10900210,11600)];

it('settles the actual Summer second-chord damage of the generated full heavy at its inherited normal level',async()=>{
 const actions=summerChordPrefix(),play=async(grade,actorSource)=>{
   const result=await summerChordResourceAxis({grade,actions,actorSource});
   expect(result.ok,result.error).toBe(true);
   expect(result.report.pendingDamageActions).toEqual([]);
   return result.report;
 };
 const actual=await play(2),parent=source.sourceTables.skill.find(s=>s.id===10900241).parentSkill,
   level=actual.planningAdapter.skillConfiguration.levels[parent],neutral=structuredClone(source),
   leaves=[109002136,109002339,109002377,109002394,109002420,109002421,109002422,109002428,109002429],
   bindings=neutral.bundle.skills.find(s=>s.skillId===10900241).effectiveDamageLevels.find(l=>l.effectiveLevel===level).bindings
     .filter(b=>leaves.includes(b.elementId));
 expect(bindings.map(b=>b.elementId).sort()).toEqual(leaves);
 for(const b of bindings){
   expect(b.overrideRows.some(r=>r.valueParam.split('|').includes('18#1500'))).toBe(true);
   expect(b.formulaParameters[17]).toBe(1500);b.formulaParameters[17]=0;
 }
 const control=await play(2,neutral),below=await play(1),facts=r=>{
   const cast=r.triggeredSkillCasts.find(e=>e.sourceActionId==='first-heavy'&&e.skillId===10900241&&e.executionStatus==='expanded-action');
   expect(cast).toMatchObject({actorId:summerActor,formIndex:2});
   const life=r.mainSkillLifecycles.find(e=>e.actionId===cast.actionId);
   expect(life).toMatchObject({controlId:10900241,formIndex:2});
   return {cast,life,level:r.planningAdapter.skillConfiguration.levels[parent],configuredLevel:r.actions.find(e=>e.id===cast.actionId).skillLevel,
     hp:r.deltas.filter(e=>e.actionId===cast.actionId&&e.trackKey==='enemyHpDamage'&&e.delta>0)};
 };
 const [a,z,l]=[actual,control,below].map(facts),trace=rows=>rows.map(e=>[e.hitKey,e.timeMs,e.delta]);
 if(process.env.PROMILIA_CAPTURE_SUMMER_CHORD==='1')writeFileSync('work/cn-team-switch/summer-second-chord-generated-heavy-proof.json',
   JSON.stringify({actions,parent,leaves,variants:[a,z,l]},null,2)+'\n');
 expect([z.level,l.level]).toEqual([level,level]);
 expect(a.hp.length).toBeGreaterThan(0);
 expect(a.hp.map(e=>e.hitKey)).toEqual(z.hp.map(e=>e.hitKey));
 expect(a.hp.every((e,i)=>e.delta>=z.hp[i].delta)).toBe(true);
 expect(a.hp.some((e,i)=>e.delta>z.hp[i].delta)).toBe(true);
 expect(trace(z.hp)).toEqual(trace(l.hp));
 const keys=new Set(a.hp.map(e=>e.hitKey)),others=r=>r.deltas.filter(e=>e.trackKey!=='enemyHpDamage'||!keys.has(e.hitKey));
 expect(others(actual)).toEqual(others(control));
},90000);

function neutralSummerCooldown(){
 const raw=structuredClone(source);
 for(const node of [...raw.objects,...raw.gradeSource.objects])if(node.data.fields.elementConfigId===109002407){
  const f=node.data.fields;f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;
 }
 return raw;
}

it('exercises the actual fourth-chord resources on a strong heavy and the running E slot in a team',async()=>{
 const actions=[...summerChordPrefix(),resourceSwap('out',summer,partner,18000),resourceSwap('back',partner,summer,20500)];
 const result=await summerChordResourceAxis({actions});
 if(!result.ok)saveSummerChord('team-rejected',{actions,error:result.error});
 expect(result.ok,result.error).toBe(true);
 const r=summerChordReceipts(result.report);saveSummerChord('team-probe',{actions,...r});
 expect(r.switches.every(e=>e.accepted)).toBe(true);
 expect(r.heavy).toContainEqual(expect.objectContaining({formIndex:2,executionStatus:'expanded-action'}));
 expect(r.applied).toEqual([expect.objectContaining({actorId:summerActor,sourceActorId:summerActor,slot:3,value:-1})]);
 expect(r.recovery).toEqual([expect.objectContaining({actorId:summerActor,admitted:true,amount:3,delta:3})]);
 expect(r.clock.filter(e=>e.elementId===109002426).map(e=>[e.kind,e.actorId,e.timeMs]))
  .toEqual([['native-element-get-event',summerActor,13160],['native-element-expiry',summerActor,24000]]);
 expect(result.report.pendingDamageActions).toEqual([]);
},90000);

it('spends the fourth-chord cooldown advance at the real E boundary after the full heavy',async()=>{
 const actions=summerChordPrefix(),
  actorSource=neutralSummerCooldown(),
  actual=await summerChordResourceAxis({actions}),neutral=await summerChordResourceAxis({actions,actorSource});
 if(!actual.ok||!neutral.ok)saveSummerChord('early-switch-rejected',{actions,error:actual.error,neutral:neutral.error});
 expect(actual.ok,actual.error).toBe(true);expect(neutral.ok,neutral.error).toBe(true);
 const a=summerChordReceipts(actual.report),z=summerChordReceipts(neutral.report),when=a.ready.nextReadyAtMs;
 saveSummerChord('early-slot-probe',{actions,actual:a,neutral:z,when});
 expect(z.ready.nextReadyAtMs-when).toBe(1000);
 const full=[...actions,resourceAction('early-E',10900212,when)],
  cast=await summerChordResourceAxis({actions:full}),rejected=await summerChordResourceAxis({actions:full,actorSource});
 saveSummerChord('early-slot',{actions:full,when,zeroReady:z.ready.nextReadyAtMs,error:rejected.error,
  lives:cast.ok?summerChordReceipts(cast.report).lives:null});
 expect(cast.ok,cast.error).toBe(true);expect(rejected.ok).toBe(false);expect(rejected.error).toMatch(/冷却|cooldown/i);
 expect(cast.report.deltas.some(d=>d.actionId==='early-E'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
 expect(cast.report.pendingDamageActions).toEqual([]);
},120000);

it('checks which actual charges enter the resource gate below the chord or on early release and re-entry',async()=>{
 const full=summerChordPrefix(),short=full.map(a=>a.id==='first-heavy'?{...a,chargeDurationMs:600}:a),
  repeat=[...full,resourceAction('repeat-heavy',10900210,17800)];
 for(const [name,grade,actions]of [['chord3',3,full],['short',4,short],['repeat',4,repeat]]){
  const result=await summerChordResourceAxis({grade,actions});
  expect(result.ok,result.error).toBe(true);const r=summerChordReceipts(result.report);
  saveSummerChord(name,{actions,...r,charging:result.report.chargingInputs});
  expect(result.report.pendingDamageActions).toEqual([]);
  if(name==='repeat'){
    expect(r.heavy.map(x=>x.formIndex)).toEqual([2,0]);
    expect(r.applied).toHaveLength(1);expect(r.recovery.filter(e=>e.admitted)).toHaveLength(1);
  }else{
    expect(r.lives.filter(x=>x.skillId===10900241).map(x=>x.formIndex)).toEqual([name==='chord3'?2:0]);
    expect(r.applied).toEqual([]);expect(r.recovery.filter(e=>e.admitted)).toEqual([]);
  }
 }
},120000);

it('re-enters the enhanced heavy via the real normal tail while the fourth-chord marker is still active',async()=>{
 const prefix=summerChordPrefix(),limit=roster.characters.find(row=>row.characterId===summer).normalChain.maxInputs;
 const plan=await summerChordResourceAxis({actions:prefix,normalChain:{characterId:summer,startMs:16600,
  ids:Array.from({length:limit},(_,index)=>`normal-${index+1}`)}});
 expect(plan.ok,plan.error).toBe(true);
 const chain=plan.report.normalChainPlan.actions;
 const afterNormals=[...prefix,...chain.slice(0,2)],pre=await summerChordResourceAxis({actions:afterNormals});
 expect(pre.ok,pre.error).toBe(true);
 const before=summerChordReceipts(pre.report),tail=before.lives.find(e=>e.skillId===10900205);
 saveSummerChord('repeat-enhanced-planned',{chain,before});
 expect(tail).toBeDefined();
 // A05 has a real AllowCountermeasuresSkill window on the active tail.
 // Waiting for the full tail instead intentionally crosses the marker expiry.
 for(const [name,at,blocked]of [['within',tail.startedAtMs+2400,true],['after',tail.stoppedAtMs+20,false]]){
  const actions=[...afterNormals,resourceAction('second-enhanced',10900210,at)],result=await summerChordResourceAxis({actions});
  if(!result.ok)saveSummerChord(`repeat-enhanced-${name}-rejected`,{actions,error:result.error});
  expect(result.ok,result.error).toBe(true);
  const r=summerChordReceipts(result.report);saveSummerChord(`repeat-enhanced-${name}`,{actions,...r});
  expect(r.heavy.map(e=>e.formIndex)).toEqual([2,2]);
  const [first,second]=r.heavy;
  expect(second.timeMs<first.timeMs+10000).toBe(blocked);
  expect(r.applied.map(e=>[e.timeMs,e.value])).toEqual([[first.timeMs,-1],...(blocked?[]:[[second.timeMs,-1]])]);
  expect(r.recovery.map(e=>[e.timeMs,e.admitted,e.delta])).toEqual([[first.timeMs,true,3],[second.timeMs,!blocked,blocked?0:3]]);
  expect(result.report.pendingDamageActions).toEqual([]);
 }
},120000);
