# 国服 3217420 装配补全实证调研

## 实施结论

| 系统 | 原生归属 | 四场开局核验 | 派单建议 |
|---|---|---|---|
| 奇波潜能 | 奇波六维基础值，位于奇波 `HamtPetInherent(4)` | 72/72 档位与数值匹配原表。候选服务端截断 68/72 原始整数精确，4 项差 1。 | 接入源表和六维输入。预览遵循已证客户端公式，逐比特实录闭环继续取证。 |
| 奇波因子 | 奇波 `HamtPetGen(5)` 同时携带 attributes 和 skills | 12/12 静态属性向量精确，66/66 技能 ID、L1 精确。触发效果覆盖另验。 | 静态和技能图分别消费同一版本化目录，按实际图闭合动态因子。 |
| 角色好感 | 角色 `HamtHeroBasic(0/0)` 的额外属性 | 12/12 角色 ATK、HP 好感字段精确。小玉 Lv4→5 时，ATK 原始额外值 6→12，HP 保持 55。 | 可以直接实现，禁止再次叠入锁定战报面板。 |
| 奇波好感 | 双向：奇波→携带角色的 `HamtPetFavor(11/0)`，携带角色→奇波的属性继承在奇波面板 | 12/12 角色向量精确。反向已取得客户端面板公式，开局包的奇波额外值未独立复算闭合。 | 分方向验收。保留客户端预览与服务器战斗口径的显式状态。 |
| 奇波图鉴 | 按物种取 `L_CatalogStore.getPetAllAttr(configId)`，进入奇波额外属性 | 原表和客户端汇总入口已定位。四场未捕获调查进度或独立图鉴向量。 | 可先导入并预览候选奖励。原生 Lua 条件与同配置对照捕获齐备后，再参与正式自由推演。 |

**另项纠正。** 英雄 `mod=12` 是家园图腾 `HamtHomeTotem`。十座一级图腾的向量（52–60 各 +20 基点，5 号 +80 HP，在协议中为 800000）对四场 12 名英雄均零误差，不能拿这组匹配为奇波图鉴验收。英雄 `mod=8` 四场也均为空属性。角色 P2 保持 `uniformly-unwired`。

## 证据坐标与方法

- **表**指 `C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables/delivery/ResourcesAssets/Config/NewTable/<表名>.json`。**简中**指同一快照 `delivery/ResourcesLang/chs/Table/lang_<表名>.json`。版本清单见同目录 `sources.json:6–36`，底包 2868078，资源包 3217420。下文行号指 JSON 行。ID 或复合键是稳定定位方式。
- **客户端 C#**以仓库 `work/cn-open-beta-3217420/managed-code/inspection/Assembly-CSharp.dll` 为准，恢复来源 `managed-code/report.json:9–37`，SHA-256 `7a603757c39c41c0c9c9ca5c8c8c418f5787a0df7ce84f761b1ccd2d360f5434`，MVID `feab920e-a7ae-4440-814a-5149b8b04ba8`。REA 证据 `ev_adcc5807cf5bac8d0a9f9a3b4eea180d1728293db7585d644aac12539dcebc3d` 验证载体及类型索引，受元数据容量限制，后续用本机 ILSpy 对下文点名类型分项反编译。新生成 C# 仅在 `%TEMP%/azpr-panel-3217420-f5cdb26e`。可用 `ilspycmd --disable-updatecheck -t <完整类型名> 'work/cn-open-beta-3217420/managed-code/inspection/Assembly-CSharp.dll'` 复现行号。框架只读证据为 `managed-framework/report.json:9–37` 的 3217420 AzurFramework 恢复副本。本文公式追到属性提供者和战斗注入边界，伤害计算期的定点数是另一阶段。
- **实录**以事件 `source.line` 定位。用 `SCAbyssHeroInfoSync.heros[].guid/pet_id` + `pets[].guid`，对接紧随的同包 `SCHeroAttrInfoSync.heros[].hero_guid`。`type=30` 为英雄，`31` 为奇波。34900 后面还有 14 个属性同步，排除在开局样本外。包内 `staticConfigurationReference.clientBuild=3371141` 且 `captureClientBuildVerified=false`。因此结果表示冻结 3217420 原表/代码与这四份实录的实测兼容性，版本身份仍以各自来源凭据为准。
- 统一数值口径。 `DataPropertyUtility-3217420.cs:53–55` 的协议缩放集合是 `[1,3,5,201,229,230]`。`Lens.Gameplay.UI.Util.GameUtil.PackAttrInfoValue:296–325` 在该集合除以 10000，按千位 0/1/2 汇入基础、百分比（再除以 10000）、额外值。展示层白字来源仅英雄模块 0、1（`GameUtil.IsWhiteSourceModule:329–339`），计算分组另见 `GameUtil.CalculateAttrGroupFinalValue:469–502`。ATK/DEF/HP 组用基础值 ×（1 + 百分比）+ 固定额外。组外 CRI 和元素伤害按原属性定义解释。不要把“进入模块 0”当作“应改基础白字”。`MyFloat:710–737` 是 Q16.16（65536），`float→MyFloat` 经乘后转 long。这个战斗定点转换不能替代原表基点或协议打包舍入。

