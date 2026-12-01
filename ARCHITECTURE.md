# promilia-axis-tool 当前架构

2026-10-18 rc.8按用户截图改为同角色单层真实区间，移除文字宽度占位；时间轴按空间显示标准名/简写，详情留在悬浮说明。已有核心自然前缀保存damageHitKeys，cnActionCompletions逐一核对最终结算身份，区分完整出伤衔接与真实缺失，保留原始主生命周期与公式。完整报告只复用匹配输入的展示证据，不新增交互重算。状态见work/cn-boss-release/single-lane/STATE.md。

2026-10-18 rc.7恢复二测既有编辑约定：标准动作名/小字风味名由展示数据层提供；cnNormalContinuations投影实际桥与时钟窗口，cnPlanningNormalChain在原Worker中调用同核心形成一套语义连段。Workbench仍是唯一主编辑器，以现有generationBatch/选择/历史/保存接口提交完整组；新增请求模式不构成第二套战斗规则。鼠标锚点缩放、方向性边缘滚动与原多选拖动共用时间坐标。状态见work/cn-boss-release/editor-continuity/STATE.md。

2026-10-18 rc.6把屏幕几何与核心确认时长分开：previewTimeline从既有已执行前缀提取natural stop显示事实，cnPlanningDragDisplay只裁切显示边界并固定抓取行；正式数值运行时、语义项目和保存schema均不改。版本目录dist-cn-boss-rc6-final，状态见work/cn-boss-release/smooth-drag/STATE.md。用户录屏确认rc.5的rAF指标不足以证明跟手，需使用逐帧边缘误差和Y漂移验收。

2026-10-18 rc.5候选构建为`dist-cn-boss-rc5-final`。原Workbench的拖动中预览由`cnTimelineGesturePreview.js`维护临时语义快照，经常驻同核心Worker持续返回整轴占轴；TimelineGridPreview把已提交抓取锚点与临时显示动作分开，按帧合并移动并显示冲突。松手只提交一次，取消丢弃临时状态，项目仍v18。参考Endaxis已干净快进至上游`1caac8d7`，版本核对及源码映射见`work/cn-boss-release/ENDAXIS_LIVE_DRAG_REVIEW.md`。交付状态以`work/cn-boss-release/LIVE_DRAG_STATE.md`为准。

2026-10-17新增`cn-boss`限定构建：入口仍为`Workbench.vue`，语义样例与范围校验位于`domain/cnBossRelease.js`，计算仍走既有来源适配器与worker；编译开关单独位于`domain/buildProfile.js`，避免路由入口加载数据目录。最新`dist-cn-boss-rc4-final`与普通`dist`隔离，限定localStorage使用独立前缀。构建将既有无头核心入口及实际依赖闭包交给Rollup统一拆分，避免强制目录分组造成初始化循环。三测复用原Workbench布局和输入操作；`domain/cnPlanningTimeline.js`只投影同一核心结果，主技能占轴不从编辑占位推断。连续点击按核心结果依次追加，项目保存原语义输入及视图轴长。

rc.4将线程调度与来源运行准备分为 `cnHeadlessWorkerClient.js` / `cnPlanningWorkerRuntime.js`，常驻线程只接收小语义快照，合并旧待算位置。模板和深冻结静态定义留在线程内，可变战斗状态独立复制；占轴由同一核心的 `previewTimeline` 投影，完整报告按需走原simulate，完整canonical结果保持不变。参考库已更新到Endaxis上游16d14c79，具体借鉴与未移植边界见 `work/cn-boss-release/ENDAXIS_PERFORMANCE_REVIEW.md`。

最后更新：2026-09-10

## 三测接入边界

当前新增链路为 `client-intake.py -> scripts/client/{formats,intake,semantic,code_index}.py -> 独立客户端快照 -> 显式候选映射/机制清单`。它从物理客户端读逻辑包，独立于 BWiki、旧 generated、资格报告与 Git HEAD。Unity/原始表/Lua/protobuf 的来源保留在快照中，未知字段不丢弃。

普通 Workbench 保留历史项目规则；三测 `cn-headless-source` 编译分支已通过现有页面语义草稿、培养装配及切人计划生成小玉支持子集的输入，并复用同一无头核心与报告。`cn-boss`限定版用于固定Boss不攻击、默认命中的前端验收；反击、位移/空中、完整队友/奇波及实战一致性仍未验收，所有第二被动统一未接线，`wholeCharacterAccepted=false`。未知数值/时序明确未计算或待确认，不另建 UI 数值真相。原始客户端接入协议见 `CLIENT_INTAKE.md`，实施顺序见 `work/visual-first-replan/ROADMAP.md`。

三测角色技能、灵子和套装在来源绑定阶段确定拥有者、原始事件图、激活和等级覆盖值。运行时按实际事件与原始目标选择执行者：显式 AllHero 枚举存活队伍，Tag1000/1001 的已接形状沿同一 Player 来项复制给声明的实体。属性、Buff 和资源使用现有执行器与结算账本；同形状从来源表批量绑定，只有新的事件、目标或载荷语义才需要扩展核心。可复用入口见 `work/cn-team-switch/TEAM_EFFECT_ROUTING.md`。

验证入口改为 `scripts/verify-project.mjs`：当前源码/数据的行为与结构检查直接给出结果，历史哈希/签收/派生报告不再授予或阻断执行权。结果重放/续跑只比较实际输入，不以 HEAD 变化触发重签。

## 1. 架构目标

项目采用“真实数据、版本化领域模型、无 UI 模拟运行时、Workbench 投影”的主链路。Endaxis 用于参考功能组织与交互，不作为蓝色星原数据或公式来源。

核心约束：

- UI 不直接读取原始游戏表，也不成为战斗机制事实标准。
- 每个排轴动作统一进入 `Action -> Hit -> ThreeValueDelta` 生成入口。
- 标准三值写入分别作用于敌人 HP、敌人韧性和所属角色能量；3 个角色与 3 只奇波各有独立能量轴，共 6 条能量轴。奇波能量当前只追踪终极技能就绪状态，不进入 calculator。
- 公式、实测样本、候选证据和占位结果必须保留来源与状态，不能互相冒充。
- 项目文件、预设库、采样文件和生成数据都必须版本化并可验证迁移。

