import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101003.json','utf8'));
const key='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101003133.asset|0';
const scenario={time:{durationMs:2000},actors:[{id:'han',characterId:101003}],enemy:{id:'boss'},
  actions:[{id:'exit',actorId:'han',skillId:10100322,type:'skill',startMs:0}]};
function run({targetType=1,independent=false}={}){
  const objects=source.objects.map(node=>node.key!==key?node:{...node,data:{...node.data,fields:{...node.data.fields,
    targetType:{...node.data.fields.targetType,rawValue:targetType}}}});
  const receipt={id:'own',actorId:'han',actionId:'exit',controlId:10100322,formIndex:0,ordinal:6,frameIndex:57,timeMs:1140,
    sourceSequencePath:[57,2,6],ownInjectionAdmitted:true,
    ...(independent?{independentInstanceId:'independent',injectionTargetActorId:'han',injectionOwnerRouting:'native-owner-or-self'}:{})};
  return bindCnActionLayerInjections({scenario,binding:{catalog:source.programs,objects,formulas:source.formulas,receipts:[receipt],
    gradeByActor:{han:0},nativeLayerState:{policy:'declared-empty-source-effect-reference'},commonMarkAcquisition:true,
    simpleCommonAcquisition:true,randomSource:{policy:'seeded-reference',seed:12345}}});
}
it('rejects the actual Han Own receiver by enemy-camp BeforeExecute while preserving its sibling fire gain',()=>{
  const result=run();expect(result.unhandled).toEqual([]);
  expect(result.elementFilterJournal).toMatchObject([{kind:'source-own-before-execute-rejected',elementId:101003133,sourceKey:key,
    actorId:'han',attackerId:'han',executorId:'han',targetType:1,beforeExecuteAccepted:false,physicsExecuted:false}]);
  expect(result.commonMarkGains).toMatchObject([{element:'fire',amount:1,actorId:'han'}]);
});
it('does not discard an ally-target displacement just because it appears in the Own list',()=>{
  const result=run({targetType:2});expect(result.elementFilterJournal).toEqual([]);
  expect(result.unhandled).toContainEqual(expect.objectContaining({type:'ConfigTDisplacementElementParams',sourceKey:key}));
});
it('keeps an independent origin on its existing unresolved routing rather than assuming the Hero receiver',()=>{
  const result=run({independent:true});expect(result.elementFilterJournal).toEqual([]);
  expect(result.unhandled).toContainEqual(expect.objectContaining({type:'ConfigTDisplacementElementParams',sourceKey:key}));
});
