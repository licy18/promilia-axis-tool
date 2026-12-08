import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import nono from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const immutable=data=>createImmutableRuntimeSource(data,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,
  s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
const sources=new Map([[107003,immutable(raw)],[107002,immutable(misa)],[101003,immutable(cold)],[199003,immutable(nono)]]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0};
const normalTimes=[5400,5980,6560,7260],heavyTimes={0:5400,2:6560,3:7080,4:8160};
const draft=(id,skillId,startMs,extra={})=>({...createCnPlanningActionDraft({catalog,id,characterId:107003,skillId,startMs}),...extra});
async function run({count=3,grade=0,duration=null,early=false,camera=true,switched=false,after=null,high=false,replay=false,noE=false,entry=false,party=false,
  sourceData=sources.get(107003)}={}){
  const startMs=(early?6420:heavyTimes[count])-(noE?5400:0),baseline={...base,grade,skillTimelineEnabled:camera?1:0,
    ...(high?{characterLevel:100,talentRank:12,skillLevel:2,
      talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===107003&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
  const actions=[...(noE?[]:[draft('E',10700312,0)]),...normalTimes.slice(0,count).map((time,i)=>draft(`A${i+1}`,10700301,time-(noE?5400:0),{normalInputMode:'tap'})),
    draft('H',10700310,startMs,{chargeDurationMs:duration}),...(switched?[createCnPlanningSwitchDraft({catalog,id:'leave',
      actorCharacterId:107003,targetCharacterId:107002,startMs:startMs+1000})]:[])];
  if(after)actions.push(createCnPlanningActionDraft({catalog,id:'after',characterId:after,skillId:after*100+1,startMs:startMs+1020}));
  const options={planning,actions,observationMs:30000,teamSlots:(switched||party?[107003,107002]:[107003]).map(characterId=>({characterId})),baseline,
    baselinesByCharacter:{107002:{...base,grade:0,firstPassiveStartup:0,skillTimelineEnabled:camera?1:0}}};
  const createRuntime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107003?sourceData:sources.get(id)}),runtime=createRuntime();
  if(entry){
    options.teamSlots=[{characterId:107003},{characterId:101003}];options.initialActorId='actor-107003';
    options.baselinesByCharacter[101003]={...base,grade:0};
    options.actions=[draft('E',10700312,0),createCnPlanningSwitchDraft({catalog,id:'to-cold',actorCharacterId:107003,targetCharacterId:101003,startMs:5400}),
      createCnPlanningActionDraft({catalog,id:'cold-E',characterId:101003,skillId:10100312,startMs:5420}),
      createCnPlanningSwitchDraft({catalog,id:'back',actorCharacterId:101003,targetCharacterId:107003,startMs:8440})];
    const prefix=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
    if(!prefix.ok)return prefix;
    const window=prefix.report.inputControls.ignoreWindows.find(row=>row.actionId==='back:enter'&&row.startFrame===0&&row.endFrame===76);
    expect(window).toBeDefined();expect(Number.isSafeInteger(window.endMs)).toBe(true);
    options.actions.push(draft('H',10700310,window.endMs+20));
  }
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  if(!preview.ok)return preview;
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  if(!result.ok)return result;
  if(replay){const fresh=createRuntime(),saved=JSON.parse(JSON.stringify(options));
    const p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
    const f=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(f.ok,f.error).toBe(true);expect(f.performance.cacheHit).toBe(false);
    for(const key of ['actions','deltas','mainSkillLifecycles','actionCompletions','displayFacts','teamSwitches','playerSwitchExits','chargingInputs'])
      expect(f.report[key]).toEqual(result.report[key]);
  }
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(result.report)))).not.toBeNull();return result;
}
const assertReady=result=>{expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);return result.report;};
const heavyHits=report=>report.deltas.filter(row=>row.actionId==='H'&&row.trackKey==='enemyHpDamage');
const packs=report=>report.effects.consumePacks.filter(row=>row.actionId==='H'&&row.elementId===107003190);
const chordHeavyGrants=report=>report.effects.layers.filter(e=>e.elementId===107003412&&e.kind==='native-property-layer-injection'&&e.applied);
const chordPartyCopies=(r,actionId,heroes)=>{
  const grants=chordHeavyGrants(r).filter(e=>e.actionId===actionId);
  expect(grants.map(e=>e.targetEntityId)).toEqual(heroes);
  expect(grants.every(e=>e.actorId==='actor-107003'&&e.teamProperty?.copiedToHero&&e.valueRaw===1800&&e.attributeId===21&&
    e.lifetime.sourceDurationMs===24000)).toBe(true);
  expect(new Set(grants.map(e=>e.teamProperty.id)).size).toBe(1);
  return grants;
};