## 2. 生产入口

`src/views/Workbench.vue` 是唯一生产排轴工作台：

```text
/
/editor
  -> /workbench

/preset
  -> /workbench?presets=1
```

未知旧路由也会回到 Workbench。旧 `Home.vue`、`Editor.vue`、`Preset.vue`、editor/timeline 组件、旧项目 store 和旧计算工具已经按生产引用审计退出代码库。

## 3. 分层结构

```text
C:\PC2\Codex\AzPr
  -> scripts/generate-azpr-data.mjs
  -> src/data/generated/
  -> src/data/azprGenerated.js
  -> src/domain/workbenchProjectFactory.js
  -> src/domain/projectSchema.js
  -> src/simulation/compiler/compileProject.js
  -> src/simulation/engine/simulateScenario.js
  -> generation / mechanics / runtime / projection
  -> src/features/workbench/
  -> src/views/Workbench.vue
```

### 3.1 数据层

- `scripts/generate-azpr-data.mjs`：从本地 AzPr 工作区生成标准拆表数据和来源审计。
- `src/data/generated/`：角色、技能、敌人、属性、装备、奇波、灵子、公式证据和 Workbench seed。
- `src/data/azprGenerated.js`：组件和领域层使用的访问入口，隔离生成 JSON 的具体结构。
- `workbench-seed.json` v2：生产 Workbench 的完整可选目录精简投影；领域工厂不再同步引入完整敌人、装备、奇波、魂灵表。
- `workbench-skill-core.json` v1：首轮模拟需要的技能逻辑、等级交叉校验和 valueParam 生产投影。
- `workbench-skill-diagnostics.json` v1：Skill Control、DamageElement、外部对象和召唤目标候选证据；通过动态入口在运行复盘或实测采样恢复时加载，不进入 Workbench 首轮 chunk。

### 3.2 领域层

- `projectSchema.js`：`Project`、`Actor`、`Enemy`、`Action`、`ActionRelation` 与 `CycleBoundary` 主合同。
- `initialRuntimeState.js`：循环边界继承的敌人三值、角色能量和活动效果起始状态合同。
- `workbenchProjectFactory.js`：把 Workbench 选择、培养配置和动作草稿组装为标准项目。
- `workbenchActionRelations.js`：动作前后关系的规范化、无环校验、间隔同步与删除清理。
- `workbenchDraftStorage.js`：v16 草稿、项目 JSON 和分享链接，并兼容迁移 v1-v15。
- `workbenchConfigurationLibrary.js`：角色/敌人配置实例库、方案选择、旧项目迁移和活动配置解析。
- `workbenchGameDataCatalog.js`：角色、技能、敌人、装备、奇波和灵子的受信任目录、项目数据版本绑定、引用解析与兼容性报告。
- `workbenchScenarioWorkspace.js`：最多 14 条完整方案快照的规范化、切换和迁移。
- `workbenchPngProject.js`：PNG 项目元数据写入与回读。
- `workbenchPresetStorage.js`：v1 本地预设库，复用完整 Workbench 项目快照。
- `workbenchRuntimeSampleCapture.js`：外部 capture 文件解析、绑定、去重和项目持久化。

### 3.3 编译与执行层

- `compileProject.js`：把项目模型编译为模拟场景，UI 状态不进入编译合同。
- `actionExecutionPlan.js`：统一决定动作正常执行、条件待确认或确定跳过。
- `simulateScenario.js`：构建事件、执行计划和模拟输出。
- `actionRuleDiagnostics.js`：冷却、充能次数和动作可执行性诊断。
- `effectRuntimeTimeline.js`：效果命令、继承效果、持续时间、层数和目标的运行时轨道。

### 3.4 三值生成层

`src/simulation/generation/` 把动作和命中转换为标准三值 delta：

```text
Action
  -> Hit
    -> hpDamage
    -> toughnessDamage
    -> selfEnergyChange
```

`threeValueGenerationLayer.js` 负责合并已应用、候选、实测和占位层；`threeValueGenerationBuilder.js` 负责稳定输出生成合同。证据字段只用于追溯和诊断，不允许绕过 calculator adapter 直接修改运行时状态。

### 3.5 机制 adapter

- `threeValueCalculatorAdapters.js`：projection 与 runtime 共用的 calculator 入口。
- `workbenchConfigurationSourceContract.js`：把活动方案的实例选择与解析配置校验为稳定、可回放的配置来源身份。
- `threeValueMechanismContext.js`：角色、动作、敌人和来源上下文。
- `threeValueMechanismConfiguration.js`：把 Project 已解析配置、实例身份和 profile 选择编译为 mechanics configuration，声明字段应用边界。
- `threeValueMechanicsAdapter.js`：三轨统一 adapter 注册表、结构化 operands、generation request 与 runtime invocation input。
- `threeValueAppliedSourceBinding.js`：显式能量事件与 validated runtime sample 的稳定来源身份、完整性检查和漂移诊断。
- `threeValueHpOperandSourceBinding.js`：把 HP 预览使用的角色攻击和动作倍率绑定到受信任 skill/variant identity，并在 compiler、generation 与 adapter 间复核来源一致性。
- `threeValueMechanicsProfile.js`：Scenario 绑定的版本化 operand capability 与机制层应用策略。
- `threeValueMechanicsProfileCatalog.js`：受信任生产 profile 清单、精确解析与多方案项目兼容性报告。
- `threeValueMechanismSampleAdapter.js`：把通过验证的 runtime sample 晋级为可应用 delta。
- `damage.js`：当前已确认的伤害计算片段；测试期未知机制保持可替换。

### 3.6 运行时与投影层

`src/simulation/runtime/` 只消费标准生成合同，负责：

- 按命中提交三值 transaction。
- 更新敌人 HP、敌人韧性和各角色能量状态。
- 生成 `simLog`、`stateCurves`、资源曲线、状态快照和 summary。
- 保持动作、命中、曲线点和日志之间的稳定身份映射。
- 每条 generation delta 先生成 `AzPrThreeValueMechanicsAdapter` request，绑定 action、hit、同一份 `mechanismConfiguration`、Scenario `mechanicsProfile` 和来源值；runtime state snapshot 再绑定当时的 `stateBefore` 后统一调用注册 adapter。adapter 不读取 Workbench 配置库或 UI 状态。

