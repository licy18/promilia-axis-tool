# 3217420 常规奇波固定被动与奇波联动灵子复核

基线为 master `553a63c7`，公测固定单目标、存活、无来袭，P2 统一未接。只读检查和 Worker 对照，未改产品、战报或测试。

## 先修这三处

1. **两个已入库物种会直接计算失败。** 导电螳 500069、电锯螳 500070 共用 5101303，队伍元素 510130301 把主玩家容器也送去查元素掩码。它们不在旧 19 技能里。当前候选的狱鬼面 500321 另因幽剑查询共享印记失败。
2. **两把灵子已有固定场景运行路径，十档都能改变伤害。** 星之种奇波停技后的第二收件人与恢复 C# 冲突，无自有奇波时还会误拒切人。先修路由再认定固定场景 375/385。单改 automaticSupported 会绕开现存作用域分支。
3. **分母要明确。** 216 只原表是 239 槽、73 种技能。旧导出只取生效条件严格等于字符串 3 的 236 槽、71 种，漏掉两个不同技能共三槽。当前生产实际挂入 167 只、179 槽、53 种。候选认证、生产文件是否已有、场景能否触发是三个独立指标。

## 复核方法与统计

下文 W 指 `work/cn-open-beta-3217420`，R 指 W/abyss-replay，M 指 `src/simulation/mechanics`，P 指 `src/data/generated/cn-pet-sources/cn-pc-3217420-planning`。表根为 `C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables/delivery/ResourcesAssets/Config/NewTable`，文案来自同一 delivery 的 ResourcesLang/chs/Table/lang_skill_level.json。所有资产按 assetPath + localId 匹配。

- 用 Python 内存读取 R/stage2-tester-pet-passives-summary.json、R/pet-passives-batch 与 P 下同名的 pet-source-<物种>.json。经 W/build-pet-gene-skill-graphs.py:76–153 的冻结容器哈希校验、W/compile-input-programs.py 的 control_occurrences 与 compile_action_programs 实际解码 19+2 个原生控制。19 个候选去重后 75 个可达元素，其 data 与冻结原生解码逐一相同。核对全部 53 槽的 skill_level L1、skillsub_logic 与 skillsub_ele_value。19 个技能的同 ID 控制均为帧 [0,1) inject-own、directInjectTargetType=0、技能逻辑 6、条件 3。
- 在 Node 内存中执行 R/audit-pet-passives.mjs --all 的 main，参数 pet-passives-batch，重定向汇总写入到内存，Vite mode=cn-boss-public-beta、独立临时缓存、configFile=false。固定枫糖 199008，普攻 0、星鸣 6900、奇波指令 7900 ms，22 s 窗，缺主动入口按原探针延长 60 s。当前生产源剥离被动后作对照，再逐槽合并候选。未传写回开关。三例失败另经原生产源和拆槽 Worker 复测。共享工作树中并行的搜索改动涉及 Worker 三个加载器的 export 修饰，核对时其计算逻辑无对应变更。

|比较项|旧 stage2-tester|本次 553a63c7 候选全跑|
|---|---:|---:|
|总物种 / 有候选固定被动|216 / 214|216 / 214|
|clean / certified 物种|163 / 166|164 / 167|
|槽 clean / partial-verified / pending|183 / 3 / 50|183 / 3 / 45|
|因候选失败未进入槽评分|0|5，来自三只|
|空槽候选|500815、500816|同左|
|基线失败 / 候选失败 / activeRegression|0 / 0 / 0|0 / 3 / 3|
|主动 1、205、206 / 另有 2|647/648、195/195|638/648、192/195|

旧 51 只有非 clean 槽，另两只在旧导出中无槽。51 中 3 只按 partial 认证，剩 48 只加上述两只才是 216−166。500537 与 500611 各有两个未 clean 槽，故共 53 槽。本次旧 53 槽变为 **4 clean、3 partial、45 pending、1 装载失败**。全量还失去原 clean 的 500069 一槽、500070 两槽与 500321 的 101 槽。旧脚本候选失败时直接生成空 slotAudits，故总 clean 数看起来不变。见 R/audit-pet-passives.mjs:160–178,282–341,379–387,528–545,613–635。activeRegression 包含装载失败，不代表已经观察到三例主动伤害减少。