## 1. 奇波潜能

| 原表 | 主键、行数 | 字段和有效范围 |
|---|---|---|
| `pet_talent_upgrade` | `id` 54，`(attrId,level)` 六维 × 9 | `InterA/B` 普通区间，`kiboDuelInterA/B` 擂台区间，`nextExpVal/nextAttrVal` 下档经验/数值。普通五个非比率维度同档固定值 80,90,100,110,120,130,140,150,165。CRI 为 0,50,100,200,400,800,1200,1400,1820。各档本快照 A=B。表行 52、140、349、437 可定位。 |
| `pet_learningenum` | `id` 6，属性键 `attributeEnum` | 1 攻击、5 生命、3 防御、7 暴击率、230 破韧值、229 超限强度。 `name/color/newIcon/order` 决定文案、着色、图标及排序，`lang_pet_learningenum` 六条。 |
| `template_value` | `id` 5,866 | `baseAttribute` 原始 `attr#value` 序列，物种行 × `5001000+lv` 的成长行。物种 500755 行 3009，Lv33 成长行 22797。擂台路径用 `pet.kiboArenaBaseTemplateID` 和 `5002000+lv`，单独处理。 `pet_level[lv]` 100 行带 `exp/condition`，具体品种等级上限同时沿现有奇波目录校验。 |
| `pet_hobby` | `id` 9 | `hobby/baseAttribute`，开局 `feature` 选行。九行均在五个非比率位给 100、CRI 给 0，按百分数解释。 |
| `pet_train`、`pet_train_cost`、`pet_talent` | `id` 72、9、6 | `pet_train` 以 `petrare × starsoulgroupid(1..8)` 给随机升级权重，cost 为推荐/非推荐券消耗。 `pet_talent` 是六维加权评级和 UI 图标，不是单维战斗倍率。用 `lang_pet_train_tips`、`lang_words` 及学习枚举作名称。 `pet_starsoul` 126 行为另一条源脉培养线，保留边界。 |

C# `Azur.Gameplay.Table.TDTemplateValueTable.GetPetConfigAtt:8–16,32–71` 读物种/成长模板，对代码清单 `[1,3,4,5,201,229,230]` 的乘积除以 10000，其他直接相乘，此处的 4 与协议缩放列表不同。乘法用 double，结果落 float。 `Lens.Gameplay.UI.PetBaseAttrProvider.Calculate:19–45,50–95` 用普通 `comprehension` 或擂台 `kibo_comprehension`，查属性 ID 后读 `value/100`，不是把等级作为倍率。设 `B` 为上步 float，`H=hobbyRaw/100`，`C=value/100`，普通绝对值 `base=f32(double(B)*H*C)`；比率属性 `base=f32(double(B)+100*H+100*C)`。阵容实值优先用战斗实体，界面本地预览才走 provider 并最终 `Mathf.RoundToInt`（`Lens.Gameplay.UI.PetStore:733–794`）。非六维默认模板先由 `PetAttrService:71–99` 加入。

**实录核验。** 72 条 `comprehension` 中 72 条 `(attr_id,level,value)` 落在原表区间。12 个 CRI 的模板＋潜能原始值都吻合。余 60 个以 `floor((species × growth /10000) × H × C ×10000)` 作协议候选，56 精确，4 笔差 1 个协议单位（0.0001 属性点）：34870/34890 500185 的 DEF 实录 1933986、候选 1933985；34880/34900 500537 的 229 实录 2561328、候选 2561327。再试了 float32 和多种自然乘法结合顺序，整体没有一条无误差且有打包源码依据的方案。示例 34870 / 500755 ATK 原始 1306418（7406 × 126、Lv7 潜能 140），CRI 原始 2775（模板 1575、潜能 1200）。`mod=6` 四场只看到 35/36 的独立速度键，70000 量级的值按速度基点解码，不参与上述六维。速度受到物种与个体另一字段影响，保留协议值，未推广数值生成公式。

