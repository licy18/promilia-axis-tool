import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import moyin from '../../data/generated/cn-character-sources/cnCharacterSource_109001.json';
import kat from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart} from '../../domain/cnPlanningTimeline';

function run(source,times){
  const characterId=source.bundle.hero.id,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100},
    actions:times.map((startMs,index)=>createCnPlanningActionDraft({catalog,id:`E${index}`,characterId,skillId:characterId*100+12,startMs}))},source));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {report:createCnResultReport(result),result};
}

it('applies Moyin actual Q minus-twenty cooldown payload to the consumed E charge before the next release',()=>{
  const execute=enabled=>{
    const source=structuredClone(moyin);
    if(!enabled){const f=source.objects.find(row=>row.data.fields.elementConfigId===109001171).data.fields;
      f.formulaParams.fields.formulaParamValues[0]=0;f.functionParams[0]=0;}
    const characterId=109001,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
    const actions=[[10900112,0,'E0'],[10900112,4400,'E1'],[10900113,9000,'Q'],[10900112,14000,'E2']]
      .map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}));
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100}},source));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    return {report:createCnResultReport(result),result};
  };
  const {report,result}=execute(true);
  expect(report.effects.cooldownModifications).toContainEqual(expect.objectContaining({elementId:109001171,slot:-1,value:-20,actionId:'Q'}));
  expect(result.compilation.scenario.cnPostCounterInputDerivations.find(row=>row.actionId==='E2').chargeCooldown).toMatchObject({ready:true,count:1,maximum:2});
  expect(report.deltas.some(row=>row.actionId==='E2'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(()=>execute(false)).toThrow('充能耗尽');
},30000);

