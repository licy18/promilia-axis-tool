import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnNativeEnemyAgent} from '../../simulation/mechanics/cnNativeEnemyAgent';
const enemy=source.summonSource.enemySources['310283'];
const scene={policy:'stationary-owner-local-unit-scale-reference',groundHeight:0,partyMoves:false,enemyAttacks:false,
  targetPoint:{position:{x:0,y:0,z:2},id:'target',alive:true,selectable:true}};
const request={id:'born',instanceId:'summon',actorId:'lulu',actionId:'Q',unitId:310283,nativeEntityKind:'enemy',
  source:enemy,timeMs:0,sourceSkillLevel:12,skillLevel:1,random:()=>.5,geometryObserved:false,
  ownerLevel:50,inheritance:{attributeData:source.objects.find(row=>row.data.fields.summonUnitId===310283).data.fields.attributeData},
  initialPose:{position:{x:0,y:10,z:3}},sceneReference:scene,destructionReason:'source-lifetime'};
const scenario={sourceSnapshot:{id:source.sourceSnapshotId},actors:[{id:'lulu',characterId:108002}],enemy:{id:'target'},time:{fps:60,durationMs:60000}};
const context=timeMs=>({timeMs,deltaSeconds:.02,hostFrame:1+timeMs/20,sourceSequencePath:[timeMs/20,5,0]});
it('pairs actual native skill-priority, visibility and no-incoming defensive windows on their own Enemy instance',()=>{
  const agent=createCnNativeEnemyAgent({scenario,request});
  const ordinary=enemy.programs.find(row=>row.controlId===31028301&&row.formIndex===0);
  const priority=ordinary.instructions.find(row=>row.behaviorType==='ConfigSpecialStateBehaviorData');
  const cast={id:'ordinary',skillId:31028301};
  agent.applyProgramState(priority,'start',context(0),cast);
  expect(agent.snapshot().programState.propertyExtras['113']).toBe(29);
  agent.applyProgramState(priority,'end',context(1000),cast);
  expect(agent.snapshot().programState.propertyExtras['113']).toBe(0);
  const born=enemy.programs.find(row=>row.controlId===31028304&&row.formIndex===0),birth={id:'birth',skillId:31028304};
  const hide=born.instructions.find(row=>row.behaviorType==='ConfigSpecialStateBehaviorData'&&row.fields.specialStateType.rawValue===8);
  const immune=born.instructions.find(row=>row.behaviorType==='ConfigSpecialStateBehaviorData'&&row.fields.specialStateType.rawValue===0);
  agent.applyProgramState(hide,'start',context(0),birth);expect(agent.snapshot().programState.modelVisible).toBe(false);
  agent.applyProgramState(hide,'end',context(100),birth);expect(agent.snapshot().programState.modelVisible).toBe(true);
  agent.applyProgramState(immune,'start',context(0),birth);expect(agent.snapshot().programState.immuneFlags).toEqual([2,4,8]);
  agent.applyProgramState(immune,'end',context(3000),birth);expect(agent.snapshot().programState.immuneFlags).toEqual([]);
});
it('uses the original Native Q16 cooldown pool for the real initial 6-second ordinary slot and keeps level one',()=>{
  const agent=createCnNativeEnemyAgent({scenario,request});agent.start(context(0));
  expect(agent.snapshot().cooldowns['4'].remainingMs).toBe(6000);
  expect(agent.slots.get(4).level).toBe(1);
  for(let timeMs=20;timeMs<=6000;timeMs+=20)agent.update(context(timeMs));
  expect(agent.snapshot().cooldowns['4'].ready).toBe(false);agent.update(context(6020));
  expect(agent.snapshot().cooldowns['4'].ready).toBe(true);
  expect(agent.snapshot().aiBlocked).toBe(true);expect(agent.snapshot().mechanicsComplete).toBe(false);
});
it('keeps real lifetime and destruction separate from a blocked AI and does not emit fake complete combat',()=>{
  const agent=createCnNativeEnemyAgent({scenario,request});agent.start(context(0));
  for(let timeMs=20;timeMs<=40000;timeMs+=20)agent.update(context(timeMs));
  agent.die(context(40000));agent.die(context(40000));
  expect(agent.snapshot()).toMatchObject({dead:true,combatWorldIntegrated:false,mechanicsComplete:false});
  expect(agent.journal().filter(row=>row.kind==='native-enemy-die')).toHaveLength(1);
  expect(agent.snapshot().unresolved.length).toBeGreaterThan(0);
});
