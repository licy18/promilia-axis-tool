# promilia-axis-tool 项目手册

> 当前目标：按固定Boss2米、不攻击、默认命中的场景，沿原工作台扩展三测全部23名可玩角色。P2按实际skillSystem[5]统一未接，反击/玩家位移攻击/空中输入暂缓；性能支线停止。最新接续以 `work/cn-team-switch/STATE.md` 和本手册末尾为准，原入口保持5186。2026-10-17小玉限定发布阶段保留为历史，局部动作或网页通过不提高整角色/全角色完成标志。

最后更新：2026-08-07

当前策略是以 Endaxis 为架构和交互参考，对 `promilia-axis-tool` 进行从头重构。真实 Workbench 已成为唯一生产排轴入口，旧页面、旧 editor/timeline 组件、旧项目 store 和旧计算工具已经按引用审计退役。完整任务拆解见 `DEVELOPMENT_PLAN.md`，本文件保留最终目标、阶段目标、项目状态和当前事实。

## 1. 项目目标

`promilia-axis-tool` 是面向《蓝色星原》的战斗排轴工具。核心目标不是做普通资料站，而是让用户能够把角色、技能、敌人、资源、Buff、异常状态和伤害时点放到同一条时间轴上，形成可编辑、可验证、可分享的战斗轴。

当前目标参考项目是 `Endaxis`，路径为：

```text
C:\Codex\AzPr Axis\Endaxis
```

Endaxis 用于参考成熟排轴工具的架构分层、交互密度、数据访问方式和模拟运行时组织方式。它的数据和游戏机制不应直接作为蓝色星原数据源；但除游戏内容和伤害计算逻辑外，功能设计、操作流程、页面布局和交互习惯应尽量复用 Endaxis 的成熟做法。

### 最终目标

最终版本应成为一个以真实蓝色星原数据和战斗计算为核心的排轴工具，而不是在旧原型上继续堆 UI 功能。

核心目标：

- 数据真实：角色、技能、元素、敌人、奇波、装备、灵子、图片资源等都从 `C:\PC2\Codex\AzPr` 生成或映射，不继续使用非蓝色星原占位数据。
- 运行时优先：建立 `数据 -> 项目模型 -> 编译器 -> 模拟运行时 -> 结果投影 -> UI` 的稳定链路，UI 不直接成为战斗逻辑事实标准。
- 对标 Endaxis 体验：提供动作库、时间轴网格、属性面板、敌人面板、资源监控、分析面板、导入导出、预设轴等完整工作台能力。
- 适配蓝色星原机制：战斗公式、元素/异常、角色资源、技能冷却、Buff、敌人属性、奇波/装备/灵子效果都按 AzPr 数据和机制建模，不照搬 Endaxis 的游戏概念。
- 精度诚实：缺少技能命中帧、动作时长、取消窗口等运行时数据时，必须显式标记 `needsTimingData` / `timingSource`，不得把描述文本解析结果伪装成精确排轴帧。
- 可维护：项目文件、游戏数据、导入导出和运行时结果都应版本化；关键数据转换和模拟逻辑必须有测试。

重构原则：

- 已退役页面不得恢复为平行入口；旧 store、组件、工具函数和 `gamedata.json` 只作为迁移来源，不作为新架构的硬约束。
- 先完成真实数据管线和核心运行时最小闭环，再扩展复杂 UI。
- 每个阶段都要留下可验证产物，避免只做大范围代码搬迁。

## 2. 当前项目状态

当前项目已经形成可供本地用户试用的 Workbench production demo，并已接入 verified 公式包与首批真实动作三值链；完整动作覆盖、首份非 fixture 真实战斗采样和远程部署仍未完成，不能视为最终版本。

已完成的主线能力：

- 根路径、旧编辑器路径和预设路径统一进入真实 Workbench。
- 真实 AzPr 生成数据、版本化项目模型和无 UI 模拟运行时。
- 60fps 的 3 角色主轴、3 奇波子轴和敌人轴，以及动作属性编辑、批次操作、撤销重做和草稿恢复。
- 队伍、敌人、装备、奇波、灵子和初始资源配置，以及按方案绑定的可复用配置实例。
- `Action -> Hit -> ThreeValueDelta` 生成合同、统一可注册 mechanics adapter，以及 HP、韧性、3 条角色 SP 和 3 条奇波 SP 曲线、日志、详情和贡献分析。verified 来源完整的角色/奇波动作进入 applied；旧观测和来源不足项继续 `tracking-only / unapplied`。
- 冷却/执行计划、效果命令和运行时复盘联动。
- JSON、PNG 元数据、分享链接、runtime capture 和本地预设轴库。
- 受控 runtime capture manifest、规范化、production audit 和显式 PID host。
- 动作关系、效果区间、方案 A/B 对比，以及按 60fps 循环边界切分的区间统计与动作回定位。

当前验证基线：

- `npm run test:trial-release`：候选发布完整守门一次通过。
- `npm run test -- --run`：103 个测试文件、566 条测试通过。
- `npm run test:e2e:production-preview`：46/46 条 production preview 与 41/41 项必需能力通过，报告结论为 `trial-ready`。
- 生产引用、生产数据、verified 公式包、applied source 和包体审计通过；总 JavaScript 为 738,031B gzip，初始入口为 89,225B，Workbench 主块为 352,701B，均低于各自发布硬门槛；总量高于 735,000B 预警线。

## 3. 目录速览

```text
src/
  data/                  AzPr 生成数据和访问层
  domain/                项目、草稿、预设和采样合同
  simulation/            compiler / engine / generation / mechanics / runtime / projection
  features/workbench/    Workbench 功能组件和流程控制器
  views/Workbench.vue    唯一生产排轴工作台
  store/gamedata.js      Handbook 仍使用的辅助数据 store
  utils/pngMetadata.js   PNG 项目元数据工具
```

关键文件：

- `src/views/Workbench.vue`：生产页面编排和项目交换入口。
- `src/domain/projectSchema.js`：标准项目、角色、敌人、动作和动作关系模型。
- `src/domain/workbenchDraftStorage.js`：v16 草稿、项目 JSON 和分享合同。
- `src/domain/workbenchConfigurationLibrary.js`：角色/敌人配置实例与方案绑定合同。
- `src/domain/workbenchScenarioWorkspace.js`：项目内多方案快照、迁移和管理合同。
- `src/simulation/`：无 UI 编译、执行、三值生成、机制和结果投影。
- `src/features/workbench/`：动作轴、配置、曲线、日志、详情和主流程交互。
- `src/data/azprGenerated.js`：生成数据访问入口。

## 4. 当前数据流

游戏数据：

```text
C:\PC2\Codex\AzPr
  -> scripts/generate-azpr-data.mjs
  -> src/data/generated/
  -> src/data/azprGenerated.js
  -> domain / simulation / Workbench
```

项目数据：

```text
Workbench draft
  -> createWorkbenchProject()
  -> Project v1
  -> compileProject()
  -> simulateScenario()
  -> runtimeOutputs / Workbench 投影
```

排轴动作：

```text
动作库或属性编辑
  -> actionDrafts
  -> Project.actions
  -> ActionExecutionPlan
  -> Action / Hit / ThreeValueDelta
  -> simLog / stateCurves / summary
```

生产源码已统一使用 `project.actions`，引用审计未发现 `project.skillBlocks` 读取。旧模型只可能存在于历史文档或外部旧项目输入中，不得重新接回主链。

## 5. Endaxis 对照结论

Endaxis 当前数据和运行结构更成熟：

- `src/data/` 下按 operators、weapons、gearpieces、gearsets、enemies、system 等静态表组织数据。
- `src/data/timeline.ts` 和 `src/data/index.ts` 提供统一数据访问入口。
- 文本与数值分离，文本在 `src/i18n/game-locales/`。
- UI、store、simulation/compiler/optimizer 等职责分层更清晰。
- 核心模拟和数据转换有较多测试覆盖。

对本项目的启发：

- 可以逐步从单个 `gamedata.json` 迁移到“数据表 + 访问层 + 适配器”的结构。
- 时间轴 UI 不应直接承担复杂伤害/资源模拟。
- 需要建立蓝色星原自己的运行时模型，不要让 UI 组件直接成为事实标准。
- 导入导出应通过适配层与内部模型隔离。

## 6. 阶段目标

### 阶段 0：重构准备与边界冻结

目标：确认旧项目只作为参考，冻结新版的技术边界和第一条垂直切片。

主要任务：

- 维护 `AGENTS.md`、`PROJECT_MANUAL.md`、`DEVELOPMENT_PLAN.md` 作为接续入口。
- 清点旧原型可迁移能力：项目创建、时间轴、技能拖拽、保存导入导出、图鉴、数据编辑器、统计/验证。
- 决定新版目录和模块边界：`src/data`、`src/domain`、`src/simulation`、`src/features/editor`、`src/features/handbook` 等。
- 明确第一条垂直切片：一个真实角色、一个真实敌人、一个技能动作、一次无 UI 模拟、一个基础时间轴展示。

完成标准：

- 文档写清最终目标和阶段目标。
- 新架构的目录/模块边界确认。
- 旧实现中哪些功能迁移、哪些丢弃有明确记录。

### 阶段 1：真实 AzPr 数据管线

目标：先把真实游戏数据接进来，让新版本从第一天起脱离占位数据。

主要任务：

- 建立数据生成器，从 `C:\PC2\Codex\AzPr` 读取角色、技能、元素、敌人、奇波、装备、灵子和图片索引。
- 输出新版拆表数据和统一访问入口，避免继续维护单个大 `gamedata.json`。
- 为技能生成基础字段：名称、图标、元素、描述、等级倍率、显示 CD/SP、资源消耗/回复线索。
- 对缺失的命中帧、动作时长、取消窗口统一加 `needsTimingData: true` 和 `timingSource`。
- 增加数据校验报告，列出缺图标、缺本地化、缺属性映射、缺时序数据等问题。

完成标准：

- 新数据层中不再包含非蓝色星原角色占位。
- 至少 20 个本地可用角色、10 个元素、122 个奇波、137 个开放装备、62 个灵子和可用敌人列表可被访问层读取。
- 数据生成和校验可重复执行。

### 阶段 2：核心领域模型与项目格式

目标：定义蓝色星原排轴工具自己的稳定项目模型，避免旧 `actions` / `skillBlocks` 分叉继续扩散。

主要任务：

- 定义版本化 `Project`、`Actor`、`Enemy`、`Action`、`SkillAction`、`Buff`、`Resource`、`TimingProfile`、`Loadout`。
- 明确时间单位：内部统一使用毫秒或帧，UI 再转换显示秒。
- 建立导入导出适配层和迁移策略，兼容旧 localStorage / 旧导出文件时必须经过迁移器。
- 把奇波、装备、灵子、角色技能组和敌人配置纳入项目可选配置。

完成标准：

- 新项目文件带版本号。
- 样例项目可通过 schema/校验器。
- 旧原型项目进入新版前会被迁移或明确拒绝，并给出原因。

### 阶段 3：战斗计算运行时最小闭环

目标：在没有 UI 的情况下，给定真实数据和项目 JSON，可以完成一次最小模拟。

主要任务：

- 建立 `src/simulation/`：编译器、事件队列、状态机、机制计算、结果投影、fixture。
- 先实现最小链路：角色基础属性、敌人基础属性、一次技能命中、基础伤害、冷却、资源变化、模拟日志。
- 再逐步接入 Buff、元素/异常、敌人抗性、奇波/装备/灵子效果。
- 为每个机制准备 fixture 和 golden test。

完成标准：

- 测试或 CLI 可以不启动浏览器，直接输出时间线日志、伤害序列和统计结果。
- UI 统计面板未来只读取运行时投影，不再自己拼战斗结果。

### 阶段 4：新版编辑器骨架

目标：重建接近 Endaxis 工作台形态的编辑器，而不是继续加厚旧 `Editor.vue`。

主要任务：

- 建立动作库：技能、切人、等待、敌人事件、注释。
- 建立时间轴网格：拖拽、吸附、缩放、选择、移动、删除、复制粘贴。
- 建立属性面板：编辑动作时间、目标、等级、参数、备注。
- 建立敌人面板、资源监控、分析面板和顶部工具栏。
- 让编辑器通过项目模型和运行时投影工作，不直接读原始游戏表。

完成标准：

- 用户可以选择真实角色和真实敌人，拖入技能动作，运行模拟，并看到基础伤害/资源投影。
- 新编辑器的主文件只负责页面编排，不堆积主要业务逻辑。

### 阶段 5：机制扩展与精度补强

目标：从“可模拟”走向“可信模拟”。

主要任务：

- 结构化蓝色星原战斗公式、属性、抗性、增伤、暴击、资源、Buff、异常和敌人机制。
- 为代表角色补充 `TimingProfile`，来源可以是 asset、运行时捕获或人工标注。
- 将奇波、装备、灵子文本效果逐步转成可执行规则；无法结构化的效果必须留待办标记。
- 增加角色/技能/敌人覆盖测试和回归样例。

完成标准：

- 代表队伍能完成一条较完整轴的模拟和分析。
- 每个精确时序字段都有来源说明。
- 模拟结果中可区分“精确数据”和“待补时序数据”。

### 阶段 6：导入导出、预设和分享

目标：形成排轴创建、保存、复盘和分享闭环。

主要任务：

- 完成版本化项目 JSON 导入导出。
- 完成 Markdown 导出：队伍、敌人、时间轴步骤、统计摘要、注意事项。
- 完成图片/长图导出：时间轴视图和统计摘要。
- 建立预设轴库、标签、搜索、复制和版本兼容提示。

完成标准：

- 一条真实数据排轴可以创建、保存、重新打开、导出、导入、分享。
- 导入旧版本项目时有清晰迁移提示或失败原因。

### 阶段 7：替换旧版与发布

目标：新架构成为主线，旧原型退出核心开发路径。

主要任务：

- 对照旧原型功能清单，确认已迁移、替代或明确放弃的功能。
- 清理旧占位数据、旧模型读取、临时兼容层和无用组件。
- 完成性能检查、长轴测试、构建体积检查和基础移动端查看体验。
- 更新 README、架构文档、数据说明和用户向说明。

完成标准：

- `npm run build` 通过。
- `npm run test -- --run` 通过。
- 示例轴使用真实 AzPr 数据。
- 旧原型不再作为开发入口。

## 7. 游戏数据盘点

盘点时间：2026-07-07

数据来源根目录：

```text
C:\PC2\Codex\AzPr
```

当前结论：本地 AzPr 工作区已经足够支撑一版真实蓝色星原数据导入，但还不足以直接实现 Endaxis 级别的精确排轴模拟。已有数据覆盖角色、技能文本/倍率、元素、奇波、装备、灵子、敌人和图标资源；主要缺口是技能动作时长、每段命中帧、取消窗口、真实前后摇等运行时/动作帧数据。

### 当前项目内置数据状态

`public/gamedata/gamedata.json` 仍是原型数据：

- 角色：9 个，其中混有云堇、钟离、甘雨、雷电将军、温迪、可莉等非蓝色星原占位；只有“末音”能和本地 AzPr 可用角色直接对上。
- 奇波：1 个示例奇波。
- 敌人：5 个示例敌人。
- 元素：6 个，缺少本地源数据中的木、冰、光、暗、无，以及官方颜色/克制关系。
- 装备、灵子：项目 UI 有相关雏形，但当前 `gamedata.json` 没有真实数据入口。

### 本地 AzPr 可用数据

| 数据域             | 可用情况                                                                                          | 主要来源                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 角色基础资料       | 有；`hero.json` 有 23 行，其中 20 个可用角色，含女/男星临者和诺诺，另有 3 个不可用测试承载        | `Assets/ResourcesAssets/Config/NewTable/hero.json`、`Assets/ResourcesLang/chs/Table/lang_hero.json`  |
| 角色整理模块       | 有；`local-all` 中有 20 个角色模块 JSON，含基础资料、图标、职业/元素解析、`skillSystem`、语音等   | `BWiki/data/hero-modules/local-all`                                                                  |
| BWiki 角色表单     | 有；19 个表单，星临者合并为一个表单                                                               | `BWiki/data/local-role-forms`                                                                        |
| 技能文本与倍率     | 有；技能名、图标、描述模板、等级倍率、显示 CD/SP 可取                                             | `skill.json`、`skill_level.json`、`lang_skill.json`、`lang_skill_level.json`、角色模块 `skillSystem` |
| 元素系统           | 有；10 个元素，含颜色、图标、克制关系                                                             | `BWiki/data/local-element-system/element-system.local.json`                                          |
| 奇波               | 有；122 个主体，含元素、特性、技能描述和技能图标                                                  | `BWiki/data/local-kibo-forms/all.local-kibo-forms.json`                                              |
| 装备               | 有；137 个开放装备，43 个未开放条目；覆盖武器、上装、下装、耳环、戒指                             | `BWiki/data/local-accessory-forms/all.local-accessory-forms.json`                                    |
| 灵子               | 有；62 个整理表，含基础属性、技能描述、满星描述、相关角色                                         | `BWiki/data/local-soulessence-forms/all.local-soulessence-forms.json`                                |
| 敌人               | 部分有；`enemy.json` 有 208 个可用敌人，含名称、元素、技能列表、单位/属性 ID                      | `enemy.json`、`lang_enemy.json`、`unit_property.json`、`template_value.json`                         |
| 属性枚举与基础属性 | 有，但需要写映射器；属性 ID 可通过 `battle_info.json` 解释，具体值在 `template_value.json` 等表中 | `battle_info.json`、`template_value.json`、`template_hero.json`、`template_herolevel.json`           |
| 图片资源           | 有相当一部分；BWiki 知识库媒体目录已发现技能、元素、奇波、装备图标样例，共约 3060 个图片文件      | `BWiki/knowledge/media/images`                                                                       |

### 仍缺或需要二次处理的数据

- 精确排轴帧数据缺失：未在 `C:\PC2\Codex\AzPr` 当前表导出中找到 `Config/Battle/Skill/Hero/*.asset`、`SkillPreload` 等技能资源文件实体；角色表只保留了 `skillBytesPath` 字符串。
- `damageTicks.offset` 不能直接从现有表可靠生成：可以从技能描述解析多段倍率，但不能知道真实命中帧。
- `animationTime`、动作前摇/后摇、取消窗口、可切人窗口缺失。
- 敌人属性需要映射器：208 个敌人可用，但有 9 个敌人的 `propertyId` 暂未在 `unit_property.json` 对上；抗性、弱点、削韧/虚弱窗口需要从属性表和机制表进一步验证。
- 当前装备/奇波/灵子描述多为文本化效果，进入模拟运行时前需要结构化解析或人工规则。

### 数据接入建议

第一步不要手填 `gamedata.json`，应先做生成器：

```text
C:\PC2\Codex\AzPr\BWiki\data\hero-modules\local-all
C:\PC2\Codex\AzPr\BWiki\data\local-kibo-forms
C:\PC2\Codex\AzPr\BWiki\data\local-accessory-forms
C:\PC2\Codex\AzPr\BWiki\data\local-soulessence-forms
C:\PC2\Codex\AzPr\BWiki\data\local-element-system
```

生成到 `promilia-axis-tool` 的新版数据层时，建议给技能加上明确标记：

```json
{
  "needsTimingData": true,
  "timingSource": "missing-skill-asset-or-runtime-capture"
}
```

这样可以先让角色、技能、奇波、装备、元素和敌人进入真实数据状态，同时避免把描述解析出的倍率误认为精确排轴帧数据。

## 8. 当前已知问题清单

| 优先级 | 问题                                             | 影响                                       | 建议处理                                 |
| ------ | ------------------------------------------------ | ------------------------------------------ | ---------------------------------------- |
| P0     | `actions` 与 `skillBlocks` 并存                  | 统计、验证、显示可能不一致                 | 建立统一 adapter 或迁移到 `actions`      |
| P0     | 当前 `gamedata.json` 仍是原型/占位数据           | 角色、敌人、奇波、装备无法支撑真实排轴     | 建立本地 AzPr 数据生成器                 |
| P0     | 旧实现质量不足以作为最终架构地基                 | 继续修补会放大模型分叉和 UI/逻辑耦合       | 新架构优先，旧实现仅作功能迁移参考       |
| P0     | 精确技能帧数据缺失                               | 无法直接实现真实命中帧、动作时长、取消窗口 | 另找技能 asset、运行捕获或建立人工标注层 |
| P1     | Boss 事件 store action 缺失                      | 相关 UI 操作会报错                         | 补齐 store 方法                          |
| P1     | `ResourceMonitor.vue` 错把角色 ID 数组当对象数组 | 资源图显示不可靠                           | 从 gamedata 按 ID 解析                   |
| P1     | 数据层仍集中在单个 JSON                          | 维护复杂、难以测试                         | 引入数据访问层                           |
| P2     | Markdown 报告导出未完成                          | 可读文本报告仍缺失                         | 后续发布增强按需补全                     |
| P2     | 组件和工具函数存在重复计算逻辑                   | 后续机制扩展风险高                         | 拆 runtime 后收敛                        |

## 9. 阶段进度记录

本节从 2026-07-10 起改为高层阶段总结，不再记录每个小按钮、小标签、小测试或内部抽象阶段。详细字段结构变化继续放在 `DATA_STRUCTURE_CHANGES.md`；长期协作规则继续放在 `AGENTS.md`。

### 当前高层状态：Workbench 主流程 demo 可试用

截至 2026-07-10，Workbench 已具备一条可演示、可测试的主流程闭环：

- 排轴动作编辑：动作列表、动作库、时间轴、属性面板和 60fps 帧输入可编辑当前动作。
- 运行模拟：当前动作轴可编译为 runtime outputs，并输出 sim log、state curves、resource curves 和 summary。
- 结果复核：资源曲线、日志、三值详情、贡献拆分和动作结果来源行可以互相定位。
- 回改刷新：从结果点回到动作编辑后，修改帧/时间/动作内容可生成刷新结果，并返回新结果定位。
- 连续排轴：支持插入后续动作、复制/删除动作、批次复制/位移/删除、撤销/重做、键盘快捷操作、窄屏主流程守门。
- 数据/机制边界：已建立 `Action -> Hit -> ThreeValueDelta` 生成层、运行时层和 Workbench 消费层的标准入口；经完整前后值校验的真实削韧/角色能量采样可以进入 runtime，候选字段和未验证样本仍不参与结果。

P0 验证结论：当前状态可以作为“Workbench 主流程 demo”给用户试用，但仍不是完整 Endaxis 对标版本。主要缺口在项目导入/导出/分享闭环、角色/敌人/装备配置闭环，以及后续 AzPr 真实机制 adapter。

### P0 收口验证（2026-07-10）

已完成验证：

- `npm run test -- --run`：通过，39 个测试文件、289 条测试。
- `npm run build`：通过；仅保留 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，23 条 `@workbench-main-flow` 浏览器主流程回归。

当前已知 P0 备注：

- `PROJECT_MANUAL.md` 已从小阶段流水改为高层摘要；后续阶段只记录能力块、验证结果和下一步。
- 不再继续以“补一个 Workbench 小按钮/小状态/小提示”为阶段目标。
- 下一个产品能力块优先进入 P1：项目级 JSON 导入/导出闭环。

### P1-A JSON 导入/导出闭环（2026-07-10）

已完成能力：

- Workbench 可以把当前排轴项目导出为版本化 JSON 文件，文件类型为 `workbench-project`。
- 导出的 JSON 复用版本化 Workbench 草稿主体结构，包含选择、敌人配置、动作轴、当前选中动作和批次/动作字段。
- Workbench 可以从 JSON 文件导入项目，恢复选择、敌人配置、动作轴和当前选中动作，并写回当前草稿。
- 导入后可以重新运行模拟，恢复曲线、日志、三值详情和 runtime summary。

已完成验证：

- `npm run test -- src/__tests__/domain/workbenchDraftStorage.test.js`：通过，4 条测试。
- `npm run test:e2e:workbench-flow -- --grep "exports and imports"`：通过，真实浏览器导出/导入闭环。

### P1-B 项目分享链接闭环（2026-07-10）

已完成能力：

- Workbench 可以把当前项目生成 URL 分享链接，链接内携带同一份 `workbench-project` 快照。
- 打开分享链接会恢复选择、敌人配置、动作轴和当前选中动作，并写回当前草稿。
- 从分享链接恢复后可以继续进入运行模拟，查看曲线、日志、三值详情和 runtime summary。

已完成验证：

- `npm run test -- src/__tests__/domain/workbenchDraftStorage.test.js`：通过，6 条测试，覆盖分享码 round-trip 和非法分享码拒绝。
- `npm run test:e2e:workbench-flow -- --grep "shares and imports"`：通过，真实浏览器生成分享链接、重置、从 URL 恢复项目并重新运行模拟。
- `npm run test -- --run`：通过，40 个测试文件、295 条测试。
- `npm run build`：通过；仅保留 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 `@workbench-main-flow` 浏览器主流程回归。

### P2-A 参战角色与培养配置闭环（2026-07-10）

已完成能力：

- 两名参战角色可以分别配置真实 AzPr 奇波、武器、上装、下装、耳环、戒指和魂灵；角色、敌人和当前数值面板继续作为模拟输入。
- 培养配置进入 `actors[].loadout`、`project.loadouts`、草稿、JSON 项目和分享链接，并随保存、导入、重置、撤销/重做恢复。
- Workbench 明确区分“模拟生效”与“项目记录（待接公式）”；本阶段不改变 HP、韧性、自身能量公式和结果。
- Workbench 草稿升级为 v2，并兼容迁移 v1 本地草稿、项目文件和分享快照。

已完成验证：

- `npm run test -- --run`：通过，41 个测试文件、299 条测试，覆盖真实培养项投影、槽位校验、v1 迁移和保存恢复。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条浏览器主流程；其中 JSON 项目路径覆盖培养配置导出、重置、导入恢复和重新运行模拟。

### P2-B 敌人真实韧性基线闭环（2026-07-10）

已完成能力：

- Workbench 敌人数据源切到完整生成表；默认从 `WEAKNESS_POINT_MAX` 读取蓝色星原敌人韧性上限。
- 用户可以配置韧性倍率与初始韧性百分比；配置进入项目、草稿、JSON 和分享快照，并实际决定运行时韧性曲线的初始值、上限和剩余值。
- 草稿升级为 v3，继续迁移 v1/v2；缺少 `WEAKNESS_POINT_MAX` 的敌人保持“韧性基线缺失”，不会伪造默认数值。
- 本阶段只确认敌人韧性状态基线，不改变当前削韧 delta 公式及其证据边界。

已完成验证：

- 领域、编译器、运行时、草稿和 Workbench 针对性测试通过，覆盖真实表值、倍率/初始比例、剩余韧性、v1/v2 迁移和保存恢复。
- JSON 浏览器主流程通过，覆盖切换敌人、修改韧性配置、导出、重置、导入恢复和重新运行模拟。
- `npm run test -- --run`：通过，41 个测试文件、304 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### P2-C 敌人元素伤害减免配置闭环（2026-07-10）

已完成能力：

- Workbench 把完整敌人表的无、火、风、地、木、冰、水、雷、光、暗 10 项 `*_DEFENSE` 映射为项目配置；198 个敌人具有完整字段，另外 10 个敌人保持表值缺失。
- 敌人面板同时显示实际表值与项目覆盖值；覆盖值进入项目模型、草稿、JSON 项目和分享链接，并可在重置后通过导入恢复。
- 编译后的敌人数据保留 `baseValue`、`overrideValue`、`effectiveValue` 和来源状态，供后续 P3 机制 adapter 消费。
- 草稿升级为 v4 并迁移 v1/v2/v3；当前导出的实际表值全部为 `0`，本阶段不推断额外抗性，也不让覆盖值参与现有伤害公式。

已完成验证：

- `npm run test -- --run`：通过，41 个测试文件、308 条测试，覆盖字段/值校验、表值与覆盖值编译、v3 到 v4 迁移和 Workbench 保存。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程；JSON 项目路径覆盖抗性覆盖值的导出、重置和导入恢复。

### P2-D 项目队伍槽位闭环（2026-07-10）

已完成能力：

- Workbench 建立两个稳定的项目队伍槽位 `team-slot-1` / `team-slot-2`，可从 20 名真实 AzPr 角色中选择参战角色；旧“主角色/副角色”只保留为兼容镜像。
- 角色替换会重建对应 actor、清理不适用于新角色的培养配置，并把技能、资源和切换动作重绑定到该槽位的新角色；选择另一槽位已有角色时会交换两个槽位。
- 项目模型输出 `project.team.slots`，编译场景输出带 `actorId` / `actorName` 的 `scenario.team.slots`，队伍不再只存在于 UI selection。
- 草稿升级为 v5；队伍槽位、角色配置和动作归属随草稿、JSON、分享链接、撤销/重做和重置流程保持一致，并兼容迁移 v1-v4。

已完成验证：

- `npm run test -- --run`：通过，41 个测试文件、312 条测试，覆盖槽位规范化、项目/场景投影、动作归属、v4 到 v5 迁移和分享 round-trip。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程；JSON 项目路径覆盖替换队员、导出、重置、导入恢复和继续模拟。

### P3-A 标准 Hit 机制上下文合同（2026-07-10）

已完成能力：

- 每个标准 `ThreeValueDelta` 都通过统一 `AzPrThreeValueMechanismContext` 接收来源角色、目标敌人、队伍归属、命中时点和时序来源，不再要求 calculator 回读 UI 或证据临时结构。
- 来源角色上下文包含实际数值面板与独立 SP 所有权；目标敌人上下文包含物理/魔法防御、10 项元素减免配置和真实韧性基线。
- 同一份机制上下文沿 `generation -> calculator adapter -> runtime input -> runtime projection` 传递；标准合同升级为 v2，并校验 delta 与 calculator 消费的是同一上下文对象。
- 本阶段没有改动 HP、韧性或自身能量 delta 的计算公式与结果；未确认公式继续标记为可替换预览。

已完成验证：

- P3-A 定向测试：通过，6 个测试文件、32 条测试，覆盖完整/缺失上下文、合同校验、所有权和 runtime 传递。
- `npm run test -- --run`：通过，41 个测试文件、312 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### P3-B 运行时三值状态快照（2026-07-10）

已完成能力：

- runtime 按标准 delta 顺序推进敌人 HP、敌人韧性和所属角色 SP；每条实际应用 delta 都输出同一合同下的 `before -> delta -> after` 状态快照。
- 两名队伍角色的 SP 状态分别初始化和累计，能量所有权优先使用 P3-A 的机制上下文；敌人 HP/韧性继续使用项目场景中的真实 baseline。
- `stateCurves.snapshots` 成为共享运行时事实，sim log、敌人曲线点和角色资源曲线点引用同一快照对象，summary 同步输出快照数量与 baseline 状态。
- 已确认 baseline 输出绝对前后值；尚未确认的角色初始 SP 保持 `null` 和 pending，同时继续记录累计 delta，不伪造初始能量，也不改变现有三值计算结果。

已完成验证：

- `npm run test -- --run`：通过，41 个测试文件、313 条测试，覆盖逐 delta 状态推进、多角色独立 SP、pending baseline 和日志/曲线共享引用。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### P3-C 运行时 calculator invocation 边界（2026-07-10）

已完成能力：

- 每条 generation applied delta 在改变运行时状态前都会建立 `ThreeValueRuntimeCalculatorInvocation`，统一输入 generation delta、P3-A 机制上下文、P3-B `stateSnapshot.before` 和原 calculator result。
- 默认 runtime adapter 原样透传 generation calculator 的三值结果；runtime 使用独立 `runtimeAppliedDeltas` 推进状态，不回写或污染 generation 合同。
- 可按 HP、韧性、自身能量 track 注入状态感知 adapter；替换后的结果会统一进入状态快照、日志、曲线和 summary。
- adapter 抛错或返回非法数值时自动回退到 generation delta，并在 invocation 与 summary 中记录 fallback；默认项目数值结果保持不变。

已完成验证：

- `npm run test -- --run`：通过，42 个测试文件、317 条测试，覆盖默认透传、状态感知替换、非法输出回退和异常回退。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### P3-D 角色独立初始 SP 配置闭环（2026-07-10）

已完成能力：

- Workbench 每个队伍角色都可以独立配置初始 SP；未配置时继续保持 pending，不推断蓝色星原默认值。
- `actorConfigs[].initialSp` 进入 project actor、compiled scenario、P3-A 机制上下文和 P3-B runtime baseline；配置后运行时可输出角色 SP 的绝对初始值与最终值。
- 初始 SP 按角色实际 `MAXSP` 规范化和校验；手写项目中的负值、非有限值或越界值会被 project schema 拒绝。
- 草稿升级为 v6；初始 SP 随草稿、JSON 项目、分享链接、撤销/重做、重置和导入恢复，并兼容迁移 v1-v5。

已完成验证：

- `npm run test -- --run`：通过，42 个测试文件、320 条测试，覆盖规范化、schema 校验、project/scenario/runtime 投影、v5 迁移、分享和 Workbench 历史。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程；JSON 项目路径覆盖初始 SP 编辑、导出、重置、导入恢复和继续模拟。

### UI-A 三值状态详情可见闭环（2026-07-10）

已完成能力：

- 用户从资源曲线或运行日志选择结果点后，可以在同一详情中查看敌人 HP、敌人韧性和所属角色自身能量的“变更前 / 变化 / 变更后”。
- 三值详情直接消费 P3-B 的标准 `stateSnapshot`；HP/韧性的变化按状态减少方向显示，角色能量保留自身正负方向，未确认 baseline 继续显示“待确认”。
- 曲线、日志和详情继续绑定同一状态点；用户可以从详情定位原动作，修改后返回刷新结果，并查看新结果点对应的三值状态。
- 本阶段没有新增公式或修改运行时数值，只补齐标准 runtime 输出到 Workbench 复盘界面的可见闭环。

已完成验证：

- 详情模型与面板定向测试通过，覆盖三值快照投影、所属角色、状态方向和 pending baseline。
- `npm run test -- --run`：通过，42 个测试文件、321 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程；主流程测试覆盖曲线选择、日志选择、三值前后状态、返回动作修改和刷新结果复盘。

### P3-E 运行时命中事务（2026-07-10）

已完成能力：

- runtime 按 `actionId + hitKey + frameIndex + timeMs` 把同一命中的 HP、韧性和自身能量 delta 汇成稳定的 `AzPrThreeValueRuntimeHitTransaction`。
- 每个事务统一输出命中级 `before -> delta -> stateChange -> after`、来源 delta、状态快照、calculator invocation、来源角色、能量所有者和目标敌人。
- sim log、敌人状态曲线点和角色资源曲线点引用同一命中事务；逐 delta 日志、曲线和 P3-B 快照继续保留。
- runtime output contract 升级为 v2，标准输出从 4 类扩展为 5 类；consumer 仍兼容没有 `hitTransactions` 的旧四输出合同。
- 非连续 delta、快照缺失、多能量所有者或多目标会进入 transaction validation，不会被静默包装成可信命中结果。
- 本阶段没有改动 generation delta、calculator 或默认三值结果。

已完成验证：

- 命中事务专门测试覆盖三轨合并、首尾状态、所有权、共享引用、JSON 序列化和非连续输入校验。
- `npm run test -- --run`：通过，43 个测试文件、323 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### UI-B Workbench 命中级复盘（2026-07-10）

已完成能力：

- Workbench 模拟日志默认以 P3-E `hitTransaction` 为复盘单位；同一命中的 HP、韧性和所属角色能量变化合并为一条紧凑记录。
- “命中 / 明细”分段模式允许用户在命中级复盘和逐 delta 诊断之间切换；角色、动作和三值筛选在两种模式下继续可用。
- 选择事务内任意曲线点都会定位同一命中记录和事务级详情；详情一次显示三值的变更前、实际变化和变更后。
- 从命中日志或详情定位动作、修改并返回刷新结果时，事务 ID、日志行、曲线点和三值详情同步更新。
- 命中日志显示状态实际变化，原始 HP/削韧/能量应用值继续保留在贡献明细；transaction review status 与原 delta calculator status 分开保存。
- 本阶段没有新增公式、改变 calculator 或修改 runtime 数值。

已完成验证：

- 命中复盘模型、EventLog、事务详情和详情面板测试覆盖三轨合并、事务内任意状态点选择、命中/明细切换和逐 delta 兼容。
- `npm run test -- --run`：通过，44 个测试文件、327 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程；主流程覆盖命中模式、明细模式、曲线/日志/事务详情同步以及回改刷新。

### 下一阶段优先级

P1：核心导入/导出与分享闭环已完成。

- JSON 导入/导出、URL 分享链接和带项目元数据的 PNG 导出/反导入均已完成。
- 旧 `.promilia` 兼容和 Markdown 报告仍可作为后续发布增强，不阻塞真实机制 adapter。

P2：项目级角色、培养项和敌人配置闭环已完成。

- 当前队伍槽位、两名参战角色、培养配置、敌人选择、真实韧性基线和元素伤害减免配置均已进入项目闭环。
- 培养项对三值公式的真实作用放在 P3 adapter 中处理，不在 P2 猜测数值效果。

P3：运行时层真实机制适配。

- P3-A 已完成：标准 Hit 已接入统一来源、目标、所有权与时序上下文，calculator adapter 和 runtime 使用同一合同。
- P3-B 已完成：运行时按 delta 顺序输出三值变更前后状态，日志、曲线和 summary 已共享同一快照合同。
- P3-C 已完成：runtime calculator 已具备状态感知调用合同、默认透传、可替换 adapter 与安全回退，现有结果保持不变。
- P3-D 已完成：每名角色的初始 SP 已进入项目、持久化和 runtime 绝对状态闭环，未配置状态仍保持 pending。
- P3-E 已完成：runtime 已建立命中级三值事务，逐 delta 输出与命中级输出可以并存并共享状态事实。
- UI-A 已完成：曲线点、日志和三值详情已共享 runtime snapshot，用户可以复盘三值前后状态并返回动作修改。
- UI-B 已完成：Workbench 默认按命中复盘完整三值，并保留逐 delta 明细模式和原 calculator 诊断。
- calculator 保持可替换；不追测试期最终倍率和平衡。
- 优先跑通 HP、韧性、自身能量的来源、时序和作用对象。

P4：状态效果运行时框架。

- P4-A 已完成：动作可以通过标准 effect command 生成施加、刷新、叠层、移除和到期事件，runtime 已输出角色/敌人 active effect 时间线和 summary。
- P4-B 已完成：Workbench 可以为动作配置追踪型效果，草稿、撤销/重做、JSON 和分享链接可以恢复 effect command，运行结果可以按事件或三值状态点复盘 active effects。
- P4-B 只编辑和复盘 effect contract；效果仍不修改三值 calculator，不推断未确认的蓝色星原 Buff、异常或数值。
- 后续确认的增伤、减防、资源修正和异常机制通过可替换 effect adapter 接入，不让 UI 或证据层直接改写 runtime 状态。

P5：排轴规则与运行诊断闭环。

- P5-A 已完成：模拟层输出统一排轴规则合同，覆盖同角色轨动作占用、`skillsub_logic.coolDown` 冷却冲突和 SP 前置条件单位缺口。
- Workbench 可以从结构化诊断定位来源动作，对有确定最早时间的冲突直接应用建议时间，修正后重新运行并继续曲线/日志/详情复盘。
- P5-B 已完成：逐动作 readiness、充能快照和合法施放冷却窗口已经成为标准合同；动作库、时间轴和运行详情共享同一可执行事实。
- P5-C 已完成：确定阻塞动作会从动作事件、效果命令、ActionResult、Generation 和 Runtime 中统一排除；待确认动作仍进入执行计划。

P6：项目交换与发布能力。

- P6-A 已完成：Workbench 可以导出包含真实时间轴快照和标准项目载荷的 PNG，并从同一文件恢复完整项目。

P7：蓝原真实机制适配。

- P7-A 已完成：标准生成层会把验证通过的 RecoverSP 与削韧 runtime sample 晋级为已应用 delta，并按真实采样帧进入角色资源曲线、敌人韧性曲线、sim log 和 summary。
- 仅有 `recoverSP / weakBreakDamageRate` 静态候选、归属缺失或前后值不一致的样本仍保持未应用；默认项目三值结果没有变化。
- P7-B 已完成：Workbench 统一导入入口可以识别实测 capture JSON，完成动作/角色/敌人绑定、项目持久化和运行结果刷新；JSON、分享链接与 PNG 都保留采样。
- P7-C 采集工具链已就绪：TC IL2CPP 静态证据可以生成来源锁定的 hook manifest；显式 Frida host/agent 可以在人工确认后按 PID 采集 JSONL，再由 production audit 和 Workbench 消费。
- P7-C 尚未完成真实数据验收：本机当前没有运行中的游戏进程或非 fixture 战斗 capture；仓库不会自动启动客户端、不会在缺少确认标志时附加，也不提供反作弊绕过。
- 下一阶段继续 P7-C：在明确授权的受控客户端会话中产出第一份真实 JSONL，并通过生产来源审计、P7-A adapter、曲线和日志全链路验收。

### P4-A 标准状态效果运行时合同（2026-07-10）

已完成能力：

- 任意项目动作可以携带可选 `effectCommands[]`，统一描述效果 ID、施加/刷新/移除操作、角色或敌人目标、动作内偏移、持续时间、叠层模式和上限。
- 编译器解析效果来源动作、来源角色、目标实体和绝对时间；runtime 生成 `EFFECT_APPLIED / EFFECT_REFRESHED / EFFECT_REMOVED / EFFECT_EXPIRED` 标准事件。
- runtime 会按时间推进 active effects，处理叠层上限、刷新续时、同帧到期优先级、显式移除和场景结束时仍存续的永久效果。
- `effectTimeline` 成为第六类标准 runtime output，并进入 eventLog、consumer、summary 和 output consistency；v1 四输出和 v2 五输出继续兼容。
- 效果 command、event 和 active state 都固定 `appliedToCalculators = false`；项目校验拒绝绕过隔离边界直接修改 calculator。
- 空 `effectCommands` 不改变旧 project action 结构；现有三值结果保持不变。

已完成验证：

- P4-A 专门测试覆盖施加、叠层、刷新、移除、自动到期、角色/敌人所有权、effect-only 项目和 calculator 隔离拒绝。
- `npm run test -- --run`：通过，45 个测试文件、330 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，25 条 Workbench 浏览器主流程。

### P4-B 效果配置与复盘闭环（2026-07-10）

已完成能力：

- Workbench 动作属性区可以新增、删除和编辑追踪型效果，覆盖效果键、名称、施加/刷新/移除、角色/敌人目标、帧偏移、持续帧和叠层规则。
- 动作草稿保留 `effectCommands[]`，并进入撤销/重做、本地草稿、JSON 项目和分享链接闭环；草稿 schema 升级为 v7，v1-v6 继续兼容导入。
- 项目生成会把 Workbench 目标解析为当前角色或敌人实例；队伍或敌人变化后不会把失效实例 ID 带入标准项目。
- 运行结果新增状态效果复盘区，展示效果事件时间线，并可按效果事件或当前三值状态点重放当时的 active effects、层数和到期时间。
- 效果事件可以定位来源动作，修改后 runtime 会随现有响应式模拟链刷新；全部效果继续固定 `appliedToCalculators = false`。

已完成验证：

- 单元测试覆盖 Workbench 项目投影、草稿/JSON/分享恢复、按时点重放 active effects 和可见配置/复盘组件。
- `npm run test -- --run`：通过，46 个测试文件、334 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，26 条 Workbench 浏览器主流程；新增路径覆盖配置效果、运行复盘、分享重载和配置恢复。

### P5-A 统一排轴规则诊断（2026-07-10）

已完成能力：

- 新增标准 `AzPrActionRuleDiagnostics` 合同；每条诊断统一包含规则代码、严重级别、状态、来源动作、阻塞动作、时间范围、来源字段和可选建议起始时间。
- 同角色轨的技能/切人动作发生占用重叠时标记为确定错误；注释、资源标记等非占用事件不会误判为动作冲突。
- 同角色同技能按 `skillsub_logic.coolDown / cooldownCount` 建立充能队列；可用次数耗尽后再次使用才标记为确定错误，非法施放不会重新开始冷却窗口。
- `skillsub_logic.spCost > 0` 当时只作为未决前置条件进入合同；M6-R2 后续已由客户端路径确认其单位为绝对 SP 点，原始 `100` 表示需要并扣除 `100/100`。
- Workbench 新增排轴规则面板，可定位问题动作并把确定冲突移动到建议帧；动作属性和运行结果随现有响应式模拟链刷新。
- 动作库和 `COOLDOWN_START` 事件统一显示/使用逻辑层冷却；规则诊断固定 `appliedToSimulationResults = false`，不修改三值 calculator 或既有伤害结果。

已完成验证：

- 单元测试覆盖重叠、冷却、非法施放不重置冷却、SP 单位缺口、标准模拟结果和 Workbench 定位/修正交互。
- `npm run test -- --run`：通过，48 个测试文件、340 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，27 条 Workbench 浏览器主流程；新增路径覆盖连续排入星鸣技、发现冷却错误、定位动作、应用最早可用帧并进入运行复盘。

### P5-B 动作可执行状态与冷却窗口时间线（2026-07-10）

已完成能力：

- 新增标准 `AzPrActionReadinessTimeline`，逐动作输出 `ready / blocked / ready-with-unresolved-conditions`、可执行性、关联规则和冷却充能快照。
- 同角色同技能的每次合法施放会占用一个明确 charge slot 并生成冷却窗口；被冷却规则阻塞的施放不会占用次数或生成新窗口。
- 动作库和时间轴共享 readiness 状态；时间轴直接绘制每次合法施放的冷却区间，并区分确定阻塞和条件待确认动作。
- 运行详情显示所选动作执行前后的可用次数和下一恢复帧；规则修正后，动作状态、冷却窗口和运行复盘随现有模拟链同步刷新。
- 本阶段只建立规则时间线和可见复盘，固定 `appliedToSimulationResults = false`；没有修改 generation delta、calculator 或现有三值结果。

已完成验证：

- 单元测试覆盖逐动作状态、双充能技能、非法施放不生成窗口、时间轴冷却区间、运行详情和 Workbench 修正前后同步。
- `npm run test -- --run`：通过，48 个测试文件、342 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，27 条 Workbench 浏览器主流程；冷却规则路径新增验证动作库、时间轴、修正后窗口和运行详情使用同一 readiness 事实。

### P5-C 规则驱动执行计划（2026-07-10）

已完成能力：

- 新增标准 `AzPrActionExecutionPlan`，把每个动作编译为正常执行、带待确认条件执行或因确定规则违反而跳过，并保留诊断、顺序和跳过原因。
- 模拟引擎只为计划允许的动作生成 `ACTION_START`、资源、冷却、伤害和效果事件；跳过动作生成结构化 `ACTION_SKIPPED` 记录。
- ActionResult、候选曲线输入、`Action -> Hit -> ThreeValueDelta` 生成层、calculator runtime、状态曲线和资源曲线统一消费执行计划，不再由各层重复判断规则。
- 被阻塞动作携带的 effect command 也会被隔离，并在 effect input summary 中记录；不会留下独立 Buff/异常事件。
- Workbench 在存在阻塞时显示“已执行/总动作”，动作结果区只包含实际进入模拟的动作；修正规则后结果、曲线、日志和导航恢复。
- SP 单位等 unresolved 条件继续允许执行；本阶段没有新增公式或修改单个动作的三值计算结果，只改变非法动作是否进入模拟。

已完成验证：

- 集成测试覆盖执行计划状态、待确认动作继续执行、非法双充能施放从事件/效果/Generation/Runtime 全链路隔离和 output consistency。
- `npm run test -- --run`：通过，49 个测试文件、344 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，27 条 Workbench 浏览器主流程；冷却规则路径验证 `3/4` 动作实际执行、无非法动作结果、修正后恢复 `4` 个结果，并复验既有多动作和批次编辑流程。

### P6-A PNG 项目快照与元数据回导（2026-07-10）

已完成能力：

- Workbench 新增“导出 PNG”，使用与 Endaxis 相同的 `snapdom` 路线渲染独立 1600px 时间轴快照，包含项目标题、执行动作数、敌人、日期、角色轨、动作、三值曲线和图例。
- PNG 使用标准 `tEXt` chunk 写入 `PromiliaAxisToolData`；元数据封装继续承载现有 Workbench 项目分享载荷，因此角色、队伍、培养配置、敌人、动作、效果和选中状态只维护一套项目格式。
- PNG 读取会检查签名、chunk 边界、IEND 和 CRC；缺失、类型错误、载荷损坏或 CRC 损坏的文件不会被部分导入。
- “导入项目”统一接受 JSON 和 PNG；即使文件名或 MIME 丢失，也会通过 PNG 文件头识别。成功回导继续走现有项目规范化、草稿保存和 transient state 清理入口。
- JSON、URL 分享和 PNG 三条交换路径可以互相独立使用；Workbench draft schema 仍为 v7，没有为图片另建项目状态。

已完成验证：

- 单元测试覆盖 PNG `tEXt` 写入/读取、CRC 拒绝、元数据封装、完整项目 round-trip、文件名和无效载荷。
- `npm run test -- --run`：通过，50 个测试文件、348 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，28 条 Workbench 浏览器主流程；新增路径验证 1600×600 以上非空 PNG、元数据关键字、下载文件反导入、配置/动作恢复和运行复盘。
- 临时导出图已完成视觉检查：标题、摘要、双角色轨、动作块、曲线点和图例均正常，无空白画布、裁切或面板重叠。

### P7-A 蓝原真实削韧/充能机制 adapter（2026-07-10）

已完成能力：

- 新增统一 `ValidatedRuntimeSample -> ThreeValueDelta` adapter；只有身份、来源、时间和最终状态变化都完整的 runtime sample 才能晋级为已应用结果。
- RecoverSP 复用既有离线验证链，要求 `baseDelta / delta / petDelta / interval / final-sp-curve` 全部通过，并再次核对角色实体、`AttackRecoverySp` tag 和 `spAfter - spBefore = spDeltaApplied`。
- 削韧采样使用独立 `toughness-damage-applied` 合同，要求动作、角色、敌人实例、DamageElement 或 PathID、真实帧以及 `toughnessBefore - toughnessAfter = toughnessDeltaApplied` 完整一致。
- 验证通过的采样进入 Generation applied layer，并保留原始帧、元素、capture session、calculator 和状态前后值；runtime 自动生成敌人韧性曲线、每角色能量曲线、状态快照、日志和汇总。
- 已晋级事件不会在 Generation sampled layer 重复计数；验证失败的削韧事件仍保留为可替换诊断点。静态 `weakBreakDamageRate / recoverSP` 候选不自动晋级，也没有新增猜测公式。
- 本阶段只打通 runtime 消费能力；真实 capture 目前仍需由项目 metadata 或测试 fixture 提供，Workbench 独立采样文件入口留给 P7-B。

已完成验证：

- 集成测试覆盖 RecoverSP 完整验证后进入角色资源曲线、削韧完整采样进入敌人韧性曲线、错误前后值拒绝应用，以及默认项目结果不变。
- `npm run test -- --run`：通过，50 个测试文件、350 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，28 条 Workbench 浏览器主流程。

下一阶段目标：P7-B 实测采样文件导入闭环。Workbench 应能直接导入标准 capture JSON，完成动作、角色和敌人映射，保存到项目交换格式，并在导入后立即看到经 P7-A adapter 验证后的曲线与日志；不扩展真实倍率推断或候选文案。

### P7-B 实测采样文件导入闭环（2026-07-10）

已完成能力：

- 现有“导入项目”文件入口会依次识别 PNG 项目、Workbench JSON 项目和 runtime capture JSON，没有增加新的顶栏按钮或平行状态系统。
- 新增标准 `runtime-sample-captures` 文件 envelope，同时兼容单 capture、capture 数组和 `runtimeSampleCaptures[]` 包装；缺少 session、事件或 `eventType` 时整份文件拒绝，不做部分导入。
- capture 按整体绑定到当前 Workbench 动作；当前项目中已有的 action ID 可直接使用，单个外部 action ID 会映射到所选动作。多个未知 action ID、跨多个 Workbench 动作或技能 ID 不匹配时拒绝绑定。
- 绑定后的每个事件保留原始 action/actor/target ID，并写入当前动作、角色和敌人实例 ID；重复导入相同 `captureSessionId` 时替换旧 session，不重复累计。
- Workbench draft schema 升级为 v8，新增 `runtimeSampleCaptures[]`。本地草稿、撤销/重做、JSON、分享链接和 PNG 元数据共享同一字段；v1-v7 项目继续导入并迁移为空采样状态。
- 导入成功后 simulation 响应式重建，P7-A adapter 立即更新资源曲线、状态快照、命中日志和 summary；实测 SP 小数在摘要、详情和日志中保留最多 6 位精度。
- 本阶段没有把 runtime sample 反推成通用公式，也没有放宽 P7-A 的验证门槛；测试 fixture 只证明文件与 UI 闭环。

已完成验证：

- 单元测试覆盖 capture 解析、严格拒绝、动作/实体绑定、技能冲突拒绝、session 替换、v8 项目持久化和 Workbench runtime 投影。
- `npm run test -- --run`：通过，51 个测试文件、357 条测试。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，29 条 Workbench 浏览器主流程；新增路径覆盖外部 capture 导入、`+0.3375 SP` 曲线/日志、JSON 导出、重置和回导恢复。

下一阶段目标：P7-C 真实 capture 产出链。接入实际 hook 或 AzPr Extractor 输出的 JSON/JSONL，保留客户端区域、build、session 和关联键，生成标准 envelope，并至少用一份非 fixture capture 验证导入、adapter、曲线和日志全链路；不继续补零散导入提示或测试期倍率。

### P7-C 受控真实采集工具链（工具链就绪，2026-07-10）

已完成能力：

- 新增来源可追溯的 hook manifest 生成器，从 TC `dump.cs` 流式提取 RecoverSP 修正属性读取、SP/韧性最终状态应用、SPSystem 和弱点/削韧入口的 9 个方法地址、27 个字段偏移，并同时固定 `dump.cs` 与 `GameAssembly.dll` SHA-256；客户端更新后必须重新生成。
- 定义 `capture-session + event` JSONL 会话格式；解析器可按 `captureSessionId` 归并多条事件，并继续复用 P7-B 的动作/角色/敌人绑定、项目持久化和 P7-A 三值 adapter。
- 新增 capture 规范化 CLI，输出标准 `runtime-sample-captures` envelope、输入文件大小/SHA-256 和 production audit。`--require-production` 会拒绝 fixture、synthetic、manual、元数据缺失、来源身份缺失或 RecoverSP 事件错序的输入。
- 新增显式受控 Frida host/agent：必须传入 PID、动作/角色/敌人绑定和 `--confirm-controlled-session`；安装 hook 前核对进程内 `GameAssembly.dll` 文件哈希，覆盖 BaseElement 来源身份、SPGETUP/SPGETUP_ATK、RecoverSPArgs、SP 前后值和韧性前后值。
- RecoverSP 顺序按真实调用调整为“修正属性读取 -> args 构造 -> OnTransmit -> SP 应用 -> 分享回传”；旧 fixture 同步迁移，三值结果不变。
- Workbench 现有“导入项目”入口新增 `.jsonl/.ndjson` 支持，没有增加平行按钮或状态系统；既有 JSON/PNG/分享项目行为不变。
- 采集说明固定受控边界：不自动启动游戏、不在缺少确认时附加进程、不关闭或绕过反作弊。当前 manifest 和 host 只证明采集端可执行，不代表真实战斗 capture 已取得。

已完成验证：

- `npm run data:generate-runtime-capture-manifest`：通过，提取 9 个方法、27 个字段；`dump.cs` SHA-256 为 `0ea1f95a5fe8beb0c4b6c5dc2434c72c3e2a38cf94701b240aac35bca6bd817a`，`GameAssembly.dll` SHA-256 为 `c60d13795629f0851b1399338f375eb378aef2098515d41841f30ccc3463c22b`。
- `npm run runtime-capture:self-test`：通过；host 显式附加到自行启动的 Python 测试进程，Frida agent 捕获 4 次 native `Sleep` 调用并写入 JSONL，且 self-test 文件被 production audit 拒绝。
- `npm run test -- --run`：通过，54 个测试文件、363 条测试；覆盖 manifest、JSONL 归并、生产来源拒绝、真实事件顺序、显式确认门、Frida transport 和规范化 CLI。
- `npm run build`：通过；仅保留既有 Sass `@import` 弃用警告和大 chunk 警告。
- `npm run test:e2e:workbench-flow`：通过，29 条 Workbench 浏览器主流程；capture 路径已改为 JSONL，并验证导入、三值曲线、项目 JSON 保存与回导。

当前未完成：仓库和 `C:\Codex\AzPr Extractor\captures` 均没有非 fixture 真实战斗 capture，当前也没有运行中的蓝色星原进程，因此没有对游戏安装 hook。P7-C 仍处于进行中，不能宣称已经确认新的通用公式或真实动作数值。

下一阶段目标：继续 P7-C 真实会话验收。在明确授权且人工控制的客户端采集环境中按 manifest 产出首份非 fixture JSONL，使其通过 `runtime-capture:normalize --require-production`，再验证 P7-A adapter、Workbench HP/韧性/角色能量曲线、sim log 和项目回导；不扩展碎片 UI 或猜测倍率。

### P6-B Workbench 本地预设轴库（2026-07-10）

本阶段属于 P1 导入导出/分享闭环。Workbench 现在可以把当前完整项目保存到版本化本地预设库，按名称、角色、敌人或标签搜索，按标签筛选，并完成加载副本、复制和删除。预设直接封装既有 v8 项目快照，角色/敌人/培养配置、动作、效果和 runtime capture 使用同一合同；加载继续走现有项目规范化、草稿持久化和运行时刷新入口。

旧 `/preset` 入口已改为打开 Workbench 真实预设库，旧演示页面不再位于主流程。v1-v7 可解析项目会迁移为当前 v8 快照并标记“已迁移”，未知结构保留元数据但禁用加载和复制；本阶段没有修改伤害、削韧、充能公式或三值结果。

已完成验证：`npm run test -- --run` 通过 56 个测试文件、368 条测试；`npm run build` 通过；`npm run test:e2e:workbench-flow` 通过 30 条主流程，覆盖入口、保存、搜索、标签筛选、复制、重置、回载、运行时一致性和删除。预设库另在 1440×960 与 390×844 视口完成可见性检查，没有发现遮挡或横向溢出。

下一阶段目标：阶段 7-A 旧原型退役与发布前验收。盘点并收束 Home、Editor、Preset 等旧演示入口，使真实 Workbench 成为统一用户主线；移除不再可达的假数据和无效交互，更新用户文档，并完成长轴、构建体积、性能和基础移动端试用检查。P7-C 首份真实战斗 capture 仍作为需要人工启动获准客户端后完成的并行验收项，不以等待采集阻塞产品收口。

### 阶段 7-A 生产入口统一与旧页面退役（2026-07-10）

Workbench 现在是唯一生产排轴入口。根路径和旧 `/editor` 路径统一重定向到 `/workbench`，旧 `/preset` 路径直接打开 Workbench 预设轴库，未知旧路由也安全回到 Workbench。旧 `Home.vue`、`Editor.vue`、`Preset.vue` 页面已删除，首页假预设、旧项目列表和旧编辑器不再进入生产构建；Workbench 顶栏同步移除无效“返回首页”入口。

旧页面删除后同步移除了无源码引用的 `vuedraggable` 依赖。README 与 ARCHITECTURE 已重写为当前数据、domain、simulation、Workbench 和项目交换主链；AGENTS 只新增“不得恢复平行旧编辑器”的长期边界。旧 store、editor/timeline 组件和工具函数仍按引用边界保留，没有在本阶段盲目删除。

已完成验证：`npm run test -- --run` 通过 56 个测试文件、368 条测试；`npm run build` 通过，转换模块由上一阶段的 2333 降为 1727，Home/Editor/Preset 独立 chunk 全部消失；`npm run test:e2e:workbench-flow` 通过 31 条主流程，新增验证根路径、旧编辑器、预设和未知旧路由都进入真实 Workbench，且无浏览器错误。

下一阶段目标：阶段 7-B 遗留引用审计与发布性能验收。建立生产入口引用清单，区分仍被 Handbook/DataEditor/测试使用的模块与真正孤儿代码，分批移除旧 store、editor/timeline 组件和工具函数；同时建立长轴模拟/渲染基准，量化 Workbench 大 chunk、长动作轴和窄屏交互的成本，再按证据做代码拆分或渲染优化。该阶段不新增碎片 UI，也不修改三值公式；P7-C 真实 capture 继续作为需人工客户端会话的并行验收项。

### 阶段 7-B 生产引用清理与长轴性能守门（2026-07-10）

新增可重复的生产 import 审计，从 `src/main.js` 和全部测试/E2E 入口解析 JS、TS、Vue SFC 的静态与字符串动态 import。清理前 110 个源码模块中有 19 个完全无引用、7 个意外仅测试可达旧模块；现已删除 26 个旧 editor/timeline 组件、project/history/setting store、旧计算/迁移工具和 Setting 页面，并删除 6 个只验证这些退役模块的测试文件。

清理后 `reports/production-import-audit.json` 固定为 84 个源码模块：80 个生产可达，4 个允许的领域/runtime fixture 或无 UI API，0 个意外 test-only，0 个无引用。`npm run audit:production-imports:check` 会在后两项重新出现时失败；生产源码也已不存在 `project.skillBlocks` 读取。

新增两层长轴守门。`benchmark:long-axis:check` 使用 180 个真实技能动作验证 Project、Scenario、执行计划、ActionResult、HitTransaction、StateCurve 和 SimLog 均为 180；本机最终 5 次测量的编译 p95 为 11.217ms，完整 runtime/projection p95 为 170.341ms，总 p95 为 181.558ms，峰值 heap 202.17MiB，均低于 250ms/1500ms 预算。`benchmark:long-axis:browser` 加载 120 动作 v8 草稿，验证 120 个动作列表项、时间轴块、动作结果与运行导航，并实际渲染 1920 个曲线点；最终首屏就绪 1905ms，低于 15 秒预算。

已完成验证：`npm run test -- --run` 通过 50 个测试文件、331 条测试；`npm run build` 通过，仍为 1727 个转换模块；`npm run test:e2e:workbench-flow` 通过 31 条主流程；生产引用审计、180 动作运行时基准和 120 动作浏览器基准全部通过。单元测试数量减少只来自退役模块专属测试，Workbench 主流程测试没有减少。

下一阶段目标：阶段 7-C 构建组成审计与按证据拆包。当前长轴模拟和浏览器交互满足预算，但生产构建仍提示大 chunk：Workbench 约 6477kB（gzip 654kB），全局 index 约 1237kB（gzip 399kB）。下一阶段先生成模块级 bundle composition，再针对全局 Element Plus/图标注册、生成数据与重型诊断面板实施可验证的懒加载或 chunk 划分，并保持首屏、项目交换和 31 条主流程不回归；不以隐藏警告或放宽阈值代替优化。

### 阶段 7-C 构建组成审计与首屏依赖拆分（2026-07-10）

新增可重复的 Vite bundle composition 审计，逐 chunk 记录 gzip 体积、模块构成、仓库相对路径和第三方 package 聚合，并建立首屏入口 120KB、Workbench 640KB、全部 JavaScript 950KB 的发布预算。`npm run audit:bundle:check` 在入口缺失或任一预算超限时失败，预算没有通过提高 Vite 警告阈值规避。

应用入口不再全量安装 Element Plus 或注册全部图标；教程、图鉴和数据编辑器只在各自异步页面加载实际使用的组件。PNG 截图库改为点击“导出 PNG”后才加载，项目导出格式和元数据行为不变。相较阶段开始时，首屏入口由 398,998B gzip 降至 92,634B，Workbench 由 653,526B 降至 610,346B，全部 JavaScript 由 1,061,602B gzip 降至 889,795B，分别下降约 76.8%、6.6% 和 16.2%。

已完成验证：`audit:bundle:check` 三项预算通过；`npm run test -- --run` 通过 50 个测试文件、331 条测试；`npm run build` 通过；`npm run test:e2e:workbench-flow` 通过 32 条主流程；生产引用审计保持 0 个意外 test-only 和 0 个孤儿模块；180 动作总耗时 p95 为 130.489ms，120 动作浏览器就绪时间为 2001ms。辅助页面守门同时验证教程菜单、图鉴筛选和数据编辑组件无需全局注册仍可使用，并补齐既有 `dataEditor.validateData` 中英文语言键。

下一阶段目标：阶段 7-D Workbench 生产数据投影。当前 610KB gzip 主包中，`skill-asset-evidence.json`、`enemies.json`、技能逻辑/等级交叉验证和 Workbench seed 是主要来源；下一阶段在生成器中建立面向角色/动作/敌人选择与标准模拟合同的精简投影，让生产主流程不再同步携带完整诊断证据和冗余原始行，同时保持来源追溯、数据编辑器、三值结果、项目交换和长轴行为不变。该阶段不通过手工删生成文件或简单 manual chunk 分组制造表面优化，也不新增公式与碎片 UI。

### 阶段 7-D Workbench 生产数据投影（2026-07-10）

`workbench-seed.json` 升级为 v2 生产目录合同，由 AzPr 生成器统一投影 20 个角色、120 个技能、208 个敌人、10 个元素、137 件装备、122 个奇波和 62 个魂灵，并记录每类目录的本地来源路径。敌人保留 HP、攻击、双防、韧性上限和 10 类元素防御；配置目录只保留选择、校验和项目记录需要的字段。Workbench 工厂现在只消费该合同，不再把完整敌人、装备、奇波和魂灵表同步带入生产主包；完整目录仍由数据访问层保留用于审计。

新增投影一致性守门，逐类核对数量、ID、配置字段和默认敌人战斗属性与完整生成目录一致。项目模型、v8 项目交换、loadout、Scenario、`Action -> Hit -> ThreeValueDelta` 和三值结果没有改变。Workbench 由 610,346B gzip 降至 483,742B，全部 JavaScript 由 889,795B 降至 763,190B，分别下降约 20.7% 和 14.2%；发布预算相应收紧为 Workbench 520KB、全部 JavaScript 820KB，旧状态无法通过。

已完成验证：`npm run test -- --run` 通过 50 个测试文件、333 条测试；`npm run build` 通过；`npm run test:e2e:workbench-flow` 通过 32 条主流程；生产引用审计保持 0 个意外 test-only 和 0 个孤儿模块；180 动作总耗时 p95 为 150.464ms，120 动作浏览器就绪时间为 2013ms；bundle 三项预算通过。

下一阶段目标：阶段 7-E 技能运行证据生产投影。当前主包剩余最大来源是 `skill-asset-evidence.json`、`skill-logic-index.json` 和 `skill-level-crosscheck.json`；下一阶段由生成器输出 project/runtime 实际消费的技能逻辑、等级交叉校验、DamageElement 映射、外部对象、召唤目标和命中时序精简合同，完整审计文件继续保留但退出主流程。验收必须比较默认、多角色、多动作和长轴模拟结果等价，并继续收紧 bundle 预算；不删除来源追溯、不改公式、不做碎片 UI。

### 阶段 7-E 技能运行证据生产投影（2026-07-10）

新增 `workbench-skill-runtime.json` v1，由 AzPr 生成器把 120 个技能逻辑项、120 个等级交叉校验项、2 个 valueParam、120 个当前技能控制状态、15 个 DamageElement 映射技能、18 个外部对象技能和 2 个召唤目标投影为生产合同。domain 与 projection 层统一消费该文件，四份完整技能审计 JSON 继续保留来源和诊断，但不再进入 Workbench 主包；公式、calculator、三值 delta 和项目 v8 schema 均未变化。

新增 `audit:workbench-data:check`，从完整目录/证据重新计算 v2 目录投影和 v1 技能运行投影并做逐字段深比较，同时核对 manifest。完整游戏目录到 seed 的文件体积减少 77.12%，四份完整技能证据到运行投影减少 33.83%；bundle 守门同步禁止九张完整目录/证据表回流。Workbench 由 483,742B gzip 降至 408,497B，全部 JavaScript 由 763,190B 降至 687,934B，分别下降约 15.6% 和 9.9%；预算收紧为 Workbench 440KB、全部 JavaScript 740KB。

已完成验证：`npm run test -- --run` 通过 50 个测试文件、333 条测试；`npm run build` 通过，1728 个模块；`npm run test:e2e:workbench-flow` 通过 32 条主流程；生产引用、生产数据和 bundle 审计全部通过；180 动作总耗时 p95 为 160.589ms，120 动作浏览器就绪时间为 2464ms。默认、多角色、多动作、项目交换、实测 capture、命中/三值详情和长轴路径均保持既有结果。

下一阶段目标：阶段 7-F 运行核心与诊断证据边界。当前 Workbench 仍有 3.36MB minified chunk，其中技能运行投影约 2.06MB；下一阶段把首轮模拟必需的动作逻辑、已应用 delta、曲线和日志与仅在详情复盘时需要的候选证据拆成稳定合同，让核心模拟先完成、诊断证据按需加载，并以真实交互验证详情打开后信息完整。不得只做 manual chunk 分组隐藏警告，也不得删减来源追溯、修改公式或新增碎片 UI。

### 阶段 7-F 运行核心与诊断证据边界（2026-07-10）

技能生产合同已拆为 `workbench-skill-core.json` 与 `workbench-skill-diagnostics.json`：首轮编辑和模拟只加载 1,745,045B 的核心逻辑/等级/valueParam，2,483,839B 的 Skill Control、DamageElement、外部对象和召唤目标候选证据在首次运行复盘或实测采样恢复时按需加载。原始 JSONL 采样会先取得诊断证据再绑定；包含采样的 JSON、PNG、分享、预设和本地草稿也会在恢复后自动补载。已应用 HP、韧性、角色能量、状态快照和日志数值在诊断安装前后保持一致，本阶段没有修改公式或项目 v8 schema。

生产数据审计升级为 v2，分别深比较核心与诊断投影并核对 manifest；bundle 守门同时要求诊断文件形成独立动态 chunk。Workbench 首轮包由 408,497B gzip 降至 346,066B，诊断按需包为 63,418B gzip，全部 JavaScript 为 688,932B gzip；Workbench 预算收紧为 370KB。

已完成验证：`npm run test -- --run` 通过 51 个测试文件、334 条测试；`npm run build` 通过，1730 个模块；生产引用、生产数据和 bundle 审计全部通过；`npm run test:e2e:workbench-flow` 通过 32 条主流程并覆盖诊断从 idle 到 ready 及 runtime capture 导入；180 动作总耗时 p95 为 102.458ms，120 动作浏览器就绪时间为 1365ms。

下一阶段目标：阶段 7-G 生产预览与试用发布验收。基于真实 `vite build` 产物启动本地 production preview，验证根路径、Workbench 直达/刷新、辅助路由、静态资源、诊断动态包、JSON/PNG 项目交换和窄屏主流程均可在生产模式工作；形成短小的试用判定与发布检查报告，并保持现有三值结果和 UI 能力不变。该阶段不继续拆抽象、不新增碎片按钮，也不追真实倍率。

### 阶段 7-G 生产预览与试用发布验收（2026-07-10）

新增独立 production Playwright 配置与统一命令 `npm run test:e2e:production-preview`：命令会先重新构建 `dist`，再用独立端口启动 Vite preview，避免把开发服务器结果当成发布结果。五项必需能力覆盖根路径/Workbench 刷新与辅助路由的哈希资源加载、诊断证据独立动态包、JSON 项目导出回导、PNG 元数据导出回导，以及 390x844 视口中的“运行复盘 -> 回到动作编辑 -> 查看刷新结果”闭环。

新增 `reports/production-preview-acceptance.json` v1；任一必需能力失败或缺失都会输出 `blocked`。本次 5/5 能力、5/5 测试通过，报告结论为 `trial-ready`，因此当前版本已达到“可给用户试用的本地 Workbench production demo”。该结论不包含远程托管/CDN、最终蓝原公式或首份非 fixture 真实 capture。

下一阶段目标：阶段 8-A 用户试用反馈与问题分级。使用当前 production preview 完成一轮真实操作试用，按“阻断主流程 / 数据或结果错误 / 性能与兼容 / 体验增强”归类问题，只对可复现且影响完整任务的问题进入开发；与此同时保留 P7-C 真实客户端采样为需人工启动获准会话的独立验收项。下一阶段不预设新增按钮或继续抽内部层，先以用户实际卡点决定进入 UI 主流程还是 P3 运行时适配。

### 阶段 8-A Endaxis 式多动作编辑闭环（2026-07-10）

试用缺口检查确认 Workbench 只能编辑单个动作，而 Endaxis 已具备任意多选、动作剪贴板、整组移动/删除和上下文菜单。现已在动作列表与时间轴统一普通点击、Ctrl/Cmd 切换和 Shift 连续范围选择，并保留一个主动作承担属性编辑与运行结果定位。用户可以用 Ctrl/Cmd+C、Ctrl/Cmd+V、方向键、Delete/Backspace 或右键菜单操作任意动作组；右键时间轴空白区域会把粘贴组落到对应帧。

粘贴保持动作组的相对帧差和角色轨道，靠近时间轴末端时整组回退而不是逐个截断；新动作和效果命令重建 ID，并主动脱离旧 `insertion` 与 `generationBatch`。整组拖拽只在浏览器内预览，松手后才形成一条历史记录和一次响应式模拟刷新；撤销/重做同时恢复动作与多选，进入曲线/日志/三值复盘后也不会把动作组折叠为单选。剪贴板和多选是 Workbench transient state，不进入 v8 JSON、分享链接、PNG、预设或本地草稿，三值公式与结果合同未改变。

已完成验证：`npm run test -- --run` 通过 52 个测试文件、339 条测试；`npm run test:e2e:workbench-flow` 通过 33 条主流程，新增路径覆盖非连续多选、右键定帧粘贴、整组拖拽、运行复盘、批量删除和撤销恢复；`npm run test:e2e:production-preview` 通过 6/6 项能力，报告继续为 `trial-ready`。生产引用、生产数据和 bundle 审计全部通过；Workbench gzip 为 349,876B，全部 JavaScript gzip 为 692,836B，未突破 370KB/740KB 预算。180 动作完整运行 p95 为 28.780ms，120 动作浏览器首屏就绪为 1325ms，长轴两层预算均通过。

下一阶段目标：阶段 8-B 长轴编排效率与动作关系闭环。对齐 Endaxis 的框选和动作连接能力，使用户能在密集多轨时间轴上框选一组动作、建立可视化前后关系，并让关系随复制、粘贴、移动、删除、撤销/重做和项目交换保持一致；先定义关系对排轴时序的最小语义，不把连线直接解释成未经确认的蓝原伤害或资源公式。该阶段是编辑器大能力块，不拆成新增单个按钮、提示或标签的小阶段。

### 阶段 8-B 长轴编排效率与动作关系闭环（2026-07-10）

Workbench 时间轴新增可切换框选模式，用户可以跨轨拖出选择区域，并让选中动作继续进入既有复制、粘贴、整组移动、删除、撤销/重做和运行结果定位主流程。两个或更多动作可以按时间顺序建立 `source.end -> target.start` 前后关系；关系会直接绘制在时间轴上，可以单独选中或删除，并禁止自连、重复边和有向环。

动作关系已经进入标准 Project 与 WorkbenchProjectFile v9。移动动作或修改时长会重新计算帧对齐间隔，删除端点会清理关联边，动作组复制只携带组内完整关系；本地草稿、JSON、分享链接、PNG 元数据、预设和撤销/重做共享同一 `actionRelations[]`。v1-v8 文件继续导入并迁移为空关系状态。关系只表达编辑器编排语义，不改变 execution plan、generation、calculator 或现有 HP/韧性/角色能量结果。

已完成验证：`npm run test -- --run` 通过 53 个测试文件、346 条测试；`npm run test:e2e:workbench-flow` 通过 33 条主流程，覆盖框选、建立关系、组内关系复制、整组移动、单独删除关系、端点删除、撤销恢复、JSON 导出回导和继续运行复盘；`npm run test:e2e:production-preview` 通过 7/7 项能力并输出 `trial-ready`。生产引用和数据投影审计通过，Workbench gzip 为 353,989B，全部 JavaScript gzip 为 697,202B；180 动作完整运行 p95 为 33.172ms，120 动作浏览器首屏就绪为 1465ms。桌面和 390px 窄屏已检查关系层、动作层和工具区，没有发现横向溢出或内容遮挡。

下一阶段目标：阶段 8-C 状态效果时间线与运行复盘闭环。对齐 Endaxis 的效果区间可视化能力，把现有 effect command、runtime lifecycle 和 active effect snapshot 投影为角色/敌人轨上的可见区间；用户应能从区间查看施加、刷新、叠层、移除和到期过程，定位来源动作，修改后返回刷新结果。继续复用现有 P4 合同与 Workbench 主流程，不增加平行效果模型，不让尚未确认的 Buff/异常数值进入三值 calculator，也不把该阶段拆成零散按钮或状态提示。

### 阶段 8-C 状态效果时间线与运行复盘闭环（2026-07-10）

新增标准 `AzPrEffectIntervalProjection`，把现有 runtime 的施加、刷新/叠层、移除和到期事件归并为稳定持续区间，保留角色或敌人目标、来源动作、完整生命周期、帧范围、峰值层数和场景结束状态。时间轴现在为角色效果分配对应角色子轨；出现敌人效果时建立独立敌人效果轨。重叠区间自动分层，并把命中、候选值和状态曲线向下推移，避免与动作或效果条重叠。

用户可以直接选择时间轴效果区间，在状态效果面板查看该窗口的施加、刷新、叠层、移除/到期节点，同时继续查看该时点全局 active effect snapshot；任一生命周期节点都可以定位来源动作。修改效果名称、目标、偏移、持续帧或叠层配置后，现有 simulation 响应链会重建区间和事件，用户可再次选择刷新后的窗口。PNG 时间轴也消费同一投影。本阶段没有新增项目字段或迁移，effect command、runtime event 与 `appliedToCalculators = false` 边界保持不变，三值结果未修改。

已完成验证：`npm run test -- --run` 通过 54 个测试文件、349 条测试；`npm run test:e2e:workbench-flow` 通过 33 条主流程，覆盖配置效果、选择区间、生命周期详情、来源动作回改、持续帧刷新和分享项目恢复；`npm run test:e2e:production-preview` 通过 8/8 项能力并输出 `trial-ready`。生产引用和数据投影审计通过，Workbench gzip 为 357,386B，全部 JavaScript gzip 为 700,597B；180 动作完整运行 p95 为 27.864ms，120 动作浏览器首屏就绪为 1479ms。桌面和 390px 窄屏已用角色增益与敌人标记检查：2 个区间、1 条敌人效果轨、动作/效果重叠数为 0，页面无横向溢出。

下一阶段目标：阶段 8-D 排轴方案对比与分析闭环。对齐 Endaxis 的伤害分析和方案复盘层级，让用户能把当前轴与一个已保存预设或导入项目作为 A/B 方案运行，在同一视图比较总 HP 伤害、削韧、各角色能量、持续时间、动作贡献和效果覆盖，并从差异项定位对应动作继续修改。比较只消费两个独立 runtime output，不建立第二套公式或 UI 临时计算，也不把阶段拆成单个统计标签；当前测试期数值继续明确沿用各方案自身的来源状态。

### 阶段 8-D 排轴方案对比与分析闭环（2026-07-11）

Workbench 新增可直接使用的“方案对比”主流程。用户可以从本地预设、JSON/PNG 项目或当前编辑快照建立基准；当前方案与基准方案分别经过完整 Project、Scenario 和 simulation 链，再在同一窗口比较敌人 HP 伤害、韧性削减、各角色自身能量、排轴时长、动作贡献和效果覆盖。导入基准不会覆盖当前动作、队伍、敌人或撤销记录，关闭窗口后仍可继续编辑当前轴。

新增标准 `AzPrWorkbenchScenarioComparison` 只读取两套 `runtimeOutputs`、Scenario 动作和 `AzPrEffectIntervalProjection`，不重新计算伤害、削韧或充能。动作差异行可以定位当前动作的起始帧属性；修改后再次打开对比会自动使用刷新后的当前 simulation。比较窗口按需加载，基准和比较结果均为编辑会话临时态，不写入 WorkbenchProjectFile v9，也没有新增项目迁移或改变三值结果。

已完成验证：`npm run test -- --run` 通过 55 个测试文件、353 条测试；`npm run test:e2e:workbench-flow` 通过 33 条主流程；`npm run test:e2e:production-preview` 通过 9/9 项能力并输出 `trial-ready`，新增路径覆盖快照基准、当前动作修改、JSON 基准导入、不覆盖当前编辑和差异动作回改。生产引用、生产数据和 bundle 审计通过，Workbench gzip 为 360,000B，全部 JavaScript gzip 为 706,971B；180 动作完整运行 p95 为 54.197ms，120 动作浏览器首屏就绪为 1492ms。1440×1000 与 390×844 实图检查确认核心结果、角色能量和动作贡献无重叠，窄屏可完整滚动查看。

下一阶段目标：阶段 8-E 循环边界与分段统计闭环。对齐 Endaxis 的 cycle boundary 能力，让用户在 60fps 时间轴上添加、移动和删除循环边界，并按边界把同一套 runtime output 切成多个可复盘区段；每段统一统计 HP、韧性、各角色能量、动作贡献和效果覆盖，并能定位区段内动作继续修改。循环边界进入项目交换和撤销/重做，区段统计只切分既有事件与曲线，不复制动作、不自动外推循环次数，也不新增三值公式。

### 阶段 8-E 循环边界与分段统计闭环（2026-07-11）

Workbench 现在可以在 60fps 时间轴空白位置添加循环边界，直接拖动调整帧位，右键删除，并在撤销/重做中恢复。边界写入 `WorkbenchProjectFile v10`，本地草稿、JSON、分享链接、PNG 元数据和预设共用同一 `cycleBoundaries[]`；v1-v9 项目继续导入并迁移为空边界状态。

新增标准 `AzPrCycleSectionProjection`，只按边界切分现有 runtime hit transaction、角色能量、effect lifecycle 和 effect interval，输出每段 HP、韧性、各角色能量、动作贡献与效果覆盖。用户可以在时间轴查看选中区段高亮，在区段统计中切换区段并定位贡献动作继续修改。该投影固定 `readsRuntimeOutputsOnly = true`、`appliedToCalculators = false`，没有复制动作、外推循环轮数或改变既有三值结果。

阶段验收：58 个测试文件、361 条测试，34 条 Workbench 主流程和 10 项 production preview 能力全部通过；180 动作完整运行 p95 为 18.463ms，120 动作浏览器首屏就绪为 1303ms。Workbench 主块 gzip 为 363,626B，仍低于 370,000B 预算；1440×1000 与 390×844 实图检查均无页面横向溢出或控件遮挡。

下一阶段目标：阶段 8-F 多方案工作区闭环。对齐 Endaxis 的方案管理层级，让用户在同一个工作区创建、复制、重命名和切换多条完整排轴方案，每条方案独立保存队伍/敌人配置、动作、关系、效果、循环边界和采样绑定，并可直接选择任意两条方案复用现有 A/B runtime comparison。该阶段应把“预设存档”和“当前编辑方案”组织成清晰的项目级工作流，不继续补单个按钮或状态标签，也不修改三值公式。

### 阶段 8-F 多方案工作区闭环（2026-07-11）

Workbench 现在提供项目级方案栏，最多保存 14 条完整排轴方案。用户可以新建、复制、重命名、切换和删除方案；切换前会把当前队伍/敌人配置、动作、关系、效果命令、循环边界、runtime capture 和选中动作写回活动方案，进入目标方案后清理跨方案临时焦点与历史栈。方案操作会同步本地草稿，至少保留一条方案。

项目文件升级为 `WorkbenchProjectFile v11`，新增 `scenarioWorkspace`。根级草稿字段始终镜像活动方案，现有 Project、Scenario、generation、runtime 和 UI 投影继续只消费这份活动草稿；完整 `scenarios[].draft` 随本地草稿、JSON、分享链接、PNG 元数据和预设一起交换。v1-v10 项目自动迁移成单一“方案 1”，没有建立第二套模拟器或修改三值计算。

现有方案对比窗口新增工作区方案来源：当前活动方案可以直接选择任一其他方案作为基准，两边仍分别通过标准 Project/Scenario/runtime，再由 `AzPrWorkbenchScenarioComparison` 比较。方案切换、项目导出回导和删除均已通过同一主流程验收。

阶段验收：61 个测试文件、370 条测试，35 条 Workbench 主流程和 11 项 production preview 能力全部通过；180 动作完整运行 p95 为 26.000ms，120 动作浏览器首屏就绪为 1313ms。Workbench 主块 gzip 为 365,188B，全部 JavaScript gzip 为 715,845B，仍在 370,000B/740,000B 预算内；1440×1000 与 390×844 实图检查均无页面横向溢出，窄屏方案标签在方案栏内部滚动。

下一阶段目标：阶段 8-G 循环边界继承方案闭环。对齐 Endaxis 从 cycle boundary 创建继承方案的能力，从选中边界读取现有 runtime 状态快照，生成一条新的后续方案：边界后的动作按帧平移到新轴起点，并继承敌人 HP/韧性、各角色自身能量和仍在生效的效果。该阶段应建立明确的 initial runtime state 合同并继续走标准 runtime，不自动外推循环次数、不猜测未确认机制，也不把继承实现成 UI 临时数值覆盖。

### 阶段 8-G 循环边界继承方案闭环（2026-07-11）

Workbench 循环复盘现在可以从所选区段的起始边界创建一条独立后续方案。边界之后的动作统一减去边界时间，动作间留白、组内关系和后续循环边界保持相对位置；边界之前的动作和跨边界关系不进入新方案，原方案不被改写。恰好位于边界帧的动作与三值事件留在新方案结算，runtime capture 不会在缺少绝对帧重映射时被静默复用。

项目文件升级为 `WorkbenchProjectFile v12`，每条方案新增标准 `AzPrInitialRuntimeState`。该合同保存来源方案/边界、敌人当前 HP/韧性、各角色当前自身能量和仍生效效果的剩余时长；Project、Scenario、三值状态快照与效果 runtime 统一消费它。继承效果从新轴 0 帧发出 `EFFECT_INHERITED`，继续进入效果区间、生命周期复盘和时间轴显示；没有新增公式、倍率或 UI 临时数值覆盖。JSON、分享链接、PNG 元数据和预设均可完整交换 v12 继承方案，v1-v11 自动迁移为 `initialRuntimeState = null`。

阶段验收：63 个测试文件、379 条测试，36 条 Workbench 主流程和 12 项 production preview 能力全部通过，生产报告结论为 `trial-ready`。生产引用与数据投影审计均无异常；Workbench 主块 gzip 为 368,529B，全部 JavaScript gzip 为 719,362B，仍低于 370,000B/740,000B 预算。180 动作编译 p95 为 147.146ms、完整 simulation p95 为 283.843ms，均低于既有预算。

下一阶段目标：阶段 8-H Endaxis 式工作区布局闭环。把当前固定 Workbench 整理为可折叠、可调整尺寸并本地持久化的动作库、主时间轴/运行复盘和侧边检查区，提供清晰的专注编辑与专注复盘布局，并保证桌面、窄屏和 PNG 导出不受布局状态污染。该阶段只改变工作区组织和操作效率，不新增公式、项目战斗字段或零散状态标签。

### 阶段 8-H Endaxis 式工作区布局闭环（2026-07-11）

Workbench 现在提供均衡、专注编辑和专注复盘三种桌面布局。动作库与侧边检查区可以独立折叠；两条分隔线支持鼠标拖动、方向键微调、Home 或双击恢复默认宽度。布局偏好使用独立 `WorkbenchLayout v1` 本地保存，刷新页面后恢复，但不进入 WorkbenchProjectFile v12、JSON、分享链接、PNG 元数据、预设或撤销历史。

1180px 以下改为动作库加主流程、检查区下置的两栏结构；760px 以下强制恢复动作库、主流程、检查区的完整纵向顺序，桌面折叠偏好不会隐藏移动端内容。PNG 继续使用固定导出表面，布局状态不改变项目数据、模拟输入或导出构图。本阶段没有新增公式、倍率或战斗字段。

阶段验收：384 条单元/组件测试、37 条 Workbench 主流程和 13 项 production preview 能力全部通过，生产报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块 gzip 为 369,675B，全部 JavaScript gzip 为 722,652B，仍低于 370,000B/740,000B 预算。180 动作编译 p95 为 10.956ms、完整 simulation p95 为 25.174ms，均低于既有预算；桌面与窄屏实图检查没有发现横向溢出或面板遮挡。

下一阶段目标：阶段 8-I 项目级拖放接收与恢复闭环。对齐 Endaxis 的文件接收方式，让用户把 JSON 项目或带元数据的 PNG 直接拖入 Workbench，统一经过现有项目解析、版本迁移、来源校验和恢复入口，并在成功后立即进入可编辑、可运行、可再次导出的完整工作区；错误文件只给出可恢复结果，不覆盖当前方案。该阶段整合已有项目交换能力，不新增平行格式、战斗公式或零散状态标签。

### 阶段 8-I 项目级拖放接收与恢复闭环（2026-07-11）

Workbench 现在可以在页面任意位置接收外部文件拖放。外部文件进入窗口时显示全屏释放遮罩；JSON 项目、带 `PromiliaAxisToolData` 元数据的 PNG 和既有 runtime capture JSON/JSONL 统一经过 `workbenchProjectFileReceiver.js`，再进入原有项目解析、版本迁移、capture 绑定和 `applyImportedProjectDraft()` 恢复链。文件选择、方案对比基准导入和拖放不再各自维护文件判别逻辑。

拖入有效 JSON 或 PNG 后会恢复完整 v12 工作区、活动方案、队伍/敌人配置、动作、关系、循环边界、初始状态和采样绑定，并可立即运行模拟或再次导出。拖入不支持的文件、无项目元数据 PNG、损坏项目或多个文件时不会应用部分结果，也不会覆盖当前方案。文件接收结果和拖放状态都是 transient UI 合同，没有新增 WorkbenchProjectFile 字段或改变三值计算。

阶段验收：390 条单元/组件测试、38 条 Workbench 主流程和 14 项 production preview 能力全部通过，生产报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块 gzip 为 369,695B，全部 JavaScript gzip 为 724,656B，仍低于 370,000B/740,000B 预算。180 动作编译 p95 为 11.495ms、完整 simulation p95 为 29.330ms，120 动作浏览器首屏就绪为 2125ms；1440×1000 实图检查确认拖放遮罩无重叠。

下一阶段目标：阶段 8-J 角色/敌人/培养配置实例闭环。进入 P2 配置能力块，对齐 Endaxis armory/team loadout 的项目层级，把现有角色等级、初始能量、奇波、装备、魂灵和敌人等级、HP/韧性倍率、元素防御整理为可复用、可命名、可复制的配置实例，并让每条工作区方案明确选择实际参与模拟的配置。继续复用现有 `actorConfigs`、`enemyConfig` 和 AzPr 生成数据，不建立平行培养模型，不把资料展示项误接入未确认公式，也不把阶段拆成单个选择框或状态标签。

### 阶段 8-J 角色/敌人/培养配置实例闭环（2026-07-11）

Workbench 现在可以把角色等级、初始能量、奇波、装备、灵子以及敌人等级、HP/防御/韧性倍率、初始韧性和元素防御保存为可命名、复制、选择和删除的配置实例。每条工作区方案独立绑定实际参与模拟的角色与敌人实例；切换方案或实例后，现有队伍/敌人编辑器和运行结果立即使用对应配置。配置操作进入撤销/重做，至少保留每个实体的一条实例。

项目文件升级为 `WorkbenchProjectFile v13`。根级 `configurationLibrary` 保存共享角色/敌人实例，每条方案的 `configurationSelection` 保存绑定；活动实例继续解析为既有 `actorConfigs` / `enemyConfig`，因此 Project、Scenario、generation、runtime 和 calculator 结果链没有分叉。v1-v12 项目从各方案已有配置自动迁移；本地草稿、JSON、分享链接、PNG 元数据和预设继续交换完整工作区。本阶段没有新增真实倍率、培养效果推断或第二套配置模型。

阶段验收：69 个测试文件、395 条单元/组件测试通过；39 条 Workbench 浏览器主流程全部覆盖，其中配置实例路径完成复制、命名、方案分流、JSON 导出、重置和回导恢复；15 项 production preview 能力全部通过，报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块为 369,408B gzip，全部 JavaScript 为 729,603B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 10.985ms、完整 simulation p95 为 28.659ms；120 动作浏览器首屏就绪为 1951ms。

下一阶段目标：阶段 8-K / P3 运行时真实机制适配。把 v13 已选角色/敌人配置解析成标准 `ThreeValueMechanismContext` 的明确来源输入，并让 `Action -> Hit -> ThreeValueDelta` 的 HP、韧性和每角色能量 delta 统一经过可替换 AzPr mechanics adapter。优先确认配置来源、作用对象和时序，不追测试期最终倍率，不继续增加配置小控件，也不恢复证据考古；未确认的装备、奇波和灵子效果继续保持项目配置与来源字段，不自动参与 calculator。

### 阶段 8-K P3 运行时机制配置来源闭环（2026-07-11）

活动方案的 v13 `configurationSelection` 现在会随解析后的 `actorConfigs` / `enemyConfig` 进入 Project metadata；compiler 新增 `AzPrThreeValueMechanismConfiguration`，按 actor/enemy 固定配置实例 ID、来源路径、实际解析值和应用策略。角色面板 stats 与初始 SP、敌人 HP/防御/韧性配置分别标记当前应用位置；奇波、装备、灵子效果、敌人等级公式和元素防御公式明确保持未应用，calculator 不读取配置库或 UI。

`AzPrThreeValueMechanismContext` 升级为 v2，标准 `Action -> Hit -> ThreeValueDelta` 与 `ThreeValueDeltaCalculator` 升级为 v3。每条 generation delta 和 calculator result 都携带配置 readiness、状态和实例 ID；`ThreeValueRuntimeCalculatorInvocation` 升级为 v2，向 runtime adapter 显式提供同一 `mechanismConfiguration` 引用，并在 state snapshot/runtime summary 汇总配置来源。对照测试证明加入或移除实例身份不会改变相同解析配置下的 HP、韧性和自身能量 delta。

为守住既有发布预算，排轴规则和状态效果面板改为按需加载；面板位置、操作和项目合同不变。阶段验收：70 个测试文件、397 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块为 368,272B gzip，全部 JavaScript 为 732,808B gzip，仍在 370,000B/740,000B 预算内。180 动作编译 p95 为 9.579ms、完整 simulation p95 为 22.027ms；120 动作浏览器首屏就绪为 1874ms。

下一阶段目标：阶段 8-L / P3 三轨 mechanics adapter 统一调用。把 HP、韧性和每角色能量三类现有 applied delta 的生成入口收束为同一可注册 adapter 合同，让 adapter 显式消费 action、hit、mechanism configuration、来源值和状态前值，并保持当前输出完全一致；为后续替换真实 AzPr 机制提供单一调用点。该阶段不新增真实倍率、不让未确认培养项参与计算，也不增加 Workbench 提示控件。

### 阶段 8-L P3 三轨 mechanics adapter 统一调用（2026-07-11）

新增 `AzPrThreeValueMechanicsAdapter v1` 与纯注册表 API。`Action -> Hit -> ThreeValueDelta` 升级为 v4：每条 delta 在 generation 绑定 action、hit、mechanism configuration 和完整 source value；runtime state snapshot 再绑定该时点的 `stateBefore`，HP、韧性和每角色能量统一经过同一 invocation 合同。注册表既支持按轨替换，也支持一个 `default` adapter 覆盖三轨；`simulateScenario()` 已提供顶层无 UI 注入入口，旧 `runtimeCalculatorAdapters` 保持兼容。

`ThreeValueRuntimeCalculatorInvocation` 升级为 v3，记录注册键、合同版本、显式输入和引用校验。默认 adapter 仍原样透传 generation delta，自定义 adapter 的无效结果或异常仍安全回退；对照和引擎边界测试证明默认 HP、韧性、角色能量、曲线与日志结果不变。未确认的装备、奇波、灵子、敌人等级与元素防御效果没有进入 calculator，Workbench 也没有新增提示或控件。

阶段验收：71 个测试文件、399 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块为 369,888B gzip，全部 JavaScript 为 734,423B gzip，仍在 370,000B/740,000B 预算内。180 动作编译 p95 为 10.652ms、完整 simulation p95 为 27.816ms；120 动作浏览器首屏就绪为 1721ms。

下一阶段目标：阶段 8-M / P3 机制 operands 与内置 adapter 迁移。为三轨 source value 增加可计算的结构化 operands，并把当前已经应用的 HP raw preview、显式角色能量变化和已验证 runtime sample 取值迁入内置 mechanics adapter，实现从来源操作数到 delta 的单一计算边界，同时保持现有结果完全一致。韧性在没有已验证来源时继续保持当前结果；该阶段不新增或猜测真实倍率，不启用未确认培养效果，也不增加碎片 UI。

### 阶段 8-M P3 机制 operands 与内置 adapter 迁移（2026-07-11）

新增 `AzPrThreeValueMechanicsOperands v1`，把现有已应用值拆回可计算来源：HP raw preview 保存角色攻击与动作倍率，显式角色能量保存资源事件 delta 列表，已验证削韧和能量采样保存 before/after/reported delta。`Action -> Hit -> ThreeValueDelta` 升级为 v5，每条 source value 都携带 operands、期望 delta 和来源状态；identity 仅保留给兼容及非应用诊断层。

`AzPrThreeValueMechanicsAdapter` 升级为 v2，内置 adapter 现在从 operands 重算 HP、显式能量和已验证采样，不再直接返回 generation 的最终值；`ThreeValueRuntimeCalculatorInvocation` 升级为 v4，记录重算值、ready、missing、mismatch 和 operand kind。generation delta 仍作为来源审计与失败回退，对照测试证明曲线、日志、命中事务和 summary 数值不变。未验证削韧、能量候选、装备、奇波、灵子、敌人等级和元素防御仍不参与计算。

为保持发布预算，非首屏的预设库对话框改为按需加载；保存、搜索、复制和回载预设的完整浏览器路径通过。阶段验收：71 个测试文件、400 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块为 369,379B gzip，全部 JavaScript 为 736,287B gzip，仍在 370,000B/740,000B 预算内。180 动作编译 p95 为 8.704ms、完整 simulation p95 为 22.002ms；120 动作浏览器首屏就绪为 1492ms。

下一阶段目标：阶段 8-N / P3 版本化 mechanics profile。把当前内置 adapter 中对 operand kind 的硬编码分派整理为可选择、可追踪的 `AzPrMechanicsProfile`，由 Scenario 明确绑定 profile ID、版本、支持的 operand kinds 和各机制层 applied/unapplied 状态，并让 runtime summary 记录实际 profile。当前 profile 继续保持现有结果；后续已确认的防御、抗性或培养机制通过新增 profile 层接入，不修改 Workbench，也不猜测尚未确认公式。

### 阶段 8-N P3 版本化 mechanics profile（2026-07-11）

新增纯数据 `AzPrMechanicsProfile v1`。compiler 默认把 `azpr-three-value-preview-v1` 绑定到 Scenario，并记录 requested/resolved profile、版本和 fallback；profile 明确列出五种 operand kind 的 operation/可用轨道，以及 HP、韧性、角色能量各机制层的 applied/unapplied 状态。`compileProject()` 支持选择其他合法 profile，不需要修改 Workbench 或把函数写进项目文件。

`AzPrThreeValueMechanismContext` 升级为 v3，`Action -> Hit -> ThreeValueDelta` 升级为 v6，`AzPrThreeValueMechanicsAdapter` 升级为 v3，`ThreeValueRuntimeCalculatorInvocation` 升级为 v5。generation request 与 runtime input 保持同一 profile 引用；operands evaluator 先解析 profile capability，再按 operation 计算。自定义 profile 缺少 HP capability 的测试证明 runtime 会记录 unsupported、回退 generation delta 并保持结果，不会偷偷套用默认 profile。

为保持发布预算，纯同步的 profile 与 adapter 固定为单个 `azpr-mechanics-runtime` 构建 chunk；源码、测试和 runtime 调用语义不异步化，总 JavaScript 预算继续守门。阶段验收：72 个测试文件、402 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，报告结论为 `trial-ready`。生产引用与数据投影审计无异常；Workbench 主块为 368,608B gzip，全部 JavaScript 为 739,259B gzip，仍在 370,000B/740,000B 预算内。180 动作编译 p95 为 9.016ms、完整 simulation p95 为 26.970ms；120 动作浏览器首屏就绪为 1611ms。

下一阶段目标：阶段 8-O / P3 profile 机制层输入闭环。把 profile 的 `appliedLayers / unappliedLayers` 映射为每次 invocation 的版本化 layer inputs，统一携带角色面板、动作倍率、敌人防御与元素防御、状态前值、初始能量和培养配置的实际值、来源及 readiness；runtime 校验 applied 层具备输入，unapplied 层继续只追踪不计算。该阶段不启用未确认公式，也不新增 Workbench 小控件。

### 阶段 8-O P3 profile 机制层输入闭环（2026-07-11）

新增 `AzPrThreeValueMechanicsLayerInputs v1`。profile 的每个 operand capability 现在声明本次真正需要的 `layerKeys`；generation 把 applied/unapplied/required 层映射到共享输入表，统一携带角色面板、动作倍率、敌人双防与元素防御、初始能量、培养配置和 operands 的实际值、来源及 readiness。runtime 在同一合同上绑定当前 `stateBefore`，并校验 required applied 层无输入缺口；unapplied 层仍只追踪、不计算。

`Action -> Hit -> ThreeValueDelta` 升级为 v7，`AzPrThreeValueMechanicsAdapter` 升级为 v4，`ThreeValueRuntimeCalculatorInvocation` 升级为 v6。默认 adapter 仍按既有 profile operation 与 operands 计算，缺失 capability 继续回退 generation delta；HP、韧性、角色能量、曲线、日志和 summary 数值不变，没有启用敌人防御、元素防御、暴击、培养或等级公式。同步机制包继续作为 `azpr-mechanics-runtime` chunk。

阶段验收：72 个测试文件、402 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 108 个源码、104 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 368,687B gzip，全部 JavaScript 为 739,932B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 14.818ms、完整 simulation p95 为 28.209ms；120 动作浏览器首屏就绪为 1843ms。

下一阶段目标：阶段 8-P / P3 layer input 驱动计算结果边界。新增版本化 mechanics evaluation，让内置 adapter 从 `mechanicsLayerInputs` 的 required applied 输入执行当前已确认 operation，输出实际使用层、输入 readiness、中间结果和最终 delta；operands 保留为来源与失败回退，不再成为平行主计算入口。开始前先通过证据化代码收束为总 JS 留出可靠余量，不提高预算；仍不启用未确认公式，也不新增 Workbench 小控件。

### 阶段 8-P P3 layer input 驱动计算结果边界（2026-07-11）

新增 `AzPrThreeValueMechanicsEvaluation v1`。内置 adapter 现在只从 `mechanicsLayerInputs` 的 required applied 层和共享输入表执行 profile operation，并输出实际使用层、输入键、来源、readiness、intermediate、operation 和最终 delta。HP 使用角色面板 attack 与动作倍率层；显式能量、已验证削韧/能量样本和兼容 identity 均通过同一 evaluation 边界。required 输入缺失或 capability 不支持时，evaluation 明确无效并回退 generation delta。

`Action -> Hit -> ThreeValueDelta` 升级为 v8，`AzPrThreeValueMechanicsAdapter` 升级为 v5，`ThreeValueRuntimeCalculatorInvocation` 升级为 v7。runtime 删除 `operandsCalculation`、`calculatedFromOperands` 及其跨层汇总，operands 只保留 generation 来源和 fallback；旧 `runtimeCalculatorAdapters` 参数也已退役，替换 adapter 统一使用 `threeValueMechanicsAdapterRegistry`。默认 HP、韧性、角色能量、曲线、日志和 summary 数值不变，未确认机制层仍不计算。

阶段验收：72 个测试文件、403 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 108 个源码、104 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 368,267B gzip，全部 JavaScript 为 739,699B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 18.438ms、完整 simulation p95 为 33.194ms；120 动作浏览器首屏就绪为 1960ms。

下一阶段目标：阶段 8-Q / P3 profile 机制步骤执行链。把 evaluation 的单个 operation 扩展为 profile 声明的有序 step 合同，并提供无 UI operation handler registry；当前已确认 base attack、动作倍率、显式资源和 validated sample 迁入内置 steps，未来确认的防御、元素防御或培养层可以新增 step 而不改 runtime 主链。该阶段必须继续保持默认三值等价、缺口回退和 bundle 守门，不启用任何未确认公式。

### 阶段 8-Q P3 profile 机制步骤执行链（2026-07-11）

`AzPrMechanicsProfile` 的 capability 已从单 operation 改为有序 `steps[]`。`AzPrThreeValueMechanicsEvaluation v2` 逐步执行 operation handler，记录每步 key、operation、使用层、delta 和状态，并把前一步 delta 传给后续步骤；默认 product、sum、before/after 和 identity 五种操作均已迁入内置步骤。自定义 profile 可以注册后续纯函数 step，handler 缺失、异常或 required layer 缺口会停止步骤链并回退 generation delta。

`Action -> Hit -> ThreeValueDelta` 升级为 v9，`AzPrThreeValueMechanicsAdapter` 升级为 v6，`ThreeValueRuntimeCalculatorInvocation` 升级为 v8。operands 不再重复声明 operation，runtime summary 从实际 step results 汇总操作；默认 HP、韧性、角色能量、曲线和日志结果保持不变，没有启用敌人防御、元素防御、培养或其他未确认公式。

阶段验收：72 个测试文件、404 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 108 个源码、104 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 368,271B gzip，全部 JavaScript 为 739,930B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 9.693ms、完整 simulation p95 为 32.666ms；120 动作浏览器首屏就绪为 1742ms。

下一阶段目标：阶段 8-R / P3 机制步骤状态作用合同。让 profile step 在纯计算 delta 之外声明明确的读取状态、作用对象和写入轨道，由 runtime 只应用通过验证的标准 state effect proposal；优先打通 HP、韧性和每角色能量的统一目标/时序边界，为后续确认机制增加步骤提供稳定入口。该阶段仍不追最终倍率，不启用未确认培养效果，也不增加碎片 UI。

### 阶段 8-R P3 机制步骤状态作用合同（2026-07-11）

`AzPrMechanicsProfile v2` 现在为三轨声明标准状态读写：HP 与韧性读取并写入目标敌人状态，角色能量读取并写入 energy owner；每个 step 通过 `stateEffectTrackKeys[]` 声明负责的轨道。`AzPrThreeValueMechanicsEvaluation v3` 继续只计算 delta，同时给出实际负责状态作用的 step key。

新增 `AzPrThreeValueStateEffectProposal v1`。runtime invocation v9 把最终 delta、目标 ID、读写指标、作用模式和命中帧收束成 proposal；runtime state snapshot v2 不再直接按三个旧 delta 字段改状态，只应用验证通过的 proposal。未知轨道、缺失目标、缺失读取状态或无效 delta 会保留审计结果但不修改状态。默认 HP、韧性、各角色能量、曲线和日志结果不变，本阶段没有新增真实公式或 UI。

阶段验收：72 个测试文件、406 条单元/组件测试，39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 108 个源码、104 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 368,729B gzip，全部 JavaScript 为 737,874B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 9.427ms、完整 simulation p95 为 25.120ms；120 动作浏览器首屏就绪为 1435ms。

### P3 机制能力盘点 / P2-P3 桥接检查点

- 正式计算输入：HP raw preview 的角色 attack 与动作倍率；显式角色能量事件 delta；已验证 runtime sample 的韧性/能量 before-after；每次 invocation 的 action、hit、stateBefore、目标敌人与 energy owner。
- 正式状态基线：已选角色配置的初始能量、敌人 HP/韧性配置和继承方案的 initial runtime state；这些进入 runtime accumulator，但不等同于新增倍率公式。
- 仅追踪/来源字段：敌人双防、元素防御、角色培养配置、装备、奇波、灵子、暴击、增伤、敌人等级、候选动作削韧和候选充能字段；它们可随 mechanism configuration/layer inputs 追溯，但当前 calculator 不读取。
- 证据依赖：敌人防御/等级换算、元素防御或抗性、动作真实削韧、命中充能、被动资源修正及培养项效果，必须取得稳定 AzPr 数据源或可复现实战证据后才能逐层接入。
- 暂不处理：测试期最终倍率、未确认防御/抗性/装备/奇波/灵子效果，以及平衡性数值细抠。

下一阶段目标：阶段 8-S / P2-P3 配置来源合同与项目回放一致性。盘点 v13 配置实例到 `AzPrThreeValueMechanismConfiguration` / profile / runtime 的字段覆盖，建立可替换来源合同，并验证同一项目经本地草稿、JSON、分享链接和 PNG 回导后产生一致的配置选择、proposal、三值曲线与日志。该阶段先补配置来源和回放边界，不接入新的公式层，也不增加碎片 UI。

### 阶段 8-S P2-P3 配置来源合同与项目回放一致性（2026-07-11）

新增 `AzPrWorkbenchConfigurationSource v1`。Workbench 构建 Project 时会把活动方案选择与共享配置库实例逐项核对，并比较实例配置和实际解析配置 fingerprint；只有实体、实例 ID 和配置值一致的来源才成为正式 instance-backed 输入。合同用实际参与模拟的配置生成稳定 `replayIdentity`，配置名称和导出时间不影响身份，缺失或错配实例只保留诊断状态。

`AzPrThreeValueMechanismConfiguration` 升级为 v2，并新增 `AzPrThreeValueConfigurationRuntimeBinding v1`，把来源合同、replay identity、实际 mechanics profile 和 runtime consumer 固定在同一可替换边界。runtime summary 传播 identity 与 binding readiness。本地草稿、JSON、分享链接和 PNG 四条独立回导路径已通过同一项目的 compile/simulate 等价测试，配置选择、profile binding、三值 proposal、完整曲线与日志一致；本阶段没有新增公式或 UI。

阶段验收：73 个测试文件、408 条单元/组件测试通过；39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 109 个源码、105 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 367,774B gzip，全部 JavaScript 为 739,605B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 9.622ms、完整 simulation p95 为 28.330ms；120 动作浏览器首屏就绪为 1353ms。

下一阶段目标：阶段 8-T / P2-P3 可回放 mechanics profile 选择合同。开始前先从既有构建归组或重复代码中收出稳定包体余量，不提高预算；随后把当前仅由 `compileProject()` 参数选择的 profile 改为每条方案可持久化的纯数据 ID/版本选择，并通过受控 registry 解析。默认 profile 和三值结果保持不变，项目本地草稿、JSON、分享链接、PNG 与多方案回放必须恢复同一 profile binding。该阶段只建立未来真实机制 profile 的项目边界，不接入新公式，也不增加碎片 UI。

### 阶段 8-T P2-P3 可回放 mechanics profile 选择合同（2026-07-12）

WorkbenchProjectFile 升级为 v14，每条方案新增 `AzPrWorkbenchMechanicsProfileSelection v1`，以纯数据保存 profile ID/版本。根级活动方案、本地草稿、JSON、分享链接、PNG、预设、方案复制与撤销/重做共用同一字段；v1-v13 项目和旧方案自动迁移到默认 preview profile。compiler 通过受控 `threeValueMechanicsProfiles` registry 精确解析，项目不能携带可执行 profile 逻辑。

Scenario 与 `AzPrThreeValueConfigurationRuntimeBinding v1` 现在同时记录 requested/resolved ID/版本、选择来源、fallback 和原因。未注册版本明确回退默认 profile；合法注册 profile 继续通过既有 operation handler 执行。集成测试让活动方案使用注册的等价 profile、第二方案使用默认 profile，并证明本地草稿、JSON、分享链接和 PNG 回导后，两条方案各自的 binding、三值 proposal、完整曲线与日志一致。本阶段没有接入新公式或 UI。

为恢复发布余量，skill core 生产投影不再为已匹配的 1200 个等级重复保存 labels/values，读取端从现有角色技能表恢复同值；不匹配行仍保留差异和 diagnostics。辅助 Workbench 同步依赖也归回已有 secondary chunk。阶段验收：73 个测试文件、410 条单元/组件测试通过；39 条 Workbench 主流程和 15 项 production preview 全部通过，生产报告结论为 `trial-ready`。生产引用审计为 110 个源码、106 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 354,940B gzip，全部 JavaScript 为 726,388B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 11.350ms、完整 simulation p95 为 28.531ms；120 动作浏览器首屏就绪为 1779ms。

下一阶段目标：阶段 8-U / P3 生产 profile catalog 与项目兼容性门禁。把 Workbench、批量方案回放和导入校验统一接到一个只包含受信任 profile 的生产 catalog，输出项目级 compatibility report，区分 exact、fallback、missing 和 invalid；导入项目不能静默改变 profile binding。默认 profile 与三值结果继续不变，不接入未确认公式，也不增加碎片 UI。

### 阶段 8-U P3 生产 profile catalog 与项目兼容性门禁（2026-07-12）

新增 `AzPrThreeValueMechanicsProfileCatalog v1`。生产 catalog 只收录通过既有 profile 校验的纯数据项，重复、无效或缺失默认项会让 catalog 失效；项目文件仍只引用 ID/版本，不能注入 profile 对象、operation handler 或函数。compiler、Scenario 和 runtime binding 使用同一 catalog，并记录 catalog ID/版本、requested/resolved profile、exact/fallback 与兼容性状态。

新增 `AzPrWorkbenchProfileCompatibilityReport v1`，逐方案区分 exact、missing、invalid 以及实际 exact/fallback 解析。只有所有方案 exact 且 catalog ready 时才允许导入。本地草稿恢复、分享链接、JSON/PNG、预设和对比基准都在替换当前工作区前执行该门禁；生产浏览器测试证明引用未知 profile 的项目会被拒绝，当前动作轴和敌人配置保持不变。该门禁已加入 production preview 必需能力清单。

阶段验收：74 个测试文件、416 条单元/组件测试通过；39 条 Workbench 主流程和 16 项 production preview 必需能力全部通过，生产报告结论为 `trial-ready`。生产引用审计为 111 个源码、107 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 355,356B gzip，全部 JavaScript 为 727,845B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 14.934ms、完整 simulation p95 为 45.352ms；120 动作浏览器首屏就绪为 1517ms。

下一阶段目标：阶段 8-V / P2-P3 游戏数据引用与配置兼容性闭环。把角色、敌人、装备、奇波和灵子 ID 统一解析为带数据版本与来源的受信任 catalog 引用，扩展项目 compatibility report，防止游戏数据更新后导入项目静默丢失或替换配置；mechanism configuration 获取实际记录但培养效果继续 unapplied。该阶段不猜装备/培养公式，也不增加碎片 UI。

### 阶段 8-V P2-P3 游戏数据引用与配置兼容性闭环（2026-07-12）

新增 `AzPrWorkbenchGameDataCatalog v1`、`AzPrWorkbenchGameDataBinding v1`、`AzPrWorkbenchGameDataCompatibilityReport v1` 与 `AzPrWorkbenchGameDataReference v1`。角色、敌人、装备、奇波和灵子现在由同一生产 catalog 按 ID 精确解析，并携带 catalog ID/版本、生成数据版本和本地来源。兼容性检查覆盖全部方案与共享配置实例，在既有 normalizer 丢弃未知 ID 之前保留原始缺口；缺失引用、错误装备槽位、catalog 身份变化或数据版本漂移都会拒绝替换当前工作区。v1-v14 项目仅在全部引用仍可解析时迁移。

WorkbenchProjectFile 升级为 v15；本地草稿、JSON、分享链接、PNG、预设和对比基准共用数据门禁。`AzPrThreeValueMechanismConfiguration v3` 与 `AzPrThreeValueConfigurationRuntimeBinding v2` 获取活动角色、敌人和 loadout 的实际 catalog 记录及稳定 reference identity，四种项目载体回放保持同一数据 binding、配置 binding 和三值输出。装备、奇波和灵子效果仍明确不参与 calculator，本阶段没有新增倍率、时序或培养公式。

阶段验收：75 个测试文件、422 条单元/组件测试通过；39 条 Workbench 主流程和 17 项 production preview 必需能力全部通过，生产报告结论为 `trial-ready`。生产引用审计为 112 个源码、108 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 358,889B gzip，全部 JavaScript 为 731,634B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 11.017ms、完整 simulation p95 为 27.286ms；120 动作浏览器首屏就绪为 2022ms。

下一阶段目标：阶段 8-W / P2-P3 动作与技能数据引用兼容性闭环。把动作草稿中的 skill ID、角色归属和动作变体索引接入同一版本化数据门禁，并让 generation 合同消费已解析技能记录；项目数据更新后不能静默换技能、回退动作或丢失分段选择。该阶段保持现有倍率、动作时长和命中帧不变，不做技能证据考古，也不增加碎片 UI。

### 阶段 8-W P2-P3 动作与技能数据引用兼容性闭环（2026-07-12）

`AzPrWorkbenchGameDataCatalog v1` 现在同时收录 120 条生产技能记录。项目兼容性报告在 action normalizer 之前逐方案校验每条技能动作的 skill ID、施放角色、队伍成员身份和动作变体索引；技能缺失、技能与角色错配、角色不在队伍或变体越界都会拒绝导入，避免项目看似恢复成功却已自动换成默认技能或第一个动作。生产浏览器验收已用根级原始 skill ID 缺口证明当前动作轴和敌人配置不会被覆盖。

活动 Project 的 `AzPrWorkbenchGameDataReference v1` 新增 actions 引用，记录实际技能 record、具体 variant、来源和 failure reason，并把动作引用纳入稳定 reference identity。compiler 使用同一 record 生成 Scenario action；`AzPrThreeValueMechanismContext` 升级为 v4，标准 generation contract 升级为 v7，Action、Hit、ThreeValueDelta 和 mechanics adapter request 都传播相同技能/变体引用。现有三值结果、倍率、动作时长和命中帧未改变。

阶段验收：75 个测试文件、424 条单元/组件测试通过；39 条 Workbench 主流程和 18 项 production preview 必需能力全部通过，生产报告结论为 `trial-ready`。生产引用审计为 112 个源码、108 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 360,059B gzip，全部 JavaScript 为 732,809B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 12.393ms、完整 simulation p95 为 27.843ms；120 动作浏览器首屏就绪为 1841ms。

下一阶段目标：阶段 8-X / P3 技能变体到 HP operands 的可信来源闭环。让当前已应用的角色攻击与动作倍率 operands 显式绑定 8-W 的 skill/variant reference identity，并在 compiler、generation 与 adapter evaluation 之间校验倍率值和来源路径一致；不一致时保留诊断而不能静默换来源。该阶段保持现有 HP 计算结果不变，不接入防御、抗性、暴击、装备或培养公式，也不补动作帧细节。

### 阶段 8-X P3 技能变体到 HP operands 的可信来源闭环（2026-07-12）

`AzPrWorkbenchGameDataReference v2` 为每个技能动作生成独立 action reference identity 和 skill/variant reference identity，并在 variant 中固定倍率原始值、解析倍率与来源字段。compiler 使用同一动作引用生成 `AzPrHpOperandSourceBinding v1`，绑定角色面板攻击、已选动作倍率、角色/技能/变体身份和来源路径；generation 的 `AzPrThreeValueMechanicsOperands v2` 与 adapter evaluation v4 逐层复核 identity、倍率、来源和乘积结果。

正常项目继续使用原 `round(baseAttack * actionMultiplier)`，HP、韧性和角色能量结果均未改变。人为篡改 skill/variant identity 时，runtime 仍保留原 generation delta，但 evaluation、invocation validation 和 summary 会明确记录 drift issue，不会静默切换到另一技能或倍率来源。本地草稿、JSON、分享链接和 PNG 四种载体继续恢复同一游戏数据引用与运行结果。本阶段没有接入防御、抗性、暴击、装备、奇波、灵子或动作帧公式。

阶段验收：75 个测试文件、425 条单元/组件测试通过；39 条 Workbench 主流程和 18 项 production preview 必需能力全部通过，生产报告结论为 `trial-ready`。生产引用审计为 113 个源码、109 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 360,769B gzip，全部 JavaScript 为 735,101B gzip，均在 370,000B/740,000B 预算内。180 动作编译 p95 为 18.063ms、完整 simulation p95 为 37.912ms；120 动作浏览器首屏就绪为 1872ms。

下一阶段目标：阶段 8-Y / P3 三轨 applied source identity 统一闭环。把 HP 已建立的可信来源模式扩展到当前已应用的显式角色能量事件和 validated toughness/self-energy sample，使每条 applied delta 都能区分正式来源绑定、兼容未绑定和来源漂移，并在 generation、runtime 与项目回放中保持一致。该阶段只绑定现有事件、capture 和 before/after 证据，不新增公式、不追测试期倍率，也不启用未确认培养效果。

### 阶段 8-Y P3 三轨 applied source identity 统一闭环（2026-07-12）

新增 `AzPrThreeValueAppliedSourceBinding v1`。显式角色能量变化现在固定动作、角色、时间、资源、变化值与原因；validated 韧性/能量 sample 固定 capture session、event、作用实体、Element/path、帧位和 before/after。它与 8-X 的 HP skill/variant binding 共用 `AzPrThreeValueMechanicsOperands v3` 来源字段，并贯通 generation、adapter evaluation、runtime invocation、state snapshot 和 projection summary。

每条 applied delta 现在明确分类为 `bound-ready / compatible-unbound / bound-drift`。正式 binding 的事件、capture、作用对象或数值发生漂移时，runtime 保留原 generation delta 并输出 issue code，不静默换来源；旧 first-vertical fixture 没有 8-W 身份时归入兼容未绑定，不冒充正式 binding，也不误报数据漂移。同一 Workbench 项目经本地草稿、JSON、分享链接和 PNG 回导后，三类来源 identity、proposal、三值曲线和日志保持一致。本阶段没有新增倍率、战斗公式、培养效果或 UI。

阶段验收：75 个测试文件、426 条单元/组件测试通过；39 条 Workbench 主流程和 18 项 production preview 必需能力全部通过，生产报告结论为 `trial-ready`。生产引用审计为 114 个源码、110 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 361,270B gzip，全部 JavaScript 为 737,474B gzip，仍在 370,000B/740,000B 预算内。180 动作编译 p95 为 13.433ms、完整 simulation p95 为 32.756ms；120 动作浏览器首屏就绪为 1694ms。

### 8-M 至 8-Y P2/P3 基线检查点（2026-07-12）

结论：8-M 至 8-Y 已形成可作为下一轮开发基线的运行时与项目回放链，但该基线表示合同稳定和来源可审计，不表示蓝色星原真实战斗机制已经完整复刻。mechanics profile、layer inputs、evaluation、有序 steps、state effect proposal、配置来源合同、profile catalog、game data catalog、技能/动作引用、HP operand binding 和三轨 applied source binding 已贯通 generation、runtime 与项目载体。

- 正式计算输入：角色面板 attack、已选动作倍率、显式角色能量事件、已验证韧性/能量 before-after sample；runtime 还正式读取 `stateBefore`、目标敌人和 energy owner，并只写入通过 proposal 验证的 HP、韧性和角色能量轨道。
- 来源/追踪/兼容诊断：配置和游戏数据 identity、profile 选择与 fallback、`bound-ready / compatible-unbound / bound-drift`、`source-value-identity` 兼容回退及 evidence/candidate 字段只负责追溯、门禁或旧项目兼容，不构成新公式输入。
- 明确未应用：敌人防御与抗性、等级换算、暴击与增伤、装备、奇波、灵子及其他培养效果、未验证动作削韧/命中充能和被动资源修正；这些层继续保持 `unapplied` 或 `appliedToCalculators = false`，取得稳定 AzPr 数据或可复现实战证据前不得接入。

与 Endaxis 的功能层级相比，当前项目已经具备多方案工作区、本地草稿、JSON、分享链接、PNG 四载体交换、回放一致性门禁，以及曲线、日志、三值详情、区段和方案对比。主要差距不在项目载体，而在配置与机制广度及复盘成熟度：Endaxis 已把角色、武器、装备、敌人和队伍配置连接到更完整的状态/效果模拟，并提供更成熟的伤害分析、命中详情、资源监控和战斗日志；本项目目前仍以三轨 preview 合同和未应用培养配置为主。

风险检查：四载体集成测试仍比较相同的配置/数据/profile identity、proposal、三轨来源 binding、曲线和日志，回放链可作为基线；未应用机制边界也由 profile policy、game data reference policy 和测试共同守住。当前高风险是全部 JavaScript gzip 为 737,474B，距离 740,000B 预算仅余 2,526B；同时 HP/applied source binding 及 catalog 周边已出现重复的 hash、number/text normalization、identity 和 diagnostics 组装，继续叠加合同会放大漂移与包体风险。

后续路线已调整：先用一个限时 8-Z 完成 production guard、applied source binding 审计、重复 identity/normalization/diagnostics 合并，并把全部 JavaScript gzip 恢复到不高于 733,000B；随后不插入其他 P2/P3 小阶段，直接进入 Stage 9 的 Endaxis 风格多轨时间轴与团队拓扑重构。

Stage 9 分为三个整块交付：9-A 固定 3 角色槽位，建立每角色动作主轴、奇波子轴、角色能量曲线、奇波能量曲线和敌人事件/HP/韧性组；9-B 让动作、命中节点和 8 条状态曲线共用同一时间坐标、缩放与横向滚动；9-C 收束为时间轴优先的紧凑工作台，配置和复盘进入侧栏。奇波及其他未确认培养效果继续 `unapplied`，Stage 9 不恢复公式考古或测试期倍率研究。

### 阶段 8-Z P0-P3 生产守门与余量恢复（2026-07-12）

新增独立 applied source binding 审计，并把它接入 production preview 前置守门与必需能力清单。审计构造同时覆盖 HP、韧性和角色能量的生产场景，要求三轨完整、`bound-drift = 0`，且所有 `compatible-unbound` 都具备明确兼容状态或诊断；当前结果为 3 条 `bound-ready`、0 条 drift、0 条 compatible-unbound。

共享 `contractValues` 收束来源合同重复的稳定 hash/serialize、数字与文本 normalization、skill variant source identity 和 code diagnostics。skill core 生产投影把连续的 label/value 来源 ID 数组无损压缩为起始 ID 与数量，读取端恢复原数组，完整来源文件和运行时 source identity 不变。三值公式、delta、曲线、日志和未应用机制边界均未修改。

阶段验收：75 个测试文件、426 条单元/组件测试，39 条 Workbench 主流程和 19 项 production preview 必需能力全部通过，生产报告继续为 `trial-ready`。生产引用审计为 115 个源码、111 个生产可达、4 个允许 test-only、0 个孤儿；数据投影审计全部一致。Workbench 主块为 352,439B gzip，全部 JavaScript 为 728,258B gzip，较 8-Y 减少 9,216B，达到 Stage 9 的预留目标。

下一阶段目标：Stage 9-A / Endaxis 风格时间轴数据与布局骨架。固定 3 个角色槽位，为每个角色建立动作主轴、关联奇波子轴、角色能量曲线和奇波能量曲线，另建敌人事件/状态轴、HP 曲线与韧性曲线；先交付 3 角色主轴 + 3 奇波子轴 + 1 敌人轴、6 条能量轴和敌人 HP/韧性共 8 条状态曲线的可见骨架，奇波效果继续 `unapplied`。

### Stage 9-A Endaxis 风格时间轴数据与布局骨架（2026-07-12）

Workbench 项目现固定为 3 个唯一角色槽位，并从同一项目元数据派生 3 个角色动作主轴、3 个角色关联奇波子轴、3 条独立角色能量曲线，以及敌人事件轴、HP 曲线和韧性曲线。奇波轨已连接角色配置但明确不进入 calculator；敌人事件与系统注释从插入、重叠诊断到显示均使用独立轨道。空曲线会从 0 到 30 秒轴末显示各自初始状态，角色能量、敌人 HP 和敌人韧性不再共用一条汇总轨。

三角色拓扑已进入默认草稿、配置实例和项目构建，五载体集成测试比较同一 `timelineTopology`，本地草稿、JSON、分享链接和 PNG 回导保持一致。现行生产预览在 1440px 桌面和 390px 窄屏验证 15 行标签/内容像素对齐、8 条全长曲线可见且无纵向重叠，并生成 `reports/m1b-six-energy-desktop.png` 与 `reports/m1b-six-energy-narrow.png`。

阶段验收：76 个测试文件、428 条单元/组件测试全部通过；20 项 production preview 通过，applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound；生产引用审计为 116 个源码、112 个生产可达、4 个允许 test-only、0 个孤儿，数据投影审计全部一致。Workbench 主块为 354,452B gzip，全部 JavaScript 为 730,287B gzip，低于 Stage 9 的 733,000B 目标线。

下一阶段目标：Stage 9-B / 曲线与动作统一时间坐标。把八条轨内基线升级为消费 runtime state curve points 的阶跃折线，动作、命中、状态点和折线共享同一缩放与横向滚动坐标；移动、复制或删除动作时只更新对应角色/奇波能量或敌人 HP/韧性断点，并用 30 秒长轴验证像素对齐。奇波效果继续 `unapplied`，不新增公式或恢复数值考古。

### Stage 9-B 曲线与动作统一时间坐标（2026-07-12）

八条轨内状态曲线现在直接消费标准 `runtimeOutputs.stateCurves`，不再用候选值或 UI 临时汇总重算状态。每条曲线从 runtime baseline 开始，按 applied delta 的 `timeMs / frameIndex` 和 state snapshot after 值生成水平保持、事件点垂直变化的阶跃折线；3 条角色能量按 `actorId`、3 条奇波能量按 `slotId / kiboId` 独立读取，敌人 HP 与韧性按 `trackKey` 分轨，未命中的轨道保持到轴末的完整水平线。固定轨道标签持续显示当前值与最大值，不随横向滚动离开视口。

动作块、伤害/状态点、阶跃断点和时间网格共用同一个百分比坐标及 track width。时间刻度栏与轨道 viewport 已双向同步 `scrollLeft`；在 30 秒轴和 2x 缩放下，资源动作从角色 1 切到角色 2 时只迁移角色 2 能量点，修改到 600F 后断点与动作起点保持 1px 内对齐，复制增加对应断点，删除后断点消失并恢复全长水平线。桌面与 760px 窄屏截图保存在 `reports/stage-9b-step-curves-desktop.png` 和 `reports/stage-9b-step-curves-narrow.png`。

阶段验收：76 个测试文件、430 条单元/组件测试及 39 条 Workbench 主流程全部通过；production preview 新增 9-B 的角色隔离、HP/韧性分轨、移动/复制/删除、缩放滚动和像素对齐场景。applied source 审计仍为 3 条 bound-ready、0 drift、0 compatible-unbound；生产引用审计 116 个源码、112 个生产可达、4 个允许 test-only、0 个孤儿，数据投影一致。Workbench 主块为 355,379B gzip，全部 JavaScript 为 731,219B gzip，继续低于 733,000B 目标线。

下一阶段目标：Stage 9-C / 时间轴优先的整页结构。以 Endaxis 的紧凑工作台信息层级为参照，让方案栏、三角色/奇波/敌人多轨时间轴和八条曲线成为桌面首屏主舞台；属性、配置、日志和复盘详情进入可切换侧栏或检查区，减少纵向卡片堆叠和重复摘要。该阶段先完成整页结构与响应式布局，再统一视觉细节，不新增公式或拆成碎片 UI 阶段。

### Stage 9-C 时间轴优先的整页结构（2026-07-12）

Workbench 现以时间轴为全宽首行，方案与主流程命令保持在其上方，动作库、运行复盘、属性和配置检查区统一退到二级区域。15 条轨道的默认高度和面板间距已收紧，存在重叠动作、效果区间或事件节点时仍按内容动态增高；运行结果阶段不再把复盘卡片提到时间轴之前。桌面 1440x900 可识别完整轨道归属；390px 窄屏保持固定身份列，时间内容在轴内滚动且无页面横向溢出。

生产预览新增 `stage-9c-timeline-first-workspace` 必需能力，验证桌面首屏、运行结果阶段顺序、窄屏区块分离和 12 行像素对齐；截图保存在 `reports/stage-9c-workbench-desktop.png` 与 `reports/stage-9c-workbench-narrow.png`。阶段验收为 76 个测试文件、430 条单元/组件测试、39 条 Workbench 主流程和 22 项 production preview 全部通过，报告为 `trial-ready`；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产引用和数据投影审计均通过。Workbench 主块为 355,434B gzip，全部 JavaScript 为 731,274B gzip，继续低于 733,000B 目标线。

下一阶段目标：Stage 10-A / 多轨编排实际编辑闭环。让角色动作轨、关联奇波轨和敌人事件轨通过同一编排入口完成合法拖入、移动、复制、删除、框选和撤销/重做，并让项目交换、runtime 重算和八条曲线同步更新。奇波及敌人事件仍只使用已确认来源，未确认效果继续 `unapplied`；阶段交付必须是完整编排能力，不拆成小按钮或样式任务。

### Stage 10-A 多轨编排实际编辑闭环（2026-07-12）

时间轴现提供统一编排入口，角色技能/切人/资源动作、奇波事件和敌人事件分别只能进入合法的角色动作轨、角色关联奇波轨和敌人事件轨。动作可在同类角色或奇波轨之间拖动并重绑归属，复制、删除、撤销/重做会立即重建 runtime；奇波事件是正式 tracking-only 动作，记录角色与当前奇波来源但不进入 calculator，不改变六条能量轴或敌人 HP/韧性。项目 schema 升级为 v16，本地草稿、JSON、分享链接和 PNG 均能恢复相同动作拓扑与模拟结果。

生产预览在 1440px 桌面和 760px 窄屏完成实际拖放、奇波跨角色重绑、敌人事件、撤销/重做、项目导出及轨道完整性检查，截图为 `reports/stage-10a-multitrack-desktop.png` 和 `reports/stage-10a-multitrack-narrow.png`。阶段验收为 77 个测试文件、435 条单元/组件测试、39 条 Workbench 主流程和 23 项 production preview 全部通过；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产引用审计为 117 个源码、113 个生产可达、4 个允许 test-only、0 个孤儿。Workbench 主块为 358,224B gzip，全部 JavaScript 为 734,059B gzip，低于 740,000B 生产硬上限。

下一阶段目标：Stage 10-B / 跨轨批量编排与长轴操作闭环。让跨角色动作轨、奇波轨和敌人轨的框选、批量移动/复制/删除、关系保持与撤销/重做成为一条完整工作流，并在 30 秒及更长轴、缩放滚动和五载体回放下保持动作、曲线与状态点一致；不新增公式或奇波效果。

### Stage 10-B 跨轨批量编排与长轴操作闭环（2026-07-12）

时间轴框选现可跨角色动作、奇波和敌人轨建立混合选择。同一角色拥有的动作与奇波事件可以作为一个原子批次同时平移并重绑到另一角色，角色技能会解析目标角色的合法技能，奇波事件进入目标角色关联奇波轨；包含敌人事件或多个来源角色的混合组不会被误换轨，但仍可整体平移、复制和删除。一次拖动只写入一个历史快照，组内动作关系与相对间隔保持，撤销/重做同步恢复全部轨道、时间和 runtime 曲线。

生产预览覆盖跨轨框选、角色动作与奇波整组换轨、混合敌人事件复制/删除、HP 曲线节点增减、关系复制、单次撤销/重做、30 秒轴 4x 缩放和滚动同步；桌面与窄屏截图为 `reports/stage-10b-batch-desktop.png` 和 `reports/stage-10b-batch-narrow.png`。方案复制、本地草稿、JSON、分享链接和 PNG 回放签名现同时比较动作拓扑、奇波来源、动作关系与 runtime outputs。阶段验收为 77 个测试文件、438 条单元/组件测试、39 条 Workbench 主流程和 24 项 production preview 全部通过；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产引用审计为 117 个源码、113 个生产可达、4 个允许 test-only、0 个孤儿。Workbench 主块为 358,826B gzip，全部 JavaScript 为 734,674B gzip，低于 740,000B 生产硬上限。

下一阶段目标：Stage 10-C / 统一帧游标与多轨状态复盘。让时间网格、动作/命中、八条状态曲线和日志共享一个 60fps 帧游标，在任意帧读取 3 个角色、3 个奇波的能量、敌人 HP/韧性和当前动作；缩放滚动、结果定位与编辑后刷新继续使用同一坐标，不接入新公式。

### Stage 10-C 统一帧游标与多轨状态复盘（2026-07-12）

时间网格、动作块、八条状态曲线断点和 runtime 日志现使用同一个 60fps 帧游标。点击空白网格可自由逐帧检查并清除过期结果焦点；点击动作定位动作起始帧，点击曲线断点或三值日志定位准确 runtime event 帧。轨道标签和八个曲线游标点同步显示该帧的 3 个角色、3 个奇波能量及敌人 HP/韧性，编辑动作起始帧后，游标位置保持不变而该帧状态响应式重算。顶部把手支持拖动和方向键逐帧移动，全高线不会遮挡同帧动作或断点；4x 缩放会自动滚动到所选帧并保持刻度、轨道、断点与游标对齐。

生产预览覆盖角色 2 独立能量阶跃、动作编辑前后同帧状态刷新、日志反向定位、敌人 HP 定位、游标拖动、4x 缩放滚动同步和窄屏无溢出；桌面与窄屏截图为 `reports/stage-10c-cursor-desktop.png` 和 `reports/stage-10c-cursor-narrow.png`。阶段验收为 77 个测试文件、440 条单元/组件测试、39 条 Workbench 主流程和 25 项 production preview 全部通过；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产引用审计为 117 个源码、113 个生产可达、4 个允许 test-only、0 个孤儿。Workbench 主块为 360,466B gzip，全部 JavaScript 为 736,281B gzip，低于 740,000B 生产硬上限。

下一阶段目标：Stage 10-D / 播放控制与区段复盘。基于统一帧游标补齐播放/暂停、逐帧移动、速度与 cycle 区段循环，让动作、八条状态曲线和日志随时间连续复盘；播放状态保持瞬态，不改项目 schema，不新增公式或未确认机制。

### Stage 10-D 播放控制与区段复盘（2026-07-12）

统一 60fps 帧游标现具备完整播放控制：可播放/暂停、前后逐帧、切换 0.5x/1x/2x 速度，并在全轴与当前 cycle 区段之间切换。全轴播放抵达轴末会停在末帧；区段模式使用选中 section 的 `[startFrame, endFrame)` 范围，向前/向后逐帧和连续播放都会在首尾稳定回绕。播放时动作块当前态、三角色能量、敌人 HP/韧性及事件/runtime 日志的当前帧高亮同步移动；手动点击动作、网格、曲线或日志会立即暂停并接管游标。

播放时钟使用 `requestAnimationFrame` 按项目 fps 与速度累计整帧，暂停、项目切换、重置和组件卸载都会取消待执行帧。播放速率、范围模式和运行状态全部是瞬态视图状态，不写入本地草稿、JSON、分享链接或 PNG，cycle boundary 本身仍沿用既有 v16 项目合同。生产预览覆盖全轴播放/暂停、2x 速度、日志随帧高亮、区段首尾逐帧与连续循环；桌面与窄屏截图为 `reports/stage-10d-playback-desktop.png` 和 `reports/stage-10d-playback-narrow.png`。

阶段验收为 77 个测试文件、443 条单元/组件测试、39 条 Workbench 主流程和 26 项 production preview 全部通过；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产引用审计为 117 个源码、113 个生产可达、4 个允许 test-only、0 个孤儿。Workbench 主块为 362,328B gzip，全部 JavaScript 为 738,352B gzip，仍低于 740,000B 硬上限，但仅余 1,648B。

下一阶段目标：Stage 10-E / 生产余量与长轴播放性能收口。优先把总 JS gzip 恢复到 735,000B 以下，并为长轴连续播放、缩放滚动、暂停和卸载清理补性能守门；不新增公式、机制或碎片 UI，完成后再进入下一块 Endaxis 功能差距。

### Stage 10-E 生产余量与长轴播放性能收口（2026-07-12）

生产 `workbench-skill-core.json` 升级为内部 schema v2。生成投影不再为 1,000 个规范等级行重复保存 `level/levelIndex`，单一 subSkill 技能不再逐等级重复 `subSkillId`；交叉校验默认 `matched + labels/values true` 由读取层恢复，只有 2 条真实 mismatch 继续显式保存。完整 `skill-logic-index.json`、`skill-level-crosscheck.json` 和来源证据均未删减，数据投影审计继续逐字段比较生成结果，等级 1/12、逻辑差异和 mismatch 测试证明解析结果不变。

core 文件从 1,355,407B 降至 1,080,871B，Workbench 主块从 362,328B gzip 降至 356,816B，总 JavaScript 从 738,352B 降至 732,840B，恢复 7,160B 余量。生产硬门槛同步从 740,000B 收紧为 735,000B，后续不能重新吃掉本阶段余量。

长轴守门现同时覆盖运行时和浏览器。180 动作本机 5 次测量的 compile p95 为 14.484ms、simulation p95 为 32.007ms、总 p95 为 44.779ms，峰值 heap 158.26MiB。120 动作浏览器首屏为 1769ms；在 4x 缩放、2x 速度下游标从 711F 推进到 811F，轨道自动滚动 198px，刻度保持同步；暂停后帧位稳定，离开 Workbench 后 rAF 审计为 requested 83、canceled 2、active 0。报告为 `reports/long-axis-benchmark.json`、`reports/long-axis-browser-benchmark.json` 和 `reports/bundle-composition.json`。

阶段验收为 77 个测试文件、443 条单元/组件测试、39 条 Workbench 主流程和 26 项 production preview 全部通过；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound，生产数据投影、生产引用与新 735KB 包体门禁全部通过。本阶段没有改项目 schema、三值公式、曲线结果或用户可见机制。

下一阶段目标：Stage 11-A / 时间窗口与角色贡献分析闭环。基于全轴或当前 cycle 区段的 applied runtime transactions，按角色、动作和 HP/韧性/能量聚合，并允许从贡献项定位动作/事件回到编辑；不建立第二套公式，不混入候选值或未应用培养效果，也不把阶段拆成统计标签小修补。

### Stage 11-A 时间窗口与角色贡献分析闭环（2026-07-12）

循环复盘已升级为始终可用的时间窗口贡献分析。无 cycle boundary 时可直接查看全轴；存在边界时可在全轴和各循环区段之间切换。同一批 `runtimeOutputs.hitTransactions.transactions` 按角色与动作聚合敌人 HP、韧性和各角色独立能量，角色归属遵循动作 actor 与 energy owner，不重新计算 delta，也不读取 candidate、装备、奇波或灵子等未应用来源。

每个动作贡献保留首个 applied transaction 的 state point 与帧锚点。点击定位会同步选中时间轴动作、runtime 曲线点和日志，将统一帧游标移动到准确事件帧，并把属性区聚焦到该动作继续修改。桌面时间轴仍是首屏主舞台；390px 窄屏下角色五列表无裁切，动作明细使用局部横向滚动。视觉证据为 `reports/stage-11a-contribution-desktop.png` 与 `reports/stage-11a-contribution-narrow.png`。

阶段验收：77 个测试文件、443 条单元/组件测试，39 条 Workbench 主流程和 27 项 production preview 全部通过，生产报告为 `trial-ready`。120 动作浏览器首屏为 1867ms，2x 播放推进 113F、自动滚动 327px，卸载后活动 rAF 为 0；180 动作 compile/simulation p95 分别为 24.542ms/50.65ms。applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound；总 JavaScript 为 733,513B gzip，低于 735,000B 硬门槛。

下一阶段目标：Stage 11-B / 时间窗口方案对比与差异定位。复用现有双方案 runtime outputs 和 Stage 11-A 窗口聚合，在全轴或同一 cycle 区段比较角色、动作及三值贡献，并从差异项定位回当前或基准方案来源；不建立第二套公式，不接入未确认机制，也不拆成碎片统计 UI。

### Stage 11-B 时间窗口方案对比与差异定位（2026-07-12）

方案对比已改为直接消费当前与基准两侧的 `AzPrContributionWindowProjection`。用户可在全轴或双方共有的同序 cycle 区段切换，比较总体指标、三角色 HP/韧性/独立能量贡献、动作贡献和效果覆盖。比较层不再维护一套平行的动作/角色统计；所有差值均由两份 applied runtime window 结果相减，窗口只筛选交易，不重新生成 delta。无 boundary 时只显示全轴；任一侧缺失的区段会标记为不可比较，不会回退后伪装成目标区段。

动作差异同时携带两侧的 state point 与 frame。当前侧可直接关闭对话框并定位原轴的动作、曲线、日志和属性编辑；工作区基准侧会切换到对应方案后定位。快照、预设或导入项目基准没有活动工作区时，会以独立方案加入当前工作区再定位，原方案不被覆盖。桌面和 390px 窄屏视觉证据为 `reports/stage-11b-comparison-desktop.png` 与 `reports/stage-11b-comparison-narrow.png`；窄屏窗口栏完整同屏，长指标改为单列且无文本重叠，动作表保留局部横向滚动。

阶段验收：77 个测试文件、447 条单元/组件测试，39 条 Workbench 主流程和 28 项 production preview 全部通过，生产报告为 `trial-ready`。120 动作浏览器首屏为 2127ms，2x 播放推进 106F、自动滚动 332px，卸载后活动 rAF 为 0；180 动作 compile/simulation p95 分别为 18.663ms/39.441ms。生产引用审计仍为 117 个源码、113 个生产可达、4 个允许 test-only、0 个孤儿；applied source 审计保持 3 条 bound-ready、0 drift、0 compatible-unbound。总 JavaScript 为 734,625B gzip，低于 735,000B 硬门槛，但仅余 375B。

下一阶段目标：Stage 11-C / 多维复盘生产余量与长轴比较收口。把总 JS gzip 恢复到约 733,000B，并为双 120 动作方案的窗口切换、贡献聚合和来源定位建立浏览器性能守门；优先收束重复投影字段和按需计算边界，不放宽预算、不新增公式或碎片 UI。

### Stage 11-C 多维复盘生产余量与长轴比较收口（2026-07-12）

生产 `workbench-skill-core.json` 升级为内部 schema v3：80 个 12 级技能的 label/value ID 等差范围改由技能级序列描述，等级行只保留例外计数；读取层仍恢复与完整 `skill-level-crosscheck.json` 一致的每级 ID 和交叉校验结果。core 文件从 1,080,871B 降至 921,175B，总 JavaScript gzip 从 734,625B 降至 721,642B，在 735,000B 硬门槛下恢复 13,358B 余量。项目仍为 v16，runtime、calculator、三值结果和用户交互均未改变。

新增双 120 动作方案浏览器守门：初次就绪 2142ms、打开比较 418ms、全轴 120 条和 cycle 60 条动作贡献、窗口切换 246ms、基准动作来源定位 2093ms，全部满足既定预算；离开 Workbench 后比较与对话框均清理。阶段验收为 77 个测试文件、447 条单元/组件测试，39 条 Workbench 主流程和 28 项 production preview 全部通过；180 动作 compile/simulation p95 为 16.901ms/40.680ms。生产数据、生产引用、bundle 和 applied source 审计全部通过，applied source 保持 3 条 bound-ready、0 drift、0 compatible-unbound。

下一阶段目标：Stage 12-A / 分析快照与报告导出闭环。把当前或 A/B 贡献窗口输出为版本化 JSON 分析快照，保留项目、方案、窗口、动作、角色、三值指标与 applied source identity，并支持回读校验和来源定位；不建立第二套计算、不接入未应用机制，也不继续补碎片 UI。

### Stage 12-A 分析快照与报告导出闭环（2026-07-12）

时间窗口贡献与 A/B 方案比较现可导出 `workbench-analysis-report` v1 JSON。报告冻结当前 `AzPrContributionWindowProjection` 或 `AzPrWorkbenchScenarioComparison`，同时记录项目/方案/窗口 identity、动作 `statePointId/frameIndex`，以及每条 applied hit transaction 的 `transactionId/actionId/sourceDeltaIds` 和三值 delta；对应方案草稿随来源一起保存。报告明确声明只读取 applied runtime outputs，不进入 calculator，candidate 与 unapplied 来源不会被提升为分析输入。

统一导入/拖放入口会在项目与 runtime capture 分流之外识别分析报告，验证 schema、计算边界、来源草稿、动作引用和 applied source binding 后打开独立报告视图，不覆盖当前工作区。用户可查看冻结指标与动作差异，也可把当前或基准来源恢复为新的独立方案，并定位到报告记录的动作、runtime state point 和帧。桌面与 390px 窄屏证据为 `reports/stage-12a-analysis-report-desktop.png` 和 `reports/stage-12a-analysis-report-narrow.png`。

阶段验收为 79 个测试文件、452 条单元/组件测试，39 条 Workbench 主流程和 29/29 项必需 production preview 能力全部通过，报告继续为 `trial-ready`。生产引用审计为 119 个源码、115 个生产可达、4 个允许 test-only、0 个孤儿；applied source 保持 3 条 bound-ready、0 drift、0 compatible-unbound。总 JavaScript 为 727,325B gzip，报告视图独立异步 chunk 为 2,705B gzip；180 动作 compile/simulation p95 为 15.229ms/36.416ms，120 动作首屏 1765ms，双 120 动作比较打开 543ms、窗口切换 352ms、来源定位 2481ms，均在既定预算内。

下一阶段目标：Stage 12-B / 分析报告 PNG 与元数据回导闭环。把同一版本化报告渲染为可交付 PNG 并嵌入元数据，支持从 PNG 回读、验证和来源定位；复用 Stage 12-A 与既有 PNG 工具，不新增计算、不改变项目 v16 或三值边界。

### Stage 12-B 分析报告 PNG 与元数据回导闭环（2026-07-12）

分析报告现使用统一查看与导出面板：当前贡献窗口或 A/B 比较先生成并验证同一份 `workbench-analysis-report` v1，再由用户选择 JSON 或 PNG。PNG 导出复用 `snapdom` 懒加载和既有 PNG tEXt/CRC 工具，捕获完整报告元素而非当前视口；导出模式固定 1120px 内容宽度并隐藏 JSON/PNG、关闭、打开来源和动作定位控件，因此成品只保留标题、验证摘要、来源、窗口指标与动作数据。

新增 `workbench-analysis-report-png` v1 元数据。完整报告经共享 UTF-8 base64url 编码写入独立 `PromiliaAxisAnalysisReport` tEXt chunk；统一文件接收器会先识别项目 PNG，再识别报告 PNG，二者不会互相误导入。报告 PNG 回读后再次执行 Stage 12-A 的 schema、来源、动作和 applied source identity 校验，再打开报告并允许恢复来源方案和 runtime 定位。视觉证据为 `reports/stage-12b-analysis-report.png`、`reports/stage-12b-analysis-report-dialog-desktop.png` 与 `reports/stage-12b-analysis-report-dialog-narrow.png`。

阶段验收为 80 个测试文件、455 条单元/组件测试，39 条 Workbench 主流程和 30/30 项必需 production preview 能力全部通过，报告继续为 `trial-ready`。生产引用审计为 121 个源码、117 个生产可达、4 个允许 test-only、0 个孤儿；applied source 保持 3 条 bound-ready、0 drift、0 compatible-unbound。总 JavaScript 为 728,193B gzip，报告视图异步 chunk 为 2,999B gzip；180 动作 compile/simulation p95 为 20.028ms/40.299ms，120 动作首屏 2040ms，双 120 动作比较打开 548ms、窗口切换 326ms、来源定位 2403ms，均满足预算。

下一阶段目标：Stage 12-C / 分析报告可复现性审计。使用当前游戏数据、profile 和标准 runtime 重放报告来源，对冻结窗口或比较输出给出 exact、drift、incompatible 结论及最小差异定位；不覆盖原报告、不新增公式，也不把审计结果当作 calculator 输入。

### Stage 12-C 分析报告可复现性审计（2026-07-13）

分析报告现在会自动执行只读可复现性审计。审计从已验证报告内取出每个 `scenarioDraft`，经当前生产 `createWorkbenchProject -> compileProject -> simulateScenario` 链重放，再复用 `projectCycleSections` 或 `projectWorkbenchScenarioComparison` 重建报告指定窗口；没有平行模拟器或报告专用公式。profile 与游戏数据兼容性、来源数量和窗口可用性先作为门禁，失败时返回 `incompatible`，不会使用 fallback 结果伪装可比较。

新增 `AzPrWorkbenchAnalysisReportReproducibilityAudit v1`。审计逐字段比较冻结 `analysis`、`appliedSourceBindings` 与 `summary`：完全一致为 `exact`；可重放但输出变化为 `drift`，并返回总差异数及最多 12 条字段路径、冻结值和当前值；无法精确解析来源则为 `incompatible` 并记录原因和失败角色。报告查看器直接展示结论与差异，但审计声明 `writesProjectState: false`、`overwritesFrozenReport: false`、`appliedToCalculators: false`，导入报告不会替换当前工作区。

桌面与 390px 窄屏视觉证据为 `reports/stage-12c-analysis-reproducibility-desktop.png` 和 `reports/stage-12c-analysis-reproducibility-narrow.png`。阶段验收为 81 个测试文件、459 条单元/组件测试，39 条 Workbench 主流程和 31/31 项必需 production preview 能力全部通过，报告继续为 `trial-ready`。生产引用审计为 122 个源码、118 个生产可达、4 个允许 test-only、0 个孤儿；applied source 保持 3 条 bound-ready、0 drift、0 compatible-unbound。总 JavaScript 为 731,359B gzip，低于 733,000B 阶段硬目标；180 动作 compile/simulation p95 为 20.028ms/40.299ms，120 动作首屏 2040ms，双 120 动作比较打开 548ms、窗口切换 326ms、来源定位 2403ms，均满足预算。

原定 Stage 13-A 实测校准不再继续；其当前 WIP 已完整封存在本地分支 `deferred/stage-13a-calibration`（提交 `db50c52`），M1 完成前不合并。主线改为 **M1 / Endaxis 级核心排轴体验**：首先完成 M1-A 时间轴信息架构与视觉身份，随后完成 3 人/奇波/敌人配置、拖入动作到 6 条能量与敌人 HP/韧性共 8 条曲线变化、可展示默认方案与完整回放验收。Stage 11/12 分析、比较和报告保留为二级高级能力，不再占用首屏主路径；M1 不新增公式、数值考古、校准或报告合同。

### M1-A 时间轴信息架构与视觉身份（2026-07-13）

Workbench 首屏现以同轴多轨时间轴为主：顶栏只保留高频命令，项目交换与高级能力进入二级菜单；3 个角色身份、3 条奇波子轨、6 条能量曲线及敌人事件/HP/韧性在 1440x900 内完整可读，检查器默认收起并以覆盖层打开。390x900 下身份列保持固定，30 秒时间内容在时间轴内部滚动，页面本身无横向溢出。Promilia 与 Endaxis 对照图保存在 `reports/m1a-workbench-desktop.png`、`reports/m1a-workbench-narrow.png` 和 `reports/m1a-endaxis-reference.png`。阶段验证为 81 个测试文件、460 条测试、M1-A 桌面/窄屏 Playwright、生产构建与引用审计全部通过；Workbench 主块 352,377B gzip，总 JavaScript 734,033B gzip，低于 735,000B 预警线和 740,000B 硬门槛。

下一阶段目标：M1-B / 3 人队与奇波配置闭环。让三个唯一角色槽、各自奇波和敌人选择真正驱动头像、动作库、轨道身份、初始 HP/韧性及配置实例，并保持方案复制、本地草稿、JSON、分享链接和 PNG 回放一致；未确认效果继续 `unapplied`，不研究测试期最终倍率。

### M1-B 3 人队、奇波与六能量轴配置闭环（2026-07-13）

Workbench 现把 3 个角色槽、各自奇波和敌人选择直接连接到时间轴身份与运行时状态。每个角色拥有独立角色能量轴，每只绑定奇波拥有独立奇波能量轴，总计 6 条能量轴；加上敌人 HP 与韧性后，首屏共显示 8 条同轴状态曲线。点击任意角色、奇波或所属能量轴会打开对应配置，点击敌人组会打开敌人选择与初始状态配置；动作库同步显示当前角色绑定的奇波。

奇波能量当前使用 tracking-only 基线：每个槽位独立、初始值为 0、全长保持平线、`appliedToCalculators = false`。本阶段没有新增奇波公式或伪造能量事件。拓扑和 runtime outputs 已进入方案复制、本地草稿、JSON、分享链接与 PNG 的一致性比较；桌面和窄屏证据为 `reports/m1b-six-energy-desktop.png` 与 `reports/m1b-six-energy-narrow.png`。

阶段验收为 81 个测试文件、460 条单元/组件测试和 32/32 项 production preview 全部通过；生产引用审计为 123 个源码、119 个生产可达、4 个允许 test-only、0 个孤立，applied source 保持 3 条、0 drift、0 compatible-unbound。Workbench 主块为 354,059B gzip，总 JavaScript 为 735,885B gzip：超过 735,000B 预警 885B，但仍低于 370,000B/740,000B 发布硬门槛。M1 期间不为该预警单独拆出包体阶段。

下一阶段目标：M1-C / 拖入动作到曲线变化的核心闭环。让角色、奇波和敌人动作从动作库进入合法轨道后响应式编译，并在准确帧更新所属角色能量、已确认的奇波能量或敌人 HP/韧性；未确认奇波效果继续保持平线，不接入新公式。

### M1-C 动作库到运行时曲线核心闭环（2026-07-13）

Workbench 桌面现把动作库与多轨时间轴并排显示。用户可从当前角色动作库直接拖入技能或资源动作，也可拖入已绑定奇波事件和敌人事件；拖放会校验合法轨道、按 60fps 帧吸附，并进入既有标准插入、编译和模拟路径。移动、合法跨轨、复制、删除、撤销/重做后，动作块、命中/状态点、运行日志和曲线断点会同步刷新。

3 条角色能量轴和 3 条奇波能量轴保持六个独立所有者。验收场景中，角色 2 的资源动作只改变角色 2 能量；移到角色 3 后断点只迁移到角色 3。已应用技能同步改变敌人 HP；奇波事件和敌人事件可以编排，但未确认的奇波能量、敌人 HP/韧性效果仍保持 tracking-only 或 unapplied，不伪造曲线变化。JSON 导出、重置和回导恢复相同轨道归属及运行时结果。

阶段验收：82 个测试文件、463 条单元/组件测试全部通过；33/33 项 production preview 必需能力全部通过，报告为 `trial-ready`。生产引用审计为 123 个源码、119 个生产可达、4 个允许 test-only、0 个孤立；生产数据和 applied source 审计通过，applied source 为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 354,995B gzip，总 JavaScript 为 736,813B gzip，低于 370,000B/740,000B 硬门槛但高于 735,000B 预警线。桌面和窄屏证据为 `reports/m1c-library-runtime-desktop.png` 与 `reports/m1c-library-runtime-narrow.png`。

下一阶段目标：M1-D / 可展示默认方案与里程碑验收。提供明确标注的 3 人示例方案，包含多角色动作、至少一个奇波动作/事件、敌人事件和当前正式 applied 或明确 preview 的可见阶跃；随后完成五载体主流程、桌面/窄屏视觉和包体验收并停止，不自动创建 M2 或新校准阶段。

### M1-D 可展示默认方案与里程碑验收（2026-07-13）

首次打开 Workbench 现在直接进入“示例方案 · 预览数据”：3 个角色均有动作，角色 2 有独立资源阶跃，同时包含奇波事件、敌人事件、当前 raw preview 的 HP 变化和明确标注为 preview 的韧性变化。每个角色和每只奇波分别拥有自己的能量轴，共 6 条能量轴；加上敌人 HP 与韧性，时间轴同屏显示 8 条状态曲线。未确认奇波效果继续 `tracking-only / unapplied`，没有新增公式或把示例数值冒充正式机制。

示例已覆盖移动、复制、删除、方案复制、本地草稿、JSON、分享链接与 PNG 回放。验收结果为 83 个测试文件、464 条单元/组件测试，39/39 条 Workbench 主流程和 34/34 项 production preview 必需能力通过；生产引用、数据投影和 applied source 审计通过。Workbench 主块为 355,856B gzip，总 JavaScript 为 737,679B gzip：低于 370,000B/740,000B 硬门槛，但高于 735,000B 预警线。桌面、窄屏首屏和窄屏完整时间轴证据为 `reports/m1d-demo-desktop.png`、`reports/m1d-demo-narrow.png` 与 `reports/m1d-demo-narrow-timeline.png`。

下一阶段目标：按产品指令停在 M1 结束点，等待新的主线定义；不自动创建 M2、Stage 14、校准、报告或公式研究阶段。若后续继续，包体预警是首个工程风险，但只有超过 740,000B 发布硬门槛时才需要专门优化。

### M1 六能量轴运行时一致性收口（2026-07-13）

六条能量轴现由同一标准 `runtimeOutputs.resourceCurves` 合同完整审计：角色与奇波分别记录曲线数和事件点数，一致性检查按两类所有者的合计点数验证 summary、output contract 与 consumer，并把奇波状态点纳入统一运行时引用检查。当前奇波仍是 `tracking-only / unapplied` 零点曲线，本次没有新增能量公式或改变任何三值结果。

验收覆盖 83 个测试文件、464 条单元/组件测试；全套首轮有 2 条 Workbench 用例因 5 秒上限超时，单独重跑均通过且无断言差异。生产构建、applied source 审计和 34/34 项 production preview 通过；Workbench 主块 356,117B gzip，总 JavaScript 737,936B gzip，仍低于 370,000B/740,000B 发布硬门槛。

下一阶段目标保持不变：停在 M1 产品决策点；后续主线需在真实蓝原机制接入、动作/时序内容完整性或试用发布之间明确选择，不自动恢复校准或公式考古。

### M1 六能量轴资源语义收口（2026-07-13）

3 条角色能量轴继续跟踪各角色自身 SP；3 条奇波能量轴现明确跟踪各自绑定奇波的终极技能就绪进度，六个资源所有者互不合并。AzPr Lua 战斗界面通过 `PetUltimateCdTime()` 读取 `cdTime / totalTime`，并在 `cdTime <= 0` 时判定奇波技能可用；定向导出的 `skill_control_500001*` 和 `Element/Pet/500001` 证明动作与 Element 资源可完整读取，但尚未提供可稳定映射到每只奇波的 `totalTime` 来源。

`AzPrKiboEnergyRuntimeCurves` 升级为 v2，在既有曲线上记录 `pet-ultimate-readiness` 语义、观测 API、字段单位和来源状态。当前 0 基线与平线结果完全不变，仍为 `tracking-only / unapplied`，不会进入三值 calculator。Extractor 证据报告位于 `C:\Codex\AzPr Extractor\outputs\axis-pet-500001-skill-control-export-report.json` 与 `axis-pet-500001-element-export-report.json`。

阶段验收：83 个测试文件、464 条单元/组件测试一次通过，34/34 项 production preview 通过；生产引用、数据投影与 applied source 审计均通过，applied source 仍为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 356,481B gzip，总 JavaScript 为 738,311B gzip，低于 370,000B/740,000B 硬门槛但仍高于 735,000B 预警线。

下一阶段目标：优先补齐奇波动作库的数据完整性，把 `pet.json` 的 signature/break/fixed skill 与已导出的 Skill Control 时长、行为节点稳定映射到可编排动作；奇波资源变化只有在找到可复现的 `totalTime` 或正式 runtime 输入后才接入，继续禁止猜测冷却数值。

### M1 奇波动作库真实数据收口（2026-07-14）

Workbench 现为全部 122 只奇波提供 3 个可编排动作，共 366 个动作槽、306 个唯一展示技能：特性技来自 `signatureSkillList`，主动技来自展示用 `skillList`，合击技来自 `breakSkillList`；内部 `fixedSkillList` 只保留为来源追踪，不冒充用户动作。动作库显示真实技能 ID、名称与经源帧率换算到 Workbench 60fps 时间坐标的持续帧数，并可直接拖入所属奇波轨。

完整来源与时序保存在 `kibos.json`；生产 Workbench 按需加载精简的 `workbench-kibo-action-catalog.json`。真实奇波动作进入项目后会在动作块、compiler、sim log 和五载体回放中保留 `skillId / name / eventType / duration / timingSource`。效果边界不变：所有奇波动作仍为 `tracking-only / unapplied`，3 条奇波能量轴保持独立零值平线，不会误写 3 条角色能量轴或敌人 HP/韧性。

阶段验收为 83 个测试文件、465 条单元/组件测试和 34/34 项 production preview 全部通过；生产引用审计为 124 个源码、120 个生产可达、4 个允许 test-only、0 个孤立，生产数据与 applied source 审计通过。Workbench 主块为 357,654B gzip，总 JavaScript 为 739,470B gzip，仍低于 370,000B/740,000B 发布硬门槛，但仅余 530B；新增奇波目录作为静态资源按需读取，没有进入主 JS 包。桌面与窄屏证据为 `reports/m1c-library-runtime-desktop.png` 与 `reports/m1c-library-runtime-narrow.png`。

下一阶段目标：M1 核心动作身份可视化。把角色与奇波动作的真实图标、动作类型、名称和已确认时长统一贯通动作库、时间轴块、检查器与项目回放，让 3 人/3 奇波编排在首屏更接近 Endaxis 的可读层级；继续保持 6 条能量轴独立，不接入未确认奇波效果、冷却值或测试期公式。

### M1 核心动作身份可视化（2026-07-14）

角色与奇波动作现在使用同一套可视身份：动作库显示官方技能图标、名称、类型和已确认 60fps 时长；拖入后，时间轴块与检查器继续显示同一身份；复制、本地草稿、JSON、分享链接和 PNG 回放后仍能恢复。资源同步脚本从 AzPr Extractor 的官方技能图标目录发布 226 个唯一图标，覆盖全部可编排角色动作和 366 个奇波动作；5 个未找到图标的原始记录均为不可编排的被动/测试技能，不形成用户动作缺口。

本阶段没有改变运行时数值：3 个角色与 3 个奇波仍各自拥有独立能量轴，六条能量轴不合并；未确认奇波效果、冷却值、装备效果和公式继续 `unapplied`。验收为 85 个测试文件、469 条单元/组件测试与 34/34 项 production preview 全部通过；生产数据、生产引用和 applied source binding 审计通过，applied source 保持 3 条、0 drift、0 compatible-unbound。Workbench 主块为 358,102B gzip，总 JavaScript 为 739,928B gzip，低于 370,000B/740,000B 发布硬门槛。桌面和窄屏证据为 `reports/m1c-library-runtime-desktop.png` 与 `reports/m1c-library-runtime-narrow.png`。

下一阶段目标：M1 动作事件定位与复盘可读闭环。让动作块、命中节点、资源节点和曲线断点共享动作身份与准确帧定位，用户从任一节点都能查看对应三值详情、返回动作修改并看到响应式刷新；继续保持六条能量轴独立，不新增公式、校准或碎片提示阶段。

### M1 动作事件定位与复盘可读闭环（2026-07-14）

时间轴现直接把标准 `runtimeStatePointContexts` 按动作和准确帧聚合为命中或资源事件节点。用户点击节点即可把统一帧游标移动到对应 60fps 帧，并在既有检查器查看该事件关联的 HP、韧性和能量变化；从详情回到源动作修改起始帧后，事件节点、曲线断点、日志、帧游标和详情会同步刷新。旧的 projection 圆点及分析面板逐段原始伤害列表已移除，避免同一运行时结果出现两套定位入口。

本阶段没有改变计算结果、项目载体或机制边界。3 个角色和 3 个奇波仍各自拥有独立能量轴，共 6 条能量轴；奇波能量继续保持 `tracking-only / unapplied`。验收为 85 个测试文件、470 条单元/组件测试、34/34 项必需 production preview 能力和 35/35 条 Playwright 测试全部通过；applied source 为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 357,977B gzip，总 JavaScript 为 739,780B gzip，低于 370,000B/740,000B 发布硬门槛。桌面与窄屏证据为 `reports/m1-runtime-event-timeline-desktop.png`、`reports/m1-runtime-event-timeline-narrow.png`、`reports/m1-runtime-event-review-desktop.png` 与 `reports/m1-runtime-event-review-narrow.png`。

下一阶段目标：M1 试用工作流 checkpoint。按真实用户视角完整走查默认方案、事件定位、三值复盘、回源编辑和五载体恢复，只选择一个最影响试用的完整流程阻塞项继续处理；不新增公式、校准、报告载体或碎片 UI。

### M1 试用工作流 checkpoint：相邻事件准确定位（2026-07-14）

真实桌面走查发现默认 30 秒示例中，同一动作的 `0F` 与 `36F` 命中节点在默认缩放下发生像素重叠，用户点击早帧节点会实际落到后绘制的晚帧节点。时间轴现按事件间距和当前缩放为同轨相邻节点自动分层；放大后有足够横向空间时可重新共用层级，因此不会永久增加轨道高度。实际浏览器已验证 `36F -> 0F` 往返点击分别定位到 `0s36f` 与 `0s0f`，帧游标、选中态和三值详情一致。

本阶段没有新增 runtime、项目或数值合同，3 个角色与 3 个奇波仍保留 6 条独立能量轴。验收为 85 个测试文件、471 条单元/组件测试、34/34 项必需 production preview 能力和 35/35 条 Playwright 测试全部通过；生产引用、数据投影及 applied source 审计通过，applied source 仍为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 358,023B gzip，总 JavaScript 为 739,826B gzip，仍低于发布硬门槛。

下一阶段目标：M1 同屏复盘不离轴闭环。点击时间轴事件后应在侧边检查器查看准确帧和三值详情，同时保持时间轴在当前视口，不再自动跳到下方旧分析区；回源编辑和返回刷新结果也应保留时间轴上下文。该阶段只处理主流程定位，不新增公式、校准或分析合同。

### M1 同屏复盘不离轴闭环（2026-07-14）

时间轴事件、侧边三值详情、源动作编辑和刷新结果现可在同一轴视口内往返。事件日志同步只滚动日志容器，侧边详情只重置检查器自身滚动位置，不再调用会拖动整个文档的定位行为。实际桌面浏览器验证 `事件 0F -> 编辑到 24F -> 返回刷新结果` 全程保持页面滚动位置不变，帧游标、事件节点和三值详情同步定位到刷新后的 `24F`。

本阶段没有新增项目、runtime 或 calculator 合同。3 个角色与 3 个奇波继续分别拥有自己的能量轴，共 6 条独立能量轴；奇波能量继续保持 `tracking-only / unapplied`。验收为 85 个测试文件、471 条单元/组件测试和 35/35 项 production preview 全部通过；生产引用、数据投影和 applied source 审计通过。Workbench 主块为 358,148B gzip，总 JavaScript 为 739,949B gzip，低于 370,000B/740,000B 发布硬门槛，但已超过 735,000B 预警线且仅余 51B。

下一阶段目标：M1 试用发布主流程验收。使用默认示例在真实浏览器完成“换人/绑奇波/选敌人 -> 拖入动作 -> 同轴复盘 -> 回源编辑 -> 保存与项目恢复”，只选择仍会阻断完整用户任务的问题处理；不新增公式、校准、报告合同或碎片 UI。

### M1 试用发布主流程验收（2026-07-14）

真实生产浏览器从默认示例完成了换人、绑定新奇波、拖入新动作、点击同轴事件复盘、回源修改帧、保存重载和 JSON 恢复。走查发现槽位 3 已有动作在角色替换后会被旧的双角色兼容逻辑回退到角色 1 轨；现已按 `team-slot-1/2/3` 的固定位置统一迁移动作所有者、切人目标和当前动作库身份，角色技能也继续由既有 normalization 为新角色选择合法动作。

本阶段没有升级 Workbench v16、runtime 或 calculator 合同。3 个角色与 3 个奇波继续分别拥有自己的能量轴，共 6 条独立能量轴；换人、绑奇波、拖入、保存重载和 JSON 回导后数量与所有者一致。桌面与 390px 窄屏证据为 `reports/m1-trial-release-desktop.png` 和 `reports/m1-trial-release-narrow.png`。验收为 85 个测试文件、472 条单元/组件测试和 36/36 项 production preview 全部通过；生产引用、数据投影与 applied source 审计通过。Workbench 主块为 358,146B gzip，总 JavaScript 为 739,946B gzip，低于 370,000B/740,000B 硬门槛但仍高于 735,000B 预警线。

下一阶段目标：M1 空方案从零编排验收。从新建空方案配置 3 个角色、各自奇波和敌人，拖入角色/奇波/敌人动作，在同轴查看 6 条能量与敌人 HP/韧性并完成保存恢复；只处理完整任务的实际阻塞，不新增公式、校准、报告合同或碎片 UI。

### M1 空方案从零编排验收（2026-07-14）

新建方案现在保留显式零动作状态，八条状态曲线完整显示从 0 到轴末的初始平线。空方案不再依赖“已有选中动作”才能编排：用户可更换三个角色、绑定三只奇波、选择敌人，再直接拖入角色技能、资源动作、奇波动作和敌人事件。删除最后一个动作后会回到合法空项目，本地草稿和 JSON 恢复保持相同队伍、轨道与运行时结果。

3 个角色和 3 只奇波仍各自拥有独立能量轴，共 6 条能量轴；角色 2 资源动作只改变角色 2，三条奇波能量继续保持 `tracking-only / unapplied` 平线，敌人 HP 与韧性也不串线。桌面与 390px 证据为 `reports/m1-empty-scenario-desktop.png` 和 `reports/m1-empty-scenario-narrow.png`。

阶段验收为 85 个测试文件、476 条单元/组件测试与 37/37 项 production preview 全部通过；生产构建、数据投影、生产引用和 applied source 审计通过。Workbench 主块为 358,175B gzip，总 JavaScript 为 739,969B gzip，低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：M1 试用候选发布 checkpoint。冻结示例方案和空方案的两条核心流程，整理可试用入口、已知限制与真实用户反馈通道；只处理会阻断完整排轴任务的问题，不新增公式、校准、报告合同或碎片 UI。

### M1 试用候选发布 checkpoint（2026-07-14）

候选发布现有单一可复现入口：`npm run test:trial-release`。该命令串行执行单元/组件测试、生产引用审计、Workbench 数据投影审计、包体守门、applied source 审计、生产构建、完整 production Playwright 和 `git diff --check`。生产 reporter 已把示例方案主流程、空方案从零编排与六能量轴事件复盘列为必需能力，不再出现“测试运行但不影响 trial-ready”的弱守门。

`README.md` 已从旧的双角色/v15 描述更新为当前 3 角色、3 奇波、6 条独立能量轴和 Workbench v16。新的 `TRIAL_RELEASE.md` 固定启动步骤、示例/空方案两条必试流程、当前 `applied / preview / tracking-only / unapplied` 边界，以及浏览器、方案载体、动作/轨道/帧位和验收报告的反馈材料清单。

完整候选守门一次通过：85 个测试文件、476 条单元/组件测试；生产引用 125/121/4/0；数据投影全部一致；applied source 为 3 条、0 drift、0 compatible-unbound；37/37 项必需 production capability 全部通过，`reports/production-preview-acceptance.json` 记录为 `trial-ready`。Workbench 主块为 358,175B gzip，总 JavaScript 为 739,969B gzip，仍低于 370,000B/740,000B 发布硬门槛。

本阶段没有修改 UI、Workbench v16、runtime、calculator 或六能量轴结果。当前结论是“核心排轴工作流可试用”，不是“已精确复刻蓝原最终战斗公式”。

下一阶段目标：M1 对标完成度审计。按 Endaxis 核心功能层级和 `DEVELOPMENT_PLAN.md` 逐项检查工作区、队伍/轨道拓扑、编辑、运行时、项目回放和复盘证据，明确已完成、已延期与仍缺失的大能力；审计本身不新增 UI、公式、校准或报告合同。

### M1 对标完成度审计（2026-07-14）

`M1_COMPLETION_AUDIT.md` 已以 promilia `1c625ef`、37/37 项 production capability、桌面/窄屏截图和 Endaxis `c39bd6b` 源码为基线完成逐项核对。M1 的工作区、3 角色/3 奇波/敌人拓扑、6 条独立能量轴、动作编辑、同轴复盘、默认/空方案和五载体回放均有直接证据，可以关闭 M1 核心里程碑；当前总目标仍不能标记完成。

剩余大缺口分为三类：现有 `switch` 动作没有形成按帧变化的受控角色状态；动作关系只支持 `sequence`，尚未覆盖动作/效果触发与消耗语义；装备、奇波、灵子、防御、抗性等真实机制仍需稳定 AzPr 数据或 runtime evidence 后接入。本轮只修正审计与架构文档，没有修改 UI、Workbench v16、runtime、calculator 或六条能量轴结果。

阶段验证：promilia 85 个测试文件、476 条测试与生产构建通过；Endaxis 对照基线 15 个测试文件、230 条测试与生产构建通过；`git diff --check` 通过。

下一阶段目标：受控角色与切人编排闭环。项目显式记录初始受控角色，切人动作在准确帧生成受控角色区间；移动、复制、删除、撤销/重做、循环继承、本地草稿、JSON、分享链接和 PNG 必须恢复同一控制状态，并继续保持 3 条角色能量与 3 条奇波能量互不合并。该阶段不新增伤害公式或分析报告。

### 受控角色与切人编排闭环（2026-07-14）

用户现在可以从三人队中选择初始前台，并用 `switch` 动作在准确 60fps 帧改变当前受控角色。时间轴以区间显示前台归属，帧游标读出当前角色，切人日志记录实际切换前后身份；移动、删除、撤销/重做后控制区间立即重算。循环边界继承边界前一刻的前台，边界上的切人仍留给下游方案执行；方案复制、本地草稿、JSON、分享链接和 PNG 回放保持相同结果。

本阶段没有新增伤害、削韧或能量公式。3 条角色能量轴与 3 条奇波能量轴继续互相独立，切人本身不产生三值 delta；候选值来源仍在二级分析区可追溯，但已从主时间轴移除重复叠层。桌面与 390px 证据为 `reports/controlled-actor-timeline-desktop.png` 和 `reports/controlled-actor-timeline-narrow.png`。

阶段验收为 86 个测试文件、479 条单元/组件测试与 38/38 项 production preview 全部通过；生产引用、数据投影和 applied source 审计通过，applied source 为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 354,877B gzip，总 JavaScript 为 736,801B gzip，低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：动作/效果关系语义闭环。补齐动作触发、效果创建/刷新/消耗和来源回溯的统一关系合同，使编辑、runtime 与项目回放共享同一语义；只接已有确认数据，不新增测试期公式、倍率或碎片 UI。

### 动作/效果关系语义闭环（2026-07-14）

动作后续、效果创建、刷新和消耗现统一投影为 `AzPrActionEffectRelationGraph`。关系图由项目的 `actionRelations` 与动作 `effectCommands` 确定性重建，runtime 事件负责确认实际满足状态；时间轴绘制动作到效果或效果到动作的连线，效果复盘区显示关系与准确帧，事件日志保留同一 relation identity。点击任一关系会同步动作、效果区间、事件和帧游标；移动动作、删除效果及撤销后关系会随 runtime 重建。

本阶段没有新增公式、倍率或项目 schema。关系图明确 `appliedToCalculators = false`；3 条角色能量轴与 3 条奇波能量轴仍是 6 个独立资源所有者，关系编辑和五载体回放不会合并或串写。桌面与 390px 实图复核 `reports/m1b-six-energy-desktop.png` 与 `reports/m1b-six-energy-narrow.png`，可清楚识别每个角色组内的角色/奇波双能量轴。

阶段验收：88 个测试文件、484 条单元/组件测试和 39/39 项 production preview 全部通过；生产引用为 127 个源码、123 个生产可达、4 个允许 test-only、0 个孤立，数据投影一致，applied source 为 3 条、0 drift、0 compatible-unbound。Workbench 主块为 332,935B gzip，总 JavaScript 为 739,955B gzip，低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：P3 六资源所有者机制输入检查点。盘点角色 SP 与奇波终极技能就绪进度中已有稳定 AzPr runtime 来源的事件，只把确认输入绑定到对应角色或奇波能量轴；没有稳定来源的奇波能量继续 `tracking-only / unapplied`，不猜测 `totalTime`、倍率或平衡数值。

### P3 六资源所有者机制输入检查点（2026-07-14）

角色 SP 的正式输入保持为已验证 `recover-sp-applied`。奇波侧确认 `PetUltimateCdTime()` 读取 `PetUltraBlink(205)` 与 `PetUltra(206)` 技能槽冷却，而 `RecoverSPArgs.petDelta` 只在 `SPSystem.OnTransmit(0x12F)` 中向奇波实体转发恢复量；两者不能直接等同。受控采集 manifest 已升级为 v2，新增 `PetEntity.PetUltimateCdTime` hook，并读取实际 `PetEntity.data -> BaseData.configId/entityId`。只有实际奇波实体、固定槽位、角色和奇波 ID 全部匹配且 `cdTime/totalTime/ready` 自洽的观测，才写入对应奇波轴。

奇波曲线合同升级为 v3：以 `totalTime - clamp(cdTime, 0, totalTime)` 展示已观测的终极技就绪值，保留原始冷却、总时长、实体和采样身份。该曲线仍为 `tracking-only` 且不进入 calculator；未观测区间、测试期倍率与 `petDelta` 均不伪造状态变化。现有角色 SP、敌人 HP 和韧性结果未改变。

阶段验收为 89 个测试文件、488 条单元/组件测试与 39/39 项 production Playwright；生产引用、Workbench 数据投影和 applied source 审计通过，applied source 仍为 3 条、0 drift、0 compatible-unbound。四个项目/分析二级入口合并为按需 `workbench-project-tools` 块后，Workbench 主块为 333,512B gzip，总 JavaScript 为 738,369B gzip，低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：P3 六资源观测回放一致性。验证方案复制、本地草稿、JSON、分享链接和 PNG 恢复相同角色 SP/奇波就绪所有者、准确帧和曲线结果，并拒绝所有者漂移或不完整生产采样；不新增公式、倍率、校准或碎片 UI。

### P3 六资源观测回放一致性（2026-07-14）

项目级回放守门已从“六轴拓扑存在、奇波零点”升级为真实非零六轴场景：3 个角色分别产生独立 SP 变化，3 个奇波分别携带 `PetUltimateCdTime` 就绪观测。方案复制、本地草稿、JSON、分享链接和 PNG 会恢复相同的 capture 身份、角色/槽位/奇波所有者、帧点、原始值和 runtime 曲线；角色变化不串轴，奇波三轴各保留一个独立观测点。

采样导入新增奇波 owner-lock：`bindWorkbenchRuntimeSampleCaptures()` 在动作重绑定前核对项目时间轴拓扑中的 `slotId / actorId / kiboId`。缺少拓扑、槽位不存在、角色漂移、奇波漂移或所选动作不属于该资源所有者时，整份 capture 以明确原因拒绝，不再通过重写 `actorId` 掩盖错误；旧角色 SP 外部样本的兼容绑定保持不变。

阶段验收为 89 个测试文件、489 条测试全部通过；生产构建、生产引用、Workbench 数据与 applied source 审计通过，定向 Playwright 验证“导入 runtime capture -> 曲线变化 -> JSON 导出并回载”1/1 通过。Workbench 主块为 333,932B gzip，总 JavaScript 为 738,788B gzip，仍低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：P3 六资源采样导入闭环。支持同一批次的 3 角色 SP 与 3 奇波观测按准确动作和资源所有者批量绑定，并通过一次导入稳定生成完整六轴结果；不新增未确认公式、倍率或奇波效果。

### P3 六资源采样导入闭环（2026-07-14）

Workbench 现在可以从一个 `runtime-sample-captures` 文件一次导入 6 组独立采样。动作绑定顺序固定为：精确来源动作 ID、当前队伍内唯一 owner 动作、旧外部 owner 的选中动作兼容回退。owner 自动绑定会结合角色 ID 与技能 ID；纯奇波观测会结合角色、槽位、奇波 ID 和奇波动作。多 owner、无可用动作、多个候选动作或奇波 owner drift 均会拒绝，UI 不会保存部分成功的批次。

`runtime-capture:normalize` 升级为 v2，可重复传入 `--input` 将多个 JSON/JSONL 会话按顺序打包为一个文件，并记录 `sourceFiles[]`；跨文件重复 `captureSessionId` 会中止。单输入继续保留旧 `sourceFile` 字段。浏览器主流程已实测“三角色/三奇波方案 -> 一次导入 6 组 -> 三条奇波曲线各出现独立断点 -> JSON 导出 -> 重置并回载”。绑定成功不等于机制确认：只有原本已验证的角色 SP 样本会进入 applied 角色曲线，未验证 SP 与未知奇波效果仍不会被推断。

阶段验收为 89 个测试文件、491 条测试全部通过；旧单角色 SP 与新六资源批次 Playwright 2/2 通过，生产构建、生产引用、Workbench 数据与 applied source 审计通过。Workbench 主块为 334,371B gzip，总 JavaScript 为 739,228B gzip，低于 370,000B/740,000B 发布硬门槛。

下一阶段目标：P0/P3 六资源生产试用检查点。把六资源批次打包、一次导入和 JSON 回放列入候选发布必需能力，运行完整 `test:trial-release`，更新试用手册，并重新确认真实生产样本与未应用机制边界；不新增公式、倍率或碎片 UI。

### P0/P3 六资源生产试用检查点（2026-07-14）

候选发布新增 `six-resource-capture-import` 必需能力，并与开发态主流程共享同一套三角色、三奇波和六 capture 夹具。production preview 会实际调用 `runtime-capture-normalizer-v2` 把六个独立 JSON 输入打成批次，再通过 Workbench 一次导入、核对 6 个 `resource-owner-action` 绑定、导出项目 JSON、重置并回载，确认三条奇波观测曲线和六轴 owner 身份保持一致。该流程没有新增 UI、公式或数据合同。

真实样本盘点覆盖当前仓库和 `C:\PC2\Codex\AzPr`：只发现 runtime capture hook manifest、Frida host/agent、normalizer 与 fixture，没有非 fixture 战斗 JSON/JSONL，也没有可通过 `--require-production` 的完整六资源批次。因此 production capability 只证明采样文件工作流、owner 隔离和项目回放；只有既有 validated 角色 SP source binding 可进入 applied 角色曲线，奇波 `PetUltimateCdTime` 仍为 tracking-only，未知装备、奇波、灵子、防御、抗性、等级与培养效果继续 unapplied。

阶段验收为 89 个测试文件、491 条测试和 40/40 项 production preview 全部通过，acceptance 判定为 `trial-ready`；生产引用为 123 个可达源码、4 个允许 test-only、0 个孤儿，Workbench 数据投影和 3 条 applied source binding 审计均通过。Workbench 主块为 334,371B gzip，总 JavaScript 为 739,228B gzip，低于 370,000B/740,000B 发布硬门槛，但已进入 735,000B 预警区。

下一阶段目标：P3 首份非 fixture 六资源受控采样验收。由操作者明确启动获准客户端，先取得至少一份角色 SP 与一份奇波就绪会话并通过 `--require-production`、owner 绑定和 JSON 回放，再扩展到完整 3+3；真实证据到位前不新增公式、倍率或奇波能量推断。

### P3 六资源受控采样范围隔离（2026-07-14）

受控 Frida host 现要求每份正式资源会话显式选择 `--capture-kind role-sp | kibo-energy | toughness`；旧调用继续默认 `all`。agent 会分别只安装 6 个 RecoverSP hooks、1 个 `PetUltimateCdTime` hook 或 2 个 WeaknessPoint hooks，不再让奇波采样因同场触发 SP/韧性事件而改变动作绑定语义。`kibo-energy` 必须同时给出 `slotId / kiboId`，其他单一范围会拒绝奇波参数，所有错误均在 attach 前终止。

JSONL 会话首行新增可选 `captureKind` 与 `binding` 来源字段，完整记录采集时的动作、角色、目标、槽位、奇波和 Element 身份；normalizer 与旧 capture 继续兼容，这些字段只做追溯，不进入 calculator。新版 `--require-production` 会额外要求单一范围、完整 binding 与事件族一致，旧 `all`、范围缺失或跨资源污染只能导入查看，不能声明为真实生产证据。采集工具版本升级为 `1.1.0`，仍保留显式 PID、`--confirm-controlled-session`、GameAssembly 哈希核对、不自动启动客户端和不绕过反作弊的边界。

阶段验收为 90 个测试文件、498 条测试和 40/40 项 production preview 全部通过，覆盖 host 参数门、agent 四种范围安装数、production scope audit 和 normalizer 来源字段兼容；真实 Frida self-test transport 捕获 4 个探针事件。Workbench 主块保持 334,371B gzip，总 JavaScript 保持 739,228B gzip。静态 TC 客户端 `GameAssembly.dll` 仍为 222,485,544B，SHA-256 `c60d13795629f0851b1399338f375eb378aef2098515d41841f30ccc3463c22b`，与 hook manifest 完全一致。当前没有蓝色星原客户端进程，因此本阶段没有附加游戏，也没有生成或声称首份真实战斗 capture。

下一阶段目标：P3 首份非 fixture 六资源受控采样验收。由操作者明确启动获准客户端后，分别以 `role-sp` 和 `kibo-energy` 取得首份真实会话，通过 `--require-production`、owner 绑定和项目回放，再扩展到完整 3+3；不提前推断公式。

### P3 六资源采样计划与离线预检（2026-07-14）

新增 `six-resource-runtime-capture-plan` v1 与 `runtime-capture:plan`：一个计划固定 3 个角色 SP owner 和同槽 3 个奇波能量 owner，共 6 条独立能量轴的来源会话。预检强制同槽角色一致、三个奇波唯一、六个会话/动作/输出唯一，并在客户端未运行时生成六条待执行受控命令；已有文件必须同时通过 production audit 与计划 binding 才计为完成，owner 漂移会阻断整批规范化。该工具不启动或附加客户端，也不新增公式。

验收覆盖空计划命令生成、owner/kibo 重复拒绝、错误已有文件拒绝，以及六份 production 会话从同一计划通过 `--require-production` 规范化。全量 91 个测试文件、501 条测试通过；生产构建、引用/数据/applied source/包体审计和 Frida self-test 均通过，self-test 捕获 4 个事件。Workbench 主块仍为 334,371B gzip，总 JavaScript 仍为 739,228B gzip。六轴 UI、runtime 与 calculator 结果未改变。

下一阶段目标：P3 首份非 fixture 六资源受控采样验收。操作者启动获准客户端后，先采集同一槽位的一份角色 SP 与一份奇波就绪会话，完成 production audit、owner binding 和 Workbench 回放；通过后再按同一计划扩展到完整 3+3，不推断未知公式或倍率。

### P3 Workbench 项目到六资源计划桥接（2026-07-14）

`runtime-capture:plan --from-project` 现可从 Workbench project/draft v1-v16 自动生成同一 `six-resource-runtime-capture-plan`：三个固定槽位、角色 owner、绑定奇波、敌人和六个来源动作直接来自项目 JSON，计划同时记录 `projectBinding`。角色侧优先选择 skill、无 skill 时选择 resource；奇波侧只接受所属 `kiboEvent`。唯一候选自动锁定，多候选必须使用按槽 action override，缺奇波或 owner/kibo 不兼容则在写计划前拒绝。

该桥接不启动客户端、不附加进程、不修改 Workbench 项目或六轴结果。生成后的计划继续走已有文件 production audit、六 owner binding 和批次 normalizer，不存在第二套采样格式。

阶段验收为 91 个测试文件、502 条测试和 40/40 项 production preview 全部通过；生产引用、Workbench 数据、applied source 与包体审计通过，Frida self-test 捕获 4 个事件。Workbench 主块保持 334,371B gzip，总 JavaScript 保持 739,228B gzip。当前仍无客户端进程，因此没有生成或声称真实 capture。

下一阶段目标：P3 首份非 fixture 六资源受控采样验收。操作者启动获准客户端后，从生成计划执行同槽的一份角色 SP 与一份奇波就绪会话，完成 production audit、Workbench 导入和六轴定位，再扩展完整 3+3；不推断未知公式或倍率。

### M2 三人队配置与时间轴可读性整改已通过产品验收（2026-07-14）

时间轴身份区继续作为基础换人与装配主入口：三名角色可直接点击头像换人，每个角色只保留武器、上装、下装、耳环、戒指和灵子 6 个槽位，并以 2 行 3 列显示；奇波选择只放在所属奇波子轨，敌人身份继续直达同一可视选择器。长列表隐藏原生滚动条，只保留一条可拖动的常驻滚动轨，滚轮、触控和滚动链均限制在面板内。

时间轴现占满首屏剩余高度并在内部纵向浏览，角色轨提高到足以显示接近正方形的六格装配，8 条能量/敌人曲线也从工程细线提高到可辨识高度。动作块按轨道类型居中，上方保留 Buff 区、下方保留 CD 和运行时节点区；缩放或长轴触发横向滚动条时，固定外框高度保持不变，不再推挤页面。桌面与窄屏生产预览已覆盖轨道对齐、装配格比例、动作上下留白、曲线高度和滚动条稳定性；P3 非 fixture 真实采样继续暂停。

动作块取消 8% 展示宽度下限，块宽与关系布局均按真实 `durationMs / axisDurationMs` 计算；内部内容改为不参与宽度撑开，短动作自动收起持续时间手柄并保留整块拖拽热区。真实默认/空方案装配、撤销/重做、拖入动作与保存回载继续纳入浏览器守门，M2 路径覆盖单滚动轨、内部滚动、后台锁定、动作像素宽度、轨道可读尺寸和时间轴外框高度稳定性。M2 已通过产品验收；93 个测试文件、508 条单元/组件测试和 41/41 production preview 全部通过，生产引用、数据、bundle 与 applied-source 审计通过，总 JavaScript gzip 为 719,860B，Workbench 主块为 329,042B。

下一阶段目标：M3 真实动作状态生成闭环。先审计真实动作目录中可信的 CD 与效果生命周期来源，再复用现有 generation、execution plan、readiness timeline、effect runtime 和同轴投影，使从动作库拖入的真实动作自动形成有来源的 Buff/状态区间、CD 条和生命周期节点，并在编辑、循环与五载体回放后保持一致。缺少可靠来源时保持空区或平线，未知效果继续 `tracking-only / unapplied`；不启动 P3 非 fixture 真实采样，不接入测试期倍率、培养公式、防御或抗性。M3 完成后停止等待产品验收。

### M3 真实动作状态生成闭环已完成并通过产品验收（2026-07-16）

真实目录审计现确认 120 个角色技能中 52 个具有结构化 CD，其中 40 个来自 `skillsub_logic.coolDown`，12 个星决技在逻辑 CD 为 0 时使用正值 `skill_level.coolDown`；源表均为 0 时保持“未提供”。366 个奇波动作全部读取标准战斗 CD，奇波对战 CD 仅保留为诊断来源。6 个 Buff 候选中仍只有寒悠悠 `10100322` 具备可直接绑定的 57F 触发与 8000ms 生命周期，其余保持 tracking-only，未确认奇波效果不生成状态。动作草稿、Project、compiler、readiness、effect runtime、区间与关系图共享同一来源 identity；同 owner 重叠 Buff 与不同技能 CD 独立占行，奇波 CD 固定进入所属奇波子轨。水灵偶 `灵偶涟漪` 已按精确奇波/技能身份显示结构化 `24000ms` CD，同技能窗口内复用和可确认星决技复用均会被统一冲突链阻塞。冷却保留来源基础值与 adapter 计算后的有效值，当前没有可信技能/Buff 修正时只透传基础值，不写死未来机制。全部自动效果仍 `appliedToCalculators = false`，不改变 HP、韧性和六条资源曲线。

完整 `test:trial-release` 通过：97 个测试文件、530 条单元/组件测试、43/43 production preview，生产引用、数据、动作状态、bundle 与 applied-source 守门全部通过；总 JavaScript gzip 为 729,806B，Workbench 主块为 338,493B。新增桌面/窄屏证据为 `reports/m3-water-kibo-cooldown-desktop.png` 和 `reports/m3-water-kibo-cooldown-narrow.png`。M3 已通过产品验收。

下一阶段目标：M4 约束感知排轴与自动整理。复用现有同轨占用、CD readiness、受控角色区间、动作关系和时间边界规则，为动作库拖入、已有动作移动、复制粘贴和跨轨批量编辑提供统一放置提议，并在时间轴中显示合法、可调整、确定阻塞或条件未决的 ghost 与帧位引导。自由模式继续允许保留冲突用于诊断；约束辅助只在用户明确选择时把动作或动作组事务式提交到不早于请求帧的最早合法位置。未知机制不自动推断，M4 不新增公式、真实采样、培养效果或分析报告；完成后停止等待产品验收。

### M4 约束感知排轴与自动整理已完成并通过产品验收（2026-07-16）

时间轴现提供显式“自由 / 辅助”模式。自由模式允许用户保留冲突并继续由既有 diagnostics 解释；辅助模式在任何历史写入前统一评估动作库拖入、移动、复制粘贴、关系组、跨轨和批量平移，只对有确定来源的同轨占用、CD 与边界规则采用不早于请求帧的最早建议位置，确定阻塞时整组不落盘，未知条件仍原位提交并标为未决。同轴 ghost、请求帧和建议帧引导与动作、Buff/CD、八条曲线共用坐标，结束后立即清理；没有修改 HP、韧性、六资源曲线或未确认机制。

完整 `test:trial-release` 通过：98 个测试文件、544 条单元/组件测试、44/44 production preview，41 项必需能力判定为 `trial-ready`；生产引用、游戏数据、动作状态、applied-source 与 bundle 守门全部通过。总 JavaScript gzip 为 735,830B，Workbench 主块为 344,517B，低于 740,000B/370,000B 硬门槛。桌面与窄屏证据为 `reports/m4-constraint-placement-desktop.png` 和 `reports/m4-constraint-placement-narrow.png`。M4 已通过产品验收。

下一阶段目标：M5 可复用编排片段与动作组模板。把当前多选动作或完整关系组保存为局部片段，在现有动作库中拖回任意身份兼容的方案；片段只保留来源 identity、固定队伍槽兼容要求、相对帧差、轨道和关系，插入时重新经过 M4 放置提议并重建 M3 generation/runtime。M5 不做自动最优循环、数值评分、真实采样、公式研究或社区模板平台，包体只在阶段末统一检查。

### M5 可复用编排片段与动作组模板已完成并通过产品验收（2026-07-17）

Workbench 现可把当前多选动作或完整关系组保存为独立版本化片段，并在“动作 / 片段”库中搜索、复制、删除、导入导出及拖回兼容方案。片段保留来源 identity、固定队伍槽、角色/奇波要求、相对帧差、轨道和关系，不携带旧 CD、Buff、曲线或日志；插入时整组复用 M4 放置提议和单次历史事务，再由 M3 generation/runtime 重建状态。真实角色/奇波关系组已覆盖辅助避让、自由冲突、轴末整体阻塞、身份不兼容、撤销/重做、项目回载及 390px 拖拽，无未知 owner 猜测或部分落盘。

完整 `test:trial-release` 通过 100 个测试文件、553 条单元/组件测试、45/45 production preview 和 41/41 必需能力，验收报告判定为 `trial-ready`；生产引用、数据、动作状态、applied-source 和 bundle 守门全部通过。总 JavaScript gzip 为 723,205B，初始入口为 89,229B，Workbench 主块为 338,124B；视觉证据为 `reports/m5-timeline-fragment-desktop.png` 与 `reports/m5-timeline-fragment-narrow.png`。M5 已通过产品验收。

下一阶段目标：M6 真实三值机制接入与同轴演算。权威来源为 AzPr 知识库 2026-07-18 的 verified 战斗公式包：Q16.16 数值运行时、普通/失序爆发/真实伤害、护盾、削韧与 Break、前后台自动回能以及角色/奇波命中回能均已复原，并有 18/18 复算验证、机器证据和真实技能样例。M6 先把这些产物同步成仓库内版本化公式与动作元素包，再通过现有 generation、mechanics adapter 和 hit transaction 驱动三角色 SP、三奇波能量、敌人 HP 与韧性/Break 八条同轴曲线。输入或来源不完整时继续明确 `unresolved / unapplied`；不重新研究公式，不接入未确认装备、灵子、培养效果、特殊开关、吸血、反伤或事件回调。

### M6-R 数值链与稀疏曲线整改已完成，等待产品复验（2026-07-18）

仓库现有单一受控同步/审计入口，可把知识库复算器、证据、真实样例和完整 Battle 来源生成可发布的 verified 公式包。当前包通过 18/18 向量验证，覆盖 619 个候选动作、224 个 applied 动作绑定和 1763 个 applied hit 绑定；208 个敌人韧性 profile 中 204 个通过原表交叉校验并可应用，4 个保持 unresolved。新建方案默认使用 verified profile，旧载体保留原 profile，来源或输入不完整的动作与敌人不会静默回退到预览计算。

现有 generation、mechanics adapter、hit transaction 与 runtime projection 继续消费同一 verified runtime。M6-R 将属性 227 统一为 `SPRET_AUTO`，按各角色/奇波 owner 读取命中回复属性并按 DamageElement identity 限流；其最初记录的 `1 -> 0` 消耗结论已由 M6-R2 推翻，最终语义为 `100 -> 0`，不足 `100` 会阻止伤害、CD 和效果。HP 与削韧保持知识库 Q16.16 顺序，并分别按自身 max 归一化。

曲线新增独立显示投影：100ms 自动回能与韧性恢复压缩为斜率边界、回满点和终点，离散变化保留 before/after 阶跃；同一动作密集命中聚合，不同动作保留独立来源。逐 tick 白点、动作下方 Lightning 队列、重复菱形和 glow/filter 已移除。该结果继续作为 M6-R2 的显示基线。

### M6-R2 SP 单位契约修正已完成，等待产品复验（2026-07-19）

角色与奇波现统一使用 `0..100` 绝对 SP 点：基础 `MAXSP=1` 通过各自成长模板倍率 `100` 得到最终上限，`spCost=100` 不再除以 `100`。自动回复 1 秒为 `0.208282`、30 秒为 `6.248474`；芃芃 `101007012` 单次有效命中回复角色 `1.069992`、奇波 `4.161102`，重岩蹄 `50046903` 满值在施放帧 `100 -> 0`，`99/100` 阻止执行。v1-v16 载体在统一入口迁移，新写出使用 schema v17 和绝对点语义；空奇波槽也显示 `0/100`。

105 个测试文件共 582 条单元/组件/集成测试及 46 条 production preview 已纳入最终守门；总 JavaScript gzip 为 739,933B，Workbench 主块为 354,623B。桌面与窄屏证据为 `reports/m6r2-sp-units-desktop.png` 和 `reports/m6r2-sp-units-narrow.png`。当前停在 M6-R2 等待产品复验，不进入 M7。

### M7 全角色、全技能三值映射与运行时覆盖已完成，等待产品验收（2026-07-19）

当前客户端 20 个角色、122 个奇波的 562 个顶层公开动作已全部进入可审计分类：318 个可运行，244 个因投射物命中时点、触发帧、control variant 或基础函数输入不足保持 `unresolved`，没有把缺源写成零。生成包审计 1,174 个来源命中节点并发布 1,028 个完整动作命中绑定；667 个非零回能元素全部关联或进入结构化 unresolved 报告。通用 verified runtime 已按选定 control/subskill 驱动八条曲线，寒悠悠星鸣技、末音重击和 500001 奇波主动技的逐段 HP、韧性及共享回能通过跨 owner 精确断言，五种项目载体恢复同一结果；动作库会明确标出未完整项及原因。

完整 `test:trial-release` 通过 105 个测试文件、586 条测试和 47/47 production preview，所有生产数据、来源与映射审计通过。总 JavaScript gzip 为 739,564B，Workbench 主块为 365,560B；视觉证据为 `reports/m7-catalog-runtime-desktop.png` 与 `reports/m7-catalog-runtime-narrow.png`。当前停在 M7 等待产品验收，不自动进入下一里程碑。

### M7-R1 普攻输入链拆分已完成，等待产品复验（2026-07-20）

动作库仍只显示一个“普攻”入口，但一次拖入现按客户端 control 边界生成可独立编辑的 `A1..An` 兄弟动作。当前 20 名角色共生成 20 条链、95 个输入段（49 个完整绑定、46 个明确 unresolved），覆盖数据驱动的 5/4/3 段链；单次输入内多 hit 只归属对应 A 块。逐段移动、删除和编辑只重算自身节点，整链插入保持单次撤销事务，旧聚合普攻仅在可唯一解析时迁移，五种项目载体保持块 ID、顺序和三值结果。

完整 `test:trial-release` 通过 106 个测试文件、597 条测试和 48/48 production preview；总 JavaScript gzip 为 680,130B，Workbench 主块为 368,851B。桌面与窄屏证据为 `reports/m7r1-attack-input-chain-desktop.png` 和 `reports/m7r1-attack-input-chain-narrow.png`。当前停在 M7-R1 等待产品复验，不进入 M8。

### M7-R2 普攻连段时序修正已完成，等待产品复验（2026-07-20）

普攻输入段现把完整动画、末次命中、EventBridge 输入窗口和有效占轴时长分开记录。当前 95 段中 63 段有可靠时序，32 段保持 `unresolved`；莉莉 A1-A5 已从错误的完整动画 `155/221/282/192/293F` 改为真实有效占轴 `19/32/40/42/56F`，完整动画只保留为来源证据。旧版未编辑连段会自动紧凑迁移，单段编辑保持独立，窗口外自由排轴只产生可操作诊断。

发布守门通过 106 个测试文件、599 条测试和 48/48 production preview；五载体保持采用的输入窗口、有效时长和逐段运行时结果。总 JavaScript gzip 为 681,539B，Workbench 主块为 369,983B；桌面与窄屏证据为 `reports/m7r2-attack-input-timing-desktop.png` 和 `reports/m7r2-attack-input-timing-narrow.png`。当前停在 M7-R2 等待产品复验，不进入 M8。

### M7-R3 按键操作轴与合击约束已完成，等待产品复验（2026-07-20）

时间刻度上方现有一条与动作共享缩放、滚动和帧坐标的按键操作轴。中央蓝色星原 PC profile 统一解析 LMB、E、R、Q、F 与 1/2/3 换人；奇波只有 verified control 的 `spCost > 0` 才显示 Q。角色星结合击必须与当前已装备奇波的合击在同一 60fps 帧发动，合法配对只显示一个关联双方 action 的 F；无奇波、缺少配对或错帧都会阻止双方运行时执行。多 hit、自动事件、CD 和 Buff 不重复生成输入；纯投影不新增载体字段。

合击排轴现不再要求手工拼接：拖入角色星结合击或奇波合击任一侧，系统都会在一次事务中自动补齐另一侧并吸附到同一帧；任一侧移动、复制或删除时整对同步，撤销/重做和五载体回载保持关系。无已装备奇波、缺少可靠对应动作或身份不匹配时整次拒绝，不留下半套动作。

完整发布守门通过 109 个测试文件、613 条测试、48/48 production preview 和 41/41 必需能力；总 JavaScript gzip 为 688,924B，初始入口 89,228B，Workbench 主块 369,906B。桌面、窄屏、技能/长按和合击配对证据保存在 `reports/m7r3-operation-axis-*.png` 与 `reports/m7-catalog-runtime-*.png`。产品已于 2026-07-21 确认 M7-R3 验收通过，M8 以该版本为基线。

### M8 产品目标确认与里程碑定义（2026-07-21）

产品方确认下一里程碑目标：在队伍印记资源轴、技能动作与 buff/印记绑定之外，把灵子和饰品装备对角色属性、角色属性对奇波属性，以及这些属性和动态效果对实际动作结果的影响一起接入，形成实际战斗数值机制的完整闭环。

可行性已核对：`BWiki/data/combat-formula-knowledge.json` 提供 30 条统一机制条目；报告构建脚本直接读取属性、SP、调谐、公式、系数和敌人韧性结构化快照，完整 Battle 导出和 NewTable 可生成技能级效果图。知识库覆盖角色 EB/EP/EE 静态链、灵子/饰品装备/星赐/好感度、147 个战斗奇波的底值与角色继承、1173 条动态 PropertyChange 引用、568 条直接 SP 元素、九元素印记和 verified Q16.16 结算。DOCX 只作为人读报告，不进入产品数据链。

M8 拆分为 M8-A（机器证据包与静态属性编译）、M8-B（全动作 Battle 效果绑定与动态属性运行时）、M8-C（队伍印记与九属性调谐运行时）、M8-D（同轴 UI、数值溯源与全量验收）。数据边界不变：只消费机器快照和原始配置，不从技能描述文本推断数值；缺源保持 `unresolved`，吸血、反伤、未解释事件回调与 `useOneBreak` 不伪造。各子阶段按顺序提交，包体只在阶段发布守门超限时处理，不以压缩工作替代功能推进。

### M8-A 机器证据包与静态属性编译已完成（2026-07-21）

统一 verified-combat 包现保存知识索引、6 份机器事实报告及静态 NewTable 输入的来源 identity、SHA256 和验证状态；唯一静态编译器按客户端顺序计算角色等级、星赐、好感度、灵子、五件装备以及奇波物种、成长、爱好、悟性和亲密度继承。装配变化会从同一编译结果更新角色面板、奇波继承与下游动作结果，动态灵子/套装效果保持 `unapplied`，未知身份保持 `unresolved`。20/17 角色和 122/147 奇波的集合差异已经显式分类，没有删项或伪造 profile。

完整发布守门通过 110 个测试文件、618 条测试和 49/49 production preview；总 JavaScript gzip 696,976B，Workbench 主块 369,521B。下一步为 M8-B：从完整 Battle 配置生成全动作效果图，并让已验证动态属性生命周期改变后续动作结算。

### M8-B 全动作效果与动态属性运行时已完成（2026-07-21）

唯一同步入口现递归生成完整 Battle 效果图，并将 562 个公开动作关联到 3,202 条动作级效果绑定。逐维审计覆盖 Damage、PropertyChange、Sp、Heal、Shield、Inject、Pack、Judgment、Stack 及印记容器；50 条来源完整的动态属性绑定正式计算，其余均以 `verified-zero / unresolved` 和结构化原因保留。统一 generation、effect runtime 与 verified combat runtime 已接通真实生命周期和后续命中重算，阻塞动作、手工追踪效果及来源不完整的循环状态不能越过 calculator 边界。

发布守门通过 111 个测试文件、622 条测试和 49/49 production preview；总 JavaScript gzip 702,741B，Workbench 主块 362,616B。下一步为 M8-C：以现有效果图驱动队伍印记获取、逐层到期、消费和九属性调谐，不扩展未闭环回调。

### M8-C 队伍印记与九属性调谐运行时已完成（2026-07-21）

verified 包 v9 已将九种印记的容器、持有模板、超限包和属性来源纳入唯一同步入口；真实动作帧驱动团队池逐层获取、20 秒到期与实际消费，九属性持有/超限结算复用现有 Q16.16 runtime 和 effect timeline。初始状态 schema v4 与循环边界保留逐层剩余时间、5 秒就绪及来源，五载体回放签名覆盖印记事件与最终状态；歧义分支和未闭环雷链目标继续 `unresolved`。全量单测通过 112 个测试文件、628 条测试，下一步为 M8-D 同轴印记资源、装配/动作数值溯源和完整发布验收。

### M8-D 同轴 UI 与数值溯源已完成并通过产品验收（2026-07-21）

时间轴现按实际涉及元素显示稀疏的 0-5 队伍印记曲线及获取、消费、到期节点，并与操作轴、动作、效果区间和八条战斗曲线共享同一帧坐标。节点可回到来源动作，检查器展示动作、效果、属性快照、命中与状态/印记的统一因果链；五载体从 runtime 重建相同结果，不保存第二份 UI 数值真相。未闭环机制继续 `unresolved`。

完整发布守门通过 115 个测试文件、635 条测试、50/50 production preview 和 41/41 必需能力；总 JavaScript gzip 713,608B，Workbench 主块 369,696B。桌面与窄屏证据为 `reports/m8d-verified-mechanics-desktop.png` 和 `reports/m8d-verified-mechanics-narrow.png`。M8 当前等待产品验收，不自动进入下一里程碑。

产品复验发现队伍印记的逐角色 calculator 目标副本被效果轴重复绘制。现已明确区分“运行时计算实例”和“时间轴显示事实”：逐角色副本继续参与计算与审计，但由唯一队伍印记资源轴负责可视化；真实独立 Buff、减益和持有效果区间不受影响。整改后完整发布守门通过 115 个测试文件、636 条测试和 50/50 production preview；总 JavaScript gzip 713,761B，Workbench 主块 369,839B。

独立验收再次执行完整 `npm run test:trial-release`，115 个测试文件、636 条测试、50/50 production preview、41/41 必需能力以及 verified-combat、生产引用、数据、动作状态、applied-source 和包体守门均通过。M8 产品验收通过。

### M9 全动作时序、派生与角色资源机制收口计划（2026-07-21 修订）

M8 已建立全链基础，但动作覆盖仍把一部分“时长未解析”压成一帧：当前普攻输入链的 95 个动作段中有 29 个 `durationFrames=1`，且这些项本身仍标为 `unresolved`；红宝石 A1-A5 和涂山小玉 A1/A2/A4/A5 均受影响。非普攻动作也尚未做同口径的完整时长审计。与此同时，普攻、重击和技能存在由输入窗口、前置动作或角色特殊资源决定的派生形态，不能只把基础 action 的数值效果绑定上去。

M9 因此调整为 M9-A（全动作时长与输入占轴审计）、M9-B（派生动作与角色特殊资源状态机）、M9-C（效果语义、目标/触发与公式收口）、M9-D（公开动作可运行覆盖与真实队伍验收）。角色特殊资源使用通用 owner/resource 合同与独立阶梯轴，红宝石和涂山小玉只作为真实验收实例；资源在准确帧获取、消耗、到期并决定同一输入的实际派生形态。描述仅用于发现和命名候选，时间、条件和数值必须回到 `skillsub_logic`、control/resourceMap、EventBridge、Battle 配置与知识库机器证据。

已经开始的效果目标枚举分流和语义效果投影作为 M9-C 前置成果保留，但不得越过动作时长与实际变体直接进入数值运行时。目标不是追求好看的覆盖率数字，而是让每个从 `unresolved` 转为 `applied` 的时长、派生、资源和效果都能回到唯一 Battle identity、决策帧和复算步骤；运行时碰撞、选敌及知识库未闭环回调继续明确保留。

M9-A 已完成：562 个公开动作中 527 个占轴时长可应用、35 个保持未解析；95 个普攻输入段中 64 个可应用、31 个保持未解析，一帧兜底清零。输入、占轴、动画、命中、连段窗口与 CD 已拆为独立来源合同，未解析动作不再进入运行时。完整发布守门通过 115 个测试文件、640 条测试与 50/50 production preview；Workbench 主块为 368,934B gzip，总 JavaScript 为 715,233B gzip。

M9-B 已完成：同步包和唯一运行时现从客户端关系生成实际动作变体与角色特殊资源状态。红宝石、涂山小玉的已确认资源在准确帧获取、消耗、转化和到期，并在输入前决定实际 subskill；无对应 profile 的角色不显示空资源轴。循环与五载体回放保持相同资源状态和变体选择，未确认包装关系、投射物时点及第三个无静态 identity 的 charging module 继续 unresolved。完整发布守门通过 116 个测试文件、647 条测试与 50/50 production preview；Workbench 主块为 367,155B gzip，总 JavaScript 为 720,691B gzip。下一阶段转入 M9-C 效果语义、目标/触发与公式收口。

M9-C 已完成：完整 Battle 图归一为 3,122 条可复现语义效果，最终玩法效果、结构 wrapper、静态证据缺口与运行时依赖已分开审计。304 条来源完整的字面属性效果通过唯一 Q16.16 注册表进入 effect runtime，既有调谐机制继续复用 M8 状态机；其余函数、条件与运行时碰撞不猜值。3,648 组等级值等价校验、117 个测试文件、651 条测试和 50/50 production preview 全部通过，总 JavaScript gzip 721,772B。下一阶段进入 M9-D 固定产品分母与真实队伍连续因果链验收。

### M9-D 公开动作运行时覆盖已完成，等待产品验收（2026-07-21）

M9-D 现以 562 个公开动作、20 名角色和 122 只奇波为固定产品分母；373 个动作可运行，189 个未解析动作全部按运行时依赖或静态证据缺口解释，没有静默遗漏。667 个非零回能元素已拆为 153 个当前动作已应用、38 个当前动作未解、76 个未选 control 变体和 400 个目录外元素。寒悠悠、红宝石、涂山小玉与三只奇波的真实方案已贯通印记、角色资源、状态变体、动态效果及后续 HP/韧性结算，无特殊资源角色保持八曲线基础拓扑；五载体继续确定性重建。

完整 `test:trial-release` 通过 119 个测试文件、655 条测试和 50/50 production preview；Workbench 主块 367,785B gzip，总 JavaScript 721,816B gzip。M9 已完成并停在产品验收点，不自动创建下一里程碑。

### M9-R1 可编排动作与零距离投射物场景整改已完成，等待产品验收（2026-07-22）

产品验收确认排轴不需要复现真实空间距离：默认角色与目标距离为 0，投射物在可靠发射帧立即命中；每个独立 hit 默认命中，但可在动作检查器单独关闭。关闭某 hit 只移除该 hit 的伤害、削韧、命中回能及命中触发效果，施法消耗和其他 hit 保持不变。该规则属于明确的排轴场景假设，覆盖报告继续保留客户端投射物碰撞的 runtime-dependent 来源状态，并用独立 `scenario-assumed-zero-distance` 标记场景结算。

同一整改还将“可加入时间轴”与“静态证据完整”拆开：公开动作可以规划，未知时长只使用可编辑规划占轴且不伪造命中；有可靠发射帧、公式和目标的投射物则按零距离场景进入 HP、韧性、角色/奇波 SP、印记和效果运行时。命中选择随编辑、撤销/重做、循环和五载体确定性回放，曲线上不新增逐 hit 控制点。

完成结果：562 个公开动作中 455 个在当前场景可运行，62 个由零距离投射物假设补齐；657 条排轴记录中 630 条使用精确所选变体占轴、26 条使用来源动画规划时长，仅米砂 A5 因 control identity 仍缺失使用通用 30F。22 个重点多变体 control 已区分为部分解析、尚未建模和静态证据缺口，不再统称“无法解析”。逐 hit 开关与场景合同已进入历史和五载体回放；120 个测试文件、664 条测试及 50/50 production preview 全部通过，当前停在 M9-R1 等待产品验收。

### M9-R2 全角色派生控制与零时长换人事件已完成，等待产品验收（2026-07-22）

产品要求剩余多变体动作不再统一选择一个 subskill。蓄力长度、松开时机、方向和可选追击属于输入控制，由用户在动作检查器显式选择；资源量、资源消耗、形态、Buff、架势与前置动作属于运行时条件，在输入帧自动选择。组合派生先按资源/状态筛选，再应用用户输入并生成无输入后续；生成层和覆盖报告必须保存控制源、决策帧、条件、所选分支、来源 identity 与解析状态。

切人从当前 600ms 普通动作改为零时长精确帧事件，时间轴显示目标角色头像和向下指针，不占轨道区间，也不直接结算三值。星携技逐角色解析为入场、退场或条件触发，并作为切人事件的确定性子动作生成；子动作保留真实偏移、时长、命中和效果。移动或删除切人事件同步处理子动作，初始前台不自动触发，只有证据支持手动释放的星携技继续留在动作库。五载体、循环、历史和视觉验收必须重建同一派生选择与换人关系。

M9-R2 已完成全角色派生控制、输入选择、零时长切人和星携技触发闭环：20 名角色的 136 个候选 control 均有来源合同，63 个多变体 control 无静默遗漏；已确认的蓄力档位由用户选择，资源/状态分支由输入帧运行时决定。切人只在精确帧改变受控角色，不占普通动作区间、不自行生成三值或状态；旧 600ms 事件迁移后保持原始帧和后续动作位置。

切人触发目录覆盖 20 名角色，17 条绑定可按真实入场/退场关系生成星携技，3 条因动作映射缺失保持静态证据缺口；所有子动作保留自己的真实时长、命中、CD、状态和来源，并由父切人事件确定性移动、删除和回放。星携技已从普通动作库移除，检查器可查看触发阶段、角色归属、条件和来源；同公开技能根的其他变体按自身 control CD identity 结算。完整 `test:trial-release` 通过 125 个测试文件、691 条测试、51/51 production preview 和 41/41 必需能力；Workbench 主块 354,059B gzip、总 JavaScript 735,571B gzip，低于发布硬门槛。桌面与窄屏证据为 `reports/m9-r2d-switch-trigger-desktop.png` 和 `reports/m9-r2d-switch-trigger-narrow.png`。当前停止并等待产品验收。

### M9-R2-R1 检查器、来源文本与长轴验收修复已完成，等待产品复验（2026-07-22）

检查器关闭按钮与 Escape 已通过真实页面交互，关闭后保留动作选中并释放时间轴；Battle 可见文本统一经过安全守门，损坏 raw 来源保留审计身份并回退为语义标签。默认与旧隐式草稿时长统一为 120 秒，并提供 30/60/90/120/180 秒选择、截断守门、稳定内部横向滚动及项目载体回放。127 个测试文件、701 条单测与关键桌面/390px 生产路径通过；上游编码修复后已增量重同步并通过真实中文名称、生成包及 verified-combat 漂移复验，前台无 U+FFFD 的防线继续保留。

### M9-R2-R2 时间轴初始能量直接编辑已完成，等待产品验收（2026-07-23）

三名角色与已配置奇波可在各自能量轨直接修改初始 SP，分别写回角色配置和 `slotId + kiboId` 奇波初始运行状态，并由同一第 0 帧状态驱动曲线、回复、消耗、历史及项目回放；未配置奇波仍保持 `0 / 1` 空槽占位且不显示输入。聚焦 181 条测试、生产构建、引用/包体守门和桌面/390px production preview 均通过，证据为 `reports/m9-r2-r2-initial-energy-desktop.png` 与 `reports/m9-r2-r2-initial-energy-narrow.png`。

### M9-R3 涂山小玉真实机制修正已完成，等待产品验收（2026-07-23）

小玉默认普攻现按 `20/35/47/30/80F` 的输入占轴生成，A5 去除 `240F` 收招尾长；爆发状态切换为 `72/75/72F` 三段链。A5 上下文窗口会在输入帧选择特殊或强化特殊重击，缘结值跨 100 与星决技 `272F` 会进入或刷新 10 秒统一状态，并共同驱动资源轴、Buff 区间与动作形态。被动 `10101061` 已按 8 秒、最多 4 层接入动态属性和后续结算；`10101062` 按当前客户端未实装处理，不注册效果。128 个测试文件、714 条测试、54 条生产预览路径及来源/包体守门均有通过证据；桌面和窄屏证据为 `reports/m9-r3-xiaoyu-mechanics-desktop.png` 与 `reports/m9-r3-xiaoyu-mechanics-narrow.png`。当前停止并等待产品验收。

M9-R3-R1 已将队伍共享印记组整体前置到角色组上方，并用不参与 lane 几何的 `20px` 成对尾槽隔离底部水平滚动条；桌面、390px、120/180 秒长轴及 PNG 导出边界均完成聚焦验收，等待产品复验。

### M9-R3-R2 小玉动作形态与实际占轴收口已完成，等待产品验收（2026-07-24）

小玉普通/强化/特殊/强化特殊重击现分别执行 `10101010/sub0`、`10101010/sub2`、`10101042/sub0`、`10101042/sub1`，`10101010/sub1` 保留为独立连续重击；最终形态由爆发状态、上一动作和派生窗口确定。21/21 个公开动作/形态已分离完整动画与有效占轴，统一 effective timeline 驱动动作宽度、辅助放置、重叠诊断和执行边界。129 个测试文件、723 条测试、真实 Workbench 聚焦流程、来源漂移、applied-source、构建与 `739,861B` 总 JS gzip 守门通过；桌面/窄屏证据为 `reports/m9-r3-r2-xiaoyu-forms-occupancy-desktop.png` 和 `reports/m9-r3-r2-xiaoyu-forms-occupancy-narrow.png`。`10101062` 继续按未实装处理。

### M9-R3-R2-R1 小玉爆发普攻链回归已修复，等待产品复验（2026-07-24）

爆发 A1/A2/A3 的已确认接续窗口现贯通动作草稿、readiness、实际落轴与运行时，星决技和缘结值跨 100 均选择 `10101001/04/05 sub1` 三段链且不再显示“条件待确认”。A3 后重击按 `[0,20)`、`[40,72)` 来源窗口稳定切换 `10101042/sub1` 与 `10101010/sub2`；真实动作库点击、指针拖拽、撤销/重做及保存重载均已复验。129 个测试文件、733 条测试、聚焦 production preview、构建和 verified-combat 漂移审计通过，证据为 `reports/m9-r3-r2-r1-xiaoyu-burst-chain-desktop.png` 与 `reports/m9-r3-r2-r1-xiaoyu-burst-chain-narrow.png`。总 JS gzip `740,444B`，超发布硬门槛 `444B`；本轮按范围不做包体优化，保留为发布前风险。

### M9-R3-R2-R2 小玉全动作隐藏输入派生已接入，等待产品复验（2026-07-25）

小玉 21/21 个公开执行形态及可达包装 control 已完成统一 EventBridge 审计，7 条有直接证据的指定输入派生现共同驱动生成、运行时与 Workbench 的点击、拖拽、跨窗移动和回放。星携技真实入场执行 `10101021/sub0`，当前客户端未发现其派生特殊重击；`10101041` 已确认属于闪避至极限反击包装链，不生成传闻边。129 个测试文件、741 条完整单测、真实 UI production preview、构建与来源漂移守门通过；总 JS gzip `740,445B`，超硬门槛 `445B`，按阶段边界只记录风险并停在产品复验点。

### M9-R3-R3 Workbench 性能收口已完成，等待产品复验（2026-07-26）

Workbench 在保留完整模拟数据与小玉机制结果的前提下，将曲线、日志、来源列表和检查面改为语义投影、窗口化及按需挂载，并对拖拽候选求值做帧合并与 revision 缓存。120 秒、7 动作 fixture 的 DOM element 从 `92,463` 降至 `1,883`，live nodes 从 `590,432` 降至 `11,212`；132 个测试文件、750 条测试、专用 production 性能 E2E、构建及来源守门通过。Workbench gzip `361,550B` 通过主块门槛，总 JS gzip `744,280B` 超发布硬门槛 `4,280B`，按阶段边界只记录风险并停止等待验收。

### M9-R3-R2-R3 派生输入窗口与贴边接续已修复，等待产品复验（2026-07-26）

上下文派生现分别追踪玩家输入帧、后续动作执行起点和前动作关系结束帧，保持 EventBridge 原始半开窗口，并让星鸣技、星决技、爆发 A3、极限反击与普通 A5 在动作块零像素贴边时按确证语义完成派生。审计覆盖 `1,154` 个公开时序来源、`1,342` 条窗口及小玉 `21/21` 个形态、`86/86` 条窗口；132 个测试文件、768 条测试、真实拖拽 production preview、性能 fixture、构建与来源守门通过。总 JS gzip `746,434B` 超发布硬门槛 `6,434B`，依阶段边界只记录风险并停在产品复验点。

### M10-A-R1 单角色战斗解析流水线整改实现完成，等待产品复验（2026-07-26）

角色流水线现按“声明式 recipe -> 通用编译器 -> owner contracts -> verified package -> runtime/UI”单向生成，并由守门派生成熟度和战斗覆盖；小玉当前诚实停在 `runtime-applied / partial`，410 条 raw 缺口归一为 225 条语义记录，其中 99 条仍可能影响玩法结果，不计为 `ui-verified` 或角色完成。120 秒三人队 golden 已改为真实 project compile + simulation，69 条数值断言覆盖三值/SP、缘结与爆发、被动、动态属性和装配传播；owner-scoped 原子发布、双 recipe 保留、失败零写入与重复零漂移均通过。完整 134 文件/779 测试、57/57 production preview 和 41/41 必需能力通过；总 JS gzip `746,821B` 较整改基线净增 `133B`，仍超硬门槛 `6,821B`，按本轮边界仅记录既有发布风险。M10-B 未启动，当前停在产品复验点。

### M10-A-R2 生产多 owner 编排与 owner 自愈已通过产品验收（2026-07-27）

生产同步现自动发现全部角色 recipe，以同一通用编译中间结果合并 owner contracts、verified package、runtime、golden 与 profile/catalog；小玉即时投射物策略已改为声明式 control policy，共享生产生成不再以角色或技能 ID 决定合同。owner 命令会从原始证据重新编译并只写隔离 staging，删除或篡改旧合同仍可重建同 hash，只有 `--all` 发布全局产物。独立复验确认双 owner 生产编排、135 文件/781 测试、57/57 production preview、41/41 必需能力及 character/verified、build、production imports、Workbench data、action status、applied-source 守门全部通过；小玉保持 `runtime-applied / partial`，117 条语义效果、7 条动态属性依赖和 69 条 golden 结果未变。总 JS gzip 超既定硬门槛的状态继续作为已知发布风险保留；M10-A 正式关闭，当前停在阶段边界，M10-B/红宝石未启动。

### M10-B1-R1 红宝石普攻阶段与星鸣技资源事务已完成，等待产品复验（2026-07-27）

普通普攻现只生成 A1-A3，强化 E1-E12 仅在 A3 后有弹或星鸣技等已验证快速入口有效时生成，并逐次耗弹至 0；星鸣技在来源动作第 40F 同帧补弹至 12、增加 1 枚队伍火属性调谐印记并开启 4 秒快速入口。真实 Workbench 拖拽、撤销/重做和回载已通过，authoritative golden 为 114 条断言，完整单测 136 文件/795 条、production preview 58/58；角色继续诚实保持 `runtime-applied / partial`，总 JS gzip 超门槛 `8,362B` 作为已知发布风险保留，当前不启动下一个角色。

### M10-B1-R2 红宝石输入重放与切人派生门控已完成，等待产品复验（2026-07-27）

公开普攻现持久化为输入意图，并由动作开始帧的弹药、快速入口、前序实际形态和 A3 转段窗重放解析 E1/A1；移动、删除、撤销/重做和重载会得到一致结果。E1-E12 默认按实际占轴逐段紧贴，手动间隔仍保留。所有切人附带派生动作共用 CD 物化门，CD 中只留下非占轴诊断，不创建失败星携技块或连锁重叠。完整 136 文件/800 测试、60/60 production preview 及 character/verified、生产引用、Workbench 数据、动作状态和 applied-source 守门通过；Workbench gzip `364,475B`，总 JS gzip `751,445B` 超硬门槛 `11,445B`。当前停在 M10-B1-R2 产品复验点，不启动下一角色。

### M10-B1-R3 红宝石衔接与派生闭包已通过产品验收（2026-07-28）

红宝石当前按完整重导出审计 10 个公开动作、159 条原始窗口，去除跨 subskill 重复边后归一为 37/37 条全部接入的语义转移，19 条仅索引非玩法窗口独立保留，玩法相关衔接缺口仍为 0；A3、换弹、星鸣技、星决技结束和入场星携技均通过统一状态重放开放 E1，强化闪击保持连段序号，空弹、E12、超时、切出和中断统一退出。独立复验确认真实切人会物化 `10300221`，自身第 54F令雷印记 `0 -> 1`，紧贴星携技结束处拖入公开普攻生成 E1-E12；跨窗回退、CD 抑制、撤销和回载均正确。136 文件/818 测试、61/61 production preview 及全部漂移/生产数据守门通过，M10-B1-R3 衔接/派生闭包正式验收通过。该结论不等于红宝石全量战斗机制完成：角色仍为 `runtime-applied / partial`、`characterComplete=false`，保留 5 个 runtime capture 需求和数值/效果静态缺口。Workbench gzip `364,491B`，总 JS gzip `752,607B` 超硬门槛 `12,607B`，风险继续单独保留；当前停在阶段边界，不启动下一角色或包体优化。

### M8-C 调谐印记衰减机制勘误与运行时修复（2026-07-28）

新一轮客户端配置、IL2CPP 类型和本机代码交叉核查推翻了 M8-C 历史记录中的“逐层独立剩余时间”模型。每种属性实际只有一个容器级衰减计时：同属性印记每次增加都会刷新计时，已达 5 层时重施也刷新；20 秒无新增后只减少 1 层，剩余层再开始下一段 20 秒。部分主动消费不重置计时，全部消费使旧到期任务失效。完整证据、二进制哈希、状态机和 `rank-01-末音-米砂-米蒂.json` 的具体违规时点记录在 `reports/tuning-mark-shared-decay-audit-20260728.md`。

项目运行时已改为印记级 `decayDueAtMs + decayRevision`，满层刷新保留零增量审计事件，自然衰减按周期只移除一层；初始状态升级为 v6 的 `decayRemainingMs`，旧逐层状态以最近一次获得对应的最大正剩余时间兼容迁移；周期边界可精确继承共享截止时刻，并在边界恰逢衰减时只落实一层减少。依赖旧驻留时间计算的 DPS 排名必须重算，不能沿用 M8-C 历史验收作为 verified 依据。

### M8-C 小玉与红宝石旧轴回查（2026-07-28）

101010 与 103002 两条 120 秒权威金标已按共享衰减规则逐事件复核。小玉轴的三层火印在 23.45 秒完成最后刷新，31 秒段消费最早两层，剩余层仍在 43.45 秒衰减；雷印单层满 20 秒衰减，风印在 1.7 秒内全消费。红宝石轴的单层火印在 9.9 秒内全消费，单层雷印满 20 秒衰减。两轴均无满 5 层重施，故旧模型与正确模型在这些特定事件排列下恰好同轨，伤害和动态属性期望无需修改。完整时点、旧新对照和回归范围见 `reports/tuning-mark-legacy-axis-recheck-101010-103002-20260728.md`；该结论不豁免其他长间隔或满层轴的重算。

### M10-B2 寒悠悠首轮实现完成，产品复验未通过（2026-07-28）

寒悠悠 10 个公开动作、30 个可达 control、14 个执行形态已进入声明式角色编译链；五段普攻、两段蓄力重击、焰火目标状态、条件爆炸、命名第一被动、动态属性、直接 SP、火印记和三值结果由同一运行时驱动。首轮守门未证明完整因果链，因此角色继续标记为 `runtime-applied / partial`、`characterComplete=false`；无名第二被动不属于当前客户端已实装机制。

### M10-B2-R1 已通过功能验收并关闭（2026-07-29）

M10-B2-R1 已通过功能验收并关闭。真实公共入口现锁定 `E 的7次真实 hit -> 焰火 0 -> 7 -> 重击消费至1 -> 5次条件爆炸 -> Buff/SP -> 后续属性与三值`；关闭一段 E hit 后为 `6 -> 0`，移走 E、撤销和保存回载均由同一重放链重算。引爆后的主控攻击力 `+10% / 24s`、全队调谐强度 `+18/层 / 24s / 最多2层` 和寒悠悠 SP `+2` 均可追溯；星决技 148F 的全队 `2层 / 24s / +36` 与主控 `1层 / 15s / 寒悠悠基础调谐强度10%` 作为不同来源、目标和生命周期并存。

通用效果合同现以 `inheritType` 为唯一切人迁移判据，团队元素布尔值独立保存；寒悠悠两个主控 Buff 会在切人帧迁移且保留绝对到期与寒悠悠公式来源，全队 Buff 不复制，小玉与红宝石自身 Buff 均不迁移。20 名角色的无名第二被动统一归为 N/A。红宝石弹药初值由 `initialRuntimeState.specialResourcesByActor` 通用配置，零距离模拟已完整，真实客户端投射物证据仍独立未完成。

当前寒悠悠 120 秒 golden 保持 76 条精确断言；隐藏大招爆炸按当前客户端未删净废案归为 `not-applicable / legacy-unreachable`，capture 由 11 降至 10、零距离阻断由 1 降至 0。小玉、红宝石与寒悠悠 replay/summary hash 均无漂移，M10 功能验收通过并关闭。角色仍诚实保持 `runtime-applied / partial`；包体超限只作为对外发布风险，当前直接进入 M11-A，不启动第四角色。

R1 后主线不再直接按角色队列扩张，而是按以下顺序推进：

1. `M11-A`：抽出唯一权威的无 UI 战斗核心，Node 与 Workbench 对同一输入生成相同 trace/hash。
2. `M11-B`：建立版本化 Machine Axis JSON Schema 和 `catalog/validate/simulate/compare/explain` CLI。
3. `M11-C`：将 Workbench 收敛为同一 trace 的可视化验收台，保留动作、曲线、状态、Buff、hit 与因果检查。
4. `M11-D`：建立角色场景矩阵及 `extracted -> runtime-integrated -> visually-accepted -> optimization-ready` 四态门禁。
5. `M12-A/B`：在已验收角色上实现批量评估与可解释搜索器；搜索正确性收口后优先实现带机器闭环证明的 `cycle-dps`。
6. `M12-B2`：优先完成带双循环重放、资源/CD/持续状态闭环证明的可持续循环 DPS。
7. `M12-B3`：将全部带风或雷标签的角色、一个统一星临者优化对象、全部含风或雷标签的单/双属性奇波，以及全部公开灵子和装备逐对象提升到 `optimization-ready`，并完成角色-装配-奇波绑定门禁。
8. `M12-C`：以末音做首个三人配队/装配/输出轴联合优化试点，分别输出无韧循环 DPS、有韧循环 DPS 和最快击杀 Top-N；初始前台属于动作轴而非队伍变体，结果必须回灌 Workbench 人工复验。完整冻结规则见 `work/m12-c/STATE.md`。

机器接口与网页不得维护两套战斗逻辑。AI 不能替代运行时证据和产品验收，未达到 `optimization-ready` 的角色、奇波、灵子或装备不得进入正式最优解。新的视觉特效、非必要响应式适配、拖拽手感细修、包体压缩和全角色盲目批量接入暂缓；包体继续记录，但只在对外发布时作为阻断门。详细阶段目标与验收条件见 `DEVELOPMENT_PLAN.md` 的 M11/M12 章节。

### M12-B-R2 已通过产品验收，进入 M12-B2（2026-08-01）

M12-B-R2 已用候选动作的真实资源条件和 canonical 资源轨迹生成最早可执行阈值等待，避免 SP/奇波能量逐整数事件消耗搜索深度；没有正增长来源的资源不会生成等待。多 seed 报告按稳定 actor/action/hit identity 聚合贡献，同时保留每个样本的 trace/hash，聚合贡献与目标指标守恒。独立验收确认提交 `e3777ecf6ae4564a4164e2fd567ff058aa80b9ac` 通过且无新增 P0-P3，M12-B 正式关闭。当前优先实施可持续循环 DPS；M12-C 继续锁定。

### M12-B2 可持续循环 DPS 已通过产品验收并正式关闭（2026-08-01）

Machine Axis 的 `AzPrMachineAxisCycleDps` v1 与 CLI `cycle` 继续由唯一 canonical core 计算显式半开循环区间。R2 对 sampled 使用 cycle-local 共同随机数证明状态闭环，同时保留每个 seed 的独立伤害样本，并结构化输出样本数、均值、样本方差、分位数及 actor/action/hit 贡献守恒；自然暴击波动不再误判为循环泄漏。奇波触发次数由生成层统一分类：`-1` 与 `9999999` 为 unlimited，小正整数为 finite，未知语义保持 evidence-open；河狸仔 520082 与 520087 稳态刷新可闭环，驮驮龙 15 秒 ICD 和真实一次性触发仍拒绝。权威 expected 示例保持 `22.44996643`、4 hit、`cycleDps=4.48999329`。提交 `76530074f6c2fb1d2b88b4eee1d2fd558d01ce2b` 已通过产品验收，M12-B2 正式关闭且不做 R3；下一阶段为 M12-B3，M12-C 继续锁定。

### M12-B3-C15 已通过产品验收，阶段暂停待命（2026-08-03）

M12-B2 已通过产品验收并关闭，M12-B3-A 现从生成数据重算带来源 hash 的固定资格分母；本阶段只建立 optimization qualification，不执行正式配队、装配或输出轴搜索。计划快照包含 10 名带风或雷标签的角色，加上 1 个统一的 `STARBORN 星临者` 优化对象，共 11 个角色优化对象；底层 `199001/199002` 只作为来源身份和运行时外观别名。奇波按离散属性标签选出 22 只风/雷单属性奇波和 21 只含风/雷双属性奇波，共 43 只。装配门禁另包含全部 62 个灵子、137 件公开装备和 12 条套装技能门槛记录。完整 ID/名称清单、筛选与归一化规则和当前源文件 hash 见 `DEVELOPMENT_PLAN.md` 的 M12-B3 章节。

所有角色优化对象、奇波、灵子和装备都必须分别走完 `extracted -> runtime-integrated -> visually-accepted -> optimization-ready`。现有 62/62 灵子和 137/137 装备的静态 profile 可复用；B3-C10 后灵子效果为 38/62 `runtime-applied`、24/62 `dynamic-unapplied`，套装技能为 8/12 `runtime-applied`、4/12 `dynamic-unapplied`，因此当前仍不能取得优化资格。137 件公开装备的 410 条副属性记录全部是确定值，可变副词条为 0；计划不引入随机词条、roll 或词条预算搜索。Machine Axis 需结构化接收角色等级/星赐/临阶、奇波等级/四维天赋/空 DNA/羁绊、灵子等级/突破阶/升星级和装备稀有度/强化/同调，并把结果传播到角色、奇波和伤害；非法或缺失条件在运行前拒绝。当前版本的 `dnaFactors` 规范值固定为 `[]`，不研究、不应用、不枚举 DNA；省略时 canonical 明示为空，非空输入结构化拒绝，DNA 证据不计入资格缺口。所有其余培养参数都是调用方固定的场景条件，不是优化维度，优化器只枚举角色、奇波、灵子、装备 ID、队伍/套装组合及动作轴。装备仍依据 `accessory_level`、`accessory_customed.score` 与 `EQUIPMENT_SCORE_FORMULA_PARAM` 结算，并按实例上的 `bGoldSide/maxValue` 区分缘星 110 与普通最多 100 的同调上限。固定培养 profile 及其解析值必须进入输入、Top-N、replay、Workbench 导入和 build hash，不能按候选静默取满。星临者只生成一份资格 manifest 和一个优化候选，两个底层身份必须编译为相同机制 hash。

M12-C 首个末音优化场景的输入条件仍固定为：全体候选角色 80 级、星赐当前层为 7，应用 `talent_rank` 已完成的 1..6 层属性并全选第 7 层节点；`hero_rank` 已按未实装（废案）收口——不参与培养状态与数值，优化器输入不要求也不消费 hero_rank，原相邻档捕获合同归档。灵子 80 级且不使用同名灵子升星（初始 `star=1`，达到 80 级所需等级上限突破依法解析为 `rank=6`）；装备统一为四星 `+9 / 同调110` 的合法缘星实例；奇波 80 级，四个核心属性天赋均 10 级并解析为四维值 `120`，`dnaFactors: []`，不进行羁绊培养但使用客户端初始有效羁绊 `favor_lv=1`，按 `pet_favorability.levelEffect=900` 以 9% 系数继承角色属性。非空 DNA 在当前版本拒绝，`favor_lv=0` 是缺失/未初始化占位而非合法等级，严格输入必须拒绝。该输入 profile 以 `22f28f1f4b5b0d90` 冻结；搜索只更换各类 ID、队伍/装配组合和动作轴，不改变任何培养值。

角色-装配-奇波组合还需证明静态和动态属性传播、来源/目标、前后台/切人、同帧顺序、状态隔离、保存重放及连续循环。C9 已在 `bd812d64226a371a55a01981a239e33c318c9e98` 通过产品验收；direct PropertyElement 根的装配初始化与 unload 由版本化二进制证据闭合。C10 以 `four-piece-set-stack-runtime-evidence.json` 约束 `Overlying=4` 的单一聚合层数、combineNumber 上限、共享绝对到期、Self 来源隔离与 BeforeDamage 当前包顺序，并由统一 compiler/runtime 接入 `set-skill:2:4` 和 `set-skill:4:4`。11/11 角色优化对象、43/43 奇波、62/62 灵子、137/137 装备、12/12 套装技能和规定绑定场景未全部通过前，阶段不得部分放行，任何 `dynamic-unapplied` 必须结构化拒绝而非 warning，M12-C 保持锁定；UI 美化、包体和纯性能工作不作为资格阻断项。

B3-A-R1 与 B3-B-R1 已分别在 `f902de10c42c2c4dc750be2316fabe3bc026f8cc`、`f846161c4a71bbc2de2b5bed3f598f03344fc692` 通过；普通/缘星实例、固定培养与 DNA=`[]` 合同保持不变。C10-R1 至 C13 均已按各自基线通过。C14 在 `a5434a1e0b01c2d70db1832064e34f63fb44e279` 通过来源身份核查，正式文本与唯一可达旧图冲突的 `set-skill:3:4` 继续保持 `evidence-insufficient`。C15 通过版本化原生证据闭合持久安装根、周期条件复评、有限 Cover 叶与 cycle 相位，接入 `10084/10152/10197`；`10078` 因 `[302,303]` 多 PropertyTag 匹配语义未闭合而不应用。C15 已在 `aafb6aa6c645b7b7490fdba0f71b8941da311f6e` 通过产品验收。当前为 42/62 灵子、11/12 套装技能 runtime-applied、375 条阻断（354 not-implemented + 21 evidence-insufficient）；五类准入仍为空，整个 B3 尚未完成且 M12-C 锁定。任务现暂停待命，未收到用户明确恢复指令前不启动 C16、正式搜索或任何新机制批次。

### M12-B3-E17 阶段五 sub2a 已完成：additionalHitElementDataList 附加命中子叶继承父触发器（2026-08-06）

用户恢复 B3 推进后按 `E17 -> E18` 顺序执行。阶段五 sub2a 把 `additionalHitElementDataList` 的 depth>0 伤害子叶（如 50002504 的 `500251 雷属性共鸣 5秒伤害`，damageType=10）从 `nested-damage-trigger-lifecycle-not-expanded` 提升为 `applied`：子叶继承父根的行为触发器与目标（父命中时派发附加命中/DoT），并加入 nested-wrapper 允许关系集；同时**不修改 `createControlRuntimeHits` 的既有排序/编号**，避免把附加命中当独立 action hit 结算，因此三角色 golden 数值全部保持稳定（对比上一轮失败尝试：附加命中误入 hit 结算导致 101003 多 2-3 hit 与额外韧性/HP，本轮已回退该路径）。

结果：`appliedEffectBindingCount 1202->1321`、`unresolvedEffectBindingCount 2472->2358`、`semanticAppliedEffectCount 574->688`、battle effect catalog `appliedNodeCount 633->739` / `unresolvedNodeCount 2201->2095`；角色 unresolved ledger 的 gameplay-impacting 与 wrapper-or-duplicate 计数同步下降（101010/103002/101003）。包 hash `cbf1dac3723c6ff4b29b5669599999a3edb5938e87ed4c8a1cc6f0890de96b53`（文件 SHA-256 `b1ec554d35dad9ef310bf5260beb0352bbc70270b4cc045e9604f557f34a1164`）；Machine Axis 标准哈希更新为 `9343ae372587433b / fa9920709e3c0aac / 53ac813d8f879176 / 0b410dc9255d2654`。目标 signature 行数未变（每行仍带 layerInfoList/triggerEffectList/pack 等其他阻断），但 `kibo-passive-static-evidence-gap` 与 520059 资产缺口结论不变。

验证：`data:sync-verified-combat` 三角色 authoritative golden 全过；12 个聚焦文件（migration/canonical replay/trace index/package/census/qualification/visual/before-skill/machine-axis/cycle/Workbench）全部通过；全套 Vitest 1422/1428 通过，5 个 process-heavy 文件单独运行全部通过（其中 characterCombatProfilePipeline 与 rubyCharacterCombatProfile 为真实的 unresolved ledger 计数断言，已按新包更新）；8 项确定性审计、production build 与 `git diff --check` 全 clean。

下一阶段任务：**E17 阶段五 sub2b：triggerEffectList/layerInfoList 子叶的真实层数门控**。不能把这两个关系直接并入 nested-wrapper 允许集——101010 的风/雷共鸣层子叶（attributeId 105 能量回复增幅）一旦无条件 applied 会改变角色 golden SP（已实测 currentValue 35.419->36.065 漂移）。实现路径：① 编译期从父 stack 的 `layerInfoList`（layerCnt 1..5 + elementDataList 引用）为子叶生成 `activationConditions`（stackElementId + minLayerCount）；② 运行时为 stack 效果登记实体层数（复用 part3 的 `elementTagLayers`/`elementIdsHeld` 状态通道），条件评估按目标层数 fail-closed；③ 闭合后可顺次处理 pack-lifecycle、`sp-recover-type-not-direct-sp`（recoverType=3 冷却缩减）、`base-function-unverified` 与 `property-formula-not-literal-function-5` 公式族。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E17 阶段五 sub2b 已完成：triggerEffectList/layerInfoList 子叶层数门控（2026-08-06）

sub2b 按 sub2a 记录的方案实现：`triggerEffectList` 与 `layerInfoList` 加入 nested-wrapper 允许关系；`triggerEffectList` 的 damage 子叶与 additionalHit 一样继承父触发器；`layerInfoList` 子叶在编译期从父 stack 的 `layerInfoList`（layerCnt 1..5）解析 `activationConditions[{conditionType:6, layerElementId, minLayerCount}]`，运行时 `evaluateVerifiedBattleEffectConditions` 新增条件类型 6（stack 层数 fail-closed：层数状态未登记时不应用，因此 101010 风共鸣 SP golden 保持稳定）。新增 3 组条件评估单测（满足/不满足/无层数状态）。

结果：目标 signature 开放行 57→38（本轮闭合 19 行）；`publicActionClosure 292/22/52 -> 315/13/38`，`machineOptimizationReadyCount 53->72`；视觉验收 accepted/optimizationReady `230->238`；资格缺口 `82->66`（kibo maturity-not-ready 23->15、kibo visual-blocked 23->15）；`appliedEffectBindingCount 1321->1509`、`unresolvedEffectBindingCount 2358->2262`、`semanticAppliedEffectCount 688->857`、battle appliedNodeCount `739->765` / unresolvedNodeCount `2095->2069`。包 hash `c0dbd2363c1ceb89864a15848c329f8e3337524a4b3f848d57f2d37602768bbe`（文件 SHA-256 `bc40ab75d837c202fc4efe8643034149a622a322b37127ef9296c1a40537c8a1`）；Machine Axis 标准哈希 `5e78e3428420f167 / 07f50f5077ccb7e0 / 6db8d1578df67e1e / 0b410dc9255d2654`；cycle `0dbf93bf / 76595798 / 40a767cf / 13fc3bf3 / 6c0579df`；资格哈希 sourceSnapshot `0798ddc060d5241f` / roster `02cb8ad34997a0db` / manifests `6cb3c231368fd59e` / ledger `e89c9905f37a51fa` / bindingMatrix `c3c7a9addccc7728` / catalog `cd7032bb0d4b53cd`。

验证：sync 三角色 authoritative golden 全过（层门控 fail-closed 保持 SP 数值不变）；15 个聚焦文件全过；全套 Vitest 1425/1428（3 个已知 process-heavy 并行超时文件单独全过：characterCombatProfilePipeline/machineAxisService/periodicPersistentPropertyEvidence 等）；9 项确定性审计、production build 与 `git diff --check` 全 clean。

下一阶段任务：**E17 阶段五 sub2c：pack-lifecycle 与剩余直连族**。剩余 38 行目标 signature 的主要阻断已转为 `pack-lifecycle-semantics-evidence-gap`（如 500025018 调谐提升 pack、500360302 流血触发器）、`sp-recover-type-not-direct-sp`（500368/500369/500370 recoverType=3 冷却缩减，需新增 cooldown-reduction 契约族）、`tuning-mark-max-mismatch`、`property-formula-not-literal-function-5`（水共鸣攻防减少）与 `base-function-unverified`（500360 等伤害公式输入）。建议顺序：先 pack-lifecycle（sustainElement/notDel 生命周期，可复用 C15 的周期根机制），再 recoverType=3 冷却缩减契约，再公式族。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E17 阶段五 sub2c 已完成：pack-lifecycle 包装闭合 + recoverType=3 冷却缩减契约（2026-08-06）

sub2c 分两族落地：① **pack-lifecycle**：`kind==='pack'` 且有已解析子引用（sustainElement/elementDataList/injectElementDataList/triggerEffectList）时按包装根闭合（与 inject 同语义），无子引用的 pack（如纯特效循环 500164006）保持 `pack-lifecycle-runtime-unimplemented` 诚实未解析；② **recoverType=3 冷却缩减**：500368/500369/500370 的 `专属1-直接减少%冷却时间`（负值 valueByLevel）不再报 `sp-recover-type-not-direct-sp`，编译为 `cooldownReduction` 契约（`directSp` 仅保留 recoverType=0，避免运行时误作 SP 回能），runtime catalog 不含 cooldownReduction 因此 golden SP 稳定。

结果：目标 signature 开放 38→23（pack 12 + cooldown 3 = 15 行闭合）；`publicActionClosure 315/13/38 -> 330/11/25`，`machineOptimizationReadyCount 72->85`；视觉验收 accepted/optimizationReady `238->250`（kibo 28->40）；资格缺口 `66->42`（kibo maturity-not-ready 15->3、kibo visual-blocked 15->3）；`appliedEffectBindingCount 1509->1648`、`unresolvedEffectBindingCount 2262->2125`、`semanticAppliedEffectCount 857->859`、battle appliedNodeCount `765->885` / unresolvedNodeCount `2069->1949`。包 hash `d215cd47acf1f384a17276a9a89a806a2dceacfad63201e424831eef35ef8750`（文件 SHA-256 `a307d3dad3742322df07d0a4d7a90187c44f866dcafddafcb66378cbaa499b6d`）；Machine Axis 标准哈希 `86b2461a6edb588c / 0a5dfb5ebed29089 / 67ebc8ab034ea2c2 / 0b410dc9255d2654`；cycle `c69b0fb8 / ba1d68d3 / 6c287110 / 13fc3bf3 / b945c90c`；资格哈希 sourceSnapshot `fd1e0c09ddd36383` / roster `2af3cc7079e12421` / manifests `7c8d802de216d14a` / ledger `77deb8458534ada3` / bindingMatrix `47857e778be98007` / catalog `cc3acf62861a8c80`。

验证：sync 三角色 authoritative golden 全过（冷却缩减与 pack 均不入运行时结算）；15 个聚焦文件全过；全套 Vitest 1423/1428（5 个已知 process-heavy 并行超时文件单独全过：characterCombatProfilePipeline/setThreeSourceIdentityEvidence/machineAxisService/workbenchMachineAxisAdapter 等）；9 项确定性审计、production build 与 `git diff --check` 全 clean。

下一阶段任务：**E17 阶段五 sub2d：公式族与 tuning-mark 上限核对**。剩余 23 行目标 signature 的阻断集中在 `base-function-unverified`（8）、`hp/toughness:damage-formula-inputs-incomplete`（8）、`heal-formula-not-literal-function-5`（7）、`shield-formula-not-literal-function-5`（4）、`property-formula-not-literal-function-5`（6，水共鸣攻防减少）、`tuning-mark-max-mismatch`（11）与 `trigger-frame-missing`（9，scenario-assumed 行混带其他原因）；另有 pack 2、nested-wrapper 1、property-change-type 1。建议先核对 tuning-mark-max-mismatch（11 行，与 C10 调谐层数/combineNumber 上限证据同源），再补 `base-function-unverified` 的伤害公式输入（500360 等），最后处理 heal/shield/property 非字面公式族。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E17 阶段五 sub2d 已完成：调谐上限、公式族、触发接线与零距离场景触发器扩展（2026-08-06）

sub2d 按计划四连闭：① **tuning-mark-max-mismatch**：印记容量以上限证据（overlimit 机制统一 maxStacks=5）为准，`layerInfoList` 只声明“有额外效果的层数”（新增 `effectLayerCount` 字段），仅当效果层数超过容量时报 mismatch——11 行全消；② **公式族**：heal（damageType=5，base 104/108/122）、shield（base 12）、property（base 120 元素层）按 `element_formula.json` 源公式就绪即闭合，同时 runtime catalog 增加 `formulaRuntime.applied` 门禁（未验证公式不进运行时结算，588→403 是诚实收窄）；治疗/伤害命中元素分类修正：damageType=5 元素 hp applied、toughness 显式归零、非字面公式不再报 base-function-unverified，且**治疗元素不进入 hit 生成器**（避免英雄星决 10700213/22 多出 hit 破坏灵魂调谐结算，已回退并验证 soul 测试通过）；③ **触发接线**：`triggerEffectList/zeroEffectList/finishEffectList` 的 `param1` 元素 ID 引用纳入子引用收集（500026036 等），`zeroEffectList/finishEffectList` 加入允许集，`标记元素` 类无子 pack 叶按 verified-zero 处理；④ **零距离场景触发器扩展**：kibo 零距离策略下，无行为轨且无弹道的伤害/治疗根元素在 frame 0 生成 `zero-distance-skill-execution` 场景触发器（与 bulletElements 同源 `scenario-assumed-zero-distance` 证据标记）。

结果：目标 signature 开放 23→**4**（闭合 19 行）；`publicActionClosure 350/5/11 -> 351/8/7`（evidenceClosed 351，unresolved 7 中 6 条为非目标治疗-only 动作因治疗不再计 hit 而回退，目标行不受影响）；`machineOptimizationReadyCount 87->102`；视觉 accepted/optimizationReady `250->251`；资格缺口 `42->40`（kibo maturity 3->2、kibo visual-blocked 3->2）；`appliedEffectBindingCount 1648->1761`、`unresolvedEffectBindingCount 2125->2032`、`semanticAppliedEffectCount 859->960`、battle appliedNodeCount `885->971` / verifiedZeroNodeCount `861->863` / unresolvedNodeCount `1949->1865`、`appliedHitBindingCount 2737->2739`。包 hash `1a8bc794ec138e471a2dabab1aa45c8a81d8179d7bd721b0007d15936510db02`（文件 SHA-256 `54658adb2803e570c75d7e925a85343187dddd9bda5965436640f9068e7b14c1`）；Machine Axis 标准哈希 `09d4ced23265d1d8 / c2093000e7700efd / 9f1b18aba3382a0e / 0b410dc9255d2654`；cycle `d6cabd4b / be5b2ff7 / 48d098fc / 13fc3bf3 / d732e0a3`；资格哈希 sourceSnapshot `7fbd2d35f3432b62` / roster `737cbf7d852a3962` / manifests `50f3649b490bdb49` / ledger `7617b0e0c5207205` / bindingMatrix `85c9172903c8fac8` / catalog `ffdde0ee0e89287c`。

验证：sync 三角色 authoritative golden 全过；16 个聚焦文件全过（含灵魂 10043 风印记 teammate 调谐回归）；全套 Vitest 1426/1428（2 个已知 process-heavy 并行超时文件单独全过：characterCombatProfilePipeline/setThreeSourceIdentityEvidence）；9 项确定性审计、production build 与 `git diff --check` 全 clean。

下一阶段任务：**E17 阶段五 sub2e：剩余 4 行证据缺口收口 + E18 视觉签收**。剩余目标行：500066/500186（非伤害效果根 `宠物大招无敌`/`布鲁达-水属性攻击增益` 无行为触发器且效果目标未绑定，需运行时捕获或新提取的行为接线）、500213（`540074 全属性抗性下降` changeType=2 的属性变更类型枚举证据，需 dump.cs/GameAssembly 的 ChangePropertyElement.changeType 语义）、500323（零距离策略已覆盖但 census 把空原因 scenario-assumed 行计为未证据闭合，需决定计数规则）。E18：当前视觉 accepted 251/254，剩余 3 只奇波视觉阻断与成熟度 2 行+passive 1 行一致，sub2e 收口后即可签收。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E17 阶段五 sub2e 已完成：场景覆盖计数规则、元素级场景证据与剩余证据缺口定位（2026-08-06）

sub2e 三项推进：① **census 计数规则**：`policyCovered` 不再要求 `reasons.length > 0`，空原因 scenario-assumed 行（500323）按策略覆盖闭合；② **动作级场景证据**：`createActionMapping` 把 `scenarioClassification==='applied'` 的元素计为场景覆盖（`scenarioResolvedElementCount`），scenario-assumed 的 applied 效果（`scenarioResolvedEffectCount`）与场景命中一起决定动作 `scenario-assumed-zero-distance` 状态，`blockingUnresolved` 不再包含场景已覆盖元素——500004/500093/500399 及 6 条非目标治疗-only 动作闭合，`publicActionClosure` 未解析降到 0；③ **500213 证据定位**：dump.cs 确认 `TChangePropertyElementParams.EChangeType` 枚举 `BattleProperty=0 / PlayerProperty=1 / SpacialProperty=2`，540074 的 changeType=2 是**空间属性**而非战斗属性，按产品范围属于需决策项（不能按战斗属性闭合）。

结果：目标 signature 开放 5→**3**（500066/500186/500213）；`publicActionClosure 351/8/7 -> 358/8/0`；`machineOptimizationReadyCount 102->109`；视觉 accepted/optimizationReady `251->252`（kibo 42/43）；资格缺口 `40->38`（kibo maturity 3->1、kibo visual-blocked 3->2）；动作覆盖 `scenarioResolvedActionCount 152->504`，未解析动作全部携带显式原因（消除静默遗漏）。包 hash `9c319770f8ae63dcc9ff24c9263363c648f313b1076aa1a2c714587719067f75`（文件 SHA-256 `8fb766285845e1aff36daac9e00625efc17de055d08671b3947af58a926aeaa3`）；Machine Axis 标准哈希 `1c383b0496821da0 / e50711968e6c9cb5 / 8fd73d143ec97d1a / 0b410dc9255d2654`；cycle `847a0aff / 22def2a0 / 38f15b8e / 13fc3bf3 / 34e4e22f`；资格哈希 sourceSnapshot `3c0af523ecbd6bf7` / roster `3476adc279741fcc` / manifests `bf32fcf1de57c734` / ledger `03281bb971624cef` / bindingMatrix `3ae46ba540b95791` / catalog `9f25946d261d3111`。

验证：sync 三角色 authoritative golden 全过；16 个聚焦文件全过；全套 Vitest 1426/1428（2 个已知 process-heavy 并行超时文件单独全过）；9 项确定性审计、production build 与 `git diff --check` 全 clean。

下一阶段任务：**E18 奇波视觉签收收口（外部证据/产品决策门禁）**。剩余 3 行均无法由代码侧闭合：500066/500186 的非伤害效果根（宠物大招无敌、布鲁达水属性攻击增益）需要运行时捕获或新提取的行为接线证明触发器与效果目标；500213 需要产品决策（SpacialProperty 是否计入奇波战斗资格，或运行时捕获证明其不影响三值结算）。当前视觉 accepted 252/254、machineOptimizationReady 109，E18 签收需这 3 行对应的 2 只视觉阻断奇波 + 1 只成熟度阻断奇波通过上述门禁；一旦外部证据或产品决策到位，重跑 sync → 资格 → 视觉 → 守门即可完成 E18。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub1 已完成：Pet SubSkill 行为接线证据接入，500066/500186 闭合（2026-08-06）

从原始客户端补导出缺失的 `skill_control_50006601/50018602/50021301` 主控制（`C:\Codex\AzPr Extractor\AzurPromilia_Data` → `ExtractedAssets\Unity\default_package\ResourcesAssets\Config\Battle\SkillList`），确认三份主控制 7 月 18 日已有完整 typetree，但同步管线 `createExternalGameplayObjectFileIndex` 只索引 Hero SubSkill，奇波控制的 `m_FileID=2` 轨道引用无法解析。改动：① 新增 `PET_SUBSKILL_ROOT` 与 `createPetExternalGameplayObjectFileIndex`，`readGameplayObjectReference` 按 `skill_control_5xxxxx.asset` 作用域选择 Pet 索引（Hero 索引行为不变）；② `collectGameplayBehaviorSourceFiles` 按内容哈希去重，排除与主控制字节相同的 `__2.json` 重复副本，避免把主控制自身当作行为源产生无帧无目标伪触发器（该伪触发器曾让 `coveredAsChild` 过滤失效，把 540004 根节点重新推为 unresolved）。结果：**目标 signature 开放 3→1**——50006601（兔耳鳐大招无敌）与 50018602（布鲁达水属性攻击增益）经 Pet 子技能行为接线获得 startFrame/目标（50018602 的 540004 攻击增益经 pack 500186004 frame 22 team-actors 子叶闭合），全部 `evidence-closed`；仅剩 50021301 `property-change-type-not-battle-property`（SpacialProperty，产品决策）。publicActionClosure 358/8/0→**360/6/0**（无 unresolved）；machineOptimizationReadyCount 109；视觉 accepted/optimizationReady 252/254（kibo 42/43）；资格缺口 38 不变（kibo 3 条对象缺口全部收敛到 500185：maturity-not-ready + visual-blocked + passive-static-evidence-gap 同一只）。包 hash `1ec50f54…`（文件 sha `8fb76628…`→`1ec50f54…`；内部 packageHash `3965abec…`），Machine Axis 标准哈希 `6a5ce609 / af6f173c / b1c3c9a8 / 0b410dc9`，cycle `94828dc1 / d599fb2c / c4bb8246 / 13fc3bf3 / 4c02bab7`，资格哈希 `454e65b0 / 4d85f98e / d60244f5 / 2dc0e41c / dc8fbb0a / 4c076abe`。同步更新：FROZEN_B3_SOURCE_HASHES.verifiedMechanics、3 个 character-acceptance fixture、4 个 machine-axis fixture、m11 集成基线、b2 cycle 验收报告、b3 验收报告哈希、迁移/包/覆盖/Workbench/canonical/census/cycle 测试锁定。验证：全套 Vitest 1427/1429（2 个已知 process-heavy 并行超时文件单独全过）、10 项确定性审计 clean、production build 与 `git diff --check` 通过。

下一阶段任务：**E18 sub2 —— 剩余 1 行 + 1 只奇波的外部门禁**。50021301（菇噜噜 540074 全属性抗性下降，changeType=2 SpacialProperty）需产品决策：SpacialProperty 是否计入奇波战斗资格，或提供运行时捕获证明其不影响三值结算；500185（被动证据缺口，E16 已定位 520059 resourceMap 不完整及 520004/005/006/007 触发形状）需从原始客户端补提取完整 resourceMap 或登记精确阻断原因。两者通过后重跑 sync → 资格 → 视觉 → 全套守门，视觉 252/254 签收剩余 2 只并关闭 E18。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub2 已完成：500185 区域光环被动证据闭合，奇波资格缺口清零（2026-08-06）

新增 `parseAreaAuraPropertyPassive`（`generate-kibo-headless-census.mjs`）：验证行为注入单个区域检测元素（`areaType/Radius/CheckInterval/Duration` + `ElementAddListWithDelete`）且控制 resourceMap 恰为「区域 + 属性」两个元素的形状，输出机制族 `equipped-kibo-area-aura-property-effect`。520059 华丽姿态因此闭合：520059000 区域检测（半径 15m、500ms 检查、Duration -1）→ ElementAddListWithDelete（CampType=1）→ 520059006 攻击减少（ATK -20%，dynamicPercent，time -1）对范围内敌人持续施加；`orphanElements` 明确登记 SwitchEnter 孤儿链 520059001→002/005→003/004（`passive-switch-enter-trigger-chain-not-in-control-resource-map`，当前客户端技能文案只描述光环，该链无任何控制/行为/元素引用边，不声明为激活）。结果：**pvePassiveMechanics 40→41 evidence-closed / 4→3 unresolved；machineOptimizationReadyCount 109→110；500185 成熟度 machineOptimizationReady=true、remainingGaps=[]；视觉 accepted/optimizationReady 252→253/254（kibo 42→43/43）；资格缺口 38→35，kibo byObjectKind 3→0（奇波缺口清零，剩余 33 角色 + 2 套装）**。同步更新：kibo census/maturity/visual/qualification 输出、验收报告哈希（`0ef9bc82 / 92cc0ab6 / 656f4c56 / c4ec8312 / 40247c28 / d497f807`）、census/visual/qualification/运行时被动生成测试锁定。验证：全套 Vitest 1427/1428（仅已知 process-heavy `characterCombatProfilePipeline` 并行超时，单独全过）、11 项确定性审计 clean、production build 与 `git diff --check` 通过。

下一阶段任务：**E18 sub3 —— 500213 SpacialProperty 证据收口（非资格 roster，属 census 目标行）**。二进制确认 `changeType=2` 实际是 `ESpecialPropertyType`（1=ALL_PROPERTY_SHOOTDMGUP 全属性伤害增幅 / 2=ALL_PROPERTY_DEFENSE 全属性受伤减免），540074（specialPropertyType=2，-0.91%，16s）是真实战斗修正而非空间属性；当前运行时未建模该族，需产品决策（是否纳入战斗资格）或实现 all-property damage modifier 机制。500213 不在 43 只资格 roster 内，不阻塞 M12-B3 资格/视觉；若产品同意按“战斗修正但暂不参与三值结算”登记，可在 census 把该行改为精确阻断 `all-property-damage-modifier-runtime-unimplemented` 或实现后闭合。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub4 已完成：剩余 3 条 PVE 被动全部解析，被动缺口清零（2026-08-07）

为 520004/520005/520006 实现三个严格形状解析器（`generate-kibo-headless-census.mjs`）：① `parsePeriodicBeforeDamageCritPassive`（520004 激运：每 2s 时间环 → BeforeDamage 武装 → 下次攻击 CRI +10000 必暴，资源账目 3 元素）；② `parseAfterReceiveDamagePoisonDotPassive`（520005 剧毒皮肤：受击 30% 概率 → 攻击者中毒 10s/2s tick，30% ATK 水属性 Dot，资源账目 3 元素）；③ `parseAfterReceiveDamageRetaliationWithStaticPropertyPassive`（520006 燃火甲壳：静态 DEF/MDEF +30% + 受击 50% 概率反击 30% ATK 火属性 Dot，资源账目 5 元素）。概率约定由数据+文案互验：`triggerConditionList` 恒为 `10000/200001` 门禁，实际概率 = `(10000 - functionParams[25]) / 10000`，并要求与 `describe` 中“X%概率”一致（520005=30%/fp25=7000、520006=50%/fp25=5000），不一致即拒绝解析。结果：**pvePassiveMechanics 41/3 → 44/0（全部被动 evidence-closed/runtime-ready）；machineOptimizationReadyCount 110→117（500083/084/085/095/096/213/313 七只就绪）；triggerLifetime unlimited 15→18**；资格缺口保持 35（kibo 0）、视觉 253/254（kibo 43/43）。资格哈希 `bd7aaf98 / 5dc5125c / 50c24650 / 898cd99f / e7525531 / a9ee6c54`。验证：全套 Vitest 1427/1428（仅已知 process-heavy `characterCombatProfilePipeline` 并行超时，单独全过）、11 项确定性审计 clean、production build 与 `git diff --check` 通过。**剩余 5 只非 roster 奇波公开动作缺口（500066/500081/500186/500261/500262）**：502001 共享主动（水属性魔法伤害 base function 2，50701320 35% 魔法）需魔法伤害公式验证与运行时 MATK 支持；502004（500066 主动）需嵌套包装公式验证；50008104 的 500081044 永霜诅咒冰抗下降（attr66，-300/20s）在任何控制/行为/元素中无触发边，属诚实证据缺口。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub5 已完成：502001 共享主动公式回退修正，水弹命中全部结算（2026-08-07）

根因：子弹注入元素 510002017（水弹 12%，damageType 3 / 水属性，baseIntParams=[1,2]、functionParams[0]=1200）的 `formulaParams` 为**空容器**（function_1=0/function_2=0/formulaParamValues=[]），sync 的 `formulaParams?.x ?? baseIntParams?.[x]` 回退因空容器存在而失效，导致 base=0/common=0/level-ratio 缺失 → 每次命中的第二个伤害元素被误判未验证。修复：新增 `resolveElementFormulaInputs(tree)`（formulaParams 全零/空时视为缺失，回退 baseIntParams/functionParams），应用于命中绑定、目录节点构建与持久修正系数读取三处。结果：**502001 水弹 500186/500261/500262 三只 evidence-closed；publicActionClosure 361/5/0→364/2/0；appliedHitBindingCount 2748→2757（每次命中 35% + 12% 双伤害元素全部结算）；machineOptimizationReadyCount 117→120**。520082 practical-unlimited cycle 语义修正：combatHitCount 3→6、loopHpDamage 39.09→93.18（此前每击只结算一个伤害元素）；复合被动测试按“首击第二个元素与减益同帧、减益后结算”修正断言（从第二击起全部受益）。三角色 golden 实际数值不变（仅哈希更新）。包 hash `eaf9690f…`（内部 `ea800e86…`），Machine Axis 标准哈希 `e5b4571d / a0dafe24 / 4d2815aa / 0b410dc9`，cycle `ec65e3d5 / 589634d5 / d32051bd / 13fc3bf3 / baf19955`，资格哈希 `210b854e / 69766b66 / 16692087 / 44f9eb32 / 5621ba67 / 525b2d11`。验证：聚焦 14 文件 282 测试、全套 Vitest 1427/1428（1 个已知 process-heavy 单独全过）、11 项审计 clean、production build 与 `git diff --check` 通过。**剩余 2 只非 roster 奇波公开动作缺口（500066/500081）**：502004（500066 主动，nested-wrapper + 公式验证）与 50008104（碎冰兔 break，500081044 永霜诅咒冰抗下降 attr66 -300/20s 无任何触发边，诚实证据缺口）。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub6 已完成：502004 公式别名 + sustainElement 嵌套关系，机器就绪 121/122（2026-08-07）

502004（500066 主动毒液弹）剩余两个阻断：① 毒dot伤害元素 50701325 使用 base function 110，而 `SUPPORTED_BASE_FUNCTION_IDS` 缺 110——`element_formula.json` 证据显示 id 110 与已验证的 id 4 表达式相同（`source.ATK[0]*A/10000`），把 110 加入支持集；② 每2秒触发（50701324）经 `sustainElement` 维持 火属性残响（element 103，base 116 层数公式，英雄侧 triggerEffectList 早已 applied）子伤害节点，`sustainElement` 不在嵌套允许集 → `nested-damage-trigger-lifecycle-not-expanded` + `nested-effect-wrapper-semantics-unresolved`；在 `classifyBattleEffectNode` 伤害深度分支与 `createControlRuntimeEffectBinding` 允许关系列表中加入 `sustainElement`。结果：**500066|502004 evidence-closed；publicActionClosure 364/2/0→365/1/0；appliedEffectBindingCount 1751→1801（sustainElement 族广泛闭合，semanticAppliedEffectCount 962→1006、appliedNodeCount 972→997）；machineOptimizationReadyCount 120→121（剩余仅 500081）**。红宝石/角色 profile unresolved ledger 同步修正（sustain 节点从 wrapper 转入 gameplay：ruby raw 438→437、wrapper-or-duplicate 23→22；pipeline raw 302→301、wrapper 32→31），三角色 golden 实际数值不变。包 hash `df13f676…`（内部 `7ba530f6…`），Machine Axis 标准哈希 `33d96fe7 / 6863ed12 / 5a9b3187 / 0b410dc9`，cycle `a656e8ae / 167be8ad / 761f114d / 13fc3bf3 / bd9096b3`，资格哈希 `4d3a49b4 / d6e3249e / 975a21af / 43d8831d / dbfd2277 / 4127198e`。验证：聚焦 14 文件 282 测试、全套 Vitest 1427/1428（1 个已知 process-heavy 单独全过）、11 项审计 clean、production build 与 `git diff --check` 通过。**剩余 1 只非 roster 奇波（500081 碎冰兔）**：50008104 break 的 500081044 永霜诅咒冰抗下降（attr66，-300/20s）在控制/行为/其他元素中均无触发边（battle-element-assets 全量扫描确认仅资源图自引用），属诚实证据缺口，需新提取完整 resourceMap 或产品决策/运行时捕获。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E18 sub7 已完成：500081044 登记死分支，奇波缺口全部清零（2026-08-07）

用户产品决策：把 500081044（碎冰兔 break 50008104 的永霜诅咒-冰抗下降，attr66，-300/20s）登记为死分支。按 10095 既有模式实现：sync 新增 `PRODUCT_CONFIRMED_DEAD_BRANCHES` 注册表（controlSkillId/elementId/pathId/decision/decisionSource，pathId 用字符串避免 JS number 精度丢失）与 `resolveProductConfirmedDeadBranch`；`createControlRuntimeEffectBinding` 对死分支元素过滤 trigger/target 缺失原因、强制 `verified-zero`（不参与三值结算）、绑定挂 `deadBranch` 决策记录；包顶层新增 `excludedDeadBranches` 决策清单。结果：**50008104 evidence-closed；publicActionClosure 365/1/0→366/0/0（全部证据闭合）；machineOptimizationReadyCount 121→122/122（全部奇波就绪）；verifiedZeroEffectBindingCount 9→12、dynamicProperty verified-zero 2647→2650**；资格缺口保持 35（kibo 0）、视觉 253/254（kibo 43/43）。包 hash `a501f5cd…`（内部 `09409efa…`），Machine Axis 标准哈希 `03352d8a / c55e9aa6 / 1b9f5ece / 0b410dc9`，cycle `5bd15ea1 / 9ae64ae9 / fb5236f1 / 13fc3bf3 / 53638229`，资格哈希 `9db681b8 / b0deeb53 / 67c797e2 / 1ec02a75 / 986e84a9 / ca8e3fd4`。验证：聚焦 14 文件 282 测试、全套 Vitest 1427/1428（1 个已知 process-heavy 单独全过）、11 项审计 clean、production build 与 `git diff --check` 通过。**奇波侧收口完成：资格 kibo 0、视觉 kibo 43/43、census 目标 signature 0、被动 44/0、publicActionClosure 366/0/0、machineOptimizationReady 122/122。剩余非奇波项：set-skill:3:4（C14 来源冲突，产品决策/新证据）与 33 角色资格阻断（既有范围外）。**每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E19 sub1 已完成：奇波动作重分类（槽1=普攻、槽2=主动），公开动作 366→448（2026-08-07）

用户确认奇波槽位语义：**pet.json `skillList` 槽 1 全部是普攻（normal-attack），槽 2 才是主动技（active）**，且两者都是自动释放技能。此前目录把单技能奇波（40 只）的槽 1 技能误标为 active，双技能奇波（82 只）的槽 1 普攻被丢弃，动作库只有 signature/active/break 366 个。本轮完成数据重分类与全链路基线：

- `generate-azpr-data.mjs`：`createKiboActionSpecs` 改为 `[signature, normal(slot1), active(slot2), break]`（slot2 不存在时为 null）；wiki 表单映射改为「技能2=槽1普攻（双技能时）、技能1=槽2主动、单技能时技能1=普攻」，122/122 与 pet 表精确互验（技能名/图标 0 失配）；`sourceSkills` 新增 `normalSkillId`，`activeSkillId` 仅槽 2 存在时非空；目录动作新增 `selfCooldownMs/selfCooldownGroup/gcdMs/petSkillLogicTag/aiToken`（skillsub_logic 源，GCD 字段名为大写 `GCD`）。
- `workbench-kibo-action-catalog.json`：122 只 ×（1 普攻 + 0/1 主动 + 1 大招 + 1 合击）= **448 个动作**，78 个普攻/主动技能全部有 skill_control 时长资产；schema 白名单加入 `normal-attack`。
- `sync-verified-combat-mechanics.mjs`：M9 分母 563→**645**（角色 197 + 奇波 448）；kibo 门禁改为按目录逐只校验必需动作种类（全量普攻/大招/合击 + 有槽 2 才要求主动）；`resolveKiboControlVariantSource` 按槽位选择；候选去重与绑定身份加入 `actionKind` 尾段（500066 槽1/槽2 同为 502004 的歧义由此消解，运行时可经 `eventType/actionKind` 消歧；`getVerifiedCombatActionMapping` 前缀仍兼容旧格式）。
- kibo 普攻走**标准 timing 路径**而非英雄普攻输入链（sync 编译、`resolveActionBinding`、`resolveAttackInputChainAction`、`resolveActionControlSkillId`、`getVerifiedDerivedControlContractForAction`、attack-input-chain 统计与 actionBindings 均按 `ownerKind !== 'kibo'` 分流）；`hasValidAttackInputChains` 只校验角色普攻。
- census：`publicActionClosure 366/0/0 → 448/0/0`，`machineOptimizationReadyCount 122/122`，`active` 就绪 82 只（40 只单技能奇波无主动不再被误判）；资格缺口保持 35（kibo 0），视觉 253/254（kibo 43/43）。
- 基线更新：fixtures/报告包哈希（内部 `ea9c9048…`、文件 SHA-256 `9eba8df1…`）、Machine Axis 标准哈希 `4e1aeb54 / fffb2c53 / 9076ad82 / 0b410dc9`、cycle `fb7026c9 / a4e25bc2 / c4013a2f / 4ba71bd3 / 13fc3bf3`、资格哈希 `5f8c6621 / 22d0c76f / 451433c8 / 930fb89c / caed3995 / 6226d601`；角色/奇波 golden 与 skill-asset 证据计数（外部元素 151 技能、伤害字段 412 对象等）同步。
- 验证：全套 Vitest 1428 通过（仅已知 process-heavy 并行超时文件单独全过：characterCombatProfilePipeline/setThreeSourceIdentityEvidence/machineAxisService/Workbench 等）、11 项确定性审计 clean、production build 与 `git diff --check` 通过。

下一阶段任务：**E19 sub2：排轴器/计算核心自动补齐奇波普攻+主动技时间轴**。用户要求拖入大招/合击等奇波动作后，按知识库 `blue-origin-mechanics-review/pet-skill-release-mechanics.md` 的自动释放规则（无条件 tag=0 走 AI 行为树、事件类 tag=80/10|7、冷却/selfCD/GCD、大招合击占用互斥）自动生成普攻与主动技释放时间，用户与优化器都不再指定这两个动作；搜索候选将只保留 signature/break（已生效），当前 search 边界断言 20/21 为无自动补齐时的中间值，sub2 完成后将按自动补齐后的结果修订。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E19 sub2 已完成：排轴器自动补齐奇波普攻+主动技时间轴（2026-08-07）

新增 `src/machine-axis/kiboAutoCastScheduler.js`：`machineAxisService.prepare()` 在 normalize 之后、模板/排程之前，对**每只拖入了特性技/合击技的槽位奇波**自动生成普攻与主动技动作（未拖奇波动作的槽不生成，用户与优化器都不再指定这两个动作）：

- 规则（来源 `blue-origin-mechanics-review/pet-skill-release-mechanics.md`）：主冷却 `coolDown`、同 `selfCDGroup` 互锁 `selfCD`、全局 `GCD`、技能占用；大招/合击占用窗口（PetUltimate/JointStrikeSkill，行为树停止）内不自动释放，且自动施放不得与用户动作重叠；`petSkillLogicTag=0` 无条件就绪即放，事件类（80/10|7/10/5#2）以 `autoCastRule.evidenceStatus='planner-simplified'` 显式登记（不冒充实机事件）；优先级 active 先于 normal。
- 生成动作带 `autoCast: true` + `autoCastRule`，id 含 slotId（`kibo-<id>-<slotId>-auto-<kind>-<seq>`，同名奇波多角色不冲突）；draft/项目动作保留标记（`createWorkbenchActionDraft`/`normalizeWorkbenchActionDrafts`/`createKiboEventAction` 链路补全），**导出/持久化时剥离自动动作**（`workbenchMachineAxisAdapter.createContractFromProject` 过滤 `autoCast`），重新导入时确定性再生成，保证 round-trip hash 一致。
- 搜索候选已只枚举 signature/break（sub1 生效）；`m11-b-three-actor-120s` fixture 现为 14 用户 + 28 自动 = 42 输入动作、44 执行（含 2 个切换），Machine Axis 标准哈希 `db654c65 / fffb2c53 / 2f10dd81 / 6e8efc26`，Workbench trace `0d2c57b1`；cycle 默认轴哈希 `4e03ec02 / 86ddc298 / aaa72349 / 81a497e0 / 41260534`（纯角色 cycle 指标不变：22.44996643 / 4.48999329）；search 边界最优仍为 20.5（最优轴不含奇波动作，不受自动补齐影响）；500206 被动循环因自动普攻触发次数 1→2，断言已按新行为更新。
- UI：动作库 kibo 区只保留特性技/合击技可拖入，新增「奇波普攻与主动技为自动释放」提示与普攻标签；Workbench 摘要显示「机器输入 42 / 实际执行 44」。
- 验证：全套 Vitest 1431 通过（仅已知 process-heavy `characterCombatProfilePipeline` 并行超时，单独全过）、11 项确定性审计 clean、production build 与 `git diff --check` 通过。

### M12-C 奇波自主动作产品范围修订（2026-08-11，覆盖 E19 sub2 当前行为）

用户决定延后奇波自主 AI 实现。当前排轴器、Workbench 与优化器不再生成、拖入或评分奇波普攻（`normal-attack`）和主动技（`active`）；只计算奇波特性技/大招（`signature`）、合击（`break`/joint attack）与已验证被动。E19 sub2 上述自动补齐记录保留为历史实现说明，但不再描述当前产品行为。

- `src/domain/kiboAxisActionScopePolicy.js` 冻结 `m12c-kibo-axis-action-scope-v1`：自主动作状态为 `not-generated-not-scheduled-not-scored`，恢复时必须升级版本并闭合 NodeCanvas、优先级、初始延迟、重施 cadence 与触发 authority。
- 完整 Kibo action catalog 和 mechanics evidence 不删除；Machine Axis catalog 发布顶层 scope policy，并按 action kind 确定性分类。旧项目或手工合同显式输入自主动作时返回 `machine-axis-kibo-action-product-deferred`，不会把来源存在误报为可执行。
- 搜索器与 Workbench 共享同一 classifier，只暴露 `signature` 和 `break`。编译阶段不物化 auto-cast action 或 derivation registry，因此三目标不会再被 cadence-open 诊断阻断。
- 正式准入对 43 只 admitted Kibo 做 71 个 deferred autonomous surface（43 普攻、28 主动技）及 43 signature/43 break 的全量普查，并绑定 qualification、catalog、scheduler、search generator 和 scope policy hash。该检查只证明产品范围一致，不声称自主 AI 已实现。
- 该修订会改变部分既有验收轴的 canonical 编译身份，即使伤害评价未变；自动化只更新代码回归常量，不自动续签产品记录。首轮运行时比较确认 103002、107001、107002、108003、112001 受影响；随后完整同步 M10/verified golden 又使 101010、102001、103002、107002、108003、109001 的 qualification subject 更新。用户明确要求先完成角色签收，最终 101010、102001、103002、107001、107002、108003、109001、112001 均绑定实现基线 `be60e68d1c1bcf77a962426ddb0af37fc384c4da`；199001、199002 未漂移，101003 保持 pending。原场景身份与截图 SHA 均未更换。

下一阶段任务（重排后的 M12-C 前路线图，E20 起按依赖顺序推进）：

1. **E20 角色管线打通（33 个角色缺口）**
   - E20-1 严格培养运行时基线：11 个优化对象全部接入严格培养合同（星赐 7 层 + 第 7 层节点全选 + talent_rank 1..6 层属性 + 固定 profile `22f28f1f4b5b0d90`，不再含 hero_rank）。E20-1a 已把星赐节点技能等级（`skillUpgrade`）接入 canonical 核心技能等级通道并进入 applied 账本；hero_rank 已由 E20-1c 按未实装（废案）收口，属性/技能可用性不再要求捕获。
   - E20-2 按正式 9 人 roster 推进角色验收：109001 末音已完成机制收口并停在产品视觉签收；随后只做 102001 莉莉、107001 西芙莉雅、107002 米砂、108003 米蒂、112001 姬瑟贝露。101010/103002 保留既有基线，108001/111001 已按产品场景排除，STARBORN 由 E20-3 单独归一化。每个对象分别走 `extracted -> runtime-integrated -> visually-accepted -> optimization-ready` 并独立签收。
   - E20-3 STARBORN 统一对象：199001/199002 别名归一化、`actor-static-profile-missing` 清零、机制 hash 一致。
2. **E21 套装技能收口（已完成）**：`set-skill:3:4` 已按产品裁决以唯一可达执行图为权威来源；正式本地化中的“普攻叠攻击”判定为旧文本。12/12 套装技能现均为 `runtime-applied`、视觉签收并达到 `optimization-ready`。
3. **E22 绑定矩阵与正式准入（依赖 E20）**：角色-装配-奇波绑定矩阵全绿（装配→角色、角色→奇波继承、来源/目标、前后台/切人、同名奇波跨 owner 隔离、同帧顺序、保存重放、连续循环），9/9+43/43+62/62+137/137+12/12 全绿且 hash 一致，`m12cLocked` 解锁。
4. **E23 M12-C 末音试点（解锁后）**：末音必选，从其余正式对象选择两人；在固定培养与合法装配池上，分别搜索无韧循环 DPS、有韧循环 DPS、最快击杀三个独立 Top-N，并自动回灌 Workbench 人工复验。初始前台属于轴；循环初始资源与击杀轴 SP/红宝石弹药白名单按 `work/m12-c/STATE.md` 执行。

依赖与并行：E21 已关闭，E22 只依赖 E20 角色收口；kibo/灵子/装备/套装侧无需新增机制工作，只等绑定矩阵放行。E20 内各角色可并行推进（末音与候选队友优先），hero_rank 已收口不再占用并行捕获资源。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-1 已执行：严格培养运行时基线 + hero_rank 相邻档捕获合同（2026-08-07）

目标是把 11 个角色优化对象的严格培养合同（星赐 7 层 + 第 7 层节点全选 + talent_rank 1..6 层属性 + hero_rank 80 级合法突破档 3 + 固定 profile `c432bd0a`）接入并逐对象验证，先清掉 11 条 `strict-character-cultivation-runtime-partial`。本轮完成可静态闭合部分：

- **hero_rank 相邻档捕获合同**：`hero-rank-runtime-evidence.json` 新增 `adjacentRankCapture.expectedDeltas`——按 12 个来源身份（10 名角色 + STARBORN 199001/199002）从 `hero_rank.attribute` 计算 80 级空装配 rank3−rank2 的预期差分（如 101010/103002/107002/108001/112001/199001/199002=`1001#810`，107001/108003=`7#750`，109001=`58#830`，111001=`53#830`，102001=`1003#1040`）；捕获到达后由 `validateHeroRankAdjacentRankCaptureComparisons` 自动按预期差分校验放行。
- **静态上游路径边界**：反汇编确认 PlayerModule.HeroData/HeroStore 面板构建方法为混淆分发桩（static class-init guard + `[rax+0x60]` 虚派发），`rankTableLookupObserved=false`，无法静态证明服务端 `HeroAttrInfo` 面板是否已含 hero_rank.attribute；结论新增 `staticClosureBoundary`，明确该维度必须实机相邻档捕获，不伪造放行。证据文件新增 RefreshHeroSkill 观察（RVA 0x2458F50），并保持原 Populate/RefreshAttributes/Populate(HeroItemInfo) 观察与调用边断言。
- **验证器**：`assertHeroRankExpectedDeltaCoverage`（12 条、80 级、rank2/3、空装配、非空差分）与 `validateHeroRankAdjacentRankCaptureComparisons`（captured 时必须逐源匹配预期差分，否则拒绝）接入 `readHeroRankRuntimeEvidenceSource`。
- **11 对象基线测试**：新增 `heroRankAdjacentRankEvidence.test.js`，为 11 个优化对象逐个构造严格 profile（星赐 7 层全节点、四维天赋 10 级、羁绊 1、灵子 80/6/1、五部位 4 星 +9/同调110 缘星实例）并 resolve+project：`character.level/starGiftRank/starGiftNodeAttributes/completedStarGiftAttributes/levelBreakthroughLegality`、kibo、soul、equipment 全部 `appliedDimensions`；`unresolvedDimensions` 精确锁定为三个证据族：`character.starGiftNodeSkillLevels`（星赐节点技能等级运行时，232/420 节点带升级，属后续 E20-1a 运行时实现）、`character.levelBreakthroughAttributes`、`character.levelBreakthroughSkillUnlocks`（hero_rank 捕获/来源核对）。
- 冻结哈希：`heroRankRuntimeEvidence` 重基线为 `3e38b30f…`；资格摘要哈希 `9b04428d / e1b776a3 / 796977fe / b97033f3 / cfd5a025 / a36f4cc4`；资格缺口仍 35（11 条 strict-cultivation 与 24 条其余角色/套装阻断不变），`m12cLocked` 保持 true。
- 验证：新增 3 测试 + 全套 qualification 目录 101 测试 + machineAxisService 14 测试全过；optimization-qualification/visual/kibo-headless 审计 clean。

**E20-1 剩余依赖**：hero_rank 属性/技能可用性的客户端语义结论 + 实机相邻档最终面板捕获（捕获后按已建合同自动校验放行）；`level-breakthrough-skill-unlock-source-mismatch`（112001）来源核对与 E20-2 角色验收并行推进；每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-1b 已执行：hero_rank 客户端语义结论（2026-08-07）

用户要求先明确 hero_rank 在客户端的具体语义再放行后两个证据族。结论已写入知识库 `C:\PC2\Codex\AzPr\work\blue-origin-mechanics-review\hero-rank-client-semantics.md`，要点：

- **最终面板属性完全由服务端下发**：`HeroAttrInfo`（proto TypeDefIndex 21301）只有 `hero_guid/hero_conf_id/type/modules`，`modules[].subModules[].attrs=FightAttr`；`AttrModuleInfo` 由它构造，`RefreshAttributes` 只做面板→战斗属性转换。客户端 Lua 与二进制均无 `hero_rank` 表补属性路径，`HeroData.heroRank` 只随存档保存。
- **技能可用性同样服务端驱动**：`HeroAttrSubModuleInfo.skills=List<UnitSkillInfo>` 随面板下发，`RefreshHeroSkill` 只写 `skillInfoDic`；客户端不存在按 `hero_rank.skill` 自行解锁的逻辑。`hero_rank.skill` 是服务端应解锁的源表契约；已知被动（如 10101061）运行时已 applied 与客户端一致。
- **放行条件因此收窄**：`character.levelBreakthroughAttributes` 的唯一闭环 = 相邻档最终面板差分捕获（面板(rank3)−面板(rank2) 等于 `hero_rank.attribute(rank3)` 则服务端已含、我们应加；等于 0 则不加）；`character.levelBreakthroughSkillUnlocks` 可由同一捕获读取 `UnitSkillInfo` 闭合；112001 的 `hero_rank.skill` 前缀错误（10300261/10300262）保持来源冲突，等产品决策或新证据。
- 证据文件 `hero-rank-runtime-evidence.json` 的 `conclusion.clientSemantics` 已落库并冻结哈希 `d565e1e3…`；资格缺口仍 35，`m12cLocked` 保持锁定。

**E20-1 剩余依赖（更新）**：实机相邻档最终面板捕获与 112001 来源冲突均已由 E20-1c 按未实装（废案）收口关闭；随后进入 E20-2 角色验收。

### M12-B3-E20-1c 已执行：hero_rank 按未实装（废案）收口（2026-08-07）

用户决策：hero_rank（等级上限突破 0..5）在当前客户端未实装，按废案直接收口；**角色培养状态和数值不受 hero_rank 影响，优化器不需要指定 hero_rank**。

决策依据（客户端侧证据）：

- C# 方法表 `TDHeroRank` 只有表结构 getter 与通用表框架，无玩法消费；Lua 侧 `heroRankTpl` 未注册且无调用，`hero_rank_shell` 无消费。
- `MsgGenCode` 无角色突破请求（仅 6018 星赐合成 / 6019 临阶度奖励 / 6049 灵子突破 / 6510 宠物突破）；`ErrCodeHeroRank*`（10790-10804）实际文案全部是星赐/临阶，说明 “HeroRank” 命名实为临阶系统。
- 无系统开放项（`lang_system_unlock` 只有灵子突破/星赐），`guide_group` 引用的 `behavior_ce4_hero_rank_up.json` 不存在；hero_rank 全表消耗道具 `10#2#1` 指向不存在的 `common_item id=2`；112001 行技能前缀错误。

实施内容：

- 资格模型：`character.levelBreakthrough` 改为 `not-applicable-unimplemented-dead-config`，`attributeApplicationStatus/skillUnlockMode` 均为 `not-applicable`；`levelBreakthroughRanks` 保留为来源审计，行状态统一 `not-applicable-unimplemented-dead-config`。
- 计算核心：`resolveCharacterCultivation` 不再选择任何 level-breakthrough 源（即使旧输入携带该字段也按空处理）；`appliedDimensions` 移除 `character.levelBreakthroughLegality`，`unresolvedDimensions` 移除两个 hero_rank 证据族；application 状态在无 unresolved 时变为 `fully-applied`。
- 公共 schema：`levelBreakthroughRank` 从 `required` 移除（仍容忍旧字段，但不产生任何效果）；`ascensionRank` 依旧被拒绝。
- 证据：`hero-rank-runtime-evidence.json` 新增 `productDecision`，`conclusion` 全部改为 `not-applicable`，原相邻档捕获合同保留为归档证据（`adjacentRankCaptureRequired=false`）；生成器校验决策与结论一致性。
- 验收报告 `m12-b3-c-dynamic-loadout-effect-acceptance.json` 的 qualification/hashes 同步新基线。
- 星携技槽位映射修复（E20-1c-R1）：`resolveStarGiftSkillIndexToSkillId` 的 `skillIndex=3` 由固定 `ground/203` 改为数据驱动回退 `203 -> 201`（客户端 203=入场星携技、201=退场星携技，displayType=5，每角色二选一）。此前 102001/107002/108003/199001/199002 的星携技星赐升级被丢弃（如星临者 19900122 应有 +7 级却只显示 1 级）；修复后 199001/199002 星携技=8 级、102001/107002=6 级、108003=4 级。新增全 roster 校验测试（每个角色的 skillIndex=3 必须落到 displayType=5 的 201/203 槽位）。

验证与结果：

- 资格缺口 35 → 23（not-implemented 22 + evidence-insufficient 1，仅剩 `set-skill:3:4`）；11 条 `strict-character-cultivation-runtime-partial` 清零，112001 `level-breakthrough-skill-unlock-source-mismatch` 关闭；`m12cLocked` 保持 true。
- 全套 Vitest 1437 条（2 条已知 process-heavy 并行超时，单独全过）；optimization-qualification 16 文件 90 条全过；production-import / workbench-data / action-status / verified-combat / character-acceptance / applied-source-bindings / kibo-headless / bundle 审计全 clean；production build 通过。
- 冻结哈希：`heroRankRuntimeEvidence` 重基线 `15b104602e833d29e35c8a452c0ee3b3b6b9fe6d0b8cc1dd55f32c37883c88c8`；fixed profile `22f28f1f4b5b0d90`；资格摘要 `sourceSnapshot 2918bf3db501b2de / roster 33fad35f82aa31ed / manifests a5b8e21e33950c05 / ledger e66027078cbdf482 / binding 39af1ce5d230bdc3 / catalog 60141ce9481ff6f8`。

### M12-B3-E20-2-109001 已执行：末音进入验收管线（2026-08-07）

**E20 验收规则（2026-08-07 用户确认）**：E20 阶段每个角色都必须把该角色的**全部机制完全拆解并还原**后才能验收（runtime-integrated/visually-accepted/optimization-ready 任一签收均以此为前提），不允许只做基础动作/命中闭合后放行。用户明确“只是随便举了几个例子”，后续需自行补齐所有机制，包括但不限于：璀璨状态及其普攻变体、二段星鸣追击、大招重置星鸣充能冷却、大招消耗印记造成超限伤害、印记/残响注入与消耗、星决蓄能、被动联动等。当前 109001 仅为基础闭合（`runtime-integrated` 为中间状态），**不得作为验收结论**，必须完成机制拆解还原后再走产品签收。

首个 E20-2 角色：109001 末音。目标四段 `extracted -> runtime-integrated -> visually-accepted -> optimization-ready`，当前完成到 **runtime-integrated**（视觉签收 pending，优化就绪待后续时序/账本闭合）。

实施内容：

- 新增 `scripts/character-combat/profile-recipes/109001.json`：mechanicsDiscovery（普攻 10900101、重击 10900110、星鸣 10900112、星决 10900113、星携 10900121、极限反击 10900125、完美招架 10900127、被动 10900161/10900162）、reachable controls（29 个）、120s 三演员 golden（星鸣+普攻）、`timingPolicy=verified-input-reopen`；publicActionForms 保持空，由自动候选保留原有动作映射与时序（手写 form 曾错误覆盖星鸣技占位为 60f，已回退）。
- 编译产物：`character-combat-profiles/109001.json`（valid / runtime-applied / partial）、owner contract、`reports/m10/109001/*`（10 个公开动作、23 个 reachable control、74 命中、36 语义效果、0 阻断账本、golden 通过）。
- 验收：新增 `acceptance-recipes/109001.json` + `fixtures/character-acceptance/109001-visual.json`（星鸣技 + 6 个临界矩阵动作，用单命中闪A 10900115 做临界/期望/落空覆盖）；截图 `m11-d-character-acceptance-109001-desktop.png` 已生成；manifest 达到 `runtime-integrated`（canonical golden + headless 稳定 + workbench 往返通过），产品可视签收 `pending`。
- 资格：109001 记录 `extracted -> runtime-integrated`；`character-acceptance-not-published` 9→8；资格缺口 23→22；`m12cLocked` 保持 true。
- 包哈希重基线：新增 owner 后 verified 包 hash `79f8e8df…`（`FROZEN_B3_SOURCE_HASHES.verifiedMechanics=9b44e1f9…`）；四个验收 fixture、四个 machine-axis fixture、integrated baseline、cycle 验收报告、golden 迁移断言、Workbench/CLI/搜索测试中的 hash 全部同步新包。

验证：全套 Vitest 1430 条（并行负载下 7 条超时/worker 崩溃，单独全部通过，含两个已知 process-heavy 用例）；optimization-qualification / character-acceptance / verified-combat / workbench-data / action-status / applied-source-bindings / kibo-headless / bundle 审计 clean；production build 通过。

109001 剩余阻断（记录在案，不伪造放行；E20 规则下属必做项）：

- Workbench 动作时序：星鸣技当前为未验证占位（2000ms 兜底/60f 输入窗口），charged/dodge 等动作显示“真实动作帧等待 asset 或运行时捕获补充”——需后续按 103002 模式逐窗验证（`optimization-ready` 前必须闭合）。
- 验收矩阵 210 项当前通过 4 项、source gap 294、blocking ledger 需清零后才到 `optimization-ready`。
- 产品可视签收（截图人工复验）→ `visually-accepted`。

### M12-B3-E20-1a 已完成：星赐节点技能等级接入 canonical 核心（2026-08-07）

星赐节点（`talent_rune.runeSkill = skillIndex#level`）的等级加成此前只登记为 `star-gift-node-skill-level-runtime-unapplied`，本轮实现运行时通道：

- **skillIndex 语义确认**（BWiki 星赐属性描述与 runeSkill 互验）：0=普通攻击（`characterId*100+1`）、1=星鸣技（ground slot 3）、2=星决技（ground slot 4）、3=星携技（ground slot 203）。
- `resolveCharacterCultivation`：`staticSources.starGiftNodeSources[].skillUpgrade` 透出，新增 `starGiftNodeSkillLevels` applied 清单（每节点 skillIndex/level/sourceIdentity）；`unappliedSkillSources` 只保留 hero_rank 解锁技能族。
- `projectResolvedOptimizationCultivationActor`：`character.starGiftNodeSkillLevels` 进入 `appliedDimensions`，`unresolvedDimensions` 移除该族；`actorConfigPatch.cultivation.starGiftNodeSkillLevels` 透出（`normalizeWorkbenchCultivation` 同步保留）。
- Machine Axis：`prepare()` 按队伍槽把星赐加成解析为 skillId→level bonus（用完整 `characters.json.skillSlots` 映射，seed 投影无槽位信息），在 actionDraft 构建时 `level = intent.level + bonus`（如 109001 普攻 +7、星鸣技 +5、星决技 +4、星携技 +3；101010 普攻 +7）。仅带 cultivation profile 的正式路径生效，既有 fixture（无培养合同）哈希不变。
- 验证：`heroRankAdjacentRankEvidence.test.js` 新增映射与 Machine Axis 等级断言（109001 星鸣技 10900112 level=1+5）；qualification 目录 103 测试 + machineAxisService 全过；全套 Vitest 1435/1436（仅已知 process-heavy 并行超时，单独全过）；production-import 审计 clean。资格缺口仍 35（`strict-character-cultivation-runtime-partial` 11 条剩余全部来自 hero_rank 两族证据边界），`m12cLocked` 保持锁定。

### M12-B3-E20-2-109001 R3 已完成：被动1 持久化 + Overdrive tag 307 运行时闭合（2026-08-07）

在 E20 全量机制矩阵 v1（`work/m12-b3/e20-2-109001/STATE.md`）基础上，先闭合两个易项：

- **被动1（10900161 哈库茵之耀）**：新增 `persistent-property-runtime` 被动编译模式，被动控制 10900161@0F 直接注入的元素 109001316 编译为 attr21 +5400（defaultPropertyTags[307] = Overdrive，超限伤害+54%）；hero-module 等级文案 + ast_109001296 补暴击率+3%（attr7 +300）。variant runtime 战前（timeMs=0）生成持久效果命令（`verified-passive|battle-start|…`）。
- **Overdrive 命中 tag 307**：`verifiedTuningMarkGeneration` 为 overlimit-\* 事件写入 `propertyTags=[307]`；`verifiedDamageEventGeneration` 取“事件 tags ∪ 技能 tag”并集（保留 302/303 等技能 tag，避免破坏 10123/10150 灵魂加成）；超限结算按 tags 应用被动乘区。
- **109001 暴击阈值 500→800 适配**：被动暴击使临界矩阵 boundary 变化，fixture sampled roll 改 799/800，`inspectCriticalMatrix` 按 owner 边界校验。
- **哈希/期望全量重基线**：包 hash `c87fb71b…`、FROZEN `e7b18d90…`；9 个 fixture、m11 integrated baseline、cycle/dynamic-loadout acceptance report、migration/pipeline/ruby/han/tuning/coverage/package/workbench/canonicalTraceView 单测期望同步。
- 验证：新增 2 组单测（战前被动命令、超限 tag 307 并集）；全套 Vitest 1443/1445（仅已知 process-heavy 并行超时，单独通过）；11 项审计 clean；109001 保持 `runtime-integrated`（4/4），资格缺口 22，`m12cLocked` true。

下一阶段任务（按依赖顺序）：星决蓄能资源+被动2（璀璨下普攻3/5/重击+1）→ 重击检测回能 → 大招减CD+星鸣 2 充能 → E技能/入场检测条件门控 → 璀璨普攻变体/残响曲线 → golden 全覆盖。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-2-109001 R4 已完成：被动2 + 重击回能（SP 门控）闭合（2026-08-08）

- **被动2（10900162）**：新增 `action-frame-with-state` runtimeEffectBinding 触发类型；璀璨下普攻3/5/重击各 +1 SP（109001300），条件不满足时显式记录不触发。
- **重击回能（M7）**：sync 编译器新增 `directSpPresence` 契约（判断门控 direct-SP，markId=250）；tuningGeneration 按印记层数在重击 5/20/60F 门控，combat runtime 结算 `tuning-conditional-direct-sp` +1 SP/击。
- **10900162 状态**：由“无名第二被动 N/A”转为“已实现”（product-boundary 新增 implementedPassiveSkillIds）；验收清单以 3 条 scenario-coverage 阻断登记，待场景覆盖后放行。
- 验证：新增 2 组单测；全套 Vitest 1445/1447（仅 2 条已知 process-heavy 并行超时，单独通过）；11 项审计 clean；build 通过；109001 保持 runtime-integrated（4/4）；包 hash `a47d98f5…`。

下一阶段任务：大招减CD + 星鸣 2 充能 → E技能/入场/招架检测门控 → 璀璨普攻变体/残响曲线 → golden/验收场景覆盖全部机制。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-2-109001 R5 已完成：大招减CD + 星鸣充能重置闭合（2026-08-08）

- `actionRuleDiagnostics` 新增冷却缩减事件收集与应用：从动作 resolution effects 读取 `cooldownReduction`（109001171 value=-20 → 20000ms），把同角色星鸣技最远未就绪的充能提前（clamp ≥0）；星鸣技 cooldownCount=2 双充能独立就绪。
- 新增单测：3 次星鸣 + 1 次星决后第三次星鸣立即可用（无 skill-cooldown-active，readiness=ready）。
- 验证：全套 Vitest 1446/1448（仅 2 条已知 process-heavy 并行超时，单独通过）；11 项审计 clean；build 通过。

下一阶段任务：E技能/入场/招架检测门控（3 雷印记、3 风残响、1 雷印记）→ 璀璨普攻变体/残响曲线 → golden/验收场景覆盖全部机制。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-2-109001 R7 已完成：M18 完美招架弹反链闭合（2026-08-08）

- sync 构建新增 `applyHeroParryRuntimeChainMerge`：10900149/sub1 弹反链（109001362 消耗1雷判断）并入完美招架公开控制 10900127/sub0；完美招架 action 现在携带弹反超限链。
- 新增单测：完美招架 + 1 雷印记 → 29F 消耗印记并触发雷 overlimit；全套 Vitest 1447/1449（仅 2 条已知 process-heavy 并行超时，单独通过）；11 项审计 clean；build 通过；包 hash `44ddb7ef…`。
- 已知细化项：弹反链“璀璨”门控当前未与 A4 条件组统一（consume 仅检查雷印记），已记录不阻塞。

下一阶段任务：璀璨普攻变体（10900101 sub1）选择语义 → 残响注入/曲线 → golden/验收场景覆盖全部机制。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-2-109001 R9 已完成：golden 机制覆盖 + 消耗语义修正（2026-08-08）

- 109001 golden 扩为 8 动作机制覆盖：星决→星鸣→A5→极限反击→重击→完美招架→星鸣×2；断言第三次星鸣不被充能阻断（M12）、完美招架消耗 1 雷印记（M18）、重击 SP 总变化 >3（M7/M21）、总伤害>0。
- golden runtime 新增 `initialTuningMarks` 播种、`tuningMarkConsumeByActionId` 投影、normal-attack 分段时长回退。
- 消耗语义修正：`applyMarkConsumption` 缺省只消耗 `consumeLayerNum`（109001362 类判断不再误耗全部层）。
- 包 hash `b9a2b9a4…`；功能阻断 1204→1197；全套 Vitest 1445/1449（仅 4 条已知 process-heavy 并行超时，单独通过）；11 项审计 clean；build 通过。

下一阶段任务：M6 璀璨普攻变体语义（待产品确认）→ 残响登记 → M12-C 前置验收。每完成一个子阶段即更新本手册并单独提交。

### M12-B3-E20-2-109001 R11 已完成：被动2 按无名第二被动未实装回退（2026-08-08）

用户质疑 10900162（被动2）是否有实际引用，并提示项目既有口径「所有无名的被动技能都是未实装」。核对后确认用户正确，R4 对被动2 的接入被回退：

- 10900162 与 10101062/10300262 相同：本地化 name/displayName 均为空，只有描述文本；所属元素（109001299/300/301）在全部 109001 控制资源图中无引用边，`10900162.asset` 的 `skillResourceMaps` 为空。
- 回退：删除 recipe 中三条 `moyin-passive2-*` runtimeEffectBindings（A3/A5/重击 +1 SP）、恢复 `unnamedSecondaryPassiveSkillId: 10900162`、删除被动2 单测、移除 109001 `implemented: true`；通用设施（`action-frame-with-state`、`directSpPresence`、冷却缩减收集）保留，M7 重击回能不受影响。
- 边界自动恢复 `unnamed-secondary-passive-not-implemented-current-client`；功能阻断 1197→1194（3 条 scenario-coverage 随绑定移除）；M21 从已实现移入未实装 N/A，机制矩阵为：已实现 M1-M5/M7/M9/M12-M14/M17-M20/M22/M24-M25；孤儿 M8/M10/M11/M15/M16/M23；待产品确认 M6。
- 包 hash `8f21567a…`（文件 sha `efb13246…`），FROZEN verifiedMechanics 同步；8 个 fixture、m11 integrated baseline、b2 cycle 验收报告、dynamic-loadout acceptance report（6 项资格哈希 + canonical hashes）全部重基线。
- 验证：全套 Vitest 1446/1448（仅 2 条已知 process-heavy 并行超时，单独全过）；10 项审计 clean（m11-headless 包审计在提交后复跑）；production build 与 `git diff --check` 通过。

下一阶段任务：提交回退后复跑 m11-headless 包审计；M6 璀璨普攻变体语义（待产品确认）→ M12-C 前置验收（视觉签收/optimization-ready，待用户）。

### M12-B3-E20-2-109001 R12 已完成：M6 晶石普攻形态按客户端未接线收口（2026-08-08）

按用户要求「普攻在璀璨状态下的变体自己全补明白」，对 10900101 sub1（playerSkillId 109001011，动画 Skill0_6，230F）完成全量拆解，确认其客户端未接线，不建模为产品行为：

- sub1 0F 注入璀璨 109001270，13/16/19F 命中 109001251（极限反击hit1~3），无输出桥（终态）；两个 元素 轨仅为滞空/移动行为。
- 无选择条件：skillsub_logic 无 subskill selector、public labels 仅「普攻」、battle-switch/resource-state 均 0 边、input-hold-chain 中 sub1 targetControlSkillIds=[]。
- 无外部引用：全部 109001 控制资产仅 10900101 自身引用 109001011；无控制以 10900101+skillIndex=1 为桥接目标（极限反击/追击的连击桥接均为 skillId=0 回落默认攻击）。
- 文本不支持：10900101 文案只描述璀璨下 A4 超限（M5）与 A5 印记（M4，均已接入），无 A1 晶石变体描述。
- 数值归属：109001251 的 skillsub_ele_value 主技能为 10900125（极限反击），sub1 命中即极限反击伤害；晶石攻击元素族（109001122-124/318/325）在全部 109001 控制资源图中 0 引用。
- 管线影响：sub1 仅 1 条 m10 static-evidence-gap 记录（璀璨注入），不进验收阻断账本；109001 保持 runtime-integrated（4/4），功能阻断/资格缺口不变。
- 机制矩阵 25 项全部收口：已实现 M1-M5/M7/M9/M12-M14/M17-M20/M22/M24-M25；N/A M21；客户端孤儿 M6/M8/M10/M11/M15/M16/M23；待产品确认 0。证据见 `work/m12-b3/e20-2-109001/m6-sub1-orphan-evidence.md`。

下一阶段任务：M12-C 前置验收（视觉签收/optimization-ready）待用户参与。

### M12-B3-E20-2-109001 S1 已完成：源头账本清零 + 被动1 暴击回退（2026-08-08）

按“先实现功能、验收通过后再统一跑测试/审计”的节奏（用户指令），完成 M12-C 前置工程第一阶段：

- sync 级：hero 控制不再为“无触发帧且已被同 map 其他根作为子元素覆盖”的根生成运行时效果绑定（原仅奇波零距离策略生效；根保留，Ruby 弹药 42 条资源操作计数不变）；新增 `PRODUCT_CONFIRMED_DEAD_VARIANTS`（10900101/sub1），命中与效果绑定从包中移除并写入 `excludedDeadVariants`。
- pipeline 级：`recipe.unresolvedRecords` 可按 recordIdentity 把具体 effect 记录强制 N/A（仅限 status=not-applicable 条目）。
- 109001 源头账本 gameplay-impacting 16→0；验收源头缺口 16→0；阻断账本 185→166（剩余全部为 acceptance 场景缺口：97 coverage-missing + 69 selector-unavailable）。
- 被动1 暴击增加（M20）按用户口径回退：109001296-298 全 109001 控制图 0 引用、文案只描述超限伤害；recipe 移除 attr7+300，仅保留 109001316 超限（attr21+5400 tags[307]）；109001 暴击阈值边界恢复 500（fixture 499/500，`inspectCriticalMatrix` 移除特例）。
- 包 hash `546e2ae1…`（文件 sha `ca829d76…`）；fixture/FROZEN/验收报告已同步；测试与审计按用户指令延后到最终验收通过后统一重基线。

下一阶段任务：S2/S3 消除 109001 的 166 条 acceptance 场景缺口（扩展 golden/验收场景与选择器）→ 矩阵全绿 → 统一测试/审计/提交。

### M12-B3-E20-2-109001 S2 已完成：追击/弹反链运行时接通，验收阻断 166→12（2026-08-08）

- **M2 追击全链路接通**（此前编译未执行）：contextActionId 贯通 + 派生控制窗口重定向 + immediate-interrupt 上下文调度（源动作输入帧提前结束、追击从该帧执行）+ always 条件修复 + always 窗口去状态依赖 + 追击 230F timing 构造。星鸣/星携追击输入现解析为 10900143，6 次命中、璀璨注入、超限消耗、追击后自动接普攻4 全部落地。
- **M18 弹反链命中接通**：merge 改为运行时附加 10900149/sub1 的 7 次命中（并扩占轴到 53F），完美招架打出完整反击 + 璀璨超限。
- 伤害事件补 hitIdentity（golden 命中投影 0→77）；A4 璀璨超限命中补齐；control-window 等 6 类选择器与场景投影补齐；内部控制脚手架/死变体窗口登记 N/A。
- golden 场景扩到 24 动作（含追击输入、双切换星携、星结合击+奇波、直发星携负例、二次招架）。
- 阻断账本 185→12（源头 0），验收矩阵通过 29→166、N/A 17；包 hash `2c0b5dde…`。
- 剩余 12：印记共鸣（251/252/253 真实子效果，运行时未应用）、GP派生伤害（102001093）、799 孤儿、7 条协议场景（buff 刷新、4 条 critical 探针、窗口边界、资源精确/不足事实）。

下一阶段任务：S3 处理剩余 12 条（共鸣效果实现 → GP派生伤害 → 799 N/A → 协议探针场景）→ 矩阵全绿 → 统一测试/审计/提交。

### M12-B3-E18 sub3 已完成：500213 SpacialProperty 按战斗属性闭合，目标 signature 行清零（2026-08-07）

二进制/数据证据链：dump.cs `ESpecialPropertyType`（1=ALL_PROPERTY_SHOOTDMGUP 全属性伤害增幅 / 2=ALL_PROPERTY_DEFENSE 全属性受伤减免）；changeType=2 全库仅 5 个元素（520012001/540074/53201902/53201903/53110406），均携带战斗 attributeID（26=PHYSICAL_SUFFERDMGDOWN、62=FIRE_DEFENSE）与 specialPropertyType；census 被动侧 520012 神圣之躯（changeType=2、attr26、+20%）早已按战斗属性解析为 `equipped-kibo-self-property-effect` 并进入运行时被动生成。据此修正 sync `classifyBattleEffectNode`：changeType=2 且 specialPropertyType ∈ {1,2} 不再推 `property-change-type-not-battle-property`，`propertyChange` 契约携带 `specialPropertyType`/`specialPropertyTypeName`（changeType=1 玩家属性仍保持非战斗门禁）。540074（全元素抗性下降 -0.91%/16s）因此从 unresolved 转 applied。结果：**50021301 菇噜噜 signature 行 evidence-closed，目标 signature 开放 1→0；publicActionClosure 360/6/0→361/5/0；appliedNodeCount 971→972 / unresolvedNodeCount 1865→1864；semanticAppliedEffectCount 961→962**；资格缺口保持 35（kibo 0）、视觉 253/254（kibo 43/43）不变。包 hash `1478862f…`（内部 packageHash `807f0104…`），Machine Axis 标准哈希 `5585c6fb / 3284ab09 / 08c9cc8c / 0b410dc9`，cycle `c44ef286 / c0c07d89 / ed68ea5f / 13fc3bf3 / 1f2e8b1e`，资格哈希 `d53c8c1b / 9cc0bdd8 / f4e8a71e / fe44f482 / 63a4de45 / cbbf175e`。同步更新：FROZEN_B3_SOURCE_HASHES.verifiedMechanics、7 个 fixture、m11 集成基线、cycle/资格/验收报告、迁移/回放/包/覆盖/Workbench/canonical/census/cycle 测试锁定。验证：全套 Vitest 1427/1428（仅已知 process-heavy `characterCombatProfilePipeline` 并行超时，单独全过）、11 项确定性审计 clean、production build 与 `git diff --check` 通过。**奇波侧缺口全部清零（资格 byObjectKind kibo=0、视觉 kibo 43/43、census 目标 signature 0、被动 520059 已闭合）；剩余为非奇波/非 roster 项：set-skill:3:4 视觉阻断（C14 来源冲突，需产品决策或新证据）与 3 条非 roster 被动（520004/520005/520006）**。每完成一个子阶段即更新本手册并单独提交。

### M10-A 小玉闭环缺口修复已通过独立机制验收（2026-07-28）

普通 A3 与普通 A4 现分别按 `18F` 和 `10/14/18/22F` 的真实投射物链结算，A4 四次 hit 与爆发 A2 十二段保持独立。入场星携技保持 `95F` 占轴但允许 `55F/109F` 命中在块外继续结算，逐 hit 选择统一写回父切人事件；完美招架反击由 `successful-parry` 场景前置驱动 `10101049/sub1` 的两次命中。缘结阈值事务会同时清空资源、进入爆发并获得 2 层风印记；极限反击本体不再因仅开放派生窗口而误触发玉未央。

小玉 golden 与生成报告已按逐动作、逐命中和逐资源事务重建；星决技刷新是否再次给予风印记继续保留为 `runtime-evidence-needed`，无名第二被动和 legacy 元素边界不变。141 个测试文件、867 条用例、62/62 production preview、两道生成漂移、生产数据/来源守门和 production build 通过。独立机制验收确认玩法结果通过；Workbench gzip `370,692B`、总 JS gzip `761,260B` 的既有发布风险继续单列，本轮不压包。

### M10 小玉与红宝石 SubSkill 重导出接入已完成，等待产品复验（2026-07-29）

上游完整重导出恢复 65 个容器、1,377 个对象，并确认问题域 1,487 个完整对象、0 个 stub。Axis 同步器现按 skill-player/subskill 归属 behavior track，修复共享 Element PathID 导致的跨形态重复命中和效果；范围覆盖红宝石星鸣技及其他受影响 control，也覆盖小玉重击与派生控制。红宝石当前 24 个执行形态/124 个 hit，小玉 21 个执行形态/107 个 hit，公开动作均为 10/10 runtime-ready；两个角色仍保持 `runtime-applied / partial`，未用重导出掩盖既有实机证据缺口。

生成包、owner profile 与 golden 已从同一轮完整数据确定性重建；小玉 117 条、红宝石 123 条 authoritative golden 断言通过。完整 Vitest 为 141 文件/873 用例，5 条受影响真实 Workbench 场景及完整 production preview 62/62、41/41 必需能力通过，两道生成漂移及全部生产数据/来源守门均 clean。详细范围与去重前后数据见 `reports/m10/reexport-subskill-scope-20260729.md`。Workbench gzip `370,771B`、总 JS gzip `761,316B` 的既有发布风险继续单列，本轮不做包体优化，也不启动下一角色或 M11。

### M11 暴击采样上游结论与计划修订（2026-07-29）

当前客户端已确认在每个符合条件的 `DamageElement` 执行前以 `RandomUtility.Range(0, 10000)` 生成并保存独立 `criticalRandom`，再按 roll 与有效暴击阈值比较；该构建的整数 Range 正常路径调用 `UnityEngine.Random.Range`。因此正式语义是逐 hit 的运行时伪随机采样，不是固定暴击序列或自动期望值。工具的游戏采样模式会使用显式 seed 保持可复现，但只承诺复原分布与判定尺度，不承诺从轴输入还原客户端可能被其他系统消费的全局 RNG 序列。

M11 输入合同相应增加场景级 `sampled / expected / critical / non-critical` 暴击策略和 seed；每个稳定 hit identity 分开保存命中覆盖及 `inherit / sampled / expected / critical / non-critical` 暴击覆盖。Workbench 检查面必须能逐 hit 选择是否命中、强制暴击、强制不暴击、随机或期望值，并展示实际暴击率、roll/阈值或期望贡献。期望模式不得伪造暴击事件；遇到会改变 Buff、资源或派生的暴击副作用时，必须带权分支或显式阻断。证据、RVA 与验收边界见 `reports/m11/critical-sampling-evidence-20260729.md`。

### M11-A-R1 Canonical Headless Combat Core 已通过产品验收（2026-07-29）

唯一无头核心继续提供 `catalog / compile / validate / simulate / evaluate / explain` 六个纯接口。R1 统一了场景级与逐 hit `sampled` 的 seed/随机源门禁，隔离资源预检与最终随机序列，按命中时目标属性 102 应用 `CRI_DEFENSE`，并让 Workbench 分析报告复现只调用 canonical core。小玉、红宝石、寒悠悠及寒悠悠主控 Buff 切人 golden 的 replay/summary hash 无漂移；canonical trace hash 已按新增暴击追踪字段更新。完整 146 文件/901 测试、62/62 production preview、41/41 必需能力和全部来源/漂移守门通过。Workbench gzip `375,287B`、总 JS gzip `768,160B` 继续作为对外发布风险单列；独立复验在 `80c5f35` 通过，随后进入 M11-B。

### M11-B-R2 Machine Axis Contract 与 CLI 已通过产品验收（2026-07-29）

Machine Axis v1 继续通过唯一 canonical core 提供版本化 Schema、语义排程、逐 hit 命中/暴击覆盖、captured roll 和五命令 CLI。R1 补齐正式奇波目录的 122 只奇波/366 个公开动作，合同固定 60 FPS，文件读取失败稳定返回 INPUT=3，异步写出失败稳定返回 RUNTIME=5 并将版本化错误回退到 stdout；资源不足诊断保留 owner、identity、current/required 且不生成失败占轴块。120 秒 fixture 现含三名角色实际切入、红宝石弹药交易和真实奇波动作，API/CLI/Workbench 的 canonical hash 一致。R2 为真实子进程 I/O 用例设置 30 秒测试边界，并由正式夹具测试直接守住验收报告 canonical hash，防止并发负载抖动和陈旧报告再次漏过。聚焦 7 文件/43 测试、隔离完整 151 文件/931 测试、62/62 production preview、41/41 必需能力及六道审计通过，四份 M10 golden 无漂移。M11-B-R2 已在 `8da52fb9daa8d849c14b1d737d0d723e9ab077d5` 通过产品验收；Workbench gzip `375,306B`、总 JS gzip `768,501B` 继续作为对外发布风险。

### M11-C Visual Verification Workbench 已通过产品验收（2026-07-30）

Workbench 已按 canonical trace hash 建立 memoized action/hit/effect/resource/state 索引，并接通 Machine Axis v1 的冷启动导入、精确导出、无效输入保护与逐 hit 命中/暴击编辑。暴伤、expected 两分支/概率/核心加权值和事件物化状态均直接消费 canonical settlement；标准轴显示 `150%` 与 `6.2 / 6 / 10 / 5% / false`，缺字段显示未知。M11-C 已在 `308dd07fbbb8fe0759062e9dcc02c65b0fd46115` 通过产品验收并进入 M11-D；包体超限和纯性能抖动继续只记录为发布风险。

### M11-D 角色机制验收协议实现已完成（2026-07-30）

R1 将来源 requirement、可执行 scenario case、结构化 trace、精确 coverage edge、去重 ledger 与成熟度改为同一条可重算派生链，并用 committed manifest index 绑定 manifest、catalog 与 canonical core 资格门禁。`899edea0c5a1f718153ebe86712ecd8c31aabf7d` 的角色单边产品签收未带入最终合并外审基线；181 个 source gap 与 706 个 acceptance gap 仍构成 887 个唯一功能阻断。当前三角色保持 `runtime-integrated`，`visuallyAcceptedCount=0`、`optimizationReadyCount=0`；视觉资格需按最终合并基线重新验收，M12 明确未启动。

### M11 无头核心外部审计已通过并关闭（2026-07-31）

M11-01..08 已由前轮外部复审关闭。R2 基线 `6601ebd1d53748fc4eaeea3ecf3dec9fc891cce6` 将 Machine Axis 原始数组顺序在 compile 前固化为 source sequence，并贯穿派生、诊断和 runtime；action ID 不再决定同帧 Break、伤害或资源。CLI 取值参数统一在 I/O 前校验，warning path 使用 canonical plan 真实索引。不同角色可携带同名奇波，CD 与资源按 `actorId+kiboId` 隔离。

最终外部短复核在 `64603640bda82d6ab3d869e98d70696f73caeef7` 通过且无新增 P0-P3：M11-09 关闭，ID 重命名反例为 `468 / 468`；CLI 参数边界 `7/7` 在 I/O 前以 exit 2 拒绝非法输入；warning path 指向 `executionPlan.actions.1` 与 `.15`；官方完整性校验和五命令 smoke 均通过。既有审计包与 SHA 不变。该通过只关闭 M11 无头核心外审，不代表角色/奇波已经视觉验收或优化就绪；当前两项计数均为 0，M12 继续锁定。

### M11-R3 基线清理（2026-07-31，已通过）

Workbench 草稿快照与项目重建路径持久化并恢复 Machine Axis source sequence，持久化重建后 input/trace hash 与权威基线 `c91f9da64e02ef84 / d10c45fb73dc7c6f` 一致；空 draft 不再被误标为根序列 0。陈旧测试期望已同步到已提交权威 golden 报告（旧 trace hash `017c87…`、expected 临界分支、assertionCount、调谐印记伤害），M11-01 边界用例超时放宽至 15s。全量回归 165 文件 / 1100 测试通过。

## 10. 文档维护规则

- `AGENTS.md` 记录协作规则、约束和对后续 Codex 的提醒。
- `PROJECT_MANUAL.md` 记录阶段进度、已知问题和路线图。
- `ARCHITECTURE.md` 保留架构说明，可在架构实质变化后更新。
- `DATA_STRUCTURE_CHANGES.md` 记录数据字段变化和迁移策略。
- `TIMELINE_FEATURES.md` 记录时间轴功能细节。

每完成一个阶段或改变核心数据模型，都应更新本手册。

详细任务拆解、里程碑和验收标准维护在 `DEVELOPMENT_PLAN.md`。

### M12-B3-E20-2-109001-S3-R1 无头 parity 修复（2026-08-08，等待产品复验）

- S3 的机制账本清零结论保留，但产品验收以两个真实反例打回：A5 在璀璨关闭时错误获得雷印记，A4 先合成印记再消费且错误消耗璀璨；同批又确认星决重置事件可被后续 readiness 无限复用，且 Charge 技能被近似成并行 `readyAtMs` 槽。R1 统一修复这四类无头核心错误，不启动 108003。
- 全局 policy 继续是 `m12c-zero-distance-passive-boss-v1 / 967b0667f315db5b`，roster 是 `m12c-wind-thunder-mark-producer-roster-v1 / a690b860f0967e3d`。正式 9 人为 `101010/103002/109001/102001/107001/107002/108003/112001/STARBORN`；末音后待做 5 人为 `102001/107001/107002/108003/112001`；`108001/111001` 保持 `product-scenario-excluded`。Kibo DNA 固定 `[]`。
- 编译器以来源驱动的 `element_formula 102100 = IF(self.ELEMENT_LAYERS[M] > I,T,F)` 生成 activation-only wrapper，适用于 inject/judgment，不写 109001 ID 特判。A5 只在璀璨存在且动作/命中合法时于 47F 应用恰好 `+2`；A4/追击只把璀璨作为允许条件，实际消费 `element 250`，成功消费后才生成一个 `element 296` 超限 packet，绝不生成临时 `+1`、绝不消费璀璨。Workbench/动作分析只投影已应用事务，条件失败保留结构化 suppression。
- Golden 反例已锁死：旧 frame 547 的 A5 `0→2` 消失；璀璨在 frame 731 获得，frame 847 的 A5 才 `0→2`；frame 1029 的 A4 只执行 `2→1`，璀璨不变，并产生一个 `element 296` packet（raw/HP `110461`，toughness `6123`，`sourceSequencePath=[0,60,49,296,0]`）；璀璨只在右开 8 秒边界 frame 1211 到期。连续 A4 为 `2→1→0`，资源不足的第三次不出 packet；主动 `10900112→10900143` 追击可消费一枚印记但不消费璀璨。
- 冷却核心改为通用一次性 transaction：只有 accepted/executed 的来源动作在真实 effect 时刻物化；`slot=-1` 只解析事件发生时正在冷却的目标，没有目标也立即消费而不预存；每个事件/目标至多结算一次。Fixed `-20s` 对 Charge 的一次 RefreshCoolTime 最多恢复一层，blocked、资源不足、重叠、`execute=false` 均不产生重置。
- Charge 改为原生共享顺序计时器 `chargeMaxCount/currentChargeCount/coolTime`，10900112 使用 `15000ms`。反例 `t0/t1/t2/t6` 为：第一发 `2→1, timer=15000`；第二发 `1→0, timer=14000`；t2 合法星决把当前 timer 归零并仅恢复 `0→1`，重置 timer=15000；t6 消耗该层后仍沿用共享 timer，下一层只在 t17 就绪，不是独立槽近似的 t16。满层冻结、自然 t15/t30 顺序恢复、精确边界、两次独立星决、无 CD 不预存及非法星决负例均进入 canonical/Machine Axis/cycle/search replay hash。
- S3 原 251/252/253、buff 生命周期、四条 critical 与主动输入窗仍是真实机制闭合；`102001093` 和反应动作专属 action/hit/effect/window 继续按 `m12c-zero-distance-passive-boss-out-of-scope` N/A，`799` 继续按 `m23-client-orphan-no-reachable-native-consumer` N/A，均未伪造 runtime。
- 生成器当前给出 requirement `207`、required/pass/N/A/blocked=`138/138/69/0`；ledger source/acceptance/non-blocking=`0/0/13`；2 个场景均执行通过，1097/1098 assertion 通过，唯一未通过 assertion 是产品视觉身份。109001 仍为 `runtime-integrated`，唯一 blocker=`acceptance-product-visual-signoff-pending`。
- 当前 verified package hash `ed65d281dc63732353605142ee3f8ebebd7329618def661d8477b48d266e6e7e`，文件 SHA-256 `1f3ed08b56ebf56c48ecf1f7909dbd537d172918253b0f6871b3048540f44aa0`，109001 golden replay hash `1d6b5ad18b084a625ec571af96ae3252f123b0e56453e2a0b4d6fbb95b4ed724`。资格为 `9/43/62/137/12`，source/roster/manifests/ledger/binding/catalog=`0a4b69e0716de917/a3edc962effdcba0/1cb4029bc8a8c91f/c70e8c978317e184/8d6ae083ad89db3b/4346c39d4d818730`；全局 16 个 blocker 全是角色项，M12-C/formal search 继续锁定。
- 最终串行 Vitest `192/192` 文件、`1472/1472` 用例通过；verified-combat、character-combat、scenario-policy、character-acceptance、visual-acceptance、optimization-qualification、production-imports、Workbench data、action-status、applied-source-bindings 与 Kibo headless 均 deterministic clean，production build 1878 modules 通过。最终仍停在末音产品视觉复验点；未经签收不开始米蒂、E20-3、M12-C 或正式搜索。

### M12-B3 敌人等级数值产品验收与合并（2026-08-08）

- 产品已接受敌人等级基线 `d1587a8800b23bd848e267ae0baf219ab92fc96a`，closeout 为 `ae3be2f04d6e478abf8a52dad5495a81daf969c1`。运行时依据 `enemy_pack.templateID`、等级模板值与 `FormulaUtility.CalculateAttribute`结算 ATK/MAXHP/DEF/MDEF/韧性，缺 pack、template 或精确等级行时 fail closed。
- 迅狼 `300032` Lv80 已由原始 `MAXHP=8628 / DEF=MDEF=9000` 纠正为等级成长后 `MAXHP=86778.6984 / DEF=MDEF=810 / maxToughness=26822.0077`。有限面板数值与试点 `hpMode=infinite`执行政策分层保存，无限 HP 不再通过放大 hpMultiplier 伪造。
- `enemy-level-profiles.json`、`resolveEnemyLevelStats`、compiler、canonical headless、Machine Axis 与 Workbench 共用同一来源链。结构化证据见 `reports/m12/m12-b3-enemy-level-evidence-20260808.json`，任务记录见 `work/m12-b3-enemy-level/STATE.md`。

### M12 优化器三主指标合同重构（2026-08-08）

- 正式目标现为 `cycle-dps-no-toughness`、`cycle-dps-with-toughness` 与 `fastest-kill`；旧 `damage/burst/toughness` 降为诊断项，正式流程在模拟前拒绝 legacy 或漂移的 objective contract。
- 两个循环指标只接受半开区间且连续两轮闭合的循环 proof；最快击杀按首次致死 frame、time 与完整 runtime cursor 排序，并保存致死 action/hit、requested/effective damage 和 overkill。
- 优化器严格消费 enemy-level pipeline 产出的权威敌人档案，不自行计算等级成长。无来源、缺字段或 hash 不一致时 fail closed。
- 破韧发生包、同帧后续包与恢复帧的客户端原生 parity 证据仍 open；当前产品政策允许按版本化无头 runtime 合同产生 formal score，并要求未来客户端证据若有差异则升版、作废并重算受影响结果。
- 治疗统计已加入 batch/search/cycle/kill 报告，包含 requested/effective/overheal/HPS 与 source actor/action 聚合；护盾和 suppressed 事件保持独立。
- 合并不解锁 M12-C 或正式搜索；Kibo DNA 继续固定 `[]`。

### M12-B3-E20-2-108003-S1 米蒂完整缩减动作面闭合（2026-08-09，产品验收通过）

- 本阶段起始基线为 `140eefcd233cd9c1d136728f1c94b91aff632278`。用户对米蒂的下发已由生成器同步成 109001 S3-R1 产品接受记录：末音 `qualificationSubjectHash=c369c5382ad3b812`，required/pass=`138/138`，maturity=`optimization-ready`；该同步绑定 `4a5030a52bd51a118f579957bc449efa0c38cf3b`，未绕过验收合同。
- 米蒂来源清单共 `510` 个 identity（battle-element 25、client-code 3、NewTable 50、other 54、runtime-contract 25、skill-control 353）。完整 requirement=`225`，required/pass/N/A/blocked=`139/139/86/0`，source/acceptance gap=`0/0`，2 个场景及 `1035/1035` assertions 通过。原始 ledger 的剩余行全部为 non-blocking unreachable/not-applicable；反应、位移、空中和 Boss 攻击依赖分支保留来源，按 frozen scenario policy 结构化 N/A。
- 通用 compiler/runtime 新增稳定 `sourceBindingIdentity` 与来源驱动 `hitActivation`。米蒂派生球只在对应父箭 landed 后生成：短蓄 `1` 箭 + `6` pulse，普通满蓄 `1+12`，蓄电满蓄 `3+36`；任一父箭 miss 只抑制自己的流，全 miss 为零。该能力由 canonical、Machine Axis 与 Workbench 共用，没有 108003 ID 特判。
- 星决的 250 根在 142F 只应用一次 `+2`，没有把 `bulletElements/elements` 的同一 PathID 双算；零距离单 Boss golden 实际只有 `5` 个 packet（frame `642/646/653/663/674`），不按文本“最多 18 次”乘算。离场星携 formal 分支为 `11` 击、`12F` cadence，37F 250 根只应用一次；反击/闪避分支保持 N/A。
- 蓄电由星鸣/星决给予并按 10 秒右开刷新/到期；合法重击执行后一次消费，blocked/miss 前置不伪造状态事务。250 印记在 golden 中 `0→2→3→5`，满层重施只刷新，随后按 20 秒共享计时 `5→4→3→2→1→0`。
- 10800361 每次合法星鸣向三名队员各发 10 个 1 秒、每次 `+2 SP` 的事务；第二次星鸣的 30 个事件严格位于 `3391+60*n`。攻击 Buff 对三名 actor 独立维持 24 秒，精确边界先到期旧实例再应用新实例。10800362 只在最后一击 landed 后给 source actor `+5 SP`：frame `2068/3508` 为正例，最后一击 miss 无事务。
- critical 0/100%、整数阈值、不可暴击拒绝、pre-hit 属性变化、miss、主动输入窗和同帧星结合击均使用真实 settlement。星结合击中奇波偏移 1F 会以 `joint-attack-frame-mismatch` 在正式候选校验前拒绝。Workbench 只展示 applied transaction，suppressed 与 policy N/A 单列。
- 108003 当前 package/profile/recipe/golden replay=`72301ce690c866fdcff7fc8df4d375333f810ff22e372c1eecd33a963fe2b287/54a68a920749a851ef5bf7466b8dffad74e861e4fd8f86af08b4a13d628e6b14/91c364d081ed4e4e955db984746e28133c09dfbe40b97c1e91264cd1529faa8f/2b5f91377e4252ff2d451b4a92507eef4712aab918a81f0d7880ec1659b472c1`；qualificationSubject/runtime-scenarioSet/acceptance-scenarioSet/manifest=`c5b361402a77ce3e/f96b380402aee6c1/20afc5b55b18557d/8abf4e3d3794ce24`。
- 中央产品验收接受实现基线 `fdaad80c9839ac8c9768427a9f48b1dcd2138cee`。生成器记录 `character-product-acceptance:108003:fdaad80c9839ac8c9768427a9f48b1dcd2138cee:c5b361402a77ce3e`，binding=`verified`；米蒂现为 `visually-accepted / optimization-ready`，blocker=`[]`。
- 范围分栏是强约束：`reports/m10/108003` 仍为完整通用机制档案，权威状态继续是 `runtime-applied / combatCoverage=partial / runtimeReadyActionCount=7/10 / runtimeCapture=10`；M12 的 `optimization-ready` 只覆盖 `m12c-zero-distance-passive-boss-v1` 缩减动作面（139 required pass + 86 policy N/A）。本次 closeout 没有改写 M10 的全场景事实，二者分母不同且不冲突。
- 全局资格重算为 blocker=`13`（全部 character/not-implemented），分母仍 `9/43/62/137/12`；hashes=`26db4986bce695fe/b3bb274e638433c1/f6aab7de4accdba6/3f1ee6e8e0af5ec4/6cba81d337120c35/b8810086de37175e`，M12-C/formal search 锁定。character acceptance 目录已有 2 个 ready owner，但 formal character kind 在九人全绿前仍为 0。
- 实现期一次 bounded full test 后失败文件均聚焦收口；中央独立验收另验证核心 `11 files/190 tests`、Workbench DOM `108/108`、十项只读 assert-clean、production build `1885 modules` 和双 diff check 全绿。closeout 只同步验收记录/派生报告/文档，不开始 102001/107001/107002/112001/STARBORN、E20-3、M12-C 或正式搜索。

### M12-B3-OPT-T2 有韧敌人客户端结算静态证据与 capture 准备（2026-08-08）

- 证据链固定在 `scripts/machine-axis/evidence/enemy-toughness-settlement-runtime-evidence.json`，重算报告为 `reports/m12/m12-b3-enemy-toughness-settlement-evidence-20260808.json`。它绑定 TC GameAssembly/dump/script 三份来源、精确 RVA/callsites/basic-block bytes+SHA、enum/field 与每项 closes/leavesOpen；`npm run audit:machine-axis-enemy-settlement-evidence` 和 tamper tests fail closed。
- 客户端单包裁决：普通与真实伤害均在削韧前读取 packet 前 weak state 与 property 221，破韧包 HP output 因而为 pre-break；`WeaknessPointChange` 的 setter 调用早于 `ChangeHP`。breakDmgUp 是 profile 属性，不是全敌人固定 2 倍；pure toughness 不套 HP break multiplier。
- local WeakBreakSystem 的计时来自每次 update deltaTime，`WeakBreaking/WeakBreakEnding` 以 `>=` 退出；remote update 仅镜像表现。现 runtime 固定 100ms 与 local 路径的差异已公开登记，需由正式场景真实 capture 先选择 authoritative local/remote/network 路径后再修正。
- runtime-capture manifest v3 与 Frida agent 可记录同帧 `captureSequence/frameCount/deltaTime/threadId`，覆盖 DamageElement、三条 output、HP/韧性 setter、weak state 与 WeakBreakSystem update。当前未运行客户端、未取得真实 capture；工具不自动启动/附加客户端且不提供反作弊绕过。
- 该批当时的 formal gate 继续拒绝 `machine-axis-enemy-settlement-client-order-open`。未闭合的是同帧跨包可见性、结束帧 state update/hit、致死后尾包和 passive boss 执行路径；后续 runtime-baseline 产品政策只改变评分准入，不改写这份静态/捕获证据。

### M12-B3-OPT-T3 controlled capture 操作边界（2026-08-09）

- 先运行 `npm run runtime-capture:preflight -- --output <report.json>`。该命令只重算 manifest、GameAssembly/dump/script 身份并枚举客户端进程；它不会启动、注入或附加客户端。`realCaptureClaimAllowed=false` 的 preflight 报告不是 runtime capture。
- 真实 capture 只能在 operator 已手动启动并登录绑定 TC 客户端、已进入 `m12c-zero-distance-passive-boss-v1` 场景后执行。命令必须给出 PID、`--capture-kind toughness`、action/actor/target identity、独立输出路径与 `--confirm-controlled-session`；禁止自动启动或反作弊绕过。
- 一次可采信会话必须有连续 `captureSequence`、完整 client frame/delta/thread、稳定 event/source/hook identity、无重复 hook/线程漂移，以及唯一 `capture-session-end`。end 中 agent/host event count、final sequence、open stack 和 diagnostic 必须全部一致；任一缺口令 Workbench production audit 拒绝。normalizer v3 逐字节可重复并移除本机 PID、模块绝对路径/加载基址和输入绝对路径，同时对原始 bytes 计算 SHA-256。
- 正式探针至少覆盖：破韧包及同帧后续包、break 结束前/当时/之后与 state update/hit 相位、破韧或致死同包及 post-death 尾包、实际 local/remote/network consumer。112001 还需记录 damage/overlimit 单包、191F wrapper、128F watcher、权威 break cursor 与 observer-active-at-break；等价探针必须附同 consumer/同 phase 调用链证明。
- 当前本机未发现运行中的客户端，因而只提交 blocked preflight 和可复用 capture 门禁。该产物不能被解释为真实记录；后续产品政策可独立批准 runtime-baseline formal score，但仍不得据此宣称 client parity、进入 M12-C 或执行正式搜索。

### M12-B3 runtime-baseline formal-score 政策（2026-08-09）

- 当前评分合同为 `m12-enemy-settlement-runtime-v2`。`formalScoring.formalReady=true` 表示有韧循环与最快击杀可按当前无头核心形成正式分数；`evidence.clientParityReady=false` 和 `machine-axis-enemy-settlement-client-parity-pending` warning 同时保留，二者不可混写。
- 固定评分语义是：breaking packet 以 packet 前 weak state 计算 HP output，随后结算 toughness/break，再结算 HP；同帧后续包按 canonical source sequence 读取新状态；weakness 使用 fixed 100ms tick，break end 右开，state tick 先于同帧 hit。`formalScenarioExecutionPath=local-controlled` 是产品选择，不是已经取得的客户端运行记录。
- fastest-kill 的唯一正式截止点是首次致死完整 cursor。之后的 HP/韧性 settlement 若出现，仅写入 `machine-axis-fastest-kill-post-death-settlement-ignored` 诊断，不再拒绝或改变 TTK；现 runtime 继续执行死亡截断以保持输出整洁。
- `runtime-capture:preflight` 也同步拆为 `formalScoringPolicy` 与 `clientParityGate`：它可报告当前 runtime 合同允许评分，但永远不会把 preflight 冒充一次 score evaluation 或真实 capture。
- 新合同的 score authority 只覆盖当前 runtime 版本。未来 controlled capture 若推翻同帧可见性、break-end 顺序或时钟语义，必须发布新合同，并按 `replacementPolicy` 使旧合同下受影响分数失效重算。
- objective formal admission 不再产生旧 `machine-axis-enemy-settlement-client-order-open` issue；legacy objective、敌人档案、循环闭合、资源/CD/充能、场景政策与 qualification stage gate 仍 fail closed。M12-C 继续锁定，本批不运行正式优化。

### M12-C 产品规则冻结：队伍、装配、三目标与初始状态（2026-08-10）

- 新增权威实施合同 `work/m12-c/STATE.md`。末音固定入队，另外两人从其余 8 个正式优化对象中选择；对象队伍共 28 种。STARBORN 仍只算一个对象，但每条轴只能选择一个来源别名，计入别名后为 35 个来源配置。队伍槽位排列不扩张候选；初始前台在动作轴中搜索并进入 `axisHash`，不进入 `teamIdentity/buildHash`，且 0F 不免费触发星携。
- 装配在固定培养 profile 下联合搜索：每人一只奇波、一个兼容灵子、五个固定部位装备，套装效果只能由装备派生；跨角色同名 `refresh` 效果刷新持续时间，`stack` 共享层池，`block` 拒绝重复且不刷新。合法 build 池生成后才进入动作轴搜索，非法或未闭合候选不评分。
- 三个指标统一使用 80 级标准 `310054 雷冠牦`，并各自输出 Top-N：无韧循环 DPS、有韧循环 DPS、最快击杀。循环轴可用同一版本化 preset 指定角色/奇波 SP、印记和来源允许的角色专属资源，但必须连续闭环；最快击杀的调谐印记固定为 0。
- 击杀轴可带入资源的通用理论定义是“可在非战斗状态持久保留且不会随时间过期”。M12-C v1 以产品范围主动收窄为角色/奇波 SP 与红宝石弹药两类，不继续搜索其他角色资源的客户端持久化证据；其他资源、状态、Buff、召唤物、冷却和 pending event 均固定为 0/未激活。具体初值由整次 run 的 preset 固定并进入 hash，不是候选优化维度。
- 本次只冻结计划，没有解锁正式搜索。五个待签角色、STARBORN 每种既有印记分别 `+1`、合击同帧先伤害后清空架势并进入 Break，以及 objective-scoped 初始状态 validator 全部关闭后，才能进入 M12-C。

### M12-B3-E22 绑定矩阵与正式准入（2026-08-11，已关闭）

- 角色-装配-奇波绑定矩阵全绿：`reports/m12/m12-b3-binding-matrix.json`（+ `.md`），生成器 `scripts/generate-m12-b3-binding-matrix.mjs`，门禁测试 `src/__tests__/optimization-qualification/m12BindingMatrix.test.js`，审计 `npm run audit:binding-matrix`。bindingMatrixHash=`86f1d0af5c870cb6`，22/22 检查全绿。
- 静态门禁：分母 9/43/62/137/12、blocking unique gap=0、`m12cLocked=false`、角色准入 9 个对象（含统一 STARBORN）、静态绑定矩阵全部合格、星临者两来源别名机制 hash 一致、roster/manifests/ledger/binding/catalog 产物 hash 与 summary 一致。
- 八类场景绑定（Machine Axis 严格合同实测）：装配→角色（合法 strict loadout prepare 通过；职业不匹配灵子、装备部位错配均拒绝）；角色→奇波继承（羁绊 1→10 改变 kibo 继承 ATK，角色等级 80→40 改变角色属性）；效果来源/目标（三 actor 场景效应事件携带 source/target）；前后台/切人（107001 switch-star-carry 可执行且双轮重放稳定）；同名奇波跨 owner 隔离（三槽共用 500001 时资源事件按 actor 隔离）；同帧顺序（107001 wind-expiry 双轮 canonical hash 一致）；保存重放（Workbench adapter 与 JSON carrier round-trip hash 一致）；连续循环（cycle-dps 信封 closed 且 cycle/trace hash 稳定）。
- 重锁反例：从合格 catalog 撤销任一对象（112001）后，formal admission 立即回到 `optimization-qualification-stage-locked`，stage gate 不再解锁。
- E22 关闭后进入 M12-C；M12-C 队伍/装配/三目标/初始状态规则按 2026-08-10 冻结合同执行，正式搜索仍待 M12-C 自身门禁放行。

### M12-C AI 引导搜索协议（2026-08-11）

- 搜索空间过大，内外层都不做纯枚举/纯自动搜索；实现保留 AI 介入接口与协议：`AzPrMachineAxisSearchGuidance`（输入）与 `AzPrMachineAxisSearchFeedback`（输出），代码在 `src/machine-axis/machineAxisSearchGuidance.js`。
- Guidance 覆盖预算（beamWidth/topN/maxDepth/每 owner 动作数/奇波动作/等待候选/伤害上界）、动作过滤（全局 kind/ID + perOwner）、奇波白/黑名单、切人/等待策略、启发式（critical/seeds）、pruning 预留与 provenance（必须 `ai-agent`）；归一化后生成 SHA-256 `guidanceHash`，任何字段变更即产生新哈希。
- 引擎集成：`machineAxisSearchEngine.search` 支持 `options.guidance`，结果 `summary.guidance` 回写 `guidanceHash + appliedRules`；生成器消费 `actionFilter`（按 guidance 过滤角色/奇波候选）。
- CLI：`node scripts/run-ai-guided-search.mjs --contract <json> [--guidance|--guidance-file <json>] [--options <json>] [--feedback-output <path>]`（npm：`search:ai-guided`），示例见 `work/m12-c/guidance.sample.json`、`work/m12-c/feedback.sample.json`。
- 外层（队伍/装配 build 池）尚未实现：feedback `outer.implemented=false`，外层字段只校验、不消费；M12-C1 实现时必须消费同一 guidance 合同。
- 通用 Agent skill：`skills/azpr-m12c-ai-guided-search/`（已同步安装到 `~/.codex/skills/azpr-m12c-ai-guided-search`），含 SKILL.md、`references/protocol.md` 与 examples；`quick_validate.py` 通过。

### M12-C 循环评分最终周期语义（2026-08-31）

- `AzPrMachineAxisCycleDps` 不再要求排轴者把 `[startFrame,endFrame)` 人工旋转到单圈 Buff/DoT/韧性完全相等的边界。固定输入自动按 4→8→12 圈扩展，识别并剔除 transient/warmup；合同可显式设置 `maxReplayCycles/maxPeriodCycles/minimumPeriodRepeats`，且预算必须覆盖最大周期的确认次数。
- 正式闭合拆为四层：相同输入始终可执行且 actual form 相同；SP/奇波能量/特殊资源不净亏；逐圈伤害与贡献进入最终周期；完整 score state 在同一周期复现。只有四层同时成立才输出 `status=closed/formalScore`，有限圈暂时可执行或仅数值看似稳定均不能晋升。
- `steadyCycle` 是稳定周期总量除以周期圈数后的正式每圈值；`observedCycles[]` 保留暖机与各周期相位。一次性 Buff 可存在于 transient，但不进入分数；周期 `2/3` 交替时每圈伤害为 `2.5`。伤害来源、元素、超限、能量利用率、印记消费/覆盖等诊断使用相同窗口，比例由周期总分子/总分母计算。
- 周期指标签名只比较 cycle-local semantic identity：同一 phase 的 replay/派生动作去除 `cycle-N:` 实例前缀，held/overlimit synthetic hit 的绝对时间转换为循环内相对帧；来源、相对帧、伤害、韧性与 break 结算仍必须一致。原始绝对 action/hit/time 继续保留在 `observedCycles[]`，不会因规范化丢失审计证据。
- 多圈 replay 发现旧两圈样例中的真实远期反例：一条末音星鸣→追击轴到第 7 圈出现 `skill-cooldown-active` 并连带普攻链失配，现正确 fail closed。一次性韩大招暖机用例则自动在后续稳定伤害周期闭合。
- 本项改变 tracked 生产评分语义和 cycle hash；旧 search authority、旧 cycle result 与查询库的 `cycle-boundary-runtime` source binding 均需在提交后失效并重新建立/审核。它不改变数据库内容，也不构成客户端实测或 `clientParityReady` 声明。

### 三测客户端接入与验证流程消融（2026-09-10）

- 当前路线覆盖上文关于逐 HEAD 建权、旧 M12 gate/admission/验收流水的准入要求。客户端下发 9/15 15:00、开测 9/17 11:00（北京时间），执行安排见 `CLIENT_INTAKE.md`，持续状态见 `work/cb3-intake/STATE.md`。
- `data:generate` 已转为独立客户端 ingest；旧 BWiki 入口为 `data:generate:legacy`。新增 probe/ingest/diff/project/code 五类命令，处理逻辑 slice、LRGB、Lua、Unity 和二进制声明目录，完整保留来源与未解析数据。
- 默认 test/release 不再调用 Ledger、资格重签和哈希门禁。数据库 contentHash 漂移与导入审计旧报告漂移不再阻止实际结构/引用验证；运行时包的摘要/历史 validation 收据不作为结构校验前提。行为非法、引用缺失及未实现规则仍明确报错。
- 三测物魔乘区、装备、英雄/奇波培养的线下情报未被实现为公式；当前运行时明确属于二测，候选导出不会误装成三测生产包。此次没有运行正式搜索或发布网站。
# 2026-09-10 客户端动作自动发现

`npm run client:actions -- --input <客户端快照> --out <新动作目录>` 可从 hero/pet 与技能表批量建立控制入口、子技能源时间线、事件、效果/弹道引用、条件跳转和召唤物技能依赖。`--resume` 使用 SQLite 文件状态缓存和依赖传播，避免每个角色重新读取全量资源；没有人工角色配方、旧人数或哈希建权前置条件。

直接打开输出的 `action-review.html` 检查动作并导出编排草稿。该草稿保持不可模拟标记，源时间线长度不冒充动作有效占用。具体命令、输出和边界见 `CLIENT_INTAKE.md` 第 4.1 节；本次实跑与测试结果见 `work/cb3-intake/STATE.md` 末尾。

## 2026-09-10 输入调度与运行时接入

新增 `client:compile-actions` 与 `client:run-draft`。源窗口先按本次 enum 声明和明确的规则 profile 编译，再绑定到既有 Machine Axis 公开动作，直接运行同一无头核心。共用 `actionInputSemantics.js` 已同时接入旧角色合同编译器和生产输入调度，避免平行时间规则。

草稿新增可选的 `input: { actionIndex, frame, command?, bufferUntilFrame? }`，以源输入窗口求出执行帧，再核对实际回放的 form 与开始帧。原始时间线长度不参与占用默认值推定；不存在唯一绑定、窗口不支持或客户端规则未适配时保留诊断。当前 profile 仅覆盖已有 TC 规则，新客户端解析不受其影响。命令与示例见 `CLIENT_INTAKE.md` 第 4.2 节。

## 2026-09-11 逐角色批量诊断

新增 `client:coverage`，一次加载现有生产 core，自动构造普攻前缀并逐记录回放。`--owners` / `--forms` 支持定向复跑，`--initial-kibo-energy` 显式指定诊断初始能量；每个场景独立，源窗口未知或状态前置不满足时保留诊断。命令、产物和场景限制见 `CLIENT_INTAKE.md` 第 4.3 节。

当前汇总 `work/cb3-intake/rehearsal-coverage-final/COVERAGE.md` 覆盖 1988 条来源 owner/form 记录；302 条在指定诊断场景完成回放，其余按无绑定、来源缺失、前置未解、核心拒绝等保留。来源记录并非公开玩家动作全集，此数值不作为全角色可用率。完整伤害/资源/效果自动编译和全部状态分支验收仍未完成。

当前 TC 源输入适配修复：ContinuousAttack 分支独立强制接收普攻和移动，不能套用 InterruptSkill 的 allow 标志。寒悠悠 A1→A4 实跑通过；A5 缓存/中断语义仍未确认。此修改没有重写 canonical 数据包或调整战斗数值。

## 2026-09-13 蓄力输入接入

`client:coverage` 已复用生产蓄力调度，给已有机制的普通重击自动安排按住时间；草稿支持显式 physicalInput。单草稿与批量执行共用完整执行检查，核心有输出但合法性失败时不再报告成功。

定向回放新增 7 条通过，最新汇总 `work/cb3-intake/rehearsal-coverage-delivery-20260913/COVERAGE.md` 为 309 条场景回放通过。男女主角仍存在源目标形态与实际形态不同，复合蓄力释放及未知角色机制继续保留缺口。没有修改客户端伤害数值或 canonical 生成包。

## 2026-09-13 复合蓄力接入

复合蓄力输入已接入源窗口核对、自动派生动作映射和既有核心回放。米蒂轻/中/满三档定向 3/3 通过，松手按来源优先级解析；对重叠边界和组合时长有独立回归。使用说明见 `CLIENT_INTAKE.md` 第 4.5 节。该阶段仍复用已安装二测数值规则，不代表完整新客户端机制编译完成。

本阶段最终全目录报告为 `work/cb3-intake/rehearsal-composite-coverage-delivery/COVERAGE.md`：312 条指定场景回放通过，1988 条来源记录均保留分类。最终测试和未完成范围见 STATE.md 最后一节，改动未提交。

### 2026-09-13 联携、缓存时钟与效果中间层

自动草稿现在按已装备伙伴生成联携双方，专项低韧性场景 137 次核心调用有 136 条通过；默认条件不足仍拒绝。原 15 条普通输入缺口中，寒悠悠 A5 已由新增调用者时钟证据及完整 5 动作回放解决，其余涉及条件形态或源链映射，不能都叫缓存窗口缺失。

新增 `client:effects`，从本地只读索引自动连接 18,171 个效果对象、152 条公式和 1,768 个形态；发现 1,278 处公式参数布局分歧及 3 处缺公式。完整伤害／Buff 运行自动编译仍未完成，不能将该来源中间层标为 runtime-ready。当前命令见 CLIENT_INTAKE.md 4.6–4.7，证据和测试见 STATE.md 末尾。

### 等级参数覆盖与真实切人

已实现源等级参数三元组索引及明确零值覆盖，批量解析16,792个上下文；与旧目录8,147个可比A系数一致。重复和未支持来源仍保留诊断。草稿切人接通原核心自动星携子动作，核对实际子动作形态和时序，原5项缺触发星携专项通过。

普通输入改沿来源图构造，支持非相邻后继和循环终止，但源路径可达不表示旧核心已实现对应占用与条件。完整伤害/Buff自动执行、部分条件普通链与招架场景事件仍待完成。使用说明见CLIENT_INTAKE.md 4.8；本轮测试结果以STATE.md末尾为准。

本轮最终全量2181/2181通过，构建通过；普攻专项92记录中75通过，旧74个通过记录没有回退。最终等级参数产物为 `work/cb3-intake/rehearsal-parameter-delivery/`，14.788秒解析16792个上下文，55个上下文保留待解。完整目标仍未完成，改动未提交。

### 场景招架与直接施放窗口

当前接通显式成功招架事件、工作台往返及派生反击形态复核；小玉缺失候选的执行控制器从现有只读索引按需补编译，没有重导出全客户端。法兰塔第五段通过完整普通输入链实跑；跨阶段CastSkill捷径仍被核心拒绝。

还移除了效果生成器残留的必填包哈希限制；无包哈希也能真实回放，包ID及显式提供的身份信息继续检查一致性。完整伤害/Buff自动编译依然未完成，事件／参数／候选就绪不能当作整个运行适配器已完成。命令见CLIENT_INTAKE.md 4.9，最终验证见STATE.md末尾。

最终招架/Cast专项4/4通过，普攻专项76项通过且旧75项无回退。构建通过；全量原2187通过/2失败已定位，修正后的定向21/21通过，未再次全量。六角色旧冻结哈希断言已转为有基线佐证的战斗结果断言及当前API/工作台一致性检查，没有重新生成建权记录。最新效果关系输出为work/cb3-intake/rehearsal-effects-supplement-final，完整伤害/Buff执行仍待接入。

### 2026-09-15 国服新来源重建

当前唯一来源已切换国服PC0.3.0.6/build1938420；操作状态见work/cb3-cn-0306/STATE.md。首次导出4755项成功，4个新原生容器待解码；439语言表、269JSON、444Unity包和248公式声明独立保留。59项Python测试通过；未修改生产生成数据，尚未完成新版本动作/伤害运行接入。旧TC全部回放结果不代表三测支持。

### 国服2160028解码完成
已纠正内置/热更新来源，四个当前原生容器与metadata解码成功；1881张表236506行导出且全量回读一致，1401758字符串槽位验证通过。当前输出见work/cb3-cn-0306/tables-2160028-final。Python64/64通过。下一步为AzurConfig/SoData对象结构和新动作合同，尚不表示三测模拟可用。

### 新原生技能对象恢复
2160028现已恢复6412控制器、10179形态及其轨道；非空轨道引用全部定位，空引用单列。4959技能入口中4841项控制器引用匹配，118项待解，未接通三测运行。最新输出native-controls-2160028-v2及owner-entries-2160028；Python66/66通过，详见新STATE。

### 新行为与效果源字段
本轮展开124040行为对象与26733效果对象的可解析字段，3722输入桥无字段缺口；复杂返回类型、效果ID消歧与运行语义仍待实现。全部非空行为引用已定位，118入口缺口已按来源分类。Python69/69通过，当前输出和限制见work/cb3-cn-0306/STATE.md末尾。

### 公式源参数恢复
最新native-effects-2160028-v3恢复全部26733效果对象的公式参数结构/基础参数数组及11275项原始定点数倍率；新增139 getter字段，旧已读字段全量不变。Python70/70通过，完整执行语义仍待接入。

### 向量与曲线源读取
补齐73 Vector3 getter、6小偏移getter及定点曲线keys/Length；当前效果/行为输出均为2160028-v5，全部旧已读值保持一致。Python72/72通过，运行语义与复杂getter仍待接入。

### 当前缓存调度分支
新增共享stepBufferedActionInput显式事件顺序接口，当前源码281阈值配置/563探针通过，专项19/19、构建与引用审计通过。仍需CN动作生命周期/帧时钟/路由接入，未完成全客户端运行适配。

### 输入窗口实例
共享输入模块新增显式实例激活/结束派发接口，314源窗口生命周期探针及23专项测试通过，构建与引用审计通过。未假定对象池缓存标志重置，物理按键及CN生产动作合同仍待接入。
### 三测首次Update预输入
共享输入模块加入先写帧、消费预输入、再检查活跃状态与缓存阈值的两阶段接口，专项28/28及构建/引用审计通过。当前仍需实际按键路由及CN动作合同接入，详见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-15 技能文本错位修复
当前原生table_data含独立语言目录，旧raw语言包不能与其配套使用。导出器已补齐完整目录及连续载荷校验，最新快照为work/cb3-cn-0306/tables-2160028-native-language，入口为owner-entries-2160028-native-language。506 CHS语言表与独立导出一致；11201技能等级行的描述引用全部解析，4435等级name标签引用明确缺失。1881配置表和287 owner动作绑定不变。Python73/73通过；详细影响见work/cb3-cn-0306/skill-language-impact/report.json。当前未安装CN生产包，不将文本修复等同完整模拟可用。


### 2026-09-15 可复用技能文本编译
scripts/client/skill_text.py已接入原生表导出，亦可通过scripts/client-skill-texts.py独立运行。最新快照skill-texts.json含11201等级记录，按精确技能ID匹配并保留空参数槽；显示参数不作为战斗公式。与此前修正文本全量一致，新增报告269主表缺行及101显示参数槽不足，未补猜测值。Python77/77通过。详见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-15 当前客户端描述格式化
当前2160028重新提取的Lua确认描述按当前等级value替换，遇缺号停止收集，空值保留占位符。新增显式--preview-cn-0306适配；11201行的普通/详细描述共22344字段完整、58字段保留占位符，未宣称实际客户端UI已验证。Python80/80通过。来源及限制见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 普攻路由
依据当前客户端新增共享普攻路由选择：前置检查通过后，连续攻击优先（EvadeBoostAttack槽207例外），再打断桥，最后直接施放。状态必须在前置通知回调后读取；尚未实现完整前置及生产CN合同连接。专项32/32、构建/引用审计通过。详见work/cb3-cn-0306/STATE.md。


### 2026-09-16 养成装配来源接入
新增scripts/client-cultivation.py同源培养目录及现有静态属性入口的显式CN分支。支持rank等级限制、grade/hero_break独立来源、灵子培养行、装备完整主属性组与套装件数选择。当前只完成来源/限制层，ready=false，未计算完整CN面板或执行套装效果，也未安装生产UI。用户已要求优先完成这一部分，下一步和缺口见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 角色与灵子数值组件
现有静态属性入口加入当前客户端角色基础模板乘算和灵子等级+突破累计属性组件。121真实来源案例、4394值与独立Decimal计算一致；空数值属性明确保留缺失，不作0。当前仅staticComponents，尚未汇总最终面板、应用职业/装备/定弦/套装效果，ready仍false。来源与后续见work/cb3-cn-0306/STATE.md。


### 2026-09-16 分组属性与装备主属性聚合
复用现有aggregateStaticAttributes，按当前battle_info分组生成knownSourcePanel，加入完整装备主属性组。143装备最低/最高等级286案例、2002分组数值经独立Decimal核对；旧角色/灵子数值未变。该字段为已声明来源的部分面板，complete/appliedToCombat=false，不改变最终stats或项目保存schema。副词条、培养技能、职业条件及套装执行仍待接入。


### 2026-09-16 三测三值和通用印记基础API
现有运行时导出CN普通/超限进盾前伤害、独立BREAK_VALUE削韧、分支回能与共享计算；印记生成模块导出九属性持有和消耗效果定义。54专项回归通过，构建/引用审计通过。尚未完成生产时间轴切换、最终扣血/真实伤害和印记Buff调度，定义不是已经执行的效果。详见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 显式CN时间轴合同接入
simulateScenario可接cnCombatContract，复用原三值适配器、状态累加器和Buff时间轴。已跑通无盾扣血/保底生命、独立削韧回能，以及持有印记Buff施加与移除。合同缺失或错误直接拒绝，不回退二测预估。当前只有显式编译合同入口；源动作自动编译、工作台默认CN包、有盾结算及印记周期/消耗附加事件仍待接入。cnCombatContract是模拟调用选项，不是新增项目保存字段。

### 2026-09-16 三测来源合同与有盾/周期事件扩展

当前全员来源合同已批量导出287 owner / 6412 control，入口4959逐项核对；仍有动作条件、命中时钟、公式上下文缺口，runtimeReadyOwnerCount=0，默认工作台未切换。显式三测合同新增native-packets调度及native-ordered普通盾结算；印记消耗属性Buff、风直给、火DOT与光持有显式周期窗口进入原有时间轴。公共火/暗/水叶原生50%穿透覆写已绑定。生产火fixture伤害3000、HP10000→7000；专项51/51。冰控制、光消耗真实、重复消耗及原生计时/盾授予生命周期仍未完成。完整状态与证据见work/cb3-cn-0306/STATE.md最新节，不能将来源覆盖率称为全角色可用。

### 2026-09-16 光消耗真实段与火周期时钟
已接通显式CN合同的光消耗997+996无盾双段，生产测试HP10000→9040→7840；真实有盾仍拒绝。火周期可按当前Q16 Update时钟自动生成，严格超过阈值才尝试，每Update最多一次，失败条件也推进计数。55项回归通过；全角色可执行合同、冰免控及完整印记生命周期未完成，细节见STATE最新节。

### 2026-09-16 印记重复施加
雷/木覆盖、暗/地/水5实例共存及最早实例淘汰、火旧计时器后续伤害终止已按当前native分支接入；被跳过动作不改变旧实例。58项回归及追加印记专项11项通过。冰394仍缺免疫过滤与控制时间衰减执行；全员可执行合同和默认CN工作台尚未完成。

### 2026-09-16 原生公式指令与控制衰减
最新来源合同为source-contracts-2160028-v4：当前manifest重提248条原生公式指令，246条文本AST及依赖已编译；2条按位表达式待核。新增当前控制衰减组件和334条敌人开关，31条启用100%/50%/0%、20秒记录窗。冰全流程与全角色动作合同仍未完成；4项解析器测试、48项运行时专项、构建和引用审计通过。

### 2026-09-16 原生公式栈执行
当前公式指令已进入生产CN伤害adapter，支持基础操作及IF/MAX/MIN、显式ATK/星赐上下文。真实公式2星赐6测试base400→扣血240，火5层时246，逐指令trace可查。57项专项通过；其他属性/函数及动态参数覆写、全角色动作编译尚未完成，不能按248条源指令数量称248条都可执行。

### 2026-09-16 装备强化与品质
参战配置新增三测装备面板，可选择143装备、按表强化（最高15）、品质与品阶并随项目保存。已验证品质系数base*(1+value/10000)与主属性float32计算；显式CN合同可采用装备ATK，1000+64→扣血1064。真实dist浏览器保存/刷新验证通过。默认工作台仍旧包，新面板明确属性预览；品阶技能与套装效果待接入，不宣称全装配生产就绪。

### 2026-09-16 品阶静态词条与两件套
普通词条按合并等级封顶查mainAttr，全部10套两件套按当前skillType2/level1/skillsub_attrup执行；静态增益已进入CN伤害/削韧/回能输入。生产超限套两件测试伤害2250；浏览器品阶1显示壁立防御30且保存刷新保留。四件套及动态词条仍未执行，但触发器UObjectId解码缺口已修复，完整10套24效果引用可继续分析。默认工作台仍为三测属性预览。

### 2026-09-16 四件套覆盖型触发
星月齐音、行旅磨锋、陷阵勇志、隙间锐影4套已在显式CN原生事件流下执行Buff；支持条件、目标、刷新、到期及源死亡/离战清除。生产隙间锐影两击削韧128→166，同帧后置Buff不会提前作用。修复CN严格源序路径字段不一致及移除可见性，并修复装备目录跨语言表ID覆盖导致的套装名错位。55项回归、构建、引用审计和浏览器显示验证通过；其余6套/动态品阶/自动事件流尚未完成。

### 2026-09-16 十套四件套规则
当前10套四件套均已在显式CN事件流下接入，新增Q16冷却、3/10层叠层及满层刷新，命中前/后与普通暴击事件顺序校验。冷却需原生battleTimeSeconds，来源注册需穿戴者绑定。62项回归及最终16项装备事件专项通过，构建/引用审计通过。动态品阶技能、自动事件流和默认CN工作台仍未完成。


### 2026-09-16 动态品阶等级绑定首批
新增88技能/455动态等级记录自动审计，425条等级覆盖记录保留待核实执行。累势1001的Lv10..15已接入现有CN事件/Buff/扣血链；9级不提前触发，命中后1.2%叠层最高10层、15秒刷新。真实赤焰融星4阶6级加同池4级，经生产simulateScenario实算10000→10120；61项回归及最终19项专项、构建和引用审计通过。其余动态词条、自动事件与默认CN工作台未完成。


### 2026-09-16 等级覆盖与常驻品阶效果
当前支持5类动态词条共38级配置：累势、星移·劲贯、星移·超限、贯击·增伤、强袭·增伤。已按原生1-based参数覆盖规则解析当前等级值，切入双增益15秒及常驻Tag增伤进入共享Buff/伤害链。常驻技能需明确skill-initialization输入，不能默认从0秒生效；暂不支持卸载重装。生产两击10450→10570验证常驻与累势叠加；94项回归、2项Python测试、构建和引用审计通过。其余417动态等级记录与自动事件、默认CN工作台仍待接入。


### 2026-09-16 百分比叠层与闪避词条
新增绝地6级配置和劲贯·累势3级配置，动态品阶现支持7类共47级。沿现有Buff链实现攻击百分比线性叠层、冷却、满层刷新、双属性同步叠加及离战清除；生产面板ATK1000实算1075→1150→1225，到期1000。104项回归通过，构建与引用审计通过。壁立高等级受击触发仍缺少敌方命中合同，保留待接入；当前执行仍需显式CN事件。


### 2026-09-16 回势与直接回能事件
新增回势Lv1..6，以当前AfterGetElement10＋效果199001259复合身份作为输入，15秒冷却，回复1/2/3/5/6/7 SP。直接接现有生产能量轨道，验证98+7封顶100、无增幅/共享与离战清除。动态词条现8类53等级；112项回归、3项Python测试、构建/引用审计通过。回势当前由共享词条输入，尚未自动接灵子来源或判定格挡；默认工作台仍未切CN。


### 2026-09-16 1007高等级原生公式接入
超限强度词条1007的10–15级动态部分已按当前原生公式3、Q16属性写入/读取接入，支持命中后17ms冷却、4层和15秒到期。该公式实际A/10000，与资源名称“10%”有差异，未按文字强行改倍率；仍待游戏内核对。需要显式masteryCriticalChanceRaw，不能从归一化概率猜基础原值。动态支持现9类59级，120项回归、构建和引用审计通过；默认工作台仍未切CN。


### 2026-09-16 壁立受击后增益
壁立10–15级动态部分已绑定显式敌方→角色原生受击记录：每层攻击2.5%、4层、15秒刷新，严格校验记录归属/时刻/顺序和唯一消费。生产同帧前后两击10000→10250，较早命中不提前获益；128项回归、构建和引用审计通过。普通动态词条现13类中支持10类，共65级；角色HP/盾受击结算及事件自动生成尚未实现。剩余普通动态类别为生息、挫锋、超限·重锋。


### 2026-09-16 未支持分支自动诊断
客户端效果导出新增分支级诊断：455条动态等级保留494条触发分支，包含计数、计时、条件公式参数及输出效果的具体缺口。超限·重锋的双分支与间接参数引用已固化并通过6项Python相关测试；生产目录内容保持不变，支持数仍为65级。有限计数完成、定时条件和Block生命周期尚未接通，不将部分分支视为完整技能可用。


### 2026-09-16 Block属性效果生命周期
依据原生执行分发确认Block释放重复的新实例，不刷新旧效果；客户端编译器已映射到共享时间轴现有Block模式，并修复被阻挡命令覆盖旧实例清理归属的问题。真实属性叶验证旧Buff准时到期、到期后可重获；7项Python及130项JS相关回归、构建/引用审计通过。超限·重锋整体仍待有限计数和定时条件接通，支持数保持65级。


### 2026-09-16 超限·重锋完整双分支
超限·重锋三级已在显式CN合同下执行：指定技能叠4层强度，原生定时尝试读取共享时间轴层数，超过3层授予Block会心Buff；生产同帧伤害280→560。有限9999次计数保留最后效果，按显式原生reset清理，不猜清理时刻。137项JS、8项Python测试及构建/引用检查通过。普通动态现11/13类、68级；剩生息与挫锋。定时尝试/生命周期记录尚未自动生成，默认工作台仍旧包。


### 2026-09-16 动态护盾生命周期基础
现有护盾服务新增获得、Cover替换和显式移除，CN时间轴支持按原生源序与命中交错，生产三击验证扣血20/0/100，尾部授盾也保留最终状态。141项JS、8项Python回归及构建/引用审计通过。当前只能路由到已有敌人HP轨道；生息所需角色HP/盾、HP条件与外部效果层数仍待接入，支持数保持68级。


### 2026-09-16 角色受击HP与护盾核心
新增actorHpDamage轨道，按显式角色HP基线复用同一伤害公式、护盾服务和状态累加器。角色A/B及敌人的HP/盾独立，受伤不计入对敌DPS；生产A500→480、B800→700，另行对敌60仍仅统计60。178项相关测试及构建/引用审计通过。角色伤害数字与来源仍由CN合同提供，默认工作台和角色HP可视化未切换；生息动态触发尚待受击后反馈接入。


### 2026-09-16 生息动态反应
生息10–15级已读取受击后真实HP判断，低于20%且外部条件通过时自动授盾，20秒冷却，容量走原生Q16与向下取整；新盾能抵扣同帧后续命中，19.5秒标记进入共享时间轴、日志和因果图。修正动态多盾排序为原生endTime/elementId/实例id，缺排序数据时拒绝猜测。195项JS、10项Python测试及构建/引用审计通过。普通动态现12/13类74级，剩挫锋；事件发出状态、外部层数与已解析盾属性仍须显式输入，默认工作台未切换。


## 2026-09-16 挫锋嵌套来源自动解析（最新）

- 新增真实三节点fixture cn-grade-1011-branches-2160028.json。控制19991006的InjectToOwn行为只直接注入199999161；199999164是triggerEffectList生成的子监听器，不是第二个常驻控制根。describe_branches现沿assetPath+localId保存parentTriggerEdges（含normal/zero/finish phase和ordinal），用实际elementDataList标记injectedByControl；没有控制证据时为null，不从入度猜根。重复compound source拒绝。
- 自动导出registrationTargetType、triggerParam1/2、combineType、clearType、exitBattleClear、deleteChildrenOnReset；临时监听器明确列出expiry/unregister和注册目标绑定缺口。455等级审计已再生成；1011六级均正确识别父真/子假。生产输出与原JSON逐项相等，支持数仍74/455。
- 当前dump确认EElementTriggerTargetType17=AllEnemy，EElementTriggerEventType27=EnterWeakBreakState。子duration1100ms、clear66、exitBattleClear=true、deleteChildElement=true；叶199999165为DEF百分比负值、24000ms。效果targetType0不能仅凭Self名字认定最终装备持有者或破韧敌人，仍需事件上下文解析。
- **修订旧笔记的“17ms父计时器”说法**：源triggerInv17与triggerParam2=1000同时存在。TimeTriggerHandler.UpdateLoopEvent161e0b0实际比较duration > (Count或Count+1)*context.Interval(0x88)，不是直接读取triggerInv。当前尚未追完Interval赋值及单位；不能据17自动生成轮询，也不能据1000直接宣称最终周期。现有1024仍依赖显式native-attempt，不自动生成时钟，本轮未改运行时。
- 原生证据保存cn-cuofeng-{registration,loop,combine,parse,context,before,execute,init-time,handlers,timer-init}.asm.txt。context采样跨越后续方法，16209d0 Parse本体止于16213ac，后面的清零不属于Parse，继续研究不得误读。
- 装备Python12项通过，日志cn-cuofeng-python.log；生产JSON比较完全一致，git diff --check通过。此次只改离线解析/诊断和测试，无前端运行时改动，未重复构建/JS全套，未提交推送。

下一步：追context.Interval与TriggerInterval分别赋值、TriggerElement.Combine对临时监听器刷新与子元素清理，以及事件27上下文的Self绑定，再接1011运行时。仍12/13普通动态，不能将本轮来源解析计为挫锋可用。


## 2026-09-16 原生循环周期确认与重锋提前轮询修复（最新）

- 追通TriggerElementConfig.Parse16209d0：1620e70读取get_triggerInv3507470，经Q16除1000写context.TriggerInterval(+0x68)，是触发冷却；162115d读取context.TriggerParam2(+0x3c)，经Q16除1000调用16078e0；该setter在1607931写context.Interval(+0x88)。故1011父计时器循环周期1000ms、触发冷却17ms，两者不同。1024的199999178同样triggerParam2=1000，不能当每帧检查。
- TimeTriggerHandler.UpdateLoopEvent161e0b0：firstFrame=true使用Count，否则Count+1；elapsed duration必须严格大于Count*Interval，恰好阈值不触发。每次Update至多一次尝试；Count/CurrentTriggerFrequency先增加，再CanTrigger/条件，所以条件失败也占一次轮询。仍由上游给实际原生尝试，不假定60fps或自动补齐丢失帧。
- 修复1024已有合同漏校验周期的问题。编译rule新增timerIntervalMs、timerFirstFrame；timer-attempt必须含timerElapsedSeconds，按float32→Q16校验严格阈值、单调时钟、整数计数上限与Q16范围。这个时钟是原生元素duration，不拿timeline时间、动作start或battleTime代替。缺输入、0秒首尝试、第二次0.4秒/恰1秒均拒绝；1秒+1/65536允许。实际条件失败也消耗attemptIndex。
- 修正之前1024测试和“400ms即可第二次轮询获会心”的结论：初始化后第二次合法检查改1001ms。生产simulateScenario同帧检查前后伤害280→560仍成立，但发生在合法1秒阈值之后。Block15秒不刷新、重新授予、层数到期继续验证。支持数保持74/455（12/13普通动态），旧调用方必须补原生elapsed输入，不能静默回退。
- EffectTarget解析162f980 jumpTable162ff2c的case0指向162fa37，读取事件triggerData.self(+0x28)，不是固定装备持有者；已确认字段布局。但破韧事件发出端如何填self与监听器刷新/清理顺序仍待完成，1011不设supported。保存cn-cuofeng-interval-write.asm.txt/cn-cuofeng-effect-target.asm.txt；WeakBreaking1741510探针未定位event27发出，不要猜。
- 3文件128项JS测试、装备Python13项通过；构建17.69秒通过、生产引用审计通过、git diff --check通过。日志cn-timer-clock-{tests,python,build,imports,diff}.log。没有UI变更、临时服务或提交推送。生成器末次重跑仅更新离线sourceBranches所需输入说明，生产支持集合不变。

下一步：继续1011，已确定1秒循环/17ms冷却；需要原生事件27发出端self身份与TriggerElement.Combine/子监听器reset生命周期，再接减防运行时。不要重新把17ms当循环间隔，也不要将显式timer-attempt视为任意更新帧。


## 2026-09-16 挫锋事件Self和跨实体清理范围确认（最新）

- 找到事件27真正发出端WeakBreakSystem.OnTransmit173d910，分支173e11b：rcx=[system+0x48]攻击者，rdx=[system+0x40]当前破韧实体，r8=攻击者，r9=27，调用BattleUtility.InvokeTriggerElementHandle1ca5600(source,self,target,type,element)。EffectTarget case0使用triggerData.self（前轮已追），所以挫锋叶目标是破韧敌人，不是装备持有者。证据cn-cuofeng-on-transmit.asm.txt和cn-cuofeng-event-invoke.asm.txt；此前WeakBreaking方法找不到不代表事件不存在。
- Cover3原生分发59e66e5→59e6747移除旧实例，59e6895 ClassPool.Free旧实例，59e68a3注入incoming。不走combine4的TriggerElement.Combine；不能用Combine的延长逻辑实现Cover监听器。该节点每次刷新会换实例与监听，不是原实例计时续期。
- Reset1628240在162844e..16284df取自己的executor实体ID，并对每个子UID调用FreeElementByUniqueID59e0cb0；函数59e0d64用executorID查实体，再对该实体发Transmit40。它没有跨实体查找/删除子效果。执行器本地AliveElementSystem管理m_elementList(+0x50)，证据cn-cuofeng-free-child.asm.txt/cn-cuofeng-remove-dispatch.asm.txt。因此自身监听器清理不能笼统删除另一个实体身上的叶。
- 修复已有cnEquipmentEvents有限触发器reset：仅移除targetKind=actor且targetId=ownerActorId的子命令；跨实体子效果留在同一共享时间轴，按自己的到期结束。之前按来源匹配后跨目标删除不符合原生分发范围。新增两种synthetic目标组件测试（敌人、另一个角色），确认reset后保留、原到期移除；原本自身子Buff删除/同帧排序测试仍通过。组件测试不把1011设supported。
- 2文件114项JS测试通过，构建14.85秒通过，生产引用审计与git diff --check通过。日志cn-trigger-executor-reset-{tests,build,imports,diff}.log。未改Python生成器/生产数据，未重复Python测试；没有临时服务、提交或推送。

下一步实施1011父子生命周期：1秒周期/17ms冷却的parent timer，Cover新实例1100ms监听器，注册AllEnemy并绑定显式event27破韧实体；按实例限定窗口/同帧源序。敌人减防叶24000ms不能因持有者监听器换代而自动删除；实际敌人侧覆盖/死亡/到期另算。还需验证事件receipt与动态注册快照输入；当前74/455和12/13普通动态保持，1011尚未运行就绪。


## 2026-09-16 挫锋父子监听器与破韧减防接通（最新）

- 1011 Lv10..15已编译并接入共享cnEquipmentEvents；普通动态13/13类，80/455等级。剩375特殊skillType2等级不在本轮。compile_enemy_break_listener严格匹配当前三节点：Loop1/1000ms/17ms冷却→Cover1100ms AllEnemy/event27子监听器→Cover24000ms DEF动态百分比-1500。根必须由实际控制行为仅直接注入父触发器，不能把子监听器作为常驻根。相关公式/条件/阶段/目标不符合当前形态则不准入。
- 父timer-attempt沿现有timerElapsedSeconds、attemptIndex、battleTimeSeconds Q16时钟；成功grant额外要求唯一listenerInstanceId字符串和registeredEnemyIds显式注册快照（当前单敌人场景允许本敌人或空）。每次Cover换新实例并清旧监听器内部计数，记录replacedInstanceId/time/endTime/sourceSequencePath。旧实例ID不可复用。只维护监听器准入状态，减防命令仍进入同一个effectRuntimeTimeline/伤害计算/HP累加器，没有新模拟引擎。
- eventType27要求持有者独立annotation动作，listenerInstanceId，以及weakBreakEvent:{id,selfEnemyId,attackerActorId,sourceIdentity:{asset,localId}}显式原生事件记录。攻击者可以是另一名角色；目标必须当前敌人。收件人自己的receipt ID不得重复。匹配活跃监听器实例、注册敌人、1100ms窗口和严格同帧源序后，effect target0绑定原生event.self敌人。不能从韧性数值或标签猜事件发出；源记录自动生成仍待做。
- 监听器换代/过期不会跨实体清掉敌人减防。减防按自身24000ms到期，重复破韧按Cover刷新。死亡/离战注销监听器；离战后新建监听器要求尚未接入的重新入战生命周期，因此明确拒绝。当前不自动支持动态敌人加入/离开、暂停时钟重映射或敌人死亡重建；场景只含显式注册的当前敌人。
- 六等级完整测试：750DEF下1000基值伤害500→541；第一次减防200ms、第二次1100ms刷新，监听器1001ms换代和2101ms过期后减防仍保留，25100ms恢复500。生产simulateScenario在同帧减防前后500/541，最终HP100000→98959。来源命令保留listenerInstanceId/weakBreakEvent/等级覆盖行，能追踪攻击者与装备持有者不同的情况。
- 缺监听器、过期/旧实例、无注册快照/空注册、伪造self、复用实例、grant前同帧事件、离战后重建均拒绝。原有1011缺事件测试更新为要求native timer stream；生产HP断言最初错读runtimeDelta.after，改为真正snapshots.after，未改运行时迁就测试。
- 最终5文件155项JS测试、13项Python测试通过；构建和生产引用审计、git diff --check通过。日志cn-cuofeng-final-tests.log/cn-cuofeng-final-python.log/cn-cuofeng-build.log/cn-cuofeng-imports.log/cn-cuofeng-diff.log。无临时服务、未改UI、未提交推送。默认工作台仍未切CN；80等级是显式合同可运行，不是全装备/全角色自动发布就绪。

下一步：普通动态已收口，转375特殊skillType2等级的多来源合并规则与可执行合同，或打通原生事件/注册/属性输入自动生成及CN工作台。不要再将1011标为待实现，但必须保留显式时钟/实例/注册/破韧记录要求。


## 2026-09-16 切换到小玉完整角色接入（最新路线）

用户指定从涂山小玉101010开始，优先级转为培养、动作、原生事件、三值/资源和工作台的纵向贯通。具体接续文件为work/cb3-cn-0306/xiaoyu-101010/STATE.md。新增通用client-hero-bundle.py自动聚合角色与培养引用，生成42个候选技能引用/84等级/25控制的独立来源包，保留11项待绑定引用及可执行动作0。角色入口表不再被误当作完整培养技能清单；文本按rowId/skillId/level精确联接。4项Python测试通过，未修改生产角色数据或默认工作台。下一步从普通普攻首段的输入分支与碰撞记录开始，不能用轨迹关键帧冒充命中。


## 2026-09-16 小玉首击形态归属与等级倍率绑定（最新）

- client-hero-bundle.py读取当前native-controls完整tracks，将每个occurrence按compound track引用匹配skillPlayers，新增formIndices、trackGroupIndex、trackLabel、trackMuted。核对trackPointer和behaviorList精确身份，防止track序串位。当前10101001共3个形态，首框trackOccurrence7仅属form0；其他形态hit轨道不能一起执行。form编号只是原生索引，尚未绑定输入状态机。
- 新bind_damage_levels按skillId+level+elementId应用skillsub_ele_value，参数索引1-based，保留未覆盖参数和覆盖行。若同control相同elementId有多个compound source而需覆盖则拒绝，不任意挑一个。所有可绑定等级增加damageBindings。
- 首框101010000资源默认A1000，但10101001技能Lv1覆盖A2000/G10000，Lv2..12依次A2200..4200；误用裸资源会把首击算低一半。使用当前原生formula2，grade0/ATK1000/DEF0/普通非暴击的12级伤害为200..420。已有cnCombatTimelineAdapter公式VM及simulateScenario实际HP扣减全通过，不另写伤害公式。
- 真实源fixture fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json保留occurrence、12级覆盖行/参数及nativeFormula2。cnXiaoyuFirstHit.test.js使用显式假设的命中时刻210ms只验证伤害组件，**不是证明原生一定在210ms命中**；runtimeReady=false/executableActionCount0保持。无耗能/削韧/回能或碰撞行为的完成声明。
- 新读出首击字段recoverSP6700、weakBreakDamageRate656、recoverInterval9999、function_3=201及2帧冻结/震屏子效果。下轮需核实它们的原生触发/节流及当前actor BreakValue等属性输入；不能将未接字段默认0或套旧二测公式。
- 6项Python来源绑定测试、2文件17项JS公式及12级生产HP测试通过，git diff --check通过。日志bindings-python.log/first-hit-tests.log/bindings-diff.log在小玉目录。仅离线编译器/fixture/测试修改，无前端生产代码改动，未重复构建全套；无服务、提交或推送。

下一步：锁定form0的输入/分支选择，解析首框接触次数与2F命中冻结（keyframe0/4是轨迹采样），然后把真实命中记录接回能节流/削韧属性，完成单段普攻三值与动作时间闭环。后续再推进其他普攻段与缘结值强化形态。


## 2026-09-16 完成小玉目标启动：碰撞尺寸解码修复

目标保持完整：小玉所有可用动作/普通及强化形态、缘结值与风印记、培养/技能等级、伤害削韧回能及消耗、技能前置和窗口、生产时间轴、默认可操作CN工作台与视觉验收。当前远未完成；不能用首击测试或来源包将目标标记complete。上一阶段有真实代码/源绑定/测试进展，本轮也是progress；无外部阻塞，无需用户补资料。

- 修复Vector3 getter扫描边界：旧supplement_vector_schema.py扫描至int3，恰好连续排布且RET后无int3的getter会把下一个方法读入，误判多个default loads。新scripts/client/native_vector_schema.py只识别当前hidden-return ABI且停于RET；cli scripts/client-vector-schema.py保留v6输入生成object-schema-v7.json，新增19个有原生证据的getter偏移。
- ConfigKeyFrameData_InjectToTargetKeyFrameBehaviorData.size原生getter34a6180在34a61e4设置offset12，34a61ec调用Vector3 reader6a6e7b0，34a620f RET；下个方法34a6210不属于本getter。恢复size不是按相邻字段位置猜测。
- hero_bundle增加可选--schema，只按新增已确认getter补字段，保留旧字段、不全量覆盖对象；旧值冲突直接拒绝，只移除对应已解决字段issue。运行命令：python scripts/client-hero-bundle.py --hero 101010 --out work/cb3-cn-0306/xiaoyu-101010 --schema work/cb3-cn-0306/object-schema-v7.json。当前小玉对象补190处字段，源首框两个keyframe.size都是(3,1.5,4)。真实fixture cn-xiaoyu-first-collision-2160028.json保存完整行为；尚未将size当作世界空间/半尺寸语义。
- 原生碰撞证据collision-init.asm.txt/ collision-inject.asm.txt：Initialize16ce050将interval除1000存+0x120；InjectToTargets16cebe0在16cf1de maxTotalCount>0才检查总数，在16cf1f9执行每轮maxTargetCount；m_entityDamagedRecord按实体ID维护。首次接触写0并执行，已有记录若record<interval则加BattleTime.fixedDeltaTime后本次跳过，否则record-=interval并执行。不是用keyFrameDatas长度当命中次数，也不是简单比较当前全局时间减上次命中；精确Q16和初始化/重置仍要接。比较函数1606a70=setl、1606b70=sub、1631390=add，fixedDeltaTime getter1c222e0。
- 回能调查：DamageElementBase.RecoverSP5a2a050，recoverSP/petRecoverSP浮点除10000；属性105/228读取后转换float，5a2a923..940 float32加乘；recoverInterval于5a2a983..996转换秒写RecoverSPArgs+0x28。这可能需要修正当前calculateCnSp命中分支过早Q16量化，但需先追SPSystem.OnTransmit1727600与RecoverSP1728420的最终接收/节流路径再改，不能只依据发出端。SPSystem有Dictionary<ulong,double> m_recoverTimerMap(+0x20)。保存recover-sp.asm.txt。
- 新getter测试3项+bundle测试7项通过（日志vector-schema-tests.log/vector-bundle-tests.log），git diff --check通过。只改离线解码/来源增强和测试，没有运行时动作新增、前端代码修改或临时服务；不重复构建。完整目标仍active。

下一步执行：先追SPSystem的UID节流/浮点→Q16落点，并把首框接触过滤、冻结/回能/削韧接成同一生产动作链；再扩展所有形态与培养，不再重复普攻首击纯伤害组件测试作为替代成果。


## 2026-09-16 原生命中回能ID节流接入（目标进行中）

- 上一goal turn有解码修复及新字段证据，分类progress；本轮有生产运行时和三值联调进展，分类progress。完整目标仍未实现，没有外部阻塞。
- SPSystem.OnTransmit1727600：非isAddition的RecoverSPArgs（Transmit316）按接收者本地Dictionary<ulong,double> m_recoverTimerMap，用args.id查上次时间。17278f1的float clock转double后减last，比较float interval转double；小于则跳过，等于允许。1727915..7941先写last，再调用RecoverSP1728420；后者1728540检查lockGetTimer>0就退出。所以被锁住的第一次回能仍消耗该ID的节流间隔。
- RecoverSPArgs.id来自DamageElementBase.sourceParam(+0x158)，不是数值elementConfigId，也不能随每个hit随意重新分配。源producer5a2a626..636已绑定字段。当前接口必须由上游提供真实sourceParam；自动从技能执行实例传播尚待接。当前native clock wrapper1606e50明确返回静态float(+8)，不使用JS时间猜测。
- 新cnSpRecovery.js只管理准入时间，不管理SP数值/累加。接入cnCombatTimelineAdapter运行时selfEnergyChange。packet.energy.nativeRecovery={id:十进制ulong字符串,battleTimeSeconds,intervalMs,lockGetTimerSeconds}，mode必须hit，不能同时提供手工intervalAllowed。每个actor独立、每个sourceParam独立；检查时间回退、ID范围、缺上下文。先admit再算值，留native-sp-admission trace。共享旧状态累加器/上限处理保持；未造第二个资源状态机。
- 小玉真实首击fixture补recoverSP6700、recoverInterval9999、petRecoverSP25999、weakBreakDamageRate656。显式接触三次的生产测试：sourceParam7001/7001/7002，伤害200/200/200，削韧25/25/25（测试显式BreakValue375），回能0.669998/0/0.669998，HP9400/韧性925/SP1.339996。这是给定命中流的联调，不是三击动画时刻或角色面板已验证；未启用宠物共享。
- 4文件139项JS测试通过，构建/生产引用审计/git diff --check通过，日志sp-final-tests.log/sp-build.log/sp-imports.log/sp-diff.log。单元测试额外覆盖锁先耗CD、接收者分离、不同ID、严格float边界(.3→1.3小于1)、回退/缺输入。曾猜错9.999秒浮点样例，用Python精确f32核对后改成有明确数值证据的边界断言，未修改实现迁就测试。
- **数值精度待修**：已追到172862c用float32 currentSP+delta，夹0..MAXSP，再172871f float→MyFloat setter；现有calculateCnSp命中分支提前把生成量按Q16相乘、共享快照通用6位舍入，不能据当前近似联调声称原生精度完全一致。下一轮应修正float生成/接收转换与CN精度策略，保留旧包默认行为。证据sp-apply.asm.txt、recover-sp.asm.txt。

下一步继续完整小玉：优先修命中SP数值落点，再将已确认碰撞准入接生成器；需要动作sourceParam传播、form选择、冻结/帧时钟和缘结/风印记等。测试用三次显式contacts不算完整动作，也不增加executableActionCount。目标active。


## 2026-09-16 命中回能浮点生成与接收Q16落点修复（最新）

- 本轮为progress：修复小玉所需生产数值与共享状态精度，完整角色目标仍active，未出现外部阻塞。
- calculateCnSp(hit)现按RecoverSP生产者原生float32顺序：recoverSP/10000，再乘(1+generalBonus+attackBonus)，输出未量化的float32生成量；不先做Q16乘法。新增settleCnHitSp读取真正stateBefore.selfEnergy，原生currentSP→float32加生成量→夹0..MAXSP→Q16，返回after-current的实际delta。被准入/锁拒绝的包保持0、不做接收转换。
- cnCombatTimelineAdapter的selfEnergyChange注册及计算输出标numericPrecision='exact'。既有threeValueRuntimeCalculatorInvocation输出/状态proposal和threeValueRuntimeStateSnapshots共享累加器支持此显式策略，保留初始值、每步delta、current/finalState精度；不再固定6位截断CN能量。默认其他适配器仍原6位策略，没有新累加器或并行SP状态。全套相关旧adapter/invocation/projection回归通过。
- 明确数值反例：6700回能、general=.2、attack=.3生成float32=1.0049999952316284，接收后rawQ16=65863；current99时上限100只增加1。生成量.000015在current0时落Q16为0，但current50时原生float32加法得到1/65536增加；提前量化delta会错误抹去该增加。
- 小玉生产三值测试改为初始SP=1/65536，验证before精度、两次有效回能各43909/65536、一次节流0，最终SP=87819/65536，snapshots与baseline.selfEnergyByActor.finalState一致。旧0.669998/1.339996只是六位展示数，不能再当原生精确值。测试首次访问finalState路径写错，改到真实baseline.selfEnergyByActor，未改runtime迁就断言。
- 8文件188项JS测试通过，构建/生产引用审计/git diff --check通过。日志sp-precision-final-tests.log/sp-precision-build.log/sp-precision-imports.log/sp-precision-diff.log。没有Python/生成数据变化，不重复来源全量测试；无临时服务、提交或推送。
- 本轮只确认命中回能生成及接收顺序；宠物/队友共享、其他自动回复与完整技能耗能仍按各自未完成范围保留，不能以此宣布小玉完成。

下一步优先落地碰撞准入生成器与动作frame clock：复用上轮InjectToTargetKeyFrameBehavior证据，将首框对象/形态/接触列表/固定delta、sourceParam和冻结串进现有packet调度。然后扩展普攻各段、强化重击、缘结/印记、技能培养及工作台。不要继续以显式contacts的单组件测试替代完整动作完成。


## 2026-09-16 首框碰撞准入进入命中生成链（最新）

本轮progress；完整小玉目标active，仍缺行为启停、形态/输入、几何接触、冻结时钟与其他动作/培养/工作台，不得计为角色完成。

- 新cnCollisionAdmission.js接当前InjectToTargetKeyFrameBehavior已验证子集：消费按原生顺序过滤后的contacts；每行为实例独立m_entityDamagedRecord/总次数，首次接触record=0并执行；record<interval时加Q16 fixedDelta且本次跳过，否则减interval并执行。maxTotalCount/maxTargetCount仅正数有限，0不限。没有把轨迹采样点数变成hits。
- CN合同可选nativeCollisions:{instances,updates,candidates}。instance绑定build/actor/action/真实behavior对象；update要求唯一ID、连续updateIndex、原生fixedDelta、time/source path及contacts；candidate要求collisionInstanceId、命中包身份/时间/目标和elementBaseDatas compound source匹配。孤立候选、伪造元素源、回退、重复target、溢出、入伤包和绕过准入的直接包拒绝。当前只支持scenario当前单敌人，其他实体列表/目标排序由上游原生filtered list提供。
- 通过的candidate进入同一个cnCombatTimelineAdapter与native-packets调度；拒绝的候选不进入伤害/韧性/SP结算。sourceIdentity保留collisionInstanceId/updateId/behavior source。模拟结果cnCollisionAdmission记录每次原因、累计次数、接触计时Q16、actor/action/time/path供后续可视化；没有新伤害或资源引擎。
- 真实首框999ms间隔在短命中窗口只通过首次接触；synthetic17ms间隔组件测试的记录0→1092→2184→1070，对应第1/4次通过，验证加delta与减interval的原生时序。新实例重新命中、总次数上限、缺包/错源/乱序均验证。完整三值fixture用显式contacts验证候选过滤后仅200伤害、25削韧和43909/65536SP，结果HP9800。
- 注意：当前生产fixture仍是显式contacts，未把每条update与实际行为active帧窗口/几何交集绑定，不能把测试时间当小玉动画事实；instance的新建也由上游输入，不代表原生Start/Reset已自动调度。下一轮必须补这条真实动作链，而非将candidate输入视作已完成自动碰撞。
- 最终5文件156JS测试通过，生产引用审计/git diff --check通过，最终构建见collision-final-build.log；测试collision-final-tests.log。因补充来源与日志后源码变化，最终构建替代早先collision-build.log。无服务、提交推送。其他包无新增运行路径。

下一步：按Start/Update/Reset原生顺序绑定小玉form0首框的active窗口与固定帧时钟、2F冻结；随后接几何与实际输入分支/sourceParam传播。只有完整首段真实动作通过后才扩到其余形态与技能。


## 2026-09-16 首框形态及行为帧窗口绑定（最新）

- 本轮progress：nativeCollisions实例现在必须提供真实occurrence、formIndex和startedAtFrame，校验compound behavior source、formIndices归属、未mute、来源startFrame/frameCount与occurrence.endFrame一致。起始帧必须等于原生配置；update增加frameIndex且不能回退或落在[start,end]之外。首个几何keyframe之前不可有接触。每步日志保留frameIndex/localFrame。
- 原生证据：ISubSkillPlayer.UpdateBehaviors170d630在170d6e5比较当前帧==start才调用Start（170d89a），随后同次Update（170d8e1）；InjectToTargetKeyFrameBehavior.Update16d1a40在16d1aef减startFrame，local<0或local<firstKeyFrame直接返回。BehaviorIsEnd1708f20以end<=current判断；LateUpdateBehavior1709e30在更新阶段之后判断end并End/清isStart（1709fb1/170a0ea..110）。首框结束帧16仍在更新窗口，不能用半开区间漏最后帧。普通碰撞非loop路径；复杂loop跳帧另需绑定。
- native Start只初始化过滤器和攻击者位置/方向，不自行Inject；Update尾部16d2097先GetLockTargets再16d20a1 InjectToTargets。GetLockTargets使用BoxOverlap1a9aed0/SphereOverlap1aa4f10，几何转换仍待接。证据collision-start/update/targets、behavior-update/end/late/active-update、skill-fixed-frame.asm.txt已保存本目录。
- 原有显式contacts生产测试补form0和frame12/13/14，但timeMs仍是测试输入，**尚未实现frame到真实时间自动转换、冻结、完整Start/Reset调度**。新校验拒绝错误form、起始帧13冒充12、更新帧17；允许结束帧16。新实例隔离仍沿既有准入组件。
- 3文件35JS通过，构建、生产引用审计、git diff --check通过，日志window-tests.log/window-build.log/window-imports.log/window-diff.log。最后补firstKeyFrame检查后重新跑相关测试/构建。无临时服务、提交推送。完整小玉仍active。

下一步：补几何接触生成及帧时钟/2F冻结；目前是严格校验原生显式frame，不要写成已经自动生成动作时刻。随后完整多段/强化形态与培养/工作台。


## 2026-09-16 首框恒定箱体几何进入三值链（最新）

本轮progress，完整小玉目标仍active。不是全角色碰撞/真实客户端视觉验收。

- 原生GetLockTargets16cd360箱体分支16cdc17..cdf07：center=当前原生位置+rotation*局部offset；16cdd05常数2，经MyVector3.op_Division58397c0把size变halfExtents；BoxRaycast字段center(+0)、rot(+0xc)、halfExtents(+0x1c)，最后BoxOverlap1a9aed0。Update16d1c81..d57可对offset及size施加同一MyFloat缩放。不能把源size当半尺寸。
- 新cnCollisionGeometry.js严格接恒定keyframe position/size、angle0、Box lockType0且不verticalFollow的子集。geometry.pose显式position/normalized quaternion/scale，经Q16缩放/除2、float32旋转与中心转换，生成箱体；每个目标仅支持一个显式sphere(center,radius)，求局部空间最近点距离并含名义相切边界。不同关键帧轨迹、其他碰撞体/非零角拒绝，不猜。
- nativeCollisions.update现在可用geometry替代contacts，两者互斥。球体查询自动得出接触，通过既有次数/间隔准入再进入native-packets。几何未命中也校验候选来源并消费候选记录，但不写接触计时、不增总命中数。cnCollisionAdmission日志包含box-query与geometry-miss，真实命中包保留来源。
- 生产小玉测试现使用显式角色pose和目标sphere，代替手填命中bool/contacts，最终首框只扣200HP、25韧性并回43909/65536SP。半尺寸1.5/.75/2、位置/90度旋转、缩放、名义相切和界外、先miss再hit、变形keyframe拒绝均测试。测试球体是场景输入，不是已证明当前敌人实际碰撞体；没有宣称PhysX边界实测等价。
- 4文件39JS通过，生产引用审计和git diff --check通过，最终构建见geometry-final-build.log；geometry-tests.log为最终测试。补float32半径溢出保护后重跑相关验证。无临时服务、提交推送。

下一步：将帧→时间、2F冻结、行为Start/End与sourceParam从动作执行传播，当前frameIndex/timeMs/pose仍显式输入。其次扩展移动keyframe/胶囊等真实敌人碰撞源、全部普攻及强化形态/技能/培养和工作台。核心完成判据仍是用户可用的小玉完整排轴，不是此几何子集。


## 2026-09-16 原生停顿曲线及帧推进证据（最新研究进展）

本轮progress：取得会改变下一步实现的原生证据并保存完整首击冻结对象；没有外部阻塞，完整目标active。未改生产代码，未重复运行测试/构建。

- 首击101010001并非可直接按名称实现的“停住2/60秒”：freezeFrameCount2、interpolateFrameCount0，但有timeScaleCurve。原始完整对象保存在first-hit-freeze-source.json。曲线Q16三关键点：time0/value6553/in/out0；time44157/value22898/in/out75238；time65536/value65536/in/out131250，Length65536，warpMode2。freezeSource/Target均true，SourceIgnoreGlobalScale=true而TargetIgnoreGlobalScale=false，效果与来源效果也有冻结标记。
- FreezeObject.UpdateFreezeFrame1b13e00实际在currentFreezeFrameCount(+0x3c)>0时计算1-currentFreezeFrameCount/frameCount(+0x38)（float32），转MyFloat乘曲线Length，调用MyCurve.Evaluate57f7a50，然后转float得到timeScale。getter包装1b00df0读取+0x3c，1b00e90读取+0x38，已保存freeze-counter-getters.asm.txt。所以首段进度0的scale约0.1，不是固定0；不能先写一个跳过2帧的“停顿模拟”以通过测试。
- FreezeObject还有freezeControl列表并在UpdateFreezeFrame中合并缩放；freeze-enter5a36cb0、freeze-update、freeze-end已保存。冻结帧计数何时递减/重触发叠加、ignoreGlobalScale与角色Update时间组合仍需追完，尚未运行接入。
- SubSkillPlayer.UpdateFrame1733800(time,deltaTime)通过time % fixedDelta得到remainder（1425f20），随后(time-remainder)/fixedDelta按最近偶数得到执行步数。time来自xmm1（不是xmm2 deltaTime），frame-clock.asm.txt头部已核对；不得把deltaTime直接套此函数。循环每步调用ProcessFixedUpdateFrame1730e80，在这些步骤中更新角色状态/动画再行为。SubSkillPlayer.Update1734790还把m_currentFrameTime从Q16转float后累加缩放delta并回Q16，保存player-update.asm.txt（当前采样0x130未覆盖整函数，需要延长到1734980边界）。
- MyCurve的Evaluate57f7a50、EvaluateInternal57f7740、FindIndexForSampling57f7e30、HermiteInterpolate57f83c0、HandleSteppedCurve57f8220均已定位。curve-internal.asm.txt/curve-hermite.asm.txt及curve-evaluate.asm.txt已保存；后者采样跨越方法，Evaluate真实边界57f7e30，继续阅读不得混入下一方法。

下一步直接实现并接入当前Q16 MyCurve求值（先还原Hermite运算顺序/warpMode，再做原生曲线fixture验证），继续冻结计数/时钟调用链，最终让真实命中驱动动作时钟。此发现修正了此前“2F冻结”可当常数停顿的潜在误解；不增加executableActionCount。


## 2026-09-16 Q16冻结曲线求值及碰撞后请求（最新）

本轮progress，完整目标active，冻结还没有驱动动作时钟，不能宣布停顿完成。

- 实现cnNativeCurve.js，按MyCurve.EvaluateInternal57f7740的span、t=(time-left)/span、m0=left.outSlope*span、m1=right.inSlope*span及Hermite57f83c0顺序计算：t2=t*t、t3=t2*t，四个基函数后依次Q16乘p0/m0/m1/p1并相加。没有先用浮点三次插值再量化。仅当前warpMode2的区间内有界普通曲线；超区间、其他wrap、重复时点和大值/阶梯sentinel拒绝。
- 冻结采样helper按原生float32(1-remaining/total)再Q16乘Length取样。真实fixture cn-xiaoyu-first-freeze-2160028.json；关键点0/44157/65536保留6553/22898/65536；半程32768的原生定点运算结果12995，由独立Python整数顺序复核。2/1/0剩余帧分别曲线6553/12995/65536。这些是曲线采样点，不是已证明客户端每帧渲染值。
- 碰撞实例可绑定freezeElements（必须为elementBaseDatas中的同asset/localId ConfigTFreezeFrameElementParams、interpolateFrameCount0）；只有通过几何/次数/间隔的接触产生freezeRequests。保存source/actor/target/time/frameCount/curve及双方IgnoreGlobalScale标志，结果cnFreezeRequests可检查。appliedToClock=false明确尚未接实际冻结控制器，没有通过修改碰撞时间假装实现停顿。
- Evaluate57f7a50读取Length边界使用1631440=setge；warpMode2在time>=Length返回末值。已核实当前范围内端点处理。Hermite源码证据curve-internal/hermite.asm.txt为本轮算法依据，保持source Q16单位。
- 4文件38JS测试、构建/引用审计/git diff --check通过，日志curve-tests.log/curve-build.log/curve-imports.log/curve-diff.log。无临时服务或提交推送。

下一步必须把FreezeObject.Start/OnUpdate剩余帧扣减、冻结缩放合并与SubSkillPlayer原生时钟接通，使freezeRequests实际影响后续行为时刻。不要仅追加请求元数据当完整停顿完成。随后完成其他形态/动作/培养与工作台。


## 2026-09-16 冻结计数与帧余量调用链确认（最新研究进展）

本轮progress：取得冻结重触发和实际计时入口证据，修正此前对UpdateFrame入参的误解；未改生产代码，因此未重复测试/构建。目标active，无外部阻塞。

- FreezeObject.Start(FreezeData)1b12fe0在1b13085..90比较incoming frameCount和currentFreezeFrameCount；incoming<remaining直接return，**相等允许重新设置**。随后写曲线/总帧/remaining/ignoreGlobalScale，设置m_isFreezeFrame，并立即调用UpdateFreezeFrame1b13e00。来源freeze-start.asm.txt。
- OnUpdate1b125f0在1b1272e先remaining--，随后处理冷却/控制列表并在1b12a56调用UpdateFreezeFrame；因此每个有效更新步先减计数再采曲线。FreezeObject.Update1b14330开始时remaining<=0且freeze标志还在，会清曲线和标记，恢复冻结标记；需要区分剩余0与下一次Update清理。不是按源效果time字段到期。
- FreezeObject.Update选择delta：可根据ignoreGlobalTimeScale或实体相关条件使用静态delta(+0x20)，否则选择另一静态delta(+0x24)；调用BattleUtility helper1ca8c60(ref remainder,out stepCount)并执行OnUpdate stepCount次。delta字段具体时间命名仍需确认，不凭offset命名scaled/unscaled。
- helper1ca8c60：float32(delta+remainder)，fmod fixedDelta保存余数，float32((sum-remainder)/fixedDelta)转double后最近偶数取整数；若steps>BattleTime.maxFixedUpdateFrame(1c22720)，只steps--一次并往remainder加一次fixedDelta（不是直接clamp到上限）。证据freeze-step-clock.asm.txt，后续不得简化为floor(delta*60)。
- **修正前轮时钟理解**：SubSkillPlayer.Update1734790在173480a读的是m_remainder(+0xd8)，并非旧m_currentFrameTime。随后float32(actor.getter57f1f90*deltaTime + remainder)转Q16存m_currentFrameTime(+0x98)，再转float作为UpdateFrame(time,deltaTime)的time；第二参数是float32 getter57f1f90*deltaTime。UpdateFrame1733800用time%fixedDelta保存新的m_remainder再算步数。这样是每次更新的预算+余量，不是累计总战斗时间。完整player-update.asm.txt现采样至1734930边界，补齐上轮截断尾部。
- ProcessFixedUpdateFrame1730e80一开始m_curFrame++，同步SkillProperty后更新active行为/状态/动画等。这不意味着Update回调每次必进一帧，真正次数由上述预算与冻结缩放决定。仍需确认Start初始帧及入参57f1f90的时间缩放组成、冻结管理器与动作更新的全局执行顺序再落完整生成器。
- 证据新增freeze-start/count-update/tick/step-clock、frame-environment/frame-status及完整player-update；已有curve求值和freezeRequests保持appliedToClock=false。本轮没有把调查结果包装成已接通时钟。

下一步编码直接使用上述已确认余量算法与冻结计数，补最后的全局时钟/更新顺序来源。不能再次从“2帧=2/60秒”或总time×60开新实现；最终要让通过的真实碰撞请求修改后续动作时刻并在生产轴验证。


## 2026-09-16 原生帧预算进入碰撞准入（最新）

本轮progress；完整小玉目标active。

- cnNativeCurve.js新增advanceCnNativeFrameBudget：action模式float32(delta*entityScale+remainder)→Q16→float32，再fmod固定步长，差值/步长按最近偶数得steps；freeze模式按原生delta+余量计算，超过maxFixedUpdateFrame只减一次steps并加一次步长到余量。不同模式不混淆量化步骤。关键反例fixedDelta1/60第一预算Q16=1092时steps0，第二次Q16=2184时steps1；不能用round(delta*60)得到两个1。
- nativeCollisions实例可提供actionClock:{frameIndex:原生start-1,remainderSeconds}，update用nativeClock:{deltaSeconds,entityScale}替代手填frameIndex，固定步长仍显式fixedDeltaSeconds。推进0帧记录no-action-frame，所有候选消费但不算碰撞/计时；推进1帧走原几何/次数/三值。当前大于1步拒绝，缺每个中间步姿态/来源顺序，不能跳过行为起始帧。手工frameIndex和计算模式互斥。
- 单元联调帧11→12→13→13（后两次scale=.1）验证余量与缩放影响后续碰撞；只有首次真正进入窗口的hit1执行，0步不会重复命中。冻结补帧反例delta1/step.25/max2结果steps3/remainder.25，明确不是clamp到2。
- 此模式仍依赖显式entityScale，没有把freezeRequests自动赋给该值；FreezeObject剩余计数/全局phase顺序和scale getter未接全。请求仍appliedToClock=false，不能说完整冻结已生效。actionClock从首框前一帧初始化是组件合同，不是全技能从Start自动推进。
- 4文件41JS通过，构建/引用审计/git diff --check通过，日志frame-budget-tests/build/imports/diff.log。无临时服务、提交推送。

下一步：核对57f1f90与FreezeObject.UpdateFreezeFrameByScale之间的实体时间缩放读写，明确FreezeManager/SkillPlayer更新先后，接请求→计数→scale→当前帧预算反馈。然后移除首框手工起点，扩到全动作/培养/工作台；完整目标尚未实现。


## 2026-09-16 命中冻结反馈到实际动作预算（最新）

本轮progress，完整小玉目标active。

- 追通读写：FreezeObject.UpdateFreezeFrameByScale1b13ce0调用BaseData setter57c3bc0写+0x204自身时间缩放；动作getter57f1f90→BaseData.get_timeScale57c6c20，调用57c6b00读取自身scale（isIgnoreSelfTimeScale+0x21c时返回1），若实体不是全局缩放忽略对象，再乘TimeManager.getter1c23630按阵营/种类解析的因子。当前因子由合同显式提供，不猜类别规则。证据entity-timescale/entity-scale-read/entity-local-scale/entity-freeze-scale-write/freeze-apply-scale.asm.txt。
- TimeManager static +0x20/+0x24字段已核对为globalDeltaTime/localDeltaTime。FreezeObject的ignoreGlobalScale或实体ignoreGlobalScale为真时用globalDelta，否则用localDelta；这只选择冻结计数时钟，不能与动作读global因子的忽略标志混为一谈。
- 新cnFreezeClock.js维护每实体命中冻结状态：短于remaining拒绝；相等/更长重置帧数/曲线并立即采进度0；tick沿原生余量helper扣步数再采曲线；remaining到0时scale恢复1，下一个tick才标complete。complete后重建必须先显式freeze-release，不猜原生对象池销毁顺序。支持当前无其他FreezeControl效果的明确场景，controlEffects必须none。
- nativeCollisions可声明freezeClock:{controlEffects:'none'}；updates包含全局原生有序freeze-tick/freeze-release，与动作update按time/sourcePath交错，不猜同帧phase。动作nativeClock此时用globalScale/ignoreEntityGlobalScale/ignoreSelfTimeScale，禁止手工entityScale。通过接触自动把实际freezeElements施加到actor/enemy计数器；后续动作预算读取冻结scale，freezeRequests.appliedToClock=true（只有启用反馈模式时）。目标冻结状态也独立维护，但敌人动作自动生成仍未实现。
- source忽略globalScale/target不忽略的计数选择、短冻结拒绝/相等重置、0到complete及release、ignoreSelf/ignoreGlobal因子均测试。碰撞联调帧12→12→13→14，第二次因冻结没有新逻辑帧。生产simulateScenario使用显式phase记录得到12→12→13，冻结请求实际反馈，最终首框只结算200HP/25韧性及正确SP。
- 6文件150JS、构建/生产引用审计/git diff --check通过，日志freeze-feedback-final-tests/build/imports/diff.log。无临时服务、提交推送。
- **剩余边界**：更新phase/两个delta/全局因子仍显式提供；从技能开始0帧到首框的完整动作生成、多个固定步的中间姿态、复杂FreezeControl、真实目标碰撞体、其他形态与技能/培养/工作台尚未完成。不能把反馈链通了当角色全部可用。

下一步转完整动作生成入口：让小玉来源包提供当前form的全部行为及技能等级参数，从动作起点自动创建碰撞实例/更新/候选/恢复sourceParam。先收口普通A1完整轴，再复用到普攻串、缘结强化和技能；不再重复证明已通过的首框组件。


## 2026-09-16 完整普攻入口复核与伤害语义字段补齐（最新）

本轮progress：扩展解码并补齐执行器所需源字段，完整目标active。发现新字段缺口后先修真实输入，不用默认值完成动作。

- 复核10101001/form0：除12..16首框，还有EventBridge(0..65、20..65指向10101002、64..265移动打断)、SpecialState(0..999/intParam29)、TranslateV2(11..19位移追击)、BoardCast(3..4宠物响应)。presentation轨道之外这些战斗行为不可在完整动作入口静默忽略；控制form0 frameCount215，不代表所有行为最后帧相等。
- 首击Damage字段snapshot/ignoreDamageEvent/minimunHpValue/affectedEntityTypeData之前未解，原因是原始schema只认ECX直读或int版EBX包装，缺bool/float/long的typed tail-call分支。当前GameAssembly验证reader：6a6ac30=Read<bool/byte>，6a6d440=Read<float>，6a6c9a0=Read<long/ulong>；snapshot getter34016d0载EBX指针，显式offset0x119，尾跳6a6ac30。minimunHpValue offset0x10c尾跳float reader。没有靠字段邻接猜偏移。
- native_vector_schema.py增加primitive_getter_binding，严格检查单一EBX pointer load、ECX copy、前一条EDX常数及类型对应reader尾跳；遇RET/int3停，认到匹配尾跳即止，不扫相邻getter。client-vector-schema.py现支持typed primitive，v7→v8新增105映射，保留旧schema。
- 重新导出小玉：补2336处字段（相对旧对象包，包含v7向量和v8原始类型字段）；fieldSupplement记录schema/addedFields，不再误称全部为vector。每级damageBindings增加sourceFields（伤害/元素类型、回能/间隔/削韧、snapshot/事件/HP底线等）及unresolvedSourceFields，后续可自动生成数值输入，未将runtimeReady设true。
- 首击101010000新确认snapshot=false、ignoreDamageEvent=false、minimunHpValue=0、affectedEntityTypeData=-1、useOneBreak=false；当前剩字段主要别名enum/VString和customVector3s，不能将不存在的inheritSnapshot字段默认为false。之前数值组件假设未发现冲突，但不因此证明完整动作。
- 解析测试4+7=11项通过；实际全小玉导出通过且既有字段冲突检查未报错，git diff --check通过。primitive-export.log/primitive-diff.log已保存。只改离线工具/数据，无前端改动，不重复构建；无服务/提交推送。

下一步回到完整动作生成：用v8源字段自动绑定首框三值/冻结来源与等级，接动作0帧开始的行为调度；同时解析EventBridge/Translate/SpecialState/宠物广播的执行语义或明确场景条件，不能跳过这些行为把A1标为完整。其它小玉形态/技能/培养/工作台仍属目标范围。


## 2026-09-16 普攻动作属性开始/结束链（最新）

本轮progress，完整小玉目标active。

- 核实SpecialStateBehavior.ChangeProperty：battlePropertyType113为InterruptionLevel，intParam29。Initialize16f5881/58a3分别读取当前属性ID与intParam；Start16f73c9先TryGetValueNoRef594c360并检查isReadOnly(+0x81/16e6480)，boolParam=false时读取动态extra后加MyFloat(intParam)，SetDynamicExtraChangeValue5952000写入；End16f52de走同样存在/可写检查并减回。boolParam=true是AddBattlePropertyForceValue5943b50强制覆盖，不能当普通加法。本轮只接false分支。
- 新cnActionProperties.js将显式真实Start/End窗口编译为同一个effectRuntimeTimeline的apply/remove命令，target=当前actor、dynamicExtra，不另造属性状态。每个窗口独立effectId，因此重叠行为结束只减自己的贡献；实际End可以早于源999帧以表达技能中断，不把源长度当实际寿命。
- CN合同actionPropertyWindows绑定id/build/actor/action/behavior/startMs/endMs及源序，还需propertyState:{exists,readOnly,stableThroughEnd:true}。属性缺失或只读则跳过；未知状态/force override拒绝。施放被actionExecutionPlan拒绝时不应用状态。
- 真实fixture cn-xiaoyu-action-property-2160028.json，验证动态113+29、同帧End前可见/后不可见、另一个贡献保留、readOnly/unknown/force分支及失败动作。最初命令用cn-runtime-generated不在计算时间轴认可来源列表，测试发现calculatorOnly不可见；改成已有verified-battle-effect-generated类别，而非放宽效果时间轴过滤。
- 4文件138JS通过，最终构建/生产引用审计/git diff --check通过，日志action-property-tests.log/action-property-final-build.log/action-property-imports.log/action-property-diff.log。实际End/属性可写状态仍由上游绑定，不称完整自动状态调度。无服务、提交推送。

下一步继续A1全行为：TranslateV2追击/输入EventBridge/宠物BoardCast，并将已支持的伤害、冻结、属性窗口统一由动作起点生成。不能把这一窗口组件当全部普攻或全角色可用；其它形态、技能、培养、工作台仍需完成。


## 2026-09-16 小玉普攻连续输入桥接绑定（最新）

本轮progress，完整小玉目标active。

- 新cnActionBridges.js消费真实ConfigEventBridgeBehaviorData/occurrence/form，严格限当前continuous bridge0、type0/1、非baseOnInput/inputToIndex；复用已有actionInputSemantics中的实例、预输入begin/finish和End/Reset函数，没有第二套缓存算法。
- A1→A2真实源fixture cn-xiaoyu-combo-bridge-2160028.json：form0、20..65帧、frameIndex0、targetSkillId10101002/index0。Start当前帧来自startFrame（native cn-bridge-start.asm.txt 16b05d9），continuous桥将consumeAttackPreInputOnUpdate设true；OnEvent16aeace先匹配事件type，type0设置ready并仅currentFrame>threshold才当场执行。不能把UI type1名称当作另一套无条件规则。
- CN合同actionBridges绑定Start实际timeMs与显式initialReady，events区分update-begin/input/update-end/end/reset，校验全程源序、当前观测frame及source窗口。预输入未收口拒绝；同一frame65输入在End前可发请求，在End后忽略，避免套通用半开静态窗口。时间为调用方原生记录，测试400ms不代表客户端固有A2时刻。
- 可绑定successorActionId/successorSkillId，要求唯一请求且目标技能/角色/后继起始时刻完全对应；失败前驱不能授权后继桥接。结果cnActionBridges输出requests/journal用于接续；尚未自动扩展A2动作或自动截断所有前驱行为，实际行动计划生成仍待收口。
- 4文件50JS通过，构建/生产引用审计/git diff --check通过；bridge-final-tests.log/bridge-build.log/bridge-imports.log/bridge-diff.log。没有临时服务、提交推送。

下一步继续TranslateV2追击和宠物响应广播，再统一由动作起点/输入流生成行为窗口、碰撞/冻结/属性/后继动作；不能只保留后继校验就宣称完整连段。普通A1之外其它形态技能培养工作台仍在范围。


## 2026-09-16 普攻追击间距与单位来源绑定（最新）

本轮progress：核实追击关键语义并补入真实unit/collider依赖，完整目标active，尚未实现完整移动/碰撞响应。

- A1 TranslateBehaviorV2源已保存a1-translate-source.json：11..19帧，type1 FollowTarget，targetType0 SkillLockTarget，targetAxis0 TargetToOwn，maxDistance5、spacing.5、ground=true、awayFrom=true、customSpace=true、addSpacingToCustomSpace=false、ignoreEntityCollision=false、accumulatedVelocity=true。不能仅凭“追击”名称或maxDistance把角色每次向前移5米。
- CalculateSpace1716a50：customSpace为false才直接返回配置spacing；为true时优先读目标有效TDUnit.beHitSpace（getter380c4a0）。无有效alive/单位配置时默认float .5，原二进制常量地址已读取确认。addSpacingToCustomSpace=true才额外加配置spacing。小玉true/false组合使追击间距取目标beHitSpace而不是固定.5，也不是把球形碰撞体radius当间距。
- 新bind_hero_unit沿hero.unitId→unit.id→unit.colliderId→unit_collider.id严格联接，拒绝缺失/重复。当前小玉hero101010→unit104018→collider32；自身unit.beHitSpace=1.5。**这个1.5描述小玉作为被追击目标时的来源，不是她追击所有敌人的固定间距**。intake.unitBinding保存完整单位、原始colliderList与当前同包来源；碰撞体字段布局未解释，colliderRuntimeReady=false。
- 代码scripts/client-hero-bundle.py现在检查unit/unit_collider当前2160028/native-table-data来源并自动收集，没有沿用旧区域单位表。8项Python测试及实际全小玉导出通过，已有字段保持。没有前端代码变化，未重复构建；无服务、提交推送。
- Translate.Start对FixedDistance/FollowTarget/AnimationRootMotion共用一段初始化：estimateDuration=(end-start)*fixedDelta转Q16，lastFrame=-1；FollowTarget通过GetTranslateTargetPosition17197f0求目标。SimulateCurveTranslate171c7e0按(frame-start)*fixedDelta转Q16除estimateDuration，采height/distance曲线后位移。已保存translate-space/start/target/curve.asm.txt。target采样文件跨到171a770 Initialize，阅读需按方法边界截止，不能混读。
- 尚待完整追完GetTranslateTargetPosition的awayFrom/maxDistance/方向分支及实际CharacterMovement裁剪/累计速度。必须明确地形与目标碰撞参与，不能用无障碍Lerp替代真实源语义后宣布动作完成。

下一步：沿17197f0目标点与171f860 UpdateFixedDistanceAndFollowTarget继续实现当前FollowTarget子集，读取实际目标unit.beHitSpace；再接宠物广播和完整0帧动作程序。完整小玉其它形态技能培养工作台仍未收口。


## 2026-09-16 用户明确验收范围与父子技能等级绑定（最新优先级）

**用户回复选择“优先静止单目标、默认命中的常规排轴模式”。** 全动作/培养/资源/界面保留，Unity级移动/地形/碰撞还原改为后续高级层，不再阻挡首版。完整验收见ACCEPTANCE.md。此前把完整物理纳入首版的助手推断已被本次明确选择替代；暂停继续细挖Translate/Collider，集中动作程序与资源闭环。目标仍“完成小玉”，没有缩成仅首击。

- 独立工作发现普攻2/3等skill.parentSkill=10101001。原来源包只按子技能skill_level的一条lv1收集会遗漏其高等级element覆盖。GetSkillLevel1b1ab20原生先GetSkill(child)，不存在才读取parentSkill后GetSkill(parent)，再无则返回1；不是无条件继承父级、也不是递归爬所有祖先。证据skill-level-owner/skill-parent-lookup/parent-override-lookup.asm.txt。
- bind_effective_damage_levels给来源技能增加levelResolution和effectiveDamageLevels候选，不伪造skill_level记录。覆盖仍按**子skillId+有效等级+元素ID**读取。A2 101010084的lv12是child10101002的覆盖行8652/A4200，不是拿parent的参数覆盖同ID。不同源compound identity保持。
- cnSkillLevels.js + adapter可由packet.damage.useNativeSkillLevel和contract.nativeSkillBindings(catalog,ownedByActor)自动选参数。要求complete owned-skill map（缺子ID才表示确实不持有），角色ownerKey匹配；先子等级、再直接父等级、最后1。禁止手填formulaParameters/skillLevel混用；输出记录levelSourceSkillId/overrideRowIds，不修改调用方包。当前只自动绑倍率，不代表所有行为已自动生成。
- 3文件31JS、9Python通过（parent-tests.log/parent-python.log），构建/引用审计/git diff --check见parent-build/imports/diff.log。无临时服务或提交推送。源码导出仍84原生等级行，同时增加继承等级候选；不能把候选计为全动作就绪。

下一步：按用户已选常规排轴政策构建小玉动作程序，优先串普通普攻全段与重击/缘结资源，再接其余技能和工作台。请先读ACCEPTANCE.md，避免回到物理细节无限扩张。


## 2026-09-16 普攻/技能子弹来源闭包恢复（常规命中模式）

本轮progress。遵循用户已选静止单目标默认命中；仅追伤害/次数/时间所必需的子弹逻辑，不恢复轨迹几何。完整目标active。

- 复核小玉控制：A3 10101003/form0在18帧创建bullet101010003，原source-contracts只遍历元素引用，数字bulletId未扩展，因此damageLeaves为0；这不是普攻3无伤害。ConfigBulletConfig实际位于当前AzurConfig目录的BulletList/ast_bullet_101010003.asset。
- 新scripts/client-hero-bullets.py自动从全部CreateBulletBehavior源收集bulletId/linkBulletId，解析当前bullet配置并追子弹引用，按原生condition/action分支保存numeric元素引用。恢复10个发射种子、14个子弹、25个元素闭包（20直接元素+5引用子元素），缺子弹0、数值元素引用歧义0。bullet-graph.json与bullet-export.log为结果。所有分支仍runtimeReady=false，引用可达不等于全部执行。
- A3命中分支condition12=MoveToTargetEntityType/action0=InjectTargetElement，元素101010091/101010132；另有LifeTime条件改运动，以及LifeTime/射线条件移除。不能默认“一个子弹只打一次”或把所有条件动作无条件执行。图中还有共享反射弹等被动引用，后续须按所选动作/条件筛选。
- 解码发现uint reader并非int reader别名：真实getter33f6120载offset0x1d1，尾跳6a6d760=AzurConfigReadHelper.Read<uint>。扩展native_fields:uint和typed getter解析；schema v8→v9新增2映射，bulletId可与资源路径精确核验，碰撞实体类型位掩码也补出。首次误用了int reader候选，导出因numeric identity未解而拒绝，随后按本机dump/binary改用正确uint reader成功；未填默认ID绕过校验。
- export为所有注入元素保留全部同ID来源，只有唯一才标unique；再按assetPath+localId展开实际元素引用，使用v9补基本字段。未覆盖原hero source-contract，旧damageLeaves统计保持来源定义，bullet图是新增输入。
- 11项native解析测试通过，完整子弹导出通过，git diff --check通过；bullet-reader-tests.log/bullet-diff.log。仅离线工具变化，无前端改动，不重复构建；无服务/提交推送。

下一步把bullet-graph与现有形态/等级绑定合成常规排轴动作程序，生成A1..A5和重击/技能的命中事件与状态转移。必须处理逻辑条件、repeatCount/repeatTime和延迟，避免“默认命中”变成漏段或无条件重复伤害；继续缘结/风印记资源及工作台。


## 2026-09-16 子弹伤害并入小玉等级绑定（最新）

本轮progress；按静止单目标默认命中首版范围推进，完整目标active。

- attach_projectile_damage按控制rootOccurrence来源匹配bullet seeds，跟踪referencedBulletIds（处理循环），只把唯一numeric元素源的真实ConfigTDamageElementParams并入damageLeaves。每条保留projectileOrigins里的子弹/分支/动作序、完整条件、条件组合、延迟和maxCount；不将引用可达当自动触发，不将所有子弹当普攻常驻。
- client-hero-bundle新增--bullet-graph参数，并把这些元素加入对象包和现有父子等级参数绑定/源字段增强。当前可达伤害源31→42，A3由0补到101010091。A3子skill10101003的A参数lv1..12为800/880/.../1680；保持child覆盖ID和parent等级选择，不借普攻总描述分摊倍率。fixture cn-xiaoyu-projectile-level-2160028.json已记录完整来源与条件。
- 修正uint reader的旧包装别名：ConfigBulletConditionObject.collisionEntityType原schema reader33f06b0，反汇编尾跳6a6d760，现允许两种已验证入口。A3碰撞实体掩码已解为15。前轮只有bulletId直接reader补出、条件mask仍未解，不能沿用前轮“uint全部补齐”的概述。重导bullet图和intake成功。
- 数值绑定测试覆盖A3全部父等级、保持原生子等级表记录不变；Python覆盖子弹循环、条件保留、错owner/build拒绝。10Python与2文件16JS通过；补完整mask后再跑等级绑定3项通过。日志projectile-binding-python/tests.log和projectile-level-final-tests.log；git diff --check通过。无前端生产代码变化，不重复构建。
- 次数调查新证据bullet-count-admission.asm.txt：CanCollisionEntity58f0aa0在collisionEntityMaxCount<=0时不限制，正数才比较目标已有计数<max。A3源repeatCount0不能直接认定只打一次。A3 bullet逻辑在LifeTime356条件改运动，LifeTime2000或射线条件移除，80ms重复间隔仍须接逻辑调度；当前并未把每80ms到2000ms全部当命中。

标准重建命令追加 --schema work/cb3-cn-0306/object-schema-v9.json --bullet-graph work/cb3-cn-0306/xiaoyu-101010/bullet-graph.json。
下一步将当前源绑定降低为默认命中模式的动作事件程序，先普通全段/重击的事件次数与缘结资源，再其余技能/UI。来源包executableActionCount仍0，不把本轮参数绑定称为完整A3或全角色。

## 2026-09-16 默认命中动作程序输入整理

用户验收仍为静止单目标、默认命中；全动作/培养/资源/UI保留，精细地形碰撞不阻挡首版。

- 新增 scripts/client/hero_action_program.py，client-hero-bundle.py 自动生成 action-programs.json。按实际 formIndices 分组、排除 muted track，按 authored startFrame 与原 occurrence ordinal 排序；保留全部行为、字段及未解析字段，不能把未知行为默默跳过。
- 统一 KeyFrame 的 elementBaseDatas/toOwnElementBaseDatas、V2 的 elementIdDatas/toOwnElementDatas、Own 的 elementDataList。每项保留 assetPath+localId 的复合来源、顺序和重复引用；数值引用另外保留，缺对象明确 unresolved，缺字段或窗口不一致拒绝。
- 实际导出34组control/form、854条行为、95个目标注入窗口，注入对象缺失0。普通A2 form0窗口起点12/23/28/33；重击form0起点43/48/53/58/63，五段均带101010189/101010212自身注入，未当成无资源伤害。
- 101010115确认为ConfigTBuffElementParams，combineNumber100、time-1；189与212都指向115，212的condition function120001、参数L1。不能把212直接认定风印记增加；具体条件与层数执行尚待接通。
- 14项Python测试通过，全量真实小玉重建通过，实际输出断言验证上述帧/资源引用，git diff --check通过（既有换行提示）。本轮仅离线编译器，不重复前端构建。
- 这是供执行器使用的来源程序，runtimeReady=false/executableActionCount0仍准确。没有猜测注入窗口的重复次数、子弹命中次数、帧时钟或资源变化；也没有完成生产UI。下一步实现注入/资源/条件操作并接共享时间轴，再完成实际工作台验收。

## 2026-09-16 缘结层数注入接共享 Buff 时间轴

上一轮为 progress（新增真实动作 IR）；本轮继续实现运行组件，完整目标仍 active。

- 新 cnLayerInjections.js 由 cnCombatTimelineAdapter 调用，contract.layerInjections 接实际 LayerControl 源、目标 Buff、原生公式、grade 与随机样本。命令进入原有 effectRuntimeTimeline，simulateScenario 输出 cnLayerInjections 日志；没有第二套模拟器。
- 当前支持 Layers 注入、正整数层数、永久 Overlying counter。重击101010189的function1=1/function2=5得基础5层；101010212的120001读取自身HERO_GRADE(-19)，与参数L=1比较，amount=3；目标都是101010115，上限100。不存在完整动作自动生成的声称。
- 本机证据 layer-before/execute.asm.txt：BeforeExecute 用 function1*10000 与 RandomRange(0,10000) 比较，sample>threshold才失败。不能把概率0直接布尔拒绝，sample0时会通过；测试明确覆盖。layer-random/range.asm.txt确认范围上界排除；当前必须显式提供样本，未来动作执行器负责按场景随机策略生成，不能要求最终用户填JSON。
- buff-combine.asm.txt显示旧层数+新层数→HandleSetLayer；layer-set.asm.txt的combineNumber先Max(1)，再Min(newLayers)，证据58008a0/5800900。永久计数当前共享timeline按场景末尾+1有效；离场/清理和满层形态切换尚未实现。
- fixture cn-xiaoyu-layer-injections-2160028.json保留三个原生对象及公式1/5/120001。13项初测后补随机边界，最终3文件27项测试通过，日志layer-tests.log。生产引用审计通过，无孤立模块。生产构建见layer-build.log。
- 以sample5000验收五段0弦累计25、1/6弦累计40，超过100封顶、同帧前后可见性与失败动作跳过均通过。是显式事件下的资源组件验收，不代表全重击/全角色完成；intake.executableActionCount仍0。下一步由action-programs自动产生注入事件、处理资源消耗和满层形态，再接生产工作台。

## 2026-09-16 动作程序自动绑定缘结注入

上一轮progress，本轮继续将已有层数组件连接来源动作IR。
- cnLayerInjections新增bindCnActionLayerInjections，按controlId/formIndex/ordinal与实际帧定位注入指令，校验角色owner与动作归属；从ownElements复合引用找真实LayerControl及目标Buff，自动生成参数/公式/层数事件。适配器通过contract.actionLayerBindings使用，原显式layerInjections仍可独立使用。
- 由内部执行器提供ownInjectionAdmitted回执（不能拿目标伤害包数量当自身注入次数），被拒绝的不注入。来源缺失/错形态/错帧/错角色拒绝；未由层数处理器执行的其他ownElements保留unhandledActionEffects，模拟结果cnUnhandledActionEffects可查，不能静默认定已完成。
- 真实重击form0五个窗口fixture自动生成10条层数事件，sample5000/grade1在共享timeline累计40；510009未处理项准确保留1条。2文件24测试通过，action-layer-tests.log；引用审计通过，构建见action-layer-build.log。未提交推送。
- 仍不是完整动作自动执行：回执与时钟尚由内部调用提供，未自动执行全部opcode/输入链/资源消耗/工作台，intake.executableActionCount仍0。此接口供后续执行器使用，最终用户不应填写回执或JSON。
- 满层路径补充来源：101010118是Trigger，triggerType1/triggerParam1=10、条件formula1007，参数J=101010115/K=99，效果先注入101010114再effectType1（param1=10101010,param3=2）。101010116切重击subSkillIndex2；101010117 Immune引用115和113。尚未核对触发器timer/type与免疫清理语义，不能直接把这些拼成满层自动切换。

下一步继续默认命中执行器回执生成与输入/时钟，再接1007层数查询和满层状态转换；继续以ACCEPTANCE.md全小玉验收。

## 2026-09-16 满缘结公式读取共享实时状态

上一轮progress；本轮仍围绕完整小玉的资源/形态链推进。
- evaluateCnCounterCondition复用原生公式VM与共享effectRuntimeTimeline；typeInt=-1/self target1/customInt=-9从参数J解析元素ID，再以唯一复合来源读取cn-native-counter层数。源缺失/歧义拒绝，未持有已知源返回0；同帧严格sourceSequencePath可见。
- cnCombatTimelineAdapter暴露evaluateCounterCondition供后续事件执行器调用，校验演员与时间/源序位置。不另建计数状态。真实公式1007与Trigger101010118保存在cn-xiaoyu-full-counter-condition-2160028.json。
- 当前1007语义为layers(参数J=101010115)>K(99) ? G(10000) : 0；不是返回布尔1，也不能只检查层数非零。真实层数注入链测试显示同帧第20次+5之前95返回0、之后100返回10000。
- 3文件30测试通过（counter-condition-tests.log），生产引用审计通过，构建日志counter-condition-build.log。本轮没有全动作/UI完成声明。
- 新核对的关键枚举：EElementTriggerType.TriggerEvent=1，EElementTriggerEventType.AfterGetElement=10；101010118是获得元素后事件监听，不是周期定时器！其triggerParam2=5000语义仍须核对。ETriggerEffectType1=CastSkill。下一步应沿AfterGetElement分发和param2过滤核对再执行注入114/释放10101010索引2，不要按timer猜调度。

尚余自动动作时钟/注入回执、全部opcode/技能分支、资源消费/形态变化、培养动态效果与实际工作台验收；完整目标active。

## 2026-09-16 满缘结事件触发请求

上一轮progress；本轮核对事件分发并实现请求阶段，完整角色目标未完成。
- 当前native EventTriggerHandler.HandleTriggerEvent160f7b0在TriggerType非0时比较TriggerParam1与事件type，未读取TriggerParam2；因此101010118的5000不能当5秒延迟或元素ID过滤。证据trigger-event-handler.asm.txt。CanTriggerCondition1624b40先检查计数，再Q16(now-LastTriggerTime)<Interval拒绝，之后公式条件；证据trigger-can-condition.asm.txt。
- cnLayerInjections新增createCnCounterTrigger，适配器createCounterTrigger将条件连接共享实时counter。当前明确支持AfterGetElement10、无限frequency/counter(-1)、intervalTimes1、单个formula条件、自身InjectElement/CastSkill请求；其它结构拒绝。
- 监听生效/失效位置与初始lastTriggerTime仍需由执行器提供，不擅自解释duration100的单位或创建时间。接口检查事件类型/actor/lifecycle、Q16冷却、公式；成功后更新时间并按triggerEffectList原顺序返回源payload。101010118请求是注入114后cast10101010(param3=2)，尚未解释所有CastSkill字段和执行合法性。
- 真实counter积累到100时触发请求，2.499s仍冷却、2.5s通过，过期/错事件不触发，倒退时钟拒绝；2文件26项通过（counter-trigger-tests.log）。测试的监听时间窗是显式组件输入，不是客户端duration解析验收。生产引用审计通过，构建counter-trigger-build.log。
- 当前仍是请求阶段，未实际移除缘结/注入免疫或执行派生重击。不可把createCounterTrigger称为自动完整重击。下一步接AfterGetElement真实产生位置、监听生命周期、InjectElement114语义和CastSkill执行器；继续动作时钟、培养与工作台全验收。

## 2026-09-16 满层释放请求绑定真实爆发重击程序

上一轮progress；本轮继续打通请求至动作程序选择，未缩减全小玉目标。
- 本机SkillCasterExecutor.Execute1615c60在bParam3=false直接param1→GetSkill；bParam3=true才执行单位ID*100+param1。ExecuteSkill1615380读取param3并写入OnSkillStartTransmitArgs.subSkillIndex(+1c)，证据trigger-cast-lookup/skill.asm.txt。considerInterrupt=true有当前槽位过滤，暂不推断。
- resolveCnTriggeredProgram由CN适配器暴露：校验来源owner、自身CastSkill、已持有技能→control映射及实际form，克隆返回程序，保留触发时间/源序。当前明确支持无强制方向、无中断槽位过滤及直接skillId路径，其余拒绝。
- 真实10101010/form2完整29行为保存cn-xiaoyu-burst-heavy-program-2160028.json。五个目标注入窗口起点20/31/36/41/46，目标damage109/111；不是普通form0的43/48/53/58/63。自动选择不再需要手填另一套重击模板。
- 测试从实际100层→Trigger101010118→CastSkill请求→form2选择；校验缺持有技能/缺形态拒绝、克隆不修改来源。2文件26通过，trigger-program-tests.log；引用审计通过，构建trigger-program-build.log。
- 返回executionPending=true准确表达尚未启动/结算程序。尚需执行器处理之前InjectElement114、时钟、动作占用、初始化和全opcode；不能把绑定成功视为爆发重击已实装。完整workbench/培养/其它动作仍未验收，intake可执行数仍0。

下一步集中程序执行器，将生成的形态程序实际放入动作队列；继续Immunity114/117与缘结清理原生语义，切勿手工把满层设0替代源码。

## 2026-09-16 动作程序生命周期调度

上一轮progress；本轮增加真正可推进的程序游标，但未代替伤害/状态opcode执行。
- cnActionProgramLifecycle.js 接已选form程序和显式selectedOrdinals，分beginFrame(Start/Update)与endFrame(LateUpdate End)输出源操作；end帧包含Update，后再End。必须从0连续推进，不能跳过中间帧或漏LateUpdate。interrupt输出全部活跃End一次，后续窗口不再启动。
- 不把所有未mute轨道自动当已通过条件；selectedOrdinals必须由后续轨道条件执行器提供。游标不自行假设60fps、冻结、目标碰撞或完整命中，也不计算伤害。当前clock仍外部输入，停止于已选程序的生命周期层。
- CN适配器新增startTriggeredProgram，将真实满层CastSkill解析到form2后创建生命周期。原selection.executionPending保持true，表示操作还未由行为处理器执行；没有对全动作可用作错误标记。
- 测试实际29行为源，五个窗口Start20/31/36/41/46、End21/32/37/42/47，并验证end前Update、打断清理、错误选择和不完整帧阶段拒绝。满层触发集成用适配器创建游标并推进frame0。3文件29测试通过，program-lifecycle-tests.log；构建program-lifecycle-build.log与引用审计通过。
- 完整目标仍active，intake.executableActionCount仍0。下一步为这些生命周期操作接通原生注入/自身资源/伤害包/状态操作与共享时间轴；保持用户静止单目标默认命中范围，不再扩张精细物理。还需全部形态/培养/工作台验收。

## 2026-09-16 V2 自身注入次数语义核对与执行回执

上一轮progress。本轮发现重要语义，覆盖此前任何“toOwnMaxCount是生命周期上限”的假设。
- 16c1ed0 InjectToTargets尾部16c2aea..16c2b6d：now=float32(currentFrame*fixedDelta)，若now-last>=toOwnInterval或last<0则先更新last，再循环toOwnMaxCount次调用InjectToTarget(own=true)。toOwnMaxCount不会递减写回字段，不是整个窗口只允许一次。完整证据v2-inject-targets.asm.txt，另存v2-start/reset.asm.txt。此前开场更新想用max1去重的方案已放弃，未落错误代码。
- createCnV2OwnInjectionPhase接内部阶段位置与初始last时钟，按上述逻辑产生可直接交给bindCnActionLayerInjections的回执。当前仅启用源toOwnInterval=0，非零间隔单位未绑定，不猜。reachedOwnPhase由前段目标流程决定，不能以“有damage packet”直接替代。
- 同一个真实重击窗口43/44两次到达own阶段时均产生1回执，grade1/sample5000在共享timeline得到16层；未到达own阶段不改last时钟。不能由这个组件实验推断客户端实际每窗口一定调用两次：Update路径与目标筛选/结束时机还需接通。
- 早先五个显式回执得到25/40仍是组件验收结果，不是完整客户端重击缘结总量证明；任何总量发布须以完成的真实阶段调度为依据。此处资源是缘结值，不是SP能量。
- 3文件31项通过，v2-own-phase-tests.log；生产引用审计通过，构建v2-own-phase-build.log。无提交推送。完整目标active，尚未达动作/UI验收。

下一步把V2 Update→目标命中间隔/执行列表→own阶段的实际路径与生命周期串接，确定默认命中下每窗口实际own阶段次数，然后统一伤害包/缘结/满层释放；不要退回手填单段一次假设。

## 2026-09-16 V2 单目标间隔与自身注入步骤

上一轮progress；继续默认命中调度所需的原生逻辑。
- v2-initialize.asm.txt：Initialize16c0880把toOwnInterval与interval的int值转float32除1000分别写b8/c4，常量RVA0xcb4dd90实际float1000。已解除own阶段仅0间隔的限制，保留float32比较与首次last<0放行。
- v2-inject-targets.asm.txt：目标实体首次记录elapsed0并执行；已有elapsed<interval先加fixedDelta并跳过本次，否则减interval后执行。是float32累计，不能借用KeyFrame的Q16间隔计数。目标筛选形成executeTargets后，尾部own阶段另行执行；不能用targetAdmitted直接代替own是否到达。
- 新createCnV2SingleTargetInjection由适配器暴露，组合目标计时与现有own阶段，输出targetElements与ownReceipts。当前单目标、injectType2、已完成实体资格检查；reachedOwnPhase明确由上游调用路径给出。尚未自行推断几何、动作当前能否Update或处理目标状态变化。
- 对真实重击第一窗口43/44逐次调用，目标首次返回004/137/168，第二次间隔阻止目标注入且elapsed=f32(1/60)，自身阶段两次均1回执；非零own间隔1000ms测试首个负last放行、下一帧阻止。3文件33通过，v2-single-target-tests.log；构建v2-single-target-build.log、引用审计通过。
- 新v2-update.asm.txt包括Update16c3920到后面的ctor片段；只按Update方法边界解读，不能混入构造逻辑。后面的ctor16c5f43初始化lastInjectTime=-1，但复用实例Start/Reset是否重置仍待连接，现仍要求初始时钟显式传入。
- v2-inject-element.asm.txt保存实际own元素执行入口，其实体有效性/角色有效性检查尚须由上游运行状态保证。未由此声称实际重击必定产50/80缘结：完整Update、行为生命周期、注入前后状态中断链仍需完成。

下一步把已选程序生命周期与本步骤组合为动作运行输入，自动产生目标效果/自身资源，再接真实damage packet及满层状态执行。完整目标active，实际UI/全形态/培养仍未验收。

## 2026-09-16 目标注入自动编译三值结算包

上一轮progress。本轮完成真实数值链的一段自动生成，不再要求逐个手填倍率/削韧系数/回能系数。
- 新cnTargetInjectionPackets.js由适配器在注册包前调用，contract.targetInjections读取已准入targetElements的复合源对象；自动选TDamage源function2、原生等级覆盖，生成既有伤害/削韧/SP包。damageType1、snapshot=false、minimumHP0、condition function1且有效G10000是当前支持子集；不能绕过未知条件。
- 复用bindCnSkillDamagePacket，重击10101010遵循parent10101001等级与重击自己的override行。编译后标useNativeSkillLevel=false避免注册时重复绑定；原始来源、等级、overrideRowIds仍保留。角色上下文不得覆盖倍率或公式，原生weakBreakDamageRate/recoverSP/recoverInterval覆盖来源不可改。
- stats面板、战斗时钟、sourceParam回能ID、lockGetTimer仍由执行器上下文提供，尚未自动从培养/实例构建全部生成。冻结/FX等非Damage目标效果不丢弃，列入cnUnhandledTargetEffects，后续处理器必须执行。
- fixture cn-xiaoyu-heavy-target-packets-2160028.json来自真实重击control与intake。生产simulateScenario测试显式ATK1000/level50/DEF0/grade0/breakValue375：技能lv1伤害150、lv12伤害315，削韧13，回能23592/65536；最终扣血正确。未准入不产生包，手工倍率覆盖拒绝。这里只测试该准入段，不是完整重击总量。
- 4文件36测试通过，target-packet-regression.log；构建target-packet-build.log、生产引用审计通过。DATA_STRUCTURE_CHANGES.md记录内部合同字段，未修改用户项目保存格式。
- 尚余动作自动clock/track选择、全部目标/自身opcode、触发请求真实执行、资源消耗/培养动态效果与工作台。完整目标active，可执行角色数仍不能提高。

下一步由生命周期+V2步骤自动建立targetInjections事件并接入三值，再衔接freeze与源序资源/满层触发。继续全形态与实际workbench验收。

## 2026-09-16 来源动作帧运行接生产结算

上一轮progress。本轮将生命周期/V2注入/目标包/自身层数串在同一个CN生产适配器里。
- createCnV2ProgramRunner按已选程序从frame0连续推进，Start创建每个V2注入实例，Update生成目标事件与own回执，End释放实例；目标源序[path,ordinal,0]早于own[path,ordinal,1]。非V2行为各阶段保留unhandled，不当作已执行。
- compileCnV2ProgramRuns处理contract.actionProgramRuns的帧样本，适配器自动把events并入targetInjections、receipts并入actionLayerBindings，缺接收绑定拒绝以免丢资源；最终同一simulateScenario输出三值和cnActionProgramRuns诊断。
- 这是已选轨道、已绑定帧时钟与executionAllowed下的默认单目标命中政策，不是自动恢复时钟/冻结/轨道条件。初始own时钟与sourceParam回能ID仍由执行器绑定。外部不再需要逐段构造targetElements或自身回执；完整用户动作到帧样本的上游仍未完成。
- 集成测试给真实普通重击首窗口所在程序帧0..44，实际经过生产适配器，目标三值包只一次（伤害150），own两次基础5层；当前无处理器的510009两条准确可见。这里明确只选择第一个注入窗口，不能借此宣称完整重击动作或客户端总量通过。
- 3文件21项测试通过，program-run-tests.log；构建program-run-build.log和生产引用审计通过。DATA_STRUCTURE_CHANGES记录内部输入/输出，用户保存结构不变。
- 完整目标仍active：自动时钟/轨道选择、所有opcode和资源/形态中断闭环、培养动态效果与实际工作台仍待收口。

## 2026-09-16 原生帧预算自动生成动作帧

上一轮progress，本轮把已有native clock算法实际接入动作程序编译。
- compileCnActionFrameClock复用advanceCnNativeFrameBudget(kind=action)：float32缩放与余量→Q16→float32预算，再fmod与nearest-even步数。输入明确的frame0状态/余量及delta/scale tick，自动编号后续frame；0步不制造更新，多步保留中间帧且源序追加step index。
- actionProgramRuns支持clock与旧frames二选一，禁止混用；cnActionProgramRuns.clocks输出每tick预算、最终frame和余量。时间倒退、手填tick.frameIndex拒绝。frame0起始状态仍由native启动绑定提供，未擅自宣称已确定Start首次Update的全部细节。
- 生产simulateScenario测试把上一轮显式frame样本替换为clock ticks后，自动产生重击首窗口目标damage一次150、own基础5两次；这仍是选择首个窗口的组件集成，不是完整重击/全小玉验收。
- 时钟单测覆盖scale0暂停、余量累计、一次tick2帧且路径区分；3文件12项通过，program-clock-tests.log；构建program-clock-build.log、生产引用审计通过。
- 当前entityScale仍由tick提供，不能把它称为自动冻结反馈。必须在后续按target冻结源在线更新clock，不能提前静态生成所有帧后再倒补冻结。目标仍active；其它opcode/形态/培养/工作台未完成。

下一步把clock从预编译改为逐tick交替运行：生成帧→执行注入→启动freeze→下个tick使用freeze scale，复用createCnFreezeClock；保持源序与生命周期区分。

## 2026-09-16 在线冻结反馈接动作时钟

上一轮progress；本轮把命中冻结与后续动作帧推进串接，未宣称完整客户端时序验收。
- actionProgramRuns.clock.freezeFeedback启用逐tick交替执行，不能再预先静态展开所有帧：运行frame→目标准入→读取真实ConfigTFreezeFrameElementParams→对actor/enemy调用createCnFreezeClock.start→后续tick计算scale再推进预算。手工entityScale/frameIndex混用拒绝。
- 支持controlEffects=none，明确绑定phaseOrder=freeze-before-action及completedPolicy=release-before-action；二者是当前组件的显式时序配置，不是本轮已经证明的客户端全系统更新顺序。global/local delta、ignoreEntityGlobalScale/selfTimeScale及maxFixedUpdateFrame仍由时钟上下文提供。
- 使用当前重击冻结源101010137（4帧、interpolate0、真实曲线及source/target flags）。短于剩余的重入由原冻结模型拒绝；完成后按所选release阶段释放。结果cnActionProgramRuns.freezeRequests/clockJournal记录两实体冻结和缩放变化；已执行的冻结不再误列cnUnhandledTargetEffects，FX仍待处理。
- 生产单窗口集成验证同样tick输入下带反馈最终动作frame少于未反馈、damage仍仅150一次，actor/enemy各收到4帧冻结。4文件24项通过，program-freeze-tests.log；构建program-freeze-build.log与引用审计通过。
- 当前冻结状态属于单个program run，尚未跨动作共享，也未连上所有其它control效果/状态。不能把本轮称为完整连段可用。完整目标active，其余opcode、轨道条件、全形态资源切换、培养和工作台仍未完成。

下一步整合多动作共享时钟/冻结状态与自动选轨道，处理其它原生元素（含114/117清理）及满层CastSkill队列；逐步让用户动作轴自动构建上述内部上下文。

## 2026-09-16 连续动作保留冻结状态

上一轮progress；本轮消除同角色下一动作清空上一段冻结的问题。
- compileCnV2ProgramRuns按actor/enemy组合复用freeze/live状态。动作自身frame/remainder仍使用显式启动状态，冻结remaining/curve/remainder跨动作保留；不是复制新冻结对象。
- 串行后继必须在前运行结束位置开始，若前程序仍有活跃/未来行为，需明确interruptAtEnd；冻结仍活跃时不允许无tick时间缺口，避免冻结凭空停留或过早清空。phase/release政策与实体ignore flags须一致（按语义字段生成signature）。
- 同演员不能切换到无feedback路径绕过live冻结。不同演员共享活跃敌人冻结需要未来合并全局时钟，目前明确拒绝，不能独立推进两套敌人freeze。该限制不是外部阻塞，后续仍可继续实现。
- 真实重击首窗口触发冻结后显式打断，再起第二个组件程序，保留actor/enemy freezeTicks且帧推进慢于独立冷启动。测试拒绝未打断、漏时钟段、绕过feedback。3文件11通过，chained-freeze-tests.log；构建chained-freeze-build.log与引用审计通过。
- 仍为内部程序链组件：后继空程序用于隔离时钟验收，不代表完整普攻/爆发连段已验证。其它状态/资源/形态执行、全动作培养与workbench仍未完成，目标active。

下一步接免疫元素114/117及资源状态清理，或者合并全局时钟后执行真实后继动作；继续保留未实现opcode诊断，不能以空程序时钟测试宣称小玉可用。

## 2026-09-16 指定计数元素全层清理

上一轮progress；本轮接117的计数清理子路径，未伪造完整免疫/技能切换系统。
- 当前enum：elementImmuneType1=SpecificElement，immuneType1=DispelExist，immuneLayerType1=AllLayer；114为SingleLayer0，117为AllLayer1。117源列表含115缘结counter和113重击切换。DispelExistElements5a3cf40的AllLayer分支5a3d6ff逐项SelectElement后移除，证据immune-dispel.asm.txt；SelectElement另存immune-select.asm.txt。
- 新compileCnCounterDispels接已经准入的显式执行事件，限定SpecificElement/DispelExist/AllLayer/campNone/destroySelf-1；对已绑定Overlying Buff发共享timeline remove命令，其它源类型（113 SwitchSkillIndex）保留unhandled。适配器contract.counterDispels与模拟cnCounterDispels记录诊断。
- 真实117fixture测试先两次+5，time250同帧源序前10/后0，time300再+5仍获得，证明没有意外持续免疫。114单层及免疫新元素模式不混用。来源对象缺失/歧义拒绝。
- 首轮测试发现remove命令也需要stackMode，原遗漏导致共享timeline验证丢弃命令；已补replace并重跑通过。2文件31测试通过，counter-dispel-tests.log；构建counter-dispel-build.log及引用审计通过。未修改共享引擎逻辑。
- 目前admitted执行事件的分发仍需上游生成，未自动把117从原行为路径执行；113状态清理依然unhandled。还需完整触发/形态/培养/UI，目标active，可执行角色尚未验收。

下一步接SwitchSkillIndex元素的添加/清理与实际技能形态选择，再把117由来源OwnInject生命周期自动生成；保留原始Clear/Dispel语义，不直接按数值赋0代替。

## 2026-09-16 爆发第0帧自身注入自动触发计数清理

上一轮progress。本轮把117清理从显式counterDispels输入接回真实来源行为。
- 实际10101010/form2指令ordinal95为ConfigInjectToOwnElementBehaviorData，startFrame0，elementDataList=[117,129]，directInjectTargetType0=Self，removeElementOnEnd=false。不能被元素名“删除重击爆发END”误导成结束帧清理。
- dump中InjectToOwnElementBehavior只有Start16bde50/End16bb230（无独立Update），生命周期新增Self/no-remove-on-end的Start一次回执，后续Update不重复注入；其它目标或结束回收模式仍unhandled。
- bindCnActionLayerInjections新增自动AllLayer Dispel编译，只接function1=1且G10000的准入条件，找117指定目标后并入已有counterDispels。当前113 SwitchSkillIndex与129未由对应处理器执行，分别保留未处理诊断。
- 补强OwnInject回执目标校验：EDirectInjectTargetType17实际AllEntitiesWithoutSelf，不能视为self。之前binder允许opcode inject-own但未限定target，现拒绝非Self/需要End清理的自动self路径。
- 原生开始阶段source路径单独置于update阶段之前；V2目标与own仍按更新内部0/1顺序。ID不变，避免随机样本绑定漂移。
- 集成测试选真实第0帧OwnInject：已有5层在同帧清理前5/后0，2个Update帧只生成1回执/1清理事件。3文件25通过，burst-own-start-tests.log；构建burst-own-start-build.log、引用审计通过。
- 仍不是完整爆发动作验收：只接这一条Start行为，未完成113/129和其余opcode，未实际UI/全培养/全形态验证，目标active。

下一步接SwitchSkillIndex状态的源添加/移除和形态选择（113、116、140、154），再将当前爆发起手与后续伤害/资源链完整组合验收。

## 2026-09-16 技能索引添加与指定源移除

上一轮progress；本轮接113等SwitchSkillIndex状态与117清理。
- 本机SwitchSkill161d0f0在switchOriginalSkill=false时读取skillID/subSkillIndex并调用SwitchSkillIndex。ResetSkill161ccd0仅在曾执行的状态下调用SwitchSkillIndex(skillID,0,false)，不是回退到此前active效果的索引。证据switch-apply/reset/index.asm.txt。113/116/140/154均switchOriginalSkill=false，且无执行/结束CD修改；113虽slot702，此分支以skillID处理。
- 新cnSkillIndexState.js编译有序的显式apply与remove-source事件，按actor/源记录生效状态，解析任意时间/源序的skill index；不使用Buff叠层恢复。技能不可用或未准入不写入，未生效的清除不触发reset。
- counterDispels遇到SwitchSkillIndex目标自动转成reset事件，与contract.skillIndexEvents汇总，117的113清理不再遗留unhandled；计数115仍由共享Buff timeline清理。模拟结果cnSkillIndices暴露日志。
- 实际源测试113切1→116切2→117清113后索引0（即便116仍在记录中也不自动恢复2），同帧前2/后0。3文件22项通过，skill-index-tests.log；构建skill-index-build.log和引用审计通过。
- 此处是状态/查询接入：apply事件还需从所有实际元素注入链自动生成，正常动作选form还未消费此状态。Cover实例替换及具体OnReset调度仍需在元素生命周期层实现，当前remove-source仅为指定源全清理。完整小玉/UI/培养目标仍active未完成。

下一步把OwnInject中的SwitchSkillIndex加入自动事件编译，并让非显式CastSkill的动作入口按时序查询当前索引选程序；保持显式CastSkill.param3规则，不混为一谈。

## 2026-09-16 自身注入自动切索引与正常动作选形态

上一轮progress；本轮继续让实际源事件影响动作选择。
- OwnInject绑定遇到SwitchSkillIndex元素时，验证function1=1/G10000，读取显式持有技能可用性skillAvailabilityByActor，自动生成skillIndexEvents；不再要求每次手填切换事件。缺可用性不猜，未持有则状态处理器跳过。
- CN适配器resolveSkillProgram按actor/skill/输入timeMs/sourceSequencePath查询skillIndices，再以ownedSkillControls和catalog选择真实form，克隆返回executionPending。与显式CastSkill的param3选形态分开。
- 来源：普通重击10101010/form0 ordinal20在frame8 Self注入113。测试运行frames0..8自动产生唯一状态事件，输入79ms选择form0、80ms更晚源序选择form1。fixture cn-xiaoyu-heavy-form-selection-2160028.json保存当前三种重击form与113对象。
- 3文件23通过，automatic-index-tests.log；构建automatic-index-build.log及生产引用审计通过。完整目标active。
- 尚未把resolveSkillProgram接用户轴规划器/界面，也未自动解113的clearType8/事件清理或其它全部form。测试只证明选形态逻辑，不是完整后继动作已执行。后续需真实输入链创建新run并传承时钟/状态。

## 2026-09-16 技能索引按来源下场标记自动清理

上一轮progress；本轮补113的真实clearType8触发条件。
- 当前EElementClearType8=sourceExitBattleFieldClear，不是技能结束；115计数的2=sourceDeadClear。此前开场提到避免“动作结束后残留”只是待核对问题，不能作为清理依据；实际实现仅随来源下场。
- cnSkillIndexState复用createControlledActorTimeline的applied transitions，将beforeActor的下场与原生索引事件按时间/源序合并。只移除带bit8且来源actor匹配的active切换记录，并执行ResetSkill索引0；非标记源保留，失败/同人换人不触发。
- 真实113/140并存测试：换人前重击索引1；换人同帧前1/后0；140的普攻索引1保留。actionExecutionPlan拒绝switch时113不清。复用已有controlled actor行为，没有新建换人规则。
- 3文件36项测试通过，index-exit-tests.log；构建index-exit-build.log及引用审计通过。
- 当前只补清理行为，仍未完成所有输入链/状态/培养/UI；完整目标active。下一步围绕可用动作轴串联真实后继程序与状态，不再把单组件通过计作角色完成。

## 2026-09-16 KeyFrame命中接入默认单目标程序执行

上一轮progress。本轮从完整行为清单定位最大数值缺口：66条KeyFrame目标注入（V2另29条）；未按音效289条等数量优先做无关表现。
- 新cnKeyFrameInjection.js复用Q16工具实现首次elapsed0、后续间隔前先累积/不命中、够间隔减interval命中，保留maxTotalCount。目标单个且已由场景资格策略接纳；暂支持ownInterval0，初始own时钟显式绑定。
- 本机16cebe0的own段16d0654/657取Min(toOwnMaxCount,executeTargets.Count)，与V2直接循环maxCount不同；因此无有效目标的KeyFrame update不生成own回执。证据keyframe-inject-targets.asm.txt，按方法边界读取（尾部可能其他方法），不能混读。
- 既有程序runner识别KeyFrame与V2分别调用对应处理器；其它生命周期/三值编译/等级/冻结路径继续共用，不另建模拟器。历史函数名V2保留兼容，实际现在支持两类源。
- fixture cn-xiaoyu-a1-program-2160028.json来自当前A1来源。生产测试仅选择首目标窗口，frames0..16生成准入true/false/false/false/false，三值[200,25,43909/65536]，自身510008未处理诊断仅1次（不是5次）。这不是完整A1所有输入/表现/状态行为验收。
- 3文件19测试通过，keyframe-program-tests.log；构建keyframe-program-build.log与引用审计通过。完整目标active，仍需弹道A3、输入/缓存、轨道选择、全状态培养和UI。

下一步扩展完整普通普攻程序选择/输入连接，重点A3弹道次数与时钟；同时从运行输出统计机制未处理项，不把音效/FX与数值缺口混为一谈。

## 2026-09-16 A3浮点运动曲线解码恢复

上一轮progress；本轮继续A3子弹来源缺口，不猜命中次数。
- 当前ConfigKeyframe结构是32字节：time/value/inTangent/outTangent四float、tangentMode/weightedMode两int、inWeight/outWeight两float。NativeFields新增显式ConfigKeyframeSize32解码；保留权重与模式，不把其当Q16 MyCurveKeyframe。
- ConfigAnimationCurve.Length原schema误把array getter当float读，导致reader-type-mismatch。实际get_Length33f0e40读取最后关键帧time，空数组返回0；已在bullet导出按当前getterRva与keys布局绑定派生操作，证据animation-curve-length.asm.txt。原v9文件不被修改；重导脚本可重复应用此来源绑定。
- 当前bullet-graph重新导出10seeds/14bullets/25elements成功，A3的所有AnimationCurve keys/Length读出且该曲线字段issues为空。其它对象未解析字段仍保持，不把report issues0等同全部客户端数据已解。
- A3根speedCurve两点time0/value30、time0.5/value0，首切线约0.381078；356ms变速分支的curve为0/12→0.3/30。另一些行动分支也携带默认movement结构，仍需按实际actionType选择，不能所有曲线都执行。静态speed15不能直接当始终匀速。
- primitive parser测试新增float曲线权重/空Length/非有限切线拒绝，全部native测试通过（animation-curve-tests.log）。本轮仅离线解析，不重复前端构建；git diff --check通过。
- 技能文本给普攻至多358%、重击145%等总体显示值，尚不能从文本反推A3或单个重击form的次数；必须连同后继/形态/子弹源核对。完整目标active，未把本轮当A3可执行。

下一步用完整子弹参数核对生命周期/条件更新、重复碰撞间隔与速度曲线使用方式，接默认静止单目标的子弹事件程序；避免继续从不完整解码中猜时序。

## 2026-09-16 A3原生子弹寿命条件与短路组合

上一轮progress；本轮接子弹条件层，暂未完成动作限次/延迟和命中次数。
- BulletConditionLifeTime.MeetTheCondition58af690读取BulletData.lifeTime(+500)，float32乘常量1000（当前RVA0xcb4dd90）后与lifeTime阈值转float32比较，seta为严格>。不是>=，也不是先把阈值除1000再比较。证据bullet-lifetime-condition.asm.txt。
- BulletLogic.CheckCondition58bfe70按源序短路：mode0 AND遇false返回false，mode1 OR遇true返回true；空条件AND真/OR假。证据bullet-condition-combine.asm.txt。
- cnBulletConditions.js由CN适配器暴露evaluateBulletBranch。直接执行已验证LifeTime条件，其他条件通过运行状态解析器提供明确bool，缺失不假设命中。没有第二套伤害引擎。
- 实际A3 fixture验证.355/.356不触发变速、.357触发；寿命2.0仍需检查raycast，2.001寿命已真不再读取raycast；接触mask15信息保留，但未手工指定全部接触真作为实际伤害结论。
- 2文件19项通过，bullet-condition-tests.log；构建bullet-condition-build.log及引用审计通过。完整目标active，A3仍未可执行发布。

下一步核对BulletTriggerBase次数消耗时点、BulletActionActuator延迟与取消，接子弹分支执行及现有三值编译；保持实际时钟/碰撞证据与默认场景政策边界。

## 2026-09-16 子弹动作次数与延迟执行器

上一轮progress；本轮实现BulletTriggerBase/Actuator的计数及更新时间语义。
- CanTrigger58c19a0允许curCount<max或max==-1；Trigger58c24c0在调用OnAddActionActuator前先inc count。不是执行到OnDoAction才消耗次数。证据bullet-trigger-admission/trigger.asm.txt。
- BulletActionActuator.Update58ae480先比较curTime>=delayTime并触发/free，再float32(curTime+float32(deltaSeconds*1000))。正延迟第一次达到阈值时不在同次Update触发；delay0在第一次Actuator.Update触发而非Trigger调用立即执行。证据bullet-actuator-update.asm.txt，队列调用证据bullet-actuator-list/add-actuator.asm.txt。
- cnBulletConditions新增createCnBulletActionScheduler，由CN适配器暴露。源maxCount/delay/actionType保留；支持condition不通过不消耗、入队即计数、按队列次序执行、dispose清掉未执行请求且不退款。dispose表示终结，不模拟对象池重用。
- 真实A3变速action max1/delay0验证重复Trigger不二次入队；合成delay20边界验证先比较后累计；A3伤害max-1两次可入队，取消后不再执行。2文件21项通过，bullet-actuator-tests.log；构建bullet-actuator-build.log与引用审计通过。
- 当前输出执行请求，尚未把BulletLogicSystem全局Update排序/碰撞重复间隔/运动及伤害注入组合完成，不能据此声称A3可用。完整目标active。

下一步从全局BulletLogicSystem确定Condition→Trigger→Actuator顺序与动作优先级，连接A3源分支和现有目标三值编译，不手工猜同tick运行顺序。

## 2026-09-17 子弹条件与动作调度串联

上一轮progress。本轮核对系统顺序并组合已实现部件。
- BulletLogicSystem.UpdateLogic59342a0先Collision.Update/BeginOnceHitCheck，再遍历全部BulletLogic.UpdateCondition，然后逐个已排序trigger执行Trigger紧跟Actuator，最后EndOnceHitCheck。不是所有Trigger完成后统一Actuator。证据bullet-system-update.asm.txt。
- OnSortActions5934120按priority再triggerActionIndex升序。A3 InjectTarget/ChangeMove用基类priority1，Remove override58cd850为2。triggerActionIndex getter并非直接资产字段，而是pointer→index map；InitActionMaps58b43e0按logic/action顺序递增赋值。证据bullet-action-sort/index-init/remove-priority.asm.txt。
- createCnBulletLogicRuntime由CN适配器暴露，缓存全部条件再按上述顺序触发/执行输出，动作状态跨tick保留。当前限定A3所需actionType0/2/4，其他优先级未绑定拒绝。
- 测试交换源数组排列仍保证普通动作在remove之前，回调修改contact不影响已缓存同tick条件，变速/移除max1只触发一次，无限注入可继续；dispose后拒绝tick。2文件22通过，bullet-logic-tests.log；构建bullet-logic-build.log与引用审计通过。
- Remove请求由外部执行器负责实际销毁并调用dispose，测试中未销毁时下一tick还能注入只是隔离计数模型，不是宣称真实已删除子弹还能打伤害。运动/碰撞重复准入/目标包执行仍未全接，完整目标active。

下一步接Action0目标元素注入到现有三值编译，Action2移除生命周期与Action4运动状态，并补80ms重复命中的实际碰撞记录；不能将回调占位当完整A3。

## 2026-09-17 子弹注入接共享三值结算

上一轮progress。本轮把A3分支执行的目标注入输出直接汇入现有三值编译。
- compileCnBulletInjectionRuns接contract.bulletRuns的当前分支定义、原生寿命/tick、已绑定条件和logicUpdateAllowed；Action0唯一源引用转换为targetInjections事件，复用等级覆盖、Damage/SP/削韧源字段及最终扣血。动作ID/角色上下文继续由生产适配器验证。
- 非Action0输出cnBulletRuns.unhandled，不伪装为已执行；非Damage目标源如101010132位移仍在cnUnhandledTargetEffects。没有用“默认命中”自动令所有条件为真。
- 真实A3 source091经parent10101001 lv12继承与child10101003倍率覆盖，生产测试两个显式条件通过的tick得到168/168伤害；禁用第二tick逻辑更新只保留一个伤害。来源objects见cn-xiaoyu-a3-element-sources-2160028.json。此测试不是实际子弹总命中次数证明。
- 新发现A3 ActionRemoveBulletParameter.delay=2000（独立于doDelayActionTime=0），不能把Action2立即dispose当完整生命周期。已存bullet-remove-action.asm.txt，下一步须辨明DelayDead、碰撞/逻辑停更与表现延迟，不能继续凭字段名猜。
- 3文件15通过，bullet-injection-tests.log；构建bullet-injection-build.log与引用审计通过。DATA_STRUCTURE_CHANGES记录bulletRuns输入与cnBulletRuns输出；用户保存结构未改。
- 目前运动/移除仍未执行、80ms碰撞重复准入未自动生成，完整小玉目标active；不能提高A3或全角色可用等级。

## 2026-09-17 子弹移除立即停止战斗逻辑

上一轮progress。本轮确认并实现移除动作的战斗停更，避免把销毁延迟计作持续伤害。
- BulletTriggerRemove.RemoveBullet58cd390先设置delay/disableDeadEffect，再StopRunning58b9410；StopRunning清碰撞后SetBulletState(2=BulletStopRun)。IsRunning58b49c0只接受state1，BulletLogicSystem.OnUpdateDeltaTime5933e40不运行state2的逻辑。证据bullet-remove-action/stop-running/is-running/running-update-gate.asm.txt。
- 因此A3 remove.delay2000是延迟销毁配置，不是延迟停止攻击。bullet导出分支Action2现在带独立remove字段，重导10seeds/14bullets/25elements通过，fixture同步当前源。
- compileCnBulletInjectionRuns在Action2执行时置running=false、记录state2/销毁延迟，后续tick跳过；保留当次tick已缓存条件及普通动作先于remove的顺序。没有提前清除同tick已应执行的伤害。
- 生产A3注入测试：.2/.4/2.1秒三个已给定contact的tick可结算，2.1秒末停止；2.2秒即使logicUpdateAllowed/contact为true也无新增伤害。stops明确destructionPending=true，不声称视觉销毁已执行。2文件12通过，bullet-stop-tests.log；构建bullet-stop-build.log与引用审计通过。
- 运动Action4、80ms重复接触来源、发射时序/真实完整动作链与workbench仍未收口，完整目标active；此次仍不证明A3真实总hit数。

下一步接碰撞repeatTime/计数与命中记录生成，再执行变速参数的运动状态，最后从A3 emitter自动创建bullet run。

## 2026-09-17 子弹重复接触准入接生产链

上一轮progress；本轮接80ms repeatTime与repeatCount，不再为该接触条件逐tick手填布尔。
- BulletCollision.ParseColliderInfo58f1e20对已有entityId，取BulletData.lifeTime float32减上次命中float32再乘1000，若repeatTime>elapsed则拒绝；只有通过时间与次数门槛后才AddCollisionTime更新timestamp并AddCollisionEntityCount。CanCollisionEntity58f0aa0仅maxCount>0限制，0/负值不限制。证据bullet-parse-contact/collision-time.asm.txt与之前count-admission。
- createCnBulletContactAdmission保留每目标的float32时间与次数；被拒绝接触不刷新记录。bullet导出加入collision.repeatTime/repeatCount，A3当前80.0/0，重导成功。
- bulletRuns可提供contactTargetId与tick.contacts（上游已完成实体/阵营资格筛选的单目标ID），自动填A3 type12/mask15/camp1条件；禁止同时手填该布尔。并不宣称已还原所有实体类型mask映射或从轨迹自动发现接触。射线条件仍另绑定。
- 同tick同目标多个已准入实例不可静默压成一个伤害，当前明确拒绝，需要未来multi-contact注入绑定；A3 repeat80下重复collider会被时间过滤。
- 生产测试0/.079/.08/.1/.16寿命接触准入[1,0,1,0,1]，生成3个lv12伤害168；正max1限制、0不限次数和重复同tick拒绝均覆盖。2文件14测试通过，bullet-repeat-tests.log；构建bullet-repeat-build.log/引用审计通过。
- 全小玉仍未完成：接触输入尚由上游提供，变速运动、发射时序、全动作输入/状态和UI仍待收口。目标active，不把测试的接触轨迹当真实A3总hit数。

下一步接Action4变速参数与发射器自动建bullet run，再以完整普攻串核对默认单目标接触事件。

## 2026-09-17 A3变速参数与双寿命记录

上一轮progress；本轮补Action4需要的完整来源参数和计时切换证据，尚未完成轨迹积分。
- BulletMoveSystem.ChangeMoveType5934a10开头SetCurMoveLifeTime(0)，随后SetBulletMoveType/CurSpeedCurve/CurSpeedType等；没有重置BulletData.lifeTime。证据bullet-move-switch.asm.txt，触发器发送ETransmit153见bullet-change-move.asm.txt。
- 当前A3初始MoveType0 Line/TargetType0/speedType1；lifeTime>356ms后分支Action4改MoveType2 Track、TargetType3 BulletCreator、speedType1，曲线0→12、0.3→30。初始curve0→30、0.5→0不能延续用于返回阶段。
- bullet导出Action4带movement原始字段（含完整曲线），bulletRuns在执行分支时记录movementChanges：当前运动寿命0、总寿命保留、参数克隆和trajectoryPending=true。该动作仍unhandled reason=movement-trajectory-required，不把配置记录伪装成实际移动。
- A3生产测试总寿命.4s变速事件保持.4同时motion0，模式Track/Creator与[12,30]曲线正确；2文件14通过，bullet-movement-state-tests.log。重导成功，构建/引用审计通过（bullet-movement-state-build/imports.log）。
- 完整小玉未完成。下一步curSpeed(time)曲线求值与当前运动寿命推进、直线/追踪创建者基础路径及发射器初始化；按用户静止单目标范围处理，不扩张地形/复杂物理。

## 2026-09-17 浮点速度曲线参考求值

上一轮progress；本轮提供非加权浮点曲线求值并接变速初始速度，轨迹仍未完成。
- BulletData.curSpeed58b98e0在speedType1使用AnimationCurve.Evaluate(time)并缓存结果，不使用Q16 MyCurve；已有bullet-speed-eval.asm.txt佐证调用路径。
- cnNativeCurve新增evaluateCnAnimationCurve，限定ClampForever8、finite、递增time、weightedMode0，以float32 Hermite作参考计算。明确method=unweighted-hermite-float32-reference；Unity内部多项式舍入/FMA未逐位校准，不宣称native bit parity。现有Q16冻结求值不变。
- A3 Action4的movementChanges增加speedAtChange，reset运动time0后从真实曲线读出12；仍trajectoryPending且未将参考采样用于伪造碰撞时序。加权/步进/不支持wrap显式拒绝。
- 实际返回曲线0=12、.15约20.9625、.3及超尾=30、前端clamp=12；加权拒绝及Q16隔离测试通过。3文件14通过，float-curve-tests.log；构建float-curve-build.log和引用审计通过。
- 全小玉未完成；下一步运动时钟推进、初始/变速路径与发射器初始化，并把样本接触变成当前默认场景下的源事件。勿将本轮参考曲线误写为完整Unity碰撞还原或A3总hit验收。

## 2026-09-17 子弹独立运动寿命推进

上一轮progress。本轮把运动计时与曲线采样接到可选运行路径。
- BulletMoveSystem.OnUpdateDeltaTime5936090在IsMoving检查后增加moveFrame，并float32(curMoveLifeTime+deltaTime)写回，再调用BulletBaseMove.Update；证据bullet-movement-update-clock.asm.txt。IsMoving58b4920要求moveState1且IsRunning，故StopRunning后不再移动。
- createCnBulletMovementClock保留独立运动时间/当前Line或Track曲线配置，advance先加float32delta再采样，change切源参数并归零运动时间。总lifeTime仍由子弹生命周期输入独立保留。
- bullet导出增加initialMovement源字段。bulletRuns.motion明确选择before-logic或after-logic，tick.motionUpdateAllowed/motionDeltaSeconds提供移动系统上下文；不暗自决定不同系统的全局排序。logic跳过与motion准入分开，停止running会禁止后续运动。
- 结果movementSamples记录模式、运动时间、参考速度，trajectoryPending继续true。A3切返程后.15运动秒参考速度约20.9625；after-logic模式本tick变速后从.02开始采样；StopRunning当tick及后续不再after-motion。2文件16通过，movement-clock-tests.log；重导/构建movement-clock-build.log/引用审计通过。
- 尚未计算实际位置/接触，浮点曲线仍为明确标记参考方法，未做Unity逐位校准。完整小玉目标active，不能把计时采样当完整弹道或角色验收。

下一步直线/追踪创建者路径与发射器出生位置方向初始化，保持静止单目标范围，不扩展复杂地形碰撞。

## 2026-09-17 子弹直线位置累计

上一轮progress。本轮接Line模式的基本位置推进，仍不假装Track/碰撞完成。
- BulletLineMove.Move58fd350读取IBulletMoveData.curPos(slot27)、curDir(slot26)、curMoveLifeTime(slot32)并取curSpeed(time)，float32 speed*delta再分量乘方向、加当前坐标。不是bornPosition+当前步位移。证据bullet-line-move.asm.txt；Apply另存bullet-line-apply.asm.txt。
- advanceCnBulletLinePosition实现该float32乘加顺序，不隐式归一化输入方向。createCnBulletMovementClock可绑定initialPosition/direction，只有source baseShooter=false且贴地类型None0时使用；出生变换仍需上游真实绑定。
- line advance先更新运动时间取参考曲线速度，再累计位置；模式切成Track时保留切换瞬间坐标，下次未绑定Track更新位置输出null，不能继续拿静止假坐标判碰撞。轨迹与接触整体仍pending，未宣称Unity完整物理或曲线逐位一致。
- bullet导出initialMovement增加baseShooter/bulletAdGroundParameter源信息并重导成功。测试常速分量结果、两次累计、Y不变、Track未知位置保护。2文件17通过，line-position-tests.log；构建line-position-build.log与引用审计通过。
- 完整小玉未完成。下一步TrackMove捕获距离/旋转速度/目标点规则及emitter出生方向位置，保持静止单目标默认场景；然后才用轨迹生成接触记录验证整段A3。

## 2026-09-17 非水平返回追踪参考计算

上一轮progress；本轮覆盖A3当前返回路径的基础转向，不扩展地形/动态目标系统。
- Track.GetCurCaptureDistance5938ba0=max(float32(speed*delta*1.5),captureDistance)，1.5常量RVA0xcb4de00；GetDir5938c90在严格radius>distance时设rotSpeed=floatMax，否则float32累加rotateAcceleration*delta。Move5939490的非水平分支以min(夹角,rotSpeed*delta)绕叉积轴旋转；近共线叉积平方<约1e-10时跳过旋转。证据bullet-track-capture/direction/move/init.asm.txt。
- 新cnBulletSteering.js实现float32-track-steering-reference，曲线/Quaternion内部舍入仍未Unity逐位校准。支持已绑定的静止创建者目标点、非水平Track与已有free-space路径；没有将普通归一化直线返回冒充源转向。
- MovementClock在Line→Track切换后，如提供targetPosition则继续方向/位置累计，保留转速状态；未提供仍输出未知位置。追踪位置基于上游已解析目标点，并未自动猜骨骼/目标offset。
- 测试远距离按360+540*.1=414deg/s限制本步41.4度，严格捕获边界、近反向共线分支、真实A3切换后位置连续且非null。3文件20通过，track-steering-tests.log；构建/引用审计通过，bullet source重导成功。
- initialMovement导出补startRotateSpeed/rotateAcceleratedSpeed/captureDistance/horizontal供后续自动初始化。当前trajectoryPending仍true，捕获的SetTrackPos反馈/碰撞空间/发射器尚未全接，不能宣称A3实机命中次数或完整小玉验收。

下一步发射器出生点/方向和静止目标场景的接触生成，将现有速度/位置/重复间隔组成完整子弹run；继续全动作、资源与workbench收口。

## 2026-09-17 A3发射器Start生成出生请求

上一轮progress；本轮将A3来源发射行为接回动作生命周期。
- CreateBulletBehavior仅Start16a3050，已存create-bullet-start.asm.txt；当前A3 10101003/form0 ordinal4在18..19帧，shooter layout2/bulletCount1/link0，一个BornConfig（slot0/delay0/id101010003）。
- 程序runner新增该已限定布局的spawn-bullets Start处理，生成一次spawns请求，Update/End不重复发射。保留完整shooter（LeftHandWeapon、offset(0,1.5,3)等）与源identity、actor/action/skill/帧/序；executionAllowed=false不发。
- compileCnV2ProgramRuns及反馈路径均收集spawns，模拟cnActionProgramRuns.spawns可检查。其它布局/数量/非零delay仍未处理，不能把全发射器泛化为这个子集。
- birthTimePending/poseBindingPending保持true：Start发射请求不等于已确认实际子弹出生tick，骨骼/变换需真实绑定，未猜世界出生点。fixture cn-xiaoyu-a3-emitter-program-2160028.json保留实际来源程序。
- 测试frames0..19只在frame18生成一个101010003请求，失效Start不生成；2文件12通过，emitter-start-tests.log；构建emitter-start-build.log与引用审计通过。
- 完整小玉未完成。下一步发射请求→源bullet定义/实际出生绑定→运行实例，随后用场景中的已绑定姿态推进轨迹/接触。继续资源/输入/培养与工作台全验收，目标active。

## 2026-09-17 发射请求绑定子弹运行实例

上一轮progress。本轮消除发射后手填actor/action/skill/definition的连接环节。
- bindCnBulletBirths根据programRuns.spawns和当前cn-hero-bullet-source catalog唯一bulletId选定义，校验owner角色，自动继承actor/action/skill，创建供现有bulletRuns消费的实例。用户输入的出生记录不得覆盖这些来源身份。
- contract.bulletBirths提供真实内部出生记录：requestId/instanceId/timeMs/sourceSequencePath/ticks及可选world pose/motion上下文。出生不能早于请求、同时间必须在请求源序后；tick不能早于出生/越过场景范围；ID歧义拒绝。
- 未绑定的请求仍pending，绑定时间后birthTimePending=false；没有姿态仍poseBindingPending=true，不能把骨骼局部offset当世界坐标。启用运动要求有限世界position/direction。
- 生产测试source emitter frame18请求360ms、显式出生380ms、580ms A3目标注入，lv12最终伤害168；早出生/早tick/重复请求ID拒绝。3文件24测试通过，bullet-birth-binding-tests.log；补歧义断言后单文件回归通过bullet-birth-final-tests.log。构建与引用审计通过。
- 出生时刻和pose仍是内部已绑定输入，尚未自动跑ShootSystem决定它们；真实轨迹接触仍未完成，不能称完整A3/小玉可用。目标active。

下一步解ShootSystem出生延迟/帧阶段，并以实际或明确场景姿态解析骨骼发射位置，推进由用户动作轴自动建立这些内部输入；继续全角色验收范围。

## 2026-09-18 三测无头标准输入与结果追溯
- 恢复无头核心开发；沿用 canonicalHeadlessCombatCore/真实 simulateScenario，没有新增计算器。
- 标准输入 envelope 支持 cnCombatContract，编译复制合同并纳入输入身份；兼容 simulationOptions 路径，冲突合同与编译后切换规则显式报错。无新增 HEAD/收据门禁。
- trace.cnCombat 保留版本、三值状态与模拟器全部 cn* 投影，包括盾/装备/动作/子弹/技能索引和未处理效果。旧运行不增加该字段。
- 当前标准接口限定2160028、native-packets和显式盾策略。validate仍为输入/编译检查，不能替代simulate的完整运行检查。
- 文档 work/cb3-cn-0306/HEADLESS_INPUT.md；新增 cnHeadlessInput.test.js；定向4文件36测试、构建、生产引用审计通过。完整回归运行中，结果随后追加。
- 仍未完成语义动作→全自动运行输入；小玉全动作/资源状态与全角色接入不因此升级。下一步在该统一接口接当前角色bundle到原生场景编译，避免继续依赖二测工作台场景，再接默认命中动作生成；精细物理不阻挡首版。

## 2026-09-18 当前角色包直连无头场景
- 新compileCnProject由canonical核心识别gameData.kind=cn-headless-source后调用，直接消费当前heroBundles。小玉源首击测试不再注入编译器、不再从旧工作台建场景。
- 严格核对build/owner/技能/等级与明确时钟、HP/韧性/能量基线；显式基线来源保留。catalog可列角色技能但不提升runtimeReady。
- 当前是原生事件/明确面板入口，拒绝自动培养装配、非零源SP技能、循环/关系与初始状态，防止Q免费/配置静默失效；读取源冷却。完整动作与培养自动编译仍未完成。
- 隔离测试发现actionRuleDiagnostics从已安装旧包解析同ID普通攻击，已让三测场景跳过旧普攻阶段/链规则，源事件仍经三测合同。安装/卸载旧包完整trace一致。三测dataIdentity不再带旧包身份。
- 定向4文件37项及动作诊断32项通过；最后CN单文件4项复验通过；构建、生产引用审计、相关diff检查通过。
- 上轮全量测试跨越代码编辑，出现冻结名单/searchFingerprint/kiboHeadlessCensus失败和修复前CN隔离失败；已确认PID31824路径后停止，不能计为当前全量验证或擅称全为既有故障。日志headless-input-full-tests.log保留。
- 下一步把nativeCultivation的已确认属性分量接到此场景基线，再由动作program/技能等级绑定自动生成包；资源消耗、缘结状态与全动作仍需实现。不要扩张精细物理阻塞默认命中首版。

## 2026-09-22 等级基础攻击接通实际扣血
- compileCnProject支持明确staticScope=native-actor-base及当前nativeCultivationCatalog，通过既有compileVerifiedStaticActorProperties计算来源分量。仅rank/grade/breakLevel=0且无装配；突破累加/定弦被动未并入，明确拒绝非零档位。
- cnCombatTimelineAdapter支持damage.attackSource=native-actor-base，从编译角色已确认ATK取值，自动取actor.level；拒绝同时传最终attack或冲突等级。其它属性仍由运行合同显式绑定，不把部分面板冒充完整养成。
- 来源某些非ATK字段仍缺值，因此保留knownSourcePanel.complete=false；仅当ATK源分量存在且无缺值、聚合成功时使用ATK，不强行填其它字段。
- 实际2160028模板：等级1基值50*10954/10000→55，等级50基值306*10954/10000→335。零防御20%首击生产扣血分别11/67，终值9989/9933。
- 来源fixture cn-xiaoyu-base-cultivation-2160028.json；29项相关测试、build、production-imports通过（headless-base-*.log）。没有重启上一轮已停止的全量测试；全量未验收。
- 下一步核对并实现已完成突破的静态属性累加、定弦属性与动态效果边界，再接资源消耗和动作事件自动生成。全角色/全小玉未完成。

## 2026-09-22 突破来源核对与技能等级前置
- 当前cultivation-lua-current/heroManager函数getHeroStarGiftByHeroIdAndRank明确通过talentRankTpl累加0..rank-1并加入talentRune；不是新hero_rank已证实的执行规则。当前talent_rank小玉起始rank1、rankLevelLimit1、符文ID列表，新hero_rank起始rank0、levelLimit50、道具三元组；两套数据不能静默混用。
- heroRankTpl getter仍访问attributeAll/attributeAll2，新表实际提供attribute，旧getter不能作为新突破属性累加证明。继续保留非零rank拒绝，未实现猜测的突破数值。
- compileCnProject补源skill_level.heroLevel/heroRank的合法非负整数与角色前置检查；缺字段/等级不足/突破档位未知不能放行。当前小玉源各级两字段均0，未虚构当前存在更高要求。
- 测试以显式源变异覆盖未来非零要求/边界/缺失；当前真实小玉路径仍通过。16项定向测试通过，构建/引用审计执行中。
- 下一步应定位新hero_rank的实际消费者/Native属性累加路径，不能再从talent_rank旧符文路径推断；原先等级基础ATK接入保留，完整突破/定弦/全动作未完成。

## 2026-09-22 动作配置自动生成程序运行输入
- 上轮是progress。当前新hero_rank getter在dump存在（attribute RVA392a470），直接call扫描未找到消费者；这不证明逻辑不存在或可用旧talent_rank替代。HeroData有服务端HeroAttrInfo/AttrModuleInfo同步入口，培养全聚合证据仍待定位。
- 为推进完整动作链，新增compileCnActionProgramInputs：以CN scenario动作start/end、fps及显式stepMs/静止单目标默认命中策略，按来源template唯一owner/skill绑定生成Q16动作时钟输入，最后一步裁到动作结束。调用者不再逐帧手填actionProgramRuns。
- cnCombatTimelineAdapter支持automaticActionPrograms并接既有compileCnV2ProgramRuns；禁止与手写runs混用，缺失/歧义template拒绝。保留源ordinal选择、own-clock、回能ID与可选freezeFeedback，不编造未绑定分支或出生pose。
- 首段真实来源测试project→自动clock→KeyFrame→目标注入→三值输出200/25/43909÷65536。未手填packets或frames。仍需来源模板/效果上下文，未自动生成完整角色且所有unhandled保留。
- 3文件17测试通过（automatic-program-input-tests.log），构建/引用审计执行中。全小玉目标保持active；下一步自动生成技能等级与属性上下文，再扩展全A1程序和A2/A3来源动作，不能把首段子集当完整普攻。

## 2026-09-22 动作技能等级自动绑定源倍率
- 上轮progress；本轮新增nativeSkillBindings.levelSource=scenario-actions，由已编译动作生成内部actionLevelsById。伤害事件与动作技能/actor精确匹配后，使用action.skillLevel查当前effectiveDamageLevels与源对象参数，不再手填ownedByActor重复等级。
- 此路径不能与手工ownedByActor/actionLevelsById混用；子技能可能有独立拥有等级，暂不假设继承，子技能仍走原完整owned-skill-map路径。
- 真实A1程序自动时钟→命中→源倍率→三值测试：1000ATK时技能lv1伤害200，改动作lv12后420。与原生50级基础ATK335联通后，自动生成命中在lv1/12分别扣血67/141。未手填帧、包或倍率参数。
- 3文件14项回归通过；构建、生产引用审计通过（scenario-skill-level-*.log）。不声称完整A1形态或全小玉，未做全量验收。
- 下一步自动来源上下文/技能父子等级覆盖与完整A1程序所有非视觉指令，再接A2/A3和资源状态。培养突破仍无完整消费者证据，不用旧talent_rank推断。

## 2026-09-22 A1程序属性状态自动生命周期
- 上轮progress；本轮把实际动作程序中ConfigSpecialStateBehaviorData的ChangeProperty(boolParam=false)接到既有cnActionProperties调度，不再为此类属性手写Start/End时间。
- runner为未处理指令保留时间、源序和执行准入；interrupt使用最后一个真实tick（包括未推进动作帧的tick）的时刻，不拿最后推进帧冒充动作结束时刻。
- automaticActionProperties.statesByActor绑定属性存在/只读/稳定性。按action+ordinal配对唯一Start/End或中断，生成已有属性窗口；缺结束拒绝，已成功绑定的操作才从unhandled移出，其余仍保留。不自动推定其它SpecialState语义。
- A1真实ordinal9，属性113动态extra+29，源0..999帧；实际动作结束800ms时remove，400ms存在，801ms无残留。模板中断关闭后明确拒绝缺End，不将长状态默认为永久。
- 当前仍只运行所选命中+属性指令，A1其它输入桥/广播/位移/表现未全面收口，不能称完整A1或完整小玉。下一步普通连击桥自动事件与A2继承动作、未处理效果等。

## 2026-09-22 A1连击桥自动程序绑定
- 上轮progress。本轮bindCnProgramBridges将真实程序的连续攻击桥Start/Update/End生成既有compileCnActionBridges输入，复用预输入/连续攻击状态机。原生interrupt桥bridge=3仍未处理，不能混同连续bridge=0。
- automaticActionBridges提供initialReady与已路由输入(actionId/ordinal/timeMs)，不再手写update-begin/end及源frame。固定路由于观测Update-begin之后，首个update补原有pre-input完成阶段；同时间多个内部帧采用首个观测update。没有观测active update/重复输入/未关闭桥/暂停更新无绑定均拒绝，不静默吸附或丢弃。
- runner观测补controlId/formIndex，桥使用来源程序form而非假定0。只在现有桥编译通过后从unhandled移除已绑定指令。不能混手写actionBridges。
- 真实小玉A1程序测试400ms输入发出10101002/A2请求；100ms输入桥尚未开启拒绝。仍只是请求与trace，尚未自动创建A2动作、截断A1或证明全串合法。
- 3文件13测试通过（automatic-bridge-tests.log）；构建和引用审计执行中。下一步桥请求与后续动作的实例生成/输入合法性、源父子技能等级和全A2命中，完整小玉目标active。

## 2026-09-22 A1连击请求派生A2并结算
- 上轮progress；新增expandCnBridgeSuccessors在CN无头编译中重放来源动作时钟/桥，依据实际请求生成后续skillId/startMs，截断前驱到请求时刻后通过同一compileCnProject重新编译。输入project保持不变。
- automaticActionBridges.successors声明sourceActionId/actionId/durationMs/skillLevel，持续时间与内部源技能等级仍显式；skillId/开始时间来自请求，目标formIndex必须匹配请求skillIndex。要求唯一请求/ID，无请求或缺源form拒绝，不猜状态分支。
- 最终模拟再次检查派生动作的前驱请求真实执行且唯一匹配；请求丢失不能继续执行派生动作。trace.cnCombat.cnBridgeDerivations保留派生来源。
- 当前实际A2来源fixture cn-xiaoyu-a2-program-2160028.json含4个KeyFrame窗口(12、23、28、33)及当前效果/技能level源。目标输入仅A1；400ms输入请求派生A2，A1结束400ms、A2到1000ms。1000ATK/零防御/技能1级，伤害序列200/200/100/100/100，A2四hit实际进入同一三值投影。
- 当前场景固定无freezeFeedback的显式时钟，未绑定freeze/其它效果保持unhandled；A2内部源技能等级1，父级高等级继承不能冒充已自动完成。尚不支持多层后续输入自动展开，A3弹道等仍待接入，不声称完整小玉或真实无冻结时序。
- 4文件30测试通过（a1-a2-derived-tests.log）；构建/引用审计执行中。下一步接父子拥有等级与后续输入迭代生成、冻结跨动作和A3来源弹道，完整全动作/培养/UI目标active。

## 2026-09-22 A2父技能等级与冻结派生连通
- 上轮progress；nativeSkillBindings.levelSource=actor-owned-skills读取编译角色nativeOwnedSkills={complete:true,levels}，不再从合同重复提供ownedByActor。完整性标记必须显式，非法级别/冲突合同拒绝；动作直接拥有技能的源等级须与拥有级别一致。
- 仍复用resolveCnOwnedSkillLevel的客户端顺序：先技能自身、再parentSkillId、最后源fallback1。A2源控制行仍skillLevel1，不把缺失的lv12内部控制行造出来；倍率按源parent10101001的拥有级别12取得。
- 自动A1→A2测试1000ATK/零防御，父级12伤害420/420/210/210/210，内部A2控制等级仍1。父级1对照200/200/100/100/100；不完整owned状态拒绝。
- 同一派生流程开启两动作freezeFeedback、当前源冻结对象与统一actor/enemy标志，600ms输入派生A2、A2持续1000ms，记录freezeRequests且五hit全进入结算。此测试不等于所有冻结结束政策/全角色时序已验收。
- 3文件14项回归通过，新增冻结连通后单文件4项复验通过；构建、生产引用审计通过（actor-owned-level-*.log / actor-owned-freeze-tests.log）。全小玉未完成。
- 下一步多层连击展开与A3自动出生/单目标弹道结算；培养突破、全部动作和UI仍未收口，目标active。

## 2026-09-22 多层连击派生至A3
- 上轮progress；expandCnBridgeSuccessors由单次预跑改为按已存在前驱拓扑展开。每次重放已有动作源时钟和桥，只延迟尚未生成动作的输入，随后裁前驱并通过同一编译器重建场景；最终运行仍检查每个派生请求。
- 声明ID/来源唯一性先检查；未知输入动作、缺失/循环依赖拒绝。successors声明顺序不作为执行顺序，反向声明A2→A3再A1→A2仍正确展开。不无限循环或把未生成输入静默丢弃。
- 当前A2来源fixture扩充同客户端A3技能行；真实A1+A2桥+真实A3emitter程序验收：project仅A1，400ms派生A2、1100ms派生A3，最终A1[0,400]/A2[400,1100]/A3[1100,1600]。A3程序实际产出101010003发射请求；出生与接触未绑定，仍birthTimePending=true，未计A3伤害。
- 3文件13测试通过（multistage-combo-tests.log），构建/引用审计执行中；目标仍active。下一步A3发射请求自动出生时钟与默认单目标接触，不能将当前完整三动作结构当普攻三段伤害已完成。培养/全动作/界面仍待收口。

## 2026-09-22 A3发射到逻辑创建的Native调用链
- 上轮progress。本轮只读取当前GameAssembly及现有dump索引，补充真实调用链，不猜出生延迟。
- CreateBulletBehavior.Start16a3050→BulletShootManager.CreateBulletShot1a65380；后者1a658e0同步调用BulletShotAgent.Init5906140。Init在5906208调用BulletShoot虚表slot12=Shot5905860。零延迟发射不必等下一UpdateTime才首次Shot。
- Shot对每个尚未发射slot比较float32(curTime)>=float32(startTime+float32(delayTime/1000))；reset5905390在5905500清startTime。SectorBulletShoot.OnShot59138a0调用基类后生成BornInfo并调用回调；回调BulletShootManager.OnBulletBorn1a65a70→EntityManager.CreateBullet19366c0。
- CreateBullet会收集待批量创建的数据；BatchCreateBullet192fe00在1930095调用PreloadBulletComponent.PreLoad1ad8d00。不能把发射Start直接当逻辑实体已就绪。
- 利用script.json的ScriptMetadataMethod定位批量预加载回调：RIP引用0xfff9898对应EntityManager.<>c__DisplayClass79_0.<BatchCreateBullet>b__0，MethodAddress19a3340。回调移除预加载监控19601b0并启动异步b__1；其MoveNext19994a0在await EntityHandle完成后，1999915调用BulletShootManager.OnBulletCreateSuccess1a65c20。
- 新证据：shooter-agent-init/update、shooter-create/reset/sector-shot/on-born/bullet-create/batch-create/batch-shot、bullet-preload-entry/complete、bullet-batch-create-continuation.asm.txt。部分窗口含相邻函数，仅以已核对dump边界的指令作证据。
- 下一步追OnBulletCreateSuccess到IsRunning及bullet lifetime初始化，区分数据分配、预加载完成、逻辑启用；默认无头预加载策略如采用须明确标为场景假设，不冒充当前实体加载延迟实测。A3仍birthTimePending，未写猜测伤害/时序。
- 本轮无生产代码修改，因此未重复构建/单元测试；目标active，完整小玉未完成。

## 2026-09-22 子弹Running准入与创建阶段区分
- 上轮progress；读取OnBulletCreateSuccess1a65c20确认其主要处理linkGroupId及发射器AddBullet关联，不将它误标为首次SetRunning。
- 当前二进制SetBulletState58b62c0调用定位到BulletEntity.<InitCom>d__19.MoveNext，58d0f2e传state1、58d0f36调用setter；IsRunning58b49c0比较state==1。证据bullet-create-success.asm.txt、bullet-init-running.asm.txt和既有bullet-is-running.asm.txt。
- birth/run可显式提供activation={timeMs,sourceSequencePath}。创建与activation同帧必须严格源序在后；早于激活或同帧不晚于激活的tick记awaiting-running-state，不执行移动/接触/分支/伤害。结果spawns记录runningTimeMs。不自动猜激活延迟；旧没有activation的run继续表示调用方已提供运行实例。
- 生产A3测试同500ms activation前源序的触碰被跳过，580ms已启用触碰仍结算168，重复运行不多算；activation早于创建拒绝。此测试仅准入，不证明加载延迟或首次有效tick已自动生成。
- 3文件22测试通过（bullet-activation-tests.log）；构建/引用审计执行中。下一步自动生成Running后寿命/逻辑tick与默认场景触碰，培养/全动作/UI仍未收口，目标active。

## 2026-09-22 子弹寿命由固定步自动累计
- 上轮progress；本轮核对BulletEntity.OnUpdate58bf210：58bf718读取lifeTime（getter别名58a9ef0，与58bafa0同读字段0x500），58bf722取fixedDeltaTime1c222e0，58bf730 addss，58bf73d SetLifetime58b7a60；随后移动，再累加curLogicDeltaTime决定是否逻辑更新。寿命不受logicUpdateAllowed单独控制。
- birth/run可指定lifetimeClock.initialSeconds，此后tick提供已准入lifetimeSteps与fixedDeltaSeconds，核心逐步float32累计，再用于条件、接触重复间隔和运动变更记录；禁止与手填lifeTimeSeconds混用。计数来自上游已准入固定步，不宣称全局调度器/输入tick已经自动还原。
- activation之前和StopRunning之后不推进；logicUpdateAllowed=false但有有效固定步仍推进，lifetimeSteps=0保持。trace增加lifetimeSamples前后值和步数；初始寿命仍显式，未擅自把实体分配等同初始化零值。
- 真实A3生产验证：初始化前同帧输入不计时，12步到约0.2秒触碰仍伤害168；逻辑未运行时额外1步推进，0步不变；StopRunning后的tick不继续累加。自动/手工寿命冲突拒绝。
- 相关3文件测试、构建与引用审计执行中，见bullet-lifetime-*.log。下一步接Running后的原生固定步准入/逻辑累计和自动接触生成，完整小玉仍未完成。

## 2026-09-22 子弹逻辑节流自动累计
- 上轮progress。本轮核对58bf3fe调用get_combatEffectProcessManager1a28510，阈值来自其bullet_fixed_deltaTime字段0x10；58bf76c..58bf7b0逐固定步累计m_curLogicDeltaTime，>=阈值时传累计值执行逻辑，然后清零而非减阈值。
- birth/run.logicClock={initialSeconds,intervalSeconds}与lifetimeClock配合；逐个已准入固定步自动生成logicUpdateAllowed/deltaSeconds，不再逐tick手填。零步不触发逻辑，初始化前/停止后不累计。logicSamples记录前后值/是否执行/派发delta。
- 此模式要求每条tick.lifetimeSteps为0或1，禁止用一条聚合多步记录掩盖中间逻辑与接触；仍需上游展开固定步及提供当步接触/条件，不宣称全局帧调度与物理命中自动完成。原手工/批量寿命路径兼容。
- 测试.02固定步/.03阈值：派发delta=.04后清零，暂停0步不触发；生产A3在显式合成接触条件、12个1/60固定步/.05阈值场景派发4次，4次伤害168。非真实弹道四hit声明。
- 相关回归/构建/生产引用审计执行中，见bullet-logic-clock-*.log。下一步固定步来源自动生成、逻辑强制更新分支与A3场景接触，完整小玉目标active。

## 2026-09-22 子弹固定步预算自动展开
- 上轮progress；advanceCnNativeFrameBudget新增bullet分支，按float32预算与余量分步，不套action的Q16量化，也不套freeze的maxFixedUpdateFrame裁剪。复用已核对固定预算拆分公式。
- birth/run.fixedClock={remainderSeconds,contextPolicy:constant-within-update,updates}从明确有效delta/entityScale/fixedDelta自动生成单步ticks与源序，并接lifetimeClock/logicClock。禁止混手工ticks、步数、寿命/逻辑/运动准入；激活前输入拒绝。多步保留每一步的逻辑执行机会，0步保留余量。
- 存在motion时自动按每有效固定步先移动再逻辑；0步不移动，不允许after-logic与当前自动固定模式混用。位姿仍需真实绑定，未猜骨骼世界变换。
- 固定步计划fixedClockPlans明确scope=generated-input-plan，不是StopRunning之后仍实际执行的计时记录。停止仍由运行时阻断。
- 真实A3合同测试6个更新预算各展开2步，驱动12寿命步和4次阈值逻辑；在显式合成接触条件下4次伤害168。不是物理轨迹四hit结论。单元覆盖余量、entityScale0、零步不移动与手工字段冲突。
- 当前常量更新上下文策略需显式选择，实际位置→接触仍下一步。相关回归/构建/引用审计执行中（bullet-fixed-clock-*.log）；完整小玉未完成。

## 2026-09-22 A3动态球形接触参考模型
- 上轮progress。当前A3源collisionType=Sphere1、bulletCollisionState=Dynamic1，key半径0ms2.5/100ms5/500ms5/800ms1，offset均0。不是常量radius3。导出器collision.geometry保留这些当前源字段，更新当前bullet-graph与A3 fixture。
- Native BulletHitParameter.UpdateCollision58fb1a0使用独立curDynamicCollisionTime字段0x70（getter58eda70）*1000选择相邻key，clamped线性插值；>=末key取末值。58fbb7e..58fbb96在采样/设置之后才加delta。证据bullet-dynamic-collision.asm.txt。
- cnCollisionGeometry提供createCnBulletSphereContacts，限定动态零offset球和明确静止球目标；采样后推进独立clock。空间判定method=stationary-sphere-overlap-reference，float32参考相交，并非PhysX/扫掠碰撞逐位还原。
- birth/run.contactGeometry显式policy/target/initialSeconds，要求已绑定before-logic运动与目标ID；从实际参考运动位置产生contacts，接既有80ms去重，再进入注入/三值；不能混手填contacts或同条件布尔。geometrySamples记录半径、采样时间、位置和方法。
- 生产参考场景首.05s逻辑采样半径2.5，4次接触检查经80ms去重产生2次168；将静止目标移到x100后0伤害。消除该场景逐tick接触手填；不声称实机A3固定2hit或完整物理验收。
- 相关4文件回归通过，构建/引用审计执行中（bullet-sphere-*.log）。此分支用于明确参考场景，不把高级几何变成首版门槛；下一步将现有默认命中场景的出生策略/姿态统一到角色自动合同，继续资源状态/完整动作/UI。目标active。

## 2026-09-22 显式预加载参考策略串通A3自动运行
- 上轮progress；新增compileCnBulletBirthInputs，automaticBulletBirths.policy=preloaded-stationary-reference显式选择资源已就绪/零激活延迟的离线计算策略。只处理已有零delay、单发Sector source；不冒充真实异步加载完成时间。
- 从program spawns自动继承request/owner/skill，产生唯一instance ID、同帧后续源序birth/activation，以及到场景末尾的fixedClock更新；自动连接lifetimeClock、logicClock、绑定世界位姿/运动与动态球参考接触。不再逐发手写时间、tick或接触包。
- 来源模板仍明确提供world pose、logicInterval、creator目标与常量剩余条件，trace spawns.scenarioPolicy保留birthTimingBasis=scenario-assumption、poseBasis和constantConditions；禁止和手工bulletBirths混用，目标ID冲突拒绝。
- 真实来源A1→A2→A3测试只输入A1动作，在五个普通hit[200,200,100,100,100]后自动产生A3的80伤害；目标移至x100时只剩前五hit。A3 hit数不写成实机定值，参考球重叠/位姿和条件假设仍明确。
- 当前只是已选程序片段的完整参考运行输入链，非整角完整性；保留未处理效果、非真实扫掠/冻结时序边界，runtimeReady不升级。下一步优先扩展A4/A5、印记/缘结、E/Q资源闭环和产品输入，勿再把高级物理作为首版门槛。
- 相关3文件回归/构建/引用审计执行中，见automatic-bullet-birth-*.log。目标active。

## 2026-09-22 A4父子弹召唤来源与执行
- 上轮progress。本轮确认A4不是4个直接伤害包：程序10/14/18/22帧发射101010001；父子弹接触后ActionType3 SummonBulletShoot召唤101010002，后者注入伤害101010107。原导出未保留summon参数，已补导出并更新当前bullet-graph及父子弹fixture。
- 原生BulletTriggerSummonBullet继承默认priority（get_eBulletActionPriority58c2730返回1），Remove为2；SummonBulletShoot58ce0e0实际调用CreateBulletShot1a65380。保存bullet-default-priority.asm.txt、bullet-summon-shooter.asm.txt，避免错误地先Remove跳过召唤。
- createCnBulletLogicRuntime支持type3 priority1，并保留执行序号；compileCnBulletInjectionRuns为当前单发、零delay、layout1/2、非link来源生成子发射请求，携带父instance/actor/action/skill/源序和完整shooter字段。birth/pose仍pending，不偷设世界坐标或子弹命中。
- trace.cnBulletRuns.spawns输出子发射请求。真实父子弹测试同时接触：action顺序[3,2]，恰好1个101010002请求，父StopRunning后不再次发射，无直接damage event。
- A4命中生成/子弹落地结算仍未完成；A5源31帧own注入750(ConfigTStackElementParams)，其后37/43/49/55/61/67/73还有目标注入窗口。下一步继续父子发射请求闭包和A5印记，不把四次发射直接算四次伤害。
- 相关回归/构建/引用审计执行中，见a4-child-spawn-*.log，完整小玉目标active。

## 2026-09-22 A5八窗口与风印记已准入事件结算
- 上轮progress。来源fixture cn-xiaoyu-a5-program-2160028.json包含当前A5的8个目标注入窗口及750/751/752闭包；八个伤害事件经自动程序/当前父级倍率进入真实三值。
- actionLayer绑定可识别严格当前750 ConfigTStackElementParams为风印记获取请求，保留receipt/source/time/sequence；新的windGains编译把明确获准请求转换为既有team持有Buff（105 SPGETUP每层raw40），cap5。
- 发现关键未解问题：A5 ordinal8实际是ConfigInjectToTargetBehaviorV2Data而非KeyFrame；source toOwnInterval0/toOwnMaxCount1、31..32帧，现有V2执行器产生2个own receipt。直接加层得到2，与描述1冲突。没有修改预期为2或猜一次动作只给1；失败日志保留a5-wind-unresolved-double-receipt.log。Native StackElement.BeforeExecute5a55030/Combine5a55650反汇编已保存，尚未定位全部获取限制/own准入差异。
- 因此automaticWindMarks当前要求policy=admitted-acquisition-before-first-decay、initialWindCount0、duration<40000，并逐receipt admissionById布尔明确提供；缺任一准入拒绝，不静默加层。暂不能混wind消费/手工wind转移。窗口限定用于避免猜40秒衰减刷新；不能当完整印记状态机。
- 测试显式设置第一回执true、第二false仅验证已准入事件→1枚持有Buff，不是来源自动过滤的证明；同测试确认无准入时抛错、8个源hit、Buff值40、40000ms范围拒绝。cnWindMarkGains trace同时保留准入和拒绝请求。
- 下一步必须解决V2 own阶段到StackElement准入的真实限制，不能从描述或旧二测门禁推断；再接消费/衰减与完整普攻串。完整小玉目标active。

## 2026-09-22 V2空候选自身注入修复
- 上轮progress；本轮重核V2 InjectToTargets16c1ed0的完整控制流。16c2289检查m_localLockTargets(0x90).Count，<=0在16c228c跳至16c2ba4清理，绕过own循环。原createCnV2SingleTargetInjection无候选仍执行own，已修复为空候选不产生自身效果且不推进own间隔时间。
- 保留重要差别：localLockTargets非空、但m_entityDamagedRecord的目标间隔拒绝时，仍能到own阶段；不能把own粗暴改为targetAdmitted来消掉A5第二回执。现有连续两帧target冷却/own各一次测试保留。
- 新返回ownPhaseReached用于诊断；单目标候选无→有测试验证第一次无伤害/无own/clock保持-1，第二次能正常注入。显式布尔准入检查未被派生逻辑掩盖。
- A5描述1与当前2个own回执差异仍未解决；automaticWindMarks仍要求明确native admission，不放开自动加层、不用断言变化假装解决。
- 下一步检查StackElement Execute/Combine及外层元素合并准入，而非继续怀疑已核对的V2独立own循环；另可推进A4子弹链及其它角色资源模块。完整小玉目标active。

## 2026-09-22 风印记合并刷新与原生衰减更新
- 上轮progress；本轮排除将tag1001当一次性获取门槛：当前enum EElementTag.PlayerAllHeroes=1001，AliveElementSystem.CheckTeamElement59dc460负责向队伍/玩家转发。获取准入仍待完整绑定。
- 当前StackElement.Combine5a55650在5a55c25把m_currentInterval(0x258)设0。OnUpdate5a59100先将float delta转Q16累计，5a592c6调用1631440（已查cmp/setge，即>=）比较当前层disperseTime；当前风层每40s减1，计时清零。大delta也只执行一次衰减，不catch-up循环。源码证据wind-stack-combine.asm.txt、stack-decay-update.asm.txt、stack-decay-q16-ge.asm.txt。
- 新policy admitted-acquisition-with-decay-updates接收明确admitted的native更新(timeMs/sourceSequencePath/deltaSeconds)，与获取事件按源序合并；获准合并刷新计时，拒绝注入不刷新。初始仍0，消费仍不支持自动混入，不能当完整获取状态机。
- 复用既有mark持有命令，衰减到0实际清理队伍Buff。测试3层在40/120/160秒依次2/1/0（80秒单更新只减1），合并在30秒刷新后70秒才衰减，拒绝事件不影响计时。A5显式获准一枚后40秒native更新清理SPGETUP持有Buff。
- 3文件18项回归通过；补float32 delta转换后2文件14项复验通过；生产引用审计通过，最后构建执行中。日志wind-decay-*.log。全小玉未完成，自动获取准入及其它全动作/UI继续推进。

## 2026-09-22 风印记消费同步持有状态
- 上轮progress。本轮把已执行markConsumptions中的wind计数接入自动wind状态，同获取/衰减按native时间源序合并。消费数超过当时可用层数拒绝；不再允许消费伤害/回能发生后持有Buff仍保留旧层数。
- 复用已有消费事件编译器，状态减少在其源序位置产生holding转移，子伤害/回能在后续源序结算。无需另写一套超限公式，手工wind transitions仍禁止与自动状态混用。
- 当前StackElement.DecreaseLayer5a55fd0调用BaseElement.DecreaseLayer，再队伍同步/OnStackElementLayerChange，未如Combine重置0x258；已检查layer change函数，部分消费保留已有衰减计时。证据wind-stack-decrease.asm.txt、stack-layer-change.asm.txt。
- 生产测试A5已获准1枚，显式消费1后holding归零并清理Buff，1000ATK/零防御/M0场景生成400超限伤害及约.3能量；消费2拒绝。单位测试2层累计20s后消费1，40s时余下1层仍衰减，不被消费续期。
- 注意消费事件/已执行数量依然外部明确输入，并非A5自己具有该消费，也不等于E/Q/派生重击已经自动选择印记；获取admissionById缺口仍在。
- 相关回归/构建/引用审计执行中（wind-consumption-state-*.log），目标active。下一步接技能条件决定消费数、缘结转态/派生重击，另继续A4子弹闭包和产品层。

## 2026-09-22 当前单风消费效果自动选择数量
- 上轮progress；核对ConsumePackElement.CalculateConsumeCount5a211d0，5a21895先比持有层数>=consumeLayerNum，5a2191c保存持有量；正max在5a21957..5a21965封顶，非正max取min字段。当前101010210为Priority0、750单风、min/max1，后续叶799。
- 新windConsumeRequests接收当前consumeElement、执行时刻/源序、admitted及伤害上下文，不接受手写count。当前严格限定已核对101010210源模式/目标/叶，按同一wind库存0→不消费，>=1→消费1；未获准不执行，未泛化六弦/多元素/不同公式。
- adapter把来源own获取请求/持有状态先编译，再把resolvedConsumptions汇入原有mark事件/三值编译器，避免为自动消费另建计算器。与manual executed consumptions可按源序合并，但库存仍校验且手工wind transitions禁混。
- 生产验证有1层时无需给count即可消耗并生成400超限；请求发生于获取之前则不产生超限或回能，保留原8个A5伤害；admitted=false不消费。测试所用A5仅作为既有获取事件来源，消费请求是明确外部执行上下文，不声称A5本身消费风。
- 自动消费数量不等于自动技能触发。下一步把ConsumePack请求从真实触发效果/派生重击中发出，并接持有/获取限制与缘结状态。完整小玉目标active。
- 4文件回归/构建/引用审计执行中（wind-consume-request-*.log）。

## 2026-09-22 Q三个风消费窗口自动生成请求
- 上轮progress；当前101010210的直接引用在Q control10101013/form0 ordinal35/36/37，帧219/225/231，均KeyFrame own注入；不是本轮先前猜测的特殊重击直接来源。218/220六弦分支仍另待绑定。
- actionLayer绑定通过automaticWindConsumption.damageByActor为已发生的101010210 own receipt自动生成请求，继承actor/action/time/源序，数量继续由共享wind状态读取源min/max决定。不再为这些窗口手写windConsumeRequests触发时间。
- 当前source fixture cn-xiaoyu-q-wind-windows-2160028.json保存实际三窗口/消费对象；组件测试以自动动作时钟生成3个own receipt，明确2个此前获准gain时，前两请求各耗1，第三因空库存不产生消费包。缺overlimit上下文拒绝。
- 测试仅消费窗口组件，未越过compileCnProject对Q非零SP的限制；不声称Q完整伤害、100SP消耗、起手清缘结/结缘或动作合法性已验收。下一步应优先Q/E能量前置与完整源动作合同、获取准入，完整小玉仍active。
- 4文件26项回归、构建、生产引用审计通过；测试改为自动时钟后Q单文件复验通过。日志q-wind-window-*.log，未做全量/整角验收。

## 2026-09-22 Q来源基础SP消耗与十二普通伤害窗口
- 上轮progress；compileCnProject在显式actionCosts.policy=source-base-sp-cost时接源skill_level.spCost，保存nativeSpCost；普通spCost仍0避免旧引擎重复扣除。未选该策略时非零消耗技能仍拒绝，后续派生重编译继承同策略。
- adapter自动生成动作开始时的独立负SP包，源身份为当前skill_level行；注册到同一三值状态投影，按实时selfEnergy检查足额，不足时整次simulate抛错、不给有效结果（不是已实现跳过技能继续模拟）。此前已结算回能可满足消耗，不只看initialEnergy。
- 策略明确只用表内基础消耗，未实现减耗等修正或宣称native扣费阶段逐位校准；计算trace标cn-source-base-cost-policy并记录policy/amount。普通hit SP规则不变。
- 实际Q源spCost100：初始100→0且仅扣一次，99报错；99在开始前+1后可支付。current Q全12个目标伤害窗口fixture cn-xiaoyu-q-hit-windows-2160028.json，在1000ATK/零防御/无暴击场景，lv1合计7600、lv12合计15960，能量不足同样拒绝完整窗口run。
- 只验收Q普通目标伤害窗口+基础成本，6个own ConsumePack引用仍在unhandled（未开启自动消费上下文），起手清计数/进入结缘/全部状态与前置还未完整接通；不称完整Q/整角。
- 4文件22项回归通过，最后cost trace标识调整后的单文件复验/构建/引用审计执行中（action-cost-*.log）。下一步接Q own起手状态与光/风消费，继续E/重击资源状态与UI；目标active。

## 2026-09-22 Q第1帧攻击力被动参与结算
- 上轮progress。本轮明确名称/时序：旧cn-xiaoyu-burst-own-start fixture实际control10101010/form2（派生重击），不是Q。当前Q control10101013：ordinal54在1帧注入207和221；264帧182清旧爆发，272帧129进入新爆发。不能把Q所有状态提前到Start0。
- 新cnActorPropertyEffects沿用同一native公式求值器，从当前207读取120005公式、8秒、Overlying4与上限4；公式按grade>1选T1200，否则F400，再/10000。own回执经automaticActorProperties进入既有effectTimeline的动态ATK百分比，影响真实伤害。当前只支持严格207子集，其它属性效果仍unhandled。
- 来源fixture cn-xiaoyu-atk-passive-2160028.json来自现有当前effects/公式bundle，包含221伴随对象供完整引用检查；221四弦补光尚未执行，测试保持其unhandled。
- Q源码12普通窗口在1000ATK/零防御/技能1级，未启用该被动7600，启用零弦一次4%后7904，二弦一次12%后8512；补grade上下文一致。8秒到期前有Buff、到期后清除。仅1次Q被动与当前通用堆叠框架，未据此宣称整角所有被动/培养已完成。
- 相关3文件回归/构建/引用审计执行中（q-atk-passive-*.log）。下一步Q264清理和272结缘buff子效果闭包、光/风消费、E/重击及产品层；目标active。

## 2026-09-22 与君结缘父Buff的三个技能索引子效果
- 上轮progress；新增cnBuffSkillIndices，绑定当前129 Block5/10000ms父Buff的116/140/154三个无条件SwitchSkillIndex子效果到既有索引状态机。重击10101010→2、普攻10101001→1、特殊重击10101042→1；availability仍显式。
- 接automaticBuffSkillIndices开关，从真实own回执派生应用；父Buff有效期间重复应用按Block不刷新；父驱散或源码时长到期生成子remove-source，使用既有Reset写0语义。父先驱散后重新施加不残留旧到期事件；窗口外expiry只记scheduled，不能当已执行清除。
- 当前仅子索引生命周期，不是完整Buff：208免疫、225超限强度、213/216/224培养效果及notDel两个750风注入仍在cnBuffSkillIndices.unhandled（7项）。父记录明确apply-partial，不能根据父不再出现在cnUnhandledActionEffects就声称完整实现。
- 真实Q272帧129指令在原生SP基础策略+十二普通窗口场景执行，三个索引apply[2,1,1]后expire reset[0,0,0]进入trace；独立测试Block与驱散后重建。当前自动动作模板尚未按这些索引动态选形态，因此不声称后续强化动作自动路由已完成。
- 下一步应将索引接后续动作形态选择、处理父Buff其它必要子效果和Q264旧状态清理，再收口整体产品输入。完整小玉目标active。
- 相关4文件回归/构建/引用审计执行中（bond-index-*.log）。

## 2026-09-22 结缘超限强度子效果参与生命周期与伤害
- 上轮progress。cnBuffSkillIndices扩展处理129父Buff的225子效果：当前attribute229、calculateType2、formula3/A2500、time-1、Cover3，按既有动态百分比单位生成+25%超限强度。
- 属性子效果同父Block应用、到期与驱散生命周期，清理时移除与该父实例绑定的属性贡献。父被驱散后重新施加，不让旧到期删除新贡献；同现有技能索引清理一起执行。
- Q真实272帧父Buff应用进入同一三值适配器。明确探针场景ATK1000/基础M400/0防御，超限探针在结缘前4400、结缘内5400、结束后4400，验证不是把25%强度直接当25%独立伤害。
- 未处理子效果从7降到6（208免疫、213/216/224培养效果及两次持久风注入）。标记仍apply-partial，自动后续形态路由和完整结缘尚未完成。
- 4文件11项回归、构建、生产引用审计通过（bond-mastery-*.log）。下一步Q264清理与剩余必要子效果、状态驱动的后续形态选择；目标active，未做全量/整角验收。

## 2026-09-22 一弦结缘通用增伤条件
- 上轮progress；cnBuffSkillIndices增加当前213属性子效果：attr21/dynamicExtra/raw2000/Cover/随父生命周期。必须提供gradeByActor与当前120001条件程序，使用既有native公式求值器读取self hero grade，不硬编码直接绕过公式。
- grade0条件不通过时记child-condition并不施加；grade1通过时+20%通用增伤，与225超限强度共同生效。未提供grade仍保留213为unhandled；提供grade但缺公式拒绝。224带[307]的六弦专属标签未混用为全伤增幅。
- 源formula120001从当前公式bundle追加到bond fixture。测试grade0/1、到期移除；Q场景明确M400/ATK1000/零防御的超限探针，结缘内无一弦5400，有一弦6480，结缘前后4400。
- 显式grade绑定时未处理子项从6降为5（免疫、四弦周期、六弦专属及两风注入）；仍apply-partial，自动形态路由和全培养尚未完成。
- 3文件9项回归、构建、生产引用审计通过（bond-grade-*.log）。下一步状态驱动形态、Q旧状态清理和剩余子效果；完整小玉目标active。

## 2026-09-22 状态驱动后续动作形态路由
- 上轮progress；automaticActionPrograms.formRouting=skill-index-state按动作开始时间重放此前已选择程序的own回执，复用actionLayer/驱散/父Buff子索引及cnSkillIndexState，选择同owner/skill的对应form模板。模板controlId必须匹配实际skill_level.subSkillId，不静默回退form0。
- 当前限定按时间非重叠动作，重叠场景明确拒绝；actionExecutionPlan跳过的动作不进入重放，不影响后续形态。手工源索引事件仍按现有source-order规则参与。
- 连击派生动作保留桥显式targetSkillIndex优先，不能被目标技能的默认索引0覆盖；expandCnBridgeSuccessors每轮重编译保留已生成derivations供下一轮路由。trace formSelections区分skill-index-state/bridge-request来源。
- 新current fixture cn-xiaoyu-q-normal-forms-2160028.json与生产测试：普攻Q前form0/1hit，Q272帧结缘后普攻form1/9个所选源窗口，过期后form0/1hit；缺form1模板报错。Q被跳过时后续仍form0，重叠拒绝。既有A1→A2→A3加入路由后派生索引来源仍正确。
- 这是已支持索引事件驱动的形态选择，不覆盖所有条件触发/取消/背景并发，也未提高整角runtimeReady；父Buff其它子效果、印记准入、完整培养及UI仍未完成。
- 4文件12项回归、构建、生产引用审计通过（form-routing-*.log）。下一步Q264父状态驱散与完整实际连段、E/重击/缘结入口及产品配置，目标active。

## 2026-09-22 Q264旧状态清理与再次结缘
- 上轮progress；当前Q182源是SpecificElement/DispelExist/AllLayer，destroySelf=1，与旧重击117的-1不同。核对已有immune-dispel.asm.txt：AllLayer分支5a3d6ff..5a3d7ad遍历全部选中对象，循环完5a3d7ef才减m_destoryCount，归0在5a3d800 Free自身；不是只驱散一个对象。
- compileCnCounterDispels扩展支持明确的-1或1，journal补disposedAfterSweep；不泛化其它次数或持续免疫模式。父129仍由已接父子生命周期处理已支持部分，其余子效果继续unhandled。
- 更新当前Q/form路由fixture，纳入真实ordinal52/frame264/182以及113源；与272帧129共同执行。连续两Q测试使用明确测试回能包补足第二次成本：第二Q清旧父状态后重建，超过第一父原expiry时普攻仍form1，到第二父expiry后form0。两个Q都有清理执行记录，只有第二次实际关闭旧父。
- 当前是已支持父子效果和非重叠动作的刷新验收，不代表全部Q触发/冻结时序及六弦/四弦效果完整。下一步继续其余子效果、印记自动获取与完整动作/产品入口，目标active。
- 相关回归/构建/引用审计执行中（q-state-refresh-*.log）。

## 2026-09-22 六弦结缘Overdrive标签增伤
- 上轮progress；当前224为attr21/dynamicExtra/raw3000，条件120001按源L6判断，defaultPropertyTags=[307]。已接父Buff属性子生命周期；不把带标签效果变成所有伤害的增幅。
- 当前dump同时确认EBattlePropertyTag.Overdrive=307（非同数值的EBattlePropertyType.KIBO_COST_INIT），使用已有属性tag匹配器。命中propertyTags仍要求显式绑定，本轮没有只凭伤害名称/模式猜标签。
- 单元覆盖grade0/1/5/6条件与到期清除；明确grade时未处理从5降4。生产Q父状态探针：ATK1000/M400/0防御，六弦结缘内带307的超限为8100（强度提升后5400，再同增伤池+20%+30%），前后4400；普通303标签/普通模式探针400基础仅变480，未获得专属30%。
- 未提供grade时213/224继续unhandled；缺必要命中标签仍报错而非默认应用。当前仍未覆盖四弦周期、免疫/缘结计数阻止、两次风注入及完整印记准入，不称六弦全部完成。
- 相关4文件回归/构建/引用审计执行中（bond-overdrive-*.log）。下一步补命中标签自动来源绑定与剩余结缘子效果，完整小玉目标active。

## 2026-09-22 当前元素types自动绑定伤害查询标签
- 上轮progress；本轮核对BaseElement.ParseBase<ConfigTDamageElementParams>6a819b0：清m_tags(0x170)，调用get_types3401810逐项加入；GetAliveValue5c6b6a0经IFormulaElement slot8取tags传属性查询。source evidence damage-parse-base.asm.txt/tagged-property-query.asm.txt；另查SkillTags provider1a74520读取skillsub_logic，不能把技能tag数字1/2直接当300/301。
- targetInjections.propertyTagSource=element-types从当前伤害对象types拷贝标签；markPropertyTags={source:element-types,objects}对每个真实伤害叶做复合身份/类型值检查后绑定。缺来源/冲突手填标签拒绝，不凭mode自动拼307。source-property-tags计算trace保留来源与数组。
- 当前796风超限types=[22,32,43,307]，火周期197=[22,31]、光持有951=[22,38]，后两虽走超限公式也不应仅凭mode加307。普通Q165 types原样[22,31,303]（与其风属性字段不一致，保留原始声明而非擅改32）；其它可能运行时追加标签仍不在此静态绑定保证内。
- 测试六弦Q普通目标注入不手填propertyTags即正确过滤；风消费叶自动307后超限探针8100。源火周期不人为增加307；缺源及手填/自动冲突拒绝。没有改变原手工标签路径。
- 相关4文件回归/构建/引用审计执行中（source-property-tags-*.log）。下一步剩余结缘周期/免疫子效果、印记准入和完整技能/产品入口，完整小玉目标active。
## 2026-09-22 结缘四弦周期SP
父129的216时间触发器和217直接回能叶已进入同一无头生产核心，每次3 SP，不受回能增益影响、不共享；按显式Q16更新流运行，随父状态终止。当前没有自动恢复首次更新时点，不称完整四弦或整角完成。详细状态和验证见work/cb3-cn-0306/xiaoyu-101010/STATE.md。
## 2026-09-22 自动结缘计时
bondTimers可选{policy:'stationary-unscaled-reference',stepMs:20}，按实际父状态自动生成回能更新，完整结缘参考场景10次/30 SP。无需手填父ID或更新流；同帧动作先、全局毫秒网格、不缩放/冻结为明确参考假设。详细状态见xiaoyu-101010/STATE.md，完整小玉仍未验收。
## 2026-09-22 结缘免疫叠层
当前129→208对115新注入的免疫已接生产层数编译，保留已有层，按父到期/驱散恢复；来源和被拒注入保留journal。当前形态预编译未自动消费完整计数阈值，继续实现时须复用该窗口与层数编译器。详情及验证见xiaoyu-101010/STATE.md和bond-immunity日志，整角未完成。
## 2026-09-22 结缘持久风注入
当前129 notDelElementDataList两次750独立注入已生成并进入共享风状态；开启automaticWindMarks即启用，仍需admissionById明确准入。父结束不删除风，Block不重复注入。没有解决A5重复回执准入。详见xiaoyu-101010/STATE.md及bond-wind日志，整角未验收。
## 2026-09-22 生产阈值触发绑定
counterTriggers已在生产核心读取共享层数时间轴，输出源请求与明确pendingExecutions到cnCounterTriggers；95/100阈值及结缘免疫交互已测。实际派生执行仍待114的SingleLayer驱散分支和动作展开接通，不能将待执行请求计为伤害。细节见xiaoyu-101010/STATE.md。
## 2026-09-22 阈值触发旧索引清理
当前118→114→113清理可由counterTriggers.executeIndexDispel启用，先清右滑索引再解析form2；仅支持当前A200、唯一Cover索引源，不泛化SingleLayer。派生cast仍pending，详见xiaoyu-101010/STATE.md。
## 2026-09-22 满层重击动作展开
counterTriggers.successors将实际满层cast展开为项目动作，截断前置动作、保持源序、重编译复核。生产测试现可自动执行形态2五个伤害窗口和开场117清层/129结缘，不再仅pending请求；监听输入与duration/level仍明确，整角未验收。详情xiaoyu-101010/STATE.md。
## 2026-09-22 重击短时阈值监听器
确认118监听AfterGetElement(10)，自身持续100ms，由重击0/73帧注入。新增listenerSource=action-own-receipts自动监听生命周期，事件输入仍明确；不能把此前长时组件监听当真实重击时窗。详细状态及待查派发顺序见xiaoyu-101010/STATE.md。
## 2026-09-22 原生事件冷却重置
已核对EventTriggerHandler.OnReset将LastTriggerTime写-1秒；自动监听可用cooldownInitialization=native-reset去掉手填初值，并保留显式恢复状态模式。AfterGetElement派发点已找到，自身监听登记顺序未完全证实，未自动伪造事件。详见xiaoyu-101010/STATE.md。
## 2026-09-22 自身监听获取事件自动生成
已证明Execute/登记先于AfterGetElement，新增eventSource=listener-acquisition，从118动作应用自动产生event10。生产重击第73帧满层→清索引→形态2五个伤害事件通过，无需手填监听/事件/冷却。前置层数仍测试输入，完整循环未完成。详见xiaoyu-101010/STATE.md。
## 2026-09-22 真实重击回执攒层至爆发
两段重击来源回执代替手工叠层，实际形态0→1→2并触发爆发；参考随机种子可复现且明确标记，非客户端PRNG复刻。右滑114清索引已接动作binder与预编译；全动作/培养/工作台仍未完成。详情xiaoyu-101010/STATE.md。
## 2026-09-22 开场满层接替
开场满层可保留零时长触发来源动作，在同刻展开爆发重击；已修复通用时间轴与占用诊断把此来源抬到1ms造成的误拦截。正常零时长输入仍拒绝，最终触发重验不跳过。详情xiaoyu-101010/STATE.md。
## 2026-09-22 按动作选择派生
counter successors支持sourceActionId，自动寻找该动作首次实际成功触发，不再要求客户端ordinal组成的eventId。两种选择路径三值结果一致，自然重击/爆发连续场景补入三次真实207攻击被动并验证实际增伤。详见xiaoyu-101010/STATE.md，整角未完成。
## 2026-09-22 E基础命中
当前E八个KeyFrame命中及1/12级覆盖进入生产核心，ATK1000零防御基础3000/6300通过。模板可用source-injections选择源注入指令，209光印记消耗/位移等仍未完整接通，不称完整E或整角完成。详情xiaoyu-101010/STATE.md。
## 2026-09-22 E光消耗
209实际回执已按光库存消费1层，接997超限和996真实伤害及最终扣血；库存来自明确markTransitions，耗尽截断周期窗口。无光/1层光生产场景通过，光获取221和多层周期原生顺序仍待做。详见xiaoyu-101010/STATE.md。
## 2026-09-22 光tick实时库存
显式ticks+countsFromState模式按源序读取E消费前后实时光层数，支持剩余正层和同帧前后结算；2层→1层周期20/10及耗尽0验证通过。tick生成/相位仍未自动恢复，详见xiaoyu-101010/STATE.md，整角未完成。
## 2026-09-22 四弦Q光获取
221源Buff的grade>=4条件和持久950注入已从Q自身回执自动编译，进入E共享光库存；最终准入仍明确。四弦获取消费/三弦不获取/拒绝准入测试通过，短Q窗口组件验收不等于完整合法Q→E轴。详情xiaoyu-101010/STATE.md。
## 2026-09-22 光持有机制重要纠正
原生StackElement确认光持有由AfterDamage触发，5秒只刷新触发资格，非固定周期自动伤害。新回调调度接实际扣血；旧固定间隔默认拒绝，仅显式reference策略保留。此前固定光tick时序结论需重算，E基础/消费公式不变。证据与影响见xiaoyu-101010/STATE.md。
## 2026-09-22 光附加命中结算回调
无盾普通实际扣血参考策略已从afterApply自动生成光AfterDamage，source ignoreDamageEvent过滤、库存/ready决定951候选是否结算。首击附加10及禁止重复通过；updates仍明确，跨盾/特殊伤害/合并实例尚未覆盖。详见xiaoyu-101010/STATE.md。
## 2026-09-22 光合并计时
当前Combine只重置衰减计时，不重置附加命中ready/interval；生产参考回调窗口已支持已有光加层并保持触发状态。耗尽后重建仍需独立实例，详情xiaoyu-101010/STATE.md，整角未完成。
## 2026-09-22 光多实例回调
lightAfterDamage支持多实例窗口，独立更新游标/ready/去重状态，重新获得不会继承旧实例资格。两次E耗尽场景各触发一次附加命中、总7420通过；重叠窗口拒绝。初始状态和窗口仍明确，整角未验收。
## 2026-09-22 光实例同帧交接
新增endSourceSequencePath使同毫秒新旧光实例按源序交接，候选伤害只归属一个实例，数组顺序不影响结果。缺明确边界仍拒绝；窗口/初始状态自动导出仍待接。详见xiaoyu-101010/STATE.md。
## 2026-09-22 自动光实例窗口
automaticLightAfterDamage从获取/耗尽状态自动建关实例、保留同帧源序，减少手写窗口。四弦Q获取到E附加/消耗链与两次重建场景已验证；初值/updates和最终准入仍明确，完整小玉未完成。详见xiaoyu-101010/STATE.md。
## 2026-09-22 光参考更新自动生成
光实例可自动生成不缩放的参考更新步长，仍只在实际AfterDamage回调时造成附加伤害。相隔20秒两E验证中间等待无伤害、下一次攻击可触发；初值/准入及原生冻结时钟未全部接通。详见xiaoyu-101010/STATE.md。
## 2026-09-22 光逐层衰减
光库存已接当前950的40秒衰减，与E消费/自动实例共享源序；部分消费不重置衰减，耗尽自动关实例。长轴E出手前光已过期时无附加伤害。原生updates仍明确，详见xiaoyu-101010/STATE.md，整角未完成。
## 2026-09-22 光衰减自动参考更新
光40秒衰减可从参考stepMs自动生成更新并逐步Q16累计，准入获取刷新、拒绝获取不刷新、部分消费不刷新。长轴E按实际库存结算；参考量化边界不强改为墙钟40秒。详情xiaoyu-101010/STATE.md，整角未完成。
## 2026-09-22 完整Q注入窗口后E集成
Q运行9秒覆盖已知动画/桥窗口，9.5秒E；开启已接被动/结缘/回能/风光机制，Q12个和E8个正常伤害事件通过。Q自己后半段消耗四弦送的光，随后E不能默认还有该层；此前短Q组件场景不可用于此推断。41对象当前Q来源fixture及详情见xiaoyu-101010/STATE.md，整角未验收。
## 2026-09-22 Q/E冻结反馈
当前Q/E双方冻结源接完整窗口生产场景，8次请求接受，12/8基础命中不重复且时点确实推迟。新增automaticActionPrograms组级freezeFeedback减少重复绑定。光/回能仍明确参考时钟，其它位移/状态未全接。详情xiaoyu-101010/STATE.md。
## 2026-09-22 角色定弦条件统一入口
CN显式面板允许仅grade的cultivation配置，通过actorGradeSource统一进入生产/预编译条件，避免两份定弦漂移。全等级突破属性及工作台仍未完成。详情xiaoyu-101010/STATE.md。
## 2026-09-22 定弦默认接线
actor.cultivation.grade现在默认成为已接条件来源，无需actorGradeSource开关或手填自身伤害来源上下文；冲突、部分缺值拒绝，原输入不改。完整Q→E三值与旧手填方案一致，完整培养面板仍未完成。
## 2026-09-22 基础超限强度与削韧值
已将native-actor-base确认的229/230接生产超限伤害及削韧输入，1/50级来源值与最终整数结果验证。手工混用拒绝，仍为零rank/grade/break基础组件范围，完整培养未完成。详情xiaoyu-101010/STATE.md。
## 2026-09-22 基础暴击属性
native-actor-base可自动提供普通伤害暴击率/暴伤，正确将原始7/8转概率和倍率，随机样本仍明确。1/50级最终伤害及概率边界验证通过，完整培养面板尚未完成。
## 2026-09-22 当前等级范围目录
已补完整1..100级来源，CN catalog可输出小玉各阶段50..100等级上限与来源行。100级曲线引用1006095，不能按ID规律猜。目录保持source-extracted，非零突破完整面板仍未就绪；详情xiaoyu-101010/STATE.md。
## 2026-09-22 安装热更与核心基线不一致
当前安装最新raw包2243147/default包2230156；既有计算核心2160028测试结果只能证明旧基线。新接续work/cb3-cn-2243147/STATE.md，已逐字节验证14份培养Lua未变，其它依赖仍待diff。client:probe漏看Data/.res热更目录的问题已复现，下一步修正选择及payload解析，之后迁移小玉来源。
## 2026-09-22 热更探查已修复
client:probe现能正确选raw2243147/default2230156并从热更与内置目录取对应payload，实机两包索引无issues。118项Python测试、构建通过。最新索引与下一步见work/cb3-cn-2243147/STATE.md；战斗核心尚未迁移。
## 2026-09-22 小玉热更依赖diff
当前2243147表资源重新解码/导出完成：2387表零失败、2380表同行值；AzurConfig/SOData与2160028逐字节相同，13张核心战斗/培养表不变。详见work/cb3-cn-2243147/SOURCE_DIFF.md与STATE.md；核心版本身份和当前源集成仍需迁移，不能称完整小玉已完成。
## 2026-09-22 热更数据身份与机制profile
CN gameData.sourceSnapshot描述实际dataBuild/packageBuilds与所用mechanicsBuild；编译/角色/动作/trace保留两套身份，sourceSnapshotId冲突拒绝。当前2243147英雄/技能行已复跑Q→E及冻结并与基线三值一致；默认工作台尚未整体迁移，整角未完成。见work/cb3-cn-2243147/STATE.md。
## 2026-09-22 当前来源标签防丢失
新bundle声明sourceSnapshotId时必须附快照，不能静默退回无来源的旧profile输入；一致性校验保留各包不同版本和旧无标签兼容。详情work/cb3-cn-2243147/STATE.md；整角未完成。
## 2026-09-23 CN独立命令行运行
npm run client:simulate现可直接运行CN标准JSON合同，调用同一生产核心，输出版本身份、三值trace和未处理摘要；当前源E示例实跑8次命中/3000伤害。说明work/cb3-cn-2243147/HEADLESS_RUN.md。无头入口可用不代表全部小玉/工作台完成。
## 2026-09-23 可运行Q→E与紧凑报告
当前源Q→E CLI实跑13534伤害、Q12/E8命中、8冻结，输入与报告见work/cb3-cn-2243147/HEADLESS_RUN.md。CLI默认改紧凑结果报告，避免重复源码导致474MB及字符串上限；保留完整输入复跑、三值实际变化与未处理来源，整角尚未完成。
## 2026-09-23 报告覆盖范围可见
紧凑CLI报告新增instructionCoverage及遗漏的攒层/触发/驱散/子弹诊断，区分未选择指令与所选但未处理。当前Q23/78、E10/38，总伤害仍13534；这些数字不等于已完成比例。完整小玉验收继续。
## 2026-09-23 源Buff生命周期接入
Q/E的510xxx源Buff已有创建/覆盖/到期状态，重复不叠加，伤害保持13534。表现和通知事件未完成仍列unhandled，不能仅因状态已跟踪就清空诊断。详情work/cb3-cn-2243147/STATE.md。
## 2026-09-23 源Buff获取事件
已支持的Buff生命周期可生成AfterGet事件，supported-own-acquisitions策略将其路由到现有满层监听器；测试证明后续获取能触发已攒满的计数。其它通知/表现仍未完成，CLI保留事件与诊断。
## 2026-09-23 跳过源输入清理
CN手工程序与自身/目标回执现在在解析前按执行计划剔除，避免跳过动作留下Buff或已生效诊断；skippedSourceInputs单独可追溯。Q→E数值不变，完整小玉未验收。
## 2026-09-23 工作台CN报告预览
工作台现有导入/拖放入口支持CN紧凑报告，显示版本/三值阶梯曲线/事件游标/覆盖及未处理项，不覆盖项目。10项测试及dist浏览器实测通过，证据work/cb3-cn-2243147/workbench-report-preview-v2.png。此为结果查看入口，不是完整CN动作编辑器或整角验收完成。
## 2026-09-23 三测报告逐事件核对
工作台报告可随游标显示实际前后值与同刻效果记录，中文标题/原始字段并存；验证4680ms光消费和结缘/冻结显示。仅结果核对，不认定同刻即因果；完整编辑和小玉验收仍未完成。
## 2026-09-23 工作台CN输入重算
现有导入入口支持单角色CN输入envelope，经worker调用生产核心重算，再打开共享报告；可取消且不覆盖旧项目。真实浏览器Q→E重算HP86466与CLI一致，取消测试通过。原生项目编辑转换及整角机制仍未完成，详情work/cb3-cn-2243147/STATE.md。
## 2026-09-23 导入切换竞态修复
工作台按最新文件选择保留结果，慢文件/旧worker不再覆盖后选内容；取消和卸载均使旧任务失效。13项回归及生产页面替换测试通过，整角仍未完成。
## 2026-09-23 培养装配入口新证据
当前gameTpl明确区分talent_rank与hero_rank，旧Lua不可直接替代新表累加。已定位PlayerModule.HeroData到GameUtil.PackHeroAttrModules的原生协议模块装配链，详见work/cb3-cn-2243147/CULTIVATION_ASSEMBLY.md；完整培养尚未还原。
## 2026-09-23 协议属性单位与归组
已核对FightAttr打包的float32、特定属性缩放、基础/percent/extra分桶与battle_info归组，并定位最终Normalize步骤。完整模块面板尚未实现，不能套用表属性串单位。证据work/cb3-cn-2243147/CULTIVATION_ASSEMBLY.md。
## 2026-09-23 战斗/显示属性缩放区分
原生证据确认Normalize为条件缩放而非取整；战斗打包已缩放，不能再执行显示端Normalize。isBattle模式跳过元素模块7，详见work/cb3-cn-2243147/CULTIVATION_ASSEMBLY.md。完整突破模块来源与整角仍未完成。

## 2026-09-23 协议属性进入无头扣血
已支持显式协议模块的基础/百分比/额外值及技能mainAttr装配，排除战斗元素模块7，ATK接通生产伤害。报告保留属性来源与合并日志，避免独立装备重复计入。9项相关核心测试与1项报告测试通过；完整培养选项生成模块及完整小玉仍未完成。用法见work/cb3-cn-2243147/HEADLESS_RUN.md。

## 2026-09-23 协议精通、削韧与精度修订
已从真实ResetHeroAttr写入链核实三桶各自转MyFloat，再定点乘加，修复协议ATK的单次末端转换。协议精通与削韧基础值接入生产结算，相关测试产生248超限伤害/94削韧。暴击比例模式与培养选项生成模块仍未完成；证据及验证见work/cb3-cn-2243147/STATE.md。

## 2026-09-23 协议暴击进入生产伤害
已核实并接入协议暴击率/暴伤不同的原生比例读取方式，criticalStatsSource=protocol-attributes可配合显式随机样本计算普通伤害。边界样本及非整倍率测试通过；完整培养模块生成和整角动作验收仍未完成。详情work/cb3-cn-2243147/STATE.md。

## 2026-09-23 A4子弹派生执行
主计算流程支持按显式场景模板继续执行派生子弹；真实A4父弹生成101010002后可产生101010107伤害注入，不再停在发射请求。增加固定球形碰撞与常量速度参考，碰撞掩码按显式目标类型筛选。22项相关测试通过；A4完整四发扣血验收仍待完成，详情work/cb3-cn-2243147/STATE.md。

## 2026-09-23 A4四发进入最终扣血
新增可复跑的xiaoyu-a4-level-1/12-input.json。当前源程序四次发射经父子弹与等级绑定扣血，ATK1000/零防御/不暴击时800与1680总伤害，20项相关测试和CLI验证通过。父弹接触条件为显式参考假设，子弹有球形目标筛选；只选择4/31指令，不代表A4全部行为或完整小玉验收。

## 2026-09-23 增强A4注入窗口与冻结
普通A4补510003自身Buff生命周期，增强A4新增12段伤害与来源冻结反馈。参考面板等级1/12分别1600/3360，最后段1840ms；28项相关测试通过。增强形态为显式参考选择，55帧独立技能及Q→A4实际衔接仍未接入，不作为完整增强A4验收。

## 2026-09-23 A4尾段独立实例证据修订
原生Start表明55帧创建当前技能独立实例，后八段标记independentUse。现已生成可追踪创建请求并在报告标明instancePending；此前1840ms尾段时序仅是主时钟参考，不能作为真实取消/冻结验收。独立实体创建、筛选和生命周期继续实施，不能再理解为额外释放另一招。

## 2026-09-23 独立实例来源筛选
已核实普通实例排除independentUse，独立实例按标记和group筛选；增强A4请求现明确列出40..47八条尾段指令。异步创建还有独立实体初始化、owner/target绑定与启动回调，仍待执行实现，不能把请求或参考尾段当成实例已运行。

## 2026-09-23 A4独立尾段参考执行
固定面板、预加载单动作场景已实际分离增强A4后八段：1000ms结束主动作仍续打，900ms创建前结束则没有尾段，无重复伤害。新xiaoyu-a4-independent-level-1/12-input.json可复跑，伤害1600/3360；动态快照、多动作共享冻结及完整实体销毁仍未完成。

## 2026-09-23 独立实例完成状态
报告现区分“已选尾段指令完成”和“实体销毁待验收”，场景提前结束不会记成正常完成。原生实体销毁依赖skillState归零，仍需核实该状态转换；5项A4回归通过，固定面板数值不变。

## 2026-09-23 独立A4停止帧
已按原生SetupFrameCount接入增强A4的270帧总长，在269帧停止参考时钟，区别于100帧尾段结束。11项回归和6s场景CLI验证无重复伤害。实际实体移除更新顺序仍待核验，报告不伪造销毁时刻。

## 2026-09-27 当前阶段：可视化排轴优先路线重定向（规划，未实现/未产品验收）
用户将主线调整为先在唯一 Workbench 完成三测选择配置→可视化动作编排→保存恢复→可视化复盘，之后补完整数值计算。历史 M10/M11/M12、44 小时客户端接入与搜索/签收流水原样保留为既有证据，不再作为三测页面编辑准入；三测已实现的 CLI/无头核心、导入重算/只读报告保留，未覆盖的机制不伪造。
当前实际工作树 `master@7fa42dc0061f1e6b825c3e69e64d168dfde6d067` 有大量未提交 CN 实现；既有 Workbench 选择/拖拽/历史/项目 v17/播放主链依然消费二测项目，CN 只接收外部构造的 envelope，不可称已完成页面 CN 编辑闭环。参考上游 Endaxis main 已 fast-forward 至 `13b6905ca767579f018512de1f1fa646a375a0cc`，只借流程/架构，不借游戏数据和公式。现阶段文档详见 `work/visual-first-replan/{DIFF_REPORT,ROADMAP,STATE}.md`；本次仅改文档，没有新增 schema、功能、测试或新的浏览器证据。
**下一最小实施任务**：先在当前 Workbench 显式区分三测页面模式及“可编辑/合法性证据/计算支持”提示，复用既有配置选择和 `project.actions` 的单条动作视觉编辑，保证选择→插入/拖移→保存→重载可回放；若真实 CN 目录/时序不足，明确“未计算/待确认”，不得调用二测模拟结果冒充 CN。针对适用真实输入逐步补 UI 原生 envelope 适配器，而不是先实现整角计算或新编辑器。下一任务应先建立当前源码的 targeted 测试/构建与真实页面桌面/窄屏基线；本次并未复验它们。

## 2026-09-27 P0-A 单角色规划实施记录（待独立复核）
在唯一 Workbench 中新增显式「进入三测规划（空方案）」模式，目录数据层只投影 fixture `cn-xiaoyu-current-source-2243147.json` 的 hero:101010 涂山小玉及 skillId 10101012 落花影（其 origins=hero-entry/input-candidate/skillList tokenIndex=1，controlId=10101012）；fixture 实测是四条 skills、四个唯一 skillId，前需求“8条”笔误。来源 dataBuild2243147、mechanicsBuild2160028、default_package2230156，其余 raw_*2243147；绝不把 BWiki seed 的同名 skillId 当当前来源。规划 UI 分开显示编辑可用、合法性未验证/时序待确认、数值未计算；规划长度30f仅用于编辑落点，不是客户端真实时序。模拟入口禁用，旧二测路径及三测无头报告导入保留。已实现草稿v18按方案存 cnPlanning，旧v17默认legacy；项目 JSON/分享/PNG payload/预设共用快照（详 DATA_STRUCTURE_CHANGES.md）。需实际浏览器桌面及窄屏验证拖移/取消/保存/刷新/JSON回载，当前代码不得宣称完整小玉或任何规划数值结果。验证状态和既有WIP边界见 work/visual-p0a/BASELINE.md 与后续验证记录。

## 2026-10-04 当前目标与进度重新整理

- 当前主线：唯一Workbench上的三测选择配置→可视动作编排→保存恢复→可视复盘，随后深化合法性与数值；最终仍要由用户配置和动作轴自动生成同一核心的运行输入。完整小玉未完成，正式优化暂缓。
- P0-A已实现：小玉/落花影单动作规划、拖移和取消、v18草稿兼容v17及JSON回载。09-27隔离dist报告为桌面1440/窄屏390两项测试通过，`trialReady=false`；166项合同定向、构建及引用审计有既有记录。独立复核、完整发布验收仍待完成，不再沿用早期“尚无页面验证”的描述。规划30f不代表真实时序，仍未验证合法性、未计算数值。
- 计算底座已有CN CLI、页面导入重算与报告；小玉Q/E、结缘、印记、重击、A4及协议属性为已实现子集。A4独立实例固定面板单动作参考可继续尾段并停在269帧，但真实实体销毁、多动作共享冻结、动态快照、A5自动准入、完整培养/装备及编辑项目自动编译未完成；单个样本不等于整角完成。
- **新增版本核对**：本轮直接列出 `C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/.res/<package>/ManifestFiles`，default/raw_base/raw_nostreaming/raw_streaming/static五个包的清单文件名均为2302423。源码 `src/data/cnCurrentPlanningCatalog.js` 仍绑定2243147/2230156/2160028。这里只确认清单与代码标识的差异，未验证payload或比较内容；旧样本保留版本标签，不能称为2302423已支持。
- 下一顺序：2302423独立快照与必要依赖diff、P0-A复核收口→有来源多动作/多轨及持久化复盘→页面配置/动作轴到支持子集CN输入→小玉剩余机制和培养装备→整体发布；不以全角色或精确DPS阻断编辑。
- 证据缺口：09-10生产预览原JSON被09-27失败运行覆盖、原件恢复调查未找到对应副本；保留历史摘要和事故说明，后续用独立目录重新验收。旧沙箱EPERM是历史环境失败，不据此断言当前机器无法测试。
- 本轮仅整理开发计划与手册，核对源码、已有状态/日志/报告及安装清单；未运行新的构建、Vitest、浏览器或资源导出，未改产品、原始报告及其他WIP。完整汇总以 `DEVELOPMENT_PLAN.md` 顶部“当前目标与进度入口（2026-10-04）”为准，旧M10/M11/M12段落保留为历史。

## 2026-10-04 计划实施：2302423、多轨规划与页面参考计算

- 本节更新上一节整理时的状态。最新操作接续为 `work/visual-continuation/STATE.md`。已在新目录完成2302423探查、四MMap切片size/CRC解码和2387表618605行导出；2385表不变，仅words/lang_words新增各一行，AzurConfig/SoData与2243147内容一致。codec常量/机制实现仍明确标2160028，不声称重新逆向新二进制或实机parity。
- 唯一Workbench规划目录更新2302423，选取小玉/寒悠悠/红宝石各普攻/重击/E/Q共12个有来源语义入口；三人、多条动作可新增/移动/复制粘贴/删除/撤销重做，保持owner/skill/source身份；换角色前仍有动作时给出提示。旧2243147目录按原标签恢复，不自动改版本或回落二测技能。
- 修复规划快照使用legacy角色/动作正规化会改变空槽位或技能身份的问题。仍是v18载体，兼容v17；方案复制切换、草稿/JSON/分享/PNG/预设恢复共用快照。PNG原先按钮禁用，现同一TimelineGridPreview另挂规划导出，保留来源与未验证提示，按真实scrollWidth扩到完整120秒横轴而非截可视窗口；逐帧/播放/框选接现有控制，不读取不存在的战斗因果图或同步旧数值。
- 页面单小玉E可自动生成支持子集CN输入，参考攻击/目标防御/HP与技能等级1..12保存在projectTransport.cnPlanningReferenceBaseline，通过现有worker/canonical核心重算；动作ID/startMs进入报告。固定50级零弦、单角色单动作、静止默认命中、不暴击、375削韧基础、0初始能量、10000目标韧性及4800ms参考窗口，非完整培养或真实占轴。ATK1000/技能1和12级分别3000/6300，ATK2000/1级6000；未支持队伍/其它动作/连续轴/来源或面板缺口不裁剪、不替代成0。
- 构建及相关回归、真实桌面1440与390窄屏均有隔离证据。calculation-browser-r1/final-browser六项通过；保存载体扩展carriers-browser-r4两项通过，PNG全轴png-full-axis-browser两项通过。最新同版最终结果继续写STATE。首次全量289文件/2565项中2557通过、8失败：审计新查询入口试验造成的两项已撤回并定向通过；两个5s超时在30s诊断通过；旧资格公式来源漂移及奇波固定技能期望172/实际51共四项仍失败，不改旧断言制造通过。
- 按需JSON外置沿现有Vite机制保留。shared-worker同图分包实验两次页面计算未返回，已撤回，继续使用原Vite模块worker；源核心仍唯一。包体总JS gzip约1.04MB >920000，Workbench约593KB >500000，尚未完成发布预算/完整生产预览，不称正式发布或优化就绪。
- 完整小玉继续：当前安装二进制只读CALL候选与反汇编确认SubSkillPlayer.Stop写SkillSyncInfo状态0，Update/UpdateFrame写2、AliveSkillSystem.StopSkill写1。SkillStop(21)到真正Stop及实体下一更新的衔接仍待证实，269帧停止阈值不等于销毁；共享冻结/动态快照、A5准入及完整培养装备仍未完成。新快照/失败日志保留，未提交、推送或部署。

## 2026-10-04 继续实施：历史回归与独立A4停止链

- 上节“四项来源漂移失败”已处理：历史奇波/资格测试指定`Assets_PRE_2160028_20260915`，不再读取可变当前Assets别名。机制/数量/字节/公式断言保留；历史表与语言的绝对位置允许归档搬迁，实际读取位置记入verified字段，非表的二进制/图来源检查继续保留。没有重写旧来源、旧报告、分母或签名。新增回归仍拒绝内容与公式变动；full-tests-r2全量289文件2566项通过，单项超时30s，500.24s。
- 当前安装二进制闭合了SkillStop(21)→StopSkill→InterruptSkill→SkillPlayer.Stop→vtable slot10/SubSkillPlayer.Stop→skillState0的原生方法路径。下一技能为空时不会经过SetSkillState1分支，固定帧失败返回后亦无再次写2。IndependentEntity在基础更新后检查0并请求移除；移除函数还受Macro开关、实体有效性与异步分支影响，不伪造统一删除时点。证据`work/cb3-cn-2302423/INDEPENDENT_LIFECYCLE.md`。
- 既有预加载单动作固定面板参考核心新增生命周期投影：269阈值参考时刻可记录播放器Stop=0、frameIndex0/running=false，以及实体移除资格；参考时钟不等于世界更新，故requestObserved=false、entityDestructionPending=true。拒绝已选尾段超出真实来源frameCount，不再靠扩展总长包容非法窗口。
- 2302423生成器每次核对hero与已用skill_level，复用已证明相同的AzurConfig/SoData，保留2160028实现profile。独立A4当前输入等级1/12经同一CLI核心参考伤害1600/3360，未处理自身效果6项、整角false；样例位于work/visual-continuation/independent-a4-2302423-level-*-input/result.json，不覆盖旧2243147文件。
- 唯一三测报告新增实例可视区与来源/创建面板详情，未知完成/停止时点不变成0秒；导入报告对新增可选数组及时点作结构校验。最新相关20项通过、构建20.05s及引用审计通过；真实dist桌面1440/窄屏390共8项通过50.4s，包含A4页面重算、Stop边界显示、原编辑方案不覆盖。窄屏实例截图已查看，无横向溢出。完整冻结后的全量及后续发布边界见STATE。
- 当前仍需世界实体移除、共享冻结/动态快照、A5/完整培养装备和发布预算；页面自动生成参考输入仍只支持单小玉E，新增A4为显式导入样例，并非完整普攻自动准入。未提交、推送或部署。
- 最新源码冻结后的full-tests-r3全量290文件、2571项全部通过（496.86s，单项30s），没有未处理异常；这一checkpoint包括新增独立生命周期与报告校验。构建/8项页面/引用审计与该源一致，预算审计仍单列，不据此宣告正式发布。
- 同版lifecycle-bundle预算审计exit1：全部JS gzip1043138 >920000，Workbench超过500000；首屏仍在120000内。报告保存在work/visual-continuation/lifecycle-bundle.json，未改预算或覆盖旧审计。内部阶段按主线继续机制；对外发布仍需处理包体和完整生产预览。

## 2026-10-16 小玉页面连续E计算
以现有2302423三测规划为基础，页面支持按16000ms来源冷却安排多次E，在同一核心连续结算HP/SP。增加选中动作开始时间输入，复用历史与保存；报告记录逐动作编辑映射。12项定向、构建/引用审计及桌面/390真实页面两项通过；更广回归见work/visual-continuation/STATE.md。当前仍为E支持子集，Q/普攻/重击/完整培养与循环验收继续实施，未宣告完成小玉。

## 2026-10-16 页面Q/E联动参考
当前2302423页面已接一次Q与E连续参考计算，初始能量保存恢复、编辑动作与印记来源正确重绑定。零弦ATK1000技能1级Q→E参考伤害10904；定向14项与桌面/390真实页面4项通过，构建/引用审计通过。含Q初始SP须100、参考窗口不能重叠、轴短于40s；重复Q与完整培养仍待接入。冻结全量回归状态见work/visual-continuation/STATE.md，不把阶段结果称作整角完成。

## 2026-10-16 页面普通A1→A2输入桥接
Q/E冻结checkpoint全量290文件2573项通过。其后页面普攻前两次输入已按实际来源bridge派生A2，保留编辑ID，校验窗口与父技能等级继承，参考伤害等级1/12为700/1470。新17项定向、构建/引用审计和桌面/390真实页面6项通过。当前仍只支持普攻前两段单独参考；A3～A5及混合轴待继续，不宣告整角验收。

## 2026-10-16 页面普通A1→A4参考链
前四次普攻输入现经真实桥接与子弹父子链连续计算。固定参考目标下，0/600/1500/2600ms输入、ATK1000/零防御不暴击，父普攻等级1/12分别2140/4494。26项定向及桌面/390真实页面6项通过，构建/引用审计通过。第五段、增强链、与Q/E混合和完整培养仍未完成；位移与目标几何仍明确参考，不宣告完整普攻验收。

## 2026-10-16 A5定点字段与own路由核对
A5独立实例自身注入已核实经GetOwner回到小玉。补MyVector3来源解码并读取八个窗口，首窗口首尾范围相同，不能凭末帧范围消失假设解决双风回执。120项客户端解析测试通过；A5获取/合并准入仍待核实，完整排轴目标未完成。

## 2026-10-16 A5独立参考与自身回执归属
A5已在固定面板独立参考测试中执行8个窗口，主动作600ms结束后尾段继续，自身注入明确回到小玉owner并可在报告追踪。冻结后仍有两条风获取回执，最终准入继续要求显式证据；未开放页面第五段。28项定向、报告测试、构建/引用审计通过，不宣告A5完整机制已完成。

## 2026-10-16 风印记共享库存证据
已确认本地英雄的1001标签风印记进入MainPlayer团队容器，核心显式记录共享作用域并验证跨角色上限/消费。共享护盾过滤与概率分支不能解释A5双回执，不据此自动批准或去重；最终准入仍待初始免疫/触发链核对。

## 2026-10-16 顺序普通链的终段独立执行
核心新终段策略已验证A1→A4实际桥接后进入A5，主体结束后8段独立伤害继续；只允许单角色顺序动作、独立实例来自末动作且旧冻结已释放。15项定向与构建/引用审计通过。风准入仍显式，页面第五段尚未开放，不能称完整五段或共享并行验收。
## 2026-10-16 第二被动范围校正
按用户指示，所有角色第二被动统一标记未接线；不把小玉10101062缺少控制器当成特有接入缺陷或风印记验收阻塞。当前文本中基础风获取零弦已有，六弦修改的是特殊重击消耗/返还及超限增益，须分别建模。

## 2026-10-16 特殊重击定弦消费分支
当前来源确认218为六弦至多消费2风、220为零至五弦至多消费1风，核心消费请求已按实际定弦公式/共享库存结算。累计消费元素219的返还目标已解码为750，但累计监听和特殊重击弹体自身回执自动接线仍待完成，不能称完整六弦支持。16项定向测试、生产构建及引用审计通过；页面范围未扩大，完整小玉仍未验收。

## 2026-10-16 返还监听语义核对
原生初始化会按效果列表非空重设运行时isConsumeCount，因此配置中的false不能用来判定六弦返还失效。消费回调达到两点后触发，再减去两点累计值；返还目标为Player共享容器。已把目标UID自动解码接入导出链，122项解析回归通过。监听生命周期、控制英雄资格和弹体注入队列仍须进入核心调度，当前尚非完整返还验收。

## 2026-10-16 返还观察器进入共享库存流程
核心已按实际扣风量触发累计消费观察器，支持显式注册/移除与控制英雄资格，保留阈值余数。返还目前输出待注入事件，报告明确列为未完成，不计入已获得风。21项定向、报告测试、生产构建及引用审计通过；仍需自动生成生命周期及完成元素队列注入，尚未达完整小玉验收。

## 2026-10-16 返还入账闭环
已支持按执行回执将返还风写入共享库存并供后续动作消费，拒绝早于触发或重复入账。22项定向、报告测试、构建/引用审计通过。当前仍需显式监听生命周期和注入回执，客户端弹体自动编译尚未完成，不能等同完整六弦或小玉验收。

## 2026-10-16 同步返还时刻自动生成
原生调用链已确认返还直接执行目标实体，核心可在消费触发后自动生成同一时刻的嵌套返还回执，不再要求手填返还时间。明确准入仍需提供；监听生命周期和弹体自动接线未完成。22项定向、构建与引用审计通过，完整小玉仍未验收。

## 2026-10-16 连续应用返还监听的覆盖规则
已按普通Cover原生路径替换旧监听并重置累计余数，防止留下两份订阅重复返还。CopyTo确有继承余数逻辑，但普通Cover不调用它，未混用。23项定向、构建/引用审计通过；150ms自动到期与弹体接线仍待完成，完整小玉目标保持进行中。

## 2026-10-16 返还监听计时与到期释放
已按原生float32 delta×timeScale累计监听时间，更新阶段标记到期、晚更新释放注销；支持暂停、缩放和覆盖刷新。源解析还会强制isLasting=true，不能照搬配置false。25项定向及最终监听9项复核、构建/引用审计通过。世界阶段更新流与弹体事件尚需自动接入，完整小玉未验收。

## 2026-10-16 特殊重击弹体自身注入输出
弹体调度已支持真实InjectOwn动作，能按来源输出219→218→220→510010，并遵守次数限制与目标注入前后顺序。24项定向、构建和引用审计通过。当前输出仍标为待绑定，下一步接监听/消费处理器，尚未完成特殊重击自动结算。

## 2026-10-16 真实弹体到风消费返还接通
特殊重击弹体own事件现已可经统一自身元素处理器自动生成监听与消费输入，六弦测试完成消耗2风返还1风，零弦只消费1风。28项定向、构建/引用审计通过。准入、控制英雄及世界阶段时钟仍有显式输入，特殊重击页面尚未验收，完整小玉目标继续。

## 2026-10-16 参考场景自动时钟与控制归属
静止、不变速参考模式已自动生成监听更新/晚更新，单角色可自动确定控制归属；报告明确显示这些假设。13项定向、报告测试、构建及引用审计通过。冻结、多角色切换和最终准入尚未自动解析；完整特殊重击动作模板及工作台验收继续。

## 2026-10-16 特殊重击前后段弹体链
已支持前段按来源关闭碰撞并继续生成后段，避免关闭后的重复命中。真实015→017闭包测试保留后段自身注入顺序与次数。19项定向、构建/引用审计与导出脚本语法检查通过；完整10101042动作模板和页面验收仍待完成。

## 2026-10-16 两形态特殊重击源动作链
普通/增强10101042已从真实动作进入父子弹、属性/Buff、目标三值和自身监听处理的生产核心测试；修复完整trace遗漏ownEvents/colliderChanges。五项集成/回归、构建和引用审计通过。当前直接从内部动作起步，重击前置资源、合法派生及工作台输入尚未验收，完整小玉继续推进。

## 2026-10-16 重击入口来源校正
特殊重击入口位于A5/E/Q等的InterruptSkill窗口，不能硬造41→42普通连段。核心与复盘已投影实际运行窗口，真实E窗口86..120帧测试通过；后继施放仍明确待接入。两形态回归、构建和引用审计通过，下一步核对CastSkill输入路由。

## 2026-10-16 E接特殊重击进入生产核心
实际E打断窗口内的重击输入现可生成原生SkillStop后继请求，截断E并展开10101042及完整弹体链；窗口外和重复请求拒绝。三项集成/回归、构建及引用审计通过。冷却重置副作用仍列入未完成，尚非完整循环合法性或工作台重击验收。

## 2026-10-16 当前E重击路径冷却核实
当前E.skillShowResponse=0，不进入当前技能冷却重设；目标特殊重击的相关基础CD字段全0。来源齐备时该路径判为无需改变冷却，保留E的16秒CD，其他分支继续待处理。三项集成/资源回归、构建及引用审计通过；工作台输入和完整循环验收继续。

## 2026-10-16 工作台E接重击已通过参考验收
现在可在唯一工作台编排落花影和重击输入，由核心核对打断窗口并派生特殊重击，支持时间/ID/等级编辑及复盘。已修正默认接触绕过原生重复命中间隔的问题：默认E0ms→重击1600ms扣血4664，旧9448结果作废。
修正后28项定向、额外两形态间隔断言、构建/引用审计通过；真实dist桌面与390窄屏6项通过，含E重击及普攻/QE回归。当前为零弦、空初始风、不变速和明确准入的参考场景，完整小玉与发布验收仍未完成。

## 2026-10-16 Q接增强重击核心验证
终结技真实打断窗口已派生增强特殊重击，生产核心连续保留Q的100能量成本、结缘与风库存。当前零弦参考轨迹Q得2风、重击耗1风、最终1风，无额外返还；五项相关回归通过。尚未开放Q重击页面入口，完整小玉仍未验收。

## 2026-10-16 工作台终结技接增强重击可用参考
页面已支持Q后接重击输入，要求初始能量100，实际派生增强形态并连续结算风库存。修复同一时刻多原生帧更新被误判歧义的问题，输入仍只派发一次。14项定向、构建/引用审计通过；真实dist桌面与390窄屏8/8通过，覆盖Q/E重击和原有流程。默认Q0ms→重击5200ms参考扣血10664，仍不是完整角色/循环/发布验收。

## 2026-10-16 A5获风重复的根因已修复
原生会先结束到期行为，再执行帧后更新；旧核心却在结束帧多执行一次V2注入。修正后A5保持8段伤害，只产生一条31帧获风回执，已删除人为拒绝第二条的测试配置。同根因导致的重击资源翻倍也已纠正：每次25点，四次达到100。
三测专项47文件374项测试、构建/引用审计通过；现有桌面/窄屏页面8/8回归通过。下一步开放普通第五段页面参考，完整小玉仍未验收。

## 2026-10-16 普通五段页面参考已接通
工作台可连续编排五次普攻，经真实桥接运行A1→A5及独立尾段。默认参考总伤3420，第五段八次伤害、一次获风；技能12级总伤7182。12项域/核心回归、构建/引用审计通过；桌面/390窄屏五段与保存恢复验收通过，Q/E等六项页面回归也通过。
目前只支持一次普通五段；A5尾段与后续主动作并行、增强链、培养装配和完整循环验收仍待完成。

## 2026-10-16 共享调度准备：逐步冻结反馈执行
冻结反馈执行器已拆成可保留状态逐步推进的会话，原批量入口复用同一实现。分批推进结果与原执行逐项一致，49文件384项三测/规划回归及补充会话测试、构建/引用审计通过。并行尚未开放；下一步统一世界时间步，避免多个实例重复推进同一个敌人的冻结。

## 2026-10-16 共享冻结阶段已实现
多个会话可读取同一世界冻结阶段，敌人冻结只推进一次，自身冻结按主/独立实体区分。真实双命中与阶段边界测试通过，原有384项回归通过，构建/引用审计通过。尚需把动态独立出生和停止接入主调度，页面并行仍未开放。

## 2026-10-16 独立尾段与后续主动作并行核心验证
共享世界参考策略已按真实事件创建独立实例，主动作结束后尾段继续；支持多个实例独立停止与共享风库存。A5后续A1总伤3620、两个A5实例最终2风的参考测试通过。51文件391项回归、报告测试、构建/引用审计通过。
仍限固定面板与显式实体顺序，尚未开放页面循环；合法打断、动态属性快照、子弹冻结和世界销毁仍待完成，完整小玉未验收。

## 2026-10-16 独立实例属性快照接入
已按原生属性复制路径接入创建时属性快照，并验证小玉207攻击被动：出生后新增增益不追溯改变尾击，出生前增益可在角色Buff到期后继续保留于尾击，后续主动作仍读当前属性。52文件393项回归、报告测试、构建/引用审计通过。仍需合法A5重击混合、子弹冻结、培养装备和完整页面循环验收。

## 2026-10-16 五段接重击工作台参考已验收
工作台已可编排普通五段后接重击，按真实A5窗口派生，尾击保留创建属性且持续完成，风从1消耗到0。默认参考总伤5500。核心/域测试、构建/引用审计通过，桌面与390窄屏10项页面验收通过。
当前133元素实际为位移，已纠正此前误列的显式子弹冻结缺口。增强普攻、完整循环、培养装备及世界销毁仍待完成，完整小玉未验收。

## 2026-10-16 终结技后增强普攻工作台参考已验收
现支持终结技后1至3次普攻输入，由结缘自动选择增强A1→A4→A5，独立尾击保留创建时属性。参考Q0、普攻9500/10800/12100ms、初始能量100，完整链总伤11704、余风2。过早续接与结缘过期由核心拒绝。
56文件402项三测专项测试、构建和引用审计通过；真实dist桌面/390窄屏通过，含保存恢复、最终HP88296及非法续接。完整循环、培养装备、队伍奇波等仍待完成；所有角色第二被动统一未接线，完整小玉尚未验收。详细证据与下一步见work/visual-continuation/STATE.md。

## 2026-10-16 增强三段后重击已接入
工作台可在终结技和增强三次普攻后追加重击，按增强A5真实施放窗口派生。参考时点0/9500/10800/12100/12800ms，总伤14364、余风1，A5独立尾击5次各200保留。57文件404项专项测试、构建/引用审计及桌面/390窄屏实际页面通过；完整循环与培养装配仍待完成，不代表完整角色或发布验收。

## 2026-10-16 重击后续接的来源缺口已定位
增强重击后的普通A3与增强A1由轨道组条件区分。已补整数三元组数组解码并重新导出小玉，123项客户端测试通过；条件实际调用禁用轨道组设置，不能把两条桥同时开放。下一步补禁用组过滤与结缘状态查询，再接后续循环；当前不宣称重击后的循环已可用。

轨道组禁用过滤已进入动作生命周期，运行器可使用来源公式及显式实体操作数解析器选择分支；真实42程序验证不会同时启动普通A3/增强A1。407项三测专项测试、构建/引用审计通过。实时结缘元素查询尚未自动接入生产编译器，因此页面循环支持范围未扩大。

## 2026-10-16 实际结缘查询与重击后普攻核心验证
编译器已可从前序动作的真实结缘生命周期查询选择时刻的总层数。验证重击开始仍为增强、选择前结缘到期时转普通A3分支；结缘仍在则转增强A1。真实增强三段接重击后可经来源窗口再接增强A1，9次命中完整，末风1。410项专项测试、构建/引用审计通过；工作台续接、多轮循环及同刻Buff变化边界尚待接入，完整小玉未验收。

## 2026-10-16 工作台支持重击后第二轮增强普攻
已支持终结技→增强三段→重击→第二轮增强三段，后续默认参考13900/15200/16500ms；八动作总伤18316、余风1。411项专项测试、构建/引用审计和桌面/窄屏页面通过，包含八动作保存恢复及最终HP81684。结缘消失后的普通分支、更多重击/完整资源循环和培养装配仍待完成。

## 2026-10-16 结缘到期后的普通续接已接工作台
重击后的普攻输入现由核心选择实际活动桥，可随结缘状态走增强A1或普通A3，再续接A4/A5。到期参考轴总伤17188、余风2，增强参考轴仍18316、余风1。413项专项测试、构建/引用审计、桌面及窄屏两分支4项页面验收通过。更多重击、派生爆发和完整资源循环仍待接入。

## 2026-10-16 连续输入与第二次重击已接入
含Q的普攻/重击链不再限定固定八动作组合，后续输入按真实窗口自动派生。已验收第二次普通重击及其后普通A3，十动作参考总伤20036、余风1；413项专项回归、构建/引用审计和桌面/窄屏4项页面验收通过。满资源派生爆发尚未接入该页面模板，完整小玉目标继续。

## 2026-10-16 普通重击资源计算范围修正
10101042特殊重击与10101010普通重击的资源路线不同。普通10的近身五段共25点，另两枚弹体默认命中时共加10点；完整静止接触参考为每次35、第三次满100触发爆发。已验证爆发5次伤害、资源清空和结缘创建。此前“四次触发”仅指未含弹体的近身窗口测试。新来源测试通过，尚未接入页面合法连续普通重击循环。

## 2026-10-16 普通重击三连自动爆发已接工作台
可直接编排1至3次普通重击，参考时点0/1400/2800ms，形态0→1→0由真实桥派生，第三次4080ms满资源自动爆发。总伤6263、爆发后获2风；62文件418项专项回归、构建/引用审计和桌面/窄屏保存恢复验收通过。爆发后继续操作及完整循环尚待接入，完整小玉未验收。

复盘现可区分输入许可窗口与直接后继施放窗口。爆发第64帧恢复普攻/移动等输入许可（三连参考中5380ms），不直接允许重击；下一技能仍需玩家输入施放检查。已核对原生分支并通过来源测试、构建/引用审计，爆发后连续施放尚未开放。

## 2026-10-16 爆发后普攻起手已接工作台
站立、无额外控制参考下，三次普通重击自动爆发后可接一次普攻。5400ms输入通过真实许可窗口停止爆发，再按角色attackSkill和当前结缘选增强A1；5300ms提前输入拒绝。总伤7655、余风2，420项专项回归、构建/引用审计及桌面/窄屏保存恢复验收通过。更长续接、完整控制状态与循环仍待完成。

## 2026-10-16 爆发后的完整增强三段与重击已接工作台
普通重击三连自动爆发后，可连续输入增强A1→A4→A5→特殊重击。参考时点5400/6700/8000/8700ms，总伤13643、余风1，独立尾击和创建快照保留。63文件421项专项回归、构建/引用审计、桌面与390窄屏保存恢复/复盘验收通过。重复爆发循环、培养装备及整体验收仍待完成。

## 2026-10-16 两轮自动爆发资源循环已验收
普通第五段的较晚窗口可恢复普通重击，再次蓄满会先展开爆发后继续用户输入。已验证18条编辑输入、两次爆发（4080/21680ms）、五个独立尾击实例、资源清空与结缘重建；总伤32186、末风3。64文件422项专项回归、构建/引用审计及桌面/窄屏保存恢复验收通过。技能自由混排、真实培养装配和完整角色验收仍待完成。

## 2026-10-16 等级与星赋面板已接生产工作台
可切换手填或当前客户端等级/星赋面板，选择1..100级、星赋阶段及当前节点；已完成阶段自动计入，技能加级影响实际拥有等级和派生动作。攻击、精通与削韧上下文进入主动作和独立创建，报告展示来源；配置可保存、导入导出和分享。样例50级/阶段5/节点24、35，ATK427、精通279、E实际3级，伤害1538。
67文件438项专项回归、针对性存档/来源检查、构建、生产引用/工作台数据审计及桌面/390窄屏验收通过。当前定弦与额外突破固定0，灵子装备及完整角色验收继续推进；第二被动保持统一未接线。

## 2026-10-16 一弦资源与结缘增伤已接工作台
普通重击起手改由真实资源事件驱动，支持一弦两次重击在2680ms自动爆发，4000ms续接增强普攻；默认全部命中时每次56资源，结缘期间20%增伤生效。手填参考总伤6500、余风2，等级星赋面板也通过；旧第三次重击被明确拒绝。68文件441项专项、构建/引用/数据审计及桌面/窄屏4项验收通过。
当前只开放零／一弦。二弦入场叠层、高弦静态及附加效果、额外突破/灵子装备与完整角色验收仍在推进。

## 2026-10-16 二弦入场技生产接入已完成本阶段验收
入场技能为当前hero.skillList的EnterSkill槽203、10101021驭仙风；10101014/15分别是闪避与闪避攻击。工作台增加单次显式入场技，切人前置按满足处理，实际切人资格、队伍调度及入场后混排尚未验收。培养技能槽3已从“联携”标签修正为“入场技”，实际等级随星赋加级。

二弦215条件包按grade>=2注入214与750；214将207初始层数设为4，合并后受来源最大4层限制，不能伪造四次执行。100ms包到期后子效果保留，攻击Buff仍按自身8000ms到期。源弹体条件12未读取campType，删除了此前额外加入的阵营限制，保留实际目标类型、重复命中和显式准入检查。静止默认命中、手填ATK1000/技能1的入场参考：零/一弦2080伤害、二弦3552；50级星赋阶段5默认节点的二弦培养面板为ATK423、入场4级、伤害3540。这些是单技能参考，不代表实战DPS或整角通过。

入场/二弦/培养/存档/报告6文件21项定向通过；最新专项71文件451项通过135.97s。之后培养目录仅范围元数据更新，其余内容逐项相同，精确培养伤害等7项通过；最终构建21.74s，引用/数据审计通过。真实dist桌面/窄屏六项通过57.2s，最终dist两项入场复验通过19.8s；效果面板截图已查看，work/visual-p0a/browser-2026-10-16T15-05-51-524Z。全角色第二被动保持统一未接线，完整小玉、全仓库与发布验收仍未完成；当前Workbench包体仍超发布预算。

## 2026-10-16 三至五弦来源参考与四弦回能已接工作台
等级星赋面板与手填参考均可选零至五弦。静态属性按当前2302423已解锁定弦条目累计：三弦精通+50、通用增伤3%、风增伤8%；五弦额外精通+50、超限会心率5%、光增伤8%，保留三弦属性。服务端HeroAttrModuleType.HamtHeroGrade载荷未实测对照，页面与报告明确保留这一参考范围，不将表推导当服务端一致性验收。

三测主动作现从真实DamageElement.damageElementalType保留属性类型，统一在生产包绑定静态增伤；风、光及真实伤害分流，精通不重复计入培养面板，超限会心使用原始属性单位，独立尾击与印记沿同一核心。五弦会心以0.04/0.06样本跨阈值验证实际风印记伤害。默认培养E由二弦1522提高到三/五弦1691；手填ATK1000/技能1则为3000→3338。

四弦结缘按既有原生来源计时器启用回能。两次普通重击→增强A1/A4/A5的参考输入0/1400/4000/5300/6600ms，10次回能共30，末SP34.523193359375，三弦同轴4.523193359375；两个独立尾击正常运行。时钟仍为已标注的不变速、来源事件后更新参考。

73文件457项专项通过156.99s，构建24.29s、生产引用/数据审计通过；桌面1440与390共6项真实dist通过58.5s，work/visual-p0a/browser-2026-10-16T15-20-18-742Z截图已查看。后续补充单项已验证四弦星决20ms获得一光并产生实际光周期／附加伤害，三／四／五弦Q参考总伤5101／7821／8427，四／五弦末SP15。

全仓库首轮322文件中321通过、1文件两项失败，2678项2676通过，827.82s。失败均为Workbench性能测试等待异步资料包初始版本号的前置条件；单独复验和整个Workbench文件复验均通过。现将这两个性能用例在开始时装入既有资料夹具，保留所有性能断言，修正后的完整Workbench文件111项通过78.52s；统一全仓库尚未再次运行，不能将旧轮标为全量通过。当前无遗留测试进程。

六弦初始222/226及子223已从当前客户端直接解析；仍需接主控条件、BeforeDamage事件顺序及15秒Buff刷新，未开放六弦选择。第二被动继续统一未接线，完整小玉未验收。

六弦初始化核对补记：完整InitHeroGradeElement（0x59e12d0..0x59e19d2）受Macro.IsBattleSimulator开关约束。该方法只能证明客户端战斗模拟器如何读表注入，不能替代生产初始元素来源；后续继续核对生产初始化入口，暂不据此开放六弦。

已另定位正常客户端ReqHeroGradeElement请求CSProtoRequestHeroElement=11904；SyncServerBaseData闭包重建的是现有实体标签501的元素列表，也不是初始载荷证据。原生探针现按连续unwind区域并以相邻元数据方法封顶，防止只读到请求函数前一段。当前源审计保存在work/visual-continuation/grade-six-initialization-source-audit-20261016.json，未采集实机请求／响应。

## 2026-10-17 六弦效果、动态继承和库存复盘已完成本阶段验收
参考计算已开放零至六弦。六弦222/226初始元素按当前表声明显式预载，服务器初始回执仍未采集。223按主控状态、43标签和原生伤害事件开关触发1500原始单位超限会心，持续15000ms、覆盖刷新。角色第二被动继续统一未接线。

当前本地数值路径在DamageElement.Execute先调用GetOutput并写入0x308缓存，随后扣血阶段才派发BeforeDamage。因此新增15%会心不回算触发击，后续伤害生效；实现将此事件接到统一计算器的输出生成后、HP结算前，再重建同一效果时间轴与后生独立实例的创建快照。10输入参考在9040/13440ms产生两次印记伤害，随机样本0.1下会心概率5%→20%，对应非会心→会心；10620/11500ms创建的独立实例继承1500，早生实例不继承。刷新后28440ms到期已在35秒观察中验证，参考总伤31657。

双风消耗与返还使用现有原生219监听器及218条件源；默认无额外免疫场景无需先枚举触发ID。六输入培养参考伤害19846，消耗2风后返1，后续消耗1风不再返还。结缘30%增伤按原生307标签匹配，未给其它伤害强加标签。星决在4680ms消耗光印记也触发六弦；同配置六弦Q参考9191伤害，E为1691。

补验E/Q暴露原技能模板缺通用公式5，现已从当前2302423 default_package的ElementFormulaConfig直接提取AST1/5，作为初始元素独立依赖写入培养目录，不再依赖所选技能的公式子集。原始解析警告与来源清单保留；没有用参数A常量替代公式求值。

战斗报告新增六弦初始声明、触发和Buff生命周期、观察结束时仍持续效果的计划结束时间，以及风／光库存完整账本。20ms获光等不与HP结算同刻的事件也可查看；观察窗口之外不伪造到期事件。

最终专项75文件467项通过157.45s，构建23.53s、生产引用／数据审计通过；最终dist桌面／390八项通过约72s，截图已查看，work/visual-p0a/browser-2026-10-16T16-42-29-835Z。最新全仓库324文件2688项通过752.29s，旧两个性能测试前置失败未再出现。当前全部任务均已终态；完整小玉和发布验收仍未完成。

后续培养维度核对发现，hero_break映射的31..36技能名为定弦1..6、使用通用200001..6控制器且描述为空，不能直接作为另一个独立“额外突破”层叠加。当前真实等级/星赋/定弦来源已在计算中；该旧映射的实际UI调用待进一步核对。下一阶段主要是独立技能等级、灵子装备贯通与自由输入混排，完整验收清单见STATE.md。

## 2026-10-17 四项技能等级独立配置已接工作台
可分别设置普攻、战技、星决、入场技的参考基础等级，或继续使用统一等级；星赋按当前source skillSystem槽位分别加级。每项基础与最终等级按当前skill_level真实行校验，例如阶段5普攻基础最高9、战技最高10，不再用统一上限误限战技。内部重击/连段不作为独立可升级技能，原始控制器等级保持1、倍率继承拥有技能等级。

基础3/5/7/2的默认50级／星赋阶段5配置得到实际6/7/9/5，Q/E实际9/7；手填面板参考总伤16847，等级星赋面板8045。单独提高E不会改变Q，增强A4/A5继续继承普攻等级，报告展示四项基础、加级和实际等级。v18的JSON／分享码／PNG／预设及真实页面重载均保留配置；旧草稿缺字段时沿用原统一等级。

定向24项、三测专项76文件472项通过179.01s，构建26.71s、引用/数据审计通过；最终dist桌面1440与390共6项通过53.2s，work/visual-p0a/browser-2026-10-16T17-40-26-593Z截图已查看。此前全仓库324/2688属于六弦冻结点，不冒作本轮等级变更全量结果。完整小玉仍未验收，下一步为灵子装备与自由技能混排。

装备衔接的静态／动态分桶顺序已从当前GameAssembly核对：先形成静态baseValue，再应用dynamicBase、dynamicPercent和dynamicExtra；两种百分比不是一个相加池。原生范围与操作指令保存在native-property-buckets-20261017.json。后续仍须验证Q16／float32转换和动态基础值，不能仅凭分桶顺序正确宣布装备接入完成。

## 2026-10-17 当前装配目录与静态装备计算接入
等级与星赋面板现可启用当前2302423装配，选择五槽装备的强化、品质和品阶。当前目录重新读取143件装备、75件灵子及其等级／突破／叠加和中文名字；不使用旧生成目录作为当前来源。静态装备词条与两件套进入同一个培养属性聚合，品质小数按float32保留，再进入原生Q16分桶；无头核心、主动作与独立尾击共用这条路径。报告展示实际装配和计算来源，JSON／分享／PNG／预设继续用v18保存配置。

默认50级／星赋阶段5，以见习猎人短刀、流光之音和流光和鸣的1.6品质参考：攻击434.1999969482422，E由裸装1522变为1563；武器强化+5后为1710。静态品阶词条、两件套，以及五／六弦与独立尾击交叉场景已有实际核心验证。普通伤害明确采用不暴击参考，切回手填面板关闭装配计算但保留选择。

灵子属性和技能引用已进入当前来源预览，动态灵子、品阶触发与四件套尚未自动执行，相关配置明确阻止计算。冷却缩减尚未参与动作调度、额外架势条破坏效率尚缺技能标签适用范围，也保留明确缺口；不把面板有属性当作所有效果已生效。重新导出当前108个控制器、574对象、248公式；455条动态词条中150条可由共享表达式编译器处理，仅证明表达式覆盖。折纸寄情的五级表达式可编译，花之舞的伤害事件元素ID条件仍须补齐，之后要按输出生成／扣血前事件的真实顺序接统一效果时间轴和独立创建快照。第二被动继续未接线，完整小玉与发布验收仍未完成。

装配专项79文件484项通过181.63s；补充冷却／削韧缺口保护后最终定向7文件23项通过39.81s，最终构建22.98s，引用／数据审计通过。桌面1440／390真实dist六项通过54.4s，最后四件套提示补验两项通过15.7s；最后报告与四件套截图已查看，无溢出或浏览器异常，输出目录`work/visual-p0a/browser-2026-10-16T18-27-37-251Z`。全仓库324／2688仍为较早的六弦冻结点，不能当作本轮装配的全量结果。当前无运行中任务，未提交／推送／部署。

## 2026-10-17 灵子与装备动态事件接入
花之舞、折纸寄情各五级现已接到生产时间轴。普通／增强动作、战技、星决及内部派生的技能标签读取当前`skillsub_logic.skillTag`，不按名字推断。折纸寄情按各类技能独立施加、刷新20秒风伤效果；默认50级／星赋阶段5、灵子50级突破2，叠0／叠4的E参考伤害为2659／2809。花之舞按原始效果列表施加会心层数：普攻一次一层、战技／星决一次直接三层，持续4秒；风／光超限触发按真实伤害元素ID匹配，低叠11%强度、3.5%会心与`skill_entry.skillParam`文本一致，不混用旧`skill_level.value`。

新增自动动作／伤害事件适配，复用原装备事件执行器，进入同一个效果时间轴。当前可自动执行四件套7／11／12／16和58条不同等级词条，未支持的其他事件、计时器、有限触发重置、资源插入、护盾与目标账本仍明确保留缺口。初始化采用当前来源声明预载、不变速时钟与独立事件原角色归属的参考策略，没有冒充服务器回执或全部归属已实测。

伤害先生成输出，再发生扣血前触发；花之舞新强度和四件套新增伤不回算触发击，后续伤害生效。增强A4／A5实例已验证分别复制两层／三层350原始会心；六弦后生实例同时复制1500六弦会心。混合参考两次印记在9040／13440ms，首次保留结缘原有25%强度，新增11%仅后续生效；结缘在12680ms结束，后击不能继续叠加已到期的一／六弦结缘增伤。报告可查看触发次数、叠层／刷新／到期和观察结束时的计划结束，避免把观察窗口外的到期当已发生。

定向123项通过；最新专项81文件490项通过190.95s，含不可变当前源条件13夹具的Python编译回归。构建23.82s、引用／数据审计通过；真实dist桌面／390八项通过约72s，`work/visual-p0a/browser-2026-10-16T19-08-17-854Z`截图已查看，无溢出或浏览器异常。当前全部任务终态，完整小玉、实机一致性及发布验收仍未完成；下一步优先自由输入窗口和剩余事件调度，第二被动保持未接线。

## 2026-10-17 来源窗口内的四类输入混排
E／Q与普攻、重击现在可以按来源窗口连续混排，不再对新混排输入固定等待Q的9000ms参考窗口。核心区分连续桥接、固定CastSkill派生和模式0恢复输入许可；模式0从角色真实技能槽选择技能，另行核对拥有等级、基础冷却与连续能量。新增统一来源模板复用当前15个动作／形态程序、976个对象、248条公式和8个弹体；共享调度的时钟与截断检查保留。

20ms输入不再被编辑创建／保存路径按60fps改成16.666667ms；页面精确开始时间编辑也取消重复吸附，拖拽仍保留原编辑吸附。JSON／分享／PNG／预设保持原始来源毫秒，保存schema仍为v18。报告新增来源许可续接区，显示语义输入、实际技能与可展开来源；过早输入给出下一已观测许可时点。

手填ATK1000／技能1的参考：E0→Q20ms实际截断E，总伤7904；Q0→增强A1 6000→增强A4 7300→E8400→增强A1 10800→普通重击11300，总伤15605，8220ms已创建的独立尾击在E期间继续执行。Q的结缘实际在4680ms获得、14680ms结束，因此10800ms仍选增强A1；末次重击没有固定特殊重击窗口，按许可恢复角色普通重击槽。普通第五段后可在许可窗口重新起手，过早第六次输入仍由来源拒绝。培养／花之舞／四件套／六弦交叉场景已核对独立实例仍只复制创建时的两层会心。

当前仍是来源窗口内的站立参考。主动作参考范围结束后的通用待机释放、旧固定组合向统一输入适配的完整迁移、入场后切人／闪避／联携、剩余装配事件、逻辑控制状态和长循环尚未闭合，不能称为完整小玉或完整自由输入验收。

最终专项82文件497项通过199.31s，构建19.78s、引用／数据审计通过。真实dist桌面1440／390四项通过38.9s，20ms输入及7904伤害、六动作混排及15605伤害已核对；原单E／双E参考再验两项通过18.8s。`work/visual-p0a/browser-2026-10-16T19-58-22-994Z`的来源续接面板截图已查看，无溢出或浏览器异常。所有任务已终态，完整小玉与发布验收保持未完成；没有提交／推送／部署。

## 2026-10-17 主技能自然停止、待机释放与生产统一输入
生产工作台的四类已支持单／多动作现在统一使用来源窗口、技能槽、真实拥有等级、基础冷却与连续能量机制。动作暂时观察到足够长的时段，达到当前控制器／形态配置的播放阈值后停止主播放，再将动作end归一到实际停止时点；不再把旧4000／4800／9000ms观察范围当技能结束。CLI默认auto仍保留历史输入兼容，使用的是同一核心。

当前客户端主角色与独立实例使用不同帧数路径：实体类型17的独立分支可按最大行为末帧加1扩长，主角色使用当前技能播放器的`frameCountDict`。主帧到配置数减1时发SkillStop21并清空播放状态。当前只接受各声明组配置帧数一致的明确参考，不猜未绑定组选择。来源与完整原生区间记录在`work/cb3-cn-2302423/MAIN_LIFECYCLE.md`。

E配置260帧，在含已执行冻结的20ms共享时钟中于4620ms到达259帧并停止，角色保留；16000ms可从待机再次E，16100ms按真实窗口接Q，总伤10904。普通重击按310帧配置运行到309帧，不再被旧4000ms参考提前截断。同刻停止与后续释放遵循已有release-before-action参考顺序，CD和SP仍需满足。独立尾击继续按自身创建属性、时钟、停止和移除边界运行，主角色停止不代表独立实例销毁。

报告新增主技能配置帧数、结束帧、停止时点与输入打断／配置结束区分，来源续接表可区分窗口续接和待机释放。单E／Q／普攻／重击、普通五段、爆发接重击、双E已与此前已验收参考做差分，伤害及技能序列一致。迁移中修复召唤弹体身份内嵌动作ID只替换首前缀的问题，以及旧窄模板覆盖已核对219→750补充字段的问题；未移除准入或源布局检查。

当前仍是站立、无额外控制和显式实体顺序的来源参考。入场／切人、闪避／联携、其余逻辑控制、剩余装配事件、冷却／削韧标签及长循环尚未全部接通；服务器初始化和实机一致性未验收，第二被动继续统一未接线。

统一时钟还包含E的源hit-stop：旧EHeavy窄参考未启用freezeFeedback，首个固定重击窗为1440ms；当前完整共享反馈首窗为1740ms至2300ms，页面用1800ms作正例，1600ms明确拒绝。提前重击若由另一个真实源窗口允许，可能派生普通重击而非旧测试仅覆盖的特殊重击，按实际源记录验收，没有修改或忽略许可标志。

最终专项83文件512项通过241.61s，构建20.01s、引用／数据审计通过。完整真实dist CN页面桌面／390共54项全部通过6.2分钟；`work/visual-p0a/browser-2026-10-16T20-46-47-548Z`主停止与待机截图已查看，无溢出或浏览器异常。全仓库324／2688仍是更早冻结点，不冒作本轮全量。所有本轮任务均终态，未提交／推送／部署，完整小玉及发布验收保持未完成。

## 2026-10-17 初始入场后的统一续接

入场技驭仙风现在可以作为首个动作，再接普攻、重击、E或Q；与原四类输入共用同一来源窗口、形态、拥有等级、CD、SP和最终伤害调度。入场配置295帧，在当前静止参考中4920ms到达294帧停止。零／二弦单次入场的三值与旧显式参考一致；二弦入场0→E2500→Q2520ms总伤15511，四层攻击Buff与风跨动作取消继续生效。提前输入、能量不足与未冷却释放仍拒绝。

初始入场显式假定前置满足，并在结果中显示；轴中再次入场仍需要实际切人调度。当前GameAssembly已核对切人资格、普通／强制／骑乘／同步分支、玩家CD与资源、离场可打断和203释放条件的原生区间，详见`work/cb3-cn-2302423/ENTRY_SWITCH.md`。尚未接入的实际状态没有默认补齐。第二被动继续统一未接线，完整小玉仍未验收。

首轮新增6项通过16.18s；兼容定向5文件34项通过57.87s。两项旧长链在并发下超过默认5秒，使用30秒长轴测试时限复核后，全部机制断言通过，生产条件没有放宽。构建23.84s，Workbench gzip634.92kB仍超过发布预算；全仓库回归和桌面／390真实dist页面正在按原进程完成。

该入场阶段最终完整回归331文件2731项通过810.40s，真实dist桌面／390六项通过48.8s，截图已查看。下面输入屏蔽阶段是在此冻结点之后的新增机制，应以其最终结果为准。

## 2026-10-17 技能镜头的来源输入屏蔽

初始入场1600ms时，来源95帧的战技许可已经开放，但100帧前的输入屏蔽仍可阻止释放。现已把`ConfigInputIgnoreData`与技能镜头的逻辑状态加入同一个执行操作／共享帧时钟；1680ms到100帧解除后可E。跳过技能镜头则1600ms可E，Q不在该入场屏蔽列表内，20ms可打断入场。取消会解除自身窗口对应的限制，后续动作不继承旧屏蔽。

输入分类从当前原生跳转表逐字节核对：普攻检查ignoreAttack，重击和战技检查ignoreSkill，星决检查ignoreUltimateSkill。通用语义输入与直接桥输入共用检查，不能通过删除已选择指令绕过。来源终帧按PostFrameUpdate／PostFrameTimeUpdate先结束再更新，未另建按毫秒猜测的限制计时器。

页面增加“播放技能镜头（输入限制参考）”，默认勾选，取消可对比跳过镜头的输入时点；JSON／分享／PNG／预设均保留0／1设置，继续使用v18载体。报告展示来源镜头和屏蔽窗口，并明确镜头采用即时接管或跳过的逻辑参考；真实异步获得镜头、范围变速与渲染仍未验收，初始入场也不证明实际切人资格。所有角色第二被动仍统一未接线，完整小玉保持未完成。

首轮16项通过22.86s，定向7文件48项通过59.10s。构建25.39s、引用／数据审计通过；Workbench gzip637.28kB仍超发布预算。最终全仓库332文件2735项通过905.06s，58项真实dist桌面／390全部通过7.3分钟；镜头限制截图已查看。随后Lua导出器的小修另以126项Python回归及CLI复验核对，不冒作又一次整仓结果。

## 2026-10-17 实时2451868来源核对与Lua假成功修复

当前安装raw三包及static_package已2451868，default_package仍2302423；完整probe为5包297466条资源、0问题。新快照独立解码的四个核心MMap容器均与2302423逐字节一致，表格、文本、动作与元素配置可复用已有解析；生产身份尚未迁移，不能把旧快照版本标签冒作新版本。详见`work/cb3-cn-2451868/STATE.md`。

当前7份切人相关Lua暴露unluac-rs退出0但生成无效调用的问题。导出器现保留失败主文本并自动Java回退；备用仍无效时保留字节码和partial状态。resume只针对无效旧文本重解，有效缓存直接复用。真实245提取已复验，126项Python回归通过2.008s、CLI包装1项通过3.76s。所有本轮任务终态，没有提交／推送／部署，完整小玉仍未验收。

## 2026-10-17 2451868生产来源与历史恢复

新建方案现在使用2451868，默认资源包仍按实际2302423记录；230与224历史目录保留，230草稿可按原来源恢复与计算，项目v18不变。新增`npm run client:planning-source -- work/cb3-cn-2451868`从现有报告生成小份来源描述，不重复解码或复制大体量模板。四个核心容器一致的复用声明只作用于这些内容，业务脚本与其他资源另行核对。

当前源码通过同一个投影器处理模板、培养、定弦、装配和触发来源，保留原表缓存出处；共享对象只处理一次，请求深拷贝互不污染。未知／混合来源继续拒绝。无头核心与工作台使用同一计算合同，页面及报告分别显示当前清单245与解析缓存230，未提升整角验收。

来源与培养等定向6文件33项通过30.04s；追加4文件15项通过33.42s，A5共享身份修正后3文件9项通过12.43s，完整Workbench111项也通过。首轮全量4项失败已定位并修复，首轮浏览器57过3失败经测试步骤／长链等待修正后4项定向通过。最终整仓与60场景正在原进程中收口；最新构建24.59s、gzip638.77kB仍超预算，未发布。

最终整仓333文件2741项全部通过885.70s，真实dist桌面1440／390共60项全部通过7.5分钟。源迁移、独立属性快照、当前／历史草稿、培养装配和输入调度已在同一核心核对；实际CLI E0→Q20ms结果7904，与页面一致。引用／数据审计及diff检查通过，历史230来源页与窄屏续接截图已查看。全部本轮任务终态，未提交／推送／部署。

下一阶段继续真实切人的资源／CD／控制资格与触发，再接闪避、联携、奇波及剩余结算／长循环；不以来源升级或全量测试替代完整角色验收。闪避源已显示恢复桥中的10900115只是提示值，实际槽选择还涉及204／207／301与状态；相关原生与程序来源已保留，尚未接入。完整小玉保持active／wholeCharacterAccepted=false，所有第二被动继续统一未接线。

## 2026-10-17 地面点按闪避与闪避攻击

工作台新增前闪（有方向）与后闪（无方向），复用当前245／历史230来源投影和同一无头计算核心。方向是已解析技能方向的显式参考，不等同于有无摇杆输入，也不还原空间移动。闪避中按普攻取实际槽204的10101015；80帧主技能停止后恢复普通起手。闪避攻击原始等级固定1，三次命中的伤害继承普攻等级；手填ATK1000时，1／12级参考总伤390／819、削韧27。首击来源recoverSP=2399、恢复间隔9999ms，初始能量0时实际回能0.239898681640625，后两击被同ID间隔限制；初始能量100的专项参考被上限裁剪为0，不能据此称技能不回能。连续桥明确指定普攻形态0；结缘仍可在后续待机起手选择增强形态，不能擅自覆盖来源桥的形态。

逻辑表为Hint次数窗口，等级表里的零冷却不代表无限闪避。每次闪避同时消耗101／102两槽的次数，1200ms固定窗口内第三次启动1000ms基础冷却；窗口按float32比较，冷却按MyFloat Q16逐tick扣减。20ms参考网格中，480ms第三次后1480ms仍有正余量，1500ms恢复。初始闲置可用、全局网格先更新冷却再处理输入均明确列作参考；服务器初始化与真实调用阶段尚未对照。无来袭、完美闪避／魔女时间、长按冲刺及空中标记生命周期未接，不能据此宣称全部闪避或完整小玉通过。

首轮8项通过，追加混排按原生固定桥修正测试假设后，三文件19项通过38.38s。构建27.19s、引用／数据审计和diff检查通过，真实dist桌面1440／390的连闪拒绝、恢复、三段伤害、JSON导入导出与刷新两项通过22.1s，窄屏截图已查看。全部62页面与整仓最终回归正在原进程收口；Workbench gzip653.33kB仍超发布预算，未提交／推送／部署。

本阶段整仓最终334文件2752项通过945.04s，真实dist桌面／390共62项通过14.6分钟。报告导入随后补齐空槽、重复槽、错误次数及无效时间的嵌套检查；修补后3文件22项通过40.32s，最终构建28.53s，再以最终dist独立复验闪避两页23.6s通过，窄屏最终次数表已查看。整仓及62页属于最后报告校验修补前的断点，没有冒作又一次最新全量。当前所有本轮进程均终态。

实际CLI也通过生产规划适配器生成245输入，再用既有无头CLI计算并断言三值／次数；复现入口为`work/cb3-cn-2451868/build-dodge-cli.mjs`、`scripts/run-cn-headless.mjs`、`work/cb3-cn-2451868/verify-dodge-cli.mjs`。低能量的819伤害／27削韧／0.239898681640625实际回能已核对，恢复ID仍是显式参考。真实切人状态CD开启来源另见`work/cb3-cn-2451868/SWITCH.md`，400ms状态CD与formation截止时间分开；未接运行时前仍维持初始入场假设。完整小玉和发布验收均未完成，所有第二被动继续统一未接线。

## 2026-10-17 热更代码恢复与切人来源纠正

真实切人取证发现当前raw_base 245另含CDPH保护的5份程序集及5份CPMV版本文件；四MMap相同不意味着代码相同。现已恢复全部元数据、方法体和代码引用字符串，以CLR token／CIL范围验证，再封装为静态查看PE。主程序集24962类型／201685方法，其中197132个有体方法、174990份独立方法体覆盖；未执行游戏程序集，也未把静态来源变成实机回执。

新增正式入口`npm run client:managed-code -- --probe <probe.json> --out <独立目录>`，从本次清单提取，自动在同源GameAssembly定位CDPH解码VM，不绑定本轮RVA；可按完整类型名导出C#。当前全部5份恢复与两类C#导出用时62.477s，source report无issues，类型引用缺失的C#保留单独诊断。Python全回归131项、验证器／实际测试包装4项通过；最新小程序集CLI2.203s通过，重复源身份明确partial/exit1。实现只涉及客户端代码解析工具与验证路径，未改Vue或战斗计算，未重跑旧前端全量冒作本轮证据。

当前切人实现确有来源变化：最新MyPlayerUnitAdapter继承基类的入口，HeroSwitchComponent设置独立截止时间Now+1.0，当前入口仅非战斗时检查它；状态CD400ms仍独立。能量的条件拒绝与Canvas图改变量入口均已找到，实际资源图与切人／入离场／队伍状态仍须接现有核心。来源及复现详见`work/cb3-cn-2451868/HOTFIX_CODE.md`和`SWITCH.md`。所有第二被动继续统一未接线，完整小玉active／wholeCharacterAccepted=false，未提交／推送／部署。

## 2026-10-17 首次切入资格与玩家资源参考

当前Unity行为图与热更代码已交叉核对：28角色普通世界行为199001加载hero_main，首节点为实际根。主图没有能量改变量；旧hero_leave图的扣1节点不可达，不因它存在而计入每次切人消耗。来源生成入口`work/cb3-cn-2451868/build-player-switch-source.mjs`，源图和当前C#位置见`SWITCH.md`。

新增玩家状态编译器已进入同一无头核心、CLI与工作台报告投影。现在可声明队伍／主控、源控制状态、两套CD与能量基线，并把一次校验通过的切入绑定到实际槽203；随后E/Q继续复用原输入窗口和数值路径。首轮11项通过7.45秒，示例三动作伤害15511；普通零能量允许，受控零能量拒绝，状态CD400ms与非战斗截止1秒分开检查。恢复计时的Q16逐帧量化也参与计算，20ms步长首次回一点在8020ms。

当前仍是声明状态参考：外部控制／镜头／空间、玩家额外属性不存在、普通世界AI和全局先更新顺序均显式注明，没有实机回执。工作台暂通过CN输入导入重算和报告查看使用此路径，尚未加入完整切人编辑流程。真实dist桌面／390及本次兼容回归结果以`work/visual-continuation/STATE.md`最新节为准。

本阶段最终兼容回归8文件52项通过46.33秒（沿既有30秒单项时限，5秒模式的超时日志保留）；正式CLI与数值／来源断言通过。最终构建后真实dist桌面1440／390两项20.5秒通过，导入重算、报告回看、项目保持及窄屏表格已核对，引用／数据／diff审计通过；没有重跑整仓冒充最新全量。发布预算仍失败：Workbench655863B gzip超500000、总JS1111563B超920000，入口与外置目录检查通过。没有发布。

完整小玉仍未通过。优先剩余为多角色主控与再次切回、离场等待／后台尾击、影响动作的逻辑状态、联携／奇波、普通暴击与余下装配效果、恢复标识／同刻事件顺序、长循环及独立实体最终移除；之后才是实战与发布验收。风印记零弦可用，所有第二被动按用户要求统一未接线；不把该保留项当作要启用的剩余工作。

## 2026-10-17 切出、合轴与独立尾击接入

当前C#的合轴许可来自SpecialStateBehavior的SwapCancel状态；完整周期在Start／Update开启、End关闭，单独起点／终点分别设置，WaitActiveSkillEnd在当前与待发技能都不存在时清零。FreeInput生成器现选择小玉E帧0..80与普通重击form0帧0..85的真实指令，沿已有冻结时钟执行。

新增`cnPlayerSwitchExit.js`接入已有共享世界：无合轴许可时，SwitchExit转Idle，经Common.SkillState停止非闪避槽主技能；有许可则继续技能，直到许可关闭或6秒，再进入hero_main无离场技能分支的0.45秒图延时、StopSkill及EntityLeave。图时间用float32累计，20ms网格下延时实际跨460ms；独立实例沿原时钟继续，主技能取消不取消已出生尾击。

参考路径已实测：入场0→E2500ms→切出2600ms，E到4140ms结束合轴、4600ms停止离场；增强A4在10720ms生成独立实例，10760ms切出即停止主动作，独立尾击继续，11220ms完成离场。源时点包含本参考场景实际经过的冻结；不泛化成所有场景固定动画长度。机制／回归／页面最终结果见`work/visual-continuation/STATE.md`最新节。

主控变化同样进入六弦BeforeDamage及风消耗返还，不再对后台伤害沿用“始终主控”。同刻使用已声明的共享世界阶段：主动作更新先于切出，独立实例随后更新；没有匹配阶段证据的同刻控制查询拒绝猜测。新路径仍只有首次入场后切出到观察范围外队友，不模拟其伤害，禁止把后台玩家输入当作有效动作；再次切回需要继续完成调度。

范围仍明确保留：待发技能为空、全局20ms与更新阶段为显式参考，BeforeHeroSwitchStay触发和继承效果清理尚未接通，离场是隐藏与状态完成，不是实体销毁。所有第二被动统一未接线，完整小玉和发布均未验收；没有恢复旧哈希门禁。

最终验证：337文件2779项整仓通过849.75秒，真实dist桌面1440／390共66用例通过890546ms，最终E／A4窄屏截图已查看。首轮整仓曾发现底层独立编译接口的缺省contract回归，可选链修复后原始用例及全量重跑均通过，失败日志保留。最终正式CLI复算与页面相同，导入／数据／diff审计通过。通用预览reporter的旧42能力映射未由CN用例执行，报告decision仍blocked；不把这些页面用例当完整production验收。

当前包体仍超预算：Workbench658387B gzip／500000，总JS1114630B／920000，入口和外置数据检查通过，未发布。下一阶段优先接当前已解析但未自动调度的入场34／离场35效果、实际再次切回和工作台切人编排。SkillUtility确认离场可打断必须当前为201槽并达到中断帧；小玉无201，不能以400ms状态CD结束就允许在离场中再次切回。继承清理核查单独记录在`work/visual-continuation/switch-inheritance-source-245-20261017.json`，976对象闭包中122个已读继承类型均None，但未据此把全队继承处理标为完成。

## 2026-10-17 实际再次入场与工作台切人编排

新增受控角色输入策略`source-controlled-hero-actions-reference`。入场必须绑定已接受的切人请求、实际槽203与拥有技能等级；来源前缀可引用已声明的后续入场，最终执行必须全部匹配。角色状态沿同一核心连续计算，不在再次入场时重建能量、技能冷却、Buff或独立实例。支持初始小玉已在场，也支持从外部队员切入；离场图未在输入前完成时不能再次切回，声明可打断不能绕过小玉没有201槽的事实。

工作台增加切人开关、初始在场角色、外部队员、切出时点列表及轴上标记。每次入场直接由动作草稿生成源请求，移动或删除入场无需维护另一份切入时点。切出是独立规划记录，不用假技能或零伤害动作凑数；初始待机也可先切出，再首次安排可观察入场。配置随现有项目历史、草稿、JSON等载体保存，未提高角色成熟度。

入场34、切出前15及离场35来自实际共享世界切人记录，同一装备事件运行时消费。新模式在入场后、技能与自身程序之前派发入场效果，切出效果在本帧主动作后、独立实例前；这些是显式参考阶段，未冒充已观察的客户端全局实体顺序。缺少技能来源的待机切出保留null来源和真实切人记录，仍检查角色与事件身份。

装配数据分开保留原`automaticSupported`与受控模式的`controlledAutomaticSupported`。现有自动4套／58配置保持；实际切人模式增加星月齐音(set8)及1022／1023各档，共13配置。星月齐音实测在0与5000ms入场触发，175调谐强度实际参与首个超限伤害，较相同装备但未入场的参考调谐倍率增加175/40，重入刷新至20000ms。未建模的继承转移、切人事件条件及其他资源／状态效果仍明确阻止计算。

初步验证：重入、装备、规划和报告四文件120项通过19.31秒；此前完整Workbench等三文件120项82.66秒通过。真实dist桌面1440／390六条新流程55.5秒通过，覆盖编排、保存重载、撤销、JSON回载、初始待机与装备刷新。最终全量、截图及CLI记录以`work/visual-continuation/STATE.md`最新节为准；旧337／2779和66页不替代本阶段全量。外部队员动作／效果、继承清理、完美闪避／空中与完整长循环等仍未验收，第二被动统一未接线，完整小玉仍false。

## 2026-10-17 小玉固定 Boss 网页验收候选版交付

用户将当前目标收敛为“小玉（部分动作）可验收网页前端版本”。0.1.0-rc.1已完成，网页入口为http://127.0.0.1:5186/#/workbench；静态包为`releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.1-20261017T0405.zip`（35514714字节），含启动脚本、独立静态服务、中文说明及检查摘要。完整小玉仍未验收，本次只表示限定场景已可供用户验收。

场景为Boss固定、不攻击、默认命中；支持普通／增强普攻、重击、E、Q、入场与切出重入，保留培养、灵子装备、项目编辑、保存撤销、JSON和报告。输入20ms对齐、含尾段观察短于40秒，普通伤害为不暴击参考。反击、闪避／位移和空中攻击暂缓，完整队友／奇波联动未计入，所有角色第二被动继续统一未接线。验收版使用独立存储，加载样例新建方案，不覆盖普通编辑器草稿。

最终整仓340文件2795项通过914.53秒，真实限定生产网页桌面1440／390共10项通过，独立静态服务另以两种宽度实际复算通过；正式CLI重入23503与来源2451868一致。普通构建和原路由资源兼容检查通过，引用／数据检查通过。Workbench gzip199639B，总JS873749B，原预算全部通过，没有调高预算。压缩包完整性与结构检查通过；详细证据见`work/cn-boss-release/STATE.md`。唯一有意保留的运行服务为用户验收网页PID17656，不继续旧整角机制开发，也未提交／推送／外部部署。

## 2026-10-17 用户反馈后的原工作台交互修复（rc.2最终版）

用户指出上一版像重做了前端，动作名称、占轴和拖拽存在明显问题。原因是三测接入停在简化规划分支：无图标时文字挤进32px列、时间块仍用500ms占位、原拖入/右键入口漏接、拖动又被旧60fps规则二次吸附。rc.1的“编辑体验完成”结论撤回，历史数值测试不替代真实交互验收。

现在已接回原Workbench布局、动作库、时间轴、分隔条和原指针/键盘/右键操作；实际主技能占轴读取同一核心停止时刻，独立尾段不混为主技能占轴。拖动按最终绝对20ms对齐，旧非网格输入也能再次拖动纠正；Escape取消保留多选，右键不被自动滚动关闭，复制粘贴删除撤销保存已实测。点击追加只参考实际停止和来源冷却提出位置，合法性仍由核心检查。数据/计算规则未另立一套，项目v18和原草稿保留。

最终网页 http://127.0.0.1:5186/?v=rc2-final#/workbench ，服务PID51348，仅loopback。发布物 `releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.2-20261017T0527.zip`（30996177字节）。默认build:boss/preview:boss/test:e2e:boss均指向最新限定构建；普通构建保留。整仓341/2800及最后受影响5文件162项通过；22项真实页面流程通过，最后仅短动作图标CSS修正后另外显示2页及原网址1895/1440/390复算通过，未把此前22项冒作又一次最终全量。原普通前端路由/窄屏主流程2项通过，预算和引用/数据/diff检查通过。具体阶段边界、失败原因和证据见 `work/cn-boss-release/UX_REPAIR_STATE.md` 顶部。

固定Boss与暂缓动作边界保留，完整角色仍未验收。所有测试/构建已终态，只有用户验收静态服务有意保留；没有提交、推送或外部部署。

## 2026-10-17 原工作台连续编辑与恢复修复（rc.3）

继续沿用原Workbench、ActionLibraryPanel和TimelineGridPreview，按真实鼠标操作验收。复现并修复：全新方案快速连点误排到0/20/40ms；剪贴板仍按500ms占位计算片段；按住动作滚动后落点少算滚动距离；点击新动作未同步键盘焦点导致Delete删旧动作；全局Shift方向键误走60ms；真实占轴越过轴尾被裁切及缩轴检查未用三测投影。普攻块现显示核心实际判定的段数。

点击追加等待同一核心结果依次放入，可取消；保存/导出/手动计算等待排入完成，取消会撤回延迟操作并提示未保存。追加期间暂不可手填上一动作的时点，待新动作放入并选中后再开放。原装配流程已加强为逐条核对六动作及0/1400/4000/5300/6600/7300ms，避免“报告打开”掩盖漏排。复制片段跨度取实际占轴，项目仍只保存原语义输入；20ms与Shift四格80ms统一，视图轴长变化不扩展核心计算范围。

最终冻结R5受影响5文件163项通过97.60s；同一最终构建桌面1440/窄屏390共38项实际流程全部通过7.4分钟，包含快速输入、取消延迟保存、滚动拖拽、框选复制/点击其他动作/删除、撤销、连招真实派生、培养切人跨方案、保存刷新及JSON恢复。原普通构建24.77s通过，路由/窄屏主流程2项15.1s通过。未重跑整仓341文件，不将历史整仓结果冒作本轮全量。

当前网址为 http://127.0.0.1:5186/?v=rc3-final#/workbench ，静态根`dist-cn-boss-rc3-final`，服务PID14820。已核实并停止旧51348，保留旧三代`/assets/`供已开旧标签页读取，项目v18及原cn-boss草稿不清空。范围仍为固定Boss不攻击、默认命中、20ms/含尾段观察短于40秒；反击/位移/空中及完整队友奇波联动暂缓，第二被动统一未接线，完整角色与实战一致性未验收。最终产物及证据见 `work/cn-boss-release/CONTINUOUS_UX_STATE.md`。

最终静态服务1895/1440/390三种窗口实际复算均HP92096、0浏览器异常，旧标签页JS兼容及HTTP检查通过。发布包`releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.3-20261017T0815.zip`，30441852字节、659文件；7z完整性及包内全部文件/入口/验收标记检查通过。总JS gzip875017B/920000，原预算全部通过。引用/数据/diff检查通过，汇总见`continuous-verification.json`。所有测试/构建/打包均终态，仅14820为有意保留的用户网页服务；未提交、推送或外部部署。

## 2026-10-17 Endaxis更新与占轴/拖拽性能修复（rc.4）

用户反馈rc.3实际卡顿，先测量而非沿用“流程通过即性能合格”。真正参考上游Lieyuan621/Endaxis已从13b6905c干净ff到16d14c793d9ffa61bf2d0b9534c24ffcbe49f3e2（102提交，最新提交2026-10-16 23:13 +08:00），没有更新旧fork来冒充上游。新版已拆为application/simulation、ui/timeline及core，实读常驻Worker、单在途单最新待算、静态定义与状态分离、浅快照发布和手势局部预览；对照见`work/cn-boss-release/ENDAXIS_PERFORMANCE_REVIEW.md`。未声明参考库本轮构建或测试通过。

原工作台改为常驻线程，只发送小语义快照。来源加载/模板适配移入线程，源对象表/公式/程序等定义深冻结一次并共享，每次独立复制可变战斗状态；取消不反复销毁Worker，中间未算位置合并。去掉350ms固定等待。占轴仍走同一核心编译/验证/执行，只省略编辑不需要的完整trace/诊断指纹；完整报告按需生成，旧完整结果/指纹一致。FNV优化保持字节结果；不恢复HEAD/Ledger门禁。先注册线程消息监听再加载顶层await资源，避免冷启动首条消息丢失；停止三测页无用的旧按键/奇波预加载，保留普通工作台。

同机固定Boss样例：最初热操作2.37/2.38/3.37秒、五次普攻13.76秒；最终实际5186热操作107/108/107毫秒、五次1.08秒、冷启动1.92秒。另一组同脚本DOM测量3.06/3.10/3.32秒降至约55~60毫秒，重算中真实拖拽最大帧间隔333.3ms降至16.8ms，热编辑长任务22降至0；线程跨一次刷新由13次创建降至2次。长轴成本仍随动作数增长，未移植未经验证的全实体前缀切面恢复。

核心性能冻结后整仓346文件2818项通过823.76秒；最终时间轴加载40项3.69秒、同一最终构建38项桌面/窄屏实际流程3.7分钟、独立性能/真实拖拽/保存恢复10.4秒、普通构建28.36秒及2项原流程14.6秒均通过。源数据/生产引用/全部原预算通过，总JS gzip870253B；未放宽预算或更新旧golden值。原静态服务另1895/1440/390三窗口复算均HP92096、0浏览器错误，已保留旧四代assets与v18草稿。网页 `http://127.0.0.1:5186/?v=rc4-final#/workbench`，当前PID70272，根dist-cn-boss-rc4-final；旧14820已核实停止。证据汇总`work/cn-boss-release/performance-verification.json`，最新状态`PERFORMANCE_STATE.md`。

范围仍为小玉固定Boss不攻击、默认命中、20ms/含尾段观察短于40秒；反击/位移/空中及完整队友奇波联动暂缓，所有第二被动未接线，wholeCharacterAccepted=false。没有另建前端、提交、推送或外部部署。

最终离线包为`releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.4-20261017T0929.zip`，30307470字节、660文件；完整性/全部文件/Worker入口/性能验收标记检查通过，旧包保留。全部构建/测试/打包终态，仅用户70272服务保留，5183/5187预览服务已关闭。最新接续入口 `work/cn-boss-release/PERFORMANCE_STATE.md`。

## 2026-10-18 拖动中实时占轴与冲突（rc.5）

用户要求对照Endaxis 1.6，按住鼠标时就显示自身及相邻动作占轴变化、排开与冲突。参考库已从16d14c79干净快进到真正上游1caac8d7ef506d477ab97e080e6563a21ebfd38d（2026-10-17 17:29:17 +08:00）；上游无v1.6标签、package.version仍0.0.0，最新源码含1.6.3适配。本轮只核对源码，不宣称参考库构建/测试通过。具体借鉴见work/cn-boss-release/ENDAXIS_LIVE_DRAG_REVIEW.md。

原Workbench和TimelineGridPreview现在维护临时拖动事务：鼠标位置按帧跟随，同一常驻Worker持续处理临时语义轴并发布整轴占轴；即使持续移动也更新相邻宽度、形态和分行，等待时显示上次结果，冷却/窗口/能量失败实时提示。已提交动作作为固定抓取锚点，异步回包不会把位置拉回去或重复叠加位移；取消、失焦和方案切换使旧事务失效。松手只提交一次历史，完全匹配的结果复用，未完成时保留最后显示的占轴并明确标旧结果。项目仍v18，保存不混入临时位置或派生时长。

修复窄屏选中动作触发游标自动滚动造成4px抓取偏移；拖动期间暂停自动揭示游标，保留手动滚动。冲突条固定高度避免换行移动轨道；宽度/分行使用70ms过渡并尊重减少动态效果设置。全角色第二被动/固定Boss范围不变，未新增游戏公式或重建HEAD门禁。

已取得整仓347文件2824项通过（684.53秒）及最后受影响4文件160项通过（86.74秒），真实最终拖动10项通过（53.6秒）；连续1.5秒移动期间分别发布9/10次不同占轴，桌面/窄屏帧间隔P95约16.8ms、最大16.9ms。热单动作操作约108ms，冷启动约2.04秒；它们是本机固定样例数据，长轴仍随动作数增长。最终原38流程、静态服务和归档结果以live-drag-verification.json及LIVE_DRAG_STATE.md最新节为准。

最终交付：原38条流程2.9分钟全部通过，普通最终构建及2条入口/窄屏流程16.2秒通过，原预算全部通过（总JS gzip871950B）。网址http://127.0.0.1:5186/?v=rc5-final#/workbench，服务PID59488，根dist-cn-boss-rc5-final；旧70272已核实停止，旧五代assets及原草稿保留。原静态服务1895/1440/390三窗口实际完整复算均HP92096、0浏览器错误。离线包releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.5-20261018T0408.zip（30795053字节、660文件），完整性/全部文件/Worker与实时拖动验收标记通过。所有检查终态，只保留该用户服务；没有提交、推送或外部部署。后续接续入口LIVE_DRAG_STATE.md，禁止覆盖在线dist进行开发构建。

## 2026-10-18 用户录屏后的跟手修复（rc.6）

用户提供23.73秒录屏对照原工作台与Endaxis，确认rc.5仍有相邻边缘追赶及抓取块上下跳行。撤回仅以rAF16.8ms判断丝滑的结论：同脚本448个位置变化帧，rc.5边缘P95偏差32.625px、最大38.375px、抓取Y漂46px。参考Endaxis的timelineVisibleSkillEnds，将块体显示边界与核心执行事实分离；同核心已执行前缀提供真实自然结束显示上限，不另算一套游戏规则，不修改完整数值、hit/独立尾段或保存输入。

rc.6显示边界逐帧跟随当前输入，超过自然结束保留空隙；固定被抓行，其它标签避让，移除宽度动画追赶。待确认显示区间清楚标识，旧位置冲突只作为“上次检查”提示。回归还发现输入框:value会被后台拒绝回包重绘盖回旧时点，导致change事件消失并丢后续追加；现使用独立文本编辑缓冲，选择/已提交时点变化才同步，新增真实延迟回包测试通过。

最终同场景边缘P50/P95/max及抓取Y漂均0px，rAF P95仍16.8ms。整仓348文件2828项705.27秒、最终受影响5文件164项81.41秒通过；原38条2.9分钟、实时10条50.1秒、跟手/异步输入2条19秒、普通2条15.7秒及性能10.4秒均通过。热单动作约107ms、冷1.96秒、五普攻1.21秒，冷启动仍有长任务。总JS gzip873163B，原预算、引用/数据/diff检查全过，未修改阈值掩盖失败。

已更新原地址http://127.0.0.1:5186/?v=rc6-final#/workbench，唯一服务PID60252、根dist-cn-boss-rc6-final，旧59488核实停止；六代旧assets和v18草稿保留。实际静态地址三窗口完整复算均HP92096、0错误。离线包releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.6-20261018T0623.zip（30796238B/660文件）完整性及全部文件核对通过。实测录像work/cn-boss-release/smooth-drag/rc6-final-drag-demo.mp4，汇总verification.json，最新接续入口smooth-drag/STATE.md。所有检查终态，无提交/推送/外部部署；限定场景与第二被动未接线、wholeCharacterAccepted=false边界保留。

## 2026-10-18 原编辑约定、完整普攻组与多选缩放恢复（rc.7）

用户要求继续沿用二测原前端约定。对照当前 Endaxis 上游1caac8d7的整组放置、移动事务与缩放锚点，原Workbench、ActionLibraryPanel和TimelineGridPreview已恢复标准动作名主显示、风味名小字。当前编辑目录15个动作的类别由原生hero输入槽核对，不按名称或技能ID尾数猜测其它角色；参考库本轮只读源码，未声称其构建或测试通过。

小玉普攻主入口现在一次点击或拖入完整连段，显式保留“单次普攻”细调。整组时点来自同一核心的连续攻击窗口、当前形态和来源输入许可，普通五段参考为0/360/980/1780/2300ms，强化为三段，不复制二测固定时序。整组成功后自动多选、一次撤销；保存和导出等待生成完成，取消、切换方案或过期回包不写入。其它未接整组计算的角色不虚构完整连段。保存模型仍v18，使用既有generationBatch；命令模式和派生结束时间不写成新的战斗规则。

接回原批次选择、复制、删除、偏移与对齐，三测按20ms操作；范围选择按实际时间顺序，快速混合追加与保存恢复保持顺序。Ctrl/Meta+滚轮以鼠标为锚点缩放，Shift+滚轮横向滚动，按钮/滑条围绕视口中心；拖动中缩放不修改语义时点或组内间隔。修复窄屏从边缘向内拖动却反向滚动造成20ms偏差，以及缩小后scrollLeft像素取整引入位移；固定实际抓取块，其它标签允许避让，避免多选低倍率重叠。

最终整仓349文件2830项通过776.49秒，最后受影响4文件160项通过87.03秒。最终限定生产构建原38、实时10、跟手2、新编辑20共70条网页流程全部通过；普通构建25.98秒及原2流程20.8秒通过。新流程覆盖桌面/窄屏完整组拖入、强化组、混合队列、多选范围、批次操作、拖动中缩放、边缘滚动、取消撤销、草稿及JSON恢复。首轮实时检查8/10的失败证据保留：窄屏脚本停留新增边缘滚动区却假定屏幕原位时间不变，改用可见区检查静态冲突后10/10；新增流程独立验收边缘滚动，没有关闭功能或放宽断言。

跟手复验448个变化帧边缘误差P50/P95/max与抓取Y漂移均0px，帧间隔P95约16.8ms；热移动约108ms、冷启动约1.99秒，冷启动长任务与长轴随动作数增长的成本仍存在。总JS gzip876064B，原预算、引用、数据检查通过。上述本机固定样例不等同全部角色或场景性能。

当前交付http://127.0.0.1:5186/?v=rc7-final#/workbench，唯一用户服务PID37276、根dist-cn-boss-rc7-final；旧60252核实停止，旧六代assets和v18草稿保留。实际静态地址1895/1440/390三窗口复算均HP92096、0浏览器错误。离线包releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.7-20261018T0800.zip（30802940字节/660文件）完整性及全部文件检查通过，接续入口work/cn-boss-release/editor-continuity/STATE.md，汇总同目录verification.json。所有检查已终态，只有该用户静态服务有意保留，没有提交、推送或外部部署。

展示及交互约定已写入AGENTS.md和回归用例，后续客户端接入不得回退。验收仍限定小玉固定Boss、不攻击、单目标默认命中、20ms输入及含尾段观察短于40秒；反击/位移/空中、完整队友奇波联动暂缓，所有第二被动统一未接线，wholeCharacterAccepted=false。

## 2026-10-18 同层动作块与真实伤害衔接提示（rc.8）

用户指出rc.7短动作因文字占位排成多层，且自然连段被误标为打断。原Workbench现按同角色单层显示，移除140px布局保留、138px延伸伪块及最小显示时长；块宽严格随实际占轴或明确标待确认的拖动区间变化。轴上只显示标准动作名，空间不足使用A1/E/Q等简写，完整名称、风味、时长与结束状态移到悬浮详情。动作库标准主名与风味小字、一次拖入整套普攻和显式单次入口保持。

原界面把主技能提前停止一律翻译为“打断结束”，混淆了运行时生命周期和伤害是否完整。现在利用同一核心已执行的自然前缀保留伤害hitKey，再与最终实际结算逐一核对，包括归属该动作的弹体和独立尾段，不比较总伤害或只比较数量。普通五段的1/4/8/4/8次伤害全部保留，第三段尾击跨越后继输入，显示“连段衔接 · 伤害完整”；Q完整出伤后接E也不标打断。E0→Q20实际少8次伤害，仍提示。原始mainSkillLifecycles.termination、技能停止、伤害公式与保存v18不变；缺少匹配证据或过期结果不冒充当前完成状态。完整报告复用匹配输入的证据，不增加交互模拟调用。

最终限定构建完成原38、编辑24、实时10与跟手2，共74条真实网页流程；覆盖普通/强化整段、多选连续排轴、不同缩放的同层真实宽度、边缘滚动、取消、保存恢复、完整报告后的提示一致性。普通构建和原2条入口/窄屏流程通过。首轮因旧脚本要求轴上段数长文字、图标和固定标签间距而失败，已按用户新要求改为紧凑正文、完整悬浮详情及真实定位容器测量；伤害、移动、撤销与保存断言保留。最终实图见work/cn-boss-release/single-lane/normal-visible-1440.png及normal-visible-390.png。

整仓原轮350文件/2830项中340文件/2819项通过，11项默认5秒超时，839.03秒；仅失败10文件按原时限单Worker重跑仍7项超时。最终将这些串行执行多次完整模拟的对照用例单独给予30秒执行预算，10文件50项原数值断言全部通过119.26秒。保留两轮超时证据，不宣称原整仓单次全过；未调整网页性能阈值。实际跟手448个移动帧，边缘误差P50/P95/max及Y漂移均0px，rAFP95约16.8ms；热移动110～138ms、冷2.04秒，冷启动仍有长任务。引用、数据和原包体预算通过，总JS gzip876732B。

已更新http://127.0.0.1:5186/?v=rc8-final#/workbench，唯一用户静态服务PID63916，根dist-cn-boss-rc8-final；旧37276核实停止，旧七代assets和原草稿保留。实际地址1895/1440/390三种窗口完整复算均HP92096、0浏览器错误。离线包releases/AzPr-Xiaoyu-FixedBoss-0.1.0-rc.8-20261018T0903.zip（30804482字节/660文件）完整性及全部文件检查通过。接续入口work/cn-boss-release/single-lane/STATE.md，汇总同目录verification.json；所有检查终态，无提交、推送或外部部署。

仍限定小玉固定Boss、不攻击、单目标默认命中、20ms输入及含尾段观察短于40秒；反击/位移/空中、完整队友奇波联动暂缓，所有第二被动统一未接线，wholeCharacterAccepted=false。同层真实宽度与不误标自然衔接的要求已写入AGENTS.md。

## 2026-10-18 按当前场景扩展全部三测可玩角色（进行中）

当前持久目标为将全部三测可玩角色接入同一固定Boss场景及原Workbench，不以静态目录或单动作兼容代替完成。原生hero表23条isUsable=1（含非图鉴主角/NPC可用记录），已批量核对103个常规入口并编译852个形态程序。所有第二被动统一未接线，反击与位移/空中攻击沿用暂缓范围。新日常流程已写入AGENTS.md：只构建/验证相关改动，用户明确要求发布才定版本、做发布验收与ZIP。

已新增可重跑的client-playable-roster.py及client-all-hero-sources.py，共用当前已解码控制/对象缓存，避免逐角色重复提取。实际消费的原生表与当前230内容缓存逐表对照一致，当前245的四容器复用声明继续保留。修复寒悠悠与红宝石定弦switchSkill替换映射被误当单ID的问题；后续字段补齐使用现有v9 getter证据，不按邻接偏移猜值。

通用来源输入组装器已接入原cnPlanningWorkerRuntime，仍走既有canonical核心。共用层已支持非零KeyFrame自身间隔、原生ClampForever边界、有符号动作时钟、独立组生命周期和普通伤害类型1..4；均保留当前客户端证据。23角色弹体闭包190份无缺失引用，带弹体单动作矩阵103入口中81参考执行、22明确阻断；参考执行仍有未处理效果，全部runtimeAccepted=false。真实Worker整套普攻矩阵14成功、9明确缺口，不等同完整角色可用。

原Workbench已接全部23个当前角色选择、标准动作名、来源等级槽、原Worker按角色懒加载与整套普攻；默认小玉及原计算/培养适配保留。其它角色暂用显式参考面板和零弦，培养装配、实际切人及完整效果仍在接入，界面和报告明确标注。来源图缺映射时整套操作拒绝，不写入半套普攻。第二被动统一未接线，固定Boss及原暂缓动作范围不变。

日常构建/预览使用固定dist-cn-development；明确要求发布时才定版本和生成离线包。本轮独立候选构建及原包体预算通过（总JS gzip894240B），原大chunk警告保留，引用审计通过。来源Python全量135项通过；前端受影响首轮28项过/3失败，两项旧目录顺序假设已改成显式角色身份，一项并发超时；失败2文件按原时限重跑10项通过，未把历史整仓测试冒作本轮全过。

已更新同一地址http://127.0.0.1:5186/#/workbench，服务PID63560、根dist-cn-development；旧63916核实后停止，旧八代assets和原草稿保留。实际5186网页1440/390两条新流程30.2秒通过：23选项、米砂完整四段、真实整组拖动400ms、撤销/重做、保存刷新和报告部分接入提示；原小玉入口两条8.0秒通过，原培养装配另在独立5187四条36.0秒通过。未升级rc、未生成新ZIP，完整目标仍active。后续构建须避开在线目录，或先停止当前预览再构建；接续入口work/cn-all-characters/STATE.md。

## 2026-10-18 全角色原生等级星赋与通用弹体条件（开发预览）

本节覆盖上方“其它角色只接受显式参考面板”的阶段状态。23个当前可用角色各自的等级、星赋阶段、节点与技能加级已接入原培养编译器，仍限定非小玉零弦、breakLevel=0；更高定弦和装配效果继续明确拒绝。原面板不再套用小玉，当前角色的阶段、节点和技能等级均来自本角色原生行。自身防御已独立进入公式属性3，可手填参考值或使用原生面板，和目标防御分开；卡塔露防御倍率技能通过实际核心结算。

通用层增加来源定弦的层控制条件、弹体自身注入次数和当前移动计时。注入次数在目标元素注入后更新、每次逻辑先缓存条件；移动切换会重置当前移动计时。默认命中场景中的纯空间条件仍保留未知，只有整条布尔条件已有确定结果才继续，并记录未还原的空间谓词；无法确定的分支仍拒绝，不把未知写成false。

真实cn-planning Worker完整矩阵103入口目前85参考执行、18拒绝；整套普攻仍14成功/9缺口。参考执行包含未处理指令、第一被动和资源等缺口，不代表完整角色完成。所有第二被动继续统一未接线。当前可重复命令为scripts/cn-all-planning-census.mjs（可选--native-panel/--characters/--skills/--output），证据planning-census-native-panel.json保留。

当前代码已在独立dist-cn-development-staging构建并通过原预算（总JS gzip895295B），普通构建18.59秒通过，引用和diff检查通过。来源定弦4文件31项、弹体5文件28项、最终培养/Worker3文件32项、原适配2文件13项通过；测试有重叠，不合计为整仓结果，也未重跑整仓。早期失败记录及实际修正保留在STATE。

候选网页1440/390共4项39.1秒通过：米砂整套拖动/撤销保存、卡塔露原生培养切到100级/保存刷新/实际报告。原小玉入口与六弦花之舞/四件套4项36.2秒回归通过。随后将候选新资源写入原日常目录、最后切换入口，服务仍63560/5186；当前静态地址又通过卡塔露2项13.6秒（含实际扣血、培养来源和无横向溢出）及小玉入口2项8.0秒。兼容旧标签页资产，草稿保留，无rc或ZIP。全角色目标仍在继续，下一步按剩余共用条件、原始技能映射、Buff子效果、资源、定弦和装配逐项补齐。

## 2026-10-18 原生元素层数查询、完整普攻扩展与头像修复

佩佩和夏儿已能按原生窗口一次放入完整四段／六次输入、整组拖动并保存恢复。共用层数读取复用现有效果时间线，同帧先前的自身注入对后面的轨道选择可见；共享世界提供实际执行的主动作和独立实例记录。新普通Buff只支持已核对的无子效果Cover/Overlying，复杂Buff或未实现元素依赖会明确拒绝，不能当作零层。

修复了公式数值ID引用不在原UObject闭包内的问题。client-all-hero-layer-dependencies.py按原生公式操作数追踪参数中的元素ID及子引用，23角色合计新增92份按角色缓存定义，255条引用均已解析。当前客户端内同ID的多个定义保留为候选；只有实际注入的实例参与计数，不把候选定义直接激活。GetElementTotalLayer按元素ID累计未销毁实例，包含Immune等非Buff类型，证据和源对象报告保留。

最终完整Worker矩阵103入口为89参考执行／14阻断，完整普攻矩阵为18／23参考成功；仍非整角验收。普攻剩余寒悠悠、兰香子、末音、艾妮丝和枫糖。当前初始效果状态为显式空状态参考，开场第一被动和外来效果待接，页面与报告已显示此边界；第二被动仍统一未接线。正定弦、装配和完整资源等最终范围保持。

真实静态网页验收另发现佩佩头像404，开发候选服务器的页面回退此前掩盖了缺文件。已新增当前客户端头像同步：从default_package 2302423原始包导出21个头像，两个主角的独立头像尚未解析，使用文字占位。原图片备份保留；队伍、时间轴、切人标记和角色选择器统一地址解析。验收新增真正浏览器图片解码，防止HTTP200的页面回退冒充有效图片。

最终现有5186静态服务9项1.3分钟通过，包含23头像解码、米砂整套拖动保存、卡塔露100级培养与实际扣血，以及佩佩／夏儿两种宽度的整组移动400ms和保存刷新；原小玉完整计算另2项通过。候选此前8项及小玉培养装配4项通过，首次静态头像404的两条失败记录保留。Python依赖解析3项、闭包／培养5文件58项及最后层数保护／头像组件3文件13项通过，有重叠且未重跑整仓。原包体预算全部通过，总JS gzip897932B，引用、diff和普通构建通过，原大chunk警告保留。

服务仍PID63560，地址http://127.0.0.1:5186/#/workbench，继续使用原dist-cn-development。构建在独立staging完成，再逐文件更新变化资源、最后切入口，保留旧内容哈希资源供旧标签页读取；不升级rc、不生成离线包。全角色目标active，后续从14个入口和5个普攻缺口及其余未接效果继续，详见work/cn-all-characters/STATE.md。

## 2026-10-18 原生技能槽与新增三角色完整普攻

本轮将来源技能槽替换、覆盖重施、驱散及到期复原接入同一核心。原始槽从当前角色原表读取，公开输入先查询当前槽，再选择实际技能和形态；旧小玉只切换子序号的路径保留。原生BaseElement按float32累计delta×scale，当前20ms未额外变速、更新后置参考下，4000ms配置在4020ms更新点到期；不会恢复其它叠加来源的旧序号。报告新增技能槽替换／复原表及持续时间来源。

兰香子的type3弹体接入独立的当前移动计时，仍不声称还原抛物线空间轨迹。艾妮丝读取原生初始碰撞关闭状态，开启后的下一逻辑更新才接触；关闭清接触重入记录、不清元素注入计数，真正几何替换继续拒绝。末音可按父Buff生命周期选择形态，未执行的365／372子属性继续标待接。复杂Buff的父存在状态与未知子效果不再混为一谈，已解析注入型触发器按精确子图记录依赖，未解析施法仍保持保护。

真实Worker红宝石E→来源许可时点强化普攻已通过：实际强化形态、槽位／到期来源可见，伤害增加，未接火共鸣消耗／overdrive效果继续unhandled。全量矩阵103入口目前94参考执行／9阻断；完整普攻21／23参考成功，仍缺寒悠悠和枫糖，开场第一被动、完整资源、正定弦和装配等最终范围不变。第二被动统一未接线，不以这些参考结果代替整角完成。

原工作台候选17条真实网页流程2.4分钟通过，覆盖新增兰香子、艾妮丝、末音完整连段／400ms整组拖动与保存，红宝石E后强化输入和槽位报告，以及米砂、卡塔露、佩佩、夏儿及头像回归。槽／原索引／Buff／培养4文件44项、移动计时／碰撞／槽4文件31项、父子状态与真实强化输入2文件8项、报告等4文件14项均有通过记录，存在重叠，未跑本轮整仓。早期缺口测试失败记录保留，未跳过未知效果换取通过。

独立staging构建及原包体预算通过，总JS gzip899702B，引用和diff检查通过；普通生产构建通过，原大chunk警告保留。本轮继续只更新现有开发预览，不定新版本、不生成离线包。最终实际静态服务验收和下一步以work/cn-all-characters/STATE.md最新节为准。

## 2026-10-19 条件切换与原生属性层注入

璐璐卡星决技现在按原公式检查四弦技能切换；零弦不会再因该未触发分支而阻断整次计算。红宝石星决技的多层属性注入已走原生层数控制及子元素各自条件，进入同一效果时间线和最终扣血；原生九层增伤在实际结算测试中使1000伤害变为1180，到期后恢复1000。男女主角星鸣技的600ms父Buff不再把frequency误解为周期：当前frequencyType=None不匹配原生战斗计次事件，真正计次和外部Lua回调仍待接。来源和原生汇编证据均保留在work/cn-all-characters。

完整103入口生产Worker矩阵planning-census-conditional-properties.json已收终态，98项可完成参考执行／5项阻断；仍缺寒悠悠与艾妮丝的V2类型、佩佩星决和西芙莉雅入场的空间分支、莉莉星决的Stack目的注入。所有runtimeAccepted=false，第一被动、全部资源、正定弦、装配和未接子效果仍在完整目标中，不以98项或公开目录替代整角完成。

相关单元、最终HP、真实Worker及报告10文件51项通过，追加报告/结算2文件7项通过，有重叠、不累加。独立日常候选构建及原三包体预算通过，总JS gzip900926B，触及900000B预警线但未超过920000B硬预算；普通生产构建20.16秒通过，原Sass/Vite警告和预算记录保留，未放宽阈值。候选新增8条真实网页流程57秒通过，已更新原5186日常服务；原地址12条含米砂整套和红宝石连续输入的流程1.8分钟通过，小玉E/Q及六弦花之舞四件套另4条35.1秒通过，无网页错误或横向溢出。属性叠层表桌面/390截图已目视核对。全23完整普攻复核仍为21成功/2阻断，未提升整角验收。具体证据与下一步见work/cn-all-characters/STATE.md最终交付节，不生成新rc或ZIP。

## 2026-10-19 V2与来源风印记

寒悠悠星鸣、艾妮丝星决已按原生InjectOnce=0分派接入同一V2执行器。type0/2都在Update通过重叠检测进入InjectToTargets；type1在Start直接注入，type3仍需其实际姿态，不因本轮放行。原生maxTargetCount为0时不限量，不表示没有目标。莉莉星决的Stack目的750已进入原共享风账本，持有属性进入最终回能；五层风把基准1回能变为原生Q16的66846/65536，未另建Buff计数。空风库存、无额外免疫/获取增强仍是明确的通用来源参考，真正第一被动、全部印记和养成装配尚未闭合。

最新全103入口Worker矩阵`planning-census-v2-stack.json`为101参考执行/2阻断，剩佩佩10100813及西芙莉雅10700121的弹体空间状态；完整普攻`normal-chains-v2-stack.json`仍21/23，缺寒悠悠空间条件和枫糖原始技能映射。所有runtimeAccepted/wholeCharacterAccepted仍false。

V2与层数/原Worker等11文件61项通过，实际未知施法保护等4项追加通过，和原42/30项回归有重叠，不累计。首次集成期望1.02遗漏Q16截断的失败日志保留，已改为精确Q16断言，未改计算或放宽阈值。独立候选构建及原三硬预算通过，JS gzip901859B，900000B预警和原Sass/Vite警告保留；普通生产构建24.60秒通过，引用及diff检查通过。候选新增3入口桌面/窄屏6项43.4秒通过，已更新原5186日常预览；原地址莉莉风库存/拖动保存与米砂整套连段4项49.3秒通过，小玉E/Q及六弦花之舞四件套4项33.9秒通过。实际桌面/390截图已目视核对，莉莉星决自然生成三条风库存0→1→2→3。最终接续点见`work/cn-all-characters/STATE.md`，不创建新版本或ZIP。

## 2026-10-19 属性子效果与完整出伤衔接

已核对全23角色第一被动的原生根与源效果，记录在`passive-source-census.json`，第二被动统一未接线。第一被动开场仍未自动执行：永久标记会打开残响等后续分支，初始化条件和相关机制需要一起接，不能只加标记后宣称完成。

本轮补齐一般直接自身属性的覆盖/共存/叠层，以及Cover父Buff的纯属性子效果。莉莉E的父137持有119，实际为攻击+4%；客户端内部调试名“减防”不再作主显示，属性和CHS名称以当前表生成。父刷新保持单层，owned随父清除，notDel独立。末音270的365/372按同一规则处理，未支持的触发器/其它子效果继续保留诊断。

实际生产Worker已验证莉莉E完整参考伤害由846变875；在来源许可的1060ms窗口接Q时，E伤害仍875、Q为1759；自然停止后5100ms晚接Q，Q为1694，反映攻击Buff已经到期。此为同一固定面板/不暴击参考，不代表整角或实机DPS。新通用寿命按原生MyFloat与float32累计，在声明20ms、动作后更新的未变速参考中，7秒到7020ms才到期，并保留同帧源顺序；真实冻结/系统调度仍待统一闭合。

9文件43项相关回归13.35秒通过，父子/自身属性18项有重叠，不累加。新子暴击Buff暴露了通用参考上下文未明确不暴击策略的问题，已在来源上下文补齐并继承到后续输入，未放松概率/样本保护；原始失败日志保留。完整103入口仍101参考执行/2空间阻断，完整普攻仍21/23；第一被动、完整资源、通用正定弦/装配目标未完成。

独立候选原三硬预算通过，总JS gzip904541B，900000B预警及原Sass/Vite警告保留，普通生产构建23.51秒通过，引用/diff检查通过。候选6条网页流程49.2秒通过，覆盖莉莉E属性、真实拖动Q早接/完整出伤/保存恢复，以及红宝石增强输入；已更新原5186，实际莉莉4项38.2秒、小玉E/Q及六弦装配4项34.9秒通过，无网页错误或横向溢出。实际390和1440属性表已目视核对，显示攻击+4%与覆盖生效，不误示成五层累计或减防。最终接续点见`work/cn-all-characters/STATE.md`，不升级rc或生成ZIP。

## 2026-10-19 第一被动首帧预载验收

原工作台新增“开场第一被动”开关，可与旧无预置效果参考对照并保存。当前从实际hero系统槽4及passiveSkillList、level1→control→skillsub_logic条件编译开场来源；原生条件检查为AND，条件3原实现恒真，条件4要求实体等于当前主控，另要求角色有效存活。首帧预载不占动作栏、不借用第一条动作，第二被动槽5严格不启动。预载时间仍为声明参考，真实客户端开场调度尚未对照。

末音限定增幅已按实际伤害Element.types筛选；小玉保留已有动作/培养/装备适配并补当前源205标记，六弦花之舞四件套与开场组合已网页验证。艾妮丝有一条Player目标15，未错误投给Hero，报告独立显示部分预载及待接；其他未知效果仍需补齐。兰香子的六弦监听器会先按原生概率准入，零弦未被准入时不再错误污染状态，真正有效而未知的处理器仍阻断相关查询。

撤回旧记录中“莉莉P1必然打开Q残响701分支”的假定：当前程序Own引用102001143扫描为空，仅资源库存出现不能证明执行。实际莉莉带第一被动可参考计算；以后只沿真实引用/事件路径接线，不据目录推断机制。

第一被动启用矩阵`planning-census-passive-final.json`完整103入口101参考执行，成功记录均包含真实启动条目；旧关闭参考`planning-census-passive-disabled-reference.json`同为101/103。启用模式完整普攻最终`normal-chains-passive-admission-final.json`为21/23，仍缺寒悠悠空间条件及枫糖技能映射。9文件34项相关回归14.45秒通过，先前36项和独立探测有重叠，不累加；所有整角成熟度仍未通过。

候选网页9项1.1分钟通过，原5186实际7项47.1秒通过，覆盖开关保存刷新、无新增时间轴动作、开场报告、艾妮丝部分预载和小玉高配。原三硬预算通过，总JS gzip906566B，900000B预警及原Sass/Vite警告保留；普通生产构建23.96秒通过，引用/diff检查通过。已更新同一开发预览，不生成rc或ZIP。默认仍为关闭的验收对照入口，完整目标必须继续补齐Player/触发器/召唤等效果、自动启用、正定弦/装配和其余缺口，不能以预载条目或当前参考计算数量视作全角色完成。

## 2026-10-19 第一被动事件与共享火印记

红宝石第一被动可以注册实际BeforeSkill监听器，按原生技能标签2识别重击输入，零弦6秒一次添加1层共享火印记；解锁分支8秒两层已作源fixture验证，通用正定弦界面仍未开放。火库存按初始0层、40秒内无衰减参考进入原资源持有属性和最终扣血，无额外第二套伤害公式。原先873→882只是旧参考切片，弹药清除解释当时有误，不作为当前完整连射的数值或整角证据。

上一轮有两处误判，现撤回：当前公开10300201说明重击就是补充6发弹药，不直接出伤，不能因零伤害推断缺释放段；103002049的公式A20是寿命，实际扣层数量来自destroySelf=1。已改为真实部分扣层，并接入阶段切换时清除旧Cover形态，避免旧定时器在第10枪后错误复原普攻。

该历史阶段11文件61项、两次网页验证及包体检查均保留，但当时仅验证了单次强化输入，不能证明完整弹药连射；“准备后只有1次强化输入”的结论亦撤回。当前实现已能按来源装填及库存展开6/12次射击，仍在执行本轮完整回归与原工作台验收，尚未替换线上阶段。最新交付与缺口以work/cn-all-characters/STATE.md为准，不生成新rc或ZIP。

## 2026-10-19 红宝石弹药与完整连射

已按当前公开技能说明纠正重击语义：补充6发弹药，4秒内普攻可进入强化连射；不直接出伤。原生Immune.Parse读取destroySelf作为扣层计数，公式2负责寿命，因而049每次消耗1发；旧A20全清除解释已撤回。SingleLayer清除Cover技能形态也已接入原驱散器，解决旧208/209等定时器在第10枪后错误覆盖后续226的问题，保留原生重置为0而不复活旧形态的规则。

一次点击／拖入普攻现在按真实库存与输入窗口展开完整资源链：装填6发生成6次射击，满12发生成12次，逐发扣到0且所有预期hit完整。核心在一次输入展开中逐步推进，前端仍保存原语义动作和同一generationBatch；窗口/形态/时间来自同一核心，没有按技能后缀拼接。源容量22只是包含高阶来源的输入预算，不表示零弦固定22段。普通无弹药连段仍为3次，全23角色此前可用普通连段的技能与时点没有改变。

原工作台完整报告新增资源与状态层数，直接投影同一效果时间线。六发保存动作重放的最终HP和全部预期hit已验证；满弹探针严格要求库存0、射击数等于初始库存、无unverified，避免部分链ok=true被误当完整。满弹参考探针约20.94秒，旧外层方法约50秒但未完成，二者不是等价性能对照，也不作为丝滑验收。

本轮12文件48项相关回归39.18秒通过；全103入口仍101参考执行、2空间阻断；完整普攻仍21/23，普通链与上一阶段全部同序同时间。候选7条真实网页流程3.2分钟通过，含红宝石两宽度的15动作轴、真实400ms拖动、保存刷新、满12发层数和完整报告，以及米砂、莉莉风库存、小玉高配回归。日常构建原三硬预算通过、JS gzip910592B，900KB预警及原Sass/chunk警告保留；普通构建24.49秒通过，引用/diff检查通过。已原子更新同一5186开发预览，实际3项2.4分钟通过，额外验证桌面/窄屏滚动到库存表末尾的1→0行；截图已目视核对，无网页错误或横向溢出。未创建rc或ZIP。完整全角色目标及第二被动统一未接线的边界不变。

## 2026-10-19 空间条件边界与漏发射修复（验收中）

寒悠悠首段原先因ParallelBullet单发未被执行而没有伤害，现已接通当前count1/slot0单发。完整五段输入0/320/960/1500/2360ms已能生成和保存重放，前3段1/2/3次已接入命中全部保留；已接入HP464、削韧107只是当前切片，A4/A5的480059/480060召唤实体与相关自身注入仍待接，不能把它当整套总伤害。原时间轴和报告会明确标记相关动作“召唤战斗待接入”，不是打断，也不是完整出伤。

西芙莉雅入场的目标注入在默认命中参考中可结算。原生空间分支仍为null，当前仅证明投递事件先于可能的停止；完整源顺序区分同毫秒子步，未知改速必须有同逻辑tick独立停止。目标/自身事件保留，不接受轨迹或实体生命周期；佩佩可影响80ms重复伤害的TargetPosDistance仍需实际状态，不能用相同证明放行。

全局数字元素ID的歧义另从原生GetElement查明：其固定格式路径为Config/Battle/Element/Assets/ast_{id}.asset，并非任意同ID库对象。当前5角色28处引用与等级绑定已按该路径修正，保留所有原候选及UID对象。动作6已识别为优先级0的目标获取，真正执行时仍需目标状态；米缇星决对此明确拒绝，未用跳过动作维持通过数。当前正在复核完整矩阵与原工作台，尚未部署本阶段；仍不生成新rc或ZIP。

本轮后续全量复核中，最初新发射路径把原先漏发射所掩盖的ID歧义显露为硬阻断，未将新发射撤回成0伤害。按当前原生GetElement默认路径修复5角色28处引用与等级绑定后，完整103入口最终101参考执行／2阻断：佩佩星决的目标点距离会改变重复伤害，米缇星决的10800310弹体确实执行目标获取，目标状态尚未绑定。23套普通连段最终22参考生成／1阻断，枫糖仍缺真实公开技能／控制来源映射。矩阵新增pendingDamageCount，寒悠悠2处召唤、米砂10处和艾妮丝9处未接延迟/批次发射显式保留，不能把输入可生成当作数值全量。

本轮11文件53项相关回归31.15秒通过；ID/动作6更新后的9文件42项24.93秒通过，结果有重叠、不累加。原三包体硬预算通过，总JS gzip912426B，900KB软预警及Sass/chunk警告保留；普通生产构建22.42秒通过，引用/diff通过。候选7网页项2.3分钟通过，已更新同一5186开发预览；实际5项48.5秒通过，含寒悠悠/西芙莉雅桌面及390真实400ms拖动、保存刷新、已接入伤害与空间/召唤待接提示，小玉高配回归。实际提示截图已目视核对，无网页错误或横向溢出，未生成新rc或ZIP。最终接续点以专门STATE.md为准。

## 2026-10-19 延迟与批次发射

米砂与艾妮丝的延迟、批次发射已进入同一生产核心。发射代理独立于主动作计时，续接或结束主动作后仍可创建已安排的弹体；原生零延迟在Init立即执行，延迟按LiteTimer首次零增量、float32固定帧累加及原生阈值比较执行，不能直接加到动作起点。多发按实际born数组和shootSlotId逐条执行，未将bulletCount再乘条目数量。全局宿主更新顺序尚未实测，本次明确使用“创建后的下一世界更新”、存活owner、camp/entity全局scale1参考；批次角度及出生姿态仍未宣称还原。

真实来源重放验证米砂前两段2／4次命中、艾妮丝三段2／3／7次命中，续接后尾段不误标打断，低初始能量能够回能。米砂整套原10处发射缺口已经消除，新暴露的6处全是第三段召唤unit480042；寒悠悠仍有unit480059／480060召唤待接。这些动作保持明确的待接入标记，不把已接入伤害当作完整总伤害，也不根据“HP球”等调试名猜测召唤行为。

原工作台报告新增发射记录与时钟说明；短观察窗内尚未发完时显示待确认，保留原语义动作、批次及保存格式。通用角色的报告现在显示实际观察时长，不再出现数值缺失的“ms”。第一被动启用时的范围说明已与其预载结果一致，第二被动统一未接线。

全103入口仍101参考执行／2阻断，全23普通连段仍22参考生成／1阻断；它们不代表整角或完整伤害接受。原生目标获取及佩佩空间状态、枫糖真实桥接映射、召唤、其余P1／Player／印记消费、通用正定弦及装配效果仍在完整目标中。

候选5网页项与实际5186五项通过，覆盖米砂／艾妮丝桌面和390窄屏真实400ms拖动、保存刷新、6／12条发射及小玉六弦花之舞四件套。相关8文件51项、兼容性4文件15项通过，失败文件复核另10文件52项有重叠、不累加。首轮完整单测曾因5秒时限及旧断言／缺省合同问题失败；相关失败文件已逐项复核通过，不能把它写成同一源码整轮全绿。缺省合同接口已修复，独立尾段按原生max(末帧+1,配置)规则核对且保留完整伤害，来源拒绝范围未放宽。默认生产构建与原三包体硬预算通过，最终JS gzip914621B，原900KB软预警与Sass/chunk警告保留。预览继续更新同一5186地址，无新rc或ZIP；最新现场验收结果以专门STATE.md末尾为准。

## 2026-10-19 原生控制选择修复与枫糖接线

此前把枫糖视为缺少完整普攻来源映射，现已查明是导出器选择错误。当前AOT调用链及245热更C#均确认：先按mapped／grade／original技能ID取得控制，再读取技能等级；旧skill_level.subSkillId不能用来选择活动控制。枫糖自己的19900801等控制文件一直存在，旧绑定却选到19900301等诺诺控制。已修共用导出器、角色目录与运行时控制来源，未按编号相似性重写桥接字段。

23角色来源、弹体闭包及层数依赖已重新编译，全部既有共同control/form程序结构一致。原始等级行保留，实际controlId独立记录；属性型技能保留属性组，控制不可加载时不把表项当作可用技能。显式预载的第一被动进入可用表，第二被动继续统一未接线。当前热更代码复核见work/cn-all-characters/native-control/managed-SkillUtility.cs及managed-BulletTriggerPlayEffect.cs，未执行游戏代码。

现在23／23普通连段可参考生成；枫糖为四次语义普攻输入，实际派生01／02／03／04，时点0／480／1200／1820ms，已核对4／6／6／9次命中及保存重放。保存层仍写公开普攻入口，不写内部段号。旧导出器同来源、同角色／技能且匹配原始旧列的占位标签可按当前控制重算；未知、错误或缺失来源继续拒绝。原工作台增加折叠动作来源，可同时核对当前控制和原等级列。

全103入口仍101参考执行／2阻断，佩佩空间、米缇目标获取继续待接。枫糖纯特效弹体按原生normal优先级调度、保留未渲染记录，不生成伤害；其余召唤、动态被动、Player目标、通用正定弦与装配及完整队伍场景仍在完整目标中。23套输入可生成不表示整角或全角色机制验收完成。

本轮CN相关132文件714项中713项通过；唯一失败是新增用例混淆语义输入与实际段号，修正后相关5文件20项及最后3文件17项通过，结果有重叠。候选原回归5项通过，枫糖两个宽度另2项48.3秒通过，覆盖旧v18标签保存恢复、400ms真实拖动及连续两套8动作。原三包体硬预算通过、总JS gzip915665B，原软预警与Sass/chunk警告保留。当前已经更新同一5186开发预览，实际入口最终验收见专门STATE.md末尾；无rc／ZIP。生成前旧缓存保留native-control/previous-canonical，默认生成链已对齐，无需重复全包解码或建哈希权威。

## 2026-10-19 显式目标状态内核（预览未替换）

已从当前245热更C#核对目标排除、失败复搜、锁定与碰撞时间重置。内核可接受调用方显式绑定的过滤球查询及owner相对Q16距离，按原生顺序处理目标状态，并保留累计碰撞次数；不把默认命中当作球查询结果，也不对缺失距离填0。真实几何运动尚未绑定目标更新时继续拒绝。4文件34项相关回归通过，默认构建21.94秒通过，引用审计和diff通过；尚未做该内核的新网页验收，5186保持上一已验收阶段，未产生新发布包。

寒悠悠480059／480060已追到当前default230资源图与48005901／48006001，源图与旧导出逐字一致的核查已保存。生成即施放槽1，Delay4在施法结束后的等待链；属性创建时继承，技能等级来自owner原技能并可回退parent，下一步须接独立实体、创建属性与技能时钟。米砂480042有另一套图和注入／死亡流程，仍不能按调试名忽略。以上来源取证未作为召唤伤害接入完成；完整全角色目标、23／23输入生成与整角未接受的边界不变。

## 2026-10-19 寒悠悠普攻召唤结算（已更新原工作台）

用户已选择2米近身作为固定Boss参考距离，保持静止、不攻击、默认命中和第二被动统一未接线。运行时已接寒悠悠普攻4/5的480059/480060独立实例：主动作停止后继续出伤，生成时继承原段技能等级和无标签属性，按来源技能计数上限5及2500ms寿命结束输出，回能使用实例105/228加成交给owner。整套参考命中为1/2/3/4/4；第4段完整尾伤正常接续。该切片不等于完整寒悠悠或整角验收；重击480124/480125的额外Buff逻辑、米砂480042仍待接入。

缓存可由`python -X utf8 scripts/client-summoned-items.py`后接`client-all-character-runtime-data.py`重建，只消费当前已解码来源，不重新全包解码、不建哈希门禁。召唤源随角色懒加载，原工作台增加召唤记录。当前原生更新相位与几何仍为参考边界，2米声明不自动解决未绑定球查询。测试、最终构建与原5186网页验收进度见`work/cn-all-characters/STATE.md`末尾；不产生rc/ZIP。

当前已更新同一`http://127.0.0.1:5186/#/workbench`。候选7项浏览器回归通过；底层非网格出生修正后，原5186最终3项82.7秒通过，覆盖寒悠悠桌面/390两套10动作、400ms拖动、保存刷新、召唤记录与小玉六弦花之舞四件套。最终标准构建21.81秒通过，原三硬预算通过（JS gzip918817B），软预警及Sass/chunk警告保留。编辑器输入仍按20ms网格，17ms规划明确拒绝；底层实例能接受非网格出生，不应混为网页已支持任意毫秒。完整全角色目标保持进行中。

## 2026-10-19 目标Buff与条件读取（已更新原工作台）

已将通用角色的目标Buff/属性、来源条件与到期接入同一核心，原报告可折叠查看。寒悠悠星鸣技真实重放可见079焰火标记七次施加/刷新，最后到期；条件伤害按目标标记和原生抽样准入，未准入不作打断。条件火抗降低、召唤触发Buff的10%火伤属性与24秒owned到期已由真实源字段验证；重击自身AfterDamage回调和480125全体/自身/火共鸣路由仍待接，不能将数值叶通过当整段机制完成。P2仍统一未接线。

最新103入口维持101参考/原Pepe与Miti两阻断，23/23普通输入链仍可生成，均不是整角验收。扩展机制初次使候选超过920000B，现固定Boss构建只剔除未使用的旧编译分支，预算保持不变；默认核心/Node仍用原路由。网页曾因目录facade初始化被过早来源校验拦住，已将校验移至compile，真实网页启动和小玉原高配烟测已恢复。裸Node无Vite注入也已重放通过。最终网页与原5186更新结果见专门STATE末尾，不打新rc/ZIP。

本轮已更新原5186预览。最终候选烟测1项、随后6项桌面/390网页验收通过；原5186最后4项57.2秒通过，覆盖寒悠悠标记七次施加/刷新与过期、真实拖动、保存刷新、两套普攻及小玉原高配。最终标准构建21.90秒通过，JS gzip903770B，原三硬预算通过，900KB软预警及Sass/chunk警告保留。没有把未接回调或来源切片当作全角色完成。

## 2026-10-19 寒悠悠两段重击伤后触发（已更新原工作台）

480124/480125 的 AfterDamage 已进入同一调度：按实例与元素 ID 监听，第一段给角色增益，第二段给角色火共鸣并给召唤实例自身火伤。累计触发重放复用原 NativeLayerState，替换旧命令组，连续召唤刷新后不会被旧到期提前清掉。实例生成快照与后来自身增益分开；销毁时清掉实例 owned 效果。当前只验证单控制角色、无外部友方的参考路由，不代表全队传播完成。

实际第二段须通过重击窗口内的普攻输入进入备用技能10100341；原工作台已按实际技能显示“重击/H”，保存仍保留原语义输入。展示元数据由同角色公开动作与完全相同原生标签唯一匹配，不新增可输入技能，不在界面计算时长。属性52按源表显示“火属性伤害增幅 +10%”，报告区分角色与召唤物接收者。

最终相关核心6文件26项及展示3文件13项通过（有重叠，不作为单次全量测试）。真实网页新增两宽度2项、旧回归4项、最终显示恢复3项、原5186最后3项分别通过；覆盖实际拖动、第二段重击名、完整尾伤、保存刷新、自身/角色接收者及小玉高配。标准构建24.34秒，JS gzip907351B，原三硬预算通过，原软预警和构建警告保留。103入口仍101参考/2阻断，23/23普通链可生成，所有整角验收仍未完成。

固定预览继续使用http://127.0.0.1:5186/#/workbench，未生成rc或ZIP。常驻服务已恢复并确认HTTP200、实际入口与候选一致；恢复证据见work/cn-all-characters/preview-summoned-after-damage-restored-health.json。默认沙箱无法访问本机服务不等于服务退出，应在同一权限环境核对。后续继续条件回能208、剩余召唤/P1/正定弦/装配/队伍与两项空间阻断；P2仍统一未接线。

## 2026-10-19 弹体自身条件回能

寒悠悠101003208来自普攻第五段的101003016弹体，现已接入既有own来源绑定与selfEnergyChange调度。在事件发生时读取接收者205/211层数，再执行当前客户端的概率和数值公式、接收者间隔/锁定与最终上限；零弦整套普攻实测3160ms条件未准入，额外回能0。原工作台报告新增“技能额外回能条件”，可核对来源名、时点、条件与实际回能；显示不是另算一份能量。

本次只接来源明确的主角色owner、无共享、不可增强的SP类型。召唤物或独立实例owner、其他资源类型、共享/增强支路继续待接。正定弦入口仍未开放，条件满足及上限/锁定的显式fixture只证明通用计算分支，不能据此称寒悠悠四弦机制完成。原生概率保留零样本的包含边界，不用布尔强转替代。

候选真实网页3项通过，含桌面/390窄屏两套普攻、400ms拖动、两次保存刷新、两条条件未准入记录，以及小玉六弦花之舞四件套。相关5文件17项、最终5文件65项通过（有重叠）；103入口仍101参考/原2阻断，23/23普通链可生成。标准构建29.79秒，JS gzip908575B，三硬预算不变并通过，软900KB及原构建警告保留。已原地更新5186，无rc/ZIP；固定地址最后复验和常驻服务状态见专门STATE末尾。

## 2026-10-19 佩佩星决技来源空间分支（已更新原工作台）

佩佩10100813已能在当前固定场景参考计算。当前245代码确认发射器bindBone=false，配置中的RightHand不参与出生矩阵；单发Self/no-LookAt路径直接使用shootOffset与shootDir。距离条件realTarget=false缓存角色前方10米的配置点，与Boss初距2米分开；按原曲线和直线运动推进后比较<=1米，再执行原移除延迟。没有填固定true或把默认命中改成碰撞实测。

零时刻开始的当前面板参考中，距离条件于3320ms满足，100ms后3420ms停止弹体输出；该弹体11次伤害，整动作HP7314、削韧756、SP净变化-100。这些是已声明单位缩放/固定更新相位下的源计算，不是实机几何或整角验收。报告新增出生姿态、距离采样与停止记录，原时间轴和保存格式继续沿用。

最终5文件28项通过，含真实Q、全新运行时JSON恢复、无场景声明仍拒绝、旧负例和原小玉样例。103入口现102参考/仅米缇10800313动态选敌阻断，原101入口三值未变；23/23普攻链仍可生成。候选桌面/390及小玉高配3项23秒通过，原5186最后2项14.5秒通过。标准构建27.64秒、JS gzip909900B，原三硬预算通过，软预警及原警告保留。常驻PID41100、HTTP200、入口等于候选，无rc/ZIP。P2统一未接线，完整目标继续进行。

## 2026-10-19 米缇独立星决技与动态选敌（已更新原工作台）

米缇10800313已接入当前固定场景参考计算。当前客户端源码确认独立技能出生时复制角色位置、朝向和锁定目标；本组只有两条发射指令，由原Independent编译器显式传递静止坐标来源并保留实例身份。追踪、丢失目标后停止转向、重新选中不自动恢复、切换移动控制回到born点，以及逐步累计路程均复用原运动/选敌/碰撞节流模块。

范围查询围绕已推进的弹体坐标逐次计算，排序使用owner相对Q16距离。Boss以角色前方2米、存活可选的声明参考点参与选敌与追踪；默认命中独立保留，尚未代入真实NPC体型或被击骨骼，报告已明确显示。当前10800310在2500ms有候选但因排除当前锁而返回空，4540/6580ms已超15米、候选为空；3次弹体伤害后于7680ms累计路程341.001达到340而停止输出，实体销毁仍另属待确认。整Q参考HP1644、削韧77、SP净-100，不代表整角验收。

103/103来源入口现均可执行参考计算，23/23普通连段可生成，原102入口三值完全不变。相关5文件14项、Independent兼容4文件9项、补充时间轴完成状态2项通过（有重叠）；候选4网页项33.8秒通过，原5186最后两项15秒通过，含实际拖动、保存刷新、自然结束及原小玉高配。默认构建29.52秒、JS gzip911455B，原硬预算通过，软900KB及原警告保留。常驻41100、HTTP200且入口一致，无rc/ZIP。剩余审计见work/cn-all-characters/spatial/after-target-query-audit.json：米砂10700212仍有4个召唤伤害待接项，其余Buff/资源/培养/队伍继续，P2统一未接线。

## 2026-10-19 米砂恢复球来源与接触算法（运行时接线进行中）

已从当前客户端核对MiShaRecoverBall专用实体及其工厂映射。480041/480042两种球都没有技能槽；ItemBehaviourUtil.CastSkill对slot<=0直接返回，因此不执行旧图中未连线的48004201/02。真实接触后会按配置顺序注入效果，包含施加者生命上限3%的治疗与条件风/木增益；不能把它们当作敌人伤害或只显示一个HP球名称。

现有字段读取器已支持已知24字节ConfigArray<MyVector3>，保存原始有符号Q16。复用原getter识别器补出旋转及8个召唤点，原字段保持不变；原生盒/胶囊相交算法也已实现并验证端点、穿越线段及边界。当前unit105001的collider38源表已取到，但运行时胶囊绑定仍待接，未使用衣物碰撞组件或虚构默认半径。

自动导出命令为`python -X utf8 scripts/client-summoned-items.py --recovery-only --schema work/cn-all-characters/misa-summon/object-schema-current-supplement.json --out work/cn-all-characters/misa-summon/generated`。目前生成两种球、10个实际来源对象，runtimeIntegrated=false；21项解码回归、7项几何测试通过。通用召唤导出的物品/技能/控制完全一致，程序只多出已解析向量及对应诊断变化，未改写已接入角色缓存。拾取调度、治疗/过量治疗和Buff结算仍待接，原5186保持米缇阶段，不生成新包，也不宣布米砂4个pending已解决。

## 2026-10-19 米砂恢复球、回能与自身治疗（已更新原工作台）

米砂真实星鸣技10700212的4个自身注入窗口生成480041回能球；普攻第三段10700203的6个窗口经107002220生成480042治疗球。已按专用实体接入拾取、容量、寿命、回能、治疗/过量和第一被动条件增益，空技能槽不生成旧断开图的48004201/02。两种球的来源树只追加到107002缓存，其它原字段保持。导出元数据改为sourceOnly=true；来源导出与执行验收仍分别判断。

治疗进入原自身生命轨道，按角色生命上限计算，保留实际回血和过量。源表培养面板与手动参考生命独立于Boss生命；当前网页满血起始，受伤治疗分支已通过真实A3源的核心重放。球的条件父Buff为共存，风/木子属性按自身叠层各+8%、24秒，不随短父到期提前消失。SP原共享参数在单观察角色、无外部友方的声明参考下处理，不宣称队伍共享已完成。

沿用http://127.0.0.1:5186/#/workbench，原报告新增恢复球与自身治疗表。场景固定2米、双方静止、Boss不攻击、默认命中；恢复球额外明确源表站立胶囊、平地、Boss面向角色和固定随机流，实际身形与宿主更新相位仍待实测。原动作名、整套普攻、同层块、拖动、撤销重做和保存恢复不另造页面。

当前103入口及23套普通链均参考执行成功，pendingDamage均0；上阶段所有103单入口三值保持不变。这个计数不代表所有Buff、资源、培养、装配与队伍闭合，所有整角验收仍为false，P2统一未接线。候选核心8文件51项、最终桌面/390两项及390手动HP保存流程已通过；默认构建26.96秒，JS gzip917022B，原三硬预算通过，软预警与原警告保留。

实际5186最后两项38.7秒通过，涵盖米砂390完整操作/培养治疗/手动自身HP与Boss HP独立保存，以及小玉原六弦花之舞四件套。常驻PID41100、HTTP200且入口等于候选。完整单测首轮401文件3021项，3009通过、12失败（10个默认5秒超时、2条已过时断言）；仅对实际长重放用例声明30秒限值并按当前来源修正旧断言后，失败11文件46项复验全过。不把首轮写成一次全量全绿；日志和分类见misa-summon/full-suite-triage.json。所有本轮验证进程均已结束，服务保留，无rc/ZIP，完整目标继续推进。

## 2026-10-19 通用角色培养与公共装配链

已把原小玉的培养/装配路径接到全部观察角色：等级与星赋、装备强化/品质/品阶、已绑定的灵子和套装效果继续使用同一核心。原装配目录只补当前23角色定位，元数据及其它表逐项保持；灵子列表按当前角色定位筛选。Worker按需加载同一目录，原工作台与保存字段保持，未另建页面。

固定四件套7的来源样例在全部103入口和23套普攻链均执行成功，pendingDamage均0；符合已绑定灵子定位的9个角色额外带10121/10130样例。原无装配103入口三值、23套链的输入时点和实际技能逐项不变。此验证不是全部装备/灵子组合或全角色机制完成；未支持的灵子、套装、品阶、冷却等效果仍列出具体缺口并阻止计算。所有角色第二被动统一未接线，通用角色非零定弦与队伍联动仍在接入。

候选桌面/390已覆盖寒悠悠两套连续普攻和4个召唤尾段、整组400ms拖动与两次保存刷新、红宝石灵子、姬瑟贝露雷伤触发，以及阿比不满足雷伤条件的负例。原小玉六弦花之舞四件套和米砂治疗保存流程也通过；未把“已装备”误写成“效果一定触发”。候选JS gzip917037B，原三硬预算通过，软预警与原Sass/chunk警告保留。已原地更新http://127.0.0.1:5186/#/workbench，无rc/ZIP。

实际5186最后3项61秒通过，覆盖通用装配的两套普攻/召唤/保存恢复、雷伤灵子触发及原小玉高配；PID41100、HTTP200、入口与候选一致。完整单测首轮402文件3025项，3023通过，另2项仅默认5秒超时；两条实际长用例单独声明30秒后，失败2文件10项复验全过。不重跑全部402文件或把分次结果写成一次全量全绿。所有本阶段测试进程均终态，详情见progression/full-suite-triage.json及STATE末尾。

后续定弦来源已盘点23角色，发现寒悠悠二弦起E12→43、红宝石四弦起E12→43的源替换映射，以及71个初始元素声明、49个未在当前角色缓存的根引用（按角色计，含重复；其中小玉两根已有独立培养目录）。这是根引用接线清单，不是完整闭包缺失数或机制完成率。继续先补来源闭包、原始技能槽与等级继承和初始效果调度，保持固定2米、静止默认命中场景。

## 2026-10-19 定弦永久属性、基础初始化与分组

已将全角色定弦声明自动整理成懒加载来源，累计142对象（按角色计）及公式依赖；23份重复导出逐字节一致，已有解码值保持。本级初始列表已经含前级效果，初始化只执行一次；永久属性仍累计解锁。通用正定弦需使用培养面板，当前已支持的初始属性、标记和分组进入原同一核心。未支持的替换、触发、护盾或累计消耗等仍明确阻断，不继续用旧动作或0填补。

来源白名单按技能/子序号、最高优先级、同级OR及锁定处理；艾妮丝第一被动的施法前条件Buff也已接到原队列，零弦E保持84伤害，不能由机制补接推断原结果必然少算。报告增加定弦初始化来源，静态生命与治疗增幅按官方名称和单位显示，所有P2仍未接线。

全23角色1..6弦的单E、单Q、普攻链共414输入场景，236参考可执行、178明确失败，具体见grades/stage-census-summary.json。这不是全组合或机制完成率。候选已通过Lily6/Lulu6/Ruby1两宽度、Misa6修复单位后的两宽度，以及原小玉/寒悠悠回归；真实拖动、保存恢复均沿用原工作台。候选912458B，原硬预算通过，软预警及原警告保留。已原地更新5186，最后实际地址验收与完整测试进度见STATE末尾；无rc/ZIP，完整目标未完成。

上述阶段实际5186最后3项31.4秒通过，常驻PID41100、HTTP200且服务入口与候选一致。完整单测首轮406文件3058项，3056通过、2项失败；分别为长重放默认5秒超时、首次懒加载诊断前后捕获不同引用。只给该长用例声明30秒，并让测试先完成诊断加载再核对共享引用，保留严格toBe断言；两个失败文件115项82.15秒复验全过。不是一次全量全绿，分类与原始日志见grades/full-suite-triage.json。

## 2026-10-19 定弦星鸣技替换、等级与充能（已更新原工作台）

寒悠悠二弦起和红宝石四弦起的公开星鸣技，现通过原始槽及拥有等级映射到实际43技能；动作库和草稿仍保留公开输入。配置行与伤害成长分别核对：红宝石43仅有配置1级，伤害成长仍继承父星鸣技等级。未伪造子技能拥有等级或配置行。

冷却使用当前真实控制来源：寒悠悠24秒/两次，红宝石16秒/两次。沿原Q16/20ms时钟处理扣次及恢复，第二次可以连续释放，耗尽后第三次明确拒绝。开场声明闲置回满参考，服务器恢复状态未观察；额外冷却修正仍需单独接线。报告显示公开/实际技能、配置/成长等级、施放前后次数及周期，UI只展示核心投影。

新增四个桌面/390真实操作用例39.7秒通过，含连续E、400ms拖动、保存刷新与充能报告；原米砂六弦、璐璐卡六弦窄屏和小玉六弦花之舞四件套三项39.6秒通过。原地更新5186后，实际地址最后三项26.3秒通过。HTTP200、PID41100，入口与冻结候选一致，无新rc/ZIP。默认构建28.56秒、JS gzip914042B，原三硬预算通过，软预警及原警告保留。

103个零弦单入口的三值、实际技能和pending与上阶段逐项一致。对替换影响范围30条实际复验后，寒悠悠三个输入场景均过级别为1..3，红宝石为1..6；寒悠悠四弦以上仍有初始触发链缺口，不是整角验收。414表中的部分记录沿用此前实际运行，合并来源及统计见grades/switch-census-verification.json，不当作一次新的414全量执行或完成率。

补查23套完整普攻发现芃芃101007167自动追击尚未接入，当前22套参考可执行、1套明确阻断，其它22套输入时点/实际技能保持。此前23套可生成的阶段记录不能替代当前实际计算支持。167由A1来源注入，监听命中后切入10100702；已读出允许打断的技能槽，但尚未接主动作生命周期。不会删除原生依赖保护或忽略追击来恢复通过计数。下一步优先补此链，再推进其它触发、护盾和累计消耗；所有角色P2统一未接线，整角标志仍false。

本次完整单测408文件中341通过；沙盒临时目录权限使60个DOM套件未初始化、另7文件12项失败。正常权限下仅复验全部67个失败文件，431项86.04秒全过，未改生产代码、测试断言或全局限时；不是一次全量全绿。原始记录与分类见grades/full-suite-skill-replacement-triage.json。

## 2026-10-19 芃芃命中追击与连续普攻

已将芃芃真实A1命中后施放02的触发接入同一主技能链。当前2米静止默认命中参考中，A1于160ms命中并切入追击，追击在520/580/620ms出伤；02使用真实配置并继承父01技能成长。该单入口由82伤害/27削韧变为235/66，回能仍0，其余102入口三值与实际技能逐项保持。23套普通链均参考执行；芃芃为9个公开输入、10个核心主动作，续接时点已经包含追击，不能沿用旧漏追击时点。

内部追击并入原输入占轴和hit证据，用户动作库、拖拽动作与v18保存仍为公开输入；提前切E确实漏掉3个追击hit时仍显示打断。命中前插入另一条重击、再被旧输入追击替换的跨输入归属尚未闭合，当前明确阻止该组合，不输出错误的自然结束；后续还需补该场景的因果与分片显示。所有角色第二被动继续统一未接线。

芃芃1..6弦E/Q/普通链18个场景参考可执行。全角色103单入口、23套普通链，以及22个通用角色的前缀投影与独立完整重算对照已过；这些计数不代表全部高弦、Buff、护盾、灵子/装备组合和队伍机制完成。全部整角标志仍false，完整目标继续。

实际两套连段验收曾暴露超过90秒的追加等待，已修复重复前缀与静态定义复制开销。复用前缀时仍核对所有运行条件；编辑旧时点或培养会完整重算，最终模拟不跳过。指令定义只读共享，计时、资源和Buff状态独立。CPU采样、两组本地性能与完整结果等价证据保存在triggered-casts目录，不用单次指标代替真实页面验收。

桌面/390均已实际通过两套18个公开动作、Shift范围多选、未松鼠标预览、400ms移动、缩放与水平滚动同步、保存刷新及两次追击报告。桌面首轮滚轮目标不在可见视口，仅修测试定位后47.9秒复验通过；窄屏47.6秒通过。原寒悠悠二弦、红宝石四弦充能与小玉六弦高配回归也通过。最后边界收紧后的候选复验、原地址更新及健康核对见STATE末尾，不另建页面或发布包。

完整单测首轮410文件3071项，409文件/3070项通过，1项为旧Reader适配器缺少新能力属性；修复后连同缺字段和跨输入负例，3文件9项15.43秒通过，其中包含147项Python测试。全量后的小改与复验分开记录，不写成一次全量全绿；见triggered-casts/full-suite-triage.json。原硬预算仍保留，当前候选JS gzip917805B。

最终边界候选两项56.3秒通过后，已原地更新http://127.0.0.1:5186/#/workbench。实际地址最后三项58.8秒全过，包含芃芃两套连段的完整窄屏操作、红宝石四弦双充能和小玉六弦高配。原PID41100、唯一127.0.0.1监听、HTTP200，实际入口与冻结候选一致；原资源保留，无rc/ZIP。默认构建24.47秒，引用及CRLF语义diff检查通过。完整目标保持进行中，下一步优先补跨公开输入的追击归属与显示，再继续剩余定弦触发/护盾/累计消耗等机制。

## 2026-10-19 跨输入追击的归属与只读片段

此前暂阻止的A1@0→重击@140ms已接通候选：A1在160ms命中，停止重击并施放02。追击伤害归回A1，重击按原自然程序的真实缺伤提示打断；占轴显示为A1的140ms、重击20ms及自动追击2400ms。追击使用原工作台同层只读片段，点击选择来源，跟随来源预览和移动，保存仍为两个用户输入。

修改重击到820ms后，片段重新并回A1；撤销后恢复分片。新输入早于先前已编译追击起点时，预览缓存会失效并完整重算。A1追击中再切E造成的缺伤与重击原有缺伤分别保留，没有用新追击伤害补齐被打断动作。

相关6文件63项及最新5文件62项分别通过（有重叠不累加）。桌面/390实际验证两输入/三可视块、只读来源选择、多选400ms移动、未松开鼠标的片段预览、保存恢复及报告因果；进一步改变时点再撤销的两项28.6秒通过。20ms块在4x下接近2像素，测试沿用原缩放放大后选择，没有扩宽实际占轴。918507B候选保留原三硬预算；当前完整回归及原地址更新结果见STATE末尾，整角仍false、P2统一未接线。

本阶段完整回归410文件3074项全部通过，851.87秒；22个通用角色含片段字段的前缀结果也全部与独立完整重算一致。已原地更新固定5186，无新页面或发布包；最后实际地址操作和健康核对结果见STATE末尾。下一阶段按当前源码核对的免疫注册/过滤顺序接111001551→500，继续其它未闭合的定弦与角色机制。

实际5186最后四项1.2分钟全部通过：跨输入追击桌面/390、普通双组窄屏及原小玉六弦高配。原PID41100、唯一127.0.0.1监听、HTTP200且入口与918507B候选一致，证据为browser-cross-live.json与cross-final-health.json。所有本阶段验证进程均终态，原服务保留。

## 2026-10-19 消费包库存与冷却标记接线（源码阶段）

实际KeyFrame回执的消费权限已沿原Binder进入共享资源状态。法兰塔双资源包按来源顺序选风750或雷250，真实扣层与所选分支注入分开；运行权限关闭时保留资源但仍可注入。通用引爆和附加效果继续复用cnMarkEventCompiler，普通伤害／属性进入原目标编译器，报告可查看effects.consumePacks。

514原生类型为Block，重复注入应保留旧标记和到期时间；已补原NativeLayerState无子Block标记，相关连续消费／冷却断言及回归见STATE。完整一弦资源链仍在336→337反馈明确阻断，本批源码没有替换5186，不生成rc或ZIP。整角false，第二被动统一未接线。接续所需文件、失败断言修正和当前验证结果以work/cn-all-characters/STATE.md末尾为准。

## 2026-10-20 一弦六次追击与实际执行事件

当前245外层伤害执行代码已核实：AfterDamage在元素执行后发出，未要求实际扣血大于0。原有序元素回放现按共同包实际准入与事件开关发源事件，336注入337后，原frame29选择器读取其寿命；最终Adapter逐一核对对应实际包。仍复用原三值公式、时间轴与程序，没有另加模拟器。

法兰塔E后六次强化输入、553的6→0、首次第三段成功mask2／第二次冷却失败mask4，以及下次恢复普通技能01均已通过核心测试。原工作台桌面与390完整操作通过：一次普攻插入六次、单次普通起手、多选拖400ms、保存刷新与报告核对。报告可查看消费分支和命中后效果。手动1880早输入与网页4120自然追加为两个有效来源场景，不能混用绝对时点。

原候选JS曾超预算，已复用现有JSON外置加载机制处理完整装备事件数据，不删功能、不改预算。冻结候选917433B；是否已完成全量回归、更新固定5186以STATE最新记录为准。本切片不代表其它定弦、所有角色或装配组合完成。

本阶段完整回归412文件/3090项，3089项通过；唯一旧断言按实际注入依赖修正后，4文件24项定向全过，生产源码未再改。这些结果分开记录在immune/after-damage-full-triage.json，不合写为一次全量全绿。已用原updater原地更新5186；实际地址最后操作验证与全角色E→普攻→Q连用普查以STATE最新记录为准。原装备事件JSON外置前后329587字节完全一致。

固定5186最后四项实测已通过，原PID41100、唯一环回监听、HTTP200、入口与917433B冻结候选一致。法兰塔两宽真实资源链、多选拖动及保存刷新，以及芃芃片段和小玉高配均已在实际地址验收；见immune/after-damage-final-health.json。另23名角色零弦P1的E→普攻输入链→Q都能执行，仍保留未接项，动作完整性另取原预览事实核对；不把可执行与完整机制混同。

23角色的完整性补证已经完成：153条回执69自然结束、84完整衔接，没有缺回执或打断。对应固定2米、零弦P1与默认命中，不代表其它机制全部完成。

当前候选进一步接法兰塔二弦：永久本人盾、10秒触发间隔、获取后222+2000削韧效率、元素失去后驱散，以及拥有者监听生命周期。盾值复用原装备反应的Q16公式和原盾状态，削韧进入原结算；对照测试只去掉563数值时HP不变而削韧减少。KeyFrame先目标后自身的源顺序也已核对修正。来袭反馈／混盾等仍待接，P2统一未接。

本批只在908766B候选运行网页验收，稳定5186是否更新以STATE末尾为准；不将当前单元和核心结果写成已发布或完整角色验收。

护盾批完整回归413文件3096项全部通过，874.40秒；现已原地更新固定5186。实址最后三项（二弦桌面/390、小玉高配）全部通过，原PID41100、唯一环回监听、HTTP200且入口与908766B冻结候选一致，见immune/shield-final-health.json。没有新rc或ZIP。

后续优先处理跨角色共鸣和直接回能的真实未处理回执；仍不以153个完整动作或本批护盾证明全角色机制闭合。下一批来源记录在immune/NEXT_COMMON_RESOURCE_PROFILE.md。

当前候选已接普通直接自身SP，复用原条件/等级/上限结算，保持已发布bullet与恢复球路径。阿比E在低初始能量时实际恢复0.5/1，满能量时保留尝试而delta被裁到0；当前培养后实际等级由拥有映射决定，不能用显示基础1级代替。主角瞬时Cover回能按实际定弦条件求值，零弦拒绝、一弦生效；分享按当前明确单观察角色参考，不宣称队伍回能已完成。

火雷冰暗木地水的直接、LayerControl与独立Buff子获取已接共享库存/原持有属性。暗父节点的attributeID0包含十项嵌套属性，已逐项对照源记录；当前没有把光的追加回调或消费包仅凭名称当作已完成。此批候选910425B原硬预算通过，网页/完整回归与固定5186部署状态见STATE末尾。

本批完整回归415文件/3103项，3100项通过；3条旧召唤断言遗漏了新进入计算的E火共鸣，按真实源对象、接收者与创建快照修正后3文件12项定向全过，生产源码没有再变。结果分开记录在immune/ordinary-sp-common-full-triage.json。已用原updater更新同5186；最终实址检查见STATE末尾。下一步仍需光追加回调与检查/消费包，不代表完整角色验收。

固定5186本批最终4项实测52.1秒全过，原PID41100、唯一环回监听、HTTP200、服务入口与910425B候选一致，证据ordinary-sp-common-final-health.json。用户确认2米近身参考，仍保持Boss不攻击、默认命中；全角色第二被动统一未接线。后续只更新原工作台固定预览，日常不另出发布包。

## 2026-10-20 非消费共享印记检查（源码阶段）

复用原共享库存和消费包选择器接七个Self/Source检查，选中层数与扣除层数分开；只有实际本人控制回执可使用当前本人接收者参考，独立物品和弹体不套用。米缇的SourcePlayer查询、光检查／回调及其它消费仍留缺口；前序未接消费可能改变库存时，后续检查明确记待接，不凭剩余库存推算属性。

源对象补充只针对消费包引用的公共Stack父节点，7缓存补8对象且原值逐项保持，生成器同步复用同批公共资产。选中计数读取当前245 AzurFramework的consumePackElementCount，consume=false也会记录。诺诺239→240→245读取真实选中地层数，222百分比与原raw基线／额外值按原Q16属性方式合并，测试E接Q最终HP不变而削韧提高，未改技能倍率。网页候选、相关回归及固定5186更新情况仍以STATE末尾为准。

本批首轮417文件3114项全过且实址四项全过后，额外等级核对发现噜噜卡012的暴击率成长遗漏。继续复用原SP等级参数绑定器，检查包、Buff及拥有属性均沿真实拥有等级绑定；同一参数子表扩到全部当前source/grade元素并明确scope，未新增另一套技能等级规则。当前012一级暴击率+10%、三级+12%，相关来源行6781～6792；最新修正版的构建、网页及全回归状态仍以STATE末尾为准，不把前一冻结版全测记到新源码。

等级修正版912137B已原地更新固定5186。实际地址四项58.6秒全过（诺诺两宽、阿比SP390、法兰塔二弦390），拖动／连续排轴／保存刷新及报告均按原流程验收，原PID41100和唯一环回HTTP入口一致性已实际核对；common-check-owned-final-health.json保留证据。当前5文件22项定向、默认构建、原预算、候选网页与7角连用均过；修正版完整回归另在运行中，见STATE的17554，不挪用修复前417/3114。光、其余检查和实际消耗仍未完成，全角色P2继续统一未接线。

修正版完整回归已收齐：417文件3115项全部通过，845.73秒，common-check-owned-full-vitest.log。健康记录已更新为本批全测通过。该结果只覆盖现有接线与声明场景；下一批继续目标型检查/消耗与光，不提升为整角色全机制或配队优化可用。

## 2026-10-20 通用目标型共享检查

普通Damage分支的目标型非消费包已复用同一共享选择器、Native回执、TargetInjectionPackets和场景等级绑定。V2自身阶段执行不代表本轮已有目标结算；实际targetAdmitted沿回执传递，无目标时保留所选计数但不制造伤害。按源顺序只读取决定分支所需的库存前缀，未读光明确保留，真的依赖尚未实现的光获取时继续记未接。

佩佩Q本身先得1地，再检查2层；报告现在显示“印记不足”，不会误称没有印记。E接Q可选2地而不扣层，两个载荷084/190分别按三级参数36000/70560和原源行10635/10647结算。该路径原先漏掉额外目标伤害，已由核心开启/关闭对照、新网页两宽及保存拖动流程核实。

本批103基础、23普通链、23连用均通过，153回执仍69自然/84完整衔接；新网页3项及原网页5项均过，相关7文件34项通过，候选912764B原预算与默认构建通过。已更新固定5186，实址末验与本批完整回归进行中，见STATE最新句柄；不挪用上批417/3115，也不将这些切片提升为完整角色或光/实际消耗已完成。

固定5186最后四项实测41.0秒全过（佩佩两宽、单Q印记不足、芃芃片段390），target-check-final-health.json核实原PID41100、唯一环回监听、HTTP200且入口与912764B候选一致。本批完整回归仍在原1577运行，源码冻结；不能把上批417/3115当当前结果。没有新rc或ZIP。

目标型检查完整回归已收齐：419文件3123项全部通过，859.20秒，健康记录已更新。继续通用实际消耗；当前九类源图、计时/零分支/事件开关/控制准入取证见immune/COMMON_CONSUME_SOURCE_NOTES.md，不因已有源图就称生产已接完。

## 2026-10-20 实际消耗与通用副效果（候选）

实际消费沿原源选择器记录所选计数和真实扣层，再按实际执行目标路由普通Damage/Buff/Property及九类共鸣包装；P2 Cast不启动。雷/木Source属性、地/暗/水Coexist目标属性进入原状态与生命周期，不重复生成抽象属性。

火按198严格计时，每跳读取Source最近选中计数；197忽略伤害事件。属性Inject0仍施加时定值。冰394先于395，明确采用假想固定目标无额外控制免疫/不启用衰减参考，不代替真实enemy配置；Block不刷新。光997/996保留两个事件，光获取/持有回调仍待接，未知库存不造0。

新增“通用引爆与周期结算”表，连接核心已结算delta展示实际伤害和回能，不在前端重算。核心已核实璃完整轴消1火、六跳正伤害且197不发伤害事件；米砂消耗伤害与0.3独立回能；红玉E/Q无火时不造消耗。源级九类/Coexist/控制参考有覆盖，候选915387B原预算通过，全103基础/23普通链/23连用可执行。新网页和本批全回归以STATE最新记录为准，稳定5186仍上一阶段。

实际消费批已原地更新固定5186，当前915387B。新网页两宽及原六项候选回归均过，相关6文件35项、默认构建与原预算通过；实址最后四项1.3分钟全过（璃两宽、法兰塔二弦390、小玉高配），原PID41100、唯一环回监听、HTTP200且入口与候选一致，见actual-consume-final-health.json。当前只有本批完整回归46309仍在运行，源码冻结，不把旧419/3123挪用为本批全绿。没有新rc或ZIP。

该完整回归已收齐：422文件420过2失败、3142项3140过2失败，866.78秒。红玉旧断言仍要求277未接，现已用真实回执证明处理；诺诺则暴露纯检查未知写集合误污染共享库存，已按只读检查的实际注入图修复。另按当前C#与既有接收者证明开放独立Own→英雄的检查/消费，缺归属证据者仍保留未接。旧结果与修复分开记录在actual-consume-full-triage.json。

修正版915412B已更新同5186，原PID41100和唯一环回/HTTP/入口已实际核对，四项实址1.4分钟全过（璃两宽、诺诺390、法兰塔390）。相关7文件36项、默认构建和103基础/23普通链通过；当前新完整回归88782与全23连用1754仍运行，见STATE最新记录，不能宣称一次全量全绿。光持有、共享盾与其它前置仍待接。

修正版收尾结果：88782完整回归422文件3143项全部通过，870.04秒；1754最新23角色连用也通过，153条仍69自然/84完整衔接。健康记录已更新本批通过。旧两失败及真实修复保留在triage，不抹掉历史。本阶段解除冻结，下一批继续原生技能身份、光追加与共享盾，不代表全角色机制已闭合。

## 2026-10-20 原生光获取与追加（候选）

950获取已接入原Native共享库存，追加951走原超限公式与最后扣血。光首次就绪、五秒更新、Combine不重置、同帧清零返还复活与跨Player更新重建均沿同一源状态机；按注册序捕获广播快照，回调中新增950不追溯当前命中。951自身事件不关闭，不用HP正值判定AfterDamage。

获取时原生SkillId与当前触发action分开，倍率直接读当前951参数8；有限三秒/每三次/SkillTag11监听复用原通用控制器。普通条件伤害准入由Native与最终TargetState共用账本并验证下标、来源和相关参数，不重复抽样。零倍率与敌HP耗尽的核心对照、报告导入及生命周期边界已验证。

候选918595B原预算与默认构建通过，相关7文件39项过；全103基础、23普通链、23连用通过，153回执仍69自然/84完整衔接。夏儿、艾妮丝、枫糖两宽六项真实网页1.9分钟全过，含完整动作组、多选400ms拖动、保存刷新与光追加结算。当前仅候选，原固定5186仍915412B；原流程回归/本批完整回归与部署状态以STATE末尾为准。SourcePlayer、CD3和其它未接仍需继续，第二被动始终未接。

实际截图发现结算表顺序问题后，已按核心时间/来源路径排序，修正版918613B原预算和默认构建通过；艾妮丝两宽最终表顺序断言通过，原角色七项候选回归通过。现已原地更新固定5186，实址三角色六项2.1分钟全过，原PID41100、唯一环回监听、HTTP200且入口与冻结候选一致，见light-source-final-health.json。本批完整回归77074仍在原进程运行，不能把旧422/3143当当前结果。

该完整回归终态为425文件/3153项、唯一旧伤害断言失败（普通84+光15被旧断言84遗漏）。源级分解已核实，修正断言后3文件9项通过；保留原失败统计，不冒称完整全绿。当前已开始下一批光持有检查与延迟多发子弹：艾妮丝0弦120→134→418真正提供24秒重击增幅；原H三个延迟子弹与E多发子弹已沿原射手时钟接入，核心对照伤害确实变化。源级六弦421条件回能已接原能量通路，但六弦整角初始化的冷却/治疗触发仍未接，保持明确拒绝。新批的候选、网页与完整回归进度见STATE末尾，当前尚未部署本批。

本批919073B现已原地更新固定5186，原PID41100和唯一环回监听已核对。14项候选网页通过，覆盖艾妮丝两宽完整连用至重击与旧角色九项、101014受影响三发重击；11文件61项相关与1项逐枚子代反事实通过。103单输入、23普攻、23连用均过；153回执没有新增打断。当前新完整回归61415和实址3项29529仍运行，结果见STATE末尾。没有新发布包；共享盾/CD与高弦等未接仍明确保留。

实址3项已1.2分钟全部通过，light-own-final-health再次核对原PID/唯一环回/HTTP/入口和919073B候选一致。当前仅61415完整回归仍在原进程执行；未据此前相关测试或旧全量统计宣称完整全绿。

61415完整结果已收齐：427文件3158项全部通过，877.05秒。919073B阶段全部既定验证收尾，解除冻结，继续等级参数与共享盾/CD；整角验收仍未完成。下一批只读取证已证明红玉高弦当前参数空间确有业务影响，不用已过的光/子弹阶段结果替它背书。

## 原始技能参数空间错误修复

当前名单103002正式名为红宝石，此前“红玉”是说明误称。已修复四弦技能替换后错误取43默认参数的问题：动作仍是43，拥有等级保持继承12，参数改读原始12的现有profile。真实核心基础1/3→实际3/5的HP从原先固定4144修正为1017/1184，削韧119和能量0不变；两个方向的参数归零对照证明实际使用路径正确。寒悠悠数值与充能保持正常。

修复919191B已原地更新固定5186，原PID41100/唯一环回/HTTP/入口一致。相关7文件31项、默认构建、六项候选网页与两项实址全部通过，含实际改等级、拖动400ms、保存恢复及生命读数；详grade-native-final-health。上一427/3158完整统计属于919073B，这次小范围修复未再全量，后续机制整合后统一验证。没有新发布包；下一步共享盾/CD与治疗触发，仍未声称全角色完成。

## SourcePlayer共享盾（候选验证中）

卡塔露（108005，旧工作名Miti）Q的Player授盾入口已进入同一原生队列：50ms包装Buff归玩家持有，实际盾量归当前角色。SourcePlayer盾层数可用于427只读检查与175真实消耗，保留24秒到期、永久源、同ID上限1替换和原盾量公式。当前参考面板Q→E得到344点盾，持盾消费产生额外伤害；Self盾读取不借用Player计数，Player事件不会误发到Hero监听。外部主控间转移与CD/治疗触发仍待接。

103基础入口、23普攻、23完整常规连用均通过，153回执无新增打断；相关7文件33项通过。首个候选超原预算，改用已有JSON资源机制原样外置完整角色名册，文件字节一致，新候选904170B原预算通过。网页、部署及完整回归仍以STATE最新记录为准，不以这些参考切片冒称全角色完成。

六项真实候选网页115.8秒全过，包含卡塔露双宽Q→E、多选400ms、保存恢复、344盾/24秒到期/地消费与实际扣血，也覆盖光、原本人盾、高弦参数和全名册。904170B现已原地更新原5186；本批唯一完整回归83988及实址两项50464正在运行，结果不能用此前阶段统计替代。CD与治疗等仍继续，第二被动未接。

实址两项已19.4秒全部通过，player-shield-final-health确认原PID、唯一环回、HTTP和904170B候选入口一致。当前只有83988完整回归仍在原进程运行，未提前声明全量通过。

83988已完成：429文件3166项全部通过，899.19秒。共享盾阶段904170B收尾并解除冻结。冷却下一批已用真实核心确认璐璐卡与末音基础两充能被旧静态判断错误拒绝，先复用原充能控制器修正；剩余CD增减、118和条件触发继续，不能把基线全过当新CD功能已验证。

CD工作中已有真实核心进展：普通与基础/高弦充能共用当前源池，末音Q(-20)可使提前E合法，参数归零后拒绝；艾妮丝一弦118真实改变后续上限；卡塔露P1经真实Buff AfterGet/持有条件产生-1请求。当前8文件31项相关回归全过，网页ready候选投影和双宽交互还未验，原预览仍904170B，不宣称CD已对外可用。

验收同时发现璐璐卡Behavior召唤仍缺失，已补明确pending提示，不能再把零伤害/无pending误称完整E。后续将扩已有通用item图导出和执行，仍保持全部角色目标、第二被动未接的边界。

冷却ready已进入原工作台连续追加，前端只消费同一核心的可释放时点；末音双格用尽后15.02秒可追加，Q重置可使其提前，艾妮丝一弦按真实118上限提前恢复。双宽连续追加/多选400ms/保存刷新/最终结算4项及Q重置双宽与旧机制7项候选共11项通过。907279B原预算与默认构建通过，尚未部署，实际状态见STATE。

全103基础、23普攻、23连用均可执行，但153动作中新增5项待确认，原因是新检查发现兰香子、米砂、璐璐卡的行为召唤输出尚未接入。该变化是显式暴露原缺口，后续继续接通，不作为完整角色验收通过。

907279B冷却版已原地更新原5186，11项候选网页通过后开始本批唯一完整回归86012和实址六项65358；原核心使用明确20ms时钟参考，完整宿主首活跃帧/实机相位尚未等价验收。当前完整结果见STATE，不能用上一429/3166统计替代。下一步接行为召唤与剩余机制，第二被动仍不接。

实址六项已1.1分钟全部通过，cooldown-final-health确认原PID/唯一环回/HTTP和907279B入口一致。现在原工作台可验收连续重复技能与冷却重置；完整回归86012仍在运行，行为召唤缺口仍明确显示，不代表全角色机制闭合。

冷却86012已终态通过：431文件3173项、885.57秒。后续行为召唤候选已接璐璐卡 P1 两次 E 各自480068/40段伤害、ControllingHero空标记和创建技能有效等级；寒悠悠重击召唤也按实际等级4修正，保留原属性快照与回调。米砂 Q 按当前源两组三点生成六个恢复物，类型1容量与旧类型2恢复球分开；2米静止时点位不接触，不自动回能或治疗。

本批7文件32项、全103基础入口和受影响五角连续动作已过；908492B候选符合原包体预算，默认构建29.18秒通过。原工作台四项新双宽网页54.7秒全过，实际连续输入、多选400ms、保存刷新、召唤记录/出生点与最终扣血均已验证。当前唯一完整回归13563及原寒悠悠/米砂四项网页回归运行中，原5186尚未更新候选，不把当前局部通过称作全部23角色或实机等价验收。

908492B随后原地更新原5186，新旧候选网页8项及实址4项均通过，未生成rc/ZIP。完整回归13563已收终态：433文件3183项，2988通过/195失败；194条为新空列表push破坏旧无Buff合同，1条为旧召唤等级1断言。现已修复非空才追加，并按当前实际有效等级4更新旧断言；所有20失败文件和新机制用例共24文件266项30.17秒全部复验通过。保留该首轮失败记录，不宣称一次完整全绿，也未为这一处空操作补丁再跑第二套完整回归。

兼容修复候选908515B、原预算/引用/diff及默认构建27.58秒通过，原5186已再次原地更新；最新实址四项结果与服务核对以immune/behavior-final-health.json及STATE为准。只读来源准备同时发现兰香子实际是专用CoffinItem，不能因表里同名图就按CommonSkillItem播放slot1；真实出生选技、周期/死亡和新补6弹体/等级绑定详见immune/LAN_COFFIN_NEXT.md，仍未进入当前运行时，第二被动继续统一不接。

## 队伍切人与剩余动作（本轮进行中）

用户要求在原工作台增加切人并自动生成入/退场技，星携未冷却仍能换前台，按源判断原技能打断或留场，并限制普通输入到所属前台窗口。实现复用原切人类型、控场区间、共享实体世界、来源输入扩展及普攻整链，没有另建模拟器或拼接独立计算结果。

初始前台与动作库选中角色是两个概念：后者选择正在编辑谁的面板和动作，前者及轴上的切人块决定战斗控制角色。切人自动星携只读，移动、删除来源切人会重新派生；普通技能不能在后台输入。允许合轴的旧技能继续，退场星携须等真实离场树等待结束后再启动；未就绪时走无退场技的原路径。独立尾段仍有自己的时钟，瞬时切人不能挤短留场块。

队伍核心已验证两角色伤害与能量独立、培养/第一被动、CD中切回后普攻、普通打断、合轴延后星携及完整普攻链。默认追加点读取核心恢复日志和目标离场完成时点；普通切人短CD与星携CD分开。最新918341B通过原预算与默认构建，已原位更新5186/PID41100，无新RC/ZIP。四项候选网页覆盖1440/390组拖动400ms、保存恢复、星携CD中切人、整链普攻，以及真实三人队；原址三人队和桌面组拖动两项又通过。卡塔露实际无203入场槽，只派生其拥有的201，不能为凑数补造入场技能。

首轮22个“来源角色→小玉”参考组合的三个失败均已修复并单项复验：芃芃追击事件边界、米砂恢复物接收者、卡塔露盾能力合并。新增实际核心用例证明小玉拾取米砂球、Buff归接收者、ShareAll分别回能，以及按米砂来源MAXHP治疗小玉；共享盾切出/切回保留344原盾量并在原24秒到期清除，Player逻辑层不重复获取。12文件50项相关回归及新增拾取P1用例通过。最新全量437文件的67个沙箱失败文件（临时目录原子rename/WinError5）已在正常环境全部补验：7个Core文件43项、整个DOM项目60文件391项通过，合并覆盖437文件3201项；不是单次全量全绿，原日志均保留。22个基础组合全部可执行，但莉莉、璐璐卡退场召唤仍有pending，另有报告中的未处理效果，不能用“可执行”代替全伤害接入。

兰香子专用棺材、璐璐卡Q等剩余动作继续，不能将基础组合普查写成整角/整队完整验收。原召唤源生成器增加--coffin-only：复用已解码6弹体和全部等级绑定，补齐024/025/129/130/137生命周期闭包，原绑定逐条保持；130对象准备结果和CoffinItem Agent的3项可执行移植验证只在work中，runtimeIntegrated=false。下一阶段将这些动作接回原程序runner、Native层队列和弹体时钟；不按同名通用图播放slot1，也不伪造异步加载延迟。具体句柄和下一步看work/cn-team-switch/STATE.md，全部第二被动统一未接，反击/位移攻击仍暂缓。

## 莉莉退场光环接入与本批验收

原5186/PID41100已原位更新918538B，无新RC/ZIP。FollowedItem480122沿实际专用图和同一V2/Native层执行友方光环：创建201技能等级继承、活动成员接收、第一被动开启时切回跟随、Cover旧子释放、有限免疫清理均已验证。属性22实际为伤害减免，1级1900、12级3000，不能照元素名“加防御”当作防御属性，也不把减伤加入对敌输出。

本批全量439文件3210项一次通过；候选五项、原址两项真实网页验收通过，含组拖动、连续切换、CD跳过及保存恢复。默认构建、原预算、引用/diff审计通过；新增外置JSON与原文件字节一致。只补102001召唤和已缺向量，独立对比原预览确认已有游戏字段零变更。

完整记录见work/cn-team-switch/LILY_ACCEPTANCE.md与lily-final-health.json。全目标仍未完成：最新22个基础组合仅璐璐卡退场召唤仍pending，另有兰香子Coffin E/Q、璐璐卡Q及其它报告效果待接；不能以该组合普查或测试通过代替全角色完整验收。继续入口为LULUKA_NEXT.md与COFFIN_INTEGRATION.md。

## 璐璐卡退场治疗、条件回能与本批验收

原5186/PID41100已原位更新919571B，无新RC/ZIP。退场物件480066沿真实Ally KeyFrame进入原Native事件队列：六波治疗按实际接收者MAXHP和创建技能等级计算，Buff/SP均保留Owner、物件执行者、接收者三者身份。满血过量治疗仍按当前源码发送AfterReceiveHeal17。监听启用要求SourceGrade>=2；合格P1标记接收者才获每波5SP，AllHero范围忽略该选择器不使用的TargetParam2。291是定弦4标记，不能误当第二被动禁用；实际第二被动10800262依然统一未接。

本批全量442文件3220项一次通过，相关核心12文件51项、报告DOM7项通过；候选6项与原址2项真实网页验收通过，覆盖新增三人队治疗/条件回能/保存恢复及原有莉莉组拖动。默认构建、原预算、生产引用和diff审计通过。属性显示JSON仅字节等价外置，108002缓存已有游戏字段独立核对零改动。已查看原址治疗截图，并核实HTTP200及入口与冻结候选一致，详见work/cn-team-switch/luluka-heal-final-health.json。

最新22个A1→切人→小玉E基础组合均可执行且pendingDamage为0；这个覆盖面不能代替全动作完整验收。璐璐卡480061、Q Enemy310283及兰香子Coffin E/Q、其余Gameplay效果和共享队伍边界继续处理，wholeCharacterAccepted/wholeTeamAccepted仍false。Q真正AI入口已定位为UnitProperty.behavior→BattleBehaviortree.behaviorTree[0]，继续沿现有源解析链，不把Enemy当Item，也不凭槽号猜攻击循环。

## 兰香子CoffinItem生命周期接入中（本批未部署）

专用Agent已接原Native事件队列，出生标记、主人真实层数查询、普通/Q/定弦出生槽选择、周期档位变化及超限旧先死新再生均有核心用例。实际E→切到小玉的同一Core验证请求仍归属兰香子；报告保留executionPending，不把槽请求视作已释放伤害。当前仍明确保留native-coffin-skill-program-pending和原召唤伤害pending，共享技能runner、真实Item坐标弹体、最终扣血与06/09死亡技能继续接入。

101014缓存扩至130个召唤来源对象/6弹体，复用原补缓存CLI；补源首次因漏key/references被拦截，已修原生成器并补齐，独立比较仅bulletGraph/summonSource变化，已有角色字段保持。当前生产修改尚未构建、全量或网页验收；原5186仍是此前已验919571B，无新RC/ZIP。完整接续和本批实际句柄见work/cn-team-switch/STATE.md与COFFIN_RUNTIME_NEXT.md，不使用此前442/3220冒充本批验证。

本轮定向12文件53项通过，最新实际Core/Native2文件5项和报告组件8项通过。严格报告解析还发现此前未完成的行为召唤报告因缺少精确reason允许项整份被拒绝，已补入summoned-behavior-combat-unimplemented并保留来源动作/未知reason拒绝；原面板显示完整伤害尚未确认。这些证据只覆盖已实现的生命周期和报告通路，不代表棺材技能/弹体出伤已经完成。

## 兰香子原程序、弹体与最终扣血接入（本批仍未部署）

在上批生命周期上继续接通原技能执行器、原弹体及子代、Native Own和最终三值结算。已实际验证E切出后的周期伤害、Q出生变体、12级创建技能继承、E→Q超限死亡09、二弦出生7且角色第二被动不启动；另有当前源用例证明超限截掉旧技能尚未发生的命中，死亡技能仍能完成。升级Buff129→属性128现在按真实父子关系最多叠三层，029的独立Buff子项沿原队列执行。

本批12文件58项定向回归通过，最新Native6项通过；默认构建32.27秒、生产引用/diff审计通过，原Vite警告保留。当前没有本批全量、CN预算或真实网页验收，原5186仍保持已验919571B，无新RC/ZIP。完整接续见work/cn-team-switch/COFFIN_PROGRAM_NEXT.md。

召唤行为仍保留pending和整角false：一弦Item130的AfterSkill全队回能、480141021多条件伤害监听、冻结/控制及其余真正未处理项继续接入。程序执行完成只证明该程序已通过原runner发出对应事件，不代表所有子效果已经闭合。璐璐卡Q等剩余目标不变，不能用上述五个核心用例代替全角色验收。

## 棺材一弦技能结束全队回能

Item130已沿真实技能停止事件接入，包含自然完成和主动打断。当前源码证明SubSkillPlayer到末帧会发送SkillStop，AliveSkillSystem停止后发送AfterSkill6；0阈值仍可触发，不能把它猜作技能开始。监听按实际Item实例注册和注销，匹配48014105/07/08后向全队逐接收者发送3SP，沿原能量上限结算；角色第二被动依然统一未接。

实际三人队验证：兰香子2秒切出，2600ms出生07结束后，后台兰香子、前台小玉及未入场米砂各实际+3。主动停止500ms仅触发一次，死亡技能在660ms结束后释放监听；旧治疗事件未回退。本轮13文件62项相关回归、增强三人队单项和3文件11项定向用例通过，默认构建27.39秒及引用/diff审计通过。当前仍未本批全量、CN预算或网页验收，原5186保持已验919571B，不生成新包。

后续入口work/cn-team-switch/COFFIN_EVENTS_NEXT.md。六弦021已确认是对实际受击目标降低防御的AfterDamage监听（SourceGrade>=6、40ms、OR四元素），不是抗性或第二被动；尚须HP后目标状态联动。冻结/控制、原Hero弹体Own和璐璐卡等其它接入仍继续，完整目标未完成。

## 六弦HP后目标减防与末级圆形子弹

六弦021已按真实HP后事件执行，分别识别物件和英雄上的监听，并按客户端Item→Owner顺序分发。源配置实际为共存，每个监听保留独立40ms冷却，不能按Cover覆盖旧实例。022仍由原目标状态处理，属性3防御百分比削减，最多三层、持续24秒并刷新；实际Boss防御1000用例验证触发伤害不受自身新减益影响、之后同源伤害提升，原效果时间轴的同刻可见性与到期也通过。

同时补齐圆形布局3的原发射时钟和默认命中子代，消除006→009未绑发射器漏掉的12发真实伤害。真实几何姿态仍不冒充已支持，Ring布局也未自动放开。当前Coffin actionEffects已清，但目标冻结/控制、原Hero弹体Own等尚未闭合，仍保留召唤pending和整角false。

本轮16文件72项、加强的实际HP单项、圆形时钟5项及目标到期/条件2文件3项通过；默认构建22.37秒、引用/diff审计通过，原Vite警告保留。尚未本批全量、CN预算和真实网页验收，原5186保持已验919571B，无新包。下一步work/cn-team-switch/COFFIN_FREEZE_NEXT.md，066实际有source/target冻结，须接原时钟，不能因Boss不攻击而忽略。

## 冻结、控制与棺材候选完整批次

棺材自身source冻结已复用原反馈时钟接通，按实际Item身份推进技能与周期；21秒寿命仍按客户端调用的全局增量计算。当前参考中，后续出生命中推迟，首周期为3240ms、符合条件的出生07结束回能为2720ms，寿命销毁仍21100ms。物件不会因主人切到后台而按Hero规则拒绝冻结。目标095控制在现有无额外免疫参考下有Block/到期状态，107的相机派生明确未渲染。完整实例消耗原Summon未接标记，短观察窗保留观察不完整；第一被动开启的实际用例也通过，角色P2仍未接。

本批17文件90项通过，候选原工作台7项真实浏览器流程通过，包括三人组拖400ms、保存恢复、Cof结算/回能，以及旧角色/切人/整链普攻。默认构建31.56秒、引用审计通过。原预算917643B通过；三个JSON按原插件字节等价外置，未提高预算。**当前唯一全量93562仍运行，本批未部署，原5186仍919571B**。完整状态与后续原位更新步骤见work/cn-team-switch/COFFIN_CLOCK_ACCEPTANCE.md，不能拿候选验收或旧全量当作新原址验收。

## 棺材批次已原位部署与原址验收

唯一全量93562已终态0，446文件3242项一次通过（1078秒）。本批917643B已原位更新原5186，仍由PID41100提供服务，HTTP200且入口与冻结候选一致；未定新版本、未生成RC/ZIP。原址四项网页复验全部通过，覆盖新Cof三人队真实组拖400ms/保存恢复/回能，以及Lily、三人前台、CD跳过与整链普攻；已查看原址新截图，三角色实际3SP显示正确。当前没有运行作业。

冻结时序、周期、级别继承、第一被动及定弦、死亡技能、HP后目标减防、完整子代与目标控制参考均有本批对应证据；仍保持静止2米/默认命中/Boss无行动与无额外免疫参考，几何和宿主相位不声称实测。角色第二被动、反击和角色位移攻击继续按约定暂缓，wholeCharacterAccepted/wholeTeamAccepted仍false。完整健康记录work/cn-team-switch/coffin-final-health.json。

完整全角色目标继续：当前剩余五条目标位移和一条入场弹体Own都来自队友小玉（101010133及211→212），已定位各自源字段；璐璐卡480061/Enemy310283 Q及其余原Gameplay/动作矩阵仍需完成。下一步从work/cn-team-switch/STATE.md最新入口继续，不重复已结束的本批验收。

## 小玉入场真实风消费与固定Boss位移参考（候选已验，本批待全量）

原Hero子弹继承Own归属后，101010212的210消费包与510010 Buff已进入原Native层。消费权限和目标来自当前客户端实际注入调用，延迟执行保留触发当刻目标。米砂E真实产风→切小玉用例在7900ms消费1层，通用引爆832HP并产生约0.3SP；无风库存用例不消费、不伪造引爆。所有第二被动仍统一未接。

133实际位移类不使用通用概率公式，原[0,0]不是缺表。当前固定Boss参考记录该牵引效果的来源和生命周期，明确保持Boss位置不变，不模拟真实推拉或声称1.2米位移。报告增加这一范围说明；相机类效果仅记录未渲染表现来源，未知机制保持未接。

相关13文件88项、报告9项、默认构建36.91秒、原CN预算918346B和生产引用/diff已过。候选旧5项真实网页通过；新增入场用例首轮因期待“风印记”而原界面为“风”失败，仅修断言后单项通过，已看8.3秒832HP/0.3SP截图。唯一全量96235仍运行，不重复；尚未更新原5186，不能把候选当原址验收。

最新22个基础切人组合全部可执行且无待确认伤害动作，7角色13条其它actionEffects仍保留。下批璐璐卡物件追踪位移和Q AI、基础组合未接分类已分别整理到work/cn-team-switch/LULUKA_ITEM_MOTION_NEXT.md、luluka-enemy-source/NEXT.md、REMAINING_EFFECTS_NEXT.md。全角色与整队完成标记仍false，目标继续。

## 小玉入场批次已部署并实址验收

2026-10-20 18:32，唯一全量96235已结束，448文件3247项一次通过（1056.24秒）。原5186已原位更新918346B，仍PID41100，HTTP200且入口等于冻结候选；没有新RC/ZIP。原址四项真实网页复验全过：入场消费/引爆与SP、前台窗口错误拒绝及修复、Cof组拖保存及切出后全队回能、星携CD未好仍切人并继续整链普攻。新原址832HP/0.3SP及CD跳过截图已看。健康记录work/cn-team-switch/xiaoyu-entry-final-health.json。

当前无运行作业，完整全角色目标继续；本批早期“仍运行/未部署”状态已过时。目标几何仍是固定Boss参考，真实推拉未执行、相机表现未渲染，全部P2与反击/玩家位移攻击仍暂缓。璐璐卡480061/Enemy310283 Q及其余Gameplay和完整动作矩阵尚需接入，不把22个基础切人组合或这一新增切片当作整角完成。

## 璐璐卡E追踪物件已接入核心，当前候选验收中

当前源已确认48006101虽内部叫“普攻5”，实际由E（10800212）ordinal9/frame30创建，公开普攻为三段。物件继承Boss锁目标，Common图的位置施法保留锁定；原runner已增加可选预帧运动消费者，使用同一技能时钟、Q16曲线与HP管线。声明平地无障碍参考中，出生位置z3，经20个FollowTarget窗口推进至约z2.1，仍按默认命中，不宣称真实地形、被击骨骼、朝向或碰撞实测。

实际E在520ms创建物件，600ms切小玉后，740ms标记510003施加给当时前台小玉；之后持续出伤，18秒后仍真实扣血。1/12级与Owner独立、超限截止、原治疗/Cof/切人相关8文件47项通过，原报告界面10项通过。无parentSkill的物件原本只有1级参数候选，已沿原编译器补1..12，缓存独立比对仅该effectiveDamageLevels改变；不存在手写倍率或强降1级。

当前唯一全量17545运行luluka-moving-E-full-vitest.log，候选网页70712运行luluka-motion-candidate-browser.json/log；不得重启或拿旧448/3247当本批。候选918468B通过原预算，6个元数据JSON沿现有插件字节等价外置，原920758B失败记录保留。原5186仍上批918346B/PID41100，本批尚未部署，无新RC/ZIP。完整剩余目标仍为Q Enemy310283、其它Gameplay与全部动作矩阵。

19:15更新：候选70712已终态0，7项真实网页全过，新E位移表截图已看。17545已终态1：447文件通过/1文件内存失败/总450，3228测试通过/1失败/总3255，2个Worker OOM。明确堆栈为structuredClone数据克隆内存耗尽，非重击规则断言错误；单项及该文件15项复现都通过。默认日志没保留两份漏跑文件身份，缓存混有历史，不能冒认覆盖。当前资源受控重核90657以单Worker和6GB堆运行，保存JSON结构化报告；源码冻结，不做第三份重复全量，本批仍未部署。

Q来源已补齐11类BT组合节点、7个底层框架类型以及21类实际任务（递归含嵌套列表，21/21有当前源）。真实时钟先判断后累加Unity宿主delta；出生点(0,10,3)、继承Source2，不能套E的Target1/地面物件。源准备未入生产，完整Q及全角色目标仍继续。

## 璐璐卡E物件批已部署与原址验收，Q进入生产接线阶段

2026-10-20 19:51：内存受控重核90657已完整通过450文件3255项（1908.61秒），JSON success=true、450文件全passed、0失败。原17545双Worker OOM失败证据仍保留，不宣称首次全绿。原5186已原位更新918468B，仍PID41100、HTTP200且入口等于冻结候选；未发RC/ZIP。原址4项网页全过，覆盖E追踪物件组拖400ms/保存恢复/提前切出/位移表、Cof留场与回能、原治疗、星携CD跳过及整链普攻。已看新原址位移截图，健康记录work/cn-team-switch/luluka-motion-final-health.json。当前没有运行作业，不重复验本批。

Q的work移植已能组合实际171节点图并发出源技能请求，21类任务生命周期均有适配，49源语义用例通过。它尚未接原Native世界的实际属性/CD/运动/技能程序/弹体和最终HP，全部productionIntegrated=false，不当作Q完整验收。已核实Master的EntityWrap动态读主控、Owner固定、事件监听启用时捕获原实体，未绑定黑板按原生default(T)而非猜测阈值。下一轮沿work/cn-team-switch/luluka-enemy-source/EXECUTION_PORT_STATE.md移入生产并接线；完整全角色目标、其余Gameplay与动作矩阵继续，P2/反击/玩家位移攻击按约定暂缓。

## Q生产接线：实例、CD、出生程序及属性已接，完整战斗仍未闭合

2026-10-20 21:07，Q已通过原召唤编译器/Native队列创建真实Enemy310283，独立于Item。P1开启的白名单得到单个出生，显式关闭P1时保留同刻双创建和容量替换；原CD池、初始1级/来源Q等级分离、生命周期、slot1001出生程序及按时落地姿态均有生产用例。养成面板六项创建属性先建Enemy模板再覆盖，暴击伤害继承原生15000，不把视图1.5直接复制；未指定属性仍取Enemy模板，不复制主人整张面板。数据保持证明见luluka-Q-source-preservation.json。

9文件44项相关回归、报告11项、生产引用/diff过；默认构建31.45秒通过（之后只调整报告主文案）。当前无运行作业。本批没有Q原预算/全量/真实网页/部署：原5186仍已验E918468B。DoMove世界移动、普通AI准入、区域/触发子效果、12弹体与最终HP尚未闭合，pending和aiBlocked明确保留，不能把出生记录当完整召唤伤害。

最短入口work/cn-team-switch/LULUKA_Q_PRODUCTION_NEXT.md。下步从实际node36 MoveToPosition绑定真实运动规则与平地参考，再闭合普通2/5/4和原HP。完整全角色目标及其它7角色Gameplay、完整队伍动作矩阵继续，所有P2、反击与玩家位移攻击仍按既定范围暂缓；不重复解码、不为半接通Q发新包。

## Q的移动参考与切人后留场：当前验收记录

新增原Native地面Run消费者、源AI角度/线性距离缓存与三种点目标距离回退；属性38接战速度与原始ConditionTask `_invert`读取均按当前源纠正。11文件40项、当前Q专项6项及5秒切人停止/留场补断言通过，默认构建30.39秒、引用与旧源字段保持检查通过；作业全部终态。

5秒切人发生在当前镜头2720–4920ms结束后，原6500ms的Q主动作被截到5000ms，前台切小玉，退场5000–6320ms；已经出生的Enemy仍由璐璐卡拥有、实时Master跟随小玉，出生程序继续至6440ms，源寿命43020ms未因切人重置。4秒切人按真实镜头锁拒绝；星携CD未完成时允许切人并跳过技能的原行为保留。

当前2米点目标Q只有出生技，普通AI技能尚未实际施放；aiBlocked=false不能当全AI完成。下一步核对PlayableAnimator/出生与待机朝向/FSM，再接Enemy Own区域、伤害后触发、弹体和独立属性到原最终HP。详细证据和最短入口为work/cn-team-switch/LULUKA_Q_MOVEMENT_ACCEPTANCE.md。P2、反击与玩家位移攻击边界不变；Q没有本批全量、CN预算或实际网页验收，原5186仍已验E918468B，不生成新RC/ZIP或声称全角色完成。

## Q出生Own、区域刷新与切人边界已接

原数据闭包修复初始节点显式UID遍历，只补入已解码108002103；旧角色、Item与Enemy技能/控制/程序/对象均保持。Enemy Own沿原队列处理，useSelfSource只选择attacker，Source恒为Owner；510010在3280ms应用、4300ms到期，表现源明确未渲染。Cylinder区域4860ms首检、5880ms次检；目标嘲讽通过原TargetElementState按Cover、时长、区域归属及销毁清理，目标是召唤物，默认命中重叠参考未声称实测几何。

实际切人验收现在覆盖出生前2000ms停止且不生成召唤、镜头中4000ms拒绝、出生后5000ms停止主动作但召唤与区域继续。15文件64项相关回归及新增出生前单项通过，默认构建32.51秒、引用/diff和源保持检查通过，全部作业终态。Q六弦触发、普通施法/旋转/弹体与NPC独立属性到最终HP仍未完成；新的准入统计5394检查0准入已明确原因，不清总pending。下一步读work/cn-team-switch/LULUKA_Q_AREA_NEXT.md，保持全角色范围、P2暂缓和原工作台；尚无Q全量/预算/网页或原址更新，不发新包。

## Enemy出生实际扣血与六弦后HP已接

Q出生直接KeyFrame现在通过原TargetPackets、独立enemyOwnedById、真实NPC模板/六项继承和同一公式/settleHp结算。与Own路径不同，非Item Enemy直接命中的attacker/source均为自身；Owner只负责玩家归因，不重复应用Owner培养、装备或定弦命中回调。原生面板3280ms一次命中扣796，削韧与回能为源0；手填面板不完整时保留未解析，不虚构Owner面板作为替代。独立技能始终1级，第二被动仍未接。

六弦310283074沿原监听器/间隔/计数读取OwnerGrade并在HP后施加075减防-2000，3280→9300ms。防御1000对照中触发击均341，8260ms小玉E由113→128，未回溯影响触发击。20文件86项相关回归、默认构建27.91秒、引用/diff通过，所有作业终态；本批没有全量、CN预算、网页或部署。普通AI/旋转/12弹体、跨印记/装配矩阵及新发现的小玉六弦226初始化子项仍未完成，Q总pending与全角色未验收边界保留。最短入口work/cn-team-switch/LULUKA_Q_ENEMY_DAMAGE_NEXT.md；原5186保持E918468B，不发新RC/ZIP。

## 普通程序旋转与12弹体已进同一生产管线

当前FixedSpeed/LockTarget旋转沿源Start即时执行与预帧更新，发射请求带执行姿态；缺锁目标保持前方回退，不默认瞄Boss。原角色弹体模板构造抽成同一数据函数，NPC普通1/3共12个变体复用原发射/出生/子弹体/注入流程，独立1级与面板绑定。长普通技能31028303缺少的108002101弹体等级叶已由原编译器补齐，旧角色、Item和Enemy对象/程序/AI/属性不变。

21文件91项相关回归、默认构建28.37秒、引用/diff和源保持检查通过，所有作业终态。程序级执行不代表默认2米AI已释放；当前普通准入仍需解决碰撞距离参考、接战移动与源速度，死亡后弹体还明确待接。完整Q与全角色标记未清，未全量/原预算/实际网页验收或更新原5186。最短入口work/cn-team-switch/LULUKA_Q_ROTATION_BULLET_NEXT.md。

## 六弦团队路由与剩余Own效果：候选已验，等待唯一全量

2026-10-21，本批复用原小玉六弦监听器修通用团队入口，实际Q在4.68秒触发、19.68秒到期；切出后Buff只归小玉，触发击不追溯。六条相机Own按实际前台状态记录来源与未渲染状态；艾妮丝及两种主角的三条有限指定免疫进入原500ms/次数/驱散消费者。28文件174项相关回归通过。固定Boss构建补齐原本不可选的二测消费者分支，原预算从失败944890B降至通过872366B，未新增压缩依赖或修改公式。

候选实际网页4项已全部通过，新六弦切人保存恢复、原召唤物组拖、后台普通动作拒绝与冷却跳过整链均已验，截图已看。MODE=cn-boss下22基础组合全可执行且三值逐项等于原结果，仍有4条基础效果未接，不能当全角色验收。当前唯一本机全量79237（单Worker/6GB）仍运行，原5186/PID41100保持E918468B，尚未部署本批，无RC/ZIP。续作见work/cn-team-switch/ROOT_SIX_FILTER_NEXT.md。

## 本批已原位更新5186并完成实址验收

2026-10-21 01:44，冻结版本全量79237已终态0：461文件3300项/1631.49秒，JSON逐文件全passed。补充Q实际网页发现一次push展开68015条AI日志导致浏览器栈溢出，已在全量后以逐项追加修复，保留顺序与全部数据；实际原源低栈256KB通过，28文件175项相关回归通过。全量与最后最小修正后的相关验收范围分别记录，不冒称同一份全量涵盖后续修改。

最终候选872373B通过全部原预算；候选和原址各5项网页通过，新增Q本身也完成切人、400ms组拖和保存恢复。原址Q记录Owner为璐璐卡、Master为小玉，3420ms出生、3680ms独立1级扣血796；完整Q未接提示保留。原服务PID41100、HTTP200和入口等于候选已核实，没有新版本号/ZIP或服务。健康证据work/cn-team-switch/root-six-filter-final-health.json，当前无运行作业；继续4条基础残项与完整Q/全动作矩阵，所有P2仍未接。

## Sif与长轴新批已部署并实址验收

2026-10-21 03:28，原5186/PID41100更新为874614B，候选与实址各6项网页通过，新增Sif十次自然输入触发/二弦/12项组拖/横滚/保存恢复、33.54秒实际退场清3随附状态。新的“实际退场时清除的效果”表沿用原报告，没有新页面。Sif核心的全层免疫/308限定百分比/超限强度+150及独立风已接，原22基础组合仍可执行、三值不变，基础残项4→3；整角与全队未完成。

真实长轴暴露的39秒观察截断与跨30秒追加丢段均已修：Generic同一核心接九种共享Stack的原生Q16衰减，Native查询截止源时点，UI按轴长选择观察期，预计算复用原执行尾窗，36秒及48秒E可自然停止。28文件164项加后续4项Domain/17项DOM通过，未重跑旧461/3300全量，也不把历史全量冒称当前覆盖。原预算/引用/diff过，无新RC/ZIP。当前无作业，健康记录work/cn-team-switch/sif-long-axis-final-health.json，直接续作work/cn-team-switch/LONG_AXIS_STACK_DECAY_NEXT.md；全部P2仍未接。

## 主角退场、共享光与连续追加：最终候选通过，等待全量

两种主角共享260/261沿当前表/枚举补真实动态依赖，满层先随机未满类型再暂停记录补原类型；每主角只增加63源对象/19动态边，旧字段与对象保持。寒悠悠133实际Own接收本人，按当前敌对阵营检查拒绝，报告明确未执行物理，不当Boss牵引。原工作台复盘增加相应只读记录。

光950改为同一Player实例与5秒资格，保留初次获取技能并将实际触发队员与获取者分开。两主角随机Light的跨队员34HP与自身22HP、枫糖获取/小玉实际101HP均有同核心证据。22基础切人组合全ok/pending0/actionEffects0；艾妮丝/枫糖参考HP各补42，逐条证实只有新增光击，其他delta/削韧/SP保持，不能强维持旧漏算HP。

连续两套完整普攻的真实网页曾在第二次追加超过30秒。单独复用Core无实质收益，CPU定位重复配置拷贝/冻结和团队重复前缀；沿已有不可变定义与私有前缀机制修复，参考追加21.06/59.19秒降至12.15/17.93秒，动作时点与主生命周期逐项相等。修改早期输入、面板、切人和缩短观察时回退全算；7文件36项冷算等价等回归通过，其他机制相关11文件84项通过，未合并重叠项冒称总数。

最终默认构建22.59秒、877664B三原预算通过，引用/diff过。候选82028六个真实网页全部通过（3.9m），新增连续两套普攻、12动作组拖400ms、保存恢复与共享光仍用原30秒追加阈值；新共享光和女主补层截图已看。当前源码冻结，唯一最终全量15101以单Worker/6GB运行team-prefix-final-full-vitest.log/json；旧94068主动中止不当本次通过。原5186仍874614B/PID41100，本批尚未部署、不发RC/ZIP。

当前接续TEAM_NORMAL_QUEUE_PERF_NEXT.md。完整全角色仍未完成：此前23个单角色E→完整普攻→Q矩阵有Sif107001266阻断、Luluka1伤害pending以及其他P1/培养/装配残项；新源已证明Sif266的Zero CastSkill42在Execute即时发生，非等待100ms，细节SIF_ZERO_TRIGGER_SOURCE_NEXT.md。wholeCharacterAccepted/wholeRosterAccepted保持false，P2/反击/玩家位移攻击边界不变。

## 主角／共享光／追加批已原位更新并实址验收

2026-10-21北京时间06:32，原5186/PID41100已更新877805B，HTTP200且入口严格等于最终候选，无新RC/ZIP/服务。最终候选75203八网页/5.5m、原址46135六网页/4.0m全部过，新增共享光及Peng1440/390原址截图已看；连续两套普攻的团队30秒队列阈值保持，12/18动作多选组拖400ms、缩放滚动、保存恢复均通过。健康team-switch-player-light-final-health.json，完整本批记录TEAM_SWITCH_BATCH_ACCEPTANCE.md，当前没有运行作业。

最终全量15101原冻结版本470文件3349项中仅Peng九段输入的缓存计数1项红、其余469文件3348项过；已保留原失败并修复Generic观察期增长使Single缓存失效的问题。修正后80594复验所有24个预览/规划Worker文件84项全过，最终构建/三预算/引用/diff及上述网页在修正后通过；未将修正后的相关复验冒称同一次全量全绿。

完整全角色目标继续，wholeCharacterAccepted/wholeRosterAccepted仍false。下一步直接读最新work/cn-team-switch/STATE.md，从SIF_ZERO_TRIGGER_SOURCE_NEXT.md的真实即时请求与技能42等级/停转分支继续，其他未接清单REMAINING_REGULAR_ACTIONS_AUDIT.md；全部P2与反击/玩家位移攻击仍暂缓，默认NPC参考未变。

## 即时派生与西芙莉雅连续流程

沿原Native Own回执与主技能派生消费者接入Trigger的Zero分支：真实107001266在E的60ms派生42，不等待100ms元素寿命；E与42合为原输入占轴至5200ms。另一108005173保留真实HasElementId170条件。P2明确抑制的消费包仍可正常消耗印记，不执行第二被动技能；西芙莉雅E→完整普攻→Q已执行，剩247小精灵尚未接完整战斗。

等级仍由同一owned/parent来源绑定。已修正有fallbackLevel=1时配置1级与有效伤害等级不同造成的错误拒绝；实际A/E独立等级、显式拥有42等级及切人40ms取消、80ms镜头锁、3000ms锁后停止已覆盖。14文件89项相关回归通过，默认构建23.17s/引用审计/三测原预算通过，878913B。候选7网页/2.8m与原址5网页/1.2m全部通过，Sif1440/390连续排轴/组拖/恢复与派生报告已看；2026-10-21北京时间07:27在原5186/PID41100原位更新，HTTP200且入口和首批5资源等于候选，健康zero-immediate-final-health.json。没有新页面、保存版本或发布包。

zero-all-regular-sequence.json为当前23人单角色E→完整普攻→Q切片，23个均执行，但Luluka仍1伤害pending且多角色被动/培养/召唤残项仍在；不得当整角或全队完成。最新接续ZERO_CAST_INTEGRATION_STATE.md，480056源已沿原提取器补到工作目录，细节SIF_ELF_ITEM_SOURCE_NEXT.md。

## 小精灵逐帧与自主伤害：开发中，原址未变

ElfItem沿原反馈会话接入逐帧施法、中断与子弹，不再提前推进到未来；P1自主伤害通过真实Item来源核对后进入同一三值生成与最终扣血，不创建手动前台动作。6秒参考新增624HP，完整39秒新增2016HP/97事件，尚有Rotate/两段位移/表现及正常切人销毁来源缺口，原247未接提示继续保留。

11个底层文件68项和4个领域文件21项分别通过（ElfAgent2项重叠），默认构建20.84秒、引用和diff通过。没有本批网页验收或原位更新，原5186仍Zero878913B。下一步以work/cn-team-switch/ELF_INTEGRATION_STATE.md顶部为准，所有整角/全队完成标志仍false。

## 召唤目标参考选择与Elf运动、条件包（开发中）

用户已明确选常规默认到位、面向Boss；原工作台增加模式选择，严格点几何及明确保存的旧选择0保留，沿原v18保存。下文或旧阶段笔记中的“未答/默认不变”不再是当前决策。此选择只复用原NPC参考，不回答小精灵切人存续。

小精灵Rotate、两段固定距离/高度/角度位移、跟随点复位和HideModel已沿原运动/节目队列接入；相机仍是未观测朝向参考，非真实地形碰撞。四次158条件包已走所有者Player库存和原目标伤害编译；6秒总3350=806+2544，39秒总4742=806+3936，自主101条HP命中至38420ms。旧1430/2822为漏这四次追加前的历史下界。

原报告现单列自主结算及位移/朝向，真实P1的无actionId实例与Zero的Own触发均可JSON读取，不造前台动作；切人存续未解时直接提示观察截断。最新状态work/cn-team-switch/ELF_MOTION_MODE_STATE.md。21文件140项关联回归中138项过、原十连射两项超时；单独复验仍一项超时，正按同一60秒场景采样定位，不增加超时。默认构建32.85s与引用/diff已过，尚无本批候选网页或原址更新，整角/全队标志仍false。

用户随后补充小精灵切人立即消失，当前固定Boss参考已记为实机观察并接原Native停止路径；40ms与2800ms（真实前冲中）两例通过，后者取消后两次尚未执行的158检查。原报告显示观察来源，未观察的旧报告仍保持pending说明，不冒充正常客户端所有生命周期路径已还原。

长轴超时已按CPU证据修正：复用原Worker定义准备器供直接Core扩输入使用，完整60秒输入的模拟+预览36.08秒降到19.07秒，动作/所有delta/生命周期/退场/预览逐字段全等。90175复验原十连射两例24579/24457ms，均在原30秒限制内；同批Core边界、Worker哈希/恢复与前缀缓存通过。52021相关4文件30项全过，包含新增实测切人与报告恢复；默认构建26.31s、cn-boss原预算通过。最新具体运行作业与网页状态仍见ELF_MOTION_MODE_STATE.md，不把不同批次的重叠测试相加。

## 小精灵与常规召唤参考已原位更新、实址验收

2026-10-21北京时间09:34，原5186/PID41100已更新885731B，服务创建时间保持，HTTP200、入口及5个首批资源与最终候选相同。常规默认到位、面向Boss与严格模式保存、实测切人立即消失、自主三值/运动/条件包与原报告恢复均已接到原Workbench，无新页面、版本包或保存schema。

布局前12项网页通过后，截图发现窄屏自主伤害表名字竖排，已仅补表内横滚；最终再验3项候选、原址7项，分别全部通过，原址桌面轴和窄屏表/切人说明已看。最终默认构建28.26s、原三预算、引用与diff通过。15文件110项及运动切人4文件30项均过；Core/Worker/长轴所在的早期8文件56项仍按54过/2失败保留，错误运动时点预期后续专项修正，不冒称一次全量全绿。

完整验收work/cn-team-switch/ELF_MOTION_MODE_ACCEPTANCE.md，健康sif-elf-observed-final-health.json。当前所有本批作业均已收终态；Goal仍active，wholeCharacterAccepted/wholeRosterAccepted仍false，继续剩余角色机制与完整矩阵。

## 当前开发：全角色复核与属性数组

已按当前源重跑23人零弦P1的E→完整普攻→Q，均可参考执行，璐璐卡1伤害pending保持；修前源唯一未接34自身/20目标。复用原属性与目标状态消费者接无条件属性数组、正确的BattleProperty字段解释，并修复Cover/到期移除沿用旧来源顺序导致的同帧漏算。

相同完整输入修后只改变男女主角HP3213→3842，23人的输入时点/实际技能/削韧/SP及其余21人HP保持；唯一未接降到32自身/16目标。较短轴用零属性反事实确认主角HP2340→2794、首击65后续78；阿比水减防通过原统一防御浮点trace确认，低倍率整数伤害可因整数化保持不变，属性4未恢复为独立魔防乘区。主角二弦自身数组和报告分项也已验证。

19文件104项相关回归通过，默认构建、cn-boss原预算和生产引用通过。本轮尚未更新原址，885731B小精灵批保持；最新候选网页在进行，具体句柄、证据和剩余项见work/cn-team-switch/ALL_CHARACTER_EFFECTS_STATE.md。

## 属性数组与目标刷新已实址验收

本批已原位更新原5186/PID41100，886641B，HTTP200且最终入口/5资源等于候选，原进程创建时间保持，无新RC/ZIP/保存版本。主角目标与二弦自身的多属性数组、阿比水减防以及同帧Cover/到期移除源序均已接原核心，原报告可展开分项并在窄屏表内滚动。

候选9项、列宽修正后3项、原址6项分别通过，原址新分项截图已查看；默认构建28.12秒、原三预算/引用/diff通过。完整数值、反事实与验证边界见work/cn-team-switch/TARGET_PROPERTY_ACCEPTANCE.md，健康target-property-final-health.json。23人该连续切片均执行但璐璐卡仍1伤害pending，32自身/16目标唯一来源与其它矩阵仍待补，整角/全角色标志仍false，Goal active。

## Own与direct冻结：已原址验收，弹体反馈待接

已从当前DLL核FreezeFrameElement、AliveData、BaseElement、Own/Target行为、Bullet Target、SkillPlayer与SubSkillPlayer：direct默认attacker是顶层owner，bullet target保留bullet owner；非Hero的GetBackgroundState不能直接按“不是前台”拒绝。Own冻结已进原共享时钟，独立程序的作用对象按实际身份取值；自身/目标控制准入和Source/Target忽略全局标志的实际Parse拷贝保留记录。

寒悠悠真实原Worker连续流程Q追加8400→8460ms，HP3906及削韧/SP相同，未接自身来源3→2。23人自动E→完整普攻→Q仍均参考执行，6人时点改变；枫糖3261→3214已交叉核实为一次光印记71→24，42次原生伤害3071全留，旧Worker使用新时点也得相同总量。璐璐卡1伤害pending保持。

原18领域失败已逐源解决并保留过早输入反例，三个原始参考合同直接执行通过。34文件171项广查发现的一条旧冻结对象断言已按当前C#纠正，相关共享世界/报告2文件20项复验通过，枫糖1项真实Worker回归通过；不是重跑470文件全量。

本批已原位更新原5186/PID41100，888077B，原三预算/引用/diff过；原址6项真实网页验收通过，覆盖寒悠悠桌面和窄屏连续追加、多选拖400ms、保存恢复与冻结表，以及主角属性、小精灵切人立即消失和CD未好仍切人。健康核HTTP200、入口及5资源等于候选、原进程创建时间保持。未新增RC/ZIP/常驻服务，v18不变。完整证据见work/cn-team-switch/FREEZE_DIRECT_ACCEPTANCE.md；下一步弹体反馈与其余未接，Goal active，整角/全角色标志仍false。

## 当前开发：弹体增量执行接口（尚未接共享反馈）

原cnBulletConditions中的固定步预算和单实例注入执行已支持advance/drain/finish，原批量入口直接消费同一实现。持续保存原条件、延迟scheduler、重复接触、运动/选敌、寿命和逻辑累加器，不增加另一套伤害或条件引擎。

8文件46项相关回归通过；五位真实连续轴时点/总计/未接/完整性保持，进一步以原址已验Worker对当前新源核心，相同timeline→full输入的逐delta、快照、效果、动作等八组JSON全等。默认构建28.33秒、原生产引用/语法/diff检查通过。该开发尚未构建到原5186，不清掉弹体Freeze未接；最新状态work/cn-team-switch/BULLET_FREEZE_FEEDBACK_STATE.md，后续需同世界出生/推进/冻结与owner有效性接线。当前无运行作业，所有旧句柄已终态。

## 主／独立世界弹体反馈已原址验收，Native宿主待接

原弹体Agent和两个持续会话已在主／独立实体世界中出生、推进并注入Freeze，同一共享时钟接收实际Hero、独立施加者及creator bullet；原Adapter不再对这些弹体重复预计算未来。Freeze消费者共用，bullet类别独立，source/target保持当前Parse忽略旗标拷贝，creator默认ignoreGlobal=false。

当前DLL重新导出的FreezeManager/BulletEntity/SkillUtility证实有符号曲线与余数不钳零；自动弹体采用UpdateSkillFrame的明确max上下文递延，无max的旧UpdateBullet参考仍保留。实际佩佩Q卡帧使后续A延后100ms、弹体停止延后80ms；艾妮丝此前负曲线误拒绝已修正。

全23条E→完整A→Q均执行，三值和技能与上批相同，只有兰香子输入时点改变，璐璐卡1pending保留。57文件301项广查唯一旧时点9380/14120已按实际子弹注入改为9400/14140，装配四项和运行器两项最终复验通过，其余300项广查通过。默认构建29.40秒、原引用/diff及891268B原三预算通过。

本批已原位更新原5186/PID41100，十项真实网页流程通过，含佩佩桌面/390及艾妮丝390连续排轴、2x缩放横滚、多选拖400ms、保存恢复、三类冻结与真实身份，以及Han、主角属性、Sif立即消失、Coffin SP和CD跳过。健康HTTP200/入口及5资源与候选相同、原进程创建时间保持；旧资源保留、未新建RC/ZIP/服务。完整证据work/cn-team-switch/BULLET_WORLD_ACCEPTANCE.md。

这不是全角色验收。Native Item/Enemy宿主尚待同运行器接线，独立实体销毁宿主相位仍未观察；网络数据主控变更也不在本地固定场景参考内。最新进展见work/cn-team-switch/BULLET_FREEZE_FEEDBACK_STATE.md，Goal active，禁止重复旧作业。

## 当前开发：Coffin／Elf宿主已增量接线，尚未部署

当前DLL的KeyFrame已确认Item为attacker、Hero为source，不能套V2规则。Coffin现在沿原会话和队列逐20ms推进施法，与Elf一样保持当前时刻；周期换技能和死亡不会先跑完整未来。NPC发射和弹体复用同一cnSharedBulletRuntime，读取实际released状态，区分取消未发射根与保留已发射根的后代；旧NPC未来全量弹体分支已移除。

初步6文件26项、后续4文件23项与4文件19项相关回归通过，彼此重叠；新增长idle尾段中断和A4延迟后代测试均过。Lan/Sif两条真实连续流程时点和总计保持；原址Worker对当前核心七组动作/逐delta/快照/效果等JSON相同，未接清单也无增删，只新增NPC技能归因，Elf调整排列。原始失败对照与分类均保留，详见work/cn-team-switch/NATIVE_BULLET_FEEDBACK_STATE.md。

原5186仍保持已验891268B。此源码开发尚未构建成cn-boss候选／网页／部署；Native Enemy未来弹体路线、Common Item剩余机制、实体销毁相位和璐璐卡1伤害pending仍待继续。完整Goal active，整角/全角色false，不据两位流程闭合宣布完成。

本轮默认构建30.11秒、原生产引用与标准diff检查通过；当前所有作业已终态，无外部阻塞。继续入口NATIVE_BULLET_FEEDBACK_STATE.md，优先实际Native Enemy未来路线和原角色机制残项，不恢复旧句柄或重复对照。

## Native当前帧执行已原位验收（2026-10-21）

Coffin／Elf及璐璐卡Native Enemy现沿原会话逐帧施法，弹体复用同一当前帧运行器；Enemy Agent仅在实际技能结束后收到停止时间。死亡／替换不预先运动或发射未来，已发射根的合法尾段继续按来源结算。西芙莉雅小精灵按用户实机反馈在切人当帧立即消失，依据类型保持明确。

璐璐卡真实E→完整普攻→Q的输入时点、三值、技能完整性及未接清单与原址Worker一致；effects仅增加当前program子相位的来源路径，原始严格不等报告与逐字段分类保留。相关4文件25项中24项首过，新测试误读字段修正后单文件7项全过；未删除业务断言。默认构建27.16秒、原引用／语法／diff及893172B三项预算通过。

本批已原位更新原5186，候选和实址各9项真实网页验收全部通过，含桌面／390多选拖动、缩放滚动、保存恢复、Sif长轴／立即切人、Luluka Enemy、Coffin全队SP和CD未好切人。健康脚本HTTP200，入口及首批5资源与候选一致；原PID41100、命令、2026-10-19启动时间保持。旧资源保留，没有RC／ZIP／新常驻服务，保存v18不变。完整证据work/cn-team-switch/NATIVE_INCREMENTAL_ACCEPTANCE.md与native-enemy-final-health.json。

这仍不是全角色完成。璐璐卡1项伤害pending与108002285等实际来源触发器、其余Own／Target、Common Item剩余条件及实体移除／全局宿主相位边界仍待继续。Native Enemy完整机制标志、整角及全角色标志仍false；当前无运行作业，无外部阻塞，Goal active。继续入口NATIVE_BULLET_FEEDBACK_STATE.md末尾，不重复旧验收或恢复旧句柄。

## 角色AfterSkill及璐璐卡二／四弦已原址验收（2026-10-21）

角色实际停止回执现进入原Native事件队列，包含来源顺序与可解析的真实释放槽；观察边界不伪造AfterSkill。角色合同按实际事件来源启用监听，修复此前仅有Shield才启用造成的璐璐卡漏接。原驱散器的技能槽恢复事件已接回原状态机；单层Cover属性也沿同一驱散逻辑。

四弦Q替换普攻槽1，普攻输入释放10800242，停止后285／286恢复原槽。当前客户端先映射nextSkillId再AfterSkill，故同帧已接受的下一水柱保持；未重写输入编译器。实际Q0→普攻6520→允许窗口普攻7200，7220原槽已恢复；仅关闭285监听的反事实仍保留替换。二弦276按实际槽位或Tag匹配结束，277清理275；真实核心减伤7000存在、10000已清理。源码、反事实及范围详见work/cn-team-switch/ACTOR_AFTER_SKILL_ACCEPTANCE.md。

最终相关12文件58项全过，全23人E→完整普攻→Q的输入时点／技能／三值保持，仅璐璐卡Own未接3→2；1项伤害pending仍在。默认构建30.80秒，原引用／语法／diff及893832B三预算通过。

已原位更新原5186，候选和实址各9项实际网页流程通过：新四弦取消、整组拖400ms、保存恢复与7.6秒原槽复原，以及原Luluka Enemy、Sif立即切人、CoffinSP、CDskip和Cold／Ruby培养替换桌面／390。截图已看；HTTP200、入口及首批5资源与候选一致，原PID41100、命令及原启动时间保持。没有RC／ZIP／新常驻服务，保存v18、报告schema1不变。最终actor-after-skill-final-health.json。

全角色Goal仍active，整角／全角色false；当前无运行作业，无外部阻塞，不重跑本批或恢复旧句柄。下一继续work/cn-team-switch/ACTOR_AFTER_SKILL_STATE.md末尾：法兰塔111001510进入Break后触发111001512、其余Own／Target、璐璐卡Enemy伤害及完整动作／培养矩阵。不能把23条零弦常规轴当完整角色验收。

## 法兰塔击破、璐璐卡召唤及培养矩阵（2026-10-22，候选验收中）

法兰塔真实削韧归零后发目标事件27，复用原监听器/目标属性/三值结算。低韧性76参考在520ms击破，512持续至10520ms；Breaking恢复到11520、Ending到12540，首个击破命中的HP不回溯，后续HP2049对只禁510的1820。已有普通击破增伤也接回同一公式。原工作台开放目标韧性并显示击破/恢复曲线，使用当前模板共有时钟，具体Boss模板与宿主相位仍为明确参考。

璐璐卡Enemy程序优先级、可见状态和当前无来袭防御窗口沿原执行器接入；继承属性按实例创建时冻结，手填ATK/DEF/HP可用，未知暴击或属性4不造0。观察窗内源包与最终HP逐项核对后，报告区分已接入伤害与未完成实体世界，不再硬写召唤伤害pending；真缺Owner的反例仍阻止。六弦减防保持在触发HP结算之后生效。

从当前2451868重提取的heroManager确认星赋按列表逐项累加，已修复第11/12阶段重复节点被去重/误拒绝的问题。23人各阶段等级边界×0至6弦×空/全选节点，共6440配置全过；法兰塔/璐璐卡50级与100级第12星赋全节点的0至6弦、四种常规动作共112项执行全过、无伤害pending。以上不是整角机制验收。

全角色第一轮动作/定弦矩阵224项中176参考执行、48明确阻止，另兰香子六弦2项仍有召唤pending。下一步继续寒悠悠、佩佩等高弦初始元素，以及卡塔露零弦重击的源驱散；完整名单在work/cn-team-switch/actions-grade-runtime-matrix.json。默认构建、原引用与diff检查过；899163B候选原三预算过，网页/连续轴仍在收尾，原5186当前仍893832B，不能当已部署。完整接续work/cn-team-switch/BREAK_SUMMON_STATE.md。

本阶段最终已原位交付899177B，原5186/PID41100保持。候选/原址各7项真实网页通过，HTTP200、入口及5资产与候选一致；窄屏击破表三列已直接可见。相关18文件150项分批最终通过，23人连续轴完成（前18保留、异常后只续5人），输入/技能/三值保持，Luluka pending1→0。没有新RC/ZIP/常驻服务，v18/schema1不变。完整证据work/cn-team-switch/BREAK_SUMMON_ACCEPTANCE.md；全量测试未完整跑完、47高弦/1零弦阻止及Lan6弦召唤仍待继续，Goal active，不宣称整角完成。

## 卡塔露零弦重击已原址验收（2026-10-22）

Specific AllLayer驱散复用原消费者接入Cover Trigger，实际2320ms AfterSkill清理三个触发器与属性；未来监听和到期记录同时移除，独立子属性不乱删。无来袭场景保持防御动作HP/削韧0，反击暂缓，P2不接。真实Core、因果正反例及旧槽恢复相关4文件14项最终通过。Worker零弦四动作全部执行，矩阵当前177/224执行、47高弦阻止，零弦阻止清零；另Lan6弦召唤及其它未接仍在。

已原位交付899340B，原PID41100/命令/启动时间保持。候选/原址各5项实际网页通过（桌面/390防御接E、整组拖400ms、保存恢复、Falan击破及Luluka召唤切人），截图已看；HTTP200/入口+5资产一致，原引用/diff/默认构建及原三预算过。v18/schema1保持、无RC/ZIP/新服务。完整KAT_DISPEL_ACCEPTANCE.md与kat-dispel-final-health.json；继续REMAINING_MATRIX_STATE.md中的Cold/Pepe高弦条件与目标路由。无作业/外部阻塞，Goal active，整角/全角色false。

## 寒悠悠／佩佩高弦核心开发（2026-10-22，尚未部署）

普通Actor伤后属性复用原HP回调、属性编译和TargetState，明确Self/事件Target/AllHero收件人，首击不回溯。目标条件12查询实际目标的历史状态，BeforeSkill通过原队列与旧监听按注册序处理；事件分支不使用triggerParam2，因此移除错误零值门槛，实际节流仍triggerInv。

Pepe实际E首击62不变，后续84对只禁218的62，总HP1494对1117。Cold E叠层、目标烟花标记与全队属性在真实队伍通过；Q5400创建的快照不含5980才授予的加成，后续新E获取加成。SP208对应反击27→49的109，当前不攻击场景保持0；单元改条件验证仅表示管道，不冒充反击端到端。队伍用既有teamInputs解析回执识别合法12→43，保留输入屏蔽，由原追加器选出20680ms合法后继。

核心4文件22项和最终Worker两人0/6弦16动作全过、无伤害pending。未构建/网页/部署，原址仍899340B；旧177/224和47阻止尚未按当前源码广查，不能简单加8宣称185。当前无作业，继续work/cn-team-switch/ACTOR_TRIGGER_ROUTING_STATE.md：相关/全角色回归、中间弦与高培养矩阵、原Workbench实测后再沿原址交付。Goal active，整角false。

本阶段最终已原位交付901448B：当前23人常规连续轴分组全部通过且与已验三值/技能/时点一致，C/P全0至6弦两个培养层级112动作执行通过。新源码广查224项，185执行、39阻止，零弦阻止0；未处理效果仍需继续。候选原工作台11流程、原5186新增6流程最终通过，缩放滚动/整组拖400/保存恢复和队伍Buff归属已实测，截图已查看。原三预算通过，900000B提示线越过但未放宽920000B预算；HTTP200/入口+5资产逐字一致，原PID41100/命令/启动时间保持。无RC/ZIP/新常驻服务，v18/schema1不变。完整work/cn-team-switch/ACTOR_TRIGGER_ROUTING_ACCEPTANCE.md与actor-routing-final-health.json。

Goal active、整角/全角色/全套件false。下一步继续ACTOR_TRIGGER_ROUTING_STATE.md顶部：先查两种星临者六弦E的非零None默认属性，再补其它高弦、剩余动作与培养矩阵。兰香子六弦E/Q未处理弹体及其它未闭合回执仍保持显式边界，不把185执行数当完整率。当前无作业，无外部阻塞。

## 星临者六弦与中间弦矩阵已原址交付（2026-10-22）

根据当前AliveProperty真实“未注册属性不写入”路径，移除None默认输出必须为0的错误检查，保留原-3000输出为ignored，真实267十项易伤进入原伤害公式。两属性实际HP6256对只关闭数组4982，首击/削韧/回能保持；加载但未获得的452保持不施加。专项14项、相关22项过，候选/原址各4项实际网页验收过，保存恢复与十属性显示已看图。

新增19人1至5弦380动作配置，280执行/100阻止；按每格证据合并为23人0至6弦四动作644格，507执行/137阻止，零弦92全部执行。原0/6先查224格更新187执行/37阻止。面板6440既有证据保持，完整高培养动作仅此前四人112项；未处理效果与完整角色仍需继续。完整PROTAGONIST_NONE_ACCEPTANCE.md和protagonist-none-all-grades-summary.json。

原5186已原位更新901427B，HTTP200/入口及5资产一致，原PID41100/命令/启动身份不变，无RC/ZIP/新常驻服务。原三预算、默认build、引用/diff通过，v18/schema1不变。Goal active、整角/全角色/全套件false，当前无作业。下一ACTOR_TRIGGER_ROUTING_STATE.md顶部：米蒂六弦获得/失去属性清理、阿比条件触发等137格及高培养动作矩阵。

## 米蒂六弦、到期失去事件与原报告结束行（2026-10-22）

米蒂178获得／失去118或170时施加／清除181雷伤+20%，沿原SingleCover驱散与属性消费者接通。当前SpecificElement分支只读指定ID，不因其它选择模式的零占位数组拒绝；原native-expiry补真实AfterLost12，被刷新取代的旧到期不触发。原报告属性表按已录回执显示结束时点和接收者，不在UI重算Buff状态。真实Q0→合法E4600，1920/6200施加、16200清理，参考HP3694对置零3083；新三专项与报告DOM18项过。

本批23人0至6弦四常规动作644格全部重新执行，511执行/133阻止，仅米蒂六弦四格新增执行，其余成功格三值及未处理回执无差异。旧先查191/224执行、33阻止；23人常规连续轴除耗时外全部记录字段无差异，Miti6完整3段A另过。Miti100级12星赋全节点0..6弦28/28过。广回归8文件38项最终覆盖，唯一历史时点4540按旧已验核心证实应4560，严格其他断言保持。

已原位交付901854B。候选/原5186各8项实际网页通过，含Miti两种连续模式桌面/390、拖400/保存恢复/属性结束，另队伍Buff与星临者六弦；截图已查看。HTTP200、入口+5资源逐字一致，原PID41100/命令/启动时间保持。默认build/引用/diff/原三预算过，v18/schema1不变，无RC/ZIP/新服务。最新work/cn-team-switch/MITI_GRADE_LIFECYCLE_ACCEPTANCE.md及miti-expiry-final-health.json。

Goal active，整角/全角色/全套件false。Miti163/200及其他未处理效果、父子清理等完整失去链/宿主相位和其他高培养动作仍待继续。当前无作业、无外部阻塞；下一ABI_AFTER_DAMAGE_STATE.md：阿比Tag43/15秒、无条件命中/20秒、动态Buff计数条件及真实共享CD/回能。已核stopSharing=false在CD分支会分发Player其余有效AliveEntity，不可删除门槛后按仅自身冒充支持。

## 阿比共享CD、增伤与回能已原址验收（2026-10-22）

普通自身AfterDamage支持真实Buff计数资格与空AND条件；共享CD沿现有SourcePlayer/冷却池对声明英雄实际分发，保留施加者/接收者。阿比真实星携桥内公开重击自动进入form4，11800消费2水，各给Abi/Cold E减3秒；通伤+12%持续至21800、触发HP不回溯。E可从24020提前到21020，关闭406的同轴反事实仍被原冷却拒绝。六弦两次15SP及封顶0、15/20秒间隔过，P2保持未接。

核心5项、相关10文件47项最终有通过证据。644格全重算531执行/113阻止，新增Abi20格，其他成功格三值/未处理回执无差异；旧先查195/224、29阻止。23人零弦连续轴除耗时外全部字段一致，Abi6完整4段A另过，高培养28/28。星携自然衔接与H均0漏伤。

已原位交付902127B，候选最终9流程与原5186完整9流程通过，含桌面/390真实拖H进源桥、提前E、多选拖400/缩放滚动/保存恢复、共享CD双方与实际展开回15SP；关键截图已查看。HTTP200/入口+5资产逐字一致，原PID41100/命令/启动时间保持。默认build/引用/diff/原三预算过，v18/schema1不变，无RC/ZIP/新服务。完整work/cn-team-switch/ABI_AFTER_DAMAGE_ACCEPTANCE.md与abi-after-damage-final-health.json。

Goal active，整角/全角色/全套件false，当前无作业/外部阻塞。下一KAT_GRADE_SHIELDS_STATE.md：Kat高弦是获得盾事件10/HasElementId条件10、immuneType2升级盾及407/413/420继承Buff，不能当无来袭休眠跳过；剩余8人113格及其它未处理/高培养仍需继续。

## 卡塔露高弦盾、全队冷却与观察窗完整性已原址验收（2026-10-22）

Player盾库存OR/NOR、升级永久盾、Source2增益复制与实际退场清旧、179自持428后的AllHero -1秒CD均沿原核心接通。真实双人反事实：小玉E伤害2220对2059、削韧120对104；旧角色9520离场清旧，新前台7700继承；已有队友E准确提前1000ms恢复。米砂回执分清施加者与接收者，通用印记按实际伤害叶绑定元素属性；所有P2继续未接。

644格全量重算555执行/89阻止，新增Kat1..6弦24格，其余原成功格三值不变；零弦92/92，旧先查199/224，Kat100级12星赋全节点28/28。随后查明Luluka旧missing6均在39秒窗外，最小修复只给原事实附真实时点并按最终窗口核对，不改三值/窗口。39秒原轴HP4844/削韧461/SP-100保持、36/36+6窗外；网页默认30秒22/22+20窗外。23条E→完整A→Q再验，三值/时点/其他元数据保持，窗内缺失0。

已原位交付904113B。候选14个不同用例最终通过，原5186完整14项真实网页通过，覆盖法兰塔击破、璐璐卡召唤/治疗与观察窗、Kat盾/继承/双人CD、Abi及Misa，以及桌面/390的整组拖400、缩放滚动、保存恢复和表格横滚；关键截图已查看。HTTP200、入口及5项初始资源与候选一致，原PID41100/命令/创建身份保持。默认build/引用/diff/原三预算通过，900000提示保留、920000预算未改；v18/schema1不变，无RC/ZIP/新服务。

完整work/cn-team-switch/KAT_GRADE_AND_OBSERVATION_ACCEPTANCE.md及luluka-observation-final-health.json。相关18文件132项、Kat6项及后续窗口6文件43项有最终证据，重叠不累加冒充独立数量；全套件/全角色/整角仍false。当前无作业或外部阻塞，Goal active；下一LULUKA_OBSERVATION_STATE.md：忒拉拉条件型HP触发（triggerType0，不是事件1）及派生重击，然后剩7人89格、其他未处理/高培养。

## 忒拉拉HP条件、公开派生重击与全弦已原址验收（2026-10-22）

循环TimeEvent接入原计算器阶段，HP由canonical afterApply快照提供；实测79%经米砂实际治疗跨阈值后下一tick生效。1弦真实为攻击+12%（旧编辑名火伤不作依据），Block不叠加/不刷新，低血清除后能重获。P1普通末段/获得炽腾及Buff完整子图、即时Sp combine4、一次计时主技能跳转沿原核心接通；Q→公开H自动进入source form1，不硬设草稿形态，公开H同一块5560ms。12次各1SP、首个穿透触发53不回溯/后两击60对53/后继E396对351、最后32.44秒到期均有原Worker源反事实。

644格全量重算579执行/65阻止，新增Tera1..6弦24格；唯一旧成功三值变化Tera0Q计入3SP，-100→-97，HP/削韧保持，其他英雄数值无变化。零弦92/92、旧先查203/224，Tera100级12阶段当前全节点28/28、6弦5段A过。23条E→完整A→Q全部执行且无窗内缺失，只有Tera来源机制记录变化。25文件176个不同用例有最终通过证据：一次24文件169过/1源克隆OOM，独立进程同一原Prefix5全过；不把联合通过冒充单次全套件全绿。

已原位交付907605B。候选/原5186完整各17真实网页全过，含新Tera桌面390的12SP/属性/到期、多选拖400/缩放滚动/保存恢复，以及按住拖H出标记窗口时松手前5560→3240、提交/恢复一致。原报告去除重复Block展示噪音、窄屏回能表复用横滚，实际原址关键截图已看。HTTP200、入口+5资产一致，原PID41100/命令/创建身份保持；默认build/引用/diff/原三预算过，900000提示未改/920000预算未放宽，v18/schema1不变，无RC/ZIP/新常驻服务。

最新work/cn-team-switch/TERARA_GRADE_ACCEPTANCE.md、terara-grade-final-health.json及TERARA_GRADE_STATE.md。Goal仍active、整角/全角色/全套件false；当前无作业或外部阻塞。下一末音：2弦369事件1标签43与4/6弦实际风/雷累计消耗记录器，再逐项补完末音20、夏儿4、姬瑟贝露20、艾妮丝12、诺诺4、枫糖5等65格及其他未处理/变体/高培养。继续原静止Boss场景与统一未接P2，不缩小目标。

## 末音高弦与共享消费已原址验收（2026-10-22）

二弦BeforeDamage沿原Actor事件/HP/SP链执行，发生于当前输出已计算后、扣血前，不回溯触发当击。四／六弦Element35记录器沿同一玩家的实际风／雷消费，只在所属英雄当前前台时计数；每次Burst最多触发一次，保留余额。NativeFields定向解码确认三个clearTypes=[]，可再生导出器已支持当前decoded及定向角色。记录器与消费方的来源分开保留，不建立第二套资源或伤害公式。

真实米蒂／米砂供印记、末音Q于11060消费2雷/1风，雷4/6弦各余1、风余0。消费属性先于同次伤害；首雷6309不被自己的二弦回溯，后风3114对禁二弦2639；两次各3SP。总HP16804对禁二弦16329、禁消费增益15153，削韧769保持。原报告增加来源/消耗/累计/余额，属性施加和到期继续沿原表。新增双角色共享玩家声明曾导致Kat队伍ID合并报错，已在原merge核对本人/空初态并沿既有团队normalization统一Player；实际Kat/Moyin和原Kat六项复验过。

644格全重算599执行/45阻止，新增末音20，其余原成功三值/未处理计数保持；零弦92/92，旧先查207/224。末音最高培养100级12星赋全节点28/28、6弦完整5段普攻过；23人E→完整普攻→Q全部执行、无窗内漏伤且原数值/时点保持。相关20文件129个不同测试有最终通过证据；初广回归Kat三失败已修复并重新验证，未宣称全量套件通过。

已原位交付909272B，候选／原5186各完整19项真实Edge流程全部通过，包括末音桌面/390的三人配置、切人、连续技能、多选拖400、缩放滚动、保存恢复及原Falan/Luluka/Tera/Kat/Abi/Misa流程；关键截图已查看。HTTP200、入口及5首批资源逐字节等于候选，原PID41100、命令和2026-10-19启动身份保持。默认build、生产引用、diff及原三预算通过；900000提示保留，920000预算未放宽。v18/schema1保持，保留旧资源及入口备份，无RC/ZIP/新常驻服务。

完整work/cn-team-switch/MOYIN_GRADE_ACCEPTANCE.md及moyin-grade-final-health.json。Goal active、整角/全角色/全套件false；当前无作业或外部阻塞。下一SUMMER_GRADE_STATE.md：夏儿六弦410的defaultConditions/checkType2实际条件；原生类已从2451868定向保存，尚未改该部分生产代码。然后姬瑟贝露20、艾妮丝12、诺诺4、枫糖5及其它未处理/变体/培养。固定2米静止不攻击Boss、默认命中、NPC到位面向、P2统一未接、玩家反击/位移攻击/空中暂缓继续保持。

## 夏儿六弦条件属性与破绽已原址验收（2026-10-22）

413常驻通伤20%与410按每次伤害检查目标持有40的额外20%沿原属性/HP消费者分开执行。独立实例普通出生快照保留静态值，排除计算时临时属性。当前globalBattleConfig的weakPointInjectElement=40已用现装默认包2302423切片和2451868 MMap核对；原培养导出器可接--weak-point-source，同来源重导保留验证引用，不重解全客户端或建立哈希门禁。40是Vitals破绽，随下一原生表现更新出现、可被实际普攻标签一次消费；43技能优先级/41控制免疫沿原目标状态施加、源3秒寿命按既有严格更新规则到期。原固定Boss保持位置。

25韧性真实E→一次完整普攻→Q：320击破/340出现破绽，5420消费当击仍获益、5520后续无条件增益，43/41于8440到期；15760再次出现、26760移除。实际HP43638对只禁410的38734，削韧66/SP-100保持。无击破actual=no410=26473，禁常驻413为22071。原报告明确分开注册条件属性与逐击实际生效，以及通用击破和破绽存在窗口；原生22/23事件身份保留，当前已导出角色图含召唤依赖没有对应监听资产，不扩展为全客户端无动态监听结论。

644格全重算603执行/41阻止，新增仅夏儿六弦4格，原成功三值/未处理计数保持；零弦92/92，旧先查211/224，夏儿100级12星赋全部当前节点28/28。23人E→完整普攻→Q全执行且无窗内漏伤/旧数值时点保持；夏儿六弦公开普攻需6输入，内部第二段出现两次，未硬编码固定5段。19文件127个不同测试有最终通过证据；正式夹具最初误用内部段ID，改为实际公开01输入后通过，未放宽产品准入。全量套件未重新验证。

已原位交付911345B。候选原21项全过，最后只复用weak-break-table修正窄屏三列，最终两宽补验全过；原5186最终完整21项真实Edge全过，覆盖新夏儿桌面/390的低韧性连续轴、整组拖400、缩放滚动、保存恢复、消费5.82/后继5.92真假条件，以及Falan/Luluka/Moyin/Tera/Kat/Abi/Misa回归。实际原址截图已查看，破绽三列直接可见。HTTP200、入口及5首批资产逐字节一致；原PID41100、命令与2026-10-19启动身份保持。默认build、引用、diff及原三预算过，900000提示与920000预算保持；v18/schema1不变，旧资源/入口备份保留，无RC/ZIP/新常驻服务。

完整work/cn-team-switch/SUMMER_GRADE_ACCEPTANCE.md、summer-final-health.json与SUMMER_GRADE_STATE.md。Goal active，整角/全角色/全套件false，当前无运行作业或外部阻塞。下一REMAINING_TRIGGER_STATE.md：优先姬瑟贝露290→278→288嵌套监听（20格），再艾妮丝AfterHeal44（12）、诺诺条件4与AllHero（4）、枫糖AllHero+真实Cast19900842（5），并继续其它未处理/变体/培养。仍按2米静止不攻击Boss、默认命中、NPC到位面向、P2统一未接及玩家反击/位移攻击/空中暂缓范围推进。

## 2026-10-22 回到三测接入：姬瑟贝露二弦监听已原位交付

复用原owner触发器和Native队列，接通290的BeforeSkill→有限时长278的AfterDamage→288叠层Buff；2秒窗口、一次成功、OR技能／伤害元素条件、15秒及最多3层、监听结束后Buff保留均走原机制。实际E首次460ms触发，15460ms移除；同培养仅禁雷伤操作数的对照HP3819对3535，削韧868和回能0保持；2000ms切人后Buff仍只属于姬瑟贝露。减伤只验状态及属性，没有以不攻击Boss场景冒称验证受击结果。

完整644格最新623执行、21阻止，新增仅姬瑟贝露2～6弦20格；原成功三值与未处理计数保持、零弦92/92。姬瑟贝露普通培养及100级／12星赋全节点均28/28；12文件40项相关用例最终通过，未跑全量套件。旧Enemy测试的Coffin空AND误期望经本批前后相同行为证明后修正，没有改变生产语义。

原WorkBench、原5186/PID41100已更新。候选及原地址各20项真实Edge流程全过，包含新角色桌面／390的E→整套普攻→Q、同层动作、多选拖400ms、缩放滚动、保存恢复、属性0.86秒添加／15.86秒移除，原址窄屏实际横向滚动核对结果列；原址截图已看。原地址HTTP200、入口与5首批资产等于候选，进程命令及2026-10-19启动身份保持，旧资产及入口备份保留。默认build、生产引用、diff及三测cn-boss原三预算通过，gzip911480B；900000提示与920000预算未改。额外默认历史模式bundle审计总JS超预算，未记成通过。v18/schema1保持，无RC/ZIP或新常驻服务；测试只复用一份临时core并在验收后删除。

最终证据work/cn-team-switch/GISELLE_TRIGGER_ACCEPTANCE.md、giselle-final-health.json、GISELLE_TRIGGER_STATE.md。下一AENISS_HEAL_STATE.md：继续施疗者AfterHeal44、真实全队接收者及411的combineNumber=0语义；原当前DLL调用链已只读提取，但44/17的实际回调顺序和封顶治疗语义未闭合，不直接复制现有注释。之后诺诺条件4（4格）、枫糖真实Cast19900842（5格），以及其它未处理／变体／培养。Goal active，整角／全角色／全套件false，保持既定2米固定Boss范围。

## 2026-10-22 艾妮丝全队治疗与四弦重击增益已原位交付

已核实当前原生AliveElementSystem／DamageEventTriggerUtility：治疗执行后先施疗方44、再受疗方17，满血也发。实际099 AllHero Own治疗沿原程序回执、等级参数、即时执行快照和HP计算器接通，按施疗者HP计算、按各受疗者封顶。四弦411为标签301的10%重击伤害增幅、24秒单层刷新，17ms共享冷却；当前枚举301确认为重击，未当通用增伤。真实满血E生成142、实回0、过量142；不同HP上限队友得到同源治疗。E0→5000切佩佩→9680重击的HP2844对2808，削韧365／SP0保持，只有匹配301的命中变化；普通E/A负对照均991。

完整644格635执行、9阻止，新增仅艾妮丝4～6弦12格；旧成功三值保持、零弦92/92、旧端点219/224。280培养边界和100级12星赋全节点28动作通过。71格未处理诊断随AllHero回执识别更新，前后差异保留，不以其数量变化替代机制验收。顺带按原执行器补了寒悠悠Q真实AllHero属性层控制；米砂Buff子治疗保留自身HP语义。原生首次层数不预截断、之后才Combine的边界已验证。

19文件115项相关测试、当前默认build、引用、diff及三测912630B原三预算通过。候选34个不同网页流程最终过（原始32过／2条DOM选块歧义失败保留，按明确技能选择及选中数量修正后Aeniss4条均过，见合并回执）；原5186另12条实Edge流程全过。覆盖单人／队伍、桌面／390、完整普攻、重击、切人、跨角色多选拖400、缩放滚动、保存恢复、施疗者／受疗者、满血及过量和属性到期，另含Giselle／Summer／Cold AllHero／Misa链回归。原址截图已看；HTTP入口+5资源等于候选，原PID41100、命令与2026-10-19启动身份保持，旧入口及旧资产保留。v18/schema1不变，无RC/ZIP/新常驻服务；唯一临时core验收后删除。

当前证据work/cn-team-switch/AENISS_HEAL_ACCEPTANCE.md、aeniss-final-health.json、AENISS_HEAL_STATE.md。下一NEXT_NINE_TRIGGER_STATE.md：诺诺条件4已确认是实际伤害类型／元素检查（9／10通配），还需核对其Self层数准入与全队接收者；枫糖需同一监听调度AllHero属性与真实19900842。九格之外P1、未处理、变体、培养／装备组合和零伤动作来源审计仍需推进；艾妮丝129／130 HP及计时P1尚未接。仍按既定2米固定Boss／P2未接／动作暂缓场景推进，Goal active，整角／全角色／全套件false。

## 2026-10-22 诺诺六弦地共鸣超限已原位交付

当前枚举元素3为地（前述火系文字已纠正）；诺诺409按真实伤害标签43与类型／元素条件4检查，地超限697最终扣血后才给全队每层5%攻击百分比、最多3层／24秒。当前注入器与属性计算原三侧已证明Self保留施加者、Target是实际队友、Source保留来源；102100读取诺诺408，零弦队友不必持有408。原HP后执行器使用真实三侧、当前效果时间线与独立来源采样，不以角色元素／动作名或强行随机0替代。报告保留实际伤害类型／元素与因果，HP后属性结束取同一effectTimeline的真实EFFECT_EXPIRED，去重且按最后实际源序匹配。

真实E→完整A→Q在12800ms触发，HP6098对5982，削韧2215／SP-100保持，触发当击不提前获益。20000切零弦佩佩后全队属性仍在、Pepe伤害提升；整体8045对7836、削韧2510／SP-100保持。真实早Q5900施加、29900结束，32000普攻回到对照值。受控原属性队列另验3层、刷新及旧到期失效，未手填真实轴的超限次数。

完整矩阵639/644、5阻止，新增仅诺诺6弦4格，旧成功三值及未处理计数保持；零弦92/92、旧端点223/224。280培养边界及100级12星赋全节点28动作通过。15文件77项相关测试、默认build／引用／diff、912973B原三预算过，900000提示与920000上限保留。候选30不同流程最终过（原空轴改时长应idle的前置误断言失败保留，修正夹具后Nono4另过），原5186另12条真实Edge全过：60秒轴、完整普攻、切人／跨角色选中整组拖400、缩放滚动、保存恢复、13.2施加／37.2结束、零弦接收者及Cold／Pepe／AllHero／Misa回归。原址截图已看，HTTP入口+5资源等于候选，PID41100／命令／2026-10-19启动身份保持，旧资源及入口备份保留。v18/schema1不变，无新RC／ZIP／常驻服务，单一临时core验收后删除。

当前work/cn-team-switch/NONO_TRIGGER_ACCEPTANCE.md、nono-final-health.json、NONO_TRIGGER_STATE.md。下一MAPLE_TRIGGER_STATE.md：当前英雄监听、414为10秒CD空Buff、Self按实际事件Self选择、42是logic6并可能在实际目标上加载；生成器attribute-group分类仍需核当前加载代码。不能当普通主技能占轴或只施加CD。基础矩阵五格之外P1／未处理／变体／培养装备及零伤动作仍需继续，整角／全角色／全套件false，Goal active。

## 2026-10-23 枫糖逻辑追击与基础644格已原位交付

当前原生LoadPassiveSkill证明skillType2不能一律当属性组，已修导出分类并定向补19900842控制/12行为/14对象；实际消费59项字符串以当前字典核对。413按Source至少二弦，监听当时前台英雄，先AllHero注入10秒CD空Buff414，再在事件Self动态加载/并行启动logic6的42。42不属于统一未接的P2。55/58/61/64四段真实伤害，原float被动时钟到82帧停止，主动作不中断；切人按空validity停，已交付伤害保留。

重击0ms、800ms触发，四次246，2180ms结束；同面板只关闭413时总HP217，实际1201，削韧112/能量0及主技能生命周期相同。零弦队友可以承放自己的1级42，保留枫糖来源；10秒内外、24秒结束及1800ms切人仅保留两段均已真实输入验证。当前基础矩阵644/644、零弦92/92、旧端点224/224；新增5格均为枫糖2..6弦Q。旧成功数值只变枫糖2..6弦H的五格，增加真实追击，削韧和能量保持；其余角色保持。枫糖280培养边界及100级12星赋全部当前节点28格通过。

13文件79项相关测试通过、源导出13项通过，默认build/生产引用通过。初次候选双人连续输入超时，保留原失败并实际CPU采样定位：查询当前时点却反复运行完整60秒Native状态。复用既有前缀截窗，且仅调度活动被动更新，冻结反馈仍用原world；未延长超时或伪装ready。最后候选16个不同真实Edge流程全部过，含枫糖单人/队伍/切人截断桌面390、完整普攻、跨角色多选拖400ms、缩放滚动、保存恢复及Nono/Han/Misa/旧控制回归。双人追加H实际约8秒，完整普攻约10秒，较长轴仍待优化。旧Feng时点夹具在未更新5186也复现过时，修正为含冻结的1320/2000，未改时序凑测试。

已原位更新原5186，gzip916370B，三预算通过、900000提示和920000上限不变；原进程未重启，旧入口/旧资源保留。原址相同16流程另全过，work/cn-team-switch/maple-final-health.json已liveBrowserAccepted=true：HTTP入口/5资源等于候选，PID41100/命令/2026-10-19启动身份保持。实际原址桌面和窄屏截图已查看。唯一原Dialog增加并行追击施放者/来源/实际命中/结束，v18/schema1保持，无新RC/ZIP/常驻服务。单一临时core已清理89,327,382字节，所有原句柄终态。

详MAPLE_TRIGGER_ACCEPTANCE.md/MAPLE_TRIGGER_STATE.md。下一REMAINING_EFFECT_STATE.md：当前矩阵仍有12个不同未处理目标源（2 Buff/1冻结/3位移/6 Fx），优先璐璐卡水柱24秒减防239→235及107002296，不把644格可执行当完整P1/变体/培养装备配队/零伤动作闭合。整角/全角色/全套件false，Goal active。

## 2026-10-23 璐璐卡/米砂减防已原位交付

复用原目标状态、原生属性公式及效果时间线接通Luluka239→235的24秒Cover防御-20%，Misa296→297的一弦24秒/最多2层防御-20%。66为来源死亡/退出战斗清除，不是切人；本次固定Boss声明存活来源、战斗不退出及目标不更换，继承1不改变本次接收者，非该声明保持未处理。Buff.Combine封顶依旧执行子注入并刷新；Misa A4原程序也注入296。Cover释放旧父及所属子，子永久属性随父到期，未维护第二套计算器。

非零防御1000实际输入对照：Luluka H/A/A晚段HP752对729、削韧308/能量0保持；Misa三H/A晚段1012对845、削韧369/能量0保持，前三击820/980/1180各39不回算减防，1280起四击39变44，晚A均26。Luluka6000切零弦Pepe后H174对155，总1540对1424/削韧547/能量0保持。原Dialog目标属性表显示真实叠层、Cover替换和到期，两层结束完整可见；数据来自原实际移除日志，不由UI猜24秒。

9文件57个不同相关测试最终通过，最后报告24项/实际轴3项另有最终通过；默认build/生产引用/diff/原三预算过，JS gzip916934B，900000提示/920000上限保持。三分片中断先核句柄缺失和对应实际进程不存在，再从463格检查点继续，最终644/644，默认防御0下原三值保持，13格目标Buff未处理消除、未处理目标源12降10；560培养边界及100级12星赋全当前节点56格通过。单一核心89,328,610字节已按精确路径清理。

候选16个不同真实Edge流程最终过：首轮误期望Misa三H+完整A只施加3次，经核A4来源修夹具为4，原失败保留；最后补两层到期文字后米砂两宽用最终资源补验，其余14条原通过来源明确合并。原址相同16条全部重验通过，涵盖两人/队友受益、桌面390、连续H/完整A、跨角色多选拖400、2x缩放滚动、保存恢复/非零防御及到期，另主角多属性/Maple切人/Nono队伍/旧Misa回归。实际原址桌面Luluka队伍的28.42结束和米砂窄屏两层到期截图已看。HTTP入口和5资源等于最终候选，原PID41100/命令/2026-10-19启动身份保持，旧入口资产保留，v18/schema1保持，无新Workbench/RC/ZIP/常驻服务。

详work/cn-team-switch/TARGET_BUFF_ACCEPTANCE.md、target-buff-final-health.json和TARGET_BUFF_STATE.md。下一REMAINING_EFFECT_STATE.md：艾妮丝112002095目标/弹体2帧冻结+2帧插值、3目标位移/6Fx、其它程序/P1条件/变体/培养装配配队/零伤动作继续。仍2米静止不攻击Boss、默认命中、NPC到位面向、P2统一未接、玩家反击/位移/空中暂缓和Sif精灵切人立即消失。整角/全角色/全套件false，Goal active。

## 2026-10-23 艾妮丝重击目标/弹体冻结已原位交付

112002095实际冻结Boss与真实creator弹体各2帧。配置interpolate2只供Source分支，freezeSource=false所以不执行；当前目标明确传-1、弹体默认-1，已纠正旧接续“目标/弹体还插值2帧”的判断。按实际分支修复过严拦截，保留真实未绑定Source正插值限制，复用原共享world/曲线/弹体预算。目标忽略全局时间true由当前Parse复制Source标志得到，弹体默认false；不冻结施放者，不混淆attacker/source/creator。

H0在700/940/1140各120，HP360/削韧81/SP0，主技能生命周期及对照数值保持；6条实际请求落到目标和3个creator。诊断共享弹体首预算1变0、事件推后，仅是明确内核组合，不伪造角色技能归属。700同帧切人后三次伤害尾段保留、095前台资格全拒绝。真实三人Maple H0/4000切Aeniss/H14000/14700切Pepe证明当前英雄监听只给实际前台，Maple800与Pepe15720施放，无后台Aeniss追击。

本批修复共享弹体出生/分支因果序被误当当前world阶段：单独controlSourceSequencePath贯穿target/own、原绑定器Native应用及同帧回调，原sourceSequencePath不变，原阶段校验不放松。Maple被动首次更新随弹体阶段5触发移至下帧，H前两击1740/1800；1800阶段2伤害在阶段3切人前保留，仍两击，不为旧断言恢复错误阶段。报告保留配置/实际插值和控制阶段，前台资格拒绝可见；宿主相位仍为参考，未称实机一致。

12文件66项相关测试、完整644/644、零弦92/92、旧端点224/224、艾妮丝280培养边界及100级12星赋全当前节点28格通过。旧三值保持，仅其0..6弦H七格095目标未处理消除，剩余目标源10降9。候选和原址各17个不同真实Edge流程全过：新单人/同帧切人两宽4、目标减防6、Maple队伍/截断4、原Pepe/Aeniss弹体冻结3，含完整A、跨角色多选拖400、2x缩放滚动、保存恢复及拒绝显示。原址窄屏结果/后台拒绝截图已看，HTTP入口和5资源等于候选；原PID41100/命令/2026-10-19启动身份保持，旧入口资产保留，v18/schema1不变。默认build/引用/diff和原三预算过，917345B（提示900000/上限920000保持）；无RC/ZIP/新常驻服务，单一核心89,330,986字节已清理，全部句柄终态。

详work/cn-team-switch/AENISS_HEAVY_FREEZE_ACCEPTANCE.md、aeniss-freeze-final-health.json和AENISS_HEAVY_FREEZE_STATE.md。下一REMAINING_EFFECT_STATE.md：3目标位移/6表现，以及程序/P1条件/动作变体/培养装配配队/有盾/零伤继续。范围保持，整角/全角色/全套件false，Goal active。

## 2026-10-23 固定目标位移及有限表现已原位交付

按原固定不攻击Boss/2米默认命中场景接通103002258/206和111001040的目标位移来源与生命周期；保留真实类型/速度/Monster过滤，明确不施加位置、物理力或移动标志，不称真实聚怪几何。CameraShake0/Flash1在原目标及小玉优化路径共用有限未渲染来源识别，无数值副作用，其它控制Fx仍未知。Line不消费配置KeyFrame数组，已修复枫糖122被误挡的回归；实际122在重击H（14次），星鸣E为负对照0次。星临者199002重击也共享引用1000闪白2次，已补覆盖。

10文件71项相关测试、默认build/生产引用/diff、原三预算通过；JS gzip917846B，900000提示和920000上限保持。644格全部参考执行，三值与上一交付逐格保持，零弦92/92、旧端点224/224；最后Line修复只重验枫糖28格，另616格保留分片来源。56格只减少已识别目标项，本矩阵未处理目标源9降0，不代表自身/全部机制归零。4人1120培养边界和100级/12星赋全当前节点112动作通过。

最终候选20条全量重跑全过，原5186相同20条另全过；覆盖桌面390/1440、完整普攻/连续输入、组拖400ms、2x缩放滚动、保存恢复、牵引/表现提示、艾妮丝同帧切人冻结拒绝、枫糖队伍追击/截断和米砂减防回归。原址截图已看，HTTP入口+5资源等于最终候选；CIM确认原PID41100/命令/2026-10-19启动身份保持，旧入口/资产保留。v18/schema1保持，无新Workbench/RC/ZIP/常驻服务；全部句柄终态后删除本批唯一临时核心89,332,555字节。详work/cn-team-switch/TARGET_SCENE_ACCEPTANCE.md、target-scene-final-health.json、TARGET_SCENE_STATE.md。

继续原全角色接入任务。新23人P1开启/单E诊断23/23执行，但10人仍有自身效果残项、艾妮丝110预载有1残项。旧矩阵审计读取不存在的ownEffects，实际报告为actionEffects，故历史unknownEffects仅覆盖目标；现已明确target-effects-only并另存真实unhandledActionEffects，艾妮丝E的目标0/自身2实跑已验证。不能将此前目标清单归零误称全角色完成。下一P1_COVERAGE_STATE.md/CURRENT_FIRST_PASSIVE_COVERAGE.md/AENISS_P1_REUSE.md：先核当前HP变化事件和定时移除原生路径，再接艾妮丝129/130与其余自身Buff/AllHero条件，后续变体、培养装配配队、有盾/合法零伤继续。P2统一未接，反击/玩家位移/空中仍暂缓；wholeCharacterAccepted/wholeRosterAccepted/fullSuiteAccepted均false。

## 2026-10-23 艾妮丝自身血量链已原位交付

按当前2451868代码核实129只在HP实际变化后检查严格低于50%，128为属性24 Force3000（固定受治疗30%，不与其它base/extra相加），130每秒源周期检查严格高于50%后131移除，相等不触发任一分支。原afterActorHp读取真实before/after，不建第二HP池；满血治疗不发HP变化。新增可选初始自身生命比例默认100，通过原培养面板最大HP及原baseline保存恢复。真实44%为943→1072施加，第二E生成167→1239后移除，满血无HP事件；切人再入场每次HP只查一次，旧监听结束、未来监听不提前，首个新周期26040。

修复明确来源顺序：原数组合并把新监听刷新排在旧子移除前导致误删；同帧按实际ms及明确源序，旧无路径命令相对序保持。通知44/17保持HP后阶段，正式全队接收者用同层兄弟路径。v18/schema1不变，原治疗表含HP条件明细，无新页面或计算器。

11文件66相关项、644/644及逐格三值保持、零弦92/92、旧端点224/224、280培养边界和100级12星赋全节点28动作均过，28格只少Aeniss110自身未处理。原全量518文件曾有18项失败，已核当前源/原站同输入、修过时断言和夹具，原日志保留；最终完整重跑518文件3584项全部过，未放宽机制或恢复门禁。默认build/引用/diff及原三预算过，JS gzip918492B，900000提示/920000上限保持。

同一候选26不同网页流程及原5186另26条全部过：含桌面390/1440、完整A、连续E、切人再入场、跨角色组拖400、2x缩放滚动、各角色HP比例独立保存恢复、窄屏横滚末列129/167/过量129可见。实际原址截图已看；HTTP入口+5资源等于候选，postdeploy CIM核原PID41100/命令/2026-10-19启动身份保持，旧入口资产保留。无新RC/ZIP/常驻服务，单一临时核心89,341,313字节已删除，所有作业终态。

当前work/cn-team-switch/AENISS_P1_ACCEPTANCE.md、aeniss-p1-final-health.json、AENISS_P1_STATE.md。原全角色目标继续，Player129和独立Fx097仍未知，其它自身/全队/完整变体及培养装配队伍仍未闭合，整角/全角色/全套验收均false。下一ALL_HERO_PAYLOAD_REUSE.md：先接MC源定弦判定的全队10%/15%防穿、Maple026全队攻击、Luluka157→158，再接Miti周期SP与真实零触发。Maple303不能因TimeEvent参数1000不循环就当无效，它有非空zeroEffectList→023。既定Boss/2米/P2未接/动作暂缓和Sif立即消失保持，不以所有单测过宣称整个客户端已完全还原。

## 2026-10-23 全队属性及 Buff 载荷已原位交付

沿用原生属性/Buff/所有权/叠层/到期与最终三值结算，接通直接AllHero的有限属性及Buff形状（元素掩码0/1023）。星临者199001/199002 E的189/271防穿读取施放来源定弦，0/6来源与6/0接收者交叉、非零防御及24秒结束已核。枫糖026全队攻击Percentage1000保留叠层上限/24秒，璐璐卡157→158双方各自暴击1000/15秒父子移除。Buff AfterGet事件Self明确为接收者，Source保留施放者，拒绝项也显示实际接收者；没有新增页面或第二套公式。

644条唯一基础动作/定弦记录均执行且pendingDamage为空，只有米砂6弦Q HP3925→4393、199001六弦Q3496→4024；对应新增286/292及272→266属性置零后回到原值，削韧/SP保持，199002 Q负对照3496不变。另42格诊断变化。四份本批角色来源1120培养边界、100级12星赋全当前节点112动作均过；这些不代表完整变体、所有装配配队或整角色闭合。

原8文件61项与追加3项Worker对照通过。首次完整520文件/3597项中2处旧026数值期望失败，经源对照改为保留旧值的026=0负对照后两项过；再次完整519文件3596项过，唯一cnPlanningOrdinaryHeavy默认5000ms测试超时。原样独立2.60秒通过，按相邻长场景设30000ms后整文件5项通过。完整与定向日志分开保留，未第三次完整重跑，不称某次完整运行520/3597全过；产品代码和性能要求没有因此改变。

候选26、原5186另26条不同真实Edge流程全部通过，含整段普通攻击、连续输入、跨角色多选拖400ms、2x缩放滚动、独立定弦保存恢复及390表格末列。佩佩6弦入场的46桥接仅记录已接单输入现状，不计作完整普攻。原址截图已检查；HTTP入口和5资源等于候选，CIM核原PID41100/命令/2026-10-19启动身份保持。默认build/引用/diff及原三预算通过，JS gzip918612B，900000提示/920000上限保持，v18/schema1不变。无新RC/ZIP/常驻服务；全部任务终态后精确清理本批单个89,343,040字节临时核心，来源/数据/未提交改动和证据保留。

当前ALL_HERO_PAYLOAD_STATE.md、ALL_HERO_PAYLOAD_ACCEPTANCE.md和all-hero-final-health.json（均在work/cn-team-switch）。原Goal active，整角/全角色/全套业务验收false。下一MITI_MAPLE_NEXT_STATE.md：Miti163真正周期全队SP（TriggerEffect15=AllHero，100才Player；1007读取P1标记141）、Maple303真实零触发及304→305；佩佩46输入/携带者离场clear16技能槽恢复另读PEPE_ENTRY_NORMAL_STATE.md，当前代码明确不是自动80102。既定固定Boss/2米/P2未接/暂缓动作/召唤物参考和Sif立即消失保持。

## 2026-10-23 米蒂周期全队回能及全目录培养矩阵已交付

原163→164已接入原Native有序队列和每角色SP池：1007按P1标记141初次准入、空AND、严格循环阈值、原寿命/Cover/所有权；每次每名本地队友基础值1，不受回能效率增强、不额外分享，技能等级来自米蒂E。原回能表显示来源米蒂、周期次数和实际接收者，项目v18/报告schema1保持。

到期顺序曾发现真实错误：首次9次模型虽522文件3609项全过、网页通过，当前DLL新解AliveElementSystem明确先Update全部元素后寿命清理，BaseElement先累加float再OnUpdate。已把SP及原HP计时同步放在清理前并包含自然到期当帧；当前20ms参考每人10次，两人20/三人30。Cover按当前C#释放旧实例再执行新实例，旧监听不继续。不是按描述写死次数，首次旧证据不计入修正验收。

低能E实跑HP1033/削韧143保持，队伍回能20.339996337890625，164=0对照为0.339996337890625；封顶分别结算，不转移溢出。佩佩Q成本100、此前Entry回能0.8798980712890625、初能90，10000ms输入不能借用同帧后续更新的最后一次回能，10020ms可释放。P1关、前后台切换、两/三人、手动面板、来源等级/接收者、刷新和有限HP计时末帧均有验证。

修正版13文件89相关项、完整522文件3611项全过（1320.53秒）；首次DOM系统TEMP rename EPERM通过项目内TEMP解决，未改业务。644全定弦基础动作均执行且无pending，满能三值逐格保持、7个Miti E自身残项减少。另补23个目录角色/形态6440培养边界和100级12阶当前全节点644动作，均过且高培养无pending，合并616新项与米蒂已验28项。已核原编译器自动计入所有已完成阶节点，当前阶选择并未漏掉之前节点；矩阵不等于全部连段/变体/配队或合法零伤验收。

更正候选24、原5186另24条不同真实Edge流程均过：米蒂两/三人/P1关×1440/390新6条，原米蒂六弦4、Aeniss HP6、Luluka队伍2、Maple队伍/截断4、Nono队伍2，含完整A、连续E、切人、组拖400、2x缩放滚动、P1/初能独立保存恢复及390表格末列。首回能1.42、末次10.4，来源和第10次实际可见；原址桌面像素与已检查候选一致，窄屏已看。HTTP入口+5资源等于候选，CIM核原41100/命令/2026-10-19启动身份保持。

默认build/引用/diff及原三预算过，JS gzip919709B，900000提示/920000上限保持。没有RC/ZIP/新常驻服务；全部任务终态后精确删除唯一89,349,232字节临时核心。旧入口/资产、第一次更新前入口及首次9次证据保留，源码/三测数据/未提交改动保留。最终work/cn-team-switch/miti-periodic-final-health.json、MITI_PERIODIC_SP_ACCEPTANCE、MITI_PERIODIC_SP_STATE和MITI_UPDATE_EXPIRY_SOURCE。

原Goal仍active，整角/全角色/全套业务验收false。下一MITI_MAPLE_NEXT_STATE：枫糖300→301→302（AfterDamage/16ms间隔/302伤害类型6）、304→305→314/315条件属性与303零触发→023完整链；不能把305误写成300子项或只接303便称完整P1。PEPE_ENTRY_NORMAL_STATE继续核46输入/039携带者离场clear16技能槽恢复，当前源明确不自动80102。其它自身P1、完整动作变体、装配/配队、有盾/合法零伤继续；固定Boss/2米/P2统一未接及既定暂缓动作保持。
## 2026-10-24 枫糖零弦基础Buff链原位交付

300→301→302实伤、304→305→314/315条件全队属性、303→023→024额外E／原CD归还已接原生产路径。完整524文件3623项、候选26与原5186独立26真实Edge流程均过；含完整A、连续E、切人、组拖、缩放滚动和保存恢复。644基础矩阵及Maple280培养边界／28高培养动作通过，只有零弦H/Q两格HP变化，其它角色保持。原PID41100身份、HTTP入口及5首轮资源已核，JS gzip918735B、原预算保持。

P1关仍保留基础实伤／额外E，条件属性随P1关闭；友方盾与对Boss302实伤实际可并存，不误报护盾队伍禁用。全部任务终态后删除唯一89,358,327B可重建核心，源码／数据／未提交改动／证据保留。详work/cn-team-switch/MAPLE_COMPLETE_CHAIN_ACCEPTANCE.md、MAPLE_COMPLETE_CHAIN_STATE.md、maple-chain-final-health.json。

Goal仍active、整角／全角色／全套业务false。下一MAPLE_GRADE_CHAIN_NEXT_STATE.md：复用已有条件／主控继承接401的402→403／405，区分附着接收者和原施放者／来源技能；Pepe46／clear16随后。120/121表现／冻结、312区域、完整变体／装配配队／同目标盾真实伤害等仍有边界，P2统一未接和暂缓动作保持。
## 2026-10-24 枫糖定弦继承链原位交付

1～6弦401→402→403与2弦405已沿原机制接通；AllHero/NOR技能槽与主控条件、原施放者与触发者区分、来源基础攻击固定转移、复制剩余寿命／旧携带者离场清理均有真实核心对照。新旧监听重叠ID冲突由完整测试发现后已修，保留独立事件和原guard；复盘本体命中与追加伤害分开。

修正版完整526文件3641项、候选与原址各32真实Edge流程全过；644基础矩阵、280边界/28高培养通过，仅枫糖12格HP及12格诊断变化，其它角色／削韧／SP保持。原5186/PID41100身份与HTTP资源已核，919379B符合原预算；保存v18/报告schema1保持。全部依赖终态后删唯一89,361,035B临时核心，源码/数据/脏树/证据保留。详work/cn-team-switch/MAPLE_GRADE_CHAIN_ACCEPTANCE.md、MAPLE_GRADE_CHAIN_STATE.md、maple-grade-final-health.json。

Goal全可玩角色仍active，不把本阶段当整角完成。下一MAPLE_REMAINING_SOURCE_NEXT_STATE、ALL_ROLE_CURRENT_SCENE_QUEUE：枫糖顿帧／区域真实子项、佩佩动作模式／clear16、其余完整变体／配队等。当前644自身残项目录12位，单E5位只是更窄定位；按用户范围暂缓反击／玩家位移攻击／空中，P2统一未接。

## 2026-10-24 枫糖自身顿帧与领域链原位交付

弹体自身121按真实Hero owner身份进入原共享时钟，120仅镜头反馈；312通过当前getter／现有解码器补出真实313，有限10秒区域周期给实际在场成员+100调谐。切人、旧主实际离场、区域停止和独立子Buff到期分别处理；平地／默认位置参考明确显示，不冒充实测碰撞。

完整527文件3650项、候选34与原5186独立34、窄屏横滚补验2均过；644基础、枫糖280培养边界与28高培养通过，仅枫糖7格Q数值及14格自身诊断变化。原PID41100、HTTP入口／5首轮资源保持核对。全部依赖终态后精确删本阶段唯一89,368,010B可重建核心，源码／三测数据／脏树／证据保留。详work/cn-team-switch/MAPLE_WORLD_EFFECTS_ACCEPTANCE.md、MAPLE_WORLD_EFFECTS_STATE.md与maple-world-final-health.json。

当前为内部开发预览：JS920955B，原首屏／Workbench预算通过，总量超正式920000限制955B；releaseBudgetPassed与formalReleaseReady均false，未改阈值／口径／告警。不新UI／RC／ZIP／常驻服务，保存v18／报告schema1保持。Goal仍active，整角／全角色／全套false。

下一佩佩：真实Worker确认038在15000ms到期后，0／6弦24秒普攻仍46单控制动作；接192／194条件与193清191、原owned技能槽恢复，详PEPE_ENTRY_NORMAL_STATE／PEPE_MODE_CHAIN_REUSE。当前644自身残项目录11位，含表现／既定暂缓，不作完成率；完整变体／装配配队／同目标有盾实伤等继续，既定场景与P2边界保持。

## 2026-10-24 佩佩形态恢复与原生横向轮原位交付

191的owned技能槽、AfterSkill NOR／AfterLost038与实际Target技能状态、193驱散及父子清理已沿原通用运行时接通。前缀与动态选择器传递实际主生命周期，0/6弦聚气到期后恢复来源四连；技能中到期等实际结束，15.5同帧技能捕获与15.52恢复分别保留。切人1/5/9秒都可接受，未冷却不触发入场星携，旧角色在实际5.46秒离场清；网页整组+400ms后相应变为1.4/5.4/9.4和5.86秒。

真实拖拽还发现Edge负向原生横向轮漏处理导致回退；单加CSS未解决且已撤销，最终复用原Shift同步分支处理横向deltaX，纵向保持。两个原失败流程及最终候选／原址各22均过；原复盘可看技能／状态触发及条件未满足，桌面与390最右列均验。

完整528/3664在最后滚轮小修前过，随后3文件80前端定向与真实网页复核；644基础、佩佩280培养边界／28高培养过，三值对world基线0变化，仅Pepe E/Q共14格诊断减少。原5186／PID41100身份及入口5资产已核，JS922268B超正式总预算2268B、前两预算过，development-preview保持且formalReleaseReady=false。仅删本阶段唯一89,375,482B core，源码／三测数据／脏树／证据保留。详work/cn-team-switch/PEPE_MODE_CHAIN_ACCEPTANCE.md、PEPE_MODE_CHAIN_STATE.md、PEPE_WHEEL_REUSE.md及pepe-mode-final-health.json。

保存v18／报告schema1保持，不新UI／RC／ZIP／常驻服务。Goal active、整角／全角色／全套false；下一按ALL_ROLE_CURRENT_SCENE_QUEUE核莉莉GP／夏儿Force113等完整条件与当前场景可达性，当前own基础残项目录10位不是完成率，完整变体／装配配队／盾结算仍继续，P2与既定暂缓边界保持。

## 2026-10-24 莉莉GP状态／夏儿固定优先级原位交付

莉莉100ms父与独立7秒／1弦无限时长监听沿原状态层接入，配置与实际结束保留；当前无来袭只登记，若实际收到受伤3则拒绝暂缓分支，不自动反击或注入093削韧。真实治疗／HP变化与GP并存无假触发。夏儿379实际是基础打断优先级113固定99，非风味名字的40；沿原dynamicForce与同源自身owned清理，8秒父／刷新／实际退出带走114514ms子，未全局放开clear掩码。旧文档24=HP已纠正：24受治疗、5 MAXHP、当前HP另存。

全量530文件3680项、候选与原址独立各30真流程全部过；644基础、两角色560培养边界和56高培养过，三值对Pepe版0变化，只两角E/Q共28诊断减少。原PID41100/HTTP入口5资产保持，923447B总JS超正式3447B（前两预算过），development-preview且formalReady=false。精确删本阶段唯一89,381,188B可重建core，源码／三测数据／脏树／证据保留。详work/cn-team-switch/LILY_SUMMER_CURRENT_SCENE_ACCEPTANCE.md、LILY_SUMMER_CURRENT_SCENE_STATE.md与lily-summer-final-health.json。

原复盘明确“受伤/反击暂缓”与99/来源移除，真实5/6/4连、组拖400含切人、缩放滚动、培养保存重载及最右列可见均验。保存v18/报告schema1保持，不新UI/RC/ZIP/常驻服务；整角/全角色/全套false。当前own基础9位含表现/暂缓非完成率，下一AENISS_CAMERA_NEXT_STATE核097独立身份与主控，其余设备反馈观察者、完整变体、装配配队/盾结算继续，原Goal不缩小。

## 2026-10-24 艾妮丝回能与原工作台连段接入

Q107三人各10次×1SP、切出后继续与上限结算已沿原时间队列接通；E097只登记真实Hero攻击者/独立执行者的相机来源，未渲染且不改三值或占轴。Self与Executor身份分别保留，最后等级反事实及当前来源22项通过。125周期回血仍未接，详work/cn-team-switch/AENISS_PERIODIC_HEAL_NEXT.md。

普通队伍整组普攻复用原有界输入路径；全角色0/6弦默认起始队伍的46个入口与full结算通过，法兰塔005与小玉目录缺省按真实窗口处理。连续普通输入复用已有显示观测，手势结束终止过时计算，保留普通软取消/移动中快照合并；新旧动作/生命周期/显示事实/伤害完整性/窗口保持，复杂三人连段约30.93→16.64秒、60s整组移动预览30.20→20.85秒，仍需继续优化计算等待。

644基础/280培养/28高培养过，仅艾妮丝7格Q净SP-100→-90、伤害与削韧不变，E/Q14格诊断改变；前期39文件211项、最终显示13、取消13、身份22分阶段通过，未重跑整个历史套件。候选主34与最终身份校正Q4分别全过，已原位更新原5186/PID41100，原址最终34/34独立通过；CIM创建身份/命令/监听及入口5资源字节保持。JS924223B、正式总量超4223B，development-preview且formalReady=false；整角/全角色/fullSuite仍false，保存v18/报告schema1保持。详work/cn-team-switch/AENISS_NATIVE_ACCEPTANCE.md与AENISS_CAMERA_STATE.md；唯一89,386,537B临时core已精确删除，源/三测数据/脏树/证据保留。
## 2026-10-24 艾妮丝周期回血与层数查询优化已原位交付

Q125→100ms Buff126→041已沿原时间队列、Buff实例与治疗/HP账本接通：完整参考窗口10次，切出继续、满血过量、P1跨50%改变后续治疗、父到期/重施放清理正确；四弦每次治疗刷新单层10%重击增伤24秒，晚重击1804对置零411的1768，持续与移除有真实源对照。原治疗表显示周期次数，沿用原动作库/时间轴/保存格式v18。

首次原址整组三人拖动超过30秒，CPU采样定位到重复扫描静态元素表。仅在原生层查询中建立保留重复ID及顺序的来源索引，同一60秒轴核心25.960→12.441秒；动作/生命周期/显示事实/完整性/窗口五字段及四弦整个结果报告严格相同。索引后644基础、280培养、28高培养均过，三值与诊断对索引前0变化；最初机制相对Aeniss-native仅7个Q125诊断消除。完整535文件3706项中3705过、旧循环评估1例5秒超时，该整文件不改阈值单独53项全过，分阶段证据保留，fullSuiteAccepted=false。

最新候选21/21（5.7分钟）、原5186独立21/21（6.3分钟）全过，含真实四连、跨角色多选+400ms、切人、缩放滚动、独立培养与保存恢复；原址低血1440/满血390截图与四份可视源已核。原PID41100/创建身份/命令/监听、HTTP入口及5资源保持；`aeniss-heal-final-health.json` liveBrowserAccepted=true。JS924703B，总正式预算仍超4703B，属于development-preview；整角/全角色/正式ready仍false。精确清理唯一89,389,511B core与91,376,592B专用测试缓存，保留源码/三测数据/未提交改动/成功失败证据。

验收见 `work/cn-team-switch/AENISS_PERIODIC_HEAL_ACCEPTANCE.md`。当前own基础残项8目录含表现/暂缓，不是完成率；下一先核米蒂200→199的24秒雷伤Buff、frequency=-1与继承语义，再继续动作/资源形态及培养配队组合；小玉设备反馈观察者也保留。固定不攻击Boss/2米默认命中、召唤到位面向、P2统一未接和反击/位移/空中暂缓不变。

## 2026-10-24 米蒂Q增伤与Self切人继承已原位交付

200→199的24秒雷伤+20%、负频次无次数删除、Self1实际接手身份/子等级重读、原绝对到期和回切已沿原Buff/属性/拥有清理接通，原Source2回归保持。实际接手早期伤害462对置零199的390，晚期90/90；原报告显示从/到/添加者/到期，不增加编辑器或保存字段。644基础/280培养/28高培养通过，仅米蒂Q七格伤害提升与200诊断减少，其他角色与削韧/SP不变。

完整537文件3715项中3713过，两处旧断言经当前源核后两个整个文件7项补验过，原失败保留且fullSuiteAccepted=false；最新身份20项/生命周期报告34项通过。候选13与原5186独立13真实Edge全部过，含多选组拖+400ms、接手/回切、缩放滚动与保存恢复；原址截图/四份可视JSON/HTTP入口5资源已核。更新前原PID41100已不存在，原端口拒绝连接；同址恢复50312后更新/验收身份保持，健康报告明确originalProcessPreserved=false并保留absence/recovery证据。

JS gzip925331B总预算仍超5331B，仅development-preview，不改预算；整角/全角色/正式ready仍false。精确删唯一core与专用测试缓存共135,080,292B，12保护路径/100 tracked dirty保持。详work/cn-team-switch/MITI_Q_BUFF_ACCEPTANCE.md、MITI_Q_BUFF_STATE.md与miti-q-final-health.json。Goal仍active，下一完整E/Q后连段/资源形态和姬瑟贝露271伤后破绽条件；当前own7目录不是完成率，设备反馈、完整装配配队和盾结算继续，P2与既定暂缓保持。

当前动作状态补验：原Worker最终同一options的timeline→full流程验证显示来源与完整伤害；佩佩/小玉/米蒂/法兰塔0/6弦的E/Q后各8项均过，52个普通输入无缺失命中或误打断。小玉Q后实际三输入01→04→05、法兰塔6弦六次005由原资源核心选择，未写固定段数。全目录E46矩阵已从8格检查点恢复，Q46随后串行；一份临时API core保持，状态work/cn-team-switch/ACTION_STATE_MATRIX_STATE.md。只属新增实际审计范围，原5186生产字节未再次改变，整角/全角色仍false。

## 2026-10-24 全目录技能后连段完整性与Ruby性能问题

E46/Q46矩阵已逐行核23目录0/6弦组合齐全，220+214普通输入全部natural-end或complete-follow-through，0pending/缺失/误打断/未验证。具体变体/资源由原核心选，不硬套默认段数；两组完整性通过不代表所有培养配队、变体、网页或整角色验收。报告work/cn-team-switch/ACTION_STATE_MATRIX_ACCEPTANCE.md。

Ruby6当前完整18输入规划49.5/64.4秒，后续完整timeline/full也慢；原5186桌面独立真实拖入触及原30秒追加队列期限，失败/截图/trace保留并实际查看。390用例尚未执行，未把Node耗时替代网页证据。当前串行CPU采样28627供定位热点，下一最小等价优化并真实整组拖动/缩放滚动/保存恢复验收；不减段数、不放宽超时、不缩对外观察窗。此轮没有新的生产构建或RC/ZIP，原米蒂预览/恢复后的50312保持；Goal全可玩角色active，正式/整角/全角色仍false，状态RUBY_CHAIN_PERFORMANCE_STATE。

首个慢路径优化已按CPU与调用链接入：单次selector条件的多个属性读取共享该次精确Native前缀，下一selector/frame重建，原回调保留。4文件20项与280培养过；同参数/CPU采样冷启动对照57768终态，normal49.9→31.0秒、timeline86.9→54.1秒、full86.0→58.5秒，整个14MB报告严格相同。尚未足够快或做新网页验收，原5186仍米蒂版，没有构建部署优化；继续after采样热点，之后完整回归/两宽真实流程。当前所有作业终态，唯一89,414,241B临时core保持，状态RUBY_CHAIN_PERFORMANCE_STATE。

## 2026-10-24 用户纠正：动作与机制接入优先

用户问“怎么开始性能优化了，动作都接入完了吗？”。尚未全部接完；此前E/Q后23目录×0/6弦共92组、434普通输入通过，只是指定前置与培养范围，不代表全动作形态、资源循环或整角色验收。Ruby完整连段拖入超过30秒是插入性能处理的真实原因，但持续优化占用主线过久，现纠正次序。

下一按work/cn-team-switch/ALL_ROLE_CURRENT_SCENE_QUEUE.md，先接姬瑟贝露271→272的Target破绽存在条件、一次触发及全队暴伤生命周期，再补剩余条件普攻/重击、强化形态、资源耗尽与恢复、切人打断/留场及其它触发/召唤机制，继续培养/装配配队/有盾结算。先复用现有机制核来源、补接线与因果验证，再在原Workbench实际验收，不建立新页面。

性能改动和证据保留，暂缓继续采样/优化或为此发布；只在具体动作验收被实测阻塞时处理必要部分。4267对照与13080候选构建均已终态，候选未做新源码浏览器验收、未部署5186；最近原位交付仍为米蒂版本。下方/此前旧作业等待与性能优先记录均为历史。Goal全可玩角色仍active，整角/全角色完成仍false，P2统一未接与既定暂缓边界不变。

## 2026-10-24 姬瑟贝露破绽伤后增益接入源码

原actorDamage有限准入已支持属性8；271按实际Target元素40存在性注入全队272暴伤+15%、Add独立15秒。原弱点击破账本区分可消费active与free到LateUpdate参考清理前原始存在，消费仍仅一次；伤后Target与计算时Target条件共用原账本读取，不用inBreak替代。保留20ms来源参考及hostOrderObserved=false，不宣称实机宿主相位已对照。

5文件27项定向全部通过：0/6弦明确暴击样本实际伤害、不追溯触发那一击、默认不暴击HP不变、真实全队收件人/切人/15秒到期、事先消费不误触发、消费当帧可触发与无40负例。原完整Vitest95215仍运行；生产引用审计通过，原工作台新增两宽操作用例已列举14项相关组合，尚未执行。详work/cn-team-switch/GISELLE_BREAK_STATE.md及giselle-break-causal-tests.json。未更新原5186，不能称网页交付或整角/全角色完成；下一继续矩阵与原Workbench实际验收，完整动作与机制队列保持。

## 2026-10-24 姬瑟贝露破绽增益原位交付，继续重击形态

271→272已在原5186工作台交付：Target元素40存在/消费/清理、一次触发、全队暴伤15秒及不追溯本击由原机制处理。27定向、该角色280培养边界/28基础/28高培养通过；候选和原址独立各14实际Edge流程全过，两宽完整连段拖入、7动作组拖400ms、缩放滚动/保存恢复、3580ms双收件人增益/18580ms到期与窄屏横向读列均核。原PID50312/创建/命令/监听保持，入口5资源等于候选；没有新页面、RC、ZIP或常驻服务。

完整538文件3728项中3726过/2失败，两失败文件在正常宿主原断言补验15过；目录联接EPERM与表冲突最小复现的WinError5诊断保留，不记全量一次全绿，未修改源码或断言。仅本角色28格与旧对应格对照三值0变化/Q七格诊断减少，不冒充其余角色当前644重跑。详work/cn-team-switch/GISELLE_BREAK_ACCEPTANCE.md、GISELLE_BREAK_STATE.md与giselle-break-final-health.json。

专用测试缓存9文件45,688,296B已精确删，12保护路径/未提交清单在删除前后保持，唯一89,417,722B当前core保留供立即复用。JS925832B总预算超正式5832B，仅development-preview，整角/全角色/正式ready仍false。既有性能代码随该机制版本回归交付，但本批未跑Ruby18输入专项，不声称其30秒问题已实测修复，也不继续性能优化。

下一ACTION_STATE_HEAVY_REUSE：原probe工具--follow heavy已就绪，先小玉/佩佩/米蒂/法兰塔/姬瑟贝露0/6弦E/Q→重击pilot，再扩当前目录；实际control/form/完整命中由原Worker选择，未触发形态仍未验。完整条件形态、资源循环、切人尾段、其它触发/召唤、培养装配配队和同目标盾结算继续；Goal全范围active，P2与既定暂缓场景保持。

当前动作检查已实际推进：五角色E/Q各10格入口生命周期过，但Pepe42/Miti10无本体或后继伤害，不能计完整重击。当前源有Charging桥4/999循环，Miti涉及group10/16；CN现只接0/3。已补审计拒绝并实跑四格，inputLifecycleOk均true而Charging后继待核四格均ok=false；没有通过加hit或缩范围凑全绿。所有作业终态，下一按work/cn-team-switch/CHARGED_BRIDGE_NEXT_SOURCE.md与ACTION_STATE_HEAVY_STATE.md核当前OnEvent、输入派发、重叠窗口与阶段，沿原机制补实际蓄力后继，再扩目录。旧pilot的passed只表达入口检查，原件保留；原5186继续Giselle已验版本，Goal active。

## 2026-10-24 Charging4与公开重击已接源码，继续矩阵和网页

原输入状态机/桥接/主技能后继编译已接Charging4和Count Loop；不再把零命中自然结束当完整重击。原生42项、公开重击/队伍/Sif24项、模型与报告94项分阶段通过，涵盖短中满蓄、5秒循环后扣血、连续普攻与切人取消。队伍自动后继现在受下一真实输入时刻约束，修正提前生成未来射击、前缀读未来退场的时序错误，未放宽来源校验。

原Workbench新增重击持有时间字段，空白按初始来源周期末段、显式数值按动作开始计时；缓存key含时长，报告显示松开/衔接及蓄力取消。该真实保存字段使草稿升v19并保留v18读取/原记录；Project/报告schema1保持。当前迁移验证19363与Q后重击pilot76239在执行，E后五角色0/6弦10格已实际带出后继、无missing/pending；Miti两格均39次实际HP结算，Pepe两格均2次，不能与旧零命中入口检查混称。

原5186/PID50312仍Giselle验收版，本批源码尚未网页构建/交付。当前唯一core已原位重编Charging游戏逻辑，source census列11个受影响目录；下一按work/cn-team-switch/CHARGING_IMPLEMENTATION_STATE.md收现有句柄、扩当前动作与真实前端拖动/保存验收，不改Goal范围，不回到性能主线。整角/全角色/正式发布完成仍未证明。

## 2026-10-25 蓄力与持续重击候选验收，动作仍未全部接完

已回到动作/机制主线，未继续性能优化。原Charging4派发/Count Loop、佩佩与米蒂真实释放后继、显式时长及切人取消接入同一核心；有限本体含真正满蓄档时默认持续执行，修复阿比提前收招丢水包/CD、璐璐卡提前停中档丢满蓄减防。原数值与因果断言保留，未凭入口或自然结束宣称完整。

最新候选20/20真实Edge流程过，涵盖拖入重击、完整普攻、多选组拖400ms、缩放滚动/v19保存恢复与两宽报告，未更新原5186；原50312身份保持，候选临时服务已结束。2文件12项与阿比5项等定向过；初次跨版本全量541文件3757项3747过/10失败，其中8项已定向修复、卡塔露2项仍未解决，fullSuiteAccepted=false。受影响7角E后14过，Q后12过/夏儿2失败。构建通过但930628B总JS超正式10628B，只属开发候选，不压包、不新RC/ZIP。

下一先补卡塔露171的3秒Timer/标记查询与短按收盾，再补夏儿383条件事件主技能施放，随后继续强化形态/资源耗尽恢复/切人尾段/培养装配配队与盾结算。长按反击按既定暂缓边界单列；P2统一未接、固定不攻击Boss/2米/召唤参考保持。所有本轮作业终态，唯一action-state-current-core保留。详细当前继续点见work/cn-team-switch/CHARGING_IMPLEMENTATION_STATE.md，旧候选/等待状态仅为历史，Goal全可玩角色仍active，整角/全角色未完成。

## 2026-10-25 卡塔露计时与夏儿事件重击已原位交付

171一次3000ms计时/标记、无来袭受伤后监听与短按收盾清理已沿原队列接通；111拥有的510012随500ms父结束释放，独立170不被Timer释放误删。夏儿383/415按真实有/无414定弦标记由384获取事件派生10900241的index1/2，0..6弦通过，12/17次完整命中；没有把param2=5000当延迟或将未知依赖改成0。P2统一未接与既定反击/位移/空中暂缓保持。

原工作台5186已原位更新，最终原址40/40真实Edge全过，含拖入、完整普攻、多选400ms、缩放滚动、独立培养与v19保存恢复，两宽截图已实际查看。原50312创建身份/命令/监听保持，入口5资产等于候选，旧资源保留；无新页面/版本/RC/ZIP/常驻服务。kat-summer-final-health.json liveBrowserAccepted=true。

机制冻结全量543文件3773项全部过，无跳过；随后两个条件展示投影字段补丁另42定向和原址40项通过，未说补丁后再次全量一次全绿。全目录23×7弦×4常规入口=644基础格按唯一键/完整组合核齐且pending0（普攻为单次，完整连段另验）；两角560培养边界、56基础/56高培养过。当前仍开发预览：JS932671B、正式总预算超12671B，未改预算，formal/整角/全角色仍false。

详细KAT_SUMMER_CURRENT_STATE.md与KAT_SUMMER_ACCEPTANCE.md。所有本轮作业终态，唯一core保留并原位更新。Goal全可玩角色active，下一CURRENT_SCENE_NEXT_MECHANISMS.md：璐璐卡Q玩家共享冰共鸣350、寒悠悠重击炸弹480124、红宝石6弦288→408、有限动作晚松键等，继续机制/动作优先，不转去性能优化，不把当前644或40项当完整目标完成。

## 2026-10-25 玩家共享冰与寒悠悠多人炸弹已原位交付

璐璐卡Q SourcePlayer常规350沿真实UID接入原全队印记池，保留5层上限、40秒衰减及来源身份；Q自身3220ms消费不能使用3320ms才获得的新冰。真实队友早期HP143对置零来源的139，衰减后139/139，削韧与SP保持。寒悠悠480124单人原已执行，多人旧准入跳过的实际缺口已复用原Item/154回调修复；205给本地全队，006→003给切人后的实际前台，三人切第三位米砂/0、1、6弦与原六弦开场层均保留。未实现召唤仍明确pending，不用generic bound标签掩盖。

冻结源码完整546文件3791/3791，无失败/跳过/todo；候选新增8及既有42按唯一标题核50项，原5186独立50/50真Edge全部过，无失败/跳过/flaky。实际拖入、完整普攻、多选+400ms、缩放滚动、独立培养与v19保存恢复、8份可视来源及两宽截图已核；原50312创建身份/命令/监听在更新前后及最终保持，HTTP入口5资产等候选。全目录644基础格按roster×7弦×4入口齐全且pending0，相对KAT/Summer三值0变化、两角各7格诊断减少；两角560培养边界、56基础/56高培养过。普攻单次矩阵不是完整连段/全形态完成证明。

保存v19/Project1/报告1、原Workbench保持，无新页面/RC/ZIP/常驻服务。JS gzip933170B，正式总预算仍超13170B，仅development-preview，未改预算或转去压包。整角/全角色/正式ready仍false；本批全部作业终态，唯一action-state-current-core保留供继续复用。详work/cn-team-switch/PLAYER_ICE_HAN_ACCEPTANCE.md、PLAYER_ICE_HAN_STATE.md与player-ice-han-final-health.json。

下一按CURRENT_SCENE_NEXT_MECHANISMS.md、RUBY6_TRIGGER_REUSE.md补红宝石6弦288→408的阈值0准入、Self数值子实际HP后派发及真实合格印记消费/暴击收益。两组内存阈值1只登记监听，不当作修复或当前客户端通过；Tag307实际196/295/296，需确认实际事件再验。随后有限重击晚松键、其余强化形态/资源耗尽恢复/切人尾段、培养装配配队和有盾结算。Goal全可玩角色active，动作/机制优先，不继续性能优化；固定不攻击Boss/2米/默认命中、召唤到位面向、P2统一未接与既定暂缓保持。

## 2026-10-25 红宝石六弦、有限释放与周期替换已原位交付

Ruby288→408沿原工厂/实际HP后回调接通真实阈值0、10ms冷却与Self属性8/type1/3000、12秒覆盖刷新；先预验收支持再选新路径，忒拉拉原四弦穿透保持。真实Han供火、Ruby入场/E消费196后于2980/4620注入，到期14980/16620；低于6弦、无实际印记、非暴击和三人切换均有因果验证。明确暴击采样的早期普攻1580对置零408的1352、晚期271/271，削韧/SP保持，不直接照描述乘全伤。

Luluka有限重击5000ms松开时没有活动Charging窗口，且源有限本体已观测到配置结束，现明确source-release-ignored并显示实际松开时刻；9/9命中、1463HP/252削韧/SP0、5800ms自然结束与原占轴保持。循环/观察不足/有效衔接/取消和原相机/切人限制不放开。SW8000后的Pepe普通输入真实许可为10160，网页按该源窗口验收。

原火周期按198同目标共存容量1被后续效果替换的数值行为保持，新增精确supersededDamageHits及replacement因果，timeline/full/报告共用。旧入场7/7有效命中、另5跳明确被后续覆盖，不再误报打断；没有替换记录的真实漏伤仍提示。两种定弦各135deltas/135snapshots修正前后逐字段完全相同。

最终冻结源码550文件3810/3810，无失败/跳过/todo；同一候选新增8+既有50按唯一标题核58/58，原5186独立新8/8真实流程过，无失败/跳过/flaky。实际三人切换、Pepe4/Ruby3整组拖入、多选+400ms、缩放滚动、独立培养/5000ms持有与v19保存恢复、8份可视来源及原址两宽截图均核。最终644按23目录×7弦×4入口独立核齐唯一键/组合且pending0，相对上轮三值0变化、仅Ruby六弦4格诊断减少；普攻此处单次，完整形态仍另验。源机制阶段两角色560培养边界、56基础/56高培养也过。

原50312创建时间/命令/5186监听在baseline/pre/post/final保持，最终HTTP入口与5资源200且字节等候选，旧资源保留。ruby-finite-final-health.json的liveBrowserAccepted/fullSuiteAccepted/originalProcessPreserved均true。保存v19/Project1/报告1保持，无新页面/RC/ZIP或常驻服务；JS gzip933771B，正式总预算仍超13771B，仅development-preview。所有本批作业终态，唯一action-state-current-core.mjs已原位重编最终版保留。

详work/cn-team-switch/RUBY_FINITE_ACCEPTANCE.md、RUBY6_STATE.md与CURRENT_SCENE_NEXT_MECHANISMS.md。Goal全可玩角色active，整角/全角色/正式ready仍false；下一优先Ruby145自身冻结的真实时钟影响，再设备反馈/观察器与Luluka AllHero震屏，继续完整强化长连段、资源循环、切人尾段、培养装配配队和有盾结算。基础自身残项3目录6来源只用于定位，不作完成率；固定不攻击Boss/2米默认命中、召唤到位面向、P2统一未接与既定暂缓保持，不回到性能主线。

## 2026-10-25 自身冻结原位交付；动作仍未全部接完

Ruby145与Falan321 KeyFrame自身冻结已接原Q16时钟，H/入场实际时长各延长140ms，首消费按源仅延长120ms；真实命中与三值保持。Luluka054全队相机来源逐存活本地Hero记接收者与执行者，原报告明确尚未渲染画面。该批是机制/占轴修复，没有新增性能优化。

当前644基础格独立核齐，三角色840培养边界/84基础/84高培养过；候选新8+既有58唯一标题66项过，原5186独立新增8项过，8份可视来源及两张原址截图已核。原50312创建身份/命令/监听在baseline/pre/post/final保持，最终入口与5资源HTTP200、字节等候选。完整554文件3819项中3817过/2失败，两个整个失败文件7项补验过，fullSuiteAccepted=false与fullSuiteRechecksPassed=true分别保留。JS934216B超正式总预算14216B，仅development-preview，不压包，不生成新页面/RC/ZIP。

用户再次确认动作优先：尚未全部接入和验收，644包含单次普攻，不能代表完整连段/强化形态、资源循环、切人尾段、培养装配配队及盾结算。之前性能工作来自完整长链拖入超过原30秒的真实阻塞，不以此转成性能专项。先沿既有用例补红宝石六弦E后完整18输入的当前原网页流程，不用本批H后9输入或切回3输入替代；后续按CURRENT_SCENE_NEXT_MECHANISMS.md继续，纯反馈渲染后置。详KEYFRAME_CAMERA_ACCEPTANCE.md、RUBY_SELF_FREEZE_STATE.md与keyframe-camera-final-health.json。全角色目标active，整角/全角色/正式ready仍false。

随后的原址长链补验43280已终态1：初次完整18输入拖入、19动作完整状态、缩放滚动与19多选均过；失败在整组移动400ms后，第347行等待实际占轴原30000ms仍running。390因maxFailures1未执行，最终时间/命中、保存恢复与报告尚未验，不能声称长链可用或此卡顿已修复。ruby-resource-current-live-summary.json记录范围，原JSON/log/trace及实际查看的失败截图保留。无生产修改、超时放宽、性能采样或新发布包。当前所有作业终态，主线仍是剩余动作/机制接入与真实验收。

## 2026-10-25 发现并补接西芙莉雅静止普攻第2/3段（未交付）

沿原核心完成四资源角色24格E中切出检查：20实际切出、4Ruby在源镜头期间被正确拒绝。修正旧重击审计把合法Kat防御零伤误判为缺后继的问题；修改前KeyFrame版23目录×7弦×E/Q后公开重击322/322独立核齐、pending0，见action-heavy-before-sif-summary.json。这仍不证明全部变体或新代码通过。

随后真实复现Sif目录只生成1段且340ms手动A2被固定CastSkill限制拒绝。当前C#baseOnInput/inputToIndex的静止零向量选form4，已沿原桥接与实际normal权限窗口接线；第3段三枚直线弹的累计移动距离复用原position-free时钟，严格限定恒速free-space且无控制器变化，默认命中与未验证轨迹边界保持。新旧距离/Track/空间拒绝等5文件25项过，手动0/340/740ms三段已过，实际skill/form为01/0→02/4→03/4、1/2/6命中、918HP/203削韧/SP0；不是只有入口自然结束。

现仅原位更新Sif1→3、Ruby22→23、Falan11→14静止图上界与序号映射，其余缓存内容深等；23生成定义与全局roster核齐，缓存语义一致，保留101003旧evidence路径差异及小玉10101003/form1原有静态missingTargets，三个本批变动角色无新增来源缺口。原5186仍上批KeyFrame版，唯一core尚未重编，新公开入口/网页/完整回归仍未验。56839新Sif7项及旧Sif长窗两个整文件已终态0、11/11过；之后按SIF_STANDING_NORMAL_STATE.md继续当前矩阵、构建/完整测试和原Workbench两宽实际拖动保存恢复。Goal全部可玩角色active，完整资源循环/切人尾段/培养装配配队/盾结算仍继续，不转性能专项，不新页面/RC/ZIP。

## 2026-10-25 Sif静止三段已原位交付，完整回归继续

原5186已经更新：最终候选10/10、原址独立新4/4真实Edge全部过，0/6弦×两宽公开拖入三段、4动作组移400ms、缩放滚动/v19保存恢复及实际01/0→02/4→03/4均核，候选与原址两宽轴图已实看。原50312创建身份/命令/监听在baseline/pre/post/final保持，最终入口及5资源HTTP200且等候选。sif-standing-final-health.json liveBrowserAccepted/originalProcessPreserved=true，无新页面/RC/ZIP。

本批644/644基础唯一格、18/18完整连段共124次输入通过，三值对前批保持。发现Sif E七格将实际PlayEffect当成召唤机制未接的诊断误报，已用实际actionType7及明确表现/无数值标记修正，来源仍保留；末次七弦补验7/7、330delta/330snapshots/全部主生命周期/三值与修改前及关闭表现反事实完全相同。最终定向3文件14项过，含最高培养三段配置12/1/1而实际伤害继承父普攻12级；较早25和11项有重叠不相加。644位于最后纯表现分类补丁前，最终7格另验，不包装成同次全量。

最终候选与普通build/imports通过，gzip934943B、正式总预算超14943B，仅开发预览，不压包、不放宽预算。当前唯一18366完整Vitest正在正常宿主跑，sif-standing-full-tests.json/log；fullSuiteAccepted=false直至收实际结果。源码/core/缓存冻结，先收原句柄，避免并跑和重启。详SIF_STANDING_NORMAL_ACCEPTANCE/STATE。之后继续剩余强化/资源循环/切人尾段、培养装配配队与盾结算，小玉静态form1/反馈观察器和Ruby19动作组移超时仍保留；Goal全可玩角色active，整角/全角色/正式ready未证明。

## 2026-10-25 完整回归已收口，核实Ruby切回21输入与网页阻塞

18366终态1：557文件3836项，3830通过/6失败，无pending/todo，原报告保留。三个原5000ms超时文件原阈值整文件27/27补验过；Sif空间旧断言改为更强的20m→0阈值反事实（5弹停止1580→1060ms，HP/delta/snapshot不变、无假pose、Pepe无参考仍拒绝），1/1补验过。Ruby5/6弦两个数值用例的旧3段断言漏掉了保留弹药，现完整21输入、18次扣层、原生Cast窗口、全部replay hit keys、DOT5跳与所有旧数值/来源断言2/2过；所有原失败文件分阶段30/30补验通过，fullSuiteRechecksPassed=true，fullSuiteAccepted仍false，不包装成同次全绿。

Ruby21输入是3近战后接18次射击；411/412在2400ms入场已18层，切回15000ms仍保留，随后同步逐次18→0，不能双算36发。实际完整API三阶段耗时约256秒，故扩展后的数值用例测试预算420秒；原网页ready30秒与三个原5秒均未改。生产源码/core/原5186没有本轮新改动，不为夹具修正重建或发布。

96359原址grade5桌面真实验证在首次拖入21输入时，生成队列原30秒仍1，尚未到30动作组移/保存；失败截图已实看、trace保留。71075仅对这个原Worker normal-chain调用单次采样并终态，45.8秒中42秒编译，selector读取下NativeLayerState重建占采样约18.7秒，六个计划/资源字段与非采样完全一致。没有改性能源码。下一只围绕该已接入动作的实际网页阻塞读依赖复用并最小修复，见RUBY_RETURN_PLAN_BLOCKER.md；已有prefix WeakMap和selector起始帧求值均已核，不重复加无效缓存/错误改生命周期。全部旧作业终态，Goal全可玩角色active，角色完整/全角色/正式ready仍未证明。

## 2026-10-25 用户纠偏：动作未接完，恢复动作主线

当前23目录×7弦×四基础入口644格包含单次普攻，不代表全部动作；18个完整连段切片也不能替代所有强化形态、资源耗尽与恢复、切人留场尾段、培养装配配队和同目标盾结算。小玉10101003/form1仍是单列的静态来源缺口，不据此推定实际漏伤。P2统一未接、反击/玩家位移/空中暂缓保持。

此前性能工作起因是Ruby完整21输入生成/组移的原30秒实际网页失败，但用户再次指出主次，下一先补剩余动作与机制。原生前缀标量缓存试改未发布，已默认关闭，仅nativePrefixReadCache:true显式诊断；2文件14项初步通过不证明完整等价或网页通过。原5186仍Sif已交付版，本轮不构建/发布或继续性能采样，原失败证据保留。当前状态以work/cn-team-switch/STATE.md顶部为准。

## 2026-10-25 连续动作与资源恢复：原址8流程通过，扩全角色

本批新增的是未覆盖分支的验收证据：小玉Q后3强化＋3强化＋5普通三套，法兰塔E/Q后六弦资源6→0再恢复普通起手（零弦对照7＋7），六个非重复核心场景76次普通输入均有实际命中、无漏伤/pending。原5186小玉Q与法兰塔E的0/6弦×1440/390八条真实流程分两次2/2、6/6全过，完整拖入/原始输入全组+400/缩放滚动/保存恢复与实际形态、资源均核；法兰塔Q此次仅核心验证。四张代表性轴图已逐张查看、八份可视JSON已核。

原50312创建身份/命令/监听与HTTP200入口保持；收尾PS自动日期解析误判的false原件保留，已用原始JSON逐字段精确比较修正。仅审计/e2e/证据记录变更，无新机制/页面/构建/RC/ZIP；缓存试改默认关闭，不转性能。本批没有完整Vitest重跑，wholeCharacterAccepted/wholeRosterAccepted/formalReady仍false。详work/cn-team-switch/RESOURCE_RECOVERY_ACCEPTANCE.md、resource-recovery-evidence-review.json。

当前唯一92752沿原API串行扩全23目录×0/6弦的E/Q后两套完整普攻，各46格；同版已验E2/Q4作为恢复起点，不重复算。先收原句柄及同名前缀JSON/log，不覆盖core或并跑浏览器。下一按真实失败补动作，静态形态索引候选仅待核（FORM_INDEX_NATIVE_NEXT.md），培养/装配/配队与盾等完整目标仍继续。

## 2026-10-25 芃芃共享回能与璐璐卡连续普攻：已交付原工作台

本批沿原核心补接芃芃101007225的本地队伍ShareAll：源只抽一次准入样本，保持源/执行者身份，各接收者独立封顶；满能量来源不吞掉队友回能。璐璐卡六弦Q后第二套10800202的真实原生slot0不再被当成缺失；只在完整来源证明未占基础/潜在动态槽时保留0。已验水柱后01/02/03与slot1/1/0/0，旧提前取消顺序保持。原复盘新增共享与结束事件来源详情，保存格式保持。

最终API受影响11格、108次普攻输入全部通过：璐璐卡全部七弦，芃芃E/Q后0/6弦；Q后芃芃新增本人4SP，伤害/削韧保持。最终完整回归559文件/3844项一次全部通过，0失败/跳过；较早绑定10/10与相关10文件52项不能再累计。默认/候选构建、引用检查通过；候选936483B gzip，正式总预算仍超16483B，保持开发预览。

候选新增8＋小玉/法兰塔旧2回归共10项全部通过；随后只强化e2e摘要定位、窄屏真实水平滚动，另补芃芃窄屏与旧艾妮丝周期回血2项通过，其中1项与主10重复。13:48北京时间已原位更新原5186；原址独立11项一次全部通过，覆盖两宽、连续拖入、全组移动、缩放滚动、保存恢复及实际复盘数值。原PID50312/创建时间/命令保持，入口与5资源等候选，旧入口及资源保留，没有新前端、RC或ZIP。候选5/原址4张代表截图已逐张查看，所有新机制可视来源JSON已核；证据索引work/cn-team-switch/continuous-sp-slot-verification.json、continuous-sp-slot-final-health.json、CONTINUOUS_SP_SLOT_STATE.md。

本批所有作业终态，无待轮询句柄。当前状态见work/cn-team-switch/STATE.md；下一继续BUFF_CHILD_NEXT.md记录的法兰塔owned暴伤/Source继承与艾妮丝普攻子弹Buff治疗。已复用当前客户端与现有队列完成来源调查，尚未接入；其它条件动作与培养装配矩阵仍未全覆盖，全角色目标active、未完成。原生前缀缓存仍默认关闭，不转性能专项。

## 2026-10-25 法兰塔owned暴伤与艾妮丝普攻回血：原工作台验收通过

当前公开E后两套基线4格/39次普攻确认054/117子效果缺失；已有真实红例。现沿原属性/治疗/元素队列补了法兰塔Source2子属性的叠层、继承及真正来源离场后的接收者元素阶段清除；受控原生暴击样本对照证明059影响HP，实际切人后小玉E为2378，取消来源清理的反例错误保留到2501，削韧/命中身份保持。默认非暴击参考未改变。

艾妮丝普通第三段7次117→009已接原Owner；低血第一被动使第一套每次8、下一套在周期移除后每次6，满血记录过量治疗且仍触发四弦AfterHeal。共存Buff不再偶然依赖队伍是否包含额外回血球来源。0/6弦的等级100/突破12及全星赋节点四格已验；7500ms切人后的存活尾弹仍给原角色回血，Worker时间轴明确complete-follow-through，无漏伤，完整报告模式和显示模式分开核对。

原API无消费者时已在原路径重编，37个导出保持。65015已终态0，两角色0..6弦、E/Q后两套28/28，268次普通输入；新review逐完整报告核316个父应用/316个子效果，无相关未接、漏伤或pending，E下0/6弦前后原三值保持。证据work/cn-team-switch/buff-child-api-review.json。45229默认/候选构建及引用检查通过，候选937099B gzip、原总预算仍超17099B。

29794完整Vitest561文件/3860项一次全过，0失败/跳过；新增11项领域、4项生命周期和报告35项全部包含在该全量中，不再累计早期分段次数。候选90589与原址14166各13/13独立一次通过，覆盖新8项与旧5回归，全部实际拖入、组移400、缩放滚动、保存恢复、切人/尾弹及复盘来源。候选4/原址4张代表图逐张查看，16份新可视来源JSON复核通过。

15:46北京时间已原位更新原5186，原PID50312及创建时间/命令保持，入口与5资源再次等候选，旧入口/资源保留，没有新前端、RC或ZIP。补做同一低血/四弦满血双人轴的Node/网页比对，14次治疗逐字段一致；收尾脚本曾错误套用未切人轴的8080常量，原回执保留，按同输入确认8100后只修审计预期，生产源码和浏览器测试未改。直接CIL还核实ExitBattleField由战斗退场完成发送，见BUFF_CHILD_SOURCE_ORDER.md。

最终索引work/cn-team-switch/buff-child-verification.json、buff-child-final-health.json、BUFF_CHILD_STATE.md。所有本批任务终态，无待轮询句柄；fullSuiteAccepted/liveBrowserAccepted=true，wholeCharacterAccepted/wholeRosterAccepted/releaseBudgetPassed仍false。下一先用当前核心刷新全角色真实缺口，继续剩余条件动作与培养/装配/盾等覆盖；全角色目标保持active，不把本批28格或局部网页验收当全目标完成。
## 2026-10-25 法兰塔入场追击条件与切回资源：已原位交付

四角E→Q→连段→切出/队友E/切回试跑揭示法兰塔六弦第二套普攻被过期的未知111001125阻塞。已核当前C#和decoded245，补400ms Source伤后监听、目标111001111存在条件及真实可打断槽[1,2]；原未知状态检查保留，缺目标状态继续拒绝。导出闭包同步支持condition10的数值元素ID引用，避免新客户端重复漏导。补字段及定义不向Boss预置任何标记，不开启第二被动。

真实长轴13次普通输入（6强化＋7普通）已由同一API完整结算/显示模式核齐，无缺伤、pending或相关自身未接。但该18原始输入轴的timeline约63.6s，不能记作原30秒网页验收通过。另已完整验短返场/强化到期轴：E、双切人、米砂E及3次源技能输入，553资源6→5→4→0；第三次仍为11100105收尾，不误称普通01。

相关正常宿主3文件49项全过，最后角色列小修的报告组件36项另过；Python闭包6项过。默认构建/最终候选构建/生产引用检查通过，JS937795B总预算仍超17795B，保持开发预览。最终候选与原5186独立各6条真实Edge流程均一次通过，覆盖新增两宽及旧法兰塔/艾妮丝/芃芃/璐璐卡，实际拖入、多选移动400ms、缩放滚动、保存重载和复盘源记录均核。4张最终代表截图已实看、4份新增候选/原址可视JSON逐字段复核；初轮截图发现的角色列target误选已修，原失败和旧候选保留。

18:30北京时间原位更新5186；原PID50312、创建时间/命令/监听保持，入口及5资源等于最终候选，旧入口/资源保留，无新前端、RC或ZIP。本批尚未做完整Vitest，不能把49相关或旧3860写成完整新全绿。全角色目标仍active、整角/全角色未完成，当前接续见work/cn-team-switch/STATE.md；下一复用唯一API核23角色六弦自动入退场自身残项，然后按真实失败接线。

## 2026-10-25 空轴星携与三角色友方Buff：原址验收完成

继续全角色时发现空轴只切人到无入场技角色，会漏掉就绪的原角色退场星携；现让队伍空前缀沿原共享世界/退出图推进，未添加假普攻或第二算法。也修复两星临者/艾妮丝友方V2错误进入Boss账本，按当前真实50×4×50 Box与在场胶囊接收；保留Own光印记与原InjectOnce语义，source技能等级参数、Source/Self继承、互斥较晚截止与owned子项回收均接原队列。原区域/属性复盘可见实际接收者与结束，Project1/Draft19/报告1保持。

最终同一API入退场23＋23均有实际动作证明，基础0/6弦184、三角色高培养0/6弦6全部过。17项相关机制与37项报告过。完整563文件3875项首跑3873通过、2旧固定Light伤害断言失败，0跳过；新增独立星携加攻置零确证新47/30、去加攻回旧42/27，技能0/时点/hit不变，更新预期后整个5项失败文件正常宿主过，生产未改。保留原失败，不宣称一次全绿；分阶段回归覆盖接受而fullSuiteAccepted仍false。

候选与原5186独立各14/14真实流程一次通过，含新纯切人/合法无技能/CD跳过/友方Buff两宽8及旧6回归，实际拖入、多选移动400ms、缩放滚动、保存恢复和数值来源均核；16份新可视JSON、8张代表截图复核。21:45左右原位更新，原50312/创建身份/命令/监听保持，入口5资源及4当前角色JSON共9HTTP资产等最终候选，旧入口/资产保留，无新前端、RC/ZIP。JS939659B总预算仍超19659B，内部开发预览。

新验收索引work/cn-team-switch/IDLE_FRIENDLY_ACCEPTANCE.md、idle-friendly-verification.json和idle-friendly-final-health.json。全部本批作业终态，无待轮询句柄；全角色Goal active且未完成。下一优先FRIENDLY_COMBAT_ENTITY_NEXT.md的战斗召唤实体友方属性接收，当前真实混合场景仍明确拒绝，不把Hero接线称全配队完成；小玉反馈及长轴前端等既有缺口保持。
## 2026-10-25 Native Enemy召唤物友方属性：原工作台验收通过

璐璐卡310283实例复用现有Target状态机接收两种星临者/艾妮丝的友方加攻；原Enemy出生继承不变，在真实非快照命中时从本实例属性桶读取，不反向改Owner面板。原报告区域/属性表显示实际召唤接收者及到期，保持原工作台和保存结构。复用取舍及当前DLL来源见work/cn-team-switch/ENTITY_FRIENDLY_REUSE.md。

最终相关5文件67项正常宿主通过，完整Vitest一次563文件3879/3879，0失败/跳过，1871.92秒；原沙盒报告组件缓存EPERM未收集的失败保留。三来源/两定弦端点/两培养端点及销毁/弹体跨界矩阵最终14/14，保留初轮10正例和艾妮丝4例同帧审计错误，按真实time/path重验后四格过，生产未迁就断言。API仅在唯一原路径原位重编。

最终候选与原5186独立各18/18真实流程一次通过、0失败/跳过/重试；候选另2/2窄屏滚轮，原址两次wheel查看中间属性效果及末端结果。真实拖入、组移400ms、缩放滚动、保存恢复和来源均核，24份可视JSON与12张最终代表/滚轮截图复核。默认/候选/引用过，23:32左右原位更新原5186，原50312/创建时间/命令保持；入口5初始资源及5当前源JSON共10HTTP资产等候选，旧入口资源保留，无新前端或发布包。JS941613B，总量仍超21613B，仅内部开发预览。

索引work/cn-team-switch/ENTITY_FRIENDLY_ACCEPTANCE.md、entity-friendly-verification.json、entity-friendly-final-health.json。全部本批作业已终态，无待轮询句柄；全角色目标active。下一真实红例为岚E→切星临者→切米砂的Coffin友方属性未接，coffin-friendly-first-red.json/log；已核当前Box/注册/继承与原Item后续属性计算，继续补接收和死亡技窗口。整角色/全角色仍未完成，既定P2与暂缓项保持。

## 2026-10-26 兰香子棺材友方属性与真正释放：原址通过

沿原Native Buff/属性与Item出生继承补接棺材的友方加攻，按当前注册Box及静止平地的全部来源查点候选确定接触，保留导航/骨骼/宿主未实测边界。死亡技开始仍可接收，真正释放时清根与子属性；重召不清新实例继承。报告新增死亡技/实际退场分列，保持原工作台与Project1/Draft19/报告1。

三来源/0与6弦/默认与最高培养及释放后/弹体边界最终14/14（首轮13＋同一生产源码下修正取样时点后1，原无样本失败保留）；另死亡技21120接收、21100死亡技开始/21260释放清理，以及出生前继承/容量替换均过。相关9文件80/80，完整一次564文件3885/3885、0失败/跳过、1827.50秒；默认/候选/引用检查过。

候选与原5186独立各23/23实际流程一次通过，0失败/跳过/重试；新4与原19含拖入、组移400、缩放滚动、保存恢复，窄屏真实wheel查看属性及释放时点。32源JSON与14代表/滚轮图复核。01:15左右原位更新，原50312身份保持，入口/5初始资源/6当前JSON共11HTTP资产等候选，旧资源保留，无新前端或发布包；JS943210B总预算仍超23210B，仅内部预览。

验收索引work/cn-team-switch/COFFIN_FRIENDLY_ACCEPTANCE.md、coffin-friendly-verification.json、coffin-friendly-final-health.json。全部本批句柄终态、原API无消费者，全角色目标active。下一已运行的兰香子/璐璐卡/米砂实轴出现治疗Item与棺材共存但只记录Hero治疗/暴伤，待继续核当前Ally过滤/HP与受控暴击后果，不将其直接称作实机漏伤；见FRIENDLY_ITEM_TARGETS_NEXT.md。P2及既定暂缓保持，整角/全角色仍false。

## 2026-10-26 施法Item友方NPC接收：本批原址与完整回归通过

璐璐卡退场治疗Item沿原Native范围查询、Buff与治疗公式接收真实Coffin/Enemy实例，保留Item施加者、Owner来源和拥有技能等级，记录满血封顶、过量治疗、覆盖刷新及真正释放清理。第一被动暴伤20%与六弦30%按实际skillSystem/源条件区分，第二被动仍统一未接；不把NPC接收转成Owner回能。小精灵当前预制体确实无注册碰撞体，原生也不补Item默认胶囊，现沿原查询明确排除；实际切入后释放E可正常继续自主出伤。Project1/Draft19/报告1保持，原报告展示接收者及因果来源。

16格两类NPC/四定弦/两培养数值置零对照、相关五文件66项、默认/候选构建与生产引用通过，最终候选与原址各33/33、各26可视来源/8代表图通过。03:33左右原位更新原5186，原50312身份在最终复核仍保持，12HTTP资产等候选、旧入口/资源保留，JS946497B，总预算超26497B，仅内部开发预览。原址首轮30过/1浏览器ERR_NO_BUFFER_SPACE/2未跑，trace同模块此前四次200，模块/JSON/两级依赖独立HTTP字节全等候选；未改源码、超时或服务，新浏览器最终33全过，原失败保留，不写首轮一次全绿或推断内存泄漏已修。

最终完整565文件3895/3895、0失败/跳过、1829.58秒通过，work/cn-team-switch/friendly-item-final-full-tests.json/log包含新增两条Elf域、一条几何及NPC报告JSON往返读取断言；旧3892项before-elf另存。另发现公开client:simulate入口因报告的Vite导入不能直接被Node解析而启动失败，现只把同一报告纳入CLI原临时bundle；公开help和真实三人Coffin/双人Enemy两轴通过，伤害、治疗、属性、出生快照和来源逐字段等原API参考，新临时核心残留0，未改核心/报告算法或再建前端。

验收索引work/cn-team-switch/FRIENDLY_ITEM_ACCEPTANCE.md、friendly-item-verification.json、friendly-item-final-health.json、headless-cli-verification.json。52983/69528及本批其余运行句柄均终态；下一沿REMAINING_ACTION_REUSE.md补19个未覆盖E/Q→两套普攻→切出/队友E/切回，不以旧92基础格替代。全角色目标active，整角/全角色false；当前状态见FRIENDLY_ITEM_STATE.md。

## 2026-10-26 佩佩目标计时追击与原报告

全角色E/Q→完整普攻→切出/队友E/切回→完整普攻的默认培养基线，现已补齐六弦23格、零弦23格的生命周期执行；46格执行通过不等于全机制完成。最后补入红宝石103002零弦两套各12输入、各42次命中/5382普攻伤害，切出21640、切回27360，相关残项0。旧进度误称103002为卡翎，名称已按当前名录纠正，实际ID/输入/数据一直为红宝石，原kat文件前缀保留以便复核。新实际缺口为佩佩零弦回场普攻4的101008023目标计时父，原先没有生成其101008022四次追击。

当前已沿原Owner时钟提取共用strict/f32/Q16循环，目标状态/源序队列和原damage packet准入、等级、削韧、回能共用，四次达到原计数上限后清父，已执行瞬时伤害保留。原报告新增目标周期追击表，实际hitKey连接伤害、扣血、削韧、回能及等级，不另建计算或页面。真实固定轴追击共528扣血/100削韧，参数置零对照只余最低伤害4；有限寿命阻止后续追击。以上为固定场景及当前测试培养结果，不是统一倍率。

相关七文件80项、最终候选7条和原5186独立7条真实操作通过，四份来源及桌面/窄屏截图已复核。原5186已原位更新，原PID50312身份和13HTTP资产等候选；原入口和资源保留，无RC/ZIP。JS948540B超总预算28540B，仅内部开发预览。当前批完整回归32116仍待，Project1/Draft19/报告1保持。六种0/6弦显式Down/Press对照已核，短释放能走42→01、完整蓄力走42→43；不把普通46无伤控制当完整出伤。初始参考数值盾/次数盾的追击独立三值已过，未来护盾事件在中间预览被过早拒绝的新边界待修。接续见TARGET_TIME_DAMAGE_STATE.md、FUTURE_SHIELD_PREVIEW_STATE.md；整角/全角色false。

## 2026-10-26 未来护盾预览范围修复：原址通过

上一023版完整32116已终态，566文件3899项全部通过。其后修复未来盾事件在中间短观察时被过早拒绝：只建立本次可见事件副本，保留原合同及最终严格校验。真实Pepe轴、早期不提前挡伤及最终越界拒绝的最终23相关通过；同一API四类明确合成参考敌方盾及其移除/Cover通过，三值与来源保持，不称当前Boss实机盾。

最终候选/原5186独立各7/7实际流程通过，四份来源与桌面/窄屏截图已复核；原50312身份、入口和13HTTP资产保持，旧资源保留，无新发布包。JS948606B仍超正式总量28606B，内部预览。最新本六行修复未再跑完整，验证范围单独记录，不把旧3899当新3903通过；Project1/Draft19/报告1保持。

验收索引work/cn-team-switch/FUTURE_SHIELD_PREVIEW_ACCEPTANCE.md、future-shield-preview-verification.json、future-shield-preview-final-health.json。当前本批运行句柄全部终态；全23目标active，下一继续Pepe46纯无伤控制早停分类与A→短H的原工作台验收，再推进其余培养/装配/长轴。23×0/6连续执行46格不等于全动作/全角色已验收，固定场景/P2/暂缓边界保持。

## 2026-10-26 佩佩纯控制结束及短按：原址通过

源限定的单一完整None/Interrupt桥才附控制标记，真实停止且0期望/0实际/无pending时，原轴显示“控制结束”；其它零伤Buff/召唤准备、未知来源和载荷继续原判断。默认A手势未改，未把本项当默认一键完整普攻。

真实0/6弦红例2已修，最终六文件45/45；候选/原5186独立各11/11，其中新增四条均实际拖入A→0ms短H、组移400、缩放滚动、保存恢复，控制20ms/实际1.90625px、后继正常出伤。八份新来源与候选/原址各四张代表图复核；原50312创建身份/命令保持，入口与13HTTP资产等候选，旧入口资源保留，无新发布包。默认/候选/引用与API53导出保持，JS948882B仅内部预览。

本批完整回归未重跑，不把两小修前566/3899写成最新全绿；Project1/Draft19/报告1不变。索引work/cn-team-switch/PEPE_CONTROL_END_ACCEPTANCE.md、pepe-control-ended-verification.json及final-health。当前本批所有作业已终态，目标仍全23/当前场景，整角/全角色false；后续继续以已有644基础与46连续场景定位未覆盖的中间定弦/条件分支及培养装配，不盲目重复已完成链。

## 2026-10-26 当前来源世界时钟：机制接线与候选验收

继续全角色动作/机制时，实际重叠轴发现大招和入场技的Cull倍率尚未传入多个原生时钟。现沿同一共享循环与当前DLL优先桶/匹配/曲线规则，补Owner/Target元素、弹体、Native与普通Item播放器、召唤寿命、公共印记/火周期/光再装填、击破恢复和变招持续时间；技能CD保持客户端raw delta。切人小精灵立即消失和既定P2/反击/玩家位移/空中暂缓不变。

真实艾妮丝N3弹体1440出生→切寒悠悠Q1480至4000，延后4860/4880保留7击；西芙E→Q5000至7220，小精灵8000恢复自主伤害；红宝石E的4秒变招因Q暂停，4060→5960。Source-derived阶段红例、首次失败、对照及修正均保留；最终五文件64/64含JSON往返和伪造来源拒绝，前面各批结果有重叠不能累加。Coffin入场Cull后的回能、减防期限和召唤寿命按各自时间域修订。

原报告新增“演出与战斗计时”，保存模型及报告版本保持；未再建前端或发布包。当前默认/候选构建进行中，新增8条真实拖入/组移400/缩放滚动/保存恢复仅完成枚举，完整/网页和原5186更新仍待。原5186及唯一API缓存尚为旧Pepe控制版，不拿旧缓存当本次结果。接续看work/cn-team-switch/CULL_WORLD_CLOCK_STATE.md；全角色目标active，整角/全角色未完成。

## 2026-10-26 世界时钟批次：已更新原工作台

当前大招／入场技 Cull 已沿同一核心接通元素、弹体、主／独立／Item 播放器、召唤寿命与恢复球、印记和光追加、技能变体持续时间及击破恢复；CD 继续原始时间。实际延时、归属和伤害资源沿原报告可见，未更换工作台。边界仍为固定 Boss 2 米不攻击、默认命中，P2 统一未接，既定暂缓项保持。

分批整仓 **568 文件3928 项零失败／跳过**，生产源码在分批间未改；原超时及旧时点失败均留证，不称单条完整命令全绿。红宝石五／六弦 21 输入原420s预算及默认并发已约341／363s通过；时钟快照小修严格保持动作／命中／资源。最终候选与原5186独立各 **21/21** 实际拖拽、组移400、缩放滚动、保存重载通过，两轮各21源与20代表图复核；HTTP124资源含当前全部代码及23角色源JSON等候选。

原PID50312、创建及命令保持，原位替换入口、旧资源保留，唯一API53导出保持，无新前端／发布包。JS955195B仍超正式总预算，仅内部预览。Cua可选直控内核初始化失败，不能称额外原生窗口响应已验。验收见work/cn-team-switch/CULL_WORLD_CLOCK_ACCEPTANCE.md、verification和final-health。全23目标active，默认佩佩A完整手势、新时钟连续培养组合和红宝石原网页30s仍待；完整角色／全名录未验收。

## 2026-10-26 佩佩强化普攻四段与独立输入意图：原址通过

E后公开普攻一次拖入四段，后续Press沿原Heavy桥与Charging实际选择42/form0至3→01至04；普通伤害完整衔接，第二段不误标强化。normalInputMode独立保存，复制/粘贴/片段/文件不依赖分组保留，Project1/Draft19/报告1可选字段兼容。

当前17文件167项、正式CLI1真实序列化八组输出与唯一API精确相同；候选与原5186独立各12/12、各源12和实看14图通过，最终124 HTTP资产（全当前JS/CSS与23角色源JSON）等候选/实际目录。原50312/创建/命令保持，旧入口/资源保留，无新前端或发布包。JS959081B，总预算仍超39081B，内部预览。

最新四段未再跑整仓，570/3941分批只属首击阶段；原Ruby6/420秒超时和孤立原例331秒通过的真实记录保留。验收见work/cn-team-switch/PEPE_NORMAL_CHAIN_ACCEPTANCE.md及pepe-normal-chain-verification.json。全23目标active/整角色全角色false，P2与既定暂缓不变；继续寒悠悠二弦/红宝石四弦实际替换和其余培养。

## 2026-10-27 中间弦双充能与末音晶石驱散：原址通过

寒悠悠二弦/红宝石四弦最高基础培养的双充能消耗、耗尽拒绝、逐层/回满边界、移动与保存恢复补验完成，先前3文件10项及原址四流程见MID_GRADE_CHARGE_ACCEPTANCE.md。23人二/四弦184单动作通过仅属于该修订前的指定培养单输入，不升级全机制或本次整仓。

实际E→窗口内A取得末音六弦晶石后，Q8560ms应清372而原8580ms仍有超限强度+200，真实红例已留证。按当前2451868 AllLayer规则最小支持叠加属性清除，原报告记录同一事件的时间/接收者/移除属性；一层、两层、同帧顺序及JSON重放均通过。

最终7文件82项全部通过；候选和原5186独立各10/10、各8份来源与实看14图复核。实际拖入、连续动作、多选移400ms、缩放滚动、保存重载及原双充能/Q减冷却均过；94个HTTP资源含候选全部JS/CSS及23角色源JSON等候选/原址文件。原50312/创建/命令保持，唯一API原位53导出/89602536B，旧入口和资源保留，无新前端或发布包。

同批收尾修复属性标签未清导致后续空驱散重复展示移除的问题，真实named红例保留。上述7/82与两轮10/10均已按final2末次修订重验，两轮新来源/14图及原进程/HTTP再次核齐，first-*保留首次成功；未拿旧源码结果代替末次版本。

见work/cn-team-switch/MOYIN_CRYSTAL_DISPEL_ACCEPTANCE.md及moyin-crystal-dispel-verification.json/final-health.json。当前JS959158B超正式总预算39158B，只作内部开发预览；本次未重跑整仓，fullSuiteAccepted=false。仍是固定Boss2米不攻击/默认命中、P2统一未接和既定暂缓；全23目标active，完整角色/全角色未验收。继续剩余条件动作、连续切人与培养组合。

## 2026-10-27 当前中间弦完整连续轴与报告：Cold2原址过、Ruby4核心过

寒悠悠二弦/米砂二弦100级12星赋当前全节点，E/Q后两套5输入、切出/队友E/切回，共28次普通正伤/15382、四个等级11炸弹各4命中；当前43/原12有效11与新Worker JSON恢复完全相同。源槽201退出22实际自动释放，无203入场槽正确跳过。

原报告改为标准动作名/风味小字，并用已有actionCompletions区分完整衔接、保留尾段、真实漏伤、待确认、蓄力取消和控制结束，原始记录/数值/保存版本保持。最终44项组件回归、默认/候选/引用检查过，候选/原5186独立各2/2、各源2/实看8张可读图、94HTTP资产核齐；实际两次一拖五、多选15动作移400/缩放滚动/保存恢复/28HP事件均过。原50312/创建/命令、唯一API89602536B/53保持，无新前端或发布包，旧入口/资源保留。当前JS959626B仍超正式总预算39626B，内部预览，非本次整仓全绿或隔离性能验收。

红宝石四弦原41输入的10万HP场景在回场技31500ms扣尽，第二套被HP上限截为0，严格审计失败保留；未缩链或删除0。另用同场景本地100万HP、同培养/窗口补验，两套18各66正伤/52526，总HP159770、411/412各两次18→0、30800入场补18，新Worker JSON恢复逐字段相同，严格review过。Ruby4完整41输入网页及原30秒门槛仍待，不拿核心替代网页。

接续及证据见work/cn-team-switch/CURRENT_MID_CHAIN_ACCEPTANCE.md与CURRENT_MID_CHAIN_STATE.md；P2/既定暂缓保持，全23Goal active，完整角色/全角色未完成。

## 2026-10-27 忒拉拉派生重击逐击治疗：已更新原工作台

真实E→H原有16次108001192自身治疗全部未处理。现沿原治疗管线接KeyFrame命中Own和Self ATK动态百分比/额外值；低血回血、满血过量、79%越过80%后定弦一7020ms增攻、6600切人仅保留前6治疗、100级12星赋/有效技能12均有实证，所有P2仍未接。原两人伤害5157/削韧327/回能0和主生命周期保持，新Worker JSON重放完全相同。

最终7文件43项过；候选与原5186独立各4条真实网页过，覆盖自疗及旧四弦重击的两宽拖入、组移400、缩放横滚、保存恢复与报告。两轮各2份新来源/实看8张视口图；94 HTTP资产含全部当前JS/CSS及23份角色源JSON等候选/原目录。原50312创建身份/命令保持，唯一API原位53导出，旧入口资源保留，无新前端或发布包。

隔离预览请求超时、旧四弦1.02秒断言失败均保留；Q源Cull使其为2.52秒，只修旧断言后重验，未改生产时钟或放宽等待。JS960113B仍超正式总预算40113B，内部预览；本次未跑整仓。详work/cn-team-switch/TERARA_HEAVY_HEAL_ACCEPTANCE.md及final-health/verification。

全23目标继续、整角/全角色false。下一派生重击不同松手与后继动作，再其它条件及培养装配配队/盾组合；性能支线停止、诊断默认关闭，不回到Ruby性能主线。

## 2026-10-27 忒拉拉派生重击松手形态：已更新原工作台

公开H的时长原未交给计时派生的Charging播放器，200/1000等输入仍打完整长按。现沿原Charging/语义组保持原输入起点、只派一次松手；E/Q后200ms进入form3、1000ms进入form2，参考占轴3440/4540ms、治疗0/9。窗口边界、后继普攻/Q、切人取消、高培养及新Worker完整JSON同值均有证据。

显示事实使用实际所选prefix packets，保留已发出的独立尾段及真实漏包/未知。报告派生段显示松手衔接，整个组自然完成时公开起手行显示完整衔接；原生命周期帧数/原因不改。首候选8操作通过仍有根标签待确认的视觉问题，红例与first图保留，末次已补断言重验。

相关8文件100个不同用例分批通过；最终候选/原5186独立各8/8，包括时长两档两宽后的一键完整五段、7动作组移400、缩放横滚、保存恢复及旧自疗/四弦回归。两轮各4份新来源/实看8张代表图；94HTTP资源含全部候选JS/CSS与23角色源JSON等原址。原50312创建身份/命令保持，API原位53导出/89608220B，无新页面/发布包，旧资源保留。

见work/cn-team-switch/TERARA_RELEASE_ACCEPTANCE.md与final-health/verification。本次整仓false，JS960599B总预算超40599B仍内部预览。全23目标active、完整角色/全角色false；继续其它实际可达形态、培养装配配队/盾组合，P2/既定暂缓保持，性能支线停止。

## 2026-10-27 阿比普攻派生重击族：原工作台验收

复用已有核心补齐当前公开路径验证：A2后H进入第二型/form1并额外回3SP，A3/A4后H进入第三型/form2并消费2水；500ms松手进入form3，不生成未执行末段的消费。普通form0及当前星携后的form4也已重核。6420早插H会真实截掉A2两击，完整入口6560无损；不清诊断冒充自然连携。

新核心15项、原址13条真实网页全部过，另两条重复窄屏病例补实际横滚读取3SP和释放结果；新来源10+旧星携来源2、最终12代表图核齐。0/6弦、空印记、最高培养新Worker完整JSON、默认镜头参考限制及关闭后的留场/新前台/后台输入边界均验证，P2未接。仅关闭模式证明留场，不替代默认模式资格。

原50312创建/命令、入口和94个代码/角色源资源与上一构建保持，API仍53导出/89608220B；本轮未改生产规则或数据，未构建/发布新包，也未做性能优化。本次未跑整仓，正式预算状态仍内部预览。见work/cn-team-switch/ABI_NORMAL_HEAVY_ACCEPTANCE.md及final-health/verification。

阿比源重击五个形态均已从公开输入实际走过，不替代完整角色或全23验收。下一CURRENT_ACTION_CLOSURE_NEXT.md归档全23可达形态与已有证据，优先补真实未覆盖/失败项，避免反复重做已支持动作；全Goal保持active。

## 2026-10-27 璐璐卡重击早中放与快蓄：原工作台验收

已有核心从公开输入实际覆盖当前H的form0～4：0/600ms松手弱档3击、2000ms中档4击；E与普攻第三段后进入两种快蓄，满档均与普通满蓄9次伤害逐项相同、4次防御−20%施加/刷新，占轴4640ms。0ms请求仍等待520ms起手缓存；早中放不错误保留满蓄减防。零/六弦、快蓄早放与最高培养的新Worker完整JSON恢复已核。

13核心及原5186真实10网页通过，覆盖1440/390宽实际拖入、整组移动400ms、缩放横滚、保存重载和报告；8份新来源/8张代表图实看。原50312创建/命令、入口及94资源与既有构建保持，唯一API53导出/89608220B未重编。本轮只补既有动作验收，没有生产规则/数据/构建改动、新发布包或性能优化。本次整仓未跑，仍为内部预览。

见work/cn-team-switch/LULUKA_HEAVY_FORMS_ACCEPTANCE.md与luluka-heavy-forms-final-health.json；全23条件图及历史观测见CURRENT_ACTION_FORM_AUDIT.md，选读未观测不等于未实现，不用表格计完成率。下一优先艾妮丝E/A3派生重击与松手的公开路径，周期回血不重做。红宝石完整长轴网页、其它条件和培养装配配队/盾组合仍待；整角/全角色false，目标继续，性能支线停止。

## 2026-10-27 艾妮丝派生重击与切人尾段：原工作台验收

已有规则通过公开入口覆盖H0、A3后H1、二弦起E后H3和松手H2；一弦E后仍为普通H。0ms收招合法零H伤害，600ms保留7发已发弹体，2500ms晚放明确忽略；切人停止收招但保留尾弹，新前台可行动、后台新增输入拒绝。额外13光伤明确来自自动退场11200222的光印记，不计作第8发弹体；首次错断言与实际来源保留。最高100级/12星赋/全节点/六弦14发H正伤、总HP13730，新Worker完整JSON往返一致。

最终14核心/原5186实际14网页均通过，含桌面/390宽、整段普攻拖入、组移400、缩放横滚、保存恢复、松手/定弦字段和切人结算；14新来源/14代表图实看。首网页误等短块完整“重击”而失败，实际H显示符合紧凑规则，只修测试选择器后独立全跑，前端及等待门槛不变。

原50312身份/入口与当前5引用资源核齐，复用既有94资产记录，无重复全资产准入；本轮未改生产源码/数据/API/构建，没有新包或性能优化。本次整仓未跑、仍内部预览。见work/cn-team-switch/AENISS_HEAVY_FORMS_ACCEPTANCE.md与final-health；直接Player129/真实弹体轨迹等边界保持，整角/全23未完成。下一姬瑟贝露派生重击与松手后继公开路径，目标继续。

## 2026-10-27 姬瑟贝露重击族与四弦状态：已原位交付

当前9个H10/H41形态从普通H、A2～A5、E零/一弦和Q公开路径执行，覆盖默认/0/600/1800ms持有。自动元素收尾早于松手时，报告改为“已自动衔接”，保持实际后继身份/时点；同角色同组的真实来源才准入，不把真正取消改成成功。四弦283的203属性接回原状态/5层上限/15秒到期，当前表标弃用且削韧函数仅读202，不恢复旧物魔乘区。阿比地残响202/203父子状态也按源分离、随5秒父效果移除。

切人H1有CanSwap源许可：1480开始、2000切人，主技能仍自然6380结束，6840离场，4900ms占轴原本正确；3280松手因后台取消。首次网页520ms预期错误有独立API/源指令证明，未改时长迎合测试；报告明确“留场结束，松手取消”。

相关12文件169不同用例分批通过，最终复验3文件82/82；29公开路径及最高培养三值逐事件保持，最高HP25171/削韧2626/回能0、Boss存活、新Worker完整JSON同值。最终候选/原5186独立各20/20，40来源JSON/24代表图实看，覆盖一次拖五、连续输入、组移400、缩放横滚、保存恢复、四弦显示及切人。原50312创建/命令保持，入口和723当前候选资源核齐；旧入口资源保留，无新页面/RC/ZIP或性能优化。

API原位一次更新仍53导出/89609520B，后续Vue文字改动未重复编译数值API；最终默认/同一候选/引用过，JS961082B总预算未过，仍内部预览，不为此转性能。首内存失败、中断及首候选18/2错预期均保留；本次整仓未跑，不冒称全套一次全绿。

详work/cn-team-switch/GISELLE_HEAVY_FORMS_ACCEPTANCE.md与final-health。条件表411选读/280候选/250历史观测不计完成率；CD重置绑定、直接Player目标、真实轨迹及全部培养装配配队/有盾等仍待，整角/全23false、Goal active。下一西芙莉雅站姿H10/4/H41/4的公开路径，保留精灵切人立即消失、P2及既定暂缓。

## 2026-10-27 西芙莉雅站姿重击：同一原工作台验收

已有分派从公开A1/A2/Q或前一H进入10700110/4、10700141/4；允许的A键也会实际触发重击后继，按真实动作显示。每个重击2次原生命中，完整衔接不误报打断；40ms插入H会真漏1次普攻、280ms完整，真实警告保留。默认0～6弦与最高培养、四个伤害packet继承12级普攻父技能、新Worker完整JSON均核，精灵切人当帧销毁及前后台输入边界不回退。

完整三文件36项及新增父等级单项1分别通过，合37不同检查；新增单项运行的20个旧用例有意未选，不冒称过滤运行全文件通过。原5186同一构建15/15真实流程过，无跳过失败重试，覆盖两段H后一次拖完整三段、A键后继、0/6弦与最高配置、组移400、缩放横滚、保存恢复、精灵切人及40ms负例；15源JSON/15代表图实看。

原50312创建/命令、入口与5引用以及Sif角色源保持，复用Giselle723资源记录不重扫。原生产源码/数据/UI/API/构建本轮均未修改，没有新发布包或性能工作；API仍53/89609520B，JS961082B内部预览。见work/cn-team-switch/SIF_HEAVY_STANDING_ACCEPTANCE.md及final-health；当前条件表416/280/252只是选读观测，不提升整角/全角色标志。

下一米砂二弦107002276切换H10/form1及解除/恢复公开路径，先核注入程序与278/287免疫源；其余机制与培养装配配队/有盾等仍待。全部23目标继续，P2和既定暂缓保持。

## 2026-10-28 米砂强化重击与当前英雄接收：源码检查完成，网页待验

实际缺口为目标1 ControllingHero未收回执，导致二弦强化和Q的木550/风750印记都漏掉。现沿原路接当刻前台并保留caster/source/receiver，无目标技能不虚构；H1的AllHero287移除276，下一次H恢复0。278/287是DispelExist，不是50/100ms持续免疫。另实测切回仍错误H1，已将clear8接现有真实退场流：5000ms切人、7500ms退场后元素更新清除；未按键时提前清。

14文件71项通过：全定弦、普通/强化、用后恢复、木风库存和真实消费、源/接收定弦及技能归属、离场时序、最高培养父普攻12级与新Worker完整JSON，以及小玉、六受影响角色、相机、回血和旧队伍/切人回归。岚首20秒观察截断改30秒，不改召唤时长；寒悠悠7次独立震屏补实际executor，不增加数值副作用。失败和错预期均保留。

最终候选及原5186同一构建独立各10/10过，零失败/跳过/重试；20来源/40视图文件、实看12代表图，覆盖两宽、完整四段、连续重击、组移400、缩放横滚、保存恢复、定弦与真实离场报告。首两条将米砂误当三段的错预期保留，只改测试读取当前maxInputs=4，不改产品/等待。当前78代码/CSS/七角色源JSON与同一候选相同，复用旧723资源记录；原50312创建/命令与旧入口资源保持。唯一API一次更新53/89616974B，默认/候选构建与生产引用检查过；JS962283B仍内部预览，无新前端/RC/ZIP/性能工作。

见work/cn-team-switch/MISA_CHORD_HEAVY_ACCEPTANCE.md及final-health/verification。当前无待轮询任务，下一小玉H1及42条件变招公开路径，其它角色条件、培养装配配队/盾与Ruby长轴网页仍待；完整角色/全23/本次整仓false，目标继续。条件表422选读/280候选/253历史观测不计完成率。

## 2026-10-28 小玉单人接通用来源与重击五形态（网页验收中）

单人Worker还走旧curated，和队伍来源不同，曾使自动爆发没有正常停止、211镜头Buff与219返风字段/效果漏接。现沿原通用角色构造器，前端只改同一领域检查；保留原Workbench。既有空障碍射线参考由单人/队伍共用，保留当前目标/射手和20ms源时钟，不复制旧5米几何。219用原NativeFields/supplement_vectors读4个缺字段，现有值逐项不变；在原累计消费流程支持Player普通Stack子项，没有另建风计数器。

H0/H1/自动H2、E/A5的42/0和Q5700ms的42/1均从公开输入走到；Q6000已越过特殊桥而走H2。六弦二风消费2后实际返1，零弦消费1不返；实际离场后清113，切回普通H0。最高五形态伤害均继承普攻12级；普通一拖五、结缘增强一拖三、源Worker与直接核心以及完整fresh Worker JSON保存恢复均核。旧A3模板8击与当前默认命中参考21击有明确旧5米/50ms和当前源生命周期差异，未为旧数值改当前源。

首候选4操作绿，但实看自动爆发轴只画到3.02秒而实际7.4秒结束、根行误待确认，未据绿值放行。现counter和input-triggered派生共用语义主技能组，编译displayFacts/报告同源，自动爆发所属输入占轴5660ms、12命中齐、完整衔接；原主播放器时点和伤害不改。源初125与新占轴88分批过，重叠后134个不同相关检查，原Workbench111过；最终默认/同一候选/引用过。

修后候选4和原址新14+旧2合16不同当前流程分轮过；旧入场原写8.30，隔离保留旧入口同样8.32，已按当前真实入场包与同帧832HP/0.3SP补验，未改时钟。18份新来源/39相关视图、实看17代表图；原50312创建/命令、旧入口资源保持，73代码/CSS/两角色JSON与候选一致。唯一API原位仍53/89616304B，JS960263B仍内部预览，不放宽预算或转压包；无新前端/RC/ZIP。所有本批任务终态，无需轮询或重编已验版本。

见work/cn-team-switch/XIAOYU_HEAVY_FORMS_ACCEPTANCE.md及final-health/verification。P2与既定暂缓保持，性能支线停止；全23目标active，完整角色/全角色/本次整仓false。下一芃芃E/form1的198索引注入与恢复，再其余条件形态、培养装配配队/盾等。437选读/280候选/256历史观测、小玉16/16不计整角完成率。

## 2026-10-28 芃芃星鸣技第二形态与用后恢复：原工作台验收

普通末段05第0帧注入198解锁E1，E1首帧131按60ms免疫清除198；原完整报告虽清0，后继输入选择却漏读nativeTimedFilter，导致下一E仍1。已仅在原needsOwnedSlots中纳入引用索引的特定定时过滤，复用前缀native layer，公开红例[1,1]修为[1,0]。专用duration=-1/clear0保留，跨切人仍可用；CD开关false不重置20秒，普通末段可再次获得。P1关闭仍能按源解锁。

9文件79/79通过，覆盖0/6/再获/CD/切人/最高E12与fresh完整JSON，以及原命中触发/共享SP和同类Sif/枫糖清除；最高两形态18个HP packet继承E10100712的12级。默认29.47秒、同一候选构建和引用过；候选3/3、原址10/10均无失败跳过重试，含两宽60秒长轴、完整九输入、连续E、组移400/缩放横滚/保存恢复及来源表。13源/26视图、实看12代表图，74当前代码/CSS/三角色JSON等同候选，原50312创建/命令与旧入口资源保持。

见work/cn-team-switch/PENG_E_FORMS_ACCEPTANCE.md及final-health/verification。API仍单路径53/89616529B，JS960305B内部预览，不放宽预算/新建前端/RC/ZIP或转性能。当前无运行作业，下一佩佩H0与43松手追段1/2/3的公开输入；全23Goal active、整角/全角色/本次整仓false，P2/既定暂缓保持。441选读/280候选/257观测、芃芃15/15不计完成率。

## 2026-10-28 佩佩普通重击与四档蓄力射击：原工作台验收

公开E/H连续输入实际走42/0～3与43/0～3，射击分别2/2/5/9次，普通H0四击自然3560ms。前三个公共H原只取充能控制的零伤fact而待确认，现沿原完成投影合并全部已匹配语义成员的期望命中；漏击、缺事实与pending仍保留。射击后继无独立标准名时继承已证公共重击，已知普攻优先、真正未知不硬补。没有改源时点、伤害公式或数据。

106不同相关机制与47组件检查过；各档0/200早放回实际普攻、模式到期后恢复、第四档切人取消及真实普通H漏伤保留。最高普通H继承普攻12级，特殊43按源固定1级、父ID=null，不擅自补等级；新Worker完整JSON恢复同值。最终候选3/原5186独立10全过、零失败跳过重试，13来源/26视图、实看12代表图，覆盖两宽整段普攻拖入、四档连续轴、组移400/缩放横滚/保存恢复与切人报告。73当前HTTP代码/CSS/两角色源等同候选，原50312创建/命令及旧入口资源保持。

见work/cn-team-switch/PEPE_HEAVY_FORMS_ACCEPTANCE.md及final-health/verification。唯一API53/89617148B，Vue标签修正未再编计算API；JS960385B仍内部预览，不放宽预算或转性能，无新前端/RC/ZIP。所有作业终态。下一寒悠悠10100341/0与夏儿10900241/0公开后继，再莉莉/法兰塔/主角条件与培养装配配队/盾及Ruby长轴网页；全23Goal active、完整角色/全角色/本次整仓false。445索引文件/285严格匹配/280候选/261历史观测不计完成率。

## 2026-10-28 寒悠悠第二重击与夏儿普通释放：既有核心与原工作台验收

寒悠悠E/H后普攻键按源进41/0，前段9次与第二段11次完整命中、第二段3580ms，3300切出未发弹则保留真实伤害中断；夏儿0/600ms释放均41/0，自动与1600ms晚放按1560ms事件先衔接，共1/6次伤害，200ms真实相机锁不绕过。两者最高后继均继承普攻12级，fresh Worker JSON与共享数值逐项相同。

28不同源检查与原5186共12不同真实流程分批通过，覆盖低/最高、三持有档、切人、两宽完整普攻拖入、组移400/缩放横滚/保存重载。12来源/24有效视图、实看10代表图。首fresh full少先预览的三个投影、新切人断言误将“伤害中断”写成“打断”均有失败/诊断；只改测试流程和原产品精确文字，未修改生产源码/数据/UI/API/构建。原50312创建/命令与入口5引用+两角色源7项保持，唯一API53/89617148B、原JS960385B内部预览，无新包或性能工作。

见work/cn-team-switch/COLD_SUMMER_HEAVY_ACCEPTANCE.md及final-health/verification，所有作业终态。莉莉49/2实际是受伤反击，按用户范围继续暂缓；下一法兰塔0弦E后05/3/4/5公开输入，已有512击破减伤不重做。全23Goal active，完整角色/全角色/本次整仓false；450索引/290匹配/280候选/263观测不计完成率。

## 2026-10-28 法兰塔零弦完整三段及切人留场：既有核心与原工作台验收

E后公开普通输入实际进入05/3→4→5，一次拖入自动三输入1880/2740/4380，5/11/5次伤害全齐、6920结束；前两段已发尾弹继续，完整衔接不误报。500不用3260恢复0、首输入1880实际驱散后仍走已打开的桥，后续普通恢复原01。手动末段4700切人有CanSwap，5540许可收回、6000离场、5次伤害全保留；按实际玩家退出账本核，不切人当帧截断。

最高零弦21包中20技能包继承普通12级、1个796风印记走通用4000攻击比例超限公式，不带技能等级。两种轴HP18529、削韧1751/回能约0.3同值，新Worker完整JSON完全一致。首新断言把21包全当技能12级而错，已按源拆开严格核；没有改生产计算。最终7核心/原5186实际8/8、无浏览器失败跳过重试，8来源/16视图、实看8代表图，含两宽一拖三/最高/到期/切人及组移400、缩放横滚、保存恢复。原50312创建/命令与入口5引用+Falan源6资源保持，唯一API53/89617148B；原生产/数据/UI/API/构建未修改，没有新前端、发布包或性能工作，JS960385B仍内部预览。

见work/cn-team-switch/FALAN_ZERO_FORMS_ACCEPTANCE.md及final-health/verification；所有作业终态，完整角色/全角色/整仓false。目标继续，下一主角E追击与派生H、诺诺分档释放/EQ后继；法兰塔入场125→41仍需真实目标111获取正例、枫糖条件和Ruby长轴网页/培养装配配队有盾仍待。456索引/296匹配/280候选/266观测不是完成率。性能支线停止。

## 2026-10-28 星临者两种身体及诺诺条件动作：既有核心与原工作台验收

男/女分别从公开E/完整普通和H走到01/1、10/1，E后920/940、A4后H2600/2500、H后普通3760/3660、A5后H3420/3160，完整伤害和恢复均核，不共享固定时序。诺诺0/900/1600持有实际进41/42/43，默认1280进最终档；E2360/Q3460后普通键实际43/1。主角H1提前切人真丢9段，诺诺蓄力切人取消后继，原页面保留真实警告。

28/28核心一次过，四种最高包等级/印记区分和fresh Worker完整JSON一致。原址17不同实际流程分批过，首11过6错只因测试没认产品正确标准名“强化普攻1”，修断言后仅补6全过；无匹配首命令/失败截图另保留。17来源/34有效图、实看16，含完整五段一次拖入、连续派生、组移400、缩放横滚、保存恢复和切人。原50312创建/命令、入口5引用+四角色源9资源保持，单一API53/89617148B；生产/数据/UI/API/构建均未改，无新前端/发布包或性能工作，JS960385B仍内部预览。

见work/cn-team-switch/PROTAGONIST_NONO_FORMS_ACCEPTANCE.md及final-health/verification，所有作业终态。下一枫糖/红宝石剩余条件证据、法兰塔111获取正例、Ruby完整长轴网页和培养装配配队/有盾组合。莉莉反击/P2与既定暂缓保持；464索引/304匹配/280候选/273观测不是完成率，完整角色/全23/整仓false，Goal active。

## 2026-10-28 枫糖并行类型与红宝石基础三连：当前源复核

新四条公开探针已终态：枫糖0/2/6弦H0/E4000/E8100实际E0→E1，二/六弦800ms启动42、固定1级、四个本体2080/2120/2180/2220命中且2520停于82帧；Ruby无E/Q的一次完整普通实际三输入0/260/660，01/02/03 form0、1/1/2次伤害、4980结束。均pending0/未处理0，原生产/数据/UI/API/构建保持。

当前skillsub_logic明确42为逻辑类型6，运行时及旧MAPLE_TRIGGER_ACCEPTANCE本已按并行被动处理，不应要求它出现在主技能life或拖拽主动作。仅修现有观察脚本分类、保留并行候选及其数值/条件要求；没有删技能或重写机制。新索引465文件/305匹配、279主条件候选/277历史主形态、另1并行候选，仍不是完成率。余主候选莉莉反击按用户暂缓，法兰塔41目标111正例尚待；后续完整培养装配配队/有盾与Ruby长轴网页不因图观察补齐而省略。

下一work/cn-team-switch/MAPLE_RUBY_ACTION_CLOSURE_STATE.md补本批当前小范围专项/原网页，复用已验枫糖E1/CD/继承/冻结/领域链。当前无运行作业，无新包或性能工作；全23目标active、完整角色/全角色/整仓false。

## 2026-10-28 枫糖自然连段误报修复与Ruby三连：原工作台收口

枫糖E0/E1、逻辑并行42和Ruby无E/Q基础三连已按当前源补专项与原页。最高Maple加入连续普通时首段误报中断：本体4＋并行本体4和403附伤全在，旧单前缀的全局附伤事件编号/光持有触发不同导致误匹配。原事实/投影新增程序必出与即时条件附伤分类，保留全部原HP包/时点/ID；周期/主动消耗/并行本体不排，失配/pending仍严格。修前后完整轴deltas/effects/主life/三值全同，26241/521/0；真实切人只2/4追击仍正确显示截断。

最终8相关文件110/110、默认28.23秒/同一候选/imports过；候选2/原5186实际10全过，无失败跳过重试，12来源/25视图、实看15代表图。原址轴图滚到首普通确认无误报，手机截断表最右列也实看。74当前JS/CSS与三角色源等同候选、原50312创建/命令与旧入口/资源保持。唯一API53/89620114B，JS960877B内部预览；无新前端/RC/ZIP或性能工作，保存版本与报告schema1不变。

验收与所有失败边界见work/cn-team-switch/MAPLE_RUBY_ACTION_CLOSURE_ACCEPTANCE.md及maple-normal-completion-final-health/verification，所有任务终态。下一FALAN_TARGET111_STATE.md追标记创建路径，再Ruby最高完整41输入网页及培养装配灵子奇波配队/有盾组合。P2/反击/真正位移/空中按既定暂缓，全23Goal active，完整角色/全角色/本次整仓false。

## 2026-10-28 动作优先纠偏与法兰塔实机反馈

用户再次指出动作未完成时转性能的顺序问题，继续以明确动作/机制接入及原工作台实际验收为先，停止独立缓存、剖析和包体优化。本轮没有改生产源码、三测数据、API、构建或预览，不生成发布包。全角色完成仍未证明；动作形态索引不是完整机制/培养/装配/配队/有盾及网页验收完成率。

Ruby4完整41桌面流程runId ruby4-full41-current-live-desktop已终态失败：首套完整18连段生成成功，随后新增切人30秒仍running。不能据此写首套连段失败或完整长轴通过，也不能把含新切人的21输入误当相同输入重复请求。已修正RUBY41_CURRENT_STATE.md中“在跑”记录，保留完整用例、原时限及Worker事件。

法兰塔自动入场重击用户回答“没见过”；保持未确认，不按孤立资产自动补动作，也不据此宣布不可达。当前精确源码只排除PetResponseSkillSystem中仅接受CastSkill的一个广播候选，ElementInjectorExecutor显式配置注入亦未提供111生产路径。方法归属/当前C#及失败探查边界已写FALAN_TARGET111_STATE.md，无运行作业，不把此疑似旧分支无限阻塞其它明确动作。所有源码、未提交工作和原工作台保持；Goal active，完整角色/全角色/本次整仓false。

## 2026-10-28 中间定弦E完整普通与原网页验收

原E/Q全目录汇总各46只含0/6弦，故沿原Worker/唯一API补中间1～5弦。E13246已终态0、23×5=115/115独立复核通过，589输入、2661条必须命中完成事实、当前来源形态/资源/已记录自身目标定弦残项齐。Ruby一弦12输入42必须命中、两资源12→0；二至五弦18输入66必须命中、两资源18→0。E原输出直接HP统计不含派生，保留原件及范围，不倒填旧0值。

原佩佩网页用例扩全部7弦并检查重载定弦/培养/P1，实际只跑新增1～5弦×两宽10条；71642终态10/10，无失败跳过重试。10来源JSON独立核每格四段1/2/4/7共14次正伤、组移400/缩放横滚/保存重载及400ms首段语义占轴；25专门图实际看10代表图。仅原验收工具复用既有heavy派生归并修normal统计、记录全诊断，及原用例扩展；node语法过，生产/数据/API/构建未改，无新包或性能工作。详见INTERMEDIATE_NORMAL_ACTION_ACCEPTANCE.md及两个review.json。

当前唯一22255继续Q同115格，最近25格row.ok均过，待同句柄终态及独立复核。programOperations含不同Runner/领域分工与结束操作，计数不能直接代表战斗未接，也不可全部当表现忽略；保留所有诊断和相应范围，后续按真实调用路径核。原网页实际流程不是原生前台性能证明。全23Goal active，完整角色/全角色/本次整仓false，培养装配灵子奇波配队/盾、Ruby41网页与法兰塔未确认等不因本批通过而省略。

## 2026-10-28 小玉四弦Q回能漏接修复：原址交付

Q22255已终态115行row.ok，但独立诊断复核30项未闭合，未据此宣布全通过。定向full发现通用入口缺已有bondTimers，小玉4/5弦Q与3弦SP完全相同。已接回原20ms参考周期216→217，三弦0、四弦10×3；原Buff129清理返回Self精确回执，仅消同一目标重复未接，不广开Block或改实际清理。

7相关文件71项分轮通过，首轮67项＋Worker临时目录权限修复后4项，红例与环境失败都留证，不声称一次全绿。唯一API原位53/89621486B。相同四弦Q＋三连HP10599/削韧572、79条HP/削韧除分配id外同，动作/life/控制同，SP恰多30。新API7弦21输入已核，六弦226仍保留未渲染特效边界。

默认32.98秒/同一候选/imports通过；候选4与原5186独立4均无失败跳过重试。8来源/16图/实看12，三四弦两宽实际拖Q/三连/组移400/缩放/保存恢复及报告回能，原址首跳0→3来源可读。73当前HTTP代码/CSS/两相关来源等候选/原目录，23清单/长度与旧5入口资源保持；原50312创建/命令/端口不变。JS961049B仍内部预览，不改预算、新包或性能工作。见XIAOYU_Q_TIMER_ACCEPTANCE.md和xiaoyu-q-timer-final-health.json。

小玉本修复已可刷新原页使用；其它角色/配队/培养装配/盾和实机相位仍待，Goal active，整角色/全23/本次整仓false。下一米蒂Own、艾妮丝Player/轨迹及当前佩佩0/6弦独立Q两套，不重做已修并有7弦证据的璐璐卡旧AfterSkill错误。

佩佩40223已终态2/2，独立Q0/6两套均4+4输入、14+14伤害事件，合计16输入56事件，无pending/已记录数值残项，pepe-Q-normal-two-cycles-current-review.json已核；只核心，不冒充新增Q网页。随后当前单API取得米蒂Q早期原始Own诊断：根18/19/10均属于Q:independent:22:instance，510005手柄震动和重复250雷共鸣的接收者未知，childSpawns=0。已排除后继复制字段丢失，下一查原生Bullet Own和创建者，不默认Hero。MITI_Q_BULLET_OWN_STATE为最新接续，当前所有作业终态，无后台任务。

## 2026-10-28 米蒂Q独立弹体Own持有者漏线：原址交付

当前原生CreateBullet/AliveData.SetOwner会将Independent弹体持有者展开为原Hero。已沿四个既有模块传合格持有者引用并在出生绑定，恢复2520ms重复250两次雷共鸣；错误/无引用、Item/NPC/未知嵌套仍未知，程序Own Self不变。0～6弦Q两雷齐，原一弦Q＋三连HP2918/削韧272/净SP-98.28021240234375、全部deltas/主life/控制严格同。合法2000切出后仍归米蒂，默认镜头边界不松；后继吉赛尔满蓄消费与短放不消费均用真实轴验证，不将其它来源供给的附伤全归因Q。

9相关文件49唯一样例分轮过，误镜头夹具/英文守卫/短放形态失败全部留证；单API仍一路径53/89622166B。默认28.48秒/同一候选/imports通过；候选4/原5186独立4全过，无失败跳过重试。8来源/16图、实际看12，0/6弦两宽真实拖Q/移动400/缩放/保存重载和报告雷0→1→2已核。73当前HTTP代码/CSS/两角色源等候选/原目录、23源清单长度及旧5入口资源保持，原50312创建/命令/监听不变。JS961154B内部预览，不改预算/新包/性能优化。

详见work/cn-team-switch/MITI_Q_BULLET_OWN_ACCEPTANCE.md及miti-q-own-final-health.json，所有本批作业终态。收尾get_goal实时返回paused，本批交付后停止，不自行恢复或标记完成。用户恢复后下一艾妮丝Player129与轨迹，法兰塔111未确认、Ruby41网页与培养装配灵子奇波配队/有盾仍待；完整角色/全角色/整仓/正式发布false。

## 2026-10-28 恢复机制任务：艾妮丝普通弹体轨迹原址交付

用户恢复后Goal active。原出生/移动模块补零速Line→SkillTarget Track及左右偏航，按当前原生ChangeMoveType将当前位置设为新出生参考，避免回跳原点；无新核心/新前端。当前源9类匹配弹体均属艾妮丝。普通三段12姿态、12轨迹残项清零，HP757/削韧170/SP0及全部deltas/actions/completions同。相关12文件68项一次过，原单API53/89623811B；七弦Q后三连21输入每档12姿态0弹体残项，Player未知1仍保留。一弦Q三值2165/386/-88.5001220703125及完整效果/控制/伤害同。

默认34.02秒/同一候选/imports过。候选四个不同流程分轮过：首轮CSS ERR_NO_BUFFER_SPACE导致1个页面加载失败，定向桌面补验过；无匹配grep不算执行，六弦窄屏空白截图保留并仅补有效绘制。原5186独立四条一次全过，零/六弦两宽一拖三/连续两套/六动作组移400/缩放横滚/保存恢复及24发姿态实际验收。8来源/16有效图/实看12，候选与原址语义一致；73当前HTTP代码/CSS/两源与23源清单/旧5入口保持，原50312创建/命令/监听不变。

详见work/cn-team-switch/AENISS_NORMAL_TRAJECTORY_ACCEPTANCE.md和aeniss-normal-trajectory-final-health.json。所有本批作业终态，JS961291B内部预览，不改预算/新包/性能优化；沿清理后仅失败保留trace。下一Player129实际HP/事件中继；direct Player原生允许注入，不能拿仅用于选择器的IsValidTarget证明无效。法兰塔111未确认、Ruby41网页及培养装配灵子奇波配队/盾仍待，整角色/全角色/整仓false，Goal active。

Player调查后续见AENISS_PLAYER_LISTENER_STATE.md：普通创建实际归PlayerEntityComponent，独立PlayerData未在构造/属性getter复制HeroHP；创建后AddBuff/PlayerUnitLua仍须核。已有工具补可选inspection-dir后，在当前hotfix镜像定位SetHp的26处直接调用，仍包括通用数值接口/网络/Lua入口，不当作全路径排除。未改Player生产行为或清未知，所有此轮查询终态。
## 2026-10-28 继续剩余机制：重击首发位姿与全角色高培养完整连段

用户明确暂不处理法兰塔111入场追加重击、莉莉受击反击，已在当前队列和法兰塔状态文件顶部记录；不再追这两个分支，原来源与未确认证据保留。固定Boss2米不攻击／默认命中、P2统一未接、召唤到位面向及精灵切人立即消失等既定范围保持。

沿现有cnBulletShootClock姿态适配补非零常速／曲线Line转追踪，当前直接发射器仅新增小玉H0/H1四处与兰香子H一处。68个相关源码检查、两角色七弦14个公开H、候选8／原5186独立8真实拖入重击→完整普通、多选移400／缩放横滚／保存恢复与来源姿态均过；16可视源／32图／实看16。零／六弦四组完整三值、Buff／资源／时点、deltas／snapshots／life／control严格同修前；Lan三个033子弹轨迹与表现仍明确待接，不能把首发位姿支持说成全部父子弹闭合。

默认构建31.41秒、imports过，单API原路径53/89623993B，JS961345B内部预览；原PID50312创建／命令、74当前HTTP资源／23源清单与旧5入口保持，无新页面／RC／ZIP或第二核心。见work/cn-team-switch/LAN_HEAVY_TRAJECTORY_ACCEPTANCE.md、lan-heavy-trajectory-final-health.json与STATE精确下一路径。

高培养E／Q后完整普攻矩阵已全部完成并独立核：各23×7=161唯一格，合322格／1624普攻输入／7270必须命中／7480输入及来源派生HP事件／40重复资源账本耗尽。该六作业均在旧API89623811B覆盖前加载，snapshot和最后一组coreReference明确保留阶段；不将当前API大小倒写进历史矩阵，不重跑已过644单输入或6440属性边界。详见work/cn-team-switch/HIGH_CULTIVATION_NORMAL_ACCEPTANCE.md及两份review。

所有本批作业终态，不再轮询或重建。下一兰香子033父子弹扇形发射与None目标、艾妮丝Player129独立HP／事件真实来源，再其余装配配队／盾与红宝石41输入网页未完流程；性能支线保持暂停，整体角色／全角色／整仓／正式发布false。保留当前工作台、源码、三测数据、未提交改动及必要验收证据。
## 2026-10-28 兰香子重击分裂弹、父弹变换与None目标切换：原位交付

全23目标继续，上一回合已交付首发位姿与322高培养完整连段，本回合实际闭合Lan H三个033子弹，不缩小目标。沿原ReferenceBinding补传来源旋转依据，在原分裂事件传递初始Line父弹当前curPos与上次LateUpdate Transform；按真实Sector/技能目标原点出生。None仍检查现有lockTarget；无目标时使用拥有者出生矩阵偏移，提前转Track父弹等不合格情况继续未知。没有重复移动字段读取器、数据重导或新模拟器。

8文件49不同检查最终过，真实删一发少34HP/11削韧、父弹转Track负例、失去目标退路、最高0/6弦普攻12级参数和fresh完整JSON均已核。单API原路径53/89631742B；低配7弦及高配0/6均过，四组完整三值/时点/Buff资源/动作控制同修前，低HP339/437、高1478/1787、削韧77/SP0。三轨迹残项3→0，FX3仍未渲染；实际骨骼/碰撞和宿主相位不冒称实测。

默认31.06秒/imports通过，候选与原5186独立各4实际流程一次全过；8来源/16图/实看8、两个review及语义对比通过。H接四段普通、组移400/缩放横滚/保存重载及980ms三发、1300ms None后动态锁目标均验。原50312创建/命令/监听、73当前HTTP资源/两源、23源清单与旧5入口保持。JS962719B仍内部开发预览，不放宽预算/新建页面/RC/ZIP。

详见work/cn-team-switch/LAN_CHILD_ACCEPTANCE.md、LAN_CHILD_STATE.md与lan-child-final-health.json。所有本批作业终态；保留当前工作台、源码、三测数据、未提交改动和必要证据。下一Player129真实事件来源，以及分清其它空间诊断与真正数值缺口，再装配配队/盾与Ruby41网页。两个用户搁置动作/P2/既定暂缓保持，Goal active，整角色/全角色/整仓/正式发布false。
## 2026-10-28 艾妮丝事件4/13混淆：回血误触发受击加成已原位修复

本轮从当前DLL枚举与发布者确认4为AfterReceiveDamage、13为OnHpChange、17为AfterReceiveHeal；129监听4，Native OnAfterReceiveAttack明确排除Heal/Shield。旧Actor观察器却把所有变化HP派给4、跳过未变HP；已沿原afterReceiveDamage回执的emitted/时钟/源顺序分发，HP快照继续供周期条件读取，不新增HP池或事件系统。

真实Worker四格before/after保留：初始44%无受击E从129/167改为129/129（最终HP1201），Q从43/56/56/其余43改为十跳43（最终1373），满血仍实际0。敌方三值/非HPdeltas/动作控制等不变，独立Player gap1原样保留。E-low独立快照仅移除错误24/3000 modifier；普通两套14次全6、最终1156。五文件38不同检查分轮有通过证据，七弦低/满E/Q28格通过；受击/盾正例仅runtime/reference范围，不冒充Boss攻击前端或改变source技能输入/路由守卫。

默认31.96秒/imports过，单API原路径53/89633211B。候选首6过4错仅旧SP20.54断言，未更新原页也同输入21.36同处失败；只改测试并补Q4，与首6合10不同。原5186独立10一次全过，含低/满HP、切出再入、连续普通、组移400/缩放横滚/保存恢复；20源/20主PNG/实看12，两review语义一致。74当前HTTP资源/三角色源、23清单与旧5入口保持，原50312创建/命令/监听不变。JS962989B内部预览，预算不放宽，无新页面/RC/ZIP。

详见work/cn-team-switch/AENISS_RECEIVE_EVENT_ACCEPTANCE.md、STATE与aeniss-receive-final-health.json。全部本批任务终态，不轮询或重做旧矩阵。下一Player事件4真正的注册/收件人路径，SetHp13不再作129触发证据；不套Hero状态、不用掩码排除允许的Player、不删配置。其余实际数值缺口/装配配队/盾与Ruby41网页仍在全23目标，Goal active、整角/全角色/整仓/正式发布false。

## 2026-10-28 独立Player受击监听注册与切人生命周期：原位交付

沿已有Startup、playerOwn注入、原监听表与Player事件通道，接艾妮丝P1的129独立接收者；启动pending1→0。clear66不在切出时清除，回场同源替换后只有一个有效标记。当前无入伤参考不求值受击条件，真实Player事件4仍明确需真实状态；不拿HeroHP代替，不宣称一般Player受击执行完成。原报告显示独立Player、0/回场注册时间与“已注册 · 当前场景暂缓执行”，沿用同一工作台。

9文件38不同检查分轮通过，七弦E/Q低/满HP28格与四份完整前后数值对照通过；新增队列来源序号及概率0/1采样变化单列，未伪称trace字节相等。默认构建/imports通过，唯一API原路径53/89638180B。候选6与原5186独立6均一次全过，覆盖连续普通、两宽组移400/缩放横滚/保存恢复及切出再入；12源/12主图/实看8，两侧语义一致。原50312身份、73当前HTTP资源/两角色源、23源清单和旧5入口保持。JS964038B内部开发预览，无新页面/RC/ZIP，预算未放宽。

同一当前API额外单E启动检查23/23、pending空，actionEffects/targetEffects/passiveStartup/gradeElements等数值诊断为0；原程序记录和218条空间/表现诊断保留，不将此当角色完成率。全部本批作业终态，详PLAYER_RECEIVE_BINDING_ACCEPTANCE.md/STATE与player-receive-final-health.json。下一实际数值缺口及装配/配队/盾组合；不重查已闭合Player构造/UI、13错误路由或两个人工搁置动作，不恢复独立性能线。全23Goal active，整角/全角色/整仓/正式发布false。

## 2026-10-29 队伍装配、分级profile与Item装备事件：原位交付

修复公共装备目录按skillId折叠650→89导致的双/三人“品阶技能缺失”；同灵子不同叠加profile保留独立来源等级。复用原owner事件/CD/HP结算通道接实际队伍与切人。全23装配队伍首轮发现Sif自主Item没有Hero动作导致报错；按当前DamageEventTriggerUtility，保留Item向owner的伤前/伤后转发，使用原Item技能标签，仅实际实例允许空动作，不伪造Hero E或跳过伤害。原报告增加来源/受益者及damageSkillId/skillTags，旧编辑与存档沿用。

最终7文件132/132、五组实际Worker组合与全23装备队伍均通过；辅助套14%已在最终伤害trace确认，折纸0/4叠分别600/1200、共享盾与独立Player监听同场保持。两类Sif真实装备分别核伤前1、1001合计十级的伤后2和SkillTag0，错误一级动态测试及首23中Sif失败保留。默认构建/imports过，唯一API原位53/89640573B。

候选最终10与原5186独立10均一次全过：两宽连续普攻、跨角色组移400/缩放横滚/保存恢复、团队Buff和小精灵品阶源；16新可视源/16队伍主图/实看12，两侧语义一致。候选初轮空表取单元格的脚本等待已定位并中断保留，修脚本后完整重跑，不拼接通过数。原50312创建/命令/监听、76当前HTTP代码/样式/五角色源、23清单与旧5入口保持。JS964609B内部预览，无新页面/RC/ZIP，正式预算未放宽。

详TEAM_LOADOUT_ACCEPTANCE.md/STATE与team-loadout-final-health.json。全部本批作业终态；下一已只读复现星月齐音（profile受控34/2支持，但实际队伍配置报未接）的控制引用入口，再核待机常驻实际时点及其余组合。两个人工搁置动作/P2/反击/真实玩家位移与空中暂缓保持，独立性能线不恢复，全23Goal active；整角/全角色/整仓/正式发布仍false。

## 2026-10-29 受控装配上下文、常驻预载与普通词条合并：原位交付

队伍inspect/create角色与apply培养通过内部上下文传既有受控能力，星月齐音按真实切人34加175调谐强度，标签307且46伤后加800穿透；实际星携CD跳过仍刷新，单人无引用保持限制，最终原生回执检查及profile flags未放开。原核心1000防御参考轴单项消融确认最终扣血2270对1664、后续118对112；命中身份/时点/削韧/SP一致，零值版本仅单元诊断。

当前表装备词条均skillType1，原合并已实现，1022跨槽可达6、1023到4已实际验证，不再重复造特殊合并。补测149出现的2个失败来自戒指1015常驻在预演前缀无动作时被拒；复用原time0预载、null动作初始化并保留真实owner/profile验证，未造准备动作。最终8文件150/150、四API与23角色受控专项过，唯一API原路径53/89640951B；默认29.40秒/imports过，当前预载参考不冒充实机冷启动时点。

常驻修复后新候选12及原5186独立12均一次全过，覆盖两宽切入/CD/调谐/品阶/多件常驻、小精灵、完整普通/整组400ms/缩放横滚/保存恢复。24源/24主图/实看12，两侧语义一致；原50312创建/命令/监听、74当前HTTP代码/样式/三角色源、23源清单与旧5入口保留。JS964554B内部预览，无新页面/RC/ZIP，预算未放宽。初轮忘展开装备面板的脚本失败和早期147/149保留，不拼通过数。

详CONTROLLED_LOADOUT_ACCEPTANCE.md/STATE、controlled-loadout-preload-final-health.json；全部本批作业终态。下一ORDINARY_CRITICAL_STATE.md里的普通暴击25自动链：源码25在判定暴击后、重读暴伤前，不能误叫伤后，也不由Item1/2转发推25转发。当前不暴击参考不缩小完整目标；其它未验与Ruby41网页继续。两个搁置动作/P2及既定暂缓、性能线停止保持，Goal active，整角/全角色/整仓/正式发布false。

## 2026-10-29 普通暴击25、Q16属性与原工作台：阶段交付

沿原PRNG与当前养成/最终HP/装备事件链接入ordinaryCritical 0/1及uint32 ordinaryCriticalSeed，默认保持不暴击参考。先计算基础公式和CRI判定，再向实际attacker派25并重读暴伤；1025当次新ATK不回算基础公式，后续命中生效。set9实际8/350/10层/15秒，Item25不转Hero，独立属性快照保留，璐璐卡Enemy按实际继承7/8采样。补核当前BattlePropertyData读取发现浮点相加精度缺口，已修新采样的Q16/float32边界，源调试名误写暴击率留sourceDebugName。

冻结相关11文件167/167、23 E/P1专项334普通命中/50暴击和双人切入/CD两场景通过；只是当前范围，未选源操作/旧弹体诊断不抹除。最终Q16候选2与原5186独立2均一次过：实际拖E、完整连续普攻、多选400ms、缩放横滚、两次保存恢复、逐命中/层数/到期可见，4来源/4主图/4张实看。原PID50312身份保持，74 HTTP代码/样式/三源等候选、23源清单与旧5入口保留。唯一API53/89648854B，JSgzip966575B内部预览，无新编辑器/RC/ZIP/性能支线，正式预算不放宽。

详work/cn-team-switch/ORDINARY_CRITICAL_ACCEPTANCE.md与ordinary-critical-q16-final-health.json。先前整仓因Q16修复明确中断；冻结后唯一整仓session77538/PID21844仍在执行，先收原句柄，不能拿167当全仓通过。当前源码冻结，待终态后接AFTER_HEAL_SOURCE_NEXT.md的44自动链。全23目标active、P2及用户搁置/暂缓保持，整角/全23/整仓/正式发布未因阶段通过置true。

## 2026-10-29 五灵子事件计数、旧单人退场：原位交付

当前DLL确认TriggerEvent只取triggerCounter，frequency只供TimeEvent。沿原生成器修复把999误当有限生命周期的保守阻断，启用未来之星10200、碧水激浪10237、今日风平浪静10252、璇枢10048、拉锯！战！10222各5级；元数据与其它未接原因保持。当前25组合通过，五项标量消融保持命中/时点/削韧/SP/采样相同，证明最终HP实际变化；仅是诊断而非玩家配装。原API53/89642187B，没有第二核心。

旧单人入口补原20ms索引时钟，清理时排除显式未建模外部null Hero；非空未知仍校验。重入/留场尾击/Boss示例20项过；艾妮丝两条旧Player未接期望按已接源码更新为监听绑定且无Boss攻击不执行，19项过。相关187含退场20，去重合计17文件206项。

新候选10与原5186独立10一次通过，五灵子×桌面/390，实际选择/拖拽/连续输入/多选400ms/缩放横滚/保存恢复、原生暴击、星携CD跳过但灵子独立触发及Buff生命周期。20来源/20主图/实看10；原50312身份、77HTTP代码/样式/四源/两装配JSON、23清单/旧5入口保持。JSgzip966612B内部预览，无新页面/RC/ZIP或性能支线。详TRIGGER_FREQUENCY_ACCEPTANCE.md/STATE与trigger-frequency-final-health.json，本批全部终态无待轮询。

原整仓3799过34失败并62权限加载错；宿主定向78文件518过22失败、加载问题0。退场12及艾妮丝旧期望2已核实处理，余8差异继续核源，不盲改数字/P2。下一44治疗自动装配源与真实24基线已备，尚未实施；愈伤还依赖静态115，不能去guard冒充支持。全23Goal active，整角/全23/整仓/正式发布false。

## 2026-10-29 治疗后44、两灵子与配置切换：原位交付

沿现有成功治疗事件接自动装备44，支持暗中观察10132与一点都不痛10175各五级，分别使用实际被治疗目标和原生SkillInfo的星决条件；满血溢出仍触发、概率失败不触发。米砂回复球保留owner执行/data.ownSkillId，璐璐卡Item用48006601/tag0。真实队友/Coffin/原生Enemy增益进入扣血，NPC释放清装备Buff。单项消融保持其它三值与时序，队友E1639对1522、到期后相等，Coffin+36、Enemy+106、条件Q后E+82。

修实际源上下文错误：先无装配再装备、手动参考转来源培养需要匹配定义上下文；不做性能支线。手动满血HP声明从回复球条件外移到通用参考，MyFloat分数保留。原调试名11.6%不再当五张实际15%显示，真实modifier格式化而原名字留来源；召唤受益者注明owner。

本批数值相关246个不同检查有通过证据（245批通过+一项原30秒门槛孤立19.35秒通过，保留原超时/注册栈失败），报告Vue48、消费3、真实风回能2，去重299。实际当前API24场景过，唯一53/89650656B。当前显示构建候选6、原址18一次全过，旧构建18/18不拼数；24来源/24主图/实看12。原50312启动/监听、79HTTP字节、23清单和旧5入口保留；JS968320B内部预览，正式预算仍失败，无新前端/RC/ZIP/第二核心。

详AFTER_HEAL_ACCEPTANCE.md/STATE与after-heal-label-final-health.json。米砂旧风SP期望已核实其实选木550并派599，修测试不改公式；风正例2过。仍7条旧回归差异及愈伤静态115等机制继续，Ruby41网页未验收且性能暂停。全23Goal active，整角/全23/整仓/正式发布false。

## 2026-10-29 伤害前顺序与目标条件装配：已原位交付

当前245客户端C#核实事件1在Execute/GetOutput之前；已沿原Native、六弦与装备运行时纠正当次属性读取，25仍基础式之后/暴伤之前，削韧和SP分别按其来源阶段读取。破坏大王五叠、昂扬巡礼及双源同装使用真实目标破绽账本；原报告显示逐事件层数与来源，花之舞/长空协奏/六弦当次生效说明同步。小玉受控首击2827→5655、其它语义deltas不变；参考盾下HP全挡时Buff仍准入且盾前生成伤害提高。声明参考与单元不冒充实机Boss盾或原生随机序列。

16文件290不同检查有当前通过证据，旧失败按最新完整文件覆盖且原回执保留；实际API9和23人0/6弦E/Q的92格前后逐击核对已过。唯一核心仍53导出/89652253B。候选同一968831B构建分阶段8+3+1覆盖12个真实流程，不称一次全绿；全部12主图已实际核看。已于12:32原位更新原5186工作台，旧资产/入口保留，无新前端、RC/ZIP或服务重启；正式总JS预算仍失败，仅内部预览。

独立原址12一次全部通过，0失败/跳过/重试；PID49672作业12:51:58终态0，全部本批作业结束。24可视来源/24主图，实看16（包含窄屏横滚结果）；76当前HTTP代码/样式、三角色源和两装配表等候选，23清单及旧5入口保留，原50312身份完全一致。before-damage-final-health已accepted=true，未将本批升级为整角/全23/整仓/正式发布。最新接续work/cn-team-switch/BEFORE_DAMAGE_ORDER_STATE.md/BEFORE_DAMAGE_ACCEPTANCE.md，下一NEXT_THREE_VALUE_SETS.md的set13→14与其它机制。P2及用户两项搁置保持，独立性能线暂停；静态CD115/118、其它动作/资源/组合与Ruby41网页仍欠，完整目标active，不重复本批验收。

## 2026-10-29 两套削韧套装、SkillInfo与原工作台：阶段交付

摧锋伤后给Owner230+5/层、10层/15秒，满层仍刷新；隙间锐影按实际SkillInfo重击/星鸣标签给敌人202+3000、24秒单份覆盖，切人队友共享，新效果不回算本次削韧。静态222只在真实SkillInfo存在时读；随机Light0不借E标签，Maple E给光保留19900812/tag3。Elf给Owner叠层而创建快照不追增，8秒切人立即消失。只改变set13/14能力及新增202显示条目，其他来源/未接原因保全，CD115/118未去guard。

原报告作用目标与+30%修正、390实际右滚已接。16文件212不同检查、最终23×两套46个E格通过，显示补丁前后逐击值/事件不变，未处理0/P2统一未接。唯一原位API53/89654244B；默认42.09s/imports过、JS969220B内部预览，总JS正式预算仍失败。

同一最终构建四个候选流程已核（原始运行另有失败，singleRunAccepted=false），原5186独立四项一次全过，65384于14:39:53终态0；两次完整普通/拖拽/全组400ms/缩放横滚/两次恢复。八来源/八主图全部实看，网页与唯一CLI八份逐击/事件/生命周期相同；77HTTP字节等候选、23源清单与旧5入口保留，原50312身份不变。详THREE_VALUE_SETS_ACCEPTANCE.md/STATE与three-value-sets-final-health.json，accepted=true仅指这四项阶段范围，无新页面/RC/ZIP/第二核心。

枫糖→法兰塔的第二整段在供给者有/无装备均超过原30秒门槛；默认装备的原请求核心虽完整生成第二套7段但用时62.6秒，晚段timeline也未及时返回且最终原因未确认。原完整测试/请求/失败保留，Maple光身份只有核心专项、网页不计通过，不缩输入或加时。性能线继续暂停。全23Goal active，整角/全23/整仓/正式发布false；P2、用户两项搁置及既定暂缓保持，静态115/118/其它角色机制与Ruby41网页继续。下一源核查STATIC_COOLDOWN_NEXT.md尚未实施，不重复本批212/46/4验收。

## 2026-10-29 当前进行：召唤SkillInfo补源与击破流程

最新接续work/cn-team-switch/SUMMON_SKILL_INFO_STATE.md。低韧全23×0/6实际发现Sif两格缺48005601标签；已修增量导出器并给四角色补真实召唤技能三表，原行和其他字段保全，不借Hero标签或补空。47相关JS与3Python检查过，四变更角色8格新验全过；与38未变源旧格明确合并46控制覆盖，不当一次全46重跑或全机制完成。静态CD仍缺服务器完整换算，115/118 guard保留。

当前候选构建969218B、默认31.33s/imports过，原5186仍上一轮969220B，尚未部署本批。正在原工作台0/6×两宽四流程；源和候选冻结，状态/PID及下一步见SUMMON_SKILL_INFO_STATE。P2/两搁置/性能暂停保持，Goal active，整角/全角色仍false。

## 2026-10-29 召唤SkillInfo与破绽：已原位交付

已修incremental召唤补源漏同步skill/skill_level/skillsub_logic的问题，为寒悠悠101003、莉莉102001、红宝石103002、西芙莉雅107001补11条拥有者引用/10个不同原生技能，原行、其它表和其它所有字段保全。小精灵48005601真实标签0，破绽不借英雄普通1消费；实际伤害和切人立即销毁保持。增量导出自动补表，缺原表仍报告、冲突拒绝，三Python过；没有改战斗算法或P2/搁置动作。

47相关JS过；低韧全46原44/46失败回执保留，四变更角色8格重验全过，6个原已过格的总量/完整结算/破绽严格不变，明确与38未变源保留为46控制覆盖，不称一次重跑全46，更不认定全角色完成。唯一API53/89654244B保持。默认31.33s/imports过、JS969218B内部预览，正式总预算仍失败。

候选4/4与原5186独立4/4均一次全过：Sif0/6×1440/390、声明一韧Boss、真实拖E/两完整普通/20s切人/组移400ms/缩放横滚/两次恢复。原址64872于17:15:51终态0；八源/八主图全部实看，八份实际网页请求与CLI逐击三值/破绽/召唤结算相同。78HTTP字节、23源清单、旧5入口及原50312身份保持，无新前端/RC/ZIP/第二核心，summon-skill-info-final-health accepted=true仅指本阶段。

当前接续SUMMON_SKILL_INFO_STATE.md/ACCEPTANCE，所有本批作业终态，不重启旧句柄。下一64位EEntityTypeFilter源读取（已由当前DLL证实long/ReadInt64，不可压32或清SourceIssue），静态CD115/118服务器完整换算仍缺证据，guard保持；表现/空间诊断及其它组合、Maple/Ruby网页缺口仍在，性能线暂停。全23Goal active，整角/全角色/整仓/正式发布false，P2及两项用户搁置/既定暂缓不变。

## 当前进行：实体筛选Int64源读取

最新接续work/cn-team-switch/INT64_ENUM_STATE.md。NativeFields已按当前CLR long与MMap ReadInt64修复EEntityTypeFilter，沿原long十进制字符串表示保留高位；23角色2461处仅宽枚举字段和对应source issue精确补齐，其它字段逐项保全。55Python与28JS相邻检查过，原失败Reader兼容用例已修并留日志。当前全23零/六弦同输入复验原作业PS18288/Node55740真实live，检查点13/46，尚未完成；不重跑、不据局部绿升级全角色。原5186仍上一召唤SkillInfo已验构建969218B，新宽枚举数据未部署，P2/两搁置/性能暂停保持。

## 2026-10-29 实体筛选宽枚举：已原位交付

已按当前CLR long/MMap ReadInt64修复EEntityTypeFilter，沿既有long十进制字符串保存高位，Int32及未知/错reader行为保持。当前23角色2461处仅新增实际宽枚举字段并移除对应source issue，其余字段逐项保全；72处高掩码未转Number，小玉101010226 offset0的0与offset8的-1没有混用。表现项仍单列，不将准确读出当渲染完成。

55Python/28JS相邻检查过，完整全23×0/6一韧E→完整普通46格重验全过，逐格动作/三值总量/完整结算/击破/pending与修复前相同，只允许已精确读取的源问题消失；不是全条件/全角色完成。唯一API53/89654244B，算法未改。默认26.26s/imports过，JS969214B内部预览，正式总JS预算仍失败，不改预算/压包。

候选4/4及原5186独立4/4均一次全部过：小玉六弦花之舞/Sif实际破绽各两宽，拖拽/完整输入/组移/缩放滚动/两次恢复。原址66704于18:05:50终态0；八来源/八主图全部实看，八份实际请求CLI逐击及定弦诊断一致，96HTTP字节含全部23源/两装配表等候选，原50312身份和旧5引用保留，无新前端/RC/ZIP/第二核心。

详INT64_ENUM_STATE.md/ACCEPTANCE与int64-enum-final-health.json，accepted=true为本批范围；所有作业终态，不重启旧进程。Goal仍全23active，整角/全角色/整仓/正式发布false。下一静态CD115/118服务器完整换算、原生程序/反馈表现与空间实际影响、其它机制/培养组合继续；Maple/Ruby网页缺口和性能暂停保持，P2及两个用户搁置/既定暂缓不变。不重复本批55/28/46/4来代替新进度。

## 当前进行：反馈真实调用与Q后完整动作

接续work/cn-team-switch/FEEDBACK_CURRENT_STATE.md。本轮先核真实业务而非按旧分支改代码：原址小玉六弦花之舞请求重放证明510005/008/009/010当前已走cn-native-counter、反馈未处理为空，并非旧legacy分支，故未重复迁移或删观察器诊断。当前245 BuffElement/AliveElementSystem文本已精确复核；实际194为佩佩101008194及联合条件，旧名字/未命中不作为缺口证据。

当前唯一作业PS11596（18:23:11）全23×0/6星决技后完整普通与一韧控制场景，原runner新增Prelude参数，旧E默认不变。最新11格过0失败，尚未全量终态；先收原作业，不重启或用row.ok当全机制完成。没有生产代码/数据/原址修改，无性能工作。P2/两搁置/其他未完与完整Goal保持。

## 当前接续：Enemy技能标签取表范围修复

PS11596已经终态：46格44过2失败，均为璐璐卡零/六弦Q召唤技能31028304查询破绽标签时误用Hero表。Enemy嵌套源本已有实际skillTag=0，现按真实实例复用其本地SkillInfo，222分支同步取相同范围。7文件65项回归通过，唯一API原址53导出/89654614B；候选969280B gzip，仅内部预览、总JS发布预算未过。全46复核PS49468、网页四格强化断言PS62492，接续ENEMY_SKILL_INFO_STATE.md；未终态前不宣称全部通过。

网页首轮零弦桌面/窄屏已过；六弦测试原固定三段是假设错误，当前源和同API都确认Q后首次普攻为单个10800242水柱，随后才恢复普通三段。测试改为两套实际技能ID/完整出伤逐项断言，保留原失败，未改生产行为。佩佩E→Q→完整普攻零/六弦2格真实Lost监听核验通过，feedback-pepe-EQ-observer-proof.json；反馈已有native通路，无重复迁移。目标和P2/两搁置/性能暂停等边界不变。

## 当前接续：Enemy范围修复已原址交付，中间弦实际击破继续

19:05 ENEMY_SKILL_INFO_ACCEPTANCE.md与final-health.json已确认本批：65回归、全46控制格（旧44逐项相同/修复璐璐卡2）、候选/原址各4一次通过、8真实请求同API复算、8主图实看、96HTTP资源及旧5入口引用；原50312身份/创建/命令均保持，53导出/89654614B，原址969280B仅开发预览。没有新前端/发布包或性能工作，本批旧作业全终态。

当前唯一PS44772（19:05:36）继续全23×1～5弦Q后完整普攻的实际击破/破绽条件，共115格；旧高韧115格不能代替该触发覆盖。转LOW_BREAK_INTERMEDIATE_STATE.md，输出low-break-q-intermediate-current前缀，API保持冻结，先收原进程/检查点；不得重复或凭row.ok升级全机制。全角色Goal active，P2/两搁置及其他未完保持。

## 当前进行：伤后回调晚于击破通知

AFTER_DAMAGE_PHASE_STATE.md记录当前真实红例与修复：法兰塔E/set13在520ms破韧时，旧物理调用2→27，当前245完整本地路径是HP结算/27→2→SP。已沿原enemyToughness.afterApply延后本包伤后回调，HP-only保留原行为；不调换三值累加器或改公式。11文件107项回归通过，含盾下零HP、不击破、套装/目标条件/召唤/治疗等；候选构建成功，网页四流程正在验。

115矩阵仍PS44772/Node56768使用原53/89654614B API，作为修复前基线，不得刷新/重启。原5186仍已验Enemy版969280B；本次顺序修复还未原址交付，候选/回放/受影响矩阵须按专门状态接续。完整Goal/P2/两搁置/性能暂停保持。

## 最新接续：伤后调度已原址范围验收，0～6弦161格继续

AFTER_DAMAGE_PHASE_ACCEPTANCE.md与final-health记录107回归、候选4、原址1＋1＋2合并覆盖4、8同API复算、8实看图及96HTTP/旧5入口；原50312保持，原址969250B、唯一API53/89655246B。首次窄屏30秒超时未查明，独立复验过，保留失败，不称一次全绿/卡顿已修。无新前端、包或独立性能工作。

旧115基线已终态并独立核115/575输入/完成事实命中数之和2556/明确残项0；当前唯一PS14900/Node64696的23×0～6弦161格新版本Q后完整普通/实际击破在跑，20:09核50过0失败，API冻结。转AFTER_DAMAGE_PHASE_STATE.md，终态后显式比较旧46＋115基线，不把旧基线或本批范围验收升级为全角色完成。目标/P2/两搁置及其他剩余保持。

## 最新接续：161已核完，补真伤与护盾的工作台场景

161/161已20:30:20终态，动作/三值/完成/击破/诊断与旧46＋115基线0差异；health.rosterVerificationPending=false，残留小玉六弦表现提示保留。全部旧作业终态，原API53/89655246B/原址969250B/PID50312保持。

转REAL_SHIELD_STATE.md：真实卡塔露护盾＋枫糖199008302真伤在Boss有数值盾时旧guard中止，现源码按当前完整实体扣血链修复，81不同检查分文件通过。新源码尚未API/原址交付；下一沿原参考面板/共享baseline暴露目标盾，旧档0默认、保存恢复及原Workbench验收。静态CD24直接调用与网络终点/Lua扫描已补来源边界，尚无完整静态换算不清guard。全23Goal/P2/两搁置/性能暂停保持。

## 当前：目标参考盾与报告已接，候选构建中

REAL_SHIELD_STATE.md为当前接续。共享targetShieldValue/0默认、单角/队伍/旧入口、存档恢复、原面板与敌盾报告投影均已接；14文件167不同检查有当前分阶段通过证据，唯一API53/89656227B已原址刷新。build exec98016在跑默认/imports/CN staging，之后原四个零/六弦×双宽真实拖拽/两完整连段/组移/保存恢复流程和同API回放。原5186仍969250B/PID50312，尚未更新新盾参数；不拿单元或list当网页验收，不重新打RC/ZIP。

## 当前：真伤与共享参考盾已更新原址，最后实流程在验

新viewport候选4/同API4、全23角色有盾46格（10+36）均过；167不同检查/14文件证据保留。截图发现并修了新两列表窄屏剩余量不可见，新增视口断言，当前4图实看。原5186已21:58更新969512B、API53/89656227B；当前唯一PS11112原址real-shield-live四格，随后回放/看图/CIM/HTTP最终审计。接续REAL_SHIELD_STATE.md，未终态前不称原址通过；全Goal/P2/两搁置/性能暂停保持。

## 最新：本批真伤/盾已完成原址范围验收

REAL_SHIELD_ACCEPTANCE.md和final-health accepted=true已核：167不同检查/14文件、全23有盾46、当前viewport候选4/原址4一次通过、8同API复算/8实看图/96HTTP、原50312身份与旧5入口。原址969512B、唯一API53/89656227B，无新页/新核心/RC/ZIP。可在原目标参考面板配置护盾，跨角色共享并保存恢复，报告正确区分敌盾与生命。

所有本批作业终态，API无消费者，不重复已过矩阵/流程。继续完整全23目标而非标完成；静态115/118完整换算、其它组合及Maple/Ruby网页缺口仍待，性能暂停/P2统一未接/两搁置和原场景保持。下次先读REAL_SHIELD_STATE.md顶部与当前源，再选真实剩余机制。

## 当前接续：SpecialState整数元素与实例窗口

转work/cn-team-switch/SPECIAL_STATE_INJECT_STATE.md。本批已按当前客户端补佩佩10100843四段蓄力211～214与诺诺Q199003013的GetElement默认根、公式与206定义依赖；定义加载不等于零弦启用六弦。运行时沿真实Start/End与现有native属性核心施加/释放，Cover旧实例End不删新实例，FreeElement不伪造自然Lost。源绑定窗口也进入同一报告投影，原属性表补“动作窗口结束”。移动速度名称来自当前battle_info/lang_battle_info；没有静止Boss伤害加成。

最终13文件152项（含两角色0～6弦14和切人留场1）与Python闭包5通过；默认/imports/CN候选通过。候选6／原址6均一次通过，12网页实请求同API逐击与属性窗口一致、12主图＋6窄屏结果列图实看、96HTTP资源及原50312/旧5入口保留。原工作台已更新970401B，唯一API53/89661955B。详SPECIAL_STATE_INJECT_ACCEPTANCE.md和final-health，accepted=true仅本批范围；全角色Goal active，整角/全角色/全仓/正式发布仍false。全部本批作业终态，不重跑已过证据。下一实际剩余组合/静态CD115与118完整转换/Maple与Ruby旧网页缺口继续，用户两项搁置、P2统一未接、性能暂停保持。

## 当前：层数操作回执与全角色E/Q/重击组合

2026-10-30，转LAYER_CONTROL_RECEIPTS_STATE.md。全23×0～6弦高培养/一韧/E→Q→重击1600ms声明输入的161格已完成数值基线；非Charging动作保持原规则。严格审查确认Ruby重击装填本体无直接伤害，回执却缺动作/时间，排队Buff请求还误报未执行。现沿原LayerControl补上下文与派发状态，在原报告资源区域展示请求及接收状态，库存仍由原核心算，不造伤害。

首11文件130项通过（含真实Ruby空弹→完整射击、E/Q/H两弦和报告），唯一API原位53/89663213B。当前161保存输入回放session90198、默认/imports/CN候选session52610；原5186尚970401B，网页四流程与原址交付待验。没有新前端/包/第二核心或性能工作；旧全仓残项的主角5和米砂Q6条已复核为当前15项通过，不再当待修，严格几何1条仍留。完整Goal及其它边界保持。

本批最终见LAYER_CONTROL_RECEIPTS_ACCEPTANCE.md及final-health：130相关、161保存请求数值/时序/完成与击破对照保持，最终候选4/原址4及8同API实请求、8主图＋4窄屏结果图/96HTTP/原50312与旧5入口均核过。原址已更新970940B，API53/89663213B，所有本批作业终态。初次空轴ready测试错误和严格审计对忽略松手/非伤害装填的错误假设均有记录，未改游戏规则迎合断言。完整Goal仍active，其余未完/两用户搁置/P2统一未接/性能暂停保持，不把本批短流程代替Ruby full41或整角验收。

## 当前接续 静态冷却字段与Lua解析质量

2026-10-30，STATIC_COOLDOWN_FIELD_FINDINGS.md记录新134字段CIL引用与网络实际调用/缓存闭环；该入口非静态转换器，Lua九UI模块10处直接索引也经bytecode核为读取。可检索历史报告正文未给公式，31未知格式载荷及别名/反射/服务端仍有边界；静态115/118不猜、不解除未接提示。

实际修复了导出质量漏检：一份当前Lua退出0却丢失冷却对象赋值，现窄匹配触发原Java后备、无后备partial。31项测试、8有效复用/1实际修复，错误文本与bytecode保留，原客户端只读。原API/工作台未变，未新构建/发包或恢复性能线；所有本轮作业终态，完整全23Goal及既定边界继续。

## 当前接续：三人轮换与开场切人已原址范围验收

2026-10-30，THREE_ACTOR_ROTATION_ACCEPTANCE.md与final-health记录两处修复：条件逻辑被动19900842的延迟四击按实际触发实例比较，避免原输入误报打断、保留真实漏伤；0ms切人的P1入场窗口按原下一20ms更新执行，区域初始查询明确world phase0。P2仍统一未接，宿主相位仍为声明参考。

此前七文件54项/两队0与6弦四格（两格逐击前后比）/四反例保留；最新五文件46项含0/6开场与原六弦17输入通过，两批有重叠不相加。当前候选2/原址2一次通过，四网页实请求同唯一API逐击/印记/切换与完成一致，八主图＋一A3实际完成状态图实看，96HTTP/原50312身份/旧五入口已核。原工作台已971478B，唯一53导出89666061B；仅开发预览、正式预算false，没有新页/新核心/发布包或性能修改。

网页代表范围为小玉/枫糖/米砂零弦1440宽17输入两完整连段、小玉/枫糖/星峙199001六弦390宽12输入一返回链；不是主角六弦17输入网页通过。该长轴仍有30秒追加/组移失败，早期真实超时和测试误等必有timeline请求的错误原件均保留。全部本批作业终态，无API消费者；下一继续其余入/退场与P1条件组合的真实剩余路径，Ring/Creator、静态115/118、Ruby full41等原缺口保持。法兰塔11100141/form0与莉莉10200149/form2用户搁置、固定2m不攻击默认命中、独立性能暂停和全23Goal继续，整角/全角色/整仓/正式发布未完成。

## 最新接续：全23开场/切回双E与P1已范围验收

2026-10-30，转OPENING_PASSIVE_ROSTER_ACCEPTANCE.md与final-health。全23×0/6四切人/两E/P1参考46格通过，核全部三值/主生命周期/切换/离场/P1/回血/召唤对原46保持；两个真实逐击对照保持。修后排Ruby第二E报告误查首位槽位、最后切人后自然召唤参考过期，未改伤害/AI/CD，真打断反事实仍在。相关32及48两批有重叠不相加；当前P1 tag0来源及P2排除、Sif立即消失、Aeniss无受击不触发受击加成均核过。

候选4/原址4均通过，八实请求同API逐击/三值/P1/充能/切换/完成一致，16轴/结果图及四窄屏列记录已核，96HTTP/原50312身份/旧五入口保持。原工作台已971498B，唯一53导出89666187B；仅开发预览，正式总预算false，无新页/新核心/发布包或性能修改。所有本批作业终态，无API消费者，不重跑46/161。

这是E与切回的固定参考，不代表全动作/全培养/全角色网页完成。13格仍保留弹体空间/表现或小玉定弦诊断；下一优先枫糖Ring当前出生/销毁及数值链，Creator/静态115与118/其它动作培养/Ruby full41和原长三人30秒限制等缺口保持。P2与两用户搁置、2m固定不攻击默认命中、独立性能暂停和完整全23Goal继续。

## 最新接续：枫糖Ring发射与子弹生命周期已范围验收

2026-10-30，见work/cn-team-switch/RING_SHOOT_ACCEPTANCE.md及ring-shoot-final-health.json。Ring布局4沿原发射钟/共享世界执行，从ringShootDataConfig取实际子ID199008013；当前3500/600为5轮，初始化立即发射，保留float32更新、扇区/间距/点寿命/30次尝试和子弹移除。显式局部帧及逐发射器种子参考不等于真实世界矩阵或Unity全局随机；两项observed仍false，不宣称全部Lua/服务器出生回调已还原。

七文件102项通过，当前Maple0/6六输入各两发射器×5轮、10个唯一子弹出生/终止，全部原逐击、三值、主生命周期、P1/回血/资源保持。原报告可见实际轮次/数量/状态与参考边界，390宽四列同时可见。最终viewport候选4/原址4一次通过，八实请求同唯一API逐项一致，16主图及4窄屏列记录实看；96HTTP/原50312创建时间/命令/监听、23源清单/两装配表和旧五入口保持。

原工作台已973256B，原位API53导出/89673795B，只有开发预览，正式总预算false；没有新页/新核心/RC/ZIP或独立性能工作。所有本批作业终态，无API消费者；下一Creator实际targetCollider中心绑定/当前可达机制，静态115/118、其它动作培养、Ruby full41及旧长三人网页限制仍待。完整全23Goal active，整角/全角色/整仓/正式发布false；P2和两用户搁置/固定场景保持。

## 最新接续：小玉创建者回追已原址范围验收

2026-10-30，见work/cn-team-switch/CREATOR_TARGET_ACCEPTANCE.md及creator-target-final-health.json。按当前245实际InitCollider/AliveCollisionSystem、默认模型空Collider及运行时表绑定101010003的Creator回追；中心来自单位104018的height/2，离场禁用后有效owner仍追空bounds中心，弹体按自身寿命结束。原共享世界/追踪/离场phase复用，真实世界矩阵、Unity转向舍入及宿主phase仍未实测，完整碰撞能力未升级。角色源仅加两键且其它字段保全，两原导出入口补runtime表，不再借旧collider串。

137相关JS检查（38源/连段/切人、55报告、44时间轴）及15Python通过。0/6完整五段与三段后2000ms切人四格，原逐击、三值、生命周期、切换/离场/P1/资源与其它所有报告章节保持；四条原空间条件仍留。修Shift范围多选提交未转移键盘焦点导致Delete改能量的真实问题，沿原组件最小补焦点，非独立性能。

最终候选4/原址4一次过，覆盖0/6×1440/390：完整拖五段→明确删A4/A5→切米砂→全组移400ms→缩放/滚动/保存恢复→报告。三段编辑轴不冒充完整五段后切人。八实请求同唯一API严格一致，16主图实看，96HTTP/23源清单/两装配表、旧五入口与原50312创建/命令/监听保持；原失败和测试工具错误原件保留。

原5186已974650B，原位API53/89680182B，正式总预算false，只是开发预览；所有本批作业终态，无API消费者，无新页/新核心/RC/ZIP。下一按全23公开动作与七弦派生替换定位未覆盖真实可达条件分支，继续具体机制，勿重跑已验46/161或静态CD旧检索。静态115/118、Ring矩阵/Unity随机、其它培养/装配及Ruby full41/旧长三人网页限制仍在；完整全23Goal/P2统一未接/两用户搁置/固定2m默认命中/独立性能暂停继续，整角/全角色/整仓/正式发布false。

## 最新接续：提前松键补验收完成，生产版本保持

2026-10-30，见work/cn-team-switch/CHARGING_BOUNDARY_ACCEPTANCE.md及final-health。已有1600ms全23×7的161格不重跑，本轮对含Charging配置11角色执行七弦、高培养/一韧/百万HP、E→Q→0ms重击。保留22端点＋新55中间弦77/77，独立核输入/培养、来源窗、真实后继、完整命中/资源/击破；42格实际释放（含卡塔露7格收盾零伤）、7格无响应窗、28格未进入Charging，不能混称77次蓄力成功。

原5186璐璐卡0/6双宽四流程一次通过：真实E/Q/H拖入、0ms编辑、组移400ms、缩放滚动/保存恢复、短按后继三正伤。四实请求同API严格一致，8主图＋2窄屏状态图实看，96HTTP/原50312及构建文件未改均核。0ms是最早松键请求，sourceFrame须严格晚于配置frameIndex30，实际31帧衔接，不把占轴当0。未改运行时/数据/API/构建，未重部署/发包；原974650B/53导出89680182B及正式预算false保持。

全部本批作业终态，无API消费者。当前245新鲜条件数组源码另确认空条件返回false，不能凭共用技能在加载列表就加开场伤害，也未排除显式调用。下一CHARGING_ENTRY_CROSS_NEXT.md，沿实际A3/E/Q/入场窗口进入阿比/艾妮丝/姬瑟贝露的条件蓄力，补现有证据未覆盖的交叉；法兰塔10/2无当前可达证据不造动作，亦不回用户搁置111。完整全23Goal/P2统一未接/两搁置/固定场景/性能暂停继续，静态115/118、真实空间和Ruby full41/旧长三人网页仍未完成，整角/全角色/整仓/正式发布false。

## 最新接续：条件重击分技能等级已核，转明确剩余项

2026-10-30，见work/cn-team-switch/CONDITIONAL_HEAVY_LEVELS_ACCEPTANCE.md及final-health。三角入口原已接，本轮以普攻11/触发技能12及反转、首位12/后排阿比11的入场重击，核九项/33真实包。技能命名空间/元素/等级、原表覆盖行与实际formulaParameters逐项一致，不只看标签。无串用、无游戏规则或生产修改。

原址current四流程一次过：艾妮丝2弦/姬瑟贝露1弦双宽，高培养/分技能1与2，E窗口内拖H/600ms、组移400ms/缩放滚动/保存恢复。恢复后普攻11/星鸣12正确，H七/四次正伤，前置E尾伤完整、complete-follow-through零漏伤。四实请求同API相同，8图实看，96HTTP/原50312/构建未改已核。首轮空轴误等ready是测试错误，改idle并保留失败；无运行任务/API消费者，原974650B/53导出89680182B及正式预算false保持，无新构建/部署/RC/ZIP。

下一CURRENT_REMAINING_IMPLEMENTATION_NEXT.md：核静态115/118报告未审媒体与Office Math是否提供当前源码定位线索，历史报告不能替代当前权威或互引当验证，旧134字段/2858 Lua不重扫。Ruby full41/旧长三人网页实际阻塞另保留，只做必要具体可用性修复，不转独立性能。三角入口/九项/77/旧161不重做，全23Goal/P2/两搁置/固定场景及既定暂缓继续，不新增三维实机前置，整角/全角色/整仓/正式发布false。


## 最新接续：彻底清理五档与共同消费容器已原址验收

2026-10-31，详work/cn-team-switch/GISELLE_SOUL_ACCEPTANCE.md。已补真实299/499消费父Buff目标可见性、源世界钟/目标更新相位和并存寿命，灵子10255五档正式可配装；重击自身动态222与Q全队7沿原核心、原EffectTimeline执行。原有只有队伍库存而无目标父容器的假阴性已修，零消费/短蓄/库存不足仍不触发；实际切人保留受益者与24秒到期，不改伤害公式或复制UI规则。

218不同检查、默认构建/引用/CN候选通过；候选4与原址4一次过，覆盖两宽7/8输入、真实整套普通、多选组移400ms/缩放横滚/保存刷新。八网页请求同唯一API完整报告逐字段一致，16图实看，窄屏右端列已实际横滚，12当前HTTP/旧5入口及原50312身份保持。原5186已975123B内部预览，唯一API53导出/89682804B，正式总JS预算仍false；无新页面/核心/RC/ZIP。全部本批句柄终态，不重跑。

下一AFTER_HEAL_SP_NEXT.md：嘟噜的自我修养1901150治疗后回能，先复用真实44/原SP执行及每人资源账本。静态115/118、Ruby完整41网页和其它机制仍未完。报告媒体已一次核完未补冷却公式，Ruby显式缓存0命中不启用，不重复这两条调查；P2统一未接/两用户搁置/固定2m/独立性能暂停及完整全23Goal继续。整角/全23/整仓/正式发布仍false。


## 最新接续：治疗触发回能已原址范围验收

2026-10-31，详work/cn-team-switch/AFTER_HEAL_SP_ACCEPTANCE.md。嘟噜的自我修养五档已沿同一触发器/源治疗回执进入原三值调度，给真实治疗者回能，保留过量治疗、6秒间隔、同帧多目标、不分享和上限。98能量E后Q可合法释放；零效果与借未来回复均被真实SP准入拒绝。直接装备回能同时区分生成7与封顶实际2，原回能报告显示实际量与因果。

214不同检查、默认构建/引用/CN候选过，候选4/原址4一次过，覆盖两宽完整普通、实拖/组移400/缩放横滚/保存刷新；八网页请求同唯一API完整报告一致，16图实看/14HTTP/旧5入口/原50312保持。原5186已975957B内部预览，唯一API53导出/89687972B，正式总JS预算仍false，无新页面/核心/RC/ZIP。首轮146过1旧预期失败及最终147复验均保留，非整仓全绿。全部本批句柄终态，不重跑。

下一AFTER_GET_ELEMENT_NEXT.md：原生10获取元素事件及相关灵子，先核玩家/角色/Item转发与真实阳性，不从44或UI名字猜事件。P2统一未接/两用户暂缓/固定2m场景/独立性能暂停及完整全23Goal继续；静态115/118、Ruby41网页和其它机制/培养/装配仍未完成，整角/全23/整仓/正式发布false。

## 最新接续：共享印记获取、治疗与调谐灵子已原址范围验收

2026-10-31，详work/cn-team-switch/AFTER_GET_ELEMENT_ACCEPTANCE.md。真实Player共享获取沿当前本地复制链向各LocalControlled Hero发10回执，不重复加库存，保留实际穿戴者与来源角色。小小木雕五档治疗属性、治疗物出生和主人过期后NPC快照，以及一梦千约五档属性229、全队叠层/刷新/上限/到期已接原Native世界；真实兰香子→璐璐卡Q冰消费提高超限伤害，削韧/SP及普通无超限伤害保持。冰父399按当前源0寿命处理，不再套固定100ms。一梦“携带者在场”文案与本地注册/复制链缺前台条件的差异在原报告显式保留，后台仅来源参考、未实机互证。

272不同检查、30份受影响角色旧请求逐项保持、默认构建/引用与候选通过；候选4/原址4一次通过，两宽实拖E/Q、完整普通、真实切人、组移400/缩放横滚/保存刷新均保留。八网页请求同唯一API完整报告一致，16图实看，14当前HTTP及旧5入口/原50312创建命令监听保持。原5186已978226B内部预览，唯一53导出/89712096B，正式总JS预算仍false，无新页/核心/RC/ZIP。全部作业终态，不重跑本批。

下一CURRENT_SCENE_REMAINING_NEXT.md先核当前场景真实动作/机制与完整网页缺口，不按旧静态记录数宣称剩余动作数或重跑旧46/161。Ruby完整41/旧长三人17输入、静态115/118等原缺口未关闭；P2/两用户搁置/固定2m默认命中/独立性能暂停和完整全23Goal继续，整角/全23/整仓/正式发布false。

## 当前工作：红宝石完整连段与切人操作

2026-10-31，状态见work/cn-team-switch/RUBY41_UNBLOCK_STATE.md。保留原41输入、两套18连、组移/缩放/保存恢复及30秒ready/90秒报告要求。复用已有同一Linear批处理并保护新seed边界；原Native查询只读来源JSON快照、同状态连续重复查询和未消费summary计数减少重复工作，数值校验、资源/事件/最终结算保持，未开启旧0命中前缀缓存或新增解释器。

当前78不同检查、原18请求与21切人请求完整报告对照、四份AfterGet真实网页请求保持。候选final的真实首18已在约27.5秒返回，失败推进切人21输入；最新21本地约29.7秒，尚待light-native候选真实网页。第一轮失败及无收益实验均留存，不把本地耗时或局部通过当完整41验收。原5186/50312/978226B仍保持，当前唯一API53导出/89713703B，尚未将本批更新原址或生成发布包；完整全23/整角/整仓/正式发布均未完成。

后续真实验收已推进：light-native首18/21切人/米砂E后22输入分别21.814/26.257/28.580秒，卡在切回红宝石的23输入，第二套18尚未拖出；三人六弦原17也仍追加超时。23完整同API基线和当前CPU已存；无充分收益的program/ordinal索引已撤回，恢复78项已验证源码，原址不动。所有作业终态；下一从原共享执行通路减少单次编译内的历史重放，不只做跨请求append缓存或用短轴替换组移/恢复。完整范围与所有已知缺口保持。

## 2026-11-02：原共享世界的动作形态与来源前缀（验收中）

详work/cn-team-switch/LAZY_PINNED_SOURCE_PREFIX.md与STATE.md。原共享世界在动作实际open前读取原Native形态与轨道组，保留所有控制、时钟、来源、重叠和退场校验；仍有其它活跃主技能/退场未结束时沿原前缀。子独立技能从根完整指令和实际轨道组创建，低层默认仍返回完整runs，仅明确shared生产调用选入延迟。对来源skillSubSkillPairs不可能匹配的技能不重建初始轨道组查询；真正E/Q锁组保留。

同一编译内以完整已观测来源上下文复用有限属性/形态读数，旧通用含函数输入缓存保持disabled，不跨请求保留世界状态。无收益的对象组缓存和无目标index零值捷径已撤回。最终9文件43项通过，原23请求13.362秒、原第二18请求38.189秒，整份报告分别与旧基线一致；默认构建/生产引用/diff通过，候选980268B总JS正式预算false。原完整41与三人17网页仍待此次实际流程复验，不据本地加速宣称完成；无新页面、核心、RC或ZIP。

后续三人17候选通过、原址独立仍最后小玉5段超时。已将只有当前形态的读取截在动作起点，prior-bond强化重击/属性与初始轨道组仍保持完整未来窗口；两类前缀分别保存，避免混用。原17完整报告及四份灵子旧请求保持，最终19文件98项通过，默认25.82s/生产引用/diff通过，候选980306B原17一次过2.7m且两图实看。新网页请求/报告与本步已同API回放源完全相同（专门parity文件）。当前正将980306B沿原5186进程原位更新并做原址独立复验，未通过前不写accepted。Ruby原41第二18仍超30秒，完整Goal继续。

本批已原址范围验收：SHARED_SOURCE_PREFIX_ACCEPTANCE.md / three-actor-form-horizon-final-health.json。新候选1/原址1分别一次通过2.7/2.6分钟，原17完整请求同API直接报告一致，四份旧灵子报告保持，4张轴/印记图实看、31项新旧资源HTTP及原50312创建身份保持。原5186已980306B内部预览，无RC/ZIP，总正式预算false；唯一API现场为54导出/89728189B，旧53数字是过期证据计数，不据此重建。全部作业已终态。本批仅关闭原三人17操作阻塞，Ruby41第二18、静态115/118与其它覆盖边界仍未关闭；完整全23目标继续。

## 2026-11-02：原完整41与三人17操作均已原址范围验收

详work/cn-team-switch/RUBY_FULL41_ACCEPTANCE.md与ruby41-report-render-final-health.json（本批accepted）。沿原Linear同次展开的严格有效前缀复用已执行形态与有限属性操作数，原公式/分支/锁组/时钟/全部事件仍执行；身份/时点/参数/执行实体等不匹配及边界后、future-bond/派生/未知回调均原路。数据不跨请求、无Project字段或新计算器/页面。三条无收益的效果规范化缓存/追加前缀均完整撤回，失败留证。

原报告发现约22.6MB静态来源在567次滑块操作中反复序列化，已沿原Vue子树/曲线路径按报告复用，动态事件与新报告正确刷新；原始来源仍完整可查。172不同相关检查通过。候选3/原址3一次过：Ruby4弦高培养原41两宽（两18、36完整普通、132普通正HP包、资源411/412各38、567事件、多选400ms/缩放滚动/保存恢复）及原三人6弦17。原址第二18为17.308/18.222秒、组移15.723/17.291秒、恢复16.004/17.458秒，原30/90/600时限均保持。六份实际网页完整报告同唯一API逐字段相同，四旧灵子报告保持，12图实看、31新旧资源HTTP及原50312创建身份保持。

原5186已982209B内部预览，唯一API54导出/89735840B，旧资源保留，无RC/ZIP，总正式预算false，全部本批作业终态。下一FULL_ROSTER_COMPLETION_AUDIT_NEXT.md按当前23角色真正可达机制/动作/培养分支审计覆盖缺口，不把旧23单E诊断或本批两种轴当全角色完成。全23Goal active，整角/全23/整仓/正式发布false；P2/两搁置/固定场景等约定保持。

## 2026-11-02：全23低血量与暴击组合核对

详work/cn-team-switch/CONDITIONAL_SEQUENCE_ACCEPTANCE.md。复用原公开动作审计入口，仅增加既有baseline的初始生命/普通暴击参数与观察回执，原Worker在44%生命、高培养、0/6弦E→Q→1.6秒重击共46组合完成。1802次判定、114次暴击、67次有效治疗共20025；实际形态/来源后继/完整性、削韧/净SP逐项保持。忒拉拉的满血高伤通过当前274/275生命条件与273攻击Buff、同血量暴击四格对照核清，初查错误比较与原失败证据保留，未改公式。当前空间/表现诊断保留，不冒充碰撞互证。

本批workerCombinationAccepted=true仅限该组合；无新网页验收、生产修改、API重建、构建或发布包，原工作台保持。所有作业终态，完整全23目标仍active；整角/全23/整仓/正式发布false。下一核当前目录纯常驻属性灵子与真实未接条件，沿原initialEffects和属性执行，不以重复矩阵或性能工作替代接入。

## 2026-11-02：八种常驻元素伤害灵子已原址范围验收

详work/cn-team-switch/PERSISTENT_SOUL_ACCEPTANCE.md。残局、传承、淳朴之音、分道扬镳、魂引、禁呪、命土、往事的五档650/812/975/1137/1300沿原initialEffects与属性执行链接入；只增40profile，415其他及10套装保持。当前245实际重读17图68对象，9种clear74的生命周期仍未接，不能直接当永久增益。

40组真实伤害消融和2边界通过，187不同相关检查通过；候选4/原址4两宽真实E/整套普通、多选400、缩放横滚及保存刷新通过。原址窄屏最右列实际核受益者与0→1层，八网页完整报告同唯一API逐字段一致，动态归零后HP增益消失、削韧/SP保持。14图实看，75当前HTTP与旧5入口资源、原50312创建命令监听身份保持。

原5186已982199B开发预览，唯一API89735567B/54导出；正式总JS预算仍false，无新页/核心/RC/ZIP。全部作业终态。下一PERSISTENT_SOUL_CLEAR_NEXT.md核来源下场/死亡/脱战清理与真实初始化。当前75灵子目录0叠24有自动路径、51待，仅诊断不作为获取/完整接入率；全23/整角/整仓/正式发布仍false，完整Goal与既定暂缓范围保持。

## 2026-11-02：带来源清理常驻效果的核心进展

详work/cn-team-switch/CLEAR_SOUL_CORE_PROGRESS.md。复用原实际退出图投影与装配事件器，接入Source匹配清理、接收英雄更新顺序及无回执不补初始化；没有把切人35直接当离场。9种当前配置的Awary条件、来源回调及未观察服务器回执边界已记录，45档完成有界来源编译，产品目录仍未启用。

154不同相关检查通过，内存R7十输入/完整5普通/两切人证实0ms施加、15460ms实际离场移除、首E暴击率1000对归零500、回场E500；这是本地参考，不冒充实机。新唯一API89739617B/54，旧四网页完整报告及归零对照保持，默认构建与引用检查通过。原5186维持上批，未新跑浏览器、部署或发包。下一补其余实际数值、治疗/回能/召唤快照与Native重放，再合并产品和原工作台验收；完整全23目标仍active，整角/全23/整仓/正式发布false。

## 2026-11-02：九种来源清理灵子已在原工作台验收

见work/cn-team-switch/CLEAR_SOUL_ACCEPTANCE.md及clear-soul-final-health.json。苍鹰／狼魂／夜鸮图腾、森境／水境／岚境／焰境之灵、黯星花、怀疑的五档45profile沿原属性与实际离场回执接通，其余410和10套装保持。普通切回不自动恢复的当前代码参考及服务器未互证、固定超限sample1，均在原报告说明。

45数值／输入及10边界、280不同相关检查／12文件、候选6／原址6一次通过；12实际网页报告与唯一API完整逐字段一致并有归零因果，21图实看、78当前HTTP／旧5引用／原50312创建命令监听保持。多选400、缩放横滚、完整普通、保存恢复与窄屏右列通过。原报告后续队员装配被隐藏的问题已修；兰香子E提前接Q真实漏召唤尾段的警告保留。

原5186为983267B开发预览，唯一API89753161B／54导出；正式总预算false，无新页／核心／RC／ZIP，全部本批作业终态。75项灵子0叠33有自动路径／42待仅是绑定诊断，完整全23／整角／整仓／正式发布尚未完成。下一AFTER_SKILL_SOUL_STATE.md先接陪伴与汁石的真实AfterSkill，不恢复性能或压包。

## 2026-11-02：陪伴与汁石的真实技能结束机制（原址复验中）

当前接续见work/cn-team-switch/AFTER_SKILL_SOUL_STATE.md。陪伴与汁石的10档源表达已沿原角色实际停止、装配事件器和属性链接入；10数值档及5边界（含两角色6弦）、234不同检查／10文件通过。候选四例完整普攻、零蓄力、多选400、缩放横滚、两切人及保存恢复一次过，四份网页完整报告同唯一API严格一致并有属性归零对照；四停止表实看。

原5186已原位984055B开发预览，原50312／创建命令／旧资源保持，唯一API89757382B／54冻结。当前唯一81288正在原址独立四例，尚未收live／四整报／18图／HTTP前不称本批accepted。无新页／计算核心／RC／ZIP，正式总预算false，完整全23／整角／整仓／正式发布尚未完成，不开启性能或压包支线。

## 2026-11-02：两种技能结束灵子与切人漏回调已原址验收

当前完成见work/cn-team-switch/AFTER_SKILL_SOUL_ACCEPTANCE.md和AFTER_SKILL_SWITCH_ACCEPTANCE.md。陪伴／汁石五档10profile已接通真实AfterSkill6，其他445和10套装保持。补验发现共享主循环在退场图前关闭被切人窗口截短的主技能，导致SkillStop／AfterSkill丢失；已用5行将关闭交回原退场运行时，客户端CommonSkillState.Leave／CanvasStopSkill→SkillStop→AfterSkill调用路径及实际HP对照均核实。

强制E2300真实触发，合轴H6000→6140→6600才停止；镜头前仍拒绝，结束不等于漏伤，两例完整命中正确显示“切人，命中完整”。258不同相关检查／15文件、新候选4／原址4一次通过；8新网页整报与唯一API严格一致／仅属性归零、旧4实际整报保持，18新图实看，75当前HTTP／旧5引用／原50312创建命令监听保持。6完整普通一次拖入、零蓄力、多选400、缩放横滚与保存恢复均验。

原5186已984108B开发预览，唯一API89757563B／54导出；正式总预算false，无新页／核心／RC／ZIP。全部作业终态，无消费者。当前75项0叠35自动路径／40待仅是绑定诊断，完整全23／整角／整仓／正式发布尚未完成。STATE已保留完整过程后精简，下一AFTER_SKILL_SOUL_NEXT.md先厨房的秘密229百分比叠层，再充能时间限时Buff包，不恢复性能或压包支线。

## 2026-11-07：红宝石星决技正文倍率核对

见work/cn-team-switch/RUBY_Q_DESCRIPTION_AUDIT.md。按10300213同级覆盖与已解析25个普通伤害包，1级1037%对正文1212%，12级2177.7%对正文2545%；1～12级都与“再加一次103002184同级倍率后取整”吻合。当前245五叶已重读、唯一Core的有效1／12级及公式trace已验证，不能混用星赋加级后的3级首轮结果。

11月9日补查：从当前客户端重读72条控制轨，25个直伤窗的五叶次数与当前核心逐项相同。103002184只在第300帧独立技能轨引用一次；同目标重复间隔9999ms，同帧另一窗口只施加自身属性。未取得实机计数，不按正文补发伤害。

这说明当前原生解析路径与正文总倍率不一致，未证明实机必然少伤害；第二次触发是否遗漏与文案是否未同步仍需核查。印记超限／后续强化普攻另算，不凑攻击力倍率。仅新增本地核查证据，无生产数据／公式／API／原址或发布包变更，全部作业终态。

## 2026-11-08：厨房的秘密五档已接入原工作台

见work/cn-team-switch/KITCHEN_SOUL_ACCEPTANCE.md。灵子10037/1900450的真实BeforeSkill5+Tag3、229百分比、12秒/最多3层/满层刷新沿原属性与超限执行链接通；当前五档覆盖6.5/8.12/9.75/11.37/13%，不使用原叶默认10.3%。只改5profile，其余450/10套装及原来源历史保持。

真实消费五档HP15731/15808/15886/15961/16038，对仅归零15424，削韧/SP保持；到期与错技能负例通过。228不同检查/7文件、候选2/原址2、4份完整网页JSON严格同唯一Worker及仅属性归零、6图实看、130当前HTTP/旧5引用/原50312身份保持。11输入/5完整普通/2切人、多选400、缩放横滚、保存刷新恢复均验。显式回调叠层测试不声称角色可绕过技能冷却。

原5186现984096B开发预览，唯一API89755210B/原54导出，无新页/核心/RC/ZIP；正式总JS预算仍false。全部作业终态，无消费者。当前75灵子0叠绑定诊断36有自动路径/39待，完整整角/全23/整仓/正式发布尚未完成，目标active。下一ENTRY_BUFF_SOUL_NEXT.md先接充能时间6秒Buff父子、实际星携释放与来源离场清理，不转去性能/压包；红宝石Q差异继续待核。

## 2026-11-08：充能时间五档父子Buff已原址范围验收，整仓测试继续

见work/cn-team-switch/ENTRY_BUFF_SOUL_ACCEPTANCE.md。10147/1900110的BeforeSkill5+Tag22沿原原生队列执行真实父Buff/永久属性子项，保留各自身份、档位覆盖、6秒来源寿命、Cover/旧期限校验、实际退场接收者更新清除；没有把子项压平为独立常驻或引入另一套时钟。五档13.5/16.87/20.25/23.62/27%，四位适用角色实际星携→重击均有削韧收益，HP/SP/普通保持；冷却未好允许切人且不补星携/Buff。

271不同相关检查/15文件，候选4/原址4一次通过；15/17输入、7完整普通、2零蓄力、3/5切人、多选400/缩放横滚/保存恢复均验。8份同版本完整网页JSON严格同唯一Worker，并仅归零原生子参数验证因果；12图实看，130HTTP/旧5引用/原50312身份保持。只增5profile/3定义，原450/10套/4定义与旧来源历史保持。旧厨房两整报除新增来源/合同的hash身份外其余字段保持，不恢复哈希门禁。

原5186已985126B开发预览、唯一API89774058B/54，无新页/核心/RC/ZIP，正式总预算仍false。整仓原作业28934仍在运行，必须续收而不是重启；已独立复现cnNativeTrackReference的一项目标丢失/重获后换运动方案的坐标断言（2过1失败），尚未来源核查/汇总，不能称整仓通过。当前75灵子0叠绑定诊断37自动/38待，完整全23目标保持active。下一AFTER_ENTRY_BUFF_NEXT.md；三个后续控制图当前245共17对象已读，未改后续产品数据。

## 2026-11-08：整仓初跑终态与分轮补充复核

见FULL_REGRESSION_SUPPLEMENT_REVIEW.md。原28934已终态exit1，621文件/4542用例，4534过8败，原件全部保留。四项旧断言/夹具分别按当前C#换轨迹起点、既有零时刻切入P1更新、实际消费容器时钟和接收者元素配置对齐并单独通过，生产逻辑未改。四项历史二测资格/奇波源图检查因可选外部Unity档案实际缺失明确跳过；数据生成器仍缺源拒绝或返回44未解析，不伪造旧证书，不恢复旧档案/哈希门禁。

原全量与精确补测逐用例汇总（同名参数化保留序号，过滤项不计通过），加新增650/公式1007来源参考后，当前622文件/4543用例：4539过、4可选历史档案跳过、0未解决失败。availableCurrentChecksAccepted=true，freshFullCommandAccepted=false；不说原命令一次全绿。所有本轮句柄终态，无活作业/API消费者。原5186/50312、985126B、唯一API89774058B/54保持，完整全23/整角/正式发布仍未完成。

后续真实接线：功夫是这样的！公式1007读取J650且要求>K1（至少2土印记），F550未用；当前共享Self查询、源序边界与函数结果已验证，外装配回调尚未接。修行中条件8已由当前ConditionFactory/枚举/CheckElementTypeChecker证实只读param2，param3未用，不应盲拒。源17对象不重复导出；下一按AFTER_ENTRY_BUFF_NEXT.md复用现有原生Self查询与真实AfterSkill停止，继续剩余机制。

## 2026-11-08：共享印记条件已在原工作台范围验收

见KUNG_FU_SOUL_STATE.md／KUNG_FU_SOUL_ACCEPTANCE.md。功夫是这样的！10011／1900530沿真实AfterSkill6、Tag3及公式1007读取同一原生库存，施加全队攻击百分比，五档7.5／9.37／11.25／13.12／15%。原Native寿命、Cover与清理复用；切人后诺诺消费印记不会撤销已触发Buff，返场0层不触发。顺带修复携带原生装配时寒悠悠烟花的临时子源预检错误，正式装配／面板及召唤源校验保持。

17个数值／边界、267不同相关检查／13文件、默认构建及引用检查通过。只更新5profile／2原始定义，450其他／10套／原7定义／全部旧来源保持。候选4例一次通过、4完整网页JSON严格同唯一Worker且仅攻击值归零有实际因果，6图已实看；旧充能时间四份整报的所有非hash行为字段保持。

原5186已原位986189B JavaScript gzip开发预览，原50312创建命令监听保持，API89803595B／54，无新页面／核心／RC／ZIP。原址独立四例也一次通过，候选／原址8份完整JSON严格同唯一Worker；仅攻击归零后自然HP11572→11491、消费17712→17321，削韧／SP保持。12图实看、130HTTP／旧5引用及原服务核对通过，kungfu-soul-final-health.json已accepted=true。全部本批作业终态，无消费者；正式总JS预算仍false，未重跑变更后的整仓。当前75灵子0叠绑定诊断38自动／37待，不能作整角／全23完成率。完整目标active，下一AFTER_KUNG_FU_NEXT.md，不转性能／缓存／压包。

## 2026-11-08：可以吃吗伤后属性已接核心，尚未网页验收

见work/cn-team-switch/CAN_EAT_SOUL_CORE_PROGRESS.md。10008／1900120真实AfterDamage2、重击Tag2及目标899／599，五档8.5／10.62／12.75／14.87／17%架势破坏效率、12秒、Cover／clear74沿原Native属性注入／等级／时钟／真实退场接通。直接属性不再漏于仅遍历ownedChildren的清理，亦不伪造父Buff。共享目标定义显式补入，缺定义仍拒绝，未注入持有状态。

15场景、192相关检查／11文件通过，水五档削韧3607／3613／3619／3625／3631对归零3583，HP9722／SP0保持；木2枚由实际星携提供并消耗，真实15860退场清除／提前回场普通无收益、原生暂停、6弦／无P1及其他三位适用角色无窗口均验。默认构建／引用及旧功夫四完整报告所有非hash行为字段保持；只合并5profile／3定义，其余450／10套／原9定义／旧来源保持。

当前唯一API89822064B／54；原工作台仍986189B上一验收版，本项无新候选／浏览器／部署／RC／ZIP。新整仓原作业78709仍live，必须续收，不称全量通过。下一沿原工作台验完整四普攻→来源窗口H、水／木／退场、两宽多选缩放保存与同核心整报；核心源窗口已实际选8400ms而非写死时序。完整全23目标仍active。

## 2026-11-08：可以吃吗已原址范围验收，服务恢复有独立记录

见work/cn-team-switch/CAN_EAT_SOUL_ACCEPTANCE.md及can-eat-soul-final-health.json（accepted=true）。15场景、261不同相关检查／13文件、候选六例、原址六种配置、12完整同版本报告严格一致／仅原生参数归零、18图实看、130当前HTTP／旧5引用均已完成。水／木／退场三场景两宽均11／14／13输入、完整四普攻、来源窗口派生H、普通零蓄力H、2／6／4切人，多选400ms／缩放横滚／保存刷新恢复。

只归零增益后网页削韧水5126→5111、木4815→4800、退场5751→5736，HP／SP保持。目标表补当前定义名称，不再只显示899／599；规则和数值不变。最新默认构建／生产引用通过，原整仓624文件4568例终态4562过2败4历史跳过，当前分轮补充为4564过4跳过0未解，freshFullCommandAccepted=false，原失败不覆盖。

当前同地址5186为987120B开发预览，唯一API89822407B／54；全部本批作业终态，无消费者。原50312验收中途中断，已留无进程／无监听／HTTP拒绝证据，按完全相同命令同目录隐藏恢复新39640，originalProcessPreserved=false。原址通过来自中断前3＋恢复后3，未伪造单次六例JSON。旧资产保留，无新页／核心／RC／ZIP，正式总预算仍false。

全23目标active，下一AFTER_CAN_EAT_NEXT.md接修行中伤后父子Buff和属性频次，P2／用户暂缓边界保持。75灵子0叠39自动路径／36待仅核心目录诊断，不能当完整接入率。

## 2026-11-08：修行中伤后父子Buff已原址范围验收

见work/cn-team-switch/TRAINING_SOUL_ACCEPTANCE.md与TRAINING_SOUL_STATE.md，final-health已accepted=true。10021／1901010五档以真实光伤AfterDamage2生成5秒clear0父Buff及永久地伤子项，地伤增幅24／30／36／42／48%，频次9999／None不当周期或层数。13实际数值／边界、249不同相关检查／8文件通过；五档佩佩后续地伤有收益、夏儿光伤无误加成，Cover／到期／切人保留／6弦无P1及同场2400／4800等级和期限隔离均已核。

源目录只合并5profile／3定义，其他450／10套／原12定义与旧来源保持；唯一API原位89839621B／54。默认构建及生产引用通过；原5186已987332B、39640／创建时间／命令保持。候选4／原址4一次过、八严格整报及原生覆盖归零、14实看图、130HTTP／23角色数据／旧5引用均完成，两角色完整普攻4／6段、连续输入12／14，多选400／缩放横滚／保存刷新恢复已验。旧可以吃吗六整报全部非hash行为保持。

全部本批作业终态、无API消费者；完整全23目标active，未新跑整仓／未完成整角或正式发布。正式全部JS预算仍false，沿原工作台继续，不转性能／缓存／压包。75灵子0叠40自动／35待只是目录绑定诊断。下一AFTER_TRAINING_NEXT.md，三个后续灵子的19个当前对象已读，仅羽夜的思念五档源表达可编译、尚未启用，不重复导出。

## 2026-11-08：羽夜的思念伤前机制已原址范围验收

见work/cn-team-switch/FEATHER_SOUL_ACCEPTANCE.md／FEATHER_SOUL_STATE.md，final-health已accepted=true。10071／1900650五档沿实际BeforeDamage1／Tag2／原Native Self共同库存查询接通，水或光至少2时提高当前光伤；两条同时成立仍共用1层上限，短属性由原Native网格到期。裸叶610和五档2400～4800明确区分，不套默认6.1%。15数值／274不同相关检查／12文件通过，含两条件不翻倍、0／1阴性、真实2水→1水消费后的第二次重击、佩佩及6弦无P1夏儿。

仅合并5profile／3定义，其他450／10套／原15定义与旧来源保持；唯一API原位89871139B／54，默认构建／引用通过，旧修行中四整报所有非hash行为保持。原报告按伤前／实际结束区分共享条件时点，并为同帧双条件保持独立行key。候选4／原址4一次过、八严格整报及原生参数归零、12实看图、130HTTP／23角色数据／旧5引用通过；佩佩13输入／4完整普攻／3切人，夏儿三人队18输入／6完整普攻／5切人，多选400／缩放横滚／保存刷新恢复均验。

原5186已987811B，39640／创建时间／命令保持；全部本批作业终态、无API消费者。全23目标active，整角／整仓／正式发布未完成，正式全部JS预算仍false。目录41自动／34待仅绑定诊断。下一AFTER_FEATHER_NEXT.md，林间舞会第二叶已证是公式108治疗、两触发标签分别覆盖入退场；来者何人根18为KiBoCard。19当前对象保留，不重复导出或转性能／缓存／压包。

## 2026-11-08：林间舞会属性与治疗已接核心，原工作台验收中

见work/cn-team-switch/DANCE_SOUL_STATE.md／DANCE_SOUL_CORE_PROGRESS.md。1901080完整根沿实际BeforeSkill5／Tag22、8注入全队24秒ATK和公式108受疗方MAXHP治疗，五档8～16%与3～6%。四位当前只配置退场技能，切回无技能不刷新。14数值／166相关检查／9文件通过，含不同受疗方、满血0及回调、最低1点、CD未好切人、再次释放、召唤与6弦无P1。

只合并5profile／3定义，其他450／10套／原18定义及旧来源保持，API89887046B／54；默认构建／引用、旧羽夜四整报非hash行为保持通过。候选988334B在原Workbench验收，原5186／39640仍987811B未更新。既有弹体几何诊断完整保留，不称几何／整角／全23或正式发布完成。

## 2026-11-08：林间舞会已原址范围验收，继续双根灵子

work/cn-team-switch/DANCE_SOUL_ACCEPTANCE.md与final-health已收口accepted=true。14数值／166不同相关检查／9文件、候选4／原址4一次通过，8份实际网页完整报告与唯一Worker一致；仅归零原生攻击参数时循环6072→5721、召唤7415→7007，治疗生成／实际值及削韧／SP保持。原工作台完整普攻、11／12输入、5／4切人、多选400／缩放横滚／保存刷新恢复均验，14图实看、130HTTP／23角色源／旧5引用通过。

原5186已988334B开发预览，39640／创建时间／命令保持，唯一API89887046B／54；只改5profile／3定义、其余450／10套／原18定义及旧来源保持。所有本批句柄终态。既有两类几何诊断保留，全部JS预算仍false，本批相关检查没有替代整仓，完整全23目标active。下一AFTER_DANCE_NEXT.md：来者何人零卡位mask与Self双根、伤前全队调谐属性；不新建前端／核心／发布包，不转性能或缓存。

## 2026-11-08：来者何人伤前全队属性已接核心，原工作台验收中

work/cn-team-switch/VISITOR_SOUL_CORE_PROGRESS.md／VISITOR_SOUL_STATE.md记录本轮。10120／1900980在冰类型35伤害计算前给全队调谐强度120／150／180／210／240，100ms间隔、6秒Cover；裸叶97000不作为档位。当前C#证实另一个KiBoCard18根卡位mask0且原样读取，四种选卡路径皆不选目标；双根来源保留，只有Self实际注册。木棺切人后仍以兰香子真实主人身份触发，璐璐卡实际消费1冰的超限578→1142～1706，其余普通伤害、削韧和SP保持。

16实际场景／177不同相关检查／9文件通过，含全部8位适用装备者、无命中、6弦无P1及第二被动全false；外部属性到期身份缺失已在新policy修复并补回归。仅合并5profile／1定义，其他450／10套／原21定义及旧来源保持；原API89892862B／54，默认构建／引用及旧林间舞会四整报非hash行为保持通过。候选988549B正在原Workbench验收15／16输入、4完整普通、4切人及保存恢复，原5186仍988334B，本项尚未部署。既有几何／非数值程序诊断完整保留，全23目标active，不将本机制局部通过称为整角或正式发布。

当前补记：相关检查已去重178／9文件（增加双来源owned档位隔离单元证据）。候选首例在最后94000ms兰香子E后占轴running超30秒而失败，未更新原入口；已停止该批并确认5187退出，原30秒标准保持。当前仅重放这一例保存实际Worker请求／响应，见VISITOR_SOUL_STATE.md，不把数值通过或候选构建当网页验收通过。

最新：累计去重相关检查200／13文件，默认与新候选构建通过，API89892224B／54、候选988494B。Native队列稳定插入试改保持捕获请求完整序列化报告相同；真实网页已推进过E94000，仍在多选15输入平移400ms后32112ms才就绪，原30秒标准失败、未保存刷新或完成完整报告验收。全部作业终态，无消费者，原5186仍988334B未部署；接续VISITOR_UI_TIMELINE_STATE.md。全23目标active，不能将这项数值接通称为网页或整角完成。

## 2026-11-09：来者何人原网页流程已推进，候选在收口

真实请求对照证明途中插入与提交不同，保留取消；原Workbench为手势与正式任务各用同一Worker入口的惰性client，取消不再销毁正式环境。所有权修复本身未解决32秒，因此继续针对实际Native回调重放：纯常量伤前229事件复用原事件编译器批量交Native执行，实际回调逐项核对，随机流在原时点消费；流失配同一引擎重跑原路径，不拒绝旧支持输入。Core.previewTimeline默认对有资格配置使用计划，完整模拟默认保留原路径，Native前缀缓存仍关闭，原轴长及30秒标准不变。

8项完整JSON／随机／六弦／A0／混合及真实漏回调回退对照通过，相关检查累计223／18文件。原15输入捕获占轴逐字段相同，116／116回调、210命令。候选party1440真实15动作、4完整普通、4切人、多选400、保存刷新及完整报告一次通过，冷恢复17188ms；其余三例已过party390／high1440，最后high390在跑。API89901648B／54、候选990363B冻结；原5186仍988334B尚未更新，接续VISITOR_NATIVE_PLAN_STATE.md。全23目标active，不把局部或三例称为整角／全23完成。

## 2026-11-09：来者何人原址范围验收完成，继续治疗灵子

VISITOR_SOUL_ACCEPTANCE.md／final-health已accepted：16实际场景、223不同相关检查／18文件、候选4／原址4、八份严格完整JSON与原生A0、16实看图、130HTTP及原39640服务身份保持。只归零19009802，首档18932→18368、高档29704→28576，仅对应冰超限行改变，普通／削韧／SP保持；旧林间舞会四整报全部非hash行为保持。原5186已990363B开发预览，唯一API89901648B／54，全部JS预算仍false，无新RC／ZIP。全23／整角／整仓／正式发布仍未完成。

AFTER_VISITOR_NEXT.md／HEALING_SOUL_STATE.md开始唤灵与药草大丰收。已从245容器读取两完整控制图共12对象，查本地与网络复用并落盘，原编译器形成10档有限preview，尚未合并产品或更新工作台。两者实际为AfterSkill6：唤灵104来源MAXHP治疗＋24秒ATK；药草108受疗方MAXHP治疗＋15秒暴伤，图中没有SP叶，正文差异保留。正在沿原技能停止回执与Native治疗队列接通并验证，不按文字造回能或交换叶ID。

## 2026-11-09：AfterSkill治疗已接核心，候选实际流程验收中

HEALING_SOUL_CORE_PROGRESS.md记录唤灵／药草大丰收原生监听、属性、治疗及实际停止来源已接。34实际场景／143不同相关检查／7文件、四适用角色／五档／双装备者1→5→1／P2全false通过；同一Worker的timeline→full及两种A0消融通过，属性归零1891→1810和3051→3034，治疗／削韧／SP／原unhandled保持，旧林间四整报非hash行为保持。

只合并10profile／6定义，445其它／10套／原22定义及旧来源保持，总28；API89950440B／54原位更新，候选991064B，原5186仍Visitor990363B未部署。药草宽窄各一次实际完整普攻、多选／缩放／保存恢复及治疗展示已过。唤灵首批脚本把早期普通按单段计数，已改为两组完整三段、14输入并留15秒切人窗口；当前25077只重验该两例。待严格整报／A0、图片及原址后收口，不把两例／单元当全23完成，不生成RC／ZIP。

## 2026-11-09：唤灵／药草已原址范围验收，继续通用机制

HEALING_SOUL_ACCEPTANCE.md／final-health已accepted：34实际核心场景、143不同相关检查／7文件、候选4／原址4、8份完整JSON与属性／治疗A0、20实看图、130HTTP／23角色JSON／旧5引用以及原39640服务身份通过。原5186已991064B开发预览，唯一API89950440B／54；唤灵8606→8331、药草7068→7059的属性归零保持治疗／削韧／SP／unhandled，治疗A0各页仍最低1点。无新RC／ZIP，正式总JS预算仍false，全23目标active。

下一AFTER_HEALING_NEXT.md：当前三条完整图14对象已准备。五谷丰登与宵祝各5档分别沿原persistent／event路径生成preview，尚未启用或验证数值；远古秘钥的真实slot6条件仍拒绝，须沿实际主技能停止槽位接通，不能删条件。45自动／30待仅75灵子0档绑定诊断，不是全角色完成率或可获取率；用户暂缓、P2统一未接和固定2米默认命中边界保持。

## 2026-11-09：三条通用机制数值已验证，补组合日志一致性

COMMON_SOUL_STATE.md／REUSE.md记录当前工作。五谷／宵祝／远古15档及多角色／阴性／刷新／切人／G6无P1已有实际Worker证据，仍未合并产品。远古原生为条件类型6比较slot4 OR Tag4（不是槽位6或AND）；已最小接原事件Stop映射，16项槽位／编译检查通过。枫糖E首段仅辅助，已按原生form图转到实际H/A/Q光伤流程证明常驻增益和真实伤害隔离，没有把0输出当阳性。

新组合艾妮丝P1＋来者何人＋远古全JSON对照揭示原逐次回放丢周期日志，数值完全相同、仅layers少38行。已在原回放保留外部观察器回执，相关真实回归31958在跑。API仍89950828B／54，修复源码待测试后原位刷新；原5186仍991064B，不发布未收口数据，不转独立性能／缓存。全23目标继续active。

当前后续：真实连续计数／子回执回归及原时间／HP单元16项通过，97384同组合显式计划／原逐次整份JSON一致，36／36回调、60命令。三通用条目15profile已合并，440其它／10套／28定义及旧来源历史保持；core-review为29实际场景／219不同相关检查／7文件。API89952318B／54，默认／候选构建和引用已过，58072旧healing四整报在跑。原5186仍991064B，新三条网页验收尚未执行；按COMMON_SOUL_STATE.md接续，不把构建或单元当全23完成。

## 2026-11-09：三通用原址范围验收完成，接前台条件与双根灵子

COMMON_SOUL_ACCEPTANCE.md／final-health已accepted=true：29实际场景／219不同相关检查／7文件、候选6／原址6各一次、12份严格完整报告及编译属性消融、24实看图、130HTTP／23角色JSON／旧5引用通过。原5186已991454B，39640／创建时间／命令保持；API89952318B／54，本批作业全部终态。全部JS预算仍false，无新RC／ZIP；全23目标active，整角／整仓／正式发布仍未完成。

AFTER_COMMON_MECHANISMS_STATE.md／REUSE.md接失控飞行、月下秘仪、恶作剧前奏。当前有限15档已形成preview，只变15profile、440其它／10套／原28定义保持，新增4原生定义尚未合并。条件14只接AfterGet10／Control0，使用真实接收者、控制状态及生命基线；月下实际两个根分别走既有AfterSkill与共享印记累计消费器，统一owned档位，不丢第二根。普通结束5层／5秒叠层复用原事件。52相关检查与7编译检查通过；实际Worker双根、前后台与三值联调在验，尚未刷新API或原工作台，不把preview称为可用版本。

## 2026-11-09：三条灵子原生机制已合并，完整连段与网页在验

AFTER_COMMON_CORE_PROGRESS.md／after-common-core-review.json记录本批24参考场景、67相关检查／6文件及15档。15profile与8原生定义已合并，440其它／10套／旧28定义保持；总定义36。失控按实际活体主控取得火印记触发全队百分比；月下双根同时接通；月下／恶作剧普通结束增益沿原Native停止与缩放寿命，不再按固定墙上5秒截断。六弦／P1关闭及后台消费均有真实正负因果，P2统一未接保持。

实际拖拽发现准备脚本曾晚加Q，后半连段从3变15。已修正为先安排完整Q上下文再规划公开普通：自然轴27普通，网页35输入／27普通／3切人／零H，H从最后普通实际结束后安排。未裁剪前端生成结果，也未放宽原30秒ready／90秒完整报告标准。原common六整报所有非hash字段保持；没有恢复哈希门禁。

旧候选五例实际流程通过，月下1440曾在35输入整移后超过30秒；失败保留。看图发现月下常驻消费记录器被显示成持续属性增益，已修正permanent投影与记录器标签、独立增益到期及普攻范围说明，源Worker投影回归通过。当前唯一API89993608B／54，最终cn-boss候选992460B正在补月下两宽实际验收；仍不称时延已修或整角／全23完成。

原5186／39640仍991454B，尚未部署新三条。总JS预算仍false，当前为开发预览，无新RC／ZIP；完整23目标active。后续按实际覆盖和严格整报／图片／原址流程收口，再继续FULL_ROSTER_COMPLETION_AUDIT_NEXT.md中的逐角色动作、P1和培养证据，不转独立性能或缓存重构。

最新：候选六真实流程、六严格整报/A0和12实看图已通过；原5186已原位更新992460B，39640/创建时间/命令保持，130HTTP/23角色JSON/旧5引用已核。唯一API89993608B/54；当前唯一活35835为原址6宽窄实际复验，待完整整报/图片/最终身份后才写原址范围accepted。原月下超时记录保留，不称性能修复。全23仍active、正式预算仍false，无新RC/ZIP。

## 2026-11-09：接入迫不及待、美味稍等片刻

两条五档接入现有共享印记消费。迫不及待累计2枚任意印记，提升携带者超限强度15秒；真实消费触发的同一超限包可以受益。美味稍等片刻可由冰等非火印记消费触发，给实际存活的本地全队（含后台）24秒攻击增益。两条只在佩戴者实际主控时记录。十档、仅原生参数归零及月下兼容已核；五档完整投影和回执见 `work/cn-team-switch/roster-consume-tier-audit.json`。

当前产品增10档／4定义；其他445档、10套、36旧定义保持。真实候选19／9输入、15／3公开完整普攻、切人、零H和保存恢复，各宽窄均通过；四份整报与计算核心相同。报告实看后补正原生消费触发计数，待最新候选复验及原址；见 `work/cn-team-switch/STATE.md`。此前失控／月下／恶作剧原址仅3/6，三次冷重载迟到成功不计通过。全23未完成。

最终：修正计数的两项候选及原址四项真实操作通过，全部对应整报和原生子参数归零核对完成，原5186／39640原位更新并核724HTTP。验收限本批，见 `work/cn-team-switch/ROSTER_CONSUME_ACCEPTANCE.md`。继续项为 `HAN_TEAM_BOMB_NEXT.md`：相同寒悠悠双人轴里已有Boss焰火标记，早期准入却从角色元素池读0，实际少10个炸弹伤害包；先纠正真实目标查询。

## 2026-11-09：双人炸弹目标状态、风语五档

寒悠悠双人H／派生二段由4／6次恢复9／11次，与相同单人轴三值一致。无焰火标记或到期后仍拒绝条件伤害；炸弹生成后切人，实际前台接第二颗伤后火印记。共享光有序准入使用原目标元素执行器和同一时钟，后续按实际层数核对原采样回执。风语之愿五档启用，超限强度最多四层、重击开始按实际Tag触发；星决暂停元素寿命、切出保持到期均已验。

14文件81项、候选及原址各8个真实宽窄流程、16整报、原生子参数归零、724HTTP、23角色JSON、旧5入口与原进程全部核对，见 `work/cn-team-switch/HAN_TEAM_BOMB_WIND_ACCEPTANCE.md`。原5186为993357B开发预览，未做正式发布；全23仍进行。下一按 `ROSTER_NEXT_SP.md` 接前台星之意志动态回能：3660ms确有Tag41，4400ms星决98拒绝／100执行已实跑。

## 2026-11-09：角色、灵子、套装共用技能开始的队伍属性

枫糖、未来之星五档和复奏之章四件套沿同一原生技能事件、全队接收者、属性及叠层时钟结算。导出器按当前控制图识别已支持形状，无灵子或套装ID分支。双人旧轴三值相同，实际二段叠层、套装冷却、后台接收、选中品阶及单人边界已核；报告按真实回执显示治疗说明。实际候选选装、拖拽、切人、整移及保存恢复通过，原站未更新。详 `work/cn-team-switch/TEAM_SETTLEMENT_REUSE.md`，接续为共用真实印记获取后的SP调度。

## 2026-11-09：实际获印记回能与长观察窗

星之意志五档复用原生元素获取与普通SP。寒悠悠第二颗炸弹在3660ms给当前主控星临者火印记，初始98通过4400ms星决并扣100；只归零叶参数仍拒绝，99初能实际增加1。后台、其它标签、后续自身/队友来源和重放不重复已核。工作台延长观察时暴露召唤端旧40秒上限；改按现有印记衰减能力准入，43.4秒占轴和64.4秒整报保持同轴回能，长窗衰减有效。详细证据和阶段状态见 `work/cn-team-switch/ROSTER_NEXT_SP.md` 与 `STATE.md`，原工作台发布入口未更新。

## 2026-11-09：短时增伤和共享叠加盾共用技能开始入口

精打细算五档沿原生BeforeSkill及Add型父子属性；佩佩同装配子值归零重击407、原值421，2.02秒父/子到期，后续星鸣逐包相同。耕种之时五档走同一Player盾；实际星携技才触发，叠加保留原盾档位和施法者上限，切人只转移已有盾，报告区分首次生成、叠加和转入。原场景不含来袭伤害、原站未更新。详 `work/cn-team-switch/ROSTER_NEXT_NATIVE_PAYLOAD.md`，继续加大火力和伤后槽/技能Tag条件，不为甜点时光伪造成功弹反。

## 2026-11-09：实际退场与伤后槽位削韧

加大火力、归来各五档共用原技能启动和伤后回调。佩佩同装配E削韧197→220，4200ms切出、4660ms实际离场清除；切回及HP/SP不变。阿比槽0后续普攻因Tag1通过OR，触发首击保持原值，普攻削韧474→513；星鸣技不触发也不读普通标签增益。42实际命中封顶30层。真实候选完整普攻拖入、切人、组移、保存恢复和可见报告通过；原站未更新。详 `work/cn-team-switch/ROSTER_NEXT_DAMAGE_SLOTS.md`，下一验证飞行试验的水印记计时前置。

## 2026-11-09：装配普通技能属性批量绑定

当前控制图到运行时的入口按事件、条件、目标和载荷识别，自身/全队属性沿角色技能现用的原生队列结算。灵子品阶、套装、装备词条的拥有等级绑定只供数值，不决定执行器。全量扫描当前 108 装配控制，自动识别 4 条技能 21 档和 2 套四件套。工作台仍走唯一计算核心；有计数寿命、额外条件或奇波目标的图保留明确边界。实际命令、形状与验收见 `work/cn-team-switch/TEAM_SETTLEMENT_REUSE.md`。

## 2026-11-09：固定 Boss 场景的空触发与星之种自身分支

星之种本人分支进入真实技能停止与原生属性队列，未出战奇波时其Pet分支无接收者。安睡吧，宝贝、甜点时光、编织温暖在无出战奇波、无弹反、无来袭的对应条件下可参与面板但无技能触发。原工作台选装和报告说明当前条件，完整灵子仍71/75，固定场景75/75可计算。奇波特技的当前源图与等级行已有，独立实例和回执待接。详 `work/cn-team-switch/ROSTER_PET_SOURCE_AND_SCOPE.md`。

## 2026-11-09：火灵仔搭档特技进入原计算核心

固定Boss无头入口可声明实际搭档与已收到的指挥；客户端普通搭档205/206、独立初始模板、能量、冻结、命中、停技在原世界与伤害队列执行。星之种本人与Pet分支同一原图结算，空Pet行为保留。英雄指挥的占轴与工作台输入、奇波自动行动和安睡吧，宝贝的有Pet计时未接。详 `work/cn-team-switch/PET_COMMAND_RUNTIME.md`。

## 2026-11-09：工作台指挥动作与自身搭档周期

原工作台可为角色选择火灵仔并拖入指挥，23个角色各用当前源槽5主动作占轴，搭档在独立205/206里扣费、出伤和停技。配置可保存恢复。安睡吧，宝贝在实际自身搭档持续在场时按原计时刷新，离场和跨切人仍有待接线。完整验收边界见 `work/cn-team-switch/PET_COMMAND_WORKBENCH.md`。

## 2026-11-09：奇波留场至停技及独立退场

普通换人不截断已排的搭档特技；实际停技后按当前Pet动作及来源时间独立退场。普通消隐不产生清除80监听的战场离开事件，仍存活且绑定的SelfPet继续接受周期刷新。可在原工作台报告区核对实际三段命中、Hero停技、Pet停技与消隐。见 `work/cn-team-switch/PET_FIELD_LIFECYCLE.md`。

## 2026-11-09：治疗后效果共用队伍结算

角色、灵子和套装共用实际施疗回执、原生目标分发、属性和资源执行。生成器从完整控制图批量绑定相同形状，不在运行时按装配 ID 写规则；本批迁入 15 档和愈伤的慈悲四件效果，自动支持范围不变。愈伤的慈悲整套仍有独立的静态冷却属性 115 接入缺口。批量命令、来源和验收边界见 `work/cn-team-switch/TEAM_AFTER_HEAL_SETTLEMENT.md`。

## 2026-11-09：切入属性共用实际换人回执

切入属性读取已执行的事件 34；星携冷却不拦切入属性，依赖实际星携开始的效果仍按施法触发。批量迁移 22 个等级档与两个套装的切入属性，混合套装原来的伤害分支保持。离开前台与实际离场不取消只在来源死亡或离开战斗时清除的属性。原工作台候选三条流程通过，详 `work/cn-team-switch/TEAM_SWITCH_SETTLEMENT.md`。

## 2026-11-09：第一被动生效对照与多重重击窗口

同一公开输入分别关闭／开启第一被动，按实际数值、接收者及条件取证；启动、状态变化和伤害分开记录。姬瑟贝露关闭第一被动时，星鸣技的两条同时有效的重击桥按当前客户端登记顺序处理，第一条停止旧技能后，其余不再执行。开启时才获得实际收尾减冷却。沿原工作台、保存 v19 与报告 schema1；详细证据见 `work/cn-team-switch/P1_EFFECTS_CURRENT.md`。

## 2026-11-09：独立共享英雄属性

固定 Boss 队伍内到达英雄的独立 Tag1001 属性通过 Player 叠层，再复制给每位本地队员；种子实际拾取与治疗仍指向真实拾取者。米砂的实际拾取三次后，后台小玉取得相同风／木增益，后续伤害实算，到期正常还原。保留父级清理、其它标签及奇波的范围边界，详 `work/cn-team-switch/SHARED_HERO_PROPERTY_REUSE.md`。

## 2026-11-09：有父 Buff 的共享属性

艾妮丝星鸣和莉莉二弦退场的 Tag1001 属性复用实际 Player 与英雄复制。当前源形状的父 Buff 结束时只清原英雄的对应副本，队伍和其他英雄按实际独立寿命继续；已核真实覆盖、到期与候选保存重载。范围和数值见 `work/cn-team-switch/SHARED_HERO_PROPERTY_REUSE.md`。

## 2026-11-09：元素获取效果共用原生队伍结算

装配发现器按事件、条件、目标和载荷批量绑定；来源只提供原始元素图与实际拥有等级。获得元素的属性与普通回能共用实际 Hero 回执和原生触发器，自身或队伍属性走原有叠层、刷新与到期结算。初批迁移失控飞行、小小木雕与一梦千约五档，无支持范围变更。增量生成需要显式的预览或更新参数。复现和验收见 `work/cn-team-switch/TEAM_AFTER_GET_SETTLEMENT.md`。

## 2026-11-09：伤害事件共用实际命中来源

伤前、伤后和普通会心由结算时点提供同一个命中的实际身份、标签与来源技能。先将普通会心的九个已有装配档迁到角色原生监听和属性生命周期，保留四件套／品阶／灵子的拥有值；实际攻击者和条件未满足时不注入。普通会心的属性在基础值已计算后进入本击倍率或后续攻击力。复现和验收见 `work/cn-team-switch/TEAM_DAMAGE_RECEIPTS.md`。

## 2026-11-09：普通伤前／伤后属性

从同一来源图批量绑定 35 行已有装配，在角色共用的原生属性结算里按真实命中执行。伤前读实际目标及技能身份，伤后在当前削韧与击破之后执行；混合套装的不同事件独立派发。缺少原生元素层的旧单人参考模板保留已有兼容计算。复现、数值和未闭合动作见 `work/cn-team-switch/TEAM_DAMAGE_PROPERTIES.md`。

## 2026-11-09：小玉六弦混合重击选轨

已有重击爆发监听的声明同时供选形、选轨前缀和正式结算使用。真实自动爆发、合法接走的强化普攻与后续强化重击按同一队伍时序执行，原工作台移动后保存恢复保持来源与占轴。复现及证据见 `work/cn-team-switch/XIAOYU_HEAVY_PREFIX.md`。

## 2026-11-09：奇波普通命中回能

固定 Boss 参考下，真实普通命中按原恢复 ID、实际回能属性与原始奇波份额给存活本地搭档入账；英雄能量与奇波分别封顶。低于 100 的指挥只读取发生前的实际回能，成功指挥的特技按原来源扣费。原工作台报告可展开命中回能。范围与数值见 `work/cn-team-switch/PET_HIT_ENERGY_RUNTIME.md`。

## 2026-11-09：混合装配触发共用队伍结算

同一控制的施法与伤前属性都能按实际原生根注册，角色、灵子与套装共用事件、接收者、叠层和寿命。花之舞及折纸寄情的十个档位由当前源图和直接拥有等级自动发现；不为灵子写专属逻辑。原工作台同轴及桌面／窄屏拖拽、整移、保存恢复通过。复现、范围和按能力推进的剩余项见 `work/cn-team-switch/TEAM_MIXED_PROPERTY_SETTLEMENT.md`。

## 2026-11-09：伤后属性使用实际受击目标

隙间锐影四件技能与角色共用敌方属性库存及目标时钟。伤后回执保留实际命中对象、穿戴者和来源技能，下一击或切入的队友才读取已施加的削韧增益。原工作台候选实拖验证法兰塔击破减益与套装减益进入同一个目标、到期及保存恢复。见 `work/cn-team-switch/TEAM_HIT_TARGET_SETTLEMENT.md`。

## 2026-11-09：挫锋品阶的敌方击破减防

固定 Boss 参考下，挫锋达到合并等级 10 后按佩戴者的实际计时登记短监听。只有发生真实敌方击破才施加防御降低；佩戴者换下或刷新监听不会清掉敌方已得到的减益。角色和装配共用同一个目标回执与属性库存。原工作台实选、切人、移动并保存恢复后数值一致。见 `work/cn-team-switch/TEAM_TARGET_BREAK_LISTENERS.md`。

## 2026-11-09：超限·重锋的施法与计时结算

三档按实际重击叠佩戴者的超限强度；原生计时读取四层后赋予超限会心。独立会心窗口重复检查不刷新，期满后仍满足条件才重发。实际风超限和原工作台保存恢复已验。见 `work/cn-team-switch/TEAM_OWNED_LAYER_TIMER.md`。

## 2026-11-09：固定 Boss 受击词条装配

壁立、生息的静态培养可随合法装备进入固定 Boss 参考计算。当前没有受击，因此低血量、主动治疗与切人不会触发它们的受击效果；同装配的其它有效词条继续执行。原工作台已验证装配、实算与保存恢复。见 `work/cn-team-switch/TEAM_NO_INCOMING_GEAR.md`。

## 2026-11-09：队伍结算按原生来源登记、按形状批量绑定

角色、灵子、套装与品阶都可复用原生事件、接收目标、属性和寿命。普通伤害属性在已绑定的持有者与实际来源是同一 Hero 时支持 `Source(2)` 登记；昂扬巡礼伤前与破坏大王读取同一个实际命中与目标破绽。新增同类数值从原控制图及拥有等级批量生成，缺失形状按事件／目标／载荷归类后补共用原语。复现命令、审计字段与验证边界见 `work/cn-team-switch/TEAM_SOURCE_REGISTRATION.md`。

## 2026-11-09：奇波普通施法候选

固定 Boss 显式候选沿原 Pet 时钟响应 23 名角色实际普攻广播，保留槽 1 起停、发射请求、实际控制与手动指挥抢占。现有工作台默认特技未变。普通弹体还缺最终位姿和实际接触，候选只记录发射，不将其作为伤害。当前预制体、原始动画、站位配置及接续见 `work/cn-team-switch/PET_ORDINARY_RESPONSE.md`。

## 2026-11-09：火灵仔普通弹体按接触结算

原工作台默认来源已启用槽 1。发射沿真实普通施法和 Spell 挂点，追踪与接触走共用弹体世界，HP 使用独立奇波面板。切人和指挥不撤销已出生弹体；未发射的部分随实际停技结束。固定 Boss 使用已声明锁点，不推定实机 Boss 体积。23 位实际动作与候选网页证据见 `work/cn-team-switch/PET_ORDINARY_TRACKED_SETTLEMENT.md`。

## 2026-11-09：同一原生属性的跨来源叠层

两名队员为同一接收者叠加符合条件的固定数值 Overlying 属性时，存续实例的每层数值及来源保持；新增层与较晚到期按实际来项处理。报告显示触发者及实际沿用的数值。米蒂／寒悠悠不同档位的「飞行试验」及后续队友雷伤已在原工作台候选验证，详 `work/cn-team-switch/TEAM_OVERLYING_INSTANCE_SETTLEMENT.md`。

## 2026-11-09：装配按效果根进入队伍结算

装配解析实际佩戴者、技能等级和原始控制后，已绑定的效果根按实际注入顺序注册到角色共用队列；旧回调只保留尚未迁移的部分。新增同形状的数据从当前客户端批量编译，无需按灵子、套装或角色名写执行逻辑。混合图的技能停止与印记累计根保有独立来源。命令、当前批量结果及验收见 `work/cn-team-switch/TEAM_EFFECT_ROOT_ROUTING.md`。

## 2026-11-09：技能事件的实际持有条件

已绑定的技能开始／停止条件直接读穿戴者的原生印记和增益状态，按实际事件时点和顺序判定。技能标签不符时按客户端短路，报告不造层数。符合条件的全队增益沿原生时钟和实际收件人结算。两个来源形状共十档批量生成；详见 `work/cn-team-switch/TEAM_OWNER_FORMULA_CONDITIONS.md`。

## 2026-11-09：全队限时属性的战斗内寿命

固定 Boss 下的陷阵勇志四件套使用角色共用的施法事件和元素时钟。普通退场保留施加给队友的超限增益；覆盖保留新来源及新期限。缺少战斗存活声明时保留旧参考路径。实际清除标记、数值归零和原工作台验收见 `work/cn-team-switch/TEAM_SKILL_BATTLE_LIFETIME.md`。

## 2026-11-10：中间定弦的实际队伍分支

补验米蒂四弦切回满蓄及一次性清除、兰香子四弦开场和留场棺木分别给冰印记、璐璐卡五弦召唤生命继承和回切后的实际扣血。三弦／四弦、四弦／五弦均按当前实算对照，原工作台两条代表流程通过。未修改生产逻辑。见 `work/cn-team-switch/MID_CHORD_TEAM_ACCEPTANCE.md`。

## 2026-11-10：夏儿四弦的派生重击资源

补验实际派生重击的自身 3 SP 与星鸣减冷却 1 秒；三弦、提前松键、切回保持、10 秒标记内外以及减冷却后的实际提前施放均有原核心对照。原工作台桌面／窄屏验证真实拖拽及保存恢复，未修改生产逻辑。见 `work/cn-team-switch/SUMMER_CHORD_RESOURCE_ACCEPTANCE.md`。

## 2026-11-10：卡塔露二弦的三人增伤接力

补验持盾刷新、无盾拒绝、二弦增伤跨两个队友再切回、以及两位旧角色重叠退场时各自清理。单个接收者一直只有一层，来源保留卡塔露。原工作台三条代表流程通过，未修改生产逻辑。见 `work/cn-team-switch/KAT_CHORD2_RELAY_ACCEPTANCE.md`。

## 2026-11-10：目标印记条件走共用队伍结算

伤后检查实际目标的印记消耗窗口，角色与装配继续共用事件、属性和接收者；佩戴者的图只提供来源根、条件和等级覆盖。当前国服一次发现「可以吃吗」「彻底清理！」各五档，保留本人/全队、实际退场清除和各自时钟。后续已有形状批量生成，新增形状只补一次共同能力。其余伤害回调和整角验收范围见 `work/cn-team-switch/TEAM_TARGET_WINDOW_SETTLEMENT.md`。

## 2026-11-10：诺诺四弦蓄力、派生与回切

三档重击按真实松键分别确认增幅，只有满档及星鸣接普攻的派生重击减少星鸣冷却。三弦阴性、蓄力中实际切出取消、四弦切回后提前一秒实际施放均有原核心对照。原工作台桌面拖入、切人、整移及保存恢复已验。见 `work/cn-team-switch/NONO_CHORD4_HEAVY_ACCEPTANCE.md`。

## 2026-11-10：伤前库存共用与召唤随机参考隔离

实际伤前监听沿角色施法已有的 Self 公式查询，以当次命中标签和当前共享库存结算。当前源自动编译羽夜的思念五档，保留两条件同一层上限和伤前因果；三人轴真实消费后再击的归零对照通过。召唤 AI 的本地参考随机流不再随英雄元素注册变化，固定种子的样本出招与旧混合流不同。原工作台短队伍轴和召唤观察窗口通过，120 秒长轴仍有占轴超时。见 `work/cn-team-switch/TEAM_DAMAGE_OWNER_CONDITIONS.md`。

## 2026-11-10：常量全队伤前属性也使用原生回执

最后五档的常量伤前触发走共用原生事件；符合条件的回执仍可预排，真实流失配从原输入逐次重跑。实际召唤物的普通回能若没有接收系统则不入英雄账，保留真实概率边界。原 120 秒、15 输入桌面轴拖拽、保存刷新、实算通过。见 `work/cn-team-switch/TEAM_CONSTANT_DAMAGE_SETTLEMENT.md`。

## 2026-11-10：末音四弦跨队消费与增强普攻

三/四弦实际队伍供雷/风、后台不计入、回场续计及同轴归零均有实算。修复增强普攻的实际命中曾跳过整包；共用消耗包现在可把普通不共享回能送至固定目标，目标没有能量系统时不生成英雄包。原工作台两条流程通过。见 `work/cn-team-switch/MOYIN_CHORD4_SHARED_CONSUME_ACCEPTANCE.md`。

## 2026-11-10：开场常驻属性共用角色结算

当前国服配置按 Self 原始根、确定准入、等级参数和清除标志批量生成。18 件灵子与 2 个装备词条共 110 档进入角色共用的属性执行器；常驻与实际退场清理均保留，同形状后续从源表编译。复现命令、三值与原工作台验收见 `work/cn-team-switch/TEAM_PRELOADED_PROPERTY_SETTLEMENT.md`。

## 2026-11-10：法兰塔护盾监听与四弦队伍易伤

常驻属性回到共用获得／失去事件，修复法兰塔二弦以上队伍编译被误拒；实际追击护盾和后续削韧回归通过。法兰塔四弦星决与枫糖四弦退场弹分别向 Boss 施加通用及光属性易伤，保留尾弹归属、覆盖和到期。原工作台窄屏三人轴拖拽、组移、保存恢复通过。见 `work/cn-team-switch/FALAN_MAPLE_TARGET_CHORD_ACCEPTANCE.md`。

## 2026-11-10：佩佩四弦的暴伤及退场

星鸣、星决及实际入场星携均按同一原生父 Buff 结算四弦防御与暴伤；二弦入场暴击率独立。已有逻辑在真实暴击、自然到期、刷新及实际退场后冷却切回的对照均通过。原工作台窄屏实拖、整移及保存恢复通过，见 `work/cn-team-switch/PEPE_CHORD4_OWNED_STATS_ACCEPTANCE.md`。

## 2026-11-10：西芙莉雅一弦的超限归属

一弦只增本人的超限伤害，零弦与单项归零均有实际队伍轴。退场后米砂引爆不受加成，精灵普通伤害不变，星携冷却中切回后本人的超限仍受益。原工作台窄屏真实拖入、整移保存恢复、一／零弦同轴复算通过，见 `work/cn-team-switch/SIF_CHORD1_TUNING_ACCEPTANCE.md`。

## 2026-11-10：实时选轨读取已发生的弹体自身效果

共用选轨前缀现在读取实际弹体自身效果，按当前更新相位判定同帧可见性。西芙莉雅普通及连按重击均可在4层时进入消耗轨，清零后正常回落，并按实际碰撞消耗风印记。原工作台窄屏十四输入实拖、整移和保存恢复通过，见 `work/cn-team-switch/SIF_WIND_BREATH_HEAVY_ACCEPTANCE.md`。

## 2026-11-10：星临者一弦倍率和六弦 AllyHero

共用 Own 分派在本机角色队伍内按原目标16向全部存活英雄施加女性星临者六弦属性；男性原目标3继续使用同一处理。男女一弦的技能等级系数与星决常驻增伤分别由真实六笔命中验算。六弦实测三人受益、本人返能，原工作台窄屏实拖、切人、保存恢复及五弦阴性通过。见 `work/cn-team-switch/PROTAGONIST_ALLY_HERO_ACCEPTANCE.md`。

## 2026-11-10：按同一队伍结算批量接装配

角色、灵子、套装及品阶共用实际战斗回执、接收者与效果生命周期。已绑定的伤后父子 Buff 改由共用原生监听执行；报告按原生回放归属替换记录。源编译器按结构发现施法前／伤后自有 Buff 与获取回能，108 个控制新增识别 20 个已有档位，原数值与支持位保持。以后同形状从原图和等级表编译，按缺失的事件、目标、载荷或寿命扩展共用原语。复现及验收见 `work/cn-team-switch/TEAM_SETTLEMENT_BATCH_BINDING.md`。

## 2026-11-10：来源定弦的共享属性和目标减抗

实际队伍对照覆盖芃芃二／四／六弦的火／地增益、Boss 减抗、星决全队攻击和额外地印记，以及姬瑟贝露先消费、再按库存余量施加六弦双暴。两条机制沿同一属性、印记及伤害结算，原工作台 390px 十四输入／五输入均实拖、切人、整移、保存恢复并计算。无生产机制或存档变更。证据见 `work/cn-team-switch/PENG_TEAM_CHORD_ACCEPTANCE.md` 与 `work/cn-team-switch/GISELLE_CHORD6_TEAM_CRIT_ACCEPTANCE.md`。

## 2026-11-10：实际物件伤后先完成自身载荷，再转发给主人

同一 Item 命中的实际攻击实体与 Source 按原生接收顺序运行。寒悠悠离场炸弹的队伍效果和当前主控效果均先于原主人装备伤后回执；全挡、当击破盾、装备归零与实际回切均有对照。原工作台窄屏六输入、两次切人、整移及保存恢复后保持相同结果。见 `work/cn-team-switch/ITEM_AFTER_DAMAGE_RECEIVER_ORDER.md`。

## 2026-11-10：层数控制的共享属性向英雄和奇波分发

红宝石四弦起的九层增伤按 Tag1000 进入已有 Player 属性队列，按实际声明复制给英雄及本地搭档。归零对照确认后续队友普通伤害和实际奇波特技提高，来源与寿命保持。单人带奇波、三弦、无奇波和原工作台窄屏实际指挥与保存恢复均核。见 `work/cn-team-switch/RUBY_SHARED_TEAM_LAYERS.md`。

## 2026-11-10：共享父 Buff 保留各接收者的子项

原始 Tag1001 的确定性限时父 Buff 先由 Player 结算，再给实际 Hero 复制，子属性跟各自父实例叠层、覆盖和到期。枫糖六弦调谐、兰香子覆盖与增伤、姬瑟贝露重击终段的实际削韧已分别用同轴归零验证。见 `work/cn-team-switch/SHARED_OWNED_TEAM_BUFF_ACCEPTANCE.md`。

## 2026-11-10：单一英雄接收的印记检查父 Buff

真实印记检查的 Self／Source 到达在实际 Hero 上按原共享标签分发。璐璐卡的实际星决等级暴击、米砂木／风和艾妮丝重击增益均用真队伍与归零核验；检查不替代实际扣印记，显式全队接收保持。原工作台窄屏实拖、切换、整移和保存恢复通过。见 `work/cn-team-switch/CHECK_PACK_SHARED_PARENT_ACCEPTANCE.md`。

## 2026-11-10：三类技能共用队伍目标和复制顺序

角色、灵子与套装在来源层绑定原图、激活和等级值，在运行时共用显式 AllHero 的存活队伍选择，以及已接属性、父 Buff、瞬时回能的原始 Tag 复制顺序。同形状继续按 `--discover-native-team-effects` 批量绑定；新规则只扩展共用执行能力。实际三来源同帧与枫糖六弦父项已对照，艾妮丝六弦瞬时给三人实际 8／8／3，佩佩切入后可消费 100 SP 施放星决。54 个不同用例、引用、候选构建及原工作台桌面／窄屏复验通过。见 `work/cn-team-switch/TEAM_EFFECT_ROUTING.md`。

## 2026-11-10：共享父项的队伍治疗与原生回执

确定性的瞬时治疗子叶加入同一个 Tag1001 父项复制入口，按原施疗者最大生命计算、各英雄单独封顶。艾妮丝普攻尾弹七次和星决周期十次分别通过真实队伍切人、过量与移除共享标签对照。Player 原来项保留治疗后回执，四弦和嘟噜灵子的原生触发间隔使同帧复制不重复生效；原星鸣显式全队保持。42 个相关用例、引用、构建及原工作台桌面／窄屏通过，见 `work/cn-team-switch/TAGGED_TEAM_HEAL_ACCEPTANCE.md`。

## 2026-11-10：带 Self 继承的共享加攻

有时限的 Tag1001 Cover 父项沿统一 Player／Hero 队列结算；原生大于 1 的必定准入保留。诺诺满蓄力两次真实命中均发队伍 +8%，米砂无标记时继承失败但原有副本仍生效。源值归零、期限、关 P1 与中蓄对照通过。新实例参考对有标记切回分开处理原来项和新副本的期限与继承，实机对象池路由未实测。19 项、引用、构建及原工作台两条真实流程通过，见 `work/cn-team-switch/TAGGED_SELF_INHERIT_TEAM_BUFF_ACCEPTANCE.md`。

## 2026-11-10：独立条件子项的两层共享

共享父 Buff 的每份实际副本各自解析条件并生成独立属性，子项再走原 Player 分发及 Overlying 上限。芃芃在三人队零弦首次封顶 3，一弦首次 4、再到 6；去父标签仍保留子项共享但两次仅 1→2。报告显示实际层数，真切人轴的队友伤害、续时、到期和两值保持已核。原 14 输入窄屏流程保留原 30 秒等待。见 `work/cn-team-switch/NESTED_TEAM_PROPERTY_ACCEPTANCE.md`。

## 2026-11-10：棺材升层的队伍加攻

有独立时钟且与共享叠层父项同寿命、同上限的拥有属性纳入原队伍入口。兰香子零弦每次给全队 +10%，六弦保持 +15%；两档逐笔归零、切出、棺材消失后生效和自然到期均核。真实 E→Q→E 三口棺材四次升层，实得 1→2→3→3，封顶来项只延长期限。报告层数显示实际计数，见 `work/cn-team-switch/COFFIN_UPGRADE_TEAM_ATTACK_ACCEPTANCE.md`。

## 2026-11-10：回复物首次接收者和队伍治疗分开结算

实际拾取先绑定一个 Hero，Tag1001 的确定性瞬时拥有治疗按原 Player／Hero 入口执行。米砂 0ms 的 Coexist 回复物在小玉实际双拾取时仍取米砂最大生命，三名队员分别入账与封顶，同刻两份来项不合并；去标签与三值对照均核。35 项核心及原工作台两条 390px 真实流程通过。见 `work/cn-team-switch/MISA_PICKUP_TEAM_HEAL_ACCEPTANCE.md`。

## 2026-11-10：队友击破时保留目标效果来源

法兰塔退场后，小玉实际击破会通知角色监听及挫锋，分别保留来源和期限；四组载荷归零证实只改变后续 HP，击破当击、削韧和回能相同。修正原报告目标属性「来源」列，施加与到期均显示实际施加者。390px 六输入实拖、整移、保存刷新和重算通过。见 `work/cn-team-switch/CROSS_HERO_TARGET_BREAK_ACCEPTANCE.md`。

## 2026-11-10：现版三人轮换和装配验收

固定 Boss 下 253 对双人切换轴编译通过。8 条三人代表轴覆盖全 23 人、不同培养和装配，56 个公开技能输入、24 次切人、24 条派生星携实际结算，无待结算伤害。另回放 23 人六弦完整普攻的 119 段，零缺失命中与待结算。390px 原工作台八输入整组实拖、缩放滚动、保存刷新后复算，行旅磨锋分别给三名队员。含静态减冷却的愈伤四件和一阶疾转仍明确拒算。详 `work/cn-team-switch/CURRENT_ROSTER_EQUIPPED_ACCEPTANCE.md`。无发行包。

## 2026-11-10：定弦与跨角色消耗、击破

诺诺二弦入场实际给两枚共享地印记，由艾妮丝和回场诺诺分别消耗；冷却中的回场不重发星携。阿比一弦的削韧只作用本人，在同轴 505 韧 Boss 上击破提前 0.80 秒。原工作台窄屏实拖、整移和保存恢复通过，并把印记库存实际消耗统一显示为「消耗」。详 `work/cn-team-switch/NONO_ENTRY_ABI_BREAK_ACCEPTANCE.md`。

## 2026-11-10：35 输入长轴冷恢复复验

月下秘仪窄屏原完整实拖、组移、保存恢复与复算通过，冷恢复 Worker 26.956 秒返回，27 段无缺击。恶作剧两宽首轮仍超 30 秒，桌面同版有一次 25.792 秒；同请求剖析指向队伍动作的原生状态编译，数值回放能完成。未改时限或生产逻辑，详 `work/cn-team-switch/COLD_RESTORE_35_ACCEPTANCE.md`。

## 2026-11-10：固定 Boss 范围验收通过

23 位角色的常规动作、实际星携及代表三人队归档，现版 6,440 个培养面板、17,156 个装配准入、149 个装配完整战报通过。桌面／390px 原工作台 4 条流程通过，包括实拖、切人、保存刷新、装配降档和明确的拒算回退。按用户范围，115／118 及受影响的 204 条准入留后续，守卫保持。详 `work/cn-team-switch/FIXED_BOSS_SCOPE_ACCEPTANCE.md`，未替换原预览或生成发行包。

随后按用户要求原位更新 5186。PID 39640 和旧资源保留，实际 HTTP 与 23 份角色资源正常；旧版测试草稿由新版恢复、实拖小玉完整普攻、保存刷新和重算通过。详同一验收记录的「原 5186 更新」。

## 2026-11-25：国服公测 3217420 候选

公测角色与动作按独立来源接入原 Workbench 和同一无头核心。桌面和 390px 隔离预览均完成小玉星鸣、五段普攻的真实拖拽与保存复算。全角色单输入普查和队伍切人来源的接续记录见 `work/cn-open-beta-3217420/STATE.md`。5186 当前仍使用三测验收入口。

## 2026-11-25：公测切人和公开动作回放

切人资格、前台窗口和星携调度已连到 3217420 实际来源。寒悠悠与小玉双人轴在 1440px、390px 完成四次技能实拖、三次切换、保存冷刷新和重算，冷却中的末次切换跳过星携。公测固定 Boss 单输入普查 23 人 103 个入口均生成战报，7 个有召唤待结算，62 个留有未接效果。源表已核对回复物、棺材、灵偶和独立 NPC，公测装配效果仍待回放。见 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25：公测召唤、队伍回复与留场验收

寒悠悠、兰香子、米砂和璐璐卡的公测召唤来源已进生产角色缓存，同一核心执行召唤时钟、灵偶出伤、棺材层数、嘲讽与回复物拾取。50 秒固定 Boss 普查 23 人 103 个入口，零待结算伤害，61 个入口仍有未接效果。璐璐卡与寒悠悠轴在 1440px、390px 实拖、切人、保存刷新并重算，召唤物在切出后仍结算 39 次命中。另核公测 Source 生命治疗和两人分享拾取者回能增益。装配控制已逐行定位，效果仍待编译与队伍回放。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25：原 5186 上线公测固定 Boss 试排

原 [5186 工作台](http://127.0.0.1:5186/#/workbench) 已切换到通过动作、切人和召唤样本验收的公测 3217420 构建。实际地址复验了宽屏留场轴、两种宽度的小玉普攻连段拖拽、保存刷新后重算，以及三测草稿和公测新方案并存。继续在隔离目录验证最新的公测装配候选。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25：公测装配和破绽联动复验

公测完整击破在状态切换的同一帧挂上破绽。昂扬巡礼按实际命中时的破绽状态判定，长空协奏按前台角色的共享印记消耗叠加调谐伤害。合法装配样本 68／68、灵子样本 68／77 生成战报。满级四件套样本中的八套可直接计算，星月齐音和愈伤的慈悲的样本受 115／118 限制。独立公测工作台两种宽度均验证了三人队真实拖拽、切人、装配保存刷新、两路全队触发和各自到期。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25：公测共享护盾、击破监听和周期装配

耕种之时、破坏大王、碧空之下和捕捉「闪亮」各五档已进公测装配。复验了共享盾的实际施盾者、转交和叠加、佩戴者击破的全队接收者、风印记消耗与前置层清除、在战定时和实际离场清除。装备／套装 68／68，灵子 72／77。独立工作台桌面与 390px 的破坏大王选装、实拖击破、保存刷新及战报通过。当前合击子监听待公测合击来源正例验收，法兰塔入场重击追击仍有导出缺项。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25：公测装配单输入回放收口

新生、修行中、充能时间、夜栖鸮语、羽夜的思念五档均有实际触发回放。固定 Boss 单输入普查灵子 77／77，装备与套装 68／68，静态矩阵的剩余 320 格均涉及暂缓的 115／118。公测槽位数组修复后，芃芃普攻命中能派生实际后继，法兰塔入场监听依实际标记条件，原先受阻的后续风印记已能结算。独立工作台两种宽度的新生选装、拖拽、保存刷新和队伍战报通过。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25 公测动作免疫状态

公测共用 `700000` 的伤害免疫、控制驱散及免疫、属性 113 +998 由轨道持有的 Buff 管理。自然轨道结束、切人后继续执行的轨道以及后继技能打断，依各自真实 End 释放。公测工作台战报显示角色免疫的生效和解除时点。50 秒固定 Boss 普查 23 人 103 个公开入口均生成战报，三值与前版一致，16 个入口仍有待接效果。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25 公测回能归属与共享调谐

独立实体关键帧与弹体回能按公测实际接收者读取回能增益。星临者的一弦回能、米蒂的满蓄回能和最近获得调谐都已复跑。原工作台桌面与窄屏验收了实拖、切人、定弦设置、保存恢复和共享风补层。50 秒固定 Boss 普查 23 人 103 个公开入口均生成战报，11 个入口有待接效果。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25 公测本人伤害过滤与角色 Buff

原生自身注入的普通伤害先走角色元素过滤。诺诺星决在空地印记和消耗 3 层地印记时，均出现两条本人免疫拦截回执。米砂与璐璐卡共用来源基础生命公式，璐璐卡全队属性同时绑定真实技能等级。夏儿霸体在实际退场时解除，二弦光伤效果按独立寿命到期。50 秒固定 Boss 普查 103 个入口均出战报，6 个入口有待接效果。详 `work/cn-open-beta-3217420/STATE.md`。

## 2026-11-25 公测角色监听与四弦棺木验收

艾妮丝星决回能按接收者各自的实际属性与时钟入账。姬瑟贝露的敌方击破监听用同一战斗事件给队员加攻，莉莉的两条 GP 在无来袭口径下按原父项注册和到期。兰香子四弦棺木使用自身弹体图、原生升层和前台选取，长轴回放产生六次冰印记。50 秒固定 Boss 单输入普查 23 人 103 个入口均出战报，待结算伤害与效果诊断均为 0。详 `work/cn-open-beta-3217420/STATE.md`。

2026-11-25 15:06，原 [5186 工作台](http://127.0.0.1:5186/#/workbench) 更新到通过 145 个装配样本与 24 项桌面、窄屏编辑回归的公测构建。原址核对了公测回能战报、三测草稿恢复和公测新方案。顶栏依据当前草稿的来源显示版本。详 `work/cn-open-beta-3217420/STATE.md`。

## 公测奇波指挥

公测预览可在原工作台配置火灵仔、小夜蝠和笑般若，把动作库的「奇波指挥」拖入对应英雄前台。等级决定特技档位，能量来自独立搭档。23 位英雄与火灵仔的指挥、五档特技、空能量拒绝及队伍切人已回放。小夜蝠和笑般若的 1／81 级特技、星结合击及与火灵仔的混队已回放。星之种与安睡吧，宝贝通过同一队伍效果队列给实际搭档加成。当前使用公测初始模板面板。

前台普攻按来源广播触发火灵仔的浮游火球。23 位英雄各一次普攻共验收 46 发实际命中，切人后的在途弹体继续按原搭档结算。桌面与窄屏实拖整套普攻和奇波指挥后，均可保存刷新并重算。来源及浏览器回执见 `work/cn-open-beta-3217420/STATE.md`。

小夜蝠、笑般若的普通响应使用各自的原生弹体和挂点。箱形弹体与固定姿态下角斗蜥登记的胶囊体做接触检查，笑般若的两次发射沿用圆形布局和延迟队列。

奇波的移动友方弹体按实际发射位姿与已登记的角色、奇波碰撞体做扫掠检查。战报可查看接触对象及实际施疗者、受疗者。批量接入范围和剩余缺项以 [公测验收状态](work/cn-open-beta-3217420/STATE.md) 为准。

落地后生成可接触弹体的奇波特技，可在战报的「触地派生」查看派生数量、接触者和结算状态。固定站位下到期的种子保留其生成与停止记录，治疗和回能按实际接触入账。

奇波弹体触发共享印记分支时，可在战报的「印记检查、消费与分支」查看施放者、所选印记以及扣除层数。风印派生回能按实际来源进入对应奇波的资源账本。

有定时形态的奇波可在战报「出战奇波」下展开「形态切换」。小星喵一系从首次特技登记计时起，分别在 20 秒和 40 秒切换形态。后续特技按施法时的形态和实际能量结算。

乌尔系在战报「奇波冻结」显示开始、结束及覆盖重施，实际触发的碎冰攻击保留施法归属和零伤害结算。

绒耳、碎冰兔和蓝角刺共用的贴地弹在战报「弹体碰撞与行进距离」显示碰撞时点、累计行程与球体半径。短程和远程伤害读取命中时的原生距离条件。

## 公测目标合击窗口

固定 Boss 面板的「合击点来源」可选角斗蜥。战报用当前参考韧性和公测 70% 合击点、25% 大合击阈值计算目标窗口。合击点按原生 10 秒局部时钟计时，大合击随目标击破结束。

配置火灵仔后，动作库的「星结合击」按目标窗口、实际前台、输入许可和奇波冷却准入。23 位角色均与火灵仔跑过实算。小合击的实际命中触发小击破，大合击的伤害按来源清除剩余韧性。战报保留输入和配对起手时点。两种视口均通过拖拽、保存恢复和重算。详 `work/cn-open-beta-3217420/STATE.md`。

## 公测奇波回程与效果接收

小黑小白、黑白无安与大白大黑使用同一回程弹体规则。战报的「弹体回程首次接触」显示每发回到奇波的时间，「接收条件未满足的弹体效果」显示接触目标和对应元素。两张表在 390 像素视口均可直接读取。

固定 2 米 Boss 样例中，小黑小白和黑白无安的末发先接触 Boss，触发次数已消耗。治疗的目标条件只允许奇波，样例中未产生治疗。两只奇波的暴击伤害加成按施放奇波的基础暴击率结算。加杜的防御提升按来源为角色和奇波生效，接触 Boss 时由接收条件拦截。

本批验收时原 5186 提供 205 只奇波。桌面与窄屏通过实际拖拽、五段普攻、对齐的合击双轴、草稿恢复与回程战报验收。见 [205 只验收](work/cn-open-beta-3217420/pet-batch-configured-205/acceptance-summary.json)。

## 公测奇波弹体轨迹

焰灵偶先重置弹体朝向再发射子弹，火烈鹰的速度取本版加权曲线，电灵偶按弹体出生时的所有者坐标计算距离。绒心布里尼按固定地面的射线接触派生，蓝晶刺以贴地后的实际位移累计行程。相关记录可在战报展开「出生姿态、距离条件与停止」。

该批验收时，原 5186 的固定 Boss 目录提供 210 只奇波。桌面与窄屏均通过拖拽、五段普攻、合击双轴、保存和刷新恢复。见 [本批验收](work/cn-open-beta-3217420/pet-batch-configured-210/acceptance-summary.json)。

## 公测奇波护盾、区域与付费合击

原 5186 的固定 Boss 目录已增至 214 只。霆羽兽的特技在战报显示自身不可选中和碰撞恢复的时点。柯瑞夏以原生区域时钟给范围内友方结算治疗及攻防增益。木钉按自己常驻防御施盾，炎鬃霸主的合击消耗 100 点奇波能量。两种窗口完成实拖、合击双轴、草稿保存和旧稿恢复。见 [214 只验收](work/cn-open-beta-3217420/pet-batch-configured-214/acceptance-summary.json)。

## 公测固定 Boss 工作台验收

原 5186 工作台使用国服公测 3217420 计算核心，覆盖 216 只可排轴奇波。火岩卫特技的召唤物沿通用施技图执行，战报记录召唤物的出生属性、技能等级和独立命中。飞信雀在特技位移过程中带动跟随弹体，范围接触给真实目标结算治疗。

固定 2 米、默认命中、Boss 不攻击的样本覆盖 23 名角色的 103 个公开入口、145 个合法装配样本及奇波的 648 个入口。桌面、窄屏均在原址核对实拖、合击双轴、多选拖动、缩放和草稿恢复。原表标为图鉴可见的 215 只均已接入，另有一条来源完整的非图鉴记录可选。见 [验收汇总](work/cn-open-beta-3217420/pet-batch-configured-216/acceptance-summary.json)。

## 公测固定 Boss 本地冷却

固定 Boss 参考假定无服务端冷却回写。装备静态 115 和 118 保留原值进入面板。技能实际周期由配置基础期、通用与对应技能槽的动态属性及最低冷却决定。工作台装配战报标明适用范围。见 [本地规则与验收](work/cn-open-beta-3217420/cooldown-properties-115-118/STATE.md)。

## 公测敌人配置

在原 5186 工作台的「敌人配置」按名称或 ID 查找，选择配置包和等级即可使用该敌人的初始生命、防御、韧性与原表合击阈值。390 条原始记录中，378 个敌人具备可计算面板，其余条目标明来源缺口。「手填目标」保留用户先前输入的数值。

单人及队伍共享目标。多血条按配置比分配生命，当前条耗尽后从下一条满血开始。可破韧标记、恢复延迟、恢复速率、破韧时长和易伤取选定的配置包。弹体使用固定场景的角斗蜥碰撞参考。见 [来源与验收](work/cn-open-beta-3217420/lab-boss/STATE.md)。

## 公测工作台轴上复盘

在时间轴工具栏点「轴上复盘」，按当前方案完整计算。命中标记显示在施放者轨道，Buff 条按实际层数分段，冷却条以实际恢复时点或观察截止结束。可查看角色与奇波能量、目标生命与韧性，以及发生变化的角色生命。点击命中、状态条或曲线点查看变化、来源与目标，同刻多笔结算可切换。详情中的「定位动作」将光标移到来源输入。

编辑动作或更改队伍、装配与目标后，点「刷新复盘」读取当前结果。「收起复盘」回到常规轴视图。详 [公测轴上复盘验收](work/cn-open-beta-3217420/timeline-review/STATE.md)。

### 公测工作台排轴操作

- 首次打开或点「＋」新建方案，从三组空的角色轴和奇波轴开始。点角色轴左侧的「＋」选人，点已有头像换人。点角色名切换动作库，点「配装」调整培养与装备。选择角色后可点同组奇波图标换搭档，点奇波名称调整等级与初始能量。敌人和切人设置在方案栏。
- 点角色名会打开该角色的动作库。点已排动作或已选队员轨道的空白处，也会切换当前编辑角色。拖动动作卡时，可放置的轨道显示虚线，落点显示按 20ms 对齐的起始时间。普通技能拖到本人角色轴，奇波指挥拖到同组奇波轴，切人拖到目标角色轴。把卡片拖回动作库或按 Esc 可以取消。
- 点击标准动作名连续追加，拖入可指定落点。「普攻」放置整套连段，「单次」用于细调。「已排动作」展开动作与批次命令。选中动作可在轴底修改起点和蓄力时长，出现实际占轴冲突时可以定位。
- 全选一套普攻或按 Ctrl 点选几个动作后，按 Ctrl+D 或点轴底的「重复所选动作」将选区追加到轴尾。「整组起点」以选区中最早的动作为准，修改一次可平移整个选区。每次重复或平移都可一步撤销。Ctrl+S 保存当前草稿，在起点框输入后可直接保存。macOS 的对应组合键使用 ⌘。
- 冲突提示显示角色、动作、时刻和原因。点「定位冲突」跳到对应输入，多处冲突可依次切换。轴上的叹号也能直接选中输入，同一轨道同一时刻的多处冲突共用一个标记，连续点按可轮流选中。
- 复盘详情在轴旁打开。「显示」可切换命中、Buff 与层数、冷却、生命／韧性／能量曲线。窄屏的设置和复盘详情从底部打开，点方案栏的「动作」可展开或收起动作库。

相关实排记录见[工作台布局验收](work/cn-open-beta-3217420/workbench-layout/STATE.md)、[六轴与头像选人验收](work/cn-open-beta-3217420/six-lanes/STATE.md)和[选区编辑与冲突定位验收](work/cn-open-beta-3217420/selection-editing/STATE.md)。

### 公测固定窗口 DPS 与单血条击杀

- 点工作台顶栏「战报」。固定窗口 DPS 默认用开战后 30 秒，窗口可在本次观察范围内切换。窗口统计起点包含 0 秒，恰在截止时刻的命中计入更长的窗口。用窗口内实际扣掉的敌人生命除以所选秒数。护盾吸收和归零后的伤害不增加实际扣血。
- 单血条击杀取生命首次从正值变为 0 的结算时点。「查看致死结算」跳到该笔回执。竞速的扣血、削韧和回能汇总止于该笔，同一时点排在后面的结算也排除。观察窗内未击杀时显示剩余生命。
- 固定窗口与击杀结果都由公测无头战报生成。具名多血条敌人在末条第一次归零时计时，战报列出换条时刻与本击实扣。关卡锁血、强制转阶段动作与服务器覆盖参数另需实战回执。循环 DPS 暂缓。见 [固定窗口验收](work/cn-open-beta-3217420/fixed-window-kill/STATE.md)。

### 工作台实验室

- 点顶栏「实验室」。首次打开会尝试锁定当前有效输入；「锁定当前轴」可以刷新基线。可独立调整比较方案的灵子和装备，或在工作台调整装配、奇波后点「取工作台装配与奇波」。原来锁定的轴、目标、观察窗和暴击种子用于两组复算。实验室更改无需写回草稿。
- 「国服日志」可直接导入国服采集记录恢复的战斗报告 JSON，也支持按实验室合同整理的 JSON/JSONL。恢复报告按敌人实例筛选扣血、韧性、血条阶段和死亡回执。整场实扣取服务器确认的敌方生命损失，并校对服务器累计值。仅客户端上报的记录可单独查看。时间列显示相对到包时间，通关平均 DPS 使用结算回执的通关耗时。
- 文件在浏览器本地读取。恢复报告分别标明战斗构建与静态配置参照版本。固定 Boss 基线对比仍使用完整、同构建、同目标配置和等级的规范化记录。[范围和验收](work/cn-open-beta-3217420/lab-boss/STATE.md)
- 可以在工作台用「导入项目」打开国服恢复战报 JSON，也可以在实验室点「从战报创建排轴」。结果作为新方案打开。与当前动作库能明确对应的英雄施放和有证据的切人可移动、撤销和保存。原始星携、奇波与其他对象的施放可在轴上点击复盘，缺少停止回执的施放显示为起点标记。显示菜单可启用 Buff 和过程回执；「战报」打开完整事件筛选。原始回执保留原位置，移动可编辑块时使用记录时长参考。
- 停表区间以 `SCPausableClockSync` 的 `campaign` 回执绘制。时间轴保留经过时间，局部冷却、Buff、回能和子弹计时仍按各自的来源核对。逐击详情可查看 `real_damage`、实际扣血、命中后生命、能量原值、削韧变化、伤害编号及双向观测。技能、Buff、召唤、子弹和结算详情保留可追溯的原始字段。
- 导入已识别的恒溯圜影Ⅱ或Ⅲ录制后，「国服日志」可切换轮次与目标。「复算当前目标」逐笔比较该目标的实扣与计算值，并显示覆盖数、相等数和未复算原因。计算使用已记录的命中、实战等级、分波目标属性及 Buff 实例。工作台的「导入项目」仍生成可编辑排轴，原始回执的时刻按观察层保留。[逐击复算证据](work/cn-open-beta-3217420/abyss-replay/team-audit-state.md)

### 公测实战手排

- 在「培养与配装」独立填写实际角色等级和星赋阶段。在「奇波」里可填写特技等级和实际战斗面板，留空项按客户端模板计算。出战个体的培养结果可直接用其战斗面板数值填写。
- 在「配置敌人」选择深渊房间、刷怪波次中的目标。固定场景按该目标的配置包、元素克制、破韧及房间助益结算。恒溯圜影Ⅲ的「增谐」开场作用于全队英雄。
- 还原排轴时，日志里的技能开始和停止用战斗编号匹配。可证实的蓄力和松手恢复成一个重击输入，包含原生技能槽被替换后的形式。松手保留在输入对齐顺序和复盘中。
- 动作库「单次普攻」按一次完整短按计算。点击或拖入都使用同一条输入路径。[实战动作重排验收](work/cn-open-beta-3217420/abyss-replay/manual-axis-state.md)
- 切人后，若原角色仍按退场流程留场，其来源条件触发的追击可以继续结算。选择手动动作时仍按该角色的前台窗口安排。[留场追击验收](work/cn-open-beta-3217420/abyss-replay/manual-axis-state.md#切出角色留场期间的自动追击)

## 2026-12-08：公测 3217420 实战计算还原（阶段 1 + 阶段 2）验收与主分支同步

- **逐击复算生产闭口**：
  - 计算期属性策略（`checkType=2`）正式接入 `cnActorPropertyEffects.js`、`cnObservedBattleProperties.js` 与 `cnCombatTimelineAdapter.js`，补齐伤害叶标签与按实体/包序/时间唯一绑定的奇波活跃施放 `skillTag`。
  - 按公测 `3217420` 原生 `CombatNumericalCalculationUtility` 接入公式 `119`/`107205` 上下文（来源实体攻击、元素层数、`cfg_id=407` 消耗窗口）；`407` 关联严格要求双侧 `verify_info.source_id` 与 1-hop 包装实例生命周期（移除无原生依据的 `200ms` 硬截断）。
  - 修复死亡包先于末批扣血回执到达导致的 `hpBefore=0` 误拒；按公测 `BattlePropertyData-3217420.cs` 启用 `float32` 属性读数（仅限 `3217420`，不动旧版 Q16 与 `Mathf.RoundToInt`）。
  - 深渊实录逐击复算（`Downloads/12071927` 两场）：**34870（蓝角刺）** 精确 **`648/648`**（`1,094,698 = 1,094,698`），**34880（菜鸡）** 精确 **`2476/2483`**（仅余 7 笔同构 `+1`，`>1` 点偏差 **0**，正扣血覆盖率 **100%**）。
- **216 只奇波常规固定被动批量接入**：
  - 修复公测非 `batch` 固定被动（严格收敛至 `initialPassive === true`）与 0 帧被动控制装载拒绝；扩展奇波运行时（定时形态树、计时/入战/切入/技能前后/元素获取/自身伤害与暴击监听、敌方属性注入、直接免疫与治疗/回能）及跨边界属性编译器（`attr 31`/`5`、8 条计算期条件、`clearType=72`）。
  - 全量 216 物种批量认证达成 **0 装载拒绝 / 0 主动回归**，认证入库 **166 只奇波 / 183 `clean` 槽 / 3 部分槽 / 50 待定槽**；角色第二被动（P2，`skillSystem[5]`）保持 `uniformly-unwired` 不变。
- **关键帧接触准入、还轴清洗与工作台实排验收**：
  - 关键帧接触准入前置到主角目标元素注入前并支持随帧变化箱体采样（`cnCollisionGeometry.js` / `cnKeyFrameInjection.js` / `cnActionProgramLifecycle.js`），命中、伤害、施放者冻结与后续许可共享同一获准事件。
  - 清洗 `cnRecoveredBattleAxis.js`/`cnRecoveredBattleEvents.js` 归属（区分手工输入与自动追击/派生/闪避/奇波/召唤物），升级 `audit-manual-axis.mjs` 分段与 4 类拒绝归因。
  - 全线验收通过：审查 `ready with nits`；静树测试 14 文件 **171/171** 通过、生产引用审计通过、`dist-cn-development` 构建通过；桌面 `1440px` 与窄屏 `390px` 真实工作台排轴、轴上复盘、保存冷刷新、实验室 `34870` 逐击复算（`72/72` 一致）与一键还轴全流程通过（0 `pageerror` / 0 外部请求）。详 [测试报告](work/cn-open-beta-3217420/abyss-replay/stage2-tester-report.md) 与 [实排验收](work/cn-open-beta-3217420/abyss-replay/stage2-inspector-report.md)。

## 2026-12-09：深渊全 14 层/21 房目录补齐、源码回退与 `12082129` 盲测验收

- **深渊目录与锁队/开局面板收口**：
  - `extract-rules.py` 与 `src/data/cn3217420AbyssRooms.json` 扩展至公测全 **14 层 / 21 间**深渊房间（`10001..10007` 塑流圜影Ⅰ–Ⅶ、`20001..20007` 恒溯圜影Ⅰ–Ⅶ，含层 `20004` 房间 `34890`/`34900` · 星馈），并与本机最新客户端 `3403586` 交叉核对 30 张深渊/敌人/刷怪表 100% 一致；`cnCombatTimelineAdapter.js` 同步支持多词条环境静态增益。
  - `cnRecoveredAbyssRounds.js` 与 `cnRecoveredAbyssCalculation.js` 严格按 `SCAbyssHeroInfoSync` 隔离锁队 3 英雄与绑宠（修复 `34900` 退房切回 `SceneMode=3` 混入野外 `199001` 导致 4 英雄无法还轴），并基于 `3217420` 原生 `HeroAttrModuleType`（英雄 9 模块 `[0,1,2,3,8,9,10,11,12]`、奇波 3 模块 `[4,5,6]`）建立统一的开局分包完整性校验、开战前无冲突分包拼装与永久残缺显式拒收。
- **全英雄与 216 奇波按需源码回退**：
  - `cnObservedBattleProperties.js` 克制查询未命中时通用回退到 `cn3217420EnemyCatalog.json`（全量 390 敌）；`cnObservedAbyssDamage.js` 与 `cnPlanningWorkerRuntime.js` 按需将已加载的英雄与 216 奇波源码包纳入 `buildSourceElementCatalog` 回退查询，不增加静态包体体积。
- **全线验收通过**：
  - `Downloads/12082129` 两场盲测逐击复算达成 **34890 精确 `862/862`**（`1,359,696 = 1,359,696`）、**34900 精确 `1,768/1,768`**（`1,343,178 = 1,343,178`），0 误差且活体正扣 100% 闭口；历史 `12071927` 两场零回归（`34870` `648/648`、`34880` `2,476/2,483`）。
  - 审查 `ready`、定向 Vitest 6 文件 **56/56** 通过、生产引用门禁 `0/0`、`dist-cn-development` 全新构建通过，桌面 `1440px` 与窄屏 `390px` 浏览器实排复验 `34890`/`34900` 实验室复算与 `34900` 一键还轴（3 锁队英雄、515 动作、拖动/撤销/冷刷新）全部通过。

## 2026-12-10：阶段 3 短轴自由推演 Buff、时序与伤害对齐验收

- **生产推演核心对齐**：
  - 全链路贯通可选 `options.targetAvailableAtMs`（默认 `0ms`，固定木桩向后兼容）至 `cnBossRelease`、`cnActionProgramLifecycle`、`cnCollisionGeometry`、`cnBulletConditions` 与 `cnPetCommandRuntime`，消除目标出场前的奇波 AI 偷跑与早段接触/冻结。
  - 打通 `capturedOpeningPanel`（静态开局 `SCHeroAttrInfoSync` 面板，含好感 `mod=11` 与图鉴 `mod=12`）与 `nativeLoadout: 1`、`grade > 0` 共存（零静态属性双倍叠加），并消费奇波 5 号模块附属被动 `petDeployments[].capturedModuleSkills` 与 `attr=115`（奇波技能冷却缩减 %）。
  - 接入深渊层 `20004`「星馈」声明式触发链（`17001328 → 17001329 → 17001330/17001331`）、奇波 `types:[1000/1001/1002]` 全队实体路由（覆盖 `510140201`/`536012001`/`532092006`）、`510140102` 在场计时与切出清除、`520184002` 不攻击惰性判定、`own` 顿帧双标志去重、`SPSystem` `shareType=2` 跨实体获取元素全队回能共享，以及 `EventBridgeBehavior` 顿帧零步进保持许可活性；角色第二被动（P2）继续保持 `uniformly-unwired`。
- **还轴恢复、报告透出与严格比对器**：
  - `cnRecoveredBattleEvents.js` 与 `cnRecoveredBattleAxis.js` 优先解析公测原包 `lock_id` 与 `posx/posy/posz`，精确识别合击锁目标与 `target-mismatch` / `joint-strike-window-not-opened`。
  - `cnHeadlessResultReport.js` 向后兼容暴露逐击 `elementId`/`skillId`/`critical`/`calculationBreakdown` 与 `effects.buffLifecycles`（保留真实 `kibo` 身份与 `apply/refresh/stack/remove/expiry` 5 类操作）；`audit-manual-axis.mjs` 升级为跨包 `uniqueId` 反查、严格实体/实例生命周期与非暴/暴击分桶逐叶比对器（诚实区分实录 `op=2` 无终止原因与等层 `op=3` 无寿命重置证据边界）。
- **全线验收通过**：
  - 三大全历史短轴基准窗全部达成 `complete-window` 且出场前 0 偷跑：`34900 [8240,23380)` 17/17 非暴 55 叶 `17,770 → 17,786`（`1.0009`）、`34880 [8820,38820)` 22/22 非暴 35 叶 `21,926 → 23,349`（`1.0649`）、`34890 [22220,47460)` 全历史 31/31 非暴 24 叶 `13,883 → 15,695` 与冷启动 17/17。
  - 四场观测态逐击零回归（`648/648`、`2,476/2,483`、`862/862`、`1,768/1,768`）；审查 `ready with nits`；串行 Vitest 17 文件 **159/159** 通过、引用门禁 `0/0`、`dist-cn-development` 重建通过；桌面 `1440px` 与窄屏 `390px` 浏览器端到端实排（固定木桩 0.22s 首击 + `34900` 实验室复算与 515 动作还轴冷刷新，0 `pageerror` / 0 外部请求）全部通过。详 [实排验收](work/cn-open-beta-3217420/abyss-replay/stage3-inspector-report.md)。

## 2026-12-10：星原档案室双主题 UI / 交互易用性升级与守恒 rDPS 归属验收

- **核心计算与投影补齐（零 UI 计算）**：
  - 原生实现暴击期望口径 `ordinaryCritical = 2`（`1 + CR × (CD - 1)`，导出 `CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL = 2` 供新建方案默认采用，旧存档保持原值、实战轴与实验室锁定实录暴击态），并在同一回执返回 `report.nonCriticalReference`（总伤、DPS 与基准曲线）。
  - 在 `calculationTrace` 每步输出 `bucketInputs`，新增 `src/simulation/projection/cnDamageAttribution.js`（v2）实现守恒 `aDPS / rDPS` 归属（公共元素印记直接归施加者角色、所有奇波自身出伤与被动统一独立成行 `kibo:<petId>`、深渊环境独立成行、对数乘区分摊 + 逐击最大余数凑整严格守恒 `conservation.ok === true`）。
  - 新增 `src/simulation/projection/cnTimelineOverlayProjection.js`，将 `effects.buffLifecycles`、`cooldownReadiness`、`cooldownModifications`、`commonMarkContainers/commonMarks` 与三值状态曲线规范化投影为 `report.timelineOverlays`（`buffBars` / `cooldownBars` / `markTracks` / `enemyDebuffs`，含表现噪声清洗与短减益合并）与 `report.resourceCurves`。角色第二被动（P2）继续保持 `uniformly-unwired`。
- **星原档案室双主题工作台落地（100% MIT 原创、0 外部字体/请求）**：
  - 新增 `src/styles/cn-workbench-tokens.scss` 落地暖宣纸 Light（默认）与暗夜典籍 Dark 双主题及 Element Plus 桥接，顶栏一键切换并持久化至 `localStorage['cn-workbench-theme']`。
  - 重构桌面三栏：`ActionLibraryPanel` + 加高三层多轨 `TimelineGridPreview`（上层 `CnTimelineBuffBand`、中层动作块+命中菱形、下层 `CnTimelineCooldownRail`、底部同步 `CnTimelineMarksTrack` 印记与敌方状态轨、`CnTimelineLayersMenu` 4/4 图层与标准/紧凑密度切换、双向同步 `CnSyncResourceCurves` 敌方韧性与三人 SP 曲线）+ 右侧常驻 384px `CnRightAnalysisPanel`（ECharts 5 `CnDamageDonutPanel` + 5 类 `focusItem` 联动 `CnSelectionDamageDetail`）；配装改由顶栏队伍胶囊与轨头触发按需 440px 四页签抽屉 `CnPlanningCharacterCard`（保留全部既有 `data-testid`）。
  - 升级三层完整战报 `CnCombatReportDialog`（补齐常规固定木桩目标卡、累计伤害+非暴击虚线、中文名资源曲线、乘区溯源 `CnMultiplierTrace`、36 节机制证据折叠）、预设/收藏/历史弹窗与空轴引导卡、`390×844` 底部三 Tab + 独立实验室导航，以及实验室与还轴全部 6 项既有 nits（N1–N6）清零。
- **全线验收通过**：
  - 审查 `ready with nits`（两项 P2 文案 nit 随后一并关闭）；`Workbench.test.js` **113/113**、受影响 14 套件 **172/172**、四场深渊实录逐击零回归（`862/862`、`1,768/1,768`、`648/648`、`2,476/2,483`）、生产引用审计 `0/0`、工作台数据审计 `7/7`、全新 `dist-cn-development`（2747 modules）全部通过；
  - 真实 Edge headless 验收 `ready`（1440 Light/Dark 6 轨完整同屏 `428=428`、390 全 3 Tab 零重叠/零溢出、风味小字对比度 `4.61:1`、0 `pageerror` / 0 外部请求）与 Designer 视觉终审 `ready_with_nits` 通过放行。详 [测试报告](work/cn-open-beta-3217420/abyss-replay/ui-upgrade-tester-report.md) 与 [实排复验](work/cn-open-beta-3217420/abyss-replay/ui-upgrade-inspector-recheck-r3.md)。

## 2026-12-11：槽位分色/去下拉化/非阻塞计算升级与旧测试瘦身

- **视觉清扫与交互手感升级**：
  - 全量清扫时间轴动作块（按 3 角色 `--slot-a/b/c` 与 3 奇波 `--kibo-1/2/3` 槽位淡彩着色、朱红选中态，告别统一墨绿）、右键菜单、展开「已排动作」批次面板、项目下拉、方案栏、预设库与方案对比弹窗的旧暗黑残留，Designer 专项终审 `ready`。
  - 修复 `TimelineGridPreview.vue` 切人头像标记 `planningMode` 下的 `2×` 偏移 bug（`0.0px` 对齐），并支持拖动单切人标记联动平移后续整轴与一步撤销。
  - 重构非阻塞计算架构：重型报告切为 `shallowRef` + `markRaw`，默认改为手动按键计算（`Ctrl+Enter` / 顶栏「立即计算」）+ 可选 `1200ms` 空闲后台自动重算开关（拖动/新操作即时中止抢占，未重算时保留上次指标与「轴已改动」提示）。
  - 全屏可见原生 `<select>` 清零：新建 `CnEntityPickerPopover.vue` 与 `CnDrawerPicker.vue`，将主屏 8 个与抽屉 30+ 原生下拉升级为星原档案室风格推荐置顶（灵子读原生 `recommend_soulessence1/2`、装备置顶已穿套装与同元素、奇波同元素置顶）+ 多维芯片筛选 + 分段/步进控件，保留全部既有 `data-testid` 兼容。
  - 修复 `cnNativeLayerState.js:4094` `own-sp` 分支未定义 `receiver.id` → `event.actorId` 并补真实 `109001` 资产回归。
- **项目空间与遗留旧测试清理**：
  - 移除 19 个遗留 M11–M13 工作树及未跟踪二三测 `work/` 与 63 份旧预览构建（释放实盘 +21.5 GB）；将 `src/__tests__/` 从 667 精简至 390 文件（`e2e/` 19→12），清理失效三测 Python 夹具。
  - 验证通过：全量默认 Vitest **390/390 文件（2,988 用例）0 失败**、最新联合回归 9 套件 **219/219**、Python `test:client-intake` **165/165**、生产引用门禁 `0/0`（423 文件）、工作台数据门禁 `7/7` 与全新 `dist-cn-development` 构建通过。

## 2026-12-11（续）：轴头配装/能量/换位栏、直选浮窗、零延迟拖入与满屏可视化升级

- **布局瘦身与满屏占满**：
  - 移除顶栏右上角冗余队伍胶囊（删除 `CnTeamLoadoutCapsules.vue`）与重复按钮及结果条残留目标胶囊，新增左下角常驻敌人摘要卡 `CnEnemySummaryCard.vue`。
  - 统一底部唯一 5 轨 1:1 同步水平滚动条，优化英雄/已选奇波/空奇波轨高（`94/58/36px`）保证 CD 条零截断；左列敌人卡贴底、中列 `CnSyncResourceCurves` 以 `flex: 1 1 auto` 自适应伸展，彻底消除 1440×900 / 1920×1080 底部空白断层。
- **轴头角色栏与直选浮窗**：
  - 新建 `CnLaneHeaderControls.vue`：左缘 18px 通高 `⌃/⋮⋮/⌄` 纵向换位抓手栏（配合 `TimelineGridPreview` 60fps 跟手悬浮克隆虚影、源位 `opacity: 0.35` 弱化与 `top: 0` 满显 2px 朱红插入线，非空轴换位保留原开场前台 `首发` 徽标）、按角色独立 `⚡` 初始能量弹层、底部 1 灵子（`灵`）+ 5 装备（`武/上/下/耳/戒`）快捷槽。
  - 新建居中卡片式直选浮窗 `CnDirectLoadoutModal.vue`：点击轴头灵子/装备槽直接弹出，内置 5 槽页签、关键字与多维芯片筛选、悬停属性/套装预览、单击即穿戴与底部滑条/星级微调；`⚙` 仍保留打开完整 4 页签抽屉。
  - 抽屉与培养升级：原表模式下依据临阶+星赐自动推算并只读展示 4 个主动技能等级、移除旧版「灵子突破」并按等级自动对齐 `rank`、全等级控件升级为 `CnLevelSliderInput.vue`（滑条+数字输入框）、灵子与装备层叠术语统一改称「星」。
- **零延迟拖入、默认菱形伤害帧与来源溯源清洗**：
  - 新建 `CnLibraryDragGhost.vue` 实现 4px 起拖 60fps 跟手悬浮虚影，拖入过程彻底去除 Worker 模拟卡顿，2.5ms 同步渲染轨上虚影与 Light/Dark 朱红对齐竖线，并支持单归属技能跨轨磁性投影。
  - 默认常显动作块下缘菱形伤害帧标记 `♦`（英雄与奇波轨均直读已算报告，无需先开「轴上复盘」）；补齐动作/Buff/Debuff/印记/CD 全量结构化来源溯源、动作详情关联效果去重与内部控制态折叠；过滤 `目标位移（固定位置参考）` 噪音并将 Buff/Debuff 刷新刻痕改为像素节流 4px 底部短刻。
- **全线验证通过**：
  - 受影响全套件 12 文件 **248/248** 通过、`audit:production-imports:check` **0/0**（423 可达）、`audit:workbench-data:check` **7/7**、四场深渊逐击零回归重验全过（`648/648`、`2,476/2,483`、`862/862`、`1,768/1,768`）、全新 `dist-cn-development` 构建通过；Inspector r7 双分辨率双主题实测（0 `pageerror` / 0 外部请求）与 Designer r6 视觉终审通过。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-12：六项培养面板、104 动态奇波因子、属性详情浮窗、双时间口径与停表幕布、奇波 SP 追踪、键位/操作轴及 Agent 自动搜轴

- **六项培养面板完整闭环与「超限强度」统一**：
  - 新增 `src/domain/cnPanelCultivation.js` 与确定性目录 `src/data/generated/cn3217420PanelCultivation.json`（含 234/234 冻结简中 L1 奇波因子说明，生成器 `work/cn-open-beta-3217420/build-panel-cultivation-catalog.mjs`），全链路打通角色好感（`mod=0`）、奇波双向好感（`mod=11` 返还主人 + 18% 客户端公式继承）、奇波 6 维潜能（double→float 精度核对）、8 槽因子居中直选、家园图腾（`mod=12`，10 座 Lv 0–15）与奇波图鉴（`CnTeamBonusModal.vue`），全局属性 `229/2229` 统一改称「超限强度」。
- **104 个固定 Boss 动态/混合/特殊奇波因子接入**：
  - `work/cn-open-beta-3217420/build-pet-gene-skill-graphs.py` 确定性生成完整技能图 `src/data/generated/cn3217420PetGeneSkills.json` 与轻量摘要 `cn3217420PetGeneSkillStatus.json`，闭合 A96 + 混合 3 + 特殊 5 共 104 个动态因子（另有 B11 诚实标注「固定木桩不触发」，全 234 因子清零盲区），实证周期回能、分享回能与属性 `115` 冷却缩减真实参与调度并完成 `533814` 静态/动态去重。
- **原型对齐 r8、轴头属性详情浮窗、键位统一与按键操作轴**：
  - 完成 2 行合体顶栏、自适应缩放、曲线标尺、Buff 内部名清洗、奇波直选浮窗与 6 槽稀有度色条；
  - 新增纯领域投影 `src/domain/cnPanelDetailProjection.js` 与星原档案室双栏浮窗 `CnActorPanelDetailModal.vue`（角色/奇波双页签、生效技能、654 条冻结原表简中文案参数展开、可折叠来源明细与计算口径），并在 `vite.config.js` 将 216 份奇波 JSON 纳入外置资产加载；
  - 全局统一蓝色星原 PC 键位规范（`R` 星决技 / `E` 星鸣技 / `Q` 奇波特技 / `Z` 召唤回收 / `F` 合击 / `1/2/3` 切人），在公测模式恢复双主题顶部「按键操作轴」（`TimelineOperationAxis.vue`）并支持 `(Hold)` 长按区间线与拖动/换位 0ms 同步。
- **副本停表实证、双时间口径、Endaxis 全高停表幕布与奇波 SP 追踪**：
  - 新增 `src/simulation/projection/cnClockBasisProjection.js` 实现版本化 `ClockTrace` 与 `metricsByBasis.{elapsed, campaign}`（保留原生动作/CD/Buff/破韧时钟不变）；修复 `cnRecoveredBattleEvents.js` 实战还轴 `0 段停表` Bug，五场 75 段协议停表逐毫秒对齐（`32051` 及 `34870/34880/34890/34900`）；核对柯瑞夏 `206` 世界缩放与艾妮丝 `11200213` 独立计分候选；
  - 时间轴落地 Endaxis 风格全高半透明停表幕布（`pointer-events: none`、`1px dashed` 虚线边界、时间尺独立时长标注带零 CD 遮挡、图层开关），结果条与战报一键切换「真实时间 / 扣停表」；修复 1920 紧凑密度 `data-cn-track-density` 接线使 18 快捷槽零裁切；
  - 投影与展示出战奇波 SP 轨迹（`CnSyncResourceCurves.vue` / `CnReportResourceCurves.vue`），奇波轨头新增 `⚡` 初始能量快捷浮层与冷刷新持久化。
- **P0 小玉 6 弦修复与 23×7×6 扫雷 + 3217420 Agent 自动搜轴 CLI**：
  - 修复公测 3217420 涂山小玉 6 弦 `101010222` 原生条件布局与米砂/末音/姬瑟贝露 6 弦 0ms 纯特效 Cover 崩溃，新增 23 角色 × 0–6 弦扫雷回归（930/966 模拟通过，红宝石 `103002` 1–6 弦 7 个调谐子效果保留清晰中文诊断）；
  - 新增 `src/cn-search/**` 与 `scripts/run-cn-agent-search.mjs`（`npm run search:cn-agent`），支持 `fixed-window-dps` / `fastest-kill` / `steady-state-cyclic-dps` × `--clock-basis elapsed|campaign`、静态编译上下文复用、多核 Worker 池与 `.promilia-workbench.json` 0 误差回读。
- **全线验证通过**：
  - 受影响全套件 20 文件 **419/419** 闭环（最新前端回归 10 文件 **257/257**、并行 `cn-search + cnAllHeroesGradeSmoke` **28/28**）、`audit:production-imports:check` **0/0**（437 可达）、`audit:workbench-data:check` **7/7**、四场深渊 `5,761` 逐击零回归（`648/648`、`2,476/2,483`、`862/862`、`1,768/1,768`）、全新 `dist-cn-development`（`index-sQyGxLVJ.js`）构建并热更新 `5186` 预览；Reviewer-1 / Reviewer-2 / Tester / Inspector（0 nit `ready`）/ Designer-Astra（0 nit `ready`）全线签核。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-13：红宝石 1–6 弦 966/966 满贯、216 奇波 239 槽固定被动全量收官、灵子路由修复与网页端「一键自动搜轴」

- **红宝石（`103002`）1–6 弦战斗子机制接入（23×7×6 达成 966/966 满贯）**：
  - 接入 `ast_103002422.asset|0`（`ConfigTAccumulatedConsumeElementParams`）调谐消耗监听及 `103002442` 下全部 7 个原生战斗子效果，并修复焰翎龙 `500058014` 消费（`actionId:null`）及编译形态丢失；同轴 0/1/6 弦实扣 `5,112 → 5,603 → 7,278`，移除 `cnAllHeroesGradeSmoke.test.js` 唯一例外分支，23 角色 × 7 弦 × 6 类 = **966/966** 全部合法零诊断。
- **全 216 只奇波 / 239 槽固定被动全量认证收官 & 奇波联动灵子路由修复**：
  - 修复生产奇波导电螳 `500069`/电锯螳 `500070` 玩家容器掩码抛错（`+1,400` 正常生效）、狱鬼面 `500321:102` 幽剑共享印记 `150…950` 账本、以及灵子「星之种 `1900760` (`19007606`)」奇波停技监听与效果收件人路由（严格按 `SelfPet=9` 与 `Self=0 / ControllingHero=3` 路由至停技奇波与当时前台英雄，无自宠切人不误拒；星之种与「安睡吧，宝贝 `1900770`」10 档归零对照 `26 → 28..30 / 30..34` 均已验证）。
  - 开放 13 种 Bucket A 奇波固定被动核心原语，补齐 3 个旧导出漏槽（`500815/816` 锋芒毕露 `2|4` 在战驻场防穿 `12%`、`500640:102` 锁血）、`alternateForms` 闭包及 `500609/610/611` 16s `formIndex=1` 换形消费，无损补齐 49 份奇波源共 60 条被动闭包；全量 `audit-pet-passives.mjs --all` 达成 **216/216 奇波 · 239/239 槽 = 223 `applied` + 16 `inactive-with-evidence` + 0 `pending` + 0 `rejected` + 0 主动回归**（主动入口 `648/648`、2 号槽 `195/195`）。
- **网页端「一键自动搜轴」面板与浏览器 Web Worker（含 4 项精修收口）**：
  - 新增 `src/features/workbench/cnAutoSearchWorker.js`、`cnAutoSearchWorkerRuntime.js` 与 `CnAutoSearchModal.vue`，直接复用 `src/cn-search/` 纯核心及 `cnPlanningWorkerRuntime.js` 三个本地外置 JSON 加载器（Worker 入口 `3.3 KB`，0 外部网络请求）；支持 3 目标 × 双时间口径、后台实时进度与中途停止、Top-N 重复轴合并与同分首差提示、一键应用到时间轴（与完整战报全字段逐值一致）及撤销/重做自动重算恢复原基线 DPS、快捷键防穿透、双主题投影与蓝原 `R/E/Q/Z/F/1-3` 键帽规范。
- **全线验证通过**：
  - 静默树最终整合验证（Tester `ready`，0 nit）：11 套件 **278/278** 全绿（独立计数 **966/966**、`cnAgentSearch.test.js` 默认超时调宽至 `55000ms` 最坏仅占 60.9%）、`audit:production-imports:check` **0/0**（440 可达）、`audit:workbench-data:check` **7/7**、四场深渊 **5,761** 逐击与基线递归逐字段全等、默认 Node 堆 34.42s 构建 `dist-cn-development`（`index-FtChzajx.js`，49/49 新奇波 JSON 全外置）并热切换 `5186` 预览；Reviewer-1 / Reviewer-2 / Inspector / Designer-Astra 全线签核。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-14：常规重算提速、常驻曲线与收起拉高、全 23 角色 0ms 静态衔接表、动作块最佳占轴时长与击杀前 DPS

- **常规工作台 Worker 与 `verify-handoff` 算力大幅提速**：
  - `cnPlanningWorkerRuntime.js` 新增静态队伍上下文 LRU 复用（`teamStaticContexts`）、切人前缀检查点复用与 `handoffPrefixKey` 轻量来源身份散列（三人 `timeline` 四查询 `2,536.8ms → 351.7ms`）；常规热重算提速 **2.27×–3.31×**、浏览器热删提速 **1.78×**、36 次搜轴提速 **1.35×–2.35×**；
  - `cnHandoffGuides.js` 以自然停点与真实证据下界取代全量 20ms 线性穷举，并归类 `CN insufficient SP` 为候选拒绝、关闭 `verify-handoff` 内多余复盘快照，30s 三人满能小玉 `E→R` 从 **26.10s（74 次重放）→ 1.38s（3 次重放）**、0 SP 缺能 **1.09s** 干净 `blocked`。
- **全 23 公测角色静态衔接基线表（0ms 瞬落与拖动三类刻度）与动作块最佳衔接占轴时长**：
  - 新增确定性离线生成器 `scripts/generate-cn-handoff-catalog.mjs`、冻结目录 `src/data/cn3217420HandoffCatalog.json`（真实 3217420 内核离线重放 12,694 次，覆盖 **23 角色 / 173 形态 / 865 转移**，237 KB，二次 `--check` SHA-256 逐字节一致）与零 Worker 同步查表模块 `src/domain/cnStaticHandoffCatalog.js`（单次构造 guide `0.0017ms`）；
  - 彻底移除抢占单 Worker 的后台 `verify-handoff` 预热：点击第 2 招瞬落（真机 30s 实测小玉 `E→R` **`16.5ms`** 落 `1480ms`、艾妮丝 `A1→E` **`27ms`** 落 `120ms`、`verify-handoff = 0`），立即从动作库拖或拖已有块均 0ms 呈现三类刻度（`earliest` 最早打断 / `sustained` 持续输入 / `safe` 最佳不丢伤）与 6px 微磁吸（等距优先保伤，`Alt` 临时取消、`Esc` 回滚，420ms 拖动 0 Worker 发包）；
  - 所有公测主技能动作块从拖入预览、未结算到结算全程仅显示到最佳衔接点长度 `bestCutoffDeltaMs`（去掉无意义收招尾，如小玉 `E` 全程 `1.48s` 而非 `4.62s`；后接 `20ms` SwapCancel 留场切人保持 `1.48s` 不误缩；`0.80s` 提前打断裁至 `0.80s` 并保留丢伤提示；普攻连段如 `A1→A2` 对齐具体转移无缝衔接；无验证点招式与实录模式零误裁；悬停可读完整收招；战斗模拟内核零改动）。
- **页面稳定性、布局、奇波动作库与击杀前 DPS 全链路闭环**：
  - 计算中全程常驻保留「印记·敌方」轨、基线/旧态「韧性/能量曲线」与右侧「实时伤害分析」栏（消除闪烁卸载）；收起曲线时动态拉高英雄及已装备奇波轨填满中间空白；时间尺停表时长带永久锁死单行（0.5× 碰撞省略文字留短横条，0px 跳变）；
  - 左侧动作库与伤害明细统一将「奇波指挥」更名为 **`奇波特技（Q）`**，装备奇波即常显 **`奇波合击（F）`**；补齐动作库被拖源卡 `0.38` 虚线弱化、暗夜刻度 AAA 对比度（`7.43:1–10.98:1`）、三层标尺叠放（`stem < glyph < 实底 tag`，`2.75×` 0 穿线像素）与 `0.5×` 窄距图元纵向错行（`0px²` 重叠）；
  - `cnClockBasisProjection.js` 与 `projectCnFixedBossMetrics.js` / `cnRecoveredBattleReport.js` 为双时间口径纯增 `killHpDamage` 与 `killDps`（严格零分母与缺证保护，保留原固定窗）；`CnResultStrip.vue`、`CnReportSummary.vue`、`TimelineGridPreview.vue` 与 `CnSelectionDamageDetail.vue` 落地 **`击杀时间`**、窗内击杀自动切换主显 **`击杀前 DPS`**（真机 100,000 HP 实测 `5.060s / 19,762.846`、停表双口径 `7.300s / 13,698.630 ↔ 5.067s / 19,736.842`）、时间轴非阻塞击杀虚线（`z=1` 位于动作块下不穿字）+ 自动避让游标的击杀徽章，以及击杀后 0 实扣动作明确提示（宣纸 `5.986:1` / 暗夜 `5.925:1`）。
- **全线验证通过**：
  - 全部受影响套件全绿（含整合 8 文件 330/330、7 文件 348/348、核心 5 文件 99/99 及最终回归 17/17）、`audit:production-imports:check` **0/0**（442 可达）、`audit:workbench-data:check` **7/7**、四场深渊 **5,761** 逐击与基线 SHA-256 逐字节全等（`153AC85A…`）、全新 `dist-cn-development`（`index-CUtYo2xc.js`）构建并热切换 `5186` 预览；Reviewer-1 / Reviewer-2 / Tester / Inspector / Designer-Astra 全线签核 **`ready`**。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-14（续）：极窄按键操作轴与涂山小玉派生形态、核心修复、「与君结缘」主形态条及「缘结值」管理与曲线

- **极窄高可读按键操作轴与平台纵滚槽末端对齐**：
  - `projectTimelineOperationInputs.js`、`TimelineOperationAxis.vue` 与 `TimelineGridPreview.vue` 落地按需收窄鼠标左/右键 SVG 图元（常规 `13×16px`，仅在能减行时缩至 `9×14px`）+ 内置 `6×2px` 长按横杠 + 独立 `y=20–22` 真实长按时长线（同行重叠拆 `y=19/21` 双轨、未知 `endMs` 不虚构）及 `14×16px` 字母/数字键帽；原 8 键连段在 `0.5× / 1.25× / 2.75×` 由 `5/3/2` 行精准压至 **`2 / 1 / 1` 行（`50 / 26 / 26px`）**；
  - 超过 2 行的极端密集输入局部聚类为 `≥24px` 计数按钮（`×N / N 次 / 99+`），与左侧「按键」图例按钮共用 Teleport 逐项输入列表浮层（双主题同步、`Esc` 回焦、拖动期锁高零跳动）；将 `--cn-scale-right-gutter` 提升至 `.timeline-scale` 与 `.cn-unified-hscroll` 共同祖先，彻底消除 `1440×650` 平台纵滚槽下的末端 10px 裁切（5 视口一致 `549px / maxScrollLeft 171px`，末端 `24px` + `4px` 引线全显）。
- **涂山小玉（`101010`）两个核心 Bug 修复与通用初始专属资源合同（`9db67018`）**：
  - 修复公测通用选轨 `source-native-element-layers` 漏读父状态 `101010129` 活跃窗口的 Bug（`compileCnActionProgramInputs.js` / `cnNativeLayerState.js`）：`R@0→E@5200→H@6940` 现正确派生 `42/1`（强化特殊重击且可接 A），`R@0→H@5160→A@6180` 正确派生 `01/1`（强化普攻第 1 段），强化连段稳定终止于 `01/1 → 04/1 → 05/1 → 42/1`；
  - 修复特殊重击把缘结值打满至 100 后再接普通重击（`H@0 H@1320 E@2700 H@4440 H@6700`）触发 `pending cast` 崩溃的问题（保留 `pendingCounterCasts` 安全防线）；
  - 新增 `src/domain/cnHeroSpecialResources.js` 与 `baseline.initialSpecialResources` 白名单合同（首批登记涂山小玉 `101010115`「缘结值」`0..100`；缺省/显式 0 归一与原空状态 `inputHash`/`prefixKey` 逐字节一致，非零首输入前初始化且不伪造获取，100 开局不自动赠 `129`）。
- **小玉形态徽标、「画扇春」详情、「与君结缘」置顶主形态条与「缘结值」UI 全闭环**：
  - `cnPlanningTimeline.js`、`projectCnHeroSpecialResources.js`、`cnTimelineOverlayProjection.js` 与前端组件统一消费纯投影 `display` / `stanceWindows` / `specialResources`（零前端猜测）：彻底消除 `10101042` 占位「被动」与全局 `formIndex===1` 误标，区分普通重击（`10/0 & 10/1`）/ 特殊重击（`42/0`）/ 强化重击（`10/2`）/ 强化特殊重击（`42/1`）/ 强化普攻 1–3 段（`01/1 & 04/1 & 05/1`），全形态副标题与悬停统一展示官方族名 **「画扇春」**；极窄 `5.48px` 未选中丢伤块去侧边描边后 `!` 实测对比度 `8.998 / 8.129:1` 且与形态圆点/`♦` `0px²` 重叠；
  - 「与君结缘」置顶 Buff 第 0 行（支持驱散重挂双段 `3.920–9.560s` & `9.680–19.680s`，子行第 1 行「结缘超限强度」，隐藏 `101010115` 裸计数噪点条，点击联动右栏「角色形态详情」并在跨工程导入/切换时彻底清空旧焦点防串用）；
  - 仅在已登记角色（涂山小玉）轨头并排展示 `⚡ 初SP` + 实时游标「缘结值」（完整姓名不截断，次行级弦对比 `5.90 / 6.48:1`），点击直弹居中 0–100 配置浮窗（双主题同步、`0/50/100` 预设、提示「满值不代表已进入与君结缘」、支持 Undo/Redo、实录只读）；底部「SP / 专属」曲线接入梅紫阶梯线、「缘」聚焦芯片、`y=13` 满值参考线与同帧 `+5/+3` & 本招合计明细；
  - 拆除 `.compact-planning .timeline-frame-cursor` 的 `transform` 层叠上下文，落地平层 `z-index` 序 `1<2<3<5<6<7<10<11`（游标手柄恢复 136/144 精确朱红像素、空轨 285/285 行竖线不断线、动作块内 0/21 行绝不穿字，拖动源位虚线对比 `4.22 / 3.21:1`）。
- **验证与收口状态**：
  - 核心 10 套 `160/160`、综合 9 套 `326/326`、前端 5 套 `268/268`、R3 回归 `118/118` 全绿；`audit:production-imports:check` **0/0**、`audit:workbench-data:check` **7/7**；22 份产物 CSS 暗夜根污染 **0 条**；四场深渊 **5,761** 逐击与基线 SHA-256 逐字节全等（`153AC85A…`）；最新 `dist-cn-development`（`index-C6jPFO4m.js`）已热切至 `5186` 预览；Reviewer-2（核心 `ready_with_nits`）/ Tester（R1–R3 全 `ready`）/ Inspector（R3 `ready`）通过，经用户确认按当前状态提交推送，保留两处拖动瞬间极微像素备忘（游标手柄与保伤 `◆` 重合错行、贴边起拖源位框左缩 1px）入轻度待办。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-15：方案 A 0ms 静态优先编辑、统一防空窗悬停提示、小玉 `42/0`&`42/1` 稳定命中与满缘结 `10/2` 拆段及姿态纯三段强化普攻

- **方案 A · 公测静态优先 0ms 零等待编辑与全动作保底可视宽**：
  - `Workbench.vue`、`TimelineGridPreview.vue` 与 `cnPlanningTimeline.js` 对公测紧缩工作台取消独立的 `resultMode: 'timeline'`（「更新占轴中」）Pass，合并为单次 `450ms` 停手 `full` 结算（`CnResultStrip.vue` 同步文案，手动模式编辑/拖动 0 后台发包，快操作自动中止过期静默 Worker），移除 `.cn-timing-pending` 虚态与「待确认/等待核心计算实际占轴」内部术语，同时保持旧版 `2451868` 非紧凑工作台行为 100% 不变；
  - 放开全部 23 角色未结算技能与奇波特技 `Q` / 奇波合击 `F` 的 0ms 静态占轴宽，并落地 `CN_COMPACT_ACTION_MIN_WIDTH_PX = 8`（`0.5×` 相邻五段与 `4×` 轴末 `R@29980ms` 均保持 `≥8px` 不裁切）；新增 `resolveCnStaticNormalChainPlan` 与 `cnPlanningWorkerRuntime.js` 多人 `normal-chain` 静态上下文复用，常态 5 段与姿态内**纯 3 段强化普攻**（`0 / +1220 / +2660ms`，不附带第 4 下 `[强特] 重击`）点击/拖入均 0ms 同步落轴（含双人非空轴 `10.00s` 5 段常规普攻），受阻时 0ms 经底栏 `cn-planning-action-notice` 提示精确可用时点（如 `9900ms`）；
  - 根治编辑动作导致缩放自动跳回 `1.25×`（`zoomResetKey` 仅绑方案 ID）与 `Alt` 拖动失焦卡死；新增动作库拖入 0ms 静态派生形态实时预览（`CnLibraryDragGhost.vue` + 轴上虚影）并支持无战报静态未结算态的 `◆` 最佳衔接磁吸（`A5→42/0→E` `4.06s`、`R→42/1→E` `5.68s`）。
- **涂山小玉 `42/0`&`42/1` 稳定命中身份、满缘结 `10/2` 拆两段与强重击后 `9.90s` 磁吸/强化普攻截尾**：
  - `cnSharedBulletRuntime.js`、`cnActionCompletions.js` 与 `cnHandoffGuides.js` 落地稳定命中来源身份比较并绑定小玉风印记消费叶 `ast_796`（消除 6.02s 特殊重击延后误报 `!`「少 7 段」，真打断 0/8 精确展示打断者与首屏红卡，去除矛盾的通用零伤功能说明）；局部刷新 `cn3217420HandoffCatalog.json` 小玉子集（28→33 条、32 处 `unknown→verified`，其余 22 角色 165 条逐字节未动）：`A5→42/0` 截尾 `0.90s`（`E +900ms`），`R→42/1` & `R→05/1→42/1` 截尾 `0.52s`（`E +520ms`），`R→E→42/1` 截尾 `1.02s`；
  - 满 100 缘结自动续接拆为两段轴块：手输 `重击`（`7.32–8.60s`，7 段）+ 只读派生官方名 `[强] 重击`（`强化重击`，`8.60–12.98s`，5 段，左缘与「与君结缘」`0px` 齐平，右栏起止/时长/段数明细自洽；100 开局瞬转仍为单段 `[强] 重击`）；修复强重击后衔接前驱识别与上下文一致性目录查找（`cnStaticHandoffCatalog.js` `byContextConsensus`）：强重击后点击与库拖 A 均 0ms 精准落/吸附 `9.90s`、`E` 吸附 `20.08s`（CD 对齐）/`4.92s`（无前置 E），`[强1/2/3] 普攻` 截尾 `1.10s / 1.00s / 0.50s`；`cnPlanningNormalChain.js` Worker 兜底同步截停于纯 3 段强化普攻。
- **防空窗统一悬停提示、轨面去噪与交互打磨**：
  - 新增单实例防空壳组件 `src/features/workbench/CnWorkbenchTooltip.vue` 并迁移主工作台全部原生 `title`（主工作台原生 `[title] = 0`，空串/空白绝不挂载空盒，滚动/按下/拖动/`Esc` 瞬清，双主题对比 `>14:1`），同时移除过期「该角色接入中的参考占轴」悬停噪点；
  - `cnTimelineOverlayProjection.js` 与 `TimelineGridPreview.vue` 默认隐藏无直接属性修正的英雄 `cn-native-counter`（4 弦回光 / 6 弦返风）与敌方 `:consume-pack:` 超限容器（消除默认敌方轨风/光 overdrive 假「减」标，开启内部层开关仍可复查）；
  - 游标全面解耦点击（仅拖动游标手柄、手柄 `←/→` 微调与播放步进移动游标）；取消未选中伤害帧 `♦` 天然变红；紧凑框选蒙版改为 14% 半透明；闭环 `7596fc8e` 备忘的两处拖动极微像素打磨（游标手柄避让 `◆`/`‖`、拖动源位虚线框左缩 `1px`）与 `26.9–30px` 极窄块防裁字门槛。
- **全线验证通过**：
  - `排轴器-Tester`（`#27b7189b` `ready`）：7 套联合单测 **248/248** + 旧版 `2451868` 定向回归 **1/1**、双静态门禁 `0/0` 与 `7/7`、`git diff --check` 通过；四场深渊 **5,761** 逐击实跑复验与冻结基线 **逐字节一致**（`35,145,892 B / 153AC85A…98F7`）；公测构建 `dist-cn-development`（入口 `index-CJfGatxe.js`）通过，22 份构建 CSS 暗夜根污染 **0 条**，`5186`（pid `47300`）热切冒烟 `0` 报错；
  - `排轴器-Inspector` R4（`#cdbae4df` `ready`，0 阻断、0 Nit）：宣纸 `1440×900` + 暗夜 `1920×1080` 实拍验证强重击后 `9.90s` 0ms 落点与 `◆` 磁吸、0ms 纯 3 段强化普攻与 `1.10/1.00/0.50s` 截尾、双人非空轴 `10.00s` 0ms 5 段常规普攻及 0 报错/0 溢出硬门禁全过（`17.00s` 跨 `18.60s` 姿态过期边界走 Worker 兜底已获用户豁免记入 P2 候补）；历史分波均经 `Reviewer-2` 与 `Designer-Astra` 复审闭环。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-15（续）：Endaxis 级伤害详情账本与战斗来源图（DAG）、实扣构成图、全局「星赐」定名、单 Boss 34930/34940 观测复算三修与连续点击防堆叠

- **Endaxis 级双主题伤害详情账本与交互式战斗来源图（DAG）**：
  - 新增纯只读投影 `src/simulation/projection/cnHitProvenanceProjection.js`（`getCnHitIndex`、`listActionHits`、`projectHitDetail`、`projectHitOrigins`、`projectCnDamageComposition`，`DATA_STRUCTURE_CHANGES.md` 同步登记只读视图合同）：复用同版 HP 快照、delta 与归属索引，零 UI 重算、0 次报告克隆；按 `sourceIdentity.tags` / `calculationBreakdown.propertyTags.tags` 原生解码全部真实元素（`风/光/火/水/木/雷/冰/地/暗/物理`，修复 `101010130` 缺元素，A–F 543/543 笔全有准确分类与模式 `直伤/超限/真伤`）；显式外键与可证时序建边（拒同帧猜边与跨次重挂）；对齐上游 Endaxis 设计移除 DAG 中静态战前养成卡（仅留战斗内修正、动作、弹体、印记与创建快照，样本 E 最大 DAG 从 `55 节点 / 94 边` 收敛至 `35 节点 / 71 边`，首次构图 P95 `0.111ms`）；
  - 新增共用组件 `src/features/workbench/CnHitDamageLedger.vue`（右栏 334px 与完整战报 400px 共用）：首屏置顶「直伤/超限/真伤」实底徽章 + 真实元素描边徽章 + 实扣主数字，展示普通/暴击对照（期望口径诚实显 `— / —`，超限无普通暴击区）、真实护盾余额与过盾结算（如 `1,000 → 312 → 0`）、按真实 `calculationTrace` 顺序展开的基础面板/乘区树（含自身修正，支持 `↗` 直跳 DAG 对应修正节点）与 `10101042/0,1` 官方形态名；
  - 新增懒加载组件 `src/features/workbench/CnHitOriginGraphDialog.vue` 与 `src/features/workbench/cnHitOriginGraphLayout.js`：独立动态 chunk 首屏不加载，跨层 0 穿卡/0px² 重叠；画布局部夹紧 `68×42` 平移原点虚框 + 连线、顶栏收起提示、屏幕空间非缩放 SVG 边层与暗夜反缩放边框（实拍宣纸弱线 `3.1223:1`、暗夜 `3.7305–5.6999:1`、高亮 `4.68 / 7.18:1`，双主题全缩放 `≥3:1`）、修正卡单位格式化与读取时刻（如 `伤害增幅 +3% / 读取 18.760s`）、状态/印记全中文化（`刷新 · 4→4层`、`风印记命中`）、动作卡去重与同版安全「定位到轴上」（`0` 新增 Worker、4 层 `Esc` 回焦）。
- **双入口守恒「实扣构成」统计图与全局「星赋 → 星赐」术语统一**：
  - 新增 `src/features/workbench/CnDamageCompositionChart.vue`，在右栏全队概览与完整战报总览双入口展示「直伤 / 超限 / 真伤」与「各元素」堆叠占比图，支持全队/按角色（归并本体+奇波+召唤物）芯片切换（`0` Worker 发包，总实扣严格守恒，如样本 E `124,469` 与样本 D `104,346` 逐项闭口）；
  - 统一 `src/features/`、`src/views/`、`src/domain/`、`src/simulation/` 及产物 JS/CSS/HTML 全部用户可见与无障碍文案为官方术语 **「星赐」**（可见「星赋」清零，同步写入工作区规范记忆 `azpr-star-gift-naming`）。
- **密集 `♦` 候选浮层、连续点击防堆叠与前端交互收口**：
  - `TimelineGridPreview.vue` 新增密集 `♦` 重叠区候选选择器（统一右栏 `#4–#7` 动作段号与 `快照 #N` 降级，宣纸/暗夜「最近」徽标实测 `5.11:1 / 8.04:1`）、极窄 `A4/A5` 防裁字与清理指定原生 `[title]`/`<select>`；`Workbench.vue` 与 `CnCombatReportDialog.vue` 修复「← 返回全队概览」同步清空选中态、吸顶顶栏 0px 裁切及暗夜外层/检查器滚动条；
  - `cnPlanningTimeline.js` 修复 6 弦 + 迅狼两条未结算整段普攻 0ms 静态落轴（`0` Worker 发包）以及关闭自动重算连续点击 7 类动作时的 20ms 堆叠（`E / 单次普攻 / 普通重击 / R` 现按有证衔接或正占轴间隔落至 `4060 / 6360 / 9980 / 11120ms`，`11/11` 块中心实点精确回选）。
- **单 Boss `34930`（炎鬃霸主）与 `34940` 观测态三项复算修复**：
  - 通过 `work/cn-open-beta-3217420/abyss-replay/extract-rules.py` 从冻结 3217420 表增补 14 个观测属性定义与 26 条等级覆盖（`cn3217420ObservedElements.json`、`cnObservedBattleProperties.js`）；
  - 修复 `cnObservedAbyssDamage.js` 换血条乱序回执提前覆盖旧管余额（恢复 `L93975` 旧管 `32,127` 与截断 `5,453`，缺证继续保持 `pending`）与 `cnRecoveredBattleEvents.js` 同钟同刻零跨度停表闭合；
  - 盲测达成 **`34930` 486/486 正扣血全精确**（实录=复算 `1,075,594`，协议扣停表 `10,881 ms`）、**`34940` 1,256/1,256 正扣血全精确**（实录=复算 `2,020,178`），原四场深渊 **5,761** 逐击与冻结基线逐字节一致。
- **全线验证通过**：
  - `排轴器-Reviewer-2` 三路复审（`#6590c1ac` 投影、`#b96ea54d` `34930/34940`、`#f5fcef44` 前端账本与来源图）全 **`ready`**；
  - `排轴器-Tester` 全量联合（`#7adadcd2` 15 套 387/387、`#10543cfe` 10 套 216/216 + 旧版 `1/1` + 5,761 逐击 `35,145,892 B / 153AC85A…98F7` 逐字节一致 + `34930/34940` 全对、`#508883c2` 终审 4 处修补 5 套 64/64、三道静态门禁归零、保护面零变动、暗夜 CSS 根污染 `0` 条、懒加载 chunk 验证、产物 JS/CSS/HTML 零「星赋」、公测构建 `dist-cn-development` 入口 `index-saOiVi4a.js` 并热切 `5186` 13/13 字节一致、冒烟 `0` 报错）全 **`ready`**；
  - `排轴器-Inspector` R1–R5（`#56299ba8`、`#e9fe960d` `ready`）与 `排轴器-Designer-Astra` R4–R5 终审（`#d87c7697`、`#7bfaa25d` **`ready`**）双屏双主题像素级全数签核放行。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-16：全 23 角色衔接/形态/核心 Buff 整改 · T0 批次（夏儿复合重击与勇毅、去 `formIndex===1` 误标、卡塔露共享盾与早切收敛）

- **T0-A 核心止血（卡塔露共享护盾崩溃与三角色蓄力早切收敛）**：
  - 修复 `src/simulation/mechanics/cnNativeLayerState.js:3236` 未声明变量 `sharedShieldOrdinal` 导致的 `ReferenceError`，改用编译作用域内单调 `shieldOrdinal`：卡塔露（`108005`）`R → 切人 → 切回` 及三人连切正确移除旧前台盾、向新前台重授剩余量（`356`）并保留原到期时刻（`27140ms`）与 `native-source-player-shield-transfer` 回执；
  - 修复 `src/simulation/compiler/expandCnTeamInputs.js` 中米蒂（`108003`）与诺诺（`199003`）`20/40ms` 早切不收敛问题（松手候选观察与 Linear 共用完整观察窗再按真实切人边界裁剪，取消未松手蓄力并保留米蒂退场星携与晚切不变）；卡塔露默认 `H` `20ms` 自动松手撞切人明确报告同帧顺序待证（显式按住 `400ms` 于 `20ms` 切或默认 `40ms` 切均正常，未放宽 `compileCnActionProgramInputs.js` 重叠防线）。
- **T0-B 夏儿复合重击目录契约、声明式核心 Buff 注册表与 0ms 静态普攻**：
  - 扩展 `scripts/generate-cn-handoff-catalog.mjs` 并局部刷新 `src/data/cn3217420HandoffCatalog.json` 夏儿（`109002`）子集（9 → 51 条，其余 22 角色 189 条逐字节未动，`--character 109002 --jobs 1 --check` 退出 0）：以用户输入起点为统一参考系建立复合动作组键，覆盖裸 `H`（`10/0→41/0`，`+2040/3520ms`）、短放 `120ms`（`+600/2080ms`）、0 弦 `E/R/A6→41/1`（`+3400/5840ms`）与 1–6 弦 `E/R/A6→41/2`（`+4420/6120ms`）；裸 `H→E/R` `+1560ms` 同帧未定序保持诚实 `candidate` 且 `snapEligible: false`；
  - 新增声明式核心 Buff 注册表 `src/domain/cnCoreBuffRegistry.js`，在 `cnTimelineOverlayProjection.js` 中首批开放夏儿 **「勇毅 `109002157`」**（`core-stance`，四段区间保留投枪提前消费）与独立增伤窗 **`109002438`**（`core-buff`，「投枪伤害提高」），继续隐藏 `379/383/384/393/415`；
  - 消除 `cnPlanningTimeline.js` 中 `formIndex === 1 → 强化` 全局硬编码误标（夏儿 `02/1` 为普通 A3、芃芃 `04/1` 与法兰塔 `05/1` 为基础连段，小玉展示零回归）；修复 `sequenceBySkill` 冲突与单次 `A5→A6` 静/动态续接，夏儿空轴 6 段 `A1..A6`（`0/380/740/1540/2460/3620ms`）与 `E→H` 后单次/整段 `A5→A6`（`5200/6360ms` 或 `6220/7380ms`）均 0ms 静态落轴（30s 三人满配投影 P95 `0.081ms`）。
- **T0-C 前端独立双行核心 Buff 轨显、诚实未核验提示与施加者溯源修复**：
  - 新增 `src/features/workbench/cnCoreBuffPresentation.js` 并更新 `CnTimelineBuffBand.vue`、`CnSelectionDamageDetail.vue`、`TimelineGridPreview.vue` 与 `Workbench.vue`：默认 Buff 轨双行独立呈现 **`态 勇毅`**（宣纸 `7.29:1` / 暗夜 `8.91:1`，准确区分 `满蓄力投枪消耗` vs `E→R` `重挂刷新`）与 **`核 投枪伤害提高`**（`14.35:1` / `14.44:1`），详情主区零原始元素 ID 泄漏且移除功能性矛盾提示；未核验派生/同帧候选诚实标注 **`自然结束 · 保伤待核`** 且绝不吸附未证 `20ms`；
  - 修复轨面悬浮与右栏详情中奇波减益施加者署名（如「一键载入并计算」`木元素抗性下降1` 准确署名 **`柯瑞夏`** 而非受益角色名）。
- **全线验证通过**：
  - `排轴器-Reviewer-2` 三路独立复审（T0-A `#c4d50e16`、T0-B `#039ea411`、T0-C `#0e6abcd9`）全 **`ready`**；
  - `排轴器-Tester`（`#bea3ca84` `ready`）：22 套联合 Vitest **468/468** + 旧版 `2451868` 回归 **1/1**；夏儿局部目录 `--check` 退出 0 且其余 22 角色 189 行逐字节未动；双静态门禁 `0/0` & `7/7`；四场深渊 **5,761** 逐击实跑与冻结基线 **逐字节一致**（`35,145,892 B / 153AC85A…98F7`）；公测构建 `dist-cn-development`（入口 `index-CzjFWsqP.js`，暗夜 CSS 污染 0 条、产物可见「星赋」0 处）并热切 `5186`（13/13 字节一致、冒烟 0 报错）；
  - `排轴器-Inspector`（`#da7fb584` `ready`，0 阻断、0 Nit）：`1440×900` 宣纸 + `1920×1080` 暗夜真实 Edge 12 张实拍 PNG（SHA-256 零偏差）全过。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-16（续）：全 23 角色衔接/形态/核心 Buff 整改 · T1 批次（通用道具/召唤稳定身份、独立 `✦ 保效果`、14 角色全 5 向目录、8+1 核心 Buff、多档蓄力切换、自动满蓄按键线与 DAG 清占位）

- **T1-A 证据底座与 6 角色全 5 向刷新（寒悠悠 / 兰香子 / 璐璐卡 / 红宝石 / 枫糖 / 忒拉拉）**：
  - 泛化 `src/simulation/compiler/cnSharedBulletRuntime.js` 与 `src/simulation/projection/cnActionCompletions.js` 的道具/召唤层级稳定命中身份（`parent spawn → item/summon → cast → sub-emitter → target → leaf & consume`），全目录 **27 条 `damage-evidence-unbound` 全部清零**（寒悠悠 `480/580/820/880ms`、兰香子 `1020/4640ms`、璐璐卡 `520/3940ms` 均保留离手尾段截尾，重复或冲突来源仍保持 `unbound`）；
  - 新增独立 `preservedEffects` / `effectSafe` 保效果证据契约（与 `verifiedSafe` 保伤严格分立，0-HP 效果招式绝不误标保伤），落地 10 条保效果衔接（红宝石 `H→R/E 540ms` 保留弹药 `047=1` & `H→A 800ms` 进 `01/1`，枫糖 `E→R 920ms` 保留 `026` & `E→A 1020ms`；0 SP 反例诚实撤回吸附）；
  - `cnHandoffGuides.js` 支持按已证冷却/SP/技能槽边界跳过必然不合法探针，忒拉拉 `E/R→H` 切换原生 Lv.100 面板复现 `10/1` 与治疗（截尾 `+3420ms`）。
- **T1-B1 核心 Buff 扩充、DAG 清占位、自动满蓄按键线与多档蓄力预设模块**：
  - `src/domain/cnCoreBuffRegistry.js` 与 `src/simulation/projection/cnTimelineOverlayProjection.js` 按 3217420 完整报告实证新增 8+1 优先核心 Buff：佩佩「阴阳聚气 `038`」、兰香子「木棺强化 `086`（`1/3` 层）」、莉莉「意志 `421`（实证双人切人继承保留原到期）」、红宝石「弹药 `047`（`1/12` 层）」+「强化资格 `283`（隐藏伴随 `087`）」、西芙莉雅「风语 `006`（只读 `1–10` 层）」、忒拉拉「炽腾 `191`」、米蒂「蓄电 `118/170`（同源同窗去重）」、末音「璀璨 `270`」、枫糖「喵喵连击 `300`」；
  - `src/simulation/projection/cnHitProvenanceProjection.js` 清洗全 11 角色 `10` 号重击 `Skill*` 及 `被动` 开发占位名，夏儿 `41/0` 显示 **`重击突刺`**、`41/1,2` 显示 **`勇毅投枪`**（彻底消除 DAG 与账本中的 `重击 未蓄力` 与 `Skill2 - 重击`，保持原 A–F 逐击守恒零回归）；
  - `src/simulation/projection/projectTimelineOperationInputs.js` 支持基于真实 3217420 释放证据（`effectiveHoldDurationMs` / `compoundHandoff.tailStartDeltaMs`）的自动满蓄按住区间投影（区分 `declared / auto-full-charge / trigger`，无证保持 `endMs: null`）；
  - 新增纯只读模块 `src/domain/cnChargeTierPresets.js`（`listCnChargeTierPresets`），逐条经真实核心验证 4 角色 13 条原生蓄力预设（夏儿 `120ms`、米蒂 `120/600/1200ms`、诺诺 `120/1200/2000ms`、璐璐卡 `120/2000ms`，卡塔露无多档分支诚实返回 `[]`）。
- **T1-B2 夏儿全 5 向后继补全与第一批 7 角色派生/蓄力目录刷新**：
  - 刷新夏儿（`109002`）及芃芃 / 佩佩 / 西芙莉雅 / 米蒂 / 卡塔露 / 姬瑟贝露 / 诺诺共 8 角色 143 条全 5 向目录（累计 T1 共刷新 14 角色至 293 条，其余 9 角色 94 条逐字节未动，全目录 **`compound-successor-unmeasured` `154 → 0`**）：夏儿长轴 `E → 投枪 → A5 → A6 → 投枪 → R` 精准截尾 **`2.82s`（0 弦）/ `3.86s`（1–6 弦）** 并吸附 **`◆ 10.26s / 12.32s`**（`H / E / 切人` 全 5 向及 105 个边界点均通过，含已结算轴拖动既有 `R/E`）；米蒂/诺诺按蓄力时长精准分键，卡塔露持盾不误裁；`cnPlanningTimeline.js` 透出有证 `effectiveHoldDurationMs`（30s 三人满配投影 P95 `0.11ms`）。
- **T1-C 前端五类标尺、多档蓄力快捷芯片、满蓄按键线与核心 Buff 轨显**：
  - `TimelineGridPreview.vue`、`CnLibraryDragGhost.vue`、`CnSelectionDamageDetail.vue` 与 `cnCoreBuffPresentation.js` 区分五类衔接状态，新增钴蓝四角星 **`✦ 保效果最佳衔接`** 标尺/磁吸与详情卡（20ms 未证与 0 SP 绝不吸附）；
  - `Workbench.vue` 与 `CnSelectionDamageDetail.vue` 双向同步多档蓄力快捷芯片 + 自定义 `蓄力 (ms)`（修复切档后旧 `full` 覆盖，支持 Undo/Redo、关闭自动重算 0ms 切静态宽且 0 Worker、1440×900 零溢出）；`TimelineOperationAxis.vue` 渲染自动满蓄 `1.56s ↔ 0.12s` 长按条；`CnTimelineBuffBand.vue` 将全部 8+1 核心 Buff 优先排入前两行（对比度 `≥14:1`、莉莉切人继承准确署名 `莉莉` + 接收目标与继承徽标、零原始 ID 泄漏）。
- **全线验证通过**：
  - `排轴器-Reviewer-2` 四路独立复审（T1-A `#1485958c`、T1-B1 `#7e351cd3`、T1-B2 `#9dcf2cad`、T1-C 集成 `#0051ef06` **`ready`**）全部过审；
  - `排轴器-Tester`（`#cfea097f` `ready`）：41 套联合 Vitest **748/748** + 旧版 `2451868` 回归 **1/1**；14 角色目录语义比对通过且两项原因计数均清零；双静态门禁 `0/0`（`cnChargeTierPresets.js` 生产可达）& `7/7`；四场深渊 **5,761** 逐击实跑与冻结基线 **逐字节一致**（`35,145,892 B / 153AC85A…98F7`）；公测构建 `dist-cn-development`（入口 `index-DjgbXs9F.js`，暗夜 CSS 根污染 `0` 条、产物可见「星赋」`0` 处）并热切 `5186`（13/13 字节一致、冒烟 `0` 报错）；
  - `排轴器-Inspector`（`#dc18e851` `ready`，0 阻断、0 Nit）：`1440×900` 宣纸 + `1920×1080` 暗夜真实 Edge 14 张实拍 PNG（SHA-256 零偏差）全过。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-16（续二）：全 23 角色整改 · T2 收官批次 + 账本逐乘区/真实技能倍率 + 纯两动作衔接（去耦 CD/SP）

- **T2 收官（最后 7 角色目录、23/23 空轴 + 69/69 H/E/R 静态普攻、3 角色只读专属资源与派生清占位）**：
  - 刷新米砂 / 阿比 / 末音 / 法兰塔 / 艾妮丝 / 双星临者最后 7 角色全 5 向目录，并落地全 **23/23 空轴 + 69/69 `H/E/R` 0ms 静态整段普攻**（`Workbench.vue` 点击与动作库拖动预览共用 0ms/0 Worker 静态计划、单步撤销，修芃芃开场 P1 守卫）；
  - 接入红宝石弹药（`047`，`0–12`）、西芙莉雅风语（`006`，`0–10` 保序 `16.46s` `9→10→0`）、法兰塔 1+ 弦追击（`553`，`0–6` 且 0 弦隐藏）只读胶囊与曲线（`editableInitial: false`，涂山小玉可编辑零回归）；
  - 艾妮丝 R 合并「持续治疗与回能」（隐藏 `126` 与队友镜像）、双星临者同队分段「辉映」与 DAG 唯一回指定位、姬瑟贝露 `255/306` 诚实隐藏、最后 7 角色 13 形态清占位，并顺修 12-12 陈旧 `title` 单测 `cnLaneHeaderAndEnemyCard.test.js`。
- **伤害详情账本逐乘区 `×1.xxx`、真实 `技能倍率` 与夏儿 `109002438` 语义清晰化**：
  - `src/simulation/mechanics/cnCombatCalculations.js` 在每个乘法步骤记录真实 float32 `factor`（保底裁剪不伪造 `×`），`cnCombatTimelineAdapter.js` 沿原生后缀公式 AST 符号提取全 23 角色 11 类伤害公式真实倍率（百分比/整数万分比，固定值/非线性诚实标 `not-applicable`，零 `base/atk` 反推），经 `cnHeadlessResultReport.js` 与 `cnHitProvenanceProjection.js` 透出；
  - `CnHitDamageLedger.vue` 双主题区分生效强调倍率（如 `×1.004`）与中性 `×1.000`（宣纸 `5.88/5.63:1`、暗夜 `9.85/6.11:1`，暗夜根泄漏 `0`）；`cnCoreBuffRegistry.js` 将夏儿 `109002438` 更名「投枪引爆提高」并标明 8 秒内消费 2 枚水/光印记引爆 hit3 生效。
- **纯两动作衔接架构简化（去耦 CD/SP）与全 23 角色 313 形态目录刷新**：
  - 确立「最早衔接点与最佳衔接点只表达两动作衔接关系、不耦合 CD/SP 释放条件」原则：`cnStaticHandoffCatalog.js`、`cnPlanningTimeline.js`、`CnSelectionDamageDetail.vue` 移除 CD/SP 对磁吸与详情的偏移/隐藏；`cnHandoffGuides.js` + 新增 `cnHandoffProbe.js` 同步作用域仅对探测合成后继 ID 放行 CD/SP/切人冷却/奇波 Q 门槛（正式战斗模拟零变动），补齐切人前驱原生命中/自然停点候选（小玉强化二普 `7020→7980ms`）；
  - 刷新全 23 角色 313 形态 `src/data/cn3217420HandoffCatalog.json`（1,444 条 `verified`，`safeDeltaMs > naturalStopDeltaMs` / `handoff-insufficient-sp` / `compound-successor-unmeasured` / `damage-evidence-unbound` 四项缺陷全清零），夏儿 0/6 弦第 1–3 次投枪 `→ E/R` 稳定给出纯两动作 `◆` 磁吸点（0 弦 `15.90s` / 6 弦 `18.98s`，0 SP 下夏儿 `4.62s` 与红宝石 `✦ 0.54s` 均 0 Worker 精准吸附）。
- **全线验证通过**：
  - `排轴器-Reviewer-2` T2 三路（`#0322b3b6` / `#9367254c` / `#a665ca01`）与补丁联合复审（`#2700d27d`）全部 **`ready`**；
  - `排轴器-Tester`（`#c639b693` `ready`）：49 套联合 Vitest **856/856** + 旧版 `2451868` 回归 **1/1**；双静态门禁 `0/0` & `7/7`；目录四项缺陷 `0`；四场深渊 **5,761** 逐击既有字段严格守恒零伤害漂移（仅新增 `factors[].factor` ×27,115 只读字段）；公测构建 `dist-cn-development`（入口 `index-BTlqFEQO.js`，暗夜 CSS 根泄漏 `0`、源码四域「星赋」`0`）并热切 `5186`（13/13 字节一致、冒烟 `0` 报错）；
  - `排轴器-Inspector` T2（`#d2a95b01` 12 PNG）与收口补丁（`#dee962a1` 9 PNG）双屏双主题真实 Edge 实拍全 **`ready`**（0 阻断、0 Nit、SHA-256 零偏差）。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-17：Endaxis 级实时拖动与容错部分结算 · P0（`edit-partial-v1` 不清空状态机与冲突原地诊断）

- **后端容错部分结算引擎与只读 `cn-edit-overlay` 投影**：
  - 新增 `src/domain/cnActionRejection.js` 与 `src/simulation/projection/cnEditOverlayProjection.js`，在 `cnPlanningWorkerRuntime.js` 显式接入 `policy: 'edit-partial-v1'`（默认 `'strict'`、深渊实录、正式导出与 5,761 逐击完全隔离）；
  - 覆盖 CD 未好、SP 不足、切人冷却、非前台、许可窗、同刻、同帧待证、奇波 Q/F 与草稿预检 7+1 类违例，保留精确剩余 CD / 差额 SP / 下次许可元数据，自动剔除违例根动作并以严格核心收敛剩余合法子集（全拒绝仍经 `cnBossRelease.js` 编辑专用 `allowIdle` 路径输出真实基线曲线；真核心异常绝不降格）。
- **前端不清空与冲突动作原地标红诊断闭环**：
  - `cnHeadlessWorkerClient.js` 按 `policy` 隔离缓存且部分回执绝不污染 strict 缓存；`cnWorkbenchStateHelpers.js` 与 `Workbench.vue` 在撞 CD / 0 SP 等部分结算态下继续渲染全部合法动作的 Buff、印记、CD 条、停表幕布、SP 与敌方韧性曲线，并严格锁定完整战报/DAG/正式 PNG，待违例修复后自动清除红标并恢复严格战报；
  - `TimelineGridPreview.vue` 原地呈现朱红/琥珀框与 `!`/`?` 角标（窄块 `1.25×` 右避让 `padding: 0 17px 0 3px`，实测净距 `14.50px` 零交叠）；`CnResultStrip.vue` 呈现可点击「部分结算 · N 项待修正」定位徽标；`CnSelectionDamageDetail.vue` 与 `CnRightAnalysisPanel.vue` 展示纯中文结构化诊断卡（隐藏未生效空归因块且零 `damageAttribution` 源码词、0 SP 精度去重、未生效时间头显 `起点 ... · 未生效`、手动/自动重算脚注准确分流）。
- **全线验证通过**：
  - `排轴器-Reviewer-2`（`#7ea28771` 联合复审闭环 5 处边界）+ Leader（R2 3 项 Nit 全量 diff 复核）；
  - `排轴器-Tester`（`#2c0567dc` 60 套 **993/993** + `#23927439` R2 5 套 **198/198** + 旧版 `1/1` + 双静态门禁 `460/456/4/0/0` & `7/7` + 四场深渊 **5,761** 逐击 `Buffer.equals=true` + 公测构建 `index-Wbkdn6hF.js` 暗夜 CSS 根泄漏 `0` + `5186` 冒烟 `0` 报错）全部 **`ready`**；
  - `排轴器-Inspector` R1（`#e34283de` 8 PNG）+ R2（`#92c5b095` 7 PNG）双屏双主题真实 Edge 实拍 **`ready`**（0 阻断、0 Nit、SHA-256 零偏差）。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-17（续）：Endaxis 级实时拖动与容错部分结算 · P1（同核大提速与 `≤256 KiB` 轻量编辑通道）

- **P1-A 编译期去重与切人检查点缓存修复**：
  - 修复 `src/simulation/compiler/expandCnTeamInputs.js` 批量推进漏记中间输入导致切人检查点永不命中的 Bug（读写共用同一完整有序输入键，防撞反例全过）；
  - 新增 `src/simulation/compiler/cnCompileCheckpoints.js`，配合 `compileCnProject.js`、`expandCnPostCounterInputs.js` 与 `expandCnBridgeSuccessors.js` 复用单人末输入前/队伍末批次编译前缀与不可变静态定义：30s 夏儿单人前缀预演 `13→2` 次、静态编译 `14→2` 次；三人满配前缀预演 `39→3` 次、静态编译 `16→0` 次。
- **P1-B 跳过交互全树 FNV 指纹与无损极速回执 `resultMode: 'edit-fast'`**：
  - `canonicalHeadlessCombatCore.js` 新增显式 opt-in `skipCanonicalHashes`（编辑期省去 `443 / 2,710ms` FNV-1a 全树哈希；默认 `strict`、正式战报弹窗 `Workbench.vue` 与深渊实录保留完整五项原指纹）；
  - `cnHeadlessResultReport.js`、`cnEditOverlayProjection.js`、`cnPlanningWorkerRuntime.js`、`cnHeadlessWorker.js` 与 `cnHeadlessWorkerClient.js` 新增无损轻线包 `resultMode: 'edit-fast'`（A `8.15 MiB → 91 KiB` / B `12.04 MiB → 217 KiB`，Edge 克隆 `32.8→0.6ms` / `48.9→1.3ms`，真实 Edge 端到端热态加速 **A `1,222.9→216.8ms`（~5.6×）/ B `14,324.1→1,170.6ms`（~12.2×）**，六轨与 `full` 逐字段一致且缓存按模式/策略/指纹开关严格隔离）。
- **全线验证通过**：
  - `排轴器-Reviewer-2`（`#78499de1` `ready_with_nits`）：首轮 `#459f7d22` 闭环正式战报弹窗指纹隔离，A/B 整份 strict JSON 与 `29cb9984` `Buffer.equals = true`；
  - `排轴器-Tester`（`#200cecef` `ready`）：89 套联合 Vitest **1,188/1,188** + 旧版 `1/1`；双静态门禁 `461/457/4/0/0` & `7/7`；四场深渊 **5,761** 笔逐击 `Buffer.equals = true`（`5DC00852…F49A`）；公测构建 `index-B32lt-7P.js`（暗夜 CSS 根泄漏 `0`、源码四域「星赋」`0`）并热切 `5186`（13/13 字节一致、冒烟 `0` 报错）。角色第二被动（P2）继续保持 `uniformly-unwired`。

## 2026-12-17（续二）：Endaxis 级实时拖动与容错部分结算 · P2（拖动 60fps 六轨实时联动与松手 `edit-fast` 校准）

- **P2-A 纯同步六轨切片投影引擎**：
  - 新增 `src/domain/cnDragLiveProjection.js` 与 `src/__tests__/domain/cnDragLiveProjection.test.js`（零 Worker、零 DOM，不可变预索引 `buildCnDragLiveIndex` + 逐帧切片投影 `projectCnDragLiveFrame`），兼容 `full` / `edit-fast` / `edit-overlay` 与冷启动；
  - 实时驱动停表并集、Buff/形态、敌方印记/Debuff、技能 CD 池（含多充能与实时撞 CD / 切人 CD / 同刻冲突诊断，拖走减 CD 触发器诚实重核待证而不误信旧减 CD）、角色 SP/专属与敌方韧性曲线，实测真实 3217420 场景 A/B 500 帧纯投影 P95 `0.7867 / 1.2585 ms`。
- **P2-B 前端 60fps rAF 实时联动与松手 `edit-fast` 极速校准**：
  - `Workbench.vue`、`cnHeadlessWorkerClient.js`、`cnWorkbenchStateHelpers.js`、`TimelineGridPreview.vue`、`CnTimelineBuffBand.vue`、`CnTimelineCooldownRail.vue`、`CnTimelineMarksTrack.vue`、`CnSyncResourceCurves.vue`、`CnResultStrip.vue`、`CnRightAnalysisPanel.vue`、`CnDamageDonutPanel.vue` 与 `CnSelectionDamageDetail.vue` 解除拖动期冻结，接通 `rAF` 每帧零 Worker 实时联动六轨与实时撞 CD 标红（纯两动作 `◆`/`✦` 磁吸继续解耦不被隐藏）；
  - 区分 `dirtyStartMs` 之前已核实线与之后预估虚线态；`edit-fast` 路由至 `settlement` 热通道共享编译检查点，拖动松手后自动重算走 `edit-fast` + `edit-partial-v1`（关自动重算全程 0 Worker），点击 `♦` 命中账本、完整战报、来源图与首次导出 PNG 均按需懒升级带规范指纹（`fnv1a64-utf8-v1` `input`/`data`）的严格 `full`，撤销/连拖以 `gestureEpoch` / `revision` 丢弃迟到回执。
- **全线验证通过**：
  - `排轴器-Reviewer-2`（`#1cca8e1e` `ready`）：两路首轮反例一轮闭环（6 弦夏儿减 CD 重核 + PNG 首次严格懒升级），真实 Edge 10 动作拖动 279 帧间隔 **P95 `16.8 ms`**（0 帧 `>25ms`、0 新增 Worker）、停表实时更新 101 次，8 套 Vitest **233/233**，10 份 SFC 暗夜根泄漏 `0`；
  - `排轴器-Tester`（`#c800ceb4` `ready`）：93 套联合 Vitest **1,224/1,224** + 旧版 `1/1`；双静态门禁 `462/458/4/0/0` & `7/7`；`src/simulation/*` 与 `src/data/*` 零改动且四场深渊 **5,761** 笔逐击 `Buffer.equals = true`（`5DC00852…F49A`）；公测构建 `index-e3GDuNxx.js`（23 份 CSS 暗夜根泄漏 `0`）并热切 `5186`（13/13 字节一致、无头 Edge 冒烟 `0` 报错）。因团队 Gemini 周用量线 85% 暂停 `Inspector`，经用户拍板直接收口推送。角色第二被动（P2）继续保持 `uniformly-unwired`。
