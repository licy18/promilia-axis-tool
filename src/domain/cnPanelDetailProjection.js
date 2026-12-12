import {
  getCnPanelCultivationCatalog,
  resolveCnPetCodexBonus,
  resolveCnPetFavorabilityEffects,
  resolveCnPetGeneEffects,
  resolveCnPetPotentialAttributes,
} from './cnPanelCultivation';
import { inspectCnPetPanelAttributes } from '../simulation/mechanics/cnPetCommandRuntime';

const catalog = getCnPanelCultivationCatalog();
const geneById = new Map(catalog.petGenes.entries.map(gene => [gene.id, gene]));
const basicIds = [5, 1, 3, 7, 8];
const elementIds = [51, 52, 53, 54, 55, 56, 57, 58, 59, 60];
const statNames = {
  51: '无属性伤害增幅', 115: '冷却缩减', 118: '星鸣技冷却缩减',
  229: '超限强度', 2229: '超限强度',
};
const panelSourceIds = new Set([
  ...basicIds, ...elementIds, 6, 21, 22, 23, 24, 29, 101, 102, 105, 107, 108, 109, 110, 111,
  115, 118, 122, 123, 124, 125, 127, 129, 131, 133, 222, 226, 227, 228, 229, 230, 231,
]);
const explanations = {
  231: '影响超限伤害的会心概率。普通伤害的暴击率另行结算。',
  229: '参与超限伤害结算的独立属性。',
  230: '参与对目标造成的韧性削减。',
};
const sourceLabels = {
  'native-actor-base': ['level', '基础等级成长'],
  'native-talent-rune': ['talent', '临阶与星赐'],
  'native-completed-talent-rank': ['talent', '临阶与星赐'],
  'native-hero-grade': ['grade', '定弦'],
  'native-hero-favorability': ['favorability', '角色好感度'],
  'native-soulessence-base': ['soulessence-base', '灵子基础'],
  'native-soulessence-entry': ['soulessence-entry', '灵子词条'],
  'native-equipment-static': ['equipment', '装备属性'],
  'native-pet-favorability-return': ['pet-return', '奇波好感返还'],
  'native-home-totems': ['totems', '家园图腾'],
};
const statNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const percentNumber = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const displayText = text => String(text ?? '').replace(/调谐强度|精通(?:强度)?/gu, '超限强度');
const skillPercent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 2 });

function skillDescription(description, parameters = []) {
  let missingValue = false;
  const text = displayText(description).replace(/<br\s*\/?>/giu, '\n').replace(/<\/?[a-z][^<>]*>/giu, '')
    .replace(/\{(\d+)\}(%|点|秒|层|次|米|级)?/gu, (_placeholder, index, unit = '') => {
      const parameter = parameters[Number(index)]?.trim();
      if (!parameter) {
        missingValue = true;
        return '';
      }
      // TDSkillEntryTable.FormatSkillParamDisplay renders positive fractions as percentages.
      const value = Number(parameter);
      const shown = value > 0 && value < 1 ? skillPercent.format(value) : parameter;
      return shown.endsWith(unit) ? shown : shown + unit;
    }).trim();
  return missingValue ? `${text}（数值待确认）` : text;
}

const nameFor = id => statNames[id] ?? displayText(catalog.attributeLabels[id]?.name || `属性 #${id}`);
const isRatio = id => id === 115 || id === 118 || catalog.attributeLabels[id]?.isRatio === true;

function formatValue(id, value, raw = false, definition) {
  if (!Number.isFinite(value)) return '—';
  if (!isRatio(id) && definition?.isRatio !== 1) return statNumber.format(value);
  return `${percentNumber.format(id === 8 && !raw ? value * 100 : value / 100)}%`;
}

function stat(id, value) {
  return {
    id, name: nameFor(id), value: Number.isFinite(value) ? value : null,
    formattedValue: formatValue(id, value),
    explanation: explanations[id],
    isHighlighted: elementIds.includes(id) && value > 0,
  };
}

