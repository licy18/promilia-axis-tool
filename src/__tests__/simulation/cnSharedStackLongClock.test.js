import {it,expect} from 'vitest';
import {compileCnWindMarkGains,compileCnSimpleMarkAcquisitions} from '../../simulation/mechanics/cnMarkEventCompiler';
import {readFileSync} from 'node:fs';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const scenario={sourceSnapshot:{id:'current-clock-reference'},time:{durationMs:120000},actors:[{id:'a'}],actions:[{id:'act',actorId:'a'}]};
const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:scenario.sourceSnapshot.id};
const identity=element=>({assetPath:`current/${element}`,localId:'0'});
const gain=(element,id,timeMs,amount=1)=>({id,element,timeMs,amount,actorId:'a',actionId:'act',sourceSequencePath:[timeMs/20,1,0],sourceIdentity:identity(element)});
const initialCounts=Object.fromEntries(['fire','thunder','ice','dark','wood','earth','water','light'].map(element=>[element,0]));
const updates=Array.from({length:6000},(_,i)=>({id:`tick-${i}`,timeMs:(i+1)*20,deltaSeconds:0.02,admitted:true,
  sourceSequencePath:[i+1,4,Number.MAX_SAFE_INTEGER,2]}));
const points=result=>result.transitions.map(row=>[row.timeMs,row.count]);

it('matches actual per-update Q16 decay with a world-scale pause instead of aging every grid tick',()=>{
  const paused=timeMs=>timeMs>1000&&timeMs<=3000;
  const gains=[gain('wind','held',0,3)],base={initialWindCount:0,admissionById:{held:true}};
  const manual=compileCnWindMarkGains({scenario,gains,binding:{...base,policy:'admitted-acquisition-with-decay-updates',
    updates:updates.map(update=>({...update,deltaSeconds:paused(update.timeMs)?0:update.deltaSeconds}))}});
  const automatic=compileCnWindMarkGains({scenario,gains,binding:{...base,policy:'source-admitted-with-stack-decay-reference',
    clock:{...clock,localTimeScaleAt:timeMs=>paused(timeMs)?0:1}}});
  expect(points(automatic)).toEqual(points(manual));
  expect(automatic.journal.find(row=>row.kind==='decay-update').timeMs).toBe(42040);
});

it('matches every original native update for wind without materializing unchanged clock rows',()=>{
  const gains=[gain('wind','initial',0,3),gain('wind','merge',20000),gain('wind','denied',30000)];
  const consumptions=[{id:'consume',element:'wind',count:1,timeMs:50000,actorId:'a',actionId:'act',
    sourceSequencePath:[2500,1,0],sourceIdentity:{asset:'current/consume',localId:'0'}}];
  const base={initialWindCount:0,admissionById:{initial:true,merge:true,denied:false}};
  const manual=compileCnWindMarkGains({scenario,gains,consumptions,binding:{...base,policy:'admitted-acquisition-with-decay-updates',updates}});
  const automatic=compileCnWindMarkGains({scenario,gains,consumptions,binding:{...base,policy:'source-admitted-with-stack-decay-reference',clock}});
  expect(points(automatic)).toEqual(points(manual));
  expect(automatic.journal.filter(row=>row.kind==='decay-update').length).toBeLessThan(5);
  expect(automatic.journal.find(row=>row.id==='consume').elapsedSeconds).toBe(manual.journal.find(row=>row.id==='consume').elapsedSeconds);
});
it.each(['fire','thunder','ice','dark','wood','earth','water','light'])('uses the same actual Stack decay for %s',element=>{
  const gains=[gain(element,'gain',0,3)];
  const common=compileCnSimpleMarkAcquisitions({scenario,gains,binding:{policy:'source-admitted-with-stack-decay-reference',clock,
    initialCounts,initialFireCount:0,initialThunderCount:0}});
  const wind=compileCnWindMarkGains({scenario,gains:[gain('wind','gain',0,3)],binding:{policy:'admitted-acquisition-with-decay-updates',
    initialWindCount:0,admissionById:{gain:true},updates}});
  expect(points(common)).toEqual(points(wind));
});
it('keeps shared query visibility on the exact native decay frame and refreshes even capped merges',()=>{
  const initial=[gain('wind','gain',0,5)];
  const end=40040,at=(path,gains=initial)=>compileCnWindMarkGains({scenario:{...scenario,time:{durationMs:end}},gains,
    binding:{policy:'source-admitted-with-stack-decay-reference',clock,initialWindCount:0,endSourceSequencePath:path,
      admissionById:Object.fromEntries(gains.map(row=>[row.id,true]))}}).transitions.at(-1).count;
  expect(at([end/20,2])).toBe(5);expect(at([end/20,5])).toBe(4);
  const capped=at([end/20,5],[...initial,gain('wind','capped',20000)]);expect(capped).toBe(5);
});
it('reads shared stock at the query source position instead of the later observation boundary',()=>{
  const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8'));
  const s={...scenario,sourceSnapshot:{id:source.sourceSnapshotId}},nativeClock={...clock,sourceSnapshotId:source.sourceSnapshotId};
  const state=compileCnNativeLayerState({scenario:s,binding:{objects:source.objects,formulas:source.formulas,commonMarkAcquisition:true,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],
      initialWindCount:0,sharedMarkClock:nativeClock}},bound:{commonMarkGains:[gain('wind','held',0,3)]}});
  const query=(timeMs,phase)=>state.resolveProperty({actorId:'a',timeMs,sourceSequencePath:[timeMs/20,phase],
    parameters:[0,750],item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0}});
  expect(query(20000,2)).toBe(3);expect(query(40040,2)).toBe(3);expect(query(40040,5)).toBe(2);expect(query(80080,5)).toBe(1);
});
