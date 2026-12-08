// LLM-axis queryable database builder v2 — human-first.
// 与 v1 的根本区别：LLM 首先看到的是**人类语言技能描述**（数值已填充），
// 机器字段（帧/命中/属性/值）只作为次要佐证。目标是让 LLM 像玩家读技能
// 说明一样思考装配与排轴，而不是盯着 raw 数值表。
//
// 用法（run 目录参数化）：
//   node scripts/llm-axis-build-search-database.mjs <runDir>
//   # runDir 示例：work/m12-c/m12c-llm-axis-top5-fresh-20260817-25772c3e
//   # 依赖：<runDir>/build-pool-dump.legacy.json 与 <runDir>/catalog-dump.json
//   # 输出：<runDir>/equipment-db/equipment-db.json + README.md
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createLlmAxisGeneralMechanismKnowledge,
  validateLlmAxisGeneralMechanismKnowledge,
} from './llm-axis-general-mechanism-knowledge.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = process.argv[2]
  ? path.resolve(projectRoot, process.argv[2])
  : path.resolve(scriptDirectory, '..');
const outDir = path.join(runDir, 'equipment-db');

const readJson = async file =>
  JSON.parse(
    await fs.readFile(
      path.isAbsolute(file) ? file : path.join(projectRoot, file),
      'utf8'
    )
  );

const pool = await readJson(path.join(runDir, 'build-pool-dump.legacy.json'));
const qualification = await readJson(
  'src/data/generated/optimization-qualification-catalog.json'
);
const equipmentDb = await readJson('src/data/database/equipment.json');
const soulDb = await readJson('src/data/database/soulessences.json');
const kiboDb = await readJson('src/data/database/kibos.json');
const skillDb = await readJson('src/data/database/skills.json');
const dynamicEffects = await readJson(
  'src/data/generated/dynamic-loadout-effect-mechanics.json'
);
const mechanicsPackage = await readJson(
  'src/data/generated/verified-combat-mechanics-package.json'
);
const catalog = await readJson(path.join(runDir, 'catalog-dump.json'));

const OBJECT_NAMES = {
  101010: '涂山小玉',
  102001: '莉莉',
  103002: '红宝石',
  107001: '西芙莉雅',
  107002: '米砂',
  108003: '米蒂',
  109001: '末音',
  112001: '姬瑟贝露',
  STARBORN: '星临者(199001/199002)',
};
const SLOT_NAMES = {
  weapon: '武器',
  top: '上衣',
  bottom: '下装',
  earring: '耳饰',
  ring: '戒指',
};

// ---------- helpers ----------
const skillById = Object.fromEntries(skillDb.items.map(s => [s.id, s]));

// 用 level.values 填充 {0}..{N} 模板，产出人类可读技能描述。
function fillSkillDescription(skill) {
  const raw = skill?.description?.plain ?? skill?.description?.raw ?? null;
  if (!raw) return null;
  const values = skill?.level?.values?.[0] ?? [];
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\{(\d+)\}/g, (_, idx) => values[Number(idx)] ?? `{${idx}}`)
    .trim();
}

// 角色技能卡：按 id 后缀分类成玩家能看懂的分组。
// 技能 id 规律：characterId*100 + 后缀（01 普攻、12 星鸣、13 星决、21 星携、61 星携被动）。
function characterSkillCards(characterId) {
  const ids = [
    characterId * 100 + 1,
    characterId * 100 + 12,
    characterId * 100 + 13,
    characterId * 100 + 21,
    characterId * 100 + 61,
  ];
  const cards = [];
  for (const id of ids) {
    const skill = skillById[id];
    if (!skill) continue;
    const description = fillSkillDescription(skill);
    cards.push({
      skillId: id,
      name: skill.name ?? '(未命名)',
      category:
        id % 100 === 1
          ? '普攻/重击/闪击/跃击'
          : id % 100 === 12
            ? '星鸣技'
            : id % 100 === 13
              ? '星决技(大招)'
              : id % 100 === 21
                ? '星携技'
                : '星携技被动',
      spCost: skill.spCost ?? null,
      cooldownMs: skill.cooldownMs ?? null,
      description,
      damageMultipliers: skill?.level?.values?.[0] ?? null,
    });
  }
  return cards;
}

