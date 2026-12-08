import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const objects=[...source.objects,...source.gradeSource.objects],formulas=[...new Map([...source.formulas,...source.gradeSource.formulas]
 .map(program=>[program.id,program.nativeProgram??program])).values()];
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100,targetDefense:1000};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:101003,skillId,startMs});
const build=(actions,data=source,extra={})=>applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101003}],
 baseline:{...baseline,...extra},actions},data));
const simulate=input=>createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));

const neutralColdDamage=({skillId,level,slot,value,leafIds})=>{
 const copy=structuredClone(source),skill=copy.bundle.skills.find(s=>s.skillId===skillId),
   rows=skill.effectiveDamageLevels.find(r=>r.effectiveLevel===level).bindings.filter(b=>leafIds.includes(b.elementId));
 expect(rows.map(b=>b.elementId).sort()).toEqual(leafIds);
 for(const b of rows){
   expect(b.overrideRows.some(e=>e.valueParam.split('|').includes(`${slot}#${value}`))).toBe(true);
   expect(b.formulaParameters[slot-1]).toBe(value);b.formulaParameters[slot-1]=0;
 }
 return copy;
};

it.each([
 {label:'E-second',inputSkillId:10100312,controlId:10100343,grade:2,slot:18,value:800,leafIds:[101003033,101003108]},
 {label:'Q-fourth',inputSkillId:10100313,controlId:10100313,grade:4,slot:19,value:1000,leafIds:[101003118,101003122]},
])('settles the real Cold chord multiplier from the original $label parameter table',({label,inputSkillId,controlId,grade,slot,value,leafIds})=>{
 const actions=[action('cast',inputSkillId,0)],run=(chord,data=source)=>simulate(build(actions,data,{grade:chord,
   ordinaryCritical:0,maxHp:10000000,targetToughness:100000})),
   actual=run(grade),below=run(grade-1),level=actual.actions.find(row=>row.id==='cast').skillLevel,
   params={skillId:inputSkillId,level,slot,value,leafIds},
   control=run(grade,neutralColdDamage(params)),
   replacementTable=controlId!==inputSkillId?run(grade,neutralColdDamage({...params,skillId:controlId})):null,
   hits=r=>r.deltas.filter(e=>e.actionId==='cast'&&e.trackKey==='enemyHpDamage'&&e.delta>0),
   life=r=>r.mainSkillLifecycles.find(e=>e.actionId==='cast');
 if(process.env.PROMILIA_CAPTURE_COLD_CHORD_DAMAGE==='1')
   writeFileSync(`work/cn-team-switch/cold-${label}-damage-proof.json`,JSON.stringify({actions,params,grade,
     variants:[actual,below,control,...(replacementTable?[replacementTable]:[])].map(r=>({action:r.actions.find(e=>e.id==='cast'),life:life(r),hits:hits(r),
       pending:r.pendingDamageActions})),
   },null,2)+'\n');
 expect(life(actual)).toMatchObject({controlId,formIndex:0});
 expect(life(below)).toMatchObject({controlId:inputSkillId,formIndex:0});
 const a=hits(actual),b=hits(control),trace=rows=>rows.map(e=>[e.hitKey,e.timeMs,e.delta]);
 expect(a.length).toBeGreaterThan(0);
 expect(a.map(e=>e.hitKey)).toEqual(b.map(e=>e.hitKey));
 expect(a.every((e,i)=>e.delta>=b[i].delta)).toBe(true);
 expect(a.some((e,i)=>e.delta>b[i].delta)).toBe(true);
 expect(actual.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(control.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
 if(replacementTable){
   expect(trace(hits(replacementTable))).toEqual(trace(a));
   expect(hits(below).map(e=>[e.timeMs,e.delta])).toEqual(b.map(e=>[e.timeMs,e.delta]));
 }else expect(trace(hits(below))).toEqual(trace(b));
 for(const r of [actual,below,control,...(replacementTable?[replacementTable]:[])])expect(r.pendingDamageActions).toEqual([]);
},90000);

const sequence=(data,nextSkillId=10100313,repeatE=false)=>{
 const actions=[action('cold-E',10100312,0)],first=build(actions,data),core=createCanonicalHeadlessCombatCore({gameData:first.gameData});
 const report=core.previewTimeline(first).report,projected=projectCnPlanningTimeline({planning,actions,report,current:true});
 const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:nextSkillId,cooldownReadiness:report.cooldownReadiness});
 actions.push(action(nextSkillId===10100313?'cold-Q':'cold-heavy',nextSkillId,startMs));
 if(repeatE){
  const input=build(actions,data),later=core.previewTimeline(input).report;
  const next=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:later,current:true}),
   skillId:10100312,cooldownReadiness:later.cooldownReadiness});
  actions.push(action('cold-E-again',10100312,next));
 }
 return actions;
};
it('uses the actual BeforeSkill condition and ignores unused event triggerParam2 without replacing the 500ms cooldown',()=>{
 const actual=objects.find(row=>row.data.fields.elementConfigId===101003228),copy=structuredClone(actual);copy.data.fields.triggerParam2=0;
 const create=element=>createCnActorSourceTrigger({element,objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic});
 const a=create(actual),b=create(copy);expect(a).not.toBeNull();expect(b).not.toBeNull();
 const e={id:'before-real-E',eventType:5,skillId:10100312,battleTimeSeconds:1,sourceSequencePath:[50,1]};
 expect(a.execute(e).injections.map(row=>row.element.data.fields.elementConfigId)).toEqual([101003205]);
 expect(b.execute(e).injections.map(row=>row.element.data.fields.elementConfigId)).toEqual([101003205]);
 expect(a.execute({...e,battleTimeSeconds:1.2})).toMatchObject({passed:false,reason:'cooldown'});
});
it('applies mastery on E start without inventing the deferred rebound hit for a regular heavy',()=>{
 const report=simulate(build(sequence(source,10100310),source,{initialEnergy:0}));
 writeFileSync('work/cn-team-switch/cold-grade-start-sp-result.json',JSON.stringify(report,null,2));
 expect(report.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101003228))
  .toMatchObject({eventType:5,passed:true,timeMs:0});
 expect(report.effects.layers.find(row=>row.kind==='native-property-layer-injection'&&row.elementId===101003205))
  .toMatchObject({attributeId:229,valueRaw:800});
 const gains=report.effects.ownSpRecovery.filter(row=>row.elementId===101003208&&row.admitted);
 expect(gains).toEqual([]);
 expect(source.programs.programs.find(row=>row.controlId===10100327).instructions.some(row=>row.fields.normalReboundConfig?.fields.skillId===10100349)).toBe(true);
 expect(source.roster.characters[0].deferredInputs.some(row=>row.skillId===10100327)).toBe(true);
 expect(report.passiveStartup.some(row=>row.skillId===10100362)).toBe(false);
},30000);
it('unit-tests Item-to-source AfterDamage and SP using an explicitly retargeted condition fixture',()=>{
 const fixture=structuredClone(source);
 for(const row of [...fixture.objects,...fixture.gradeSource.objects])if(row.data.fields.elementConfigId===101003210)
  row.data.fields.triggerConditionList.find(condition=>condition.fields.conditionParam1===13).fields.conditionParam2=101003104;
 const report=simulate(build(sequence(fixture,10100310),fixture,{initialEnergy:0}));
 writeFileSync('work/cn-team-switch/cold-sp-unit-retargeted-fixture.json',JSON.stringify({kind:'unit-only-retargeted-condition',
  originalElementId:101003109,fixtureElementId:101003104,notCurrentClientBehavior:true,report},null,2));
 const gains=report.effects.ownSpRecovery.filter(row=>row.elementId===101003208&&row.admitted);
 expect(gains.length).toBeGreaterThan(0);expect(gains.every(row=>row.amount===5&&row.delta===5)).toBe(true);
},30000);
it('reads the real E target mark after HP and grants the Q element bonus without changing the triggering hit',()=>{
 const actions=sequence(source,10100313,true),disabled=structuredClone(source);
 for(const row of [...disabled.objects,...disabled.gradeSource.objects])if(row.data.fields.elementConfigId===101003226){
  row.data.fields.formulaParams.fields.formulaParamValues[6]=0;row.data.fields.functionParams[6]=0;
 }
 const actual=simulate(build(actions)),control=simulate(build(actions,disabled));
 writeFileSync('work/cn-team-switch/cold-grade-party-mark-result.json',JSON.stringify(actual,null,2));
 writeFileSync('work/cn-team-switch/cold-grade-party-mark-disabled.json',JSON.stringify(control,null,2));
 const buff=actual.effects.layers.find(row=>row.kind==='native-property-layer-injection'&&row.elementId===101003221);
 expect(buff).toMatchObject({targetEntityId:'actor-101003',attributeId:52,valueRaw:1600});
 expect(actual.effects.afterDamageTriggers.find(row=>row.elementId===101003226).effectName).toContain('全队');
 const hit=actual.deltas.find(row=>row.trackKey==='enemyHpDamage'&&row.timeMs===buff.timeMs&&row.actionId==='cold-Q');
 expect(hit.delta).toBe(control.deltas.find(row=>row.trackKey==='enemyHpDamage'&&row.hitKey===hit.hitKey).delta);
 const damage=(report,id)=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId===id).reduce((sum,row)=>sum+row.delta,0);
 expect(damage(actual,'cold-Q')).toBe(damage(control,'cold-Q'));
 expect(damage(actual,'cold-E-again')).toBeGreaterThan(damage(control,'cold-E-again'));
 const snapshotFor=id=>{
  const request=actual.independentSkillRequests.find(row=>row.actionId===id);
  return actual.effects.independentAttributeSnapshots.find(row=>row.instanceId===request.instanceId);
 };
 expect(snapshotFor('cold-Q').modifiers.some(row=>row.attributeId===52)).toBe(false);
 expect(snapshotFor('cold-E-again').modifiers.some(row=>row.attributeId===52&&row.valueRaw===1600)).toBe(true);
 expect(control.effects.layers.some(row=>row.kind==='native-property-layer-injection'&&row.elementId===101003221)).toBe(false);
 expect(actual.wholeCharacterAccepted).toBe(false);
},30000);
it('routes the source AllHero property to both real team members while the caster remains the source',()=>{
 const actions=sequence(source);
 actions.push(createCnPlanningSwitchDraft({catalog,id:'cold-switch',actorCharacterId:101003,targetCharacterId:101008,startMs:16000}));
 const sources=[source,pepe].map(raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,
  data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
 const makeTeam=()=>createCnTeamPlanningInput({planning,teamSlots:[{characterId:101003},{characterId:101008}],baseline,
  baselinesByCharacter:{101003:baseline,101008:{...baseline,grade:0,firstPassiveStartup:0}},actions},sources);
 const before=applyCnBossReleaseScope(makeTeam()),preview=createCanonicalHeadlessCombatCore({gameData:before.gameData}).previewTimeline(before).report;
 const next=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:preview,current:true}),
  skillId:10100812,cooldownReadiness:preview.cooldownReadiness});
 actions.push(createCnPlanningActionDraft({catalog,id:'pepe-E',characterId:101008,skillId:10100812,startMs:next}));
 const raw=makeTeam();
 expect(raw.project.actions.find(row=>row.id==='cold-E').skillId).toBe(10100343);
 const wrong={...raw,project:{...raw.project,actions:raw.project.actions.map(row=>row.id==='cold-E'?{...row,skillId:10100812}:row)}};
 expect(()=>applyCnBossReleaseScope(wrong)).toThrow('固定 Boss 动作范围');
 const input=applyCnBossReleaseScope(raw);
 const report=simulate(input);writeFileSync('work/cn-team-switch/cold-grade-real-team-result.json',JSON.stringify(report,null,2));
 const rows=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===101003221);
 expect([...new Set(rows.map(row=>row.targetEntityId))].sort()).toEqual(['actor-101003','actor-101008']);
 expect(rows.every(row=>row.actorId==='actor-101003'&&row.valueRaw===1600)).toBe(true);
 expect(report.pendingDamageActions).toEqual([]);
},30000);
