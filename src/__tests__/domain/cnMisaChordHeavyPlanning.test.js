import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import sifRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const source=createImmutableRuntimeSource(raw,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,
  d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const sif=createImmutableRuntimeSource(sifRaw,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,
  d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
async function run(grade,heavy=true,{high=false,replay=false,switchAt=null,returnAt=null,ordinary=false}={}){
  const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:107002,skillId,startMs});
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
    ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===107002&&r.rank===12)
      .rankBreakthroughItem.split('|').map(Number)}:{})};
  const actions=[...(ordinary?[]:[action('Q',10700213,0)]),...(heavy?[action('H1',10700210,ordinary?0:3640),action('H2',10700210,ordinary?8020:11660)]:[])];
  if(switchAt!=null){actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:107002,targetCharacterId:107001,startMs:switchAt}),
    {...createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107001,skillId:10700101,startMs:switchAt+3000}),normalInputMode:'tap'});
    if(returnAt!=null)actions.push(createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:107001,targetCharacterId:107002,startMs:returnAt}),
      action('returned-H',10700210,returnAt+3000));}
  const options={planning,teamSlots:[{characterId:107002},...(switchAt!=null?[{characterId:107001}]:[])],observationMs:30000,baseline,actions,
    ...(switchAt!=null?{baselinesByCharacter:{107002:baseline,107001:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100}}}:{})};
  const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107001?sif:source}),runtime=make();
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const r=full.report;expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();
  if(replay){const fresh=make(),saved=JSON.parse(JSON.stringify(options)),p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});
    expect(p.ok,p.error).toBe(true);const result=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(result.ok,result.error).toBe(true);
    expect(result.report).toEqual(r);writeFileSync('work/cn-team-switch/misa-chord-heavy-high-proof.json',JSON.stringify(r,null,2)+'\n');}
  if(switchAt!=null)writeFileSync('work/cn-team-switch/misa-chord-heavy-switch-proof.json',JSON.stringify(r,null,2)+'\n');
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
  expect(r.passiveStartup.some(p=>p.skillId===raw.roster.characters.find(c=>c.characterId===107002).skillSystem[5])).toBe(false);
  records.push({grade,heavy,high,switchAt,returnAt,ordinary,sourceSnapshotId:raw.sourceSnapshotId,mainSkillLifecycles:r.mainSkillLifecycles,skillIndices:r.effects.skillIndices,
    deltas:r.deltas,wind:r.effects.wind,common:r.effects.commonMarks,unhandled:r.unhandled.actionEffects});
  writeFileSync('work/cn-team-switch/misa-chord-heavy-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');
  return r;
}
for(const grade of [0,1,2,3,4,5,6])it(`uses the actual Q current-Hero index at grade${grade} and restores the next heavy`,async()=>{
  const r=await run(grade),lives=r.mainSkillLifecycles.filter(l=>l.controlId===10700210);
  expect(lives.map(l=>l.formIndex)).toEqual([grade>=2?1:0,0]);
  expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
  if(grade>=2){const changes=r.effects.skillIndices.filter(i=>i.skillId===10700210);expect(changes.some(i=>i.index===1)).toBe(true);
    expect(changes.some(i=>i.index===0&&i.timeMs>3640)).toBe(true);}
  expect(r.effects.commonMarks).toEqual(expect.arrayContaining([expect.objectContaining({kind:'gain',element:'wood',amount:1,storageScope:'team',
    actorId:'actor-107002',receiverActorId:'actor-107002',receiverPolicy:'source-direct-own-controlling-hero-reference'})]));
  expect(r.effects.wind).toEqual(expect.arrayContaining([expect.objectContaining({kind:'gain',element:'wind',amount:1,storageScope:'team',
    actorId:'actor-107002',receiverActorId:'actor-107002',receiverPolicy:'source-direct-own-controlling-hero-reference'})]));
},90000);

