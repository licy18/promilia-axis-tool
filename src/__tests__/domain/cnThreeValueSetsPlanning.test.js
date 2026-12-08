import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createThreeValueRuntimeStateSnapshots} from '../../simulation/runtime/threeValueRuntimeStateSnapshots';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,loadout={...attributes,effects},sources=new Map();
const read=id=>{if(!sources.has(id))sources.set(id,createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`)),
 d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]));return sources.get(id);};
const ids={12:[1371311,1371411,1371511,1371611],13:[1370911,1371011,1371111,1371211],14:[1464111,1464211,1464311,1464611]},
 gear=(setId,pieces=4)=>ids[setId].slice(0,pieces).map(id=>({id,level:0,quality:0,grade:0}));
const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const baseline=setId=>({...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,
 maxHp:1000000,targetToughness:100000,nativeEquipment:gear(setId)});
const projection=(report,track)=>report.deltas.filter(d=>d.trackKey===track).map(d=>[d.hitKey,d.timeMs,d.delta]);
function run({setId=13,characterId=111001,actions,zero=false,zeroStatic222=false,zeroBreakDefense=false,pieces=4,team,otherBaselines,cultivation={},
  loadoutData=loadout,configureInput}={}){
  const data=zero||zeroStatic222||zeroBreakDefense?structuredClone(loadoutData):loadoutData;
  if(zero&&[13,14].includes(setId)){
    const field=data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===(setId===13?199999112:199999115)).data.fields;
   field.formulaParams.fields.formulaParamValues[0]=field.functionParams[0]=0;
 }else if(zero)for(const e of data.effects.sets.find(p=>p.setId===setId).rules.flatMap(r=>r.effects))for(const m of e.modifiers)m.valueRaw=0;
 if(zeroStatic222){
  const set=data.tables.accessory_set.find(row=>row.id===setId),id=Number(set.skill.split('|').find(t=>t.startsWith('2#')).split('#')[1]),
    level=data.tables.skill_level.find(row=>row.skillId===id&&row.level===1),row=data.tables.skillsub_attrup.find(row=>row.id===level.subSkillId);
  row.attributeList=row.attributeList.split('|').map(t=>t.startsWith('222#')?'222#0':t).join('|');
 }
  if(zeroBreakDefense){
   const field=data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===199999165).data.fields;
   field.formulaParams.fields.formulaParamValues[0]=field.functionParams[0]=0;
  }
 const options={planning,observationMs:60000,teamSlots:(team??[characterId]).map(characterId=>({characterId})),
   baseline:{...baseline(setId),nativeEquipment:gear(setId,pieces),...cultivation},baselinesByCharacter:otherBaselines,
  actions:actions??[skill('E',characterId,characterId*100+12,0),skill('A',characterId,characterId*100+1,2400),
    skill('refresh',characterId,characterId*100+1,5000),skill('late',characterId,characterId*100+1,30000)]};
  const catalog=withCnBossLoadoutReference(data),input=applyCnBossReleaseScope(team?
   createCnTeamPlanningInput(options,team.map(read),catalog,scene.cnCombatContract.automaticBulletBirths):
   createCnCharacterPlanningInput(options,read(characterId),catalog,scene.cnCombatContract.automaticBulletBirths));
  configureInput?.(input);
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 return {result,report,options};
}
const applied=(report,id)=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes(`ast_${id}.asset`)&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));

const teamOverlimitSetOptions=(allyQ=24500,bothWear=false)=>{
 const han=101003,nono=199003,team=[han,nono],
   bare={...baseline(12),nativeLoadout:0,nativeEquipment:[]};
 return {setId:12,characterId:han,team,otherBaselines:{[han]:baseline(12),[nono]:bothWear?baseline(12):bare},
   actions:[skill('Han-Q',han,10100313,0),createCnPlanningSwitchDraft({catalog,id:'to-Nono',actorCharacterId:han,targetCharacterId:nono,startMs:6000}),
     skill('Nono-E',nono,19900312,9000),skill('Nono-Q',nono,19900313,allyQ)]};
};
const teamOverlimitSetLife=report=>report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.elementConfigId===199999108||e.effectId?.includes('ast_199999108.asset'));
const teamEarthHit=report=>report.effects.commonMarkHits.filter(e=>e.element==='earth'&&e.actorId==='actor-199003'&&e.enemyHpDamage>0)
 .map(e=>[e.timeMs,e.enemyHpDamage]);
const neutralTeamOverlimitSet=()=>{
 const data=structuredClone(loadout),
   leaf=data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===199999108).data.fields;
 leaf.formulaParams.fields.formulaParamValues[0]=leaf.functionParams[0]=0;
 return data;
};
it('keeps a team overlimit buff through real switch-out and to its actual scaled expiry',()=>{
 const opts=teamOverlimitSetOptions(),property=199999108;
 const old={...loadout,effects:{...effects,sets:effects.sets.map(p=>{if(p.setId!==12)return p;const copy={...p};delete copy.nativeSkillProperties;return copy;})}};
 const actual=run(opts).report,legacy=run({...opts,loadoutData:old}).report,zero=run({...opts,loadoutData:neutralTeamOverlimitSet()}).report,
   life=teamOverlimitSetLife,expires=report=>life(report).filter(e=>e.type==='EFFECT_EXPIRED').map(e=>e.timeMs),
   left=actual.playerSwitchExits.exits.find(e=>e.actorId==='actor-101003');
 if(process.env.PROMILIA_CAPTURE_TEAM_BATTLE_LIFETIME==='1')
   writeFileSync(`work/cn-team-switch/team-skill-battle-lifetime-${process.env.PROMILIA_BATTLE_LIFETIME_EVIDENCE??'proof'}.json`,
     JSON.stringify({life:life(actual),legacyLife:life(legacy),hits:teamEarthHit(actual),legacyHits:teamEarthHit(legacy),zeroHits:teamEarthHit(zero),
       left,totals:actual.totals,legacyTotals:legacy.totals,zeroTotals:zero.totals,
       pending:actual.pendingDamageActions},null,2)+'\n');
 expect(actual.pendingDamageActions).toEqual([]);expect(left).toMatchObject({entityLeft:true,leftAtMs:8320});
 expect(life(actual).filter(e=>e.type==='EFFECT_REMOVED')).toEqual([]);
 const granted=applied(actual,property);
 expect(granted.map(e=>e.targetId).sort()).toEqual(['actor-101003','actor-199003']);
 for(const e of granted)expect(e).toMatchObject({timeMs:0,sourceIdentity:{
   clearType:66,clearSourceActorId:'actor-101003',clearPolicy:'source-skill-battle-lifetime-reference',
   nativeBeforeSkillEffectsEventId:expect.any(String),elementLifetime:{sourceDurationMs:24000}},
   modifiers:[{attributeId:21,valueRaw:1800,propertyTags:[307,308]}]});
 expect(expires(legacy)).toEqual([24000,24000]);
 expect(expires(actual)).toEqual([28260,28260]);
 expect(teamEarthHit(actual)).toEqual([[26080,640]]);
 expect(teamEarthHit(legacy)).toEqual([[26080,543]]);
 expect(teamEarthHit(zero)).toEqual(teamEarthHit(legacy));
 for(const track of ['enemyToughnessDamage','selfEnergyChange']){
   expect(projection(actual,track)).toEqual(projection(legacy,track));expect(projection(actual,track)).toEqual(projection(zero,track));
 }
},90000);

it('does not keep the team overlimit buff past its scaled deadline or assume missing lifecycle evidence',()=>{
 const late=teamOverlimitSetOptions(34500),expired=run(late).report,lateZero=run({...late,loadoutData:neutralTeamOverlimitSet()}).report;
 const legacyReference=run({...teamOverlimitSetOptions(),configureInput:({cnCombatContract})=>{
   delete cnCombatContract.actionLayerBindings.fixedBattleReference;
   delete cnCombatContract.targetInjections.elementState.battleLifecycleReference;
 }}).report;
 expect(expired.pendingDamageActions).toEqual([]);expect(legacyReference.pendingDamageActions).toEqual([]);
 const expiry=r=>teamOverlimitSetLife(r).filter(e=>e.type==='EFFECT_EXPIRED').map(e=>e.timeMs);
 expect(expiry(expired)).toEqual([27020,27020]);
 expect(teamEarthHit(expired).map(([timeMs])=>timeMs)).toEqual([36080]);
 expect(teamEarthHit(expired)).toEqual(teamEarthHit(lateZero));
 expect(expiry(legacyReference)).toEqual([24000,24000]);
 expect(teamEarthHit(legacyReference)).toEqual([[26080,543]]);
 expect(teamOverlimitSetLife(legacyReference).every(e=>!e.sourceIdentity?.nativeBeforeSkillEffectsEventId)).toBe(true);
 if(process.env.PROMILIA_CAPTURE_TEAM_BATTLE_LIFETIME==='1')
   writeFileSync('work/cn-team-switch/team-skill-battle-lifetime-boundary.json',JSON.stringify({
     lateExpiry:expiry(expired),lateHits:teamEarthHit(expired),lateZeroHits:teamEarthHit(lateZero),
     fallbackExpiry:expiry(legacyReference),fallbackHits:teamEarthHit(legacyReference)},null,2)+'\n');
},90000);

it('refreshes the same team overlimit instance from the next actual wearer without stacking or using the first deadline',()=>{
 const {report}=run(teamOverlimitSetOptions(24500,true)),life=teamOverlimitSetLife(report),
   initial=life.filter(e=>e.type==='EFFECT_APPLIED'),refresh=life.filter(e=>e.type==='EFFECT_REFRESHED'),
   expires=life.filter(e=>e.type==='EFFECT_EXPIRED');
 expect(report.pendingDamageActions).toEqual([]);
 expect(initial).toHaveLength(2);expect(refresh).toHaveLength(2);expect(expires).toHaveLength(2);
 expect(initial.every(e=>e.timeMs===0&&e.sourceIdentity.clearSourceActorId==='actor-101003')).toBe(true);
 expect(refresh.every(e=>e.timeMs===24500&&e.sourceIdentity.clearSourceActorId==='actor-199003'&&e.stackAfter===1)).toBe(true);
 expect(expires.every(e=>e.timeMs>48000&&e.sourceIdentity.clearSourceActorId==='actor-199003')).toBe(true);
},90000);

const heavyTimerGear=level=>(level===1?[[1460511,4]]:level===2?[[1460811,6]]:[[1460511,4],[1460811,6]])
 .map(([id,grade])=>({id,level:0,quality:0,grade}));
const heavyTimerOptions=level=>({characterId:199008,actions:[0,3400,6800,10200,13600].map((ms,i)=>skill(`heavy-${i+1}`,199008,19900810,ms)),
  cultivation:{nativeEquipment:heavyTimerGear(level),firstPassiveStartup:0}});
const gradeProperty=(report,id)=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes(`ast_${id}.asset`));
const criticalWindows=report=>gradeProperty(report,199999179);

it.each([[1,18,300],[2,36,600],[3,55,1000]])('uses the real grade %s skill starts and non-refreshing timed crit grant',(level,mastery,critical)=>{
 const {report}=run(heavyTimerOptions(level)),layers=applied(report,199999177),windows=criticalWindows(report),
   grants=windows.filter(e=>e.type==='EFFECT_APPLIED'),expires=windows.filter(e=>e.type==='EFFECT_EXPIRED');
 expect(report.pendingDamageActions).toEqual([]);
 expect(report.cultivationAttributes[0].loadout.equipment.mergedSkillEntries.find(e=>e.skillEntryId===1024)?.level).toBe(level);
 expect(layers.map(e=>e.stackAfter)).toEqual([1,2,3,4,4]);
 expect(layers.every(e=>e.modifiers[0].valueRaw===mastery&&e.sourceIdentity.nativeBeforeSkillEffectsEventId)).toBe(true);
 const polls=report.effects.layers.filter(e=>e.elementId===199999178&&e.kind==='native-owner-time-trigger');
 expect(polls.some(e=>e.timeMs>layers[2].timeMs&&e.timeMs<layers[3].timeMs&&!e.passed)).toBe(true);
 expect(grants).toHaveLength(2);expect(expires).toHaveLength(2);
 expect(grants[0].timeMs).toBe(polls.find(e=>e.passed).timeMs);
 expect(grants[0].timeMs).toBeGreaterThanOrEqual(layers[3].timeMs);
 expect(grants[1].timeMs).toBeGreaterThan(expires[0].timeMs);
 expect(windows.some(e=>e.type==='EFFECT_REFRESHED')).toBe(false);
 expect(grants.every(e=>e.targetId==='actor-199008'&&e.modifiers[0].valueRaw===critical&&
   e.sourceIdentity.timeTrigger.policy==='source-owner-time-loop-property-reference')).toBe(true);
 expect(report.effects.layers.some(e=>e.elementId===199999179&&e.blocked&&e.timeMs<expires[0].timeMs)).toBe(true);
 if(process.env.PROMILIA_CAPTURE_OWNED_TIMER_PROOFS==='1'&&level===3)
   writeFileSync('work/cn-team-switch/team-owned-layer-timer-core-proof.json',JSON.stringify({layers,windows,polls},null,2)+'\n');
},60000);

it('delivers the final finite skill grant and clears its own child on the element sweep, without inventing more casts',()=>{
 const data=structuredClone(loadout);
 data.effects.nativeElementDefinitions.find(o=>o.data.fields.elementConfigId===199999176).data.fields.triggerCounter=2;
 const {report}=run({...heavyTimerOptions(1),loadoutData:data}),life=gradeProperty(report,199999177);
 expect(life.map(e=>[e.type,e.timeMs,e.stackAfter])).toEqual([
   ['EFFECT_APPLIED',0,1],['EFFECT_REFRESHED',3400,2],['EFFECT_REMOVED',3400,0]]);
 expect(life.at(-1).sourceIdentity.clearTrigger).toBe('source-trigger-counter-complete');
 expect(life.at(-1).sourceSequencePath.slice(0,4)).toEqual([170,4,0,1]);
 expect(criticalWindows(report)).toEqual([]);
},60000);

it('reads layers on the wearer who actually cast, even with a second equipped teammate',()=>{
 const {actions,cultivation}=heavyTimerOptions(3),maple=199008,xiaoyu=101010;
 const options={team:[maple,xiaoyu],actions:[...actions.slice(0,4),
   createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:maple,targetCharacterId:xiaoyu,startMs:14200}),
   skill('xiaoyu-H',xiaoyu,10101010,16400)],
   otherBaselines:Object.fromEntries([maple,xiaoyu].map(id=>[id,{...baseline(13),...cultivation}]))};
 const {report}=run(options),crit=criticalWindows(report).filter(e=>e.type==='EFFECT_APPLIED'),
   layers=applied(report,199999177);
 expect(report.pendingDamageActions).toEqual([]);
 expect(layers.filter(e=>e.targetId==='actor-199008').map(e=>e.stackAfter)).toEqual([1,2,3,4]);
 expect(layers.filter(e=>e.targetId==='actor-101010').map(e=>e.stackAfter)).toEqual([1]);
 expect(crit.map(e=>e.targetId)).toEqual(['actor-199008']);
 expect(criticalWindows(report).find(e=>e.type==='EFFECT_EXPIRED').timeMs).toBeGreaterThan(16400);
},90000);

it('changes an actual Wind overlimit critical roll through the timed grade effect',()=>{
 const data=structuredClone(loadout);
 data.effects.gradeSkills.find(p=>p.skillEntryId===1024&&p.level===3).overrides.find(r=>r.elementId===199999179).valueParam='1#0|7#10000';
 const options={characterId:101010,cultivation:{grade:6,nativeEquipment:heavyTimerGear(3)},
   actions:[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],
     [10101010,7640],[10101001,8740],[10101001,10040],[10101001,11480],[10101010,12380]]
     .map(([id,ms],i)=>skill(`wind-${i}`,101010,id,ms)),
   configureInput:input=>{input.cnCombatContract.targetInjections.contextsByActor['actor-101010'].damage.criticalRandom=0.24;}};
 const actual=run(options),neutral=run({...options,loadoutData:data});
 const trace=(result,hitKey)=>result.trace.cnCombat.threeValue.snapshots.find(s=>s.trackKey==='enemyHpDamage'&&s.hitKey===hitKey)
   ?.runtimeCalculatorInvocation.output.calculationTrace;
 const wind=actual.report.effects.commonMarkHits.filter(e=>e.element==='wind'&&e.enemyHpDamage>0);
 const differences=wind.map(e=>{const at=trace(actual.result,e.hitKey),zt=trace(neutral.result,e.hitKey),
   delta=actual.report.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===e.hitKey)?.delta,
   zero=neutral.report.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.hitKey===e.hitKey)?.delta;
   return {timeMs:e.timeMs,delta,zero,actual:at?.find(p=>p.name==='native-mastery-critical-property'),
     neutral:zt?.find(p=>p.name==='native-mastery-critical-property')};});
 if(process.env.PROMILIA_CAPTURE_OWNED_TIMER_PROOFS==='1')
   writeFileSync('work/cn-team-switch/team-owned-layer-timer-overlimit-proof.json',
     JSON.stringify({differences,windows:criticalWindows(actual.report)},null,2)+'\n');
 expect(actual.report.pendingDamageActions).toEqual([]);
 expect(differences.some(r=>r.delta>r.zero&&Math.abs(r.actual?.value-r.neutral?.value-0.1)<0.0001)).toBe(true);
 for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(actual.report,track)).toEqual(projection(neutral.report,track));
},90000);

const breakGear=({accessory=1463611,accessoryGrade=6}={})=>[1468411,1464111,1464211,accessory]
 .map((id,index)=>({id,level:0,quality:0,grade:index===3?accessoryGrade:6}));
const breakCallbacks=report=>report.effects.targetElements.filter(e=>e.elementId===199999164&&e.kind==='target-source-event-trigger'&&e.passed);

it('binds gear grade ten to a live enemy break and keeps the defense effect after the short registration refreshes',()=>{
 const options={actions:[skill('E',111001,11100112,820)],
   cultivation:{nativeEquipment:breakGear(),targetToughness:30,targetDefense:1000,initialEnergy:0}};
 const a=run(options).report,z=run({...options,zeroBreakDefense:true}).report,
  weak=a.targetWeakBreak.transitions.find(e=>e.to==='breaking'),callbacks=breakCallbacks(a);
 expect(a.cultivationAttributes[0].loadout.equipment.mergedSkillEntries.find(e=>e.skillEntryId===1011)?.level).toBe(10);
 expect(a.pendingDamageActions).toEqual([]);
 expect(callbacks).toHaveLength(1);
 expect(callbacks[0]).toMatchObject({causedByHitKey:weak.causedByHitKey,targetEntityId:'target',
   actorId:'actor-111001',registeredAtMs:20,timeMs:1020,registeredUntilMs:1020});
 const life=a.effects.loadoutLifecycle.filter(e=>e.effectId.includes('ast_199999165.asset'));
 expect(life.map(e=>e.type)).toEqual(['EFFECT_APPLIED','EFFECT_EXPIRED']);
 expect(life[0]).toMatchObject({targetId:'target',actorId:'actor-111001',modifiers:[{attributeId:3,valueRaw:-1500}],
   sourceIdentity:{nativeTargetBreakEventId:callbacks[0].nativeTargetBreakEventId,targetBreakListenerId:callbacks[0].targetBreakListenerId}});
 expect(life[1].sourceIdentity).toMatchObject({targetRemovalReason:'source-lifetime',elementLifetime:{sourceDurationMs:24000}});
 expect(life[1].timeMs).toBeGreaterThan(callbacks[0].registeredUntilMs+20000);
 const ah=projection(a,'enemyHpDamage'),zh=projection(z,'enemyHpDamage');
 expect(ah[0]).toEqual(zh[0]);expect(ah.some((row,i)=>row[2]>zh[i][2])).toBe(true);
 for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(a,track)).toEqual(projection(z,track));
 if(process.env.PROMILIA_CAPTURE_BREAK_LISTENER_PROOFS==='1')writeFileSync('work/cn-team-switch/team-target-break-core-proof.json',
   JSON.stringify({callbacks,life,weak,actual:ah,neutral:zh,totals:a.totals,neutralTotals:z.totals},null,2)+'\n');
},60000);

it('does not emit a defense grant from registration alone or from an equipped grade below its trigger threshold',()=>{
 const options={actions:[skill('E',111001,11100112,820)],cultivation:{nativeEquipment:breakGear(),targetToughness:100000}};
 const noBreak=run(options).report,below=run({...options,cultivation:{nativeEquipment:breakGear({accessoryGrade:2}),targetToughness:30}}).report;
 expect(noBreak.targetWeakBreak.transitions).toEqual([]);
 expect(below.targetWeakBreak.transitions.some(e=>e.to==='breaking')).toBe(true);
 expect(below.cultivationAttributes[0].loadout.equipment.mergedSkillEntries.find(e=>e.skillEntryId===1011)?.level).toBe(9);
 for(const r of [noBreak,below])expect(applied(r,199999165)).toEqual([]);
},60000);

it('keeps the two wearers registered separately and covers the same enemy defense effect once per actual callback',()=>{
 const equipment=breakGear({accessory:1464511}),options={team:[111001,101010],
   actions:[skill('E',111001,11100112,1100),createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:111001,targetCharacterId:101010,startMs:6000}),
     skill('ally-E',101010,10101012,9000)],
   cultivation:{targetToughness:30,targetDefense:1000},
   otherBaselines:Object.fromEntries([111001,101010].map(id=>[id,{...baseline(14),targetToughness:30,targetDefense:1000,nativeEquipment:equipment}]))};
 const {report,result}=run(options),callbacks=breakCallbacks(report);
 expect(report.cultivationAttributes.map(e=>e.loadout.equipment.mergedSkillEntries.find(s=>s.skillEntryId===1011)?.level)).toEqual([11,11]);
 expect(callbacks.map(e=>e.actorId)).toEqual(['actor-111001','actor-101010']);
 expect(new Set(callbacks.map(e=>e.causedByHitKey)).size).toBe(1);
 expect(callbacks.every(e=>e.registeredAtMs>20)).toBe(true);
 const active=resolveActiveEffectsAt(result.simulation.effectTimeline,9000,{targetKind:'enemy',targetId:'target',calculatorOnly:true})
  .filter(e=>e.effectId.includes('199999165'));
 expect(active).toEqual([expect.objectContaining({stacks:1,sourceActorId:'actor-101010'})]);
},90000);

it('keeps the enemy break listeners of a switched-out hero when their teammate actually breaks the Boss',()=>{
 const falan=111001,xiaoyu=101010,team=[falan,xiaoyu],threshold=505,
   actor=id=>`actor-${id}`,baselineFor=id=>({...baseline(14),targetToughness:threshold,targetDefense:1000,
     nativeEquipment:id===falan?breakGear():[]}),
   options={team,cultivation:{targetToughness:threshold,targetDefense:1000},
     otherBaselines:Object.fromEntries(team.map(id=>[id,baselineFor(id)])),
     actions:[skill('falan-E',falan,11100112,0),createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',
       actorCharacterId:falan,targetCharacterId:xiaoyu,startMs:6000}),skill('ally-E',xiaoyu,10101012,9000),
       skill('both-A',xiaoyu,10101001,12000),skill('gear-only-A',xiaoyu,10101001,21500),skill('late-A',xiaoyu,10101001,37000)]};
 const zeroFalanProperty=({cnCombatContract:{targetInjections}})=>{
   const original=targetInjections.objects.find(o=>o.data.fields.elementConfigId===111001512),leaf=structuredClone(original),f=leaf.data.fields;
   f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
   targetInjections.objects=targetInjections.objects.map(o=>o===original?leaf:o);
 };
 const {report}=run(options),roleOnly=run({...options,zeroBreakDefense:true}).report,
   gearOnly=run({...options,configureInput:zeroFalanProperty}).report,
   neither=run({...options,configureInput:zeroFalanProperty,zeroBreakDefense:true}).report,
   comparisons={both:report,roleOnly,gearOnly,neither},breaking=report.targetWeakBreak.transitions.find(e=>e.to==='breaking'),
   exit=report.playerSwitchExits.exits.find(e=>e.actorId===actor(falan)),
   listener=report.effects.targetElements.filter(e=>[111001510,199999164].includes(e.elementId)&&e.kind==='target-source-event-trigger'&&e.passed),
   targetEvents=report.effects.targetElements.filter(e=>[111001512,199999165].includes(e.elementId)&&e.kind==='target-property-apply'),
   hp=(r,id)=>r.deltas.filter(e=>e.trackKey==='enemyHpDamage'&&e.actionId===id).reduce((sum,e)=>sum+e.delta,0),
   actionHp=Object.fromEntries(Object.entries(comparisons).map(([key,r])=>[key,Object.fromEntries(
     ['both-A','gear-only-A','late-A'].map(id=>[id,hp(r,id)]))]));
 if(process.env.PROMILIA_CAPTURE_BREAK_LISTENER_PROOFS==='1')writeFileSync('work/cn-team-switch/team-break-after-switch-proof.json',
   JSON.stringify({threshold,exit,breaking,listener,targetEvents,actionHp,comparisons:Object.fromEntries(Object.entries(comparisons).map(([key,r])=>[key,{
     totals:r.totals,breakingHit:r.deltas.find(e=>e.hitKey===breaking?.causedByHitKey&&e.trackKey==='enemyHpDamage'),pending:r.pendingDamageActions}]))},null,2)+'\n');
 expect(exit?.entityLeft).toBe(true);expect(breaking.timeMs).toBeGreaterThan(exit.leftAtMs);
 expect(report.deltas.find(e=>e.hitKey===breaking.causedByHitKey&&e.trackKey==='enemyToughnessDamage'))
   .toMatchObject({actionId:'ally-E',actorId:actor(xiaoyu)});
 expect(listener.map(e=>e.elementId)).toEqual([111001510,199999164]);
 for(const e of listener)expect(e).toMatchObject({actorId:actor(falan),attackerEntityId:actor(xiaoyu),timeMs:breaking.timeMs,
   causedByHitKey:breaking.causedByHitKey});
 expect(listener[1].registeredAtMs).toBeGreaterThan(exit.leftAtMs);
 expect(targetEvents.map(e=>[e.elementId,e.valueRaw,e.lifetime?.expiresAtMs])).toEqual([
   [111001512,-1500,breaking.timeMs+10000],[199999165,-1500,breaking.timeMs+24000]]);
 const breakingHp=r=>r.deltas.find(e=>e.hitKey===breaking.causedByHitKey&&e.trackKey==='enemyHpDamage')?.delta;
 expect(breakingHp(report)).toBeGreaterThan(0);
 for(const r of Object.values(comparisons)){
   expect(breakingHp(r)).toBe(breakingHp(report));expect(r.pendingDamageActions).toEqual([]);
   expect(r.targetWeakBreak.transitions).toEqual(report.targetWeakBreak.transitions);
   for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(r,track)).toEqual(projection(report,track));
 }
 for(const only of [actionHp.roleOnly,actionHp.gearOnly]){
   expect(actionHp.both['both-A']).toBeGreaterThan(only['both-A']);
   expect(only['both-A']).toBeGreaterThan(actionHp.neither['both-A']);
 }
 expect(actionHp.both['gear-only-A']).toBe(actionHp.gearOnly['gear-only-A']);
 expect(actionHp.roleOnly['gear-only-A']).toBe(actionHp.neither['gear-only-A']);
 expect(actionHp.both['gear-only-A']).toBeGreaterThan(actionHp.neither['gear-only-A']);
 expect(actionHp.both['late-A']).toBeGreaterThan(0);
 for(const row of Object.values(actionHp))expect(row['late-A']).toBe(actionHp.neither['late-A']);
},120000);

it('reapplies the switched-out Hero and gear properties after the Boss recovers and breaks again',()=>{
 const falan=111001,xiaoyu=101010,team=[falan,xiaoyu],threshold=76,actor=id=>`actor-${id}`;
 const owner={...baseline(14),targetToughness:threshold,targetDefense:1000,nativeEquipment:breakGear()};
 const options={team,cultivation:{targetToughness:threshold,targetDefense:1000},
   otherBaselines:{[falan]:owner,[xiaoyu]:{...owner,nativeEquipment:[]}},
   actions:[skill('falan-E',falan,11100112,0),createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',
     actorCharacterId:falan,targetCharacterId:xiaoyu,startMs:6000}),
     skill('between-A',xiaoyu,10101001,29000),skill('ally-E',xiaoyu,10101012,32000),
     skill('after-second-A',xiaoyu,10101001,36000)]};
 const zeroFalanProperty=({cnCombatContract:{targetInjections}})=>{
   const original=targetInjections.objects.find(o=>o.data.fields.elementConfigId===111001512),leaf=structuredClone(original),f=leaf.data.fields;
   f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
   targetInjections.objects=targetInjections.objects.map(o=>o===original?leaf:o);
 };
 const {report}=run(options),neutral=run({...options,zeroBreakDefense:true,configureInput:zeroFalanProperty}).report;
 const transitions=report.targetWeakBreak.transitions,breaks=transitions.filter(row=>row.to==='breaking');
 const listener=report.effects.targetElements.filter(e=>[111001510,199999164].includes(e.elementId)&&e.kind==='target-source-event-trigger'&&e.passed);
 const properties=report.effects.targetElements.filter(e=>[111001512,199999165].includes(e.elementId)&&e.kind==='target-property-apply');
 const hp=(r,id)=>r.deltas.filter(e=>e.trackKey==='enemyHpDamage'&&e.actionId===id).reduce((n,e)=>n+e.delta,0);
 const hits=r=>Object.fromEntries(['between-A','after-second-A'].map(id=>[id,hp(r,id)]));
 const hitHp=(r,key)=>r.deltas.find(e=>e.hitKey===key&&e.trackKey==='enemyHpDamage')?.delta;
 const exit=report.playerSwitchExits.exits.find(e=>e.actorId===actor(falan));
 if(process.env.PROMILIA_CAPTURE_REPEAT_BREAK_PROOF==='1')writeFileSync('work/cn-team-switch/repeat-target-break-proof.json',
   JSON.stringify({threshold,exit,transitions,listener,properties,worldTimeScale:report.worldTimeScale,actualHp:hits(report),neutralHp:hits(neutral),
     breakingHp:breaks.map(e=>[hitHp(report,e.causedByHitKey),hitHp(neutral,e.causedByHitKey)]),
     pending:report.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
 expect(breaks.map(e=>e.attackerEntityId)).toEqual([actor(falan),actor(xiaoyu)]);
 const [first,second]=breaks;
 expect(exit).toMatchObject({entityLeft:true});expect(second.timeMs).toBeGreaterThan(exit.leftAtMs);
 expect(transitions.some(e=>e.to==='none'&&e.timeMs>first.timeMs&&e.timeMs<second.timeMs)).toBe(true);
 for(const breaking of breaks){
   // The timed gear receiver registers before the first attack, then
   // registers again after the original Hero listener on the next break.
   // The source durations stay 24s/10s; the target clock stops during
   // the switch-in, so the first application expires 1s later on the axis.
   const definitions=breaking===first?[[199999164,199999165,24000,25520],[111001510,111001512,10000,11520]]:
     [[111001510,111001512,10000,43000],[199999164,199999165,24000,57000]];
   expect(listener.filter(e=>e.causedByHitKey===breaking.causedByHitKey).map(e=>[e.elementId,e.actorId,e.attackerEntityId])).toEqual(
     definitions.map(([id])=>[id,actor(falan),breaking.attackerEntityId]));
   expect(properties.filter(e=>e.timeMs===breaking.timeMs).map(e=>[e.elementId,e.valueRaw,e.lifetime.sourceDurationMs,e.lifetime.expiresAtMs])).toEqual(
     definitions.map(([,id,duration,expires])=>[id,-1500,duration,expires]));
   expect(hitHp(report,breaking.causedByHitKey)).toBe(hitHp(neutral,breaking.causedByHitKey));
 }
 expect(hp(report,'between-A')).toBeGreaterThan(0);expect(hp(report,'between-A')).toBe(hp(neutral,'between-A'));
 expect(hp(report,'after-second-A')).toBeGreaterThan(hp(neutral,'after-second-A'));
 expect(neutral.targetWeakBreak.transitions).toEqual(transitions);
 for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(report,track)).toEqual(projection(neutral,track));
 expect(report.pendingDamageActions).toEqual([]);expect(neutral.pendingDamageActions).toEqual([]);
},90000);

it('keeps the renewed gear defense after its original deadline when a teammate breaks again',()=>{
 const falan=111001,xiaoyu=101010,threshold=76,owner={...baseline(14),targetToughness:threshold,targetDefense:1000,nativeEquipment:breakGear()};
 const options={team:[falan,xiaoyu],cultivation:{targetToughness:threshold,targetDefense:1000},
   otherBaselines:{[falan]:owner,[xiaoyu]:{...owner,nativeEquipment:[]}},
   actions:[skill('falan-E',falan,11100112,0),createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',
     actorCharacterId:falan,targetCharacterId:xiaoyu,startMs:6000}),
     skill('after-recovery-A',xiaoyu,10101001,14500),skill('ally-E',xiaoyu,10101012,17500),
     skill('after-original-expiry-A',xiaoyu,10101001,31500),skill('after-renewed-expiry-A',xiaoyu,10101001,46000)]};
 const {report}=run(options),neutral=run({...options,zeroBreakDefense:true}).report;
 const transitions=report.targetWeakBreak.transitions,breaks=transitions.filter(e=>e.to==='breaking'),
   gear=report.effects.targetElements.filter(e=>e.elementId===199999165),
   grants=gear.filter(e=>e.kind==='target-property-apply'),removed=gear.filter(e=>e.kind==='target-element-remove'),
   listeners=breakCallbacks(report),role=report.effects.targetElements.filter(e=>e.kind==='target-property-apply'&&e.elementId===111001512);
 const hp=(r,actionId)=>r.deltas.filter(d=>d.actionId===actionId&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
 const hits=r=>Object.fromEntries(['after-recovery-A','after-original-expiry-A','after-renewed-expiry-A'].map(id=>[id,hp(r,id)]));
 const exit=report.playerSwitchExits.exits.find(e=>e.actorId==='actor-111001');
 if(process.env.PROMILIA_CAPTURE_OVERLAPPING_BREAK_PROOF==='1')writeFileSync('work/cn-team-switch/overlapping-target-break-proof.json',
   JSON.stringify({exit,transitions,listeners,grants,removed,role,actualHp:hits(report),neutralHp:hits(neutral),
     totals:report.totals,pending:report.pendingDamageActions,wholeRosterAccepted:false},null,2)+'\n');
 expect(breaks.map(e=>e.attackerEntityId)).toEqual(['actor-111001','actor-101010']);
 const [first,second]=breaks;
 expect(exit).toMatchObject({entityLeft:true});expect(second.timeMs).toBeGreaterThan(exit.leftAtMs);
 expect(transitions.some(e=>e.to==='none'&&e.timeMs>first.timeMs&&e.timeMs<second.timeMs)).toBe(true);
 expect(listeners.map(e=>[e.actorId,e.causedByHitKey])).toEqual(breaks.map(e=>['actor-111001',e.causedByHitKey]));
 expect(grants.map(e=>[e.timeMs,e.valueRaw,e.before,e.after])).toEqual([[first.timeMs,-1500,0,1],[second.timeMs,-1500,1,1]]);
 const [original,renewed]=grants.map(e=>e.lifetime.expiresAtMs);
 expect(second.timeMs).toBeLessThan(original);expect(original).toBeLessThan(31500);expect(renewed).toBeGreaterThan(31500);
 expect(renewed).toBeLessThan(46000);expect(renewed).toBe(second.timeMs+24000);
 expect(removed.map(e=>[e.timeMs,e.reason])).toEqual([[second.timeMs,'cover-replaced'],[renewed,'source-lifetime']]);
 expect(role).toHaveLength(2);expect(role[1].lifetime.expiresAtMs).toBeLessThan(31500);
 expect(transitions.some(e=>e.to==='none'&&e.timeMs>second.timeMs&&e.timeMs<31500)).toBe(true);
 expect(hp(report,'after-original-expiry-A')).toBeGreaterThan(hp(neutral,'after-original-expiry-A'));
 expect(hp(report,'after-renewed-expiry-A')).toBeGreaterThan(0);
 expect(hp(report,'after-renewed-expiry-A')).toBe(hp(neutral,'after-renewed-expiry-A'));
 expect(neutral.targetWeakBreak.transitions).toEqual(transitions);
 for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(report,track)).toEqual(projection(neutral,track));
 expect(report.pendingDamageActions).toEqual([]);expect(neutral.pendingDamageActions).toEqual([]);
},90000);

it('uses ordinary hits and the actual light consume for both equipment grade skills',()=>{
 const id=101010,actions=[skill('Q',id,10101013,0),skill('A',id,10101001,9000)],
  {report}=run({characterId:id,cultivation:{grade:6,nativeEquipment:[1468911,1460911,1460411,1460611].map(id=>({id,level:0,quality:0,grade:6})),
    soulessenceId:10044,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0},actions});
 expect(report.pendingDamageActions).toEqual([]);
 const selection=report.cultivationAttributes[0].loadout;
 expect(selection?.effectReferences?.map(e=>[e.skillEntryId,e.skillId]),JSON.stringify(selection?.equipment?.items?.map(a=>
   [a.selection?.id,a.item?.subAttr,a.skillEntries?.map(s=>[s.skill?.skillEntryId,s.locked])]))).toContainEqual([1001,19991001]);
 for(const [skillId,elementId,phase,attributeId] of [[19991001,199999151,'after-hp-and-weakness',21],
     [19991004,199999190,'after-hp-and-weakness',231]]){
   const grant=applied(report,elementId)[0];
   expect(grant,`技能 ${skillId}：${JSON.stringify(report.effects.equipment.filter(e=>e.skillId===skillId)
     .map(e=>[e.timeMs,e.damageSkillId,e.passed,e.reason]))}`).toBeDefined();
   expect(grant.modifiers).toContainEqual(expect.objectContaining({attributeId}));
   expect(grant.sourceIdentity.calculationPhase).toBe(phase);
   expect(report.effects.equipment).toContainEqual(expect.objectContaining({skillId,passed:true,
     hitKey:grant.sourceIdentity.causedByHitKey,nativeDamagePropertyEventId:grant.sourceIdentity.nativeDamagePropertyEventId}));
 }
 const light=report.effects.commonMarkHits.find(h=>h.kind==='consumed'&&h.element==='light');
 expect(light).toBeDefined();
 expect(report.effects.equipment).toContainEqual(expect.objectContaining({skillId:1900550,hitKey:light.hitKey,passed:false}));
},45000);

it('applies the actual thunder-tag soul before the triggering HP and reads its owned value',()=>{
 const id=112001,{report}=run({characterId:id,cultivation:{nativeEquipment:[],soulessenceId:10130,
   soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:4},actions:[skill('A',id,11200101,0),skill('E',id,11200112,4000)]});
 const effect=applied(report,19002802)[0];
 expect(effect?.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:expect.any(String),skillLevel:5,calculationPhase:'before-output'});
 expect(report.effects.equipment).toContainEqual(expect.objectContaining({skillId:1900280,passed:true,hitKey:effect.sourceIdentity.causedByHitKey}));
 expect(report.pendingDamageActions).toEqual([]);
},45000);

it.each([13,14])('uses static 222 with actual native SkillInfo in the real two-piece set %i',setId=>{
 const a=run({setId,pieces:2}),z=run({setId,pieces:2,zeroStatic222:true});
 const weak=projection(a.report,'enemyToughnessDamage'),neutral=projection(z.report,'enemyToughnessDamage');
 const raw=r=>r.result.compilation.scenario.actors[0].cnCultivationAttributes.attributes.find(a=>a.id===222).effectiveValue;
 expect(raw(a)).toBe(11500);expect(raw(z)).toBe(10000);
 expect(weak[0][2]).toBeGreaterThan(neutral[0][2]);expect(weak.map(r=>r.slice(0,2))).toEqual(neutral.map(r=>r.slice(0,2)));
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 const trace=a.result.trace.cnCombat.threeValue.snapshots.find(s=>s.trackKey==='enemyToughnessDamage').runtimeCalculatorInvocation.output.calculationTrace;
 expect(trace).toContainEqual(expect.objectContaining({name:'source-weakness-skill-info',hasSkillInfo:true,skillTags:[3]}));
 expect(a.report.pendingDamageActions).toEqual([]);
},45000);

it('skips static and live 222 for an explicit zero-SkillInfo reference weakness packet',()=>{
 const actual=run({pieces:2}),s=actual.result.compilation.scenario,actor=s.actors[0],p={hitKey:'zero-skill-weakness',actorId:actor.id,actionId:'E',targetId:s.enemy.id,
  timeMs:200,sourceSequencePath:[10,0],sourceIdentity:{asset:'reference/zero-skill-weakness.asset',localId:'0',skillId:0},
  weakness:{breakValue:100,weakBreakDamageRate:10000,appliedSkillPropertyIds:[222]}},
  contract={rulesetId:s.rulesetId,build:s.build,shieldPolicy:'none',packets:[p],nativeSkillBindings:actual.result.compilation.input.cnCombatContract.nativeSkillBindings,
   markTransitions:[{id:'declared-earth',element:'earth',count:5,timeMs:0,sourceActionId:'E',sourceActorId:actor.id,sourceSequencePath:[0],
     sourceIdentity:{asset:'reference/earth-gain.asset',localId:'0'}}]},
  binding=createCnCombatTimelineAdapter({scenario:s,contract}),delta={id:'zero-weak',actorId:actor.id,actionId:'E',hitKey:p.hitKey,timeMs:200,
   trackKey:'enemyToughnessDamage',delta:0,applied:true,mechanismContext:{action:{actionId:'E',actorId:actor.id,targetId:s.enemy.id},
     hit:{hitKey:p.hitKey,timeMs:200},ownership:{energyOwnerActorId:actor.id,targetEnemyId:s.enemy.id}}},
  result=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta],threeValueMechanicsAdapterRegistry:binding.registry});
 expect(result.runtimeDeltas[0].delta).toBe(100);
},45000);

it('adds Cuofeng break value after the current weakness output, caps at ten and refreshes expiry at capacity',()=>{
 const a=run(),z=run({zero:true}),life=applied(a.report,199999112),weak=projection(a.report,'enemyToughnessDamage'),neutral=projection(z.report,'enemyToughnessDamage');
 if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')
  writeFileSync('work/cn-team-switch/three-value-sets-cuofeng-proof.json',JSON.stringify({actual:a.report,neutralTotals:z.report.totals,neutralWeakness:neutral},null,2)+'\n');
 expect(life.length).toBeGreaterThan(10);expect(Math.max(...life.map(e=>e.stackAfter))).toBe(10);
 expect(life[0].sourceIdentity).toMatchObject({nativeDamagePropertyEventId:expect.any(String),causedByHitKey:weak[0][0],
   calculationPhase:'after-hp-and-weakness'});
 expect(life.some(e=>e.stackBefore===10&&e.stackAfter===10)).toBe(true);
 expect(weak[0]).toEqual(neutral[0]);expect(weak.some((row,i)=>row[2]>neutral[i][2])).toBe(true);
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 const prior=life.filter(e=>e.timeMs<30000).at(-1),expiry=a.report.effects.loadoutLifecycle.find(e=>e.effectId.includes('199999112')&&e.type==='EFFECT_EXPIRED');
 expect(expiry.timeMs).toBe(prior.timeMs+15000);
 const late=a.report.deltas.find(d=>d.actionId==='late'&&d.trackKey==='enemyToughnessDamage');
 expect(late.delta).toBe(z.report.deltas.find(d=>d.hitKey===late.hitKey&&d.trackKey===late.trackKey).delta);
 expect(a.report.pendingDamageActions).toEqual([]);expect(a.report.wholeCharacterAccepted).toBe(false);
},60000);

it('places Shadow 202 on the actual enemy, changes later weakness and expires without changing HP/SP',()=>{
 const a=run({setId:14}),z=run({setId:14,zero:true}),life=applied(a.report,199999115),weak=projection(a.report,'enemyToughnessDamage'),neutral=projection(z.report,'enemyToughnessDamage');
 if(process.env.PROMILIA_CAPTURE_DAMAGE_TARGET_PROOFS==='1')
  writeFileSync('work/cn-team-switch/team-hit-target-single-proof.json',JSON.stringify({actual:a.report,neutralTotals:z.report.totals,neutralWeakness:neutral},null,2)+'\n');
 expect(life.length).toBeGreaterThan(0);expect(life.every(e=>e.targetKind==='enemy'&&e.targetId==='target')).toBe(true);
 expect(life.every(e=>e.modifiers.some(m=>m.attributeId===202&&m.valueRaw===3000))).toBe(true);
 const receipts=a.report.effects.equipment.filter(e=>e.setId===14&&e.passed);
 expect(receipts).toHaveLength(life.length);
 for(const e of life)expect(e.sourceIdentity).toMatchObject({clearType:66,calculationPhase:'after-hp-and-weakness',
   nativeDamagePropertyEventId:receipts.find(row=>row.hitKey===e.sourceIdentity.causedByHitKey)?.nativeDamagePropertyEventId});
 expect(receipts.every(e=>typeof e.nativeDamagePropertyEventId==='string')).toBe(true);
 const expires=a.report.effects.loadoutLifecycle.find(e=>e.effectId===life[0].effectId&&e.type==='EFFECT_EXPIRED');
 expect(expires?.sourceIdentity).toMatchObject({targetRemovalReason:'source-lifetime',elementLifetime:{sourceDurationMs:24000,expiresAtMs:expires?.timeMs}});
 expect(a.report.effects.targetElements.some(e=>e.kind==='target-property-apply'&&e.elementId===199999115)).toBe(true);
 expect(weak[0]).toEqual(neutral[0]);expect(weak.some((row,i)=>row[2]>neutral[i][2])).toBe(true);
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 expect(a.report.deltas.filter(d=>d.actionId==='late'&&d.trackKey==='enemyToughnessDamage').map(d=>d.delta))
  .toEqual(z.report.deltas.filter(d=>d.actionId==='late'&&d.trackKey==='enemyToughnessDamage').map(d=>d.delta));
 expect(a.report.pendingDamageActions).toEqual([]);
},60000);

it('uses the acquired Maple E SkillInfo on a teammate normal Light callback for Shadow',()=>{
 const other={...baseline(14),nativeLoadout:0,nativeEquipment:[]},actions=[skill('Maple-E',199008,19900812,0),
  createCnPlanningSwitchDraft({catalog,id:'to-F',actorCharacterId:199008,targetCharacterId:111001,startMs:6000}),
  skill('F-A',111001,11100101,10000),skill('F-next-A',111001,11100101,13000)],
  options={setId:14,team:[199008,111001],actions,otherBaselines:{199008:other,111001:baseline(14)}},
  a=run(options),z=run({...options,zero:true});
 const light=a.report.effects.commonMarkHits.find(h=>h.kind==='light-held'&&['F-A','F-next-A'].includes(h.actionId));expect(light).toBeDefined();
 const event=a.report.effects.equipment.find(e=>e.hitKey===light.hitKey&&e.eventType===2);
 expect(event).toMatchObject({actorId:'actor-111001',damageSkillId:19900812,skillTags:[3],passed:true});
 expect(applied(a.report,199999115).some(e=>e.timeMs===light.timeMs)).toBe(true);
 expect(a.report.totals.enemyToughnessDamage).toBeGreaterThan(z.report.totals.enemyToughnessDamage);
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 if(process.env.PROMILIA_CAPTURE_DAMAGE_TARGET_PROOFS==='1')
  writeFileSync('work/cn-team-switch/team-hit-target-light-proof.json',JSON.stringify({actual:a.report,neutralWeakness:projection(z.report,'enemyToughnessDamage')},null,2)+'\n');
},90000);

it('admits Shadow heavy SkillInfo and rejects actual normal/ultimate SkillInfo without inferring from UI names',()=>{
 const heavy=run({setId:14,characterId:101010,actions:[skill('H1',101010,10101010,0),skill('H2',101010,10101010,1400),skill('H3',101010,10101010,2800)]}).report;
 expect(heavy.effects.equipment.some(e=>e.eventType===2&&e.skillTags?.includes(2)&&e.passed)).toBe(true);
 const other=run({setId:14,actions:[skill('normal',111001,11100101,0),skill('Q',111001,11100113,5000)]}).report,
  rows=other.effects.equipment.filter(e=>e.eventType===2&&e.skillId===effects.sets.find(p=>p.setId===14).skillId);
 expect(rows.some(e=>e.skillTags?.includes(1)&&!e.skillTags.includes(2)&&!e.skillTags.includes(3))).toBe(true);
 expect(rows.some(e=>e.skillTags?.includes(4)&&!e.skillTags.includes(2)&&!e.skillTags.includes(3))).toBe(true);
 for(const event of rows)expect(event.passed).toBe(event.skillTags.includes(2)||event.skillTags.includes(3));
},60000);

it('shares the real enemy 202 benefit with the next foreground ally while retaining caster ownership and expiry',()=>{
 const options={setId:14,team:[111001,101010],otherBaselines:{111001:baseline(14),101010:{...baseline(14),nativeLoadout:0,nativeEquipment:[]}},
  actions:[skill('F-E',111001,11100112,0),createCnPlanningSwitchDraft({catalog,id:'to-X',actorCharacterId:111001,targetCharacterId:101010,startMs:6000}),
   skill('X-E',101010,10101012,9000),skill('X-late-E',101010,10101012,40000)]},a=run(options),z=run({...options,zero:true});
 const sum=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyToughnessDamage').reduce((n,d)=>n+d.delta,0);
 expect(sum(a.report,'X-E')).toBeGreaterThan(sum(z.report,'X-E'));
 expect(sum(a.report,'X-late-E')).toBe(sum(z.report,'X-late-E'));
 expect(applied(a.report,199999115).every(e=>e.actorId==='actor-111001'&&e.targetId==='target')).toBe(true);
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 if(process.env.PROMILIA_CAPTURE_DAMAGE_TARGET_PROOFS==='1')
  writeFileSync('work/cn-team-switch/team-hit-target-party-proof.json',JSON.stringify({actual:a.report,neutralWeakness:projection(z.report,'enemyToughnessDamage')},null,2)+'\n');
},90000);

it('covers one shared target 202 instance when a second equipped Hero refreshes it',()=>{
 const options={setId:14,team:[111001,101010],otherBaselines:{111001:baseline(14),101010:baseline(14)},
  actions:[skill('F-E',111001,11100112,0),createCnPlanningSwitchDraft({catalog,id:'to-X',actorCharacterId:111001,targetCharacterId:101010,startMs:6000}),
   skill('X-E',101010,10101012,9000)]},a=run(options),active=resolveActiveEffectsAt(a.result.simulation.effectTimeline,12000,
    {targetKind:'enemy',targetId:'target',calculatorOnly:true}).filter(e=>e.effectId.includes('199999115'));
 expect(active).toHaveLength(1);expect(active[0]).toMatchObject({sourceActorId:'actor-101010',stacks:1});
 expect(active[0].modifiers.filter(m=>m.attributeId===202)).toEqual([expect.objectContaining({valueRaw:3000})]);
},90000);

it('forwards Elf Item after-damage stacks to its owner while keeping its creation snapshot and switch release',()=>{
 const options={setId:13,characterId:107001,team:[107001,111001],otherBaselines:{107001:baseline(13),111001:{...baseline(13),nativeLoadout:0,nativeEquipment:[]}},
  actions:[skill('S-E',107001,10700112,0),skill('S-A',107001,10700101,5000),
   createCnPlanningSwitchDraft({catalog,id:'to-F',actorCharacterId:107001,targetCharacterId:111001,startMs:8000}),skill('F-A',111001,11100101,12000)]},
  a=run(options),z=run({...options,zero:true}),elf=a.report.summonedItems.find(i=>i.nativeAgent==='ElfItem');
 writeFileSync('work/cn-team-switch/three-value-sets-item-diagnostic.json',JSON.stringify({items:a.report.summonedItems,
  snapshots:a.report.effects.independentAttributeSnapshots,equipment:a.report.effects.equipment,weakness:projection(a.report,'enemyToughnessDamage'),
  neutralWeakness:projection(z.report,'enemyToughnessDamage')},null,2)+'\n');
 expect(elf).toBeDefined();const life=applied(a.report,199999112);expect(life.length).toBeGreaterThan(0);
 expect(elf.destroyedAtMs).toBe(8000);
 expect(life.every(e=>e.targetId==='actor-107001')).toBe(true);
 expect(a.report.effects.equipment.some(e=>e.eventType===2&&e.actionId===null&&e.passed&&e.skillTags.includes(0))).toBe(true);
 const itemWeak=r=>r.deltas.filter(d=>d.trackKey==='enemyToughnessDamage'&&d.hitKey.startsWith(elf.instanceId)).map(d=>[d.hitKey,d.timeMs,d.delta]);
 expect(itemWeak(a.report).length).toBeGreaterThan(0);expect(itemWeak(a.report)).toEqual(itemWeak(z.report));
 expect(a.report.deltas.filter(d=>d.actionId==='S-A'&&d.trackKey==='enemyToughnessDamage').some(d=>d.delta>z.report.deltas.find(n=>n.hitKey===d.hitKey&&n.trackKey===d.trackKey).delta)).toBe(true);
 expect(a.report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/three-value-sets-cuofeng-item-proof.json',JSON.stringify({actual:a.report,neutralWeakness:projection(z.report,'enemyToughnessDamage')},null,2)+'\n');
},90000);

it('does not borrow the active E tag for the random Light effect acquired with native skill zero',()=>{
 const bare={...baseline(14),nativeLoadout:0,nativeEquipment:[],firstPassiveStartup:0},owner={...baseline(14),firstPassiveStartup:0},
  options={setId:14,team:[101003,199001,111001],otherBaselines:{101003:bare,199001:bare,111001:owner},actions:[
   skill('Han-E',101003,10100312,0),skill('Han-Q',101003,10100313,4000),
   createCnPlanningSwitchDraft({catalog,id:'to-main',actorCharacterId:101003,targetCharacterId:199001,startMs:14000}),
   skill('main-A',199001,19900101,16000),
   createCnPlanningSwitchDraft({catalog,id:'to-F',actorCharacterId:199001,targetCharacterId:111001,startMs:20000}),skill('F-E',111001,11100112,28000)]};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,teamSlots:options.team.map(characterId=>({characterId})),
   baseline:bare,baselinesByCharacter:options.otherBaselines,actions:options.actions},options.team.map(read),loadout,scene.cnCombatContract.automaticBulletBirths));
 // Preloading the native listener now consumes an admission sample. This
 // seed exercises the same real skill-zero Light branch with that sample.
 input.cnCombatContract.actionLayerBindings.randomSource.seed=3848997458;
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)),
  light=report.effects.commonMarkHits.find(h=>h.kind==='light-held'&&h.actionId==='F-E');
 expect(light).toBeDefined();expect(light.sourceIdentity.nativeSkillId).toBe(0);
 const event=report.effects.equipment.find(e=>e.hitKey===light.hitKey&&e.eventType===2);
 expect(event).toMatchObject({damageSkillId:0,skillTags:[],passed:false});
 expect(report.effects.equipment.some(e=>e.actionId==='F-E'&&e.damageSkillId===11100112&&e.passed)).toBe(true);
 if(process.env.PROMILIA_CAPTURE_DAMAGE_TARGET_PROOFS==='1')
  writeFileSync('work/cn-team-switch/team-hit-target-zero-light-native-proof.json',
   JSON.stringify({light,event,marks:report.effects.commonMarks,equipment:report.effects.equipment},null,2)+'\n');
},90000);
