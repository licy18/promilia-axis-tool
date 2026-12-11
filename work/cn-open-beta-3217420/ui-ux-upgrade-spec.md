# 星原档案室 · 排轴工作台 UI / 交互易用性升级落地设计规范（定稿）

- 适用：`promilia-axis-tool` 公测 `3217420` 精简工作台（`cn-compact-workbench`），桌面 `1440×900` 与移动端 `390×844`，支持 **Light（默认，暖宣纸墨色）** 与 **Dark（暗夜典籍）** 双主题一键切换。
- 原型：Belay 原型 `axis-workbench-ux-upgrade`，**修订 13**（React 仅作演示，不得拷入仓库；落地以本文与现有 Vue 3 + Element Plus 2.13 + ECharts 5 为准）。
- 原创与协议声明：全部视觉、交互与文案 100% 原创并兼容 MIT License；整体视觉语言严格对齐「星原档案室（`https://promilia.wiki`）」现行 CSS 令牌；仅概念性借鉴了“出伤 / 贡献双视图”与“轨道分层 / 状态条”的信息层次，未复用任何第三方代码、CSS 或素材。
- 计算权威边界：所有数值计算、期望暴击、rDPS 贡献归因与曲线采样均只在无头核心 / projection 层产出（AGENTS「禁止 UI 计算」）；Vue 组件只消费 report 字段与切换展示口径。

## 0. 原型状态直达

原型通过 URL 参数直接进入各状态与主题，验收可逐项核对：

| 状态 | 路径 |
|---|---|
| 桌面工作台（Light 默认：加高三层轨道 + 印记带 + 同步曲线 + 右侧环状图） | `/` |
| 桌面工作台（Dark 暗夜典籍） | `/?theme=dark` |
| 图层开关浮层 + 点击风印记联动右侧 rDPS + CD 未就绪告警态 | `/?layers=open&focus=mark:wind:2&cdconflict=1` |
| 紧凑轨道密度 + 点击 Buff 条联动右侧 rDPS 详情 | `/?density=compact&focus=buff:b-xy-set` |
| 桌面工作台（未选中动作 -> 右侧下半展示 Top 技能排行） | `/?sel=none` |
| 按需打开的四页签配装抽屉（角色 / 灵子 / 装备 / 奇波） | `/?card=role&hero=101010`、`/?card=gear&hero=101010` |
| 完整三层战报（rDPS 含独立奇波行与印记归施加者 + 韧性/能量曲线） | `/?report=1&lens=attribution`、`/?report=1&lens=attribution&theme=dark` |
| 完整三层战报（aDPS 出伤口径） | `/?report=1&lens=source` |
| 固定随机种子口径 | `/?crit=seed` |
| 空方案首次进入 + 预设/收藏库 | `/?scenario=empty`、`/?presets=quick`、`/?presets=fav` |
| 实战轴（还轴方案） | `/?scenario=recovered` |
| 实验室（国服日志复算） | `/?lab=1` |
| 移动端 `390×844` 三 Tab | `/?tab=team`、`/?tab=axis`、`/?tab=report&lens=attribution` |

## 1. 定稿设计决策（含 3 项已拍板口径）

1. **视觉风格对齐星原档案室（`promilia.wiki`）**：暖宣纸墨色浅色主视觉（`[data-theme=light]`，默认）+ 暗夜典籍深色模式（`[data-theme=dark]`，顶栏一键切换），克制的 `0 / 3px / 6px` 直角/微圆角、`1px` 细墨线 `--line`、朱红 `--mark` 激活下划线与重点标记、`57px` `archive-shell` 顶栏、衬线标题 `--f-display` + 无衬线正文 `--f-sans` + 等宽数字 `--f-mono`（**0 外部字体请求**）。
2. **右侧栏由「常驻配装」重构为「常驻实时伤害分析栏（360–400px）」**：
   - 角色配装改为**按需抽屉/弹层**：点击方案栏「队伍与配装」3 组角色+奇波胶囊或时间轴轨头「配装」，滑出四页签配装抽屉（`角色 / 灵子 / 装备 / 奇波`），改完即关，不占常驻主屏宽度。
   - 右侧常驻栏上半区放 **实时伤害贡献环状图（Donut Chart）+ aDPS/rDPS 切换 + 可展开贡献图例**；下半区放 **选中动作 / 选中命中伤害明细卡**（未选中时显示本轴 Top 技能排行与关键状态提示）；顶角提供「展开完整战报」入口。
3. **时间轴下方新增同步对齐的「敌方韧性条」与「己方能量条」变化曲线**：与时间轴刻度（秒/帧）及横向滚动 `scrollLeft` 1:1 双向同步、默认展开并支持一键折叠、与时间轴游标联动（点击曲线或时尺即可定位时刻并读取实时韧性与三人 SP），并在战报与 390 复盘 Tab 同步展示。
4. **锁定 3 项已拍板的计算与归属口径（清零开放问题）**：
   - **公共元素印记归属（rDPS）**：**直接归给印记施加者角色**，不再单列「公共印记」总行；在施加者角色的贡献明细中标注来源 Chip「元素印记」及「XX 印记 → 给队友 Y 贡献了 Z 伤害」。
   - **新建方案默认暴击口径**：默认设为 **「暴击期望」**（`ordinaryCritical = 2`）；已有旧项目保留原值；实战轴与实验室继续锁定实录暴击态。
   - **奇波被动归属（rDPS）**：**所有奇波被动与奇波自身出伤统一独立归列为「奇波」行**（如 `丝绒`、`黄羽阿尔比`、`蓝角刺`，无论增益作用于主人还是队友，均归给该奇波实体；展开明细可见奇波自身出伤与分别给主人/队友的被动贡献），保证 `Σ角色 + Σ奇波 + 深渊环境 === 全队总伤` 100% 严格守恒。
5. **60fps / 20ms 排轴精度不变**：保持按真实时长定宽、无最小显示宽度、20ms 吸附、帧刻度与三类动作块分层（用户实线、奇波投影虚线、未命名技能斜纹）。
6. **加高三层轨道 + 原创 Buff / CD 条 + 专用「印记与敌方状态」轨**：吃满 `1440×900` 时间轴画布高度（6 条加高轨道 + 印记带总高 `500px`，一屏完整呈现且无大片空底、无纵向裁切）；每条轨道内自上而下固定三层（上层 Buff 条、中层动作块+命中菱形、下层 CD 冷却条）互不遮挡；底部新增与时间轴 100% 同步的「印记与敌方状态」专用轨展示公共元素印记阶梯叠层/消耗与敌方减益，支持点击联动右侧 rDPS 提供者高亮；工具栏提供 `命中点 / Buff 条 / CD 条 / 印记带` 四层独立开关与 `标准 · 舒展 / 紧凑` 轨道密度切换。

