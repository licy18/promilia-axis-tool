import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput'),effects=data('cnPlanningLoadoutEffects');
const xiao=101010,fal=111001,misa=107002;
const sources=new Map([xiao,fal,misa].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=soulessenceId=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade:4,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,slot,startMs)=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  ...(slot===1?{normalInputMode:'tap'}:{})});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const life=(r,id)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===id);
const procs=(r,phase)=>r.effects.equipment.filter(e=>e.nativeDamageChainEvent?.phase===phase&&e.passed);
const delta=(r,hitKey,trackKey)=>r.deltas.find(d=>d.hitKey===hitKey&&d.trackKey===trackKey)?.delta;
const actionTotal=(r,actionId,trackKey)=>r.deltas.filter(d=>d.actionId===actionId&&d.trackKey===trackKey).reduce((n,d)=>n+d.delta,0);
async function run({team,actions,baselinesByCharacter,zeroElement,observationMs=34000}){
  const current=zeroElement?structuredClone(effects):effects;
  if(zeroElement)for(const p of current.gradeSkills)for(const o of p.overrides??[])if(o.elementId===zeroElement)
    o.valueParam=o.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs,
    baseline:team.length===1?baselinesByCharacter[team[0]]:base,teamSlots:team.map(characterId=>({characterId})),baselinesByCharacter,actions}});
  expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
  return result.report;
}

it('opens a live window on the actual wood target container and buffs the triggering heavy output',async()=>{
  const options={team:[misa,fal],baselinesByCharacter:{[misa]:gear(10146),[fal]:base},
    actions:[skill('MQ',misa,13,0),skill('MH',misa,10,6600)]};
  const r=await run(options),zero=await run({...options,zeroElement:19004203});
  const marker=r.effects.commonMarkContainers.find(e=>e.type==='EFFECT_APPLIED'&&e.elementId===599);
  expect(marker).toMatchObject({timeMs:2400,actionId:'MQ',stackAfter:1});
  const wood=r.effects.commonMarkHits.find(e=>e.element==='wood'&&e.kind==='consumed');
  expect(wood).toMatchObject({timeMs:2400,actionId:'MQ'});
  const opened=procs(r,'after-damage-open-window').find(e=>e.nativeDamageChainEvent.hitKey===wood.hitKey);
  expect(opened).toMatchObject({eventType:2,timeMs:2400,nativeDamageChainEvent:{elementId:596,targetElementCounts:{599:1,799:0}}});
  expect(compareSourceSequencePaths(marker.sourceSequencePath,opened.sourceSequencePath)).toBeLessThan(0);
  const first=procs(r,'before-damage-party').find(e=>e.actionId==='MH');
  expect(first?.nativeDamageChainEvent.hitKey).toBeTruthy();
  const grants=life(r,19004203).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)&&e.sourceIdentity.nativeDamageChainEvent.hitKey===first.nativeDamageChainEvent.hitKey);
  expect(grants.map(e=>e.targetId).sort()).toEqual(['actor-107002','actor-111001']);
  for(const e of grants)expect(e).toMatchObject({timeMs:first.timeMs,sourceIdentity:{overrideRowIds:[200160],nativeDurationMs:20000},
    modifiers:[expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:Math.fround(Math.fround(0.23)*10000)})]});
  expect(delta(r,first.nativeDamageChainEvent.hitKey,'enemyHpDamage')).toBeGreaterThan(delta(zero,first.nativeDamageChainEvent.hitKey,'enemyHpDamage'));
  expect(delta(r,wood.hitKey,'enemyHpDamage')).toBe(delta(zero,wood.hitKey,'enemyHpDamage'));
},120000);

it('does not use the wood window on a first heavy hit after its actual lifetime',async()=>{
  const r=await run({team:[misa],baselinesByCharacter:{[misa]:gear(10146)},actions:[skill('MQ',misa,13,0),skill('MH',misa,10,11200)]});
  expect(procs(r,'after-damage-open-window').some(e=>e.actionId==='MQ')).toBe(true);
  const first=r.deltas.find(d=>d.actionId==='MH'&&d.trackKey==='enemyHpDamage');
  expect(first?.delta).toBeGreaterThan(0);
  expect(procs(r,'before-damage-party').some(e=>e.nativeDamageChainEvent.hitKey===first.hitKey)).toBe(false);
},90000);

it('reads actual shared wind stock, consumes the two attack stacks after the wind hit, and changes only subsequent weakness',async()=>{
  const options={team:[xiao,fal],baselinesByCharacter:{[xiao]:base,[fal]:gear(10076)},actions:[skill('XQ',xiao,13,0),
    swap('to-falan',xiao,fal,8500),skill('FA1',fal,1,11500),skill('FA2',fal,1,12400),skill('FQ',fal,13,13400),skill('FA-late',fal,1,23000)]};
  const r=await run(options),zero=await run({...options,zeroElement:19001902});
  const wind=r.effects.commonMarkHits.find(e=>e.actionId==='FQ'&&e.element==='wind'&&e.kind==='consumed');
  expect(wind?.hitKey).toBeTruthy();
  expect(r.effects.wind.find(e=>e.kind==='consume'&&e.actionId==='FQ')).toMatchObject({before:2,after:0});
  const stacks=life(r,19001908).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)&&e.timeMs<wind.timeMs);
  expect(stacks.map(e=>e.stackAfter)).toEqual([1,2]);
  const proc=procs(r,'after-damage-consume').find(e=>e.nativeDamageChainEvent.hitKey===wind.hitKey);
  expect(proc).toMatchObject({timeMs:wind.timeMs,eventType:2,nativeDamageChainEvent:{elementId:796,holderInField:true}});
  const grant=life(r,19001902).find(e=>e.type==='EFFECT_APPLIED');
  expect(grant).toMatchObject({timeMs:wind.timeMs,sourceIdentity:{overrideRowIds:[200020],nativeDurationMs:15000},
    modifiers:[expect.objectContaining({attributeId:222,valueRaw:2700})]});
  const dispel=r.effects.layers.find(e=>e.kind==='native-counter-dispel'&&e.elementId===19001909);
  expect(dispel).toMatchObject({timeMs:wind.timeMs,elementIds:[19001908]});
  expect(compareSourceSequencePaths(grant.sourceSequencePath,dispel.sourceSequencePath)).toBeLessThan(0);
  expect(delta(r,wind.hitKey,'enemyToughnessDamage')).toBe(delta(zero,wind.hitKey,'enemyToughnessDamage'));
  expect(actionTotal(r,'FA-late','enemyToughnessDamage')).toBeGreaterThan(actionTotal(zero,'FA-late','enemyToughnessDamage'));
  expect(r.totals.enemyHpDamage).toBe(zero.totals.enemyHpDamage);
  expect(r.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
},120000);
