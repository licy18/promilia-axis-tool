import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects'),template=data('cnPlanningSupportedFreeInput');
const pepe=101008,han=101003,starborn=199001;
const sources=new Map([pepe,han,starborn].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,ordinaryCritical:0,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceId,soulessenceGrade)=>({nativeLoadout:1,soulessenceId,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade});
const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const hp=(report,id)=>report.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').map(d=>d.delta);
const shieldRows=report=>report.effects.layers.filter(e=>e.kind==='native-source-player-shield'&&e.elementId===19007805);

async function run({ids,actions,baseline=base,baselinesByCharacter,observationMs=20000},current=effects){
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,teamSlots:ids.map(characterId=>({characterId})),
    observationMs,baseline,baselinesByCharacter,actions}});
  expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);return result.report;
}

it('changes only in-window ground damage and removes the owned property at its actual parent expiry',async()=>{
  const options={ids:[pepe],baseline:{...base,...gear(10248,0)},observationMs:12000,
    actions:[skill('H',pepe,10100810,0),skill('E',pepe,10100812,4000)]};
  const zero=structuredClone(effects);zero.gradeSkills.find(p=>p.skillEntryId===1900940&&p.level===1).overrides[0].valueParam='1#0|7#10000';
  const actual=await run(options),ablated=await run(options,zero);
  expect(hp(actual,'H')).toEqual([70,70,70,211]);expect(hp(ablated,'H')).toEqual([68,68,68,203]);
  expect(hp(actual,'E')).toEqual(hp(ablated,'E'));
  expect(actual.deltas.filter(d=>d.trackKey!=='enemyHpDamage').map(d=>d.delta)).toEqual(ablated.deltas.filter(d=>d.trackKey!=='enemyHpDamage').map(d=>d.delta));
  for(const [grade,value] of [400,500,600,700,800].entries()){
    const report=grade===0?actual:await run({...options,baseline:{...base,...gear(10248,grade)}});
    const life=report.effects.loadoutLifecycle.filter(e=>/19009405|19009402/.test(e.effectId));
    expect(life.map(e=>[e.type,e.timeMs,e.stackAfter])).toEqual([['EFFECT_APPLIED',0,1],['EFFECT_APPLIED',0,1],['EFFECT_EXPIRED',2020,0],['EFFECT_EXPIRED',2020,0]]);
    expect(life[1]).toMatchObject({modifiers:[expect.objectContaining({attributeId:54,valueRaw:value,scaleWithStacks:true})],
      sourceIdentity:{ownedParentEffectId:life[0].effectId,nativeSourceClearFlags:0}});
  }
},90000);

const shieldAxis=(hanGrade,starbornGrade,times)=>{
  const ids=[han,starborn];
  return {ids,actions:times.map((startMs,i)=>createCnPlanningSwitchDraft({catalog,id:`switch${i}`,
    actorCharacterId:ids[i%2],targetCharacterId:ids[(i+1)%2],startMs})),
    baselinesByCharacter:{[han]:{...base,characterLevel:1,talentRank:1,...gear(10216,hanGrade)},
      [starborn]:{...base,characterLevel:100,talentRank:12,...(starbornGrade==null?{}:gear(10216,starbornGrade))}}};
};

it('uses the actual shield recipient and all five selected ratios on the original Player route',async()=>{
  const ratios=[650,813,975,1138,1300],expected=[35,44,52,61,70];
  for(const [grade,amount] of expected.entries()){
    const report=await run(shieldAxis(grade,null,[1000]));
    const rows=shieldRows(report);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({operation:'grant',actorId:`actor-${han}`,sourceActorId:`actor-${han}`,targetActorId:`actor-${han}`,amount,
      levelBinding:{effectiveLevel:grade+1},lifetime:{value:-1}});
    const hp=report.cultivationAttributes.find(a=>a.actorId===`actor-${han}`).attributes.find(a=>a.id===5).effectiveValue;
    expect(rows[0].capacity.value).toBeCloseTo(hp*ratios[grade]/10000,3);
    const received=report.actorShields[`actor-${starborn}`].finalState.filter(s=>s.remaining>0);
    expect(received).toMatchObject([{remaining:amount,sourceIdentity:{nativeExecutorKind:'player',elementId:19007805}}]);
  }
},90000);

it('adds to the same shield, preserves the original owner cap, and only transfers when star-carry is on cooldown',async()=>{
  const r=await run(shieldAxis(4,0,[1000,5000,9000]));
  const [grant,add]=shieldRows(r);expect(shieldRows(r)).toHaveLength(2);
  expect(add).toMatchObject({operation:'overlie',instanceId:grant.instanceId,actorId:`actor-${starborn}`,sourceActorId:`actor-${han}`,
    targetActorId:`actor-${starborn}`,timeMs:5000,maximum:541,amount:541,addedAmount:471,levelBinding:{effectiveLevel:5}});
  expect(add.requestedAddition).toBeGreaterThan(add.addedAmount);
  const outgoing=r.actorShields[`actor-${starborn}`].history;
  const registered=outgoing.find(e=>e.operation==='grant'),update=outgoing.find(e=>e.operation==='overlie');
  expect(update).toMatchObject({shieldId:registered.shieldId,maximum:541});
  expect(r.teamSwitches.releases.some(e=>e.timeMs===9000&&e.reason==='star-carry-cooldown')).toBe(true);
  const transfers=r.effects.layers.filter(e=>e.kind==='native-source-player-shield-transfer'&&e.elementId===19007805);
  expect(transfers.map(e=>[e.timeMs,e.targetActorId,e.amount])).toEqual([[1000,`actor-${starborn}`,70],[5000,`actor-${han}`,541],[9000,`actor-${starborn}`,541]]);
  expect(r.actorShields[`actor-${starborn}`].finalState.filter(s=>s.remaining>0).map(s=>s.remaining)).toEqual([541]);
},90000);
