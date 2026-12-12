import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,CN_PLANNING_MODE,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {CN_2451868_PLANNING_CATALOG} from '../../data/cnCurrentPlanningCatalog';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const han=101003,ownerActorId=`actor-${han}`,petId=500005,instanceId=`pet:${ownerActorId}:${petId}`;
const source=data(`generated/cn-character-sources/cnCharacterSource_${han}`);
const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_2451868_PLANNING_CATALOG});
const catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,maxHp:100000000,targetToughness:100000};
const actions=[createCnPlanningActionDraft({catalog,id:'hero-E',characterId:han,skillId:10100312,startMs:0})];
async function run({initialSp=100,petLevel=1,attack=1000,observationMs=15000,bossScope=true,pet=true,soulId=null,loadout,commandTimeMs=5000}={}){
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:()=>source,...(loadout?{loadLoadout:()=>loadout}:{})});
  const baseline={...base,attack,...(soulId?{nativePanel:1,nativeLoadout:1,soulessenceId:soulId,
    soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:4}:{})};
  return worker({kind:'cn-planning',resultMode:'full',bossScope,options:{planning,observationMs,baseline,
    teamSlots:[{characterId:han}],actions,...(pet?{petDeployments:[{ownerActorId,petId,petLevel,initialSp}],
      petCommands:[{id:'pet-input',ownerActorId,timeMs:commandTimeMs}]}:{})}});
}
const result=value=>{expect(value.ok,value.error).toBe(true);return value.report;};
const petHits=report=>report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.nativePetInstanceId===instanceId);

it('projects the public-beta command onto the Pet lane while the Hero skill continues, including a Pet-only plan',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const {CN_CURRENT_PLANNING_CATALOG}=await import('../../data/cnCurrentPlanningCatalog');
    const {createCnPlanningWorkerRuntime:createWorker}=await import('../../features/workbench/cnPlanningWorkerRuntime');
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_CURRENT_PLANNING_CATALOG});
    expect(planning.source.dataBuild).toBe('3217420');
    const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog:CN_CURRENT_PLANNING_CATALOG,id,characterId:han,skillId,startMs});
    const command=draft('command',10100316,200),heroSkill=draft('hero-E',10100312,0);
    const worker=createWorker();
    const options={planning,observationMs:12000,baseline:base,teamSlots:[{characterId:han}],
      petDeployments:[{ownerActorId,petId,petLevel:1,initialSp:100}]};
    const calculate=(actions,resultMode='timeline',petDeployments=options.petDeployments)=>worker({kind:'cn-planning',resultMode,bossScope:true,
      options:{...options,actions,petDeployments}});
    const mixed=result(await calculate([heroSkill,command]));
    expect(mixed.mainSkillLifecycles.map(life=>life.actionId)).toEqual(['hero-E']);
    expect(mixed.mainSkillLifecycles[0].stoppedAtMs).toBeGreaterThan(command.startMs);
    const view=projectCnPlanningTimeline({planning,actions:[heroSkill,command],report:mixed,current:true});
    const pet=view.find(action=>action.id==='command');
    expect(pet).toMatchObject({type:'kiboEvent',startMs:200,timing:{status:'computed'}});
    expect(pet.durationMs).toBeGreaterThan(0);
    expect(view.find(action=>action.id==='hero-E').durationMs).toBeGreaterThan(command.startMs);

    const alone=result(await calculate([command],'full'));
    expect(alone.mainSkillLifecycles).toHaveLength(0);
    expect(petHits(alone)).toHaveLength(3);
    const blocked=result(await calculate([command],'timeline',[{...options.petDeployments[0],initialSp:0}]));
    expect(projectCnPlanningTimeline({planning,actions:[command],report:blocked,current:true})[0]).toMatchObject({
      type:'kiboEvent',durationMs:0,timingWarning:expect.stringContaining('能量未满')});

    const yu=101010,yuActorId=`actor-${yu}`;
    const yuDraft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog:CN_CURRENT_PLANNING_CATALOG,id,characterId:yu,skillId,startMs});
    const yuActions=[...[1000,1360,1980,2780,3300].map((time,index)=>yuDraft(`normal-${index}`,10101001,time)),
      yuDraft('yu-E',10101012,8200),yuDraft('yu-command',10101016,9000)];
    const yuReport=result(await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{
      ...options,observationMs:30000,teamSlots:[{characterId:yu}],baseline:{...base,targetJointStrikeEnemyId:311004},actions:yuActions,
      petDeployments:[{ownerActorId:yuActorId,petId,petLevel:81,initialSp:100}]}}));
    const yuView=projectCnPlanningTimeline({planning,actions:yuActions,report:yuReport,current:true});
    expect(yuView).toContainEqual(expect.objectContaining({type:'kiboEvent',actionKind:'pet-response'}));
    expect(yuView).toContainEqual(expect.objectContaining({id:'yu-command',type:'kiboEvent',timing:{source:'cn-current-source-planning',status:'computed',needsTimingData:false,
      sourceIdentity:expect.any(String)}}));
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
},90000);

