import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnFeedbackProgramSession,createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {projectCnInputControls,assertCnSourceInputAllowed} from '../../simulation/mechanics/cnInputControls';
import {CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_RULESET,CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import heavy from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
import v2OnceFixture from '../../../fixtures/client-intake/cn-v2-once-injection-2451868.json';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101003.json','utf8'));
const program=source.programs.programs.find(program=>program.controlId===10100305&&program.formIndex===0);
const own=program.instructions.find(instruction=>instruction.ordinal===11);
const freeze=source.objects.find(node=>node.data.fields.elementConfigId===101003101);
const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
function execute({controller='hero',executionEntityId,selfSource=false,objects=[freeze],freezeSourceKey=freeze.key}={}){
  const instruction=structuredClone(own);instruction.fields.useSelfSource=selfSource;
  for(const ref of instruction.ownElements??[])if(ref.type==='ConfigTFreezeFrameElementParams')ref.sourceKey=freezeSourceKey;
  const session=createCnFeedbackProgramSession({actorId:'hero',actionId:'A5',skillId:10100305,executionEntityId,
    program:{...program,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],recoveryIdsBySource:{},
    initialOwnClockByOrdinal:{},scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
    freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero','other'],
      singleControlledActorId:controller,nonHeroBackground:false},
    clock:{initialFramePolicy:'main-source-frame',stopAfterFrame:60,mainPlayerLifetime:{configuredFrameCount:61,stopAfterFrame:60},
      initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0,1]},
      remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
        objects,enemyId:'boss',entityFlags:flags}}});
  for(let timeMs=20;timeMs<=2000&&!session.snapshot().stopThresholdReached;timeMs+=20)session.advance({timeMs,
    battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
    fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
  const result=session.finish();return {...result,endMs:result.clockJournal.at(-1).timeMs};
}
it('feeds the real Han A5 own freeze into the original actor clock and records its handled receipt',()=>{
  const actual=execute(),rejected=execute({controller:'other'});
  expect(actual.freezeRequests).toMatchObject([{kind:'actor',id:'hero',elementId:101003101,injectionKind:'own',accepted:true}]);
  expect(actual.endMs).toBeGreaterThan(rejected.endMs);
  expect(actual.receipts[0].clockHandledFreezeSources).toContain(freeze.key);
  expect(rejected.freezeRequests).toEqual([]);
  expect(rejected.journal).toContainEqual(expect.objectContaining({kind:'source-freeze-admission',admitted:false,
    reason:'source-attacker-not-controlling',attackerEntityId:'hero'}));
});
it('freezes the Hero owner for an independent direct Own instead of silently freezing its separate clock',()=>{
  const child=execute({executionEntityId:'independent'}),hero=execute(),offField=execute({executionEntityId:'independent',controller:'other'});
  expect(child.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'independent'}]);
  expect(child.endMs).toBeLessThan(hero.endMs);expect(child.endMs).toBe(offField.endMs);
  expect(offField.freezeRequests).toEqual([]);
});
it('shares prepared freeze definitions while keeping each session executor and control state independent',()=>{
  const objects=snapshotRuntimeDefinition([freeze]);
  const hero=execute({objects}),child=execute({objects,executionEntityId:'independent'}),offField=execute({objects,controller:'other'});
  expect(hero.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'hero'}]);
  expect(child.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'independent'}]);
  expect(child.endMs).toBeLessThan(hero.endMs);expect(offField.freezeRequests).toEqual([]);
});
it('reindexes mutable source records even when a caller has frozen only the outer array',()=>{
  const objects=structuredClone([freeze]);Object.freeze(objects);
  const before=execute({objects});objects[0].source.localId='changed-local-id';
  const sourceKey=`${objects[0].source.assetPath}|${objects[0].source.localId}`;
  const after=execute({objects,freezeSourceKey:sourceKey});
  expect(after.endMs).toBe(before.endMs);expect(after.freezeRequests[0].sourceKey).toBe(sourceKey);
});
it('uses the independent attacker when useSelfSource is authored and applies its non-Hero background rule',()=>{
  const self=execute({executionEntityId:'independent',selfSource:true,controller:'other'});
  expect(self.freezeRequests).toMatchObject([{id:'independent',attackerEntityId:'independent'}]);
  expect(self.endMs).toBe(execute().endMs);
});
it('routes a direct independent Target freeze to the real Hero owner and preserves the current Parse flag copy',()=>{
  const objects=structuredClone(heavy.objects);
  for(const node of objects)if(node.source.type==='ConfigTFreezeFrameElementParams'){
    node.data.fields.freezeSourceIgnoreGlobalScale=true;node.data.fields.freezeTargetIgnoreGlobalScale=false;
  }
  const session=createCnFeedbackProgramSession({actorId:'hero',actionId:'heavy',executionEntityId:'independent',skillId:10101010,
    program:{controlId:10101010,formIndex:0,instructions:[heavy.instruction]},selectedOrdinals:[heavy.instruction.ordinal],
    initialOwnClockByOrdinal:{[heavy.instruction.ordinal]:-1},scenePolicy:'stationary-single-target-assumed-hit',
    freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero'],
      singleControlledActorId:'hero',nonHeroBackground:false},
    clock:{initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0]},
      remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
        objects,enemyId:'boss',entityFlags:flags}}});
  for(let timeMs=20;timeMs<=1000;timeMs+=20)session.advance({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,
    globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,
    executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
  const result=session.finish();
  expect(result.freezeRequests.map(row=>[row.kind,row.id])).toEqual([['actor','hero'],['enemy','boss']]);
  expect(result.freezeRequests.every(row=>row.ignoreGlobalScale===true)).toBe(true);
});