it.each([[0,0],[2,1]])('copies the actual Abi public-heavy input with %i normals and source form %i',async(count,form)=>{
  const r=assertReady(await run({count,grade:6,party:true})),life=r.mainSkillLifecycles.find(e=>e.actionId==='H');
  expect(life).toMatchObject({controlId:10700310,formIndex:form});
  const grants=chordPartyCopies(r,'H',['actor-107003','actor-107002']);
  expect(grants.map(e=>e.timeMs)).toEqual([life.startedAtMs,life.startedAtMs]);
  if(process.env.PROMILIA_CAPTURE_ABI_CHORD_HEAVY==='1')writeFileSync(`work/cn-team-switch/abi-chord6-heavy-form-${form}-team.json`,JSON.stringify({life,grants},null,2)+'\n');
},90000);

it('copies the actual Abi third-heavy chord-six grant to the other hero before switching',async()=>{
  const r=assertReady(await run({grade:6,camera:false,switched:true,after:107002})),grants=chordHeavyGrants(r);
  if(process.env.PROMILIA_CAPTURE_ABI_CHORD_HEAVY==='1')writeFileSync('work/cn-team-switch/abi-chord6-heavy-team-probe.json',JSON.stringify({
    grants,layers:r.effects.layers.filter(e=>[107003411,107003412].includes(e.elementId)),
    life:r.mainSkillLifecycles.find(e=>e.actionId==='H'),swaps:r.teamSwitches.requests,pending:r.pendingDamageActions},null,2)+'\n');
  expect(r.mainSkillLifecycles.find(e=>e.actionId==='H')).toMatchObject({controlId:10700310,formIndex:2});
  expect(grants.map(e=>[e.targetEntityId,e.timeMs,e.valueRaw])).toEqual([['actor-107003',7080,1800],['actor-107002',7080,1800]]);
  chordPartyCopies(r,'H',['actor-107003','actor-107002']);
},90000);

async function chordHeavyRefreshAxis({grade=6,neutral=false}={}){
  let abi=sources.get(107003);
  if(neutral){
    const data=structuredClone(raw),element=[...data.objects,...data.gradeSource.objects].find(o=>o.data.fields.elementConfigId===107003412);
    const f=element.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;
    abi=immutable(data);
  }
  const ally=(id,skillId,startMs,extra={})=>({...createCnPlanningActionDraft({catalog,id,characterId:199003,skillId,startMs}),...extra});
  const baseline={...base,grade,initialEnergy:100,ordinaryCritical:0,maxHp:1000000,targetToughness:100000},
    options={planning,baseline,observationMs:54000,teamSlots:[107003,199003].map(characterId=>({characterId})),
      baselinesByCharacter:{199003:{...baseline,grade:0,firstPassiveStartup:0}},actions:[
        draft('Q',10700313,0),draft('refresh-H',10700310,10000),
        createCnPlanningSwitchDraft({catalog,id:'to-nono',actorCharacterId:107003,targetCharacterId:199003,startMs:15000}),
        ally('ally-A',19900301,25000,{normalInputMode:'tap'}),
        ally('ally-active',19900310,30000,{chargeDurationMs:0}),ally('ally-expired',19900310,40000,{chargeDurationMs:0}),
      ]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107003?abi:sources.get(id)});
  return assertReady(await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options}));
}