it('runs the authored Hero command block and independently dispatches only one Pet ultimate',async()=>{
  const command=createCnPlanningActionDraft({catalog,id:'hero-command',characterId:han,skillId:10100316,startMs:5000});
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:()=>source});
  const options={planning,observationMs:15000,baseline:base,teamSlots:[{characterId:han}],actions:[...actions,command],
    petDeployments:[{ownerActorId,petId,petLevel:1,initialSp:100}]};
  const r=result(await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options}));
  const life=r.mainSkillLifecycles.find(row=>row.actionId===command.id);
  expect(life).toMatchObject({skillId:10100316,controlId:10100316,playerStopApplied:true});
  expect(life.stoppedAtMs).toBeGreaterThan(5000);
  const receipts=r.nativePets.receipts.filter(row=>row.kind==='native-pet-command-receipt');
  expect(receipts).toMatchObject([{heroActionId:command.id,timeMs:5000,admitted:true,nativePetInstanceId:instanceId}]);
  expect(r.nativePets.receipts.filter(row=>row.kind==='native-hero-command-keyframe')).toMatchObject([{heroActionId:command.id,eventType:3}]);
  expect(petHits(r)).toHaveLength(3);
  const petStop=r.nativePets.stops.find(row=>row.slot===206);
  expect(petStop.timeMs).not.toBe(life.stoppedAtMs);
  const fromHit=result(await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,
    petDeployments:[{ownerActorId,petId,petLevel:1,initialSp:99}]}}));
  const recovery=fromHit.nativePets.hitRecovery.find(row=>row.applied>0);
  expect(recovery).toMatchObject({sourceActorId:ownerActorId,nativePetInstanceId:instanceId,shared:false,before:99,after:100,applied:1});
  expect(fromHit.deltas).toContainEqual(expect.objectContaining({hitKey:recovery.hitKey,trackKey:'selfEnergyChange',delta:0}));
  expect(petHits(fromHit)).toHaveLength(3);
  const insufficient=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:[command],
    petDeployments:[{ownerActorId,petId,petLevel:1,initialSp:99}]}});
  expect(insufficient.ok).toBe(false);
  expect(insufficient.error).toContain('能量未满');
},90000);