`src/simulation/projection/projectSimulationResult.js` 将运行结果组织为 Workbench 可消费的动作结果、贡献、诊断和详情视图；`projectEffectIntervals.js` 将效果事件归并为角色/敌人轨可消费的持续区间；`projectCycleSections.js` 按项目边界切分现有 transaction、能量与效果区间；`projectCycleBoundaryInheritance.js` 把边界前已结算状态投影为新方案初始状态并平移边界后草稿。投影层不反向参与公式计算。

### 3.7 Workbench 层

`src/features/workbench/` 按功能区组织：

- 动作库、时间轴和属性编辑。
- 队伍培养与敌人配置。
- 资源曲线、事件日志、三值详情和贡献分析。
- 规则诊断、效果轨道和运行结果返回编辑。
- 主流程控制器、运行时同步和选中状态映射。
- 时间轴从 runtime effect interval projection 渲染角色/敌人效果区间，并与生命周期复盘和来源动作编辑共用选择状态。
- 时间轴渲染可编辑的 60fps 循环边界和选中区段高亮，区段统计可定位贡献动作返回编辑。
- 项目导入导出、分享和预设库由 `Workbench.vue` 编排，数据格式由 domain 层持有。
- 顶部方案栏管理项目内完整排轴方案；方案切换只替换活动草稿，标准模拟链仍保持单入口。
- `WorkbenchConfigurationLibraryPanel.vue` 管理可命名、复制和删除的角色/敌人配置实例；方案只保存实例选择，活动方案解析后的 `actorConfigs` / `enemyConfig` 继续作为标准模拟输入。
- `WorkbenchLayoutBar.vue` 与按需加载的 `workbenchLayout.js` 管理桌面面板折叠、宽度、专注模式和本地恢复；布局偏好不进入项目合同。
- `WorkbenchProjectDropOverlay.vue` 与按需加载的 `workbenchProjectFileReceiver.js` 统一接收文件选择、方案基准和窗口拖放，再把合法项目或 capture 交还既有恢复入口。

## 4. 关键数据合同

### WorkbenchProjectFile v16

根级包含活动方案的 selection、teamSlots、actorConfigs、enemyConfig、configurationSelection、mechanicsProfileSelection、segmentSplitOptions、actionDrafts、actionRelations、cycleBoundaries、initialRuntimeState、runtimeSampleCaptures 和 selectedActionId，并包含共享 `configurationLibrary`、`scenarioWorkspace` 与 `gameDataBinding`。每条方案持久化纯数据 mechanics profile 选择，根级绑定 AzPr catalog ID、catalog 版本和生成数据版本；JSON、分享链接、PNG 元数据和预设库复用同一合同。v16 允许 tracking-only `kiboEvent` 动作；v1-v15 项目在引用仍可解析时迁移到当前数据绑定。

### ConfigurationLibrary / ConfigurationSelection v1

`configurationLibrary` 在项目根级保存角色和敌人配置实例；角色实例继续复用既有 `actorConfig`，敌人实例继续复用既有 `enemyConfig`。每条方案的 `configurationSelection` 只绑定当前角色和敌人所选实例 ID。切换方案或选择实例时，domain 层把实例解析回活动草稿的 `actorConfigs` / `enemyConfig`，Project、compiler、generation、runtime 和 calculator 不读取配置库结构，也没有第二套培养或计算模型。

### GameDataCatalog / GameDataBinding v1 / GameDataReference v2

`AzPrWorkbenchGameDataCatalog v1` 从 `workbench-seed.json` 建立角色、技能、敌人、装备、奇波和灵子六类可信目录，记录每类本地来源和统一 `dataVersion`。`AzPrWorkbenchGameDataCompatibilityReport v1` 在任何规范化或状态替换之前扫描全部方案和共享配置实例；除配置引用外，还校验每条技能动作的 skill ID、施放角色归属、队伍成员身份和变体索引。缺失、错配、catalog 身份变化或数据版本漂移都会禁止导入，不能先由 normalizer 回退再冒充兼容。

Project 构建活动配置的 `AzPrWorkbenchGameDataReference v2`，把角色、敌人、已选 loadout 以及动作技能/变体解析为实际 catalog 记录、来源、版本与稳定 `referenceIdentity`。每个技能动作另有 action reference identity 与包含倍率、原始值和来源字段的 skill/variant identity。compiler 使用该技能记录构造 compiled action；`AzPrThreeValueMechanismContext v4`、adapter request 和 generation 的 Action/Hit/Delta 传播同一动作引用。装备、奇波和灵子记录可追溯但其效果继续固定为未应用。

### ConfigurationSource v1 / ThreeValueMechanismConfiguration v3

Project 构建时以活动方案的 `configurationSelection`、共享 `configurationLibrary` 和解析后的 `actorConfigs` / `enemyConfig` 生成 `AzPrWorkbenchConfigurationSource v1`。只有实例 ID、实体 ID 和实例值均与解析值一致时，来源才标记为 instance-backed；缺失或错配的 ID 保留 requested identity，但不会冒充已验证实例。合同以实际模拟配置生成稳定 `replayIdentity`，不把显示名称纳入身份。

compiler 将配置来源、游戏数据引用、Scenario actor/enemy 与实际 `mechanicsProfile` 合成为 `AzPrThreeValueMechanismConfiguration v3` 和 `AzPrThreeValueConfigurationRuntimeBinding v2`。角色与敌人来源携带已解析 catalog 记录，runtime binding 同时固定 configuration replay identity 与 game data reference identity。当前确认可用的 baseline/预览字段显式标记应用位置；奇波、装备、灵子效果、敌人等级公式和元素防御公式固定为未应用。

`AzPrThreeValueMechanismContext` 为 v4，`ThreeValueDeltaCalculator` 为 v3。外层 `Action -> Hit -> ThreeValueDelta` 为 v10，标准 generation contract 为 v9，`AzPrThreeValueMechanicsAdapter` 为 v9，`AzPrThreeValueMechanicsOperands` 为 v3，`ThreeValueRuntimeCalculatorInvocation` 为 v11，runtime state snapshot 为 v2；每条 delta、generation calculator result 和 runtime invocation 都保留配置、profile、机制层输入、动作技能引用、applied source binding、evaluation、状态作用 proposal、来源状态及实例 ID。

