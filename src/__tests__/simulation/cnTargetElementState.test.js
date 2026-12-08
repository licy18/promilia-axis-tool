import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import star from '../../data/generated/cn-character-sources/cnCharacterSource_199002.json';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const objects=[...new Map([...source.objects,...source.summonSource.objects].map(object=>[object.key,object])).values()];
const formulas=source.formulas.map(formula=>formula.nativeProgram??formula);
const node=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const mark=node(101003079),damage=node(101003110),snapshot=source.sourceSnapshotId;
const scenario={sourceSnapshot:{id:snapshot},actors:[{id:'a',characterId:101003}],enemy:{id:'boss'},
  actions:[{id:'E',actorId:'a',skillId:10100312},{id:'heavy',actorId:'a',skillId:10100310}],time:{durationMs:20000}};
const policy=seed=>({policy:'declared-empty-target-element-reference',sourceSnapshotId:snapshot,targetId:'boss',
  abnormalResistance:0,randomSource:{policy:'seeded-reference',seed},
  updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}});
const event=(id,timeMs,path,actionId='E')=>({id,actorId:'a',actionId,timeMs,sourceSequencePath:path});
const params=damage.data.fields.formulaParams.fields.formulaParamValues;
const make=seed=>createCnTargetElementState({scenario,binding:policy(seed??12345),objects,formulas,
  // Explicit empty source-actor element state for this isolated kernel test.
  resolveActorProperty:()=>0});

it('uses the same MutuallyExclusive deadline rule for a receiving entity and cancels superseded child expiry',()=>{
  const receiver={...scenario,enemy:{id:'npc'},time:{durationMs:50000}},buff=star.objects.find(o=>o.data.fields.elementConfigId===199002261);
  const state=createCnTargetElementState({scenario:receiver,binding:{...policy(12345),targetId:'npc',
    updateClock:{...policy(12345).updateClock,entityOrderIndex:4}},objects:star.objects,
    formulas:star.formulas.map(f=>f.nativeProgram??f),resolveActorProperty:()=>0});
  expect(state.inject(event('first',0,[0,2]),buff)).toMatchObject({handled:true,admitted:true});
  expect(state.inject(event('same-end',0,[0,3]),buff)).toMatchObject({handled:true,admitted:false});
  const shorter=structuredClone(buff);shorter.data.fields.time=1000;
  expect(state.inject(event('shorter',1000,[50,2]),shorter)).toMatchObject({handled:true,admitted:false});
  expect(state.inject(event('later',5000,[250,2]),buff)).toMatchObject({handled:true,admitted:true});
  state.advance(event('after-first-expiry',25000,[1250,5]));
  const active=()=>resolveActiveEffectsAt(createEffectRuntimeTimeline({scenario:{...receiver,time:{...receiver.time,fps:60,unit:'ms'}},generatedCommands:state.commands}),25000,
    {targetKind:'enemy',targetId:'npc',calculatorOnly:true,settlingSourceSequencePath:[1250,6]});
  expect(active().some(e=>e.modifiers.some(m=>m.attributeId===1))).toBe(true);
  state.clear(event('death',26000,[1300,1]),'entity-removed');state.finish();
  const removals=state.journal.filter(e=>e.kind==='target-element-remove'&&e.elementId===199002266);
  expect(removals.map(e=>[e.timeMs,e.parentRemovalReason])).toEqual([[5000,'mutually-exclusive-longer'],[26000,'entity-removed']]);
  expect(state.journal.filter(e=>e.kind==='target-mutually-exclusive-rejected')).toHaveLength(2);
  expect(state.pending).toEqual([]);
});

it('reads the actual fireworks condition before and after the E mark in source order',()=>{
  const state=make();
  expect(state.evaluate(event('before',100,[5,2,0]),101100,params).value).toBe(0);
  expect(state.inject(event('E-mark',100,[5,2,1]),mark)).toMatchObject({handled:true,admitted:true});
  expect(state.evaluate(event('after',100,[5,2,2]),101100,params).value).toBe(1);
  const applied=state.commands.find(command=>command.effectId===`cn-native-target:${mark.key}`);
  expect(applied).toMatchObject({targetKind:'enemy',targetId:'boss',sourceActorId:'a',sourceActionId:'E'});
});