it('uses the actual companion blink and signature, with separate SP, hit identity, freeze and stop',async()=>{
  const r=result(await run()),pets=r.nativePets,starts=pets.receipts.filter(row=>row.kind==='native-pet-skill-start');
  expect(pets.instances).toContainEqual(expect.objectContaining({instanceId,ownerActorId,petId,maxSp:100,remainingSp:0,heroPanelInherited:false}));
  expect(starts.map(row=>[row.slot,row.skillId,row.energyBefore,row.energyAfter])).toEqual([[205,50000503,100,100],[206,50000502,100,0]]);
  const blink=pets.stops.find(stop=>stop.slot===205),stop=pets.stops.find(stop=>stop.slot===206);
  expect(starts[1].timeMs).toBe(blink.timeMs);
  expect(stop).toMatchObject({eventType:6,eventEntityId:instanceId,skillId:50000502,skillTags:[14]});
  expect(r.mainSkillLifecycles.every(life=>life.skillId!==50000502)).toBe(true);
  const hits=petHits(r);
  expect(hits).toHaveLength(3);
  expect(hits.every(hit=>hit.actionId===null&&hit.delta>0&&hit.timeMs>starts[1].timeMs&&hit.timeMs<stop.timeMs&&
    hit.sourceIdentity.skillId===50000502&&hit.sourceIdentity.skillLevel===1&&hit.sourceIdentity.attackerEntityId===instanceId)).toBe(true);
  const freezes=r.effects.freeze.filter(row=>row.elementId===500005078);
  expect(freezes.some(row=>row.id===instanceId&&row.attackerEntityId===instanceId)).toBe(true);
  expect(freezes.some(row=>row.kind==='enemy'&&row.attackerEntityId===instanceId)).toBe(true);
  const without=result(await run({pet:false}));
  expect(r.totals.selfEnergyChange).toBe(without.totals.selfEnergyChange);
},90000);

async function switchDuringPet(soulessenceId,returnAtMs=null,caster=han,commandAtMs=0){
  const yu=101010,other=data(`generated/cn-character-sources/cnCharacterSource_${yu}`);
  const incoming=caster===han?yu:han,castActorId=`actor-${caster}`;
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===han?source:other});
  const ownerBaseline={...base,nativePanel:1,nativeLoadout:1,soulessenceId,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:4};
  const switchMs=commandAtMs+520;
  return result(await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,observationMs:commandAtMs+8000,baseline:base,
    teamSlots:[{characterId:caster},{characterId:incoming}],initialActorId:castActorId,
    baselinesByCharacter:{[caster]:ownerBaseline,[incoming]:base},
    actions:[
      createCnPlanningActionDraft({catalog,id:'hero-command',characterId:caster,skillId:caster===han?10100316:10101016,startMs:commandAtMs}),
      createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:caster,targetCharacterId:incoming,startMs:switchMs}),
      ...(returnAtMs==null?[]:[createCnPlanningSwitchDraft({catalog,id:'switch-back',actorCharacterId:incoming,targetCharacterId:caster,startMs:returnAtMs})])],
    petDeployments:[{ownerActorId:castActorId,petId,petLevel:1,initialSp:100}]}}));
}

it('retains the Pet after the Hero stops, then runs its own deferred exit without a false clear80',async()=>{
  const r=await switchDuringPet(10197);
  const hero=r.mainSkillLifecycles.find(row=>row.actionId==='hero-command');
  const pet=r.nativePets.stops.find(row=>row.slot===206);
  expect(hero).toMatchObject({stoppedAtMs:520,playerStopApplied:true});
  expect(pet.timeMs).toBeGreaterThan(hero.stoppedAtMs);
  expect(petHits(r)).toHaveLength(3);
  expect(petHits(r).some(hit=>hit.timeMs>520)).toBe(true);
  expect(r.nativePets.fieldEvents).toContainEqual(expect.objectContaining({kind:'native-pet-switch-ignored-during-ultimate',
    timeMs:520,requestId:'switch',nativePetInstanceId:instanceId,visible:true}));
  const start=r.nativePets.fieldEvents.find(event=>event.kind==='native-pet-exit-start');
  const exit=r.nativePets.fieldEvents.find(event=>event.kind==='native-pet-exit-finish');
  expect(start.timeMs).toBe(pet.timeMs+20);
  expect(exit).toMatchObject({nativePetInstanceId:instanceId,visible:false,effectsCleared:false,exitBattleFieldObserved:false});
  expect(exit.timeMs-start.timeMs).toBeGreaterThanOrEqual(1000);
  expect(exit.timeMs-start.timeMs).toBeLessThanOrEqual(1020);
  const effects=r.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19007702);
  expect(effects.some(row=>row.type==='EFFECT_REMOVED'&&row.timeMs===exit.timeMs)).toBe(false);
  const refresh=effects.find(row=>row.type==='EFFECT_REFRESHED'&&row.timeMs>exit.timeMs);
  expect(refresh).toMatchObject({targetId:instanceId,timeMs:3020});
  expect(refresh.sourceIdentity.timeTrigger.elapsedSeconds).toBeCloseTo(2.02,4);
},90000);

