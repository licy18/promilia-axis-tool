# 公测 3217420 动作衔接刻度与点击追加

基线为 `master 6537e1cb`。调研对象是国服 PC 公测 `cn-pc-3217420-planning`。以下数值来自冻结表、C# 静态路径和本地计算核心，未运行游戏或录制物理键鼠。只给编辑建议，不改战斗结算或角色第二被动。

## 给实现者的结论

**每个刻度都属于「当前轴前缀 + 实际前招形态 + 具体后续输入」**。点击默认选核心已确认保留前招伤害的首个合法输入。拖动时显示「最早可断」「持续输入」「保伤」，可重合、缺席或待定。持续输入需要写明是连按、缓存消费还是物理长按。单次按住不一定能出下一招，不能统一画一根保伤点前移 350ms 的线。

- 小玉 E 接 R，20ms 已可切，1460ms 仍漏一击，1480ms 保全 8 击，自然结束为 4620ms。
- 艾妮丝 A1 接 E 在 120ms 就可保全两发，接 A2 要到 200ms。接 R 时 120ms 仍有两发，命中时刻和命中键均变化，现有完成度要到 300ms 才判全。单凭击数、末次命中时间或窗口开始都无法决定最佳点。
- 后招若是切人或奇波 Q，分别走切人状态机和奇波命令，不套同角色技能的中断掩码。

## 1. 来源与复现

相对路径从仓库根开始。下文 C# 简写 `X.cs` 对应 `work/cn-open-beta-3217420/managed-code/X-3217420.cs`。标 **DLL** 的行号为本机 ILSpy 输出，未另存反编译文件。冻结程序集 SHA-256 为 `7a603757c39c41c0c9c9ca5c8c8c418f5787a0df7ce84f761b1ccd2d360f5434`，REA 身份证据 `ev_1206f44eac0bbf4f57ca7fe366889b2c77e7218b31cdd61f5e266ecc322e85b7`。仅用它确认文件身份。方法体按以下命令复读，DLL 输出的缺引用注释计入行号。

```powershell
$dll = 'work/cn-open-beta-3217420/managed-code/inspection/Assembly-CSharp.dll'
Get-FileHash -LiteralPath $dll
foreach ($type in 'InputShareData','PlayerInputSystem','PlayerSkillInputAction','AttackInputAction','SkillTwoInputAction','EventBridgeBehaviorData') {
  ilspycmd --disable-updatecheck -t "Lens.Gameplay.Modules.BigWorld.$type" $dll
}
foreach ($type in 'UltimateSkillInputAction','PetSkillInputAction') {
  ilspycmd --disable-updatecheck -t "Gameplay.Modules.BigWorld.$type" $dll
}
```

冻结角色源目录 `src/data/generated/cn-character-sources/cn-pc-3217420-planning/`。对全部 23 份 `cnCharacterSource_<id>.json` 的 `programs.programs[]` 按文件、controlId、formIndex、ordinal 计数，共 1165 个程序、2251 条 `ConfigEventBridgeBehaviorData`。这是静态指令数，包含非默认形态，不代表每条都在实战可达。按 `bundle.hero.attackSkill` 与 `skillList` 槽 2/3/4 定位基础入口，逐一核对 `sourceTables.skillsub_logic[skillId]`。

|对象|3217420 观测|适用范围|
|---|---|---|
|普攻入口|15 个 Down、8 个 Up|这 5 人中米砂、夏儿 Down，小玉、艾妮丝、红宝石 Up|
|重击入口|23/23 为 Press，holdTriggerTime=250ms|起始槽位，形态替换后重查|
|E、R 入口|各 23/23 为 Down|不能由此推导出一直按着就会反复施放|
|bridge=0 连段|232 条，全部 frameIndex=0 且 startFrame>0|本批数据无后置 frameIndex 等待样本|
|bridge=3 中断|1926 条，其中 None 1736、CastSkill 170、CastSkillBySlot 20|最后一类现有核心标 unbound|
|bridge=4 蓄力|93 条|单独处理释放、超时、取消|
|启用 enableHoldAttack 且 holdAttackFrames>0|28 条，仅小玉 7、红宝石 21|不覆盖其余 21 人，不等同于通用重击长按|

## 2. 三类刻度的真实含义

### 2.1 最早可断是下一种输入首次能执行的时刻

