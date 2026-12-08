# 建立 LLM 搜索数据库（human-first 规则）

每个搜索 run 在产轴前先建立自己的查询数据库。**核心原则：LLM 首先读人类可读文本条目（技能描述、机制一句话、风味），机器字段（帧/命中/属性/两档值）只作佐证**——像玩家读技能说明一样思考装配与排轴，而不是盯 raw 数值表。

## 生成命令（run 目录参数化）

```powershell
# 1. build pool dump（35 source configs + 9 对象 loadout 域）
node scripts/run-machine-axis-cli.mjs m12c-outer-pool --output <runDir>/build-pool-dump.json
#    转 legacy 形态（sourceConfigs + loadoutDomains，供生成脚本复用）
node <runDir>/scripts/convert-pool-dump.mjs

# 2. catalog dump（179 publicActions：帧/命中/链段/link 窗口）
node scripts/run-machine-axis-cli.mjs catalog --output <runDir>/catalog-dump.json

# 3. human-first 查询库（角色技能卡 / characterBuildGuide / 装备 / 灵子 / 奇波 / 套装 / spIndex）
node scripts/llm-axis-build-search-database.mjs <runDir>
#    输出：<runDir>/equipment-db/equipment-db.json（schemaVersion 2）+ README.md
```

依赖：`<runDir>/build-pool-dump.legacy.json` 与 `<runDir>/catalog-dump.json`；生成脚本从仓库数据源（`src/data/database/*`、`src/data/generated/*`）聚合，全部只读。

## Human-first 条目规范（每个条目必须）

### 1. 角色（`characters[]` + `characterBuildGuide[]`）

- `skills[]`：按类别分组（普攻/重击/闪击/跃击、星鸣技、星决技、星携技、星携被动），每条含：
  - `name` + `category` + `spCost`/`cooldownMs`
  - `description`：**人类语言完整描述，`{0}..{N}` 模板必须用 `level.values` 填充**（如"造成 760% 攻击力的多段雷属性物理伤害"）
  - `damageMultipliers` 作佐证
- `actionFacts[]`：机器事实（帧/命中/普攻链段/link 窗口），仅作交叉验证
- `characterBuildGuide[]`：每对象 = 技能说明 + 可选灵子/奇波/装备（各带 humanSummary 一句话）——**排 build 首选入口**

### 2. 装备（`equipment[]`）

- `humanSummary`：`【名】部位 · 稀有度 · 套装。主属性：…。副词条：…。`（人类可读主字段）
- 两档值（`353,433` / `4.7%,15.2%`）→ `353 → 433`（低档→高档），并标注"推测为基础/满强化"
- `mainAttributesHuman`/`subAttributesHuman` 保留人读形式；`mainAttributes`/`subAttributes` raw 作佐证
- `setName`：套装名映射（set-1..6 = 森彩灵蝶/寒翼/狂鬃/荒角/雷闪/泣影，由装备名前缀推断，标注仅供参考）

### 3. 灵子（`soulEssences[]`）

- `humanSummary`：`【名】稀有度[职业]。80级属性：攻击X，攻击+Y%，生命Z。效果：<技能描述>。`
- `level80Stats` 取"80级"档；`skill.description` 与 `maxRankDescription` 均保留

### 4. 奇波（`kibos[]`）

- `humanSummary`：`【名】元素属性奇波。被动：<traits 描述>。奇波特技「名」：<描述>。合击「名」：<描述>。`
- traits 逐条带名称+描述；skills 保留全部 kind（signature/normal-attack/active/break）
- 标点清理：描述尾部重复的 `。。`/`。；` 归一

### 5. 套装（`setSkills[]`）

- `effectNames` 人类可读效果名 + `spRecovery` 事务（direct-sp 回复量/类型）+ `triggerEvent`/`triggerIntervalMs`
- **4 件套效果是触发驱动且无名字字段**：必须从 `src/data/generated/dynamic-loadout-effect-mechanics.json` 的 set-skill 记录派生——`trigger[]`（事件/间隔/技能类型条件，数组形态）、`resourceTransactions[]`（如 set-1-4 的 星鸣技前回复 16 星决蓄能）、`vitalChanges[]`（如全队回复 4% 最大生命）。转换器必须数组感知遍历，且不得把 `resourceTransactions`/`trigger` 当对象取字段。
- 已修复的转换规则（2026-08-17）：2 件套名字来自 `persistentRoot` 属性效果节点；4 件套 `humanSummary` 由「触发事件+技能类型+间隔+SP 事务+回血」派生；缺失即视为转换缺陷。set-1（森彩灵蝶/蝶影）= 4 件套回能 16 星决蓄能/次（12s 间隔，施放星鸣技前），其余套装 4 件套为战斗触发类（Before/AfterDamage/AfterHeal/AfterReceiveDamage），无 SP 事务。

### 6. 索引（`spIndex[]`）

- 含 SP/能量/充能/回复 关键词的条目索引（装备属性、套装、奇波技能、灵子、角色技能），跨表查询用

## 校验要求

- 每个条目必须有 `humanSummary`（或等价人类描述主字段）；缺失即条目不合格
- 描述模板必须填充数值（`{0}` 不得残留）；未填充视为生成缺陷
- 生成后用 `node -e` 抽样打印 2-3 条角色技能卡 + 1 条奇波/灵子/装备 humanSummary，人工确认"人类可读、无残留模板、标点干净"
- 跨 run 一致性：同一五指纹下结果可比；数据库变化产生新 `databaseContentHash`，旧 run 查询库不跨数据库复用

## 与验证信封的关系

查询数据库服务于**产轴决策**（读描述 → 想机制组合 → 手写轴）；**合法性/评分必须用正式场景信封**（见 SKILL.md Phase 1 验证信封一致性与机制可达性预检）。读出的机制灵感只作为候选方向，不视为正式合法性。
