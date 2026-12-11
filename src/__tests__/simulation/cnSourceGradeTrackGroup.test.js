import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-ruby-grade-selector-2451868.json';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';

it.each([[0,65536],[5,65536],[6,0]])('evaluates the real Ruby Q selector at grade %s without a character-specific branch', (grade,mask)=>{
  const actor={id:'actor',characterId:103002,cultivation:{grade}};
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',actors:[actor],enemy:{id:'enemy-1'},time:{fps:60,durationMs:1000},
    actions:[{id:'Q',actorId:'actor',actor,skillId:source.skillId,startMs:0,endMs:20}]};
  const program={controlId:source.skillId,formIndex:0,instructions:[source.instruction]};
  const binding={build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,templates:[{
    ownerKey:source.ownerKey,skillId:source.skillId,program,selectedOrdinals:[source.instruction.ordinal],
    recoveryIdsBySource:{},interruptAtEnd:true,trackGroupSelection:'source-actor-cultivation-grade'}]};
  const runs=compileCnActionProgramInputs({scenario,binding,contract:{actionLayerBindings:{formulas:source.formulas}}});
  const output=compileCnV2ProgramRuns(runs);
  expect(output.journal.find(entry=>entry.kind==='track-group-selection').forbiddenGroupMask).toBe(mask);
  const selected=output.journal.find(entry=>entry.kind==='track-group-selection');let fallbackReads=0;
  const original=runs[0].trackGroupSelection.resolveProperty;
  runs[0].trackGroupSelection={...runs[0].trackGroupSelection,resolveProperty:context=>{fallbackReads++;return original(context);},
    readObservedProperty:({sample,conditionIndex,formulaId,index,item})=>{
      const evaluation=selected.evaluations[conditionIndex];
      const operand=sample.timeMs===0&&evaluation?.formulaId===formulaId?evaluation.trace.find(row=>row.index===index&&row.itemType===1&&row.code===item.typeInt):null;
      return operand?{value:operand.value}:undefined;
    }};
  expect(compileCnV2ProgramRuns(runs)).toEqual(output);expect(fallbackReads).toBe(0);
  for(const frame of [runs[0].clock.initialFrame,...runs[0].clock.ticks]){frame.timeMs+=20;frame.battleTimeSeconds+=.02;}
  expect(compileCnV2ProgramRuns(runs).journal.find(entry=>entry.kind==='track-group-selection').forbiddenGroupMask).toBe(mask);
  expect(fallbackReads).toBeGreaterThan(0);
});
