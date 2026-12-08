import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput'),effects=data('cnPlanningLoadoutEffects');
const kat=108005,han=101003,miti=108003,ruby=103002,star=199001;
const sources=new Map([kat,han,miti,ruby,star].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,ordinaryCritical:0,initialEnergy:100,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceId,soulessenceGrade=4)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const life=(r,entry)=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===entry);
const applied=(r,entry)=>life(r,entry).filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
const sourceReceipts=(r,eventType)=>r.effects.layers.filter(e=>e.kind==='native-hero-acquisition-event'&&e.eventType===eventType);
const procs=(r,entry)=>r.effects.equipment.filter(e=>e.skillEntryId===entry&&e.nativeAcquisition);
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
const percentRaw=value=>Math.fround(Math.fround(value/10000)*10000);

async function run({team,actions,baselinesByCharacter,observationMs=34000,zeroEntry}){
  const current=zeroEntry?structuredClone(effects):effects;
  if(zeroEntry)for(const p of current.gradeSkills.filter(p=>p.skillEntryId===zeroEntry))for(const o of p.overrides)
    o.valueParam=o.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs,
    baseline:team.length===1?baselinesByCharacter[team[0]]:base,teamSlots:team.map(characterId=>({characterId})),baselinesByCharacter,actions}});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.pendingDamageActions).toEqual([]);
  return result.report;
}

it('applies the wearer bonus from an actual shield grant before the physical shield commit',async()=>{
  const options={team:[kat],actions:[skill('KQ',kat,13,0),skill('KE',kat,12,6000)],
    baselinesByCharacter:{[kat]:gear(10170)}};
  const actual=await run(options),zero=await run({...options,zeroEntry:1900740});
  const first=sourceReceipts(actual,40).find(e=>e.elementId===108005160);
  expect(first).toMatchObject({timeMs:0,delivery:'shared-shield-grant',holderActorId:'actor-108005',
    sourceActorId:'actor-108005',holderAlive:true,holderInField:true,holderControlled:true});
  const grant=actual.actorShields['actor-108005'].history.find(e=>e.shieldId===first.shieldInstanceId);
  expect(grant).toMatchObject({operation:'grant',timeMs:first.timeMs});
  expect(compareSourceSequencePaths(first.sourceSequencePath,grant.sourceSequencePath)).toBeLessThan(0);
  const a=applied(actual,1900740)[0];
  expect(a).toMatchObject({timeMs:first.timeMs,targetId:'actor-108005',
    sourceIdentity:{elementConfigId:19007406,overrideRowIds:[200295],nativeDurationMs:20000,nativeAcquisition:{id:first.id}},
    modifiers:[expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:percentRaw(1500)})]});
  expect(hp(actual,'KE')).toBeGreaterThan(hp(zero,'KE'));
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
  expect(actual.actorShields['actor-108005'].history.map(e=>[e.operation,e.timeMs,e.after.map(s=>s.remaining)]))
    .toEqual(zero.actorShields['actor-108005'].history.map(e=>[e.operation,e.timeMs,e.after.map(s=>s.remaining)]));
},90000);

