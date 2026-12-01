import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

async function run({duration=null,grade=0,switchAt=null,follow=false}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade};
 const actions=[createCnPlanningActionDraft({catalog,id:'H',characterId:108002,skillId:10800210,startMs:0,chargeDurationMs:duration})];
 if(switchAt!=null)actions.push(createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:108002,targetCharacterId:101008,startMs:switchAt}));
 if(follow)actions.push(createCnPlanningActionDraft({catalog,id:'A',characterId:108002,skillId:10800201,startMs:7000}));
 const options={planning,actions,teamSlots:[{characterId:108002},...(switchAt==null?[]:[{characterId:101008}])],baseline,observationMs:12000};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===108002?source:pepe});
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 if(!preview.ok)throw new Error(preview.error);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 if(!result.ok)throw new Error(result.error);return result.report;
}

it.each([0,6])('keeps the full finite heavy at grade %i when the real late release has no active listener',async grade=>{
 const automatic=await run({grade}),explicit=await run({grade,duration:5000});
 writeFileSync(`work/cn-team-switch/finite-release-${grade}-proof.json`,JSON.stringify({automatic:{totals:automatic.totals,charging:automatic.chargingInputs},
  explicit:{totals:explicit.totals,charging:explicit.chargingInputs,pending:explicit.pendingDamageActions,lives:explicit.mainSkillLifecycles,
   completions:explicit.actionCompletions},wholeCharacterAccepted:explicit.wholeCharacterAccepted},null,2)+'\n');
 expect(explicit.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',mode:'explicit-duration',durationMs:5000,
  requestedReleaseMs:5000,inputTimeMs:5000,status:'source-release-ignored',reason:'no-active-source-window',stoppedAtMs:5800}));
 expect(explicit.pendingDamageActions).toEqual([]);expect(explicit.actions).toHaveLength(1);
 expect(explicit.totals).toEqual(automatic.totals);expect(explicit.deltas).toEqual(automatic.deltas);
 expect(explicit.mainSkillLifecycles).toEqual(automatic.mainSkillLifecycles);
 expect(explicit.actionCompletions).toEqual(automatic.actionCompletions);
 expect(explicit.actionCompletions[0].missingHitKeys).toEqual([]);
 expect(parseCnHeadlessReport(explicit)===explicit).toBe(true);expect(explicit.wholeCharacterAccepted).toBe(false);
},60000);

it('preserves the actual source camera restriction on an early switch',async()=>{
 await expect(run({duration:5000,switchAt:1000})).rejects.toThrow('CN owner switch is blocked by its executed source skill timeline');
},60000);

it('retains the next actual normal input and all hits after the ignored release',async()=>{
 const automatic=await run({follow:true}),explicit=await run({follow:true,duration:5000});
 expect(explicit.pendingDamageActions).toEqual([]);expect(explicit.actions.map(r=>r.id)).toEqual(['H','A']);
 expect(explicit.deltas).toEqual(automatic.deltas);expect(explicit.totals).toEqual(automatic.totals);
 expect(explicit.actionCompletions.every(r=>r.missingHitKeys.length===0)).toBe(true);
 expect(parseCnHeadlessReport(explicit)===explicit).toBe(true);
},60000);