## 2. 星原档案室设计令牌（Light / Dark 双主题）

新建 `src/styles/cn-workbench-tokens.scss`，在 `.cn-compact-workbench[data-theme="light"]`（默认）与 `[data-theme="dark"]` 上声明 CSS 变量，并桥接 Element Plus 变量（`--el-color-primary: var(--accent)`、`--el-bg-color: var(--surface)`、`--el-border-color: var(--line)` 等）。用户主题偏好持久化至 `localStorage['cn-workbench-theme']`（默认 `'light'`，允许随顶栏按钮即时切换）。

### 2.1 核心双主题色板与 WCAG AA 实测对比度

| 令牌 | Light (`[data-theme=light]`) | Dark (`[data-theme=dark]`) | 用途 | 实测对比度（Light / Dark，on `--surface`） |
|---|---|---|---|---|
| `--bg` | `#f6f1e8` | `#171614` | 页面底（宣纸 / 暗夜） | — |
| `--surface` | `#fffcf6` | `#1f1d1a` | 主面板、卡片、浮层 | — |
| `--panel` | `#ece5d9` | `#2a2723` | 抬升底、表头、分段底 | — |
| `--ink` | `#2a2825` | `#f3ede3` | 主标题、正文强调、数值 | **14.35:1** / **14.44:1** |
| `--body` | `#4a4640` | `#d8d0c3` | 正文、次级标签 | **9.15:1** / **10.99:1** |
| `--muted` | `#6b655c` | `#a39b8e` | 辅助说明、时间戳 | **5.63:1** / **6.11:1**（on `--panel`: 4.61 / 5.40） |
| `--line` / `--line-strong` | `#2a282529` / `#2a282542` | `#f3ede326` / `#f3ede340` | 1px 细墨线分隔 | 装饰分隔线 |
| `--line-field` | `#8b857c` | `#7d776d` | 输入框 / 选择器描边 | **3.57:1** / **3.79:1**（控件边界 ≥3:1） |
| `--wash` | `#2a282512` | `#ede4d30f` | 悬停底、行高亮 | — |
| `--accent` / `--on-accent` | `#2a2825` / `#fbf7f1` | `#f3ede3` / `#1a1917` | 墨色主按钮 | **13.77:1** / **15.09:1** |
| `--sel` / `--on-sel` | `#2a2825` / `#fbf7f1` | `#ede4d3` / `#1a1917` | 选中胶囊 / 分段选中 | **13.77:1** / **15.09:1** |
| `--focus` / `--focus-soft` | `#237d85` / `#e3f1f2` | `#6cc7cf` / `#1a2d2f` | 焦点环、满能参考线、曲线主线 | **4.72:1** / **8.57:1**（软底上 5.57 / 7.33） |
| `--red` / `--mark` | `#c23b3d` | `#ff7b73` | 激活下划线、游标、破韧区、朱红主按钮 | **5.14:1** / **6.67:1**（on `--mark`: 5.27 / 6.97） |
| `--red-deep` / `--mark-deep` | `#962729` | `#ff8a82` | 浅色弱底上的朱红文字、削减值 | **6.73:1** on `#fae7e6` / **6.55:1** on `#3a201f` |
| `--sec01` / `--sec02` | `#2873a9` / `#a75a20` | `#66aadb` / `#df9257` | 分区色 1 / 2（槽 2 / 槽 3 识别色） | **4.98 / 4.97** / **6.68 / 6.72** |
| `--sec03` / `--sec04` | `#5e7723` / `#8f6717` | `#8ab033` / `#d49922` | 分区色 3 / 4（奇波 1 / 奇波 2 与韧性曲线） | **4.95 / 4.98** / **6.68 / 6.71** |
| `--ok` / `--ok-soft` | `#2a722e` / `#e6f2e7` | `#7ed97e` / `#1d2f1f` | 守恒通过、增益、一致 | **5.79:1**（软底 5.14） / **9.70:1**（软底 8.19） |
| `--warn` / `--warn-soft` | `#7c560f` / `#f5ebd6` | `#e6b24c` / `#332a17` | 缺口提示、暴击期望标记 | **5.55:1**（软底） / **7.30:1**（软底） |
| `--slot-a/b/c` | `#166e6d` / `#2873a9` / `#a75a20` | `#74d6d3` / `#66aadb` / `#df9257` | 队伍槽 1/2/3 识别色 | **5.88 / 4.98 / 4.97** / **9.85 / 6.68 / 6.72** |
| `--kibo-1/2/3` | `#5e7723` / `#8f6717` / `#6a3fb5` | `#8ab033` / `#d49922` / `#c49eff` | rDPS 独立奇波行与环状图切片色 | **4.95 / 4.98 / 6.86** / **6.68 / 6.71 / 7.75** |
| `--env` (`--el-wu`) | `#4a5f69` | `#a8bdc7` | 深渊环境切片与标识 | **6.55:1** / **8.62:1** |

10 属性色完整保留（供元素徽标与属性标签消费）：
- Light：`wu #4a5f69`、`fire #b82d30`、`wind #945214`、`earth #994b26`、`wood #2a722e`、`ice #166e6d`、`water #0b669e`、`thunder #484eb8`、`light #7c6008`、`dark #6a3fb5`。
- Dark：`wu #a8bdc7`、`fire #ff8585`、`wind #f2a365`、`earth #eda07e`、`wood #7ed97e`、`ice #74d6d3`、`water #5cc4fa`、`thunder #9ea4ff`、`light #edd06b`、`dark #c49eff`。

### 2.2 字体、圆角与动效

- **字体栈（严格 0 外部字体请求）**：
  - `--f-display: "Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, SimSun, serif`（顶栏标题、对话框/面板/卡片标题、KPI 大字）；
  - `--f-sans: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`（正文、按钮、表格）；
  - `--f-mono: ui-monospace, SFMono-Regular, Consolas, monospace`（时间戳、帧号、技能 ID、公式与乘数）。所有对比数值强制 `font-variant-numeric: tabular-nums`。
- **克制圆角**：`0px`（贴边分隔）、`3px`（按钮、输入框、动作块、Chip、小胶囊）、`4px`（主工作区面板、卡片）、`6px`（弹窗对话框）。
- **激活与焦点**：激活 Tab 一律使用 `2px` 朱红下划线（`--mark`）；键盘焦点环使用 `2px solid var(--focus)`；桌面目标 ≥24px，移动端 ≥40px（底部导航 62px）。
- **动效**：150–180ms ease-out，只作用于 `opacity / transform`，`prefers-reduced-motion` 下关闭。

