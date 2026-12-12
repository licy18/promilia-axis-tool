# 3217420 装备副词条与四场深渊复算

## 可派单结论

**公测普通可穿戴装备的副词条由装备星级自动生成。** 冻结的 147 件 `accessory` 全部能按 `subAttr` 连到 `accessory_skillEntry`，连到旧随机属性库 `accessory_sub` 的为 0 件，`subParameter` 也全部为 0。四场的 59 件有效佩戴实例均只有随机栏零值占位。建议继续使用当前的装备 ID、强化、品质、星级与套装模型，展示确定的星级词条、合计和触发支持；不派单手填随机词条或洗练模拟。

**现有计算代码已经包含主／元素属性、强化、品质、星级属性、套装与相应技能引用。** 用当前 `resolveNativeEquipment` 读生产目录、按属性包量化口径输出后，逐件 59/59、94/94 主属性键、12/12 星级属性向量、12/12 套装属性向量精确，已登记的星级／套装动态技能 ID 与等级也均为 12/12 组匹配。直接比较现有本地浮点值与协议回解值时，94 个字段只有 69 个完全相等，另一处真实差异是服务器截断边界。当前实录伤害路径直接以开局同步为准，不能用本地推导再次覆盖或叠加。

**32/453 个未通用自动接入的效果档里，12 个是装备星级技能，20 个是灵子。** 装备两项为「壁立」1003／19991002 和「生息」1005／19991003，各 Lv10–15，各六档。缺口是有来袭场景的运行时事件，不影响这些词条的静态加值，也没有出现在本次四场的开局装备技能列表。现有固定无来袭 Boss 已有明确的关闭分支。

## 证据和取样口径

- 原表：`C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables/delivery/ResourcesAssets/Config/NewTable/`。简中：`delivery/ResourcesLang/chs/Table/`。版本来源见 `cn-pc-3217420-text-tables/sources.json:6–36`。报告中的行号均指冻结副本，未混入较新客户端表。
- C#：仓库 `work/cn-open-beta-3217420/managed-code/AccessoryManager-3217420.cs`；附加类型从同目录 `inspection/Assembly-CSharp.dll` 读取。来源 `managed-code/report.json:9–37`，SHA-256 `7a603757c39c41c0c9c9ca5c8c8c418f5787a0df7ce84f761b1ccd2d360f5434`，MVID `feab920e-a7ae-4440-814a-5149b8b04ba8`。REA 类型证据 `ev_51657e6ddefcf7f667a1ec61eab8d990cf5c225fcb4bf82864445c22ab6640ed` 有元数据容量限制。下文 C# 行号由 `ilspycmd --disable-updatecheck -t <type> <Assembly-CSharp.dll>` 复现，临时输出在 `%TEMP%\azpr-equipment-3217420-9372eb9e`。
- 实录：`C:/Users/CORE/Downloads/{12071927,12082129}/战斗复盘_{1,2}.json`。开局包 `SCAbyssHeroInfoSync.heros[].oguid` 锁定装备 GUID，逐件实例来自 `configurationSnapshot.participants[].ornaments`，通过角色原始 GUID 和装备 GUID 联接。报告导出器按角色 `oguid` 从已观测背包状态复制实例，见 `C:/Codex/AzPr Map/desktop/progress/battle_export.py:65–81,157,295–296`。`wguid` 在该合同是灵子实例 ID，武器也是 `oguid[0]`。四份报告本身未附开局背包的独立原始 `SCGetAllEquipOrnament`／`SCUpdateOrnament`。将装备实例表和紧随的 `SCHeroAttrInfoSync` 按记录核对。`staticConfigurationReference` 声明 3371141、`captureClientBuildVerified=false`。结论是冻结 3217420 数据与这些实际属性包的数值兼容性。

## 原表、可达性和约束

