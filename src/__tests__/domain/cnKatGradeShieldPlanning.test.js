import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import kat from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import nono from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart} from '../../domain/cnPlanningTimeline';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,grade:0};
const objects=[...kat.objects,...kat.gradeSource.objects],object=id=>objects.find(o=>o.data.fields.elementConfigId===id);
const formulas=[...new Map([...kat.formulas,...kat.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:kat.bundle.build}])).values()];
const action=(id,hero,skill,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:hero,skillId:skill,startMs});
function changedSource({zero=[],finite=false}={}){
  const data=structuredClone(kat);
  for(const node of [...data.objects,...data.gradeSource.objects]){
    const f=node.data.fields;
    if(zero.includes(f.elementConfigId)){f.formulaParams.fields.formulaParamValues[0]=0;if(f.functionParams)f.functionParams[0]=0;}
    if(finite&&[108005401,108005402].includes(f.elementConfigId)){
      const duration=f.elementConfigId===108005401?1000:20000;
      f.formulaParams.fields.formulaParamValues[1]=duration;if(f.functionParams)f.functionParams[1]=duration;
    }
  }
  return data;
}
const immutable=raw=>createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,
  s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
const simulate=input=>createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
const solo=grade=>simulate(applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108005}],
  baseline:{...base,grade},actions:[action('kat-Q',108005,10800513,0)]},kat)));
const teamInput=(actions,change={},initialActorId='actor-108005')=>applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:108005},{characterId:101010}],
  baseline:base,baselinesByCharacter:{108005:{...base,grade:6},101010:base},initialActorId,actions},[immutable(changedSource(change)),immutable(xiaoyu)]));