## 2. 奇波因子

| 原表 | 主键、行数 | 字段和约束 |
|---|---|---|
| `pet_dna`、`pet_dna_type` | `id` 234、5 | DNA ID 即 skill ID；`rarity,isRarity,gradeScore,iconCondition,iconEffect,evoDnaId,type,talentDnaType,nestCoopTag,dnaElement` 对应稀有度、评分、类型、突变、先天/巢穴和元素标签。简中 `lang_pet_dna` 234、`lang_pet_dna_type` 5。大类 1/2/3/4/5 分别 146/33/40/12/3，分类为伤害提升、特殊效能、生存增强、自身减益、目标削弱。 |
| `pet_dnadrop`、`pet_dnapool` | `id` 540、611 | 捕获/来源入口 `petId,rarity,mod,weight,dnaPoolId` → 池条目 `dnaGroup,dna,talentDnaType,weight`，先天/闪光还联 `pet.petTalentDna,specialDna,dna`。录制的 gene 槽单独校验来源。 |
| `pet_dnagrade`、`pet_dnalink` | `id` 3、8 | 前者按 grade1–4 查档；后者 `link,attribute,valueParam,words` 为组合、属性、倍率、文案，八行 `valueParam=0`，`lang_pet_dnalink`。未观测到联动带来额外静态属性，暂不启用。 |
| `skill`、`skillsub_attrup`、`skillsub_logic`、`skill_level`、`skillsub_ele_value` | `id, id, skillId, id, id` 分别 5690、181、5720、11214、18411 | join 先保持原 skill/level、subskill，再闭合 control、属性或 element graph。文本看 `lang_skill`、`lang_skill_level`，不要按名称推导触发规则。 |

`game.json:407,1537–1547` 中 `PET_DNAMAXLEVEL=4`、`PET_DNA_MAX_NUM=8`、`PET_DNAUNLOCK_NEW=1#0…8#0`、`PET_SAME_DNA_NUM=1`。旧 `PET_DNAUNLOCK` 只有 6 槽等级阈值，不能代替开局实录中 1–8 槽的公测规则。四场共 66 个选中槽均 `gene_lv=0`（个体字段），进入属性同步时技能均 `skill_lv=1`。两字段须分开保存；这批证据只支持这条转换，不应把上限 4 当作所有因子都有 4 个可选技能等级。巢穴、闪光和池规则用于校验天然来源，规划器若提供完全自定义模式须明示其与可获得配置的区别。

**全量分桶。** 原表 234 项均 join 到 `skillModuleTag=3`、`skillsub_logic.skillLogicType=6`。其中 122（52.14%）为 `skillType=2` 且有静态 attrup；其中 119（50.85%）未同时找到元素等级覆写，另 3 个（533801、533810、533814）既有 attrup 也有元素覆写，须查控制可达性，不能宣称只有静态。107（45.73%）为 `skillType=1`，均有元素覆写和无 attrup，应走技能/被动图。余 5（2.14%）为 type 2 无 attrup、也无此表元素覆写的 533040/533041/533042/533809/533823，须检查原生控制，禁止当作无效。533041 实录已入槽、未增加属性模块，现有原生快照实现为 CD 属性 115 的运行时元素 533041001。数据分桶与“最终可执行”覆盖分别报告。

C# `Lens.Gameplay.UI.PetGeneAttrProvider.Calculate:21–54` 只累加 `skillType=2` 且 `skillsub_attrup` 存在的 `attributeList`。先按原 attr ID 加总，再按 `battle_info.attrGroup` 合并，百分比按基点作用于已有基础值，并显示为 extra（`PetGeneAttrProvider:60–139`，`Azur.Gameplay.Table.TDBattleInfoTable.CalcGroupExtraDisplayValue:213–251`）。战斗协议需保留原始桶，`1001#600` 进 ATK 百分比而非平加 600。控制方面，`DataPropertyUtility-3217420.cs:1376–1437` 把无槽 `skillLogicType=6` 加入 passiveSkillList，其他放备选；物种 `fPropertyskillList/rPropertyskillList` 为独立来源。不能把个体 gene 写入所有同物种的固定被动。已有 `cnRecoveredAbyssRounds.js:16–29,318` 提取 `capturedModuleSkills`，`cnPetCommandRuntime.js:392–435,523–564` 支持仅部分的硬编码模块技能图和 pending。新增目录应以原生 control/object 闭包替代手编图，同 ID 只启动一次，同时保留来源标签。