### MechanicsProfile v2 / Adapter v9 / Operands v3 / LayerInputs v1 / Evaluation v5

compiler 从 Project metadata 的 `AzPrWorkbenchMechanicsProfileSelection v1` 读取 profile ID/版本，并通过受控 `threeValueMechanicsProfiles` registry 精确解析；未注册或无效版本显式回退默认 `azpr-three-value-preview-v1`，Scenario 与 runtime binding 同时保留 requested/resolved profile、选择来源和 fallback 原因。profile 是纯数据，声明支持的 operand kinds、对应 operation、可用轨道，以及 HP、韧性、能量各层的 applied/unapplied 状态；`threeValueMechanicsProfile` 直接对象参数仅保留为兼容注入入口。

生产入口固定使用 `AzPrThreeValueMechanicsProfileCatalog v1`。catalog 只暴露通过 profile 校验的纯数据项，项目文件只保存 ID/版本，不能注册 operation 或携带函数。`AzPrWorkbenchProfileCompatibilityReport v1` 扫描工作区全部方案，分别记录 `exact / missing / invalid` 兼容状态与 `exact / fallback` 实际解析；只有所有方案 exact 且 catalog ready 时 `importAllowed=true`。Workbench 的本地草稿、分享链接、JSON/PNG、预设和对比基准在替换当前状态前共用该门禁；Scenario、Project metadata 和 runtime binding 保留同一 catalog/compatibility 结论。

`Action -> Hit -> ThreeValueDelta v10` 的每条 delta 都携带 `mechanicsAdapterRequest`。generation 固定 `action / hit / mechanismConfiguration / mechanicsProfile / mechanicsLayerInputs / sourceValue.operands`，其中 skill action 同时携带精确解析的技能和动作变体引用；layer inputs 保存角色面板、动作倍率、敌人双防/元素防御、初始能量、培养配置和 operands 的实际值、来源与 readiness。runtime 再绑定该次 invocation 的 `stateBefore`，并校验 required applied 输入没有缺口。

HP 的 `hp-raw-preview-product` operands 必须携带 `AzPrHpOperandSourceBinding v1`。compiler 记录角色面板攻击、已选动作倍率及 action/skill/variant identity；generation 校验相同倍率、来源字段和乘积结果；adapter evaluation 再与运行时 action reference 和 layer inputs 复核。正常路径继续得到原 HP delta；身份或来源漂移时 calculation 不静默改用另一来源，而是在 evaluation、invocation validation 和 summary 中保留 issue code。

显式 `RESOURCE_CHANGE` 通过 `AzPrThreeValueAppliedSourceBinding v1` 固定动作、角色、时间、资源、变化值和原因；validated runtime sample 固定 capture session、event、作用实体、Element/path、帧位和 before/after。generation 与 runtime 对每条 applied delta 统一输出 `bound-ready / compatible-unbound / bound-drift`；旧 fixture 没有新身份时保留数值并标记兼容未绑定，正式 binding 后发生漂移则让 invocation validation 失败并保留 issue code。

`AzPrThreeValueMechanicsEvaluation v5` 是内置 adapter 的唯一主计算结果。它按 profile capability 顺序执行 `steps[]`，每步通过 operation handler 读取声明的 layer inputs，并输出 step key、operation、used layers、delta、ready 与 status；前一步 delta 作为下一步 `previousDelta`。profile v2 的 track 定义保存标准 state effect，step 通过 `stateEffectTrackKeys[]` 声明自己负责的三值轨道。

`AzPrThreeValueStateEffectProposal v1` 把 evaluation 或自定义 adapter 的最终 delta 收束为 `readMetric / writeMetric / targetKind / targetId / applyMode / frameIndex`。HP 和韧性只允许写目标敌人对应状态，能量只允许写 energy owner 角色；未知轨道、缺失目标、缺失读取状态或无效 delta 的 proposal 不会修改 runtime state。旧 `hpDelta / toughnessDelta / energyDelta` 继续服务日志、曲线和兼容消费，但不再直接驱动 snapshot mutation。

注册表支持 HP、韧性、能量轨专用 adapter、一个 `default` adapter 覆盖三轨，以及纯函数 operation handler；`simulateScenario(scenario, { threeValueMechanicsAdapterRegistry })` 是唯一无 UI 顶层注入入口。默认 profile 的 product、sum、before/after 与 identity 均已迁入内置 steps；runtime calculator invocation summary 汇总实际 operation 和 proposal ready/missing 数。

生产构建把配置来源、profile 选择/catalog、mechanism configuration、profile、adapter、三轨 applied source binding 与 layer inputs 固定为单个 `azpr-mechanics-runtime` chunk；同步出现的辅助 Workbench 面板及其布局、文件接收和效果复盘依赖合并为 `workbench-secondary-ui`。skill core 投影对已匹配的交叉校验不再重复保存与角色技能表相同的 labels/values，只在不匹配时保留差异证据。以上调整不改变运行结果，总 JavaScript 体积仍由独立预算限制。

### ScenarioWorkspace v1

包含 `activeScenarioId` 与最多 14 条 `{ id, name, draft }`。每个 draft 是完整 `WorkbenchScenarioDraft`；根级字段始终镜像活动方案，保证 Project、compiler 和 runtime 无需认识工作区。切换方案前同步当前草稿，切换后清理跨方案临时选择和撤销历史。

### ActionRelation v1

当前只支持无环的 `sequence` 关系，固定连接前一动作 `end` 与后一动作 `start`，`gapMs` 随动作位置和时长同步。它表达编排关系，不改变动作执行顺序或三值公式。

### EffectIntervalProjection v1

从 `AzPrEffectRuntimeTimeline` 的施加、刷新、叠层、移除和到期事件生成稳定区间，保留目标、来源动作、生命周期事件、帧范围和峰值层数。该合同是 transient runtime projection，不写入 WorkbenchProjectFile；固定 `appliedToCalculators = false`。

### CycleSectionProjection v1

从项目时长与 `cycleBoundaries[]` 生成连续区段，并按事件发生时间与效果区间重叠切分现有 runtime output。输出区段 HP、韧性、各角色能量、动作贡献和效果覆盖；固定 `readsRuntimeOutputsOnly = true`、`appliedToCalculators = false`，不重复执行动作或改变 calculator。

