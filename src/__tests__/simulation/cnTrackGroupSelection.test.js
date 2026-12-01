import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {bindCnProgramBridges,compileCnActionBridges} from '../../simulation/mechanics/cnActionBridges';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const program=read('../../../work/visual-continuation/xiaoyu-track-groups-20261016/action-programs.json').programs.find(p=>p.controlId===10101042&&p.formIndex===1);
const formula=read('../../../work/cb3-cn-0306/current-formula-native/objects.json')[0].data.array.find(p=>p.id===102100);
const make=trackGroupSelection=>createCnV2ProgramRunner({program,selectedOrdinals:[38,39,40],actorId:'a',actionId:'heavy',skillId:10101042,
  scenePolicy:'stationary-single-target-assumed-hit',trackGroupSelection});
const frame=n=>({frameIndex:n,timeMs:n*20,battleTimeSeconds:n*.02,executionAllowed:true,fixedDeltaSeconds:1/60,sourceSequencePath:[n]});
it.each([0,1])('routes only the unmasked real bridge for resolved source operand %i',value=>{
  const observations=[];
  const runner=make({formulas:[{...formula,build:'2160028'}],resolveProperty:context=>{observations.push(context);return value;}});
  const results=Array.from({length:101},(_,n)=>runner.advanceFrame(frame(n)));
  const selections=results.flatMap(r=>r.journal).filter(j=>j.kind==='track-group-selection');
  expect(selections).toHaveLength(1);
  expect(selections[0].forbiddenGroupMask).toBe(value?2:4);
  const starts=results.flatMap(r=>r.unhandled).filter(o=>o.phase==='start');
  expect(starts.map(o=>o.ordinal)).toEqual([value?40:39]);
  expect(observations).toHaveLength(1);
  expect(observations[0].sample.frameIndex).toBe(56);
  expect(observations[0].item).toMatchObject({elementType:1,customInt:-12});
});
it('rejects unbound group selection rather than opening both bridges',()=>{
  const runner=make();for(let n=0;n<56;n++)runner.advanceFrame(frame(n));
  expect(()=>runner.advanceFrame(frame(56))).toThrow('bound formula');
});
it('reads one native prefix for multiple operands and observes new resource state at the next selector',()=>{
  const ruby=read('../../data/generated/cn-character-sources/cnCharacterSource_103002.json');
  const source=ruby.programs.programs.find(p=>p.controlId===10300201&&p.formIndex===1).instructions.find(i=>i.behaviorType==='ConfigTrackGroupSelectBehaviorData');
  // Scheduling fixture only: exercise the real two-operand source condition
  // twice with a resource change between updates, rather than caching a
  // character's dynamic state beyond a single synchronous evaluation.
  const selectors=[0,1].map((start,index)=>({...structuredClone(source),ordinal:25+index,startFrame:start,timelineGroupIndex:0,
    fields:{...structuredClone(source.fields),startFrame:start,timelineGroupIndex:0}}));
  let resource=0;const reads=[];
  const runner=createCnV2ProgramRunner({program:{...program,instructions:selectors},selectedOrdinals:[25,26],actorId:'a',actionId:'selector',skillId:10300201,
    scenePolicy:'stationary-single-target-assumed-hit',trackGroupSelection:{formulas:ruby.formulas,
      createPropertyResolver:context=>{const current=resource;return item=>{reads.push({frame:context.sample.frameIndex,operand:item.customInt,value:current});return current;};}}});
  const first=runner.advanceFrame(frame(0));resource=1;const second=runner.advanceFrame(frame(1));
  expect([...first.journal,...second.journal].filter(j=>j.kind==='track-group-selection').map(j=>j.forbiddenGroupMask)).toEqual([2,8]);
  expect(reads).toEqual([{frame:0,operand:-9,value:0},{frame:0,operand:-12,value:0},{frame:1,operand:-9,value:1},{frame:1,operand:-12,value:1}]);
});
it('routes semantic input from observed active source and rejects ambiguous or mixed selection',()=>{
  const runner=make({formulas:[{...formula,build:'2160028'}],resolveProperty:()=>0});
  const operations=Array.from({length:101},(_,n)=>runner.advanceFrame(frame(n))).flatMap(r=>r.unhandled).map(o=>({...o,actionId:'heavy'}));
  const scenario={time:{durationMs:3000},actions:[{id:'heavy',actorId:'a'}]};
  const input={actionId:'heavy',timeMs:1200,routing:'active-continuous-bridge'};
  const bind=(ops,entry=input)=>bindCnProgramBridges({scenario,operations:ops,binding:{initialReady:false,inputs:[entry]}});
  expect(compileCnActionBridges({scenario,bridges:bind(operations).bridges}).requests[0]).toMatchObject({targetSkillId:10101003,targetSkillIndex:0});
  const other={...operations.find(o=>o.phase==='update'&&o.timeMs===1200),ordinal:40};
  expect(()=>bind([...operations,other])).toThrow('one observed active bridge');
  expect(()=>bind(operations,{...input,ordinal:39})).toThrow('without ordinal');
});
