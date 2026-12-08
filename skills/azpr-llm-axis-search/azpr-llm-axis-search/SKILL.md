---
name: azpr-llm-axis-search
description: 纯 LLM 排轴平行搜索：不使用优化器 beam 搜索、guidance/feedback 协议或任何自动枚举，所有队伍/装配/奇波与完整动作轴由 LLM 直接给出；只用 Machine Axis 排轴计算核心（validate/simulate/cycle/kill/batch）验证轴合法性并计算循环 DPS、击杀时间等指标，按指标反馈手写迭代，产出诚实标注的 LLM-authored heuristic Top-N。适用于 M12-C 平行搜索、LLM 手写轴验证、循环/击杀指标核验、与优化器搜索（azpr-m12c-ai-guided-search）的对照基线，以及所有"只验证不搜索"的排轴评审。
---

# AzPr 纯 LLM 排轴搜索（LLM-authored axis search）

## 概述

与 `azpr-m12c-ai-guided-search`（优化器 beam 搜索 + guidance 协议）平行的独立方案：

| 维度 | AI-guided 优化器搜索 | 纯 LLM 排轴（本技能） |
| --- | --- | --- |
| 装配与轴来源 | 引擎 beam 搜索生成候选 | **LLM 直接写出**（队伍/装配 + 完整动作轴） |
| 候选验证 | 引擎在搜索中 evaluate | **Machine Axis 核心只读验证**：`validate`/`simulate`/`cycle`/`kill`/`batch` |
| 迭代方式 | 调整 guidance（预算/过滤/剪枝） | LLM 依据验证结果手写下一轮轴 |
| 不变量 | guidanceHash → feedback 链 | 每轴 contract 的 input/data/trace hash |
| 诚实标注 | `AI-guided heuristic Top-N` | `LLM-authored heuristic Top-N`，`formalRankingReady=false` |

排轴计算核心 = Machine Axis canonical headless core（`src/machine-axis/`、`src/simulation/`），CLI 入口 `scripts/run-machine-axis-cli.mjs`（`npm run machine-axis`）。本技能**不启动** `run-ai-guided-search.mjs`、`machineAxisSearchEngine` 或 `m12cOuterSearchService` 的任何搜索路径。

## 快速开始

1. **authority 复核**：按 [references/authority-handoff.md](references/authority-handoff.md) 只读复核中央交付的 handoff descriptor；缺失/漂移返回 `authority-handoff-blocked`，交回 producer。禁止运行 `release:verify`、`test:trial-release`、全量 Vitest、派生刷新或 acceptance/binding 重签。
2. **五指纹**：`node scripts/search-fingerprint.mjs current` 记录 `authorityHead/databaseContentHash/mechanismHash/dataVersionHash/packageHash`；数据库由验证线程冻结，不验证数据库正确性。
3. **LLM 写候选轴**：按 objective 分组（`cycle-dps-no-toughness` / `cycle-dps-with-toughness` / `fastest-kill`），每个候选 = build（队伍 + 奇波/灵子/装备）+ 完整 `actions` 序列。模板见 [references/axis-template.md](references/axis-template.md)。
4. **核心验证**：`validate`（合法性）→ `simulate`（metrics）/ `cycle`（循环 DPS）/ `kill`（击杀时间）/ `batch`（批量）。命令与字段解读见 [references/verification-commands.md](references/verification-commands.md)。
5. **汇总**：输出轴表（legality、proof 状态、指标、问题码），标注 `rankingClaim=LLM-authored heuristic Top-N`、`formalRankingReady=false`。

## 工作流

### Phase 0 authority 复核（consumer 边界）

- 复用 `azpr-m12c-ai-guided-search` 的 authority producer/consumer 分离：验证线程只读复核 descriptor 的路径/SHA-256/HEAD/工作树指纹/release record/Admission/normal+charged authority/mechanism+package hash。
- 同一 authority scope 下的新轴、任务重启、数据库冻结不触发 release；数据库变化只产生新 frozen snapshot 与 `databaseContentHash`。
- 只允许轻量只读 validator；不得借 validator 启动 full test、派生刷新、acceptance/binding 重签或 release runner。

### Phase 0.5 建立搜索数据库（human-first，先于产轴）

- **原则**：LLM 首先读**人类可读文本条目**（技能描述、机制一句话、风味），机器字段（帧/命中/属性/两档值）只作佐证——像玩家读技能说明一样思考装配与排轴。
- **生成**（命令与条目规范见 [references/search-database.md](references/search-database.md)）：
  1. `m12c-outer-pool` → `build-pool-dump.json`（+ legacy 转换）
  2. `catalog` → `catalog-dump.json`
  3. `node scripts/llm-axis-build-search-database.mjs <runDir>` → `equipment-db/equipment-db.json`（schemaVersion 2）
- **必须的条目形态**：
  - 角色技能卡：`description` 为**数值已填充**的人类语言（`{0}..{N}` 用 `level.values` 替换），按类别分组（普攻/星鸣/星决/星携/被动）
  - `characterBuildGuide[]`：每对象 = 技能说明 + 可选灵子/奇波/装备（各带 humanSummary 一句话）——排 build 首选入口
  - 装备/灵子/奇波/套装：每条 `humanSummary` 人类一句话主字段；两档值 `353,433` → `353 → 433`；套装名映射；标点归一
  - `spIndex[]`：SP/能量/充能/回复 跨表索引
