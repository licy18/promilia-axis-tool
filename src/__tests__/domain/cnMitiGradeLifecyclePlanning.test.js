import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const objects=[...source.objects,...source.gradeSource.objects];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:source.bundle.build}])).values()];
const build=(actions,data=source)=>applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,observationMs:22000,
  teamSlots:[{characterId:108003}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100},actions},data));
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:108003,skillId,startMs});
function run(data=source){
  const actions=[action('miti-Q',10800313,0)],initial=build(actions,data);
  const core=createCanonicalHeadlessCombatCore({gameData:initial.gameData}),report=core.previewTimeline(initial).report;
  const projected=projectCnPlanningTimeline({planning,actions,report,current:true});
  const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:10800312,cooldownReadiness:report.cooldownReadiness});
  actions.push(action('miti-E',10800312,startMs));
  return {actions,report:createCnResultReport(core.simulate(build(actions,data)))};
}
it('admits the current after-loss single Cover property cleanup and rejects a stacked replacement',()=>{
  const element=objects.find(o=>o.data.fields.elementConfigId===108003183);
  const make=objects=>createCnActorSourceTrigger({element,objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic});
  const trigger=make(objects);expect(trigger).toMatchObject({eventType:12});
  expect(trigger.children.map(o=>o.data.fields.elementConfigId)).toEqual([108003184]);
  const stacked=structuredClone(objects);stacked.find(o=>o.data.fields.elementConfigId===108003181).data.fields.combineType.rawValue=4;
  expect(make(stacked)).toBeNull();
  const tagMode=structuredClone(objects);tagMode.find(o=>o.data.fields.elementConfigId===108003184).data.fields.elementImmuneType.rawValue=3;
  expect(make(tagMode)).toBeNull();
});
it('emits one actual loss after the refreshed marker expires and removes the independent property in source order',()=>{
  const snapshot=source.roster.sourceSnapshotId,scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:15000,fps:60},
    actors:[{id:'a',characterId:108003}],enemy:{id:'e'},actions:[{id:'Q',actorId:'a',type:'skill',skillId:10800313,startMs:0}]};
  const application=(id,timeMs)=>({id:`actual-${id}-${timeMs}`,actorId:'a',actionId:'Q',element:objects.find(o=>o.data.fields.elementConfigId===id),
    timeMs,sourceSequencePath:[timeMs/20,2],randomSample:5000,selfHeroGrade:6,sourceHeroGrade:6,
    propertyChildSamples:{'injectElementDataList:0':5000,'injectElementDataList:1':5000}});
  const state=compileCnNativeLayerState({scenario,binding:{objects,formulas,randomSource:{policy:'seeded-reference',seed:12345},skillLogicRows:source.sourceTables.skillsub_logic,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeBuffApplications:[application(108003178,0),application(108003170,100),application(108003170,1000)]}});
  const expiry=state.journal.find(r=>r.kind==='native-element-expiry'&&r.elementId===108003170);
  expect(expiry).toBeDefined();expect(state.journal.some(r=>r.reason==='superseded-element-expiry')).toBe(true);
  const parameters=Array(26).fill(0);parameters[12]=108003181;
  const query=(timeMs,phase)=>state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    actorId:'a',parameters,timeMs,sourceSequencePath:[Math.floor(timeMs/20),phase]});
  expect(query(100,5)).toBe(1);expect(query(expiry.timeMs-20,5)).toBe(1);
  expect(query(expiry.timeMs,3)).toBe(1);expect(query(expiry.timeMs,5)).toBe(0);
  const clears=state.journal.filter(r=>r.kind==='native-counter-dispel'&&r.elementId===108003184);
  expect(clears).toHaveLength(1);expect(clears[0]).toMatchObject({timeMs:expiry.timeMs,elementIds:[108003181],layerPolicy:'single-cover-property'});
  expect(state.unhandled).toEqual([]);
});
it('runs actual six-chord Q and a legally appended E through gain, loss and the original damage pipeline',()=>{
  const data=structuredClone(source);
  for(const o of [...data.objects,...data.gradeSource.objects])if(o.data.fields.elementConfigId===108003181)o.data.fields.formulaParams.fields.formulaParamValues[0]=0;
  const actual=run(),neutral=run(data),report=actual.report;
  const properties=report.effects.layers.filter(r=>r.kind==='native-property-layer-injection'&&r.elementId===108003181&&r.applied);
  const clears=report.effects.layers.filter(r=>r.kind==='native-counter-dispel'&&r.elementId===108003184&&r.applied);
  writeFileSync('work/cn-team-switch/miti-six-lifecycle-proof.json',JSON.stringify({actions:actual.actions,totals:report.totals,
    neutralTotals:neutral.report.totals,properties,clears,layers:report.effects.layers,wholeCharacterAccepted:false},null,2)+'\n');
  expect(properties.length).toBeGreaterThan(0);expect(properties.every(r=>r.attributeId===58&&r.valueRaw===2000)).toBe(true);
  expect(clears.length).toBeGreaterThan(0);
  expect(clears.every(r=>r.elementIds.includes(108003181)&&r.layerPolicy==='single-cover-property'&&r.timeMs>=10000)).toBe(true);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(neutral.report.totals.enemyHpDamage);
  expect(report.pendingDamageActions).toEqual([]);expect(report.passiveStartup.some(row=>row.skillId===10800362)).toBe(false);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
