import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const SOURCE_BINDING_DEFINITIONS = [
  {
    bindingId: 'tuning-mark-runtime',
    relativePath: 'src/simulation/mechanics/verifiedTuningMarkGeneration.js',
    expectedSha256:
      '76ed0580eda683989cb6b4763f0e263301873c3cb3bf6a9c9e282e6963d48826',
  },
  {
    bindingId: 'switch-exit-tail-runtime',
    relativePath: 'src/simulation/generation/verifiedSwitchExitTailPolicy.js',
    expectedSha256:
      'edbac95d4ac47f18c6ee7d27e27536118041dbd78078fe5e4db56271683b7b2d',
  },
  {
    bindingId: 'sp-formula-runtime',
    relativePath: 'src/simulation/mechanics/verifiedCombatFormulaRuntime.js',
    expectedSha256:
      '7bc0e83728048013f3d52241765dda844a282b414aabceff20bab75c3a559214',
  },
  {
    bindingId: 'combat-resource-runtime',
    relativePath: 'src/simulation/mechanics/verifiedCombatRuntime.js',
    expectedSha256:
      'cbbfa80d043d00bbe1a1701c343c4db480e38ab6f1cff90112953bfc25cfab4f',
  },
  {
    bindingId: 'cycle-boundary-runtime',
    relativePath: 'src/machine-axis/machineAxisCycleEvaluator.js',
    expectedSha256:
      'd11d9b8b3de04227cba227d39ed8731159ddd657f565f5cd5bdba0a7973546b7',
    reviewedSemantics: {
      closurePolicy: 'eventual-periodic-operation-and-metrics-v1',
      actionIdentityPolicy: 'cycle-phase-semantic-action-bijection-v1',
      metricIdentityPolicy:
        'cycle-local-action-and-synthetic-hit-settlement-v1',
      replaySchedule: 'adaptive-4-8-12; bounded-maximum-32',
      proofLayers:
        'operation-period; resource-period; metric-period; score-state-period',
    },
  },
  {
    bindingId: 'cycle-period-runtime',
    relativePath: 'src/machine-axis/machineAxisCyclePeriod.js',
    expectedSha256:
      '7473c8f5007ab29165a6de9fee88cda9b7d81d3264007d3226e57e69054bbac4',
  },
  {
    bindingId: 'optimization-diagnostics-runtime',
    relativePath: 'src/machine-axis/machineAxisOptimizationDiagnostics.js',
    expectedSha256:
      '8f46aebe55da1ce4e292df8fb6e7d1f441ec27227119baf03256151db3b31ed8',
  },
  {
    bindingId: 'initial-state-policy',
    relativePath: 'src/machine-axis/m12cInitialStatePolicy.js',
    expectedSha256:
      'c0c6018b5c5748674cb0bbe3ccd34910c47d0acfab8bd1197042c51e3f9ca67e',
  },
  {
    bindingId: 'kibo-axis-scope-policy',
    relativePath: 'src/domain/kiboAxisActionScopePolicy.js',
    expectedSha256:
      '7c6aabeafe0874ba3831ff5a0824feba21c7912e01e2301b077ec1549689115b',
  },
];

