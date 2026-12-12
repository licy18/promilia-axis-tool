import { it,expect } from 'vitest';
import { createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,normalizeCnPlanningActionDrafts } from '../../domain/cnPlanningDraft';
import { projectCnPlanningTimeline,snapCnPlanningInputMs,getCnPlanningActionPresentation,resolveCnPlanningMovedStarts,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart } from '../../domain/cnPlanningTimeline';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';

it('uses the observed short cooldown and target exit completion for a valid switch append suggestion',()=>{
  expect(suggestCnPlanningSwitchStart({actions:[{id:'last',type:'switch',startMs:4000}],projectedActions:[],targetCharacterId:101010,startMs:4020,
    report:{playerSwitchState:{journal:[{operation:'state-cooldown-recovered',timeMs:4400}]},
      playerSwitchExits:{exits:[{actorId:'actor-101010',leftAtMs:4460}]}}})).toBe(4480);
});

it('preserves the CN source of an instantaneous semantic switch through the saved draft normalizer',()=>{
  const draft=createCnPlanningSwitchDraft({id:'switch',actorCharacterId:101003,targetCharacterId:101010,startMs:100});
  const restored=normalizeCnPlanningActionDrafts([JSON.parse(JSON.stringify(draft))])[0];
  expect(restored).toMatchObject({type:'switch',durationMs:0,timingSource:'cn-current-source-planning',targetCharacterId:101010});
  expect(projectCnPlanningTimeline({planning:createCurrentCnPlanning(),actions:[restored]})).toHaveLength(1);
});

it('projects the actual main stop rather than the observation window or saved editing width',()=>{
  const planning=createCurrentCnPlanning(),actions=[createCnPlanningActionDraft({id:'E',skillId:10101012,startMs:2500})];
  const report={actions:[{id:'E',skillId:10101012,startMs:2500,endMs:5000}],
    mainSkillLifecycles:[{actionId:'E',stoppedAtMs:4600,formIndex:0,termination:'source-player-switch-stop'}]};
  const [view]=projectCnPlanningTimeline({planning,actions,report,current:true});
  expect(view.durationMs).toBe(2100);expect(view.timing.status).toBe('computed');
  expect(view.icon).toBe('tex_icon_skill_101010_03.png');expect(actions[0].durationMs).toBe(500);
});
it('distinguishes unavailable timing and an obsolete calculation after moving a semantic input',()=>{
  const planning=createCurrentCnPlanning(),actions=[createCnPlanningActionDraft({id:'normal',skillId:10101001,startMs:6000})];
  expect(projectCnPlanningTimeline({planning,actions})[0]).toMatchObject({durationMs:0,sourceDurationMs:null,timing:{status:'pending'}});
  const report={actions:[{id:'normal',skillId:10101004,startMs:6000,endMs:7300}],mainSkillLifecycles:[{actionId:'normal',stoppedAtMs:7300,formIndex:1}]};
  actions[0].startMs=6020;
  const [stale]=projectCnPlanningTimeline({planning,actions,report,current:false});
  expect(stale.startMs).toBe(6020);expect(stale.durationMs).toBe(1300);expect(stale.timing.status).toBe('stale');expect(stale.name).toContain('强化');expect(stale.name).toContain('第4段');
});
it('uses one 20ms input grid and readable source names',()=>{
  expect([19,21,39,41,1234].map(snapCnPlanningInputMs)).toEqual([20,20,40,40,1240]);
  expect(getCnPlanningActionPresentation(10101010).name).toBe('重击');
});
it('shows the actual heavy branch while preserving its normal-button semantic input',()=>{
  const planning=createCurrentCnPlanning(),actions=[createCnPlanningActionDraft({id:'attack',characterId:101003,skillId:10100301,startMs:3060})];
  const report={actions:[{id:'attack',skillId:10100341,startMs:3060,endMs:6580}],
    planningAdapter:{actionPresentations:han.actionPresentations,actions:[{actionId:'attack',skillId:10100301}]},
    mainSkillLifecycles:[{actionId:'attack',skillId:10100341,stoppedAtMs:6580,formIndex:0,termination:'configured-frame-count'}]};
  const before=JSON.stringify(actions),[view]=projectCnPlanningTimeline({planning,actions,report,current:true});
  expect(view).toMatchObject({skillId:10100341,inputSkillId:10100301,actionKind:'charged-attack',inputActionKind:'normal-attack',timelineName:'重击',shortName:'H'});
  expect(han.actionPresentations[10100341]).toMatchObject({nativeTags:['2'],matchedPublicSkillId:10100310});
  expect(JSON.stringify(actions)).toBe(before);
});
it('retains the explicit charged input duration and uses the PC ultimate short key',()=>{
  const planning=createCurrentCnPlanning();
  const actions=[
    createCnPlanningActionDraft({id:'heavy',skillId:10101010,startMs:1000,chargeDurationMs:640}),
    createCnPlanningActionDraft({id:'ultimate',skillId:10101013,startMs:2300}),
  ];
  const [heavy,ultimate]=projectCnPlanningTimeline({planning,actions});
  expect(heavy).toMatchObject({startMs:1000,chargeDurationMs:640,inputActionKind:'charged-attack'});
  expect(ultimate).toMatchObject({shortName:'R',inputActionKind:'ultimate'});
});
it('aligns a legacy off-grid start rather than rounding only the drag offset',()=>{
  expect(resolveCnPlanningMovedStarts([{id:'old',startMs:1000/60}],200)).toEqual([{id:'old',startMs:220}]);
  expect(resolveCnPlanningMovedStarts([{id:'valid',startMs:6000},{id:'next',startMs:7300}],200)).toEqual([{id:'valid',startMs:6200},{id:'next',startMs:7500}]);
  expect(resolveCnPlanningMovedStarts([{id:'old',startMs:0}],-1)).toBeNull();
});
it('suggests append positions after the actual stop and the supplied source cooldown',()=>{
  const actions=[{id:'E',skillId:10101012,startMs:0}],projectedActions=[{id:'E',startMs:0,durationMs:4620}];
  expect(suggestCnPlanningAppendStart({actions,projectedActions,skillId:10101013})).toBe(4640);
  expect(suggestCnPlanningAppendStart({actions,projectedActions,skillId:10101012,cooldownMs:16000})).toBe(16000);
  expect(suggestCnPlanningAppendStart({actions,projectedActions,skillId:10101012,
    cooldownReadiness:[{inputSkillId:10101012,nextReadyAtMs:20180}]})).toBe(20180);
});
