import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import terara from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:1,firstPassiveStartup:1,initialEnergy:100};
const draft=(id,hero,skill,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:hero,skillId:skill,startMs});
const immutable=s=>createImmutableRuntimeSource(s,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const run=input=>createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
const gains=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===108001273&&e.applied);
it('applies the actual grade-one ATK property at the first update and leaves repeated Block attempts on the original instance',()=>{
  const options={planning,teamSlots:[{characterId:108001}],baseline:base,actions:[draft('terara-E',108001,10800112,0)]};
  const neutral=structuredClone(terara);
  for(const o of [...neutral.objects,...neutral.gradeSource.objects])if(o.data.fields.elementConfigId===108001273){
    o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;}
  const report=run(applyCnBossReleaseScope(createCnCharacterPlanningInput(options,terara))),zero=run(applyCnBossReleaseScope(createCnCharacterPlanningInput(options,neutral)));
  expect(gains(report)).toHaveLength(1);expect(gains(report)[0]).toMatchObject({timeMs:20,attributeId:1,combineType:5});
  expect(gains(report)[0].valueRaw).toBeGreaterThan(1190);expect(gains(report)[0].valueRaw).toBeLessThanOrEqual(1200);
  expect(report.effects.layers.some(e=>e.elementId===108001273&&e.blocked)).toBe(true);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(zero.totals.enemyHpDamage);
  expect(report.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);expect(report.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
  expect(report.pendingDamageActions).toEqual([]);expect(report.passiveStartup.some(e=>e.skillId===10800162)).toBe(false);
  writeFileSync('work/cn-team-switch/terara-atk-time-proof.json',JSON.stringify({gains:gains(report),actualTotals:report.totals,neutralTotals:zero.totals,
    timers:report.effects.layers.filter(e=>e.kind==='native-owner-time-trigger'),wholeCharacterAccepted:false},null,2)+'\n');
},30000);
it('reads real canonical healing afterApply snapshots when Misa heals the foreground Terara across 80 percent',()=>{
  const options={planning,initialActorId:'actor-107002',teamSlots:[{characterId:108001},{characterId:107002}],baseline:{...base,grade:0},
    baselinesByCharacter:{108001:base,107002:{...base,grade:0}},actions:[...[0,240,1800].map((at,i)=>draft(`misa-A${i}`,107002,10700201,at)),
      createCnPlanningSwitchDraft({catalog,id:'to-terara',actorCharacterId:107002,targetCharacterId:108001,startMs:2500})]};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[immutable(terara),immutable(misa)]));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),compiled=core.compile(input);
  const actor=compiled.scenario.actors.find(a=>a.id==='actor-108001'),maxHp=actor.cnCultivationAttributes.attributes.find(a=>a.id===5).effectiveValue;
  input.cnCombatContract.actorHpBaselines={...(input.cnCombatContract.actorHpBaselines??{}),[actor.id]:{initialHp:maxHp*0.79,maxHp,source:'unit-explicit-injured-start'}};
  const report=run(input),heals=report.effects.actorHealing.filter(e=>e.actorId===actor.id);
  writeFileSync('work/cn-team-switch/terara-hp-first-observation.json',JSON.stringify({maxHp,baseline:input.cnCombatContract.actorHpBaselines,
    heals,items:report.recoveryItems,ticks:report.effects.layers.filter(e=>e.kind==='native-owner-time-trigger'),gains:gains(report)},null,2)+'\n');
  const crossing=heals.find(e=>e.beforeHp/maxHp<0.8&&e.afterHp/maxHp>0.8);expect(crossing).toBeDefined();
  const applied=gains(report);expect(applied).toHaveLength(1);expect(applied[0].timeMs).toBeGreaterThan(crossing.timeMs);
  const ticks=report.effects.layers.filter(e=>e.kind==='native-owner-time-trigger'&&e.elementId===108001274);
  expect(ticks.find(e=>e.timeMs===20)).toMatchObject({passed:false,hp:maxHp*0.79});
  expect(ticks.find(e=>e.timeMs===applied[0].timeMs)?.hp).toBeGreaterThan(maxHp*0.8);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/terara-misa-live-hp-proof.json',JSON.stringify({maxHp,initialHp:maxHp*0.79,crossing,heals,gains:applied,ticks,
    wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('keeps the threshold against the actual source MAXHP baseline instead of assuming full health',()=>{
  const rows=[];
  for(const ratio of [0.7999,0.8,0.8001]){
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108001}],
      baseline:base,actions:[draft('terara-E',108001,10800112,0)]},terara));
    const compiled=createCanonicalHeadlessCombatCore({gameData:input.gameData}).compile(input);
    const maxHp=compiled.scenario.actors[0].cnCultivationAttributes.attributes.find(a=>a.id===5).effectiveValue,initialHp=maxHp*ratio;
    input.cnCombatContract.actorHpBaselines={'actor-108001':{initialHp,maxHp,source:'unit-explicit-hp-threshold'}};
    const report=run(input);rows.push({initialHp,gains:gains(report)});
  }
  expect(rows.map(r=>r.gains.length)).toEqual([0,0,1]);expect(rows[2].gains[0].timeMs).toBe(20);
},30000);
it('derives the real heavy from its timed source condition and applies chord4 SP and penetration only at their native hit positions',async()=>{
  const options={planning,observationMs:40000,teamSlots:[{characterId:108001}],baseline:{...base,grade:4,targetDefense:1000},
    actions:[draft('terara-Q',108001,10800113,0),draft('terara-H',108001,10800110,5360),draft('terara-E',108001,10800112,10940)]};
  const compute=async zero=>{
    const raw=structuredClone(terara);
    for(const o of [...raw.objects,...raw.gradeSource.objects])if(zero.includes(o.data.fields.elementConfigId)){
      o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;}
    const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>immutable(raw)});
    for(const resultMode of ['timeline','full']){const r=await runtime({kind:'cn-planning',bossScope:true,resultMode,options});if(!r.ok)throw new Error(r.error);if(resultMode==='full')return r.report;}
  };
  const actual=await compute([]),noSp=await compute([108001286]),noPen=await compute([108001285]);
  const derived=actual.triggeredSkillGroups.find(g=>g.actionId==='terara-H');expect(derived.sourceActionIds).toHaveLength(2);
  const follow=actual.actions.find(a=>a.id===derived.finalActionId);expect(follow).toMatchObject({skillId:10800110,startMs:5380});
  expect(actual.mainSkillLifecycles.find(l=>l.actionId===follow.id).formIndex).toBe(1);
  const sp=actual.effects.ownSpRecovery.filter(e=>e.elementId===108001286);
  expect(sp).toHaveLength(12);expect(sp.every(e=>e.amount===1&&e.delta===1)).toBe(true);
  expect(actual.totals.selfEnergyChange-noSp.totals.selfEnergyChange).toBe(12);expect(actual.totals.enemyHpDamage).toBe(noSp.totals.enemyHpDamage);
  const p1=actual.effects.ownSpRecovery.filter(e=>e.elementId===108001216);expect(p1.map(e=>[e.timeMs,e.amount,e.delta])).toEqual([[1600,3,3],[12100,3,3]]);
  expect(actual.effects.layers.filter(e=>e.elementId===108001213&&e.kind==='native-property-layer-injection').map(e=>[e.timeMs,e.valueRaw])).toEqual([[1600,3000],[12100,3000]]);
  const triggers=actual.effects.layers.filter(e=>e.elementId===108001288&&e.passed===true);
  expect(triggers.map(e=>e.timeMs)).toEqual([8320,8380,8440]);
  const hit=(r,key)=>r.deltas.find(d=>d.hitKey===key&&d.trackKey==='enemyHpDamage').delta;
  expect(triggers.map(e=>hit(actual,e.causedByHitKey))).toEqual([53,60,60]);
  expect(triggers.map(e=>hit(noPen,e.causedByHitKey))).toEqual([53,53,53]);
  const eHp=r=>r.deltas.filter(d=>d.actionId==='terara-E'&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
  expect([eHp(actual),eHp(noPen)]).toEqual([396,351]);
  expect(actual.effects.layers.find(e=>e.elementId===108001285&&e.kind==='native-element-expiry')).toMatchObject({timeMs:32440});
  expect(actual.effects.layers.find(e=>e.elementId===108001204)).toMatchObject({timeMs:5680,removedLayers:1});
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.buffChildren).toEqual([]);
  expect(actual.unhandled.actionEffects.filter(e=>e.elementId)).toEqual([]);
  expect(actual.actionCompletions.every(a=>a.missingHitKeys?.length===0)).toBe(true);
  writeFileSync('work/cn-team-switch/terara-special-heavy-proof.json',JSON.stringify({actions:options.actions,derived,sp,p1,
    penetrationHits:triggers.map(e=>({at:e.timeMs,key:e.causedByHitKey,actual:hit(actual,e.causedByHitKey),noPen:hit(noPen,e.causedByHitKey)})),
    actualTotals:actual.totals,noSpTotals:noSp.totals,noPenTotals:noPen.totals,followingE:[eHp(actual),eHp(noPen)],completions:actual.actionCompletions,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('does not force the heavy follow-up when its actual timed marker condition is absent',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>immutable(terara)});
  const r=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,teamSlots:[{characterId:108001}],
    baseline:{...base,grade:4},actions:[draft('ordinary-H',108001,10800110,0)]}});
  expect(r.ok).toBe(true);expect(r.report.actions).toHaveLength(1);
  expect(r.report.effects.layers.find(e=>e.kind==='native-time-skill-cast'&&e.elementId===108001190)).toMatchObject({timeMs:20,passed:false});
  expect(r.report.effects.ownSpRecovery.filter(e=>e.elementId===108001286)).toEqual([]);
},30000);