export async function createLlmAxisGeneralMechanismKnowledge({
  projectRoot,
  mechanicsPackage,
  pool,
  characters,
  kibos,
} = {}) {
  const sourceBindings = await Promise.all(
    SOURCE_BINDING_DEFINITIONS.map(definition =>
      createSourceBinding(projectRoot, definition)
    )
  );
  const sourceBindingById = new Map(
    sourceBindings.map(binding => [binding.bindingId, binding])
  );
  const tuningMarkProfiles = createTuningMarkProfiles(mechanicsPackage);
  const sourceCharacterIds = new Set(
    characters.flatMap(character => character.sourceCharacterIds ?? [])
  );
  const switchProfiles = createSwitchProfiles({
    mechanicsPackage,
    sourceCharacterIds,
  });
  const resourceEconomy = createResourceEconomy({
    mechanicsPackage,
    characters,
    kibos,
  });
  const generalRules = createGeneralRules({
    mechanicsPackage,
    sourceBindingById,
    tuningMarkProfiles,
    switchProfiles,
  });
  const mechanismIndex = createMechanismIndex({
    characters,
    generalRules,
    tuningMarkProfiles,
    switchProfiles,
    resourceEconomy,
  });
  const mechanismKnowledge = {
    schemaVersion: 1,
    kind: 'azpr-llm-axis-general-mechanism-knowledge',
    generatedFrom: {
      mechanicsPackageId: mechanicsPackage?.packageId ?? null,
      mechanicsPackageHash: mechanicsPackage?.packageHash ?? null,
      poolHash: pool?.poolHash ?? null,
    },
    policy: {
      role: 'candidate-hypothesis-and-planning-only',
      validationAuthority:
        'formal Machine Axis validate/simulate/cycle/kill envelope',
      staleRuleDisposition: 'do-not-use-until-reviewed',
      databaseCorrectnessChecked: false,
    },
    sourceBindings,
    generalRules,
    tuningMarkProfiles,
    switchProfiles,
    resourceEconomy,
  };
  const validation = validateLlmAxisGeneralMechanismKnowledge({
    mechanismKnowledge,
    mechanismIndex,
  });
  return { mechanismKnowledge, mechanismIndex, validation };
}

export function validateLlmAxisGeneralMechanismKnowledge({
  mechanismKnowledge,
  mechanismIndex,
} = {}) {
  const issues = [];
  if (
    mechanismKnowledge?.kind !== 'azpr-llm-axis-general-mechanism-knowledge'
  ) {
    issues.push('mechanism-knowledge-kind-invalid');
  }
  const sourceBindings = mechanismKnowledge?.sourceBindings ?? [];
  for (const binding of sourceBindings) {
    if (binding.status !== 'current-source-bound') {
      issues.push(`mechanism-source-stale:${binding.bindingId}`);
    }
  }
  const rules = mechanismKnowledge?.generalRules ?? [];
  const requiredCategories = new Set([
    'tuning-mark',
    'switch',
    'resource-energy',
    'cycle-closure',
  ]);
  for (const rule of rules) {
    requiredCategories.delete(rule.category);
    if (!text(rule.ruleId)) issues.push('mechanism-rule-id-missing');
    if (!text(rule.humanSummary)) {
      issues.push(`mechanism-rule-summary-missing:${rule.ruleId ?? 'unknown'}`);
    }
    for (const field of ['rules', 'searchUse', 'neverInfer']) {
      if (!Array.isArray(rule[field]) || rule[field].length === 0) {
        issues.push(
          `mechanism-rule-${field}-missing:${rule.ruleId ?? 'unknown'}`
        );
      }
    }
    if (rule.status !== 'current-source-bound') {
      issues.push(`mechanism-rule-stale:${rule.ruleId ?? 'unknown'}`);
    }
  }
  for (const category of requiredCategories) {
    issues.push(`mechanism-category-missing:${category}`);
  }
  const tuningProfiles = mechanismKnowledge?.tuningMarkProfiles ?? [];
  if (tuningProfiles.length === 0) issues.push('tuning-mark-profiles-empty');
  for (const profile of tuningProfiles) {
    if (!text(profile.humanSummary)) {
      issues.push(`tuning-mark-summary-missing:${profile.profileId}`);
    }
  }
  if ((mechanismKnowledge?.switchProfiles ?? []).length === 0) {
    issues.push('switch-profiles-empty');
  }
  if ((mechanismKnowledge?.resourceEconomy?.actorProfiles ?? []).length === 0) {
    issues.push('actor-resource-profiles-empty');
  }
  if ((mechanismKnowledge?.resourceEconomy?.kiboProfiles ?? []).length === 0) {
    issues.push('kibo-resource-profiles-empty');
  }
  if (mechanismIndex?.kind !== 'azpr-llm-axis-mechanism-index') {
    issues.push('mechanism-index-kind-invalid');
  }
  const forbidden = findForbiddenExperienceLeak(mechanismKnowledge);
  issues.push(...forbidden);
  return {
    schemaVersion: 1,
    kind: 'azpr-llm-axis-general-mechanism-validation',
    valid: issues.length === 0,
    issues,
    summary: {
      sourceBindingCount: sourceBindings.length,
      ruleCount: rules.length,
      tuningMarkProfileCount: tuningProfiles.length,
      switchProfileCount: mechanismKnowledge?.switchProfiles?.length ?? 0,
      actorResourceProfileCount:
        mechanismKnowledge?.resourceEconomy?.actorProfiles?.length ?? 0,
      kiboResourceProfileCount:
        mechanismKnowledge?.resourceEconomy?.kiboProfiles?.length ?? 0,
    },
  };
}

