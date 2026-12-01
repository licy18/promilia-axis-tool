import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import source from '../../../fixtures/client-intake/cn-after-skill-souls-2451868.json';
import commonSource from '../../../fixtures/client-intake/cn-common-souls-2451868.json';
import {resolveCnActorAfterSkillEvents} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const s={time:{durationMs:20000},enemy:{id:'boss'},actors:[{id:'a'},{id:'b'}],
  actions:[{id:'E',actorId:'a',type:'skill',sourceSlot:2,startMs:0,endMs:5000},
    {id:'H',actorId:'a',type:'skill',sourceSlot:1,startMs:1000,endMs:10000}]};
const life=(extra={})=>({actionId:'E',actorId:'a',skillId:10101012,playerStopApplied:true,
  stoppedAtMs:1000,stopSourceSequencePath:[50,3,1],termination:'source-natural-end',...extra});
const event=(extra={})=>({...resolveCnActorAfterSkillEvents({scenario:s,lifecycles:[life()]})[0],
  ownerActorId:'a',sourceActionId:'E',sourcePolicy:'source-main-player-stop-reference',
  battleTimeSeconds:1,skillTags:[3],...extra});
function setup(entry=1900660,events=[event()],profile=null){
  const p=profile??source.profiles.find(p=>p.skillEntryId===entry&&p.level===1),
    catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[p]},
    a={skillId:p.skillId,skillEntryId:p.skillEntryId,subSkillId:p.subSkillId,level:1,profile:p};
  return createCnEquipmentEventRuntime({scenario:s,catalog,packets:new Map(),
    activationsByActor:new Map([['a',[a]]]),nativeSkillEvents:new Map(events.map(e=>[e.id,e]))});
}
const active=(commands,timeMs,path)=>resolveActiveEffectsAt(createEffectRuntimeTimeline({scenario:s,generatedCommands:commands}),timeMs,
  {targetKind:'actor',targetId:'a',calculatorOnly:true,...(path?{settlingSourceSequencePath:path}:{})});