`ESkillEventType.cs:3–12`、`ESkillSlotType.cs:7–17`、`EventBridgeBehavior.cs:95–106,128–190,308–369,438–555,593–600` 与 DLL `EventBridgeBehaviorData:15–19` 给出路由。A / 重击 / E / R 分别为输入 1/2/3/4，权限为 allowAttack / allowSkill1 / allowSkill2 / allowSkill3。技能槽 5 是指挥入口，不能按槽号猜玩家按键。中断 0 停主招后按角色实际槽选择，1 指定后续技能及形态，2 从 skillSlot 取技能。普通重启、连段跳转和指定派生要区分，不能把窗口 skillId 一概当下一招。

- `src/simulation/mechanics/cnActionBridges.js:68–91` 只投影 bridge=3。用同一条窗口的 `observedUpdateTimes` 与 `observedUpdateFrames` 配对，排除未执行帧。首尾之间可能有孔，同毫秒也可能有两次 Update。不能把区间填满或用 startFrame/60 替代实际帧钟。
- `src/simulation/compiler/expandCnPostCounterInputs.js:392–430,508–529,552–609` 先看屏蔽，再判连段、指定转招、停招或 idle，并校验技能等级、形态、冷却与充能。活跃前招要求新输入严格晚于起点。主招已自然停下时允许在停点进入 idle，不能统一多加 20ms。结合 `compileCnActionProgramInputs.js:170–181` 和 `InputIgnoreBehavior.cs:101–145` 检查输入屏蔽、镜头和 SwapCancel。SP、资源与其他运行时条件由实际编译/模拟裁决。
- A 另合并 `src/simulation/projection/cnNormalContinuations.js:31–85` 的实际连段、指定派生、有限资源重复和按压路径，按 executingActionId、下一技能/形态及 inputLeadMs 区分按键与生效。不能只取 allowAttack。参考 `src/cn-search/cnLegalActionGenerator.js:44–52` 的候选集，不把搜索提案等同已合法。

### 2.2 持续输入要区分三种操作

**预输入**。冻结 `work/cn-open-beta-3217420/switch-native-objects.json:567–569` 为 preInputTime=350、continuousAttackProtectTime=200、longPressSkillCheckTime=250。DLL `InputShareData:43–100` 只有一个共享槽，记录类型、槽位、触发边沿和剩余秒数。Attack 不能覆盖其他非空类型，Skill1 不能覆盖 Attack。控制实体失效或剩余时间不大于零即清除。按控制实体 deltaTime 扣减，DLL `PlayerInputSystem:431–451` 先更新各输入再更新缓存。350ms 是缓存寿命，不能直接当墙钟偏移，200ms 是移动打断时的连段保护（`EventBridgeBehavior.cs:458–461`）。

**A 连按**。DLL `AttackInputAction:112–175,205–222,289–308` 匹配 Down 或 Up，优先 ContinuousAttack，其次 InterruptSkill，再到普通起招。技能许可失败可能写缓存，但此路径 StateSkillLagTimeCheck 失败会直接返回。DLL `PlayerInputSystem:360–389` 与 `EventBridgeBehavior.cs:216–255,438–451` 表明连段或允许 A 的 InterruptSkill 开窗后首次 Update 会尝试消费攻击缓存，成功清除；此外有常规 Update 重试。事件到达时若 currentFrame>frameIndex 当场派发，提前就绪则等 Update 的相等帧。等号还取决于事件在该帧 Update 前后，不能把比较放宽。当前 232 条均在门槛之后开窗，缓存仍有效且满足其余条件时可与首个连段 Update 重合。连按未覆盖首帧、已过期或被别的输入替换则可能延后或不触发。

**物理长按**。DLL `PlayerSkillInputAction:41–71,102–112,154–195,287–306` 只在 Pressed 时累计按住时间，OnKeyPress 成功退出。DLL `AttackInputAction:224–269` 对重击槽查触发类型、时长、当前技能打断许可，发送 Skill1 后发起 Press。按住 A 对 Up 型角色不产生松开事件；Down 型也不能假设无限连击。20ms 参考网格从 0 开始累积时首次达到 250ms 是 260ms，若权限未开还要往后找。此值不是已经按住一段时间的固定延迟。

另有 `EventBridgeBehavior.cs:95–96,134,277–295,454` 的 HoldAttackInterrupt。仅在启用窗口内按 EMainAttack 连续更新次数计，松开或禁止输入清零，达到阈值发独立中断类型。与上面的重击按住判断分开。按完整单招报告的实测 Update 序列推演（假设全程按住、无更早抢占）：

