import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,loadout={...attributes,effects};
const sources=new Map([111001,101010].map(id=>[id,JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'))]));
const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
function run({grade=0,set=false,soloSet=false,combined=false,neutral=false,legacySet=false,targetToughness=76,shield=false}={}){
  const team=set&&!soloSet;
  const nativeEquipment=set?[1370511,1370611,1370711,1370811].map(id=>({id,level:0,quality:0,grade:0})):[];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,targetToughness,
    nativeEquipment,...(!set||combined?{soulessenceId:10238,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade}:{})};
  const options={planning,observationMs:39000,teamSlots:team?[{characterId:101010},{characterId:111001}]:[{characterId:111001}],
    baseline,baselinesByCharacter:team?{101010:{...baseline,nativeEquipment:[],soulessenceId:null},111001:baseline}:undefined,
    actions:team?[action('X-A',101010,10101001,0),createCnPlanningSwitchDraft({catalog,id:'to-F',actorCharacterId:101010,targetCharacterId:111001,startMs:5000}),
      action('E',111001,11100112,8000),action('early-A',111001,11100101,12000),action('late-A',111001,11100101,30000)]:
      [action('E',111001,11100112,0),action('early-A',111001,11100101,2000),action('late-A',111001,11100101,30000)]};
  const data=neutral||legacySet?structuredClone(loadout):loadout;
  if(legacySet)delete data.effects.sets.find(p=>p.setId===10).nativeDamageProperties;
   if(neutral){
     if(set){
       const setDamage=data.effects.sets.find(p=>p.setId===10).rules.find(r=>r.eventType===1);
       for(const effect of setDamage.effects){
         for(const modifier of effect.modifiers)modifier.valueRaw=0;
         const element=data.effects.nativeElementDefinitions.find(o=>o.source.assetPath===effect.source.assetPath&&o.source.localId===effect.source.localId);
         element.data.fields.formulaParams.fields.formulaParamValues[0]=0;
       }
     }
     if(!set||combined)for(const p of data.effects.gradeSkills.filter(p=>p.skillEntryId===1901060))
       for(const row of p.overrides.filter(row=>row.elementId===19010602))
         row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0');
   }
  const input=applyCnBossReleaseScope(team?createCnTeamPlanningInput(options,[sources.get(101010),sources.get(111001)],data):
    createCnCharacterPlanningInput(options,sources.get(111001),soloSet?withCnBossLoadoutReference(data):data));
  if(shield){
    // Explicit enemy reference shield; this does not assert a real Boss loadout.
    input.cnCombatContract.shieldPolicy='native-ordered';
    input.cnCombatContract.initialShields=[{id:'reference-boss-shield',kind:'value',remaining:100000,
      damageTypes:[9],elementTypes:[10],sourceIdentity:{asset:'reference/boss-value-shield.asset',localId:'0'}}];
  }
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  return {report,result};
}

it.each([0,4])('uses actual Boss Vitals before output for Destroyer soul copy %i, including its triggering hit',grade=>{
  const actual=run({grade}).report,neutral=run({grade,neutral:true}).report;
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')
   writeFileSync(`work/cn-team-switch/before-damage-target-soul-${grade}-proof.json`,JSON.stringify({grade,actual,neutralTotals:neutral.totals,neutralHp:hp(neutral),wholeCharacterAccepted:false},null,2)+'\n');
  const checks=actual.effects.equipment.filter(row=>row.targetElementChecks?.length),passed=checks.filter(row=>row.passed);
  expect(passed.length).toBeGreaterThan(0);expect(checks.some(row=>!row.passed&&row.targetElementChecks[0].count===0)).toBe(true);
  expect(passed.every(row=>row.targetElementChecks[0].elementId===40&&row.targetElementChecks[0].targetId==='target'&&row.targetElementChecks[0].count===1)).toBe(true);
  const consumed=actual.targetWeakBreak.elementTransitions.find(row=>row.operation==='consume');
  expect(checks.find(row=>row.hitKey===consumed.causedByHitKey).targetElementChecks[0].count).toBe(1);
  expect(checks.find(row=>row.timeMs>consumed.timeMs).targetElementChecks[0].count).toBe(0);
  const first=passed[0],base=new Map(hp(neutral).map(row=>[row.hitKey,row.delta]));
  expect(hp(actual).find(row=>row.hitKey===first.hitKey).delta).toBeGreaterThan(base.get(first.hitKey));
  expect(hp(actual).some(row=>row.timeMs>first.timeMs&&row.delta>base.get(row.hitKey))).toBe(true);
  expect(hp(actual).filter(row=>row.actionId==='late-A').every(row=>row.delta===base.get(row.hitKey))).toBe(true);
  expect(hp(actual).map(row=>[row.hitKey,row.timeMs])).toEqual(hp(neutral).map(row=>[row.hitKey,row.timeMs]));
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  const effect=actual.effects.loadoutLifecycle.find(row=>row.type==='EFFECT_APPLIED'&&row.effectId.includes('19010602'));
  expect(effect.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:first.nativeDamagePropertyEventId,
    causedByHitKey:first.hitKey,calculationPhase:'before-output'});
  expect(effect.modifiers).toContainEqual(expect.objectContaining({attributeId:1,valueRaw:grade===0?1200:2400}));
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
},45000);

it('applies the real BeforeDamage effect while an explicit enemy value shield absorbs all HP damage',()=>{
  const actual=run({shield:true}),neutral=run({shield:true,neutral:true}),report=actual.report;
  const first=report.effects.equipment.find(row=>row.targetElementChecks?.length&&row.passed);
  expect(first).toBeDefined();expect(report.totals.enemyHpDamage).toBe(0);expect(neutral.report.totals.enemyHpDamage).toBe(0);
  const generated=run=>run.result.trace.cnCombat.threeValue.snapshots.find(row=>row.hitKey===first.hitKey&&row.trackKey==='enemyHpDamage')
    .runtimeCalculatorInvocation.output.calculationTrace.find(step=>step.name==='miscellaneous').value;
  expect(generated(actual)).toBeGreaterThan(generated(neutral));
  expect(report.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.report.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(report.pendingDamageActions).toEqual([]);
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')writeFileSync('work/cn-team-switch/before-damage-target-shield-proof.json',JSON.stringify({declaredReferenceShield:true,
    actualTotals:report.totals,neutralTotals:neutral.report.totals,first,generation:[generated(actual),generated(neutral)],
    events:report.effects.equipment,lifecycle:report.effects.loadoutLifecycle,wholeCharacterAccepted:false},null,2)+'\n');
},45000);

