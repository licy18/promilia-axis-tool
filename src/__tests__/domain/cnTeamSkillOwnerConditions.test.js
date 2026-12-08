import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import nono from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import loadoutCatalog from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const H=101003,N=199003,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const sources=[nono,han].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,
  r.sourceTables,r.roster,r.gradeSource,r.summonSource,r.runtimeElementDependencies]));
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100,
  targetToughness:100000,maxHp:100000000,nativeLoadout:0,nativeEquipment:[],soulessenceId:null};
const wearer=(soulessenceId,soulessenceGrade=0)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,soulessenceLevel:50,soulessenceRank:2});
const action=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs});
const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
function dataWithoutNativeRoots(entry){
  return {...effects,gradeSkills:effects.gradeSkills.map(p=>{
    if(p.skillEntryId!==entry)return p;
    const copy={...p};delete copy.nativeSkillProperties;return copy;
  })};
}
function zeroLeaf(entry,element){
  return {...effects,gradeSkills:effects.gradeSkills.map(p=>p.skillEntryId===entry?{...p,overrides:p.overrides.map(row=>
    row.elementId===element?{...row,valueParam:row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0')}:row)}:p)};
}
function run(actions,baselinesByCharacter,observationMs,profile=effects){
  const options={planning,baseline:base,baselinesByCharacter,teamSlots:[{characterId:N},{characterId:H}],
    initialActorId:`actor-${N}`,observationMs,actions};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources,{...loadoutCatalog,effects:profile},null));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const report=createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  return report;
}
const check=(report,entry,id)=>report.effects.equipment.find(e=>e.skillId===entry&&e.actionId===id&&e.ownerElementChecks?.length);
const life=(report,element)=>report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===element||
  e.effectId?.includes(`ast_${element}.asset`));
const track=(r,keys)=>r.deltas.filter(d=>keys.includes(d.trackKey)).map(d=>[d.actionId,d.hitKey,d.timeMs,d.trackKey,d.delta]);
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
const save=(name,value)=>{if(process.env.PROMILIA_CAPTURE_TEAM_OWNER_FORMULA==='1')
  writeFileSync(`work/cn-team-switch/team-owner-formula-${name}-proof.json`,JSON.stringify(value,null,2)+'\n');};

it('reads the wearing hero’s actual earth at stop, rejects after consumption, and preserves the old per-hit settlement',()=>{
  const entry=1900530,element=19005303,loadouts={[H]:wearer(10011),[N]:base},actions=[
    action('Nono-E1',N,12,0),action('Nono-E2',N,12,20000),swap('to-owner',N,H,26000),
    action('owner-E',H,12,30000),action('wrong-tag',H,1,34000),swap('to-Nono',H,N,36000),action('consume',N,13,40000),
    swap('return-owner',N,H,48000),action('owner-E-empty',H,12,56000),
  ];
  const actual=run(actions,loadouts,63000),reference=run(actions,loadouts,63000,dataWithoutNativeRoots(entry)),zero=run(actions,loadouts,63000,zeroLeaf(entry,element));
  const read=check(actual,entry,'owner-E'),after=check(actual,entry,'owner-E-empty'),stop=actual.mainSkillLifecycles.find(l=>l.actionId==='owner-E');
  expect(read).toMatchObject({timeMs:stop.stoppedAtMs,eventType:6,passed:true,nativeAfterSkillEffectsEventId:expect.any(String),
    ownerElementChecks:[{elementId:650,element:'earth',ownerActorId:`actor-${H}`,count:2,conditionFormula:1007,formulaValue:10000,passed:true}]});
  expect(read.sourceSequencePath.slice(0,stop.stopSourceSequencePath.length)).toEqual(stop.stopSourceSequencePath);
  expect(after).toMatchObject({passed:false,ownerElementChecks:[{elementId:650,count:0,formulaValue:0,passed:false}]});
  expect(actual.effects.equipment.find(e=>e.skillId===entry&&e.actionId==='wrong-tag')).toMatchObject({passed:false,reason:'condition'});
  expect(check(actual,entry,'wrong-tag')).toBeUndefined();
  const applications=life(actual,element).filter(e=>e.type==='EFFECT_APPLIED');
  expect(applications.map(e=>e.targetId).sort()).toEqual([`actor-${H}`,`actor-${N}`]);
  const events=r=>life(r,element).map(e=>[e.type,e.timeMs,e.targetId]);
  expect(events(actual)).toEqual(events(reference));
  const keys=['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'],others=keys.slice(1);
  expect(track(actual,keys)).toEqual(track(reference,keys));
  expect(track(actual,others)).toEqual(track(zero,others));
  expect(hp(actual,'consume')).toBeGreaterThan(hp(zero,'consume'));
  save('earth',{read,after,events:events(actual),actual:actual.totals,zero:zero.totals,consumption:actual.effects.commonMarks.filter(e=>e.kind==='consume')});
},150000);

it('does not invent a second earth layer on a real one-mark stop',()=>{
  const entry=1900530,report=run([action('one',N,12,0),swap('to-owner',N,H,6000),action('owner-E',H,12,10000)],
    {[H]:wearer(10011),[N]:base},18000);
  expect(check(report,entry,'owner-E')).toMatchObject({eventType:6,passed:false,ownerElementChecks:[{elementId:650,count:1,passed:false}]});
  expect(life(report,19005303)).toEqual([]);
},60000);

it('checks the incoming wearer’s copied buff at real skill start, using their own rank for the resulting team property',()=>{
  const entry=1901280,element=19012804,loadouts={[N]:wearer(10252),[H]:wearer(10252,4)};
  const actions=[action('Nono-E',N,12,0),swap('to-Han',N,H,6000),action('Han-Q',H,13,9000),
    action('Han-A-after-wall',H,1,16000)];
  const actual=run(actions,loadouts,33000),legacy=run(actions,loadouts,33000,dataWithoutNativeRoots(entry)),zero=run(actions,loadouts,33000,zeroLeaf(entry,element));
  const read=check(actual,entry,'Han-Q'),started=actual.mainSkillLifecycles.find(l=>l.actionId==='Han-Q');
  expect(read).toMatchObject({eventType:5,timeMs:started.startedAtMs,actorId:`actor-${H}`,passed:true,nativeBeforeSkillEffectsEventId:expect.any(String),
    ownerElementChecks:[{ownerActorId:`actor-${H}`,elementId:19012802,count:1,attributeId:1,passed:true}]});
  expect(life(actual,19012802)).toContainEqual(expect.objectContaining({type:'EFFECT_APPLIED',targetId:`actor-${H}`,
    sourceIdentity:expect.objectContaining({skillLevel:1}),ownership:expect.objectContaining({sourceActorId:`actor-${N}`})}));
  const bonuses=life(actual,element).filter(e=>e.type==='EFFECT_APPLIED');
  expect(bonuses.map(e=>e.targetId).sort()).toEqual([`actor-${H}`,`actor-${N}`]);
  expect(bonuses.every(e=>e.sourceIdentity.skillLevel===5)).toBe(true);
  expect(check(actual,entry,'Nono-E')).toBeUndefined();
  const all=['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'],
    beforeOldExpiry=r=>track(r,all).filter(row=>row[0]!=='Han-A-after-wall');
  expect(beforeOldExpiry(actual)).toEqual(beforeOldExpiry(legacy));
  const expiry=r=>life(r,19012802).filter(e=>e.type==='EFFECT_EXPIRED').map(e=>e.timeMs);
  expect(expiry(legacy)).toEqual([15000,15000]);
  expect(expiry(actual)).toEqual([17500,17500]);
  expect(hp(actual,'Han-A-after-wall')).toBeGreaterThan(hp(legacy,'Han-A-after-wall'));
  expect(track(actual,['enemyToughnessDamage','selfEnergyChange'])).toEqual(track(zero,['enemyToughnessDamage','selfEnergyChange']));
  expect(hp(actual,'Han-Q')).toBeGreaterThan(hp(zero,'Han-Q'));
  const expired=run([...actions.slice(0,2),action('late-Q',H,13,24000)],loadouts,33000);
  expect(check(expired,entry,'late-Q')).toMatchObject({passed:false,ownerElementChecks:[{elementId:19012802,count:0,passed:false}]});
  expect(life(expired,element)).toEqual([]);
  save('property',{read,bonuses,source:life(actual,19012802),expired:check(expired,entry,'late-Q'),
    qHp:hp(actual,'Han-Q'),qHpZero:hp(zero,'Han-Q'),nativeExpiry:expiry(actual),oldExpiry:expiry(legacy),
    lateHp:hp(actual,'Han-A-after-wall'),lateHpOld:hp(legacy,'Han-A-after-wall')});
},150000);
