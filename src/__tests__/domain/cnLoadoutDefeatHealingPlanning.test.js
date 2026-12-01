import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput'),effects=data('cnPlanningLoadoutEffects');
const han=101003,miti=108003;
const sources=new Map([han,miti].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceGrade,actorInitialHpPercent,soulessenceId=10063)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,
  soulessenceLevel:1,soulessenceRank:1,actorInitialHpPercent});
const skill=(id,slot,startMs)=>({...createCnPlanningActionDraft({catalog,id,characterId:han,skillId:han*100+slot,startMs}),
  ...(slot===1?{normalInputMode:'tap'}:{})});
const healings=r=>r.effects.actorHealing.filter(e=>e.elementId===19008802);
const procs=r=>r.effects.equipment.filter(e=>e.skillEntryId===1900880&&e.passed);

async function run({team=[han],actions,maxHp,grade,percent,soul=10063,observationMs=10000,zeroCapture=false}){
  const current=zeroCapture?structuredClone(effects):effects;
  if(zeroCapture)current.gradeSkills.find(p=>p.skillEntryId===1901120&&p.level===grade+1).overrides[0].valueParam='1#0|7#10000';
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const baseline={...gear(grade,percent,soul),maxHp};
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs,baseline,
    teamSlots:team.map(characterId=>({characterId})),baselinesByCharacter:{[han]:baseline,[miti]:soul===10063?gear(grade,percent):base},actions}});
  expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
  return result.report;
}

it('emits one actual heal when the hero drops the boss to zero, with no heal for a nonlethal axis',async()=>{
  const options={actions:[skill('A1',1,0),skill('A2',1,900)],grade:0,percent:50};
  const alive=await run({...options,maxHp:1e8}),dead=await run({...options,maxHp:1});
  expect(healings(alive)).toEqual([]);expect(procs(alive)).toEqual([]);
  const [heal]=healings(dead),[proc]=procs(dead);
  expect(healings(dead)).toHaveLength(1);expect(procs(dead)).toHaveLength(1);
  expect(heal).toMatchObject({actorId:'actor-101003',sourceActorId:'actor-101003',actionId:'A1',effectName:'屋嘟娃娃',
    levelBinding:{overrideRowIds:[200401]},nativeDefeat:{beforeHp:1,afterHp:0,killerActorId:'actor-101003',attackerKind:'hero',serverReceiptObserved:false}});
  expect(heal.nativeDefeat.hitKey).toBe(proc.nativeDefeat.hitKey);
  const actualKill=dead.snapshots.find(s=>s.hitKey===heal.nativeDefeat.hitKey&&s.trackKey==='enemyHpDamage');
  expect(actualKill?.before.enemyHp.currentValue).toBe(1);expect(actualKill?.after.enemyHp.currentValue).toBe(0);
  expect(heal.formula.value/ heal.maxHp).toBeCloseTo(0.035,5);
  expect(heal.appliedHealing).toBeGreaterThan(0);expect(heal.afterHp-heal.beforeHp).toBeCloseTo(heal.appliedHealing,4);
},90000);

it('uses the actual item killer owner and clips recovery at that owner’s HP cap',async()=>{
  const options={team:[han,miti],actions:[skill('H',10,0)],grade:4,percent:99};
  const alive=await run({...options,maxHp:1e8});
  const hits=alive.deltas.filter(d=>d.actionId==='H'&&d.trackKey==='enemyHpDamage'&&d.delta>0);
  expect(hits.length).toBeGreaterThan(1);
  const r=await run({...options,maxHp:hits[0].delta+1}),[heal]=healings(r);
  expect(healings(r)).toHaveLength(1);expect(procs(r)).toHaveLength(1);
  expect(heal).toMatchObject({actorId:'actor-101003',sourceActorId:'actor-101003',actionId:'H',levelBinding:{overrideRowIds:[200405]},
    nativeDefeat:{hitKey:hits[1].hitKey,attackerKind:'item',attackerInstanceId:expect.any(String),killerActorId:'actor-101003',beforeHp:1,afterHp:0}});
  expect(heal.formula.value/ heal.maxHp).toBeCloseTo(0.07,5);
  expect(heal.afterHp).toBeCloseTo(heal.maxHp,4);expect(heal.overHeal).toBeGreaterThan(0);
},90000);

it('runs the in-battle periodic owner property and clears it on actual departure without fabricating incoming damage',async()=>{
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const options={team:[han,miti],soul:10220,grade:4,percent:100,maxHp:1e8,observationMs:15000,
    actions:[skill('A-start',1,0),skill('A-next',1,2600),swap('out',han,miti,5000),swap('return',miti,han,9200),skill('A-return',1,11900)]};
  const r=await run(options),zero=await run({...options,zeroCapture:true});
  const life=r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===19011202);
  const exit=r.playerSwitchExits.exits.find(e=>e.actorId==='actor-101003'),removed=life.find(e=>e.type==='EFFECT_REMOVED');
  expect(life[0]).toMatchObject({type:'EFFECT_APPLIED',timeMs:20,targetId:'actor-101003',
    sourceIdentity:{overrideRowIds:[200535],timeTrigger:{elementId:19011201,count:1}},
    modifiers:[expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:2500})]});
  expect(life[1]).toMatchObject({type:'EFFECT_REFRESHED',timeMs:2020});
  expect(removed?.sourceIdentity.clearTrigger).toBe('source-hero-field-exit');
  expect(removed.timeMs).toBeGreaterThanOrEqual(exit.leftAtMs);expect(removed.timeMs).toBeLessThanOrEqual(exit.leftAtMs+20);
  expect(life.some(e=>e.type==='EFFECT_APPLIED'&&e.timeMs>removed.timeMs&&e.timeMs<9200)).toBe(true);
  expect(life.every(e=>e.targetId==='actor-101003')).toBe(true);
  expect(r.effects.layers.find(e=>e.elementId===19011203&&e.kind==='native-deferred-receive-listener')).toMatchObject({executionDeferred:true,eventType:4});
  expect(r.effects.layers.some(e=>e.elementId===19011204)).toBe(false);
  const total=(p,id)=>p.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
  for(const id of ['A-start','A-return'])expect(total(r,id)).toBeGreaterThan(total(zero,id));
},90000);
