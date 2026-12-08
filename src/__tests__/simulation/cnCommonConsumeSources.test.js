import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-common-consume-2451868.json';
import {resolveCnCommonConsumeSource,compileCnSourceFireUpdates,compileCnFireTimerUpdates} from '../../simulation/mechanics/cnMarkEventCompiler';

const nodes=new Map(source.objects.map(object=>[object.key,object]));
const node=id=>nodes.get(`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`);
it('binds the nine current source packages with their actual child order and complete references',()=>{
  const profiles=source.rootElementIds.map(id=>resolveCnCommonConsumeSource(node(id),nodes));
  expect(profiles.every(Boolean)).toBe(true);
  expect(profiles.map(profile=>profile.element)).toEqual(['fire','thunder','ice','dark','wood','earth','wind','water','light']);
  expect(profiles.find(profile=>profile.element==='ice').children.map(child=>child.data.fields.elementConfigId)).toEqual([394,395]);
  expect(profiles.find(profile=>profile.element==='light').children.map(child=>child.data.fields.elementConfigId)).toEqual([997,996]);
  const missing=new Map(nodes);missing.delete(node(198).key);
  expect(resolveCnCommonConsumeSource(node(199),missing)).toBeNull();
});
it('uses the source update phase and strict Q16 threshold for fire, without a first-frame tick',()=>{
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:8000,fps:60}};
  const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId};
  const updates=compileCnSourceFireUpdates({scenario,timeMs:500,clock,trigger:node(198)});
  const result=compileCnFireTimerUpdates(updates);
  expect(updates[0].timeMs).toBe(520);expect(result.ticks).toHaveLength(6);
  expect(result.ticks[0]).toBeGreaterThan(1500);expect(result.ticks.at(-1)).toBeLessThan(6620);
  expect(()=>compileCnSourceFireUpdates({scenario,timeMs:500,clock:{...clock,stepMs:0},trigger:node(198)})).toThrow('世界更新时钟');
});
it('uses scaled BaseElement duration for every actual fire update and retains all six later pulses',()=>{
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:12000,fps:60}};
  const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId,
    localTimeScaleAt:timeMs=>timeMs>1000&&timeMs<=3000?0:1};
  const result=compileCnFireTimerUpdates(compileCnSourceFireUpdates({scenario,timeMs:500,clock,trigger:node(198)}));
  expect(result.ticks).toHaveLength(6);expect(result.ticks[0]).toBeGreaterThan(3500);
  expect(result.ticks.some(timeMs=>timeMs>1000&&timeMs<=3000)).toBe(false);
});
