# 可视化排轴优先：实施路线（2026-09-27，规划非验收）

## 一句话目标

在**现有唯一 Workbench** 中，让用户先看见、选定、安排、保存和重开蓝色星原三测动作轴，并诚实复盘已知来源；完整伤害/资源/时序与优化评分在此之后增量接入。当前页面二测排轴已有选择、拖拽、复制/撤销、游标/播放、项目载体；新增的是三测来源与 UI 合同接线，而不是重造 Endaxis 或将旧二测公式改名。

### 所有阶段共同产品合同

每个对象/动作显示互不蕴含的三条判定：①**编辑可用**：能基于有来源的语义动作放入 `project.actions`，未知时序可明确标为规划占位；②**合法性有证据**：已由与当前 source/build 一致的占轴/条件/CD/资源/命中规则检验，否则是 `未验证/待证据`，并列出失败原因；③**计算支持**：明确 `已计算（来源、版本、范围）/部分计算/未计算`，只有有权威 delta 的 HP/韧性/能量才绘数值与因果，未计算不显示伪 0、假水平线或“精确 DPS”。**真实零**必须能区分无数据；二测预览和三测报告不共享无标注曲线。用户可保存规划稿，即使它不满足正式合法/完整模拟；导入失败不得覆盖旧稿。

保持真实源：国服 0.3.0.6 客户端与 `CLIENT_INTAKE.md` 的提取/索引，标识实际 dataBuild/packageBuilds/mechanicsBuild；旧 BWiki/二测 generated 只作注明版本的历史对照。继续沿用 `project.actions`、现有 schema v17 的兼容迁移能力、canonical 无头核心和 WIP CN 适配器；不得把 `compileProject` 与 `compileCnProject` 两种输入适配误作必须立即删除的两个核心。不新建页面编辑器、另一套角色规则、计算器或独立三测存储真相。Endaxis 学界面组织与交互，禁止照搬数据/公式。

## 阶段 P0-A：可见选择→单动作→保存恢复最小垂直切片（先做）

**目标**：从空方案经当前页面选择有来源的一个三测角色、可确认的目标配置和一条技能/动作，插入并移动到角色轴；保存、刷新、重开或 JSON 导入后仍是相同动作语义/时间/owner。页面上明确标识当前“二测预览”与“三测来源规划”路径，绝不把二测曲线冒充三测；先选有来源样本、固定支持子集，缺敌人三测基线不阻断编辑，只阻断对应合法/数值结论。

**利用而非重写**：`Workbench.vue` 已有 `WorkbenchLoadoutPicker`、`ActionLibraryPanel`、`TimelineGridPreview`、`workbenchActionPlacement`、`saveDraft` / v17、`project.actions` 以及 `CnCombatReportDialog`。在领域数据访问/动作 adapter 建立当前 CN bundle 的只读轻量目录、build/source identity 和受控 `actionVariant`/规划时间策略；先核对 catalog 实际有哪些角色/动作及 source identity，再小范围接同一个页面和动作草稿；加载失败/数据缺口有重试和明确空态。若需要新增持久字段，必须**先**单列 schema 升版与旧档迁移/五载体审查；纯 UI 状态不升版。

**最小下一实施任务**（独立 PR / 验收，不是本轮已做）：在现有 Workbench 加三测编辑态的**选择与规划切片**，一名当前源角色 + 一条有源动作进入 `project.actions`，在时间轴见 owner、动作名、来源版本及“时序待确认/数值未计算”，可保存/重载；保留二测路径。优先不碰 `compileCnProject.js`、公式和全角色机制；检查已有 `NativeEquipmentPanel.vue:4` 的“预览不计入模拟”提示始终可见。针对缺失来源提供诊断而不是自动回落二测值。

**验收**：当前代码先建立 targeted test/build 基线；桌面 1440x900 与窄屏 390x900 在实际 dist 走“新建→选择→插入→拖移→保存→刷新→JSON 回载”，记录页面截屏与控制台，检查空轴/错误源状态、无额外页面、不改二测 golden；核对 `project.actions` ID、归属、60fps 编辑帧及来源版本。该 PR 仅证明编辑闭环，不证明当前 CN 合同可模拟。