**实录核验。** 66 个 `gene_infos.gene_id` 的多重集与各自 `mod5.skills` 完全一致，12 个 `mod5.attrs` 从原表直接聚合都无一项差值。例 34870/34890 500370：533025 `22#420`（`skillsub_attrup.json:209`），532074 属技能类，模块只写 `{22:420}`。34880/34900 500537：8 技能含 536012，静态向量 `{7:600,8:1660,23:3000,1001:1430,1005:790,2005:750}`；536012 的出战效果由技能图负责。34880/34900 500399：533041（`pet_dna.json:1719`）仍出现在 module skills。技能出现在开局名单证明技能绑定，触发验收另看原生事件与目标作用域。

## 3. 角色好感

`hero_favorability_info` 主键 `id`、220 行、22 个角色、每人等级 1–10，`(heroId,favorabilityLevel)` 为查询键。字段 `name/info` 为本地化引用，`levelUpAttribute` 为本档新增属性，`reward` 为本档领取物品。 `hero_favorability_exp` 主键 `favorabilityLevel`，11 行 0–10，`favorabilityExp` 为下一档经验，Lv10 为 0。页签表 `hero_favorability_type` 2 行，`hero_favorability_gift` 10 行、`hero_favorability_gift_type` 1 行，都有对应简中。皇子/主角类未建好感细表时，0 级无贡献，非零要按来源约束。 `hero[199001,199002]` 的 `favor=0` 且无此表；22 个数据 ID 也不等于 22 个当前可选角色。

`Lens.Gameplay.Managers.AttributeManager.GetMergeHeroAttByHero:194–246` 把 Favorability 作为独立本地聚合项，`ParseFavorabilityAttByHero:612–640` 累加相同角色且 `row.level <= favorabilityLevel` 的 raw attrs；`Azur.Gameplay.PlayerModule.HeroData:409–421` 从同步值读实际等级。样本族的 `2001` 和 `2005` 分别是额外攻击、额外生命。 `hero_favorability_info.json:312,330,348` 小玉 Lv1/3/5 为 `+6 ATK / +55 HP / +6 ATK`。无独立协议模块，12/12 样本在 `mod=0` 两个额外属性键匹配。实录若已摄入 mod0，再配置同值会叠两次。

## 4. 奇波好感与继承

`pet_favorability` 主键 `level`，10 行 1–10，`exp` 为到下一档所需经验（10 为 0），`levelEffect` 是奇波继承携带者的 900–1800 基点，`levelEffectHero` 是方向相反的固定向量，`desc` 为 `lang_pet_favorability` 的 10 个文案（“继承携带者 9% 属性”等）。`pet_favorability.json:32,39,67,81,95` 定位 1/2/6/8/10 级。开局 `pets[].favor_lv` 与 `favor_val` 必须分开，等级来自服务器。不要从同级经验回推等级。 `pet_attributeinheritance` 主键 `id`、6 行，`attrVal/attrId/adjustment/petAttrVal` 令 1/2001→2001、3/2003→2003、5/2005→2005，本表修正均为 0；简中为 `lang_pet_attributeinheritance`。包括属性 52–60 在内的元素增伤不在继承表。

