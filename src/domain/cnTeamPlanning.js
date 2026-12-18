import {createCnCharacterPlanningInput,inspectCnCharacterPlanning,supportsCnPlanningRuntimeSource} from './cnCharacterPlanning';
import {cnActionRejection} from './cnActionRejection';
import {resolveCnPlanningSource,createCnPlanningActionDraft,validateCnPlanningActions} from './cnPlanningDraft';
import {createCnTeamSwitchBinding,compileCnTeamSwitches,assertCnTeamForegroundInputs} from '../simulation/compiler/compileCnTeamSwitches';
import {compileCnProject} from '../simulation/compiler/compileCnProject';
import {resolveCnSkillConfiguration} from '../simulation/mechanics/cnSkillLevels';
import {resolveCnGradeSkillId} from '../simulation/mechanics/cnGradeAttributes';
import {createCnNormalTapBinding} from './actionInputSemantics';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../simulation/mechanics/cnPlayerSwitchState';
import {getCnJointStrikeAction} from './cnPetPlanning';

// Select an actor's first non-joint-strike skill or fall back to its idle
// normal-attack seed so cached team subcontracts match full preparation.
function selectActorPrepareSkill(characterId,hero,current,skills){
  const jointStrike=getCnJointStrikeAction(characterId,current.catalog.sourceSnapshotId);
  return skills.find(action=>action.actorCharacterId===characterId&&action.skillId!==jointStrike?.skillId)??
    createCnPlanningActionDraft({catalog:current.catalog,id:`prepare-${characterId}`,characterId,
      skillId:hero.normalChain.entrySkillId,startMs:0});
}

// Combine current source definitions and actor configurations for ONE canonical
// execution. No separately simulated damage, resources or Buffs are combined.
export function createCnTeamPlanningInput(options,sources,loadoutCatalog=options.loadoutCatalog,sceneReference=null){
  const skills=options.actions.filter(action=>action.type==='skill');
  return bindCnTeamPlanningActions(options,prepareCnTeamPlanningBase(options,sources,loadoutCatalog,sceneReference,skills),sources);
}

