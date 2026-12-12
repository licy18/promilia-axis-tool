import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import graphs from '../../data/generated/cn3217420PetGeneSkills.json';
import statuses from '../../data/generated/cn3217420PetGeneSkillStatus.json';
import {resolveCnPetGeneEffects} from '../../domain/cnPanelCultivation';

const characterId=101010,ownerActorId='actor-101010',petId=500537;
const geneSlots=(...ids)=>ids.map((geneId,index)=>({slot:index+1,geneId,geneLevel:0}));
const petToughness=report=>report.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.sourceIdentity?.nativePetInstanceId)
  .reduce((total,row)=>total+row.delta,0);

it('preserves the native controls, references, owned level overrides and fixed Boss boundaries',()=>{
  const controls=Object.values(graphs.controls);
  expect(controls.reduce((counts,{bucket})=>({...counts,[bucket]:(counts[bucket]??0)+1}),{}))
    .toEqual({A:96,B:11,C:8});
  expect(Object.keys(graphs.elementsByKey)).toHaveLength(296);
  for(const item of controls){
    expect(statuses.entries[item.geneId].status).toBe(item.executionStatus);
    expect(item.level).toBe(1);
    expect(item.objectKeys.every(key=>graphs.elementsByKey[key])).toBe(true);
    expect(item.levelOverrides.every(row=>row.skillId===item.skillId&&row.level===1)).toBe(true);
    expect(item.program.instructions.flatMap(row=>row.ownElements).every(row=>item.objectKeys.includes(row.sourceKey))).toBe(true);
  }
  expect(graphs.controls[536021].program.instructions[0].fields.elementDataList).toEqual([
    expect.objectContaining({null:true}),expect.objectContaining({null:true}),
  ]);
  expect(Object.values(statuses.entries).filter(item=>item.status==='fixed-boss-inactive')).toHaveLength(11);
  expect(Object.values(statuses.entries).filter(item=>item.status==='executable')).toHaveLength(104);
});

