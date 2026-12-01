import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';
import {resolveCnPermanentSpecificFilter} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
it('keeps the finite entry listener from blocking the next complete normal chain after resource depletion and a teammate round trip',async()=>{
 const immutable=value=>createImmutableRuntimeSource(value,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
 const sources=new Map([[111001,immutable(source)],[107002,immutable(misa)]]);
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 // Exact public-input witness captured by the source-driven round-trip probe;
 // replay the complete settlement once. Timeline completion is independently
 // covered by the public-input probe and the real Workbench flow.
 const first=[9760,10620,12060,13380,14240,15680].map((startMs,i)=>createCnPlanningActionDraft({catalog,id:`A${i+1}`,characterId:111001,skillId:11100101,startMs}));
 const second=[29860,30260,31060,32020,33000,33900,35380].map((startMs,i)=>createCnPlanningActionDraft({catalog,id:`B${i+1}`,characterId:111001,skillId:11100101,startMs}));
 const options={planning,teamSlots:[{characterId:111001},{characterId:107002}],observationMs:60000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6},actions:[
   createCnPlanningActionDraft({catalog,id:'E',characterId:111001,skillId:11100112,startMs:0}),
   createCnPlanningActionDraft({catalog,id:'Q',characterId:111001,skillId:11100113,startMs:4120}),...first,
   createCnPlanningSwitchDraft({catalog,id:'out',actorCharacterId:111001,targetCharacterId:107002,startMs:18240}),
   createCnPlanningActionDraft({catalog,id:'misa-E',characterId:107002,skillId:10700212,startMs:18260}),
   createCnPlanningSwitchDraft({catalog,id:'back',actorCharacterId:107002,targetCharacterId:111001,startMs:23960}),...second]};
 const final=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options});expect(final.ok,final.error).toBe(true);const report=final.report;
 const ids=new Set([...first,...second].map(action=>action.id));
 expect(new Set(report.deltas.filter(event=>event.trackKey==='enemyHpDamage'&&ids.has(event.actionId)).map(event=>event.actionId)).size).toBe(13);
 expect(report.pendingDamageActions).toEqual([]);
 expect(report.unhandled.actionEffects.some(event=>event.elementId===111001125||event.sourceKey?.includes('ast_111001125.asset'))).toBe(false);
 expect(report.effects.counters.filter(event=>event.elementId===111001553).map(event=>event.after)).toEqual([6,5,4,3,2,1,0]);
 const conditions=report.effects.layers.filter(event=>event.kind==='native-after-damage-skill-condition'&&event.elementId===111001125);
 expect(conditions.length).toBeGreaterThan(0);expect(conditions.every(event=>event.passed===false&&event.checks[0].count===0)).toBe(true);
 expect(report.wholeCharacterAccepted).toBe(false);
},120000);
function run(grade,normal=false,currentSource=source){
 const times=Array.isArray(normal)?normal:normal?[1880]:[];
 const actions=[[11100112,0],...times.map(time=>Array.isArray(time)?time:[11100101,time])].map(([skillId,startMs],i)=>createCnPlanningActionDraft({catalog,id:`input${i}`,characterId:111001,skillId,startMs}));
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId:111001}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}},currentSource));
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 return {result,report:createCnResultReport(result),state:createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract})};
}
it('filters the real zero-grade switch after admission while keeping the new six-stack owned switch',()=>{
 const zero=run(0),one=run(1);
 expect(zero.state.skillIndices.slotChanges.some(event=>event.sourceKey.includes('ast_111001500.asset'))).toBe(true);
 const rejected=one.report.effects.elementFilters.filter(event=>event.operation==='filter');
 expect(rejected).toHaveLength(6);expect(rejected.every(event=>event.targetElementId===111001500&&event.elementId===111001551)).toBe(true);
 expect(one.state.skillIndices.slotChanges.some(event=>event.sourceKey.includes('ast_111001500.asset'))).toBe(false);
 expect(one.state.skillIndices.slotChanges.some(event=>event.skillId===11100105&&event.sourceKey.includes('ast_111001559.asset'))).toBe(true);
 expect(one.state.skillIndices.slotChanges.at(-1)).toMatchObject({timeMs:20000,skillId:11100101,operation:'remove-source'});
 expect(one.report.effects.counters.filter(event=>event.elementId===111001553).map(event=>event.after)).toEqual([6,0]);
},30000);
it('honors protected tags and refuses undeclared initial-filter layouts',()=>{
 const changed=structuredClone(source),target=changed.objects.find(object=>object.data.fields.elementConfigId===111001500);
 target.data.fields.types=[501];
 const protectedResult=run(1,false,changed);
 expect(protectedResult.report.effects.elementFilters.filter(event=>event.operation==='filter')).toEqual([]);
 expect(protectedResult.state.skillIndices.slotChanges.some(event=>event.sourceKey.includes('ast_111001500.asset'))).toBe(true);
 const filter=structuredClone(source.gradeSource.objects.find(object=>object.data.fields.elementConfigId===111001551));
 const nodes=new Map(source.objects.map(object=>[object.key,object]));
 delete filter.data.fields.elementDataList;expect(resolveCnPermanentSpecificFilter(filter,nodes)).toBeNull();
},30000);
it('executes the real independent wind child without deleting it with the short parent',()=>{
 const {result}=run(1),binding=result.compilation.input.cnCombatContract.actionLayerBindings;
 const parent=source.objects.find(object=>object.data.fields.elementConfigId===111001576);
 const state=compileCnNativeLayerState({scenario:result.compilation.scenario,binding,bound:{nativeBuffApplications:[{
  id:'real-576',element:parent,actorId:'actor-111001',actionId:'input0',timeMs:100,sourceSequencePath:[5,2,0],
  randomSample:5000,propertyChildSamples:{'notDelElementDataList:0':5000}}]}});
 expect(state.commonMarkGains).toMatchObject([{element:'wind',amount:1,timeMs:100,acquisitionKind:'independent-buff-child'}]);
 expect(state.unhandled).toEqual([]);
 expect(state.buffJournal.some(row=>row.lifetime?.expiresAtMs>100&&row.lifetime.expiresAtMs<300)).toBe(true);
},30000);
it('keeps unresolved injection dependencies exact without treating the unused sustain field as arbitrary mutation',()=>{
 const {result}=run(1),binding=result.compilation.input.cnCombatContract.actionLayerBindings;
 const trigger=source.objects.find(object=>object.data.fields.elementConfigId===111001336);
 expect(trigger.data.fields.sustainElement).not.toBe(0);
 const state=compileCnNativeLayerState({scenario:result.compilation.scenario,binding,bound:{nativeTriggerApplications:[{
  id:'real-336',element:trigger,actorId:'actor-111001',actionId:'input0',timeMs:100,sourceSequencePath:[5,2,0],randomSample:5000}]}});
 const query=id=>{const parameters=Array(26).fill(0);parameters[12]=id;return state.resolveProperty({
  item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId:'actor-111001',timeMs:200,sourceSequencePath:[10,2,0]});};
 expect(query(111001514)).toBe(0);expect(query(111001337)).toBe(0);
 // sourceConsumePacks is no longer an exclusive gate: the finite owner
 // dispatcher also handles this actual source. Use a genuinely unknown
 // effect opcode to verify unresolved dependency tracking.
 const unsupported=structuredClone(trigger);unsupported.data.fields.triggerEffectList[0].fields.effectType.rawValue=999;
 const unbound=compileCnNativeLayerState({scenario:result.compilation.scenario,
  binding:{...binding,nativeLayerState:{...binding.nativeLayerState,sourceConsumePacks:undefined}},bound:{nativeTriggerApplications:[{
   id:'unbound-336',element:unsupported,actorId:'actor-111001',actionId:'input0',timeMs:100,sourceSequencePath:[5,2,0],randomSample:5000}]}});
 const parameters=Array(26).fill(0);parameters[12]=111001337;
 expect(()=>unbound.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,
  actorId:'actor-111001',timeMs:200,sourceSequencePath:[10,2,0]})).toThrow('unimplemented Buff effects');
},30000);
it('consumes a source stack before selecting the empowered attack group and preserves P2 exclusion',()=>{
 const {report,state,result}=run(1,true);
 expect(report.actions.map(action=>action.skillId)).toEqual([11100112,11100105]);
 expect(report.effects.counters.filter(event=>event.elementId===111001553).map(event=>event.after)).toEqual([6,5,0]);
  expect(state.layerInjections.journal.some(event=>event.kind==='native-conditional-selection'&&event.actionId==='input1'&&event.branchIndex===0&&event.passed)).toBe(true);
  const runs=compileCnActionProgramInputs({scenario:result.compilation.scenario,contract:result.compilation.input.cnCombatContract,
    binding:result.compilation.input.cnCombatContract.automaticActionPrograms});
  expect(runs.find(run=>run.actionId==='input1').initialTrackGroups).toMatchObject({whitelistTrackGroups:5,locked:true});
 expect(result.compilation.scenario.actors[0].nativeOwnedSkills.levels[11100162]).toBeUndefined();
 expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('executes all six empowered inputs, selects actual success/failure tracks, and restores the normal skill',()=>{
 const {report,state,result}=run(1,[1880,3060,5080,6400,7580,9600,12140]);
 expect(report.actions.map(action=>action.skillId)).toEqual([11100112,...Array(6).fill(11100105),11100101]);
 expect(report.effects.counters.filter(event=>event.elementId===111001553).map(event=>event.after)).toEqual([6,5,4,3,2,1,0]);
 expect(report.effects.sourceDamageEvents).toHaveLength(1);
 expect(report.effects.sourceDamageEvents[0]).toMatchObject({elementId:796,actionId:'input3'});
 const triggers=report.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===111001336&&row.eventType===2&&row.passed);
 expect(triggers).toMatchObject([{elementId:111001336,actionId:'input3',timeMs:5500}]);expect(triggers).toHaveLength(1);
 const markerKey='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_111001337.asset';
 expect(report.effects.sourceBuffs.filter(row=>row.sourceIdentity.asset===markerKey).map(row=>row.operation)).toEqual(['apply']);
 expect(report.effects.sourceBuffs.find(row=>row.sourceIdentity.asset===markerKey).id)
  .toContain(triggers[0].id.split(':event:')[1]);
 expect(report.effects.layers.some(row=>row.kind==='native-element-expiry'&&row.sourceKey===`cn-native-counter:${markerKey}|0`)).toBe(true);
 const selector=source.programs.programs.find(program=>program.controlId===11100105&&program.formIndex===2).instructions.find(instruction=>
  instruction.behaviorType==='ConfigTrackGroupSelectBehaviorData'&&instruction.fields.functionParam?.includes(111001337));
 expect(selector).toBeTruthy();
 const selections=result.simulation.cnActionProgramRuns.journal.filter(row=>row.kind==='track-group-selection'&&row.ordinal===selector.ordinal);
 expect(selections.find(row=>row.actionId==='input3')?.forbiddenGroupMask).toBe(selector.fields.conditions[0].y);
 expect(selections.find(row=>row.actionId==='input6')?.forbiddenGroupMask).toBe(selector.fields.defaultSelectGroup);
 expect(state.skillIndices.slotChanges.find(row=>row.operation==='remove-source'&&row.skillId===11100101)?.timeMs).toBe(9600);
 const hitKey=triggers[0].causedByHitKey;
 expect(report.deltas.some(delta=>delta.hitKey===hitKey&&delta.trackKey==='enemyHpDamage')).toBe(true);
 expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('uses the real first-chord parameter on Falan empowered normal packets, separate from the wind burst',()=>{
 const times=[1880,3060,5080,6400,7580,9600,12140],skillId=11100105,
   actual=run(1,times),neutral=structuredClone(source),skill=neutral.bundle.skills.find(s=>s.skillId===skillId),
   parent=skill.levelResolution.parentSkillId,level=actual.report.planningAdapter.skillConfiguration.levels[parent],
   bindings=skill.effectiveDamageLevels.find(l=>l.effectiveLevel===level).bindings.filter(b=>b.overrideRows.some(
     r=>r.valueParam.split('|').includes('17#2000')));
 expect(parent).toBe(11100101);
 expect(bindings).toHaveLength(9);
 for(const b of bindings){expect(b.formulaParameters[16]).toBe(2000);b.formulaParameters[16]=0;}
 const control=run(1,times,neutral),packets=actual.state.packets.filter(p=>p.sourceIdentity.skillId===skillId&&
   p.damage?.formulaParameters?.[16]===2000),
   byHit=new Map(packets.map(p=>[p.hitKey,p])),
   hits=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.delta>0&&byHit.has(d.hitKey)),
   a=hits(actual.report),z=hits(control.report),
   evidence=r=>({hp:hits(r),marks:r.effects.commonMarkHits,lives:r.mainSkillLifecycles,pending:r.pendingDamageActions});
 if(process.env.PROMILIA_CAPTURE_FALAN_CHORD==='1')writeFileSync('work/cn-team-switch/falan-first-chord-empowered-normal-proof.json',
   JSON.stringify({times,parent,level,tableLeaves:bindings.map(b=>b.elementId),
     activePackets:packets.map(p=>({hitKey:p.hitKey,source:p.sourceIdentity})),variants:[actual.report,control.report].map(evidence)},null,2)+'\n');
 expect(a.length).toBeGreaterThan(0);
 expect(z.map(e=>e.hitKey)).toEqual(a.map(e=>e.hitKey));
 expect(a.every((e,i)=>e.delta>=z[i].delta)).toBe(true);
 expect(a.some((e,i)=>e.delta>z[i].delta)).toBe(true);
 expect(a.every(d=>byHit.get(d.hitKey).sourceIdentity.skillLevel===level&&
   byHit.get(d.hitKey).sourceIdentity.levelSourceSkillId===parent)).toBe(true);
 for(const r of [actual.report,control.report]){
   expect(r.actions.map(e=>e.skillId)).toEqual([11100112,...Array(6).fill(11100105),11100101]);
   expect(r.pendingDamageActions).toEqual([]);
 }
 const keys=new Set(a.map(e=>e.hitKey)),others=r=>r.deltas.filter(e=>e.trackKey!=='enemyHpDamage'||!keys.has(e.hitKey));
 expect(others(actual.report)).toEqual(others(control.report));
 expect(actual.report.effects.commonMarkHits.some(e=>e.element==='wind'&&e.enemyHpDamage>0)).toBe(true);
 expect(actual.report.effects.commonMarkHits).toEqual(control.report.effects.commonMarkHits);
},60000);

it('creates the real grade-two shield and changes subsequent weakness through the source 222 property',()=>{
 const times=[1880,3060,5080,6400,7580,9600,12140],actual=run(2,times),changed=structuredClone(source);
 for(const object of [...changed.objects,...changed.gradeSource.objects])if(object.data.fields.elementConfigId===111001563)
  object.data.fields.formulaParams.fields.formulaParamValues[0]=0;
 const without=run(2,times,changed),shield=actual.report.actorShields['actor-111001'];
 expect(shield.history).toHaveLength(1);expect(shield.finalState).toMatchObject([{kind:'value',remaining:216,damageTypes:[9],elementTypes:[10]}]);
 const property=actual.report.effects.layers.find(row=>row.elementId===111001563);
 expect(property).toMatchObject({attributeId:222,valueRaw:2000,timeMs:shield.history[0].timeMs});
 expect(actual.report.totals.enemyHpDamage).toBe(without.report.totals.enemyHpDamage);
 expect(actual.report.totals.enemyToughnessDamage).toBeGreaterThan(without.report.totals.enemyToughnessDamage);
 const first=actual.report.deltas.find(row=>row.trackKey==='enemyToughnessDamage'&&row.timeMs===shield.history[0].timeMs);
 expect(first.delta).toBe(without.report.deltas.find(row=>row.trackKey===first.trackKey&&row.hitKey===first.hitKey).delta);
 expect(actual.result.compilation.scenario.actors[0].nativeOwnedSkills.levels[11100162]).toBeUndefined();
 expect(actual.report.wholeCharacterAccepted).toBe(false);
},60000);
it('keeps the native ten-second listener cooldown and refreshes Cover without inventing a lost-element event',()=>{
 const {report}=run(2,[1880,3060,5080,6400,7580,9600,[11100112,20000],21880]);
 const shield=report.actorShields['actor-111001'];expect(shield.history).toHaveLength(2);
 expect(shield.history[1].timeMs-shield.history[0].timeMs).toBeGreaterThanOrEqual(10000);
 expect(shield.history[1].replaced).toEqual([shield.history[0].shieldId]);
 expect(shield.finalState.map(row=>row.remaining)).toEqual([0,216]);
 expect(report.effects.layers.filter(row=>row.elementId===111001563)).toHaveLength(2);
 expect(report.effects.layers.filter(row=>row.elementId===111001564&&row.passed)).toEqual([]);
 expect(report.effects.layers.some(row=>row.elementId===111001560&&row.reason==='cooldown')).toBe(true);
},60000);