it('does not unlock an enhanced heavy from grade alone without the Q application',async()=>{
  const r=await run(6,true,{ordinary:true});expect(r.mainSkillLifecycles.filter(l=>l.controlId===10700210).map(l=>l.formIndex)).toEqual([0,0]);
},90000);
it('clears the Q enhancement on source exit and keeps it cleared after returning',async()=>{
  const r=await run(2,false,{switchAt:5000,returnAt:10000});
  expect(r.teamSwitches.requests.filter(s=>s.accepted)).toHaveLength(2);
  expect(r.playerSwitchExits.exits.find(e=>e.actorId==='actor-107002')).toMatchObject({timeMs:5000,leftAtMs:7500,entityLeft:true});
  expect(r.effects.skillIndices).toEqual(expect.arrayContaining([expect.objectContaining({operation:'source-field-exit-dispose',timeMs:7500,skillId:10700210,index:0,applied:true})]));
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='returned-H')).toMatchObject({controlId:10700210,formIndex:0});
  expect(r.mainSkillLifecycles.some(l=>l.actionId==='foreground-A')).toBe(true);
},90000);
it('preserves highest cultivation and the complete report through fresh Worker JSON restore',async()=>{
  const r=await run(6,true,{high:true,replay:true});
  expect(r.mainSkillLifecycles.filter(l=>l.controlId===10700210).map(l=>l.formIndex)).toEqual([1,0]);
  expect(r.deltas.filter(d=>d.actionId==='H1'&&d.trackKey==='enemyHpDamage').every(d=>d.delta>0)).toBe(true);
},90000);
it('binds ordinary and enhanced heavy damage to the actual level-twelve normal skill parent',()=>{
  const rank=cultivation.tables.talent_rank.find(r=>r.heroId===107002&&r.rank===12);
  const options={planning,teamSlots:[{characterId:107002}],observationMs:30000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6,
      characterLevel:100,talentRank:12,skillLevel:2,talentRunes:rank.rankBreakthroughItem.split('|').map(Number)},
    actions:[['Q',10700213,0],['H1',10700210,3640],['H2',10700210,11660]].map(([id,skillId,startMs])=>
      createCnPlanningActionDraft({catalog,id,characterId:107002,skillId,startMs}))};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&['H1','H2'].includes(p.actionId));
  expect(packets.length).toBeGreaterThan(0);expect(input.project.actors[0].nativeOwnedSkills.levels[10700201]).toBe(12);
  expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10700201)).toBe(true);
  writeFileSync('work/cn-team-switch/misa-chord-heavy-level-parent-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    parentSkillId:10700201,parentLevel:12,packets:packets.map(p=>({actionId:p.actionId,hitKey:p.hitKey,identity:p.sourceIdentity})),
    wholeCharacterAccepted:false},null,2)+'\n');
},120000);

it.each([
  {label:'Q-first',skillId:10700213,below:0,grade:1,slot:17,value:1200,leafIds:[107002290]},
  {label:'E-fourth',skillId:10700212,below:3,grade:4,slot:19,value:1000,leafIds:[107002252,107002253]},
])('reads only the actual Misa damage leaves for chord $label',({label,skillId,below,grade,slot,value,leafIds})=>{
  const characterId=107002,actions=[createCnPlanningActionDraft({catalog,id:'cast',characterId,skillId,startMs:0})];
  const simulate=(chord,data=source)=>{
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:chord,
      ordinaryCritical:0,maxHp:10000000,targetToughness:100000,targetDefense:1000};
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,observationMs:22000,
      teamSlots:[{characterId}],baseline},data));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result),
      level=report.actions.find(e=>e.id==='cast').skillLevel,
      adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:result.compilation.input.cnCombatContract}),
      keys=new Map(adapter.packets.filter(p=>p.actionId==='cast'&&p.damage).map(p=>[
        p.hitKey,Number(/\/ast_(\d+)\.asset$/.exec(p.sourceIdentity.asset)?.[1]),
      ])),
      hits=report.deltas.filter(e=>e.actionId==='cast'&&e.trackKey==='enemyHpDamage'&&e.delta>0).map(e=>({...e,elementId:keys.get(e.hitKey)}));
    return {report,level,hits};
  };
  const actual=simulate(grade),low=simulate(below),neutral=structuredClone(raw),
    skill=neutral.bundle.skills.find(e=>e.skillId===skillId),
    bindings=skill.effectiveDamageLevels.find(e=>e.effectiveLevel===actual.level).bindings.filter(e=>leafIds.includes(e.elementId));
  expect(bindings.map(e=>e.elementId).sort()).toEqual(leafIds);
  for(const b of bindings){
    expect(b.overrideRows.some(e=>e.valueParam.split('|').includes(`${slot}#${value}`))).toBe(true);
    expect(b.formulaParameters[slot-1]).toBe(value);b.formulaParameters[slot-1]=0;
  }
  const zero=simulate(grade,neutral),pick=r=>r.hits.filter(e=>leafIds.includes(e.elementId)),
    affected=pick(actual),other=pick(zero),damage=r=>r.map(e=>[e.hitKey,e.timeMs,e.elementId,e.delta]);
  if(process.env.PROMILIA_CAPTURE_MISA_CHORD_DAMAGE==='1')
    writeFileSync(`work/cn-team-switch/misa-${label}-damage-proof.json`,JSON.stringify({skillId,grade,below,slot,value,leafIds,
      variants:[actual,low,zero].map(r=>({level:r.level,hits:r.hits,pending:r.report.pendingDamageActions})),
    },null,2)+'\n');
  for(const r of [actual,low,zero]){
    expect(r.level).toBe(actual.level);
    expect(r.report.pendingDamageActions).toEqual([]);
  }
  expect([...new Set(affected.map(e=>e.elementId))].sort()).toEqual(leafIds);
  expect(affected.map(e=>e.hitKey)).toEqual(other.map(e=>e.hitKey));
  expect(affected.every((e,i)=>e.delta>other[i].delta)).toBe(true);
  expect(damage(other)).toEqual(damage(pick(low)));
  const affectedKeys=new Set(affected.map(e=>e.hitKey)),unchanged=r=>r.report.deltas.filter(e=>e.trackKey!=='enemyHpDamage'||!affectedKeys.has(e.hitKey));
  expect(unchanged(actual)).toEqual(unchanged(zero));
},90000);
