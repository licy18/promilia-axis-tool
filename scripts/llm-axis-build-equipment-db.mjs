// LLM-axis queryable equipment/kibo/soul/set database builder.
// Aggregates the admissible ranges (35 source configs, 9 objects) with effect
// descriptions from the generated mechanics catalogs, so the LLM can pick
// builds that solve SP/energy constraints without re-scanning raw assets.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = path.join(projectRoot, 'work', 'm12-c', 'llm-axis-top5-v1');
const outDir = path.join(runDir, 'equipment-db');

const readJson = async file =>
  JSON.parse(
    await fs.readFile(
      path.isAbsolute(file) ? file : path.join(projectRoot, file),
      'utf8'
    )
  );

const pool = await readJson(path.join(runDir, 'build-pool-dump.json'));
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
const SLOT_NAMES = { weapon: '武器', top: '上衣', bottom: '下装', earring: '耳饰', ring: '戒指' };

// 1) Characters: names + position (profession) + ultimate SP cost + in-scope actions.
const charSkillIds = [101010, 102001, 103002, 107001, 107002, 108003, 109001, 112001, 199001, 199002];
const skillById = Object.fromEntries(skillDb.items.map(s => [s.id, s]));
const positionByCharacterId = Object.fromEntries(
  (qualification.cultivation.character.profiles ?? []).map(p => [
    p.characterId,
    p.position,
  ])
);
const characters = Object.keys(OBJECT_NAMES).map(objectId => {
  const ids =
    objectId === 'STARBORN' ? [199001, 199002] : [Number(objectId)];
  const ultimateSkills = ids
    .map(id => skillById[id * 1000 + 13])
    .filter(Boolean);
  const actions = catalog.publicActions
    .filter(
      a =>
        ids.includes(Number(a.ownerId)) &&
        a.optimizationScenario?.disposition === 'optimization-in-scope'
    )
    .map(a => ({
      kind: a.actionKind,
      publicActionId: a.publicActionId,
      durationFrames: a.durationFrames,
      hitCount: Array.isArray(a.hitIdentities) ? a.hitIdentities.length : 1,
      attackInputs: (a.attackInputs ?? []).map(ai => ({
        label: ai.label,
        sequenceIndex: ai.sequenceIndex,
        durationFrames: ai.durationFrames,
      })),
    }));
  return {
    optimizationObjectId: objectId,
    name: OBJECT_NAMES[objectId],
    sourceCharacterIds: ids,
    position: ids.map(id => positionByCharacterId[id] ?? null),
    ultimate: ultimateSkills.map(u => ({
      name: u.name,
      spCost: u.spCost,
      cooldownMs: u.cooldownMs,
    })),
    actions,
  };
});

// 2) Equipment: 137 items with slot/setId from qualification profiles.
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

// 3) Soul essences: 62 items.
const soulEssences = soulDb.items.map(s => ({
  soulEssenceId: s.id,
  name: s.name,
  rarity: s.rarity,
  profession: s.profession,
  attribute: s.attribute,
  baseStats: s.baseStats ?? null,
  level80Stats: s.level80Stats ?? null,
  skill: s.skill
    ? { name: s.skill.name, description: s.skill.description }
    : null,
}));

// 4) Kibos: 43 admitted.
const admittedKiboIds = new Set(pool.loadoutDomains[0].kiboIds);
const kibos = kiboDb.items
  .filter(k => admittedKiboIds.has(Number(k.id)))
  .map(k => ({
    kiboId: k.id,
    name: k.name,
    element: k.element,
    traits: (k.traits ?? []).map(t => t.name),
    skills: (k.skills ?? []).map(s => ({
      name: s.name,
      kind: s.kind,
      skillId: s.skillId,
      durationFrames: s.durationFrames,
      description: s.descriptionsByLevel?.[0]?.description ?? null,
    })),
  }));

