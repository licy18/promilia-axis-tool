import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import hetia from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import lixia from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import earth from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import light from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {supportsCnOwnCommonMarkCheck,resolveCnSourceConsumePack} from '../../simulation/mechanics/cnMarkEventCompiler';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const cases=[[ruby,103002272],[ruby,103002293],[hetia,107001287],[misa,107002272],
  [luluka,108002267],[lixia,112001284],[earth,199003239]];
const names={150:'fire',250:'thunder',350:'ice',450:'dark',550:'wood',650:'earth',750:'wind',850:'water',950:'light'};
const node=(source,id)=>source.objects.find(object=>object.data.fields.elementConfigId===id);
const formulas=source=>source.formulas.map(formula=>formula.nativeProgram??formula);
function replay(source,id,{amount=2,receiver='a',grade=6,effectiveLevel,durationMs=2000}={}){
  const element=node(source,id),fields=element.data.fields;
  const skillId=source.bundle.hero.id*100+(effectiveLevel==null?12:13);
  const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs,fps:60},
    actors:[{id:'a',characterId:source.bundle.hero.id}],enemy:{id:'boss'},
    actions:[{id:'E',actorId:'a',skillId,type:'skill',startMs:0,endMs:2000}]};
  const commonCounts=Object.fromEntries(Object.values(names).filter(name=>name!=='wind').map(name=>[name,0]));
  const binding={objects:source.objects,formulas:source.formulas.map(formula=>formula.nativeProgram??formula),
    commonMarkAcquisition:true,simpleCommonAcquisition:true,randomSource:{policy:'seeded-reference',seed:12345},
    ownSpRecovery:{policy:'source-hero-owner-reference',ordinaryPolicy:'source-own-zero-interval-reference',lockGetTimerSeconds:0},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
      initialWindCount:0,initialFireCount:0,initialCommonCounts:commonCounts,
      sourceConsumePacks:{policy:'source-shared-common-pack-reference',ownChecksPolicy:'source-shared-common-check-reference',initialThunderCount:0},
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
  const bound={commonMarkGains:fields.elementArr.filter(()=>amount>0).map((id,index)=>({id:`gain:${id}`,element:names[id],amount,
    actorId:'a',actionId:'E',timeMs:100,sourceSequencePath:[5,index],sourceIdentity:node(source,id).source})),
    nativeConsumePackApplications:[{id:'check',element,actorId:'a',actionId:'E',controlId:source.bundle.hero.id*100+12,
      timeMs:500,sourceSequencePath:[25,1],sourceEntityId:receiver,receiverPolicy:'direct-hero-owner-reference',
      ...(effectiveLevel==null?{}:{ownedLevelParameters:{action:{skillId},rows:source.sourceTables.skillsub_ele_value,
        skillDefinition:source.sourceTables.skill.find(row=>row.id===skillId),owned:{complete:true,levels:{[skillId]:effectiveLevel}}}}),
      canConsume:true,randomSample:100,selfHeroGrade:grade,sourceHeroGrade:grade}]};
  return compileCnNativeLayerState({scenario,binding,bound});
}
for(const [source,id]of cases)it(`reads shared marks without removing them for the actual ${id} Self/Source branch`,()=>{
  const element=node(source,id),fields=element.data.fields;
  expect(supportsCnOwnCommonMarkCheck(element,formulas(source))).toBe(true);
  const state=replay(source,id),row=state.journal.find(row=>row.kind==='native-consume-pack');
  expect(row).toMatchObject({selectedElementId:fields.elementArr[0],consumedCount:0,executeTarget:fields.executeTarget,targetEntityId:'a'});
  expect(state.commonMarkConsumptions).toEqual([]);
  const parameters=Array(26).fill(0);parameters[12]=fields.elementArr[0];
  expect(state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    event:{actorId:'a',timeMs:600,sourceSequencePath:[30]},parameters})).toBe(2);
  expect(state.commands.every(command=>command.targetId==='a')).toBe(true);
  expect(state.unhandled).toEqual([]);
  if(id===199003239)expect(state.commands).toContainEqual(expect.objectContaining({targetId:'a',modifiers:expect.arrayContaining([
    expect.objectContaining({attributeId:222,bucket:'dynamicPercent',valueRaw:4000,propertyTags:[303]})])}));
  expect(state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-15,customInt:-12,prefix:1,isFilter:0},
    event:{actorId:'a',timeMs:600,sourceSequencePath:[30]},parameters})).toBe(row.selectedCount);
});
it('applies the real Ruby property and keeps the no-resource branch empty',()=>{
  const state=replay(ruby,103002272),empty=replay(ruby,103002272,{amount:0});
  expect(state.commands).toContainEqual(expect.objectContaining({targetId:'a',modifiers:expect.arrayContaining([
    expect.objectContaining({attributeId:21,valueRaw:1000})])}));
  expect(empty.commands).toEqual([]);
  expect(empty.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedCount:0,injectedElementIds:[]});
});
it('applies Luluka actual owned Q-level overrides to the injected owned property child',()=>{
  const one=replay(luluka,108002267,{effectiveLevel:1}),three=replay(luluka,108002267,{effectiveLevel:3});
  const property=state=>state.commands.find(command=>command.sourceIdentity.targetAsset.endsWith('ast_108002012.asset'));
  expect(property(one).modifiers[0]).toMatchObject({attributeId:7,bucket:'dynamicExtra',valueRaw:1000});
  expect(property(three).modifiers[0]).toMatchObject({attributeId:7,bucket:'dynamicExtra',valueRaw:1200});
  expect(three.journal.find(row=>row.elementId===108002012)).toMatchObject({levelBinding:{skillId:10800213,effectiveLevel:3,overrideRowIds:[6783]}});
});
it('uses checkTarget only as decoded metadata, preserves Source routing, and leaves P2/SourcePlayer unbound',()=>{
  const source=node(misa,107002272),f=source.data.fields;
  const inventory=Object.fromEntries(f.elementArr.map(id=>[id,2]));
  expect(resolveCnSourceConsumePack({element:source,inventory,canConsume:false,admitted:true})).toMatchObject({selectedElementId:550,consumedCount:0});
  expect(()=>replay(misa,107002272,{receiver:'another-entity'})).toThrow('接收者');
  expect(supportsCnOwnCommonMarkCheck(node(hetia,107001283),formulas(hetia))).toBe(false);
  expect(supportsCnOwnCommonMarkCheck(node(light,112002120),formulas(light))).toBe(true);
  expect(supportsCnOwnCommonMarkCheck(node(miti,108005427),formulas(miti))).toBe(true);
});

