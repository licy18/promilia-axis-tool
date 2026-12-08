import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const load=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
async function run({team=false,back=false,zero=false,grade=0,high=false,gradeOperand=false,levelProbe=false}={}){
  const miti=load(108003),moyin=load(109001),cultivation=JSON.parse(readFileSync('src/data/cnCharacterCultivationCatalog.json','utf8'));
  const property=miti.objects.find(n=>n.data.fields.elementConfigId===108003199).data.fields;
  if(zero){property.functionParams[0]=0;property.formulaParams.fields.formulaParamValues[0]=0;}
  if(levelProbe)miti.sourceTables.skillsub_ele_value.push(
    {id:9999993,elementId:108003199,skillId:10800313,level:1,valueParam:'1#1000',overrideDuration:0},
    {id:9999994,elementId:108003199,skillId:10800313,level:5,valueParam:'1#2000',overrideDuration:0});
  if(gradeOperand){
    // Identity counterfactual, not a client damage formula: distinguish the
    // new Self attacker from the original caster after inheritance.
    const id=9999991,item=structuredClone(miti.formulas.find(row=>row.id===104).formula.find(item=>item.elementType===1));
    Object.assign(item,{targetType:1,typeInt:-19,customInt:0,prefix:1,isFilter:0});
    miti.formulas.push({id,formula:[item],usedEntityProperty:[-19],build:'2160028'});property.formulaParams.fields.function_2=id;
  }
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),
    loadCharacterSource:id=>id===108003?miti:moyin});
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:0,initialEnergy:100,
    ...(levelProbe?{skillLevel:3}:{}),
    ...(high?{characterLevel:100,talentRank:12,talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===108003&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
  const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[action('Q',108003,10800313,0),...(team?[swap('to-moyin',108003,109001,6000),action('early',109001,10900101,8000),
    ...(back?[swap('return',109001,108003,10000),action('returned',108003,10800312,14000)]:[]),
    action('late',back?108003:109001,back?10800312:10900101,40000)]:[action('early',108003,10800312,6000),action('late',108003,10800312,40000)])];
  const result=await runtime({id:'miti-Q-buff',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,baseline,
    teamSlots:[{characterId:108003},...(team?[{characterId:109001}]:[])],baselinesByCharacter:{109001:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100}},
    observationMs:60000,actions}});
  expect(result.ok,result.error).toBe(true);return result.report;
}
const damage=(report,id)=>report.deltas.filter(row=>row.actionId===id&&row.trackKey==='enemyHpDamage').reduce((sum,row)=>sum+row.delta,0);
const properties=report=>report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===108003199&&row.applied);

it('settles the authored Q thunder bonus through actual HP damage and removes it after 24 seconds',async()=>{
  const actual=await run(),neutral=await run({zero:true});
  expect(properties(actual)).toContainEqual(expect.objectContaining({attributeId:58,valueRaw:2000,actorId:'actor-108003'}));
  expect(damage(actual,'early')).toBeGreaterThan(damage(neutral,'early'));expect(damage(actual,'late')).toBe(damage(neutral,'late'));
  expect(actual.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.actionEffects.some(row=>row.elementId===108003200)).toBe(false);
  writeFileSync('work/cn-team-switch/miti-q-solo-proof.json',JSON.stringify({actual,neutralTotals:neutral.totals,early:[damage(actual,'early'),damage(neutral,'early')],late:[damage(actual,'late'),damage(neutral,'late')]},null,2)+'\n');
},90000);

