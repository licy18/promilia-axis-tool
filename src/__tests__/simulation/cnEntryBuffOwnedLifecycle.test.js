import {it,expect} from 'vitest';
import native from '../../../fixtures/client-intake/cn-entry-buff-soul-2451868.json';
import hero from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import catalog from '../../data/cnPlanningLoadoutCatalog.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

function run(applications=[['a',0,1],['a',4000,1]]){
 const snapshot=hero.sourceSnapshotId,actors=['a','b'].map(id=>({id,characterId:id==='a'?111001:107003})),
  scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:16000,fps:60},actors,enemy:{id:'boss'},
    actions:actors.map(a=>({id:a.id,actorId:a.id,type:'skill',skillId:11100121,startMs:0}))},
  parent=native.records.find(o=>o.source.type==='ConfigTBuffElementParams'),
  rows=catalog.tables.skillsub_ele_value.filter(r=>r.skillId===1900110),definition=catalog.tables.skill.find(r=>r.id===1900110),
  state=compileCnNativeLayerState({scenario,binding:{objects:native.records,formulas:hero.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:actors.map(a=>a.id),
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeBuffApplications:applications.map(([actorId,timeMs,level],index)=>({id:`parent${index}`,actorId,actionId:actorId,
      timeMs,element:parent,sourceSequencePath:[timeMs/20,2,index],randomSample:5000,propertyChildSamples:{'injectElementDataList:0':5000},
      loadoutActivation:{skillId:1900110,skillEntryId:1900110,level,displayName:'充能时间',
        profile:{overrides:rows.filter(r=>r.level===level),nativeOwnedBuff:{policy:'source-self-owned-buff-before-skill-reference'}}},
      ownedLevelParameters:{action:{skillId:1900110},rows,skillDefinition:definition,owned:{complete:true,levels:{1900110:level}}}}))}});
 const count=(actorId,id,timeMs,path=[timeMs/20,9])=>state.resolveProperty({actorId,timeMs,sourceSequencePath:path,
   parameters:[0,0,0,0,0,0,0,0,0,id],item:{elementType:1,targetType:1,typeInt:-1,customInt:-9,prefix:1,isFilter:0}});
 return {state,count};
}
it('covers the old parent and child, ignores its old expiry and removes the refreshed child at the native boundary',()=>{
 // Explicit source Buff applications verify ownership; public star-carry
 // release/cooldown eligibility is verified through the team planning core.
 const {state,count}=run();expect(state.unhandled).toEqual([]);
 expect(count('a',19001002,1000)).toBe(1);expect(count('a',19001002,6020)).toBe(1);
 expect(count('a',19001002,10020,[501,1])).toBe(1);expect(count('a',19001002,10020,[501,5])).toBe(0);
 expect(state.journal.some(e=>e.reason==='superseded-element-expiry')).toBe(true);
 expect(state.journal.filter(e=>e.kind==='native-property-layer-injection').map(e=>e.valueRaw)).toEqual([1350,1350]);
});
it('binds independent owner levels for the same raw graph without replacing the shared source leaf',()=>{
 const {state,count}=run([['a',0,1],['b',1000,5]]);expect(state.unhandled).toEqual([]);
 expect(state.journal.filter(e=>e.kind==='native-property-layer-injection').map(e=>[e.actorId,e.valueRaw,e.levelBinding.effectiveLevel]))
  .toEqual([['a',1350,1],['b',2700,5]]);
 expect(count('a',19001002,6020,[301,5])).toBe(0);expect(count('b',19001002,6020,[301,5])).toBe(1);
 expect(count('b',19001002,7020,[351,5])).toBe(0);
 expect(native.records.find(o=>o.source.type==='ConfigTChangePropertyElementParams').data.fields.formulaParams.fields.formulaParamValues[0]).toBe(8930);
});
