import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-q-normal-forms-2160028.json';
import damage from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {compileCnActionProgramInputs,captureCnProgramFormPrefix} from '../../simulation/compiler/compileCnActionProgramInputs';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';

describe('CN source-state normal attack routing',()=>{
  it('selects enhanced normal during Q bond and returns to normal after expiry',()=>{
    const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',build:'2160028',rulesetId:'cn-pc-0.3.0.6',heroBundles:[source.skillCatalog]}});
    const project={id:'forms',schemaVersion:1,name:'source forms',time:{unit:'ms',fps:60,durationMs:19000},
      actors:[{id:'a',characterId:101010,level:50,initialEnergy:100,stats:{maxSp:100},baselineSource:'explicit-test'}],
      enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:100000,maxToughness:10000,initialToughness:10000}},
      actions:[['before',10101001,0,800],['q',10101013,1000,5000],['enhanced',10101001,6500,1500],['expired',10101001,17000,800]]
        .map(([id,skillId,startMs,durationMs])=>({id,skillId,startMs,durationMs,type:'skill',actorId:'a',targetId:'e',skillLevel:1}))};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
      actionCosts:{policy:'source-base-sp-cost'},automaticBuffSkillIndices:true,
      nativeSkillBindings:{catalog:source.skillCatalog,levelSource:'scenario-actions'},
      automaticActionPrograms:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,formRouting:'skill-index-state',
        templates:source.catalog.programs.map(program=>({ownerKey:'hero:101010',skillId:program.controlId,program,
          selectedOrdinals:source.selectedOrdinals[`${program.controlId}:${program.formIndex}`],interruptAtEnd:true,
          initialOwnClockByOrdinal:Object.fromEntries(source.selectedOrdinals[`${program.controlId}:${program.formIndex}`].map(i=>[i,-1])),
          recoveryIdsBySource:Object.fromEntries(source.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7001']))}))},
      actionLayerBindings:{catalog:source.catalog,objects:source.objects,formulas:[],skillAvailabilityByActor:{a:{10101010:true,10101001:true,10101042:true}}},
      targetInjections:{objects:source.objects,formulas:[damage.formulaProgram],events:[],contextsByActor:{a:{
        damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,formulaContext:{selfActorId:'a',sourceActorId:'a',sourceHeroGrade:0}},
        weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
    const run=core.simulate({project,cnCombatContract:contract});
    expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.map(s=>[s.actionId,s.formIndex])).toEqual([
      ['before',0],['q',0],['enhanced',1],['expired',0]]);
    const hits=run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
    expect(hits.filter(d=>d.actionId==='before')).toHaveLength(1);
    expect(hits.filter(d=>d.actionId==='enhanced')).toHaveLength(9);
    expect(hits.filter(d=>d.actionId==='expired')).toHaveLength(1);
    const repeatProject=structuredClone(project);repeatProject.time.durationMs=26000;
    repeatProject.actions=[['q1',10101013,0,5000],['q2',10101013,6000,5000],['after-old-expiry',10101001,15000,1500],['after-new-expiry',10101001,23000,800]]
      .map(([id,skillId,startMs,durationMs])=>({id,skillId,startMs,durationMs,type:'skill',actorId:'a',targetId:'e',skillLevel:1}));
    const repeatContract={...contract,packets:[{hitKey:'explicit-recharge',actorId:'a',actionId:'q2',targetId:'e',timeMs:5900,sourceSequencePath:[1],
      sourceIdentity:{asset:'explicit-test-recovery',localId:'0'},energy:{mode:'direct',amount:100,enhanceable:false}}]};
    const repeated=core.simulate({project:repeatProject,cnCombatContract:repeatContract});
    expect(repeated.trace.cnCombat.cnBuffSkillIndices.journal.filter(j=>j.reason==='dispel')).toHaveLength(1);
    expect(repeated.trace.cnCombat.cnCounterDispels.journal).toHaveLength(2);
    expect(repeated.trace.cnCombat.cnCounterDispels.journal.every(j=>j.disposedAfterSweep)).toBe(true);
    expect(repeated.trace.cnCombat.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,0,1,0]);
    const skipped=compileCnActionProgramInputs({scenario:run.compilation.scenario,binding:contract.automaticActionPrograms,contract,
      actionExecutionPlan:{actions:[{actionId:'q',execute:false}]}});
    expect(skipped.map(r=>[r.actionId,r.formSelection.formIndex])).toEqual([['before',0],['enhanced',0],['expired',0]]);
    const overlap=structuredClone(run.compilation.scenario);overlap.actions.find(a=>a.id==='enhanced').startMs=5900;
    expect(()=>compileCnActionProgramInputs({scenario:overlap,binding:contract.automaticActionPrograms,contract})).toThrow('nonoverlapping');
    const observed=captureCnProgramFormPrefix({scenario:run.compilation.scenario,contract,
      formSelections:run.trace.cnCombat.cnActionProgramRuns.formSelections});
    const compareObserved=scenario=>{
      const options={scenario,binding:contract.automaticActionPrograms,contract};
      const original=compileCnActionProgramInputs(options),reused=compileCnActionProgramInputs({...options,observedProgramPrefix:observed});
      expect(compileCnV2ProgramRuns(reused)).toEqual(compileCnV2ProgramRuns(original));return reused;
    };
    compareObserved(run.compilation.scenario);
    const removed=structuredClone(run.compilation.scenario);removed.actions=removed.actions.filter(action=>action.id!=='q');
    expect(compareObserved(removed).map(run=>run.formSelection.formIndex)).toEqual([0,0,0]);
    const moved=structuredClone(run.compilation.scenario),laterQ=moved.actions.find(action=>action.id==='q');
    laterQ.startMs=9000;laterQ.endMs=14000;moved.actions.sort((a,b)=>a.startMs-b.startMs);
    expect(compareObserved(moved).map(run=>[run.actionId,run.formSelection.formIndex])).toEqual([
      ['before',0],['enhanced',0],['q',0],['expired',1]]);
    const clipped=structuredClone(run.compilation.scenario);clipped.actions.find(action=>action.id==='q').endMs=1020;
    compareObserved(clipped);
    contract.automaticActionPrograms.templates=contract.automaticActionPrograms.templates.filter(t=>t.program.formIndex!==1);
    expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('missing or ambiguous');
  });
});
