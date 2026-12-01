import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const immutable=x=>createImmutableRuntimeSource(x,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,
  d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),hero=raw.roster.characters.find(c=>c.characterId===112001);
const zeroRaw=structuredClone(raw);
for(const o of [...zeroRaw.objects,...zeroRaw.gradeSource.objects].filter(o=>o.data.fields.elementConfigId===112001283)){
  o.data.fields.functionParams[0]=0;o.data.fields.formulaParams.fields.formulaParamValues[0]=0;}
const zero203=immutable(zeroRaw);
const zeroShared=immutable({...raw,objects:raw.objects.map(o=>{
  if(o.data.fields.elementConfigId!==112001256)return o;
  const copy=structuredClone(o),f=copy.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
})});
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,proofs=[];
const normalTimes=[0,380,1380,2620,3460],heavyTimes={A2:1360,A3:2640,A4:3480,A5:4660,E:1480,Q:4780};
const draft=(id,skillId,startMs,duration=null)=>createCnPlanningActionDraft({catalog,id,characterId:112001,skillId,startMs,chargeDurationMs:duration});
const nativeHits=r=>{const ids=new Set(r.triggeredSkillGroups.find(g=>g.actionId==='H')?.sourceActionIds??['H']);
  return r.deltas.filter(d=>ids.has(d.actionId)&&d.trackKey==='enemyHpDamage'&&!d.hitKey.startsWith('cn-mark:'));};
