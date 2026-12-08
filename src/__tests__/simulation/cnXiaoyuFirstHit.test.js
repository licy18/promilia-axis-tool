import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import collisionSource from '../../../fixtures/client-intake/cn-xiaoyu-first-collision-2160028.json';
import freezeSource from '../../../fixtures/client-intake/cn-xiaoyu-first-freeze-2160028.json';
import {compileProject} from '../../simulation/compiler/compileProject';
import {createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData} from '../../domain/workbenchProjectFactory';
import {simulateScenario} from '../../simulation/engine/simulateScenario';

// Numeric component verification with an explicitly supplied hit. This does not
// infer contact, animation branch selection, SP throttling or action readiness.
describe('CN Xiaoyu first attack damage component',()=>{
  it('settles all three tracks and throttles native recovery IDs independently from hit count',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.characterId=101010;actor.initialEnergy=1/65536;actor.stats={...actor.stats,maxSp:100};
    s.enemy.stats={...s.enemy.stats,maxHp:10000,maxToughness:1000,initialToughness:1000};s.enemy.hpMultiplier=1;
    const binding=source.levels[0],fields=source.hitResourceFields;
    const [asset,localId]=binding.sourceKey.split('|');
    // Explicit emitted contacts; sourceParam recovery IDs are supplied by the
    // native caller. This is not an inferred three-hit animation schedule.
    const packets=['7001','7001','7002'].map((id,i)=>({hitKey:`contact${i}`,timeMs:200+i*100,
      sourceSequencePath:[i],actorId:actor.id,actionId:action.id,targetId:s.enemy.id,sourceIdentity:{asset,localId},
      damage:{mode:'normal',nativeFormula:source.formulaProgram,formulaParameters:binding.formulaParameters,
        formulaContext:{selfActorId:actor.id,sourceActorId:actor.id,sourceHeroGrade:0},attack:1000,attackerLevel:50,targetDefense:0,critical:false},
      weakness:{breakValue:375,weakBreakDamageRate:fields.weakBreakDamageRate},
      energy:{mode:'hit',recoverSp:fields.recoverSP,nativeRecovery:{id,battleTimeSeconds:.2+i*.1,
        intervalMs:fields.recoverInterval,lockGetTimerSeconds:0}}}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets}});
    const state=result.threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([200,200,200]);
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([25,25,25]);
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange').map(d=>d.delta)).toEqual([43909/65536,0,43909/65536]);
    expect(state.snapshots.at(-1).after.enemyHp.currentValue).toBe(9400);
    expect(state.snapshots.at(-1).after.enemyToughness.currentValue).toBe(925);
    expect(state.snapshots[0].before.selfEnergy.currentValue).toBe(1/65536);
    expect(state.snapshots.at(-1).after.selfEnergy.currentValue).toBe(87819/65536);
    expect(state.baseline.selfEnergyByActor.find(a=>a.actorId===actor.id).finalState.currentValue).toBe(87819/65536);
    const nativeCollisions={instances:[{id:'first-box',actorId:actor.id,actionId:action.id,build:'2160028',behavior:collisionSource.object,
      occurrence:collisionSource.occurrence,formIndex:0,startedAtFrame:12}],
      candidates:packets.map((p,i)=>({...p,collisionInstanceId:'first-box',sourceSequencePath:[i,1]})),
      updates:packets.map((p,i)=>({id:`collision${i}`,instanceId:'first-box',updateIndex:i,timeMs:p.timeMs,
        frameIndex:12+i,sourceSequencePath:[i,0],fixedDeltaSeconds:1/60,
        geometry:{pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
          targets:[{targetId:s.enemy.id,shape:'sphere',center:{x:0,y:1,z:2},radius:.5,hitKeys:[p.hitKey]}]}}))};
    const filtered=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
      scheduling:'native-packets',packets:[],nativeCollisions}}).threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(filtered.runtimeDeltas.map(d=>d.delta)).toEqual([200,25,43909/65536]);
    expect(filtered.snapshots.at(-1).after.enemyHp.currentValue).toBe(9800);
    expect(filtered.snapshots.at(-1).after.selfEnergy.currentValue).toBe(43910/65536);
    const feedback=structuredClone(nativeCollisions);feedback.freezeClock={controlEffects:'none'};
    feedback.instances[0].actionClock={frameIndex:11,remainderSeconds:0};
    feedback.instances[0].freezeElements=[freezeSource.object];
    feedback.updates=feedback.updates.map(u=>{
      const {frameIndex,...rest}=u;
      return {...rest,nativeClock:{deltaSeconds:.02,globalScale:1,ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
    });
    const tick=(id,timeMs)=>({kind:'freeze-tick',id,timeMs,sourceSequencePath:[0],entityKind:'actor',entityId:actor.id,
      globalDeltaSeconds:1/60,localDeltaSeconds:0,ignoreEntityGlobalScale:false,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1});
    feedback.updates.splice(1,0,tick('freeze-step-1',250));feedback.updates.splice(3,0,tick('freeze-step-2',350));
    const withFreeze=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
      scheduling:'native-packets',packets:[],nativeCollisions:feedback}});
    expect(withFreeze.cnFreezeRequests[0].appliedToClock).toBe(true);
    expect(withFreeze.cnCollisionAdmission.filter(j=>j.reason==='action-frame-budget').map(j=>j.frameIndex)).toEqual([12,12,13]);
    expect(withFreeze.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots.at(-1).after.enemyHp.currentValue).toBe(9800);
    expect(()=>simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',
      packets:[{...packets[0],energy:{...packets[0].energy,intervalAllowed:true}}]}})).toThrow('cannot mix manual');
  });
  it.each([200,220,240,260,280,300,320,340,360,380,400,420].map((damage,i)=>[i+1,damage]))(
    'binds exact level %s native parameters to production damage/HP',(level,expected)=>{
      const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
      const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
      actor.characterId=101010;
      s.enemy.stats={...s.enemy.stats,maxHp:10000,maxToughness:1000,initialToughness:1000};s.enemy.hpMultiplier=1;
      const binding=source.levels.find(l=>l.level===level);
      const [asset,localId]=binding.sourceKey.split('|');
      const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
        scheduling:'native-packets',packets:[{hitKey:'observed-first-contact',timeMs:210,sourceSequencePath:[0],
          actorId:actor.id,actionId:action.id,targetId:s.enemy.id,
          sourceIdentity:{asset,localId,skillId:10101001,skillLevel:level,overrideRowIds:binding.overrideRows.map(r=>r.id)},
          damage:{mode:'normal',nativeFormula:source.formulaProgram,formulaParameters:binding.formulaParameters,
            formulaContext:{selfActorId:actor.id,sourceActorId:actor.id,sourceHeroGrade:0},
            attack:1000,attackerLevel:50,targetDefense:0,critical:false}}]}});
      const state=result.threeValueRuntimeProjection.runtimeStateSnapshots;
      expect(state.runtimeDeltas.map(d=>d.delta)).toEqual([expected]);
      expect(state.snapshots.at(-1).after.enemyHp.currentValue).toBe(10000-expected);
      expect(source.occurrence.formIndices).toEqual([0]);
      expect(source.runtimeReady).toBe(false);
    });
});
