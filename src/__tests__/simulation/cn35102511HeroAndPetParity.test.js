import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {loadCnCharacterRuntimeSource} from '../../data/cnCharacterRuntimeSource';
import {loadCnPlanningSourceLoadout} from '../../data/cnPlanningSourceData';
import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCnCharacterPlanningInput,inspectCnCharacterPlanning} from '../../domain/cnCharacterPlanning';
import {resolveCnStaticNormalChainPlan} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {CN_PLANNING_MODE,createCnPlanningActionDraft,createCnPlanningSwitchDraft,normalizeCnPlanning} from '../../domain/cnPlanningDraft';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_LIVE_35102511_SOURCE_ID as live,CN_PUBLIC_BETA_SOURCE_ID as beta} from '../../simulation/compiler/cnSourceSnapshot';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {packCnEditFastResponse,unpackCnEditFastResponse} from '../../simulation/projection/cnEditOverlayProjection';
import {getCnHitIndex,projectHitDetail} from '../../simulation/projection/cnHitProvenanceProjection';
import {projectCnTimelineReview} from '../../simulation/projection/projectCnTimelineReview';

const chiyo=104001;
const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
const base={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,maxHp:1e8,targetToughness:100000};
const readPet=(petId,source=live)=>JSON.parse(readFileSync(
  new URL(`../../data/generated/cn-pet-sources/${source}/pet-source-${petId}.json`,import.meta.url),'utf8'));
const element=(source,id)=>source.objects.find(row=>row.data.fields.elementConfigId===id)?.data.fields;
const program=(source,id,formIndex=0)=>source.programs.programs.find(row=>row.controlId===id&&row.formIndex===formIndex);
const frame=(source,id,formIndex,elementId)=>program(source,id,formIndex).instructions
  .find(row=>row.ownElements?.some(ref=>ref.elementId===elementId)||row.targetElements?.some(ref=>ref.elementId===elementId))?.startFrame;
const table=(source,name,id)=>source.sourceTables[name].find(row=>row.id===id||row.skillId===id);
const summonedSkill=(source,id)=>table(source,'skill',id)??source.summonSource?.sourceTables?.skill?.find(row=>row.id===id);

async function settle(characterId,actions,{baseline={},pet,normalChain=false,observationMs=16000}={}){
  const hero=await loadCnCharacterRuntimeSource(characterId,live);
  const actorId=`actor-${characterId}`;
  const petSource=pet?readPet(pet.id):null;
  const petDeployments=pet?[{ownerActorId:actorId,petId:pet.id,petLevel:pet.level??72,
    signatureLevel:pet.signatureLevel??1,initialSp:pet.initialSp??100,geneSlots:pet.geneSlots??[]}]:undefined;
  const loadout=baseline.nativeLoadout?withCnBossLoadoutReference(await loadCnPlanningSourceLoadout(live),pet?1:0):null;
  const options={planning,teamSlots:[{characterId}],observationMs,baseline:{...base,...baseline},petDeployments,
    ...(petSource?{petCatalogue:[petSource.pet]}:{}),
    actions:actions.map(([slot,startMs,id,chargeDurationMs])=>createCnPlanningActionDraft({catalog,id,characterId,
      skillId:characterId*100+slot,startMs,chargeDurationMs,normalInputMode:slot===1?'tap':null}))};
  if(normalChain)options.normalChainAuto={policy:'source-window-bounded-normal-inputs',seedActionId:'A1',
    ids:['A1','A2','A3-1','A3-2','A3-3','A3-4','A4','A5']};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,hero,loadout),pet?{
    deployments:petDeployments,sources:[petSource],
    commands:pet.commandAtMs===false?[]:[{id:'pet-command',ownerActorId:actorId,timeMs:pet.commandAtMs??3000}],
  }:null);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const result=core.simulateForCnReport(input,{simulationOptions:{captureCnTimelineReview:true}});
  return {hero,result,report:createCnResultReport(result)};
}

async function switchReport(from,to,steps,switchMs,baseline=base){
  const sources=await Promise.all([from,to].map(id=>loadCnCharacterRuntimeSource(id,live)));
  const actions=steps.map(([slot,startMs,id])=>createCnPlanningActionDraft({catalog,characterId:from,startMs,id,
    skillId:from*100+slot,normalInputMode:slot===1?'tap':null}));
  actions.push(createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:from,targetCharacterId:to,startMs:switchMs}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({
    planning,teamSlots:[{characterId:from},{characterId:to}],initialActorId:`actor-${from}`,
    baseline,actions,observationMs:18000,
  },sources));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulateForCnReport(input));
}