### InitialRuntimeState / CycleBoundaryInheritanceProjection v1

`AzPrInitialRuntimeState` 保存来源边界、敌人当前 HP/韧性、各角色当前自身能量和活动效果剩余时长。继承投影只读取标准 runtime snapshot/effect event，把边界后动作、关系与后续边界平移到新轴；边界当帧事件由新方案结算。Project 与 Scenario 显式携带初始状态，runtime 仍走同一状态快照和效果时间线入口。

### WorkbenchLayout v1

保存均衡、专注编辑、专注复盘或自定义模式，以及动作库/检查区宽度和折叠状态。该合同只属于浏览器工作区偏好，由 `src/domain/workbenchLayout.js` 规范化并写入独立 localStorage key；Project、Scenario、runtime、项目交换与 PNG 导出均不消费它。

### WorkbenchProjectFileReceiveResult v1

按文件签名、扩展名与 MIME 区分 JSON 项目、PNG 项目和 runtime capture，输出完整 draft、captures 或无效原因。窗口拖放控制器只处理外部 `Files` 事件、拖放深度和单次文件列表；解析成功后仍由 `applyImportedProjectDraft()` 或 capture binding 应用。该结果是 transient import contract，不写入项目或本地草稿。

### WorkbenchPresetLibrary v1

每个预设包含可搜索元数据、兼容状态、摘要和完整 `WorkbenchProjectFile`。旧项目可解析时迁移到当前快照，不兼容条目保留但禁止加载。

### RuntimeSampleCaptureFile v1

外部 JSON/JSONL capture 经来源审计、动作/实体绑定和事件合同验证后写入项目。只有通过机制 adapter 验证的状态前后值可以进入 applied layer。

### RuntimeCaptureHookManifest v1

固定客户端区域、build、`dump.cs`/`GameAssembly.dll` 哈希、目标方法地址和字段偏移。客户端更新后必须重新生成，旧地址不得继续使用。

## 5. 持久化边界

- 当前草稿：`promilia-axis-tool:workbench-draft:v16`。
- 本地预设：`promilia-axis-tool:workbench-presets:v1`。
- 工作区布局：`promilia-axis-tool:workbench-layout:v1`，独立于项目和草稿。
- 项目交换：JSON、分享 URL、PNG 内嵌元数据。
- 临时曲线选中、复盘焦点、筛选和诊断面板状态不写入项目文件。

导入项目或加载预设必须先通过 mechanics profile 与游戏数据兼容性门禁，再统一经过 `applyImportedProjectDraft()` 完成规范化、草稿保存、历史清空、临时状态清理和运行时重算。

## 6. 验证体系

- `src/__tests__/domain/`：数据合同、迁移、导入导出和项目工厂。
- `src/__tests__/simulation/`：执行计划、生成层、mechanics、runtime 和投影一致性。
- `src/__tests__/features/`：Workbench 功能组件与主流程控制器。
- `src/__tests__/views/Workbench.test.js`：页面编排和跨组件联动。
- `e2e/workbench-continuous-edit.spec.js`：真实浏览器中的编辑、模拟、曲线、日志、回改、配置和项目交换闭环。

阶段提交前至少执行：

```powershell
npm run test -- --run
npm run build
npm run test:e2e:workbench-flow
npm run audit:production-imports:check
npm run audit:bundle:check
npm run audit:workbench-data:check
npm run benchmark:long-axis:check
npm run benchmark:long-axis:browser
npm run test:e2e:production-preview
git diff --check
```

## 7. 已知边界

