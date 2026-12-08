# 蓝色星原排轴工具

`promilia-axis-tool` 是面向《蓝色星原》的战斗排轴、模拟与复盘工具。项目以 Endaxis 的成熟架构和操作流程为参考，但游戏数据、动作命名和战斗机制均使用蓝色星原自己的模型。

当前生产入口是 Workbench。访问站点根路径、旧 `/editor` 路径或未知旧路径都会进入 `/#/workbench`；旧 `/preset` 路径会直接打开 Workbench 内的真实预设轴库。

当前三测规划使用国服 PC 清单2451868，默认资源包2302423；小玉已接入部分动作、培养、装配和连续状态计算。默认验证已取消 HEAD/哈希准入与反复建权。新客户端流程见 [`CLIENT_INTAKE.md`](./CLIENT_INTAKE.md)。下方通用 Workbench／M1 能力包含二测历史范围，不能当作三测全角色已验收。

## 小玉固定 Boss 网页验收版

当前为0.1.0-rc.2，已接回原Workbench布局、动作库、时间轴、分隔条及键盘／右键交互。实际占轴自动读取同一核心的主技能停止时刻，不再使用500ms编辑占位；名称图标、真实拖入、多选移动、Escape取消和20ms时点已按桌面／窄屏实际操作验收。旧rc.1仅作历史对照。

按2026-10-17用户指定，先验收Boss固定、不攻击、单目标默认命中的常规动作：普攻／增强普攻、重击、E、Q、入场及切出再入场。反击、闪避／位移及空中攻击暂缓；完整队友与奇波联动尚未计入，所有角色第二被动统一未接线。输入20ms对齐、含尾段观察短于40秒，普通伤害采用不暴击参考。

```powershell
npm run build:boss
npm run test:e2e:boss
npm run preview:boss
```

打开 `http://127.0.0.1:5186/#/workbench`，首屏提供可编辑样例，点击计算查看实际结果；可保存、撤销和导入导出JSON。本模式保留唯一Workbench与同一无头核心，使用独立存储，不覆盖普通编辑器草稿。机器轴、数据编辑器与历史帮助页不打入本轮限定包，普通构建继续保留。当前验收状态和发布物见 [`work/cn-boss-release/STATE.md`](./work/cn-boss-release/STATE.md)。

## 当前能力

- 真实 AzPr 数据生成管线：角色、技能、敌人、属性、装备、奇波和灵子数据进入 `src/data/generated/`，Workbench 使用可追溯的 v3 生产投影。
- 60fps 时间轴：动作起始、持续时间、命中候选和状态曲线统一以 1 帧为最小颗粒度。
- Workbench 编辑闭环：动作库、角色/敌人轨、框选与多选、动作前后关系、状态效果区间、批次操作、撤销重做、草稿恢复和规则诊断。
- 配置闭环：3 个唯一角色槽、各自奇波、敌人、等级、属性覆盖、装备、灵子和初始资源可保存为命名配置实例；每条工作区方案明确选择实际参与模拟的实例。
- 机制配置来源：当前方案所选实例会先校验实例值与解析值，生成稳定回放身份，再绑定标准 mechanics configuration、profile 与 runtime adapter；HP operands 绑定受信任 skill/variant identity，显式能量事件和 validated sample 绑定事件/capture identity。本地草稿、JSON、分享链接和 PNG 回导保持同一来源与三值结果，未确认培养效果仍不可应用。
- 同轴状态运行时：每个动作追踪敌人 HP、敌人韧性和所属角色能量；3 个角色与 3 只奇波各有独立能量轴，合计 6 条能量轴。奇波能量当前只追踪所有者与初始状态，不参与 calculator。
- 规则与效果：冷却、执行计划、效果命令和运行时复盘共享同一模拟结果。
- 项目交换：v16 JSON、带项目元数据的 PNG、窗口拖放恢复、分享链接和本地预设轴库；mechanics profile、角色/敌人/培养配置以及动作的技能 ID、施放角色、变体索引与倍率来源身份都由带版本和来源的生产 catalog 校验，不兼容项目会在替换当前工作区之前被拒绝。
- 受控采样工具链：runtime capture manifest、JSONL 规范化、production audit 和显式 PID Frida host。

## M1 试用候选

当前 Workbench 已同时守住“默认示例直接复盘”“空方案从零编排”和“六资源采样批次导入回放”三条主流程。完整试用步骤、已知数值边界和问题反馈材料见 [`TRIAL_RELEASE.md`](./TRIAL_RELEASE.md)。

候选发布的单命令守门：

```powershell
npm run test:trial-release
```

命令只有在单元/组件与客户端接入测试、数据库结构/引用、生产引用、生产数据、一次构建/包体审计和必需 Playwright 能力通过时才会成功。不再重建历史资格、签名或 Ledger。

## 精度边界

蓝色星原仍处于测试阶段。项目会区分已应用结果、候选数据、实测采样和待确认占位；没有来源或真实运行时证据的数值不会被冒充为最终公式。

当前受控采样工具链已经通过仓库自检，但尚未取得首份非 fixture 真实战斗 capture。真实游戏采集必须由操作者明确启动获准客户端并确认受控会话；工具不会自动启动游戏或绕过反作弊。

## 本地运行

环境要求：Node.js 20 或更高版本，npm 10 或更高版本。

```powershell
npm install
npm run dev
```

