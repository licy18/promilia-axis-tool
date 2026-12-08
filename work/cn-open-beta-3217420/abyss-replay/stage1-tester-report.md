# 阶段 1 验证报告（Tester，任务 #6cd7087f）

结论：**not_ready**。依据是 Reviewer 任务 #5ae373d6 的结论本身（阶段 1 未通过，P1 未关闭），
本次 4 组检查除 P1/P2 相关缺口外全部通过；P1 与 P2 已由本会话独立复现，见「§5 独立复现」。

- 基线：`7fa42dc0` + 当前共享工作树（Builder-Ne / Builder-H 之后，工作树静止）
- 执行目录：`C:\Codex\AzPr Axis\promilia-axis-tool`
- 全部命令串行执行，未并行跑重型测试或构建
- 本次仅读取与运行检查：未修改任何产品实现文件，未向 `src/data/generated/cn-pet-sources/`
  写入（批量审计未加 `--write`，`mergedPetsWritten = 0`）

---

## §1 组合无头 Vitest 回归 — PASS

命令：

```powershell
npm run test -- --run cnRecoveredAbyssRounds cnCombatCalculations cnPetCommandPlanning `
  cnRosterPetCommandPlanning cnPetPassiveBatch cnProtocolAttributes cnCombatTimeline `
  cnObservedSourceReads cnSourceConsumePack
```

| 项目 | 结果 |
|---|---|
| 退出码 | 0 |
| 测试文件 | 9 passed (9) |
| 用例 | 141 passed (141) |
| 耗时 | 76.74 s（tests 122.79 s） |
| 失败 | 0 |

覆盖两位 Builder 报告点名的 4 个文件（`cnRecoveredAbyssRounds` 8、
`cnCombatCalculations` 17、`cnPetCommandPlanning` 14、`cnRosterPetCommandPlanning` 51 = 90 用例）
及其余改动单测（`cnPetPassiveBatch` 7、`cnProtocolAttributes` 3、`cnCombatTimeline` 22、
`cnObservedSourceReads` 10、`cnSourceConsumePack` 9）。
Reviewer 报过的 `cnRecoveredAbyssRounds cnCombatCalculations cnProtocolAttributes cnCombatTimeline`（50/50）
与 `cnPetCommandPlanning cnRosterPetCommandPlanning cnPetPassiveBatch`（72/72）在本工作树上仍成立。

原始日志：`work/cn-open-beta-3217420/abyss-replay/stage1-tester-vitest-targeted.log`

## §2 实战深渊战报逐击复算 — PASS（与 Builder-Ne 一致）

命令：

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-team-hits.mjs `
  work/cn-open-beta-3217420/abyss-replay/stage1-tester-team-hit-audit.json `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_1.json" `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_2.json"
```

退出码 0，coreBuild 3217420。输入 SHA256：`战斗复盘_1.json` =
`0014191bdb928f8c0b07376268f00ad182cbef353c73bcdefe6fbb9ac637e517`，
`战斗复盘_2.json` = `f308b65e94950fe49e888dfc690db2da5fc7fe7a5e99ac0abe9a59050cd2df2c`。

| 房间 | 全部接触 | 可复算 | 精确 | 差 1 点 | >1 点 | 观测总伤 | 复算总伤 | 差 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 34870（增谐） | 662 | 648 | 648 | 0 | 0 | 1,094,698 | 1,094,698 | 0 |
| 34880（增谐） | 2487 | 2483 | 2476 | 7 | 0 | 1,488,087 | 1,488,094 | +7 |

- 34870 全部 648 笔差值分布 `{0: 648}`，逐笔精确。
- 34880 差值分布 `{0: 2476, 1: 7}`；7 笔 `+1` 集中在佩佩 `101008` 同构来源，无 `>1` 偏差。
- 剩余未复算：34870 的 14 笔、34880 的 4 笔，合计 18 笔，逐笔核对均为
  `hpDamage = 0 / hpBefore = 0 / hpAfterReceipt = 0`（真实死后零扣），
  因此不含未复算的正扣；审计记为 `扣血前的生命或破韧状态未闭合`。
  两场均 100% 覆盖正扣。

与 Builder-Ne 最终报告逐项一致（`34870 可复算 648/662、精确 648/648、余 14 笔零扣`；
`34880 可复算 2483/2487、精确 2476/2483、差 1 点 7（佩佩 101008034 +1）、>1 点 0、余 4 笔零扣`）。
与 Reviewer 独立复跑的数字亦一致。

原始输出：`work/cn-open-beta-3217420/abyss-replay/stage1-tester-team-hit-audit.json`

## §3 216 只奇波常规固定被动 / 648 入口回归 — PASS（与 Builder-H 一致）

命令（注意：必须带 `--all`，否则脚本按位置参数取宠物 ID，会得到 0 只）：

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-pet-passives.mjs `
  pet-passives-batch stage1-tester-pet-passives-summary.json --all
