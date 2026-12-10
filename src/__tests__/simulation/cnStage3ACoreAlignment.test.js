import {afterEach,describe,expect,it,vi} from 'vitest';
import {createCnFeedbackProgramSession,createCnFreezeElementConsumer} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
import {createCnWeakBreakRuntime} from '../../simulation/mechanics/cnWeakBreakRuntime';
import {resolveCnKeyFrameContactAdmission} from '../../simulation/mechanics/cnCollisionGeometry';
import {validateCnElementGetSpRequest} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import weakBreakRef from '../../data/cnWeakBreakReference.json';
import enemyCatalog from '../../data/cn3217420EnemyCatalog.json';

async function runPublicBetaWorker({
  actions,
  teamSlots=[{characterId:101010}],
  initialActorId,
  baselineOverrides={},
  baselinesByCharacter,
  petDeployments,
  petCommands,
  targetAvailableAtMs,
  observationMs=16000,
}){
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [
      {createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,resolveCnPlanningSource},
      {CN_PLANNING_REFERENCE_BASELINE:defaults},
      {createCnPlanningWorkerRuntime},
      {getCnPetCommandAction},
    ]=await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPetPlanning'),
    ]);
    const planning=createCurrentCnPlanning();
    const {catalog}=resolveCnPlanningSource(planning);
    const baseline={...defaults,initialEnergy:100,maxHp:10000000,...baselineOverrides};
    const resolvedActions=typeof actions==='function'
      ?actions({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft,getCnPetCommandAction})
      :actions;
    const worker=createCnPlanningWorkerRuntime();
    return await worker({
      kind:'cn-planning',
      bossScope:true,
      resultMode:'full',
      options:{
        actions:resolvedActions,
        planning,
        teamSlots,
        ...(initialActorId?{initialActorId}:{}),
        baseline,
        ...(baselinesByCharacter?{baselinesByCharacter}:{}),
        ...(petDeployments?{petDeployments}:{}),
        ...(petCommands?{petCommands}:{}),
        ...(targetAvailableAtMs!==undefined?{targetAvailableAtMs}:{}),
        observationMs,
      },
    });
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
}

