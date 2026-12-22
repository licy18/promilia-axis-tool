import {normalizeCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,CN_PLANNING_MODE} from './cnPlanningDraft';
import {CN_CURRENT_PLANNING_CATALOG,CN_NEW_PLANNING_CATALOG,CN_PLANNING_CATALOGS} from '../data/cnCurrentPlanningCatalog';
import playableRoster from '../data/cnPlayablePlanningRoster.json';
import {IS_CN_PUBLIC_BETA} from './buildProfile';
import publicBeta from '../data/cn3217420RuntimeSources.json';
import liveSources from '../data/cn35102511RuntimeSources.json';
import betaFixedBossBulletBody from '../data/cn3217420FixedBossBulletBody.json';
import liveFixedBossBulletBody from '../data/cn35102511FixedBossBulletBody.json';
import {CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build} from '../simulation/compiler/cnSourceSnapshot';
import {CN_FIXED_SCENE_LOADOUT_POLICY} from '../simulation/mechanics/cnLoadoutAttributes';
import {CN_PET_COMMAND_REFERENCE} from '../simulation/mechanics/cnPetCommandRuntime';
import {CN_JOINT_STRIKE_INPUT,CN_PET_COMMAND_INPUT,getCnJointStrikeAction,getCnPetCommandAction,normalizeCnPetCultivationSelection} from './cnPetPlanning';
import {normalizeCnPetCodex} from './cnPanelCultivation';

export { IS_CN_BOSS_RELEASE } from './buildProfile';
export const CN_BOSS_RELEASE_SCOPE = Object.freeze({
  id: 'cn-xiaoyu-fixed-boss-v1',
  title: IS_CN_PUBLIC_BETA?`${CN_NEW_PLANNING_CATALOG.dataBuild} · 固定 Boss 工作台`:'三测 · 固定 Boss 工作台',
  characterId: 101010,
  characterIds:Object.freeze(CN_CURRENT_PLANNING_CATALOG.characters.map(hero=>hero.characterId)),
  enemyMoves: false,
  enemyAttacks: false,
  defaultHit: true,
  initialDistanceMeters: 2,
  skillIds: Object.freeze([10101001, 10101010, 10101012, 10101013, 10101021]),
  deferred: '反击、闪避攻击、位移及空中攻击暂缓；所有角色第二被动统一未接线。',
});

const fixedSceneLoadoutReference=Object.freeze({policy:CN_FIXED_SCENE_LOADOUT_POLICY,scopeId:CN_BOSS_RELEASE_SCOPE.id});
const localCooldownFor=sourceSnapshotId=>[publicBeta.skillCooldown,liveSources.skillCooldown].find(source=>source?.sourceSnapshotId===sourceSnapshotId)??null;
export function withCnBossLoadoutReference(catalog,petInstanceCount=0) {
  if(!catalog)return catalog;
  const localCooldownReference=localCooldownFor(catalog.sourceSnapshotId);
  return {...catalog,fixedSceneLoadoutReference:{...fixedSceneLoadoutReference,petInstanceCount,
    ...(localCooldownReference?{localCooldownReference}:{})}};
}

export function isCnBossReleaseActionAllowed(characterId,skillId,sourceSnapshotId=CN_CURRENT_PLANNING_CATALOG.sourceSnapshotId){
  const catalog=sourceSnapshotId===playableRoster.sourceSnapshotId?playableRoster:
    CN_PLANNING_CATALOGS.find(value=>value.sourceSnapshotId===sourceSnapshotId);
  return Boolean(catalog?.characters.find(hero=>hero.characterId===Number(characterId))?.actions.some(action=>action.skillId===Number(skillId))||
    getCnPetCommandAction(characterId,sourceSnapshotId)?.skillId===Number(skillId)||
    getCnJointStrikeAction(characterId,sourceSnapshotId)?.skillId===Number(skillId));
}

export const CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID = 'team-baseline';