|controlId / form / ordinal|首 Update|所需次数|第 N 次时间|路由|
|---|---:|---:|---:|---|
|10101010 / 0 / 2|1320|6|1400|10101010 形态 1，1320 同毫秒更新两次|
|10300210 / 0 / 16|320|20|660|10300201 形态 1，不等于普通 A 接续|
|10300212 / 0 / 15|1200|2|1220|按槽 1，当前核心 unbound|

上述 N 次时间是 C# 条件投影，尚无真实设备按住或核心自动派发 HoldAttackInterrupt 的证据。不能将它们直接用作普通 A 落点。

**E / R**。DLL `SkillTwoInputAction:56–66,128–140,181–194,216–240` 中，E 的 Down/Up 缓存重试传入 Press，CastHeroSkill 又要求触发类型匹配，默认 Down 配置下此路径无法证明重放成功。DLL `UltimateSkillInputAction:57–106,111–139` 保留 R 的 Down/Up 边沿，由父类再次检查。R 存有有效缓存时可以在首个通过检查的输入更新尝试，具体与技能帧的先后未经实机校准。两者都不能将按住与连续再次按下等同。切人未从该共享槽找到等价重放证据。

### 2.3 保伤点按实际伤害来源判定

以「同前缀自然放完前招」为参考，再在候选点插入具体输入。自然终止取 `cnMainSkillLifecycle.js:14–49` 的真实主播放器，触发组使用末段。不要拿编辑占位、剪短后的当前动作宽度或整个战斗最后一个命中当基线。

1. 保留 `actorId / sourceActionId / executingActionId / controlId / formIndex / sourceKey / ordinal / sourceSequencePath`，将触发段、独立实例、发射器、子弹和召唤回执连回所属前招。主程序直接命中、尚未执行的创建指令会随中断丢失。已经排入可独立继续的发射器，按创建和存活证据判断，后续延迟出生未必依赖主招。
2. `AliveSkillSystem.cs:850–865,1048–1070,1241–1264`、`BulletConditionOwnerSkillStop.cs:20–41,56–59`、`SummonBehavior.cs:207–234` 分别说明停止、独立技能、子弹监听与召唤创建。不能假定所有弹体一出生就安全。核对所有者停招条件、生成链、召唤物寿命及目标条件，独立请求也要有实例/执行证据。冻结、镜头和同 tick 顺序由核心处理。
3. 复用 `src/simulation/projection/cnActionCompletions.js:97–155` 的 program 命中集合和 missingHitKeys，处理 conditional / rejected / superseded / contextual，按触发组核对。停止后 `tailContinues=true` 可获完整判定。若预览与完整报告不一致，完整报告优先。pending、观察窗不足、缺形态或无法判定时返回 unknown。自然结束也需检查 pending。0/0 只有明确 source-control-ended 等来源证据时才可判控制结束。
4. 对「同源弹仍命中但 hitKey 中的接触帧变了」保留差异并标记待核对。当前完成度不通过时，不能凭相同击数宣称保伤，也不应对用户断言真实丢击。若未来支持跨时钟对齐，需先证明每条叶的发射器、子弹分支、出生序号、目标、元素及重复命中序号一一对应，不能粗删 key 中的数字。保伤在这里表示保全来源叶，伤害数值仍可能受增益或目标状态影响。
5. 在可执行输入的有序集合内找最早通过点。可证明仍缺本体必要指令时跳过，否则逐候选验证，不假设单调。用同 tick phase 和路径排序，主招同帧先出伤时允许同毫秒接续。CD 恢复后若已错过窗口就找下一个窗口或 idle，禁止仅对两个时间取 max 后直接落点。

## 3. 毫秒对照与边界复跑

按 `src/features/workbench/cnPlanningWorkerRuntime.js:231–280` 的真实 Worker 处理函数在 Node 内存运行，esbuild `write:false`，模式 `cn-boss-public-beta`，从上述目录读取 JSON，经 `createImmutableRuntimeSource` 交给 `loadCharacterSource`。没有运行浏览器线程、游戏或改动原战报。每行独立开局，单人固定目标、默认镜头、无奇波和装备，`CN_PLANNING_REFERENCE_BASELINE` 仅改 `initialEnergy:100`，0 弦、技能 1 级、观察 12000ms，经过时间，20ms 输入步长。复现时先单招，再测双招并在相同 runtime 先 timeline 后 full，以便 full 继承该输入的 displayFacts 和 normalContinuations。只调 full 可能缺这两项。

