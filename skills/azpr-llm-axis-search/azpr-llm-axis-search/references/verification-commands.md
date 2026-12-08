# 纯 LLM 排轴：验证命令与指标解读

排轴计算核心 = Machine Axis canonical headless core。CLI 入口：

```powershell
node scripts/run-machine-axis-cli.mjs <command> [input.json|-] [--options]
# npm 快捷入口：npm run machine-axis -- <command> ...
```

输入可以是文件路径或 `-`（stdin）。`--format jsonl` 逐行读/写多条。Machine JSON 只写 stdout 或 `--output`；诊断写 stderr。所有输出带 `hashes.input/data/trace`（canonical 身份，跨轮比对用）。

## 命令总览

| 命令 | 用途 | 输入 | 关键输出 |
| --- | --- | --- | --- |
| `catalog` | 动作目录清单 | 无 | 可用动作/控制绑定 |
| `validate` | 合法性（schema/authority/occupancy/prepare） | 裸 `AzPrMachineAxis` contract | `valid`、`issues[]`、`warnings[]` |
| `simulate` | 单轴模拟指标 | 裸 contract | `metrics`、`contributions`、`legality`、`hashes` |
| `batch` | 多轴批量（行级失败隔离） | batch envelope | 每 run 的 metrics/legality/hashes |
| `cycle` | 循环 DPS（closed proof） | cycle envelope | `status=closed` 时才有正式 cycle DPS |
| `kill` | 击杀时间（killed proof） | 裸 contract 或 kill envelope | 首次致死 frame/时间 |
| `compare` / `explain` | 对照 / 单动作解释 | contract | 差异 / 因果序列 |

**本技能只用以上命令的"验证+评分"路径；禁止 `search` 命令（那是优化器 beam 搜索）。**

## 信封形状

### 裸轴 contract（validate / simulate）

```json
{
  "schemaVersion": 1,
  "contractName": "AzPrMachineAxis",
  "kind": "azpr-machine-axis",
  "dataIdentity": {
    "verifiedMechanicsPackageId": "azpr-tc-2026-07-18",
    "verifiedMechanicsPackageHash": "04794a7c3de2ddc5bfea9ba2808e33241494c228c7428ba838777486ce305216",
    "mechanicsProfileId": "azpr-three-value-verified-tc-20260718",
    "mechanicsProfileVersion": 1
  },
  "scenario": { "id": "...", "name": "...", "fps": 60, "durationFrames": 7200,
    "team": [ { "slotId": "slot-1", "characterId": 109001, "level": 80, "initialSp": 0, "loadout": { "kiboId": 500001 }, "cultivation": {} }, ... ],
    "enemy": { "enemyId": 310054, "level": 80, "hpMultiplier": 1, "defenseMultiplier": 1, "toughnessMultiplier": 1, "initialToughnessRatio": 1, "elementDefenseOverrides": {} },
    "initialRuntimeState": { "kiboEnergyBySlot": [...], "specialResourcesByActor": [...] },
    "critical": { "policy": "expected", "seed": null },
    "projectile": { "targetDistance": 0, "defaultWillHit": true },
    "target": { "hpMode": "infinite", "toughnessMode": "disabled", "breakMode": "disabled", "deathTruncation": "disabled" }
  },
  "actions": [ { "id": "...", "owner": { "kind": "actor", "slotId": "slot-1" },
    "intent": { "kind": "public-action", "publicActionId": 10900101, "actionKind": "normal-attack", "attackInput": { "sequenceIndex": 1, "groupId": "g1" }, "level": 1 },
    "schedule": { "mode": "absolute", "frame": 0 } } ],
  "metadata": { "purpose": "...", "participants": ["109001"] }
}
```

### cycle 信封（`cycle` 命令）

```json
{
  "kind": "azpr-machine-axis-cycle-dps",
  "contract": { "...裸轴 contract，actions 为两轮循环..." },
  "loop": { "startFrame": 60, "endFrame": 360 },
  "options": { "criticalPolicy": "expected" },
  "metadata": { "label": "candidate-01" }
}
```

- `loop.startFrame/endFrame` 定义循环边界；必须连续两轮闭合（exact-boundary continuation state 一致）才有正式 cycle DPS。
- CLI：`node scripts/run-machine-axis-cli.mjs cycle <env>.json --objective cycle-dps-no-toughness`（`cycle-dps-with-toughness` 同理；不加 `--objective` 时用信封/默认）。
- `service.evaluateCycle` 信封见 `src/machine-axis/machineAxisService.js`；单测参考 `src/__tests__/machine-axis/machineAxisCycleEvaluator.test.js`、fixture `fixtures/machine-axis/m12-cycle-dps-example.json`。

### kill 信封（`kill` 命令）