// 动作卡（来自 catalog，机器事实）：帧/命中/普攻链段/charged 语义。
function characterActionFacts(characterId) {
  const actions = catalog.publicActions.filter(
    a =>
      Number(a.ownerId) === Number(characterId) &&
      a.optimizationScenario?.disposition === 'optimization-in-scope'
  );
  return actions.map(a => ({
    publicActionId: a.publicActionId,
    kind: a.actionKind,
    name: a.name ?? null,
    durationFrames: a.durationFrames,
    hitCount: Array.isArray(a.hitIdentities) ? a.hitIdentities.length : 1,
    attackInputs: (a.attackInputs ?? []).map(ai => ({
      label: ai.label,
      sequenceIndex: ai.sequenceIndex,
      durationFrames: ai.durationFrames,
      linkWindow: ai.linkWindow
        ? {
            kind: ai.linkWindow.kind,
            startFrame: ai.linkWindow.startFrame,
            endFrame: ai.linkWindow.endFrame,
            targetControlSkillId: ai.linkWindow.targetControlSkillId,
            allowAttack: ai.linkWindow.allowAttack,
          }
        : null,
    })),
  }));
}

// ---------- 1) characters ----------
const positionByCharacterId = Object.fromEntries(
  (qualification.cultivation.character.profiles ?? []).map(p => [
    p.characterId,
    p.position,
  ])
);
const characters = Object.keys(OBJECT_NAMES).map(objectId => {
  const ids = objectId === 'STARBORN' ? [199001, 199002] : [Number(objectId)];
  const position = [
    ...new Set(ids.map(id => positionByCharacterId[id]).filter(Boolean)),
  ];
  return {
    optimizationObjectId: objectId,
    name: OBJECT_NAMES[objectId],
    sourceCharacterIds: ids,
    position: position.length > 0 ? position : null,
    skills: ids.flatMap(id => characterSkillCards(id)),
    actionFacts: ids.flatMap(id => characterActionFacts(id)),
  };
});

// ---------- 2) equipment (human-first) ----------
// 套装名映射：由该 setId 下已见装备名推断（如"蝶影"前缀=set-1）。
const SET_NAMES = {
  1: '森彩灵蝶(蝶影/蝶语)',
  2: '寒翼(巨刺凶鸟)',
  3: '狂鬃(铁鬃霸主)',
  4: '荒角(角斗蜥)',
  5: '雷闪(雷冠牦)',
  6: '泣影(怯影之翼)',
};

// 两档值 "353,433" / "4.7%,15.2%" → 人类可读（低档=基础，高档=满强化，供参考）。
function humanAttributeValue(value) {
  if (typeof value !== 'string') return String(value ?? '');
  if (!value.includes(',')) return value;
  const [low, high] = value.split(',').map(s => s.trim());
  return `${low} → ${high}`;
}

