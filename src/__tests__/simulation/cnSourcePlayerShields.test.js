import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnShieldSettlement} from '../../simulation/mechanics/cnShieldSettlement';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';
const node=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
function replay({grade=0,gains=[[108005424,100]],dynamicDefense=0,player=true,actorListener=false,actorEvent=false,team=false}={}){
  const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:30000,fps:60},
    actors:[{id:'a',characterId:108005,cnCultivationAttributes:{attributes:[{id:3,baseValue:80,effectiveValue:200}]}}],enemy:{id:'boss'},
    actions:[{id:'E',actorId:'a',skillId:10800512,type:'skill',startMs:0,endMs:30000}]};
  const binding={objects:source.objects,formulas:source.formulas.map(row=>row.nativeProgram??row),simpleCommonAcquisition:true,
    randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',
      sourceSnapshotId:scenario.sourceSnapshot.id,actorIds:['a'],
      ...(player?{sourcePlayer:{policy:'single-observed-controlled-player-no-incoming-reference',id:'player-ref',actorId:'a',initialElementState:'declared-empty'}}:{}),
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:scenario.sourceSnapshot.id,stepMs:20}}};
  if(team){
    scenario.actors.push({id:'b',characterId:111001});
    binding.nativeLayerState.actorIds.push('b');
    Object.assign(binding.nativeLayerState.sourcePlayer,{policy:'source-team-controlled-player-no-incoming-reference',actorIds:['a','b']});
    binding.playerControlState={worldUpdatePhase:'after-main-before-independent-reference',actionPolicy:'source-team-controlled-actions-reference',
      initial:{controlledSlot:0},roster:[{slot:0,actorId:'a',characterId:108005},{slot:1,actorId:'b',characterId:111001}],
      requests:[{id:'out',accepted:true,timeMs:400,sourceActorId:'a',targetActorId:'b',after:{controlledSlot:1}},
        {id:'back',accepted:true,timeMs:1400,sourceActorId:'b',targetActorId:'a',after:{controlledSlot:0}}]};
  }
  const bound={nativePlayerBuffApplications:gains.map(([id,timeMs],index)=>({id:`gain${index}`,element:node(id),actorId:'a',actionId:'E',playerId:'player-ref',
    timeMs,sourceSequencePath:[timeMs/20,2,index],randomSample:100,selfHeroGrade:grade,sourceHeroGrade:grade,propertyChildSamples:{}}))};
  if(actorListener){
    const falanObjects=[...falan.objects,...falan.gradeSource.objects];
    const trigger=structuredClone(falanObjects.find(row=>row.data.fields.elementConfigId===111001562));
    trigger.data.fields.triggerConditionList[0].fields.conditionParam2=108005160;
    binding.objects=[...binding.objects,trigger,falanObjects.find(row=>row.data.fields.elementConfigId===111001563)];
    binding.nativeLayerState.actorSourceEvents={policy:'source-owner-element-and-damage-reference'};
    bound.nativeTriggerApplications=[{id:'actor-listener',element:trigger,actorId:'a',actionId:'E',timeMs:0,sourceSequencePath:[0,0],randomSample:100}];
    // Explicit Hero receipt harness: retain the real receiving configuration,
    // independently of the already verified physical Player shield grant.
    if(actorEvent)bound.actorElementEvents=[{id:'actual-actor-event',actorId:'a',selfEntityId:'a',receiverKind:'hero',actionId:'E',
      timeMs:500,sourceSequencePath:[25,1],eventType:10,elementId:108005160,element:node(108005160)}];
  }
  const baseCommands=dynamicDefense?[{id:'dynamic-def',effectId:'dynamic-def',operation:'apply',timeMs:0,durationMs:30000,
    sourceActionId:'E',sourceActorId:'a',targetKind:'actor',targetId:'a',sourceSequencePath:[0],stackMode:'replace',maxStacks:1,stackDelta:1,
    sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,tags:[],
    modifiers:[{kind:'battle-property',attributeId:3,bucket:'dynamicExtra',valueRaw:dynamicDefense,propertyTags:[]}]}]:[];
  const state=compileCnNativeLayerState({scenario,binding,bound,baseCommands});
  const count=(id,timeMs,targetType=4)=>{const parameters=Array(26).fill(0);parameters[12]=id;return state.resolveProperty({
    item:{elementType:1,targetType,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,event:{actorId:'a',timeMs,sourceSequencePath:[Math.floor(timeMs/20),9]}});};
  return {state,count};
}
it('stores the source player shield separately and uses native static DEF rather than the raw or dynamic bucket',()=>{
  const actual=replay(),buffed=replay({dynamicDefense:1000});
  expect(actual.count(108005151,80)).toBe(0);expect(actual.count(108005151,120)).toBe(1);
  expect(actual.count(108005151,120,1)).toBe(0);
  const grant=actual.state.shieldEvents.find(row=>row.operation==='grant');
  expect(grant).toMatchObject({targetId:'a',shield:{remaining:400,sourceIdentity:{nativeExecutorKind:'player',nativeExecutorId:'player-ref',combineMaximum:1}}});
  expect(buffed.state.shieldEvents.find(row=>row.operation==='grant').shield.remaining).toBe(400);
  expect(actual.state.unhandled).toEqual([]);
  expect(actual.count(108005151,29900)).toBe(0);
});
it('replaces one same-ID Coexist instance, keeps other shield IDs, and rejects the obsolete expiry',()=>{
  const {state,count}=replay({gains:[[108005424,100],[108005425,200],[108005424,1000]]});
  expect(count(108005151,240)).toBe(1);expect(count(108005160,240)).toBe(1);
  expect(count(108005151,24200)).toBe(1);expect(count(108005151,26000)).toBe(0);
  const physical=createCnShieldSettlement([]);
  for(const event of state.shieldEvents.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath))){
    if(event.operation==='grant')physical.grant({shield:event.shield,combineMode:event.combineMode,timeMs:event.timeMs,eventId:event.id});
    else physical.remove({shieldId:event.shieldId,timeMs:event.timeMs,eventId:event.id});
  }
  expect(physical.snapshot().every(shield=>shield.remaining===0)).toBe(true);
  expect(state.shieldEvents.filter(event=>event.operation==='grant').map(event=>event.shield.remaining)).toEqual([400,800,400]);
});
it('orders each removal and regrant on a shared physical ID sequence across two simultaneous shield transfers',()=>{
  const {state}=replay({team:true,gains:[[108005424,100],[108005425,200]]});
  const grants=state.shieldEvents.filter(row=>row.operation==='grant');
  expect(grants.map(row=>row.shield.nativeOrder.instanceId)).toEqual([1,2,3,4,5,6]);
  expect(grants.map(row=>row.shield.remaining)).toEqual([400,800,400,800,400,800]);
  const transfers=state.journal.filter(row=>row.kind==='native-source-player-shield-transfer');
  expect(transfers.map(row=>[row.timeMs,row.fromActorId,row.targetActorId,row.amount])).toEqual([
    [400,'a','b',400],[400,'a','b',800],[1400,'b','a',400],[1400,'b','a',800],
  ]);
  for(const [index,receipt] of transfers.entries()){
    const remove=state.shieldEvents.find(row=>row.operation==='remove'&&row.timeMs===receipt.timeMs&&row.shieldId===receipt.oldShieldId);
    const grant=grants[index+2];
    expect(remove).toMatchObject({targetId:receipt.fromActorId,sourceSequencePath:[...receipt.sourceSequencePath,index+3,0]});
    expect(grant).toMatchObject({targetId:receipt.targetActorId,sourceSequencePath:[...receipt.sourceSequencePath,index+3,2],
      shield:{id:receipt.newShieldId,remaining:receipt.amount}});
  }
  expect(state.unhandled).toEqual([]);
});
it('does not broadcast a Player AfterGet event to a separately registered Hero listener',()=>{
  const playerOnly=replay({gains:[[108005425,100]],actorListener:true}).state;
  expect(playerOnly.journal).toContainEqual(expect.objectContaining({kind:'native-source-player-event',eventType:10,elementId:108005160}));
  expect(playerOnly.journal.filter(row=>row.kind==='native-owner-event-trigger'&&row.passed)).toEqual([]);
  const hero=replay({gains:[[108005425,100]],actorListener:true,actorEvent:true}).state;
  expect(hero.journal).toContainEqual(expect.objectContaining({kind:'native-element-get-event',holderKind:'hero',holderEntityId:'a',elementId:108005160}));
  expect(hero.journal.filter(row=>row.kind==='native-owner-event-trigger'&&row.passed)).toHaveLength(1);
});
it('admits the exact Player-target instruction only with a declared Player receiver',()=>{
  const program=source.programs.programs.find(row=>row.controlId===10800513&&row.formIndex===0);
  const make=receiver=>createCnV2ProgramRunner({program,selectedOrdinals:[19],actorId:'a',actionId:'Q',skillId:10800513,
    scenePolicy:'stationary-single-target-assumed-hit',sourcePlayerReceiver:receiver});
  const frame={frameIndex:0,timeMs:0,battleTimeSeconds:0,sourceSequencePath:[0,1],executionAllowed:true,fixedDeltaSeconds:1/60};
  expect(make().advanceFrame(frame).receipts).toEqual([]);
  const routed=make({policy:'single-observed-controlled-player-no-incoming-reference',id:'player-ref',actorId:'a'}).advanceFrame(frame);
  expect(routed.receipts).toMatchObject([{ordinal:19,injectionReceiver:{kind:'player',id:'player-ref',actorId:'a'}}]);
});
it('selects the current grade-one permanent source and requires a declared real Player route',()=>{
  const {state,count}=replay({grade:1});
  expect(count(108005401,29900)).toBe(1);expect(count(108005151,29900)).toBe(0);
  expect(state.shieldEvents.filter(event=>event.operation==='remove')).toEqual([]);
  expect(()=>replay({player:false})).toThrow('SourcePlayer共享状态需要明确的主控玩家与空初态');
});
