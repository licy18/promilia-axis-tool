import publicBetaCatalog from './cn3217420EnemyCatalog.json';
import publicBetaAbyss from './cn3217420AbyssRooms.json';
import liveCatalog from './cn35102511EnemyCatalog.json';
import liveAbyss from './cn35102511AbyssRooms.json';
import { scaleCnEnemyTemplateAttribute } from '../simulation/mechanics/cnNativeActorBaseAttributes';

function bindSource(catalog,abyss){
  if(catalog.sourceSnapshotId!==abyss.sourceSnapshotId)throw new Error('深渊与敌人目录的版本不一致');
  const selectableByGroup=new Map([
    [101001,[
      {id:17002100,buffGroupId:101001,actorBuffId:17002100,name:'破限',description:'触发风、光或火属性超限时，自身超限强度提高75，至多5层，持续15秒，并回复5点星决蓄能。',runtimeCoverage:'trigger-event-modeled'},
      {id:17002200,buffGroupId:101001,actorBuffId:17002200,name:'叠进',description:'施放普攻或重击时，自身暴击率提高2%、暴击伤害提高4%，至多6层，持续12秒。',runtimeCoverage:'trigger-event-modeled'},
      {id:17002300,buffGroupId:101001,actorBuffId:17002300,name:'奇技',description:'施放奇波特技后，自身造成的伤害增加12%，持续24秒。',runtimeCoverage:'trigger-event-modeled'},
    ]],
    [101101,[
      {id:17003100,buffGroupId:101101,actorBuffId:17003100,name:'破限',description:'触发风、光或火属性超限时，自身超限强度提高75，至多5层，持续15秒，并回复5点星决蓄能。',runtimeCoverage:'trigger-event-modeled'},
      {id:17003200,buffGroupId:101101,actorBuffId:17003200,name:'暴势',description:'施放星鸣技或星决技后，自身普通攻击伤害增加20%，至多2层，持续30秒。',runtimeCoverage:'trigger-event-modeled'},
      {id:17003300,buffGroupId:101101,actorBuffId:17003300,name:'联协',description:'施放奇波特技后，自身全属性伤害增加30%，持续24秒。',runtimeCoverage:'trigger-event-modeled'},
    ]],
  ]);
  return [catalog.sourceSnapshotId,{
    catalog,
    enemiesById:new Map(catalog.enemies.map(enemy=>[enemy.id,enemy])),
    levelsByTemplate:Object.fromEntries(Object.entries(catalog.growthTemplates)
      .map(([id,growth])=>[id,Object.keys(growth).map(Number)])),
    abyssRooms:abyss.floors.flatMap(({floorId,name,environment,rooms,seasonId,seasonLabel,seasonWindow,environmentPolicy,buffGroupIds,selectableEnvironments})=>rooms.map((room,index)=>({
      ...room,
      floorId,
      name,
      environment,
      ...(rooms.length===2?{halfLabel:index===0?'上半':'下半'}:{}),
      ...(seasonId!=null?{seasonId,seasonLabel,seasonWindow}:{}),
      ...(environmentPolicy!=null?{environmentPolicy}:{}),
      ...(buffGroupIds!=null?{buffGroupIds}:{}),
      ...(environment==null&&buffGroupIds?.length?{selectableEnvironments:selectableEnvironments??buffGroupIds.flatMap(groupId=>selectableByGroup.get(groupId)??[])}:{}),
    }))),
  }];
}
const sources=new Map([bindSource(publicBetaCatalog,publicBetaAbyss),bindSource(liveCatalog,liveAbyss)]);

export function getCnEnemyPresets(sourceSnapshotId) {
  return sources.get(sourceSnapshotId)?.catalog.enemies??[];
}

export function getCnAbyssRooms(sourceSnapshotId) {
  return sources.get(sourceSnapshotId)?.abyssRooms??[];
}

export function getCnEnemyPresetLevels(sourceSnapshotId, enemyId, packId) {
  const source=sources.get(sourceSnapshotId);
  if(!source)return [];
  const {enemiesById,levelsByTemplate}=source;
  const pack = enemiesById.get(enemyId)?.configurations.find(row => row.packId === packId);
  return levelsByTemplate[pack?.templateType] ?? [];
}

