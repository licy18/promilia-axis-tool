import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  resolveVerifiedChargedInputAuthority,
  getConservativeChargedInputDelayFrames,
  createVerifiedChargedInputScheduling,
} from '../src/domain/verifiedChargedInputAuthority.js';
import {
  bindClientActionDraft,
  createInstalledActionBindings,
  verifyRuntimeExecution,
} from './bind-client-action-draft.mjs';
import {
  ensureIsolatedNewOutput,
  isWithinPath,
  resolveClientInput,
} from './client-action-runtime.mjs';

// Each probe starts from a fresh copy of the caller's explicit scenario. Values
// belonging to a replaced owner cannot be carried into a different character.
export function instantiateCoverageScenario(
  template,
  candidate,
  initialKiboEnergy = null
) {
  const result = structuredClone(template);
  const scenario = result.scenario ?? result;
  if (scenario.team?.length !== 3 || scenario.fps !== 60)
    throw new Error(
      'Coverage requires an explicit three-actor 60 FPS scenario'
    );
  const matching = scenario.team.filter(slot =>
    candidate.ownerKind === 'actor'
      ? slot.characterId === candidate.ownerId
      : slot.loadout?.kiboId === candidate.ownerId
  );
  if (matching.length > 1)
    throw new Error('Coverage owner occurs more than once');
  const slot = matching[0] ?? scenario.team[0];
  const originalTeamOrder = scenario.team.map(member => member.slotId);
  // Probe each owner as controlled; preserve any explicit initial runtime state.
  if (
    !Object.keys(scenario.initialRuntimeState ?? {}).length &&
    scenario.team[0] !== slot
  )
    scenario.team = [slot, ...scenario.team.filter(member => member !== slot)];
  const before = structuredClone(slot);
  if (
    candidate.ownerKind === 'actor' &&
    slot.characterId !== candidate.ownerId
  ) {
    slot.characterId = candidate.ownerId;
    slot.cultivation = {};
    slot.loadout =
      slot.loadout?.kiboId == null ? {} : { kiboId: slot.loadout.kiboId };
  } else if (
    candidate.ownerKind === 'kibo' &&
    slot.loadout?.kiboId !== candidate.ownerId
  ) {
    slot.loadout = { ...slot.loadout, kiboId: candidate.ownerId };
  }
  const changed =
    before.characterId !== slot.characterId ||
    before.loadout?.kiboId !== slot.loadout?.kiboId;
  // Do not interpret arbitrary initial-state fields or rewrite identities inside them.
  if (changed && Object.keys(scenario.initialRuntimeState ?? {}).length)
    throw new Error(
      'Use an empty initialRuntimeState when substituting coverage owners; provide a specific case for stateful probes'
    );
  if (
    candidate.switchTriggerPhase === 'on-enter' &&
    !Object.keys(scenario.initialRuntimeState ?? {}).length &&
    scenario.team[0] === slot
  ) {
    const other = scenario.team.find(member => member !== slot);
    scenario.team = [
      other,
      ...scenario.team.filter(member => member !== other),
    ];
  }
  if (initialKiboEnergy != null) {
    if (
      !Number.isFinite(initialKiboEnergy) ||
      initialKiboEnergy < 0 ||
      initialKiboEnergy > 100
    )
      throw new Error(
        'Explicit CB2 diagnostic Kibo energy must be between 0 and 100'
      );
    if (Object.keys(scenario.initialRuntimeState ?? {}).length)
      throw new Error(
        'Explicit diagnostic Kibo energy requires empty initialRuntimeState'
      );
    scenario.initialRuntimeState = {
      kiboEnergyBySlot: scenario.team
        .filter(member => member.loadout?.kiboId != null)
        .map(member => ({
          slotId: member.slotId,
          actorId: `actor-${member.characterId}`,
          characterId: member.characterId,
          kiboId: member.loadout.kiboId,
          currentValue: initialKiboEnergy,
          maxValue: 100,
        })),
    };
  }
  return {
    template: result,
    substitution: {
      slotId: slot.slotId,
      before,
      after: structuredClone(slot),
      originalTeamOrder,
      teamOrder: scenario.team.map(member => member.slotId),
      policy:
        candidate.switchTriggerPhase === 'on-enter'
          ? 'probe-owner-enters-from-another-controlled-slot'
          : 'probe-owner-first-when-no-initial-runtime-state',
    },
  };
}

