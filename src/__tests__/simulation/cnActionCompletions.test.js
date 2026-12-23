import {it,expect} from 'vitest';
import {projectCnActionCompletions,projectCnFullReportActionCompletions,collectCnActionDamageFacts,getCnContextualDamageHitKeys,projectCnStableDamageIdentities,
  compareCnActionEffects} from '../../simulation/projection/cnActionCompletions';
it('never substitutes a different branch or a duplicate for the same stable hit',()=>{
  const life={actionId:'H',skillId:42,formIndex:0,termination:'source-input-interruption',stoppedAtMs:900};
  const expected='H:bullet:1:1:damage:0',later='H:bullet:90:1:damage:0';
  const displayFacts=[{actionId:'H',skillId:42,formIndex:0,damageHitKeys:[expected],
    damageHitTimings:[{hitKey:expected,timeMs:1000}],damageIdentities:[{hitKey:expected,identity:'parent-0/branch-1/leaf-0'}]}];
  const delta=hitKey=>({actionId:'H',trackKey:'enemyHpDamage',hitKey,timeMs:2500});
  const project=(identity,deltas=[delta(later)])=>projectCnActionCompletions({
    lifecycles:[life],displayFacts,deltas,
    damageIdentities:identity?deltas.map(({hitKey})=>({hitKey,identity})):[],
  })[0];
  expect(project('parent-0/branch-1/leaf-0')).toMatchObject({status:'complete-follow-through',shiftedHitCount:1,confirmedMissingCount:0});
  expect(project('parent-0/branch-2/leaf-0')).toMatchObject({status:'damage-interrupted',shiftedHitCount:0,confirmedMissingCount:1});
  expect(project(null)).toMatchObject({status:'unverified',confirmedMissingCount:0});
  expect(project('parent-0/branch-1/leaf-0',[delta(later),delta('H:bullet:91:1:damage:0')]))
    .toMatchObject({status:'unverified',confirmedMissingCount:0});
});

it('binds an item program to its exact parent actuation and rejects a repeated receipt',()=>{
  const parent={kind:'source-bullet-item-identity',id:'H:bullet:1:2',actorId:'hero',actionId:'H',skillId:10,
    targetId:'enemy',sourceIdentityPath:['shooter',2,0],
    items:[{index:0,sourceKey:'asset:spawn',elementId:103}]};
  const hit=(id, timeMs)=>({hitKey:`${id}:item:0:103:frame:12:instruction:3:damage:0`,
    actionId:'H',trackKey:'enemyHpDamage',damage:true,timeMs});
  const expected=hit(parent.id,500);
  const later={...parent,id:'H:bullet:8:2'};
  const actual=hit(later.id,700);
  const displayFacts=[{actionId:'H',skillId:10,formIndex:0,
    ...collectCnActionDamageFacts({packets:[expected],bulletRuns:{journal:[parent]}},['H'])}];
  const project=(journal,deltas)=>projectCnActionCompletions({
    lifecycles:[{actionId:'H',skillId:10,formIndex:0,termination:'source-player-switch-stop',stoppedAtMs:300}],
    displayFacts,deltas,damageIdentities:projectCnStableDamageIdentities(journal),
  })[0];
  expect(project([later],[actual])).toMatchObject({status:'complete-follow-through',shiftedHitCount:1,tailContinues:true});
  expect(project([later],[])).toMatchObject({status:'damage-interrupted',confirmedMissingCount:1});
  expect(project([{...later,sourceIdentityPath:['different-shooter',2,0]}],[actual]))
    .toMatchObject({status:'damage-interrupted',confirmedMissingCount:1});
  expect(project([{...later,targetId:'different-enemy'}],[actual]))
    .toMatchObject({status:'damage-interrupted',confirmedMissingCount:1});
  expect(project([later,later],[actual])).toMatchObject({status:'unverified',confirmedMissingCount:0});
  expect(project([later],[actual,actual])).toMatchObject({status:'unverified',confirmedMissingCount:0});
});

