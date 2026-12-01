import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const objects=[...source.objects,...source.gradeSource.objects],node=id=>objects.find(row=>row.data.fields.elementConfigId===id);
function run({grade=0,p1=true,fixed=true,skillId=10200112,repeat=false,heavy=false,data=source}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const actions=[['first',0],...(repeat?[['second',30000]]:[])].map(([id,startMs])=>createCnPlanningActionDraft({catalog,id,characterId:102001,skillId,startMs}));
 if(heavy)actions.push(createCnPlanningActionDraft({catalog,id:'ground-H',characterId:102001,skillId:10200110,startMs:6000}));
 let input=createCnCharacterPlanningInput({planning,teamSlots:[{characterId:102001}],observationMs:45000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:p1?1:0,initialEnergy:100},actions},data);
 if(fixed)input=applyCnBossReleaseScope(input);
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('only recognizes the source-shaped deferred receive listener in the declared reference and refuses an actual receive event',()=>{
 expect(createCnActorSourceTrigger({element:node(102001110),objects})).toBeNull();
 const runtime=createCnActorSourceTrigger({element:node(102001110),objects,deferredReceiveDamageReference:true});expect(runtime).not.toBeNull();
 expect(runtime.deferredSkillIds).toEqual([10200149]);
 expect(runtime.deferredSustainElementId).toBe(102001093);
 for(const eventType of [13,16,17,44])expect(runtime.execute({eventType})).toMatchObject({passed:false,reason:'event-type'});
 expect(()=>runtime.execute({eventType:3})).toThrow('暂缓受伤反击执行');
});
it.each([0,1,6])('retains the independent real GP listener rather than expiring it with its 100ms parent, grade %s',grade=>{
 const report=run({grade});writeFileSync(`work/cn-team-switch/lily-guard-grade${grade}-proof.json`,JSON.stringify(report,null,2));
 const listeners=report.effects.layers.filter(row=>row.kind==='native-deferred-receive-listener');
 expect(listeners).toHaveLength(1);expect(listeners[0]).toMatchObject({elementId:grade?102001401:102001110,configuredDurationMs:grade?-1:7000,executionDeferred:true,eventType:3});
 const parent=report.effects.layers.find(row=>row.kind==='native-element-expiry'&&row.elementId===102001135);expect(parent).toBeDefined();
 const end=report.effects.layers.find(row=>row.kind==='native-element-expiry'&&row.elementId===(grade?102001401:102001110));
 if(grade)expect(end).toBeUndefined();else{expect(end.timeMs).toBeGreaterThan(parent.timeMs+6000);expect(end.timeMs).toBeLessThan(parent.timeMs+7100);}
 expect(report.unhandled.actionEffects.filter(row=>row.elementId===102001135)).toEqual([]);
 expect(report.mainSkillLifecycles.some(row=>row.skillId===10200149)).toBe(false);expect(report.pendingDamageActions).toEqual([]);
 expect(report.effects.sourceDamageEvents.some(row=>row.elementId===102001093)).toBe(false);
});
it('keeps E-granted GP when P1 is disabled and Q grants its source listener at its own frame',()=>{
 for(const options of [{p1:false},{skillId:10200113}]){
  const report=run(options),listeners=report.effects.layers.filter(row=>row.kind==='native-deferred-receive-listener');expect(listeners).toHaveLength(1);
  expect(listeners[0].elementId).toBe(102001110);if(options.skillId)expect(listeners[0].timeMs).toBeGreaterThan(1000);
  expect(report.mainSkillLifecycles.some(row=>row.skillId===10200149)).toBe(false);
 }
});

