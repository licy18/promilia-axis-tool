import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';

const read=id=>createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
const sources=[101003,199001,199002,101010].map(read),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function run(main,{held=false,seed=12345,zeroLightRatio=false,zeroCarryAttack=false,ultimateGrade=null,zeroUltimate=false,
  zeroFirstFormula=false,zeroSixUltimate=false,zeroPartyProperty=false,zeroSixFormulaLevel=null}={}){
  const selected=[101003,main,101010].map(id=>sources.find(source=>source.bundle.hero.id===id));
  if(zeroUltimate||zeroFirstFormula||zeroSixUltimate||zeroPartyProperty||zeroSixFormulaLevel!=null){
    const neutral=structuredClone(selected[1]);
    for(const node of [...neutral.objects,...neutral.gradeSource.objects]){
      const id=node.data.fields.elementConfigId;
      if((zeroUltimate&&id===199001263)||(zeroSixUltimate&&id===199001268)){
        node.data.fields.functionParams[0]=0;node.data.fields.formulaParams.fields.formulaParamValues[0]=0;
      }
      if(zeroPartyProperty&&id===199001266)for(const row of node.data.fields.changePeopertyConditionArrayDatas)
        row.fields.changeProperty.fields.functionParams[0]=0;
    }
    if(zeroFirstFormula){
      const skillId=main*100+13,skill=neutral.bundle.skills.find(e=>e.skillId===skillId);
      const clearFirstRank=row=>{row.valueParam=row.valueParam.split('|').map(token=>token==='17#1000'?'17#0':token).join('|');};
      for(const row of neutral.sourceTables.skillsub_ele_value)if(row.skillId===skillId)clearFirstRank(row);
      // Damage packets use the bound effective-level projection of these rows.
      for(const level of skill.effectiveDamageLevels)for(const binding of level.bindings)if(binding.formulaParameters[16]===1000){
        binding.formulaParameters[16]=0;
        for(const row of binding.overrideRows)clearFirstRank(row);
      }
    }
    if(zeroSixFormulaLevel!=null){
      const skill=neutral.bundle.skills.find(e=>e.skillId===main*100+13),
        bindings=skill.effectiveDamageLevels.find(l=>l.effectiveLevel===zeroSixFormulaLevel).bindings
          .filter(b=>b.overrideRows.some(r=>r.valueParam.split('|').includes('21#1500')));
      expect(bindings).toHaveLength(6);
      for(const b of bindings){expect(b.formulaParameters[20]).toBe(1500);b.formulaParameters[20]=0;}
    }
    selected[1]=createImmutableRuntimeSource(neutral,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,
      d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
  }
  if(zeroCarryAttack){
    const neutral=structuredClone(selected[1]),propertyId=main===199001?199001049:199002266;
    const fields=neutral.objects.find(node=>node.data.fields.elementConfigId===propertyId).data.fields;
    fields.functionParams[0]=0;fields.formulaParams.fields.formulaParamValues[0]=0;
    for(const row of neutral.sourceTables.skillsub_ele_value)if(row.elementId===propertyId)
      row.valueParam=row.valueParam.split('|').map(token=>token.startsWith('1#')?'1#0':token).join('|');
    selected[1]=createImmutableRuntimeSource(neutral,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,
      d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
  }
  if(zeroLightRatio){
    selected[1]={...selected[1],objects:selected[1].objects.map(node=>{
      if(node.key!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset|0')return node;
      const fields=node.data.fields,parameters=[...fields.formulaParams.fields.formulaParamValues];parameters[8]=0;
      return {...node,data:{...node.data,fields:{...fields,functionParams:parameters,formulaParams:{...fields.formulaParams,
        fields:{...fields.formulaParams.fields,formulaParamValues:parameters}}}}};
    })};
  }
  const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const ultimate=ultimateGrade!=null;
  const actions=[action('Han-E',101003,10100312,0),action('Han-Q',101003,10100313,4000),swap('to-main',101003,main,14000),
    action('main-A',main,main*100+1,16000),...(ultimate?[action('main-Q',main,main*100+13,20000)]:[]),
    swap('to-X',main,101010,ultimate?27000:20000),
    ...(held?[swap('back-main',101010,main,26000),action('main-late-A',main,main*100+1,30000)]:[action('X-E',101010,10101012,ultimate?32000:24000)])];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,
    teamSlots:[{characterId:101003},{characterId:main},{characterId:101010}],baseline,actions,
    ...(ultimate?{baseline:{...baseline,maxHp:10000000,targetToughness:100000,targetDefense:1000},
      baselinesByCharacter:Object.fromEntries([101003,main,101010].map(id=>[id,{...baseline,maxHp:10000000,targetToughness:100000,
        targetDefense:1000,grade:id===main?ultimateGrade:0}]))}:{})},selected));
  input.cnCombatContract.actionLayerBindings.randomSource.seed=seed;
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}

