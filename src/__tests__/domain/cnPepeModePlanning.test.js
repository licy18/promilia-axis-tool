import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const objects=[...source.objects,...source.gradeSource.objects],formulas=source.formulas.map(row=>row.nativeProgram??row);
const element=id=>objects.find(row=>row.data.fields.elementConfigId===id);
const listener=(id,extra={})=>createCnActorSourceTrigger({element:element(id),objects,formulas,ownerSkillReference:true,ownerStateReference:true,...extra});
const event=(extra={})=>({id:'native-event',eventType:6,skillId:10100846,skillSlot:1,battleTimeSeconds:16,sourceSequencePath:[800,0,0,99],...extra});
function run({grade=0,p1=true,during=false,holdStart=14500,afterStart,data=source}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const actions=[['E',10100812,0],...(during?[['hold',10100801,holdStart]]:[]),['after',10100801,afterStart??(during?16000:24000)]]
  .map(([id,skillId,startMs])=>createCnPlanningActionDraft({catalog,id,characterId:101008,skillId,startMs}));
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101008}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:p1?1:0,initialEnergy:100},actions},data));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('uses actual NOR Self-element conditions after skill and never consumes the listener while the source buff remains',()=>{
 const runtime=listener(101008192);expect(runtime).not.toBeNull();
 expect(runtime.execute(event({hasSelfElement:()=>true}))).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(event({hasSelfElement:id=>{expect(id).toBe(101008038);return false;}}))).toMatchObject({passed:true});
});
it('uses the actual lost-element target state and rejects unbound or different FSM operands',()=>{
 expect(listener(101008194,{ownerStateReference:false})).toBeNull();
 const runtime=listener(101008194);expect(runtime).not.toBeNull();
 expect(runtime.execute(event({eventType:12,elementId:101008038,targetInSkill:true}))).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(event({eventType:12,elementId:101008038,targetInSkill:false}))).toMatchObject({passed:true});
 const changed=structuredClone(element(101008194));changed.data.fields.triggerConditionList[1].fields.conditionParamList=[2];
 expect(createCnActorSourceTrigger({element:changed,objects,formulas,ownerStateReference:true})).toBeNull();
 expect(()=>listener(101008194).execute(event({eventType:12,elementId:101008038}))).toThrow('实际主技能状态');
});
it.each([0,6])('restores original normal and heavy slots when the real 15-second buff expires at idle, grade %s',grade=>{
 const report=run({grade});writeFileSync(`work/cn-team-switch/pepe-mode-idle-grade${grade}-proof.json`,JSON.stringify(report,null,2));
 expect(report.effects.layers.find(row=>row.kind==='native-element-expiry'&&row.elementId===101008038)).toMatchObject({timeMs:15000});
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId===101008038)).toMatchObject({timeMs:15000,passed:true,targetInSkill:false});
 expect(report.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId!==101008038).every(row=>!row.passed)).toBe(true);
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after')).toMatchObject({controlId:10100801,startedAtMs:24000});
 const restores=report.effects.skillIndices.filter(row=>row.applied&&row.operation==='remove-source');
 expect(new Set(restores.map(row=>row.skillId))).toEqual(new Set([10100801,10100810,10100842,10100846]));
 expect(report.unhandled.actionEffects.filter(row=>[101008191,101008192,101008194].includes(row.elementId))).toEqual([]);
});
it.each([0,6])('defers restoration during the special control action and clears it on real skill end, grade %s',grade=>{
 const report=run({grade,during:true});writeFileSync(`work/cn-team-switch/pepe-mode-held-grade${grade}-proof.json`,JSON.stringify(report,null,2));
 const hold=report.mainSkillLifecycles.find(row=>row.actionId==='hold');expect(hold).toMatchObject({controlId:10100846,startedAtMs:14500,stoppedAtMs:15500});
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId===101008038)).toMatchObject({timeMs:15000,passed:false,targetInSkill:true});
 const finish=report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008192&&row.passed);
 expect(finish).toMatchObject({timeMs:15500,eventType:6});
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after').controlId).toBe(10100801);
 expect(report.pendingDamageActions).toEqual([]);
});
it('keeps the mode lifecycle when P1 is off because the star skill grants the source buffs itself',()=>{
 const report=run({p1:false});expect(report.mainSkillLifecycles.find(row=>row.actionId==='after').controlId).toBe(10100801);
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.passed)).toMatchObject({timeMs:15000});
});
it('uses source order when skill end and buff expiry share a frame',()=>{
 const report=run({during:true,holdStart:14000});writeFileSync('work/cn-team-switch/pepe-mode-same-frame-proof.json',JSON.stringify(report,null,2));
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='hold').stoppedAtMs).toBe(15000);
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId===101008038))
  .toMatchObject({timeMs:15000,passed:true,targetInSkill:false});
 expect(report.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008192&&row.timeMs===15000).every(row=>!row.passed)).toBe(true);
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after').controlId).toBe(10100801);
});
it('preserves the input-captured skill on the same frame before the observed natural stop callback',()=>{
 const report=run({during:true,afterStart:15500});writeFileSync('work/cn-team-switch/pepe-mode-continuous-input-proof.json',JSON.stringify(report,null,2));
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='hold').stoppedAtMs).toBe(15500);
 // Current AttackInputAction reads GetNormalAttackSkill before DispatchInterruptEvent.
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after')).toMatchObject({startedAtMs:15500,controlId:10100846});
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008192&&row.passed)).toMatchObject({timeMs:15500});
});
it('reads the restored original normal on the next native update rather than keeping the mode permanently',()=>{
 const report=run({during:true,afterStart:15520});writeFileSync('work/cn-team-switch/pepe-mode-next-step-input-proof.json',JSON.stringify(report,null,2));
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after')).toMatchObject({startedAtMs:15520,controlId:10100801});
});
it('does not read a future element-phase expiry when a new input starts on that same frame',()=>{
 const report=run({afterStart:15000});writeFileSync('work/cn-team-switch/pepe-mode-input-before-expiry-proof.json',JSON.stringify(report,null,2));
 expect(report.mainSkillLifecycles.find(row=>row.actionId==='after')).toMatchObject({startedAtMs:15000,controlId:10100846,stoppedAtMs:16000});
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId===101008038))
  .toMatchObject({timeMs:15000,passed:false,targetInSkill:true});
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008192&&row.passed)).toMatchObject({timeMs:16000});
});
it('dispatches dispel loss once in the native element phase after main skill end (source counterfactual)',()=>{
 const data=structuredClone(source),nodes=[...data.objects,...data.gradeSource.objects],field=id=>nodes.find(row=>row.data.fields.elementConfigId===id).data.fields;
 field(101008192).triggerConditionType.rawValue=0;
 const target=nodes.find(row=>row.data.fields.elementConfigId===101008038).source;
 field(101008193).elementDataList=[{assetPath:target.assetPath,assetPathId:target.assetPathId,localId:target.localId,null:false}];
 const report=run({data});writeFileSync('work/cn-team-switch/pepe-mode-stop-callback-counterfactual-proof.json',JSON.stringify({scope:'condition/removal counterfactual; not current game values',report},null,2));
 const lost=report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194&&row.eventElementId===101008038);
 const end=report.mainSkillLifecycles.find(row=>row.actionId==='E');
 expect(lost).toMatchObject({timeMs:end.stoppedAtMs,passed:true,targetInSkill:false});
 expect(lost.sourceSequencePath.slice(0,2)).toEqual([end.stoppedAtMs/20,4]);
 const notices=report.effects.layers.filter(row=>row.kind==='native-dispel-element-lost'&&row.elementId===101008038);
 expect(notices).toHaveLength(1);expect(notices[0]).toMatchObject({timeMs:6060,nativeLossPhase:'after-native-element-update'});
});
it('restores a complete source chain after actual field exit even when re-entry has no ready star-carry skill',async()=>{
 const misa=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8'));
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===101008?source:misa});
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const actions=[['entry',107002,101008,1000],['out',101008,107002,5000],['back',107002,101008,9000]]
  .map(([id,actorCharacterId,targetCharacterId,startMs])=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs}));
 const options={planning,teamSlots:[{characterId:107002},{characterId:101008}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100},actions};
 const chain=await worker({id:'chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
  options:{...options,normalChain:{characterId:101008,startMs:12000,ids:['n1','n2','n3','n4']}}});
 expect(chain.ok,chain.error).toBe(true);expect(chain.report.normalChainPlan.actions).toHaveLength(4);
 const result=await worker({id:'settle',kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:[...actions,...chain.report.normalChainPlan.actions]}});
 expect(result.ok,result.error).toBe(true);const report=result.report;
 writeFileSync('work/cn-team-switch/pepe-mode-cooldown-return-proof.json',JSON.stringify(report,null,2));
 expect(report.teamSwitches.requests.every(row=>row.accepted)).toBe(true);
 expect(report.teamSwitches.releases.find(row=>row.switchActionId==='back'&&row.actorId==='actor-101008'))
  .toMatchObject({triggered:false,reason:'star-carry-cooldown'});
 const exit=report.playerSwitchExits.exits.find(row=>row.requestId==='out'&&row.actorId==='actor-101008');
 expect(exit.leftAtMs).toBeGreaterThan(5000);expect(exit.leftAtMs).toBeLessThan(9000);
 const clears=report.effects.layers.filter(row=>row.kind==='native-executor-exit-buff-clear'&&row.actorId==='actor-101008'&&[101008038,101008191].includes(row.elementId));
 expect(clears).toHaveLength(2);expect(clears.every(row=>row.timeMs===exit.leftAtMs)).toBe(true);
 expect(report.mainSkillLifecycles.filter(row=>/^n\d$/.test(row.actionId)).map(row=>row.controlId)).toEqual([10100801,10100802,10100803,10100804]);
},90000);