it('refreshes the real Abi Q grant with a heavy and raises only an actual tagged teammate heavy',async()=>{
  const r=await chordHeavyRefreshAxis(),control=await chordHeavyRefreshAxis({neutral:true}),low=await chordHeavyRefreshAxis({grade:5});
  const heroes=['actor-107003','actor-199003'],q=chordPartyCopies(r,'Q',heroes),h=chordPartyCopies(r,'refresh-H',heroes);
  const hp=(report,id)=>report.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,e)=>n+e.delta,0);
  const allyHeavy=(report,input)=>{
    const release=report.chargingInputs.find(e=>e.actionId===input&&e.status==='source-release-resolved');expect(release).toBeTruthy();
    const life=report.mainSkillLifecycles.find(e=>e.actorId===heroes[1]&&e.controlId===release.targetSkillId&&e.startedAtMs===release.timeMs);
    expect(life).toBeTruthy();return {life,hp:hp(report,life.actionId)};
  };
  const early=allyHeavy(r,'ally-active'),late=allyHeavy(r,'ally-expired'),zeroEarly=allyHeavy(control,'ally-active'),zeroLate=allyHeavy(control,'ally-expired'),
    hpProof={normal:[hp(r,'ally-A'),hp(control,'ally-A')],active:[early.hp,zeroEarly.hp],expired:[late.hp,zeroLate.hp]};
  const expiries=r.effects.layers.filter(e=>e.elementId===107003412&&e.kind==='native-element-expiry');
  if(process.env.PROMILIA_CAPTURE_ABI_CHORD_HEAVY==='1')writeFileSync('work/cn-team-switch/abi-chord6-heavy-q-refresh-proof.json',JSON.stringify({
    q,h,expiries,early,late,hpProof,swaps:r.teamSwitches.requests,low:chordHeavyGrants(low),pending:r.pendingDamageActions},null,2)+'\n');
  expect(q[0].timeMs).toBeGreaterThan(0);expect(q[0].timeMs).toBeLessThan(10000);
  expect(h.map(e=>e.timeMs)).toEqual([10000,10000]);
  expect(early.life.startedAtMs).toBeGreaterThan(q[1].lifetime.expiresAtMs);
  expect(early.life.stoppedAtMs).toBeLessThan(h[1].lifetime.expiresAtMs);
  expect(late.life.startedAtMs).toBeGreaterThan(h[1].lifetime.expiresAtMs);
  expect(expiries.find(e=>e.targetEntityId===heroes[1])?.timeMs).toBe(h[1].lifetime.expiresAtMs);
  expect(hpProof.normal[0]).toBe(hpProof.normal[1]);expect(hpProof.normal[0]).toBeGreaterThan(0);
  expect(early.hp).toBeGreaterThan(zeroEarly.hp);expect(late.hp).toBe(zeroLate.hp);expect(late.hp).toBeGreaterThan(0);
  expect(chordHeavyGrants(low)).toEqual([]);
  const other=r=>r.deltas.filter(e=>['enemyToughnessDamage','selfEnergyChange'].includes(e.trackKey)).map(({id,...e})=>e);
  expect(other(r)).toEqual(other(control));
},120000);

it('keeps the ordinary public heavy form distinct from normal-derived variants',async()=>{
  const report=assertReady(await run({count:0}));
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').formIndex).toBe(0);
  expect(heavyHits(report)).toHaveLength(4);expect(packs(report)).toEqual([]);
},90000);