it('projects a directly usable next E time from the same source charge state after both charges are consumed',()=>{
  const first=run(moyin,[0,4400]).report;
  const ready=first.cooldownReadiness.find(row=>row.inputSkillId===10900112);
  expect(ready).toMatchObject({mode:'charge',maximum:2,ready:false});
  expect(ready.nextReadyAtMs).toBe(15020);
  const start=suggestCnPlanningAppendStart({actions:first.actions,projectedActions:first.actions.map(row=>({...row,durationMs:row.endMs-row.startMs})),
    skillId:10900112,cooldownReadiness:first.cooldownReadiness});
  expect(start).toBe(ready.nextReadyAtMs);
  expect(run(moyin,[0,4400,start]).report.actions).toHaveLength(3);
  expect(()=>run(moyin,[0,4400,start-20])).toThrow('充能耗尽');
},30000);
it.each([['Luluka',luluka,24000],['Moyin',moyin,15000]])('uses the actual basic two-charge pool of %s', (_name,source,period)=>{
  const {report,result}=run(source,[0,4000]);
  expect(report.actions.map(row=>row.skillId)).toEqual([source.bundle.hero.id*100+12,source.bundle.hero.id*100+12]);
  if(source===luluka){
    expect(report.pendingDamageActions).toEqual([]);
    expect(report.deltas.filter(row=>row.actionId==='E1'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toHaveLength(40);
    expect(result.trace.cnCombat.cnActionProgramRuns.journal.filter(row=>row.kind==='summoned-item-cast')).toHaveLength(2);
    expect(report.summonedItems.map(item=>[item.unitId,item.skillLevel,item.timeMs,item.destroyedAtMs]))
      .toEqual([[480068,3,520,12520],[480068,3,4520,16520]]);
    expect(report.effects.layers.filter(row=>row.kind==='native-element-expiry'&&row.sourceKey?.includes('ast_510003.asset')).map(row=>row.timeMs))
      .toEqual([1800,5800]);
  }else expect(report.deltas.some(row=>row.actionId==='E1'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  const decision=result.compilation.scenario.cnPostCounterInputDerivations.find(row=>row.actionId==='E1').chargeCooldown;
  expect(decision).toMatchObject({ready:true,count:1,maximum:2,cooldownMs:period});
  expect(()=>run(source,[0,4000,8000])).toThrow('充能耗尽');
  const restored=run(source,[0,4000,period+1000]).report;
  expect(restored.deltas.some(row=>row.actionId==='E2'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);

it.each([['Luluka',luluka,0,4000],['Moyin',moyin,0,4000],['Han grade 2',cold,2,3020],['Ruby grade 4',ruby,4,3640]])(
  'routes the real teammate shield cooldown reduction into the off-field %s charge pool',(_name,source,grade,secondAt)=>{
  const characterId=source.bundle.hero.id,katId=kat.bundle.hero.id,skillId=characterId*100+12;
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const actorId=`actor-${characterId}`,baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
    maxHp:1e8,targetToughness:1e5};
  const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const neutralKat=structuredClone(kat);
  for(const node of [...neutralKat.objects,...neutralKat.gradeSource.objects])if(node.data.fields.elementConfigId===108005180){
    const f=node.data.fields;f.formulaParams.fields.formulaParamValues[0]=0;if(f.functionParams)f.functionParams[0]=0;
  }
  const run=(actions,katSource=kat)=>{
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId},{characterId:katId}],
      initialActorId:actorId,baseline,baselinesByCharacter:{[katId]:{...baseline,grade:6},[characterId]:{...baseline,grade}},actions,
      observationMs:52000},[source,katSource]));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    return createCnResultReport(result);
  };
  const next=(actions,report,targetCharacterId)=>suggestCnPlanningSwitchStart({actions,
    projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),report,targetCharacterId});
  const append=(actions,report)=>suggestCnPlanningAppendStart({actions,
    projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId,cooldownReadiness:report.cooldownReadiness});
  const actions=[skill('charge-0',characterId,skillId,0),skill('charge-1',characterId,skillId,secondAt)];
  const toKat=next(actions,run(actions),katId);
  actions.push(swap('to-shield',characterId,katId,toKat),skill('kat-shield',katId,10800513,toKat+20));
  const withShield=run(actions);
  const cooldown=r=>r.cooldownReadiness.find(row=>row.actorId===actorId&&row.inputSkillId===skillId);
  const reductions=withShield.effects.cooldownModifications.filter(e=>e.actorId===actorId&&e.elementId===108005180);
  const returnAt=next(actions,withShield,characterId);
  expect(reductions).toMatchObject([{sourceActorId:`actor-${katId}`,slot:3,value:-1,actionId:'kat-shield'}]);
  const prefix=[...actions,swap('return',katId,characterId,returnAt)];
  let actual=run(prefix),neutral=run(prefix,neutralKat);
  if(cooldown(actual).count>0&&cooldown(neutral).count>0){
    // A short period can refill once during the allied Q. Spend the first
    // restored charge and exercise the earlier second refill in both cases.
    prefix.push(skill('spent-first-refill',characterId,skillId,append(prefix,actual)));
    actual=run(prefix);neutral=run(prefix,neutralKat);
  }
  const actualPool=cooldown(actual),neutralPool=cooldown(neutral),castAt=append(prefix,actual);
  if(process.env.PROMILIA_CAPTURE_TEAM_CHARGES==='1')writeFileSync(`work/cn-team-switch/team-shield-charge-${characterId}-proof.json`,
    JSON.stringify({characterId,grade,actions:prefix,returnAt,reductions,withShield:actualPool,neutral:neutralPool,castAt},null,2)+'\n');
  expect(neutralPool.nextReadyAtMs-actualPool.nextReadyAtMs).toBe(1000);
  expect(castAt).toBeLessThan(neutralPool.nextReadyAtMs);
  const finished=[...prefix,skill('early-charge',characterId,skillId,castAt)];
  const used=run(finished);
  expect(used.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'return',accepted:true}));
  expect(used.deltas.some(row=>row.actionId==='early-charge'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(()=>run(finished,neutralKat)).toThrow('充能耗尽');
},120000);
