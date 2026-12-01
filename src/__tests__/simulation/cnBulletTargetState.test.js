import {it,expect} from 'vitest';
import {createCnBulletTargetState} from '../../simulation/mechanics/cnBulletTargetState';
import {createCnBulletContactAdmission,compileCnBulletInjectionRuns} from '../../simulation/mechanics/cnBulletConditions';

const target=(id,distance)=>({id,ownerDistanceRawQ16:String(BigInt(distance)*65536n)});
it('follows native exclusion memory, retries without the current lock, and retains strict distance tie order',()=>{
  const state=createCnBulletTargetState({initialLockTargetId:'A'});
  expect(state.acquire([target('A',1),target('B',3),target('C',3)])).toMatchObject({previousLockTargetId:'A',lockTargetId:'B',retried:false});
  expect(state.acquire([target('A',1),target('B',3),target('C',3)]).lockTargetId).toBe('C');
  const reset=state.acquire([target('A',1),target('B',3),target('C',3)]);
  expect(reset).toMatchObject({previousLockTargetId:'C',lockTargetId:'A',retried:true,excludedAfter:['C','A']});
  const sentinel=createCnBulletTargetState();
  expect(sentinel.acquire([target('far',999)]).lockTargetId).toBeNull();
  expect(()=>state.acquire([{id:'bad',ownerDistanceRawQ16:'unknown'}])).toThrow('owner-relative');
});
it('preserves the single-target null/reacquisition cycle instead of repeatedly selecting an excluded boss',()=>{
  const state=createCnBulletTargetState({initialLockTargetId:'boss'}),query=[target('boss',1)];
  expect([0,1,2,3].map(()=>state.acquire(query).lockTargetId)).toEqual([null,'boss',null,'boss']);
});
it('removes only collision timestamps, never accumulated repeat counts or other targets',()=>{
  const unlimited=createCnBulletContactAdmission({repeatTime:2000,repeatCount:0});
  expect(unlimited({lifeTimeSeconds:0,contacts:['A','B']}).admitted).toEqual(['A','B']);
  expect(unlimited({lifeTimeSeconds:.02,contacts:['A','B']}).admitted).toEqual([]);
  expect(unlimited.removeCollisionTime(null)).toBe(false);expect(unlimited.removeCollisionTime('A')).toBe(true);
  expect(unlimited({lifeTimeSeconds:.04,contacts:['A','B']}).admitted).toEqual(['A']);
  const once=createCnBulletContactAdmission({repeatTime:2000,repeatCount:1});
  once({lifeTimeSeconds:0,contacts:['A']});once.removeCollisionTime('A');
  expect(once({lifeTimeSeconds:.02,contacts:['A']}).trace).toMatchObject([{id:'A',reason:'repeat-count',count:1,elapsedMs:null}]);
});
it('executes target changes before cached target injection and records explicit query provenance',()=>{
  const damage={elementId:123,status:'unique',sources:[{assetPath:'damage',localId:'0',type:'ConfigTDamageElementParams'}]};
  const definition={build:'2160028',bulletId:99,source:{assetPath:'bullet',localId:'0'},collision:{repeatTime:2000,repeatCount:0},branches:[{
    index:0,conditionMode:0,conditions:[{conditionType:{rawValue:12},collisionEntityType:1,collisionEntityTypeCount:0}],
    actions:[{ordinal:0,actionType:0,delay:0,maxCount:4,elements:[damage]},
      {ordinal:1,actionType:6,delay:0,maxCount:4,elements:[],targetAcquisition:{radius:15}}]}]};
  const queries=[20,2040,2060].map(timeMs=>({timeMs,radius:15,candidates:[target('e',1)]}));
  const run={id:'b',actorId:'a',actionId:'Q',skillId:1,definition,contactTargetId:'e',contactEntityTypeMask:1,
    targetAcquisition:{policy:'explicit-filtered-sphere-query-reference',initialLockTargetId:'e',queries},
    scenarioPolicy:{conditionState:'source-bullet-instance'},ticks:[20,40,2040,2060].map((timeMs,i)=>({timeMs,
      lifeTimeSeconds:timeMs/1000,battleTimeSeconds:timeMs/1000,logicUpdateAllowed:true,deltaSeconds:.02,
      fixedDeltaSeconds:1/60,sourceSequencePath:[i],contacts:['e']}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.events.map(e=>e.timeMs)).toEqual([20,2040,2060]);
  const changes=result.journal.filter(row=>row.kind==='target-acquisition');
  expect(changes.map(row=>row.lockTargetId)).toEqual([null,'e',null]);
  expect(changes.map(row=>row.collisionTimeRemoved)).toEqual([false,true,false]);
  expect(changes.every(row=>row.geometryObserved===false&&row.queryPolicy==='explicit-filtered-sphere-query-reference')).toBe(true);
  const unbound={...run,targetAcquisition:undefined};expect(()=>compileCnBulletInjectionRuns([unbound],'e')).toThrow('requires bound target state');
});
