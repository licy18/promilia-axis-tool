import { it,expect,vi } from 'vitest';
import { createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,normalizeCnPlanningActionDrafts } from '../../domain/cnPlanningDraft';
import { projectCnPlanningTimeline,snapCnPlanningInputMs,getCnPlanningActionPresentation,resolveCnPlanningMovedStarts,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart,
  resolveCnPlanningAppendSuggestion,resolveCnPlanningSwitchSuggestion,projectCnHandoffRuler,snapCnHandoffRuler,
  resolveCnStaticHandoffGuide,resolveCnStaticNormalChainPlan } from '../../domain/cnPlanningTimeline';
import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';
import {projectCnPlanningDragDisplay} from '../../features/workbench/cnPlanningDragDisplay';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';

it.each([false,true])('continues the unsettled E and single A prefix on the native tap windows (Xunlang: %s)',async equipped=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const characterId=101010,actorId='actor-101010',skillId=10101001;
    const planning=drafts.createCurrentCnPlanning(), sourceSnapshotId=planning.source.sourceSnapshotId;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,grade:6,initialEnergy:100};
    const teamSlots=[{characterId}],initialActorId=actorId;
    const petDeployments=equipped?[{ownerActorId:actorId,petId:500001,petLevel:100,initialSp:100}]:[];
    const project=actions=>projectCnPlanningTimeline({planning,actions,baseline,teamSlots,initialActorId,petDeployments,report:null});
    const appendAt=actions=>resolveCnPlanningAppendSuggestion({actions,projectedActions:project(actions),
      actorId,skillId,actionKind:'normal-attack',inputType:1,baseline,staticHandoffCatalog:true,sourceSnapshotId}).startMs;
    const e=drafts.createCnPlanningActionDraft({id:'e',characterId,skillId:10101012,startMs:0});
    const a=drafts.createCnPlanningActionDraft({id:'a',characterId,skillId,normalInputMode:'tap',startMs:appendAt([e])});
    expect(a.startMs).toBe(2300);
    const actions=[e,a],startMs=appendAt(actions),ids=['a2','a3','a4','a5','reserve'];
    const options={planning,teamSlots,initialActorId,baseline,actions,observationMs:12000,...(equipped?{petDeployments}:{})};
    const input={...options,characterId,skillId,ids,startMs};
    expect(startMs).toBe(2660);
    expect(resolveCnStaticNormalChainPlan({...input,startMs:2320})).toMatchObject({status:'blocked',nextReadyMs:2660});
    expect(resolveCnStaticNormalChainPlan({...input,actions:[e,{...a,startMs:2280}],autoStart:true})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...input,petCommands:[{startMs:0}],autoStart:true})).toBeNull();
    const plan=resolveCnStaticNormalChainPlan({...input,autoStart:true});
    expect(plan).toMatchObject({status:'ready',startMs:2660});
    const expected=[[10101002,2660],[10101003,3280],[10101004,4080],[10101005,4600]];
    const all=[...actions,...plan.actions];
    const projected=project(all).slice(2);
    expect(projected.map(row=>[row.skillId,row.startMs])).toEqual(expected);
    expect(projected.every(row=>row.sourceDurationMs==null&&row.provisionalDerived&&row.displayDurationMs>0)).toBe(true);
    const response=await createCnPlanningWorkerRuntime()({kind:'cn-planning',bossScope:true,resultMode:'timeline',
      options:{...options,actions:all}});
    expect(response.ok,response.error).toBe(true);
    expect(response.report.actions.slice(2).map(row=>[row.skillId,row.startMs])).toEqual(expected);
    expect(response.report.mainSkillLifecycles.slice(2).map(row=>[row.controlId,row.formIndex]))
      .toEqual(expected.map(([id])=>[id,0]));
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

it('drops a static ordinary chain after the six-grade Xunlang prefix while preserving the full-bond form',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const characterId=101010,actorId='actor-101010',skillId=10101001;
    const planning=drafts.createCurrentCnPlanning(),teamSlots=[{characterId}];
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,grade:6,initialEnergy:100};
    const petDeployments=[{ownerActorId:actorId,petId:500001,petLevel:100,initialSp:100}];
    const actions=[[10101012,0],[10101010,2000],[skillId,4500],[10101010,7000]].map(([id,startMs],i)=>
      drafts.createCnPlanningActionDraft({id:`p${i}`,characterId,skillId:id,startMs,...(id===skillId?{normalInputMode:'tap'}:{})}));
    const options={planning,actions,teamSlots,initialActorId:actorId,baseline,petDeployments,observationMs:30000};
    const input={...options,characterId,skillId,startMs:10000,ids:['n1','n2','n3','n4','n5']};
    const plan=resolveCnStaticNormalChainPlan(input);
    expect(plan).toMatchObject({status:'ready',startMs:10000});
    const times=[10000,10360,10980,11780,12300];
    const expected=times.map((ms,i)=>[input.ids[i],ms,skillId+i,0]);
    expect(plan.actions.map((row,i)=>[row.id,row.startMs,plan.presentationHints[i].controlId,plan.presentationHints[i].formIndex]))
      .toEqual(expected);
    const all=[...actions,...plan.actions];
    const projected=projectCnPlanningTimeline({...options,actions:all}).slice(-5);
    expect(projected.map(row=>[row.skillId,row.startMs])).toEqual(times.map((ms,i)=>[skillId+i,ms]));
    expect(projected.every(row=>row.provisionalDerived&&row.displayDurationMs>0)).toBe(true);
    const runtime=createCnPlanningWorkerRuntime();
    const run=async (extra)=>{
      const response=await runtime({kind:'cn-planning',bossScope:true,resultMode:'timeline',options:{...options,...extra}});
      expect(response.ok,response.error).toBe(true);
      return response.report;
    };
    const forms=report=>report.mainSkillLifecycles.map(row=>[row.actionId,
      report.actions.find(action=>action.id===row.actionId).startMs,row.controlId,row.formIndex]);
    const report=await run({actions:all});
    expect(forms(report)).toEqual([
      ['p0',0,10101012,0],['p1',2000,10101042,0],['p2',4500,skillId,0],['p3',7000,10101010,0],...expected,
    ]);
    expect(report.stanceWindows).toEqual([]);
    expect(report.specialResources[0].finalValue).toBe(96);
    for(const initial of [4,100]){
      const fullBond={...baseline,initialSpecialResources:{101010115:initial}};
      expect(resolveCnStaticNormalChainPlan({...input,baseline:fullBond})).toBeNull();
      const burst=await run({baseline:fullBond});
      expect(burst.stanceWindows).toEqual([expect.objectContaining({actionId:'auto-burst-p3',elementId:101010129})]);
      const ready=resolveCnStaticNormalChainPlan({...input,baseline:fullBond,report:burst,current:true});
      expect(ready).toMatchObject({status:'ready',startMs:10000});
      expect(ready.actions.map(row=>row.startMs)).toEqual([10000,11220,12660]);
      expect(ready.presentationHints.map(row=>[row.controlId,row.formIndex])).toEqual([[skillId,1],[10101004,1],[10101005,1]]);
      const enhanced=await run({baseline:fullBond,actions:[...actions,...ready.actions]});
      expect(forms(enhanced).slice(-3)).toEqual([
        ['n1',10000,skillId,1],['n2',11220,10101004,1],['n3',12660,10101005,1],
      ]);
    }
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