for(const grade of [0,6])it.each([[2,1],[3,2],[4,2]])(`runs real A%i to heavy form %i without losing normal hits, grade${grade}`,async(count,form)=>{
  const report=assertReady(await run({count,grade}));
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').formIndex).toBe(form);
  expect(report.actionCompletions.every(row=>row.missingHitKeys?.length===0)).toBe(true);
  expect(report.passiveStartup.some(row=>row.skillId===10700362||row.controlId===10700362)).toBe(false);
  if(grade<6)expect(chordHeavyGrants(report)).toEqual([]);
  expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
  if(count===2){const sp=report.effects.ownSpRecovery.filter(row=>row.actionId==='H'&&row.elementId===107003004);
    expect(sp).toHaveLength(1);expect(sp[0]).toMatchObject({amount:3,delta:3});expect(packs(report)).toEqual([]);
  }else{expect(packs(report)).toHaveLength(1);expect(packs(report)[0]).toMatchObject({selectedElementId:850,consumedCount:2});
    expect(heavyHits(report)).toHaveLength(21);}
  writeFileSync(`work/cn-team-switch/abi-normal-heavy-A${count}-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
},90000);

it('executes the third type with an empty real mark inventory without inventing an overlimit burst',async()=>{
  const report=assertReady(await run({noE:true}));
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').formIndex).toBe(2);
  expect(packs(report)).toHaveLength(1);expect(packs(report)[0]).toMatchObject({consumedCount:0,selectedElementId:null});
  expect(heavyHits(report).length).toBeGreaterThan(0);
  expect(report.effects.commonMarkHits.filter(row=>row.actionId==='H')).toEqual([]);
  expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
  writeFileSync('work/cn-team-switch/abi-normal-heavy-empty-marks-proof.json',JSON.stringify(report,null,2)+'\n');
},90000);

it.each([
  {label:'with-water',noE:false,selected:850,count:2,leaf:107003413,children:[107003413,899]},
  {label:'empty',noE:true,selected:null,count:0,leaf:107003125,children:[107003125]},
])('binds the real fourth-chord heavy parameter inside the Abi $label mark branch',async({label,noE,selected,count,leaf,children})=>{
  const play=async(grade,sourceData)=>assertReady(await run({grade,noE,sourceData})),
    actual=await play(4),parentSkillId=raw.sourceTables.skill.find(s=>s.id===10700310).parentSkill,
    level=actual.planningAdapter.skillConfiguration.levels[parentSkillId],
    neutral=structuredClone(raw),skill=neutral.bundle.skills.find(s=>s.skillId===10700310),
    binding=skill.effectiveDamageLevels.find(e=>e.effectiveLevel===level).bindings.find(b=>b.elementId===leaf);
  // The ordinary child is sent through target damage binding after pack selection.
  expect(binding.overrideRows.some(r=>r.valueParam.split('|').includes('19#1000'))).toBe(true);
  expect(binding.formulaParameters[18]).toBe(1000);binding.formulaParameters[18]=0;
  const control=await play(4,neutral),below=await play(3),
    hp=(r,p)=>heavyHits(r).find(d=>d.hitKey.startsWith(`${p.id}:inject:0:damage:`)),
    directOrdinals=new Set(raw.programs.programs.find(p=>p.controlId===10700310&&p.formIndex===2).instructions
      .filter(i=>i.targetElements?.some(t=>t.elementId===leaf)).map(i=>i.ordinal)),
    facts=[actual,control,below].map(r=>{
      const list=packs(r);expect(list).toHaveLength(1);
      const packHit=hp(r,list[0]),affected=heavyHits(r).filter(d=>d.hitKey===packHit?.hitKey||
        directOrdinals.has(Number(/^H:frame:\d+:instruction:(\d+):damage:\d+$/.exec(d.hitKey)?.[1])));
      return {life:r.mainSkillLifecycles.find(e=>e.actionId==='H'),configuredLevel:r.actions.find(e=>e.id==='H').skillLevel,
        level:r.planningAdapter.skillConfiguration.levels[parentSkillId],
        pack:list[0],hp:packHit,affected,bursts:r.effects.commonMarkHits.filter(e=>e.actionId==='H')};
    });
  if(process.env.PROMILIA_CAPTURE_ABI_CHORD_HEAVY==='1')writeFileSync(`work/cn-team-switch/abi-chord4-pack-${label}-proof.json`,
    JSON.stringify({leaf,parentSkillId,variants:facts},null,2)+'\n');
  for(const f of facts){
    expect(f.level).toBe(level);
    expect(f.life).toMatchObject({controlId:10700310,formIndex:2});
    expect(f.pack).toMatchObject({selectedElementId:selected,consumedCount:count,injectedElementIds:children});
    expect(f.hp?.delta).toBeGreaterThan(0);
  }
  const [a,z,l]=facts;
  expect(a.hp.hitKey).toBe(z.hp.hitKey);expect(a.hp.delta).toBeGreaterThan(z.hp.delta);
  expect(z.hp.delta).toBe(l.hp.delta);
  const affectedKeys=new Set(a.affected.map(d=>d.hitKey));
  expect(affectedKeys.size).toBe(1+directOrdinals.size);
  expect(z.affected.map(d=>d.hitKey)).toEqual([...affectedKeys]);
  expect(a.affected.every((d,i)=>d.delta>z.affected[i].delta)).toBe(true);
  expect(z.affected.map(d=>d.delta)).toEqual(l.affected.map(d=>d.delta));
  const other=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!affectedKeys.has(d.hitKey));
  expect(other(actual)).toEqual(other(control));
  expect(a.bursts).toEqual(z.bursts);
  expect(a.bursts.some(e=>e.kind==='consumed'&&e.enemyHpDamage>0)).toBe(count>0);
},120000);

it('retains the real entry-heavy variant and its grade-five shared cooldown effects in the current clock',async()=>{
  const report=assertReady(await run({entry:true,grade:6}));
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').formIndex).toBe(4);
  expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
  expect(packs(report)).toContainEqual(expect.objectContaining({selectedElementId:850,consumedCount:2}));
  const shared=report.effects.cooldownModifications.filter(row=>row.elementId===107003406);
  expect(new Set(shared.map(row=>row.actorId))).toEqual(new Set(['actor-107003','actor-101003']));
  const gains=chordPartyCopies(report,'H',['actor-107003','actor-101003']);
  expect(gains.every(e=>e.timeMs===report.mainSkillLifecycles.find(l=>l.actionId==='H').startedAtMs)).toBe(true);
  expect(report.passiveStartup.some(row=>row.skillId===10700362||row.controlId===10700362)).toBe(false);
  writeFileSync('work/cn-team-switch/abi-normal-heavy-current-entry-proof.json',JSON.stringify(report,null,2)+'\n');
},120000);

it('keeps the genuine two missed A2 hits when heavy is inserted too early in its legal bridge',async()=>{
  const report=assertReady(await run({count:2,early:true}));
  expect(report.actionCompletions.find(row=>row.actionId==='A2')).toMatchObject({status:'damage-interrupted',expectedHitCount:6,observedHitCount:4});
  expect(report.actionCompletions.find(row=>row.actionId==='A2').missingHitKeys).toHaveLength(2);
},90000);

it.each([0,6])('releases third heavy into the actual no-damage finish at chord %i without replaying its start',async grade=>{
  const report=assertReady(await run({duration:500,grade,party:grade===6}));
  expect(report.mainSkillLifecycles.filter(row=>row.controlId===10700310).map(row=>row.formIndex)).toEqual([2,3]);
  expect(report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',inputTimeMs:7580,targetSkillIndex:3,status:'source-release-resolved'}));
  expect(heavyHits(report)).toHaveLength(1);expect(packs(report)).toEqual([]);
  if(grade===6)expect(chordPartyCopies(report,'H',['actor-107003','actor-107002']).map(e=>e.timeMs)).toEqual([7080,7080]);
  else expect(chordHeavyGrants(report)).toEqual([]);
  expect(report.actionCompletions.every(row=>row.missingHitKeys?.length===0)).toBe(true);
},90000);

it('retains the authored camera admission rule instead of pretending an early default-camera switch was accepted',async()=>{
  const result=await run({switched:true});expect(result.ok).toBe(false);expect(result.error).toContain('blocked by its executed source skill timeline');
},90000);

it('keeps the third heavy on the old owner after an admitted switch and allows the new foreground to attack',async()=>{
  const report=assertReady(await run({camera:false,switched:true,after:107002}));
  expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'leave',accepted:true,timeMs:8080}));
  expect(heavyHits(report)).toHaveLength(21);expect(heavyHits(report).filter(row=>row.timeMs>8080).length).toBeGreaterThan(0);
  expect(packs(report)).toContainEqual(expect.objectContaining({selectedElementId:850,consumedCount:2}));
  expect(report.deltas.some(row=>row.actionId==='after'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(report.actionCompletions.find(row=>row.actionId==='H')).toMatchObject({status:'complete-follow-through',missingHitKeys:[]});
  writeFileSync('work/cn-team-switch/abi-normal-heavy-stay-new-foreground-proof.json',JSON.stringify(report,null,2)+'\n');
},90000);

it('does not allow an ordinary new Abi input in the background while its previously admitted heavy stays',async()=>{
  const result=await run({camera:false,switched:true,after:107003});expect(result.ok).toBe(false);expect(result.error).toMatch(/前台|主控|controlling|controlled/);
},90000);

it('replays maximum cultivation and grade-six third heavy through a fresh Worker without enabling P2',async()=>{
  const report=assertReady(await run({grade:6,high:true,replay:true}));
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').formIndex).toBe(2);
  expect(heavyHits(report)).toHaveLength(21);expect(packs(report)[0]).toMatchObject({selectedElementId:850,consumedCount:2});
  expect(report.passiveStartup.some(row=>row.skillId===10700362||row.controlId===10700362)).toBe(false);
  writeFileSync('work/cn-team-switch/abi-normal-heavy-high-replay-proof.json',JSON.stringify(report,null,2)+'\n');
},120000);
