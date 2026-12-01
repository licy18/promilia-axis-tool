import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import fixture from '../../../fixtures/client-intake/cn-roster-consume-souls-2451868.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import lulu from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  data={...attributes,effects:{...effects,gradeSkills:effects.gradeSkills.map(p=>fixture.planningProfiles.find(f=>
    f.skillEntryId===p.skillEntryId&&f.level===p.level)??p),nativeElementDefinitions:[...new Map([...effects.nativeElementDefinitions,...fixture.nativeElementDefinitions]
      .map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()]}},
  base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,maxHp:100000000,targetToughness:100000},
  skill=(id,actorCharacterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:actorCharacterId,skillId,startMs}),
  swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs}),
  equipped=(soulessenceId,soulessenceGrade)=>({...base,nativeLoadout:1,soulessenceId,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade}),
  track=(r,key)=>r.deltas.filter(d=>d.trackKey===key).map(d=>[d.hitKey,d.timeMs,d.delta]);

async function run(options,loadout=data){
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>[ruby,han,lan,lulu].find(s=>s.bundle.hero.id===id),loadLoadout:async()=>loadout});
  const request={kind:'cn-planning',bossScope:true,options},timeline=await worker({...request,resultMode:'timeline'});
  expect(timeline.ok,timeline.error).toBe(true);
  const full=await worker({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);
  expect(full.report.pendingDamageActions,JSON.stringify(full.report.pendingDamageActions)).toEqual([]);
  expect(full.report.cultivationAttributes.every(a=>a.secondPassiveWired===false)).toBe(true);
  return full.report;
}
function neutral(elementId){
  const zero=structuredClone(data);
  for(const p of zero.effects.gradeSkills)for(const r of p.overrides??[])if(r.elementId===elementId)
    r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
  return zero;
}
const consumes=(report,elementId)=>report.effects.layers.filter(e=>e.kind==='native-accumulated-consume'&&e.elementId===elementId);
const grants=(report,elementConfigId)=>report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===elementConfigId&&
  ['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
// Source formula 3 divides A by 10000 in float32 before the report shows it
// in permyriad units. The input integer is not the report value at every tier.
const percentRaw=value=>Math.fround(Math.fround(value/10000)*10000);
function commonUnchanged(actual,zero){
  expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
  for(const k of ['enemyToughnessDamage','selfEnergyChange'])expect(track(actual,k)).toEqual(track(zero,k));
}

it.each([1300,1625,1950,2275,2600].map((value,grade)=>({grade,value})))(
  'counts real decrements and resolves the owned tuning value at grade $grade',async({grade,value})=>{
  const options={planning,teamSlots:[{characterId:101003},{characterId:103002}],baseline:base,
    baselinesByCharacter:{101003:base,103002:equipped(10219,grade)},observationMs:42000,
    actions:[skill('Han-E',101003,10100312,0),swap('to-ruby',101003,103002,5000),skill('Ruby-Q',103002,10300213,18000)]};
  const actual=await run(options),spent=consumes(actual,19011101).filter(e=>e.counted),property=grants(actual,19011102);
  const trigger=spent.find(e=>e.triggered),key=trigger?.causedByConsumptionId.replace(/:remove$/,''),
    pack=actual.effects.commonMarkHits.filter(h=>key&&h.hitKey.startsWith(`cn-mark:${key}:inject:`));
  expect(spent.length).toBeGreaterThanOrEqual(2);
  expect(spent[0]).toMatchObject({consumedCount:1,totalCount:1,credit:1,triggered:false});
  expect(spent[1]).toMatchObject({consumedCount:1,totalCount:2,credit:0,triggered:true});
  expect(property[0]).toMatchObject({timeMs:trigger.timeMs,targetId:'actor-103002',sourceIdentity:{
    skillId:1901110,skillLevel:grade+1,overrideRowIds:[200526+grade],nativeDurationMs:15000,causedByConsumptionId:trigger.causedByConsumptionId}});
  expect(property[0].modifiers).toContainEqual(expect.objectContaining({attributeId:229,bucket:'dynamicPercent',valueRaw:percentRaw(value)}));
  expect(pack.length).toBeGreaterThan(0);
  let zero,neutralPack;
  if(grade===0){
    zero=await run(options,neutral(19011102));
    neutralPack=zero.effects.commonMarkHits.filter(h=>h.hitKey.startsWith(`cn-mark:${key}:inject:`));
    expect(pack.some(h=>h.enemyHpDamage>neutralPack.find(z=>z.hitKey===h.hitKey)?.enemyHpDamage)).toBe(true);
    const before=r=>track(r,'enemyHpDamage').filter(([,timeMs])=>timeMs<trigger.timeMs);
    expect(before(actual)).toEqual(before(zero));commonUnchanged(actual,zero);
  }
  writeFileSync(`work/cn-team-switch/roster-consume-threshold-tier-${grade+1}.json`,JSON.stringify({options,spent,property,pack,
    actual:actual.totals,zero:zero?.totals,neutralPack,wholeRosterAccepted:false},null,2)+'\n');
},120000);

it('does not give the team ATK when the ice is consumed while the wearer stays on the bench',async()=>{
  const options={planning,teamSlots:[{characterId:101014},{characterId:108002},{characterId:101003}],baseline:base,
    baselinesByCharacter:{101014:base,108002:base,101003:equipped(10225,4)},observationMs:64000,
    actions:[skill('Lan-E',101014,10101412,0),skill('Lan-Q',101014,10101413,8000),swap('to-lulu',101014,108002,20000),
      skill('Lulu-Q',108002,10800213,24000)]};
  const report=await run(options),ice=consumes(report,19011601).find(e=>e.element==='ice');
  expect(report.effects.commonMarkHits.some(e=>e.element==='ice'&&e.actorId==='actor-108002')).toBe(true);
  expect(ice).toMatchObject({actorId:'actor-101003',controlledActorId:'actor-108002',counted:false,triggered:false,credit:0});
  expect(grants(report,19011602)).toEqual([]);
  writeFileSync('work/cn-team-switch/roster-consume-real-bench-proof.json',JSON.stringify({options,ice,grants:[],
    totals:report.totals,wholeRosterAccepted:false},null,2)+'\n');
},120000);

it.each([550,687,825,962,1100].map((value,grade)=>({grade,value})))(
  'uses ice consumption and applies the owned ATK value to three local recipients at grade $grade',async({grade,value})=>{
  const options={planning,teamSlots:[{characterId:101014},{characterId:108002},{characterId:101003}],baseline:base,
    // The established Q-at-24s route still fires summon volleys after 58s.
    baselinesByCharacter:{101014:base,108002:equipped(10225,grade),101003:base},observationMs:64000,
    actions:[skill('Lan-E',101014,10101412,0),skill('Lan-Q',101014,10101413,8000),swap('to-lulu',101014,108002,20000),
      skill('Lulu-Q',108002,10800213,24000),skill('Lulu-E',108002,10800212,34000)]};
  const actual=await run(options),spent=consumes(actual,19011601),
    ice=spent.find(e=>e.element==='ice'&&e.triggered),property=grants(actual,19011602).filter(e=>e.sourceIdentity.causedByConsumptionId===ice?.causedByConsumptionId);
  expect(ice).toMatchObject({counted:true,consumedCount:1,controlledActorId:'actor-108002'});
  expect(property.map(e=>e.targetId).sort()).toEqual(['actor-101003','actor-101014','actor-108002']);
  for(const e of property){
    expect(e.sourceIdentity).toMatchObject({skillId:1901160,skillLevel:grade+1,overrideRowIds:[200556+grade],nativeDurationMs:24000});
    expect(e.modifiers).toContainEqual(expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:percentRaw(value)}));
  }
  const after=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId==='Lulu-E').reduce((n,d)=>n+d.delta,0);
  let zero;
  if(grade===4){
    zero=await run(options,neutral(19011602));
    expect(after(actual)).toBeGreaterThan(after(zero));commonUnchanged(actual,zero);
  }
  writeFileSync(`work/cn-team-switch/roster-consume-all-hero-tier-${grade+1}.json`,JSON.stringify({options,spent,property,
    actual:actual.totals,zero:zero?.totals,lateE:{actual:after(actual),zero:zero?after(zero):null},wholeRosterAccepted:false},null,2)+'\n');
},120000);