function equipmentHumanSummary(item) {
  const main = (item.mainAttributes ?? [])
    .map(a => `${a.name} ${humanAttributeValue(a.value)}`)
    .join('；');
  const sub = (item.subAttributes ?? [])
    .map(a => `${a.name} ${humanAttributeValue(a.value)}`)
    .join('，');
  const set = item.setId
    ? `${SET_NAMES[item.setId] ?? `套装${item.setId}`}(${item.setId})`
    : '无套装';
  return `【${item.name}】${SLOT_NAMES[item.slot] ?? item.slot} · ${item.rarity} · ${set}。主属性：${main}。副词条：${sub}。`;
}
const equipProfiles = qualification.cultivation.equipment.profiles ?? [];
const equipmentById = {};
for (const p of equipProfiles) {
  equipmentById[Number(p.equipmentId)] = {
    equipmentId: Number(p.equipmentId),
    slot: p.slot,
    setId: p.setId ?? null,
    rarity: p.rarity,
    maximumEnhancementLevel: p.maximumEnhancementLevel,
  };
}
for (const item of equipmentDb.items) {
  const id = Number(item.id);
  if (!equipmentById[id]) {
    equipmentById[id] = { equipmentId: id, slot: null, setId: null };
  }
  equipmentById[id].name = item.name;
  equipmentById[id].type = item.type;
  equipmentById[id].rarity = equipmentById[id].rarity ?? item.rarity;
  equipmentById[id].flavorText = item.description ?? null;
  equipmentById[id].mainAttributes = (item.mainAttributes ?? []).map(a => ({
    name: a.name,
    value: a.value,
  }));
  equipmentById[id].subAttributes = (item.subAttributes ?? []).map(a => ({
    name: a.name,
    value: a.value,
  }));
}
const equipment = Object.values(equipmentById).sort(
  (a, b) => a.equipmentId - b.equipmentId
);
// 人类可读摘要字段（数值仅作佐证）
for (const item of equipment) {
  item.humanSummary = equipmentHumanSummary(item);
  item.mainAttributesHuman = (item.mainAttributes ?? []).map(a => ({
    name: a.name,
    valueHuman: humanAttributeValue(a.value),
    valueRaw: a.value,
  }));
  item.subAttributesHuman = (item.subAttributes ?? []).map(a => ({
    name: a.name,
    valueHuman: humanAttributeValue(a.value),
    valueRaw: a.value,
  }));
  item.setName = item.setId ? (SET_NAMES[item.setId] ?? null) : null;
}

// ---------- 3) soul essences (human-first) ----------
function soulHumanSummary(s) {
  const stats = s.level80Stats ?? s.baseStats ?? {};
  const atk = stats['基础攻击'] != null ? `攻击${stats['基础攻击']}` : null;
  const atkPct = stats['攻击'] != null ? `攻击+${stats['攻击']}` : null;
  const hp = stats['基础生命'] != null ? `生命${stats['基础生命']}` : null;
  const statLine = [atk, atkPct, hp].filter(Boolean).join('，');
  const effect = s.skill?.description ?? null;
  const prof = s.profession ? `[${s.profession}]` : '[通用]';
  return `【${s.name}】${s.rarity}${prof}。80级属性：${statLine || '—'}。效果：${effect ?? '—'}`;
}
const soulEssences = soulDb.items.map(s => ({
  soulEssenceId: s.id,
  name: s.name,
  rarity: s.rarity,
  profession: s.profession ?? null,
  flavorText: s.desc ?? null,
  baseStats: s.baseStats ?? null,
  level80Stats: s.level80Stats ?? null,
  skill: s.skill
    ? {
        name: s.skill.name ?? null,
        description: s.skill.description ?? null,
        maxRankDescription: s.skill.maxRankDescription ?? null,
      }
    : null,
  humanSummary: null,
}));
for (const s of soulEssences) {
  s.humanSummary = soulHumanSummary(s);
}

// ---------- 4) kibos (human-first) ----------
function kiboHumanSummary(k) {
  const clean = text => String(text ?? '').replace(/[。；;]+$/g, '');
  const traits = (k.traits ?? [])
    .map(t => `「${t.name}」${clean(t.description)}`)
    .join('；');
  const signature = (k.skills ?? []).find(s => s.kind === 'signature');
  const joint = (k.skills ?? []).find(s => s.kind === 'break');
  const parts = [];
  if (signature?.description)
    parts.push(
      `奇波特技「${signature.name}」：${clean(signature.description)}`
    );
  if (joint?.description)
    parts.push(`合击「${joint.name}」：${clean(joint.description)}`);
  return `【${k.name}】${k.element}属性奇波。被动：${traits || '—'}。${parts.join('。')}`;
}
const admittedKiboIds = new Set(pool.loadoutDomains[0].kiboIds);
const kibos = kiboDb.items
  .filter(k => admittedKiboIds.has(Number(k.id)))
  .map(k => ({
    kiboId: k.id,
    name: k.name,
    element: k.element,
    flavorText: k.desc ?? null,
    traits: (k.traits ?? []).map(t => ({
      name: t.name,
      description: t.description ?? null,
    })),
    skills: (k.skills ?? []).map(s => ({
      name: s.name,
      kind: s.kind,
      skillId: s.skillId,
      durationFrames: s.durationFrames,
      description: s.descriptionsByLevel?.[0]?.description ?? null,
    })),
    humanSummary: null,
  }));
