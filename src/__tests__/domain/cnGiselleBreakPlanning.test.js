import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:112001,skillId,startMs});
function run({targetToughness=10,neutral=false,criticalSample=false,party=false,actions,grade=0}={}){
 const raw=neutral?structuredClone(source):source;
 if(neutral){const f=raw.objects.find(row=>row.data.fields.elementConfigId===112001272).data.fields;
  f.formulaParams.fields.formulaParamValues[0]=0;f.functionParams[0]=0;}
 const options={planning,observationMs:39000,teamSlots:party?[{characterId:112001},{characterId:101008}]:[{characterId:112001}],
  baseline:{...baseline,targetToughness,grade},actions:actions??[
   action('Q',11200113,0),action('A-within-buff',11200101,6000),action('A-after-buff',11200101,22000)]};
 const input=applyCnBossReleaseScope(party?createCnTeamPlanningInput(options,[raw,pepe]):createCnCharacterPlanningInput(options,raw));
 if(criticalSample){
  // Explicit controlled sample through the existing native probability path.
  // The ordinary Workbench's non-critical reference remains unchanged.
  for(const actor of input.project.actors)actor.loadoutCriticalPolicy='native-random-sample';
  for(const context of Object.values(input.cnCombatContract.targetInjections.contextsByActor))
   Object.assign(context.damage,{criticalPolicy:'native-random-sample',criticalRandom:0});
 }
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it.each([0,6])('grants the source burst Vitals buff once at chord %i and changes only later sampled critical HP until its independent expiry',grade=>{
 const actual=run({criticalSample:true,grade}),neutral=run({neutral:true,criticalSample:true,grade});
 writeFileSync(`work/cn-team-switch/giselle-break-critical-${grade}-proof.json`,JSON.stringify({actual,criticalSample:0,
  neutralTotals:neutral.totals,neutralHp:neutral.deltas.filter(row=>row.trackKey==='enemyHpDamage'),wholeCharacterAccepted:false},null,2)+'\n');
 expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
 const triggers=actual.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001271&&row.passed);
 expect(triggers).toHaveLength(1);
 const trigger=triggers[0],applications=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112001272);
 expect(applications).toEqual([expect.objectContaining({timeMs:trigger.timeMs,attributeId:8,valueRaw:1500})]);
 const hp=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'),base=neutral.deltas.filter(row=>row.trackKey==='enemyHpDamage');
 expect(hp.map(row=>row.hitKey)).toEqual(base.map(row=>row.hitKey));
 expect(hp.filter(row=>row.timeMs<=trigger.timeMs).every(row=>row.delta===base.find(other=>other.hitKey===row.hitKey).delta)).toBe(true);
 expect(hp.find(row=>row.hitKey===trigger.causedByHitKey).delta).toBe(base.find(row=>row.hitKey===trigger.causedByHitKey).delta);
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
 expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
 const expired=hp.filter(row=>row.actionId==='A-after-buff');expect(expired.length).toBeGreaterThan(0);
 expect(expired.every(row=>row.delta===base.find(other=>other.hitKey===row.hitKey).delta)).toBe(true);
 expect(actual.targetWeakBreak.transitions[0].timeMs).toBe(2920);
 expect(actual.targetWeakBreak.elementTransitions[0]).toMatchObject({timeMs:2940,operation:'apply'});
 expect(trigger.timeMs).toBe(3180);
 expect(applications[0].lifetime.expiresAtMs).toBe(trigger.timeMs+15000);
 expect(actual.unhandled.actionEffects.filter(row=>row.elementId===112001271)).toEqual([]);
 expect(actual.wholeCharacterAccepted).toBe(false);
},60000);

it('preserves the ordinary non-critical reference while still applying the real critical-damage state',()=>{
 const actual=run(),neutral=run({neutral:true});
 expect(actual.effects.layers).toContainEqual(expect.objectContaining({kind:'native-property-layer-injection',elementId:112001272,valueRaw:1500}));
 expect(actual.totals).toEqual(neutral.totals);
},60000);

