import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyActionInputSemantics,
  resolveActionInputWindow,
} from '../src/domain/actionInputSemantics.js';

export function isWithinPath(parent, target) {
  const relative = path.relative(parent, target);
  return (
    relative === '' ||
    (!path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith('..' + path.sep))
  );
}

async function resolveFuturePath(value) {
  let current = path.resolve(value);
  const tail = [];
  while (true) {
    try {
      return path.join(await fs.realpath(current), ...tail.reverse());
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      tail.push(path.basename(current));
      current = parent;
    }
  }
}

export async function ensureIsolatedNewOutput(output, protectedPaths) {
  output = await resolveFuturePath(output);
  for (const source of protectedPaths) {
    const real = await fs.realpath(source);
    if (
      isWithinPath(output, real) ||
      ((await fs.stat(real)).isDirectory() && isWithinPath(real, output))
    )
      throw new Error('Output overlaps a protected input');
  }
  try {
    if ((await fs.readdir(output)).length)
      throw new Error('Output must be a new empty directory');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return output;
}

export function readEnum(codeIndex, name) {
  const types =
    codeIndex.types?.filter(
      type => type.name === name && type.kind === 'enum'
    ) ?? [];
  if (types.length !== 1)
    throw new Error(
      `Current enum missing or ambiguous: ${name}; refresh client:code`
    );
  const values = {};
  for (const field of types[0].fields ?? []) {
    const match = field.declaration.match(
      /\bconst\s+\S+\s+(\w+)\s*=\s*(-?\d+)\s*;/
    );
    if (match) values[match[1]] = Number(match[2]);
  }
  return values;
}

export function resolveInputProfile(profile, codeIndex, sourcePackages) {
  const issues = [];
  const builds = [...new Set(sourcePackages.map(p => String(p.build)))];
  if (builds.length !== 1 || builds[0] !== String(profile.sourceBuild))
    issues.push('input-profile-does-not-cover-source-build');
  const bridge = readEnum(codeIndex, profile.bridgeEnum);
  const continuous = readEnum(codeIndex, profile.continuousEnum);
  const codes = {
    interrupt: bridge[profile.members.interrupt],
    continuous: bridge[profile.members.continuous],
    wait: continuous[profile.members.wait],
    immediately: continuous[profile.members.immediately],
    ...(profile.members.charging
      ? { charging: bridge[profile.members.charging] }
      : {}),
  };
  if (profile.interruptBehaviorEnum)
    codes.castSkill = readEnum(codeIndex, profile.interruptBehaviorEnum)[
      profile.members.castSkill
    ];
  if (
    !Object.values(codes).every(Number.isInteger) ||
    codes.interrupt === codes.continuous ||
    codes.wait === codes.immediately
  )
    issues.push('input-enum-members-unresolved');
  return {
    profile,
    codes,
    compatible: issues.length === 0,
    issues,
    sourceBuilds: builds,
    evidence: {
      dump: codeIndex.dump,
      enumNames: [
        profile.bridgeEnum,
        profile.continuousEnum,
        ...(profile.interruptBehaviorEnum
          ? [profile.interruptBehaviorEnum]
          : []),
      ],
    },
  };
}

function hasContextualActivation(form, event, ignoreInterruptBehavior = false) {
  const player = form.playerSettings ?? {};
  const track = event.activation?.track ?? {};
  const window = event.activation?.window ?? {};
  const data = event.payload ?? {};
  return Boolean(
    player.TrackGroupHideData?.TrackGroupHideMask ||
    player.TrackGroupHideData?.HideConditionMask ||
    window.independentUse ||
    window.independentSkillGroup ||
    window.isFormationControlBehavior ||
    window.isMainControlBehavior ||
    data.independentUse ||
    data.independentSkillGroup ||
    data.isFormationControlBehavior ||
    data.isMainControlBehavior ||
    track.multiplayerDisabled ||
    (data.elementList?.length ?? 0) > 0 ||
    data.baseOnInput ||
    data.inputToIndex ||
    data.runFactor ||
    (data.interruptBehavior && !ignoreInterruptBehavior) ||
    (track.targetExecutionEnvironment != null &&
      track.targetExecutionEnvironment !== 3)
  );
}

export function compileInputForm(form, profileResolution) {
  const { profile, codes, compatible } = profileResolution;
  const inputWindows = [];
  const chargingWindows = [];
  const issues = [...form.issues];
  for (const event of form.events) {
    if (event.scriptType?.class !== 'EventBridgeBehaviorData') continue;
    const raw = event.payload;
    const validFrames =
      [event.frame, event.endFrame, raw.bridge, raw.type].every(
        Number.isInteger
      ) &&
      event.frame >= 0 &&
      event.endFrame > event.frame &&
      event.frame === raw.startFrame &&
      event.endFrame - event.frame === raw.frameCount;
    const semantics = classifyActionInputSemantics(
      { bridgeType: raw.bridge, continuousAttackType: raw.type },
      codes
    );
    const directCast =
      raw.bridge === codes.interrupt &&
      Number.isInteger(codes.castSkill) &&
      raw.interruptBehavior === codes.castSkill &&
      profile.directCastExecution === 'declared-target-without-input-remap';
    const contextual = hasContextualActivation(
      form,
      event,
      (raw.bridge === codes.continuous &&
        profile.continuousIgnoresInterruptBehavior === true) ||
        directCast
    );
    if (Number.isInteger(codes.charging) && raw.bridge === codes.charging) {
      chargingWindows.push({
        startFrame: event.frame,
        endFrame: event.endFrame,
        executionControlSkillId: raw.skillId,
        executionSubSkillIndex: raw.skillIndex,
        sourceOrder: event.sourceOrder,
        source: event.source,
        ready:
          compatible &&
          validFrames &&
          !contextual &&
          Array.isArray(event.sourceOrder) &&
          event.sourceOrder.length === 3 &&
          event.sourceOrder.every(Number.isInteger) &&
          form.frameRate === profile.frameRate &&
          Number.isInteger(raw.skillId) &&
          raw.skillId > 0 &&
          Number.isInteger(raw.skillIndex) &&
          raw.skillIndex >= 0,
      });
    }
    const validCastTarget =
      !directCast ||
      (Number.isInteger(raw.skillId) &&
        raw.skillId > 0 &&
        Number.isInteger(raw.skillIndex) &&
        raw.skillIndex >= 0);
    const recognized =
      compatible &&
      form.frameRate === profile.frameRate &&
      validFrames &&
      !contextual &&
      validCastTarget &&
      semantics !== 'unresolved';
    inputWindows.push({
      id: event.id,
      startFrame: event.frame,
      endFrame: event.endFrame,
      frameRate: form.frameRate,
      targetControlSkillId: raw.skillId > 0 ? raw.skillId : null,
      targetSubSkillIndex: raw.skillId > 0 ? raw.skillIndex : null,
      allowedInputCommands:
        raw.bridge === codes.continuous &&
        Array.isArray(profile.continuousCommands)
          ? [...profile.continuousCommands]
          : Object.entries(profile.commands)
              .filter(([key]) => raw[key] === true || raw[key] === 1)
              .map(([, name]) => name),
      commandEvidence:
        raw.bridge === codes.continuous
          ? (profile.continuousCommandEvidence ?? 'source-flags-only')
          : 'interrupt-allow-flags',
      bridgeType: raw.bridge,
      continuousAttackType: raw.type,
      inputSemantics: semantics,
      bufferUntilFrame:
        semantics === 'buffered-until-frame' &&
        Number.isInteger(raw.frameIndex) &&
        (raw.frameIndex > 0 ||
          (raw.frameIndex === 0 &&
            event.frame > 0 &&
            profile.bufferClock ===
              'subskill-absolute-frame-start-initialized'))
          ? raw.frameIndex
          : null,
      inputSchedulingReady: recognized,
      reason: recognized
        ? null
        : !compatible
          ? 'source-profile-unresolved'
          : contextual
            ? 'contextual-activation-unresolved'
            : !validFrames
              ? 'source-frame-layout-unresolved'
              : !validCastTarget
                ? 'direct-cast-target-unresolved'
                : 'input-kind-unimplemented',
      source: event.source,
      raw,
    });
  }
  // An unconditional reopen and a combo link are different constraints. No hit tail is truncated here.
  const reopen = inputWindows
    .filter(
      w =>
        w.inputSchedulingReady &&
        w.inputSemantics === 'immediate-interrupt' &&
        w.targetControlSkillId == null &&
        w.allowedInputCommands.includes('normal-attack') &&
        w.startFrame > 1
    )
    .sort((a, b) => a.startFrame - b.startFrame)[0];
  const temporalEvents = form.events.map(event => ({
    id: event.id,
    source: event.source,
    sourceFrame: event.frame,
    endFrame: event.endFrame,
    kind: event.kind,
    scriptType: event.scriptType,
    payload: event.payload,
    execution:
      event.kind === 'projectile-spawn'
        ? 'spawn-only-impact-pending'
        : 'source-event-observation',
    affectsDamage: false,
  }));
  return {
    id: form.id,
    controlSkillId: form.controlSkillId,
    subSkillIndex: form.subSkillIndex,
    frameRate: form.frameRate,
    inputWindows,
    chargingWindows: chargingWindows.sort((a, b) => {
      for (let i = 0; i < 3; i++) {
        const difference =
          (a.sourceOrder?.[i] ?? 0) - (b.sourceOrder?.[i] ?? 0);
        if (difference) return difference;
      }
      return 0;
    }),
    timelineLengths: form.timelineLengths,
    issues,
    temporalEvents,
    unconditionalAttackReopenFrame: reopen?.startFrame ?? null,
    effectiveOccupancyFrames: null,
    capabilities: {
      inputScheduling: inputWindows.some(w => w.inputSchedulingReady),
      eventReplay: compatible && form.frameRate === profile.frameRate,
      damage: false,
      explicitFormSelectionRequired: true,
    },
  };
}

export function resolveClientInput({
  form,
  targetFormId,
  inputFrame,
  inputCommand,
  bufferUntilFrame = null,
}) {
  const candidates = form.inputWindows.filter(
    w =>
      w.inputSchedulingReady &&
      w.allowedInputCommands.includes(inputCommand) &&
      inputFrame >= w.startFrame &&
      inputFrame < w.endFrame &&
      (w.targetControlSkillId == null ||
        `${w.targetControlSkillId}:${w.targetSubSkillIndex}` === targetFormId)
  );
  // A source-specific combo edge takes precedence only when it uniquely identifies the requested form.
  const targeted = candidates.filter(w => w.targetControlSkillId != null);
  const choices = targeted.length ? targeted : candidates;
  if (choices.length !== 1)
    return {
      status: 'unresolved',
      reason: choices.length
        ? 'ambiguous-input-window'
        : 'no-applicable-input-window',
    };
  const window = choices[0];
  const result = resolveActionInputWindow({
    ...window,
    inputFrame,
    bufferUntilFrame: window.bufferUntilFrame ?? bufferUntilFrame,
  });
  return { ...result, windowId: window.id, source: window.source };
}

export async function compileClientRuntime({
  input,
  output,
  profilePath,
  codePath,
  supplementPath = null,
}) {
  input = await fs.realpath(input);
  const read = async p => JSON.parse(await fs.readFile(p, 'utf8'));
  const write = (name, value) =>
    fs.writeFile(
      path.join(output, name),
      JSON.stringify(value, null, 2) + '\n'
    );
  const sourceReport = await read(path.join(input, 'report.json'));
  if (!['complete', 'partial'].includes(sourceReport.status))
    throw new Error('Candidate generation has not finished');
  const catalog = await read(path.join(input, 'action-catalog.json'));
  output = await ensureIsolatedNewOutput(output, [
    input,
    catalog.snapshot,
    profilePath,
    codePath,
    ...(supplementPath ? [supplementPath] : []),
  ]);
  const [profile, codeIndex, probe] = await Promise.all([
    read(profilePath),
    read(codePath),
    read(path.join(catalog.snapshot, 'probe.json')),
  ]);
  const resolution = resolveInputProfile(profile, codeIndex, probe.packages);
  await fs.mkdir(output, { recursive: true });
  const forms = [];
  const started = performance.now();
  for (const item of catalog.controls) {
    const target = await fs.realpath(path.resolve(input, item.path));
    if (!isWithinPath(input, target)) throw new Error('Unsafe control path');
    const control = await read(target);
    forms.push(
      ...control.forms.map(form => compileInputForm(form, resolution))
    );
  }
  if (supplementPath) {
    supplementPath = await fs.realpath(supplementPath);
    const supplement = await read(path.join(supplementPath, 'report.json'));
    if (
      supplement.kind !== 'azpr-client-control-supplement' ||
      !['complete', 'partial'].includes(supplement.status) ||
      (await fs.realpath(supplement.sourceCandidates)) !== input ||
      (await fs.realpath(supplement.sourceSnapshot)) !==
        (await fs.realpath(catalog.snapshot))
    )
      throw new Error('Control supplement belongs to a different source');
    const identifiers = new Set(forms.map(form => form.id));
    for (const item of supplement.controls) {
      const target = await fs.realpath(path.resolve(supplementPath, item.path));
      if (!isWithinPath(supplementPath, target))
        throw new Error('Unsafe supplemental control path');
      const control = await read(target);
      for (const form of control.forms) {
        if (identifiers.has(form.id))
          throw new Error('Duplicate supplemental source form');
        identifiers.add(form.id);
        forms.push(compileInputForm(form, resolution));
      }
    }
  }
  const pack = {
    schemaVersion: 1,
    kind: 'azpr-client-action-runtime',
    sourceCandidates: input,
    ...(supplementPath ? { sourceSupplement: supplementPath } : {}),
    sourceSnapshot: catalog.snapshot,
    profileResolution: resolution,
    forms,
    runtimeReady: false,
    numericRuntime: 'not-installed-by-this-command',
  };
  await write('action-runtime.json', pack);
  const report = {
    kind: 'azpr-client-action-runtime-report',
    forms: forms.length,
    inputReadyForms: forms.filter(f => f.capabilities.inputScheduling).length,
    inputWindows: forms.reduce((n, f) => n + f.inputWindows.length, 0),
    inputReadyWindows: forms.reduce(
      (n, f) => n + f.inputWindows.filter(w => w.inputSchedulingReady).length,
      0
    ),
    unconditionalReopenForms: forms.filter(
      f => f.unconditionalAttackReopenFrame != null
    ).length,
    profileCompatible: resolution.compatible,
    issues: resolution.issues,
    damageReadyForms: 0,
    seconds: Number(((performance.now() - started) / 1000).toFixed(3)),
  };
  await write('report.json', report);
  return report;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  const options = {};
  const names = {
    '--input': 'input',
    '--out': 'output',
    '--profile': 'profilePath',
    '--code-index': 'codePath',
    '--supplement': 'supplementPath',
  };
  try {
    for (let i = 0; i < args.length; i += 2) {
      if (!names[args[i]] || !args[i + 1])
        throw new Error(
          'Use --input <actions> --out <new directory> --profile <profile.json> --code-index <code-index.json>'
        );
      options[names[args[i]]] = args[i + 1];
    }
    if (
      ['input', 'output', 'profilePath', 'codePath'].some(key => !options[key])
    )
      throw new Error('Missing required runtime compiler option');
    const report = await compileClientRuntime(options);
    console.log(JSON.stringify(report, null, 2));
    if (!report.profileCompatible) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
