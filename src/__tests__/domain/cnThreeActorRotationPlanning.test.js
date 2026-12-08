import {it,expect} from 'vitest';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import maple from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import protagonist from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

it.each([0,6])('starts the incoming first passive after a first frame switch at grade %s',grade=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:5000,
  teamSlots:[101010,199008,199001].map(characterId=>({characterId})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},
  actions:[createCnPlanningSwitchDraft({catalog,id:'opening-switch',actorCharacterId:101010,targetCharacterId:199008,startMs:0})]},
  [xiaoyu,maple,protagonist]));
 const r=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 expect(r.teamSwitches.requests[0]).toMatchObject({timeMs:0,accepted:true,targetActorId:'actor-199008'});
 expect(r.passiveStartup).not.toHaveLength(0);
 expect(r.passiveStartup.every(p=>p.actorId==='actor-199008'&&p.timeMs===20&&p.secondPassive==='uniformly-unwired')).toBe(true);
 expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.passiveStartup).toEqual([]);expect(r.pendingDamageActions).toEqual([]);
},30000);

it('retains the full six-chord three-hero damage while attributing a delayed Maple passive to its actual triggering input',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 // Saved current-source suggestions for E/Q, the transformed three-input
 // chain, three switches, then the ordinary five-input chain. No hit override.
 const skills=[['prelude-E',101010,10101012,0],['prelude-Q',101010,10101013,4640],
  ['A1',101010,10101001,12460],['A2',101010,10101001,13680],['A3',101010,10101001,15120],
  ['C1-partner-E',199008,19900812,18560],['C1-partner-Q',199008,19900813,22660],
  ['C1-partner-2-E',199001,19900112,31400],['C1-partner-2-Q',199001,19900113,34580],
  ...[45320,45680,46300,47100,47620].map((t,i)=>[`C2-A${i+1}`,101010,10101001,t])];
 const actions=skills.map(([id,characterId,skillId,startMs])=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),
  ...(skillId===10101001?{normalInputMode:'tap'}:{})}));
 for(const [id,actorCharacterId,targetCharacterId,startMs]of [['C1-out',101010,199008,18540],['C1-out-2',199008,199001,28060],['C1-return',199001,101010,40380]])
  actions.push(createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs}));
 const options={planning,teamSlots:[101010,199008,199001].map(characterId=>({characterId})),observationMs:120000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6},actions};
 const sources=new Map([[101010,xiaoyu],[199008,maple],[199001,protagonist]]);
 const worker=createCnPlanningWorkerRuntime({loadTemplate:async()=>template,loadCharacterSource:async id=>sources.get(id)});
 const request={kind:'cn-planning',bossScope:true,options};
 const preview=await worker({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
 const full=await worker({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);
 const r=full.report;
 expect(r.totals).toEqual({enemyHpDamage:46318,enemyToughnessDamage:1625,selfEnergyChange:-250.33055114746094});
 expect(r.actionCompletions.find(c=>c.actionId==='C2-A3')).toMatchObject({status:'complete-follow-through',
  missingHitKeys:[],expectedHitCount:21,observedHitCount:21,inactiveConditionalHitCount:4});
 const casts=r.effects.layers.filter(e=>e.kind==='native-passive-skill-start');
 expect(casts.some(c=>c.actionId==='C2-A3')).toBe(false);
 const actual=casts.find(c=>c.actionId==='C2-A5');expect(actual).toBeDefined();
 expect(r.effects.sourceDamageEvents.filter(e=>e.nativePassiveCastId===actual.id)).toHaveLength(4);
 expect(r.actionCompletions.filter(c=>skills.some(([id])=>id===c.actionId)).every(c=>
  ['natural-end','complete-follow-through'].includes(c.status)&&!c.missingHitKeys.length)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);expect(r.teamSwitches.requests.every(s=>s.accepted)).toBe(true);
},180000);
