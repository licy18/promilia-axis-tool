import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const json=path=>JSON.parse(readFileSync(path,'utf8'));
async function run(grade,{team=false,zero403=false,zero405=false,highReceiver=false,firstPassiveStartup=1,spec=null}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const source=json('src/data/generated/cn-character-sources/cnCharacterSource_199008.json');
 for(const node of [...source.objects,...source.gradeSource.objects]){
  const f=node.data.fields;
  if(zero403&&f.elementConfigId===199008403)for(const params of [f.functionParams,f.formulaParams.fields.formulaParamValues]){params[0]=0;params[1]=0;}
  if(zero405&&f.elementConfigId===199008405){f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
 }
 if(zero403)for(const skill of source.bundle.skills)for(const level of skill.effectiveDamageLevels??[])for(const binding of level.bindings)
  if(binding.sourceKey.endsWith('ast_199008403.asset|0')){binding.formulaParameters[0]=0;binding.formulaParameters[1]=0;}
 const receiver=team?json('src/data/generated/cn-character-sources/cnCharacterSource_107002.json'):null;
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>json('src/data/cnPlanningSupportedFreeInput.json'),loadCharacterSource:id=>id===199008?source:receiver});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,initialEnergy:100,firstPassiveStartup,targetDefense:1000};
 const rows=spec??(team?[[19900810,0,'H'],['switch',4000,'to-misa'],[10700212,8000,'misa-E',107002]]:
  [[19900810,0,'H'],[19900801,4000,'A'],[19900813,8000,'Q']]);
 const actions=rows.map(([skillId,startMs,id,characterId=199008,targetCharacterId=107002])=>skillId==='switch'?
  createCnPlanningSwitchDraft({catalog,id,actorCharacterId:characterId,targetCharacterId,startMs}):
  createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}));
 return runtime({id:`maple-grade-${grade}`,kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:60000,
  baseline,baselinesByCharacter:{107002:{...baseline,grade:0,firstPassiveStartup:0,...(highReceiver?{characterLevel:100,talentRank:12}: {})}},teamSlots:[{characterId:199008},...(team?[{characterId:107002}]:[])],actions}});
}
const hp=(report,keys)=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&keys.has(row.hitKey)).reduce((sum,row)=>sum+row.delta,0);
for(const grade of [1,2,6])it(`routes grade${grade} H/A/Q through actual 402 and 403`,async()=>{
 const result=await run(grade);expect(result.ok,result.error).toBe(true);
 const events=result.report.effects.sourceDamageEvents.filter(event=>event.elementId===199008403);expect(events.length).toBeGreaterThan(0);
 writeFileSync(`work/cn-team-switch/maple-grade-${grade}-first-proof.json`,JSON.stringify({events,totals:result.report.totals,layers:result.report.effects.layers,
  unhandled:result.report.unhandled.actionEffects},null,2)+'\n');
 expect(result.report.unhandled.actionEffects.some(event=>event.elementId===199008401)).toBe(false);
},90000);
it('uses the original Maple attacker and acquired H level when the foreground teammate triggers damage',async()=>{
 const result=await run(1,{team:true});expect(result.ok,result.error).toBe(true);
 const report=result.report,events=report.effects.sourceDamageEvents.filter(event=>event.elementId===199008403&&event.triggerActionId==='misa-E');
 expect(events.length).toBeGreaterThan(0);expect(events.every(event=>event.actorId==='actor-199008'&&event.actionId==='H'&&event.triggerActorId==='actor-107002'&&event.skillId===19900810&&event.triggerElementId===199008402)).toBe(true);
 writeFileSync('work/cn-team-switch/maple-grade-team-first-proof.json',JSON.stringify({events,totals:report.totals,layers:report.effects.layers,
  unhandled:report.unhandled.actionEffects},null,2)+'\n');
},90000);
it('keeps grade0 Self listeners from following teammate damage',async()=>{
 const result=await run(0,{team:true});expect(result.ok,result.error).toBe(true);
 expect(result.report.effects.sourceDamageEvents.filter(event=>[199008302,199008403].includes(event.elementId)&&event.actionId==='misa-E')).toEqual([]);
},90000);
it('isolates actual 403 HP from unchanged normal damage, toughness and energy',async()=>{
 const actual=await run(1),zero=await run(1,{zero403:true});expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const events=r=>r.effects.sourceDamageEvents.filter(row=>row.elementId===199008403),a=events(actual.report),z=events(zero.report);
 expect(a.length).toBe(z.length);const extra=hp(actual.report,new Set(a.map(row=>row.hitKey))),zeroExtra=hp(zero.report,new Set(z.map(row=>row.hitKey)));
 expect(zeroExtra).toBe(z.length);expect(extra).toBeGreaterThan(zeroExtra);
 expect(actual.report.totals.enemyHpDamage-zero.report.totals.enemyHpDamage).toBe(extra-zeroExtra);
 expect(actual.report.totals.enemyToughnessDamage).toBe(zero.report.totals.enemyToughnessDamage);expect(actual.report.totals.selfEnergyChange).toBe(zero.report.totals.selfEnergyChange);
 writeFileSync('work/cn-team-switch/maple-grade-403-control-proof.json',JSON.stringify({extra,zeroExtra,events:a,totals:actual.report.totals,zeroTotals:zero.report.totals},null,2)+'\n');
},90000);
it('gives the inherited recipient a flat amount from Maple base ATK, independent of recipient growth',async()=>{
 const actual=await run(2,{team:true,highReceiver:true}),zero=await run(2,{team:true,highReceiver:true,zero405:true});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const panel=id=>actual.report.cultivationAttributes.find(row=>row.actorId===id).attributes.find(row=>row.id===1).effectiveValue;
 const source=panel('actor-199008'),recipient=panel('actor-107002');expect(source).not.toBe(recipient);
 const gains=actual.report.effects.layers.filter(row=>row.elementId===199008405&&row.kind==='native-property-layer-injection'&&row.applied&&row.targetEntityId==='actor-107002');
 expect(gains.length).toBeGreaterThan(0);const expected=Math.fround(Math.fround(source*1000)/10000);
 const ownHp=r=>r.deltas.filter(row=>row.actionId==='misa-E'&&row.trackKey==='enemyHpDamage').reduce((sum,row)=>sum+row.delta,0);
 const extraHp=r=>hp(r,new Set(r.effects.sourceDamageEvents.filter(row=>row.elementId===199008403&&row.triggerActionId==='misa-E').map(row=>row.hitKey)));
 writeFileSync('work/cn-team-switch/maple-grade-405-control-proof.json',JSON.stringify({source,recipient,expected,gains,ownHp:ownHp(actual.report),zeroOwnHp:ownHp(zero.report),
  extraHp:extraHp(actual.report),zeroExtraHp:extraHp(zero.report),layers:actual.report.effects.layers},null,2)+'\n');
 expect(gains.every(row=>row.actorId==='actor-199008'&&row.valueRaw===expected),JSON.stringify({source,recipient,expected,gains})).toBe(true);
 expect(ownHp(actual.report)).toBeGreaterThan(ownHp(zero.report));expect(extraHp(actual.report)).toBe(extraHp(zero.report));
},90000);
it('preserves remaining lifetime across inheritance and stops the copied listener at expiry',async()=>{
 const result=await run(1,{team:true,spec:[[19900810,0,'H'],['switch',4000,'to-misa'],[10700212,8000,'misa-E',107002],[10700212,40000,'late-E',107002]]});
 expect(result.ok,result.error).toBe(true);const report=result.report;
 const events=report.effects.sourceDamageEvents.filter(row=>row.elementId===199008403);
 const expiry=report.effects.layers.filter(row=>row.elementId===199008401&&/expiry/.test(row.kind));
 writeFileSync('work/cn-team-switch/maple-grade-inherited-expiry-proof.json',JSON.stringify({events,expiry,layers:report.effects.layers,exits:report.playerSwitchExits},null,2)+'\n');
 expect(events.some(row=>row.triggerActionId==='misa-E')).toBe(true);expect(events.some(row=>row.triggerActionId==='late-E')).toBe(false);
 expect(expiry.some(row=>row.timeMs>=24700&&row.timeMs<27000)).toBe(true);
 const oldExit=report.playerSwitchExits.exits.find(row=>row.requestId==='to-misa').leftAtMs;
 const afterExit=events.filter(row=>row.triggerActionId==='misa-E'&&row.timeMs>oldExit);
 expect(afterExit.length).toBeGreaterThan(0);expect(new Set(afterExit.map(row=>row.causedByHitKey)).size).toBe(afterExit.length);
 expect(afterExit.every(row=>row.sourceListenerId.includes('inherit-source'))).toBe(true);
},90000);
for(const grade of [1,2,6])it(`keeps native extra E and cooldown restoration at grade${grade}`,async()=>{
 const result=await run(grade,{spec:[[19900810,0,'H'],[19900812,4000,'E0'],[19900812,8100,'E1']]});
 expect(result.ok,result.error).toBe(true);expect(result.report.mainSkillLifecycles.filter(row=>row.skillId===19900812).map(row=>row.formIndex)).toEqual([0,1]);
 expect(result.report.effects.cooldownModifications.filter(row=>row.setCurrent).map(row=>row.useBasePeriod)).toEqual([false,true]);
},90000);
it('keeps chord damage and base-ATK transfer distinct from the P1 BeforeSkill properties',async()=>{
 const spec=[[19900810,0,'H'],[19900812,4000,'E0'],[19900812,8100,'E1']],records=[];
 for(const firstPassiveStartup of [0,1]){
  const result=await run(2,{firstPassiveStartup,spec});expect(result.ok,result.error).toBe(true);
  const report=result.report,gains=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.applied);
  expect(report.effects.sourceDamageEvents.some(row=>row.elementId===199008403)).toBe(true);expect(gains.some(row=>row.elementId===199008405)).toBe(true);
  expect(gains.filter(row=>[199008314,199008315].includes(row.elementId))).toHaveLength(firstPassiveStartup?4:0);
  records.push({firstPassiveStartup,totals:report.totals,gains,events:report.effects.sourceDamageEvents});
 }
 writeFileSync('work/cn-team-switch/maple-grade-passive-boundary-proof.json',JSON.stringify({records},null,2)+'\n');
},90000);
it('copies remaining lifetime through a return switch and reads Source base ATK while its own dynamic Buff is active',async()=>{
 const spec=[[19900810,0,'H'],['switch',4000,'to-misa'],[10700212,8000,'misa-E',107002],
  ['switch',14000,'back-maple',107002,199008],[19900810,18000,'new-H'],['switch',30000,'to-misa-again'],[10700212,34000,'second-misa-E',107002]];
 const result=await run(2,{team:true,spec});expect(result.ok,result.error).toBe(true);const report=result.report;
 const inherited=report.effects.layers.filter(row=>row.kind==='native-source-element-inherited'&&row.elementId===199008401);
 const properties=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===199008405&&row.applied);
 const events=report.effects.sourceDamageEvents.filter(row=>row.elementId===199008403),source=report.cultivationAttributes.find(row=>row.actorId==='actor-199008').attributes.find(row=>row.id===1).effectiveValue;
 writeFileSync('work/cn-team-switch/maple-grade-roundtrip-base-property-proof.json',JSON.stringify({inherited,properties,events,source,exits:report.playerSwitchExits,layers:report.effects.layers},null,2)+'\n');
 expect(inherited.map(row=>row.targetEntityId)).toEqual(['actor-107002','actor-199008','actor-107002']);
 expect(properties.every(row=>row.valueRaw===Math.fround(Math.fround(source*1000)/10000))).toBe(true);
 expect(properties[0].timeMs).toBeLessThan(4000);expect(properties[0].valueRaw).toBeGreaterThan(0);
 expect(report.playerSwitchExits.exits.find(row=>row.requestId==='to-misa').leftAtMs).toBeGreaterThan(4000);
 expect(properties.find(row=>row.timeMs===4000).valueRaw).toBe(properties[0].valueRaw);
 for(const id of ['new-H','second-misa-E'])expect(events.some(row=>row.triggerActionId===id)).toBe(true);
 const exit=report.playerSwitchExits.exits.find(row=>row.requestId==='to-misa-again').leftAtMs;
 const after=events.filter(row=>row.triggerActionId==='second-misa-E'&&row.timeMs>exit);
 expect(after.length).toBeGreaterThan(0);expect(new Set(after.map(row=>row.causedByHitKey)).size).toBe(after.length);
},90000);