export function resolveCnEnemyPreset(sourceSnapshotId, selection, options={}) {
  if(sourceSnapshotId&&typeof sourceSnapshotId==='object'){
    const request=sourceSnapshotId;
    sourceSnapshotId=request.sourceSnapshotId;
    selection=request.selection??request;
    options=request;
  }
  if (selection == null) return null;
  const source=sources.get(sourceSnapshotId);
  if(!source)throw new Error('该敌人配置缺少对应版本来源');
  const {catalog,enemiesById}=source;

  const selectedAbyssBuffId=options.selectedAbyssBuffId??selection.selectedAbyssBuffId??null;
  const { enemyId, packId, level, abyssRoomId, spawnObjectId } = selection;
  const enemy = enemiesById.get(enemyId);
  const pack = enemy?.configurations.find(row => row.packId === packId);
  const growth = pack && catalog.growthTemplates[pack.templateType]?.[level];
  if (!pack || !Number.isSafeInteger(level) || !growth) throw new Error('所选敌人缺少对应配置包或等级行，请重选敌人配置');

  const room = abyssRoomId == null ? null : getCnAbyssRooms(sourceSnapshotId).find(row => row.id === abyssRoomId);
  const waves = room?.waves.filter(row => (spawnObjectId == null || spawnObjectId === row.spawnObjectId) &&
    row.enemies.some(enemy => enemy.enemyId === enemyId && enemy.packId === packId)) ?? [];
  const wave = waves.length === 1 ? waves[0] : null;
  const roomEnemy = wave?.enemies.find(row => row.enemyId === enemyId && row.packId === packId);
  if (abyssRoomId != null && (!roomEnemy || level !== room.level)) throw new Error('敌人配置与深渊房间的刷怪组或等级不匹配');
  const applyRoomMultiplier = (value, attributeId) => {
    const ratio = wave?.attributeMultipliers[attributeId];
    return ratio == null ? value : Math.fround(value * Math.fround(ratio / 10000));
  };
  const base = catalog.baseTemplates[pack.baseTemplateId];
  const [totalHp, targetDefense, targetToughness] = base.slice(0, catalog.panelIds.length).map((value, index) =>
    applyRoomMultiplier(scaleCnEnemyTemplateAttribute(value, growth[index], 10000), catalog.panelIds[index]));
  const weakBreakProperties = catalog.breakIds.map((id, index) => {
    const column = catalog.panelIds.length + index;
    // 17001314 forces attribute 221 itself. Native HP settlement uses 1 + 221.
    const breakUp = room?.environment?.breakDamageUpBasisPoints;
    const rawValue = breakUp != null && id === 221 ? breakUp
      : scaleCnEnemyTemplateAttribute(base[column], growth[column], 1);
    return { id, rawValue,
      isCalRatio: catalog.breakRatioKinds[index] };
  });
  const weights = enemy.hpWeights;
  let maxHp = totalHp;
  let hpBars;
  if (weights.length === 1 || (room && !weights.length)) maxHp = Math.trunc(totalHp);
  if (weights.length > 1) {
    // MultipleHpInfoHandler allocates whole points, with the remainder in the last bar.
    const f = Math.fround;
    const sum = weights.reduce((total, weight) => total + weight);
    hpBars = weights.slice(0, -1).map(weight => Math.trunc(f(totalHp * f(f(weight) / f(sum)))));
    hpBars.push(Math.trunc(totalHp) - hpBars.reduce((total, hp) => total + hp, 0));
    maxHp = hpBars[0];
  }
  if (!Number.isFinite(maxHp) || maxHp < 1 || hpBars?.some(hp => hp < 1) ||
      !Number.isFinite(targetToughness) || targetToughness <= 0)
    throw new Error('所选等级的生命或韧性无法用于当前参考场景');

  const roomSelectable=room?.selectableEnvironments??[];
  const selectedEnvironmentId=room?.environment?.id??(selectedAbyssBuffId==null?null:
    roomSelectable.find(row=>row.id===selectedAbyssBuffId)?.id??null);
  if(selectedAbyssBuffId!=null&&room&&room.environment==null&&!selectedEnvironmentId)
    throw new Error('所选深渊环境不属于当前轮换环境组');
  const selectedEnvironmentRaw=room?.environment??(selectedEnvironmentId==null?null:
    roomSelectable.find(row=>row.id===selectedEnvironmentId)??null);
  const selectedEnvironment=selectedEnvironmentRaw?.actorTriggerChains||!selectedEnvironmentRaw?.triggerKind?selectedEnvironmentRaw:
    {...selectedEnvironmentRaw,actorTriggerChains:[{...selectedEnvironmentRaw,elementId:selectedEnvironmentRaw.id,
      windowElementId:selectedEnvironmentRaw.id+1,windowDurationMs:selectedEnvironmentRaw.durationMs??0,
      cooldownDurationMs:selectedEnvironmentRaw.cooldownMs??0,target:selectedEnvironmentRaw.target,
      skillKinds:selectedEnvironmentRaw.skillKinds,triggerKind:selectedEnvironmentRaw.triggerKind}]};
  return {
    sourceSnapshotId, enemyId, name: enemy.name, packId, level,
    propertyId: pack.propertyId,
    baseTemplateId: pack.baseTemplateId,
    growthTemplateId: (3000 + pack.templateType) * 1000 + level,
    totalHp, phaseCount: weights.length || 1,
    ...(hpBars ? { hpBars } : {}),
    stats: { maxHp, targetDefense, targetToughness },
    restraintByElement: Object.fromEntries(Object.entries(catalog.restraint).map(([attack,values])=>
      [attack,enemy.elementTypes.reduce((sum,defense)=>sum+(values[defense]??0),0)/10000])),
    ...(room ? {
      enemyAttack: applyRoomMultiplier(scaleCnEnemyTemplateAttribute(...roomEnemy.attackTemplate, 10000), 1),
      abyss: { floorId: room.floorId, name: room.name, roomId: room.id, sceneId: room.sceneId,
        spawnObjectId: wave.spawnObjectId, spawnGroupId: wave.spawnGroupId,
        attributeMultipliers: wave.attributeMultipliers, environment: selectedEnvironment,
        selectableEnvironments: roomSelectable,
        selectedEnvironmentId,
        selectedAbyssBuffId },
    } : {}),
    weakBreak: { isCanBreak: enemy.isCanBreak, properties: weakBreakProperties },
    jointStrikeTarget: enemy.jointStrike && {
      ...enemy.jointStrike, enemyId, name: enemy.name, sourceSnapshotId, pointWindowMs: catalog.pointWindowMs,
    },
  };
}

// Public target-builder alias for callers that already hold a resolved preset.
// It deliberately does not recalculate combat values or mutate the preset.
export function buildCnEnemyTargetFromPreset(preset, { sourceSnapshotId=preset?.sourceSnapshotId, selectedAbyssBuffId=null }={}) {
  if(preset==null)return null;
  if(preset.stats&&preset.abyss)return {...preset,abyss:{...preset.abyss,
    selectedAbyssBuffId:selectedAbyssBuffId??preset.abyss.selectedAbyssBuffId??null}};
  return resolveCnEnemyPreset(sourceSnapshotId,preset,{selectedAbyssBuffId});
}
