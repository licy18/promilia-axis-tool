import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {supportsCnOwnCooldownSource} from '../../simulation/mechanics/cnSpRecovery';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';
import {qFromFloat,qFromInt} from '../../simulation/mechanics/verifiedCombatFormulaRuntime';
import {compileCnWorldTimeScale} from '../../simulation/mechanics/cnWorldTimeScale';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const objects=[...source.objects,...source.gradeSource.objects],object=id=>objects.find(o=>o.data.fields.elementConfigId===id);
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:source.bundle.build}])).values()];
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:107003,skillId,startMs});
const sourceWithZero=ids=>{
  const data=structuredClone(source);
  for(const node of [...data.objects,...data.gradeSource.objects])if(ids.includes(node.data.fields.elementConfigId)){
    node.data.fields.formulaParams.fields.formulaParamValues[0]=0;
    if(Array.isArray(node.data.fields.functionParams))node.data.fields.functionParams[0]=0;
  }
  return data;
};
function run(actions,zeroIds=[],grade=6){
  const data=zeroIds.length?sourceWithZero(zeroIds):source;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,observationMs:60000,teamSlots:[{characterId:107003}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,grade},actions},data));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
const teamBaseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,grade:0};
function teamInput(actions,zeroIds=[],{grade=6,initialEnergy=100,observationMs,partner=cold,skillTimelineEnabled}={}){
  const partnerId=partner.bundle.hero.id,
    sources=[zeroIds.length?sourceWithZero(zeroIds):source,partner].map(raw=>createImmutableRuntimeSource(raw,s=>
    [s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...teamBaseline,...(skillTimelineEnabled==null?{}:{skillTimelineEnabled})};
  return applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:107003},{characterId:partnerId}],
    initialActorId:'actor-107003',baseline,baselinesByCharacter:{107003:{...baseline,grade,initialEnergy},[partnerId]:baseline},
    actions,...(observationMs==null?{}:{observationMs})},sources));
}
const teamResult=(actions,zeroIds=[],options)=>{const input=teamInput(actions,zeroIds,options);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
const simulateTeam=(actions,zeroIds=[],options)=>createCnResultReport(teamResult(actions,zeroIds,options));
const cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
const tap=(id,startMs)=>({...action(id,10700301,startMs),normalInputMode:'tap'});
const chordSp=r=>r.effects.ownSpRecovery.filter(e=>e.elementId===107003410);
const chordTriggers=r=>r.effects.layers.filter(e=>e.kind==='native-owner-event-trigger'&&e.elementId===107003409);
const tracks=(r,...keys)=>r.deltas.filter(e=>keys.includes(e.trackKey)).map(e=>[e.hitKey,e.timeMs,e.trackKey,e.delta]);
const capture=(name,value)=>{
  if(process.env.PROMILIA_CAPTURE_ABI_CHORD==='1')writeFileSync(`work/cn-team-switch/abi-chord4-${name}-proof.json`,
    JSON.stringify({...value,wholeRosterAccepted:false},null,2)+'\n');
};
function realSpecialSequence(){
  const actions=[action('abi-E',10700312,0)];
  const report=()=>simulateTeam(actions);
  const projected=r=>projectCnPlanningTimeline({planning,actions,report:r,current:true});
  const swap=(id,from,to)=>{const r=report(),startMs=suggestCnPlanningSwitchStart({actions,projectedActions:projected(r),report:r,targetCharacterId:to});
    actions.push(createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs}));};
  swap('to-cold',107003,101003);
  const first=report(),coldAt=suggestCnPlanningAppendStart({actions,projectedActions:projected(first),skillId:10100312,cooldownReadiness:first.cooldownReadiness});
  actions.push(createCnPlanningActionDraft({catalog,id:'cold-E',characterId:101003,skillId:10100312,startMs:coldAt}));
  swap('back-to-abi',101003,107003);
  const r=report(),window=r.inputControls.ignoreWindows.find(w=>w.actionId==='back-to-abi:enter'&&w.startFrame===0&&w.endFrame===76);
  expect(window).toBeDefined();expect(window.endMs).toBe(9940);
  actions.push(action('abi-special-heavy',10700310,window.endMs+20));return actions;
}
it('uses the real parent Buff count formula rather than silently admitting missing owner state',()=>{
  for(const id of [107003406,107003407,107003410]){
    const parameters=object(id).data.fields.formulaParams.fields.formulaParamValues;
    const program=formulas.find(p=>p.id===102100);
    for(const count of [0,1])expect(evaluateCnNativeFormula({program,parameters,resolveProperty:item=>{
      expect(item).toMatchObject({elementType:1,targetType:1,typeInt:-1,customInt:-12});
      expect(parameters[12]).toBe(id===107003410?107003408:107003404);return count;
    }}).value).toBe(count);
    expect(()=>evaluateCnNativeFormula({program,parameters})).toThrow('entity operand resolver missing');
  }
});
it('binds actual type-43 and unconditional controllers with separate 15s and 20s clocks',()=>{
  const make=id=>createCnActorSourceTrigger({element:object(id),objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic,playerCooldownReference:true});
  expect(supportsCnOwnCooldownSource({element:object(107003406),formulas})).toBe(false);
  expect(supportsCnOwnCooldownSource({element:object(107003406),formulas,playerSharingReference:true})).toBe(true);
  const typed=make(107003405),any=make(107003409);
  const event=(id,timeMs,tags=[])=>({id,eventType:2,actorId:'a',actionId:'E',skillId:10700312,tags,timeMs,
    battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs/20,5]});
  expect(typed.matches(event('ordinary',0,[22,36,303]))).toBe(false);
  expect(typed.execute(event('first',0,[22,36,43,307]))).toMatchObject({passed:true,count:1});
  expect(typed.execute(event('early',14980,[43]))).toMatchObject({passed:false,reason:'cooldown'});
  expect(typed.execute(event('next',15000,[43]))).toMatchObject({passed:true,count:2});
  expect(any.matches(event('unfiltered',0))).toBe(true);
  expect(any.execute(event('sp-first',0))).toMatchObject({passed:true,count:1});
  expect(any.execute(event('sp-early',19980))).toMatchObject({passed:false,reason:'cooldown'});
  expect(any.execute(event('sp-next',20000))).toMatchObject({passed:true,count:2});
});
it('restores exactly 15 SP twice in the real six-chord long axis and keeps the 18s hit on cooldown',()=>{
  const actions=[action('abi-Q',10700313,0),action('abi-A-18',10700301,18000),action('abi-A-40',10700301,40000),action('abi-E-47',10700312,47000)];
  const actual=run(actions),neutral=run(actions,[107003410]);
  const sp=actual.effects.ownSpRecovery.filter(r=>r.elementId===107003410);
  expect(sp.map(r=>[r.timeMs,r.amount,r.delta])).toEqual([[2520,15,15],[40160,15,15]]);
  expect(actual.effects.layers.some(r=>r.elementId===107003409&&r.timeMs===18160&&r.reason==='cooldown')).toBe(true);
  expect(actual.totals.selfEnergyChange-neutral.totals.selfEnergyChange).toBeCloseTo(30,6);
  expect(actual.deltas.filter(r=>r.trackKey==='enemyHpDamage')).toEqual(neutral.deltas.filter(r=>r.trackKey==='enemyHpDamage'));
  expect(actual.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.passiveStartup.some(r=>r.skillId===10700362)).toBe(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/abi-six-sp-proof.json',JSON.stringify({actions,actualTotals:actual.totals,neutralTotals:neutral.totals,sp,wholeCharacterAccepted:false},null,2)+'\n');
},30000);
it('records the six-chord SP request at cap without inventing overflow or a type-43 effect from ordinary E',()=>{
  const report=run([action('abi-E',10700312,0)]);
  const sp=report.effects.ownSpRecovery.filter(r=>r.elementId===107003410);
  capture('cap-control',{sp,startup:report.effects.heroGradeElements,
    layers:report.effects.layers.filter(r=>[107003408,107003409,107003410].includes(r.elementId)),
    damage:report.effects.sourceDamageEvents.slice(0,5),unhandled:{gradeElements:report.unhandled.gradeElements,
      actionEffects:report.unhandled.actionEffects,buffChildren:report.unhandled.buffChildren},
    actualHp:report.deltas.filter(r=>r.trackKey==='enemyHpDamage').slice(0,6)});
  expect(sp.map(r=>[r.amount,r.delta])).toEqual([[15,0]]);
  expect(report.effects.layers.filter(r=>r.elementId===107003407&&r.applied)).toEqual([]);
  expect(report.effects.cooldownModifications.filter(r=>r.elementId===107003406)).toEqual([]);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('keeps the real fourth-chord interval through a teammate turn and reentry, without a second-chord hit condition',()=>{
  const prefix=[action('abi-Q',10700313,0),swap('to-cold',107003,101003,7000),cast('cold-E',101003,10100312,8500),
    swap('back-to-abi',101003,107003,13500),tap('abi-A-18',18000)],fixed={observationMs:33000},
    reference=teamResult(prefix,[],{...fixed,grade:4}),base=createCnResultReport(reference),
    observed=reference.trace.cnCombat.cnActionProgramRuns,
    clock=compileCnWorldTimeScale({scenario:reference.compilation.scenario,operations:observed.unhandled,
      lifecycles:observed.mainSkillLifecycles,
      clock:reference.compilation.input.cnCombatContract.actionLayerBindings.nativeLayerState.updateClock}),
    first=chordSp(base).find(e=>e.admitted),hitOffset=base.deltas.find(e=>e.actionId==='abi-A-18'&&e.trackKey==='enemyHpDamage').timeMs-18000;
  expect(first).toMatchObject({timeMs:2520,actorId:'actor-107003',amount:15,delta:15});
  expect(typeof clock?.localTimeAt).toBe('function');
  const anchor=qFromFloat(clock.localTimeAt(first.timeMs));
  let readyAt=first.timeMs+20000;
  while(readyAt<fixed.observationMs&&qFromFloat(clock.localTimeAt(readyAt))-anchor<qFromInt(20))readyAt+=20;
  expect(readyAt).toBeGreaterThan(first.timeMs+20000);
  expect(readyAt).toBeLessThan(fixed.observationMs-2000);
  const early=[...prefix,tap('abi-A-boundary',readyAt-hitOffset-20)],on=[...prefix,tap('abi-A-boundary',readyAt-hitOffset)];
  const before=simulateTeam(early,[],{...fixed,grade:4}),actual=simulateTeam(on,[],{...fixed,grade:4}),
    below=simulateTeam(on,[],{...fixed,grade:3}),neutral=simulateTeam(on,[107003410],{...fixed,grade:4});
  const select=r=>({
    sp:chordSp(r).map(e=>[e.timeMs,e.actionId,e.actorId,e.amount,e.delta]),
    triggers:chordTriggers(r).filter(e=>e.actionId==='abi-A-boundary'||e.passed)
      .map(e=>[e.timeMs,e.actionId,e.actorId,e.passed,e.reason,e.causedByHitKey]),
    firstHits:r.deltas.filter(e=>e.trackKey==='enemyHpDamage'&&e.actionId==='abi-A-boundary').slice(0,4)
      .map(e=>[e.timeMs,e.delta,e.hitKey]),
  });
  capture('boundary',{early,on,readyAt,hitOffset,elapsedAtBoundary:[readyAt-20,readyAt].map(timeMs=>[timeMs,
    clock.localTimeAt(timeMs)-clock.localTimeAt(first.timeMs)]),before:select(before),actual:select(actual),below:select(below),neutral:select(neutral)});
  expect(chordSp(actual).map(e=>[e.timeMs,e.actionId,e.actorId,e.amount,e.delta])).toEqual([
    [2520,'abi-Q','actor-107003',15,15],[readyAt,'abi-A-boundary','actor-107003',15,15],
  ]);
  expect(chordTriggers(before)).toContainEqual(expect.objectContaining({actionId:'abi-A-boundary',timeMs:readyAt-20,reason:'cooldown'}));
  expect(chordTriggers(actual)).toContainEqual(expect.objectContaining({actionId:'abi-A-18',reason:'cooldown'}));
  expect(chordSp(below)).toEqual([]);
  expect(chordTriggers(below)).toEqual([]);
  expect(actual.deltas.some(e=>e.actionId==='cold-E'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
  expect(chordTriggers(actual).some(e=>e.actionId==='cold-E')).toBe(false);
  expect(chordSp(neutral).map(e=>[e.timeMs,e.amount,e.delta])).toEqual([[2520,0,0],[readyAt,0,0]]);
  expect(actual.totals.selfEnergyChange-neutral.totals.selfEnergyChange).toBeCloseTo(30,6);
  for(const r of [before,actual,below,neutral]){
    expect(r.pendingDamageActions).toEqual([]);
    expect(r.effects.cooldownModifications.some(e=>e.elementId===107003406)).toBe(false);
    expect(r.passiveStartup.some(e=>e.skillId===10700362)).toBe(false);
  }
  expect(tracks(actual,'enemyHpDamage','enemyToughnessDamage')).toEqual(tracks(neutral,'enemyHpDamage','enemyToughnessDamage'));
},120000);

it('keeps the fourth-chord request at near cap and starts its interval even when the grant is clipped',()=>{
  const actions=[action('abi-E',10700312,0),tap('abi-before-ready',18000)],
    actual=simulateTeam(actions,[],{grade:4,initialEnergy:95,observationMs:26000}),sp=chordSp(actual);
  capture('near-cap',{actions,sp,triggers:chordTriggers(actual).filter(e=>e.actionId==='abi-before-ready'||e.passed),
    energy:actual.totals.selfEnergyChange});
  expect(sp).toHaveLength(1);
  expect(sp[0]).toMatchObject({actorId:'actor-107003',amount:15,admitted:true});
  // The same hit books its ordinary 0.46 SP before the after-damage bonus.
  expect(sp[0].delta).toBeCloseTo(4.54,4);
  expect(actual.totals.selfEnergyChange).toBeCloseTo(5,6);
  expect(chordTriggers(actual)).toContainEqual(expect.objectContaining({actionId:'abi-before-ready',reason:'cooldown'}));
  expect(actual.pendingDamageActions).toEqual([]);
},60000);

it('credits the retained heavy to Abi after the real switch instead of to the new foreground hero',()=>{
  // The current option for omitting the camera input restriction keeps the
  // already admitted heavy alive. Its first post-switch hit straddles 20s.
  const actions=[action('abi-E',10700312,0),tap('abi-A1',17660),tap('abi-A2',18240),tap('abi-A3',18820),
    {...action('abi-retained-H',10700310,19340),chargeDurationMs:null},swap('leave',107003,107002,20340),
    {...cast('misa-after',107002,10700201,20360),normalInputMode:'tap'}],
    fixed={grade:4,initialEnergy:40,observationMs:34000,partner:misa,skillTimelineEnabled:0},
    actual=simulateTeam(actions,[],fixed),neutral=simulateTeam(actions,[107003410],fixed),
    sp=chordSp(actual),triggers=chordTriggers(actual),retained=triggers.find(e=>e.actionId==='abi-retained-H'&&e.passed),
    hit=actual.deltas.find(e=>e.trackKey==='enemyHpDamage'&&e.hitKey===retained?.causedByHitKey);
  capture('retained',{actions,sp,triggers:triggers.filter(e=>e.passed||e.actionId==='abi-retained-H').slice(0,28),
    hit,switch:actual.teamSwitches.requests,foreground:actual.teamSwitches.foregroundWindows,
    pending:actual.pendingDamageActions,marks:actual.effects.consumePacks.filter(e=>e.actionId==='abi-retained-H')});
  expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'leave',accepted:true,timeMs:20340}));
  expect(actual.mainSkillLifecycles.find(e=>e.actionId==='abi-retained-H')).toMatchObject({formIndex:2});
  expect(hit).toMatchObject({actorId:'actor-107003',actionId:'abi-retained-H'});
  expect(hit.timeMs).toBeGreaterThan(20340);
  expect(hit.delta).toBeGreaterThan(0);
  expect(actual.deltas.some(e=>e.actionId==='misa-after'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
  expect(sp.map(e=>[e.actorId,e.actionId,e.amount,e.delta])).toEqual([
    ['actor-107003','abi-E',15,15],['actor-107003','abi-retained-H',15,15],
  ]);
  expect(sp[1].timeMs).toBe(hit.timeMs);
  expect(chordTriggers(actual).some(e=>e.actionId==='misa-after')).toBe(false);
  expect(actual.totals.selfEnergyChange-neutral.totals.selfEnergyChange).toBeCloseTo(30,6);
  expect(tracks(actual,'enemyHpDamage','enemyToughnessDamage')).toEqual(tracks(neutral,'enemyHpDamage','enemyToughnessDamage'));
  expect(actual.pendingDamageActions).toEqual([]);
},120000);

it('consumes actual water through the source star-carry heavy branch and reduces both existing E cooldowns by 3s',()=>{
  const actions=realSpecialSequence(),actual=simulateTeam(actions),neutralCd=simulateTeam(actions,[107003406]),neutralProperty=simulateTeam(actions,[107003407]);
  expect(actual.chargingInputs).toContainEqual(expect.objectContaining({actionId:'abi-special-heavy',mode:'automatic-source-hold',status:'source-hold-body'}));
  expect(actual.actions.some(action=>action.id.startsWith('auto-charge-charging:abi-special-heavy'))).toBe(false);
  expect(parseCnHeadlessReport(actual)).toBe(actual);
  expect(actions.map(a=>a.startMs)).toEqual([0,5400,5420,8440,9960]);
  const consumed=actual.effects.consumePacks.find(r=>r.selectedElementId===850&&r.consumedCount===2);
  expect(consumed).toMatchObject({timeMs:11800,actorId:'actor-107003'});
  const changes=actual.effects.cooldownModifications.filter(r=>r.elementId===107003406);
  expect(changes.map(r=>[r.timeMs,r.actorId,r.sourceActorId,r.slot,r.value])).toEqual([
    [11800,'actor-107003','actor-107003',3,-3],[11800,'actor-101003','actor-107003',3,-3]]);
  for(const actorId of ['actor-107003','actor-101003']){
    const a=actual.cooldownReadiness.find(r=>r.actorId===actorId&&r.slot===3),n=neutralCd.cooldownReadiness.find(r=>r.actorId===actorId&&r.slot===3);
    expect(n.nextReadyAtMs-a.nextReadyAtMs).toBe(3000);
  }
  const property=actual.effects.layers.find(r=>r.kind==='native-property-layer-injection'&&r.elementId===107003407&&r.applied);
  expect(property).toMatchObject({timeMs:11800,attributeId:21,valueRaw:1200});
  expect(actual.effects.layers.find(r=>r.kind==='native-element-expiry'&&r.elementId===107003407)).toMatchObject({timeMs:21800});
  const trigger=actual.effects.layers.find(r=>r.elementId===107003405&&r.passed===true);
  const hit=actual.deltas.find(r=>r.trackKey==='enemyHpDamage'&&r.hitKey===trigger.causedByHitKey);
  const packet=actual.effects.commonMarkHits.find(r=>r.hitKey===trigger.causedByHitKey);
  expect(hit).toBeDefined();expect(packet).toBeDefined();expect(compareSourceSequencePaths(property.sourceSequencePath,packet.sourceSequencePath)).toBeGreaterThan(0);
  expect(hit.delta).toBe(neutralProperty.deltas.find(r=>r.trackKey==='enemyHpDamage'&&r.hitKey===hit.hitKey).delta);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutralProperty.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(neutralProperty.totals.enemyToughnessDamage);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
  const next=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:actual,current:true}),
    skillId:10700312,cooldownReadiness:actual.cooldownReadiness});expect(next).toBe(21020);
  actions.push(action('abi-E-again',10700312,next));
  const input=teamInput(actions);const full=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(()=>simulateTeam(actions,[107003406])).toThrow('来源冷却尚未恢复');
  writeFileSync('work/cn-team-switch/abi-real-shared-cooldown-proof.json',JSON.stringify({actions,actualTotals:actual.totals,
    neutralPropertyTotals:neutralProperty.totals,changes,property,trigger,triggeringHit:hit,readiness:actual.cooldownReadiness,
    neutralCdReadiness:neutralCd.cooldownReadiness,fullTotals:full.totals,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
