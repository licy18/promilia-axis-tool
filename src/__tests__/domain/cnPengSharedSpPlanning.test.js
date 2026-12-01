import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';

const raw=new Map([101007,107002,101010].map(id=>[id,JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'))]));
async function run({grade=0,energies={},noShare=false}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=new Map([...raw].map(([id,value])=>{
    if(id===101007&&noShare){value=structuredClone(value);value.objects.find(object=>object.data.fields.elementConfigId===101007225).data.fields.shareType.rawValue=0;}
    return [id,createImmutableRuntimeSource(value,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
      data.sourceTables,data.roster,data.summonSource,data.gradeSource,data.runtimeElementDependencies,data.actionPresentations])];
  }));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),ids=[101007,107002,101010];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,grade};
  const options={planning,observationMs:60000,teamSlots:ids.map(characterId=>({characterId})),baseline,
    baselinesByCharacter:Object.fromEntries(ids.map(id=>[id,{...baseline,grade:id===101007?grade:id===107002?6:0,initialEnergy:energies[id]??0}])),
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:101007,skillId:10100712,startMs:0})]};
  let preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const batches=[],definition=catalog.characters.find(hero=>hero.characterId===101007).normalChain;
  for(let cycle=0;cycle<2;cycle++){
    const startMs=suggestCnPlanningAppendStart({actions:options.actions,
      projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:preview.report,current:true}),skillId:10100701,
      cooldownReadiness:preview.report.cooldownReadiness});
    preview=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
      normalChain:{characterId:101007,startMs,ids:Array.from({length:definition.maxInputs},(_,index)=>`C${cycle+1}-A${index+1}`)}}});
    expect(preview.ok,preview.error).toBe(true);const actions=preview.report.normalChainPlan.actions;
    expect(actions).toHaveLength(9);batches.push(actions.map(action=>action.id));options.actions.push(...actions);
  }
  const display=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(display.ok,display.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const report=full.report,normalIds=new Set(batches.flat());
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.unhandled.actionEffects.some(effect=>effect.elementId===101007225||effect.sourceKey?.includes('ast_101007225.asset'))).toBe(false);
  const completions=report.actionCompletions.filter(completion=>normalIds.has(completion.actionId));expect(completions).toHaveLength(18);
  expect(completions.every(completion=>completion.observedHitCount>0&&completion.missingHitKeys.length===0&&
    ['natural-end','complete-follow-through'].includes(completion.status))).toBe(true);
  expect(report.passiveStartup.every(passive=>passive.secondPassive==='uniformly-unwired')).toBe(true);
  return {report,batches,normalIds};
}
const sp=report=>report.effects.ownSpRecovery.filter(event=>event.elementId===101007225);

for(const grade of [0,6])it(`settles both actual last-normal ShareAll recoveries for all three low-energy heroes, grade ${grade}`,async()=>{
  const {report,batches}=await run({grade}),events=sp(report);expect(events).toHaveLength(6);
  for(const actorId of ['actor-101007','actor-107002','actor-101010']){
    const own=events.filter(event=>event.actorId===actorId);expect(own).toHaveLength(2);
    expect(own.every(event=>event.amount===2&&event.delta===2&&event.sourceActorId==='actor-101007'&&event.executorActorId==='actor-101007'&&
      event.resourceReceiverActorId===actorId&&event.teamSharingReference)).toBe(true);
    expect(own.map(event=>event.actionId)).toEqual(batches.map(batch=>batch.at(-1)));
    expect(own.every(event=>event.timeMs>report.actions.find(action=>action.id===event.actionId).startMs)).toBe(true);
  }
  writeFileSync(`work/cn-team-switch/continuous-peng-share-all-low-${grade}-proof.json`,JSON.stringify({events,actions:report.actions,
    completions:report.actionCompletions,totals:report.totals,wholeCharacterAccepted:false},null,2)+'\n');
},120000);

it('shares the original amount when Peng is capped and clamps each receiving hero independently',async()=>{
  const {report}=await run({energies:{101007:100,107002:99,101010:0}}),events=sp(report);expect(events).toHaveLength(6);
  expect(events.filter(event=>event.actorId==='actor-101007').map(event=>event.delta)).toEqual([0,0]);
  expect(events.filter(event=>event.actorId==='actor-107002').map(event=>event.delta)).toEqual([1,0]);
  expect(events.filter(event=>event.actorId==='actor-101010').map(event=>event.delta)).toEqual([2,2]);
  expect(events.every(event=>event.amount===2)).toBe(true);
  writeFileSync('work/cn-team-switch/continuous-peng-share-all-cap-proof.json',JSON.stringify({events,totals:report.totals,wholeCharacterAccepted:false},null,2)+'\n');
},120000);

it('changes only shared energy recipients in an explicit NoShare source counterfactual',async()=>{
  const actual=(await run()).report,control=(await run({noShare:true})).report;
  writeFileSync('work/cn-team-switch/continuous-peng-no-share-observation.json',JSON.stringify({actual:sp(actual),control:sp(control),
    actualDamageDeltas:actual.deltas.filter(delta=>['enemyHpDamage','enemyToughnessDamage'].includes(delta.trackKey)),
    controlDamageDeltas:control.deltas.filter(delta=>['enemyHpDamage','enemyToughnessDamage'].includes(delta.trackKey)),
    actualTotals:actual.totals,controlTotals:control.totals,sourceCounterfactual:true,wholeCharacterAccepted:false},null,2)+'\n');
  expect(sp(control)).toHaveLength(2);expect(sp(control).every(event=>event.actorId==='actor-101007'&&event.delta===2)).toBe(true);
  expect(actual.actions).toEqual(control.actions);expect(actual.mainSkillLifecycles).toEqual(control.mainSkillLifecycles);
  // The allocation id includes the global packet ordinal, which shifts when
  // extra receivers get SP. Keep the stable hit identity and every other field.
  const damageFacts=(report,trackKey)=>report.deltas.filter(delta=>delta.trackKey===trackKey).map(({id,...facts})=>facts);
  for(const trackKey of ['enemyHpDamage','enemyToughnessDamage'])expect(damageFacts(actual,trackKey)).toEqual(damageFacts(control,trackKey));
  const energy=report=>report.deltas.filter(delta=>delta.trackKey==='selfEnergyChange').reduce((sum,delta)=>sum+delta.delta,0);
  expect(energy(actual)-energy(control)).toBe(8);
  writeFileSync('work/cn-team-switch/continuous-peng-no-share-counterfactual-proof.json',JSON.stringify({actual:sp(actual),control:sp(control),
    unchanged:['actions','mainSkillLifecycles','all enemyHpDamage fields except allocation id','all enemyToughnessDamage fields except allocation id'],energyDifference:8,
    wholeCharacterAccepted:false},null,2)+'\n');
},120000);