it('spaces consecutive unsettled clicks with verified handoffs or positive static occupancy',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [drafts,{CN_PLANNING_REFERENCE_BASELINE},{getCnPetCommandAction},{createCnPlanningWorkerRuntime}]=await Promise.all([
      import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation'),
      import('../../domain/cnPetPlanning'),import('../../features/workbench/cnPlanningWorkerRuntime'),
    ]);
    const characterId=101010,actorId='actor-101010',a=10101001,h=10101010,e=10101012,r=10101013;
    const planning=drafts.createCurrentCnPlanning();
    const sourceSnapshotId=planning.source.sourceSnapshotId;
    const q=getCnPetCommandAction(characterId,sourceSnapshotId).skillId;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,grade:6,initialEnergy:100};
    const options={planning,baseline,teamSlots:[{characterId}],initialActorId:actorId,observationMs:30000,
      petDeployments:[{ownerActorId:actorId,petId:500001,petLevel:100,initialSp:100}]};
    const make=(id,skillId,startMs)=>drafts.createCnPlanningActionDraft({id,characterId,skillId,startMs,
      ...(skillId===a?{normalInputMode:'tap'}:{})});
    let actions=[];
    const view=()=>projectCnPlanningTimeline({...options,actions,report:null});
    const suggest=(skillId,actionKind,inputType,extra={})=>resolveCnPlanningAppendSuggestion({actions,
      projectedActions:view(),baseline,actorId,skillId,actionKind,inputType,sourceSnapshotId,staticHandoffCatalog:true,
      handoffQuery:actions.length?{actorId,actionId:actions.reduce((last,row)=>row.startMs>=last.startMs?row:last).id,
        next:{actorId,inputType,skillId,gesture:'tap'}}:null,...extra});
    const click=(id,skillId,kind,inputType)=>{
      const suggestion=suggest(skillId,kind,inputType);
      actions.push(make(id,skillId,suggestion.startMs));
      return suggestion;
    };
    expect(click('a1',a,'normal-attack',1).startMs).toBe(0);
    const chain=resolveCnStaticNormalChainPlan({...options,actions,characterId,skillId:a,startMs:suggest(a,'normal-attack',1).startMs,
      autoStart:true,ids:['a2','a3','a4','a5']});
    expect(chain).toMatchObject({status:'ready',startMs:360});
    actions=[...actions,...chain.actions];
    expect(click('special',h,'charged-attack',2)).toMatchObject({startMs:3160,source:'safe'});
    expect(click('e',e,'star-skill',3)).toMatchObject({startMs:4060,source:'safe'});
    expect(click('a',a,'normal-attack',1)).toMatchObject({startMs:6360,source:'safe'});
    expect(click('heavy',h,'charged-attack',2)).toMatchObject({startMs:9980,source:'fallback'});
    // Production admits the opening Q independently of the hero lane.
    actions.push(make('q',q,0));
    expect(suggest(r,'ultimate',4,{startMs:10000})).toMatchObject({startMs:10000,source:'explicit'});
    expect(click('r',r,'ultimate',4)).toMatchObject({startMs:11120,source:'fallback'});
    const heroTail=view().filter(row=>['e','a','heavy','r'].includes(row.id));
    expect(heroTail.map(row=>[row.startMs,row.durationMs,row.displayDurationMs])).toEqual([
      [4060,0,1480],[6360,0,3600],[9980,0,1120],[11120,0,5160],
    ]);
    expect(heroTail.slice(0,-1).every((row,i)=>row.startMs+row.displayDurationMs<=heroTail[i+1].startMs)).toBe(true);
    // The preflight above used no runtime or report. Replay its drafted axis
    // once against the source to independently check the actual forms.
    const response=await createCnPlanningWorkerRuntime()({kind:'cn-planning',bossScope:true,resultMode:'timeline',options:{...options,actions}});
    expect(response.ok,response.error).toBe(true);
    const lives=response.report.mainSkillLifecycles;
    for(const [id,controlId] of [['special',10101042],['e',e],['a',a],['heavy',h],['r',r]]){
      expect(lives.find(row=>row.actionId===id)).toMatchObject({controlId,formIndex:0});
    }
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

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

