import {it,expect} from 'vitest';
import normal from '../../data/cnPlanningSupportedNormal.json';
import a5 from '../../../fixtures/client-intake/cn-xiaoyu-a5-program-2160028.json';
import control from '../../../fixtures/client-intake/cn-xiaoyu-a5-control-2160028.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

it('runs a terminal A5 independent tail after the four real predecessor bridges',()=>{
  const input=createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),template:normal,
    actions:[0,600,1500,2600].map((startMs,i)=>createCnPlanningActionDraft({id:`a${i+1}`,skillId:10101001,startMs})),
    teamSlots:[{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE}});
  const c=input.cnCombatContract,skill=a5.skillCatalog.skills.find(s=>s.skillId===10101005);
  for(const catalog of [input.gameData.heroBundles[0],c.nativeSkillBindings.catalog]) {
    catalog.skills=catalog.skills.filter(s=>s.skillId!==10101005);catalog.controls=catalog.controls.filter(s=>s.skillId!==10101005);
    catalog.skills.push(structuredClone(skill));catalog.controls.push(structuredClone(control));
  }
  const program=a5.catalog.programs[0];
  c.automaticActionPrograms.templates=c.automaticActionPrograms.templates.filter(t=>t.skillId!==10101005);
  c.actionLayerBindings.catalog.programs=c.actionLayerBindings.catalog.programs.filter(p=>p.controlId!==10101005);
  c.automaticActionPrograms.templates.push({ownerKey:'hero:101010',skillId:10101005,program,
    selectedOrdinals:[7,...a5.selectedOrdinals],interruptAtEnd:true,
    initialOwnClockByOrdinal:Object.fromEntries(a5.selectedOrdinals.map(i=>[i,-1])),
    recoveryIdsBySource:Object.fromEntries(a5.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7005']))});
  const objects=[...new Map([...c.targetInjections.objects,...a5.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.targetInjections.objects=objects;c.actionLayerBindings.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
  c.actionLayerBindings.catalog.programs.push(program);
  const bridge=c.automaticActionPrograms.templates.find(t=>t.skillId===10101004).program.instructions.find(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge.rawValue===0);
  c.automaticActionBridges.inputs.push({actionId:'a4',ordinal:bridge.ordinal,timeMs:3500});
  c.automaticActionBridges.successors.push({sourceActionId:'a4',actionId:'a5',durationMs:600,skillLevel:1});
  c.independentPrograms={policy:'preloaded-terminal-tail-reference',stepMs:20};
  c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{
    'a5:frame:31:instruction:8:own:0:mark:0':true}};
  input.project.time.durationMs=10000;
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),run=core.simulate(input);
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005]);
  const hits=run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId==='a5'&&d.trackKey==='enemyHpDamage');
  expect(hits.map(h=>h.delta)).toEqual(Array(8).fill(160));
  expect(hits.some(h=>h.timeMs>4100)).toBe(true);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.map(e=>e.after)).toEqual([1]);
  const followed=structuredClone(input);
  followed.project.actions.push({...followed.project.actions[0],id:'later-main',startMs:8000,durationMs:600});
  expect(()=>core.simulate(followed)).toThrow('final action');
  delete c.automaticWindMarks.admissionById;
  expect(()=>core.simulate(input)).toThrow('native admission');
});