it('shares genuine natural and cancelled stops without creating an AfterSkill at an observation cutoff',()=>{
  const lives=[life(),life({actionId:'H',skillId:10101010,termination:'source-next-skill',stoppedAtMs:2000,
    stopSourceSequencePath:[100,3,1]}),life({actionId:'unfinished',playerStopApplied:false,stoppedAtMs:20000})];
  const events=resolveCnActorAfterSkillEvents({scenario:s,lifecycles:lives});
  expect(events.map(e=>[e.actionId,e.timeMs,e.skillSlot,e.termination])).toEqual([
    ['E',1000,2,'source-natural-end'],['H',2000,1,'source-next-skill']]);
  expect(()=>resolveCnActorAfterSkillEvents({scenario:s,lifecycles:[life({stopSourceSequencePath:undefined})]})).toThrow('实际停止');
});
it('starts the actual Companion heavy-only property at the stop sequence, then expires after fifteen seconds',()=>{
  const e=event(),r=setup(),result=r.dispatch(e),commands=result.commands;
  expect(commands).toHaveLength(1);expect(commands[0]).toMatchObject({timeMs:1000,durationMs:15000,targetId:'a',
    modifiers:[{attributeId:21,bucket:'dynamicExtra',valueRaw:1050,propertyTags:[301]}],
    sourceIdentity:{nativeSkillStopEventId:e.id,stoppedSkillId:10101012,stoppedSkillSlot:2}});
  expect(active(commands,1000,[50,3,0])).toEqual([]);
  expect(active(commands,1000,[50,3,2])).toHaveLength(1);
  expect(active(commands,15999)).toHaveLength(1);expect(active(commands,16000)).toEqual([]);r.assertComplete();
});
it.each(['unbound','time','owner','skill','tags'])('rejects a fabricated or changed %s stop receipt',kind=>{
  const e=event(),r=setup(),bad={...e};
  if(kind==='unbound')bad.id='button-ended';
  if(kind==='time')bad.timeMs=999;
  if(kind==='owner')bad.ownerActorId='b';
  if(kind==='skill')bad.skillId=10101013;
  if(kind==='tags')bad.skillTags=[2];
  expect(()=>r.dispatch(bad)).toThrow('实际主技能停止回执');
});
it('does not match an actual heavy-skill stop to the Companion E tag condition',()=>{
  const e=event({sourceActionId:'H',actionId:'H',skillId:10101010,skillTags:[2]}),r=setup(1900660,[e]);
  expect(r.dispatch(e).commands).toEqual([]);r.assertComplete();
});
it('keeps the source four-stack weakness effect separate from HP and refreshes it on successive heavy stops',()=>{
  const events=Array.from({length:5},(_,i)=>event({id:`H-stop-${i}`,actionId:'H',sourceActionId:'H',skillId:10101010,
    skillSlot:1,skillTags:[2],timeMs:(i+1)*1000,battleTimeSeconds:i+1,sourceSequencePath:[(i+1)*50,3,1]})),
    r=setup(1900480,events),commands=events.flatMap(e=>r.dispatch(e).commands);
  expect(commands).toHaveLength(5);expect(commands.every(c=>c.modifiers.length===1&&c.modifiers[0].attributeId===222&&c.modifiers[0].scaleWithStacks)).toBe(true);
  expect(active(commands,5001)[0].stacks).toBe(4);expect(active(commands,9999)[0].stacks).toBe(4);
  expect(active(commands,10000)).toEqual([]);r.assertComplete();
});
it.each([[4,[3],true],[3,[4],true],[4,[4],true],[3,[3],false]])('keeps native slot %s OR tags %j for Ancient Key',(skillSlot,skillTags,passed)=>{
 const p=commonSource.ancientKeyProfiles.find(p=>p.level===1),raw=commonSource.objects.find(o=>o.data.fields.elementConfigId===19009301).data.fields,
  e=event({skillSlot,skillTags}),r=setup(1900930,[e],p);
 expect(p.rules[0].conditionMode).toBe(raw.triggerConditionType.rawValue);expect(p.rules[0].conditionMode).toBe(1);
 expect(p.rules[0].conditions).toEqual(raw.triggerConditionList.map(c=>c.fields));
 const result=r.dispatch(e);expect(result.commands.length).toBe(passed?2:0);
 if(passed)expect(result.commands.every(c=>c.durationMs===20000&&c.modifiers[0].attributeId===229&&c.modifiers[0].valueRaw===56)).toBe(true);
 r.assertComplete();
});
it('requires a real integer slot for the native slot condition',()=>{
 const p=commonSource.ancientKeyProfiles[0],e=event({skillSlot:undefined}),r=setup(1900930,[e],p);
 expect(()=>r.dispatch(e)).toThrow('实际AfterSkill停止槽位');
});
it('rejects changing the bound slot even when the ultimate tag matches',()=>{
 const p=commonSource.ancientKeyProfiles[0],e=event({skillSlot:4,skillTags:[4]}),r=setup(1900930,[e],p);
 expect(()=>r.dispatch({...e,skillSlot:3})).toThrow('实际主技能停止回执');
});
it('compiles the actual OR slot source only for AfterSkill and keeps malformed slot clauses pending',()=>{
 const code=String.raw`import copy,importlib.util,json,sys
from pathlib import Path
sys.dont_write_bytecode=True
root=Path.cwd();sys.path.insert(0,str(root/'scripts'))
spec=importlib.util.spec_from_file_location('equipment_slot_test',root/'scripts/client-equipment-effects.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
data=json.loads((root/'fixtures/client-intake/cn-common-souls-2451868.json').read_text('utf8'))
objects=[o for o in data['objects'] if o['data']['fields'].get('elementConfigId') in (19009301,19009302)]
rows=[]
for event_type,slot in [(6,4),(5,4),(6,-1)]:
    nodes=copy.deepcopy(objects);trigger=next(o['data']['fields'] for o in nodes if o['source']['type']=='ConfigTTriggerElementParams')
    trigger['triggerParam1']=event_type;trigger['triggerConditionList'][0]['fields']['conditionParam2']=slot
    result=module.compile_effects({'build':'2160028','sets':[{'setId':None,'skillId':1900930,'objects':nodes}]})['sets'][0]
    rows.append({'supported':result['supported'],'mode':result['rules'][0]['conditionMode'] if result['rules'] else None,'reasons':[i['reason'] for i in result['issues']]})
print(json.dumps(rows))`;
 const rows=JSON.parse(execFileSync('python',['-c',code],{encoding:'utf8',windowsHide:true,
  env:{...process.env,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'}}));
 expect(rows[0]).toEqual({supported:true,mode:1,reasons:[]});
 expect(rows[1].supported).toBe(false);expect(rows[1].reasons).toContain('condition-semantics');
 expect(rows[2].supported).toBe(false);expect(rows[2].reasons).toContain('condition-semantics');
});