it.each([[101007,10100704],[111001,11100105]])('does not label a native form-1 normal as enhanced for %s',(characterId,controlId)=>{
  const planning=createCurrentCnPlanning(),action=createCnPlanningActionDraft({id:'normal',characterId,skillId:characterId*100+1,startMs:0});
  const report={actions:[{id:action.id,actorId:`actor-${characterId}`,skillId:controlId,startMs:0}],
    mainSkillLifecycles:[{actionId:action.id,controlId,formIndex:1,stoppedAtMs:800}],
    planningAdapter:{actionPresentations:{[controlId]:{actionKind:'normal-attack',name:'普攻',standardName:'普攻'}}}};
  const [view]=projectCnPlanningTimeline({planning,actions:[action],current:true,report});
  expect(view).toMatchObject({skillId:controlId,mainLifecycle:{controlId,formIndex:1}});
  expect(view.name).not.toContain('强化');
  expect(view.timelineName).not.toContain('强化');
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

// These small fixtures match the frozen core contract. The mechanics suite
// replays the same 3217420 edges and validates the source damage separately.
function handoffGuide({actorId='actor-101010',actionId='lead',next,stop=4620,safe=null,earliest=null,
  status=safe==null?'unknown':'verified',reasons=[],anchorMs=null}){
  const input={actorId,gesture:Number.isInteger(next.inputType)?'tap':'command',...next};
  const point=(inputAtMs,route)=>inputAtMs==null?null:{inputAtMs,effectiveAtMs:inputAtMs,evidence:'replayed',route};
  const route=Number.isInteger(next.inputType)?'stop':next.inputType;
  return {sourceSnapshotId:'cn-pc-3217420-planning',prefixKey:'axis',actorId,actionId,anchorMs,next:input,
    nextActionKey:cnHandoffNextActionKey(input),naturalStopMs:stop,earliest:point(earliest,route),
    safe:point(safe,route),sustained:null,status,reasons};
}

it('places the Xiao Yu E to R click at the verified 1480ms point for the current prefix only',()=>{
  const actions=[{id:'lead',type:'skill',actorCharacterId:101010,skillId:10101012,startMs:0}];
  const projectedActions=[{...actions[0],durationMs:4620}];
  const guide=handoffGuide({next:{inputType:4,skillId:10101013},earliest:20,safe:1480});
  const options={actions,projectedActions,skillId:10101013,report:{handoffGuides:[guide]},prefixKey:'axis'};
  expect(suggestCnPlanningAppendStart(options)).toBe(1480);
  expect(resolveCnPlanningAppendSuggestion(options)).toMatchObject({startMs:1480,source:'safe',status:'verified'});
  expect(suggestCnPlanningAppendStart({...options,startMs:1417})).toBe(1417);
  expect(suggestCnPlanningAppendStart({...options,prefixKey:'old'})).toBe(4640);
  expect(resolveCnPlanningAppendSuggestion({...options,prefixKey:undefined})).toMatchObject({
    startMs:4640,source:'fallback',status:'unknown',guide:null,
  });
  expect(suggestCnPlanningAppendStart({...options,prefixKey:undefined,
    handoffGuides:[guide,{...guide,prefixKey:'old'}]})).toBe(4640);
  expect(suggestCnPlanningAppendStart({...options,skillId:10101010,
    handoffQuery:{actorId:guide.actorId,actionId:guide.actionId,next:guide.next}})).toBe(4640);
  expect(suggestCnPlanningAppendStart({...options,actions:[]})).toBe(0);
  expect(suggestCnPlanningAppendStart({...options,skillId:10101010})).toBe(4640);
});

it('disambiguates Anise A1 to E from A1 to A2 and keeps distinct query anchors',()=>{
  const actorId='actor-112002',actions=[{id:'lead',type:'skill',actorId,skillId:11200201,startMs:0}];
  const e=handoffGuide({actorId,next:{inputType:3,skillId:11200212},stop:4100,earliest:20,safe:120});
  const normal=handoffGuide({actorId,next:{inputType:1,skillId:11200201},stop:4100,earliest:200,safe:200});
  const anchored=handoffGuide({actorId,next:e.next,stop:4100,earliest:160,safe:160,anchorMs:160});
  const options={actions,handoffGuides:[anchored,normal,e],actorId,prefixKey:'axis'};
  expect(suggestCnPlanningAppendStart({...options,skillId:11200212})).toBe(120);
  expect(suggestCnPlanningAppendStart({...options,skillId:11200201})).toBe(200);
  expect(suggestCnPlanningAppendStart({...options,handoffQuery:{actorId,actionId:'lead',next:e.next,anchorMs:160}})).toBe(160);
});

it('accepts the actual switch recovery tick and does not wait for the previous actor’s on-field tail',()=>{
  const actorId='actor-112002',actions=[
    {id:'lead',type:'skill',actorCharacterId:101010,startMs:0},
    {id:'swap',type:'switch',actorCharacterId:101010,targetCharacterId:112002,startMs:1000},
  ];
  const guide=handoffGuide({actorId,actionId:null,next:{inputType:'switch',targetActorId:'actor-107002'},
    stop:null,earliest:1400,anchorMs:1380});
  const options={actions,actorId,targetCharacterId:107002,anchorMs:1380,prefixKey:'axis',projectedActions:[{...actions[0],durationMs:4620}],
    report:{handoffGuides:[guide],playerSwitchState:{journal:[{operation:'state-cooldown-recovered',timeMs:1400}]}},
  };
  expect(resolveCnPlanningSwitchSuggestion(options)).toMatchObject({startMs:1400,source:'admission',status:'unknown'});
  expect(resolveCnPlanningSwitchSuggestion({...options,startMs:1380})).toMatchObject({startMs:1380,source:'explicit'});
  expect(suggestCnPlanningSwitchStart({...options,startMs:1380})).toBe(1420);
  expect(resolveCnPlanningSwitchSuggestion({...options,report:{handoffGuides:[
    {...guide,earliest:null,status:'blocked',reasons:['switch-target-unavailable']},
  ]}})).toMatchObject({startMs:null,status:'blocked',reasons:['switch-target-unavailable']});
  const leaveTail=handoffGuide({actorId:'actor-101010',next:{inputType:'switch',targetActorId:'actor-112002'},stop:4620,safe:1000});
  expect(suggestCnPlanningSwitchStart({actions:[actions[0]],targetCharacterId:112002,
    projectedActions:options.projectedActions,prefixKey:'axis',handoffGuides:[{...leaveTail,tailContinues:true}]})).toBe(1000);
});

it('uses parallel Q only for the deployed instance and ignores its resource readiness',()=>{
  const actorId='actor-101010',petInstanceId='pet:actor-101010:500005';
  const actions=[{id:'lead',type:'skill',actorId,skillId:10101012,startMs:1280}];
  const ready=handoffGuide({next:{inputType:'pet',petInstanceId},safe:1280,earliest:1280});
  const options={actions,actorId,petInstanceId,type:'kiboEvent',actionKind:'pet-command',prefixKey:'axis',handoffGuides:[ready]};
  expect(resolveCnPlanningAppendSuggestion(options)).toMatchObject({startMs:1280,source:'safe',status:'verified'});
  expect(suggestCnPlanningAppendStart({...options,petInstanceId:'pet:actor-101010:600000'})).toBe(1300);
  expect(suggestCnPlanningAppendStart({...options,actionKind:'pet-summon'})).toBe(1300);
  const blocked={...ready,safe:null,earliest:null,status:'blocked',reasons:['pet-instance-unavailable']};
  expect(resolveCnPlanningAppendSuggestion({...options,handoffGuides:[blocked]})).toMatchObject({
    startMs:null,source:'fallback',status:'blocked',reasons:['pet-instance-unavailable'],
  });
  expect(resolveCnPlanningAppendSuggestion({...options,handoffGuides:[blocked],cooldownReadiness:[
    {petInstanceId:'pet:actor-101010:600000',nextReadyAtMs:8000},{petInstanceId,nextReadyAtMs:2761},
  ]})).toMatchObject({startMs:null,status:'blocked'});

  expect(resolveCnPlanningAppendSuggestion({actions,prefixKey:'axis',handoffGuides:[blocked],
    handoffQuery:{actorId,actionId:'lead',next:ready.next},cooldownReadiness:[{petInstanceId,nextReadyAtMs:2800}],
  })).toMatchObject({startMs:null,status:'blocked'});
  const signatureUnobserved={...ready,safe:null,earliest:{...ready.earliest,effectiveAtMs:null},status:'unknown'};
  expect(resolveCnPlanningAppendSuggestion({...options,handoffGuides:[signatureUnobserved]})).toMatchObject({
    startMs:4620,source:'natural-stop',status:'unknown',
  });
});

it('uses Ruby heavy’s known natural stop when 0/0 damage evidence stays unknown',()=>{
  const actorId='actor-103002',actions=[{id:'lead',type:'skill',actorId,skillId:10300210,startMs:0}];
  const guide=handoffGuide({actorId,next:{inputType:4,skillId:10300213},stop:3500,earliest:20,reasons:['no-comparable-source-damage']});
  expect(resolveCnPlanningAppendSuggestion({actions,actorId,skillId:10300213,prefixKey:'axis',handoffGuides:[guide]})).toMatchObject({
    startMs:3500,source:'natural-stop',status:'unknown',reasons:['no-comparable-source-damage'],
  });
});

it('merges coincident or close ruler markers without dropping input times, and snaps to the nearest replayed input',()=>{
  const guide=handoffGuide({next:{inputType:4,skillId:10101013},earliest:100,safe:140});
  const sustained={...guide.earliest,evidence:'static',gesture:'buffer'};
  const staticHints=Object.freeze([{startFrame:2,inputTypes:[4]},{startFrame:3,inputTypes:[1]}]);
  const ruler=projectCnHandoffRuler({guide:{...guide,sustained},staticHints,timeToPx:ms=>ms/5});
  expect(ruler.markers).toHaveLength(1);
  expect(ruler.markers[0]).toMatchObject({xPx:28,inputAtMs:140,labels:['最早可断','预输入','不丢伤最佳衔接'],
    points:[{inputAtMs:100,deltaMs:-40},{inputAtMs:100,deltaMs:-40},{inputAtMs:140,deltaMs:0}]});
  expect(ruler.frameHints).toEqual([{startFrame:2,inputTypes:[4]}]);
  expect(snapCnHandoffRuler(ruler,21)).toMatchObject({kind:'earliest',inputAtMs:100});
  expect(snapCnHandoffRuler(ruler,24)).toMatchObject({kind:'safe',inputAtMs:140});
  expect(snapCnHandoffRuler(ruler,34)).toMatchObject({kind:'safe',inputAtMs:140});
  expect(snapCnHandoffRuler(ruler,34.1)).toBeNull();
  expect(snapCnHandoffRuler(ruler,24,{disabled:true})).toBeNull();
  expect(projectCnHandoffRuler({guide,timeToPx:ms=>ms*0.3}).markers).toHaveLength(2);

  const compactClock=projectCnHandoffRuler({guide,timeToPx:()=>10});
  expect(compactClock.markers[0].points.map(point=>point.inputAtMs)).toEqual([100,140]);
  expect(snapCnHandoffRuler(compactClock,10).kind).toBe('safe');
});

it.each([['repeat','连按'],['buffer','预输入'],['hold','按住']])('labels source-backed %s and leaves static frames unsnappable', (gesture,label)=>{
  const guide=handoffGuide({next:{inputType:4,skillId:10101013},earliest:100,safe:140,status:'candidate'});
  guide.earliest.evidence='observed';
  const ruler=projectCnHandoffRuler({guide:{...guide,sustained:{gesture,inputAtMs:40,evidence:'static'}},timeToPx:ms=>ms});
  expect(ruler.points.map(point=>point.label)).toEqual([label,'最早可断']);
  expect(snapCnHandoffRuler(ruler,40)).toBeNull();
  expect(snapCnHandoffRuler(ruler,100)).toBeNull();
  const staticOnly=projectCnHandoffRuler({staticHints:[{startFrame:4,holdAttackFrames:6}],timeToPx:ms=>ms});
  expect(staticOnly.markers).toEqual([]);
  expect(staticOnly.frameHints).toHaveLength(1);
});

it('keeps legacy switch cooldown and exit checks on ordinary 3217420 Worker reports with empty guides',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning=drafts.createCurrentCnPlanning(),catalog=drafts.resolveCnPlanningSource(planning).catalog;
    expect(catalog.sourceSnapshotId).toBe('cn-pc-3217420-planning');
    const runtime=createCnPlanningWorkerRuntime();
    const run=(actions,resultMode='timeline')=>runtime({kind:'cn-planning',resultMode,bossScope:true,options:{
      planning,teamSlots:[101010,112002,107002].map(characterId=>({characterId})),observationMs:12000,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions,
    }});
    const swap=(id,actorCharacterId,targetCharacterId,startMs)=>
      drafts.createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
    const first=swap('first',101010,112002,1000);
    const actions=[first];
    const preview=await run(actions);
    expect(preview).toMatchObject({ok:true,report:{handoffGuides:[]}});
    const projectedActions=projectCnPlanningTimeline({planning,actions,report:preview.report,current:true});
    const provisional=suggestCnPlanningAppendStart({actions,projectedActions});
    expect(provisional).toBe(1020);
    expect(await run([...actions,swap('second',112002,107002,provisional)]))
      .toMatchObject({ok:false,error:expect.stringContaining('native-switch-state-cooldown')});
    const startMs=suggestCnPlanningSwitchStart({actions,projectedActions,report:preview.report,targetCharacterId:107002,startMs:provisional});
    expect(startMs).toBe(1420);
    expect(await run([...actions,swap('second',112002,107002,startMs)])).toMatchObject({ok:true});

    const e=drafts.createCnPlanningActionDraft({catalog,id:'E',characterId:101010,skillId:10101012,startMs:0});
    const swapDuringSkill=[e,first];
    const full=await run(swapDuringSkill,'full');
    expect(full).toMatchObject({ok:true,report:{handoffGuides:[]}});
    const exit=full.report.playerSwitchExits.exits.find(row=>row.actorId==='actor-101010');
    expect(exit.leftAtMs).toBeGreaterThan(startMs);
    expect(await run([...swapDuringSkill,swap('return',112002,101010,startMs)])).toMatchObject({ok:false});
    const returnAt=suggestCnPlanningSwitchStart({actions:swapDuringSkill,report:full.report,targetCharacterId:101010,startMs});
    expect(returnAt).toBe(exit.leftAtMs+20);
    expect(await run([...swapDuringSkill,swap('return',112002,101010,returnAt)])).toMatchObject({ok:true});
  }finally{
    vi.unstubAllEnvs();
  }
});