for(const [heldMs,usesThunder,form]of [[1800,true,3],[0,false,2]])it(`makes the two Q thunder gains available to the following Hero source consumption in form ${form}`,async()=>{
  const sources=new Map([108003,112001].map(id=>[id,createImmutableRuntimeSource(load(id),d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.actionPresentations,d.runtimeElementDependencies])]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:1,firstPassiveStartup:1,initialEnergy:100},
    action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),
    options={planning,baseline,observationMs:30000,teamSlots:[{characterId:108003},{characterId:112001}],actions:[
      action('Q',108003,10800313,0),createCnPlanningSwitchDraft({catalog,id:'to-giselle',actorCharacterId:108003,targetCharacterId:112001,startMs:6000}),
      action('G-E',112001,11200112,10000),{...action('G-H',112001,11200110,11480),chargeDurationMs:heldMs}]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:id=>sources.get(id)}),result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(result.ok,result.error).toBe(true);const r=result.report,gains=r.effects.commonMarks.filter(e=>e.element==='thunder'&&e.actionId==='Q'),
    consumed=r.effects.commonMarkHits.filter(e=>e.element==='thunder'&&e.kind==='consumed');
  writeFileSync(`work/cn-team-switch/miti-Q-to-giselle-form${form}-thunder-proof.json`,JSON.stringify({sourceSnapshotId:sources.get(108003).sourceSnapshotId,
    options,gains,allMarks:r.effects.commonMarks,consumed,totals:r.totals,lives:r.mainSkillLifecycles,indices:r.effects.skillIndices,consumePacks:r.effects.consumePacks,
    counters:r.effects.counters,layerJournal:r.effects.layers,unhandled:Object.fromEntries(Object.entries(r.unhandled).filter(([key])=>key!=='programOperations')),
    pending:r.pendingDamageActions,wholeCharacterAccepted:false,wholeRosterAccepted:false},null,2)+'\n');
  expect(gains.map(e=>e.after)).toEqual([1,2]);
  expect(r.mainSkillLifecycles.some(life=>life.controlId===11200141&&life.formIndex===form)).toBe(true);
  if(usesThunder){expect(consumed.length).toBeGreaterThan(0);expect(consumed.every(e=>e.actorId==='actor-112001'&&e.timeMs>6000&&e.enemyHpDamage>0)).toBe(true);}
  else expect(consumed).toEqual([]);
  expect(r.pendingDamageActions).toEqual([]);
},90000);

it('copies Self inheritance to the real foreground recipient and retains the original expiry',async()=>{
  const actual=await run({team:true}),neutral=await run({team:true,zero:true});
  const inherited=actual.effects.layers.filter(row=>row.kind==='native-source-element-inherited'&&row.elementId===108003200);
  expect(inherited).toContainEqual(expect.objectContaining({targetEntityId:'actor-109001',inheritType:1}));
  expect(properties(actual)).toContainEqual(expect.objectContaining({actorId:'actor-109001',targetEntityId:'actor-109001',valueRaw:2000}));
  expect(damage(actual,'early')).toBeGreaterThan(damage(neutral,'early'));expect(damage(actual,'late')).toBe(damage(neutral,'late'));
  expect(actual.effects.layers.some(row=>row.kind==='native-inherited-owner-exit-clear'&&row.elementId===108003200&&row.targetEntityId==='actor-108003')).toBe(true);
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/miti-q-team-proof.json',JSON.stringify({actual,early:[damage(actual,'early'),damage(neutral,'early')],late:[damage(actual,'late'),damage(neutral,'late')]},null,2)+'\n');
},90000);

it('copies the remaining lifetime through a return rather than starting a new 24-second buff',async()=>{
  const actual=await run({team:true,back:true}),neutral=await run({team:true,back:true,zero:true});
  expect(damage(actual,'returned')).toBeGreaterThan(damage(neutral,'returned'));expect(damage(actual,'late')).toBe(damage(neutral,'late'));
  const copies=actual.effects.layers.filter(row=>row.kind==='native-source-element-inherited'&&row.elementId===108003200);
  expect(copies.map(row=>row.targetEntityId)).toEqual(['actor-109001','actor-108003']);
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/miti-q-return-proof.json',JSON.stringify(actual,null,2)+'\n');
},90000);

it('rebinds formula Self to the inheriting Hero rather than leaving it on the old caster',async()=>{
  const actual=await run({team:true,back:true,grade:6,gradeOperand:true}),rows=properties(actual);
  expect(rows.filter(row=>row.targetEntityId==='actor-109001').every(row=>row.valueRaw===0)).toBe(true);
  expect(rows.filter(row=>row.targetEntityId==='actor-109001')).not.toHaveLength(0);
  expect(rows.filter(row=>row.targetEntityId==='actor-108003').every(row=>row.valueRaw===6)).toBe(true);
},90000);