it('triggers only for the equipped recipient on an actual transfer and does not emit a shield acquisition for an overlie',async()=>{
  const options={team:[han,star,kat],actions:[swap('to-star',han,star,1000),swap('to-kat',star,kat,5000),skill('KE',kat,12,9500)],
    baselinesByCharacter:{[han]:gear(10216),[star]:gear(10216,0),[kat]:gear(10170,0)}};
  const r=await run(options),receipts=sourceReceipts(r,40).filter(e=>e.elementId===19007805);
  const shared=r.effects.layers.filter(e=>e.kind==='native-source-player-shield'&&e.elementId===19007805);
  expect(shared.map(e=>[e.operation,e.timeMs])).toEqual([['grant',1000],['overlie',5000]]);
  expect(receipts.map(e=>[e.delivery,e.timeMs,e.holderActorId])).toEqual([
    ['shared-shield-grant',1000,'actor-101003'],['shared-shield-transfer',1000,'actor-199001'],['shared-shield-transfer',5000,'actor-108005']]);
  expect(receipts.at(-1)).toMatchObject({holderInField:true,holderAlive:true,sourceActorId:'actor-101003',switchRequestId:'to-kat'});
  const triggers=procs(r,1900740).filter(e=>e.nativeAcquisition.elementId===19007805);
  expect(triggers).toHaveLength(1);
  expect(triggers[0]).toMatchObject({passed:true,actorId:'actor-108005',timeMs:5000,nativeAcquisition:{id:receipts.at(-1).id}});
  const grants=applied(r,1900740).filter(e=>e.sourceIdentity.nativeAcquisition.elementId===19007805);
  expect(grants.map(e=>e.targetId).sort()).toEqual(['actor-101003','actor-108005','actor-199001']);
  for(const e of grants)expect(e).toMatchObject({timeMs:5000,actorId:'actor-108005',
    sourceIdentity:{overrideRowIds:[200291]},modifiers:[expect.objectContaining({valueRaw:percentRaw(750)})]});
},90000);

it('keeps actual control separate from in-field status and refreshes only the matching mark element effect',async()=>{
  const options={team:[han,miti,ruby],actions:[skill('HE',han,12,0),swap('to-miti',han,miti,5400),skill('MQ',miti,13,7200),
    swap('to-ruby',miti,ruby,14500),skill('RQ',ruby,13,18000)],observationMs:42000,
    baselinesByCharacter:{[han]:base,[miti]:gear(10196),[ruby]:base}};
  const actual=await run(options),zero=await run({...options,zeroEntry:1900790});
  const events=procs(actual,1900790),fire=events.filter(e=>e.nativeAcquisition.elementId===150),thunder=events.filter(e=>e.nativeAcquisition.elementId===250);
  expect(fire.map(e=>[e.timeMs,e.passed])).toEqual([[1060,false],[1180,false],[6360,true]]);
  expect(fire.at(-1).nativeAcquisition).toMatchObject({delivery:'shared-mark-copy',sourceActorId:'actor-101003',
    holderActorId:'actor-108003',holderControlled:true,holderInField:true});
  expect(thunder.map(e=>[e.timeMs,e.passed])).toEqual([[9720,true],[9720,true],[15120,false],[15120,false]]);
  expect(thunder.at(-1).nativeAcquisition).toMatchObject({holderControlled:false,holderInField:true});
  for(const row of thunder.filter(e=>e.passed)){
    const before=sourceReceipts(actual,9).find(e=>e.id===row.nativeAcquisition.id);
    const after=actual.effects.layers.find(e=>e.id===before.id.replace(':before-get:hero:',':after-get:hero:'));
    expect(after).toMatchObject({kind:'native-element-get-event',timeMs:before.timeMs,holderEntityId:'actor-108003',elementId:250});
    expect(compareSourceSequencePaths(before.sourceSequencePath,after.sourceSequencePath)).toBeLessThan(0);
  }
  const received=life(actual,1900790).filter(e=>e.targetId==='actor-103002');
  expect(received.filter(e=>e.timeMs===9720).map(e=>[e.type,e.sourceIdentity.elementConfigId,e.stackAfter]))
    .toEqual([['EFFECT_APPLIED',19007905,1],['EFFECT_REFRESHED',19007905,1]]);
  expect(received.some(e=>e.sourceIdentity.elementConfigId===19007901&&e.type==='EFFECT_APPLIED')).toBe(true);
  expect(received.filter(e=>e.type==='EFFECT_EXPIRED').map(e=>e.sourceIdentity.elementConfigId).sort()).toEqual([19007901,19007905]);
  const properties=applied(actual,1900790).filter(e=>[19007901,19007905].includes(e.sourceIdentity.elementConfigId));
  expect(properties).toHaveLength(9);
  expect(properties.every(e=>e.modifiers[0].valueRaw===percentRaw(200))).toBe(true);
  expect(hp(actual,'HE')).toBe(hp(zero,'HE'));
  expect(hp(actual,'RQ')).toBeGreaterThan(hp(zero,'RQ'));
  expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
},120000);