export function planCoverageDraft({
  owner,
  formId,
  candidate,
  bindings,
  runtime,
  template = null,
  parryEventFrame = null,
}) {
  const forms = new Map(runtime.forms.map(form => [form.id, form]));
  if (candidate.actionKind === 'perfect-parry' && parryEventFrame != null) {
    if (!Number.isInteger(parryEventFrame) || parryEventFrame < 0)
      return {
        draft: null,
        issues: [{ code: 'source-parry-event-frame-invalid' }],
      };
    return {
      draft: {
        kind: 'azpr-client-action-draft',
        actions: [
          {
            kind: 'scenario-event',
            eventType: 'successful-parry',
            startFrame: parryEventFrame,
          },
          { owner, form: formId, startFrame: parryEventFrame },
        ],
      },
      issues: [],
    };
  }
  if (candidate.actionKind === 'star-carry') {
    if (
      !template ||
      !['on-enter', 'on-exit'].includes(candidate.switchTriggerPhase)
    )
      return {
        draft: null,
        issues: [{ code: 'source-switch-context-required' }],
      };
    let prepared;
    try {
      prepared = instantiateCoverageScenario(template, candidate).template;
    } catch (error) {
      return {
        draft: null,
        issues: [
          { code: 'source-switch-scenario-unresolved', message: error.message },
        ],
      };
    }
    const scenario = prepared.scenario ?? prepared;
    const slot = scenario.team.find(
      member => member.characterId === candidate.ownerId
    );
    const from = scenario.team[0];
    const to =
      candidate.switchTriggerPhase === 'on-enter'
        ? slot
        : scenario.team.find(member => member !== slot);
    if (
      from === to ||
      (candidate.switchTriggerPhase === 'on-exit' && from !== slot)
    )
      return {
        draft: null,
        issues: [{ code: 'source-switch-control-context-unresolved' }],
      };
    return {
      draft: {
        kind: 'azpr-client-action-draft',
        actions: [
          {
            kind: 'switch',
            owner: `hero:${from.characterId}`,
            targetOwner: `hero:${to.characterId}`,
            startFrame: 0,
          },
        ],
      },
      issues: [],
    };
  }
  if (
    candidate.actionKind === 'star-combo' ||
    (candidate.ownerKind === 'kibo' && candidate.actionKind === 'break')
  ) {
    if (!template)
      return { draft: null, issues: [{ code: 'joint-scenario-required' }] };
    let prepared;
    try {
      prepared = instantiateCoverageScenario(template, candidate).template;
    } catch (error) {
      return {
        draft: null,
        issues: [{ code: 'joint-scenario-unresolved', message: error.message }],
      };
    }
    const scenario = prepared.scenario ?? prepared;
    const slot = scenario.team.find(member =>
      candidate.ownerKind === 'actor'
        ? member.characterId === candidate.ownerId
        : member.loadout?.kiboId === candidate.ownerId
    );
    const partnerOwner =
      candidate.ownerKind === 'actor'
        ? `kibo:${slot?.loadout?.kiboId}`
        : `hero:${slot?.characterId}`;
    const partnerKind =
      candidate.ownerKind === 'actor' ? 'break' : 'star-combo';
    const partners = [...bindings].filter(
      ([key, values]) =>
        key.startsWith(partnerOwner + '|') &&
        values.length === 1 &&
        values[0].actionKind === partnerKind &&
        forms.has(key.split('|')[1])
    );
    if (partners.length !== 1)
      return {
        draft: null,
        issues: [
          {
            code: 'joint-partner-source-unresolved',
            partnerOwner,
            candidateCount: partners.length,
          },
        ],
      };
    const target = { owner, form: formId, startFrame: 0 };
    const partner = {
      owner: partnerOwner,
      form: partners[0][0].split('|')[1],
      startFrame: 0,
    };
    // Adjacent source order, same actor/loadout and frame are checked by the core.
    return {
      draft: {
        kind: 'azpr-client-action-draft',
        actions:
          candidate.ownerKind === 'actor'
            ? [target, partner]
            : [partner, target],
      },
      issues: [],
    };
  }
  if (candidate.actionKind === 'charged-attack') {
    const authority = resolveVerifiedChargedInputAuthority({
      ownerId: candidate.ownerId,
      controlSkillId: Number(
        (candidate.chargingSourceForm ?? formId).split(':')[0]
      ),
    });
    if (
      !authority?.applied ||
      (authority.compositeChargingRelease &&
        candidate.releaseInputFrame == null)
    )
      return {
        draft: null,
        issues: [
          {
            code: authority?.compositeChargingRelease
              ? 'charged-release-context-required'
              : 'charged-input-mechanism-unavailable',
          },
        ],
      };
    const schedule = createVerifiedChargedInputScheduling({
      executionFrame: getConservativeChargedInputDelayFrames(60),
      frameRate: 60,
    });
    return {
      draft: {
        kind: 'azpr-client-action-draft',
        actions: [
          {
            owner,
            form: candidate.chargingSourceForm ?? formId,
            ...(candidate.releaseInputFrame == null
              ? {}
              : { releaseInputFrame: candidate.releaseInputFrame }),
            startFrame: schedule.executionFrame,
            physicalInput: {
              mode: 'hold',
              pressFrame: schedule.pressFrame,
              releaseFrame: null,
              executionFrame: schedule.executionFrame,
              sourceKind: 'installed-runtime-diagnostic-prehold',
            },
          },
        ],
      },
      issues: [],
    };
  }
  if (candidate.sequenceIndex == null)
    return {
      draft: {
        kind: 'azpr-client-action-draft',
        actions: [{ owner, form: formId, startFrame: 0 }],
      },
      issues: [],
    };
  const eligible = new Map(
    [...bindings]
      .filter(
        ([key, values]) =>
          key.startsWith(owner + '|') &&
          values.length === 1 &&
          values[0].mappingIdentity === candidate.mappingIdentity &&
          values[0].actionKind === 'normal-attack'
      )
      .map(([key, values]) => [key.split('|')[1], values[0]])
  );
  const roots = [...eligible].filter(([, value]) => value.sequenceIndex === 1);
  if (roots.length !== 1)
    return {
      draft: null,
      issues: [{ code: 'normal-prefix-binding-unresolved', sequence: 1 }],
    };
  const first = roots[0][0];
  if (!forms.has(first))
    return {
      draft: null,
      issues: [{ code: 'normal-prefix-source-missing', form: first }],
    };
  const queue = [[{ owner, form: first, startFrame: 0 }]];
  const visited = new Set([first]);
  // Reachability over declared input edges, not numeric adjacency or damage optimization.
  // A context-dependent edge is never admitted by this graph traversal.
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const actions = queue[cursor];
    const previous = forms.get(actions.at(-1).form);
    if (previous.id === formId)
      return {
        draft: { kind: 'azpr-client-action-draft', actions },
        issues: [],
      };
    const edges = previous.inputWindows
      .filter(
        w =>
          w.inputSchedulingReady &&
          w.targetControlSkillId != null &&
          w.allowedInputCommands.includes('normal-attack')
      )
      .slice()
      .sort(
        (a, b) =>
          Number(a.inputSemantics === 'immediate-interrupt') -
            Number(b.inputSemantics === 'immediate-interrupt') ||
          a.startFrame - b.startFrame ||
          String(a.id).localeCompare(String(b.id))
      );
    for (const edge of edges) {
      const next = `${edge.targetControlSkillId}:${edge.targetSubSkillIndex}`;
      if (visited.has(next) || !eligible.has(next) || !forms.has(next))
        continue;
      // Other CastSkill phases need their own input/state context, not a shortcut normal prefix.
      if (
        edge.inputSemantics === 'immediate-interrupt' &&
        eligible.get(next).sequenceIndex !==
          eligible.get(previous.id).sequenceIndex + 1
      )
        continue;
      const resolved = resolveClientInput({
        form: previous,
        targetFormId: next,
        inputFrame: edge.startFrame,
        inputCommand: 'normal-attack',
      });
      if (resolved.status !== 'resolved') continue;
      visited.add(next);
      queue.push([
        ...actions,
        {
          owner,
          form: next,
          input: { actionIndex: actions.length - 1, frame: edge.startFrame },
        },
      ]);
    }
  }
  return {
    draft: null,
    issues: [
      {
        code: 'normal-prefix-input-unresolved',
        form: formId,
        reachableForms: [...visited],
      },
    ],
  };
}

