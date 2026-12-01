import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnTimeScaleManager,compileCnWorldTimeScale,readCnCullTimeScaleProfile} from '../../simulation/mechanics/cnWorldTimeScale';
import {sampleCnNativeCurveProgress} from '../../simulation/mechanics/cnNativeCurve';
import {resolveCnElementReferenceLifetime} from '../../simulation/mechanics/cnElementReferenceLifetime';
const q=n=>({_serializedValue:String(n),fractionalBits:16});
const curve={Length:q(65536),warpMode:{rawValue:2},keys:[0,65536].map(t=>({time:q(t),value:q(0),inSlope:q(0),outSlope:q(0)}))};
const forever=(value,priority=0,campMask=4,entityMask=2)=>({value,priority,campMask,entityMask});

it('uses priority buckets and newest matching entry, while global local scale remains a separate committed value',()=>{
  const m=createCnTimeScaleManager();m.setForever(forever(0));
  expect(m.scale({campType:2,entityType:1})).toBe(0);expect(m.localScale()).toBe(1);
  m.update(.02);expect(m.localScale()).toBe(0);
  m.setForever(forever(.5,0,2,4));m.update(.02);
  expect(m.localScale()).toBe(.5);expect(m.scale({campType:2,entityType:1})).toBe(0);expect(m.scale({campType:1,entityType:2})).toBe(.5);
  m.setForever(forever(.9,3));expect(m.scale({campType:2,entityType:1})).toBe(0);
  m.setForever(forever(.25,1));expect(m.scale({campType:2,entityType:1})).toBe(.25);expect(m.scale()).toBe(.25);expect(m.localScale()).toBe(.5);
});
it('retains native hash-set ignore semantics and does not conflate the two camera flags',()=>{
  const m=createCnTimeScaleManager();m.setForever(forever(0));m.setIgnore('hero',true);m.setIgnore('hero',true);
  expect(m.scale({campType:2,entityType:1,entityId:'hero'})).toBe(1);m.setIgnore('hero',false);
  expect(m.scale({campType:2,entityType:1,entityId:'hero'})).toBe(0);
  m.setCommonCameraIgnored(true);m.update(.02);expect(m.localScale()).toBe(0);
  const ignored=createCnTimeScaleManager({ignoreCameraScale:true});ignored.setForever(forever(0));ignored.update(.02);
  expect(ignored.localScale()).toBe(1);expect(ignored.scale()).toBe(0);
});
it('defers removal until the native world update and rejects a zero-length curve without installing it',()=>{
  const m=createCnTimeScaleManager(),id=m.setForever(forever(0));m.update(.02);m.remove(id);
  expect(m.scale()).toBe(0);m.update(.02);expect(m.scale()).toBe(1);expect(m.localScale()).toBe(1);
  expect(m.setCurve({...forever(0),curve,durationSeconds:0})).toBe(-1);expect(m.snapshot().records).toEqual([]);
});
const instruction={behaviorType:'ConfigCullEntityTimeScaleData',sourceKey:'unit-current-cull',startFrame:0,endFrame:6,
  fields:{frameCount:6,campTypeFilter:{rawValue:4},entityFilter:'64',timeScalePriority:{rawValue:0},ignoreSelfTimeScale:false,ignoreCameraTimeScale:false,animationCurve:{fields:curve}}};
const op=(phase,timeMs,frameIndex,extra={})=>({phase,timeMs,frameIndex,actionId:'Q',formIndex:0,ordinal:0,sourceKey:instruction.sourceKey,instruction,executionAllowed:true,
  sourceSequencePath:[timeMs/20,1,0,0,{start:0,update:1,end:2}[phase],0],...extra});
const observe=(operations,lifecycles=[])=>compileCnWorldTimeScale({scenario:{time:{durationMs:200},sourceSnapshot:{id:'unit-source'},actions:[{id:'Q',actorId:'hero'}]},clock:{stepMs:20},operations,lifecycles});
it('continues an interrupted native curve through the remaining authored duration instead of clipping it at behavior end',()=>{
  const r=observe([op('start',0,0),op('update',0,0),op('update',20,1),op('end',40,2,{beforePostUpdate:true})]);
  expect(r.localScaleAt(20)).toBe(0);expect(r.localScaleAt(100)).toBe(0);expect(r.localScaleAt(120)).toBe(1);
});
it('releases a natural post-frame behavior on its terminal frame and keeps an observation boundary from manufacturing native removal',()=>{
  const r=observe([op('start',0,0),op('update',0,0),op('update',100,5),op('end',120,6,{beforePostUpdate:true})]);
  expect(r.localScaleAt(100)).toBe(0);expect(r.localScaleAt(120)).toBe(1);
  expect(r.localTimeAt(120)).toBe(Math.fround(.02));expect(r.localTimeAt(140)).toBe(Math.fround(.04));
  const lifetime=resolveCnElementReferenceLifetime({scenario:{time:{durationMs:200},sourceSnapshot:{id:'unit'}},timeMs:0,totalMs:100,
    clock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:'unit',stepMs:20,elementTimeScalePolicy:r.policy,localTimeScaleAt:r.localScaleAt}});
  expect(lifetime.reference.expiresAtMs).toBe(200);
  const pending=observe([op('start',0,0),op('update',0,0),op('update',20,1),op('end',40,2)],
    [{actionId:'Q',actorId:'hero',playerStopApplied:false,termination:'reference-observation-boundary'}]);
  expect(pending.localScaleAt(200)).toBe(0);expect(pending.journal.some(e=>e.phase==='end')).toBe(false);
});
it('retains an actually observed final operation between regular grid samples',()=>{
  const r=compileCnWorldTimeScale({scenario:{time:{durationMs:42},actions:[{id:'Q',actorId:'hero'}]},clock:{stepMs:20},
    operations:[op('start',0,0),op('update',0,0),op('update',20,5),op('end',42,6,{beforePostUpdate:true})]});
  expect(r.journal.some(event=>event.phase==='end'&&event.timeMs===42)).toBe(true);
  expect(r.localScaleAt(42)).toBe(0);
});
it('keeps a real entity interruption after its final native substep at the same world time',()=>{
  const r=observe([op('start',0,0),op('update',0,0),
    op('update',20,1,{sourceSequencePath:[1,2,0,0,1,0]}),op('end',20,1,{sourceSequencePath:[1,2,0,2,0]})]);
  expect(r.journal.filter(row=>row.timeMs===20).map(row=>row.phase)).toEqual(['update','end']);
  expect(r.localScaleAt(20)).toBe(0);expect(r.localScaleAt(120)).toBe(1);
});
it('samples every currently extracted character Cull profile with the existing Q16 curve kernel',()=>{
  const roster=JSON.parse(readFileSync('src/data/cnPlayablePlanningRoster.json','utf8'));let count=0;
  for(const hero of roster.characters){const s=JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${hero.characterId}.json`,'utf8'));
    for(const p of s.programs.programs)for(const i of p.instructions){const profile=readCnCullTimeScaleProfile(i);if(!profile)continue;count++;
      for(let frame=0;frame<=profile.frameCount;frame++){
        const value=sampleCnNativeCurveProgress(profile.curve,Math.fround(frame/profile.frameCount)).value;
        expect(Number.isFinite(value)).toBe(true);expect(value).toBeGreaterThanOrEqual(0);
      }
    }}expect(count).toBe(72);
});