async function createSourceBinding(projectRoot, definition) {
  const absolutePath = path.join(projectRoot, definition.relativePath);
  const actualSha256 = await sha256File(absolutePath);
  return {
    ...definition,
    actualSha256,
    status:
      actualSha256 === definition.expectedSha256
        ? 'current-source-bound'
        : 'stale-review-required',
  };
}

function createTuningMarkProfiles(mechanicsPackage) {
  return (mechanicsPackage?.tuningMechanicsCatalog?.profiles ?? [])
    .filter(profile => profile.applied === true)
    .map(profile => {
      const heldName = profile.heldEffect?.name ?? '持有增益/附伤';
      const overlimitName = profile.overlimitExtra?.name ?? '超限附加效果';
      const coefficient = numberOrNull(
        profile.overlimitDamage?.coefficientPerConsumedMark
      );
      return {
        profileId: `tuning-mark:${profile.key}`,
        profileKey: profile.key,
        element: profile.element,
        markId: profile.markId,
        maxStacks: profile.maxStacks,
        layerDurationMs: profile.layerDurationMs,
        heldReadyMs: profile.heldReadyMs,
        heldEffect: profile.heldEffect ?? null,
        overlimitDamageCoefficientPerConsumedMark: coefficient,
        overlimitExtra: profile.overlimitExtra ?? null,
        sourceIdentity: profile.sourceIdentity ?? null,
        status: profile.status ?? null,
        humanSummary: `${profile.element}调谐印记（markId=${profile.markId}）最多${profile.maxStacks}层；真实获得会刷新共享衰减计时，之后每${formatSeconds(profile.layerDurationMs)}衰减1层。持有收益：${heldName}；超限按消耗层数结算${coefficient == null ? '' : `（基础系数 ${coefficient}/层）`}，并触发${overlimitName}。`,
      };
    });
}

function createSwitchProfiles({ mechanicsPackage, sourceCharacterIds }) {
  return (mechanicsPackage?.switchTriggerCatalog?.profiles ?? [])
    .filter(profile => sourceCharacterIds.has(Number(profile.ownerId)))
    .map(profile => ({
      profileId: profile.profileIdentity,
      ownerId: profile.ownerId,
      ownerName: profile.ownerName,
      triggerPhase: profile.triggerPhase,
      triggerLabel: profile.triggerLabel,
      sourceSkillId: profile.sourceSkillId,
      controlSkillId: profile.controlSkillId,
      triggerFrameOffset: profile.triggerFrameOffset,
      manualReleaseStatus: profile.manualReleaseStatus,
      mechanicsClassification: profile.mechanicsClassification,
      mechanicsReasons: profile.mechanicsReasons ?? [],
      resolutionStatus: profile.resolutionStatus,
      sourceIdentity: profile.sourceIdentity,
      applied: profile.applied === true,
      humanSummary: `${profile.ownerName}在${profile.triggerLabel}时自动触发星携技能 ${profile.sourceSkillId}；该技能为 ${profile.manualReleaseStatus}，不能当作普通手动技能重复排入。实际尾包、占用和结算顺序仍以 formal runtime proof 为准。`,
    }));
}

