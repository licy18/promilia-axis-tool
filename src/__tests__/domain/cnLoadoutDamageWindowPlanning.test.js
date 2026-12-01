import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput'),effects=data('cnPlanningLoadoutEffects');
const miti=108003,han=101003,giselle=112001,ids=[miti,han,giselle];
const sources=new Map(ids.map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=grade=>({...base,nativeLoadout:1,soulessenceId:10018,soulessenceGrade:grade,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
const heavy=skill('H',han,10100310,9500);
const before=[skill('Q',miti,10800313,0),swap('to-han',miti,han,6000)];
const later=[swap('to-giselle',han,giselle,16000),skill('E-thunder',giselle,11200112,19000)];
const life=report=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('ast_19004003.asset'));
const layers=(report,element)=>report.effects.layers.filter(e=>e.elementId===element);
const deltas=(report,action,track='enemyHpDamage')=>report.deltas.filter(d=>d.actionId===action&&d.trackKey===track).map(d=>[d.timeMs,d.delta]);

async function run({actions=[...before,heavy,...later],team=ids,grade=4,mitiGrade=null,zero=false,initialActorId,observationMs=34000}={}){
  const current=zero?structuredClone(effects):effects;
  if(zero)current.gradeSkills.find(p=>p.skillEntryId===1900400&&p.level===grade+1).overrides[0].valueParam='1#0|7#10000';
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs,baseline:team.length===1?gear(grade):base,
    teamSlots:team.map(characterId=>({characterId})),baselinesByCharacter:{[han]:gear(grade),...(mitiGrade==null?{}:{[miti]:gear(mitiGrade)})},initialActorId,actions}});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.pendingDamageActions).toEqual([]);
  return result.report;
}

