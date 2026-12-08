import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import sceneTemplate from '../../data/cnPlanningSupportedFreeInput.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import loadoutAttributes from '../../data/cnPlanningLoadoutCatalog.json';
import loadoutEffects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const source=createImmutableRuntimeSource(raw,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const twoChains=[...[0,600,1500,2600,3500,8000,8600,9500,10600,11500].map(t=>[10101001,t]),[10101010,12360]];
const cases=[['ordinary',[[10101010,0]]],['triple',[[10101010,0],[10101010,5220],[10101010,9100]]],
  ['E-heavy',[[10101012,0],[10101010,2300]]],['A5-heavy',[...[0,600,1500,2600,3500].map(t=>[10101001,t]),[10101010,4360]]],
  ['Q-heavy',[[10101013,0],[10101010,6000]]],['two-A5-heavy',twoChains],['two-A5-heavy-grade6',twoChains,6],
  ['repeat-grade6',[[10101010,0],[10101010,1340]],6],['Q-heavy-grade6',[[10101013,0],[10101010,6000]],6],
  ['highest-repeat',[[10101010,0],[10101010,1340]],6,true],['highest-E-heavy',[[10101012,0],[10101010,2300]],6,true]];
const highBaseline={characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===101010&&r.rank===12).rankBreakthroughItem.split('|').map(Number)};
const mixedInputs=[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],[10101010,7640]];
const mixedOptions=(loadout={})=>({planning,teamSlots:[{characterId:101010}],observationMs:30000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6,...loadout},
  actions:mixedInputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({catalog,id:`repro-${i+1}`,characterId:101010,skillId,startMs}))});