it('resolves 0ms static click-append without shifting the two-action point for cooldown',()=>{
  const xiaoyuE=[{id:'xy-e',type:'skill',actorCharacterId:101010,skillId:10101012,startMs:0}];
  const xyR=resolveCnPlanningAppendSuggestion({
    actions:xiaoyuE,actorId:'actor-101010',skillId:10101013,actionKind:'ultimate',
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
    // Idle-recovered snapshot at 4640ms for never-cast R must NOT push R from 1480ms to 4640ms
    cooldownReadiness:[{
      actorId:'actor-101010',inputSkillId:10101013,skillId:10101013,slot:4,
      ready:true,initialReference:'idle-recovered',remainingRawQ16:'0',mode:'default',fromMs:4640,nextReadyAtMs:4640,
    }],
  });
  expect(xyR).toMatchObject({startMs:1480,source:'safe',status:'verified',guide:{source:'static-catalog'}});

  const aniseA1=[{id:'an-a1',type:'skill',actorCharacterId:112002,skillId:11200201,startMs:0}];
  expect(resolveCnPlanningAppendSuggestion({
    actions:aniseA1,actorId:'actor-112002',skillId:11200212,actionKind:'star-skill',
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
  })).toMatchObject({startMs:120,source:'safe',status:'verified'});
  expect(resolveCnPlanningAppendSuggestion({
    actions:aniseA1,actorId:'actor-112002',skillId:11200201,actionKind:'normal-attack',
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
  })).toMatchObject({startMs:200,source:'safe',status:'verified'});

  // The measured switch partner gets the SwapCancel point.
  expect(resolveCnPlanningSwitchSuggestion({
    actions:xiaoyuE,actorId:'actor-101010',targetCharacterId:199001,
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
  })).toMatchObject({startMs:20,source:'safe',status:'verified',guide:{stopsPredecessor:false}});
  expect(resolveCnPlanningSwitchSuggestion({
    actions:xiaoyuE,actorId:'actor-101010',targetCharacterId:101003,
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
  })).toMatchObject({startMs:4620,source:'natural-stop',status:'candidate',
    guide:{safe:null,reasons:expect.arrayContaining(['static-handoff-switch-target-unmeasured'])}});

  // The previous cast does not shift the relation between A1 and E.
  const aniseCooldown=resolveCnPlanningAppendSuggestion({
    actions:[
      {id:'an-e0',type:'skill',actorCharacterId:112002,skillId:11200212,startMs:0},
      {id:'an-a1',type:'skill',actorCharacterId:112002,skillId:11200201,startMs:22000,
        mainLifecycle:{controlId:11200201,formIndex:0,startedAtMs:22000}},
    ],
    actorId:'actor-112002',skillId:11200212,actionKind:'star-skill',
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,
    cooldownReadiness:[{
      actorId:'actor-112002',inputSkillId:11200212,skillId:11200212,slot:3,
      ready:true,initialReference:'idle-recovered',remainingRawQ16:'0',mode:'default',fromMs:26120,nextReadyAtMs:26120,
    }],
  });
  expect(aniseCooldown).toMatchObject({startMs:22120,source:'safe',status:'verified'});

  const ruby={
    actions:[{id:'rb-h',type:'skill',actorCharacterId:103002,skillId:10300210,startMs:0}],
    actorId:'actor-103002',skillId:10300213,actionKind:'ultimate',
    sourceSnapshotId:'cn-pc-3217420-planning',staticHandoffCatalog:true,observationMs:30000,baseline:{initialEnergy:100},
  };
  expect(resolveCnPlanningAppendSuggestion(ruby)).toMatchObject({
    startMs:540,source:'effect-safe',status:'unknown',
    guide:{safe:null,effectSafe:{inputAtMs:540},preservedEffects:{status:'preserved'}},
  });
  expect(resolveCnPlanningAppendSuggestion({...ruby,baseline:{...ruby.baseline,grade:6}}))
    .toMatchObject({startMs:3500,source:'natural-stop',status:'unknown',guide:{safe:null,effectSafe:null}});

  // Static guide ruler exposes all 3 markers and allows snapping to safe & earliest
  const guide=resolveCnStaticHandoffGuide({
    actions:xiaoyuE,actorId:'actor-101010',skillId:10101013,actionKind:'ultimate',
    sourceSnapshotId:'cn-pc-3217420-planning',observationMs:30000,
  });
  const ruler=projectCnHandoffRuler({guide,timeToPx:ms=>ms/10});
  expect(ruler.points.map(p=>p.kind)).toEqual(['earliest','sustained','safe']);
  expect(snapCnHandoffRuler(ruler,148)).toMatchObject({kind:'safe',inputAtMs:1480});
});

it.each([[103002,10300210,540],[199008,19900812,920]])(
  'keeps the witnessed %i effect snap for R regardless of current SP',(characterId,skillId,safeMs)=>{
    const actorId=`actor-${characterId}`;
    const root={id:'lead',type:'skill',actorCharacterId:characterId,skillId,startMs:0};
    const r={id:'prior-r',type:'skill',actorCharacterId:characterId,skillId:characterId*100+13,startMs:0};
    const options={actions:[root],actorId,skillId:r.skillId,actionKind:'ultimate',staticHandoffCatalog:true,observationMs:30000};
    const full={...options,baseline:{initialEnergy:100}};
    const witnessed=resolveCnPlanningAppendSuggestion(full);
    expect(witnessed).toMatchObject({source:'effect-safe',startMs:safeMs,guide:{safe:null,
      effectSafe:{inputAtMs:safeMs},preservedEffects:{status:'preserved'}}});
    for(const unsupported of [options,{...full,baseline:{initialEnergy:0}},
      {...full,baselinesByCharacter:{[characterId]:{initialEnergy:0}}},
      {...full,current:false,report:{identity:{sourceSnapshotId:'cn-pc-3217420-planning'}}}]){
      const suggestion=resolveCnPlanningAppendSuggestion(unsupported);
      expect(suggestion).toMatchObject({source:'effect-safe',guide:{effectSafe:{inputAtMs:(unsupported.actions.at(-1).startMs??0)+safeMs}}});
      const ruler=projectCnHandoffRuler({guide:suggestion.guide,timeToPx:ms=>ms/20});
      expect(ruler.points.some(point=>point.kind==='effectSafe'&&point.snapEligible)).toBe(true);
    }
  });