it('requires the same effect recipients, amounts, order and at least the original native lifetime',()=>{
  const ammo={kind:'resource',receiptId:'grant',targetId:'hero',timeMs:540,before:0,after:1,expiresAtMs:null};
  const buff={kind:'effect',receiptId:'stance',targetId:'hero',timeMs:540,after:1,durationMs:4000,expiresAtMs:4560};
  const reference={complete:true,effects:[ammo,buff]};
  const compare=effects=>compareCnActionEffects(reference,{ordered:true,effects});
  expect(compare([ammo,{...buff,expiresAtMs:4600}])).toMatchObject({status:'preserved'});
  for(const effects of [[{...ammo,targetId:'other'},buff],[{...ammo,after:2},buff],
    [ammo,{...buff,expiresAtMs:4540}],[buff,ammo]])
    expect(compare(effects)).toMatchObject({status:'changed',effects:[]});
  expect(compareCnActionEffects(reference,{ordered:false,effects:[ammo,buff]})).toMatchObject({status:'changed'});
});

it('compares wind consumption as a required leaf of its exact native bullet branch', () => {
  const receipt = {
    kind: 'source-bullet-actuation-identity', id: 'H:bullet:12:2',
    actorId: 'xiaoyu', actionId: 'H', skillId: 10101042, targetId: 'enemy',
    sourceIdentityPath: ['emitter', 'descendant', 2, 0],
    leaves: [{ index: 2, elementId: 796, consumeElementId: 101010220 }],
  };
  const reference = 'cn-mark:H:bullet:12:2:consume-pack:2:inject:0:consumed:0';
  const shifted = 'cn-mark:H:bullet:19:2:consume-pack:2:inject:0:consumed:0';
  const packet = (hitKey, timeMs) => ({ actionId: 'H', hitKey, timeMs, damage: true });
  const body = packet('H:frame:45:instruction:1:damage:0', 900);
  const fact = {
    actionId: 'H', skillId: 10101042, formIndex: 0,
    ...collectCnActionDamageFacts({
      packets: [body, packet(reference, 1900)], bulletRuns: { journal: [receipt] },
    }, ['H']),
  };
  const project = (journal, packets) => projectCnActionCompletions({
    lifecycles: [{ actionId: 'H', skillId: 10101042, formIndex: 0, termination: 'source-input-interruption', stoppedAtMs: 900 }],
    displayFacts: [fact],
    damageIdentities: projectCnStableDamageIdentities(journal),
    deltas: packets.map(hit => ({ ...hit, trackKey: 'enemyHpDamage' })),
  })[0];
  const actual = { ...receipt, id: 'H:bullet:19:2' };
  expect(fact.programDamageHitKeys).toContain(reference);
  expect(project([actual], [body, packet(shifted, 2040)]))
    .toMatchObject({ status: 'complete-follow-through', shiftedHitCount: 1, missingHitKeys: [] });
  expect(project([actual], [body]))
    .toMatchObject({ status: 'damage-interrupted', confirmedMissingCount: 1, missingHitKeys: [reference] });
  expect(project([{ ...actual, leaves: [{ ...receipt.leaves[0], consumeElementId: 101010218 }] }],
    [body, packet(shifted, 2040)]))
    .toMatchObject({ status: 'damage-interrupted', confirmedMissingCount: 1, missingHitKeys: [reference] });
});
it('merges qualified charging and shot expectations for a semantic input stopped after all shot hits',()=>{
  const lifecycles=[{actionId:'H',skillId:42,formIndex:1,termination:'source-input-interruption',stoppedAtMs:100},
    {actionId:'shot',skillId:43,formIndex:1,termination:'source-input-interruption',stoppedAtMs:400}];
  const displayFacts=[{actionId:'H',skillId:42,formIndex:1,source:'executed-charging-release-source-prefix',damageHitKeys:[]},
    {actionId:'shot',skillId:43,formIndex:1,damageHitKeys:['shot-a','shot-b'],damageHitTimings:[{hitKey:'shot-a',timeMs:200},{hitKey:'shot-b',timeMs:300}]}];
  const deltas=['shot-a','shot-b'].map((hitKey,i)=>({actionId:'shot',hitKey,timeMs:200+i*100,trackKey:'enemyHpDamage',delta:1}));
  const triggeredSkillGroups=[{actionId:'H',sourceActionIds:['H','shot'],stoppedAtMs:400,termination:'source-input-interruption'}];
  const project=(overrides={})=>projectCnActionCompletions({lifecycles,displayFacts,deltas,triggeredSkillGroups,...overrides})[0];
  expect(project()).toMatchObject({status:'complete-follow-through',expectedHitCount:2,observedHitCount:2,missingHitKeys:[]});
  expect(project({deltas:deltas.slice(0,1)})).toMatchObject({status:'damage-interrupted',missingHitKeys:['shot-b']});
  expect(project({displayFacts:displayFacts.slice(0,1)})).toMatchObject({status:'unverified',expectedHitCount:null});
  expect(project({displayFacts:[displayFacts[0],{...displayFacts[1],formIndex:2}]}).status).toBe('unverified');
  expect(project({pendingDamageActions:[{actionId:'shot',reason:'unbound-payload'}]}).status).toBe('unverified');
});
it('uses the selected charging prefix, retaining emitted tails and genuine missing hits',()=>{
  const life={actionId:'charge',skillId:10,formIndex:1,termination:'source-input-interruption',stoppedAtMs:400};
  const fact={actionId:'charge',skillId:10,formIndex:1,source:'executed-charging-release-source-prefix',damageHitKeys:['body','tail']};
  const release={actionId:'charge',semanticActionId:'H',status:'source-release-resolved',timeMs:400};
  const hit=(hitKey,timeMs)=>({actionId:'charge',trackKey:'enemyHpDamage',hitKey,timeMs});
  const project=(overrides={})=>projectCnActionCompletions({lifecycles:[life],displayFacts:[fact],chargingInputs:[release],
    deltas:[hit('body',200),hit('tail',600)],...overrides})[0];
  expect(project()).toMatchObject({status:'complete-follow-through',completionKind:'source-charging-release',tailContinues:true});
  expect(project({deltas:[hit('body',200)]})).toMatchObject({status:'damage-interrupted',missingHitKeys:['tail']});
  expect(project({deltas:[hit('tail',600)]})).toMatchObject({status:'damage-interrupted',missingHitKeys:['body']});
  expect(project({displayFacts:[{...fact,damageHitKeys:[]}],deltas:[]})).toMatchObject({status:'complete-follow-through',expectedHitCount:0});
  expect(project({displayFacts:[]})).toMatchObject({status:'unverified',expectedHitCount:null});
  expect(project({pendingDamageActions:[{actionId:'charge',reason:'unbound-payload'}]}).status).toBe('unverified');
  expect(project({chargingInputs:[{...release,status:'source-release-unresolved'}]}).completionKind).toBeUndefined();
});
it('carries a derived charging cancellation to its public semantic input',()=>{
  const result=projectCnActionCompletions({lifecycles:[{actionId:'H',skillId:10,formIndex:0,termination:'source-player-switch-stop',stoppedAtMs:400}],
    chargingInputs:[{actionId:'derived',semanticActionId:'H',status:'cancelled-before-release'}]});
  expect(result[0].status).toBe('charging-cancelled');
});
it('completes a source-qualified zero-damage input control only when matching source facts and no pending payload remain',()=>{
  const life={actionId:'control',skillId:46,formIndex:0,sourceControlOnly:true,termination:'source-input-interruption',stoppedAtMs:20};
  const fact={actionId:'control',skillId:46,formIndex:0,damageHitKeys:[]};
  const project=(overrides={})=>projectCnActionCompletions({lifecycles:[life],displayFacts:[fact],...overrides})[0];
  expect(project()).toMatchObject({status:'complete-follow-through',completionKind:'source-control-ended',expectedHitCount:0,observedHitCount:0});
  expect(project({lifecycles:[{...life,termination:'source-player-switch-stop'}]}).completionKind).toBe('source-control-ended');
  for(const overrides of [
    {lifecycles:[{...life,sourceControlOnly:false}]},
    {displayFacts:[]},
    {displayFacts:[{...fact,formIndex:1}]},
    {pendingDamageActions:[{actionId:'control',reason:'unbound-payload'}]},
    {deltas:[{actionId:'control',trackKey:'enemyHpDamage',hitKey:'unexpected',timeMs:20}]},
  ]){expect(project(overrides).status).toBe('unverified');expect(project(overrides).completionKind).toBeUndefined();}
  expect(project({displayFacts:[{...fact,damageHitKeys:['missing']}]})).toMatchObject({status:'damage-interrupted',missingHitKeys:['missing']});
});
it('requires matching source hit identities, including independent tails, rather than total damage or hit counts',()=>{
  const life={actionId:'A',skillId:1,formIndex:0,termination:'source-input-interruption',stoppedAtMs:400};
  const facts=[{actionId:'A',skillId:1,formIndex:0,damageHitKeys:['first','tail']}];
  const hit=(hitKey,timeMs)=>({actionId:'A',hitKey,timeMs,trackKey:'enemyHpDamage',delta:0});
  const project=deltas=>projectCnActionCompletions({lifecycles:[life],displayFacts:facts,deltas})[0];
  expect(project([hit('first',200),hit('tail',600)])).toMatchObject({status:'complete-follow-through',tailContinues:true,missingHitKeys:[]});
  expect(project([hit('first',200),hit('other',600)])).toMatchObject({status:'damage-interrupted',missingHitKeys:['tail']});
  expect(projectCnActionCompletions({lifecycles:[{...life,formIndex:1}],displayFacts:facts})).toMatchObject([{status:'unverified',expectedHitCount:null}]);
});

