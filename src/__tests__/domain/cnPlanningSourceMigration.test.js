import {it,expect} from 'vitest';
import {buildPlanningSourceProfile} from '../../../scripts/client-planning-source.mjs';
import {CN_CURRENT_PLANNING_CATALOG,CN_2302423_PLANNING_CATALOG} from '../../data/cnCurrentPlanningCatalog';
import {projectCnPlanningSourceData,cloneCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {createCurrentCnPlanning,createCnPlanningActionDraft,normalizeCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {compileCnGradeAttributes} from '../../simulation/mechanics/cnGradeAttributes';
import cultivation from '../../data/cnXiaoyuCultivation.json';

const current=CN_CURRENT_PLANNING_CATALOG,historical=CN_2302423_PLANNING_CATALOG;
const request=catalog=>({planning:normalizeCnPlanning({mode:'cn-current-source-planning',source:catalog}),teamSlots:[{characterId:101010}],template,
  inputPolicy:'source-windows',loadoutCatalog:{...attributes,effects},
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,grade:6,initialEnergy:100,
    soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2,
    nativeEquipment:[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}))},
  actions:[[10101021,0],[10101012,2500],[10101013,2520]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`migration-${i}`,skillId,startMs,catalog}))});

it('starts current drafts at the installed independent package versions and retains historical 230 planning',()=>{
  expect(createCurrentCnPlanning().source).toMatchObject({dataBuild:'2451868',mechanicsBuild:'2160028',
    packageBuilds:{raw_base_package:'2451868',raw_streaming_package:'2451868',raw_nostreaming_package:'2451868',default_package:'2302423'}});
  expect(resolveCnPlanningSource(request(historical).planning)).toMatchObject({historical:true,status:'ready'});
  expect(resolveCnPlanningSource(request(current).planning)).toMatchObject({historical:false,status:'ready'});
});

it('preserves historical track parity without attributing current-only weak-break parameters to that snapshot',()=>{
  const before=JSON.stringify(template),oldInput=createCnPlanningCalculationInput(request(historical)),input=createCnPlanningCalculationInput(request(current));
  const simulate=x=>createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x);
  expect(oldInput.cnCombatContract.weakBreakReference.parameterSourceSnapshotId).toBe(current.sourceSnapshotId);
  expect(()=>simulate(oldInput)).toThrow('击破运行需要当前来源');
  // The historical input can compare its established tracks, but cannot
  // silently claim the newly added current-snapshot WeakBreak parameters.
  const historicalTracks=structuredClone(oldInput);delete historicalTracks.cnCombatContract.weakBreakReference;
  const previous=createCnResultReport(simulate(historicalTracks)),next=createCnResultReport(simulate(input));
  expect(next.totals).toEqual(previous.totals);
  expect(next.identity).toMatchObject({dataBuild:'2451868',mechanicsBuild:'2160028',sourceSnapshotId:current.sourceSnapshotId,
    packageBuilds:{default_package:'2302423',raw_nostreaming_package:'2451868'}});
  expect(previous.identity.dataBuild).toBe('2302423');
  expect(input.gameData.sourceSnapshot.contentReuse).toMatchObject({baselineDataBuild:'2302423',policy:'decoded-containers-byte-identical'});
  for(const catalog of [input.gameData.nativeCultivationCatalog,input.gameData.nativeLoadoutCatalog,
    input.cnCombatContract.automaticLoadoutElements.catalog])expect(catalog.sourceSnapshotId).toBe(current.sourceSnapshotId);
  expect(input.cnCombatContract.initialHeroGradeElements.sourceSnapshotId).toBe(current.sourceSnapshotId);
  expect(input.gameData.nativeCultivationCatalog.sources.hero.build).toBe('2302423');
  expect(next.wholeCharacterAccepted).toBe(false);
  expect(parseCnHeadlessReport(next)).toBe(next);
  expect(JSON.stringify(template)).toBe(before);
});

it('does not relabel missing, mixed or unreviewed template source identities',()=>{
  const wrong=structuredClone(template);wrong.cnCombatContract.inputControls.sourceSnapshotId='unreviewed';
  expect(()=>projectCnPlanningSourceData(wrong,current.sourceSnapshotId)).toThrow('混合来源');
  expect(()=>projectCnPlanningSourceData(template,'cn-pc-unreviewed')).toThrow('来源不匹配');
  const prior=createCnPlanningCalculationInput(request(historical));
  expect(prior.gameData.sourceSnapshot.id).toBe(historical.sourceSnapshotId);
  expect(()=>compileCnGradeAttributes({actor:{characterId:101010,cultivation:{grade:0}},
    catalog:{...cultivation,dataBuild:'2451868'}})).toThrow('supported source binding');
});

it.each([current.sourceSnapshotId,historical.sourceSnapshotId])('isolates mutable requests for %s without changing the source cache',snapshotId=>{
  const first=cloneCnPlanningSourceData(template,snapshotId),second=cloneCnPlanningSourceData(template,snapshotId);
  const original=template.project.actors[0].initialEnergy;
  first.project.actors[0].initialEnergy=17;
  expect(second.project.actors[0].initialEnergy).toBe(original);
  expect(template.project.actors[0].initialEnergy).toBe(original);
  expect(first.gameData.heroBundles[0]).not.toBe(second.gameData.heroBundles[0]);
});

it('generates a new source profile only from complete decoded equality and actual package versions',()=>{
  const decoded={comparisonBaseline:'2302423',records:['vstring_azurconfig_','vstring_sodata_','vstring_vstring','newtablemmap'].map(logicalName=>
    ({logicalName,build:'2451868',decodedBytes:123,sameDecodedBytesAs2302423:true}))};
  const probe={issues:[],packages:Object.entries(current.packageBuilds).map(([name,build])=>({name,build,status:'indexed'}))};
  const args={probe,decoded,baseline:historical,sourceDirectory:'work/new-client'};
  expect(buildPlanningSourceProfile(args)).toMatchObject({id:current.sourceSnapshotId,packageBuilds:{default_package:'2302423'}});
  const changed=structuredClone(args);changed.decoded.records[0].sameDecodedBytesAs2302423=false;
  expect(()=>buildPlanningSourceProfile(changed)).toThrow('内容已变化');
  const mixed=structuredClone(args);mixed.probe.packages[0].build='other';
  expect(()=>buildPlanningSourceProfile(mixed)).toThrow('分包版本');
});
