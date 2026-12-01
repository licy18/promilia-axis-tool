import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import roster from '../../data/cnPlayablePlanningRoster.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

it.each([5,6])('keeps all real public normal inputs and classifies the replaced entry fire ticks at Ruby grade %i',async grade=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,baseline={...CN_PLANNING_REFERENCE_BASELINE,
  nativePanel:1,initialEnergy:100,firstPassiveStartup:0,grade:0};
 const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const change=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
 const options={planning,teamSlots:[101003,103002,101008].map(characterId=>({characterId})),baseline,
  baselinesByCharacter:{101003:baseline,101008:baseline,103002:{...baseline,grade,firstPassiveStartup:1}},observationMs:60000,
  actions:[action('E-han',101003,10100312,0),change('to-ruby',101003,103002,2000),action('E-ruby',103002,10300212,4000),change('to-pepe',103002,101008,7000)]};
 const sources={101003:han,103002:ruby,101008:pepe},runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources[id]});
 const plans=new Map();
 const append=async(characterId,startMs,prefix)=>{
  const count=roster.characters.find(h=>h.characterId===characterId).normalChain.maxInputs;
  const result=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
   normalChain:{characterId,startMs,ids:Array.from({length:count},(_,i)=>`${prefix}-${i}`)}}});
  expect(result.ok,result.error).toBe(true);plans.set(prefix,result.report);options.actions.push(...result.report.normalChainPlan.actions);return result.report.normalChainPlan.actions;
 };
 expect(await append(101008,10000,'pepe')).toHaveLength(4);options.actions.push(change('back-ruby',101008,103002,14000));
 const rubyInputs=await append(103002,15000,'ruby'),rubyPlan=plans.get('ruby');expect(rubyInputs).toHaveLength(21);
 const rubyIds=new Set(rubyInputs.map(a=>a.id)),rubyLives=rubyPlan.mainSkillLifecycles.filter(l=>rubyIds.has(l.actionId));
 expect(rubyLives.slice(0,3).map(l=>[l.skillId,l.formIndex])).toEqual([[10300201,0],[10300202,0],[10300203,0]]);
 const nativeCast=ruby.programs.programs.find(p=>p.controlId===10300203&&p.formIndex===0).instructions.find(i=>i.ordinal===11);
 expect(nativeCast.fields).toMatchObject({bridge:{rawValue:3},interruptBehavior:{rawValue:1},allowAttack:true,skillId:10300201,skillIndex:1});
 expect(rubyPlan.normalContinuations).toContainEqual(expect.objectContaining({actionId:rubyInputs[2].id,
  kind:'source-interrupt-normal-continuation',sourceKey:nativeCast.sourceKey,nextSkillId:10300201,nextSkillIndex:1,
  timesMs:[rubyInputs[3].startMs]}));
 for(const elementId of [103002411,103002412]){
  const events=rubyPlan.nativeCounters.filter(e=>e.actorId==='actor-103002'&&e.elementId===elementId);
  expect(events.filter(e=>e.timeMs<=15000).at(-1).after).toBe(18);
  const spent=events.filter(e=>rubyIds.has(e.actionId)&&e.before>e.after);
  expect(spent.map(e=>e.actionId)).toEqual(rubyInputs.slice(3).map(a=>a.id));
  expect(spent.map(e=>[e.before,e.after])).toEqual(Array.from({length:18},(_,i)=>[18-i,17-i]));
 }
 const plannedCompletions=rubyPlan.actionCompletions.filter(c=>rubyIds.has(c.actionId));
 expect(plannedCompletions).toHaveLength(21);
 expect(plannedCompletions.every(c=>c.observedHitCount>0&&c.missingHitKeys.length===0)).toBe(true);
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const report=result.report;
 expect(report.pendingDamageActions).toEqual([]);expect(report.supersededDamageHits).toHaveLength(5);
 expect(report.supersededDamageHits.every(h=>h.actionId==='to-ruby:enter'&&h.actorId==='actor-103002'&&
  h.reason==='source-fire-timer-replaced'&&h.replacement.actionId==='E-ruby'&&h.replacement.timeMs===4620)).toBe(true);
 expect(report.actionCompletions.find(r=>r.actionId==='to-ruby:enter')).toMatchObject({status:'complete-follow-through',
  expectedHitCount:7,observedHitCount:7,supersededHitCount:5,missingHitKeys:[]});
 expect(report.actionCompletions.every(r=>r.missingHitKeys?.length===0&&['natural-end','complete-follow-through'].includes(r.status))).toBe(true);
 const observedHits=new Set(report.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.hitKey));
 const plannedHits=rubyPlan.displayFacts.filter(f=>rubyIds.has(f.actionId)).flatMap(f=>f.damageHitKeys);
 expect(plannedHits.length).toBeGreaterThan(0);expect(plannedHits.every(k=>observedHits.has(k))).toBe(true);
 expect(preview.report.actionCompletions.some(r=>r.status==='damage-interrupted')).toBe(false);
 expect(parseCnHeadlessReport(report)===report).toBe(true);
 const invalid=structuredClone(report);invalid.supersededDamageHits[0].replacement.actionId='missing-source-action';
 expect(parseCnHeadlessReport(invalid)).toBeNull();
 writeFileSync(`work/cn-team-switch/dot-replacement-current-${grade}-proof.json`,JSON.stringify({totals:report.totals,
  superseded:report.supersededDamageHits,completions:report.actionCompletions,rubyInputs:rubyInputs.map(a=>({id:a.id,startMs:a.startMs})),
  rubyForms:rubyLives.map(l=>({actionId:l.actionId,skillId:l.skillId,formIndex:l.formIndex})),
  resources:rubyPlan.nativeCounters.filter(e=>e.actorId==='actor-103002'),wholeCharacterAccepted:report.wholeCharacterAccepted},null,2)+'\n');
 expect(report.wholeCharacterAccepted).toBe(false);
// The source-complete case now replays three melee inputs plus 18 retained
// shots. The measured three-phase numerical replay takes about 256 seconds;
// this functional budget does not change the editor's 30-second ready check.
},420000);