| 表（JSON） | 主键、行数 | 字段与用途 |
|---|---|---|
| `accessory` | `id`，147 | `rarity,type,headRank,position,setId` 为稀有度、部位、前缀、职业、套装；`mainAttr/elementAttr` 为主／元素组；`subAttr/subParameter` 为词条组链；其余为经验、熔炼、同调费用、贴图、道具、获取与分解。这里 `subAttr` 实际连接星级词条。 |
| `accessory_main` | `id`，5382 | `groupId,mainAttrId,AttrType,level,battleInfo,battleInfoName,value,patternId`。按组和强化级读，`battleInfo` 全部单 ID。组内以 `mainAttrId` 区分行。 |
| `accessory_level` | `Id`，2998 | `accessoryId,rarity,level,slot,item,return_item,unlock_entry,smelt_point`。实际当前装备联接 2044 行；另 954 行的 `accessoryId` 不在主表。 |
| `accessory_quality` | `id`，5 | `name,value`。新手／进阶／精良／史诗／传奇对应 +6000/+7000/+8000/+9000/+10000 基点主属性加成，品质 0 为不加成。 |
| `accessory_upgrade` | `Id`，13 | `rarity,grade,count,cost`。白／绿／蓝／紫／金的最高星级分别为 1／1／2／3／6，`count` 为消耗同名件数。 |
| `accessory_skillEntry` | `id`，785 | `groupId,subAttrId,star,skillId,skillLv`。此处 `skillId` 链 `skill_entry.skillEntryId`，不是直接的战斗技能 ID。最大 `subAttrId=5`，不把 0 星是否已解锁写死。 |
| `skill_entry` | `Id`，654 | `skillEntryId,skillLv,skillId,subSkillId,mainAttr,skillType,icon,skillName,skillCommonDesc,skillDesc,skillParam`。由装备直接引用的不同条目／等级对 91 个，其中 72 对有静态 `mainAttr`。更高等级能由多件同词条叠出。 |
| `accessory_set` | `id`，10 | `skill` 是 `件数#技能ID`，另有 `name`。静态效果由 `skill → skill_level → skillsub_attrup`，动态走原生战斗图。 |
| `accessory_sub` | `Id`，83 | `groupId,type,parameter,weight,minValue,maxValue,patternId`。2／3／4／5 各 20 个随机属性候选，10001 为三条 type 2 的 19997001 技能占位。不在普通装备可达链。 |
| `accessory_sub_parameter` | `id`，410 | `groupId,sort,type,parameter,minValue,maxValue,quality`。137 组、最多排序 4，全是 type 1／quality 1，410 行 min=max。现役 147 件的 `subParameter=0`。按装备 ID 猜中 25 组不构成真实联接，也不能把同组强行叠到星级词条。 |
| `accessory_sub_parameter_num`、`accessory_subdesc`、`accessory_filter` | `id` 5、`Id` 21、`id` 41 | 前者只含 `id,rarity`；中间为 `battleInfo,desc`；后者为 `name,type,battleinfoID`，描述和筛选不会生成副属性。 |
| `accessory_interim` | `id`，65 | `accessoryid,level,mainAttr,accessorysub`。试玩固定覆盖，64 行给 1 条、1 行给 6 条，字段注释“最多 6 条，相同最多 3 个”适用于此表；现行普通装备范围无此规则。 |
| `accessory_customed`、`accessory_rarity_score`、`accessory_score`、`accessory_score_rule` | `id` 371／5、`ID` 6、区间下界 6 | 定制 `accessoryId,extra,kiboScore,score,scoreLimit,grade,quality`，稀有度分数区间、评分展示与评分区间的概率／增量。C# 保留 score 同步，主属性路径未读 score。 |
| `accessory_product`、`accessory_pet_product`、`pet_accessory_rarity_product` | `id` 22／100／7 | 制作配方和掉落入口、奇波评分对五品品质权重的调整、制作稀有度约束（`laborScore,rarity_all`）。影响获得过程，计算使用结果 `quality`。另有 `accessory_recommend(69)`、`accessory_recommend_rarity(6)`、`accessory_smelt(0)`，无另一个装备属性来源。 |