it('reads the registered burst-end listener during a later public Xiaoyu track selection',async()=>{
  const options=mixedOptions();
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate});
  const preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  expect(preview.ok,preview.error).toBe(true);
  const full=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(full.ok,full.error).toBe(true);
  const r=full.report,lifecycles=r.mainSkillLifecycles.map(l=>[l.actionId,l.controlId,l.formIndex,l.startedAtMs,l.stoppedAtMs,l.termination]);
  expect(lifecycles.map(row=>row.slice(0,5))).toEqual([
    ['repro-1',10101010,0,0,1400],['repro-2',10101010,1,1400,2680],['auto-burst-repro-2',10101010,2,2680,4000],
    ['repro-3',10101001,1,4000,5300],['repro-4',10101004,1,5300,6740],['repro-5',10101005,1,6740,7640],
    ['repro-6',10101042,1,7640,11060],
  ]);
  expect(r.effects.counterTriggers.map(e=>[e.timeMs,e.triggered])).toEqual([[0,false],[1280,false],[1400,false],[2680,true]]);
  expect(r.triggeredSkillGroups).toContainEqual(expect.objectContaining({actionId:'repro-2',
    sourceActionIds:['repro-2','auto-burst-repro-2'],stoppedAtMs:4000,termination:'source-input-interruption'}));
  expect(preview.report.triggeredSkillGroups).toEqual(r.triggeredSkillGroups);
  expect(r.actionCompletions).toHaveLength(7);
  expect(r.actionCompletions.every(c=>['natural-end','complete-follow-through'].includes(c.status)&&!c.missingHitKeys?.length)).toBe(true);
  if(process.env.PROMILIA_CAPTURE_XIAOYU_PREFIX_PROOF==='1')
    writeFileSync('work/cn-team-switch/xiaoyu-heavy-mixed-prefix-proof.json',JSON.stringify({inputs:mixedInputs,sourceSnapshotId:raw.sourceSnapshotId,
      totals:r.totals,lifecycles,counterTriggers:r.effects.counterTriggers,
      markHits:r.effects.commonMarkHits.map(h=>[h.element,h.kind,h.timeMs,h.hitKey]),
      groups:r.triggeredSkillGroups,completions:r.actionCompletions.map(c=>[c.actionId,c.status,c.missingHitKeys]),
      pending:r.pendingDamageActions,unhandled:r.unhandled.actionEffects},null,2)+'\n');
  expect(r.pendingDamageActions).toEqual([]);
  expect(r.unhandled.actionEffects).toEqual([]);
},90000);
it('triggers Hunting Stance on the real wind consume but keeps the property fire-only',async()=>{
  const options=mixedOptions({nativeLoadout:1,nativeEquipment:[],soulessenceId:10044,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0});
  const run=async effects=>{
    const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate,
      loadLoadout:async()=>({...loadoutAttributes,effects})});
    const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});
    expect(result.ok,result.error).toBe(true);return result.report;
  };
  const zero=structuredClone(loadoutEffects);
  const profile=zero.gradeSkills.find(p=>p.skillEntryId===1900550&&p.level===1);
  const row=profile.overrides.find(r=>r.elementId===19005503);
  row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0');
  const actual=await run(loadoutEffects),neutral=await run(zero),
    wind=actual.effects.commonMarkHits.find(h=>h.kind==='consumed'&&h.element==='wind');
  expect(wind).toMatchObject({actionId:'repro-6',timeMs:9400});
  const receipt=actual.effects.equipment.find(e=>e.skillId===1900550&&e.hitKey===wind.hitKey);
  expect(receipt).toMatchObject({passed:true,calculationPhase:'before-output',nativeDamagePropertyEventId:expect.any(String)});
  const getGrant=r=>r.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('19005503'));
  const grant=getGrant(actual);
  expect(grant?.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:receipt.nativeDamagePropertyEventId,causedByHitKey:wind.hitKey});
  expect(grant.modifiers).toContainEqual(expect.objectContaining({attributeId:52,valueRaw:1500}));
  expect(getGrant(neutral).modifiers).toContainEqual(expect.objectContaining({attributeId:52,valueRaw:0}));
  const hp=r=>r.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===wind.hitKey).delta;
  expect(hp(actual)).toBe(hp(neutral));
  expect(actual.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
  expect(actual.pendingDamageActions).toEqual([]);
  if(process.env.PROMILIA_CAPTURE_XIAOYU_PREFIX_PROOF==='1')
    writeFileSync('work/cn-team-switch/xiaoyu-heavy-mixed-prefix-hunting-proof.json',JSON.stringify({wind,receipt,
      grant:grant.sourceIdentity,damage:{actual:hp(actual),zero:hp(neutral)}},null,2)+'\n');
},90000);
for(const [label,inputs,grade=0,high=false]of cases)it(`executes current source-only Xiaoyu ${label} through the existing generic core`,()=>{
  const actions=inputs.map(([skillId,startMs],i)=>({...createCnPlanningActionDraft({catalog,id:`input-${i+1}`,characterId:101010,skillId,startMs}),
    ...(skillId===10101001?{normalInputMode:'tap'}:{})}));
  const options={planning,teamSlots:[{characterId:101010}],observationMs:30000,actions,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,...(high?highBaseline:{})}};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source,undefined,sceneTemplate.cnCombatContract.automaticBulletBirths));
  let result;
  try{result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);}
  catch(error){writeFileSync(`work/cn-team-switch/xiaoyu-native-${label}-error.json`,JSON.stringify({message:error.message,issues:error.issues,details:error.details},null,2)+'\n');throw error;}
  const r=createCnResultReport(result);
  if(high){const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
    const packets=adapter.packets.filter(p=>p.damage&&[10101010,10101042].includes(p.sourceIdentity.skillId));
    expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10101001)).toBe(true);
    writeFileSync(`work/cn-team-switch/xiaoyu-native-${label}-level-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
      parentSkillId:10101001,level:12,packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity})),totals:r.totals},null,2)+'\n');}
  if(label.startsWith('two-A5'))writeFileSync(`work/cn-team-switch/xiaoyu-native-${label}-proof.json`,JSON.stringify(r,null,2)+'\n');
  records.push({label,grade,sourceSnapshotId:raw.sourceSnapshotId,mainSkillLifecycles:r.mainSkillLifecycles,actionCompletions:r.actionCompletions,
    totals:r.totals,deltas:r.deltas,skillIndices:r.effects.skillIndices,wind:r.effects.wind,common:r.effects.commonMarks,consumePacks:r.effects.consumePacks,
    sourceBuffs:r.effects.sourceBuffs,pending:r.pendingDamageActions,unhandled:r.unhandled,windows:r.interruptWindows});
  writeFileSync('work/cn-team-switch/xiaoyu-heavy-forms-native-source-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,records,
    scope:'既有通用source core直接接当前小玉公开输入，尚未修改Worker路由',wholeRosterAccepted:false},null,2)+'\n');
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
  expect(r.mainSkillLifecycles.every(l=>Number.isSafeInteger(l.stoppedAtMs))).toBe(true);
  if(label.startsWith('two-A5')){const consumption=r.effects.wind.find(e=>e.kind==='consume'),returns=r.effects.layers.filter(e=>e.kind==='native-accumulated-consume');
    expect(consumption.count).toBe(grade===6?2:1);expect(returns).toMatchObject([{elementId:101010219,counted:true,triggered:grade===6}]);
    expect(r.effects.wind.at(-1).after).toBe(1);}
},90000);

it('routes the single-character Worker through the same source chain and preserves the JSON-restored result',async()=>{
  for(const [label,inputs]of cases.filter(([label])=>['triple','Q-heavy'].includes(label))){
    const options={planning,teamSlots:[{characterId:101010}],observationMs:30000,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0},
      actions:inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({catalog,id:`input-${i+1}`,characterId:101010,skillId,startMs}))};
    const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate}),worker=make();
    const preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
    const full=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
    const expected=records.find(r=>r.label===label);expect(full.report.mainSkillLifecycles).toEqual(expected.mainSkillLifecycles);
    expect(full.report.deltas).toEqual(expected.deltas);expect(full.report.effects.skillIndices).toEqual(expected.skillIndices);
    expect(full.report.unhandled.actionEffects).toEqual([]);
    const freshWorker=make(),saved=JSON.parse(JSON.stringify(options));
    const freshPreview=await freshWorker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(freshPreview.ok,freshPreview.error).toBe(true);
    const fresh=await freshWorker({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});
    expect(fresh.ok,fresh.error).toBe(true);expect(fresh.report).toEqual(full.report);
  }
},120000);
it.each([false,true])('expands one full source-window normal command after Q=%s in the same single-character Worker',async(q)=>{
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate});
  const options={planning,teamSlots:[{characterId:101010}],observationMs:30000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0},
    actions:q?[createCnPlanningActionDraft({catalog,id:'Q',characterId:101010,skillId:10101013,startMs:0})]:[],
    normalChain:{characterId:101010,startMs:q?6000:0,ids:['A1','A2','A3','A4','A5']}};
  const result=await worker({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options});expect(result.ok,result.error).toBe(true);
  const r=result.report;writeFileSync(`work/cn-team-switch/xiaoyu-native-normal-chain-q${q}-proof.json`,JSON.stringify(r,null,2)+'\n');
  expect(r.normalChainPlan.actions.length).toBeGreaterThan(0);expect(r.normalChainPlan.actions.length).toBeLessThanOrEqual(5);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
  if(!q)expect(r.mainSkillLifecycles.filter(l=>['A1','A2','A3','A4','A5'].includes(l.actionId)).map(l=>l.controlId)).toEqual([10101001,10101002,10101003,10101004,10101005]);
},90000);

it.each([false,true])('enters the Q special heavy form through its observed public heavy-input bridge high=%s',async(high)=>{
  const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate}),worker=make();
  const q=createCnPlanningActionDraft({catalog,id:'Q',characterId:101010,skillId:10101013,startMs:0});
  const options={planning,teamSlots:[{characterId:101010}],observationMs:30000,actions:[q],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:high?6:0,...(high?highBaseline:{})}};
  const before=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(before.ok,before.error).toBe(true);
  const window=before.report.interruptWindows.find(w=>w.actionId==='Q'&&w.ordinal===43&&w.heavyInputAllowed);
  expect(window).toBeDefined();const startMs=window.observedUpdateTimes.filter(t=>t>window.startMs).at(-1);expect(Number.isSafeInteger(startMs)).toBe(true);
  const actions=[q,createCnPlanningActionDraft({catalog,id:'special-H',characterId:101010,skillId:10101010,startMs})];
  const current=make(),after={...options,actions};
  const preview=await current({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:after});expect(preview.ok,preview.error).toBe(true);
  const result=await current({kind:'cn-planning',resultMode:'full',bossScope:true,options:after});expect(result.ok,result.error).toBe(true);
  const r=result.report;writeFileSync(`work/cn-team-switch/xiaoyu-native-Q-special-heavy${high?'-high':''}-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    actions,window,report:r,wholeCharacterAccepted:false},null,2)+'\n');
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='special-H')).toMatchObject({controlId:10101042,formIndex:1});
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
  if(high){const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(after,source));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
    const packets=adapter.packets.filter(p=>p.damage&&p.actionId==='special-H'),
      direct=packets.filter(p=>!p.generatedMarkEvent),mark=packets.filter(p=>p.generatedMarkEvent);
    expect(direct.length).toBeGreaterThan(0);
    expect(direct.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10101001)).toBe(true);
    // The generated common-mark hit retains its creating skill's identity,
    // while its own shared leaf supplies the damage formula.
    expect(mark).toHaveLength(1);
    expect(mark[0]).toMatchObject({generatedMarkKind:'consumed',generatedMarkElement:'wind',
      sourceIdentity:{skillId:10101042,asset:expect.stringContaining('/ast_796.asset')}});
    expect(mark[0].sourceIdentity.levelSourceSkillId).toBeUndefined();
    writeFileSync('work/cn-team-switch/xiaoyu-native-Q-special-heavy-level-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
      parentSkillId:10101001,level:12,packets:direct.map(p=>({id:p.hitKey,identity:p.sourceIdentity})),
      commonMarkPackets:mark.map(p=>({id:p.hitKey,identity:p.sourceIdentity}))},null,2)+'\n');}
},90000);