describe('live package parity, 35102511',()=>{
  it('loads the actual Chiyo source and executes E and R with the native panel and without P2',async()=>{
    const {report}=await settle(chiyo,[[12,0,'E'],[13,5000,'R']]);
    expect(report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.delta>0).map(row=>row.actionId)).toEqual(
      expect.arrayContaining(['E','R']));
    expect(report.mainSkillLifecycles.some(row=>row.skillId===10400162)).toBe(false);
    expect(report.mainSkillLifecycles.map(row=>row.controlId)).toEqual(expect.arrayContaining([10400112,10400113]));
    const paused=report.clockTrace.intervals.filter(row=>row.clock==='campaign');
    expect(paused).toHaveLength(2);
    expect(paused.every(row=>row.refs.length===2&&row.refs.every(ref=>ref.skillId===10400113))).toBe(true);
    expect(report.effects.layers.filter(row=>row.kind==='native-layer-controlled-buff'&&row.elementId===104001132)
      .map(row=>row.amount)).toEqual([3,4]);
  });

  it('settles the native Chiyo short release and both full-hold opening forms',async()=>{
    const short=await settle(chiyo,[[10,0,'H',120]],{observationMs:8000});
    expect(short.report.chargingInputs).toMatchObject([{inputTimeMs:120,targetSkillId:10400110,targetSkillIndex:1,status:'source-release-resolved'}]);
    expect(short.report.effects.layers.some(row=>row.kind==='native-layer-controlled-buff'&&row.elementId===104001132)).toBe(false);
    const full=await settle(chiyo,[[10,0,'H']],{observationMs:8000});
    expect(full.report.effects.layers).toContainEqual(expect.objectContaining({
      actionId:'H',timeMs:2020,kind:'native-layer-controlled-buff',elementId:104001132,amount:3,
    }));
    const accelerated=await settle(chiyo,[[12,0,'E'],[10,5000,'H']],{observationMs:12000});
    expect(accelerated.report.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'H',formIndex:3,startedAtMs:5000}));
    expect(accelerated.report.effects.layers).toContainEqual(expect.objectContaining({
      actionId:'H',timeMs:5980,kind:'native-layer-controlled-buff',elementId:104001132,amount:3,
    }));
  });

  it('runs the actual 10164 damage callbacks against observed one- and two-mark stocks',async()=>{
    const baseline={nativePanel:1,nativeLoadout:1,soulessenceId:10164,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:1};
    const {report}=await settle(chiyo,[[13,0,'R'],[12,10000,'E']],{baseline});
    const trigger=report.effects.equipment.filter(row=>row.skillId===1900680&&row.trigger);
    expect(trigger).toContainEqual(expect.objectContaining({passed:false,
      ownerElementChecks:[expect.objectContaining({elementId:450,count:1,passed:false})]}));
    expect(trigger.filter(row=>row.passed).map(row=>row.damageSkillId)).toEqual([10400113,10400112]);
    expect(trigger.filter(row=>row.passed).every(row=>row.ownerElementChecks[0].count>=2)).toBe(true);
  });

  it('settles four real A3 repeats, spends 业火 separately, and raises only the ghost-hand leaf at two dark marks',async()=>{
    const baseline={nativePanel:1,firstPassiveStartup:1};
    const one=(await settle(chiyo,[[12,0,'E'],[1,3600,'A1']],{baseline,normalChain:true,observationMs:18000})).report;
    const two=(await settle(chiyo,[[13,0,'R'],[1,6500,'A1']],{baseline,normalChain:true,observationMs:18000})).report;
    const stock=report=>report.effects.commonMarks.filter(row=>row.element==='dark'&&row.kind==='gain').map(row=>row.after);
    expect(stock(one)).toEqual([1]);
    expect(stock(two)).toEqual([1,2]);
    expect(two.mainSkillLifecycles.filter(row=>row.controlId===10400103).map(row=>row.formIndex)).toEqual([0,1,2,3]);
    expect(two.mainSkillLifecycles.slice(-2).map(row=>row.controlId)).toEqual([10400104,10400105]);
    const spend=report=>report.effects.layers.filter(row=>row.kind==='native-single-layer-dispel'&&row.elementId===104001132&&row.applied)
      .map(row=>[row.before,row.after,row.amount]);
    expect(spend(one)).toEqual([[3,2,1],[2,1,1],[1,0,1]]);
    expect(spend(two)).toEqual([[4,3,1],[3,2,1],[2,1,1],[1,0,1]]);
    const leadingDamage=(report,actionId)=>Math.max(...report.deltas.filter(row=>row.actionId===actionId&&row.trackKey==='enemyHpDamage')
      .map(row=>row.delta));
    expect(leadingDamage(two,'A3-1')/leadingDamage(one,'A3-1')).toBeCloseTo(1.5,1);
    expect(Math.abs(leadingDamage(two,'A1')-leadingDamage(one,'A1'))).toBeLessThanOrEqual(1);
  });

  it('refills six 业火 at the loss event in the live grade-six combo and can spend it in A4–A5',async()=>{
    const {report,result}=await settle(chiyo,[[13,0,'R'],[1,6500,'A1']],{
      baseline:{nativePanel:1,grade:6,firstPassiveStartup:1},normalChain:true,observationMs:18000,
    });
    const layers=report.effects.layers.filter(row=>row.elementId===104001132);
    const clear=layers.find(row=>row.kind==='native-single-layer-dispel'&&row.before===1&&row.after===0);
    expect(layers).toContainEqual(expect.objectContaining({kind:'native-layer-controlled-buff',timeMs:clear.timeMs,amount:6}));
    expect(layers.filter(row=>row.kind==='native-single-layer-dispel'&&row.timeMs>clear.timeMs)
      .map(row=>[row.before,row.after])).toEqual([[6,5],[5,4]]);
    const propertyApplications=elementId=>result.simulation.effectTimeline.events.filter(row=>
      row.operation==='apply'&&row.sourceIdentity?.asset?.endsWith(`/ast_${elementId}.asset`));
    const crit=propertyApplications(104001605);
    const dark=propertyApplications(104001597);
    expect(crit.length).toBeGreaterThan(1);
    expect(dark.map(row=>row.timeMs)).toEqual(layers.filter(row=>row.kind==='native-single-layer-dispel'&&row.applied)
      .map(row=>row.timeMs));
    expect(dark.map(row=>row.stackAfter)).toEqual([1,2,3,4,5,6]);
    for(const [events,elementId,attributeId,valueRaw] of [[crit,104001605,7,500],[dark,104001597,60,800]]){
      for(const event of events)expect(event).toMatchObject({
        after:{maxStacks:6},stackMode:'stack',
        modifiers:[expect.objectContaining({attributeId,valueRaw,scaleWithStacks:true})],
      });
      const receipts=report.effects.layers.filter(row=>row.elementId===elementId&&row.kind==='native-property-layer-injection'&&row.applied);
      expect(receipts).toHaveLength(events.length);
      for(const receipt of receipts)expect(receipt.lifetime?.sourceDurationMs).toBe(15000);
    }
  });

  it('retains accelerated H after a real switch and resolves native Chiyo and Jise entry behavior',async()=>{
    const stay=await switchReport(chiyo,101010,[[12,0,'E'],[10,5000,'H']],6000);
    expect(stay.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'H',formIndex:3,stoppedAtMs:8400}));
    expect(stay.deltas.filter(row=>row.actionId==='H'&&row.trackKey==='enemyHpDamage'&&row.timeMs>6000)).toHaveLength(8);
    const entry=await switchReport(101010,chiyo,[[12,0,'E']],8000);
    expect(entry.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'switch:enter',controlId:10400121,startedAtMs:8000}));
    expect(entry.effects.layers).toContainEqual(expect.objectContaining({
      actionId:'switch:enter',elementId:104001132,kind:'native-layer-controlled-buff',amount:2,
    }));
    const jise=await switchReport(101010,112001,[[12,0,'E']],8000);
    expect(jise.clockTrace.intervals).toMatchObject([{clock:'campaign',startElapsedMs:8000,endElapsedMs:8150}]);
  });

  it('retains the A5 damage after switching away from Chiyo',async()=>{
    const times=[3600,3860,4560,5100,5620,6000,6980,7900];
    const report=await switchReport(chiyo,101010,[[12,0,'E'],...times.map((time,index)=>[1,time,`A-${index+1}`])],8140);
    expect(report.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'A-8',controlId:10400105,stoppedAtMs:10280}));
    // E grants 3 Karma Fire spent on A-3..A-5, so A-8 has 0 Karma Fire and retains its 5 sword hits without leaking ghost hands.
    expect(report.deltas.filter(row=>row.actionId==='A-8'&&row.trackKey==='enemyHpDamage'&&row.timeMs>8140)).toHaveLength(5);
  });

  it('gates Chiyo ghost-hand hits behind Karma Fire by default and labels them as 鬼手协同 in full and edit-fast reports',async()=>{
    const open=await settle(chiyo,[[1,0,'A1']],{baseline:{nativePanel:1},normalChain:true,observationMs:14000});
    const openHp=open.report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
    expect(openHp).toHaveLength(31);
    const openFast=createCnResultReport(open.result,null,{editFast:true});
    expect(openFast.hitMarkers).toHaveLength(31);
    expect(openFast.hitMarkers.some(row=>row.hitLabel!=null)).toBe(false);

    const withE=await settle(chiyo,[[12,0,'E'],[1,3600,'A1']],{baseline:{nativePanel:1},normalChain:true,observationMs:16000});
    const fullHp=withE.report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
    expect(fullHp).toHaveLength(41);
    const fast=createCnResultReport(withE.result,null,{editFast:true});
    const roundTrip=unpackCnEditFastResponse(packCnEditFastResponse({ok:true,partial:false,report:fast})).report;
    const ghostMarkers=roundTrip.hitMarkers.filter(row=>row.hitLabel==='鬼手协同');
    expect(ghostMarkers).toHaveLength(3);
    expect(ghostMarkers.map(row=>row.actionId)).toEqual(['A3-1','A3-2','A3-3']);
    expect(roundTrip.hitMarkers.filter(row=>row.hitLabel===undefined)).toHaveLength(38);

    const provIndex=getCnHitIndex(withE.report,1);
    const hpSnapshots=withE.report.snapshots
      .map((snapshot,snapshotIndex)=>({snapshot,snapshotIndex}))
      .filter(({snapshot})=>snapshot.trackKey==='enemyHpDamage');
    const details=hpSnapshots.map(({snapshot,snapshotIndex})=>projectHitDetail(provIndex,{
      reportRevision:1,trackKey:'enemyHpDamage',hitKey:snapshot.hitKey,snapshotIndex,
    }));
    const ghostDetails=details.filter(detail=>detail.context.skill.variantName==='鬼手协同');
    expect(ghostDetails).toHaveLength(3);
    expect(ghostDetails.every(detail=>detail.context.skill.name.includes('鬼手协同'))).toBe(true);
    expect(details.filter(detail=>detail.context.skill.variantName!=='鬼手协同').every(detail=>!detail.context.skill.name.includes('鬼手协同'))).toBe(true);
  });

  it('uses the two-string grade bonus on the full H leaf and grants the additional layer and dark mark',async()=>{
    const baseline={nativePanel:1};
    const plain=(await settle(chiyo,[[10,0,'H']],{baseline,observationMs:8000})).report;
    const grade=(await settle(chiyo,[[10,0,'H']],{baseline:{...baseline,grade:2},observationMs:8000})).report;
    expect(grade.effects.layers).toContainEqual(expect.objectContaining({kind:'native-layer-controlled-buff',elementId:104001132,amount:4}));
    expect(grade.effects.commonMarks.filter(row=>row.element==='dark').map(row=>row.after)).toEqual([1]);
    expect(plain.effects.commonMarks.some(row=>row.element==='dark')).toBe(false);
    expect(grade.totals.enemyHpDamage/plain.totals.enemyHpDamage).toBeCloseTo(2,2);
  });

  it.each([[12,1,1700],[10,2,3540],[13,6,5100]])('routes Chiyo input %i in grade %i directly to A3',async(slot,grade,timeMs)=>{
    const {report}=await settle(chiyo,[[slot,0,'setup'],[1,timeMs,'normal']],{baseline:{nativePanel:1,grade}});
    expect(report.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'normal',controlId:10400103,formIndex:0,startedAtMs:timeMs}));
  });

  it.each([0,1,2,3,4,5,6])('settles the real Chiyo E graph at grade %i',async grade=>{
    const {report}=await settle(chiyo,[[12,0,'E']],{baseline:{nativePanel:1,grade},observationMs:6000});
    expect(report.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='E'&&row.delta>0)).toBe(true);
    expect(report.mainSkillLifecycles.some(row=>row.controlId===10400162)).toBe(false);
    if(grade===3||grade===5)expect(report.gradeAttributes[0]?.attributes).toMatchObject(grade===3?
      {1:50,8:800,60:800}:{1:100,8:1600,60:800,29:400});
  });

  it('re-reads the ten changed hero graphs by source identity',async()=>{
    const load=id=>loadCnCharacterRuntimeSource(id,live);
    const [xiaoyu,lan,luluka,summer,flanta,misha,abi,ruby,jise,moyin]=await Promise.all(
      [101010,101014,108002,109002,111001,107002,107003,103002,112001,109001].map(load));
    expect(frame(xiaoyu,10101013,0,101010129)).toBe(271);
    expect(frame(await loadCnCharacterRuntimeSource(101010,beta),10101013,0,101010129)).toBe(272);
    expect(summonedSkill(lan,48014108)?.parentSkill).toBe(10101413);
    expect(summonedSkill(luluka,48006101)?.parentSkill).toBe(10800212);
    expect(summer.programs.programs.find(row=>row.controlId===10900212&&row.formIndex===0).instructions)
      .toContainEqual(expect.objectContaining({startFrame:70,behaviorType:'ConfigIndependentSkillBehaviorData'}));
    expect(element(flanta,111001590)).toBeDefined();
    expect(element(flanta,111001611)).toBeDefined();
    expect(frame(misha,10700210,1,107002256)).toBe(32);
    expect(element(abi,107003262)).toBeDefined();
    expect(element(ruby,103002416)).toBeDefined();
    expect(element(ruby,103002462)).toBeDefined();
    expect(program(jise,11200121).instructions.some(row=>
      row.startFrame===0&&row.endFrame===9&&row.behaviorType==='ConfigCullEntityTimeScaleData')).toBe(true);
    expect(String(table(moyin,'skillsub_logic',10900143).skillTag)).toBe('3');
  });

  it('loads all five actual tiers of the three live soulessences',async()=>{
    const loadout=await loadCnPlanningSourceLoadout(live);
    for(const id of [1900680,1900690,1900700]){
      expect(loadout.effects.gradeSkills.filter(row=>row.skillEntryId===id)
        .map(row=>[row.level,row.supported])).toEqual([1,2,3,4,5].map(level=>[level,true]));
    }
  });

  it('takes wood-coffin and Luluka item levels from their actual changed parent slots',async()=>{
    const lan=(await settle(101014,[[12,0,'E'],[13,8000,'R']],{
      baseline:{nativePanel:1,skillBaseLevels:{10101412:1,10101413:8}},observationMs:21000,
    })).report;
    const luluka=(await settle(108002,[[12,0,'E'],[13,8000,'R']],{
      baseline:{nativePanel:1,skillBaseLevels:{10800201:1,10800212:8},firstPassiveStartup:1},observationMs:21000,
    })).report;
    const packet=(report,id)=>report.deltas.find(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.skillId===id)?.sourceIdentity;
    expect(packet(lan,48014101)).toMatchObject({skillLevel:3,levelSourceSkillId:10101412});
    expect(packet(lan,48014102)).toMatchObject({skillLevel:10,levelSourceSkillId:10101413});
    expect(packet(luluka,48006801)).toMatchObject({skillLevel:10,levelSourceSkillId:10800212});
  });

  it('settles the grade-two R coffin shockwave through the native Player receiver without reusing the E leaf',async()=>{
    const characterId=101014;
    const run=createCnPlanningWorkerRuntime();
    const settleCoffin=async(snapshot,grade)=>{
      const source=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===snapshot);
      const response=await run({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
        planning:normalizeCnPlanning({mode:CN_PLANNING_MODE,source}),teamSlots:[{characterId}],observationMs:23000,
        baseline:{...base,nativePanel:1,characterLevel:50,grade,skillBaseLevels:{10101412:1,10101413:8}},
        actions:[[12,0,'E'],[13,8000,'R']].map(([slot,startMs,id])=>createCnPlanningActionDraft({
          catalog:source,id,characterId,skillId:characterId*100+slot,startMs,
        })),
      }});
      expect(response.ok,response.error).toBe(true);
      const report=response.report;
      return {
        leaves:report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&
          /ast_48014103[17]\.asset$/.test(row.sourceIdentity?.asset??'')).map(({timeMs,sourceIdentity:identity})=>
          [timeMs,identity.asset.split('/').at(-1),identity.skillId,identity.levelSourceSkillId,identity.skillLevel]),
        buff:report.effects.layers.filter(row=>row.elementId===101014139&&row.kind==='native-team-buff-application'),
        properties:report.effects.layers.filter(row=>row.elementId===101014140&&row.applied&&
          ['native-player-property-execution','native-property-layer-injection'].includes(row.kind)),
      };
    };
    const ungraded=await settleCoffin(live,0);
    expect(ungraded).toEqual({leaves:[],buff:[],properties:[]});
    const upgraded=await settleCoffin(live,2);
    expect(upgraded.leaves).toEqual([
      [1520,'ast_480141031.asset',48014107,10101412,3],
      [1700,'ast_480141031.asset',48014107,10101412,3],
      [14440,'ast_480141037.asset',48014108,10101413,10],
      [14620,'ast_480141037.asset',48014108,10101413,10],
    ]);
    expect(upgraded.buff.map(row=>[row.timeMs,row.targetEntityId,row.teamBuff.copiedToHero])).toEqual([
      [140,'cn-source-player:actor-101014',false],[140,'actor-101014',true],
      [12260,'cn-source-player:actor-101014',false],[12260,'actor-101014',true],
    ]);
    const {summonSource}=await loadCnCharacterRuntimeSource(characterId,live);
    for(const row of upgraded.buff){
      const instruction=summonSource.programs.find(program=>program.controlId===row.nativeSkillId)
        .instructions.find(instruction=>instruction.startFrame===2&&instruction.fields.directInjectTargetType?.rawValue===15);
      expect(row).toMatchObject({
        instructionSourceKey:instruction.sourceKey,sourceKey:instruction.ownElements[0].sourceKey,
        summonedItemInstanceId:expect.stringContaining(`${row.actionId}:summon:`),
        receiverPolicy:'source-coffin-own-player-reference',lifetime:{sourceDurationMs:24000},
      });
    }
    expect(upgraded.properties.map(row=>[row.targetEntityId,row.attributeId,row.valueRaw])).toEqual([
      ['cn-source-player:actor-101014',231,1500],['actor-101014',231,1500],
      ['cn-source-player:actor-101014',231,1500],['actor-101014',231,1500],
    ]);
    const historical=await settleCoffin(beta,2);
    expect(historical.buff).toEqual([]);
    expect(historical.leaves.map(row=>row.slice(1))).toEqual([
      ['ast_480141031.asset',48014107,48014107,3],['ast_480141031.asset',48014107,48014107,3],
      ['ast_480141031.asset',48014108,48014108,10],['ast_480141031.asset',48014108,48014108,10],
    ]);
  });

  it('routes live Xiaoyu R/E/H through the bound 129 stance to 42/1',async()=>{
    const {report}=await settle(101010,[[13,0,'R'],[12,5200,'E'],[10,6940,'H']],{baseline:{nativePanel:1,grade:3}});
    expect(report.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'H',controlId:10101042,formIndex:1}));
    expect(report.stanceWindows).toContainEqual(expect.objectContaining({elementId:101010129,actionId:'R'}));
  });

  it('replaces the prior Flanta crit damage at every native tier and inherits the active tier on switch',async()=>{
    const baseline={...base,nativePanel:1,grade:1,firstPassiveStartup:1};
    const steps=[[12,0,'E'],...[1880,2740,4200,5520,7000,8500].map((time,index)=>[1,time,`A${index}`])];
    const layers=report=>report.effects.layers.filter(row=>row.elementId>=111001597&&row.elementId<=111001602);
    const solo=(await settle(111001,steps,{baseline})).report;
    expect(layers(solo).filter(row=>row.kind==='native-property-layer-injection').map(row=>row.valueRaw))
      .toEqual([800,1600,2400,3200,4000,4800]);
    expect(layers(solo).filter(row=>row.kind==='native-owned-property-remove').map(row=>row.elementId))
      .toEqual([111001597,111001598,111001599,111001600,111001601]);
    const team=await switchReport(111001,101010,steps.slice(0,4),4500,baseline);
    expect(layers(team)).toContainEqual(expect.objectContaining({
      elementId:111001599,kind:'native-property-layer-injection',targetEntityId:'actor-101010',valueRaw:2400,
    }));
  });

  it('executes Misha’s changed heavy form, Abi’s isolated debuff and Moyin’s E tag',async()=>{
    const misha=(await settle(107002,[[13,0,'R'],[10,3620,'H']],{baseline:{nativePanel:1,grade:6}})).report;
    expect(misha.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'H',controlId:10700210,formIndex:1}));
    expect(misha.effects.targetElements).toContainEqual(expect.objectContaining({elementId:107002256,timeMs:4280}));
    const abi=(await settle(107003,[[13,0,'R']],{baseline:{nativePanel:1}})).report;
    expect(abi.effects.commonMarks.filter(row=>row.kind==='gain')).toHaveLength(0);
    expect(abi.effects.targetElements.filter(row=>row.elementId===107003262&&row.admitted)).toHaveLength(1);
    const moyin=(await settle(109001,[[12,0,'E'],[1,680,'follow']],{baseline:{nativePanel:1}})).report;
    expect(moyin.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'follow',controlId:10900143}));
    const leaves=moyin.deltas.filter(row=>row.actionId==='follow'&&row.trackKey==='enemyHpDamage');
    expect(leaves).toHaveLength(3);
    expect(leaves.every(row=>row.sourceIdentity?.tags.includes(302)&&!row.sourceIdentity.tags.includes(301))).toBe(true);
  });

  it('retains Summer’s live independent E damage at the early switch and executes Ruby’s new R graph',async()=>{
    const summer=await switchReport(109002,101010,[[12,0,'E']],1400);
    expect(summer.deltas.filter(row=>row.actorId==='actor-109002'&&row.trackKey==='enemyHpDamage'&&row.timeMs>1400)
      .map(row=>row.timeMs)).toEqual([1460,1540,1620]);
    const rubyG0=(await settle(103002,[[13,0,'R']],{baseline:{nativePanel:1,grade:0}})).report;
    // With P1 (10300261/0 -> 103002281 grade-0 track-group whitelist=1025) always active on 35102511,
    // grade-0 R does not leak grade-1+ group-11 103002283, while grade-1 R (whitelist=2049) applies it at 5280ms.
    expect(rubyG0.timelineOverlays.buffBars.some(row=>row.elementId===103002283)).toBe(false);
    expect(rubyG0.timelineOverlays.buffBars).toContainEqual(expect.objectContaining({elementId:103002276,stacks:6}));
    expect(rubyG0.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'R',controlId:10300213,formIndex:0}));
    const rubyG1=(await settle(103002,[[13,0,'R']],{baseline:{nativePanel:1,grade:1}})).report;
    expect(rubyG1.timelineOverlays.buffBars).toContainEqual(expect.objectContaining({elementId:103002283,startMs:5280}));
  });

  it('binds 薄金鬼 through its live Q, ordinary shared cooldown, independent F and fixed passive',async()=>{
    const {report}=await settle(101010,[[12,0,'E']],{pet:{id:500639,signatureLevel:2}});
    const pet=report.nativePets.instances[0];
    expect(pet).toMatchObject({petId:500639,ultimateCooldown:{totalMs:24000}});
    expect(report.nativePets.stops).toContainEqual(expect.objectContaining({slot:206,skillId:50063901}));
    expect(report.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId===pet.instanceId)).toBe(true);
    const source=readPet(500639);
    expect(source.linkedSkills).toContainEqual(expect.objectContaining({skillId:5101316,initialPassive:true}));
    expect(element(source,510131601).attributeID.rawValue).toBe(8);
    expect(source.sourceTables.skillsub_ele_value.find(row=>row.skillId===5101316&&row.elementId===510131601&&row.level===1)
      ?.valueParam).toBe('1#2200|2#0');
    expect(report.effects.petModifiers).toContainEqual(expect.objectContaining({targetId:pet.instanceId,timeMs:0,
      modifiers:[expect.objectContaining({attributeId:8,valueRaw:2200})]}));
    for(const slot of [1,2]){
      const controlId=source.slots[slot].levels[0].controlId;
      expect(table(source,'skillsub_logic',controlId)).toMatchObject({selfCDGroup:50000,selfCD:2000});
    }
    expect(source.slots[601].skillId).toBe(50063904);
    expect(source.slots[206].levels[1].level).toBe(2);
    expect(source.sourceTables.skillsub_ele_value.some(row=>row.elementId===500639005)).toBe(true);
    expect(report.effects.targetElements.some(row=>row.elementId===500639005&&row.admitted)).toBe(false);
  });

  it('runs actual F at its own level in the opened weak-break window while Q is level two',async()=>{
    const {report}=await settle(101010,[[12,0,'E'],[26,1100,'F']],{
      baseline:{targetToughness:180,targetJointStrikeEnemyId:311004},pet:{id:500639,signatureLevel:2,commandAtMs:false},
    });
    expect(report.nativePets.receipts).toContainEqual(expect.objectContaining({
      kind:'native-pet-skill-start',slot:601,skillId:50063904,skillLevel:1,spCost:0,timeMs:1320,
    }));
    expect(report.deltas).toContainEqual(expect.objectContaining({trackKey:'enemyHpDamage',
      sourceIdentity:expect.objectContaining({elementConfigId:500639000,skillId:50063904,skillLevel:1})}));
  });

  it('uses both live 533810 payloads without closing the Q cooldown window',async()=>{
    const {report,result}=await settle(101010,[[12,0,'E']],{observationMs:21000,pet:{id:500537,geneSlots:[{slot:1,geneId:533810}]}});
    const baseline=(await settle(101010,[[12,0,'E']],{observationMs:21000,pet:{id:500537}})).report;
    expect(report.nativePets.instances[0].attack).toBeGreaterThan(baseline.nativePets.instances[0].attack);
    expect(report.nativePets.instances[0].capturedModuleSkills).toMatchObject([
      {skillId:533810,status:'modeled',provenance:{sourceSnapshotId:live,origin:'geneSlots'}},
    ]);
    const feedback=report.effects.layers.filter(row=>row.kind==='native-pet-gene-cooldown');
    expect(feedback.map(row=>[row.elementId,row.targetSlot,row.valueRaw])).toEqual([[533810003,2,-1],[533810002,1,-1]]);
    const windows=projectCnTimelineReview(result,report).cooldownWindows.filter(row=>row.ownerKind==='kibo');
    const q=windows.find(row=>row.slot===206);
    expect(q).toMatchObject({endMs:21000,closed:false,transitions:[expect.objectContaining({kind:'cast'})]});
    expect(windows.flatMap(row=>row.transitions.filter(item=>item.kind==='modify').map(()=>row.slot))
      .every(slot=>[1,2].includes(slot))).toBe(true);
  });

  it('re-reads the actual ordinary and special pet overrides and the new 2064 source',()=>{
    const parameter=(source,skillId,level,elementId)=>source.sourceTables.skillsub_ele_value.find(row=>
      Number(row.skillId)===skillId&&row.level===level&&row.elementId===elementId);
    expect(parameter(readPet(500370),50037001,2,500370000)?.valueParam).toBe('1#10000|2#0|7#10000');
    expect(parameter(readPet(500370,beta),50037001,2,500370000)?.valueParam).toBe('1#1000|2#0|7#10000');
    expect(parameter(readPet(500313),508026,3,50802602)?.valueParam).toBe('1#900|2#0|3#0|7#10000');
    expect(parameter(readPet(500313,beta),508026,3,50802602)?.valueParam).toBe('1#890|2#0|3#0|7#10000');
    for(const id of [500557,500558]){
      expect(element(readPet(id),500557008)).toMatchObject({calculateType:{rawValue:1},formulaParams:{fields:{function_2:2064}}});
      expect(element(readPet(id,beta),500557008)).toMatchObject({calculateType:{rawValue:2},formulaParams:{fields:{function_2:2074}}});
    }
  });

  it('feeds the live level-two 500370 override into actual Q recovery',async()=>{
    const {report}=await settle(101010,[[12,0,'E']],{pet:{id:500370,signatureLevel:2},observationMs:12000});
    const recovery=report.nativePets.directRecovery.filter(row=>row.elementId===500370000);
    expect(recovery.map(row=>[row.before,row.after,row.generated])).toEqual([[0,1,1],[1,2,1],[2,3,1],[3,4,1],[4,5,1]]);
    expect(recovery.every(row=>row.levelBinding.effectiveLevel===2&&row.levelBinding.overrideRowIds.includes(105425))).toBe(true);
  });

  it('recovers exact 14 ticks / 42 SP (56 SP at 34% SPGETUP) for live 35102511 C4 Xiaoyu ultimate with time-stop paused auto SP, full/edit-fast parity and stopSharing',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const rAction=createCnPlanningActionDraft({catalog,characterId:101010,id:'r1',skillId:10101013,startMs:0});
    const c4Base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,talentRank:12,grade:4,initialEnergy:100};
    const directTicks=(report,actorId='actor-101010')=>(report.deltas??[]).filter(
      d=>d.trackKey==='selfEnergyChange'&&d.actorId===actorId&&d.delta>0&&!d.hitKey.startsWith('cn-auto-sp:'),
    );
    const autoTicks=(report,actorId='actor-101010')=>(report.deltas??[]).filter(
      d=>d.trackKey==='selfEnergyChange'&&d.actorId===actorId&&d.hitKey.startsWith('cn-auto-sp:'),
    );
    const spAt=(report,actorId,timeMs)=>{
      const pts=report.resourceCurves?.sp?.series?.find(s=>s.actorId===actorId)?.points??[];
      let value=0;
      for(const p of pts){if(p.timeMs<=timeMs)value=p.value;else break;}
      return value;
    };
    const expectedTimes=[2240,3240,4240,4680,5680,6680,7680,8680,9680,10680,11680,12680,13660,14660];
    // 1. Default Lv.100 12-stage C4 solo R: exact 14 direct ticks = 42 SP + ~5.22 auto SP (0..2220ms time-stop paused), full === edit-fast, <=256 KiB
    const fullRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[rAction],observationMs:20000,baseline:c4Base},
    });
    const fastRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'edit-fast',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[rAction],observationMs:20000,baseline:c4Base},
    });
    expect(fullRes.ok,fullRes.error).toBe(true);
    expect(fastRes.ok,fastRes.error).toBe(true);
    const dTicks=directTicks(fullRes.report);
    expect(dTicks.map(t=>t.timeMs)).toEqual(expectedTimes);
    expect(dTicks.map(t=>t.delta)).toEqual(Array(14).fill(3));
    expect(dTicks.reduce((sum,t)=>sum+t.delta,0)).toBe(42);
    expect(spAt(fullRes.report,'actor-101010',2220)).toBe(0);
    const autoBefore14660=autoTicks(fullRes.report).filter(t=>t.timeMs<=14660).reduce((sum,t)=>sum+t.delta,0);
    expect(autoBefore14660).toBeCloseTo(5.2208,2);
    expect(spAt(fullRes.report,'actor-101010',14660)).toBeCloseTo(42+autoBefore14660,4);
    expect(spAt(fastRes.report,'actor-101010',14660)).toBe(spAt(fullRes.report,'actor-101010',14660));
    expect(Buffer.byteLength(JSON.stringify(packCnEditFastResponse(fastRes)),'utf8')).toBeLessThanOrEqual(256*1024);
    expect((fullRes.report.unhandled?.actionEffects??[]).filter(e=>e?.elementId===101010216)).toEqual([]);
    // 2. Real-time SPGETUP threshold: 33% -> 3 on temp track (33%<33.34%), 4 on bond (33.8%>=33.34%) = 53 direct SP; 34% -> all 14 direct ticks = 4 (56 direct SP)
    const loadoutData=await loadCnPlanningSourceLoadout(live);
    const inspected=inspectCnCharacterPlanning({planning,actions:[rAction],teamSlots:[{characterId:101010}],baseline:c4Base,loadoutCatalog:loadoutData});
    const makePanel=spBp=>({
      kind:'captured-opening-panel',
      source:{kind:'r59-sp-threshold-test',sourceSnapshotId:live},
      elementPropertyIds:inspected.cultivation.panel.elementPropertyIds,
      attributes:[...inspected.cultivation.panel.attributes.filter(a=>a.id!==105),
        {id:105,effectiveValue:spBp,baseValue:spBp,percent:0,extraValue:0}],
    });
    const at33=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[rAction],observationMs:20000,
        baseline:{...c4Base,capturedOpeningPanel:makePanel(3300)}},
    });
    expect(at33.ok,at33.error).toBe(true);
    expect(directTicks(at33.report).map(t=>t.delta)).toEqual([3,3,3,4,4,4,4,4,4,4,4,4,4,4]);
    const at34=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[rAction],observationMs:20000,
        baseline:{...c4Base,capturedOpeningPanel:makePanel(3400)}},
    });
    expect(at34.ok,at34.error).toBe(true);
    expect(directTicks(at34.report).map(t=>t.delta)).toEqual(Array(14).fill(4));
    expect(directTicks(at34.report).reduce((sum,t)=>sum+t.delta,0)).toBe(56);
    // 3. Team stopSharing: Xiaoyu gets 14 direct ticks / 42 SP; teammate Chiyo gets 0 direct SP ticks (only back-field auto SP)
    const teamRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010,baseline:c4Base},{characterId:chiyo,baseline:{...c4Base,grade:0,initialEnergy:0}}],
        initialActorId:'actor-101010',actions:[rAction],observationMs:20000,baseline:c4Base},
    });
    expect(teamRes.ok,teamRes.error).toBe(true);
    expect(directTicks(teamRes.report,'actor-101010').reduce((sum,t)=>sum+t.delta,0)).toBe(42);
    expect(directTicks(teamRes.report,'actor-104001')).toEqual([]);
    // 4. C0 & C3 solo R: 0 direct SP ticks from 101010216
    for(const grade of [0,3]){
      const res=await runtime({
        kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[rAction],observationMs:20000,
          baseline:{...c4Base,grade}},
      });
      expect(res.ok,`C${grade}: ${res.error}`).toBe(true);
      expect(directTicks(res.report)).toEqual([]);
    }
  },60000);

  it('runs 35102511 front/back natural auto SP with additive 105+227, switch rate swap, and <=256 KiB 30s team edit-fast budget',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const loadoutData=await loadCnPlanningSourceLoadout(live);
    const zeroBase=(extra={})=>({...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,talentRank:12,grade:0,initialEnergy:0,...extra});
    const dodge=createCnPlanningActionDraft({catalog,characterId:101010,id:'d1',skillId:10101014,startMs:0});
    const spEnd=(rep,actorId)=>rep.resourceCurves?.sp?.series?.find(s=>s.actorId===actorId)?.points?.at(-1)?.value;
    // 1. Solo front 10s standing (0% bonus, no time stop) ~= 4.17 SP
    const solo10=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[dodge],observationMs:10000,baseline:zeroBase()},
    });
    expect(solo10.ok,solo10.error).toBe(true);
    expect(spEnd(solo10.report,'actor-101010')).toBeCloseTo(4.17,2);
    // 2. Two-hero 10s (no switch): front ~= 4.17 SP, back ~= 2.084 SP
    const team10=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010,baseline:zeroBase()},{characterId:chiyo,baseline:zeroBase()}],
        initialActorId:'actor-101010',actions:[dodge],observationMs:10000,baseline:zeroBase()},
    });
    expect(team10.ok,team10.error).toBe(true);
    expect(spEnd(team10.report,'actor-101010')).toBeCloseTo(4.17,2);
    expect(spEnd(team10.report,'actor-104001')).toBeCloseTo(2.084,2);
    // 3. Switch at 5000ms swaps front/back auto SP rates (0.4170 <-> 0.2084 SP/s)
    const sw=createCnPlanningSwitchDraft({catalog,id:'sw1',actorCharacterId:101010,targetCharacterId:chiyo,startMs:5000});
    const teamSw=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010,baseline:zeroBase()},{characterId:chiyo,baseline:zeroBase()}],
        initialActorId:'actor-101010',actions:[dodge,sw],observationMs:10000,baseline:zeroBase()},
    });
    expect(teamSw.ok,teamSw.error).toBe(true);
    const autoOf=(actorId,t)=>teamSw.report.deltas.find(d=>d.trackKey==='selfEnergyChange'&&d.actorId===actorId&&d.hitKey.startsWith('cn-auto-sp:')&&d.timeMs===t)?.delta;
    expect(autoOf('actor-101010',1000)).toBeCloseTo(0.417,3);
    expect(autoOf('actor-104001',1000)).toBeCloseTo(0.2084,3);
    expect(autoOf('actor-101010',8020)).toBeCloseTo(0.2084,3);
    expect(autoOf('actor-104001',8020)).toBeCloseTo(0.417,3);
    // 4. Additive SPGETUP (105=36%) + SPGETUP_AUTO (227=30%) without floor: 10 * 0.417 * 1.66 ~= 6.9222 SP
    const insp=inspectCnCharacterPlanning({planning,actions:[dodge],teamSlots:[{characterId:101010}],baseline:zeroBase(),loadoutCatalog:loadoutData});
    const boostPanel={
      kind:'captured-opening-panel',source:{kind:'r60-auto-sp-test',sourceSnapshotId:live},
      elementPropertyIds:insp.cultivation.panel.elementPropertyIds,
      attributes:[...insp.cultivation.panel.attributes.filter(a=>a.id!==105&&a.id!==227),
        {id:105,effectiveValue:3600,baseValue:3600,percent:0,extraValue:0},
        {id:227,effectiveValue:3000,baseValue:3000,percent:0,extraValue:0}],
    };
    const boosted=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101010}],initialActorId:'actor-101010',actions:[dodge],observationMs:10000,
        baseline:zeroBase({capturedOpeningPanel:boostPanel})},
    });
    expect(boosted.ok,boosted.error).toBe(true);
    expect(spEnd(boosted.report,'actor-101010')).toBeCloseTo(10*0.417*1.66,2);
    // 5. 30s 3-hero team: sparse auto-SP packets <= 150 and edit-fast payload <= 256 KiB
    const teamOpts={
      planning,
      teamSlots:[
        {characterId:101010,baseline:zeroBase({grade:4,initialEnergy:100})},
        {characterId:chiyo,baseline:zeroBase({initialEnergy:100})},
        {characterId:101014,baseline:zeroBase({initialEnergy:100,firstPassiveStartup:1})},
      ],
      initialActorId:'actor-101010',
      actions:[
        createCnPlanningActionDraft({catalog,characterId:101010,id:'r1',skillId:10101013,startMs:0}),
        createCnPlanningSwitchDraft({catalog,id:'sw1',actorCharacterId:101010,targetCharacterId:chiyo,startMs:6000}),
        createCnPlanningActionDraft({catalog,characterId:chiyo,id:'e2',skillId:10400112,startMs:9000}),
        createCnPlanningSwitchDraft({catalog,id:'sw2',actorCharacterId:chiyo,targetCharacterId:101014,startMs:14000}),
        createCnPlanningActionDraft({catalog,characterId:101014,id:'e3',skillId:10101412,startMs:17000}),
      ],
      observationMs:30000,baseline:zeroBase({initialEnergy:100}),
    };
    const [tFull,tFast]=await Promise.all([
      runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options:teamOpts}),
      runtime({kind:'cn-planning',bossScope:true,resultMode:'edit-fast',options:teamOpts}),
    ]);
    expect(tFull.ok,tFull.error).toBe(true);
    expect(tFast.ok,tFast.error).toBe(true);
    expect(tFull.report.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.hitKey.startsWith('cn-auto-sp:')).length).toBeLessThanOrEqual(150);
    expect(Buffer.byteLength(JSON.stringify(packCnEditFastResponse(tFast)),'utf8')).toBeLessThanOrEqual(256*1024);
  },60000);

  it('applies skillsub_ele_value 4167 override and permanent-panel-only baseValue for Lanxiangzi 101014 P1 (101014153)',async()=>{
    const runtime=createCnPlanningWorkerRuntime();
    const loadoutData=await loadCnPlanningSourceLoadout(live);
    const lanBase={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,talentRank:12,grade:0,initialEnergy:100,firstPassiveStartup:1};
    const lanE=createCnPlanningActionDraft({catalog,characterId:101014,id:'e1',skillId:10101412,startMs:0});
    // 1. Default Lv.100 12-stage (baseMastery=685): override 1#4167 -> 500 + 685*4167/10000 = 785.4395 (not raw 3846 -> 763.451)
    const defRes=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{planning,teamSlots:[{characterId:101014}],initialActorId:'actor-101014',actions:[lanE],observationMs:6000,baseline:lanBase},
    });
    expect(defRes.ok,defRes.error).toBe(true);
    const defRow=defRes.report.effects.layers.find(r=>r.elementId===101014153);
    expect(defRow?.valueRaw).toBeCloseTo(500+685*4167/10000,2);
    expect(defRow?.levelBinding?.skillId).toBe(10101412);
    // 2. Permanent extra mastery (2229 -> effectiveValue=960) scales to 900.032 (9%) and >=1200 caps at 1000 (10%)
    const insp=inspectCnCharacterPlanning({planning,actions:[lanE],teamSlots:[{characterId:101014}],baseline:lanBase,loadoutCatalog:loadoutData});
    const runWithMastery=async eff=>{
      const panel={
        kind:'captured-opening-panel',source:{kind:'r60-lan-p1',sourceSnapshotId:live},
        elementPropertyIds:insp.cultivation.panel.elementPropertyIds,
        attributes:insp.cultivation.panel.attributes.map(a=>a.id===229?{...a,baseValue:685,percent:0,extraValue:eff-685,effectiveValue:eff}:a),
      };
      const res=await runtime({
        kind:'cn-planning',bossScope:true,resultMode:'full',
        options:{planning,teamSlots:[{characterId:101014}],initialActorId:'actor-101014',actions:[lanE],observationMs:6000,
          baseline:{...lanBase,capturedOpeningPanel:panel}},
      });
      expect(res.ok,res.error).toBe(true);
      return res.report.effects.layers.find(r=>r.elementId===101014153)?.valueRaw;
    };
    expect(await runWithMastery(960)).toBeCloseTo(500+960*4167/10000,2);
    expect(await runWithMastery(1440)).toBe(1000);
    // 3. In-battle dynamic mastery buffs (e.g., Xiaoyu R +2500 mastery buff before Lanxiangzi E) do NOT alter 101014153
    const teamDynamic=await runtime({
      kind:'cn-planning',bossScope:true,resultMode:'full',
      options:{
        planning,
        teamSlots:[{characterId:101010,baseline:{...lanBase,firstPassiveStartup:0}},{characterId:101014,baseline:lanBase}],
        initialActorId:'actor-101010',
        actions:[
          createCnPlanningActionDraft({catalog,characterId:101010,id:'r1',skillId:10101013,startMs:0}),
          createCnPlanningSwitchDraft({catalog,id:'sw1',actorCharacterId:101010,targetCharacterId:101014,startMs:6000}),
          createCnPlanningActionDraft({catalog,characterId:101014,id:'e2',skillId:10101412,startMs:7500}),
        ],
        observationMs:14000,baseline:lanBase,
      },
    });
    expect(teamDynamic.ok,teamDynamic.error).toBe(true);
    const dynRow=teamDynamic.report.effects.layers.find(r=>r.elementId===101014153);
    expect(dynRow?.valueRaw).toBeCloseTo(defRow.valueRaw,3);
  },60000);

  it('triggers Xiaofudie 500043 Q wind overlimit (796) at 1/2 wind marks without consuming marks and skips at 0 marks',async()=>{
    const petSource=readPet(500043);
    const xiaoyu=await loadCnCharacterRuntimeSource(101010,live);
    const loadoutData=withCnBossLoadoutReference(await loadCnPlanningSourceLoadout(live),1);
    const deps=[{ownerActorId:'actor-101010',petId:500043,petLevel:72,signatureLevel:1,initialSp:100,geneSlots:[]}];
    const runBase={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,characterLevel:100,talentRank:12,grade:0,initialEnergy:100};
    const runCase=(actions,qMs)=>{
      const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({
        planning,teamSlots:[{characterId:101010}],actions,observationMs:10000,
        baseline:runBase,petDeployments:deps,petCatalogue:[petSource.pet],
      },xiaoyu,loadoutData),{deployments:deps,sources:[petSource],commands:[{id:'pet-q',ownerActorId:'actor-101010',timeMs:qMs}]});
      return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulateForCnReport(input));
    };
    const inspect=rep=>({
      pack:(rep.effects?.consumePacks??[]).find(p=>p.elementId===500185024),
      hits796:rep.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.sourceIdentity?.asset?.endsWith('ast_796.asset')),
      windConsumes:(rep.effects?.wind??[]).filter(w=>w.kind==='consume'),
    });
    // 0 wind marks -> no 796
    const c0=inspect(runCase([createCnPlanningActionDraft({catalog,characterId:101010,id:'d1',skillId:10101014,startMs:0})],1000));
    expect(c0.pack).toMatchObject({inventory:{750:0},selectedCount:0,consumedCount:0,injectedElementIds:[]});
    expect(c0.hits796).toHaveLength(0);
    // 1 wind mark (Xiaoyu A1..A5) -> triggers 796, wind mark NOT consumed (stays 1)
    const plan5=resolveCnStaticNormalChainPlan({planning,actions:[],characterId:101010,skillId:10101001,startMs:0,ids:['A1','A2','A3','A4','A5'],observationMs:10000,baseline:runBase});
    const c1=inspect(runCase(plan5.actions,5000));
    expect(c1.pack).toMatchObject({inventory:{750:1},selectedCount:1,consumedCount:0,injectedElementIds:[799]});
    expect(c1.hits796.length).toBeGreaterThanOrEqual(1);
    expect(c1.hits796[0].delta).toBeGreaterThan(0);
    expect(c1.windConsumes).toHaveLength(0);
    // 2 wind marks (Xiaoyu R@0) -> triggers 796, wind marks NOT consumed (stays 2)
    const c2=inspect(runCase([createCnPlanningActionDraft({catalog,characterId:101010,id:'r1',skillId:10101013,startMs:0})],5500));
    expect(c2.pack).toMatchObject({inventory:{750:2},selectedCount:1,consumedCount:0,injectedElementIds:[799]});
    expect(c2.hits796.length).toBeGreaterThanOrEqual(1);
    expect(c2.hits796[0].delta).toBeGreaterThan(0);
    expect(c2.windConsumes).toHaveLength(0);
  },60000);
});
