import {it,expect} from 'vitest';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {resolveCnChargeSkillCooldown,resolveCnSkillCooldown,createCnSkillCooldownPool,projectCnSkillCooldownWindows} from '../../simulation/mechanics/cnSkillCooldown';
import {qFromFloat} from '../../simulation/mechanics/verifiedCombatFormulaRuntime';
import publicBeta from '../../data/cn3217420RuntimeSources.json';

function probe(source,timeMs,times){
  const actor={id:'a'},skillId=source.bundle.hero.id*100+43;
  const controlId=source.bundle.skills.find(skill=>skill.skillId===skillId).levels[0].controlId;
  return resolveCnChargeSkillCooldown({actor,skillId,controlId,timeMs,
    scenario:{sourceSnapshot:{id:source.sourceSnapshotId},actions:times.map((startMs,index)=>({id:`E${index}`,actorId:'a',skillId,startMs}))},
    contract:{sourceSkillCooldown:{policy:'source-idle-recovered-charge-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20,noCooldownModifiers:true},
      automaticActionBridges:{cooldownSources:{logicRows:source.sourceTables.skillsub_logic}}}});
}
it('uses the real cold two-charge pool and native Q16 recovery boundary',()=>{
  expect(probe(cold,0,[])).toMatchObject({count:2,maximum:2,ready:true,cooldownMs:24000});
  expect(probe(cold,4000,[0])).toMatchObject({count:1,ready:true});
  expect(probe(cold,8000,[0,4000])).toMatchObject({count:0,ready:false});
  expect(probe(cold,24000,[0,4000]).ready).toBe(false);
  expect(probe(cold,24020,[0,4000])).toMatchObject({count:1,ready:true,serverStateObserved:false});
});
it('uses Ruby control cooldown rather than the child configuration row zero',()=>{
  const skill=ruby.bundle.skills.find(skill=>skill.skillId===10300243);expect(skill.levels[0].sourceRow.coolDown).toBe(0);
  expect(probe(ruby,0,[])).toMatchObject({cooldownMs:16000,count:2,initialReference:'idle-recovered'});
  expect(probe(ruby,8000,[0,4000]).ready).toBe(false);
  expect(probe(ruby,16000,[0,4000]).ready).toBe(false);
  expect(probe(ruby,16020,[0,4000])).toMatchObject({ready:true,count:1});
});

it('uses the same native pool for signed Default increments and capped Charge recovery',()=>{
  const normal=createCnSkillCooldownPool({cooldownMs:10000});normal.cast();normal.update(1);
  normal.modify(-2);expect(normal.snapshot().remainingMs).toBe(7000);
  normal.modify(3);expect(normal.snapshot().remainingMs).toBe(10000);
  normal.modify(-20);expect(normal.ready()).toBe(true);
  const charge=createCnSkillCooldownPool({cooldownMs:15000,maximum:2});charge.cast();charge.cast();
  charge.modify(-100);expect(charge.snapshot()).toMatchObject({count:1,remainingMs:15000,ready:true});
  charge.modify(-100);expect(charge.snapshot()).toMatchObject({count:2,remainingMs:15000});
  charge.modify(-100);expect(charge.snapshot()).toMatchObject({count:2,remainingMs:15000});
});

it('adds the two dynamic cooldown ratios for the Starcall slot before applying the floor',()=>{
  const localCooldownReference=publicBeta.skillCooldown;
  const sourceSnapshotId=localCooldownReference.sourceSnapshotId;
  const actor={id:'a'},skillId=10101012,controlId=10101012;
  const scenario={sourceSnapshot:{id:sourceSnapshotId},actions:[{id:'cast',actorId:actor.id,skillId,startMs:20}]};
  const logicRows=[{skillId:controlId,coolDown:16000,coolDownCount:0,coolDownHint:0,rndCoolDownMax:0}];
  const effectTimeline={events:[{timeMs:0,instanceKey:'cooldown-test',after:{
    active:true,targetKind:'actor',targetId:actor.id,appliedToCalculators:true,modifiers:[
      {attributeId:115,bucket:'dynamicPercent',valueRaw:-2500},
      {attributeId:118,bucket:'dynamicExtra',valueRaw:-0.125},
    ],
  }}]};
  const atSlot=(slot,minimumCooldownBasisPoints)=>resolveCnSkillCooldown({scenario,actor,skillId,controlId,slot,timeMs:40,effectTimeline,
    contract:{sourceSkillCooldown:{policy:'source-idle-recovered-charge-reference',sourceSnapshotId,stepMs:20,
      modifierPolicy:'source-native-cooldown-properties-reference',minimumCooldownBasisPoints,localCooldownReference},
      automaticActionBridges:{cooldownSources:{logicRows}}}});
  const starcall=atSlot(3,0);
  expect(starcall.remainingMs).toBeCloseTo(9980,1);
  expect(starcall.localCooldownReference.serverWriteback).toBe(false);
  expect(atSlot(4,0).remainingMs).toBeCloseTo(11980,1);
  expect(atSlot(3,7000).remainingMs).toBeCloseTo(11180,0);
});

it('reads a changed maximum only on the next Cast or Charge refill, leaving the running timer intact',()=>{
  let seconds=10;
  const normal=createCnSkillCooldownPool({cooldownMs:10000,resolvePeriod:()=>qFromFloat(seconds)});
  normal.cast();seconds=5;normal.update(1);expect(normal.snapshot().remainingMs).toBe(9000);
  normal.modify(-20);normal.cast();expect(normal.snapshot().remainingMs).toBe(5000);
  const charge=createCnSkillCooldownPool({cooldownMs:10000,maximum:2,resolvePeriod:()=>qFromFloat(seconds)});
  charge.cast();charge.cast();seconds=3;charge.modify(-20);
  expect(charge.snapshot()).toMatchObject({count:1,remainingMs:3000});
});

it('observes earlier cooldown recovery and successive charges through the same pool',()=>{
  const actor={id:'a'},skillId=10100343,controlId=cold.bundle.skills.find(skill=>skill.skillId===skillId).levels[0].controlId;
  const sourceSnapshotId=cold.sourceSnapshotId;
  const scenario={actors:[actor],time:{durationMs:40000},sourceSnapshot:{id:sourceSnapshotId},
    actions:[0,4000].map((startMs,index)=>({id:'cast-'+index,actorId:actor.id,skillId,startMs,sourceSlot:3,source:{controlId}}))};
  const contract={sourceSkillCooldown:{policy:'source-idle-recovered-charge-reference',sourceSnapshotId,stepMs:20,noCooldownModifiers:true},
    nativeSkillBindings:{catalog:{hero:cold.bundle.hero}},
    automaticActionBridges:{cooldownSources:{logicRows:cold.sourceTables.skillsub_logic}}};
  const modifications=[{actorId:actor.id,slot:-1,skillId,timeMs:8000,value:-100,sourceSequencePath:[400,1]}];
  const trace=projectCnSkillCooldownWindows({scenario,contract,modifications});
  expect(trace.unavailable).toEqual([]);
  expect(trace.windows).toMatchObject([
    {actionId:'cast-0',startMs:0,endMs:8000,closed:true,recovery:true},
    {actionId:'cast-1',startMs:8000,endMs:32020,closed:true,recovery:true},
  ]);
  expect(trace.windows[0].transitions.at(-1)).toMatchObject({kind:'modify',before:{count:0},after:{count:1}});
});