it('routes Starseed from the retained Pet stop to the stopping Pet and actual foreground',async()=>{
  const r=await switchDuringPet(10198,null,han,5000);
  const pet=r.nativePets.stops.find(row=>row.slot===206);
  expect(pet.timeMs).toBe(6800);
  const layers=r.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19007602&&
    row.sourceIdentity.nativeAfterSkillEffectsEventId===pet.id&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(row.type));
  expect(layers.map(row=>row.targetId).sort()).toEqual(['actor-101010',instanceId].sort());
  expect(layers.every(row=>row.timeMs===pet.timeMs)).toBe(true);
},90000);

it('does not borrow the foreground pet for a Starseed wearer with no companion',async()=>{
  const yu=101010,other=data(`generated/cn-character-sources/cnCharacterSource_${yu}`);
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===han?source:other});
  const r=result(await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
    planning,observationMs:19000,baseline:base,teamSlots:[{characterId:han},{characterId:yu}],initialActorId:ownerActorId,
    baselinesByCharacter:{[han]:{...base,nativePanel:1,nativeLoadout:1,soulessenceId:10198,
      soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:4}},
    actions:[
      ...actions,
      createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:han,targetCharacterId:yu,startMs:5520}),
      createCnPlanningActionDraft({catalog,id:'command',characterId:yu,skillId:10101016,startMs:11000}),
    ],
    petDeployments:[{ownerActorId:`actor-${yu}`,petId,petLevel:1,initialSp:100}],
  }}));
  const pet=r.nativePets.stops.find(row=>row.slot===206);
  expect(pet).toBeDefined();
  expect(r.effects.loadoutLifecycle.some(row=>row.sourceIdentity.elementConfigId===19007602&&
    row.sourceIdentity.nativeAfterSkillEffectsEventId===pet.id)).toBe(false);
},90000);

it('keeps the companion visible when its original Hero returns before PetUltimateFinish',async()=>{
  // Xiaoyu has no slot 201; her actual ordinary exit can finish before the
  // retained ultimate. Han's opening leave skill cannot be interrupted here.
  const r=await switchDuringPet(10197,1420,101010);
  const stop=r.nativePets.stops.find(row=>row.slot===206);
  expect(stop.timeMs).toBeGreaterThan(1420);
  expect(r.nativePets.fieldEvents).toContainEqual(expect.objectContaining({kind:'native-pet-switch-ignored-during-ultimate',
    requestId:'switch-back',mode:'enter',timeMs:1420}));
  expect(r.nativePets.fieldEvents).toContainEqual(expect.objectContaining({kind:'native-pet-ultimate-finish',lastIsPresent:true,timeMs:stop.timeMs}));
  expect(r.nativePets.fieldEvents.some(event=>event.kind==='native-pet-exit-finish')).toBe(false);
  expect(r.nativePets.instances[0]).toMatchObject({ownerActorId:'actor-101010',visible:true});
},90000);

it('uses the same Starseed source graph for Hero-to-Pet buffs and the real Pet-to-Hero stop',async()=>{
  const actual=result(await run({soulId:10198}));
  const attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects');
  for(const profile of effects.gradeSkills.filter(p=>p.skillEntryId===1900760))
    for(const row of profile.overrides.filter(r=>r.elementId===19007602))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
  const neutral=result(await run({soulId:10198,loadout:{...attributes,effects}}));
  const stop=actual.nativePets.stops.find(row=>row.slot===206),
    heroStop=actual.mainSkillLifecycles.find(row=>row.actionId==='hero-E'),
    effectsFor=actual.effects.loadoutLifecycle.filter(e=>e.sourceIdentity.elementConfigId===19007602);
  expect(effectsFor).toContainEqual(expect.objectContaining({targetId:instanceId,actionId:'hero-E',timeMs:heroStop.stoppedAtMs,
    type:'EFFECT_APPLIED',modifiers:[expect.objectContaining({attributeId:52,valueRaw:2200})]}));
  expect(effectsFor).toContainEqual(expect.objectContaining({targetId:ownerActorId,actionId:null,timeMs:stop.timeMs,
    sourceIdentity:expect.objectContaining({nativeAfterSkillEffectsEventId:stop.id})}));
  const buffed=petHits(actual),unbuffed=petHits(neutral);
  expect(buffed).toHaveLength(3);expect(buffed.every((row,i)=>row.delta>unbuffed[i].delta)).toBe(true);
  expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
  const clipped=result(await run({soulId:10198,observationMs:5500}));
  expect(clipped.nativePets.stops.some(row=>row.slot===206)).toBe(false);
  expect(clipped.effects.loadoutLifecycle.some(row=>row.actionId===null&&row.sourceIdentity.elementConfigId===19007602)).toBe(false);
},90000);