简中表可核对 `lang_accessory(711)`、`lang_accessory_main(5382)`、`lang_accessory_quality(5)`、`lang_accessory_subdesc(21)`、`lang_accessory_filter(41)`、`lang_accessory_set(10)`，星级词条用 `lang_skill_entry(2739)` 与 `lang_battle_info`。属性 229 统一写“超限强度”，`2229` 是该组额外数值，`231` 是超限强度增幅等比率键，`230` 是破韧值。

### 强化与“随机库”边界

- `AccessoryManager-3217420.cs:65–72` 给出五槽 `1 Weapon / 2 Coat / 3 Pants / 4 Earring / 5 Ring`。各稀有度在五槽都没有普通随机池。实际主表的强化上限为白／绿／蓝／紫／金 **+5／+5／+7／+12／+15**。已联接的 2044 行中，白绿蓝紫的 `unlock_entry` 一直为 0，金色 96 件从 +0 到 +15 恒为 2。金装这个字段存在，并未随强化跳档，也没有一条可达的随机属性池。用 `accessory_skillEntry` 与 `star` 决定展示档位。
- `TDAccessoryLevelTable:15–35,53–69` 的遗留查询按稀有度与词条序号取最早出现的非零 `unlock_entry`，扫描全表时所得白／绿／蓝／紫为 1@0、2@3、3@6、4@9 的前缀，金色 1@0、2@0；多数来自另 954 行。 `game.json:592` 还留有 `ACCESSORY_SUB_LEVEL=2|5|8|12`，`812` 有锁词条消耗，`2952` 有旧同调评分公式参数。这些行没有建立当前饰品的抽取、跳档、属性互斥与洗练语义。 `AccessoryManager-3217420.cs:1584–1628,2318–2350` 将强化、升星与继承交给服务器，查实的本地属性聚合没有独立洗练／附魔倍率。
- `AccessoryManager-3217420.cs:909–932` 可按 `floor((当前-最小)/((最大-最小)/5))` 夹到 0–4 给旧随机值着色。五个 UI 色带不能当作五个离散 roll 或生成算法。收包依然读 `Ornament.infos[].type/key/val/sort`（1799–1815），普通 `GetSubAttByIdAndGrade` 并不以该列表为输入。试玩分支 821–862 可按 `accessory_interim.accessorysub → accessory_sub` 读固定值，与公开装备不同。
- 当前确定词条可和主属性同属性共存，不应做同名封禁。全表存在 53 件装备、116 个装备×星级词条×属性匹配行。例如上装 1020111 的主属性 2005 在一星（`accessory_skillEntry.id=2 → skill_entry.Id=61`）另加 300；可通过 `accessory_skillEntry → skill_entry.mainAttr` 复查；实际日志也有同角色 `1001/2005` 同时出现在单件与星级子模块。多件相同 `skillEntryId` 按既有规则叠加等级，不能根据同一个属性 ID 合并技能，也不能用过去的随机条目数量限制星级词条。在试用边界和普通当前计算之外，没有证据可定义主/副互斥、roll 步长或天然毕业随机档。

### 冻结原表中的旧属性 ID 和范围

这些范围仅用于记录原表与排除关系。非比率属性为点数，百分比/比率属性为整数基点。表见 `accessory_sub.json:47–867`、`accessory_sub_parameter.json:47–4097`、`battle_info.json` 的 `attrVal` / `isRatio`。

| ID / 属性 | 旧池 2；3；4；5 最小–最大 |
|---|---|
| 2001 攻击；2003 防御；2004 法防保留键 | 8–12 / 10–14 / 10–14；10–15 / 13–18 / 13–18；12–17 / 15–21 / 15–21；15–22 / 18–26 / 18–26 |
| 2005 生命 | 131–187；163–233；191–273；239–341 |
| 1001 攻击%、1005 生命% | 180–260；230–330；270–380；340–480 |
| 1003 防御%、1004 法防保留键 | 240–340；290–420；340–490；430–620 |
| 23 治疗、52–60 火／风／地／木／冰／水／雷／光／暗伤害增幅 | 160–220；200–280；230–330；290–410 |
| 7 暴击率 | 170–240；210–300；250–360；310–440 |
| 8 暴击伤害 | 340–490；430–610；500–710；620–890 |