it('applies the buff to the actual whole team and retains its original expiry after a real switch',()=>{
 const actions=[action('Q',11200113,0),createCnPlanningSwitchDraft({catalog,id:'switch-to-pepe',actorCharacterId:112001,
  targetCharacterId:101008,startMs:6000}),...[9000,22000].map((startMs,index)=>createCnPlanningActionDraft({catalog,
   id:index?'ally-after-buff':'ally-within-buff',characterId:101008,skillId:10100801,startMs}))];
 const actual=run({party:true,actions,criticalSample:true}),neutral=run({party:true,actions,criticalSample:true,neutral:true});
 writeFileSync('work/cn-team-switch/cull-giselle-break-observed.json',JSON.stringify({actual,neutral},null,2)+'\n');
 expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch-to-pepe',accepted:true}));
 const buffs=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112001272);
 expect(buffs.map(row=>row.targetEntityId)).toEqual(['actor-112001','actor-101008']);
 // The native 15 seconds also pause during the teammate's incoming Cull.
 expect(buffs.every(row=>row.valueRaw===1500&&row.lifetime.sourceDurationMs===15000&&
  row.lifetime.expiresAtMs===19000&&row.sourceEntityId==='actor-112001')).toBe(true);
 const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
 for(const actionId of ['ally-within-buff','ally-after-buff']){
  const actualHp=hp(actual).filter(row=>row.actionId===actionId).reduce((sum,row)=>sum+row.delta,0);
  const neutralHp=hp(neutral).filter(row=>row.actionId===actionId).reduce((sum,row)=>sum+row.delta,0);
  expect(actualHp).toBeGreaterThan(0);
  if(actionId==='ally-within-buff')expect(actualHp).toBeGreaterThan(neutralHp);else expect(actualHp).toBe(neutralHp);
 }
 expect(actual.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(actual)).toBe(actual);
 writeFileSync('work/cn-team-switch/giselle-break-team-proof.json',JSON.stringify({actual,criticalSample:0,neutralTotals:neutral.totals,
  neutralHp:hp(neutral),wholeCharacterAccepted:false},null,2)+'\n');
},60000);

it('does not re-create Vitals from the generic breaking flag after an earlier normal attack consumed it',()=>{
 const report=run({actions:[action('E',11200112,0),action('consume-before-Q',11200101,2000),action('Q',11200113,5000)]});
 const consumed=report.targetWeakBreak.elementTransitions.find(row=>row.operation==='consume');
 expect(consumed).toMatchObject({actionId:'consume-before-Q'});
 expect(report.effects.layers.some(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001271)).toBe(true);
 expect(report.effects.layers.some(row=>row.kind==='native-property-layer-injection'&&row.elementId===112001272)).toBe(false);
 expect(report.pendingDamageActions).toEqual([]);
},60000);

it('sees the consumed Vitals in the consuming hit AfterDamage phase, grants once, and leaves that hit unchanged',()=>{
 const unbroken=run({targetToughness:10000}),weakness=unbroken.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.actionId==='Q');
 const targetToughness=weakness.reduce((sum,row)=>sum+row.delta,0)-weakness.at(-1).delta/2;
 const actions=[action('Q',11200113,0),action('consume-and-trigger',11200101,6000),action('later-crit',11200101,8000)];
 const actual=run({targetToughness,actions,criticalSample:true}),neutral=run({targetToughness,actions,criticalSample:true,neutral:true});
 const consumed=actual.targetWeakBreak.elementTransitions.find(row=>row.operation==='consume');
 expect(consumed).toMatchObject({actionId:'consume-and-trigger',timeMs:6140});
 const triggers=actual.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001271);
 expect(triggers.filter(row=>row.passed)).toEqual([expect.objectContaining({timeMs:consumed.timeMs,causedByHitKey:consumed.causedByHitKey})]);
 expect(triggers.filter(row=>row.timeMs<consumed.timeMs).every(row=>!row.passed)).toBe(true);
 const hp=(report,actionId)=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId===actionId).reduce((sum,row)=>sum+row.delta,0);
 expect(hp(actual,'consume-and-trigger')).toBe(hp(neutral,'consume-and-trigger'));
 expect(hp(actual,'later-crit')).toBeGreaterThan(hp(neutral,'later-crit'));
 writeFileSync('work/cn-team-switch/giselle-break-consume-frame-proof.json',JSON.stringify({targetToughness,actual,
  criticalSample:0,neutralTotals:neutral.totals,neutralHp:neutral.deltas.filter(row=>row.trackKey==='enemyHpDamage'),wholeCharacterAccepted:false},null,2)+'\n');
},60000);

it('keeps the burst listener without granting critical damage when no actual Vitals element is acquired',()=>{
 const report=run({targetToughness:10000});
 expect(report.targetWeakBreak.transitions).toEqual([]);
 expect(report.effects.layers.some(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001271)).toBe(true);
 expect(report.effects.layers.some(row=>row.kind==='native-property-layer-injection'&&row.elementId===112001272)).toBe(false);
 expect(report.pendingDamageActions).toEqual([]);
},60000);
