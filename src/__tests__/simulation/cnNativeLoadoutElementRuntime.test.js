import {it,expect} from 'vitest';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import stacks from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const snapshot=stacks.sourceSnapshotId,catalog=projectCnPlanningSourceData(effects,snapshot);
const element=id=>stacks.objects.find(o=>o.data.fields.elementConfigId===id);
const gain=(timeMs,id=350,sourceIdentity=element(id).source)=>({id:`gain:${timeMs}:${id}`,actionId:null,actorId:'caster',
 timeMs,sourceSequencePath:[timeMs/20,2],sourceIdentity});

function run({skillId=1901000,level=1,controlled='caster',hp=100,gains=[gain(20)]}={}){
 const profile=catalog.gradeSkills.find(p=>p.skillId===skillId&&p.level===level),
  actorIds=['wearer','caster'],scenario={build:'2160028',sourceSnapshot:{id:snapshot},enemy:{id:'target'},time:{durationMs:26000,fps:60},actions:[],
    actors:[{id:'wearer',initialHp:hp,cnCultivationAttributes:{loadout:{resolvedEffects:[{skillId,skillEntryId:profile.skillEntryId,level,profile}]}}},
      {id:'caster',initialHp:100}]};
 const state=compileCnNativeLayerState({scenario,loadoutElements:{catalog,sourceSnapshotId:snapshot},binding:{
   objects:stacks.objects,formulas:source.formulas,mainSkillLifecycles:[],randomSource:{policy:'seeded-reference',seed:4321},
   playerControlState:{actionPolicy:'source-team-controlled-actions-reference',requests:[],initial:{controlledSlot:actorIds.indexOf(controlled)},
     roster:actorIds.map((actorId,slot)=>({actorId,slot})),worldUpdatePhase:'after-main-before-independent-reference'},
   nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds,
     sourcePlayer:{id:'player',actorIds,initialElementState:'declared-empty',policy:'source-team-controlled-player-no-incoming-reference'},
     updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}
 },bound:{commonMarkGains:gains}});
 const commands=state.commands.filter(c=>c.operation==='apply'&&c.sourceIdentity.nativeElementEventId),
   receipts=state.nativeLoadoutEvents.filter(e=>e.skillId===skillId&&e.nativeElementEventId);
 expect(state.unhandled).toEqual([]);
 return {scenario,profile,state,commands,receipts};
}

it('dispatches one listener per actual Hero copy and caps and refreshes the existing team property',()=>{
 const s=run({gains:[0,20,40,60,80,100,1000].map(t=>gain(t))});
 const timeline=createEffectRuntimeTimeline({scenario:s.scenario,generatedCommands:s.state.commands.filter(c=>c.sourceIdentity.nativeElementEventId)}),
   active=resolveActiveEffectsAt(timeline,2000,{targetKind:'actor',targetId:'wearer',calculatorOnly:true});
 expect(active).toHaveLength(1);expect(active[0].stacks).toBe(5);expect(active[0].modifiers[0].valueRaw).toBe(50);
 expect(timeline.events.some(e=>e.type==='EFFECT_REFRESHED'&&e.stackBefore===5&&e.stackAfter===5&&e.timeMs===1000)).toBe(true);
 expect(timeline.events.filter(e=>e.type==='EFFECT_REMOVED').map(e=>[e.timeMs,e.targetId])).toEqual([[13000,'wearer'],[13000,'caster']]);
 expect(s.state.journal.filter(e=>e.kind==='native-element-expiry'&&e.elementId===19010002&&e.applied)).toHaveLength(2);
 expect(s.commands).toHaveLength(14);
 expect(s.commands.every(c=>c.sourceActionId===null&&c.sourceActorId==='wearer')).toBe(true);
 expect(s.receipts.filter(e=>e.passed)).toHaveLength(7);
 expect(s.receipts.filter(e=>e.passed).every(e=>e.holderKind==='hero'&&e.holderOnField===false&&e.sourceActorId==='caster')).toBe(true);
 expect(s.state.journal.some(e=>e.kind==='native-element-get-event'&&e.holderKind==='player')).toBe(true);
});

it('ignores a common gain without the actual acquisition definition, even with the expected numeric ID',()=>{
 expect(run({gains:[gain(20,350,{...element(350).source,assetPath:'reference/wrong-source.asset'})]}).commands).toEqual([]);
});

for(const [skillId,mark,attribute,bucket,targets] of [
 [1900220,150,229,'dynamicPercent',['wearer','caster']],
 [1900910,350,23,'dynamicExtra',['wearer']],
 [1901000,350,229,'dynamicExtra',['wearer','caster']]
])it.each([1,2,3,4,5])(`binds ${skillId} copy level %i and actual Self or AllHero recipients`,level=>{
 const s=run({skillId,level,controlled:'wearer',gains:[gain(20,mark)]}),
  row=s.profile.overrides[0],expected=Number(row.valueParam.split('|').find(t=>t.startsWith('1#')).slice(2));
 expect(s.commands.map(c=>c.targetId)).toEqual(targets);
 for(const c of s.commands){
   expect(c.modifiers[0]).toMatchObject({attributeId:attribute,bucket});
   expect(c.modifiers[0].valueRaw).toBeCloseTo(expected,0);
   expect(c.sourceIdentity).toMatchObject({skillLevel:level,overrideRowIds:[row.id],nativeElementEventId:s.receipts.find(e=>e.passed).nativeElementEventId});
 }
});

it('checks the actual active wearer and throttles a matching acquisition using the same native event clock',()=>{
 const gains=[gain(20,150),gain(60,150),gain(140,150)];
 const active=run({skillId:1900220,controlled:'wearer',gains});
 expect(active.receipts.filter(e=>e.elementId===150).map(e=>[e.timeMs,e.passed,e.reason??null])).toEqual([
   [20,true,null],[60,false,'cooldown'],[140,true,null]
 ]);
 expect(run({skillId:1900220,gains}).commands).toEqual([]);
 expect(run({skillId:1900220,controlled:'wearer',hp:0,gains}).commands).toEqual([]);
 expect(run({skillId:1900220,controlled:'wearer'}).commands).toEqual([]);
});
