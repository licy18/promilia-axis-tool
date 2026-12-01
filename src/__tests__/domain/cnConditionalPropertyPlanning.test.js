import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('executes native-panel Ruby and Luluka bursts through the production Worker with visible property and admission evidence',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=new Map([ruby,luluka].map(source=>[source.bundle.hero.id,createImmutableRuntimeSource(source,
    data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster])]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
  const run=async(characterId,skillId)=>{
    const result=await runtime({id:`${characterId}-Q`,kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,
      actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId,skillId,startMs:0})],teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100}}});
    expect(result.error).toBeUndefined();expect(result.ok).toBe(true);
    expect(result.report.totals.enemyHpDamage).toBeGreaterThan(0);expect(result.report.wholeCharacterAccepted).toBe(false);
    return result.report;
  };
  const report=await run(103002,10300213);
  expect(report.effects.layers).toContainEqual(expect.objectContaining({elementId:103002276,kind:'native-property-layer-injection',
    valueRaw:800,layerCount:6}));
  const other=await run(108002,10800213);
  expect(other.effects.skillIndices).toContainEqual(expect.objectContaining({skillId:10800242,applied:false,
    admission:expect.objectContaining({admitted:false,probability:0,formulaId:107214})}));
},20000);