it('opens finite damage listeners only after real thunder acquisitions and changes only subsequent thunder HP settlement',async()=>{
  const report=await run(),zero=await run({zero:true});
  const marks=report.effects.commonMarks.filter(e=>e.element==='thunder'&&e.actionId==='Q');
  expect(marks.slice(0,2).map(e=>[e.timeMs,e.before,e.after])).toEqual([[2520,0,1],[2520,1,2]]);
  const ticks=layers(report,19004001).filter(e=>e.kind==='native-owner-time-trigger');
  const first=ticks.find(e=>e.passed);
  expect(first?.timeMs).toBeGreaterThan(2520);
  expect(ticks.filter(e=>e.timeMs<2520).every(e=>!e.passed)).toBe(true);
  const procs=layers(report,19004002).filter(e=>e.passed&&e.actionId==='H');
  expect(procs.map(e=>[e.timeMs,e.skillSlot,e.skillTags])).toEqual([
    [10020,2,[2]],[10060,1,[2]],[10240,1,[2]],[10420,1,[2]]]);
  expect(procs.every(e=>e.listenerOpenedAtMs<=e.timeMs&&e.timeMs<e.listenerEndMs&&
    (e.skillSlot===2||e.skillTags.includes(2)))).toBe(true);
  const applied=life(report).filter(e=>e.type!=='EFFECT_EXPIRED');
  expect(applied).toHaveLength(12);
  for(const proc of procs){
    const recipients=applied.filter(e=>e.sourceIdentity.causedByHitKey===proc.causedByHitKey);
    expect(recipients.map(e=>e.targetId).sort()).toEqual(ids.map(id=>`actor-${id}`).sort());
    expect(recipients.every(e=>e.timeMs===proc.timeMs&&e.sourceIdentity.skillLevel===5&&e.modifiers[0].valueRaw===100)).toBe(true);
  }
  expect(deltas(report,'H')).toEqual(deltas(zero,'H'));
  expect(deltas(report,'E-thunder').reduce((n,[,delta])=>n+delta,0)).toBeGreaterThan(deltas(zero,'E-thunder').reduce((n,[,delta])=>n+delta,0));
  expect(report.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(report.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
  const expired=life(report).filter(e=>e.type==='EFFECT_EXPIRED');
  expect(expired).toHaveLength(3);
  expect(expired.every(e=>e.timeMs>=10420+12000&&e.stackBefore===4&&e.stackAfter===0)).toBe(true);
},90000);

it('uses the already active owner level when another equipped hero adds to a live party property',async()=>{
  const actions=[before[0],skill('miti-H',miti,10800310,5000),swap('to-han',miti,han,9000),skill('han-H',han,10100310,12600),
    swap('to-giselle',han,giselle,18000),skill('E-thunder',giselle,11200112,21000)];
  const mixed=await run({actions,mitiGrade:0,grade:4}),equal=await run({actions,mitiGrade:0,grade:0});
  const procs=layers(mixed,19004002).filter(row=>row.passed);
  const arrivals=life(mixed);
  if(process.env.PROMILIA_CAPTURE_PARTY_OVERLYING==='1')writeFileSync('work/cn-team-switch/flight-experiment-mixed-grade-stack-proof.json',
    JSON.stringify({actions,arrivals,damage:{mixed:deltas(mixed,'E-thunder'),equal:deltas(equal,'E-thunder')},
      timers:layers(mixed,19004001).filter(row=>row.passed).slice(0,15),events:procs},null,2)+'\n');
  expect(procs.some(row=>row.actorId===`actor-${miti}`)).toBe(true);
  expect(procs.some(row=>row.actorId===`actor-${han}`)).toBe(true);
  expect(deltas(mixed,'E-thunder')).toEqual(deltas(equal,'E-thunder'));
  const receiver=arrivals.filter(row=>row.targetId===`actor-${giselle}`);
  const first=receiver.find(row=>row.type==='EFFECT_APPLIED'),updates=receiver.filter(row=>row.type==='EFFECT_REFRESHED'&&row.actorId===`actor-${han}`);
  expect(first).toMatchObject({actorId:`actor-${miti}`,timeMs:6220,sourceIdentity:{skillLevel:1}});
  expect(updates).toHaveLength(4);
  for(const row of updates)expect(row).toMatchObject({stackBefore:20,stackAfter:20,sourceIdentity:{skillLevel:5},
    modifiers:[expect.objectContaining({attributeId:58,valueRaw:100})],
    activeStack:{sourceActorId:`actor-${miti}`,skillLevel:1,modifiers:[expect.objectContaining({attributeId:58,valueRaw:50})]}});
  const expired=receiver.find(row=>row.type==='EFFECT_EXPIRED');
  expect(expired).toMatchObject({actorId:`actor-${miti}`,stackBefore:20,stackAfter:0});
  expect(expired.timeMs).toBeGreaterThanOrEqual(updates.at(-1).timeMs+12000);
},90000);

it('can add layers from a different wearer while the first owner stack is below its cap',async()=>{
  const shortHeavy=createCnPlanningActionDraft({catalog,id:'miti-short-H',characterId:miti,skillId:10800310,startMs:5000,chargeDurationMs:200});
  const actions=[before[0],shortHeavy,swap('to-han',miti,han,9000),skill('han-H',han,10100310,12600)];
  const report=await run({actions,team:[miti,han],mitiGrade:0,grade:4,observationMs:16000});
  const receiver=life(report).filter(row=>row.targetId===`actor-${miti}`),first=receiver.find(row=>row.type==='EFFECT_APPLIED');
  expect(first).toMatchObject({actorId:`actor-${miti}`,sourceIdentity:{skillLevel:1}});
  const added=receiver.find(row=>row.actorId===`actor-${han}`&&row.stackAfter>row.stackBefore);
  expect(added?.stackBefore).toBeGreaterThan(0);
  expect(added).toMatchObject({sourceIdentity:{skillLevel:5},activeStack:{sourceActorId:`actor-${miti}`,skillLevel:1,
    modifiers:[expect.objectContaining({attributeId:58,valueRaw:50})]}});
},90000);

it('does not grant stacks on a damaging heavy in the absence of thunder',async()=>{
  const report=await run({actions:[heavy],team:[han],initialActorId:`actor-${han}`,observationMs:14000});
  const hits=deltas(report,'H');
  expect(hits.map(([timeMs])=>timeMs)).toEqual([10020,10060,10240,10420]);
  expect(hits.every(([,delta])=>delta>0)).toBe(true);
  const ticks=layers(report,19004001).filter(e=>e.kind==='native-owner-time-trigger');
  expect(ticks.length).toBeGreaterThan(0);
  expect(ticks.every(e=>!e.passed)).toBe(true);
  expect(layers(report,19004002)).toEqual([]);
  expect(life(report)).toEqual([]);
},90000);

it('binds each actual owned level to the same timed damage and team property path',async()=>{
  for(const [grade,valueRaw] of [50,62,75,87,100].entries()){
    const report=await run({grade,actions:[...before,heavy],team:[miti,han],observationMs:12500});
    const first=life(report).find(e=>e.type==='EFFECT_APPLIED');
    expect(first).toMatchObject({timeMs:10020,sourceIdentity:{skillLevel:grade+1,overrideRowIds:[200206+grade]},
      modifiers:[expect.objectContaining({attributeId:58,valueRaw})]});
  }
},90000);
