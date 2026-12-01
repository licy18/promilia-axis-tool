import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import starborn from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import loadoutCatalog from '../../data/cnPlanningLoadoutCatalog.json';
import loadoutEffects from '../../data/cnPlanningLoadoutEffects.json';

async function runSharedLightBomb({mark=true,heavyAt=2000,switchAt}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,grade:0};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101003?source:starborn});
 const options={planning,baseline,teamSlots:[{characterId:101003},{characterId:199001}],observationMs:32000,
  actions:[...(mark?[['E',10100312,0]]:[]),['H',10100310,heavyAt],['A-follow',10100301,heavyAt+1060]].map(([id,skillId,startMs])=>
   createCnPlanningActionDraft({catalog,id,characterId:101003,skillId,startMs}))};
 if(switchAt!=null)options.actions.push(createCnPlanningSwitchDraft({catalog,id:'to-ally',actorCharacterId:101003,targetCharacterId:199001,startMs:switchAt}));
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);
 return result.report;
}
const bombConditionRows=report=>report.effects.targetElements.filter(row=>row.kind==='target-element-admission'&&[101003110,101003111].includes(row.elementId));

it('admits both marked bomb stages even when the team enables shared Light',async()=>{
 const report=await runSharedLightBomb();
 expect(report.summonedItems.filter(item=>[480124,480125].includes(item.unitId)).map(item=>item.timeMs)).toEqual([2520,3580]);
 expect(report.effects.targetElements.some(row=>row.elementId===101003079&&row.kind==='target-buff-apply'&&row.timeMs<2560)).toBe(true);
 const hits=report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage');
 expect(['H','A-follow'].map(id=>hits.filter(hit=>hit.actionId===id).length)).toEqual([9,11]);
 expect(report.rejectedDamageHits.filter(hit=>[101003110,101003111].includes(hit.elementId))).toEqual([]);
 expect(bombConditionRows(report)).toHaveLength(10);
 expect(bombConditionRows(report).every(row=>row.admissionPolicy==='source-ordered-damage-admission-reference'&&
  row.evaluation.trace[0].value===1&&row.admitted)).toBe(true);
 expect(report.effects.summonTriggers.filter(row=>[101003154,480125001].includes(row.triggerElementId))
  .map(row=>[row.triggerElementId,row.elementId,row.timeMs,row.targetActorId])).toContainEqual([480125001,150,3660,'actor-101003']);
 expect(report.pendingDamageActions).toEqual([]);
},60000);

it.each([{mark:false},{mark:true,heavyAt:13000}])('does not admit a bomb without a live fireworks mark (%o)',async options=>{
 const report=await runSharedLightBomb(options);
 expect(report.summonedItems.filter(item=>[480124,480125].includes(item.unitId))).toHaveLength(2);
 const rows=bombConditionRows(report);
 expect(rows).toHaveLength(10);
 expect(rows.every(row=>row.evaluation.trace[0].value===0&&!row.admitted)).toBe(true);
 if(options.mark)expect(report.effects.targetElements).toContainEqual(expect.objectContaining({
  kind:'target-element-remove',elementId:101003079,timeMs:11840,reason:'source-lifetime'}));
 expect(report.effects.summonTriggers.some(row=>[101003154,480125001].includes(row.triggerElementId))).toBe(false);
},60000);

it('gives the late fire mark to the actual incoming actor after the second bomb has spawned',async()=>{
 const report=await runSharedLightBomb({switchAt:3600});
 expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-ally',accepted:true}));
 expect(report.summonedItems).toContainEqual(expect.objectContaining({unitId:480125,timeMs:3580}));
 expect(report.effects.summonTriggers).toContainEqual(expect.objectContaining({triggerElementId:480125001,elementId:150,
  timeMs:3660,targetActorId:'actor-199001'}));
 expect(report.pendingDamageActions).toEqual([]);
},60000);

const bombLoadout=[{id:1372411,grade:3},{id:1466711,grade:0},{id:1466811,grade:0},{id:1370311,grade:3},{id:1371611,grade:3}]
 .map(piece=>({...piece,level:0,quality:0}));
