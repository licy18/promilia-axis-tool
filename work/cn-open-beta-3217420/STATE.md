# 国服公测 3217420 排轴迁移

目标是让无头计算核心与原 Workbench 共用国服公测来源，在原 5186 验收实际编排、保存恢复与计算。沿用固定 Boss 的已确认参考场景。旧草稿按原来源恢复。

2026-12-17 14:30，完成 **Endaxis 级实时拖动与容错部分结算 · P1（同核大提速与 `≤256 KiB` 轻量编辑通道）**全线交付并热切上线（`5186` 入口 `index-B32lt-7P.js`）：① **编译期去重与切人检查点缓存修复（P1-A）**：修复 `expandCnTeamInputs.js` 批量推进漏记中间输入导致检查点永不命中的 Bug，新增 `cnCompileCheckpoints.js` 复用单人末输入前及队伍末批次编译前缀与不可变静态定义（`compileCnProject.js` / `expandCnPostCounterInputs.js` / `expandCnBridgeSuccessors.js`），30s 夏儿单人前缀预演 `13→2` 次、静态编译 `14→2` 次，三人满配前缀预演 `39→3` 次、静态编译 `16→0` 次，冷暖与防撞反例全等；② **跳过交互全树 FNV 指纹与无损极速回执 `edit-fast`（P1-B）**：`canonicalHeadlessCombatCore.js` 新增显式 opt-in `skipCanonicalHashes`（编辑省去 `443 / 2,710ms` FNV-1a 哈希，默认 `strict`、正式战报弹窗与深渊实录保留完整五项原指纹），`cnHeadlessResultReport.js` + `cnEditOverlayProjection.js` + `cnPlanningWorkerRuntime.js` + `cnHeadlessWorker.js` + `cnHeadlessWorkerClient.js` 新增无损轻线包 `resultMode: 'edit-fast'`（30s A `8.15 MiB → 91 KiB` / B `12.04 MiB → 217 KiB`，Edge 克隆 `32.8→0.6ms` / `48.9→1.3ms`，端到端热态移末 R 实测真实 Edge **A `1,222.9 → 216.8ms`（~5.6×）/ B `14,324.1 → 1,170.6ms`（~12.2×）**，且与 `full` 六轨逐字段一致、严格/编辑/快报缓存完全隔离）。验证：Reviewer-2（`#78499de1` `ready_with_nits`，首轮 `#459f7d22` 闭环正式战报弹窗指纹隔离，A/B 整份 strict JSON `Buffer.equals=true`）与 Tester（`#200cecef` `ready`，89 套 `1,188/1,188` + 旧版 `1/1` + 双静态门禁 `461/457/4/0/0`&`7/7` + 四场 5,761 逐击 `Buffer.equals=true` `5DC00852…F49A` + 公测构建暗夜 CSS 根泄漏 `0` + `5186` 冒烟 `0` 报错）全线通过。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-17 10:17，完成 **Endaxis 级实时拖动与容错部分结算 · P0（容错部分结算与冲突原地诊断）**全线交付并热切上线（`5186` 入口 `index-Wbkdn6hF.js`）：① **后端 `policy: 'edit-partial-v1'` 容错部分结算与只读 `cn-edit-overlay` 投影**：新增 `cnActionRejection.js` 与 `cnEditOverlayProjection.js`，覆盖 CD 未好、SP 不足、切人冷却、非前台、许可窗、同刻、同帧待证、奇波 Q/F 与草稿预检全 7+1 类违例，保留精确剩余 CD / 差额 SP / 下次许可元数据，自动排除违例根动作并以严格核心收敛剩余合法子集（全拒绝仍输出真实空轴基线；真核心异常不降格；默认 `strict`、正式导出与四场 5,761 笔深渊逐击完全隔离且 SHA-256 逐字节一致）；② **前端不清空状态机与原地红/琥珀诊断闭环**：`cnHeadlessWorkerClient.js` 按 `policy` 隔离缓存且部分回执绝不污染 strict 缓存；`cnWorkbenchStateHelpers.js` 与 `Workbench.vue` 在撞 CD / 0 SP / 许可不符时保持其余合法动作的 Buff、印记、CD 条、停表幕布、SP 与敌方韧性曲线照常渲染，严格锁定完整战报/DAG/正式 PNG 并在修正违例后自动恢复严格战报；`TimelineGridPreview.vue` 对违例/待证动作块原地标朱红/琥珀框与角标（窄块 `1.25×` 预留 `padding: 0 17px 0 3px`，实测净距 `14.50px` 零交叠）；`CnResultStrip.vue` 展示可点击「部分结算 · N 项待修正」定位按钮；`CnSelectionDamageDetail.vue` 展示结构化中文诊断卡（零 `damageAttribution` 源码词、0 SP 精度去重、未生效显示 `起点 ... · 未生效`、手动/自动重算脚注准确分流）。验证：Reviewer-2（`#7ea28771` 联合复审）、Leader（R2 3 项 Nit 全量 diff 复核）、Tester（`#2c0567dc` 60 套 `993/993` + `#23927439` R2 5 套 `198/198` + 旧版 `1/1` + 双门禁 `460/456/4/0/0`&`7/7` + 四场 5,761 逐击 `Buffer.equals=true` + 暗夜 CSS 根泄漏 `0` + `5186` 冒烟 `0` 报错）与 Inspector（R1 8 PNG + R2 `#92c5b095` 7 PNG 双屏双主题 SHA-256 零偏差）全线 **`ready`**。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-16 22:10，完成全 23 角色衔接/形态/核心 Buff 整改 · **T2 收官批次 + 体验收口补丁**全线交付并热切上线（`5186` 入口 `index-BTlqFEQO.js`）：① **T2 全 23 角色收官**：完成最后 7 角色（米砂/阿比/末音/法兰塔/艾妮丝/双星临者）全 5 向目录、全 **23/23 角色空轴 + 69/69 `H/E/R` 0ms 静态整段普攻**（点击与库拖共用 0ms/0 Worker 计划、单步撤销、修芃芃开场 P1 门控）、3 角色纯只读专属资源胶囊与曲线（`editableInitial: false`：红宝石弹药 `0–12`、西芙莉雅风语 `0–10` 保序 `16.46s` `9→10→0`、法兰塔 1+ 弦追击 `0–6` 且 0 弦隐藏，小玉可编辑零回归）、艾妮丝 R 合并「持续治疗与回能」（隐藏 `126` 与队友镜像）、双星临者同队分段「辉映」与 DAG 唯一回指定位、最后 7 角色 13 个实发形态清占位，并顺修 12-12 陈旧 `title` 单测 `cnLaneHeaderAndEnemyCard.test.js`；② **伤害详情账本逐乘区 `×1.xxx` 与 11 类原生公式真实 `技能倍率` 透出 + 夏儿 `109002438` 语义清晰化**：`cnCombatCalculations.js` 乘法步骤记录真实 float32 `factor`（裁剪步骤不伪造 `×`），`cnCombatTimelineAdapter.js` 沿原生后缀公式 AST 符号提取全 23 角色 11 类伤害公式真实倍率（百分比/整数万分比，固定值/非线性诚实报 `not-applicable`，零 `base/atk` 反推），`CnHitDamageLedger.vue` 双主题区分生效强调倍率（如 `×1.004`）与中性 `×1.000`（AA `≥5.63:1 / 6.11:1`，暗夜根泄漏 `0`）；夏儿 `109002438` 更名「投枪引爆提高」并标明需 8 秒内消费 2 枚水/光印记引爆 hit3；③ **纯两动作衔接架构简化（去耦 CD/SP）与全 23 角色 313 形态目录刷新**：`cnStaticHandoffCatalog.js`、`cnPlanningTimeline.js`、`CnSelectionDamageDetail.vue` 与 `cnHandoffGuides.js` + `cnHandoffProbe.js` 同步作用域（仅对探测合成后继 ID 放行 CD/SP/切人冷却/奇波 Q 门槛，正式战斗模拟零变更）彻底将 `earliest`/`safe`/`effectSafe` 还原为纯粹两动作关系，全目录 23 角色 313 形态 1,444 条 `verified`，**`safeDeltaMs > naturalStopDeltaMs`、`handoff-insufficient-sp`、`compound-successor-unmeasured`、`damage-evidence-unbound` 四项缺陷全清零**，夏儿 0/6 弦第 1–3 次投枪 `→ E/R` 稳定给出纯两动作 `◆` 磁吸点（0 弦 `15.90s` / 6 弦 `18.98s`，0 SP 下夏儿 `4.62s` 与红宝石 `✦ 0.54s` 均 0 Worker 精准吸附），并补齐切人前驱原生命中/自然停点采样（小玉强化二普 `7020→7980ms`）。验证：Reviewer-2 T2 三路（`#0322b3b6`/`#9367254c`/`#a665ca01`）与补丁联合复审（`#2700d27d`）全 **`ready`**；Tester（`#c639b693` `ready`）49 套 **856/856** + 旧版 `1/1` + 双静态门禁 `0/0`&`7/7` + 四场深渊 **5,761** 逐击既有字段严格守恒零伤害漂移（仅新增 27,115 个 float32 `factor` 只读字段）+ 公测构建与 `5186` 冒烟 `0` 报错；Inspector T2（`#d2a95b01` 12 PNG）与收口补丁（`#dee962a1` 9 PNG）双屏双主题真实 Edge 实拍全 **`ready`**（0 阻断、0 Nit、SHA-256 零偏差）。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-16 15:30，完成全 23 角色衔接/形态/核心 Buff 整改 · **T1 批次**全线交付并热切上线（`5186` 入口 `index-DjgbXs9F.js`）：① **T1-A 通用道具/召唤稳定身份与 `✦ 保效果`**：泛化 `cnSharedBulletRuntime.js` + `cnActionCompletions.js` 层级身份清零全部 27 条 `damage-evidence-unbound`（寒悠悠/兰香子/璐璐卡离手截尾生效），新增独立 `preservedEffects` / `effectSafe` 保效果契约（红宝石 `H→E/R 540ms`、枫糖 `E→R 920ms` 共 10 条，0 SP 反例不吸附），忒拉拉切原生 Lv.100 面板复现 `10/1`（`+3420ms`）；② **T1-B1 8+1 核心 Buff、DAG 清占位、满蓄按键线与蓄力预设模块**：开放佩佩 `038`/兰香子 `086`/莉莉 `421`（切人继承）/红宝石 `047+283`/西芙莉雅 `006` 只读风语/忒拉拉 `191`/米蒂 `118+170` 去重/末音 `270`/枫糖 `300`；`cnHitProvenanceProjection.js` 清洗全 11 角色 `Skill*` 与夏儿 `重击 未蓄力`（准确显 `勇毅投枪`/`重击`，A–F 守恒零回归）；`projectTimelineOperationInputs.js` 接入自动满蓄真实时长线（夏儿 `1.56s ↔ 0.12s`）；新增 `cnChargeTierPresets.js`（4 角色 13 条原生蓄力预设）；③ **T1-B2 夏儿全 5 向与 7 角色目录**：补齐夏儿全部 42 条复合重击缺失的 `H/E/R/切人` 后继（第二投枪接 `R` 精准截尾 `2.82s/3.86s` & `◆ 10.26s/12.32s`）及 7 角色蓄力分键目录（T1 合计刷新 14 角色至 293 条，其余 9 角色 94 条逐字节未动，全目录 `compound-successor-unmeasured: 154→0`，P95 `0.11ms`）；④ **T1-C 前端适配**：钴蓝 `✦ 保效果最佳衔接` 标尺与五类状态区分、底栏+右栏双向同步多档蓄力快捷芯片（修切档旧 full 覆盖、Undo/Redo、0ms 切宽 0 Worker）、8+1 核心 Buff 前两行优先显轨（对比 `≥14:1`、莉莉切人继承署名 `莉莉`）。验证：Reviewer-2 四路复审（`#1485958c`/`#7e351cd3`/`#9dcf2cad`/`#0051ef06`）、Tester（`#cfea097f` 41 套 `748/748` + 旧版 `1/1` + 双门禁 `0/0`&`7/7` + 四场 5,761 逐击 `153AC85A…` 逐字节一致 + 暗夜根污染 `0` 条 + `5186` 13/13 字节一致冒烟 `0` 报错）与 Inspector（`#dc18e851` 双主题 14 PNG SHA-256 零偏差）全线 **`ready`**。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-16 09:05，完成全 23 角色衔接/形态/核心 Buff 整改 · **T0 批次**全线交付并热切上线（`5186` 入口 `index-CzjFWsqP.js`）：① **T0-A 核心止血**：修复 `cnNativeLayerState.js:3236` 未声明 `sharedShieldOrdinal`（卡塔露 `108005` `R→切→切回` 共享盾正确转移余量 `356` 并原时 `27140ms` 到期），修复 `expandCnTeamInputs.js` 米蒂/诺诺 `20/40ms` 早切不收敛（卡塔露默认 H `20ms` 同帧松手明确报顺序待证）；② **T0-B 夏儿复合重击、声明式核心 Buff 注册表与去 `formIndex===1` 误标**：局部刷新 `cn3217420HandoffCatalog.json` 夏儿子集（9→51 条，其余 22 角色 189 条逐字节未动，`--check` 退出 0），裸 H `+2040/3520ms`、短放 120ms `+600/2080ms`、0 弦 `E/R/A6→41/1` `+3400/5840ms`、1–6 弦→`41/2` `+4420/6120ms`，裸 H→E/R `+1560ms` 保持诚实 `candidate` 且 `snapEligible:false`；新增 `cnCoreBuffRegistry.js` 开放夏儿「勇毅 `109002157`」（四段含投枪提前消费）与独立窗 `109002438`（「投枪伤害提高」），继续隐藏 `379/383/384/393/415`；消除全局 `formIndex===1→强化` 误标（夏儿 `02/1`、芃芃 `04/1`、法兰塔 `05/1`），实现夏儿空轴 6 段 `A1..A6` 与 `E→H` 后单次/整段 `A5→A6` 0ms 静态落轴（30s 三人满配 P95 `0.081ms`）；③ **T0-C 前端独立双行轨显与溯源修复**：新增 `cnCoreBuffPresentation.js`，双主题独立显示 `态 勇毅`（区分 `满蓄力投枪消耗` vs `E→R` `重挂刷新`）与 `核 投枪伤害提高`（对比 `7.29–14.44:1`，零原始 ID 泄漏与功能性矛盾文案），未核验候选诚实显 `自然结束 · 保伤待核`，顺修奇波减益施加者署名（柯瑞夏）。验证：Reviewer-2 三路复审（`#c4d50e16`/`#039ea411`/`#0e6abcd9`）、Tester（`#bea3ca84` 22 套 `468/468` + 旧版 `1/1` + 双门禁 `0/0`&`7/7` + 四场 5,761 逐击 `153AC85A…` 逐字节一致 + 暗夜根污染 `0` 条 + `5186` 13/13 字节一致冒烟 `0` 报错）与 Inspector（`#da7fb584` 双主题 12 PNG SHA-256 零偏差）全线 **`ready`**。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-15 22:45，完成国服公测 `3217420` Endaxis 级伤害详情账本与战斗来源图（DAG）、双入口实扣构成占比图、全局「星赋→星赐」术语统一、单 Boss `34930/34940` 观测复算三修及连续点击防堆叠全线交付并热切上线（`5186` 入口 `index-saOiVi4a.js`）：① **纯只读投影与 Endaxis 级双主题伤害账本/战斗来源图**：新增 `cnHitProvenanceProjection.js`（复用同版快照/delta/归属零克隆，原生解码 `直伤/超限/真伤` 与 10 元素清零 `101010130` 缺失，移除 DAG 战前养成卡使样本 E 最大图从 `55/94` 降至 `35/71`、构图 P95 `0.111ms`）、共用账本 `CnHitDamageLedger.vue`（首屏置顶形态+元素双徽章与实扣主数字、真实护盾余额 `1,000→312→0`、`10101042` 官方形态名、真序基础/乘区树及 `↗` 跳 DAG）与懒加载来源图 `CnHitOriginGraphDialog.vue` + `cnHitOriginGraphLayout.js`（首屏不加载、0 穿卡/0px² 重叠、画布局部夹紧平移原点框、顶栏收起提示、屏幕空间非缩放边层与暗夜反缩放边框、实拍宣纸弱线 `3.1223:1` / 暗夜 `3.7305–5.6999:1`、状态/印记全中文化 `刷新`/`风印记命中`、动作卡去重与同版安全定位 0 Worker）；② **双入口守恒实扣构成图与全局「星赐」定名**：新增 `CnDamageCompositionChart.vue` 于右栏全队概览与完整战报总览展示形态+元素占比（全队/分角色归并奇波与召唤物，0 Worker，严守总伤守恒），全仓可见「星赋」清零并统一为「星赐」；③ **密集 `♦` 候选、返回概览与连续点击防堆叠**：`TimelineGridPreview.vue` 统一密集 `♦` 候选 `#4–#7` 段号与 `快照 #N` 降级（「最近」实测 `5.11/8.04:1`）及极窄 `A4/A5` 防裁字，修复「← 返回全队概览」同步清空选中态与暗夜滚动条，`cnPlanningTimeline.js` 修复 6 弦+迅狼未结算整段普攻 0ms 落轴与关闭自动重算连续点击 7 类防 20ms 堆叠（`4060/6360/9980/11120ms`，`11/11` 中心实点回选）；④ **单 Boss `34930/34940` 观测复算三修**：补齐 14 个观测属性与 26 条等级覆盖、修复换条乱序旧管尾击与同刻零跨度停表闭合，盲测达 **`34930` 486/486（`1,075,594`，协议扣停表 `10,881 ms`）**、**`34940` 1,256/1,256（`2,020,178`）**。验证：Reviewer-2 三路复审（`#6590c1ac`/`#b96ea54d`/`#f5fcef44`）、Tester（`#7adadcd2` 15 套 387/387、`#10543cfe` 10 套 216/216 + 旧版 `1/1` + 四场 5,761 逐击 `153AC85A…` 逐字节一致、`#508883c2` 终审 5 套 64/64、三道门禁归零、暗夜根污染 `0` 条、`5186` 13/13 字节一致冒烟 `0` 报错）、Inspector R4–R5（`#56299ba8`/`#e9fe960d`）与 Designer-Astra R4–R5 终审（`#d87c7697`/`#7bfaa25d`）全线 **`ready`**。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-15 16:45，完成国服公测 `3217420` 方案 A 0ms 静态优先编辑、防空窗统一悬停提示、小玉 `42/0`&`42/1` 稳定命中身份、满缘结 `10/2` 拆两段、强重击后 `9.90s` 磁吸、强化普攻截尾及姿态内 0ms 纯 3 段强化普攻全线收口并热切上线（`5186` 入口 `index-CJfGatxe.js`）：① **方案 A 静态优先 0ms 编辑与保底可视宽**：公测紧缩工作台取消独立 `resultMode: 'timeline'` 占轴等待，合并为单次 `450ms` 停手 `full` 结算（手动模式 0 后台发包，快操作中止过期静默 Worker），去 `.cn-timing-pending` 与旧术语（旧版 `2451868` 非紧凑完全不变）；23 角色未结算技能及 `Q`/`F` 0ms 静态出宽且全场景保底 `≥8px`（含 `0.5×` 与 `4× R@29980ms`）；新增 `resolveCnStaticNormalChainPlan` 与多人 Worker 缓存复用，常态 5 段（含双人非空轴 `10.00s`）与姿态内**纯 3 段强化普攻**（`+0/+1.22s/+2.66s`，不含 `42/1` 重击）均 0ms 同步落轴，受阻经 `cn-planning-action-notice` 0ms 提示可用时点；根治缩放跳回 `1.25×`（`zoomResetKey`）与 `Alt` 失焦卡死；落地库拖 0ms 静态派生预览与无战报静态未结算 `◆` 磁吸；② **稳定命中身份、小玉局部目录刷新与满缘结拆两段**：绑定小玉风印记消费叶 `ast_796` 消除 6.02s 误报 `!` 并落地右栏首屏真打断红卡；局部刷新 `cn3217420HandoffCatalog.json` 小玉子集（28→33 条、32 处 `unknown→verified`，其余 22 人 165 条逐字节未动），`A5→42/0` 截尾 `0.90s`/`E +900ms`、`R→42/1` 截尾 `0.52s`/`E +520ms`；满 100 缘结自动续接拆为手输 `重击`（`7.32–8.60s`）+ 只读派生 `[强] 重击`（`8.60–12.98s`，左缘与「与君结缘」`0px` 齐平，右栏明细自洽）；强重击后点击与库拖 A 均 0ms 精准落/吸附 `9.90s`、`E` 吸附 `20.08s`/`4.92s`，`[强1/2/3] 普攻` 截尾 `1.10/1.00/0.50s`；③ **统一防空窗提示与轨面去噪**：新增单实例 `CnWorkbenchTooltip.vue` 清零主工作台原生 `[title]`（零空盒、双主题对比 `>14:1`）；默认隐藏无属性 `cn-native-counter`（4/6 弦计数）与敌方 `:consume-pack:` 超限容器（消假「减」标）；游标解耦点击、取消 `♦` 天然变红、框选 14% 半透明、闭环拖动瞬间游标避让 `◆`/`‖` 与源位左缩 `1px`。验证：Tester（`#27b7189b` `ready`）7 套 `248/248` + 旧版 `1/1`、双门禁 `0/0` 与 `7/7`、四场深渊 **5,761** 逐击实跑与基线逐字节一致（`153AC85A…`）、22 份构建 CSS 暗夜污染 `0` 条、`5186` 冒烟 `0` 报错；Inspector R4（`#cdbae4df` `ready`，0 阻断、0 Nit）宣纸/暗夜实拍全过（`17.00s` 跨 `18.60s` 过期边界走 Worker 兜底已获用户豁免记入 P2）。角色第二被动（P2）保持 `uniformly-unwired`。

2026-12-14 18:45，完成国服公测 `3217420` 极窄按键操作轴与涂山小玉（`101010`）派生形态/核心修复/「与君结缘」主形态条/「缘结值」初值管理与同步曲线全线交付并热切上线（`5186` 入口 `index-C6jPFO4m.js`）：① **极窄操作轴**（`projectTimelineOperationInputs.js` + `TimelineOperationAxis.vue` + `TimelineGridPreview.vue`）：鼠标左/右键改用按需收窄 SVG（常规 `13×16`、仅减行时收窄至 `9×14`）+ 内置 `6×2px` 长按横杠 + 独立 `y=20–22` 真实时长线（双轨拆行、未知不虚构），`E/R/Q/Z/F/1/2/3` 统一 `14×16` 键帽；原图 8 键在 `0.5×/1.25×/2.75×` 精准压至 `2/1/1` 行（`50/26/26px`）；超 2 行冲突局部聚类为 `×N / N 次` 列表浮层，左侧「按键」旁附紧凑图例按钮（点击展开完整列表、`Esc` 回焦），`--cn-scale-right-gutter` 上移至共同祖先关闭 `1440×650` 平台纵滚槽末端裁切（5 视口一致 `549px / 171px`，末端 `24px` + `4px` 引线全显）；② **涂山小玉核心双 Bug 修复与初始专属资源合同**（`9db67018`）：公测 `source-native-element-layers` 选轨接入父状态 `101010129` 活跃窗口（修 `R→E→H` 错派生 `42/0` 与 `R→42/1→A` 错退 `03/0`，现均精确派生 `42/1` 与 `01/1`，强化连段终止 `01/1→04/1→05/1→42/1`）；修复特殊重击满 100 缘结值后再接重击触发 `pending cast` 报错；新增 `cnHeroSpecialResources.js` 与 `baseline.initialSpecialResources` 白名单合同（小玉 `101010115` `0..100`，缺省/显式 0 归一与原空状态 `inputHash`/`prefixKey` 逐字节一致，100 开局不自动赠 `129`，不伪造获取事件）；③ **精准形态展示、「与君结缘」主条与「缘结值」管理/曲线**：统一输出 `display`（「画扇春」取代 `10101042` 占位「被动」，区分 `10/0 & 10/1` 普通重击 / `10/2` 强化重击 / `42/0` 特殊重击 / `42/1` 强化特殊重击 / `01/1 & 04/1 & 05/1` 强化普攻 1–3 段，块面描边「特」/实底「强」「强特」「强1–3」与极窄顶缘点/线/格，`5.48px` 未选中丢伤块去侧描边实测 `!` 对比度 `8.998 / 8.129:1` 且 `0px²` 重叠）；`stanceWindows` 置顶「与君结缘」至 Buff 第 0 行（重挂双段 `3.920–9.560s` & `9.680–19.680s`，子行第 1 行「结缘超限强度」，隐藏 `101010115` 裸计数噪点，点击联动右栏「角色形态详情」并防跨工程串用）；轨头仅对已登记角色（涂山小玉）并排显示 `⚡ 初SP` + `缘结值` 实时读数（完整姓名不截断，次行级弦对比 `5.90 / 6.48:1`），单击直弹居中 0–100 浮窗（双主题同步、`0/50/100` 预设、Undo/Redo、实录只读），底部「SP / 专属」曲线接入梅紫阶梯线、「缘」聚焦芯片、`y=13` 满值线与同帧 `+5/+3` & 本招合计明细；拆除 `.timeline-frame-cursor` `transform` 层叠上下文，落地平层 `z-index` 序 `1<2<3<5<6<7<10<11`（游标手柄与 285/285 空轨竖线恢复且块内 `0/21` 行绝不穿字，拖动源位虚线对比 `≥3.2:1`）。验证：核心 10 套 `160/160`、综合 9 套 `326/326`、R2 5 套 `268/268`、R3 2 套 `118/118` 全绿，双门禁 `0/0` 与 `7/7`，22 份构建 CSS 暗夜根污染 `0` 条，四场深渊 **5,761** 逐击 SHA-256 逐字节一致（`153AC85A…`），Reviewer-2（核心 `ready_with_nits`）/ Tester（R1–R3 全 `ready`）/ Inspector（R3 `ready`）通过；经用户拍板按现状收口，保留两处拖动瞬间极微像素备忘（手柄遇保伤 `◆` 错行、贴边起拖源位框左缩 1px）入轻度待办。角色第二被动（P2）保持 `uniformly-unwired`。