Vite 启动后打开终端显示的本地地址，根路径会直接进入 Workbench。

生产构建：

```powershell
npm run build
npm run preview
```

## 验证

试用候选完整守门：

```powershell
npm run test:trial-release
```

分项验证：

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

运行时采集端自检：

```powershell
npm run runtime-capture:self-test
```

## 数据更新

新客户端直接从安装目录导出到独立快照：

```powershell
npm run client:probe -- --input "D:\CB3\AzurPromilia_Data" --out "work\cb3\probe"
npm run data:generate -- --input "D:\CB3\AzurPromilia_Data" --out "work\cb3\client" --client-id "cb3-20260915"
```

二测 BWiki 兼容生成器仍从 `C:\PC2\Codex\AzPr` 读取来源，显式调用：

```powershell
npm run data:generate:legacy
```

生成结果和来源审计位于 `src/data/generated/manifest.json` 与 `src/data/generated/validation-report.json`。不要手工维护生成文件中可由来源表重新产生的字段。

`src/data/generated/workbench-seed.json` 是面向生产主流程的精简目录，保留全部可选择实体及模拟所需字段；完整原始目录继续由 `src/data/azprGenerated.js` 提供给审计和数据测试。

`src/data/generated/workbench-skill-core.json` 是首轮模拟使用的技能逻辑、等级校验和 valueParam 合同；`workbench-skill-diagnostics.json` 保存 Skill Control、DamageElement 和外部对象等候选证据，只在打开运行复盘或恢复实测采样时加载。`reports/workbench-production-data-audit.json` 会从完整生成表重新计算目录、核心和诊断投影并验证逐字段一致性。

## 核心目录

```text
src/
  data/                  AzPr 生成数据与访问层
  domain/                项目、动作、草稿、预设和采样合同
  simulation/
    compiler/            Project -> Scenario
    engine/              Scenario -> 事件与执行计划
    generation/          Action -> Hit -> ThreeValueDelta
    mechanics/           可替换的蓝原机制 adapter
    runtime/             三值状态、曲线、日志与摘要
    projection/          面向 UI 的模拟结果投影
  features/workbench/    Workbench 功能组件和交互控制器
  views/Workbench.vue    唯一生产排轴工作台
scripts/                 数据生成、采样与规范化工具
runtime-capture/         受控 Frida agent
e2e/                     Workbench 浏览器主流程
```

生产引用审计从 `src/main.js` 和全部测试入口追踪 JS、TS、Vue SFC 的静态/动态 import。当前只保留生产可达模块，以及明确允许的领域/runtime fixture 与无 UI simulation API；旧 editor/timeline 组件、旧 project/history/setting store 和旧计算工具已经删除。

构建组成审计会生成 `reports/bundle-composition.json`，并守住首屏入口、Workbench 主包和全部 JavaScript 的 gzip 预算，同时检查技能诊断数据必须位于独立按需包。Element Plus 组件由各页面按需引用，PNG 截图库只在实际导出时加载。

`npm run test:e2e:production-preview` 会重新构建 `dist`，用独立端口启动 Vite production preview，并检查路由与哈希资源、6 条能量轴、默认示例、空方案从零编排、六文件采样打包与六 owner 回放、项目交换与兼容性门禁、多轨编辑、运行时复盘、方案比较、分析报告和 390px 窄屏主流程。当前 40 项必需能力的试用判定写入 `reports/production-preview-acceptance.json`。

三值运行时统一通过 `AzPrThreeValueMechanicsAdapter v9` 调用 HP、韧性和角色能量 adapter；compiler 为 Scenario 绑定 `AzPrMechanicsProfile v2`，generation 以 `AzPrThreeValueMechanicsOperands v3` 和 `AzPrThreeValueMechanicsLayerInputs v1` 固定来源。HP 预览使用 `AzPrHpOperandSourceBinding v1` 校验角色攻击、动作倍率与 skill/variant identity；显式角色能量事件及 validated 韧性/能量 sample 使用 `AzPrThreeValueAppliedSourceBinding v1` 校验事件或 capture、作用实体、Element/path、帧位和 before/after。runtime 绑定 `stateBefore` 后由 `AzPrThreeValueMechanicsEvaluation v5` 按有序 `steps` 产生 delta；来源统一标记为正式绑定、兼容未绑定或漂移，异常不会静默换值。每条结果再生成 `AzPrThreeValueStateEffectProposal v1`，runtime snapshot 只应用验证通过的 proposal，未确认机制仍不参与计算。

## 项目文档

- `AGENTS.md`：长期协作规则和架构边界。
- `PROJECT_MANUAL.md`：当前能力、阶段进度和下一阶段目标。
- `DEVELOPMENT_PLAN.md`：对标 Endaxis 的完整目标和验收标准。
- `ARCHITECTURE.md`：当前生产架构和数据流。
- `DATA_STRUCTURE_CHANGES.md`：版本化结构与迁移记录。
- `TIMELINE_FEATURES.md`：时间轴能力和交互约定。
- `TRIAL_RELEASE.md`：M1 试用候选的启动、主流程、边界和反馈清单。
- `M1_COMPLETION_AUDIT.md`：M1 完成证据、Endaxis 功能差距和后续优先级。

## 许可

项目使用 MIT License。游戏数据与资源的使用应遵循相应授权和项目约定。