for (const k of kibos) {
  k.humanSummary = kiboHumanSummary(k);
}

// ---------- 5) set skills (human-readable) ----------
// Source: dynamic-loadout-effect-mechanics.json set-skill records (authoritative
// per-set runtime mechanics). 2-piece effects carry human names in persistentRoot;
// 4-piece effects are trigger-driven (trigger[] array) with resourceTransactions
// (e.g. direct SP recovery) and vitalChanges (e.g. team heal) — the converter must
// derive a human summary from those structures instead of relying on name fields.
const SET_NAME_BY_ID = {
  1: '森彩灵蝶(蝶影/蝶语)',
  2: '寒翼(巨刺凶鸟)',
  3: '狂鬃(铁鬃霸主)',
  4: '荒角(角斗蜥)',
  5: '雷闪(雷冠牦)',
  6: '泣影(怯影之翼)',
};
const SKILL_TYPE_BY_VALUE = {
  1: '普攻',
  2: '重击',
  3: '星鸣技/普通技能',
  4: '星决技/大招',
};
const EVENT_NAME = {
  BeforeSkill: '施放技能前',
  BeforeDamage: '造成伤害前',
  AfterDamage: '造成伤害后',
  AfterReceiveDamage: '受到伤害后',
  AfterHeal: '治疗结算后',
};
const setEffects = [];
for (const record of dynamicEffects.records ?? []) {
  if (record.objectKind !== 'set-skill') continue;
  const setMatch = record.displayName.match(/^set-(\d)-(\d)-piece$/);
  if (!setMatch) continue;
  const setId = Number(setMatch[1]);
  const pieces = Number(setMatch[2]);
  // Array-aware name walk: 2-piece names live inside persistentRoot's property
  // effect nodes; 4-piece records carry no name fields (derived below).
  const names = [];
  const walkNames = node => {
    if (node == null) return;
    if (Array.isArray(node)) {
      node.forEach(walkNames);
      return;
    }
    if (typeof node.name === 'string' && node.name.trim())
      names.push(node.name);
    for (const key of ['effects', 'propertyEffects', 'triggerEffects']) {
      if (Array.isArray(node[key])) node[key].forEach(walkNames);
    }
  };
  walkNames(record.persistentRoot);
  walkNames(record.trigger);
  walkNames(record.activationPrerequisites);

  // SP recovery transactions (resourceTransactions is an ARRAY in the source).
  const spRecovery = [];
  for (const tx of record.resourceTransactions ?? []) {
    if (tx == null) continue;
    spRecovery.push({
      type: 'resource-transaction',
      elementId: tx.elementId ?? null,
      recoverType: tx.recoverType ?? null,
      shareType: tx.shareType ?? null,
      rawValue: tx.valueRaw ?? null,
    });
  }
  const collect = node => {
    if (node == null) return;
    if (Array.isArray(node)) {
      node.forEach(collect);
      return;
    }
    if (node.kind === 'direct-sp') {
      spRecovery.push({
        type: 'direct-sp-recovery',
        recoverType: node.recoverType,
        shareType: node.shareType,
        rawValue: node.sourceRawValue,
        formula: node.formula?.commonExpression ?? null,
      });
    }
    if (Array.isArray(node.effects)) node.effects.forEach(collect);
  };
  collect(record.persistentRoot);
  collect(record.immediateEffects);

  // Trigger facts (trigger is an ARRAY in the source).
  const firstTrigger = Array.isArray(record.trigger)
    ? record.trigger[0]
    : (record.trigger ?? null);
  const triggerEvent = firstTrigger?.event ?? null;
  const triggerIntervalMs = firstTrigger?.intervalMs ?? null;
  const skillTypeValue = (firstTrigger?.conditions ?? []).find(
    c => Number(c.conditionType) === 11
  )?.conditionValue;
  const triggerActionKind = SKILL_TYPE_BY_VALUE[Number(skillTypeValue)] ?? null;
  const triggerEventHuman = triggerEvent
    ? `${EVENT_NAME[triggerEvent] ?? triggerEvent}${triggerActionKind ? `·${triggerActionKind}` : ''}`
    : null;

  // Vital changes (e.g. team heal) -> human sentence.
  const healRows = (record.vitalChanges ?? []).filter(
    v => Number(v.damageType) === 5 && Number(v.formula?.baseFunctionId) === 108
  );
  const healSummary =
    healRows.length > 0
      ? `并使全队回复${(healRows[0].formula?.valueRaw ?? 0) / 100}%最大生命`
      : null;

  // Derived human summary for trigger-driven (4-piece) effects.
  const spText =
    spRecovery.length > 0
      ? spRecovery.map(tx => `回复${tx.rawValue ?? '?'}星决蓄能`).join('；')
      : null;
  const derivedSummary = [
    triggerEventHuman
      ? `${triggerEventHuman}${triggerIntervalMs ? `（间隔${triggerIntervalMs / 1000}s）` : ''}`
      : null,
    spText,
    healSummary,
  ]
    .filter(Boolean)
    .join('，');

  const effectNames = [...new Set(names)];
  const humanSummary =
    effectNames.length > 0 ? effectNames.join('；') : derivedSummary;
  setEffects.push({
    setId,
    pieces,
    skillId: record.effectSkillId,
    mechanismFamily: record.mechanismFamily,
    triggerEvent,
    triggerIntervalMs,
    triggerActionKind,
    effectNames,
    effectSummary: derivedSummary,
    spRecovery,
    scenarioBoundary:
      record.scenarioBoundaries?.disposition === 'scenario-out-of-scope'
        ? record.scenarioBoundaries.reason
        : null,
    humanSummary,
  });
}
setEffects.sort((a, b) => a.setId - b.setId || a.pieces - b.pieces);

