import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

function setup({unsupported=false,filter=1023}={}){
 const catalog=structuredClone(source.programs),program=catalog.programs.find(p=>p.controlId===19900112&&p.formIndex===0);
 const instruction=program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===199001189));
 instruction.fields.elementalType.rawValue=filter;
 const objects=structuredClone(source.objects);
 if(unsupported)objects.find(o=>o.data.fields.elementConfigId===199001189).data.fields.checkType.rawValue=999;
 const receipt={id:'actual-own',actorId:'a',actionId:'cast',controlId:program.controlId,formIndex:0,ordinal:instruction.ordinal,
  frameIndex:instruction.startFrame,timeMs:0,sourceSequencePath:[0,1],ownInjectionAdmitted:true,
  injectionReceiver:{kind:'all-heroes',playerId:'player',actorIds:['a','b']}};
 const scenario={build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:1000,fps:60},
  actors:[{id:'a',characterId:199001},{id:'b',characterId:101008}],enemy:{id:'e'},actions:[{id:'cast',actorId:'a',skillId:19900112}]};
 const binding={catalog,objects,formulas:source.formulas,receipts:[receipt],gradeByActor:{a:0,b:6},randomSource:{policy:'seeded-reference',seed:12345},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a','b'],sourcePlayer:{id:'player'},
   updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}}};
 const bound=bindCnActionLayerInjections({scenario,binding});return {scenario,binding,bound};
}

it('uses separate ordered actual party recipients, with caster Self/Source and receiving Target',()=>{
 const {bound}=setup();expect(bound.unhandled).toEqual([]);
 expect(bound.nativePropertyApplications.map(e=>[e.element.data.fields.elementConfigId,e.targetEntityId,e.selfEntityId,e.sourceEntityId]))
  .toEqual([[199001189,'a','a','a'],[199001189,'b','a','a'],[199001271,'a','a','a'],[199001271,'b','a','a']]);
 expect(new Set(bound.nativePropertyApplications.map(e=>e.sourceSequencePath.join('.'))).size).toBe(4);
});

it.each([{unsupported:true},{filter:64}])('keeps unsupported source shapes unknown for every actual party receiver: %j',options=>{
 const {scenario,binding,bound}=setup(options);expect(bound.unhandled.length).toBeGreaterThan(0);
 const state=compileCnNativeLayerState({scenario,binding,bound});
 for(const actorId of ['a','b'])expect(()=>state.resolveProperty({actorId,timeMs:100,sourceSequencePath:[5,1],parameters:[0,199001189],
  item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0}})).toThrow('unimplemented Buff effects');
});
