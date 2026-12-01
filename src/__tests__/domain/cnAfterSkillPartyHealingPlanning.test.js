import {it,expect,afterAll} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const read=p=>JSON.parse(readFileSync(p,'utf8')),
 loadout={...catalogData,effects:read('work/cn-team-switch/healing-soul-preview-data.json').projection},sources=new Map(),records=[];
function source(id){if(!sources.has(id)){const s=read(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`);
 sources.set(id,createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies]));}return sources.get(id);}
function run(soulId,{characterId=108002,mode='natural',grade=0,heroGrade=0,p1=1,critical=0,data=loadout}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,nativeLoadout:0,nativeEquipment:[],
   soulessenceId:null,maxHp:100000000,targetToughness:100000,ordinaryCritical:critical,actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:68},
  wearer={...baseline,nativeLoadout:1,soulessenceId:soulId,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade,
   grade:heroGrade,firstPassiveStartup:p1,actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:45},
  cast=(id,c,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+slot,startMs}),
  swap=(id,c,t,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:c,targetCharacterId:t,startMs}),
  actions=mode==='no-match'?[cast('A',characterId,1,0),cast('late-A',characterId,1,25000)]:mode==='two-wearers'?(soulId===10032?
   [cast('A',characterId,1,0),swap('out',characterId,108005,5000),cast('partner-A',108005,1,9000),swap('back',108005,characterId,14000),
    cast('return-A',characterId,1,18000),swap('out-again',characterId,108005,60000),cast('partner-A2',108005,1,65000)]:
   [cast('E',characterId,12,0),swap('out',characterId,108005,5000),cast('partner-E',108005,12,9000),swap('back',108005,characterId,14000),
    cast('E2',characterId,12,30000),cast('late-A',characterId,1,38000)]):mode==='loop'&&soulId===10032?
   [cast('A',characterId,1,0),swap('out',characterId,101003,5000),cast('Han-E',101003,12,9000),swap('back',101003,characterId,14000),
    cast('return-A',characterId,1,18000),swap('out-unready',characterId,101003,21000),cast('Han-A',101003,1,26000),
    swap('back-unready',101003,characterId,30000),cast('A2',characterId,1,35000),swap('out-ready',characterId,101003,60000),cast('Han-late',101003,1,65000)]:
   mode==='loop'?[cast('E',characterId,12,0),cast('after-A',characterId,1,8000),cast('E2',characterId,12,30000),cast('late-A',characterId,1,38000)]:soulId===10032?
   [cast('A',characterId,1,0),swap('out',characterId,101003,5000),cast('Han-E',101003,12,9000),
    swap('back',101003,characterId,14000),cast('return-A',characterId,1,18000),cast('late-A',characterId,1,38000)]:
   [cast('E',characterId,12,0),cast('after-A',characterId,1,8000),cast('late-A',characterId,1,25000)],
  input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,baselinesByCharacter:{[characterId]:wearer,101003:baseline,
   ...(mode==='two-wearers'?{108005:{...wearer,soulessenceGrade:4,actorInitialHpPercent:35}}:{}),
   101008:{...baseline,actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:92}},teamSlots:[characterId,101003,101008].map(characterId=>({characterId})),
   observationMs:mode==='loop'||mode==='two-wearers'?100000:50000,actions,
   ...(mode==='two-wearers'?{teamSlots:[characterId,108005,101008].map(characterId=>({characterId}))}:{})},
   [characterId,mode==='two-wearers'?108005:101003,101008].map(source),data,null)),core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),
  report=createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
 expect(report.cultivationAttributes.every(a=>a.secondPassiveWired===false)).toBe(true);
 records.push({soulId,characterId,mode,grade,heroGrade,p1,critical,totals:report.totals,pending:report.pendingDamageActions,
  heals:heals(report,soulId).map(h=>({actorId:h.actorId,sourceActorId:h.sourceActorId,timeMs:h.timeMs,generated:h.generated,applied:h.appliedHealing,
   maxHp:h.maxHp,formulaId:h.formula.formulaId,base:h.formula.trace[0].value,coefficient:h.formula.trace[1].value,level:h.levelBinding.effectiveLevel})),
  triggers:checks(report,soulId),lifecycle:life(report,soulId).map(e=>({timeMs:e.timeMs,type:e.type,targetId:e.targetId,stacks:e.stackAfter,modifiers:e.modifiers})),
  unhandledCounts:Object.fromEntries(Object.entries(report.unhandled).map(([k,v])=>[k,v?.length])),secondPassiveWired:false});
 return report;
}
const healId=soulId=>soulId===10032?19003402:19003503,entry=soulId=>soulId===10032?1900340:1900350,
 heals=(r,soulId)=>r.effects.actorHealing.filter(e=>e.elementId===healId(soulId)),
 checks=(r,soulId)=>r.effects.equipment.filter(e=>e.skillId===entry(soulId)&&e.passed),
 life=(r,soulId)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===entry(soulId));
const zeroParameter=(soulId,elementId)=>{const data=structuredClone(loadout);
 for(const p of data.effects.gradeSkills.filter(p=>p.skillEntryId===entry(soulId)))for(const row of p.overrides.filter(r=>r.elementId===elementId))
  row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');return data;};
afterAll(()=>writeFileSync(process.env.PROMILIA_HEALING_CASES_OUTPUT??'work/cn-team-switch/healing-soul-test-cases.json',JSON.stringify(records,null,2)+'\n'));

it.each([10032,10107])('executes native party heal operands only after the actual matching skill stops for %s',soulId=>{
 const a=run(soulId),rows=heals(a,soulId);
 if(process.env.PROMILIA_HEALING_CAPTURE==='1')writeFileSync(`work/cn-team-switch/healing-soul-first-report-${soulId}.json`,JSON.stringify(a,null,2)+'\n');
 expect(a.pendingDamageActions).toEqual([]);expect(a.unhandled.actionEffects).toEqual([]);
 expect(rows).toHaveLength(3);expect(checks(a,soulId)).toHaveLength(1);expect(checks(a,soulId)[0].eventType).toBe(6);
 expect(checks(a,soulId)[0].nativeSkillStopPolicy).toBe('source-main-player-stop-reference');
 expect(checks(a,soulId)[0].stoppedSkillId).toBe(checks(a,soulId)[0].triggeringSkillId);
 const stop=a.mainSkillLifecycles.find(l=>l.actionId===checks(a,soulId)[0].actionId);expect(stop.playerStopApplied).toBe(true);
 expect(checks(a,soulId)[0].timeMs).toBe(stop.stoppedAtMs);expect(rows.every(h=>h.timeMs===stop.stoppedAtMs)).toBe(true);
 const self=rows.find(h=>h.actorId==='actor-108002');expect(new Set(rows.map(h=>h.maxHp)).size).toBeGreaterThan(1);
 for(const h of rows){expect(h.sourceActorId).toBe('actor-108002');expect(h.levelBinding.effectiveLevel).toBe(1);
  expect(h.formula.trace[0].value).toBe(Math.fround(soulId===10032?self.maxHp:h.maxHp));expect(h.generated).toBeGreaterThan(1);}
 expect(life(a,soulId).filter(e=>e.type==='EFFECT_APPLIED')).toHaveLength(3);
 expect(a.effects.layers.filter(e=>e.kind==='native-after-heal-event'&&e.elementId===healId(soulId))).toHaveLength(3);
 if(soulId===10107)expect(a.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.sourceIdentity?.skillEntryId===1900350)).toEqual([]);
},90000);

it.each([10032,10107].flatMap(soulId=>[1,2,3,4].map(grade=>[soulId,grade])))('binds actual owned healing and property parameters for soul %s grade %s',(soulId,grade)=>{
 const a=run(soulId,{grade}),parameter=(soulId===10032?[1250,1562,1875,2187,2500]:[400,500,600,700,800])[grade],
  property=(soulId===10032?[600,750,900,1050,1200]:[1450,1812,2175,2537,2900])[grade];
 expect(a.pendingDamageActions).toEqual([]);expect(heals(a,soulId)).toHaveLength(3);
 expect(heals(a,soulId).every(h=>h.formula.trace[1].value===parameter&&h.levelBinding.effectiveLevel===grade+1)).toBe(true);
 const applied=life(a,soulId).filter(e=>e.type==='EFFECT_APPLIED');expect(applied).toHaveLength(3);
 expect(applied.every(e=>e.stackAfter===1)).toBe(true);
 // Percentage formula 3 retains the source Float32 division before scaling.
 for(const e of applied)expect(e.modifiers[0].valueRaw).toBeCloseTo(property,3);
},90000);
it.each([10032,10107].flatMap(soulId=>[107002,108005,112002].map(characterId=>[soulId,characterId])))('uses the real matching skill for soul %s wearer %s',(soulId,characterId)=>{
 const a=run(soulId,{characterId}),rows=heals(a,soulId);expect(a.pendingDamageActions).toEqual([]);expect(rows).toHaveLength(3);
 expect(checks(a,soulId)).toHaveLength(1);expect(rows.every(h=>h.sourceActorId===`actor-${characterId}`)).toBe(true);
},90000);
it.each([10032,10107].flatMap(soulId=>['full','cap'].map(mode=>[soulId,mode])))('keeps actual heal caps and callbacks for soul %s at %s HP',(soulId,mode)=>{
 const a=run(soulId,{mode}),rows=heals(a,soulId);expect(rows).toHaveLength(3);
 for(const h of rows){expect(h.overHeal).toBeGreaterThan(0);expect(h.appliedHealing).toBe(mode==='full'?0:h.maxHp-h.beforeHp);}
 expect(a.effects.layers.filter(e=>e.kind==='native-after-heal-event'&&e.elementId===healId(soulId))).toHaveLength(3);
},90000);
it.each([10032,10107])('keeps the native minimum when only healing A is zeroed for soul %s',soulId=>{
 const a=run(soulId,{data:zeroParameter(soulId,healId(soulId))});expect(heals(a,soulId)).toHaveLength(3);
 expect(heals(a,soulId).every(h=>h.generated===1)).toBe(true);
 expect(a.effects.layers.filter(e=>e.kind==='native-after-heal-event'&&e.elementId===healId(soulId))).toHaveLength(3);
},90000);
it.each([10032,10107])('does not apply either effect for nonmatching real skills for soul %s',soulId=>{
 const a=run(soulId,{mode:'no-match'});expect(a.pendingDamageActions).toEqual([]);expect(checks(a,soulId)).toEqual([]);
 expect(heals(a,soulId)).toEqual([]);expect(life(a,soulId)).toEqual([]);
},90000);
it.each([10032,10107])('isolates the property coefficient from healing, toughness and energy for soul %s',soulId=>{
 const a=run(soulId,{critical:1}),z=run(soulId,{critical:1,data:zeroParameter(soulId,soulId===10032?19003403:19003506)});
 expect(heals(a,soulId)).toEqual(heals(z,soulId));expect(a.totals.enemyToughnessDamage).toBe(z.totals.enemyToughnessDamage);
 expect(a.totals.selfEnergyChange).toBe(z.totals.selfEnergyChange);expect(a.unhandled).toEqual(z.unhandled);
 expect(a.totals.enemyHpDamage).toBeGreaterThan(z.totals.enemyHpDamage);
},90000);
it.each([10032,10107])('repeats only on real matching skill stops for soul %s',soulId=>{
 const a=run(soulId,{mode:'loop'});expect(a.pendingDamageActions).toEqual([]);expect(checks(a,soulId)).toHaveLength(2);expect(heals(a,soulId)).toHaveLength(6);
 if(soulId===10032)expect(a.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'out-unready',triggered:false,reason:'star-carry-cooldown'}));
 expect(life(a,soulId).filter(e=>e.type==='EFFECT_EXPIRED')).toHaveLength(6);
},90000);
it.each([10032,10107])('keeps the real loadout listener without first passive at character grade six for soul %s',soulId=>{
 const a=run(soulId,{heroGrade:6,p1:0});expect(a.pendingDamageActions).toEqual([]);expect(checks(a,soulId)).toHaveLength(1);
 expect(heals(a,soulId)).toHaveLength(3);expect(a.cultivationAttributes.every(a=>a.secondPassiveWired===false)).toBe(true);
},90000);
it.each([10032,10107])('keeps two real wearers, owned levels and source healing independent for soul %s',soulId=>{
 const a=run(soulId,{mode:'two-wearers'}),triggers=checks(a,soulId),rows=heals(a,soulId);
 expect(a.pendingDamageActions).toEqual([]);expect(triggers.map(e=>[e.actorId,e.level])).toEqual([
  ['actor-108002',1],['actor-108005',5],['actor-108002',1]]);expect(rows).toHaveLength(9);
 for(const trigger of triggers){const group=rows.filter(h=>h.timeMs===trigger.timeMs),self=group.find(h=>h.actorId===trigger.actorId);
  expect(group).toHaveLength(3);for(const h of group){expect(h.sourceActorId).toBe(trigger.actorId);expect(h.levelBinding.effectiveLevel).toBe(trigger.level);
   expect(h.formula.trace[0].value).toBe(Math.fround(soulId===10032?self.maxHp:h.maxHp));}}
 expect(life(a,soulId).some(e=>e.type==='EFFECT_REFRESHED'&&e.stackBefore===1&&e.stackAfter===1)).toBe(true);
 expect(life(a,soulId).every(e=>e.stackAfter<=1)).toBe(true);
},90000);
