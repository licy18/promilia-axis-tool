import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

function run(grade,{zeroBonus=false,zeroSp=false,team=false}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const current={...source,objects:source.objects.map(object=>{
    const f=object.data.fields;
    if(!(zeroBonus&&[112002418,112002409].includes(f.elementConfigId)||zeroSp&&f.elementConfigId===112002421))return object;
    const parameters=[...f.formulaParams.fields.formulaParamValues];parameters[0]=0;
    return {...object,data:{...object.data,fields:{...f,functionParams:parameters,formulaParams:{...f.formulaParams,
      fields:{...f.formulaParams.fields,formulaParamValues:parameters}}}}};
  })};
  const actions=[[11200212,0,'E'],[11200213,6000,'Q'],...(team?[]:[[11200210,13500,'H']])].map(([skillId,startMs,id])=>
    createCnPlanningActionDraft({catalog,id,characterId:112002,skillId,startMs}));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade};
  if(team){
    actions.push(createCnPlanningSwitchDraft({catalog,id:'heal-q-switch',actorCharacterId:112002,targetCharacterId:101008,startMs:14000}));
    for(const [id,startMs] of [['ally-early-H',18000],['ally-late-H',46000]])
      actions.push(createCnPlanningActionDraft({catalog,id,characterId:101008,skillId:10100810,startMs}));
  }
  const input=applyCnBossReleaseScope(team?createCnTeamPlanningInput({planning,actions,observationMs:60000,
    teamSlots:[{characterId:112002},{characterId:101008}],baseline,
    baselinesByCharacter:{101008:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:grade===6?20:100}}},[current,pepe]):
    createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId:112002}],baseline},current));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it('settles the actual zero-grade light check and heavy bonus in the real core',()=>{
  const grade=0;
  const actual=run(grade),withoutBonus=run(grade,{zeroBonus:true});
  const attempts=actual.effects.consumePacks.filter(row=>[112002120,112002407].includes(row.elementId));
  expect(attempts).toHaveLength(2);
  const checks=attempts.filter(row=>row.admission.admitted);
  expect(checks).toHaveLength(1);
  expect(checks[0]).toMatchObject({elementId:112002120,selectedElementId:950,consumedCount:0});
  expect(actual.unhandled.actionEffects.some(row=>/ast_112002(120|407)\.asset/.test(row.sourceKey??''))).toBe(false);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(withoutBonus.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(withoutBonus.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(withoutBonus.totals.selfEnergyChange);
  const shots=actual.bulletEmissions.filter(row=>row.actionId==='H');
  expect(shots.map(row=>[row.bulletId,row.bornIndex,row.requestTimeMs])).toEqual([
    [112002015,0,14120],[112002013,1,14160],[112002013,0,14400],[112002013,2,14600]]);
  expect(actual.deltas.filter(row=>row.actionId==='H'&&row.trackKey==='enemyHpDamage').map(row=>[row.timeMs,row.delta]))
    .toEqual([[14200,161],[14440,161],[14640,161]]);
  expect(actual.bulletShooters.filter(row=>row.actionId==='H').every(row=>row.complete)).toBe(true);
  expect(actual.unhandled.bullets.some(row=>row.reason==='summoned-shooter-configuration-unbound')).toBe(false);
  expect(actual.effects.ownSpRecovery.filter(row=>row.elementId===112002421)).toEqual([]);
  expect(actual.effects.commonMarkHits.some(row=>row.kind==='light-held')).toBe(true);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
},30000);

it.each([[0,112002120,112002134,112002418,2000],[6,112002407,112002408,112002409,3000]])(
 'shares the real Aeniss light-check owned heavy bonus with a later controlled hero at grade %i',(grade,check,parent,leaf,value)=>{
 const r=run(grade,{team:true}),z=run(grade,{team:true,zeroBonus:true}),props=r.effects.layers.filter(e=>[parent,leaf].includes(e.elementId));
 const hp=(x,id)=>{
   const ids=new Set(x.triggeredSkillGroups.find(e=>e.actionId===id)?.sourceActionIds??[id]);
   return x.deltas.filter(e=>ids.has(e.actionId)&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);
 };
 if(process.env.PROMILIA_CAPTURE_AENISS_CHECK_PARENT)writeFileSync(`work/cn-team-switch/aeniss-light-check-parent-team-grade${grade}.json`,JSON.stringify({
   props,packs:r.effects.consumePacks.filter(e=>e.elementId===check),switches:r.teamSwitches.requests,
   separateSp:r.effects.ownSpRecovery.filter(e=>e.elementId===112002421),
   hits:['ally-early-H','ally-late-H'].map(id=>[id,hp(r,id),hp(z,id)]),pending:r.pendingDamageActions,wholeRosterAccepted:false
 },null,2)+'\n');
 expect(r.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0].accepted).toBe(true);
 expect(r.effects.consumePacks.find(e=>e.elementId===check)).toMatchObject({selectedElementId:950,consumedCount:0});
 expect(props.filter(e=>e.kind==='native-team-buff-application').map(e=>e.targetEntityId))
   .toEqual(['cn-source-player:actor-112002','actor-112002','actor-101008']);
 expect(props).toContainEqual(expect.objectContaining({elementId:leaf,kind:'native-property-layer-injection',
   targetEntityId:'actor-101008',valueRaw:value,applied:true}));
 expect(hp(r,'ally-early-H')).toBeGreaterThan(hp(z,'ally-early-H'));
 expect(hp(r,'ally-late-H')).toBe(hp(z,'ally-late-H'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
},90000);

it('executes the wired six-grade initialization while keeping unfinished character mechanisms visible',()=>{
  const report=run(6);
  expect(report.effects.layers.some(row=>row.kind==='native-owner-listener'&&row.elementId===112002410&&row.eventType===44)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.unhandled.passiveStartup).toEqual([]);
  expect(report.playerReceiveListeners).toHaveLength(1);
  expect(report.playerReceiveListeners[0]).toMatchObject({eventType:4,executionDeferred:true,conditionEvaluationDeferred:true});
  expect(report.effects.layers.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toEqual([]);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);

const taggedSpTeam=[112002,101008,101014],taggedSpId=112002421;
async function runTaggedSpTeam({grade=6,zero=false,castAllyQ=false,pepeSp=87,lanSp=96,light=true}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
   cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const current=zero?{...source,objects:source.objects.map(o=>{
   if(o.data.fields.elementConfigId!==taggedSpId)return o;
   const copy=structuredClone(o),f=copy.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })}:source;
 const actions=[...(light?[cast('tagged-source-E',112002,11200212,0)]:[]),cast('tagged-source-Q',112002,11200213,6000),
   createCnPlanningSwitchDraft({catalog,id:'tagged-switch',actorCharacterId:112002,targetCharacterId:101008,startMs:14000}),
   ...(castAllyQ?[cast('tagged-ally-Q',101008,10100813,18000)]:[])];
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
   maxHp:1000000,targetToughness:100000};
 const sources=new Map([[112002,current],[101008,pepe],[101014,lan]]);
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>sources.get(id)});
 const options={planning,observationMs:40000,teamSlots:taggedSpTeam.map(characterId=>({characterId})),baseline,
   baselinesByCharacter:{101008:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:pepeSp},
     101014:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:lanSp}},actions};
 const request={kind:'cn-planning',bossScope:true,options};
 const preview=await worker({...request,resultMode:'timeline'});
 if(!preview.ok)return preview;
 return worker({...request,resultMode:'full'});
}
const taggedSpRows=r=>r.effects.ownSpRecovery.filter(e=>e.elementId===taggedSpId);
function captureTaggedSp(r,name){
 if(!process.env.PROMILIA_CAPTURE_AENISS_TAGGED_SP)return;
 writeFileSync(`work/cn-team-switch/aeniss-tagged-sp-${name}.json`,JSON.stringify({
   receipts:taggedSpRows(r),energy:r.deltas.filter(e=>e.trackKey==='selfEnergyChange'),
   resources:r.resources,team:r.teamSwitches,pending:r.pendingDamageActions,
   checks:r.effects.consumePacks.filter(e=>e.elementId===112002407),
   layers:r.effects.layers.filter(e=>e.elementId===taggedSpId),wholeRosterAccepted:false
 },null,2)+'\n');
}
it('copies the real Aeniss instant Tag1001 grant once to each Hero resource pool',async()=>{
 const result=await runTaggedSpTeam();expect(result.ok,result.error).toBe(true);
 const r=result.report;captureTaggedSp(r,'actual');
 expect(r.pendingDamageActions).toEqual([]);
 const rows=taggedSpRows(r);
 expect(rows.map(e=>[e.actorId,e.amount,e.delta,e.timeMs])).toEqual([
   ['actor-112002',8,8,8740],['actor-101008',8,8,8740],['actor-101014',8,3,8740]]);
 expect(rows.every(e=>e.actorId===e.executorActorId&&e.sourceActorId==='actor-112002'&&!e.teamSharingReference)).toBe(true);
 expect(new Set(rows.map(e=>e.teamSpCopy.id)).size).toBe(1);
 expect(r.effects.layers.filter(e=>e.elementId===taggedSpId&&e.kind==='native-team-sp-player-execution'))
  .toEqual([expect.objectContaining({targetEntityId:'cn-source-player:actor-112002',timeMs:8740,
   reason:'player-has-no-ordinary-sp-pool',teamSpCopy:rows[0].teamSpCopy})]);
},90000);

