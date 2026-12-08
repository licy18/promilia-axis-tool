# 阶段 2 验证报告（Tester，任务 #45af5cc8）

**判定：ready_with_nits**

- 基线：`7fa42dc0` + 当前共享工作树（2A/2B/2C 之后，静树）
- 执行目录：`C:\Codex\AzPr Axis\promilia-axis-tool`
- 全部命令串行执行；未修改任何产品实现代码；未使用 `--write`
- Reviewer #4c5527a7 结论为 `ready with nits`，因此执行全部 6 组检查
- 余项：P2 严格缺证模式仍会把同角色自首次待定起的后续输入标为待定，没有已证时钟恢复边界
  （Reviewer 已记录，本轮未观察到新的失败面）

---

## §1 组合无头 Vitest — PASS

```powershell
npm run test -- --run cnRecoveredAbyssRounds cnCombatCalculations cnKeyFrameInjection `
  cnCollisionAdmission cnOwnFreezeFeedback cnInputControls cnPostCounterNormal cnPlayerSwitchExit `
  cnCombatTimeline cnPetCommandPlanning cnRosterPetCommandPlanning cnPetPassiveBatch `
  cnRecoveredBattleAxis cnOfficialBattleLog
```

| 项目 | 结果 |
|---|---|
| 退出码 | 0 |
| 测试文件 | 14 passed (14) |
| 用例 | **171 passed (171)**，0 失败 |
| 耗时 | 155.59 s（tests 290.54 s） |

2A/2B/2C 专属文件已纳入：`cnRecoveredBattleAxis`(5)、`cnOwnFreezeFeedback`(11)、
`cnOfficialBattleLog`(9)、`cnCollisionAdmission`(10)、`cnKeyFrameInjection`(3)、
`cnInputControls`(1)、`cnPostCounterNormal`(1)、`cnPlayerSwitchExit`(5)。
`cnPetPassiveBatch` 9 项（含新增 Stage 2C 被动正/负门与「公测下拒绝非批量非被动
linkedSkills」）、`cnCombatTimeline` 26 项（含 AfterCrit 25 / BeforeDamage 1 派发）。

日志：`work/cn-open-beta-3217420/abyss-replay/stage2-tester-vitest-targeted.log`

## §2 P1 / P2 复现脚本归零校验 — PASS（两项均已按新合同修复）

复跑 `work/cn-open-beta-3217420/abyss-replay/stage1-tester-p1-repro.mjs`（只读，不写文件），
同一脚本、同一输入，与阶段 1 结果对比：

| 场景 | 阶段 1 | 阶段 2 | 结论 |
|---|---|---|---|
| A 双方缺 `verify_info.source_id` | **绑定 `{750:3}`** | **不绑定** | P1 已修 |
| B 407 缺 / 叶为无关 888 | 不绑定 | 不绑定 | 保持 |
| C 双方存在但互不相关 | 不绑定 | 不绑定 | 保持 |
| D 双方存在且相同 | 绑定 | 绑定 | 保持 |
| E dt = 200 ms | 绑定 | 绑定 | — |
| F dt = 210 ms | **不绑定** | **绑定** | P2 已修（200 ms 硬截止移除） |
| G 双方缺失 + dt = 210 ms | 不绑定 | 不绑定 | 保持 |

- **P1**：`src/domain/cnObservedAbyssDamage.js:61,67` 现在要求 407 与伤害叶双方都有
  `verify_info.source_id`，缺失即 `return false`；`:64–66` 的注释明确「缺 verify_info
  属证据不足，不得仅凭技能三元组绑定」。阶段 1 的 `:46 return true` 兜底已不存在。
- **P2**：`MAX_CONSUME_WINDOW_MS` 常量已删除（当前文件第 7 行仅剩 `MAX_VALID_LAYER`）。
  200 ms 与 210 ms 行为一致，判定改由父实例链（`parentUniqueId`、`related_index`、
  `source_behavior_id`、`verify_source_type`）承担，不再有时间裁断。
  对应新增单测 `jointly validates parentUniqueId and expanded related_index on 407
  wrapper chains and rejects contradictory provenance` 已通过。

## §3 两份深渊战报逐击复算 — PASS（与阶段 1、Reviewer 一致）

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-team-hits.mjs `
  work/cn-open-beta-3217420/abyss-replay/stage2-tester-team-hit-audit.json `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_1.json" `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_2.json"
```

退出码 0，coreBuild 3217420，两份输入 SHA256 与阶段 1 相同。

| 房间 | 全部接触 | 可复算 | 精确 | 差 1 点 | >1 点 | 观测总伤 | 复算总伤 | 差 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 34870 | 662 | 648 | **648** | 0 | 0 | 1,094,698 | 1,094,698 | 0 |
| 34880 | 2487 | 2483 | **2476** | **7** | 0 | 1,488,087 | 1,488,094 | **+7** |

差值分布：34870 `{0: 648}`；34880 `{0: 2476, 1: 7}`。
未复算 14 / 4 笔（共 18）逐笔核对为 `hpDamage=0, hpBefore=0, hpAfterReceipt=0`
（真实死后零扣，审计记 `扣血前的生命或破韧状态未闭合`），正扣 100% 覆盖。
与阶段 1 完全一致，与 Reviewer「648/648 与 2476/2483，剩余 7 笔均差 1」一致。

## §4 216 只奇波全量批量回放 — PASS（与 Reviewer 一致）

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-pet-passives.mjs `
  pet-passives-batch stage2-tester-pet-passives-summary.json --all