2026-12-14 11:20，完成国服公测 `3217420` 性能提速、页面稳定性、全 23 角色 0ms 静态衔接表、动作块最佳衔接占轴时长、左侧奇波特技/奇波合击及击杀时间与击杀前 DPS 全线交付并获全体签核放行（`5186` 入口 `index-CUtYo2xc.js`）：① 常规 Worker 静态上下文与前缀检查点复用（热重算提速 `2.27×–3.31×`、浏览器热删 `1.78×`、搜轴 `1.35×–2.35×`）、`handoffPrefixKey` 轻量散列与 `verify-handoff` 证据收敛（30s 三人满能小玉 `26.10s→1.38s`、0 SP `1.09s`）；② 离线确定性生成全 23 公测角色静态衔接基线表 `src/data/cn3217420HandoffCatalog.json`（真实 3217420 内核 12,694 次重放，23 角色 / 173 形态 / 865 转移，237 KB，二次 `--check` SHA-256 逐字节一致）与 0ms 同步查表 `cnStaticHandoffCatalog.js`，彻底取消后台 `verify-handoff` 预热，点击第 2 招实测 `16.5ms`（小玉 `E→R 1480ms`）/ `27ms`（艾妮丝 `A1→E 120ms`），立即库拖与块拖 0ms 渲染三类刻度 + 6px 微磁吸（420ms 0 发包）；③ 公测动作块从拖入预览到结算全程仅显示至最佳衔接占轴时长 `bestCutoffDeltaMs`（如小玉 `E` 全程 `1.48s` 而非 `4.62s`，SwapCancel `20ms` 留场切人不误缩，`0.80s` 提前打断裁至 `0.80s` 并标丢伤，实录零误裁）；④ 计算中常驻保留印记/曲线/右栏消除闪烁、收起曲线自动拉高英雄与已装备奇波轨、停表标尺永久单行 0px 跳变、左侧动作库统一「奇波特技（Q）」并常显「奇波合击（F）」、暗夜刻度 AAA（`7.43–10.98:1`）、三层标尺防穿字与 0.5× 图元错行、动作库源卡 `0.38` 虚线弱化；⑤ 双口径纯投影新增 `killHpDamage`/`killDps`，落地结果条与战报「击杀时间」+ 窗内自动切换主显「击杀前 DPS」（100k HP 实测 `5.060s / 19,762.846`，停表双口径 `7.300s / 13,698.630 ↔ 5.067s / 19,736.842`）、时间轴非阻塞击杀虚线（`z=1` 位于动作块下不穿字）+ 自动翻侧避游标的击杀徽章及击杀后 0 实扣提示（宣纸 `5.986:1` / 暗夜 `5.925:1`）。验证：全套件绿灯（330/330、348/348、99/99、17/17）、双门禁 `442/0/0/4` 与 `7/7`、四场深渊 **5,761** 逐击与基线 SHA-256 逐字节全等（`153AC85A…`），Reviewer-1 / Reviewer-2 / Tester / Inspector / Designer-Astra 全线 **`ready`**。角色第二被动（P2）保持 `uniformly-unwired`。

2026-12-13 01:00，完成国服公测 `3217420` 红宝石 1–6 弦、全 216 奇波 239 槽固定被动、两把奇波联动灵子路由修复及网页端「一键自动搜轴」全线闭环上线（`5186` 入口 `index-FtChzajx.js`）：① 红宝石 `103002` 1–6 弦接入 `103002422` 调谐消耗与 7 个原生子效果及焰翎龙 `actionId:null` 修复，23×7×6 扫雷达成 **966/966 零例外**（同轴 0/1/6 弦实扣 `5,112→5,603→7,278`）；② 修复生产奇波 `500069`/`500070` 容器掩码抛错、`500321` 幽剑共享印记 `150…950` 账本及「星之种 `1900760`」奇波停技路由（`SelfPet=9` + `Self=0/ControllingHero=3`，与「安睡吧，宝贝 `1900770`」10 档归零对照 `26→28..30 / 30..34` 均验）；③ 开放 13 种 Bucket A 奇波固定被动核心原语、补齐 3 个旧导出漏槽（`500815/816` 锋芒毕露 `2|4` 在战驻场防穿 `12%`、`500640:102` 锁血）、补 `alternateForms` 闭包与 `500609/610/611` 16s 真实换形 `formIndex=1` 消费，无损合入 49 份奇波源 60 条闭包，全量 `audit-pet-passives.mjs --all` 达成 **216/216 奇波 · 239/239 槽 = 223 `applied` + 16 `inactive-with-evidence` + 0 `pending` + 0 `rejected` + 0 主动回归**（主动 `648/648`、2 号槽 `195/195`）；④ 接入网页端「一键自动搜轴」居中卡片浮窗与浏览器 Web Worker（复用 `src/cn-search/` 与外置本地资产加载器，Worker 入口 `3.3 KB`，支持 3 目标 × 双时间口径、后台进度与停止、Top-N 去重与同分首差、一键应用完整战报逐值一致及撤销/重做自动重算恢复原基线）。验证：最终静默树 11 套件 **278/278** 全绿（含独立计数 **966/966**）、双门禁 `440/0/0/4` 与 `7/7`、四场深渊 **5,761** 逐击递归逐字段零回归、默认堆 34.42s 构建（49/49 新奇波 JSON 全外置）并热切换 `5186`，Reviewer-1 / Reviewer-2 / Tester（`ready` 0 nit）/ Inspector / Designer-Astra 全线签核。角色第二被动（P2）保持 `uniformly-unwired`。

2026-12-12 15:00，完成国服公测 `3217420` 完整培养/动态因子/双时间口径/停表幕布/奇波 SP/键位操作轴与 Agent 自动搜轴大波次交付并全线签核放行（`5186` 入口 `index-sQyGxLVJ.js`）：① 6 项培养面板（角色好感、奇波双向好感、6 维潜能、8 槽因子+234 简中说明、家园图腾、奇波图鉴与全局「超限强度」统一）；② 104 个固定 Boss 动态/混合/特殊奇波因子技能图批量编译接入（234/234 清零盲区，周期/分享回能与属性 115 减 CD 真实驱动调度）；③ 轴头 `[📊]` 属性详情双栏浮窗（`CnActorPanelDetailModal` + 654 条原表简中文案参数 + 216 奇波 JSON 外置资产加载）与设计终审 6 项精修；④ 全局统一蓝原 PC 键位（`R` 星决 / `E` 星鸣 / `Q` 奇波特技 / `Z` 召唤回收 / `F` 合击 / `1/2/3` 切人）并恢复公测双主题顶部「按键操作轴」；⑤ 实证副本停表机制并落地 `ClockTrace` 与 `metricsByBasis.{elapsed, campaign}` 双时间口径（修掉还轴 `0 段停表`，五场 75 段协议停表逐毫秒对齐）、Endaxis 风格全高动画停表幕布（时间尺独立时长带零 CD 遮挡）与 1920 紧凑 18 快捷槽零裁切；⑥ 补齐奇波 SP 曲线追踪与奇波轨头 `⚡` 初始能量浮层；⑦ 修复涂山小玉 6 弦（`101010222`）及米砂/末音/姬瑟贝露 6 弦 0ms 纯特效 Cover 崩溃并完成 23×7×6 扫雷（930/966 通过）；⑧ 落地 3217420 Agent 自动搜轴 CLI（`npm run search:cn-agent`，固定窗/最速击杀/稳态多轮循环 × `elapsed/campaign` 双口径，0 误差导出工作台）。验证：受影响 20 套件 419/419 闭环、最新前端回归 10 文件 257/257、双门禁 `0/0`（437 可达）与 `7/7`、四场深渊 `5,761` 逐击零回归、Reviewer / Tester / Inspector（`ready`）/ Designer-Astra（`ready`）全线通过。角色第二被动（P2）保持 `uniformly-unwired`。

2026-12-11 17:10，完成排轴工作台 Endaxis 对标布局瘦身、轴头角色栏与拖拽手感全量升级（r5–r7）：底置唯一 5 轨 1:1 同步水平滚动条并实现 1440×900 / 1920×1080 垂直全高占满（1080p 曲线区自动扩展至 331px，零底部死灰空白）；清除右上角冗余队伍胶囊与重复按钮、左下角常驻 `CnEnemySummaryCard` 敌人摘要卡；轴头升级为 198×94 复合栏（`CnLaneHeaderControls`：左缘 18px 通高 `⌃/⋮⋮/⌄` 换位抓手栏 + 60fps 跟手悬浮虚影 + 源位弱化 + 2px 满显朱红插入线 + 非空轴换位保留原开场前台 `首发` 徽标、按角色独立 `⚡` 初始能量弹层、1 灵子 + 5 装备快捷槽）；点击快捷槽直弹居中卡片式选装浮窗 `CnDirectLoadoutModal`（5 槽页签、悬停属性/套装预览、单击即穿戴与滑条星级微调）；重做零延迟动作拖入体验（`CnLibraryDragGhost` 跟手虚影 + 2.5ms 同步轨上虚影与朱红对齐线 + 单归属跨轨磁吸）；默认常显英雄/奇波动作块下缘菱形伤害帧标记 `♦`（无需开启「轴上复盘」）；过滤敌方 `目标位移（固定位置参考）` 噪音并将 Buff/Debuff 刷新刻痕改为像素节流 4px 底部短刻；配装抽屉实现临阶+星赐自动推算只读 4 技能等级、移除旧版「灵子突破」、全等级 `CnLevelSliderInput` 滑条+输入框、层叠术语统一改称「星」，以及动作/Buff/Debuff 全量来源溯源与内部控制态去重折叠。验证通过：12 套件 **248/248** 单测全绿、双静态门禁 `0/0` 与 `7/7`、四场深渊逐击零回归重验全过（`648/648`、`2,476/2,483`、`862/862`、`1,768/1,768`）、全新 `dist-cn-development` 构建通过、Inspector r7 双分辨率实测（0 `pageerror` / 0 外部请求）与 Designer r6 视觉终审通过。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-11 11:21，完成星原档案室双主题全量清扫（分色动作块、右键菜单与外围弹窗，Designer 终审 `ready`）、切人拖动 `1:1` 修复与整轴联动平移、非阻塞手动/空闲后台计算（`shallowRef + markRaw`，默认 `Ctrl+Enter` 手动 + 可选 1200ms 自动重算）、全屏可见原生 `<select>` 清零与推荐置顶/筛选选择器（`CnEntityPickerPopover` / `CnDrawerPicker`）、`cnNativeLayerState.js:4094` `own-sp` 修复，以及二三测空间/旧测试瘦身（释放 21.5 GB，`src/__tests__` 667→390、全量 2,988 用例与最新 9 套件 219/219 全绿，双门禁 0/0 与 7/7，`dist-cn-development` 重建通过）。

2026-12-10 22:30，完成「星原档案室双主题 UI / 交互易用性升级与守恒 rDPS 归属」全线开发与四道门禁验收：核心层原生落地暴击期望 `ordinaryCritical=2`（新建方案默认）与同回执 `nonCriticalReference`、守恒 `cnDamageAttribution.js` v2（公共印记归施加者、奇波独立成行、最大余数严格守恒）及 `cnTimelineOverlayProjection.js`（Buff/CD/印记/敌方减益叠加层与韧性/SP 资源曲线投影）；工作台落地暖宣纸 Light（默认）+ 暗夜典籍 Dark 双主题、加高三层多轨时间轴（4/4 图层开关 + 印记与敌方状态轨 + 同步韧性/SP 曲线）、右侧 384px 实时伤害分析栏（ECharts 环状图 + 5 类焦点联动）、按需 440px 四页签配装抽屉、三层完整战报与乘区溯源、`390×844` 底部三 Tab，并清零全部 N1–N6 历史 nit。审查 `ready with nits`（两项 P2 已收口）、`Workbench.test.js` 113/113、受影响 14 套件 172/172、四场深渊逐击零回归、导入门禁 0/0、工作台数据 7/7、全新 `dist-cn-development`（2747 modules）、Inspector r3 `ready`（12 张截图，0 报错/0 外部请求）及 Designer r3 视觉终审 `ready_with_nits` 全部通过。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-10 10:51，完成阶段 3（短轴自由推演 Buff、时序与伤害对齐）全线验收：全链路贯通 `options.targetAvailableAtMs` 出场门控（固定木桩默认 `0ms`）、奇波 5 号模块附属被动 `capturedModuleSkills`（含 `attr=115` 冷却缩减）、静态开局面板 `capturedOpeningPanel` 与 `nativeLoadout: 1` / `grade > 0` 零静态叠加共存、深渊星馈触发链（`17001328→17001329→17001330/31`）、奇波 `types:[1000/1001/1002]` 全队路由、`510140102`/`520184002`、`own` 顿帧双标志去重、`SPSystem` `shareType=2` 跨实体获取元素回能共享、以及 `EventBridgeBehavior` 顿帧零步进许可活性；同步修复还轴 `lock_id/posx/posy/posz` 与合击目标识别、公开报告 `effects.buffLifecycles`（含 `kibo` 身份与 5 类操作）及逐击乘区 trace。三大全历史短窗全部达成 `complete-window` 且出场前 0 偷跑（`34900` 17/17 非暴 55 叶 `17,770→17,786`、`34880` 22/22 非暴 35 叶 `21,926→23,349`、`34890` 31/31 全历史 + 17/17 冷启动），四场观测态逐击零回归；审查 `ready with nits`、串行 Vitest 17 文件 159/159、引用门禁 `0/0`、`dist-cn-development` 重建及 1440px/390px 浏览器端到端实排验收全部通过。角色第二被动（P2）继续保持 `uniformly-unwired`。

2026-12-09 10:37，完成全新盲测战报（`12082129` 深渊层 20004 房间 34890 / 34900 · 星馈）适配与全线收口：全量提取 14 层 / 21 间公测固定环境深渊房间（与实时客户端 `3403586` 交叉核对 30 张表 100% 一致）；修复 `SCAbyssHeroInfoSync` 锁队隔离与基于 `3217420` 原生 `HeroAttrModuleType`（9 英雄模块 / 3 奇波模块）的开局分包完整性校验及残缺拒收；补齐全量 390 敌克制回退及按需加载英雄 + 216 奇波源码包伤害叶回退。两场盲测达 34890 精确 862/862（`1,359,696 = 1,359,696`）、34900 精确 1,768/1,768（`1,343,178 = 1,343,178`，0 误差、活体正扣 100% 闭口），历史 34870/34880 零回归；审查 `ready`、6 文件 56/56 单测、生产引用门禁、`dist-cn-development` 重建及 1440px/390px 浏览器实排复验全部通过。

2026-12-08 21:20，完成实战计算还原（阶段 1 + 阶段 2）全线验收：逐击复算合入 `checkType=2`、公式 `119`/`107205` 上下文、`407` 严格实例链（关闭原 P1/P2）、死亡包乱序末批 HP 重建及 `3217420` 原生 `float32` 读数，两场深渊实录达到 34870 精确 648/648、34880 精确 2476/2483（>1 点偏差全清零）；216 只奇波固定被动认证推进至 166 只 / 183 `clean` 槽（0 装载拒绝 / 0 主动回归）；关键帧接触准入前置并支持随帧变化箱体，战报还轴完成归属清洗。审查、14 文件 171/171 单测、公测构建 `dist-cn-development` 及桌面 1440px / 窄屏 390px 真实浏览器实排（含实验室 34870 逐击复算 72/72 与一键还轴冷刷新）全部通过。见 [测试报告](abyss-replay/stage2-tester-report.md) 与 [实排验收](abyss-replay/stage2-inspector-report.md)。

2026-12-07 17:48，原 5186 更新到 `index-DnOcFfbu.js`。国服恢复战报可从工作台或实验室创建可编辑实战轴。副本 32051 复验得到 12 次可编辑施放、3 次切人和 4 段副本停表。沿用经过时间，支持原始回执复盘和刷新恢复。原址 12 项相关浏览器回归通过。实际破韧与换条仍待相应 Boss 战报。[实验室与实战排轴验收](lab-boss/STATE.md)

2026-12-07 11:20，原 5186 恢复监听并更新到 `index-aX01k0-Y.js`。公测共用战报新增固定窗口 DPS 与单血条首次致死计时。[评分口径与验收](fixed-window-kill/STATE.md)

2026-11-27 09:20，原 5186 更新到 `index-BKo01yn3.js`。敌人配置目录保留 390 条原表记录，其中 378 个敌人的 1,139 个配置包可用于固定单目标计算。桌面和窄屏原址验证换目标、换等级时实际生命、防御与韧性生效，保存恢复与旧三测草稿通过。见 [敌人配置表验收](enemy-config/STATE.md)。

2026-11-27 08:34，原 5186 更新到 `index-DaDehBg2.js`。115／118 已按无服务端冷却回写的本地参考接入共用冷却池。原 320 格装配逐条通过准入和生产回放，12 组复放边界通过。桌面与窄屏原址通过实际选装、拖拽、刷新恢复和扣血检查。见 [115／118 冷却专题](cooldown-properties-115-118/STATE.md)。

2026-11-27，原 5186 入口 `index-D3_dN2l-.js`，PID 35660。新增火岩卫、飞信雀，当前 216 只奇波的 648 个入口全部通过，旧 214 只七类数值逐项一致。桌面与窄屏实排复验合击双轴、保存刷新、2451868 旧稿恢复及新旧方案切换。见 [验收汇总](pet-batch-configured-216/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-summon-final-service.json)。

2026-11-27，原 5186 入口 `index-hxQNSk7q.js`，PID 35660。固定 Boss 可选 214 只奇波，642 个普攻、特技、合击入口通过。本批新增霆羽兽、柯瑞夏、木钉、炎鬃霸主，旧 210 只回放的结算指标逐项一致。桌面木钉、窄屏炎鬃霸主与原址霆羽兽完成实际拖动、合击双轴、保存刷新及 2451868 旧稿恢复。飞信雀已通过定向回放，火岩卫的 Item 原生程序已装入待验来源。另有 500078、500182 和 500562 缺本版原表字段。见 [本批验收](pet-batch-configured-214/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-native-effects-service.json)。

2026-11-27，原 5186 入口 `index-CJ_PCteo.js`，PID 35660。固定 Boss 可选 210 只奇波，630 个普攻、特技、合击入口通过。新增焰灵偶、火烈鹰、电灵偶、绒心布里尼和蓝晶刺，原有 205 只的数值一致。桌面焰灵偶、窄屏绒心布里尼和原址窄屏蓝晶刺通过实拖、五段普攻、合击双轴、旧三测草稿恢复及来源分支验收。6 只有来源待接，另 3 只缺公测原表字段。见 [验收汇总](pet-batch-configured-210/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-spatial-batch-service.json)。

同日上一版入口为 `index-Gxc_VGdL.js`。该版完成 205 只与 615 个普攻、特技、合击入口。新增小黑小白、黑白无安与大白大黑，桌面和窄屏候选及原址大白大黑通过操作和回程战报验收。见 [205 只验收](pet-batch-configured-205/acceptance-summary.json) 与 [上一版回执](fixed-boss-5186-pet-returning-contact-service.json)。

2026-11-26 02:05，原 5186 切到 `dist-pet-field-contact-preview`，入口 `index-C2j9T5JO.js`。156 只的 468 个普通技、特技和合击样例全部通过。风灵苞、风灵朵、岚音花、蒜绒、蒜鸟的友方接触已闭合，新增木灵苞、木灵朵、蔓音花、加多利、加杜。原址桌面和窄屏展示实际友方接触者，合击双轴、保存恢复及旧稿继续通过。三人队伍见证切人时按在场实体重新判断接触，蔓音花实排对小玉每跳恢复 34，分别建立 380 点护盾，检查覆盖与最终到期。共 63 只待闭合，其中 60 只带编译来源，3 只缺原表记录。见 [全量回放](pet-batch-configured-156/acceptance-summary.json)、[服务](fixed-boss-5186-pet-field-contact-service.json)、[桌面](browser-verification/live-5186-field156-pet-batch-500123-1440.json)、[窄屏](browser-verification/live-5186-field156-pet-batch-500048-390.json)。

2026-11-26 01:25，原 5186 更新到 `dist-pet-camp-guard-preview`，入口 `index-atPbIQzG.js`。可选 151 只，146 只通过固定 Boss 验收，5 只已有草稿可用但特技的友方弹体部分暂缓。桌面库库尔克完成 30 次实际命中触发，每层给自身 1.2% 攻击。窄屏风灵苞正确报出 `Ally` 弹体接收者待确认。两处均通过合击双轴、保存刷新、旧三测草稿恢复。实际工作台目录共回放 453 个普通技、特技和合击样例，448 个通过，5 个有明确的弹体接收者待确认。见 [全量回放](pet-batch-configured-151/acceptance-summary.json)、[服务](fixed-boss-5186-pet-camp-guard-service.json)、[桌面](browser-verification/live-5186-camp151-pet-batch-500306-1440.json)、[窄屏](browser-verification/live-5186-camp151-pet-batch-500123-390.json)。

2026-11-26 00:45，原 5186 更新到 `dist-pet-acquisition-preview`，入口 `index-D9vJhUj6.js`，149 只。桌面实排电锯螳在 14940ms 达到麻痹阈值并清除旧层、建立免疫，三次后续伤害在 18140／21140／24140ms 扣血。窄屏青华幼狐在 9760ms 增加约 0.337% 火伤每层。桌面和窄屏均复验合击双轴、保存刷新与旧三测草稿恢复。另以同一结缘规则验证三名角色及其三只奇波都到达最终层，旧层有 15 条实际移除记录。实际发布目录的 149 只完成 447 个普通技、特技及合击回放，无失败。公测 219 只具公开信号，216 只完成来源编译，67 只尚有未结算分支或未验收动作，另 3 只缺原表行。见 [发布回放](pet-batch-configured-149/acceptance-summary.json)、[服务](fixed-boss-5186-pet-acquisition-service.json)、[桌面](browser-verification/live-5186-batch149-pet-batch-500070-1440.json)、[窄屏](browser-verification/live-5186-batch149-pet-batch-500609-390.json)、[三人结缘](pet-after-get-party-witness.json)。

2026-11-26 00:13，原 5186 更新到 `dist-pet-hp-trigger-preview`，入口 `index-jorZsw2n.js`，143 只。桌面碧羽灵龙在 0ms 指挥，80ms 开始特技，结算 12 次实际命中。1480ms 取得标记前，按奇波当时生命条件增加 25% 架势条破坏效率。30 秒轴的自动跟招保持边界，完整弹体观察样例手动切到 60 秒。窄屏小火球取得临时元素时以实际奇波生命状态判定会心增益。两处均验合击双轴、保存刷新、重算及旧三测草稿恢复。216 只来源完整，73 只尚有未解析分支或未验收动作，另 3 只缺原表。实际发布目录的 143 只按三片完成 429 个普通技、特技及合击样例，无失败。见 [发布回放](pet-batch-configured-143/acceptance-summary.json)、[服务](fixed-boss-5186-pet-hp-trigger-service.json)、[桌面](browser-verification/live-5186-batch143-pet-batch-500026-1440.json)、[窄屏](browser-verification/live-5186-batch143-pet-batch-500747-390.json)。

2026-11-25 23:59，原 5186 更新到 `dist-pet-elemental-preview`，入口 `index-CIKBcMis.js`，139 只。桌面实排燎焰炽龙得到火属性限定的会心与会心伤害，小玉因实际主副元素均未匹配而未获得。窄屏炎晶甲在 9860ms 对自身应用火属性单次触发，按实际接收者判定。合击双轴、保存恢复、旧三测草稿和 30 秒轴均通过。见 [服务回执](fixed-boss-5186-pet-elemental-service.json)、[原址桌面](browser-verification/live-5186-batch139-pet-batch-500766-1440.json) 和 [原址窄屏](browser-verification/live-5186-batch139-pet-batch-500140-390.json)。

2026-11-25 23:42，原 5186 更新到 `dist-pet-property-preview`，入口 `index-DfZxI_Iy.js`，133 只。桌面蒜绒特技六次实际施加目标属性 22 与 222。窄屏驮驮龙以奇波常驻生命计算，在 9920ms 给小玉和自身各加约 1.28% 攻击。两处均验合击双轴、保存刷新、重算及旧三测草稿恢复。见 [服务回执](fixed-boss-5186-pet-property-service.json)、[原址桌面](browser-verification/live-5186-batch133-pet-batch-500896-1440.json) 与 [原址窄屏](browser-verification/live-5186-batch133-pet-batch-500206-390.json)。

2026-11-25 23:26，原 5186 更新到 `dist-pet-control-shield-preview`，入口 `index-Wl1t4Pr2.js`，123 只。桌面复验叶冠驼 30 秒轴不会因自动普攻无限拉长，特技在 9420ms 施加 10 秒嘲讽。窄屏实排萤萤给小玉和自身各 71 点护盾，按各自实例到期。两组均复验普通技、特技、合击双轴、保存刷新和旧三测草稿。216 只来源齐全，93 只尚有未解析分支或未验收动作；另外 3 只缺原表行。见 [服务回执](fixed-boss-5186-pet-control-shield-service.json)、[原址桌面](browser-verification/live-5186-batch123-pet-batch-500035-1440.json) 与 [原址窄屏](browser-verification/live-5186-batch123-pet-batch-500365-390.json)。

2026-11-25 23:02，原 5186 更新到 `dist-pet-periodic-preview`，入口 `index-CGH4cfx8.js`，109 只。新增 13 只来自共用流血、诅咒结束伤害、周期输出和疗伤回放。桌面咩嗷仔实排到流血 30 跳，沿用 9380ms 的实际施加者，最后一跳到 39380ms。窄屏汐灵偶对小玉实际回复 5 跳各 26 点，对初始满血奇波也计算 5 跳溢出。两处均通过合击双轴、保存刷新、重算与旧三测草稿恢复。增量约 13.8 MiB。见 [服务回执](fixed-boss-5186-pet-periodic-service.json)、[原址桌面](browser-verification/live-5186-batch109-pet-batch-500599-1440.json) 和 [原址窄屏](browser-verification/live-5186-batch109-pet-batch-500004-390.json)。当前 107 只有来源但仍待实现或补验，另 3 只缺原表行。

2026-11-25 22:29，原 5186 提供 `dist-pet-shared-effects-preview`，入口 `index-CEadnIOM.js`，96 只。公测 219 只具公开信号，216 只的槽位、控制及数值源已闭合。整批回放和按免疫、顿帧、属性分组复测后，96 只通过当前普通技、特技和合击的固定 Boss 样例。另有 120 只带完整来源但仍有运行时阻断，500078、500182 缺公开战斗槽，500562 缺精确属性行。同批桌面雷灵苞特技实际给小玉属性 58 加 164.475 基点，390px 风剪鹰特技实际命中并有奇波属性 222 增量。两边均实拖合击，保存恢复，复查三测旧草稿。增量资源约 10.5 MiB。见 [整批验收](pet-batch-native-forms/pet-catalogue-acceptance.json)、[服务回执](fixed-boss-5186-pet-shared-effects-service.json)、[原址桌面](browser-verification/live-5186-batch96-pet-batch-500164-1440.json) 和 [原址窄屏](browser-verification/live-5186-batch96-pet-batch-500065-390.json)。