it('clears the ordinary-heavy index on the actual source field exit and returns with the first form',async()=>{
  const options={planning,teamSlots:[{characterId:101010},{characterId:107002}],observationMs:30000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0},
    baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0}},actions:[
      createCnPlanningActionDraft({catalog,id:'H',characterId:101010,skillId:10101010,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:101010,targetCharacterId:107002,startMs:6000}),
      {...createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:9000}),normalInputMode:'tap'},
      createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:107002,targetCharacterId:101010,startMs:12000}),
      createCnPlanningActionDraft({catalog,id:'returned-H',characterId:101010,skillId:10101010,startMs:15000})]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101010?source:misaRaw,loadTemplate:async()=>sceneTemplate});
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const r=result.report;
  writeFileSync('work/cn-team-switch/xiaoyu-native-heavy-switch-proof.json',JSON.stringify(r,null,2)+'\n');
  const exit=r.playerSwitchExits.exits.find(e=>e.actorId==='actor-101010');expect(exit.entityLeft).toBe(true);
  expect(r.effects.skillIndices).toEqual(expect.arrayContaining([expect.objectContaining({operation:'source-field-exit-dispose',timeMs:exit.leftAtMs,skillId:10101010,index:0,applied:true})]));
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='returned-H')).toMatchObject({controlId:10101010,formIndex:0});
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
},120000);

