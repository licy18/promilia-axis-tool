import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0};
const draft=(id,hero,skill,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:hero,skillId:skill,startMs});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const json=p=>JSON.parse(readFileSync(p,'utf8'));
it('joins Kat and Moyin declarations to the same existing team Player before merging actor-specific observations',()=>{
  const input=createCnTeamPlanningInput({planning,initialActorId:'actor-108005',teamSlots:[{characterId:108005},{characterId:109001}],
    baseline:{...baseline,grade:6},actions:[draft('kat-Q',108005,10800513,0)]},[108005,109001].map(id=>{
    const raw=json(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`);
    return createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  }));
  const contract=input.cnCombatContract,player=contract.actionLayerBindings.nativeLayerState.sourcePlayer;
  expect(player).toMatchObject({policy:'source-team-controlled-player-no-incoming-reference',initialElementState:'declared-empty',actorIds:['actor-108005','actor-109001']});
  expect(contract.automaticActionPrograms.sourcePlayerReceiver).toBe(player);
});
const options={planning,observationMs:40000,initialActorId:'actor-108003',teamSlots:[{characterId:109001},{characterId:108003},{characterId:107002}],
 baseline,baselinesByCharacter:{109001:{...baseline,grade:6}},
 actions:[draft('miti-E',108003,10800312,0),swap('to-misa',108003,107002,3000),draft('misa-E',107002,10700212,4000),
  swap('to-moyin',107002,109001,7000),draft('moyin-Q',109001,10900113,8000),draft('moyin-E',109001,10900112,14000)]};
async function run(zero=[],firstPassiveStartup=1,{grade=6,plan=options,actions=plan.actions,resultMode='full'}={}){
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>json('src/data/cnPlanningSupportedFreeInput.json'),loadCharacterSource:async id=>{
    const raw=json(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`);
    for(const o of [...raw.objects,...raw.gradeSource.objects])if(zero.includes(o.data.fields.elementConfigId)){
      o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;}
    return createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  }});
  const result=await runtime({kind:'cn-planning',bossScope:true,resultMode,options:{...plan,actions,
    baselinesByCharacter:{...plan.baselinesByCharacter,109001:{...plan.baselinesByCharacter[109001],grade,firstPassiveStartup}}}});
  expect(result.ok,result.error).toBe(true);return result.report;
}
it('settles real supplied marks with consume and BeforeDamage buffs in the same triggering burst',async()=>{
  const actual=await run(),withoutBefore=await run([109001368,109001370]),withoutConsume=await run([109001371,109001378,109001380]);
  const hits=r=>r.effects.commonMarkHits.filter(h=>h.mode==='consumed'||h.kind==='consumed'||h.enemyHpDamage>0);
  const hp=(r,element)=>hits(r).find(h=>h.element===element).enemyHpDamage;
  expect(actual.effects.consumePacks.filter(e=>e.consumedCount>0).map(e=>[e.selectedCount,e.consumedCount])).toEqual([[2,2],[1,1]]);
  expect(hp(actual,'thunder')).toBeGreaterThan(hp(withoutBefore,'thunder'));
  expect(hp(actual,'wind')).toBeGreaterThan(hp(withoutBefore,'wind'));
  for(const element of ['thunder','wind'])expect(hp(actual,element)).toBeGreaterThan(hp(withoutConsume,element));
  const sp=actual.effects.ownSpRecovery.filter(e=>e.elementId===109001370);expect(sp.map(e=>e.delta)).toEqual([3,3]);
  expect(actual.totals.selfEnergyChange-withoutBefore.totals.selfEnergyChange).toBe(6);
  expect(actual.totals.enemyToughnessDamage).toBe(withoutBefore.totals.enemyToughnessDamage);
  expect(actual.pendingDamageActions).toEqual([]);
  const recorded=actual.effects.layers.filter(e=>e.kind==='native-accumulated-consume'&&e.counted);
  expect(recorded.map(e=>[e.elementId,e.totalCount,e.credit])).toEqual([[109001377,2,1],[109001379,2,1],[109001376,1,0]]);
  expect(recorded.every(e=>e.actionId===null&&e.actorId==='actor-109001'&&e.consumingActionId==='moyin-Q')).toBe(true);
  const first=actual.effects.commonMarkHits.find(h=>h.element==='thunder'),path=first.sourceSequencePath;
  const property=id=>actual.effects.layers.find(e=>e.kind==='native-property-layer-injection'&&e.elementId===id&&e.applied);
  expect(compareSourceSequencePaths(property(109001378).sourceSequencePath,path)).toBeLessThan(0);
  expect(compareSourceSequencePaths(property(109001368).sourceSequencePath,path)).toBeGreaterThan(0);
  expect(property(109001380)).toMatchObject({attributeId:231,valueRaw:2000});
  expect(actual.effects.layers.filter(e=>e.elementId===109001369&&e.passed).every(e=>e.eventType===1&&e.affectsTriggeringOutput===true&&e.calculationPhase==='before-output')).toBe(true);
  expect(actual.effects.layers.filter(e=>[109001371,109001378,109001380,109001368].includes(e.elementId)&&e.kind==='native-element-expiry').map(e=>e.timeMs).sort()).toEqual([21060,21060,23060,26060]);
  expect(actual.passiveStartup.some(e=>e.skillId===10900162)).toBe(false);
  writeFileSync('work/cn-team-switch/before-damage-moyin-grade-causal-proof.json',JSON.stringify({options,
    results:[['actual',actual],['without-before',withoutBefore],['without-consume',withoutConsume]].map(([name,report])=>({name,totals:report.totals,
      hits:report.effects.commonMarkHits,layers:report.effects.layers.filter(e=>e.elementId>=109001368&&e.elementId<=109001380),
      sp:report.effects.ownSpRecovery.filter(e=>e.elementId===109001370),pendingDamage:report.pendingDamageActions})),wholeCharacterAccepted:false},null,2)+'\n');
},90000);

const recorderIds=[109001376,109001377,109001379],elementLeafIds=[109001371,109001378,109001380];
const recorded=r=>r.effects.layers.filter(e=>e.kind==='native-accumulated-consume'&&recorderIds.includes(e.elementId));
const chordLayers=(r,kind)=>r.effects.layers.filter(e=>e.kind===kind&&elementLeafIds.includes(e.elementId));
const consumedHits=r=>r.effects.commonMarkHits.filter(e=>e.kind==='consumed');
const tracks=(r,...keys)=>r.deltas.filter(d=>keys.includes(d.trackKey)).map(d=>[d.hitKey,d.timeMs,d.trackKey,d.delta]);

it('isolates real fourth-chord wind and thunder spending from the second and sixth chords',async()=>{
  const actual=await run([],1,{grade:4}),below=await run([],1,{grade:3}),
    windZero=await run([109001371],1,{grade:4}),thunderZero=await run([109001378],1,{grade:4});
  const expected=[['thunder',2,250],['wind',1,750]];
  for(const report of [actual,below,windZero,thunderZero]){
    expect(report.pendingDamageActions).toEqual([]);
    expect(report.effects.consumePacks.filter(e=>e.actionId==='moyin-Q'&&e.consumedCount>0).map(e=>[e.consumedCount,e.selectedElementId]))
      .toEqual(expected.map(([,count,id])=>[count,id]));
    expect(report.effects.ownSpRecovery.filter(e=>e.elementId===109001370&&e.admitted).map(e=>[e.actorId,e.delta]))
      .toEqual([['actor-109001',3],['actor-109001',3]]);
    expect(report.passiveStartup.some(e=>e.skillId===10900162)).toBe(false);
  }
  const counted=recorded(actual).filter(e=>e.counted),applied=chordLayers(actual,'native-property-layer-injection');
  expect(recorded(below)).toEqual([]);
  expect(chordLayers(below,'native-property-layer-injection')).toEqual([]);
  expect(counted.map(e=>[e.elementId,e.element,e.consumedCount,e.totalCount,e.credit,e.triggered]))
    .toEqual([[109001377,'thunder',2,2,1,true],[109001376,'wind',1,1,0,true]]);
  expect(counted.every(e=>e.actorId==='actor-109001'&&e.consumingActionId==='moyin-Q'&&e.controlledActorId===e.actorId)).toBe(true);
  expect(applied.map(e=>[e.elementId,e.attributeId,e.valueRaw,e.applied])).toEqual([[109001378,58,2000,true],[109001371,53,2000,true]]);
  expect(applied.map(e=>e.causedByConsumptionId)).toEqual(counted.map(e=>e.causedByConsumptionId));
  for(const [i,hit] of consumedHits(actual).entries()){
    expect(applied[i].timeMs).toBe(hit.timeMs);
    expect(compareSourceSequencePaths(applied[i].sourceSequencePath,hit.sourceSequencePath)).toBeLessThan(0);
    expect(applied[i].lifetime.sourceDurationMs).toBe(10000);
    expect(chordLayers(actual,'native-element-expiry')).toContainEqual(expect.objectContaining({
      elementId:applied[i].elementId,timeMs:applied[i].lifetime.expiresAtMs,
    }));
  }
  const damage=(r,element)=>consumedHits(r).find(h=>h.element===element).enemyHpDamage;
  for(const [r,neutralized,other] of [[windZero,'wind','thunder'],[thunderZero,'thunder','wind']]){
    expect(consumedHits(r).map(e=>e.hitKey)).toEqual(consumedHits(actual).map(e=>e.hitKey));
    expect(damage(actual,neutralized)).toBeGreaterThan(damage(r,neutralized));
    expect(damage(actual,other)).toBe(damage(r,other));
    expect(tracks(actual,'enemyToughnessDamage','selfEnergyChange')).toEqual(tracks(r,'enemyToughnessDamage','selfEnergyChange'));
  }
  if(process.env.PROMILIA_CAPTURE_MOYIN_CHORD==='1')writeFileSync('work/cn-team-switch/moyin-chord4-causal-proof.json',JSON.stringify({
    counted,applied,expires:chordLayers(actual,'native-element-expiry'),
    hits:Object.fromEntries([['actual',actual],['grade3',below],['windZero',windZero],['thunderZero',thunderZero]].map(([name,r])=>
      [name,consumedHits(r).map(h=>[h.element,h.timeMs,h.enemyHpDamage])])),
    sp:actual.effects.ownSpRecovery.filter(e=>e.elementId===109001370).map(e=>[e.timeMs,e.delta]),wholeRosterAccepted:false,
  },null,2)+'\n');
},120000);

it('preserves fourth-chord credit across real teammate consumption and counts the next public input after return',async()=>{
  const plan={...options,teamSlots:[108003,109001,111001].map(characterId=>({characterId})),observationMs:72000,
    actions:[draft('miti-E',108003,10800312,0),swap('first-moyin',108003,109001,3000),draft('moyin-Q',109001,10900113,8000),
      swap('first-miti-return',109001,108003,20000),draft('miti-E2',108003,10800312,25000),swap('to-falan',108003,111001,28000),
      draft('falan-Q',111001,11100113,33000),swap('second-miti-return',111001,108003,42000),draft('miti-Q',108003,10800313,46500),
      swap('second-moyin-return',108003,109001,55000),draft('moyin-E-return',109001,10900112,59000)]};
  const preview=await run([],1,{grade:4,plan,resultMode:'timeline'}),
    window=preview.normalContinuations.find(row=>row.actionId==='moyin-E-return'&&row.nextSkillId===10900143);
  expect(window).toBeDefined();
  const actions=[...plan.actions,{...draft('moyin-return-A',109001,10900101,window.timesMs[0]),normalInputMode:'tap'}];
  const actual=await run([],1,{grade:4,plan,actions}),records=recorded(actual).filter(e=>e.elementId===109001377&&e.element==='thunder'),
    packs=actual.effects.consumePacks.filter(e=>[109001360,111001332,109001359].includes(e.elementId)),
    properties=chordLayers(actual,'native-property-layer-injection').filter(e=>e.elementId===109001378);
  if(process.env.PROMILIA_CAPTURE_MOYIN_CHORD==='1')writeFileSync('work/cn-team-switch/moyin-chord4-return-proof.json',JSON.stringify({
    actions,records,packs,properties,ledger:actual.effects.commonMarks.filter(e=>e.element==='thunder'||e.element==='wind'),
    lives:actual.mainSkillLifecycles.filter(e=>e.actionId==='moyin-return-A'),pending:actual.pendingDamageActions,
    unhandled:actual.unhandled.actionEffects,missing:actual.actionCompletions?.flatMap(e=>e.missingHitKeys??[]),wholeRosterAccepted:false,
  },null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.actions.find(e=>e.id==='moyin-return-A').skillId).toBe(10900143);
  expect(packs.map(e=>[e.actionId,e.selectedElementId,e.consumedCount])).toEqual([
    ['moyin-Q',250,2],['falan-Q',250,2],['moyin-return-A',250,1],
  ]);
  expect(records.map(e=>[e.consumingActionId,e.controlledActorId,e.counted,e.triggered,e.totalCount,e.credit])).toEqual([
    ['moyin-Q','actor-109001',true,true,2,1],
    ['falan-Q','actor-111001',false,false,2,1],
    ['moyin-return-A','actor-109001',true,true,3,1],
  ]);
  expect(properties.map(e=>[e.causedByConsumptionId,e.targetEntityId,e.valueRaw])).toEqual(
    records.filter(e=>e.triggered).map(e=>[e.causedByConsumptionId,'actor-109001',2000]));
},120000);

it('executes the source thunder spend of the real enhanced normal follow-up on a registered target',async()=>{
  const plan={...options,teamSlots:[108003,109001].map(characterId=>({characterId})),observationMs:32000,
    baselinesByCharacter:{109001:{...options.baselinesByCharacter[109001],initialEnergy:40}},
    actions:[draft('miti-E',108003,10800312,0),swap('moyin-in',108003,109001,3000),draft('moyin-E',109001,10900112,8000)]};
  const preview=await run([],1,{grade:4,plan,resultMode:'timeline'}),
    window=preview.normalContinuations.find(row=>row.actionId==='moyin-E'&&row.nextSkillId===10900143);
  expect(window).toBeDefined();
  const actions=[...plan.actions,{...draft('moyin-A',109001,10900101,window.timesMs[0]),normalInputMode:'tap'}],
    actual=await run([],1,{grade:4,plan,actions}),packs=actual.effects.consumePacks.filter(e=>e.actionId==='moyin-A'),
    targetChildren=actual.effects.targetElements.filter(e=>e.actionId==='moyin-A'&&[109001368,109001370].includes(e.elementId)),
    ownerSp=actual.effects.ownSpRecovery.filter(e=>e.actionId==='moyin-A'&&e.elementId===109001370&&e.admitted);
  const emptyPlan={...plan,initialActorId:'actor-109001',actions:actions.slice(-2)},
    empty=await run([],1,{grade:4,plan:emptyPlan});
  if(process.env.PROMILIA_CAPTURE_MOYIN_CHORD==='1')writeFileSync('work/cn-team-switch/moyin-chord4-enhanced-normal-probe.json',JSON.stringify({
    actions,packs,targetChildren,ownerSp,recorded:recorded(actual),
    unhandled:{actionEffects:actual.unhandled.actionEffects,targetEffects:actual.unhandled.targetEffects},
    hits:actual.deltas.filter(e=>e.actionId==='moyin-A').map(e=>[e.timeMs,e.trackKey,e.delta,e.hitKey]),
    ledger:actual.effects.commonMarks,pending:actual.pendingDamageActions,
    empty:{packs:empty.effects.consumePacks.filter(e=>e.actionId==='moyin-A'),recorded:recorded(empty)},wholeRosterAccepted:false,
  },null,2)+'\n');
  expect(actual.actions.find(e=>e.id==='moyin-A').skillId).toBe(10900143);
  expect(packs).toContainEqual(expect.objectContaining({elementId:109001359,selectedElementId:250,consumedCount:1,hasExecutedTarget:true,
    injectedElementIds:[299,109001368,109001370]}));
  expect(actual.effects.commonMarks).toContainEqual(expect.objectContaining({kind:'consume',actionId:'moyin-A',element:'thunder',before:2,after:1}));
  expect(recorded(actual)).toContainEqual(expect.objectContaining({elementId:109001377,consumingActionId:'moyin-A',counted:true,triggered:true}));
  expect(targetChildren).toContainEqual(expect.objectContaining({kind:'target-property-apply',elementId:109001368,attributeId:229}));
  expect(targetChildren).toContainEqual(expect.objectContaining({kind:'target-sp-no-receiver-system',elementId:109001370,amount:3,
    admission:expect.objectContaining({admitted:true})}));
  expect(ownerSp.map(e=>[e.actorId,e.amount,e.delta])).toEqual([['actor-109001',3,3]]);
  expect(actual.unhandled.actionEffects).toEqual([]);
  expect(actual.unhandled.targetEffects).toEqual([]);
  expect(empty.actions.find(e=>e.id==='moyin-A').skillId).toBe(10900143);
  expect(empty.effects.consumePacks).toContainEqual(expect.objectContaining({actionId:'moyin-A',elementId:109001359,
    consumedCount:0,selectedElementId:null,injectedElementIds:[]}));
  expect(recorded(empty)).toEqual([]);
  expect(empty.effects.targetElements.some(e=>e.actionId==='moyin-A'&&e.elementId===109001370)).toBe(false);
  expect(empty.pendingDamageActions).toEqual([]);
  expect(actual.pendingDamageActions).toEqual([]);
},90000);

it('uses the first passive on real teammate supplied overlimit hits and leaves ordinary damage unchanged',async()=>{
  const on=await run(),off=await run([],0);
  const layers=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===109001316&&e.applied);
  expect(layers(on)).toEqual([expect.objectContaining({attributeId:21,valueRaw:2000,actorId:'actor-109001'})]);
  expect(layers(off)).toEqual([]);
  const consumed=r=>r.effects.commonMarkHits.filter(h=>h.kind==='consumed'&&h.enemyHpDamage>0);
  const yes=consumed(on),no=consumed(off);
  expect(yes.map(h=>h.element).sort()).toEqual(['thunder','wind']);
  expect(yes.map(h=>h.hitKey)).toEqual(no.map(h=>h.hitKey));
  expect(yes.every((h,i)=>h.enemyHpDamage>no[i].enemyHpDamage)).toBe(true);
  const keys=new Set(yes.map(h=>h.hitKey));
  const unchanged=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!keys.has(d.hitKey));
  expect(unchanged(on)).toEqual(unchanged(off));
  expect(on.pendingDamageActions).toEqual([]);expect(off.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/moyin-p1-overlimit-causal-proof.json',JSON.stringify({options,actual:yes,withoutP1:no,
    property:layers(on)},null,2)+'\n');
},90000);
