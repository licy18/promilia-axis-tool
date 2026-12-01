import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109001.json';
import lily from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

it('executes a first passive before the selected skill with no fake action and preserves the optional reference distinction',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=new Map([source,lily].map(raw=>[raw.bundle.hero.id,createImmutableRuntimeSource(raw,
    data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster])]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
  const run=async(characterId,firstPassiveStartup)=>{
    const result=await runtime({id:`P1-${characterId}-${firstPassiveStartup}`,kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,
      actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId,skillId:characterId===109001?10900113:10200113,startMs:1000})],
      teamSlots:[{characterId}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup}}});
    expect(result.error).toBeUndefined();expect(result.ok).toBe(true);return result.report;
  };
  const off=await run(109001,0),on=await run(109001,1);
  expect(off.passiveStartup).toEqual([]);expect(on.actions).toHaveLength(1);
  expect(on.passiveStartup).toMatchObject([{skillId:10900161,controlId:10900161,timeMs:0,admitted:true,secondPassive:'uniformly-unwired'}]);
  const property=on.effects.layers.find(event=>event.elementId===109001316);
  expect(property).toMatchObject({timeMs:0,actionId:null,valueRaw:2000,effectName:'超限伤害增幅 +20%'});
  expect(on.passiveStartup.some(entry=>entry.skillId===10900162)).toBe(false);
  expect(parseCnHeadlessReport(on)).not.toBeNull();expect(on.wholeCharacterAccepted).toBe(false);
  const marker=await run(102001,1);
  expect(marker.actions).toHaveLength(1);
  expect(marker.effects.sourceBuffs.some(event=>event.sourceIdentity.asset.endsWith('ast_102001141.asset')&&event.timeMs===0&&event.sourceActionId===null)).toBe(true);
},20000);

it('preserves passive-owned summons without treating an unrelated source as a recovery-ball action',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const result=await createCnPlanningWorkerRuntime({loadCharacterSource:async()=>sif})({kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{planning,teamSlots:[{characterId:107001}],actions:[createCnPlanningActionDraft({catalog,id:'A',characterId:107001,skillId:10700101,startMs:0})],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1}}});
  expect(result.ok,result.error).toBe(true);expect(result.report.actions).toHaveLength(1);
  expect(result.report.recoveryItems).toEqual([]);
  expect(result.report.passiveStartup).toMatchObject([{skillId:10700161,secondPassive:'uniformly-unwired'}]);
},30000);