## 阶段 P0-B/P1-A：编排效率与持久化复盘闭环

**目标**：在 P0-A 真页面可用的前提下，接多轨角色/奇波/敌人**可证明的规划范围**，复用已有拖拽自由/辅助提议、框选、复制、历史、帧游标、缩放、播放与项目载体。效果未知则只有规划/来源标识，不制造 HP/SP 线；取消操作及失败 proposal 零写入。三测装备和培养当前只作预览/来源记录，数值接线单独证据门禁。

**验收分片**：①两条动作跨合法 owner 放置、受控未确认时序显示 unresolved 而非 valid；Esc 取消、撤销重做与复制批次身份稳定；②方案切换、自动草稿 v17、项目 JSON、分享 URL、PNG、预设逐一复核能回放**同一编辑轴和状态来源标签**，失败导入不覆盖；会话撤销历史与焦点无需持久化但应声明；③帧游标/缩放/滚动、节点→检查器→来源动作返回编辑一致，窄屏不重叠。可拆小 PR，不等所有角色或最终公式。

**报告对接次序**：先只读保持现有 `CN_INPUT`/`CN_REPORT` 入口；另建可验证的“当前编辑项目→可支持 CN envelope”**受控 adapter**，只为存在完整 `heroBundles/sourceSnapshot`、`cnCombatContract`、显式 enemy/actor baseline、动作程序/packet/碰撞/时钟条件的支持子集启用“计算”，缺一项返回分项缺口且草稿仍可编辑。`compileCnProject.js:16-39` 当前还拒绝 actor.loadout 自动编译，故绝不能直接将 nativeEquipment UI 选择传入宣称生效；先决定合法的协议属性/装配桥，再测试版本/来源冲突 fail closed。复用 Worker/canonical 核心，报告与主轴只有稳定 action/frame identity 匹配时才联动；不能从同刻记录臆造因果。

## 阶段 P2：机制与数值深化（页面闭环后）

按三测原生证据逐块补有效占轴、取消窗口、条件分支、合法性、动态装备/培养、三值状态事件与结算；所有计算仍调用唯一 canonical 核心，CLI 与页面相同输入比较 trace。对每项单列来源 build、应用状态、未处理指令、部分结算与客户端 parity；不以成功输出某个固定样本扩写全角色完成。优先补影响当前可视示例链的缺口，之后扩角色、批量/优化、DPS/击杀；正式评分仅在所需来源和机制闭合后启用。

## 发布/风险守门与暂缓清单

- 每个小步做 targeted/domain/UI 测试、`npm run build`、`npm run audit:production-imports:check`；交付试用/发布前补 `npm run test -- --run`、真实 dist 浏览器桌面/390px、`npm run audit:bundle:check`、`npm run test:e2e:production-preview`，失败如实停在 blocked。`npm run lint` 带 `--fix`，不可作为只读检查。上述**是后续执行计划，本轮未运行**。
- 启动 `main.js:44-47` 先取约 121.3 MB（十进制）的机制包；`Workbench.vue` 约 10.5k 行，computed compile/simulate。先采真实首屏/编辑延迟/长轴数据，才决定 lazy chunk、数据切片或组件拆分；不能在未测前声称性能修复。历史包体 939,819 B gzip > 920,000 B、preview blocked 属发布风险，不能偷放宽预算，也不为当前产品切片先大清包。
- 暂缓：全角色逐个机制完结、精确 DPS/正式 Top-N 搜索、全量 CN 装备与定弦最终属性、无证据 Buff/数值、花哨特效、全量重写 Workbench、删除旧路由/依赖/第二挂载、Git 清理 36.5 GiB 历史文件；这些不应挤占可视编辑器第一验收。路由或未用依赖需独立决策，不能由盘点直接推导删除。
