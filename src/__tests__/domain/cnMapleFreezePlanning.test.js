import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

it('preserves all Maple native hits and rearms shared light using the actual element clock across Q Cull',async()=>{
  const source=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8')),
    s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source}),planning=createCurrentCnPlanning();
  const catalog=resolveCnPlanningSource(planning).catalog;
  const actions=[0,4100,4580,5420,6100,8880].map((startMs,index)=>createCnPlanningActionDraft({catalog,characterId:199008,
    id:index===0?'E-199008':index===5?'Q-199008':`A-199008-${index-1}`,skillId:index===0?19900812:index===5?19900813:19900801,startMs}));
  const options={planning,actions,teamSlots:[{characterId:199008}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}};
  const preview=await runtime({id:'maple-freeze-preview',kind:'cn-planning',bossScope:true,resultMode:'timeline',options});
  expect(preview.ok,preview.error).toBe(true);
  const result=await runtime({id:'maple-freeze-full',kind:'cn-planning',bossScope:true,resultMode:'full',options});
  expect(result.ok,result.error).toBe(true);const report=result.report;
  const extraKeys=new Set(report.effects.sourceDamageEvents.filter(event=>event.elementId===199008302).map(event=>event.hitKey));
  const hp=report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'),native=hp.filter(delta=>!delta.hitKey.startsWith('cn-mark:')&&!extraKeys.has(delta.hitKey));
  writeFileSync('work/cn-team-switch/maple-chain-freeze-current-proof.json',JSON.stringify({totals:report.totals,
    nativeCount:native.length,nativeHp:native.reduce((sum,delta)=>sum+delta.delta,0),
    extra:hp.filter(delta=>extraKeys.has(delta.hitKey)),marks:hp.filter(delta=>delta.hitKey.startsWith('cn-mark:')),
    light:report.effects.sourceLightHits},null,2)+'\n');
  expect(native).toHaveLength(42);expect(native.reduce((sum,delta)=>sum+delta.delta,0)).toBe(3374);
  expect(hp.filter(delta=>delta.hitKey.startsWith('cn-mark:')).map(delta=>delta.delta)).toEqual([26,26,111,111]);
  expect(report.effects.sourceLightHits.map(hit=>hit.count)).toEqual([1,1,3,3]);
  // Q holds the StackElement's five-second rearm clock. Its direct frame-123
  // hit is too early; the already authored projectile later owns this trigger.
  expect(report.effects.sourceLightHits[2]).toMatchObject({actionId:'Q-199008',timeMs:13560,
    causedByHitKey:'Q-199008:emitter:21:0:bullet:143:3:damage:0',count:3});
  expect(report.totals.enemyHpDamage).toBe(3648+hp.filter(delta=>extraKeys.has(delta.hitKey)).reduce((sum,delta)=>sum+delta.delta,0));
  expect(report.totals.enemyToughnessDamage).toBe(444);expect(report.totals.selfEnergyChange).toBe(-100);
  expect(report.actionCompletions.every(action=>action.missingHitKeys?.length===0)).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
  // Keep the source timing/42 native hits fixed, zeroing only the newly wired
  // 026 ATK amount. The old damage is this counterfactual, not the live result.
  const zero=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
  const property=zero.objects.find(node=>node.data.fields.elementConfigId===199008026).data.fields;
  property.functionParams[0]=0;property.formulaParams.fields.formulaParamValues[0]=0;
  const zeroRuntime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>zero});
  const counterfactual=await zeroRuntime({id:'maple-freeze-zero-atk',kind:'cn-planning',bossScope:true,resultMode:'full',options});
  expect(counterfactual.ok,counterfactual.error).toBe(true);
  const zeroExtraKeys=new Set(counterfactual.report.effects.sourceDamageEvents.filter(event=>event.elementId===199008302).map(event=>event.hitKey));
  const zeroHp=counterfactual.report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'),zeroNative=zeroHp.filter(delta=>!delta.hitKey.startsWith('cn-mark:')&&!zeroExtraKeys.has(delta.hitKey));
  expect(zeroNative.map(({hitKey,timeMs})=>({hitKey,timeMs}))).toEqual(native.map(({hitKey,timeMs})=>({hitKey,timeMs})));
  expect(zeroNative.reduce((sum,delta)=>sum+delta.delta,0)).toBe(3071);
  expect(zeroHp.filter(delta=>delta.hitKey.startsWith('cn-mark:')).map(delta=>delta.delta)).toEqual([24,24,101,101]);
  expect(counterfactual.report.totals.enemyHpDamage).toBe(3321+zeroHp.filter(delta=>zeroExtraKeys.has(delta.hitKey)).reduce((sum,delta)=>sum+delta.delta,0));
  expect(counterfactual.report.totals.enemyToughnessDamage).toBe(444);expect(counterfactual.report.totals.selfEnergyChange).toBe(-100);
  // Keep the previous live mark result as a precise zero-area control.
  const noArea=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
  const areaProperty=noArea.objects.find(node=>node.data.fields.elementConfigId===199008313).data.fields;
  areaProperty.functionParams[0]=0;areaProperty.formulaParams.fields.formulaParamValues[0]=0;
  const noAreaRuntime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>noArea});
  const areaControl=await noAreaRuntime({id:'maple-freeze-zero-area',kind:'cn-planning',bossScope:true,resultMode:'full',options});
  expect(areaControl.ok,areaControl.error).toBe(true);
  const controlMarks=areaControl.report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.startsWith('cn-mark:'));
  expect(controlMarks.map(delta=>delta.delta)).toEqual([26,26,78,78]);
  expect(report.totals.enemyHpDamage-areaControl.report.totals.enemyHpDamage).toBe(66);
  writeFileSync('work/cn-team-switch/maple-world-freeze-area-control-proof.json',JSON.stringify({actual:report,zeroArea:areaControl.report,zeroAttack:counterfactual.report},null,2)+'\n');
  const oldTimes=[0,4100,4580,5300,5920,8580];
  const premature=await runtime({id:'maple-freeze-old',kind:'cn-planning',bossScope:true,resultMode:'full',options:{...options,
    actions:actions.map((action,index)=>({...action,startMs:oldTimes[index]}))}});
  expect(premature).toMatchObject({ok:false});expect(premature.error).toContain('5300ms的普攻输入未经过来源许可窗口');
},30000);