const pepeId=101008,misaId=107002,pepeActor='actor-101008',misaActor='actor-107002';
const stance=101008038,defense=101008210,critDamage=101008220,entryCrit=101008209;
const ownedStatIds=[defense,critDamage];
const layersFor=(r,ids)=>r.effects.layers.filter(e=>ids.includes(e.elementId));
const statGrants=(r,ids=ownedStatIds)=>layersFor(r,ids).filter(e=>e.kind==='native-property-layer-injection'&&e.applied);
const statRemovals=r=>layersFor(r,ownedStatIds).filter(e=>e.kind==='native-owned-property-remove');
const criticalDecisions=r=>r.ordinaryCriticalHits.map(e=>[e.hitKey,e.timeMs,e.chanceRaw,e.randomRaw,e.critical]);
const sourceHp=(r,hitKey)=>r.deltas.find(e=>e.hitKey===hitKey&&e.trackKey==='enemyHpDamage')?.delta;
const captureChord=(name,data)=>{
 if(process.env.PROMILIA_CAPTURE_PEPE_CHORD==='1')
  writeFileSync(`work/cn-team-switch/pepe-chord4-${name}-proof.json`,JSON.stringify(data,null,2)+'\n');
};
function chordDrafts(rows){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 return {planning,actions:rows.map(([id,time,who,skill,to])=>to==null?
   {...createCnPlanningActionDraft({catalog,id,characterId:who,skillId:skill,startMs:time}),
    ...(skill===10100801||skill===10700201?{normalInputMode:'tap'}:{})}:
   createCnPlanningSwitchDraft({catalog,id,actorCharacterId:who,targetCharacterId:to,startMs:time}))};
}
function chordRun(draft,{grade=4,seed=12345,neutral=[],misa=null,observationMs=23000}={}){
 const data=neutral.length?structuredClone(source):source;
 if(neutral.length)for(const o of [...data.objects,...data.gradeSource.objects])if(neutral.includes(o.data.fields.elementConfigId)){
  const f=o.data.fields;
  f.formulaParams.fields.formulaParamValues[0]=0;f.functionParams[0]=0;
 }
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
  grade,ordinaryCritical:1,ordinaryCriticalSeed:seed,targetDefense:1000,maxHp:10000000,targetToughness:100000};
 const value={...draft,baseline,observationMs,teamSlots:[{characterId:pepeId}],...(misa?{
   initialActorId:misaActor,teamSlots:[{characterId:misaId},{characterId:pepeId}],
   baselinesByCharacter:{[pepeId]:baseline,[misaId]:{...baseline,initialEnergy:30,grade:0,ordinaryCritical:0}}
 }: {})};
 const input=applyCnBossReleaseScope(misa?createCnTeamPlanningInput(value,[misa,data]):createCnCharacterPlanningInput(value,data));
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 const r=createCnResultReport(result);
 const active=(timeMs,targetId=pepeActor)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId,calculatorOnly:true})
  .filter(e=>ownedStatIds.some(id=>e.effectId.includes(`ast_${id}.asset`)))
  .map(e=>({targetId,source:e.sourceActorId,stacks:e.stacks,modifiers:e.modifiers}));
 return {r,active};
}
const assertOnlyCritDamage=(r,zero)=>{
 expect(criticalDecisions(r)).toEqual(criticalDecisions(zero));
 expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.hitKey)).toEqual(zero.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.hitKey));
};

