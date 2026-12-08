import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const source=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
async function run({percent=44,passive=true,switched=false,grade=0,level=1,high=false,fullAlly=false,withoutTeamTag=false}={}){
  const raw=source(112002);
  if(withoutTeamTag){
    const f=raw.objects.find(row=>row.data.fields.elementConfigId===112002126).data.fields;
    f.types=f.types.filter(tag=>tag!==1001);
  }
  const sources=new Map([[112002,raw],[101008,source(101008)],[101010,source(101010)]]);
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),loadCharacterSource:id=>sources.get(id)});
  const cultivation=high?JSON.parse(readFileSync('src/data/cnCharacterCultivationCatalog.json','utf8')):null;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:passive?1:0,initialEnergy:100,actorInitialHpPercent:percent,skillLevel:level,
    ...(high?{characterLevel:100,talentRank:12,talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===112002&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
  const result=await runtime({id:'aeniss-heal',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:24000,
    teamSlots:(high?[112002]:[112002,101008,101010]).map(characterId=>({characterId})),baseline,
    baselinesByCharacter:{101008:{...baseline,firstPassiveStartup:0,initialEnergy:0},
      101010:{...baseline,actorInitialHpPercent:fullAlly?100:percent,firstPassiveStartup:0,initialEnergy:0}},
    actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:112002,skillId:11200213,startMs:0}),
      ...(switched?[createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:101008,startMs:5000})]:[])]}});
  expect(result.ok,result.error).toBe(true);return result.report;
}
const heals=report=>report.effects.actorHealing.filter(row=>row.elementId===112002041&&row.timeTrigger?.elementId===112002125);
const healReceipts=report=>report.effects.layers.filter(row=>row.elementId===112002041&&row.kind==='native-after-heal-event');

it('settles the actual periodic source MaxHP healing on the three Hero copies',async()=>{
  const report=await run(),rows=heals(report);
  writeFileSync('work/cn-team-switch/aeniss-heal-low-proof.json',JSON.stringify(report,null,2)+'\n');
  expect(rows).toHaveLength(30);expect(rows.every(row=>row.sourceActorId==='actor-112002'&&row.generated===43&&row.appliedHealing===43)).toBe(true);
  for(const time of new Set(rows.map(row=>row.timeMs)))
    expect(rows.filter(row=>row.timeMs===time).map(row=>row.actorId)).toEqual(['actor-112002','actor-101008','actor-101010']);
  const own=rows.filter(row=>row.actorId==='actor-112002');
  expect(own[0].beforeHp).toBe(943);expect(own.at(-1).afterHp).toBe(1373);
  expect(new Set(rows.map(row=>row.maxHp)).size).toBe(3);
  const player=report.effects.layers.filter(row=>row.kind==='native-player-heal-execution'&&row.elementId===112002041);
  expect(player).toHaveLength(10);
  for(const parent of player){
    expect(parent.appliedHealing).toBe(0);
    expect(healReceipts(report).filter(row=>row.teamBuff?.id===parent.teamBuff.id).map(row=>row.targetEntityId))
      .toEqual([parent.targetEntityId,'actor-112002','actor-101008','actor-101010']);
  }
  expect(report.effects.layers.filter(row=>row.elementId===112002126&&row.kind==='native-owned-buff-remove').map(row=>row.targetEntityId))
    .toEqual(['actor-112002']);
  expect(report.effects.layers.filter(row=>row.kind==='native-owner-receive-damage-trigger')).toEqual([]);
  expect(report.effects.layers.filter(row=>row.elementId===112002125&&row.kind==='native-trigger-handler-unimplemented')).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},90000);

it('records thirty capped executions at full HP without changing HP or fabricating a changed-HP event',async()=>{
  const report=await run({percent:100}),rows=heals(report);expect(rows).toHaveLength(30);
  expect(rows.every(row=>row.appliedHealing===0&&row.overHeal===43&&row.beforeHp===row.afterHp)).toBe(true);
  expect(report.effects.layers.filter(row=>row.kind==='native-owner-receive-damage-trigger')).toEqual([]);
},90000);

