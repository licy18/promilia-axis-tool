import {readFile,writeFile,rename,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readPetObservationRemainder} from './pet-observation-remainder.mjs';

const directory=dirname(fileURLToPath(import.meta.url));
const root=resolve(directory,'../..');
const productionSources=resolve(root,'src/data/generated/cn-character-sources/cn-pc-3217420-planning');
const sources=process.argv[2]==='production'?productionSources:resolve(directory,process.argv[2]??'owner-sources-r2');
const summonStage=process.env.PROMILIA_PUBLIC_SUMMON_SOURCES;
const observationMs=Number(process.env.PROMILIA_PUBLIC_OBSERVATION_MS??12000);
const pickupSeed=process.env.PROMILIA_PUBLIC_PICKUP_SEED;
const read=async path=>JSON.parse(await readFile(path,'utf8'));
async function readCharacterSource(characterId){
  const source=await read(resolve(sources,`cnCharacterSource_${characterId}.json`));
  if(summonStage){
    const payload=await read(resolve(directory,summonStage,`summon-source-${characterId}.json`)).catch(error=>{
      if(error.code==='ENOENT')return null;
      throw error;
    });
    if(payload){
      assert.equal(payload.sourceSnapshotId,source.sourceSnapshotId);
      assert.equal(payload.ownerKey,source.bundle.ownerKey);
      source.summonSource=payload;
    }
  }
  return source;
}
const all=process.argv[3]==='all';
const summonTeam=process.argv[3]==='summon-team';
const pickupTeam=process.argv[3]==='pickup-team';
const loadoutTeam=process.argv[3]==='loadout-team';
const loadoutRefinements=process.argv[3]==='loadout-refinements';
const cooldownControls=process.argv[3]==='cooldown-controls';
const cooldownMatrix=process.argv[3]==='cooldown-loadout-matrix';
const sharedShield=process.argv[3]==='shared-shield';
const dealBreak=process.argv[3]==='deal-break';
const partyAndPeriodic=['party-buff','periodic-buff'].includes(process.argv[3]);
const markWindow=process.argv[3]==='mark-window';
const entryListener=process.argv[3]==='entry-listener';
const compositeSoul=['training-soul','charge-soul','owl-soul','feather-soul'].includes(process.argv[3]);
const weakPoint=process.argv[3]==='weak-point';
const actionImmunity=process.argv[3]==='action-immunity';
const ownerSp=process.argv[3]==='owner-sp';
const recentTuning=process.argv[3]==='recent-tuning';
const nonoOwnFilter=process.argv[3]==='nono-own-filter';
const sharedBaseHp=process.argv[3]==='shared-base-hp';
const summerExit=process.argv[3]==='summer-exit';
const roleTriggerSample=['aeniss-sp','giselle-break','lan-ice','lily-guard','pet-command','pet-loadout','pet-ordinary','pet-catalogue',
  'pet-batch','pet-consume-pack','joint-windows','joint-strike','joint-roster'].includes(process.argv[3]);
const planningSample=process.argv[3]==='team'||summonTeam||pickupTeam||loadoutTeam||loadoutRefinements||cooldownControls||cooldownMatrix||sharedShield||dealBreak||partyAndPeriodic||markWindow||entryListener||compositeSoul||weakPoint||actionImmunity||ownerSp||recentTuning||nonoOwnFilter||sharedBaseHp||summerExit||roleTriggerSample;
const characterIds=all?(await read(sources===productionSources?resolve(root,'src/data/cn3217420PlanningCatalog.json'):
  resolve(sources,'roster.json'))).characters.map(hero=>hero.characterId):
  [Number(process.argv[3]??101010)];
const sharedCore=process.env.PROMILIA_PUBLIC_REPLAY_CORE?resolve(directory,process.env.PROMILIA_PUBLIC_REPLAY_CORE):null;
const compileOnly=process.argv[3]==='compile-core';
if(sharedCore)assert(sharedCore.startsWith(directory+sep)&&sharedCore.endsWith('.mjs'),'共享回放模块需要位于当前验收目录');
if(compileOnly)assert(sharedCore,'编译共享模块需要指定 PROMILIA_PUBLIC_REPLAY_CORE');
const scratch=sharedCore?null:await mkdtemp(resolve(directory,'replay-'));
const modulePath=sharedCore??resolve(scratch,'core.mjs');
try {
  if(!sharedCore||compileOnly)await build({stdin:{resolveDir:root,contents:[
    "export {createCnCharacterSourceInput} from './src/domain/cnCharacterSourceInput.js';",
    "export {createCnCharacterPlanningInput} from './src/domain/cnCharacterPlanning.js';",
    "export {createCnTeamPlanningInput} from './src/domain/cnTeamPlanning.js';",
    "export {applyCnBossReleaseScope} from './src/domain/cnBossRelease.js';",
    "export {createCanonicalHeadlessCombatCore} from './src/simulation/headless/canonicalHeadlessCombatCore.js';",
    "export {createCnResultReport} from './src/simulation/projection/cnHeadlessResultReport.js';",
    "export {createCnPlanningWorkerRuntime} from './src/features/workbench/cnPlanningWorkerRuntime.js';",
    "export {createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from './src/domain/cnPlanningDraft.js';",
    "export {CN_PLANNING_REFERENCE_BASELINE} from './src/domain/cnPlanningCalculation.js';",
    "export {createImmutableRuntimeSource} from './src/domain/immutableRuntimeData.js';",
    "export {compileCnPetTemplatePanel} from './src/simulation/mechanics/cnPetCommandRuntime.js';",
  ].join('\n')},outfile:modulePath,bundle:true,platform:'node',format:'esm',logLevel:'silent',
    define:{'import.meta.env':JSON.stringify({MODE:'cn-boss-public-beta'})}});
  if(compileOnly)console.log(JSON.stringify({output:modulePath}));
  else await replayCore(modulePath);
} finally {
  if(scratch){
    await unlink(modulePath).catch(()=>{});
    await rmdir(scratch).catch(()=>{});
  }
}

async function replayCore(modulePath){
  const coreModule=await import(pathToFileURL(modulePath).href);
  if(planningSample)await replayPlanningSample(coreModule);
  const {createCnCharacterSourceInput,applyCnBossReleaseScope,createCanonicalHeadlessCombatCore,createCnResultReport}=coreModule;
  const records=[];
  for(const characterId of planningSample?[]:characterIds){
    const source=await readCharacterSource(characterId);
    source.sourceTables.weakBreakReference??=await read(resolve(directory,'player-data/cnWeakBreakReference.json'));
    source.roster.evidence??=['work/cn-open-beta-3217420/native-tables/report.json'];
    const actions=source.roster.characters[0].actions;
    for(const {skillId} of actions.filter(row=>!process.argv[4]||row.skillId===Number(process.argv[4]))){
      let record;
      try {
        const input=applyCnBossReleaseScope(createCnCharacterSourceInput({...source,actions:[{id:'play',skillId,startMs:0}],observationMs,
          baseline:{attack:1000,actorDefense:1000,actorMaxHp:10000,targetDefense:500,mastery:80,breakValue:375,characterLevel:50,
            initialEnergy:Number(process.argv[5]??100),skillLevel:1}}));
        if(pickupSeed){
          assert.equal(characterId,107002);
          input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=Number(pickupSeed);
          input.cnCombatContract.actorHpBaselines={'actor-107002':{initialHp:5000,maxHp:10000,
            source:'declared-injured-actor-health-reference',initialHpPercent:50}};
        }
        const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
        const run=core.simulate({project:input.project,cnCombatContract:input.cnCombatContract});
        const report=createCnResultReport(run,'3217420 固定 Boss');
        record={characterId,skillId,identity:report.identity,totals:report.totals,pendingDamage:report.pendingDamageActions.length,
          actionEffects:report.unhandled.actionEffects};
        if(pickupSeed){
          assert(report.recoveryPickups.length>0,'Expected a source ball to contact the standing capsule');
          assert(report.totals.selfEnergyChange>0,'Expected recovery SP to enter the actor ledger');
          record.pickups=report.recoveryPickups.length;
        }
        if(!all)await writeFile(resolve(directory,`smoke-${pickupSeed?'pickup-':summonStage?'staged-summon-':''}${skillId}.json`),JSON.stringify(report,null,2)+'\n');
      } catch(error) {
        process.exitCode=1;
        record={characterId,skillId,error:error.message};
        if(!all)console.error(error.stack?.split('\n').slice(1,8).join('\n'));
      }
      records.push(record);
      if(!all||record.error)console.log(JSON.stringify(record));
    }
  }
  if(all){
    const summary={characters:characterIds.length,inputs:records.length,
      completed:records.filter(row=>row.identity).length,pendingDamage:records.filter(row=>row.pendingDamage>0).length,
      effectGaps:records.filter(row=>row.actionEffects?.length).length,scope:`单次公开输入，固定 Boss ${observationMs}ms 观察`};
    const receipt=process.env.PROMILIA_PUBLIC_CENSUS_RECEIPT??'runtime-census.json';
    assert(/^runtime-census(?:-[a-z0-9-]+)?\.json$/.test(receipt),'角色普查回执须保存在当前来源目录');
    await writeFile(resolve(directory,receipt),JSON.stringify({...summary,records},null,2)+'\n');
    console.log(JSON.stringify(summary));
  }
}

async function replayTimedPetSignature({source,opening,replay,commandAt,replayWithoutSpCost}){
  const needsLongerWindow=result=>result.ok&&readPetObservationRemainder(result.report).pending.some(row=>row.reason?.endsWith('observation-incomplete'));
  let initial=await replay([opening],51000);
  if(needsLongerWindow(initial))initial=await replay([opening],90000);
  if(!initial.ok)return {error:initial.error};
  const getCasts=report=>report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
  const formEvents=initial.report.nativePets.formEvents??[];
  const timers=formEvents.filter(event=>event.kind==='native-pet-form-timer'&&event.passed);
  const selections=formEvents.filter(event=>event.kind==='native-pet-skill-form-selected'&&event.requestedSkillIndex>0);
  const expected=source.alternateForms.map(form=>form.requestedSkillIndex).sort((a,b)=>a-b);
  if(getCasts(initial.report).length!==1||timers.length<expected.length||
      JSON.stringify(selections.map(event=>event.requestedSkillIndex))!==JSON.stringify(expected))
    return {error:'当前来源的首次特技未依次触发所有定时形态',formEvents};

  const witnesses=[],effectKinds=new Set(),effectSources=new Set(),pendingReasons=new Set(),ordinaryAtObservation=[];
  let alternateHits=0,pending=0;
  const collectGaps=report=>{
    const remainder=readPetObservationRemainder(report);
    pending+=remainder.pending.length;
    ordinaryAtObservation.push(...remainder.ordinaryAtObservation);
    for(const row of remainder.pending)pendingReasons.add(row.reason);
    const castIds=new Set(getCasts(report).map(row=>row.nativePetCastId));
    for(const row of [...report.unhandled.actionEffects,...report.unhandled.targetEffects,...report.unhandled.bullets,
        ...report.unhandled.programOperations.filter(row=>castIds.has(row.nativePetCastId)),
        ...(report.nativePets.unboundDirectContacts??[])]){
      const kind=row.type??row.elementType??row.behaviorType??row.instruction?.behaviorType??row.reason;
      effectKinds.add(kind);
      effectSources.add([kind,row.sourceKey??row.elementId,row.reason].filter(value=>value!=null).join(' / '));
    }
  };
  collectGaps(initial.report);
  // Keep the gauge available in this comparison only. The production replay
  // above retains its authored SP cost, timers, dispels and slot selection.
  for(const {timeMs,requestedSkillIndex:formIndex} of selections){
    const command=commandAt(timeMs+1000);
    let observedMs=command.startMs+16000;
    let result=await replayWithoutSpCost([opening,command],observedMs);
    if(needsLongerWindow(result)){
      observedMs=command.startMs+50000;
      result=await replayWithoutSpCost([opening,command],observedMs);
    }
    if(!result.ok)return {error:result.error,formIndex,formEvents,witnesses};
    const {report}=result;
    const receipt=report.nativePets.receipts.find(row=>row.kind==='native-pet-command-receipt'&&
      row.timeMs===command.startMs&&row.admitted);
    const cast=receipt&&getCasts(report).find(row=>row.nativePetCommandId===receipt.id);
    const expectedPlayer=source.alternateForms.find(form=>form.requestedSkillIndex===formIndex).playerSkillId;
    if(cast?.formIndex!==formIndex||cast.playerSkillId!==expectedPlayer)
      return {error:'形态选择未落到对应原生特技播放器',formIndex,formEvents,cast,witnesses};
    const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetCastId===cast.nativePetCastId);
    if(!hits.length)return {error:'当前形态缺少伤害结算',formIndex,formEvents,cast,witnesses};
    collectGaps(report);
    alternateHits+=hits.length;
    witnesses.push({formIndex,playerSkillId:cast.playerSkillId,timeMs:cast.timeMs,observedMs,hits:hits.length,
      damage:hits.reduce((sum,row)=>sum+row.delta,0)});
  }
  return {formEvents,productionRemainingSp:initial.report.nativePets.instances[0].remainingSp,
    alternateInputPolicy:'test-only-zero-signature-sp-cost',witnesses,alternateHits,pending,pendingReasons:[...pendingReasons],
    ordinaryAtObservation,effectKinds:[...effectKinds],effectSources:[...effectSources]};
}

