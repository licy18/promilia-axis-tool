import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:2};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:112001,skillId,startMs});
const simulate=raw=>{const input=applyCnBossReleaseScope(raw);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
// Counterfactual source fixture: preserve the real grade mapping and trigger
// graph, neutralize only the independently verified thunder-damage operand.
const disabled=()=>{const raw=structuredClone(source);for(const row of [...raw.objects,...raw.gradeSource.objects])
 if(row.data.fields.elementConfigId===112001277){row.data.fields.formulaParams.fields.formulaParamValues[0]=0;row.data.fields.functionParams[0]=0;}return raw;};
const hpAt=(r,time)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===time).reduce((n,d)=>n+d.delta,0);

it('applies the source chord-two buff after the first actual E hit, keeps it after the one-shot listener and refreshes a later window',()=>{
 const actions=[[11200112,0],[11200101,5000],[11200112,20000],[11200101,25000]].map(([id,time],i)=>action(`giselle-${i}`,id,time));
 const run=raw=>simulate(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:112001}],baseline,actions},raw));
 const actual=run(source),neutral=run(disabled());
 expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
 expect(actual.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);
 expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
 expect(hpAt(actual,460)).toBe(hpAt(neutral,460));expect(hpAt(actual,580)).toBeGreaterThan(hpAt(neutral,580));
 expect(hpAt(actual,5140)).toBeGreaterThan(hpAt(neutral,5140));
 const layers=actual.effects.layers;
 expect(layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001278&&row.passed).map(row=>row.timeMs)).toEqual([460,20460]);
 for(const [id,attributeId,valueRaw]of [[112001277,58,900],[112001289,22,2500]]){
  expect(layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===id)).toEqual([
   expect.objectContaining({timeMs:460,attributeId,valueRaw}),expect.objectContaining({timeMs:20460,attributeId,valueRaw})]);
  expect(layers.filter(row=>row.kind==='native-owned-property-remove'&&row.elementId===id).map(row=>row.timeMs)).toEqual([15460,35460]);
 }
 expect(actual.unhandled.gradeElements).toEqual([]);expect(actual.unhandled.buffChildren).toEqual([]);
 expect(actual.passiveStartup.some(row=>row.skillId===11200162)).toBe(false);expect(actual.wholeCharacterAccepted).toBe(false);
 writeFileSync('work/cn-team-switch/giselle-causal-proof.json',JSON.stringify({actual,neutralTotals:neutral.totals,
  neutralHp:neutral.deltas.filter(row=>row.trackKey==='enemyHpDamage'),wholeCharacterAccepted:false},null,2)+'\n');
},60000);

it('does not gain chord-two effects from ordinary A without a preceding eligible skill',()=>{
 const actions=[action('ordinary-A',11200101,0)],run=raw=>simulate(createCnCharacterPlanningInput({planning,
  teamSlots:[{characterId:112001}],baseline,actions},raw));
 const actual=run(source),neutral=run(disabled());expect(actual.totals).toEqual(neutral.totals);
 expect(actual.effects.layers.some(row=>[112001277,112001289].includes(row.elementId))).toBe(false);
},30000);

it('keeps an already acquired self buff through a real team switch without giving it to the new controlled hero',()=>{
 const actions=[action('E-before-switch',11200112,0),createCnPlanningSwitchDraft({catalog,id:'switch-to-pepe',
  actorCharacterId:112001,targetCharacterId:101008,startMs:2000})];
 const report=simulate(createCnTeamPlanningInput({planning,teamSlots:[{characterId:112001},{characterId:101008}],baseline,
  baselinesByCharacter:{112001:baseline,101008:{...baseline,grade:0,firstPassiveStartup:0}},actions},[source,pepe]));
 writeFileSync('work/cn-team-switch/cull-giselle-grade-observed.json',JSON.stringify(report,null,2)+'\n');
 expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch-to-pepe',accepted:true}));
 const rows=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112001277);
 expect(rows).toEqual([expect.objectContaining({timeMs:460,actorId:'actor-112001'})]);
 expect(rows.every(row=>(row.targetEntityId??row.actorId)==='actor-112001')).toBe(true);
 // Pepe's 820ms of zero element delta preserves the original native duration.
 expect(rows[0].lifetime.sourceDurationMs).toBe(15000);
 expect(report.effects.layers.filter(row=>row.kind==='native-owned-property-remove'&&row.elementId===112001277).map(row=>row.timeMs)).toEqual([16280]);
 expect(report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/giselle-switch-proof.json',JSON.stringify(report,null,2)+'\n');
},60000);

