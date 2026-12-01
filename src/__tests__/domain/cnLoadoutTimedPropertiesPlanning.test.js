import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput'),effects=data('cnPlanningLoadoutEffects');
const miti=108003,han=101003,ruby=103002;
const sources=new Map([miti,han,ruby].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceId,soulessenceGrade=4)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,slot,startMs)=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  ...(slot===1?{normalInputMode:'tap'}:{})});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const life=(r,id)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===id);
const applications=(r,id)=>life(r,id).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
const ticks=(r,id)=>r.effects.layers.filter(e=>e.elementId===id&&e.kind==='native-owner-time-trigger');
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').map(d=>d.delta);
const total=v=>v.reduce((n,x)=>n+x,0);
const percentRaw=value=>Math.fround(Math.fround(value/10000)*10000);

async function run({team,actions,baselinesByCharacter,observationMs,zeroElement}){
  const current=zeroElement?structuredClone(effects):effects;
  if(zeroElement)for(const p of current.gradeSkills)for(const o of p.overrides??[])if(o.elementId===zeroElement)
    o.valueParam=o.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs,
    baseline:team.length===1?baselinesByCharacter[team[0]]:base,teamSlots:team.map(characterId=>({characterId})),baselinesByCharacter,actions}});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.pendingDamageActions).toEqual([]);
  expect(result.report.cultivationAttributes.every(a=>a.secondPassiveWired===false)).toBe(true);
  return result.report;
}

it('binds thunder and exact star-skill damage tags to the wearer without adding ordinary attack damage',async()=>{
  const actions=[skill('MQ',miti,13,0),swap('to-ruby',miti,ruby,6000),skill('RE',ruby,12,9500),
    skill('RA',ruby,1,15000),skill('RQ',ruby,13,18000)];
  const options={team:[miti,ruby],actions,observationMs:33000,baselinesByCharacter:{[miti]:base,[ruby]:gear(10078)}};
  const actual=await run(options),zero=await run({...options,zeroElement:19004601});
  const first=ticks(actual,19004600).find(e=>e.passed);
  expect(first.timeMs).toBeGreaterThan(2520);
  expect(ticks(actual,19004600).filter(e=>e.timeMs<2520).every(e=>!e.passed)).toBe(true);
  const applied=applications(actual,19004601);
  expect(applied.length).toBeGreaterThan(1);
  expect(applied[0]).toMatchObject({timeMs:first.timeMs,targetId:'actor-103002',
    sourceIdentity:{overrideRowIds:[200225],nativeDurationMs:1100,timeTrigger:{elementId:19004600}},
    modifiers:[expect.objectContaining({attributeId:21,valueRaw:2100,propertyTags:[302,303]})]});
  for(const id of ['RE','RQ'])expect(total(hp(actual,id))).toBeGreaterThan(total(hp(zero,id)));
  expect(hp(actual,'RA')).toEqual(hp(zero,'RA'));
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
},90000);

it('reads all real mark layers, buffs only the wearer, and expires eight native seconds after the last qualifying refresh',async()=>{
  const actions=[skill('HE',han,12,0),swap('to-miti',han,miti,5400),skill('MQ',miti,13,7200),
    swap('to-ruby',miti,ruby,14500),skill('RQ',ruby,13,18000)];
  const options={team:[han,miti,ruby],actions,observationMs:42000,baselinesByCharacter:{[han]:base,[miti]:base,[ruby]:gear(10239)}};
  const actual=await run(options),zero=await run({...options,zeroElement:19010702});
  const observed=ticks(actual,19010701),passing=observed.filter(e=>e.passed),first=passing[0];
  expect(first.timeMs).toBeGreaterThan(6360);
  expect(first.timeMs).toBeLessThan(9720);
  expect(observed.filter(e=>e.timeMs<6360).every(e=>!e.passed)).toBe(true);
  expect(first.checks[0].evaluation.trace.filter(o=>o.itemType===1).map(o=>o.value)).toEqual([3,0,0,0,0,0,0,0,0]);
  expect(passing.some(e=>e.checks[0].evaluation.trace.filter(o=>o.itemType===1&&o.value>0).length>=2)).toBe(true);
  const applied=applications(actual,19010702),last=applied.at(-1);
  expect(new Set(applied.map(e=>e.targetId))).toEqual(new Set(['actor-103002']));
  expect(applied[0]).toMatchObject({timeMs:first.timeMs,sourceIdentity:{overrideRowIds:[200505],nativeDurationMs:8000},
    modifiers:[expect.objectContaining({attributeId:229,bucket:'dynamicPercent',valueRaw:percentRaw(3000)})]});
  expect(observed.some(e=>e.timeMs>23020&&!e.passed)).toBe(true);
  const expiry=life(actual,19010702).filter(e=>e.type==='EFFECT_EXPIRED');
  expect(expiry).toHaveLength(1);
  expect(expiry[0].timeMs).toBe(last.sourceIdentity.elementLifetime.expiresAtMs);
  expect(expiry[0].timeMs-last.timeMs).toBeGreaterThanOrEqual(8000);
  const controlHits=new Map(zero.effects.commonMarkHits.map(e=>[e.hitKey,e.enemyHpDamage]));
  expect(actual.effects.commonMarkHits.some(e=>e.actionId==='RQ'&&e.enemyHpDamage>controlHits.get(e.hitKey))).toBe(true);
  expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
},90000);

it('keeps the finite self property refreshing at five stacks after an actual switch without giving it to the incoming hero',async()=>{
  const actions=[skill('HA0',han,1,0),swap('out',han,ruby,5400),skill('RA',ruby,1,8600),
    swap('return',ruby,han,12000),skill('HA-cap',han,1,14800)];
  const options={team:[han,ruby],actions,observationMs:18000,baselinesByCharacter:{[han]:gear(10218),[ruby]:base}};
  const actual=await run(options),zero=await run({...options,zeroElement:19011002}),applied=applications(actual,19011002);
  expect(applied[0]).toMatchObject({timeMs:1020,targetId:'actor-101003',
    sourceIdentity:{overrideRowIds:[200525],nativeDurationMs:6000,timeTrigger:{elementId:19011001,count:1}},
    modifiers:[expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:percentRaw(600)})]});
  expect(applied.slice(0,5).map(e=>e.stackAfter)).toEqual([1,2,3,4,5]);
  expect(applied.some(e=>e.timeMs>5400&&e.timeMs<12000&&e.stackAfter===5)).toBe(true);
  expect(applied.every(e=>e.targetId==='actor-101003'&&e.stackAfter<=5)).toBe(true);
  expect(life(actual,19011002).some(e=>e.type==='EFFECT_REMOVED'||e.type==='EFFECT_EXPIRED')).toBe(false);
  expect(hp(actual,'HA0')).toEqual(hp(zero,'HA0'));
  expect(hp(actual,'RA')).toEqual(hp(zero,'RA'));
  expect(total(hp(actual,'HA-cap'))).toBeGreaterThan(total(hp(zero,'HA-cap')));
},90000);
