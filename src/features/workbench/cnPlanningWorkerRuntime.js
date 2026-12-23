import {applyCnBossReleaseScope,withCnBossLoadoutReference} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore,sameCnTeamPreviewGameData} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport,projectCnNonCriticalReference} from '../../simulation/projection/cnHeadlessResultReport';
import {projectCnTimelineReview} from '../../simulation/projection/projectCnTimelineReview';
import {prepareCnRuntimeDefinitions as prepareDefinitions} from '../../domain/cnRuntimeDefinitions';
import {planCnNormalChain} from './cnPlanningNormalChain';
import {projectCnFullReportActionCompletions,projectCnHandoffSourceContexts} from '../../simulation/projection/cnActionCompletions';
import {projectCnNormalContinuations} from '../../simulation/projection/cnNormalContinuations';
import {createCnCharacterSourceInput,CN_DEFAULT_SOURCE_OBSERVATION_MS} from '../../domain/cnCharacterSourceInput';
import {createCnCharacterPlanningInput,sanitizeCnCapturedOpeningPanel} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput,prepareCnTeamPlanningBase,bindCnTeamPlanningActions} from '../../domain/cnTeamPlanning';
import {createCnStaticProjectCompiler} from '../../simulation/compiler/compileCnProject';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {CN_PET_COMMAND_REJECTION_TEXT,collectCnPetDeployments,getCnJointStrikeAction,isCnPlanningPetCommand} from '../../domain/cnPetPlanning';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,isCnBossPlanningSnapshot,resolveCnPlanningSource,validateCnPlanningActions} from '../../domain/cnPlanningDraft';
import {projectCnHandoffGuides,verifyCnHandoffGuide,withCnHandoffProbe} from '../../simulation/projection/cnHandoffGuides';
import {buildCnStaticHandoffGuide} from '../../domain/cnStaticHandoffCatalog';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import {WORKBENCH_TIMELINE_DURATION_OPTIONS_MS} from '../../domain/workbenchTimelineDuration';
import {normalizeCnPlanningResourceBaselines} from '../../domain/cnHeroSpecialResources';
import {CN_EDIT_SETTLEMENT_POLICY,cnActionRejection} from '../../domain/cnActionRejection';
import {stableHash,stableSerialize} from '../../domain/contractValues';
import {projectCnEditDiagnostic,projectCnEditOverlay} from '../../simulation/projection/cnEditOverlayProjection';

const defaultTemplate=async()=>(await import('../../data/cnPlanningSupportedFreeInput.json')).default;
export const defaultCharacterSource=async (id,sourceSnapshotId)=>(await import('../../data/cnCharacterRuntimeSource')).loadCnCharacterRuntimeSource(id,sourceSnapshotId);
export const defaultPetSource=async (id,sourceSnapshotId)=>{
  const source=isCnBossPlanningSnapshot(sourceSnapshotId)?
    await (await import('../../data/cnPlanningSourceData')).loadCnPlanningSourcePet(sourceSnapshotId,id):
    (await import('../../data/generated/cnPetSignatureReference.json')).default;
  if(source.pet.id!==id||source.sourceSnapshotId!==sourceSnapshotId)throw new Error('该奇波尚未绑定当前出战来源');
  return source;
};
function genericPreviewOptions(options){
  const latest=Math.max(0,...options.actions.map(action=>action.startMs));
  return {...options,observationMs:Math.max(options.observationMs??CN_DEFAULT_SOURCE_OBSERVATION_MS,latest+CN_DEFAULT_SOURCE_OBSERVATION_MS)};
}
function resolveCnWorkerCriticalConfiguration(input,data){
  if(input?.project?.metadata?.recoveredAbyssCalculation)return null;
  const actors=input?.project?.actors??[];
  for(const actor of actors){
    if(actor?.loadoutCriticalPolicy==='expected-critical-reference'){
      return {mode:2,critMode:'expected',seed:null,policy:'expected-critical-reference',source:'planning-actors'};
    }
  }
  for(const actor of actors){
    if(actor?.loadoutCriticalPolicy==='native-random-sample'){
      return {
        mode:1,
        critMode:'seed',
        seed:Number.isSafeInteger(actor.ordinaryCriticalSeed)?actor.ordinaryCriticalSeed:null,
        policy:'native-random-sample',
        source:'planning-actors',
      };
    }
  }
  for(const actor of actors){
    if(actor?.loadoutCriticalPolicy==='non-critical-reference'){
      return {mode:0,critMode:'none',seed:null,policy:'non-critical-reference',source:'planning-actors'};
    }
  }
  if(data?.kind==='cn-planning'){
    const mode=Number(data.options?.baseline?.ordinaryCritical??0);
    if(mode===2)return {mode:2,critMode:'expected',seed:null,policy:'expected-critical-reference',source:'planning-baseline'};
    if(mode===1){
      const seed=Number(data.options?.baseline?.ordinaryCriticalSeed);
      return {mode:1,critMode:'seed',seed:Number.isSafeInteger(seed)?seed:null,policy:'native-random-sample',source:'planning-baseline'};
    }
    return {mode:0,critMode:'none',seed:null,policy:'non-critical-reference',source:'planning-baseline'};
  }
  return null;
}
export const defaultLoadout=async sourceSnapshotId=>(await import('../../data/cnPlanningSourceData')).loadCnPlanningSourceLoadout(sourceSnapshotId);

const isPlannerCandidateRejection=error=>
  /来源许可窗口|受到来源输入屏蔽限制|native-switch-state-cooldown|冷却尚未恢复|cooldown .* is not ready|未通过：|前台窗口释放|同刻释放|存在未证实接触的卡肉冻结|已触发爆发|当前没有开放的合击窗口|合击发招|已有切人派生技能/.test(error?.message??'');

function resolveActorCharacterId(actorId,teamSlots=[]){
  const match=teamSlots.find(slot=>slot?.characterId!=null&&`actor-${slot.characterId}`===actorId);
  if(match)return Number(match.characterId);
  const parsed=/^actor-(\d+)$/.exec(String(actorId??''));
  return parsed?Number(parsed[1]):null;
}