export function assessCoverageSimulation(binding, simulation) {
  const issues = verifyRuntimeExecution(binding, simulation);
  const totals = simulation.evaluation?.totals;
  return {
    status: issues.length ? 'runtime-rejected' : 'replayed',
    issues,
    totals,
    runnability:
      simulation.validation?.classification?.runnabilityStatus ?? null,
    evidenceStatus:
      simulation.validation?.classification?.evidenceStatus ?? null,
    clientParityVerified: false,
  };
}

export function summarizeCoverage(rows) {
  const statuses = {},
    owners = {},
    reasons = {};
  for (const row of rows) {
    statuses[row.status] = (statuses[row.status] ?? 0) + 1;
    const owner = (owners[row.owner] ??= {
      name: row.ownerName,
      rows: 0,
      replayed: 0,
      statuses: {},
    });
    owner.rows++;
    owner.replayed += Number(row.status === 'replayed');
    owner.statuses[row.status] = (owner.statuses[row.status] ?? 0) + 1;
    for (const code of new Set((row.issues ?? []).map(issue => issue.code)))
      reasons[code] = (reasons[code] ?? 0) + 1;
  }
  return {
    rows: rows.length,
    coreProbeCount: rows.filter(row => row.seconds != null).length,
    replayedWithAssumptions: rows.filter(
      row =>
        row.status === 'replayed' &&
        row.runnability === 'runnable-with-assumptions'
    ).length,
    statuses,
    owners,
    reasons,
    allSelectedRecordsReplayed:
      rows.length > 0 && rows.every(row => row.status === 'replayed'),
    clientParityVerified: false,
    scope:
      'source-owner-form-probes-under-explicit-scenario-not-all-gameplay-contexts',
  };
}

