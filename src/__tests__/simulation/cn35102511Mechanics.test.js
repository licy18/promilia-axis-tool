import {describe,expect,it} from 'vitest';
import liveLoadout from '../../data/cn35102511LoadoutEffects.json';
import {loadCnCharacterRuntimeSource} from '../../data/cnCharacterRuntimeSource';
import {createCnCharacterSourceInput} from '../../domain/cnCharacterSourceInput';
import {CN_LIVE_35102511_BUILD as live,CN_LIVE_35102511_SOURCE_ID as liveSource,CN_PUBLIC_BETA_BUILD as betaBuild,CN_PUBLIC_BETA_RULESET as publicBetaRuleset} from '../../simulation/compiler/cnSourceSnapshot';
import {canCnLiveDispatchCharging} from '../../simulation/mechanics/cnActionBridges';
import {createCnTriggeredPassiveProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {bindCnLiveReceivePassiveOverride,resolveCnLivePassivePlayback} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnEquipmentEvents,resolveCnLiveTriggerElapsedMs} from '../../simulation/mechanics/cnEquipmentEvents';
import {projectCnLivePetUltimateCooldown,selectCnPetGeneCooldownSlots} from '../../simulation/mechanics/cnPetCommandRuntime';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import liveCultivationCatalog from '../../data/cn35102511CultivationCatalog.json';
import {CN_PLANNING_MODE,createCnPlanningActionDraft,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {buildCnNewHeroDefaultBaseline} from '../../domain/cnLoadoutDefaults';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const soulEntry=1900680;
const actorId='actor-104001';
const scenario={build:live,actors:[{id:actorId}],enemy:{id:'target'},time:{durationMs:30000},
  actions:[{id:'skill',actorId,type:'skill',startMs:0}]};

function runSoul(level,samples){
  const profile=liveLoadout.gradeSkills.find(row=>row.skillEntryId===soulEntry&&row.level===level);
  const activationsByActor=new Map([[actorId,[{skillEntryId:soulEntry,skillId:profile.skillId,
    subSkillId:profile.subSkillId,level}]]]);
  const damageTags=new Map([[2,301],[3,302],[4,303]]);
  const events=samples.map(({timeMs,tag=2,pause=0},index)=>({id:`event-${index}`,eventType:1,ownerActorId:actorId,
    sourceActionId:'skill',timeMs,operationTimeMs:1000+timeMs,worldPauseAccumulatedMs:pause,
    battleTimeSeconds:timeMs/1000,sourceSequencePath:[index,1],hitKey:`hit-${index}`,skillTags:[tag],elementTypes:[damageTags.get(tag)]}));
  const packets=new Map(events.map((event,index)=>[event.hitKey,{actorId,actionId:'skill',timeMs:event.timeMs,
    targetId:'target',sourceSequencePath:[index,2],damage:{mode:'normal'}}]));
  const result=compileCnEquipmentEvents({scenario,catalog:liveLoadout,activationsByActor,packets,events,
    readOwnerElementCountAt:({sourceSequencePath,elementId})=>{
      expect(elementId).toBe(450);
      return samples[sourceSequencePath[0]].marks??2;
    }});
  return {...result,profile,timeline:createEffectRuntimeTimeline({scenario,generatedCommands:result.commands})};
}

describe('35102511 source-bound native mechanics',()=>{
  it('uses the world pause counter and handles a reset without subtracting old history',()=>{
    const elapsed=(operationMs,worldPauseMs,lastWorldPauseMs=100)=>resolveCnLiveTriggerElapsedMs({
      operationMs,worldPauseMs,lastOperationMs:1000,lastWorldPauseMs});
    expect(elapsed(4980,1100)).toBe(2980);
    expect(elapsed(5000,1100)).toBe(3000);
    expect(elapsed(5020,1100)).toBe(3020);
    expect(elapsed(1020,1100)).toBe(0);
    expect(elapsed(4060,60)).toBe(3000);
  });

  it('runs the real 10164 conditions, pauses and three independent damage trigger clocks',()=>{
    const {commands}=runSoul(1,[
      {timeMs:0,marks:1},
      {timeMs:20},
      {timeMs:3020,pause:1000},
      {timeMs:4000,pause:1000},
      {timeMs:4020,pause:1000},
      {timeMs:4020,pause:1000,tag:3},
      {timeMs:4020,pause:1000,tag:4},
    ]);
    expect(commands.map(row=>[row.timeMs,row.modifiers[0].attributeId,row.stackDelta])).toEqual([
      [20,7,1],[20,8,1],[4020,7,1],[4020,8,1],[4020,7,2],[4020,8,2],[4020,7,3],[4020,8,3],
    ]);
    expect(new Set(commands.slice(2).map(row=>row.sourceIdentity.triggerSource.assetPath)).size).toBe(3);
  });

  it.each([[1,500,1400],[2,625,1750],[3,750,2100],[4,875,2450],[5,1000,2800]])(
    'settles both live native properties for 10164 grade %i, including same-tick cap and refresh',(level,crit,critDamage)=>{
      const {timeline,commands}=runSoul(level,[{timeMs:0,tag:4},{timeMs:0,tag:3},{timeMs:1000}]);
      expect(commands).toHaveLength(6);
      const at=timeMs=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true});
      expect(at(999).map(row=>row.stacks)).toEqual([4,4]);
      expect(at(12500).map(row=>[row.stacks,row.modifiers[0].attributeId,row.modifiers[0].valueRaw])).toEqual([
        [4,7,crit],[4,8,critDamage],
      ]);
      expect(at(13000)).toEqual([]);
    });

  it.each([
    [1900690,3,12000,1,[1500,1875,2250,2625,3000]],
    [1900700,1,3000,5,[210,263,315,368,420]],
  ])('runs all five source tiers of %i with its own skill tag, cap and expiry',(entryId,tag,durationMs,maximum,values)=>{
    for(const [index,valueRaw] of values.entries()){
      const level=index+1,profile=liveLoadout.gradeSkills.find(row=>row.skillEntryId===entryId&&row.level===level);
      const activationsByActor=new Map([[actorId,[{skillEntryId:entryId,skillId:profile.skillId,subSkillId:profile.subSkillId,level}]]]);
      const events=[4,...Array(6).fill(tag)].map((skillTag,position)=>({id:`cast-${position}`,eventType:5,
        ownerActorId:actorId,sourceActionId:'skill',timeMs:position*20,sourceSequencePath:[position,0],skillTags:[skillTag]}));
      const result=compileCnEquipmentEvents({scenario,catalog:liveLoadout,packets:new Map(),activationsByActor,events});
      expect(result.commands).toHaveLength(6);
      expect(result.commands[0]).toMatchObject({timeMs:20,durationMs,modifiers:[{attributeId:7,valueRaw}]});
      const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
      const at=timeMs=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true});
      expect(at(121)).toMatchObject([{stacks:maximum}]);
      expect(at(120+durationMs)).toEqual([]);
    }
  });

  it('qualifies the current live player on release and suppresses a transformed or already dispatched release',()=>{
    for(const tag of ['23','2','8|1']){
      expect(canCnLiveDispatchCharging({skill:{skillTag:tag,inputTriggerType:1},requirePressTrigger:true})).toBe(true);
    }
    const skill={skillTag:'2',inputTriggerType:1};
    expect(canCnLiveDispatchCharging({skill,requirePressTrigger:true,alreadyDispatched:true})).toBe(false);
    expect(canCnLiveDispatchCharging({skill,requirePressTrigger:true,transformed:true})).toBe(false);
    expect(canCnLiveDispatchCharging({skill:{...skill,inputTriggerType:2},requirePressTrigger:true})).toBe(false);
    expect(canCnLiveDispatchCharging({skill:{...skill,inputTriggerType:2},requirePressTrigger:false})).toBe(true);
    expect(canCnLiveDispatchCharging({skill:{...skill,skillTag:'3'},requirePressTrigger:true})).toBe(false);
  });

  it('decodes the actual Chiyo receive trigger as a one-time playback index and preserves the keep-running flag separately',async()=>{
    const source=await loadCnCharacterRuntimeSource(104001,liveSource);
    const element=source.objects.find(row=>row.data.fields.elementConfigId===104001638);
    const trigger=bindCnLiveReceivePassiveOverride({element,objects:source.objects,skillLogicRows:source.sourceTables.skillsub_logic});
    expect(trigger.execute({eventType:5})).toMatchObject({passed:false,reason:'event-type'});
    const received={id:'back-guard',eventType:4,battleTimeSeconds:0,sourceSequencePath:[0],damageType:7,damageElementalType:9};
    expect(trigger.execute({...received,damageType:0})).toMatchObject({passed:false,reason:'condition'});
    const {injections}=trigger.execute(received);
    expect(injections[0]).toMatchObject({passiveSkillId:10400161,switchSkillIndex:false,playIndexOverride:1,formIndex:1,
      keepRunningAfterStart:false,loopOnCompletion:false});
    const control=source.bundle.controls.find(row=>row.skillId===10400161);
    expect(control.players.map(row=>row.frameCountDict[0].frameCount)).toEqual([6,20]);
    const input=createCnCharacterSourceInput({...source,actions:[],allowIdle:true});
    const {triggeredPassivePrograms,passiveFreezeFeedback}=input.cnCombatContract.actionLayerBindings;
    const template=triggeredPassivePrograms.find(row=>row.skillId===10400161&&row.program.formIndex===injections[0].formIndex);
    const {frameCount,session}=createCnTriggeredPassiveProgramSession({scenario:{...scenario,time:{...scenario.time,fps:60}},
      template,freezeFeedback:passiveFreezeFeedback,
      cast:{...injections[0],timeMs:0,skillId:10400161,elementId:104001638,actorId,actionId:'skill'}});
    expect(frameCount).toBe(20);
    expect(session.snapshot().stopThresholdReached).toBe(false);
    expect(resolveCnLivePassivePlayback({element:{data:{fields:{elementConfigId:1}}},playIndex:5,subSkillCount:2,
      skill:{skillLogicType:6,skillValidityCondition:'3|6'}})).toEqual({
      formIndex:1,switchSkillIndex:true,keepRunningAfterStart:true,loopOnCompletion:true,
    });
    expect(source.roster.characters.find(row=>row.characterId===104001).secondPassive).toEqual({policy:'uniformly-unwired',skillId:10400162});
  });

  it('reads Q cooldown from 206 and changes just the native ordinary factor slot',()=>{
    const slot=ms=>({logic:{coolDown:ms}});
    const slots=new Map([[205,slot(5000)],[206,slot(4000)]]);
    const cooldownUntil=new Map([[1,1000],[2,2000],[205,5000],[206,4000],[601,12000]]);
    expect(projectCnLivePetUltimateCooldown({slots,cooldownUntil,timeMs:1000})).toEqual({totalMs:5000,remainingMs:3000});
    expect(projectCnLivePetUltimateCooldown({slots,cooldownUntil,timeMs:4000,inUltimate:true})).toEqual({totalMs:5000,remainingMs:5000});
    expect(projectCnLivePetUltimateCooldown({slots:new Map([[206,slot(4000)]]),cooldownUntil,timeMs:1000})).toEqual({totalMs:4000,remainingMs:3000});
    expect(projectCnLivePetUltimateCooldown({slots:new Map([[205,slot(5000)]]),cooldownUntil,timeMs:1000})).toEqual({totalMs:0,remainingMs:0});
    for(const targetSlot of [1,2])
      expect(selectCnPetGeneCooldownSlots(cooldownUntil,{targetSlot},live)).toEqual([[targetSlot,cooldownUntil.get(targetSlot)]]);
    expect(selectCnPetGeneCooldownSlots(cooldownUntil,{},'3217420')).toEqual([...cooldownUntil]);
  });

  it('bounds 35102511 Xiaoyu C4 specialState trigger 101010216 to its behavior window with zero ticks past early end',async()=>{
    const source=await loadCnCharacterRuntimeSource(101010,liveSource);
    const objects=[...new Map([...source.objects,...(source.gradeSource?.objects??[])].map(o=>[o.key,o])).values()];
    const formulas=[...new Map([...source.formulas,...(source.gradeSource?.formulas??[])].map(f=>[f.id,{...(f.nativeProgram??f),build:live}])).values()];
    const triggerEl=objects.find(o=>o.data.fields.elementConfigId===101010216);
    expect(triggerEl).toBeDefined();
    const xiaoyuActor='actor-101010';
    const localScenario={rulesetId:publicBetaRuleset,build:live,sourceSnapshot:{id:liveSource},
      time:{durationMs:6000,fps:60},
      actors:[{id:xiaoyuActor,characterId:101010,nativeOwnedSkills:{complete:true,levels:{10101013:1}}}],
      enemy:{id:'target'},
      actions:[{id:'r1',actorId:xiaoyuActor,skillId:10101013,type:'skill',startMs:0,durationMs:6000}]};
    const binding={objects,formulas,gradeByActor:{[xiaoyuActor]:4},randomSource:{policy:'seeded-reference',seed:12345},
      ownSpRecovery:{parameterRows:source.sourceTables.skillsub_ele_value??[],skillDefinitions:source.sourceTables.skill??[]},
      nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:liveSource,actorIds:[xiaoyuActor],
        actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
        updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:liveSource,stepMs:20}}};
    const state=compileCnNativeLayerState({
      scenario:localScenario,
      binding,
      bound:{nativeTriggerApplications:[{
        id:'r59-temp-trigger',element:triggerEl,actorId:xiaoyuActor,actionId:'r1',timeMs:0,
        sourceSequencePath:[0,0],selfHeroGrade:4,sourceHeroGrade:4,randomSample:5000,
        nativeBehaviorWindow:{startMs:0,endMs:2500,endSourceSequencePath:[125,0],endReason:'behavior-end'},
      }],events:[]},
    });
    // Release command paired cleanly at behavior end in buffCommands and ticks stop cleanly at endMs=2500
    expect(state.buffCommands.some(c=>c.operation==='remove'&&c.timeMs===2500&&c.sourceIdentity?.localId===triggerEl.source.localId)).toBe(true);
    const spApps=state.nativeSpApplications.filter(a=>a.element.data.fields.elementConfigId===101010217);
    expect(spApps.map(a=>a.timeMs)).toEqual([20,1020,2020]);
    expect(spApps.every(a=>a.enhancedExecutorReference===true)).toBe(true);
  });

  it('floors direct SP packets (including wind vortex ast_793) on 35102511 while preserving 3217420 float parity',()=>{
    const runAdapter=(build,amount)=>{
      const localScenario={rulesetId:publicBetaRuleset,build,sourceSnapshot:{id:liveSource},
        cnDamageProfile:{rulesetId:publicBetaRuleset,build,overlimitMasteryDivisor:100,directMasteryDivisor:4000},
        time:{durationMs:2000,fps:60},actors:[{id:actorId,characterId:104001}],enemy:{id:'target'},
        actions:[{id:'skill',actorId,type:'skill',startMs:0,durationMs:1000}]};
      const packet={hitKey:`vortex-${amount}`,actorId,actionId:'skill',targetId:'target',timeMs:100,
        sourceSequencePath:[5,1],sourceIdentity:{asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_793.asset',localId:'0'},
        energy:{mode:'direct',amount,enhanceable:false},generatedMarkEvent:true};
      const adapter=createCnCombatTimelineAdapter({scenario:localScenario,contract:{
        rulesetId:publicBetaRuleset,build,sourceSnapshotId:liveSource,shieldPolicy:'none',scheduling:'native-packets',packets:[packet],
      }});
      return adapter.registry.adaptersByTrack.selfEnergyChange.calculate({
        trackKey:'selfEnergyChange',hit:{hitKey:packet.hitKey,timeMs:100},action:{actionId:'skill',actorId},targetId:'target',
        stateBefore:{selfEnergy:{currentValue:10.25,maxValue:100}},
      });
    };
    expect([0.3,0.6,0.9,1.2,1.5].map(v=>runAdapter(live,v).delta)).toEqual([0,0,0,1,1]);
    expect([0.3,0.6,0.9,1.2,1.5].map(v=>Number(runAdapter(betaBuild,v).delta.toFixed(2)))).toEqual([0.3,0.6,0.9,1.2,1.5]);
  });

  it('executes Ruby 103002 periodic LayerControl triggers (103002440->103002435->103002048) without crashing for grades 0 and 4',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===liveSource);
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
    const hero=resolveCnPlanningSource(planning).heroes.find(row=>row.characterId===103002);
    const skillOf=kind=>hero.actions.find(a=>a.actionKind===kind&&!a.autoTriggeredOnly&&!a.libraryHidden);
    const make=(id,kind,startMs)=>createCnPlanningActionDraft({
      catalog,id,characterId:103002,skillId:skillOf(kind).skillId,startMs,
      ...(kind==='normal-attack'?{normalInputMode:'tap'}:{}),
    });
    const worker=createCnPlanningWorkerRuntime();
    for(const [grade,secondHeavyMs,expectedTriggerId,expectedTickCount] of [[0,6560,103002435,6],[4,6680,103002446,8]]){
      const actions=[
        make('r-h0','charged-attack',0),
        make('r-r1','ultimate',540),
        make('r-a2','normal-attack',6340),
        make('r-h3','charged-attack',secondHeavyMs),
      ];
      const baseline=buildCnNewHeroDefaultBaseline(liveCultivationCatalog,103002,{
        grade,initialEnergy:100,maxHp:1e8,targetToughness:100000,ordinaryCritical:0,
      });
      for(const resultMode of ['edit-fast','full']){
        const response=await worker({
          kind:'cn-planning',
          resultMode,
          bossScope:true,
          options:{
            planning,
            actions,
            teamSlots:[{characterId:103002}],
            baseline,
            observationMs:15000,
          },
        });
        expect(response.ok,`grade=${grade} mode=${resultMode} error=${response.error??''}`).toBe(true);
        if(resultMode==='full'){
          const layers=response.report?.effects?.layers??[];
          const timerTicks=layers.filter(row=>row.kind==='native-owner-time-trigger'&&row.policy==='source-owner-time-loop-layer-control-reference');
          expect(timerTicks,`grade=${grade} should tick trigger ${expectedTriggerId}`).toHaveLength(expectedTickCount);
          expect(timerTicks.every(row=>row.elementId===expectedTriggerId)).toBe(true);
        }
      }
    }
  },60000);
});