it('uses the same settled opening witness for Han Youyou 43/0 cutoff and snapping',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning=drafts.createCurrentCnPlanning(),characterId=101003,actorId='actor-101003';
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade:6,nativePanel:1,characterLevel:100};
    const e=drafts.createCnPlanningActionDraft({id:'e',characterId,skillId:10100312,startMs:0});
    const options={planning,actions:[e],teamSlots:[{characterId}],observationMs:30000,baseline};
    const runtime=createCnPlanningWorkerRuntime();
    const observe=options=>runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
    const full=await observe(options);
    expect(full).toMatchObject({ok:true,report:{mainSkillLifecycles:expect.arrayContaining([
      expect.objectContaining({actionId:'e',controlId:10100343,formIndex:0,stoppedAtMs:3000}),
    ])}});
    const settled={...options,report:full.report,current:true};
    const next={actorId,skillId:10100313,actionKind:'ultimate'};
    expect(resolveCnStaticHandoffGuide({...settled,...next})).toMatchObject({status:'verified',safe:{inputAtMs:880}});
    expect(projectCnPlanningTimeline(settled)[0]).toMatchObject({durationMs:3000,
      displayDurationMs:880,optimalDisplayCutoffMs:880});
    for(const mismatched of [{...settled,current:false},{...settled,baseline:{...baseline,grade:5}},
      {...settled,contextKey:'edited',reportContextKey:'old'},
      {...settled,actions:[{...e,startMs:4000}]}]){
      expect(projectCnPlanningTimeline(mismatched)[0].optimalDisplayCutoffMs).toBeUndefined();
      expect(resolveCnStaticHandoffGuide({...mismatched,...next})?.safe).toBeNull();
    }
    const a=drafts.createCnPlanningActionDraft({id:'a',characterId,skillId:10100301,startMs:0,normalInputMode:'tap'});
    const nonOpening={...options,actions:[a,{...e,startMs:5000}]};
    const later=await observe(nonOpening);
    expect(later).toMatchObject({ok:true,report:{mainSkillLifecycles:expect.arrayContaining([
      expect.objectContaining({actionId:'e',controlId:10100343,formIndex:0}),
    ])}});
    const settledLater={...nonOpening,report:later.report,current:true};
    expect(projectCnPlanningTimeline(settledLater).find(action=>action.id==='e').optimalDisplayCutoffMs).toBeUndefined();
    expect(resolveCnStaticHandoffGuide({...settledLater,...next})).toMatchObject({status:'candidate',safe:null});
  }finally{vi.unstubAllEnvs();}
});

it('retains Lulu two-action points independently of the charge pool',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning=drafts.createCurrentCnPlanning(),characterId=108002,actorId='actor-108002';
    const input=(id,skillId,startMs)=>drafts.createCnPlanningActionDraft({id,characterId,skillId,startMs});
    const heavy={...input('h',10800210,0),chargeDurationMs:120};
    const runtime=createCnPlanningWorkerRuntime();
    const observe=async(actions,grade)=>{
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade,...(grade>0?{nativePanel:1,characterLevel:100}:{})};
      const options={planning,actions,teamSlots:[{characterId}],observationMs:30000,baseline};
      const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
      expect(full).toMatchObject({ok:true});
      return {...options,report:full.report,current:true,actorId,skillId:10800212,actionKind:'star-skill'};
    };
    for(const [actions,grade,expected] of [[[heavy],0,700],[[{...heavy,chargeDurationMs:2000}],0,2400],
      [[input('r',10800213,0),{...input('a',10800201,6500),normalInputMode:'tap'}],6,6680]]){
      const options=await observe(actions,grade),{report}=options;
      const row=report.cooldownReadiness.find(row=>row.inputSkillId===10800212);
      expect(row).toMatchObject({mode:'charge',count:2,maximum:2,remainingRawQ16:'0'});
      expect(resolveCnStaticHandoffGuide(options)).toMatchObject({status:'verified',safe:{inputAtMs:expected}});
      for(const [reason,conflicting] of [['different period',{cooldownMs:22000}],
        ['slot reassignment',{report:{...report,effects:{...report.effects,skillIndices:[{actorId,slot:3,applied:true}]}}}],
        ['cooldown modification',{report:{...report,effects:{...report.effects,cooldownModifications:[{actorId,skillId:10800212}]}}}]]){
        expect(resolveCnStaticHandoffGuide({...options,...conflicting}),reason)
          .toMatchObject({status:'verified',safe:{inputAtMs:expected}});
      }
    }
    const spent=await observe([input('e',10800212,0),{...heavy,startMs:1660}],0);
    expect(spent.report.cooldownReadiness.find(row=>row.inputSkillId===10800212)).toMatchObject({mode:'charge',count:1});
    const guide=resolveCnStaticHandoffGuide(spent);
    expect(resolveCnStaticHandoffGuide({...spent,cooldownReadiness:[]})).toEqual(guide);
  }finally{vi.unstubAllEnvs();}
});

it('projects measured forms and releases in draft and full reports without mixing charge durations',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning=drafts.createCurrentCnPlanning(),runtime=createCnPlanningWorkerRuntime();
    for(const [characterId,inputs,tail,hold,natural] of [
      [101008,[[12,0],[10,1920]],[43,0],520,4760],
      [108003,[[10,0,600]],[41,0],600,2260],
      [108005,[[10,0,20]],[10,1],20,3400],
      [112001,[[12,0],[10,1460]],[41,1],1020,5880],
      [112001,[[13,0],[10,4760]],[41,3],1880,6620],
      [199003,[[10,0,1200]],[42,0],1200,4140],
    ]){
      const actions=inputs.map(([slot,startMs,chargeDurationMs],i)=>drafts.createCnPlanningActionDraft({
        id:`input-${i}`,characterId,skillId:characterId*100+slot,startMs,chargeDurationMs,
      }));
      const options={planning,actions,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
        teamSlots:[{characterId}],observationMs:30000};
      const root=actions.at(-1),proof={tailControlId:characterId*100+tail[0],tailFormIndex:tail[1]};
      expect(projectCnPlanningTimeline(options).find(row=>row.id===root.id)).toMatchObject({
        compoundHandoff:proof,effectiveHoldDurationMs:hold,effectiveHoldEvidence:{source:'static-verified-release'},
        optimalDisplayNaturalDurationMs:natural,
      });
      const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
      expect(full.ok,full.error).toBe(true);
      const block=projectCnPlanningTimeline({...options,report:full.report,current:true}).find(row=>row.id===root.id);
      expect(block).toMatchObject({compoundHandoff:proof,durationMs:natural,effectiveHoldDurationMs:hold,
        effectiveHoldEvidence:{inputActionId:root.id,inputStartMs:root.startMs,source:'source-release'}});
      if(characterId===108005)expect(block.displayDurationMs).toBe(natural);
      if(characterId===101008||characterId===112001)expect(block.displayDurationMs).toBeLessThan(natural);
      if(characterId===112001)expect(block.name).toContain('重击 · 蓄力');
      const unseen={...options,actions:[...actions.slice(0,-1),{...root,chargeDurationMs:hold+20}]};
      expect(projectCnPlanningTimeline(unseen).find(row=>row.id===root.id)).toMatchObject({effectiveHoldDurationMs:null});
    }
  }finally{vi.unstubAllEnvs();}
});