实际生产 167 只等于旧 certified 166 加预留的 500537。本次候选 certified 167 是另一批，新增 500046/500047/500048，失去 500069/70，500537 仍有边界槽。236 槽中生产缺 57 槽，涉及 47 只的 23 技能。其中 **9 个旧 clean 槽**随整只回滚而缺失，分别是 500220→5101312、500306→5101502、500321→5101609、500360/500573/500574/500575→5101615、500364→5101607、500871→5101201。先逐槽恢复，禁止整份旧 JSON 覆盖当前 AI、弹体、锚点与既有技能。两个目录中 500609 的生产文件有 aiSource，旧候选不含它。

## 19 个技能逐项合同

A 表示能从固定场景中的施放、伤害、暴击、驻场或共享状态获得真实事件，含治疗请求但不保证有血量缺口。B 表示主要缺口需要受击、低血、免疫对象或吸血结算，保留可执行的前半段。按技能主缺口计 **A 13 种 38 槽，B 6 种 15 槽**。表内“待”对应当前 Worker 候选未实证，“部分”对应旧脚本 partial-verified。“现”仅表示 P 已挂初始被动。未标槽号均为 101。参数优先取同技能 L1 覆盖，其余读取原节点。属性百分比以 10000 为 100%。

|桶与技能|对应奇波 ID|实跑状态|原生根、接收者与 L1 数值|
|---|---|---|---|
|A 光合叶片 5101401|500046、500047、500048、500537 现|4 clean|510140102 循环 1000 ms，首帧、普通条件 8/2 驻场，自己收 510140101/103。属性 1/3 各 +60，F3，combine=4 上限 40，常驻 clear=72。500046 对照同 7 击，奇波伤害 158→166，46 条修饰回执。|
|A 引火体质 5101226|500214、500215、500216、500611:102、500812、500813、500814|7 待|510122601 事件 2，F200001，Z=9000；目标 1 收 14002。根 A/B=0 不覆盖燃烧叶。|
|A 撕裂之爪 5101204|500354、500355、500490、500599、500600、500601|6 待|510120401 事件 2，Z=8000，锁敌 19 收 510120402，伤害类型 9、F2 A=4600、weakBreakDamageRate=2000、ignoreDamageEvent=false。实际伤害回执派发，保留链来源及重入约束。|
|A 强酸体液 5101319|500095、500096、500179、500180、500181|5 待|510131901 事件 2，Z=7000，19→14004。510131902 的 A=−10000 是不可达旧覆盖，不能绑定 14004 或另扣韧性。|
|A 钢尾 5101206|500129、500130、500131、500306:102|4 待|510120601 事件 25 暴击前，锁敌 19→14003。普通非暴击对照必须无裂伤。|
|A 植物毒素 5101515|500896、500897|2 待|510151501 事件 2，事件元素类型 34 且 Z=8500，间隔 500 ms，19→14001。普通叶 50506101 与两只特技均有 34，按实际伤害标签。|
|A 混沌星云 5101604|500220|1 待|510160401 事件 6，Z=8000，间隔 5000 ms，19→510160402 四等权。根无 11/14 条件，不能按文案自行限制特技。|
|A 治愈微光 5101403|500365、500366、500367|3 待|510140301 事件 6，条件 11/14，15、16 各发 510140302。治疗类型 5，F2 A=2700、F=4000、function_3=201、tags=[21]。按奇波 ATK，保留治疗与溢出。500365 对照两侧各已有 10 条治疗，均不能证明此根。|
|A 幽剑 5101616|500321:102|1 失败|510161601 循环 2000 ms，首帧、驻场 8/2。11 元素拥有者收 510161602，属性 8、F110012、A=220、N=10、clear=64、覆盖。读取 SourcePlayer 上 150、250、350、450、550、650、750、850、950 的层数总和，封顶 10，再乘 220。|
|A 结缘 520174|500611、500640|2 待|520174001 + 018，两根，002 覆盖 A/B/G/H=1800/300/10000/30，003=500/0/10000/500。018 事件 5 持有 012 后 →021、025，目标技能 50061101。|
|A 缘聚 520189|500610|1 待|520174001 + 013、019。019 事件 5 检查持有 012 →022、026，目标 50061001。无本技能 L1 覆盖。|
|A 缘聚 520190|500609|1 待|520174001 + 013、020。020 事件 10 检查刚取得 012 →023、027，目标 50060901。无本技能 L1 覆盖。|
|A 极寒王威 5101643|500871|1 待|实际根 520201027 事件 2，事件叶标签 310/309/311 任一，目标 1 收 520201028、031。属性 66，F2061，A/B/G/H=−1467/−270/10000/−50，16 s 最多 5 层。|
|B 野性撕咬 5101210|500120、500132、500360、500573、500574、500575|6 待|510121001 直接属性 31 +700，F5。已有吸血修饰，缺实际吸血治疗回执；满血时仍有原生溢出语义。|
|B 积层角质 5101109|500051、500052、500053|3 待，各有 1 效果|510110902 的零帧列表注入 510110901，属性 22 +6000。905/903 为 HP 变化 13，分别经 F222 大于 80% 重上、F211 小于 80% 经 904 过滤 901。等于阈值均不切。F222 在 902 的普通列表，零帧列表条件为空。|
|B 燃火外壳 5101102|500083、500084、500085 现|3 部分|510110202 自身防御 +1800，另根 510110201 事件 4 受伤后，Z=9000，19→14002。保留常驻部分。|
|B 远古血脉 5101602|500364|1 待|510160201 直接免疫，types=[1000]、tags=[100,101]、clear=2、A=−1。实跑 0 ms 有 native-timed-tag-filter，未证明六实体实际拦截。|
|B 逆向转化 5101314|500602|1 待|510131402 自身收到元素后事件 10，条件 8/312，收 510131401 攻击 +1000、15 s。给敌人挂 DoT 不能满足此条件。|
|B 黄金永恒 520184|500537:102 现|1 待，已有边界回执|520184001 入战事件 47，8→主人 002，挂 003 和 009 锁血。003 事件 10 条件 F274 当前 HP<11 且事件类型 22 →005、011。005 持续 1 s 挂 007 与 006；007 单次计时 1000 ms→008，F104 A=3000。011 过滤 002，A=60000。固定场景只证前段。|

