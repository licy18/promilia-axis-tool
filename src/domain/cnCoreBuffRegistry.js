const summerText = 'work/cn-open-beta-3217420/native-tables/skill-texts.json:490333';

// Player-facing states backed by a named skill description and an observed
// native lifetime. The element and its receiver must both match.
export const CN_CORE_BUFFS = Object.freeze([
  {characterId:109002,elementId:109002157,role:'core-stance',label:'勇毅',
    effectSummary:'提升自身韧性，满蓄力投枪后消耗',evidencePath:summerText,sourceKind:'native-counter'},
  {characterId:109002,elementId:109002438,role:'core-buff',label:'投枪伤害提高',
    effectSummary:'施放星鸣技或星决技后，拥有至少 2 枚水印记或 2 枚光印记时提高投枪伤害',
    evidencePath:summerText,sourceKind:'native-counter'},
].map(row=>Object.freeze(row)));

const coreBuffs = new Map(CN_CORE_BUFFS.map(row=>[row.elementId,row]));

export function getCnCoreBuff({characterId,elementId,effectId}) {
  const row=coreBuffs.get(elementId);
  return row?.characterId===characterId&&String(effectId??'').startsWith(`cn-${row.sourceKind}:`)?row:null;
}