it('keeps same-time source events before native reference expiry and removes the mark afterwards',()=>{
  const state=make();state.inject(event('E-mark',100,[5,2]),mark);
  const expiry=state.journal.find(entry=>entry.kind==='target-buff-apply').lifetime.expiresAtMs;
  expect(state.evaluate(event('before-expiry',expiry,[Math.floor(expiry/20),3]),101100,params).value).toBe(1);
  expect(state.evaluate(event('after-expiry',expiry,[Math.floor(expiry/20),5]),101100,params).value).toBe(0);
  expect(state.commands.some(command=>command.operation==='remove'&&command.timeMs===expiry)).toBe(true);
});
it('reads historical target presence from actual effects after the source executor has finished the whole window',()=>{
  const state=make();state.inject(event('old-mark',100,[5,2]),mark);state.inject(event('refreshed-mark',200,[10,2]),mark);state.finish();
  const timeline=createEffectRuntimeTimeline({scenario:{...scenario,time:{...scenario.time,fps:60,unit:'ms'}},generatedCommands:state.commands});
  const count=(timeMs,path)=>state.readElementCountAt({elementId:101003079,timeMs,sourceSequencePath:path,
    activeEffects:resolveActiveEffectsAt(timeline,timeMs,{targetKind:'enemy',targetId:'boss',calculatorOnly:true,settlingSourceSequencePath:path})});
  expect(count(100,[5,1])).toBe(0);expect(count(100,[5,3])).toBe(1);expect(count(150,[7,3])).toBe(1);
  const expiry=state.journal.filter(row=>row.kind==='target-buff-apply').at(-1).lifetime.expiresAtMs;
  expect(count(expiry,[expiry/20,3])).toBe(1);expect(count(expiry,[expiry/20,5])).toBe(0);
});
it('does not turn a target element with unresolved source behavior into a guessed absent condition',()=>{
  const state=make(),unsupported=structuredClone(mark);unsupported.source.type='UnknownTargetElement';
  state.inject(event('unresolved-mark',100,[5,2]),unsupported);state.finish();
  expect(()=>state.readElementCountAt({elementId:101003079,timeMs:200,sourceSequencePath:[10,2],activeEffects:[]}))
    .toThrow('依赖未接入的目标效果');
});

it('refreshes Cover from a new E and cancels the superseded expiration',()=>{
  const state=make();state.inject(event('E-first',0,[0,2]),mark);
  state.inject(event('E-second',5000,[250,2]),mark);
  expect(state.evaluate(event('later',12000,[600,2]),101100,params).value).toBe(1);
  expect(state.evaluate(event('expired',16000,[800,2]),101100,params).value).toBe(0);
});

it('extends a stacked target DoT without resetting its timer or replacing the first source snapshot',()=>{
  const dot=structuredClone(damage);
  dot.source.type='ConfigTDotDamageElementParams';
  Object.assign(dot.data.fields,{
    baseIntParams:[1,2],formulaParams:{fields:{function_1:1,function_2:2,formulaParamValues:[0,0,0,0,0,0,10000]}},
    damageType:{rawValue:9},damageSourceType:{rawValue:0},dotTimeType:{rawValue:2},dotType:{rawValue:2},
    combineType:{rawValue:4},combineNumber:2,executeTargetType:{rawValue:0},inheritType:{rawValue:0},clearType:{rawValue:0},
    snapshot:true,startExecute:false,endDamageFunctionId:0,recoverSP:0,petRecoverSP:0,minimunHpValue:0,weakBreakDamageRate:0,
    useOneBreak:false,mercy:false,mutuallyExclusiveId:0,cancelWithTags:[],collectionDamage:false,time:300,timeInterval:100,executeCount:0
  });
  const state=createCnTargetElementState({scenario,binding:policy(12345),objects:[dot],formulas});
  const first={...event('first-dot',0,[0,2]),nativePetInstanceId:'pet-first'};
  const {timeTrigger}=state.inject(first,dot);
  expect(timeTrigger).toBeDefined();
  const clockEvent=timeMs=>({...event('update',timeMs,[timeMs/20,4,1,0]),previousTimeMs:timeMs-20});
  let laterTick;
  for(let timeMs=20;timeMs<=500;timeMs+=20){
    if(timeMs===200||timeMs===240){
      const added=state.inject({...event(`stack:${timeMs}`,timeMs,[timeMs/20,2]),nativePetInstanceId:'pet-second'},dot);
      expect(added.timeTrigger).toBeUndefined();
    }
    const update=state.updateTime(timeTrigger,clockEvent(timeMs));
    if(update.attempted)laterTick=update;
    expect(update.active).toBe(true);
  }
  expect(laterTick).toMatchObject({origin:{nativePetInstanceId:'pet-first'},dotSnapshot:{timeMs:0,sourceSequencePath:[0,2]},count:5});
  expect(state.journal.filter(row=>row.kind==='target-dot-apply').map(row=>[row.before,row.after])).toEqual([[0,1],[1,2],[2,2]]);
  expect(state.updateTime(timeTrigger,clockEvent(520))).toMatchObject({finished:true,active:false});
  state.finishTime(timeTrigger,event('expire',520,[26,4,1,1]));
  expect(state.journal.at(-1)).toMatchObject({kind:'target-element-remove',timeMs:520,reason:'source-lifetime'});
  expect(state.updateTime(timeTrigger,clockEvent(540))).toEqual({active:false});
});

