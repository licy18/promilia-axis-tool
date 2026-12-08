import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;

const lanId=101014,luluId=108002,pepeId=101008,party=[lanId,luluId,pepeId];
const cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
const sharedCritAxis=[cast('crit-lan-E',lanId,10101412,0),swap('crit-to-lulu',lanId,luluId,6000),
 cast('crit-lulu-Q',luluId,10800213,10000),swap('crit-to-pepe',luluId,pepeId,15700),
 cast('pepe-e',pepeId,10100812,19500),cast('pepe-expired',pepeId,10100801,35000)];
async function runLuluSharedCrit({zero=false,ice=true}={}){
 const lulu=zero?{...source,sourceTables:{...source.sourceTables,
   skillsub_ele_value:source.sourceTables.skillsub_ele_value.map(row=>row.id===6783?{...row,valueParam:'1#0|7#10000'}:row)}}:source;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100,
  maxHp:1000000,targetToughness:100000,targetDefense:1000};
 const members=new Map([[lanId,lan],[luluId,lulu],[pepeId,pepe]]);
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>members.get(id)});
 const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,baseline,observationMs:60000,
   teamSlots:party.map(characterId=>({characterId})),baselinesByCharacter:{
     [lanId]:{...baseline,grade:4},[luluId]:{...baseline,grade:4},[pepeId]:{...baseline,firstPassiveStartup:0,ordinaryCritical:1,ordinaryCriticalSeed:5}},
   ...(ice?{}:{initialActorId:`actor-${luluId}`}),actions:ice?sharedCritAxis:sharedCritAxis.slice(2)}});
 expect(result.ok,result.error).toBe(true);return result.report;
}
const luluCritRows=r=>r.effects.layers.filter(e=>[108002270,108002012].includes(e.elementId));
const luluCritPacks=r=>r.effects.consumePacks.filter(e=>[108002267,108002268].includes(e.elementId)&&e.actionId==='crit-lulu-Q');
function captureLuluSharedCrit(r,name){
 if(!process.env.PROMILIA_CAPTURE_LULU_SHARED_CRIT)return;
 writeFileSync(`work/cn-team-switch/lulu-ice-shared-crit-${name}.json`,JSON.stringify({
   rows:luluCritRows(r),packs:luluCritPacks(r),ice:r.effects.commonMarks.filter(e=>e.element==='ice'),switches:r.teamSwitches.requests,
   critical:r.ordinaryCriticalHits.filter(e=>['pepe-e','pepe-expired'].includes(e.actionId)).map(e=>({...e,
     hp:r.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===e.hitKey)?.delta})),
   unhandled:r.unhandled.actionEffects,pending:r.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
}
it('shares the actual Luluka ice-check Q parent and its owned level-three crit leaf with the party',async()=>{
 const r=await runLuluSharedCrit(),z=await runLuluSharedCrit({zero:true});
 captureLuluSharedCrit(r,'actual');captureLuluSharedCrit(z,'zero');
 for(const x of [r,z])expect(x.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests.map(e=>e.accepted)).toEqual([true,true]);
 expect(luluCritPacks(r).map(e=>[e.elementId,e.selectedElementId,e.consumedCount])).toEqual([[108002267,350,0],[108002268,350,1]]);
 expect(luluCritPacks(r)).toEqual(luluCritPacks(z));
 const properties=luluCritRows(r).filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===108002012&&e.applied);
 const targets=party.map(id=>`actor-${id}`),player='cn-source-player:actor-101014';
 expect(properties.map(e=>e.targetEntityId)).toEqual(targets);
 expect(properties.every(e=>e.actorId===`actor-${luluId}`&&e.valueRaw===1200&&e.parentElementId===108002270&&
   e.levelBinding?.effectiveLevel===3&&e.levelBinding.overrideRowIds.includes(6783)&&e.teamBuff?.copiedToHero)).toBe(true);
 expect(luluCritRows(r).filter(e=>e.kind==='native-team-buff-application').map(e=>e.targetEntityId)).toEqual([player,...targets]);
 for(const kind of ['native-element-expiry','native-owned-property-remove'])
   expect(luluCritRows(r).filter(e=>e.kind===kind).map(e=>[e.timeMs,e.targetEntityId]).sort())
     .toEqual([player,...targets].map(id=>[30040,id]).sort());
 const hit=x=>x.ordinaryCriticalHits.find(e=>e.actionId==='pepe-e'&&e.randomRaw===787);
 expect(hit(r)).toMatchObject({chanceRaw:1700,critical:true});expect(hit(z)).toMatchObject({chanceRaw:500,critical:false});
 expect(hit(r).hitKey).toBe(hit(z).hitKey);
 const hp=x=>x.deltas.find(e=>e.hitKey===hit(x).hitKey&&e.trackKey==='enemyHpDamage')?.delta;
 expect(hp(r)).toBeGreaterThan(hp(z));
 expect(r.ordinaryCriticalHits.filter(e=>e.actionId==='pepe-expired'))
   .toEqual(z.ordinaryCriticalHits.filter(e=>e.actionId==='pepe-expired'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
},140000);

it('keeps the same Luluka Q parent absent when neither ice nor water has arrived before the check',async()=>{
 const r=await runLuluSharedCrit({ice:false});captureLuluSharedCrit(r,'no-marks');
 expect(r.pendingDamageActions).toEqual([]);
 expect(luluCritPacks(r).map(e=>[e.elementId,e.selectedElementId,e.consumedCount])).toEqual([[108002267,null,0],[108002268,null,0]]);
 expect(luluCritRows(r).filter(e=>e.applied)).toEqual([]);
 expect(r.effects.commonMarks).toContainEqual(expect.objectContaining({actionId:'crit-lulu-Q',element:'ice',kind:'gain',timeMs:13320}));
},90000);

it.each([0,1,2,3,4,5,6])('routes real Luluka Q through the shared player mark queue, grade %i',async grade=>{
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade,initialEnergy:100};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===108002?source:pepe});
 const options={planning,teamSlots:[{characterId:108002},{characterId:101008}],baseline,
  baselinesByCharacter:{108002:baseline,101008:{...baseline,grade:0,firstPassiveStartup:0}},
  actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:108002,skillId:10800213,startMs:0})]};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const report=result.report;expect(parseCnHeadlessReport(report)===report).toBe(true);
 writeFileSync(`work/cn-team-switch/luluka-player-ice-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
 expect(report.unhandled.actionEffects.some(row=>row.sourceKey==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_350.asset|0')).toBe(false);
 expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-common-mark-acquisition',elementId:350,actorId:'actor-108002',actionId:'Q',receiverPolicy:'source-player-common-stack-reference'}));
 const gains=report.effects.commonMarks.filter(row=>row.element==='ice'&&row.kind==='gain');
 expect(gains).toEqual([expect.objectContaining({timeMs:3320,amount:1,before:0,after:1,storageScope:'team'})]);
 expect(report.effects.consumePacks.filter(row=>row.actionId==='Q').every(row=>row.consumedCount===0&&row.timeMs<gains[0].timeMs)).toBe(true);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('keeps the one player stack after switching, benefits the real teammate and loses that benefit after native decay',async()=>{
 const neutral=structuredClone(source);
 for(const program of neutral.programs.programs.filter(p=>p.controlId===10800213))for(const instruction of program.instructions){
  if(!instruction.ownElements?.some(ref=>ref.elementId===350))continue;
  instruction.ownElements=instruction.ownElements.filter(ref=>ref.elementId!==350);
  instruction.fields.elementDataList=instruction.fields.elementDataList.filter(ref=>!ref.assetPath?.endsWith('ast_350.asset'));
 }
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100,targetDefense:10000,
  characterLevel:100,talentRank:12};
 const actions=[createCnPlanningActionDraft({catalog,id:'Q',characterId:108002,skillId:10800213,startMs:0}),
  createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:108002,targetCharacterId:101008,startMs:8000}),
  ...[[10000,'H-holding'],[50000,'H-expired']].map(([startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:101008,skillId:10100810,startMs}))];
 const run=async data=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===108002?data:pepe});
  const options={planning,actions,teamSlots:[{characterId:108002},{characterId:101008}],baseline,observationMs:60000,
   baselinesByCharacter:{108002:baseline,101008:baseline}};
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);return result.report;
 };
 const actual=await run(source),control=await run(neutral);
 const hp=(report,id)=>{const ids=new Set(report.triggeredSkillGroups.find(g=>g.actionId===id)?.sourceActionIds??[id]);
  return report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&ids.has(d.actionId)).reduce((sum,d)=>sum+d.delta,0);};
 expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-pepe',accepted:true}));
 expect(actual.effects.commonMarks.filter(e=>e.element==='ice'&&e.kind==='gain')).toEqual([
  expect.objectContaining({actionId:'Q',actorId:'actor-108002',timeMs:3320,before:0,after:1,storageScope:'team'})]);
 expect(control.effects.commonMarks.some(e=>e.element==='ice'&&e.kind==='gain')).toBe(false);
 expect(hp(actual,'H-holding')).toBeGreaterThan(hp(control,'H-holding'));
 expect(hp(actual,'H-expired')).toBe(hp(control,'H-expired'));
 expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);
 expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);expect(actual.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/luluka-player-ice-team-cause.json',JSON.stringify({actions,
  actualTotals:actual.totals,controlTotals:control.totals,holdingHp:[hp(actual,'H-holding'),hp(control,'H-holding')],
  expiredHp:[hp(actual,'H-expired'),hp(control,'H-expired')],ice:actual.effects.commonMarks.filter(e=>e.element==='ice'),
  switches:actual.teamSwitches.requests,wholeCharacterAccepted:false},null,2)+'\n');
},120000);

it('settles Lan fourth-chord ice in Luluka’s real Q and applies the fifth-chord summon panel after switching',async()=>{
 const lanId=101014,luluId=108002,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,maxHp:100000000,targetToughness:100000},
  actions=[
   createCnPlanningActionDraft({catalog,id:'Lan-E',characterId:lanId,skillId:10101412,startMs:0}),
   createCnPlanningSwitchDraft({catalog,id:'to-Lulu',actorCharacterId:lanId,targetCharacterId:luluId,startMs:6000}),
   createCnPlanningActionDraft({catalog,id:'Lulu-Q',characterId:luluId,skillId:10800213,startMs:10000}),
   createCnPlanningSwitchDraft({catalog,id:'to-Lan',actorCharacterId:luluId,targetCharacterId:lanId,startMs:15700}),
  ],run=async(lanGrade,luluGrade)=>{
    const options={planning,actions,observationMs:60000,teamSlots:[{characterId:lanId},{characterId:luluId}],baseline,
      baselinesByCharacter:{[lanId]:{...baseline,grade:lanGrade},[luluId]:{...baseline,grade:luluGrade}}};
    const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===lanId?lan:source});
    const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(timeline.ok,timeline.error).toBe(true);
    const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
    const {report}=result,enemy=report.summonedEnemies.find(row=>row.unitId===310283),
      earlyGains=report.effects.commonMarks.filter(row=>row.element==='ice'&&row.kind==='gain'&&row.actionId==='Lan-E'&&row.timeMs<=200),
      consumes=report.effects.consumePacks.filter(row=>row.actionId==='Lulu-Q'&&row.selectedElementId===350),
      iceHits=report.effects.commonMarkHits.filter(row=>row.actorId==='actor-108002'&&row.element==='ice'),
      iceSpend=report.effects.commonMarks.filter(row=>row.element==='ice'&&row.kind==='consume'&&row.actionId==='Lulu-Q'),
      iceLedger=report.effects.commonMarks.filter(row=>row.element==='ice'&&row.timeMs<=13350),
      coffinCasts=report.effects.layers.filter(row=>row.kind==='native-coffin-cast-request'&&row.skillId===48014105),
      inherits=enemy?.state.attributeSnapshot.journal.find(row=>row.id===5),
      damage=enemy?.casts.flatMap(cast=>cast.directDamage?.settledHits??[]),requests=report.teamSwitches.requests;
    if(process.env.PROMILIA_CAPTURE_LAN_LULUKA_CHORDS==='1')
      writeFileSync(`work/cn-team-switch/lan${lanGrade}-lulu${luluGrade}-team-chord-proof.json`,JSON.stringify({
        earlyGains,consumes,iceHits,iceSpend,iceLedger,coffinCasts,inherits,requests,pending:report.pendingDamageActions,
        summon:enemy?{owner:enemy.state.instance.ownerActorId,instanceId:enemy.instanceId,
          born:enemy.bornAtMs,state:enemy.state.instance,damageCount:damage.length,
          damageAfterReturn:damage.filter(hit=>hit.timeMs>15700).slice(0,2)}:null,
        diagnosticCounts:Object.fromEntries(Object.entries(report.unhandled).map(([key,rows])=>[key,rows.length])),
      },null,2)+'\n');
    expect(requests.every(row=>row.accepted)).toBe(true);
    expect(report.pendingDamageActions).toEqual([]);
    expect(enemy).toMatchObject({actorId:'actor-108002',sourceSkillId:10800213,referenceDamageIntegrated:true});
    expect(enemy.state.instance.ownerActorId).toBe('actor-108002');
    expect(damage.some(hit=>hit.timeMs>15700)).toBe(true);
    return {earlyGains,consumes,iceHits,iceSpend,iceLedger,coffinCasts,inherits};
  };
 const below=await run(3,4),provided=await run(4,4),higher=await run(4,5);
 expect(below.earlyGains.map(row=>[row.timeMs,row.amount,row.before,row.after,row.storageScope])).toEqual([[100,1,0,1,'team']]);
 expect(below.iceSpend.map(row=>[row.before,row.after])).toEqual([[1,0]]);
 expect(below.iceLedger.filter(row=>row.kind==='gain'&&row.timeMs>100&&row.timeMs<13220)).toEqual([]);
 for(const variant of [provided,higher]){
   expect(variant.earlyGains.map(row=>[row.timeMs,row.amount,row.before,row.after,row.storageScope]))
     .toEqual([[100,1,0,1,'team'],[100,1,1,2,'team']]);
   expect(variant.consumes.filter(row=>row.consumedCount>0).map(row=>[row.timeMs,row.consumedCount])).toEqual([[13220,1]]);
   const fromCoffin=variant.iceLedger.filter(row=>row.kind==='gain'&&row.timeMs>100&&row.timeMs<13220);
   expect(fromCoffin).toEqual([expect.objectContaining({timeMs:9740,actorId:'actor-101014',before:2,after:3,storageScope:'team'})]);
   expect(variant.coffinCasts.some(cast=>fromCoffin[0].id.startsWith(cast.id+':instruction:')&&cast.timeMs<9740)).toBe(true);
   expect(variant.iceSpend.map(row=>[row.before,row.after])).toEqual([[3,2]]);
   expect(variant.iceLedger).toContainEqual(expect.objectContaining({actionId:'Lulu-Q',kind:'gain',timeMs:13320,before:2,after:3}));
   expect(variant.iceHits.some(row=>row.timeMs===13220&&row.enemyHpDamage>0)).toBe(true);
 }
 expect(below.inherits).toMatchObject({operation:'inheritance-overwrite',multiplierRawQ16:'131072'});
 expect(provided.inherits).toMatchObject({operation:'inheritance-overwrite',multiplierRawQ16:'131072'});
 expect(higher.inherits).toMatchObject({operation:'inheritance-overwrite',multiplierRawQ16:'262144'});
 expect(provided.inherits.value).toBe(provided.inherits.ownerValue*2);
 expect(higher.inherits.value).toBe(higher.inherits.ownerValue*4);
},150000);