// ---------- 6) per-object admissible domains ----------
const domainsByObject = Object.fromEntries(
  pool.loadoutDomains.map(d => [d.optimizationObjectId, d])
);
const admissibleByObject = Object.fromEntries(
  Object.keys(OBJECT_NAMES).map(objectId => {
    const d = domainsByObject[objectId];
    if (!d) return [objectId, null];
    return [
      objectId,
      {
        kiboIds: d.kiboIds,
        soulEssenceIds: d.soulEssenceIds,
        equipmentIdsBySlot: d.equipmentIdsBySlot,
      },
    ];
  })
);

// ---------- 7) human-first indexes ----------
// 每个角色：按类别列出技能 + 描述；附带可选装备/灵子/奇波列表（含名称与一句话效果）。
const characterBuildGuide = Object.keys(OBJECT_NAMES).map(objectId => {
  const chars = characters.find(c => c.optimizationObjectId === objectId);
  const domain = admissibleByObject[objectId];
  const soulInfo = id => {
    const s = soulEssences.find(x => x.soulEssenceId === id);
    return s ? { id: s.soulEssenceId, humanSummary: s.humanSummary } : null;
  };
  const kiboInfo = id => {
    const k = kibos.find(x => Number(x.kiboId) === id);
    return k
      ? {
          id: Number(k.kiboId),
          name: k.name,
          element: k.element,
          humanSummary: k.humanSummary,
        }
      : null;
  };
  return {
    optimizationObjectId: objectId,
    name: chars.name,
    position: chars.position,
    // 人类先读：技能说明
    skills: chars.skills,
    // 机器佐证：帧/命中
    actionFacts: chars.actionFacts,
    // 装配决策：按域列出可选件及说明
    buildOptions: domain
      ? {
          souls: domain.soulEssenceIds.map(soulInfo).filter(Boolean),
          kibos: domain.kiboIds.map(kiboInfo).filter(Boolean),
          equipmentBySlot: Object.fromEntries(
            Object.entries(domain.equipmentIdsBySlot).map(([slot, ids]) => [
              SLOT_NAMES[slot] ?? slot,
              ids
                .map(id => {
                  const e = equipment.find(x => x.equipmentId === id);
                  return e
                    ? {
                        id: e.equipmentId,
                        name: e.name,
                        rarity: e.rarity,
                        setId: e.setId,
                        setName: e.setName,
                        humanSummary: e.humanSummary,
                      }
                    : null;
                })
                .filter(Boolean),
            ])
          ),
        }
      : null,
  };
});

