import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-ruby-source-grade-layers-2451868.json';
import {compileCnLayerInjections} from '../../simulation/mechanics/cnLayerInjections';

const scenario={time:{durationMs:2000},actions:[{id:'E',actorId:'ruby'}]};
const event=(elementId,sourceGrade)=>({id:String(elementId),build:'2160028',actionId:'E',actorId:'ruby',sourceActorId:'ruby',
  timeMs:100,sourceSequencePath:[0,elementId],element:source.elements.find(e=>e.data.fields.elementConfigId===elementId),
  targets:source.targets,formulas:source.formulas,selfHeroGrade:6,sourceHeroGrade:sourceGrade,randomSample:5000});

it.each([[0,12],[1,12],[2,18],[6,18]])('uses the real Ruby ammunition layer pair at source grade %s',(grade,amount)=>{
  const result=compileCnLayerInjections({scenario,events:[event(103002048,grade),event(103002414,grade)]});
  expect(result.commands).toHaveLength(2);
  expect(result.commands.map(c=>c.stackDelta)).toEqual([amount,amount]);
  expect(result.commands.every(c=>c.targetId==='ruby')).toBe(true);
  expect(result.journal.filter(j=>j.reason==='condition')).toHaveLength(1);
  expect(result.journal.every(j=>j.actorId==='ruby'&&j.actionId==='E'&&j.timeMs===100&&Array.isArray(j.sourceSequencePath))).toBe(true);
  expect(result.journal.map(j=>j.kind)).toEqual(['native-layer-control','native-layer-control']);
});
it('reports a dispatched finite Buff request even when the child is queued for its own admission',()=>{
  const e=event(103002048,0);e.targets=source.targets.map(target=>({...target,data:{...target.data,fields:{...target.data.fields,time:1000}}}));
  e.targetRandomSamples={0:5000,1:5000};
  const result=compileCnLayerInjections({scenario,events:[e],elementClock:{policy:'source-unscaled-grid-reference',stepMs:20}});
  expect(result.commands).toEqual([]);expect(result.buffApplications).toHaveLength(2);
  expect(result.journal.at(-1)).toMatchObject({kind:'native-layer-control',actorId:'ruby',actionId:'E',timeMs:100,applied:true,amount:{value:12}});
});
it('does not substitute self grade when the source grade operand is unbound',()=>{
  expect(()=>compileCnLayerInjections({scenario,events:[event(103002048,undefined)]})).toThrow('bound source hero grade');
});
