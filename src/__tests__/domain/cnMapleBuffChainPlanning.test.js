import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
it('routes the actual H-acquired Buff damage through the original final-HP pipeline',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),loadCharacterSource:()=>source});
 const result=await runtime({id:'maple-chain',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:30000,
  teamSlots:[{characterId:199008}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100},
  actions:[[19900810,0,'H'],[19900801,4000,'A'],[19900813,8000,'Q']].map(([skillId,startMs,id])=>
   createCnPlanningActionDraft({catalog,characterId:199008,skillId,startMs,id}))}});
 expect(result.ok,result.error).toBe(true);const report=result.report;
 const events=report.effects.sourceDamageEvents.filter(e=>e.elementId===199008302),keys=new Set(events.map(e=>e.hitKey));
 const deltas=report.deltas.filter(e=>keys.has(e.hitKey)&&e.trackKey==='enemyHpDamage');
 writeFileSync('work/cn-team-switch/maple-chain-first-real-proof.json',JSON.stringify({totals:report.totals,events,deltas,
  layers:report.effects.layers.filter(e=>[199008300,199008301,199008304,199008305,199008314,199008315].includes(e.elementId)),
  unhandled:report.unhandled},null,2)+'\n');
 expect(events.length).toBeGreaterThan(0);expect(deltas.some(e=>e.delta>0)).toBe(true);
 expect(events.filter(e=>e.actionId==='A').every(e=>e.skillId===19900810)).toBe(true);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},90000);

