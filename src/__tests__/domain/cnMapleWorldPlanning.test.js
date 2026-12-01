import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
async function run({noOwnFreeze=false,skillId=19900810,zeroArea=false,team=false,areaRadius=null}={}){
  const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
  if(noOwnFreeze){const f=source.objects.find(node=>node.data.fields.elementConfigId===199008121).data.fields;f.freezeSource=false;f.freezeTarget=false;}
  if(zeroArea){const f=source.objects.find(node=>node.data.fields.elementConfigId===199008313).data.fields;f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
  if(areaRadius!=null)source.objects.find(node=>node.data.fields.elementConfigId===199008312).data.fields.Radius=areaRadius;
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const misa=team?JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8')):null;
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),loadCharacterSource:id=>id===199008?source:misa});
  const actions=[createCnPlanningActionDraft({catalog,id:skillId===19900810?'H':'Q',characterId:199008,skillId,startMs:0})];
  if(team)actions.push(createCnPlanningSwitchDraft({catalog,id:'to-misa',actorCharacterId:199008,targetCharacterId:107002,startMs:8000}),
    createCnPlanningActionDraft({catalog,id:'early',characterId:107002,skillId:10700212,startMs:16000}),
    createCnPlanningActionDraft({catalog,id:'late',characterId:107002,skillId:10700212,startMs:43000}));
  return runtime({id:'maple-world-H',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:60000,teamSlots:[{characterId:199008},...(team?[{characterId:107002}]:[])],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100},
    actions}});
}
it('feeds real H own hitstop into the original shared clock rather than dropping its own events',async()=>{
  const actual=await run(),neutral=await run({noOwnFreeze:true});expect(actual.ok,actual.error).toBe(true);expect(neutral.ok,neutral.error).toBe(true);
  const freeze=actual.report.effects.freeze.filter(row=>row.elementId===199008121);
  writeFileSync('work/cn-team-switch/maple-world-H-clock-first-proof.json',JSON.stringify({actual:actual.report,neutral:neutral.report},null,2)+'\n');
  expect(freeze.length).toBeGreaterThan(0);expect(freeze.every(row=>row.kind==='actor'&&row.id==='actor-199008'&&row.injectionKind==='bullet-own')).toBe(true);
  expect(actual.report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_199008121')||row.sourceKey?.includes('ast_199008120'))).toBe(false);
  const a=actual.report.mainSkillLifecycles.find(row=>row.actionId==='H'),n=neutral.report.mainSkillLifecycles.find(row=>row.actionId==='H');
  expect(a.stoppedAtMs).toBeGreaterThan(n.stoppedAtMs);expect(actual.report.totals).toEqual(neutral.report.totals);
},90000);
it('keeps a Hero outside the declared cylinder from receiving its property',async()=>{
  const result=await run({skillId:19900813,areaRadius:1});expect(result.ok,result.error).toBe(true);
  const checks=result.report.effects.layers.filter(row=>row.kind==='native-area-check');expect(checks.length).toBeGreaterThan(0);
  expect(checks.every(row=>row.targetIds.length===0)).toBe(true);
  expect(result.report.effects.layers.filter(row=>row.elementId===199008313&&row.kind==='native-property-layer-injection'&&row.applied)).toEqual([]);
},90000);
it('runs actual Q area checks and preserves its independent property beyond the area lifetime',async()=>{
  const actual=await run({skillId:19900813}),neutral=await run({skillId:19900813,zeroArea:true});expect(actual.ok,actual.error).toBe(true);expect(neutral.ok,neutral.error).toBe(true);
  const report=actual.report,checks=report.effects.layers.filter(row=>row.kind==='native-area-check'),gains=report.effects.layers.filter(row=>row.elementId===199008313&&row.kind==='native-property-layer-injection'&&row.applied);
  const ends=report.effects.layers.filter(row=>row.kind==='native-element-expiry'&&[199008312,199008313].includes(row.elementId));
  writeFileSync('work/cn-team-switch/maple-world-Q-area-first-proof.json',JSON.stringify({checks,gains,ends,actual:report,neutral:neutral.report},null,2)+'\n');
  expect(checks.length).toBeGreaterThan(1);expect(gains).toHaveLength(checks.length);expect(gains.every(row=>row.valueRaw===100&&row.attributeId===229&&row.parentElementId===199008312)).toBe(true);
  const areaEnd=ends.find(row=>row.elementId===199008312),childEnd=ends.find(row=>row.elementId===199008313);expect(childEnd.timeMs).toBeGreaterThan(areaEnd.timeMs);
  expect(report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_199008312')||row.elementId===199008312)).toBe(false);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(neutral.report.totals.enemyHpDamage);
},90000);
it('queries actual in-field teammates and preserves WithoutDelete mastery after creator exit and area expiry',async()=>{
  const actual=await run({skillId:19900813,team:true}),neutral=await run({skillId:19900813,team:true,zeroArea:true});expect(actual.ok,actual.error).toBe(true);expect(neutral.ok,neutral.error).toBe(true);
  const report=actual.report,checks=report.effects.layers.filter(row=>row.kind==='native-area-check'),gains=report.effects.layers.filter(row=>row.elementId===199008313&&row.kind==='native-property-layer-injection'&&row.applied);
  const oldExit=report.playerSwitchExits.exits.find(row=>row.requestId==='to-misa').leftAtMs;
  const amount=(r,id)=>r.deltas.filter(row=>row.actionId===id&&row.trackKey==='enemyHpDamage').reduce((sum,row)=>sum+row.delta,0);
  writeFileSync('work/cn-team-switch/maple-world-Q-area-party-proof.json',JSON.stringify({checks,gains,oldExit,exits:report.playerSwitchExits,
    early:amount(report,'early'),zeroEarly:amount(neutral.report,'early'),late:amount(report,'late'),zeroLate:amount(neutral.report,'late'),actual:report,neutral:neutral.report},null,2)+'\n');
  expect(checks.filter(row=>row.timeMs<8000).every(row=>JSON.stringify(row.targetIds)===JSON.stringify(['actor-199008']))).toBe(true);
  expect(checks.some(row=>row.timeMs>8000&&row.timeMs<oldExit&&row.targetIds.includes('actor-199008')&&row.targetIds.includes('actor-107002'))).toBe(true);
  expect(checks.filter(row=>row.timeMs>oldExit).every(row=>JSON.stringify(row.targetIds)===JSON.stringify(['actor-107002']))).toBe(true);
  expect(gains.some(row=>row.targetEntityId==='actor-107002'&&row.actorId==='actor-199008')).toBe(true);
  expect(amount(report,'early')).toBeGreaterThan(amount(neutral.report,'early'));expect(amount(report,'late')).toBe(amount(neutral.report,'late'));
},90000);
