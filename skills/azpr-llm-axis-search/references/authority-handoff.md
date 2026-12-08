# M12-C Authority Handoff 快速路径

## 目标

把建权与搜索分离，避免每个搜索任务重复运行 release。

- **authority producer**：在机制、生产代码或准入合同变化时运行 release/admission，签发 handoff。
- **search consumer**：只读复核 handoff，冻结数据库并搜索；永远不自行建权。

## Handoff 最小内容

中央交付精确 descriptor 路径及文件 SHA-256，并至少说明：

- authority scope、签发 HEAD 与 tracked working-tree fingerprint；
- `release:verify` 的 `status=pass`、`mode=executed`、release record ID 与证据路径/hash；
- Formal Search Admission 状态、检查数、blockers、record 路径/hash；
- live normal/charged authority hash；
- mechanism hash、package hash；
- 签发者、签发时间和明确失效条件。

descriptor 可以是当前项目已有的权威记录或中央生成的封套。搜索任务不得自行伪造、补写或“修好”它。

## 只读快速复核

1. 只读确认当前 HEAD、tracked worktree fingerprint 和 descriptor 声明一致。
2. 按交付的精确路径读取 release/admission 记录并复算 SHA-256；不要扫描历史 gate/run 目录。
3. 核验 release PASS/executed、record chain、Admission READY/无 blocker，以及 normal/charged/mechanism/package hashes。
4. 可运行明确、轻量、无写入的 descriptor validator。若 validator 会启动 full test、刷新派生物或重签 acceptance，则禁止运行。
5. 全部一致就直接执行 `scripts/search-fingerprint.mjs current`、冻结数据库和经验快照。

## 失效与复用

| 事件 | search consumer 行为 |
| --- | --- |
| 同一 authority scope 下创建新 run、任务重启、重新写粗轴 | 复用 handoff；不跑 release |
| 数据库 snapshot 改变 | 新冻结目录和 `databaseContentHash`；不验证数据库正确性，不自行跑 release |
| descriptor 缺失、损坏或 hash 不符 | `authority-handoff-blocked`，交回 producer |
| HEAD/生产工作树、normal/charged、mechanism/package 漂移 | BLOCK，交回 producer 判断是否重建 authority |
| 仅搜索 plan/guidance/经验改变 | 新 plan/guidance/experience hash；不跑 release |

数据库变化是否超出既有 authority scope，只能由 producer 的 descriptor policy 判断。search consumer 不得擅自放宽，也不得擅自用 full release“求保险”。

## 搜索线程禁止项

搜索线程不得执行：

- `release:verify` 或任何 release runner；
- `test:trial-release`、全量 Vitest 或全量 production preview；
- 派生报告刷新、acceptance/qualification/binding 重签；
- Gate Ledger 手工 PASS、authority descriptor 改写；
- 因任务重启、新 run、数据库冻结或 resume 复核而重复建权。

确需建权时，搜索线程停止在 `authority-handoff-blocked`，由独立 authority producer 完成；新 handoff 交付后再继续。