function createResourceEconomy({ mechanicsPackage, characters, kibos }) {
  const actorProfileById = new Map(
    (mechanicsPackage?.staticPropertyCatalog?.actor?.profiles ?? []).map(
      profile => [Number(profile.characterId), profile]
    )
  );
  const kiboProfileById = new Map(
    (mechanicsPackage?.staticPropertyCatalog?.kibo?.profiles ?? []).map(
      profile => [Number(profile.kiboId), profile]
    )
  );
  const actorMultiplier = Number(
    mechanicsPackage?.spUnitContract?.actor?.maxSpGrowthMultiplier ?? 100
  );
  const kiboMultiplier = Number(
    mechanicsPackage?.spUnitContract?.kibo?.maxSpGrowthMultiplier ?? 100
  );
  const actorProfiles = characters.flatMap(character =>
    (character.sourceCharacterIds ?? []).map(ownerId =>
      createResourceProfile({
        profileId: `actor-sp:${ownerId}`,
        ownerKind: 'actor',
        ownerId,
        ownerName: character.name,
        attributeRows: actorProfileById.get(Number(ownerId))
          ?.templateAttributes,
        maximumSpMultiplier: actorMultiplier,
        sourceIdentity: actorProfileById.get(Number(ownerId))?.sourceIdentity,
      })
    )
  );
  const kiboProfiles = kibos.map(kibo =>
    createResourceProfile({
      profileId: `kibo-energy:${kibo.kiboId}`,
      ownerKind: 'kibo',
      ownerId: Number(kibo.kiboId),
      ownerName: kibo.name,
      attributeRows: kiboProfileById.get(Number(kibo.kiboId))
        ?.speciesAttributes,
      maximumSpMultiplier: kiboMultiplier,
      sourceIdentity: kiboProfileById.get(Number(kibo.kiboId))?.sourceIdentity,
    })
  );
  return {
    valueUnit:
      mechanicsPackage?.spUnitContract?.valueUnit ?? 'absolute-sp-points',
    fixedStepMs: mechanicsPackage?.spUnitContract?.recovery?.fixedStepMs ?? 100,
    attributeRatioDivisor:
      mechanicsPackage?.spUnitContract?.recovery?.attributeRatioDivisor ??
      10_000,
    actorProfiles,
    kiboProfiles,
  };
}

function createResourceProfile({
  profileId,
  ownerKind,
  ownerId,
  ownerName,
  attributeRows,
  maximumSpMultiplier,
  sourceIdentity,
}) {
  const byId = new Map(
    (attributeRows ?? []).map(row => [Number(row.id), Number(row.value)])
  );
  const maximumSp = (byId.get(6) ?? 0) * maximumSpMultiplier;
  const foreground = ratio(byId.get(110));
  const background = ratio(byId.get(226));
  return {
    profileId,
    ownerKind,
    ownerId,
    ownerName,
    maximumSp,
    foregroundAutoSpPerSecondBase: foreground,
    backgroundAutoSpPerSecondBase: background,
    spGetUpBase: ratio(byId.get(105)),
    spRetAutoBase: ratio(byId.get(227)),
    spGetUpAttackBase: ratio(byId.get(228)),
    sourceIdentity: sourceIdentity ?? null,
    humanSummary: `${ownerName}的${ownerKind === 'kibo' ? '奇波能量' : '角色SP'}上限为${maximumSp}；基础自动回复为前台${foreground}/秒、后台${background}/秒。装备、Buff、SPGETUP/SPRET_AUTO 会改变实际值，且达到上限后的回复会被截断。`,
  };
}