- **校验**：每条目必须有 humanSummary；描述无残留 `{N}` 模板；抽样打印 2-3 条技能卡 + 各类目 1 条确认人读质量。
- 查询库服务**产轴决策**；合法性/评分仍必须用正式场景信封（Phase 1），读出的机制灵感不视为正式合法性。

### Phase 1 LLM 直接产轴

- **objective 分组**：三个主目标共用同一 runtime 与核心，只是评分信封不同（cycle vs kill）。
- **候选结构**（每候选一条轴）：
  - `build`：队伍三人（`109001` 末音固定 + 从其余 8 个 optimization object 中选 2；STARBORN 只算一个对象、每条轴只能选 `199001`/`199002` 一个 source alias），每人一只已准入奇波、一个兼容灵子、五个固定部位装备；套装效果只能由装备派生。
  - `actions`：完整语义动作序列（`public-action`/`switch`/`wait`/kibo `signature` 等），绝对帧或 `after-previous-end` 调度；动作 id 必须来自当前冻结数据库的 `actionMappings`/`controlBindings`。
- **build 来源优先**：从已签收的 35 个 source configs（28 队伍）选取，build 合法性继承权威 pool；LLM 手写 build 必须通过 `m12cOuterBuildService` 的 build 校验（`validateM12cBuildCandidate`），否则整轴不评分。
- **普攻输入**：消费当前 `verifiedNormalAttackInputAuthority`——A1 successor 窗只允许 A2、A2 窗只允许 A3、后续段/技能特殊续段同理；recovery-locked 相位不写普攻。不得注入绕过相位的 fresh A1。
- **场景边界**：`m12c-zero-distance-passive-boss-v1` 不写闪避攻击、极限反击、完美格挡、下落攻击。
- **验证信封一致性**：每条候选必须在**与最终评分完全一致**的场景信封下验证评分（相同 `objectiveContract.classification`、`optimizationQualification.mode`、preset 绑定、场景策略）。fixture/Workbench 宽松信封的 PASS **不能**推导 formal 信封合法——formal 信封会把结构告警升级为硬违规（例：无物理前驱的手写续段仅在 `objectiveContract.classification='primary'` 时报 `attack-input-chain-incomplete` VIOLATED）。探针 contract 只用于机制发现，不用于评分合法性。
- **机制可达性预检（先于产轴）**：投入轮次前，把角色身份机制回溯到 verified 来源（状态事务/场景排除/输入权威窗口），按可达性分派搜索路径：可达 → 手写；仅 generator 可达 → 移交 AI-guided 方案或标注为手写边界；场景排除 → 提前放弃。示例：末音印记/超限经济被「璀璨」门控，其仅有两个来源（极限反击=场景排除、星鸣追击续段=formal 信封手写被拒），预检即可将该机制导向 generator 路径，避免无效轮次。
- **非 formal chase 手写语法**（机制探针/验收用）：`star-skill@T` → 追击输入 `sequenceIndex=1, contextActionId=<star>`（chase 输入窗内）→ 续段 `sequenceIndex=4, chainIdentity=moyin-normal-five-inputs, contextActionId=<chase>`（追击起点+33F）。追击解析为 `10900143` 并施加璀璨；formal 信封下该续段只能走 search generator 的 `specialContinuationCandidates` 消费路径。
- **初始状态**：按 M12-C 冻结合同（角色/奇波 SP、印记、红宝石弹药初值由 run 的 preset 固定，进入 hash；其他资源/状态/Buff/召唤物/冷却固定为 0/未激活；`activeEffects` 属 forbidden preset 字段）。

### Phase 2 核心验证与评分（只用排轴计算核心）

对每条 LLM 轴按需执行（全部只读、确定性、可复现）：

```powershell
# 合法性（schema/authority/occupancy/prepare）
node scripts/run-machine-axis-cli.mjs validate <axis.json>

# 单轴模拟指标（hpDamage/dps/burst/toughness/resource/idle/非可执行动作）
node scripts/run-machine-axis-cli.mjs simulate <axis.json> --output work/llm-axis/<run>/sim.<label>.json

# 循环 DPS（closed cycle proof，两轮闭合）
node scripts/run-machine-axis-cli.mjs cycle <cycle-envelope.json> --objective cycle-dps-no-toughness

# 击杀时间（fastest-kill proof，首次致死 cursor）
node scripts/run-machine-axis-cli.mjs kill <axis.json> --output work/llm-axis/<run>/kill.<label>.json

# 批量（多条轴一次跑完，行级失败隔离）
node scripts/run-machine-axis-cli.mjs batch <batch-envelope.json> --jobs 4 --output work/llm-axis/<run>/batch.json
```

判定纪律：