it('does not count a source-rejected conditional hit as damage lost to interruption',()=>{
  const result=projectCnActionCompletions({lifecycles:[{actionId:'heavy',skillId:1,formIndex:0,
    termination:'source-input-interruption',stoppedAtMs:400}],displayFacts:[{actionId:'heavy',skillId:1,formIndex:0,
      damageHitKeys:['hit','conditional']}],deltas:[{actionId:'heavy',trackKey:'enemyHpDamage',hitKey:'hit',timeMs:100}],
    rejectedDamageHits:[{actionId:'heavy',hitKey:'conditional'}]});
  expect(result[0]).toMatchObject({status:'complete-follow-through',expectedHitCount:1,observedHitCount:1,
    conditionRejectedHitCount:1,missingHitKeys:[]});
});
it('separates an explicitly superseded effect tick from a real missing hit or an unrelated action',()=>{
  const life={actionId:'entry',skillId:1,formIndex:0,termination:'source-input-interruption',stoppedAtMs:400};
  const facts=[{actionId:'entry',skillId:1,formIndex:0,damageHitKeys:['body','dot1','dot2']}];
  const deltas=['body','dot1'].map((hitKey,i)=>({actionId:'entry',hitKey,trackKey:'enemyHpDamage',timeMs:100+i*1000}));
  const superseded={actionId:'entry',hitKey:'dot2',reason:'source-fire-timer-replaced'};
  const project=(supersededDamageHits,hits=deltas)=>projectCnActionCompletions({lifecycles:[life],displayFacts:facts,deltas:hits,supersededDamageHits})[0];
  expect(project([superseded])).toMatchObject({status:'complete-follow-through',expectedHitCount:2,observedHitCount:2,supersededHitCount:1,missingHitKeys:[]});
  expect(project([superseded]).conditionRejectedHitCount).toBeUndefined();
  expect(project([])).toMatchObject({status:'damage-interrupted',missingHitKeys:['dot2']});
  expect(project([{...superseded,actionId:'other'}])).toMatchObject({status:'damage-interrupted',missingHitKeys:['dot2']});
  expect(project([superseded],deltas.slice(1))).toMatchObject({status:'damage-interrupted',missingHitKeys:['body']});
});
it('separates actual future preview hits from missing damage inside the inclusive calculation window',()=>{
  const life={actionId:'Q',skillId:13,formIndex:0,termination:'configured-frame-count',stoppedAtMs:1000};
  const fact={actionId:'Q',skillId:13,formIndex:0,damageHitKeys:['inside','edge','future'],damageHitTimings:[
    {hitKey:'inside',timeMs:38000},{hitKey:'edge',timeMs:39000},{hitKey:'future',timeMs:40880}]};
  const deltas=['inside','edge'].map((hitKey,i)=>({actionId:'Q',hitKey,timeMs:38000+i*1000,trackKey:'enemyHpDamage'}));
  const project=(lifecycle=life,hits=deltas)=>projectCnActionCompletions({lifecycles:[lifecycle],displayFacts:[fact],deltas:hits,observationEndMs:39000})[0];
  expect(project()).toMatchObject({status:'natural-end',expectedHitCount:2,observedHitCount:2,missingHitKeys:[],outsideObservationHitCount:1,outsideObservationHitKeys:['future']});
  expect(project({...life,termination:'source-input-interruption'})).toMatchObject({status:'unverified',pendingReason:'damage-outside-observation-window',missingHitKeys:[]});
  expect(project({...life,termination:'source-input-interruption'},deltas.slice(0,1))).toMatchObject({status:'damage-interrupted',missingHitKeys:['edge'],outsideObservationHitCount:1});
});
it('keeps legacy hit identities unresolved when their source facts contain no timing evidence',()=>{
  const result=projectCnActionCompletions({lifecycles:[{actionId:'A',skillId:1,formIndex:0,termination:'source-input-interruption',stoppedAtMs:0}],
    displayFacts:[{actionId:'A',skillId:1,formIndex:0,damageHitKeys:['unknown-time']}],observationEndMs:39000})[0];
  expect(result).toMatchObject({status:'damage-interrupted',missingHitKeys:['unknown-time']});expect(result.outsideObservationHitCount).toBeUndefined();
});

