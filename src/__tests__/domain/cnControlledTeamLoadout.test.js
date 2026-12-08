import {beforeAll,describe,it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import kata from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import sceneTemplate from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnCharacterPlanningInput,inspectCnCharacterPlanning} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../../simulation/mechanics/cnPlayerSwitchState';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';

const loadout={...attributes,effects},planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const gear=ids=>ids.map(id=>({id,level:0,quality:0,grade:0})),starGear=gear([1460911,1461011,1461111,1461411]);
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100};
const skill=(id,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:101010,skillId:10101012,startMs}),
 swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
function options(mode='entry'){
 const value={planning,teamSlots:[{characterId:108005},{characterId:101010}],initialActorId:'actor-108005',baseline,
  baselinesByCharacter:{108005:{...baseline,nativeEquipment:gear([1371711,1371811,1371911,1372011])},101010:{...baseline,nativeEquipment:starGear}},
  actions:[createCnPlanningActionDraft({catalog,id:'kata-E',characterId:108005,skillId:10800512,startMs:0}),
   swap('first-enter',108005,101010,6000),skill('xiaoyu-E',10000)]};
 if(mode==='no-switch'){value.initialActorId='actor-101010';value.actions=[skill('xiaoyu-E',0)];}
 if(mode==='repeat')value.actions=[value.actions[0],swap('first-enter',108005,101010,6000),swap('to-kata',101010,108005,10000),
  swap('second-enter',108005,101010,14000),skill('xiaoyu-E',18000)];
 return value;
}
const prepare=value=>applyCnBossReleaseScope(createCnTeamPlanningInput(value,[kata,xiaoyu],loadout));
function run(mode,{soulessenceId}={}){
 const value=options(mode);
 if(soulessenceId)Object.assign(value.baselinesByCharacter[101010],{soulessenceId,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0});
 const input=prepare(value),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 return {input,result,report:createCnResultReport(result)};}
const mastery=report=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('199999092'));

