import {it,expect,vi} from 'vitest';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const catalog={...attributes,effects},planning=createCurrentCnPlanning(),ui=resolveCnPlanningSource(planning).catalog;
const gear=[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}));
const options=(characterId,skillId)=>({planning,teamSlots:[{characterId}],
  actions:[createCnPlanningActionDraft({catalog:ui,id:'E',characterId,skillId,startMs:0})],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,nativeEquipment:gear}});
const runtime=()=>{
  const sources=new Map([ruby,han,misa].map(source=>[source.bundle.hero.id,source]));
  const loadLoadout=vi.fn(async()=>catalog);
  return {loadLoadout,run:createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id),loadLoadout})};
};

it('uses the same native set and soul event pipeline on Ruby, loads it once and restores from semantic options',async()=>{
  const value=options(103002,10300212);Object.assign(value.baseline,{soulessenceId:10121,soulessenceLevel:50,soulessenceRank:2});
  expect(inspectCnPlanningCalculation({...value,loadoutCatalog:catalog}).issues).toEqual([]);
  const worker=runtime(),result=await worker.run({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
  expect(result.ok,result.error).toBe(true);expect(worker.loadLoadout).toHaveBeenCalledTimes(1);
  const report=result.report;expect(report.cultivationAttributes[0].actorId).toBe('actor-103002');
  expect(report.cultivationAttributes[0].loadout.equipment.items).toHaveLength(4);
  expect(report.effects.equipment.some(event=>event.eventType===5&&event.passed)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(report)).not.toBeNull();
  const again=await worker.run({kind:'cn-planning',resultMode:'full',bossScope:true,options:JSON.parse(JSON.stringify(value))});
  expect(again.ok,again.error).toBe(true);expect(again.report.deltas).toEqual(report.deltas);
  expect(worker.loadLoadout).toHaveBeenCalledTimes(1);
},30000);

it('keeps the full Han normal chain and both native summons while equipping a real four-piece set',async()=>{
  const worker=runtime(),value=options(101003,10100301);value.actions=[];
  value.normalChain={characterId:101003,startMs:0,ids:['A1','A2','A3','A4','A5']};
  const result=await worker.run({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:value});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.normalChainPlan.actions).toHaveLength(5);expect(result.report.summonedItems).toHaveLength(2);
  expect(result.report.actionCompletions.map(action=>action.observedHitCount)).toEqual([1,2,3,4,4]);
  expect(result.report.pendingDamageActions).toEqual([]);
  const {normalChain,...fullOptions}=value;fullOptions.actions=result.report.normalChainPlan.actions;
  const full=await worker.run({kind:'cn-planning',resultMode:'full',bossScope:true,options:fullOptions});
  expect(full.ok,full.error).toBe(true);expect(full.report.cultivationAttributes[0].loadout.complete).toBe(true);
  expect(full.report.summonedItems).toHaveLength(2);
},30000);

it('uses Misa equipped HP for actual A3 healing and preserves the separately loaded first passive',async()=>{
  const value=options(107002,10700201);value.actions=[0,240,1800].map((startMs,index)=>
    createCnPlanningActionDraft({catalog:ui,id:`A${index}`,characterId:107002,skillId:10700201,startMs}));
  const input=createCnCharacterPlanningInput(value,misa,catalog);
  expect(input.project.actors[0].nativeOwnedSkills.levels[10700261]).toBe(1);
  const result=await runtime().run({kind:'cn-planning',resultMode:'full',bossScope:true,options:value});
  expect(result.ok,result.error).toBe(true);
  const hp=result.report.cultivationAttributes[0].attributes.find(attribute=>attribute.id===5).effectiveValue;
  expect(result.report.effects.actorHealing.length).toBeGreaterThan(0);
  expect(result.report.effects.actorHealing.every(event=>event.maxHp===hp&&event.generated>0&&event.appliedHealing===0)).toBe(true);
},30000);

it('retains concrete unsupported-effect and grade diagnostics instead of declaring the whole character accepted',()=>{
  const value=options(107002,10700212);value.baseline.soulessenceId=10122;
  expect(inspectCnPlanningCalculation({...value,loadoutCatalog:catalog}).issues.join('；')).toContain('定位限制');
  value.baseline.grade=1;
  expect(inspectCnPlanningCalculation({...value,loadoutCatalog:catalog}).issues.join('；')).toContain('定位限制');
  value.baseline.nativePanel=0;
  expect(inspectCnPlanningCalculation({...value,loadoutCatalog:catalog}).issues.join('；')).toContain('非零定弦');
  expect(inspectCnPlanningCalculation(value).issues.join('；')).toContain('加载');
});