it('applies both target-dependent source profiles independently on the same real team hit',()=>{
  const actual=run({set:true,combined:true}).report,neutral=run({set:true,combined:true,neutral:true}).report;
  const passed=actual.effects.equipment.filter(row=>row.targetElementChecks?.length&&row.passed);
  const setHit=passed.find(row=>row.setId===10),soulHit=passed.find(row=>row.skillId===1901060&&row.eventId===setHit?.eventId);
  for(const row of [setHit,soulHit])expect(row).toMatchObject({actorId:'actor-111001',calculationPhase:'before-output',
    nativeDamagePropertyEventId:setHit?.eventId,hitKey:setHit?.hitKey,sourcePolicy:'source-owner-damage-property-graph-reference'});
  const checks=actual.effects.equipment.filter(row=>row.setId===10&&row.eventType===1);
  expect(new Set(checks.map(row=>row.hitKey)).size).toBe(checks.length);
  expect(checks.every(row=>row.actorId==='actor-111001')).toBe(true);
  for(const [id,receipt] of [[199999186,setHit],[19010602,soulHit]])expect(actual.effects.loadoutLifecycle).toContainEqual(expect.objectContaining({
    type:'EFFECT_APPLIED',targetId:'actor-111001',timeMs:receipt.timeMs,sourceIdentity:expect.objectContaining({
      elementConfigId:id,nativeDamagePropertyEventId:receipt.eventId,causedByHitKey:receipt.hitKey})}));
  for(const id of [199999100,199999186,19010602])expect(actual.effects.loadoutLifecycle.some(row=>row.type==='EFFECT_APPLIED'&&row.effectId.includes(`ast_${id}.asset`))).toBe(true);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(actual.pendingDamageActions).toEqual([]);
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')
   writeFileSync('work/cn-team-switch/before-damage-target-combined-proof.json',JSON.stringify({actual,neutralTotals:neutral.totals,neutralHp:hp(neutral)},null,2)+'\n');
},45000);