// 5) Set skills (12) with effects + SP/energy annotations.
const setEffects = [];
for (const record of dynamicEffects.records ?? []) {
  if (record.objectKind !== 'set-skill') continue;
  const setMatch = record.displayName.match(/^set-(\d)-(\d)-piece$/);
  if (!setMatch) continue;
  const setId = Number(setMatch[1]);
  const pieces = Number(setMatch[2]);
  const effects = [];
  const collect = node => {
    if (!node) return;
    if (node.kind === 'direct-sp') {
      effects.push({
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
  (record.immediateEffects ?? []).forEach(collect);
  const names = [];
  const walk = node => {
    if (!node) return;
    if (typeof node.name === 'string' && node.name.trim()) names.push(node.name);
    for (const key of ['effects', 'propertyEffects', 'triggerEffects']) {
      if (Array.isArray(node[key])) node[key].forEach(walk);
    }
  };
  walk(record.persistentRoot);
  walk(record.effect);
  walk(record.trigger);
  setEffects.push({
    setId,
    pieces,
    skillId: record.effectSkillId,
    mechanismFamily: record.mechanismFamily,
    triggerEvent: record.trigger?.event ?? record.triggers?.event ?? null,
    triggerIntervalMs: record.trigger?.intervalMs ?? null,
    effects: [...new Set(names)],
    spRecovery:
      effects.length > 0
        ? effects
        : record.resourceTransactions && record.resourceTransactions.valueRaw
          ? [
              {
                type: 'resource-transaction',
                rawValue: record.resourceTransactions.valueRaw,
                recoverType: record.resourceTransactions.recoverType,
              },
            ]
          : [],
    scenarioBoundary:
      record.scenarioBoundaries?.disposition === 'scenario-out-of-scope'
        ? record.scenarioBoundaries.reason
        : null,
  });
}
setEffects.sort((a, b) => a.setId - b.setId || a.pieces - b.pieces);

// 6) Per-object admissible domains (from pool).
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

// 7) SP/energy index: everything mentioning SP / 能量 / 回复 / 充能.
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
    `${s.effects.join(';')} ${JSON.stringify(s.spRecovery)} trigger=${s.triggerEvent}/${s.triggerIntervalMs}ms`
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
    pushIf('kibo-skill', `${k.kiboId}:${sk.name}`, `${k.name}/${sk.name}`, sk.description ?? '');
  }
}
for (const s of soulEssences) {
  pushIf(
    'soul-essence',
    s.soulEssenceId,
    `${s.name}${s.profession ? `[${s.profession}]` : '[通用]'}`,
    `${s.skill?.name ?? ''} ${s.skill?.description ?? ''}`
  );
}
for (const c of characters) {
  for (const u of c.ultimate ?? []) {
    pushIf(
      'character-ultimate',
      `${c.optimizationObjectId}`,
      `${c.name}/星决技`,
      `spCost=${u.spCost} cd=${u.cooldownMs}ms`
    );
  }
}

const db = {
  schemaVersion: 1,
  kind: 'azpr-llm-axis-equipment-db',
  generatedAt: new Date().toISOString(),
  poolHash: pool.poolHash,
  characters,
  equipment,
  soulEssences,
  kibos,
  setSkills: setEffects,
  admissibleByObject,
  spIndex,
};

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(
  path.join(outDir, 'equipment-db.json'),
  `${JSON.stringify(db, null, 2)}\n`,
  'utf8'
);

// README quick-guide.
const readme = `# LLM-Axis 可选范围小数据库（查询指南）

生成：\`scripts/llm-axis-build-equipment-db.mjs\` → \`work/m12-c/llm-axis-top5-v1/equipment-db/equipment-db.json\`

## 内容
- **characters**（9 对象）：名称、源角色 id、大招 spCost/CD、in-scope 动作（kind/publicActionId/帧/命中/普攻链段）
- **equipment**（137 件）：equipmentId、name、slot、setId、rarity、主属性
- **soulEssences**（62 只）：id、name、rarity、profession、80 级属性、灵子技能描述
- **kibos**（43 只准入）：id、name、element、traits、skills（签名/普攻/主动/合击 + 描述）
- **setSkills**（6 套 × 2/4 件）：效果名、触发事件/冷却、SP 回复事务、场景排除标记
- **admissibleByObject**：每对象可选 kibo/soul/equipment 集合（来自 build pool）
- **spIndex**：含 SP/能量/充能/回复 关键词的条目索引（解决 SP 约束的首选查询表）

## 已知 SP 相关事实（2026-08-15 实测/解析）
1. 所有角色大招 spCost=**100 SP**（星决技）。
2. **森彩灵蝶 set-1 4件套**：BeforeSkill 回 **16 SP**（12s 触发间隔）——可选范围内唯一直接的 SP 回复套装；装配 5 部位里凑 4 件 setId=1 即可激活。
3. 灵子/其他套装均为属性增幅（攻击/暴击/生命/break/元素伤害），无直接 SP 回复。
4. 奇波技能无 SP 回复；奇波被动（traits）为战斗类（减防/增伤/治疗）。
5. 普攻回 SP 约 6.44/轮（末音 5 段链）；米蒂 108003 星鸣按合同向全队发 +2 SP 事件（数量待实测）。
6. 循环轴初始资源可自定（角色 SP、奇波 SP 0-100、红宝石弹药 0-12、印记）；击杀轴只允许 SP 与弹药。

## 查询示例（PowerShell）
\`\`\`powershell
$db = Get-Content 'work/m12-c/llm-axis-top5-v1/equipment-db/equipment-db.json' -Raw | ConvertFrom-Json
# 全部套装效果
$db.setSkills | Format-Table setId, pieces, triggerEvent, triggerIntervalMs, effects -AutoSize
# SP 索引
$db.spIndex | Where-Object { $_.kind -eq 'set-skill' } | Format-Table -AutoSize
# 某对象可选装备（按 setId 分组）
$db.admissibleByObject['109001'].equipmentIdsBySlot.weapon | ForEach-Object { $db.equipment | Where-Object equipmentId -eq $_ } | Format-Table equipmentId,name,setId -AutoSize
\`\`\`
`;
await fs.writeFile(path.join(outDir, 'README.md'), readme, 'utf8');
process.stdout.write(
  `Wrote equipment-db (${characters.length} chars, ${equipment.length} equip, ${soulEssences.length} souls, ${kibos.length} kibos, ${setEffects.length} set skills, ${spIndex.length} sp entries) to ${outDir}\n`
);