it('keeps the automatic burst in its owning heavy occupancy and completion group',async()=>{
  const options={planning,teamSlots:[{characterId:101010}],observationMs:30000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6},
    actions:[[0,'H1'],[1340,'H2']].map(([startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:101010,skillId:10101010,startMs}))};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadTemplate:async()=>sceneTemplate});
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const r=result.report;
  const root=r.mainSkillLifecycles.find(l=>l.actionId==='H2'),burst=r.mainSkillLifecycles.find(l=>l.actionId==='auto-burst-H2');
  writeFileSync('work/cn-team-switch/xiaoyu-native-burst-occupancy-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,root,burst,
    groups:r.triggeredSkillGroups,displayFacts:r.displayFacts,completions:r.actionCompletions,deltas:r.deltas},null,2)+'\n');
  expect(root.stoppedAtMs).toBe(2620);expect(burst.stoppedAtMs).toBe(7000);
  expect(r.triggeredSkillGroups).toEqual(expect.arrayContaining([expect.objectContaining({actionId:'H2',sourceActionIds:['H2','auto-burst-H2'],stoppedAtMs:7000})]));
  expect(r.displayFacts.find(f=>f.actionId==='H2')).toMatchObject({naturalDurationMs:5660});
  expect(r.actionCompletions.find(c=>c.actionId==='H2')).toMatchObject({status:'natural-end',missingHitKeys:[]});
},90000);

for(const team of [false,true])it(`wires existing grade-four Q periodic energy through the generic ${team?'team':'solo'} input`,async()=>{
  const partner=createImmutableRuntimeSource(misaRaw,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101010?source:partner,loadTemplate:async()=>sceneTemplate});
  const receipts=[];
  for(const grade of [4,3]){
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade};
    const options={planning,teamSlots:[{characterId:101010},...(team?[{characterId:107002}]:[])],observationMs:20000,baseline,
      ...(team?{baselinesByCharacter:{107002:{...baseline,grade:0,firstPassiveStartup:0}}}:{}),
      actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:101010,skillId:10101013,startMs:0})]};
    const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
    const r=result.report,ticks=r.effects.bond.filter(event=>event.operation==='timer-sp'),
      energy=r.deltas.filter(delta=>delta.trackKey==='selfEnergyChange'&&delta.hitKey.startsWith('cn-bond-sp:'));
    receipts.push({grade,ticks,energy,totals:r.totals,buffChildren:r.unhandled.buffChildren});
    writeFileSync(`work/cn-team-switch/xiaoyu-Q-timer-${team?'team':'solo'}-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
      scope:'公开Q输入的四弦周期回能与三弦负例；不代表整角色验收',receipts,wholeCharacterAccepted:false},null,2)+'\n');
    expect(ticks).toHaveLength(grade===4?10:0);expect(energy).toHaveLength(ticks.length);
    expect(energy.every(delta=>delta.delta===3&&delta.actorId==='actor-101010')).toBe(true);expect(energy.reduce((sum,delta)=>sum+delta.delta,0)).toBe(grade===4?30:0);
    expect(r.unhandled.buffChildren.some(event=>event.sourceKey.includes('ast_101010216.asset'))).toBe(false);
    expect(r.unhandled.counterDispels).toEqual([]);
    const start=r.effects.bond.find(event=>event.operation==='apply-partial'),end=r.effects.bond.find(event=>event.operation==='end');
    expect(ticks.every(event=>event.timeMs>start.timeMs&&event.timeMs<end.timeMs)).toBe(true);expect(r.pendingDamageActions).toEqual([]);
  }
},90000);
