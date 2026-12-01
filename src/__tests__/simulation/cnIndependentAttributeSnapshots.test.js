import {it,expect} from 'vitest';
import normal from '../../data/cnPlanningSupportedNormal.json';
import {buildSpecialHeavyInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import summer from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import {compileCnIndependentAttributeSnapshots} from '../../simulation/mechanics/cnIndependentAttributeSnapshots';
import {compileCnNativeActorPropertyInjection} from '../../simulation/mechanics/cnActorPropertyEffects';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';
import {createEffectRuntimeTimeline} from '../../simulation/runtime/effectRuntimeTimeline';

async function make(offset,boostTime,laterTime) {
  const x=createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),template:normal,
    actions:[0,600,1500,2600,3500].map((t,i)=>createCnPlanningActionDraft({id:`a${i+1}`,skillId:10101001,startMs:t+offset})),
    teamSlots:[{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE}});
  const heavy=projectCnPlanningSourceData(await buildSpecialHeavyInput(0),x.gameData.sourceSnapshot.id),c=x.cnCombatContract,h=heavy.cnCombatContract;
  x.gameData.heroBundles=heavy.gameData.heroBundles;c.nativeSkillBindings=h.nativeSkillBindings;
  c.automaticActorProperties=true;
  c.independentPrograms={policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:4,
    entityOrder:'main-before-independent-birth-order',attributeSnapshotPolicy:'creation-actor-battle-properties'};
  c.automaticActionBridges.successors.at(-1).durationMs=600;
  const t=h.automaticActionPrograms.templates[0];
  const own=t.program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010207));
  c.automaticActionPrograms.templates.push({...t,selectedOrdinals:[own.ordinal]});
  c.actionLayerBindings.catalog.programs.push(t.program);
  const objects=[...new Map([...h.actionLayerBindings.objects,...c.actionLayerBindings.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;
  c.actionLayerBindings.formulas=h.actionLayerBindings.formulas;c.targetInjections.formulas=h.targetInjections.formulas;
  x.project.actions.push({...x.project.actions[0],id:'atk-passive-source',skillId:10101042,startMs:boostTime,durationMs:600},
    {...x.project.actions[0],id:'later-a1',startMs:laterTime,durationMs:1400});
  return x;
}
const hits=(run,id)=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId===id);
it('copies the native permanent property while leaving the OnCalculateDamage subscription out of the scalar snapshot',()=>{
  const scenario={build:'2160028',sourceSnapshot:{id:summer.bundle.sourceSnapshotId},time:{durationMs:39000},actors:[{id:'summer'}],actions:[]};
  const objects=[...summer.objects,...summer.gradeSource.objects],programs=new Map([...summer.formulas,...summer.gradeSource.formulas]
    .map(row=>[row.id,{...(row.nativeProgram??row),build:'2160028'}]));
  const commands=[109002413,109002410].map((id,index)=>{
    const element=objects.find(o=>o.data.fields.elementConfigId===id);
    return compileCnNativeActorPropertyInjection({scenario,element,layerCount:1,index:0,
      event:{id:`grade-${id}`,actorId:'summer',targetEntityId:'summer',actionId:null,timeMs:0,sourceSequencePath:[0,0,index],targetRandomSamples:{0:0}},
      evaluate:(id,parameters)=>evaluateCnNativeFormula({program:programs.get(id),parameters,resolveProperty:()=>6}),
      clock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:scenario.sourceSnapshot.id,stepMs:20}}).command;
  });
  const snapshot=compileCnIndependentAttributeSnapshots({scenario,requests:[{kind:'independent-skill-request',instanceId:'birth',actorId:'summer',timeMs:20,sourceSequencePath:[1,2,0]}],
    effectTimeline:createEffectRuntimeTimeline({scenario,generatedCommands:commands}),
    policy:{policy:'preloaded-shared-world-reference',attributeSnapshotPolicy:'creation-actor-battle-properties'}}).journal[0];
  expect(snapshot.modifiers).toHaveLength(1);expect(snapshot.modifiers[0]).toMatchObject({attributeId:21,valueRaw:2000});
  expect(snapshot.modifiers[0].effectId).toContain('109002413');
});
it('does not apply an owner ATK gain after birth to the existing A5 instance',async()=>{
  const x=await make(0,4300,5000),core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  const run=core.simulate(x);
  expect(hits(run,'a5').map(h=>h.delta)).toEqual(Array(8).fill(160));
  expect(hits(run,'later-a1').map(h=>h.delta)).toEqual([208]);
  const snapshots=run.trace.cnCombat.cnIndependentAttributeSnapshots;
  expect(snapshots).toHaveLength(1);expect(snapshots[0].modifiers.some(m=>m.attributeId===1)).toBe(false);
  delete x.cnCombatContract.independentPrograms.attributeSnapshotPolicy;
  expect(()=>core.simulate(x)).toThrow('fixed panels');
});
it('retains copied ATK values after the owner buff expires, while later main damage uses live values',async()=>{
  const x=await make(4000,0,8300),run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x);
  const cn=run.trace.cnCombat,snapshot=cn.cnIndependentAttributeSnapshots[0],gain=cn.cnActorPropertyEffects[0];
  expect(snapshot.timeMs).toBeLessThan(gain.timeMs+8000);
  expect(hits(run,'a5')[0].timeMs).toBeGreaterThanOrEqual(gain.timeMs+8000);
  expect(hits(run,'a5').map(h=>h.delta)).toEqual(Array(8).fill(166));
  expect(hits(run,'later-a1').map(h=>h.delta)).toEqual([200]);
  expect(snapshot.modifiers).toMatchObject([{attributeId:1,bucket:'dynamicPercent',valueRaw:400,stacks:1}]);
  const report=createCnResultReport(run);
  expect(report.effects.independentAttributeSnapshots).toHaveLength(1);
  expect(report.independentSkillRequests[0].attributeSnapshot.id).toBe(snapshot.id);
  expect(report.scope).toContain('创建时属性快照');
});
