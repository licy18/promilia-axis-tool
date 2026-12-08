import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-a5-program-2160028.json';
import formula from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import consumeElement from '../../../fixtures/client-intake/cn-xiaoyu-wind-consume-2160028.json';
import a5Control from '../../../fixtures/client-intake/cn-xiaoyu-a5-control-2160028.json';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

describe('CN Xiaoyu A5 program and wind acquisition',()=>{
  it('executes eight authored hit windows and settles explicitly admitted wind receipts',()=>{
    const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',build:'2160028',rulesetId:'cn-pc-0.3.0.6',heroBundles:[source.skillCatalog]}});
    const project={id:'a5',name:'A5 source test',schemaVersion:1,time:{unit:'ms',fps:60,durationMs:2000},
      actors:[{id:'a',characterId:101010,level:50,initialEnergy:0,stats:{maxSp:100},baselineSource:'explicit-test',
        nativeOwnedSkills:{complete:true,levels:{10101001:1}}}],
      enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:10000,maxToughness:1000,initialToughness:1000}},
      actions:[{id:'a5',type:'skill',actorId:'a',targetId:'e',skillId:10101005,skillLevel:1,startMs:0,durationMs:1600}]};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
      nativeSkillBindings:{catalog:source.skillCatalog,levelSource:'actor-owned-skills'},
      automaticWindMarks:{policy:'admitted-acquisition-before-first-decay',initialWindCount:0},
      automaticActionPrograms:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,
        templates:[{ownerKey:'hero:101010',skillId:10101005,program:source.catalog.programs[0],selectedOrdinals:source.selectedOrdinals,
          initialOwnClockByOrdinal:Object.fromEntries(source.selectedOrdinals.map(i=>[i,-1])),
          recoveryIdsBySource:Object.fromEntries(source.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7005']))}]},
      actionLayerBindings:{catalog:source.catalog,objects:source.objects,formulas:[]},
      targetInjections:{objects:source.objects,formulas:[formula.formulaProgram],events:[],contextsByActor:{a:{
        damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,formulaContext:{selfActorId:'a',sourceActorId:'a',sourceHeroGrade:0}},
        weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
    expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('native admission');
    // Explicit admission fixture only. The current V2 program yields two own
    // receipts; acquisition gating is not inferred from the skill description.
    contract.automaticWindMarks.admissionById={
      'a5:frame:31:instruction:8:own:0:mark:0':true,
    };
    const run=core.simulate({project,cnCombatContract:contract});
    expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(8);
    expect(run.trace.cnCombat.cnWindMarkGains.journal).toMatchObject([
      {before:0,after:1,element:'wind',admitted:true}]);
    const gain=run.trace.cnCombat.cnWindMarkGains.journal[0];
    const effects=resolveActiveEffectsAt(run.simulation.effectTimeline,gain.timeMs+1,{targetKind:'actor',targetId:'a',calculatorOnly:true});
    expect(effects.find(e=>e.effectId==='cn-mark:wind:holding').modifiers[0]).toMatchObject({attributeId:105,valueRaw:40});
    expect(run.trace.cnCombat.cnUnhandledActionEffects.some(e=>e.type==='ConfigTStackElementParams')).toBe(false);
    const independentProject=structuredClone(project),independentContract=structuredClone(contract);
    independentProject.time.durationMs=6500;independentProject.actions[0].durationMs=600;
    independentContract.independentPrograms={policy:'preloaded-static-panel-reference',stepMs:20};
    independentContract.nativeSkillBindings.catalog.controls=[a5Control];
    independentContract.automaticActionPrograms.templates[0].selectedOrdinals.unshift(7);
    independentContract.automaticActionPrograms.freezeFeedback={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
      objects:source.objects,enemyId:'e',entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
    const independent=core.simulate({project:independentProject,cnCombatContract:independentContract});
    const independentHits=independent.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
    expect(independentHits).toHaveLength(8);
    expect(independentHits.some(d=>d.timeMs>600)).toBe(true);
    const own=independent.trace.cnCombat.cnActionProgramRuns.receipts.filter(r=>r.ordinal===8);
    expect(own.map(r=>r.frameIndex)).toEqual([31]);
    expect(own.every(r=>r.independentInstanceId==='a5:independent:7:instance'&&r.injectionTargetActorId==='a'&&r.injectionOwnerRouting==='native-owner-or-self')).toBe(true);
    expect(createCnResultReport(independent,'a5-independent').effects.independentOwnInjections).toHaveLength(1);
    expect(independent.trace.cnCombat.cnWindMarkGains.journal).toMatchObject([
      {actorId:'a',before:0,after:1,admitted:true}]);
    delete independentContract.automaticWindMarks.admissionById;
    expect(()=>core.simulate({project:independentProject,cnCombatContract:independentContract})).toThrow('native admission');
    contract.markConsumptions=[{id:'consume-wind',element:'wind',count:1,timeMs:1800,actionId:'a5',actorId:'a',
      sourceIdentity:{asset:'explicit-consumption-context',localId:'0'},sourceSequencePath:[1],
      damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}];
    const consumed=core.simulate({project,cnCombatContract:contract});
    expect(consumed.trace.cnCombat.cnWindMarkGains.journal.at(-1)).toMatchObject({kind:'consume',before:1,after:0});
    expect(resolveActiveEffectsAt(consumed.simulation.effectTimeline,1801,{targetKind:'actor',targetId:'a',calculatorOnly:true})
      .filter(e=>e.effectId==='cn-mark:wind:holding')).toHaveLength(0);
    const finalDeltas=consumed.trace.cnCombat.threeValue.runtimeDeltas;
    expect(finalDeltas.filter(d=>d.trackKey==='enemyHpDamage').at(-1).delta).toBe(400);
    expect(finalDeltas.filter(d=>d.trackKey==='selfEnergyChange').at(-1).delta).toBeCloseTo(.3,4);
    contract.markConsumptions[0].count=2;
    expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('exceeds available');
    delete contract.markConsumptions;
    contract.windConsumeRequests=[{id:'request-wind',timeMs:1800,actorId:'a',actionId:'a5',sourceSequencePath:[1],
      admitted:true,consumeElement,damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}];
    const requested=core.simulate({project,cnCombatContract:contract});
    expect(requested.trace.cnCombat.cnWindMarkGains.resolvedConsumptions[0].count).toBe(1);
    expect(requested.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').at(-1).delta).toBe(400);
    contract.windConsumeRequests[0].admitted=false;
    expect(core.simulate({project,cnCombatContract:contract}).trace.cnCombat.cnWindMarkGains.resolvedConsumptions).toHaveLength(0);
    contract.windConsumeRequests[0].admitted=true;
    contract.windConsumeRequests[0].timeMs=100;
    const empty=core.simulate({project,cnCombatContract:contract});
    expect(empty.trace.cnCombat.cnWindMarkGains.resolvedConsumptions).toHaveLength(0);
    expect(empty.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(8);
    delete contract.windConsumeRequests;
    project.time.durationMs=40000;
    expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('shorter than first decay');
    project.time.durationMs=41000;
    contract.automaticWindMarks.policy='admitted-acquisition-with-decay-updates';
    contract.automaticWindMarks.updates=[{id:'decay-step',timeMs:gain.timeMs+40000,deltaSeconds:40,admitted:true,sourceSequencePath:[2]}];
    const decayed=core.simulate({project,cnCombatContract:contract});
    expect(decayed.trace.cnCombat.cnWindMarkGains.transitions.at(-1).count).toBe(0);
    expect(resolveActiveEffectsAt(decayed.simulation.effectTimeline,gain.timeMs+40001,{targetKind:'actor',targetId:'a',calculatorOnly:true})
      .filter(e=>e.effectId==='cn-mark:wind:holding')).toHaveLength(0);
  });
});