it('admits the controlled profile through actual team context while retaining the standalone restriction',()=>{
 expect(inspectCnPlanningCalculation({...options(),loadoutCatalog:loadout}).issues).toEqual([]);
 const solo={planning,teamSlots:[{characterId:101010}],baseline:options().baselinesByCharacter[101010],actions:[skill('solo-E',0)],loadoutCatalog:loadout};
 expect(inspectCnCharacterPlanning(solo).issues.join(' ')).toContain('星月齐音');
 expect(()=>createCnCharacterPlanningInput(solo,xiaoyu,loadout)).toThrow('星月齐音');
 expect(effects.sets.find(s=>s.setId===8).automaticSupported).toBe(false);
});
it('keeps the declared opening star-carry and a core input without fixed Boss binding outside the solo loadout scope',()=>{
 const scoped=withCnBossLoadoutReference(loadout),solo={planning,teamSlots:[{characterId:101010}],
  baseline:options().baselinesByCharacter[101010],actions:[skill('solo-E',0)],loadoutCatalog:scoped};
 const entry=createCnPlanningActionDraft({catalog,id:'opening-entry',characterId:101010,skillId:10101021,startMs:0});
 expect(inspectCnCharacterPlanning({...solo,actions:[entry]}).issues.join(' ')).toContain('星月齐音');
 const unbound=createCnCharacterPlanningInput(solo,xiaoyu,scoped);
 expect(()=>createCanonicalHeadlessCombatCore({gameData:unbound.gameData}).simulate(unbound)).toThrow('固定 Boss');
},30000);
it('settles solo set-8 penetration after actual damage while switch-only soul and grade stay dormant',async()=>{
 const source=createImmutableRuntimeSource(xiaoyu,x=>[x.bundle,x.programs,x.objects,x.formulas,x.bulletGraph,x.sourceTables,
  x.roster,x.summonSource,x.gradeSource,x.actionPresentations,x.runtimeElementDependencies]);
 const worker=data=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source,loadLoadout:async()=>data,loadTemplate:async()=>sceneTemplate});
 const q=createCnPlanningActionDraft({catalog,id:'solo-Q',characterId:101010,skillId:10101013,startMs:0});
 const value={planning,teamSlots:[{characterId:101010}],observationMs:39000,actions:[q],
  baseline:{...baseline,targetDefense:1000,grade:6,soulessenceId:10048,
   nativeEquipment:starGear.map(item=>({...item,grade:[1461111,1461411].includes(item.id)?6:0}))}};
 const current=worker(loadout),request={kind:'cn-planning',bossScope:true};
 const chain=await current({...request,resultMode:'normal-chain',options:{...value,normalChain:{characterId:101010,startMs:5720,
  ids:Array.from({length:xiaoyu.roster.characters[0].normalChain.maxInputs},(_,index)=>`solo-A${index}`)}}});
 expect(chain.ok,chain.error).toBe(true);
 value.actions.push(...chain.report.normalChainPlan.actions,skill('solo-late-E',15000));
 const actual=await current({...request,resultMode:'full',options:value});
 const zero=structuredClone(loadout),element=zero.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===199999094).data.fields;
 element.formulaParams.fields.formulaParamValues[0]=element.functionParams[0]=0;
 const neutral=await worker(zero)({...request,resultMode:'full',options:value});
 expect(actual.ok,actual.error).toBe(true);expect(neutral.ok,neutral.error).toBe(true);
 const a=actual.report,b=neutral.report,life=a.effects.loadoutLifecycle;
 expect(a.cultivationAttributes[0].loadout.resolvedEffects.map(row=>row.skillId)).toEqual(expect.arrayContaining([19998203,19991010,1900920]));
 expect(a.effects.equipment.some(row=>row.eventType===34)).toBe(false);
 expect(life.some(row=>[199999092,199999174,199999175,19009202].includes(row.sourceIdentity.elementConfigId))).toBe(false);
 const pen=life.find(e=>e.type==='EFFECT_APPLIED'&&e.sourceIdentity.elementConfigId===199999094);
 expect(pen).toMatchObject({targetId:'actor-101010',sourceIdentity:{calculationPhase:'after-hp-and-weakness',nativeDamagePropertyEventId:expect.any(String)},
  modifiers:[expect.objectContaining({attributeId:29,valueRaw:800})]});
 const hp=(r,key)=>r.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===key)?.delta;
 expect(hp(a,pen.sourceIdentity.causedByHitKey)).toBe(hp(b,pen.sourceIdentity.causedByHitKey));
 expect(a.deltas.some(d=>d.actionId==='solo-late-E'&&d.trackKey==='enemyHpDamage'&&d.delta>hp(b,d.hitKey))).toBe(true);
 expect(a.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(b.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 expect(a.pendingDamageActions).toEqual([]);expect(b.pendingDamageActions).toEqual([]);
 if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')writeFileSync('work/cn-team-switch/solo-fixed-loadout-set8-proof.json',JSON.stringify({
  actions:value.actions.map(action=>[action.id,action.startMs]),life,actualTotals:a.totals,neutralTotals:b.totals,
  causingHit:[hp(a,pen.sourceIdentity.causedByHitKey),hp(b,pen.sourceIdentity.causedByHitKey)],
  followup:a.deltas.filter(d=>d.actionId==='solo-late-E'&&d.trackKey==='enemyHpDamage').map(d=>({hitKey:d.hitKey,actual:d.delta,neutral:hp(b,d.hitKey)}))},null,2)+'\n');
},45000);
it('uses existing actor capability and real team state without constructing a single-hero switch substitute',()=>{
 const input=prepare(options());expect(input.cnCombatContract.playerSwitches).toBeUndefined();
 expect(input.cnCombatContract.teamSwitches.roster).toHaveLength(2);
 expect(input.project.actors.find(a=>a.characterId===101010).playerSwitchPolicy).toBe(CN_CONTROLLED_HERO_ACTION_POLICY);
 expect(input.cnCombatContract.automaticLoadoutElements.switchEventPolicy).toBe('source-player-switch-lifecycle-reference');
});
it('applies actual SwitchEnter mastery to the equipped owner without leaking into the prior teammate snapshot',()=>{
 const {report}=run('entry');expect(report.pendingDamageActions).toEqual([]);
 const applied=mastery(report).filter(e=>e.type==='EFFECT_APPLIED');expect(applied).toHaveLength(1);
 expect(applied[0]).toMatchObject({timeMs:6000,actorId:'actor-101010',targetId:'actor-101010',appliedToCalculators:true});
 expect(applied[0].modifiers).toContainEqual(expect.objectContaining({attributeId:229,valueRaw:175}));
 expect(applied[0].sourceIdentity.nativeDurationMs).toBe(15000);
 expect(report.effects.independentAttributeSnapshots.filter(s=>s.actorId==='actor-108005').every(s=>
  !s.modifiers.some(m=>m.attributeId===229&&m.valueRaw===175))).toBe(true);
 expect(report.effects.equipment.some(e=>e.eventType===2&&e.skillId===effects.sets.find(s=>s.setId===8).skillId&&e.passed)).toBe(false);
},30000);
for(const [entry,level,selections]of [[1022,4,[[1467911,1],[1462211,6]]],
 [1022,5,[[1467911,3],[1462211,6]]],[1022,6,[[1467911,6],[1462211,6]]],
 [1023,3,[[1461111,2],[1461411,6]]],[1023,4,[[1461111,6],[1461411,6]]]])
