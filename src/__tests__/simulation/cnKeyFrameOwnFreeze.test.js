import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnFeedbackProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';

const program=source.programs.programs.find(p=>p.controlId===10300210&&p.formIndex===0);
const keyframe=program.instructions.find(i=>i.ordinal===12),freeze=source.objects.find(o=>o.data.fields.elementConfigId===103002145);
const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
function run({controller='hero',neutral=false,executionEntityId,targets=false}={}){
 const element=structuredClone(freeze);if(neutral)element.data.fields.freezeSource=false;
 const instruction={...keyframe,targetElements:targets?keyframe.targetElements:[]};
 const session=createCnFeedbackProgramSession({actorId:'hero',actionId:'H',skillId:10300210,executionEntityId,
  program:{...program,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],recoveryIdsBySource:{},initialOwnClockByOrdinal:{[instruction.ordinal]:-1},
  scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
  freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',ownerActorId:'hero',heroActorIds:['hero','other'],
   singleControlledActorId:controller,nonHeroBackground:false},
  clock:{initialFramePolicy:'main-source-frame',stopAfterFrame:60,mainPlayerLifetime:{configuredFrameCount:61,stopAfterFrame:60},
   initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0,1]},
   remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
    objects:[element,...(targets?[source.objects.find(o=>o.data.fields.elementConfigId===103002144)]:[])],enemyId:'boss',entityFlags:flags}}});
 for(let timeMs=20;timeMs<=2000&&!session.snapshot().stopThresholdReached;timeMs+=20)session.advance({timeMs,
  battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
  fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2]});
 const result=session.finish();return {...result,endMs:result.clockJournal.at(-1).timeMs};
}
it('feeds an actual KeyFrame Own receipt into the same Hero freeze clock and clears only its handled source',()=>{
 const actual=run(),neutral=run({neutral:true});
 expect(actual.freezeRequests).toContainEqual(expect.objectContaining({elementId:103002145,kind:'actor',id:'hero',
  attackerEntityId:'hero',executorEntityId:'hero',accepted:true,ignoreGlobalScale:true}));
 expect(actual.receipts.some(r=>r.clockHandledFreezeSources?.includes(freeze.key))).toBe(true);
 expect(actual.endMs).toBeGreaterThan(neutral.endMs);
});
it('records the native controlling rejection without freezing an off-field Hero',()=>{
 const result=run({controller:'other'});expect(result.freezeRequests).toEqual([]);
 expect(result.journal).toContainEqual(expect.objectContaining({kind:'source-freeze-admission',elementId:103002145,admitted:false,
  reason:'source-attacker-not-controlling'}));
 expect(result.receipts.some(r=>r.clockHandledFreezeSources?.includes(freeze.key))).toBe(true);
});
it('executes the actual target freeze before the same KeyFrame own freeze',()=>{
 const result=run({targets:true});expect(result.freezeRequests.map(r=>r.elementId)).toEqual([103002144,103002145]);
 expect(result.freezeRequests.map(r=>[r.attackerEntityId,r.executorEntityId])).toEqual([['hero','boss'],['hero','hero']]);
});
it('keeps an unbound independent KeyFrame owner unresolved rather than borrowing the Hero identity',()=>{
 const result=run({executionEntityId:'independent'});expect(result.freezeRequests).toEqual([]);
 expect(result.receipts.some(r=>r.clockHandledFreezeSources?.includes(freeze.key))).toBe(false);
});