### 共享原语与最易误判的地方

- 原生文件位于 W/managed-code，以下类名对应 `<类名>-3217420.cs`。EElementTriggerEventType:8–44,89–90、DamageEventTriggerUtility:58–82,89–103、AliveElementSystem:855–866、AliveSkillSystem:680,850–893。事件 25 是普通暴击判定后、Damage.Execute 前。1 为事件目标，19 为触发者 lockTarget，11 为元素拥有者。15/16 遍历存活、isMainControl 的英雄和奇波，见 TriggerTargetHelper:36–101,411–470。独立奇波挂载点在 M/cnPetCommandRuntime.js:547–560,1160–1175,1241–1245，M/cnNativeLayerState.js:92–241,760–766,1270–1281,1389–1428,1533–1536,2066–2089,2323–2339。随机条件与部分子效果仍由 geneSource 限制，19 号伤害监听子节点还有仅 property 的限制。复用按能力验证的原语，禁止伪造 geneProvenance。
- 事件条件 8 是事件元素类型，时间条件 8 是驻场。见 ConditionEvaluator:11–84、ConditionFactory:74–85、EElementNormalFixedConditionType:7–24。F200001=IF(RANDOM>Z,1,0)，按现有整数 [0,10000) 抽样，9000/8000/7000/8500 对应 999/1999/2999/1499 个通过值，必须保留严格大于与原生抽样顺序。F1=G/10000 是独立的元素准入。需要固定种子正反例，不能直接给概率乘期望伤害。
- 自身 0 ms 注入与循环第一帧不同，TriggerElement:199–214,427–455、TimeTriggerHandler:45–88。510110902 的 zeroEffect 确认在 0 ms 生效。光合叶片和幽剑每次以局部元素时间严格大于阈值后尝试，失败也推进次数。clear=72 为 8|64，应按真实离场、离战信号清理。
- DoT 共用 DotDamageElement:34–89,108–136,154–175,203–224，均 snapshot=true、startExecute=false，按局部时间严格跨阈值。14002 火，16 s/1 s，F2 A=400、覆盖。14003 裂伤 30 s/1 s、3 层，F116 H=14003 I=200。14001 毒 30 s/1 s、9 层，F116 H=14001 I=40、armerPenetration=10000。F116=目标该元素层数×来源攻击×I/10000。14004 诅咒 10 s/2 s，F2 A=400、combine=5、互斥 14004，另在到期执行一次 F2 A=1200。M/cnActorTimeTriggers.js:62–75 仅接受 dotType 0–2、combine 3/4、无终结伤，M/cnTargetElementState.js:440,502–519,616–639 已有快照、续时和 tick 轨道。新增诅咒需核对末 tick 与终结顺序，不能预填次数。额外伤害需验证独立伤害来源、暴击、削韧与重入，不能让被动自产无限 AfterDamage。
- 混沌星云按 ConditionalSelectionElement:36–70 的半开权重区间依序选 14003、14001、14005 冰冻 2000 ms、600075 麻痹。600075 持有 600070（9500 ms，每 3000 ms 发 600071，F2 A=800、mercy、ignoreDamageEvent），零帧 600074 清 600073。控制是否通过由目标免疫决定。极寒王威 520201031 是即时根，F1006 读目标 520201028 层数 >4，零帧 ANDNOT 排除已有 520201030，挂 029 冰冻 2000 ms 与 030 标记 30 s。029 的 injectElementAfterFrozen 引用 600060，须经过实际冻结分支。F2061 原文 F_MIN(B,(source.MASTERY[4]*A)/10000+H)，使用原生有符号程序与来源基础超限强度，负参数不能照文案自行改成另一种限幅。
- 结缘共用前缀 520174。001 监听自己事件 5，技能标签 13 或 15，发 004 与 005 到 16、15。标签 14 的 206 不直接满足此门。004 16 s、最多 9 层，002 是属性 52、F2061。005/006/007/008 监听事件 10，F1007 逐一检查 004 层数 >0/3/6/8，额外分别是持有、持有、刚获得、持有 004。依序挂 009/010/011/012，其中 010 内 015 消 009，011 内 016 消 010 和 009，012 使 003 额外 +500。013 是另一条 5 事件，给自己及前台补 005。021/022/023 为 16 s 标记，025/026/027 切 formIndex=1 持续 16 s。500640 原表特技 50061001，025 却指 50061101，须按真实拥有技能核验，禁止擅自改绑。500609/610/611 候选有相应 206 变体，生产无对应 206 的此形态。R/audit-pet-passives.mjs:47–80 的合并函数没搬 alternateForms，需补依赖闭包。500609 的 60 s 对照有无被动均 123 击 10326 伤，只有 2/205/206 启动，1 和 2 冷却同为 4000 ms，2 在 0、4000、13900 起随后每 4000 ms 出手。保留 1 未核验。它与 500611 对照基线本身已有 004/002 回执，按共享元素名或资产路径匹配出的 6 条不能证明链已通。
- 野性撕咬在 W/managed-framework/CombatNumericalCalculationUtility-3217420.cs:1084,1437,1577–1612，config.leech<0 才读攻击者属性 31，等于 0 不吸血。非零请求量 max(1,outputDamage×比例)，超上限记录 overHeal，实际治疗另走 HP 变动和整数记录。六只的主动伤害都有 leech=-1 的叶，不能说从不触发。固定满血可核请求和溢出，缺血回补须另外取证。现有 R 审计过滤只有 31 的修饰，继续要求真实治疗链。黄金永恒在 M/cnNativeLayerState.js:5132–5151 已显式登记边界。500537 生产实测 0 ms 001 监听，20 ms 002/003/009 事件、无待结算，旧审计按“无正向效果”列待定。007 属单次，严格 >1000 ms，父级只有 1000 ms，未证实际低血执行序，不能给固定木桩补假治疗。

