# 纯 LLM 排轴：产轴模板与 M12-C 冻结规则速查

LLM 直接产出的候选轴 = build（队伍/装配）+ 完整 `actions`。本文给最小可验证模板与必须遵守的产品/机制规则。

## 一、候选轴 JSON 模板（validate/simulate/kill 直接可用）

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
  "scenario": {
    "id": "<run>-<objective>-<candidate>",
    "name": "LLM-authored candidate",
    "fps": 60,
    "durationFrames": 7200,
    "team": [
      {
        "slotId": "slot-1",
        "characterId": 109001,
        "level": 80,
        "initialSp": 0,
        "loadout": { "kiboId": 500001 },
        "cultivation": {}
      }
    ],
    "enemy": {
      "enemyId": 310054,
      "level": 80,
      "hpMultiplier": 1,
      "defenseMultiplier": 1,
      "toughnessMultiplier": 1,
      "initialToughnessRatio": 1,
      "elementDefenseOverrides": {}
    },
    "initialRuntimeState": {
      "kiboEnergyBySlot": [],
      "specialResourcesByActor": []
    },
    "critical": { "policy": "expected", "seed": null },
    "projectile": { "targetDistance": 0, "defaultWillHit": true },
    "target": {
      "hpMode": "infinite",
      "toughnessMode": "disabled",
      "breakMode": "disabled",
      "deathTruncation": "disabled"
    }
  },
  "actions": [
    {
      "id": "c1-wait",
      "owner": { "kind": "system", "slotId": null },
      "intent": { "kind": "wait", "durationFrames": 60 },
      "schedule": { "mode": "absolute", "frame": 0 }
    },
    {
      "id": "c1-a1",
      "owner": { "kind": "actor", "slotId": "slot-1" },
      "intent": {
        "kind": "public-action",
        "publicActionId": 10900101,
        "actionKind": "normal-attack",
        "attackInput": { "sequenceIndex": 1, "groupId": "c1" },
        "level": 1
      },
      "schedule": { "mode": "absolute", "frame": 60 }
    }
  ],
  "metadata": {
    "purpose": "LLM-authored axis for <objective>",
    "participants": ["109001"],
    "llmProvenance": { "sessionId": "...", "iteration": 1, "rationale": "..." }
  }
}
```

完整可运行参考（含三 actor、kibo 大招、switch、charged、sampled 命中）：`fixtures/machine-axis/m12-batch-example.json`、`fixtures/machine-axis/m11-b-three-actor-authority.json`、`fixtures/machine-axis/m12-cycle-dps-example.json`。

## 二、动作 intent 类型速查

| kind | 示例 | 说明 |
| --- | --- | --- |
| `public-action` | `publicActionId: 10300201, actionKind: "normal-attack", attackInput: {sequenceIndex:1..3, groupId}` | 角色公共动作；普攻必须带 `attackInput.sequenceIndex/groupId` 走 normal-input 链 |
| `public-action` + `semanticVariant` | charged-attack 带 `selectorIdentity/selectorKind/publicVariantIndex/chargeTier/mode` | 重击按 charged-input authority（Press/hold/release/rearm；108003 三档 `[0,29)/[29,67)/[67,209)`） |
| `switch` | `intent: {kind:"switch", targetSlotId:"slot-2"}` | 切人 |
| `wait` | `intent: {kind:"wait", durationFrames:60}` | 等待 |
| kibo owner | `owner: {kind:"kibo", slotId:"slot-1"}, intent: {kind:"public-action", publicActionId:50000102, actionKind:"signature"}` | 奇波大招（奇波自主普攻/主动技已移出产品范围，不写） |

动作 id 与 publicActionId 必须来自当前冻结数据库 `actions.json` 的 `actionMappings`/`controlBindings`；不存在或歧义的动作在 `validate` 阶段 fail closed。

## 三、M12-C 冻结规则速查（必须遵守，详见 `work/m12-c/STATE.md`）

- **队伍**：`109001` 末音固定入队；其余两人从 8 个正式 optimization object（101010/102001/103002/107001/107002/108003/112001/STARBORN）中选。队伍共 28 种；STARBORN 只算一个对象，但每条轴只能选 `199001` 或 `199002` 一个 source alias（不混用状态/资源/动作身份）。别名计入后共 35 个 source configs。
- **初始前台**：在动作轴中搜索并进入 `axisHash`，不进入 `teamIdentity/buildHash`；0F 不免费触发星携。
- **装配**：固定培养 profile 下每人一只奇波（43 只已准入）、一个兼容灵子（62）、五个固定部位装备（137，部位 weapon/top/bottom/earring/ring）；套装效果只能由装备派生；跨角色同名 refresh 刷新时长、stack 共享层池、block 拒绝重复且不刷新。非法/未闭合 build 不评分。
- **敌人**：80 级标准 `310054 雷冠牦`（`m12c-zero-distance-passive-boss-v1`）。
- **三目标**：`cycle-dps-no-toughness`、`cycle-dps-with-toughness`、`fastest-kill`，各自输出 Top-N。循环轴可用同一版本化 preset 指定角色/奇波 SP、印记和来源允许的角色专属资源，但必须连续闭环；击杀轴调谐印记固定为 0。
- **可带入资源**（M12-C v1 产品收窄）：角色/奇波 SP 与红宝石弹药两类；其他资源/状态/Buff/召唤物/冷却/pending event 固定 0/未激活。初值由 run preset 固定并进入 hash，不是候选维度。
- **场景排除**：零距离、Boss 不攻击场景不生成闪避攻击、极限反击、完美格挡、下落攻击（这是场景边界，不是全局产品排除）。

## 四、机制 authority 速查

- **normal-input**（`verifiedNormalAttackInputAuthority`，contractHash 必须进入产物）：A1 successor 窗只允许 A2、A2 窗只允许 A3；后续段与技能特殊续段同理；recovery-locked 相位不产普攻。带显式 chain 的 successor 从 installed graph 取唯一 authority segment；歧义/未应用/非法区间 fail closed。
- **charged-input**（`verifiedChargedInputAuthority`）：物理 Press/hold/release/rearm 语义；失败逐 input Update retry、成功清状态、下一次必须 release→repress。不得把 250ms 简化为固定帧数。
- **合击/星携**：同帧星结合击先伤害后清空架势并进入 Break；初始前台 0F 不免费触发星携。
- 权威 hash 以 run 的 authority handoff / `experience-snapshot.json` 冻结值为准；漂移立即停止。

## 五、LLM 迭代检查单（每轮产轴前自检）

1. build 是否来自 35 source configs（或通过 build 合法性校验）？STARBORN 是否只选一个 alias？
2. 每个普攻是否处于合法链位（A1→A2→A3 或已验证的续段/reopen）？有没有 recovery-locked 里的 fresh A1？
3. 重击是否按 charged-input 语义（Press→hold→release→rearm）？
4. 是否包含场景排除动作（dodge-attack/extreme-counter/perfect-guard/plunging-attack）？
5. 循环轴是否两轮闭环（boundary continuation state 一致）？击杀轴是否打到首次致死？
6. 初始资源是否在 preset 允许集合内（SP/红宝石弹药）？
7. objective 是否正确（cycle 用 `cycle` 信封 + objective；kill 用 `kill` 命令）？
8. metadata 是否带 LLM provenance（sessionId/iteration/rationale）？