it('separates only declared instantaneous after-damage procs and caused light holding, preserving native passive bodies, consumption and periodic hits',()=>{
 const packet=(hitKey,extra={})=>({actionId:'A',hitKey,timeMs:100,damage:{},...extra});
 const packets=[packet('body'),packet('cause:after-damage:0:2:1:frame:55:damage:0'),
  packet('wind',{generatedMarkKind:'consumed',sourceIdentity:{causedByHitKey:'body'}}),packet('fire-dot',{generatedMarkKind:'fire-dot'}),
  packet('timer'),packet('periodic-light',{generatedMarkKind:'light-held'}),packet('proc'),
  packet('light',{generatedMarkKind:'light-held',sourceIdentity:{causedByHitKey:'proc'}}),packet('other-proc',{actionId:'B'})];
 const sourceDamageEvents=[{hitKey:'body',timeMs:100},{hitKey:'other-body',timeMs:100},{hitKey:'proc',timeMs:100,triggerElementId:402,causedByHitKey:'body'},
  {hitKey:'timer',timeMs:500,triggerElementId:171,causedByHitKey:'body'},{hitKey:'other-proc',timeMs:100,triggerElementId:402,causedByHitKey:'other-body'}];
 const facts=collectCnActionDamageFacts({packets,sourceDamageEvents},['A']);
 expect(facts.damageHitKeys).toEqual(packets.slice(0,8).map(p=>p.hitKey));expect(facts.damageHitTimings).toHaveLength(8);
 expect(facts.programDamageHitKeys).toEqual(packets.slice(0,6).map(p=>p.hitKey));expect(facts.contextualDamageHitKeys).toEqual(['proc','light']);
 expect(getCnContextualDamageHitKeys({sourceDamageEvents,markPackets:packets})).toEqual(['proc','other-proc','light']);
});