```js
const actions = [[first, 0], [next, at]].map(([skillId, startMs], i) =>
  createCnPlanningActionDraft({ id: 'a' + i, characterId, skillId, startMs }))
const request = { id: 1, kind: 'cn-planning', bossScope: true, options: {
  planning: createCurrentCnPlanning(), teamSlots: [{ characterId }],
  baseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 100 },
  observationMs: 12000, actions
} }
const preview = await runtime({ ...request, resultMode: 'timeline' })
const full = await runtime({ ...request, resultMode: 'full' })
```

**读表**。A1 为普通单段，重击为默认语义输入，不附加人为蓄力。后招 A 仍传基础入口，核心决定派生。完整时长取单招自然终止。连续列是「每个 20ms 都重新给同一合法边沿、无竞争输入」的首个可生效参考点，按上文缓存/长按机制区分。R* 表示有效 Down 缓存可重试，E† 需要再按 Down，A‡ 为连按/有效缓存进入连段。该列不是实机按住测量。保伤列为经过 preview 和 full 两份报告复核的参考点，括号内为来源命中数。前一格用预览复测，拒绝或报告缺叶。最早可断列以该行后招为准，不能跨行借用。

|角色及前招 ID|接|完整|最早可断|连续输入|保伤（击）|前一格及脱手证据|
|---|---|---:|---:|---:|---:|---|
|涂山小玉 A1 10101001|R|3600|20|20 R*|220 (1)|200 为 0/1，本体 f12|
|涂山小玉 重击 10101010|R|5220|20|20 R*|1120 (7)|1100 为 6/7，先发两弹，仍有 f63|
|涂山小玉 E 10101012|R|4620|20|20 R*|1480 (8)|1460 为 7/8，末叶 f70|
|涂山小玉 R 10101013|E|7800|5160|5160 E†|5160 (12)|5140 拒绝，末叶 4980|
|艾妮丝 A1 11200201|E|4100|20|20 E†|120 (2)|100 为 0/2，#7/#8 均 f7，出生 120/200，命中 200/280|
|艾妮丝 重击 11200210|E|4820|20|20 E†|620 (3)|600 为 0/3，#8 f37 母弹，子弹命中至 1140|
|艾妮丝 E 11200212|A|4900|980|980 A‡|980 (5)|960 拒绝，#14 f10 于 180 建独立实例，#22 后发，尾击 1820|
|艾妮丝 R 11200213|E|4120|2940|2940 E†|2940 (8)|#14 f124 于 2080 建实例，窗口 2900，屏蔽至 2920，尾击 3560|
|米砂 A1 10700201|E|3400|20|20 E†|120 (2)|100 为 0/2，#6/#7 均 f7，延迟出生 200/260，命中 240/300|
|米砂 重击 10700210|R|5620|20|20 R*|1640 (7)|1620 为 6/7，末叶 f90|
|米砂 E 10700212|R|5680|20|20 R*|960 (18)|940 为 12/18，#23 f57 建独立实例，后 6 击至 1920|
|米砂 R 10700213|E|4960|3620|3620 E†|3620 (6)|3600 拒绝，末击 3220，另有 f135 召唤指令|
|红宝石 A1 10300201|E|3660|20|20 E†|200 (1)|180 为 0/1，#11 f11 发射，240 命中|
|红宝石 重击 10300210|R|3500|20|20 R*|待定|0/0，核心 unverified，转形态另测|
|红宝石 E 10300212|R|3620|20|20 R*|1380 (7)|1360 为 6/7，#25 仅有独立请求，不足以放行 f69|
|红宝石 R 10300213|E|8260|5800|5800 E†|5800 (25)|5780 拒绝，5640 的模式 2 非 E 许可|
|夏儿 A1 10900201|R|5580|20|20 R*|200 (2)|180 为 1/2，末叶 f10|
|夏儿 重击 10900210|R|3520|20|20 R*|1800 (6)|1560 自动接 10900241，1780 为 5/6|
|夏儿 E 10900212|R|5300|20|20 R*|1800 (11)|1780 为 10/11，#22 请求无独立指令，末叶 f90|
|夏儿 R 10900213|E|6080|4240|4240 E†|4580 (11)|4240 合法仍缺 f234 等，4560 为 10/11|