- 首份非 fixture 真实战斗 capture 尚未取得，受控 host 就绪不等于真实游戏机制已验证。
- 测试期公式与倍率可能变化，未确认层必须保持来源、置信度和可替换状态。
- 生产引用审计当前为 0 个无引用模块、0 个意外 test-only 模块；新增代码必须维持该守门。
- 当前首屏、Workbench 与全部 JavaScript gzip 预算以`audit-build-bundle.mjs`为准，分别为120KB、500KB、920KB；限定发布不放宽预算。
- Workbench 首轮主包主要由技能核心投影、生产 seed 和模拟/复盘代码构成；候选诊断证据已经移入独立按需包，后续优化应以生产试用和可测量瓶颈为依据。
- `playwright.production.config.js` 只服务真实 `dist` 的发布验收；`production-preview-reporter.mjs` 将当前 37 项必需能力汇总为 `trial-ready` 或 `blocked`，开发服务器 E2E 不替代该结论。
- 当前三测角色目录由`client-all-character-runtime-data.py`生成轻目录及每角色来源缓存；`cnCharacterRuntimeSource`在原Worker内按角色懒加载并冻结定义，`cnCharacterPlanning`只组装同一canonical核心合同。小玉原适配保留，未知角色效果在界面/报告中明确保留缺口，不以全名单或参考执行代替整角验收。
- 日常`build:boss/preview:boss`使用`dist-cn-development`，与定版本/离线打包分离；在线静态目录不直接覆盖构建。CN网页测试默认独立端口，`PROMILIA_BOSS_E2E_USE_EXISTING=1`可显式验证用户当前静态服务，避免重复启动服务。
- `cnCharacterCultivationCatalog`提供本角色等级/星赋的原生投影，通用规划器只组装已有培养与SkillLevel合同；原生自身DEF和ATK在同一公式解释器读取。新角色正定弦、装配和未接完效果仍保留明确缺口。
- `cnNativeLayerState`复用原效果时间线读取已经执行的源注入，显式区分空初始参考、存活元素实例和未实现依赖；同帧Start及共享世界记录由原Runner提供。公式参数中的元素ID引用由`client-all-hero-layer-dependencies.py`补入依赖闭包，定义候选不等于实例或计算支持。
- 当前角色图片通过`cnCharacterPortraits`统一解析。浏览器验收必须实际解码图片，不能仅以候选服务器的HTTP状态判断静态资源存在；现有开发预览更新时先原子替换变化资源，再切换入口，保留旧内容哈希资产。
- 原生技能槽与子序号状态统一由`cnSkillIndexState`维护；原始槽读取实际角色来源，输入许可路径查询当前槽，报告保留替换及复原依据。有限时长使用显式更新时钟，旧仅子序号合同维持原行为。普通父Buff生命周期与尚未执行的子效果分开记录，未知依赖不按零层处理。
- 条件技能切换先在`cnLayerInjections`按原生公式、来源定弦与显式参考样本判定，再进入同一技能槽状态；未触发也是可见结果。LayerControl的纯属性目的元素复用`cnActorPropertyEffects`的原生桶适配，按子元素各自条件、层数上限和持续时间进入原效果时间线，最终扣血直接消费这些modifier，不另建前端计算。
- Buff的`frequency`是匹配`frequencyType`事件后的次数限制，不能当周期毫秒或无条件阻断。当前原生战斗事件参考可确认`None=0`不被技能/攻击/受击回调触发；真实计次、外部Lua回调及其它未接子效果仍保留缺口，不由此提升完整角色成熟度。
- V2的`InjectOnce=0`与`ContinuousInject=2`复用原单目标已准入注入处理，两者空间姿态分派保留在原生证据中；默认命中参考不表示还原了几何。`InjectDirectly=1`在Start运行，`InjectByTransform=3`的姿态尚未接入，不能一并放行。
- LayerControl注入Stack风印记时输出原共享账本的gain；层数/驱散先于资源持有和三值效果编译。`cnNativeLayerState`的风库存查询也调用`compileCnWindMarkGains`，不另建Buff计数或第二套上限算法。当前通用来源显式声明空风库存、无额外免疫/获取增强，未知消费/施法影响Stack时查询仍拒绝。
- 一般直接自身属性由原own receipt进入`nativePropertyApplications`，同一解释器处理Cover/Coexist/Overlying；支持的Cover父Buff还可执行纯属性子元素。owned永久Cover子属性随父移除，notDel子属性独立计时，刷新按原生Buff.Combine重执行子注入。复杂触发器、非支持属性或未知子关系继续保留诊断。
- `cnElementReferenceLifetime`共享整数毫秒→MyFloat秒→float32总时长/累加的来源计时；通用模式显式声明下一20ms更新与动作后到期，使用有序remove而非任意毫秒自然失效，Cover/Over刷新废弃旧expiry，Coexist实例分别到期。此为未额外变速参考，未替代真实冻结和系统调度验证。
- 属性报告名称从当前`battle_info/lang_battle_info`轻投影及实际属性、加算方式、标签和数值生成；客户端元素内部名仅放在来源详情，不能把调试名当成加成语义。报告区分覆盖/共存/叠层，不把多次覆盖显示为多层累计。
- `cnPassiveStartup`按实际第一被动根、等级及`skillsub_logic.skillValidityCondition`编译无动作依赖的首帧预载来源，第一被动固定为原生系统槽4并核对passiveSkillList，第二被动槽5不启动。当前为主控存活/固定主控参考，实际宿主调度未测；开场选择仍作为显式验收开关，完整验收前需完成其余效果和自动启用语义。
- 通用来源的开场receipt进入原Binder及轨道查询前缀；小玉保留既有活跃技能适配，通过同一编译器补当前P1定义。Player目标15与Hero自身0分开，未实现Player效果进独立待接记录。原生概率以Q16结果乘10000和显式样本比较，不能以“只接受0/1”代替原生准入；不被准入的未知监听器不会污染后续状态查询，真正有效的未知监听器仍保留保护。
- 来源永久自身BeforeSkill监听器由`cnBeforeSkillTriggers`验证负载，NativeLayerState在已声明的输入前参考相位回放；技能标签来自实际control的skillsub_logic。火获取进入共享印记账本和已有持有modifier／最终HP，不复制资源上限或伤害计算。其他事件、Player目标和未支持负载继续诊断，P2不启动。
- `cnLayerInjections`按真实`destroySelf`初始化SingleLayer清除数量，公式2负责寿命；先取匹配最大层数并夹限，再对各匹配扣同量。纯永久Over计数在NativeLayerState按时序部分扣层；Cover技能形态的一层清除复用原技能状态移除，旧实例的到期不再覆盖后续形态。混合目标、PrioritySingleLayer及其他未绑定语义继续拒绝。
- 资源普攻由同一次`expandCnSourceInputSequence`按实际许可、原生槽位/形态与剩余库存逐次展开；`projectCnNormalContinuations`提供同一窗口语义，原普通角色固定跳转路径保留。来源容量只是有限输入预算，实际段数由扣层和状态结束决定；已开始资源连射却仍余库存时，不把缺续接的部分轴当整套返回。
- `effects.counters/nativeCounters`直接投影同一效果时间线，预览、完整报告和原工作台共享层数变化，不建立第二套资源库存。前缀状态复用只发生在同一次输入展开且场景未变时，不跨配置复用战斗结果。
- 默认命中参考可使用有证据的空间事件投影：未知距离分支不求伪值，依据全观察窗与完整源顺序证明已投递事件在可能停止之前；同毫秒子步不能合并比较。该路径不接受轨迹/销毁/召唤实体行为，也不能放行会改变后续伤害的空间分支。
- 数字ID注入遵循SkillConfigManager的原生格式路径；与直接UID引用区分。候选库中的同ID对象可有不同公式/标签，不能合并或任取首项。当前导出脚本与缓存的控制、等级绑定及弹体图同步消费该选择。
- `pendingDamageActions`把未实现召唤、未发射的弹体关联到实际actionId，动作完整性投影保留“待接入”；不将部分数值切片升级为完整角色或完整伤害。
- `cnBulletShootClock`按当前BulletShotAgent/LiteTimer/GlobalTimer.UpdateSkillFrame的原生规则推进独立发射时钟：首次更新只设基准、float32累计固定步、按born条目及shootSlotId去重；主动作结束不取消待发弹体。`compileCnBulletShootRequests`使用显式下一世界更新参考相位、存活owner与camp/entity全局scale1，绝不宣称宿主顺序已实测。批次角度/出生姿态仍只在默认假定命中下留空，不套用一份几何姿态。
- 发射记录与时钟由同一运行时投影到预览/完整报告，原工作台说明更新相位边界。观察窗口内未发完时生成`bullet-firing-observation-incomplete`并将动作标待确认，不能因为还没有命中就标自然完整；项目保存格式不变。
- 活动技能控制按Native LoadSkill的mapped/grade/original技能ID顺序加载，技能等级行随后用于等级/消耗；旧`skill_level.subSkillId`不是活动控制选择依据。导出保留原始等级行，单独记录controlLookup/controlId；skillType2走属性组，不伪造动作程序。当前默认服装/零弦定义以技能自身ID加载，未来替换映射需按原生状态处理。
- 运行时动作的`source.controlId`与等级原始字段分离，程序选择、技能标签及装配触发共享该实际控制。技能可用性同时核对已绑定控制，已预载P1纳入、P2排除。`controlBindings`只投影来源，不新增一套UI动作规则。
- 已确认的旧导出占位标签可在相同来源/角色/语义技能下按其原始legacySubSkillId重算；未知或缺失来源标签仍拒绝，旧占轴与数值不作为计算输入。保存继续存语义普攻输入，实际分段仍由核心派生。
- `cnBulletTargetState`处理原生目标排除记忆、失败复搜与锁定状态；世界查询必须显式提供已过滤的球查询结果和owner相对Q16距离，不能从默认命中推断几何。选中非null目标后只移除该目标碰撞时间，累计次数保持。真实几何运动尚缺目标更新的绑定时明确拒绝，未绑定查询的默认入口继续保留未完成状态。
- `client-summoned-items.py`按实际召唤元素与battlefield_item槽生成可重复构建的实例来源，`client-all-character-runtime-data.py`将可选`summon-source.json`放入角色懒加载数据。技能不是玩家可编辑动作；`compileCnSummonedItemCasts`只执行已验证的common-only-cast图和纯伤害控制，其余召唤继续待接入。实例技能等级在生成时从原技能继承，属性收集仅复制无标签值；HP/削韧/回能归入来源动作，回能接收者仍为owner。寿命及按原技能计数的上限淘汰会结束实例输出，主动作停止不自动取消它。
- 召唤物当前采用生成时起算20ms、寿命先于技能的参考更新顺序，不冒充客户端宿主相位或空间实测。预览与完整报告共用`summonedItems`投影，短观察窗口另标待确认。用户已选择固定2米近身，场景说明保留此参考值，未绑定的球查询/弹道仍不凭距离偏好伪造。
- `cnTargetElementState`将目标Buff/属性与条件伤害按来源顺序放入同一元素状态：声明空Boss初态、独立参考抽样流与225=0，沿用原生公式、概率边界和元素时钟；Cover、拥有子元素、到期及未知依赖保持可追踪。属性叶复用`compileCnNativeActorPropertyInjection`，目标减抗也进入原effectTimeline，未新建伤害公式。未通过来源准入的伤害保留receipt，完整性判定不把它算成漏伤。
- 固定Boss构建通过已有buildProfile排除不使用的旧compileProject执行分支，默认/Node保留原路由。来源校验只在实际compile入口执行；Workbench启动时共用的只读目录facade仍可创建。buildProfile允许无Vite环境变量的Node加载，不能把前端启动或Node兼容性换成包体指标。
- 召唤物 own 监听复用同一原生程序的 start/end，AfterDamage 按实例和元素 ID 路由，累计施加记录交给 NativeLayerState 重放并替换该组命令，取消旧到期。原生 Self 接收实例与 source actor 分开，生成快照加实例实时效果，销毁沿用 owned 清理；火共鸣调用既有简单印记编译器，仍限当前明确的首次40秒衰减前观察窗。
- 角色懒加载缓存可含 actionPresentations，由当前角色公开动作标准类型和原生标签唯一匹配生成。时间轴按实际执行技能选展示，保留原语义输入及已有动作窗口；该映射不授予动作或计算机制。
- 主角色直接发射的弹体可携带ownReceiverPolicy来源标识。条件SP仅把可完整绑定的源送入既有own receipt处理器，其他own元素继续由各自处理器接收；已处理的召唤和SP来源共同确定完整性，不能因整条弹体事件被消费就吞掉其他待接元素。
- own SP请求在运行时读取最新NativeLayerState，再复用原生公式/概率、SP准入与接收上限；不存在静态预算Buff层数或UI资源累加。ownSpRecoveryJournal由同一调度写出，原工作台只投影条件及实际delta。其他实体owner和共享/增强SP仍明确不绑定。
- 固定Boss范围可声明stationary-owner-local-unit-scale-reference；现有发射时钟模块只为当前来源的Self/no-LookAt/非骨骼/单发零半径/pitch直线源生成出生姿态，原birth绑定和运动/曲线模块消费。realTarget=false距离点在Init阶段按静止owner坐标捕获，逻辑更新比较当前弹体位置；它不自动等于Boss位置，也不改变默认命中的接触策略。未支持的骨骼、旋转选择、实例owner和动态目标继续保留缺口。
- 同一姿态绑定已扩展到具有明确静止源坐标的SkillTarget追踪：纯发射/表现独立组由原Independent编译器传independentOwnerFrame，保留真实实例身份；来源未证明的实例、子弹体和骨骼仍不猜测。初始运动缺少的shooterOffset/forceToDecoyTarget从现有raw字段补齐，导出器保持同样投影，无需改写缓存或重新解码。
- 原运动时钟可接收运行时目标解析，保留DynamicTarget/StaticPoint/StopTrack行为。目标变化仅在非null时更新born坐标，不自动重启已停转向的控制；更换控制重建内部路程，curMoveDistance由下一Apply更新。范围查询按当前弹体坐标和声明Boss参考点计算，既有targetState负责排除/重搜，既有contactAdmission只清目标时间而不清累计命中数。默认命中与声明点查询仍是两个明确的参考边界。

