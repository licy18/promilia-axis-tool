import {it,expect} from 'vitest';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {resolveCnHeroFieldExitEvents} from '../../simulation/mechanics/cnPlayerSwitchExit';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const policy='source-owner-clear-flags-reference';
function setup(){
  const s={time:{durationMs:4000},enemy:{id:'boss'},actors:[{id:'a'},{id:'b'}],actions:[]};
  const p=structuredClone(effects.gradeSkills.find(p=>p.skillEntryId===1901210&&p.level===1));
  p.supported=true;p.rules=[];
  // Controller-unit fixture: the actual current property identity/clear flags;
  // numeric profile admission remains pending the full source compiler checks.
  p.initialEffects=[{source:p.initialElementSources[0],elementId:19012101,targetType:0,durationMs:null,clearType:74,
    clearOnOwnerDeath:true,sourceClearPolicy:policy,stackMode:'replace',maxStacks:1,
    modifiers:[{kind:'battle-property',attributeId:7,bucket:'dynamicExtra',valueRaw:500,propertyTags:[],scaleWithStacks:false}]}];
  const q=structuredClone(effects.gradeSkills.find(p=>p.skillEntryId===1900820&&p.level===1));
  const catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[p,q]};
  const activation=p=>({skillId:p.skillId,skillEntryId:p.skillEntryId,level:p.level,subSkillId:p.subSkillId,profile:p});
  const fieldExit={...resolveCnHeroFieldExitEvents({scenario:s,stepMs:20,playerSwitchExits:{
    exits:[{actorId:'a',requestId:'out',timeMs:1000,entityLeft:true,leftAtMs:1200}]}})[0],
    ownerActorId:'a',sourceActionId:null,sourcePolicy:'source-hero-field-exit-reference'};
  const entry={id:'entry',kind:'player-switch',eventType:34,switchRequestId:'back',ownerActorId:'a',sourceActionId:null,
    timeMs:2000,sourceSequencePath:[100,3,1,0],sourcePolicy:'source-player-switch-lifecycle-reference'};
  const r=createCnEquipmentEventRuntime({scenario:s,catalog,activationsByActor:new Map([['a',[activation(p),activation(q)]],['b',[activation(p)]]]),
    packets:new Map(),nativeFieldExitEvents:[fieldExit],nativeSwitchEvents:[entry]});
  const commands=[];
  for(const [owner,profile]of [['a',p],['a',q],['b',p]])commands.push(...r.dispatch({id:`init-${owner}-${profile.skillEntryId}`,
    kind:'skill-initialization',skillEntryId:profile.skillEntryId,ownerActorId:owner,sourceActionId:null,
    sourcePolicy:'preloaded-source-declared-reference',timeMs:0,sourceSequencePath:[0,0],battleTimeSeconds:0}).commands);
  return {s,r,fieldExit,entry,commands};
}
const active=(commands,actorId,timeMs,path)=>resolveActiveEffectsAt(createEffectRuntimeTimeline({
  scenario:{time:{durationMs:4000},actors:[{id:'a'},{id:'b'}],actions:[],enemy:{id:'boss'}},generatedCommands:commands}),timeMs,
  {targetKind:'actor',targetId:actorId,calculatorOnly:true,...(path?{settlingSourceSequencePath:path}:{})});

it('projects actual source departure, not the switch input or unfinished exit',()=>{
  const s={actors:[{id:'a'},{id:'b'}]};
  expect(resolveCnHeroFieldExitEvents({scenario:s,stepMs:20,playerSwitchExits:{exits:[{actorId:'a',requestId:'out',timeMs:1000,entityLeft:false}]}})).toEqual([]);
  const result=resolveCnHeroFieldExitEvents({scenario:s,stepMs:20,playerSwitchExits:{exits:[{actorId:'a',requestId:'out',timeMs:1000,entityLeft:true,leftAtMs:1200}],
    journal:[{operation:'hero-left',actorId:'a',requestId:'out',timeMs:1200}]}});
  expect(result).toHaveLength(1);expect(result[0]).toMatchObject({timeMs:1200,sourceSequencePath:[60,3,4,0,0]});
});
it('removes only the departing source property at the receiving Hero native update',()=>{
  const {r,fieldExit,commands}=setup(),result=r.dispatch(fieldExit);commands.push(...result.commands);
  expect(result.commands).toHaveLength(1);expect(result.commands[0]).toMatchObject({operation:'remove',sourceActorId:'a',targetId:'a',
    timeMs:1200,sourceSequencePath:[60,4,0,1,0],modifiers:[],sourceIdentity:{clearTrigger:'source-hero-field-exit'}});
  expect(active(commands,'a',1199)).toHaveLength(2);
  expect(active(commands,'a',1200,[60,3,4,0,0])).toHaveLength(2);
  const after=active(commands,'a',1200,[60,4,0,1,0,1]);expect(after).toHaveLength(1);
  expect(after[0].modifiers[0].attributeId).toBe(53);expect(active(commands,'b',1300)).toHaveLength(1);
  r.assertComplete();
});
it('does not invent another initialization when the unchanged Awary passive receives an ordinary entry event',()=>{
  const {r,fieldExit,entry,commands}=setup();commands.push(...r.dispatch(fieldExit).commands);
  expect(r.dispatch(entry).commands).toEqual([]);expect(active(commands,'a',3000)).toHaveLength(1);
  expect(()=>r.dispatch({id:'repeat-init',kind:'skill-initialization',skillEntryId:1901210,ownerActorId:'a',sourceActionId:null,
    sourcePolicy:'preloaded-source-declared-reference',timeMs:0,sourceSequencePath:[0,0]})).toThrow('reinitialization');
});
it('rejects an altered source departure receipt and leaves existing clear-zero properties intact',()=>{
  const {r,fieldExit,commands}=setup();expect(()=>r.dispatch({...fieldExit,timeMs:1180})).toThrow('实际离场回执不一致');
  expect(active(commands,'a',1300)).toHaveLength(2);
});
