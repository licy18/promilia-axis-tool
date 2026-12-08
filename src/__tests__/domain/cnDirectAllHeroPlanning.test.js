import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,sources=new Map();
const load=id=>{if(!sources.has(id))sources.set(id,JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')));return sources.get(id);};
const affected=[199001189,199001271,199008026,108002158];
function run(characterId,{grade=0,receiverGrade=0,zero=false,late=false}={}){
 const original=load(characterId),source=zero?{...original,objects:original.objects.map(node=>{
  if(!affected.includes(node.data.fields.elementConfigId))return node;
  const f=node.data.fields,parameters=[...f.formulaParams.fields.formulaParamValues];parameters[0]=0;
  return {...node,data:{...node.data,fields:{...f,functionParams:parameters,formulaParams:{...f.formulaParams,
   fields:{...f.formulaParams.fields,formulaParamValues:parameters}}}}};
 })}:original;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade,initialEnergy:100,targetDefense:1000};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,
  teamSlots:[{characterId},{characterId:101008}],baseline,baselinesByCharacter:{[characterId]:baseline,101008:{...baseline,grade:receiverGrade}},actions:[
   createCnPlanningActionDraft({catalog,id:'caster-E',characterId,skillId:characterId*100+12,startMs:0}),
   createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:characterId,targetCharacterId:101008,startMs:5000}),
   createCnPlanningActionDraft({catalog,id:'receiver-E',characterId:101008,skillId:10100812,startMs:8000}),
   ...(late?[createCnPlanningActionDraft({catalog,id:'receiver-late-E',characterId:101008,skillId:10100812,startMs:34000})]:[])
  ]},[source,load(101008)]));
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 return {result,report};
}
const hp=(report,id)=>report.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);

it.each([[199001,0,6,199001189,1000],[199001,6,0,199001271,1500],
 [199002,0,6,199001189,1000],[199002,6,0,199001271,1500]])
 ('uses %i source grade %i, not receiver grade %i, for real party penetration',(characterId,grade,receiverGrade,elementId,valueRaw)=>{
  const actual=run(characterId,{grade,receiverGrade}).report,zero=run(characterId,{grade,receiverGrade,zero:true}).report;
  const events=actual.effects.layers.filter(e=>[199001189,199001271].includes(e.elementId)&&e.kind==='native-property-layer-injection'&&e.applied);
  expect(events).toHaveLength(2);expect(new Set(events.map(e=>e.targetEntityId))).toEqual(new Set([`actor-${characterId}`,'actor-101008']));
  expect(events.every(e=>e.elementId===elementId&&e.valueRaw===valueRaw&&e.actorId===`actor-${characterId}`&&
   e.sourceEntityId===`actor-${characterId}`&&e.selfEntityId===`actor-${characterId}`)).toBe(true);
  const rejected=actual.effects.layers.filter(e=>[199001189,199001271].includes(e.elementId)&&e.kind==='native-property-layer-injection'&&!e.applied);
  expect(new Set(rejected.map(e=>e.targetEntityId))).toEqual(new Set([`actor-${characterId}`,'actor-101008']));
  expect(hp(actual,'receiver-E')).toBeGreaterThan(hp(zero,'receiver-E'));expect(hp(zero,'receiver-E')).toBeGreaterThan(0);
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.wholeCharacterAccepted).toBe(false);
 },90000);

it('ends party penetration at its actual source lifetime, restoring late receiver damage',()=>{
 const actual=run(199001,{late:true}),zero=run(199001,{late:true,zero:true});
 expect(hp(actual.report,'receiver-E')).toBeGreaterThan(hp(zero.report,'receiver-E'));
 expect(hp(actual.report,'receiver-late-E')).toBe(hp(zero.report,'receiver-late-E'));
 expect(resolveActiveEffectsAt(actual.result.simulation.effectTimeline,33000,{targetKind:'actor',targetId:'actor-101008',calculatorOnly:true})
  .flatMap(e=>e.modifiers).filter(m=>m.attributeId===29)).toEqual([]);
 writeFileSync('work/cn-team-switch/direct-all-hero-expiry-proof.json',JSON.stringify({early:hp(actual.report,'receiver-E'),
  zeroEarly:hp(zero.report,'receiver-E'),late:hp(actual.report,'receiver-late-E'),zeroLate:hp(zero.report,'receiver-late-E')},null,2)+'\n');
},90000);

it('applies actual Maple party ATK and removes it before a late teammate cast',()=>{
 const actual=run(199008,{late:true}),zero=run(199008,{late:true,zero:true});
 const gains=actual.report.effects.layers.filter(e=>e.elementId===199008026&&e.kind==='native-property-layer-injection'&&e.applied);
 expect(gains).toHaveLength(2);expect(gains.every(e=>e.valueRaw===1000&&e.actorId==='actor-199008')).toBe(true);
 expect(hp(actual.report,'receiver-E')).toBeGreaterThan(hp(zero.report,'receiver-E'));
 expect(hp(actual.report,'receiver-late-E')).toBe(hp(zero.report,'receiver-late-E'));
 expect(actual.report.unhandled.actionEffects.some(e=>e.elementId===199008303)).toBe(false);
},90000);