// The idle preparation seeds are discarded. The team controls below are
// bound from the actual candidate, with the same compiler as Workbench.
export function prepareCnTeamPlanningBase(options,sources,loadoutCatalog=options.loadoutCatalog,sceneReference=null,skills=[]){
  const selected=options.teamSlots.filter(slot=>slot.characterId!=null),current=resolveCnPlanningSource(options.planning);
  if(selected.length<2||selected.length>3||!supportsCnPlanningRuntimeSource(current)||new Set(selected.map(slot=>slot.characterId)).size!==selected.length)
    throw new Error('队伍参考计算需要当前客户端的二至三位不同角色');
  const issues=validateCnPlanningActions(options.planning,skills,options.teamSlots);
  if(issues.length)throw new Error(issues.join('；'));
  // Actor preparation uses the existing controlled capability; the combined
  // input still compiles and validates the actual team roster/switch lifecycle.
  const actorContext={playerSwitchPolicy:CN_CONTROLLED_HERO_ACTION_POLICY};
  const pieces=selected.map(slot=>{
    const source=sources.find(source=>source.bundle.hero.id===Number(slot.characterId));
    if(!source||source.sourceSnapshotId!==current.catalog.sourceSnapshotId)throw new Error('队伍成员缺少当前客户端来源');
    const baseline={...(options.baselinesByCharacter?.[slot.characterId]??options.baseline),
      ...(slot!==selected[0]&&!options.baselinesByCharacter?.[slot.characterId]?{initialSpecialResources:undefined}:{}),
      targetToughness:options.baseline.targetToughness??10000,targetShieldValue:options.baseline.targetShieldValue??0,
      targetJointStrikeEnemyId:options.baseline.targetJointStrikeEnemyId,targetEnemyPreset:options.baseline.targetEnemyPreset,
      ...(options.baseline.targetAvailableAtMs!==undefined?{targetAvailableAtMs:options.baseline.targetAvailableAtMs}:{})};
    const hero=current.heroes.find(hero=>hero.characterId===Number(slot.characterId));
    // Source preparation also supports an idle member; this seed is discarded
    // and never becomes an executed action or a resource/damage event.
    const first=selectActorPrepareSkill(Number(slot.characterId),hero,current,skills);
    const local={...options,baseline,teamSlots:[slot],actions:[first],playerSwitches:undefined,normalChainAuto:undefined,
      petDeployments:options.petDeployments?.filter(row=>row.ownerActorId===`actor-${slot.characterId}`)};
    const support=inspectCnCharacterPlanning({...local,loadoutCatalog},actorContext);
    if(!support.supported)throw new Error(`${hero.name}：${support.issues.join('；')}`);
    const piece=createCnCharacterPlanningInput(local,source,loadoutCatalog,sceneReference,actorContext);
    return piece;
  });
  const merge=(values,path='')=>{
    values=values.filter(value=>value!==undefined);
    if(values.length===1)return values[0];
    // Every piece receives this same source catalog argument. Its table rows
    // include several entries/levels with one skillId; they are not entities.
    if(path==='.nativeLoadoutCatalog')return values[0];
    if(['.automaticActionPrograms.sourcePlayerReceiver','.actionLayerBindings.nativeLayerState.sourcePlayer'].includes(path)){
      if(!values.every(value=>value?.policy==='single-observed-controlled-player-no-incoming-reference'&&value.initialElementState==='declared-empty'&&
        typeof value.id==='string'&&value.id&&pieces.some(piece=>piece.project.actors[0].id===value.actorId)))
        throw new Error('队伍共享玩家声明缺少实际英雄或空初态');
      // Each single-hero input names its own observation of the same Player.
      // Preserve the first allocation; the existing team normalization below
      // binds both consumers to one Player and the complete control timeline.
      return values[0];
    }
    if(values.every(Array.isArray)){
      const rows=values.flat(),entries=new Map();
      const key=row=>{
        if(path==='.automaticLoadoutElements.catalog.gradeSkills')
          return `${row.skillEntryId}|${row.entryRowId}|${row.skillId}|${row.level}|${row.subSkillId}`;
        if(path==='.automaticLoadoutElements.catalog.sets')
          return `${row.setId}|${row.pieces}|${row.skillId}|${row.level}|${row.subSkillId}`;
        if(row?.program)return `${row.ownerKey}|${row.skillId}|${row.program.formIndex}`;
        if(row?.source?.assetPath)return `${row.source.assetPath}|${row.source.localId}`;
        if(row?.key!=null)return row.key;
        if(row?.id!=null)return row.id;
        if(row?.controlId!=null&&row?.instructions)return `${row.controlId}|${row.formIndex}`;
        if(row?.skillId!=null)return row.skillId;
        return JSON.stringify(row);
      };
      for(const row of rows)if(!entries.has(key(row)))entries.set(key(row),row);
      return [...entries.values()];
    }
    if(values.every(value=>value&&typeof value==='object'&&!Array.isArray(value))){
      if(path.endsWith('.hero'))return values[0];
      if(path.endsWith('.summary'))return {teamSourceCount:values.length};
      const result={};
      for(const key of new Set(values.flatMap(value=>Object.keys(value))))result[key]=merge(values.map(value=>value[key]),`${path}.${key}`);
      return result;
    }
    if(values.every(value=>value===values[0]))return values[0];
    if(path==='.shieldPolicy'&&values.every(value=>['none','native-ordered'].includes(value)))return 'native-ordered';
    if(/\.(ownerKey|name|scope|displayName|evidence)$/.test(path))return values[0];
    throw new Error(`队伍来源的公共配置不一致：${path}`);
  };
  const contract=merge(pieces.map(piece=>{
    const {sourceInputSequence,passiveStartup,groundDodge,nativeSkillBindings,automaticSummonedItems,...contract}=piece.cnCombatContract;
    const programCatalog=value=>({kind:value.kind,build:value.build,ownerKey:value.ownerKey,
      ownerKeysByActorId:{[piece.project.actors[0].id]:value.ownerKey},
      sourceSnapshotId:value.sourceSnapshotId,programs:value.programs});
    return {...contract,
      ...(automaticSummonedItems?{automaticSummonedItems:{policy:automaticSummonedItems.policy,
        controlPolicy:automaticSummonedItems.controlPolicy,npcCombatFrameMode:options.baseline.npcCombatFrame??1,
        sourcesByActorId:{[piece.project.actors[0].id]:automaticSummonedItems.source}}}:{}),
      nativeSkillBindings:{...nativeSkillBindings,catalog:{kind:nativeSkillBindings.catalog.kind,
      build:nativeSkillBindings.catalog.build,rulesetId:nativeSkillBindings.catalog.rulesetId,ownerKey:nativeSkillBindings.catalog.ownerKey,
      ownerKeysByActorId:{[piece.project.actors[0].id]:nativeSkillBindings.catalog.ownerKey},
      sourceSnapshotId:nativeSkillBindings.catalog.sourceSnapshotId,hero:nativeSkillBindings.catalog.hero,
      skills:nativeSkillBindings.catalog.skills,controls:nativeSkillBindings.catalog.controls}},
      actionLayerBindings:{...contract.actionLayerBindings,catalog:programCatalog(contract.actionLayerBindings.catalog)},
      counterTriggers:{...contract.counterTriggers,catalog:programCatalog(contract.counterTriggers.catalog)},
      ...(contract.automaticBulletBirths?{automaticBulletBirths:{...contract.automaticBulletBirths,
        catalog:{...contract.automaticBulletBirths.catalog,ownerKeysByActorId:{[piece.project.actors[0].id]:contract.automaticBulletBirths.catalog.ownerKey}}}}:{})};
  }));
  const gameData=merge(pieces.map(piece=>({...piece.gameData,heroBundles:undefined})));
  gameData.heroBundles=pieces.flatMap(piece=>piece.gameData.heroBundles);
  gameData.sourceSnapshot={...gameData.sourceSnapshot,characterIds:selected.map(slot=>Number(slot.characterId))};
  const actors=pieces.flatMap(piece=>piece.project.actors);
  for(const actor of actors){
    const baseline=options.baselinesByCharacter?.[actor.characterId]??options.baseline;
    const openingMaxHp=actor.cnReferenceAttributes?.kind==='captured-opening-panel'
      ?actor.cnReferenceAttributes.attributes.find(a=>a.id===5)?.effectiveValue:null;
    const maxHp=Number.isFinite(openingMaxHp)&&openingMaxHp>0?openingMaxHp:baseline.actorMaxHp;
    if(!baseline.nativePanel&&Number.isFinite(maxHp)&&maxHp>0)
      (contract.actorHpBaselines??={})[actor.id]??={initialHp:maxHp,maxHp,
        source:Number.isFinite(openingMaxHp)&&openingMaxHp>0?'captured-opening-panel':'declared-manual-actor-hp-reference'};
  }
  const initialActorId=options.initialActorId??actors[0].id;
  if(contract.automaticLoadoutElements)contract.automaticLoadoutElements={...contract.automaticLoadoutElements,
    eventSource:'source-actions-damage-and-player-switch',switchEventPolicy:'source-player-switch-lifecycle-reference'};
  contract.nativeSkillBindings.catalog.heroesByActorId=Object.fromEntries(pieces.map(piece=>[piece.project.actors[0].id,piece.gameData.heroBundles[0].hero]));
  contract.teamSourcesByActorId=Object.fromEntries(pieces.map(piece=>[piece.project.actors[0].id,piece.cnCombatContract]));
  const passives=pieces.filter(piece=>piece.cnCombatContract.passiveStartup);
  if(passives.length)contract.passiveStartup={policy:'source-team-first-passive-foreground-reference',sourceSnapshotId:current.catalog.sourceSnapshotId,
    aliveReference:true,initializedAtMs:0,entries:passives.flatMap(piece=>piece.cnCombatContract.passiveStartup.entries),
    catalogsByActorId:Object.fromEntries(passives.map(piece=>[piece.project.actors[0].id,piece.cnCombatContract.actionLayerBindings.catalog])),
    skillTagsByActorId:Object.fromEntries(passives.map(piece=>{
      const entry=piece.cnCombatContract.passiveStartup.entries[0];
      const row=piece.cnCombatContract.actionLayerBindings.skillLogicRows.find(row=>row.skillId===entry.controlId);
      return [entry.actorId,String(row.skillTag).split('|').filter(Boolean).map(Number)];
    }))};
  if(contract.actionLayerBindings.gradeInitialization)contract.actionLayerBindings.gradeInitialization.controlPolicy='source-team-switch-state-reference';
  if(contract.initialHeroGradeElements)contract.initialHeroGradeElements.controlPolicy='source-player-switch-state-reference';
  contract.inputControls.controllingActorPolicy='team-switch-windows-reference';
  if(contract.automaticRecoveryBalls)contract.automaticRecoveryBalls.teamReference={
    policy:'source-team-active-standing-capsules-reference',
    collidersByActorId:Object.fromEntries(pieces.map(piece=>[piece.project.actors[0].id,piece.gameData.heroBundles[0].unitBinding.collider])),
  };
  if(contract.actionLayerBindings.nativeLayerState.sourcePlayer){
    const player={...contract.actionLayerBindings.nativeLayerState.sourcePlayer,
      policy:'source-team-controlled-player-no-incoming-reference',actorIds:actors.map(actor=>actor.id)};
    contract.actionLayerBindings.nativeLayerState.sourcePlayer=player;
    contract.automaticActionPrograms.sourcePlayerReceiver=player;
    if(contract.actionLayerBindings.ownSpRecovery)
      contract.actionLayerBindings.ownSpRecovery.sharingPolicy='source-player-observed-team-heroes-reference';
  }
  if(contract.actionLayerBindings.nativeLayerState?.sourceLight)
    contract.actionLayerBindings.nativeLayerState.sourceLight.controlPolicy='source-team-controlled-actions-reference';
  for(const piece of pieces){
    const actorId=piece.project.actors[0].id,hero=piece.gameData.heroBundles[0].hero;
    for(const token of String(hero.skillList).split('|')){
      const [slot,skillId]=token.split('#').map(Number);
      if([201,203].includes(slot)&&Number.isSafeInteger(skillId))contract.actionLayerBindings.skillAvailabilityByActor[actorId][skillId]=true;
    }
  }
  const project={...pieces[0].project,id:'cn-team-fixed-boss',name:'三测队伍固定Boss参考',actors,actions:[],
    metadata:{...pieces[0].project.metadata,teamSourcePolicy:'one-canonical-core-current-client',initialControlledActorId:initialActorId,
      planningAdapter:{...pieces[0].project.metadata.planningAdapter,genericTeam:true,
        scope:'多角色前台窗口与星携派生；仍按固定地面默认命中参考，完整队伍机制验收中',
        actions:[],
        actionPresentations:Object.assign({},...pieces.map(piece=>piece.project.metadata.planningAdapter.actionPresentations)),
        inputSkillNames:Object.assign({},...pieces.map(piece=>piece.project.metadata.planningAdapter.inputSkillNames))}}};
  return {project,gameData,cnCombatContract:contract};
}

