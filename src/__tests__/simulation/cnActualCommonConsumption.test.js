import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import hetia from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import earth from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import lixia from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import light from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import sourceFixture from '../../../fixtures/client-intake/cn-common-consume-2451868.json';
import stacks from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {supportsCnSourceCommonConsumption,compileCnMarkEvents,compileCnFireTimerUpdates} from '../../simulation/mechanics/cnMarkEventCompiler';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const symbols={150:'fire',250:'thunder',350:'ice',450:'dark',550:'wood',650:'earth',750:'wind',850:'water',950:'light'};
const cases=[[ruby,103002274,150,1],[ruby,103002273,250,1],[luluka,108002268,350,1],
  [lixia,112001260,450,2],[hetia,107001278,550,2],[earth,199003241,650,3],[hetia,107001277,750,2],
  [luluka,108002268,850,1],[light,112002121,950,1]];

it.each([299,399,499])('retains actual container %i independently through source update and coexist boundaries',containerId=>{
  const [source,id,stock]=containerId===299?[ruby,103002273,250]:containerId===399?[luluka,108002268,350]:[lixia,112001260,450];
  const r=replay(source,id,{[stock]:3}),event=r.state.markExecutions[0],clock=r.binding.nativeLayerState.updateClock,
   damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:40,masteryCriticalChance:0,criticalRandom:1},
   compile=(events,elementClock=clock)=>compileCnMarkEvents({scenario:r.scenario,
    consumptions:events.map(e=>({...e,damage})),propertyTagSource:'element-types',elementSources:r.objects,elementClock}),
   later={...event,id:'second-container',timeMs:520,sourceSequencePath:[26,1]},
   compiled=compile([event,later]),timeline=createEffectRuntimeTimeline({scenario:r.scenario,generatedCommands:compiled.commands}),
   target=createCnTargetElementState({scenario:r.scenario,objects:r.objects,formulas:r.formulas,
    binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:r.scenario.sourceSnapshot.id,targetId:r.scenario.enemy.id,
     abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:12345},updateClock:clock}}),
   count=(timeMs,sourceSequencePath)=>target.readElementCountAt({elementId:containerId,timeMs,sourceSequencePath,
    activeEffects:resolveActiveEffectsAt(timeline,timeMs,{targetKind:'enemy',targetId:r.scenario.enemy.id,calculatorOnly:true,
     settlingSourceSequencePath:sourceSequencePath})});
  expect(count(500,event.sourceSequencePath)).toBe(0);
  expect(count(500,[25,Number.MAX_SAFE_INTEGER])).toBe(1);
  expect(count(520,[26,2])).toBe(2);
  const end=containerId===399?520:600;
  expect(count(end,[end/20,2])).toBe(2);expect(count(end,[end/20,5])).toBe(1);
  expect(count(end+20,[(end+20)/20,5])).toBe(0);
  expect(compiled.packets.filter(p=>p.generatedMarkKind==='consumed')).toHaveLength(2);
  expect(compile([{...event,count:0}]).commands.filter(c=>c.tags?.includes('cn-native-consume-container'))).toEqual([]);
  expect(()=>compile([event],null)).toThrow('原生更新时钟');
  const paused=compile([event],{...clock,elementTimeScalePolicy:'source-world-time-scale-reference',
   localTimeScaleAt:timeMs=>[520,540].includes(timeMs)?0:1});
  expect(paused.commands.find(c=>c.operation==='remove'&&c.tags?.includes('cn-native-consume-container')).timeMs).toBe(containerId===399?520:640);
 });