const team=(actions,change={})=>simulate(teamInput(actions,change));
function sequence({extraKatE=false,change={}}={}){
  const actions=[action('kat-Q',108005,10800513,0)];
  if(extraKatE){const report=team(actions,change),projected=projectCnPlanningTimeline({planning,actions,report,current:true});
    actions.push(action('kat-E',108005,10800512,suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:10800512,cooldownReadiness:report.cooldownReadiness})));}
  let report=team(actions,change),projected=projectCnPlanningTimeline({planning,actions,report,current:true});
  const swap=suggestCnPlanningSwitchStart({actions,projectedActions:projected,report,targetCharacterId:101010});
  actions.push(createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:108005,targetCharacterId:101010,startMs:swap}));
  report=team(actions,change);projected=projectCnPlanningTimeline({planning,actions,report,current:true});
  actions.push(action('xiaoyu-E',101010,10101012,suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:10101012,cooldownReadiness:report.cooldownReadiness})));
  return actions;
}
it('checks the actual Player target shield inventory with OR on gain and NOR on loss',()=>{
  const make=id=>createCnActorSourceTrigger({element:object(id),objects,formulas,playerShieldReference:true});
  expect(createCnActorSourceTrigger({element:object(108005403),objects,formulas})).toBeNull();
  const acquired=make(108005403),lost=make(108005405);
  expect(acquired).toMatchObject({playerElement:true,eventType:10});expect(lost).toMatchObject({playerElement:true,eventType:12});
  for(const id of [108005151,108005160,108005401,108005402]){
    expect(acquired.matches({eventType:10,hasTriggerTargetElement:target=>target===id})).toBe(true);
    expect(lost.matches({eventType:12,hasTriggerTargetElement:target=>target===id})).toBe(false);
  }
  expect(lost.matches({eventType:12,hasTriggerTargetElement:()=>false})).toBe(true);
  expect(lost.matches({eventType:12,hasTriggerTargetElement:target=>[108005401,108005402].includes(target)})).toBe(false);
  expect(()=>acquired.matches({eventType:10})).toThrow('真实触发目标状态');
});
it('keeps the original finite shield at grade0 and replaces it with the real permanent shield at grade1',()=>{
  const old=solo(0),upgraded=solo(1),shields=r=>r.effects.layers.filter(e=>e.kind==='native-source-player-shield');
  expect(shields(old).map(e=>e.elementId)).toEqual([108005160]);
  expect(shields(upgraded).map(e=>e.elementId)).toEqual([108005402]);
  expect(shields(old)[0].amount).toBe(shields(upgraded)[0].amount);
  expect(shields(old)[0].lifetime.value).toBe(24000);expect(shields(upgraded)[0].lifetime.value).toBe(-1);
  expect(shields(upgraded)[0].lifetimeReference.expiresAtMs).toBeNull();
  expect(upgraded.effects.layers.find(e=>e.kind==='native-property-layer-injection'&&e.elementId===108005404)).toMatchObject({valueRaw:1500,targetEntityId:'actor-108005'});
  expect(upgraded.unhandled.actionEffects.some(e=>[108005400,108005407].includes(e.elementId))).toBe(false);
  expect(upgraded.wholeCharacterAccepted).toBe(false);
},30000);
it('binds the actual owner shield marker and its ten-second AllHero cooldown trigger',()=>{
  const element=object(108005179),event={id:'got-shield',eventType:10,battleTimeSeconds:0,sourceSequencePath:[1],hasSelfElement:id=>id===108005428};
  expect(createCnActorSourceTrigger({element,objects,formulas})).toBeNull();
  const trigger=createCnActorSourceTrigger({element,objects,formulas,partyCooldownReference:true});
  expect(trigger.matches({...event,hasSelfElement:()=>false})).toBe(false);
  expect(trigger.execute(event)).toMatchObject({passed:true,injections:[{effectTargetType:15,element:{data:{fields:{elementConfigId:108005180,stopSharing:true,slot:3}}}}]});
  expect(trigger.execute({...event,battleTimeSeconds:9.999})).toMatchObject({passed:false,reason:'cooldown'});
  expect(trigger.execute({...event,battleTimeSeconds:10})).toMatchObject({passed:true,count:2});
  expect(trigger.execute({...event,battleTimeSeconds:25,elementTimeSeconds:15})).toMatchObject({passed:false,reason:'cooldown'});
  expect(trigger.execute({...event,battleTimeSeconds:30,elementTimeSeconds:20})).toMatchObject({passed:true,count:3});
});
it('reduces the existing teammate E cooldown once per AllHero receiver using the real acquired-shield event',()=>{
  const initial='actor-101010',run=(actions,change={})=>simulate(teamInput(actions,change,initial));
  const actions=[action('xiaoyu-first-E',101010,10101012,0)];
  let report=run(actions),projected=projectCnPlanningTimeline({planning,actions,report,current:true});
  actions.push(createCnPlanningSwitchDraft({catalog,id:'to-kat',actorCharacterId:101010,targetCharacterId:108005,
    startMs:suggestCnPlanningSwitchStart({actions,projectedActions:projected,report,targetCharacterId:108005})}));
  report=run(actions);projected=projectCnPlanningTimeline({planning,actions,report,current:true});
  actions.push(action('kat-shield-Q',108005,10800513,suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:10800513,cooldownReadiness:report.cooldownReadiness})));
  const actual=run(actions),neutral=run(actions,{zero:[108005180]});
  const changes=actual.effects.cooldownModifications.filter(e=>e.elementId===108005180);
  expect(changes).toHaveLength(2);expect(new Set(changes.map(e=>e.actorId))).toEqual(new Set(['actor-101010','actor-108005']));
  expect(changes.every(e=>e.sourceActorId==='actor-108005'&&e.slot===3&&e.value===-1)).toBe(true);
  const ready=r=>r.cooldownReadiness.find(e=>e.actorId==='actor-101010'&&e.slot===3);
  expect(ready(neutral).nextReadyAtMs-ready(actual).nextReadyAtMs).toBe(1000);
  expect(actual.unhandled.actionEffects.some(e=>[108005179,108005180].includes(e.elementId))).toBe(false);
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/kat-shield-team-cooldown-proof.json',JSON.stringify({actions,changes,readiness:actual.cooldownReadiness,
    neutralReadiness:neutral.cooldownReadiness,triggers:actual.effects.layers.filter(e=>e.elementId===108005179),wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('copies Source buffs to the actual new foreground while clearing the old holder only at its real exit',()=>{
  const actions=sequence(),actual=team(actions),noDamage=team(actions,{zero:[108005417]}),noWeakness=team(actions,{zero:[108005404]});
  expect(actions.map(a=>a.startMs)).toEqual([0,7700,12640]);
  const copies=actual.effects.layers.filter(e=>e.kind==='native-source-element-inherited');
  expect(copies.map(e=>e.elementId).sort()).toEqual([108005407,108005413,108005420]);
  expect(copies.every(e=>e.actorId==='actor-108005'&&e.targetEntityId==='actor-101010'&&e.fromActorId==='actor-108005'&&e.timeMs===7700)).toBe(true);
  const clears=actual.effects.layers.filter(e=>e.kind==='native-inherited-owner-exit-clear');
  expect(clears.map(e=>e.elementId).sort()).toEqual([108005407,108005413,108005420]);expect(clears.every(e=>e.timeMs===9520&&e.targetEntityId==='actor-108005')).toBe(true);
  const props=actual.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&[108005404,108005417,108005410].includes(e.elementId));
  expect(props.filter(e=>e.targetEntityId==='actor-101010').map(e=>e.valueRaw).sort((a,b)=>a-b)).toEqual([1000,1500,2000]);
  expect(new Set(props.map(e=>e.id)).size).toBe(props.length);
  const total=(report,track)=>report.deltas.filter(e=>e.actionId==='xiaoyu-E'&&e.trackKey===track).reduce((n,e)=>n+e.delta,0);
  expect(total(actual,'enemyHpDamage')).toBeGreaterThan(total(noDamage,'enemyHpDamage'));
  expect(total(actual,'enemyToughnessDamage')).toBeGreaterThan(total(noWeakness,'enemyToughnessDamage'));
  expect(total(noDamage,'enemyToughnessDamage')).toBe(total(actual,'enemyToughnessDamage'));
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.passiveStartup.some(e=>e.skillId===10800562)).toBe(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/kat-source-inheritance-proof.json',JSON.stringify({actions,copies,clears,properties:props,
    xiaoyu:{hp:total(actual,'enemyHpDamage'),neutralHp:total(noDamage,'enemyHpDamage'),weakness:total(actual,'enemyToughnessDamage'),neutralWeakness:total(noWeakness,'enemyToughnessDamage')},wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('relays the real second-chord shield buff across two recipients and back to its source without stacking',()=>{
  const katId=108005,yuId=101010,nonoId=199003,
    swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[
    action('kat-Q',katId,10800513,0),swap('to-xiaoyu',katId,yuId,7700),action('xiaoyu-E',yuId,10101012,12640),
    swap('to-nono',yuId,nonoId,19000),action('nono-E',nonoId,19900312,25000),swap('back-kat',nonoId,katId,32000),
    action('kat-A',katId,10800501,39000),
  ],roster=[katId,yuId,nonoId],fixture={...base,maxHp:100000000,targetToughness:100000},
    otherSources=[immutable(xiaoyu),immutable(nono)];
  const run=(grade,zero=false,axis=actions)=>{
    const data=immutable(zero?changedSource({zero:[108005417]}):kat),
      input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,actions:axis,teamSlots:roster.map(characterId=>({characterId})),
        initialActorId:'actor-108005',observationMs:46000,baseline:fixture,
        baselinesByCharacter:Object.fromEntries(roster.map(id=>[id,{...fixture,grade:id===katId?grade:0}]))},[data,...otherSources]));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    return {report:createCnResultReport(result),timeline:result.simulation.effectTimeline};
  };
  const below=run(1),actual=run(2),neutral=run(2,true),noShield=run(2,false,actions.slice(1,5)),report=actual.report,
    rows=(r,kind,element)=>r.report.effects.layers.filter(e=>e.kind===kind&&e.elementId===element),
    copies=rows(actual,'native-source-element-inherited',108005420),
    clears=rows(actual,'native-inherited-owner-exit-clear',108005420),
    props=rows(actual,'native-property-layer-injection',108005417),
    grants=rows(actual,'native-player-element-trigger',108005416).filter(e=>e.passed),
    playerEvents=r=>r.report.effects.layers.filter(e=>e.kind==='native-source-player-event'&&e.eventType===10),
    causes=grants.map(grant=>playerEvents(actual).find(event=>grant.id.endsWith(`:player-event:${event.id}`))),
    ends=report.playerSwitchExits.exits.filter(e=>e.entityLeft),
    active=(targetId,timeMs)=>resolveActiveEffectsAt(actual.timeline,timeMs,{targetKind:'actor',targetId,calculatorOnly:true})
      .filter(e=>e.effectId.includes('ast_108005417.asset')),
    holdersAt=timeMs=>roster.flatMap(id=>active(`actor-${id}`,timeMs).map(e=>[e.targetId,e.sourceActorId,e.stacks])),
    ids=['xiaoyu-E','nono-E','kat-A'],
    hp=r=>ids.map(id=>r.report.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((n,e)=>n+e.delta,0)),
    other=r=>r.report.deltas.filter(e=>['enemyToughnessDamage','selfEnergyChange'].includes(e.trackKey))
      .map(e=>[e.trackKey,e.hitKey,e.timeMs,e.delta]);
  if(process.env.PROMILIA_CAPTURE_KAT_CHORD_RELAY==='1')
    writeFileSync('work/cn-team-switch/kat-chord2-relay-proof.json',JSON.stringify({actions,copies,clears,props,causes,
      ends:ends.map(e=>[e.actorId,e.leftAtMs]),switches:report.teamSwitches.requests,holders:copies.map(e=>[e.timeMs+20,holdersAt(e.timeMs+20)]),
      final:holdersAt(39500),hp:hp(actual),belowHp:hp(below),neutralHp:hp(neutral),pending:report.pendingDamageActions,
      noShield:{events:playerEvents(noShield),checks:rows(noShield,'native-player-element-trigger',108005416)}},null,2)+'\n');
  expect(report.teamSwitches.requests.map(e=>[e.id,e.accepted])).toEqual([['to-xiaoyu',true],['to-nono',true],['back-kat',true]]);
  expect(copies.map(e=>[e.timeMs,e.fromActorId,e.targetEntityId,e.sourceEntityId,e.attackerEntityId])).toEqual([
    [7700,'actor-108005','actor-101010','actor-108005','actor-108005'],
    [19000,'actor-101010','actor-199003','actor-108005','actor-108005'],
    [32000,'actor-199003','actor-108005','actor-108005','actor-108005'],
  ]);
  expect(clears.map(e=>[e.targetEntityId,e.timeMs])).toEqual(ends.map(e=>[e.actorId,e.leftAtMs]));
  expect(causes.map(e=>[e?.timeMs,e?.elementId,e?.actionId])).toEqual([
    [0,108005402,'kat-Q'],[4000,650,'kat-Q'],[25580,650,'nono-E'],
  ]);
  expect(props.map(e=>[e.timeMs,e.targetEntityId,e.valueRaw,e.layerCount])).toEqual([
    [0,'actor-108005',1000,1],[4000,'actor-108005',1000,1],[7700,'actor-101010',1000,1],
    [19000,'actor-199003',1000,1],[25580,'actor-199003',1000,1],[32000,'actor-108005',1000,1],
  ]);
  for(const [index,e]of copies.entries()){
    expect(active(e.targetEntityId,e.timeMs+20).map(x=>[x.sourceActorId,x.stacks])).toEqual([['actor-108005',1]]);
    if(ends[index].leftAtMs>e.timeMs+20)
      expect(active(e.fromActorId,e.timeMs+20).map(x=>x.stacks)).toEqual([1]);
    expect(active(e.fromActorId,ends[index].leftAtMs+20)).toEqual([]);
  }
  expect(holdersAt(39500)).toEqual([['actor-108005','actor-108005',1]]);
  expect(rows(below,'native-property-layer-injection',108005417)).toEqual([]);
  expect(playerEvents(noShield).some(e=>e.elementId===650&&e.actionId==='nono-E')).toBe(true);
  expect(rows(noShield,'native-player-element-trigger',108005416)).toContainEqual(expect.objectContaining({
    actionId:'nono-E',passed:false,reason:'condition',
  }));
  expect(rows(noShield,'native-property-layer-injection',108005417)).toEqual([]);
  const damage=hp(actual),zero=hp(neutral);
  expect(damage.every((value,i)=>value>zero[i]&&zero[i]>0)).toBe(true);
  expect(hp(below).slice(0,2)).toEqual(zero.slice(0,2));
  expect(other(actual)).toEqual(other(neutral));
  for(const r of [actual,below,neutral,noShield])expect(r.report.pendingDamageActions).toEqual([]);
},120000);
it('keeps each actual relay holder separate when a second switch happens before Kat has left',()=>{
  const katId=108005,misaId=107002,nonoId=199003,roster=[katId,misaId,nonoId],
    swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs}),
    actions=[action('kat-Q',katId,10800513,0),swap('to-misa',katId,misaId,7700),swap('to-nono',misaId,nonoId,8600),
      action('nono-E',nonoId,19900312,15000)],
    fixture={...base,maxHp:100000000,targetToughness:100000};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,actions,teamSlots:roster.map(characterId=>({characterId})),
    initialActorId:'actor-108005',observationMs:27000,baseline:fixture,
    baselinesByCharacter:Object.fromEntries(roster.map(id=>[id,{...fixture,grade:id===katId?2:0}]))},[kat,misa,nono].map(immutable)));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),r=createCnResultReport(result),
    copies=r.effects.layers.filter(e=>e.elementId===108005420&&e.kind==='native-source-element-inherited'),
    clears=r.effects.layers.filter(e=>e.elementId===108005420&&e.kind==='native-inherited-owner-exit-clear'),
    ends=r.playerSwitchExits.exits.filter(e=>e.entityLeft),
    holdersAt=timeMs=>roster.flatMap(id=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{
      targetKind:'actor',targetId:`actor-${id}`,calculatorOnly:true,
    }).filter(e=>e.effectId.includes('ast_108005417.asset')).map(e=>[e.targetId,e.sourceActorId,e.stacks]));
  if(process.env.PROMILIA_CAPTURE_KAT_CHORD_RELAY==='1')
    writeFileSync('work/cn-team-switch/kat-chord2-overlapping-exits-proof.json',JSON.stringify({actions,copies,clears,
      exits:ends.map(e=>[e.actorId,e.leftAtMs]),releases:r.teamSwitches.releases,
      holders:[[8620,holdersAt(8620)],...ends.map(e=>[e.leftAtMs+20,holdersAt(e.leftAtMs+20)])]},null,2)+'\n');
  expect(r.teamSwitches.requests.map(e=>[e.id,e.accepted])).toEqual([['to-misa',true],['to-nono',true]]);
  expect(r.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'to-misa',triggerPhase:'on-enter',
    triggered:false,reason:'no-owned-star-carry-slot'}));
  expect(copies.map(e=>[e.timeMs,e.fromActorId,e.targetEntityId,e.sourceEntityId])).toEqual([
    [7700,'actor-108005','actor-107002','actor-108005'],[8600,'actor-107002','actor-199003','actor-108005'],
  ]);
  expect(ends).toHaveLength(2);expect(ends[0].leftAtMs).toBeGreaterThan(8620);expect(ends[1].leftAtMs).toBeGreaterThan(ends[0].leftAtMs);
  expect(clears.map(e=>[e.targetEntityId,e.timeMs])).toEqual(ends.map(e=>[e.actorId,e.leftAtMs]));
  expect(holdersAt(8620)).toEqual(roster.map(id=>[`actor-${id}`,'actor-108005',1]));
  expect(holdersAt(ends[0].leftAtMs+20)).toEqual(roster.slice(1).map(id=>[`actor-${id}`,'actor-108005',1]));
  expect(holdersAt(ends[1].leftAtMs+20)).toEqual([['actor-199003','actor-108005',1]]);
  expect(r.pendingDamageActions).toEqual([]);
},60000);
it('unit-tests ignoring unrelated Player loss while shielded and clearing after the final finite-reference shield expires',()=>{
  const change={finite:true},actions=sequence({extraKatE:true,change}),report=team(actions,change);
  const events=report.effects.layers.filter(e=>e.kind==='native-source-player-event'&&e.eventType===12);
  writeFileSync('work/cn-team-switch/kat-finite-loss-observation.json',JSON.stringify({kind:'unit-only-finite-lifetime-shield',actions,
    shields:report.effects.layers.filter(e=>e.kind==='native-source-player-shield'),events,layers:report.effects.layers},null,2)+'\n');
  const first=events.find(e=>e.elementId===108005425),last=events.find(e=>e.elementId===108005402);
  expect(first).toBeDefined();expect(last).toBeDefined();expect(first.timeMs).toBeLessThan(last.timeMs);
  const checks=report.effects.layers.filter(e=>e.kind==='native-player-element-trigger'&&[108005405,108005418,108005411].includes(e.elementId));
  expect(checks.some(e=>e.timeMs===first.timeMs&&e.passed===true)).toBe(false);
  expect(checks.some(e=>e.timeMs===last.timeMs&&e.passed===true)).toBe(true);
  const removed=report.effects.layers.filter(e=>e.kind==='native-owned-property-remove'&&e.targetEntityId==='actor-101010'&&e.timeMs===last.timeMs);
  expect(removed.map(e=>e.elementId).sort()).toEqual([108005404,108005405,108005410,108005411,108005417,108005418]);
  expect(report.effects.layers.some(e=>e.kind==='native-counter-dispel'&&e.elementId===108005406&&e.targetEntityId==='actor-101010')).toBe(true);
  writeFileSync('work/cn-team-switch/kat-final-shield-loss-unit-proof.json',JSON.stringify({kind:'unit-only-finite-lifetime-shield',notCurrentClientDuration:true,
    actions,first,last,checks,removed,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
