import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';

async function run({neutral=false,entry=false}={}){
 const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_103002.json','utf8'));
 if(neutral)raw.objects.find(o=>o.data.fields.elementConfigId===103002145).data.fields.freezeSource=false;
 const immutable=s=>createImmutableRuntimeSource(s,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
 const source=immutable(raw),han=immutable(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101003.json','utf8')));
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100};
 const options={planning,teamSlots:entry?[{characterId:101003},{characterId:103002}]:[{characterId:103002}],baseline,
  observationMs:16000,actions:entry?[action('E-han',101003,10100312,0),createCnPlanningSwitchDraft({catalog,id:'to-ruby',actorCharacterId:101003,targetCharacterId:103002,startMs:2000})]:
   [action('H',103002,10300210,0)]};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===103002?source:han});
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const append=suggestCnPlanningAppendStart({actions:options.actions,projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:preview.report,current:true})});
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);return {report:full.report,append};
}
it.each([false,true])('uses the real Ruby own freeze in entry=%s and preserves native hit identities',async entry=>{
 const actual=await run({entry}),neutral=await run({entry,neutral:true}),r=actual.report,z=neutral.report;
 const requests=r.effects.freeze.filter(e=>e.elementId===103002145),admissions=r.effects.freezeAdmissions.filter(e=>e.elementId===103002145);
 writeFileSync(`work/cn-team-switch/ruby-own-freeze-${entry?'entry':'heavy'}-first-proof.json`,JSON.stringify({actual:{totals:r.totals,requests,admissions,
  lives:r.mainSkillLifecycles,completions:r.actionCompletions,append:actual.append,unhandled:r.unhandled.actionEffects},
  neutral:{totals:z.totals,lives:z.mainSkillLifecycles,append:neutral.append},wholeCharacterAccepted:r.wholeCharacterAccepted},null,2)+'\n');
 expect(requests).toContainEqual(expect.objectContaining({kind:'actor',id:'actor-103002',attackerEntityId:'actor-103002',executorEntityId:'actor-103002',accepted:true}));
 expect(admissions.some(e=>e.admitted)).toBe(true);
 expect(r.unhandled.actionEffects.some(e=>e.sourceKey?.includes('ast_103002145.asset'))).toBe(false);
 const id=entry?'to-ruby:enter':'H';expect(r.mainSkillLifecycles.find(e=>e.actionId===id).stoppedAtMs)
  .toBeGreaterThan(z.mainSkillLifecycles.find(e=>e.actionId===id).stoppedAtMs);
 expect(r.deltas.filter(e=>e.trackKey==='enemyHpDamage').map(e=>e.hitKey)).toEqual(z.deltas.filter(e=>e.trackKey==='enemyHpDamage').map(e=>e.hitKey));
 expect(r.pendingDamageActions).toEqual([]);expect(r.wholeCharacterAccepted).toBe(false);
},60000);