it('reprojects an edited charge from the authored hold rather than the retained execution group',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{createCnPlanningWorkerRuntime},drafts,{CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning=drafts.createCurrentCnPlanning(),runtime=createCnPlanningWorkerRuntime();
    for(const [characterId,grade,automaticWidth,physicalHold,shortWidth,controlId,formIndex,variantName,customWidth] of [
      [108003,0,1180,1120,140,10800310,1,null,620],
      [199003,0,3120,1280,1040,19900341,0,null,1520],
      [109002,1,3860,1560,340,10900241,0,'重击 · 突刺',null],
    ]){
      const make=(id,slot,startMs)=>drafts.createCnPlanningActionDraft({id,characterId,skillId:characterId*100+slot,startMs});
      const heavy=make('h',10,grade?1800:0);
      const prefix=grade?[make('e',12,0)]:[];
      const withHold=chargeDurationMs=>[...prefix,{...heavy,chargeDurationMs}];
      const automatic=withHold(null),short=withHold(120);
      const options={planning,baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade,nativePanel:1,characterLevel:50},
        teamSlots:[{characterId}],observationMs:30000};
      const run=actions=>runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions}});
      const projected=(actions,report,current)=>projectCnPlanningTimeline({...options,actions,report,current});
      const block=(actions,report,current)=>projected(actions,report,current).find(row=>row.id==='h');
      const autoFull=await run(automatic),shortFull=await run(short);
      expect(autoFull.ok,autoFull.error).toBe(true);
      expect(shortFull.ok,shortFull.error).toBe(true);
      const autoView=block(automatic,autoFull.report,true);
      expect(autoView).toMatchObject({displayDurationMs:automaticWidth,effectiveHoldDurationMs:physicalHold});
      const shortShape={displayDurationMs:shortWidth,optimalDisplayCutoffMs:shortWidth,effectiveHoldDurationMs:120,
        compoundHandoff:{tailControlId:controlId,tailFormIndex:formIndex},...(variantName?{display:{variantName}}:{})};
      expect(block(short,shortFull.report,true)).toMatchObject(shortShape);
      expect(block(short,null,false)).toMatchObject(shortShape);
      for(const current of [false,true])expect(block(short,autoFull.report,current)).toMatchObject({...shortShape,
        durationMs:0,sourceDurationMs:null,mainLifecycle:null,timing:{status:'pending'},completion:{status:'unverified'},
        effectiveHoldEvidence:{source:'static-verified-release'}});
      const retained=projected(short,autoFull.report,false);
      expect(projectCnPlanningDragDisplay(retained).find(row=>row.id==='h')).toMatchObject({displayDurationMs:shortWidth});
      if(prefix.length)expect(retained.find(row=>row.id==='e')).toMatchObject({timing:{status:'stale'},
        sourceDurationMs:projected(automatic,autoFull.report,true).find(row=>row.id==='e').sourceDurationMs,
        mainLifecycle:{controlId:10900212}});

      expect(block(automatic,autoFull.report,false)).toMatchObject({displayDurationMs:automaticWidth,timing:{status:'stale'}});
      expect(block(automatic,shortFull.report,false)).toMatchObject({displayDurationMs:automaticWidth,
        effectiveHoldDurationMs:physicalHold,mainLifecycle:null,timing:{status:'pending'}});
      expect(block(short,autoFull.report,false)).toMatchObject(shortShape);
      for(const hold of [160,physicalHold]){
        const uncertain=projected(withHold(hold),autoFull.report,false);
        expect(uncertain.find(row=>row.id==='h')).toMatchObject({sourceDurationMs:null,mainLifecycle:null,
          optimalDisplayCutoffMs:null,handoffVerification:'unverified-derived-handoff',effectiveHoldDurationMs:null,
          timing:{status:'pending'}});
        expect(projectCnPlanningDragDisplay(uncertain).find(row=>row.id==='h').displayDurationMs).toBeGreaterThan(0);
      }
      if(customWidth!=null){
        const custom=withHold(600),fresh=await run(custom);
        expect(fresh.ok,fresh.error).toBe(true);
        expect(block(custom,fresh.report,true)).toMatchObject({displayDurationMs:customWidth,effectiveHoldDurationMs:600});
        expect(block(custom,shortFull.report,false)).toMatchObject({displayDurationMs:customWidth,effectiveHoldDurationMs:600,
          mainLifecycle:null,timing:{status:'pending'}});
      }
    }
  }finally{vi.unstubAllEnvs();}
});

it('cuts A5 special heavy and snaps E to the verified point at grades 0, 1, and 6', async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  try {
    const [{createCnPlanningWorkerRuntime}, drafts, {CN_PLANNING_REFERENCE_BASELINE}] = await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'), import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const planning = drafts.createCurrentCnPlanning(), actorId = 'actor-101010';
    const draft = (skillId, id, startMs) => drafts.createCnPlanningActionDraft({
      id, characterId:101010, skillId, startMs, ...(skillId === 10101001 ? {normalInputMode:'tap'} : {}),
    });
    const actions = [0,360,980,1780,2300].map((timeMs, index) => draft(10101001, 'a'+index, timeMs));
    actions.push(draft(10101010, 'h', 3160));
    for (const grade of [0,1,6]) {
      const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy:100, grade,
        ...(grade ? {nativePanel:1,characterLevel:100} : {}) };
      const runtime = createCnPlanningWorkerRuntime();
      const run = actions => runtime({kind:'cn-planning',bossScope:true,resultMode:'timeline',
        options:{planning,actions,baseline,observationMs:30000,teamSlots:[{characterId:101010}]}});
      const before = await run(actions);
      expect(before.ok, before.error).toBe(true);
      const report = before.report;
      const heavy = projectCnPlanningTimeline({planning,actions,report,current:true}).find(action => action.id === 'h');
      expect(heavy).toMatchObject({mainLifecycle:{controlId:10101042,formIndex:0},sourceDurationMs:4660});
      expect(heavy.optimalDisplayCutoffMs).toBeGreaterThan(0);
      expect(heavy.displayDurationMs).toBe(heavy.optimalDisplayCutoffMs);
      expect(heavy.displayDurationMs).toBeLessThan(4660);
      const guide = resolveCnStaticHandoffGuide({
        actions,report,baseline,actorId,skillId:10101012,actionKind:'star-skill',observationMs:30000,
      });
      expect(guide).toMatchObject({status:'verified',controlId:10101042,formIndex:0});
      const timeToPx = ms => ms / 20;
      const ruler = projectCnHandoffRuler({guide,timeToPx});
      const safeMs = guide.safe.inputAtMs;
      expect(snapCnHandoffRuler(ruler,timeToPx(safeMs)+1)).toMatchObject({
        inputAtMs:safeMs,kind:'safe',label:'不丢伤最佳衔接',
      });
      const after = await run([...actions,draft(10101012,'e',safeMs)]);
      expect(after.ok, after.error).toBe(true);
      expect(after.report.actionCompletions.find(row => row.actionId === 'h'))
        .toMatchObject({status:'complete-follow-through',confirmedMissingCount:0,expectedHitCount:9,observedHitCount:9});
    }
  } finally {
    vi.unstubAllEnvs();
  }
}, 60000);