it('gates target damage, 14-frame caster freeze and follow-up input permission by upstream varying-box contact admission',()=>{
  const freeze14=structuredClone(heavy.objects.find(o=>o.source.type==='ConfigTFreezeFrameElementParams'));
  freeze14.data.fields.freezeFrameCount=14;
  freeze14.data.fields.freezeSource=true;
  freeze14.data.fields.freezeTarget=false;
  freeze14.data.fields.interpolateFrameCount=0;
  freeze14.data.fields.freezeSourceIgnoreGlobalScale=false;
  const freezeRef={sourceKey:`${freeze14.source.assetPath}|${freeze14.source.localId}`,type:freeze14.source.type,elementId:freeze14.data.fields.elementConfigId};
  const keyframeInst={
    ordinal:0,behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',startFrame:2,endFrame:12,sourceKey:'kf|0',
    fields:{
      interval:999,maxTargetCount:1,maxTotalCount:1,toOwnMaxCount:1,toOwnInterval:0,lockType:0,verticalFollowTarget:false,
      keyFrameDatas:[
        {fields:{frame:0,position:{x:0,y:1,z:2},size:{x:2,y:2,z:2},angle:0,vecParam:{x:0,y:0,z:0}}},
        {fields:{frame:8,position:{x:0,y:1,z:8},size:{x:2,y:2,z:2},angle:0,vecParam:{x:0,y:0,z:0}}},
      ],
    },
    targetElements:[{sourceKey:'dmg|0',type:'ConfigTDamageElementParams',elementId:999001},freezeRef],
    ownElements:[],
  };
  const ignoreInst={
    ordinal:1,behaviorType:'ConfigInputIgnoreData',opcode:'input-ignore',startFrame:0,endFrame:16,sourceKey:'ign|1',
    fields:{
      independentUse:false,ignoreAll:false,enableWhenTimeline:false,
      ignoreMove:false,ignoreJump:false,ignoreAttack:true,ignoreEvade:false,ignoreSkill:true,
      ignoreUltimateSkill:false,ignorePetSkill:false,ignorePetCatch:false,ignoreJointStrikeSkill:false,
      ignoreLookAt:false,ignoreSwitchHero:false,
    },
  };
  const runScenario=enemyZ=>{
    const session=createCnFeedbackProgramSession({
      actorId:'hero',actionId:'A1',skillId:10101010,
      program:{controlId:10101010,formIndex:0,instructions:[keyframeInst,ignoreInst]},
      selectedOrdinals:[0,1],recoveryIdsBySource:{},initialOwnClockByOrdinal:{0:-1},
      scenePolicy:'source-keyframe-contact-admission',interruptAtEnd:true,
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        targets:[{targetId:'boss',shape:'sphere',center:{x:0,y:1,z:enemyZ},radius:0.5}],
      },
      freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero'],
        singleControlledActorId:'hero',nonHeroBackground:false},
      clock:{
        initialFramePolicy:'main-source-frame',stopAfterFrame:20,mainPlayerLifetime:{configuredFrameCount:21,stopAfterFrame:20},
        initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0,1]},
        remainderSeconds:0,ticks:[],
        freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
          objects:[freeze14],enemyId:'boss',entityFlags:flags},
      },
    });
    for(let timeMs=20;timeMs<=1200&&!session.snapshot().stopThresholdReached;timeMs+=20){
      session.advance({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:0.02,globalScale:1,globalDeltaSeconds:0.02,
        localDeltaSeconds:0.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
    }
    const result=session.finish();
    const scenario={build:CN_PUBLIC_BETA_BUILD,rulesetId:CN_PUBLIC_BETA_RULESET,sourceSnapshot:{id:CN_PUBLIC_BETA_SOURCE_ID},
      actors:[{id:'hero'}],actions:[{id:'A1',actorId:'hero',skillId:10101010}]};
    const controls=projectCnInputControls({
      scenario,operations:result.unhandled,
      contract:{inputControls:{policy:'source-skill-timeline-input-reference',cameraPolicy:'disabled-skill-timeline-reference',
        controllingActorPolicy:'single-actor-reference',inKiBoBattle:false,sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID}},
    });
    return {result,controls,admittedEvents:result.events.filter(e=>e.targetAdmitted),ignoreEndMs:controls.ignoreWindows[0].endMs};
  };

  const earlyHit=runScenario(2);
  const lateHit=runScenario(7.5);
  const fullMiss=runScenario(25);

  // Early hit admits on first active frame (frame 2), triggers 14-frame freeze, delaying ignoreWindow release.
  expect(earlyHit.admittedEvents).toHaveLength(1);
  expect(earlyHit.admittedEvents[0].contactAdmission).toMatchObject({eligible:true,geometryObserved:true,reason:'geometry-hit',localFrame:0});
  expect(earlyHit.result.freezeRequests).toHaveLength(1);
  expect(earlyHit.result.freezeRequests[0]).toMatchObject({kind:'actor',id:'hero',remaining:14,accepted:true});

  // Late hit misses early frames (no early damage/freeze), then hits on a later frame as the box moves to z=7.5!
  expect(lateHit.admittedEvents).toHaveLength(1);
  expect(lateHit.admittedEvents[0].contactAdmission.localFrame).toBeGreaterThan(0);
  expect(lateHit.admittedEvents[0].timeMs).toBeGreaterThan(earlyHit.admittedEvents[0].timeMs);
  expect(lateHit.result.freezeRequests).toHaveLength(1);
  expect(lateHit.result.freezeRequests[0].timeMs).toBe(lateHit.admittedEvents[0].timeMs);

  // Full miss emits 0 target hits and 0 freeze requests, so input ignore releases earlier than earlyHit.
  expect(fullMiss.admittedEvents).toEqual([]);
  expect(fullMiss.result.freezeRequests).toEqual([]);
  expect(fullMiss.ignoreEndMs).toBeLessThan(earlyHit.ignoreEndMs);

  // Same follow-up input timestamp (>= miss release, still inside early-hit freeze-extended ignore window):
  // allowed on miss (no freeze), blocked on early hit (14-frame freeze still holding ignore window)!
  const followUpMs=earlyHit.controls.ignoreWindows[0].blockedUpdateTimes.find(t=>t>=fullMiss.ignoreEndMs);
  expect(followUpMs).toBeGreaterThanOrEqual(fullMiss.ignoreEndMs);
  expect(followUpMs).toBeLessThan(earlyHit.ignoreEndMs);
  expect(()=>assertCnSourceInputAllowed({controls:fullMiss.controls,actorId:'hero',timeMs:followUpMs,inputType:1})).not.toThrow();
  expect(()=>assertCnSourceInputAllowed({controls:earlyHit.controls,actorId:'hero',timeMs:followUpMs,inputType:1})).toThrow('来源输入屏蔽');
  expect(()=>assertCnSourceInputAllowed({controls:earlyHit.controls,actorId:'hero',timeMs:earlyHit.ignoreEndMs,inputType:1})).not.toThrow();
});