- **奇波→携带者。** 取当前行 `levelEffectHero` 一次，按原表加到英雄 `mod11/0`，LvN 为 `[2001:10N,2003:2N,2005:40N,2229:5N]`，乘区均为固定额外。公开样本有效起点 1，不可把旧档中的 0 当客户端合法等级。四场逐项零误差；相同角色好感等级可以有不同 mod11（两队角色好感 0 的 199001/101008 分别配 Lv1/Lv8 奇波）。 `GameUtil.PackHeroAttrModules:140–158` 证明战斗从协议消费该值。
- **携带者→奇波。** `Lens.Gameplay.UI.PetHeroInheritProvider.Calculate:25–96`，无英雄或无好感行无贡献，取 `r=levelEffect/10000.0`。ATK/DEF/HP 的主属性路径按 `floor((heroBase + heroAdd + baseAdjustment + extraAdjustment)*r)` 写 extra。一般路径 `floor((heroAttribute + adjustment)*r)`；第二遍又枚举继承表，将非六维的表键按原键用同样乘区写 extra，不能擅自压成单次映射。英雄 `GetHeroAttSplitValue:357–423` 的加值有 Floor，某些阵容态会读 `GetAttributeValueInFormation` 校正。源 attrs 先 `GetMergeHeroAtt`，再加同步 mod10（`PetHeroInheritProvider:99–130`），不要将已经包含返还好感的最终英雄战斗面板当输入再迭代。
- **证据界限。** `PetStore.GetPetAttrFinalValue:733–795` 优先显示战斗实体同步后的值，才回退到本地 provider。四份战报的宠物 mod4 extra 已混合多个来源，直接把英雄同步模块代替客户端合并输入并套取整，不能复现奇波 extra（示例 34870 500755 原始 2001/2003/2005 为 172/74/917）。固定 `game.PET_ATTRIBUTEINHERITANCE_RATIO=3000`（行 882）不能代替已观察到 provider 读取的 `levelEffect`。正式自由战斗口径需要同英雄同装备、同奇波仅更改好感 Lv 的前后捕获，并保留开局基础/加值以及图鉴、源脉等状态。已导入战报继续原始向量优先。

## 5. 奇波图鉴与家园图腾

| 原表 | 主键和数量 | 字段与约束 |
|---|---|---|
| `iconography_level` | `id` 2,190，216 个不同 petid | `petid/iconographyLevel/exp/surveycoefficient` 为物种、调查等级、经验与系数；`reward/attrReward` 连物品/属性奖励；`iconparticulars/iconlist/text`，简中 `lang_iconography_level` 2,190 行。每套 1–10，2/4/6/8/10 有属性引用，1,095 个非空引用（876 个 5009、219 个 5010）。 |
| `iconography_type` | `id` 1,752 | `rewardtype/rewardpet/abilities`，5009/5010 各 876。对应 `10004#petId`、`10005#petId`。原表属性仅 2001/2003/2005。类型表 657 条未被该等级表直接引用，不随等级一次性全加。 |
| `iconography_task` | `id` 3,906 | `nextTaskId,taskname,taskdesc,taskAward,taskcondition`；条件明示物种，`pet.iconographyTaskId` 为入口，简中 `lang_iconography_task` 7,812 行。物种标题看 `lang_pet`，属性名看 `lang_battle_info`。 |
| `pet` | `id` 258 | `iconographyNum/Suffix/show/TaskId/Drop/MapPos/reportreward/reporttimes/reportnormalreward` 等均为物种资料/调查入口。215 个 show=1 物种都能 join；另有非公开记录。 |

`Azur.Gameplay.Table.TDIconographyLevelTable.GetDataByPetID:13–37` 以 `petId,level` 建缓存，代码会覆盖同键；原表的 500764/500765/500766 每只各有两套 10 行，四级引用甚至会变换 +HP/+ATK/+DEF。不可用 JSON 任意顺序去重，也不能把两套累加。应核查客户端表枚举顺序及 Lua 的真实选择路径，保留候选冲突状态。已有 `Lens.Gameplay.UI.PetCatalogAttrProvider.Calculate:12–32` 表明非擂台按 `configId` 调 `L_CatalogStore.getPetAllAttr` 并 `AddExtra` 到奇波本体。`Lens.Gameplay.UI.PetAttrService:18–26,91–115,119–131` 提供顺序：base → hero inherit → gene → catalog → starsoul → decay，逐桶合并，展示值 `base + extra + (percent/10000)*base`。奇波图鉴按物种生效；未见对全队英雄等值发放的入口。

例 500537（`iconography_level.json:18897–19005`）在 2/4/6/8/10 级直接引用 1337/1344/1338/1339/1340。原表这五项若都已领取时站得住的**候选求和**为 `{2001:16,2003:8,2005:200}`（`iconography_type.json:7563–7605`）。C# 调用以外的 3217420 Lua 未在本次冻结原表、恢复 DLL、归档包中定位。当前安装只保留更新版 `3403586` 清单，3278633/3371141 的 `petState.lua` 只能印证调用点。缺少 3217420 Lua 储存/领奖门槛，以及 5009/5010 身份、冲突和重复的完整语义。四场没有调查等级或领奖状态，也没有单列图鉴贡献，不能把候选求和当作四战闭环。下一份对照应保持物种/个体与装配不变，仅完成一次图鉴领取并记录前后同一战斗开局。