## 3. 信息架构与响应式布局

```mermaid
flowchart TD
  Top["57px Archive TopNav：星原档案室标题 · 公测 3217420 · 撤销/重做 · 保存 · 预设与收藏 · 战报 · 实验室 · 明暗主题切换 · 项目"] --> Bar["方案与队伍栏：方案 Tab · 3组角色+奇波配装胶囊 · 动作库开关 · 目标 · 切人"]
  Bar --> Strip["48px 计算顶栏：暴击口径(默认期望) · DPS & Δ · 30秒扣血 · 目标剩余 · 收藏 · 查看战报"]
  Strip --> Left["左栏 220px：动作库（可收起）"]
  Strip --> Mid["中栏弹性区：60fps 加高三层多轨时间轴(Buff/动作+命中/CD) + 同步「印记与敌方状态」轨 + 可折叠「敌方韧性 / 己方能量曲线」"]
  Strip --> Right["右栏常驻 384px：实时伤害分析栏（上：aDPS/rDPS环状图+可展开明细；下：选中动作/Buff/印记/CD联动明细或Top技能）"]
  Bar -.点击任一角色胶囊.-> Drawer["按需右滑抽屉 440px：四页签角色配装（角色/灵子/装备/奇波）· 目标 · 切人"]
  Top --> Report["三层完整战报弹窗：KPI → 环状图双口径 + 伤害/韧性/能量曲线 → 命中明细 + 乘区溯源 → 36节机制证据"]
  Top --> Presets["预设与收藏弹窗：快速开始 / 我的收藏(对比) / 历史"]
  Top --> Lab["实验室弹窗：装配对比 / 国服日志（锁定实录暴击）"]
```

- **桌面 ≥1280px**：固定三栏（左 220px 动作库 + 中弹性时间轴与同步曲线 + 右 384px 实时伤害分析栏）；四页签配装、目标、切人以 440px 按需抽屉浮出，改完即关。
- **平板 768–1279px**：动作库默认收起，右侧实时伤害分析栏收窄为 340px 或可折叠抽屉，主屏优先保障时间轴与同步曲线宽度。
- **移动 ≤767px（390×844）**：顶栏 48px（含主题切换 + 纯图标项目按钮 N2）+ 紧凑计算顶栏 50px + 内容区 + 62px 底部导航（`队伍配置 / 时间轴排轴 / 战报复盘` 三 Tab + 右侧竖线隔开的独立「实验室」按钮）。配装、目标、切人、预设库、实验室均以全屏 Sheet 呈现。

## 4. 组件映射总表（Vue 3 + Element Plus + ECharts）

| 区块 | 现有文件 | 改造说明 | 新建组件 / 模块 |
|---|---|---|---|
| 主题与令牌 | `src/styles/`、`Workbench.vue` | 引入星原档案室双主题令牌并桥接 Element Plus；顶栏新增主题切换按钮 | `src/styles/cn-workbench-tokens.scss` |
| 顶栏 & 方案队伍栏 | `Workbench.vue` L59–264、`WorkbenchScenarioBar.vue` | 顶栏升级为 57px `archive-shell`；方案栏新增 3 组「角色+奇波」配装胶囊；「场景与样例」并入预设库；≤767 隐藏项目文字（N2） | `CnTeamLoadoutCapsules.vue` |
| 计算顶栏 | `Workbench.vue`、`CnPlanningCalculationPanel.vue` | 迁出 `cn-ordinary-critical` / `-seed` 到顶栏；新建方案默认暴击期望 | `CnResultStrip.vue`、`CnCritModeControl.vue` |
| 按需配装抽屉 | `Workbench.vue` L531–588、`CnPlanningCalculationPanel.vue`、`CnPlanningLoadoutPanel.vue`、`NativeEquipmentPanel.vue` | 原常驻右侧检查器改为按需 `el-drawer`（440px）；四页签承载所有既有配装字段并保留全部 `data-testid` | `CnPlanningCharacterCard.vue` |
| 右侧常驻分析栏 | `Workbench.vue`（替代原右侧固定检查器位置） | 桌面端常驻 384px：上区环状图 + 双口径图例，下区选中动作/命中明细、Buff/印记/CD 联动详情或 Top 技能 | `CnRightAnalysisPanel.vue`、`CnDamageDonutPanel.vue`、`CnSelectionDamageDetail.vue` |
| 时间轴 + 图层 + 印记带 + 同步曲线 | `TimelineGridPreview.vue` | 加高三层轨道几何（无重叠）、动作块按星原档案室色板分层、未命名技能斜纹（N6）、实战轴状态行移出工具条（N1）；暴露 `scrollLeft` / `pps` / `playheadMs` / `focusItem` 双向联动 | `CnTimelineBuffBand.vue`、`CnTimelineCooldownRail.vue`、`CnTimelineMarksTrack.vue`、`CnTimelineLayersMenu.vue`、`CnSyncResourceCurves.vue` |
| 完整战报 | `CnCombatReportDialog.vue` | 头部加入暴击口径控件；重排为 KPI → 环状图双口径 + 伤害/韧性/能量曲线 → 命中明细 + 乘区溯源 → 原 36 节机制证据折叠 | `CnReportSummary.vue`、`CnDamageCurve.vue`（ECharts）、`CnReportResourceCurves.vue`（ECharts）、`CnHitList.vue`、`CnMultiplierTrace.vue` |
| 预设 / 收藏 / 历史 | `WorkbenchPresetLibraryDialog.vue`、`WorkbenchScenarioComparisonDialog.vue`、`CnBossReleasePanel.vue` | 三页签（快速开始 / 我的收藏 / 历史）；空轴覆盖引导卡 | `CnQuickStartEmpty.vue` |
| 实验室 | `CnBattleLabDialog.vue`、`CnRecoveredEventDetail.vue`、`domain/cnRecoveredBattleEvents.js`、`domain/cnRecoveredBattleAxis.js` | N3 / N4 / N5 / N6 全部修复，接入双主题令牌 | — |
| 格式化 & 移动外壳 | 各组件内联格式化、`Workbench.vue` 窄屏 CSS | 统一数值与时间格式化；390 底部三 Tab + 独立实验室按钮 | `cnDisplayFormat.js`、`CnMobileNav.vue` |

> Element Plus 2.13 映射：分段控件用 `el-segmented`；配装抽屉桌面用 `el-drawer`（440px）、移动用全屏 `el-drawer` (`size="100%"`)；页签用 `el-tabs`（`--mark` 下划线）；环状图与曲线用 **ECharts 5**（Donut `pie` `radius:['58%','82%']`，曲线 `line` + `markArea` + `markLine`，通过 CSS 变量读取当前 Light/Dark 令牌色）。