describe('3217420 奇波因子无头战斗',()=>{
  let run,options,switchOut;
  beforeAll(async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    const [
      {createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,resolveCnPlanningSource},
      {CN_PLANNING_REFERENCE_BASELINE},
      {createCnPlanningWorkerRuntime},
    ]=await Promise.all([
      import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
    ]);
    const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
    options={
      planning,teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100},
      actions:[createCnPlanningActionDraft({catalog,id:'hero-skill',characterId,skillId:10101012,startMs:0})],
    };
    switchOut=createCnPlanningSwitchDraft({catalog,id:'switch-out',actorCharacterId:characterId,targetCharacterId:109002,startMs:10000});
    const worker=createCnPlanningWorkerRuntime();
    run=async({observationMs=11000,commands=[3000],switchBeforeCooldown=false,targetAvailableAtMs,...pet}={})=>{
      const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{
        ...options,observationMs,targetAvailableAtMs,
        ...(switchBeforeCooldown?{initialActorId:ownerActorId,teamSlots:[...options.teamSlots,{characterId:109002}],
          actions:[...options.actions,switchOut]}:{}),
        petCommands:commands.map(timeMs=>({id:`command-${timeMs}`,ownerActorId,timeMs})),
        petDeployments:[{ownerActorId,petId,petLevel:72,signatureLevel:1,initialSp:100,...pet}],
      }});
      expect(result.ok,result.error).toBe(true);
      return result.report;
    };
  });
  afterAll(()=>{vi.unstubAllEnvs();vi.resetModules();});

  it('applies native L1 periodic SP before the actual command gate',async()=>{
    const options={initialSp:92};
    const baseline=await run(options);
    const buffed=await run({...options,geneSlots:geneSlots(532079)});
    const receipt=report=>report.nativePets.receipts.find(row=>row.kind==='native-pet-command-receipt');
    expect(receipt(baseline)).toMatchObject({admitted:false,reason:'pet-energy-not-full'});
    expect(receipt(baseline).energy).toBeLessThan(100);
    expect(receipt(buffed)).toMatchObject({admitted:true,energy:100});
    expect(buffed.nativePets.directRecovery).toContainEqual(expect.objectContaining({
      timeMs:20,elementId:532079002,generated:8,before:92,after:100,provenance:expect.objectContaining({origin:'geneSlots'}),
    }));
    expect(buffed.nativePets.receipts).toContainEqual(expect.objectContaining({kind:'native-pet-skill-start',slot:206}));
  });

  it('moves actual ordinary Kibo skill starts forward with native property 115',async()=>{
    const options={observationMs:28000};
    const baseline=await run(options);
    const reduced=await run({...options,geneSlots:geneSlots(533041)});
    const starts=report=>report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===1).map(row=>row.timeMs);
    expect(starts(baseline)).toEqual([0,16920,24920]);
    expect(starts(reduced)).toEqual([0,16920,23920]);
    expect(reduced.effects.petModifiers.flatMap(effect=>effect.modifiers)).toContainEqual(
      expect.objectContaining({attributeId:115,valueRaw:-1260}));
  });

  it('uses real damage callbacks and never creates a low-HP heal for the full-HP reference',async()=>{
    const baseline=await run();
    const buffed=await run({geneSlots:geneSlots(532058,532091)});
    const damageMinus=await run({geneSlots:geneSlots(531019)});
    expect(buffed.damageCurve.total).toBeGreaterThan(baseline.damageCurve.total);
    expect(damageMinus.damageCurve.total).toBeLessThan(baseline.damageCurve.total);
    expect(buffed.nativePets.instances[0].panelCultivation.diagnostics).toContainEqual(
      expect.objectContaining({geneId:532091,status:'fixed-boss-inactive'}));
    expect(buffed.effects.layers).toContainEqual(expect.objectContaining({kind:'native-owner-listener',elementId:532091001,eventType:13}));
    expect(buffed.effects.layers.some(row=>row.elementId===532091002)).toBe(false);
  });

  it('uses Kibo skill tags at the before-skill edge and keeps unmatched element and critical conditions scoped',async()=>{
    const report=await run({geneSlots:geneSlots(531067,532047,532054,532082)});
    const beforeSkill=report.effects.layers.filter(row=>row.kind==='native-pet-skill-trigger'&&row.elementId===53106701);
    expect(beforeSkill).toEqual(expect.arrayContaining([
      expect.objectContaining({eventType:5,passed:false,skillId:508003,timeMs:0}),
      expect.objectContaining({eventType:5,passed:true,skillId:50053701,timeMs:3080}),
    ]));
    expect(report.effects.layers.find(row=>row.elementId===53106702)).toMatchObject({
      kind:'native-property-layer-injection',attributeId:1,valueRaw:-150,timeMs:3080,
    });
    const modifiers=report.effects.petModifiers.flatMap(effect=>effect.modifiers);
    expect(modifiers).toEqual(expect.arrayContaining([
      expect.objectContaining({attributeId:7,valueRaw:500,calculationCondition:{policy:'source-active-skill-tag-on-damage',skillTag:14}}),
      expect.objectContaining({attributeId:8,valueRaw:1130,calculationCondition:{policy:'source-active-skill-tag-on-damage',skillTag:14}}),
      expect.objectContaining({attributeId:7,valueRaw:200}),
      expect.objectContaining({attributeId:8,valueRaw:300}),
    ]));
    expect(report.effects.layers.find(row=>row.elementId===532054001)).toMatchObject({kind:'native-owner-listener',eventType:10});
    expect(report.effects.layers.some(row=>row.elementId===532054002)).toBe(false);
  });

  it('binds the five special factors to raw starter properties and enhances actual hit SP through 105',async()=>{
    const baseline=await run({initialSp:98.5});
    const enhanced=await run({initialSp:98.5,geneSlots:geneSlots(533040,533041,533042,533809,533823)});
    const mods=enhanced.effects.petModifiers.flatMap(effect=>effect.modifiers);
    const cooldown=mods.filter(m=>m.attributeId===115);
    expect(cooldown.filter(m=>m.bucket==='dynamicPercent').map(m=>m.valueRaw).sort((a,b)=>a-b))
      .toEqual([-1680,-1260,-840]);
    expect(cooldown.filter(m=>m.bucket==='dynamicExtra').map(m=>m.valueRaw))
      .toEqual([expect.closeTo(-0.1,6),expect.closeTo(-0.21,6)]);
    expect(mods).toContainEqual(expect.objectContaining({attributeId:105,valueRaw:1100}));
    const command=report=>report.nativePets.receipts.find(row=>row.kind==='native-pet-command-receipt');
    expect(command(baseline).admitted).toBe(false);
    expect(command(enhanced)).toMatchObject({admitted:true,energy:100});
    expect(enhanced.nativePets.hitRecovery[0].generated).toBeGreaterThan(baseline.nativePets.hitRecovery[0].generated);
  });

  it('uses the actual Kibo skill stop and preserves zero-lifetime and formula-200001 boundaries',async()=>{
    const report=await run({observationMs:21000,geneSlots:geneSlots(532068,533810,533813,533801)});
    const layers=report.effects.layers;
    const testsFor=elementId=>layers.filter(row=>row.kind==='native-pet-skill-trigger'&&row.elementId===elementId);
    expect(testsFor(533810001)).toEqual(expect.arrayContaining([
      expect.objectContaining({passed:false,reason:'condition'}),
      expect.objectContaining({passed:true,skillId:50053701,timeMs:16920}),
    ]));
    expect(layers.find(row=>row.elementId===533810002)).toMatchObject({kind:'native-pet-gene-cooldown',valueRaw:-1});
    // The skill-stop feedback precedes the ordinary readiness check in this frame.
    const nextOrdinary=report.timelineReview.cooldownWindows.find(row=>row.slot===1&&row.startMs===16920);
    expect(nextOrdinary).toMatchObject({closed:false,endMs:21000,
      transitions:[{kind:'cast',timeMs:16920,after:{remainingMs:8000}}]});
    expect(report.nativePets.directRecovery).toContainEqual(expect.objectContaining({
      elementId:532068002,generated:expect.closeTo(0.6,5),
    }));
    for(const elementId of [533801001,533813001]){
      expect(layers).toContainEqual(expect.objectContaining({kind:'native-element-expiry',elementId,timeMs:20}));
      expect(layers.some(row=>row.elementId===elementId+1)).toBe(false);
    }
    const mixed=resolveCnPetGeneEffects({geneSlots:geneSlots(533801,533810,533814)});
    expect(mixed.staticAttributes).toMatchObject({51:2110,60:2110,1001:1100,222:1000});
  });

  it.each([
    ['off field', {switchBeforeCooldown:true}],
    ['target unavailable', {targetAvailableAtMs:25000}],
    ['feedback on the last observed frame', {switchBeforeCooldown:true,observationMs:16920}],
  ])('records 533810 cooldown recovery %s without a later readiness check',async(_label,settings)=>{
    const report=await run({observationMs:21000,...settings,geneSlots:geneSlots(533810)});
    const effect=report.effects.layers.find(row=>row.elementId===533810002);
    expect(effect).toMatchObject({kind:'native-pet-gene-cooldown',timeMs:16920,valueRaw:-1});
    const windows=report.timelineReview.cooldownWindows.filter(row=>row.ownerKind==='kibo'&&row.slot===206);
    expect(windows).toEqual([expect.objectContaining({startMs:3080,endMs:16920,closed:true,
      transitions:[expect.objectContaining({kind:'cast'}),
        expect.objectContaining({kind:'modify',timeMs:16920,after:{mode:'default',remainingMs:0}})]})]);
  });

  it('selects exactly one original target branch and applies enemy debuffs after actual hits',async()=>{
    const report=await run({geneSlots:geneSlots(533802,533817)});
    const selection=report.effects.layers.find(row=>row.kind==='native-pet-gene-target-selection');
    expect(selection).toMatchObject({elementId:533802005,timeMs:20});
    expect(selection.candidates.map(row=>row.weight)).toEqual([10000,10000,10000]);
    expect(selection.elementIds).toHaveLength(1);
    expect([533802002,533802003,533802004]).toContain(selection.elementIds[0]);
    expect(report.effects.targetElements).toContainEqual(expect.objectContaining({
      kind:'target-element-admission',elementId:selection.elementIds[0],admitted:true,
    }));
    const reduced=report.effects.targetElements.filter(row=>row.kind==='target-element-admission'&&
      row.elementId>=533817002&&row.elementId<=533817011&&row.admitted);
    expect(new Set(reduced.map(row=>row.elementId)).size).toBe(10);
    expect(reduced.every(row=>row.timeMs>20)).toBe(true);
  });

  it('deduplicates captured versus manual declaration and does not also apply the 533814 dynamic 222',async()=>{
    const baseline=await run();
    const configured=await run({geneSlots:geneSlots(533041,533041,533814),
      capturedModuleSkills:[{moduleType:5,subModuleId:1,skillId:533041,skillLv:1}]});
    expect(configured.nativePets.instances[0].capturedModuleSkills).toEqual([
      expect.objectContaining({skillId:533041,status:'modeled',origin:'capturedModuleSkills'}),
      expect.objectContaining({skillId:533814,status:'modeled',origin:'geneSlots'}),
    ]);
    const passiveStarts=configured.nativePets.receipts.filter(row=>row.kind==='native-pet-passive-start'&&row.skillId===533041);
    expect(passiveStarts).toHaveLength(1);
    const attributes=configured.effects.petModifiers.flatMap(effect=>effect.modifiers);
    expect(attributes.filter(row=>row.attributeId===222&&row.valueRaw===1000)).toHaveLength(0);
    expect(resolveCnPetGeneEffects({geneSlots:geneSlots(533814)}).staticAttributes[222]).toBe(1000);
    expect(petToughness(configured)).toBeGreaterThan(petToughness(baseline));
  });

  it('uses the 533814 L1 leaf when both captured 222 and the configured contribution are absent',async()=>{
    const capturedModuleSkills=[{moduleType:5,subModuleId:1,skillId:533814,skillLv:1}];
    const options={observationMs:10000};
    const configured=await run({...options,geneSlots:geneSlots(533814)});
    const baseline=await run(options);
    const combatAttributes={1:2000,222:20000};
    const explicit=await run({...options,combatAttributes});
    expect(petToughness(baseline)).toBe(21);
    expect(petToughness(configured)).toBe(28);
    expect(petToughness(explicit)).toBeGreaterThan(28);

    for(const {pet,expectedToughness,usesNative222} of [
      {pet:{},expectedToughness:28,usesNative222:true},
      {pet:{combatAttributes:{1:2000}},expectedToughness:28,usesNative222:true},
      {pet:{combatAttributes},expectedToughness:petToughness(explicit),usesNative222:false},
      {pet:{geneSlots:geneSlots(533814)},expectedToughness:28,usesNative222:false},
      {pet:{geneSlots:geneSlots(533814),combatAttributes},expectedToughness:petToughness(explicit),usesNative222:false},
    ]){
      const report=await run({...options,...pet,capturedModuleSkills});
      expect(report.nativePets.instances[0].capturedModuleSkills).toEqual([
        expect.objectContaining({skillId:533814,status:'modeled',origin:'capturedModuleSkills'}),
      ]);
      expect(report.nativePets.receipts.filter(row=>row.kind==='native-pet-passive-start'&&row.skillId===533814)).toHaveLength(1);
      expect(report.effects.layers.filter(row=>row.elementId===533814002)).toEqual(usesNative222?
        [expect.objectContaining({kind:'native-property-layer-injection',attributeId:222,valueRaw:1000})]:[]);
      expect(petToughness(report)).toBe(expectedToughness);
    }
  });
});