固定副属性库的全量不同值按属性归并如下。 `7` 190/250，`8` 390/500，`21` 伤害增幅 190/240，`22` 伤害减免 90/100/130，`23` 360/460，`52/53/55/57/58/59` 各 330，`63/64/66/68/70` 对应元素减免各 150/200，`105` 能量回复增幅 1250/1600，`222` 架势条破坏效率 780/1000，`229` 超限强度 20/26，`1001/1005` 220/260/330，`1003/1004` 300/350/460，`2001` 25/37，`2005` 149/223。这些是不同固定行的取值，未在公开装备上取得随机档证据。

## 原生计算与现有代码

1. **主属性及元素主属性。** `AccessoryManager-3217420.cs:430–484` 由 config ID 获取两个组，按 `level` 选行，计算 `f32(f32(tableValue) × f32(1 + f32(quality.value / 10000)))`。0 品质乘 1。显示白字由属性模块来源决定，装备属性按 ID 进入基础／百分比／额外分组。 `getMergeAttDic:564–579` 是只聚合 mainAtt 的帮助函数，不是协议计算入口。真正主/元素两者需要同时核对。
2. **星级词条。** `AccessoryManager-3217420.cs:405–412,486–512,531–560`，`Azur.Gameplay.Table.TDAccessorySkillEntryTable:11–73`：以 `subAttr/groupId` 分组、按 `subAttrId` 选择确切星级或最近已解锁的行。尚未达到首档的条目可展示锁定。由 `(skillEntryId,skillLv)` 查 `skill_entry`。项目 `src/domain/nativeEquipment.js:51–89` 将同 ID 的有效等级相加，截到表最高档并加该档 `mainAttr`，动态引用保留独立。两条非静态类合并触发旧条件在代码中有 pending 防守；当前装备直接映射 91 对的 `skill_entry.skillType` 都是 1。 `AccessoryManager:593–636,764–815` 独立计算已达件数的套装项。
3. **属性包与显示。** 英雄 `HeroAttrModuleType.HamtOrnament=2`，实录 `sub_module_id=0..4` 为装备单件对应的五个 `oguid` 序号，`6` 是套装，`7` 是星级合并。 `Azur.Gameplay.PlayerModule.HeroData:160–178,198–272` 消费同步子模块，`Lens.Gameplay.UI.Util.GameUtil:140–158,258–325` 已提供协议转客户端与技能主属性的消费链。先将协议缩放集合 `[1,3,5,201,229,230]` 除以 10000；按 ID 千位 0／1／2 入基础／百分比再除 10000／额外。比如 1001 为攻击百分比，2001 为额外攻击。分组结算 `base*(1+percent)+extra`，见 `GameUtil:469–502`。显示白字只认英雄模块 0、1，`GameUtil:329–339`；模块 2 不成为显示白字来源。 `src/simulation/mechanics/cnProtocolAttributes.js:1–79` 对本地 `client-raw` 和已打包协议分别解码并共用桶。
4. **独立量化边界。** 3217420 客户端本地 `AccessoryManager` 与当前 `nativeEquipment.js:36–49` 均返回 float32，保留分数。四场协议的正值主／元素属性全部吻合 `wire = trunc(clientRaw) × scale(attrId)`，`scale` 为上列六个 ID 用 10000，其余 1。观察能区分截断和四舍五入，也能区分先缩放还是先截断；没取得服务器打包源码和负数样本时不把此结果推广到任意负值或未见属性。尚无依据把本地原生预览全面改为截断。若产品要与服务器开局一模一样，建议在现有单件静态出口明确加来源绑定的服务器式量化，禁止作用到捕获面板、动态项或客户端展示上。

## 四场实录复算账

