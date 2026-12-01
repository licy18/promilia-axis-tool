import {it,expect} from 'vitest';
import light from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import polaris from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import jing from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compileCnMarkEvents} from '../../simulation/mechanics/cnMarkEventCompiler';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
const node=(source,id)=>source.objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===id);
function replay(source,{gainTimes=[100],gainSkillIds=[],attackTimes=[200,400,5200],damageIds=[],trigger=false,consumeTimes=[],eventSkillId}={}){
  const h=source.bundle.hero.id,skillId=eventSkillId??(trigger?h*100+13:h*100+1);
  const damage=source.objects.find(object=>object.source.localId==='0'&&object.source.type==='ConfigTDamageElementParams'&&
    [1,2,3,4].includes(object.data.fields.damageType?.rawValue)&&object.data.fields.formulaParams?.fields.function_1===1&&
    (!trigger||object.data.fields.types.includes(46)));
  const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:7000,fps:60},
    actors:[{id:'a',characterId:h}],enemy:{id:'boss'},actions:[{id:'A',actorId:'a',skillId,type:'skill',startMs:0,endMs:7000}]};
  const binding={objects:source.objects,formulas:source.formulas.map(row=>row.nativeProgram??row),skillLogicRows:source.sourceTables.skillsub_logic,
    commonMarkAcquisition:true,simpleCommonAcquisition:true,randomSource:{policy:'seeded-reference',seed:12345},
    targetDamageEvents:attackTimes.map((time,index)=>{const leaf=damageIds[index]?node(source,damageIds[index]):damage;return {id:`hit${index}`,actorId:'a',actionId:'A',skillId,nativeSkillId:skillId,timeMs:time,
      sourceSequencePath:[Math.floor(time/20),2],targetAdmitted:true,
      battleTimeSeconds:time/1000,recoveryIdsBySource:{[leaf.key]:String(h*100+13)},
      targetElements:[{sourceKey:leaf.key,elementId:leaf.data.fields.elementConfigId,type:leaf.source.type,resolved:true}]};}),
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],initialWindCount:0,initialFireCount:0,
      initialCommonCounts:{fire:0,thunder:0,ice:0,dark:0,wood:0,earth:0,water:0,light:0},
      sourceLight:{policy:'source-native-after-damage-reference',targetSeed:12345,initialClockPolicy:'fresh-zero-interval-reference'},
      sourceConsumePacks:{policy:'source-shared-common-pack-reference',consumptionPolicy:'source-common-consumption-reference',damageEventPolicy:'source-common-pack-no-extra-immunity-reference'},
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
  const bound={nativeStackApplications:gainTimes.map((time,index)=>({id:`gain${index}`,element:node(source,950),actorId:'a',actionId:'A',nativeSkillId:gainSkillIds[index]??h*100+12,
    timeMs:time,sourceSequencePath:[Math.floor(time/20),1],randomSample:100})),
    nativeConsumePackApplications:consumeTimes.map((time,index)=>({id:`consume${index}`,element:node(source,112002121),actorId:'a',actionId:'A',
      controlId:11200213,timeMs:time,sourceSequencePath:[Math.floor(time/20),0,1],targetAdmitted:true,receiverPolicy:'source-own-executed-targets-reference',
      canConsume:true,randomSample:100,selfHeroGrade:0,sourceHeroGrade:0})),nativeTriggerApplications:trigger?[{
    id:'finite-listener',element:node(source,109002388),actorId:'a',actionId:'A',nativeSkillId:10900213,
    timeMs:0,sourceSequencePath:[0,0],randomSample:100,selfHeroGrade:0,sourceHeroGrade:0}]:[]};
  return {state:compileCnNativeLayerState({scenario,binding,bound}),scenario,source,binding};
}
it('uses immediate initial readiness, unchanged Combine timer and five-second updates with native acquisition identity',()=>{
  const {state}=replay(light,{gainTimes:[100,300]});
  expect(state.lightAdditionalHits.map(hit=>[hit.timeMs,hit.count,hit.skillId,hit.causedByHitKey])).toEqual([
    [200,1,19900812,'hit0:damage:0'],[5200,2,19900812,'hit2:damage:0']]);
  expect(state.sourceDamageEvents.filter(event=>event.elementId===951)).toHaveLength(2);
  expect(state.lightAdditionalHits.every(hit=>hit.actionId==='A')).toBe(true);
});
it('shares the Player Light instance and refresh clock across actual Hero child damage handlers',()=>{
  const sourceSnapshotId=light.sourceSnapshotId;
  const objects=[...new Map([...light.objects,...polaris.objects].map(row=>[row.key,row])).values()];
  const formulas=[...new Map([...light.formulas,...polaris.formulas].map(row=>[row.id,row.nativeProgram??row])).values()];
  const scenario={build:'2160028',sourceSnapshot:{id:sourceSnapshotId},time:{durationMs:7000,fps:60},
    actors:[{id:'a',characterId:199008},{id:'b',characterId:109002}],enemy:{id:'boss'},
    actions:[{id:'A',actorId:'a',skillId:19900801,type:'skill',startMs:0},{id:'B',actorId:'b',skillId:10900201,type:'skill',startMs:0}]};
  const hits=[[polaris,'b','B',200],[light,'a','A',400],[polaris,'b','B',5200]].map(([source,actorId,actionId,timeMs],index)=>{
    const leaf=source.objects.find(row=>row.source.type==='ConfigTDamageElementParams'&&row.source.localId==='0'&&
      [1,2,3,4].includes(row.data.fields.damageType?.rawValue)&&row.data.fields.formulaParams?.fields.function_1===1);
    const skillId=source.bundle.hero.id*100+1;
    return {id:`team-hit-${index}`,actorId,actionId,skillId,nativeSkillId:skillId,timeMs,sourceSequencePath:[timeMs/20,2],
      targetAdmitted:true,battleTimeSeconds:timeMs/1000,recoveryIdsBySource:{[leaf.key]:String(skillId)},
      targetElements:[{sourceKey:leaf.key,elementId:leaf.data.fields.elementConfigId,type:leaf.source.type,resolved:true}]};
  });
  const binding={objects,formulas,skillLogicRows:[...light.sourceTables.skillsub_logic,...polaris.sourceTables.skillsub_logic],
    commonMarkAcquisition:true,simpleCommonAcquisition:true,randomSource:{policy:'seeded-reference',seed:12345},targetDamageEvents:hits,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId,actorIds:['a','b'],initialWindCount:0,initialFireCount:0,
      initialCommonCounts:{fire:0,thunder:0,ice:0,dark:0,wood:0,earth:0,water:0,light:0},
      sourceLight:{policy:'source-native-after-damage-reference',targetSeed:12345,initialClockPolicy:'fresh-zero-interval-reference',
        controlPolicy:'source-team-controlled-actions-reference'},updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId}}};
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeStackApplications:[
    {id:'first-light',element:node(light,950),actorId:'a',actionId:'A',nativeSkillId:19900812,timeMs:100,sourceSequencePath:[5,1],randomSample:100},
    {id:'second-light',element:node(light,950),actorId:'b',actionId:'B',nativeSkillId:10900212,timeMs:300,sourceSequencePath:[15,1],randomSample:100},
  ]}});
  expect(state.lightAdditionalHits.map(hit=>[hit.actorId,hit.actionId,hit.timeMs,hit.count,hit.nativeSkillId])).toEqual([
    ['b','B',200,1,19900812],['b','B',5200,2,19900812]]);
});
it('captures the original listener list before a finite callback first creates light',()=>{
  const {state}=replay(polaris,{gainTimes:[],attackTimes:[100,120,140,200],trigger:true});
  expect(state.commonMarkGains.filter(gain=>gain.element==='light').map(gain=>gain.timeMs)).toEqual([140]);
  expect(state.lightAdditionalHits.map(hit=>hit.timeMs)).toEqual([200]);
  expect(state.journal.filter(row=>row.kind==='native-owner-event-trigger'&&row.passed)).toHaveLength(1);
});
it('compiles the source light callback through the existing damage packet path without suppressing its own event',()=>{
  const result=replay(light),damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:40,masteryCriticalChance:0,criticalRandom:1};
  const compiled=compileCnMarkEvents({scenario:result.scenario,holdingExecutions:result.state.lightAdditionalHits.map(hit=>({...hit,damage})),
    propertyTagSource:'element-types',elementSources:result.source.objects});
  expect(compiled.packets.map(packet=>packet.damage.attackRatioBasisPoints)).toEqual([100,100]);
  expect(compiled.packets.every(packet=>packet.sourceDamageEventsEnabled===true&&packet.sourceIdentity.skillId===19900812)).toBe(true);
});
it('keeps the old instance when a same-frame gain revives zero stock before the Player update',()=>{
  const {state}=replay(jing,{gainTimes:[100,140],gainSkillIds:[11200212,11200213],consumeTimes:[140],attackTimes:[200,5200]});
  expect(state.lightAdditionalHits.filter(hit=>hit.timeMs<=200).map(hit=>[hit.timeMs,hit.count,hit.skillId])).toEqual([[140,0,11200212]]);
  expect(state.lightAdditionalHits.at(-1)).toMatchObject({timeMs:5200,count:1,skillId:11200212});
});
it('recreates readiness and acquisition identity only after zero stock passes the Player removal phase',()=>{
  const {state}=replay(jing,{gainTimes:[100,180],gainSkillIds:[11200212,11200213],consumeTimes:[140],attackTimes:[200]});
  expect(state.lightAdditionalHits.map(hit=>[hit.timeMs,hit.count,hit.skillId])).toEqual([[140,0,11200212],[200,1,11200213]]);
});
it('does not spend readiness on a source-rejected conditional hit and shares that exact admission with final target compilation',()=>{
  const result=replay(polaris,{attackTimes:[200,400],damageIds:[109002428],eventSkillId:10900241});
  expect(result.state.targetAdmissions.hit0[0].admission.admitted).toBe(false);
  expect(result.state.lightAdditionalHits.map(hit=>hit.timeMs)).toEqual([400]);
  const event=result.binding.targetDamageEvents[0],binding={objects:polaris.objects,formulas:result.binding.formulas,
    events:[{...event,sourceAdmissions:result.state.targetAdmissions.hit0}],contextsByActor:{a:{damage:{attack:1000},weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}},
    elementState:{policy:'declared-empty-target-element-reference',sourceSnapshotId:polaris.sourceSnapshotId,targetId:'boss',abnormalResistance:0,
      randomSource:{policy:'seeded-reference',seed:12345},updateClock:result.binding.nativeLayerState.updateClock}};
  const skillBindings={catalog:polaris.bundle,ownedByActor:{a:{complete:true,levels:{10900241:1,10900201:1,10900213:1}}}};
  const compiled=compileCnTargetInjectionPackets({scenario:result.scenario,binding,skillBindings,resolveActorProperty:result.state.resolveProperty});
  expect(compiled.rejectedDamageHits).toHaveLength(1);
  expect(compiled.journal.find(row=>row.elementId===109002428)).toMatchObject({admissionPolicy:'source-ordered-damage-admission-reference',admitted:false});
});
