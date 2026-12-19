// Assemble source bindings for the existing canonical core. No character
// timing, multipliers or successor order is inferred from numeric skill IDs.
import {resolveCnSkillConfiguration} from '../simulation/mechanics/cnSkillLevels';
import {cnActionRejection} from './cnActionRejection';
import {createCnNormalTapBinding} from './actionInputSemantics';
import {CN_MARK_ELEMENT_NAMES} from './cnCommonMarks';
import {createCnBulletReferenceBinding} from '../simulation/mechanics/cnBulletReferenceBinding';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../simulation/compiler/cnSourceSnapshot';
import weakBreakReference from '../data/cnWeakBreakReference.json';
import livePetActions from '../data/generated/cn35102511HeroPetCommandActions.json';
import {getCnJointStrikeTargetSource} from '../data/cnPlanningSourceData';
import {getCnPetCommandAction,getCnJointStrikeAction,withCnPetActions} from './cnPetPlanning';
export function createCnReferenceTargetShields(value=0){
  if(!Number.isSafeInteger(value)||value<0)throw new Error('目标参考护盾需为非负整数');
  return value===0?[]:[{id:'cn-reference-target-value-shield',kind:'value',remaining:value,damageTypes:[9],elementTypes:[10],
    sourceIdentity:{asset:'reference/cn-target-value-shield.asset',localId:'0'}}];
}
export function createCnWeakBreakReference(sourceSnapshotId,reference=weakBreakReference,jointStrikeEnemyId=null){
  const source=getCnJointStrikeTargetSource(sourceSnapshotId);
  const target=source?.targets.find(row=>row.enemyId===jointStrikeEnemyId);
  if(jointStrikeEnemyId!=null&&!target)throw new Error('当前客户端缺少所选目标的合击点来源');
  return {policy:'source-template-weak-break-reference',sourceSnapshotId,parameterSourceSnapshotId:reference.sourceSnapshotId,
    stepMs:20,localControl:true,grounded:true,rage:false,isCanBreak:true,
    properties:reference.properties.map(row=>({...row})),templateIds:[...reference.templateIds],
    ...(reference.weakPointElement?{weakPointElement:reference.weakPointElement}:{}),
    ...(target?{jointStrikeTarget:{...target,sourceSnapshotId,pointWindowMs:source.pointWindowMs}}:{}),
    parameterSource:reference.kind,hostOrderObserved:false};
}
export const CN_DEFAULT_SOURCE_OBSERVATION_MS=39000;
function normalizeCnContactAdmission(contactAdmission){
  if(contactAdmission==null)return {scenePolicy:'stationary-single-target-assumed-hit',enemyContactGeometry:undefined,resolveEnemyContact:undefined,
    metadata:{policy:'stationary-single-target-assumed-hit',mode:'fixed-reference-assumed-hit',enemyId:'target',
      geometryProvided:false,evidenceGap:'contact-geometry-missing',v2Policy:'stationary-single-target-assumed-hit'}};
  if(typeof contactAdmission!=='object'||Array.isArray(contactAdmission))
    throw new Error('接触准入配置需为显式对象');
  const {scenePolicy,enemyContactGeometry,resolveEnemyContact}=contactAdmission;
  if(scenePolicy!=null&&!['stationary-single-target-assumed-hit','source-keyframe-contact-admission'].includes(scenePolicy))
    throw new Error(`不支持的接触准入场景策略：${String(scenePolicy)}`);
  if(enemyContactGeometry!=null&&typeof enemyContactGeometry!=='object'&&typeof enemyContactGeometry!=='function')
    throw new Error('接触准入敌方几何证据需为对象或采样函数');
  if(resolveEnemyContact!=null&&typeof resolveEnemyContact!=='function')
    throw new Error('接触准入判定回调需为函数');
  const geometryProvided=enemyContactGeometry!=null||typeof resolveEnemyContact==='function';
  const resolvedPolicy=scenePolicy??(geometryProvided?'source-keyframe-contact-admission':'stationary-single-target-assumed-hit');
  return {
    scenePolicy:resolvedPolicy,enemyContactGeometry,resolveEnemyContact,
    metadata:{
      policy:resolvedPolicy,
      mode:geometryProvided?'single-target-geometry-bound':resolvedPolicy==='source-keyframe-contact-admission'?'strict-geometry-pending':'fixed-reference-assumed-hit',
      enemyId:'target',
      geometryProvided,
      ...(geometryProvided?{}:{evidenceGap:'contact-geometry-missing'}),
      v2Policy:'stationary-single-target-assumed-hit',
    },
  };
}
export function createCnCharacterSourceInput({bundle,programs,objects,formulas,roster,actions,bulletGraph,sourceTables,summonSource,gradeSource,runtimeElementDependencies,
  baseline={attack:1000,actorDefense:1000,targetDefense:0,breakValue:375,characterLevel:50,initialEnergy:100,skillLevel:1},
  contactAdmission=null,
  observationMs=CN_DEFAULT_SOURCE_OBSERVATION_MS,petCommandEnabled=false,allowIdle=false}={}){
  const resolvedContactAdmission=normalizeCnContactAdmission(contactAdmission??baseline?.contactAdmission??null);
  const catalogHero=roster?.characters?.find(character=>character.characterId===bundle?.hero?.id);
  const live=isCnLive35102511Build(bundle?.build);
  const livePetSource=live&&roster?.sourceSnapshotId===livePetActions.sourceSnapshotId&&catalogHero&&petCommandEnabled;
  const petCommand=petCommandEnabled&&(livePetSource?livePetActions.actions.find(row=>row.characterId===catalogHero.characterId):
    getCnPetCommandAction(catalogHero?.characterId,roster?.sourceSnapshotId));
  const jointStrike=petCommandEnabled&&(livePetSource?livePetActions.jointStrikeActions.find(row=>row.characterId===catalogHero.characterId):
    getCnJointStrikeAction(catalogHero?.characterId,roster?.sourceSnapshotId));
  const hero=livePetSource?{...catalogHero,actions:[...catalogHero.actions,...[petCommand,jointStrike]
    .filter(action=>action&&!catalogHero.actions.some(row=>row.skillId===action.skillId))]}:
    petCommandEnabled?withCnPetActions(catalogHero,roster?.sourceSnapshotId):catalogHero;
  const targetShields=createCnReferenceTargetShields(baseline.targetShieldValue??0);
  if(!hero||bundle.sourceSnapshotId!==roster.sourceSnapshotId||programs.sourceSnapshotId!==roster.sourceSnapshotId||
      bundle.build!==roster.mechanicsBuild||programs.ownerKey!==bundle.ownerKey||hero.secondPassive?.policy!=='uniformly-unwired')
    throw new Error('角色程序、当前来源或第二被动策略不匹配');
  if(!Number.isSafeInteger(observationMs)||observationMs<=0||observationMs%20!==0)
    throw new Error('当前固定Boss观察窗口需为正整数并20ms对齐');
  const breakReference=createCnWeakBreakReference(roster.sourceSnapshotId,sourceTables?.weakBreakReference,baseline.targetJointStrikeEnemyId);
  const sharedMarkClock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:roster.sourceSnapshotId};
  if(bulletGraph&&(bulletGraph.ownerKey!==bundle.ownerKey||bulletGraph.build!==bundle.build||
      bulletGraph.sourceSnapshotId!==roster.sourceSnapshotId||!Array.isArray(bulletGraph.bullets)||bulletGraph.issues?.length))
    throw new Error('弹体来源与角色不匹配或仍有闭包缺口');
  const actorId=`actor-${hero.characterId}`,level=baseline.skillLevel??1;
  // Live 35102511 always activates every hero's first passive (P1); P2 remains uniformly-unwired.
  // Historical 3217420 / 2451868 snapshots keep explicit baseline.firstPassiveStartup gating.
  const firstPassiveEnabled=baseline.firstPassiveStartup===1||live;
  if((baseline.grade??0)>0&&gradeSource){
    if(gradeSource.ownerKey!==bundle.ownerKey||gradeSource.sourceSnapshotId!==roster.sourceSnapshotId||gradeSource.build!==bundle.build||gradeSource.issues?.length)
      throw new Error('定弦初始化来源与当前角色不一致或仍有缺项');
    const keys=new Set(objects.map(object=>object.key??`${object.source.assetPath}|${object.source.localId}`));
    objects=[...objects,...gradeSource.objects.filter(object=>!keys.has(object.key))];
    const ids=new Set(formulas.map(formula=>formula.id));
    formulas=[...formulas,...gradeSource.formulas.filter(formula=>!ids.has(formula.id))];
  }
  const sourcePlayer=objects.some(object=>object.source.type==='ConfigTAccumulatedConsumeElementParams'||
    object.source.type==='ConfigTStackElementParams'&&object.data.fields.types?.some(tag=>[1000,1001].includes(tag))||
    object.source.type==='ConfigTShieldElementParams'&&object.data.fields.teamShield===true||
    object.source.type==='ConfigTSpElementParams'&&object.data.fields.recoverType?.rawValue===3&&object.data.fields.stopSharing===false)||
     programs.programs.some(program=>program.instructions.some(instruction=>instruction.opcode==='inject-own'&&
       [3,16].includes(instruction.fields.directInjectTargetType?.rawValue)&&instruction.fields.useSelfSource===false))?{
    policy:'single-observed-controlled-player-no-incoming-reference',id:`cn-source-player:${actorId}`,actorId,initialElementState:'declared-empty'}:undefined;
  const passiveStartup=firstPassiveEnabled?createCnFirstPassiveBinding({bundle,roster,sourceTables,actorId}):undefined;
  const nativeFormulas=formulas.map(formula=>formula.nativeProgram?{...formula.nativeProgram,build:bundle.build}:formula);
  const minimumCooldownRows=sourceTables?.cooldown_game?.filter(row=>row.title==='SKILL_MIN_CD_PER');
  const minimumCooldownBasisPoints=minimumCooldownRows?.length===1?Number(minimumCooldownRows[0].value.split('|')[0]):null;
  const commonCounts=Object.fromEntries(CN_MARK_ELEMENT_NAMES.filter(name=>!['none','wind'].includes(name)).map(name=>[name,0]));
  // Resistance rows leave elementType at zero. The native damage environment
  // selects the registered property by its base (51 / 61) plus element type.
  const elementPropertyIds=Object.fromEntries((sourceTables?.battle_info??[]).filter(row=>row.attrVal>=51&&row.attrVal<=70)
    .map(row=>[`${row.attrVal<=60?'element-up':'element-down'}:${CN_MARK_ELEMENT_NAMES[row.attrVal-(row.attrVal<=60?51:61)]}`,row.attrVal]));
  if(summonSource&&(summonSource.ownerKey!==bundle.ownerKey||summonSource.sourceSnapshotId!==roster.sourceSnapshotId))
    throw new Error('召唤物技能与角色来源不匹配');
  const runtimeBundle=summonSource?{...bundle,skills:[...bundle.skills,...summonSource.skills],controls:[...bundle.controls,...summonSource.controls]}:bundle;
  const combinedTargetObjects=summonSource?[...objects,...summonSource.objects.filter(o=>!objects.some(known=>known.key===o.key))]:objects;
  const targetObjects=[...combinedTargetObjects,...(breakReference.weakPointElement?.objects??[]).filter(o=>!combinedTargetObjects.some(known=>known.key===o.key))];
  const summonBullets=summonSource?.bulletGraph;
  const hostBulletGraph=bulletGraph&&live&&summonBullets?.build===bundle.build&&
      summonBullets.sourceSnapshotId===roster.sourceSnapshotId&&summonBullets.issues?.length===0?
    {...bulletGraph,bullets:[...bulletGraph.bullets,
      ...summonBullets.bullets.filter(bullet=>!bulletGraph.bullets.some(known=>known.bulletId===bullet.bulletId))]}:bulletGraph;
  const owned=Object.fromEntries(hero.skillSystem.slice(0,4).map(skillId=>[skillId,baseline.skillBaseLevels?.[skillId]??level]));
  if(petCommand)owned[petCommand.skillId]=1;
  if(jointStrike)owned[jointStrike.skillId]=1;
  if(firstPassiveEnabled)owned[hero.skillSystem[4]]=1;
  const gradeReplacements=gradeSource?.stages?.find(stage=>stage.grade===(baseline.grade??0))?.skillReplacements??[];
  const gradeTargets=new Set(gradeReplacements.map(pair=>pair.targetSkillId));
  for(const pair of gradeReplacements){
    const target=bundle.skills.find(skill=>skill.skillId===pair.targetSkillId);
    if(!target||target.levelResolution?.parentSkillId!==pair.sourceSkillId||!Number.isSafeInteger(owned[pair.sourceSkillId]))
      throw new Error('定弦替换缺少明确的原技能等级继承来源');
  }
  const active=new Set(hero.actions.map(action=>action.skillId));
  // Availability for skill-index effects differs from public input admission:
  // source-declared backup skills may be switched by a buff without becoming
  // draggable inputs. Cultivation-only skills do not become available here.
  const available=new Set([...active,...(hero.deferredInputs??[]).map(input=>input.skillId)]);
  for(const token of String(bundle.hero.backupSkillList??'').split('|').filter(Boolean)){
    if(!/^[1-9]\d*$/.test(token))throw new Error('角色备用技能定义无法解析');
    available.add(Number(token));
  }
  if(firstPassiveEnabled)available.add(hero.skillSystem[4]);
  available.delete(hero.secondPassive.skillId);
  // Native LoadSkill returns null when no selected control can be loaded
  // (1ca6fcf..1ca6fd1 / 1ca72b7). A table entry alone is not a live skill.
  const definedControls=new Set([...(bundle.controls??[]).map(control=>control.skillId),...programs.programs.map(program=>program.controlId)]);
  const availability=Object.fromEntries(bundle.skills.map(skill=>[skill.skillId,available.has(skill.skillId)&&
    skill.levels.some(level=>Number.isSafeInteger(level.controlId)&&definedControls.has(level.controlId))]));
  const initialActions=actions.map((input,index)=>{
    if(!active.has(input.skillId)||!Number.isSafeInteger(input.startMs)||input.startMs<0||input.startMs%20!==0||input.startMs>=observationMs)
      throw cnActionRejection('动作必须属于当前角色固定场景并在20ms输入网格上',input.id,'invalid-draft',{
        actorId,timeMs:input.startMs,sourceEvidence:'source-character-input',
      });
    return {id:input.id??`source-input-${index}`,type:'skill',actorId,targetId:'target',skillId:input.skillId,
      ...(petCommand?.skillId===input.skillId?{sourceSlot:petCommand.origin.slot}:{}),
      skillLevel:owned[input.skillId]??1,startMs:input.startMs,durationMs:observationMs-input.startMs,
      ...(input.chargeDurationMs==null?{}:{chargeDurationMs:input.chargeDurationMs})};
  }).sort((a,b)=>a.startMs-b.startMs);
  if(!initialActions.length&&!allowIdle)throw new Error('当前来源动作需按严格递增的时点输入');
  const duplicateIndex=initialActions.findIndex((action,index)=>index>0&&action.startMs<=initialActions[index-1].startMs);
  if(duplicateIndex>=0)throw cnActionRejection('当前来源动作需按严格递增的时点输入',
    initialActions[duplicateIndex].id,'duplicate-timestamp',{actorId,timeMs:initialActions[duplicateIndex].startMs,
      relatedActionIds:[initialActions[duplicateIndex-1].id],sourceEvidence:'source-character-input'});
  const nativeRoot=hero.actions.find(action=>action.skillId===initialActions[0]?.skillId);
  if(nativeRoot&&nativeRoot.skillId===jointStrike?.skillId)
    throw cnActionRejection('星结合击需要前序削韧开放目标窗口',initialActions[0].id,'pet-unavailable',{
      actorId,timeMs:initialActions[0].startMs,sourceEvidence:'source-joint-strike-window',
    });
  const laterEntry=initialActions.slice(1).find(action=>hero.actions.find(input=>input.skillId===action.skillId)?.inputType===203);
  if(laterEntry)throw cnActionRejection('后续入场需绑定该角色实际切人状态，不能用普通技能输入替代',laterEntry.id,'invalid-draft',{
    actorId,timeMs:laterEntry.startMs,sourceEvidence:'source-player-switch-entry',
  });
  if(initialActions.length>1&&!sourceTables)throw new Error('连续输入需要当前来源冷却与技能逻辑表');
  const sequence=sourceTables&&nativeRoot?{policy:'standing-general-source-input-sequence',counterDurationMs:observationMs,
    ...(nativeRoot.inputType===203?{initialEntry:{policy:'explicit-preconditions-satisfied-reference',sourceSlot:203,prerequisitesAssumedSatisfied:true}}:{}),
    inputs:initialActions.slice(1).map((action,index)=>({sourceActionId:initialActions[index].id,actionId:action.id,
      inputType:hero.actions.find(input=>input.skillId===action.skillId).inputType,timeMs:action.startMs,durationMs:action.durationMs}))}:null;
  const templates=[];
  for(const skill of bundle.skills){
    const configurations=gradeTargets.has(skill.skillId)?[resolveCnSkillConfiguration({skill,owned:{complete:true,levels:owned}}).configuration]:
      skill.levels.filter(item=>item.sourceRow.level===(owned[skill.skillId]??1));
    const ids=new Set(configurations.map(configuration=>configuration.controlId));
    if(ids.size!==1)continue;
    const controlId=[...ids][0];
    for(const program of programs.programs.filter(candidate=>candidate.controlId===controlId)){
      const initialOwnClockByOrdinal=Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1]));
      // Opaque per-control reference instance IDs establish separate SP timer
      // namespaces for this single cast. They are not observed client GUIDs.
      const recoveryIdsBySource=Object.fromEntries(objects.map(object=>[object.key??`${object.source.assetPath}|${object.source.localId}`,String(controlId)]));
      const selectors=program.instructions.filter(i=>i.behaviorType==='ConfigTrackGroupSelectBehaviorData');
      const gradeOnly=selectors.length>0&&selectors.every(selector=>Array.isArray(selector.fields.conditions)&&selector.fields.conditions.every(condition=>{
        const candidates=nativeFormulas.filter(formula=>formula.id===condition.x);
        return candidates.length===1&&candidates[0].formula.every(item=>item.elementType!==1||
          [1,3].includes(item.targetType)&&item.typeInt===-19&&item.prefix===1&&item.customInt===0&&item.isFilter===0);
      }));
      const nativeLayers=selectors.length>0&&selectors.every(selector=>selector.fields.conditions.every(condition=>{
        const candidates=nativeFormulas.filter(formula=>formula.id===condition.x);
        return candidates.length===1&&candidates[0].formula.every(item=>item.elementType!==1||item.prefix===1&&item.isFilter===0&&
          ([1,3].includes(item.targetType)&&item.typeInt===-19&&item.customInt===0||item.targetType===1&&item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0));
      }));
      templates.push({ownerKey:bundle.ownerKey,skillId:skill.skillId,program,selectedOrdinals:program.instructions.map(i=>i.ordinal),
        initialOwnClockByOrdinal,recoveryIdsBySource,interruptAtEnd:true,
        ...(gradeOnly?{trackGroupSelection:'source-actor-cultivation-grade'}:nativeLayers?{trackGroupSelection:'source-native-element-layers'}:{})});
    }
  }
  const castSkillIds=new Set(objects.filter(object=>object.source.type==='ConfigTTriggerElementParams')
    .flatMap(object=>['triggerEffectList','zeroEffectList','finishEffectList'].flatMap(key=>object.data.fields[key]??[]))
    .filter(effect=>effect.fields.effectType?.rawValue===1).map(effect=>effect.fields.param1));
  const triggeredPassivePrograms=templates.filter(template=>castSkillIds.has(template.skillId)&&template.skillId!==hero.secondPassive.skillId&&
    sourceTables?.skillsub_logic.some(row=>row.skillId===template.skillId&&row.skillLogicType===6))
    .map(template=>({actorId,...template,
      logic:sourceTables.skillsub_logic.find(row=>row.skillId===template.skillId),
      configuredFrameCounts:bundle.controls.find(control=>control.skillId===template.program.controlId)?.players?.[
        live?template.program.formIndex??0:0]?.frameCountDict??[]}));
  const freezeFeedback={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',enemyId:'target',objects,
    entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
  const snapshot={id:roster.sourceSnapshotId,rulesetId:bundle.rulesetId,dataBuild:roster.dataBuild,mechanicsBuild:roster.mechanicsBuild,
    packageBuilds:roster.packageBuilds,characterIds:roster.characters.map(c=>c.characterId),
    contentReuse:roster.contentReuse,evidence:roster.evidence??['work/cn-all-characters/roster.json','work/cn-all-characters/source/dependency-reuse.json']};
  const referenceMastery=baseline.mastery??40;
  return {
    gameData:{kind:'cn-headless-source',rulesetId:bundle.rulesetId,build:bundle.build,sourceSnapshot:snapshot,heroBundles:[bundle],
      nativeSkillLogicRows:sourceTables?.skillsub_logic,...(sourceTables?.damageGameTable?{nativeDamageGameTable:sourceTables.damageGameTable}:{})},
    project:{id:`cn-fixed-boss-${hero.characterId}`,name:`${hero.name}固定Boss来源验证`,schemaVersion:1,
      time:{unit:'ms',fps:60,durationMs:observationMs},
      actors:[{id:actorId,characterId:hero.characterId,level:baseline.characterLevel??50,cultivation:{grade:0},
        ...(baseline.nativePanel===1?{}:{cnReferenceAttributes:{kind:'explicit-actor-reference-attributes',sourceSnapshotId:roster.sourceSnapshotId,
          attributes:[[1,baseline.attack],[3,baseline.actorDefense],[5,baseline.actorMaxHp],
            ...(bundle.build===CN_PUBLIC_BETA_BUILD||live?[[229,referenceMastery]]:[])].filter(([,value])=>Number.isFinite(value))
            .map(([id,baseValue])=>({id,baseValue,percent:0,extraValue:0,source:'explicit-reference-panel'}))}}),
        initialEnergy:baseline.initialEnergy??100,stats:{maxSp:100},nativeOwnedSkills:{complete:true,levels:owned},baselineSource:'explicit-reference-panel'}],
      enemy:{id:'target',baselineSource:'explicit-reference-enemy',stats:{maxHp:1000000,
        maxToughness:baseline.targetToughness??10000,initialToughness:baseline.targetToughness??10000}},
      actions:sequence?[initialActions[0]]:initialActions,metadata:{sourceInputScope:'当前来源输入验证；未处理指令与条件不能视为完整角色',secondPassive:'uniformly-unwired',
        initialEffectState:firstPassiveEnabled?'empty-before-source-first-passive-preload; second-passive-unwired; external-acquisitions-pending':
          'declared-empty-reference; startup-passives-and-external-acquisitions-pending',
        windAcquisition:'shared-empty-wind; native-own-layer-count; no-extra-immunity-or-acquisition-enhancement-reference',
        masteryCriticalRandom:'declared-sample-one-reference-not-client-rng',
        recoveryIdentity:'opaque-per-control-single-cast-reference-not-client-guid',skillAvailability:'native-input-and-backup-definitions-reference',
        contactAdmission:resolvedContactAdmission.metadata}},
    cnCombatContract:{rulesetId:bundle.rulesetId,build:bundle.build,sourceSnapshotId:roster.sourceSnapshotId,
      weakBreakReference:breakReference,
      ...(passiveStartup?{passiveStartup}:{}),
      scheduling:'native-packets',shieldPolicy:targetShields.length||objects.some(object=>object.source.type==='ConfigTShieldElementParams')?'native-ordered':'none',
      ...(targetShields.length?{initialShields:targetShields}:{}),packets:[],actionCosts:{policy:'source-base-sp-cost'},
      elementPropertyIds,
      sourceSkillCooldown:{policy:'source-idle-recovered-charge-reference',sourceSnapshotId:roster.sourceSnapshotId,stepMs:20,
        ...(Number.isSafeInteger(minimumCooldownBasisPoints)?{modifierPolicy:'source-native-cooldown-properties-reference',minimumCooldownBasisPoints}:{noCooldownModifiers:true})},
      automaticSkillCasts:{policy:'source-triggered-main-skill-cast-reference',sourceSnapshotId:roster.sourceSnapshotId},
      nativeSkillBindings:{catalog:runtimeBundle,levelSource:'actor-owned-skills'},
      ...(summonSource?{automaticSummonedItems:{policy:'preloaded-common-item-cast-reference',source:summonSource,npcCombatFrameMode:baseline.npcCombatFrame??1,
        controlPolicy:'single-controlled-hero-no-external-allies-reference'}}:{}),
      ...(summonSource?.nativeRecovery?{automaticRecoveryBalls:{policy:'preloaded-native-recovery-ball-reference',source:summonSource,
        randomSource:{policy:'seeded-reference',seed:12345},effectRandomSource:{policy:'seeded-reference',seed:12345}}}:{}),
      ...(!baseline.nativePanel?{actorHpBaselines:{[actorId]:{initialHp:baseline.actorMaxHp??10000,maxHp:baseline.actorMaxHp??10000,
        source:'declared-reference-actor-full-health'}}}:{}),
      automaticActionBridges:{initialReady:false,scenePolicy:'stationary-single-target-assumed-hit',inputs:[],successors:[],...(sourceTables?{cooldownSources:{build:bundle.build,dataBuild:roster.dataBuild,
        skillRows:sourceTables.skill,levelRows:sourceTables.skill_level,logicRows:sourceTables.skillsub_logic}}:{})},
      automaticChargingInputs:{policy:'source-semantic-charging-reference',sourceSnapshotId:roster.sourceSnapshotId,
        inputs:initialActions.filter(action=>hero.actions.find(input=>input.skillId===action.skillId)?.inputType===2)
          .map(action=>({actionId:action.id,durationMs:action.chargeDurationMs??null}))},
      normalInputGestures:createCnNormalTapBinding({actions:actions.filter(action=>hero.actions.find(row=>row.skillId===action.skillId)?.inputType===1),
        sourceSnapshotId:roster.sourceSnapshotId,stepMs:20}),
      counterTriggers:{catalog:programs,objects,formulas:nativeFormulas,executeIndexDispel:true,
        listenerSource:'action-own-receipts',eventSource:'listener-acquisition',cooldownInitialization:'native-reset',
        ownedSkillControlsByActor:{[actorId]:Object.fromEntries(bundle.skills.filter(skill=>availability[skill.skillId]).map(skill=>[
          skill.skillId,gradeTargets.has(skill.skillId)?resolveCnSkillConfiguration({skill,owned:{complete:true,levels:owned}}).configuration.controlId:
            skill.levels.find(level=>level.sourceRow.level===(owned[skill.skillId]??1))?.controlId]).filter(([,control])=>Number.isSafeInteger(control)))},successors:[]},
      ...(sequence?{sourceInputSequence:sequence}:{}),
      inputControls:{policy:'source-skill-timeline-input-reference',sourceSnapshotId:roster.sourceSnapshotId,
        controllingActorPolicy:'single-actor-reference',inKiBoBattle:false,
        cameraPolicy:baseline.skillTimelineEnabled===0?'disabled-skill-timeline-reference':'source-timeline-immediate-reference'},
      mainSkillLifecycle:{policy:'source-configured-main-frame-count-reference',sourceSnapshotId:roster.sourceSnapshotId,frameGroupPolicy:'source-initial-main-group-zero-reference'},
      automaticActionPrograms:{build:bundle.build,scenePolicy:resolvedContactAdmission.scenePolicy,stepMs:20,formRouting:'skill-index-state',templates,
        ...(resolvedContactAdmission.enemyContactGeometry!=null?{enemyContactGeometry:resolvedContactAdmission.enemyContactGeometry}:{}),
        ...(typeof resolvedContactAdmission.resolveEnemyContact==='function'?{resolveEnemyContact:resolvedContactAdmission.resolveEnemyContact}:{}),
        skillIdentityByActor:{[actorId]:{gradeReplacements}},...(sourcePlayer?{sourcePlayerReceiver:sourcePlayer}:{}),
        friendlyTargetReference:{policy:'source-active-standing-hero-capsules-reference',sourceSnapshotId:roster.sourceSnapshotId,
          collidersByActorId:{[actorId]:bundle.unitBinding?.collider}},
        freezeFeedback},
      independentPrograms:{policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:128,entityOrder:'main-before-independent-birth-order',attributeSnapshotPolicy:'creation-actor-battle-properties'},
      ...(hostBulletGraph?{automaticBulletBirths:createCnBulletReferenceBinding({bulletGraph:hostBulletGraph,targetObjects,
        owner:{actorId,sourceSnapshotId:roster.sourceSnapshotId,unitBinding:bundle.unitBinding}})}:{}),
      actionLayerBindings:{catalog:programs,objects,formulas:nativeFormulas,gradeByActor:{[actorId]:0},
        ...(triggeredPassivePrograms.length?{triggeredPassivePrograms,passiveFreezeFeedback:freezeFeedback}:{}),
        ownSpRecovery:{policy:'source-hero-owner-reference',lockGetTimerSeconds:0,
          sharingPolicy:'single-observed-hero-no-external-allies-reference',
          ...(Array.isArray(sourceTables?.skillsub_ele_value)?{ordinaryPolicy:'source-own-zero-interval-reference',parameterRows:sourceTables.skillsub_ele_value,
            skillDefinitions:sourceTables.skill}:{})},
        commonMarkAcquisition:true,simpleCommonAcquisition:true,skillLogicRows:sourceTables?.skillsub_logic,
        nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:roster.sourceSnapshotId,actorIds:[actorId],initialWindCount:0,initialFireCount:0,
          healingPropertyDefaults:Object.fromEntries((sourceTables?.battle_info??[]).filter(row=>[23,24].includes(row.attrVal)&&row.attrDefault!==-10000).map(row=>[row.attrVal,row.attrDefault])),
          shieldPropertyDefaults:Object.fromEntries((sourceTables?.battle_info??[]).filter(row=>[122,123,124].includes(row.attrVal)&&row.attrDefault!==-10000).map(row=>[row.attrVal,row.attrDefault])),
          initialCommonCounts:commonCounts,sharedMarkClock,
          ...(runtimeElementDependencies?{runtimeElementCatalog:runtimeElementDependencies}:{}),
          ...(sourcePlayer?{sourcePlayer}:{}),
          ...(objects.some(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===951)?{
            sourceLight:{policy:'source-native-after-damage-reference',targetSeed:12345,initialClockPolicy:'fresh-zero-interval-reference'}}:{}),
          ...([...objects,...(gradeSource?.objects??[])].some(object=>object.source.type==='ConfigTShieldElementParams'||object.source.type==='ConfigTTriggerElementParams'&&
            (object.data.fields.triggerType?.rawValue===0||object.data.fields.triggerType?.rawValue===1&&[1,2,3,5,6,10,12,44].includes(object.data.fields.triggerParam1)))?{actorSourceEvents:{
            policy:'source-owner-element-and-damage-reference',targetAdmissionPolicy:'constant-one-no-extra-immunity-reference',
            shieldPolicy:'source-permanent-cover-no-incoming-reference'}}:{}),
          ...(objects.some(object=>object.source.type==='ConfigTConsumePackElementParams')?
            {sourceConsumePacks:{policy:'source-shared-common-pack-reference',ownChecksPolicy:'source-shared-common-check-reference',initialThunderCount:0,
              suppressedPassiveSkillsByActor:{[actorId]:[hero.secondPassive.skillId]},
              targetChecksPolicy:'source-executed-target-common-check-reference',
              consumptionPolicy:'source-common-consumption-reference',
              ...(sourceTables?.skillsub_ele_valueScope==='all-source-elements'?{ownedParameters:{rows:sourceTables.skillsub_ele_value,skillDefinitions:sourceTables.skill}}:{}),
              damageEventPolicy:'source-common-pack-no-extra-immunity-reference'}}:{}),
          updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:roster.sourceSnapshotId}},
        skillAvailabilityByActor:{[actorId]:availability},randomSource:{policy:'seeded-reference',seed:12345}},
      automaticWindMarks:{policy:'source-admitted-with-stack-decay-reference',clock:sharedMarkClock,initialWindCount:0,storageScope:'team',
        ownAdmissionPolicy:'source-own-receipts-no-extra-immunity-reference'},
      simpleCommonMarks:{policy:'source-admitted-with-stack-decay-reference',clock:sharedMarkClock,initialFireCount:0,initialThunderCount:0,initialCounts:commonCounts},
      markPropertyTags:{source:'element-types',objects},
      automaticActorProperties:true,automaticBuffSkillIndices:true,
      bondTimers:{policy:'stationary-unscaled-reference',stepMs:20},
      skillIndexTimers:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:roster.sourceSnapshotId},
      targetInjections:{objects:targetObjects,formulas:nativeFormulas,events:[],propertyTagSource:'element-types',damagePropertySource:'native-element-type',
        elementState:{policy:'declared-empty-target-element-reference',sourceSnapshotId:roster.sourceSnapshotId,targetId:'target',
          abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:12345},
          controlReference:{policy:'stationary-hypothetical-target-no-extra-immunity',diminishingReturns:false},
          updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:roster.sourceSnapshotId}},
        contextsByActor:{[actorId]:{damage:{attack:baseline.attack??1000,attackerLevel:baseline.characterLevel??50,
        actorDefense:baseline.actorDefense,targetDefense:baseline.targetDefense??0,critical:false,criticalPolicy:'non-critical-reference',
        mastery:referenceMastery,masteryCriticalChance:0,criticalRandom:1},weakness:{breakValue:baseline.breakValue??375},energy:{},lockGetTimerSeconds:0}}},
    },
  };
}