async function simulateAxis(spec,{zeroDamage=false,zeroProperty=false,zeroSharedMastery=false,team=false,third=false,mapleGrade=0}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
 for(const node of source.objects){const f=node.data.fields;
  if(zeroDamage&&f.elementConfigId===199008302){f.functionParams[0]=0;f.functionParams[1]=0;f.formulaParams.fields.formulaParamValues[0]=0;f.formulaParams.fields.formulaParamValues[1]=0;}
  if(zeroProperty&&[199008314,199008315].includes(f.elementConfigId)){f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
  if(zeroSharedMastery&&f.elementConfigId===199008410){f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
 }
 if(zeroDamage)for(const skill of source.bundle.skills)for(const level of skill.effectiveDamageLevels??[])for(const binding of level.bindings)
  if(binding.sourceKey.endsWith('ast_199008302.asset|0')){binding.formulaParameters[0]=0;binding.formulaParameters[1]=0;}
 const members=new Map([[199008,source],...(team?[[107002,JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8'))]]:[]),
  ...(third?[[101008,JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101008.json','utf8'))]]:[])]);
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),
  loadCharacterSource:id=>members.get(id)});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:mapleGrade,initialEnergy:100,targetDefense:1000};
 const actions=spec.map(([skillId,startMs,id,characterId=199008])=>skillId==='switch'?
  createCnPlanningSwitchDraft({catalog,id,actorCharacterId:199008,targetCharacterId:107002,startMs}):
  createCnPlanningActionDraft({catalog,characterId,skillId,startMs,id}));
 return runtime({id:'maple-control',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:60000,
  teamSlots:[...members.keys()].map(characterId=>({characterId})),baseline,
  baselinesByCharacter:{107002:{...baseline,firstPassiveStartup:0,grade:6},...(third?{101008:{...baseline,grade:0}}:{})},actions}});
}
const actionHp=(report,id)=>report.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);

const mapleSharedMasteryAxis=[
 [19900810,0,'shared-H'],[19900812,4000,'shared-E0'],[19900812,8100,'shared-E1'],['switch',12500,'shared-switch'],
 [10700212,14500,'shared-ally-E',107002],[10700213,19200,'shared-ally-Q',107002],[10700212,41000,'shared-late-E',107002]
];
const masteryRows=r=>r.effects.layers.filter(e=>[199008409,199008410].includes(e.elementId));
const masteryChildren=r=>masteryRows(r).filter(e=>e.elementId===199008410&&e.kind==='native-property-layer-injection'&&e.applied);
const masteryParents=r=>masteryRows(r).filter(e=>e.kind==='native-team-buff-application');
const mapleRecipients=['actor-101008','actor-107002','actor-199008'],maplePlayer='cn-source-player:actor-199008';
function captureSharedMastery(r,name){
 if(!process.env.PROMILIA_CAPTURE_MAPLE_SHARED_MASTERY)return;
 writeFileSync(`work/cn-team-switch/maple-shared-mastery-${name}.json`,JSON.stringify({
   mastery:masteryRows(r),marks:r.effects.commonMarkHits,totals:r.totals,main:r.mainSkillLifecycles.map(e=>[e.actionId,e.controlId,e.formIndex,e.startedAtMs,e.stoppedAtMs]),
   switches:r.teamSwitches?.requests??[],unhandled:r.unhandled.actionEffects,targets:r.unhandled.targetEffects,
   damage:r.deltas.filter(e=>e.trackKey==='enemyHpDamage').map(e=>[e.actionId,e.hitKey,e.timeMs,e.actorId,e.delta]),
   pending:r.pendingDamageActions,wholeRosterAccepted:false
 },null,2)+'\n');
}
it('copies the real sixth chord Maple mastery Buff and its two owned layers to the actual three heroes',async()=>{
 const result=await simulateAxis(mapleSharedMasteryAxis,{mapleGrade:6,team:true,third:true});
 const neutral=await simulateAxis(mapleSharedMasteryAxis,{mapleGrade:6,team:true,third:true,zeroSharedMastery:true});
 for(const x of [result,neutral]){expect(x.ok,x.error).toBe(true);expect(x.report.pendingDamageActions).toEqual([]);}
 const r=result.report,z=neutral.report;captureSharedMastery(r,'actual');captureSharedMastery(z,'zero');
 expect(r.teamSwitches.requests.map(e=>e.accepted)).toEqual([true]);
 for(const [id,stack,expiry] of [['shared-E0',1,25680],['shared-E1',2,29780]]){
   const rows=masteryChildren(r).filter(e=>e.actionId===id);
   expect(rows.map(e=>e.targetEntityId).sort()).toEqual(mapleRecipients);
   expect(rows.every(e=>e.valueRaw===100&&e.parentElementId===199008409&&e.teamBuff?.copiedToHero)).toBe(true);
   const parents=masteryParents(r).filter(e=>e.actionId===id);
   expect(parents.map(e=>e.targetEntityId).sort()).toEqual([...mapleRecipients,maplePlayer]);
   expect(parents.every(e=>e.layerCount===stack&&e.lifetime.expiresAtMs===expiry)).toBe(true);
   expect(new Set(parents.map(e=>e.teamBuff.id)).size).toBe(1);
 }
 for(const kind of ['native-element-expiry','native-owned-property-remove'])
   expect(masteryRows(r).filter(e=>e.kind===kind).map(e=>[e.timeMs,e.targetEntityId]).sort())
    .toEqual([...mapleRecipients,maplePlayer].map(id=>[29780,id]));
 const wood=x=>x.effects.commonMarkHits.find(e=>e.actionId==='shared-ally-Q'&&e.element==='wood'&&e.kind==='consumed');
 expect(wood(r)?.hitKey).toBeTruthy();expect(wood(r).hitKey).toBe(wood(z).hitKey);
 expect(wood(r).enemyHpDamage).toBeGreaterThan(wood(z).enemyHpDamage);
 expect(actionHp(r,'shared-late-E')).toBe(actionHp(z,'shared-late-E'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
},120000);

it('does not give the same party the shared parent at five chords',async()=>{
 const result=await simulateAxis(mapleSharedMasteryAxis,{mapleGrade:5,team:true,third:true});
 expect(result.ok,result.error).toBe(true);
 const r=result.report;captureSharedMastery(r,'grade5');
 expect(r.mainSkillLifecycles.find(e=>e.actionId==='shared-E1')).toMatchObject({formIndex:1});
 expect(masteryParents(r)).toEqual([]);expect(masteryChildren(r)).toEqual([]);
 expect(r.effects.commonMarkHits.some(e=>e.actionId==='shared-ally-Q'&&e.element==='wood'&&e.enemyHpDamage>0)).toBe(true);
},90000);

it('isolates real 302 HP damage from the separate source-conditional property increase',async()=>{
 const spec=[[19900810,0,'H'],[19900801,4000,'A'],[19900813,8000,'Q']];
 const actual=await simulateAxis(spec),zero=await simulateAxis(spec,{zeroDamage:true});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const events=actual.report.effects.sourceDamageEvents.filter(e=>e.elementId===199008302),keys=new Set(events.map(e=>e.hitKey));
 const extra=actual.report.deltas.filter(e=>keys.has(e.hitKey)&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);
 const zeroKeys=new Set(zero.report.effects.sourceDamageEvents.filter(e=>e.elementId===199008302).map(e=>e.hitKey));
 const zeroExtra=zero.report.deltas.filter(e=>zeroKeys.has(e.hitKey)&&e.trackKey==='enemyHpDamage').reduce((sum,e)=>sum+e.delta,0);
 // The existing native real-damage path retains minimum-one base damage.
 expect(extra).toBeGreaterThan(zeroExtra);expect(zeroExtra).toBe(events.length);
 expect(actual.report.totals.enemyHpDamage-zero.report.totals.enemyHpDamage).toBe(extra-zeroExtra);
 expect(actual.report.totals.enemyToughnessDamage).toBe(zero.report.totals.enemyToughnessDamage);
 expect(actual.report.totals.selfEnergyChange).toBe(zero.report.totals.selfEnergyChange);
},90000);
it('does not grant an extra E after the original temporary index has expired',async()=>{
 const result=await simulateAxis([[19900810,0,'H'],[19900812,4000,'E0'],[19900812,14500,'too-late']]);
 expect(result.ok).toBe(false);expect(result.error).toContain('来源冷却尚未恢复');
},90000);
it('uses the caster exclusive Buff condition for both heroes and removes the actual party properties at expiry',async()=>{
 const spec=[[19900810,0,'H'],[19900813,8000,'Q'],['switch',13000,'to-misa'],[10700212,18000,'misa-E',107002],[10700212,46000,'misa-late-E',107002]];
 const actual=await simulateAxis(spec,{team:true}),zero=await simulateAxis(spec,{team:true,zeroProperty:true});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const gains=actual.report.effects.layers.filter(e=>[199008314,199008315].includes(e.elementId)&&e.kind==='native-property-layer-injection'&&e.applied);
 expect(new Set(gains.map(e=>e.targetEntityId))).toEqual(new Set(['actor-199008','actor-107002']));
 expect(gains.every(e=>e.actorId==='actor-199008'&&e.selfEntityId==='actor-199008'&&e.valueRaw===800)).toBe(true);
 expect(actionHp(actual.report,'misa-E')).toBeGreaterThan(actionHp(zero.report,'misa-E'));
 expect(actionHp(actual.report,'misa-late-E')).toBe(actionHp(zero.report,'misa-late-E'));
 writeFileSync('work/cn-team-switch/maple-chain-first-party-proof.json',JSON.stringify({gains,early:actionHp(actual.report,'misa-E'),zeroEarly:actionHp(zero.report,'misa-E'),
  late:actionHp(actual.report,'misa-late-E'),zeroLate:actionHp(zero.report,'misa-late-E'),unhandled:actual.report.unhandled.actionEffects},null,2)+'\n');
},90000);
it('uses observed E1 interrupt permission to reach the third native property stack',async()=>{
 const result=await simulateAxis([[19900810,0,'H'],[19900812,4000,'E0'],[19900812,8100,'E1'],[19900813,8120,'Q']]);
 expect(result.ok,result.error).toBe(true);
 const gains=result.report.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&[199008314,199008315].includes(e.elementId)&&e.applied);
 for(const id of [199008314,199008315])expect(gains.filter(e=>e.elementId===id)).toHaveLength(3);
 writeFileSync('work/cn-team-switch/maple-chain-third-stack-proof.json',JSON.stringify({gains,totals:result.report.totals,
  lifecycles:result.report.mainSkillLifecycles,unhandled:result.report.unhandled.actionEffects},null,2)+'\n');
},90000);
it('appends the actual extra E through the original index, cooldown and input-permission planner',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),loadCharacterSource:()=>source});
 const actions=[[19900810,0,'H'],[19900812,4000,'E0']].map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,characterId:199008,skillId,startMs,id}));
 const options={planning,observationMs:60000,teamSlots:[{characterId:199008}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100},actions};
 const preview=await runtime({id:'maple-extra-preview',kind:'cn-planning',bossScope:true,resultMode:'timeline',options});
 expect(preview.ok,preview.error).toBe(true);
 const projected=projectCnPlanningTimeline({planning,actions,report:preview.report,current:true});
 const nextStart=suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:19900812,cooldownReadiness:preview.report.cooldownReadiness});
 actions.push(createCnPlanningActionDraft({catalog,characterId:199008,skillId:19900812,startMs:nextStart,id:'E1'}));
 const full=await runtime({id:'maple-extra-full',kind:'cn-planning',bossScope:true,resultMode:'full',options});
 writeFileSync('work/cn-team-switch/maple-chain-first-extra-E-proof.json',JSON.stringify({nextStart,preview:preview.report,full},null,2)+'\n');
 expect(full.ok,full.error).toBe(true);expect(nextStart).toBeLessThan(14000);
 expect(full.report.mainSkillLifecycles.find(a=>a.actionId==='E1')?.formIndex).toBe(1);
 const projectedFull=projectCnPlanningTimeline({planning,actions,report:full.report,current:true});
 const nextBase=suggestCnPlanningAppendStart({actions,projectedActions:projectedFull,skillId:19900812,cooldownReadiness:full.report.cooldownReadiness});
 expect(nextBase).toBeGreaterThanOrEqual(nextStart+24000);expect(nextBase).toBeLessThan(nextStart+24100);
 actions.push(createCnPlanningActionDraft({catalog,characterId:199008,skillId:19900812,startMs:nextBase,id:'base-after-CD'}));
 const restored=await runtime({id:'maple-restored-E',kind:'cn-planning',bossScope:true,resultMode:'full',options});
 expect(restored.ok,restored.error).toBe(true);
 expect(restored.report.mainSkillLifecycles.find(a=>a.actionId==='base-after-CD')?.formIndex).toBe(0);
},90000);
it('keeps an unqualified first E in its ordinary form and original cooldown',async()=>{
 const result=await simulateAxis([[19900812,0,'E']]);expect(result.ok,result.error).toBe(true);
 expect(result.report.mainSkillLifecycles.find(a=>a.actionId==='E')?.formIndex).toBe(0);
 expect(result.report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-zero-element-trigger',elementId:199008303,passed:false}));
 expect(result.report.effects.cooldownModifications.filter(e=>e.setCurrent)).toEqual([]);
},90000);