it('truncates public-beta hero action bars to optimal cutoff from pending through settled while honoring SwapCancel, early interrupt, normal combo, unknown, and replay guards',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [drafts,timeline]=await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningTimeline'),
    ]);
    const planning=drafts.createCurrentCnPlanning();
    const catalog=drafts.resolveCnPlanningSource(planning).catalog;

    // 1) Pending Xiaoyu E (before Worker reply) already shows 1480ms displayDurationMs while durationMs remains 0
    const xyE=drafts.createCnPlanningActionDraft({catalog,id:'xy-e',characterId:101010,skillId:10101012,startMs:0});
    const [pendingE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE]});
    expect(pendingE).toMatchObject({durationMs:0,displayDurationMs:1480,optimalDisplayCutoffMs:1480,optimalDisplayNaturalDurationMs:4620});

    // 2) Settled standalone Xiaoyu E (4620ms) displays 1480ms while keeping core durationMs = 4620
    const settledReport={
      actions:[{id:'xy-e',skillId:10101012,startMs:0,endMs:4620}],
      mainSkillLifecycles:[{actionId:'xy-e',controlId:10101012,stoppedAtMs:4620,formIndex:0,termination:'configured-frame-count'}],
    };
    const [settledE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE],report:settledReport,current:true});
    expect(settledE).toMatchObject({durationMs:4620,displayDurationMs:1480,optimalDisplayCutoffMs:1480,optimalDisplayNaturalDurationMs:4620});

    // 3) Xiaoyu E @ 0ms + SwapCancel Switch @ 20ms (stopsPredecessor: false) MUST stay 1480ms, NOT shrink to 20ms!
    const swap20=drafts.createCnPlanningSwitchDraft({catalog,id:'sw-20',actorCharacterId:101010,targetCharacterId:101003,startMs:20});
    const swapReport={
      actions:[{id:'xy-e',skillId:10101012,startMs:0,endMs:1800}],
      mainSkillLifecycles:[{actionId:'xy-e',controlId:10101012,stoppedAtMs:1800,formIndex:0,termination:'source-player-switch-stop'}],
      teamSwitches:{requests:[{id:'sw-20',timeMs:20,sourceActorId:'actor-101010',targetActorId:'actor-101003'}],releases:[]},
    };
    const [pendingSwapE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE,swap20]});
    expect(pendingSwapE.displayDurationMs).toBe(1480);
    const [settledSwapE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE,swap20],report:swapReport,current:true});
    expect(settledSwapE).toMatchObject({durationMs:1800,displayDurationMs:1480,optimalDisplayCutoffMs:1480});

    // 4) Early interrupt Xiaoyu E @ 0ms -> R @ 800ms truncates to actual 800ms
    const xyR800=drafts.createCnPlanningActionDraft({catalog,id:'xy-r',characterId:101010,skillId:10101013,startMs:800});
    const earlyReport={
      actions:[{id:'xy-e',skillId:10101012,startMs:0,endMs:800},{id:'xy-r',skillId:10101013,startMs:800,endMs:8600}],
      mainSkillLifecycles:[
        {actionId:'xy-e',controlId:10101012,stoppedAtMs:800,formIndex:0,termination:'source-skill-cancel'},
        {actionId:'xy-r',controlId:10101013,stoppedAtMs:8600,formIndex:0,termination:'configured-frame-count'},
      ],
    };
    const [earlyE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE,xyR800],report:earlyReport,current:true});
    expect(earlyE).toMatchObject({durationMs:800,displayDurationMs:800,optimalDisplayCutoffMs:1480});

    // 5) Anise normal combo A1 @ 0ms -> A2 @ 200ms keeps A1 seamless at 200ms, while standalone A1 cuts at 120ms
    const anA1=drafts.createCnPlanningActionDraft({catalog,id:'an-a1',characterId:112002,skillId:11200201,startMs:0});
    const anA2=drafts.createCnPlanningActionDraft({catalog,id:'an-a2',characterId:112002,skillId:11200201,startMs:200});
    const [standaloneA1]=timeline.projectCnPlanningTimeline({planning,actions:[anA1]});
    expect(standaloneA1.displayDurationMs).toBe(120);
    const comboReport={
      actions:[{id:'an-a1',skillId:11200201,startMs:0,endMs:200},{id:'an-a2',skillId:11200202,startMs:200,endMs:4140}],
      mainSkillLifecycles:[
        {actionId:'an-a1',controlId:11200201,stoppedAtMs:200,formIndex:0,termination:'source-normal-chain'},
        {actionId:'an-a2',controlId:11200202,stoppedAtMs:4140,formIndex:0,termination:'configured-frame-count'},
      ],
    };
    const [comboA1,comboA2]=timeline.projectCnPlanningTimeline({planning,actions:[anA1,anA2],report:comboReport,current:true});
    expect(comboA1).toMatchObject({durationMs:200,displayDurationMs:200,optimalDisplayCutoffMs:200});
    expect(comboA2).toMatchObject({durationMs:3940,displayDurationMs:320,optimalDisplayCutoffMs:320});

    // 6) Ruby heavy (bestCutoffDeltaMs === null) is NOT truncated; optimalDisplayCutoff:false (recovered replay) skips cutoff
    const rbH=drafts.createCnPlanningActionDraft({catalog,id:'rb-h',characterId:103002,skillId:10300210,startMs:0});
    const [rubyView]=timeline.projectCnPlanningTimeline({planning,actions:[rbH],report:{
      actions:[{id:'rb-h',skillId:10300210,startMs:0,endMs:3500}],
      mainSkillLifecycles:[{actionId:'rb-h',controlId:10300210,stoppedAtMs:3500,formIndex:0,termination:'configured-frame-count'}],
    },current:true});
    expect(rubyView).toMatchObject({durationMs:3500,displayDurationMs:3500,optimalDisplayCutoffMs:null});
    const [replayE]=timeline.projectCnPlanningTimeline({planning,actions:[xyE],report:settledReport,current:true,optimalDisplayCutoff:false});
    expect(replayE.displayDurationMs).toBeUndefined();
    expect(replayE.durationMs).toBe(4620);

    // 7) Presentation & warning use 奇波特技 / 奇波合击 with zero 奇波指挥
    expect(timeline.getCnPlanningActionPresentation(999001,0,{actionKind:'pet-command',name:'奇波指挥',standardName:'奇波指挥'},'cn-pc-3217420-planning'))
      .toMatchObject({name:'奇波特技',standardName:'奇波特技'});
    expect(timeline.getCnPlanningActionPresentation(999002,0,{actionKind:'joint-attack',name:'星结合击',standardName:'星结合击'},'cn-pc-3217420-planning'))
      .toMatchObject({name:'奇波合击',standardName:'奇波合击'});
  }finally{
    vi.unstubAllEnvs();
  }
});