it('applies the fourth-chord owned stats at the actual Q frame and only changes critical damage during the window',()=>{
 const draft=chordDrafts([['Q',0,pepeId,10100813]]);
 const {r:actual,active}=chordRun(draft),{r:below}=chordRun(draft,{grade:3}),{r:zero}=chordRun(draft,{neutral:ownedStatIds});
 const grants=statGrants(actual),expiry=layersFor(actual,[stance]).find(e=>e.kind==='native-element-expiry'),at=grants[0]?.timeMs;
 const inspect=r=>r.ordinaryCriticalHits.map(e=>({...e,hp:sourceHp(r,e.hitKey)}));
 captureChord('q',{actions:draft.actions,grants,expiry,removals:statRemovals(actual),hits:[actual,below,zero].map(inspect),
  before:at==null?null:active(at-20),after:at==null?null:active(at+20),pending:actual.pendingDamageActions});
 expect(grants.map(e=>[e.elementId,e.attributeId,e.valueRaw,e.actionId])).toEqual([[defense,3,3000,'Q'],[critDamage,8,3000,'Q']]);
 expect(at).toBeGreaterThan(0);expect(grants.every(e=>e.timeMs===at&&e.parentElementId===stance)).toBe(true);
 expect(statGrants(below)).toEqual([]);
 expect(expiry.lifetime.sourceDurationMs).toBe(15000);
 expect(statRemovals(actual).map(e=>[e.elementId,e.timeMs])).toEqual(ownedStatIds.map(id=>[id,expiry.timeMs]));
 expect(active(at-20)).toEqual([]);expect(active(at+20)).toHaveLength(2);expect(active(expiry.timeMs+20)).toEqual([]);
 assertOnlyCritDamage(actual,zero);
 const crits=actual.ordinaryCriticalHits.filter(e=>e.critical);
 expect(crits.some(e=>e.timeMs<at&&sourceHp(actual,e.hitKey)===sourceHp(zero,e.hitKey))).toBe(true);
 expect(crits.some(e=>e.timeMs>at&&sourceHp(actual,e.hitKey)>sourceHp(zero,e.hitKey))).toBe(true);
 for(const e of actual.ordinaryCriticalHits.filter(e=>!e.critical||e.timeMs<at))
  expect(sourceHp(actual,e.hitKey)).toBe(sourceHp(zero,e.hitKey));
 expect(actual.pendingDamageActions).toEqual([]);
},60000);

