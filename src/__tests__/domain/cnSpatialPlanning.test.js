import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import xifu from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
it('settles actual source inputs with the declared stationary frame and keeps an undeclared Pepe frame unbound',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=new Map([han,xifu,pepe].map(raw=>[raw.bundle.hero.id,createImmutableRuntimeSource(raw,
    data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource])]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
  const options=characterId=>({planning,teamSlots:[{characterId}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1}});
  const run=async(characterId,skillId,bossScope=true)=>{
    let actions=[createCnPlanningActionDraft({catalog,id:'input',characterId,skillId,startMs:0})];
    if(characterId===101003){
      const definition=catalog.characters.find(hero=>hero.characterId===characterId).normalChain;
      const chain=await runtime({id:'han-whole-chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
        options:{...options(characterId),actions:[],normalChain:{characterId,startMs:0,ids:Array.from({length:definition.maxInputs},(_,index)=>`normal:${index}`)}}});
      expect(chain.error).toBeUndefined();expect(chain.ok).toBe(true);actions=chain.report.normalChainPlan.actions;expect(actions).toHaveLength(5);
      expect(chain.report.pendingDamageActions).toEqual([]);
      expect(chain.report.summonedItems).toHaveLength(2);
      expect(chain.report.summonedItems[1].actionId).toBe(chain.report.spatialProjections.find(entry=>entry.bulletId===101003016).actionId);
      expect(chain.report.actionCompletions.map(action=>action.observedHitCount)).toEqual([1,2,3,4,4]);
      expect(chain.report.actionCompletions[3]).toMatchObject({status:'complete-follow-through',tailContinues:true});
    }
    return runtime({id:`spatial:${characterId}`,kind:'cn-planning',resultMode:'full',bossScope,options:{...options(characterId),actions}});
  };
  for(const [characterId,skillId]of [[101003,10100301],[107001,10700121]]){
    const result=await run(characterId,skillId);expect(result.error).toBeUndefined();expect(result.ok).toBe(true);
    const report=result.report;expect(report.totals.enemyHpDamage).toBeGreaterThan(0);
    if(characterId===101003){
      expect(report.spatialProjections.length).toBeGreaterThan(0);
      expect(report.pendingDamageActions).toEqual([]);
      // The instance receives the creation skill's effective owned level,
      // including current talent growth, instead of its configuration row 1.
      expect(report.summonedItems.map(item=>item.skillLevel)).toEqual([4,4]);
      expect(report.summonedItems.map(item=>item.attributeSnapshot.policy)).toEqual(Array(2).fill('creation-untagged-owner-properties'));
      expect(report.unhandled.bullets.some(effect=>effect.reason==='bullet-own-element-binding-required')).toBe(false);
      expect(report.effects.ownSpRecovery.some(effect=>effect.elementId===101003208)).toBe(true);
      const invalid=structuredClone(report);invalid.spatialProjections[0].proof.spatialOutcomeResolved=true;
      expect(parseCnHeadlessReport(invalid)).toBeNull();
    }else{
      // This source is a constant free line. Travelled distance is now bound
      // by the original fixed-step clock while pose/contact geometry stays open.
      expect(report.spatialProjections).toEqual([]);expect(report.bulletPoses).toEqual([]);
      const roots=report.bulletSpawns.filter(s=>s.actionId==='input');expect(roots).toHaveLength(5);
      expect(roots.every(s=>s.bulletId===107001154&&s.poseBindingPending&&s.scenarioPolicy.poseBasis==='unbound-condition-reference')).toBe(true);
      const ids=new Set(roots.map(s=>s.instanceId)),stops=report.bulletStops.filter(s=>ids.has(s.bulletInstanceId));
      expect(stops).toHaveLength(5);expect(stops.every(s=>s.state===2&&s.destructionDelayMs===1000&&s.destructionPending)).toBe(true);
      const control=structuredClone(xifu),bullet=control.bulletGraph.bullets.find(b=>b.bulletId===107001154);
      expect(bullet.initialMovement).toMatchObject({bulletMoveType:{rawValue:0},speedType:{rawValue:0},speed:40,baseShooter:false});
      const condition=bullet.branches[0].conditions[0];expect(condition).toMatchObject({conditionType:{rawValue:2},moveDistance:20});
      condition.moveDistance=0;bullet.data.fields.bulletLogicObjects[0].fields.conditionObjects[0].fields.moveDistance=0;
      const counterfactual=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107001?control:sources.get(id)});
      const zero=await counterfactual({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options(107001),
        actions:[createCnPlanningActionDraft({catalog,id:'input',characterId:107001,skillId:10700121,startMs:0})]}});
      expect(zero.ok,zero.error).toBe(true);expect(zero.report.bulletPoses).toEqual([]);
      const zeroStops=zero.report.bulletStops.filter(s=>ids.has(s.bulletInstanceId));expect(zeroStops).toHaveLength(5);
      expect(zeroStops.every(s=>s.timeMs<stops.find(t=>t.bulletInstanceId===s.bulletInstanceId).timeMs)).toBe(true);
      // Both cuts occur after the same-tick contact injection, as in the native
      // target-priority-one/remove-priority-two order; only removal timing moves.
      for(const field of ['totals','deltas','snapshots'])expect(zero.report[field]).toEqual(report[field]);
      expect(report.pendingDamageActions).toEqual([]);expect(zero.report.pendingDamageActions).toEqual([]);
      writeFileSync('work/cn-team-switch/sif-entry-distance-threshold-proof.json',JSON.stringify({sourceThreshold:20,controlThreshold:0,
        roots,stops,controlStops:zeroStops,totals:report.totals,threeNumericalFieldsEqual:true,poseUnbound:true,wholeCharacterAccepted:false},null,2)+'\n');
    }
    expect(report.spatialProjections.every(entry=>entry.passed===null&&entry.proof.spatialOutcomeResolved===false&&entry.proof.trajectoryAccepted===false)).toBe(true);
    expect(parseCnHeadlessReport(report)).not.toBeNull();expect(report.wholeCharacterAccepted).toBe(false);
  }
  const pepeReference=await run(101008,10100813);expect(pepeReference.ok,pepeReference.error).toBe(true);
  expect(pepeReference.report.bulletSpatialConditions.some(event=>event.passed)).toBe(true);
  expect(pepeReference.report.wholeCharacterAccepted).toBe(false);
  const unresolved=await run(101008,10100813,false);expect(unresolved.ok).toBe(false);expect(unresolved.error).toContain('spatial runtime state');
},30000);
