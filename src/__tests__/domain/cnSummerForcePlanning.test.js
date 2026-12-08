import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import {supportsCnNativeActorPropertySource,compileCnNativeActorPropertyInjection} from '../../simulation/mechanics/cnActorPropertyEffects';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const node=(data,id)=>[...data.objects,...data.gradeSource.objects].find(row=>row.data.fields.elementConfigId===id);
async function run({grade=0,reapply=false,team=false,neutral=false,skillId=10900212}={}){
 const data=neutral?structuredClone(source):source;
 if(neutral){const f=node(data,109002379).data.fields;f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
 const misa=team?JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107002.json','utf8')):null;
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:id=>id===109002?data:misa});
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const cast=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:109002,skillId,startMs});
 const actions=[cast('E',skillId,0)];
 if(team)actions.push(createCnPlanningSwitchDraft({catalog,id:'out',actorCharacterId:109002,targetCharacterId:107002,startMs:6000}));
 const options={planning,observationMs:30000,teamSlots:[{characterId:109002},...(team?[{characterId:107002}]:[])],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:1,initialEnergy:100},actions};
 if(reapply){
  const initial=await worker({id:'observe-E',kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(initial.ok,initial.error).toBe(true);
  const lastHit=Math.max(...initial.report.deltas.filter(row=>row.actionId==='E'&&['enemyHpDamage','enemyToughnessDamage'].includes(row.trackKey)).map(row=>row.timeMs));
  const startMs=initial.report.interruptWindows.filter(row=>row.actionId==='E'&&row.dispatchKind==='stop-current-skill'&&row.inputPermissions.normalAttack)
   .flatMap(row=>row.observedUpdateTimes).filter(time=>time>lastHit).sort((a,b)=>a-b)[0];expect(Number.isSafeInteger(startMs)).toBe(true);
  const ids=Array.from({length:source.roster.characters[0].normalChain.maxInputs},(_,index)=>`a${index}`);
  const chain=await worker({id:'normal-chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
   options:{...options,normalChain:{characterId:109002,startMs,ids}}});expect(chain.ok,chain.error).toBe(true);
  actions.push(...chain.report.normalChainPlan.actions);
 }
 const result=await worker({id:'summer-force',kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);return result.report;
}
it('requires the actual owned parent to cover source clear flags and refuses a different receiver',()=>{
 const property=node(source,109002379),parent=node(source,109002157);
 expect(supportsCnNativeActorPropertySource(property)).toBe(false);expect(supportsCnNativeActorPropertySource(property,1,parent)).toBe(true);
 const changed=structuredClone(parent);changed.data.fields.clearType.rawValue=74;expect(supportsCnNativeActorPropertySource(property,1,changed)).toBe(false);
 expect(()=>compileCnNativeActorPropertyInjection({scenario:{},event:{actorId:'summer',targetEntityId:'other'},element:property,layerCount:1,index:0,ownedParent:parent})).toThrow('同源自身');
 expect(()=>compileCnNativeActorPropertyInjection({scenario:{},event:{actorId:'summer',sourceEntityId:'other'},element:property,layerCount:1,index:0,ownedParent:parent})).toThrow('同源自身');
});
it.each([0,6])('applies real fixed 99 interruption priority and removes it with the 8-second parent, grade %s',async grade=>{
 const report=await run({grade});writeFileSync(`work/cn-team-switch/summer-force113-grade${grade}-proof.json`,JSON.stringify(report,null,2));
 const gain=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===109002379);
 expect(gain).toHaveLength(1);expect(gain[0]).toMatchObject({attributeId:113,valueRaw:99,parentElementId:109002157,applied:true,sourcePolicy:'owned-parent-superset-self-source-reference'});
 expect(gain[0].effectName).toBe('基础打断优先级 固定为 99');
 const parent=report.effects.layers.find(row=>row.kind==='native-element-expiry'&&row.elementId===109002157);
 const removed=report.effects.layers.find(row=>row.kind==='native-owned-property-remove'&&row.elementId===109002379);
 expect(parent).toBeDefined();expect(removed.timeMs).toBe(parent.timeMs);expect(removed.timeMs).toBeLessThan(9000);
 expect(report.effects.layers.some(row=>row.kind==='native-element-expiry'&&row.elementId===109002379)).toBe(false);
 expect(report.unhandled.actionEffects.some(row=>row.elementId===109002157)).toBe(false);expect(report.pendingDamageActions).toEqual([]);
},90000);
it('refreshes the native cover parent on the fifth normal without an old expiry clearing its new property',async()=>{
 const report=await run({grade:6,reapply:true});writeFileSync('work/cn-team-switch/summer-force113-reapply-proof.json',JSON.stringify(report,null,2));
 const gains=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===109002379&&row.applied);
 expect(gains).toHaveLength(2);expect(gains[1].timeMs).toBeLessThan(8000);
 const removals=report.effects.layers.filter(row=>row.kind==='native-owned-property-remove'&&row.elementId===109002379);
 expect(removals).toHaveLength(2);expect(removals[0].timeMs).toBe(gains[1].timeMs);
 const renewedDuration=removals[1].timeMs-gains[1].timeMs;expect(renewedDuration).toBeGreaterThanOrEqual(8000);expect(renewedDuration).toBeLessThan(8040);
 expect(report.pendingDamageActions).toEqual([]);
},90000);
it('clears priority at real owner exit rather than at the switch input',async()=>{
 const report=await run({team:true});writeFileSync('work/cn-team-switch/summer-force113-exit-proof.json',JSON.stringify(report,null,2));
 const exit=report.playerSwitchExits.exits.find(row=>row.actorId==='actor-109002'),removed=report.effects.layers.find(row=>row.kind==='native-owned-property-remove'&&row.elementId===109002379);
 expect(exit.leftAtMs).toBeGreaterThan(6000);expect(removed.timeMs).toBe(exit.leftAtMs);expect(removed.timeMs).toBeLessThan(9000);
},90000);
it('does not turn interruption priority into damage, toughness, SP or HP changes in the no-incoming scene',async()=>{
 const actual=await run(),neutral=await run({neutral:true});
 writeFileSync('work/cn-team-switch/summer-force113-zero-counterfactual.json',JSON.stringify({scope:'379 value zero counterfactual; not current game values',actual,neutral},null,2));
 expect(actual.totals).toEqual(neutral.totals);
 expect(actual.deltas.filter(row=>row.trackKey==='actorHpDamage')).toEqual([]);expect(neutral.deltas.filter(row=>row.trackKey==='actorHpDamage')).toEqual([]);
},90000);