export const CN_BOSS_RELEASE_EXAMPLES = Object.freeze(IS_CN_PUBLIC_BETA?[
  {
    id:'team-baseline',
    label:'公测三人基准轴（艾妮丝·小玉·夏儿）',
    description:'艾妮丝星鸣技全队加攻 → 切小玉星鸣技 → 切夏儿星鸣技（含奇波联动与 rDPS 归属）',
    durationMs:15000,
    teamCharacterIds:[112002,101010,109002],
    initialCharacterId:112002,
    petByCharacter:{ 109002:{ petId:500537, petLevel:30, initialSp:100, signatureLevel:1 } },
    inputs:[
      { type:'skill', characterId:112002, skillId:11200212, startMs:0 },
      { type:'switch', actorCharacterId:112002, targetCharacterId:101010, startMs:2600 },
      { type:'skill', characterId:101010, skillId:10101012, startMs:4400 },
      { type:'switch', actorCharacterId:101010, targetCharacterId:109002, startMs:7000 },
      { type:'skill', characterId:109002, skillId:10900212, startMs:9400 },
    ],
    grade:0,
  },
  { id:'eq',label:'小玉星鸣技参考',description:'单人小玉星鸣技快速验算',inputs:[[10101012,0]],grade:0 },
]:[
  { id: 'eq', label: 'E → R 快速验算', inputs: [[10101012, 0], [10101013, 20]], grade: 0 },
  { id: 'mixed', label: 'R → 增强普攻 → E → 重击', inputs: [[10101013, 0], [10101001, 6000], [10101001, 7300], [10101012, 8480], [10101001, 10800], [10101010, 11300]], grade: 0 },
  { id: 'reentry', label: '入场 → 切出 → 再入场', inputs: [[10101021, 0], [10101012, 2500], [10101021, 5000], [10101013, 7500]], grade: 2 },
]);

export function inspectCnBossReleaseActions({ planning, actions = [], teamSlots = [] } = {}) {
  const issues = [];
  if (planning?.mode !== CN_PLANNING_MODE) issues.push('固定 Boss 验收版只计算三测来源方案，请新建小玉方案或导入三测项目。');
  const authoredCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===planning?.source?.sourceSnapshotId);
  if (teamSlots.some(slot => slot.characterId != null && !authoredCatalog?.characters.some(hero=>hero.characterId===Number(slot.characterId))))
    issues.push('角色不属于当前客户端可用名单。');
  for (const action of actions) {
    if(action.type==='switch'){
      if(teamSlots.filter(slot=>slot.characterId!=null).length<2||!teamSlots.some(slot=>Number(slot.characterId)===Number(action.targetCharacterId)))
        issues.push(`切人 ${action.id} 需要队伍中的有效目标角色。`);
      continue;
    }
    if (!isCnBossReleaseActionAllowed(action.actorCharacterId,action.skillId,planning?.source?.sourceSnapshotId))
      issues.push(`动作 ${action.id} 不在固定 Boss 验收范围；反击及位移攻击暂缓。`);
  }
  return issues;
}