async function replayPlanningSample({createCnPlanningWorkerRuntime,createCurrentCnPlanning,createCnPlanningActionDraft,
  createCnPlanningSwitchDraft,createCnTeamPlanningInput,createCnCharacterPlanningInput,applyCnBossReleaseScope,createCanonicalHeadlessCombatCore,
  createCnResultReport,CN_PLANNING_REFERENCE_BASELINE,createImmutableRuntimeSource,compileCnPetTemplatePanel}){
  const planning=createCurrentCnPlanning();
  const loadCharacterSource=async (id,snapshotId)=>{
    const source=await readCharacterSource(id);
    assert.equal(source.sourceSnapshotId,snapshotId);
    return source;
  };
  const worker=createCnPlanningWorkerRuntime({loadCharacterSource});
  const han=101003,xiaoyu=101010;
  const skill=(id,actorCharacterId,skillId,startMs)=>createCnPlanningActionDraft({id,characterId:actorCharacterId,skillId,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({id,actorCharacterId,targetCharacterId,startMs});
  if(cooldownMatrix){
    const folder=resolve(directory,'cooldown-properties-115-118');
    const before=await read(resolve(folder,'loadout-growth-before.json'));
    assert.equal(before.sourceSnapshotId,planning.source.sourceSnapshotId);
    assert.equal(before.blockedCases.length,320);
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,maxHp:1000000,targetToughness:100000};
    const observed=new Map(),cases=[];
    for(const witness of before.blockedCases){
      const {group,scene,heroId,loadout,attributes}=witness;
      const key=JSON.stringify({scene,heroId,loadout});
      if(!observed.has(key)){
        try {
          const skillId=heroId*100+12;
          const wearer={...baseline,nativeLoadout:1,...loadout};
          const actions=[skill('equipped-starcall',heroId,skillId,0)];
          const teamSlots=[{characterId:heroId}];
          if(scene==='team'){
            teamSlots.push({characterId:han});
            actions.push(swap('to-teammate',heroId,han,4000),skill('teammate-starcall',han,10100312,6000));
          }
          const output=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
            planning,actions,teamSlots,initialActorId:`actor-${heroId}`,observationMs:20000,
            baseline:wearer,baselinesByCharacter:{[heroId]:wearer,[han]:baseline},
          }});
          assert(output.ok,output.error);
          const {report}=output;
          assert.equal(report.identity.dataBuild,'3217420');
          const panel=report.cultivationAttributes.find(row=>row.actorId===`actor-${heroId}`)?.loadout;
          assert(panel?.complete);
          assert.deepEqual(panel.components.flatMap(component=>component.attributes.filter(attr=>[115,118].includes(attr.id))),attributes);
          assert.equal(panel.localCooldownReference?.serverWriteback,false);
          assert.equal(panel.localCooldownReference.staticEquipmentAffectsPeriod,false);
          const nextReadyAtMs=report.cooldownReadiness.find(row=>row.actorId===`actor-${heroId}`&&row.skillId===skillId)?.nextReadyAtMs;
          assert(Number.isSafeInteger(nextReadyAtMs),'星鸣技缺少本地冷却回执');
          const damageFor=id=>report.deltas.filter(row=>row.actionId===id&&row.trackKey==='enemyHpDamage')
            .reduce((sum,row)=>sum+row.delta,0);
          const damage=damageFor('equipped-starcall'),teammateDamage=damageFor('teammate-starcall');
          assert(damage>0&&(scene==='solo'||teammateDamage>0),'固定 Boss 动作没有实际扣血');
          assert.deepEqual(report.pendingDamageActions,[]);
          observed.set(key,{damage,teammateDamage,nextReadyAtMs});
        }catch(error){
          observed.set(key,{error:error.message});
          console.error(JSON.stringify({group,scene,loadout,error:error.message}));
        }
      }
      cases.push({...witness,...observed.get(key)});
    }
    const passed=cases.filter(row=>!row.error).length;
    const result={sourceSnapshotId:before.sourceSnapshotId,scope:'原受阻装配逐格使用生产 Worker 回放星鸣技，组队样例追加实际切人和队友星鸣技',
      serverWriteback:false,nativeCooldownObserved:false,count:cases.length,distinctReplays:observed.size,passed,cases};
    await writeFile(resolve(folder,'loadout-growth-runtime-replay.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify({count:cases.length,distinctReplays:observed.size,passed}));
    if(passed!==cases.length)process.exitCode=1;
    return;
  }
  if(cooldownControls){
    const auditDirectory=resolve(directory,'cooldown-properties-115-118');
    const controls=await read(resolve(auditDirectory,'four-way-gear-controls.json'));
    assert.equal(controls.sourceSnapshotId,planning.source.sourceSnapshotId);
    const cases=[];
    for(const characterId of controls.characterIds){
      const skillId=characterId*100+12;
      const grades=characterId===112002?[0,1]:[0];
      for(const grade of grades)for(const entry of controls.cases){
        const nativeEquipment=entry.gear.map(({id,level,quality,grade})=>({id,level,quality,grade}));
        const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,nativeEquipment,
          grade,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000,targetToughness:100000};
        const first=skill('first-starcall',characterId,skillId,0);
        const secondId='second-starcall';
        const replay=(secondMs=null)=>worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
          planning,baseline,teamSlots:[{characterId}],observationMs:48000,
          actions:secondMs==null?[first]:[first,skill(secondId,characterId,skillId,secondMs)],
        }});
        const result=await replay();
        const record={characterId,grade,skillId,gearCase:entry.id,attributes:entry.attributes};
        assert(result.ok,`${characterId}/${grade}/${entry.id} ${result.error}`);
        assert.equal(result.report.identity.dataBuild,'3217420');
        const loadout=result.report.cultivationAttributes.find(row=>row.actorId===`actor-${characterId}`)?.loadout;
        assert(loadout?.complete);
        const attributes=loadout.components.flatMap(component=>component.attributes);
        assert.deepEqual(Object.fromEntries([115,118].map(id=>[id,attributes.filter(row=>row.id===id)
          .reduce((value,row)=>value+row.value,0)])),entry.attributes);
        if(Object.values(entry.attributes).some(value=>value!==0))
          assert.equal(loadout.localCooldownReference?.staticEquipmentAffectsPeriod,false);
        const readiness=result.report.cooldownReadiness.find(row=>row.skillId===skillId&&row.slot===3);
        const nextReadyAtMs=readiness?.nextReadyAtMs;
        assert(Number.isSafeInteger(nextReadyAtMs)&&nextReadyAtMs>=20,'星鸣技缺少下一次来源可用帧');
        assert.equal(readiness.localCooldownReference?.serverWriteback,false);
        const gearControl=cases.find(row=>row.characterId===characterId&&row.grade===grade&&row.gearCase==='control');
        if(gearControl)assert.equal(nextReadyAtMs,gearControl.nextReadyAtMs,'静态词条改变了本地复放边界');
        const rejected=await replay(nextReadyAtMs-20);
        assert.equal(rejected.ok,false,'预计可用帧之前已允许复放');
        assert.match(rejected.error,/来源冷却尚未恢复/);
        const repeated=await replay(nextReadyAtMs);
        assert(repeated.ok,repeated.error);
        const secondDamage=repeated.report.deltas.filter(row=>row.actionId===secondId&&row.trackKey==='enemyHpDamage')
          .reduce((total,row)=>total+row.delta,0);
        assert(secondDamage>0,'首个允许的复放帧必须实际出伤');
        cases.push({...record,admitted:true,baseCooldownMs:readiness.cooldownMs,nextReadyAtMs,
          rejectedAtMs:nextReadyAtMs-20,secondDamage});
      }
    }
    const aeniss=cases.filter(row=>row.characterId===112002&&row.gearCase==='control');
    assert.equal(aeniss.length,2);
    assert.deepEqual(aeniss.map(row=>row.nextReadyAtMs),[24020,20180],'艾妮丝一弦必须保有动态减冷却');
    await writeFile(resolve(auditDirectory,'workbench-cooldown-local-replay.json'),JSON.stringify({
      sourceSnapshotId:controls.sourceSnapshotId,scope:'生产 Worker 固定 Boss 冷却复放边界',
      serverWriteback:false,nativeCooldownObserved:false,cases,
    },null,2)+'\n');
    console.log(JSON.stringify({cases:cases.length,admitted:cases.filter(row=>row.admitted).length,
      controls:aeniss.map(({grade,nextReadyAtMs})=>({grade,nextReadyAtMs}))}));
    return;
  }
  if(roleTriggerSample){
    const mode=process.argv[3],cases=[];
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,targetToughness:100000,maxHp:10000000};
    const run=async (team,actions,{observationMs=50000,...options}={},runtime=worker)=>{
      const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
        planning,teamSlots:team.map(characterId=>({characterId})),actions,baseline,observationMs,...options,
      }});
      assert(result.ok,result.error);
      assert.equal(result.report.identity.dataBuild,'3217420');
      if(mode!=='lan-ice')assert.deepEqual(result.report.pendingDamageActions,[]);
      return result.report;
    };
    if(mode==='pet-consume-pack'){
      const dataDir=resolve(directory,process.env.PROMILIA_PUBLIC_PET_BATCH_DIR??'pet-batch-native-forms');
      const commands=(await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'))).actions;
      const samples=[
        {petId:500043,characterId:111001,primeSkill:11100112,stackId:750,packId:500185024},
        {petId:500058,characterId:101003,primeSkill:10100312,stackId:150,packId:500058014},
        {petId:500118,characterId:112002,primeSkill:11200212,stackId:950,packId:500118012}
      ];
      for(const sample of samples){
        const {petId,characterId,primeSkill,stackId,packId}=sample;
        const actorId=`actor-${characterId}`,command=commands.find(row=>row.characterId===characterId);
        assert(command,'样例角色缺少公测奇波指挥');
        const pet=await read(resolve(dataDir,`pet-source-${petId}.json`));
        const runtime=createCnPlanningWorkerRuntime({loadCharacterSource,loadPetSource:async id=>{
          assert.equal(id,petId);return pet;
        }});
        const attempts=[];
        for(const prepareMark of [false,true]){
          const actions=[...(prepareMark?[skill('mark-primer',characterId,primeSkill,0)]:[]),
            skill('command',characterId,command.skillId,7500)];
          const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
            planning,teamSlots:[{characterId}],actions,baseline,observationMs:20000,
            petDeployments:[{ownerActorId:actorId,petId,petLevel:81,initialSp:compileCnPetTemplatePanel(pet).get(6)}]
          }});
          if(!result.ok){attempts.push({prepareMark,error:result.error});continue;}
          const {report}=result;
          const casts=report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
          const castIds=new Set(casts.map(row=>row.nativePetCastId));
          const packs=report.effects.consumePacks.filter(row=>row.elementId===packId&&castIds.has(row.nativePetCastId));
          const hits=report.effects.commonMarkHits.filter(row=>castIds.has(row.sourceIdentity?.nativePetCastId));
          const sp=(report.nativePets.directRecovery??[]).filter(row=>castIds.has(row.nativePetCastId));
          attempts.push({prepareMark,casts:casts.map(row=>({id:row.nativePetCastId,timeMs:row.timeMs})),
            packs,hits,sp,pending:report.pendingDamageActions.length,actionEffects:report.unhandled.actionEffects,
            bulletEffects:report.unhandled.bullets,targetEffects:report.unhandled.targetEffects});
        }
        const receipt={...sample,attempts};
        cases.push(receipt);
        console.log(JSON.stringify({petId,stackId,attempts:attempts.map(row=>({primed:row.prepareMark,error:row.error,pending:row.pending,
          casts:row.casts?.length,packs:row.packs?.map(p=>[p.selectedCount,p.consumedCount,p.hasExecutedTarget]),
          hits:row.hits?.map(h=>[h.generatedMarkKind,h.enemyHpDamage]),sp:row.sp?.map(s=>s.applied)}))}));
      }
      await writeFile(resolve(directory,'pet-bullet-consume-pack-witness.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
      return;
    }
    if(mode==='pet-batch'){
      const dataDir=resolve(directory,process.env.PROMILIA_PUBLIC_PET_BATCH_DIR??'pet-batch-sources');
      const inventory=await read(resolve(dataDir,'pet-source-report.json'));
      assert.equal(inventory.dataBuild,'3217420');
      const configured=process.env.PROMILIA_PUBLIC_PET_CONFIGURED==='1';
      const formsScope=process.env.PROMILIA_PUBLIC_PET_FORMS;
      const contactEvidence=process.env.PROMILIA_PUBLIC_PET_CONTACT_EVIDENCE==='1';
      const sourcesDir=configured?resolve(root,'src/data/generated/cn-pet-sources/cn-pc-3217420-planning'):dataDir;
      const publicRows=configured?(await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'))).pets
        .map(pet=>({petId:pet.id,file:`pet-source-${pet.id}.json`})):inventory.exported.filter(row=>row.publicIdentity);
      const byId=new Map(publicRows.map(row=>[row.petId,row])),limit=Number(process.argv[4]??0),cohorts=new Map();
      for(const row of limit?publicRows:[]){
        const source=await read(resolve(sourcesDir,row.file));
        const slots=source.ordinaryResponseSource.slots.map(slot=>{
          const controlId=source.slots[slot].levels[0].controlId;
          const logic=source.sourceTables.skillsub_logic.find(item=>item.skillId===controlId);
          const control=source.controls.find(item=>item.controlId===controlId);
          return [logic.petSkillLogicTag,control.program.instructions.some(op=>op.opcode==='spawn-bullets')];
        });
        const skillShapes=[206,601].map(slot=>{
          const controlId=source.slots[slot].levels[0].controlId;
          const control=source.controls.find(item=>item.controlId===controlId);
          return [control.program.instructions.some(op=>op.opcode==='spawn-bullets'),
            control.program.instructions.some(op=>op.behaviorType==='ConfigSkillTimelineData')];
        });
        const key=JSON.stringify([source.pet.behaviorType,slots,skillShapes]);
        if(!cohorts.has(key))cohorts.set(key,[]);
        cohorts.get(key).push(row.petId);
      }
      const actorSource=createImmutableRuntimeSource(await loadCharacterSource(xiaoyu,planning.source.sourceSnapshotId),source=>[
        source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,source.roster,
        source.summonSource,source.actionPresentations,source.gradeSource,source.runtimeElementDependencies]);
      let currentPet=null;
      const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>actorSource,loadPetSource:async id=>{
        assert.equal(currentPet?.pet.id,id);
        return currentPet;
      }});
      const actorId=`actor-${xiaoyu}`;
      const shards=Number(process.argv[5]??1),shard=Number(process.argv[6]??0);
      assert(Number.isSafeInteger(shards)&&shards>=1&&Number.isSafeInteger(shard)&&shard>=0&&shard<shards);
      const retry=process.env.PROMILIA_PUBLIC_PET_RETRY;
      const retryName=process.env.PROMILIA_PUBLIC_PET_RETRY_NAME;
      const chosenIds=process.env.PROMILIA_PUBLIC_PET_IDS?.split(',').map(Number);
      const extendIncomplete=process.env.PROMILIA_PUBLIC_PET_EXTEND_INCOMPLETE==='1';
      if(configured)assert(!limit&&!retry,'已配置目录复验需要完整逐项样例');
      if(chosenIds)assert(retryName&&!retry&&!limit&&new Set(chosenIds).size===chosenIds.length&&
        chosenIds.every(id=>byId.has(id)),'指定奇波样例需要当前编译来源和独立回执名');
      if(formsScope)assert(['only','all','1'].includes(formsScope)&&!limit&&!configured&&retryName,
        '形态复验需要批量来源与独立回执名');
      if(retry||retryName)assert(/^[a-z0-9-]+$/.test(retryName??''),'批量补测需要指定报告名');
      const previous=retry?await read(resolve(dataDir,'pet-catalogue-acceptance.json')):null;
      const retryFilter=retry?new RegExp(retry,'i'):null;
      let subjects=chosenIds??(previous?previous.blocked.filter(row=>row.issues.some(issue=>retryFilter.test(issue))).map(row=>row.id):
        limit?[...cohorts.values()].sort((a,b)=>b.length-a.length).slice(0,limit).map(ids=>ids[0]):[...byId.keys()]);
      if(formsScope&&formsScope!=='all'){
        const withForms=[];
        for(const id of subjects)if((await read(resolve(sourcesDir,byId.get(id).file))).alternateForms?.length)withForms.push(id);
        subjects=withForms;
      }
      const selected=subjects.filter((_,index)=>index%shards===shard);
      const output=resolve(dataDir,configured&&!chosenIds?`pet-catalogue-current-replay-${shard+1}-${shards}.json`:
        retryName?`pet-batch-retry-${retryName}-${shard+1}-${shards}.json`:
        limit?`pet-batch-cohorts-${limit}.json`:`pet-batch-public-replay-${shard+1}-${shards}.json`);
      if(process.env.PROMILIA_PUBLIC_PET_RESUME==='1'){
        assert(configured,'只有当前已配置目录回放可从中断断点恢复');
        const previous=await read(output).catch(error=>{
          if(error.code!=='ENOENT')throw error;
          return null;
        });
        if(previous){
          assert.equal(previous.dataBuild,'3217420');
          assert.equal(previous.publicCompiled,byId.size);
          assert.deepEqual(previous.subjects,selected);
          assert.deepEqual(previous.cases.map(row=>row.petId),selected.slice(0,previous.cases.length));
          cases.push(...previous.cases);
          console.log(JSON.stringify({resumed:cases.length,remaining:selected.length-cases.length}));
        }
      }
      const checkpoint=async complete=>{
        const pending=`${output}.${process.pid}.tmp`;
        await writeFile(pending,JSON.stringify({dataBuild:'3217420',complete,subjects:selected,cases,
          cohorts:cohorts.size,publicCompiled:byId.size,sourceGaps:inventory.uncompiled.filter(row=>row.publicIdentity)},null,2)+'\n');
        await rename(pending,output);
      };
      for(const id of selected.slice(cases.length)){
        currentPet=await read(resolve(sourcesDir,byId.get(id).file));
        let maxSp=null,panelError=null;
        try{maxSp=compileCnPetTemplatePanel(currentPet).get(6);}
        catch(error){panelError=error.message;}
        const summary={petId:id,name:currentPet.pet.name,behaviorType:currentPet.pet.behaviorType,maxSp,results:{}};
        const normal=skill('normal',xiaoyu,10101001,1000),star=skill('star',xiaoyu,10101012,5200);
        const joint=[skill('opening',xiaoyu,10101012,1000),...[7000,7360,7980,8780,9300].map((at,index)=>({
          ...skill(`normal-${index}`,xiaoyu,10101001,at),normalInputMode:'tap'})),skill('joint',xiaoyu,10101026,14000)];
        const jointControlId=currentPet.slots[601]?.levels.find(row=>row.level===1)?.controlId;
        const jointCost=currentPet.sourceTables.skillsub_logic.find(row=>row.skillId===jointControlId)?.spCost??0;
        const scenarios=[['ordinary',[normal,star],0,1,100000,12000],['signature',[skill('command',xiaoyu,10101016,1000)],maxSp,81,100000,14000],
          ['joint',joint,jointCost>0?maxSp:0,1,1200,22000]];
        const signatureForms=currentPet.alternateForms?.length&&currentPet.alternateForms.every(form=>form.skillId===currentPet.slots[206].skillId);
        if(formsScope&&currentPet.alternateForms?.length){
          if(signatureForms)scenarios.push(['forms',[skill('form-opening',xiaoyu,10101016,0)],maxSp,81,100000,51000]);
          else scenarios.push(['forms',Array.from({length:12},(_,index)=>({
            ...skill(`form-normal-${index}`,xiaoyu,10101001,1000+index*3000),normalInputMode:'tap'})),0,1,100000,40000]);
        }
        let formArm;
        for(const [key,actions,initialSp,petLevel,toughness,observationMs] of scenarios){
          if(panelError){summary.results[key]={error:panelError};continue;}
          const startSp=key==='forms'&&formArm?maxSp:initialSp;
          const replay=(inputs,targetToughness=toughness,jointTarget=key==='joint',durationMs=observationMs,run=runtime)=>run({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,
            baseline:{...baseline,targetToughness,...(jointTarget?{targetJointStrikeEnemyId:311004}:{}),
              ...(key==='signature'?{actorInitialHpPercent:60,initialEnergy:0}:{})},
            observationMs:durationMs,teamSlots:[{characterId:xiaoyu}],actions:inputs,petDeployments:[{ownerActorId:actorId,petId:id,petLevel,initialSp:startSp}]}});
          if(key==='forms'&&signatureForms){
            const controls=new Set(currentPet.slots[206].levels.map(level=>level.controlId));
            const source=currentPet,sourceTables={...source.sourceTables,skillsub_logic:source.sourceTables.skillsub_logic.map(row=>
              controls.has(row.skillId)?{...row,spCost:0}:row)};
            const controlRuntime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>actorSource,
              loadPetSource:async()=>({...source,sourceTables})});
            summary.results.forms=await replayTimedPetSignature({source,opening:actions[0],
              replay:(inputs,durationMs)=>replay(inputs,toughness,false,durationMs),
              commandAt:timeMs=>skill('form-command',xiaoyu,10101016,timeMs),
              replayWithoutSpCost:(inputs,durationMs)=>replay(inputs,toughness,false,durationMs,controlRuntime)});
            continue;
          }
          let actualToughness=toughness,observedMs=observationMs,inputs=actions;
          if(key==='forms'&&formArm)inputs=[formArm,...actions.map(action=>({...action,startMs:action.startMs+formArm.startMs+2000}))];
          let reply=await replay(inputs);
          const openingCooldownRetry=key==='signature'&&reply.report?.nativePets?.receipts.some(row=>
            row.kind==='native-pet-command-receipt'&&row.id===actions[0].id&&row.admitted===false&&row.reason==='pet-skill-cooldown');
          if(openingCooldownRetry){
            // Before the ordinary AI starts, a full-energy manual cast may
            // legally use the shared cooldown group at the opening frame.
            inputs=[{...actions[0],startMs:0}];
            reply=await replay(inputs);
          }
          if(key==='joint'&&!reply.ok&&reply.error.includes('目标当前没有开放的合击窗口')){
            const setup=await replay(actions.slice(0,-1),100000,false);
            const damage=setup.report?.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.timeMs<14000)
              .reduce((sum,row)=>sum+row.delta,0)??0;
            if(damage>0){actualToughness=Math.ceil(damage*2);reply=await replay(actions,actualToughness);}
          }
          const terrainIncomplete=key==='signature'&&reply.report?.nativePets.terrainDeployments?.some(row=>!row.resolved);
          if(extendIncomplete&&(terrainIncomplete||reply.report?.pendingDamageActions.some(row=>row.reason?.endsWith('observation-incomplete')))){
            observedMs=Math.max(50000,observationMs*2);
            reply=await replay(inputs,actualToughness,key==='joint',observedMs);
          }
          if(!reply.ok){summary.results[key]={error:reply.error};continue;}
          const {report}=reply,starts=report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&
            (key==='ordinary'||key==='forms'?row.slot<200:row.slot===(key==='joint'?601:206)));
          if(key==='signature'&&report.nativePets.formEvents?.some(event=>event.kind==='native-pet-form-timer'&&event.passed&&
            starts.some(cast=>cast.nativePetCastId===event.nativePetCastId)))formArm=inputs[0];
          const castIds=new Set(starts.map(row=>row.nativePetCastId));
          const alternateIds=new Set(starts.filter(row=>row.formIndex>0).map(row=>row.nativePetCastId));
          const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&castIds.has(row.sourceIdentity?.nativePetCastId));
          const heroRecovery=report.deltas.filter(row=>row.trackKey==='selfEnergyChange'&&
            castIds.has(row.sourceIdentity?.nativePetResourceCastId)&&row.delta>0);
          const petRecovery=(report.nativePets.directRecovery??[]).filter(row=>castIds.has(row.nativePetCastId)&&row.applied>0);
          const utility=[...(report.effects?.petModifiers??[]),...(report.effects?.targetElements??[]).filter(row=>
            ['target-taunt-reference','target-control-reference'].includes(row.kind)&&row.durationMs>0),
            ...(report.effects?.layers??[]).filter(row=>row.kind==='native-source-shield'&&row.amount>0&&
              report.actorShields[row.targetEntityId]?.history.some(event=>event.operation==='grant'&&event.eventId===row.id))]
            .filter(row=>castIds.has(row.nativePetCastId));
          const timedHits=new Set(hits.filter(row=>row.sourceIdentity?.sourceTimeTrigger?.controllerOrigin).map(row=>row.hitKey));
          const effectGaps=[...report.unhandled.actionEffects,...report.unhandled.targetEffects,...report.unhandled.bullets,
            ...(report.nativePets?.unboundDirectContacts??[])];
          const healing=(report.effects?.actorHealing??[]).filter(row=>castIds.has(row.nativePetHealingCastId)&&row.requestedHealing>0);
          const terrainDeployments=(report.nativePets.terrainDeployments??[]).filter(row=>castIds.has(row.nativePetCastId));
          const petSummons=report.summonedItems.filter(row=>castIds.has(row.origin?.nativePetCastId));
          const controllerContacts=contactEvidence?report.bulletControllerContacts.filter(row=>row.contacts?.length):[];
          const controllerIds=new Set(controllerContacts.map(row=>row.bulletInstanceId));
          summary.results[key]={starts:starts.map(({slot,timeMs,controlId,formIndex,playerSkillId})=>({slot,timeMs,controlId,formIndex,playerSkillId})),hits:hits.length,
            damage:hits.reduce((sum,row)=>sum+row.delta,0),pending:report.pendingDamageActions.length,observedMs,
            ...(openingCooldownRetry?{commandTimeMs:inputs[0].startMs,openingCooldownRetry:true}:{}),
            pendingReasons:[...new Set(report.pendingDamageActions.map(row=>row.reason))],
            unsupported:[...new Set(report.unhandled.programOperations.map(row=>row.behaviorType??row.instruction?.behaviorType??row.reason))],
            effectGaps:effectGaps.length,effectKinds:[...new Set(effectGaps.map(row=>row.type??row.elementType??row.reason))],
            effectSources:[...new Set(effectGaps.filter(row=>row.type||row.elementType).map(row=>
              [row.type??row.elementType,row.sourceKey??row.elementId,row.reason].filter(value=>value!=null).join(' / ')))],
            healing:healing.length,
            ...(key==='joint'&&jointCost>0?{jointEnergy:starts.map(({spCost,energyBefore,energyAfter,timeMs})=>
              ({spCost,energyBefore,energyAfter,timeMs}))}:{}),
            ...(terrainDeployments.length?{terrainDeployments}:{}),
            ...(petSummons.length?{petSummons,itemHits:report.deltas.filter(row=>
              ['enemyHpDamage','enemyToughnessDamage'].includes(row.trackKey)&&
              petSummons.some(item=>item.instanceId===row.sourceIdentity?.summonedItemInstanceId))}:{}),
            ...(contactEvidence?{
              pendingDamageDetails:report.pendingDamageActions,
              banishEvents:report.nativePets.banishEvents??[],
              areaEvents:(report.effects?.layers??[]).filter(row=>row.sourceAreaInstanceId||row.clearTrigger==='source-area-child-clear')
                .map(({kind,elementId,parentElementId,targetEntityId,timeMs,targetIds,sourceEntityId})=>
                  ({kind,elementId,parentElementId,targetEntityId,timeMs,targetIds,sourceEntityId})),
              uncategorizedEffects:effectGaps.filter(row=>!row.type&&!row.elementType&&!row.reason),
              targetControlEvents:(report.effects?.targetElements??[]).filter(row=>castIds.has(row.nativePetCastId)&&
                ['target-control-reference','target-frozen-end'].includes(row.kind)),
              controlReleaseHits:report.deltas.filter(row=>castIds.has(row.sourceIdentity?.nativePetCastId)&&row.sourceIdentity?.sourceControlRelease),
              controllerContacts,
              controllerDistanceChecks:report.bulletSpatialConditions.filter(row=>row.type===2&&controllerIds.has(row.bulletInstanceId)),
              rotationResets:(report.bulletRotationResets??[]).filter(row=>row.bulletInstanceId?.startsWith('pet:')),
              sourceTerrainRays:report.bulletSpatialConditions.filter(row=>row.policy==='source-fixed-terrain-ray-reference').slice(0,24),
              ownerPointChecks:report.bulletSpatialConditions.filter(row=>row.type===7&&row.bulletInstanceId?.startsWith('pet:')).slice(0,96),
              finalTravelChecks:[...new Map(report.bulletSpatialConditions.filter(row=>row.type===2&&row.bulletInstanceId?.startsWith('pet:'))
                .map(row=>[`${row.bulletInstanceId}:${row.branchIndex}:${row.index}`,row])).values()].slice(0,24),
              controllerDamage:report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&controllerIds.has(row.sourceIdentity?.nativePetBulletInstanceId)),
              ownerProbes:report.bulletSpatialConditions.filter(row=>row.type===18&&row.passed&&row.policy==='source-pet-owner-capsule-probe'),
              recipientFilters:[...(report.effects?.targetElements??[]),...(report.effects?.elementFilters??[])]
                .filter(row=>row.kind==='bullet-element-recipient-filter'&&castIds.has(row.nativePetCastId)),
              petModifiers:(report.effects?.petModifiers??[]).filter(row=>castIds.has(row.nativePetCastId)),
              unboundContacts:report.unhandled.bullets.filter(row=>row.reason==='pet-bullet-receiving-camp-unbound')
                .map(({bulletId,timeMs,bulletFilterType,skillTargetType})=>({bulletId,timeMs,bulletFilterType,skillTargetType})),
              sweptContacts:report.bulletSweptContacts.map(({bulletInstanceId,timeMs,contacts})=>({bulletInstanceId,timeMs,contacts})),
              friendlyContacts:report.nativePets.friendlyContacts??[],
              terrainContacts:report.bulletTerrainContacts,
              petBullets:report.bulletSpawns.filter(row=>row.instanceId?.startsWith('pet:')),
              petBulletStops:report.bulletStops.filter(row=>row.bulletInstanceId?.startsWith('pet:')),
              petBulletPoses:report.bulletPoses.filter(row=>row.bulletInstanceId?.startsWith('pet:')).map(row=>
                ({bulletId:row.bulletId,bulletInstanceId:row.bulletInstanceId,timeMs:row.timeMs,position:row.position,
                  direction:row.direction,rotationEuler:row.rotationEuler,launchFrame:row.launchRoot?.frame})),
              healingTargets:(report.effects.actorHealing??[]).map(({elementId,actorId,targetEntityId,timeMs,generated,appliedHealing,nativePetHealingCastId})=>
                ({elementId,receiver:targetEntityId??actorId,timeMs,generated,appliedHealing,nativePetHealingCastId})),
            }:{}),
            utility:utility.length,
            ...(utility.some(row=>row.kind==='native-source-shield')?{shields:utility.filter(row=>row.kind==='native-source-shield').map(row=>({
              targetId:row.targetEntityId,amount:row.amount,timeMs:row.timeMs,expiresAtMs:row.lifetimeReference?.expiresAtMs,
              removed:report.actorShields[row.targetEntityId].history.find(event=>event.operation==='remove'&&event.shieldId===row.nativeShieldInstanceId)?.timeMs
            }))}:{}),
            recovery:heroRecovery.length+petRecovery.length,heroSpGain:heroRecovery.reduce((sum,row)=>sum+row.delta,0),
            petSpGain:petRecovery.reduce((sum,row)=>sum+row.applied,0),
            ...(timedHits.size?{timedDamage:report.effects.targetTimeHits.filter(row=>timedHits.has(row.hitKey)).map(row=>({
              timeMs:row.timeMs,elementId:row.elementId,damage:row.appliedHpDamage,weakness:row.enemyToughnessDamage,
              count:row.count,snapshotTimeMs:row.dotSnapshot?.timeMs,endReason:row.endReason
            }))}:{}),
            ...(key==='forms'?{alternateHits:hits.filter(row=>alternateIds.has(row.sourceIdentity.nativePetCastId)).length,
              alternateHealing:(report.effects?.actorHealing??[]).filter(row=>alternateIds.has(row.nativePetHealingCastId)&&row.requestedHealing>0).length,
              alternateUtility:utility.filter(row=>alternateIds.has(row.nativePetCastId)).length,
              alternateRecovery:heroRecovery.filter(row=>alternateIds.has(row.sourceIdentity.nativePetResourceCastId)).length+
                petRecovery.filter(row=>alternateIds.has(row.nativePetCastId)).length}:{}),
            maxSp:report.nativePets.instances[0]?.maxSp,
            remainingSp:report.nativePets.instances[0]?.remainingSp};
        }
        cases.push(summary);
        if(selected.length<=30||cases.length%10===0){
          await checkpoint(false);
          console.log(JSON.stringify(summary));
        }
      }
      await checkpoint(true);
      console.log(JSON.stringify({output,cases:cases.length}));
      return;
    }else if(mode==='joint-roster'){
      const source=await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'));
      const catalogue=await read(resolve(root,'src/data/cn3217420PlanningCatalog.json'));
      const selected=process.argv[4]?source.jointStrikeActions.filter(row=>row.characterId===Number(process.argv[4])):source.jointStrikeActions;
      assert(selected.length>0);
      for(const entry of selected){
        const {characterId,skillId}=entry,actorId=`actor-${characterId}`;
        const heroSource=catalogue.characters.find(row=>row.characterId===characterId);
        const normal=heroSource.actions.find(row=>row.actionKind==='normal-attack');
        const opening={...skill('opening-normal',characterId,normal.skillId,1000),normalInputMode:'tap'};
        const petDeployments=[{ownerActorId:actorId,petId:500005,petLevel:1,initialSp:0}];
        try{
          const setup=await run([characterId],[opening],{observationMs:9000,petDeployments});
          const hits=setup.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.delta>0);
          const stop=setup.mainSkillLifecycles.find(row=>row.actionId===opening.id)?.stoppedAtMs;
          assert(hits.length>0&&Number.isSafeInteger(stop));
          const target={...baseline,targetJointStrikeEnemyId:311004,targetToughness:Math.ceil(setup.totals.enemyToughnessDamage*2)};
          const requestTime=Math.max(stop,Math.ceil(hits.at(-1).timeMs/20)*20)+40;
          const actions=[opening,skill('joint',characterId,skillId,requestTime)];
          const report=await run([characterId],actions,{baseline:target,observationMs:requestTime+6500,petDeployments});
          const hero=report.mainSkillLifecycles.find(row=>row.actionId==='joint');
          const pet=report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===601);
          const heroHits=report.deltas.filter(row=>row.actionId==='joint'&&row.trackKey==='enemyHpDamage');
          const petHits=report.deltas.filter(row=>row.sourceIdentity?.nativePetCastId===pet?.nativePetCastId&&row.trackKey==='enemyHpDamage');
          assert(hero?.controlId===entry.controlId&&pet?.timeMs===hero.startedAtMs);
          assert(heroHits.some(row=>row.delta>0)&&petHits.some(row=>row.delta>0),`实际命中 hero=${heroHits.length} pet=${petHits.length}`);
          assert(!!report.targetWeakBreak.transitions.find(row=>['little-breaking','breaking'].includes(row.to)));
          cases.push({characterId,skillId,referenceToughness:target.targetToughness,requestTime,heroStart:hero.startedAtMs,
            petStart:pet.timeMs,heroHits:heroHits.length,petHits:petHits.length,
            effectGaps:report.unhandled.actionEffects});
        }catch(error){
          cases.push({characterId,skillId,error:error.message});
        }
      }
      const failed=cases.filter(row=>row.error);
      console.log(JSON.stringify({total:cases.length,completed:cases.length-failed.length,failed,
        effectGaps:cases.filter(row=>row.effectGaps?.length).map(row=>[row.characterId,row.effectGaps])}));
      if(failed.length)process.exitCode=1;
    }else if(mode==='joint-strike'){
      const target={...baseline,targetJointStrikeEnemyId:311004,targetToughness:1200};
      const petDeployments=[{ownerActorId:`actor-${xiaoyu}`,petId:500005,petLevel:1,initialSp:0}];
      const actions=[skill('star',xiaoyu,10101012,1000),skill('normal-1',xiaoyu,10101001,7000),
        skill('normal-2',xiaoyu,10101001,7360),skill('joint',xiaoyu,10101026,8200)];
      const report=await run([xiaoyu],actions,{baseline:target,observationMs:16000,petDeployments});
      const main=report.mainSkillLifecycles.find(row=>row.actionId==='joint');
      const pet=report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===601);
      assert.equal(main?.controlId,10101026);
      assert.equal(pet?.skillId,50000504);
      assert.equal(pet.timeMs,main.startedAtMs);
      assert(pet.timeMs>8200);
      const heroHits=report.deltas.filter(row=>row.actionId==='joint'&&row.trackKey==='enemyHpDamage');
      const petHits=report.deltas.filter(row=>row.sourceIdentity?.nativePetCastId===pet.nativePetCastId&&row.trackKey==='enemyHpDamage');
      assert(heroHits.length>0&&petHits.length>0);
      assert(petHits.every(row=>row.actionId===null&&row.sourceIdentity.attackerEntityId===pet.nativePetInstanceId));
      const little=report.targetWeakBreak.transitions.find(row=>row.to==='little-breaking');
      const littleEnd=report.targetWeakBreak.transitions.find(row=>row.to==='little-ending');
      assert(little&&littleEnd);
      assert.equal(little.timeMs,Math.min(heroHits[0].timeMs,petHits[0].timeMs));
      assert.equal(report.targetWeakBreak.jointStrike.windows[0].closeReason,'joint-strike-hit');
      const largeActions=[actions[0],...[7000,7360,7980,8780,9300].map((at,index)=>({...skill(`large-normal-${index+1}`,xiaoyu,10101001,at),
        normalInputMode:'tap'})),skill('large-joint',xiaoyu,10101026,14000)];
      const large=await run([xiaoyu],largeActions,{baseline:target,observationMs:21000,petDeployments});
      const fullBreak=large.targetWeakBreak.transitions.find(row=>row.to==='breaking');
      const largeHero=large.deltas.filter(row=>row.actionId==='large-joint'&&row.trackKey==='enemyHpDamage');
      assert(fullBreak&&largeHero.some(row=>row.hitKey===fullBreak.causedByHitKey));
      assert.equal(large.targetWeakBreak.jointStrike.windows.find(row=>row.kind==='break').closedAtMs,fullBreak.timeMs);
      const denied=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline:target,
        observationMs:12000,teamSlots:[{characterId:xiaoyu}],petDeployments,
        actions:[actions[0],skill('too-soon',xiaoyu,10101026,5600)]}});
      assert.equal(denied.ok,false);
      assert.match(denied.error,/没有开放的合击窗口/);
      const team=await run([xiaoyu,han],[actions[0],swap('change',xiaoyu,han,5000),skill('incoming-star',han,10100312,7000),
        skill('incoming-joint',han,10100326,11200)],{baseline:target,observationMs:17000,
          petDeployments:[{...petDeployments[0],ownerActorId:`actor-${han}`}]});
      const incoming=team.mainSkillLifecycles.find(row=>row.actionId==='incoming-joint');
      assert.equal(incoming?.actorId,`actor-${han}`);
      assert(team.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='incoming-joint'));
      cases.push({actions,main,pet,heroHits,petHits,weakBreak:report.targetWeakBreak,sourceWindows:report.targetWeakBreak.jointStrike,
        large:{actions:largeActions,fullBreak,weakBreak:large.targetWeakBreak},denied:denied.error,team:{incoming}});
      console.log(JSON.stringify({heroAt:main.startedAtMs,petAt:pet.timeMs,
        heroHits:heroHits.map(row=>[row.timeMs,row.delta]),petHits:petHits.map(row=>[row.timeMs,row.delta]),
        littleAtMs:little.timeMs,littleEndMs:littleEnd.timeMs,largeBreakAtMs:fullBreak.timeMs,teamJointAtMs:incoming.startedAtMs}));
    }else if(mode==='joint-windows'){
      const target={...baseline,targetJointStrikeEnemyId:311004,targetToughness:1200};
      const e=skill('star-skill',xiaoyu,10101012,1000);
      const actions=[e,...[7000,7360,7980,8780,9300].map((at,index)=>({...skill(`normal-${index+1}`,xiaoyu,10101001,at),
        normalInputMode:'tap'}))];
      const actual=await run([xiaoyu],actions,{baseline:target,observationMs:16000});
      const windows=actual.targetWeakBreak.jointStrike;
      assert.equal(windows.target.enemyId,311004);
      assert.deepEqual(windows.windows.map(row=>row.kind),['point','break'],JSON.stringify(windows));
      const toughness=actual.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.delta>0);
      assert(toughness.every(row=>row.actorId===`actor-${xiaoyu}`));
      assert.equal(windows.windows[0].threshold,840);
      assert.equal(windows.windows[1].threshold,300);
      const withBurst=await run([xiaoyu],[...actions,skill('finish-gauge',xiaoyu,10101013,15000)],
        {baseline:target,observationMs:20000});
      const breakTransition=withBurst.targetWeakBreak.transitions.find(row=>row.to==='breaking');
      assert(breakTransition);
      assert.equal(withBurst.targetWeakBreak.jointStrike.windows.find(row=>row.kind==='break').closedAtMs,breakTransition.timeMs);
      const comparison=await run([xiaoyu],actions,{baseline:{...target,targetJointStrikeEnemyId:null},observationMs:16000});
      assert.equal(comparison.targetWeakBreak.jointStrike,undefined);
      assert.deepEqual(actual.totals,comparison.totals);
      const teamActions=[e,swap('switch',xiaoyu,han,5000),skill('incoming-star-skill',han,10100312,7000)];
      const team=await run([xiaoyu,han],teamActions,{baseline:target,observationMs:12000,
        baselinesByCharacter:{[xiaoyu]:baseline,[han]:baseline}});
      assert.equal(team.targetWeakBreak.jointStrike.target.enemyId,311004);
      const teamWindow=team.targetWeakBreak.jointStrike.windows.find(row=>row.kind==='point');
      assert(teamWindow,JSON.stringify(team.targetWeakBreak.jointStrike));
      assert.equal(teamWindow.threshold,840);
      const teamHits=team.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.delta>0);
      assert.deepEqual([...new Set(teamHits.map(row=>row.actorId))].sort(),[`actor-${han}`,`actor-${xiaoyu}`]);
      cases.push({actions,windows,toughness,breakTransition,windowsWithBurst:withBurst.targetWeakBreak.jointStrike.windows,
        team:{actions:teamActions,windows:team.targetWeakBreak.jointStrike.windows,toughness:teamHits}});
      console.log(JSON.stringify({target:windows.target.name,toughness:actual.totals.enemyToughnessDamage,
        windows:windows.windows,breakTimeMs:breakTransition.timeMs,teamWindow}));
    }else if(mode==='pet-catalogue'){
      const catalogue=await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'));
      const petId=Number(process.argv[4]??500573);
      const candidate=catalogue.pets.find(row=>row.id===petId);
      assert(candidate,`出战目录缺少奇波 ${petId}`);
      const pet=await read(resolve(root,`src/data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-${petId}.json`));
      const deploy=(characterId,initialSp=0,petLevel=1,id=petId)=>({ownerActorId:`actor-${characterId}`,petId:id,petLevel,initialSp});
      const petHits=(report,instanceId)=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&
        row.sourceIdentity?.nativePetInstanceId===instanceId);
      const instanceId=`pet:actor-${xiaoyu}:${petId}`;
      const normal=await run([xiaoyu],[skill('normal',xiaoyu,10101001,0)],{observationMs:8500,petDeployments:[deploy(xiaoyu)]});
      const normalHits=petHits(normal,instanceId);
      if(!normalHits.length){
        const input=createCnCharacterPlanningInput({planning,baseline,observationMs:8500,actions:[skill('normal',xiaoyu,10101001,0)],
          teamSlots:[{characterId:xiaoyu}],petDeployments:[deploy(xiaoyu)]},await readCharacterSource(xiaoyu));
        const scoped=applyCnBossReleaseScope(input,{deployments:[deploy(xiaoyu)],commands:[],sources:[pet]});
        const raw=createCanonicalHeadlessCombatCore({gameData:scoped.gameData}).simulate(scoped).trace.cnCombat.cnBulletRuns;
        const detail={pet:normal.nativePets,poses:normal.bulletPoses,changes:normal.bulletMovementChanges,stops:normal.bulletStops,
          acquisition:normal.bulletTargetQueries,targets:normal.bulletCreatorTargets,geometry:raw.geometrySamples,contacts:raw.contacts};
        await writeFile(resolve(directory,`pet-${petId}-ordinary-diagnostic.json`),JSON.stringify(detail,null,2)+'\n');
        console.error(JSON.stringify({projectiles:detail.pet.projectiles,boxesWithContact:detail.geometry.filter(r=>r.contacts.length).length,
          admittedContacts:detail.contacts.slice(0,3),stops:detail.stops}).slice(0,2300));
      }
      assert(normalHits.length>0&&normalHits.every(row=>row.delta>0&&row.actionId==null));
      assert.deepEqual(normal.nativePets.pendingProjectiles,[]);
      const signatures=[];
      for(const petLevel of [1,81]){
        const report=await run([xiaoyu],[skill('command',xiaoyu,10101016,0)],
          {observationMs:12000,petDeployments:[deploy(xiaoyu,100,petLevel)]});
        const starts=report.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start');
        assert.deepEqual(starts.map(row=>[row.slot,row.skillId,row.spCost]),[[205,pet.slots[205].skillId,0],[206,pet.slots[206].skillId,100]]);
        const hits=petHits(report,instanceId);
        assert(hits.length>0&&hits.every(row=>row.delta>0&&row.actionId==null));
        assert.deepEqual(report.unhandled.actionEffects,[]);
        signatures.push({petLevel,starts,hits});
      }
      const actions=[skill('star-skill',xiaoyu,10101012,1000),
        ...[7000,7360,7980,8780,9300].map((at,index)=>({...skill(`normal-${index+1}`,xiaoyu,10101001,at),normalInputMode:'tap'})),
        skill('joint',xiaoyu,10101026,14000)];
      const joint=await run([xiaoyu],actions,{baseline:{...baseline,targetJointStrikeEnemyId:311004,targetToughness:1200},
        observationMs:21000,petDeployments:[deploy(xiaoyu)]});
      const pair=joint.postCounterInputs.find(row=>row.actionId==='joint').jointStrike;
      const pairedPet=joint.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===601);
      const pairedHits=petHits(joint,instanceId).filter(row=>row.sourceIdentity.nativePetCastId===pairedPet.nativePetCastId);
      assert.equal(pairedPet.skillId,pet.slots[601].skillId);
      assert.equal(pairedPet.timeMs,pair.castAtMs);
      assert(pairedHits.length>0&&pairedHits.every(row=>row.delta>0));
      assert.deepEqual(joint.unhandled.actionEffects,[]);
      const mixed=await run([han,xiaoyu],[skill('fire-normal',han,10100301,1000),swap('switch',han,xiaoyu,6000),
        skill('candidate-normal',xiaoyu,10101001,8500)],{observationMs:13500,petDeployments:[deploy(han,0,1,500005),deploy(xiaoyu)]});
      const mixedHits=[...petHits(mixed,`pet:actor-${han}:500005`),...petHits(mixed,instanceId)];
      assert.equal(new Set(mixedHits.map(row=>row.sourceIdentity.nativePetInstanceId)).size,2);
      cases.push({petId,name:candidate.name,normal:{hits:normalHits,projectiles:normal.nativePets.projectiles},
        signatures,joint:{pair,pet:pairedPet,hits:pairedHits},mixed:mixedHits});
      console.log(JSON.stringify({petId,name:candidate.name,normal:normalHits.length,signature:signatures.map(row=>[row.petLevel,row.hits.length]),
        joint:pairedHits.length,mixed:mixedHits.length}));
    }else if(mode==='pet-command'){
      const source=await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'));
      const control=process.argv[4]?Number(process.argv[4]):null;
      const selected=source.actions.filter(row=>control==null||row.characterId===control);
      assert(selected.length>0);
      for(const row of selected){
        const {characterId,skillId,controlId,planningDurationFrames}=row,ownerActorId=`actor-${characterId}`;
        const deploy={ownerActorId,petId:500005,petLevel:1,initialSp:100};
        const report=await run([characterId],[skill('command',characterId,skillId,0)],
          {observationMs:12000,petDeployments:[deploy]});
        const main=report.mainSkillLifecycles.find(item=>item.actionId==='command');
        assert.equal(main?.controlId,controlId);
        assert.equal(main.configuredFrameCount,planningDurationFrames);
        assert(main.playerStopApplied);
        const starts=report.nativePets.receipts.filter(item=>item.kind==='native-pet-skill-start');
        assert.deepEqual(starts.map(item=>[item.slot,item.controlId,item.spCost,item.energyAfter]),[[205,50000503,0,100],[206,50000502,100,0]]);
        const hits=report.deltas.filter(item=>item.trackKey==='enemyHpDamage'&&item.sourceIdentity?.nativePetInstanceId);
        assert.equal(hits.length,3);
        assert(hits.every(hit=>hit.actorId===ownerActorId&&hit.actionId==null&&hit.sourceIdentity.skillId===50000502));
        cases.push({characterId,skillId,starts,hits,totals:report.totals});
      }
      if(control==null){
        const deployment=(id,petLevel=1,initialSp=100)=>({ownerActorId:`actor-${id}`,petId:500005,petLevel,initialSp});
        const command=characterId=>source.actions.find(row=>row.characterId===characterId).skillId;
        const stages=[];
        for(const [level,ownedLevel] of [[1,1],[21,2],[41,3],[61,4],[81,5]]){
          const report=await run([xiaoyu],[skill('level-command',xiaoyu,command(xiaoyu),0)],
            {observationMs:12000,petDeployments:[deployment(xiaoyu,level)]});
          const start=report.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
          assert.equal(start.skillLevel,ownedLevel);
          stages.push({level,ownedLevel,hp:report.totals.enemyHpDamage});
        }
        assert(stages.every((row,index)=>index===0||row.hp>stages[index-1].hp));
        const denied=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline,
          teamSlots:[{characterId:xiaoyu}],actions:[skill('insufficient',xiaoyu,command(xiaoyu),0)],
          observationMs:12000,petDeployments:[deployment(xiaoyu,1,0)]}});
        assert.equal(denied.ok,false);
        assert.match(denied.error,/奇波能量未满/);
        const team=await run([xiaoyu,han],[skill('first-command',xiaoyu,command(xiaoyu),0),
          swap('change-owner',xiaoyu,han,4000),skill('second-command',han,command(han),7200)],
          {observationMs:12000,petDeployments:[deployment(xiaoyu),deployment(han,81)]});
        const teamStarts=team.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
        assert.deepEqual(teamStarts.map(row=>[row.actorId,row.skillLevel,row.energyBefore,row.energyAfter]),
          [[`actor-${xiaoyu}`,1,100,0],[`actor-${han}`,5,100,0]]);
        assert.equal(new Set(teamStarts.map(row=>row.nativePetInstanceId)).size,2);
        cases.push({stages,emptyEnergy:{rejected:true,error:denied.error},
          team:{starts:teamStarts,totals:team.totals}});
      }
      console.log(JSON.stringify({commands:selected.length,first:cases[0].characterId,
        hitTimes:cases[0].hits.map(hit=>hit.timeMs),totals:cases[0].totals}));
    }else if(mode==='pet-ordinary'){
      const source=await read(resolve(root,'src/data/cn3217420PlanningCatalog.json'));
      const selectedId=process.argv[4]?Number(process.argv[4]):null;
      const heroes=source.characters.filter(hero=>selectedId==null||hero.characterId===selectedId);
      assert(heroes.length>0);
      const deploy=(id,initialSp=0)=>({ownerActorId:`actor-${id}`,petId:500005,petLevel:1,initialSp});
      const normal=(id,hero,startMs=0)=>({...skill(id,hero.characterId,
        hero.actions.find(row=>row.actionKind==='normal-attack').skillId,startMs),normalInputMode:'tap'});
      const ordinary=(report,characterId)=>{
        const actorId=`actor-${characterId}`,instanceId=`pet:${actorId}:500005`;
        const births=report.nativePets.projectiles.filter(row=>row.nativePetInstanceId===instanceId);
        const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetBulletInstanceId&&row.actorId===actorId);
        assert.deepEqual(births.map(row=>row.frameIndex),[11,20]);
        assert.equal(hits.length,2);
        assert(hits.every((hit,index)=>hit.actionId===null&&hit.delta>0&&hit.timeMs>births[index].timeMs&&
          hit.sourceIdentity.projectileOriginTimeMs===births[index].timeMs&&hit.sourceIdentity.attackerEntityId===instanceId));
        return {births,hits};
      };
      for(const hero of heroes){
        const {characterId}=hero;
        const report=await run([characterId],[normal('normal',hero)],{observationMs:8000,petDeployments:[deploy(characterId)]});
        const responses=report.nativePets.receipts.filter(row=>row.kind==='native-pet-ordinary-response'&&row.admitted);
        assert.equal(responses.length,1,`英雄 ${characterId} 的实际普攻奇波响应`);
        assert.equal(responses[0].heroSourceActionId,'normal');
        assert.deepEqual(report.nativePets.pendingProjectiles,[]);
        cases.push({characterId,response:responses[0],...ordinary(report,characterId)});
      }
      if(selectedId==null){
        const yu=heroes.find(hero=>hero.characterId===xiaoyu),cold=heroes.find(hero=>hero.characterId===han);
        const team=await run([xiaoyu,han],[normal('outgoing-A',yu),swap('change',xiaoyu,han,720),normal('incoming-A',cold,4600)],
          {observationMs:12000,petDeployments:[deploy(xiaoyu),deploy(han)]});
        const outgoing=ordinary(team,xiaoyu),incoming=ordinary(team,han);
        assert(outgoing.hits.every(row=>row.timeMs>720));
        assert(incoming.births.every(row=>row.timeMs>=4600));
        const commandCatalog=await read(resolve(root,'src/data/generated/cn3217420HeroPetCommandActions.json'));
        const commandId=commandCatalog.actions.find(row=>row.characterId===xiaoyu).skillId;
        const denied=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline,
          teamSlots:[{characterId:xiaoyu}],actions:[normal('A-before-command',yu),skill('command',xiaoyu,commandId,600)],
          observationMs:8000,petDeployments:[deploy(xiaoyu,100)]}});
        assert.equal(denied.ok,false);
        assert.match(denied.error,/来源许可窗口/);
        const interrupt=await run([xiaoyu],[normal('A-before-command',yu)],
          {observationMs:8000,petDeployments:[deploy(xiaoyu,100)],
            petCommands:[{id:'companion-command',ownerActorId:`actor-${xiaoyu}`,timeMs:360}]});
        const births=interrupt.nativePets.projectiles;
        const hits=interrupt.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetBulletInstanceId);
        assert.deepEqual(births.map(row=>row.frameIndex),[11]);
        assert.equal(hits.length,1);
        const interrupted=interrupt.nativePets.stops.find(row=>row.slot===1);
        assert.equal(interrupted?.termination,'manual-command');
        assert(hits[0].timeMs>interrupted.timeMs&&hits[0].sourceIdentity.projectileOriginTimeMs===births[0].timeMs);
        const signature=interrupt.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206);
        assert.equal(signature?.energyAfter,0);
        cases.push({team:{outgoing,incoming},command:{interrupted,signature,births,hits},
          closedHeroWindow:{rejected:true,error:denied.error}});
      }
      console.log(JSON.stringify({normalAttacks:heroes.length,first:cases[0].characterId,births:cases[0].births.map(row=>row.timeMs),
        hitTimes:cases[0].hits.map(row=>row.timeMs),damage:cases[0].hits.map(row=>row.delta)}));
    }else if(mode==='pet-loadout'){
      const attributes=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
      const effects=await read(resolve(root,'src/data/cn3217420LoadoutEffects.json'));
      const actorId=`actor-${han}`,petInstanceId=`pet:${actorId}:500005`;
      for(const [soulId,entryId,elementId] of [[10198,1900760,19007602],[10197,1900770,19007702]]){
        const actions=[skill('star-skill',han,10100312,0),skill('command',han,10100316,5000)];
        const options={observationMs:14000,baseline:{...baseline,nativeLoadout:1,soulessenceId:soulId,soulessenceLevel:50,
          soulessenceRank:2,soulessenceGrade:4},petDeployments:[{ownerActorId:actorId,petId:500005,petLevel:1,initialSp:100}]};
        const actual=await run([han],actions,options);
        const sourced=actual.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===elementId);
        const application=sourced.find(row=>row.targetId===petInstanceId&&row.type==='EFFECT_APPLIED');
        assert(application,`灵子 ${soulId} 应给对应奇波实例加成`);
        const neutralEffects=structuredClone(effects);
        const [profile]=neutralEffects.gradeSkills.filter(row=>row.skillEntryId===entryId&&row.level===application.sourceIdentity.skillLevel);
        const [override]=profile.overrides.filter(row=>row.elementId===elementId);
        const raw=Number(override.valueParam.match(/^1#(\d+)/)?.[1]);
        assert(raw>0&&application.sourceIdentity.overrideRowIds.includes(override.id));
        assert(application.modifiers.some(modifier=>modifier.valueRaw===raw));
        override.valueParam=override.valueParam.replace(/^1#\d+/,'1#0');
        const neutralRuntime=createCnPlanningWorkerRuntime({loadCharacterSource,loadLoadout:async()=>({...attributes,effects:neutralEffects})});
        const neutral=await run([han],actions,options,neutralRuntime);
        if(soulId===10198){
          const stop=actual.nativePets.stops.find(row=>row.slot===206);
          assert(sourced.some(row=>row.targetId===actorId&&row.sourceIdentity.nativeAfterSkillEffectsEventId===stop.id));
        }
        const petDamage=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId===petInstanceId)
          .map(row=>row.delta);
        const buffed=petDamage(actual),unbuffed=petDamage(neutral);
        assert.equal(buffed.length,3);
        assert.equal(unbuffed.length,3);
        assert(buffed.every((value,index)=>value>unbuffed[index]));
        cases.push({soulId,entryId,elementId,raw,buffed,unbuffed,sourced});
      }
      console.log(JSON.stringify(cases.map(({soulId,raw,buffed,unbuffed})=>({soulId,raw,buffed,unbuffed}))));
    }else if(mode==='aeniss-sp'){
      const owner=112002,falan=111001;
      for(const wind of [false,true]){
        const qAt=wind?8000:0,leaveAt=qAt+(wind?7000:5000);
        const team=wind?[falan,owner,han]:[owner,han,xiaoyu];
        const actions=wind?[skill('wind',falan,11100112,0),swap('to-owner',falan,owner,5000)]:[];
        actions.push(skill('aeniss-q',owner,11200213,qAt),swap('leave',owner,han,leaveAt));
        const baselinesByCharacter=Object.fromEntries(team.filter(id=>id!==owner).map(id=>[id,{...baseline,initialEnergy:0}]));
        const report=await run(team,actions,{baselinesByCharacter});
        const rows=report.effects.ownSpRecovery.filter(row=>row.elementId===112002001&&row.timeTrigger?.elementId===112002107);
        for(const id of team){
          const own=rows.filter(row=>row.actorId===`actor-${id}`);
          assert.equal(own.length,10,JSON.stringify(rows));
          assert(own.every(row=>row.executorActorId===row.actorId&&row.sourceActorId===`actor-${owner}`&&
            row.amount===1&&row.delta>=1&&row.levelBinding.skillId===11200213));
          assert(own.some(row=>row.timeMs>leaveAt));
          if(wind)assert(own.every(row=>row.receiverRecoveryBonus>0));
        }
        assert(!report.unhandled.actionEffects.some(row=>row.elementId===112002107));
        cases.push({wind,team,rows,totals:report.totals});
      }
      console.log(JSON.stringify(cases.map(({wind,rows})=>({wind,count:rows.length,head:rows[0].timeMs,tail:rows.at(-1).timeMs,
        granted:rows.reduce((sum,row)=>sum+row.delta,0)}))));
    }else if(mode==='giselle-break'){
      const owner=112001,team=[owner,han],id=112001306;
      const q=skill('giselle-q',owner,11200113,0);
      const actions=[q,swap('leave',owner,han,9000),skill('ally-hit',han,10100312,11000),skill('ally-follow',han,10100301,17000)];
      const unbroken=await run(team,actions);
      const qWeakness=unbroken.deltas.filter(row=>row.actionId===q.id&&row.trackKey==='enemyToughnessDamage'&&row.delta>0);
      const qTotal=qWeakness.reduce((sum,row)=>sum+row.delta,0);
      assert(qWeakness.length>1);
      const tester=await readCharacterSource(owner);
      const neutral=tester.objects.find(row=>row.data.fields.elementConfigId===112001272&&row.source.localId==='0').data.fields;
      neutral.functionParams[0]=0;
      neutral.formulaParams.fields.formulaParamValues[0]=0;
      for(const row of tester.sourceTables.skillsub_ele_value)if(row.elementId===112001272){
        row.valueParam=row.valueParam.split('|').map(part=>part.startsWith('1#')?'1#0':part).join('|');
      }
      const nullBuffWorker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===owner?tester:readCharacterSource(id)});
      for(const {label,targetToughness,shouldGrant}of [
        {label:'before-registration',targetToughness:1,shouldGrant:false},
        {label:'later-owner-hit',targetToughness:qTotal-qWeakness.at(-1).delta/2,shouldGrant:true},
        {label:'ally-hit',targetToughness:qTotal+1,shouldGrant:true},
        {label:'no-break',targetToughness:100000,shouldGrant:false},
      ]){
        const input=label==='before-registration'?[q]:actions;
        const options={baseline:{...baseline,targetToughness}};
        const report=await run(team,input,options);
        const register=report.effects.layers.find(row=>row.elementId===id&&row.kind==='native-owner-listener');
        const triggers=report.effects.layers.filter(row=>row.elementId===id&&row.kind==='native-owner-event-trigger'&&row.passed);
        const applications=report.effects.layers.filter(row=>row.elementId===112001272&&row.kind==='native-property-layer-injection');
        assert(register,JSON.stringify(report.unhandled.actionEffects));
        assert.equal(triggers.length,shouldGrant?1:0,JSON.stringify({label,register,triggers,break:report.targetWeakBreak.transitions}));
        assert.equal(applications.length,shouldGrant?2:0);
        if(shouldGrant){
          const [trigger]=triggers;
          const actualBreak=report.targetWeakBreak.transitions.find(row=>row.causedByHitKey===trigger.causedByHitKey);
          assert(actualBreak&&actualBreak.timeMs===trigger.timeMs);
          assert.deepEqual(applications.map(row=>row.targetEntityId),team.map(id=>`actor-${id}`));
          assert(applications.every(row=>row.attributeId===1&&Math.abs(row.valueRaw-1800)<.001&&row.timeMs===trigger.timeMs&&
            row.levelBinding?.skillId===11200113&&row.levelBinding.overrideRowIds[0]===9363),
            JSON.stringify({label,trigger,applications}));
          if(label==='ally-hit'){
            assert(trigger.causedByHitKey.startsWith('ally-hit:'));
            assert.equal(report.actions.find(row=>row.id==='ally-hit')?.actorId,`actor-${han}`);
          }
          const comparison=await run(team,input,options,nullBuffWorker);
          const hp=r=>r.deltas.filter(row=>row.trackKey==='enemyHpDamage');
          assert.equal(hp(report).find(row=>row.hitKey===trigger.causedByHitKey)?.delta,
            hp(comparison).find(row=>row.hitKey===trigger.causedByHitKey)?.delta);
          assert(report.totals.enemyHpDamage>comparison.totals.enemyHpDamage);
        }
        assert(!report.unhandled.actionEffects.some(row=>row.elementId===id));
        cases.push({label,targetToughness,register,triggers,applications,transitions:report.targetWeakBreak.transitions,totals:report.totals});
      }
      console.log(JSON.stringify(cases.map(row=>({label:row.label,registeredAt:row.register.timeMs,
        grants:row.applications.map(event=>[event.targetEntityId,event.valueRaw,event.timeMs])}))));
    }else if(mode==='lan-ice'){
      const owner=101014,team=[owner,han],grade=Number(process.argv[4]??4);
      const actions=[skill('lan-e',owner,10101412,0),swap('leave-e',owner,han,6000),
        swap('return',han,owner,12000),skill('lan-q',owner,10101413,14000),
        skill('lan-e-again',owner,10101412,31000),swap('leave-last',owner,han,38000)];
      const report=await run(team,actions,{baseline:{...baseline,grade},observationMs:59000});
      const markers=report.effects.layers.filter(row=>row.kind==='native-element-get-event'&&row.elementId===480141032);
      const listens=report.effects.layers.filter(row=>row.elementId===480141033);
      const triggered=listens.filter(row=>row.kind==='native-owner-event-trigger'&&row.passed);
      const grants=report.effects.layers.filter(row=>row.elementId===350&&row.kind==='native-common-mark-acquisition'&&
        row.targetEntityId&&triggered.some(trigger=>trigger.timeMs===row.timeMs));
      const coffinCasts=report.effects.layers.filter(row=>row.kind==='native-coffin-cast-request');
      assert(markers.length>=2&&grants.length>0,JSON.stringify({grade,markers,listens,
        coffinCasts:coffinCasts.map(row=>[row.skillId,row.timeMs,row.admitted,row.reason]),
        coffins:report.summonedItems.map(item=>[item.unitId,item.instanceId,item.timeMs]),
        upgrades:report.effects.layers.filter(row=>[101014086,480141036,480141027,480141034].includes(row.elementId))
          .map(row=>[row.elementId,row.kind,row.timeMs,row.before,row.after,row.passed]),
        gradeElements:report.effects.heroGradeElements.filter(row=>row.actorId===`actor-${owner}`).map(row=>[row.elementId,row.applied,row.policy]),
      }));
      assert(grants.every(row=>{
        const active=report.teamSwitches.foregroundWindows.find(window=>row.timeMs>=window.startMs&&row.timeMs<window.endMs);
        return row.actorId===`actor-${owner}`&&row.targetEntityId===`actor-${active?.characterId}`;
      }));
      assert(grants.some(row=>row.targetEntityId===`actor-${han}`));
      assert(!report.unhandled.actionEffects.some(row=>row.elementId===480141033));
      assert.deepEqual(report.pendingDamageActions,[],JSON.stringify({
        grants,issues:Object.fromEntries(Object.entries(report.unhandled).map(([key,rows])=>[key,rows.slice(0,4)])),
        coffins:report.summonedItems.map(item=>({
          unitId:item.unitId,instanceId:item.instanceId,mechanicsComplete:item.mechanicsComplete,castCount:item.castCount,
        })),
      }));
      const freezes=report.effects.targetElements.filter(row=>row.elementId===101014095&&row.kind==='target-control-reference');
      assert.equal(freezes.length,2);
      const upgrades=report.effects.layers.filter(row=>row.elementId===101014153&&row.kind==='native-property-layer-injection'&&row.applied);
      assert.deepEqual([...new Set(upgrades.map(row=>row.targetEntityId))].sort(),team.map(id=>`actor-${id}`).sort());
      assert(upgrades.every(row=>row.properties.filter(property=>property.attributeId>=51&&property.attributeId<=60&&property.valueRaw>0).length===10));
      assert.deepEqual(report.unhandled.actionEffects,[]);
      cases.push({grade,markers,listens,grants,freezes,upgrades,totals:report.totals});
      console.log(JSON.stringify({grade,markers:markers.map(row=>row.timeMs),grants:grants.map(row=>[row.timeMs,row.targetEntityId])}));
    }else{
      const owner=102001,ids=[102001420,102001110];
      for(const skillId of [10200112,10200113]){
        const report=await run([owner],[skill('lily',owner,skillId,0)]);
        const listeners=report.effects.layers.filter(row=>ids.includes(row.elementId)&&row.kind==='native-deferred-receive-listener');
        assert.deepEqual(listeners.map(row=>row.elementId),ids);
        const cleared=report.effects.layers.filter(row=>ids.includes(row.elementId)&&row.kind==='native-owned-property-remove');
        assert.deepEqual(cleared.map(row=>row.elementId),ids);
        assert(!report.effects.layers.some(row=>ids.includes(row.elementId)&&row.kind==='native-owner-event-trigger'&&row.passed));
        assert(!report.unhandled.actionEffects.some(row=>row.elementId===102001421||ids.includes(row.elementId)));
        cases.push({skillId,listeners,cleared,totals:report.totals});
      }
      console.log(JSON.stringify(cases.map(row=>({skillId:row.skillId,listenerIds:ids,clearedAt:row.cleared[0].timeMs}))));
    }
    const subjectSuffix=['pet-command','pet-ordinary','joint-roster','pet-catalogue'].includes(mode)&&process.argv[4]?`-${Number(process.argv[4])}`:'';
    await writeFile(resolve(directory,`${mode}${subjectSuffix}-public-replay.json`),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    return;
  }
  if(nonoOwnFilter){
    const owner=199003,actorId=`actor-${owner}`,ids=[199003423,199003424];
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,targetToughness:100000,maxHp:10000000};
    const options={planning,teamSlots:[{characterId:owner}],baseline,observationMs:60000};
    const play=(runtime,actions)=>runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions}});
    const burst=skill('nono-q',owner,19900313,0);
    const cases=[];
    for(const withEarth of [false,true]){
      const actions=withEarth?[0,18000,36000].map((time,index)=>skill(`earth-${index}`,owner,19900312,time)):[];
      actions.push({...burst,startMs:withEarth?48000:0});
      const result=await play(worker,actions);
      assert(result.ok,result.error);
      const {report}=result;
      assert.deepEqual(report.pendingDamageActions,[]);
      const blocked=report.effects.layers.filter(row=>row.kind==='native-timed-element-filtered'&&ids.includes(row.elementId));
      assert.deepEqual(blocked.map(row=>row.elementId),ids);
      assert(blocked.every(row=>row.actorId===actorId&&row.targetEntityId===actorId&&row.filteredByElementId===700001));
      const consume=report.effects.consumePacks.find(row=>row.actionId==='nono-q'&&row.elementId===199003241);
      assert.equal(consume?.consumedCount,withEarth?3:0,JSON.stringify({consume,earth:report.effects.commonMarks.filter(row=>row.element==='earth')}));
      const gaps=report.unhandled.actionEffects.filter(row=>ids.some(id=>row.sourceKey?.endsWith(`ast_${id}.asset|0`)));
      assert.deepEqual(gaps,[]);
      cases.push({withEarth,blocked,consume,totals:report.totals});
    }
    // Only the source damage tag is disabled in this comparison. Both Own
    // receipts must still reach the actor and remain explicitly unsupported.
    const comparison=await readCharacterSource(owner);
    const immunity=comparison.objects.find(node=>node.data.fields.elementConfigId===700001&&node.source.localId==='0');
    immunity.data.fields.tags=immunity.data.fields.tags.filter(tag=>tag!==22);
    const withoutDamageImmunity=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>comparison});
    const control=await play(withoutDamageImmunity,[burst]);
    assert(control.ok,control.error);
    const unfiltered=control.report.unhandled.actionEffects.filter(row=>row.reason==='native-actor-damage-unimplemented');
    assert.deepEqual(unfiltered.map(row=>row.elementId),ids);
    assert(!control.report.effects.layers.some(row=>row.kind==='native-timed-element-filtered'&&ids.includes(row.elementId)));
    await writeFile(resolve(directory,'nono-own-filter-replay.json'),JSON.stringify({build:'3217420',cases,unfiltered},null,2)+'\n');
    console.log(JSON.stringify(cases.map(({withEarth,blocked,consume,totals})=>({withEarth,filteredAt:blocked[0].timeMs,
      blocked:blocked.map(row=>row.elementId),consumption:consume.consumedCount,totals}))));
    return;
  }
  if(sharedBaseHp){
    const cases=[];
    for(const {owner,skillId,propertyIds,raw,applications} of [
      {owner:107002,skillId:10700213,propertyIds:[107002266,107002267],raw:2600,applications:1},
      {owner:108002,skillId:10800212,propertyIds:[108002158],raw:1625,applications:2},
    ]){
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,targetToughness:100000,maxHp:10000000};
      const team=[owner,han,xiaoyu],actions=[skill('grant',owner,skillId,0),swap('leave',owner,han,12000),skill('ally-hit',han,10100312,14500)];
      const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
        planning,teamSlots:team.map(characterId=>({characterId})),actions,baseline,observationMs:48000,
        baselinesByCharacter:{[han]:{...baseline,actorMaxHp:20000},[xiaoyu]:{...baseline,actorMaxHp:5000}},
      }});
      assert(result.ok,result.error);
      const {report}=result;
      const changed=report.effects.layers.filter(row=>propertyIds.includes(row.elementId)&&row.kind==='native-property-layer-injection'&&row.applied);
      const removed=report.effects.layers.filter(row=>propertyIds.includes(row.elementId)&&row.kind==='native-owned-property-remove');
      for(const id of team)for(const elementId of propertyIds){
        const matching=changed.filter(row=>row.targetEntityId===`actor-${id}`&&row.elementId===elementId);
        assert.equal(matching.length,applications,JSON.stringify({owner,changed,pending:report.unhandled.actionEffects}));
        assert(matching.every(row=>row.valueRaw===raw&&row.levelBinding.overrideRowIds.length===1),JSON.stringify(matching));
        assert.equal(removed.filter(row=>row.targetEntityId===`actor-${id}`&&row.elementId===elementId).length,1);
      }
      assert.deepEqual(report.pendingDamageActions,[]);
      cases.push({owner,changed,removed,totals:report.totals});
    }
    await writeFile(resolve(directory,'shared-base-hp-replay.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    console.log(JSON.stringify(cases.map(({owner,changed,removed,totals})=>({owner,applied:changed.map(row=>[row.targetEntityId,row.elementId,row.valueRaw]),
      removed:removed.map(row=>[row.targetEntityId,row.timeMs]),totals}))));
    return;
  }
  if(summerExit){
    const owner=109002,cases=[];
    for(const grade of [0,2]){
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,initialEnergy:100,targetToughness:100000,maxHp:10000000};
      const actions=[skill('armor',owner,10900212,0)];
      if(grade)actions.push(swap('leave',owner,han,5000),skill('other',han,10100312,9000));
      const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
        planning,teamSlots:[{characterId:owner},{characterId:han}],actions,baseline,observationMs:26000,
      }});
      assert(result.ok,result.error);
      const {report}=result;
      const rows=report.effects.layers.filter(row=>[109002157,109002379,109002437].includes(row.elementId));
      const armor=rows.find(row=>row.elementId===109002379&&row.kind==='native-property-layer-injection');
      const remove=rows.find(row=>row.elementId===109002379&&row.kind==='native-owned-property-remove');
      assert.equal(armor?.valueRaw,98,JSON.stringify(rows));
      assert.equal(armor.targetEntityId??armor.actorId,`actor-${owner}`);
      const fieldExit=report.playerSwitchExits?.exits.find(row=>row.entityLeft&&row.requestId==='leave');
      if(grade)assert(fieldExit,JSON.stringify(report.playerSwitchExits));
      assert.equal(remove?.timeMs,grade?fieldExit.leftAtMs:8020,JSON.stringify({rows,fieldExit}));
      const light=rows.find(row=>row.elementId===109002437&&row.kind==='native-property-layer-injection');
      assert.equal(light?.applied,!!grade);
      if(grade){
        assert.equal(light.valueRaw,1000);
        assert.equal(light.lifetime.sourceDurationMs,15000);
        assert(light.lifetime.expiresAtMs>fieldExit.leftAtMs);
        assert.equal(rows.find(row=>row.elementId===109002437&&row.kind==='native-element-expiry')?.timeMs,light.lifetime.expiresAtMs);
      }
      assert(!report.unhandled.actionEffects.some(row=>row.elementId===109002157));
      assert.deepEqual(report.pendingDamageActions,[]);
      cases.push({grade,rows,fieldExit,totals:report.totals});
    }
    await writeFile(resolve(directory,'summer-exit-replay.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    console.log(JSON.stringify(cases.map(({grade,rows,fieldExit})=>({grade,fieldExit:fieldExit?.leftAtMs,
      applied:rows.filter(row=>row.kind==='native-property-layer-injection').map(row=>[row.elementId,row.timeMs,row.valueRaw]),
      removed:rows.filter(row=>['native-owned-property-remove','native-element-expiry'].includes(row.kind)).map(row=>[row.elementId,row.timeMs])}))));
    return;
  }
  if(ownerSp){
    const falan=111001,cases=[];
    for(const {characterId,skillId,elementId,count,amount,grades} of [
      {characterId:199001,skillId:19900112,elementId:199001262,count:9,amount:1,grades:[0,1]},
      {characterId:108003,skillId:10800310,elementId:108003165,count:3,amount:2,grades:[0]},
    ]){
      const actorId=`actor-${characterId}`;
      for(const grade of grades)for(const wind of grade===0&&characterId===199001?[false]:[false,true]){
        const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,targetDefense:500,initialEnergy:0};
        const actions=wind?[skill('wind',falan,11100112,0),swap('to-owner',falan,characterId,5000)]:[];
        actions.push(skill('strike',characterId,skillId,wind?8000:0));
        const response=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{
          planning,actions,teamSlots:(wind?[falan,characterId]:[characterId,falan]).map(characterId=>({characterId})),
          observationMs:23000,baseline,baselinesByCharacter:{[characterId]:{...baseline,grade}},
        }});
        assert(response.ok,response.error);
        const {report}=response;
        const entries=report.effects.ownSpRecovery.filter(row=>row.elementId===elementId&&row.actionId?.includes('strike'));
        assert.equal(entries.length,count,JSON.stringify({actions,entries,pending:report.unhandled.actionEffects}));
        assert(entries.every(row=>row.actorId===actorId));
        const admitted=grade===1||characterId===108003;
        assert(entries.every(row=>row.admitted===admitted));
        if(admitted)for(const row of entries){
          assert.equal(row.executorActorId,actorId);
          assert.equal(row.amount,amount);
          if(wind)assert(row.receiverRecoveryBonus>0);
          assert(Math.abs(row.generatedSp-amount*(1+row.receiverRecoveryBonus))<1e-5);
          assert(Math.abs(row.delta-row.generatedSp)<1e-4);
        }
        const granted=entries.reduce((sum,row)=>sum+row.delta,0);
        cases.push({characterId,grade,wind,granted,entries,totals:report.totals});
      }
    }
    for(const owner of [199001,108003]){
      const common=cases.filter(row=>row.characterId===owner&&row.granted>0);
      assert.equal(common.length,2);
      assert(common[1].granted>common[0].granted);
    }
    await writeFile(resolve(directory,'owner-sp-replay.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    console.log(JSON.stringify(cases.map(({entries,...row})=>({...row,count:entries.length,bonus:entries[0].receiverRecoveryBonus}))));
    return;
  }
  if(recentTuning){
    const falan=111001,cases=[];
    for(const {owner,mode} of [{owner:199001,mode:'empty'},{owner:199001,mode:'party'},{owner:199002,mode:'party'},{owner:199001,mode:'full'}]){
      const ally=mode==='full'?han:falan,actorId=`actor-${owner}`;
      const actions=mode==='empty'?[]:mode==='party'?[skill('wind',falan,11100112,0),swap('to-owner',falan,owner,5000)]:[
        skill('fire-skill',han,10100312,0),skill('fire-burst',han,10100313,4000),swap('to-owner',han,owner,14000)];
      actions.push(skill('inherit',owner,owner*100+12,mode==='empty'?0:mode==='party'?8000:16000));
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,targetToughness:100000,maxHp:10000000};
      const response=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,actions,observationMs:32000,baseline,
        teamSlots:(mode==='empty'?[owner,ally]:[ally,owner]).map(characterId=>({characterId})),
      }});
      assert(response.ok,response.error);
      const {report}=response;
      assert.deepEqual(report.pendingDamageActions,[]);
      assert(!report.unhandled.actionEffects.some(row=>row.sourceKey?.endsWith('ast_199001260.asset|0')));
      const receipt=report.effects.layers.find(row=>row.kind==='native-special-stack'&&row.elementId===199001260&&row.actionId==='inherit');
      assert(receipt,JSON.stringify(report.unhandled.actionEffects));
      assert.equal(receipt.actorId,actorId);
      assert.equal(receipt.recentElementId,mode==='empty'?0:mode==='party'?750:150);
      const additions=[...report.effects.commonMarks,...report.effects.wind]
        .filter(row=>row.actionId==='inherit'&&[199001260,199001261].includes(row.sourceSpecialElementId));
      if(mode==='empty')assert.deepEqual(additions,[]);
      else {
        const inherited=additions.find(row=>row.sourceSpecialElementId===199001260);
        assert(inherited?.actorId===actorId&&inherited.recordPlayerResonance===false);
        assert.equal(inherited.after,Math.min(receipt.comparisonCount+1,5));
        if(mode==='party'){
          assert.equal(inherited.element,'wind');
          assert(!receipt.comparisonPassed&&additions.length===1);
        }else {
          assert(receipt.comparisonPassed&&receipt.comparisonCount===5&&receipt.candidates.includes(receipt.selectedElementId));
          assert(!receipt.candidates.includes(receipt.recentElementId));
          assert(additions.some(row=>row.sourceSpecialElementId===199001261&&row.actorId===actorId&&row.recordPlayerResonance!==false));
        }
      }
      cases.push({owner,mode,receipt,additions,totals:report.totals});
    }
    await writeFile(resolve(directory,'recent-tuning-replay.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    console.log(JSON.stringify(cases.map(({owner,mode,receipt,additions})=>({owner,mode,recent:receipt.recentElementId,
      count:receipt.comparisonCount,draw:receipt.selectedElementId,additions:additions.map(row=>[row.element,row.before,row.after])}))));
    return;
  }
  if(actionImmunity){
    const startMs=8000,nextMs=8600,actorId=`actor-${xiaoyu}`,skillId=10101012;
    const cases=[];
    for(const mode of ['natural','switch','input-interrupt']){
      const actions=[skill('xiaoyu-skill',xiaoyu,skillId,startMs)];
      if(mode==='switch')actions.push(swap('leave',xiaoyu,han,nextMs));
      if(mode==='input-interrupt')actions.push(skill('xiaoyu-burst',xiaoyu,10101013,nextMs));
      const response=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,actions,
        teamSlots:[{characterId:xiaoyu},{characterId:han}],initialActorId:actorId,observationMs:26000,
        baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,targetDefense:500}}});
      assert(response.ok,response.error);
      const {report}=response;
      assert.equal(report.identity.dataBuild,'3217420');
      assert.deepEqual(report.pendingDamageActions,[]);
      const lifecycle=report.mainSkillLifecycles.find(row=>row.actionId==='xiaoyu-skill');
      const events=report.effects.layers.filter(row=>row.actionId==='xiaoyu-skill'&&[700000,700001,700002,700003].includes(row.elementId));
      const end=events.find(row=>row.kind==='native-behavior-element-free');
      assert(end?.clearTrigger,JSON.stringify({lifecycle,events,switches:report.teamSwitches.requests}));
      const expectedEnd=end.timeMs;
      assert.deepEqual(events.filter(row=>row.kind==='native-timed-tag-filter').map(row=>[row.timeMs,row.immunityTagIds]),
        [[startMs,[22,100,312]],[startMs,[55]]]);
      assert.equal(events.find(row=>row.kind==='native-property-layer-injection')?.valueRaw,998);
      assert.deepEqual(events.filter(row=>['native-owned-property-remove','native-owned-buff-remove'].includes(row.kind))
        .map(row=>[row.elementId,row.timeMs]).sort((a,b)=>a[0]-b[0]),[[700001,expectedEnd],[700002,expectedEnd],[700003,expectedEnd]]);
      const commands=report.effects.sourceBuffs.filter(row=>row.sourceActionId==='xiaoyu-skill'&&row.effectId.endsWith('ast_700000.asset|0'));
      assert.deepEqual(commands.map(row=>[row.operation,row.timeMs]),[['apply',startMs],['remove',expectedEnd]]);
      if(mode==='switch'){
        assert(report.teamSwitches.requests.some(request=>request.accepted&&request.timeMs===nextMs));
        assert.equal(lifecycle.playerSwitchStop?.timeMs,9960);
        assert.equal(end.clearTrigger,'window-end');
        assert.equal(expectedEnd,9160);
      }else if(mode==='input-interrupt'){
        assert.equal(lifecycle.termination,'source-input-interruption',JSON.stringify({lifecycle,end}));
        assert.equal(expectedEnd,lifecycle.stoppedAtMs);
        assert.equal(end.clearTrigger,'interrupted');
        assert(expectedEnd<cases[0].events.find(row=>row.kind==='native-behavior-element-free').timeMs);
      }else{
        assert.equal(end.clearTrigger,'window-end');
        assert.equal(expectedEnd,9300);
      }
      cases.push({skillId,mode,totals:report.totals,lifecycle,switches:report.teamSwitches.requests,events,commands});
    }
    await writeFile(resolve(directory,'action-immunity-replay.json'),JSON.stringify({build:'3217420',cases},null,2)+'\n');
    console.log(JSON.stringify(cases.map(row=>({skillId:row.skillId,mode:row.mode,totals:row.totals,
      endMs:row.events.find(event=>event.kind==='native-behavior-element-free').timeMs}))));
    return;
  }
  if(markWindow){
    const misa=107002,falan=111001,holder=`actor-${misa}`,source=`actor-${falan}`;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,targetToughness:100000,maxHp:100000000};
    const baselinesByCharacter={[misa]:{...baseline,nativeLoadout:1,soulessenceId:10146,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:4}};
    const options={planning,baseline,baselinesByCharacter,observationMs:32000};
    const direct={...options,teamSlots:[{characterId:misa},{characterId:falan}],
      actions:[skill('wood',misa,10700213,0),skill('heavy',misa,10700210,6600)]};
    const late={...direct,actions:[direct.actions[0],skill('heavy',misa,10700210,13000)]};
    const teammate={...options,teamSlots:[{characterId:falan},{characterId:misa}],
      actions:[skill('wind',falan,11100112,0),swap('to-misa',falan,misa,5000),skill('heavy',misa,10700210,6000)]};
    const request=(axis)=>({kind:'cn-planning',resultMode:'full',bossScope:true,options:axis});
    const loadout=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
    const effects=await read(resolve(root,'src/data/cn3217420LoadoutEffects.json'));
    const zero=effects.gradeSkills.find(row=>row.skillEntryId===1900420&&row.level===5).overrides[0];
    assert.equal(zero.valueParam,'1#3600|7#10000');
    zero.valueParam='1#0|7#10000';
    const control=createCnPlanningWorkerRuntime({loadCharacterSource:readCharacterSource,loadLoadout:()=>({...loadout,effects})});
    const reports=[];
    for(const [id,axis,markSource,markId]of [['direct',direct,holder,550],['late',late,holder,550],['teammate',teammate,source,750]]){
      const run=await worker(request(axis));
      assert(run.ok,run.error);
      assert.deepEqual(run.report.pendingDamageActions,[]);
      const proc=run.report.effects.equipment.filter(row=>row.skillId===1900420&&row.passed);
      const opened=proc.filter(row=>row.nativeDamageChainEvent?.phase==='after-get-open-window');
      const expected=opened.find(row=>row.nativeDamageChainEvent.elementGet.elementId===markId&&
        row.nativeDamageChainEvent.elementGet.sourceActorId===markSource);
      assert(expected&&expected.nativeDamageChainEvent.elementGet.holderEntityId===holder,
        `${id}: no observed mark copy on its equipped hero`);
      const activated=proc.filter(row=>row.nativeDamageChainEvent?.phase==='before-skill-window');
      const lifecycle=run.report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19004203);
      if(id==='late'){
        assert.deepEqual(activated,[]);
        assert.deepEqual(lifecycle,[]);
      }else{
        const [application]=activated;
        assert.equal(activated.length,1);
        assert.equal(application.actionId,'heavy');
        assert(application.timeMs>expected.timeMs);
        const applied=lifecycle.filter(row=>row.type==='EFFECT_APPLIED');
        assert.deepEqual(applied.map(row=>row.targetId).sort(),[holder,source].sort());
        assert(applied.every(row=>row.timeMs===application.timeMs&&row.modifiers.some(m=>
          m.attributeId===1&&m.bucket==='dynamicPercent'&&Math.abs(m.valueRaw-3600)<.01)));
      }
      reports.push({id,opened,activated,lifecycle,totals:run.report.totals,
        heavyDamage:run.report.deltas.filter(row=>row.actionId==='heavy'&&row.trackKey==='enemyHpDamage')});
    }
    const neutral=await control(request(direct));
    assert(neutral.ok,neutral.error);
    const first=reports[0].heavyDamage[0];
    assert(first.delta>neutral.report.deltas.find(row=>row.hitKey===first.hitKey&&row.trackKey==='enemyHpDamage')?.delta);
    for(const track of ['enemyToughnessDamage','selfEnergyChange'])assert.equal(reports[0].totals[track],neutral.report.totals[track]);
    await writeFile(resolve(directory,'loadout-mark-window-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,reports,neutralTotals:neutral.report.totals},null,2)+'\n');
    console.log(JSON.stringify(reports.map(r=>({id:r.id,openMs:r.opened.map(row=>row.timeMs),triggerMs:r.activated.map(row=>row.timeMs),
      recipients:r.lifecycle.filter(row=>row.type==='EFFECT_APPLIED').length}))));
    return;
  }
  if(entryListener){
    const falan=111001,baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,
      targetToughness:100000,maxHp:100000000};
    const normal=(id,startMs)=>({...skill(id,falan,11100101,startMs),normalInputMode:'tap'});
    const options={planning,observationMs:48000,baseline,teamSlots:[{characterId:xiaoyu},{characterId:falan}],
      baselinesByCharacter:{[xiaoyu]:{...baseline,firstPassiveStartup:1},[falan]:{...baseline,nativeLoadout:1,
        soulessenceId:10076,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:4}},
      actions:[skill('XQ',xiaoyu,10101013,0),swap('to-falan',xiaoyu,falan,8500),normal('FA1',11500),
        normal('FA2',12400),skill('FQ',falan,11100113,13400),normal('FA-late',23000)]};
    const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});
    assert(result.ok,result.error);
    const {report}=result;
    assert.deepEqual(report.pendingDamageActions,[]);
    const listen=report.effects.layers.find(row=>row.elementId===111001125&&row.kind==='native-trigger-admission');
    assert(listen?.applied);
    const checks=report.effects.layers.filter(row=>row.elementId===111001125&&row.kind==='native-after-damage-skill-condition');
    assert(checks.length&&checks.every(row=>!row.passed));
    assert(!report.triggeredSkillCasts.some(row=>row.skillId===11100141&&row.castAdmitted));
    const wind=report.effects.commonMarkHits.find(row=>row.actionId==='FQ'&&row.element==='wind'&&row.kind==='consumed');
    assert(wind?.hitKey);
    const sky=report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19001902&&row.type==='EFFECT_APPLIED');
    assert.deepEqual(sky.map(row=>row.targetId).sort(),[`actor-${falan}`,`actor-${xiaoyu}`].sort());
    await writeFile(resolve(directory,'falan-entry-listener-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,listen,checks,wind,sky,totals:report.totals},null,2)+'\n');
    console.log(JSON.stringify({listenerAtMs:listen.timeMs,negativeChecks:checks.length,windAtMs:wind.timeMs,
      recipients:sky.map(row=>row.targetId)}));
    return;
  }
  if(compositeSoul){
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,maxHp:100000000,targetToughness:100000};
    const wear=soulessenceId=>({...baseline,nativeLoadout:1,soulessenceId,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:4});
    const calculate=async (options,runtime=worker)=>{
      const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,
        options:{planning,baseline,observationMs:52000,...options}});
      assert(result.ok,result.error);
      assert.deepEqual(result.report.pendingDamageActions,[]);
      return result.report;
    };
    const scope=(report,id)=>report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===id||
      row.sourceIdentity.asset===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`);
    const applied=(rows,actor,attribute,value)=>rows.filter(row=>row.type==='EFFECT_APPLIED'&&row.targetId===`actor-${actor}`&&
      row.modifiers.some(modifier=>modifier.attributeId===attribute&&Math.abs(modifier.valueRaw-value)<.01));
    if(process.argv[3]==='owl-soul'){
      const spendAt=32000;
      const report=await calculate({teamSlots:[{characterId:han},{characterId:xiaoyu}],baselinesByCharacter:{[han]:wear(10241)},
        observationMs:60000,actions:[skill('get-fire',han,10100312,0),skill('get-fire-again',han,10100312,25000),
          skill('spend-owl-count',han,10100313,spendAt)]});
      const mark=scope(report,19010902),buff=scope(report,19010904);
      const count=mark.filter(row=>row.timeMs<spendAt).at(-1)?.stackAfter;
      assert(count>=2&&count<=5,JSON.stringify({mark,unhandled:report.unhandled.actionEffects}));
      const grants=[...applied(buff,han,231,count*600),...applied(buff,xiaoyu,231,count*600)];
      assert.equal(grants.length,2,JSON.stringify({count,buff}));
      assert(grants.every(row=>row.timeMs===spendAt&&row.sourceIdentity.nativeDurationMs===24000));
      const clear=report.effects.layers.find(row=>row.kind==='native-counter-dispel'&&row.elementId===19010905&&row.timeMs===spendAt);
      assert.deepEqual(clear?.elementIds,[19010902]);
      const nextMark=mark.find(row=>row.timeMs>spendAt);
      assert.deepEqual([nextMark?.stackBefore,nextMark?.stackAfter],[0,1]);
      const receipts=report.effects.equipment.filter(row=>row.skillId===1901090&&row.passed);
      assert.equal(receipts.filter(row=>row.nativeMarkerEvent.phase==='after-get-stack'&&row.timeMs<spendAt).length,count);
      assert(receipts.some(row=>row.nativeMarkerEvent.phase==='before-skill-consume-stack'));
      await writeFile(resolve(directory,'loadout-owl-soul-replay.json'),JSON.stringify({
        sourceSnapshotId:planning.source.sourceSnapshotId,count,mark,buff,receipts,clear,totals:report.totals},null,2)+'\n');
      console.log(JSON.stringify({count,criticalRateRaw:count*600,recipients:grants.map(row=>row.targetId)}));
      return;
    }
    if(process.argv[3]==='feather-soul'){
      const abi=107003,summer=109002;
      const report=await calculate({teamSlots:[{characterId:abi},{characterId:summer}],baselinesByCharacter:{[summer]:wear(10071)},
        observationMs:22000,actions:[skill('get-water',abi,10700312,0),skill('consume-water',abi,10700313,7000)]});
      const criticalRate=scope(report,19006502),heavyDamage=scope(report,19006506);
      const [criticalGrant]=applied(criticalRate,summer,7,2000),[heavyGrant]=applied(heavyDamage,summer,21,4000);
      assert(criticalGrant&&heavyGrant,JSON.stringify({criticalRate,heavyDamage,unhandled:report.unhandled.actionEffects}));
      assert([criticalGrant,heavyGrant].every(row=>row.modifiers.some(m=>m.propertyTags.includes(301))));
      assert([...criticalRate,...heavyDamage].every(row=>row.targetId===`actor-${summer}`));
      const water=report.effects.commonMarkHits.find(row=>row.actionId==='consume-water'&&row.element==='water'&&row.kind==='consumed');
      assert(water?.hitKey);
      const clears=[criticalRate,heavyDamage].map(rows=>rows.find(row=>row.type==='EFFECT_REMOVED'&&row.timeMs>=water.timeMs));
      assert(clears[0]&&clears.every(row=>row?.timeMs===clears[0].timeMs),JSON.stringify({water,criticalRate,heavyDamage}));
      const timers=report.effects.layers.filter(row=>row.kind==='native-owner-time-trigger'&&row.elementId===19006503);
      assert(timers.some(row=>row.timeMs>criticalGrant.timeMs&&row.timeMs<water.timeMs&&!row.passed));
      assert(timers.some(row=>row.timeMs===clears[0].timeMs&&row.passed&&row.checks.length===2));
      await writeFile(resolve(directory,'loadout-feather-soul-replay.json'),JSON.stringify({
        sourceSnapshotId:planning.source.sourceSnapshotId,criticalRate,heavyDamage,water,clears,
        clearCheck:timers.find(row=>row.timeMs===clears[0].timeMs&&row.passed),totals:report.totals},null,2)+'\n');
      console.log(JSON.stringify({holder:criticalGrant.targetId,firstMs:criticalGrant.timeMs,waterMs:water.timeMs,clearMs:clears[0].timeMs}));
      return;
    }
    if(process.argv[3]==='training-soul'){
      const pepe=101008;
      const options={teamSlots:[{characterId:pepe},{characterId:han}],baselinesByCharacter:{[pepe]:wear(10021)},
        actions:[skill('earth-light',pepe,10100812,0),skill('heavy',pepe,10100810,6200)]};
      const actual=await calculate(options);
      const earth=scope(actual,19010102),heavy=scope(actual,19010107);
      assert(applied(earth,pepe,59,5000).length>0,JSON.stringify({
        earth,procs:actual.effects.equipment.filter(row=>row.skillId===1901010),unhandled:actual.unhandled.actionEffects,
      }));
      assert(applied(heavy,pepe,21,4000).some(row=>row.modifiers.some(m=>m.propertyTags.includes(301))),
        'Light hit did not apply the heavy-tagged property');
      assert([...earth,...heavy].every(row=>row.targetId===`actor-${pepe}`));
      const settled=actual.effects.equipment.filter(row=>row.skillId===1901010&&row.passed);
      assert(settled.some(row=>row.nativeAfterDamageOwnedBuffEventId));
      assert(settled.some(row=>row.nativeDamagePropertyEventId));
      const loadout=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
      const effects=await read(resolve(root,'src/data/cn3217420LoadoutEffects.json'));
      const overrides=effects.gradeSkills.find(row=>row.skillEntryId===1901010&&row.level===5).overrides;
      for(const row of overrides)row.valueParam=row.valueParam.replace(/^1#\d+/,'1#0');
      const control=createCnPlanningWorkerRuntime({loadCharacterSource:readCharacterSource,loadLoadout:()=>({...loadout,effects})});
      const neutral=await calculate(options,control);
      const first=actual.deltas.find(row=>row.trackKey==='enemyHpDamage');
      assert.equal(neutral.deltas.find(row=>row.hitKey===first.hitKey&&row.trackKey==='enemyHpDamage')?.delta,first.delta);
      assert(actual.totals.enemyHpDamage>neutral.totals.enemyHpDamage);
      for(const track of ['enemyToughnessDamage','selfEnergyChange'])assert.equal(actual.totals[track],neutral.totals[track]);
      await writeFile(resolve(directory,'loadout-training-soul-replay.json'),JSON.stringify({
        sourceSnapshotId:planning.source.sourceSnapshotId,earth,heavy,settled,totals:actual.totals,neutralTotals:neutral.totals},null,2)+'\n');
      console.log(JSON.stringify({earthApplications:applied(earth,pepe,59,5000).length,heavyApplications:applied(heavy,pepe,21,4000).length,
        damage:[actual.totals.enemyHpDamage,neutral.totals.enemyHpDamage]}));
      return;
    }
    const falan=111001,abi=107003;
    const entry=await calculate({teamSlots:[{characterId:han},{characterId:falan}],baselinesByCharacter:{[falan]:wear(10147)},
      actions:[skill('han-E',han,10100312,0),swap('to-falan',han,falan,5000),skill('falan-heavy',falan,11100110,9000)]});
    const entryLife=scope(entry,19001002),[entryGrant]=applied(entryLife,falan,222,3600);
    assert(entryGrant?.modifiers.some(m=>m.propertyTags.includes(301)),JSON.stringify({
      entryLife,procs:entry.effects.equipment.filter(row=>row.skillId===1900110),unhandled:entry.unhandled.actionEffects,
    }));
    assert(entryLife.every(row=>row.targetId===`actor-${falan}`));
    const party=await calculate({teamSlots:[{characterId:abi},{characterId:han}],baselinesByCharacter:{[abi]:wear(10147)},
      actions:[skill('water-mark',abi,10700312,0),skill('consume-water',abi,10700313,7000),skill('abi-heavy',abi,10700310,17000)]});
    const water=party.effects.commonMarkHits.find(row=>row.actionId==='consume-water'&&row.element==='water'&&row.kind==='consumed');
    assert(water?.hitKey);
    const partyLife=scope(party,19001008);
    const partyGrants=[...applied(partyLife,abi,21,2800),...applied(partyLife,han,21,2800)];
    assert.deepEqual(partyGrants.map(row=>row.targetId),[`actor-${abi}`,`actor-${han}`]);
    assert(partyGrants.every(row=>row.timeMs===water.timeMs&&row.modifiers.some(m=>m.propertyTags.includes(301))));
    await writeFile(resolve(directory,'loadout-charge-soul-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,entryLife,water,partyLife,totals:party.totals},null,2)+'\n');
    console.log(JSON.stringify({entryAtMs:entryGrant.timeMs,partyAtMs:water.timeMs,recipients:partyGrants.map(row=>row.targetId)}));
    return;
  }
  if(sharedShield){
    const star=199001,kat=108005;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100};
    const wear=(soulessenceGrade,characterLevel,talentRank)=>({...baseline,nativeLoadout:1,soulessenceId:10216,
      soulessenceGrade,soulessenceLevel:1,soulessenceRank:1,characterLevel,talentRank});
    const options={planning,observationMs:32000,baseline,teamSlots:[{characterId:han},{characterId:star},{characterId:kat}],
      baselinesByCharacter:{[han]:wear(4,50,5),[star]:wear(0,30,5)},
      actions:[swap('to-star',han,star,5000),swap('to-kat',star,kat,14000),skill('kat-skill',kat,10800512,20000)]};
    const request={kind:'cn-planning',resultMode:'full',bossScope:true,options};
    const actual=await worker(request);
    assert(actual.ok,actual.error);
    assert.deepEqual(actual.report.pendingDamageActions,[]);
    const sourceSnapshotId=actual.report.identity.sourceSnapshotId;
    const layers=report=>report.effects.layers.filter(row=>row.kind==='native-source-player-shield'&&row.elementId===19007805);
    const [grant,overlie]=layers(actual.report);
    assert.deepEqual(layers(actual.report).map(row=>row.operation),['grant','overlie']);
    assert.equal(grant.actorId,`actor-${han}`);
    assert.equal(overlie.actorId,`actor-${star}`);
    assert.equal(overlie.sourceActorId,grant.sourceActorId);
    assert.equal(grant.levelBinding.effectiveLevel,5);
    assert.deepEqual(overlie.levelBinding,grant.levelBinding);
    const hp=hero=>actual.report.cultivationAttributes.find(row=>row.actorId===`actor-${hero}`)
      .attributes.find(a=>a.id===5).effectiveValue;
    assert.notEqual(hp(han),hp(star));
    assert(Math.abs(grant.capacity.value-hp(han)*.13)<.02);
    assert.equal(overlie.capacity.value,grant.capacity.value);
    assert.equal(overlie.maximum,Math.floor(hp(han)));
    const transfers=actual.report.effects.layers.filter(row=>row.kind==='native-source-player-shield-transfer'&&
      row.elementId===19007805&&row.actorId===grant.sourceActorId);
    assert.deepEqual(transfers.map(row=>row.targetActorId),[`actor-${star}`,`actor-${kat}`]);
    const loadout=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
    const effects=await read(resolve(root,'src/data/cn3217420LoadoutEffects.json'));
    const parameters=effects.nativeElementDefinitions.find(row=>row.data.fields.elementConfigId===19007805)
      .data.fields.formulaParams.fields.formulaParamValues;
    assert.equal(parameters[2],10000);
    parameters[2]=1500;
    const cappedWorker=createCnPlanningWorkerRuntime({loadCharacterSource:readCharacterSource,loadLoadout:()=>({...loadout,effects})});
    const capped=await cappedWorker(request);
    assert(capped.ok,capped.error);
    const [,cap]=layers(capped.report);
    assert.equal(cap.capacity.value,overlie.capacity.value);
    assert.equal(cap.maximum,Math.floor(hp(han)*.15));
    assert.equal(cap.amount,cap.maximum);
    assert(cap.addedAmount<cap.requestedAddition);
    await writeFile(resolve(directory,'loadout-shared-shield-replay.json'),JSON.stringify({
      sourceSnapshotId,actorMaxHp:{[han]:hp(han),[star]:hp(star)},grant,overlie,transfers,
      capControl:{changedParameter:3,originalValue:10000,testValue:1500,event:cap}},null,2)+'\n');
    console.log(JSON.stringify({sourceSnapshotId,grant:grant.amount,overlie:overlie.amount,maximum:overlie.maximum,capped:cap.amount}));
    return;
  }
  if(dealBreak){
    const falan=111001,wearer=`actor-${falan}`;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100};
    const cases=[
      {id:'wearer-break',actor:falan,targetToughness:1},
      {id:'ally-break',actor:han,targetToughness:1,skillId:10100301},
      {id:'ally-independent-break',actor:han,targetToughness:1,independent:true},
      {id:'wearer-no-break',actor:falan,targetToughness:10000},
    ];
    const samples=[];
    for(const {id,actor,targetToughness,skillId=actor*100+12,independent=false} of cases){
      const ally=actor===falan?han:falan;
      const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,observationMs:32000,
        baseline:{...baseline,targetToughness},teamSlots:[{characterId:actor},{characterId:ally}],
        baselinesByCharacter:{[falan]:{...baseline,targetToughness,nativeLoadout:1,
          soulessenceId:10238,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:4}},
        actions:[skill(id,actor,skillId,0)]}});
      assert(result.ok,result.error);
      const {report}=result;
      assert.deepEqual(report.pendingDamageActions,[]);
      const transition=report.targetWeakBreak.transitions[0];
      if(targetToughness===1){
        assert.equal(transition?.to,'breaking');
        if(independent)assert(transition.attackerEntityId.startsWith(`${id}:independent:`));
        else assert.equal(transition.attackerEntityId,`actor-${actor}`);
      }else assert.equal(transition,undefined);
      const events=report.effects.equipment.filter(row=>row.skillId===1901060&&row.eventType===54&&row.passed);
      const lifecycle=report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19010602);
      if(id==='wearer-break'){
        assert.equal(events.length,1);
        assert.equal(events[0].actorId,wearer);
        assert.equal(events[0].timeMs,transition.timeMs);
        assert.equal(events[0].nativeDamageChainEvent.nativeDealBreak.causedByHitKey,transition.causedByHitKey);
        const grants=lifecycle.filter(row=>row.type==='EFFECT_APPLIED');
        assert.deepEqual(grants.map(row=>row.targetId).sort(),[`actor-${han}`,wearer].sort());
        assert(grants.every(row=>row.timeMs===transition.timeMs&&row.modifiers.some(m=>
          m.attributeId===1&&m.bucket==='dynamicPercent'&&Math.abs(m.valueRaw-3000)<.01)));
        const expires=lifecycle.filter(row=>row.type==='EFFECT_EXPIRED');
        assert.deepEqual(expires.map(row=>row.timeMs),[transition.timeMs+24000,transition.timeMs+24000]);
      }else{
        assert.deepEqual(events,[]);
        assert.deepEqual(lifecycle,[]);
      }
      samples.push({id,targetToughness,transition,events,lifecycle,totals:report.totals});
    }
    await writeFile(resolve(directory,'loadout-deal-break-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,samples},null,2)+'\n');
    console.log(JSON.stringify(samples.map(s=>({id:s.id,timeMs:s.transition?.timeMs,targets:s.lifecycle.filter(e=>e.type==='EFFECT_APPLIED').length}))));
    return;
  }
  if(partyAndPeriodic){
    const falan=111001,miti=108003;
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,targetToughness:100000,maxHp:100000000};
    const wear=soulessenceId=>({...baseline,nativeLoadout:1,soulessenceId,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:4});
    const normal=(id,actor,startMs)=>({...skill(id,actor,actor*100+1,startMs),normalInputMode:'tap'});
    const calculate=async options=>{
      const result=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline,...options}});
      assert(result.ok,result.error);
      assert.deepEqual(result.report.pendingDamageActions,[]);
      return result.report;
    };
    if(process.argv[3]==='party-buff'){
      const sky=await calculate({teamSlots:[{characterId:falan},{characterId:xiaoyu}],observationMs:48000,
        baselinesByCharacter:{[falan]:wear(10076)},
        actions:[skill('FE',falan,11100112,0),normal('FA1',falan,6600),normal('FA2',falan,7500),
          skill('FQ',falan,11100113,8340),normal('FA-late',falan,22000)]});
      const wind=sky.effects.commonMarkHits.find(row=>row.actionId==='FQ'&&row.element==='wind'&&row.kind==='consumed');
      assert(wind?.hitKey,JSON.stringify({wind:sky.effects.wind,marks:sky.effects.commonMarkHits.map(row=>
        [row.actionId,row.timeMs,row.element,row.kind]),conditions:sky.unhandled.actionEffects.map(row=>({
          actionId:row.actionId,reason:row.reason,sourceKey:row.sourceKey,elementId:row.elementId,detail:row.detail,
        }))}));
      const skyProc=sky.effects.equipment.find(row=>row.skillId===1900190&&row.passed&&
        row.nativeDamageChainEvent?.phase==='after-damage-consume'&&row.nativeDamageChainEvent.hitKey===wind.hitKey);
      assert(skyProc);
      const skyLife=sky.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19001902);
      const skyGrants=skyLife.filter(row=>row.type==='EFFECT_APPLIED');
      assert.deepEqual(skyGrants.map(row=>row.targetId).sort(),[`actor-${xiaoyu}`,`actor-${falan}`].sort());
      assert(skyGrants.every(row=>row.timeMs===wind.timeMs&&row.modifiers.some(m=>m.attributeId===1&&
        m.bucket==='dynamicPercent'&&Math.abs(m.valueRaw-2000)<.01)));
      assert.deepEqual(skyLife.filter(row=>row.type==='EFFECT_EXPIRED').map(row=>row.timeMs),[wind.timeMs+24000,wind.timeMs+24000]);
      const dispel=sky.effects.layers.find(row=>row.kind==='native-counter-dispel'&&row.elementId===19001909);
      assert.deepEqual(dispel?.elementIds,[19001908]);
      await writeFile(resolve(directory,'loadout-party-buff-replay.json'),JSON.stringify({
        sourceSnapshotId:planning.source.sourceSnapshotId,wind,proc:skyProc,lifecycle:skyLife,dispel,totals:sky.totals},null,2)+'\n');
      console.log(JSON.stringify({targets:skyGrants.map(row=>row.targetId),timeMs:wind.timeMs}));
      return;
    }
    const periodic=await calculate({teamSlots:[{characterId:han},{characterId:miti}],observationMs:16000,
      baselinesByCharacter:{[han]:wear(10220)},actions:[normal('A-start',han,0),normal('A-next',han,2600),
        swap('out',han,miti,5000),swap('return',miti,han,9200),normal('A-return',han,11900)]});
    const life=periodic.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.elementConfigId===19011202);
    const [first,second]=life,removed=life.find(row=>row.type==='EFFECT_REMOVED');
    assert.equal(first.type,'EFFECT_APPLIED');
    assert.equal(first.timeMs,20);
    assert(first.modifiers.some(m=>m.attributeId===1&&m.bucket==='dynamicPercent'&&Math.abs(m.valueRaw-3200)<.01));
    assert.equal(second.type,'EFFECT_REFRESHED');
    assert.equal(second.timeMs,2020);
    assert.equal(removed?.sourceIdentity.clearTrigger,'source-hero-field-exit');
    assert(life.some(row=>row.type==='EFFECT_APPLIED'&&row.timeMs>removed.timeMs&&row.timeMs<9200));
    assert(life.every(row=>row.targetId===`actor-${han}`));
    assert(periodic.effects.layers.some(row=>row.elementId===19011203&&row.executionDeferred===true));
    assert(!periodic.effects.layers.some(row=>row.elementId===19011204));
    await writeFile(resolve(directory,'loadout-periodic-buff-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,lifecycle:life,totals:periodic.totals},null,2)+'\n');
    console.log(JSON.stringify({firstMs:first.timeMs,refreshMs:second.timeMs,removedMs:removed.timeMs}));
    return;
  }
  if(loadoutRefinements){
    const ruby=103002,misa=107002,baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,maxHp:1000000};
    const wear=soulessenceId=>({...baseline,nativeLoadout:1,soulessenceId,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0});
    const options={planning,observationMs:48000,teamSlots:[{characterId:han},{characterId:ruby}],baseline,
      baselinesByCharacter:{[ruby]:wear(10154)},actions:[skill('han-earlier',han,10100312,0),swap('to-ruby',han,ruby,5000),
        skill('ruby-next-star',ruby,10300213,18000)]};
    const {characters}=(await readCharacterSource(ruby)).roster;
    const count=characters.find(row=>row.characterId===ruby).normalChain.maxInputs;
    const normalChain={characterId:ruby,startMs:9000,ids:Array.from({length:count},(_,i)=>`ruby-A${i+1}`)};
    const chain=await worker({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,normalChain}});
    assert(chain.ok,chain.error);
    options.actions.push(...chain.report.normalChainPlan.actions);
    const moon=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options});
    assert(moon.ok,moon.error);
    assert.deepEqual(moon.report.pendingDamageActions,[]);
    const moonLayers=moon.report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.skillId===1900240&&
      [19002402,19002406].includes(row.sourceIdentity.elementConfigId));
    assert(moonLayers.some(row=>row.type==='EFFECT_APPLIED'&&row.sourceIdentity.elementConfigId===19002402&&
      row.sourceIdentity.elementLifetime.sourceDurationMs===5000&&row.modifiers.some(m=>m.attributeId===8&&m.propertyTags.includes(300))));
    assert(moonLayers.some(row=>row.type==='EFFECT_APPLIED'&&row.sourceIdentity.elementConfigId===19002406&&
      row.sourceIdentity.causedByConsumptionId&&row.sourceIdentity.elementLifetime.sourceDurationMs===20000&&
      row.modifiers.some(m=>m.attributeId===7&&m.propertyTags.includes(300))));
    const released=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,baseline,observationMs:45000,
      teamSlots:[{characterId:misa},{characterId:han}],baselinesByCharacter:{[misa]:wear(10240)},
      actions:[skill('misa-star',misa,10700212,0),swap('misa-out',misa,han,9000),skill('han-star',han,10100312,16000)]}});
    assert(released.ok,released.error);
    assert.deepEqual(released.report.pendingDamageActions,[]);
    const outgoing=released.report.teamSwitches.releases.find(row=>row.triggered&&row.skillId===10700222);
    assert(outgoing,'The wearer must actually execute the outgoing star-carry skill');
    const forestLayers=released.report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.skillId===1901080);
    for(const hero of [misa,han])for(const property of [21,22]){
      const applied=forestLayers.find(row=>row.targetId===`actor-${hero}`&&row.type==='EFFECT_APPLIED'&&
        row.modifiers.some(m=>m.attributeId===property));
      assert(applied&&applied.sourceIdentity.nativeDurationMs===24000);
      assert(forestLayers.some(row=>row.targetId===applied.targetId&&row.effectId===applied.effectId&&
        row.type==='EFFECT_EXPIRED'&&row.timeMs-applied.timeMs===24000));
    }
    const skyEntry=19998201;
    const skyGear=[1370111,1370211,1370311,1370411].map(id=>({id,quality:5,grade:0,level:12}));
    const skyOptions={...options,baselinesByCharacter:{[ruby]:{...baseline,nativeLoadout:1,nativeEquipment:skyGear}}};
    const sky=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:skyOptions});
    assert(sky.ok,sky.error);
    assert.deepEqual(sky.report.pendingDamageActions,[]);
    const skyLayers=sky.report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.skillId===skyEntry&&
      row.sourceIdentity.elementConfigId===199999089);
    const firstSky=skyLayers.find(row=>row.type==='EFFECT_APPLIED');
    assert(firstSky&&firstSky.targetId===`actor-${ruby}`&&firstSky.sourceIdentity.causedByConsumptionId);
    assert.deepEqual(firstSky.modifiers.map(m=>[m.attributeId,m.valueRaw,m.propertyTags]),[[21,800,[307,308]]]);
    assert(skyLayers.some(row=>row.type==='EFFECT_EXPIRED'&&row.timeMs>=firstSky.timeMs+15000));
    const loadout=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
    const effects=await read(resolve(root,'src/data/cn3217420LoadoutEffects.json'));
    const skyProperty=effects.nativeElementDefinitions.find(row=>row.data.fields.elementConfigId===199999089);
    assert.equal(skyProperty.data.fields.formulaParams.fields.formulaParamValues[0],800);
    skyProperty.data.fields.formulaParams.fields.formulaParamValues[0]=0;
    const neutralWorker=createCnPlanningWorkerRuntime({loadCharacterSource:readCharacterSource,
      loadLoadout:()=>({...loadout,effects})});
    const neutralSky=await neutralWorker({kind:'cn-planning',resultMode:'full',bossScope:true,options:skyOptions});
    assert(neutralSky.ok,neutralSky.error);
    assert(sky.report.totals.enemyHpDamage>neutralSky.report.totals.enemyHpDamage);
    for(const track of ['enemyToughnessDamage','selfEnergyChange'])assert.equal(sky.report.totals[track],neutralSky.report.totals[track]);
    await writeFile(resolve(directory,'loadout-refinements-replay.json'),JSON.stringify({
      sourceSnapshotId:moon.report.identity.sourceSnapshotId,moon:{totals:moon.report.totals,lifecycle:moonLayers},
      forest:{totals:released.report.totals,starCarry:outgoing,lifecycle:forestLayers},
      sky:{totals:sky.report.totals,neutralTotals:neutralSky.report.totals,lifecycle:skyLayers}},null,2)+'\n');
    console.log(JSON.stringify({moon:{applicationCount:moonLayers.filter(row=>row.type==='EFFECT_APPLIED').length,totals:moon.report.totals},
      forest:{applicationCount:forestLayers.filter(row=>row.type==='EFFECT_APPLIED').length,totals:released.report.totals},
      sky:{totals:sky.report.totals,neutralTotals:neutralSky.report.totals}}));
    return;
  }
  if(weakPoint){
    const actions=[skill('break-star',xiaoyu,10101012,0),skill('consume-normal',xiaoyu,10101001,4000),
      skill('after-normal',xiaoyu,10101010,7000)];
    const nativeEquipment=[1370511,1370611,1370711,1370811].map(id=>({id,quality:5,grade:0,level:12}));
    const samples=[];
    for(const targetToughness of [1,10000]){
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:0,targetToughness,
        characterLevel:100,talentRank:12,grade:0,nativeEquipment};
      const output=await worker({id:`public-weak-point-${targetToughness}`,kind:'cn-planning',fileName:'公测昂扬巡礼破绽对照',
        bossScope:true,options:{planning,actions,teamSlots:[{characterId:xiaoyu}],baseline,observationMs:24000}});
      assert(output.ok,output.error);
      const {report}=output;
      assert.equal(report.identity.sourceSnapshotId,planning.source.sourceSnapshotId);
      assert.deepEqual(report.pendingDamageActions,[]);
      const state=report.targetWeakBreak;
      const checks=report.effects.equipment.filter(row=>row.skillId===19998207).flatMap(row=>
        (row.targetElementChecks??[]).map(check=>({...check,eventId:row.eventId})));
      const applied=report.effects.loadoutLifecycle.filter(row=>row.sourceIdentity.skillId===19998207);
      assert(checks.length>0);
      if(targetToughness===1){
        const [firstBreak]=state.transitions;
        const [firstApply,consume]=state.elementTransitions;
        assert.equal(firstApply.timeMs,firstBreak.timeMs);
        assert.equal(firstApply.causedByHitKey,firstBreak.causedByHitKey);
        assert.equal(firstApply.operation,'apply');
        assert.equal(consume.operation,'consume');
        assert.equal(consume.skillId,10101001);
        assert.equal(checks[0].count,0);
        assert(checks.some(check=>check.count===1));
        assert.equal(checks.at(-1).count,0);
        assert.equal(applied.filter(row=>row.type==='EFFECT_APPLIED').length,1);
      }else{
        assert.deepEqual(state.elementTransitions,[]);
        assert(checks.every(check=>check.count===0));
        assert.deepEqual(applied,[]);
      }
      samples.push({targetToughness,totals:report.totals,checks,transitions:state.transitions,
        elementTransitions:state.elementTransitions,loadoutLifecycle:applied});
    }
    await writeFile(resolve(directory,'weak-point-loadout-replay.json'),JSON.stringify({
      sourceSnapshotId:planning.source.sourceSnapshotId,samples},null,2)+'\n');
    console.log(JSON.stringify(samples.map(sample=>({targetToughness:sample.targetToughness,totals:sample.totals,
      pointChanges:sample.elementTransitions.map(row=>[row.timeMs,row.operation]),counts:sample.checks.map(row=>row.count),
      applied:sample.loadoutLifecycle.map(row=>[row.timeMs,row.type])}))));
    return;
  }
  if(loadoutTeam){
    const maple=199008,misa=107002;
    const {tables}=await read(resolve(root,'src/data/cn3217420LoadoutCatalog.json'));
    const nativeEquipment=[1466711,1466811,1466911,1467111].map(id=>({id,quality:0,grade:0,
      level:Math.min(...tables.accessory_level.filter(row=>row.accessoryId===id).map(row=>row.level))}));
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100};
    const wearer={...baseline,nativePanel:1,nativeLoadout:1,nativeEquipment,soulessenceId:10200,
      soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0};
    const actions=[skill('maple-skill',maple,19900812,4000),swap('to-misa',maple,misa,14000),
      skill('misa-skill',misa,10700212,18000)];
    const result=await worker({id:'public-team-loadout',kind:'cn-planning',fileName:'公测队伍装配回放',bossScope:true,
      options:{planning,actions,teamSlots:[{characterId:maple},{characterId:misa}],initialActorId:`actor-${maple}`,
        baseline,baselinesByCharacter:{[maple]:wearer},observationMs:32000}});
    assert(result.ok,result.error);
    const {report}=result;
    assert.equal(report.identity.dataBuild,'3217420');
    const panel=report.cultivationAttributes.find(row=>row.actorId===`actor-${maple}`);
    assert(panel?.loadout?.complete);
    assert(panel.loadout.resolvedEffects.some(row=>row.origin==='soulessence'&&row.soulessenceId===10200));
    assert(panel.loadout.resolvedEffects.some(row=>row.origin==='equipment-set'&&row.setId===16));
    assert.equal(report.pendingDamageActions.length,0);
    const lifecycles=report.effects.loadoutLifecycle.filter(row=>[1900960,19998225].includes(row.sourceIdentity?.skillId));
    for(const skillId of [1900960,19998225])for(const hero of [maple,misa]){
      assert(lifecycles.some(row=>row.sourceIdentity.skillId===skillId&&row.targetId===`actor-${hero}`),
        `Expected ${skillId} to reach ${hero}`);
    }
    await writeFile(resolve(directory,'loadout-team-replay.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({build:report.identity.dataBuild,totals:report.totals,pendingDamage:report.pendingDamageActions.length,
      skills:panel.loadout.resolvedEffects.map(row=>row.skillId),lifecycles:lifecycles.map(row=>({skillId:row.sourceIdentity.skillId,
        targetId:row.targetId,timeMs:row.timeMs,expiresAtMs:row.expiresAtMs,kind:row.kind}))}));
    return;
  }
  if(pickupTeam){
    const misa=107002;
    const members=await Promise.all([misa,han].map(readCharacterSource));
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,actions:[skill('misa-spawn',misa,10700212,0)],
      teamSlots:[{characterId:misa},{characterId:han}],initialActorId:`actor-${misa}`,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:5},observationMs:12000},members));
    input.cnCombatContract.automaticRecoveryBalls.randomSource.seed=1;
    const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
    const report=createCnResultReport(core.simulate({project:input.project,cnCombatContract:input.cnCombatContract}),'公测米砂队伍拾取对照');
    const grants=report.effects.ownSpRecovery.filter(row=>row.elementId===107002215&&row.admitted);
    assert(grants.length>0&&grants.every(row=>row.executorActorId===`actor-${misa}`&&row.receiverRecoveryBonus>0));
    const caster=grants.filter(row=>row.actorId===`actor-${misa}`);
    const ally=grants.filter(row=>row.actorId===`actor-${han}`);
    assert.deepEqual(ally.map(row=>[row.timeMs,row.generatedSp]),caster.map(row=>[row.timeMs,row.generatedSp]));
    assert.equal(report.pendingDamageActions.length,0);
    await writeFile(resolve(directory,'pickup-team-replay.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({build:report.identity.dataBuild,grants:grants.length,executor:caster[0].executorActorId,
      bonus:caster[0].receiverRecoveryBonus,generatedPerGrant:caster[0].generatedSp,allyGrants:ally.length}));
    return;
  }
  if(summonTeam){
    const luluka=108002,actions=[skill('luluka-burst',luluka,10800213,0),swap('switch-from-luluka',luluka,han,9000),
      skill('han-skill',han,10100312,16000)];
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100};
    const verifyHealSource=process.argv[4]==='healing';
    const baselinesByCharacter=verifyHealSource?{[luluka]:{...baseline,actorMaxHp:12000},
      [han]:{...baseline,actorMaxHp:20000,actorInitialHpPercent:50}}:undefined;
    const result=await worker({id:'public-team-summons',kind:'cn-planning',fileName:'公测召唤队伍回放',bossScope:true,
      options:{planning,actions,teamSlots:[{characterId:luluka},{characterId:han}],initialActorId:`actor-${luluka}`,
        baseline,baselinesByCharacter,observationMs:60000}});
    assert(result.ok,result.error);
    const {report}=result;
    assert.equal(report.identity.dataBuild,'3217420');
    assert.equal(report.pendingDamageActions.length,0);
    const active=report.summonedEnemies.find(enemy=>enemy.unitId===310963&&enemy.damageReadiness.settledHitCount>0);
    assert(active&&active.actorId==='actor-108002'&&active.damageReadiness.complete);
    const lateHits=active.casts.flatMap(cast=>cast.directDamage.settledHits).filter(hit=>hit.timeMs>9000).length;
    assert(lateHits>0);
    let sameSourceHealing;
    if(verifyHealSource){
      const allyHealing=report.effects.actorHealing.filter(row=>row.elementId===108002071&&row.actorId===`actor-${han}`);
      assert(allyHealing.length&&allyHealing.every(row=>row.sourceActorId===`actor-${luluka}`&&row.maxHp===20000&&
        row.formula.trace[0].value===12000&&row.generated===360&&row.appliedHealing>0));
      sameSourceHealing=allyHealing.reduce((sum,row)=>sum+row.appliedHealing,0);
    }
    const file=verifyHealSource?'summon-team-healing-replay.json':'summon-team-replay.json';
    await writeFile(resolve(directory,file),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({build:report.identity.dataBuild,totals:report.totals,lateHits,
      settledHits:active.damageReadiness.settledHitCount,destroyedAtMs:active.destroyedAtMs,pendingDamage:report.pendingDamageActions.length,
      sameSourceHealing}));
    return;
  }
  const actions=[skill('han-first',han,10100301,0),swap('first-in',han,xiaoyu,5000),skill('xiaoyu-first',xiaoyu,10101012,10000),
    swap('return',xiaoyu,han,13000),skill('han-after',han,10100312,14500),swap('second-in',han,xiaoyu,21000),
    skill('xiaoyu-after',xiaoyu,10101001,22000)];
  const probeLength=process.argv[4]?Number(process.argv[4]):null;
  const options={planning,actions:probeLength==null?actions:actions.slice(0,probeLength),teamSlots:[{characterId:han},{characterId:xiaoyu}],initialActorId:`actor-${han}`,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,targetDefense:500},observationMs:30000};
  const result=await worker({id:'public-team',kind:'cn-planning',fileName:'公测队伍回放',bossScope:true,options});
  assert(result.ok,result.error);
  const {report}=result;
  if(probeLength!=null){
    console.log(JSON.stringify({switches:report.teamSwitches,exits:report.playerSwitchExits.exits,main:report.mainSkillLifecycles}));
    return;
  }
  assert.equal(report.identity.dataBuild,'3217420');
  assert(report.teamSwitches.requests.every(request=>request.accepted));
  assert(report.teamSwitches.releases.some(release=>release.triggered&&release.skillId===10101021));
  assert(report.teamSwitches.releases.some(release=>release.triggered&&release.skillId===10100322));
  assert(report.teamSwitches.releases.some(release=>release.reason==='star-carry-cooldown'));
  assert.equal(report.teamSwitches.requests.length,3);
  assert.deepEqual(report.teamSwitches.foregroundWindows.map(({characterId,startMs,endMs})=>[characterId,startMs,endMs]),[
    [han,0,5000],[xiaoyu,5000,13000],[han,13000,21000],[xiaoyu,21000,30000]]);
  assert.deepEqual(report.mainSkillLifecycles.map(life=>life.actionId).sort(),report.actions.map(action=>action.id).sort());
  assert.equal(report.mainSkillLifecycles.find(life=>life.actionId==='xiaoyu-first').playerSwitchStop?.timeMs,13000);
  assert(report.playerSwitchExits.exits.every(exit=>exit.entityLeft));
  assert(report.deltas.some(delta=>delta.actionId==='first-in:exit'&&delta.trackKey==='enemyHpDamage'&&delta.delta>0));
  assert(report.deltas.some(delta=>delta.actionId==='first-in:enter'&&delta.trackKey==='enemyHpDamage'&&delta.delta>0));
  assert.equal(report.pendingDamageActions.length,0);
  assert(report.totals.enemyHpDamage>0);
  const blocked=await worker({id:'public-team-off-field',kind:'cn-planning',fileName:'公测后台输入对照',bossScope:true,
    options:{...options,actions:[...actions,skill('off-field',han,10100312,11000)].sort((a,b)=>a.startMs-b.startMs)}});
  assert.equal(blocked.ok,false);
  assert.match(blocked.error,/前台窗口/);
  await writeFile(resolve(directory,'team-replay.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({build:report.identity.dataBuild,switches:report.teamSwitches.requests.length,
    releases:report.teamSwitches.releases.map(release=>[release.skillId,release.reason]),
    totals:report.totals,pendingDamage:report.pendingDamageActions.length,actionEffects:report.unhandled.actionEffects.length,
    offFieldRejected:blocked.error}));
}
