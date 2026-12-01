import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
import formula from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import layerSource from '../../../fixtures/client-intake/cn-xiaoyu-heavy-action-layers-2160028.json';
import layerFormulas from '../../../fixtures/client-intake/cn-xiaoyu-layer-injections-2160028.json';
import a1 from '../../../fixtures/client-intake/cn-xiaoyu-a1-program-2160028.json';
import a3Branches from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
import a3Objects from '../../../fixtures/client-intake/cn-xiaoyu-a3-element-sources-2160028.json';
import a3Catalog from '../../../fixtures/client-intake/cn-xiaoyu-projectile-level-2160028.json';
import emitter from '../../../fixtures/client-intake/cn-xiaoyu-a3-emitter-program-2160028.json';
import {compileProject} from '../../simulation/compiler/compileProject';
import {createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData} from '../../domain/workbenchProjectFactory';
import {simulateScenario} from '../../simulation/engine/simulateScenario';

describe('CN admitted target injection to production three values',()=>{
  const setup=level=>{
    const scenario=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    const action=scenario.actions.find(a=>a.type==='skill'),actor=scenario.actors.find(a=>a.id===action.actorId);
    actor.characterId=101010;actor.initialEnergy=0;actor.stats={...actor.stats,maxSp:100};
    scenario.enemy.stats={...scenario.enemy.stats,maxHp:10000,maxToughness:1000,initialToughness:1000};scenario.enemy.hpMultiplier=1;
    const refs=source.instruction.targetElements;
    const event={id:'heavy-contact',actorId:actor.id,actionId:action.id,skillId:10101010,timeMs:200,
      battleTimeSeconds:.2,sourceSequencePath:[0],targetAdmitted:true,targetElements:refs,
      recoveryIdsBySource:Object.fromEntries(refs.map(r=>[r.sourceKey,'7001']))};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
      nativeSkillBindings:{catalog:source.catalog,ownedByActor:{[actor.id]:{complete:true,levels:{10101001:level}}}},
      targetInjections:{objects:source.objects,formulas:[formula.formulaProgram],events:[event],contextsByActor:{[actor.id]:{
        damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,
          formulaContext:{selfActorId:actor.id,sourceActorId:actor.id,sourceHeroGrade:0}},
        weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
    return {scenario,contract,event};
  };
  it.each([1,2,3,4])('routes ordinary native damage type %s through the shared three-value calculation',damageType=>{
    const {scenario,contract}=setup(1);
    contract.targetInjections.objects=structuredClone(contract.targetInjections.objects);
    for(const object of contract.targetInjections.objects)if(object.source.type==='ConfigTDamageElementParams')object.data.fields.damageType.rawValue=damageType;
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    const deltas=result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    expect(deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([150]);
    expect(deltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([13]);
    expect(deltas.filter(d=>d.trackKey==='selfEnergyChange').map(d=>d.delta)).toEqual([23592/65536]);
  });
  it('routes native real damage through the existing defense and crit independent formula',()=>{
    const {scenario,contract}=setup(1);
    contract.targetInjections.objects=structuredClone(contract.targetInjections.objects);
    for(const object of contract.targetInjections.objects)if(object.source.type==='ConfigTDamageElementParams')object.data.fields.damageType.rawValue=6;
    Object.assign(contract.targetInjections.contextsByActor[scenario.actions[0].actorId].damage,
      {targetDefense:100000,critical:true,criticalDamage:9,generalDamageUp:9});
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    const deltas=result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    expect(deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([150]);
  });
  it('binds an emitted A3 request to its owned bullet instance and production damage',()=>{
    const {scenario,contract,event}=setup(12),program=emitter.programs[0];
    const emit=program.instructions.find(i=>i.opcode==='spawn-bullets');
    contract.nativeSkillBindings.catalog=a3Catalog;contract.targetInjections.objects=a3Objects;contract.targetInjections.events=[];
    contract.actionProgramRuns=[{program,selectedOrdinals:[emit.ordinal],actorId:event.actorId,actionId:event.actionId,skillId:10101003,
      scenePolicy:'stationary-single-target-assumed-hit',frames:Array.from({length:20},(_,frameIndex)=>({frameIndex,timeMs:frameIndex*20,
        battleTimeSeconds:frameIndex*.02,sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))}];
    const requestId=`${event.actionId}:emitter:${emit.ordinal}:0`;
    contract.bulletBirths={catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',
      bullets:[{bulletId:101010003,...a3Branches}]},births:[{requestId,instanceId:'born-a3',timeMs:380,sourceSequencePath:[19],
      recoveryIdsBySource:Object.fromEntries(a3Objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7003'])),
      ticks:[{timeMs:580,battleTimeSeconds:.58,lifeTimeSeconds:.2,deltaSeconds:.02,sourceSequencePath:[20],logicUpdateAllowed:true,
        conditions:{'0:0':true,'2:1':false}}]}]};
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    expect(result.cnActionProgramRuns.spawns).toMatchObject([{instanceId:'born-a3',bornTimeMs:380,birthTimePending:false,poseBindingPending:true}]);
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168]);
    const birth=contract.bulletBirths.births[0];
    birth.activation={timeMs:500,sourceSequencePath:[20,1]};
    birth.ticks.unshift({...birth.ticks[0],timeMs:500,sourceSequencePath:[20,0]});
    const delayed=simulateScenario(scenario,{cnCombatContract:contract});
    expect(delayed.cnBulletRuns.journal[0].status).toBe('awaiting-running-state');
    expect(delayed.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168]);
    expect(delayed.cnActionProgramRuns.spawns[0].runningTimeMs).toBe(500);
    const clockContract=structuredClone(contract),clockBirth=clockContract.bulletBirths.births[0];
    clockBirth.lifetimeClock={initialSeconds:0};
    clockBirth.ticks=clockBirth.ticks.map(({lifeTimeSeconds,...t})=>({...t,lifetimeSteps:12,fixedDeltaSeconds:1/60}));
    clockBirth.ticks.push({...clockBirth.ticks[1],timeMs:600,sourceSequencePath:[21],logicUpdateAllowed:false,lifetimeSteps:1},
      {...clockBirth.ticks[1],timeMs:620,sourceSequencePath:[22],logicUpdateAllowed:false,lifetimeSteps:0});
    const clocked=simulateScenario(scenario,{cnCombatContract:clockContract});
    expect(clocked.cnBulletRuns.lifetimeSamples.map(s=>s.steps)).toEqual([12,1,0]);
    expect(clocked.cnBulletRuns.lifetimeSamples[0].after).toBeCloseTo(.2,6);
    expect(clocked.cnBulletRuns.lifetimeSamples[1].after).toBeGreaterThan(clocked.cnBulletRuns.lifetimeSamples[0].after);
    expect(clocked.cnBulletRuns.lifetimeSamples[2].after).toBe(clocked.cnBulletRuns.lifetimeSamples[1].after);
    expect(clocked.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168]);
    const stoppedClock=structuredClone(clockContract),stoppedBirth=stoppedClock.bulletBirths.births[0];
    stoppedBirth.ticks.push({...clockBirth.ticks[1],timeMs:2700,sourceSequencePath:[23],lifetimeSteps:120,deltaSeconds:2},
      {...clockBirth.ticks[1],timeMs:2800,sourceSequencePath:[24],lifetimeSteps:6,deltaSeconds:.1});
    const stoppedResult=simulateScenario(scenario,{cnCombatContract:stoppedClock});
    expect(stoppedResult.cnBulletRuns.stops).toHaveLength(1);
    expect(stoppedResult.cnBulletRuns.lifetimeSamples).toHaveLength(4);
    expect(stoppedResult.cnBulletRuns.journal.at(-1).status).toBe('stopped-running');
    const logicContract=structuredClone(clockContract),logicBirth=logicContract.bulletBirths.births[0];
    logicBirth.logicClock={initialSeconds:0,intervalSeconds:.05};
    const {logicUpdateAllowed,deltaSeconds,...logicTemplate}=clockBirth.ticks[1];
    logicBirth.ticks=Array.from({length:12},(_,i)=>({...logicTemplate,timeMs:520+i*20,sourceSequencePath:[30+i],
      battleTimeSeconds:(520+i*20)/1000,lifetimeSteps:1}));
    const logicResult=simulateScenario(scenario,{cnCombatContract:logicContract});
    expect(logicResult.cnBulletRuns.logicSamples.filter(s=>s.execute)).toHaveLength(4);
    // Explicit synthetic contact context at each dispatched logic tick; not
    // a claim that the physical A3 trajectory hits this target four times.
    expect(logicResult.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168,168,168,168]);
    const fixedContract=structuredClone(logicContract),fixedBirth=fixedContract.bulletBirths.births[0];
    delete fixedBirth.ticks;
    const {lifetimeSteps,...fixedTemplate}=logicTemplate;
    fixedBirth.fixedClock={remainderSeconds:0,contextPolicy:'constant-within-update',updates:Array.from({length:6},(_,i)=>({
      ...fixedTemplate,timeMs:520+i*40,battleTimeSeconds:(520+i*40)/1000,sourceSequencePath:[40+i],
      deltaSeconds:Math.fround(Math.fround(1/60)*2),entityScale:1}))};
    const fixedResult=simulateScenario(scenario,{cnCombatContract:fixedContract});
    expect(fixedResult.cnBulletRuns.fixedClockPlans[0].updates.map(u=>u.steps)).toEqual([2,2,2,2,2,2]);
    expect(fixedResult.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168,168,168,168]);
    const geometric=structuredClone(fixedContract),geometricBirth=geometric.bulletBirths.births[0];
    geometricBirth.contactTargetId=scenario.enemy.id;
    geometricBirth.pose={position:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}};
    geometricBirth.motion={phaseOrder:'before-logic'};
    geometricBirth.contactGeometry={policy:'stationary-sphere-overlap-reference',initialSeconds:0,
      target:{targetId:scenario.enemy.id,shape:'sphere',center:{x:0,y:1.5,z:5},radius:.5}};
    for(const tick of geometricBirth.fixedClock.updates) delete tick.conditions['0:0'];
    const overlapped=simulateScenario(scenario,{cnCombatContract:geometric});
    expect(overlapped.cnBulletRuns.geometrySamples).toHaveLength(4);
    expect(overlapped.cnBulletRuns.geometrySamples[0].radius).toBe(2.5);
    expect(overlapped.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([168,168]);
    geometricBirth.contactGeometry.target.center.x=100;
    const missed=simulateScenario(scenario,{cnCombatContract:geometric});
    expect(missed.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(0);
    clockBirth.ticks[1].lifeTimeSeconds=.2;
    expect(()=>simulateScenario(scenario,{cnCombatContract:clockContract})).toThrow('manual tick lifetimes');
    birth.activation.timeMs=379;
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('activation must follow');
    delete birth.activation;
    birth.ticks.shift();
    contract.bulletBirths.births[0].timeMs=359;
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('source ordering');
    contract.bulletBirths.births[0].timeMs=600;
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('precedes birth');
    contract.bulletBirths.births[0].timeMs=380;
    contract.actionProgramRuns.push(contract.actionProgramRuns[0]);
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('spawn request identity ambiguous');
  });
  it('settles A3 injected damage from bullet branch execution with inherited level',()=>{
    const {scenario,contract,event}=setup(12);
    contract.nativeSkillBindings.catalog=a3Catalog;
    contract.targetInjections.objects=a3Objects;contract.targetInjections.events=[];
    contract.bulletRuns=[{id:'a3-bullet',definition:a3Branches,actorId:event.actorId,actionId:event.actionId,skillId:10101003,
      recoveryIdsBySource:Object.fromEntries(a3Objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7002'])),
      ticks:[.2,.4].map((lifeTimeSeconds,i)=>({timeMs:lifeTimeSeconds*1000,battleTimeSeconds:lifeTimeSeconds,
        lifeTimeSeconds,deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,conditions:{'0:0':true,'2:1':false}}))}];
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')
      .map(d=>d.delta)).toEqual([168,168]);
    expect(result.cnBulletRuns.unhandled.map(r=>r.action.actionType)).toEqual([4]);
    expect(result.cnBulletRuns.movementChanges).toMatchObject([{timeMs:400,bulletLifeTimeSeconds:.4,currentMoveLifeTimeSeconds:0,
      trajectoryPending:true,parameters:{bulletMoveType:{rawValue:2},bulletTargetType:{rawValue:3},speedType:{rawValue:1}}}]);
    expect(result.cnBulletRuns.movementChanges[0].parameters.speedCurve.fields.keys.map(k=>k.value)).toEqual([12,30]);
    expect(result.cnBulletRuns.movementChanges[0].speedAtChange.value).toBe(12);
    expect(result.cnUnhandledTargetEffects.map(r=>r.type)).toEqual(['ConfigTDisplacementElementParams','ConfigTDisplacementElementParams']);
    contract.bulletRuns[0].ticks[1].logicUpdateAllowed=false;
    expect(simulateScenario(scenario,{cnCombatContract:contract}).threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas
      .filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(1);
    contract.bulletRuns[0].ticks[1].logicUpdateAllowed=true;
    contract.bulletRuns[0].ticks.push(...[2.1,2.2].map((lifeTimeSeconds,i)=>({timeMs:lifeTimeSeconds*1000,battleTimeSeconds:lifeTimeSeconds,
      lifeTimeSeconds,deltaSeconds:.02,sourceSequencePath:[i+2],logicUpdateAllowed:true,conditions:{'0:0':true,'2:1':false}})));
    const stopped=simulateScenario(scenario,{cnCombatContract:contract});
    expect(stopped.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'))
      .toHaveLength(3); // Injection precedes Remove within its final running tick.
    expect(stopped.cnBulletRuns.stops).toMatchObject([{timeMs:2100,state:2,destructionDelayMs:2000,destructionPending:true}]);
    expect(stopped.cnBulletRuns.journal.at(-1).status).toBe('stopped-running');
    const bullet=contract.bulletRuns[0];bullet.contactTargetId=scenario.enemy.id;
    bullet.ticks=[0,.079,.08,.1,.16].map((lifeTimeSeconds,i)=>({timeMs:Math.round(lifeTimeSeconds*1000),battleTimeSeconds:lifeTimeSeconds,
      lifeTimeSeconds,deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,contacts:[scenario.enemy.id],conditions:{'2:1':false}}));
    const filtered=simulateScenario(scenario,{cnCombatContract:contract});
    expect(filtered.cnBulletRuns.contacts.map(c=>c.admitted.length)).toEqual([1,0,1,0,1]);
    expect(filtered.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')
      .map(d=>d.delta)).toEqual([168,168,168]);
  });
  it('runs the real A1 KeyFrame window through automatic admission and all three production tracks',()=>{
    const {scenario,contract,event}=setup(1),i=a1.instruction;
    contract.nativeSkillBindings.catalog=a1.skillCatalog;
    contract.targetInjections.objects=a1.objects;contract.targetInjections.events=[];
    contract.actionLayerBindings={catalog:a1.catalog,objects:a1.objects,formulas:[]};
    contract.actionProgramRuns=[{program:a1.catalog.programs[0],selectedOrdinals:[i.ordinal],actorId:event.actorId,actionId:event.actionId,
      skillId:10101001,scenePolicy:'stationary-single-target-assumed-hit',initialOwnClockByOrdinal:{[i.ordinal]:-1},
      recoveryIdsBySource:Object.fromEntries(i.targetElements.map(r=>[r.sourceKey,'7001'])),
      frames:Array.from({length:17},(_,frameIndex)=>({frameIndex,timeMs:frameIndex*20,battleTimeSeconds:frameIndex*.02,
        sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))}];
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    const deltas=result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    expect(deltas.map(d=>d.delta)).toEqual([200,25,43909/65536]);
    expect(result.cnActionProgramRuns.journal.map(j=>j.targetAdmitted)).toEqual([true,false,false,false]); // End precedes the terminal PostFrameUpdate.
    expect(result.cnUnhandledActionEffects).toHaveLength(1);
  });
  it('compiles frame samples into target packets and own resource events through the production adapter',()=>{
    const {scenario,contract,event}=setup(1),instruction=source.instruction;
    contract.targetInjections.events=[];
    const run={program:layerSource.catalog.programs[0],selectedOrdinals:[instruction.ordinal],
      actorId:event.actorId,actionId:event.actionId,skillId:10101010,
      scenePolicy:'stationary-single-target-assumed-hit',initialOwnClockByOrdinal:{[instruction.ordinal]:-1},
      recoveryIdsBySource:event.recoveryIdsBySource,
      frames:Array.from({length:45},(_,frameIndex)=>({frameIndex,timeMs:200+frameIndex*10,
        battleTimeSeconds:.2+frameIndex*.01,sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}))};
    contract.actionProgramRuns=[run];
    const randomSamples={};
    for(const frame of [43,44]) randomSamples[`${event.actionId}:frame:${frame}:instruction:${instruction.ordinal}:own:0`]={0:5000,1:5000};
    contract.actionLayerBindings={...layerSource,formulas:layerFormulas.formulas,gradeByActor:{[event.actorId]:0},randomSamples};
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    const deltas=result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    expect(deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([150]);
    expect(result.cnActionProgramRuns.journal.map(j=>j.targetAdmitted)).toEqual([true]);
    expect(result.cnLayerInjections.filter(j=>j.applied).map(j=>j.amount.value)).toEqual([5]);
    expect(result.cnUnhandledActionEffects).toHaveLength(1); // 510009 once; terminal post-update no longer executes.
    run.clock={initialFrame:run.frames[0],remainderSeconds:0,ticks:Array.from({length:44},(_,n)=>({
      timeMs:220+n*20,battleTimeSeconds:.22+n*.02,sourceSequencePath:[n+1],deltaSeconds:.02,
      entityScale:1,fixedDeltaSeconds:1/60,executionAllowed:true}))};
    delete run.frames;
    const clocked=simulateScenario(scenario,{cnCombatContract:contract});
    expect(clocked.cnActionProgramRuns.clocks[0].finalFrame).toBeGreaterThanOrEqual(44);
    expect(clocked.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')
      .map(d=>d.delta)).toEqual([150]);
    expect(clocked.cnLayerInjections.filter(j=>j.applied).map(j=>j.amount.value)).toEqual([5]);
    run.clock.freezeFeedback={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
      objects:source.objects,enemyId:scenario.enemy.id,entityFlags:{
        actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
        enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
    run.clock.ticks=run.clock.ticks.map(({entityScale,...tick})=>({...tick,globalScale:1,
      globalDeltaSeconds:.02,localDeltaSeconds:.02,maxFixedUpdateFrame:1}));
    const feedback=simulateScenario(scenario,{cnCombatContract:contract});
    expect(feedback.cnActionProgramRuns.freezeRequests.map(r=>[r.kind,r.remaining])).toEqual([['actor',4],['enemy',4]]);
    expect(feedback.cnActionProgramRuns.clocks[0].journal.some(j=>j.entityScale<1)).toBe(true);
    expect(feedback.cnActionProgramRuns.clocks[0].finalFrame).toBeLessThan(clocked.cnActionProgramRuns.clocks[0].finalFrame);
    expect(feedback.cnUnhandledTargetEffects).toEqual([]);
    expect(feedback.cnTargetElementJournal).toMatchObject([{kind:'target-presentation-source',presentationKind:'camera-shake',presentationRendered:false,numericalSideEffects:false}]);
    expect(feedback.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')
      .map(d=>d.delta)).toEqual([150]);
    run.clock.ticks[0].entityScale=1;
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('manual scale');
  });
  it.each([[1,150],[12,315]])('uses source heavy ratios and resource fields at level %i', (level,damage)=>{
    const {scenario,contract}=setup(level);
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    const state=result.threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([damage]);
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([13]);
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange').map(d=>d.delta)).toEqual([23592/65536]);
    expect(result.cnUnhandledTargetEffects.map(row=>row.type)).toEqual(['ConfigTFreezeFrameElementParams']); // No clock was supplied for this freeze.
    expect(result.cnTargetElementJournal).toMatchObject([{kind:'target-presentation-source',presentationKind:'camera-shake',presentationRendered:false,numericalSideEffects:false}]);
    expect(state.snapshots.at(-1).after.enemyHp.currentValue).toBe(10000-damage);
  });
  it('rejects formula overrides and emits no packets for rejected target admission',()=>{
    const {scenario,contract,event}=setup(1);
    contract.targetInjections.contextsByActor[event.actorId].damage.formulaParameters=[];
    expect(()=>simulateScenario(scenario,{cnCombatContract:contract})).toThrow('cannot be overridden');
    delete contract.targetInjections.contextsByActor[event.actorId].damage.formulaParameters;
    event.targetAdmitted=false;
    const result=simulateScenario(scenario,{cnCombatContract:contract});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas).toHaveLength(0);
  });
});