function advancedStats(read) {
  const commonCooldown = read(115);
  const skillCooldown = read(118);
  const cooldown = stat(115, commonCooldown);
  if (skillCooldown) {
    cooldown.formattedValue = [
      ...(commonCooldown ? [`通用 ${formatValue(115, commonCooldown)}`] : []),
      `星鸣技 ${formatValue(118, skillCooldown)}`,
    ].join(' · ');
  }
  cooldown.explanation = '通用冷却缩减（115）和星鸣技冷却缩减（118）为独立属性，按当前运行范围取用。';
  return [
    ...[231, 229, 230, 105].map(id => stat(id, read(id))),
    cooldown,
    ...[21, 29, 222].filter(id => Number.isFinite(read(id)) && read(id) !== (id === 222 ? 10000 : 0))
      .map(id => stat(id, read(id))),
  ];
}

function sourceItems(attributes, definitions) {
  const totals = new Map();
  for (const { id, value } of attributes) {
    if (!Number.isFinite(value) || value === 0) continue;
    const definition = definitions?.get(id);
    const bucket = definition?.attrGroup || catalog.attributeLabels[id]?.attrGroup;
    const baseId = bucket ? Number(bucket.split('|')[0]) : id;
    if (panelSourceIds.has(baseId) || definition?.showType > 0 || definition?.showTypeOutside > 0) {
      totals.set(id, (totals.get(id) ?? 0) + value);
    }
  }
  return [...totals].filter(([, value]) => value !== 0).map(([attrId, value]) => {
    const definition = definitions?.get(attrId);
    const displayName = definition?.displayName;
    return {
      attrId,
      name: statNames[attrId] ?? (displayName && displayName !== '-' ? displayText(displayName) : nameFor(attrId)),
      formattedValue: formatValue(attrId, value, true, definition),
    };
  });
}

function vectorItems(attributes) {
  return sourceItems(Object.entries(attributes ?? {}).map(([id, value]) => ({ id: Number(id), value })));
}

function sourceBreakdown(panel, staticRows, mode, baseline, cnHomeTotems, definitions) {
  if (mode !== '公测原表') {
    const items = staticRows.filter(row => row.value !== null).map(row => ({
      attrId: row.id, name: row.name, formattedValue: row.formattedValue,
    }));
    return {
      count: items.length ? 1 : 0,
      entries: items.length ? [{
        id: mode === '实战锁定' ? 'capture' : 'custom',
        label: mode === '实战锁定' ? '实录开局面板' : '自定义基线',
        summary: mode === '实战锁定' ? '战报同步后的属性' : '手填参考属性',
        items,
      }] : [],
    };
  }

  const groups = new Map();
  const equipment = panel?.loadout?.equipment;
  for (const component of panel?.components ?? []) {
    if (component.kind === 'native-equipment-static' && equipment?.items?.length) continue;
    const [id, label] = sourceLabels[component.kind] ?? [component.kind, '其他已编译属性来源'];
    if (!groups.has(id)) groups.set(id, { id, label, attributes: [], sourceCount: 0 });
    const group = groups.get(id);
    group.attributes.push(...(component.attributes ?? []));
    group.sourceCount += 1;
  }
  const levelSourceCount = (panel?.sources ?? []).filter(source => source.usage === 'level-base').length;
  const entries = [...groups.values()].map(({ id, label, attributes, sourceCount }) => ({
    id, label,
    summary: id === 'level' ? [`Lv.${panel?.source?.level ?? baseline.characterLevel ?? '—'}`, levelSourceCount ? `${levelSourceCount} 条等级来源` : null].filter(Boolean).join(' · ')
      : id === 'totems' ? `${Object.values(cnHomeTotems?.levelsByBuildId ?? {}).filter(level => level > 0).length} 座已配置`
        : `${sourceCount} 条来源`,
    items: sourceItems(attributes, definitions),
  }));
  for (const { item, attributes, selection, quality } of equipment?.items ?? []) {
    entries.push({
      id: `equipment-${item.id}`,
      label: displayText(item.displayName || `装备 #${item.id}`),
      summary: [`主属性 · 强化 +${selection.level}`, quality?.displayName].filter(Boolean).join(' · '),
      items: sourceItems(attributes, definitions),
    });
  }
  entries.push(
    { id: 'equipment-grade', label: '装备星级词条', summary: '合并后的静态词条', items: sourceItems((equipment?.mergedSkillEntries ?? []).flatMap(row => row.attributes ?? []), definitions) },
    { id: 'equipment-sets', label: '装备套装', summary: '已激活的静态套装属性', items: sourceItems((equipment?.setActivations ?? []).flatMap(row => row.attributes ?? []), definitions) },
  );
  const nonempty = entries.filter(entry => entry.items.length);
  return { count: nonempty.length, entries: nonempty };
}