it('owns each actual Luluka critical child on its receiving Hero and clears it with the 15-second parent',()=>{
 const actual=run(108002),zero=run(108002,{zero:true});
 const gains=actual.report.effects.layers.filter(e=>e.elementId===108002158&&e.kind==='native-property-layer-injection'&&e.applied);
 expect(gains).toHaveLength(2);expect(new Set(gains.map(e=>e.targetEntityId))).toEqual(new Set(['actor-108002','actor-101008']));
 expect(gains.every(e=>e.actorId==='actor-108002'&&e.valueRaw===1000&&e.parentElementId===108002157)).toBe(true);
 expect(resolveActiveEffectsAt(actual.result.simulation.effectTimeline,8000,{targetKind:'actor',targetId:'actor-101008',calculatorOnly:true})
  .flatMap(e=>e.modifiers).filter(m=>m.attributeId===7)).toMatchObject([{valueRaw:1000}]);
 expect(resolveActiveEffectsAt(actual.result.simulation.effectTimeline,16000,{targetKind:'actor',targetId:'actor-101008',calculatorOnly:true})
  .flatMap(e=>e.modifiers).filter(m=>m.attributeId===7)).toEqual([]);
 // This scene explicitly uses noncritical hits; Crit property presence does
 // not authorize silently adding expected or rolled critical damage.
 expect(actual.report.totals).toEqual(zero.report.totals);expect(actual.report.pendingDamageActions).toEqual([]);
},90000);

 async function runSoloQ(characterId,zeroIds=[],grade=6){
 const original=load(characterId),source=zeroIds.length?{...original,objects:original.objects.map(node=>{
  const f=node.data.fields;if(!zeroIds.includes(f.elementConfigId))return node;
  const parameters=[...f.formulaParams.fields.formulaParamValues];parameters[0]=0;
  const arrays=(f.changePeopertyConditionArrayDatas??[]).map(row=>{
   const property=row.fields.changeProperty,fields=property.fields,functionParams=[...fields.functionParams];functionParams[0]=0;
   return {...row,fields:{...row.fields,changeProperty:{...property,fields:{...fields,functionParams}}}};
  });
  return {...node,data:{...node.data,fields:{...f,functionParams:parameters,changePeopertyConditionArrayDatas:arrays,
   formulaParams:{...f.formulaParams,fields:{...f.formulaParams.fields,formulaParamValues:parameters}}}}};
 })}:original;
 const options={planning,teamSlots:[{characterId}],
   baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},
  actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId,skillId:characterId*100+13,startMs:0})]};
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),loadCharacterSource:()=>source});
 const result=await runtime({id:`q-${characterId}`,kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);return result.report;
}
 it.each([[107002,[107002286,107002292],6092,5600],[199001,[199001266],4024,3496],[199002,[199001266],4024,3496]])
 ('accounts for %i grade-six Q damage through the actual newly routed party property',async(characterId,ids,actualHp,zeroHp)=>{
  const actual=await runSoloQ(characterId),zero=await runSoloQ(characterId,ids);
  if(characterId===107002)writeFileSync('work/cn-team-switch/misa-chord6-Q-audit.json',JSON.stringify({
    actual:{totals:actual.totals,deltas:actual.deltas,consumed:actual.effects.consumePacks,common:actual.effects.commonMarkHits,
      layers:actual.effects.layers.filter(e=>ids.includes(e.elementId)),cultivation:actual.cultivationAttributes},
    zero:{totals:zero.totals,deltas:zero.deltas,consumed:zero.effects.consumePacks,layers:zero.effects.layers.filter(e=>ids.includes(e.elementId))}},null,2)+'\n');
  const gains=actual.effects.layers.filter(e=>ids.includes(e.elementId)&&e.kind==='native-property-layer-injection'&&e.applied);
  if(characterId===107002){
    // The current completed talent rank adds two Q levels. The first hit's
    // Wood consumption then grants source 284/285's 30% element bonus.
    // Neither is removed by this isolated grade-six party-property ablation.
    expect(actual.planningAdapter.skillConfiguration.levels[10700213]).toBe(3);
    expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({selectedElementId:550,consumedCount:1}));
    for(const elementId of [107002284,107002285]){
      expect(load(characterId).objects.find(node=>node.data.fields.elementConfigId===elementId).data.fields.functionParams[0]).toBe(3000);
      expect(actual.effects.layers).toContainEqual(expect.objectContaining({kind:'native-property-layer-injection',elementId,valueRaw:3000,timeMs:2400,applied:true}));
    }
    expect(actual.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>row.delta)).toEqual([816,757,1083,1114,1145,1177]);
    expect(zero.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>row.delta)).toEqual([785,735,1020,1020,1020,1020]);
  }
  expect(new Set(gains.map(e=>e.elementId))).toEqual(new Set(ids));
  expect(gains.every(e=>e.targetEntityId===`actor-${characterId}`)).toBe(true);
  expect(actual.totals.enemyHpDamage).toBe(actualHp);expect(zero.totals.enemyHpDamage).toBe(zeroHp);
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
 },90000);

 it.each([199001,199002])('does not grant the source party Q child below grade six for protagonist %i',async characterId=>{
  const actual=await runSoloQ(characterId,[],5),zero=await runSoloQ(characterId,[199001266],5);
 expect(actual.effects.layers.filter(e=>e.elementId===199001266&&e.applied)).toEqual([]);
  expect(actual.totals).toEqual(zero.totals);expect(actual.totals.enemyHpDamage).toBeGreaterThan(0);
},90000);