it('reads light first without consuming stock and chooses the actual low/high grade payloads',()=>{
  const low=replay(light,112002120,{grade:0}),high=replay(light,112002407,{grade:6,effectiveLevel:1});
  expect(low.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedElementId:950,selectedCount:1,consumedCount:0});
  expect(low.commands).toContainEqual(expect.objectContaining({modifiers:expect.arrayContaining([
    expect.objectContaining({attributeId:21,valueRaw:2000,propertyTags:[301]})])}));
  expect(high.commands).toContainEqual(expect.objectContaining({modifiers:expect.arrayContaining([
    expect.objectContaining({attributeId:21,valueRaw:3000,propertyTags:[301]})])}));
  expect(low.nativeSpApplications).toEqual([]);
  expect(high.nativeSpApplications).toHaveLength(1);
  expect(high.nativeSpApplications[0]).toMatchObject({actorId:'a',targetEntityId:'a',element:{data:{fields:{elementConfigId:112002421}}},
    recovery:{id:'11200212',battleTimeSeconds:0.5,intervalMs:0},levelBinding:{skillId:11200213,effectiveLevel:1}});
  expect(high.commonMarkConsumptions).toEqual([]);
  for(const empty of [replay(light,112002407,{amount:0}),replay(light,112002407,{grade:0}),replay(light,112002120,{grade:6})]){
    expect(empty.nativeSpApplications).toEqual([]);expect(empty.commands).toEqual([]);
  }
});

it('removes the owned heavy bonus with the actual twenty-four-second parent lifetime',()=>{
  const state=replay(light,112002120,{grade:0,durationMs:28000});
  const parameters=Array(26).fill(0);parameters[12]=112002418;
  const query=timeMs=>state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    event:{actorId:'a',timeMs,sourceSequencePath:[Math.floor(timeMs/20),9]},parameters});
  expect(query(24000)).toBe(1);expect(query(25000)).toBe(0);
});
