import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,sources=new Map(),records=[];
const load=id=>{if(!sources.has(id))sources.set(id,createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]));return sources.get(id);};
for(const characterId of [101003,101014,103002,107001,107002,111001])for(const grade of [0,6])
it(`executes affected current-Hero source ${characterId} grade${grade}`,async()=>{
  const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const actions=characterId===107001?[0,340,740].map((t,i)=>({...action(`A${i+1}`,10700101,t),normalInputMode:'tap'})):
    [action('Q',characterId*100+13,0)];
  const options={planning,teamSlots:[{characterId}],observationMs:30000,actions,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>load(characterId)});
  const p=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(p.ok,p.error).toBe(true);
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const r=result.report;
  records.push({characterId,grade,sourceSnapshotId:catalog.sourceSnapshotId,mainSkillLifecycles:r.mainSkillLifecycles,deltas:r.deltas,totals:r.totals,
    pending:r.pendingDamageActions,unhandled:r.unhandled.actionEffects,receiverEffects:r.effects.layers.filter(e=>e.receiverPolicy==='source-direct-own-controlling-hero-reference')});
  writeFileSync('work/cn-team-switch/controlling-hero-affected-proof.json',JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,records,
    scope:'受影响六角色0/6弦公开Q或站姿普通链，不代表全变体/全部机制',wholeRosterAccepted:false},null,2)+'\n');
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
},90000);