`home_totem[id]` 是独立的 150 行（10 个 `build_id` × 15 级），字段有 `lv,material,battle_info,buff_Id,buff_val,objId` 等，简中 `lang_home_totem` 300 行。按各座当前级别取一行向量，非逐级累加；52–60 九座最高各 300 基点，140010 的 HP 最高 500。表行 82、2377 可定位两个一级项。 `guide_pic[901]`、`home_building[140001..140010]` 和公共国服核对 `C:/Codex/AzPr Extractor/work/cn-pc-3217420-home-totem/适用范围核对.md:5–13` 证明全队作用与模块 12；不从图腾向量直接给奇波加 52–60。是否经英雄 HP 继承到奇波仍需分方向捕获。

## 四场核验账

数字以开局三个锁定格计。箭头前为配置包 `source.line`，后为属性包。12 只奇波样本包含同物种复测，不能当作 12 个独立物种。

| 房间 / 文件 | 原始行 | heroId 好感 → petId 好感 | 因子槽 | 英雄好感／mod11／mod12／mod5 静态 |
|---|---|---|---:|---|
| 34870 / 12071927/战斗复盘_1.json | 703 → 704 | 199008 L7→500755 L6，199001 L0→500370 L1，101010 L4→500185 L1 | 8+2+3 | 各 3/3 |
| 34880 / 12071927/战斗复盘_2.json | 2104 → 2105 | 112002 L5→500399 L6，101008 L0→500537 L8，109002 L7→500933 L2 | 8+8+4 | 各 3/3 |
| 34890 / 12082129/战斗复盘_1.json | 457805 → 457806 | 199008 L7→500755 L6，199001 L0→500370 L1，101010 L5→500185 L1 | 8+2+3 | 各 3/3 |
| 34900 / 12082129/战斗复盘_2.json | 459729 → 459730 | 112002 L5→500399 L6，101008 L0→500537 L8，109002 L7→500933 L2 | 8+8+4 | 各 3/3 |

## 工程合同与互斥派单

以下命名为建议合同。所有新字段仅在 `cn-pc-3217420-planning`、有唯一来源行时有效。已有 `cnPlanningBaselinesByCharacter` 与 `projectTransport.cnPlanningPetByCharacter` 保持各自所有者；全队共享的图鉴进度只能存一份，按物种读。所有默认值代表“未配置”，不是声称用户拥有零级个体。原始同步快照总是走既有 captured 路径，静态和技能均按 provenance 去重。

~~~json
{
  "baseline": {
    "heroFavorabilityLevel": 0
  },
  "petSelection": {
    "petId": 500537,
    "petLevel": 72,
    "potentialLevelsByAttrId": {},
    "geneSlots": [],
    "petFavorabilityLevel": null
  },
  "projectTransport": {
    "cnPetCodex": {
      "mode": "unset",
      "claimedRewardIdsBySpeciesId": {}
    }
  }
}
~~~

- `baseline.heroFavorabilityLevel` 是 0–10 整数并校验 `hero.favor` 及来源行。已存在角色引用面板该增量只能从培养路径算一次。
- `petSelection.potentialLevelsByAttrId` 是六种属性键到 1–9 整数的稀疏映射；空映射沿旧计算入口，显式潜能档时按同版表取 `value`。若真实导入需要保留 `value/init_level/cur_exp`，存于采集来源旁，保持与自由配置区分。等级/喜好/阵容属性缺失时标注来源，禁止用 0 默默替值。一级模板兼容默认现状与实际主动勾选潜能两种路径需有分别验收。
- `geneSlots[]` 每项 `{slot:1..8, geneId, geneLevel:0}`；录制技能等级另据源表映射。空数组不运行额外基因，验证唯一槽、重复 DNA 和支持的图。不支持的候选呈现明确待验证，不丢字段、不给满额预估。
- `petFavorabilityLevel=null` 保留旧档单轴行为，用户开启选档后范围 1–10，面板分别列两个方向。按携带关系绑定，换奇波移除原来的返还，避免反向循环。原生实际 Lv1 已有 9%＋固定返还，不能启用功能时静默把旧档升级到 Lv1。
- `cnPetCodex.mode` 建议 `unset|manual`；按物种存已领的 `iconography_type.id`，受精确来源校验。`surveyLevelBySpeciesId` 如要提供仅可作 UI 输入或导入证据；当同一等级的领取已被证实可以重建时才归一为 claimed IDs。后续“一键拉满本队”一次操作填当前使用物种的已证可领取奖励。保留存档中的未验证记录与诊断，不用全局等级、图腾或自动替换冲突表。
- 建议核心只生成一份 `src/data/generated/cn3217420PanelCultivation.json`（`kind, schemaVersion:1, sourceSnapshotId, dataBuild, heroFavorability, petPotential, petFavorability, petGenes, petCodex, diagnostics`），大型可执行图按 gene ID 懒加载。读入口给 UI 提供 `options, contributions, scope, officialPanelCompared, issues`，UI 只绑定、格式化和提交输入。

