const summerText = 'work/cn-open-beta-3217420/native-tables/skill-texts.json:490333';
const skillText = (...ids) => `work/cn-open-beta-3217420/native-tables/skill-texts.json rows ${ids.map(id => `${id}_1`).join(', ')}`;

// Player-facing states backed by a named skill description and an observed
// native lifetime. Match the receiver, or the source character for inheritance.
export const CN_CORE_BUFFS = Object.freeze([
  {characterId:101008,elementId:101008038,role:'core-buff',label:'阴阳聚气',
    effectSummary:'星鸣技或星决技后获得，期间可施放强化重击',evidencePath:skillText(10100801,10100812,10100813),sourceKind:'native-counter'},
  {characterId:101014,elementId:101014086,role:'core-buff',label:'木棺强化',stackCap:3,
    effectSummary:'星鸣技提升木棺 1 级，星决技提升 2 级，至多 3 级',evidencePath:skillText(10101412,10101413),sourceKind:'native-counter'},
  {characterId:102001,elementId:102001421,role:'core-buff',label:'意志',inheritsOnSwitch:true,
    effectSummary:'星鸣技或星决技后获得，切换主控角色时可继承剩余时间',evidencePath:skillText(10200112,10200113),sourceKind:'native-counter'},
  {characterId:103002,elementId:103002283,role:'core-buff',label:'强化资格',
    effectSummary:'记录强化普攻的短时衔接资格，实际施放仍受弹药与连段条件约束',evidencePath:skillText(10300201),sourceKind:'native-counter'},
  {characterId:103002,elementId:103002047,role:'core-buff',label:'弹药',stackCap:12,
    effectSummary:'记录常规弹药，至多 12 发。强化普攻消耗 1 发，耗尽可提前结束',evidencePath:skillText(10300201),sourceKind:'native-counter'},
  {characterId:107001,elementId:107001006,role:'core-buff',label:'风语',stackCap:10,
    effectSummary:'普攻或闪击命中时叠加，显示战报记录的层数，至多 10 层',evidencePath:skillText(10700101),sourceKind:'native-counter'},
  {characterId:108001,elementId:108001191,role:'core-buff',label:'炽腾',
    effectSummary:'期间可触发一次派生重击，触发后结束',evidencePath:skillText(10800101,10800112,10800113),sourceKind:'native-counter'},
  {characterId:108003,elementId:108003118,role:'core-buff',label:'蓄电',
    effectSummary:'满蓄力重击追加箭矢并消耗蓄电',evidencePath:skillText(10800301,10800312,10800313),sourceKind:'native-counter'},
  {characterId:108003,elementId:108003170,role:'core-buff',label:'蓄电',pairedElementId:108003118,
    effectSummary:'满蓄力重击追加箭矢并消耗蓄电',evidencePath:skillText(10800301,10800312,10800313),sourceKind:'native-counter'},
  {characterId:109001,elementId:109001270,role:'core-buff',label:'璀璨',
    effectSummary:'星鸣技追击后获得，普攻第四段命中后可消耗雷印记造成超限伤害',evidencePath:skillText(10900101,10900112),sourceKind:'native-counter'},
  {characterId:109002,elementId:109002157,role:'core-stance',label:'勇毅',
    effectSummary:'提升自身韧性，满蓄力投枪后消耗',evidencePath:summerText,sourceKind:'native-counter'},
  {characterId:109002,elementId:109002438,role:'core-buff',label:'投枪伤害提高',
    effectSummary:'施放星鸣技或星决技后，拥有至少 2 枚水印记或 2 枚光印记时提高投枪伤害',
    evidencePath:summerText,sourceKind:'native-counter'},
  {characterId:199008,elementId:199008300,role:'core-buff',label:'喵喵连击',
    effectSummary:'期间命中附加真实伤害，施放星鸣技可获得第二段资格',evidencePath:skillText(19900801,19900812,19900813),sourceKind:'native-counter'},
].map(row=>Object.freeze(row)));

const coreBuffs = new Map(CN_CORE_BUFFS.map(row=>[row.elementId,row]));

export function getCnCoreBuff({characterId,sourceCharacterId,elementId,effectId}) {
  const row=coreBuffs.get(elementId);
  if(!row||!String(effectId??'').startsWith(`cn-${row.sourceKind}:`))return null;
  return row.characterId===characterId||(row.inheritsOnSwitch&&row.characterId===sourceCharacterId)?row:null;
}