describe('Stage 3A production simulation core alignment',()=>{
  afterEach(()=>{
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('enforces targetAvailableAtMs > 0 (0 hero/pet contact, 0 pet AI, 0 freeze before spawn) while keeping 0ms default unchanged and rejecting invalid values',async()=>{
    const delayed=await runPublicBetaWorker({
      teamSlots:[{characterId:101010}],
      targetAvailableAtMs:5000,
      observationMs:9000,
      petDeployments:[{
        ownerActorId:'actor-101010',petId:500185,petLevel:70,initialSp:0,signatureLevel:1,
        combatAttributes:{1:500,3:200,5:10000,229:300,230:100},
      }],
      petCommands:[],
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'early-A',catalog,characterId:101010,skillId:10101001,startMs:0}),
        createCnPlanningActionDraft({id:'late-A',catalog,characterId:101010,skillId:10101001,startMs:5200}),
      ],
    });
    expect(delayed.ok,delayed.error).toBe(true);
    const enemyHitsBefore=delayed.report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs<5000);
    const enemyHitsAfter=delayed.report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>=5000);
    const petAiCastsBefore=(delayed.report.nativePets?.receipts??[]).filter(r=>r.kind==='native-pet-skill-start'&&r.timeMs<5000);
    const petAiCastsAfter=(delayed.report.nativePets?.receipts??[]).filter(r=>r.kind==='native-pet-skill-start'&&r.timeMs>=5000);
    expect(enemyHitsBefore).toEqual([]);
    expect(petAiCastsBefore).toEqual([]);
    expect(enemyHitsAfter.length).toBeGreaterThan(0);
    expect(petAiCastsAfter.length).toBeGreaterThan(0);
    const enemyFreezesBefore=(delayed.report.cnActionProgramRuns?.freezeRequests??[]).filter(r=>r.timeMs<5000);
    expect(enemyFreezesBefore).toEqual([]);

    // Default 0ms hits immediately on fixed dummy
    const immediate=await runPublicBetaWorker({
      teamSlots:[{characterId:101010}],
      observationMs:3000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'immediate-A',catalog,characterId:101010,skillId:10101001,startMs:0}),
      ],
    });
    expect(immediate.ok,immediate.error).toBe(true);
    expect(immediate.report.deltas.some(d=>d.trackKey==='enemyHpDamage'&&d.timeMs<1000)).toBe(true);

    // Negative value rejected
    const invalid=await runPublicBetaWorker({
      teamSlots:[{characterId:101010}],
      targetAvailableAtMs:-20,
      observationMs:2000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'bad-A',catalog,characterId:101010,skillId:10101001,startMs:0}),
      ],
    });
    expect(invalid.ok).toBe(false);

    // Direct contact admission gate check
    const gated=resolveCnKeyFrameContactAdmission({
      instruction:{behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',startFrame:0,fields:{keyFrameDatas:[{fields:{frame:0}}]}},
      frameIndex:0,geometry:null,expectedTargetId:'boss',fallbackPolicy:'stationary-single-target-assumed-hit',
      targetAvailableAtMs:5000,timeMs:1000,
    });
    expect(gated).toMatchObject({eligible:false,pending:false,status:'miss',policy:'target-not-yet-available',reason:'target-before-available-time'});
  },60000);

  it('executes Abyss Star-Gift (17001328 -> 17001329 -> 17001330/17001331) on star-carry + heavy within 3s and gates missing arm, expired window, and 30s CD',async()=>{
    const room34890Preset={enemyId:310001,packId:20000010,level:70,abyssRoomId:34890,spawnObjectId:1500009};
    const common={
      teamSlots:[{characterId:101010},{characterId:101008}],
      initialActorId:'actor-101010',
      baselineOverrides:{initialEnergy:20,targetEnemyPreset:room34890Preset},
    };
    // Positive: switch 101010 -> 101008 at 1000ms (casts 10100821 tag=22), then 101008 heavy (10100810 tag=2) at 2800ms (within 3000ms)
    // Plus second switch + heavy within 30s CD (at 7000ms -> 8800ms) must NOT re-trigger
    const positive=await runPublicBetaWorker({
      ...common,
      observationMs:14000,
      actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft})=>[
        createCnPlanningActionDraft({id:'a1',catalog,characterId:101010,skillId:10101001,startMs:0}),
        createCnPlanningSwitchDraft({id:'sw1',catalog,actorCharacterId:101010,targetCharacterId:101008,startMs:1000}),
        createCnPlanningActionDraft({id:'h1',catalog,characterId:101008,skillId:10100810,startMs:3000}),
        createCnPlanningSwitchDraft({id:'sw2',catalog,actorCharacterId:101008,targetCharacterId:101010,startMs:6000}),
        createCnPlanningActionDraft({id:'h2-cd',catalog,characterId:101010,skillId:10101010,startMs:8600}),
      ],
    });
    expect(positive.ok,positive.error).toBe(true);
    const armed=positive.report.effects.layers.filter(row=>row.kind==='native-abyss-trigger-arm'&&row.elementId===17001328);
    const fired=positive.report.effects.layers.filter(row=>row.kind==='native-abyss-trigger-fire'&&row.elementId===17001329);
    expect(armed.length).toBeGreaterThanOrEqual(2);
    // Fired once at h1 (3000ms), blocked by 30s CD (17001331) at h2-cd (8600ms)
    expect(fired).toHaveLength(1);
    expect(fired[0]).toMatchObject({actorId:'actor-101008',actionId:'h1',elementId:17001329,applied:true});
    const cdBuffs=positive.report.effects.sourceBuffs.filter(b=>b.operation==='apply'&&b.sourceIdentity?.elementConfigId===17001331);
    expect(cdBuffs.map(b=>b.targetId).sort()).toEqual(['actor-101008','actor-101010']);
    const spDeltas=positive.report.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.hitKey?.startsWith('abyss-trigger-sp:17001330'));
    expect(spDeltas.map(d=>d.actorId).sort()).toEqual(['actor-101008','actor-101010']);
    expect(spDeltas.every(d=>d.delta===10)).toBe(true);

    // Negative 1: heavy WITHOUT prior star-carry does NOT fire
    const noArm=await runPublicBetaWorker({
      ...common,
      observationMs:6000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'h-only',catalog,characterId:101010,skillId:10101010,startMs:0}),
      ],
    });
    expect(noArm.ok,noArm.error).toBe(true);
    expect(noArm.report.effects.layers.filter(row=>row.kind==='native-abyss-trigger-fire')).toEqual([]);

    // Negative 2: heavy AFTER 3000ms window expires (switch at 1000ms -> entry ~1540ms, heavy at 5000ms) does NOT fire
    const expired=await runPublicBetaWorker({
      ...common,
      observationMs:9000,
      actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft})=>[
        createCnPlanningActionDraft({id:'a1',catalog,characterId:101010,skillId:10101001,startMs:0}),
        createCnPlanningSwitchDraft({id:'sw1',catalog,actorCharacterId:101010,targetCharacterId:101008,startMs:1000}),
        createCnPlanningActionDraft({id:'h-late',catalog,characterId:101008,skillId:10100810,startMs:5000}),
      ],
    });
    expect(expired.ok,expired.error).toBe(true);
    expect(expired.report.effects.layers.filter(row=>row.kind==='native-abyss-trigger-arm')).toHaveLength(1);
    expect(expired.report.effects.layers.filter(row=>row.kind==='native-abyss-trigger-fire')).toEqual([]);
  },90000);

  it('routes pet 510140201 (types:[1000]) to all 6 team entities, runs 510140102 Stay timer + exit clear, marks 520184002 inert under non-attacking Boss, and compiles capturedModuleSkills with explicit pending diagnostics',async()=>{
    const result=await runPublicBetaWorker({
      teamSlots:[{characterId:101008},{characterId:109002},{characterId:112002}],
      initialActorId:'actor-101008',
      observationMs:9000,
      petDeployments:[
        {
          ownerActorId:'actor-101008',petId:500537,petLevel:70,initialSp:100,signatureLevel:1,
          combatAttributes:{1:500,3:200,5:10000,229:300,230:100},
          capturedModuleSkills:[
            {moduleType:5,subModuleId:0,skillId:536012,skillLv:1},
            {moduleType:5,subModuleId:1,skillId:999999,skillLv:1},
          ],
        },
        {
          ownerActorId:'actor-109002',petId:500933,petLevel:70,initialSp:100,signatureLevel:1,
          combatAttributes:{1:600,3:250,5:12000,229:320,230:110},
          capturedModuleSkills:[
            {moduleType:5,subModuleId:0,skillId:532058,skillLv:1},
          ],
        },
        {
          ownerActorId:'actor-112002',petId:500399,petLevel:70,initialSp:100,signatureLevel:1,
          combatAttributes:{1:450,3:180,5:9000,229:280,230:90},
          capturedModuleSkills:[
            {moduleType:5,subModuleId:0,skillId:532092,skillLv:1},
            {moduleType:5,subModuleId:1,skillId:533041,skillLv:1},
          ],
        },
      ],
      petCommands:[],
      actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft})=>[
        createCnPlanningActionDraft({id:'p-a1',catalog,characterId:101008,skillId:10100801,startMs:0}),
        createCnPlanningSwitchDraft({id:'sw-out',catalog,actorCharacterId:101008,targetCharacterId:109002,startMs:3500}),
        createCnPlanningActionDraft({id:'x-a1',catalog,characterId:109002,skillId:10900201,startMs:6400}),
      ],
    });
    expect(result.ok,result.error).toBe(true);
    const layers=result.report.effects.layers;
    const petMods=result.report.effects.petModifiers??[];
    const allIds=['actor-101008','actor-109002','actor-112002','pet:actor-101008:500537','pet:actor-109002:500933','pet:actor-112002:500399'];

    // 1. 510140201 (types:[1000] on 500399) lands on ALL 6 entities (3 heroes + 3 pets)
    const r510140201Layers=layers.filter(row=>row.elementId===510140201&&row.teamProperty&&row.applied&&row.kind==='native-property-layer-injection');
    expect(new Set(r510140201Layers.map(r=>r.targetEntityId))).toEqual(new Set(allIds));
    const r510140201Mods=petMods.filter(m=>m.nativePetCastId?.includes('5101402')&&m.modifiers?.some(mod=>mod.attributeId===24));
    expect(new Set(r510140201Mods.map(r=>r.targetId))).toEqual(new Set(['cn-source-player:actor-101008',...allIds]));

    // 2. 510140102 (光合作用, Stay timer) ticks while 500537 is on field and clears on owner field exit (clearType=72)
    const photoTicks=layers.filter(row=>row.kind==='native-owner-time-trigger'&&row.elementId===510140102&&row.passed);
    expect(photoTicks.length).toBeGreaterThanOrEqual(2);
    expect(photoTicks.every(row=>row.timeMs<=3500)).toBe(true);
    const photoClears=layers.filter(row=>row.kind==='native-pet-exit-property-clear'&&[510140101,510140103].includes(row.elementId));
    expect(photoClears.map(r=>r.elementId).sort()).toEqual([510140101,510140103]);

    // 3. 520184002 children (520184003 & 520184009) marked inert cleanly under non-attacking Boss (not unimplemented)
    const pendingEffects=result.report.unhandled?.actionEffects??[];
    expect(pendingEffects.some(u=>u.elementId===510140102||u.elementId===520184002)).toBe(false);
    expect(layers.some(row=>row.kind==='native-lock-hp-inert'&&row.elementId===520184009)).toBe(true);
    expect(layers.some(row=>row.kind==='native-receive-damage-trigger-inert'&&row.elementId===520184003)).toBe(true);

    // 4. capturedModuleSkills: 536012 & 532092 replicate to all 6 entities, 532058 applies 15s +10% ATK/DEF to 500933,
    //    533041 (attr=115, calcType=2, value=-1260) applies cleanly to 500399 without falling into unhandled.actionEffects
    const r536012=layers.filter(row=>row.elementId===536012001&&row.teamProperty&&row.applied&&row.kind==='native-property-layer-injection');
    expect(new Set(r536012.map(r=>r.targetEntityId))).toEqual(new Set(allIds));
    const r532092=layers.filter(row=>row.elementId===532092006&&row.teamProperty&&row.applied&&row.kind==='native-property-layer-injection');
    expect(new Set(r532092.map(r=>r.targetEntityId))).toEqual(new Set(allIds));
    expect(layers).toContainEqual(expect.objectContaining({
      elementId:532058003,targetEntityId:'pet:actor-109002:500933',applied:true,
    }));
    expect(layers).toContainEqual(expect.objectContaining({
      elementId:532058004,targetEntityId:'pet:actor-109002:500933',applied:true,
    }));
    expect(result.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-passive-start',nativePetInstanceId:'pet:actor-112002:500399',skillId:533041,
    }));
    expect(layers).toContainEqual(expect.objectContaining({
      elementId:533041001,targetEntityId:'pet:actor-112002:500399',attributeId:115,applied:true,
    }));
    expect(pendingEffects.some(u=>u.elementId===533041001)).toBe(false);

    // 5. Unrecognized capturedModuleSkill 999999 emits explicit pending diagnostic
    const pet500537Report=result.report.nativePets.instances.find(p=>p.petId===500537);
    expect(pet500537Report.capturedModuleSkills).toContainEqual(expect.objectContaining({
      skillId:999999,status:'pending',reason:'captured-module-skill-unmodeled',
    }));
  },90000);

  it('executes public-beta 3217420 Maple 199008413 -> 19900842 cleanly when observation window completes and skips below grade 2',async()=>{
    const grade2=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      baselineOverrides:{nativePanel:1,grade:2,firstPassiveStartup:1},
      observationMs:6000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'maple-H',catalog,characterId:199008,skillId:19900810,startMs:0}),
      ],
    });
    expect(grade2.ok,grade2.error).toBe(true);
    expect(grade2.report.pendingDamageActions).toEqual([]);
    const passiveCasts=grade2.report.effects.layers.filter(row=>row.kind==='native-passive-skill-start'&&row.skillId===19900842);
    expect(passiveCasts.length).toBeGreaterThan(0);
    const extraKeys=new Set((grade2.report.effects.sourceDamageEvents??[]).filter(row=>row.triggerElementId!=null).map(row=>row.hitKey));
    const passiveHits=grade2.report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&!extraKeys.has(d.hitKey)&&passiveCasts.some(c=>d.hitKey.startsWith(`${c.id}:frame:`)));
    expect(passiveHits.length).toBe(passiveCasts.length*4);

    const grade0=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      baselineOverrides:{nativePanel:1,grade:0,firstPassiveStartup:1},
      observationMs:4000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'maple-H-g0',catalog,characterId:199008,skillId:19900810,startMs:0}),
      ],
    });
    expect(grade0.ok,grade0.error).toBe(true);
    expect(grade0.report.effects.layers.filter(row=>row.kind==='native-passive-skill-start')).toEqual([]);
  },60000);

  it('reproduces native FreezeObject.Start (>=) same-entity overwrite (source then target -1, equal-length non-cumulative), preserves source-only and distinct entities, and enforces bullet-own gates',()=>{
    const makeFreezeObj=({freezeSource=true,freezeTarget=true,interpolateFrameCount=2,freezeFrameCount=6}={})=>({
      source:{assetPath:'Assets/Test/ast_199008121.asset',localId:'0',type:'ConfigTFreezeFrameElementParams'},
      data:{fields:{elementConfigId:199008121,freezeFrameCount,freezeSource,freezeTarget,freezeBullet:false,
        freezeSourceIgnoreGlobalScale:true,interpolateFrameCount,maxCount:0,isLasting:false,
        timeScaleCurve:{fields:{warpMode:{rawValue:2},Length:{_serializedValue:'65536',fractionalBits:16},keys:[
          {time:{_serializedValue:'0',fractionalBits:16},value:{_serializedValue:'0',fractionalBits:16},
            inSlope:{_serializedValue:'131072',fractionalBits:16},outSlope:{_serializedValue:'131072',fractionalBits:16}},
          {time:{_serializedValue:'65536',fractionalBits:16},value:{_serializedValue:'65536',fractionalBits:16},
            inSlope:{_serializedValue:'0',fractionalBits:16},outSlope:{_serializedValue:'0',fractionalBits:16}},
        ]}}}},
    });
    const makeRun=({isOwn=true,freezeObj,executionEntityId,useSelfSource=false})=>({
      actorId:'actor-199008',actionId:'act-1',skillId:19900810,nativeSkillId:19900810,
      ...(executionEntityId?{executionEntityId}:{}),
      scenePolicy:'stationary-single-target-assumed-hit',selectedOrdinals:[0],
      program:{instructions:[{
        ordinal:0,sourceKey:'test-key',opcode:executionEntityId?'inject-own':'inject-window',
        behaviorType:executionEntityId?'ConfigInjectToOwnElementBehaviorData':'ConfigInjectToTargetKeyFrameBehaviorData',
        startFrame:0,endFrame:1,
        fields:{
          lockType:{rawValue:0},targetType:{rawValue:1},directInjectTargetType:{rawValue:0},
          elementalType:{rawValue:1023},useSelfSource,removeElementOnEnd:false,
          interval:0,maxTargetCount:1,maxTotalCount:1,toOwnMaxCount:isOwn?1:0,toOwnInterval:0,
          keyFrameDatas:[{fields:{frame:0,position:{x:0,y:0,z:0},size:{x:2,y:2,z:2},angle:0}}],
        },
        ownElements:isOwn?[{sourceKey:'Assets/Test/ast_199008121.asset|0',resolved:true,elementId:199008121,type:'ConfigTFreezeFrameElementParams'}]:[],
        targetElements:isOwn?[{sourceKey:'Assets/Test/ast_199008120.asset|0',resolved:true,elementId:199008120,type:'ConfigTDamageElementParams'}]:
          [{sourceKey:'Assets/Test/ast_199008121.asset|0',resolved:true,elementId:199008121,type:'ConfigTFreezeFrameElementParams'}],
      }]},
      initialOwnClockByOrdinal:{0:-1},
      freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',heroActorIds:['actor-199008'],
        ownerActorId:'actor-199008',singleControlledActorId:'actor-199008',nonHeroBackground:false},
      clock:{initialFramePolicy:'main-source-frame',stopAfterFrame:1,mainPlayerLifetime:{configuredFrameCount:2,stopAfterFrame:1},remainderSeconds:0,
        initialFrame:{timeMs:0,battleTimeSeconds:0,frameIndex:0,executionAllowed:true,fixedDeltaSeconds:1/60,sourceSequencePath:[0,0]},
        freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
          enemyId:'boss-1',objects:[freezeObj],
          entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}}},
    });
    const makeWorld=starts=>{
      const world=createCnSharedFreezeWorld({entityFlags:{
        actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
        enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
      }});
      const origStart=world.start.bind(world);
      return {...world,start:req=>{starts.push(req);return origStart(req);}};
    };
    const countTicksUntilReleased=world=>{
      let ticks=0;
      for(let t=20;t<=1000&&world.snapshot().active>0;t+=20){
        world.beginFrame({timeMs:t,battleTimeSeconds:t/1000,deltaSeconds:0.02,globalScale:1,
          globalDeltaSeconds:0.02,localDeltaSeconds:0.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1});
        ticks++;
      }
      return ticks;
    };

    // 1. Same-entity dual-flag own freeze: source(iFrame=2) then target(iFrame=-1) overwrite same FreezeObject ->
    //    final iFrame === -1, remaining === 6 (equal-length replacement, non-cumulative).
    const dualStarts=[],dualWorld=makeWorld(dualStarts);
    const dualSession=createCnFeedbackProgramSession(makeRun({isOwn:true,freezeObj:makeFreezeObj({freezeSource:true,freezeTarget:true,interpolateFrameCount:2,freezeFrameCount:6})}),undefined,{freezeWorld:dualWorld});
    const dualOut=dualSession.drain();
    dualSession.finish();
    expect(dualStarts.map(r=>[r.kind,r.id,r.frameCount,r.interpolateFrameCount])).toEqual([
      ['actor','actor-199008',6,2],
      ['actor','actor-199008',6,-1],
    ]);
    expect(dualWorld.stateOf({kind:'actor',id:'actor-199008'})).toMatchObject({remaining:6,total:6,interpolateFrameCount:-1});
    expect(dualOut.freezeRequests).toHaveLength(2);
    expect(dualOut.freezeRequests[0]).toMatchObject({
      kind:'actor',id:'actor-199008',freezeRole:'source',interpolateFrameCount:2,configuredInterpolateFrameCount:2,
      sameEntityDualFlag:true,supersededBySameEntityTarget:true,accepted:true,remaining:6,
    });
    expect(dualOut.freezeRequests[1]).toMatchObject({
      kind:'actor',id:'actor-199008',freezeRole:'target',interpolateFrameCount:-1,configuredInterpolateFrameCount:2,
      sameEntityDualFlag:true,replacedExisting:true,previousInterpolateFrameCount:2,previousRemaining:6,accepted:true,remaining:6,
    });
    const dualTicks=countTicksUntilReleased(dualWorld);

    // 2. Source-only own freeze retains configured interpolateFrameCount=2 and takes identical ticks (proves non-cumulative)
    const srcStarts=[],srcWorld=makeWorld(srcStarts);
    const srcSession=createCnFeedbackProgramSession(makeRun({isOwn:true,freezeObj:makeFreezeObj({freezeSource:true,freezeTarget:false,interpolateFrameCount:2,freezeFrameCount:6})}),undefined,{freezeWorld:srcWorld});
    const srcOut=srcSession.drain();
    srcSession.finish();
    expect(srcStarts).toHaveLength(1);
    expect(srcWorld.stateOf({kind:'actor',id:'actor-199008'})).toMatchObject({remaining:6,total:6,interpolateFrameCount:2});
    expect(srcOut.freezeRequests).toHaveLength(1);
    expect(srcOut.freezeRequests[0]).toMatchObject({kind:'actor',id:'actor-199008',freezeRole:'source',interpolateFrameCount:2,accepted:true,remaining:6});
    expect(srcOut.freezeRequests[0].sameEntityDualFlag).toBeUndefined();
    expect(countTicksUntilReleased(srcWorld)).toBe(dualTicks);

    // 3. Direct own with distinct attacker ('actor-199008') and executor ('independent'): both entities frozen independently
    const splitStarts=[],splitWorld=makeWorld(splitStarts);
    const splitSession=createCnFeedbackProgramSession(makeRun({isOwn:true,executionEntityId:'independent',useSelfSource:false,
      freezeObj:makeFreezeObj({freezeSource:true,freezeTarget:true,interpolateFrameCount:2,freezeFrameCount:6})}),undefined,{freezeWorld:splitWorld});
    const splitOut=splitSession.drain();
    splitSession.finish();
    expect(splitWorld.stateOf({kind:'actor',id:'actor-199008'})).toMatchObject({remaining:6,interpolateFrameCount:2});
    expect(splitWorld.stateOf({kind:'actor',id:'independent'})).toMatchObject({remaining:6,interpolateFrameCount:-1});
    expect(splitOut.freezeRequests.map(r=>[r.kind,r.id,r.freezeRole,r.interpolateFrameCount,r.sameEntityDualFlag??false])).toEqual([
      ['actor','actor-199008','source',2,false],
      ['actor','independent','target',-1,false],
    ]);

    // 4. Enemy target hit: actor keeps configured interpolateFrameCount=2, enemy gets -1
    const targetStarts=[],targetWorld=makeWorld(targetStarts);
    const targetSession=createCnFeedbackProgramSession(makeRun({isOwn:false,freezeObj:makeFreezeObj({freezeSource:true,freezeTarget:true,interpolateFrameCount:2,freezeFrameCount:6})}),undefined,{freezeWorld:targetWorld});
    const targetOut=targetSession.drain();
    targetSession.finish();
    expect(targetStarts).toHaveLength(2);
    expect(targetWorld.stateOf({kind:'actor',id:'actor-199008'})).toMatchObject({remaining:6,interpolateFrameCount:2});
    expect(targetWorld.stateOf({kind:'enemy',id:'boss-1'})).toMatchObject({remaining:6,interpolateFrameCount:-1});
    expect(targetOut.freezeRequests.map(r=>[r.kind,r.id,r.freezeRole,r.interpolateFrameCount])).toEqual([
      ['actor','actor-199008','source',2],
      ['enemy','boss-1','target',-1],
    ]);

    // 5. bullet-own support gates: interpolateFrameCount=0 (e.g. 199008121) overwrites natively to -1;
    //    positive interpolateFrameCount>0 on non-companion bullet stays rejected (no unmodeled interpolation expansion);
    //    mismatched attacker/executor stays rejected.
    const runBulletOwn=({interpolateFrameCount,executorEntityId='actor-199008'})=>{
      const freezeObj=makeFreezeObj({freezeSource:true,freezeTarget:true,interpolateFrameCount,freezeFrameCount:6});
      const starts=[],world=makeWorld(starts),output={journal:[],freezeRequests:[]};
      const consume=createCnFreezeElementConsumer({
        run:{actorId:'actor-199008',actionId:'act-1',freezeEntityReference:{
          policy:'source-direct-behavior-owner-control-reference',heroActorIds:['actor-199008'],
          ownerActorId:'actor-199008',singleControlledActorId:'actor-199008',nonHeroBackground:false}},
        config:{enemyId:'boss-1',objects:[freezeObj],entityFlags:{
          actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
          enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}},
        freezeWorld:world,live:new Map(),output,
      });
      const admitted=consume(
        {id:'b-own-1',sourceSequencePath:[0,5,0]},
        {sourceKey:'Assets/Test/ast_199008121.asset|0',type:'ConfigTFreezeFrameElementParams',elementId:199008121},
        {timeMs:0,sourceSequencePath:[0,5,0]},
        null,
        {policy:'source-bullet-own-owner-control-reference',attackerEntityId:'actor-199008',
          executorEntityId,sourceEntityId:'actor-199008',creatorEntityId:'bullet-1',controlSourceSequencePath:[0,5,0]},
      );
      return {admitted,starts,world,output};
    };
    const bulletOwnZero=runBulletOwn({interpolateFrameCount:0});
    expect(bulletOwnZero.admitted).toBe(true);
    expect(bulletOwnZero.world.stateOf({kind:'actor',id:'actor-199008'})).toMatchObject({remaining:6,total:6,interpolateFrameCount:-1});
    expect(bulletOwnZero.output.freezeRequests.map(r=>[r.freezeRole,r.interpolateFrameCount,r.injectionKind])).toEqual([
      ['source',0,'bullet-own'],
      ['target',-1,'bullet-own'],
    ]);
    expect(bulletOwnZero.output.freezeRequests[0].supersededBySameEntityTarget).toBe(true);
    expect(bulletOwnZero.output.freezeRequests[1].replacedExisting).toBe(true);
    expect(countTicksUntilReleased(bulletOwnZero.world)).toBe(dualTicks);

    const bulletOwnPositive=runBulletOwn({interpolateFrameCount:2});
    expect(bulletOwnPositive.admitted).toBe(false);
    expect(bulletOwnPositive.starts).toEqual([]);

    const bulletOwnMismatch=runBulletOwn({interpolateFrameCount:0,executorEntityId:'other-actor'});
    expect(bulletOwnMismatch.admitted).toBe(false);
    expect(bulletOwnMismatch.starts).toEqual([]);
  });

  it('transitions cnWeakBreakRuntime to breaking at toughness 0 only when isCanBreak is true (310057 breaks, 300071 stays none)',()=>{
    const enemy300071=enemyCatalog.enemies.find(e=>e.id===300071);
    const enemy310057=enemyCatalog.enemies.find(e=>e.id===310057);
    expect(enemy300071?.isCanBreak).toBe(false);
    expect(enemy310057?.isCanBreak).toBe(true);

    const runWithBreak=isCanBreak=>{
      const entered=[];
      const scenario={build:'3217420',sourceSnapshot:{id:weakBreakRef.sourceSnapshotId},enemy:{id:'boss',stats:{maxToughness:100,initialToughness:100}}};
      const rt=createCnWeakBreakRuntime({scenario,binding:{policy:'source-template-weak-break-reference',
        sourceSnapshotId:weakBreakRef.sourceSnapshotId,properties:weakBreakRef.properties,
        weakPointElement:null,stepMs:20,localControl:true,grounded:true,rage:false,isCanBreak},
        onEnter:ev=>entered.push(ev)});
      rt.advance({timeMs:20,currentPoint:100});
      rt.afterWeakness({delta:{delta:100},before:{enemyToughness:{currentValue:100}},after:{enemyToughness:{currentValue:0}}},
        {hitKey:'h1',actorId:'actor-1',actionId:'act-1',timeMs:20,sourceSequencePath:[1,2,0],sourceIdentity:{attackerEntityId:'actor-1'}});
      return {snapshot:rt.snapshot(),entered};
    };

    const breakable=runWithBreak(true);
    expect(breakable.snapshot.state).toBe('breaking');
    expect(breakable.snapshot.transitions).toHaveLength(1);
    expect(breakable.entered).toHaveLength(1);

    const unbreakable=runWithBreak(false);
    expect(unbreakable.snapshot.state).toBe('none');
    expect(unbreakable.snapshot.transitions).toEqual([]);
    expect(unbreakable.entered).toEqual([]);
  });

  it('keeps stationary-point-query-from-source-motion-reference bullets (e.g. 11200201) consistent with targetAvailableAtMs > 0 (0 pre-spawn contacts, normal post-spawn hits)',async()=>{
    const result=await runPublicBetaWorker({
      teamSlots:[{characterId:112002}],
      targetAvailableAtMs:3000,
      observationMs:6000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'enis-early',catalog,characterId:112002,skillId:11200201,startMs:0}),
        createCnPlanningActionDraft({id:'enis-late',catalog,characterId:112002,skillId:11200201,startMs:3200}),
      ],
    });
    expect(result.ok,result.error).toBe(true);
    const hitsBefore=result.report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs<3000);
    const hitsAfter=result.report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>=3000);
    expect(hitsBefore).toEqual([]);
    expect(hitsAfter.length).toBeGreaterThan(0);
  },60000);

  it('allows captured-opening-panel to coexist with nativeLoadout=1 and grade>0 without double-counting static stats while preserving dynamic loadout/grade effects and fixed-dummy compatibility',async()=>{
    const set11Gear=[1371711,1371811,1371911,1372011].map(id=>({id,level:10,quality:3,grade:0}));
    const set11GearLv0=[1371711,1371811,1371911,1372011].map(id=>({id,level:0,quality:0,grade:0}));
    const openingPanel={
      kind:'captured-opening-panel',
      source:{kind:'captured-opening-snapshot',sourceSnapshotId:'cn-pc-3217420-planning',line:1},
      propertyPrecision:'float32',
      attributes:[
        {id:1,baseValue:1234.5,percent:0,extraValue:0,baseRawValue:1234.5,effectiveValue:1234.5},
        {id:3,baseValue:321,percent:0,extraValue:0,baseRawValue:321,effectiveValue:321},
        {id:5,baseValue:8765,percent:0,extraValue:0,baseRawValue:8765,effectiveValue:8765},
        {id:7,baseValue:500,percent:0,extraValue:0,baseRawValue:500,effectiveValue:500},
        {id:8,baseValue:15000,percent:0,extraValue:0,baseRawValue:15000,effectiveValue:15000},
        {id:21,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:29,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:51,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:52,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:53,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:54,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:55,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:56,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:57,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:58,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:59,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:60,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:105,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:107,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:222,baseValue:10000,percent:0,extraValue:0,baseRawValue:10000,effectiveValue:10000},
        {id:229,baseValue:250,percent:0,extraValue:0,baseRawValue:250,effectiveValue:250},
        {id:230,baseValue:120,percent:0,extraValue:0,baseRawValue:120,effectiveValue:120},
        {id:231,baseValue:0,percent:0,extraValue:0,baseRawValue:0,effectiveValue:0},
        {id:1001,baseValue:0,percent:0.25,extraValue:0},
        {id:2001,baseValue:0,percent:0,extraValue:150},
      ],
    };
    const mapleActions=({catalog,createCnPlanningActionDraft})=>[
      createCnPlanningActionDraft({id:'maple-H',catalog,characterId:199008,skillId:19900810,startMs:0}),
    ];

    // 1. nativePanel=0 + capturedOpeningPanel + nativeLoadout=1 + grade=2
    const withPanelZero=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:6000,
      baselineOverrides:{
        nativePanel:0,nativeLoadout:1,grade:2,firstPassiveStartup:1,
        referenceCharacterLevel:70,nativeEquipment:set11Gear,
        capturedOpeningPanel:openingPanel,
      },
      actions:mapleActions,
    });
    expect(withPanelZero.ok,withPanelZero.error).toBe(true);
    const panelZeroAttrs=withPanelZero.report.cultivationAttributes[0];
    expect(panelZeroAttrs.staticAttributeSource).toBe('captured-opening-panel');
    expect(panelZeroAttrs.attributes.find(a=>a.id===1)?.effectiveValue).toBe(1234.5);
    expect(panelZeroAttrs.attributes.find(a=>a.id===5)?.effectiveValue).toBe(8765);
    expect(panelZeroAttrs.attributes.find(a=>a.id===229)?.effectiveValue).toBe(250);
    // Dynamic grade 2 passive (199008413 -> 19900842) and dynamic Set 11 loadout effect both stay active
    expect(withPanelZero.report.effects.layers.some(row=>row.kind==='native-passive-skill-start'&&row.skillId===19900842)).toBe(true);
    expect(panelZeroAttrs.loadout?.resolvedEffects?.length).toBeGreaterThan(0);

    // 1b. Same capturedOpeningPanel with lv0/q0 gear yields identical damage (proves zero static gear stat double-counting)
    const withPanelZeroLv0=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:6000,
      baselineOverrides:{
        nativePanel:0,nativeLoadout:1,grade:2,firstPassiveStartup:1,
        referenceCharacterLevel:70,nativeEquipment:set11GearLv0,
        capturedOpeningPanel:openingPanel,
      },
      actions:mapleActions,
    });
    expect(withPanelZeroLv0.ok,withPanelZeroLv0.error).toBe(true);
    expect(withPanelZeroLv0.report.totals.enemyHpDamage).toBe(withPanelZero.report.totals.enemyHpDamage);

    // 2. nativePanel=1 (same talentRank=1 so skill levels match) + capturedOpeningPanel + nativeLoadout=1 + grade=2
    //    produces identical non-double-counted static stats and damage
    const withPanelOne=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:6000,
      baselineOverrides:{
        nativePanel:1,nativeLoadout:1,grade:2,firstPassiveStartup:1,
        characterLevel:70,talentRank:1,nativeEquipment:set11Gear,
        capturedOpeningPanel:openingPanel,
      },
      actions:mapleActions,
    });
    expect(withPanelOne.ok,withPanelOne.error).toBe(true);
    const panelOneAttrs=withPanelOne.report.cultivationAttributes[0];
    expect(panelOneAttrs.attributes.find(a=>a.id===1)?.effectiveValue).toBe(1234.5);
    expect(panelOneAttrs.attributes.find(a=>a.id===5)?.effectiveValue).toBe(8765);
    expect(withPanelOne.report.totals.enemyHpDamage).toBe(withPanelZero.report.totals.enemyHpDamage);

    // 3. Standard fixed dummy WITHOUT capturedOpeningPanel still uses full cultivation+loadout+grade static stats
    const fixedDummy=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:6000,
      baselineOverrides:{
        nativePanel:1,nativeLoadout:1,grade:2,firstPassiveStartup:1,
        characterLevel:70,talentRank:5,nativeEquipment:set11Gear,
      },
      actions:mapleActions,
    });
    expect(fixedDummy.ok,fixedDummy.error).toBe(true);
    const dummyAttrs=fixedDummy.report.cultivationAttributes[0];
    expect(dummyAttrs.staticAttributeSource).toBeUndefined();
    expect(dummyAttrs.attributes.find(a=>a.id===1)?.effectiveValue).not.toBe(1234.5);

    // 4. Negative checks: without capturedOpeningPanel, nativePanel=0 still rejects nativeLoadout=1 and grade>0
    const rejectLoadout=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      baselineOverrides:{nativePanel:0,nativeLoadout:1,nativeEquipment:set11Gear},
      actions:mapleActions,
    });
    expect(rejectLoadout.ok).toBe(false);
    expect(rejectLoadout.error).toContain('灵子和装备需要使用等级与星赋面板');

    const rejectGrade=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      baselineOverrides:{nativePanel:0,grade:2},
      actions:mapleActions,
    });
    expect(rejectGrade.ok).toBe(false);
    expect(rejectGrade.error).toContain('非零定弦需要使用等级与星赋面板');
  },90000);

  it('validates team-shared (shareType=2) AfterElementGet SP recovery across 3 heroes while rejecting forged receiver, executor, source, actionId, timeMs, or dead actor',async()=>{
    // Positive: 3-hero team where Maple (199008) owns Pet 500755 (510150201 -> 510150202, shareType=2)
    // and obtains a tag-41 element during combat -> SP shares to all 3 living heroes without error.
    const teamResult=await runPublicBetaWorker({
      teamSlots:[{characterId:101010},{characterId:199008},{characterId:199001}],
      initialActorId:'actor-101010',
      observationMs:9000,
      baselineOverrides:{initialEnergy:10,firstPassiveStartup:1},
      petDeployments:[
        {ownerActorId:'actor-199008',petId:500755,petLevel:70,initialSp:0,signatureLevel:1,
          combatAttributes:{1:500,3:200,5:10000,229:300,230:100}},
      ],
      petCommands:[],
      actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft})=>[
        createCnPlanningActionDraft({id:'xy-h',catalog,characterId:101010,skillId:10101010,startMs:0}),
        createCnPlanningSwitchDraft({id:'sw-maple',catalog,actorCharacterId:101010,targetCharacterId:199008,startMs:1400}),
        createCnPlanningActionDraft({id:'mp-e',catalog,characterId:199008,skillId:19900812,startMs:2200}),
      ],
    });
    expect(teamResult.ok,teamResult.error).toBe(true);
    const sp5101502=teamResult.report.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.hitKey?.includes(':510150202'));
    expect(sp5101502.length).toBeGreaterThanOrEqual(3);
    const firstTime=sp5101502[0].timeMs;
    const sharedRecipients=new Set(sp5101502.filter(d=>d.timeMs===firstTime).map(d=>d.actorId));
    expect(sharedRecipients).toEqual(new Set(['actor-101010','actor-199008','actor-199001']));

    // Negative & boundary checks on validateCnElementGetSpRequest
    const actors=[{id:'actor-199008',initialHp:10000},{id:'actor-199001',initialHp:10000},{id:'actor-101010',initialHp:0}];
    const mkReq=(overrides={})=>({
      actorId:'actor-199001',
      actionId:'act-1',
      timeMs:2000,
      executorEntityId:'actor-199008',
      targetEntityId:'actor-199008',
      resourceReceiverActorId:'actor-199001',
      teamSharingReference:true,
      element:{data:{fields:{shareType:{rawValue:2}}}},
      nativeElementGet:{holderKind:'hero',holderEntityId:'actor-199008',sourceActorId:'actor-199001',actionId:'act-1',timeMs:2000},
      ...overrides,
    });
    // Legitimate cross-entity shareType=2 (199001 grants element to 199008 -> 510150202 shares SP to alive 199001)
    expect(()=>validateCnElementGetSpRequest({request:mkReq(),scenarioActors:actors})).not.toThrow();
    // Legitimate non-shared same-holder cross-entity grant (199001 grants element to 199008 -> non-shared SP to 199008)
    expect(()=>validateCnElementGetSpRequest({request:mkReq({
      resourceReceiverActorId:'actor-199008',teamSharingReference:false,element:{data:{fields:{shareType:{rawValue:0}}}},
    }),scenarioActors:actors})).not.toThrow();
    // Reject: non-shared SpElement trying to deliver to teammate even with forged teamSharingReference
    expect(()=>validateCnElementGetSpRequest({request:mkReq({
      teamSharingReference:true,element:{data:{fields:{shareType:{rawValue:0}}}},
    }),scenarioActors:actors})).toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    // Reject: shared SpElement with forged executorEntityId !== holderEntityId
    expect(()=>validateCnElementGetSpRequest({request:mkReq({
      executorEntityId:'actor-199001',targetEntityId:'actor-199001',
    }),scenarioActors:actors})).toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    // Reject: shared SpElement targeting dead actor (initialHp=0) or unknown actor
    expect(()=>validateCnElementGetSpRequest({request:mkReq({resourceReceiverActorId:'actor-101010'}),scenarioActors:actors}))
      .toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    expect(()=>validateCnElementGetSpRequest({request:mkReq({resourceReceiverActorId:'actor-unknown'}),scenarioActors:actors}))
      .toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    // Reject: mismatched sourceActorId, actionId, timeMs, or non-hero holderKind
    expect(()=>validateCnElementGetSpRequest({request:mkReq({actorId:'actor-199008'}),scenarioActors:actors}))
      .toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    expect(()=>validateCnElementGetSpRequest({request:mkReq({actionId:'other-act'}),scenarioActors:actors}))
      .toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    expect(()=>validateCnElementGetSpRequest({request:mkReq({timeMs:2020}),scenarioActors:actors}))
      .toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
    expect(()=>validateCnElementGetSpRequest({request:mkReq({
      nativeElementGet:{holderKind:'pet',holderEntityId:'actor-199008',sourceActorId:'actor-199001',actionId:'act-1',timeMs:2000},
    }),scenarioActors:actors})).toThrow('获取元素回能必须绑定实际接收者、来源和时刻');
  },90000);

  it('keeps an already-open EventBridge InterruptSkill window active across freeze-stalled zero-step ticks while still blocking inputs before startFrame',async()=>{
    // Probe Maple (199008) Heavy (19900810) at 0ms under 2m stationary target where bullet-own 199008121
    // freeze creates zero-step ticks strictly inside ordinal 3 (startFrame=65, allowSkill2=true).
    const probe=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'mp-heavy',catalog,characterId:199008,skillId:19900810,startMs:0}),
      ],
    });
    expect(probe.ok,probe.error).toBe(true);
    const interruptWindows=probe.report.interruptWindows??[];
    const win3=interruptWindows.find(
      w=>w.actionId==='mp-heavy'&&w.dispatchKind==='stop-current-skill'&&w.inputPermissions?.skill2===true&&w.startFrame===65,
    );
    expect(win3).toBeTruthy();
    expect(win3.freezeHeldActiveTimes?.length).toBeGreaterThan(0);
    const heldTickMs=win3.freezeHeldActiveTimes[0];
    expect(heldTickMs).toBeGreaterThan(win3.startMs);
    expect(win3.observedUpdateTimes).toContain(heldTickMs);
    // Negative boundary: freezeHeldActiveTimes never includes ticks <= startMs or >= endMs
    expect(win3.freezeHeldActiveTimes.every(t=>t>win3.startMs&&(win3.endMs==null||t<win3.endMs))).toBe(true);

    // Positive A: scheduling Skill2 (19900812) directly on the freeze-stalled zero-step tick succeeds (matches 34890 16520ms)
    const acceptedEOnHeldTick=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'mp-heavy',catalog,characterId:199008,skillId:19900810,startMs:0}),
        createCnPlanningActionDraft({id:'mp-e-held',catalog,characterId:199008,skillId:19900812,startMs:heldTickMs}),
      ],
    });
    expect(acceptedEOnHeldTick.ok,acceptedEOnHeldTick.error).toBe(true);
    expect(acceptedEOnHeldTick.report.actions.find(a=>a.id==='mp-e-held')?.startMs).toBe(heldTickMs);

    // Positive B: Normal Attack (19900801, gated strictly by ordinal 3 startFrame=65) also succeeds on heldTickMs
    const acceptedAOnHeldTick=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'mp-heavy',catalog,characterId:199008,skillId:19900810,startMs:0}),
        createCnPlanningActionDraft({id:'mp-a-held',catalog,characterId:199008,skillId:19900801,startMs:heldTickMs}),
      ],
    });
    expect(acceptedAOnHeldTick.ok,acceptedAOnHeldTick.error).toBe(true);
    expect(acceptedAOnHeldTick.report.actions.find(a=>a.id==='mp-a-held')?.startMs).toBe(heldTickMs);

    // Negative: scheduling Normal Attack (19900801) BEFORE ordinal 3 opens (startMs - 20ms, while earlier freeze delays frame 65)
    // is still strictly rejected by the native permission window!
    const rejectedBeforeMs=win3.startMs-20;
    expect(rejectedBeforeMs).toBeGreaterThan(0);
    const rejectedBeforeOpen=await runPublicBetaWorker({
      teamSlots:[{characterId:199008}],
      observationMs:4000,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'mp-heavy',catalog,characterId:199008,skillId:19900810,startMs:0}),
        createCnPlanningActionDraft({id:'mp-a-early',catalog,characterId:199008,skillId:19900801,startMs:rejectedBeforeMs}),
      ],
    });
    expect(rejectedBeforeOpen.ok).toBe(false);
    expect(rejectedBeforeOpen.error).toContain('未经过来源许可窗口');
  },90000);
});
