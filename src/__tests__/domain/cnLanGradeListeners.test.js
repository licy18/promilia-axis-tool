import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
it('keeps distinct registered listener injections for the same real grade-six Lan heavy hit',()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101014}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:6,initialEnergy:100},
  actions:[createCnPlanningActionDraft({catalog,id:'lan-heavy',characterId:101014,skillId:10101410,startMs:0})]},source));
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 writeFileSync('work/cn-team-switch/actor-routing-lan-heavy-listeners-result.json',JSON.stringify(report,null,2));
 const requests=report.effects.summonTriggers.filter(row=>row.passed);
 const pairs=requests.filter(row=>requests.some(other=>other.id!==row.id&&other.causedByHitKey===row.causedByHitKey));
 expect(pairs.length).toBeGreaterThanOrEqual(2);
 expect(new Set(pairs.map(row=>row.id)).size).toBe(pairs.length);
 expect(report.totals.enemyHpDamage).toBeGreaterThan(0);expect(report.pendingDamageActions).toEqual([]);
 expect(report.wholeCharacterAccepted).toBe(false);
},30000);

it('refreshes Lan shared Cover mastery and grants her separate Q damage parent to the actual ally',()=>{
 const lan=101014,ally=107002,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const cast=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const actions=[cast('lan-shared-E',lan,10101412,0),cast('lan-shared-Q',lan,10101413,6000),
   createCnPlanningSwitchDraft({catalog,id:'lan-share-to-ally',actorCharacterId:lan,targetCharacterId:ally,startMs:14000}),
   cast('lan-share-active',ally,10700201,18000),cast('lan-share-expired',ally,10700201,44000)];
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100,
   targetDefense:1000,targetToughness:100000,maxHp:1000000};
 const zero={...source,objects:source.objects.map(o=>{
   if(o.data.fields.elementConfigId!==101014142)return o;
   const copy=structuredClone(o),f=copy.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;return copy;
 })};
 const run=lanSource=>{
   const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,actions,observationMs:56000,baseline,
     teamSlots:[{characterId:lan},{characterId:ally}],baselinesByCharacter:{[lan]:{...baseline,grade:2}}},[lanSource,misa]));
   return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 };
 const r=run(source),z=run(zero),rows=x=>x.effects.layers.filter(e=>[101014123,101014139,101014140,101014142].includes(e.elementId));
 const hp=(x,id)=>x.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').map(e=>e.delta);
 if(process.env.PROMILIA_CAPTURE_LAN_SHARED_PARENT)writeFileSync('work/cn-team-switch/lan-shared-parent-cover.json',JSON.stringify({
   actions,rows:rows(r),neutral:rows(z),hits:['lan-share-active','lan-share-expired'].map(id=>({id,actual:hp(r,id),zero:hp(z,id)})),
   pending:r.pendingDamageActions,unhandled:r.unhandled.actionEffects,wholeRosterAccepted:false},null,2)+'\n');
 expect(r.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);
 expect(r.teamSwitches.requests[0].accepted).toBe(true);
 const props=rows(r).filter(e=>e.kind==='native-property-layer-injection'&&e.targetEntityId===`actor-${ally}`);
 expect(props.filter(e=>e.elementId===101014140).map(e=>[e.actionId,e.valueRaw])).toEqual([['lan-shared-E',1000],['lan-shared-Q',1000]]);
 expect(props.filter(e=>e.elementId===101014142).map(e=>[e.actionId,e.valueRaw])).toEqual([['lan-shared-Q',1500]]);
 expect(props.every(e=>e.teamBuff?.copiedToHero)).toBe(true);
 expect(rows(r).filter(e=>e.kind==='native-element-expiry'&&e.elementId===101014139&&e.targetEntityId===`actor-${ally}`)).toHaveLength(1);
 expect(hp(r,'lan-share-active')[0]).toBeGreaterThan(hp(z,'lan-share-active')[0]);
 expect(hp(r,'lan-share-expired')).toEqual(hp(z,'lan-share-expired'));
 expect(r.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(z.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
},90000);
