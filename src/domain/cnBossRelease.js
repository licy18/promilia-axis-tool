import { createCurrentCnPlanning, createCnPlanningActionDraft, CN_PLANNING_MODE } from './cnPlanningDraft';
import {CN_CURRENT_PLANNING_CATALOG,CN_PLANNING_CATALOGS} from '../data/cnCurrentPlanningCatalog';
import playableRoster from '../data/cnPlayablePlanningRoster.json';
import {IS_CN_PUBLIC_BETA} from './buildProfile';
import publicBeta from '../data/cn3217420RuntimeSources.json';
import fixedBossBulletBody from '../data/cn3217420FixedBossBulletBody.json';
import {CN_PUBLIC_BETA_BUILD} from '../simulation/compiler/cnSourceSnapshot';
import {CN_FIXED_SCENE_LOADOUT_POLICY} from '../simulation/mechanics/cnLoadoutAttributes';
import {CN_PET_COMMAND_REFERENCE} from '../simulation/mechanics/cnPetCommandRuntime';
import {CN_JOINT_STRIKE_INPUT,CN_PET_COMMAND_INPUT,getCnJointStrikeAction,getCnPetCommandAction} from './cnPetPlanning';

export { IS_CN_BOSS_RELEASE } from './buildProfile';
export const CN_BOSS_RELEASE_SCOPE = Object.freeze({
  id: 'cn-xiaoyu-fixed-boss-v1',
  title: IS_CN_PUBLIC_BETA?'公测 3217420 · 固定 Boss 工作台':'三测 · 固定 Boss 工作台',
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
const localCooldownFor=sourceSnapshotId=>sourceSnapshotId===publicBeta.skillCooldown.sourceSnapshotId?publicBeta.skillCooldown:null;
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

export const CN_BOSS_RELEASE_EXAMPLES = Object.freeze(IS_CN_PUBLIC_BETA?[
  { id:'eq',label:'小玉星鸣技参考',inputs:[[10101012,0]],grade:0 },
]:[
  { id: 'eq', label: 'E → Q 快速验算', inputs: [[10101012, 0], [10101013, 20]], grade: 0 },
  { id: 'mixed', label: 'Q → 增强普攻 → E → 重击', inputs: [[10101013, 0], [10101001, 6000], [10101001, 7300], [10101012, 8480], [10101001, 10800], [10101010, 11300]], grade: 0 },
  { id: 'reentry', label: '入场 → 切出 → 再入场', inputs: [[10101021, 0], [10101012, 2500], [10101021, 5000], [10101013, 7500]], grade: 2 },
]);

export function inspectCnBossReleaseActions({ planning, actions = [], teamSlots = [] } = {}) {
  const issues = [];
  if (planning?.mode !== CN_PLANNING_MODE) issues.push('固定 Boss 验收版只计算三测来源方案，请新建小玉方案或导入三测项目。');
  if (teamSlots.some(slot => slot.characterId != null && !CN_BOSS_RELEASE_SCOPE.characterIds.includes(Number(slot.characterId))))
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
export function createCnBossReleaseDraft(base, exampleId = 'eq') {
  const emptyTeam = exampleId === 'blank-team';
  const example = emptyTeam || exampleId === 'empty' ? { id: exampleId, inputs: [], grade: 0 }
    : CN_BOSS_RELEASE_EXAMPLES.find(item => item.id === exampleId);
  if (!example) throw new Error(`未知固定 Boss 样例：${exampleId}`);
  const draft = structuredClone(base);
  draft.cnPlanning = createCurrentCnPlanning();
  draft.durationMs = 30000;
  draft.teamSlots = draft.teamSlots.map((slot, index) => ({ ...slot, characterId: !emptyTeam && index === 0 ? 101010 : null }));
  draft.selection = { ...draft.selection, characterId: emptyTeam ? null : 101010, skillId: emptyTeam ? null : example.inputs[0]?.[0] ?? 10101012 };
  draft.actionDrafts = example.inputs.map(([skillId, startMs], index) => createCnPlanningActionDraft({
    id: `boss-${example.id}-${index + 1}`, characterId: 101010, skillId, startMs,
  }));
  draft.actionRelations = [];
  draft.runtimeSampleCaptures = [];
  const { cnRecoveredBattle, ...transport } = draft.projectTransport ?? {};
  draft.projectTransport = { ...transport,
    cnPlanningPetByCharacter: {},
    cnBossScenario: { scopeId: CN_BOSS_RELEASE_SCOPE.id, enemyMoves: false, enemyAttacks: false, defaultHit: true, initialDistanceMeters: 2 },
    cnPlanningReferenceBaseline: { attack: 1000, targetDefense: 0, targetToughness:10000, maxHp: 100000, skillLevel: 1,
      initialEnergy: 100, nativePanel: 0, nativeLoadout: 0, grade: example.grade, skillBaseLevels: {}, skillTimelineEnabled: 1, npcCombatFrame: 1 },
    cnPlayerSwitchPlan: example.id === 'reentry'
      ? { enabled: true, initialControlled: 'external', externalCharacterId: 101003, exits: [{ id: 'boss-exit-1', timeMs: 2600 }] }
      : { enabled: false, initialControlled: 'observed', externalCharacterId: 101003, exits: [] },
  };
  return draft;
}

function bindFixedBossBulletScene(binding,fixedOwnerFrame,build){
  const result={...binding,fixedOwnerFrame};
  if(build!==CN_PUBLIC_BETA_BUILD)return result;
  // The stationary reference has no world obstacle on this authored ray.
  // Its condition remains separate from the default-hit contact branch.
  const ray=publicBeta.fixedBossRay;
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

export function applyCnBossReleaseScope(input,petReference=null) {
  const project = input?.project;
  const contract = input?.cnCombatContract;
  const team=contract?.teamSwitches?.policy==='source-team-switch-actions-reference';
  const mappedTeamInputAllowed=(actor,action)=>team&&(contract.teamInputs??[]).some(input=>input.actionId===action.id&&input.actorId===actor.id&&
    isCnBossReleaseActionAllowed(actor.characterId,input.skillId,contract.sourceSnapshotId)&&input.resolvedSkillId===action.skillId);
  if (!project || !Array.isArray(project.actions) || !Array.isArray(project.actors) ||
      (!team&&project.actors.length!==1)||team&&(project.actors.length<2||project.actors.length>3)||
      project.actors.some(actor=>!CN_BOSS_RELEASE_SCOPE.characterIds.includes(Number(actor.characterId)))||
      project.actions.some(action => action.type !== 'skill'||!project.actors.some(actor=>actor.id===action.actorId&&
        (isCnBossReleaseActionAllowed(actor.characterId,action.skillId,contract?.sourceSnapshotId)||mappedTeamInputAllowed(actor,action)||team&&contract.teamSwitchState.generated.some(generated=>generated.id===action.id&&generated.skillId===action.skillId)))))
    throw new Error('输入不在当前固定 Boss 动作范围内。');
  const petOnly=project.actions.length===0&&petReference?.commands?.length>0;
  if (!team&&((!petOnly&&!Array.isArray(contract?.sourceInputSequence?.inputs)) ||
      contract.sourceInputSequence?.inputs.some(item => ![1, 2, 3, 4, CN_PET_COMMAND_INPUT, CN_JOINT_STRIKE_INPUT, 11].includes(item.inputType)) ||
      contract.counterTriggers?.successors?.length || contract.counterDispels?.length))
    throw new Error('固定 Boss 验收版只接受常规来源窗口输入，反击与位移攻击暂缓。');
  const assumptions = project.metadata?.cnBossScenario;
  if (assumptions && (assumptions.enemyMoves !== false || assumptions.enemyAttacks !== false || assumptions.defaultHit !== true))
    throw new Error('输入场景与固定、不攻击、默认命中的 Boss 范围不符。');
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
  return { ...input, cnCombatContract:{...contract,targetAvailableAtMs,
    ...(contract.sourceSkillCooldown&&localCooldownReference?
      {sourceSkillCooldown:{...contract.sourceSkillCooldown,localCooldownReference}}:{}),
    ...(petReference?{nativePetCommands:{...petReference,policy:CN_PET_COMMAND_REFERENCE,sourceSnapshotId:contract.sourceSnapshotId,
       observationMs:project.time.durationMs,fixedOwnerFrame}}:{}),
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