export function bindCnTeamPlanningActions(options,base,sources,compile=compileCnProject){
  const {gameData}=base,current=resolveCnPlanningSource(options.planning),actors=base.project.actors;
  const contract={...base.cnCombatContract};
  const skillActions=options.actions.filter(action=>action.type==='skill');
  const observationMs=base.project.time.durationMs;
  if(contract.teamSourcesByActorId){
    contract.teamSourcesByActorId=Object.fromEntries(actors.map(actor=>{
      const subContract=contract.teamSourcesByActorId[actor.id];
      const hero=current.heroes.find(row=>row.characterId===actor.characterId);
      if(!subContract||!hero)return [actor.id,subContract];
      const first=selectActorPrepareSkill(actor.characterId,hero,current,skillActions);
      const inputType=hero.actions.find(row=>row.skillId===first.skillId)?.inputType;
      const firstId=first.id??'source-input-0';
      const automaticChargingInputs={
        policy:'source-semantic-charging-reference',
        sourceSnapshotId:current.catalog.sourceSnapshotId,
        inputs:inputType===2?[{actionId:firstId,durationMs:first.chargeDurationMs??null}]:[],
      };
      const normalInputGestures=createCnNormalTapBinding({
        actions:inputType===1?[first]:[],
        sourceSnapshotId:current.catalog.sourceSnapshotId,
        stepMs:20,
      });
      const sourceInputSequence=subContract.sourceInputSequence?{
        policy:'standing-general-source-input-sequence',
        counterDurationMs:observationMs,
        ...(inputType===203?{initialEntry:{policy:'explicit-preconditions-satisfied-reference',sourceSlot:203,prerequisitesAssumedSatisfied:true}}:{}),
        inputs:[],
      }:undefined;
      return [actor.id,{...subContract,automaticChargingInputs,normalInputGestures,
        ...(sourceInputSequence?{sourceInputSequence}:{})}];
    }));
  }
  const byCharacter=new Map(actors.map(actor=>[actor.characterId,actor]));
  const initialActorId=base.project.metadata.initialControlledActorId;
  const roster=actors.map((actor,slot)=>({slot,actorId:actor.id,entityId:`hero-${actor.characterId}`,characterId:actor.characterId,
    displayName:current.heroes.find(hero=>hero.characterId===actor.characterId)?.name}));
  contract.teamSwitches=createCnTeamSwitchBinding({sourceSnapshotId:current.catalog.sourceSnapshotId,roster,initialActorId,actions:options.actions});
  contract.teamInputs=options.actions.filter(action=>action.type==='skill').map(action=>({
    actionId:action.id,actorId:byCharacter.get(action.actorCharacterId)?.id,skillId:action.skillId,timeMs:action.startMs,
    chargeDurationMs:action.chargeDurationMs??null,
    inputType:current.heroes.find(hero=>hero.characterId===action.actorCharacterId).actions.find(row=>row.skillId===action.skillId).inputType,
  })).sort((a,b)=>a.timeMs-b.timeMs);
  contract.automaticChargingInputs={policy:'source-semantic-charging-reference',sourceSnapshotId:current.catalog.sourceSnapshotId,
    inputs:contract.teamInputs.filter(input=>input.inputType===2).map(input=>({actionId:input.actionId,durationMs:input.chargeDurationMs}))};
  contract.normalInputGestures=createCnNormalTapBinding({actions:options.actions.filter(action=>contract.teamInputs.some(input=>input.actionId===action.id&&input.inputType===1)),sourceSnapshotId:current.catalog.sourceSnapshotId,
    stepMs:contract.automaticActionPrograms.stepMs});
  if(options.normalChainAuto){
    const request=options.normalChainAuto,seed=contract.teamInputs.find(input=>input.actionId===request.seedActionId);
    const hero=sources.find(source=>source.bundle.hero.id===actors.find(actor=>actor.id===seed?.actorId)?.characterId)?.roster.characters[0];
    const definition=hero?.normalChain,windowChain=request.policy==='source-window-bounded-normal-inputs';
    if(!seed||seed.inputType!==1||!definition?.normalSkillIds?.length||!windowChain&&!definition.repeatCounters?.length||
      !Array.isArray(request.ids)||request.ids.length<definition.maxInputs||request.ids[0]!==seed.actionId)
      throw new Error('队伍连段缺少实际前台角色的来源入口与有界输入身份');
    const counters=definition.repeatCounters??[];
    contract.teamNormalChain={policy:windowChain?'source-window-bounded-normal-inputs':'source-resource-bounded-normal-inputs',
      seedActionId:request.seedActionId,actionIds:request.ids.slice(0,definition.maxInputs),
      normalSkillIds:definition.normalSkillIds,counterElementIds:[...new Set(counters.map(counter=>counter.elementId))],
      dispelSourceKeys:[...new Set(counters.map(counter=>counter.dispelSourceKey))]};
  }
  const project={...base.project,metadata:{...base.project.metadata,planningAdapter:{...base.project.metadata.planningAdapter,
    actions:options.actions.map(action=>({actionId:action.id,skillId:action.skillId,sourceIdentity:action.timingSourceIdentity}))}}};
  const prepared=compile(project,gameData);
  const manual=contract.teamInputs.map(input=>{
    const actor=prepared.actors.find(actor=>actor.id===input.actorId),bundle=gameData.heroBundles.find(bundle=>bundle.hero.id===actor.characterId);
    const skillId=resolveCnGradeSkillId(actor,input.skillId);
    input.resolvedSkillId=skillId;
    const configuration=resolveCnSkillConfiguration({skill:bundle.skills.find(skill=>skill.skillId===skillId),owned:actor.nativeOwnedSkills});
    return {id:input.actionId,type:'skill',actorId:actor.id,targetId:project.enemy.id,skillId,
      skillLevel:configuration.configurationLevel,startMs:input.timeMs,durationMs:project.time.durationMs-input.timeMs};
  });
  const switches=compileCnTeamSwitches({scenario:{...prepared,actions:manual},contract,gameData});
  assertCnTeamForegroundInputs({scenario:prepared,switches,actions:manual});
  contract.teamSwitchState=switches;
  if(contract.passiveStartup)contract.passiveStartup={...contract.passiveStartup,foregroundWindows:switches.controlTimeline.intervals};
  project.actions=[...manual,...switches.generated].sort((a,b)=>a.startMs-b.startMs||
    (a.sourceSwitchActionId?0:1)-(b.sourceSwitchActionId?0:1));
  for(const [index,action]of project.actions.entries()){
    const next=project.actions.slice(index+1).find(next=>next.actorId===action.actorId);
    if(next)action.durationMs=next.startMs-action.startMs;
    if(action.durationMs<=0){
      const rejected=next&&!next.sourceSwitchActionId?next:action;
      const related=next===rejected?action:next;
      throw cnActionRejection('同一角色的普通输入不能与其派生星携技同刻释放',
        rejected.sourceSwitchActionId?null:rejected.id,next?'duplicate-timestamp':'invalid-draft',{
          actorId:rejected.actorId,timeMs:rejected.startMs,
          relatedActionIds:[related?.sourceSwitchActionId??related?.id],sourceEvidence:'source-team-action-order',
        });
    }
  }
  return {project,gameData,cnCombatContract:contract};
}