// Examples contain semantic inputs and editable reference panel values only.
// All legal windows, actual variants, resources and damage use the existing core.
export function createCnBossReleaseDraft(base, exampleId = 'eq', catalog = CN_CURRENT_PLANNING_CATALOG) {
  const emptyTeam = exampleId === 'blank-team';
  const example = emptyTeam || exampleId === 'empty' ? { id: exampleId, inputs: [], grade: 0 }
    : CN_BOSS_RELEASE_EXAMPLES.find(item => item.id === exampleId);
  if (!example) throw new Error(`未知固定 Boss 样例：${exampleId}`);
  const draft = structuredClone(base);
  draft.cnPlanning = normalizeCnPlanning({mode:CN_PLANNING_MODE,source:catalog});
  draft.durationMs = example.durationMs ?? 30000;
  const teamIds = emptyTeam ? [] : (example.teamCharacterIds ?? [101010]);
  const initialCharacterId = emptyTeam ? null : (example.initialCharacterId ?? teamIds[0] ?? 101010);
  draft.teamSlots = draft.teamSlots.map((slot, index) => ({ ...slot, characterId: teamIds[index] ?? null }));
  const firstInput = example.inputs[0];
  const firstSkillId = Array.isArray(firstInput) ? firstInput[0] : (firstInput?.type === 'skill' ? firstInput.skillId : 10101012);
  draft.selection = { ...draft.selection, characterId: initialCharacterId, skillId: emptyTeam ? null : (firstSkillId ?? 10101012) };
  draft.actionDrafts = example.inputs.map((entry, index) => {
    const id = `boss-${example.id}-${index + 1}`;
    if (Array.isArray(entry)) {
      const [skillId, startMs] = entry;
      return createCnPlanningActionDraft({ catalog,id, characterId: initialCharacterId ?? 101010, skillId, startMs });
    }
    if (entry.type === 'switch') {
      return createCnPlanningSwitchDraft({
        catalog,id,
        actorCharacterId: entry.actorCharacterId,
        targetCharacterId: entry.targetCharacterId,
        startMs: entry.startMs,
      });
    }
    return createCnPlanningActionDraft({
      catalog,id,
      characterId: entry.characterId ?? initialCharacterId ?? 101010,
      skillId: entry.skillId,
      startMs: entry.startMs,
    });
  });
  draft.actionRelations = [];
  draft.runtimeSampleCaptures = [];
  const { cnRecoveredBattle, ...transport } = draft.projectTransport ?? {};
  const isTeamExample = teamIds.length > 1;
  draft.projectTransport = { ...transport,
    cnPlanningPetByCharacter: example.petByCharacter ? structuredClone(example.petByCharacter) : {},
    cnBossScenario: { scopeId: CN_BOSS_RELEASE_SCOPE.id, enemyMoves: false, enemyAttacks: false, defaultHit: true, initialDistanceMeters: 2 },
    cnPlanningReferenceBaseline: { attack: 1000, targetDefense: 0, targetToughness:10000, maxHp: 100000, skillLevel: 1,
      initialEnergy: 100, nativePanel: 0, nativeLoadout: 0, grade: example.grade, skillBaseLevels: {}, skillTimelineEnabled: 1, npcCombatFrame: 1 },
    cnPlayerSwitchPlan: example.id === 'reentry'
      ? { enabled: true, initialControlled: 'external', externalCharacterId: 101003, exits: [{ id: 'boss-exit-1', timeMs: 2600 }] }
      : isTeamExample
        ? { enabled: false, initialControlled: 'observed', initialCharacterId, externalCharacterId: 101003, exits: [] }
        : { enabled: false, initialControlled: 'observed', externalCharacterId: 101003, exits: [] },
  };
  return draft;
}

function bindFixedBossBulletScene(binding,fixedOwnerFrame,build){
  const result={...binding,fixedOwnerFrame};
  const sources=isCnLive35102511Build(build)?liveSources:build===CN_PUBLIC_BETA_BUILD?publicBeta:null;
  if(!sources?.fixedBossRay)return result;
  // The stationary reference has no world obstacle on this authored ray.
  // Its condition remains separate from the default-hit contact branch.
  const ray=sources.fixedBossRay;
  const bullet=binding.catalog.bullets.find(item=>item.bulletId===ray.bulletId);
  const condition=bullet?.branches.find(branch=>branch.index===ray.branchIndex)?.conditions[ray.conditionIndex];
  if(condition?.conditionType?.rawValue!==ray.conditionType||condition.campType?.rawValue!==ray.campType||
      condition.eCollisionLayer!==ray.collisionLayer||condition.collisionEntityType!==ray.collisionEntityType||
      condition.rayCastDistance!==ray.distance||condition.useHeightCheck!==false||condition.useBulletTarget!==false)return result;
  const key=`${ray.branchIndex}:${ray.conditionIndex}`;
  return {...result,fixedOwnerFrame:{...fixedOwnerFrame,rayReference:ray},
    templates:binding.templates.map(template=>template.bulletId===ray.bulletId?
      {...template,conditions:{...template.conditions,[key]:false}}:template)};
}