const teraraActor='actor-108001',misaActor='actor-107002';
const chordSp=108001286,chordPen=108001285;
function teamHeavy({grade=4,cut=false,zero=[],switchAt=cut?6600:11000}={}){
  const owner=108001,other=107002,raw=structuredClone(terara);
  for(const o of [...raw.objects,...raw.gradeSource.objects])if(zero.includes(o.data.fields.elementConfigId)){
    o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;
  }
  const baseline={...base,grade,targetDefense:1000,maxHp:10000000,targetToughness:100000,ordinaryCritical:0};
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>
    createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[draft('terara-Q',owner,10800113,0),draft('terara-H',owner,10800110,5360),
    swap('to-misa',owner,other,switchAt),draft('misa-E',other,10700212,cut?8100:12000),
    swap('back',other,owner,cut?15000:19000),draft('returned-E',owner,10800112,cut?20000:24000),
    ...(cut?[]:[{...draft('expired-A',owner,10800101,39000),normalInputMode:'tap'}])];
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:46000,
    teamSlots:[{characterId:owner},{characterId:other}],baseline,
    baselinesByCharacter:{[owner]:baseline,[other]:{...baseline,grade:0,initialEnergy:30}},actions},
  [immutable(raw),immutable(misa)]));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const report=createCnResultReport(result);
  const held=(actorId,timeMs)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true})
    .filter(e=>e.effectId.includes('ast_108001285.asset'));
  return {report,held,actions};
}
const captureTeamHeavy=(label,proof)=>{
  if(process.env.PROMILIA_CAPTURE_TERARA_TEAM==='1')
    writeFileSync(`work/cn-team-switch/terara-chord4-${label}-proof.json`,JSON.stringify(proof,null,2)+'\n');
};
const reportSp=report=>report.effects.ownSpRecovery.filter(e=>e.elementId===chordSp&&e.admitted);
const reportPen=report=>report.effects.layers.filter(e=>e.elementId===chordPen&&e.kind==='native-property-layer-injection'&&e.applied);
const hpRows=(report,actionId)=>report.deltas.filter(e=>e.trackKey==='enemyHpDamage'&&(actionId==null||e.actionId===actionId));