const contextualLife={actionId:'A',skillId:1,formIndex:0,termination:'source-input-interruption',stoppedAtMs:400};
const contextualFact={actionId:'A',skillId:1,formIndex:0,damageHitScope:'source-program-with-contextual-after-damage',
 damageHitKeys:['body','chase','reference-proc','reference-light'],programDamageHitKeys:['body','chase'],contextualDamageHitKeys:['reference-proc','reference-light']};
const contextualDeltas=['body','chase','actual-proc'].map((hitKey,i)=>({actionId:'A',hitKey,timeMs:200+i*400,trackKey:'enemyHpDamage',delta:10}));
const contextualProject=(overrides={})=>projectCnActionCompletions({lifecycles:[contextualLife],displayFacts:[contextualFact],deltas:contextualDeltas,
 contextualDamageHitKeys:['actual-proc'],...overrides})[0];

it('keeps all observed proc damage while comparing complete native programs instead of prefix proc identities or counts',()=>{
 expect(contextualProject()).toMatchObject({status:'complete-follow-through',expectedHitCount:2,observedHitCount:2,missingHitKeys:[],tailContinues:true,
  referenceHitCount:4,totalObservedHitCount:3,contextualReferenceHitCount:2,contextualObservedHitCount:1});
 expect(contextualDeltas.map(d=>d.delta)).toEqual([10,10,10]);
});

it.each(['body','chase'])('retains genuine missing program hit %s even when other contextual damage exists',missing=>{
 expect(contextualProject({deltas:contextualDeltas.filter(d=>d.hitKey!==missing)})).toMatchObject({status:'damage-interrupted',missingHitKeys:[missing],expectedHitCount:2,observedHitCount:1});
});