it('applies the real fourth and sixth chord E damage parameters without simulating a counter',()=>{
 const grades=[3,4,5,6],reports=grades.map(grade=>run({grade})),
   damage=r=>r.deltas.filter(e=>e.actionId==='first'&&e.trackKey==='enemyHpDamage'&&e.delta>0),
   action=r=>r.actions.find(e=>e.id==='first'),level=action(reports[3]).skillLevel;
 const zero=structuredClone(source),skill=zero.bundle.skills.find(r=>r.skillId===10200112),
   bindings=skill.effectiveDamageLevels.find(r=>r.effectiveLevel===level).bindings;
 expect(bindings.map(b=>b.elementId).sort()).toEqual([102001043,102001115]);
 for(const b of bindings){
   expect(b.formulaParameters[18]).toBe(2000);expect(b.formulaParameters[20]).toBe(2000);
   b.formulaParameters[20]=0;
 }
 const control=run({grade:6,data:zero}),rows=reports.map(damage),neutral=damage(control);
 if(process.env.PROMILIA_CAPTURE_LILY_CHORD_DAMAGE==='1')writeFileSync('work/cn-team-switch/lily-E-chord-damage-proof.json',JSON.stringify({
   level,grades,rows,neutral,lifecycles:reports.map(r=>r.mainSkillLifecycles),
   pending:reports.map(r=>r.pendingDamageActions),
 },null,2)+'\n');
 const facts=entries=>entries.map(e=>[e.hitKey,e.timeMs,e.delta]);
 expect(rows[0].length).toBeGreaterThan(0);
 for(const r of [...reports,control]){
   expect(action(r).skillLevel).toBe(level);
   expect(r.mainSkillLifecycles.find(e=>e.actionId==='first')).toMatchObject({controlId:10200112,formIndex:0});
   expect(r.mainSkillLifecycles.some(e=>e.controlId===10200149)).toBe(false);
   expect(r.pendingDamageActions).toEqual([]);
   expect(damage(r).map(e=>e.hitKey)).toEqual(rows[0].map(e=>e.hitKey));
   expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(reports[0].deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
 }
 expect(rows[1].every((e,i)=>e.delta>rows[0][i].delta)).toBe(true);
 expect(facts(rows[2])).toEqual(facts(rows[1]));
 expect(rows[3].every((e,i)=>e.delta>rows[2][i].delta)).toBe(true);
 expect(facts(neutral)).toEqual(facts(rows[1]));
},60000);

it('does not create the precision-counter resonance from a grounded heavy during the real guard window',()=>{
 const on=run({heavy:true}),off=run({heavy:true,p1:false});
 expect(on.effects.layers.some(e=>e.kind==='native-deferred-receive-listener'&&e.elementId===102001110&&e.timeMs<6000)).toBe(true);
 expect(on.mainSkillLifecycles.find(e=>e.actionId==='ground-H')).toMatchObject({controlId:10200110,formIndex:0});
 expect(on.mainSkillLifecycles.some(e=>[10200142,10200149].includes(e.controlId))).toBe(false);
 expect(on.effects.layers.some(e=>e.elementId===102001143)).toBe(false);
 expect(on.deltas.map(e=>[e.actionId,e.timeMs,e.trackKey,e.delta])).toEqual(off.deltas.map(e=>[e.actionId,e.timeMs,e.trackKey,e.delta]));
 expect(on.pendingDamageActions).toEqual([]);
});
it('reuses the native single-layer permanent listener on legal later E applications',()=>{
 const report=run({grade:1,repeat:true});writeFileSync('work/cn-team-switch/lily-guard-repeat-proof.json',JSON.stringify(report,null,2));
 const listeners=report.effects.layers.filter(row=>row.kind==='native-deferred-receive-listener');expect(listeners).toHaveLength(2);
 expect(listeners.every(row=>row.elementId===102001401&&row.configuredDurationMs===-1)).toBe(true);
 expect(report.mainSkillLifecycles.some(row=>row.skillId===10200149)).toBe(false);expect(report.pendingDamageActions).toEqual([]);
});
it('does not globally claim the receive/counter branch for an undeclared scene',()=>{
 const report=run({fixed:false});expect(report.effects.layers.some(row=>row.kind==='native-deferred-receive-listener')).toBe(false);
 expect(report.unhandled.actionEffects.some(row=>row.elementId===102001135)).toBe(true);
});
it('does not turn actual ally healing and HP changes into a received attack while GP is active',()=>{
 const luluka=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_108002.json','utf8'));
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:30000,teamSlots:[{characterId:108002},{characterId:102001}],baseline:base,
  baselinesByCharacter:{108002:base,102001:{...base,grade:1,firstPassiveStartup:1,actorInitialHpPercent:50}},actions:[
   createCnPlanningActionDraft({catalog,id:'lulu-A',characterId:108002,skillId:10800201,startMs:0}),
   createCnPlanningSwitchDraft({catalog,id:'to-lily',actorCharacterId:108002,targetCharacterId:102001,startMs:6000}),
   createCnPlanningActionDraft({catalog,id:'lily-E',characterId:102001,skillId:10200112,startMs:14000}),
  ]},[luluka,source]));
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 writeFileSync('work/cn-team-switch/lily-guard-friendly-heal-proof.json',JSON.stringify(report,null,2));
 const guard=report.effects.layers.find(row=>row.kind==='native-deferred-receive-listener'&&row.elementId===102001401);expect(guard).toBeDefined();
 const healing=report.effects.actorHealing.filter(row=>row.actorId==='actor-102001'&&row.timeMs>guard.timeMs&&row.appliedHealing>0);expect(healing.length).toBeGreaterThan(0);
 expect(report.effects.layers.some(row=>row.kind==='native-receive-heal-event'&&row.actorId==='actor-102001'&&row.timeMs>guard.timeMs)).toBe(true);
 expect(report.mainSkillLifecycles.some(row=>row.skillId===10200149)).toBe(false);expect(report.pendingDamageActions).toEqual([]);
},90000);