## 2026-10-19 专用恢复球与自身治疗

- `compileCnRecoveryBallItems`仅消费当前来源明确列出的召唤元素；真实inject-window自身回执和弹体own路径保持来源身份。开场被动的其它召唤不被误读为有动作的恢复球，未支持效果仍保留诊断。空技能槽不执行旧断开图中的技能。
- 同一固定场景声明2米、平地、Boss面向角色与源表站立胶囊；随机流和20ms宿主相位是可复算参考，未做实际姿态/相位校准。生成容量使用原CountType2夹限新数量；15秒寿命、0.1f累加清零接触及0.5秒尸体计数释放分别记录。
- 共存父Buff复用`cnNativeLayerState`，每个应用独立实例/到期；0时长在下一更新到期。短父的notDel属性独立计时，恢复球子属性按自身Overlying规则执行，不能把父Coexist当作子增益叠层方式。
- `calculateCnHealing`沿用原公式与float32/原生取整，治疗包复用`actorHpDamage`反向变化及原生命状态累加器；角色面板属性5或明确的自身HP参考作为基线，Boss生命不参与。保留生成、请求、实际回血、过量和前后HP，不经过敌方防御/护盾伤害反应。
- `cnSpRecovery`只在显式单观察角色、无外部友方的恢复球合同中接受原共享类型，仍通过原SP准入/上限结算；此参考不代表队伍共享已实现。所有P2继续统一未接线。
- 原报告投影恢复球、拾取与自身治疗表，原时间轴/动作/历史/保存恢复继续沿用。完整角色与实机一致性未因103入口或0个pendingDamage而被认证。

