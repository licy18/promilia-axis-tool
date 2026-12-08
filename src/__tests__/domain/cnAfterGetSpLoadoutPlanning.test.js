import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects'),template=data('cnPlanningSupportedFreeInput');
const han=101003,starborn=199001,front=`actor-${starborn}`,donor=`actor-${han}`;
const sources=new Map([han,starborn].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,
  ordinaryCritical:0,maxHp:100000000,targetToughness:100000};
const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const sp=report=>report.effects.ownSpRecovery.filter(r=>r.elementId===19010221);

function run({initialEnergy=98,gear=true,grade=0,zero=false,ultimate=true,observationMs=32000,resultMode='full'}={}){
  const current=zero?structuredClone(effects):effects;
  if(zero)current.gradeSkills.find(p=>p.skillEntryId===1901020&&p.level===1).overrides[0].valueParam='1#0|7#10000';
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),
    loadLoadout:()=>({...attributes,effects:current})});
  const actions=[draft('E',han,10100312,0),draft('H',han,10100310,2000),draft('A-follow',han,10100301,3060),
    createCnPlanningSwitchDraft({catalog,id:'to-starborn',actorCharacterId:han,targetCharacterId:starborn,startMs:3600}),
    ultimate?draft('starborn-q',starborn,19900113,4400):draft('starborn-e',starborn,19900112,8500)];
  return worker({kind:'cn-planning',bossScope:true,resultMode,options:{planning,observationMs,
    teamSlots:[{characterId:han},{characterId:starborn}],baseline,baselinesByCharacter:{[han]:baseline,[starborn]:{
      ...baseline,initialEnergy,...(gear?{nativeLoadout:1,soulessenceId:10253,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:grade}:{})}},actions}});
}

it('makes the actual 98 SP axis legal only when the on-field Hero receives the live bomb callback grant',async()=>{
  const control=await run({gear:false}),zero=await run({zero:true});
  for(const r of [control,zero]){expect(r.ok).toBe(false);expect(r.error).toContain('CN insufficient SP for action starborn-q');}
  const actual=await run();expect(actual.ok,actual.error).toBe(true);
  const report=actual.report,gains=sp(report).filter(r=>r.timeMs<4400);
  expect(gains).toHaveLength(1);
  const grant=gains[0];
  expect(grant).toMatchObject({actorId:front,sourceActorId:donor,actionId:'A-follow',timeMs:3660,amount:2,delta:2,
    levelBinding:{overrideRowIds:[200481]},nativeElementGet:{holderEntityId:front,holderOnField:true,holderAlive:true,elementId:150}});
  expect(grant.causedByHitKey).toBeTruthy();
  const deltas=report.deltas,grantIndex=deltas.findIndex(d=>d.hitKey===grant.id&&d.trackKey==='selfEnergyChange'),
    hpIndex=deltas.findIndex(d=>d.hitKey===grant.causedByHitKey&&d.trackKey==='enemyHpDamage'),
    breakIndex=deltas.findIndex(d=>d.hitKey===grant.causedByHitKey&&d.trackKey==='enemyToughnessDamage'),
    costIndex=deltas.findIndex(d=>d.actionId==='starborn-q'&&d.trackKey==='selfEnergyChange'&&d.delta===-100);
  expect(hpIndex).toBeGreaterThanOrEqual(0);
  expect(breakIndex).toBeGreaterThan(hpIndex);expect(grantIndex).toBeGreaterThan(breakIndex);expect(costIndex).toBeGreaterThan(grantIndex);
  expect(deltas[grantIndex]).toMatchObject({timeMs:3660,actorId:front,delta:2});
  expect(report.actions.find(r=>r.id==='starborn-q')?.startMs).toBe(4400);
  expect(report.pendingDamageActions).toEqual([]);
},90000);

it('keeps all five owned amounts, actual receipt conditions and deduplication across native replays',async()=>{
  for(const [grade,amount] of [2,2.5,3,3.5,4].entries()){
    const r=await run({initialEnergy:10,grade,ultimate:false});expect(r.ok,r.error).toBe(true);
    const report=r.report,gains=sp(report),receipts=report.effects.layers.filter(e=>e.kind==='native-element-get-event'&&e.holderEntityId===front);
    expect(receipts.filter(e=>[1060,1180].includes(e.timeMs)&&e.elementTypes.includes(41)).map(e=>e.holderOnField)).toEqual([false,false]);
    expect(receipts.some(e=>e.holderOnField&&!e.elementTypes.includes(41))).toBe(true);
    expect(gains.filter(g=>g.causedByHitKey).map(g=>g.timeMs)).toEqual([3660]);
    expect(gains.some(g=>g.timeMs===4560&&g.sourceActorId===donor&&!g.causedByHitKey)).toBe(true);
    expect(gains.some(g=>g.actionId==='starborn-e'&&g.sourceActorId===front)).toBe(true);
    expect(gains.map(g=>g.nativeElementGet.id).sort()).toEqual(receipts.filter(e=>e.holderOnField&&e.holderAlive&&e.elementTypes.includes(41)).map(e=>e.id).sort());
    expect(new Set(gains.map(g=>g.nativeElementGet.id)).size).toBe(gains.length);
    expect(gains.every(g=>g.amount===amount&&g.delta===amount&&g.levelBinding.overrideRowIds.join()===String(200481+grade))).toBe(true);
  }
},120000);

it('settles the native recovery cap before the later SP cost',async()=>{
  const r=await run({initialEnergy:99});expect(r.ok,r.error).toBe(true);
  expect(sp(r.report).find(g=>g.timeMs===3660)).toMatchObject({amount:2,delta:1});
  expect(r.report.deltas.find(d=>d.actionId==='starborn-q'&&d.trackKey==='selfEnergyChange')?.delta).toBe(-100);
},90000);

it('retains the same bomb grant and ultimate admission when the edit preview extends the observation past first decay',async()=>{
  const preview=await run({resultMode:'timeline'}),long=await run({observationMs:64400});
  for(const r of [preview,long]){
    expect(r.ok,r.error).toBe(true);expect(r.report.pendingDamageActions).toEqual([]);
    expect(r.report.actions.find(a=>a.id==='starborn-q')?.startMs).toBe(4400);
  }
  expect(preview.report.observationEndMs).toBeGreaterThan(40000);
  expect(sp(long.report).find(g=>g.causedByHitKey)).toMatchObject({timeMs:3660,amount:2,delta:2});
  expect(long.report.effects.commonMarks.some(r=>r.kind==='decay-update'&&r.element==='fire'&&r.timeMs>40000)).toBe(true);
},90000);
