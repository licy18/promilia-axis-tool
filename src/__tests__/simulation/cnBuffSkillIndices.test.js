import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-bond-skill-indices-2160028.json';
import {compileCnBuffSkillIndices,countCnBoundElementLayersAt} from '../../simulation/mechanics/cnBuffSkillIndices';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';
import layers from '../../../fixtures/client-intake/cn-xiaoyu-layer-injections-2160028.json';
import {compileCnLayerInjections,evaluateCnCounterCondition} from '../../simulation/mechanics/cnLayerInjections';
import fullCounter from '../../../fixtures/client-intake/cn-xiaoyu-full-counter-condition-2160028.json';
import current from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {compileCnCounterDispels} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnWindMarkGains} from '../../simulation/mechanics/cnMarkEventCompiler';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {CN_LIVE_35102511_BUILD,CN_PUBLIC_BETA_BUILD} from '../../simulation/compiler/cnSourceSnapshot';
const parent=source.objects.find(o=>o.data.fields.elementConfigId===101010129);
const scenario={time:{durationMs:20000},enemy:{id:'e'},actors:[{id:'a',characterId:101010}],actions:[{id:'q',type:'skill',actorId:'a',startMs:0,durationMs:19000}]};
const availability={a:{10101010:true,10101001:true,10101042:true}};
const apply=(id,timeMs)=>({id,actorId:'a',actionId:'q',timeMs,sourceSequencePath:[timeMs],element:parent});
const resolve=(result,skillId,timeMs)=>compileCnSkillIndexState({scenario,events:result.events}).resolve({actorId:'a',skillId,timeMs,sourceSequencePath:[99999]});
describe('CN bound buff skill-index children',()=>{
  it('queries the parent across same-frame application, dispel, reapplication and expiry in source order',()=>{
    const {elementWindows}=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,
      applications:[{...apply('first',100),sourceSequencePath:[1]},{...apply('again',500),sourceSequencePath:[3]}],
      clears:[{id:'clear-parent',actorId:'a',actionId:'q',timeMs:500,sourceSequencePath:[2],admitted:true,targets:[parent]}]});
    const count=(timeMs,sequence,actorId='a')=>countCnBoundElementLayersAt(elementWindows,
      {actorId,elementId:101010129,timeMs,sourceSequencePath:sequence});
    expect(count(100,[0])).toBe(0);
    expect(count(100,[2])).toBe(1);
    expect(count(500,[1])).toBe(1);
    expect(count(500,[2,1])).toBe(0);
    expect(count(500,[4])).toBe(1);
    expect(count(500,[4],'other')).toBe(0);
    expect(count(10500,[0])).toBe(0);
  });
  it('receipts the actual Block-buff clear without broadly accepting Block targets as counters',()=>{
    const sourceKey=`${parent.source.assetPath}|${parent.source.localId}`;
    const element=current.objects.find(object=>object.source.type==='ConfigTImmuneElementParams'&&
      object.data.fields.elementImmuneType?.rawValue===1&&object.data.fields.immuneType?.rawValue===1&&
      object.data.fields.immuneLayerType?.rawValue===1&&object.data.fields.elementDataList?.some(ref=>`${ref.assetPath}|${ref.localId}`===sourceKey));
    expect(element).toBeDefined();
    const refs=element.data.fields.elementDataList,index=refs.findIndex(ref=>`${ref.assetPath}|${ref.localId}`===sourceKey),
      targets=refs.filter(ref=>!ref.null).map(ref=>current.objects.find(object=>`${object.source.assetPath}|${object.source.localId}`===`${ref.assetPath}|${ref.localId}`));
    const event={id:'clear',build:'2160028',actorId:'a',actionId:'q',timeMs:500,sourceSequencePath:[500],admitted:true,element,targets};
    const generic=compileCnCounterDispels({scenario,events:[event],allowCoverBuffs:true,allowCoverProperties:true});
    expect(generic.unhandled).toContainEqual(expect.objectContaining({eventId:'clear',index,sourceKey}));
    const input={scenario,objects:source.objects,availability,clears:[event]},empty=compileCnBuffSkillIndices(input),
      active=compileCnBuffSkillIndices({...input,applications:[apply('active',100)]});
    expect(empty.dispelReceipts).toEqual([{eventId:'clear',index,sourceKey,actorId:'a',timeMs:500,removedApplicationId:null}]);
    expect(active.dispelReceipts).toEqual([{eventId:'clear',index,sourceKey,actorId:'a',timeMs:500,removedApplicationId:'active'}]);
    expect(active.elementWindows).toEqual([expect.objectContaining({startMs:100,endMs:500,reason:'dispel'})]);
  });
  it('emits both persistent wind injections once for an accepted parent and retains marks after expiry',()=>{
    const result=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,
      applications:[apply('bond',100),apply('blocked',500)],persistentWindGains:true});
    expect(result.commonMarkGains.map(g=>g.id)).toEqual(['bond:persistent-mark:0','bond:persistent-mark:1']);
    const binding={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,
      admissionById:Object.fromEntries(result.commonMarkGains.map(g=>[g.id,true]))};
    const wind=compileCnWindMarkGains({scenario,gains:result.commonMarkGains,binding});
    expect(wind.transitions.map(t=>[t.timeMs,t.count])).toEqual([[100,1],[100,2]]);
    expect(result.commonMarkGains.every(g=>g.timeMs<10100)).toBe(true);
    expect(()=>compileCnWindMarkGains({scenario,gains:result.commonMarkGains,binding:{...binding,admissionById:{}}})).toThrow('native admission');
    binding.admissionById['bond:persistent-mark:1']=false;
    expect(compileCnWindMarkGains({scenario,gains:result.commonMarkGains,binding}).transitions.at(-1).count).toBe(1);
  });
  it('blocks only new counter injections and preserves existing stacks until explicitly cleared',()=>{
    const buff=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,applications:[apply('bond',100)]});
    const events=[99,100,101,10100].map((timeMs,i)=>({id:`gain-${i}`,build:'2160028',actorId:'a',actionId:'q',timeMs,
      sourceSequencePath:[999,i],element:layers.objects.find(o=>o.data.fields.elementConfigId===101010189),
      targets:[layers.objects.find(o=>o.data.fields.elementConfigId===101010115)],formulas:layers.formulas,selfHeroGrade:0,randomSample:5000}));
    const result=compileCnLayerInjections({scenario,events,immunityWindows:buff.immunityWindows});
    expect(result.commands.map(c=>c.timeMs)).toEqual([99,10100]);
    const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
    expect(resolveActiveEffectsAt(timeline,500,{targetKind:'actor',targetId:'a',calculatorOnly:true})[0].stacks).toBe(5);
    expect(resolveActiveEffectsAt(timeline,10101,{targetKind:'actor',targetId:'a',calculatorOnly:true})[0].stacks).toBe(10);
    expect(result.journal.filter(j=>j.reason==='immune-new-element')).toHaveLength(2);
    const thresholdEvents=[...Array.from({length:19},(_,i)=>({...events[0],id:`initial-${i}`,sourceSequencePath:[i]})),...events.slice(1)];
    const threshold=compileCnLayerInjections({scenario,events:thresholdEvents,immunityWindows:buff.immunityWindows});
    const thresholdTimeline=createEffectRuntimeTimeline({scenario,generatedCommands:threshold.commands});
    const query=timeMs=>evaluateCnCounterCondition({effectTimeline:thresholdTimeline,actorId:'a',timeMs,sourceSequencePath:[9999],
      program:fullCounter.program,parameters:fullCounter.trigger.data.fields.formulaParams.fields.formulaParamValues,objects:layers.objects});
    expect(query(101)).toMatchObject({passed:false,queries:[{count:95}]});
    expect(query(10101)).toMatchObject({passed:true,queries:[{count:100}]});
    const cleared=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,applications:[apply('bond',100)],
      clears:[{id:'clear',actorId:'a',actionId:'q',timeMs:500,sourceSequencePath:[50],admitted:true,targets:[parent]}]});
    const sameFrame=[49,51].map((n,i)=>({...events[2],id:`boundary-${i}`,timeMs:500,sourceSequencePath:[n]}));
    expect(compileCnLayerInjections({scenario,events:sameFrame,immunityWindows:cleared.immunityWindows}).commands.map(c=>c.id)).toEqual(['boundary-1:0']);
    const other=structuredClone(events[2]);other.actorId='b';
    expect(compileCnLayerInjections({scenario:{...scenario,actions:[...scenario.actions,{id:'q',actorId:'b'}]},events:[other],
      immunityWindows:buff.immunityWindows}).commands).toHaveLength(1);
  });
  it('generates the stationary clock without application IDs or handwritten timer events',()=>{
    const input={scenario,objects:source.objects,availability,applications:[apply('bond',103)],gradeByActor:{a:4},formulas:source.formulas,
      timers:{policy:'stationary-unscaled-reference',stepMs:20}};
    const result=compileCnBuffSkillIndices(input);
    expect(result.packets.map(p=>p.timeMs)).toEqual([120,1120,2120,3120,4120,5120,6120,7120,8120,9120]);
    expect(result.packets.reduce((n,p)=>n+p.energy.amount,0)).toBe(30);
    expect(result.journal.find(j=>j.operation==='timer-clock')).toMatchObject({policy:'stationary-unscaled-reference',ordering:'after-action-events'});
    expect(compileCnBuffSkillIndices({...input,gradeByActor:{a:3}}).packets).toHaveLength(0);
    expect(()=>compileCnBuffSkillIndices({...input,gradeByActor:{}})).toThrow('explicit actor grade');
    expect(()=>compileCnBuffSkillIndices({...input,timers:{...input.timers,updatesByApplication:{}}})).toThrow('without manual');
    const cleared=compileCnBuffSkillIndices({...input,clears:[{id:'clear',actorId:'a',actionId:'q',timeMs:1120,
      sourceSequencePath:[0,99],admitted:true,targets:[parent]}]});
    expect(cleared.packets.map(p=>p.timeMs)).toEqual([120]);
  });
  it('fires 11 ticks including expiry frame on 35102511 float32 clock while preserving 3217420 10-tick parity and dispel cutoff',()=>{
    const liveScenario={...scenario,build:CN_LIVE_35102511_BUILD};
    const betaScenario={...scenario,build:CN_PUBLIC_BETA_BUILD};
    // 3217420 & 35102511 both set 101010217 enhanceable=true (unlike the legacy 2160028 fixture).
    const objects=structuredClone(source.objects);
    objects.find(o=>o.data.fields.elementConfigId===101010217).data.fields.enhanceable=true;
    const baseInput={objects,availability,applications:[apply('bond',4660)],gradeByActor:{a:4},
      formulas:source.formulas,timers:{policy:'stationary-unscaled-reference',stepMs:20}};
    const liveRes=compileCnBuffSkillIndices({...baseInput,scenario:liveScenario});
    expect(liveRes.packets.map(p=>p.timeMs)).toEqual([
      4680,5680,6680,7680,8680,9680,10680,11680,12680,13660,14660,
    ]);
    // Explicit dispel before expiry stops cleanly with zero ticks at or after dispel
    const dispelled=compileCnBuffSkillIndices({...baseInput,scenario:liveScenario,
      clears:[{id:'clear-early',actorId:'a',actionId:'q',timeMs:10680,sourceSequencePath:[0,99],admitted:true,targets:[parent]}]});
    expect(dispelled.packets.map(p=>p.timeMs)).toEqual([4680,5680,6680,7680,8680,9680]);
    const dispelledBeforeExpiry=compileCnBuffSkillIndices({...baseInput,scenario:liveScenario,
      clears:[{id:'clear-before-expiry',actorId:'a',actionId:'q',timeMs:14640,sourceSequencePath:[0,99],admitted:true,targets:[parent]}]});
    expect(dispelledBeforeExpiry.packets.map(p=>p.timeMs)).toEqual([
      4680,5680,6680,7680,8680,9680,10680,11680,12680,13660,
    ]);
    // 3217420 stays frozen at legacy 10 ticks
    const betaRes=compileCnBuffSkillIndices({...baseInput,scenario:betaScenario});
    expect(betaRes.packets.map(p=>p.timeMs)).toEqual([
      4680,5680,6680,7680,8680,9680,10680,11680,12680,13680,
    ]);
  });
  it('executes grade-four SP on strict timer thresholds, one attempt per update, and stops at expiry',()=>{
    const updates=[[100,'0'],[101,'1'],[1100,'65536'],[1101,'65537'],[4100,'262144'],[4101,'262145'],[10100,'655360']]
      .map(([timeMs,elapsedRawQ16])=>({timeMs,elapsedRawQ16,sourceSequencePath:[timeMs,1]}));
    const input={scenario,objects:source.objects,availability,applications:[apply('bond',100),apply('blocked',200)],
      gradeByActor:{a:4},formulas:source.formulas,timers:{policy:'explicit-native-updates',updatesByApplication:{bond:updates}}};
    const result=compileCnBuffSkillIndices(input);
    expect(result.packets.map(p=>p.timeMs)).toEqual([101,1101,4100,4101]);
    expect(result.packets.every(p=>p.energy.amount===3&&!p.energy.enhanceable)).toBe(true);
    expect(result.unhandled).toHaveLength(2);
    expect(()=>compileCnBuffSkillIndices({...input,timers:{...input.timers,updatesByApplication:{}}})).toThrow('stream missing');
    expect(()=>compileCnBuffSkillIndices({...input,gradeByActor:{a:3}})).toThrow('no active source instance');
    expect(compileCnBuffSkillIndices({...input,gradeByActor:{a:3},timers:{...input.timers,updatesByApplication:{}}}).packets).toEqual([]);
    const cleared=compileCnBuffSkillIndices({...input,clears:[{id:'clear',actorId:'a',actionId:'q',timeMs:1101,
      sourceSequencePath:[1101,0],admitted:true,targets:[parent]}]});
    expect(cleared.packets.map(p=>p.timeMs)).toEqual([101]);
    const replacement=compileCnBuffSkillIndices({...input,applications:[apply('bond',100),apply('replacement',2000)],
      clears:[{id:'clear',actorId:'a',actionId:'q',timeMs:1101,sourceSequencePath:[1101,0],admitted:true,targets:[parent]}],
      timers:{...input.timers,updatesByApplication:{bond:updates,replacement:[{timeMs:2001,elapsedRawQ16:'1',sourceSequencePath:[2001]}]}}});
    expect(replacement.packets.map(p=>p.timeMs)).toEqual([101,2001]);
  });
  it.each([0,1,5,6])('uses the source grade conditions for bond damage-up at grade %i',grade=>{
    const result=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,applications:[apply('bond',100)],
      gradeByActor:{a:grade},formulas:source.formulas});
    const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
    const modifiers=resolveActiveEffectsAt(timeline,1000,{targetKind:'actor',targetId:'a',calculatorOnly:true}).flatMap(e=>e.modifiers);
    expect(modifiers.filter(m=>m.attributeId===21&&!m.propertyTags.length).map(m=>m.valueRaw)).toEqual(grade?[2000]:[]);
    expect(modifiers.filter(m=>m.propertyTags.includes(307)).map(m=>m.valueRaw)).toEqual(grade===6?[3000]:[]);
    expect(result.unhandled).toHaveLength(3);
    expect(resolveActiveEffectsAt(timeline,10101,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(0);
  });
  it('applies the real three child indices, blocks refresh and clears at parent expiry',()=>{
    const result=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,applications:[apply('first',100),apply('blocked',500)]});
    expect([10101010,10101001,10101042].map(id=>resolve(result,id,1000))).toEqual([2,1,1]);
    expect(result.journal.some(j=>j.operation==='blocked')).toBe(true);
    expect([10101010,10101001,10101042].map(id=>resolve(result,id,10101))).toEqual([0,0,0]);
    expect(result.unhandled).toHaveLength(5); // Three cultivation children and two persistent wind injections.
    const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
    const at=t=>resolveActiveEffectsAt(timeline,t,{targetKind:'actor',targetId:'a',calculatorOnly:true});
    expect(at(1000)[0].modifiers[0]).toMatchObject({attributeId:229,valueRaw:2500});
    expect(at(10101)).toHaveLength(0);
  });
  it('does not let an old expiry clear a replacement after an explicit parent dispel',()=>{
    const result=compileCnBuffSkillIndices({scenario,objects:source.objects,availability,applications:[apply('first',100),apply('replacement',6000)],
      clears:[{id:'clear',actorId:'a',actionId:'q',timeMs:5000,sourceSequencePath:[5000],admitted:true,targets:[parent]}]});
    expect(resolve(result,10101001,5500)).toBe(0);
    expect(resolve(result,10101001,10101)).toBe(1);
    expect(resolve(result,10101001,16001)).toBe(0);
    const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
    expect(resolveActiveEffectsAt(timeline,5500,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(0);
    expect(resolveActiveEffectsAt(timeline,10101,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(1);
  });
});
