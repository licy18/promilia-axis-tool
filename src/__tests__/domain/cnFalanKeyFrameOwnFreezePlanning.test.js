import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {getCnPlanningNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
async function run(neutral=false){
 const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_111001.json','utf8'));
 if(neutral)raw.objects.find(o=>o.data.fields.elementConfigId===111001321).data.fields.freezeSource=false;
 const source=createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource]);
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const options={planning,teamSlots:[{characterId:111001}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6},
  observationMs:60000,actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:111001,skillId:11100112,startMs:0})]};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source}),call=async(mode,opts=options)=>{
  const r=await runtime({kind:'cn-planning',resultMode:mode,bossScope:true,options:opts});expect(r.ok,r.error).toBe(true);return r.report;};
 const initial=await call('timeline'),startMs=suggestCnPlanningAppendStart({actions:options.actions,projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:initial,current:true})});
 const chain=await call('normal-chain',{...options,normalChain:{characterId:111001,startMs,ids:Array.from({length:getCnPlanningNormalChain(catalog,111001).maxInputs},(_,i)=>'A-'+i)}});
 options.actions.push(...chain.normalChainPlan.actions);await call('timeline');return {report:await call('full'),actions:options.actions};
}
it('routes the authored Falan grade-six normal repeats through the same KeyFrame own freeze consumer',async()=>{
 const actual=await run(),neutral=await run(true),a=actual.report,z=neutral.report;
 const requests=a.effects.freeze.filter(e=>e.elementId===111001321);expect(requests.length).toBeGreaterThan(0);
 expect(requests.every(e=>e.kind==='actor'&&e.id==='actor-111001'&&e.attackerEntityId==='actor-111001'&&e.accepted)).toBe(true);
 expect(a.unhandled.actionEffects.some(e=>e.sourceKey?.includes('ast_111001321'))).toBe(false);
 expect(a.actionCompletions.every(e=>e.missingHitKeys?.length===0)).toBe(true);
 expect(actual.actions.map(e=>e.startMs)).not.toEqual(neutral.actions.map(e=>e.startMs));
 writeFileSync('work/cn-team-switch/falan-keyframe-own-freeze-proof.json',JSON.stringify({requests,actions:actual.actions,neutralActions:neutral.actions,
  totals:a.totals,neutralTotals:z.totals,completions:a.actionCompletions,wholeCharacterAccepted:a.wholeCharacterAccepted},null,2)+'\n');
 expect(a.wholeCharacterAccepted).toBe(false);
},120000);