it('repeats the equipped SelfPet modifier and keeps its permanent Block marker singular',async()=>{
  const active=result(await run({soulId:10197}));
  const effects=data('cnPlanningLoadoutEffects'),attributes=data('cnPlanningLoadoutCatalog');
  for(const p of effects.gradeSkills.filter(p=>p.skillEntryId===1900770))
    for(const row of p.overrides.filter(r=>r.elementId===19007702))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
  const control=result(await run({soulId:10197,loadout:{...attributes,effects}}));
  const life=active.effects.loadoutLifecycle.filter(e=>e.sourceIdentity.skillEntryId===1900770);
  const applied=life.filter(e=>e.sourceIdentity.elementConfigId===19007702&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
  expect(applied.slice(0,3).map(e=>e.timeMs)).toEqual([20,2020,4020]);
  expect(applied.every(e=>e.targetId===instanceId&&e.sourceIdentity.clearExecutorEntityId===instanceId&&
    e.sourceIdentity.nativeSourceClearFlags===80&&e.sourceIdentity.timeTrigger.effectTargetType===13)).toBe(true);
  expect(life.filter(e=>e.sourceIdentity.elementConfigId===19007705&&e.type==='EFFECT_APPLIED')).toHaveLength(1);
  expect(life.every(e=>e.targetId===instanceId)).toBe(true);
  expect(petHits(active)).toHaveLength(3);
  expect(petHits(active).every((hit,index)=>hit.delta>petHits(control)[index].delta)).toBe(true);
  expect(active.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
},90000);

it('matches all ten frozen Starseed and Sleep Well grades against zeroed native overrides',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const {CN_CURRENT_PLANNING_CATALOG}=await import('../../data/cnCurrentPlanningCatalog');
    const {createCnPlanningWorkerRuntime:createWorker}=await import('../../features/workbench/cnPlanningWorkerRuntime');
    const current=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_CURRENT_PLANNING_CATALOG});
    const team=[han,101010,199008],attributes=data('cn3217420LoadoutCatalog'),effects=data('cn3217420LoadoutEffects');
    const neutral=structuredClone(effects);
    for(const profile of neutral.gradeSkills){
      if(![1900760,1900770].includes(profile.skillEntryId))continue;
      for(const row of profile.overrides.filter(row=>[19007602,19007702].includes(row.elementId)))
        row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
    }
    const activeWorker=createWorker({loadLoadout:()=>({...attributes,effects})});
    const neutralWorker=createWorker({loadLoadout:()=>({...attributes,effects:neutral})});
    const setup={planning:current,observationMs:14000,baseline:base,
      teamSlots:team.map(characterId=>({characterId})),initialActorId:ownerActorId,
      petDeployments:team.map(characterId=>({ownerActorId:`actor-${characterId}`,petId,petLevel:1,initialSp:100})),
      actions:[createCnPlanningActionDraft({catalog:CN_CURRENT_PLANNING_CATALOG,id:'hero-E',characterId:han,skillId:10100312,startMs:0}),
        createCnPlanningActionDraft({catalog:CN_CURRENT_PLANNING_CATALOG,id:'hero-Q',characterId:han,skillId:10100316,startMs:5000})]};
    for(const [soulessenceId,damage] of [[10198,[28,29,29,30,30]],[10197,[30,31,32,33,34]]]){
      for(const [soulessenceGrade,expected] of damage.entries()){
        const request={kind:'cn-planning',resultMode:'full',bossScope:true,options:{...setup,
          baselinesByCharacter:{[han]:{...base,nativePanel:1,nativeLoadout:1,soulessenceId,
            soulessenceLevel:50,soulessenceRank:2,soulessenceGrade}}}};
        const hits=async worker=>petHits(result(await worker(request))).filter(row=>row.timeMs>=5000).map(row=>row.delta);
        expect(await hits(activeWorker),`灵子 ${soulessenceId} 品阶 ${soulessenceGrade}`).toEqual([expected,expected,expected]);
        expect(await hits(neutralWorker)).toEqual([26,26,26]);
      }
    }
  }finally{vi.unstubAllEnvs();vi.resetModules();}
},180000);