### 分类表以外的阻塞

- **500069、500070** 原生产源均报“属性元素条件缺少当前实体属性来源”。500070 仅 101 也失败，仅 102 正常 102 击。510130301 类型 1000、属性 58、条件实体掩码 128，实际失败对象为 cn-source-player:actor-199008。AliveElementSystem:1371–1395,1415–1465 先到主玩家再复制本地角色与奇波，ChangePropertyConditionObject:21–40 在执行实体上查元素。M/cnNativeLayerState.js:253–261,962–1005,1033–1034 先 apply(original)，readElementalMask 仅识别角色与奇波，M/cnActorPropertyEffects.js:256–263 直接抛错。另见 cnPlayablePlanningRoster 中枫糖仅 elementId=8，没有 subElementId，当前 every 整数检查也需核对可选副元素。按原生区分玩家容器和每个真实副本，分别对 7|8 奇波、匹配英雄、不匹配英雄断言，不能用统一默认掩码。
- **500321** 生产无被动时 57 击 9080，仅 101 的 5101609 时 57 击 9897，仅 102 幽剑报错。M/cnNativeLayerState.js:426–433,539–562 将 pet:actor-199008:500321 传给 requireSourcePlayer，首个请求为字面量 150。即使修正归属，当前 targetType=4 只支持负参数间接索引的团队盾。按 pet.ownerActorId 找到所属玩家，再读同一时序下共享印记层数，支持字面量 150…950，不能借用单人英雄身上临时层数。验证 0/1/10/超过 10 枚、消耗、转前后台和同刻顺序。
- **旧报告漏掉三槽。** pet.json:26772,29628,29747 与 skillsub_logic.json:23250,115986；W/compile-input-programs.py:783–790、M/cnPetCommandRuntime.js:546–560 都要求精确等于 '3'。用 ilspycmd --disable-updatecheck -t Lens.Gameplay.Modules.BigWorld.<类名> 读取 W/managed-code/inspection/Assembly-CSharp.dll。ESkillValidityConditionType 给出 2=InBattle、3=Awary、4=Goonstage，SkillValidityConditionArrayObject:43–72,88–100 是全部满足，普通 Pet 使用 SkillValidityConditionPetMountObject:20–48。SkillValidityConditionBaseObject:22–51 检查生命、在战，PetData.IsPresent:522–528 要求驻场或临时驻场、非后台且存活。AliveSkillSystem:317–320,373–403 会复核和停启，不能一律在 0 ms 注入。500815/500816 各 101→5101208 锋芒毕露（2|4），根 510120801，属性 29 防御穿透，F5 A=1200，常驻覆盖，按真实在战驻场门接 A。500640:102→500111 锁血（3|4），根 400011159，Special 类型 5，lockHpPercent=500、lockHpFullPercent=10000、time=−1，资产说明为序章用，按 B 标明固定无来袭。该发现只补分母及原生证据，三槽未进入原候选实跑。