it('keeps the caster after switching, caps each teammate independently and loses copies when only the tag is removed',async()=>{
  const report=await run({switched:true,fullAlly:true}),control=await run({switched:true,fullAlly:true,withoutTeamTag:true}),rows=heals(report);
  expect(rows).toHaveLength(30);
  expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'leave',accepted:true,targetActorId:'actor-101008'}));
  expect(rows.every(row=>row.sourceActorId==='actor-112002'&&row.generated===43)).toBe(true);
  const capped=rows.filter(row=>row.actorId==='actor-101010'),pepe=rows.filter(row=>row.actorId==='actor-101008');
  expect(capped.map(row=>row.overHeal)).toEqual(Array(10).fill(43));
  expect(capped.every(row=>row.appliedHealing===0&&row.beforeHp===row.maxHp)).toBe(true);
  expect(pepe.map(row=>row.appliedHealing)).toEqual(Array(10).fill(43));
  expect(pepe.some(row=>row.timeMs>5000)).toBe(true);
  const ownHp=r=>heals(r).filter(row=>row.actorId==='actor-112002').map(row=>[row.timeMs,row.beforeHp,row.afterHp]);
  expect(heals(control)).toHaveLength(10);expect(ownHp(control)).toEqual(ownHp(report));
  expect(healReceipts(control).some(row=>row.healingReceiverKind==='player')).toBe(false);
  // Additional HP rows shift the report's global row ordinal, while the
  // native hit keys, time, source and values of all other packets must match.
  const nonHealingDeltas=r=>r.deltas.filter(e=>e.trackKey!=='actorHpDamage').map(({id,...e})=>e);
  expect(nonHealingDeltas(report)).toEqual(nonHealingDeltas(control));
  expect(report.effects.ownSpRecovery.filter(row=>row.timeTrigger?.elementId===112002107)).toHaveLength(30);
  writeFileSync('work/cn-team-switch/aeniss-heal-switch-proof.json',JSON.stringify(report,null,2)+'\n');
  writeFileSync('work/cn-team-switch/tagged-heal-switch-isolated-proof.json',JSON.stringify({actual:rows,untagged:heals(control),
    switches:report.teamSwitches.requests,actualReceipts:healReceipts(report),totals:report.totals,untaggedTotals:control.totals},null,2)+'\n');
},90000);

it('does not apply the first passive without its startup input',async()=>{
  const report=await run({passive:false}),rows=heals(report);expect(rows).toHaveLength(30);expect(rows.every(row=>row.generated===43&&row.receivedHealingForceRaw==null)).toBe(true);
  expect(report.playerReceiveListeners).toEqual([]);
},90000);

it('binds high cultivation and the actual Q skill-level bonuses to the periodic heal',async()=>{
  // Current full talent nodes add ten levels; base 2 reaches the authored
  // maximum 12. Base 10 plus those nodes is correctly rejected by the core.
  const report=await run({grade:6,level:2,high:true,percent:100}),rows=heals(report);
  expect(rows).toHaveLength(10);expect(rows.every(row=>row.maxHp>2145&&row.generated>43&&row.appliedHealing===0&&row.overHeal===row.generated)).toBe(true);
  expect(rows.every(row=>row.levelBinding.skillId===11200213&&row.levelBinding.effectiveLevel===12)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/aeniss-heal-high-proof.json',JSON.stringify(report,null,2)+'\n');
},90000);

it('refreshes the actual grade-four heavy bonus on each heal without stacking a zero-limit Overlying property',()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:4,firstPassiveStartup:1,initialEnergy:100};
  const options={planning,baseline,teamSlots:[{characterId:112002}],observationMs:60000,
    actions:[createCnPlanningActionDraft({catalog,id:'Q-grade4',characterId:112002,skillId:11200213,startMs:0}),
      createCnPlanningActionDraft({catalog,id:'late-heavy',characterId:112002,skillId:11200210,startMs:30000})]};
  const simulate=raw=>{const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,raw));
    return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
  const result=simulate(source(112002)),report=createCnResultReport(result),rows=heals(report);
  expect(rows).toHaveLength(10);
  const changes=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411);
  const player=healReceipts(report).filter(row=>row.healingReceiverKind==='player');
  expect(player.map(row=>row.timeMs)).toEqual(rows.map(row=>row.timeMs));
  expect(changes.map(row=>[row.timeMs,row.causedByHitKey])).toEqual(player.map(row=>[row.timeMs,row.hitKey]));
  expect(changes.every(row=>row.valueRaw===1000)).toBe(true);
  const active=timeMs=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:'actor-112002',calculatorOnly:true})
    .filter(effect=>effect.effectId.includes('ast_112002411.asset'));
  for(const timeMs of [22000,30000,rows.at(-1).timeMs+23980]){
    const effects=active(timeMs);expect(effects).toHaveLength(1);expect(effects[0].stacks).toBe(1);
    expect(effects[0].modifiers).toContainEqual(expect.objectContaining({attributeId:21,valueRaw:1000,propertyTags:[301]}));
  }
  expect(active(rows.at(-1).timeMs+24020)).toEqual([]);
  const neutral=source(112002);
  for(const node of [...neutral.objects,...neutral.gradeSource.objects].filter(node=>node.data.fields.elementConfigId===112002411)){
    node.data.fields.functionParams[0]=0;node.data.fields.formulaParams.fields.formulaParamValues[0]=0;}
  const control=createCnResultReport(simulate(neutral));
  expect(report.pendingDamageActions).toEqual([]);expect(control.pendingDamageActions).toEqual([]);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(control.totals.enemyHpDamage);
  writeFileSync('work/cn-team-switch/aeniss-heal-grade4-refresh-proof.json',JSON.stringify({report,neutralTotals:control.totals,activeAfterAllHeals:active(22000)},null,2)+'\n');
},90000);
