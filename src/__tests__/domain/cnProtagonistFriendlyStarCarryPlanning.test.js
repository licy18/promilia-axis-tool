import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import star from '../../data/generated/cn-character-sources/cnCharacterSource_199002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import starOther from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const immutable=source=>createImmutableRuntimeSource(source,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
function run({neutral=false,refresh=false,recastMs=24020,characterId=199002,propertyId=199002266}={}){
 const source=structuredClone({199002:star,199001:starOther,112002:aeniss}[characterId]);
 if(neutral){const fields=source.objects.find(node=>node.data.fields.elementConfigId===propertyId).data.fields;
  fields.formulaParams.fields.formulaParamValues[0]=0;fields.functionParams[0]=0;
  for(const row of source.sourceTables.skillsub_ele_value)if(row.elementId===propertyId)
    row.valueParam=row.valueParam.split('|').map(token=>token.startsWith('1#')?'1#0':token).join('|');}
 const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
 const skill=(id,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:107002,skillId:10700212,startMs});
 const actions=[swap('out',characterId,107002,0),skill('misa-first',5000),...(refresh?[
  swap('to-han',107002,101003,12000),swap('back',101003,199002,20000),swap('again',199002,107002,recastMs)]:[]),skill('misa-late',30000)];
 const sources=[source,misa,...(refresh?[han]:[])].map(immutable);
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:39000,
  teamSlots:sources.map(source=>({characterId:source.bundle.hero.id})),baseline:{...CN_PLANNING_REFERENCE_BASELINE,
   nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0},actions},sources));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