`src/data/cn3217420LoadoutCatalog.json` 为当前生产版本。以现有 `resolveNativeEquipment` 逐件解析 `id,lv,quality,grade`，从结果分别将主值协议量化、取已生效的套装和星级贡献，独立与 `mod2` 按子模块比较。没有把观察属性回填给计算器；公式预检查另直接扫过冻结原表。运行时载入的是现有函数正文，测试中仅将其版本检查依赖替换为相同 3217420 身份判定。当前 `compileCnLoadoutAttributes:42–45` 确实把 resolver 的合成属性交给模块 2，不只是 UI 展示。

| 房间 / 文件 | 锁队 → 属性包原始行 | 部位主属性 | 套装属性与技能 | 星级属性与技能 |
|---|---|---:|---:|---:|
| 34870 / 12071927/战斗复盘_1.json | 703 → 704 | 15/15 件、24/24 键 | 3/3 | 3/3 |
| 34880 / 12071927/战斗复盘_2.json | 2104 → 2105 | 14/14 件、22/22 键 | 3/3 | 3/3 |
| 34890 / 12082129/战斗复盘_1.json | 457805 → 457806 | 15/15 件、24/24 键 | 3/3 | 3/3 |
| 34900 / 12082129/战斗复盘_2.json | 459729 → 459730 | 15/15 件、24/24 键 | 3/3 | 3/3 |

- 样本是 12 名角色×5 位置，34880 夏儿 `oguid[0]=0`。59 次装备命中 38 个实例 GUID、28 个配置 ID，品质 1…5 均覆盖，强化为 +0（51）／+10（4）／+12（4），星级 0（53）／1（2）／2（4）。所有实例 `score=0`，`affixes=[{type:1,id:0,val:0}]`，无 `infos`。四份首先证明当前范围无需任何随机项或同调值就能解释全量模块，不证明所有阶段、服和未来版本的网络协议都不会发送旧字段。
- 34870 小玉武器 GUID 191，`1468611`、+12、品质 3。`accessory_main.json:55514,55690` 两行为 1001=1275、53=1530，结果 2295、2754 与 704 行 mod2/0 完全一致。耳饰 584（1460511 +10 品质 4，主／元素行 30148、30324）本地为 2137.5、2565，实录为 2137、2565。
- 34880／34900 戴 GUID 235 的 `1463711` 的主组实际是 `1463611`，`accessory.json:2205` 和 `accessory_main.json:39542` 为该回跳的证据。+0 品质 4 在破韧键 230 得 43.7，`trunc(43.7)*10000=430000`；如果先扩容再取整就是 437000，会错 7000 个协议单位。 `1464411`（行 42006）品质 3 同样验证 41.4→410000（差 4000）。另有 25/94 个字段，本地 float 值直接按协议放大后不完全相等，候选截断解释全部，不需要新增副属性。
- 34870 小玉 mod2/7 的 `{1003:1200,2001:50,2005:750,2229:70,231:175}` 加 `19991014 Lv1`，mod2/6 为 `{2229:120}` 加 `19998201 Lv1`，均由现有代码解析命中。开局表对动态项验证的是 ID、等级与归属，不声称已逐事件复验四场动态触发。

## 32 个未通用自动接入效果的归属

以 `src/data/cn3217420LoadoutEffects.json.gradeSkills` 当次磁盘快照为准，两套 automatic 标志一致。用 `skillEntryId` 与 `accessory_skillEntry.skillId` 及 `soulessence_grade.skillId` 独立联接，453 档没有跨两路重复归属。

| 来源 | 通用已接入 / 总数 | 未通用接入 |
|---|---:|---|
| 装备星级 | 56/68 | 壁立 `1003 → 19991002` Lv10–15（entry row 40–45），`native-event-stream-pending`；生息 `1005 → 19991003` Lv10–15（entry row 70–75），`actor-shield-reaction-scheduling-pending`、`empty-effect-profile`、`native-root-scheduling-pending`。 |
| 灵子 | 365/385 | 甜点时光 `1900320`、星之种 `1900760`、安睡吧，宝贝 `1900770`、编织温暖 `1901140` 各 Lv1–5。 |
| 四件套 | 10/10（独立分母） | 当前目录无未通用项。 |

