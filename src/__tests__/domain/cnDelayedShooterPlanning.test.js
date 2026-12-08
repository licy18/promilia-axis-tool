import {it,expect} from 'vitest';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterSourceInput} from '../../domain/cnCharacterSourceInput';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

for(const [raw,counts]of [[misa,[2,4]],[aeniss,[2,3,7]]])it(`replays every source-born normal shot and surviving tail for ${raw.bundle.hero.id}`,async()=>{
  const characterId=raw.bundle.hero.id,source=createImmutableRuntimeSource(raw,
    data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const options={planning,teamSlots:[{characterId}],actions:[],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,initialEnergy:0,firstPassiveStartup:1}};
  const chain=await runtime({id:'chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
    normalChain:{characterId,startMs:0,ids:Array.from({length:catalog.characters.find(h=>h.characterId===characterId).normalChain.maxInputs},(_,i)=>`A${i+1}`)}}});
  expect(chain.ok,chain.error).toBe(true);
  const actions=chain.report.normalChainPlan.actions;
  for(let index=0;index<counts.length;index++)expect(chain.report.actionCompletions[index]).toMatchObject({
    observedHitCount:counts[index],status:index===actions.length-1?'natural-end':'complete-follow-through'});
  expect(chain.report.actionCompletions[0].tailContinues).toBe(true);
  const replay=await runtime({id:'timeline',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...options,actions}});
  expect(replay.ok,replay.error).toBe(true);expect(replay.report.actions).toEqual(chain.report.actions);
  const full=await runtime({id:'full',kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions}});
  expect(full.ok,full.error).toBe(true);const report=full.report;
  expect(report.actionCompletions).toEqual(replay.report.actionCompletions);
  expect(report.bulletEmissions).toHaveLength(counts.reduce((a,b)=>a+b,0));
  for(const [index,count]of counts.entries()) {
    const action=report.actions[index],shots=report.bulletEmissions.filter(s=>s.actionId===action.id);
    expect(shots).toHaveLength(count);
    const hits=report.deltas.filter(d=>d.actionId===action.id&&d.trackKey==='enemyHpDamage');expect(hits).toHaveLength(count);
    expect(hits.every(h=>shots.some(s=>h.hitKey.includes(s.id)))).toBe(true);
  }
  expect(report.bulletShooters.every(s=>s.complete&&s.hostPhaseObserved===false)).toBe(true);
  expect(report.unhandled.programOperations.filter(o=>o.instruction?.opcode==='spawn-bullets')).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);
  if(characterId===107002){
    expect(report.recoveryItems).toHaveLength(6);
    expect(report.effects.actorHealing.length).toBeGreaterThan(0);
  }
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);expect(report.totals.selfEnergyChange).toBeGreaterThan(0);
  expect(parseCnHeadlessReport(report)).not.toBeNull();expect(report.wholeCharacterAccepted).toBe(false);
  const invalid=structuredClone(report);invalid.bulletShooters[0].hostPhaseObserved=true;
  expect(parseCnHeadlessReport(invalid)).toBeNull();
},30000);

it('keeps firing outside the observation window explicitly unverified instead of accepting zero damage',()=>{
  const input=createCnCharacterSourceInput({...misa,actions:[{skillId:10700201,startMs:0}],observationMs:200});
  const preview=createCanonicalHeadlessCombatCore({gameData:input.gameData}).previewTimeline({project:input.project,cnCombatContract:input.cnCombatContract}).report;
  expect(preview.bulletShooters.some(s=>!s.complete)).toBe(true);
  expect(preview.pendingDamageActions.some(p=>p.reason==='bullet-firing-observation-incomplete')).toBe(true);
  expect(preview.actionCompletions[0]).toMatchObject({status:'unverified',pendingReason:'bullet-firing-observation-incomplete'});
});