2026-11-25 22:07，原 5186 提供 `dist-pet-forms-preview`，入口 `index-B7hI95Bi.js`，87 只。桌面冰灵偶实拖三组五段普攻和特技，两次进入非默认形态并造成伤害。390px 音霸蛙给角色和奇波各恢复约 8 点能量。两处均通过实拖合击、保存恢复、旧三测草稿和重算。见 [服务回执](fixed-boss-5186-pet-forms-service.json)、[原址桌面](browser-verification/live-5186-batch87-pet-batch-500115-1440.json) 与 [原址窄屏](browser-verification/live-5186-batch87-pet-batch-500370-390.json)。

2026-11-25 21:47，原 5186 切到 `dist-pet-owner-preview`，入口 `index-BsHdwIl7.js`，76 只。原址水灵偶以奇波面板结算，之前同一用例的 1061 点更正为 179 点。笑般若保留原生挂点，暗属性削韧系数按 `WDM_DARK` 生效。两种视口复验真实拖拽、特技、合击与保存冷刷新。增量构建约 5.9 MiB。见 [服务回执](fixed-boss-5186-pet-owner-service.json)、[原址桌面](browser-verification/live-5186-source-corrected-pet-batch-500003-1440.json) 与 [原址窄屏](browser-verification/live-5186-source-corrected-pet-batch-500319-390.json)。

2026-11-25 21:06，原 5186 提供 `dist-pet-current-preview`，入口 `index-sYLjHMGW.js`，目录 76 只。本轮只写入 19.9 MiB 构建差异，既有静态文件由原服务路径复用。原址桌面水灵偶对小玉实际回复 1061 点，窄屏火灵偶特技三次命中，两处合击双轨、保存恢复和旧三测草稿通过。见 [服务回执](fixed-boss-5186-pet-current-service.json)、[原址桌面](browser-verification/live-5186-pet-batch-500003-1440.json) 与 [原址窄屏](browser-verification/live-5186-pet-batch-500006-390.json)。

2026-11-25 20:17，原 5186 更新到 `dist-pet-effects-preview`，入口 `index-Bxycj0Wz.js`，目录 55 只。原址 1440px 水灵仔对小玉实际回复 707 点，390px 风灵仔特技三次命中。两种视口均实拖五段普攻与特技、复验双方合击伤害、保存刷新和旧三测草稿恢复。见 [服务回执](fixed-boss-5186-pet-effects-service.json)、[原址桌面](browser-verification/live-5186-pet-batch-500002-1440.json) 与 [原址窄屏](browser-verification/live-5186-pet-batch-500126-390.json)。本轮按公测源拓展，三测恢复球历史测试的灵子日志预期为三条，当前实际三条 Hero 回调并另有三条 Player 零生命回调，角色实际回血保持三次，六条回调均未触发该灵子。

