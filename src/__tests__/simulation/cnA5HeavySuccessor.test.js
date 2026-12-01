import {it,expect} from 'vitest';
import normal from '../../data/cnPlanningSupportedNormal.json';
import wind from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json';
import {buildSpecialHeavyInput,loadSpecialHeavyCooldownSources} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';

it('routes A5 heavy input through its real window while keeping the already-born tail snapshot',async()=>{
  const x=createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),template:normal,
    actions:[0,600,1500,2600,3500].map((startMs,i)=>createCnPlanningActionDraft({id:`a${i+1}`,skillId:10101001,startMs})),
    teamSlots:[{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE}});
  const heavy=projectCnPlanningSourceData(await buildSpecialHeavyInput(0),x.gameData.sourceSnapshot.id),c=x.cnCombatContract,h=heavy.cnCombatContract,actorId=x.project.actors[0].id;
  x.gameData.heroBundles=heavy.gameData.heroBundles;c.nativeSkillBindings=h.nativeSkillBindings;
  c.automaticActorProperties=true;
  c.independentPrograms={policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:4,
    entityOrder:'main-before-independent-birth-order',attributeSnapshotPolicy:'creation-actor-battle-properties'};
  c.automaticActionPrograms.templates.push(h.automaticActionPrograms.templates[0]);
  c.actionLayerBindings.catalog.programs.push(h.automaticActionPrograms.templates[0].program);
  const a5=c.automaticActionPrograms.templates.find(t=>t.skillId===10101005);
  const bridge=a5.program.instructions.find(i=>i.fields?.skillId===10101042&&i.fields.bridge?.rawValue===3);
  a5.selectedOrdinals.push(bridge.ordinal);
  const objects=[...new Map([...h.actionLayerBindings.objects,...c.actionLayerBindings.objects,...wind.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;
  c.actionLayerBindings.formulas=h.actionLayerBindings.formulas;c.targetInjections.formulas=h.targetInjections.formulas;
  c.automaticActionPrograms.freezeFeedback.objects=objects;
  c.automaticBulletBirths.catalog.bullets.push(...h.automaticBulletBirths.catalog.bullets);
  c.automaticBulletBirths.templates.push(...h.automaticBulletBirths.templates);
  c.automaticBulletBirths.descendants={maxDepth:4,maxInstances:16};
  c.automaticActionBridges.cooldownSources=projectCnPlanningSourceData(await loadSpecialHeavyCooldownSources(),x.gameData.sourceSnapshot.id);
  c.automaticWindConsumption={damageByActor:{[actorId]:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}};
  c.automaticWindMarks.refundObserver={injectionPolicy:'native-synchronous-execute',admissionByTriggerId:{},
    stackSource:wind.objects.find(o=>o.data.fields.elementConfigId===750),controllingActorPolicy:'single-actor-reference',
    clock:{policy:'stationary-unscaled-reference',phaseOrder:'after-source-events',stepMs:20}};
  const core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  const before=core.simulate(x);
  const window=before.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='a5'&&w.ordinal===bridge.ordinal);
  const timeMs=window.observedUpdateTimes[0];
  c.automaticActionBridges.inputs.push({actionId:'a5',ordinal:bridge.ordinal,timeMs,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:'a5',actionId:'special-heavy',durationMs:4000,skillLevel:1});
  const unbound=core.simulate(x);
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(unbound.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  const run=core.simulate(x),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005,10101042]);
  expect(run.compilation.scenario.actions.find(a=>a.id==='a5').endMs).toBe(timeMs);
  const tail=cn.threeValue.runtimeDeltas.filter(d=>d.actionId==='a5'&&d.trackKey==='enemyHpDamage');
  expect(tail.map(d=>d.delta)).toEqual(Array(8).fill(160));
  expect(tail.some(d=>d.timeMs>timeMs)).toBe(true);
  expect(cn.cnActorPropertyEffects).toHaveLength(1);
  expect(cn.cnIndependentAttributeSnapshots[0].modifiers.some(m=>m.attributeId===1)).toBe(false);
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>[e.actionId,e.count])).toEqual([['special-heavy',1]]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(0);
  expect(cn.cnUnhandledTargetEffects.some(e=>e.sourceKey.endsWith('ast_101010133.asset|0')&&e.type==='ConfigTDisplacementElementParams')).toBe(true);
  expect(cn.cnUnhandledTargetEffects.some(e=>e.type==='ConfigTFreezeFrameElementParams')).toBe(false);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)).toBe(5500);
});