// ---------- 8) SP/energy human index ----------
const spIndex = [];
const spPattern = /SP|能量|充能|回复|回能|spCost|direct-sp/i;
const pushIf = (kind, id, label, note) => {
  if (spPattern.test(`${label} ${note}`)) {
    spIndex.push({ kind, id, label, note });
  }
};
for (const s of setEffects) {
  pushIf(
    'set-skill',
    `set-${s.setId}-${s.pieces}-piece`,
    `${s.setId}件套${s.pieces}件`,
    `${s.humanSummary ?? s.effectSummary ?? s.effectNames.join(';')} ${JSON.stringify(s.spRecovery)} trigger=${s.triggerEvent}/${s.triggerIntervalMs}ms`
  );
}
for (const eq of equipment) {
  const attrs = [...(eq.mainAttributes ?? []), ...(eq.subAttributes ?? [])];
  for (const a of attrs) {
    pushIf(
      'equipment-attribute',
      `${eq.equipmentId}:${a.name}`,
      `${eq.name}(${SLOT_NAMES[eq.slot] ?? eq.slot}) ${a.name}`,
      `value=${a.value} setId=${eq.setId ?? 'none'}`
    );
  }
}
for (const k of kibos) {
  for (const sk of k.skills) {
    pushIf(
      'kibo-skill',
      `${k.kiboId}:${sk.name}`,
      `${k.name}/${sk.name}`,
      sk.description ?? ''
    );
  }
}
for (const s of soulEssences) {
  pushIf(
    'soul-essence',
    s.soulEssenceId,
    `${s.name}${s.profession ? `[${s.profession}]` : '[通用]'}`,
    `${s.skill?.description ?? ''}`
  );
}
for (const c of characters) {
  for (const sk of c.skills ?? []) {
    pushIf(
      'character-skill',
      `${c.optimizationObjectId}:${sk.name}`,
      `${c.name}/${sk.category}:${sk.name}`,
      `spCost=${sk.spCost} cd=${sk.cooldownMs}ms ${sk.description ?? ''}`
    );
  }
}

// ---------- 9) general mechanism knowledge ----------
// Mechanism cards are current-source-bound planning aids. They reduce repeated
// trial and error, but formal legality and scoring still come only from the
// Machine Axis validation envelope.
const {
  mechanismKnowledge,
  mechanismIndex,
  validation: mechanismValidation,
} = await createLlmAxisGeneralMechanismKnowledge({
  projectRoot,
  mechanicsPackage,
  pool,
  characters,
  kibos,
});
const independentMechanismValidation = validateLlmAxisGeneralMechanismKnowledge(
  {
    mechanismKnowledge,
    mechanismIndex,
  }
);
if (!mechanismValidation.valid || !independentMechanismValidation.valid) {
  throw new Error(
    `General mechanism knowledge invalid: ${[
      ...mechanismValidation.issues,
      ...independentMechanismValidation.issues,
    ]
      .filter((value, index, values) => values.indexOf(value) === index)
      .join(', ')}`
  );
}
for (const guide of characterBuildGuide) {
  guide.mechanismGuide =
    mechanismIndex.byOptimizationObject[guide.optimizationObjectId] ?? null;
}

const db = {
  schemaVersion: 3,
  kind: 'azpr-llm-axis-equipment-db',
  generatedAt: new Date().toISOString(),
  poolHash: pool.poolHash,
  // human-first 主表
  characters,
  equipment,
  soulEssences,
  kibos,
  setSkills: setEffects,
  // 装配决策表
  characterBuildGuide,
  admissibleByObject,
  spIndex,
  // 通用机制与搜索规则（仅用于候选规划，不替代 formal proof）
  mechanismKnowledge,
  mechanismIndex,
  mechanismValidation,
};

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(
  path.join(outDir, 'equipment-db.json'),
  `${JSON.stringify(db, null, 2)}\n`,
  'utf8'
);
await fs.writeFile(
  path.join(outDir, 'general-mechanisms.json'),
  `${JSON.stringify(
    { mechanismKnowledge, mechanismIndex, mechanismValidation },
    null,
    2
  )}\n`,
  'utf8'
);