const hp=(report,id)=>report.deltas.filter(event=>event.actionId===id&&event.trackKey==='enemyHpDamage').reduce((sum,event)=>sum+event.delta,0);
it.each([[199002,199002266,1400],[199001,199001049,1400],[112002,112002093,600]])('routes the real ally Box for%i to active heroes and expires the receiving property', (characterId,propertyId,valueRaw)=>{
 const actual=run({characterId,propertyId}),neutral=run({neutral:true,characterId,propertyId});
 writeFileSync(`work/cn-team-switch/friendly-star-carry-first-${characterId}-diagnostic.json`,JSON.stringify({layers:actual.effects.layers,
  unhandled:actual.unhandled,target:actual.effects.targetElements,hp:{first:hp(actual,'misa-first'),neutralFirst:hp(neutral,'misa-first'),
  late:hp(actual,'misa-late'),neutralLate:hp(neutral,'misa-late')}},null,2)+'\n');
 const contacts=actual.effects.layers.filter(event=>event.kind==='native-friendly-overlap');expect(contacts).toHaveLength(1);
 expect(contacts[0].targetEntityIds.sort()).toEqual([`actor-${characterId}`,'actor-107002'].sort());expect(contacts[0].bossAdmitted).toBe(false);
 expect(contacts[0].reference.box.size).toEqual({x:50,y:4,z:50});
 expect(actual.effects.targetElements.some(event=>[199002261,199002268,199002266].includes(event.elementId))).toBe(false);
 const properties=actual.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===propertyId);
 expect(properties.some(event=>event.targetEntityId==='actor-107002'&&event.valueRaw===valueRaw)).toBe(true);
 expect(properties.find(event=>event.targetEntityId==='actor-107002').levelBinding.effectiveLevel).toBe(4);
 expect(hp(actual,'misa-first')).toBeGreaterThan(hp(neutral,'misa-first'));expect(hp(actual,'misa-late')).toBe(hp(neutral,'misa-late'));
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.targetEffects).toEqual([]);
 expect(actual.unhandled.actionEffects.some(event=>[199002261,199002268,199002266].includes(event.elementId))).toBe(false);
 expect(actual.wholeCharacterAccepted).toBe(false);
 writeFileSync(`work/cn-team-switch/friendly-star-carry-first-${characterId}-proof.json`,JSON.stringify({contacts,properties,
  hp:{first:hp(actual,'misa-first'),neutralFirst:hp(neutral,'misa-first'),late:hp(actual,'misa-late'),neutralLate:hp(neutral,'misa-late')},
  pending:actual.pendingDamageActions,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('rebinds a Self-inherited Aeniss buff to the new source owned-skill map and retains the original expiry',()=>{
 const sources=[aeniss,misa,han].map(immutable);
 const actions=[createCnPlanningSwitchDraft({catalog,id:'aeniss-out',actorCharacterId:112002,targetCharacterId:107002,startMs:0}),
  createCnPlanningActionDraft({catalog,id:'misa-E',characterId:107002,skillId:10700212,startMs:5000}),
  createCnPlanningSwitchDraft({catalog,id:'to-han',actorCharacterId:107002,targetCharacterId:101003,startMs:12000}),
  createCnPlanningActionDraft({catalog,id:'han-E',characterId:101003,skillId:10100312,startMs:16000})];
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:sources.map(source=>({characterId:source.bundle.hero.id})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0},actions},sources));
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 const properties=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===112002093);
 expect(properties.find(event=>event.targetEntityId==='actor-107002')).toMatchObject({valueRaw:600,levelBinding:{effectiveLevel:4}});
 expect(properties.find(event=>event.targetEntityId==='actor-101003')).toMatchObject({actorId:'actor-101003',valueRaw:1200,levelBinding:{effectiveLevel:1,levelSourceSkillId:null}});
 const copy=report.effects.layers.find(event=>event.kind==='native-source-element-inherited'&&event.elementId===112002091);
 expect(copy).toMatchObject({inheritType:1,timeMs:12000,targetEntityId:'actor-101003'});expect(copy.expiresAtMs).toBeLessThan(25000);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
 writeFileSync('work/cn-team-switch/friendly-aeniss-self-inherit-proof.json',JSON.stringify({properties,copy,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('preserves Source inheritance expiry and reapplies after the next actually ready leave cast',()=>{
 const actual=run({refresh:true}),neutral=run({refresh:true,neutral:true});
 writeFileSync('work/cn-team-switch/friendly-star-carry-inherit-diagnostic.json',JSON.stringify({layers:actual.effects.layers,
  unhandled:actual.unhandled,releases:actual.teamSwitches.releases,lateHp:hp(actual,'misa-late'),neutralLateHp:hp(neutral,'misa-late')},null,2)+'\n');
 const copies=actual.effects.layers.filter(event=>event.kind==='native-source-element-inherited'&&event.elementId===199002261);
 expect(copies.some(event=>event.targetEntityId==='actor-101003'&&event.timeMs===12000&&event.inheritType===2)).toBe(true);
 expect(new Set(copies.map(event=>event.expiresAtMs)).size).toBe(1);
 const casts=actual.teamSwitches.releases.filter(event=>event.characterId===199002&&event.triggerPhase==='on-exit');
 expect(casts).toHaveLength(2);expect(casts.every(event=>event.triggered&&event.actualStartMs!=null)).toBe(true);
 const contacts=actual.effects.layers.filter(event=>event.kind==='native-friendly-overlap');expect(contacts.map(event=>event.timeMs)).toEqual([740,24760]);
 expect(contacts[1].timeMs).toBeGreaterThan(copies[0].expiresAtMs);
 expect(hp(actual,'misa-late')).toBeGreaterThan(hp(neutral,'misa-late'));expect(actual.pendingDamageActions).toEqual([]);
 expect(actual.unhandled.targetEffects).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
 writeFileSync('work/cn-team-switch/friendly-star-carry-inherit-proof.json',JSON.stringify({copies,casts,contacts,
  lateHp:hp(actual,'misa-late'),neutralLateHp:hp(neutral,'misa-late'),wholeCharacterAccepted:false},null,2)+'\n');
},120000);
it('keeps the native cooldown boundary: switching at24 seconds succeeds without forcing an unready leave skill',()=>{
 const report=run({refresh:true,recastMs:24000});
 expect(report.teamSwitches.requests.every(request=>request.accepted)).toBe(true);
 expect(report.teamSwitches.releases.find(release=>release.switchActionId==='again'&&release.triggerPhase==='on-exit'))
  .toMatchObject({triggered:false,reason:'star-carry-cooldown'});
 expect(report.effects.layers.filter(event=>event.kind==='native-friendly-overlap')).toHaveLength(1);
 expect(report.pendingDamageActions).toEqual([]);
},60000);
it('applies the actual friendly carry to the living Enemy summon without changing its Owner or birth inheritance',()=>{
 const execute=neutral=>{
 const starSource=structuredClone(star);
 if(neutral){const fields=starSource.objects.find(node=>node.data.fields.elementConfigId===199002266).data.fields;
  fields.formulaParams.fields.formulaParamValues[0]=0;fields.functionParams[0]=0;
  for(const row of starSource.sourceTables.skillsub_ele_value)if(row.elementId===199002266)
   row.valueParam=row.valueParam.split('|').map(token=>token.startsWith('1#')?'1#0':token).join('|');}
 const sources=[luluka,starSource,misa].map(immutable);
 const actions=[createCnPlanningActionDraft({catalog,id:'lulu-Q',characterId:108002,skillId:10800213,startMs:0}),
  createCnPlanningSwitchDraft({catalog,id:'to-star',actorCharacterId:108002,targetCharacterId:199002,startMs:6000}),
  createCnPlanningSwitchDraft({catalog,id:'to-misa',actorCharacterId:199002,targetCharacterId:107002,startMs:8000})];
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:sources.map(source=>({characterId:source.bundle.hero.id})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0},actions},sources));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 };
 const actual=execute(false),neutral=execute(true);
 const contact=actual.effects.layers.find(event=>event.kind==='native-friendly-overlap');
 const entity=actual.summonedEnemies.find(entity=>contact.targetEntityInstanceIds.includes(entity.instanceId));
 const zero=neutral.summonedEnemies.find(candidate=>candidate.instanceId===entity.instanceId);
 const hits=report=>report.deltas.filter(event=>event.trackKey==='enemyHpDamage'&&event.hitKey.includes(':enemy:cast:'));
 writeFileSync('work/cn-team-switch/entity-friendly-first-diagnostic.json',JSON.stringify({entity,zero,
  entities:actual.summonedEnemies.map(e=>({id:e.instanceId,born:e.timeMs,destroyed:e.destroyedAtMs,dead:e.state.dead,hasPropertyState:!!e.propertyEffects})),
  properties:actual.effects.layers.filter(event=>event.elementId===199002266),contacts:actual.effects.layers.filter(event=>event.kind==='native-friendly-overlap'),
  hits:hits(actual),neutralHits:hits(neutral),unhandled:actual.unhandled,pending:actual.pendingDamageActions},null,2)+'\n');
 expect(contact.targetEntityInstanceIds).toContain(entity.instanceId);
 expect(entity.propertyEffects.pending).toEqual([]);
 expect(actual.effects.layers.find(event=>event.kind==='native-property-layer-injection'&&event.elementId===199002266&&event.targetEntityId===entity.instanceId))
  .toMatchObject({kind:'native-property-layer-injection',valueRaw:1400,levelBinding:{effectiveLevel:4}});
 expect(actual.effects.layers.some(event=>event.elementId===199002266&&event.targetEntityId==='actor-108002')).toBe(false);
 expect(entity.state.instance.ownerActorId).toBe('actor-108002');
 expect(entity.state.attributeSnapshot).toMatchObject({kind:'source-enemy-creation-attributes'});
 expect(entity.state.attributeSnapshot).toEqual(zero.state.attributeSnapshot);
 const expiry=entity.propertyEffects.journal.find(event=>event.kind==='target-element-remove'&&event.elementId===199002266);
 expect(expiry).toMatchObject({timeMs:32740,reason:'owned-parent-remove',parentRemovalReason:'source-lifetime'});
 const buffed=hits(actual).filter(event=>event.timeMs>contact.timeMs&&event.timeMs<expiry.timeMs),neutralById=new Map(hits(neutral).map(event=>[event.hitKey,event]));
 expect(buffed.length).toBeGreaterThan(0);
 expect(buffed.every(event=>event.delta>neutralById.get(event.hitKey)?.delta)).toBe(true);
 expect(hits(actual).filter(event=>event.timeMs<contact.timeMs)).toEqual(hits(neutral).filter(event=>event.timeMs<contact.timeMs));
 expect(hits(actual).filter(event=>event.timeMs>=expiry.timeMs)).toEqual(hits(neutral).filter(event=>event.timeMs>=expiry.timeMs));
 const settled=entity.casts.flatMap(cast=>cast.directDamage.settledHits);
 expect(settled.filter(hit=>hit.timeMs>contact.timeMs&&hit.timeMs<expiry.timeMs).every(hit=>
  hit.attributeBinding.propertyReference.modifiers.some(modifier=>modifier.attributeId===1&&modifier.valueRaw===1400))).toBe(true);
 expect(settled.filter(hit=>hit.timeMs>=expiry.timeMs).every(hit=>!hit.attributeBinding.propertyReference.modifiers.some(m=>m.attributeId===1&&m.valueRaw!==0))).toBe(true);
 expect(actual.summonedEnemies.filter(candidate=>candidate.instanceId!==entity.instanceId).every(candidate=>!candidate.propertyEffects)).toBe(true);
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.targetEffects).toEqual([]);
 expect(actual.wholeCharacterAccepted).toBe(false);
},60000);