it('does not treat pending, malformed classification or mismatched source facts as completed',()=>{
 expect(contextualProject({pendingDamageActions:[{actionId:'A',reason:'owner-unknown'}]})).toMatchObject({status:'unverified',pendingReason:'owner-unknown'});
 for(const fact of [{...contextualFact,skillId:2},{...contextualFact,formIndex:1},{...contextualFact,damageHitScope:'unknown-scope'},
  {...contextualFact,programDamageHitKeys:['body','absent']},{...contextualFact,contextualDamageHitKeys:['body','reference-light']}]){
  expect(contextualProject({displayFacts:[fact]})).toMatchObject({status:'unverified',expectedHitCount:null});
 }
 const legacy={...contextualFact};delete legacy.damageHitScope;
 expect(contextualProject({displayFacts:[legacy]})).toMatchObject({status:'damage-interrupted',expectedHitCount:4,missingHitKeys:['reference-proc','reference-light']});
});

it('does not claim a zero-damage input control ended cleanly merely by excluding its observed proc',()=>{
 const fact={...contextualFact,damageHitKeys:['actual-proc'],programDamageHitKeys:[],contextualDamageHitKeys:['actual-proc']};
 expect(contextualProject({lifecycles:[{...contextualLife,sourceControlOnly:true}],displayFacts:[fact],deltas:contextualDeltas.slice(2)})).toMatchObject({status:'unverified'});
});

it('merges program and contextual partitions across a semantic charging group without weakening missing-member checks',()=>{
 const lifecycles=[{...contextualLife,actionId:'H',skillId:42},{...contextualLife,actionId:'shot',skillId:43}];
 const empty={...contextualFact,actionId:'H',skillId:42,source:'executed-charging-release-source-prefix',damageHitKeys:[],programDamageHitKeys:[],contextualDamageHitKeys:[]};
 const shot={...contextualFact,actionId:'shot',skillId:43},deltas=contextualDeltas.map(d=>({...d,actionId:'shot'}));
 const args={lifecycles,displayFacts:[empty,shot],deltas,contextualDamageHitKeys:['actual-proc'],triggeredSkillGroups:[{actionId:'H',sourceActionIds:['H','shot'],stoppedAtMs:400,termination:'source-input-interruption'}]};
 expect(projectCnActionCompletions(args)[0]).toMatchObject({status:'complete-follow-through',expectedHitCount:2,observedHitCount:2,totalObservedHitCount:3});
 expect(projectCnActionCompletions({...args,displayFacts:[empty]})[0].status).toBe('unverified');
 expect(projectCnActionCompletions({...args,deltas:deltas.filter(d=>d.hitKey!=='chase')})[0]).toMatchObject({status:'damage-interrupted',missingHitKeys:['chase']});
});

it('continues to require a future native periodic hit while contextual future light is only a separate reference',()=>{
 const fact={...contextualFact,damageHitKeys:['body','fire-dot','light-later'],programDamageHitKeys:['body','fire-dot'],contextualDamageHitKeys:['light-later'],
  damageHitTimings:[{hitKey:'body',timeMs:200},{hitKey:'fire-dot',timeMs:1200},{hitKey:'light-later',timeMs:1400}]};
 expect(contextualProject({displayFacts:[fact],deltas:contextualDeltas.slice(0,1),observationEndMs:1000})).toMatchObject({status:'unverified',pendingReason:'damage-outside-observation-window',outsideObservationHitKeys:['fire-dot']});
});

it('keeps a delayed proc as program damage even when it carries an earlier damage cause',()=>{
 const state={packets:[{actionId:'A',hitKey:'body',timeMs:100,damage:{}},{actionId:'A',hitKey:'delayed',timeMs:500,damage:{}}],
  sourceDamageEvents:[{hitKey:'body',timeMs:100},{hitKey:'delayed',timeMs:500,triggerElementId:171,causedByHitKey:'body'}]};
 expect(collectCnActionDamageFacts(state,['A']).programDamageHitKeys).toEqual(['body','delayed']);
});

