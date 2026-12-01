import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnFeedbackProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import heavy from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101003.json','utf8'));
const program=source.programs.programs.find(program=>program.controlId===10100305&&program.formIndex===0);
const own=program.instructions.find(instruction=>instruction.ordinal===11);
const freeze=source.objects.find(node=>node.data.fields.elementConfigId===101003101);
const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
function execute({controller='hero',executionEntityId,selfSource=false,objects=[freeze],freezeSourceKey=freeze.key}={}){
  const instruction=structuredClone(own);instruction.fields.useSelfSource=selfSource;
  for(const ref of instruction.ownElements??[])if(ref.type==='ConfigTFreezeFrameElementParams')ref.sourceKey=freezeSourceKey;
  const session=createCnFeedbackProgramSession({actorId:'hero',actionId:'A5',skillId:10100305,executionEntityId,
    program:{...program,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],recoveryIdsBySource:{},
    initialOwnClockByOrdinal:{},scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
    freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero','other'],
      singleControlledActorId:controller,nonHeroBackground:false},
    clock:{initialFramePolicy:'main-source-frame',stopAfterFrame:60,mainPlayerLifetime:{configuredFrameCount:61,stopAfterFrame:60},
      initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0,1]},
      remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
        objects,enemyId:'boss',entityFlags:flags}}});
  for(let timeMs=20;timeMs<=2000&&!session.snapshot().stopThresholdReached;timeMs+=20)session.advance({timeMs,
    battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
    fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
  const result=session.finish();return {...result,endMs:result.clockJournal.at(-1).timeMs};
}
it('feeds the real Han A5 own freeze into the original actor clock and records its handled receipt',()=>{
  const actual=execute(),rejected=execute({controller:'other'});
  expect(actual.freezeRequests).toMatchObject([{kind:'actor',id:'hero',elementId:101003101,injectionKind:'own',accepted:true}]);
  expect(actual.endMs).toBeGreaterThan(rejected.endMs);
  expect(actual.receipts[0].clockHandledFreezeSources).toContain(freeze.key);
  expect(rejected.freezeRequests).toEqual([]);
  expect(rejected.journal).toContainEqual(expect.objectContaining({kind:'source-freeze-admission',admitted:false,
    reason:'source-attacker-not-controlling',attackerEntityId:'hero'}));
});
it('freezes the Hero owner for an independent direct Own instead of silently freezing its separate clock',()=>{
  const child=execute({executionEntityId:'independent'}),hero=execute(),offField=execute({executionEntityId:'independent',controller:'other'});
  expect(child.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'independent'}]);
  expect(child.endMs).toBeLessThan(hero.endMs);expect(child.endMs).toBe(offField.endMs);
  expect(offField.freezeRequests).toEqual([]);
});
it('shares prepared freeze definitions while keeping each session executor and control state independent',()=>{
  const objects=snapshotRuntimeDefinition([freeze]);
  const hero=execute({objects}),child=execute({objects,executionEntityId:'independent'}),offField=execute({objects,controller:'other'});
  expect(hero.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'hero'}]);
  expect(child.freezeRequests).toMatchObject([{id:'hero',executorEntityId:'independent'}]);
  expect(child.endMs).toBeLessThan(hero.endMs);expect(offField.freezeRequests).toEqual([]);
});
it('reindexes mutable source records even when a caller has frozen only the outer array',()=>{
  const objects=structuredClone([freeze]);Object.freeze(objects);
  const before=execute({objects});objects[0].source.localId='changed-local-id';
  const sourceKey=`${objects[0].source.assetPath}|${objects[0].source.localId}`;
  const after=execute({objects,freezeSourceKey:sourceKey});
  expect(after.endMs).toBe(before.endMs);expect(after.freezeRequests[0].sourceKey).toBe(sourceKey);
});
it('uses the independent attacker when useSelfSource is authored and applies its non-Hero background rule',()=>{
  const self=execute({executionEntityId:'independent',selfSource:true,controller:'other'});
  expect(self.freezeRequests).toMatchObject([{id:'independent',attackerEntityId:'independent'}]);
  expect(self.endMs).toBe(execute().endMs);
});
it('routes a direct independent Target freeze to the real Hero owner and preserves the current Parse flag copy',()=>{
  const objects=structuredClone(heavy.objects);
  for(const node of objects)if(node.source.type==='ConfigTFreezeFrameElementParams'){
    node.data.fields.freezeSourceIgnoreGlobalScale=true;node.data.fields.freezeTargetIgnoreGlobalScale=false;
  }
  const session=createCnFeedbackProgramSession({actorId:'hero',actionId:'heavy',executionEntityId:'independent',skillId:10101010,
    program:{controlId:10101010,formIndex:0,instructions:[heavy.instruction]},selectedOrdinals:[heavy.instruction.ordinal],
    initialOwnClockByOrdinal:{[heavy.instruction.ordinal]:-1},scenePolicy:'stationary-single-target-assumed-hit',
    freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero'],
      singleControlledActorId:'hero',nonHeroBackground:false},
    clock:{initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0]},
      remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
        objects,enemyId:'boss',entityFlags:flags}}});
  for(let timeMs=20;timeMs<=1000;timeMs+=20)session.advance({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,
    globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,
    executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
  const result=session.finish();
  expect(result.freezeRequests.map(row=>[row.kind,row.id])).toEqual([['actor','hero'],['enemy','boss']]);
  expect(result.freezeRequests.every(row=>row.ignoreGlobalScale===true)).toBe(true);
});
