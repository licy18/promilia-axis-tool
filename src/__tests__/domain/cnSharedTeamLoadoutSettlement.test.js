import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const data=name=>read(`src/data/${name}.json`);
const effects=data('cnPlanningLoadoutEffects'),attributes=data('cnPlanningLoadoutCatalog'),template=data('cnPlanningSupportedFreeInput');
const maple=199008,misa=107002,team=[maple,misa],receivers=team.map(id=>`actor-${id}`).sort();
const sources=new Map(team.map(id=>[id,data(`generated/cn-character-sources/cnCharacterSource_${id}`)]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:10,
  ordinaryCritical:0,maxHp:100000000,targetToughness:100000};
const gear=[1466711,1466811,1466911,1467111].map(id=>({id,level:0,quality:0,grade:0}));
const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const hp=(report,actionId)=>report.deltas.filter(d=>d.actionId===actionId&&d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0);
const gains=(report,id)=>report.effects.layers.filter(e=>e.elementId===id&&e.kind==='native-property-layer-injection'&&e.applied);
const loadoutEffects=(report,id)=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes(`ast_${id}.asset`));

function run({grade=0,zeroSet=false,mapleGrade=0,teamOrder=team}={}){
  const current=zeroSet?structuredClone(effects):effects;
  if(zeroSet){
    // Same four items and native timing; only the actual applied SP modifier differs.
    const f=current.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===199999183).data.fields;
    f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
  }
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),
    loadLoadout:()=>({...attributes,effects:current})});
  return worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,teamSlots:teamOrder.map(characterId=>({characterId})),
    initialActorId:`actor-${maple}`,observationMs:38000,baseline,
    baselinesByCharacter:{[maple]:{...baseline,grade:mapleGrade,nativeLoadout:1,nativeEquipment:gear,soulessenceId:10200,
      soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:grade},[misa]:baseline},
    actions:[draft('maple-h',maple,19900810,0),draft('maple-e',maple,19900812,4000),draft('maple-extra-e',maple,19900812,8100),
      createCnPlanningSwitchDraft({catalog,id:'to-misa',actorCharacterId:maple,targetCharacterId:misa,startMs:12000}),
      draft('misa-e',misa,10700212,14500)]}});
}

it('settles a character trigger, soul skill and four-piece effect on the same actual cast and ordered team recipients',async()=>{
  const result=await run();
  expect(result.ok,result.error).toBe(true);
  const {report}=result;
  for(const [id,value] of [[199008314,800],[19009602,350],[199999183,2000]]){
    const rows=gains(report,id).filter(row=>row.actionId==='maple-e');
    expect(rows.map(row=>row.targetEntityId).sort(),`actual recipients for ${id}`).toEqual(receivers);
    expect(rows.every(row=>row.actorId===`actor-${maple}`&&row.timeMs===4000&&Math.abs(row.valueRaw-value)<0.001)).toBe(true);
  }
  const soul=loadoutEffects(report,19009602),set=loadoutEffects(report,199999183);
  expect(soul.filter(e=>e.type==='EFFECT_REFRESHED').map(e=>[e.timeMs,e.stackBefore,e.stackAfter])).toEqual([[8100,1,2],[8100,1,2]]);
  expect(set.filter(e=>e.type==='EFFECT_APPLIED').map(e=>[e.timeMs,e.sourceIdentity.setId])).toEqual([[4000,16],[4000,16]]);
  expect(set.some(e=>e.type==='EFFECT_REFRESHED')).toBe(false); // 8100 is inside the source's 12s trigger CD.
  expect([...soul,...set].filter(e=>e.type==='EFFECT_APPLIED').every(e=>e.sourceIdentity.nativeBeforeSkillEffectsEventId)).toBe(true);
  expect(gains(report,19009602).some(row=>row.actionId==='misa-e'||row.actionId==='maple-h')).toBe(false);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.totals).toEqual({enemyHpDamage:7364,enemyToughnessDamage:558,selfEnergyChange:7.7263641357421875});
},90000);

it('settles explicit party effects and a Player-copied parent in the same real mixed-loadout axis',async()=>{
  // Start on Maple in slot two. The background Hero is still first in the
  // actual formation and receives the same three effects from the one E.
  const result=await run({mapleGrade:6,teamOrder:[misa,maple]});
  expect(result.ok,result.error).toBe(true);
  const r=result.report,explicit=[199008314,19009602,199999183].map(id=>gains(r,id).filter(e=>e.actionId==='maple-e')),
    parents=r.effects.layers.filter(e=>e.kind==='native-team-buff-application'&&e.elementId===199008409&&e.actionId==='maple-e'),
    child=gains(r,199008410).filter(e=>e.actionId==='maple-e'&&e.teamBuff?.copiedToHero);
  if(process.env.PROMILIA_CAPTURE_TEAM_ROUTING)writeFileSync('work/cn-team-switch/team-routing-mixed-proof.json',JSON.stringify({
    explicit,parents,child,totals:r.totals,pending:r.pendingDamageActions
  },null,2)+'\n');
  for(const rows of explicit){
    expect(rows.map(e=>e.targetEntityId)).toEqual(receivers);
    expect(rows.every(e=>e.timeMs===4000&&e.actorId===`actor-${maple}`)).toBe(true);
  }
  expect(parents).toHaveLength(3);
  expect(parents.map(e=>e.targetEntityId)).toEqual([parents[0].teamBuff.playerId,...receivers]);
  expect(parents.map(e=>e.teamBuff.copiedToHero)).toEqual([false,true,true]);
  expect(new Set(parents.map(e=>e.teamBuff.id)).size).toBe(1);
  expect(parents.every(e=>e.timeMs===4000&&e.lifetime.expiresAtMs===24000)).toBe(true);
  expect(explicit.flat().every(e=>compareSourceSequencePaths(e.sourceSequencePath,parents[0].sourceSequencePath)<0)).toBe(true);
  expect(child.map(e=>[e.targetEntityId,e.parentElementId,e.valueRaw])).toEqual(receivers.map(id=>[id,199008409,100]));
  expect(r.teamSwitches.requests[0]).toMatchObject({accepted:true,targetActorId:`actor-${misa}`});
  expect(hp(r,'misa-e')).toBeGreaterThan(0);
  expect(r.pendingDamageActions).toEqual([]);
},90000);

it('uses the selected owned grade and feeds the shared party effects into the teammate HP and SP calculations',async()=>{
  const actual=await run(),high=await run({grade:4}),zero=await run({zeroSet:true});
  for(const r of [actual,high,zero])expect(r.ok,r.error).toBe(true);
  const [a,h,z]=[actual,high,zero].map(r=>r.report);
  expect(gains(h,19009602).filter(e=>e.actionId==='maple-e').map(e=>e.levelBinding?.overrideRowIds)).toEqual([[200450],[200450]]);
  expect(hp(h,'misa-e')).toBeGreaterThan(hp(a,'misa-e'));
  expect(h.totals.selfEnergyChange).toBe(a.totals.selfEnergyChange);
  expect(z.totals.enemyHpDamage).toBe(a.totals.enemyHpDamage);
  expect(z.totals.enemyToughnessDamage).toBe(a.totals.enemyToughnessDamage);
  const allySp=r=>r.deltas.filter(d=>d.actionId==='misa-e'&&d.trackKey==='selfEnergyChange').reduce((sum,d)=>sum+d.delta,0);
  expect(allySp(a)).toBeGreaterThan(allySp(z));
},90000);