it('requires the delayed body of an admitted passive cast, but not a cast absent from the complete axis',()=>{
 const cast={id:'accepted-source-cast',kind:'native-passive-skill-start',actorId:'hero',actionId:'A',skillId:19900842,
  timeMs:100,causedByHitKey:'body',loadPolicy:'source-logic-six-load-passive-level-one',mainSkillInterrupted:false};
 const events=[{hitKey:'body',timeMs:100,actorId:'hero',actionId:'A'},
  ...[200,250,300,350].map((timeMs,i)=>({hitKey:`passive-${i}`,timeMs,actorId:'hero',actionId:'A',skillId:19900842,
   nativePassiveCastId:cast.id,causedByHitKey:'body'}))];
 const packets=events.map(e=>({...e,damage:{}}));
 const fact={actionId:'A',skillId:1,formIndex:0,...collectCnActionDamageFacts({packets,sourceDamageEvents:events,programRuns:{journal:[cast]}},['A'])};
 expect(fact.programDamageHitKeys).toEqual(['body','passive-0','passive-1','passive-2','passive-3']);
 expect(fact.conditionalDamageGroups).toEqual([expect.objectContaining({castId:cast.id,hitKeys:['passive-0','passive-1','passive-2','passive-3']})]);
 const life={...contextualLife,actorId:'hero'},deltas=[{actionId:'A',hitKey:'body',timeMs:100,trackKey:'enemyHpDamage',delta:10}];
 const project=(nativePassiveCasts,overrides={})=>projectCnActionCompletions({lifecycles:[life],displayFacts:[fact],deltas,nativePassiveCasts,...overrides})[0];
 expect(project([])).toMatchObject({status:'complete-follow-through',expectedHitCount:1,observedHitCount:1,missingHitKeys:[],
  inactiveConditionalHitCount:4,inactiveConditionalCastIds:[cast.id]});
 expect(project([cast])).toMatchObject({status:'damage-interrupted',expectedHitCount:5,missingHitKeys:['passive-0','passive-1','passive-2','passive-3']});
 expect(project(undefined)).toMatchObject({status:'damage-interrupted',expectedHitCount:5});
 expect(project([],{deltas:[]})).toMatchObject({status:'damage-interrupted',missingHitKeys:['body']});
 expect(project([],{pendingDamageActions:[{actionId:'A',reason:'native-passive-program-observation-incomplete'}]})).toMatchObject({status:'unverified'});
 const malformed={...fact,conditionalDamageGroups:[{...fact.conditionalDamageGroups[0],hitKeys:['not-in-source']}]};
 expect(project([],{displayFacts:[malformed]})).toMatchObject({status:'unverified',expectedHitCount:null});
});

it('r61-R2: projectCnFullReportActionCompletions refuses to forge damage-interrupted when report.deltas is missing (edit-fast) while preserving real full-report checks',()=>{
  const displayFacts=[{
    actionId:'a1',skillId:10101042,formIndex:1,
    damageHitKeys:['h1','h2'],
    damageHitTimings:[{hitKey:'h1',timeMs:200},{hitKey:'h2',timeMs:500}],
  }];
  const lifecycles=[{
    actionId:'a1',skillId:10101042,formIndex:1,
    termination:'source-input-interruption',stoppedAtMs:1020,
  }];
  // edit-fast report has no deltas -> must return undefined (never empty-delta damage-interrupted)
  const editFastReport={kind:'cn-edit-fast-report',mainSkillLifecycles:lifecycles,observationEndMs:30000};
  expect(projectCnFullReportActionCompletions(editFastReport,displayFacts)).toBeUndefined();

  // Report without deltas that already carries valid actionCompletions preserves them untouched
  const existing=[{actionId:'a1',status:'complete-follow-through',confirmedMissingCount:0}];
  expect(projectCnFullReportActionCompletions({...editFastReport,actionCompletions:existing},displayFacts)).toBe(existing);

  // Full report with real deltas computes complete-follow-through vs real damage-interrupted accurately
  const fullComplete={
    kind:'cn-headless-result-report',mainSkillLifecycles:lifecycles,observationEndMs:30000,
    deltas:[
      {actionId:'a1',trackKey:'enemyHpDamage',hitKey:'h1',timeMs:200,delta:100},
      {actionId:'a1',trackKey:'enemyHpDamage',hitKey:'h2',timeMs:500,delta:100},
    ],
  };
  expect(projectCnFullReportActionCompletions(fullComplete,displayFacts)[0]).toMatchObject({
    actionId:'a1',status:'complete-follow-through',confirmedMissingCount:0,
  });
  const fullInterrupted={
    ...fullComplete,
    deltas:[{actionId:'a1',trackKey:'enemyHpDamage',hitKey:'h1',timeMs:200,delta:100}],
  };
  expect(projectCnFullReportActionCompletions(fullInterrupted,displayFacts)[0]).toMatchObject({
    actionId:'a1',status:'damage-interrupted',confirmedMissingCount:1,missingHitKeys:['h2'],
  });
});
