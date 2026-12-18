import {CN_LIVE_35102511_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';

const summerText = 'work/cn-open-beta-3217420/native-tables/skill-texts.json:490333';
const skillText = (...ids) => `work/cn-open-beta-3217420/native-tables/skill-texts.json rows ${ids.map(id => `${id}_1`).join(', ')}`;
const travelerSourceSlots = Object.freeze([10,12]);
const ultimateSourceSlot = Object.freeze([13]);
const liveGradeText='src/data/cn35102511CultivationCatalog.json';
const liveBuff=(characterId,elementId,label,effectSummary,extra={})=>({
  characterId,elementId,label,effectSummary,sourceSnapshotId:CN_LIVE_35102511_SOURCE_ID,
  role:'core-buff',evidencePath:liveGradeText,sourceKind:'native-counter',...extra,
});

// Player-facing states backed by a named skill description and an observed
// native lifetime. Match the receiver, or the source character for inheritance.
export const CN_CORE_BUFFS = Object.freeze([
  liveBuff(104001,104001605,'定弦 · 暴击率','每层提高 5% 暴击率，最多 6 层，持续 15 秒',{stackCap:6}),
  liveBuff(104001,104001597,'定弦 · 暗伤提高','每层提高 8% 暗属性伤害，最多 6 层，持续 15 秒',{stackCap:6}),
  liveBuff(104001,104001569,'鬼手增伤','第一被动在目标至少有 2 枚暗印记时提高鬼手伤害'),
  ...[8,16,24,32,40,48].flatMap((amount,index)=>[
    liveBuff(111001,111001597+index,'追击 · 暴伤提高',`暴击伤害提高 ${amount}%`),
    liveBuff(111001,111001603+index,'追击 · 继承暴伤',`当前主控角色继承 ${amount}% 暴击伤害提高，持续 24 秒`,{inheritsOnSwitch:true}),
  ]),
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
  {characterId:109002,elementId:109002438,role:'core-buff',label:'投枪引爆提高',
    effectSummary:'施放星鸣技或星决技后 8 秒内，消费 2 枚水印记或 2 枚光印记引爆投枪 hit3 时提高伤害（仅强化引爆段）',
    evidencePath:summerText,sourceKind:'native-counter'},
  {characterId:111001,elementId:111001553,role:'core-buff',label:'追击',stackCap:6,
    effectSummary:'定弦解锁的可触发追击次数，至多 6 次',evidencePath:skillText(11100101,11100112),sourceKind:'native-counter'},
  {characterId:112002,elementId:112002125,role:'core-buff',label:'持续治疗',sourceSlots:ultimateSourceSlot,
    effectSummary:'星决技期间每 2 秒治疗全队',evidencePath:skillText(11200213),sourceKind:'native-counter'},
  {characterId:112002,elementId:112002107,role:'core-buff',label:'持续回能',sourceSlots:ultimateSourceSlot,pairedElementId:112002125,
    effectSummary:'获得艾妮丝治疗时恢复星决蓄能',pairedLabel:'持续治疗与回能',
    pairedEffectSummary:'星决技期间每 2 秒治疗全队，获得艾妮丝治疗时恢复星决蓄能',
    evidencePath:skillText(11200213),sourceKind:'native-counter'},
  {characterId:199001,sharedWithCharacterId:199002,elementId:199001189,role:'core-buff',label:'辉映',sourceSlots:travelerSourceSlots,
    effectSummary:'全队防御百分比穿透提高 10%',evidencePath:skillText(19900101,19900112,19900201,19900212),sourceKind:'native-counter'},
  {characterId:199001,elementId:199001078,role:'core-buff',label:'突刺衔接',sourceSlots:travelerSourceSlots,
    effectSummary:'星鸣技或派生重击命中后，可接普攻触发突刺',evidencePath:skillText(19900101,19900112),sourceKind:'native-counter'},
  {characterId:199002,elementId:199002063,role:'core-buff',label:'突刺衔接',sourceSlots:travelerSourceSlots,
    effectSummary:'星鸣技或派生重击命中后，可接普攻触发突刺',evidencePath:skillText(19900201,19900212),sourceKind:'native-counter'},
  {characterId:199008,elementId:199008300,role:'core-buff',label:'喵喵连击',
    effectSummary:'期间命中附加真实伤害，施放星鸣技可获得第二段资格',evidencePath:skillText(19900801,19900812,19900813),sourceKind:'native-counter'},
].map(row=>Object.freeze(row)));

const coreBuffs = new Map(CN_CORE_BUFFS.map(row=>[row.elementId,row]));

export function getCnCoreBuff({characterId,sourceCharacterId,sourceSkillId,sourceAsset,elementId,effectId,sourceSnapshotId}) {
  const row=coreBuffs.get(elementId);
  if(!row||row.sourceSnapshotId&&row.sourceSnapshotId!==sourceSnapshotId||
    !String(effectId??'').startsWith(`cn-${row.sourceKind}:`))return null;
  if(row.sourceSlots){
    const shared=row.sharedWithCharacterId!=null;
    const sourceMatches=row.characterId===sourceCharacterId||(shared&&row.sharedWithCharacterId===sourceCharacterId);
    const asset=`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${elementId}.asset`;
    if(!sourceMatches||!row.sourceSlots.some(slot=>sourceSkillId===sourceCharacterId*100+slot)||
        sourceAsset!==asset||effectId!==`cn-${row.sourceKind}:${asset}|0`)return null;
    return (shared?Number.isSafeInteger(characterId):characterId===sourceCharacterId)?row:null;
  }
  return row.characterId===characterId||(row.inheritsOnSwitch&&row.characterId===sourceCharacterId)?row:null;
}