## 两把灵子的真实接入状态

`src/data/cn3217420LoadoutEffects.json` 里 skillType=2 共 385 档，automaticSupported 与 controlledAutomaticSupported 同为真有 365 档。其余 20 档均有 nativeFixedSceneEffects。M/cnLoadoutAttributes.js:17–25,127–155 在固定场景仍接入 scoped profile，M/cnAutomaticLoadoutElements.js:43–65 绑定真实根，M/cnNativeLayerState.js:326–347,1443–1469 解析排除原因。历史排除描述的是没有接收者时的处理策略。当佩戴者确有奇波时按实例激活。两把共 7 个可达原生元素逐字段等于 W/loadout-source-r1/loadout-native-sources-3217420.json 中的 records。

|灵子与技能|原始控制 / 行号|Lv1–5 的值|
|---|---|---|
|10198 星之种 1900760|control pointer 59782322；soulessence_grade 311–315，skill_entry 601–605，skillsub_ele_value 200391–200395|19007602，A=700/875/1050/1225/1400，G=10000|
|10197 安睡吧，宝贝 1900770|control pointer 59782768；soulessence_grade 316–320，skill_entry 606–610，skillsub_ele_value 200396–200400|19007702，A=1400/1750/2100/2450/2800，G=10000|

grade 0–4 对应技能 Lv1–5，两个控制都在帧 [0,1) 自注入。两叶均 F5、calculateType=1、combineType=3 覆盖，数值不能用描述字段或裸模板中的 720/1880。等级数据原表 soulessence_grade.json:1157,1197。

**星之种**。19007605 永久 Buff，按原顺序注入 19007606、19007601。两者均为事件 6、上限 999、永久。01 监听自己，标签 3 或 5，依次向 Self=0、Pet=9 发 19007602，属性 52 火伤、8000 ms。06 监听 SelfPet=9，标签 14，依次向 ControllingHero=3、Self=0 发同一叶。01 的 pet-effect-suffix-without-receiver 无接收者保留首个效果。06 的 pet-listener-without-receiver 在无自身奇波时不能借用别人的奇波监听。