### A1 的不同后招与持续按住

同基线再测 A1 接第二次 A 输入，五组均在前一格拒绝、表内首格实际转到对应 02 段且预览完整。另测 A1 接重击的语义时间，均在 260ms 输入时保全 A1。重击时间表示发起技能，物理按住从何时开始必须另给，不能让一次按住同时凭空产生 Up 型 A1。

|角色|A2 桥 ordinal / startFrame|连按 A 首格=保伤|最早重击语义输入|从 0 开始按住的重击候选|
|---|---|---:|---:|---:|
|涂山小玉|2 / 20|360|20|260|
|艾妮丝|4 / 11|200|20|260|
|米砂|3 / 14|240|20|260|
|红宝石|5 / 15|260|20|260|
|夏儿|1 / 20|380|180|260|

同为 f20 的小玉和夏儿首格相差 20ms，足见应读动作帧钟。小玉重击接 A，1300 拒绝，1320 已可转 10101010 形态 1，按住桥推演 1400。红宝石重击接 A，660 的普通点按不通过，800 才转 10300201 形态 1。红宝石 E 接 A，1220 的普通点按被拒，下个许可提示为 1300。三例均不能把专用按住桥当普通 A 输入。

### 需要保留的反例

- **艾妮丝 E 接 R**。160ms 为 0/5，180ms 已建独立实例。后者 full 仍有 5 个程序命中，但首发弹 `a0:emitter:22:0:bullet:1:1:damage:0` 的接触序号从 1 变 80，首击 720→2300，末击 1820→3400。现有比较判 damage-interrupted，1800 仍未通过，1820 通过。应报告「脱手保留、时序变化待核」，1820 只是当前严格键判定的已验证落点。艾妮丝 A1、重击、米砂 A1、红宝石 A1 若改接 R，分别在 300、1160、320、260 通过，前一格仍有换键差异。
- **璐璐卡 E 10800212 接 R**。#7/#10 在 f30 生成灵偶，首件 480068 于 520ms 出生。12s 窗中 520ms 的 preview 为 120/120，full 为 70/87，存在两条 summoned-item-observation-incomplete，不能宣称已保全。延长到 30s 后，500ms 为 0/120，520ms 两份报告均 120/120，末击 22720ms。最佳点可落在召唤出生，不能把最后一击当占轴。
- **红宝石重击**。后接 R 的 20ms 和后接 A 的 800ms 均无可比伤害叶。只能给许可或转招刻度。空集合不发保伤标记，点击用自然停点回退，避免跳过关键状态。

## 4. 切人、奇波和当前追加路径

**切人 1/2/3**。DLL 之外的冻结 `PlayerUnitAdapter.cs:211–241` 先检查同槽、有效目标、ignoreSwitchHero 和 CheckCanSwitchHero。非战斗另查 formation CD，`HeroSwitchComponent.cs:59` 的 1s 不能套战斗换人。`PlayerSwitchSystem.cs:298–310,545–549,595` 递减全局状态 CD 并处理可打断退场与出场事件。冻结 `switch-native-objects.json:364` 及 `src/data/cn3217420RuntimeSources.json → playerSwitch.defaults.switchStateCooldownMs` 均为 400。当前 `src/simulation/mechanics/cnPlayerSwitchState.js:88–92,104–142` 在检查同 tick 请求之前推进时钟，按其 float32 的 20ms 步长算到第 20 步余量约 −2.98e−8 秒，恢复 tick 可候选。以 journal 和实际请求结果为准，不在每个英雄动作后加 400ms。

- `SpecialStateBehavior.cs:423–426,606–608,739–743` 与 `WaitActiveSkillEnd.cs:31–63` 解释 SwapCancel 标记和最长 6 秒等待。`src/simulation/mechanics/cnPlayerSwitchExit.js:75–78,131–188` 中，换走时若未开 swap 且非闪避，停止活动主招。开了 swap 则旧人可以留场，等技能结束、标记关闭或超时，满足条件再停主招、释放 201 退场星携或进入离场延迟。回切还要看目标是否真正离场或到达可打断退场技帧。不能把一切切人都视为停招，也不能把切人键等同于留场保证。
- `src/simulation/compiler/expandCnTeamInputs.js:19–23,80–121,163–174` 同刻先处理切人，再按新主控处理输入，入场、退场星携是派生动作。对照 requests、foregroundWindows、playerSwitchExits.exits、leaveSkillReleaseAtMs 和触发组，不拿旧人尾击或派生块的最大结束时间卡住新人。无持续切人缓存证据时此类中间刻度为空。