## 5. 核心功能分区细则

### 5.1 右侧常驻实时伤害分析栏 `CnRightAnalysisPanel`（384px）

- **顶栏**：左侧朱红 3px 竖标 + 衬线标题「实时伤害分析」；右侧按钮「展开完整战报 ↗」。
- **上半区 · 伤害贡献环状图（`CnDamageDonutPanel`）**：
  - 顶部 `el-segmented` 切换 **`出伤口径 aDPS`** / **`贡献口径 rDPS`**（桌面全称 `按出伤来源 · aDPS` / `按伤害贡献 · rDPS`）。
  - 左侧 ECharts 环状图（侧栏 116px / 战报 160px），中心显示当前口径总伤与 DPS；悬停或点击切片时中心切换为该切片名称、伤害与占比，并高亮下方对应图例行。
  - 环状图右侧显示口径说明与守恒徽标（`✓ 守恒 X = X`）。
  - 下方图例列表：
    - `aDPS`：按 3 位角色成行（显示 `本体 x · 奇波 y`），展开后区分「本体技能」与「携带奇波」。
    - `rDPS`：按 **角色行（3） + 独立奇波行（如丝绒 / 黄羽阿尔比 / 蓝角刺） + 深渊环境（如有）** 成行；**无独立「公共印记」总行**（印记已归入施加者角色行）。展开任一行可见「自身裸伤 + 自拐（或奇波自身出伤）」与「给队友/主人 X 的贡献明细（来源 Chip + 效果名 + 伤害 + 占比 %）」。
- **下半区 · 选中动作 / 选中命中伤害明细（`CnSelectionDamageDetail`）**：
  - 选中时间轴动作块时：显示施放者 + 标准动作名 + 风味小字、起止时间（ms）与技能 ID；三格指标（动作总伤 / 全队占比 / 命中段数）；各段命中可点选胶囊（含暴击朱红圆点，点击联动游标并聚焦该命中）；「外部增益贡献拆分」列表（显示自身裸伤 vs 每个外部提供者贡献 `+N`）；底部可折叠「乘区溯源」显示当前聚焦命中的完整 `calculationBreakdown`。
  - 未选中任何动作时：自动切换为 **「本轴 Top 技能伤害」** 排行（前 6 项，带条形占比，点击即选中对应动作）+ 关键状态摘要（破韧窗口、各角色满能时刻、配装缺口提示）。

### 5.2 同步「敌方韧性曲线」与「己方能量曲线」`CnSyncResourceCurves`

- **主工作台位置**：紧贴 `TimelineGridPreview` 下方，属于同一时间轴卡片内部，默认展开；头部左侧提供折叠按钮「韧性 / 能量曲线」以便重度排轴时收起换取更多轨道高度。
- **1:1 水平对齐与游标联动**：
  - 左侧固定列宽与时间轴轨头完全一致（桌面 `150px` / 移动 `80px`）；
  - 横向容器内容宽严格等于 `(durationMs / 1000) * pps`，通过 `scrollLeft` 双向同步（带 `syncing` 锁防循环触发），缩放与横移实时跟随；
  - 游标红线（`--mark`）贯通时尺、时间轴轨道、韧性曲线与能量曲线；点击时尺或曲线任意位置即可更新 `playheadMs`（20ms 对齐），顶条实时读出 `游标 16.800s · 韧性 662（或 破韧中） · 玉 97 / 夏 82 / 枫 65`。
- **轨 1 · 敌方韧性曲线**：
  - 阶梯折线 + 半透明面积（`--sec04`），从上限（如 `5,714`）随削韧命中阶梯下降；
  - 虚线参考线标注关键合击阈值（`70% 合击线`、`25% 临界`）；
  - 归零区间用 `--mark` 11% 色带高亮并标注 `破韧 Breaking`，破韧结束后绘制回复折线。
- **轨 2 · 己方能量曲线（SP）**：
  - 3 名角色曲线按 `--slot-a / b / c` 区分，纵轴 `0–100`；
  - 顶部 `100 SP · 满能可开星决` 使用 `--focus` 虚线标注；
  - 曲线上标注关键回能与耗能事件点（如 `玉·丝绒回能`、`夏·切人 +18`、`枫·满能可Q`、`枫·星决 −100`）；
  - 左侧固定栏提供紧凑聚焦按钮 `全 / 玉 / 夏 / 枫`，单选某角色时其余角色曲线降透明度至 `0.2`，方便排查单人循环回能缺口。
- **战报与移动端同步**：完整战报右列与 390「战报复盘」Tab 中提供全宽自适应版 `CnReportResourceCurves`（紧接在累计伤害曲线下方）。
- **核心数据来源**：直接读取核心 `cnTimelineReport` 既有三值曲线（`runtimeStateCurves` 中的敌方韧性序列与各角色 SP 序列）+ 破韧区间 + 能量变化事件来源标注，**禁止前端拟合**。

### 5.3 四页签按需配装抽屉 `CnPlanningCharacterCard`

- **触发入口**：方案栏 3 组「角色+奇波」胶囊、时间轴轨头头像/「配装」按钮、移动端「队伍配置」Tab 卡片。
- **布局**：440px 右滑抽屉（移动全屏 Sheet）；顶栏为角色切换头像组 + 关闭；身份行（头像 + 名称/ID + 等级/定弦/星赋/元素 + 来源 Chip）+ 四格属性条（攻击 / 防御 / 精通 / 暴击·暴伤）；四页签 `角色 / 灵子 / 装备 / 奇波`（激活态朱红下划线，有缺口页签带朱红圆点）；底栏常驻缺口汇总。
- **字段与 `data-testid` 完整保留**：
  - `角色`：`cn-use-cultivation`（改为公测原表直选 / 自定义战斗面板分段）、`cn-character-level`、`cn-talent-rank`、`cn-talent-rune-*` / `cn-talent-rune-count-*`、`cn-grade`（7 段分段）、`cn-use-individual-skill-levels`、`cn-reference-skill-level`、`cn-skill-base-level-*`、`cn-reference-attack`、`cn-reference-actor-defense`、`cn-reference-actor-hp`、`cn-initial-hp-percent`、`cn-reference-energy`、`cn-first-passive-startup`。
  - `灵子`：`cn-use-loadout`、`cn-soulessence`（卡片列表 + `soulSupport` 状态 Chip）、`cn-soulessence-level`、`cn-soulessence-rank`、`cn-soulessence-grade`（5 段分段）。
  - `装备`：共用 `cn-use-loadout`；5 槽装备/强化/品质/品阶；套装激活与词条接入状态 Chip；属性汇总网格。修正旧文案「三测装备强化与品质」为「装备强化与品质」。
  - `奇波`：`cn-pet-select`、`cn-pet-level`、`cn-pet-signature-level`、`cn-pet-initial-sp`、`cn-pet-attribute-{1,3,5,229,230}`，并提示 rDPS 下奇波独立成行。
  - 自定义面板模式下，点击「灵子 / 装备」页签展示引导空状态与「切换到公测原表」按钮，不禁用页签。