function createGeneralRules({
  mechanicsPackage,
  sourceBindingById,
  tuningMarkProfiles,
  switchProfiles,
}) {
  return [
    createRule({
      ruleId: 'rule-tuning-mark-lifecycle-v1',
      category: 'tuning-mark',
      title: '调谐印记共享衰减与超限消费',
      sourceBindingIds: ['tuning-mark-runtime'],
      sourceBindingById,
      humanSummary: `当前机制包包含${tuningMarkProfiles.length}类元素印记。每类独立计层，默认上限5层；真实获得刷新一个共享衰减计时，计时到期后每20秒减少1层。持有印记与超限消费是两套收益，超限还会按元素触发不同附加效果。`,
      rules: [
        '印记按 markId/element 分池，不把不同元素层数混在一起。',
        '真实获得在上限处可以刷新共享衰减计时；消费与自然衰减不会伪造新的获得事件。',
        '持有收益、超限基础伤害和元素附加效果分别读取当前 tuningMarkProfiles。',
        '动作描述里出现印记不等于当前场景可达，必须由实际 action resolution 产生 acquire/consume 事务。',
      ],
      searchUse: [
        '排轴前先列出每圈获得、消费、自然衰减和边界剩余层数。',
        '把印记来源放在需要持有增益或超限爆发之前，并为20秒共享衰减留出边界余量。',
      ],
      neverInfer: [
        '技能文本写有印记即可在 formal 场景触发。',
        '循环末层数相同就代表 pending decay timer 也闭合。',
      ],
    }),
    createRule({
      ruleId: 'rule-switch-trigger-semantics-v1',
      category: 'switch',
      title: '入场/退场星携只由切人触发',
      sourceBindingIds: ['initial-state-policy'],
      sourceBindingById,
      humanSummary: `当前正式对象中发现${switchProfiles.length}条切人触发配置。on-enter 在进入前台时触发，on-exit 在离开前台时触发；这些动作标记为 switch-trigger-only，不能再作为普通手动技能安排。初始0F前台不免费触发入场星携。`,
      rules: [
        '每名角色的 triggerPhase/sourceSkillId 读取 switchProfiles，不按角色定位猜测。',
        '切人动作、触发星携和同帧其他动作必须有确定性 source order。',
        '触发动作的实际 occupancy、packet 和状态事务仍由 formal runtime 解析。',
      ],
      searchUse: [
        '设计轮换前先标出每次 switch 会附带的 on-exit/on-enter 动作和资源变化。',
        '把自动星携的占用与尾包计入窗口，避免把同一时段重复塞入角色动作。',
      ],
      neverInfer: [
        '初始前台等价于执行了一次 on-enter。',
        '星携描述完整就代表所有尾包都能跨切换结算。',
      ],
    }),
    createRule({
      ruleId: 'rule-switch-exit-tail-settlement-v2',
      category: 'switch',
      title: '切人边界的角色与奇波尾包处理',
      sourceBindingIds: ['switch-exit-tail-runtime', 'kibo-axis-scope-policy'],
      sourceBindingById,
      humanSummary:
        '角色切出时，边界前已结算或已物化的效果可以继续；有明确 projectile launch/materialization，或明确由单一 landed-hit 帧生成的 bulletElements 弹体，在物化后可继续完整生命周期。物化前的未来 owner-bound 角色包会取消，物化帧与切人同帧且没有 phase/source-order 证据时 fail closed。奇波 signature/break 的 Fluent 行为先完成、切人行为排队，因此其已知未来包可保留。',
      rules: [
        'actor 与 kibo 使用不同的 switch-exit tail policy。',
        '不能仅凭动作 duration 判断尾包保留；必须检查 runtime-selected packet disposition。',
        'bulletElements 标签本身不证明脱手；只有明确 projectile launch/materialization，或 applied landed-hit-cardinality 且只有一个触发帧的生成弹体，才具备可验证物化谱系。',
        '切人在物化帧之前会取消未来角色包；恰好同帧且缺少 packet phase/source order 时返回 actor-switch-exit-tail-order-unresolved。',
        '当前 Kibo 轴面只包含 signature/break，自主 normal/active 不由本规则重新准入。',
      ],
      searchUse: [
        '可尝试把奇波 signature 放在切人前启动以利用跨切换结算，但必须错开同帧顺序并验证完整 packet。',
        '角色 projectile、蓄力释放或命中后生成的长尾技能靠近切人时，先检查 packetEvidence.materializationKind/materializationFrame，再把切人放在确定物化帧之后并验证 switchExitTailSettlement。',
        '遇到 actor-switch-exit-tail-order-unresolved 时先移动切人帧或补来源顺序，不把动作 occupancy 结束误当成弹体已物化。',
      ],
      neverInfer: [
        '所有 bulletElements 或所有角色尾包都会跨切换保留。',
        '动作 occupancy 已结束就代表所有弹体和命中生成对象已经物化。',
        '所有奇波动作都能跨切换。',
      ],
    }),
    createRule({
      ruleId: 'rule-sp-auto-hit-and-sharing-v1',
      category: 'resource-energy',
      title: '自动回能、命中回能与队伍共享',
      sourceBindingIds: ['sp-formula-runtime', 'combat-resource-runtime'],
      sourceBindingById,
      humanSummary:
        '角色与奇波每100ms按前台/后台基础速率自动回能；自动回复受 SPGETUP 与 SPRET_AUTO 影响。角色命中回能受 SPGETUP 与 SPGETUP_ATK 影响，来源角色获得100%、其他角色各获得50%；petRecoverSP 会给所有奇波各100%共享回复。所有回复都受各自上限截断。',
      rules: [
        '技能消耗与回复使用 absolute SP points，不使用旧的0..1归一值。',
        '自动回复公式与命中回复公式使用不同修正项。',
        '命中回复受 DamageElement 的 recover interval 限制，同一 interval identity 内不能无限触发。',
        'direct-sp、套装和技能资源事务仍按自己的 target/shareType 处理，需查 spIndex 与 formal trace。',
      ],
      searchUse: [
        '先按角色前后台驻场时间计算基础自动回能，再叠加实际命中次数、共享比例与直接事务。',
        '检查施放时点是否已达到成本，而不只看循环终点总盈余；把达到上限后的溢出视为浪费。',
      ],
      neverInfer: [
        '装备文字里的回能一定作用于所有资源通道。',
        '循环结束SP不下降就说明大招施放时点一定有足够SP。',
      ],
    }),
    createRule({
      ruleId: 'rule-cycle-eventual-periodic-operation-and-metrics-v4',
      category: 'cycle-closure',
      title: '循环操作可持续性与最终指标周期',
      sourceBindingIds: [
        'cycle-boundary-runtime',
        'cycle-period-runtime',
        'optimization-diagnostics-runtime',
        'initial-state-policy',
      ],
      sourceBindingById,
      humanSummary:
        '正式循环把 authored loop 视为固定时序输入词，而不是要求每一圈恰好回到相同 Buff/伤害相位。核心自适应重放4/8/12圈，自动剔除 transient，并分别证明输入始终解析为相同合法动作、资源不净亏、逐圈指标进入最终周期、完整结算状态按同一周期复现。指标签名去除 replay 圈实例前缀并把 synthetic hit 绝对时钟投影为循环内相对帧；稳定周期可为多圈，正式每圈值取完整周期总量的平均。',
      rules: [
        'operationPeriod 要求所有重复输入可执行，并按同一相对相位解析成相同 public/control/subskill/实际普攻形态；任何后续圈 CD、占用、切人或 chain 失败都拒绝。',
        'resourcePeriod 独立检查角色SP、奇波能量和特殊资源在稳定周期内不净亏，且每次施放帧仍必须支付成本。',
        'metricPeriod 自动识别 transient、最小周期和确认次数；一次性暖机伤害不进入正式平均，2/3交替周期按2.5计。',
        'metricPeriod 使用 cycle-local semantic identity：同 phase 的 cycle-N 派生 action 与 held/overlimit synthetic hit 按来源和循环内相对帧比较；来源、相位、数值或结算不同仍保持不同签名。',
        'scoreStatePeriod 保留会影响未来结算的 cooldown/effect/印记/敌人/pending 状态周期证明，不能只凭连续几个相同伤害数字宣称长期稳定。',
        'cycle-phase identity 仍绑定相对帧、owner、public action、resolved control/subskill/semantic variant、实际普攻形态和可用 hit；相邻圈实例 ID 只通过该唯一映射折叠。',
        '伤害、命中、回能和印记等可加量按周期圈数平均；占比、利用率和覆盖率用整个稳定周期的总分子/总分母计算。',
      ],
      searchUse: [
        '先写最短且完整的重复操作，不复制同相位暖机圈、不为 Buff 清空而旋转边界；直接读取 stabilization 的 transient 与稳定周期。',
        '末段 reopen 可直接接下一轮输入，动作或尾包也可跨 authored 边界；真实 replay 若产生 occupancy/readiness/form 冲突会自行拒绝。',
        '只有 operation/resource proof 失败时调整动作预算；只有 metric/score-state proof 超出 bounded horizon 时再研究持续效果或扩大显式周期。',
      ],
      neverInfer: [
        '前两圈动作可执行或伤害相同就代表能无限重复；真实反例可能在更晚的充能/CD周期出现。',
        '所有 Buff/pending 差异都可忽略；它们可以不按单圈相等，但仍须进入最终 score-state 周期。',
        '为了得到 closed 必须手工复制暖机圈、设置同相位初始印记或把 loop 展开成超循环。',
        'simulate PASS、最终层数相同或 operationPeriod 单独通过就等价于正式 cycle score。',
      ],
    }),
  ];
}