**奇波 Q**。DLL `PetSkillInputAction:149–219,223–229` 查 205/206 和主人指挥槽，停的是奇波，依地面状态还可发英雄 SkillStart 或 PetSkillStart。不能据此保证所有客户端路径都不打断英雄。公测工作台 `src/features/workbench/cnPlanningWorkerRuntime.js:163–179` 明确分离 commands 与 heroActions，因此此路径和英雄主招可并行，不要把旧的同轨输入 8 直接接到英雄许可。按 `src/simulation/mechanics/cnPetCommandRuntime.js:988–991,1366–1377` 检查实例、主人当前主控、合击/特技占用、满能和 205/206 组 CD，读取 receipts / stops 与实际技能开始。被拒回执不标成功。建议点击追加从当前编辑锚点（缺省为最近语义输入起点，空轴 0）起查该实例首个就绪且主人可控的 tick，允许与英雄同刻。Z 召唤/回收、F 合击另走自身入口。

**现状**。`src/domain/cnPlanningTimeline.js:23–52,62–91,171–200` 的普通追加取所有非奇波投影最晚结束再加 20ms，奇波只筛同 actor 的 kiboEvent，未投影草稿还可能跨轨参与。切人另加恢复/离场后一步。`src/views/Workbench.vue:6284–6290,7802–7805,7824,7847,7956` 同时存在普通点击、整组普攻、切人和明确拖入时间。整组普攻首点当前没传 skillId，必须补全后招语义。保留默认整组、单段 tap、批次历史，沿用 `cnPlanningNormalChain.js:41–65` 的逐段路由验证。以上切人/Q 路径为静态核对，未做双人、带奇波实机时序采样。

## 5. 建议的只读投影合同

只在计算输出与编辑预览派生，禁止写入存档或由 Vue 重算战斗规则。以下为建议字段，当前报告没有 handoffGuides。

```ts
type Point = Readonly<{
  inputAtMs: number                 // 绝对经过时间，提交草稿用
  effectiveAtMs: number | null      // 实际起招，可能晚于按键
  frame: number | null
  evidence: 'static' | 'observed' | 'replayed'
  sourceKey: string | null
  ordinal: number | null
  route: 'stop' | 'combo' | 'cast' | 'idle' | 'switch' | 'pet' | 'hold'
}>
type HandoffGuide = Readonly<{
  sourceSnapshotId: string
  prefixKey: string                 // 同场景、队伍、培养、输入前缀、观察窗和时钟设置
  actorId: string
  actionId: string
  executingActionId: string
  controlId: number
  formIndex: number
  next: Readonly<{ actorId: string, inputType: number | 'switch' | 'pet',
    skillId?: number, targetActorId?: string, petInstanceId?: string,
    gesture: 'tap' | 'repeat' | 'buffer' | 'hold' | 'command', heldSinceMs?: number }>
  naturalStopMs: number | null
  earliest: Point | null
  sustained: Point | null
  safe: Point | null
  status: 'verified' | 'candidate' | 'unknown' | 'blocked'
  reasons: readonly string[]
  missingHitKeys: readonly string[]
  tailContinues: boolean | null
}>
```