it('adds the observed terminal offset to a compound action cutoff', async () => {
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try {
    const [drafts,timeline]=await Promise.all([import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningTimeline')]);
    const planning=drafts.createCurrentCnPlanning(), actorId='actor-101010';
    const action=drafts.createCnPlanningActionDraft({id:'source',characterId:101010,skillId:10101010,startMs:7320});
    const report={
      actions:[{id:action.id,actorId,skillId:10101010,startMs:7320},{id:'tail',actorId,skillId:10101010,startMs:8600}],
      mainSkillLifecycles:[
        {actionId:action.id,actorId,controlId:10101010,formIndex:0,stoppedAtMs:8600},
        {actionId:'tail',actorId,controlId:10101010,formIndex:2,stoppedAtMs:12980},
      ],
      triggeredSkillGroups:[{actionId:action.id,finalActionId:'tail',stoppedAtMs:12980,termination:'configured-frame-count'}],
      sourceHandoffContexts:[{actionId:'tail',predecessorControlId:10101013,predecessorFormIndex:0,inputGesture:'tap',grade:6}],
    };
    const project=report=>timeline.projectCnPlanningTimeline({planning,actions:[action],report,current:true})[0];
    expect(project(report)).toMatchObject({durationMs:5660,displayDurationMs:2280,optimalDisplayCutoffMs:2280});
    expect(project({...report,sourceHandoffContexts:[]})).toMatchObject({displayDurationMs:2280,optimalDisplayCutoffMs:2280});
    const unknown=report.mainSkillLifecycles.map(row=>row.actionId==='tail'?{...row,formIndex:99}:row);
    expect(project({...report,mainSkillLifecycles:unknown,sourceHandoffContexts:[]}))
      .toMatchObject({displayDurationMs:5660,optimalDisplayCutoffMs:null});
  } finally {
    vi.unstubAllEnvs();
  }
});

it('resolves Summer (109002) single-tap A5->A6 static form and 6360/7380ms handoff across grades 0/1/6 and never borrows stale proof on prefix or window changes', async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  try {
    const [drafts, timeline] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningTimeline'),
    ]);
    const planning = drafts.createCurrentCnPlanning();
    const sourceSnapshotId = 'cn-pc-3217420-planning';
    const hero = 109002;
    const actorId = 'actor-109002';
    const draft = (slot, startMs, id) =>
      drafts.createCnPlanningActionDraft({
        id,
        characterId: hero,
        skillId: hero * 100 + slot,
        startMs,
        normalInputMode: slot === 1 ? 'tap' : null,
      });

    for (const grade of [0, 1, 6]) {
      const a5Ms = grade === 0 ? 5200 : 6220;
      const a6Ms = a5Ms + 1160;
      const baseline = { grade, initialEnergy: 100 };
      const baselinesByCharacter = { [hero]: baseline };
      const baseActions = [draft(12, 0, 'e0'), draft(10, 1800, 'h0')];

      // 1) First single-tap normal after E->H lands on A5 with 10900204/0 and 660ms cutoff (not A1 200ms)
      const firstSuggest = timeline.resolveCnPlanningAppendSuggestion({
        actions: baseActions,
        actorId,
        skillId: 10900201,
        actionKind: 'normal-attack',
        baseline,
        baselinesByCharacter,
        observationMs: 30000,
        staticHandoffCatalog: true,
        sourceSnapshotId,
      });
      expect(firstSuggest).toMatchObject({ startMs: a5Ms, source: 'safe' });

      const withA5 = [...baseActions, draft(1, a5Ms, 'a5')];
      const projectedWithA5 = timeline.projectCnPlanningTimeline({
        planning,
        actions: withA5,
        baseline,
        baselinesByCharacter,
      });
      expect(projectedWithA5[2]).toMatchObject({
        id: 'a5',
        skillId: 10900204,
        provisionalDerived: true,
        displayDurationMs: 660,
        display: { variantName: '普攻 5段', stage: 5 },
      });

      // 2) Second single-tap normal resolves A5 -> A6 verified safe handoff (6360 / 7380ms)
      const secondGuide = timeline.resolveCnStaticHandoffGuide({
        actions: withA5,
        projectedActions: projectedWithA5,
        actorId,
        skillId: 10900201,
        actionKind: 'normal-attack',
        baseline,
        baselinesByCharacter,
        observationMs: 30000,
        sourceSnapshotId,
      });
      expect(secondGuide).toMatchObject({
        status: 'verified',
        actionId: 'a5',
        safe: { inputAtMs: a6Ms },
      });

      // Library drag presentation hints for both A5 and A6
      expect(
        timeline.resolveCnNextPresentationHint({
          actions: baseActions,
          targetStartMs: a5Ms,
          characterId: hero,
          skillId: 10900201,
          actionKind: 'normal-attack',
          baseline,
          baselinesByCharacter,
          sourceSnapshotId,
        }),
      ).toMatchObject({ skillId: 10900204, formIndex: 0, display: { variantName: '普攻 5段', stage: 5 } });
      expect(
        timeline.resolveCnNextPresentationHint({
          actions: withA5,
          targetStartMs: a6Ms,
          characterId: hero,
          skillId: 10900201,
          actionKind: 'normal-attack',
          baseline,
          baselinesByCharacter,
          sourceSnapshotId,
        }),
      ).toMatchObject({ skillId: 10900205, formIndex: 0, display: { variantName: '普攻 6段', stage: 6 } });

      // 3) Projected timeline with A5 + A6 shows A5 1160ms & A6 1080ms (10900205/0)
      const withA6 = [...withA5, draft(1, a6Ms, 'a6')];
      const projectedWithA6 = timeline.projectCnPlanningTimeline({
        planning,
        actions: withA6,
        baseline,
        baselinesByCharacter,
      });
      expect(projectedWithA6[2]).toMatchObject({ id: 'a5', skillId: 10900204, displayDurationMs: 1160 });
      expect(projectedWithA6[3]).toMatchObject({
        id: 'a6',
        skillId: 10900205,
        displayDurationMs: 1080,
        display: { variantName: '普攻 6段', stage: 6 },
      });
    }

    // 4) Stale-proof guards: changing prefix, raising grade out of window, or leaving normalWindow must NOT borrow A5/A6 proof
    const g0 = { grade: 0, initialEnergy: 100 };
    const g6 = { grade: 6, initialEnergy: 100 };
    // Raising grade 0 -> 6 with A at 5200ms (< 6220ms) invalidates A5 proof
    const raisedGradeView = timeline.projectCnPlanningTimeline({
      planning,
      actions: [draft(12, 0, 'e0'), draft(10, 1800, 'h0'), draft(1, 5200, 'a-early')],
      baseline: g6,
      baselinesByCharacter: { [hero]: g6 },
    });
    expect(raisedGradeView[2].provisionalDerived).toBeUndefined();
    expect(raisedGradeView[2].skillId).toBe(10900201);

    // Deleting E prefix turns H into bare heavy -> A@5200ms is NOT proved as A5
    const deletedEView = timeline.projectCnPlanningTimeline({
      planning,
      actions: [draft(10, 1800, 'h0'), draft(1, 5200, 'a-bare')],
      baseline: g0,
      baselinesByCharacter: { [hero]: g0 },
    });
    expect(deletedEView[1].provisionalDerived).toBeUndefined();
    expect(deletedEView[1].skillId).toBe(10900201);

    // Moving A outside grade-0 normalWindow (5180ms before 5200ms, or 7660ms after 7640ms) is NOT proved as A5
    for (const outMs of [5180, 7660]) {
      const outView = timeline.projectCnPlanningTimeline({
        planning,
        actions: [draft(12, 0, 'e0'), draft(10, 1800, 'h0'), draft(1, outMs, 'a-out')],
        baseline: g0,
        baselinesByCharacter: { [hero]: g0 },
      });
      expect(outView[2].provisionalDerived).toBeUndefined();
      expect(outView[2].skillId).toBe(10900201);
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

it('r57-R2: filters synthetic/estimated dodge live-cd bars and keeps 1500ms pure handoff decoupled from 2020ms cooldownReady on 4-dodge drag', async () => {
  const { buildCnDragLiveIndex, projectCnDragLiveFrame } = await import('../../domain/cnDragLiveProjection');
  const {
    resolveCnStaticHandoffGuide,
    resolveCnCooldownReadySnapPoints,
    projectCnHandoffRuler,
  } = await import('../../domain/cnPlanningTimeline');
  const live = 'cn-pc-35102511-planning';
  const actorId = 'actor-104001';
  const skillId = 10400114;
  const makeDodge = (id, startMs) => ({
    id,
    type: 'skill',
    actorId,
    actorCharacterId: 104001,
    skillId,
    inputSkillId: skillId,
    actionKind: 'dodge',
    inputActionKind: 'dodge',
    startMs,
    durationMs: 500,
    displayDurationMs: 500,
    sourceSnapshotId: live,
  });
  const actions = [makeDodge('d1', 0), makeDodge('d2', 500), makeDodge('d3', 1000), makeDodge('d4', 2020)];
  const settledDodgeBar = {
    id: 'cd:actor-104001:hero:dodge:10400114:1000:0',
    actorId,
    petId: null,
    actionId: 'd3',
    skillId,
    skillSlot: 101,
    actionKind: 'dodge',
    startMs: 1000,
    baseEndMs: 2000,
    readyMs: 2020,
    chargesBefore: 1,
    chargesAfter: 0,
    maxCharges: 3,
    modifications: [],
    conflict: null,
  };
  const liveIndex = buildCnDragLiveIndex({
    baseReport: {
      kind: 'cn-edit-fast-report',
      observationEndMs: 30000,
      actions: actions.map(a => ({ id: a.id, actorId, skillId, startMs: a.startMs })),
      timelineOverlays: { buffBars: [], enemyDebuffs: [], markTracks: [], cooldownBars: [settledDodgeBar] },
    },
    actions,
    catalog: {
      sourceSnapshotId: live,
      heroes: [{ actions: [{ skillId, actionKind: 'dodge', skillSlot: 101, cooldownMs: 1000, coolDownCount: 3 }] }],
    },
    teamSlots: [{ characterId: 104001 }],
  });

  // Live projection when dragging d4 produces zero synthetic live-cd bars
  const dragFrame = projectCnDragLiveFrame(liveIndex, { kind: 'move', movedActionIds: ['d4'], deltaMs: -420 });
  expect(dragFrame.timelineOverlays.cooldownBars.some(b => String(b.id ?? '').startsWith('live-cd:'))).toBe(false);

  // Defense-in-depth: even if synthetic/estimated/uncertain dodge bars are injected, resolveCnCooldownReadySnapPoints ignores them
  const contaminatedBars = [
    ...dragFrame.timelineOverlays.cooldownBars,
    { id: 'live-cd:d1', actorId, petId: null, actionId: 'd1', ownerActionId: 'd1', skillId, skillSlot: 101, actionKind: 'dodge', startMs: 0, baseEndMs: 1000, readyMs: 1000, livePreviewState: 'estimated' },
    { id: 'live-cd:d2', actorId, petId: null, actionId: 'd2', ownerActionId: 'd2', skillId, skillSlot: 101, actionKind: 'dodge', startMs: 500, baseEndMs: 1500, readyMs: 1500, livePreviewState: 'estimated' },
    { id: 'cd:uncertain-d3', actorId, petId: null, actionId: 'd3', ownerActionId: 'd3', skillId, skillSlot: 101, actionKind: 'dodge', startMs: 1000, baseEndMs: 1800, readyMs: 1800, livePreviewState: 'uncertain' },
  ];
  const cdPoints = resolveCnCooldownReadySnapPoints({
    cooldownBars: contaminatedBars,
    actions,
    actorId,
    skillId,
    actionKind: 'dodge',
    excludedActionIds: new Set(['d4']),
    durationMs: 30000,
    sourceSnapshotId: live,
  });
  expect(cdPoints.map(p => p.inputAtMs)).toEqual([2020]);
  expect(cdPoints[0]).toMatchObject({ kind: 'cooldownReady', label: '闪避冷却就绪', inputAtMs: 2020 });

  const guide = resolveCnStaticHandoffGuide({
    actions: actions.slice(0, 3),
    projectedActions: actions.slice(0, 3),
    report: null,
    sourceSnapshotId: live,
    actorId,
    skillId,
    actionKind: 'dodge',
    observationMs: 30000,
  });
  const ruler = projectCnHandoffRuler({ guide, extraPoints: cdPoints, timeToPx: ms => ms / 10, minimumGapPx: 12 });
  expect(ruler.points.some(p => p.kind === 'cooldownReady' && p.inputAtMs === 1000)).toBe(false);
  expect(ruler.points.filter(p => p.inputAtMs === 1500).map(p => p.kind)).toEqual(['earliest', 'safe']);
  expect(ruler.points.filter(p => p.inputAtMs === 2020).map(p => p.kind)).toEqual(['cooldownReady']);
});