async function run({kind='A2',grade=0,duration=null,high=false,replay=false,switchAt=null,nextE=null,neutral203=false,
 firstPassiveStartup=1,allyFollow=false,neutralShared=false}={}){
  const prefix=kind==='ordinary'?[]:kind.startsWith('A')?normalTimes.slice(0,Number(kind.slice(1))).map((t,i)=>
    ({...draft(`A${i+1}`,11200101,t),normalInputMode:'tap'})):[draft(kind,kind==='E'?11200112:11200113,0)];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup,initialEnergy:100,grade,
    ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===112001&&r.rank===12)
      .rankBreakthroughItem.split('|').map(Number)}:{})};
  const actions=[...prefix,draft('H',11200110,kind==='ordinary'?0:heavyTimes[kind],duration)];
  if(switchAt!=null)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112001,targetCharacterId:107002,startMs:switchAt}));
  if(nextE!=null)actions.push(draft('E-again',11200112,nextE));
  if(allyFollow)for(const [id,startMs] of [['ally-before',10000],['ally-after',35000]])
    actions.push(createCnPlanningActionDraft({catalog,id,characterId:107002,skillId:10700212,startMs}));
  const options={planning,teamSlots:[{characterId:112001},...(switchAt!=null?[{characterId:107002}]:[])],observationMs:allyFollow?42000:30000,baseline,actions,
    ...(switchAt!=null?{baselinesByCharacter:{112001:baseline,107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,grade:0}}}:{})};
  const createRuntime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?misa:neutral203?zero203:neutralShared?zeroShared:source}),runtime=createRuntime();
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  if(!preview.ok)return preview;
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  if(replay){const fresh=createRuntime(),saved=JSON.parse(JSON.stringify(options));
    const p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
    const r=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(r.ok,r.error).toBe(true);expect(r.performance.cacheHit).toBe(false);
    for(const k of ['actions','deltas','chargingInputs','mainSkillLifecycles','actionCompletions','displayFacts','teamSwitches','triggeredSkillGroups'])expect(r.report[k]).toEqual(full.report[k]);
    expect(r.report.effects).toEqual(full.report.effects);
    writeFileSync('work/cn-team-switch/giselle-heavy-high-replay-proof.json',JSON.stringify(full.report,null,2)+'\n');
  }
  const r=full.report;expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
  expect(r.passiveStartup.some(p=>p.skillId===hero.skillSystem[5]||p.controlId===hero.skillSystem[5])).toBe(false);
  proofs.push({kind,grade,duration,high,switchAt,nextE,neutral203,sourceSnapshotId:raw.sourceSnapshotId,actions:r.actions,mainSkillLifecycles:r.mainSkillLifecycles,
    chargingInputs:r.chargingInputs,triggeredSkillGroups:r.triggeredSkillGroups,deltas:r.deltas,actionCompletions:r.actionCompletions,
    cooldown:r.effects.cooldownModifications,consumePacks:r.effects.consumePacks,marks:r.effects.commonMarkHits,
    targetProperties:r.effects.targetElements.filter(e=>e.elementId===112001283)});
  if(!allyFollow)writeFileSync('work/cn-team-switch/giselle-heavy-forms-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    scope:'动作与三值/资源投影；完整最高培养报告另存；不代表整角色或完整冷却绑定',proofs,wholeRosterAccepted:false},null,2)+'\n');
  return full;
}
it('retains the ordinary public heavy five native hits',async()=>{
  const result=await run({kind:'ordinary'});expect(result.ok,result.error).toBe(true);const r=result.report;
  expect(nativeHits(r).map(h=>h.delta)).toEqual([56,56,117,56,56]);
},90000);
it('copies the actual tagged owned toughness parent from the public Giselle finisher',async()=>{
 const options={kind:'E',switchAt:7000,allyFollow:true},actual=await run(options),neutral=await run({...options,neutralShared:true});
 for(const x of [actual,neutral])expect(x.ok,x.error).toBe(true);
 const r=actual.report,z=neutral.report,rows=r.effects.layers.filter(e=>[112001287,112001256].includes(e.elementId));
 const total=(x,id,track)=>x.deltas.filter(e=>e.actionId===id&&e.trackKey===track).reduce((n,d)=>n+d.delta,0);
 if(process.env.PROMILIA_CAPTURE_GISELLE_SHARED_PARENT)writeFileSync('work/cn-team-switch/giselle-shared-parent-after.json',JSON.stringify({
   rows,main:r.mainSkillLifecycles.map(e=>[e.actionId,e.controlId,e.formIndex,e.startedAtMs,e.stoppedAtMs]),switches:r.teamSwitches.requests,
   ally:['ally-before','ally-after'].map(id=>[id,...['enemyHpDamage','enemyToughnessDamage'].map(track=>[track,total(r,id,track),total(z,id,track)])]),
   wholeRosterAccepted:false},null,2)+'\n');
 expect(r.mainSkillLifecycles.some(e=>e.controlId===11200141&&e.formIndex===1)).toBe(true);
 expect(rows.filter(e=>e.kind==='native-team-buff-application').map(e=>e.targetEntityId))
   .toEqual(['cn-source-player:actor-112001','actor-112001','actor-107002']);
 expect(rows).toContainEqual(expect.objectContaining({elementId:112001256,kind:'native-property-layer-injection',
   targetEntityId:'actor-107002',attributeId:222,valueRaw:3000,applied:true,teamBuff:expect.objectContaining({copiedToHero:true})}));
 expect(rows.filter(e=>e.kind==='native-element-expiry').map(e=>[e.targetEntityId,e.timeMs]).sort())
   .toEqual([['actor-107002',15400],['actor-112001',15400],['cn-source-player:actor-112001',15400]]);
 expect(total(r,'ally-before','enemyToughnessDamage')).toBeGreaterThan(total(z,'ally-before','enemyToughnessDamage'));
 expect(total(r,'ally-after','enemyToughnessDamage')).toBe(total(z,'ally-after','enemyToughnessDamage'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyToughnessDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyToughnessDamage'));
},90000);
for(const [kind,grade,root]of [['A2',0,1],['A3',0,2],['A4',0,3],['A5',0,4],['E',0,1],['E',1,4],['Q',0,3]])
for(const duration of [null,0,600,1800])it(`public ${kind} grade${grade} held${duration??'auto'}`,async()=>{
  const result=await run({kind,grade,duration});expect(result.ok,result.error).toBe(true);const r=result.report;
  const early=duration===0||duration===600,last=root<=2?(early?0:1):(early?2:3),count=root<=2?(early?3:5):duration===0?3:duration===600?4:13;
  const life=r.mainSkillLifecycles.filter(l=>[11200110,11200141].includes(l.controlId));
  expect(life.map(l=>[l.controlId,l.formIndex])).toEqual([[11200110,root],[11200141,last]]);
  expect(nativeHits(r)).toHaveLength(count);expect(nativeHits(r).every(h=>h.delta>0)).toBe(true);
  const charge=r.chargingInputs.find(c=>c.actionId==='H');expect(charge).toBeDefined();
  if(duration===1800&&root<=2){
    expect(charge).toMatchObject({status:'source-release-ignored',reason:'source-followup-started-before-release',
      inputTimeMs:heavyTimes[kind]+1800,sourceFollowupActionId:life[1].actionId,sourceFollowupStartedAtMs:life[1].startedAtMs});
    expect(life[1].startedAtMs).toBeLessThan(charge.inputTimeMs);
    if(kind==='E')for(const [field,value]of [['sourceFollowupActionId','E'],['sourceFollowupStartedAtMs',life[1].startedAtMs+20],['requestedReleaseMs',life[1].startedAtMs]]){
      const bad=structuredClone(r);bad.chargingInputs.find(c=>c.actionId==='H')[field]=value;expect(parseCnHeadlessReport(bad)).toBeNull();}
  }else if(duration!=null)expect(charge).toMatchObject({status:'source-release-resolved',targetSkillId:11200141,targetSkillIndex:last});
  else expect(charge.status).toBe(root<=2?'source-release-resolved':'source-hold-body');
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length&&c.status!=='charging-cancelled')).toBe(true);
  const cd=r.effects.cooldownModifications.filter(e=>e.elementId===112001267);expect(cd).toHaveLength(root<=2?1:duration===0?0:1);
  if(cd.length)expect(cd[0]).toMatchObject({slot:3,value:-3,sourceActorId:'actor-112001'});
  if(kind==='E'&&grade===1&&!early){const marks=r.effects.commonMarkHits.filter(m=>m.kind==='consumed');expect(marks).toHaveLength(2);
    expect(marks.map(m=>m.element)).toEqual(['thunder','dark']);
    expect(marks.every(m=>m.sourceIdentity.skillId===11200141&&m.enemyHpDamage>0)).toBe(true);}
},90000);
it('cancels the background key-up while preserving the source-permitted main skill until its natural stop',async()=>{
  const result=await run({kind:'E',duration:1800,switchAt:2000});expect(result.ok,result.error).toBe(true);const r=result.report;
  expect(r.chargingInputs.find(c=>c.actionId==='H')).toMatchObject({status:'cancelled-before-release',reason:'input-owner-not-controlling'});
  expect(r.actionCompletions.find(c=>c.actionId==='H').status).toBe('charging-cancelled');
  expect(r.playerSwitchExits.exits[0]).toMatchObject({timeMs:2000,canSwapAtSwitch:true,waitEndedAtMs:6380,leftAtMs:6840});
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='H')).toMatchObject({stoppedAtMs:6380,termination:'configured-frame-count'});
},120000);
it('replays maximum cultivation through the actual grade-six E branch and a fresh Worker',async()=>{
  const result=await run({kind:'E',grade:6,duration:1800,high:true,replay:true});expect(result.ok,result.error).toBe(true);
  expect(nativeHits(result.report)).toHaveLength(13);expect(nativeHits(result.report).every(h=>h.delta>0)).toBe(true);
},120000);
it('keeps the E cooldown boundary after the actual finisher minus-three-second effect',async()=>{
  const accepted=await run({kind:'E',nextE:13020});expect(accepted.ok,accepted.error).toBe(true);
  const denied=await run({kind:'E',nextE:13000});expect(denied.ok).toBe(false);expect(denied.error).toMatch(/冷却|cooldown/i);
  const off=await run({kind:'E',firstPassiveStartup:0});expect(off.ok,off.error).toBe(true);
  expect(off.report.interruptRequests.filter(e=>e.sourceActionId==='E')).toEqual([
    expect.objectContaining({bridgeId:'interrupt:E:1',targetSkillId:11200110,targetSkillIndex:1,timeMs:1480})]);
  expect(off.report.mainSkillLifecycles.filter(e=>e.controlId===11200110).map(e=>e.formIndex)).toEqual([1]);
  const changes=r=>r.effects.cooldownModifications.filter(e=>e.elementId===112001267);
  expect(changes(off.report)).toEqual([]);
  expect(changes(accepted.report)).toEqual([expect.objectContaining({value:-3,slot:3,sourceActorId:'actor-112001'})]);
  expect(nativeHits(accepted.report)).toEqual(nativeHits(off.report));
  const withoutPassive=await run({kind:'E',nextE:13020,firstPassiveStartup:0});
  expect(withoutPassive.ok).toBe(false);expect(withoutPassive.error).toMatch(/冷却|cooldown/i);
  writeFileSync('work/cn-team-switch/giselle-p1-cooldown-causal-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    changes:changes(accepted.report),readyWithP1:13020,withoutP1At13020:withoutPassive.error,
    withoutP1Route:off.report.interruptRequests.filter(e=>e.sourceActionId==='E')},null,2)+'\n');
},120000);
it('retains the actual grade-four obsolete target property without restoring it to the current weakness formula',async()=>{
  const actual=await run({kind:'E',grade:4,duration:1800}),neutral=await run({kind:'E',grade:4,duration:1800,neutral203:true}),
    below=await run({kind:'E',grade:3,duration:1800});
  for(const r of [actual,neutral,below])expect(r.ok,r.error).toBe(true);
  const changes=r=>r.report.effects.targetElements.filter(e=>e.elementId===112001283&&e.kind==='target-property-apply');
  expect(changes(actual)).toHaveLength(1);expect(changes(actual)[0]).toMatchObject({attributeId:203,valueRaw:500,after:1});
  expect(changes(actual)[0].effectName).toContain('已弃用');expect(changes(neutral)[0]).toMatchObject({attributeId:203,valueRaw:0});
  expect(changes(below)).toEqual([]);expect(actual.report.deltas).toEqual(neutral.report.deltas);expect(actual.report.totals).toEqual(neutral.report.totals);
},120000);
