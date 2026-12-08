import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import cachedLoadout from '../../data/cnPlanningLoadoutCatalog.json';
import cachedEffects from '../../data/cnPlanningLoadoutEffects.json';
import {CN_CURRENT_SOURCE_SNAPSHOT_ID,projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {resolveNativeEquipment} from '../../domain/nativeEquipment';
import {compileCnLoadoutAttributes} from '../../simulation/mechanics/cnLoadoutAttributes';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

function run(secondMs,grade=1){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:112002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade},
    actions:[0,secondMs].map((startMs,index)=>createCnPlanningActionDraft({catalog,id:`E${index}`,characterId:112002,skillId:11200212,startMs}))},source));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {result,report:createCnResultReport(result)};
}
it('applies the actual first-grade 118 cooldown modifier to real release admission',()=>{
  const {report,result}=run(20500);
  expect(report.effects.layers).toContainEqual(expect.objectContaining({elementId:112002404,applied:true,valueRaw:expect.any(Number)}));
  expect(report.deltas.some(row=>row.actionId==='E1'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
  expect(result.compilation.scenario.cnPostCounterInputDerivations.find(row=>row.actionId==='E1').chargeCooldown.ready).toBe(true);
  expect(()=>run(19000)).toThrow('来源冷却尚未恢复');
  expect(()=>run(20500,0)).toThrow('来源冷却尚未恢复');
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);

it('verifies source cooldown boundaries and independent gear controls for a client capture',()=>{
  const gear=(id,grade)=>({id,level:15,quality:5,grade});
  // Use the same three equipment bases for the control and the skill-slot
  // modifier. None of these combinations activates a dynamic gear root.
  const plain=[gear(1468711,0),gear(1466711,0),gear(1467611,0)];
  const slotOnly=[gear(1468711,1),gear(1466711,4),gear(1467611,5)];
  const ring=gear(1466411,0);
  const catalog=projectCnPlanningSourceData({...cachedLoadout,effects:cachedEffects},CN_CURRENT_SOURCE_SNAPSHOT_ID);
  const holder=catalog.tables.hero.find(hero=>hero.id===101010);
  const controls=[
    ['control',plain,[0,0]],
    ['115-only',[...plain,ring],[1000,0]],
    ['118-only',slotOnly,[0,1400]],
    ['115-and-118',[...slotOnly,ring],[1000,1400]],
  ].map(([label,nativeEquipment,expected])=>{
    const loadout=resolveNativeEquipment({selections:nativeEquipment,catalog});
    expect(loadout.issues).toEqual([]);expect(loadout.setActivations).toEqual([]);
    expect(loadout.mergedSkillEntries.some(row=>row.dynamic)).toBe(false);
    const attributes=[115,118].map(id=>loadout.attributes.find(row=>row.id===id)?.value??0);
    expect(attributes).toEqual(expected);
    const panel=compileCnLoadoutAttributes({actor:{characterId:holder.id,loadout:{nativeEquipment}},catalog,hero:holder});
    const pending=[115,118].filter((id,index)=>attributes[index]!==0);
    expect(panel.issues.map(row=>[row.code,row.attributeId])).toEqual(pending.map(id=>['loadout-cooldown-execution-pending',id]));
    return {label,nativeEquipment:nativeEquipment.map(item=>({...item,name:catalog.tables.accessory.find(r=>r.id===item.id).displayName})),
      attribute115:attributes[0],attribute118:attributes[1],pending,
      gradeEntries:loadout.mergedSkillEntries.map(({skillEntryId,level})=>({skillEntryId,level}))};
  });
  const planning=createCurrentCnPlanning(),planningCatalog=resolveCnPlanningSource(planning).catalog;
  const baselines=[[xiaoyu,0,16000],[source,0,24000],[source,1,24000]].map(([character,grade,baseMs])=>{
    const characterId=character.bundle.hero.id,skillId=characterId*100+12;
    const input=(times,control=true)=>applyCnBossReleaseScope(createCnCharacterPlanningInput({
      planning,observationMs:39000,teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:control?1:0,initialEnergy:100,grade,maxHp:1e8,targetToughness:1e5,
        ...(control?{nativeLoadout:1,nativeEquipment:plain}:{})},
      actions:times.map((startMs,index)=>createCnPlanningActionDraft({catalog:planningCatalog,id:`E${index}`,characterId,skillId,startMs})),
    },character,control?catalog:undefined));
    const readiness=control=>{
      const request=input([0],control);
      return createCanonicalHeadlessCombatCore({gameData:request.gameData}).previewTimeline(request)
        .report.cooldownReadiness.find(row=>row.inputSkillId===skillId);
    };
    const ready=readiness(true);
    expect(ready.cooldownMs).toBe(baseMs);
    expect(ready.nextReadyAtMs).toBeGreaterThan(ready.fromMs);
    expect(ready.nextReadyAtMs).toBe(readiness(false).nextReadyAtMs);
    const replay=timeMs=>{const request=input([0,timeMs]);return createCanonicalHeadlessCombatCore({gameData:request.gameData}).simulate(request);};
    const rejectedAt=ready.nextReadyAtMs-20;
    expect(()=>replay(rejectedAt)).toThrow('来源冷却尚未恢复');
    const report=createCnResultReport(replay(ready.nextReadyAtMs));
    expect(report.pendingDamageActions).toEqual([]);
    expect(report.deltas.some(row=>row.actionId==='E1'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
    const modifier=report.effects.layers.find(row=>row.elementId===112002404&&row.applied);
    const gradeSourceParam=grade===1?character.gradeSource.objects.find(row=>row.data.fields.elementConfigId===112002404)
      .data.fields.formulaParams.fields.formulaParamValues[0]:0;
    if(grade===1){
      expect(gradeSourceParam).toBe(-1600);
      expect(modifier?.valueRaw).toBeCloseTo(-0.16,6);
    }
    return {characterId,skillId,grade,baseMs,rejectedAt,acceptedAt:ready.nextReadyAtMs,gradeSourceParam,nativeGradeModifierRatio:modifier?.valueRaw??0};
  });
  if(process.env.PROMILIA_CAPTURE_CD_CONTROLS==='1')
    writeFileSync('work/cn-team-switch/static-cooldown-controls-current.json',JSON.stringify({
      sourceSnapshotId:catalog.sourceSnapshotId,scope:'2m fixed target; no Pet, no switch; first passive enabled with 0/0 control gear',
      status:'reference-controls-verified-client-capture-needed',controls,baselines,
      staticFormulaVerified:false,wholeRosterAccepted:false},null,2)+'\n');
},90000);