it('keeps two matching Pet species separate when Starseed and Sleep Well run on different owners',async()=>{
  const yu=101010,yuActor=`actor-${yu}`,yuPet=`pet:${yuActor}:${petId}`,other=data(`generated/cn-character-sources/cnCharacterSource_${yu}`);
  const gear=soulessenceId=>({...base,nativePanel:1,nativeLoadout:1,soulessenceId,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:4});
  const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const options={planning,observationMs:19000,baseline:base,teamSlots:[{characterId:han},{characterId:yu}],initialActorId:ownerActorId,
    baselinesByCharacter:{[han]:gear(10198),[yu]:gear(10197)},
    actions:[...actions,skill('han-command',han,10100316,5000),
      createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:han,targetCharacterId:yu,startMs:5520}),
      skill('yu-command',yu,10101016,11000)],
    petDeployments:[ownerActorId,yuActor].map(ownerActorId=>({ownerActorId,petId,petLevel:1,initialSp:99}))};
  const run=async (neutral,input=options)=>{
    const effects=data('cnPlanningLoadoutEffects'),attributes=data('cnPlanningLoadoutCatalog');
    if(neutral)for(const p of effects.gradeSkills.filter(p=>p.skillEntryId===1900770))
      for(const row of p.overrides.filter(r=>r.elementId===19007702))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
    const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===han?source:other,loadLoadout:()=>({...attributes,effects})});
    return worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:input});
  };
  const actual=result(await run(false)),neutral=result(await run(true));
  const hits=(report,id)=>report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.nativePetInstanceId===id);
  const firstRecovery=actual.nativePets.hitRecovery.filter(row=>row.timeMs===1040);
  const starts=actual.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
  const layers=actual.effects.loadoutLifecycle.filter(e=>[19007602,19007702].includes(e.sourceIdentity.elementConfigId));
  const star=layers.filter(e=>e.sourceIdentity.elementConfigId===19007602),sleep=layers.filter(e=>e.sourceIdentity.elementConfigId===19007702);
  const hanStop=actual.nativePets.stops.find(row=>row.slot===206&&row.eventEntityId===instanceId);
  expect(firstRecovery).toContainEqual(expect.objectContaining({nativePetInstanceId:instanceId,sourceActorId:ownerActorId,shared:false,before:99,after:100}));
  expect(firstRecovery).toContainEqual(expect.objectContaining({nativePetInstanceId:yuPet,sourceActorId:ownerActorId,shared:true,before:99,after:100}));
  expect(starts.map(r=>[r.nativePetInstanceId,r.energyBefore,r.energyAfter])).toEqual([[instanceId,100,0],[yuPet,100,0]]);
  expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({timeMs:5520,accepted:true,targetActorId:yuActor}));
  expect(star.some(e=>e.targetId===instanceId)).toBe(true);
  expect(star.every(e=>e.targetId!==yuPet)).toBe(true);
  expect(star.filter(e=>e.timeMs===hanStop.timeMs&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)&&
    e.sourceIdentity.nativeAfterSkillEffectsEventId===hanStop.id).map(e=>e.targetId).sort()).toEqual([yuActor,instanceId].sort());
  expect(sleep.some(e=>e.type==='EFFECT_APPLIED')).toBe(true);
  expect(sleep.every(e=>e.targetId===yuPet&&e.sourceIdentity.clearExecutorEntityId===yuPet)).toBe(true);
  expect(hits(actual,instanceId)).toHaveLength(3);expect(hits(actual,yuPet)).toHaveLength(3);
  expect(hits(actual,instanceId).map(e=>[e.timeMs,e.delta])).toEqual(hits(neutral,instanceId).map(e=>[e.timeMs,e.delta]));
  expect(hits(actual,yuPet).every((hit,i)=>hit.delta>hits(neutral,yuPet)[i].delta)).toBe(true);
  expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
  expect(actual.pendingDamageActions).toEqual([]);expect(neutral.pendingDamageActions).toEqual([]);
  const uncharged=await run(false,{...options,actions:options.actions.slice(1)});
  expect(uncharged.ok).toBe(false);expect(uncharged.error).toContain('han-command 未通过：奇波能量未满');
},90000);