const bombWearer='actor-101003', bombIncoming='actor-107002';
async function runBombAgainstShield({shield,zeroEquipment=false}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,grade:0,
   maxHp:1000000,targetDefense:500,targetToughness:100000,targetShieldValue:shield};
 const options={planning,teamSlots:[101003,107002,101008].map(characterId=>({characterId})),baseline,observationMs:36000,
   baselinesByCharacter:{101003:{...baseline,nativeLoadout:1,nativeEquipment:bombLoadout}},actions:[
    cast('shield-mark',101003,10100312,0),cast('shield-bomb',101003,10100310,4000),
    swap('shield-ally',101003,107002,4500),cast('shield-misa-e',107002,10700212,8500),
    swap('shield-back',107002,101003,14000),cast('shield-han-a',101003,10100301,17000),
   ]};
 const effects=zeroEquipment?{...loadoutEffects,nativeElementDefinitions:loadoutEffects.nativeElementDefinitions.map(o=>{
   if(o.data.fields.elementConfigId!==199999151)return o;
   const copy=structuredClone(o),f=copy.data.fields;
   expect(f.formulaParams.fields.formulaParamValues[0]).toBe(120);
   f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })}:loadoutEffects;
 const sources={101003:source,107002:misa,101008:pepe};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources[id],loadLoadout:async()=>({...loadoutCatalog,effects})});
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);return result.report;
}
function bombShieldProof(report,name){
 if(!process.env.PROMILIA_CAPTURE_BOMB_SHIELD)return;
 writeFileSync(`work/cn-team-switch/han-bomb-shield-${name}.json`,JSON.stringify({
   team:report.teamSwitches,items:report.summonedItems,shield:report.enemyShields,completions:report.actionCompletions,
   callbacks:report.effects.summonTriggers,gear:report.effects.equipment.filter(e=>e.skillEntryId===1001),
   gearLayers:report.effects.layers.filter(e=>e.elementId===199999151),life:report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1001),
   deltas:report.deltas,unhandled:{actionEffects:report.unhandled.actionEffects,targetEffects:report.unhandled.targetEffects},
   pending:report.pendingDamageActions,totals:report.totals,wholeRosterAccepted:false,
 },null,2)+'\n');
}
function expectBombReceiptOrder(report,expectedHp){
 expect(report.pendingDamageActions).toEqual([]);
 expect(report.teamSwitches.requests.map(row=>row.accepted)).toEqual([true,true]);
 const callbacks=report.effects.summonTriggers.filter(row=>row.triggerElementId===101003154);
 expect(callbacks.filter(row=>row.elementId===480124006).map(row=>row.targetActorId)).toEqual([bombIncoming]);
 expect(callbacks.filter(row=>row.elementId===101003205).map(row=>row.targetActorId)).toEqual([bombWearer,bombIncoming,'actor-101008']);
 const hitKey=callbacks[0].causedByHitKey,hp=report.deltas.find(d=>d.hitKey===hitKey&&d.trackKey==='enemyHpDamage');
 expect(hp).toMatchObject({delta:expectedHp,actorId:bombWearer,actionId:'shield-bomb'});
 const receipts=report.effects.equipment.filter(e=>e.skillEntryId===1001&&e.hitKey===hitKey);
 expect(receipts).toEqual([expect.objectContaining({actorId:bombWearer,skillEntryId:1001,eventType:2,hitKey,passed:true})]);
 for(const callback of callbacks)expect(compareSourceSequencePaths(callback.sourceSequencePath,receipts[0].sourceSequencePath),
   `Item effect ${callback.elementId} must finish before forwarding the same damage to its Source`).toBeLessThan(0);
 expect(report.actionCompletions.find(row=>row.actionId==='shield-bomb')).toMatchObject({missingHitKeys:[]});
 return hitKey;
}
it('settles both the original and equipped bomb owner callbacks on a completely absorbed off-field hit',async()=>{
 const report=await runBombAgainstShield({shield:1000000}),neutral=await runBombAgainstShield({shield:1000000,zeroEquipment:true});
 bombShieldProof(report,'full');bombShieldProof(neutral,'zero-equipment');
 const key=expectBombReceiptOrder(report,0);expect(expectBombReceiptOrder(neutral,0)).toBe(key);
 expect(report.enemyShields.history.find(row=>row.hitKey===key)).toMatchObject({remainingDamage:0,requestedDamage:102});
 const demands=(r,actionId)=>r.deltas.filter(d=>d.actionId===actionId&&d.trackKey==='enemyHpDamage').map(hit=>
   r.enemyShields.history.find(row=>row.hitKey===hit.hitKey)?.requestedDamage);
 expect(demands(report,'shield-misa-e')).toEqual(demands(neutral,'shield-misa-e'));
 expect(demands(report,'shield-han-a')[0]).toBeGreaterThan(demands(neutral,'shield-han-a')[0]);
 expect(report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1001).every(e=>e.targetId===bombWearer)).toBe(true);
 expect(report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
},90000);
it('keeps the same Item and Source phases when the triggering off-field hit breaks the Boss shield',async()=>{
 const report=await runBombAgainstShield({shield:850});bombShieldProof(report,'break');
 const key=expectBombReceiptOrder(report,50);
 expect(report.enemyShields.history.find(row=>row.hitKey===key)).toMatchObject({
   requestedDamage:102,remainingDamage:50,before:[expect.objectContaining({remaining:52})],
   after:[expect.objectContaining({remaining:0})]});
},60000);
it('executes the actual heavy bomb through the existing common Item program',()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101003}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100},
  actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:101003,skillId:10100310,startMs:0})]},source));
 const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),compiled=core.compile(input);
 const nodes=new Map([...input.cnCombatContract.actionLayerBindings.objects,...source.summonSource.objects].map(o=>[o.key,o]));
 const binding={...input.cnCombatContract.actionLayerBindings,objects:[...nodes.values()]},diagnostics=[];
 for(const id of [101003205,480124006]){const element=[...nodes.values()].find(o=>o.data.fields.elementConfigId===id);
  const event={id:'preflight-'+id,actorId:'actor-101003',actionId:'H',timeMs:0,sourceSequencePath:[0],element,randomSample:0,
   propertyChildSamples:Object.fromEntries((element.data.fields.injectElementDataList??[]).map((_,i)=>['injectElementDataList:'+i,0]))};
  try{const state=compileCnNativeLayerState({scenario:compiled.scenario,binding,bound:element.source.type==='ConfigTBuffElementParams'?{nativeBuffApplications:[event]}:{nativePropertyApplications:[event]}});
   diagnostics.push({id,unhandled:state.unhandled});}catch(error){diagnostics.push({id,error:error.message});}
 }
 const report=createCnResultReport(core.simulate(compiled));
 writeFileSync('work/cn-team-switch/han-bomb-first-diagnostic.json',JSON.stringify({diagnostics,items:report.summonedItems,
  own:report.unhandled.actionEffects,totals:report.totals},null,2)+'\n');
 expect(report.summonedItems.some(item=>item.unitId===480124)).toBe(true);
 expect(report.unhandled.actionEffects.some(row=>row.sourceKey==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101003103.asset|0')).toBe(false);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it.each([[2,0],[3,0],[3,1],[3,6]])('keeps the bomb and routes the real %i-member party callbacks at grade %i',async(size,grade)=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:1,initialEnergy:100};
 const actions=[[10100312,0,'E'],[10100310,4000,'H']].map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:101003,skillId,startMs}));
 const target=size===3?107002:101008,ids=[101003,101008,...(size===3?[107002]:[])];
 actions.push(createCnPlanningSwitchDraft({catalog,id:'to-ally',actorCharacterId:101003,targetCharacterId:target,startMs:4500}));
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101003?source:id===101008?pepe:misa});
 const options={planning,actions,teamSlots:ids.map(characterId=>({characterId})),baseline,
  baselinesByCharacter:Object.fromEntries(ids.map(id=>[id,{...baseline,grade:id===101003?grade:0,firstPassiveStartup:id===101003?1:0}]))};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 const report=result.report;writeFileSync(`work/cn-team-switch/han-bomb-switch-callback-team${size}-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
 expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-ally',accepted:true}));
 const bomb=report.summonedItems.find(item=>item.unitId===480124);expect(bomb).toBeDefined();expect(bomb.timeMs).toBeGreaterThan(4500);
 expect(bomb.destructionReason).toBe('source-lifetime');expect(bomb.playerStopped).toBe(true);
 const callbacks=report.effects.summonTriggers.filter(row=>row.triggerElementId===101003154);
 expect(callbacks.filter(row=>row.elementId===101003205).map(row=>row.targetActorId)).toEqual(ids.map(id=>'actor-'+id));
 expect(callbacks.filter(row=>row.elementId===480124006).map(row=>row.targetActorId)).toEqual(['actor-'+target]);
 expect(report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===101003205&&row.applied&&
   row.receiverPolicy==='source-summon-after-damage-local-party-reference')
  .map(row=>row.targetEntityId)).toEqual(ids.map(id=>'actor-'+id));
 expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-property-layer-injection',elementId:480126003,targetEntityId:'actor-'+target,applied:true}));
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('keeps the already implemented bomb executable when an ordinary second hero is present',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101003?source:pepe});
 const options={planning,teamSlots:[{characterId:101003},{characterId:101008}],baseline,
  baselinesByCharacter:{101003:baseline,101008:{...baseline,firstPassiveStartup:0}},
  actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:101003,skillId:10100310,startMs:0})]};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);
 writeFileSync('work/cn-team-switch/han-bomb-team-first-diagnostic.json',JSON.stringify({items:result.report.summonedItems,
  own:result.report.unhandled.actionEffects,pending:result.report.pendingDamageActions,totals:result.report.totals},null,2)+'\n');
 expect(result.report.summonedItems.some(item=>item.unitId===480124)).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
 const complete=result.report.actionCompletions.find(row=>row.actionId==='H');expect(complete.expectedHitCount).toBeGreaterThan(1);
 expect(complete.observedHitCount).toBe(complete.expectedHitCount);expect(complete.missingHitKeys).toEqual([]);
},60000);

it('still marks an unimplemented Item source pending even after its carrier Own event was generically bound',async()=>{
 const unsupported=structuredClone(source);unsupported.summonSource.items.find(item=>item.id===480124).itemType=2;
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101003?unsupported:pepe});
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,teamSlots:[{characterId:101003},{characterId:101008}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,grade:0},
  actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:101003,skillId:10100310,startMs:0})]}});
 expect(result.ok,result.error).toBe(true);expect(result.report.summonedItems.some(item=>item.unitId===480124)).toBe(false);
 expect(result.report.pendingDamageActions).toContainEqual(expect.objectContaining({actionId:'H',reason:'summoned-combat-unimplemented',
  sourceKey:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101003103.asset|0'}));
},60000);
