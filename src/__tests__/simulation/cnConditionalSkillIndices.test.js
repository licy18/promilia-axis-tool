import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-conditional-skill-index-2451868.json';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';

const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:6000},
  actors:[{id:'a',characterId:108002,source:{character:source.hero}}],actions:[{id:'Q',actorId:'a',type:'skill',startMs:0}]};
const program=source.catalog.programs[0],instruction=program.instructions[0];
const receipt={id:'conditional',actorId:'a',actionId:'Q',controlId:program.controlId,formIndex:program.formIndex,
  ordinal:instruction.ordinal,frameIndex:instruction.startFrame,timeMs:0,sourceSequencePath:[0,1],ownInjectionAdmitted:true};
const bind=(grade,sample=5000,extra={})=>bindCnActionLayerInjections({scenario,binding:{catalog:source.catalog,
  objects:[source.element],formulas:source.formulas,receipts:[receipt],gradeByActor:{a:grade},
  skillAvailabilityByActor:{a:{10800242:true}},randomSamples:{conditional:{0:sample}},...extra}});
const state=events=>compileCnSkillIndexState({scenario,events,
  timers:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}});
const slot=(result,timeMs)=>result.resolveSlot({actorId:'a',slot:1,fallbackSkillId:source.hero.attackSkill,
  timeMs,sourceSequencePath:[999,9]});

it('evaluates the real grade-four switch instead of rejecting a zero-grade burst',()=>{
  const zero=bind(0),four=bind(4);
  expect(zero.skillIndexEvents[0]).toMatchObject({admitted:false,admission:{evaluation:{value:0,formulaId:107214}}});
  expect(slot(state(zero.skillIndexEvents),100)).toBe(source.hero.attackSkill);
  const applied=state(four.skillIndexEvents);
  expect(slot(applied,100)).toBe(10800242);
  expect(slot(applied,4040)).toBe(source.hero.attackSkill);
  expect(applied.journal[0]).toMatchObject({admission:{admitted:true,randomSample:5000,evaluation:{value:1}}});
});
it('preserves native sample zero and rejects missing grade or random binding',()=>{
  expect(bind(0,0).skillIndexEvents[0].admitted).toBe(true);
  expect(()=>bind(undefined)).toThrow('hero grade missing');
  expect(()=>bind(4,undefined,{randomSamples:{}})).toThrow('bound source sample');
  expect(()=>bind(4,5000,{formulas:[]})).toThrow('formula missing');
});
it('keeps unsupported entity operands blocked and ignores rejected own phases',()=>{
  const formulas=structuredClone(source.formulas);
  formulas[0].formula.find(item=>item.elementType===1).typeInt=-1;
  expect(()=>bind(4,5000,{formulas})).toThrow('not a bound hero grade');
  expect(bind(4,5000,{receipts:[{...receipt,ownInjectionAdmitted:false}]}).skillIndexEvents).toEqual([]);
});