it('refreshes fourth-chord stats through real entry and E, clears at field exit, and does not restore them on cooldown reentry',()=>{
 const misa=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8'));
 const draft=chordDrafts([['entry',1000,misaId,null,pepeId],['E',5020,pepeId,10100812],['out',11300,pepeId,null,misaId],
  ['misa-A',12200,misaId,10700201],['back',16600,misaId,null,pepeId],['returned-A',17600,pepeId,10100801]]);
 const {r:actual,active}=chordRun(draft,{misa,observationMs:28000});
 const {r:zero}=chordRun(draft,{misa,observationMs:28000,neutral:ownedStatIds});
 const {r:below}=chordRun(draft,{misa,observationMs:28000,grade:3});
 const exit=actual.playerSwitchExits.exits.find(e=>e.requestId==='out'),grants=statGrants(actual);
 const activeTimes=[1980,5040,11300,exit.leftAtMs+20,17620];
 captureChord('team',{actions:draft.actions,grants,exit,removals:statRemovals(actual),critRate:statGrants(actual,[entryCrit]),
  active:activeTimes.map(time=>({time,pepe:active(time),misa:active(time,misaActor)})),
  lifecycle:actual.mainSkillLifecycles,requests:actual.teamSwitches.requests,releases:actual.teamSwitches.releases,
  hits:[actual,below,zero].map(r=>r.ordinaryCriticalHits.map(e=>({...e,hp:sourceHp(r,e.hitKey)}))),
  deltas:[actual,below,zero].map(r=>r.deltas),pending:actual.pendingDamageActions});
 expect(actual.teamSwitches.requests.every(e=>e.accepted)).toBe(true);
 expect(actual.teamSwitches.releases.find(e=>e.switchActionId==='entry'&&e.actorId===pepeActor)).toMatchObject({triggered:true,skillId:10100821});
 expect(actual.teamSwitches.releases.find(e=>e.switchActionId==='back'&&e.actorId===pepeActor)).toMatchObject({triggered:false,reason:'star-carry-cooldown'});
 expect(grants.map(e=>[e.actionId,e.elementId,e.valueRaw])).toEqual(['entry:enter','E'].flatMap(id=>ownedStatIds.map(stat=>[id,stat,3000])));
 expect(statGrants(actual,[entryCrit]).map(e=>[e.actionId,e.valueRaw])).toEqual([['entry:enter',2000]]);
 expect(statGrants(below)).toEqual([]);expect(statGrants(below,[entryCrit]).map(e=>e.valueRaw)).toEqual([2000]);
 expect(exit.leftAtMs).toBeGreaterThan(11300);
 expect(statRemovals(actual).filter(e=>e.timeMs>5020).map(e=>[e.elementId,e.timeMs])).toEqual(ownedStatIds.map(id=>[id,exit.leftAtMs]));
 for(const time of activeTimes.slice(0,3))expect(active(time)).toMatchObject(ownedStatIds.map(()=>({targetId:pepeActor,source:pepeActor,stacks:1})));
 expect(active(5040).flatMap(e=>e.modifiers.map(m=>[m.attributeId,m.bucket,m.valueRaw]))).toEqual([
  [3,'dynamicPercent',3000],[8,'dynamicExtra',3000],
 ]);
 for(const time of activeTimes.slice(3))expect(active(time)).toEqual([]);
 for(const time of activeTimes)expect(active(time,misaActor)).toEqual([]);
 expect(actual.mainSkillLifecycles.find(e=>e.actionId==='returned-A').controlId).toBe(10100801);
 assertOnlyCritDamage(actual,zero);
 expect(actual.ordinaryCriticalHits.filter(e=>e.actionId==='E').every(e=>e.chanceRaw===2500)).toBe(true);
 expect(actual.ordinaryCriticalHits.find(e=>e.actionId==='returned-A').chanceRaw).toBe(500);
 expect(actual.ordinaryCriticalHits.some(e=>e.actionId==='E'&&e.critical&&sourceHp(actual,e.hitKey)>sourceHp(zero,e.hitKey))).toBe(true);
 for(const e of actual.ordinaryCriticalHits.filter(e=>!e.critical))expect(sourceHp(actual,e.hitKey)).toBe(sourceHp(zero,e.hitKey));
 for(const id of ['misa-A','returned-A']){
  const hits=r=>r.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage');
  expect(hits(actual).some(e=>e.delta>0)).toBe(true);expect(hits(actual)).toEqual(hits(zero));
 }
 expect(actual.pendingDamageActions).toEqual([]);
},120000);