it('does not turn an unimplemented prior mark mutation into an empty target state',()=>{
  const state=make(),unknown=structuredClone(mark);unknown.data.fields.clearType.rawValue=32;
  expect(state.inject(event('unbound',0,[0,2]),unknown).handled).toBe(false);
  expect(()=>state.evaluate(event('damage',20,[1,2]),101100,params)).toThrow('unimplemented target effects');
});

it('preserves the native p=0/sample=0 boundary instead of treating a false condition as an unconditional rejection',()=>{
  const state=make(22510);
  expect(state.admit(event('zero',0,[0,2]),damage)).toMatchObject({probability:0,randomSample:0,admitted:true});
  expect(make().admit(event('nonzero',0,[0,2]),damage)).toMatchObject({probability:0,admitted:false});
});

it('compiles only admitted heavy-element hits around a real target mark, keeping rejection receipts for completion checks',()=>{
  const ref=object=>({sourceKey:object.key,type:object.source.type,elementId:object.data.fields.elementConfigId,resolved:true});
  const injection=(id,timeMs,path,object,actionId='heavy',skillId=48012401)=>({...event(id,timeMs,path,actionId),
    skillId,battleTimeSeconds:timeMs/1000,targetAdmitted:true,targetElements:[ref(object)],recoveryIdsBySource:{[object.key]:'1'}});
  const events=[injection('marked',20,[1,2],damage),injection('expired',16000,[800,2],damage),
    injection('before',0,[0,1],damage),injection('mark',0,[0,2],mark,'E',10100312)];
  const result=compileCnTargetInjectionPackets({scenario,resolveActorProperty:()=>0,
    skillBindings:{catalog:{...source.bundle,skills:[...source.bundle.skills,...source.summonSource.skills]},
      ownedByActor:{a:{complete:true,levels:{48012401:1,10100301:1}}}},
    binding:{objects,formulas,events,elementState:policy(12345),damagePropertySource:'native-element-type',contextsByActor:{a:{damage:{attack:1000,attackerLevel:50,targetDefense:0},
      weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}});
  expect(result.packets.map(packet=>packet.hitKey)).toEqual(['marked:damage:0']);
  expect(result.packets[0].damage).toMatchObject({elementPropertyId:52,elementDownPropertyId:62,elementCalFactor:10000});
  expect(result.rejectedDamageHits.map(hit=>hit.hitKey)).toEqual(['before:damage:0','expired:damage:0']);
});

it('applies the actual conditional fire-resistance reduction to the Boss when the source grade element exists',()=>{
  const state=createCnTargetElementState({scenario,binding:policy(12345),objects,formulas,
    resolveActorProperty:query=>query.parameters[-query.item.customInt]===101003214?1:0});
  state.inject(event('E',0,[0,2]),mark);
  const property=node(101003215);
  expect(state.inject(event('debuff',20,[1,2]),property)).toMatchObject({handled:true,admitted:true});
  expect(state.commands.find(command=>command.effectId===`cn-native-target:${property.key}`)).toMatchObject({
    targetKind:'enemy',targetId:'boss',modifiers:[{attributeId:62,bucket:'dynamicExtra',valueRaw:-1200}]});
});