function activeSkills(panel, baseline, hero, loadoutCatalog, locked) {
  const loadout = panel?.loadout;
  const soul = loadout?.soulessence;
  const matchesResolved = (origin, row, predicate) => loadout?.resolvedEffects?.find(effect =>
    effect.origin === origin && effect.skillId === row.skillId && effect.level === row.level && predicate(effect),
  );
  const soulessence = (soul?.skills ?? []).map(({ entry, source }) => {
    const resolved = matchesResolved('soulessence', { skillId: entry.skillId, level: entry.skillLv },
      effect => effect.soulessenceId === soul.item.id);
    return {
      id: `soul-${entry.Id}`,
      name: displayText(source.skillName || entry.displayName || soul.item.displayName),
      badge: `${soul.selection.grade} 星`,
      context: [displayText(soul.item.displayName), soul.sameProfession ? '职业匹配' : null].filter(Boolean).join(' · '),
      description: skillDescription(entry.displayDescription || source.displayDescription || source.displaySummary, entry.displayParameters),
      status: !soul.sameProfession ? '职业不匹配' : resolved ? '已接入' : '待接入',
      note: resolved?.scopeNotice,
    };
  });
  const equipment = (loadout?.equipment?.mergedSkillEntries ?? []).map(row => {
    const resolved = matchesResolved('equipment-grade', { skillId: row.row.skillId, level: row.level },
      effect => effect.skillEntryId === row.skillEntryId);
    return {
      id: `entry-${row.skillEntryId}`, name: displayText(row.row.displayName),
      badge: row.level == null ? '' : `Lv.${row.level}`,
      description: skillDescription(row.row.displayDescription, row.level == null ? [] : row.row.displayParameters),
      status: row.mergeReady === false || row.dynamic && !resolved ? '待接入' : '已接入',
      note: resolved?.scopeNotice,
    };
  });
  for (const row of loadout?.equipment?.setActivations ?? []) {
    const set = loadoutCatalog?.tables?.accessory_set?.find(entry => entry.id === row.setId);
    const level = loadoutCatalog?.tables?.skill_level?.find(entry => entry.skillId === row.skillId && entry.level === row.level);
    const resolved = matchesResolved('equipment-set', row, effect => effect.setId === row.setId);
    equipment.push({
      id: `set-${row.setId}-${row.pieces}`,
      name: displayText(set?.displayName || resolved?.displayName || `套装 #${row.setId}`),
      badge: `${row.pieces} 件套`, status: row.dynamic && !resolved ? '待接入' : '已接入',
      description: skillDescription(level?.displayDescription || level?.displaySummary || level?.skillName) ||
        sourceItems(row.attributes ?? []).map(item => `${item.name} ${item.formattedValue}`).join(' · '),
      note: resolved?.scopeNotice,
    });
  }

  const compiledGrade = panel?.gradeAttributes;
  const gradeLevel = locked ? baseline.capturedGrade ?? null : compiledGrade?.source?.grade ?? baseline.grade ?? 0;
  const grade = gradeLevel > 0 ? (compiledGrade?.components ?? []).filter(component => component.grade > 0 && component.attributes?.length)
    .map(component => ({
      id: `grade-${component.grade}`, name: '定弦属性加成', badge: `${component.grade} 弦`, status: '已接入',
      description: sourceItems(component.attributes).map(item => `${item.name} ${item.formattedValue}`).join(' · '),
    })) : [];
  if (gradeLevel > 0 && compiledGrade?.initialElementIds?.length) {
    grade.push({
      id: 'grade-opening', name: '开场定弦效果', badge: `${gradeLevel} 弦`,
      status: compiledGrade.initialElementRuntime === 'unbound-source' ? '待接入' : '已接入',
      description: `原表开场元素 ${compiledGrade.initialElementIds.map(id => `#${id}`).join(' · ')}`,
    });
  }
  if (gradeLevel > 0 && compiledGrade?.skillReplacements?.length) {
    grade.push({
      id: 'grade-replacements', name: '定弦技能替换', badge: `${gradeLevel} 弦`, status: '已接入',
      description: compiledGrade.skillReplacements.map(({ sourceSkillId, targetSkillId }) => {
        const action = hero?.actions?.find(entry => entry.skillId === sourceSkillId);
        return `${action?.name ?? `#${sourceSkillId}`} → #${targetSkillId}`;
      }).join(' · '),
    });
  }
  return { soulessence, equipment, grade, gradeLevel };
}