| 责任人 | 独占写入边界 | 第一批验收 |
|---|---|---|
| Builder-Ne / Builder-Sol，由 Leader 指定一人接整条或内部串行 | `work/cn-open-beta-3217420/compile-input-programs.py` 及该轮新提取脚本，`scripts/client/` 对应数据 ingest，`src/data/cnPlanningSourceData.js` 与专属生成数据，`src/domain/{cnPlanningCultivation,cnPetPlanning,workbenchDraftStorage}.js`，现有 `src/simulation/mechanics/{cnCultivationAttributes,cnProtocolAttributes,cnPetCommandRuntime}.js` 及新增同目录 panel/基因逻辑，`src/features/workbench/cnPlanningWorkerRuntime.js`，所属 domain/simulation 测试。 `cnEnemyAttributes.js` 仅供核对，角色/奇波培养无敌人来源交叉。 | 先落角色好感、奇波→英雄、因子静态与已闭图，再接潜能预览和待定诊断。用四场日志做 12/12 + 66/66 的独立原表断言，新增可构造换宠、无宠、Lv0/null、1/10、同组选两项、无来源、重复 gene、图鉴冲突用例。 |
| Builder-H | `src/views/Workbench.vue`，`src/features/workbench/CnDirectLoadoutModal.vue`、`CnPlanningLoadoutPanel.vue`、`NativeEquipmentPanel.vue` 及新增展示/交互组件，UI 样式，`src/__tests__/features/` 对应 UI 测试，相关 `e2e/`。仅调用核心发布的 normalizer / input-validator，Worker 文件归核心。 | 从原装备/奇波快捷槽打开居中浮窗。潜能六行“档位滑条＋数字框”与单击恢复默认，显示原值与属性变化；不新增可见原生 select。因子八格可直接点选，卡片按五类/稀有度/条件筛选，属性、图效果与待验证清楚呈现。角色/奇波好感分别用本地滑条＋输入，图鉴放在队伍共用入口，展示当前物种的可选/已领增量。 |
| Leader 承接共享文档和最终验证 | `PROJECT_MANUAL.md`、`DATA_STRUCTURE_CHANGES.md`、功能整体验证 | 两个作用域不交叉。冻结接口后联调，检验完整清空、取消、冷刷新、导入/导出、撤销、旧源回退和实录面板锁定。 |

前端按 `@kb:workspace/ui-interaction-standards` 执行。中央 `Teleport` 卡片弹窗内可切奇波和因子槽位、即时预览与 Escape 取消；配置批次只提交一次历史。1440×900／1920×1080 满高，390px 与键盘实际可操作，双主题遵循令牌。若引入拖拽，沿原有 4px 起拖、悬浮跟随、源位占位、同步落点和 Esc 还原规范。

集成门槛：`npm run audit:production-imports:check`、`npm run audit:workbench-data:check`、`npm run test:full`、`npm run build`、`npm run test:e2e:production-preview`；同一提交、同一原始报告分别运行 `audit-team-hits.mjs` 和 `audit-manual-axis.mjs` 到临时输出，与变更前逐击和同输入结果逐项比较。手排基础状态不得把已导入原始属性再算一次。正式补齐剩余精度门槛还需对照样本逐个关变量：仅改奇波好感、仅改一个潜能值、仅领取一项图鉴、仅替换一个技能型因子。当前研究实际执行了表计数/关联、客户端反编译、四份 JSON 的离线逐项比较；未改代码、原表、原始战报或测试，未运行整仓回归，也未声明所有系统已达 0 误差。
