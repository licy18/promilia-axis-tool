import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-e-source-2160028.json';
import damage from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import qSource from '../../../fixtures/client-intake/cn-xiaoyu-q-hit-windows-2160028.json';
import qHero from '../../../fixtures/client-intake/cn-xiaoyu-headless-source-2160028.json';
import lightSource from '../../../fixtures/client-intake/cn-xiaoyu-light-acquisition-2160028.json';
import passive from '../../../fixtures/client-intake/cn-xiaoyu-atk-passive-2160028.json';
import bond from '../../../fixtures/client-intake/cn-xiaoyu-bond-skill-indices-2160028.json';
import qObjects from '../../../fixtures/client-intake/cn-xiaoyu-q-injection-objects-2160028.json';
import currentSource from '../../../fixtures/client-intake/cn-xiaoyu-current-source-2243147.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it('runs every E injection window from current source, with source skill levels and explicit pending effects',()=>{
  const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[source.heroBundle]}});
  const project={id:'xiaoyu-e',name:'E',schemaVersion:1,time:{unit:'ms',fps:60,durationMs:5000},
    actors:[{id:'a',characterId:101010,level:50,initialEnergy:0,stats:{maxSp:100},baselineSource:'explicit-test'}],
    enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:100000,maxToughness:10000,initialToughness:10000}},
    actions:[{id:'e-cast',type:'skill',actorId:'a',targetId:'e',skillId:10101012,skillLevel:1,startMs:0,durationMs:4800}]};
  const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
    nativeSkillBindings:{catalog:source.skillCatalog,levelSource:'scenario-actions'},
    automaticActionPrograms:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,
      templates:[{ownerKey:'hero:101010',skillId:10101012,program:source.catalog.programs[0],selectionPolicy:'source-injections',
        initialOwnClockByOrdinal:Object.fromEntries(source.catalog.programs[0].instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
        recoveryIdsBySource:Object.fromEntries(source.objects.map(o=>[o.key,'7012']))}]},
    actionLayerBindings:{catalog:source.catalog,objects:source.objects,formulas:[]},
    targetInjections:{objects:source.objects,formulas:[damage.formulaProgram],events:[],contextsByActor:{a:{damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,
      formulaContext:{selfActorId:'a',sourceActorId:'a',sourceHeroGrade:0}},weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
  const run=core.simulate({project,cnCombatContract:contract});
  const hits=r=>r.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta);
  expect(hits(run)).toEqual([500,500,500,300,300,300,300,300]);
  expect(run.trace.cnCombat.cnUnhandledActionEffects.some(e=>e.sourceKey.includes('101010209'))).toBe(true);
  expect(run.trace.cnCombat.cnActionProgramRuns.unhandled.some(e=>e.ordinal===14)).toBe(true);
  const max=structuredClone(project);max.actions[0].skillLevel=12;
  expect(hits(core.simulate({project:max,cnCombatContract:contract}))).toEqual([1050,1050,1050,630,630,630,630,630]);
  const bad=structuredClone(contract);bad.automaticActionPrograms.templates[0].selectedOrdinals=[6];
  expect(()=>core.simulate({project,cnCombatContract:bad})).toThrow('mix manual ordinals');
  const light=structuredClone(contract),lightDamage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1};
  light.automaticLightConsumption={contextsByActor:{a:{damage:lightDamage,realDamage:{mode:'real',attack:1000}}}};
  const empty=core.simulate({project,cnCombatContract:light});
  expect(empty.trace.cnCombat.cnLightConsumptions.journal.map(j=>j.consumed)).toEqual([0]);
  const sourceIdentity={asset:'explicit-light-acquisition',localId:'0'};
  light.markTransitions=[{id:'light-one',element:'light',count:1,timeMs:0,sourceActionId:'e-cast',sourceActorId:'a',sourceIdentity,sourceSequencePath:[0]}];
  light.markPeriodicWindows=[{id:'holding',transitionId:'light-one',element:'light',count:1,timeMs:0,firstTickTimeMs:5000,endTimeMs:5000,timingPolicy:'fixed-interval-reference',
    includeEndTick:false,actorId:'a',actionId:'e-cast',sourceIdentity,sourceSequencePath:[0],damage:lightDamage}];
  const consumed=core.simulate({project,cnCombatContract:light});
  expect(consumed.trace.cnCombat.cnLightConsumptions.journal).toMatchObject([{before:1,consumed:1,after:0}]);
  expect(hits(consumed).reduce((a,b)=>a+b,0)).toBe(3700);
  expect(consumed.trace.cnCombat.cnUnhandledActionEffects.some(e=>e.sourceKey.includes('101010209'))).toBe(false);
  const consumeTime=consumed.trace.cnCombat.cnLightConsumptions.journal[0].timeMs;
  const multi=structuredClone(light);multi.markTransitions[0].count=2;
  multi.markPeriodicWindows=[{...light.markPeriodicWindows[0],count:2,countsFromState:true,
    ticks:[{timeMs:consumeTime,sourceSequencePath:[0]}]}];
  const beforeTick=core.simulate({project,cnCombatContract:multi});
  expect(beforeTick.trace.cnCombat.cnLightConsumptions.journal).toMatchObject([{before:2,consumed:1,after:1}]);
  expect(hits(beforeTick).reduce((a,b)=>a+b,0)).toBe(3720);
  multi.markPeriodicWindows[0].ticks[0].sourceSequencePath=[999];
  expect(hits(core.simulate({project,cnCombatContract:multi})).reduce((a,b)=>a+b,0)).toBe(3710);
  multi.markTransitions[0].count=1;multi.markPeriodicWindows[0].count=1;
  expect(hits(core.simulate({project,cnCombatContract:multi})).reduce((a,b)=>a+b,0)).toBe(3700);
  const qCore=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',
    heroBundles:[{...source.heroBundle,skills:[...source.heroBundle.skills,...qHero.skills]}]}});
  const qeProject=structuredClone(project);qeProject.actors[0].initialEnergy=100;qeProject.actions[0].startMs=200;
  qeProject.actions.unshift({id:'q',type:'skill',actorId:'a',targetId:'e',skillId:10101013,skillLevel:1,startMs:0,durationMs:100});
  const qe=structuredClone(light);delete qe.markTransitions;
  qe.actionCosts={policy:'source-base-sp-cost'};
  qe.actionLayerBindings.objects.push(...lightSource.objects,passive.object);
  qe.actionLayerBindings.gradeByActor={a:4};qe.actionLayerBindings.formulas=bond.formulas;
  qe.actionLayerBindings.catalog.programs.push(qSource.catalog.programs[0]);
  qe.nativeSkillBindings.catalog.skills.push(...qSource.skillCatalog.skills);
  const qInstruction=qSource.catalog.programs[0].instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010221));
  qe.automaticActionPrograms.templates.push({ownerKey:'hero:101010',skillId:10101013,program:qSource.catalog.programs[0],selectedOrdinals:[qInstruction.ordinal],recoveryIdsBySource:{}});
  const gainId=`q:start:${qInstruction.ordinal}:light:1`;
  qe.automaticLightMarks={policy:'admitted-acquisition-before-first-decay',initialLightCount:0,admissionById:{[gainId]:true}};
  qe.markPeriodicWindows=[{...light.markPeriodicWindows[0],transitionId:gainId,timeMs:20,countsFromState:true,ticks:[],actionId:'q'}];
  const acquired=qCore.simulate({project:qeProject,cnCombatContract:qe});
  expect(acquired.trace.cnCombat.cnLightConsumptions.journal).toMatchObject([{kind:'gain',before:0,after:1},{before:1,consumed:1,after:0}]);
  expect(hits(acquired).reduce((a,b)=>a+b,0)).toBe(3700);
  qe.actionLayerBindings.gradeByActor.a=3;qe.markPeriodicWindows=[];
  expect(hits(qCore.simulate({project:qeProject,cnCombatContract:qe})).reduce((a,b)=>a+b,0)).toBe(3000);
  qe.actionLayerBindings.gradeByActor.a=4;qe.automaticLightMarks.admissionById[gainId]=false;
  const rejected=qCore.simulate({project:qeProject,cnCombatContract:qe});
  expect(rejected.trace.cnCombat.cnLightConsumptions.journal[0]).toMatchObject({kind:'gain',admitted:false,after:0});
  expect(hits(rejected).reduce((a,b)=>a+b,0)).toBe(3000);
  const callbacks=structuredClone(light);
  callbacks.markPeriodicWindows=[{...light.markPeriodicWindows[0],countsFromState:true,additionalHitClock:{
    source:lightSource.objects.find(o=>o.data.fields.elementConfigId===950),initialIntervalSeconds:0,initialReady:true,
    steps:[{kind:'after-damage',timeMs:300,sourceSequencePath:[999],damageEventId:'explicit-E-hit',targetId:'e'},
      {kind:'update',timeMs:5000,sourceSequencePath:[1000],deltaSeconds:5}]}}];
  expect(hits(core.simulate({project,cnCombatContract:callbacks})).reduce((a,b)=>a+b,0)).toBe(3710);
  const settled=structuredClone(light);
  settled.markPeriodicWindows=[{...light.markPeriodicWindows[0],countsFromState:true,ticks:[]}];
  settled.lightAfterDamage={policy:'positive-normal-hp-damage-reference',windowId:'holding',
    source:lightSource.objects.find(o=>o.data.fields.elementConfigId===950),initialIntervalSeconds:0,initialReady:true,updates:[]};
  const settledRun=core.simulate({project,cnCombatContract:settled});
  expect(hits(settledRun).reduce((a,b)=>a+b,0)).toBe(3710);
  expect(settledRun.trace.cnCombat.cnLightConsumptions.settledHitSchedule.ticks).toHaveLength(1);
  expect(settledRun.trace.cnCombat.cnLightConsumptions.settledHitSchedule.ticks[0].damageEventId).toContain('e-cast');
  const ignored=structuredClone(settled);
  ignored.targetInjections.objects.filter(o=>o.source.type==='ConfigTDamageElementParams').forEach(o=>{o.data.fields.ignoreDamageEvent=true;});
  expect(hits(core.simulate({project,cnCombatContract:ignored})).reduce((a,b)=>a+b,0)).toBe(3700);
  const merged=structuredClone(settled);
  merged.markTransitions.push({...merged.markTransitions[0],id:'merge-second',timeMs:400,count:2,sourceSequencePath:[4]});
  const mergedRun=core.simulate({project,cnCombatContract:merged});
  expect(mergedRun.trace.cnCombat.cnLightConsumptions.journal).toMatchObject([{before:2,consumed:1,after:1}]);
  expect(mergedRun.trace.cnCombat.cnLightConsumptions.settledHitSchedule.ticks).toHaveLength(1);
  expect(hits(mergedRun).reduce((a,b)=>a+b,0)).toBe(3710);
  const recreated=structuredClone(settled);
  recreated.markTransitions.push({...recreated.markTransitions[0],id:'new-instance',timeMs:2000,count:1,sourceSequencePath:[4]});
  expect(()=>core.simulate({project,cnCombatContract:recreated})).toThrow('recreated instance');
  const instances=structuredClone(settled),twice=structuredClone(project);
  twice.time.durationMs=25000;
  twice.actions.push({...twice.actions[0],id:'second-e',startMs:20000});
  instances.markTransitions.push({...instances.markTransitions[0],id:'new-light',timeMs:20000,sourceActionId:'second-e',sourceSequencePath:[0]});
  instances.markPeriodicWindows.push({...instances.markPeriodicWindows[0],id:'holding-second',transitionId:'new-light',timeMs:20000,endTimeMs:25000,actionId:'second-e'});
  instances.lightAfterDamage=[instances.lightAfterDamage,{...structuredClone(instances.lightAfterDamage),windowId:'holding-second'}];
  const separate=core.simulate({project:twice,cnCombatContract:instances});
  expect(hits(separate).reduce((a,b)=>a+b,0)).toBe(7420);
  expect(Object.values(separate.trace.cnCombat.cnLightConsumptions.settledHitSchedulesByWindow).map(s=>s.ticks.length)).toEqual([1,1]);
  instances.lightAfterDamage.push({...instances.lightAfterDamage[0]});
  expect(()=>core.simulate({project:twice,cnCombatContract:instances})).toThrow('nonoverlapping');
  const boundary=structuredClone(settled);
  const firstHitTime=run.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage').timeMs;
  boundary.markTransitions.push({...boundary.markTransitions[0],id:'clear-old',timeMs:firstHitTime,count:0,sourceSequencePath:[0]},
    {...boundary.markTransitions[0],id:'gain-new',timeMs:firstHitTime,count:1,sourceSequencePath:[0,1]});
  boundary.markPeriodicWindows[0].endTimeMs=firstHitTime;
  boundary.markPeriodicWindows[0].endSourceSequencePath=[0];
  boundary.markPeriodicWindows.push({...settled.markPeriodicWindows[0],id:'new-window',transitionId:'gain-new',timeMs:firstHitTime,sourceSequencePath:[0,1]});
  boundary.lightAfterDamage=[{...settled.lightAfterDamage,initialReady:false},{...settled.lightAfterDamage,windowId:'new-window'}];
  const sameFrame=core.simulate({project,cnCombatContract:boundary});
  expect(hits(sameFrame).reduce((a,b)=>a+b,0)).toBe(3710);
  expect(Object.keys(sameFrame.trace.cnCombat.cnLightConsumptions.settledHitSchedulesByWindow)).toEqual(['new-window']);
  const reversed=structuredClone(boundary);reversed.lightAfterDamage.reverse();
  expect(hits(core.simulate({project,cnCombatContract:reversed}))).toEqual(hits(sameFrame));
  delete boundary.markPeriodicWindows[0].endSourceSequencePath;
  expect(()=>core.simulate({project,cnCombatContract:boundary})).toThrow('recreated instance');
  const autoWindows=structuredClone(settled);
  autoWindows.automaticLightAfterDamage={policy:'positive-normal-hp-damage-reference',actorId:'a',damage:lightDamage,
    source:lightSource.objects.find(o=>o.data.fields.elementConfigId===950),initialIntervalSeconds:0,initialReady:true,updates:[]};
  delete autoWindows.lightAfterDamage;delete autoWindows.markPeriodicWindows;
  autoWindows.markTransitions.push({...autoWindows.markTransitions[0],id:'reacquired',timeMs:20000,sourceActionId:'second-e',sourceSequencePath:[0]});
  const inferred=core.simulate({project:twice,cnCombatContract:autoWindows});
  expect(hits(inferred).reduce((a,b)=>a+b,0)).toBe(7420);
  expect(inferred.trace.cnCombat.cnLightConsumptions.instances).toHaveLength(2);
  expect(inferred.trace.cnCombat.cnLightConsumptions.instances.every(w=>w.endSourceSequencePath?.length>0)).toBe(true);
  const autoBoundary=structuredClone(autoWindows);autoBoundary.markTransitions=boundary.markTransitions;
  expect(hits(core.simulate({project,cnCombatContract:autoBoundary})).reduce((a,b)=>a+b,0)).toBe(3710);
  const qAutoWindows=structuredClone(qe);delete qAutoWindows.markPeriodicWindows;
  qAutoWindows.automaticLightMarks.admissionById[gainId]=true;
  qAutoWindows.automaticLightAfterDamage=structuredClone(autoWindows.automaticLightAfterDamage);
  const qAuto=qCore.simulate({project:qeProject,cnCombatContract:qAutoWindows});
  expect(qAuto.trace.cnCombat.cnLightConsumptions.instances).toHaveLength(1);
  expect(hits(qAuto).reduce((a,b)=>a+b,0)).toBe(3710);
  const automaticClock=structuredClone(qAutoWindows);
  delete automaticClock.automaticLightAfterDamage.updates;
  automaticClock.automaticLightAfterDamage.clock={policy:'stationary-unscaled-reference',stepMs:20};
  const clockRun=qCore.simulate({project:qeProject,cnCombatContract:automaticClock});
  expect(hits(clockRun).reduce((a,b)=>a+b,0)).toBe(3710);
  expect(clockRun.trace.cnCombat.cnLightConsumptions.instances[0].clock).toMatchObject({policy:'stationary-unscaled-reference',stepMs:20});
  const rearmed=structuredClone(autoWindows);
  rearmed.markTransitions=[{...rearmed.markTransitions[0],count:5}];
  delete rearmed.automaticLightAfterDamage.updates;
  rearmed.automaticLightAfterDamage.clock={policy:'stationary-unscaled-reference',stepMs:20};
  const afterWait=core.simulate({project:twice,cnCombatContract:rearmed});
  expect(hits(afterWait).reduce((a,b)=>a+b,0)).toBe(7490);
  expect(afterWait.trace.cnCombat.cnLightConsumptions.settledHitSchedule.ticks).toHaveLength(2);
  expect(afterWait.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.delta>0&&d.timeMs>5000&&d.timeMs<20000)).toHaveLength(0);
  const longLight=structuredClone(qAutoWindows),longProject=structuredClone(qeProject);
  longProject.time.durationMs=60000;longProject.actions.find(a=>a.id==='e-cast').startMs=50000;
  Object.assign(longLight.automaticLightMarks,{policy:'admitted-acquisition-with-decay-updates',decaySource:lightSource.objects.find(o=>o.data.fields.elementConfigId===950),
    updates:[{id:'forty-seconds',timeMs:40020,sourceSequencePath:[1],deltaSeconds:40,admitted:true}]});
  const expired=qCore.simulate({project:longProject,cnCombatContract:longLight});
  expect(expired.trace.cnCombat.cnLightConsumptions.journal.map(j=>j.after)).toEqual([1,0,0]);
  expect(expired.trace.cnCombat.cnLightConsumptions.instances[0].endTimeMs).toBe(40020);
  expect(hits(expired).reduce((a,b)=>a+b,0)).toBe(3000);
  const autoDecay=structuredClone(longLight);delete autoDecay.automaticLightMarks.updates;
  autoDecay.automaticLightMarks.clock={policy:'stationary-unscaled-reference',stepMs:20};
  const autoExpired=qCore.simulate({project:longProject,cnCombatContract:autoDecay});
  expect(hits(autoExpired).reduce((a,b)=>a+b,0)).toBe(3000);
  expect(autoExpired.trace.cnCombat.cnLightConsumptions.instances[0].endTimeMs).toBeGreaterThanOrEqual(40020);
  expect(autoExpired.trace.cnCombat.cnLightConsumptions.instances[0].endTimeMs).toBeLessThan(40100);
  expect(autoExpired.trace.cnCombat.cnLightConsumptions.clock.quantization).toBe('float32-delta-to-Q16');
  autoDecay.automaticLightMarks.updates=[];
  expect(()=>qCore.simulate({project:longProject,cnCombatContract:autoDecay})).toThrow('without manual updates');
  automaticClock.automaticLightAfterDamage.updates=[];
  expect(()=>qCore.simulate({project:qeProject,cnCombatContract:automaticClock})).toThrow('without manual updates');
  autoWindows.markPeriodicWindows=[];
  expect(()=>core.simulate({project:twice,cnCombatContract:autoWindows})).toThrow('mix manually bound');
  const fullQE=structuredClone(qAutoWindows),fullProject=structuredClone(qeProject);
  fullProject.time.durationMs=14500;
  fullProject.actions.find(a=>a.id==='q').durationMs=9000;
  fullProject.actions.find(a=>a.id==='e-cast').startMs=9500;
  const fullObjects=[...new Map([...source.objects,...qObjects.objects].map(o=>[o.key,o])).values()];
  fullQE.actionLayerBindings.objects=fullObjects;fullQE.targetInjections.objects=fullObjects;
  fullQE.automaticActorProperties=true;fullQE.automaticBuffSkillIndices=true;
  fullQE.actionLayerBindings.formulas=[...bond.formulas,passive.formula];
  fullQE.actionLayerBindings.skillAvailabilityByActor={a:{10101010:true,10101001:true,10101042:true}};
  fullQE.targetInjections.propertyTagSource='element-types';
  fullQE.targetInjections.contextsByActor.a.damage.formulaContext.sourceHeroGrade=4;
  const qTemplate=fullQE.automaticActionPrograms.templates.find(t=>t.skillId===10101013);
  delete qTemplate.selectedOrdinals;qTemplate.selectionPolicy='source-injections';
  qTemplate.initialOwnClockByOrdinal=Object.fromEntries(qTemplate.program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1]));
  qTemplate.recoveryIdsBySource=Object.fromEntries(fullObjects.map(o=>[o.key,'7013']));
  fullQE.bondTimers={policy:'stationary-unscaled-reference',stepMs:20};
  delete fullQE.automaticLightAfterDamage.updates;
  fullQE.automaticLightAfterDamage.clock={policy:'stationary-unscaled-reference',stepMs:20};
  fullQE.automaticWindConsumption={damageByActor:{a:lightDamage}};
  fullQE.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,
    admissionById:{'q:start:53:buff:0:persistent-mark:0':true,'q:start:53:buff:0:persistent-mark:1':true}};
  const fullRun=qCore.simulate({project:fullProject,cnCombatContract:fullQE});
  const currentCore=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',
    heroBundles:[currentSource.heroBundle],sourceSnapshot:currentSource.sourceSnapshot}});
  const currentFull=currentCore.simulate({project:fullProject,cnCombatContract:fullQE});
  expect(currentFull.trace.cnCombat.threeValue).toEqual(fullRun.trace.cnCombat.threeValue);
  expect(currentFull.trace.cnCombat.identity).toMatchObject({dataBuild:'2243147',mechanicsBuild:'2160028'});
  const fullLight=fullRun.trace.cnCombat.cnLightConsumptions;
  expect(fullLight.journal.filter(j=>j.consumed!=null).map(j=>j.consumed)).toEqual([1,0,0,0]);
  expect(fullLight.journal.find(j=>j.consumed===1).timeMs).toBeLessThan(5500);
  expect(fullLight.resolvedConsumptions[0].actionId).toBe('q');
  expect(fullRun.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(2);
  const normalHits=fullRun.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'&&!d.hitKey.includes('light-after-damage'));
  expect(normalHits.filter(d=>d.hitKey.startsWith('q:'))).toHaveLength(12);
  expect(normalHits.filter(d=>d.hitKey.startsWith('e-cast:'))).toHaveLength(8);
  expect(fullRun.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.delta>0).length).toBeGreaterThanOrEqual(20);
  const markerContract=structuredClone(fullQE);markerContract.automaticBuffLifecycles=true;
  const markerRun=qCore.simulate({project:fullProject,cnCombatContract:markerContract});
  expect(hits(markerRun)).toEqual(hits(fullRun));
  const markerCommands=markerRun.trace.cnCombat.cnSourceBuffLifecycles;
  expect(markerCommands).toHaveLength(9);
  expect(markerCommands.every(c=>c.modifiers.length===0)).toBe(true);
  expect(markerRun.trace.cnCombat.cnUnhandledActionEffects.filter(e=>e.lifecycleApplied)).toHaveLength(9);
  const repeated=markerCommands.filter(c=>c.sourceIdentity.asset.includes('510008'));
  const activeMarkers=t=>resolveActiveEffectsAt(markerRun.simulation.effectTimeline,t,{targetKind:'actor',targetId:'a',calculatorOnly:true})
    .filter(e=>e.effectId===repeated[0].effectId);
  expect(activeMarkers(repeated[0].timeMs+1001)).toHaveLength(1);
  expect(activeMarkers(repeated.at(-1).timeMs+1100)).toHaveLength(0);
  const frozen=structuredClone(fullQE);
  frozen.automaticActionPrograms.freezeFeedback={controlEffects:'none',phaseOrder:'freeze-before-action',
    completedPolicy:'release-before-action',objects:fullObjects,enemyId:'e',
    entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
  const frozenRun=qCore.simulate({project:fullProject,cnCombatContract:frozen});
  expect(currentCore.simulate({project:fullProject,cnCombatContract:frozen}).trace.cnCombat.threeValue).toEqual(frozenRun.trace.cnCombat.threeValue);
  const frozenHits=frozenRun.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'&&!d.hitKey.includes('light-after-damage'));
  expect(frozenHits.filter(d=>d.hitKey.startsWith('q:'))).toHaveLength(12);
  expect(frozenHits.filter(d=>d.hitKey.startsWith('e-cast:'))).toHaveLength(8);
  expect(frozenRun.trace.cnCombat.cnActionProgramRuns.freezeRequests.filter(r=>r.accepted)).toHaveLength(8);
  expect(frozenHits.filter(d=>d.hitKey.startsWith('q:')).at(-1).timeMs).toBeGreaterThan(normalHits.filter(d=>d.hitKey.startsWith('q:')).at(-1).timeMs);
  expect(frozenHits.filter(d=>d.hitKey.startsWith('e-cast:')).at(-1).timeMs).toBeGreaterThan(normalHits.filter(d=>d.hitKey.startsWith('e-cast:')).at(-1).timeMs);
  frozen.automaticActionPrograms.templates[0].freezeFeedback=frozen.automaticActionPrograms.freezeFeedback;
  expect(()=>qCore.simulate({project:fullProject,cnCombatContract:frozen})).toThrow('mix per-template');
  const gradeProject=structuredClone(fullProject),gradeContract=structuredClone(fullQE);
  gradeProject.actors[0].cultivation={grade:4};
  gradeContract.actorGradeSource='scenario-actors';
  delete gradeContract.actionLayerBindings.gradeByActor;
  delete gradeContract.targetInjections.contextsByActor.a.damage.formulaContext.sourceHeroGrade;
  const boundGrade=qCore.simulate({project:gradeProject,cnCombatContract:gradeContract});
  expect(boundGrade.trace.cnCombat.threeValue).toEqual(fullRun.trace.cnCombat.threeValue);
  expect(gradeContract.actionLayerBindings.gradeByActor).toBeUndefined();
  expect(gradeContract.targetInjections.contextsByActor.a.damage.formulaContext.sourceHeroGrade).toBeUndefined();
  delete gradeContract.actorGradeSource;
  delete gradeContract.targetInjections.contextsByActor.a.damage.formulaContext;
  expect(qCore.simulate({project:gradeProject,cnCombatContract:gradeContract}).trace.cnCombat.threeValue).toEqual(fullRun.trace.cnCombat.threeValue);
  expect(gradeContract.targetInjections.contextsByActor.a.damage.formulaContext).toBeUndefined();
  const gradeConflict=structuredClone(gradeContract);gradeConflict.actionLayerBindings.gradeByActor={a:0};
  expect(()=>qCore.simulate({project:gradeProject,cnCombatContract:gradeConflict})).toThrow('conflicts');
  gradeProject.actors[0].cultivation.grade=7;
  expect(()=>qCore.simulate({project:gradeProject,cnCombatContract:gradeContract})).toThrow();
},30000);