```

退出码 0。汇总与 Builder-H 的 `stage1-pet-passives-summary.json` 逐项一致：

| 指标 | 本次 | Builder-H |
|---|---:|---:|
| totalPets | 216 | 216 |
| petsWithPassives | 214 | 214 |
| petsWithoutPassives | 500815, 500816 | 500815, 500816 |
| baselineLoadFailures | 0 | 0 |
| **loadRejections** | **0** | 0 |
| allSlotsStartedPets | 216 | 216 |
| cleanPets | 142 | 142 |
| certifiedPets | 148 | 148 |
| **activeRegressions** | **0** | 0 |
| expectedPrimaryActiveEntries | 648 | 648 |
| verifiedPrimaryActiveEntries | 647 | 647 |
| unverifiedPrimaryActiveSlots | 500609:1 | 500609:1 |
| expectedSlot2Entries / verifiedSlot2Entries | 195 / 195 | 195 / 195 |
| totalSlots | 236 | 236 |
| cleanSlots / partialVerifiedSlots / pendingSlots | 150 / 10 / 76 | 150 / 10 / 76 |
| mergedPetsWritten | 0（未加 `--write`） | 148 |
| rolledBackPets | 0 | 5 |

结论：0 装载拒绝、0 既有动作回归；648 主入口中仅 `500609:1` 未核验（与 Reviewer 一致，
该槽未入库）；次槽 195/195 全部核验。合并物种数 148 只（认证），槽位总数 236，
与 Reviewer 的「148 只 / 154 认证槽 / 41 技能 + 既有 500537 两槽」口径相容。

证据：`work/cn-open-beta-3217420/abyss-replay/stage1-tester-pet-passives-summary.json`、
`stage1-tester-pet-passives.log`

## §4 生产引用与公测构建门禁 — PASS

### 4a `npm run audit:production-imports:check` → 退出码 0

| 指标 | 值 |
|---|---:|
| sourceCodeFileCount | 398 |
| productionReachableCount | 394 |
| testOnlyCount / allowedTestOnlyCount | 4 / 4 |
| **unexpectedTestOnlyCount** | **0** |
| **unreferencedCount** | **0** |

`reportMatches: false` 是设计行为（`scripts/audit-production-imports.mjs:111–119`：历史报告
只是记录，不是准入凭证；`--assert-clean` 校验本次实际引用图），不构成失败。

### 4b `npm run build -- --mode cn-boss-public-beta --outDir dist-cn-development` → 退出码 0

- `✓ 2150 modules transformed`，`✓ built in 38.63s`，无 error。
- 仅有两类既有警告，均非失败：Dart Sass `@import` 弃用（`src/styles/index.scss:2,4`）、
  chunk > 500 kB 提示（本项目内部里程碑记录超限，不据此压包）。

日志：`work/cn-open-beta-3217420/abyss-replay/stage1-tester-build.log`、
`stage1-tester-production-imports.log`

---

## §5 独立复现（只读诊断，支撑 not_ready）

脚本：`work/cn-open-beta-3217420/abyss-replay/stage1-tester-p1-repro.mjs`（不写任何文件）。
构造方式：407 打开消费窗（line 10）并在同包内让 750 掉 3 层；随后**另一包**（line 40）
出现同技能的 796 伤害叶，再调用生产入口 `selectCnObservedAbyssContacts`。

| 场景 | 407 `verify_info.source_id` | 796 `verify_info.source_id` | 结果 |
|---|---|---|---|
| A 双方均缺验证来源 | 缺失 | 缺失 | **绑定 `{750: 3}`** ← P1 |
| B 407 缺失、叶为无关 888 | 缺失 | 888 | 不绑定 |
| C 双方均存在但互不相关 | 101010210 | 888 | 不绑定 |
| D 双方存在且相同 | 101010210 | 101010210 | 绑定 `{750: 3}` |
| E dt = 200 ms | 101010210 | 101010210 | 绑定 |
| F dt = 210 ms | 101010210 | 101010210 | 不绑定 ← P2 硬截止 |
| G 双方缺失 + dt = 210 ms | 缺失 | 缺失 | 不绑定 |

- **P1 确认**：`src/domain/cnObservedAbyssDamage.js:27–46` 在 `winVerify == null &&
  hitVerify == null` 时越过 `:38–45` 全部校验，直接 `return true`（`:46`），
  仅凭 `fromType/fromParams/skillIndex` 三元组即把 407 的扣层计数交给另一包的同技能伤害叶。
  场景 A 与 B/C 的对比说明：这条通路**只**在双方都缺原生验证来源时成立，
  即 Reviewer 所述「证据不足时仍绑定 407 消耗」，可由生产入口稳定复现。
- **P2 确认**：`MAX_CONSUME_WINDOW_MS = 200`（`:8`）为硬截止；dt 恰为 200 ms 绑定、
  210 ms 拒绝，且该区间内没有任何新的施放/移除回执参与判定。这与「应以原生实例、
  结束回执和包序界定窗口」的审查意见冲突，属可测的行为边界，不是文档差异。

## §6 未做 / 未验证

- 未修改任何产品实现代码，未提交、未建 worktree、未合并。
- 未复跑 `cnPetPassiveBatch` 之外的奇波运行时全量（Reviewer 已用生产 Worker 单独核实
  500117 / 500118 / 500753 两种定时形态；本会话以 §3 的批量统计与 §1 的单测覆盖为准）。
- 未核验 `500609:1` 槽（审计明示未核验，未入库）。
- P1 的另一半表述——「字段齐全但包装节点关联编号与 407 不同时只比较配置 ID」——
  本会话未构造出能与场景 D 区分的独立反例；该点按 Reviewer 原结论保留为设计层缺口，
  不作已复现也不作已排除。
- 全新录制战报仍未验收（Reviewer 同此结论）。