- **正式分只存在于**：`cycle` 报告 `status=closed`（循环边界 exact-boundary continuation state 一致）；`kill` 报告 killed proof 通过（首次致死完整 cursor）。其余候选只有 `heuristicScore`/模拟指标，**不得冒充正式分**。
- 非法、skipped、unresolved、authority mismatch、特殊续段目标不唯一的轴一律不评分（fail closed）。
- `criticalPolicy`：纯伤害默认 `expected`；含暴击状态效应的命中必须显式 `sampled` + seeds，禁止用 `expected` 冒充确定性。
- 输出都带 `hashes.input/data/trace`，用于跨轮身份比对；同一五指纹内结果可比较，跨数据库一律作废。

### Phase 3 LLM 迭代

- 读上一轮每轴的 `legality.issues`（violation/unresolved codes）、`metrics`（dps/burst/TTK/toughness/资源盈余）、`nonExecutableActions`（skipReason）。
- LLM **手写**下一轮改进轴：换装配、换动作、换帧位、换初始资源；不得调任何优化器参数（本方案无优化器），不得放宽 authority/proof/legality。
- **信封内重验**：任何改进轴都用与评分一致的正式场景信封重验（见 Phase 1 验证信封一致性）；探针结论不直接当作正式合法性。
- 每轮保留轴与其 input/data/trace hash 的对应关系；改任何字段都产生新 hash，旧身份不得复用。
- 依据 `rejectionBreakdown`-style 问题码收敛：`machine-axis-action-not-executable` → 换动作/换帧；`kibo-auto-cast-*` → 判定 stale scope 并 fail closed（不得补猜 cadence）；普攻 phase conflict → 补全 A1→A2→A3 链或合法 reopen；机制在 formal 信封不可达 → 按可达性预检分派（移交 generator 方案或标注边界），不手写绕过。

### Phase 4 汇总与诚实标注

- 汇总表：候选、objective、build 身份、legality（valid/issues）、proof 状态（closed/killed/未证明）、指标（cycle DPS、TTK、burst、toughness）、hashes。
- 榜单标注：
  - `rankingClaim=LLM-authored heuristic Top-N`
  - `formalRankingReady=false`（未做全局最优证明，未枚举全空间）
  - `clientParityReady=false`（runtime-baseline 评分，无客户端一致性证据）
- 明确区分"可作为产品候选"与"已证明全局最优"——LLM 方案永远只输出前者。
- Top-N 保留 cutoff 同分候选；tie 规则先冻结（按 canonical trace hash 稳定排序）。

## 约束

- **无优化器**：本技能禁止 `search`/`run-ai-guided-search`/`m12cOuterSearchService`/`search:ai-local` 路径；候选只能由 LLM 手写。
- **只验证**：核心只读验证与评分；禁止把验证结果改写为"搜索证明"。
- **M12-C 冻结规则**：队伍 28/35、固定培养 profile、初始前台不进入 `buildHash`、STARBORN 单对象单 alias，见 `work/m12-c/STATE.md`。
- **authority**：normal/charged input authority 必须匹配冻结 handoff；机制/package hash 漂移立即停止。
- **consumer 边界**：不运行 release/admission/derived refresh/全量测试；需要建权时停在 `authority-handoff-blocked` 交回 producer。
- **经验**：只读净化 `work/m12-c/search-experience/PLAYBOOK.md` 与 `EXPERIENCE_LEDGER.jsonl`（33 条正向经验，覆盖 authority/指纹/预算/覆盖率/输入权威/场景边界/STARBORN/资源闭合/大招预算/循环边界公式/build 杠杆/验证信封一致/机制可达性预检/非 formal chase 语法/chase 循环闭合配方/追击命中时序/调谐灵子杠杆/大招 SP 循环配方/套装回能事务/kibo 签名手写可达/切换星携轮换约束/切换循环 replay horizon/切换轴帧排序/101010 切换解禁/切换支持角色排序/退场技泄漏分类/稳态暖机初始状态调优/双奇波签名循环/kibo 签名跨切换结算/回能戒全队共享/循环 horizon 相位修复/大招切人双签名循环）；不读旧 run 的 score/rank/轴/checkpoint。新经验按"未来搜索优化方向"撰写（可复用规则 + Use/Never-infer），不记录单次失败。
- **保护项**：`.readonly-ruby-probe.mjs`、untracked evidence、`stash@{0}` 一律不动。
- 全量测试存量失败与本次无关时不顺手修。

## 资源

- [references/verification-commands.md](references/verification-commands.md)：验证命令、信封形状、指标字段解读。
- [references/axis-template.md](references/axis-template.md)：LLM 产轴的最小 contract 模板与 M12-C 冻结规则速查。
- [references/authority-handoff.md](references/authority-handoff.md)：authority producer/consumer 分工与只读复核（同 azpr-m12c-ai-guided-search 约定）。
- [references/search-database.md](references/search-database.md)：建立 human-first 搜索数据库的生成命令、条目规范与校验要求。
- 排轴核心文档：`MACHINE_AXIS_CLI.md`、`work/m12-c/STATE.md`、`PROJECT_MANUAL.md`。
- 对照技能：`azpr-m12c-ai-guided-search`（优化器方案）。