**星之种需改的两个分支**。监听目标枚举 EElementTriggerTargetType 的 9 是 SelfPet，和效果枚举 ETriggerEffectTargetType 的 9=Pet 不同。TriggerTargetHelper:130–149,270–288，GetPet 在无自有搭档时回退到前台，GetSelfPet 严格只取自身。效果的 0 是 triggerData.self，11 才是 baseTriggerData.self。AliveSkillSystem:850–893 以正在停技的实体 m_entity 传入 self，SkillUtility:510–526,570–575 保留该事件实体，AliveHandler:151–156、ElementTriggerHandler:11–14 透传，EventTriggerHandler:56–108,189–198 订阅派发。TriggerElement:518–548 只补空 target，TriggerTargetHelper:40–59,79–86 解出收件人，ElementInjectorExecutor:19–53 另保留来源与攻击者。故 06 的收件人应为**当时前台英雄和本次停技的奇波**。该结论来自 3217420 客户端调用链，现有四场没有这两把灵子的元素回执，仍需实机单因素复验。

- M/cnNativeLayerState.js:877–882,1446–1458 将监听 9 也送进带回退的 companionAt。佩戴者无奇波、其他人有、发生切人时，Worker 实测报“无自有搭档的奇波监听需要实际切换后的动态收件人”。应按监听枚举取佩戴者自己的实例，缺失则只跳过该监听。01 的效果 9 保留原生回退，其它人出战不等于佩戴者有自有搭档。
- M/cnPetCommandRuntime.js:1171–1175 已记录真实 stop.eventEntityId。M/cnNativeLayerState.js:760–766,2066–2088 已按实例匹配，:1888–1909 却对效果 0 固定用 origin.actorId。改用事件 self，3 按同刻 sourceSequencePath 查询前台，保持佩戴者作为原始来源。M/cnBeforeSkillTriggers.js:550–600,702 已有识别器。现有 src/__tests__/domain/cnPetCommandPlanning.test.js:159–166 断言“佩戴者和前台”，应同步改成原生两实体，并覆盖无切人、无宠、同种异主、停技前截断。

**安睡吧，宝贝**。19007701 为自身永久 2000 ms 循环、timeExeFirstFrame 与 deleteChildElement 均真。两叶目标为效果 SelfPet=13。19007702 是属性 21 伤害增幅、2300 ms、clear=80，无技能或火属性过滤；19007705 是永久 combineType=5 的单一 Block 标记。原 profile 无常规 rootSources，pet-effects-without-receiver 由 companionRoots 在有搭档时加入，M/cnActorTimeTriggers.js:361–398 识别，M/cnNativeLayerState.js:1503–1504,2354–2356,4769–4782 路由。只认佩戴者自有实例。普通切人消隐不等于真正离场清除。无自有搭档换人实测正常且无该增益。

**三人三宠正反对照**。使用当前公测 Worker、寒悠悠/涂山小玉/枫糖，各带同物种 500005、等级 1、初始 SP 100；寒悠悠灵子 50 级、rank 2、grade 0–4，星鸣 0、奇波指令 5000、观察 14000 ms。每档只在内存副本将对应 A 置零对照。每次三次相同火环命中，列单击。十档零值对照全为 26。

|技能|Lv1|Lv2|Lv3|Lv4|Lv5|
|---|---:|---:|---:|---:|---:|
|1900760|28|29|29|30|30|
|1900770|30|31|32|33|34|

星之种 3000 ms 星鸣停技正确给寒悠悠和其奇波。6800 ms 同一个 command:206:stop 在未切时却两次刷新寒悠悠，原奇波效果 11020 ms 到期。5520 ms 切小玉时，6800 ms 给了小玉和寒悠悠，未刷新原奇波。安睡的前 3 次为 20/2020/4020 ms，换人对照仍只落到原奇波。**伤害正反例不能代替停技后的目标与续期验收**。

### 另两把与装备

|来源|原生链及边界|
|---|---|
|10095 甜点时光 1900320 五档|19003201 事件 10 取元素 ID 62，间隔 100 ms →02 的 5000 ms 监听再取 750 →03 给 15，攻击 +1000/1250/1500/1750/2000，16 s。缺弹反成功 62，固定场景排除。|
|10217 编织温暖 1901140 五档|19011401 事件 4 且条件 14/2 驻场 →02 防御 +600/750/900/1050/1200、03 属性 24 受治疗 +500/625/750/875/1000，8 s。缺受伤。|
|壁立 1003 Lv10–15|199999152 事件 4 →153 攻击 +250，15 s、上限 4。缺受伤。|
|生息 1005 Lv10–15|199999154 事件 4 且 F211、F1013，间隔 20 s →162 护盾、163 标记 19500 ms。缺受伤。|

