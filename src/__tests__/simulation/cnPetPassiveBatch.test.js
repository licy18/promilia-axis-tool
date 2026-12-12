import {readFileSync} from 'node:fs';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_RULESET,CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import {collectSlotReachableElements,computeActiveComparison,evaluateAfterCritControl,evaluatePassiveSlot,mergePassivesBySlot,stripPassivesFromSource,withSlot2InitiallyCooling} from '../../../work/cn-open-beta-3217420/abyss-replay/audit-pet-passives.mjs';
import roster from '../../data/cnPlayablePlanningRoster.json';

const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const prodFile=petId=>readJson(`src/data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-${petId}.json`);

async function runPublicBetaPlan({petId,sourceOverride=null,actions,teamSlots,initialActorId,initialEnergy=100,observationMs=22000,characterId=199008,baselineOverrides={},combatAttributes={}}){
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,resolveCnPlanningSource},{CN_PLANNING_REFERENCE_BASELINE:defaults},{createCnPlanningWorkerRuntime},{getCnPetCommandAction}]=await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPetPlanning'),
    ]);
    const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
    const baseline={...defaults,initialEnergy,maxHp:10000000,...baselineOverrides};
    const resolvedActions=typeof actions==='function'?actions({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft,getCnPetCommandAction,characterId}):(actions??[
      createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
      createCnPlanningActionDraft({id:'command',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
    ]);
    const worker=createCnPlanningWorkerRuntime({
      ...(sourceOverride?{loadPetSource:async id=>{
        expect(id).toBe(petId);
        return sourceOverride;
      }}:{}),
    });
    return await worker({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{
        actions:resolvedActions,planning,teamSlots:teamSlots??[{characterId}],
        ...(initialActorId?{initialActorId}:{}),baseline,observationMs,
        petDeployments:[{ownerActorId:`actor-${characterId}`,petId,petLevel:34,initialSp:100,signatureLevel:1,
          combatAttributes:{1:340,3:75,5:6000,229:260,230:120,...combatAttributes}}],
      },
    });
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
}

describe('public-beta 3217420 pet passive batch closures',()=>{
  afterEach(()=>{
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('allows non-batch linked passive loading on 500005 and 500319 and 0-frame passive control on 500871',async()=>{
    const r500005=await runPublicBetaPlan({petId:500005,sourceOverride:prodFile(500005)});
    expect(r500005.ok,r500005.error).toBe(true);
    expect(r500005.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-passive-start',skillId:5101302,slot:101,
    }));
    expect(r500005.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500005',eventId:expect.stringContaining('ast_510130201.asset'),
    }));
    expect(r500005.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'actor-199008',eventId:expect.stringContaining('ast_510130201.asset'),
    }));

    const r500319=await runPublicBetaPlan({petId:500319,sourceOverride:prodFile(500319)});
    expect(r500319.ok,r500319.error).toBe(true);
    expect(r500319.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-passive-start',skillId:5101609,slot:101,
    }));

    const r500871=await runPublicBetaPlan({petId:500871,sourceOverride:prodFile(500871)});
    expect(r500871.ok,r500871.error).toBe(true);
    const starts871=r500871.report.nativePets.receipts.filter(row=>row.kind==='native-pet-passive-start');
    expect(starts871.map(row=>row.skillId)).toEqual(expect.arrayContaining([5101643,5101201]));
    expect(r500871.report.effects.petModifiers.filter(m=>
      m.targetId==='pet:actor-199008:500871'&&/ast_(510120101|510120102|510120103)\.asset/.test(m.eventId))).toHaveLength(3);
    expect(r500871.report.unhandled.actionEffects).toEqual([]);
  },120000);

  it('closes Batch 1 property/listener passives (5101213, 5101617, 5101642) and enforces skill-tag & probability gates',async()=>{
    const r247=await runPublicBetaPlan({petId:500247,sourceOverride:prodFile(500247)});
    expect(r247.ok,r247.error).toBe(true);
    expect(r247.report.unhandled.actionEffects).toEqual([]);
    expect(r247.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500247',eventId:expect.stringContaining('ast_510121301.asset'),
    }));

    const r617=await runPublicBetaPlan({petId:500054,sourceOverride:prodFile(500054),observationMs:22000});
    expect(r617.ok,r617.error).toBe(true);
    expect(r617.report.unhandled.actionEffects).toEqual([]);
    expect(r617.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500054',eventId:expect.stringContaining('ast_510161702'),
    }));

    const r932=await runPublicBetaPlan({petId:500932,sourceOverride:prodFile(500932)});
    expect(r932.ok,r932.error).toBe(true);
    expect(r932.report.unhandled.actionEffects).toEqual([]);
    expect(r932.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500932',eventId:expect.stringContaining('ast_510164204.asset'),
    }));
  },120000);

  it('closes 5101502 (SP recovery on AfterElementGet tag 41), 5101512 (water mark 850), 5101602 (direct immunity), 5101404 (20s dispel), and 5101639 (Buff children)',async()=>{
    const r304=await runPublicBetaPlan({petId:500304,sourceOverride:prodFile(500304),initialEnergy:50});
    expect(r304.ok,r304.error).toBe(true);
    expect(r304.report.unhandled.actionEffects).toEqual([]);
    expect(r304.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-passive-start',skillId:5101502,
    }));
    expect(r304.report.deltas).toContainEqual(expect.objectContaining({
      trackKey:'selfEnergyChange',timeMs:7780,delta:1,
      id:expect.stringContaining(':510150202|'),
    }));

    const r261Pos=await runPublicBetaPlan({
      petId:500261,sourceOverride:prodFile(500261),characterId:107003,
      actions:({catalog,createCnPlanningActionDraft})=>[
        createCnPlanningActionDraft({id:'w-E',catalog,characterId:107003,
          skillId:roster.characters.find(x=>x.characterId===107003).actions.find(a=>!['normal-attack','charged-attack'].includes(a.actionKind)).skillId,startMs:0}),
      ],
    });
    expect(r261Pos.ok,r261Pos.error).toBe(true);
    expect(r261Pos.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'actor-107003',eventId:expect.stringContaining('ast_510151202.asset'),
    }));

    const r002=await runPublicBetaPlan({petId:500002,sourceOverride:prodFile(500002),observationMs:22000});
    expect(r002.ok,r002.error).toBe(true);
    expect(r002.report.unhandled.actionEffects).toEqual([]);
    expect(r002.report.effects.layers).toContainEqual(expect.objectContaining({
      timeMs:20000,effectName:'驱散',
    }));

    const r356=await runPublicBetaPlan({petId:500356,sourceOverride:prodFile(500356)});
    expect(r356.ok,r356.error).toBe(true);
    expect(r356.report.unhandled.actionEffects).toEqual([]);
    expect(r356.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500356',eventId:expect.stringContaining('ast_510163903.asset'),
    }));

    const r364=await runPublicBetaPlan({petId:500364,sourceOverride:prodFile(500364)});
    expect(r364.ok,r364.error).toBe(true);
    expect(r364.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-passive-start',skillId:5101602,slot:101,
    }));
  },120000);

  it('advances timed Buff alternate forms for 520173 (500118) at 20s and 40s boundaries without switching prematurely',async()=>{
    const rEarly=await runPublicBetaPlan({
      petId:500118,sourceOverride:prodFile(500118),observationMs:45000,
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'cmd-early',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
      ],
    });
    expect(rEarly.ok,rEarly.error).toBe(true);
    expect(rEarly.report.unhandled.actionEffects).toEqual([]);
    const earlyUlt=rEarly.report.nativePets.receipts.find(r=>r.kind==='native-pet-skill-start'&&r.slot===206);
    expect(earlyUlt.formIndex).toBeUndefined();

    const rForm1=await runPublicBetaPlan({
      petId:500118,sourceOverride:prodFile(500118),observationMs:45000,
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'cmd-mid',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:22000}),
      ],
    });
    expect(rForm1.ok,rForm1.error).toBe(true);
    const midUlt=rForm1.report.nativePets.receipts.find(r=>r.kind==='native-pet-skill-start'&&r.slot===206);
    expect(midUlt.formIndex).toBe(1);

    const rForm2=await runPublicBetaPlan({
      petId:500118,sourceOverride:prodFile(500118),observationMs:46000,
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'cmd-late',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:41000}),
      ],
    });
    expect(rForm2.ok,rForm2.error).toBe(true);
    const lateUlt=rForm2.report.nativePets.receipts.find(r=>r.kind==='native-pet-skill-start'&&r.slot===206);
    expect(lateUlt.formIndex).toBe(2);
  },120000);

  it.each([500815,500816])('applies %i piercing only after the target is available and the Pet enters the field',async petId=>{
    const result=await runPublicBetaPlan({petId,baselineOverrides:{targetAvailableAtMs:1000},observationMs:5000,
      teamSlots:[{characterId:108005},{characterId:199008}],initialActorId:'actor-108005',
      actions:({catalog,createCnPlanningSwitchDraft})=>[
        createCnPlanningSwitchDraft({catalog,id:'into-pet',actorCharacterId:108005,targetCharacterId:199008,startMs:3000}),
      ]});
    expect(result.ok,result.error).toBe(true);
    const report=result.report,starts=report.nativePets.receipts.filter(row=>row.kind==='native-pet-passive-start'&&row.skillId===5101208);
    expect(starts).toMatchObject([{slot:101,timeMs:3000}]);
    expect(report.effects.petModifiers).toContainEqual(expect.objectContaining({
      nativePetCastId:starts[0].nativePetCastId,timeMs:3000,
      modifiers:[expect.objectContaining({attributeId:29,valueRaw:1200})],
    }));
  },90000);

  it.each([[500179,50017901],[500180,50018001]])(
    'keeps %i own signature and resolves the shared native control for Acid Body',async(petId,skillId)=>{
      const result=await runPublicBetaPlan({petId});
      expect(result.ok,result.error).toBe(true);
      const {report}=result;
      const signature=report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
      expect(signature).toMatchObject({skillId,controlId:50018101});
      const passive=report.nativePets.receipts.find(row=>row.kind==='native-pet-passive-start'&&row.skillId===5101319);
      expect(passive).toMatchObject({slot:101});
      const cursedHits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&
        row.sourceIdentity?.elementConfigId===14004&&row.sourceIdentity?.nativePetCastId===passive.nativePetCastId);
      expect(cursedHits.length).toBeGreaterThan(0);
      expect(cursedHits.every(row=>row.sourceIdentity.causedByHitKey&&row.sourceIdentity.nativePetInstanceId===signature.nativePetInstanceId)).toBe(true);
    },90000,
  );

  it.each([[500599,14003,5101204],[500600,14003,5101204],[500601,14003,5101204],[500814,14002,5101226]])(
    'settles %i native active DoT %i with its fixed passive %i equipped',async(petId,dotId,passiveId)=>{
      const result=await runPublicBetaPlan({petId});
      expect(result.ok,result.error).toBe(true);
      const damage=result.report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.delta>0);
      expect(damage.some(row=>row.sourceIdentity?.elementConfigId===dotId&&
        row.sourceIdentity.nativePetInstanceId===`pet:actor-199008:${petId}`&&
        row.sourceIdentity.sourceTimeTrigger?.policy==='source-target-dot-loop-reference'&&
        !row.sourceIdentity.nativeFixedPetPassive)).toBe(true);
      expect(damage.some(row=>row.sourceIdentity?.nativeFixedPetPassive?.skillId===passiveId&&
        damage.some(source=>source.hitKey===row.sourceIdentity.causedByHitKey))).toBe(true);
    },90000,
  );

  it('preserves 500640 native HP-lock evidence and keeps its foreign form out of the owned closure',async()=>{
    const result=await runPublicBetaPlan({petId:500640,observationMs:44000,
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'foreign-form-command',catalog,characterId,
          skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:40000}),
      ]});
    expect(result.ok,result.error).toBe(true);
    expect(result.report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-hp-lock-fixed-scene',skillId:500111,slot:102,elementId:400011159,timeMs:0,
      reason:'fixed-boss-no-pet-incoming-hp-change',lockHpPercent:500,lockHpFullPercent:10000,
    }));
    const source=prodFile(500640);
    expect((source.alternateForms??[]).every(form=>form.skillId!==50061101)).toBe(true);
    const request=result.report.effects.layers.find(row=>row.kind==='native-pet-skill-form-request');
    expect(request).toMatchObject({elementId:520174025,formIndex:1,sourceKey:expect.stringContaining('ast_520174025.asset')});
    expect(source.objects.find(row=>row.data.fields.elementConfigId===request.elementId).data.fields.skillID).toBe(50061101);
    expect(result.report.nativePets.formEvents??[]).toEqual([]);
    const cast=result.report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
    expect(cast).toMatchObject({skillId:50061001});
    expect(cast.timeMs).toBeGreaterThanOrEqual(40000);
    expect(cast.formIndex).toBeUndefined();
  },90000);

  it('proves 500609 ordinary slot 1 through the natural selector with only slot 2 initially cooling',async()=>{
    const source=prodFile(500609);
    const options={petId:500609,observationMs:4000,actions:({catalog,createCnPlanningActionDraft,characterId})=>[
      createCnPlanningActionDraft({id:'normal',catalog,characterId,skillId:19900801,startMs:0}),
    ]};
    const natural=await runPublicBetaPlan({...options,sourceOverride:source});
    const controlled=await runPublicBetaPlan({...options,sourceOverride:withSlot2InitiallyCooling(source)});
    expect(natural.ok,natural.error).toBe(true);
    expect(controlled.ok,controlled.error).toBe(true);
    expect(natural.report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start')).toMatchObject({timeMs:0,slot:2});
    const start=controlled.report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start');
    expect(start).toMatchObject({timeMs:0,slot:1,skillId:501004});
    expect(controlled.report.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.delta>0&&
      row.sourceIdentity?.nativePetCastId===start.nativePetCastId&&row.sourceIdentity?.nativePetBulletInstanceId)).toBe(true);
  },90000);

  it.each([[500609,50060901],[500610,50061001],[500611,50061101]])(
    'uses the ordered Bond request for %i on the actually owned skill %i',async(petId,skillId)=>{
      const options={petId,observationMs:67000,teamSlots:[{characterId:199008},{characterId:108005}],
        actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'late-command',catalog,characterId,
          skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:38000}),
        createCnPlanningSwitchDraft({id:'out-of-pet',catalog,actorCharacterId:199008,targetCharacterId:108005,startMs:47500}),
      ]};
      const current=await runPublicBetaPlan(options);
      const baseline=await runPublicBetaPlan({...options,sourceOverride:stripPassivesFromSource(prodFile(petId))});
      expect(current.ok,current.error).toBe(true);
      expect(baseline.ok,baseline.error).toBe(true);
      const form=current.report.nativePets.formEvents?.find(row=>row.kind==='native-pet-skill-form-selected'&&row.causeEventId);
      expect(form).toMatchObject({skillId,requestedSkillIndex:1,durationMs:16000});
      const cast=result=>result.report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
      expect(cast(current)).toMatchObject({skillId,formIndex:1});
      expect(cast(baseline).formIndex).toBeUndefined();
      expect(form.timeMs).toBeLessThan(cast(current).timeMs);
      expect(cast(current).timeMs).toBeLessThan(form.timeMs+form.durationMs);
      const events=current.report.nativePets.formEvents.filter(row=>row.skillId===skillId);
      const lastSelection=events.findLast(row=>row.kind==='native-pet-skill-form-selected');
      const reset=events.find(row=>row.kind==='native-pet-skill-form-reset');
      expect(reset).toMatchObject({requestedSkillIndex:0,reason:'source-lifetime'});
      expect(reset.timeMs-lastSelection.timeMs).toBeGreaterThanOrEqual(16000);
      expect(reset.timeMs-lastSelection.timeMs).toBeLessThan(16100);
      const damage=result=>result.report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&
        row.sourceIdentity?.nativePetCastId===cast(result).nativePetCastId).map(row=>[row.sourceIdentity.elementConfigId,row.delta]);
      expect(damage(current).length).toBeGreaterThan(0);
      expect(damage(current)).not.toEqual(damage(baseline));
    },90000,
  );

  it('validates 520201 (BeforeDamage skillTag 14) positive stacking on pet and rejects Hero hits & non-14 pet hits',()=>{
    const petSource=prodFile(500313);
    const charSource=readJson('src/data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_199008.json');
    const triggerEl=petSource.objects.find(o=>o.data?.fields?.elementConfigId===520201001);
    const propEl=petSource.objects.find(o=>o.data?.fields?.elementConfigId===520201004);
    expect(triggerEl).toBeTruthy();
    expect(propEl).toBeTruthy();

    const actorId='actor-199008',petInstanceId=`pet:${actorId}:500313`,castId=`${petInstanceId}:pet-initial-passive:520201:101`;
    const objects=[triggerEl,propEl];
    const scenario={
      build:CN_PUBLIC_BETA_BUILD,
      rulesetId:CN_PUBLIC_BETA_RULESET,
      sourceSnapshot:{id:CN_PUBLIC_BETA_SOURCE_ID},
      time:{fps:50,durationMs:20000},
      actors:[{id:actorId,characterId:199008,initialHp:10000}],
      enemy:{id:'boss'},
      actions:[],
      sourceProject:{metadata:{cnBossScenario:{enemyAttacks:false,enemyMoves:false,defaultHit:true}}},
    };
    const petMap=new Map([[petInstanceId,{
      id:petInstanceId,ownerActorId:actorId,petId:500313,
      source:petSource,panel:new Map([[1,340],[3,75],[5,6000],[229,260],[230,120]]),
    }]]);
    const petCast={id:castId,slot:101,skillId:520201,controlId:520201,ownedLevel:1,profile:petSource.linkedSkills.find(s=>s.skillId===520201)};
    const binding={
      nativeLayerState:{
        policy:'declared-empty-source-effect-reference',
        sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,
        actorIds:[actorId],
        updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,stepMs:20},
        actorSourceEvents:{policy:'source-owner-element-and-damage-reference',targetAdmissionPolicy:'constant-one-no-extra-immunity-reference'},
      },
      fixedBattleReference:{policy:'fixed-target-living-source-battle-reference',targetId:'boss',battleActive:true,sourceActorIds:[actorId]},
      nativePetCommands:{instances:petMap,casts:new Map([[castId,petCast]])},
      objects,
      formulas:charSource.formulas,
      skillLogicRows:petSource.sourceTables.skillsub_logic,
      randomSource:{policy:'seeded-reference',seed:12345},
    };
    const triggerEvent={
      id:'pet-passive-520201-trigger',
      element:triggerEl,
      actorId,
      actionId:null,
      timeMs:0,
      sourceSequencePath:[0,5,0,0,0,0],
      targetEntityId:petInstanceId,
      selfEntityId:petInstanceId,
      sourceEntityId:petInstanceId,
      receiverPolicy:'source-pet-direct-own-reference',
      nativePetInstanceId:petInstanceId,
      nativePetCastId:castId,
      nativePetPassive:true,
      fixedBattleReference:binding.fixedBattleReference,
      randomSample:0,
    };

    const actualOwnerReceipts=[
      // Negative 1: Hero hit with tag 14 must NEVER trigger pet's 520201 passive
      {id:'hero-hit-14',eventType:1,actorId,ownerActorId:actorId,actionId:null,hitKey:'h1',timeMs:1000,
        sourceSequencePath:[50,0,2,0],targetKind:'enemy',targetId:'boss',skillTags:[14],tags:[],calculationPhase:'before-output'},
      // Negative 2: Pet hit with tag 13 (non-14) must NOT trigger 520201
      {id:'pet-hit-13',eventType:1,actorId,ownerActorId:actorId,actionId:null,hitKey:'p1',timeMs:2000,
        sourceSequencePath:[100,0,2,0],targetKind:'enemy',targetId:'boss',skillTags:[13],tags:[],calculationPhase:'before-output',
        nativePetDamage:{instanceId:petInstanceId,castId,hitKey:'p1'}},
      // Positive: Pet hit with tag 14 DOES trigger 520201 -> +2% ATK on pet
      {id:'pet-hit-14',eventType:1,actorId,ownerActorId:actorId,actionId:null,hitKey:'p2',timeMs:3000,
        sourceSequencePath:[150,0,2,0],targetKind:'enemy',targetId:'boss',skillTags:[14],tags:[],calculationPhase:'before-output',
        nativePetDamage:{instanceId:petInstanceId,castId,hitKey:'p2'}},
    ];

    const state=compileCnNativeLayerState({
      scenario,binding,bound:{nativeTriggerApplications:[triggerEvent]},actualOwnerReceipts,
    });
    expect(state.unhandled).toEqual([]);
    const appliedProps=state.commands.filter(c=>c.operation==='apply'&&c.sourceIdentity?.asset?.includes('ast_520201004.asset'));
    expect(appliedProps).toHaveLength(1);
    expect(appliedProps[0]).toMatchObject({targetId:petInstanceId});
    expect(appliedProps[0].modifiers[0]).toMatchObject({attributeId:1,bucket:'dynamicPercent',valueRaw:200});
    expect(state.commands.some(c=>c.targetId===actorId&&c.sourceIdentity?.asset?.includes('ast_520201004.asset'))).toBe(false);
    // Expires after 16000ms (3000 + 16000 = 19000ms <= 20000ms)
    expect(state.commands.some(c=>c.operation==='remove'&&c.targetId===petInstanceId&&c.timeMs===19000&&c.sourceIdentity?.asset?.includes('ast_520201004.asset'))).toBe(true);
  });

  it('handles 5101514 (SwitchEnter 34) positively on Hero switch and stays inert without switches, and validates 5101502 & 5101602 positive/negative paths',async()=>{
    // 5101514 negative (no switch) vs positive (108005 -> 199008 switch at 3000ms)
    const noSwitchPlan=await runPublicBetaPlan({petId:500079,sourceOverride:prodFile(500079)});
    expect(noSwitchPlan.ok,noSwitchPlan.error).toBe(true);
    expect(noSwitchPlan.report.unhandled.actionEffects).toEqual([]);
    expect(noSwitchPlan.report.effects.petModifiers.some(m=>/ast_(510151401|510151402)\.asset/.test(m.eventId))).toBe(false);

    const switchPlan=await runPublicBetaPlan({
      petId:500079,sourceOverride:prodFile(500079),
      teamSlots:[{characterId:108005},{characterId:199008}],initialActorId:'actor-108005',
      actions:({catalog,createCnPlanningActionDraft,createCnPlanningSwitchDraft})=>[
        createCnPlanningActionDraft({id:'k-E',catalog,characterId:108005,skillId:10800512,startMs:0}),
        createCnPlanningSwitchDraft({catalog,id:'enter-199008',actorCharacterId:108005,targetCharacterId:199008,startMs:3000}),
        createCnPlanningActionDraft({id:'m-E',catalog,characterId:199008,skillId:19900812,startMs:5000}),
      ],
    });
    expect(switchPlan.ok,switchPlan.error).toBe(true);
    expect(switchPlan.report.unhandled.actionEffects).toEqual([]);
    expect(switchPlan.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500079',timeMs:3000,eventId:expect.stringContaining('ast_510151401.asset'),
    }));
    expect(switchPlan.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500079',timeMs:3000,eventId:expect.stringContaining('ast_510151402.asset'),
    }));

    const s502=prodFile(500304),s602=prodFile(500364),s404=prodFile(500002);
    const charSource=readJson('src/data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_199008.json');
    const actorId='actor-199008';
    const scenario={
      build:CN_PUBLIC_BETA_BUILD,rulesetId:CN_PUBLIC_BETA_RULESET,sourceSnapshot:{id:CN_PUBLIC_BETA_SOURCE_ID},
      time:{fps:50,durationMs:25000},actors:[{id:actorId,characterId:199008,initialHp:10000}],
      enemy:{id:'boss'},actions:[],sourceProject:{metadata:{cnBossScenario:{enemyAttacks:false,enemyMoves:false,defaultHit:true}}},
    };
    const makeBinding=(petKey,petNum,petSrc,objs)=>({
      nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,actorIds:[actorId],
        actorSourceEvents:{policy:'source-owner-element-and-damage-reference',targetAdmissionPolicy:'constant-one-no-extra-immunity-reference'},
        updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,stepMs:20}},
      ownSpRecovery:{sharingPolicy:'single-observed-hero-no-external-allies-reference',actorIds:[actorId]},
      gradeByActor:{[actorId]:0},
      fixedBattleReference:{policy:'fixed-target-living-source-battle-reference',targetId:'boss',battleActive:true,sourceActorIds:[actorId]},
      nativePetCommands:{instances:new Map([[petKey,{id:petKey,ownerActorId:actorId,petId:petNum,source:petSrc,
        panel:new Map([[1,340],[3,75],[5,6000],[229,260],[230,120]])}]]),
        casts:new Map([[`cast-${petNum}`,{id:`cast-${petNum}`,slot:101}]])},
      objects:objs,formulas:charSource.formulas,randomSource:{policy:'seeded-reference',seed:777},
    });

    // 5101502 positive (tag 41 Buff on Hero -> SP) vs negative (non-41 Buff -> no SP)
    const t502=s502.objects.find(o=>o.data?.fields?.elementConfigId===510150201);
    const sp502=s502.objects.find(o=>o.data?.fields?.elementConfigId===510150202);
    const baseBuff=charSource.objects.find(o=>o.data?.fields?.elementConfigId===510009);
    const buff41={...baseBuff,source:{...baseBuff.source,assetPath:'mock/buff41.asset'},
      data:{fields:{...baseBuff.data.fields,elementConfigId:999041,types:[41]}}};
    const buff99={...baseBuff,source:{...baseBuff.source,assetPath:'mock/buff99.asset'},
      data:{fields:{...baseBuff.data.fields,elementConfigId:999099,types:[99]}}};
    const pet304=`pet:${actorId}:500304`,cast304=`${pet304}:pet-initial-passive:5101502:101`;
    const b502=makeBinding(pet304,500304,s502,[t502,sp502,buff41,buff99]);
    b502.nativePetCommands.casts.set(cast304,{id:cast304,slot:101});
    const spState=compileCnNativeLayerState({scenario,binding:b502,bound:{
      nativeTriggerApplications:[{id:'t502',element:t502,actorId,actionId:null,timeMs:0,sourceSequencePath:[0,5,0,0,0,0],
        targetEntityId:pet304,selfEntityId:pet304,sourceEntityId:pet304,receiverPolicy:'source-pet-direct-own-reference',
        nativePetInstanceId:pet304,nativePetCastId:cast304,nativePetPassive:true,fixedBattleReference:b502.fixedBattleReference,randomSample:0}],
      nativeBuffApplications:[
        {id:'b99',element:buff99,actorId,actionId:null,timeMs:1000,sourceSequencePath:[50,0,0,0],targetEntityId:actorId,selfEntityId:actorId,sourceEntityId:actorId,randomSample:0,propertyChildSamples:{}},
        {id:'b41',element:buff41,actorId,actionId:null,timeMs:2000,sourceSequencePath:[100,0,0,0],targetEntityId:actorId,selfEntityId:actorId,sourceEntityId:actorId,randomSample:0,propertyChildSamples:{}},
      ],
    }});
    expect(spState.unhandled).toEqual([]);
    expect(spState.nativeSpApplications.some(s=>s.timeMs===1000&&s.element?.data?.fields?.elementConfigId===510150202)).toBe(false);
    expect(spState.nativeSpApplications.some(s=>s.timeMs===2000&&s.element?.data?.fields?.elementConfigId===510150202&&s.targetEntityId===actorId)).toBe(true);

    // 5101602 direct immunity tag 100/101 filtering positive vs negative element tags
    const imm602=s602.objects.find(o=>o.data?.fields?.elementConfigId===510160201);
    const propTag100={source:{assetPath:'mock/dot100.asset',localId:'0',type:'ConfigTChangePropertyElementParams'},
      data:{fields:{elementConfigId:999100,types:[100],attributeID:{rawValue:1},calculateType:{rawValue:1},changeType:{rawValue:0},
        checkType:{rawValue:0},combineType:{rawValue:3},combineNumber:1,clearType:{rawValue:0},inheritType:{rawValue:0},
        executeTargetType:{rawValue:0},time:-1,frequency:0,frequencyType:{rawValue:0},mutuallyExclusiveId:0,stateType:0,
        snapshot:false,defaultPropertyTags:[],defaultConditions:[],changePeopertyConditionArrayDatas:[],cancelWithTags:[],
        formulaParams:{fields:{function_1:1,function_2:5,formulaParamValues:[10,0,0,0,0,0,10000,0]}}}}};
    const propTag999={...propTag100,source:{...propTag100.source,assetPath:'mock/dot999.asset'},
      data:{fields:{...propTag100.data.fields,elementConfigId:999999,types:[999]}}};
    const pet364=`pet:${actorId}:500364`,cast364='cast-500364';
    const b602=makeBinding(pet364,500364,s602,[imm602,propTag100,propTag999]);
    b602.nativePetCommands.casts.set(cast364,{id:cast364,slot:101});
    const immState=compileCnNativeLayerState({scenario,binding:b602,bound:{
      nativeTimedFilterApplications:[{id:'imm-602',element:imm602,actorId,actionId:null,timeMs:0,sourceSequencePath:[0,5,0,0,0,0],
        targetEntityId:pet364,selfEntityId:pet364,sourceEntityId:pet364,nativePetDirectImmunity:true,
        tagImmunity:{tags:new Set([100,101]),dispelExisting:false},nativePetInstanceId:pet364,nativePetCastId:cast364,dispelOnly:false,randomSample:0}],
      nativePropertyApplications:[
        {id:'p-100',element:propTag100,actorId,actionId:null,timeMs:1000,sourceSequencePath:[50,0,0,0],targetEntityId:pet364,selfEntityId:pet364,sourceEntityId:pet364,randomSample:0},
        {id:'p-999',element:propTag999,actorId,actionId:null,timeMs:1000,sourceSequencePath:[50,0,0,1],targetEntityId:pet364,selfEntityId:pet364,sourceEntityId:pet364,randomSample:0},
      ],
    }});
    expect(immState.journal).toContainEqual(expect.objectContaining({kind:'native-timed-element-filtered',elementId:999100,targetEntityId:pet364}));
    expect(immState.commands.some(c=>c.sourceIdentity?.asset?.includes('mock/dot100.asset'))).toBe(false);
    expect(immState.commands.some(c=>c.sourceIdentity?.asset?.includes('mock/dot999.asset')&&c.targetId===pet364)).toBe(true);
    expect(s404.pet.id).toBe(500002);
  },120000);

  it('rejects active entry drops (including ordinary hits under allowTimedFormSlots), baseline failures, and un-dispatched passives like 5101218 in end-to-end replay',async()=>{
    const src118=prodFile(500118);
    const makeSummary=(starts,hits,ok=true)=>({ok,error:ok?null:'mock-load-error',activeStartSkills:starts,hits,hitCount:hits.length});
    const baseStarts=[{slot:1,skillId:508053},{slot:2,skillId:508011},{slot:205,skillId:50011802},{slot:206,skillId:50011801}];
    const baseHits=[{skillId:508053,damage:17},{skillId:508053,damage:17},{skillId:508011,damage:79},{skillId:50011801,damage:147}];

    // Counterexample 1: allowTimedFormSlots must STILL catch dropped slot 1 ordinary hits even when all starts and 206 form hits survive
    const timedLostSlot1Hits=computeActiveComparison(
      makeSummary(baseStarts,baseHits),
      makeSummary([{slot:1,skillId:508053},{slot:2,skillId:508011},{slot:205,skillId:50011802},{slot:206,skillId:50011801,formIndex:1}],
        [{skillId:508011,damage:79},{skillId:50011801,damage:200}]),
      src118,{allowTimedFormSlots:true},
    );
    expect(timedLostSlot1Hits.activeRegression).toBe(true);
    expect(timedLostSlot1Hits.reasons).toEqual(expect.arrayContaining(['skill-508053-hits-dropped:2->0','non-206-hit-count-dropped:3->1']));

    // Counterexample 2: baseline load failure and dropped active slot are never ignored
    const failedBase=computeActiveComparison(makeSummary([],[],false),makeSummary(baseStarts,baseHits),src118);
    expect(failedBase.baselineLoadFailed).toBe(true);
    expect(failedBase.activeRegression).toBe(true);

    const droppedSlot1=computeActiveComparison(
      makeSummary(baseStarts,baseHits),
      makeSummary([{slot:2,skillId:508011},{slot:205,skillId:50011802},{slot:206,skillId:50011801}],baseHits.slice(2)),
      src118,
    );
    expect(droppedSlot1.activeRegression).toBe(true);
    expect(droppedSlot1.reasons).toContain('after-missing-active-slots:1');

    // Counterexample 3: missing primary slot in both before & after must surface in unverifiedPrimarySlots
    const bothMissSlot1=computeActiveComparison(
      makeSummary([{slot:2,skillId:508011},{slot:205,skillId:50011802},{slot:206,skillId:50011801}],baseHits.slice(2)),
      makeSummary([{slot:2,skillId:508011},{slot:205,skillId:50011802},{slot:206,skillId:50011801}],baseHits.slice(2)),
      src118,
    );
    expect(bothMissSlot1.unverifiedPrimarySlots).toEqual([1]);

    // Counterexample 4: 500467 (5101218 AfterCrit) in non-critical baseline produces 0 end-to-end effects -> evaluatePassiveSlot without crit probe marks pending;
    // with native ordinaryCritical sampling (critRate=10000), AfterCrit(25) fires on critical pet hits and applies 510121802.
    const cand467=prodFile(500467);
    const norm199=roster.characters.find(c=>c.characterId===199008).actions.find(a=>a.actionKind==='normal-attack').skillId;
    const r467=await runPublicBetaPlan({
      petId:500467,sourceOverride:cand467,
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'N',catalog,characterId,skillId:norm199,startMs:0}),
        createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
        createCnPlanningActionDraft({id:'cmd',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
      ],
    });
    expect(r467.ok,r467.error).toBe(true);
    expect(r467.report.unhandled.actionEffects).toEqual([]);
    const slot467={slot:101,skillId:5101218,name:'铁蹄',controlId:5101218};
    const eval467=evaluatePassiveSlot({
      slot:slot467,
      started:r467.report.nativePets.receipts.some(r=>r.kind==='native-pet-passive-start'&&r.skillId===5101218),
      pending:r467.report.unhandled.actionEffects,
      petMods:r467.report.effects.petModifiers,
      layers:r467.report.effects.layers,
      spDeltas:r467.report.deltas.filter(d=>d.trackKey==='selfEnergyChange'),
      healEffects:r467.report.effects.actorHealing,
      targetElements:r467.report.effects.targetElements,
      reachable:collectSlotReachableElements(cand467,slot467),
    });
    expect(eval467.started).toBe(true);
    expect(eval467.clean).toBe(false);
    expect(eval467.status).toBe('pending');
    expect(eval467.pending).toEqual([expect.objectContaining({elementId:510121801,reason:'cross-boundary-pet-after-crit-not-dispatched'})]);

    expect(prodFile(500602).linkedSkills.filter(l=>l.initialPassive).map(l=>l.skillId)).toEqual([5101314]);
    expect(prodFile(500321).linkedSkills.filter(l=>l.initialPassive).map(l=>l.skillId)).toEqual([5101609,5101616]);
    expect(prodFile(500365).linkedSkills.filter(l=>l.initialPassive).map(l=>l.skillId)).toEqual([5101403]);
    expect((prodFile(500537).linkedSkills??[]).filter(l=>l.initialPassive).map(l=>[l.slot,l.skillId])).toEqual([
      [101,5101401],[102,520184],
    ]);
  },120000);

  it('closes Stage 2C passives (5101218 AfterCrit, 5101609/520171 enemy target, 520169, 5101607, and 2A conditioned properties) with positive and negative gates',async()=>{
    const norm199=roster.characters.find(c=>c.characterId===199008).actions.find(a=>a.actionKind==='normal-attack').skillId;

    // 1. 5101218 (500467 & 500468): negative without ordinaryCritical vs matched-crit without-passive control proving toughness break gain on same hits & equal crit HP
    for(const petId of [500467,500468]){
      const cand=mergePassivesBySlot(stripPassivesFromSource(prodFile(petId)),prodFile(petId));
      const baseOnly=stripPassivesFromSource(prodFile(petId));
      const slot=cand.linkedSkills.find(l=>l.skillId===5101218);
      const reach=collectSlotReachableElements(cand,slot);
      const fullActions=({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'N',catalog,characterId,skillId:norm199,startMs:0}),
        createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
        createCnPlanningActionDraft({id:'command',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
      ];
      const rNonCrit=await runPublicBetaPlan({petId,sourceOverride:cand,actions:fullActions});
      expect(rNonCrit.ok,rNonCrit.error).toBe(true);
      expect(rNonCrit.report.effects.layers.some(l=>l.elementId===510121801&&l.kind==='native-owner-event-trigger')).toBe(false);
      expect(rNonCrit.report.effects.layers.some(l=>l.elementId===510121802)).toBe(false);

      const critWith=await runPublicBetaPlan({
        petId,sourceOverride:cand,actions:fullActions,
        baselineOverrides:{nativePanel:true,ordinaryCritical:1},
        combatAttributes:{7:10000},
      });
      const critWithout=await runPublicBetaPlan({
        petId,sourceOverride:baseOnly,actions:fullActions,
        baselineOverrides:{nativePanel:true,ordinaryCritical:1},
        combatAttributes:{7:10000},
      });
      expect(critWith.ok&&critWithout.ok).toBe(true);
      const ctrl=evaluateAfterCritControl({
        afterSummary:{layers:rNonCrit.report.effects.layers,petMods:rNonCrit.report.effects.petModifiers},
        critWithResult:critWith,
        critWithoutResult:critWithout,
        reachable:reach,
        slot,
      });
      expect(ctrl.passed,ctrl.reason).toBe(true);
      // Same crit HP on matched hits, while toughness break increases strictly against same-crit without-passive control
      expect(ctrl.probe.withHpTotal).toBe(ctrl.probe.withoutHpTotal);
      expect(ctrl.probe.withBreakTotal).toBeGreaterThan(ctrl.probe.withoutBreakTotal);
      if(petId===500467){
        expect(ctrl.probe.withoutHpTotal).toBe(4676);
        expect(ctrl.probe.withoutBreakTotal).toBe(137);
        expect(ctrl.probe.withBreakTotal).toBe(180);
      }else{
        expect(ctrl.probe.withoutHpTotal).toBe(5871);
        expect(ctrl.probe.withoutBreakTotal).toBe(161);
        expect(ctrl.probe.withBreakTotal).toBe(207);
      }

      // Negative control: HP-only crit increase or injection receipts without toughness gain MUST NOT pass for attr 222
      if(petId===500467){
        const fakeSameBreak=structuredClone(critWith);
        fakeSameBreak.report.deltas=fakeSameBreak.report.deltas.map(d=>
          d.trackKey==='enemyToughnessDamage'&&d.sourceIdentity?.nativePetInstanceId
            ? {...d,delta:critWithout.report.deltas.find(w=>w.trackKey==='enemyToughnessDamage'&&w.hitKey===d.hitKey).delta}
            : d);
        const rejected=evaluateAfterCritControl({
          afterSummary:{layers:rNonCrit.report.effects.layers,petMods:rNonCrit.report.effects.petModifiers},
          critWithResult:fakeSameBreak,
          critWithoutResult:critWithout,
          reachable:reach,
          slot,
        });
        expect(rejected.passed).toBe(false);
        expect(rejected.reason).toBe('no-toughness-break-gain-under-crit-control');
      }
    }

    // 2. 5101609 (500319) & 520171 (500309): AfterDamage(2) enemy target properties (targetType 19) + 520171 skillTag 14 gate
    const r319=await runPublicBetaPlan({petId:500319,sourceOverride:prodFile(500319)});
    expect(r319.ok,r319.error).toBe(true);
    expect(r319.report.unhandled.actionEffects).toEqual([]);
    expect(r319.report.effects.targetElements).toContainEqual(expect.objectContaining({
      kind:'target-property-apply',elementId:510160903,attributeId:70,
    }));
    expect(r319.report.effects.targetElements).toContainEqual(expect.objectContaining({
      kind:'target-property-apply',elementId:510160904,attributeId:62,
    }));
    expect(r319.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500319',eventId:expect.stringContaining('ast_510160902.asset'),
    }));

    // Negative + positive gate on 520171: before command skill (ordinary slot 1 attacks only, non-14) 520171002 never applies; after command (slot 206, skillTag 14) it applies to enemy
    const r309NoCmd=await runPublicBetaPlan({
      petId:500309,sourceOverride:prodFile(500309),
      actions:({catalog,createCnPlanningActionDraft,characterId})=>[
        createCnPlanningActionDraft({id:'N',catalog,characterId,skillId:norm199,startMs:0}),
      ],
    });
    expect(r309NoCmd.ok,r309NoCmd.error).toBe(true);
    expect(r309NoCmd.report.effects.targetElements.some(t=>t.elementId===520171002)).toBe(false);

    const r309=await runPublicBetaPlan({petId:500309,sourceOverride:prodFile(500309)});
    expect(r309.ok,r309.error).toBe(true);
    expect(r309.report.unhandled.actionEffects).toEqual([]);
    expect(r309.report.effects.targetElements).toContainEqual(expect.objectContaining({
      kind:'target-property-apply',elementId:520171002,attributeId:69,
    }));

    // 3. 520169 + 5101201 (500764) and 5101607 (500364 slot 102 elementMask 64/256)
    const r764=await runPublicBetaPlan({petId:500764,sourceOverride:prodFile(500764)});
    expect(r764.ok,r764.error).toBe(true);
    expect(r764.report.unhandled.actionEffects).toEqual([]);
    expect(r764.report.effects.layers).toContainEqual(expect.objectContaining({
      kind:'native-property-layer-injection',elementId:510120102,attributeId:5,applied:true,
    }));
    expect(r764.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500764',eventId:expect.stringContaining('ast_520169002.asset'),
    }));
    expect(r764.report.effects.petModifiers).toContainEqual(expect.objectContaining({
      targetId:'pet:actor-199008:500764',eventId:expect.stringContaining('ast_520169004.asset'),
    }));

    const r364=await runPublicBetaPlan({
      petId:500364,sourceOverride:prodFile(500364),
      actions:({catalog,createCnPlanningActionDraft,getCnPetCommandAction,characterId})=>[
        createCnPlanningActionDraft({id:'N',catalog,characterId,skillId:norm199,startMs:0}),
        createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
        createCnPlanningActionDraft({id:'command',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
      ],
    });
    expect(r364.ok,r364.error).toBe(true);
    expect(r364.report.effects.layers.some(l=>l.elementId===510160702&&l.targetEntityId==='actor-199008'&&l.elementalCondition?.passed===false)).toBe(true);
    expect(r364.report.effects.layers.some(l=>l.elementId===510160703&&l.targetEntityId==='actor-199008'&&l.elementalCondition?.passed===true)).toBe(true);
    expect(r364.report.effects.layers.some(l=>l.elementId===510160703&&l.targetEntityId==='pet:actor-199008:500364'&&l.elementalCondition?.passed===true)).toBe(true);

    // 4. Stage 2A calculationCondition passives (5101209, 5101305/5101614, 520201/5101222) and 5101210 LEECH honest pending gate
    for(const pid of [500001,500042,500313]){
      const r=await runPublicBetaPlan({petId:pid,sourceOverride:prodFile(pid)});
      expect(r.ok,r.error).toBe(true);
      expect(r.report.unhandled.actionEffects).toEqual([]);
    }

    // Preserve the native leech modifier and report the unbound healing settlement.
    const cand120=mergePassivesBySlot(stripPassivesFromSource(prodFile(500120)),prodFile(500120));
    const r120=await runPublicBetaPlan({petId:500120,sourceOverride:cand120});
    expect(r120.ok,r120.error).toBe(true);
    expect(r120.report.effects.petModifiers.some(m=>m.modifiers?.some(mod=>mod.attributeId===31))).toBe(true);
    expect(r120.report.effects.actorHealing).toEqual([]);
    const slot120={slot:101,skillId:5101210,name:'吸血',controlId:5101210};
    const eval120=evaluatePassiveSlot({
      slot:slot120,
      started:r120.report.nativePets.receipts.some(x=>x.kind==='native-pet-passive-start'&&x.skillId===5101210),
      pending:r120.report.unhandled.actionEffects,
      petMods:r120.report.effects.petModifiers,
      layers:r120.report.effects.layers,
      spDeltas:r120.report.deltas.filter(d=>d.trackKey==='selfEnergyChange'),
      healEffects:r120.report.effects.actorHealing,
      targetElements:r120.report.effects.targetElements,
      reachable:collectSlotReachableElements(cand120,slot120),
    });
    expect(eval120.clean).toBe(false);
    expect(eval120.status).toBe('inactive-with-evidence');
    expect(eval120.boundary).toMatchObject({reason:'cross-boundary-leech-31-no-healing-settlement',leechModifiers:1});
    for(const leechPet of [500120,500132,500360,500573,500574,500575]){
      expect(prodFile(leechPet).linkedSkills.filter(l=>l.initialPassive).map(l=>l.skillId)).toContain(5101210);
    }
  },180000);

  it('rejects non-batch non-passive linkedSkills in public-beta while allowing non-batch initialPassive',async()=>{
    const goodNonBatch=structuredClone(prodFile(500005));
    goodNonBatch.binding='normal-companion-signature-and-blink';
    delete goodNonBatch.ordinaryResponseSource;
    delete goodNonBatch.bulletGraph;
    const okRes=await runPublicBetaPlan({petId:500005,sourceOverride:goodNonBatch});
    expect(okRes.ok,okRes.error).toBe(true);
    const badNonBatch=structuredClone(goodNonBatch);
    const nonPassive=badNonBatch.linkedSkills.find(l=>l.initialPassive);
    nonPassive.initialPassive=false;
    const logicRow=badNonBatch.sourceTables.skillsub_logic.find(l=>l.skillId===nonPassive.levels[0].controlId);
    logicRow.skillLogicType=0;
    const res=await runPublicBetaPlan({petId:500005,sourceOverride:badNonBatch});
    expect(res.ok).toBe(false);
    expect(res.error).toContain('奇波附属技能缺少当前拥有等级、槽位或原生控制');
  },120000);
});
