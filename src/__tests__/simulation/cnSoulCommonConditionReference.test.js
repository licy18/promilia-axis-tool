import {it,expect} from 'vitest';
import stacks from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import soul from '../../../fixtures/client-intake/cn-kungfu-soul-2451868.json';
import formulas from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';

it('reuses the native shared Self earth query with source ordering for formula1007, rather than reading unused F',()=>{
 // Source operand/ledger reference only: actual soul callback admission and
 // character skill eligibility are separate integration requirements.
 const snapshot=stacks.sourceSnapshotId,earth=stacks.objects.find(o=>o.data.fields.elementConfigId===650),
  scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:1000,fps:60},actors:[{id:'a'},{id:'b'}],enemy:{id:'boss'},
    actions:[{id:'acquire',actorId:'a',skillId:19900312,type:'skill',startMs:0,endMs:1000}]},
  state=compileCnNativeLayerState({scenario,binding:{objects:stacks.objects,formulas:formulas.formulas,
    simpleCommonAcquisition:true,commonMarkAcquisition:true,nativeLayerState:{policy:'declared-empty-source-effect-reference',
      sourceSnapshotId:snapshot,actorIds:['a','b'],initialWindCount:0,initialFireCount:0,
      initialCommonCounts:{fire:0,thunder:0,ice:0,dark:0,wood:0,earth:0,water:0,light:0},
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{commonMarkGains:[100,200].map((timeMs,index)=>({id:`earth${index}`,actorId:'a',actionId:'acquire',element:'earth',amount:1,
      timeMs,sourceSequencePath:[timeMs/20,1],sourceIdentity:earth.source}))}}),
  parameters=[...soul.records.find(r=>r.data.fields.elementConfigId===19005301).data.fields.formulaParams.fields.formulaParamValues],
  item={elementType:1,targetType:1,typeInt:-1,prefix:1,customInt:-9,isFilter:0},
  count=(actorId,timeMs,path)=>state.resolveProperty({item,parameters,event:{actorId,timeMs,sourceSequencePath:path}}),
  formula=formulas.formulas.find(f=>f.id===1007),
  evaluate=(actorId,timeMs,path,params=parameters)=>evaluateCnNativeFormula({program:formula,parameters:params,
    resolveProperty:operand=>state.resolveProperty({item:operand,parameters:params,event:{actorId,timeMs,sourceSequencePath:path}})}).value;
 expect(soul.sourceBuild).toBe('2451868');expect(parameters[9]).toBe(650);expect(parameters[10]).toBe(1);
 expect(count('a',99,[5,0])).toBe(0);expect(count('a',199,[10,0])).toBe(1);
 expect(count('a',200,[10,0])).toBe(1);expect(count('a',200,[10,2])).toBe(2);expect(count('b',200,[10,2])).toBe(2);
 expect(evaluate('a',99,[5,0])).toBe(0);expect(evaluate('a',199,[10,0])).toBe(0);expect(evaluate('b',200,[10,2])).toBe(10000);
 const unusedF=[...parameters];unusedF[5]=950;expect(evaluate('b',200,[10,2],unusedF)).toBe(10000);
 expect(state.unhandled).toEqual([]);
});
