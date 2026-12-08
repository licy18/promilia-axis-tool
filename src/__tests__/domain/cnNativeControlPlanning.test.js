import {it,expect} from 'vitest';
import feng from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import boy from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,normalizeCnPlanning,validateCnPlanningActions,CN_PLANNING_MODE} from '../../domain/cnPlanningDraft';
import {CN_2302423_PLANNING_CATALOG} from '../../data/cnCurrentPlanningCatalog';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const immutable=raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const options=characterId=>({planning,teamSlots:[{characterId}],actions:[],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
  initialEnergy:0,nativePanel:1,firstPassiveStartup:1}});

it('does not accept a missing source identity when a historical catalog has no legacy-control annotation',()=>{
  const historical=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_2302423_PLANNING_CATALOG});
  expect(resolveCnPlanningSource(historical).status).toBe('ready');
  const draft=createCnPlanningActionDraft({catalog:CN_2302423_PLANNING_CATALOG,id:'missing'});
  const slots=[{characterId:draft.actorCharacterId}];
  expect(validateCnPlanningActions(historical,[draft],slots)).toEqual([]);
  draft.timingSourceIdentity=null;expect(validateCnPlanningActions(historical,[draft],slots)).not.toEqual([]);
});

it('uses the actual Feng controls for all four normal inputs while preserving the legacy source rows',async()=>{
  const source=immutable(feng),runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const level=feng.bundle.skills.find(s=>s.skillId===19900801).levels[0];
  expect(level.sourceRow.subSkillId).toBe(19900301);expect(level.controlId).toBe(19900801);
  expect(feng.bundle.controls.find(c=>c.skillId===19900801).source.assetPath).toBe('Assets/ResourcesAssets/Config/Battle/SkillList/skill_control_19900801.asset');
  const input=options(199008),definition=catalog.characters.find(hero=>hero.characterId===199008).normalChain;
  expect(definition.missingTargets).toEqual([]);
  const chain=await runtime({id:'feng-chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...input,
    normalChain:{characterId:199008,startMs:0,ids:Array.from({length:definition.maxInputs},(_,i)=>`A${i+1}`)}}});
  expect(chain.ok,chain.error).toBe(true);
  const actions=chain.report.normalChainPlan.actions;
  expect(actions.map(a=>a.skillId)).toEqual([19900801,19900801,19900801,19900801]);
  expect(chain.report.actions.map(a=>a.skillId)).toEqual([19900801,19900802,19900803,19900804]);
  // Both the unchanged live workbench and the current native freeze clock
  // retain the A2/A3 hit-stop; the older fixture omitted that time.
  expect(actions.map(a=>a.startMs)).toEqual([0,480,1320,2000]);
  const saved=JSON.parse(JSON.stringify(actions));
  const preview=await runtime({id:'reopen',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...input,actions:saved}});
  expect(preview.ok,preview.error).toBe(true);expect(preview.report.actions).toEqual(chain.report.actions);
  const full=await runtime({id:'full',kind:'cn-planning',resultMode:'full',bossScope:true,options:{...input,actions:saved}});
  expect(full.ok,full.error).toBe(true);const report=full.report;
  expect(report.actions).toEqual(preview.report.actions);
  expect(report.controlBindings.map(b=>b.controlId)).toEqual([19900801,19900802,19900803,19900804]);
  expect(report.controlBindings.map(b=>b.legacySubSkillId)).toEqual([19900301,19900302,19900303,19900304]);
  expect(report.controlBindings.every(b=>b.policy==='native-skill-id-definition')).toBe(true);
  expect(report.actionCompletions.every(a=>['complete-follow-through','natural-end'].includes(a.status))).toBe(true);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);expect(report.totals.selfEnergyChange).toBeGreaterThan(0);
  expect(report.unhandled.bullets.some(e=>e.reason==='bullet-presentation-not-rendered')).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(report)).not.toBeNull();
  expect(report.wholeCharacterAccepted).toBe(false);
  const legacy=saved.map(action=>({...action,timingSourceIdentity:action.timingSourceIdentity.replace('control:19900801','control:19900301')}));
  const original=JSON.stringify(legacy);
  const migrated=await runtime({id:'legacy-save',kind:'cn-planning',resultMode:'full',bossScope:true,options:{...input,actions:legacy}});
  expect(migrated.ok,migrated.error).toBe(true);expect(migrated.report.totals).toEqual(report.totals);
  expect(migrated.report.controlBindings).toEqual(report.controlBindings);expect(JSON.stringify(legacy)).toBe(original);
  const wrong=JSON.parse(original);wrong[0].timingSourceIdentity=wrong[0].timingSourceIdentity.replace('control:19900301','control:19900302');
  expect((await runtime({id:'wrong-control',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...input,actions:wrong}})).ok).toBe(false);
  wrong[0].timingSourceIdentity=legacy[0].timingSourceIdentity.replace('cn-pc-2451868-planning','cn-pc-unknown');
  expect((await runtime({id:'unknown-source',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...input,actions:wrong}})).ok).toBe(false);
},30000);

it('binds the actual source control for the public 112001 entry instead of its obsolete level-column alias',async()=>{
  const source=immutable(boy),runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const input=options(112001);input.baseline.initialEnergy=100;
  input.actions=[createCnPlanningActionDraft({catalog,id:'entry',characterId:112001,skillId:11200121,startMs:0})];
  const result=await runtime({id:'entry',kind:'cn-planning',resultMode:'full',bossScope:true,options:input});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.controlBindings).toMatchObject([{skillId:11200121,controlId:11200121,legacySubSkillId:11200122}]);
  expect(result.report.totals.enemyHpDamage).toBeGreaterThan(0);expect(parseCnHeadlessReport(result.report)).not.toBeNull();
},30000);