### 5.4 暴击口径 `CnCritModeControl`（已拍板默认：暴击期望）

- 三个选项：`非暴击参考`（`ordinaryCritical = 0`）、**`暴击期望`（`ordinaryCritical = 2`，新建方案默认）**、`固定种子`（`ordinaryCritical = 1`，带种子输入框 `#12345`）。
- 已有旧项目加载时维持其保存的 `ordinaryCritical` 值，不静默覆盖。
- 实战轴与实验室复算始终锁定「沿用实录暴击态」，不受此切换影响。
- 核心要求：期望暴击由 `cnCombatCalculations.js` 原生执行 `ordinary-critical = 1 + CR × (CD − 1)`，并在同一 worker 回执返回 `nonCriticalReference.total` 与曲线，供顶栏与战报显示相对非暴击的 `Δ%` 与虚线基准曲线。

### 5.5 锁定版 rDPS 归属规则与 Projection 契约

在核心新增 `src/simulation/projection/cnDamageAttribution.js`，由 `createCnResultReport` 调用并挂在 `report.damageAttribution`：

1. **提供者标识（严格按用户已拍板口径）**：
   - 英雄技能 / 灵子 / 装备套装 / 敌方减防 -> `hero:<sourceActorId>`；
   - **公共元素印记（`effectId` 以 `cn-mark:` 开头）** -> **直接归给施加者 `hero:<sourceActorId>`**，`origin: 'mark'`（无独立 `mark` 提供者行！若回执缺失 `sourceActorId`，记入 diagnostics `mark-missing-applier` 并留在攻击者自身）；
   - **所有奇波被动与奇波自身出伤**（含 `nativePetInstanceId` 或 `cn-pet-passive:*`） -> **一律归为独立奇波实体 `kibo:<petId>`**（保留 `ownerActorId` 仅用于明细标注「主人」），**即使增益作用于主人本人，其增量也划归该奇波行**；
   - **深渊环境（`id` 以 `abyss-entry:` 开头）** -> `abyss:<roomId>`。
2. **乘区守恒分账算法**：
   - 每个乘区 `k` 具备完整乘数 `f_k` 与自身乘数 `s_k`（仅保留 `providerKey === selfKey` 的修正；英雄命中 `selfKey = hero:<actorId>`，奇波命中 `selfKey = kibo:<petId>`）；攻击基数作为虚拟乘区 `u_atk = atk_full / atk_self`。
   - 增益比 `u_k = f_k / s_k`（`u_k ≤ 1` 不分账，留自身）。
   - 自身伤害 `S = F / Π u_k`，外部增量 `X = F − S` 按 `ln(u_k) / Σ ln(u)` 分摊至各乘区，乘区内按各外部修正加性权重分配（期望口径暴击区：暴击率权重 `Δcr × (CD − 1)`，暴伤权重 `Δcd × CR`；固定种子口径：暴击率不分账留自身，暴伤仅在暴击命中计入；非暴击口径：暴击类增益贡献为 0）。
   - 逐击对 `[S, ...外部项]` 做最大余数法凑整，严格保证逐击守恒，进而 `Σ hero + Σ kibo + Σ abyss === total` 100% 守恒。
   - 护盾吸收（`damageBeforeAbsorption !== value`）或固定伤害等不可闭合情形，整击归自身并写进 `diagnostics`。
3. **Projection 输出结构**：

```js
report.damageAttribution = {
  version: 2,
  critMode: 'none' | 'expected' | 'seed', seed, windowMs,
  total,
  bySource: [{
    heroId, body,
    kibo: { petId, nativePetInstanceId, total },
    total,
    bySkill: [{ group, skillId, total }]
  }],
  byProvider: [{
    providerKey,                      // 'hero:101010' | 'kibo:500933' | 'abyss:34870'
    kind: 'hero' | 'kibo' | 'abyss',
    heroId, petId, ownerActorId,      // kind === 'kibo' 时带 petId & ownerActorId
    self, total, sourceTotal, received,
    outgoing: [{
      toHeroId, total,
      items: [{
        effectId, instanceKey,
        origin,                       // 'skill'|'soulessence'|'equipment-set'|'equipment-grade'|'kibo-passive'|'debuff'|'mark'|'abyss-entry'
        petId, sourceSkillId, soulessenceId, setId, label, value
      }]
    }]
  }],
  byAction: [{ actionId, total, selfTotal, hitCount, extByProvider: [{ providerKey, effectId, origin, label, value }] }],
  hits: [{ hitKey, actionId, final, selfKey, self, ext: [{ providerKey, effectId, origin, stepKey, value }] }],
  diagnostics: [{ hitKey, reason }],
  conservation: { providerSum, total, ok }
}
```

- **核心前置依赖**：计算器在 `calculationTrace` 每步输出 `bucketInputs: [{ instanceKey, providerKey, effectId, origin, bucket, value, side }]`（源自 `cnCombatTimelineAdapter.js` 的 `resolveActiveEffectsAt(...)` 与 `modifiers`）。在该依赖落地前，UI 的 rDPS 选项置灰并提示「贡献口径待核心接入」，aDPS 与动作明细立即可用。

### 5.6 乘区溯源 `CnMultiplierTrace` 与预设/收藏/历史

- **乘区溯源**：消费 `hit.calculationBreakdown`，每步乘数 = 本步累计值 ÷ 上一步累计值（首步除 `nativeBaseFormula.value`）；展示公式行 + 乘数卡网格（桌面战报 4 列 / 侧栏与移动 2 列）+ 外部提供者来源小胶囊；中性乘区（`×1.000`）默认折叠；只渲染 trace 实际存在的步骤。
- **预设与收藏库**：顶栏「预设与收藏」、空轴引导卡与移动端队伍页首卡直达；三页签「快速开始 / 我的收藏（勾选 2–3 项条形对比）/ 历史记录（最近 50 条快照）」。空方案点「一键载入并计算」即载入公测三人基准轴并完成计算。

### 5.7 轨道加高与三层分区几何规范