上述四种均为零常规启动根的固定图，装备既有静态品阶仍按原表处理。M/cnNativeLayerState.js:339–345,2090–2093 校验作用域。保留无来袭标记。两把联动灵子的固定场景通过率、通用自动标志和实录验证状态分开统计。W/compile-input-programs.py:399–457 的 --loadout-roots 只导出原生闭包，W/enrich-loadout-description-parameters.mjs:19–26 处理文案，本次没有在仓库找到完整 r13 profile 生成器。现有七对象及十档覆盖足够，优先沿用 profile。若要提升通用标志，先把接收者策略从 scoped-only 分支提成共同合同，校验 controlId、rootSources、excluded、elementSources、entryRowId、overrides 与版本，保证每根仅注册一次及无宠退化。不能直接翻转十条布尔值。

## 施工顺序与互斥边界

1. **计算 Builder 独占** M/cnNativeLayerState.js、cnActorPropertyEffects.js、cnBeforeSkillTriggers.js、cnActorTimeTriggers.js、cnTargetElementState.js、cnTargetInjectionPackets.js、cnCombatTimelineAdapter.js、cnCombatCalculations.js、cnLoadoutAttributes.js、cnAutomaticLoadoutElements.js 和 src/__tests__/domain/cnPetCommandPlanning.test.js、src/__tests__/simulation/cnStage3ACoreAlignment.test.js。先修玩家容器、SourcePlayer 印记及灵子监听/效果枚举，再开放固定被动随机条件、目标 1/19、DoT、单发伤害、治疗，最后做嵌套层数、选择器、控制和换形请求。按 nativePetInstanceId、nativePetCastId、slot、sourceKey、sourceSequencePath 追因，不能冒用因子的拥有信息。
2. **数据与奇波 Builder 独占** W/compile-input-programs.py、R/audit-pet-passives.mjs、P/pet-source-*.json、M/cnPetCommandRuntime.js、src/__tests__/simulation/cnPetPassiveBatch.test.js。先补复合条件与 3 漏槽、变体闭包、现有 9 个同宠 clean 槽、3 只光合叶片及可证 B 诊断。计算方产出同一原生事件流的索引变化请求，奇波方在 cnPetCommandRuntime.js:1098–1109 选实际拥有的 form，按事件先后执行，不以固定秒数模拟九层。合入旧占位负断言需同步调整测试 :436–445,584–608。双方共用原有事件合同，避免同时改同一文件。前述改动分次合入，保留既有 500537、主动图、同宠其他技能、P2 边界。
3. **验收**。R/audit-pet-passives.mjs:282–341 的匹配要按实际施放、槽和因果链，补统计 target-dot-apply、额外伤害、真实治疗请求与溢出、边界监听、失败槽。分列 applied、inactive-with-evidence、pending、rejected，失败不能从分母消失。目标 216 物种、239 原表声明均有解释，原 236 槽保持可比，0 拒绝、0 主动回归。648 主入口与 195 个 2 号槽分别验，500609:1 需独立正常许可样例，不能通过删除槽或伪造启动达标。双人协作后用独立输出名执行 R/audit-pet-passives.mjs 的 --all，运行上述三套定向 Vitest，复测十档、切人、无自宠、同种三宠，最后再跑四场观测态。
4. **四场零回归基线**。用 R/audit-team-hits.mjs 的计算路径在内存重跑 C:/Users/CORE/Downloads/12071927 与 12082129 各战斗复盘_1.json、_2.json。34870 为 648/648，34880 为 2476/2483，另 7 笔均差 1，实扣 1488087、复算 1488094；34890 为 862/862，34900 为 1768/1768。四场元素回执中，34880 的 500537 在 p2234/2236 登记光合、黄金永恒，p2396 登记 002/003/009，p2856 起出现攻防叶；两场第二路各有 103/78 条 510140101 和等量 510140103。没有两把联动灵子的上述七种元素记录。观测态不证明自由推演全部命中、吸血、灵子收件人或低血复活已获实录认证。
