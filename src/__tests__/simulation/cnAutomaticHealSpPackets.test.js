import {it,expect} from 'vitest';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import catalog from '../../data/cnPlanningLoadoutEffects.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

function compile({performer='healer',admitted=true}={}){
 const element=structuredClone(raw.objects.find(o=>o.data.fields.elementConfigId===112002041));
 if(!admitted){
  const f=element.data.fields;f.formulaParams.fields.formulaParamValues[6]=f.functionParams[6]=0;
 }
 const profile=catalog.gradeSkills.find(p=>p.skillId===1901150&&p.level===1),
  actors=[{id:'healer',cnCultivationAttributes:{loadout:{resolvedEffects:[{skillEntryId:1901150,skillId:1901150,level:1,profile}]}}},{id:'recipient'}],
  target=performer==='healer'?'recipient':'healer',
  times=[0,0,5980,6000,12000],scenario={build:'2160028',sourceSnapshot:{id:raw.sourceSnapshotId},
   time:{durationMs:13000,fps:60},enemy:{id:'boss'},actions:[],actors};
 return compileCnNativeLayerState({scenario,loadoutElements:{catalog},binding:{objects:[element],formulas:raw.formulas,
  nativeActorHealing:true,randomSource:{policy:'seeded-reference',seed:123},nativeLayerState:{
   policy:'declared-empty-source-effect-reference',sourceSnapshotId:raw.sourceSnapshotId,actorIds:actors.map(a=>a.id),
   updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:raw.sourceSnapshotId}}},
  bound:{nativeHealingApplications:times.map((timeMs,i)=>({id:`heal${i}`,actorId:performer,actionId:null,
   timeMs,sourceSequencePath:[timeMs/20,2,i],targetEntityId:target,element,randomSample:5000,nativeSkillId:0}))}});
}
it('uses one native listener for autonomous healing, with exact interval, no duplicate and real targets',()=>{
 const r=compile();
 expect(r.unhandled).toEqual([]);
 expect(r.nativeSpApplications.map(p=>[p.timeMs,p.nativeAfterHeal.hitKey])).toEqual([[0,'heal0'],[6000,'heal3'],[12000,'heal4']]);
 expect(r.nativeSpApplications.every(p=>p.actionId===null&&p.actorId==='healer'&&p.resourceReceiverActorId==='healer'&&
  p.nativeAfterHeal.healerEntityId==='healer'&&p.nativeAfterHeal.targetEntityId==='recipient')).toBe(true);
 expect(r.nativeLoadoutEvents.map(e=>e.passed)).toEqual([true,false,false,true,true]);
});
it('uses the performing entity, not whoever happens to receive the heal',()=>{
 const r=compile({performer:'recipient'});
 expect(r.healingApplications).toHaveLength(5);
 expect(r.nativeSpApplications).toEqual([]);
});
it('never schedules recovery for healing rejected by the source formula',()=>{
 const r=compile({admitted:false});
 expect(r.healingApplications).toEqual([]);
 expect(r.nativeSpApplications).toEqual([]);
 expect(r.nativeLoadoutEvents).toEqual([]);
});