为消除 `1440×900` 下时间轴底部 ~220px 空置画布并避免 Buff / 动作 / 命中菱形 / CD 互相挤压，每条轨道采用严格的三层垂直坐标分区（标准态总高 `26 + 3×84 + 3×52 + 66 = 500px`，在 `1440×900` 默认展开同步曲线时刚好 100% 一屏可见、零纵向裁切、零空底）：

| 轨道 / 模式 | 轨高 | 上层 · Buff 区（Band 1） | 中层 · 动作块（Band 2） | 中层下缘 · 命中菱形（Band 2b） | 下层 · CD 条（Band 3） | 关闭 Buff 时动作区 |
|---|---|---|---|---|---|---|
| **英雄轨 · 标准**（1440 默认 & 390） | `84px` | 最多 2 避让子行：`h=12px`，`top=3px / 17px`（止于 `29px`） | `top=31px`，`h=24px`（`31..55px`） | `7×7px` 旋转 45°，`top=55px`（下尖 `~63.5px`） | `top=67px`，`h=12px`（`67..79px`，与命中留 3.5px 净空） | `top=16px`，`h=34px` |
| **奇波轨 · 标准**（1440 默认 & 390） | `52px` | 1 行光环：`h=11px`，`top=3px`（止于 `14px`） | `top=17px`，`h=17px`（`17..34px`） | `6×6px` 旋转 45°，`top=33px`（下尖 `~39.5px`） | `top=41px`，`h=9px`（`41..50px`） | `top=10px`，`h=24px` |
| **印记与敌方状态轨 · 标准** | `66px` | 行 1（主元素印记）：`top=3px, h=17px` | 行 2（其他非重叠印记）：`top=23px, h=17px` | — | 行 3（敌方减益条）：`top=44px, h=16px` | 随「印记带」图层开关显隐 |
| **英雄轨 · 紧凑**（1440 可选） | `68px` | 最多 2 子行：`h=10px`，`top=2px / 13px` | `top=25px`，`h=20px` | `7×7px`，`top=45px` | `top=55px`，`h=10px` | `top=14px`，`h=28px` |
| **奇波轨 · 紧凑**（1440 可选） | `44px` | 1 行：`h=9px`，`top=2px` | `top=13px`，`h=15px` | `6×6px`，`top=27px` | `top=34px`，`h=8px` | `top=8px`，`h=20px` |
| **印记与敌方状态轨 · 紧凑** | `54px` | 行 1：`top=2px, h=14px` | 行 2：`top=18px, h=14px` | — | 行 3：`top=35px, h=13px` | 同上 |

- **图层与密度控制（`CnTimelineLayersMenu.vue`）**：
  - 时间轴工具栏（桌面与 390 第一行均提供）「`图层 N/4`」弹出菜单：含 4 个独立复选框 **`命中点`、`Buff 条`、`CD 条`、`印记带`**（默认全开；任一关闭后对应图层立即隐藏，关闭 Buff 时动作块自动加高恢复舒展编辑态）。
  - 桌面端弹出菜单底部附带 **`标准 · 舒展` / `紧凑`** 轨道密度分段切换，持久化至 `localStorage['cn-workbench-track-density']`。
  - 390px 窄屏下左侧轨头缩窄为 `80px`，时间轴区内部允许横向/纵向平滑滚动，保证与 1440 相同的无重叠三层间距，绝不横向撑爆页面。

### 5.8 Buff 条、CD 条与「印记与敌方状态」轨规范及真实引擎契约

所有样式 100% 基于星原档案室双主题令牌原创构建，Light / Dark 均满足 WCAG AA 对比度：

1. **Buff 状态条（`CnTimelineBuffBand.vue`）**：
   - **视觉结构**：`[首端方形档案印章（10–14px，2px 圆角，含单字类别标如「套 / 弦 / 灵 / 环 / 境 / 入 / 技」，叠层 >1 时右下角附墨色角标 ×N）] + [横向持续条]`。
   - **类别配色语义**：角色自增益 / 奇波光环沿用对应轨道色（`--slot-a/b/c` / `--kibo-1/2/3`）；装备 / 灵子增益用 `--focus`（青绿）；深渊环境用 `--env`（蓝灰）；敌方减益用 `--mark`（朱红）。
   - **叠层与生命周期记号**：单层用 13% 宣纸纯色底；多层（`stacks > 1`）用 135° 4px 细斜纹区分；刷新 / 续期时刻（`refresh / stack`）在条内绘制 `1.5px` 竖刻度；自然到期（`expiry`）右端为 `2px solid` 止线，提前清除（`remove`）右端为 `1.5px dashed` 虚线止口；宽度 `≥ 72px` 显示中文名称。
   - **交互与联动**：悬停弹出档案浮层（名称+层数、数值效果、施加者、`起止 s`、结束方式）；点击后以 `--mark` 框选该条、游标跳至起点，并在右侧 `CnRightAnalysisPanel` 中高亮对应 rDPS 提供者切片与展开「Buff / 减益状态详情 · 联动 rDPS」卡片。
2. **CD 冷却进度条（`CnTimelineCooldownRail.vue`）**：
   - **视觉结构**：紧贴对应技能块（E / Q / 奇波技 / 切人）下方由触发时刻向右延伸的纤细冷却进度带（`9–12px` 高），左深右浅线性过渡、右端 `2px solid var(--ink)` 清晰「就绪」竖止点；按宽度自适应显示 `E CD 14.0s（减 2s）` / `E 充能 2→1 · 9.0s` / `技 CD 10.0s`。
   - **减 CD 节点与节省虚线尾**：当存在减冷却事件（`effects.cooldownModifications`）时，在实际缩短时刻绘制 `--focus` 圆点节点，并在新就绪点至原就绪点之间绘制 `8px` 高 `--focus` 虚线空心尾带直观展示省下的时间。
   - **CD 冲突告警态**：若某次排入落在冷却未就绪窗口内（`cooldownReadiness` 检出冲突），整条切换为 `--mark` 朱红斜纹 + 警示图标 + `CD 未就绪 −X.Xs` 文案，点击后右侧展开「技能冷却明细 · 冲突告警」卡给出延后建议。