const readme = `# LLM-Axis 查询库 v3（人类优先 + 通用机制 / human-first）

生成：\`scripts/llm-axis-build-search-database.mjs <runDir>\`

输出：

- \`equipment-db.json\`：完整查询库；
- \`general-mechanisms.json\`：印记、切人、回能、循环闭合的轻量机制卡与索引。

## 使用原则（LLM 必读）

**先读描述文本，再读数值。** 本库 v2 把每个条目（角色技能、奇波、灵子、装备）的"人类语言说明"
作为主字段；机器字段（帧/命中/属性/倍率/两档值）只用于交叉验证，不作为思考起点。
每类条目都带 \`humanSummary\` 一句话摘要，\`characterBuildGuide\` 是排 build 的首选入口。
\`mechanismKnowledge\` 用来减少重复试错，但不能替代 formal validate/cycle/kill proof。

## 内容

- **characters**（${characters.length} 对象）：每角色含 \`skills[]\`（普攻/星鸣/星决技/星携 的人类描述，\`{0}\` 模板已填数值）
  和 \`actionFacts[]\`（catalog 机器事实：帧/命中/普攻链段/link 窗口）
- **characterBuildGuide**：每对象 = 技能说明 + 可选灵子/奇波/装备（各带 humanSummary）——排 build 首选入口
- **equipment**（${equipment.length} 件）：\`humanSummary\`（部位/稀有度/套装/主副属性人类可读，两档 \`353 → 433\` 为低档→高档）
  + mainAttributesHuman/subAttributesHuman + setName（套装名映射）
- **soulEssences**（${soulEssences.length} 只）：\`humanSummary\`（80级属性 + 灵子效果描述，含 maxRank）
- **kibos**（${kibos.length} 只准入）：\`humanSummary\`（元素 + 被动描述 + 奇波特技 + 合击）
- **setSkills**（${setEffects.length} 条）：effectNames + SP 回复事务 + 触发事件/间隔
- **spIndex**：含 SP/能量/充能/回复关键词的条目索引（${spIndex.length} 条）
- **mechanismKnowledge.generalRules**（${mechanismKnowledge.generalRules.length} 条）：通用印记、切人、回能、循环闭合规则；每条含 Use / Never infer / 来源绑定
- **mechanismKnowledge.tuningMarkProfiles**（${mechanismKnowledge.tuningMarkProfiles.length} 条）：九元素印记上限、共享衰减、持有收益、超限系数与附加效果
- **mechanismKnowledge.switchProfiles**（${mechanismKnowledge.switchProfiles.length} 条）：本轮对象的 on-enter/on-exit 星携触发
- **mechanismKnowledge.resourceEconomy**：角色与准入奇波的 SP/能量上限、前后台基础自动回复
- **mechanismIndex**：按分类、关键词和 optimization object 查询机制卡

## 数值模板说明

角色技能 \`description\` 中 \`{0}\`..\`{N}\` 已用 Lv1 数值填充（如"造成 649% 攻击力……"）。
装备主属性 \`353,433\` 表示两档取值（低档→高档，推测为基础/满强化），\`4.7%,15.2%\` 同理。
套装名映射（set-1..6）：森彩灵蝶 / 寒翼 / 狂鬃 / 荒角 / 雷闪 / 泣影（由装备名前缀推断，仅供参考）。
`;

await fs.writeFile(path.join(outDir, 'README.md'), readme, 'utf8');
process.stdout.write(
  `Wrote equipment-db v3 (${characters.length} chars, ${equipment.length} equip, ${soulEssences.length} souls, ${kibos.length} kibos, ${setEffects.length} set skills, ${spIndex.length} sp entries, ${mechanismKnowledge.generalRules.length} general mechanism rules)\n`
);
