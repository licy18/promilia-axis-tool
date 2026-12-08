import {it,expect} from 'vitest';
import {buildQEnhancedNormalReferenceInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {writeFile} from 'node:fs/promises';

it('uses bond state to route enhanced A1 directly through enhanced A4 and A5',async()=>{
  const x=await buildQEnhancedNormalReferenceInput(),c=x.cnCombatContract,core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  let run=core.simulate(x);
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.find(f=>f.actionId==='enhanced-a1').formIndex).toBe(1);
  for(const [sourceActionId,targetActionId] of [['enhanced-a1','enhanced-a4'],['enhanced-a4','enhanced-a5']]) {
    const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.bridgeId.includes(`"${sourceActionId}"`)&&j.kind==='update-begin');
    expect(bridge).toBeDefined();
    const ordinal=JSON.parse(bridge.bridgeId.slice('program-bridge:'.length))[1];
    c.automaticActionBridges.inputs.push({actionId:sourceActionId,ordinal,timeMs:bridge.timeMs});
    c.automaticActionBridges.successors.push({sourceActionId,actionId:targetActionId,durationMs:3600,skillLevel:1});
    run=core.simulate(x);
  }
  const cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101001,10101004,10101005]);
  expect(cn.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,1,1]);
  const requests=cn.cnActionProgramRuns.journal.filter(j=>j.kind==='independent-skill-request');
  expect(requests).toHaveLength(2);expect(requests.every(r=>r.lifecycle.playerStopApplied)).toBe(true);
  expect(cn.cnIndependentAttributeSnapshots).toHaveLength(2);
  expect(cn.cnIndependentAttributeSnapshots.every(s=>s.modifiers.some(m=>m.attributeId===229&&m.valueRaw===2500))).toBe(true);
  const damage=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(['enhanced-a1','enhanced-a4','enhanced-a5'].map(id=>damage.filter(d=>d.actionId===id).length)).toEqual([9,12,5]);
  expect(cn.cnWindMarkGains.journal.filter(j=>j.kind==='gain').map(j=>j.actionId)).toEqual(['Q','Q']);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(2);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.delta===-100)).toHaveLength(1);
  await writeFile(new URL('../../../work/visual-continuation/q-enhanced-normal-evidence-20261016.json',import.meta.url),JSON.stringify({
    actions:run.compilation.scenario.actions.map(a=>({id:a.id,skillId:a.skillId,startMs:a.startMs,endMs:a.endMs})),
    hits:['Q','enhanced-a1','enhanced-a4','enhanced-a5'].map(id=>({id,count:damage.filter(d=>d.actionId===id).length,
      damage:damage.filter(d=>d.actionId===id).reduce((s,d)=>s+d.delta,0)})),windAfter:cn.cnWindMarkGains.journal.at(-1).after,
    independentCount:requests.length,snapshots:cn.cnIndependentAttributeSnapshots},null,2)+'\n');
});
it('does not force enhanced form after the bond has expired',async()=>{
  const x=await buildQEnhancedNormalReferenceInput();x.project.actions[1].startMs=17000;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x)).toThrow('template missing');
});
