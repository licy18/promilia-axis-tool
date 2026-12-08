import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';

const load=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
it('keeps Elf presentation unrendered without marking its actually settled projectiles as missing mechanics',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:load});
  const options={planning,teamSlots:[{characterId:107001}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,
    firstPassiveStartup:1,initialEnergy:100,grade:0},actions:[createCnPlanningActionDraft({catalog,id:'matrix-action',characterId:107001,skillId:10700112,startMs:0})]};
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
  const report=result.report,control=load(107001);
  // Keep all source action indices; disable only the non-numerical PlayEffect.
  // The regression remains independent of work-directory artifacts.
  for(const bullet of control.bulletGraph.bullets)for(const branch of bullet.branches)for(const action of branch.actions)
    if(action.actionType===7)action.maxCount=0;
  const controlRuntime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>control});
  const controlResult=await controlRuntime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(controlResult.ok,controlResult.error).toBe(true);const before=controlResult.report;
  for(const key of ['totals','deltas','snapshots','mainSkillLifecycles'])expect(report[key]).toEqual(before[key]);
  expect(report.unhandled.actionEffects).toEqual([]);
  const effects=report.unhandled.bullets.filter(b=>b.reason==='bullet-presentation-not-rendered');
  expect(effects).toMatchObject([{kind:'native-bullet-presentation-source',presentationKind:'bullet-effect',presentationRendered:false,numericalSideEffects:false}]);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/sif-E-presentation-classification-proof.json',JSON.stringify({totals:report.totals,
    deltas:report.deltas,snapshots:report.snapshots,mainSkillLifecycles:report.mainSkillLifecycles,allFourFieldsEqualControl:true,
    actionEffects:report.unhandled.actionEffects,presentation:effects,wholeCharacterAccepted:false},null,2)+'\n');
},60000);

it('routes manually entered standing Sif normals through both actual CastSkill windows',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:load});
  const cast=(id,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:107001,skillId:10700101,startMs});
  const options={planning,baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100},
    teamSlots:[{characterId:107001}],actions:[cast('A1',0),cast('A2',340)]};
  const prefix=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(prefix.ok,prefix.error).toBe(true);
  const windows=prefix.report.normalContinuations.filter(w=>w.actionId==='A2'&&w.kind==='source-interrupt-normal-continuation');
  expect(windows).toHaveLength(1);expect(windows[0]).toMatchObject({nextSkillId:10700103,nextSkillIndex:4,
    inputTargetReference:{policy:'source-zero-movement-input',movementInput:{x:0,y:0}}});
  options.actions.push(cast('A3',Math.min(...windows[0].timesMs)));
  const display=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(display.ok,display.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const report=full.report;expect(report.mainSkillLifecycles.map(l=>[l.skillId,l.formIndex])).toEqual([[10700101,0],[10700102,4],[10700103,4]]);
  expect(report.actionCompletions.every(c=>['natural-end','complete-follow-through'].includes(c.status)&&c.missingHitKeys.length===0)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.interruptCooldownResets).toEqual([]);
  expect(new Set(report.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.actionId))).toEqual(new Set(['A1','A2','A3']));
  writeFileSync('work/cn-team-switch/sif-standing-normal-manual-proof.json',JSON.stringify({actions:options.actions,lives:report.mainSkillLifecycles,
    completions:report.actionCompletions,totals:report.totals,continuations:report.normalContinuations,wholeCharacterAccepted:false},null,2)+'\n');
},60000);