it('settles only the pre-switch grade-four heavy SP hits on Terara and does not create a finisher',()=>{
  const {report,actions}=teamHeavy({cut:true}),{report:zero}=teamHeavy({cut:true,zero:[chordSp]}),
    {report:below}=teamHeavy({cut:true,grade:3});
  const life=report.mainSkillLifecycles.find(e=>e.controlId===10800110&&e.formIndex===1);
  const sp=reportSp(report);
  captureTeamHeavy('cut',{actions,life,sp,belowSp:reportSp(below),zeroSp:reportSp(zero),switches:report.teamSwitches.requests,
    exits:report.playerSwitchExits.exits,pen:reportPen(report),heavyHp:hpRows(report,life?.actionId),
    allyHp:hpRows(report,'misa-E'),returnHp:hpRows(report,'returned-E'),totals:[report.totals,zero.totals,below.totals],pending:report.pendingDamageActions});
  expect(report.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  expect(life).toMatchObject({startedAtMs:5380,stoppedAtMs:6600,termination:'source-player-switch-stop'});
  expect(sp.map(e=>[e.timeMs,e.actorId,e.amount,e.delta])).toEqual(
    [5700,5880,6020,6180,6320,6480].map(timeMs=>[timeMs,teraraActor,1,1]));
  expect(sp.every(e=>e.actionId===life.actionId)).toBe(true);
  expect(hpRows(report,life.actionId).every(e=>e.timeMs<6600)).toBe(true);
  expect(reportSp(below)).toEqual([]);expect(reportSp(zero).every(e=>e.delta===0)).toBe(true);
  expect(report.totals.selfEnergyChange-zero.totals.selfEnergyChange).toBeCloseTo(6,8);
  expect(report.deltas.filter(e=>e.trackKey!=='selfEnergyChange')).toEqual(zero.deltas.filter(e=>e.trackKey!=='selfEnergyChange'));
  expect(reportPen(report)).toEqual([]);
  for(const id of ['misa-E','returned-E'])expect(hpRows(report,id).some(e=>e.delta>0)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
},90000);


it('keeps the real grade-four finishing penetration on Terara through a round trip, then expires it',()=>{
  const {report,held,actions}=teamHeavy(),{report:zero}=teamHeavy({zero:[chordPen]}),
    {report:below}=teamHeavy({grade:3});
  const gains=reportPen(report),expiry=report.effects.layers.find(e=>e.elementId===chordPen&&e.kind==='native-element-expiry'),
    own=held(teraraActor,13000),ally=held(misaActor,13000);
  const total=(r,id)=>hpRows(r,id).reduce((sum,e)=>sum+e.delta,0);
  captureTeamHeavy('roundtrip',{actions,gains,expiry,own,ally,sp:reportSp(report),belowPen:reportPen(below),
    switches:report.teamSwitches.requests,exits:report.playerSwitchExits.exits,
    hp:[report,zero,below].map(r=>['misa-E','returned-E','expired-A'].map(id=>[id,total(r,id)])),pending:report.pendingDamageActions});
  expect(report.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  expect(reportSp(report)).toHaveLength(12);expect(reportSp(report).every(e=>e.actorId===teraraActor&&e.delta===1)).toBe(true);
  expect(gains.length).toBeGreaterThan(0);expect(gains.every(e=>e.actorId===teraraActor&&e.attributeId===29&&e.valueRaw===2000)).toBe(true);
  expect(reportPen(below)).toEqual([]);expect(report.effects.targetElements.some(e=>e.elementId===chordPen)).toBe(false);
  expect(own).toHaveLength(1);expect(ally).toEqual([]);
  expect(held(teraraActor,24000)).toHaveLength(1);expect(held(teraraActor,39000)).toEqual([]);
  expect(expiry.timeMs).toBeGreaterThan(24000);expect(expiry.timeMs).toBeLessThan(39000);
  expect(total(report,'returned-E')).toBeGreaterThan(total(zero,'returned-E'));
  for(const id of ['misa-E','expired-A']){
    expect(total(report,id)).toBeGreaterThan(0);expect(hpRows(report,id)).toEqual(hpRows(zero,id));
  }
  expect(report.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
  expect(report.pendingDamageActions).toEqual([]);
},90000);
