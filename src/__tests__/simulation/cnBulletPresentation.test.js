import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-feng-presentation-bullet-2160028.json';
import {compileCnBulletInjectionRuns} from '../../simulation/mechanics/cnBulletConditions';

it('schedules all actual Feng presentation actions without turning them into hits or resolving a fake pose',()=>{
  const definition={...source.bullet,build:source.build};
  const run={id:'feng-effect',actorId:'a',actionId:'A',skillId:19900802,definition,
    scenarioPolicy:{conditionState:'source-bullet-instance'},ticks:Array.from({length:31},(_,i)=>({
      timeMs:i*100,battleTimeSeconds:i/10,lifeTimeSeconds:i/10,deltaSeconds:.1,logicUpdateAllowed:true,
      fixedDeltaSeconds:1/60,sourceSequencePath:[i]}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.events).toEqual([]);expect(result.ownEvents).toEqual([]);expect(result.spawns).toEqual([]);
  const effects=result.unhandled.filter(e=>e.reason==='bullet-presentation-not-rendered');
  expect(effects).toHaveLength(10);
  expect(effects.every(e=>e.kind==='native-bullet-presentation-source'&&e.presentationKind==='bullet-effect'&&
    e.presentationRendered===false&&e.numericalSideEffects===false&&e.action.actionType===7)).toBe(true);
  expect(effects.every(e=>e.actorId==='a'&&e.actionId==='A'&&e.priority===1)).toBe(true);
  expect(effects[0]).toMatchObject({timeMs:100,presentation:{effectMediaPackNameVS:{value:'11_199008_011'},duration:483}});
  expect(new Set(effects.map(e=>e.id)).size).toBe(10);expect(result.stops).toHaveLength(1);
});
