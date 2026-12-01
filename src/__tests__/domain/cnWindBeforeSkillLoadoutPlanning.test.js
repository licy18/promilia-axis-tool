import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import terara from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const sources=new Map([terara,misa].map(s=>[s.bundle.hero.id,createImmutableRuntimeSource(s,r=>[
  r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,r.roster,r.summonSource,r.actionPresentations,r.gradeSource,r.runtimeElementDependencies,
])]));
const loadout={...attributes,effects};
const neutral=structuredClone(loadout);
for(const p of neutral.effects.gradeSkills.filter(p=>p.skillEntryId===1900600))for(const o of p.overrides.filter(o=>o.elementId===19006001))
  o.valueParam=o.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,maxHp:100000000,targetToughness:100000},
    action=(id,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:108001,skillId:10800100+slot,startMs,
      ...(slot===10?{chargeDurationMs:0}:{})});
const axis=(actions,soulessenceGrade=0)=>({planning,teamSlots:[{characterId:108001},{characterId:107002}],baseline:base,observationMs:35000,
  baselinesByCharacter:{108001:{...base,nativeLoadout:1,soulessenceId:10084,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade},107002:base},
  actions});
const run=async(options,data)=>{
  const w=createCnPlanningWorkerRuntime({loadLoadout:()=>data,loadCharacterSource:async id=>sources.get(id)});
  const full=await w({kind:'cn-planning',resultMode:'full',options,bossScope:true});
  expect(full.ok,full.error).toBe(true);return full.report;
};
const windLife=report=>report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===19006001);

it('uses both executed heavy starts and pauses the native property clock during the actual ultimate',async()=>{
  const options=axis([action('E',12,0),action('H',10,5400),action('Q',13,11000)]);
  const actual=await run(options,loadout),zero=await run(options,neutral),life=windLife(actual),
    events=actual.effects.equipment.filter(e=>e.skillId===1900600),before=new Map(zero.effects.commonMarkHits.map(h=>[h.hitKey,h.enemyHpDamage])),
    changedMarks=actual.effects.commonMarkHits.filter(h=>h.enemyHpDamage!==before.get(h.hitKey));
  writeFileSync('work/cn-team-switch/roster-next-wind-native-clock-proof.json',JSON.stringify({options,worldTimeScale:actual.worldTimeScale,
    life,events,changedMarks:changedMarks.map(h=>({hitKey:h.hitKey,timeMs:h.timeMs,actual:h.enemyHpDamage,zero:before.get(h.hitKey)})),
    totals:actual.totals,neutral:zero.totals,pending:actual.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.worldTimeScale.localScaleChanges).toEqual([{timeMs:0,localScale:1},{timeMs:11020,localScale:0},{timeMs:12520,localScale:1}]);
  expect(events.filter(e=>e.passed).map(e=>[e.timeMs,e.eventType,e.triggeringSkillId])).toEqual([[5400,5,10800110],[5420,5,10800110]]);
  expect(events.filter(e=>!e.passed).map(e=>e.actionId)).toEqual(['E','Q']);
  expect(life.map(e=>[e.type,e.timeMs,e.stackAfter])).toEqual([
    ['EFFECT_APPLIED',5400,1],['EFFECT_REFRESHED',5420,2],['EFFECT_EXPIRED',12940,0],
  ]);
  expect(life[1].sourceIdentity).toMatchObject({skillId:1900600,overrideRowIds:[200281],elementLifetime:{
    policy:'source-unscaled-grid-reference',sourceDurationMs:6000,expiresAtMs:12940,
  }});
  expect(changedMarks.length).toBeGreaterThan(0);
  expect(changedMarks.every(h=>h.timeMs>=5400&&h.timeMs<12940&&h.enemyHpDamage>before.get(h.hitKey))).toBe(true);
  expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
},90000);

it('caps the fifth-tier buff at four stacks and keeps the refreshed buff through a real switch',async()=>{
  const options=axis([action('E',12,0),...[5400,11000,16600,22200].map((t,i)=>action(`H${i+1}`,10,t)),
    createCnPlanningSwitchDraft({catalog,id:'out',actorCharacterId:108001,targetCharacterId:107002,startMs:27200})],4);
  const report=await run(options,loadout),life=windLife(report),
    applied=life.filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)),
    expired=life.filter(e=>e.type==='EFFECT_EXPIRED'),out=report.playerSwitchExits.exits.find(e=>e.actorId==='actor-108001');
  writeFileSync('work/cn-team-switch/roster-next-wind-native-cap-proof.json',JSON.stringify({options,life,out,
    switches:report.teamSwitches.requests,pending:report.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
  expect(report.pendingDamageActions).toEqual([]);expect(report.teamSwitches.requests[0].accepted).toBe(true);
  expect(applied.slice(0,4).map(e=>e.stackAfter)).toEqual([1,2,3,4]);
  expect(applied.length).toBeGreaterThan(4);
  expect(applied.slice(4).every(e=>e.stackAfter===4)).toBe(true);
  expect(applied.every(e=>e.sourceIdentity.overrideRowIds.includes(200285)&&e.modifiers[0].valueRaw===600)).toBe(true);
  expect(life.some(e=>e.type==='EFFECT_REMOVED')).toBe(false);
  expect(expired).toHaveLength(1);expect(expired[0].timeMs).toBeGreaterThan(out.leftAtMs);
  expect(expired[0].timeMs).toBe(applied.at(-1).sourceIdentity.elementLifetime.expiresAtMs);
},90000);

it.each([[1,375],[2,450],[3,525]])('resolves the actual owned parameter at soul grade %s',async(grade,value)=>{
  const report=await run(axis([action('E',12,0),action('H',10,5400)],grade),loadout),
    applied=windLife(report).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
  expect(report.pendingDamageActions).toEqual([]);
  expect(applied.map(e=>e.stackAfter)).toEqual([1,2]);
  for(const e of applied){
    expect(e.sourceIdentity.overrideRowIds).toEqual([200281+grade]);
    expect(e.modifiers[0]).toMatchObject({attributeId:229,bucket:'dynamicPercent',
      valueRaw:Math.fround(Math.fround(value/10000)*10000)});
  }
},90000);