it('does not substitute a generic break flag or a future Vitals acquisition for the actual target ledger',()=>{
  const {report}=run({targetToughness:10000});
  expect(report.targetWeakBreak.elementTransitions).toEqual([]);
  const checks=report.effects.equipment.filter(row=>row.targetElementChecks?.length);
  expect(checks.length).toBeGreaterThan(0);expect(checks.every(row=>!row.passed&&row.targetElementChecks[0].count===0)).toBe(true);
  expect(report.effects.loadoutLifecycle.some(row=>row.effectId.includes('19010602'))).toBe(false);
},30000);

it('combines actual set-10 SwitchEnter and target Vitals rules in the existing controlled team',()=>{
  const actual=run({set:true}).report,neutral=run({set:true,neutral:true}).report,legacy=run({set:true,legacySet:true}).report;
  expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-F',accepted:true}));
  expect(actual.effects.equipment).toContainEqual(expect.objectContaining({eventType:34,actorId:'actor-111001',passed:true,timeMs:5000}));
  expect(actual.effects.equipment.some(row=>row.targetElementChecks?.some(check=>check.elementId===40&&check.count===1)&&row.passed)).toBe(true);
  const life=actual.effects.loadoutLifecycle.filter(row=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(row.type));
  for(const elementId of [199999100,199999186])expect(life.some(row=>row.effectId.includes(`ast_${elementId}.asset`))).toBe(true);
  expect(life.every(row=>row.targetId==='actor-111001')).toBe(true);
  expect(actual.deltas).toEqual(legacy.deltas);
  expect(actual.targetWeakBreak.elementTransitions).toEqual(legacy.targetWeakBreak.elementTransitions);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')
   writeFileSync('work/cn-team-switch/before-damage-target-set-proof.json',JSON.stringify({actual,neutralTotals:neutral.totals,neutralHp:hp(neutral),wholeCharacterAccepted:false},null,2)+'\n');
},45000);

it('applies the solo set-10 hit buff only while the actual Boss has Vitals, without a synthetic entry',()=>{
  const actual=run({set:true,soloSet:true}).report,neutral=run({set:true,soloSet:true,neutral:true}).report;
  const checks=actual.effects.equipment.filter(row=>row.setId===10&&row.eventType===1),first=checks.find(row=>row.passed);
  expect(first).toMatchObject({actorId:'actor-111001',calculationPhase:'before-output',
    targetElementChecks:[expect.objectContaining({targetId:'target',elementId:40,count:1})]});
  expect(checks.some(row=>!row.passed&&row.targetElementChecks[0].count===0)).toBe(true);
  expect(actual.effects.equipment.some(row=>row.eventType===34)).toBe(false);
  expect(actual.effects.loadoutLifecycle.some(row=>row.effectId.includes('199999100'))).toBe(false);
  expect(actual.effects.loadoutLifecycle).toContainEqual(expect.objectContaining({
    type:'EFFECT_APPLIED',targetId:'actor-111001',timeMs:first.timeMs,sourceIdentity:expect.objectContaining({
      elementConfigId:199999186,causedByHitKey:first.hitKey,nativeDamagePropertyEventId:first.eventId})}));
  expect(hp(actual).find(row=>row.hitKey===first.hitKey).delta).toBeGreaterThan(hp(neutral).find(row=>row.hitKey===first.hitKey).delta);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(actual.pendingDamageActions).toEqual([]);
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')writeFileSync('work/cn-team-switch/solo-fixed-loadout-set10-proof.json',JSON.stringify({
    first,checks,lifecycle:actual.effects.loadoutLifecycle,actualTotals:actual.totals,neutralTotals:neutral.totals,
    actualHit:hp(actual).find(row=>row.hitKey===first.hitKey),neutralHit:hp(neutral).find(row=>row.hitKey===first.hitKey)},null,2)+'\n');
},45000);
