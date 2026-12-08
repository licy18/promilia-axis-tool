import { describe,it,expect } from 'vitest';
import catalog from '../../data/generated/cn-equipment-catalog.json';
import { createCnCombatTimelineAdapter } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { createThreeValueRuntimeStateSnapshots } from '../../simulation/runtime/threeValueRuntimeStateSnapshots';
import { createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData } from '../../domain/workbenchProjectFactory';
import { compileProject } from '../../simulation/compiler/compileProject';
import { simulateScenario } from '../../simulation/engine/simulateScenario';
import { resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';
import { compileCnEquipmentEvents,CN_EQUIPMENT_EVENT_EFFECTS } from '../../simulation/mechanics/cnEquipmentEvents';
import nativeBranches from '../../../fixtures/client-intake/cn-grade-1024-branches-2160028.json';
import planningLoadoutEffects from '../../data/cnPlanningLoadoutEffects.json';
import { createEffectRuntimeTimeline } from '../../simulation/runtime/effectRuntimeTimeline';
const identity={asset:'current/test/hit.asset',localId:'0'};
function equipment(setId) {
  const seen=new Set();return catalog.tables.accessory.filter(a=>a.setId===setId&&!seen.has(a.type)&&seen.add(a.type)).map(a=>({id:a.id,level:0,quality:0,grade:0}));
}
function scenario(setId) {return {time:{durationMs:30000},enemy:{id:'e',stats:{maxHp:100000,maxToughness:10000,initialToughness:10000}},
  actors:[{id:'a',stats:{maxSp:100},initialEnergy:0,loadout:{nativeEquipment:equipment(setId)}},{id:'b',stats:{maxSp:100},initialEnergy:0,loadout:{nativeEquipment:[]}}],
  actions:[{id:'act',actorId:'a',type:'skill',startMs:0,durationMs:30000},{id:'b-act',actorId:'b',type:'skill',startMs:0,durationMs:30000},
    {id:'switch',actorId:'b',targetActorId:'a',type:'switch',startMs:0},{id:'exit',actorId:'a',type:'annotation',startMs:300}]};}
const packet=(hitKey,timeMs,path,actorId='a')=>({hitKey,timeMs,sourceSequencePath:path,sourceIdentity:identity,actorId,actionId:actorId==='a'?'act':'b-act',targetId:'e',
  damage:{mode:'normal',attackSource:'native-equipment-panel',attackRatioBasisPoints:1000,attackerLevel:50,targetDefense:0,
    critical:false,criticalChance:0,criticalRandom:1,elementPropertyId:51,propertyTags:[]},
  weakness:{breakValue:100,weakBreakDamageRate:10000,appliedSkillPropertyIds:[222]}});
const delta=(p,trackKey)=>({id:`${p.hitKey}:${trackKey}`,actionId:p.actionId,actorId:p.actorId,hitKey:p.hitKey,timeMs:p.timeMs,trackKey,delta:0,applied:true,
  mechanismContext:{action:{actionId:p.actionId,actorId:p.actorId,targetId:'e'},hit:{hitKey:p.hitKey,timeMs:p.timeMs},ownership:{energyOwnerActorId:p.actorId,targetEnemyId:'e'}}});
function run(s,packets,events,additionalSkillEntriesByActor={},receivedHits=[]) {
  const b=createCnCombatTimelineAdapter({scenario:s,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets,
    nativeEquipment:{catalog,baseAttributesByActor:{a:[{id:1,value:1000}],b:[{id:1,value:1000}]},events,additionalSkillEntriesByActor,receivedHits}}});
  const appliedDeltas=b.packets.flatMap(p=>[...(p.damage?[delta(p,'enemyHpDamage')]:[]),...(p.weakness?[delta(p,'enemyToughnessDamage')]:[]),...(p.energy?[delta(p,'selfEnergyChange')]:[])]);
  return {binding:b,result:createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas,threeValueMechanicsAdapterRegistry:b.registry})};
}
describe('CN four-piece trigger lifecycles in the shared runtime',()=>{
  it('caps Kitchen at three layers while refreshing the capped instance and ignoring other skill tags',()=>{
    // Explicit callback harness verifies combine semantics. It does not claim
    // these E timings are reachable under any character's skill cooldown.
    const s=scenario(0),p=planningLoadoutEffects.gradeSkills.find(p=>p.skillEntryId===1900450&&p.level===1),
      catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[p]},
      events=[0,1000,2000,9000].map((timeMs,i)=>({id:`kitchen${i}`,eventType:5,ownerActorId:'a',sourceActionId:'act',
        timeMs,sourceSequencePath:[i+1],skillTags:[3]}));
    events.push({id:'wrong-slot',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:10000,sourceSequencePath:[9],skillTags:[2]});
    const g=compileCnEquipmentEvents({scenario:s,catalog,activationsByActor:new Map([['a',[{skillId:p.skillId,skillEntryId:p.skillEntryId,subSkillId:p.subSkillId,level:1}]]]),
      events,packets:new Map()}),timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:g.commands});
    const at=timeMs=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:'a',calculatorOnly:true});
    expect(g.commands).toHaveLength(4);
    expect([0,1000,2000,9000,15000,20999].map(t=>at(t)[0]?.stacks)).toEqual([1,2,3,3,3,3]);
    expect(at(21000)).toEqual([]);
    expect(at(9000)[0].modifiers).toContainEqual(expect.objectContaining({attributeId:229,bucket:'dynamicPercent',valueRaw:650,scaleWithStacks:true}));
  });
  function cuofeng() {
    const s=scenario(0);s.actions.push({id:'break-anchor',actorId:'a',type:'annotation',startMs:0});
    const rule=CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1011).rules[0];
    const timer=(index,timeMs)=>({id:`listen${index}`,kind:'timer-attempt',ownerActorId:'a',sourceActionId:'act',
      timeMs,sourceSequencePath:[index+1],attemptIndex:index,timerElapsedSeconds:timeMs/1000,battleTimeSeconds:timeMs/1000,
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId},listenerInstanceId:`instance${index}`,registeredEnemyIds:['e']});
    const broken=(index,timeMs)=>({id:`break${timeMs}`,eventType:27,ownerActorId:'a',sourceActionId:'break-anchor',timeMs,
      sourceSequencePath:[8],listenerInstanceId:`instance${index}`,
      weakBreakEvent:{id:`native-break${timeMs}`,selfEnemyId:'e',attackerActorId:'b',sourceIdentity:identity}});
    return {s,timer,broken};
  }
  it.each([10,11,12,13,14,15])('applies Cuofeng level %s to enemy Self and preserves it across listener replacement',(level)=>{
    const {s,timer,broken}=cuofeng();
    const hits=[100,200,1001,1100,2101,24200,25100].map((time,i)=>({...packet(`cf${i}`,time,[9]),weakness:undefined,
      damage:{mode:'normal',baseDamage:1000,attackerLevel:50,targetDefense:750,critical:false,propertyTags:[]}}));
    const {result,binding}=run(s,hits,[timer(0,1),broken(0,200),timer(1,1001),broken(1,1100)],{a:[{skillEntryId:1011,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([500,541,541,541,541,541,500]);
    const grants=binding.equipmentGeneration.commands;
    expect(grants).toHaveLength(2);
    expect(grants.every(c=>c.targetKind==='enemy'&&c.targetId==='e')).toBe(true);
    expect(grants[0].sourceIdentity.weakBreakEvent.attackerActorId).toBe('b');
    expect(binding.equipmentGeneration.journal.filter(j=>j.reason==='listener-cover')[1].replacedInstanceId).toBe('instance0');
  });
  it('rejects absent, expired, replaced or unregistered Cuofeng listeners and forged break targets',()=>{
    const {s,timer,broken}=cuofeng(),entries={a:[{skillEntryId:1011,level:10}]};
    expect(()=>run(s,[],[broken(0,200)],entries)).toThrow('live registered');
    expect(()=>run(s,[],[timer(0,1),broken(0,1101)],entries)).toThrow('live registered');
    expect(()=>run(s,[],[timer(0,1),timer(1,1001),broken(0,1002)],entries)).toThrow('live registered');
    expect(()=>run(s,[],[{...timer(0,1),registeredEnemyIds:[]},broken(0,200)],entries)).toThrow('live registered');
    expect(()=>run(s,[],[{...timer(0,1),registeredEnemyIds:undefined}],entries)).toThrow('registration snapshot');
    const wrong=broken(0,200);wrong.weakBreakEvent.selfEnemyId='a';
    expect(()=>run(s,[],[timer(0,1),wrong],entries)).toThrow('enemy Self');
    expect(()=>run(s,[],[timer(0,1),{...timer(1,1001),listenerInstanceId:'instance0'}],entries)).toThrow('fresh native instance');
    const before=broken(0,1);before.sourceSequencePath=[0];
    expect(()=>run(s,[],[timer(0,1),before],entries)).toThrow('live registered');
    const exit={id:'leave',eventType:48,ownerActorId:'a',sourceActionId:'break-anchor',timeMs:300,sourceSequencePath:[9]};
    expect(()=>run(s,[],[timer(0,1),exit,timer(1,1001)],entries)).toThrow('re-entry lifecycle');
  });
  it('settles Cuofeng enemy DEF through production same-frame damage and final HP',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);actor.loadout.nativeEquipment=[];
    s.actions.push({id:'native-break',actorId:actor.id,type:'annotation',startMs:200,durationMs:0});
    const {timer,broken}=cuofeng();
    const start={...timer(0,1),ownerActorId:actor.id,sourceActionId:action.id,registeredEnemyIds:[s.enemy.id]};
    const event={...broken(0,200),ownerActorId:actor.id,sourceActionId:'native-break',
      weakBreakEvent:{id:'production-break',selfEnemyId:s.enemy.id,attackerActorId:actor.id,sourceIdentity:identity}};
    const packets=[[7],[9]].map((path,i)=>({...packet(`break-production${i}`,200,path),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,
      weakness:undefined,damage:{mode:'normal',baseDamage:1000,attackerLevel:50,targetDefense:750,critical:false,propertyTags:[]}}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},
        additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1011,level:10}]},events:[start,event]}}});
    const state=result.threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(state.runtimeDeltas.map(d=>d.delta)).toEqual([500,541]);
    expect(state.snapshots.at(-1).after.enemyHp.currentValue).toBe(98959);
  });
  it.each([[1,235,280],[2,370,460],[3,512,650]])('runs both level %s branches with current layers and non-refreshing Block expiry',(level,threeLayers,fourLayers)=>{
    const s=scenario(0);s.time.durationMs=36000;s.enemy.stats.maxHp=1000000;
    const profile=CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1024&&p.level===level);
    const timerRule=profile.rules.find(r=>r.triggerKind==='timer-attempt');
    const timer=(id,timeMs,path,attemptIndex)=>({id,kind:'timer-attempt',ownerActorId:'a',sourceActionId:'act',timeMs,sourceSequencePath:path,attemptIndex,
      timerElapsedSeconds:timeMs/1000,triggerSource:{asset:timerRule.source.assetPath,localId:timerRule.source.localId}});
    const events=[timer('init',1,[0],0),...[100,200,300,400,5000].map((time,i)=>({id:`heavy${i}`,eventType:5,ownerActorId:'a',sourceActionId:'act',
      timeMs:time,sourceSequencePath:[i+1],skillTags:[2]})),timer('four',1001,[4,1],1),
      timer('blocked',15000,[6],2),timer('reacquire',16002,[8],3),timer('no-layers',20000,[9],4)];
    const packets=[[350,[3,2]],[400,[4,0,1]],[1001,[4,0,1]],[1001,[4,2]],[16001,[7]],[16002,[8,2]],[20000,[9,2]],[32000,[10]]].map(([time,path],i)=>({
      ...packet(`two-branch${i}`,time,path),weakness:undefined,
      damage:{mode:'overlimit',baseDamage:100,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:0.02,propertyTags:[]}}));
    const {result,binding}=run(s,packets,events,{a:[{skillEntryId:1024,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([threeLayers,fourLayers,fourLayers,fourLayers*2,fourLayers,fourLayers*2,200,100]);
    expect(binding.equipmentGeneration.journal.filter(j=>j.conditionFormula===1007).map(j=>j.value)).toEqual([0,10000,10000,10000,0]);
  });
  it('requires actual timer attempts and rejects missing initialization or forged timer source',()=>{
    const s=scenario(0),entries={a:[{skillEntryId:1024,level:1}]};
    const skill={id:'heavy',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[1],skillTags:[2]};
    expect(()=>run(s,[],[skill],entries)).toThrow('native timer-attempt stream');
    const rule=CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1024).rules.find(r=>r.triggerKind==='timer-attempt');
    const timer={id:'timer',kind:'timer-attempt',ownerActorId:'a',sourceActionId:'act',timeMs:0,sourceSequencePath:[0],attemptIndex:1,
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}};
    expect(()=>run(s,[],[timer],entries)).toThrow('contiguous');
    expect(()=>run(s,[],[{...timer,attemptIndex:0,triggerSource:{...timer.triggerSource,localId:'fake'}}],entries)).toThrow('no matching');
  });
  it('settles both branches through production simulateScenario with same-frame condition ordering',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);actor.loadout.nativeEquipment=[];
    const rule=CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1024&&p.level===1).rules.find(r=>r.triggerKind==='timer-attempt');
    const timer=(id,timeMs,path,attemptIndex)=>({id,kind:'timer-attempt',ownerActorId:actor.id,sourceActionId:action.id,timeMs,sourceSequencePath:path,attemptIndex,
      timerElapsedSeconds:timeMs/1000,triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}});
    const events=[timer('prod-init',1,[0],0),...[100,200,300,400].map((time,i)=>({id:`prod-heavy${i}`,eventType:5,ownerActorId:actor.id,
      sourceActionId:action.id,timeMs:time,sourceSequencePath:[i+1],skillTags:[2]})),timer('prod-poll',1001,[4,1],1)];
    const packets=[[4,0,1],[4,2]].map((path,i)=>({...packet(`branch-prod${i}`,1001,path),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,weakness:undefined,
      damage:{mode:'overlimit',baseDamage:100,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:0.02,propertyTags:[]}}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1024,level:1}]},events}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([280,560]);
  });
  it('checks the native timer clock and strict one-second thresholds before evaluating conditions',()=>{
    const s=scenario(0),entries={a:[{skillEntryId:1024,level:1}]};
    const rule=CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1024).rules.find(r=>r.triggerKind==='timer-attempt');
    expect(rule.timerIntervalMs).toBe(1000);
    const timer=(index,elapsed)=>({id:`clock${index}`,kind:'timer-attempt',ownerActorId:'a',sourceActionId:'act',
      timeMs:100+index,sourceSequencePath:[index],attemptIndex:index,timerElapsedSeconds:elapsed,
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}});
    expect(()=>run(s,[],[timer(0,undefined)],entries)).toThrow('native elapsed');
    expect(()=>run(s,[],[timer(0,0)],entries)).toThrow('strict loop threshold');
    // Failed layer conditions still consume a loop attempt. Timeline milliseconds
    // are deliberately different from the explicit element clock.
    expect(()=>run(s,[],[timer(0,0.1),timer(1,0.4)],entries)).toThrow('strict loop threshold');
    expect(()=>run(s,[],[timer(0,0.1),timer(1,1)],entries)).toThrow('strict loop threshold');
    expect(()=>run(s,[],[timer(0,0.1),timer(1,1+1/65536)],entries)).not.toThrow();
    expect(()=>run(s,[],[timer(0,3),timer(1,2)],entries)).toThrow('regressed');
  });
  it('dispatches the native 9999th effect and retains it until the explicit reset, then stops',()=>{
    const s=scenario(0),rule=nativeBranches.compiledEventBranch;
    const catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[{skillId:1,supported:true,rules:[rule]}]};
    const activationsByActor=new Map([['a',[{skillId:1}]]]);
    const events=Array.from({length:10000},(_,i)=>({id:`finite${i}`,eventType:5,ownerActorId:'a',sourceActionId:'act',
      timeMs:i+1,sourceSequencePath:[i],skillTags:[2]}));
    events.unshift({id:'no-count',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:0,sourceSequencePath:[0],skillTags:[]});
    const reset={id:'finite-reset',kind:'trigger-reset',ownerActorId:'a',sourceActionId:'act',timeMs:10001,sourceSequencePath:[10001],
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}};
    const g=compileCnEquipmentEvents({scenario:s,catalog,activationsByActor,events:[...events,reset],packets:new Map()});
    expect(g.commands.filter(c=>c.operation==='apply')).toHaveLength(9999);
    expect(g.commands.filter(c=>c.operation==='remove')).toHaveLength(1);
    expect(g.journal.some(e=>e.reason==='counter-complete'&&e.triggerCount===9999)).toBe(true);
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:g.commands});
    expect(resolveActiveEffectsAt(timeline,10000,{targetKind:'actor',targetId:'a',calculatorOnly:true})[0].stacks).toBe(4);
    expect(resolveActiveEffectsAt(timeline,10001,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(0);
  });
  it.each([['enemy','e'],['actor','b']])('does not remove a child on another %s when the trigger executor resets',(targetKind,targetId)=>{
    const s=scenario(0);
    // Synthetic target harness: reuse the verified finite trigger component,
    // without declaring the original equipment profile or Cuofeng complete.
    const rule={...nativeBranches.compiledEventBranch,counterLimit:1,
      effects:nativeBranches.compiledEventBranch.effects.map(e=>({...e,targetType:1}))};
    const catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[{skillId:1,supported:true,rules:[rule]}]};
    const event={id:'remote-child',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:100,
      sourceSequencePath:[1],skillTags:[2],targetKind,targetId};
    const reset={id:'local-reset',kind:'trigger-reset',ownerActorId:'a',sourceActionId:'act',timeMs:200,sourceSequencePath:[2],
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}};
    const result=compileCnEquipmentEvents({scenario:s,catalog,activationsByActor:new Map([['a',[{skillId:1}]]]),
      events:[event,reset],packets:new Map()});
    expect(result.commands.filter(c=>c.operation==='remove')).toHaveLength(0);
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:result.commands});
    expect(resolveActiveEffectsAt(timeline,200,{targetKind,targetId,calculatorOnly:true})).toHaveLength(1);
    expect(resolveActiveEffectsAt(timeline,15100,{targetKind,targetId,calculatorOnly:true})).toHaveLength(0);
  });
  it('requires native reset timing and rejects reset before finite completion',()=>{
    const s=scenario(0),rule={...nativeBranches.compiledEventBranch,counterLimit:1};
    // A one-count harness exercises the boundary without another 9999-event run.
    const catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[{skillId:1,supported:true,rules:[rule]}]};
    const args={scenario:s,catalog,activationsByActor:new Map([['a',[{skillId:1}]]]),packets:new Map()};
    const event={id:'last',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[1],skillTags:[2]};
    const reset={id:'reset',kind:'trigger-reset',ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[2],
      triggerSource:{asset:rule.source.assetPath,localId:rule.source.localId}};
    expect(()=>compileCnEquipmentEvents({...args,events:[event]})).toThrow('explicit native trigger-reset');
    expect(()=>compileCnEquipmentEvents({...args,events:[{...reset,sourceSequencePath:[0]},event]})).toThrow('completed finite trigger');
    expect(()=>compileCnEquipmentEvents({...args,events:[event,{...reset,sourceSequencePath:[1,0]}]})).toThrow('completed finite trigger');
    const g=compileCnEquipmentEvents({...args,events:[event,reset]});
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:g.commands});
    const at=path=>resolveActiveEffectsAt(timeline,100,{targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:path});
    expect(at([1,1])).toHaveLength(1);
    expect(at([3])).toHaveLength(0);
  });
  it('keeps the real Block leaf expiry and instance when another admission is blocked',()=>{
    const s=scenario(0);
    const leaf=nativeBranches.objects.find(o=>o.data.fields.elementConfigId===199999179),f=leaf.data.fields;
    // Isolate this source leaf under a supported event. The original timer and
    // finite-counter skill deliberately remains unavailable in the catalog.
    const sourceRule=structuredClone(CN_EQUIPMENT_EVENT_EFFECTS.sets.find(p=>p.setId===8).rules[0]);
    sourceRule.effects=[{source:leaf.source,elementId:f.elementConfigId,targetType:0,durationMs:f.time,
      stackMode:'block',maxStacks:1,clearType:0,clearOnOwnerDeath:false,
      modifiers:[{kind:'battle-property',attributeId:231,bucket:'dynamicExtra',valueRaw:f.functionParams[0],propertyTags:[]}]}];
    const effectCatalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[{skillId:1,supported:true,rules:[sourceRule]}]};
    const events=[0,14999,16000].map((time,i)=>({id:`block${i}`,eventType:34,ownerActorId:'a',sourceActionId:'switch',timeMs:time,sourceSequencePath:[i]}));
    const generation=compileCnEquipmentEvents({scenario:s,catalog:effectCatalog,activationsByActor:new Map([['a',[{skillId:1}]]]),events,packets:new Map()});
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:generation.commands});
    const at=t=>resolveActiveEffectsAt(timeline,t,{targetKind:'actor',targetId:'a',calculatorOnly:true});
    expect(at(14999)).toHaveLength(1);
    expect(at(15000)).toHaveLength(0);
    expect(at(16000)).toHaveLength(1);
    expect(at(29999)).toHaveLength(1);
    expect(CN_EQUIPMENT_EVENT_EFFECTS.gradeSkills.find(p=>p.skillEntryId===1024).rules).toHaveLength(2);
  });
  it('does not transfer lifecycle ownership to the source of a blocked command',()=>{
    const s=scenario(0);
    // Synthetic multi-owner harness for the shared Block lifecycle, not a
    // declaration that the current 1024 leaf has team targeting/death clear.
    const rule=structuredClone(CN_EQUIPMENT_EVENT_EFFECTS.sets.find(p=>p.setId===12).rules[0]);
    rule.effects=rule.effects.map(e=>({...e,stackMode:'block',clearOnOwnerDeath:true}));
    const catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[{skillId:1,supported:true,rules:[rule]}]};
    const events=[
      {id:'first-owner',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:0,sourceSequencePath:[0],skillTags:[4]},
      {id:'blocked-owner',eventType:5,ownerActorId:'b',sourceActionId:'b-act',timeMs:100,sourceSequencePath:[1],skillTags:[4]},
      {id:'blocked-owner-dies',eventType:8,ownerActorId:'b',sourceActionId:'b-act',timeMs:200,sourceSequencePath:[2]},
    ];
    const g=compileCnEquipmentEvents({scenario:s,catalog,activationsByActor:new Map([['a',[{skillId:1}]],['b',[{skillId:1}]]]),events,packets:new Map()});
    expect(g.commands.some(c=>c.operation==='remove')).toBe(false);
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:g.commands});
    expect(resolveActiveEffectsAt(timeline,201,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(1);
  });
  const receipt=(id,timeMs,path)=>({hitKey:id,timeMs,sourceSequencePath:path,receiverActorId:'a',attackerEnemyId:'e',
    stage:'after-receive-damage',sourceIdentity:{asset:'current/native/enemy-hit.asset',localId:'19'}});
  it.each([10,11,12,13,14,15])('binds level %s receiving-hit ATK stacks after native settlement, capped and expired',(level)=>{
    const s=scenario(0);s.enemy.stats.maxHp=1000000;
    const times=[100,200,300,400,500];
    const receipts=times.map((t,i)=>receipt(`incoming${i}`,t,[i*3]));
    const events=times.map((t,i)=>({id:`received${i}`,eventType:4,ownerActorId:'a',sourceActionId:'act',timeMs:t,
      receivedHitKey:`incoming${i}`,sourceSequencePath:[i*3+1]}));
    const packets=[...times,15499,15500].map((t,i)=>({...packet(`after-receipt${i}`,t,[i*3+2]),weakness:undefined,
      damage:{mode:'normal',attack:10000,attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[]}}));
    const {result,binding}=run(s,packets,events,{a:[{skillEntryId:1003,level}]},receipts);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([10250,10500,10750,11000,11000,11000,10000]);
    expect(binding.equipmentGeneration.commands[0].sourceIdentity.receivedHitKey).toBe('incoming0');
  });
  it('rejects missing, wrong-recipient, early, duplicate and unconsumed receiving-hit bindings',()=>{
    const s=scenario(0),entries={a:[{skillEntryId:1003,level:10}]},hit=receipt('incoming',100,[1]);
    const event={id:'received',eventType:4,ownerActorId:'a',sourceActionId:'act',timeMs:100,receivedHitKey:'incoming',sourceSequencePath:[2]};
    expect(()=>run(s,[],[event],entries)).toThrow('bound received hit');
    expect(()=>run(s,[],[event],entries,[{...hit,receiverActorId:'b'}])).toThrow('bound received hit');
    expect(()=>run(s,[],[{...event,sourceSequencePath:[0]}],entries,[hit])).toThrow('bound received hit');
    expect(()=>run(s,[],[event,{...event,id:'duplicate',sourceSequencePath:[3]}],entries,[hit])).toThrow('unique bound');
    expect(()=>run(s,[],[],{},[hit])).toThrow('no AfterReceiveDamage');
  });
  it('uses receiving-hit evidence in production without granting its buff to an earlier same-frame hit',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);actor.loadout.nativeEquipment=[];
    const packets=[0,3].map((order,i)=>({...packet(`receive-prod${i}`,100,[order]),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,weakness:undefined,
      damage:{mode:'normal',attackSource:'native-equipment-panel',attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[]}}));
    const hit={...receipt('incoming-prod',100,[1]),receiverActorId:actor.id,attackerEnemyId:s.enemy.id};
    const event={id:'receive-prod-event',eventType:4,ownerActorId:actor.id,sourceActionId:action.id,timeMs:100,receivedHitKey:hit.hitKey,sourceSequencePath:[2]};
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:10000}]},additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1003,level:10}]},
        events:[event],receivedHits:[hit]}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([10000,10250]);
    expect(result.cnEquipmentEvents[0].receivedHitKey).toBe(hit.hitKey);
  });
  it.each([10,11,12,13,14,15])('executes level %s formula-3 Extra through Q16 property read, not the stale 10-percent label',(level)=>{
    const s=scenario(0);s.enemy.stats.maxHp=1000000;
    const times=[1000,1017,1034,1051,1068,1085,16068];
    const packets=times.map((time,i)=>({...packet(`fractional${i}`,time,[i*2]),weakness:undefined,
      damage:{mode:'overlimit',baseDamage:10000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChanceRaw:0,criticalRandom:0.00002,propertyTags:[]}}));
    const events=packets.slice(0,5).map((p,i)=>({id:`fractional-event${i}`,eventType:2,ownerActorId:'a',sourceActionId:'act',
      timeMs:p.timeMs,battleTimeSeconds:p.timeMs/1000,hitKey:p.hitKey,sourceSequencePath:[i*2+1],elementTypes:[i%2?46:307]}));
    const {result,binding}=run(s,packets,events,{a:[{skillEntryId:1007,level}]});
    expect(binding.equipmentGeneration.commands[0].modifiers[0].valueRaw).toBe(6553/65536);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([10000,10000,10000,10000,20000,20000,10000]);
    const wrong=run(s,packets,events.map(e=>({...e,elementTypes:[1]})),{a:[{skillEntryId:1007,level}]});
    expect(wrong.result.runtimeDeltas.every(d=>d.delta===10000)).toBe(true);
  });
  it('refuses to infer fractional-property baselines from normalized chances',()=>{
    const s=scenario(0),packets=[100,200].map((time,i)=>({...packet(`raw-required${i}`,time,[i*2]),weakness:undefined,
      damage:{mode:'overlimit',baseDamage:10000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1,propertyTags:[]}}));
    const event={id:'fractional',eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:packets[0].hitKey,timeMs:100,battleTimeSeconds:0.1,sourceSequencePath:[1],elementTypes:[307]};
    expect(()=>run(s,packets,[event],{a:[{skillEntryId:1007,level:10}]})).toThrow('masteryCriticalChanceRaw');
    packets[0].damage.masteryCriticalChanceRaw=0;
    expect(()=>run(s,packets,[],{})).toThrow('cannot mix');
  });
  it('uses an explicit nonzero raw property baseline through production simulation',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);actor.loadout.nativeEquipment=[];
    const packets=[100,200,300].map((time,i)=>({...packet(`fractional-prod${i}`,time,[i*2]),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,weakness:undefined,
      damage:{mode:'overlimit',baseDamage:10000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChanceRaw:2000,criticalRandom:0.2,propertyTags:[]}}));
    const event={id:'fractional-prod-after',eventType:2,ownerActorId:actor.id,sourceActionId:action.id,hitKey:packets[0].hitKey,timeMs:100,
      battleTimeSeconds:0.1,sourceSequencePath:[1],elementTypes:[307]};
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1007,level:10}]},
        events:[event,{...event,id:'fractional-prod-after2',hitKey:packets[1].hitKey,timeMs:200,battleTimeSeconds:0.2,sourceSequencePath:[3]}]}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([10000,10000,20000]);
  });
  const acquired={id:199001259,asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_199001259.asset',localId:'0'};
  const acquireEvent=(id,timeMs,ordinal)=>({id,eventType:10,ownerActorId:'a',sourceActionId:'act',timeMs,
    battleTimeSeconds:timeMs/1000,sourceSequencePath:[ordinal],eventElement:acquired});
  it.each([[1,1],[2,2],[3,3],[4,5],[5,6],[6,7]])('recovers level %s SP after the bound element, respecting 15s cooldown',(level,amount)=>{
    const s=scenario(0);
    const events=[{...acquireEvent('wrong',50,0),eventElement:{...acquired,id:1}},
      acquireEvent('first',100,1),acquireEvent('early',15099,2),acquireEvent('boundary',15100,3)];
    const {binding,result}=run(s,[],events,{a:[{skillEntryId:1021,level}]});
    expect(binding.equipmentGeneration.packets).toHaveLength(2);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([amount,amount]);
    expect(result.snapshots.at(-1).after.selfEnergy.currentValue).toBe(amount*2);
    expect(binding.equipmentGeneration.packets.every(p=>p.actorId==='a'&&p.energy.enhanceable===false)).toBe(true);
  });
  it('requires composite acquired-element evidence and removes the SP trigger on battle exit',()=>{
    const s=scenario(0),entries={a:[{skillEntryId:1021,level:6}]};s.time.durationMs=32000;
    expect(()=>run(s,[],[{...acquireEvent('forged',100,0),eventElement:{...acquired,localId:'123'}}],entries)).toThrow('composite source');
    expect(()=>run(s,[],[{...acquireEvent('missing',100,0),eventElement:undefined}],entries)).toThrow('composite event-element');
    const {binding}=run(s,[],[acquireEvent('first',100,0),
      {id:'leave',eventType:48,ownerActorId:'a',sourceActionId:'exit',timeMs:200,sourceSequencePath:[1]},
      acquireEvent('after-exit',30100,2)],entries);
    expect(binding.equipmentGeneration.packets).toHaveLength(1);
    expect(binding.equipmentGeneration.journal.at(-1).reason).toBe('trigger-cleared-on-exit');
  });
  it('schedules generated equipment SP through production and clamps recipient energy without amplifying or sharing',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.loadout.nativeEquipment=[];actor.initialEnergy=98;actor.stats.maxSp=100;
    const event={...acquireEvent('production-sp',100,0),ownerActorId:actor.id,sourceActionId:action.id};
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[],
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000},{id:105,value:10000}]},
        additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1021,level:6}]},events:[event]}}});
    const states=result.threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(states.runtimeDeltas).toHaveLength(1);
    expect(states.runtimeDeltas[0].delta).toBe(2);
    expect(states.snapshots[0].runtimeCalculatorInvocation.output.calculationTrace).toEqual(expect.arrayContaining([
      expect.objectContaining({name:'generated-sp',value:7}),
      expect.objectContaining({name:'receiver-add-cap-q16',delta:2,after:100}),
    ]));
    expect(states.snapshots[0].after.selfEnergy.currentValue).toBe(100);
  });
  it.each([[1,200],[2,300],[3,400],[4,550],[5,650],[6,750]])('stacks level %s dodge ATK with 200ms cooldown, cap refresh and expiry',(level,raw)=>{
    const s=scenario(0),times=[1000,1100,1200,1400,1600,16599,16600];
    const packets=times.map((time,i)=>({...packet(`dodge${i}`,time,[i*2+1]),weakness:undefined,
      damage:{mode:'normal',attack:10000,attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[]}}));
    s.enemy.stats.maxHp=1000000;
    const events=times.slice(0,5).map((time,i)=>({id:`dodge-event${i}`,eventType:5,ownerActorId:'a',sourceActionId:'act',
      timeMs:time,battleTimeSeconds:time/1000,sourceSequencePath:[i*2],skillTags:[12]}));
    const {result,binding}=run(s,packets,events,{a:[{skillEntryId:1020,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([1,1,2,3,3,3,0].map(n=>10000+n*raw));
    expect(binding.equipmentGeneration.journal.filter(e=>e.reason==='cooldown')).toHaveLength(1);
    const wrongTag=run(s,packets,events.map(e=>({...e,skillTags:[1]})),{a:[{skillEntryId:1020,level}]});
    expect(wrongTag.result.runtimeDeltas.every(d=>d.delta===10000)).toBe(true);
  });
  it.each([
    [1,[15302,15606,15914,16224,16538,16538,15000]],
    [2,[15606,16224,16854,17496,18150,18150,15000]],
    [3,[15965,16960,17985,19040,20125,20125,15000]],
  ])('stacks level %s critical-trigger ATK and crit damage together, then clears both on exit',(level,expected)=>{
    const s=scenario(0);s.enemy.stats.maxHp=1000000;
    const packets=[100,200,300,400,500,600,800].map((time,i)=>({...packet(`crit-stack${i}`,time,[i*2+1]),weakness:undefined,
      damage:{mode:'normal',attack:10000,attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,
        critical:true,criticalChance:1,criticalRandom:0,criticalDamage:1.5,propertyTags:[]}}));
    const events=packets.slice(0,6).map((p,i)=>({id:`crit-stack-event${i}`,eventType:25,ownerActorId:'a',sourceActionId:'act',
      hitKey:p.hitKey,timeMs:p.timeMs,sourceSequencePath:[i*2],skillTags:[1]}));
    events.push({id:'exit-stack',eventType:48,ownerActorId:'a',sourceActionId:'exit',timeMs:700,sourceSequencePath:[12]});
    const {result}=run(s,packets,events,{a:[{skillEntryId:1025,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual(expected);
  });
  it('applies dodge stacks to equipment panel attack through production simulateScenario',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.loadout.nativeEquipment=[];
    const packets=[100,300,500,15500].map((time,i)=>({...packet(`dodge-prod${i}`,time,[i*2+1]),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,weakness:undefined,
      damage:{mode:'normal',attackSource:'native-equipment-panel',attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[]}}));
    const events=packets.slice(0,3).map((p,i)=>({id:`dodge-prod-event${i}`,eventType:5,ownerActorId:actor.id,sourceActionId:action.id,
      timeMs:p.timeMs,battleTimeSeconds:p.timeMs/1000,sourceSequencePath:[i*2],skillTags:[12]}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1020,level:6}]},events}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([1075,1150,1225,1000]);
  });
  it.each([1014,1015].flatMap(id=>[350,450,600,800,1000,1300,1600,1850,2000,2200].map((value,i)=>[id,i+1,value])))
    ('initializes passive %s level %s with current overrides and native property tags',(entryId,level,value)=>{
      const s=scenario(0);s.enemy.stats.maxHp=1000000;
      const tag=entryId===1014?300:302;
      const packets=[100,100,200,30000].map((time,i)=>({...packet(`passive${i}`,time,[i===0?0:i+1]),weakness:undefined,
        damage:{mode:'normal',baseDamage:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[i===2?999:tag]}}));
      const init={id:'passive-init',kind:'skill-initialization',skillEntryId:entryId,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[1]};
      const {result}=run(s,packets,[init],{a:[{skillEntryId:entryId,level}]});
      expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([10000,10000+value,10000,10000+value]);
    });
  it('rejects missing, duplicate and mismatched passive initializations',()=>{
    const s=scenario(0),p=packet('passive',200,[2]);
    const entries={a:[{skillEntryId:1014,level:1}]};
    const init={id:'init',kind:'skill-initialization',skillEntryId:1014,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[0]};
    expect(()=>run(s,[p],[],entries)).toThrow('explicit skill-initialization');
    expect(()=>run(s,[p],[init,{...init,id:'again',timeMs:150,sourceSequencePath:[1]}],entries)).toThrow('reinitialization');
    expect(()=>run(s,[p],[{...init,skillEntryId:1015}],entries)).toThrow('no supported passive');
  });
  it.each([[1,15700],[2,16000],[3,16400],[4,16800],[5,17000],[6,17200]])('uses level %s switch-entry ordinary crit overrides', (level,damage)=>{
    const s=scenario(0);s.enemy.stats.maxHp=1000000;
    const packets=[200,15100].map((time,i)=>({...packet(`crit-grade${i}`,time,[i+1]),weakness:undefined,
      damage:{mode:'normal',baseDamage:10000,attackerLevel:50,targetDefense:0,critical:false,criticalChance:0,criticalRandom:0.02,criticalDamage:1.5,propertyTags:[]}}));
    const event={id:'grade-enter',eventType:34,ownerActorId:'a',sourceActionId:'switch',timeMs:100,sourceSequencePath:[0]};
    const {result,binding}=run(s,packets,[event],{a:[{skillEntryId:1022,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([damage,10000]);
    expect(binding.equipmentGeneration.commands).toHaveLength(2);
  });
  it.each([[1,25000],[2,31250],[3,38750],[4,47500],[5,53750],[6,57500]])('uses level %s switch-entry mastery overrides', (level,damage)=>{
    const s=scenario(0);s.enemy.stats.maxHp=1000000;
    const packets=[200,300,15100].map((time,i)=>({...packet(`mastery-grade${i}`,time,[i+1]),weakness:undefined,
      damage:{mode:'overlimit',baseDamage:10000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,
        criticalRandom:i===1?0.001:1,propertyTags:[]}}));
    const event={id:'grade-enter',eventType:34,ownerActorId:'a',sourceActionId:'switch',timeMs:100,sourceSequencePath:[0]};
    const {result}=run(s,packets,[event],{a:[{skillEntryId:1023,level}]});
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([damage,damage*2,10000]);
  });
  it('unlocks merged grade entry 1001 at level 10, stacks after hits and expires',()=>{
    const s=scenario(0),packets=Array.from({length:13},(_,i)=>({...packet(`grade${i}`,i===12?17000:100+i*100,[i*2]),weakness:undefined,
      damage:{mode:'normal',baseDamage:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[]}}));
    s.enemy.stats.maxHp=1000000;
    const events=packets.slice(0,11).map((p,i)=>({id:`grade-event${i}`,eventType:2,ownerActorId:'a',sourceActionId:'act',
      hitKey:p.hitKey,timeMs:p.timeMs,sourceSequencePath:[i*2+1]}));
    const entries={a:[{skillEntryId:1001,level:6},{skillEntryId:1001,level:4}]};
    const {result,binding}=run(s,packets,events,entries);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([10000,10120,10240,10360,10480,10600,10720,10840,10960,11080,11200,11200,10000]);
    expect(binding.equipmentGeneration.commands[0].sourceIdentity).toMatchObject({skillEntryId:1001,skillLevel:10,skillId:19991001});
    const locked=run(s,packets,events,{a:[{skillEntryId:1001,level:9}]});
    expect(locked.binding.equipmentGeneration.commands).toHaveLength(0);
    expect(locked.result.runtimeDeltas.every(d=>d.delta===10000)).toBe(true);
  });
  it('keeps unimplemented grade profiles rejected and caps merged levels',()=>{
    const s=scenario(0),p=packet('grade',100,[0]);
    expect(()=>run(s,[p],[],{a:[{skillEntryId:1011,level:10}]})).toThrow('native timer-attempt stream');
    expect(()=>run(s,[p],undefined,{a:[{skillEntryId:1001,level:10}]})).toThrow('not yet executable');
    const event={id:'after-grade',eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:p.hitKey,timeMs:100,sourceSequencePath:[1]};
    const {binding}=run(s,[p],[event],{a:[{skillEntryId:1001,level:10},{skillEntryId:1001,level:10}]});
    expect(binding.equipmentGeneration.commands).toHaveLength(1);
    expect(binding.equipmentGeneration.commands[0].sourceIdentity.skillLevel).toBe(15);
  });
  it('executes a real grade-4 accessory, passive and shared entries through production simulation',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:100000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.loadout.nativeEquipment=[{id:1460411,level:0,quality:0,grade:4}];
    const packets=[100,200].map((time,i)=>({...packet(`grade-prod${i}`,time,[i*2]),actorId:actor.id,actionId:action.id,targetId:s.enemy.id,weakness:undefined,
      damage:{mode:'normal',baseDamage:10000,attackerLevel:50,targetDefense:0,critical:false,propertyTags:[300]}}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},
        additionalSkillEntriesByActor:{[actor.id]:[{skillEntryId:1001,level:4},{skillEntryId:1014,level:2}]},events:[
          {id:'grade-prod-init',kind:'skill-initialization',skillEntryId:1014,ownerActorId:actor.id,sourceActionId:action.id,timeMs:50,sourceSequencePath:[0]}, {
          id:'grade-prod-after',eventType:2,ownerActorId:actor.id,sourceActionId:action.id,hitKey:packets[0].hitKey,timeMs:100,sourceSequencePath:[1],
        }]}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([10450,10570]);
    expect(result.cnEquipmentEvents).toHaveLength(2);
    expect(result.cnEquipmentEvents[1]).toMatchObject({skillId:19991001,passed:true});
  });
  it('applies AfterDamage weakness debuff only after its hit and expires it',()=>{
    const s=scenario(14),packets=[packet('h1',100,[0]),packet('h2',200,[2]),packet('h3',25000,[3])];
    const events=[{id:'after',eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:'h1',timeMs:100,sourceSequencePath:[1],
      skillTags:[2],targetKind:'enemy',targetId:'e'}];
    const {result,binding}=run(s,packets,events);
    const toughness=result.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta);
    expect(toughness[1]).toBeGreaterThan(toughness[0]);expect(toughness[2]).toBe(toughness[0]);
    expect(binding.equipmentGeneration.journal[0].passed).toBe(true);
    const noMatch=run(s,packets,[{...events[0],skillTags:[]}]);
    expect(noMatch.result.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([toughness[0],toughness[0],toughness[0]]);
  });
  it.each([8,48])('applies a tag-restricted team buff, then clears it on lifecycle event %s',clearEventType=>{
    const s=scenario(12),packets=[packet('h1',200,[1],'b'),packet('h2',250,[2],'b'),packet('h3',400,[4],'b')];
    for(const p of packets){delete p.weakness;p.damage.propertyTags=p.hitKey==='h2'?[100]:[307];}
    const events=[{id:'skill',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[0],skillTags:[4]},
      {id:'exit',eventType:clearEventType,ownerActorId:'a',sourceActionId:'exit',timeMs:300,sourceSequencePath:[3]}];
    const {result}=run(s,packets,events);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([118,100,100]);
  });
  it('requires event inputs, correct same-frame order and native cooldown clocks',()=>{
    const s=scenario(14),p=packet('h1',100,[1]);
    expect(()=>run(s,[p],[{id:'bad',eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:'h1',timeMs:100,sourceSequencePath:[0],skillTags:[2]}])).toThrow('follow');
    expect(()=>run(s,[p],[{id:'bad',eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:'h1',timeMs:100,sourceSequencePath:[2],targetKind:'enemy',targetId:'e'}])).toThrow('skillTags');
    expect(()=>run(scenario(7),[p],[{id:'pre',eventType:1,ownerActorId:'a',sourceActionId:'act',hitKey:'h1',timeMs:100,sourceSequencePath:[0],elementTypes:[307]}])).toThrow('battleTimeSeconds');
  });
  it('does not remove a Buff from an earlier hit in the same frame',()=>{
    const s=scenario(12),packets=[packet('before-clear',300,[1],'b'),packet('after-clear',300,[3],'b')];
    for(const p of packets){delete p.weakness;p.damage.propertyTags=[307];}
    const {result}=run(s,packets,[
      {id:'skill',eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:100,sourceSequencePath:[0],skillTags:[4]},
      {id:'exit',eventType:48,ownerActorId:'a',sourceActionId:'exit',timeMs:300,sourceSequencePath:[2]},
    ]);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([118,100]);
  });
  it('grants switch-entry mastery until its configured expiry',()=>{
    const s=scenario(8),packets=[packet('h1',200,[1]),packet('h2',16000,[3])];
    for(const p of packets){delete p.weakness;p.damage.mode='overlimit';p.damage.mastery=0;p.damage.masteryCriticalChance=0;}
    const events=[{id:'enter',eventType:34,ownerActorId:'a',sourceActionId:'switch',timeMs:100,sourceSequencePath:[0]}];
    const {result}=run(s,packets,events);
    expect(result.runtimeDeltas[0].delta).toBeGreaterThan(result.runtimeDeltas[1].delta);
  });
  it('uses only the current hit element from the ten-element team Buff and refreshes without adding values',()=>{
    const s=scenario(11),packets=[packet('fire',200,[1],'b'),packet('dark',25000,[3],'b')];
    packets.forEach((p,i)=>{delete p.weakness;p.damage.elementPropertyId=i===0?52:60;});
    const base={eventType:5,ownerActorId:'a',sourceActionId:'act',skillTags:[3]};
    const {result}=run(s,packets,[{...base,id:'cast1',timeMs:100,sourceSequencePath:[0]},
      {...base,id:'cast2',timeMs:20000,sourceSequencePath:[2]}]);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([114,114]);
  });
  it('runs the selected four-piece effect through production simulateScenario',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:10000,maxToughness:10000,initialToughness:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.loadout.nativeEquipment=equipment(14);
    const packets=[packet('h1',100,[0]),packet('h2',200,[2])].map(p=>({...p,actorId:actor.id,actionId:action.id,targetId:s.enemy.id}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets,
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]},events:[{
        id:'after',eventType:2,ownerActorId:actor.id,sourceActionId:action.id,hitKey:'h1',timeMs:100,sourceSequencePath:[1],
        skillTags:[2],targetKind:'enemy',targetId:s.enemy.id,
      }]}}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([128,166]);
    expect(result.cnEquipmentEvents[0].passed).toBe(true);
  });
  it('uses the native 30ms cooldown, stacks to three and refreshes duration even at capacity',()=>{
    const s=scenario(7),times=[1000,1010,1030,1060,1090];
    const packets=times.map((time,i)=>({...packet(`h${i}`,time,[i*2+1]),weakness:undefined,
      damage:{mode:'overlimit',baseDamage:100,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1,propertyTags:[307]}}));
    const events=packets.map((p,i)=>({id:`event${i}`,eventType:1,ownerActorId:'a',sourceActionId:'act',hitKey:p.hitKey,
      timeMs:p.timeMs,battleTimeSeconds:p.timeMs/1000,sourceSequencePath:[i*2],elementTypes:[307]}));
    const {result,binding}=run(s,packets,events);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([107,107,114,121,121]);
    expect(binding.equipmentGeneration.journal[1].reason).toBe('cooldown');
    expect(resolveActiveEffectsAt(binding.effectTimeline,16070,{calculatorOnly:true})[0].stacks).toBe(3);
    expect(resolveActiveEffectsAt(binding.effectTimeline,16091,{calculatorOnly:true})).toHaveLength(0);
  });
  it('applies before-critical stacks to that critical hit and caps at ten',()=>{
    const s=scenario(9),times=[...Array.from({length:11},(_,i)=>100+i*100),16101];
    const packets=times.map((time,i)=>({...packet(`crit${i}`,time,[i*2+1]),weakness:undefined,
      damage:{mode:'normal',baseDamage:100,attackerLevel:50,targetDefense:0,critical:true,criticalDamage:1}}));
    const events=packets.map((p,i)=>({id:`event${i}`,eventType:25,ownerActorId:'a',sourceActionId:'act',hitKey:p.hitKey,timeMs:p.timeMs,sourceSequencePath:[i*2]}));
    const {result,binding}=run(s,packets,events);
    expect(result.runtimeDeltas[0].delta).toBe(104);
    expect(result.runtimeDeltas[9].delta).toBe(135);expect(result.runtimeDeltas[10].delta).toBe(135);
    expect(result.runtimeDeltas[11].delta).toBe(104);
    expect(resolveActiveEffectsAt(binding.effectTimeline,16070,{calculatorOnly:true})[0].stacks).toBe(10);
  });
  it('binds source registration and target condition before granting the 20s cooldown attack buff',()=>{
    const s=scenario(10),times=[1000,5000,20000,21000];
    const packets=times.map((time,i)=>({...packet(`atk${i}`,time,[i*2+1]),weakness:undefined,
      damage:{mode:'normal',attack:1000,attackRatioBasisPoints:1000,attackerLevel:50,targetDefense:0,critical:false}}));
    const events=packets.map((p,i)=>({id:`event${i}`,eventType:1,ownerActorId:'a',elementSourceActorId:'a',sourceActionId:'act',
      hitKey:p.hitKey,timeMs:p.timeMs,battleTimeSeconds:p.timeMs/1000,sourceSequencePath:[i*2],targetElementIds:[40]}));
    const {result}=run(s,packets,events);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([108,108,100,108]);
    expect(()=>run(s,packets,[{...events[0],elementSourceActorId:'b'}])).toThrow('wearer source');
    expect(()=>run(s,packets,[events[0],{...events[1],battleTimeSeconds:0.5}])).toThrow('regressed');
  });
  it('treats event-trigger frequency 999 as configuration metadata, not a 999-trigger limit',()=>{
    const s=scenario(15),profile=CN_EQUIPMENT_EVENT_EFFECTS.sets.find(p=>p.setId===15);
    const events=Array.from({length:1001},(_,i)=>({id:`heal${i}`,eventType:44,ownerActorId:'a',sourceActionId:'act',
      timeMs:i,sourceSequencePath:[i],targetKind:'actor',targetId:'b'}));
    const result=compileCnEquipmentEvents({scenario:s,catalog:CN_EQUIPMENT_EVENT_EFFECTS,
      activationsByActor:new Map([['a',[{skillId:profile.skillId,setId:15}]]]),events,packets:new Map()});
    expect(result.commands).toHaveLength(1001);
  });
  it('does not start cooldown when the target condition fails',()=>{
    const s=scenario(10),packets=[1000,1001].map((t,i)=>({...packet(`condition${i}`,t,[i*2+1]),weakness:undefined,
      damage:{mode:'normal',attack:1000,attackRatioBasisPoints:1000,attackerLevel:50,targetDefense:0,critical:false}}));
    const events=packets.map((p,i)=>({id:`condition-event${i}`,eventType:1,ownerActorId:'a',elementSourceActorId:'a',
      sourceActionId:'act',hitKey:p.hitKey,timeMs:p.timeMs,battleTimeSeconds:p.timeMs/1000,sourceSequencePath:[i*2],targetElementIds:i?[40]:[]}));
    expect(run(s,packets,events).result.runtimeDeltas.map(d=>d.delta)).toEqual([100,108]);
  });
  it('refreshes the team SP buff at the 12-second cooldown boundary',()=>{
    const s=scenario(16),packets=[packet('sp1',1100,[1],'b'),packet('sp2',13000,[4],'b'),packet('sp3',26000,[5],'b')];
    for(const p of packets){delete p.weakness;p.energy={mode:'hit',recoverSp:10000,intervalAllowed:true};}
    const events=[1000,11000,13000].map((time,i)=>({id:`skill${i}`,eventType:5,ownerActorId:'a',sourceActionId:'act',timeMs:time,
      battleTimeSeconds:time/1000,sourceSequencePath:[i===2?3:i*2],skillTags:[3]}));
    const {result,binding}=run(s,packets,events);
    const energy=result.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange').map(d=>d.delta);
    expect(energy[0]).toBeCloseTo(1.2,4);expect(energy[1]).toBeCloseTo(1.2,4);expect(energy[2]).toBe(1);
    expect(binding.equipmentGeneration.journal[1].reason).toBe('cooldown');
  });
  it('stacks source BREAK_VALUE after damage without increasing HP damage',()=>{
    const s=scenario(13),packets=Array.from({length:12},(_,i)=>packet(`break${i}`,100+i*100,[i*2]));
    const events=packets.map((p,i)=>({id:`after${i}`,eventType:2,ownerActorId:'a',sourceActionId:'act',hitKey:p.hitKey,
      timeMs:p.timeMs,sourceSequencePath:[i*2+1],targetKind:'enemy',targetId:'e'}));
    const {result}=run(s,packets,events);
    const weakness=result.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta);
    expect(weakness[1]).toBeGreaterThan(weakness[0]);expect(weakness[10]).toBe(weakness[11]);
    expect(new Set(result.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).size).toBe(1);
  });
  it('grants the heal-triggered attack buff to the recipient only',()=>{
    const s=scenario(15),packets=[packet('recipient',200,[1],'b'),packet('expired',24200,[2],'b')];
    packets.forEach(p=>delete p.weakness);
    const {result,binding}=run(s,packets,[{id:'heal',eventType:44,ownerActorId:'a',sourceActionId:'act',timeMs:100,
      sourceSequencePath:[0],targetKind:'actor',targetId:'b'}]);
    expect(result.runtimeDeltas.map(d=>d.delta)).toEqual([112,100]);
    expect(resolveActiveEffectsAt(binding.effectTimeline,200,{targetKind:'actor',targetId:'a',calculatorOnly:true})).toHaveLength(0);
  });
});