2026-11-25 19:41，原 5186 更新到 `dist-pet-batch-preview`，入口 `index-CFc5puSM.js`。目录共有 30 只奇波，本轮新增 27 只。桌面冰速狼和窄屏鹰嘴兽验收覆盖普通技能、特技、合击双轴、保存恢复和重算。剩余条目按批量回放诊断继续推进。见 [5186 工作台](http://127.0.0.1:5186/#/workbench)、[服务回执](fixed-boss-5186-pet-batch-service.json)、[原址桌面](browser-verification/live-5186-pet-batch-500021-1440.json) 与 [原址窄屏](browser-verification/live-5186-pet-batch-500054-390.json)。

2026-11-25 18:27，原 5186 工作台更新为公测 3217420 角色与奇波双轴版 `dist-pet-timeline-preview`，入口 `index-ClT6xBeB.js`。原址桌面和窄屏复验了奇波轴配置入口、自动跟招、并发占轴、合击联动、跨轨多选、实时冲突与保存冷刷新。两个样本均结算三次火环和双方合击伤害，恢复旧三测草稿通过。136 项核心与组件测试通过。见 [5186 工作台](http://127.0.0.1:5186/#/workbench)、[服务回执](fixed-boss-5186-pet-timeline-service.json)、[原址桌面](browser-verification/live-5186-pet-timeline-1440.json) 与 [原址窄屏](browser-verification/live-5186-pet-timeline-390.json)。

2026-11-25 15:06，原 [5186 工作台](http://127.0.0.1:5186/#/workbench) 切到公测 3217420 的 `dist-role-listeners-preview`，入口 `index-DzCioX2O.js`。切换前核对 103 个固定 Boss 公开入口、145 个装配样本和 24 项编辑回归。原址桌面和窄屏均实拖、切人、保存冷刷新并重算艾妮丝与寒悠悠的 20 次回能，三测草稿按原版本恢复，公测可另建方案。见 [服务回执](fixed-boss-5186-role-listeners-service.json)、[编辑回归](browser-verification/editor-continuity-role-listeners-final.json)、[原址桌面](browser-verification/live-5186-role-timers-1440.json) 与 [原址窄屏](browser-verification/live-5186-role-timers-390.json)。

2026-11-25 13:15，原 [5186 工作台](http://127.0.0.1:5186/#/workbench) 切到通过装配验收的公测 3217420 r13 `dist-loadout-preview`，入口 `index-CYF1UQVr.js`。先前公测和三测构建继续提供旧页面的静态资源。桌面复验小玉星鸣与五段普攻、米砂重击触发新生，390px 复验三人两次切人、未来之星与复奏之章。两种宽度都保存刷新、恢复轴并重算，也在三测草稿旁创建公测方案并切回核对原动作 ID 与时点。见 [服务回执](fixed-boss-5186-r13-service.json)、[桌面装配](browser-verification/live-5186-mark-window-1440.json) 和 [窄屏队伍](browser-verification/live-5186-current-loadouts-390.json)。115／118 暂缓，小玉星鸣无敌 `700000` 仍有来源诊断。

2026-11-25 11:29，按用户试排要求将原 [5186 工作台](http://127.0.0.1:5186/#/workbench) 更新为通过公测动作、切人和召唤样本验收的 `dist-summon-preview` 构建。入口 `index-CvGDFewk.js`，只监听 `127.0.0.1`。保留 `dist-cn-development` 作为已打开的旧页面的静态资源回退。线上桌面复验小玉星鸣与五段普攻、璐璐卡切出留场。390px 复验小玉拖拽、保存刷新并重算，另在恢复的 2451868 草稿旁新建公测方案，再切回原草稿核对动作 ID 与时间。见 [服务回执](fixed-boss-5186-public-service.json)、[桌面召唤](browser-verification/live-5186-current-summons-1440.json) 和 [窄屏新旧方案](browser-verification/live-5186-workbench-390.json)。后续装配候选使用独立构建目录。

此前 09:36 的三测验收回执仍见 [服务](../cn-team-switch/fixed-boss-5186-restore-service.json) 和 [浏览器](../cn-team-switch/fixed-boss-5186-restore-smoke.json)。

## 来源

- 本机 `C:/AP/AzurPromilia/AzurPromilia_Game`，索引 `1.0.0.30`。公测底包 `2868078`，`static_package` 仍为 2868078，另外四包有效清单为 `3217420`，物理切片按有效清单从热更目录或底包定位。
- 原生配置及简中表已在 `C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables` 导出与校验，2,264 配置表、357 简中表、完整目录和回读均通过。复用其 VString 和 TableData 容器，按排轴实际依赖导出 46 张带行来源的表，其中 39 张内容有变。
- `probe/` 记录旧摄入器不能解析 5 份公测清单。已有 Extractor `tools/AzPrCharacterViewer_Unified/LocalRestorationCompiler/compiler/backend/parse_yooasset_manifest.py` 能读取按 VString 解析的公测清单，继续复用其读取路径。避免重跑全素材导出。
- 配置抽样已证实 `hero/skill/skill_level/skillsub_ele_value` 有变化，`hero_break` 公测移除。旧 2302423/2451868 的字节一致复用机制不适用；不得以宣称来源 3217420 重标三测战斗缓存。

## 已验收的公测数据准备和基础计算

- `read-combat-containers.py` 从有效清单核对并解码 AzurConfig 和 SoData 切片，复用现成 Extractor。`managed-code/` 和 `managed-framework/` 从同一 build 的 CDPH 静态恢复 Assembly-CSharp 与 AzurFramework。原 AzurConfig 读端支持已实证相同的 v6 对象目录布局，读出 120 类目录、461,826 个对象及 6,736 个技能控制 ID。v6 字段偏移由 `export-managed-layout.py` 从本次 CLR getter 导出，不借用旧 RVA，230 种类型、4,447 个已识别字段。结构体布局依据当前元数据，Unity `Vector3Int` 另查 [`UnityCsReference 2022.3`](https://raw.githubusercontent.com/Unity-Technologies/UnityCsReference/2022.3/Runtime/Export/Math/Vector3Int.cs)。复用仓库现有 `dnfile / dncil` 与 `ilspycmd`，参考 [dncil 项目说明](https://github.com/mandiant/dncil) 和 [ILSpy 反编译入口](https://github.com/icsharpcode/ILSpy/blob/master/ICSharpCode.Decompiler/CSharp/CSharpDecompiler.cs)。
- `native-tables/report.json` 记录 23 名可用角色和 103 个公开技能入口，11,214 行技能等级原文已按本行精确联结。枫糖重击 Lv.1 的原表自身缺三个显示参数槽，`19900810_1` 留缺口。`input-programs-ordered/report.json` 记录 181 个原生形态和 5,864 条指令，逐形态保留轨道次序，已展开对象引用缺失为 0。后续使用 `input-programs-ordered`，实际占轴时长由运行时验证。
- 公测培养目录已生成 `player-data/cnCharacterCultivationCatalog.json`，使用原基础属性编译器复跑 23 人 × 100 级，共 2,300 个不带星赋、定弦和装配的基础面板。四人的架势条破坏效率有变，共 400 个面板，见 `base-panel-replay.json`。`cnPlanningLoadoutCatalog.json` 从公测直接生成 77 条灵子、147 条装备、10 套套装及成长、品阶和对应技能表。实际效果与合法装配组合尚待验收。
- `native-formula-source.json` 记录 266 条计算程序，其中 248 条三测已有程序内容一致，18 条新增。`framework-formula-comparison.json` 比对恢复的 `InnerCalculate` 与 `CalcByOperator` 相同，沿用原公式解释器。普通、超限和真实伤害的外层结算发生变化。`CombatNumericalCalculationEnv-3217420.cs` 确认从原表读超限精通分母 100、直接伤害分母 4000，并使用属性 221／234 两段击破倍率及属性 232／233 克制增伤。共享伤害函数接入这些公测差异，旧调用仍按三测规则。真实伤害的公测数值计算输出为盾前值，盾消费、实扣与回调待原队伍运行时验收。
- `xiaoyu-e-leaf-replay.json` 使用小玉 Lv.50、0 弦基础属性与公测星鸣 Lv.1 的真实元素 `101010026` 和等级覆盖行 `9925`，在显式 500 防御、非暴击、允许本次回能的样本中算到原始公式 167.5、盾前伤害 104.59538、削韧 33.5625、回能 0.36。验证范围为一个已绑定的伤害叶及三项基础计算。Python 摄入回归 167 项、数值／来源／装配／原 Worker 回归 7 文件 46 项通过。

## 已接入原工作台的公测候选

- `compile-input-programs.py --expand-owners` 现在按公测原生英雄技能和培养表扩展 23 人、895 个技能声明、712 个实际技能控制、1,165 个形态。弹体按当前资源路径绑定 389 次角色来源，定弦元素按本级原表闭合。输出在 `owner-sources-r2`，生产按角色加载的 JSON 在 `src/data/generated/cn-character-sources/cn-pc-3217420-planning`。旧角色缓存与公测缓存按来源分别加载。
- 无头核心接收 3217420 的独立合同，实际时间轴与战报采用公测数值规则。已核对当前主技能帧数、独立元件停止、镜头输入屏蔽和两类曲线末关键帧。结缘周期回能按公测 `SpElement` 读取实际接收者的回能增益。参考无障碍的固定 Boss 场景只绑定匹配当前小玉 A3 射线参数的分支。
- `cn-boss-public-beta` 模式在原 Workbench 提供公测候选，由真实构建的 `dist-preview` 验收。1440px 和 390px 均实拖小玉星鸣与一整套五段普攻，保存刷新后重算得到同一六输入时间轴、7542 伤害和 961 削韧。战报无待结算伤害，星鸣无敌 Buff `700000` 仍留来源诊断。回执见 `browser-verification/workbench-1440.json` 和 `browser-verification/workbench-390.json`。Python 摄入 167 项通过，相关旧版与共享核心回归 5 文件 63 项通过。
- 最终构建在桌面与窄屏均核对到「公测战斗报告」标题，并恢复了原样本的三测动作 ID、时点和来源 `2451868`。报告界面回归 71 项、装配与 Worker 加载回归 7 项通过。生产引用审计通过，无未引用源码或意外的仅测试文件。
- `runtime-census-initial.json` 留存首轮 92／103 个生成战报的基线。`runtime-census-before-summons.json` 留存其后 12 秒单输入通过的 103 个入口，7 个有待结算伤害、62 个有未接效果。11 个原拒算分别追到光元素 951、莉莉条件 Buff 依赖、红宝石形态准入、卡塔露共享盾与兰香子驱散。最新 50 秒报告见下节。
- `switch-native-objects.json` 来自 3217420 有效清单中实际的切人主／退场图与全局战斗配置，按物理切片核对 CRC 后解出。两张图与三测的序列化图结构一致，当前可用角色离场行为均为 199001，切人资源上限 3、开场 0、恢复 8 秒、状态冷却 400ms。当前 `PlayerSwitchSystem.OnUpdateSwitchEnergy` 和 `WaitActiveSkillEnd` 相关方法一致，`ForceSwitch` 的空间路径有变，比较见 `switch-comparison.json`。

## 公测队伍回放与公共效果

- 上述公测切人来源已接到切换资格、退场等待和工作台追加时点。共享结算使用公测前台窗口，避免把已排出的切入角色动作误判为后台而跳过。`node work/cn-open-beta-3217420/runtime-smoke.mjs production team` 实算寒悠悠与小玉三次切换。首切实际执行星携 `10100322` 和 `10101021` 并造成伤害，第三次切换在二者冷却时仍成功。退场星携在 7320ms 完成，小玉 13000ms 切出按原执行状态停止，后台输入对照被拒；六个实算技能、4823 伤害、1436 削韧、零待结算伤害。
- 光追加 951 按当前元素的 `ignoreDamageEvent` 保留出伤并跳过伤害回调。红宝石形态门槛用同一元素队列读已执行的层数。卡塔露共享盾读取 Source 常驻防御，参考面板的护盾增益按当前 `battle_info` 默认值参与。兰香子自身驱散按 `ImmuneElement.SelectElement` 的友方筛选进入同一移除队列，其棺材伤害仍待接入。
- 条件 Buff 的公式由 `ConditionList.y` 与父项 `functionParams` 解析，摄入器现能闭合其层数依赖。`owner-sources-r3` 重建后，实际对象按来源键对比，只有莉莉新增 `102001406`、`102001409`；这份角色缓存已同步到前端生产来源。莉莉星鸣与星决分别复算 1439、2448 伤害，零待结算伤害，保留未接的 Buff 子项诊断。
- 普通自身直回按公测 `SpElement.Execute` 支持读取执行者 105。阿比星鸣从 5 SP 开始，八个 0.5 与一个 1.0 的原生回能实际入账，含命中回能合计 5.459991455078125。验收是自身执行、无英雄或奇波分享、105 为零的样本，独立实体和计时子项仍需执行者接线。
- `dist-team-preview` 的桌面 1440px、窄屏 390px 均实拖小玉星鸣与五段普攻并恢复旧来源草稿，再以七个手工输入复验双人切换、保存冷刷新与重算。双人网页样例目标防御为 0，两宽均得 8041 伤害、1436 削韧、零待结算伤害，和有 500 防御的无头样例分别记录。回执在 `browser-verification/current-team-1440.json` 与 `current-team-390.json`，构建及生产引用检查通过，Python 168 项与两组 Vitest 83／59 项通过。独立预览已正常退出，5186 上的三测供用户排轴。

## 公测召唤与回复物

- `summon-intake-3217420.json` 将原七个待结算入口的 13 条记录联到公测实际单位。寒悠悠重击 `480124`，兰香子棺材 `480141`，米砂 `480041`／`480042`，璐璐卡星鸣 `480061`／`480068` 与星决 NPC `310963`。米砂两单位是无技能槽的回复物，进入同一实例、扫描、回收与资源队列。用有效清单重新抽取三张图，逐字段对照当前图与三测等价。公测璐璐卡改用 `310963` 的原生技能槽和 `220592`／`500915` 的实际模型；只沿用共用解释器。当前预制体、动画配置、FSM 和注册碰撞体回执见 `summon-spatial-assets/unity-assets.json`。
- `compile-input-programs.py --summon-graphs ... --summon-spatial ...` 复用原技能槽、控制、等级、弹体和元素依赖编译链。四名角色的 `summon-source-r2` 已同步进生产角色 JSON，适配器继续使用同一实例时钟与队伍结算。公测棺材出生的条件从实际持有元素、接收者定弦算层数，受托子标记按父实例释放。寒悠悠一次性伤后监听支持本版配置的 10ms 间隔。能否触发仍由实际命中元素决定。
- 璐璐卡星鸣的两只灵偶在 50 秒观察内结算 10720 伤害，零待结算。星决的 NPC 在已声明到位面向 Boss 的场景使用原生 SelfPoint 回退站位参考，读取实际 AI、时钟与动画。公测根动画的四元数曲线恒定，新增原生终点夹取与循环余段，嘲讽保留原控制及禁用星结标签。50 秒单星决样例实际结算 41 次 NPC 命中，到 43020ms 到期，报告共 4410 伤害、728 削韧、零待结算。详 `smoke-staged-summon-10800213.json`。12 秒只观察到灵偶生命周期的一部分，不能用于确认完整召唤伤害。
- 兰香子星鸣／星决 50 秒样本得 826／2231 伤害，寒悠悠重击样本得 368 伤害，均无待结算伤害。`480141033` 获取元素监听及无敌 Buff 仍保留未接提示。最终 `runtime-census.json` 使用生产角色缓存，在 50 秒固定 Boss 单输入普查中 23 人、103 个入口均生成战报，零待结算伤害，61 个入口仍含未接效果。
- 米砂回复物已通过实际接触正例。`smoke-pickup-10700212.json` 使用声明随机种子 1，在原 2 米固定 Boss 参考中四件回复物接触站立胶囊。`pickup-team-replay.json` 核对双人八次入账，四次分享沿公测 `SPSystem.OnTransmit` 使用拾取者已经计算的 SP 增益，执行者 105 增益 0.004，每人每次生成约 1.004 SP。默认种子在此前的单输入样本中出生落点不接触，符合该样本的实际重叠检测。
- 真实切出璐璐卡后派生的友方召唤使用本版 2053 治疗公式，读取 Source 常驻最大生命。`summon-team-healing-replay.json` 对照璐璐卡 12000 与寒悠悠 20000 最大生命，寒悠悠的六次实际治疗各 360，共 2160。该路径的受疗触发 SP 按公测增强标记在实际各执行者上计算。桌面与 390px Workbench 在最终 `dist-summon-preview` 各实拖星决、切人、排入寒悠悠星鸣，保存冷刷新并重算。两宽均得 8399 伤害、1043 削韧，NPC 结算 41 次，其中 39 次在切出后，零待结算伤害。旧三测草稿及单人五段普攻同步复验。见 `browser-verification/current-summons-1440.json` 与 `current-summons-390.json`。
- 召唤核心 19 项、相关角色与元素 75 项、根运动和控制 29 项、回能 26 项、退场治疗和目标控制 31 项各批通过。Python 摄入 168 项、生产引用、候选构建通过。独立网页复验完成后关闭，其通过的构建已用于原 5186。

## 公测装配候选

- `compile-input-programs.py --loadout-roots` 从 3217420 解码 98 个装配控制、642 个依赖对象，无不完整的根。复用共享装配队伍结算；37 条缺精确技能等级行的品阶依据公测 `AliveSkillSystem` 读取一级配置，数值覆盖仍按实际合并技能等级。66 个可达的动态品阶档位均有来源，6 档涉及暂缓的 115／118。
- `loadout-audit-r4.json` 按公测数据编译原生效果，生成的 `src/data/cn3217420LoadoutEffects.json` 含 366／453 个可自动接入的灵子或动态品阶档位和 9／10 套四件套。枫糖装备「未来之星」与「复奏之章」的无头双人轴验证两名队员在同一次触发实收效果，4494 伤害、640 削韧、零待结算伤害，见 `loadout-team-replay.json`。
- r4 单人生产核心基线在 `loadout-soul-replay-3217420.json` 和 `loadout-gear-replay-3217420.json`，分别为 66／77 和 66／67。可执行装备样本的唯一失败是昂扬巡礼读取目标元素 40。

## 公测破绽和装配联动验收

- `compile-input-programs.py --weak-point-config switch-native-objects.json` 核对 3217420 全局配置的当前有效切片，实际字段 `weakPointInjectElement=40`，解出元素 40、43、41 并接入 23 人的现有目标来源。公测 `WeakBreakStateMachine.ChangeState` 同步调 `WeakBreakPerformance.CreateBreakOutline`，主控完整击破当帧挂上破绽，进入结束期时置释放，原始存在性保留到当帧清理。三测的下一次更新规则仍由它自己的来源选择。单测覆盖破韧命中、进入回调、同帧后续来源和自然结束。
- `weak-point-loadout-replay.json` 记录实际昂扬巡礼对照。260ms 击破挂上破绽，520ms 伤害前条件通过并给佩戴者 15 秒增益，4220ms 普攻按 Tag1 的参考消费规则执行，随后读取层数为 0。无击破对照全程为 0。公测 `SpecialElement.OnReceiveDamage` 有相同消费及子项逻辑，当前主程序集直接 CIL 没有引用该方法。这里保留已声明的固定 Boss 参考消费，实机的回调递送仍待证实。67／67 合法装备样本回放通过。重跑无装配的 23 人 103 个公开入口与原 50 秒普查逐项一致。
- r5 通用属性与累计消耗编译接上林间舞会、月下秘仪共 10 档。共用来源顺序还原了红宝石检查型印记包注入弹夹 LayerControl 的分支。月下秘仪实排验证普攻停止后出现带 300 标签的会心伤害与前台实耗火印记后出现带 300 标签的 20 秒会心率，林间舞会在米砂实际星携退场时给两人属性 21、22，24 秒到期。灵子单输入 68／77 生成完整战报，见 `loadout-refinements-replay.json` 和 `loadout-soul-weak-point-replay-3217420.json`。
- r6 长空协奏由本版 `1999991192` 的实际共享印记消耗驱动，受益人为前台佩戴者。增伤 800、标签 307／308、15 秒、上限三层，按装备档位相同规则进入公共属性账本。实排的同装、同输入、仅将增益标量置零对照为 32153／31940 伤害，削韧 3005，能量均为 -100。全部十套四件套技能现有可执行来源，满级样本中八套准入、两套受暂缓的 115／118 限制。
- r6 静态装配矩阵 17,840 格中，15,990 格完整、320 格因 115／118 暂缓、1,530 格须补灵子阶段。动态装备与套装的 68 个合法固定 Boss 单人样本均生成战报，见 `loadout-growth-r6.json`、`loadout-gear-r6-replay-3217420.json`。单输入普查只覆盖实际触发分支。
- r6 独立网页构建 `dist-loadout-preview` 的入口为 `index-Dyw_nlqI.js`。桌面与 390px 均在原工作台实拖枫糖、米砂和寒悠悠三个技能、加入两次切人、保存刷新恢复装备并重算。未来之星、复奏之章在 4000ms 同时给三人，分别在 19000ms 和 34000ms 到期，两宽均 3147 伤害、955 削韧、零待结算，见 `browser-verification/current-loadouts-1440.json` 与 `browser-verification/current-loadouts-390.json`。生产引用审计通过。两个隔离预览在测完后退出。
- 更新后五文件 28 项相关 Vitest 全通过。Python 摄入套件首轮同名输出冲突用例有一次只计一份表，单独重放保留两份，整套复跑 168 项通过。保留这次间歇结果，未修改摄入器生产逻辑。5186 现场 HTTP 核对仍为用户试排构建 `index-CvGDFewk.js`。

## 继续接线

1. 继续覆盖培养及队伍中的派生物件、第一被动和各自进退场。璐璐卡类型 3 影分身 `480184` 属于原生 `10800212` 的形态 1，继续追随实际形态选择入口。全量切换时需重新检查截至 39 秒的默认无头窗口与较长工作台轴的差异。
2. 继续完成实际培养、长轴与角色机制组合。115／118 延续暂缓。法兰塔入场 `111001125` 的公测槽位数组和无标记分支已接，涉及真实标记来源的正例继续按用户此前范围暂缓。
3. 公测火灵仔、小夜蝠和笑般若已走同一套普通响应、指挥、特技和星结合击核心。继续按当前出战来源覆盖其余搭档，优先多响应槽、元素印记与奇波自身属性效果。多人联携 `110011` 已追到服务端回执的 `sumDamage`，后续按实际多人回执核对。固定 Boss 2 米、无来袭、默认命中，第二被动统一未接线。
4. 5186 正供用户试排公测角色与奇波双轴版。最新入口与历史静态资源回退路径见本文件顶部服务回执。

## 公测共享护盾与击破触发

- r7「耕种之时」五档由星携前的实际事件向 Player(100) 注入共享盾。当前 `ShieldElement.GetAddShieldHp` 的 305 读施盾者 MaxHP，263 叠加上限与后续加盾继续读已存在实例保存的首位施盾者。本轮寒悠悠 MaxHP 2200.177、星临者 1828.839。寒悠悠授盾 286 后切星临者，星临者按不同档位再次触发时加 286，切卡塔露继承 572。上限读到 2200。仅降低上限参数的运行对照截在 330，详 `loadout-shared-shield-replay.json`。
- r8「破坏大王」五档由实际韧性结算后的 `DealBreak=54` 触发。佩戴者法兰塔于 200ms 击破后，两人获得 30% 攻击，24200ms 到期。队友直接或以独立实体击破均不触发，佩戴者未击破也是阴性。合击槽 208 的子监听按当前 `TriggerTargetHelper` 解析实际 SelfPet，未带奇波无该注册。当前公开动作不含合击槽，奇波击破的正例待公测合击来源接入后验证。详 `loadout-deal-break-replay.json`。公测主程序集内 `TriggerElementConfig` 没有读取序列化的 `sustainElement`，直接引用扫描见 `trigger-sustain-current-callers.json`。
- r9「捕捉『闪亮』」五档复用当前持续在战与周期属性路径。20ms 启用，2020ms 刷新，寒悠悠 7320ms 实际离场时清除，下一次周期更新之后可重加。固定 Boss 无来袭场景不执行受击清层，详 `loadout-periodic-buff-replay.json`。
- r9「碧空之下」五档按公测图将消耗后的攻击增益改为队伍目标。法兰塔开场用星鸣生成风印记，普攻叠层后在来源许可时点 8340ms 起星决。12140ms 实际消耗风印记，法兰塔和小玉获得 20% 攻击，36140ms 到期，佩戴者前置层同步清除。详 `loadout-party-buff-replay.json`。小玉先上场再切法兰塔的对照轴仍受 `111001125` 入场追击缺口影响，需在该分支接入后复跑。已找到现成 `resolveCnAfterDamageSkillCastProfile`，下一步从公测原生数组核对其 `canInterruptSkillSlotTypes`，当前导出缺此枚举数组。
- r9 静态装配矩阵 17,840 格，16,670 格完整、320 格因 115／118 暂缓、850 格待补。装备与套装合法样本复跑 68／68，灵子 72／77，分别见 `loadout-gear-r9-replay-3217420.json`、`loadout-soul-r9-replay-3217420.json`。待补灵子为新生、夜栖鸮语、羽夜的思念、充能时间、修行中。新版「新生」在木／风印记的实际 AfterGet 时打开一个 6 秒重击窗口，可复用已有英雄印记获取回执、技能槽和队伍属性执行器。
- r9 独立网页入口 `index-02LOt9qU.js`。1440px 与 390px 都完成法兰塔五档破坏大王选装、4000ms 实拖星鸣、刷新恢复后复算，4200ms 击破并确认法兰塔、寒悠悠两条 24 秒增益。两宽均为 2820 伤害、110 削韧、零待结算。见 `browser-verification/deal-break-1440.json`、`browser-verification/deal-break-390.json`。相关 Vitest 19 项、Python 摄入 168 项、生产引用及候选构建通过。

## 公测剩余五类灵子与入场读层修复

- r10「新生」五档复用英雄实际 AfterGet、技能槽和队伍属性执行。米砂自行取得木印记、法兰塔提供共享风印记均能开窗。实排的 6600ms 和 6000ms 重击各给两人 36% 攻击，13000ms 过期重击没有增益。归零对照验证重击首击实际扣血变化，削韧和回能一致。详 `loadout-mark-window-replay.json`。
- `export-managed-layout.py` 从 3217420 的 `ESkillSlotType.value__` 验证 Int32，按原生 getter 解出法兰塔 `111001125` 的 [1,2] 和芃芃 `101007167` 的 19 个槽位。只更新两个角色中这两个缺字段的对象。法兰塔入场 9380ms 实际登记监听，事件目标无标记时条件失败，随后原受阻队伍轴在 17200ms 消耗风印记并给两人碧空之下。芃芃普攻首段命中后在 160ms 派生 `10100702`，三次实际后继命中各造成 61 伤害、33 削韧。详 `trigger-interrupt-slots-source.json`、`falan-entry-listener-replay.json`、`smoke-10100701.json`。重跑 50 秒固定 Boss 普查，23 人共 103 个入口全部出战报、零待结算，仍有 60 个入口含效果诊断。普查的数值差异仅为上述芃芃后继。
- r11「修行中」「充能时间」各五档使用独立源根的所有者 Buff 和普通伤害事件。3217420 `CheckElementTypeChecker` 只读实际事件的元素 Tag 和 `conditionParam2`。佩佩地、光两路按真实伤后触发各自增益，保持触发首击原值，对照总伤害 4947／4005。充能时间由法兰塔实际星携取得本人重击削韧增益，阿比实际消耗水印记造成超限时在 10800ms 给两人重击伤害增益。详 `loadout-training-soul-replay.json`、`loadout-charge-soul-replay.json`。
- r12「夜栖鸮语」五档按原生 AND 匹配共用印记与英雄复制标签，施放星决先读取仍持有的计数，再执行移除。寒悠悠实得两层，32000ms 两人均获 1200 基点超限会心率，并验证后续真实获取从 0 层起累计。详 `loadout-owl-soul-replay.json`。
- r13「羽夜的思念」五档复用元素获取与周期驱散。夏儿收到阿比给队伍的水印记，1640ms 获同一 Buff 下的两条重击属性。阿比于 10800ms 消耗水印记，10900ms 原生定时检查光、水库存后清除父子。详 `loadout-feather-soul-replay.json`。
- r13 静态矩阵 17,840 格，17,520 格完整，320 格按约定暂缓 115／118，范围内未发现其他准入缺口。灵子单输入运行样本 77／77、合法装备与套装样本 68／68，共 145 个样本生成战报，见 `loadout-soul-r13-replay-3217420.json`、`loadout-gear-r13-replay-3217420.json`。
- r13 独立网页入口 `index-CYF1UQVr.js`，两种宽度均实际选装新生五档、拖入米砂星决与重击、保存刷新后复算。两份最终回执都在 2060ms／2140ms 取得木印记、6600ms 触发两人增益，均为 5349 伤害、976 削韧、零待结算。390px 首轮在 0.5 倍缩放时，起点附近一次拖拽读到 80ms，属于该视图约 83.33ms 的一像素距离。复测按一像素容差和实际落点验收，最终落在 0ms。见 `browser-verification/mark-window-1440.json`、`browser-verification/mark-window-390.json`。候选构建、生产引用和 Python 168 项通过。
- 六个相关 Vitest 文件中，首轮五文件 24 项通过，三条旧标记用例将无属性的标记记账算入属性增益。属性断言筛选实有属性项后，标记与驱散断言照常执行，该文件三项复跑通过。两条候选预览已退出。5186 仍由当时核对的试排进程服务。

## 公测动作的免疫窗口与子实例

- 3217420 的 `SpecialStateBehavior.Start/End` 以真实 `uniqueId` 注入和释放，`BuffElement.OnReset_Internal` 释放其持有子实例，`AliveElementSystem` 区分仅免疫新元素与驱散已有元素后免疫新元素。源配置 `700000` 的三个子项分别是 `700001` 免疫标签 [22,100,312]、`700002` 属性 113 +998、`700003` 驱散及免疫标签 [55]。三项已接原元素队列和队伍时间轴，重施接管自身子实例，同帧按来源顺序。相关原生引用见 `managed-code/ImmuneElement-3217420.cs`、`AliveElementSystem-3217420.cs`、`BuffElement-3217420.cs`。
- 小玉 8000ms 星鸣的自然参考在 9300ms 解除三项状态。8600ms 切人时，轨道实际在 9160ms 解除，主技能随后于 9960ms 停止。8600ms 通过星决输入打断的对照在 8600ms 解除星鸣原实例。同一父项的更新实例跨过旧 End 保持生效，标签过滤单测覆盖已有控制状态清除、同帧来项、特殊标签豁免和实际伤害类别检查。见 `action-immunity-replay.json` 和 `cnSpecialStateElements.test.js`。
- 夏儿 `109002441` 与 `109002442` 复用动作持有 Buff。两个武器流光的表现配置各带实际单位 ID，`IsCurrentUnitEffect` 用施加者的模型单位匹配。报告记录 `presentationUnitId`，表现层按工作台当前的来源记录方式处理。见 `managed-code/ConfigBuffElementEffect-3217420.cs`。
- 50 秒固定 Boss 普查 23 人 103 个公开入口均出战报，待结算伤害 0，仍有诊断的入口 60→16。与 `runtime-census-before-action-immunity.json` 对照，103 个入口的伤害、削韧和回能总值完全一致，`700000` 的 58 条诊断已由实际状态回执替代，夏儿武器流光 6 条进入表现回执。
- 隔离构建 `dist-immunity-preview` 入口 `index-CnkGZnqe.js`。1440px 和 390px 均实拖小玉星鸣及完整五段普攻，保存刷新后重算 7542 伤害、961 削韧。新战报中的两种免疫在 1000ms 生效、2300ms 解除，三测草稿按原数据来源恢复。见 `browser-verification/action-immunity-1440.json` 和 `action-immunity-390.json`。16 项元素针对性测试、80 项报告相关测试、此前 30 项旧路径及生产引用检查通过。5186 服务当前的试排入口为 r13 的 `index-CYF1UQVr.js`。

## 公测增强回能与最近调谐

- `InjectToTargetKeyFrameBehavior` 把独立实体的回执交给实际主人执行，`BulletTriggerInjectOwnElement` 用弹体所属英雄作接收者。两种已定归属的回能均接入原 `SpElement` 数值路径，由实际执行角色读取属性 105。星临者 `199001262` 的零弦条件拒绝 9 次，一弦在初能 0 的样本回 9 点。米蒂满蓄弹体 `108003165` 按公测源码回 3 次各 2 点。队友实际给出风印记后，最终星临者和米蒂分别入账 9.10794 与 6.04797 点。详 `owner-sp-replay.json`。
- 现有依赖摄入器从 3217420 `game.RESONANCE_ELEMENT_ID` 与 CLR 的 `Macro.EStackElementType` 读取九种调谐，按运行时引用闭合默认元素及随机前置 407。原公开源缓存只补两种星临者，每种 19 条运行时引用与 63 个源对象。见 `managed-layout-runtime-stacks.json`、`runtime-stack-intake-report.json`、`runtime-stack-production-sources.json`。
- `199001260` 复用同一玩家的最近取得记录。空库存样本未补层，法兰塔提供的 2 层风在两种星临者的星鸣里都升到 3 层。寒悠悠先给足 5 层火的样本按参考随机抽到水，先补水 0→1，再按火的 5 层上限处理原类型补层。见 `recent-tuning-replay.json`。
- 103 个固定 Boss 单输入均出战报，待结算伤害为 0。与 `runtime-census-before-owner-sp.json` 对照，默认满初能与空调谐库存的三值总量一致，仍有效果诊断的入口 16→11。正向回能和调谐数值由前述实排样本验收。
- 隔离候选 `dist-owner-effects-preview` 入口 `index-CpLF5Q46.js`。1440px 与 390px 都在原工作台配置一弦、实拖法兰塔和星临者星鸣、切人、保存、刷新后重算。星临者在 8280ms 将风从 2 层补到 3 层，9 条回能合计 9.10794 点，两宽均为 2930 伤害、483 削韧、零待结算伤害。三测草稿恢复和小玉整套普攻回归也通过。见 `browser-verification/owner-sp-1440.json` 与 `owner-sp-390.json`。Python 摄入 168 项、回能与调谐核心 23 项、另一次旧版队伍调谐及核心回归 15 项、生产引用检查均通过。

## 公测本人伤害过滤与角色 Buff

- 诺诺星决第 94 帧的 `199003423`／`199003424` 来自 `toOwnElementBaseDatas`。两个普通伤害元素共享条件公式 1，`SetExecutor(useEntity,useEntity,source)` 把它们交给本人。相同阶段的 `199003239`／`199003241` 另读目标和调谐库存。公测 `AliveElementSystem.OnExecuteDamageElement` 在伤害公式前查免疫，两条带标签 22 的本人伤害均由实际持有的 `700001` 拦截。空地印记和实消耗 3 层地印记两种轴均验证两条过滤回执。仅去掉标签 22 的对照保留两条本人扣血诊断。见 `nono-own-filter-replay.json`。
- 共享元素公式 2063 的 Source 属性 5、`customInt=4` 读取基础生命。三人参考生命分别为 10000／20000／5000 时，米砂的木伤与风伤均按施加者基础生命给每位队员 +26%，从 2400ms 生效到 26400ms。璐璐卡星鸣按实际等级覆盖行 7417 给每位队员 +16.25% 会心率。同一接收者的第二条 Cover 属性覆盖前一实例，父项释放按实际拥有的实例清除一次。见 `shared-base-hp-replay.json`。
- 夏儿星鸣的 `109002379` 按实际字段给抗击力 +98。零弦参考在 8020ms 随父项到期。二弦在 5000ms 切人、5460ms 实际离场时解除霸体，独立光伤 +10% 到 15000ms 到期。见 `summer-exit-replay.json` 和 `managed-code/EElementClearType-3217420.cs`。
- 50 秒固定 Boss 普查 103 个入口均出战报，待结算伤害 0，有效果诊断的入口 11→6。与 `runtime-census-before-own-filter-and-party-buffs.json` 对照，米砂星决伤害 4257→5165，来自木伤与风伤子项实际生效。
- 隔离候选 `dist-party-effects-preview` 入口 `index-BRLvcYLN.js`。1440px 和 390px 实拖璐璐卡星鸣、切入诺诺星决，保存刷新后重算。两种宽度均显示两位队员的 16.25% 会心率及 10580ms 的两条本人伤害拦截，合计 25995 伤害、1010 削韧、零待结算。见 `browser-verification/damage-buffs-1440.json`、`damage-buffs-390.json`。两批共 100 项相关回归与生产引用检查通过。

## 公测角色监听与兰香子四弦长轴

- 艾妮丝 `112002107` 沿真实接收者各自的计时器发送 `112002001`。公测子项开启回能增益，分别读取实际接收者的属性 105。三人回放切人后仍各回 10 次，基础总入账 30，有两层风的样本总入账 30.23987。见 `aeniss-sp-public-replay.json`。
- 姬瑟贝露 `112001306` 在星决第 175 帧登记敌方 EnterWeakBreakState。登记前的击破与未击破对照均无属性来项。自身后续命中及队友独立实体击破的两条轴各触发一次，三级星决的实际覆盖行 9363 给全队 +18% 攻击，属性寿命 15 秒。归零对照核对了触发命中与后继伤害。见 `giselle-break-public-replay.json`。
- 莉莉的两条 `BeforeReceiveDamage` 监听随 `102001421` 登记。星鸣样本在 24020ms 清除，星决样本在 28260ms 清除。无来袭口径覆盖两种实际注册与清除，受击触发按此前场景约定暂缓。见 `lily-guard-public-replay.json`。
- 兰香子棺木的弹体按召唤物自己的公测图出生，包含 `480141011`。`ConditionalSelectionElement.TriggerEffect` 用选择器的执行者作后继元素的 Attacker，保留 Source。出生时的加层因此读取正确持有者，三层技能的两个 `480141032` 获取回执配合 `480141033` 间隔条件触发冰印记。四弦 E→Q→E 长轴实际触发 6 次，切出后的 43760ms 与 49800ms 均给当时前台的寒悠悠。升层属性按实际 Source 的基础调谐强度计算十种属伤，留场冻结保留公测的禁用星结位。长轴 21445 伤害、5717 削韧，零待结算伤害与动作效果诊断。见 `lan-ice-public-replay.json`。
- 50 秒固定 Boss 单输入普查仍为 23 人 103 个入口，均出战报，待结算伤害与效果诊断均为 0。和 `runtime-census-before-public-role-listeners.json` 对照，兰香子星鸣伤害 826→1492、星决 2231→3791，艾妮丝星决净回能 -100→-90。详 `runtime-census.json`。
- 隔离候选 `dist-role-listeners-preview` 的 1440px 和 390px 回执均完成艾妮丝实拖、切人、保存刷新后重算，显示两位接收者各 10 次回能，入账窗口 3160–21140ms。小玉整套普攻与旧草稿恢复也通过。见 `browser-verification/role-timers-1440.json`、`role-timers-390.json`。相关核心、队伍与报告回归、生产引用及候选构建通过。
- 同版本核心重新跑过 `loadout-growth-r13.json` 的 77 个灵子和 68 个装备、套装合法样本，均出战报。见 `loadout-soul-role-listeners-replay-3217420.json`、`loadout-gear-role-listeners-replay-3217420.json`。短链旧夹具按当前 3217420 星决后的七连段和星鸣的实算衔接窗更新，顶部版本文案按草稿来源显示，最终候选入口 `index-DzCioX2O.js`。

## 公测奇波指挥和合击来源

- `compile-input-programs.py --pet-field-config switch-native-objects.json --pet-id 500005` 复用现有控制及等级绑定。公测火灵仔的闪现、火环为 `50000503`、`50000502`，主玩家 5、100 帧，伤害叶 `500005067` 的五档覆盖为 20360、24430、30540、36650、40720。隐藏轨 1 的后继全为免疫，按无来袭场景投影。退出 1 秒、入场表现 1.5 秒及回能分发比读取 3217420 全局配置和 `DamageElementBase`。源文件见 `pet-source-r2/pet-source-500005.json`。
- 23 位英雄的槽 5 都已产生指挥回执和三次火环命中，奇波闪现不扣能，火环扣 100。公测等级 1／21／41／61／81 分别取特技 1–5 档，空能量指挥报错。小玉切寒悠悠后，两只同种搭档仍各自扣能、按各自等级出伤。详 `pet-command-public-replay.json`。三测奇波源按 2451868 显式加载，两套奇波回归共 64 项通过。
- 同一队伍效果队列复验公测星之种和安睡吧，宝贝。星之种按本次实际等级行给奇波附加 14% 火伤，特技结束的事件回到佩戴者。安睡吧，宝贝给自己搭档附加 28% 火伤。把各自源行的属性值归零后，三个火环命中均为 26，原档位回放分别为 30 和 34。详 `pet-loadout-public-replay.json`。原有固定 Boss 103 个公开入口重跑 50 秒均出战报，待结算伤害与效果诊断均为 0。生产引用检查通过。
- 桌面 1440px 和窄屏 390px 的原工作台预览都完成火灵仔选择、小玉实拖指挥、设置 81 级、保存冷刷新及重算。1000ms 指挥，1080ms 扣能，1480／1600／1660ms 三次命中，共 159 伤害、195 削韧。见 `browser-verification/pet-command-1440.json` 和 `browser-verification/pet-command-390.json`。独立构建 `dist-pet-command-preview` 入口 `index-D1O2JHdM.js`。原 5186 提供 `index-DzCioX2O.js` 供试排。
- 单人星结合击由公测引导明确为携奇波把架势削至合击点后限时输入，界面和键盘都走 `EMainPetBreakSkill`。奇波 601 槽中火灵仔为 `50000504`，公测控制 40 帧出伤，叶 `500005074`。璐璐卡 `10800212` 形态 1 在 191 帧生 `480184`，原生寿命 15.2 秒；该表行类型 3 分派 `ShadowGhostItem`，空技能槽。出生用 9 米阈值判定是否移动。璐璐卡的星结合击 208 槽另指 `10800226`，其目标伤害叶为 `108002106`。
- 多人连携的 `110011` 使用 `GetLinkDmg()`，9,462 个原生伤害参数对象中有四个叶引用它，`1999993001`、`1999993003`、`1999993004`、`1999993014`。当前托管映像唯一直接的 `SetLinkDmg` 调用是 `SkillService.OnProtoBreakCombineSkillAttackStartSync`，把回执的 `sumDamage` 写入 `lastAttackPlayerId` 的当前英雄，绑定 `targetUuid` 后按人数和本地控制权派发被动 `19999993`。本地模拟战路径在这条回包处理前退出。

## 公测火灵仔普通响应与弹体

- `read-pet-ordinary-pose.py` 从 `pet[500005]`、`unit[200041]` 和 3217420 实际清单读原 prefab、World Playable 和三个关联片段。Animator 根下 Spell 局部位置为 (0, 1.1, 0.4)，各片均有 84 个绑定且无 Spell 轨，三段根位移及旋转曲线为常值。入场参考由公测 `PetEntity.ResetPosToControl` 读取 `petEnterOffset`。原方案直接读取切片曾遇到 Unity 归档配置缺失，复用 Extractor 的现成读取配置后成功。详 `fireling-ordinary-pose-3217420.json`。
- 编译器的 `--pet-ordinary-pose` 将当前姿态和槽 1 控制 `501051` 绑定到共享弹体运行时。80 帧控制的第 11／20 帧发射 `50105101`，碰撞后按同名伤害叶及 1 级覆盖 1090 独立扣血。205／206 的控制、等级绑定和元素逐项复核。详 `pet-source-ordinary/pet-source-500005.json`。
- 23 位英雄分别执行一次合法普攻，火灵仔共出生 46 枚弹体并造成 46 次独立扣血。小玉样本 260／400ms 发射，780／860ms 命中。720ms 切人后两枚都按原搭档归属命中。搭档在 360ms 收到独立指挥的核心对照只发出首枚，该枚仍在 780ms 命中；600ms 的英雄指挥输入被实际来源窗口拒绝。详 `pet-ordinary-public-replay.json`。23 位指挥入口、五档特技和两项灵子实际伤害对照复跑通过。
- 原工作台独立预览 1440px 和 390px 均实拖小玉整套五段普攻和 9000ms 的奇波指挥，冷刷新恢复六个动作与配置，报告内四次普通弹体先后命中，再结算五级火环三段。候选复用 `dist-pet-command-preview`，入口 `index-DsobtN2g.js`。两处测试端口均已退出。5186 实查仍提供上一轮使用的 `index-DzCioX2O.js`。见 `browser-verification/pet-ordinary-1440.json` 和 `browser-verification/pet-ordinary-390.json`。
- 星结合击接续位置已定位。`PreWeakBreakSystem.UpdatePreBreakThreshold` 从实际前台、搭档状态和敌方距离、连通、弱点条件选择目标。`MonsterData.IsCanJointStrike` 读取低韧大合击标志；合击点分支还检查 `WeaknessPointIdx`、剩余窗口、请求中及已释放状态。目标已进入击破时，这一层的选敌关闭。`SkillUtility.CastJointStrikeSkill` 共用实际锁目标，取奇波槽 601 并将英雄动作交给 `JointStrikeSkill` Fluent 行为。

## 公测角斗蜥合击点窗口

- 从 3217420 的 `enemy[311004]` 读取教程参考角斗蜥，`kinsAtkPoint=7000`，`breakPoint=2500`，`kinsHitTime=1000`。`game.PET_BREAKSKILL_TIMER=10000`。导出命令为原 `compile-input-programs.py` 的 `--joint-strike-enemy-id 311004`，产物 `joint-strike-targets/cn3217420JointStrikeTargets.json`。
- `MonsterEntity` 先登记 `WeakBreakSystem` 后登记 `WeaknessPointToBreakSystem`。参考时钟按每次更新的实际剩余韧性读取合击点，合击点窗口使用同一局部时钟，低韧大合击随目标击破或阵亡结束。小玉源轴在 1200 参考韧性下于 7600ms 开合击点，10280ms 开大合击，追加星决轴的 17760ms 实际击破关闭窗口。小玉切寒悠悠的源轴，两人削韧在同一目标上于 8180ms 打开合击点。详 `joint-windows-public-replay.json`。
- 工作台通过共享草稿字段 `targetJointStrikeEnemyId` 选择合击点来源。首次浏览器验证发现字段在更新入口被默认面板字段校验丢弃，已在同一默认面板登记该字段。1440px 与 390px 均实拖星鸣、五段普攻和星决，刷新后保留角斗蜥及 1200 韧性，重算得相同的两段目标窗口，三测草稿也可恢复。见 `browser-verification/joint-windows-1440.json`、`browser-verification/joint-windows-390.json`。预览入口 `index-WwoTsYXE.js`，验完已退出两处端口，原 5186 实查仍供 `index-DzCioX2O.js`。
- 23 位角色的公测 208 槽都有当前控制、免费用和 `useOneBreak` 伤害源。22 位技能标签是 17，米砂 `10700226` 是 15，寒悠悠还走弹体图。原生 `JointStrikeSkillCastSkillAction` 在同一动作内先发奇波 601，再发英雄 208；预队列锁定弱点，慢时钟作用于非玩家，玩家位移时长读取 `jointStrikeSkillDisplacementTime`。已核对当前源码 `JointStrikeSkillBehavior-3217420.cs`、`JointStrikeSkillCastSkillAction-3217420.cs` 与 `WeaknessPointToBreakSystem-3217420.cs`。
- 13 项击破时钟测试通过，覆盖同帧跨阈值、局部时钟暂停、击破与阵亡关闭。生产引用检查通过。50 秒回归 103 个原公开入口均出战报，待结算伤害与效果诊断为 0。`ConfigEventBridgeBehaviorData.allowJointStrikeSkill` 提供英雄当前动作的合击输入窗口，默认小合击受 `useOneBreak` 命中及目标锁定标志调度，持续时间读取角斗蜥的 `kinsHitTime`。

## 公测星结合击配对

- 源编译器以 `--pet-joint-strike` 取火灵仔槽 601 和同版入场时长、慢时钟曲线，保留原普通技与 205／206。档位原生叶 `500005074` 与英雄 208 槽走原共享队伍结算。曲线以原始 Q16 键归一到现有读取器，产物 `pet-source-joint-strike-r2/pet-source-500005.json`。
- 输入前缀按最终扣血、削韧和目标时钟读合击窗口，核对前台、实际搭档、技能冷却和输入屏蔽。配对预动作使用当前固定场景的 20ms 网格及原生位移等待；非玩家使用原生慢时钟。到起手帧先派发 601，再派发 208。初次复验先后修正曲线 Q16 形状、事件顺序索引、零费槽回能对账和奇波技能标签归属，保持与同队其他技能共用同一路径。
- 小玉小合击在 8200ms 输入，两者于 8420ms 起手，9100ms 两侧分别扣 180 和 49。小击破由先发生的命中触发，于 10120ms 进入结束期。大合击在 14000ms 输入、14220ms 起手，14900ms 实际命中清空剩余韧性。寒悠悠在切入后可用同一目标窗口发出弹体形态的 208 槽。过早输入被实际窗口拒绝。详 `joint-strike-public-replay.json`。
- 23 位角色按各自一次合法普攻和真实削韧打开目标窗口，再与火灵仔完成配对。双方均有实际扣血，23 条均产生战报，效果诊断为 0。统一用一条切人轴的首轮试验有角色落在关闭窗口或入场屏蔽期，后续矩阵用各自实际前序削韧和已停技时点，保留原生许可校验。详 `joint-roster-public-replay.json`。
- 1440px 和 390px 两种视口都完成选择角斗蜥和火灵仔、实拖小玉五段普攻及星结合击、保存冷刷新并计算。角色名取同版来源。14000ms 的合击动作保留在轴上，双方 14220ms 起手、14900ms 各自扣血并进入击破。初始奇波能量选 0，起手前通过实际前序命中取得的能量在合击时保留。详 `browser-verification/joint-strike-1440.json` 和 `browser-verification/joint-strike-390.json`。
- 50 秒下原有 103 个公开动作入口均出报告，待结算伤害与效果诊断为 0。火灵仔普通发射、火环以及星之种和安睡吧，宝贝的火环加成均复验。独立候选 `dist-pet-command-preview` 入口 `index-l1rF9Lij.js`，两处验收端口已退出，5186 实查提供原试排入口 `index-DzCioX2O.js`。当前 `pet` 表有 250 个战斗标记行，其中 239 行有特技与合击槽。后续按真实可用性和当前槽位、元素及轨迹验证其它搭档。

## 公测奇波来源批量扩展

- `pet-control-shapes-3217420.json` 核对了已标捕捉、带特技及合击的 21 条单普通槽，以及火灵偶、焰灵偶和水灵偶的多槽样本。火灵偶的第二槽响应标签 80，水灵偶的第一槽响应 80、第二槽响应 10。公测 `PetResponseConditionhBase.GetSkillByHeroSkillEvent` 按实际标签、就绪状态及最小槽号选择。标签 0 的 AI 普通技和标签 80 的事件须按实际来源接入。
- `compile-input-programs.py` 支持同批读取多个姿态回执。按同版程序的初始轨组掩码，保留小夜蝠默认可见的组 1。工作台按奇波 ID 读取同版本缓存，伤害按原生元素取对应属性，混队从各搭档自己的 prefab 挂点计算。三个当前缓存由 `pet-source-box-catalogue` 编译，火灵仔、小夜蝠、笑般若共用出战目录。
- 角斗蜥的原 prefab `pre_2_81_500042` 按回调登记提供两个胶囊体，固定姿态按单位缩放 0.8。小夜蝠、笑般若的箱形弹体在该体积上计算实际接触，公式取 `BulletHitParameter` 的半尺寸及 `CalculateSweptBoxWithMoveAxis`。小夜蝠的 Spell 挂点相对 Animator 根为单位旋转，跟随挂点旋转的发射使用同一世界方向。竖直时按 [Unity LookRotation](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Quaternion.LookRotation.html) 的前向旋转。详 `fixed-boss-bullet-body-3217420.json` 与两份现版挂点回执。
- 笑般若的环形普通技按原生局部 XY 布局与第二发延迟调度，直线弹体按实际锁点重定向。它的合击 `maxTargetCount=-1` 沿用源代码的正数才限额分支。小夜蝠合击的冻结源插值为 3，`FreezeManager.CheckFreezeFrameEnd` 在自然结束时先清除该值再调用 `Complete`。当前帧钟按这条自然结束路径验收。
- 两个新搭档均完成合法普攻、1／81 级特技、星结合击、同轴与火灵仔混队。笑般若普通技两次独立命中，特技包含一段开场与十三段后继，合击一次扣血。小夜蝠普通响应、两档特技和合击各有实际扣血。见 `pet-catalogue-500319-public-replay.json` 与 `pet-catalogue-500573-public-replay.json`。
- 桌面实际选择小夜蝠，窄屏实际选择笑般若，均拖入小玉整套普攻和指挥，保存冷刷新后恢复已选搭档与 81 级设置并重算。报告无待结算和浏览器错误，三测旧草稿同时复验。见 `browser-verification/pet-catalogue-500573-1440.json`、`browser-verification/pet-catalogue-500319-390.json`。独立候选 `index-B787ee6z.js` 验完后已退出两处端口，原 5186 实查继续提供 `index-DzCioX2O.js`。
- 四个碰撞与击破测试文件共 49 项通过，50 秒固定 Boss 的 103 个原公开入口全部出报告，待结算及效果诊断均为 0。火灵仔星结合击及两项灵子对照通过。公测 23 位英雄的已编译控制中定位到 29 条标签 80 广播，后续可用实际动作顺序核对多普通槽的原生优先级。

## 公测角色与奇波双轴

- 原 `TimelineGridPreview` 在公测固定 Boss 工作台为每名角色显示动作轴和对应奇波轴。特技输入以同一草稿 ID 进入已有奇波调度，角色占轴由自己的技能保持。只安排奇波指挥、角色与奇波重叠、能量不足提示均通过公测来源核心测试。
- 自动跟招从核心施法起停回执生成，跟随来源动作重新计算。星结合击两轨对齐同一次准备输入，同帧施技，两侧时长分别读取实际截止。拖动任一侧保存一条合击输入。
- 小玉星鸣与火灵仔火环并发曾将奇波的伤害带入角色监听的前置读数，导致报错。当前由两条结算路径按施法实体接收事件，奇波命中仍按相同伤害叶入账。复跑并发、光印记、奇波和队伍相关测试。
- 桌面与窄屏实拖合击奇波侧及跨轨多选，验证双轨同步、拖动中的第二次指挥冲突、保存冷刷新、原三测草稿恢复和双方伤害。小玉星鸣在 8600–13220ms 占角色轴，火灵仔指挥与特技在 9400–11200ms 占奇波轴，三次火环结算。见 [候选桌面](browser-verification/pet-timeline-1440.json) 与 [候选窄屏](browser-verification/pet-timeline-390.json)。

## 公测奇波全目录批量接入

- 用户要求按共用框架接入剩余奇波。`compile-input-programs.py --pet-inventory` 从 3217420 生成 250 条战斗标记行。219 条有捕捉或图鉴信号，其中 217 条同时具有闪现、特技、合击，另外 2 条缺配置。22 条完整技能槽的隐藏候选保持在来源普查中。公开普通技共 155 个不同控制图，覆盖标签 0、10、80 和 10／7。详 `pet-batch-inventory/pet-inventory.json`。
- 首轮批量得到 216 份控制闭合缓存，包括 212 个公开条目。`DataPropertyUtility.InitPetData` 证实闪现和特技取列表第一行，普通槽按列表行号重分配。已修复批量解析中对应的重复槽与闪现候选处理，个别元素或被动原表缺项仍保留来源诊断。
- 已从有效清单及依赖切片批量读出 4 个基础奇波 AI 图和 8 个子图。合并编译验证 `PetResponseSkillSystem` 的标签优先级、`CheckSkillCastCondition` 的就绪与按权重选槽和 `SkillCDManager` 的冷却组。详 `pet-battle-ai-3217420.json` 及 `managed-code` 的同版方法。批量弹体使用固定 Boss 默认命中参考，现有精确挂点样本仍走原轨迹。
- 67 项既有奇波与范围回归通过。首轮分组实际回放已产生直接伤害、多响应槽和合击结果，也发现了同帧弹体出生、施法演出的输入控制和坐标相关子弹分支，正在按共用规则回归。仍需用带 AI 的新一批回执跑全目录、核对效果缺项并验收工作台。5186 当前提供已验收三只的双轴版。
- 吸收客户端空目标元素处理规则后，216 条可见奇波已编译。500562 缺少 `unit_property[500562]`，500078／500182 没有普通技、特技和合击列表。未使用近似奇波代填。新回放阶段见 `pet-batch-current/`。Python 摄入 168 项及奇波、工作台占轴 76 项回归通过。
- 四批固定 Boss 回放及 `sync-pet-batch.mjs` 判定 29 条通过，和之前通过的 3 条去重后录入 30 条，共新增 27 条。已修复批量目录缺少 `initialLevel` 的初始选装问题，候选使用 `dist-pet-batch-preview`。下一步在真实候选页验证冰速狼的 AI 普攻、鹰嘴兽的双槽跟招，以及两者的合击、保存和重算。通过后可更新原 5186。
- 剩余回放依赖集中在投射物的坐标分支、状态量读取、弹体 Own、变换注入和部分有条件的目标属性效果。已接入来源绑定的奇波 Own 及共享印记，新的共用修复需要重跑整个对应分片，旧快照的失败作为定位证据。实时结果与待补原因写在 `pet-batch-current/pet-catalogue-acceptance.json`。
- 追加 `shared-effects`、`mark-provenance`、`own-heal`、`travel-healing` 四批补测。奇波实际施法回执沿用队伍印记获取、属性和衰减。直接治疗按实际攻击者面板为英雄及奇波接收者执行，奇波受疗按固定场景的出生满血入账并保留溢出。恒速无贴地直线、追踪弹共用标量路程和切换控制器的原生距离读数，仅声明固定默认命中参考。54 条通过现版样例，工作台源目录去重后 55 只。水灵仔特技回血、风灵仔／风灵偶弹体路径已过无头回放，网页候选待验。
- 原始结算候选的补测仍有 162 条，集中于原生监听、目标属性、周期伤害与特殊的坐标查询。`element-cohorts` 回执新增失败元素复合来源及待结算原因，用来按行为共性修复。
- 追加 `element-cohorts` 复测覆盖 105 条，合并判定 57 条通过。其后把战斗结束清除的减益接入目标属性状态，把奇波自身和持有 Buff 的战斗生命周期属性加入同一个属性队列。`battle-lifetime` 回放验证这些分组。公测 `BulletBoardCastBehavior` 和 `BulletConditionSkillBoardCast` 的同一持有者、同控制、出生后广播关系已接弹体事件条件，等待同版补测。
- 合并 `battle-lifetime` 与 `board-casts` 后 72 条通过，原已验收条目去重后的下一批候选 73 只，原址仍供 55 只。已为临时自身元素接实际行为结束释放，也按 `BulletShoot.OnShot` 和 `EntityManager.CreateBullet` 跳过发射表中 ID 为 0 的空位，保留该位的原生时钟。当前 `current-replay` 重新验证全 216 条，后续 `source-bases` 补测来源基础属性与破绽标签。同步可指定多批 `--retry=`，以命令顺序应用已完成回执。公测角色、奇波治疗、目标元素、弹体及三测回归共 81 项通过，旧测试已按实际 Hero 与 Player 接收者核对各三条来源回调。
- `current-replay` 四份各 54 条完成，`source-bases` 复验 21 条。75 条通过当前矩阵，笑般若继续使用原已验证的空间来源，现版复跑两次普通技、14 次特技伤害及一次合击。工作台目录去重后 76，只剩 140 条有来源的公开候选待实现或补验，另有 3 条原表缺项。火灵偶等的属性生命周期、弹体空位及破绽读取覆盖的两组回归为 81 项和 75 项，通过生产引用检查。
- 后续共用机制的输入证据集中在 `pet-batch-current/pet-catalogue-acceptance.json` 与 `pet-batch-retry-current-replay-*.json`。六个旋风弹共用 `50406202` 的奇波停技计数与形态切换，类似冰浮游炮、光弹也以实际施法计数切换，需先编译并绑定非默认形态。通用流血元素 `14003` 使用活跃层数、来源攻击快照和严格时间比较，需要统一目标周期队列。直接回能按同一技能等级表、实际 Hero／Pet 接收者接入资源账本，`direct-sp` 小批复验中。
- `direct-sp-verified` 中小音浮、乐乐蛙、音霸蛙分别向实际英雄和奇波到账 2、7、约 8 点能量。原生弹体变量按单弹体键写入，条件读取先于本帧动作执行。弹体近似比较与 [Unity 2022.3 Mathf](https://github.com/Unity-Technologies/UnityCsReference/blob/2022.3/Runtime/Export/Math/Mathf.cs#L1711-L1728) 对照。有限周期伤害已沿用目标元素更新队列，共用父 Buff 持有的循环子项与实际移除。
- `AliveData.GetOwner()` 沿通用 `owner` 字段找源，普通 `CreatePetEntity` 以 `PetData.heroEntity` 建立搭档。`pet-alive-owner-sidecall-audit.txt` 未见普通出战奇波写入通用 `owner` 的调用，`InjectToOwnElementBehavior.Start()` 因而用奇波实体作为元素来源。此前两个网页治疗样例读取了角色面板。已修正施疗和属性读取，同时避免让奇波施疗误触发英雄自身的施疗回调。已配置 76 只按实际源缓存重跑，笑般若发现暗属性削韧属性 214 的缺项并接入 `205 + damageElementalType`，旧精确挂点同样保留。修正预览 `dist-pet-owner-preview`，入口 `index-BsHdwIl7.js`，差异约 6 MiB。
- `pet-batch-native-forms` 重新闭合 221 份来源。`SkillPlayer.SwitchSkillIndex()` 按实际玩家表长度裁剪索引，已将此映射接入批量编译。自身注入计数器沿用公共事件计数器，配置出现的切形态、清除计数器、下一次施法冷却、清除形态按同一实例调度。`native-forms` 马拉松样例需要实际出非默认形态才计入。
- 发生 C 盘 50 MiB 的实测阻塞，已核对奇波回放进程退出并回收六份只含 `core.mjs` 的临时编译目录，合计约 670 MiB。恢复后增量构建成功。`runtime-smoke.mjs production compile-core` 可通过 `PROMILIA_PUBLIC_REPLAY_CORE` 为多个分片复用同一编译模块，常规调用继续自动清理临时目录。
- 最新来源目录 `pet-batch-native-forms/` 同时含普通控制与源触发能切到的非默认形态。形态初测证实浮蝶、幻蝶、冰灵偶、霜灵偶与小音浮的实轴能进入并结算对应形态。`complete-current` 把 216 条来源按三片验收，同时给有备用形态的条目加入更长的响应轴并核对备用形态实际伤害、治疗与回能。
- `complete-current` 三片各 72 条结束，87 条通过，合并已发布目录后新增 11 条。`utility-and-freeze` 两片各 13 条按实际属性变化验收纯辅助技能，并接非持续弹体顿帧。累计 93 条进入源码目录，新增 6 条尚待网页同批验收。原址 87 条已有回执。
- `pet-pose-batch-3217420.json` 批量核对 16 条发射来源，3 条首个挂点状态验证通过。`pet-pose-prefix-3217420.json` 覆盖发射前的动画状态后保留 2 条，沿用本版环形发射的局部点、角度和追踪时钟。`pet-batch-ring-prefix` 验证几何条件仍需实际分支回放。直接驱散与有限免疫在原同队元素队列中执行，准备同批补验。
- 周期伤害走同一敌方元素时钟。公测 `DotDamageElement` 保留首次施加奇波的面板快照、节拍和归属，叠层延长实例并在实际跳伤时读目标层数。诅咒的循环子项、父 Buff 移除及原生结束子项共用目标队列。汐灵偶等周期治疗沿用队伍受疗和奇波自己面板，公测 `ElementInjectorExecutor` 在每次触发保存父施加者和实际接收者。四批周期、目标及公式回归 31 项通过，并新增一项叠层和最终到期回归。
- `periodic-lifecycle-r2` 44 条分组复验确认棕木鹿、咩嗷仔、咩呜狼、羊面悍狼等流血，雾粘蛙、竖耳蝠等鬼火，猪勇力周期雷劈。汐灵偶实算为同一特技的直接治疗和五跳后续治疗，等待原址实排复验。全量 `periodic-final` 首轮两片因 C 盘不足退出，其他两片继续，失败片改串行重放。回执改用原子写入，后续可继续按机制分组。
- 回收 4 份已退出的临时编译模块和 6 份不在 5186 根目录或回退列表内的可重建预览，清理时 C 盘从约 1.0 GiB 回到 4.1 GiB 可用。旧独立预览的浏览器验收回执与截图仍在 `browser-verification`，现行服务根与历史回退目录继续供原地址使用。
- `periodic-final` 四片各 54 条闭合，已发布 109 条全部仍通过。以固定 Boss 仍在施法为原因限制追加长窗口后，`control-and-observation` 补测 19 只。共用目标控制接了固定 Boss 上实际嘲讽、束缚和不会触发出伤的敌方监听。个人护盾从直接接收者注入，共用有序护盾账本。`personal-shields-verified` 验证萤萤 1600ms 给小玉和自己各 71 盾，11600ms 真实移除。含上述来源的 120 只候选无既有条目回退。
- `shared-contact-freeze` 补测 6 只。只有存在同帧删除、所有注入在可能的运动变化之前、且非伤害注入为实际已执行顿帧时，才允许固定命中下的数值不变量。洛伊莱、耶罗达与黄羽阿尔比通过，共 123 只。小星喵、落星猫与流光烬灭星喵的预循环速度曲线进入既有 Hermite 采样，循环语义与 [Unity 2022.3 WrapMode.Loop](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/WrapMode.Loop.html) 对照，余项仍由回放原样报出。
- 首批 120 候选的 390px 萤萤实排通过。桌面叶冠驼同用例连续发生占轴超时，`browser-verification/batch120-worker-trace-1440.json` 显示插入单一星鸣技后，工作台观察窗由 30 秒每次递增 30 秒，直至 780 秒。相同输入的 30 秒无头预览耗时约 0.5 秒。已使工作台的自动扩轴忽略派生普攻／跟招和还未结束的奇波块，避免派生动作把同一观察窗反复拉长。123 只候选在同一预览根增量重建，等待正式实排与原址更新。
- `pet-source-properties` 和 `pet-owned-properties` 合并 27 个样例，新增 10 只。普通改属性按 `changeType` 走原生属性号，蒜绒／蒜鸟的 `specialPropertyType` 在该分支不参与运算。驮驮龙的 Away 属性只读奇波常驻生命，持续重读的值在当前参考轴中恒定，沿用真实子元素寿命。小芽狐系共用常驻会心属性，目绒兔的周期治疗读取实际奇波 Source，按原生 TimeEvent 次数释放。相关五文件 28 项通过。
- 原生类型条件继续共用属性执行器。`HeroData.SetHeroConfig` 写入主／副元素，`PetData.SetConfig` 写入配置数组各元素。`ChangePropertyConditionObject` 的 `EntityElementType` 以实际接收者查当前位集。`pet-elemental-properties-witness.json` 证实怯影之翼仅给暗属性接收者施加会心，燎焰炽龙仅给火属性接收者施加会心与会心伤害，两只奇波都能实际得到匹配效果。来源条件未满足的元素可持有，数值属性留空。
- `ConditionFactory` 将普通条件与事件条件分开。普通条件 10 的 `CheckSelfElementalTypeChecker` 读取实际接收者的元素位集。取得时触发与原生单次 TimeEvent 复用同一判定，子项继续走队伍属性与 Buff 队列。`pet-elemental-trigger-witness.json` 的八条正负例验证角斗蜥在芃芃身上实加攻击、小玉不加，红宝虫一系在寒悠悠身上实加超限强度，小玉只收到与这条条件无关的属性。六只整组通过，候选 139 只，原 5186 仍为 133 只，等浏览器完成本批验收。
- 来源剩余 77 条仍有真实解析缺项、3 条缺原表。弹体组确认 `BulletLogicSystem` 按当前技能逻辑的 `targetType` 取阵营，友方治疗须补真实接收者和接触时点。粒粒蜥一系先等接触地面才生出伤弹，无法从默认 Boss 命中跳过地面分支。碧羽灵龙一系的特技原片段仍含真实伤害叶，现有固定轴未执行这些叶。前台、姿态与后续触发仍待核对，以上均保留在阻断目录。
- 碧羽灵龙一系原样例的空战报根因是 1000ms 已被开场普攻占用共享冷却。批量回放按明确的 `pet-skill-cooldown` 回执改在 0ms 重试，正常结算。公测元素系统在标记注入前发出 BeforeGetElement，三只龙的同类监听从实际奇波 HP 执行公式并在原队伍属性队列给破韧增益。0ms 样例的 12／5／7 个特技伤害叶、普通技和合击均通过。`pet-before-get-markers` 留存无头证据，后续网页用同一起手时点复验。
- `pet-hp-trigger-variants` 覆盖上述三只及小火球。小火球的临时元素以公测 `TriggerElement.Execute` 的取得阶段触发，附加会心子项用自己的来源和寿命。26 项计时、生命、护盾与属性回归通过，生产引用检查通过。两只缺槽位的 500078／500182 现版 `pet` 原表普通技、闪现、特技与合击均为空。500562 的 `unit_property` 和按配置 ID 读取的 `template_value` 均无该行。反编译确认 `TDTemplateValueTable.GetPetConfigAtt` 对缺面板行回空，当前材料仍缺该奇波精确战斗面板。
- `pet-target-and-damage-acceptance.json` 验证库库尔、库库尔克在指定伤害叶实际结算后，对各自的奇波实体增加每层 120 基点攻击，后续同一伤害叶升高。两者共有一个伤后调度入口。库库尔另有 8 次非默认形态命中。目标属性的 Block 合并和 Zero 同帧子元素已接在通用队列，奇波来源等级覆盖从实际施法档位绑定。
- 候选 153 的加多利副作用暴露旧的弹体接收者错误。公测 `BulletHitParameter.GetCampTypeFilter` 显式区分技能阵营、敌方、友方、排除自己、自己和全部目标。原固定命中曾将风灵苞、风灵朵、岚音花、蒜鸟以及蒜绒的子弹体中的友方发射交给 Boss 结算。现有界面保留这 5 只以恢复草稿，战报显示弹体接收者待确认。加多利、加杜回到候选阻断列表。现有 70 只带来源但仍未全验收，另 3 只缺原表行。见 `pet-camp-acceptance-scope.json`、`pet-batch-native-forms/pet-batch-retry-pet-camp-unbound-1-1.json` 和 `pet-batch-native-forms/pet-batch-retry-camp-descendant-1-1.json`。`dist-pet-damage-events-preview` 和其 batch153 回执保留为发现错路由的证据。
- `collect-pet-launch-requests.mjs` 从待处理原始弹体分支提取 28 条发射姿态与动画前缀，22 只奇波，8 条无法直接定位发射来源。当前 2 条闭合静态挂点，其余需要真实模型缩放、父骨骼链／动画轨或根位移，见 `pet-batch-native-forms/unresolved-pet-launch-poses.json`。地面子弹需有效地形交点；友方／混合弹体下一步须绑定各阵营接收者与碰撞时间，禁止把受疗和属性效果回填到 Boss。
- 批量发射溯源现在向上遍历弹体召唤边，并把治疗、友方发射、非默认形态与无挂点发射纳入同一清单。51 条请求覆盖 36 只奇波，3 条找不到带动画前缀的上游发射。2 条 Spell 挂点姿态闭合，49 条仍要求动态根位移、骨骼链、缩放或其他 World Playable 状态。原源码确认 `bindBone=false` 从施法者 Transform 取发射矩阵，并区分子弹体的当前位姿。见 `pet-batch-native-forms/unresolved-pet-launch-poses-expanded.json`、`managed-code/BulletShootOwner-3217420.cs`、`managed-code/BulletHitParameter-3217420.cs` 与 `managed-code/BulletRangeCheckTarget-3217420.cs`。
- 原址另复验蒜绒特技，敌方元素 `500896003` 实际施加属性 22，数值 -200。友方子弹体 `500896004` 显示接收者待确认，原误落在 Boss 的属性 222 不再结算。见 [原址子弹体](browser-verification/live-5186-camp151-descendant-pet-batch-500896-1440.json)。
- 友方范围弹体共用既有命中时钟和按接收实体记录的原生重复接触门限。按公测 `BulletHitParameter.GetCampTypeFilter` 判定阵营，再与当前在场的角色／奇波模型胶囊体相交。接触后的属性、治疗、同帧元素和护盾均进原有计算队列。`--collider-refs` 读取 250 个普通战斗奇波默认 Prefab，生成 207 个有明确单一根胶囊的单位记录。木灵一系从本版 World Playable 与动画绑定证实 Hex 挂点在模型局部固定，再按固定阵位和 `BulletGroundMoveDecorator` 的平地分支取弹体中心。该参考使用约定的固定奇波阵位，动态本体位移及无法定位的额外碰撞体仍待接入。
- 蒜绒友方子弹体继承父弹的实际来源；静止跟随父弹按 `BulletFollowMove` 的施法者胶囊中心生成，两个并列发射的源槽间距为 0。蒜鸟按各弹发射偏移与胶囊计算。三人实轴在 4000ms 切换，小玉和她的搭档退出后，风灵苞的存续弹体给实际在场的寒悠悠和火灵仔投递效果，候场角色及奇波未接触。蔓音花对受伤小玉每跳实回 34，满血奇波保留溢出记录，分别获得 380 护盾并按覆盖和最终到期处理。见 [三人与治疗见证](pet-field-contact-witness.json)。
- 10 只奇波的三入口样例通过，其中补齐原有 5 只的友方弹体并新增加多利、加杜、木灵苞、木灵朵、蔓音花。候选 `dist-pet-field-contact-preview` 156 只，入口 `index-C2j9T5JO.js`。桌面风灵苞和窄屏蔓音花完成友方接触、合击双轴、保存恢复的真实浏览器复验；旧草稿按 2451868 恢复。扩展回归 128 项通过。全量目录 `pet-batch-configured-156` 按三个 52 条分片复验。仍有 60 只具编译来源但存在待验证机制，3 只缺原表数据。
- 下一批友方直接注入已找到共用源。500357／500358 是 `ContinuousInject` 单键环形查询，半径 15、高 6、内半径 0、目标上限 1，`CollisionUtility.CheckRingCollision` 将非正角度解析为 360°。500605 使用半径在帧 36 至 37 从 0 插值到 6 的球形来源，目标上限 99，贴地，间隔 1100ms。原 `InjectToTargetBehaviorV2.InjectToTargets` 按碰撞结果排序，分别推进每个实际接收实体的间隔并应用目标上限。接续应复用当前出战实体和胶囊体来源，按本次直注的关键帧、排序和接收时钟分发治疗／属性。见 `managed-code/InjectToTargetBehaviorV2-3217420.cs` 与 `managed-code/CollisionUtility-contact-3217420.cs`。
- 奇波直注与弹体复用当前出战实体和胶囊体，范围按每帧来源 Q16 关键帧生成，空心半径为零的全角环形保留原检查的胶囊宽相与包围盒角点窄相。英雄和奇波在原比较器同优先级，固定参考按编队候选顺序进入队列。每个接收者分别计时，达到单帧成功上限后其余候选不推进。球与胶囊的贴边参考沿用 [PhysX SphereCapsule](https://github.com/NVIDIAGameWorks/PhysX/blob/4.1/physx/source/geomutils/src/GuOverlapTests.cpp#L222-L235)。客户端实机碰撞结果顺序待互证。
- 啵啵丁与绒绒云的环形技能分帧给小玉和实际出战奇波施加属性及治疗。长尾啾半径在第 37 帧扩至 6 米，小玉各到账 63。三人轴在 2000ms 切寒悠悠，范围后续覆盖寒悠悠及火灵仔，第三位候场角色与她的奇波未接触。长尾啾的伴随弹体 `500605002` 初始禁用碰撞，仅有销毁和运动分支，共用弹体逻辑继续推进其时钟。详见 `pet-friendly-v2-witness.json`。三只三入口补测及全 159 只 477 入口回归通过，桌面绒绒云和窄屏长尾啾在候选工作台通过受疗、满血溢出、合击双轴和保存恢复。
- 幽幽稻草人与暗夜守望者共享公式 `50081601`，读取真实目标扣血前的生命上限与当前生命，以施加者攻击比例为上限。普通技、特技与合击六入口通过。候选目录 161 只，55 只具来源仍有待接机制，另 3 只缺原表。下一批可按三组推进：实体／地形射线与弹体派生、奇波触发器的附加施法与周期子项、非默认形态的原生过滤。浮云／飞信雀／黑羽系等具战斗接收者的弹体仍待实际接触。
- 生命公式用等量护盾改变前置伤害的实际扣血。幽幽稻草人同一伤害叶在缺失 483／10／0 生命时结算 85／3／1，暗夜守望者在缺失 702／10／0 时结算 133／3／1，后两轮接触时盾余额均为零。满血时保留原公式链的最小伤害 1。见 [缺失生命对照](pet-target-health-witness.json)。
- 共用碰撞体目录按公测 `AliveData.GetModelScale` 支持均匀缩放，新增 20 个源单位，现有 227 项。加入候选目录的 161 只中有 151 只具明确单一根胶囊。直注按实际在场名单查询，候场缺胶囊不影响当前技能。若缺参考的多碰撞体单位入场，保留该指令已结算前缀并报告实际待确认接收者。三人轴验证新入场的 1.2 倍暗夜守望者可接收长尾啾治疗，霜刃狼入场时落出一条待确认回执且全轴仍返回战报。见 [混编见证](pet-mixed-field-collider-witness.json)。
- 北京时间 02:40 原 5186 已更新，实际根 `dist-pet-v2-contact-preview`，入口 `index-BYOqcZEu.js`，监听 PID 66500。159 只完成整库三入口回归，最终受影响组补跑 13 只，合计 161 只、483 个去重通过入口。原址桌面暗夜守望者和窄屏长尾啾复验实际特技、合击双轴、拖拽、草稿保存恢复与旧草稿迁移。其余 55 只分两片已复跑并据此刷新阻断表，没有新增可验收条目。见 [本批验收](pet-batch-configured-161/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-v2-service.json)。
- `SectorBulletShoot.OnShot` 按真实槽号乘以配置角步进。共用发射器从当前奇波阵位按该角求偏移和朝向，平地世界接入 `ForwardHor`、`ForceAdGround`，按实际相邻位置累积弹体行程。模式变更按 `BulletMoveSystem.ChangeMoveType` 从当前位姿重启，`BulletStableMove` 固定重启位置和方向并将移动距离归零。锁定目标的距离判定使用固定场景的 Boss 参考点，施法者局部偏移仍以出生时转换的点计算。
- 从 3217420 Getter 验证 `ConfigFloatValueInfo` 是 8 字节内嵌区间，由相邻两个 Float32 组成。`ConfigBulletConditionObject` 的角度、目标距离、高度、移动距离 Getter 分别定位偏移 24、32、40、48。共用读端按内嵌子对象读取，7 只现有编译来源补 12 条在用区间。迅狼与伶牙狼的锁定距离样例均有 [0.25, 2] 和 [2, 30] 两段。见 [读取回执](pet-native-bullet-range-intake.json)。
- Buff 持有的原生免疫选择器同时支持具体元素和元素类型。莱朵斯的 `500751001` 拥有 `500751009` 指定元素免疫和 `500751005` 类型 32 免疫，绑定各自的 1000ms 与实际父 Buff。9 只机制组复验新增迅狼、伶牙狼、森境鹿、莱朵斯，四只的普通技、特技、合击均通过。165 只候选等待整库和原址复验。雪兔、蓝角刺等仍需要可验证的带骨骼弹体出生及 `ForwardFollowGround`；`FreezeManager.UpdateFreezeFrameByScale` 会写实体自时钟，冻结覆盖型动作需接实际目标时钟后再做混编验收。
- 165 只完成三片整库回放，各片 55 只，共 495 个可结算入口。与前一批 161 只逐入口对照了伤害、命中数、治疗、回能和有效效果。范围代码影响筛查再跑 7 只，500212 的剩余项是实际召唤物结算，500754 是护盾公式操作数。其余筛查条目仍由原生射线、冻结或特殊元素来源阻断。参见 `pet-batch-retry-planar-expanded-candidates-1-1.json`。
- 北京时间 03:16 原 5186 更新为 `dist-pet-planar-preview`，入口 `index-ZLtcsRb9.js`，监听 PID 55088。原址桌面迅狼实际生成 60°、0°、−60° 三个扇形槽，距离条件进入分支后特技结算 21 次命中。窄屏莱朵斯在 9400ms 登记类型 32 免疫，10420ms 到期。两次实排复验拖拽、合击双轴、保存恢复、旧草稿导入及新公测草稿重建。见 [本批验收](pet-batch-configured-165/acceptance-summary.json) 与 [原址服务](fixed-boss-5186-pet-planar-service.json)。
- 待接入 51 只具来源、3 只缺原表。附加施法组的 500293／500294／500295 共用取得时检查元素 `520168005` 后施放自己的附属技能，当前目录尚缺对应非槽位技能闭包。500135／500137 共用指定技能实际命中后的后继施法，需核对原生索引及打断路径。下一阶段继续按弹体出生与派生、触发施法、敌方自时钟和原生免疫的通用机制成组推进。
- 奇波导出按元素施法引用补齐非槽位技能、原生子技能索引和提供前置标记的固定被动。公测 `DataPropertyUtility.InitNormalPetSkill` 默认装载固定特性槽，`SkillCasterExecutor` 在技能未拥有时以槽 0、等级 1 加载，`SkillPlayer.Start` 依据实际子玩家数限制索引。另存触发用形态，主动形态切换仍独立核对。见 `pet-linked-skill-intake` 和 `pet-linked-skill-intake-r2`。
- 共享被动 `520168` 以固定场景首个战斗更新帧作为入战边沿。20 秒计时项施加效果 1，40 秒项施加实际标记 `520168005` 并清除效果 1。三只共享被动的奇波在 1000ms 使用特技均无后继，43000ms 使用特技分别派生 50029302、50029402、50029502，后继独立结算 5、3、8 次命中。见 [计时与施法回放](pet-linked-skill-witness.json)。
- 普隆按实际伤后技能 ID 核对 `500135013`，回放事件的技能 ID 为 `50013501`，条件未满足。磐甲兽的 `50013701` 实际命中后从当帧晚更新启动 `50013707`，原技能结束，后继结算 10 次命中。正式回放重新核对触发源、所属实例与顺序，奇波轴呈现只读派生片段。见 [伤后施法证据](pet-damage-skill-trigger-witness.json)。新增 5 只进入 170 只候选，待整库和原址复验。
- 170 只、510 个普通技、特技、合击入口通过全目录固定 Boss 回放，上一批 165 只的伤害、命中、治疗、回能与有效效果计数悉数通过数值对照。北京时间 03:59 原 5186 更新为 `dist-pet-linked-preview`，入口 `index-BLlX6ufb.js`，监听 PID 59076。原址桌面爆爆鲨和窄屏磐甲兽分别结算 5 和 10 次派生命中，奇波轴呈现对应只读片段。两处实拖并复验合击双轴、保存恢复和从三测草稿旁新建公测方案。见 [全量验收](pet-batch-configured-170/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-linked-service.json)。
- 磐甲兽的固定 1200 韧性浏览器样例在预定时点无合击窗口。验收脚本以同一实际输入的未截断削韧重定样例，使用真实普通合击点，核对配对起手和该次命中引发的小击破；桌面样例继续核对大合击。混编回放证明爆爆鲨派生技在切人后按原场上实例继续，47000ms 停止，随后退场至 48020ms。见 [切人回放](pet-linked-skill-field-witness.json)。
- 剩余 46 只有公测来源，另 3 只缺原表。下一组可复用同一计时队列处理 `509002308` 的现存元素条件、`500748007` 的 30ms 子项、落星猫 20/40 秒的子元素释放与原生清理，再核对宝箱怪目标侧周期、层条件与免疫。原 `TriggerElement.CheckCondition` 在 Time 分支读取 `TriggerConditionList`，定时效力仍须按原 `TimeTriggerHandler` 的计时与条件重试路径核对。公测战报 `cn-mark:water:holding` 记录命名仍含历史文字 `三测water印记`，对应公测字段与展示文案可随下一批核对。
- 计时源码核对已完成。`TimeTriggerHandler.UpdateTimerEvent` 在累计时间严格大于间隔时只尝试一次，条件失败也释放，`timeExeFirstFrame` 只影响循环计时和零阶段。普通条件 2 的 `CheckSelfElementIdChecker` 查施加给接收实体的 `existElements`，`TriggerElement` 把此处的 Self 置为 Executor。`ConditionEvaluator` 的模式 0、1、2、3 分别是 AND、OR、ANDNOT、ORNOT，星云伊欧 `509002308` 是反向存在检查，宝箱怪对应计时项是正向检查。`EElementClearType` 的 2 是来源死亡，64 是退出战斗。工作台可沿用 `createCnTimeLoopClock` 和现有目标／实体元素事件队列。Endaxis 的 `core/combat/status/timedMarkers.ts` 已有按持有者实例存取状态的实现，[Godot Timer](https://github.com/godotengine/godot/blob/master/scene/main/timer.cpp) 也把一次计时接在既有更新循环；公测的严格比较、条件失败即释放及接收实体仍由客户端代码决定。
- 计时子图的未接线边界已定位。糖啾啾的计时 Buff `500748003` 拥有 `500748018`，以 Cover 切槽 1 普攻形态并重设冷却，`500748013` 清父 Buff 和原形态。星云伊欧的计时项安装实际 `509023` 停技监听并按源技能 ID 让形态交替。落星猫两个计时项使用原始槽覆盖、各自的永久标记和带生命周期的清理。宝箱怪的最后六个 TimeEvent 需要目标自身元素库存，最早一级免疫为空选择器 `500602036`，后级逐层替换；另有带 2000 削韧系数的 `500602035` 快照周期伤害。编译候选和名称表保留原样，以上尚未更新运行时。
- 公测持有印记的九个根资产已按 `ast_<ID>.asset|0` 对照。水 `850→854` 每层 40 点属性 21，风 `750→751` 每层 40 点属性 105；暗 `450→452` 的十行源属性 51–60 各 40 点，子数组优先于默认字段。火、雷、冰、木、地的子项基础系数也与现有持有定义相符，光继续走追加命中。现有公测持有属性仍由共享表投影，`三测water印记` 标签待随下一批切成公测源名称。累计消耗、追加伤害及时间语义另按对应原生叶验收。
- 目标侧和奇波技能形态复用同一计时条件执行器。宝箱怪六个单次触发读实际目标元素，按原条件成功或失败后均结束。目标免疫按元素 ID 清除第一份实例，同帧保留 `existElements` 的存在性至移除阶段；长期周期伤害 `500602035` 沿用快照伤害及实时削韧路径。同批糖啾啾特技的计时 Buff 切换普通槽 1（`50074811`）形态，按配置重设冷却，退出该形态时清父 Buff、其拥有的槽位子项和标记。`pet-batch-retry-timed-form-arm-1-1.json` 验证现有三入口及糖啾啾非默认普攻 4 次有效命中。
- 公测持有印记的战报文案改用已有中文元素名，计算系数沿用上一段已核对值。报告的奇波施法行显示实际选择的非默认形态。172 只已进入候选目录，原 5186 仍在 170 只的 `dist-pet-linked-preview`。候选 `dist-pet-timed-preview` 入口 `index-DOMUjYFU.js`，浏览器基线和整目录回放正在执行。
- 星云伊欧与嗔怨坊的停技和计时分支已经实际切形态。`50902401` 分支 4 与 `50902201` 分支 2 都要求真实目标到弹体的距离。前者从施法者根位姿发射，后者从动画 `Spell` 挂点发射，两者仍缺可信姿态。最新模板按依赖根重新整理出 25 只、35 条发射请求，另 3 个受影响弹体缺可定位的发射来源，见 `unresolved-pet-launch-requests.json`。
- `form-projection-diagnostic` 捕获落星猫的 `Invalid string length` 发生在 `simulate` 计算整份正式 trace 哈希时。现有工作台战报改由同一编译、结算、CN 投影生成，保留方案输入和数据指纹。让落星猫在 40 秒重复普攻样本完成 67 次命中并生成战报，剩下 `520173007`、弹体自身元素接收、非默认形态和合击尾部一条待结算，见 `pet-batch-retry-timed-forms-report-projection-1-1.json`。完整正式 trace 接口与现有指纹继续由核心测试验证，相关四文件 95 项通过。
- 当前候选最终入口 `index-DS4XxMQQ.js`。桌面宝箱怪在 60 秒窗完成目标条件正反两类判定和长周期削韧。此前 30 秒样例正好在观察末尾新开普攻，出现真实弹体观察不足。窄屏糖啾啾上一构建已实排形态；最终构建的拖拽脚本须等横向滚动定位后再投放远端动作，正在复验。配置目录三片用新战报路径复跑，原 5186 仍为 170 只。
- 桌面与窄屏在 `index-DS4XxMQQ.js` 已完成实拖；宝箱怪在 60 秒轴上有 60 次单次条件检查，18 次满足条件，34 次周期削韧结算。糖啾啾计时项在 5100ms 执行，6560ms 进入普攻形态 2。原址部署前整库检查发现 10 只已接入奇波的共享停技监听受到新清理限制，20 个入口多出未接线诊断，数值与上版相同。`ImmuneElement.DispelExistElements` 的 AllLayer 对 `destroySelf=1` 当次执行即释放，包括无匹配层的情况。已让此分支按立即驱散执行，保留持久免疫的清理边界。扫描当前 172 份来源，变更覆盖集合恰为上述十只，待原始形态和三入口定向复跑。构建已在同一候选目录更新为 `index-BbND0AgV.js`，见 [影响集合](pet-batch-configured-172/dispel-scope.json)。
- 以保持方案指纹的最终战报入口重新回放落星猫，40 秒样例仍结算 67 次命中并能打开战报。当前仍有 `520173007`、弹体自身元素接收、非默认形态伤害和合击观察尾部，见 `pet-batch-native-forms/pet-batch-retry-long-form-workbench-report-1-1.json`。下一批发射请求已在 3217420 prefab 和动画实跑，35 条中读出 2 个静态挂点，33 条还需动态或额外姿态。星云伊欧的根发射和嗔怨坊的 Spell 发射都确认 `Skill_Spell_Start` 在发射前有根运动，见 [姿态批量回执](pet-batch-native-forms/unresolved-pet-launch-poses-after-timers.json)。
- 旧形态的驱散与切槽来源按原规则接续。队伍当前源目录扫描覆盖恰好十只，定向复跑全数通过三入口与非默认形态，上一批 170 只伤害、命中、治疗、回能和有效效果计数一致。北京时间 04:56 原 5186 更新为 `dist-pet-timed-preview`，入口 `index-CAoqqcV9.js`，监听 PID 61140。172 只的 516 个入口已验收。原址 1440px 宝箱怪验证正反条件和技能结束后的周期削韧，390px 糖啾啾验证后的普攻形态上奇波轴。两处实际复验拖拽、合击双轴、保存刷新、旧三测草稿和旁建公测方案。剩 44 只有来源，3 只缺原表。见 [验收记录](pet-batch-configured-172/acceptance-summary.json) 与 [原址服务](fixed-boss-5186-pet-timed-service.json)。

## 发射矩阵与真实锁点

- 复用现有 `read-pet-ordinary-pose.py`、奇波发射器时钟和 `resolveCnStaticShooterPose`。Unity 的 [Animator.applyRootMotion](https://docs.unity.cn/Documentation/ScriptReference/Animator-applyRootMotion.html) 与 [AssetStudio 的动画曲线读取](https://github.com/Perfare/AssetStudio/blob/master/AssetStudioUtility/ModelConverter.cs) 用于核对轨道与运行时位姿关系。实际播放策略由本版 `AnimationBehavior.Start` 确定。普通战斗 `rootmotion=false` 会清速度并选择 Translate 模式，星云伊欧和嗔怨坊的非默认形态利用此行为。`MoveControlBehavior` 的 `muteApplyRootMotion` 分支要求 `useNewMoveControl=false`，电灵偶等环形发射仍需逐来源证明固定根或记录真实位移。
- 原生 `BulletConditionTargetPosDistance` 在 `realTarget=true` 时读实际锁定实体的 HitPoint，找不到挂点时用实体 Transform。这个距离和地面装饰器分支独立。发行参考使用已声明的固定 Boss 锁点与弹体当前位姿。`BulletShotAgent.Init` 即执行零延时发射，固定距离动作在 `TranslateBehaviorV2.Update` 累积速度，因而同帧零延时可以绑定该步移动生效前的坐标。已接入静止根、局部固定挂点、空中水平追踪和有限切槽元素到期。
- 13 份局部挂点证据由同版 prefab/clip 读取。嗔怨坊 `Spell` 与星云伊欧第二形态 `Spell` 样本已绑定对应发射源，星云伊欧第一形态用关闭根位移的施法矩阵。复用两份环形发射的活动根与挂点证据更新绒翼鼠和噼啪丁候选。批量回放中星云伊欧两种后续形态实际结算 126 次命中，嗔怨坊后续形态 18 次，噼啪丁后续形态 26 次。绒翼鼠的形态已经出伤，普通槽仍有链接弹体发射条件，特技仍有 RangeCheckTarget 缺项。发射布局 `buildLink=true` 和有效 `linkBulletId=50711403` 的实际来源同时影响茸茸鼠、球飞鼠和绒翼鼠。
- 同批晶晶萤的长轴合击经当前投影完成，特技实际结算 5 次受疗和 2 项护盾。四只加入 176 候选，当前在线仍为 172。预览 `dist-pet-launch-poses-preview` 入口 `index-wdOQn5bv.js`，三片全库回放共用 `pet-launch-poses-replay-core.mjs`。最终候选桌面和窄屏分别用星云伊欧、嗔怨坊核对实际形态和锁点距离，见 `pet-batch-retry-shared-lock-point-pose-1-1.json`。
- 当时 40 只已有编译来源待解决，另 3 只缺原表。弹体溯源为 22 只、31 条姿态请求。`LinkBulletShoot.AddBullet` 按 shotIndex 收集实生子弹体并创建独立链接实体，`50711403` 依原生 `LinkBulletInfo` 的两个端点结算，实际命中注入伤害元素 `50711401`。伤害元素和父弹体分别来自各自的数据表。`BulletRangeCheckTarget.MeetTheCondition` 用弹体位置、旋转和偏移生成圆柱，以接收实体的 Transform 位置判定，按每个接收实例维护时间和次数。
- 176 只共 528 个入口已通过整库回放，原 172 只在相同固定 Boss 条件下通过数值对照。星云伊欧、嗔怨坊在约定入场阵位下分别实际执行 17 次和 3 次锁点判定，完整保留超距结果，且后续形态均有真实命中。嗔怨坊的三次 `509002140` 回归都验证了 100ms 的有限切回元素自然到期。北京时间 05:28 已切原址 5186，入口 `index-wdOQn5bv.js`，监听 PID 52732。窄屏已过原址实排，桌面实排仍在执行。见 [锁点与到期回执](pet-lock-point-witness.json)。
- 桌面与窄屏均已从原址复验当前入口、奇波形态、星结合击双轴、保存刷新以及三测草稿恢复。桌面验证星云伊欧形态 1 和 2 各有来源姿态与命中，窄屏验证嗔怨坊形态 1 的 `Spell` 来源。正式结果见 [验收记录](pet-batch-configured-176/acceptance-summary.json) 和 [原址服务](fixed-boss-5186-pet-launch-poses-service.json)。共用回放模块在三片和证据脚本结束后已回收。

## 奇波连线弹体批量接入

- 复用当前共用弹体出生、固定步进、命中间隔和伤害结算。客户端 `LinkBulletShoot` 在两个端点登记后排入独立链接，由后续已准入固定步生成。`LinkBulletSystem` 随起点移除结束链接，终点按原生移除规则处理。`LinkBulletHitParameter` 的原生碰撞是两端点之间的扫掠盒，查询对照 Unity 的 [Physics.OverlapBox](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Physics.OverlapBox.html)。固定 Boss 的默认命中参考只为已成立的活跃线段提供目标接触，保留真实接触间隔和端点寿命。
- `BulletTriggerInjectTargetElement` 以实际弹体所属奇波填充施加者和来源，重用同奇波面板计算 `EDamageSourceType.Source`。三只共用链接的普通技各实际生成 8 个链接、96 次来源 `50711401` 的命中，其中每只 48 次发生于发射父弹体到期后。两端点登记后 40ms 生成链接，每个链接在源时钟的 1900ms 生命周期内结算。见 [连线与伤害回执](pet-linked-segment-witness.json)。
- 茸茸鼠、球飞鼠的普攻、特技和合击已通过候选回放并加入 178 只待验收目录。绒翼鼠普通技、合击及后续形态已有出伤回执，特技 `500249001` 仍待接弹体活动根与原生圆柱范围条件。当前 38 只仍有机制缺项，另 3 只缺公测原表。见 [批量回放](pet-batch-native-forms/pet-batch-retry-linked-pet-shooter-1-1.json)。
- 178 只、534 个普通技、特技与合击入口通过固定 Boss 整库回放，上版 176 只逐项对照伤害、命中、治疗、回能及有效效果。北京时间 05:55 原址 5186 已更新到 `dist-pet-linked-segments-preview`，入口 `index-Bm_OfQGm.js`，监听 PID 2708。1440px 茸茸鼠、390px 球飞鼠在原址各完成实际拖拽、跟招奇波轴、合击双轴、保存冷刷新与三测旧草稿恢复。55 项相关测试及生产引用检查通过。见 [整库与原址验收](pet-batch-configured-178/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-linked-segments-service.json)。
- 下一批空间来源已分组。木兜兜、林蓬蓬、森浮浮的 `50503305` 共用向下测量地表高度的射线；绒心布里尼、闪闪萤、丝绒共用 `50802805` 的前向实体射线，绒心布里尼另有 `500313012`。`BulletConditionRayCastTarget` 对下射读取地表距离，对前射按碰撞体类型过滤。绒翼鼠和雷雷云的 11 型条件另走 `BulletRangeCheckTarget` 原生圆柱与每目标的计数、间隔，需要实际发射根与运动位置。
- 整库与原址复验全部结束后，已回收本批约 206 MiB 的临时回放模块，保留回放结果和浏览器凭据。

## 公测奇波空间条件溯源

- 复用现有弹体条件顺序、`cnCollisionGeometry` 平地和胶囊体、原生发射时钟与父子弹体回执。射线的距离、方向和层掩码对照 [Unity Physics.Raycast](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Physics.Raycast.html)，具体过滤及状态以 `BulletConditionRayCastTarget`、`BulletUtility.CheckLayer` 和 `BulletRangeCheckTarget` 为准。
- `50503305` 的高度射线与锁点距离、飞行时长组成或条件，三个输入都能切换弹道。按固定 Boss 默认命中的第一步检查实际伤害、零延时子弹、表现叶与移除是否已经在可能的弹道切换前确定。`50802805` 的前向射线能禁用碰撞并重置速度，需要解析该定轨分支的真实门槛。
- 公测 `AnimationBehavior.Start` 在通常战斗使用 `rootmotion`，`kiboRootmotion` 只控制奇波对决。木兜兜系的 `kiboRootmotion=false` 仍有常规战斗根位移。绒翼鼠 `500249001` 的圆柱条件早于 2000ms 寿命条件，未达到寿命门槛也会先消费目标检查的间隔与次数。雷雷云 `50705203` 另用 `ConfigTLinkElementParams` 读取同次圆柱接收者。
- 共用条件解释器允许纯读射线留下未确定值。若已知的同次更新先结算目标、独立零延时子弹，再以另一分支停止，可能的晚换轨就无法改变这些结果。子弹检查来源移动参数、跟随关系和出生的动作顺序。三只木兜兜系使用公测原始配置完成三类入口，再分别令原换轨分支成立与不成立做反事实回放，核对实际触发次数、各条数值流水与全部弹体出生相同。见 [反事实与因果顺序回执](pet-spatial-stop-witness.json)。
- `50802805` 的本地停弹证明暴露了上游接触范围。固定假定接触使其过早停弹，闪闪萤、丝绒和绒心布里尼的变体缺少实际后续命中，继续保留候选状态。原 `EColliderDefinitionType` 中 12 对应普通怪或 Boss，256 对应地形。应按源弹体位姿、不同层的实际接触和生命周期触发，不能从已停弹的样例倒推出变体完成。
- 181 只候选已进入 `dist-pet-spatial-stops-preview`，入口 `index-6xxBFuMN.js`。1440px 木兜兜和 390px 森浮浮均通过预览实排、保存恢复与旧草稿复验，分别在页面验收了 3 组射线尚未绑定时已确定的命中、子弹出生、停弹顺序。55 项相关测试通过，整库对照正在执行。
- 现有姿态读取器的 `--animation-root-curves` 模式从同版 World Playable 批量读出 9 组请求的 17 份动画曲线，保留关键点切线、权重及延伸模式。用 [Unity AnimationCurve](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/AnimationCurve.html) 对照结构，保留原始曲线供动作帧采样。绒翼鼠 `Skill_Special01_Start` 有 X/Z 根位移，Loop 静止。绒心布里尼、闪闪萤、丝绒的 `508029` 后续形态所用两段动画根曲线均为常量。`50802805` 在存续并达到 2300ms 分支时才派生携带伤害 `50802902` 的 `50802807`。见 [曲线和源发射帧](pet-spatial-animation-root-evidence.json)。
- 后续形态的三个 `Spell` 挂点也已从源 prefab 和动画绑定取证，均在 `508029` 形态 1 第 10 帧。绒心布里尼和丝绒的局部挂点为 `(0, 1.55, 0.30)`，闪闪萤为 `(0, 1.436, 0.827)`。`PetData` 沿用 `AliveData.GetModelScale`，普通出战走 `TDUnit.GetModelScale` 的 `modelScale`。此前固定姿态读取器对另一个表字段 `petModelScale` 的保守拒绝只影响导出。已有挂点和常值根证据可供下一批的原生扇区、环形子发射与接触范围回放。见 [三个同版挂点](pet-spatial-fixed-local-anchor-evidence.json)。
- 181 只共 543 个入口通过固定 Boss 整库回放，上版 178 只的同输入伤害、命中、治疗、回能与有效效果数一致。北京时间 06:16 原址 5186 更新到 `index-6xxBFuMN.js`，监听 PID 60332。1440px 木兜兜和 390px 森浮浮从原址实拖，复验奇波轴、合击双轴、保存冷刷新与三测草稿恢复。剩余 35 只已有公测来源待补机制，3 只缺关键原表。完结后回收本批约 209 MiB 临时回放模块。见 [整库与原址验收](pet-batch-configured-181/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-spatial-stops-service.json)。

## 公测奇波环形派生与空中弹道

- 复用 `cnBulletShootClock` 的环形抽样、原生出生动作时钟、`cnBulletConditions` 的追踪移动和换轨，以及 `cnCollisionGeometry` 的扫掠盒和 Boss 注册胶囊。公测 `BulletShootOwner` 用父弹体的当前矩阵生成子弹，锁目标偏移和子弹的追踪备用偏移则分别读取父弹体已同步的 Transform 与发射器初始化矩阵。`BulletEntity.OnLateUpdate` 同步 Transform，因此 `BulletConditionRayCastTarget` 与读 `curPos` 的碰撞盒使用各自的位姿。射线要按胶囊排除起点已在内部的情况，见 [Unity Physics.Raycast](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Physics.Raycast.html)。
- 形态 1 的实际链路是稳定挂点发射 `50802801`，环绕锁目标生成 `50802802` 至 `50802804`，继而以父弹体矩阵发出 `50802805` 和表现弹 `50802806`。`50802805` 通过有效怪物射线或 800ms 条件切换为零速并关闭碰撞。只有它未被接触条件提前停止时，达到 2300ms 才会派生 `50802807`。后者携带 `50802902` 伤害。旧回放将状态门的接触等同于默认命中，导致后续伤害叶始终不产生。
- 运行时沿用源射线和扫掠盒查询，控制弹的首轮接触在原生移动前执行，后续射线使用上一同步 Transform。`BulletData.CollectCollisionLayer`、`CollisionManager.BoxOverlap` 与 `BulletConditionHitInfo.ParseColliderInfo` 共同确定地形接触。贴地参考的零高度只供移动与地面探测定位，固定 Boss 场景没有额外登记的地形碰撞体和标签，避免把该高度平面当作停弹目标。终端伤害叶按既有默认命中参考结算。
- 本版完整奇波来源里 `50802805` 仅在绒心布里尼、闪闪萤、丝绒的变体中引用。三只以同一规范回放均实生 10 个 `50802807` 并结算 10 次 `50802902`，派生弹在空中控制弹出生后 2360ms 产生。每个样例有 250 次射线、260 次 Boss 体积检查。1440px 闪闪萤和 390px 丝绒从候选预览各实拖、保存恢复并复验这 10 次伤害。65 项相关测试通过。见 [派生回放](pet-ballistic-form-witness.json) 和 [候选整组数据](pet-batch-native-forms/pet-batch-retry-ballistic-fixed-boss-contact-1-1.json)。
- 闪闪萤、丝绒进入 183 只候选。绒心布里尼的剩余问题是独立特技 `500313014 → 500313012 → 500313013`。第 205 帧的前置动画含两段按锁目标平移和同一根运动动画的三段播放；前置传送有 8 米上限，下一弹需要源点、85 米每秒直线运动、1 米地形射线与接触分支的确定回放，末弹实际伤害为 `500313002`。这条机制和雷雷云 `50705202` 的前置传送可共用来源位置移动与形态时钟。
- 待接圆柱条件也已按来源归并。绒翼鼠 `500249001`、影蝠 `575105`、雷雷云 `50705203` 与 `30705204` 共用 11 型范围条件。雷雷云的自注入连线使用这次条件实际收集的 `customCheckTargetHandle`，不能从默认碰撞接收者反推。
- 公测 183 只的 549 个入口已通过固定 Boss 整库回放。与上版 181 只同输入对照，伤害、命中、治疗、回能与有效效果数无差异。北京时间 06:45 原址 5186 更新到 `index-DlkXBIsX.js`，监听 PID 45048。原址 1440px 闪闪萤和 390px 丝绒各复验 10 次派生伤害、奇波跟招轴、合击双轴、保存冷刷新及三测旧草稿恢复。剩 33 只有公测原始来源待补机制，3 只缺关键原表。回放共享临时模块约 214 MiB 已回收。见 [整库与原址验收](pet-batch-configured-183/acceptance-summary.json) 与 [原址服务](fixed-boss-5186-pet-ballistics-service.json)。

## 公测奇波圆柱检测与指定目标派生

- 复用现有原生弹体条件顺序、快照执行时钟、同步 Transform、向量转换及曲线求值。`BulletRangeCheckTarget` 将配置旋转右乘于弹体已同步旋转，检查目标原点的轴向距离和径向距离，并在当前条件通过时记录次数与间隔。旋转顺序参照 [Unity Quaternion.operator *](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Quaternion-operator_multiply.html)。
- 范围名单在同次逻辑更新内共享，更新结束清空。它与碰撞名单各有消费者。`BulletTriggerSummonBullet` 用范围名单指定子弹目标，`BulletTriggerInjectOwnElement` 把名单传给 `LinkElement`，直接伤害仍从 `collisionInfos` 枚举目标。绒翼鼠的圆柱早于 2000ms 寿命门槛，先通过的检查会消耗 4000ms 间隔，即使当次寿命条件失败。
- 当前固定场景按动作帧采样公测根曲线，合成源转向、发射挂点、圆形槽角和滚转。雷雷云 prefab 有多个 Animator，按 `Spell` 的直接父对象核实实际 Animator，并确认发射挂点局部坐标 `(0.15, 1.60, 1.55)`。`BulletTransferMove.Init` 以当前锁定目标矩阵一次性放置 `50705202`，超距时才使用备用偏移。发来的 `50705203` 以目标原点作圆柱检测。
- `LinkElement.Execute` 立即向选中的第一个端点注入子元素。固定 Boss 参考只有一个端点。`TriggerElement.Execute` 在 `TimeExeFirstFrame` 激活时跳过 `ZeroEffectList`，由原计时处理器结算周期伤害。独立回放中绒翼鼠实际记录 7 次有效圆柱检查、4 枚带指定目标的派生弹，雷雷云记录 7 次有效检查、6 次连线及 18 次周期伤害，首轮检查先于 500ms 寿命门槛。见 [范围与连线](pet-native-range-link-witness.json)。
- 绒翼鼠、雷雷云进入 185 只候选。1440px 绒翼鼠和 390px 雷雷云已从候选页面实拖与保存恢复，分别验证 4 枚派生弹、12 次范围连线及真实数值输出，待整库对照及原址复验。影蝠 `575105` 的平行发射设置 `horizontalY=true`，需要保留垂直射向压平后的实际旋转和单独的敌方圆柱接收者。夜蝠 `500574011`、影蝠 `500575004` 均为 `ConfigTDamageElementParams` 的 5 型自身恢复，使用公式 2 与来源系数 2000，应复用自身恢复结算。见 [同组候选](pet-batch-native-forms/pet-batch-retry-native-range-and-link-timers-1-1.json)。
- 自身恢复下一批先核对 `supportsCnOwnHealingSource` 的公式操作数边界。公测 `element_formula[2]` 按实际 `self.ATK` 及 `source.HERO_GRADE` 分支计算，固定普通奇波的来源弦阶为零。两个恢复叶均立即生效，`healUp=10000`，效用标签各自从其原表继承。当前工作台已有实际奇波施法与奇波生命账本对应的治疗路径。
- 公测 185 只共 555 个入口通过固定 Boss 整库回放。上版 183 只同样例的伤害、命中、治疗、回能及有效效果数一致。北京时间 07:18 原址 5186 切到 `index-PxNeG01m.js`，监听 PID 25684。1440px 绒翼鼠在原址验证 4 枚指定目标的派生，390px 雷雷云验证 12 次范围连线，两边均保存恢复并复验合击与三测旧草稿。81 项相关测试及生产引用检查通过。剩余 31 只已有公测来源待补机制，另 3 只缺关键原表。已回收本批约 220 MiB 的临时回放模块。见 [整库与原址验收](pet-batch-configured-185/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-range-link-service.json)。

## 公测奇波自身恢复与横向派生

- 复用 `cnLayerInjections` 的奇波实际施法和来源等级，及 `cnNativeLayerState.healNativeEntity` 的奇波生命与被治疗账本。夜蝠和影蝠的恢复叶均通过公式 2 读取奇波即时攻击力和来源弦阶。在已绑定奇波实例的自身注入中，来源弦阶用实际施加上下文的零值。
- `ParallelBulletShoot.OnShot` 从原发射旋转取 Y 轴角，另外将发射方向压到水平后归一化。纯垂直方向压平后可为零，旋转矩阵仍有有效朝向。影蝠 `575105` 需要此朝向计算圆柱，即使该弹体没有普通碰撞。欧拉角顺序参照 [Unity Quaternion.eulerAngles](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Quaternion-eulerAngles.html)。
- 影蝠圆柱选中的实际 Boss 沿 `575104 → 575106 → 575101` 传递给子弹。原生锁点读取单位 prefab 的 `HitPoint`，与圆柱选敌所读取的单位原点分别绑定。固定参考取同版角斗蜥 prefab 的静止骨架；带该绑定、零碰撞偏移和恒定半径的派生弹复用胶囊扫掠查询，各自完成一次 Boss 接触。该样例的视觉自旋只影响表现。
- 五级特技回放中，夜蝠记录一次 16 点自身恢复，影蝠记录两次各 18 点自身恢复，并有 6 枚指定目标的子弹通过扫掠接触。固定 Boss 无来袭，奇波满血，三笔恢复全部记为过量。战报的施疗者和受治疗者均按实际奇波实例显示。见 [动作和数值凭据](pet-own-restore-witness.json) 和 [Boss 锁点来源](fixed-boss-hit-point-3217420.json)。
- 187 只共 561 个普通技、特技与合击入口通过固定 Boss 整库回放。上版 185 只的伤害、命中、治疗、回能及有效效果数与本版一致。北京时间 07:47 原址 5186 切到 `index-BSCBRHYg.js`，PID 47556。1440px 夜蝠和 390px 影蝠在原址完成实拖、跟招奇波轴、合击双轴、保存冷刷新、三测旧草稿恢复及实际施疗者、受治疗者标签核验。90 项相关测试及生产引用检查通过，临时回放模块已回收 233084731 字节。剩余 29 只待补已有来源的机制，另 3 只缺关键原表。见 [整库与原址验收](pet-batch-configured-187/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-own-restore-service.json)。
- 下一批先按来源与碰撞行为拆分八个混合阵营样例。当前特技回放已定位直线、抛物线、传送、跟随四种球形弹体移动；小黑小白系还共享属性改变量。与需要落点的 `50304201` 单列验收，避免把直接伤害的默认命中规则用于会改变触发次序的接触。见 [混合阵营现状](pet-mixed-camp-followup-inventory.json)。

## 公测奇波多胶囊与动态友方弹体

- 从实际阻断回执收集 12 只奇波的发射源，按同版 prefab 和技能动画一次性导出 12 份碰撞体、13 条根位移证据。两条雪兔系曲线仍有无法绑定的原始关键帧，飞信雀的 Body 挂点属于非直接 Animator 父链。见 [发射定位](pet-mixed-camp-launch-requests.json)、[动画原数据](pet-mixed-camp-authored-root-curves.json) 与 [真实模型](pet-mixed-camp-prefab-colliders.json)。
- `AliveEntity.InitCom` 注册模型胶囊，`BulletData.CollectCollisionLayer` 的默认掩码包含层 7 和 31。提取器按当前固定 prefab 位姿组合根胶囊和有完整局部变换的附属胶囊。浮云、盖娅均为普通根胶囊加精确命中胶囊。超出支持形状的来源继续保留待绑定，跟随发射所依赖的主碰撞体选择单独核对。
- 两只的普通技共用 `50211201`。公测 `RotateBehaviorData.TargetType.MainHero` 从前台英雄取位置；同一个固定原点上的英雄切换仍保留原轴逻辑。按 55 帧发射、各自 Spell 挂点及有明确来源的平面根曲线生成实际弹体，复用原有扫掠碰撞、排除自身、友方注入和公式 104 的实时治疗。测试浮云在 1180ms、盖娅在 3180ms 首次接触小玉，均产生 47 点治疗。满血回放计入溢出，受伤小玉实际到账。浮云特技 `500399001` 周期性治疗英雄和实际在场奇波，盖娅特技累计登记 20 次友方属性施加。见 [批量接触与治疗回执](pet-batch-native-forms/pet-batch-retry-moving-ally-sphere-1-1.json)。
- 按 187 只已验收目录预检后，浮云、盖娅进入 189 只候选，共 27 只现有来源仍待验收，3 只缺原表。候选走固定 Boss 整库回放和原工作台交互复验。
- 候选构建为 `dist-pet-ally-sphere-preview`，入口 `index-D3gjAGWz.js`。1440px 浮云及 390px 盖娅各在候选页面完成保存复原和两次友方弹体实际恢复，168 项相关测试及生产引用检查通过。合击等长延迟样例补齐至上一版相同观察窗。
- 本轮进程中断后的恢复以 [断点清单](pet-batch-configured-189/resume-observation-subjects.json) 为准。保留了初始分片已落盘的 150 条及第一轮额外的 4 个延长入口。剩余与超窗合并为 46 只，启用 `PROMILIA_PUBLIC_PET_CONFIGURED=1`、`PROMILIA_PUBLIC_PET_EXTEND_INCOMPLETE=1`、`PROMILIA_PUBLIC_PET_RETRY_NAME=resume-extended`，按 `required` 的顺序分三片补测。原址继续提供已通过的 187 只，直至合并对照和候选交互检查通过。
- 阻断核对确认 500078、500182 的现行普通战斗技能槽为空，500562 明确指向 `propertyId=500562`，本版缺该面板行。下一批的粒粒蜥系以真正的平面接触触发后续弹，`BulletConditionToTargetEntityType` 的 8 位判断读取地形或障碍声标签。先支持已绑定发射位姿、球心偏移、直线／无锁定抛物线及真正触地的子弹派生。见 [原生地表分支](pet-terrain-contact-followup.json)。
- `--launch-motion-catalogue` 已在一批请求中合并读取根曲线和挂点，输出 13 条来源合同，覆盖 9 只。两条普通友方发射合同与已入库数据逐字段一致，粒粒蜥系三只皆有特技根位姿候选。该候选仍需与原生移动及地表查询衔接。见 [批量发射合同](pet-mixed-camp-launch-contracts.json)。
- 189 只共 567 个入口完成整库回归，11 个迟发入口与上版同用 50 秒观察窗，上版 187 只的伤害、命中、治疗、回能及有效效果计数一致。北京时间 08:29 在空闲的原 5186 恢复工作台，入口为 `index-D3gjAGWz.js`，实际监听 PID 9372。原址 1440px 浮云与 390px 盖娅各确认两次 47 点实际治疗、特技实际接触、拖拽、合击双轴、保存冷刷新和三测草稿恢复。验收后回收本批临时回放模块 234197432 字节。见 [整库与原址验收](pet-batch-configured-189/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-ally-sphere-service.json)。

## 公测奇波触地派生与拾取

- 继续复用当前房间的固定地表和场上胶囊体。原生 `BulletParabolaMove` 无锁定时以起始方向推进，按当前移动生命周期计算每步下坠。线形弹体沿当前方向推进。普通旋转仍沿用既有路径，固定时长旋转读取同版曲线和目标位置。
- `BulletHitParameter` 用弹体当前旋转变换球心偏移，位置变化后按前后球心构造胶囊重叠体积。地表接触从独立的原生世界碰撞条件进入，按每个弹体的障碍接触间隔处理。同次逻辑触发的派生先出生、父弹随后停止。参照 [Unity Physics.OverlapCapsule](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Physics.OverlapCapsule.html)。
- 友方弹体的 `SpElement` 沿用已支持的奇波直接回能路径，资源入账给实际拾取者。粒粒蜥 1 枚和粒扎德 3 枚触地，样例中各有一枚被小玉拾取，实际分别治疗 84／48 并各回 2 点能量。粒粒大王 5 枚触地，在固定原点样例中分别成熟与到期，拾取为 0。见 [触地与资源回放](pet-batch-native-forms/pet-batch-retry-terrain-seed-resolved-1-1.json)。
- 候选配置 192 只，在 `dist-pet-terrain-seed-preview`，入口 `index-CTKd6Oaz.js`。桌面粒粒蜥及窄屏粒粒大王在候选实拖、合击双轴与保存恢复。169 项相关测试和生产引用检查通过。当前原址已通过的版本为 189 只，候选整库正在分三片核对 192 只。核心 `pet-terrain-seed-replay-core.mjs` 与预览对应，若进程中断先确认原进程状态，再用 `PROMILIA_PUBLIC_PET_CONFIGURED=1`、`PROMILIA_PUBLIC_PET_EXTEND_INCOMPLETE=1`、`PROMILIA_PUBLIC_PET_RESUME=1` 和 `runtime-smoke.mjs production pet-batch 0 3 <0/1/2>` 续跑 `pet-batch-configured-192`。
- 三只的普攻／合击仍沿用声明固定命中的范围。两类共享普攻的上游是 `50601403`、`50601501`，共涉及八只，后续要补锁点发射、空中位置与弹道切换，避免延时保底派生取代真实落地时点。见 [普通技共享谱系](pet-terrain-ordinary-lineage.json)。
- 八只已集中提取发射来源，七条根曲线合同闭合，赤晶甲的对应 `Skill_Spell_End` 根曲线仍缺可用原始记录。确认 `BulletMoveSystem.UpdateTargetMatrix4x4` 按目标模型的分离碰撞配置，可选用实际胶囊最近点。锁点位置、初始转移的高度偏移和后续换抛物线要分开处理。见 [普通技发射合同](pet-terrain-ordinary-launch-contracts.json)。
- 小浮蝶、焰翎龙、落星猫共同卡在 `BulletTriggerInjectOwnElement` 的消耗包。元素执行接收实体是弹体的 `owner`，攻击者和来源另按 `useSelfSource` 与 `GetOwner()` 绑定。可复用已有的 `ConsumePackElement` 消耗与派生，保留命中快照及 `canConsume`，焰翎龙另有表现叶。见 [弹体自身注入分组](pet-bullet-own-element-followup.json)。
- 192 只的 576 个入口已完成整库回放，原 189 只共用观察范围的数值无变化。北京时间 08:59 原址 5186 更新为 `index-CTKd6Oaz.js`，PID 48052。完整对照见 [整库回归](pet-batch-configured-192/replay-comparison.json)，服务入口见 [原址服务](fixed-boss-5186-pet-terrain-seed-service.json)。
- 原址 1440px 粒粒蜥实际治疗 84 并给小玉回 2 点能量，390px 粒粒大王验证五枚触地生成十个阶段实例，全链到期且零拾取。两边均复验实际拖拽、合击双轴和草稿恢复。桌面冷加载首次超过脚本的 5 秒窗口，按公测面板就绪重新完整验收通过。验收后回收本批临时模块 236373305 字节，已再核对原址 HTTP、入口资源和监听。见 [原址验收](pet-batch-configured-192/acceptance-summary.json)。其余 24 只待接已有来源的机制，另 3 只缺当前原表字段。

## 公测弹体自身消耗包

- `BulletTriggerInjectOwnElement` 的接收实体绑定实际弹体所属奇波，保留执行时命中名单与 `canConsume`。库存仍从 `ConsumePackElement.CalculateConsumeCount` 指定的所属 Player 读取。同版导出器补齐 `elementArr` 的数字 ID 对应的 Stack 定义。复用现有共同印记派生，火残响读取实际攻击奇波的消费计数，风印直接回能进入实际奇波的账本，后续指挥复验以同一回执重放前缀。
- 用法兰塔、101003 和 112002 的实际角色技能先叠印，再在固定 Boss 上指挥并对照空库。小浮蝶选一层风印、扣零层，派生 7 点伤害，Q16 回能 0.29998779296875。焰翎龙选一层火印、扣一层，派生 11 点及六跳各 3 点。落星猫选一层光印、扣一层，派生 14 点和 8 点。落星猫的 `520173007` 触发器、非默认形态仍待闭合。见 [实际叠印与空库回放](pet-bullet-consume-pack-witness.json)。
- 小浮蝶、焰翎龙进入 194 只候选，候选入口 `index-BjWNX85E.js`，目录 `dist-pet-consume-pack-preview`。桌面小浮蝶按实际普攻叠印后检查风印一层且扣零层，窄屏焰翎龙检查空印记分支。两边均完成候选实拖、合击验收和草稿恢复。112 项相关测试及生产引用检查通过。原址仍在 192 只的 `index-CTKd6Oaz.js`。
- 候选整库分片用 `pet-batch-configured-194`，同版编译模块 `pet-bullet-consume-pack-replay-core.mjs`。进程中断后保存已有分片回执，环境 `PROMILIA_PUBLIC_PET_REPLAY_CORE=pet-bullet-consume-pack-replay-core.mjs`、`PROMILIA_PUBLIC_PET_BATCH_DIR=pet-batch-configured-194`、`PROMILIA_PUBLIC_PET_CONFIGURED=1`、`PROMILIA_PUBLIC_PET_EXTEND_INCOMPLETE=1`、`PROMILIA_PUBLIC_PET_RESUME=1`，执行 `runtime-smoke.mjs production pet-batch 0 3 <0/1/2>` 恢复。之后运行 `verify-pet-consume-pack-batch.mjs` 对照 192 只。
- 小星喵、落星猫、流光烬灭星喵的特技均按原生触发器在 20／40 秒向同一奇波自产形态与其他元素，后继特技控制 ID 相同、播放器索引依次切换。指定元素免疫涉及这些定时层；下一批可沿用同一时钟并验证触发、指定驱散和非默认形态。见 [星喵形态触发分组](pet-form-trigger-followup.json)。
- 194 只的 582 个入口完成整库对照，原 192 只的伤害、命中、治疗和回能数值一致。北京时间 09:46 原 5186 更新为 `index-BjWNX85E.js`，PID 35660。原址桌面小浮蝶回放选中并保留一层风印，窄屏焰翎龙回放空印记，均复验拖拽、合击双轴及草稿恢复。面板和印记相关的 92 项测试通过，回收临时回放模块 237783379 字节。见 [原址验收](pet-batch-configured-194/acceptance-summary.json) 和 [服务回执](fixed-boss-5186-pet-consume-pack-service.json)。剩 22 只已有来源待补机制，另 3 只缺原表字段。

## 公测奇波定时特技形态

- 小星喵、落星猫、流光烬灭星喵共享槽 206 的定时特技形态。复用 `TimeTriggerHandler` 对应的元素时钟，按第一次特技的原生注入帧登记 20／40 秒单次触发。指定驱散允许移除已登记的标记、选择器与被指名的短时免疫层。固定 Boss 的奇波消隐沿用现有字段行为。
- 三只用原始消耗回放时依次进入形态 1、2、3，并驱散上一阶段标记。小星喵形态切换在 22.64／42.64 秒，另外两只在 22.4／42.4 秒，样本均从 0 秒收到首次指挥。用同一批量入口保持技能、动画、定时和伤害来源，仅将对照输入的特技消耗置零，以验证两个已定时选择的播放器能真正施法和结算。正式输入仍读原始 100 能量。见 [定时与形态回放](pet-batch-native-forms/pet-batch-retry-timed-signature-forms-1-1.json)。
- 固定观察窗的三入口均已结算。流光烬灭星喵的形态用例有一条待结算，正在按未完成原因延长观察复验。已通过 93 项相关单测及生产引用检查。工作台战报添加现有形态事件的按实例展示，待候选浏览器验收。原址 5186 仍为已验收 194 只。
- 整库回放使用 `runtime-smoke.mjs production pet-batch 0 3 <0/1/2>` 和配置目录。共用 `verify-configured-pet-replays.mjs <上版回执目录> <候选回执目录> [本批新增 ID ...]` 比对目录、分片及上版数值，用同一规则产出后续批次的验收回执。
- 两个非默认形态实测命中数为小星喵 7／10、落星猫 13／19、流光烬灭星喵 13／19。流光烬灭星喵报出的观察尾部缺项追到 38.64 秒开始的独立 AI 普攻，其发射器在 39.4 秒观察末帧才创建。本次定时特技的发射器已全部结束，完整用例见 [发射器归属复验](pet-batch-native-forms/pet-batch-retry-timed-signature-observation-1-1.json)。
- 批量目录精确新增 500117／500118／500753，197 只候选。整库复验目录为 pet-batch-configured-197，编译模块 pet-star-cat-replay-core.mjs，续跑参数与上批相同。已核对原 5186 状态为 HTTP 200、入口 index-BjWNX85E.js、PID 35660。并行构建与三路回放造成 Windows 提交内存不足，改为先跑完回放再构建，保留已写入的分片断点。
- 预览沿用仓库的 Vite 配置、分片及静态服务，复用 Vite 6 程序化 build 和 write false 只落盘变动资源。候选完成后向既有预览根目录增量写入资源并切换 HTML。见 [仓库构建入口](../../scripts/audit-build-bundle.mjs)、[Vite 6 构建 API](https://v6.vite.dev/guide/api-javascript#build) 与 [输出选项](https://v6.vite.dev/config/build-options#build-write)。
- 后续可并查两类原生共享分支。乌尔系的冻结都用公式 5 和 Cover，差别在控制旗标及表现曲线，须验证 Boss 控制时钟与解冻子元素。绒耳、碎冰兔、蓝角刺共用 50304201 的实体接触与行进距离联合条件，复用轨迹绑定后可整批验收。
- 197 只的 591 个三入口已完成整库固定 Boss 回归。194 只上版奇波的伤害、命中、治疗、回能与有效效果计数一致。见 [整库回放对照](pet-batch-configured-197/replay-comparison.json)。候选入口为 index-3rk4_SFv.js，82 个新增或改变的文件共 10644296 字节，复用 300 个相同资源。见 [增量构建回执](dist-pet-timed-signature-preview-build.json)。
- 候选 1440px 小星喵已通过拖拽、普攻整组、合击双轴与草稿恢复，战报显示 11.64、31.64、51.64 秒，对应首个指挥在 9 秒。390px 落星猫首轮未在 30 秒内落轴，跟踪复跑显示普攻和合击拖拽目标均为角色轴，正常生成五段普攻；普攻计算耗时 28.5 秒，合击在 30 秒脚本观察结束时还在重算。候选 390px 正在使用较长等待复验，未更改编辑器逻辑或时间阈值。见 [桌面回执](browser-verification/timed-signature-candidate-pet-batch-500117-1440.json) 和 [窄屏跟踪](browser-verification/timed-signature-narrow-worker-trace-390.json)。
- 桌面小星喵、窄屏落星猫候选均通过整套普攻、合击双轴、草稿保存与恢复。落星猫的两次定时切换在实际战报显示为 31.4、51.4 秒。通过后将 81 个增量资产写入现有 5186 服务目录并原子替换 index.html，保留旧入口回退文件。原址已确认新的 index-3rk4_SFv.js 和资源返回 HTTP 200，服务 PID 仍为 35660。流光烬灭星喵的原址浏览器复验正在运行。
- 原址 390px 流光烬灭星喵已通过真实拖拽、五段普攻、合击双轴、保存与冷刷新，同时恢复了 2451868 草稿并旁建公测方案。工作台实际可选 197 只。合击双方同在 14.22 秒起手，30 秒预备样例末帧还有一次独立 AI 普攻发射，战报显示观察窗口提示。60 秒特技样例无待结算项，形态显示 11.4、31.4、51.4 秒，七次特技命中。共享验收例程按施法实例保存观察末帧的独立发射器，其他待结算仍需复验。已回收本批临时回放模块 241936358 字节。见 [验收汇总](pet-batch-configured-197/acceptance-summary.json) 和 [原址服务回执](fixed-boss-5186-pet-timed-signature-service.json)。
- 当前公测固定 Boss 目录 197 只，19 只已有来源待补机制。500078、500182 的技能槽冲突或缺失，500562 缺本版 unit_property 行。共用验收脚本保持当前版本和场景范围，下一批继续按同类来源分组。

## 公测奇波冻结与解冻攻击

- 乌尔与乌尔·狼神降临共享原生 Frozen/Cover 形状。按目标元素世界时钟和公式 5 执行冻结，覆盖、驱散或到期进入同一结束路径。乌尔的 600060 在本版 DamageElement.Execute 的 IL 比较值为 12，属于 Zero。原生仍调用攻击回调，跳过 GetOutput。已复用目标注入与攻击队列登记来源绑定的零伤害攻击，支持由施法结束后的目标冻结释放触发。
- 两只的普通技、特技和合击均定向回放通过。乌尔在 2380ms 首次冻结，3080ms 覆盖并使旧冻结解冻，7100ms 自然到期。两次都按实际特技实例结算 600060，扣血为 0。狼神降临在 3420ms 开始，8440ms 到期，来源没有附加解冻攻击。见 [回放证据](pet-batch-native-forms/pet-batch-retry-shared-pet-frozen-controls-final-1-1.json)。
- 已生成精确新增 500072／500356 的 199 只候选。相对上版回执目录 pet-batch-configured-197，候选回执目录 pet-batch-configured-199，复验模块 pet-frozen-controls-replay-core.mjs。开始三路整库回放，等待结束后再单独运行增量构建。原址 5186 仍指向 197 只版本。

- 本轮已暂停。乌尔系候选新增 2 只，199 只的 597 个入口通过整库回归，上版 197 只的数值一致。相关测试通过 135 项，候选入口为 /assets/index-C9Itr1Ui.js。候选浏览器未启动，隔离验证的自动审批超时。原址最近已验证版本仍为 197 只。见 [整库回执](pet-batch-configured-199/replay-comparison.json) 与 [构建回执](dist-pet-frozen-controls-preview-build.json)。
- 50304201 共用发射源的三份根曲线已读取。按真实启用轨道编译成功 2 份，缺口为 500081 Skill_Spell_Loop lacks a usable recorded root path。碰撞仍待绑定并回放。见 [发射合同](pet-keyed-sphere-launch-contracts-r2.json)。

## 项目空间清理 2026-11-26

- 199 只候选的构建、源数据和整库回执留在原位。临时回放模块 pet-frozen-controls-replay-core.mjs 已与旧核心一起归档，确需重跑时可按归档清单恢复其原字节。原址 5186 的入口和资源已通过清理后核对。见 [清理记录](../../../outputs/storage-audit-20261126/RESULT.md)。

## 乌尔系原址验收 2026-11-27

- 桌面乌尔和窄屏狼神降临候选均已实拖、五段普攻、双轴合击和保存恢复。乌尔的两次解冻攻击分别归属于覆盖和到期。原 5186 增量发布 80 份资产，入口 index-C9Itr1Ui.js，PID 35660。原址桌面乌尔已复验，实选 199 只，回归 597 个入口。见 [汇总](pet-batch-configured-199/acceptance-summary.json) 与 [原址回执](fixed-boss-5186-pet-frozen-controls-service.json)。
- 剩 17 只已有来源待接和 3 只表格有缺口。绒耳、碎冰兔、蓝角刺已按同一根曲线读取合同闭合三份发射数据，碎冰兔 Skill_Spell_Loop 明确无位置记录，原生该片段位移增量为零。见 [发射合同](pet-keyed-sphere-launch-contracts-r3.json)。

## 贴地球形弹体 50304201

- 绒耳、碎冰兔和蓝角刺共用发射帧 47。编译读取原始启用的根曲线。移动按 ParallelBulletShoot 的发射点矩阵、BulletTrackMove 及 ForwardFollowGround 平面参考执行。动态球按 BulletHitParameter 的关键帧半径与偏移采样，并用前后球心扫掠固定 Boss 已登记的胶囊体。
- 三只的 9 个定向入口均通过。固定 2 米样例在初次逻辑查询时发生接触，累计距离 0 米，半径 0.1 米。按实际碰撞选择近段伤害叶 50304201。远段的 >=3.5 米条件在该样例中为假。见 [碰撞与伤害回执](pet-batch-native-forms/pet-batch-retry-keyed-sphere-contact-evidence-1-1.json)。
- 202 只候选已提交至本地来源目录，比原址 199 只精确新增 500080、500081、500714。相关 62 项核心单测通过。整库回放目录 pet-batch-configured-202，编译临时模块 pet-keyed-sphere-replay-core.mjs。候选构建和浏览器验收接在分片完成之后。
- 表格缺口复查。500078 和 500182 的公开记录只有 fixedSkillList，普攻、特技、闪现和合击列表均为空。500562 有动作列表，但 pet.propertyId 为 500562，当前 unit_property 无该行。
- 未接 14 只有来源的奇波仍分批处理。小黑小白与黑白无安共用 500557008 和公式 2074，飞信雀另有两个异阵营球形弹。电灵偶、绒心布里尼、蓝晶刺和大白大黑分别待锁点距离、射线或障碍接触、抛物距离和接触目标计数。
- 202 只整库的 606 个入口通过，199 只原有样例数值一致。战报组件另有 71 项测试通过。候选构建使用原 5186 乌尔系服务回执作为资源底座。见 [整库对照](pet-batch-configured-202/replay-comparison.json)。
- 桌面绒耳和窄屏碎冰兔候选均完成实拖、五段普攻、双轴合击、草稿恢复与碰撞战报。增量发布 81 份资产，原址入口 index-D3EblCvJ.js，PID 35660。原址 390px 蓝角刺实际可选 202 只，碰撞与合击复验通过。见 [202 只验收汇总](pet-batch-configured-202/acceptance-summary.json) 与 [原址服务](fixed-boss-5186-pet-sphere-collision-service.json)。
- 焰灵偶的无类型缺项已追到 50105203 和 50105204 的 16 号弹体动作 ResetRotation。它同时更新当前旋转和正向，后续需验证对子发射的影响。火岩卫的 50021201 第 75 帧直接召唤 480156，来源时限 7000ms。见 [根因回执](pet-batch-native-forms/pet-batch-retry-remaining-source-diagnostics-1-1.json)。
- 已把现有公测发射合同装入小黑小白、黑白无安和蓝晶刺的待验来源。前两只在同一特技上仍需补混合阵营与属性上下文。蓝晶刺仍需原生抛物线距离。见 [定向诊断](pet-batch-native-forms/pet-batch-retry-unbound-camp-and-distance-pose-diagnostics-1-1.json)。
- 已回收本轮临时回放模块 248233387 字节。定向回放回执和 606 项对照均保留。

## 公测奇波回程弹体与效果接收

- 小黑小白、黑白无安、大白大黑按同一来源合同发射五次。锁定 Boss 后切换为回追创建者，回程读取当帧动画根位置、单位胶囊和原生自方胶囊探针。混合阵营弹体先按接触登记原生触发次数，再对各效果执行实体掩码。大白大黑的敌方命中沿用常规固定 Boss 默认命中规则。
- 500557008 的原生公式 2074 读取施放奇波基础暴击率，12 秒暴击伤害加成分别发给出战角色与奇波。两只首轮特技末发在 2480ms／2660ms 先接触 Boss，500557001 的唯一触发次数已用，敌方实体掩码拒绝该治疗。弹体随后回程，角色与奇波无治疗结算。公测类型和执行顺序证据见 `EntityUtility.CheckAffectedEntityType` (`ev_589c6f9e956cb5eada94a3b748f4db0b1745014e4e726d9eb80ba895559eddc7`) 与 `BulletTriggerBase.Trigger`。
- 三只普攻、特技、合击共 9 个定向入口结算，特技各 5 次命中。三只都记录 5 枚弹体的回程首次探针接触。大白大黑对 Boss 报出原生攻击降低的施加／刷新。见 [原生回放](pet-batch-native-forms/pet-batch-retry-mixed-returning-camp-release-1-1.json) 和 [大白大黑发射合同](pet-enemy-camp-return-launch-contract.json)。
- 候选精确新增 500557／500558／500750，目录 205 只。原址仍以 202 只回执为准。用 `pet-batch-configured-205` 的三路整库回放对照已交付 202 只。候选需进一步核验战报、双轴、保存恢复，随后增量更新原 5186。
- 615 个固定 Boss 入口均完成。205 只候选与上版 202 只只差加杜 `500134003` 的一条效果记录。其掩码 `76802` 允许两个在场友方接收实例，Boss 位不匹配，1840ms 首次拦截。候选保留两条防御加成与地印记。通过 [整库对照](pet-batch-configured-205/replay-comparison.json) 和 [原生接收者复验](pet-batch-configured-205/pet-batch-retry-recipient-mask-1-1.json) 绑定该细项。六文件 143 项核心和工作台测试通过，回程显示按每枚弹体首条记录合并后另复验战报 72 项。生产引用检查通过。
- 其余弹体来源可继续复用本轮的发射位姿和几何入口。电灵偶 `50708201:4` 的 `TargetPosDistance` 在出生时固定创建者局部偏移点，使用 5 米条件。绒心布里尼 `500313012:0` 是 256 掩码的一米射线或障碍接触。蓝晶刺 `50303301:6` 是抛物线累计行程 30 米。焰灵偶 `50105203/50105204` 先重置旋转与前向，再延迟 1ms 触发子发射。各条件与动作分别读取当前实体变换、控制分支和原生时钟。
- 最终候选的两张回程相关战报表在 1440px 与 390px 检查横向完整显示。原址增量写入 81 份资产并替换首页，前一版首页和资源可供回退。大白大黑原址特技实排五次命中和五次返程接触，Boss 攻击降低五次施加或刷新，报告零待结算。实操通过后已记录本轮 [原址复验](browser-verification/live-5186-returning-live-pet-batch-500750-390.json)。
- 已回收本轮临时编译模块 250664318 字节。整库分片、原生接收条件回放、候选和原址验收回执可按上述链接读取。

## 公测剩余弹体轨迹与动作回放

- 原 5186 目前以 205 只回执为基线。火烈鹰的 500158021 加权速度用同系列本机 Unity 2022.3.62f3c1 实测 21 点，参考曲线最大差 0.000003815。原生采样见 [Unity 回执](pet-speed-curve-unity-reference.json)。字段权重口径参考 [Unity `Keyframe.outWeight`](https://docs.unity3d.com/cn/6000.0/ScriptReference/Keyframe-outWeight.html) 与 [Unity C# `WeightedMode`](https://github.com/Unity-Technologies/UnityCsReference/blob/master/Runtime/Export/Animation/AnimationCurve.bindings.cs)。
- `BulletTriggerResetRotation.OnDoAction` 的 CIL `0x0600ac52` 确认 Local=0 与全局 Cover=1，下发同一旋转和正向。`EColliderDefinitionType` 中 Terrain=256。证据 `ev_0c8cde3b7390c54312ed42ae7df742ba0edb0f3edc96bc2ffd4855d9bd3da921` 与 `ev_560233a653526fa41729e140f25da26a6462f7a72008ade4f621e3c71d12bb81` 使用公测 3217420 汇编 SHA256 `7a603757c39c41c0c9c9ca5c8c418f5787a0df7ce84f761b1ccd2d360f5434`。
- 从公测实际清单一批提取并挂接 [五份发射合同](pet-remaining-spatial-launch-contracts.json)。飞信雀的 Body 挂点未通过直属 Animator 合同，继续查父骨骼链。焰灵偶回放记录两次旋转重置，火烈鹰特技 13 次命中，电灵偶已记录出生时所有者偏移点的原生距离分支，蓝晶刺贴地抛物线已实际推进。绒心布里尼的固定地面 FollowTarget 和 500313012 已绑定，继续补第 161 帧 500313011 的独立发射合同。见 [定向回放](pet-batch-native-forms/pet-batch-retry-remaining-spatial-combined-1-1.json)。
- 补齐 [绒心布里尼特技发射合同](pet-briny-signature-launch-contracts.json) 后，五只的普攻、特技、合击及适用形态回放通过。焰灵偶重置后子弹 50105202 有实际发射位姿，绒心布里尼在 4700ms 以约 0.0833m 地面射线触发后续，特技共命中 29 次，蓝晶刺普通技在 2940ms 以 30.524m 实际累计行程触发停止。见 [固定 Boss 回执](pet-batch-native-forms/pet-batch-retry-remaining-spatial-fixed-boss-1-1.json)。
- 已核对候选精确新增 500007、500158、500175、500313、500715，共 210 只。7 文件 138 项测试与生产引用检查通过。完整回归使用 `pet-remaining-spatial-replay-core.mjs` 与 `pet-batch-configured-210`，三分片用 `runtime-smoke.mjs production pet-batch 0 3 <分片>`，环境 `PROMILIA_PUBLIC_PET_CONFIGURED=1`、`PROMILIA_PUBLIC_PET_EXTEND_INCOMPLETE=1`、`PROMILIA_PUBLIC_PET_RESUME=1`。对照 205 只基线通过后才增量构建和验收浏览器。当前三分片会话为 53485、85904、22097。
- 三分片已全部正常退出，630 个入口通过，原有 205 只的七个结算指标全部一致。见 [回归对照](pet-batch-configured-210/replay-comparison.json)。最终战报措辞重测 72 项通过。正以原 205 只服务回执构建 `dist-pet-spatial-batch-preview`，候选验收桌面焰灵偶旋转重置和 390px 绒心布里尼地面射线，通过后原址再验蓝晶刺累计行程。

六个仍有来源的缺口见 `pet-batch-native-forms/pet-catalogue-acceptance.json`。木钉 500754001 的 2052 读取 `source.DEF[4]`，与已有 Source 常驻属性读法共用 `readActorPermanentQ16`，需再核对施盾的来源实体。柯瑞夏 500537001 的四个队友子效果使用 WithDelete，现有静止友方域只绑定 WithoutDelete。火岩卫的 480156、霆羽兽的自身特殊状态、飞信雀的 Body 父挂点及炎鬃霸主的公测合击槽继续按对应共用运行时核对。

- 已将 83 份增量资产写入原址。候选桌面焰灵偶在 1320ms 重置朝向，1360ms 发射 50105202。候选 390px 绒心布里尼在 12700ms 检测到 0.083331823m 地形交点。原址 390px 蓝晶刺在 2940ms 的 30.524017m 行程通过停止条件，完整战报无待结算。三个浏览器样本都验了拖拽、合击双轴、草稿保存、刷新和 2451868 旧稿恢复。见 [本批验收](pet-batch-configured-210/acceptance-summary.json)。
- 已回收本轮 266939899 字节临时回放模块与 Unity 探针生成的 5466968 字节 Library。Unity 输入、采样结果、整库分片和网页验收回执均可在本目录查阅。

## 最后六种有来源的奇波机制

- 木钉的 500754001 用施放奇波的常驻防御计算护盾。定向回放为角色和木钉各施加 149 点护盾，1880ms 建立，11880ms 到期。霆羽兽的公测 `ESpecialElementType.Banish=2` 在同一份定向回放里屏蔽自身选中与碰撞 1500–2020ms，随后恢复。见 [首轮回放](pet-batch-native-forms/pet-batch-retry-last-effects-and-joint-1-1.json)。
- 柯瑞夏区域 500537001 以 500ms 步进查询 12m 半径、7m 高的圆柱。依原生 `AreaElement.Execute/Check/Clear` 处理四个子元素的即时治疗、属性叠加和按实例清理。施放者常驻 MAXHP 进入公式，每个接收者独立绑定，继续核对英雄和奇波的实际回放。
- 炎鬃霸主 601 `50081403` 按原生 `AliveSkillSystem.StartSkill` 扣除 100 点能量。实际合击控制 `50081404` 的镜头轨道为公测 `TrackTargetExecutionEnvironment.AllClient=3`，含 `LocalClient=1`。当前仅接镜头逻辑时间窗，渲染及异步取得仍取参考模式。
- 飞信雀的实际绑定路径为 `Global/Hips/Body`，需把父链旋转和缩放纳入发射姿态。火岩卫的 480156 实体走 `ast_battle_common_only_cast_skill` 图，按同一图与召唤实例通路接入。

- 四只的 12 个定向入口通过，柯瑞夏有实际区域和离场清理记录，炎鬃霸主的合击在 14220ms 将能量从 100 扣到 0，实际命中 8 次。见 [定向回执](pet-batch-native-forms/pet-batch-retry-last-native-effects-fixed-boss-1-1.json)。五文件 142 项相关单测与生产引用检查通过。214 只候选完成 642 个入口，旧 210 只七项结算指标逐项一致。见 [整库对照](pet-batch-configured-214/replay-comparison.json)。候选增量目录为 `dist-pet-native-effects-preview`，基底为 210 只原址回执。
- 飞信雀 Body 在 `anim_500606@Special_01.anim` 确认有曲线。逻辑弹体 500606001 初次 `BulletFollowMove.Init` 以 Creator 的 0 号碰撞体中心和旋转覆盖视觉出生位置，初始化碰撞禁用，733ms 后只启用同一球体并转入重力 20 的抛物线。`GetTargetMatrix4x4` 的 Creator 分支直接读取创建者，未使用控制角色代替。现已按 [单独验证的根曲线](pet-flying-bird-follow-root-contract.json) 附加实际射手绑定和跟随、碰撞启用、抛物线切换通路。定向回放仍拒绝范围接收，因为 `sampleCnPetLaunchMotion` 尚未覆盖此技能的 0–7 帧 FixedDistance 及 11–25 帧 Master FollowTarget/AwayFrom。按 `TranslateBehaviorV2.UpdateFixedDistanceAndFollowTarget` 补源字段和停止条件，禁止拿静态姿态替代真实位移。见 [最新定向回执](pet-batch-native-forms/pet-batch-retry-creator-follow-initialization-1-1.json)。
- 火岩卫的公测 480156 已通过通用编译器从奇波控制声明导出。它用 ItemType 2 的通用施技图，出生触发槽 1 的 48015601。槽的第 4–14 帧原生 V2 注入使用 480156001，技能 1–5 级与六个对象引用均已编译。`SummonBehavior.GenerateAllAttribute` 与 `AliveProperty.CollectBattleProperty` 确认从施放奇波读取出生时未加标签的当前属性，额外的属性 5 倍率参数 10000 要除以 1000。后续将同一图的 Pet 创建者、Item 伤害归属和按出生时点快照接入现有 `compileCnSummonedItemCasts`。见 [原生槽来源](pet-summon-casts/pet-summon-source-500212.json)。

- 已复用 TranslateBehaviorV2 的固定距离先移与 Master 跟随。固定距离读取 `moveDistance=9.5`，向主人回移读取 4.5m 间距与前向点积停止条件。在固定 2m 样例，飞信雀的 Body 逻辑弹在 1080ms 初始化到奇波胶囊中心，1880ms 通过球体查询给小玉回复 58，普通、特技与合击都无待结算，范围接收器无未绑定。见 [飞信雀回放](pet-batch-native-forms/pet-batch-retry-creator-follow-translation-1-1.json)。同步预检精确只再加入 500606，待与火岩卫整库验收。弹体两文件复验 28 项通过，来源编译两文件共 19 项通过。
- 5186 已增量写入 82 份资产。桌面木钉对小玉及自身在 9880ms 各施加 149 点护盾，19880ms 到期。窄屏炎鬃霸主在 14220ms 从 100 扣至 0，角色和奇波同帧起手且都有实际命中。旧网页样例原先为免费合击把能量置零，炎鬃霸主因此正确被提示能量不足，验收改为直接读取实际槽费用。原址霆羽兽不可选中且禁用碰撞窗口为 9500–10020ms，战报显示开始和恢复两行。三个实操样本均通过拖拽、合击双轴、草稿保存刷新及旧稿恢复。
- 火岩卫 `pet-batch-native-forms/pet-source-500212.json` 已附 `summonSource`。后续用 `resolveCnPetOutput` 从创建回执校验真实奇波施法和等级，路线依据 `graphSource.path` 和原生 Item 槽，属性快照复用 `cnNativeLayerState` 的 `readActorAttributeAt`。Item 属性取出生时实际值，480156001 的发出者为召唤 Item，召唤者为火岩卫。通用图在槽 1 `Finished` 后由 `Delay=4.0` 秒驱动 `DestroySelf`，和创建寿命 7000ms 取实际先到的结束。接入后联同飞信雀做剩余批次和 214 基线对照。
- 已回收两份临时编译模块，共 539990614 字节。验收回执、原生来源、实际浏览器记录和入口回退文件保留。

## 公测奇波最后两只的整库验收

- 火岩卫 500212 和飞信雀 500606 的定向六入口无待结算伤害。`EntityManager.CreateSummonItem` 从奇波当前拥有的创建技能取等级，`SummonBehavior.GenerateAllAttribute` 与 `AliveProperty.CollectBattleProperty` 提供无标签出生快照。`InjectToTargetBehaviorV2.InjectToTarget` 根据 `useSelfSource=false` 把创建奇波传为攻击者和 Source，故 480156 执行槽 48015601，实际伤害使用火岩卫命中时的属性。第 5 级样例 2340ms 出生，2420ms 结算 42 伤害和 103 削韧。3340ms 技能结束，固定参考时钟的图 `Finished → Delay 4s → DestroySelf` 终点为 7340ms。见 [来源](pet-summon-casts-r2/pet-summon-source-500212.json) 和 [定向回执](pet-batch-native-forms/pet-batch-retry-pet-item-lineage-1-1.json)。
- 候选目录由同步脚本精确从 214 增至 216，原表缺口为 500078、500182 与 500562。5 文件 89 项召唤、快照与战报回归和生产引用审计通过。原 5186 仍使用 214 只的 `index-hxQNSk7q.js`。
- 216 只的完整回放在 `pet-batch-configured-216`，依次使用会话 72637、78052 和 36328，复用 `pet-summon-item-final-replay-core.mjs`。候选 `dist-pet-summon-final-preview` 构建会话 9520。先确认这些原作业的状态，收齐分片后执行 `verify-configured-pet-replays.mjs pet-batch-configured-214 pet-batch-configured-216 500212 500606`，再实拖验收和更新原址。

## 公测固定 Boss 原址验收结论

- 当前固定 2 米、默认命中、无来袭参考使用 3217420 共用计算核心和原 Workbench。最新回放 23 名角色、103 个公开技能全部出战报，待结算伤害及动作效果诊断均为 0。77 个灵子、68 个装备与套装合法样本全部通过，当次单输入的结算与此前逐项一致。强化、品质、品阶与套装准入沿用 `loadout-growth-r13.json`，其中 17,520 格闭合，按用户约定暂缓属性 115／118 的 320 格。反击、位移攻击与第二被动沿用已确认的固定 Boss 范围。
- 216 只奇波的 648 个入口通过，全覆盖原表 `iconographyshow=1` 的 215 只，另有一条非图鉴记录具备完整可用来源。500078 和 500182 的普攻、闪现、特技与合击槽为空，当前原生 `DataPropertyUtility.InitNormalPetSkill` 按各自数组建立主动槽。500562 缺引用的 `unit_property` 行，`InitPetData` 从该行读取 AI 行为和基础属性模板。三条记录的 `iconographyshow` 均为 0，保留原表诊断。详 [来源覆盖及整库对照](pet-batch-configured-216/acceptance-summary.json)。
- 增量写入原址 80 份静态资源。桌面实拖火岩卫特技，召唤物于 10340ms 出生，10420ms 实际扣血 42；窄屏飞信雀于 9880ms 通过扫掠接触回复 58 点生命。两种宽度均通过原址实拖、合击同帧起手、保存冷恢复及旧稿回读。原址的单层真实宽度、连招尾段、多选拖拽及撤销、滚动同步与指针锚定缩放六项交互检查通过。见 [交互检查](pet-batch-configured-216/editor-continuity.json)。
- 收齐所有回放、构建和浏览器回执，相关作业均已退出。已回收本轮临时编译模块和装配回放入口，共 328076504 字节。
 
2026-12-02 公测工作台已接轴上复盘。命中、Buff 层数、角色及奇波技能冷却、生命、韧性和能量共用原时间轴，点击可查已记录的来源与目标。原 5186 使用 index-BuS5zqX8.js，桌面与窄屏已实拖、重算并复验保存恢复。详 [轴上复盘验收](timeline-review/STATE.md)。

2026-12-02 原 5186 工作台现使用 `index-c58BN4ih.js`。新方案从三组角色轴和奇波轴开始，点各轴头像选人或更换奇波。33 项浏览器检查通过，已在相同地址复核旧草稿的空位、人宠与动作时点。[六轴实排及当前服务回执](six-lanes/STATE.md)

2026-12-03 原 5186 已更新至 `index-C_rYF55B.js`。动作库随编辑角色切换，拖动中按所属角色和奇波指引落点，横滚与缩放会同步更新指针下的时间。原址 38 项浏览器检查和旧草稿恢复通过。[实排与服务回执](lane-editing/STATE.md)