```

退出码 0。

| 指标 | 本次 | Reviewer #4c5527a7 | 阶段 1 |
|---|---:|---:|---:|
| totalPets | 216 | 216 | 216 |
| petsWithPassives | 214 | 214 | 214 |
| **loadRejections** | **0** | 0 | 0 |
| **activeRegressions** | **0** | 0 | 0 |
| certifiedPets | **166** | 166 | 148 |
| cleanPets | 163 | — | 142 |
| totalSlots | 236 | 236 | 236 |
| cleanSlots | **183** | 183 | 150 |
| partialVerifiedSlots | **3** | 3 | 10 |
| pendingSlots | **50** | 50 | 76 |
| 主入口 verified / expected | **647 / 648** | 647/648 | 647/648 |
| 未核验槽 | `500609:1` | `500609:1` | `500609:1` |
| 次槽 verified / expected | **195 / 195** | 195/195 | 195/195 |

`mergedPetsWritten = 0`（未加 `--write`，未写生产源；`src/data/generated/cn-pet-sources/`
最新 mtime 仍为 2C 的 19:0x）。

**空选守卫**：不带 `--all` 且无宠物 ID 时

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-pet-passives.mjs pet-passives-batch stage2-tester-empty-guard.json
```

→ **退出码 1**，抛 `请指定 --all 或有效奇波 ID，禁止空跑退出 0`，且未生成汇总文件。
阶段 1 的「静默 0 只 + 退出 0」缺陷已修。

## §5 组合长轴手排复核 — PASS（与 2C 报告逐项一致）

```powershell
node work/cn-open-beta-3217420/abyss-replay/audit-manual-axis.mjs `
  work/cn-open-beta-3217420/abyss-replay/stage2-tester-manual-axis.json `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_1.json" `
  "C:\Users\CORE\Downloads\12071927\战斗复盘_2.json" `
  --full-only --max-inputs=35 --trace-timing --diagnose-segments
```

退出码 0。

| 指标 | 34870 | 34880 |
|---|---:|---:|
| 手排输入总数 | **24** | **290** |
| 连续可排前缀 | **7** | **22** |
| 首个拒绝 | **12660 ms** | **39940 ms** |
| 拒绝类别 | `permission-or-freeze-window-diff` / `input-outside-source-permission-window` | 同左 |
| 待定归属笔数 | **30** | **2467** |
| 后续分段可排前缀 | **[13]** | **[11, 8, 9, 2, 19, 7]** |

与 Reviewer 记录（24/290、前缀 7/22、首拒 12660/39940、待定 30/2467、
后续分段 13 与 11/8/9/2/19/7）以及 `stage2-manual-axis-combined.json` **逐项相同**。

自由重放差距（Reviewer 已记录，本轮复现同样存在，不计为回归）：
34870 前缀 7 输入 观测 20 击 / 16708 对 预测 51 击 / 20404；
34880 前缀 22 输入 观测 47 击 / 33024 对 预测 130 击 / 72701。
34880 首段 `pendingDamage=0`，34870 首段 `pendingDamage=1`。

## §6 生产引用审计与公测构建 — PASS

### 6a `npm run audit:production-imports:check` → 退出码 0

`sourceCodeFileCount 398`、`productionReachableCount 394`、`testOnly 4/4`、
**`unreferencedCount 0`**、**`unexpectedTestOnlyCount 0`**。
`reportMatches: false` 为设计行为（历史报告只是记录，`--assert-clean` 校验本次实际引用图）。

### 6b 公测构建 → 退出码 0

```powershell
npm run build -- --mode cn-boss-public-beta --outDir dist-cn-development
```

- 构建前已删除旧 `dist-cn-development`（1053 文件），确保全新产物。
- `✓ 2150 modules transformed`，`✓ built in 42.90s`，无 error。
- 产物：`index.html` 存在，1053 文件，673.2 MB（`assets/`、`gamedata/`）。
- 仅两类既有警告：Dart Sass `@import` 弃用、chunk > 500 kB 提示。

## §7 环境清洁（供 Inspector 预览）

- 本任务所有 vite 均以 `middlewareMode` 运行，**未监听任何端口**；审计与构建进程均已退出。
- 当前 `3788/3789` 处于 LISTENING，属 **pid 12240 = `windows-qq-codex-bot`**
  （启动于 10:04），与本任务无关、非本任务遗留；`5173/5174/4173/4174/4175` 均空闲。
- `dist-cn-development` 为本次全新构建，可直接用于 1440px / 390px 预览验收。

## §8 未做 / 限制

- 未修改产品实现，未提交、未建 worktree、未合并。
- P2 严格缺证模式限制保留：缺证时同角色后续输入持续待定，本轮未构造出新的反例，
  亦未验证时钟恢复边界（Reviewer 已判定归后续时钟收敛处理）。
- 自由重放的命中/伤害与实录仍有差距（见 §5），属已知余项，不影响轴合法性与构建门禁。
- 全新录制战报仍未验收。
- `500609:1` 槽仍未核验（未入库）。
