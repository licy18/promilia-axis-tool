import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function run(characterId,neutral=false,grade=0,neutralElementId=199001217,firstPassiveStartup=1){
  const raw=JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${characterId}.json`,'utf8'));
  if(neutral)for(const node of raw.objects)if(node.data.fields.elementConfigId===neutralElementId)
    for(const row of node.data.fields.changePeopertyConditionArrayDatas)row.fields.changeProperty.fields.functionParams[0]=0;
  const source=createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource]);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,observationMs:39000,teamSlots:[{characterId}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup,initialEnergy:100,grade},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId,skillId:characterId*100+12,startMs:0}),
      createCnPlanningActionDraft({catalog,id:'A',characterId,skillId:characterId*100+1,startMs:6000}),
      createCnPlanningActionDraft({catalog,id:'Q',characterId,skillId:characterId*100+13,startMs:10000})]},source));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it.each([199001,199002])('settles the real all-element target vulnerability for protagonist %i through the original HP formula',characterId=>{
  const actual=run(characterId),neutral=run(characterId,true);
  const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
  const hits=hp(actual),base=hp(neutral);
  expect(hits.map(row=>row.hitKey)).toEqual(base.map(row=>row.hitKey));
  expect(hits[0].delta).toBe(base[0].delta);
  expect(hits[1].delta).toBeGreaterThan(base[1].delta);
  expect(hits.some((row,i)=>row.delta>base[i].delta)).toBe(true);
  const applications=actual.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===199001217);
  expect(applications.length).toBeGreaterThan(0);expect(applications[0].timeMs).toBe(280);
  expect(applications[0].properties.filter(row=>!row.ignored).map(row=>row.attributeId)).toEqual(Array.from({length:10},(_,i)=>61+i));
  expect(actual.unhandled.targetEffects.filter(row=>row.elementId===199001217)).toEqual([]);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync(`work/cn-team-switch/protagonist-target-property-${characterId}.json`,JSON.stringify({characterId,
    totals:actual.totals,neutralTotals:neutral.totals,applications,firstHits:hits.slice(0,3),neutralFirstHits:base.slice(0,3),
    wholeCharacterAccepted:false},null,2)+'\n');
},30000);

it.each([[199001,0,199001217,-2000],[199002,0,199001217,-2000],[199001,6,199001267,-3000],[199002,6,199001267,-3000]])
('uses the actual E vulnerability of protagonist %i at grade %i without adding a second passive-marker gate',(characterId,grade,elementId,amount)=>{
 const on=run(characterId,false,grade),off=run(characterId,false,grade,elementId,0);
 const applied=r=>r.effects.targetElements.filter(e=>e.kind==='target-property-apply'&&e.elementId===elementId);
 expect(on.passiveStartup.some(e=>e.skillId===characterId*100+61&&e.admitted)).toBe(true);expect(off.passiveStartup).toEqual([]);
 expect(applied(on)).toEqual(applied(off));expect(applied(on).length).toBeGreaterThan(0);
 expect(applied(on)[0].properties.filter(e=>!e.ignored).map(e=>[e.attributeId,e.valueRaw])).toEqual(
  Array.from({length:10},(_,i)=>[61+i,amount]));
 expect(on.deltas).toEqual(off.deltas);expect(on.pendingDamageActions).toEqual([]);
},30000);

it('applies and reports the real second-chord actor array through the same property compiler',()=>{
  const actual=run(199001,false,2),neutral=run(199001,true,2,199001266);
  const rows=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===199001266&&row.applied);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows[0].properties.filter(row=>!row.ignored).map(row=>row.attributeId)).toEqual(Array.from({length:10},(_,i)=>51+i));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  expect(parseCnHeadlessReport(JSON.stringify(actual))?.totals).toEqual(actual.totals);
  expect(actual.wholeCharacterAccepted).toBe(false);
},30000);

it.each([199001,199002])('settles protagonist %i six-chord E vulnerability without applying its nonzero None default',characterId=>{
  const actual=run(characterId,false,6),neutral=run(characterId,true,6,199001267);
  // A loaded generic property source is not an acquired effect.
  expect(actual.effects.layers.some(row=>row.elementId===452&&row.applied)).toBe(false);
  const targetRows=actual.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===199001267);
  expect(targetRows.length).toBeGreaterThan(0);
  expect(targetRows[0].properties[0]).toMatchObject({attributeId:0,valueRaw:-3000,ignored:true,reason:'native-none-property-unregistered'});
  expect(targetRows[0].properties.filter(row=>!row.ignored).map(row=>[row.attributeId,row.valueRaw])).toEqual(
    Array.from({length:10},(_,i)=>[61+i,-3000]));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  const hits=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'),base=neutral.deltas.filter(row=>row.trackKey==='enemyHpDamage');
  expect(hits.map(row=>row.hitKey)).toEqual(base.map(row=>row.hitKey));
  expect(hits[0].delta).toBe(base[0].delta);expect(hits.some((row,i)=>row.delta>base[i].delta)).toBe(true);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  expect(parseCnHeadlessReport(JSON.stringify(actual))?.totals).toEqual(actual.totals);
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync(`work/cn-team-switch/protagonist-six-none-${characterId}.json`,JSON.stringify({characterId,
    totals:actual.totals,neutralTotals:neutral.totals,targetRows,unacquiredGeneric452:false,wholeCharacterAccepted:false},null,2)+'\n');
},30000);

it('settles the fourth-chord target properties from Falan Q and the departing Maple through the same real team axis',()=>{
  const falan=111001,maple=199008,aeniss=112002,roster=[falan,maple,aeniss],general=111001567,light=199008407;
  const cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[cast('falan-q',falan,13,0),swap('to-maple',falan,maple,7000),cast('maple-a',maple,1,8000),
    swap('maple-exit',maple,aeniss,10000),cast('light-both',aeniss,1,13000),swap('to-falan',aeniss,falan,16000),
    cast('wind-both',falan,1,20000),swap('back-to-light',falan,aeniss,30000),cast('light-only',aeniss,1,32000),
    cast('after-both',aeniss,1,39500)];
  const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,maxHp:10000000,targetToughness:100000};
  const raw=roster.map(id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')));
  const run=(grade,zero=[])=>{
    const sources=raw.map((source,index)=>{
      if(!zero.includes([general,light][index]))return source;
      const copy=structuredClone(source);
      for(const node of [...copy.objects,...copy.gradeSource.objects])if(zero.includes(node.data.fields.elementConfigId)){
        node.data.fields.functionParams[0]=0;
        node.data.fields.formulaParams.fields.formulaParamValues[0]=0;
      }
      return copy;
    }).map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,
      s.roster,s.summonSource,s.gradeSource,s.runtimeElementDependencies,s.actionPresentations]));
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:46000,initialActorId:`actor-${falan}`,
      teamSlots:roster.map(characterId=>({characterId})),baseline:base,
      baselinesByCharacter:{[falan]:{...base,grade,initialEnergy:100},[maple]:{...base,grade,initialEnergy:30},[aeniss]:{...base,grade:0,initialEnergy:30}},actions},sources));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  const report=run(4),old=run(3),neutralGeneral=run(4,[general]),neutralLight=run(4,[light]);
  const properties=(r,id)=>r.effects.targetElements.filter(e=>e.elementId===id&&e.kind==='target-property-apply');
  const relevant=r=>r.effects.targetElements.filter(e=>[general,light].includes(e.elementId));
  const hp=(r,id)=>r.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);
  const hpKeys=['falan-q','maple-a','light-both','wind-both','light-only','after-both'];
  if(process.env.PROMILIA_CAPTURE_CHORD_VULNERABILITY==='1')writeFileSync('work/cn-team-switch/team-chord-target-property-proof.json',JSON.stringify({
    actions,hpKeys,variants:[report,old,neutralGeneral,neutralLight].map(r=>({hp:hpKeys.map(id=>hp(r,id)),target:relevant(r),
      pending:r.pendingDamageActions,unhandled:r.unhandled.targetEffects.filter(e=>[general,light].includes(e.elementId))})),
    requests:report.teamSwitches.requests,releases:report.teamSwitches.releases,exits:report.playerSwitchExits.exits,
    hits:report.deltas.filter(e=>hpKeys.includes(e.actionId)&&e.trackKey==='enemyHpDamage')
  },null,2)+'\n');
  expect(report.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  expect(properties(report,general)[0]).toMatchObject({actorId:'actor-111001',actionId:'falan-q',attributeId:22,valueRaw:-1500});
  expect(properties(report,light)[0]).toMatchObject({actorId:'actor-199008',attributeId:69,valueRaw:-1200});
  const exit=report.playerSwitchExits.exits.find(e=>e.requestId==='maple-exit'),release=report.teamSwitches.releases.find(e=>e.skillId===19900822);
  expect(release).toMatchObject({switchActionId:'maple-exit',triggered:true,triggerPhase:'on-exit',actorId:'actor-199008'});
  expect(properties(report,light).some(e=>e.timeMs>exit.leftAtMs&&e.actionId===release.actionId&&e.actorId===release.actorId)).toBe(true);
  for(const id of [general,light]){
    const entries=properties(report,id);
    expect(entries.length).toBeGreaterThan(1);
    expect(entries[0].before).toBe(0);
    expect(entries.every(e=>e.after===1&&e.lifetime.sourceDurationMs===24000)).toBe(true);
    expect(relevant(report).find(e=>e.elementId===id&&e.reason==='source-lifetime')?.timeMs).toBe(entries.at(-1).lifetime.expiresAtMs);
  }
  const firstQ=r=>r.deltas.find(e=>e.actionId==='falan-q'&&e.trackKey==='enemyHpDamage');
  expect(firstQ(report).timeMs).toBe(properties(report,general)[0].timeMs);
  expect(firstQ(report).delta).toBeGreaterThan(firstQ(neutralGeneral).delta);
  for(const id of [general,light])expect(properties(old,id)).toEqual([]);
  for(const r of [report,neutralGeneral,neutralLight,old]){
    expect(r.pendingDamageActions).toEqual([]);
    expect(r.unhandled.targetEffects.filter(e=>[general,light].includes(e.elementId))).toEqual([]);
  }
  for(const r of [neutralGeneral,neutralLight]){
    expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(report.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
    expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.hitKey)).toEqual(report.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.hitKey));
  }
  expect(hp(report,'light-both')).toBeGreaterThan(hp(neutralGeneral,'light-both'));
  expect(hp(report,'light-both')).toBeGreaterThan(hp(neutralLight,'light-both'));
  expect(hp(report,'wind-both')).toBeGreaterThan(hp(neutralGeneral,'wind-both'));
  expect(hp(report,'wind-both')).toBe(hp(neutralLight,'wind-both'));
  expect(hp(report,'light-only')).toBeGreaterThan(hp(neutralLight,'light-only'));
  expect(hp(report,'light-only')).toBe(hp(neutralGeneral,'light-only'));
  expect(hp(report,'after-both')).toBeGreaterThan(0);
  for(const r of [neutralGeneral,neutralLight])expect(hp(report,'after-both')).toBe(hp(r,'after-both'));
},120000);