it(`merges actual ordinary controlled entry ${entry} to level ${level} across distinct equipment slots`,()=>{
 const value=options();value.baselinesByCharacter[101010].nativeEquipment=selections.map(([id,grade])=>({id,grade,level:0,quality:0}));
 const input=prepare(value),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result),
  panel=result.compilation.scenario.actors.find(a=>a.characterId===101010).cnCultivationAttributes.loadout,
  merged=panel.equipment.mergedSkillEntries.find(e=>e.skillEntryId===entry),profile=effects.gradeSkills.find(p=>p.skillEntryId===entry&&p.level===level);
 expect(merged.row.skillType).toBe(1);expect(merged.contributions).toHaveLength(2);expect(merged.level).toBe(level);
 for(const effect of profile.rules[0].effects){const applied=report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes(`ast_${effect.elementId}.asset`));
  expect(applied).toMatchObject({timeMs:6000,actorId:'actor-101010',targetId:'actor-101010'});
  expect(applied.sourceIdentity.skillLevel).toBe(level);
  expect(applied.modifiers.map(m=>[m.attributeId,m.valueRaw])).toEqual(effect.modifiers.map(m=>[m.attributeId,m.valueRaw]));}
 expect(report.pendingDamageActions).toEqual([]);
},30000);
describe('feeds both actual set rules into native settlement with unchanged clocks and resources',()=>{
 const immutable=source=>createImmutableRuntimeSource(source,x=>[x.bundle,x.programs,x.objects,x.formulas,x.bulletGraph,x.sourceTables,
  x.roster,x.summonSource,x.gradeSource,x.actionPresentations,x.runtimeElementDependencies]);
 let actual,replay;
 beforeAll(async()=>{
  const sources=[immutable(kata),immutable(xiaoyu)],value=options();
  value.baseline={...value.baseline,targetDefense:1000};value.observationMs=60000;
  for(const id of [108005,101010])value.baselinesByCharacter[id]={...value.baselinesByCharacter[id],targetDefense:1000};
  value.baselinesByCharacter[101010].grade=6;
  value.actions[2]=createCnPlanningActionDraft({catalog,id:'xiaoyu-Q',characterId:101010,skillId:10101013,startMs:10000});
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(source=>source.bundle.hero.id===id),
   loadLoadout:async()=>loadout,loadTemplate:async()=>sceneTemplate});
  const preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:value});expect(preview.ok,preview.error).toBe(true);
  const projected=projectCnPlanningTimeline({planning,actions:value.actions,report:preview.report,current:true}),
   startMs=suggestCnPlanningAppendStart({actions:value.actions,projectedActions:projected,skillId:10101001,cooldownReadiness:preview.report.cooldownReadiness});
  const normal=await worker({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...value,
   normalChain:{characterId:101010,startMs,ids:Array.from({length:xiaoyu.roster.characters[0].normalChain.maxInputs},(_,i)=>'tuning-A'+i)}}});
  expect(normal.ok,normal.error).toBe(true);value.actions.push(...normal.report.normalChainPlan.actions);
  replay=attributeId=>{
   const data=structuredClone(loadout);
   if(attributeId===229||attributeId===29){
    const elementId=attributeId===229?199999092:199999094,
      field=data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===elementId).data.fields;
    field.formulaParams.fields.formulaParamValues[0]=field.functionParams[0]=0;
   }
   const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,sources,data,sceneTemplate.cnCombatContract.automaticBulletBirths));
   return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  actual=replay(null);expect(actual.pendingDamageActions).toEqual([]);
 },30000);
 const hp=(r,key)=>r.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===key)?.delta;
 const unchanged=r=>{
  expect(r.pendingDamageActions).toEqual([]);
  expect(r.deltas.map(d=>[d.trackKey,d.hitKey,d.actionId,d.actorId,d.timeMs])).toEqual(actual.deltas.map(d=>[d.trackKey,d.hitKey,d.actionId,d.actorId,d.timeMs]));
  expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(actual.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 };
 it('uses switch-entry mastery in the consumed mark and the independent owner snapshot',()=>{
  const zero=replay(229),wind=actual.effects.commonMarkHits.find(h=>h.element==='wind'&&h.kind==='consumed');
  expect(wind).toBeTruthy();expect(hp(actual,wind.hitKey)).toBeGreaterThan(hp(zero,wind.hitKey));
  expect(actual.effects.independentAttributeSnapshots.filter(s=>s.actorId==='actor-101010').some(s=>
   s.modifiers.some(m=>m.attributeId===229&&m.valueRaw===175))).toBe(true);
  unchanged(zero);
 },30000);
 it('still applies the independent after-damage penetration to later armored HP',()=>{
  const zero=replay(29),pen=actual.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('199999094'));
   expect(pen?.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:expect.any(String),calculationPhase:'after-hp-and-weakness'});
   expect(hp(actual,pen.sourceIdentity.causedByHitKey)).toBe(hp(zero,pen.sourceIdentity.causedByHitKey));
   expect(actual.deltas.some(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>=pen.timeMs&&d.delta>hp(zero,d.hitKey))).toBe(true);
  unchanged(zero);
 },30000);
});
it('does not manufacture a SwitchEnter event for the declared initial foreground without a switch command',()=>{
 const {report}=run('no-switch');expect(report.pendingDamageActions).toEqual([]);
 expect(report.teamSwitches.releases).toEqual([]);expect(mastery(report)).toEqual([]);
});
it('refreshes the owner buff on a real re-entry even when star-carry cooldown skips the entry skill',()=>{
 const {report}=run('repeat',{soulessenceId:10216});expect(report.pendingDamageActions).toEqual([]);
 expect(report.playerSwitchState.requests.every(r=>r.accepted)).toBe(true);
 const skipped=report.teamSwitches.releases.find(r=>r.switchActionId==='second-enter'&&r.triggerPhase==='on-enter');
 expect(skipped).toMatchObject({characterId:101010,triggered:false,reason:'star-carry-cooldown'});
 expect(mastery(report).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)).map(e=>[e.timeMs,e.actorId,e.targetId])).toEqual(
  [[6000,'actor-101010','actor-101010'],[14000,'actor-101010','actor-101010']]);
 const procs=report.effects.equipment.filter(e=>e.eventType===34&&e.setId===8);
 expect(procs.map(e=>[e.switchRequestId,e.passed])).toEqual([['first-enter',true],['second-enter',true]]);
 expect(procs[0].actionId).toBeTruthy();expect(procs[1].actionId).toBeNull();
 expect(report.effects.layers.filter(e=>e.kind==='native-source-player-shield'&&e.elementId===19007805)
  .map(e=>[e.operation,e.timeMs])).toEqual([['grant',6000]]);
 expect(mastery(report).filter(e=>e.type==='EFFECT_EXPIRED').map(e=>e.timeMs)).toEqual([29000]);
 expect(mastery(report).some(e=>e.timeMs===10000)).toBe(false);
},30000);
it('uses the same entering owner for the team soul and set, with each root keeping its own cooldown and recipients',()=>{
 const party=run('repeat',{soulessenceId:10048}).report,throttled=run('repeat',{soulessenceId:10222}).report;
 const rec=party.effects.equipment.filter(e=>e.eventType===34&&e.passed&&e.switchRequestId==='second-enter');
 expect(rec.map(e=>e.skillId).sort((a,b)=>a-b)).toEqual([1900920,19998203]);
 expect(new Set(rec.map(e=>e.nativeSwitchEventId)).size).toBe(1);
 const active=r=>r.effects.loadoutLifecycle.filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
 const partyEffects=active(party).filter(e=>e.effectId.includes('19009202')&&e.timeMs===14000);
 expect(partyEffects.map(e=>e.targetId).sort()).toEqual(['actor-101010','actor-108005']);
 expect(partyEffects.every(e=>e.sourceIdentity.nativeSwitchEventId===rec[0].nativeSwitchEventId)).toBe(true);
 const own=throttled.effects.equipment.filter(e=>e.eventType===34&&e.skillId===1901180);
 expect(own.map(e=>[e.timeMs,e.passed,e.reason??null])).toEqual([[6000,true,null],[14000,false,'cooldown']]);
 expect(active(throttled).filter(e=>e.effectId.includes('19011802')).map(e=>e.timeMs)).toEqual([6000]);
 const exit=throttled.playerSwitchExits.exits.find(e=>e.requestId==='to-kata');
 const end=throttled.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_EXPIRED'&&e.effectId.includes('19011802'));
 expect(end.timeMs).toBeGreaterThan(exit.leftAtMs);
},60000);
it('rejects controlled loadout execution after its actual switch-event binding is removed',()=>{
 const input=prepare(options());delete input.cnCombatContract.automaticLoadoutElements.switchEventPolicy;
 expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('executed player-switch lifecycle');
});
it('preloads the declared constant equipment effect for an idle roster owner without fabricating an action',()=>{
 const value=options();value.actions=[value.actions[0]];
 value.baselinesByCharacter[101010].nativeEquipment=[{id:1461411,grade:6,level:0,quality:0}];
 const input=prepare(value),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 expect(report.actions.some(a=>a.actorId==='actor-101010')).toBe(false);
 expect(report.actions.some(a=>a.id.startsWith('prepare-'))).toBe(false);
 const applied=report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('199999185'));
 expect(applied).toMatchObject({timeMs:0,actionId:null,actorId:'actor-101010',targetId:'actor-101010',appliedToCalculators:true});
 expect(applied.sourceIdentity).toMatchObject({nativeLoadoutPolicy:'source-preloaded-owner-property-reference',
  initializationPolicy:'preloaded-before-p1-and-actions-reference',elementConfigId:199999185});
 expect(applied.modifiers).toContainEqual(expect.objectContaining({attributeId:21,valueRaw:450,propertyTags:[302,303]}));
 expect(report.pendingDamageActions).toEqual([]);
},30000);
it('shares the source preload and switch lifecycle with real skills while keeping three-value settlement identical',()=>{
 const value=options('repeat'),owner='actor-101010',soul=19012701,gearEffect=199999185;
 value.observationMs=34000;
 for(const baseline of Object.values(value.baselinesByCharacter))baseline.initialEnergy=10;
 Object.assign(value.baselinesByCharacter[101010],{soulessenceId:10014,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0,
  nativeEquipment:starGear.map(item=>({...item,grade:item.id===1461411?6:0}))});
 value.actions.splice(2,0,skill('xiaoyu-first-e',8200));
 value.actions.at(-1).startMs=26000;
 const simulate=data=>{
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[kata,xiaoyu],data));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 };
 const old=structuredClone(loadout),neutral=structuredClone(loadout);
 for(const p of old.effects.gradeSkills)delete p.nativeInitialProperties;
 for(const p of neutral.effects.gradeSkills.filter(p=>p.skillEntryId===1901270))
  for(const row of p.overrides)row.valueParam=row.valueParam.replace(/^1#-?\d+/,'1#0');
 const report=simulate(loadout),compat=simulate(old),zero=simulate(neutral);
 const lifecycle=(r,id)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===id);
 const exit=report.playerSwitchExits.exits.find(e=>e.requestId==='to-kata');
 const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0);
 if(process.env.PROMILIA_CAPTURE_TEAM_INITIAL==='1')writeFileSync('work/cn-team-switch/team-initial-property-core-proof.json',JSON.stringify({
  exit,gear:lifecycle(report,gearEffect),soul:lifecycle(report,soul),set:mastery(report).map(e=>[e.type,e.timeMs,e.targetId]),
  hp:[report,compat,zero].map(r=>['kata-E','xiaoyu-first-e','xiaoyu-E'].map(id=>hp(r,id))),totals:report.totals,deltaRows:report.deltas.length
 },null,2)+'\n');
 for(const id of [soul,gearEffect]){
  const rows=lifecycle(report,id),applied=rows.filter(e=>e.type==='EFFECT_APPLIED');
  expect(applied).toHaveLength(1);
  expect(applied[0]).toMatchObject({timeMs:0,actionId:null,actorId:owner,targetId:owner,sourceIdentity:{
   nativeLoadoutPolicy:'source-preloaded-owner-property-reference',overrideRowIds:[expect.any(Number)]}});
  expect(rows.map(e=>[e.type,e.timeMs,e.targetId])).toEqual(lifecycle(compat,id).map(e=>[e.type,e.timeMs,e.targetId]));
 }
 expect(lifecycle(report,soul).map(e=>[e.type,e.timeMs])).toEqual([['EFFECT_APPLIED',0],['EFFECT_REMOVED',exit.leftAtMs]]);
 expect(lifecycle(report,soul)[1].sourceIdentity.clearTrigger).toBe('source-hero-field-exit');
 expect(report.activeLoadoutEffects.find(e=>e.effectId.includes('199999185'))).toMatchObject({permanent:true,expiresAtMs:null});
 expect(report.activeLoadoutEffects.some(e=>e.effectId.includes('19012701'))).toBe(false);
 expect(mastery(report).filter(e=>e.type==='EFFECT_APPLIED'||e.type==='EFFECT_REFRESHED').map(e=>e.timeMs)).toEqual([6000,14000]);
 expect(report.deltas).toEqual(compat.deltas);
 expect(Object.values(report.totals).every(value=>value>0)).toBe(true);
 expect(report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 expect(hp(report,'xiaoyu-first-e')).toBeGreaterThan(hp(zero,'xiaoyu-first-e'));
 for(const id of ['kata-E','xiaoyu-E']){
  expect(hp(report,id)).toBeGreaterThan(0);
  expect(hp(report,id)).toBe(hp(zero,id));
 }
 expect(report.pendingDamageActions).toEqual([]);
},90000);
for(const [entry,level,id,grade]of [[1022,1,1467911,1],[1022,2,1467911,3],[1022,3,1462211,6],
 [1023,1,1461111,2],[1023,2,1461111,6]])it(`routes real controlled grade entry ${entry} level ${level} to its entering owner`,()=>{
 const value=options();value.baselinesByCharacter[101010].nativeEquipment=[{id,grade,level:0,quality:0}];
 const input=prepare(value),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result),
  panel=result.compilation.scenario.actors.find(a=>a.characterId===101010).cnCultivationAttributes.loadout,
  profile=effects.gradeSkills.find(p=>p.skillEntryId===entry&&p.level===level);
 expect(panel.equipment.mergedSkillEntries.find(e=>e.skillEntryId===entry).level).toBe(level);
 expect(profile.automaticSupported).toBe(false);expect(profile.controlledAutomaticSupported).toBe(true);
 for(const effect of profile.rules[0].effects){
  const applied=report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes(`ast_${effect.elementId}.asset`));
  expect(applied).toMatchObject({actorId:'actor-101010',targetId:'actor-101010',timeMs:6000,appliedToCalculators:true});
  expect(applied.sourceIdentity.skillLevel).toBe(level);
  expect(applied.modifiers.map(m=>[m.attributeId,m.valueRaw])).toEqual(effect.modifiers.map(m=>[m.attributeId,m.valueRaw]));
 }
 expect(report.pendingDamageActions).toEqual([]);
},30000);