it.each([199001,199002])('uses actual Han E/Q gains for protagonist %i carry without substituting the next hero Light-only check',main=>{
  const report=run(main),special=report.effects.layers.filter(row=>row.kind==='native-special-stack');
  expect(special).toMatchObject([{actorId:`actor-${main}`,recentElementId:150,comparisonCount:5,comparisonPassed:true,
    candidates:[250,350,450,550,650,750,850,950],timeMs:20740}]);
  // The declared reference stream also serves newly connected native events.
  // Assert the actual awarded source rather than the old stream's water roll.
  expect(special[0].candidates).toContain(special[0].selectedElementId);
  const awarded=resolveCnCommonStackSource(sources.find(source=>source.bundle.hero.id===main).objects
    .find(node=>node.data.fields.elementConfigId===special[0].selectedElementId)).element;
  expect(report.effects.commonMarks).toContainEqual(expect.objectContaining({element:'fire',actionId:'Han-Q',before:4,after:5}));
  expect(report.effects.commonMarks).toContainEqual(expect.objectContaining({element:'fire',actorId:`actor-${main}`,actionId:'to-X:exit',
    before:5,after:5,recordPlayerResonance:false,sourceSpecialElementId:199001260}));
  expect(report.effects.commonMarks).toContainEqual(expect.objectContaining({element:awarded,actorId:`actor-${main}`,before:0,after:1,nativeSkillId:0}));
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({actorId:'actor-101010',actionId:'X-E',
    inventory:{950:0},selectedElementId:null,consumedCount:0}));
  expect(report.effects.commonMarks.some(row=>row.kind==='consume'&&row.element==='water')).toBe(false);
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
  expect(report.unhandled.actionEffects).toEqual([]);
  expect(report.effects.elementFilters).toContainEqual(expect.objectContaining({kind:'source-own-before-execute-rejected',
    actorId:'actor-101003',elementId:101003133,physicsExecuted:false}));
},30000);

it('makes a random Light award available to the next foreground hero actual consume packet',()=>{
  // Current full event stream: seed 2 produces sample 8894, selecting Light.
  const report=run(199001,{seed:2});
  expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-special-stack',selectedElementId:950,randomSample:8894}));
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({actorId:'actor-101010',actionId:'X-E',
    inventory:{950:1},selectedElementId:950,selectedCount:1,consumedCount:1}));
  expect(report.effects.commonMarks).toContainEqual(expect.objectContaining({actorId:'actor-101010',element:'light',kind:'consume',before:1,after:0}));
  expect(report.effects.commonMarkHits.some(row=>row.actionId==='X-E'&&row.element==='light'&&row.enemyHpDamage>0)).toBe(true);
},30000);

