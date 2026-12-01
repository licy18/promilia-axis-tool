import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import fixture from '../../../fixtures/client-intake/cn-after-common-souls-2451868.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {createCnNativeLoadoutSkillStopRuntime} from '../../simulation/mechanics/cnAutomaticLoadoutElements';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {createCnAccumulatedConsumeProfile} from '../../simulation/mechanics/cnAccumulatedConsume';
import {bindCnOwnedElementLevelParameters} from '../../simulation/mechanics/cnSpRecovery';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const catalog=projectCnPlanningSourceData({...effects,gradeSkills:effects.gradeSkills.map(p=>
   fixture.profiles.find(f=>f.skillEntryId===p.skillEntryId&&f.level===p.level)??p)},fixture.sourceSnapshotId),
   profile=(entry,level=1)=>fixture.profiles.find(p=>p.skillEntryId===entry&&p.level===level);
it.each([1900240,1900250])('routes the actual normal stop for %i into the existing native element world',entry=>{
 const p=profile(entry),scenario={build:'2160028',sourceSnapshot:{id:fixture.sourceSnapshotId},time:{durationMs:10000},enemy:{id:'boss'},
  actions:[{id:'A',actorId:'wearer',type:'skill',startMs:0,endMs:2000}],actors:[{id:'wearer',initialHp:100,
   cnCultivationAttributes:{loadout:{resolvedEffects:[{skillId:entry,skillEntryId:entry,subSkillId:entry,level:1,profile:p}]}}}]},
   runtime=createCnNativeLoadoutSkillStopRuntime({scenario,binding:{catalog,sourceSnapshotId:fixture.sourceSnapshotId,
    policy:'preloaded-source-declared-reference'}}),
  result=runtime.observeSkillStop({id:'A-stop',kind:'source-actor-after-skill',actorId:'wearer',actionId:'A',eventEntityId:'wearer',
   eventType:6,skillId:10300201,skillSlot:0,timeMs:2000,sourceSequencePath:[100,3,1],termination:'source-natural-end'});
 expect(result.commands).toHaveLength(1);expect(result.commands[0].sourceIdentity.nativeSkillStopEventId).toBe('cn-loadout:A-stop');
 expect(result.commands[0].sourceIdentity.nativeDurationMs).toBe(5000);runtime.assertComplete();
});
for(const entry of [1900240,1900250])it(`uses actual normal stops for ${entry}, caps five layers, refreshes, and expires five seconds after the last stop`,()=>{
 const p=profile(entry),scenario={time:{durationMs:20000},enemy:{id:'boss'},actors:[{id:'wearer'}],
   actions:[{id:'A',actorId:'wearer',type:'skill',startMs:0,endMs:10000}]},
  events=Array.from({length:7},(_,i)=>({id:`stop${i}`,kind:'source-actor-after-skill',eventType:6,
   ownerActorId:'wearer',eventEntityId:'wearer',sourceActionId:'A',skillId:10300201,skillSlot:0,
   skillTags:[1],timeMs:(i+1)*400,battleTimeSeconds:(i+1)*0.4,sourceSequencePath:[(i+1)*20,3,1],
   sourcePolicy:'source-main-player-stop-reference',termination:'source-next-skill'})),
  runtime=createCnEquipmentEventRuntime({scenario,catalog,packets:new Map(),nativeSkillEvents:new Map(events.map(e=>[e.id,e])),
   activationsByActor:new Map([['wearer',[{skillId:entry,skillEntryId:entry,subSkillId:entry,level:1,profile:p}]]])}),
  commands=events.flatMap(e=>runtime.dispatch(e).commands),timeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands}),
  active=t=>resolveActiveEffectsAt(timeline,t,{targetKind:'actor',targetId:'wearer',calculatorOnly:true});
 expect(commands).toHaveLength(7);expect(active(2801)[0].stacks).toBe(5);expect(active(7799)[0].stacks).toBe(5);
 expect(active(7800)).toEqual([]);expect(commands.every(c=>c.modifiers[0].attributeId===(entry===1900240?8:52)&&
   c.modifiers[0].propertyTags.length===0)).toBe(true);runtime.assertComplete();
});
it.each([1,2,3,4,5])('binds both Moon roots and its consumption property to the same owned tier %i',level=>{
 const p=profile(1900240,level),meta=p.nativeAccumulatedConsume,root=fixture.records.find(o=>o.data.fields.elementConfigId===19002408),
  runtime=createCnAccumulatedConsumeProfile({element:root,objects:fixture.records}),child=runtime.children[0],
  bound=bindCnOwnedElementLevelParameters({element:child,action:{skillId:p.skillId},rows:p.overrides,
    skillDefinition:meta.skillDefinition,owned:{complete:true,levels:{[p.skillId]:level}}});
 expect(p.initialElementSources).toHaveLength(2);expect(meta.rootSources.map(s=>s.assetPath)).toEqual([root.source.assetPath]);
 expect(p.rules[0].source.assetPath).toContain('19002401');expect(child.data.fields.elementConfigId).toBe(19002406);
 const row=p.overrides.find(r=>r.elementId===19002406),expected=Number(row.valueParam.split('|')[0].split('#')[1]);
 expect(bound.element.data.fields.formulaParams.fields.formulaParamValues[0]).toBe(expected);expect(bound.overrideRowIds).toEqual([row.id]);
 expect(runtime.onBurst({ownerActorId:'wearer',controlledActorId:'other',elementType:1,oldCount:2,newCount:0}).triggered).toBe(false);
 expect(runtime.onBurst({ownerActorId:'wearer',controlledActorId:'wearer',elementType:3,oldCount:2,newCount:0}).triggered).toBe(false);
 expect(runtime.onBurst({ownerActorId:'wearer',controlledActorId:'wearer',elementType:1,oldCount:2,newCount:0})).toMatchObject({triggered:true,credit:1,totalCount:2});
});
it('refuses to call the Moon graph complete when its separately injected consume root was not bound',()=>{
 const code=`import subprocess,json,sys,tempfile\nfrom pathlib import Path\nroot=Path.cwd()\nwith tempfile.TemporaryDirectory(dir=root/'work') as d:\n out=Path(d)/'profiles.json'\n cmd=[sys.executable,'work/cb3-cn-2302423/build-loadout-effect-profiles.py','--source','work/cn-team-switch/after-common-current-source.json','--entries','1900240','--out',str(out)]\n subprocess.run(cmd,check=True,capture_output=True)\n data=json.loads(out.read_text(encoding='utf-8'))\n print(json.dumps([{'supported':p['supported'],'issues':p['issues']} for p in data['gradeSkills']]))`;
 const rows=JSON.parse(execFileSync('python',['-c',code],{encoding:'utf8'}));expect(rows).toHaveLength(5);
 expect(rows.every(p=>!p.supported&&p.issues.some(i=>i.reason==='injected-root-semantics-pending'))).toBe(true);
});