function buildPetPanel(deployment, petBaseline, baseline, panel, cnPetCodex, locked) {
  if (!deployment) return null;
  const { petId, petLevel, petFavorabilityLevel, geneSlots, potentialLevelsByAttrId } = deployment;
  const petSource = petBaseline?.source;
  let inspected;
  let notice = petBaseline?.notice;
  const ownerPanelPending = baseline.nativePanel && !panel && petFavorabilityLevel != null;
  if (!locked && petSource && !ownerPanelPending) {
    const owner = {
      cnCultivationAttributes: panel,
      ...(baseline.nativePanel ? {} : {
        cnReferenceAttributes: { kind: 'explicit-actor-reference-attributes', attributes: customRows(baseline)
          .map(({ id, effectiveValue }) => ({ id, baseValue: effectiveValue })) },
      }),
    };
    try {
      inspected = inspectCnPetPanelAttributes({ owner, deployment, source: petSource, cnPetCodex });
    } catch {
      notice = '当前奇波面板来源不足';
    }
  }
  const captured = petBaseline?.capturedOpeningPanel?.attributes;
  const read = locked ? attrReader(captured) : id => {
    const value = inspected?.panel.get(id);
    return id === 8 && Number.isFinite(value) ? value / 10000 : value;
  };
  if (!locked && ownerPanelPending) {
    notice = '主人原表属性暂不可用，继承预览待加载';
  }
  const potential = inspected?.cultivation?.potential ??
    resolveCnPetPotentialAttributes({ petId, petLevel, potentialLevelsByAttrId });
  const favor = inspected?.cultivation?.favorability ?? resolveCnPetFavorabilityEffects({ petId, level: petFavorabilityLevel });
  const genes = inspected?.cultivation?.genes ?? resolveCnPetGeneEffects({ geneSlots });
  const codex = inspected?.cultivation?.codex ?? resolveCnPetCodexBonus({ petId, cnPetCodex });
  return {
    name: petBaseline?.name || petSource?.pet?.name || `奇波 #${petId}`,
    level: petLevel,
    basicStats: [...basicIds, 229, 230].map(id => stat(id, read(id))),
    notice: locked ? captured?.length ? '实录开局属性' : '暂无实录奇波开局属性' :
      inspected?.panelSource === 'declared-combat-panel' ? '含手填战斗面板覆写' : notice,
    potential: potential.dimensions.map(row => ({
      id: row.attrId, name: row.name,
      value: row.level == null ? (locked ? '未记录' : '默认模板') : `${row.level} 档`,
    })),
    favorability: {
      level: favor.level,
      returnItems: vectorItems(favor.heroReturnAttributes),
      inheritItems: vectorItems(favor.petInheritAttributes),
      inheritRatio: favor.level == null ? '—' : formatValue(7, favor.petInheritRatioBps),
      note: locked ? '实战以开局捕获值为准' :
        baseline.nativePanel === 1 ? '返还计入主人公测原表 · 继承为客户端公式参考' :
          '返还为预配置，仅计入主人公测原表 · 自定义主人亦可按客户端公式参考继承',
    },
    genes: genes.slots.map(slot => ({
      ...slot, name: geneById.get(slot.geneId)?.name ?? `因子 #${slot.geneId}`,
      description: [displayText(geneById.get(slot.geneId)?.description),genes.skillStatuses[slot.geneId]?.reason]
        .filter(Boolean).join('\n'),
      status: genes.skillStatuses[slot.geneId]?.label ?? '静态属性',
    })),
    codex: { items: vectorItems(codex.attributes), note: codex.scopeNotice },
  };
}

