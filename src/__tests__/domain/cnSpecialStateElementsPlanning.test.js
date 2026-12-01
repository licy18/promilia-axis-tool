import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import pepeRaw from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import nonoRaw from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const source=raw=>createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
async function run(characterId,grade,actions,{switching=false,actorData,captureFull=true}={}){
  const raw=actorData??(characterId===101008?pepeRaw:nonoRaw),
    runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>source(id===107002?misaRaw:raw)});
  const options={planning,teamSlots:[{characterId},...(switching?[{characterId:107002}]:[])],observationMs:40000,actions,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}};
  const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(timeline.ok,timeline.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(full.report)))).not.toBeNull();
  expect(full.report.pendingDamageActions).toEqual([]);expect(full.report.unhandled.actionEffects).toEqual([]);
  if(captureFull)writeFileSync(`work/cn-team-switch/special-inject-${characterId}-${grade}${switching?'-switch':''}-after.json`,
    JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,options,report:full.report}));
  return full.report;
}
const draft=(characterId,id,skillId,startMs,extra={})=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),...extra});
it.each([0,1,2,3,4,5,6])('executes the four public Pepe charged shots with source-owned properties at grade%i',async grade=>{
  const r=await run(101008,grade,[draft(101008,'E',10100812,0),...[6080,7320,8560,10440].map((t,i)=>draft(101008,`H${i}`,10100810,t,{chargeDurationMs:600}))]);
  const rows=r.effects.layers.filter(row=>[101008211,101008212,101008213,101008214].includes(row.elementId));
  const applications=rows.filter(row=>row.kind==='native-property-layer-injection');
  expect(applications.map(row=>row.timeMs)).toEqual([6940,8180,9360,11420]);
  expect(applications.map(row=>row.applied)).toEqual(Array(4).fill(grade===6));
  expect(rows.filter(row=>row.kind==='native-behavior-element-free')).toHaveLength(grade===6?4:0);
  expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100843).map(l=>l.formIndex)).toEqual([0,1,2,3]);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
  expect(r.passiveStartup.some(p=>p.skillId===pepeRaw.roster.characters[0].skillSystem[5])).toBe(false);
  if(grade===0)expect(r.totals).toMatchObject({enemyHpDamage:6130});
  else if(grade===6)expect(r.totals.enemyHpDamage).toBeGreaterThan(10689);
},180000);

it('separates the actual sixth-chord damage multiplier from all four Pepe charged-shot property windows',async()=>{
 const owner=101008,skillId=10100843,partner=107002,
   actions=[draft(owner,'E',10100812,0),...[6080,7320,8560,10440].map((t,i)=>draft(owner,`H${i}`,10100810,t,{chargeDurationMs:600})),
     createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:owner,targetCharacterId:partner,startMs:11500}),
     draft(partner,'misa-A',10700201,16000,{normalInputMode:'tap'})],
   play=actorData=>run(owner,6,actions,{switching:true,actorData,captureFull:false}),
   actual=await play(),neutral=structuredClone(pepeRaw),skill=neutral.bundle.skills.find(e=>e.skillId===skillId),
   owned=actual.planningAdapter.skillConfiguration.levels,
   level=owned[skillId]??owned[skill.levelResolution.parentSkillId]??skill.levelResolution.fallbackLevel,
   bindings=skill.effectiveDamageLevels.find(e=>e.effectiveLevel===level).bindings.filter(b=>b.overrideRows.some(
     r=>r.valueParam.split('|').includes('21#2500')));
 expect(bindings).toHaveLength(15);
 for(const b of bindings){expect(b.formulaParameters[20]).toBe(2500);b.formulaParameters[20]=0;}
 const control=await play(neutral),hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage'&&d.delta>0),
   shots=r=>r.mainSkillLifecycles.filter(l=>l.controlId===skillId).map(l=>({life:l,hits:hp(r,l.actionId)})),
   windows=r=>r.effects.layers.filter(e=>[101008211,101008212,101008213,101008214].includes(e.elementId)),
   [a,z]=[actual,control].map(shots);
 if(process.env.PROMILIA_CAPTURE_PEPE_CHORD_DAMAGE==='1')writeFileSync('work/cn-team-switch/pepe-sixth-chord-charge-forms-proof.json',JSON.stringify({
   actions,level,bindings:bindings.map(b=>b.elementId),variants:[actual,control].map(r=>({shots:shots(r),windows:windows(r),
     switches:r.teamSwitches.requests,ally:hp(r,'misa-A'),pending:r.pendingDamageActions})),
 },null,2)+'\n');
 expect(a.map(r=>r.life.formIndex)).toEqual([0,1,2,3]);
 expect(z.map(r=>r.life)).toEqual(a.map(r=>r.life));
 const changed=new Set();
 for(const [i,shot] of a.entries()){
   const base=z[i].hits;
   expect(base.map(h=>h.hitKey)).toEqual(shot.hits.map(h=>h.hitKey));
   expect(shot.hits.every((h,j)=>h.delta>=base[j].delta)).toBe(true);
   const raised=shot.hits.filter((h,j)=>h.delta>base[j].delta);
   expect(raised.length).toBeGreaterThan(0);
   for(const h of raised)changed.add(h.hitKey);
 }
 expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'leave',accepted:true,timeMs:11500}));
 expect(hp(actual,'misa-A').length).toBeGreaterThan(0);
 const other=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!changed.has(d.hitKey));
 expect(other(actual)).toEqual(other(control));
 expect(windows(actual).filter(e=>e.kind==='native-property-layer-injection'&&e.applied)).toHaveLength(4);
 expect(windows(actual).filter(e=>e.kind==='native-behavior-element-free')).toHaveLength(4);
 expect(windows(control)).toEqual(windows(actual));
 expect(actual.effects.commonMarkHits).toEqual(control.effects.commonMarkHits);
},180000);

it.each([0,1,2,3,4,5,6])('executes Nono Q property35 with its actual authored and behavior lifetimes at grade%i',async grade=>{
  const r=await run(199003,grade,[draft(199003,'Q',19900313,0)]);
  expect(r.effects.layers).toContainEqual(expect.objectContaining({kind:'native-property-layer-injection',elementId:199003013,attributeId:35,applied:true}));
  expect(r.effects.layers.some(row=>['native-behavior-element-free','native-element-expiry'].includes(row.kind)&&row.elementId===199003013&&row.applied)).toBe(true);
},180000);
it('frees the fourth-shot property at its observed End while the switched-out main player continues',async()=>{
  const r=await run(101008,6,[draft(101008,'E',10100812,0),...[6080,7320,8560,10440].map((t,i)=>draft(101008,`H${i}`,10100810,t,{chargeDurationMs:600})),
    createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:101008,targetCharacterId:107002,startMs:11500})],{switching:true});
  const last=r.mainSkillLifecycles.find(l=>l.controlId===10100843&&l.formIndex===3);
  const clear=r.effects.layers.find(row=>row.kind==='native-behavior-element-free'&&row.elementId===101008214);
  expect(last).toBeDefined();expect(clear).toBeDefined();expect(clear.timeMs).toBe(12500);
  expect(clear.timeMs).toBeLessThan(last.stoppedAtMs);expect(last.stoppedAtMs).toBe(13100);
  const property=r.effects.layers.find(row=>row.kind==='native-property-layer-injection'&&row.elementId===101008214);
  expect(property.nativeBehaviorWindow.endMs).toBe(clear.timeMs);
},180000);
