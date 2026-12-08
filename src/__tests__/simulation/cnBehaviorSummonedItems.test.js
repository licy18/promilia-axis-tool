import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {compileCnSummonedItemCasts} from '../../simulation/compiler/compileCnSummonedItemCasts';

const instruction=source.programs.programs.find(program=>program.controlId===10800212&&program.formIndex===0)
  .instructions.find(instruction=>instruction.behaviorType==='ConfigSummonBehaviorData'&&instruction.fields.summonUnitId===480068);

function input(times=[520],durationMs=20000){
  return {scenario:{actors:[{id:'a',nativeOwnedSkills:{complete:true,levels:{10800212:3,10800201:12}}}],
    actions:[{id:'E',actorId:'a',skillId:10800212,skillLevel:3}],time:{fps:60,durationMs}},
    binding:{policy:'preloaded-common-item-cast-reference',controlPolicy:'single-controlled-hero-no-external-allies-reference',
      source:source.summonSource,ownerSkillCatalog:source.bundle},
    objects:source.objects,bulletEvents:[],behaviorRequests:times.map((timeMs,index)=>({id:`birth:${index}`,
      actorId:'a',actionId:'E',skillId:10800212,timeMs,sourceSequencePath:[index,0],sourceKey:instruction.sourceKey,instruction}))};
}

it('executes the real Behavior item slot once, inherits the creating E level, and emits its controlling-hero marker',()=>{
  const result=compileCnSummonedItemCasts(input());
  expect(result.requests).toHaveLength(1);
  expect(result.requests[0]).toMatchObject({unitId:480068,skillId:48006801,skillLevel:3,sourceSkillId:10800212,
    expiresAtMs:12520,destroyedAtMs:12520,capacity:2,counterId:10800212,playerStopped:true,observationIncomplete:false});
  expect(result.events.filter(event=>event.targetAdmitted)).toHaveLength(40);
  expect(result.events.every(event=>event.skillId===48006801)).toBe(true);
  expect(result.markerApplications).toHaveLength(1);
  expect(result.markerApplications[0].element.data.fields.elementConfigId).toBe(510003);
  expect(result.markerApplications[0]).toMatchObject({actorId:'a',actionId:'E',nativeSkillId:48006801,
    summonedItemInstanceId:result.requests[0].instanceId,markerPolicy:'source-certain-controlling-hero-marker-reference'});
  expect(result.handled.has('birth:0')).toBe(true);
});

it('removes the oldest instance output and future marker when its real capacity is exceeded, retaining the unresolved death skill',()=>{
  const result=compileCnSummonedItemCasts(input([0,20,40]));
  const oldest=result.requests[0];
  expect(oldest).toMatchObject({destroyedAtMs:40,destructionReason:'source-capacity',capacityDeathSkillPending:48006803,
    observationIncomplete:true,playerStopped:false});
  expect(result.events.some(event=>event.summonedItemInstanceId===oldest.instanceId)).toBe(false);
  expect(result.markerApplications.some(event=>event.summonedItemInstanceId===oldest.instanceId)).toBe(false);
  expect(result.events.filter(event=>event.targetAdmitted)).toHaveLength(80);
  expect(result.markerApplications).toHaveLength(2);
});

it('keeps short observation pending and source expiration distinct without creating post-destruction marker effects',()=>{
  const short=compileCnSummonedItemCasts(input([0],100));
  expect(short.requests[0]).toMatchObject({playerStopped:false,observationIncomplete:true,destroyedAtMs:12000});
  const expires=input([0]);expires.objects=structuredClone(expires.objects);
  expires.objects.find(node=>node.key===instruction.sourceKey).data.fields.summonLifeTime=60;
  const result=compileCnSummonedItemCasts(expires);
  expect(result.events).toEqual([]);expect(result.markerApplications).toEqual([]);
  expect(result.requests[0]).toMatchObject({destroyedAtMs:60,playerStopped:false,observationIncomplete:false});
});

it('retains an unsupported inheritance vector as pending rather than inventing an item attribute model',()=>{
  const options=input();options.objects=structuredClone(options.objects);
  options.objects.find(node=>node.key===instruction.sourceKey).data.fields.attributeData[0].z._serializedValue='65470464';
  const result=compileCnSummonedItemCasts(options);
  expect(result.requests).toEqual([]);expect(result.handled.size).toBe(0);
});

it('uses the effective owned creation level even when its configuration level is one and the item parent names normal attacks',()=>{
  const options=input();options.scenario.actions[0].skillLevel=1;
  options.scenario.actors[0].nativeOwnedSkills.levels[10800212]=5;
  expect(compileCnSummonedItemCasts(options).requests[0].skillLevel).toBe(5);
});