3. **「印记与敌方状态」专用轨（`CnTimelineMarksTrack.vue`）**：
   - **位置与同步**：位于 6 条角色/奇波轨道紧下方、底部「韧性 / 能量曲线」上方，与时间轴共用同一横向滚动容器、同一 `pps` 缩放比与同一朱红游标线，左侧固定轨头同宽对齐（桌面 `150px` / 移动 `80px`）。
   - **左侧轨头游标实时快照**：实时显示当前游标时刻（如 `游标 20.880s`）敌人身上所有活跃元素印记与减益徽标（如 `风×1` `火×1` `碎甲`）。
   - **元素印记阶梯色带**：复用 `--el-wind / --el-light / --el-fire / ...` 10 属性色令牌；每段印记底色按 `stacks / maxStacks` 由底向上阶梯抬高填充高度（×1 约 57%、×2 约 78%、×3 满格 100%）且逐层加深，一眼看清 `0 → ×1 → ×2 → ×3 → 消耗归 0` 轨迹。
   - **零碰撞段内标注规则**：段内左侧放 `[风×3]` 属性层数胶囊 +（宽 `≥ 48px` 时）`[玉]` 施加者短印章；段内右侧按优先级放状态标——若段末为消耗（`consume`）且宽 `≥ 54px` 放朱红 `[消−2]` 胶囊 + 右端 `2px solid var(--mark)`；若段末为自然期满且宽 `≥ 88px` 放 muted `期满` + 右端虚线止口；否则若宽 `≥ 72px` 放同色 `+1` / `+2` 叠层增量。**禁止在段外左偏移浮动 `+1` 气泡**（防止默认缩放下遮挡 `[风×1]` 徽标）。
   - **点击联动 rDPS**：点击任一段元素印记，右侧顶部环状图自动高亮该印记的**施加者角色**（严格遵循已拍板「公共元素印记 rDPS 直接归属施加者」），下半区展示该印记的时间窗、完整获取/消耗序列及给各队友带来的 rDPS 贡献明细。
   - **行 3 敌方减益**：同一画布底部紧贴附带 1 行敌方减益条（如 `破 碎甲 −18%`、`易 星馈标记 · 削韧易伤`），直接复用 `CnTimelineBuffBand` 渲染。
4. **真实引擎字段映射契约（禁止 UI 自行推算生命周期）**：
   - **Buff 与奇波光环**：优先消费 `report.effects.buffLifecycles`（单条含 `targetKind: 'hero' | 'kibo' | 'enemy'`、`ownerActorId`、`petId`、`effectId`、`sourceActorId`、`operation: 'apply' | 'refresh' | 'stack' | 'remove' | 'expiry'`、`timeMs`、`stacks`）与 `report.effects.loadoutLifecycle`，由轻量的无副作用视图适配器（`src/simulation/projection/cnTimelineOverlayProjection.js`）拼装为区间 `BuffBar[]` 与避让 `subRow`（贪心区间着色，英雄最多 2 行，超出折叠进 `+N` 提示）。
   - **CD 进度与减 CD**：消费 `report.cooldownReadiness`（技能触发起点、基础冷却结束 `baseEndMs`、实际就绪时刻 `readyMs`、充能变化 `chargesBefore -> chargesAfter`、冲突标记 `conflictMs`）与 `report.effects.cooldownModifications`（缩短时刻 `timeMs`、缩短量 `deltaMs`、来源 `reason`）。
   - **印记资源轨迹**：消费 `report.effects.commonMarkContainers`（`cn-mark-container:*`，含 `timeMs, type, actorId, targetId, stackAfter, elementId`）、`report.effects.commonMarks`、`report.effects.wind`（`cnWindMarkGains.journal`）与 `report.effects.light`（`cnLightConsumptions.journal`），按 `elementId` 分轨拼装连续 `MarkSegment[]`（每段携带施加者 `applierActorId`）与事件序列 `MarkEvent[]`。未产出容器字段的旧战报/空轴自动隐藏印记带并显示「无印记记录」。

## 6. 数值格式化规则（`src/features/workbench/cnDisplayFormat.js`）

| 函数 | 规则 | 示例 |
|---|---|---|
| `formatInt(n)` | 截断取整 + 千分位 | `15,315` |
| `formatDps(n)` | 固定 3 位小数 + 千分位 | `510.500` |
| `formatStat(n, d=3)` | 最多 3 位小数去尾零 | `757.596` |
| `formatInputNumber(n, d=3)` | `<input type="number">` 专用（无千分位、最多 3 位） | `757.596` |
| `formatSeconds(ms)` | `(ms/1000).toFixed(3) + ' 秒'`（含回执到包时间） | `106.384 秒` |
| `formatMs(ms)` | 整数 + 千分位 + ` ms` | `20,500 ms` |
| `formatFrame(ms)` | `round(ms×60/1000)` + `F · {s}s{ff}f` | `1008F · 16s48f` |
| `formatMultiplier(x)` | `×` + 3 位小数 | `×0.529` |
| `formatPercent(x, d=1)` | 1 位小数 | `36.5%` |
| `formatSkillLabel({name, category, skillId})` | 有名显示名称 + mono ID；无名显示虚线分类 Chip + mono ID | 见 N6 |

## 7. 6 项 Inspector 已知展示 nits 修复细则

| # | 问题 | 源码位置 | 落地修法 |
|---|---|---|---|
| N1 | 390 实战轴状态行与轴长/缩放滑杆重叠（58×15px） | `Workbench.vue` L465–470 `#review-detail` | 移出工具条：桌面放进 `cn-axis-footer` 左侧；≤767 在时间轴工具区独占第三行（`flex-basis:100%`，可换行），验收与滑杆零相交 |
| N2 | 390 顶栏「项目」按钮文字拆两行 | `Workbench.vue` L139–144 `.project-menu summary` | ≤767 隐藏文字与箭头，保留 36–40px 纯图标按钮 + `aria-label="项目"`；所有 `.nav-button` 加 `white-space:nowrap` |
| N3 | 390 实验室日志表横向滚动无视觉提示 | `CnBattleLabDialog.vue` 结算事件表容器 | 表格 `min-width:720px; white-space:nowrap`；「轴上时间」列 `sticky left:0`；溢出且未滚到底时显示右侧 40px 渐隐遮罩 + 顶部提示「左右滑动查看「逐击复算」与「详情」»」（滚到底切为「已到最右列」） |
| N4 | 原始回执时间与目标防御输入框出现长浮点尾巴 | `domain/cnRecoveredBattleEvents.js:173`；`CnPlanningCalculationPanel.vue:67` | 回执时间改用 `formatSeconds(row.timeMs)`；防御输入框改用 `formatInputNumber(...)` + `step="0.001"`；原始字段 JSON 保持原值 |
| N5 | 实验室口径文案易误读（`72 / 74 笔可复算`） | `CnBattleLabDialog.vue:137–138` | 改为 `{target} · {contactCount} 笔接触 · {rows.length} 笔可复算 · {exactCount} 笔一致`（差值非 0 补 `· {n} 笔待定（不计入一致）`），上方配「接触 / 可复算 / 一致」三格计量卡 |
| N6 | 战报还轴未命名技能回退生硬裸 ID | `domain/cnRecoveredBattleAxis.js:799`、`cnRecoveredBattleEvents.js:156/164`、`CnBattleLabDialog.vue:534` | 返回结构化标签 `{ name?, category?, skillId }`，分类严格源自已有事实（奇波轨/召唤物/装备触发/灵子触发/未命名技能，绝不臆造）；时间轴块用斜纹 + 虚线描边，表格与回执用虚线 Chip + mono ID |