it.each([199001,199002])('keeps protagonist %i random Light skill zero through a switch back and final HP settlement',main=>{
  const report=run(main,{held:true,seed:2}),minimum=run(main,{held:true,seed:2,zeroLightRatio:true});
  const hits=report.effects.commonMarkHits.filter(row=>row.kind==='light-held'),minimumHits=minimum.effects.commonMarkHits.filter(row=>row.kind==='light-held');
  const neutralCarry=run(main,{held:true,seed:2,zeroCarryAttack:true});
  const neutralCarryHits=neutralCarry.effects.commonMarkHits.filter(row=>row.kind==='light-held');
  writeFileSync(`work/cn-team-switch/protagonist-current-special-${main}-comparison.json`,JSON.stringify({seed:2,hits,minimumHits,
    neutralCarryHits,totals:report.totals,minimumTotals:minimum.totals,neutralCarryTotals:neutralCarry.totals},null,2)+'\n');
  expect(hits.map(hit=>[hit.actorId,hit.actionId,hit.timeMs,hit.enemyHpDamage])).toEqual([
    ['actor-101010','to-X:enter',20960,55],[`actor-${main}`,'main-late-A',main===199001?30160:30180,30]]);
  // The newly wired carry attack bonus affects both receiving heroes. Its
  // isolated zero source restores the historical numbers without changing IDs.
  expect(neutralCarryHits.map(hit=>[hit.actorId,hit.actionId,hit.timeMs,hit.enemyHpDamage])).toEqual([
    ['actor-101010','to-X:enter',20960,49],[`actor-${main}`,'main-late-A',main===199001?30160:30180,27]]);
  expect(neutralCarryHits.map(hit=>hit.hitKey)).toEqual(hits.map(hit=>hit.hitKey));
  const mainHit=hits.find(hit=>hit.actionId==='main-late-A');
  expect(mainHit).toMatchObject({actorId:`actor-${main}`,actionId:'main-late-A',enemyHpDamage:30,selfEnergyChange:0,
    sourceIdentity:{nativeSkillId:0,skillId:0,asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset'}});
  expect(mainHit.sourceIdentity.causedByHitKey).toContain('main-late-A:');
  expect(report.effects.sourceLightHits[0]).toMatchObject({acquisitionId:`to-X:exit:start:${main===199001?5:4}:native-special-stack:0:addition:0`,nativeSkillId:0});
  expect(report.effects.sourceLightHits.every(hit=>hit.acquisitionActorId===`actor-${main}`&&hit.nativeSkillId===0)).toBe(true);
  // Formula119 retains the source flat term when its ATK coefficient is zero.
  expect(minimumHits.find(hit=>hit.actionId==='main-late-A')).toMatchObject({enemyHpDamage:7});
  expect(minimumHits.map(hit=>hit.hitKey)).toEqual(hits.map(hit=>hit.hitKey));
  expect(report.totals.enemyHpDamage-minimum.totals.enemyHpDamage).toBe(hits.reduce((sum,hit,index)=>sum+hit.enemyHpDamage-minimumHits[index].enemyHpDamage,0));
  const lightKeys=new Set(hits.map(hit=>hit.hitKey));
  const otherDeltas=value=>value.deltas.filter(delta=>!lightKeys.has(delta.hitKey)).map(delta=>[delta.hitKey,delta.actionId,delta.timeMs,delta.trackKey,delta.delta]);
  expect(otherDeltas(report)).toEqual(otherDeltas(minimum));
  expect(report.totals.enemyToughnessDamage).toBe(minimum.totals.enemyToughnessDamage);
  expect(report.totals.selfEnergyChange).toBe(minimum.totals.selfEnergyChange);
  expect(report.pendingDamageActions).toEqual([]);
},45000);

it.each([199001,199002])('applies protagonist %i first chord to real ultimate HP without sharing it or changing the two mark executions',main=>{
  const actual=run(main,{ultimateGrade:1}),zero=run(main,{ultimateGrade:1,zeroUltimate:true}),below=run(main,{ultimateGrade:0}),
    noBoth=run(main,{ultimateGrade:1,zeroUltimate:true,zeroFirstFormula:true});
  const grants=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===199001263&&e.applied);
  const special=r=>r.effects.layers.filter(e=>e.kind==='native-special-stack'&&e.elementId===199001260);
  const hp=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage');
  const qHp=r=>{
    const markKeys=new Set(r.effects.commonMarkHits.map(e=>e.hitKey));
    return hp(r).filter(d=>d.actionId==='main-Q'&&!markKeys.has(d.hitKey));
  };
  if(process.env.PROMILIA_CAPTURE_MAIN_CHORD==='1')writeFileSync(`work/cn-team-switch/protagonist-chord1-${main}-proof.json`,JSON.stringify({
    main,actions:actual.mainSkillLifecycles,requests:actual.teamSwitches.requests,releases:actual.teamSwitches.releases,
    variants:[actual,zero,below,noBoth].map(r=>({grants:grants(r),special:special(r),q:qHp(r),marks:r.effects.commonMarks,
      markHits:r.effects.commonMarkHits,totals:r.totals,pending:r.pendingDamageActions,unhandled:r.unhandled.targetEffects}))
  },null,2)+'\n');
  expect(grants(actual)).toEqual([expect.objectContaining({actorId:`actor-${main}`,timeMs:0,valueRaw:1000,attributeId:21})]);
  expect(grants(zero).map(e=>e.valueRaw)).toEqual([0]);expect(grants(below)).toEqual([]);
  expect(special(actual).map(e=>e.actionId)).toEqual(['main-Q','to-X:exit']);
  expect(special(actual)).toEqual(special(zero));expect(actual.effects.commonMarks).toEqual(zero.effects.commonMarks);
  expect(actual.effects.commonMarkHits).toEqual(zero.effects.commonMarkHits);
  const withBonus=qHp(actual),without=qHp(zero),keys=new Set(withBonus.map(e=>e.hitKey));
  expect(withBonus).toHaveLength(6);expect(without.map(e=>e.hitKey)).toEqual([...keys]);
  expect(withBonus.every((e,i)=>e.delta>without[i].delta)).toBe(true);
  expect(qHp(below).map(e=>[e.hitKey,e.delta])).toEqual(qHp(noBoth).map(e=>[e.hitKey,e.delta]));
  expect(without.every((e,i)=>e.delta>qHp(noBoth)[i].delta)).toBe(true);
  expect(hp(zero).filter(e=>!keys.has(e.hitKey))).toEqual(hp(noBoth).filter(e=>!keys.has(e.hitKey)));
  expect(hp(actual).filter(e=>!keys.has(e.hitKey))).toEqual(hp(zero).filter(e=>!keys.has(e.hitKey)));
  for(const actionId of ['main-A','X-E'])expect(hp(actual).some(e=>e.actionId===actionId&&e.delta>0)).toBe(true);
  // The actual outgoing action processes marks without a direct HP packet.
  expect(actual.teamSwitches.releases).toContainEqual(expect.objectContaining({actionId:'to-X:exit',triggered:true,actorId:`actor-${main}`}));
  expect(actual.effects.commonMarkHits.some(e=>e.actorId==='actor-101010'&&e.enemyHpDamage>0)).toBe(true);
  expect(actual.deltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(e=>e.trackKey!=='enemyHpDamage'));
  expect(actual.deltas.some(e=>e.actionId==='main-Q'&&e.trackKey==='selfEnergyChange'&&e.delta===-100)).toBe(true);
  expect(actual.teamSwitches.requests.every(e=>e.accepted)).toBe(true);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.targetEffects).toEqual([]);
},90000);

it.each([199001,199002])('settles protagonist %i grade-six team recipients, true +5 SP and its tagged ultimate property',main=>{
  const actual=run(main,{ultimateGrade:6}),zero=run(main,{ultimateGrade:6,zeroSixUltimate:true}),
    noParty=run(main,{ultimateGrade:6,zeroPartyProperty:true}),owner=`actor-${main}`;
  const team=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===199001266&&e.actionId==='main-Q'&&e.applied);
  const grade=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&[199001263,199001268].includes(e.elementId)&&e.applied);
  const sp=r=>r.effects.ownSpRecovery.filter(e=>e.elementId===199001270);
  const hp=r=>r.deltas.filter(e=>e.trackKey==='enemyHpDamage');
  const qHp=r=>{
    const markKeys=new Set(r.effects.commonMarkHits.map(e=>e.hitKey));
    return hp(r).filter(e=>e.actionId==='main-Q'&&!markKeys.has(e.hitKey));
  };
  const nextHp=r=>hp(r).filter(e=>e.actionId==='X-E').reduce((sum,e)=>sum+e.delta,0);
  const otherValues=r=>r.deltas.filter(e=>e.trackKey!=='enemyHpDamage');
  if(process.env.PROMILIA_CAPTURE_MAIN_CHORD==='1')writeFileSync(`work/cn-team-switch/protagonist-chord6-${main}-proof.json`,JSON.stringify({
    main,variants:[actual,zero,noParty].map(r=>({recipients:team(r),grade:grade(r),sp:sp(r),hp:qHp(r),marks:r.effects.commonMarkHits,nextHp:nextHp(r),
      lifecycle:r.mainSkillLifecycles,unhandled:r.unhandled.actionEffects,pending:r.pendingDamageActions,totals:r.totals}))
  },null,2)+'\n');
  expect(team(actual).map(e=>e.targetEntityId).sort()).toEqual(['actor-101003','actor-101010',owner].sort());
  expect(team(actual).every(e=>e.actorId===owner&&e.timeMs===20000&&e.properties.filter(p=>!p.ignored).length===10)).toBe(true);
  expect(team(actual)).toEqual(team(zero));
  expect(grade(actual).map(e=>[e.elementId,e.valueRaw,e.actorId])).toEqual([[199001263,1000,owner],[199001268,2000,owner]]);
  expect(sp(actual)).toContainEqual(expect.objectContaining({actorId:owner,actionId:'main-Q',admitted:true,amount:5,delta:5}));
  expect(sp(actual)).toEqual(sp(zero));
  expect(sp(actual)).toEqual(sp(noParty));
  expect(qHp(actual)).toHaveLength(6);
  const keys=new Set(qHp(actual).map(e=>e.hitKey));
  expect(qHp(actual).every((e,i)=>e.hitKey===qHp(zero)[i].hitKey&&e.delta>qHp(zero)[i].delta)).toBe(true);
  expect(hp(actual).filter(e=>!keys.has(e.hitKey))).toEqual(hp(zero).filter(e=>!keys.has(e.hitKey)));
  expect(nextHp(actual)).toBeGreaterThan(nextHp(noParty));
  expect(otherValues(actual)).toEqual(otherValues(zero));expect(otherValues(actual)).toEqual(otherValues(noParty));
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.unhandled.targetEffects).toEqual([]);
},90000);