it('checks Giselle sixth chord against the actual team inventory remaining after the ultimate consumes marks',()=>{
 const cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),
  swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
 const actions=[cast('first-supply',108003,10800313,0),
   swap('to-giselle',108003,112001,6000),action('giselle-q',11200113,10000),
   swap('to-pepe',112001,101008,19000),cast('pepe-e',101008,10100812,23000),cast('pepe-after',101008,10100801,46000)];
 const ids=[108003,112001,101008],supply={...baseline,grade:0,ordinaryCritical:1,ordinaryCriticalSeed:5,targetDefense:1000,
   maxHp:1000000,targetToughness:100000};
 const zeroSource={...source,objects:source.objects.map(o=>{
   if(![112001285,112001286].includes(o.data.fields.elementConfigId))return o;
   const copy=structuredClone(o),f=copy.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })};
 const run=({grade=6,extraSupply=true,actorSource=source}={})=>simulate(createCnTeamPlanningInput({planning,teamSlots:ids.map(characterId=>({characterId})),
   observationMs:60000,baseline:supply,baselinesByCharacter:{112001:{...supply,grade}},actions:extraSupply?actions:actions.slice(1)},[miti,actorSource,pepe]));
 const positive=run(),limited=run({extraSupply:false}),neutral=run({actorSource:zeroSource});
 const pack=r=>r.effects.consumePacks.filter(e=>[112001260,112001284].includes(e.elementId)&&e.actionId==='giselle-q'),
  grants=r=>r.effects.layers.filter(e=>[112001285,112001286].includes(e.elementId)&&e.applied&&e.teamProperty?.copiedToHero),
  marks=r=>r.effects.commonMarks.filter(e=>['thunder','dark'].includes(e.element)),
  crit=r=>r.ordinaryCriticalHits.filter(e=>e.actionId==='pepe-e'),late=r=>r.ordinaryCriticalHits.filter(e=>e.actionId==='pepe-after'),
  damage=(r,key)=>r.deltas.find(e=>e.trackKey==='enemyHpDamage'&&e.hitKey===key)?.delta;
 if(process.env.PROMILIA_CAPTURE_GISELLE_CRITICAL)writeFileSync('work/cn-team-switch/giselle-team-crit-source-proof.json',JSON.stringify({
   sourceSnapshotId:source.sourceSnapshotId,actions,results:[positive,limited,neutral].map(r=>({pack:pack(r),grants:grants(r),marks:marks(r),
     unhandled:r.unhandled.actionEffects,critical:crit(r).map(e=>({...e,hp:damage(r,e.hitKey)})),late:late(r),pending:r.pendingDamageActions})),
   wholeRosterAccepted:false},null,2)+'\n');
 for(const r of [positive,limited,neutral])expect(r.pendingDamageActions).toEqual([]);
 expect(positive.teamSwitches.requests.map(e=>e.accepted)).toEqual([true,true]);
 expect(pack(positive).map(e=>[e.elementId,e.selectedElementId,e.consumedCount])).toEqual([[112001260,250,2],[112001284,250,0]]);
 expect(pack(limited).map(e=>[e.elementId,e.selectedElementId,e.consumedCount])).toEqual([[112001260,250,2],[112001284,null,0]]);
 expect(marks(positive)).toEqual(marks(neutral));
 for(const [id,value]of [[112001285,800],[112001286,1600]]){
   const rows=grants(positive).filter(e=>e.elementId===id);
   expect(new Set(rows.map(e=>e.targetEntityId))).toEqual(new Set(ids.map(h=>`actor-${h}`)));
   expect(rows.every(e=>e.valueRaw===value)).toBe(true);
 }
 expect(grants(limited)).toEqual([]);
 expect(crit(positive).map(e=>e.randomRaw)).toEqual(crit(neutral).map(e=>e.randomRaw));
 const extraCrit=crit(positive).find(e=>e.randomRaw===787),sameCrit=crit(positive).find(e=>e.randomRaw===433);
 for(const [sample,neutralCrit] of [[extraCrit,false],[sameCrit,true]]){
   const other=crit(neutral).find(e=>e.hitKey===sample?.hitKey);
   expect(sample?.critical).toBe(true);expect(other?.critical).toBe(neutralCrit);
   // Remaining thunder contributes separately (540 and 1.508 here).
   expect(sample.chanceRaw-other.chanceRaw).toBe(800);
   expect(sample.criticalDamageAfterEvent-other.criticalDamageAfterEvent).toBeCloseTo(0.16,4);
   expect(damage(positive,sample.hitKey)).toBeGreaterThan(damage(neutral,sample.hitKey));
 }
 expect(late(positive)).toEqual(late(neutral));
},90000);