## 2026-10-19 通用角色复用培养与装配

- `applyCnPlanningCultivation`接受明确的角色目录及技能槽，通用入口与小玉共用静态属性聚合、技能等级、装备/灵子目录、初始效果及真实施法/伤害回调。保留已声明的拥有等级（含P1），不将内部派生动作加入公开动作库。
- Worker在角色分派前按需加载一次装配目录；通用整套普攻的轻预览及最终完整计算消费相同配置。轻预览保持精简，装配属性详情由完整报告提供，不向拖动消息传送大目录。
- 装配hero投影扩为当前23角色，原记录、元数据及其它表逐项保留；原面板以观察角色定位筛选灵子，核心仍核对实际hero定位与来源条件。可装备不等于条件已满足，雷伤触发等继续按本次伤害标签判定。
- 通用角色非零定弦、实际队伍联动及未绑定的灵子/套装/品阶效果仍列具体缺口，不因公共装配链接通而静默忽略。全角色P2统一未接线，固定2米静止默认命中范围不变。

## 2026-10-19 来源定弦初始化与分组白名单

- 每角色懒加载`gradeSource`保存0..6级映射、实际初始元素闭包、公式及技能替换声明；不会把声明当作已运行。永久属性累计解锁，本级`gradeSkill`则取完整列表一次，避免重复施加前级效果。
- 通用属性聚合使用原培养模块，关闭装备也保留回能等培养属性。正定弦的通用参考需启用培养面板；显式grade-only入口不能表示生命/回能等属性时明确拒绝。
- `compileCnGradePreload`生成无玩家动作的源初始化回执，经原Binder随机样本、NativeLayerState及效果时间线执行。初始化状态在首动作前可见；未知根、子效果或替换保持具体错误，不写0。原小玉六弦保留已验证的扣血前会心路径。
- TrackGroupSelect元素按当前ISubSkillPlayer匹配技能/子序号，选最高优先级、同级按位OR；非零白名单取反并锁定，后续选择行为不能覆盖。沿用原生命周期和owned清理，不改变公开动作或保存语义。
- BeforeSkill仍使用现有次数/间隔/源标签；自注入Buff、属性和分组载荷回到原事件队列。条件Buff使用父functionParams及源公式，AND/OR/ANDNOT/ORNOT含空列表语义均按当前C#。艾妮丝412→415→413/414按此接通。
- 属性显示名称与单位在Worker投影，前端只展示小结果；固定CN模式剔除不可达旧verified变体/效果/拾取分支，默认/Node保留。此裁剪不代替真实浏览器与全角色回放验证。

## 2026-10-19 定弦技能映射、父级成长与充能

- `resolveCnGradeSkillId`沿当前`SkillProperty.GetSkill`的grade映射处理公开输入、原始槽和初始根；内部替换技能不加入公开动作库。寒悠悠二弦起、红宝石四弦起仍拖公开星鸣技，实际执行43。
- `resolveCnSkillConfiguration`将配置行与有效伤害成长分开：精确配置优先；只有原来源明确fallbackLevel=1且存在对应effectiveDamageLevels时才取1级配置。伤害成长继续沿已拥有父技能等级，不伪造子技能拥有等级。
- 充能读取实际控制的`skillsub_logic`冷却；经`cnSkillCooldown`沿原Q16/20ms回放Charge计数和恢复。当前两种替换技能采用明确的闲置回满、无额外冷却修正参考，未观察服务器初态。随机/Hint/公共冷却等不在此路径静默退化。
- 完整报告只投影同一场景的映射、双等级与充能前后；工作台没有独立充能公式。原项目仍保存公开输入，原拖动/历史/保存恢复语义不变。剩余高弦未知初始化继续明确阻断，P2统一未接线。

## 2026-10-19 命中后主技能追击与连段前缀复用

- `cnTriggeredSkillCasts`只识别有完整来源的有限一次AfterDamage自/来源施法，复用原概率准入、元素时钟和实际伤害包。`expandCnSourceInputSequence`沿同一编译器截断前驱、施放后继，再以监听、命中及技能槽回验。芃芃02继承父01拥有等级，不作为并发独立尾段或新的公开拖入动作。
- 原输入的内部主技能通过`cnTriggeredSkillDerivations`关联。`semanticActionId`标记因果来源，`interruptedSemanticActionId`标记被停止的输入；报告分开伤害成员与连续占轴成员，避免把追击伤害补给被打断动作。跨输入后继通过原时间轴的只读片段显示，仍同层、宽度对应实际时长；点击或键盘编辑选择来源输入，保存不增加内部动作。自然hit证据在自动切换前从同一程序采样，真实漏伤仍显示打断。
- UI占轴预览可以保留同一core已完成的输入前缀；只追加一条且角色、敌人和运行合同不变时续算。旧时点、培养或其它运行条件变更会完整重算。只排除纯编辑投影，最终模拟与正式compile/simulate保持原链路。
- 前序形态查询截止到当前开始时点；旧bond选择器依赖未来窗口，继续保留原查询范围。最终共享世界仍执行全部独立尾段和伤害。
- 指令定义在生命周期开始复制并冻结一次，操作记录、游标、资源和Buff状态各自独立；不再每帧复制相同指令。冻结配置在单次编译中共享只读快照，沿用`immutableRuntimeData`，不新增另一套战斗执行器。性能及结果等价证据见`work/cn-all-characters/triggered-casts/`。
