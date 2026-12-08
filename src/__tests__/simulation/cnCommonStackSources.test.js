import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import {resolveCnCommonStackSource,CN_MARK_ELEMENT_NAMES} from '../../domain/cnCommonMarks';
import {compileCnSimpleMarkAcquisitions} from '../../simulation/mechanics/cnMarkEventCompiler';
import {createCnMarkCommands} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const stacks=source.objects.filter(object=>object.source.type==='ConfigTStackElementParams');
const simple=stacks.map(object=>({object,profile:resolveCnCommonStackSource(object)})).filter(row=>!['wind','light'].includes(row.profile.element));
const counts=Object.fromEntries(simple.map(row=>[row.profile.element,0]));
const binding={policy:'source-admitted-before-first-decay-reference',initialFireCount:0,initialThunderCount:0,initialCounts:counts};
const scenario={time:{durationMs:39000},actors:[{id:'a'}],enemy:{id:'e'},actions:[{id:'cast',actorId:'a'}]};
const propertyIds=Object.fromEntries(source.battleInfo.map(row=>[`${row.attrVal<=60?'element-up':'element-down'}:${CN_MARK_ELEMENT_NAMES[row.elementType]}`,row.attrVal]));
it('recognizes the current nine source stacks by real tags and reserves light for its callback compiler',()=>{
 expect(stacks.map(object=>resolveCnCommonStackSource(object)?.element).sort()).toEqual(['fire','thunder','ice','dark','wood','earth','wind','water','light'].sort());
 expect(resolveCnCommonStackSource(stacks.find(object=>object.data.fields.elementConfigId===950)).additionalHit).toBe(true);
 const altered=structuredClone(stacks[0]);altered.data.fields.combineNumber=100;expect(resolveCnCommonStackSource(altered)).toBeNull();
});
it('shares capped source inventory, then reads actual removals before later acquisitions',()=>{
 const gains=simple.flatMap(({object,profile},mark)=>Array.from({length:6},(_,i)=>({id:`gain:${mark}:${i}`,actorId:'a',actionId:'cast',
  timeMs:i*20,sourceSequencePath:[i,mark],element:profile.element,amount:1,sourceIdentity:object.source})));
 const consumptions=simple.map(({object,profile},index)=>({id:`remove:${index}`,actorId:'a',actionId:'cast',timeMs:200,sourceSequencePath:[10,index],
  element:profile.element,count:2,sourceIdentity:{asset:object.source.assetPath,assetPath:object.source.assetPath,localId:'0'}}));
 const state=compileCnSimpleMarkAcquisitions({scenario,gains,binding,consumptions});
 for(const {profile}of simple){const rows=state.journal.filter(row=>row.element===profile.element);expect(rows.map(row=>row.after)).toEqual([1,2,3,4,5,5,3]);}
 expect(()=>compileCnSimpleMarkAcquisitions({scenario,gains,binding:{...binding,initialCounts:{}}})).toThrow('supported resource');
});
it('keeps canonical holding modifiers equal to the actual source property records, including dark nested properties',()=>{
 const gains=simple.map(({object,profile},index)=>({id:`source:${index}`,actorId:'a',actionId:'cast',timeMs:100,sourceSequencePath:[5,index],
  element:profile.element,amount:1,sourceIdentity:object.source}));
 const state=compileCnSimpleMarkAcquisitions({scenario,gains,binding});
 const commands=createCnMarkCommands({scenario,transitions:state.transitions,elementPropertyIds:propertyIds});
 for(const {object,profile}of simple){
  const refs=object.data.fields.layerInfoList[0].fields.elementDataList;
  const expected=refs.flatMap(ref=>{
   const child=source.objects.find(object=>object.key===`${ref.assetPath}|${ref.localId}`).data.fields;
   return child.changePeopertyConditionArrayDatas?.length?child.changePeopertyConditionArrayDatas.map(row=>({
    attributeId:row.fields.changeProperty.fields.attributeID.rawValue,valueRaw:row.fields.changeProperty.fields.functionParams[0],bucket:'dynamicExtra'})):
    [{attributeId:child.attributeID.rawValue,valueRaw:child.formulaParams.fields.formulaParamValues[0],bucket:child.calculateType.rawValue===2?'dynamicPercent':'dynamicExtra'}];
  });
  const actual=commands.find(command=>command.effectId===`cn-mark:${profile.element}:holding`).modifiers.map(({attributeId,valueRaw,bucket})=>({attributeId,valueRaw,bucket}));
  expect(actual.sort((a,b)=>a.attributeId-b.attributeId)).toEqual(expected.sort((a,b)=>a.attributeId-b.attributeId));
 }
});
