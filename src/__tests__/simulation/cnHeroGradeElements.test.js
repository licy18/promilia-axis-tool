import {it,expect} from 'vitest';
import catalog from '../../data/cnXiaoyuCultivation.json';
import template from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {compileCnGradeAttributes} from '../../simulation/mechanics/cnGradeAttributes';
import {createCnHeroGradeElementRuntime} from '../../simulation/mechanics/cnHeroGradeElements';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {compileCnIndependentAttributeSnapshots} from '../../simulation/mechanics/cnIndependentAttributeSnapshots';
const setup=(controlled=true)=>{
  const actor={id:'a',characterId:101010,cultivation:{grade:6}};
  actor.cnGradeAttributes=compileCnGradeAttributes({actor,catalog});
  const scenario={sourceSnapshot:{id:catalog.sourceSnapshotId},time:{durationMs:40000,fps:60},actors:[actor],
    actions:[{id:'act',actorId:'a',startMs:0,durationMs:30000,type:'skill'}]};
  const objects=structuredClone(template.cnCombatContract.targetInjections.objects);
  const binding={policy:'preloaded-source-declared-reference',sourceSnapshotId:catalog.sourceSnapshotId,
    actors:[{actorId:'a',initializedAtMs:0,controlled,elementIds:[101010222,101010226]}]};
  const commands=[];let timeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});
  const args={scenario,binding,objects,
    onCommand:c=>{commands.push(c);timeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});}};
  const runtime=createCnHeroGradeElementRuntime(args);
  const packet=(id,timeMs,path)=>({hitKey:id,actorId:'a',actionId:'act',timeMs,sourceSequencePath:path,
    sourceIdentity:{asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_796.asset',localId:'0'},
    damage:{mode:'overlimit',propertyTags:[22,32,43,307]}});
  return {runtime,args,scenario,commands,packet,get timeline(){return timeline;}};
};
it('requires explicit initial admission instead of silently enabling the grade-six listener',()=>{
  const s=setup();expect(s.runtime.journal[0]).toMatchObject({operation:'reference-initialization',serverReceiptObserved:false});
  expect(()=>createCnHeroGradeElementRuntime({...s.args,binding:undefined})).toThrow('explicit source-declared');
  expect(s.runtime.unhandled).toMatchObject([{elementId:101010226,type:'grade-presentation-effect'}]);
});
it('exposes the new buff at the before-output read boundary and refreshes its source lifetime',()=>{
  const s=setup(),first=s.packet('first',1000,[0,0]);s.runtime.beforeHp(first);
  const at=(timeMs,path)=>resolveActiveEffectsAt(s.timeline,timeMs,{targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:path});
  expect(at(1000,first.sourceSequencePath)).toHaveLength(0);
  expect(at(1000,[...first.sourceSequencePath,0,2,Number.MAX_SAFE_INTEGER])[0].modifiers).toMatchObject([{attributeId:231,valueRaw:1500}]);
  expect(at(1000,[0,1])[0].modifiers).toMatchObject([{attributeId:231,valueRaw:1500}]);
  s.runtime.beforeHp(s.packet('second',5000,[1,0]));
  expect(at(16500)[0].stacks).toBe(1);expect(at(20000)).toHaveLength(0);
  expect(s.runtime.journal.filter(j=>j.operation==='before-damage')).toMatchObject([
    {affectsTriggeringOutput:true,calculationPhase:'before-output'},
    {affectsTriggeringOutput:true,calculationPhase:'before-output'}]);
  expect(()=>s.runtime.beforeHp(first)).toThrow('twice');
});
it('uses actual control and damage-event conditions, with no trigger from ordinary damage',()=>{
  const s=setup(false);expect(s.runtime.beforeHp(s.packet('back',1000,[0]))).toBe(false);expect(s.commands).toHaveLength(0);
  const active=setup(),ordinary=active.packet('ordinary',1000,[0]);ordinary.damage.propertyTags=[1,301];
  expect(active.runtime.beforeHp(ordinary)).toBe(false);
  active.args.objects.find(o=>o.data.fields.elementConfigId===796).data.fields.ignoreDamageEvent=true;
  expect(active.runtime.beforeHp(active.packet('ignored',1000,[1]))).toBe(false);expect(active.commands).toHaveLength(0);
});
it('copies the buff only into independent instances born during its own active lifetime',()=>{
  const s=setup();s.runtime.beforeHp(s.packet('first',1000,[0]));
  const requests=[500,3000,17000].map((timeMs,i)=>({instanceId:`i-${i}`,instancePending:false,actorId:'a',timeMs,sourceSequencePath:[i+1]}));
  const snapshots=compileCnIndependentAttributeSnapshots({requests,effectTimeline:s.timeline,
    policy:{policy:'preloaded-shared-world-reference',attributeSnapshotPolicy:'creation-actor-battle-properties'}});
  expect(snapshots.journal.map(j=>j.modifiers.filter(m=>m.attributeId===231).map(m=>m.valueRaw))).toEqual([[],[1500],[]]);
});