it('retains the same source bonus at high cultivation without enabling the second passive',async()=>{
  const actual=await run({grade:6,high:true});expect(properties(actual).every(row=>row.valueRaw===2000)).toBe(true);
  expect(properties(actual).length).toBeGreaterThan(0);expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/miti-q-high-proof.json',JSON.stringify(actual,null,2)+'\n');
},90000);

it('reparses children with the new Source skill level and uses the native level-one default for an unowned foreign skill',async()=>{
  // Parameter-table counterfactual; the real 199 has no level override rows.
  const rows=properties(await run({team:true,back:true,levelProbe:true}));
  const inherited=rows.filter(row=>row.targetEntityId==='actor-109001');expect(inherited).toHaveLength(1);
  expect(inherited[0]).toMatchObject({valueRaw:1000,levelBinding:{effectiveLevel:1,levelSourceSkillId:null}});
  const returned=rows.filter(row=>row.targetEntityId==='actor-108003');expect(returned).toHaveLength(1);
  expect(returned[0]).toMatchObject({valueRaw:2000,levelBinding:{effectiveLevel:5,levelSourceSkillId:10800313}});
  writeFileSync('work/cn-team-switch/miti-q-level-rebind-proof.json',JSON.stringify({inherited,returned},null,2)+'\n');
},90000);

for(const [team,earlySwap]of [[false,false],[true,false],[true,true]])it(`binds independent Q Own to its native Hero owner in ${team?'a team':'solo'}${earlySwap?' after a permitted control switch':''}`,async()=>{
  const sources=new Map([108003,107002].map(id=>[id,createImmutableRuntimeSource(load(id),d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.actionPresentations,d.runtimeElementDependencies])]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:id=>sources.get(id)}),
    baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:1,firstPassiveStartup:1,initialEnergy:100,
      ...(earlySwap?{skillTimelineEnabled:0}:{})};
  const options={planning,baseline,observationMs:20000,
    teamSlots:[{characterId:108003},...(team?[{characterId:107002}]:[])],
    ...(team?{baselinesByCharacter:{107002:{...baseline,grade:0,firstPassiveStartup:0}}}:{}),
    actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:108003,skillId:10800313,startMs:0}),
      ...(earlySwap?[createCnPlanningSwitchDraft({catalog,id:'early-switch',actorCharacterId:108003,targetCharacterId:107002,startMs:2000})]:[])]};
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(result.ok,result.error).toBe(true);const r=result.report,gains=r.effects.commonMarks.filter(e=>e.element==='thunder'&&e.actionId==='Q'&&e.timeMs<3000);
  writeFileSync(`work/cn-team-switch/miti-Q-own-${earlySwap?'early-switch':team?'team':'solo'}-proof.json`,JSON.stringify({sourceSnapshotId:sources.get(108003).sourceSnapshotId,
    gains,totals:r.totals,unhandled:Object.fromEntries(Object.entries(r.unhandled).map(([kind,entries])=>[kind,kind==='programOperations'?entries.length:entries])),
    cameraPolicy:r.inputControls?.cameraPolicy,switches:r.teamSwitches,lives:r.mainSkillLifecycles,wholeCharacterAccepted:false,wholeRosterAccepted:false},null,2)+'\n');
  expect(gains.map(e=>[e.timeMs,e.amount,e.actorId])).toEqual([[2520,1,'actor-108003'],[2520,1,'actor-108003']]);
  expect(r.unhandled.bullets.filter(e=>e.reason==='bullet-own-element-binding-required')).toEqual([]);
  if(earlySwap){
    expect(r.teamSwitches.requests.find(request=>request.id==='early-switch').accepted).toBe(true);
    expect(r.teamSwitches.foregroundWindows.some(window=>window.characterId===107002&&window.startMs<=2520&&window.endMs>2520)).toBe(true);
    expect(r.mainSkillLifecycles.find(life=>life.actionId==='Q').stoppedAtMs).toBeLessThan(2520);
    const blocked=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,baseline:{...baseline,skillTimelineEnabled:1},
      baselinesByCharacter:{107002:{...options.baselinesByCharacter[107002],skillTimelineEnabled:1}}}});
    expect(blocked.ok).toBe(false);expect(blocked.error).toBe('CN owner switch is blocked by its executed source skill timeline');
  }
  expect(r.pendingDamageActions).toEqual([]);
},90000);