it('retains insufficient earned energy without starting a Pet cast or altering Hero results',async()=>{
  const r=result(await run({initialSp:0})),without=result(await run({pet:false}));
  const recovery=r.nativePets.hitRecovery;
  expect(recovery.length).toBeGreaterThan(0);
  const earned=recovery.at(-1).after;
  expect(earned).toBeGreaterThan(0);expect(earned).toBeLessThan(100);
  expect(r.nativePets.receipts).toMatchObject([{kind:'native-pet-command-receipt',admitted:false,reason:'pet-energy-not-full',energy:earned}]);
  expect(r.nativePets.stops).toEqual([]);expect(petHits(r)).toEqual([]);expect(r.totals).toEqual(without.totals);
},90000);

it('checks the actual threshold at the source position, without borrowing a later Han hit',async()=>{
  const early=result(await run({initialSp:99,commandTimeMs:1020})),
    shy=result(await run({initialSp:98.13,commandTimeMs:1040})),
    full=result(await run({initialSp:98.15,commandTimeMs:1040}));
  const command=report=>report.nativePets.receipts.find(row=>row.kind==='native-pet-command-receipt');
  expect(command(early)).toMatchObject({timeMs:1020,admitted:false,reason:'pet-energy-not-full',energy:99});
  expect(early.nativePets.hitRecovery[0]).toMatchObject({timeMs:1040,petRecoverSp:18600,before:99,after:100});
  expect(early.nativePets.instances[0].remainingSp).toBe(100);expect(petHits(early)).toEqual([]);
  expect(command(shy)).toMatchObject({timeMs:1040,admitted:false,reason:'pet-energy-not-full'});
  expect(command(shy).energy).toBeCloseTo(99.99,4);expect(petHits(shy)).toEqual([]);
  expect(command(full)).toMatchObject({timeMs:1040,admitted:true,energy:100});
  expect(full.nativePets.hitRecovery[0].sourceSequencePath.slice(0,2)).toEqual([52,3]);
  expect(command(full).sourceSequencePath.slice(0,2)).toEqual([52,5]);
  expect(petHits(full)).toHaveLength(3);
},90000);

it('uses the Pet rank override and never substitutes its Hero partner attack',async()=>{
  const low=result(await run()),changedHero=result(await run({attack:2000})),trained=result(await run({petLevel:81}));
  expect(petHits(changedHero).map(hit=>hit.delta)).toEqual(petHits(low).map(hit=>hit.delta));
  const high=petHits(trained);
  expect(high).toHaveLength(3);
  expect(high.every((hit,i)=>hit.sourceIdentity.skillLevel===5&&hit.delta>petHits(low)[i].delta)).toBe(true);
  expect(trained.nativePets.instances[0].attack).toBe(low.nativePets.instances[0].attack);
},90000);

