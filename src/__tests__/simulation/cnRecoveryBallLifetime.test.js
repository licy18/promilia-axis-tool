import {it,expect} from 'vitest';
import role from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {compileCnRecoveryBallItems} from '../../simulation/compiler/compileCnRecoveryBallItems';
const source=role.summonSource;

it('holds a real recovery Item corpse through the declared entity-time pause and releases its capacity afterwards',()=>{
  const run=timeScaleClock=>{
    const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:18000,fps:60},actors:[{id:'a',characterId:107002,cultivation:{grade:0}}],
      enemy:{id:'target'},actions:[{id:'E',actorId:'a',type:'skill',skillId:10700212,startMs:0}]};
    return compileCnRecoveryBallItems({scenario,timeScaleClock,formulas:role.formulas,binding:{policy:'preloaded-native-recovery-ball-reference',source,
      randomSource:{policy:'seeded-reference',seed:1},effectRandomSource:{policy:'seeded-reference',seed:1},
      reference:{policy:'stationary-owner-local-unit-scale-reference',groundHeight:0,initialDistanceMeters:20,
        targetPoint:{id:'target',position:{x:0,y:0,z:20},rotation:{x:0,y:1,z:0,w:0}}}},
      ownEvents:[{id:'birth',actorId:'a',actionId:'E',skillId:10700212,timeMs:0,sourceSequencePath:[0,2,0],
        ownElements:[{sourceKey:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_107002214.asset|0',type:'ConfigTSummonElementParams',elementId:107002214}]}]});
  };
  const neutral={localDeltaAt:()=>Math.fround(.02),entityScaleAt:()=>1},control=run(neutral).requests[0];
  const start=control.dyingAtMs+20,end=start+980,paused=timeMs=>timeMs>=start&&timeMs<=end;
  const frozen=run({localDeltaAt:timeMs=>paused(timeMs)?0:Math.fround(.02),entityScaleAt:({timeMs})=>paused(timeMs)?0:1}).requests[0];
  expect(frozen.dyingAtMs).toBe(control.dyingAtMs);expect(frozen.removedAtMs-control.removedAtMs).toBe(1000);
  expect(frozen.counterReleasedAtMs).toBe(frozen.removedAtMs);expect(frozen.stopReason).toBe('native-life-time');
});

it('clamps new summons at six, preserves old instances and frees capacity only after source lifetime/corpse release',()=>{
  const key='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_107002214.asset|0';
  const times=[0,20,40,60,80,100,120,140,16000];
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:17000,fps:60},actors:[{id:'a',characterId:107002,cultivation:{grade:0}}],
    enemy:{id:'target'},actions:times.map((time,index)=>({id:`E${index}`,actorId:'a',type:'skill',skillId:10700212,startMs:time}))};
  const result=compileCnRecoveryBallItems({scenario,formulas:role.formulas,binding:{policy:'preloaded-native-recovery-ball-reference',source,
    randomSource:{policy:'seeded-reference',seed:1},effectRandomSource:{policy:'seeded-reference',seed:1},
    reference:{policy:'stationary-owner-local-unit-scale-reference',groundHeight:0,initialDistanceMeters:20,
      targetPoint:{id:'target',position:{x:0,y:0,z:20},rotation:{x:0,y:1,z:0,w:0}}}},
    ownEvents:times.map((time,index)=>({id:`event${index}`,actorId:'a',actionId:`E${index}`,skillId:10700212,timeMs:time,sourceSequencePath:[time/20,2,index],
      ownElements:[{sourceKey:key,type:'ConfigTSummonElementParams',elementId:107002214}]}))});
  expect(result.requests.filter(request=>request.createdCount===1)).toHaveLength(7);
  expect(result.requests.filter(request=>request.status==='native-new-count-clamped')).toHaveLength(2);
  const first=result.requests[0];expect(first.stopReason).toBe('native-life-time');
  expect(first.dyingAtMs).toBeGreaterThanOrEqual(14980);expect(first.counterReleasedAtMs-first.dyingAtMs).toBe(500);
  expect(result.requests.at(-1)).toMatchObject({timeMs:16000,createdCount:1});
  expect(result.pickups).toEqual([]);expect(result.handled.size).toBe(times.length);
});