it('uses the actual capped team copy to admit the switched hero Q and denies it with only the eight points removed',async()=>{
 const result=await runTaggedSpTeam({castAllyQ:true}),zero=await runTaggedSpTeam({zero:true,castAllyQ:true});
 expect(result.ok,result.error).toBe(true);
 const r=result.report;captureTaggedSp(r,'can-cast');
 expect(r.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0]).toMatchObject({accepted:true,targetActorId:'actor-101008'});
 expect(r.deltas).toContainEqual(expect.objectContaining({actionId:'tagged-ally-Q',actorId:'actor-101008',
   timeMs:18000,trackKey:'selfEnergyChange',delta:-100}));
 expect(r.deltas.some(e=>e.actionId==='tagged-ally-Q'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
 expect(zero.ok).toBe(false);
 expect(zero.error).toMatch(/能量|SP|sp/);
},120000);

it.each([{grade:5,light:true},{grade:6,light:false}])(
 'keeps the tagged grant absent outside the real grade and mark condition (%o)',async options=>{
  const result=await runTaggedSpTeam(options);expect(result.ok,result.error).toBe(true);
  const r=result.report;captureTaggedSp(r,options.grade===5?'grade5':'no-mark');
  expect(r.pendingDamageActions).toEqual([]);
  expect(taggedSpRows(r)).toEqual([]);
  if(!options.light)expect(r.effects.consumePacks.find(e=>e.elementId===112002407)?.selectedElementId).toBeNull();
 },90000);