```json
{
  "kind": "azpr-machine-axis-fastest-kill",
  "contractName": "AzPrMachineAxisFastestKill",
  "contract": { "...裸轴 contract，且 scenario.enemy.profile 已注入..." },
  "options": { "criticalPolicy": "expected" }
}
```

- **必须用信封**：`node scripts/run-machine-axis-cli.mjs kill <kill-envelope>.json --output kill.json`。裸 `AzPrMachineAxis` contract 直接传入会报 `machine-axis-fastest-kill-contract-name-unsupported`（CLI 不会自动包信封）。
- **必须注入权威敌人档案**：`contract.scenario.enemy.profile` 必须是权威 310054 Lv80 档案（`createMachineAxisEnemyProfile` 结构：`attributes.maxHp/physicalDefense/magicalDefense/maxToughness/elementDefenses` + `breakRules` + `source.status=authoritative-resolved`、`kind=enemy-level-pipeline`），来源只能是 enemy-level pipeline（`resolveEnemyLevelStats` + enemy_pack + 模板系数）或 `m12cOuterSearchService` 的 research 派生路径；**禁止 LLM 手写/估算档案**。缺失时 `machine-axis-enemy-profile-object-required` / `machine-axis-enemy-profile-property-required` fail closed。
- 正式击杀时间 = 首次致死完整 cursor（`machineAxisKillEvaluator.js`）；致死后的 HP/韧性结算仅诊断（`machine-axis-fastest-kill-post-death-settlement-ignored`），不影响 TTK。
- 未证明致死则 fail closed，不输出正式 TTK。
- 参考测试信封：`src/__tests__/machine-axis/machineAxisKillEvaluator.test.js` 的 `createResolvedProfile()`。

### batch 信封（`batch` 命令）

```json
{
  "kind": "azpr-machine-axis-batch",
  "runs": [
    { "label": "candidate-01", "axis": { "...裸轴 contract..." }, "options": { "criticalPolicy": "expected" } },
    { "label": "candidate-02", "axis": { "...裸轴 contract..." }, "seeds": ["s1", "s2"] }
  ]
}
```

- `batch` 对每条轴独立 `simulate`，行级失败不中断其他轴；`--jobs N` 并发。
- run 级 `options.criticalPolicy/seeds/burstWindowMs` 可缩写为直接键；CLI 覆盖优先于 per-run options。
- batch 报告是单个 JSON 文档，不支持 `--format jsonl`。

## 指标字段解读（simulate / batch 每 run）

- `metrics.hpDamage` / `metrics.dps`：场景声明时长内的总伤害 / DPS（注意：**不是** cycle DPS；cycle 正式值只来自 `cycle` 命令）。
- `metrics.toughnessDamage` / `netToughnessDamage`：韧性伤害与净值。
- `metrics.burst`：最佳滑动窗口总伤害（`burstWindowMs` 默认 10000ms）、起止 ms、命中数与分角色伤害。
- `metrics.resourceSurplus`：各 actor 最终 SP、各奇波最终能量、初值/增量；`selfEnergyDelta`。
- `metrics.idle`：队伍与分角色 busy/idle 时间（由已执行动作占用派生）。
- `metrics.nonExecutableActions`：无法执行动作及 `skipReason`、`violationCodes`、`unresolvedCodes`；`unresolvedActionCount`。
- `contributions.byActor` / `byAction` / `byHit`：命中行以 `actionId|hitIdentity` 键控。
- `legality`：`valid`、issues、warnings、classification、invalid action count。
- `hashes.input/data/trace`：canonical 身份（复现与跨轮比对）。

## 判定纪律

- **正式分**只认 `cycle` 的 `status=closed` 与 `kill` 的 killed proof；其余只有启发/模拟值，不得冒充。
- `criticalPolicy=expected` 只用于纯伤害确定性命中；含暴击状态效应的命中必须 `sampled` + 显式 seeds（`--seeds`/per-run `seeds`），否则拒绝。
- `--critical-policy`/`--seed(s)` 属于显式输入覆盖，会改变 canonical input hash。
- 非法 / skipped / unresolved / authority mismatch / 特殊续段目标不唯一的轴：不评分，直接记入问题表。

## 数据来源

- 动作/控制绑定：`src/data/database/actions.json`（`actionMappings`、`controlBindings`、`actionVariantControlBindings`）。
- 角色/奇波/装备/灵子/敌人：`src/data/database/` 各表；已准入清单见 `reports/m12/m12-b3-binding-matrix.json`（9 对象 / 43 奇波 / 62 灵子 / 137 装备 / 12 套装）。
- 35 source configs / 28 队伍：外层 build 池 `m12cOuterBuildService.pool()`（poolHash 以 run 的 `experience-snapshot.json` 冻结值为准）。
- 场景/初始状态冻结：`work/m12-c/STATE.md`（M12-C 冻结规则）与 run 的 preset。
