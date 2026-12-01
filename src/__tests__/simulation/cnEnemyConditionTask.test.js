import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createBehaviorTaskFactory} from '../../simulation/mechanics/cnEnemyBehavior/behavior-task-runtime';
const graph=source.summonSource.enemySources['310283'].aiGraph;
it('reads ConditionTask serialized _invert on the actual target-validity branches',()=>{
  const raw=graph.nodes.find(node=>node.$id==='31')._condition;
  expect(raw._invert).toBe(true);expect(raw.invert).toBeUndefined();
  let exists=true;
  const make=createBehaviorTaskFactory({createHandler:()=>({onCheck:()=>exists})});
  const task=make(raw,{nodeId:'31'});
  expect(task.check({timeMs:0})).toBe(false);exists=false;
  expect(task.check({timeMs:20})).toBe(true);
});
it('also applies serialized inversion to a source event yielded on the current host frame',()=>{
  let control;
  const make=createBehaviorTaskFactory({createHandler:(_source,_bindings,value)=>{control=value;return {onCheck:()=>false};}});
  const task=make({$type:'fixture',_invert:true},{nodeId:'event'});task.enable({timeMs:0});
  control.yieldReturn(true);expect(task.check({timeMs:0})).toBe(false);
  task.expireYield();expect(task.check({timeMs:20})).toBe(true);
});