export function createCnFirstPassiveBinding({bundle,roster,sourceTables,actorId}) {
  const hero=roster.characters.find(hero=>hero.characterId===bundle.hero.id);
  const skillId=hero.skillSystem[4],declared=String(bundle.hero.passiveSkillList??'').split('|').map(Number);
  const skill=bundle.skills.find(skill=>skill.skillId===skillId),source=skill?.levels.find(level=>level.sourceRow.level===1);
  const rows=sourceTables?.skillsub_logic?.filter(row=>row.skillId===source?.controlId)??[];
  if(!declared.includes(skillId)||skillId===hero.secondPassive.skillId||!source||rows.length!==1)
    throw new Error('第一被动的原生根、等级或有效性来源缺失');
  const logic=rows[0],conditions=String(logic.skillValidityCondition).split('|').map(Number);
  const control=bundle.controls?.find(row=>row.skillId===source.controlId);
  const emptyFormZeroControl=Boolean(control&&Array.isArray(control.players)&&control.players.length>=1&&
    (!control.missingReferences||control.missingReferences.length===0)&&
    !(control.rootOccurrences??[]).some(occ=>occ.formIndices?.includes(0)));
  return {policy:'source-controlled-first-passive-preload-reference',sourceSnapshotId:roster.sourceSnapshotId,
    initializedAtMs:0,controllingActorId:actorId,aliveReference:true,
    entries:[{actorId,characterName:hero.name,skillId,skillLevel:1,controlId:source.controlId,formIndex:0,logicType:logic.skillLogicType,validityConditions:conditions,
      ...(emptyFormZeroControl?{emptyFormZeroControl:true}:{})}]};
}