function createRule({
  ruleId,
  category,
  title,
  sourceBindingIds,
  sourceBindingById,
  humanSummary,
  rules,
  searchUse,
  neverInfer,
}) {
  const stale = sourceBindingIds.some(
    id => sourceBindingById.get(id)?.status !== 'current-source-bound'
  );
  return {
    ruleId,
    category,
    title,
    status: stale ? 'stale-review-required' : 'current-source-bound',
    humanSummary,
    rules,
    searchUse,
    neverInfer,
    applicability: {
      scenarioPolicyIds: ['m12c-zero-distance-passive-boss-v1'],
      objectives: [
        'cycle-dps-no-toughness',
        'cycle-dps-with-toughness',
        'fastest-kill',
      ],
    },
    sourceBindingIds,
  };
}

function createMechanismIndex({
  characters,
  generalRules,
  tuningMarkProfiles,
  switchProfiles,
  resourceEconomy,
}) {
  const byCategory = {};
  for (const rule of generalRules) {
    (byCategory[rule.category] ??= []).push(rule.ruleId);
  }
  const byOptimizationObject = Object.fromEntries(
    characters.map(character => {
      const ids = new Set((character.sourceCharacterIds ?? []).map(Number));
      return [
        character.optimizationObjectId,
        {
          sharedRuleIds: generalRules.map(rule => rule.ruleId),
          switchProfileIds: switchProfiles
            .filter(profile => ids.has(Number(profile.ownerId)))
            .map(profile => profile.profileId),
          actorResourceProfileIds: resourceEconomy.actorProfiles
            .filter(profile => ids.has(Number(profile.ownerId)))
            .map(profile => profile.profileId),
          tuningMarkProfileIds: tuningMarkProfiles.map(
            profile => profile.profileId
          ),
          kiboResourceLookup:
            '选择奇波后按 mechanismKnowledge.resourceEconomy.kiboProfiles[ownerId] 查询',
        },
      ];
    })
  );
  return {
    schemaVersion: 1,
    kind: 'azpr-llm-axis-mechanism-index',
    byCategory,
    byKeyword: {
      印记: byCategory['tuning-mark'] ?? [],
      调谐: byCategory['tuning-mark'] ?? [],
      切人: byCategory.switch ?? [],
      入场: byCategory.switch ?? [],
      退场: byCategory.switch ?? [],
      回能: byCategory['resource-energy'] ?? [],
      SP: byCategory['resource-energy'] ?? [],
      能量: byCategory['resource-energy'] ?? [],
      闭环: byCategory['cycle-closure'] ?? [],
    },
    byOptimizationObject,
  };
}

