import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnFreezeElementConsumer} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';

const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101008.json','utf8'));
const source=raw.objects.find(object=>object.data.fields.elementConfigId===101008086);
const aeniss=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_112002.json','utf8'));
const targetOnly=aeniss.objects.find(object=>object.data.fields.elementConfigId===112002095);
const maple=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
const ownFreeze=maple.objects.find(object=>object.data.fields.elementConfigId===199008121);
const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},
  bullet:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
const setup=(controller='hero',bulletFlags=true,element=source)=>{
  const entityFlags=bulletFlags?flags:{actor:flags.actor,enemy:flags.enemy};
  const world=createCnSharedFreezeWorld({entityFlags}),output={journal:[],freezeRequests:[]};
  const consume=createCnFreezeElementConsumer({run:{actorId:'hero',actionId:'pepe',freezeEntityReference:{
    policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero','other'],
    singleControlledActorId:controller,nonHeroBackground:false}},
    config:{objects:[element],enemyId:'boss',entityFlags},freezeWorld:world,output});
  const event={id:'pepe-bullet-hit',sourceSequencePath:[0,4,0]},sample={timeMs:0,sourceSequencePath:[0,5,0]};
  const ref={sourceKey:`${element.source.assetPath}|${element.source.localId}`,elementId:element.data.fields.elementConfigId,type:element.source.type};
  const identity={policy:'source-bullet-owner-control-reference',attackerEntityId:'hero',sourceEntityId:'hero',creatorEntityId:'pepe-bullet'};
  return {world,output,apply:change=>consume(event,ref,sample,null,{...identity,...change})};
};
it('uses the real Pepe source to freeze its Hero, target and actual creator bullet with separate native ignore flags',()=>{
  const {output,apply}=setup();expect(apply()).toBe(true);
  expect(output.freezeRequests.map(row=>[row.kind,row.id,row.ignoreGlobalScale]))
    .toEqual([['actor','hero',true],['enemy','boss',true],['bullet','pepe-bullet',false]]);
  expect(output.journal).toMatchObject([{admitted:true,injectionKind:'bullet-target',attackerEntityId:'hero',
    sourceEntityId:'hero',creatorEntityId:'pepe-bullet'}]);
});
it('routes actual Maple own Source and Target freezes to the Hero while leaving Boss and creator unaffected',()=>{
  const {world,output,apply}=setup('hero',false,ownFreeze);
  expect(apply({policy:'source-bullet-own-owner-control-reference',executorEntityId:'hero'})).toBe(true);
  expect(output.freezeRequests.map(row=>[row.kind,row.id,row.interpolateFrameCount,row.injectionKind]))
    .toEqual([['actor','hero',0,'bullet-own'],['actor','hero',-1,'bullet-own']]);
  expect(world.entityScale({kind:'actor',id:'hero',globalScale:1,...flags.actor})).toBe(0);
  expect(world.entityScale({kind:'enemy',id:'boss',globalScale:1,...flags.enemy})).toBe(1);
  expect(world.entityScale({kind:'bullet',id:'pepe-bullet',globalScale:1,...flags.bullet})).toBe(1);
});
it('preserves the off-field gate and leaves unbound Item-own executor identities unknown',()=>{
  const off=setup('other',false,ownFreeze);expect(off.apply({policy:'source-bullet-own-owner-control-reference',executorEntityId:'hero'})).toBe(true);
  expect(off.world.snapshot().active).toBe(0);expect(off.output.journal[0].reason).toBe('source-attacker-not-controlling');
  const item=setup('hero',false,ownFreeze);expect(item.apply({policy:'source-bullet-own-owner-control-reference',executorEntityId:'item'})).toBe(false);
  expect(item.world.snapshot().active).toBe(0);
});
it('rejects the freeze of an off-field Hero attacker before starting source, target or creator freezes',()=>{
  const {world,output,apply}=setup('other');expect(apply()).toBe(true);
  expect(output.freezeRequests).toHaveLength(0);expect(world.snapshot().active).toBe(0);
  expect(output.journal).toMatchObject([{admitted:false,reason:'source-attacker-not-controlling'}]);
});
it('keeps an independent or Item bullet attacker instead of silently substituting its Hero source',()=>{
  const {output,apply}=setup('other');expect(apply({attackerEntityId:'coffin-item',sourceEntityId:'hero'})).toBe(true);
  expect(output.freezeRequests).toMatchObject([{kind:'actor',id:'coffin-item'},{kind:'enemy',id:'boss'},{kind:'bullet',id:'pepe-bullet'}]);
  expect(output.journal).toMatchObject([{admitted:true,attackerEntityId:'coffin-item',sourceEntityId:'hero'}]);
});
it('requires creator time flags before mutating any shared freeze state',()=>{
  const {world,apply}=setup('hero',false);expect(()=>apply()).toThrow('explicit bullet clock flags');
  expect(world.snapshot().active).toBe(0);
});
it('executes actual Aeniss 095 on the target and real creator without using its inactive Source interpolation',()=>{
  const {world,output,apply}=setup('hero',true,targetOnly);expect(apply()).toBe(true);
  expect(output.freezeRequests.map(row=>[row.kind,row.id,row.ignoreGlobalScale,row.configuredInterpolateFrameCount,row.interpolateFrameCount]))
    .toEqual([['enemy','boss',true,2,-1],['bullet','pepe-bullet',false,2,-1]]);
  const scale=(kind,id)=>world.entityScale({kind,id,globalScale:1,...flags[kind]});
  expect(scale('actor','hero')).toBe(1);expect(scale('bullet','pepe-bullet')).toBeLessThan(1);expect(scale('enemy','boss')).toBeLessThan(1);
  for(const timeMs of [20,40,60])world.beginFrame({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,
    globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1});
  expect(scale('bullet','pepe-bullet')).toBe(1);expect(scale('enemy','boss')).toBe(1);expect(world.snapshot().active).toBe(0);
});
it('still rejects real unbound positive Source interpolation and rejects an off-field 095 attacker',()=>{
  const active=structuredClone(targetOnly);active.data.fields.freezeSource=true;
  const unsupported=setup('hero',true,active);expect(unsupported.apply()).toBe(false);expect(unsupported.world.snapshot().active).toBe(0);
  const offField=setup('other',true,targetOnly);expect(offField.apply()).toBe(true);
  expect(offField.output.freezeRequests).toEqual([]);expect(offField.output.journal[0]).toMatchObject({admitted:false,reason:'source-attacker-not-controlling'});
});