it('keeps V2 once-injection 11200213 admitted under source-keyframe-contact-admission without KeyFrame over-rejection',()=>{
  const entry=v2OnceFixture.entries.find(row=>row.skillId===11200213);
  const inst=entry.instructions[0];
  const runV2=scenePolicy=>{
    const runner=createCnV2ProgramRunner({
      actorId:'hero',actionId:'Q',skillId:11200213,enemyId:'target',
      program:{controlId:11200213,formIndex:0,instructions:[inst]},
      selectedOrdinals:[inst.ordinal],recoveryIdsBySource:{},initialOwnClockByOrdinal:{[inst.ordinal]:-1},
      scenePolicy,
    });
    const events=[],receipts=[],unhandled=[];
    for(let frame=0;frame<=inst.endFrame;frame++){
      const step=runner.advanceFrame({frameIndex:frame,timeMs:frame*20,battleTimeSeconds:(frame*20)/1000,
        fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[frame,0]});
      events.push(...step.events);receipts.push(...step.receipts);unhandled.push(...step.unhandled);
    }
    return {events,receipts,unhandled};
  };

  const fixedRef=runV2('stationary-single-target-assumed-hit');
  const keyframePolicy=runV2('source-keyframe-contact-admission');
  expect(fixedRef.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  expect(fixedRef.events.find(e=>e.targetAdmitted).targetElements.map(e=>e.elementId)).toContain(112002105);
  expect(fixedRef.receipts).toHaveLength(1);

  expect(keyframePolicy.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  const admitted=keyframePolicy.events.find(e=>e.targetAdmitted);
  expect(admitted.targetElements.map(e=>e.elementId)).toContain(112002105);
  expect(admitted.targetId).toBe('target');
  expect(admitted.contactAdmission).toMatchObject({
    eligible:true,pending:false,status:'assumed-hit',
    policy:'stationary-single-target-assumed-hit',geometryObserved:false,
    reason:'non-keyframe-v2-fixed-reference',
  });
  expect(keyframePolicy.receipts).toHaveLength(1);
  expect(keyframePolicy.unhandled).toEqual([]);
});

it('reports strict missing geometry as explicit pending (never fake miss) and binds admission, damage and enemy freeze to the same enemyId',()=>{
  const freeze14=structuredClone(heavy.objects.find(o=>o.source.type==='ConfigTFreezeFrameElementParams'));
  freeze14.data.fields.freezeFrameCount=14;
  freeze14.data.fields.freezeSource=true;
  freeze14.data.fields.freezeTarget=true;
  freeze14.data.fields.interpolateFrameCount=0;
  freeze14.data.fields.freezeSourceIgnoreGlobalScale=false;
  const freezeRef={sourceKey:`${freeze14.source.assetPath}|${freeze14.source.localId}`,type:freeze14.source.type,elementId:freeze14.data.fields.elementConfigId};
  const keyframeInst={
    ordinal:0,behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',startFrame:2,endFrame:6,sourceKey:'kf|0',
    fields:{
      interval:999,maxTargetCount:1,maxTotalCount:1,toOwnMaxCount:1,toOwnInterval:0,lockType:0,verticalFollowTarget:false,
      keyFrameDatas:[{fields:{frame:0,position:{x:0,y:1,z:2},size:{x:2,y:2,z:2},angle:0,vecParam:{x:0,y:0,z:0}}}],
    },
    targetElements:[{sourceKey:'dmg|0',type:'ConfigTDamageElementParams',elementId:999001},freezeRef],
    ownElements:[],
  };
  const runCase=({scenePolicy='source-keyframe-contact-admission',enemyContactGeometry})=>{
    const session=createCnFeedbackProgramSession({
      actorId:'hero',actionId:'A1',skillId:10101010,enemyId:'boss',
      program:{controlId:10101010,formIndex:0,instructions:[keyframeInst]},
      selectedOrdinals:[0],recoveryIdsBySource:{},initialOwnClockByOrdinal:{0:-1},
      scenePolicy,interruptAtEnd:true,
      ...(enemyContactGeometry!==undefined?{enemyContactGeometry}:{}),
      freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero'],
        singleControlledActorId:'hero',nonHeroBackground:false},
      clock:{
        initialFramePolicy:'main-source-frame',stopAfterFrame:10,mainPlayerLifetime:{configuredFrameCount:11,stopAfterFrame:10},
        initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0,1]},
        remainderSeconds:0,ticks:[],
        freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
          objects:[freeze14],enemyId:'boss',entityFlags:flags},
      },
    });
    for(let timeMs=20;timeMs<=600&&!session.snapshot().stopThresholdReached;timeMs+=20){
      session.advance({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:0.02,globalScale:1,globalDeltaSeconds:0.02,
        localDeltaSeconds:0.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
    }
    return session.finish();
  };

  // 1) Strict mode with no geometry -> explicit pending in unhandled & journal, NOT silent real miss
  const strictMissing=runCase({scenePolicy:'source-keyframe-contact-admission'});
  expect(strictMissing.events.filter(e=>e.targetAdmitted)).toEqual([]);
  expect(strictMissing.freezeRequests).toEqual([]);
  expect(strictMissing.unhandled).toContainEqual(expect.objectContaining({
    reason:'keyframe-contact-geometry-pending',pendingReason:'contact-geometry-missing',
  }));
  expect(strictMissing.journal).toContainEqual(expect.objectContaining({
    kind:'keyframe-contact-admission-pending',pending:true,pendingReason:'contact-geometry-missing',
  }));

  // 2) Overlapping decoy collider while real 'boss' misses -> 0 damage and 0 freeze on 'boss'!
  const decoyOnlyOverlap=runCase({
    enemyContactGeometry:{
      pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
      targets:[
        {targetId:'decoy',shape:'sphere',center:{x:0,y:1,z:2},radius:0.5},
        {targetId:'boss',shape:'sphere',center:{x:0,y:1,z:30},radius:0.5},
      ],
    },
  });
  expect(decoyOnlyOverlap.events.filter(e=>e.targetAdmitted)).toEqual([]);
  expect(decoyOnlyOverlap.freezeRequests).toEqual([]);
  expect(decoyOnlyOverlap.unhandled).toEqual([]);
  expect(decoyOnlyOverlap.events[0].contactAdmission).toMatchObject({
    eligible:false,pending:false,status:'miss',reason:'geometry-miss',expectedTargetId:'boss',admittedTargetId:null,
  });

  // 3) Only decoy collider supplied (expected 'boss' collider missing) -> explicit pending, never admits 'boss'!
  const missingBossCollider=runCase({
    enemyContactGeometry:{
      pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
      targets:[{targetId:'decoy',shape:'sphere',center:{x:0,y:1,z:2},radius:0.5}],
    },
  });
  expect(missingBossCollider.events.filter(e=>e.targetAdmitted)).toEqual([]);
  expect(missingBossCollider.freezeRequests).toEqual([]);
  expect(missingBossCollider.unhandled).toContainEqual(expect.objectContaining({
    reason:'keyframe-contact-geometry-pending',pendingReason:'expected-target-collider-missing',
  }));

  // 4) Real 'boss' overlaps -> targetId='boss' bound on admitted event AND freezes both hero and 'boss'
  const bossHit=runCase({
    enemyContactGeometry:{
      pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
      targets:[
        {targetId:'decoy',shape:'sphere',center:{x:0,y:1,z:30},radius:0.5},
        {targetId:'boss',shape:'sphere',center:{x:0,y:1,z:2},radius:0.5},
      ],
    },
  });
  expect(bossHit.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  expect(bossHit.events.find(e=>e.targetAdmitted).targetId).toBe('boss');
  expect(bossHit.freezeRequests.map(r=>[r.kind,r.id])).toEqual([['actor','hero'],['enemy','boss']]);
});

it('wires single-target contactAdmission through production Worker/planning entry with V2+KeyFrame coexistence, freeze and follow-up input permission',async()=>{
  const runWorker=async({characterId,actions,contactAdmission})=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    try{
      const [{createCurrentCnPlanning,createCnPlanningActionDraft,resolveCnPlanningSource},{CN_PLANNING_REFERENCE_BASELINE:defaults},{createCnPlanningWorkerRuntime}]=await Promise.all([
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../features/workbench/cnPlanningWorkerRuntime'),
      ]);
      const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
      const worker=createCnPlanningWorkerRuntime();
      return await worker({
        kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{
          actions:actions.map(a=>createCnPlanningActionDraft({catalog,characterId,...a})),
          planning,teamSlots:[{characterId}],
          baseline:{...defaults,nativePanel:true,initialEnergy:100,maxHp:10000000},
          observationMs:8000,
          ...(contactAdmission!==undefined?{contactAdmission}:{}),
        },
      });
    }finally{
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  };

  // Part 1: Real public-beta 112001 Q (11200113) contains BOTH KeyFrame+Freeze (112001241/112001243) AND V2 (112001245) in one skill!
  const qActions=[{id:'Q',skillId:11200113,startMs:0}];
  const qFixed=await runWorker({characterId:112001,actions:qActions});
  const qHit=await runWorker({
    characterId:112001,actions:qActions,
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:2,z:2.5},radius:0.5},
      },
    },
  });
  const qMissKf=await runWorker({
    characterId:112001,actions:qActions,
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:2,z:30},radius:0.5},
      },
    },
  });
  const qStrictPending=await runWorker({
    characterId:112001,actions:qActions,
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission'},
  });

  expect(qFixed.ok,qFixed.error).toBe(true);
  expect(qHit.ok,qHit.error).toBe(true);
  expect(qMissKf.ok,qMissKf.error).toBe(true);
  expect(qStrictPending.ok,qStrictPending.error).toBe(true);
  expect(qFixed.report.contactAdmission).toMatchObject({
    policy:'stationary-single-target-assumed-hit',mode:'fixed-reference-assumed-hit',
    enemyId:'target',geometryProvided:false,evidenceGap:'contact-geometry-missing',
  });
  expect(qHit.report.contactAdmission).toMatchObject({
    policy:'source-keyframe-contact-admission',mode:'single-target-geometry-bound',
    enemyId:'target',geometryProvided:true,
  });
  expect(qStrictPending.report.contactAdmission).toMatchObject({
    policy:'source-keyframe-contact-admission',mode:'strict-geometry-pending',
    enemyId:'target',geometryProvided:false,evidenceGap:'contact-geometry-missing',
  });

  const hpDeltas=res=>res.report.deltas.filter(d=>d.trackKey==='enemyHpDamage');
  const qHitTotal=hpDeltas(qHit).reduce((s,d)=>s+d.delta,0);
  const qMissKfTotal=hpDeltas(qMissKf).reduce((s,d)=>s+d.delta,0);
  const qFixedTotal=hpDeltas(qFixed).reduce((s,d)=>s+d.delta,0);

  // Standard fixed reference and in-range KeyFrame geometry match on both KeyFrame+V2 hits and freezes:
  expect(qHitTotal).toBe(qFixedTotal);
  expect(qHit.report.effects.freeze.some(f=>f.kind==='actor'&&f.id==='actor-112001')).toBe(true);
  expect(qHit.report.effects.freeze.some(f=>f.kind==='enemy'&&f.id==='target')).toBe(true);
  // Out-of-range KeyFrame misses drop KeyFrame damage & KeyFrame freezes, while V2 hits (112001245) still coexist and deal damage!
  expect(qMissKf.report.effects.freeze).toEqual([]);
  expect(qMissKfTotal).toBeGreaterThan(0);
  expect(qMissKfTotal).toBeLessThan(qHitTotal);
  expect(hpDeltas(qMissKf).length).toBeLessThan(hpDeltas(qHit).length);
  // Strict mode without geometry records explicit pending in unhandled.programOperations (never silent fake miss), while V2 still executes!
  expect(qStrictPending.report.unhandled.programOperations).toContainEqual(expect.objectContaining({
    reason:'keyframe-contact-geometry-pending',pendingReason:'contact-geometry-missing',
  }));
  expect(qStrictPending.report.effects.freeze).toEqual([]);
  expect(hpDeltas(qStrictPending).reduce((s,d)=>s+d.delta,0)).toBe(qMissKfTotal);

  // Part 2: Real public-beta 112001 E (11200112, 18-frame hitstop freeze) -> early hit vs miss shifts action completion & real follow-up input permission!
  const eHit=await runWorker({
    characterId:112001,actions:[{id:'E',skillId:11200112,startMs:0}],
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:2},radius:1.5},
      },
    },
  });
  const eMiss=await runWorker({
    characterId:112001,actions:[{id:'E',skillId:11200112,startMs:0}],
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:30},radius:0.5},
      },
    },
  });
  expect(eHit.ok,eHit.error).toBe(true);
  expect(eMiss.ok,eMiss.error).toBe(true);
  expect(hpDeltas(eHit).length).toBeGreaterThan(0);
  expect(hpDeltas(eMiss)).toEqual([]);
  expect(eHit.report.effects.freeze.some(f=>f.kind==='actor'&&f.id==='actor-112001')).toBe(true);
  expect(eHit.report.effects.freeze.some(f=>f.kind==='enemy'&&f.id==='target')).toBe(true);
  expect(eMiss.report.effects.freeze).toEqual([]);

  const hitEndMs=eHit.report.mainSkillLifecycles.find(a=>a.actionId==='E').stoppedAtMs;
  const missEndMs=eMiss.report.mainSkillLifecycles.find(a=>a.actionId==='E').stoppedAtMs;
  expect(hitEndMs).toBeGreaterThan(missEndMs);
  const hitAllowStartMs=eHit.report.interruptWindows.find(w=>w.actionId==='E'&&w.inputPermissions?.normalAttack===true).startMs;
  const missAllowStartMs=eMiss.report.interruptWindows.find(w=>w.actionId==='E'&&w.inputPermissions?.normalAttack===true).startMs;
  expect(hitAllowStartMs).toBeGreaterThan(missAllowStartMs);

  // Schedule a real follow-up normal attack (11200101) at missAllowStartMs (when InterruptSkill allowAttack opens on miss):
  // On miss (no freeze), the allowAttack permission window is already open -> follow-up succeeds!
  // On hit (18-frame freeze delays frame 86), allowAttack has NOT opened yet -> follow-up at missAllowStartMs is rejected!
  const followUpOnMiss=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:missAllowStartMs}],
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:30},radius:0.5},
      },
    },
  });
  const followUpOnHitEarly=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:missAllowStartMs}],
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:2},radius:1.5},
      },
    },
  });
  const followUpOnHitAfterFreeze=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:hitAllowStartMs}],
    contactAdmission:{
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:2},radius:1.5},
      },
    },
  });
  expect(followUpOnMiss.ok,followUpOnMiss.error).toBe(true);
  expect(followUpOnHitEarly.ok).toBe(false);
  expect(followUpOnHitAfterFreeze.ok,followUpOnHitAfterFreeze.error).toBe(true);

  // Part 3 (Round-2 P1): Strict missing geometry must NEVER approve follow-up input at 1440ms as verified legal execution,
  // in EITHER single-actor OR team planning, while preserving verified prefix & diagnostics when no follow-up crosses the boundary!
  const eStrictOnly=await runWorker({
    characterId:112001,actions:[{id:'E',skillId:11200112,startMs:0}],
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission'},
  });
  expect(eStrictOnly.ok,eStrictOnly.error).toBe(true);
  expect(eStrictOnly.report.unhandled.programOperations).toContainEqual(expect.objectContaining({
    reason:'keyframe-contact-geometry-pending',pendingReason:'contact-geometry-missing',affectsActorFreeze:true,
  }));
  expect(eStrictOnly.report.inputControls.pendingFreezeWindows.length).toBeGreaterThan(0);
  expect(eStrictOnly.report.inputControls.pendingFreezeWindows[0]).toMatchObject({
    actionId:'E',actorId:'actor-112001',pendingReason:'contact-geometry-missing',policy:'source-keyframe-contact-freeze-pending',
  });

  // Single-actor three-state check with serializable samples: known miss (ok), known hit (rejected -> next 1780ms), strict pending (rejected as pending freeze), fixed-ref (assumed hit)
  const samplesMiss={samples:[{timeMs:0,pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:30},radius:0.5}}]};
  const samplesHit={samples:[{timeMs:0,pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},target:{targetId:'target',shape:'sphere',center:{x:0,y:1.5,z:2},radius:1.5}}]};
  const followUpStrictPending=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:missAllowStartMs}],
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission'},
  });
  const followUpSamplesMiss=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:missAllowStartMs}],
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission',enemyContactGeometry:samplesMiss},
  });
  const followUpSamplesHit=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:missAllowStartMs}],
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission',enemyContactGeometry:samplesHit},
  });
  const followUpFixedRef=await runWorker({
    characterId:112001,
    actions:[{id:'E',skillId:11200112,startMs:0},{id:'A1',skillId:11200101,startMs:hitAllowStartMs}],
  });
  expect(followUpSamplesMiss.ok,followUpSamplesMiss.error).toBe(true);
  expect(followUpSamplesHit.ok).toBe(false);
  expect(followUpSamplesHit.error).toContain(`${hitAllowStartMs}ms`);
  expect(followUpStrictPending.ok).toBe(false);
  expect(followUpStrictPending.error).toContain('输入许可待定');
  expect(followUpStrictPending.error).toContain('未证实接触的卡肉冻结');
  expect(followUpFixedRef.ok,followUpFixedRef.error).toBe(true);
  expect(followUpFixedRef.report.contactAdmission).toMatchObject({policy:'stationary-single-target-assumed-hit',mode:'fixed-reference-assumed-hit'});

  // Team three-state verification via production createCnPlanningWorkerRuntime (112001 + 101010)
  const runTeamWorker=async({actions,contactAdmission})=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    try{
      const [{createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,resolveCnPlanningSource},{CN_PLANNING_REFERENCE_BASELINE:defaults},{createCnPlanningWorkerRuntime}]=await Promise.all([
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../features/workbench/cnPlanningWorkerRuntime'),
      ]);
      const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
      const worker=createCnPlanningWorkerRuntime();
      return await worker({
        kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{
          actions:actions.map(a=>a.type==='switch'
            ? createCnPlanningSwitchDraft({id:a.id,targetCharacterId:a.targetCharacterId,startMs:a.startMs})
            : createCnPlanningActionDraft({catalog,characterId:a.characterId,...a})),
          planning,teamSlots:[{characterId:112001},{characterId:101010}],
          initialActorId:'actor-112001',
          baseline:{...defaults,nativePanel:true,initialEnergy:100,maxHp:10000000},
          observationMs:8000,
          ...(contactAdmission!==undefined?{contactAdmission}:{}),
        },
      });
    }finally{
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  };
  const teamSkillActions=[
    {id:'E',characterId:112001,skillId:11200112,startMs:0},
    {id:'A1',characterId:112001,skillId:11200101,startMs:missAllowStartMs},
  ];
  const teamMiss=await runTeamWorker({actions:teamSkillActions,contactAdmission:{scenePolicy:'source-keyframe-contact-admission',enemyContactGeometry:samplesMiss}});
  const teamHit=await runTeamWorker({actions:teamSkillActions,contactAdmission:{scenePolicy:'source-keyframe-contact-admission',enemyContactGeometry:samplesHit}});
  const teamStrictPending=await runTeamWorker({actions:teamSkillActions,contactAdmission:{scenePolicy:'source-keyframe-contact-admission'}});
  const teamSwitchStrictPending=await runTeamWorker({
    actions:[
      {id:'E',characterId:112001,skillId:11200112,startMs:0},
      {id:'SW',type:'switch',targetCharacterId:101010,startMs:missAllowStartMs},
    ],
    contactAdmission:{scenePolicy:'source-keyframe-contact-admission'},
  });
  expect(teamMiss.ok,teamMiss.error).toBe(true);
  expect(teamHit.ok).toBe(false);
  expect(teamHit.error).toContain(`${hitAllowStartMs}ms`);
  expect(teamStrictPending.ok).toBe(false);
  expect(teamStrictPending.error).toContain('输入许可待定');
  expect(teamSwitchStrictPending.ok).toBe(false);
  expect(teamSwitchStrictPending.error).toContain('离场与输入时钟待定');
},120000);