function assertCnEditDraft(options,sourceSnapshotId,deployments){
  const source=resolveCnPlanningSource(options.planning);
  if(source.status!=='ready')return; // Preserve global source validation.
  const observationMs=options.observationMs??CN_DEFAULT_SOURCE_OBSERVATION_MS;
  const selected=options.teamSlots.filter(slot=>slot.characterId!=null);
  const onGrid=(ms,isSwitch=false)=>Number.isSafeInteger(ms)&&ms>=0&&ms%20===0&&
    (isSwitch?ms<=observationMs:ms<observationMs);
  const owners=new Set(deployments?.map(row=>row.ownerActorId)??[]);
  const switches=new Map();
  for(const row of options.actions){
    const actorId=row.actorCharacterId==null?null:`actor-${row.actorCharacterId}`;
    const facts={actorId,timeMs:row.startMs,sourceEvidence:'planning-draft'};
    const isSwitch=row.type==='switch';
    const invalid=!['skill','switch'].includes(row.type)||isSwitch&&selected.length<2;
    const issues=validateCnPlanningActions(options.planning,[row],options.teamSlots);
    const selectedActor=selected.some(slot=>Number(slot.characterId)===Number(row.actorCharacterId));
    const hero=selectedActor?source.heroes.find(item=>item.characterId===Number(row.actorCharacterId)):null;
    const skill=hero?.actions.find(item=>item.skillId===Number(row.skillId));
    const validReference=isSwitch?selected.some(slot=>Number(slot.characterId)===Number(row.targetCharacterId)):Boolean(skill);
    // A known action with a mismatched source identity is an untrusted
    // binding, separate from an unsupported slot or an off-grid draft.
    if(issues.length&&validReference)throw new Error(issues.join('；'));
    if(invalid||!onGrid(row.startMs,isSwitch)||issues.length)throw cnActionRejection(
      issues[0]??(invalid?'动作不属于当前排轴输入范围':'动作需位于观察窗内并按 20ms 对齐'),row.id,'invalid-draft',facts);
    if(isSwitch){
      if(switches.has(row.startMs))throw cnActionRejection('切人动作不能同刻输入',row.id,'duplicate-timestamp',{
        ...facts,relatedActionIds:[switches.get(row.startMs)],
      });
      switches.set(row.startMs,row.id);
    }
    if(row.type==='skill'&&selected.length>1&&(skill?.inputType===201||skill?.inputType===203))
      throw cnActionRejection('队伍星携由切人自动派生，请使用切人动作',row.id,'invalid-draft',facts);
    const petSkill=isCnPlanningPetCommand(row,sourceSnapshotId)||
      row.type==='skill'&&getCnJointStrikeAction(row.actorCharacterId,sourceSnapshotId)?.skillId===row.skillId;
    if(petSkill&&!owners.has(actorId))throw cnActionRejection('该角色没有出战奇波',row.id,'pet-unavailable',{
      ...facts,sourceEvidence:'no-pet',
    });
  }
  for(const row of options.petCommands??[]){
    const facts={actorId:row.ownerActorId,timeMs:row.timeMs,sourceEvidence:'planning-pet-command'};
    if(!onGrid(row.timeMs))throw cnActionRejection('奇波指挥需位于观察窗内并按 20ms 对齐',row.id,'invalid-draft',facts);
    if(!owners.has(row.ownerActorId))throw cnActionRejection('该角色没有出战奇波',row.id,'pet-unavailable',{
      ...facts,sourceEvidence:'no-pet',
    });
  }
}

const editFailure=(response,performance=response.performance)=>({
  ...response,partial:false,policy:CN_EDIT_SETTLEMENT_POLICY,report:null,editOverlay:null,performance,
});

async function settleCnEditRequest(data,processRequest){
  const started=performance.now();
  const {policy:_policy,revision:_revision,...options}=data.options;
  const authored=options.actions.map((row,index)=>({id:row?.id,timeMs:row?.startMs,
    actorId:row?.actorCharacterId==null?null:`actor-${row.actorCharacterId}`,phase:row?.type==='switch'?0:1,index}));
  for(const row of options.petCommands??[])authored.push({id:row?.id,timeMs:row?.timeMs,actorId:row?.ownerActorId,
    phase:2,index:authored.length});
  const authoredIds=new Set(authored.map(row=>row.id));
  if(authored.some(row=>typeof row.id!=='string'||!row.id)||authoredIds.size!==authored.length){
    return editFailure({id:data.id,ok:false,error:'编辑结算需要唯一的原始动作标识',performance:{totalMs:performance.now()-started}});
  }
  const time=row=>Number.isFinite(row.timeMs)?row.timeMs:Infinity;
  const remaining=authored.sort((a,b)=>(time(a)===time(b)?0:time(a)-time(b))||a.phase-b.phase||a.index-b.index);
  const diagnostics=[];
  let attempts=0,verifiedPrefix=0;
  const maxAttempts=1+remaining.length*(remaining.length+3)/2;
  const run=async(inputs,replay)=>{
    if(++attempts>maxAttempts)throw new Error('编辑结算未能在有限输入集合内收敛');
    const ids=new Set(inputs.map(row=>row.id));
    const nextOptions={...options,actions:options.actions.filter(row=>ids.has(row.id))};
    if(replay)delete nextOptions.handoffQueries;
    if(options.petCommands?.length){
      const commands=options.petCommands.filter(row=>ids.has(row.id));
      if(commands.length)nextOptions.petCommands=commands;
      else delete nextOptions.petCommands;
    }
    if(options.normalChainAuto&&!ids.has(options.normalChainAuto.seedActionId))delete nextOptions.normalChainAuto;
    return processRequest({...data,options:nextOptions},{replay,allowIdle:inputs.length===0});
  };
  const performanceFor=response=>({...response.performance,totalMs:performance.now()-started,settlementAttempts:attempts});
  let inspected=remaining,response=await run(remaining,false);
  while(!response.ok){
    const rejection=response.rejection;
    const rootId=!authoredIds.has(rejection?.rootActionId)&&options.normalChainAuto?.ids?.includes(rejection?.rootActionId)
      ?options.normalChainAuto.seedActionId:rejection?.rootActionId;
    const index=inspected.findIndex(row=>row.id===rootId);
    if(index<verifiedPrefix){
      const {rejection:_internal,...failure}=response;
      return editFailure(failure,performanceFor(response));
    }
    if(index>verifiedPrefix){
      // Compilation can reject a later row before runtime evaluates an
      // earlier SP cost. Check that prefix before removing the later row.
      const prefix=remaining.slice(0,index);
      const proof=await run(prefix,true);
      if(!proof.ok){inspected=prefix;response=proof;continue;}
      verifiedPrefix=index;
    }
    diagnostics.push(projectCnEditDiagnostic({rejection,error:response.error,input:remaining[index]}));
    remaining.splice(index,1);
    inspected=remaining;
    response=await run(remaining,true);
  }
  const performanceResult=performanceFor(response);
  if(!diagnostics.length)return {...response,partial:false,policy:CN_EDIT_SETTLEMENT_POLICY,editOverlay:null,performance:performanceResult};
  const {actions:_actions,petCommands:_commands,normalChainAuto:_auto,handoffQueries:_queries,...context}=options;
  const editOverlay=projectCnEditOverlay({report:response.report,revision:data.revision??data.options.revision,
    contextHash:stableHash(stableSerialize({options:context,bossScope:data.bossScope===true})),
    acceptedIds:remaining.map(row=>row.id),diagnostics});
  return {id:data.id,ok:true,partial:true,policy:CN_EDIT_SETTLEMENT_POLICY,report:null,
    error:`${diagnostics[0].title} · ${diagnostics[0].detail}`,editOverlay,performance:performanceResult};
}