export function renderCoverageMarkdown(result) {
  const summary = result.summary;
  const clean = value =>
    String(value ?? '')
      .replaceAll('|', '\\|')
      .replace(/[\r\n]/g, ' ');
  return [
    '# 客户端动作批量诊断',
    '',
    `本次检查 ${summary.rows} 条 owner/form 记录；有效结果中 ${summary.coreProbeCount ?? result.rows.filter(row => row.seconds != null).length} 条进入核心，${summary.statuses.replayed ?? 0} 条在指定场景完成回放。各分轮耗时合计 ${result.seconds ?? '?'} 秒。`,
    '',
    '**来源记录包含未公开、被动、派生及奇波自动动作；不是公开可排轴动作的总数。回放成功也不证明客户端实测一致或所有状态分支正确。**',
    '',
    `场景：${clean(result.sourceScenario)}；显式初始奇波能量：${result.initialKiboEnergy ?? '未覆盖场景状态'}。`,
    ...(result.parryEventFrame == null
      ? []
      : [
          `成功招架事件由调用方显式指定在 ${result.parryEventFrame}F；只为完美招架专项提供同帧场景条件，不代表客户端实测。`,
        ]),
    '',
    '## 状态计数',
    '',
    '| 状态 | 数量 |',
    '| --- | ---: |',
    ...Object.entries(summary.statuses).map(
      ([status, count]) => `| ${status} | ${count} |`
    ),
    '',
    '## 共用缺口',
    '',
    '同一记录可能有多个原因，下列数量不能相加作为失败总数。',
    '',
    '| 原因 | 涉及记录 |',
    '| --- | ---: |',
    ...Object.entries(summary.reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => `| ${clean(reason)} | ${count} |`),
    '',
    '## 逐角色与奇波',
    '',
    '| 来源 owner | 名称 | 检查记录 | 已回放 | 其他状态 |',
    '| --- | --- | ---: | ---: | --- |',
    ...Object.entries(summary.owners).map(
      ([key, owner]) =>
        `| ${clean(key)} | ${clean(owner.name)} | ${owner.rows} | ${owner.replayed} | ${Object.entries(
          owner.statuses
        )
          .filter(([status]) => status !== 'replayed')
          .map(([status, n]) => `${status}: ${n}`)
          .join('；')} |`
    ),
    '',
    '## 定位与复跑',
    '',
    '`coverage.json` 中可按 owner/form 查询 case ID；`cases/case-xxxxx.json` 保存 draft、实际使用的完整 axis、输入关系和失败诊断，返回的完整核心 trace 保存在同名 `.simulation.json.gz`。',
    '',
    '使用 `client:coverage --owners hero:101003 --forms 10100304:0` 可只复跑指定记录；普攻仍自动带上完整前缀。复跑始终读取当前输入和代码。',
    '',
    '缺失来源、无映射、前置未解和核心拒绝分别保留；不能删除这些记录后宣称全角色全动作可用。',
    '',
  ].join('\n');
}