it('does not mark pending before native firstFrame when serializable samples start at the first active contact frame, while still suspending on active-frame missing geometry',()=>{
  const freeze14=structuredClone(heavy.objects.find(o=>o.source.type==='ConfigTFreezeFrameElementParams'));
  freeze14.data.fields.freezeFrameCount=14;
  freeze14.data.fields.freezeSource=true;
  freeze14.data.fields.freezeTarget=true;
  freeze14.data.fields.interpolateFrameCount=0;
  freeze14.data.fields.freezeSourceIgnoreGlobalScale=false;
  const freezeRef={sourceKey:`${freeze14.source.assetPath}|${freeze14.source.localId}`,type:freeze14.source.type,elementId:freeze14.data.fields.elementConfigId};
  const delayedFirstKeyFrameInst={
    ordinal:0,behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',startFrame:0,endFrame:6,sourceKey:'kf-first2|0',
    fields:{
      interval:999,maxTargetCount:1,maxTotalCount:1,toOwnMaxCount:1,toOwnInterval:0,lockType:0,verticalFollowTarget:false,
      keyFrameDatas:[{fields:{frame:2,position:{x:0,y:1,z:2},size:{x:2,y:2,z:2},angle:0,vecParam:{x:0,y:0,z:0}}}],
    },
    targetElements:[{sourceKey:'dmg|0',type:'ConfigTDamageElementParams',elementId:999001},freezeRef],
    ownElements:[],
  };
  const runWithFirstSampleAt=sampleTimeMs=>{
    const runner=createCnV2ProgramRunner({
      actorId:'hero',actionId:'A1',skillId:10101010,enemyId:'boss',
      program:{controlId:10101010,formIndex:0,instructions:[delayedFirstKeyFrameInst]},
      selectedOrdinals:[0],recoveryIdsBySource:{},initialOwnClockByOrdinal:{0:-1},
      scenePolicy:'source-keyframe-contact-admission',
      enemyContactGeometry:{
        samples:[{
          timeMs:sampleTimeMs,
          pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
          target:{targetId:'boss',shape:'sphere',center:{x:0,y:1,z:2},radius:0.5},
        }],
      },
      clock:{freezeFeedback:{objects:[freeze14],enemyId:'boss'}},
    });
    const events=[],unhandled=[],journal=[];
    for(let frame=0;frame<=6;frame++){
      const step=runner.advanceFrame({frameIndex:frame,timeMs:frame*20,battleTimeSeconds:(frame*20)/1000,
        fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[frame,0]});
      events.push(...step.events);unhandled.push(...step.unhandled);journal.push(...step.journal);
    }
    return {events,unhandled,journal};
  };

  // Positive (Reviewer P2 repro): samples start at 40ms (frame 2 = firstFrame) -> frames 0..1 are before-first-keyframe (NOT pending),
  // so frame 2 deterministically evaluates the overlapping sample and hits!
  const sampleAtFirstFrame=runWithFirstSampleAt(40);
  expect(sampleAtFirstFrame.unhandled).toEqual([]);
  expect(sampleAtFirstFrame.events.slice(0,2).every(e=>e.contactAdmission?.status==='before-first-keyframe'&&e.contactAdmission?.pending===false)).toBe(true);
  expect(sampleAtFirstFrame.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  expect(sampleAtFirstFrame.events.find(e=>e.targetAdmitted)).toMatchObject({
    timeMs:40,targetId:'boss',contactAdmission:{eligible:true,pending:false,status:'hit',reason:'geometry-hit',localFrame:2},
  });

  // Negative: samples only start at 80ms (frame 4), leaving active contact frame 2 (40ms) without geometry ->
  // frame 2 marks pending (with affectsActorFreeze=true) and suspends the window so frame 4 cannot pretend a clean hit!
  const missingActiveFrame=runWithFirstSampleAt(80);
  expect(missingActiveFrame.events.filter(e=>e.targetAdmitted)).toEqual([]);
  expect(missingActiveFrame.unhandled).toContainEqual(expect.objectContaining({
    timeMs:40,reason:'keyframe-contact-geometry-pending',pendingReason:'contact-geometry-missing',
    affectsActorFreeze:true,freezeFrameCount:14,
  }));
});