壁立和生息的静态 `2003`／`2005` 已随 merge 接入。12 个未自动档都可由不同槽位叠到，按每槽可选条目枚举得到 Lv10–15 均可达（理论累加上限分别 17、22，实际按技能表封顶）。它们的 `nativeFixedSceneEffects` 在固定无来袭场景均无启动根，理由 `enemy-does-not-attack`。壁立触发根/属性节点为 199999152/153，生息为 199999154/162/163（触发/护盾/Buff）。 `src/simulation/mechanics/cnLoadoutAttributes.js` 已区分通用 automatic 与固定场景 graph reference。先保留该作用域，开放有来袭场景时再按受击与护盾回调补完；禁止把缺事件当成静态漏算。

## 数据合同、前端与派单

**当前合同继续为 `nativeEquipment[] = {id, level, quality, grade}`。** ID 在现行 `accessory`，level 用实际装备 ID 的档，quality 为 0／1–5，grade 取稀有度允许的 0 到最高星，同部位一件。套装按当前佩戴推导。星级词条可作为只读投影返回 `{subAttrId,firstUnlockStar,activeStar,skillEntryId,mergedLevel,attributes,effectStatus}`，依赖当前目录，随换装或改星级重算。可核实的动态或静态状态由计算核心提供。

根据更新后的实际功能范围，生产存档不引入 `nativeEquipment[].subStats` 输入字段。若外部旧实验格式已出现该键，空数组允许归一为现有形状，非空由来源检查给出明确的“当前版本无可选随机副词条”诊断，不转换成额外属性。保留旧存档原有 level/quality/grade。实录使用 `cnRecoveredAbyssCalculation.js:81–130` 的 `capturedOpeningPanel`，以及同一来源的捕获动态技能，不能把自由面板静态贡献再叠入；现有 `audit-manual-axis.mjs:1821–1831` 也将佩戴实例归一化为这四个字段。

| 责任单 | 独占文件 | 建议验收 |
|---|---|---|
| Builder-Sol 核心 | `src/domain/nativeEquipment.js`、`src/simulation/mechanics/cnLoadoutAttributes.js`、需要时 `cnProtocolAttributes.js`，`src/data/cn3217420Loadout{Catalog,Effects}.json` 与对应生成脚本、simulation/domain 测试。负责现有星级词条来源归一、可选的实录量化适配和来袭场景任务拆分。 | 59/59 件、94/94 字段、4×3 组星级和套装均逐项对照通过。构造 +10 品质4 的 2137.5、破韧 43.7 测先截断再缩放。测试两个同 ID 叠档及脱下减级、套装件数跨界、同属性与主词条共存、旧草稿及捕获面板。 |
| Builder-H，或 Sol 完成核心后另接 UI | `src/features/workbench/CnDirectLoadoutModal.vue`、`NativeEquipmentPanel.vue`、UI 专属投影组件、`src/views/Workbench.vue` 仅界面接线、对应 `src/__tests__/workbench/` 与 `e2e/`。 | 原快捷槽点击直接到居中卡片弹层。改星／强化或品质后，当前装配列表显示已生效项、下一星解锁项与累计等级，无手填副词条。可给“预览满星”快捷参考，选择后显式提交，取消无改动。现有 `NativeEquipmentPanel.vue:77–84` 等原生 select 如处于核心可见面板，沿规范换成卡片/按钮或滑条加数字输入。桌面双尺寸、390px、双主题、Tab/Esc、保存恢复核验。 |

两单共享接口不共享文件写入；若由 Sol 同时接两单则核心先提交合同、UI 后接。前端遵循 `@kb:workspace/ui-interaction-standards`。建议实现后执行 `npm run test:full`、`npm run audit:production-imports:check`、`npm run audit:workbench-data:check`、`npm run build` 与 `npm run test:e2e:production-preview`。四场逐击回归沿 `audit-team-hits.mjs` 输出到临时目录。**本轮实际做的是冻结表计数/关联、C# 静态核查、内存调用现有计算和属性包比较，未执行整仓测试，也未改产品源码、数据、测试或原始战报。**