export async function runActionCoverage({
  runtime,
  owners,
  mechanicsPackage,
  template,
  simulate,
  initialKiboEnergy = null,
  parryEventFrame = null,
  ownerFilter = [],
  formFilter = [],
  onResult = async () => {},
}) {
  const bindings = createInstalledActionBindings(mechanicsPackage);
  const formIds = new Set(runtime.forms.map(form => form.id));
  const rows = [];
  for (const owner of owners) {
    if (ownerFilter.length && !ownerFilter.includes(owner.key)) continue;
    const reachable = new Set(owner.forms);
    for (const key of bindings.keys())
      if (key.startsWith(owner.key + '|')) reachable.add(key.split('|')[1]);
    if (!reachable.size) reachable.add(null);
    for (const form of [...reachable].sort()) {
      if (formFilter.length && !formFilter.includes(form)) continue;
      const candidates = bindings.get(`${owner.key}|${form}`) ?? [];
      const row = {
        id: `case-${String(rows.length + 1).padStart(5, '0')}`,
        owner: owner.key,
        ownerName: owner.name,
        sourceReachability: owner.forms.includes(form)
          ? 'source-discovered'
          : 'installed-mapping-only',
        form,
        status: 'unplanned',
        issues: [],
        candidateCount: candidates.length,
        clientParityVerified: false,
      };
      let binding = null,
        simulation = null;
      if (!form || !formIds.has(form)) {
        row.status = 'source-missing';
        row.issues.push({ code: 'source-form-missing' });
      } else if (candidates.length !== 1) {
        row.status = candidates.length
          ? 'binding-ambiguous'
          : 'binding-unavailable';
        row.issues.push({ code: row.status });
      } else {
        row.binding = candidates[0];
        const plan = planCoverageDraft({
          owner: owner.key,
          formId: form,
          candidate: candidates[0],
          bindings,
          runtime,
          template,
          parryEventFrame,
        });
        row.draft = plan.draft;
        row.issues = plan.issues;
        if (!plan.draft) row.status = 'precondition-unresolved';
        else {
          try {
            const scenario = instantiateCoverageScenario(
              template,
              candidates[0],
              initialKiboEnergy
            );
            row.substitution = scenario.substitution;
            binding = bindClientActionDraft({
              runtime,
              draft: plan.draft,
              template: scenario.template,
              mechanicsPackage,
            });
            if (!binding.bound) {
              row.status = 'binding-rejected';
              row.issues = binding.issues;
            } else {
              row.axis = binding.axis;
              const started = performance.now();
              try {
                simulation = await simulate(binding.axis);
                Object.assign(
                  row,
                  assessCoverageSimulation(binding, simulation)
                );
              } catch (error) {
                row.status = 'runtime-rejected';
                row.issues = error.issues?.length
                  ? error.issues
                  : [{ code: 'runtime-error', message: error.message }];
                row.actionLegalityProof = error.actionLegalityProof ?? null;
              }
              row.seconds = Number(
                ((performance.now() - started) / 1000).toFixed(3)
              );
            }
          } catch (error) {
            row.status = 'scenario-unresolved';
            row.issues = [
              { code: 'scenario-instantiation-failed', message: error.message },
            ];
          }
        }
      }
      await onResult(row, { binding, simulation });
      // Keep the summary compact; durable case files contain all reproducible inputs.
      const { axis, draft, substitution, actionLegalityProof, ...summary } =
        row;
      rows.push(summary);
    }
  }
  return {
    kind: 'azpr-client-action-coverage',
    schemaVersion: 1,
    summary: summarizeCoverage(rows),
    filters: { owners: ownerFilter, forms: formFilter },
    ownerSourceIssues: Object.fromEntries(
      owners
        .filter(owner => !ownerFilter.length || ownerFilter.includes(owner.key))
        .filter(owner => owner.sourceIssues?.length)
        .map(owner => [owner.key, owner.sourceIssues])
    ),
    rows,
  };
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function loadCoverageOwners(candidates) {
  candidates = await fs.realpath(candidates);
  const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
  const report = await read(path.join(candidates, 'report.json'));
  if (!['partial', 'complete'].includes(report.status))
    throw new Error('Candidate generation has not finished');
  const catalog = await read(path.join(candidates, 'action-catalog.json'));
  const owners = [];
  for (const item of catalog.owners) {
    const target = await fs.realpath(path.resolve(candidates, item.path));
    if (!isWithinPath(candidates, target)) throw new Error('Unsafe owner path');
    const owner = await read(target);
    owners.push({
      key: owner.key,
      name: owner.name,
      forms: owner.graph.conditionalReachableForms,
      sourceIssues: [...owner.issues, ...(owner.graph.missingControls ?? [])],
    });
  }
  return owners;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let server,
    output,
    completed = 0;
  try {
    const args = process.argv.slice(2),
      options = {};
    for (let i = 0; i < args.length; i += 2) {
      if (
        ![
          '--runtime',
          '--scenario',
          '--out',
          '--initial-kibo-energy',
          '--parry-event-frame',
          '--owners',
          '--forms',
        ].includes(args[i]) ||
        !args[i + 1]
      )
        throw new Error(
          'Use --runtime <action-runtime.json> --scenario <scenario.json> --out <new directory>'
        );
      options[args[i].slice(2)] = [
        '--initial-kibo-energy',
        '--parry-event-frame',
      ].includes(args[i])
        ? Number(args[i + 1])
        : ['--owners', '--forms'].includes(args[i])
          ? args[i + 1]
              .split(',')
              .map(value => value.trim())
              .filter(Boolean)
          : path.resolve(args[i + 1]);
    }
    if (['runtime', 'scenario', 'out'].some(key => !options[key]))
      throw new Error('Missing coverage options');
    const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
    const runtime = await read(options.runtime);
    const packagePath = path.join(
      root,
      'src/data/generated/verified-combat-mechanics-package.json'
    );
    const [template, mechanicsPackage, owners] = await Promise.all([
      read(options.scenario),
      read(packagePath),
      loadCoverageOwners(runtime.sourceCandidates),
    ]);
    output = await ensureIsolatedNewOutput(options.out, [
      options.runtime,
      options.scenario,
      runtime.sourceCandidates,
      packagePath,
    ]);
    if (
      !runtime.profileResolution?.compatible ||
      runtime.profileResolution.profile.installedClientBuild !==
        mechanicsPackage.clientBuild
    )
      throw new Error('Runtime profile does not cover the installed core');
    await fs.mkdir(path.join(output, 'cases'), { recursive: true });
    const write = (name, value) =>
      fs.writeFile(
        path.join(output, name),
        JSON.stringify(value, null, 2) + '\n'
      );
    await write('progress.json', {
      status: 'running',
      completed: 0,
      clientParityVerified: false,
    });
    const started = performance.now();
    // Load the production modules once. No per-character rebuild, generation or
    // authority refresh; each simulate call still creates an isolated battle.
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: false,
      root,
      server: { middlewareMode: true, watch: null },
      appType: 'custom',
    });
    const installer = await server.ssrLoadModule(
      '/src/data/verifiedCombatMechanicsPackage.js'
    );
    installer.installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const { createMachineAxisService } = await server.ssrLoadModule(
      '/src/machine-axis/machineAxisService.js'
    );
    const service = createMachineAxisService();
    const result = await runActionCoverage({
      runtime,
      owners,
      mechanicsPackage,
      template,
      initialKiboEnergy: options['initial-kibo-energy'] ?? null,
      parryEventFrame: options['parry-event-frame'] ?? null,
      ownerFilter: options.owners ?? [],
      formFilter: options.forms ?? [],
      simulate: axis => service.simulate(axis),
      onResult: async (row, { binding, simulation }) => {
        await write(`cases/${row.id}.json`, {
          ...row,
          resolutions: binding?.resolutions ?? [],
        });
        if (simulation)
          await fs.writeFile(
            path.join(output, 'cases', `${row.id}.simulation.json.gz`),
            gzipSync(JSON.stringify(simulation))
          );
        completed++;
        if (completed % 50 === 0) {
          await write('progress.json', { status: 'running', completed });
          console.log(`Coverage: ${completed} source owner/form rows`);
        }
      },
    });
    result.seconds = Number(((performance.now() - started) / 1000).toFixed(3));
    result.sourceRuntime = options.runtime;
    result.sourceScenario = options.scenario;
    result.initialKiboEnergy = options['initial-kibo-energy'] ?? null;
    result.parryEventFrame = options['parry-event-frame'] ?? null;
    await write('coverage.json', result);
    await fs.writeFile(
      path.join(output, 'COVERAGE.md'),
      renderCoverageMarkdown(result)
    );
    await write('progress.json', { status: 'complete', completed });
    await write('report.json', { ...result.summary, seconds: result.seconds });
    console.log(
      JSON.stringify(
        {
          ...result.summary,
          owners: Object.keys(result.summary.owners).length,
          seconds: result.seconds,
        },
        null,
        2
      )
    );
    if (!result.summary.allSelectedRecordsReplayed) process.exitCode = 2;
  } catch (error) {
    if (output && completed >= 0) {
      await fs
        .writeFile(
          path.join(output, 'progress.json'),
          JSON.stringify({
            status: 'failed',
            completed,
            error: error.message,
          }) + '\n'
        )
        .catch(() => {});
    }
    console.error(error.stack);
    process.exitCode = 1;
  } finally {
    await server?.close();
  }
}