额外收口：常规固定木桩战报补齐目标卡（阶段 3 nit 3）；用户动作与奇波自动投影分开计数（阶段 3 nit 2 / 阶段 2 N6）。

## 8. 交互状态清单

| 模块 | 原型已覆盖 | 实现补全要求 |
|---|---|---|
| 主题切换 | Light（默认） / Dark 一键切换 | 读写 `localStorage['cn-workbench-theme']`，同步更新 ECharts 实例主题色 |
| 计算顶栏 | 已计算 / 实战轴锁定 / 空方案 | 计算中骨架条、输入待修正（保留上次结果 + 标注）、计算失败（重试） |
| 时间轴图层与印记带 | 4 图层独立开关、标准/紧凑密度、Buff/CD 减免/冲突态、风/光/火印记阶梯与游标快照、点击联动右侧 | 空轴/实战轴自动隐藏复盘图层；单轨超出 2 行并行 Buff 时折叠为 `+N` 溢出口径；无印记容器时优雅隐藏 |
| 右侧分析栏 | rDPS/aDPS 环状图、独立奇波展开、选中动作明细、选中 Buff/印记/CD 联动详情、未选中 Top 技能 | rDPS 未接入核心前置时的置灰提示、零伤害窗口空态 |
| 同步曲线 | 展开/折叠、游标联动、SP 全队/单人聚焦 | 实战轴/空方案下自动折叠或提示无曲线；窗口长度切换（30s/40s/60s）重算画布宽度 |
| 按需配装抽屉 | 四页签填充态、缺口提示、自定义面板 | 自定义模式下灵子/装备引导空态、目录加载骨架、目录加载失败重试 |
| 实验室 | 34900 日志、复算三卡、横滑提示、原始回执 | 未导入拖放区、解析失败提示、复算中进度与取消 |

## 9. Builder 拆单边界（按文件划分，互不交叉）

```mermaid
flowchart LR
  C1["核心单 C1：期望暴击(ordinaryCritical=2,新建默认) + nonCriticalReference + 同步曲线与图层覆盖 projection(cnTimelineOverlayProjection.js)"] --> A1
  C2["核心单 C2：bucketInputs + cnDamageAttribution.js(v2：印记归施加者、奇波独立成行、守恒单测)"] --> B2
  A0["前端共享单 A0：cn-workbench-tokens.scss(Light/Dark) + cnDisplayFormat.js + CnCritModeControl.vue"] --> A1
  A0 --> B1
  A1["Builder A（壳·配装·三层时间轴·印记带·同步曲线）：Workbench.vue、CnTeamLoadoutCapsules、CnResultStrip、CnPlanningCharacterCard(抽屉)、TimelineGridPreview、CnTimelineBuffBand、CnTimelineCooldownRail、CnTimelineMarksTrack、CnTimelineLayersMenu、CnSyncResourceCurves、预设与空轴、390底部导航、N1/N2/N4(防御)"]
  B1["Builder B（右侧分析·战报·实验室）：CnRightAnalysisPanel、CnDamageDonutPanel(ECharts)、CnSelectionDamageDetail(含动作/Buff/印记/CD联动卡)、CnCombatReportDialog、CnReportResourceCurves、CnMultiplierTrace、CnBattleLabDialog、N3/N4(回执时间)/N5/N6"]
  B1 --> B2["Builder B 续单：接入 C2 正式 rDPS 数据"]
```

- **核心单（只改 `src/simulation/**` 与单测）**：
  - C1：期望暴击口径 + 新建默认值 + `nonCriticalReference`；确认敌方韧性与三人 SP 曲线可直接消费；新增 `src/simulation/projection/cnTimelineOverlayProjection.js`，将既有 `effects.buffLifecycles`、`effects.loadoutLifecycle`、`cooldownReadiness`、`effects.cooldownModifications`、`effects.commonMarkContainers / commonMarks / wind / light` 规范化为前端零计算的 `buffBars / cooldownBars / markTracks / enemyDebuffs`。
  - C2：`calculationTrace` 补 `bucketInputs` + `cnDamageAttribution.js` v2（严格执行印记归施加者、奇波独立成行、最大余数守恒单测）。
- **Builder A（壳、配装抽屉、加高三层时间轴、印记带与同步曲线）**：
  - 负责 `A0` 共享令牌/格式化/暴击控件，随后落地 57px 顶栏与主题切换、队伍胶囊、按需四页签抽屉（保留全部既有 `data-testid`）、加高三层时间轴（`TimelineGridPreview` + `CnTimelineBuffBand` + `CnTimelineCooldownRail` + `CnTimelineMarksTrack` + `CnTimelineLayersMenu`）与 `CnSyncResourceCurves` 双向滚动/游标/选中事件（`focusItem`）派发、预设收藏与历史（同步更新 `DATA_STRUCTURE_CHANGES.md`）、390 三 Tab 导航，以及 N1 / N2 / N4（防御输入框）。
- **Builder B（右侧分析栏、完整战报与实验室）**：
  - 负责右侧常驻 384px 实时分析栏（ECharts 环状图 + `CnSelectionDamageDetail` 消费 `focusItem` 展示选中动作/命中/Buff/印记/CD 联动详情 + 未选中 Top 技能）、三层完整战报（含 `CnReportResourceCurves` 与 `CnMultiplierTrace`）、实验室双主题改版，以及 N3 / N4（回执时间）/ N5 / N6；待 C2 合入后启用正式 rDPS 切换。
- **跨单零重叠边界**：Builder A 独占 `TimelineGridPreview.vue` 及所有 `CnTimeline*.vue` 覆盖层组件并通过 props/emit 暴露 `focusItem`（`action | hit | buff | mark | cd`）；Builder B 独占 `CnRightAnalysisPanel.vue`、`CnDamageDonutPanel.vue`、`CnSelectionDamageDetail.vue` 消费 `focusItem`；两单无共享写入文件。
- **共同验收门槛**：`npm run build`、`npm run test -- --run`、`npm run audit:production-imports:check`、`npm run audit:workbench-data:check`；Light/Dark 双主题 0 console error、0 外部网络请求。