export function applyCnBossReleaseScope(input,petReference=null,{allowIdle=false}={}) {
  const project = input?.project;
  const contract = input?.cnCombatContract;
  const characterIds=contract?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?
    CN_PLANNING_CATALOGS.find(catalog=>catalog.sourceSnapshotId===contract.sourceSnapshotId)?.characters.map(hero=>hero.characterId)??[]:
    CN_BOSS_RELEASE_SCOPE.characterIds;
  const team=contract?.teamSwitches?.policy==='source-team-switch-actions-reference';
  const mappedTeamInputAllowed=(actor,action)=>team&&(contract.teamInputs??[]).some(input=>input.actionId===action.id&&input.actorId===actor.id&&
    isCnBossReleaseActionAllowed(actor.characterId,input.skillId,contract.sourceSnapshotId)&&input.resolvedSkillId===action.skillId);
  if (!project || !Array.isArray(project.actions) || !Array.isArray(project.actors) ||
      (!team&&project.actors.length!==1)||team&&(project.actors.length<2||project.actors.length>3)||
      project.actors.some(actor=>!characterIds.includes(Number(actor.characterId)))||
      project.actions.some(action => action.type !== 'skill'||!project.actors.some(actor=>actor.id===action.actorId&&
        (isCnBossReleaseActionAllowed(actor.characterId,action.skillId,contract?.sourceSnapshotId)||mappedTeamInputAllowed(actor,action)||team&&contract.teamSwitchState.generated.some(generated=>generated.id===action.id&&generated.skillId===action.skillId)))))
    throw new Error('输入不在当前固定 Boss 动作范围内。');
  const petOnly=project.actions.length===0&&petReference?.commands?.length>0;
  if (!team&&((!petOnly&&!(allowIdle&&project.actions.length===0)&&!Array.isArray(contract?.sourceInputSequence?.inputs)) ||
        contract.sourceInputSequence?.inputs.some(item => ![1, 2, 3, 4, 7, 11, 101, 209, 301, CN_PET_COMMAND_INPUT, CN_JOINT_STRIKE_INPUT].includes(item.inputType)) ||
      contract.counterTriggers?.successors?.length || contract.counterDispels?.length))
    throw new Error('固定 Boss 验收版只接受常规来源窗口输入，反击与位移攻击暂缓。');
  const assumptions = project.metadata?.cnBossScenario;
  if (assumptions && (assumptions.enemyMoves !== false || assumptions.enemyAttacks !== false || assumptions.defaultHit !== true))
    throw new Error('输入场景与固定、不攻击、默认命中的 Boss 范围不符。');
  const fixedBossBulletBody=contract.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?liveFixedBossBulletBody:betaFixedBossBulletBody;
  const body=contract.sourceSnapshotId===fixedBossBulletBody.sourceSnapshotId?
    {enemyId:fixedBossBulletBody.enemyId,name:fixedBossBulletBody.name,modelScale:fixedBossBulletBody.modelScale,
      capsules:fixedBossBulletBody.capsules}:null;
  const localHitPoint=body&&fixedBossBulletBody.hitPoint?.localPosition;
  const hitPoint=localHitPoint&&{x:Math.fround(-localHitPoint.x*body.modelScale),y:Math.fround(localHitPoint.y*body.modelScale),
    z:Math.fround(2-localHitPoint.z*body.modelScale)};
  const targetAvailableAtMs=contract.targetAvailableAtMs??petReference?.targetAvailableAtMs??0;
  if(typeof targetAvailableAtMs!=='number'||!Number.isFinite(targetAvailableAtMs)||targetAvailableAtMs<0)
    throw new Error('目标可攻击出场时刻需为非负有限数。');
  const fixedOwnerFrame={policy:'stationary-owner-local-unit-scale-reference',sourceSnapshotId:contract.sourceSnapshotId,initialDistanceMeters:2,
    groundHeight:0,controllingHeroPosition:{x:0,y:0,z:0},
    targetPoint:{policy:'declared-stationary-enemy-point-reference',id:project.enemy.id,position:{x:0,y:0,z:2},
      rotation:{x:0,y:1,z:0,w:0},alive:true,selectable:true,...(targetAvailableAtMs>0?{availableAtMs:targetAvailableAtMs}:{}),
      ...(hitPoint?{hitPoint}:{}),
      ...(body?{body}:{})}};
  const npcCombatFrame=contract.automaticSummonedItems?.npcCombatFrameMode??1;
  if(![0,1].includes(npcCombatFrame))throw new Error('召唤物目标参考选项无效');
  const battleLifecycleReference={policy:'fixed-target-living-source-battle-reference',targetId:project.enemy.id,battleActive:true,
    sourceActorIds:project.actors.filter(actor=>actor.initialHp!==0).map(actor=>actor.id)};
  if(petReference&&(!Array.isArray(petReference.deployments)||!petReference.deployments.length||
      !Array.isArray(petReference.commands)||!Array.isArray(petReference.sources)))
    throw new Error('固定 Boss 奇波指挥需要搭档、指挥与当前来源');
  const localCooldownReference=localCooldownFor(contract.sourceSnapshotId);
  const nativePetCommands=petReference&&{...petReference,policy:CN_PET_COMMAND_REFERENCE,sourceSnapshotId:contract.sourceSnapshotId,
    observationMs:project.time.durationMs,fixedOwnerFrame};
  if(nativePetCommands&&contract.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID){
    nativePetCommands.deployments=petReference.deployments.map(row=>({...row,...normalizeCnPetCultivationSelection(row)}));
    nativePetCommands.cnPetCodex=normalizeCnPetCodex(petReference.cnPetCodex);
  }
  return { ...input, cnCombatContract:{...contract,targetAvailableAtMs,
    ...(contract.sourceSkillCooldown&&localCooldownReference?
      {sourceSkillCooldown:{...contract.sourceSkillCooldown,localCooldownReference}}:{}),
    ...(nativePetCommands?{nativePetCommands}:{}),
    ...(contract.actionLayerBindings?{actionLayerBindings:{...contract.actionLayerBindings,fixedBattleReference:battleLifecycleReference,
      fixedSceneLoadoutReference:{...fixedSceneLoadoutReference,actorIds:project.actors.map(actor=>actor.id),
        petInstanceCount:petReference?.deployments.length??0}}}:{}),
    ...(contract.targetInjections?.elementState?{targetInjections:{...contract.targetInjections,elementState:{...contract.targetInjections.elementState,
      battleLifecycleReference,
      displacementReference:{policy:'fixed-target-position-reference',targetId:project.enemy.id,position:{...fixedOwnerFrame.targetPoint.position},
        entityType:'Monster',positionApplied:false,movementStateApplied:false,geometryObserved:false}}}}:{}),
    ...(contract.automaticBulletBirths?{automaticBulletBirths:bindFixedBossBulletScene(contract.automaticBulletBirths,fixedOwnerFrame,contract.build)}:{}),
    ...(contract.automaticSummonedItems?{automaticSummonedItems:{...contract.automaticSummonedItems,
      reference:{...fixedOwnerFrame,partyMoves:false,enemyAttacks:false,
        elfOwnerSwitchLifecycle:{policy:'user-observed-immediate-owner-switch-reference',
          evidence:{kind:'user-playtest-observation',recordedDate:'2026-10-21',behavior:'immediate-owner-switch-despawn'}},
        ...(npcCombatFrame===1?{npcCombatFrame:{policy:'stationary-assumed-arrival-facing-target-reference',
          initialDistanceMeters:2,geometryObserved:false}}:{})}}}:{}),
    ...(contract.automaticRecoveryBalls?{automaticRecoveryBalls:{...contract.automaticRecoveryBalls,reference:fixedOwnerFrame}}:{})},
    project: { ...project, metadata: { ...project.metadata,
    cnBossScenario: { scopeId: CN_BOSS_RELEASE_SCOPE.id, enemyMoves: false, enemyAttacks: false, defaultHit: true, initialDistanceMeters: 2, targetAvailableAtMs },
    planningAdapter: { ...project.metadata?.planningAdapter,
      scope: `固定 Boss 不攻击、2 米近身、默认命中；距离为声明参考，空间尚待实测；${project.metadata?.planningAdapter?.scope ?? '小玉常规来源输入'}` },
  } } };
}
