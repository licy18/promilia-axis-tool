import {describe,it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109001.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import rosterConsume from '../../../fixtures/client-intake/cn-roster-consume-souls-2451868.json';
import {createCnAccumulatedConsumeProfile} from '../../simulation/mechanics/cnAccumulatedConsume';

const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(o=>[o.key,o])).values()];
const create=(id=109001377)=>createCnAccumulatedConsumeProfile({element:objects.find(o=>o.data.fields.elementConfigId===id),objects});
const burst={ownerActorId:'moyin',controlledActorId:'moyin',elementType:7,oldCount:4,newCount:0};
describe('current accumulated consume source',()=>{
  it('uses the decoded Player stack child for the current wind return instead of a property injection',()=>{
    const runtime=createCnAccumulatedConsumeProfile({element:xiaoyu.objects.find(o=>o.data.fields.elementConfigId===101010219),objects:xiaoyu.objects});
    expect(runtime.children.map(c=>c.data.fields.elementConfigId)).toEqual([750]);expect(runtime.effectTargets).toEqual([100]);
    expect(runtime.onBurst({...burst,elementType:2,oldCount:2,newCount:0})).toMatchObject({triggered:true,credit:0});
    expect(runtime.onBurst({...burst,elementType:2,controlledActorId:'other',oldCount:2,newCount:0})).toMatchObject({counted:false,credit:0});
  });
  it('uses actual removal and triggers only once per burst while retaining credit',()=>{
    const runtime=create();
    expect(runtime.onBurst(burst)).toMatchObject({counted:true,triggered:true,totalCount:4,credit:3});
    expect(runtime.onBurst({...burst,oldCount:1,newCount:1})).toMatchObject({counted:false,triggered:false,totalCount:4,credit:3});
    expect(runtime.onBurst({...burst,oldCount:1,newCount:0})).toMatchObject({triggered:true,totalCount:5,credit:3});
  });
  it('suspends counting off field without clearing prior credit, and accepts shared consumption',()=>{
    const runtime=create();runtime.onBurst(burst);
    expect(runtime.onBurst({...burst,controlledActorId:'miti'})).toMatchObject({counted:false,totalCount:4,credit:3});
    expect(runtime.onBurst({...burst,consumingActorId:'miti',oldCount:1,newCount:0})).toMatchObject({triggered:true,totalCount:5,credit:3});
  });
  it('keeps wind and thunder recorders independent and rejects gains or other elements',()=>{
    const wind=create(109001376),thunder=create();
    expect(wind.onBurst(burst)).toMatchObject({counted:false,totalCount:0});
    expect(thunder.onBurst({...burst,oldCount:0,newCount:2})).toMatchObject({counted:false,totalCount:0});
    expect(wind.onBurst({...burst,elementType:2})).toMatchObject({triggered:true,totalCount:4,credit:3});
    expect(thunder.onBurst(burst)).toMatchObject({triggered:true,totalCount:4,credit:3});
  });
  it('requires the decoded reset policy and supported effect target instead of defaulting unknowns',()=>{
    for(const change of [f=>delete f.clearTypes,f=>f.clearTypes.push({rawValue:0}),f=>f.effectList[0].fields.targetType.rawValue=1]){
      const rows=structuredClone(objects),element=rows.find(o=>o.data.fields.elementConfigId===109001377);change(element.data.fields);
      expect(createCnAccumulatedConsumeProfile({element,objects:rows})).toBeNull();
    }
  });
  it('keeps the native signed all-bits mask and combines different consumed elements under one threshold',()=>{
    const objects=rosterConsume.nativeElementDefinitions,element=objects.find(o=>o.data.fields.elementConfigId===19011101);
    const runtime=createCnAccumulatedConsumeProfile({element,objects});
    expect(runtime.onBurst({...burst,elementType:1,oldCount:1,newCount:0})).toMatchObject({counted:true,triggered:false,credit:1});
    expect(runtime.onBurst({...burst,elementType:5,controlledActorId:'other',oldCount:1,newCount:0})).toMatchObject({counted:false,triggered:false,credit:1});
    expect(runtime.onBurst({...burst,elementType:5,oldCount:1,newCount:0})).toMatchObject({counted:true,triggered:true,totalCount:2,credit:0});
    expect(runtime.onBurst({...burst,elementType:7,oldCount:4,newCount:0})).toMatchObject({counted:true,triggered:true,totalCount:6,credit:2});
  });
  it('requires the local party receiver binding and ignores the stored mask only when the native filter is disabled',()=>{
    const objects=rosterConsume.nativeElementDefinitions,element=objects.find(o=>o.data.fields.elementConfigId===19011601);
    expect(createCnAccumulatedConsumeProfile({element,objects})).toBeNull();
    const runtime=createCnAccumulatedConsumeProfile({element,objects,allHeroReference:true});
    expect(runtime.effectTargets).toEqual([15]);
    expect(runtime.onBurst({...burst,elementType:5,oldCount:1,newCount:0})).toMatchObject({counted:true,triggered:true,credit:0});
  });
});
