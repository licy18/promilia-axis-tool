const empty = Object.freeze([]);
const standalone = Object.freeze({ build: '3217420', source: 'full-planning-report', grade: 0,
  precedingSkillId: null, inputStartMs: 0 });
const summerAfterStarSkill = Object.freeze({ ...standalone, precedingSkillId: 10900212, inputStartMs: 1800 });

function tiers(evidence, rows) {
  return Object.freeze(rows.map(([chargeDurationMs, description, targetControlId, targetFormIndex]) => Object.freeze({
    key: chargeDurationMs == null ? 'auto' : `hold-${chargeDurationMs}`,
    label: chargeDurationMs == null ? '自动' : `${chargeDurationMs}ms`,
    chargeDurationMs, description, targetControlId, targetFormIndex, evidence,
  })));
}

// The target identifies the observed release in this evidence context.
// The simulator still resolves each input against its current state.
const bySkill = new Map([
  [10900210, tiers(summerAfterStarSkill, [
    [null, '沿用自动蓄力，拥有勇毅时可投枪', 10900241, 1],
    [120, '短按后松手，走重击突刺', 10900241, 0],
  ])],
  [10800310, tiers(standalone, [
    [null, '沿用自动蓄力', 10800342, 0],
    [120, '第一段蓄力箭', 10800310, 1],
    [600, '第二段蓄力箭，命中后生成弱闪电球', 10800341, 0],
    [1200, '第三段蓄力箭，命中后生成闪电球', 10800342, 0],
  ])],
  [19900310, tiers(standalone, [
    [null, '沿用自动蓄力', 19900343, 0],
    [120, '第一段蓄力攻击', 19900341, 0],
    [1200, '第二段蓄力攻击', 19900342, 0],
    [2000, '第三段蓄力攻击', 19900343, 0],
  ])],
  [10800210, tiers(standalone, [
    [null, '沿用自动蓄力', 10800210, 0],
    [120, '第一段蓄力攻击', 10800210, 1],
    [2000, '第二段蓄力攻击', 10800210, 2],
  ])],
]);

export function listCnChargeTierPresets(characterId, skillId) {
  const id = Number(skillId);
  return Math.floor(id / 100) === Number(characterId) ? bySkill.get(id) ?? empty : empty;
}
