import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199001.json','utf8'));
const node=id=>source.objects.find(row=>row.key===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`);
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:1000,fps:60},
  actors:[{id:'main',characterId:199001},{id:'ally',characterId:101010}],enemy:{id:'boss'},
  actions:[{id:'leave',actorId:'main',skillId:19900122,type:'skill',startMs:0},{id:'ally-skill',actorId:'ally',skillId:10101012,type:'skill',startMs:0}]};
const clock={policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20};
const binding={objects:source.objects,formulas:source.formulas,commonMarkAcquisition:true,simpleCommonAcquisition:true,
  randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',
    sourceSnapshotId:source.sourceSnapshotId,actorIds:['main','ally'],initialWindCount:0,initialFireCount:0,
    initialCommonCounts:Object.fromEntries(['fire','thunder','ice','dark','wood','earth','water','light'].map(key=>[key,0])),
    sharedMarkClock:clock,updateClock:clock,runtimeElementCatalog:source.runtimeElementDependencies,
    sourceLight:{policy:'source-native-after-damage-reference',controlPolicy:'source-team-controlled-actions-reference',initialClockPolicy:'fresh-zero-interval-reference',targetSeed:12345}}};
const special=timeMs=>({id:`special-${timeMs}`,element:node(199001260),actorId:'main',actionId:'leave',nativeSkillId:19900122,
  timeMs,sourceSequencePath:[timeMs/20,2,0],selfHeroGrade:0,sourceHeroGrade:0});
const gain=(id,order,amount=5)=>({id:`initial-${id}`,element:resolveCnCommonStackSource(node(id)).element,sourceIdentity:node(id).source,
  actorId:'ally',actionId:'ally-skill',amount,timeMs:0,sourceSequencePath:[0,1,order]});
it('does not invent the initial player record when no Stack has ever been acquired',()=>{
  const result=compileCnNativeLayerState({scenario,binding,bound:{nativeSpecialStackApplications:[special(100)]}});
  expect(result.unhandled).toEqual([]);expect(result.commonMarkGains).toEqual([]);
  expect(result.journal.find(row=>row.kind==='native-special-stack')).toMatchObject({recentElementId:0});
});
it('reads the same-player ally acquisition rather than only the leaving hero stock',()=>{
  const result=compileCnNativeLayerState({scenario,binding,bound:{commonMarkGains:[gain(750,0,2)],nativeSpecialStackApplications:[special(100)]}});
  expect(result.commonMarkGains).toMatchObject([{element:'wind',amount:1,recordPlayerResonance:false,actorId:'main'}]);
  expect(result.journal.find(row=>row.kind==='native-special-stack')).toMatchObject({recentElementId:750,comparisonCount:2,comparisonPassed:false});
});
it('records a capped positive merge as the latest Add even when the held count does not increase',()=>{
  const capped={...gain(150,2,1),id:'capped-fire',timeMs:40,sourceSequencePath:[2,1,0]};
  const result=compileCnNativeLayerState({scenario,binding,bound:{commonMarkGains:[gain(150,0),gain(750,1,2),capped],
    nativeSpecialStackApplications:[special(100)]}});
  expect(result.journal.find(row=>row.kind==='native-special-stack')).toMatchObject({recentElementId:150,comparisonCount:5,comparisonPassed:true});
});
it('executes the only non-full random light with skill zero and does not let the paused wind repeat replace its record',()=>{
  const initial=[150,250,350,450,550,650,850,750].map((id,index)=>gain(id,index));
  const result=compileCnNativeLayerState({scenario,binding,bound:{commonMarkGains:initial,nativeSpecialStackApplications:[special(100),special(200)]}});
  expect(result.unhandled).toEqual([]);
  expect(result.commonMarkGains.map(row=>[row.element,row.nativeSkillId,row.recordPlayerResonance])).toEqual([
    ['light',0,undefined],['wind',19900122,false],['light',19900122,false]]);
  expect(result.journal.filter(row=>row.kind==='native-special-stack')).toMatchObject([
    {recentElementId:750,comparisonPassed:true,candidates:[950],selectedElementId:950},
    {recentElementId:950,comparisonPassed:false,comparisonCount:1}]);
});