it('keeps each actual front-line partner and its SP separate across a team switch',async()=>{
  const yu=101010,yuId=`actor-${yu}`,other=data(`generated/cn-character-sources/cnCharacterSource_${yu}`);
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===han?source:other});
  const input={planning,observationMs:18000,baseline:base,teamSlots:[{characterId:han},{characterId:yu}],
    initialActorId:ownerActorId,actions:[...actions,createCnPlanningSwitchDraft({catalog,id:'switch',
      actorCharacterId:han,targetCharacterId:yu,startMs:9500})],
    petDeployments:[ownerActorId,yuId].map(ownerActorId=>({ownerActorId,petId,petLevel:1,initialSp:100})),
    petCommands:[{id:'wrong-early',ownerActorId:yuId,timeMs:3500},{id:'han-pet',ownerActorId,timeMs:5000},
      {id:'wrong-late',ownerActorId,timeMs:12300},{id:'yu-pet',ownerActorId:yuId,timeMs:12500}]};
  const r=result(await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:input}));
  const receipts=r.nativePets.receipts.filter(row=>row.kind==='native-pet-command-receipt');
  expect(receipts.map(row=>[row.id,row.admitted,row.reason])).toEqual([
    ['wrong-early',false,'owner-not-controlled'],['han-pet',true,null],
    ['wrong-late',false,'owner-not-controlled'],['yu-pet',true,null]]);
  expect(r.nativePets.hitRecovery.filter(row=>row.timeMs===1040).map(row=>[row.ownerActorId,row.shared,row.petRecoverSp])).toEqual([
    [ownerActorId,false,18600],[yuId,true,18600],
  ]);
  for(const pet of r.nativePets.instances){
    const hits=r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.nativePetInstanceId===pet.instanceId);
    expect(hits).toHaveLength(3);expect(hits.every(hit=>hit.actorId===pet.ownerActorId&&hit.delta>0)).toBe(true);
    const spend=r.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.nativePetInstanceId===pet.instanceId&&row.slot===206);
    expect(spend).toMatchObject({energyBefore:100,energyAfter:0});
    const later=r.nativePets.hitRecovery.filter(row=>row.nativePetInstanceId===pet.instanceId&&row.timeMs>spend.timeMs);
    expect(pet.remainingSp).toBe(later.at(-1)?.after??0);
  }
  expect(r.nativePets.instances.find(pet=>pet.ownerActorId===ownerActorId).remainingSp).toBeGreaterThan(0);
},90000);

it('routes an authored command on the incoming Hero after a real team switch',async()=>{
  const yu=101010,yuId=`actor-${yu}`,other=data(`generated/cn-character-sources/cnCharacterSource_${yu}`);
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===han?source:other});
  const options={planning,observationMs:22000,
    baseline:base,teamSlots:[{characterId:han},{characterId:yu}],initialActorId:ownerActorId,
    actions:[...actions,createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:han,targetCharacterId:yu,startMs:5000})],
    petDeployments:[{ownerActorId:yuId,petId,petLevel:1,initialSp:99}]};
  const request={kind:'cn-planning',resultMode:'full',bossScope:true};
  const entry=result(await worker({...request,options})).mainSkillLifecycles.find(l=>l.actorId===yuId);
  expect(entry?.playerStopApplied).toBe(true);
  const startMs=entry.stoppedAtMs+20;
  const command=createCnPlanningActionDraft({catalog,id:'yu-command',characterId:yu,skillId:10101016,startMs});
  const r=result(await worker({...request,options:{...options,actions:[...options.actions,command]}}));
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='yu-command')).toMatchObject({actorId:yuId,skillId:10101016,playerStopApplied:true});
  expect(r.nativePets.receipts.filter(row=>row.kind==='native-pet-command-receipt')).toMatchObject([
    {heroActionId:'yu-command',actorId:yuId,timeMs:startMs,admitted:true,energy:100}]);
  expect(r.nativePets.hitRecovery).toContainEqual(expect.objectContaining({
    nativePetInstanceId:`pet:${yuId}:${petId}`,sourceActorId:ownerActorId,ownerActorId:yuId,shared:true,before:99,after:100}));
  expect(r.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId===`pet:${yuId}:${petId}`)).toHaveLength(3);
},90000);