function findForbiddenExperienceLeak(value) {
  const issues = [];
  const forbiddenKey =
    /^(?:score|rank|cutoff|candidateId|resultId|buildHash|axisHash)$/i;
  const forbiddenPath =
    /work[\\/]+m12-c[\\/]+m12c-(?:llm|ai-guided)|checkpoint|result\.json/i;
  const walk = (node, pathParts = []) => {
    if (Array.isArray(node)) {
      node.forEach((entry, index) => walk(entry, [...pathParts, index]));
      return;
    }
    if (!node || typeof node !== 'object') {
      if (typeof node === 'string' && forbiddenPath.test(node)) {
        issues.push(`mechanism-history-leak:${pathParts.join('.')}`);
      }
      return;
    }
    for (const [key, entry] of Object.entries(node)) {
      if (forbiddenKey.test(key)) {
        issues.push(
          `mechanism-forbidden-field:${[...pathParts, key].join('.')}`
        );
      }
      walk(entry, [...pathParts, key]);
    }
  };
  walk(value);
  return issues;
}

async function sha256File(file) {
  const content = await fs.readFile(file);
  return createHash('sha256').update(content).digest('hex');
}

function ratio(value) {
  return Math.round(((Number(value) || 0) / 10_000) * 1e8) / 1e8;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatSeconds(ms) {
  return `${Math.round((Number(ms) / 1000) * 1000) / 1000}秒`;
}

function text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}