1. **预计算**。角色源加载后，静态索引只保留控制/形态、来源帧及 ordinal、连段去向、权限位、屏蔽轨、长按阈值、发射/建实例/召唤依赖。未绑定目标、选轨、动作时钟或缺真实前缀时只给帧提示，绝对点置空。核心已有确切帧映射时可投候选，不从 planningDurationFrames、动画宽度或固定 FPS 猜。静态表留在 Worker，首屏仅接收小投影。
2. **精化**。从未被后招剪断的前缀预览取真实生命周期、控制窗口、触发组、普通续接、CD、切人及奇波回执。现有 `canonicalHeadlessCombatCore.js:410–431` 预览有 displayFacts 和 normalContinuations，`cnHeadlessResultReport.js:549–592` 有中断与创建证据。需在同一核心归并，不能假设每份报告都有全字段。按用户所选后招在 Worker 验证相关候选，缓存按前缀和输入区分。首次通过但更早点未排除时只给 candidate。修改前缀、换形态、改变镜头/目标或返回旧请求即作废，残缺数据保持 null。
3. **点击**。有显式 startMs 则尊重用户。空轴从 0 校验。其余按当前主控和后招类型找前驱，先用匹配且 verified 的 safe.inputAtMs。缺值时在现有追加队列内按最新前缀请求核心，保留快速连点顺序。仍待定则用已知自然停点或原保守建议并标待确认，按网格向上取整后再验。失效、无资源、无合法时间或越出观察窗时给出原因，不静默改后招、插切人或强写错误动作。
4. **拖动**。移动前排除被拖集合，找同轨左侧前驱，同时校验移动组末段到右侧固定后招。右侧刻度需反求组起点，只有前缀与时钟仍有效才可平移，否则降级为候选。多选用统一偏移保留相对间隔。pointermove 只查预索引、换算像素、渲染，绝不在此等待 Worker、读大 JSON 或做逐候选模拟。显示时钟与输入时钟分开，压缩时停区若多 tick 同像素须保留经过时间与标签，不能以像素反推唯一许可。
5. **视觉**。按工作区交互规范，横向 grab，移动 ≥4px 当帧出现 Teleport 到 body 的 fixed 半透明虚影，pointer-events:none、translate3d 跟手、源位透明度 0.35–0.45、轨内落块和朱红 `--mark` 竖线/时刻胶囊同步。最早可断用空心三角虚线，持续输入用双短线并写「连按」「预输入」或「按住」，保伤用实心菱形实线。不同高度避开伤害菱形与文字，重合合并标签，密集间距小于 12px 聚合但保留毫秒差。建议微吸附从 6px 内最近已验证点试起，等距优先保伤，只吸附块起点，不吸鼠标抓取处。支持临时解除、Esc 和区外释放回滚。现有 `TimelineGridPreview.vue:5060–5091,5896–5903` 负责拖动和网格，Endaxis 的 `src/ui/timeline/interaction/TimelineShortcutHelpDialog.vue:65–67` 只参考精准/动作吸附入口。[interact.js 吸附文档](https://interactjs.io/docs/snapping/) 的 targets、relativePoints 和 range 可参考，不需引入依赖。6px 是待测建议。

## 6. 互斥派单与验收

|分工|独占改动范围（仓库相对路径）|验收|
|---|---|---|
|核心投影|新增 `src/simulation/projection/cnHandoffGuides.js`、`src/simulation/headless/canonicalHeadlessCombatCore.js`、`src/simulation/projection/cnHeadlessResultReport.js`、`src/__tests__/simulation/cnHandoffGuides.test.js`|按上表测边界和后招身份，保留同毫秒多次更新。unbound、空集合、召唤截窗、变键不得误判|
|Worker 与连段|仅 `src/features/workbench/` 下 `cnPlanningWorkerRuntime.js`、`cnPlanningWorkerClient.js`、`cnPlanningNormalChain.js` 和对应 `src/__tests__/features/` 同名测试|timeline/full 单独及连续请求，过期响应、快速连点、完整连段逐段验证、单段显式 tap|
|领域与接线|仅 `src/domain/cnPlanningTimeline.js`、`src/views/Workbench.vue`、`src/__tests__/domain/cnPlanningTimeline.test.js`、`src/__tests__/views/Workbench.test.js`|单一入口分发到点击、切人、Q、拖入和组移动，显式时间优先。切人 380/400ms、可留场/无标记、目标回切、Q 同刻与缺能/冷却均验|
|拖动渲染|仅 `src/features/workbench/TimelineGridPreview.vue`、`src/__tests__/features/TimelineGridPreview.test.js`|左/右、缩放滚动、跨轨、单选/多选、撞点、回滚、撤销、双时钟，落点与实际提交一致|
|整合方|仅 `PROJECT_MANUAL.md`、`DATA_STRUCTURE_CHANGES.md` 与验收记录|记录投影版本、无保存 schema 变更。在静默树跑 build、test、production-imports 和 workbench-data 审计|

以上是后续验收要求。Inspector 与 Designer 需在 1440×900、1920×1080 及明暗两主题实拍拖动中静态帧，核实抓手、源位、悬浮虚影、落点无裁切与布局满高，测指针响应 <16ms 和持续 60fps，不能用 rAF 计数替代。此次未改 UI，未执行这些交互验收。
