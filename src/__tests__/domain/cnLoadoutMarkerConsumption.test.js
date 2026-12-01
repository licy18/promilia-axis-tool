import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects');
const han=101003,miti=108003,ruby=103002;
const sources=[han,miti,ruby].map(id=>createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceId,soulessenceGrade=4)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,slot,startMs)=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  ...(slot===1?{normalInputMode:'tap'}:{})});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const life=(r,entry)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===entry);
const applied=(r,entry)=>life(r,entry).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)&&e.modifiers?.length);
const procs=(r,entry,phase)=>r.effects.equipment.filter(e=>e.skillEntryId===entry&&e.nativeMarkerEvent?.phase===phase);
const dispels=(r,id)=>r.effects.layers.filter(e=>e.kind==='native-counter-dispel'&&e.elementId===id);
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
function run({team,actions,soul,zeroEntry}){
  const current=zeroEntry?structuredClone(effects):effects;
  if(zeroEntry)for(const p of current.gradeSkills.filter(p=>p.skillEntryId===zeroEntry))for(const o of p.overrides)
    o.valueParam=o.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
  const options={planning,observationMs:49000,baseline:base,teamSlots:team.map(characterId=>({characterId})),
    baselinesByCharacter:{[han]:gear(soul),[miti]:base,[ruby]:base},actions};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources,{...attributes,effects:current}));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const report=createCnResultReport(result,'marker-consumption-test');
  expect(report.pendingDamageActions).toEqual([]);
  return {report,result};
}

it('uses the actual on-field acquisitions, passes the same captured count to every hero before dispelling, and changes the mastery input',()=>{
  const options={team:[han,miti,ruby],soul:10241,actions:[skill('HE',han,12,0),swap('to-miti',han,miti,5400),
    skill('MQ',miti,13,7200),swap('to-han',miti,han,14500),skill('HQ',han,13,18000),
    swap('to-ruby',han,ruby,29000),skill('RQ',ruby,13,33000)]};
  const actual=run(options),zero=run({...options,zeroEntry:1901090}),r=actual.report;
  const get=procs(r,1901090,'after-get-stack');
  expect(get.filter(e=>e.timeMs<18000).map(e=>[e.timeMs,e.passed])).toEqual([
    [1060,true],[1180,true],[6360,true],[9720,false],[9720,false],[15120,true],[15120,true]]);
  expect(get.find(e=>e.timeMs===6360).nativeMarkerEvent.acquired).toMatchObject({holderInField:true,holderOnField:false,holderAlive:true});
  expect(get.find(e=>e.timeMs===9720).nativeMarkerEvent.acquired).toMatchObject({holderInField:false});
  const changes=applied(r,1901090).filter(e=>e.actionId==='HQ');
  expect(changes.map(e=>e.targetId).sort()).toEqual(['actor-101003','actor-103002','actor-108003']);
  const removed=dispels(r,19010905).find(e=>e.actionId==='HQ');
  expect(removed).toMatchObject({timeMs:18000,elementIds:[19010902],layerPolicy:'all-layers'});
  for(const change of changes){
    expect(change).toMatchObject({timeMs:18000,sourceIdentity:{overrideRowIds:[200520],nativeMarkerEvent:{phase:'before-skill-consume-stack'}},
      modifiers:[expect.objectContaining({attributeId:231,valueRaw:3000})]});
    expect(compareSourceSequencePaths(change.sourceSequencePath,removed.sourceSequencePath)).toBeLessThan(0);
  }
  const markHit=r.effects.commonMarkHits.find(h=>h.actionId==='RQ');
  expect(markHit?.hitKey).toBeTruthy();
  const read=x=>x.result.trace.cnCombat.threeValue.snapshots.find(s=>s.hitKey===markHit.hitKey&&s.trackKey==='enemyHpDamage')
    ?.runtimeCalculatorInvocation.output.calculationTrace.find(t=>t.name==='native-mastery-critical-property')?.value;
  expect(read(actual)-read(zero)).toBeCloseTo(0.3,4);
},90000);

it('uses the fourth marker acquisition from the actual stop, clears the four markers before damage buff, and clears the buff at actual departure',()=>{
  const options={team:[han,miti],soul:10221,actions:[skill('HA',han,1,0),skill('HH',han,10,1600),skill('HE',han,12,6500),
    skill('HQ',han,13,16000),skill('HA-late',han,1,28000),swap('out',han,miti,33800)]};
  const actual=run(options),zero=run({...options,zeroEntry:1901130}),r=actual.report;
  const stops=procs(r,1901130,'after-skill-marker').filter(e=>e.passed&&['HA','HH','HE','HQ'].includes(e.actionId));
  expect(stops.map(e=>e.actionId)).toEqual(['HA','HH','HE','HQ']);
  const grant=applied(r,1901130);
  expect(grant).toHaveLength(1);
  expect(grant[0]).toMatchObject({timeMs:stops.at(-1).timeMs,actionId:'HQ',targetId:'actor-101003',
    sourceIdentity:{overrideRowIds:[200540],nativeMarkerEvent:{phase:'after-get-consume-markers',eventType:10,acquired:{elementId:19011308}}},
    modifiers:[expect.objectContaining({attributeId:21,valueRaw:2400})]});
  const clear=dispels(r,19011310);
  expect(clear).toHaveLength(1);
  expect(clear[0]).toMatchObject({timeMs:grant[0].timeMs,elementIds:[19011305,19011306,19011307,19011308]});
  expect(compareSourceSequencePaths(clear[0].sourceSequencePath,grant[0].sourceSequencePath)).toBeLessThan(0);
  expect(hp(r,'HA-late')).toBeGreaterThan(hp(zero.report,'HA-late'));
  expect(hp(r,'HE')).toBe(hp(zero.report,'HE'));
  const exit=r.playerSwitchExits.exits.find(e=>e.actorId==='actor-101003'),end=life(r,1901130).at(-1);
  expect(end).toMatchObject({type:'EFFECT_REMOVED',sourceIdentity:{clearTrigger:'source-hero-field-exit'}});
  expect(end.timeMs).toBeGreaterThanOrEqual(exit.leftAtMs);expect(end.timeMs).toBeLessThanOrEqual(exit.leftAtMs+20);
},90000);

it('does not consume or grant the arrow property if one actual skill type has not stopped',()=>{
  const {report}=run({team:[han,miti],soul:10221,actions:[skill('HA',han,1,0),skill('HE',han,12,6500),skill('HQ',han,13,16000)]});
  expect(procs(report,1901130,'after-skill-marker').filter(e=>e.passed).map(e=>e.actionId)).toEqual(['HA','HE','HQ']);
  expect(applied(report,1901130)).toEqual([]);
  expect(dispels(report,19011310)).toEqual([]);
},90000);