function replay(source,id,stock,{canConsume=true,targetAdmitted=true}={}){
  const objects=[...source.objects],keys=new Set(objects.map(object=>object.key));
  for(const object of [...sourceFixture.objects,...stacks.objects])if(!keys.has(object.key)){objects.push(object);keys.add(object.key);}
  const node=id=>objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===id);
  const element=node(id),formulas=source.formulas.map(formula=>formula.nativeProgram??formula);
  const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:8000,fps:60},
    actors:[{id:'a',characterId:source.bundle.hero.id}],enemy:{id:'boss'},
    actions:[{id:'Q',actorId:'a',skillId:source.bundle.hero.id*100+13,type:'skill',startMs:0,endMs:8000}]};
  const binding={objects,formulas,commonMarkAcquisition:true,simpleCommonAcquisition:true,randomSource:{policy:'seeded-reference',seed:12345},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
      initialWindCount:0,initialFireCount:0,initialCommonCounts:Object.fromEntries(Object.values(symbols).filter(name=>name!=='wind').map(name=>[name,0])),
      sourceConsumePacks:{policy:'source-shared-common-pack-reference',consumptionPolicy:'source-common-consumption-reference',
        damageEventPolicy:'source-common-pack-no-extra-immunity-reference'},
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
  const gains=Object.entries(stock).map(([id,amount],index)=>({id:`gain${id}`,element:symbols[id],amount,actorId:'a',actionId:'Q',
    timeMs:100,sourceSequencePath:[5,index],sourceIdentity:node(Number(id)).source}));
  const state=compileCnNativeLayerState({scenario,binding,bound:{commonMarkGains:gains,nativeConsumePackApplications:[{
    id:'consume',element,actorId:'a',actionId:'Q',controlId:source.bundle.hero.id*100+13,timeMs:500,sourceSequencePath:[25,1],
    receiverPolicy:'source-own-executed-targets-reference',targetAdmitted,canConsume,randomSample:100,selfHeroGrade:0,sourceHeroGrade:0}]}});
  return {state,scenario,objects,element,formulas,binding};
}
for(const [source,id,elementId,count]of cases)it(`removes and routes the actual ${symbols[elementId]} source consumption ${id}`,()=>{
  const {state}=replay(source,id,{[elementId]:3}),symbol=symbols[elementId];
  expect(state.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedElementId:elementId,selectedCount:count,consumedCount:count,hasExecutedTarget:true});
  expect(state.commonMarkConsumptions).toContainEqual(expect.objectContaining({element:symbol,count}));
  expect(state.markExecutions).toContainEqual(expect.objectContaining({element:symbol,count}));
  expect(state.unhandled).toEqual([]);
});
it('keeps selected effects with removal disabled and spends without injecting when SetTargets is empty',()=>{
  const held=replay(hetia,107001277,{750:3},{canConsume:false}).state;
  expect(held.commonMarkConsumptions).toEqual([]);expect(held.markExecutions[0].count).toBe(2);
  const empty=replay(hetia,107001277,{750:3},{targetAdmitted:false}).state;
  expect(empty.commonMarkConsumptions[0].count).toBe(2);expect(empty.markExecutions).toEqual([]);
  expect(empty.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedCount:2,consumedCount:2,hasExecutedTarget:false});
});
it('preserves ice control-before-hit and both event-enabled light damage leaves',()=>{
  const ice=replay(luluka,108002268,{350:3}).state;
  expect(ice.consumePackEvents[0].targetElements[0].elementId).toBe(394);
  expect(ice.markExecutions[0]).toMatchObject({controlSourceBound:true,commonDamageOrdinal:1});
  expect(ice.sourceDamageEvents[0]).toMatchObject({elementId:395,hitKey:expect.stringContaining(':consumed:1')});
  const result=replay(light,112002121,{950:3});
  expect(result.state.sourceDamageEvents.map(event=>event.elementId)).toEqual([997,996]);
  const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:40,masteryCriticalChance:0,criticalRandom:1};
  const compiled=compileCnMarkEvents({scenario:result.scenario,consumptions:result.state.markExecutions.map(event=>({...event,damage,realDamage:{...damage,mode:'real'}})),
    propertyTagSource:'element-types',elementSources:result.objects,elementClock:result.binding.nativeLayerState.updateClock});
  expect(compiled.packets.map(packet=>packet.damage.damageType)).toEqual([10,6]);
  expect(compiled.packets.every(packet=>packet.sourceDamageEventsEnabled===true)).toBe(true);
});
it('uses native fire updates, permits per-tick source counts, and continues to exclude the P2 cast',()=>{
  const result=replay(ruby,103002274,{150:3}),event=result.state.markExecutions[0];
  const ticks=compileCnFireTimerUpdates(event.timerUpdates).ticks;
  expect(ticks).toHaveLength(6);
  const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:40,masteryCriticalChance:0,criticalRandom:1};
  const compiled=compileCnMarkEvents({scenario:result.scenario,consumptions:[{...event,damage,dotDamage:damage,
    timerCounts:event.timerUpdates.map(update=>({timeMs:update.timeMs,count:update.timeMs<3000?1:2,sourceSequencePath:[update.timeMs,4]}))}],
    propertyTagSource:'element-types',elementSources:result.objects,elementClock:result.binding.nativeLayerState.updateClock});
  const dots=compiled.packets.filter(packet=>packet.generatedMarkKind==='fire-dot');
  expect(dots.map(packet=>packet.damage.attackRatioBasisPoints)).toEqual([1000,1000,2000,2000,2000,2000]);
  expect(dots.every(packet=>packet.sourceDamageEventsEnabled===false)).toBe(true);
  const p2=hetia.objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===107001283);
  expect(supportsCnSourceCommonConsumption(p2,result.formulas,new Map(result.objects.map(object=>[object.key,object])))).toBe(false);
});
it('routes actual ice through target state with an explicit hypothetical policy and preserves Block lifetime',()=>{
  const result=replay(luluka,108002268,{350:3}),control=result.state.consumePackEvents[0];
  const binding={objects:result.objects,formulas:result.formulas,
    events:[control,{...control,id:'repeat-control',timeMs:700,sourceSequencePath:[35,1]}],
    contextsByActor:{a:{damage:{attack:1000},weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}},
    elementState:{policy:'declared-empty-target-element-reference',sourceSnapshotId:sourceFixture.sourceSnapshotId,targetId:'boss',
      abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:12345},updateClock:result.binding.nativeLayerState.updateClock,
      controlReference:{policy:'stationary-hypothetical-target-no-extra-immunity',diminishingReturns:false}}};
  const compiled=compileCnTargetInjectionPackets({scenario:result.scenario,binding,skillBindings:{catalog:luluka.bundle},resolveActorProperty:result.state.resolveProperty});
  expect(compiled.unhandled).toEqual([]);
  expect(compiled.journal).toContainEqual(expect.objectContaining({elementId:394,kind:'target-control-reference',durationMs:500}));
  expect(compiled.journal).toContainEqual(expect.objectContaining({elementId:394,kind:'target-control-blocked-existing',timeMs:700}));
  expect(compiled.commands.filter(command=>command.operation==='apply')).toHaveLength(1);
});
it('applies actual target property sources once and keeps Coexist instances independently visible',()=>{
  const result=replay(earth,199003241,{650:3});
  const property=result.state.consumePackEvents.find(event=>event.targetElements[0].elementId===695);
  const binding={objects:result.objects,formulas:result.formulas,events:[property,{...property,id:'second-earth-property',timeMs:700,sourceSequencePath:[35,1]}],
    contextsByActor:{a:{damage:{attack:1000},weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}},
    elementState:{policy:'declared-empty-target-element-reference',sourceSnapshotId:sourceFixture.sourceSnapshotId,targetId:'boss',
      abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:12345},updateClock:result.binding.nativeLayerState.updateClock}};
  const compiled=compileCnTargetInjectionPackets({scenario:result.scenario,binding,skillBindings:{catalog:earth.bundle},resolveActorProperty:result.state.resolveProperty});
  expect(compiled.unhandled).toEqual([]);
  const applications=compiled.commands.filter(command=>command.operation==='apply');
  expect(applications).toHaveLength(2);expect(new Set(applications.map(command=>command.effectId)).size).toBe(2);
  expect(applications.every(command=>command.modifiers[0].attributeId===202&&command.modifiers[0].valueRaw===60)).toBe(true);
  expect(result.state.markExecutions[0].extraPropertiesSourceBound).toBe(true);
  const thunder=replay(ruby,103002273,{250:3}).state;
  expect(thunder.commands).toContainEqual(expect.objectContaining({targetId:'a',modifiers:expect.arrayContaining([
    expect.objectContaining({attributeId:29,valueRaw:30})])}));
});
it('admits only independent Own receipts whose current routing proves the Hero receiver',()=>{
  const scenario={build:ruby.bundle.build,sourceSnapshot:{id:ruby.roster.sourceSnapshotId},time:{durationMs:4000,fps:60},
    actors:[{id:'a',characterId:103002,nativeOwnedSkills:{complete:true,levels:{10300212:1}}}],enemy:{id:'boss'},
    actions:[{id:'E',actorId:'a',skillId:10300212,type:'skill',startMs:0,endMs:4000}]};
  const receipt={id:'tail-own',actorId:'a',actionId:'E',controlId:10300212,formIndex:0,ordinal:32,frameIndex:37,
    timeMs:620,sourceSequencePath:[31,2],ownInjectionAdmitted:true,consumePackCanConsume:true,consumePackTargetAdmitted:true,
    independentInstanceId:'native-independent',injectionTargetActorId:'a',injectionOwnerRouting:'native-owner-or-self'};
  const binding={catalog:ruby.programs,objects:ruby.objects,formulas:ruby.formulas.map(formula=>formula.nativeProgram??formula),gradeByActor:{a:0},
    randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{sourceConsumePacks:{policy:'source-shared-common-pack-reference',
      ownChecksPolicy:'source-shared-common-check-reference',consumptionPolicy:'source-common-consumption-reference',
      ownedParameters:{rows:ruby.sourceTables.skillsub_ele_value,skillDefinitions:ruby.sourceTables.skill}}}};
  const known=bindCnActionLayerInjections({scenario,binding:{...binding,receipts:[receipt]}});
  expect(known.nativeConsumePackApplications.map(event=>event.element.data.fields.elementConfigId)).toEqual([103002272,103002277]);
  const {injectionTargetActorId,injectionOwnerRouting,...unproven}=receipt;
  const pending=bindCnActionLayerInjections({scenario,binding:{...binding,receipts:[unproven]}});
  expect(pending.nativeConsumePackApplications).toEqual([]);
  expect(pending.unhandled.map(event=>event.sourceKey)).toContain('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_103002277.asset|0');
});
