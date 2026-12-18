import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {getCnStaticChargeEvidence} from './cnStaticHandoffCatalog';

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

export function listCnChargeTierPresets(characterId, skillId,sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID) {
  const id = Number(skillId);
  if(Math.floor(id / 100)!==Number(characterId))return empty;
  if(sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID)return bySkill.get(id)??empty;
  if(sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID)return empty;
  const measured=getCnStaticChargeEvidence(Number(characterId),id,sourceSnapshotId);
  const unique=new Map();
  for(const row of measured){
    const key=row.chargeDurationMs==null?'auto':`${row.targetControlId}:${row.targetFormIndex}`;
    if(row.chargeDurationMs!=null&&row.targetStartMs!==row.chargeDurationMs)continue;
    if(!unique.has(key))unique.set(key,row);
  }
  return tiers(Object.freeze({...standalone,build:'35102511',source:'native-handoff-replay'}),
    [...unique.values()].map((row,index)=>[row.chargeDurationMs,
      row.chargeDurationMs==null?'沿用自动蓄力':`第 ${index} 段蓄力后松手`,row.targetControlId,row.targetFormIndex]));
}