// This worker owns the source template, adapter, canonical core and full report.
// Only the small semantic draft crosses the UI thread on ordinary edits.
export function createCnPlanningWorkerRuntime({loadTemplate=defaultTemplate,loadLoadout=defaultLoadout,loadCharacterSource=defaultCharacterSource,loadPetSource=defaultPetSource}={}){
  let templatePromise=null,teamPreview=null;
  const lastByPolicy=new Map();
  const characterCoreByPolicy=new Map();
  const characterPrefixCaches=new WeakMap();
  const teamStaticContexts=new Map();
  const handoffVerificationCache=new Map();
  const loadoutBySource=new Map();
  const coreForSource=(source,gameData,policy='strict')=>{
    if(!Object.isFrozen(source.bundle)||!Object.isFrozen(source.objects))return createCanonicalHeadlessCombatCore({gameData});
    const hasLoadoutDefinitions=Boolean(gameData.nativeLoadoutCatalog),hasCultivationDefinitions=Boolean(gameData.nativeCultivationCatalog);
    const previous=characterCoreByPolicy.get(policy);
    if(previous?.source===source&&previous.hasLoadoutDefinitions===hasLoadoutDefinitions&&
        previous.hasCultivationDefinitions===hasCultivationDefinitions)return previous.core;
    const core=createCanonicalHeadlessCombatCore({gameData});
    characterCoreByPolicy.set(policy,{source,hasLoadoutDefinitions,hasCultivationDefinitions,core});
    characterPrefixCaches.set(core,new Map());
    return core;
  };
  const coreForTeamPreview=input=>{
    const {gameData,cnCombatContract}=input,skills=cnCombatContract.teamInputs;
    const core=teamPreview&&teamPreview.count+1===skills.length&&
      (teamPreview.gameData===gameData||sameCnTeamPreviewGameData(teamPreview.gameData,gameData))?
      teamPreview.core:createCanonicalHeadlessCombatCore({gameData});
    teamPreview={count:skills.length,gameData,core};
    return core;
  };
  const processRequest=async (data,edit=null)=>{
    const started=performance.now(),sample={cacheHit:false};
    const policy=edit?CN_EDIT_SETTLEMENT_POLICY:'strict';
    const resultMode=['cn-planning','cn-character-source'].includes(data.kind)&&
      ['timeline','normal-chain','verify-handoff','edit-fast'].includes(data.resultMode)?data.resultMode:'full';
    const editFast=resultMode==='edit-fast';
    const skipCanonicalHashes=!data.options?.recoveredAbyssCasts&&data.verifyCanonicalHashes!==true&&
      data.options?.verifyCanonicalHashes!==true&&
      (Boolean(edit)||editFast||data.skipCanonicalHashes===true||data.options?.skipCanonicalHashes===true);
    const includeNonCriticalReference=!editFast||data.includeNonCriticalReference===true||
      data.options?.includeNonCriticalReference===true;
    const cacheScope=JSON.stringify([policy,editFast?'edit-fast':'regular',skipCanonicalHashes,includeNonCriticalReference]);
    const last=edit?.replay?null:lastByPolicy.get(cacheScope);
    const remember=(key,report,resultMode)=>{if(!edit?.replay)lastByPolicy.set(cacheScope,{key,report,resultMode});};
    const allowIdle=edit?.allowIdle===true;
    let checkingAuthoredInputs=true;
    try{
      if(data.kind==='cn-planning'&&data.options){
        const options=normalizeCnPlanningResourceBaselines(data.options);
        if(options!==data.options)data={...data,options};
      }
      let input,inputSource=null,staticPlan=null,runHeroActions=null,runCommands=null,runScheduledCommands=null,runPetReference=null,replayCandidateOptions=null;
      let key=null;
      const handoffQueries=!editFast&&data.kind==='cn-planning'&&Array.isArray(data.options?.handoffQueries)&&data.options.handoffQueries.length
        ?data.options.handoffQueries:undefined;
      const handoffObservationMs=handoffQueries?(data.options.observationMs??CN_DEFAULT_SOURCE_OBSERVATION_MS):undefined;
      let handoffRequestIdentity,handoffKeyInput;
      if(handoffQueries&&loadCharacterSource===defaultCharacterSource&&loadPetSource===defaultPetSource&&loadLoadout===defaultLoadout){
        const {handoffQueries:_queries,observationMs:_window,...authored}=data.options;
        handoffRequestIdentity={authored,bossScope:data.bossScope===true};
      }
      const needsHandoffKeyInput=effective=>handoffQueries&&resultMode==='timeline'&&!handoffRequestIdentity&&
        effective.observationMs!==handoffObservationMs;
      if(data.kind==='cn-character-source'&&['normal-chain','verify-handoff'].includes(resultMode))
        throw new Error(resultMode==='normal-chain'?'通用角色连段尚需来源窗口接续绑定':'衔接验证需要规划配置参数');
      if(data.kind==='cn-planning'){
        const sourceSnapshotId=data.options.planning?.source?.sourceSnapshotId;
        const legacySceneReference=data.options.planning?.source?.mechanicsBuild==='2160028';
        if(resultMode==='verify-handoff'&&(!Array.isArray(data.options?.handoffQueries)||!data.options.handoffQueries.length))
          throw new Error('衔接验证需要至少一条 handoffQueries');
        if(Array.isArray(data.options.observedDamageContacts)){
          if(data.bossScope!==true||sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID||resultMode!=='full')
            throw new Error('实战逐击复算需要公测战报和完整结果模式');
          const {createCnObservedAbyssDamageInput,projectCnObservedAbyssDamageAudit}=await import('../../domain/cnObservedAbyssDamage');
          const sources=await Promise.all(data.options.teamSlots.map(slot=>loadCharacterSource(slot.characterId,sourceSnapshotId)));
          const petIds=[...new Set((data.options.recoveredAbyssCasts?.companions??[])
            .map(pet=>pet?.petId).filter(id=>Number.isSafeInteger(id)&&id>0))];
          const petSources=(await Promise.all(petIds.map(id=>Promise.resolve().then(()=>loadPetSource(id,sourceSnapshotId)).catch(()=>null)))).filter(Boolean);
          const input=createCnObservedAbyssDamageInput(data.options,sources,petSources);
          const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
          const result=core.simulateForCnReport({project:input.project,cnCombatContract:input.cnCombatContract});
          return {id:data.id,ok:true,performance:{...result.performance,totalMs:performance.now()-started},
            report:{targetEnemyPreset:input.project.metadata.targetEnemyPreset, identity:result.trace.cnCombat.identity,
              recordedDamageAudit:projectCnObservedAbyssDamageAudit({result,options:data.options,pending:input.pending})}};
        }
        key=JSON.stringify({options:data.options,bossScope:data.bossScope});
        if(last?.key===key&&(resultMode==='timeline'&&!handoffQueries
          ?Array.isArray(last.report.displayFacts)&&last.resultMode!=='normal-chain':last.resultMode===resultMode))
          return {id:data.id,ok:true,...(resultMode==='verify-handoff'?{resultMode}:{}),report:{...last.report,inputPath:data.fileName},performance:{cacheHit:true,totalMs:performance.now()-started}};
        const hasLoadout=data.options.baseline?.nativeLoadout||Object.values(data.options.baselinesByCharacter??{}).some(baseline=>baseline.nativeLoadout);
        if(hasLoadout&&!loadoutBySource.has(sourceSnapshotId))loadoutBySource.set(sourceSnapshotId,
          Promise.resolve().then(()=>loadLoadout(sourceSnapshotId)).catch(error=>{loadoutBySource.delete(sourceSnapshotId);throw error;}));
        const loaded=hasLoadout?await loadoutBySource.get(sourceSnapshotId):null;
        const {petCommands=[],targetAvailableAtMs,projectTransport}=data.options;
        const savedDeployments=data.bossScope&&projectTransport?.cnPlanningPetByCharacter
          ?collectCnPetDeployments(data.options.teamSlots,projectTransport.cnPlanningPetByCharacter):[];
        const petDeployments=data.options.petDeployments??(savedDeployments.length?savedDeployments:undefined);
        if(targetAvailableAtMs!=null&&(typeof targetAvailableAtMs!=='number'||!Number.isFinite(targetAvailableAtMs)||targetAvailableAtMs<0))
          throw new Error('目标可攻击出场时刻必须为非负有限数');
        if(edit)assertCnEditDraft(data.options,sourceSnapshotId,Array.isArray(petDeployments)?petDeployments:null);
        let petReference=null;
        let normalizedPetDeployments=petDeployments;
        if(petDeployments!=null||data.options.petCommands!=null){
          if(data.bossScope!==true||!Array.isArray(petDeployments)||!petDeployments.length||!Array.isArray(petCommands))
            throw new Error('奇波指挥只接受当前固定 Boss 出战声明');
          normalizedPetDeployments=petDeployments.map(row=>{
            if(row?.capturedModuleSkills==null)return row;
            if(!Array.isArray(row.capturedModuleSkills))throw new Error('奇波附属模块技能声明格式无效');
            return {
              ...row,
              capturedModuleSkills:row.capturedModuleSkills.map(entry=>{
                if(!entry||!Number.isSafeInteger(entry.moduleType)||!Number.isSafeInteger(entry.subModuleId??0)||
                    !Number.isSafeInteger(entry.skillId)||entry.skillId<=0||!Number.isSafeInteger(entry.skillLv)||entry.skillLv<=0)
                  throw new Error('奇波附属模块技能声明缺少有效的静态配置字段');
                return {moduleType:entry.moduleType,subModuleId:entry.subModuleId??0,skillId:entry.skillId,skillLv:entry.skillLv};
              }),
            };
          });
          petReference={deployments:normalizedPetDeployments,commands:petCommands,
            cnPetCodex:data.options.cnPetCodex??projectTransport?.cnPetCodex,
            sources:await Promise.all([...new Set(normalizedPetDeployments.map(row=>row.petId))].map(id=>loadPetSource(id,sourceSnapshotId)))};
        }
        const loadoutCatalog=data.bossScope===true?withCnBossLoadoutReference(loaded,petReference?.deployments.length??0):loaded;
        const petCatalogue=petReference?.sources.filter(source=>source.sourceSnapshotId===sourceSnapshotId).map(source=>source.pet);
        const createPlanningInput=(options,buildInput)=>{
          if(normalizedPetDeployments)options={...options,petDeployments:normalizedPetDeployments};
          if(targetAvailableAtMs!=null)options={...options,targetAvailableAtMs};
          if(options.baseline?.capturedOpeningPanel!=null){
            options={...options,baseline:{...options.baseline,capturedOpeningPanel:sanitizeCnCapturedOpeningPanel(options.baseline.capturedOpeningPanel)}};
          }
          if(options.baselinesByCharacter){
            const sanitized={};
            for(const [charId,row] of Object.entries(options.baselinesByCharacter)){
              sanitized[charId]=row?.capturedOpeningPanel!=null
                ?{...row,capturedOpeningPanel:sanitizeCnCapturedOpeningPanel(row.capturedOpeningPanel)}:row;
            }
            options={...options,baselinesByCharacter:sanitized};
          }
          if(!data.bossScope)return buildInput(options);
          if(petCatalogue)options={...options,petCatalogue};
          const activePetRef=petReference&&options.petCommands!=null?{...petReference,commands:options.petCommands}:petReference;
          if(!activePetRef||!isCnBossPlanningSnapshot(sourceSnapshotId))
            return applyCnBossReleaseScope(buildInput(options),activePetRef,{allowIdle});

          const commands=[],heroActions=[];
          for(const action of options.actions){
            if(isCnPlanningPetCommand(action,sourceSnapshotId))
              commands.push({id:action.id,ownerActorId:`actor-${action.actorCharacterId}`,timeMs:action.startMs});
            else heroActions.push(action);
          }
          if(!commands.length)return applyCnBossReleaseScope(buildInput(options),activePetRef,{allowIdle});
          const issues=validateCnPlanningActions(options.planning,options.actions,options.teamSlots);
          if(issues.length)throw new Error(issues.join('；'));
          const scheduledCommands=[...activePetRef.commands,...commands];
          const input=buildInput({...options,actions:heroActions,petCommands:scheduledCommands});
          return applyCnBossReleaseScope(input,{...activePetRef,commands:scheduledCommands});
        };
        const characterId=Number(data.options.teamSlots?.find(slot=>slot.characterId!=null)?.characterId);
        if(data.options.teamSlots?.filter(slot=>slot.characterId!=null).length>1){
          const needsXiaoyuScene=legacySceneReference&&(data.options.normalChain?.characterId===101010||data.options.actions.some(action=>action.actorCharacterId===101010&&action.skillId===10101001));
          if(needsXiaoyuScene)templatePromise??=Promise.resolve().then(loadTemplate).then(prepareDefinitions).catch(error=>{templatePromise=null;throw error;});
          const sceneReference=needsXiaoyuScene?(await templatePromise).cnCombatContract.automaticBulletBirths:null;
          const effectiveOptions=resultMode==='timeline'?genericPreviewOptions(data.options):data.options;
          const previewMode=resultMode==='timeline'||resultMode==='normal-chain';
          async function teamStaticContext(opts){
            const sanitizeBaseOptions=opts=>{
              let next=opts;
              if(normalizedPetDeployments)next={...next,petDeployments:normalizedPetDeployments};
              if(targetAvailableAtMs!=null)next={...next,targetAvailableAtMs};
              if(next.baseline?.capturedOpeningPanel!=null){
                next={...next,baseline:{...next.baseline,capturedOpeningPanel:sanitizeCnCapturedOpeningPanel(next.baseline.capturedOpeningPanel)}};
              }
              if(next.baselinesByCharacter){
                const sanitized={};
                for(const [charId,row] of Object.entries(next.baselinesByCharacter)){
                  sanitized[charId]=row?.capturedOpeningPanel!=null
                    ?{...row,capturedOpeningPanel:sanitizeCnCapturedOpeningPanel(row.capturedOpeningPanel)}:row;
                }
                next={...next,baselinesByCharacter:sanitized};
              }
              if(data.bossScope&&petCatalogue)next={...next,petCatalogue};
              return {...next,loadoutCatalog};
            };
            const staticKey=JSON.stringify({
              options:{...opts,actions:undefined,petCommands:undefined,normalChain:undefined,normalChainAuto:undefined,handoffQueries:undefined},
              bossScope:data.bossScope===true,
              policy,
              resultMode:previewMode?'timeline':'full',
              hasSceneRef:Boolean(sceneReference),
            });
            let ctx=teamStaticContexts.get(staticKey);
            if(!ctx){
              const sources=await Promise.all(data.options.teamSlots.filter(slot=>slot.characterId!=null).map(slot=>loadCharacterSource(Number(slot.characterId),sourceSnapshotId)));
              const baseOptions=sanitizeBaseOptions({...opts,actions:[],normalChain:undefined,normalChainAuto:undefined,handoffQueries:undefined});
              const base=snapshotRuntimeDefinition(prepareCnTeamPlanningBase(baseOptions,sources,loadoutCatalog,sceneReference));
              const compileProject=createCnStaticProjectCompiler(base.project,base.gameData);
              ctx={
                key:staticKey,sources,base,compileProject,
                baseOptions,sceneReference,
                core:previewMode?null:createCanonicalHeadlessCombatCore({gameData:base.gameData}),
                expandPrefixCache:new Map(),
                nonCrit:null,
              };
              teamStaticContexts.set(staticKey,ctx);
              if(teamStaticContexts.size>4)teamStaticContexts.delete(teamStaticContexts.keys().next().value);
            }else{
              teamStaticContexts.delete(staticKey);teamStaticContexts.set(staticKey,ctx);
              if(!previewMode&&!ctx.core)ctx.core=createCanonicalHeadlessCombatCore({gameData:ctx.base.gameData});
            }
            return ctx;
          }
          const buildTeamInput=(opts,ctx)=>{
              const commands=[],heroActions=[];
              if(data.bossScope&&petReference&&isCnBossPlanningSnapshot(sourceSnapshotId)){
                for(const action of opts.actions){
                  if(isCnPlanningPetCommand(action,sourceSnapshotId))
                    commands.push({id:action.id,ownerActorId:`actor-${action.actorCharacterId}`,timeMs:action.startMs});
                  else heroActions.push(action);
                }
              }else{
                heroActions.push(...opts.actions);
              }
              const skillInputs=heroActions.filter(action=>action.type==='skill');
              const issues=validateCnPlanningActions(opts.planning,skillInputs,opts.teamSlots);
              if(issues.length)throw new Error(issues.join('；'));
              if(commands.length){
                const fullIssues=validateCnPlanningActions(opts.planning,opts.actions,opts.teamSlots);
                if(fullIssues.length)throw new Error(fullIssues.join('；'));
              }
              const activePetRef=petReference&&opts.petCommands!=null?{...petReference,commands:opts.petCommands}:petReference;
              const scheduledCommands=commands.length?[...(activePetRef?.commands??[]),...commands]:activePetRef?.commands;
              const actionOptions={...ctx.baseOptions,actions:heroActions,normalChainAuto:opts.normalChainAuto,
                ...(scheduledCommands!=null?{petCommands:scheduledCommands}:{})};
              const planning=bindCnTeamPlanningActions(actionOptions,ctx.base,ctx.sources,ctx.compileProject);
              const bound=data.bossScope
                ?applyCnBossReleaseScope(planning,activePetRef?(commands.length?{...activePetRef,commands:scheduledCommands}:activePetRef):null)
                :planning;
              return {input:bound,heroActions,commands,scheduledCommands};
          };
          if(resultMode==='normal-chain'){
            const {normalChain,...options}=data.options;
            let extendedInputPreviews=0;const normalChainPreviews=[];
            const report=await planCnNormalChain({options,request:normalChain,sourceWindowChain:true,preview:async nextOptions=>{
              const preparing=performance.now(),effective=genericPreviewOptions(nextOptions);
              const ctx=await teamStaticContext(effective);
              const {input:next,scheduledCommands}=buildTeamInput(effective,ctx);
              const core=ctx.core??=createCanonicalHeadlessCombatCore({gameData:next.gameData});
              const prepareInputMs=performance.now()-preparing;
              const preview=core.previewTimeline({project:next.project,cnCombatContract:next.cnCombatContract},
                {batchTeamNormals:true,compileProject:(project,_gameData,compileOptions)=>ctx.compileProject(project,next.gameData,compileOptions),
                  trustedContract:true,expandPrefixCache:ctx.expandPrefixCache,expandPrefixCacheScope:scheduledCommands??[],
                  handoffQueries:effective.handoffQueries});
              normalChainPreviews.push({prepareInputMs,...preview.performance});
              if(preview.performance.extendedInputPrefix)extendedInputPreviews++;
              return preview.report;
            }});
            remember(key,report,resultMode);return {id:data.id,ok:true,report,performance:{totalMs:performance.now()-started,extendedInputPreviews,normalChainPreviews}};
          }
          if(!data.options.recoveredAbyssCasts){
            staticPlan=await teamStaticContext(effectiveOptions);
            const built=buildTeamInput(effectiveOptions,staticPlan);
            input=built.input;runHeroActions=built.heroActions;runCommands=built.commands;runScheduledCommands=built.scheduledCommands;runPetReference=petReference;
            if(needsHandoffKeyInput(effectiveOptions))handoffKeyInput=()=>createPlanningInput(data.options,
              opts=>createCnTeamPlanningInput(opts,staticPlan.sources,loadoutCatalog,sceneReference));
            if(resultMode==='verify-handoff')replayCandidateOptions=opts=>buildTeamInput(opts,staticPlan);
          }else{
            const sources=await Promise.all(data.options.teamSlots.filter(slot=>slot.characterId!=null).map(slot=>loadCharacterSource(Number(slot.characterId),sourceSnapshotId)));
            input=createPlanningInput(effectiveOptions,
              options=>createCnTeamPlanningInput(options,sources,loadoutCatalog,sceneReference));
            const {bindCnRecoveredAbyssCasts}=await import('../../domain/cnRecoveredAbyssCalculation');
            input=bindCnRecoveredAbyssCasts(input,data.options.recoveredAbyssCasts);
            input=prepareDefinitions(input);
            if(needsHandoffKeyInput(effectiveOptions))handoffKeyInput=()=>bindCnRecoveredAbyssCasts(
              createPlanningInput(data.options,opts=>createCnTeamPlanningInput(opts,sources,loadoutCatalog,sceneReference)),
              data.options.recoveredAbyssCasts);
          }
        }else if(characterId){
          const source=await loadCharacterSource(characterId,sourceSnapshotId);
          inputSource=source;
          const needsScene=legacySceneReference&&characterId===101010&&(resultMode==='normal-chain'||data.options.actions.some(action=>action.skillId===10101001));
          if(needsScene)templatePromise??=Promise.resolve().then(loadTemplate).then(prepareDefinitions).catch(error=>{templatePromise=null;throw error;});
          const sceneReference=needsScene?(await templatePromise).cnCombatContract.automaticBulletBirths:null;
          if(resultMode==='normal-chain'){
            const {normalChain,...options}=data.options;
            let previewCore=null,extendedInputPreviews=0;const normalChainPreviews=[];
            const report=await planCnNormalChain({options,request:normalChain,sourceWindowChain:characterId===101010,preview:nextOptions=>{
              const preparing=performance.now();
              const next=createPlanningInput(genericPreviewOptions(nextOptions),prepared=>createCnCharacterPlanningInput(prepared,source,loadoutCatalog,sceneReference));
              previewCore??=coreForSource(source,next.gameData);
              const prepareInputMs=performance.now()-preparing;
              const preview=previewCore.previewTimeline({project:next.project,cnCombatContract:next.cnCombatContract},{batchTeamNormals:true});
              normalChainPreviews.push({prepareInputMs,...preview.performance});
              if(preview.performance.extendedInputPrefix)extendedInputPreviews++;
              return preview.report;
            }});
            remember(key,report,resultMode);return {id:data.id,ok:true,report,performance:{totalMs:performance.now()-started,extendedInputPreviews,normalChainPreviews}};
          }
          const singleOptions=resultMode==='timeline'?genericPreviewOptions(data.options):data.options;
          input=createPlanningInput(singleOptions,
            options=>createCnCharacterPlanningInput(options,source,loadoutCatalog,sceneReference,{allowIdle}));
          if(needsHandoffKeyInput(singleOptions))handoffKeyInput=()=>createPlanningInput(data.options,
            options=>createCnCharacterPlanningInput(options,source,loadoutCatalog,sceneReference));
          if(resultMode==='verify-handoff')replayCandidateOptions=opts=>({
            input:createPlanningInput(opts,prepared=>createCnCharacterPlanningInput(prepared,source,loadoutCatalog,sceneReference)),
            scheduledCommands:opts.petCommands??petReference?.commands,
          });
        }else throw new Error('请选择当前客户端的有效角色');
      }else input=data.kind==='cn-character-source'?createCnCharacterSourceInput(data.source):data.input;
      sample.prepareInputMs=performance.now()-started;
      let time=performance.now();
      const core=inputSource?coreForSource(inputSource,input.gameData,policy):
        data.kind==='cn-planning'&&resultMode==='timeline'&&input.cnCombatContract.teamSwitches?
          coreForTeamPreview(input):(staticPlan?.core??createCanonicalHeadlessCombatCore({gameData:input.gameData}));
      if(resultMode==='timeline'){
        // Regular Workbench axes keep their explicitly chosen handoff horizon.
        const preferExtendedHandoffWindow=handoffObservationMs<WORKBENCH_TIMELINE_DURATION_OPTIONS_MS[0];
        const preview=core.previewTimeline({project:input.project,cnCombatContract:input.cnCombatContract},
          {batchTeamNormals:true,...(staticPlan?{compileProject:(project,_gameData,compileOptions)=>
            staticPlan.compileProject(project,input.gameData,compileOptions),trustedContract:true,
            expandPrefixCache:staticPlan.expandPrefixCache,expandPrefixCacheScope:runScheduledCommands??[]}:{}),
            ...(handoffQueries?{handoffQueries,handoffRequestIdentity,handoffObservationMs,handoffKeyInput,
              preferExtendedHandoffWindow}:{})});
        const report={...preview.report,inputPath:data.fileName};
        Object.assign(sample,preview.performance);
        if(handoffQueries)sample.handoffReplayCount=0;
        sample.totalMs=performance.now()-started;
        remember(key,report,resultMode);
        return {id:data.id,ok:true,report,performance:sample};
      }
      const captureCnTimelineReview=data.kind==='cn-planning'&&isCnBossPlanningSnapshot(data.options.planning?.source?.sourceSnapshotId);
      if(resultMode==='verify-handoff'){
        if(!replayCandidateOptions)throw new Error('当前规划配置不支持衔接验证');
        const execOptions={batchTeamNormals:true,...(staticPlan?{compileProject:staticPlan.compileProject,trustedContract:true,
          expandPrefixCache:staticPlan.expandPrefixCache,expandPrefixCacheScope:runScheduledCommands??[]}:{}),
          handoffRequestIdentity,simulationOptions:{captureCnTimelineReview:false}};
        const baseResult=core.replayCnHandoffInput({project:input.project,cnCombatContract:input.cnCombatContract},execOptions);
        const prefixKey=core.handoffPrefixKey(baseResult.compilation,execOptions);
        const {handoffQueries:_ignored,...cleanBaseOptions}=data.options;
        const {catalog}=resolveCnPlanningSource(data.options.planning);
        const authoredIds=new Set([...cleanBaseOptions.actions,...(cleanBaseOptions.petCommands??[])].map(row=>row.id));
        let candidateSeq=0;
        const replay=async(candidate,next)=>{
          let actionId;
          do {
            actionId=`verify-handoff-${++candidateSeq}-${candidate.inputAtMs}`;
          } while(authoredIds.has(actionId));
          try{
            let nextOptions;
            if(next.inputType==='pet'){
              nextOptions={...cleanBaseOptions,petCommands:[...(cleanBaseOptions.petCommands??[]),{id:actionId,ownerActorId:next.actorId,timeMs:candidate.inputAtMs}]};
            }else if(next.inputType==='switch'){
              const fromCharId=resolveActorCharacterId(next.actorId,cleanBaseOptions.teamSlots);
              const toCharId=resolveActorCharacterId(next.targetActorId,cleanBaseOptions.teamSlots);
              if(fromCharId==null||toCharId==null)return {rejected:true};
              nextOptions={...cleanBaseOptions,actions:[...cleanBaseOptions.actions,createCnPlanningSwitchDraft({catalog,id:actionId,
                actorCharacterId:fromCharId,targetCharacterId:toCharId,startMs:candidate.inputAtMs})]};
            }else{
              const charId=resolveActorCharacterId(next.actorId,cleanBaseOptions.teamSlots);
              if(charId==null)return {rejected:true};
              nextOptions={...cleanBaseOptions,actions:[...cleanBaseOptions.actions,createCnPlanningActionDraft({catalog,id:actionId,characterId:charId,
                skillId:next.skillId,startMs:candidate.inputAtMs,
                ...(next.inputType===1&&next.gesture==='tap'?{normalInputMode:'tap'}:{})})]};
            }
            const replayInput=()=>{
              const nextBuilt=replayCandidateOptions(nextOptions);
              const nextExecOptions={batchTeamNormals:true,...(staticPlan?{compileProject:staticPlan.compileProject,trustedContract:true}:{}),
                simulationOptions:{captureCnTimelineReview:false}};
              return {result:core.replayCnHandoffInput({project:nextBuilt.input.project,cnCombatContract:nextBuilt.input.cnCombatContract},nextExecOptions),actionId};
            };
            return withCnHandoffProbe(actionId,replayInput);
          }catch(error){
            if(isPlannerCandidateRejection(error))return {rejected:true};
            throw error;
          }
        };
        const handoffGuides=[];
        const lives=baseResult.simulation.cnActionProgramRuns?.mainSkillLifecycles??[];
        const contexts=projectCnHandoffSourceContexts(baseResult.compilation.scenario,lives);
        for(const query of handoffQueries){
          const life=lives.find(row=>row.actorId===query.actorId&&row.actionId===query.actionId);
          const original=cleanBaseOptions.actions.find(row=>row.id===query.actionId);
          const owner=catalog.characters.find(row=>row.characterId===original?.actorCharacterId);
          const originalAction=owner?.actions.find(row=>row.skillId===original.skillId);
          const derived=life&&originalAction&&(life.formIndex>0||life.controlId!==originalAction.skillId);
          if(derived&&query.next?.inputType!=='pet'){
            const staticGuide=buildCnStaticHandoffGuide({sourceSnapshotId:catalog.sourceSnapshotId,characterId:owner.characterId,skillId:life.skillId,
              actorId:life.actorId,actionId:life.actionId,startedAtMs:life.startedAtMs,next:query.next,
              actionKind:originalAction.actionKind,controlId:life.controlId,formIndex:life.formIndex,
              sourceContext:contexts.find(row=>row.actionId===life.actionId)});
            if(staticGuide?.status!=='verified'){
              const [guide]=projectCnHandoffGuides({result:baseResult,prefixKey,queries:[query]});
              if(guide){
                handoffGuides.push(guide.status==='blocked'?guide:{...guide,status:'candidate',
                  reason:'unverified-derived-handoff',reasons:[...new Set([...guide.reasons,'unverified-derived-handoff'])],
                  skipVerification:true});
                continue;
              }
            }
          }
          handoffGuides.push(await verifyCnHandoffGuide({result:baseResult,prefixKey,query,replay,cache:handoffVerificationCache}));
        }
        while(handoffVerificationCache.size>128)handoffVerificationCache.delete(handoffVerificationCache.keys().next().value);
        sample.handoffReplayCount=candidateSeq;
        sample.reportMs=performance.now()-time;sample.totalMs=performance.now()-started;
        const report={schemaVersion:1,kind:'cn-handoff-verification-report',inputPath:data.fileName,prefixKey,handoffGuides};
        remember(key,report,resultMode);
        return {id:data.id,ok:true,resultMode,report,performance:sample};
      }
      const expandPrefixCache=staticPlan?.expandPrefixCache??characterPrefixCaches.get(core);
      const result=core.simulateForCnReport({project:input.project,cnCombatContract:input.cnCombatContract},
        {batchTeamNormals:true,canonicalizeTrace:false,skipCanonicalHashes,
          collectTimelineDisplayFacts:!editFast&&data.kind==='cn-planning',
          ...(staticPlan?{compileProject:staticPlan.compileProject,trustedContract:true}:{}),
          ...(expandPrefixCache?{expandPrefixCache,expandPrefixCacheScope:runScheduledCommands??
            input.cnCombatContract?.nativePetCommands?.commands??[]}:{}),
          ...(handoffQueries?{handoffQueries,handoffRequestIdentity}:{}),simulationOptions:{captureCnTimelineReview}});
      Object.assign(sample,result.performance);time=performance.now();
      if(edit){
        const refused=result.simulation.cnActionProgramRuns?.nativePetCommands?.receipts?.find(row=>
          row.kind==='native-pet-command-receipt'&&row.admitted===false);
        if(refused)throw cnActionRejection(CN_PET_COMMAND_REJECTION_TEXT[refused.reason]??'奇波未接收指挥',
          refused.heroActionId??refused.id,'pet-unavailable',{actorId:refused.actorId,timeMs:refused.timeMs,
            available:refused.energy,required:refused.maxSp,sourceEvidence:refused.reason});
      }
      // The non-critical counterfactual and report projection cannot veto a
      // release that the authored axis already executed.
      checkingAuthoredInputs=false;
      let nonCriticalReference=null;
      const usesOrdinaryCrit=input.project.actors?.some(actor=>
        actor.loadoutCriticalPolicy==='native-random-sample'||actor.loadoutCriticalPolicy==='expected-critical-reference');
      if(includeNonCriticalReference&&usesOrdinaryCrit){
        let nonCritInput=null,nonCritCompileProject=null;
        if(staticPlan){
          if(!staticPlan.nonCrit){
            const stripCrit=b=>b?Object.fromEntries(Object.entries({...b,ordinaryCritical:0}).filter(([k])=>k!=='ordinaryCriticalSeed')):b;
            const nonCritOpts={
              ...staticPlan.baseOptions,
              baseline:stripCrit(staticPlan.baseOptions.baseline),
              ...(staticPlan.baseOptions.baselinesByCharacter?{
                baselinesByCharacter:Object.fromEntries(Object.entries(staticPlan.baseOptions.baselinesByCharacter).map(([id,b])=>[id,stripCrit(b)])),
              }:{}),
            };
            const base=snapshotRuntimeDefinition(prepareCnTeamPlanningBase(nonCritOpts,staticPlan.sources,staticPlan.baseOptions.loadoutCatalog,staticPlan.sceneReference));
            staticPlan.nonCrit={base,baseOptions:nonCritOpts,compileProject:createCnStaticProjectCompiler(base.project,base.gameData),
              core:createCanonicalHeadlessCombatCore({gameData:base.gameData}),expandPrefixCache:new Map()};
          }
          const planned=bindCnTeamPlanningActions(
            {...staticPlan.nonCrit.baseOptions,actions:runHeroActions,...(runCommands?.length?{petCommands:runScheduledCommands}:{})},
            staticPlan.nonCrit.base,staticPlan.sources,staticPlan.nonCrit.compileProject);
          const scoped=data.bossScope
            ?applyCnBossReleaseScope(planned,runPetReference?(runCommands?.length?{...runPetReference,commands:runScheduledCommands}:runPetReference):null)
            :planned;
          if(scoped.project.actors.every(actor=>actor.loadoutCriticalPolicy==='non-critical-reference'&&actor.ordinaryCriticalSeed===undefined)){
            nonCritInput=scoped;nonCritCompileProject=staticPlan.nonCrit.compileProject;
          }
        }
        const nonCritProject=nonCritInput?.project??{
          ...input.project,
          actors:input.project.actors.map(actor=>{
            if(actor.loadoutCriticalPolicy!=='native-random-sample'&&actor.loadoutCriticalPolicy!=='expected-critical-reference')return actor;
            const copy={...actor,loadoutCriticalPolicy:'non-critical-reference'};
            delete copy.ordinaryCriticalSeed;
            return copy;
          }),
        };
        const nonCritCore=nonCritInput?staticPlan.nonCrit.core:core;
        const nonCritResult=nonCritCore.simulateForCnReport({project:nonCritProject,cnCombatContract:nonCritInput?.cnCombatContract??input.cnCombatContract},
          {batchTeamNormals:true,skipFingerprints:true,canonicalizeTrace:false,...(nonCritCompileProject?{compileProject:nonCritCompileProject,trustedContract:true,
            expandPrefixCache:staticPlan.nonCrit.expandPrefixCache,expandPrefixCacheScope:runScheduledCommands??[]}:{}),simulationOptions:{captureCnTimelineReview:false}});
        nonCriticalReference=projectCnNonCriticalReference(nonCritResult);
      }
      const criticalConfiguration=editFast?undefined:resolveCnWorkerCriticalConfiguration(input,data);
      const requestedWindowMs=data.kind==='cn-planning'?data.options.baseline?.requestedClockWindowMs:undefined;
      const report=createCnResultReport(result,data.fileName,{editFast,includeNonCriticalReference,nonCriticalReference,
        criticalConfiguration,requestedWindowMs,teamSlots:data.options?.teamSlots});
      if(!editFast&&data.kind==='cn-planning')report.normalContinuations=projectCnNormalContinuations({
        scenario:result.compilation.scenario,contract:result.compilation.input.cnCombatContract,simulation:result.simulation,
      });
      if(input.project.metadata?.recoveredAbyssCalculation)
        report.recoveredAbyssCalculation=input.project.metadata.recoveredAbyssCalculation;
      if(!editFast&&captureCnTimelineReview)report.timelineReview=projectCnTimelineReview(result,report);
      if(!editFast&&Array.isArray(report.deltas)&&!Array.isArray(report.displayFacts)&&key&&last?.key===key&&Array.isArray(last.report.displayFacts)){
        const display=last.report;
        report.displayFacts=display.displayFacts;
        report.actionCompletions=projectCnFullReportActionCompletions(report);
      }
      sample.reportMs=performance.now()-time;sample.totalMs=performance.now()-started;
      if(key)remember(key,report,resultMode);
      return {id:data.id,ok:true,report,performance:sample};
    }catch(error){return {id:data.id,ok:false,error:error.message??String(error),
      ...(edit&&checkingAuthoredInputs&&error.cnActionRejection?{rejection:error.cnActionRejection}:{}),
      performance:{...sample,totalMs:performance.now()-started}};}
  };
  return async data=>{
    const editing=(data.policy??data.options?.policy)===CN_EDIT_SETTLEMENT_POLICY&&
      data.kind==='cn-planning'&&['full','edit-fast'].includes(data.resultMode??'full')&&
      !data.options?.recoveredAbyssCasts&&!Array.isArray(data.options?.observedDamageContacts);
    let response;
    try{response=editing?await settleCnEditRequest(data,processRequest):await processRequest(data);}
    catch(error){response=editFailure({id:data.id,ok:false,error:error.message??String(error),performance:{cacheHit:false}});}
    return data.requestKey===undefined?response:{...response,requestKey:data.requestKey};
  };
}