function attrReader(rows = []) {
  const values = new Map(rows.map(row => [row.id, row.effectiveValue]));
  return id => values.get(id);
}

function customRows(baseline) {
  return [[5, baseline.actorMaxHp], [1, baseline.attack], [3, baseline.actorDefense],
    [229, baseline.mastery], [230, baseline.breakValue]]
    .filter(([, value]) => Number.isFinite(value))
    .map(([id, effectiveValue]) => ({ id, effectiveValue }));
}

export function buildCnActorPanelDetail({
  characterId, characterName, hero, baseline = {}, cultivation, loadoutCatalog,
  petDeployment, petBaseline, cnHomeTotems, cnPetCodex, isRecoveredReplay = false,
}) {
  const locked = Boolean(isRecoveredReplay || baseline.capturedOpeningPanel);
  const modeLabel = locked ? '实战锁定' : baseline.nativePanel ? '公测原表' : '自定义面板';
  const panel = !locked && baseline.nativePanel ? cultivation?.panel : null;
  const captured = baseline.capturedOpeningPanel?.attributes;
  const definitions = new Map((loadoutCatalog?.tables?.battle_info ?? []).map(row => [row.attrVal, row]));
  const readCompiled = attrReader(locked ? captured : panel?.attributes ?? (baseline.nativePanel ? [] : customRows(baseline)));
  const read = id => readCompiled(id) ?? (panel && [105, 115, 118].includes(id) && definitions.get(id)?.attrDefault === 0 ? 0 : undefined);
  const basicStats = basicIds.map(id => stat(id, read(id)));
  const advanced = advancedStats(read);
  const elementStats = elementIds.map(id => stat(id, read(id)));
  const active = activeSkills(panel, baseline, hero, loadoutCatalog, locked);
  const calculationNotes = [
    locked ? (captured?.length ? '使用实录开局属性，沿用战斗同步面板。' : '暂无该角色的实录开局属性。')
      : baseline.nativePanel ? '公测原表面板包含已配置并编译的等级、临阶、星赐、定弦及装配属性。'
        : '自定义面板展示手填参考项，缺少面板来源的属性显示为「—」。',
    locked ? '实录属性沿用已同步的培养结果。'
      : baseline.nativePanel ? '角色好感、奇波好感返还和家园图腾按已配置的公测原表属性入账。'
        : '角色好感、奇波好感返还和家园图腾计入未锁定的公测原表角色。',
    '奇波图鉴属性仅作用于对应出战奇波。条件触发技能按实际战斗条件结算。',
    '角色第二被动（P2）当前暂未接入。',
  ];
  if (baseline.nativePanel && !locked && !panel) calculationNotes.unshift('暂无可用的公测原表编译面板。');
  return {
    characterId, characterName: characterName || hero?.name || `角色 #${characterId}`,
    modeLabel, basicStats, advancedStats: advanced, elementStats, activeSkills: active,
    sourceBreakdown: sourceBreakdown(panel, [...basicStats, ...advanced, ...elementStats], modeLabel, baseline, cnHomeTotems, definitions),
    calculationNotes,
    petPanel: buildPetPanel(petDeployment, petBaseline, baseline, panel, cnPetCodex, locked),
  };
}