it.each([199001,199002])('isolates the actual protagonist %i sixth-chord native ultimate coefficient from both property effects',main=>{
 const actual=run(main,{ultimateGrade:6}),level=actual.actions.find(a=>a.id==='main-Q').skillLevel,
   control=run(main,{ultimateGrade:6,zeroSixFormulaLevel:level}),
   hp=r=>{
     const marks=new Set(r.effects.commonMarkHits.map(e=>e.hitKey));
     return r.deltas.filter(d=>d.actionId==='main-Q'&&d.trackKey==='enemyHpDamage'&&!marks.has(d.hitKey));
   },
   properties=r=>r.effects.layers.filter(e=>[199001263,199001266,199001268].includes(e.elementId)&&e.applied),
   recovery=r=>r.effects.ownSpRecovery.filter(e=>e.elementId===199001270),
   a=hp(actual),z=hp(control);
 if(process.env.PROMILIA_CAPTURE_MAIN_CHORD==='1')writeFileSync(`work/cn-team-switch/protagonist-chord6-native-formula-${main}-proof.json`,
   JSON.stringify({main,level,variants:[actual,control].map(r=>({hp:hp(r),properties:properties(r),recovery:recovery(r),
     ally:r.deltas.filter(d=>d.actionId==='X-E'&&d.trackKey==='enemyHpDamage'),pending:r.pendingDamageActions}))},null,2)+'\n');
 expect(a).toHaveLength(6);
 expect(z.map(e=>e.hitKey)).toEqual(a.map(e=>e.hitKey));
 expect(a.every((e,i)=>e.delta>z[i].delta)).toBe(true);
 const keys=new Set(a.map(e=>e.hitKey)),others=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!keys.has(d.hitKey));
 expect(others(actual)).toEqual(others(control));
 expect(properties(actual).filter(e=>e.elementId===199001266&&e.kind==='native-property-layer-injection')).toHaveLength(3);
 expect(properties(control)).toEqual(properties(actual));
 expect(recovery(actual)).toContainEqual(expect.objectContaining({actorId:`actor-${main}`,delta:5,admitted:true}));
 expect(recovery(control)).toEqual(recovery(actual));
 expect(actual.effects.commonMarkHits).toEqual(control.effects.commonMarkHits);
 expect(actual.pendingDamageActions).toEqual([]);expect(control.pendingDamageActions).toEqual([]);
},90000);
