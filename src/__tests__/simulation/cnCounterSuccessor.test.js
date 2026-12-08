import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-counter-successor-2160028.json';
import a1 from '../../../fixtures/client-intake/cn-xiaoyu-a1-program-2160028.json';
import burst from '../../../fixtures/client-intake/cn-xiaoyu-burst-heavy-program-2160028.json';
import layers from '../../../fixtures/client-intake/cn-xiaoyu-layer-injections-2160028.json';
import trigger from '../../../fixtures/client-intake/cn-xiaoyu-full-counter-condition-2160028.json';
import bond from '../../../fixtures/client-intake/cn-xiaoyu-bond-skill-indices-2160028.json';
import damage from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import heavy from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
import listenerProgram from '../../../fixtures/client-intake/cn-xiaoyu-heavy-listener-program-2160028.json';
import passive from '../../../fixtures/client-intake/cn-xiaoyu-atk-passive-2160028.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it('expands the real full-counter cast into executed heavy hits and its start effects',()=>{
  const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[source.heroBundle]}});
  const project={schemaVersion:1,id:'counter-cast',name:'counter cast',time:{unit:'ms',fps:60,durationMs:6000},
    actors:[{id:'a',characterId:101010,level:50,initialEnergy:0,stats:{maxSp:100},baselineSource:'explicit-test'}],
    enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:100000,maxToughness:1000,initialToughness:1000}},
    actions:[{id:'normal',type:'skill',actorId:'a',targetId:'e',skillId:10101001,skillLevel:1,startMs:0,durationMs:3000}]};
  const objects=[...new Map([...source.objects,...bond.objects,...trigger.dispelObjects].map(o=>[o.source.assetPath+'|'+o.source.localId,o])).values()];
  const program=burst.programs[0],ordinals=[95,83,84,85,86,87];
  const catalog={...burst,programs:[a1.catalog.programs[0],program]};
  const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
    nativeSkillBindings:{catalog:heavy.catalog,ownedByActor:{a:{complete:true,levels:{10101001:1}}}},
    automaticBuffSkillIndices:true,
    actionLayerBindings:{catalog,objects,formulas:[],skillAvailabilityByActor:{a:{10101010:true,10101001:true,10101042:true}}},
    automaticActionPrograms:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,templates:[
      {ownerKey:'hero:101010',skillId:10101001,program:a1.catalog.programs[0],selectedOrdinals:[],recoveryIdsBySource:{}},
      {ownerKey:'hero:101010',skillId:10101010,program,selectedOrdinals:ordinals,recoveryIdsBySource:Object.fromEntries(objects.map(o=>[o.key,'7001'])),
        initialOwnClockByOrdinal:Object.fromEntries(ordinals.map(i=>[i,-1]))}]},
    layerInjections:Array.from({length:20},(_,i)=>({id:`gain-${i}`,build:'2160028',actorId:'a',actionId:'normal',timeMs:100+i*80,
      sourceSequencePath:[i],element:layers.objects.find(o=>o.data.fields.elementConfigId===101010189),targets:[objects.find(o=>o.data.fields.elementConfigId===101010115)],
      formulas:layers.formulas,selfHeroGrade:0,randomSample:5000})),
    counterTriggers:{executeIndexDispel:true,objects,formulas:[trigger.program],catalog:burst,
      listeners:[{id:'listener',element:trigger.trigger,actorId:'a',startMs:0,endMs:6000,lastTriggerTimeSeconds:0,ownedSkillControls:{10101010:10101010}}],
      events:[{id:'full',listenerId:'listener',actorId:'a',actionId:'normal',eventType:10,timeMs:2000,battleTimeSeconds:2,sourceSequencePath:[30]}],
      successors:[{eventId:'full',actionId:'burst',durationMs:1500,skillLevel:1}]},
    targetInjections:{objects,formulas:[damage.formulaProgram],events:[],contextsByActor:{a:{damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,
      formulaContext:{selfActorId:'a',sourceActorId:'a',sourceHeroGrade:0}},weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
  const run=core.simulate({project,cnCombatContract:contract});
  expect(run.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(run.trace.cnCombat.cnCounterTriggers.requests.find(r=>r.kind==='cast-skill')).toMatchObject({executionStatus:'expanded-action',actionId:'burst'});
  const hits=run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits).toHaveLength(5);
  expect(hits.reduce((n,h)=>n+h.delta,0)).toBeGreaterThan(0);
  expect(resolveActiveEffectsAt(run.simulation.effectTimeline,2010,{targetKind:'actor',targetId:'a',calculatorOnly:true})
    .filter(e=>e.effectId.startsWith('cn-native-counter:'))).toHaveLength(0);
  expect(run.trace.cnCombat.cnBuffSkillIndices.journal.some(j=>j.operation==='apply-partial'&&j.timeMs===2000)).toBe(true);
  expect(project.actions).toHaveLength(1);
  const insufficient=structuredClone(contract);insufficient.layerInjections.pop();
  expect(()=>core.simulate({project,cnCombatContract:insufficient})).toThrow('actually triggered');
  const stale=structuredClone(contract);
  stale.layerInjections.push({...stale.layerInjections[0],id:'stale-after-cut',timeMs:2500,sourceSequencePath:[31]});
  expect(()=>core.simulate({project,cnCombatContract:stale})).toThrow('beyond the cut');
  const automatic=structuredClone(contract),autoProject=structuredClone(project);
  autoProject.actions[0].skillId=10101010;
  automatic.automaticActionPrograms.formRouting='skill-index-state';
  automatic.automaticActionPrograms.templates.push({ownerKey:'hero:101010',skillId:10101010,program:listenerProgram.programs[0],selectedOrdinals:[21,22],recoveryIdsBySource:{}});
  automatic.actionLayerBindings.catalog.programs.push(listenerProgram.programs[0]);
  automatic.actionLayerBindings.objects.push(trigger.trigger);
  automatic.layerInjections.forEach((e,i)=>{e.timeMs=100+i*40;});
  delete automatic.counterTriggers.listeners;
  delete automatic.counterTriggers.events;
  Object.assign(automatic.counterTriggers,{listenerSource:'action-own-receipts',eventSource:'listener-acquisition',cooldownInitialization:'native-reset',
    ownedSkillControlsByActor:{a:{10101010:10101010}},successors:[{eventId:'normal:start:22:listener:0:after-get',actionId:'burst',durationMs:1500,skillLevel:1}]});
  const auto=core.simulate({project:autoProject,cnCombatContract:automatic});
  expect(auto.trace.cnCombat.cnCounterTriggers.events).toHaveLength(2);
  expect(auto.trace.cnCombat.cnCounterTriggers.journal.map(j=>j.triggered)).toEqual([false,true]);
  expect(auto.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(auto.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(5);
  const natural=structuredClone(automatic),naturalProject=structuredClone(autoProject);
  delete natural.layerInjections;
  // Five real own windows gain 25 per heavy. The old terminal-frame double
  // injection incorrectly made two heavies sufficient for the 100 threshold.
  naturalProject.actions=Array.from({length:4},(_,i)=>({...naturalProject.actions[0],id:`heavy-${i+1}`,startMs:i*1500,durationMs:1400}));
  naturalProject.time.durationMs=9000;
  const form0=natural.automaticActionPrograms.templates.find(t=>t.skillId===10101010&&t.program.formIndex===0);
  form0.selectedOrdinals=[20,21,22,6,7,8,9,10];
  form0.recoveryIdsBySource=Object.fromEntries(objects.map(o=>[o.key,'7001']));
  form0.initialOwnClockByOrdinal=Object.fromEntries(form0.selectedOrdinals.map(i=>[i,-1]));
  const form1={...structuredClone(form0),program:listenerProgram.programs[1],selectedOrdinals:[60,61,62,45,46,47,48,49]};
  form1.initialOwnClockByOrdinal=Object.fromEntries(form1.selectedOrdinals.map(i=>[i,-1]));
  natural.automaticActionPrograms.templates.push(form1);
  natural.actionLayerBindings.catalog.programs.push(listenerProgram.programs[1]);
  natural.actionLayerBindings.formulas=layers.formulas;
  natural.actionLayerBindings.gradeByActor={a:0};
  natural.actionLayerBindings.randomSource={policy:'seeded-reference',seed:12345};
  natural.counterTriggers.successors=[{eventId:'heavy-4:start:62:listener:0:after-get',actionId:'burst',durationMs:1500,skillLevel:1}];
  const naturallyCharged=core.simulate({project:naturalProject,cnCombatContract:natural});
  expect(naturallyCharged.trace.cnCombat.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,0,1,2]);
  expect(naturallyCharged.trace.cnCombat.cnCounterTriggers.journal.map(j=>j.triggered)).toEqual([false,false,false,false,false,false,false,true]);
  expect(naturallyCharged.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(naturallyCharged.trace.cnCombat.cnLayerInjections.filter(j=>j.applied).reduce((sum,j)=>sum+j.amount.value,0)).toBe(100);
  expect(naturallyCharged.trace.cnCombat.cnLayerInjections.every(j=>j.randomSource?.policy==='seeded-reference')).toBe(true);
  expect(core.simulate({project:naturalProject,cnCombatContract:natural}).trace.cnCombat.cnLayerInjections)
    .toEqual(naturallyCharged.trace.cnCombat.cnLayerInjections);
  const mixedRandom=structuredClone(natural);mixedRandom.actionLayerBindings.randomSamples={};
  expect(()=>core.simulate({project:naturalProject,cnCombatContract:mixedRandom})).toThrow('without manual samples');
  const opening=structuredClone(natural),openingProject=structuredClone(project);
  openingProject.actions=[{...project.actions[0],id:'prep',durationMs:900},
    {...project.actions[0],id:'opening',skillId:10101010,startMs:1000,durationMs:2000}];
  opening.layerInjections=contract.layerInjections.map((e,i)=>({...e,actionId:'prep',timeMs:100+i*40}));
  opening.counterTriggers.successors=[{eventId:'opening:start:21:listener:0:after-get',actionId:'burst',durationMs:1500,skillLevel:1}];
  const atStart=core.simulate({project:openingProject,cnCombatContract:opening});
  expect(atStart.trace.cnCombat.cnCounterTriggers.journal.map(j=>[j.timeMs,j.triggered])).toEqual([[1000,true]]);
  expect(atStart.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(atStart.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(5);
  expect(atStart.trace.cnCombat.cnActionProgramRuns.receipts.filter(r=>r.actionId==='opening').map(r=>r.ordinal)).toEqual([21]);
  expect(openingProject.actions[1].durationMs).toBe(2000);
  const invalidZero=structuredClone(openingProject);invalidZero.actions[1].durationMs=0;
  expect(()=>core.simulate({project:invalidZero,cnCombatContract:opening})).toThrow();
  const semantic=structuredClone(natural);
  semantic.counterTriggers.successors=[{sourceActionId:'heavy-4',actionId:'burst',durationMs:1500,skillLevel:1}];
  const semanticRun=core.simulate({project:naturalProject,cnCombatContract:semantic});
  expect(semanticRun.trace.cnCombat.threeValue).toEqual(naturallyCharged.trace.cnCombat.threeValue);
  const powered=structuredClone(semantic);
  powered.automaticActorProperties=true;
  powered.actionLayerBindings.objects.push(passive.object);
  powered.actionLayerBindings.formulas.push(passive.formula);
  for(const t of powered.automaticActionPrograms.templates.filter(t=>t.skillId===10101010))
    t.selectedOrdinals.push(t.program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010207)).ordinal);
  const poweredRun=core.simulate({project:naturalProject,cnCombatContract:powered});
  expect(poweredRun.trace.cnCombat.cnActorPropertyEffects).toHaveLength(5);
  expect(poweredRun.trace.cnCombat.cnActorPropertyEffects.every(e=>e.valueRaw===400&&e.grade===0)).toBe(true);
  const totalDamage=r=>r.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
  expect(totalDamage(poweredRun)).toBeGreaterThan(totalDamage(semanticRun));
  const semanticOpening=structuredClone(opening);
  semanticOpening.counterTriggers.successors=[{sourceActionId:'opening',actionId:'burst',durationMs:1500,skillLevel:1}];
  expect(core.simulate({project:openingProject,cnCombatContract:semanticOpening}).trace.cnCombat.threeValue).toEqual(atStart.trace.cnCombat.threeValue);
  semantic.counterTriggers.successors[0].eventId='conflict';
  expect(()=>core.simulate({project:naturalProject,cnCombatContract:semantic})).toThrow('exactly one');
  const cultivationProject=structuredClone(naturalProject),cultivationContract=structuredClone(natural);
  cultivationProject.actors[0].cultivation={grade:0};cultivationContract.actorGradeSource='scenario-actors';
  delete cultivationContract.actionLayerBindings.gradeByActor;
  const sharedGrade=core.simulate({project:cultivationProject,cnCombatContract:cultivationContract});
  expect(sharedGrade.trace.cnCombat.threeValue).toEqual(naturallyCharged.trace.cnCombat.threeValue);
});