it('binds all three high-cultivation damage stages to the actual level-twelve normal parent',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,raw=load(107001);
  const cultivation=JSON.parse(readFileSync('src/data/cnCharacterCultivationCatalog.json','utf8'));
  const rank=cultivation.tables.talent_rank.find(r=>r.heroId===107001&&r.rank===12);
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,characterLevel:100,talentRank:12,
    talentRunes:rank.rankBreakthroughItem.split('|').map(Number),skillLevel:2,initialEnergy:100};
  const actions=[0,340,740].map((startMs,i)=>createCnPlanningActionDraft({catalog,id:`high-A${i+1}`,characterId:107001,skillId:10700101,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,baseline,actions,teamSlots:[{characterId:107001}]},raw));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),result=core.simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&p.actorId==='actor-107001'&&[10700101,10700102,10700103].includes(p.sourceIdentity?.skillId));
  expect(new Set(packets.map(p=>p.sourceIdentity.skillId))).toEqual(new Set([10700101,10700102,10700103]));
  expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10700101)).toBe(true);
  for(const packet of packets){
    const skill=raw.bundle.skills.find(s=>s.skillId===packet.sourceIdentity.skillId),key=`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`;
    const binding=skill.effectiveDamageLevels.find(l=>l.effectiveLevel===12).bindings.find(b=>b.sourceKey===key);
    expect(packet.damage.formulaParameters).toEqual(binding.formulaParameters);
  }
  writeFileSync('work/cn-team-switch/sif-standing-normal-high-proof.json',JSON.stringify({baseline,
    configurations:result.compilation.scenario.actions.map(a=>({skillId:a.skillId,configurationLevel:a.skillLevel})),
    packets:packets.map(p=>({actionId:p.actionId,sourceIdentity:p.sourceIdentity,formulaParameters:p.damage.formulaParameters})),
    wholeCharacterAccepted:false},null,2)+'\n');
},60000);

for(const grade of [0,6])for(const prelude of ['none','E','Q'])it(`replays all three standing Sif normals after ${prelude}, grade ${grade}`,async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:load});
  const options={planning,baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade,initialEnergy:100},
    teamSlots:[{characterId:107001},{characterId:107002}],actions:[]};
  let startMs=0;
  if(prelude!=='none'){
    options.actions=[createCnPlanningActionDraft({catalog,id:prelude,characterId:107001,skillId:prelude==='E'?10700112:10700113,startMs:0})];
    const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
    startMs=suggestCnPlanningAppendStart({actions:options.actions,
      projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:preview.report,current:true}),skillId:10700101,
      cooldownReadiness:preview.report.cooldownReadiness});
  }
  const planned=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...options,normalChain:{characterId:107001,startMs,ids:['A1','A2','A3']}}});
  expect(planned.ok,planned.error).toBe(true);
  const actions=planned.report.normalChainPlan.actions;expect(actions).toHaveLength(3);
  expect(new Set(actions.map(a=>a.generationBatch.batchId)).size).toBe(1);
  const replayOptions={...options,actions:[...options.actions,...actions]};
  const display=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:replayOptions});expect(display.ok,display.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:replayOptions});
  expect(full.ok,full.error).toBe(true);const report=full.report;expect(parseCnHeadlessReport(report)).toBe(report);
  const ids=new Set(actions.map(a=>a.id)),lives=report.mainSkillLifecycles.filter(l=>ids.has(l.actionId));
  expect(lives.map(l=>[l.skillId,l.formIndex])).toEqual([[10700101,0],[10700102,4],[10700103,4]]);
  const completions=report.actionCompletions.filter(c=>ids.has(c.actionId));expect(completions).toHaveLength(3);
  expect(completions.every(c=>['natural-end','complete-follow-through'].includes(c.status)&&c.missingHitKeys.length===0)).toBe(true);
  const hits=report.deltas.filter(d=>ids.has(d.actionId)&&d.trackKey==='enemyHpDamage');
  expect(new Set(hits.map(d=>d.actionId))).toEqual(ids);expect(hits.every(d=>d.delta>0)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.interruptCooldownResets).toEqual([]);
  expect(report.passiveStartup.every(p=>p.secondPassive==='uniformly-unwired')).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
  writeFileSync(`work/cn-team-switch/sif-standing-normal-${prelude}-${grade}-proof.json`,JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,
    grade,prelude,actions,lives,completions,hits,totals:report.totals,continuations:report.normalContinuations?.filter(c=>ids.has(c.actionId)),
    wholeCharacterAccepted:false},null,2)+'\n');
},60000);
