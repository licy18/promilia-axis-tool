# 数据结构变更文档

## 2026-12-10 星原档案室双主题壳、期望暴击口径与时间轴叠加投影

- 项目保存 Schema 保持 v18 不变；历史存档中的 `ordinaryCritical` 严格按原值读取不静默覆盖，无头缺省解析仍为 `0`（非暴击参考）。公测工作台新建方案入口通过 `CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL = 2` 默认写入 `nativePanel: 1, ordinaryCritical: 2`（暴击期望：`1 + clamp(CR, 0, 1) * max(0, CD - 1)`）；实战轴（`cnRecoveredBattle`）继续锁定实录暴击态。
- 完整无头结果报告（`kind: 'cn-headless-result-report'`）新增 4 组纯派生投影字段（不写入项目保存 JSON）：
  - `report.nonCriticalReference`：`{ total, dps, windowMs, curve: [{ timeMs, cumulativeDamage }] }`，与当前模拟共用同一动作/时间轴的非暴击参考基线，供工作台结果条与报告直接显示 `Δ%` 及虚线对比曲线。
  - `report.damageAttribution`（v2）：由 `cnDamageAttribution.js` 基于每步 `calculationTrace.bucketInputs` 计算，输出 `bySource`、`byProvider`（含 `outgoing[].items[]`）、`byAction`（含 `extByProvider`）、`hits`、`diagnostics`、`conservation`（`providerSum === total` 守恒）。公共元素印记直接归施加者 `hero:<sourceActorId>`（`origin: 'mark'`）；全部奇波增益与奇波出伤一律归独立行 `kibo:<petId>`（含作用于主人的增益）；深渊环境归 `abyss:<roomId>`。
  - `report.timelineOverlays`：由 `cnTimelineOverlayProjection.js` 规范化输出 `{ buffBars, cooldownBars, markTracks, enemyDebuffs }`，供加高三层时间轴（英雄轨 84/68px、奇波轨 52/44px、印记与敌方状态轨 66/54px）直接渲染。
  - `report.resourceCurves`：由引擎既有 `runtimeStateCurves` 与破韧/回能记录直接投影 `{ durationMs, toughness: { max, points, breakWindows, thresholds }, sp: { max, series } }`，供轴下双向同步曲线 `CnSyncResourceCurves` 与战报曲线零拟合渲染。
- 前端仅新增两项纯界面偏好 `localStorage` 键（不进入项目存档或分享链接）：
  - `cn-workbench-theme`：`'light' | 'dark'`（默认 `'light'` 宣纸亮色，同步写入 `.cn-compact-workbench[data-theme]` 与 `document.documentElement.dataset.theme`）。
  - `cn-workbench-track-density`：`'standard' | 'compact'`（默认 `'standard'`）。
- 角色第二被动（P2，`skillSystem[5]`）保持 `uniformly-unwired` 不变。

## 2026-10-28 多段蓄力公共输入的完成证据

- 原完成投影在语义组未使用已聚合自然结束fact时，逐成员核技能/形态匹配后合并期望命中与时间证据。无伤42与有伤43共同属于一个公共H，不能只拿42的空命中期望判公共H未验证。缺成员/不匹配/pending和真实漏击仍保留。
- 原报告生命周期表仅在实际动作名称缺失时，通过已验证的语义输入组取得标准名；实际普通后继不被覆盖，真正未知动作不借无关输入改名。
- 无保存schema、技能等级规则、伤害公式或时钟变更；固定等级43仍level1/null父，普通H继承正常父技能等级。

## 2026-10-28 特定定时清除接入后续技能形态选择

- 原native layer已经能执行ImmuneAndDispel对特定子技能索引的清除，但输入编译器只在Buff/Trigger拥有索引时计算该前缀状态。现在同时识别nativeTimedFilterApplications引用ConfigTSwitchSkillIndexElementParams的情况，后继技能使用同一native layer的实际清除事件。
- 芃芃131的60ms过滤与198索引移除不会只出现在完整报告中；使用E1后，后续E按0选取。再次普通末段注入198仍可回1；专用duration=-1、clear0、CD开关均按源保留，不把通用公式参数当索引持续时间。
- 不新增角色规则、索引存储或项目保存schema。相同形状的西芙莉雅230/245、枫糖024沿同一机制，相关回归保持。

## 2026-10-28 小玉单人来源路由与累计消费子项（接入中）

- 原Worker移除单人101010的curated合同例外，沿现有通用角色源输入；原Workbench检查使用相同单人/队伍领域检查，布局与存档不变。旧显式模板函数继续保留其已支持的历史合同用途。
- 原角色输入与队伍输入共用既有空障碍射线参考，仅当同弹体/条件类型/射线距离/碰撞层完全一致才继承原声明的false，不复制旧射手位置、目标位置或子弹时钟。
- 当前101010219以既有已证getter从同源配置补读缺失的targetElementUID等4字段，原数值由supplement_vectors逐项检查不变；生成入口同步保留累计消费字段。累计消费profile在原Self属性子项之外接Player普通Stack子项，经原common-mark事件注入团队库存，不另建风计数器。
- 自动爆发动作的参考观察范围不超过剩余观察窗口；实际主技能结束仍由来源frame-count决定。无项目保存schema新增，本批仍待矩阵与网页验收。
- 实际候选图又暴露Counter派生未进输入占轴组：主播放器2620ms停止，但自动爆发7000ms才结束。原完成投影模块现在将`cnCounterDerivations`和input-triggered派生同样归到公开输入，编译器与报告共用语义组；该输入自然占轴5660ms、12个命中齐。保留原主播放器停止记录、执行顺序和伤害，原时间轴直接消费修正投影，不在UI写附加时长。

## 2026-10-28 当前英雄接收与实际离场的技能形态记录

- 沿原行为回执增加`injectionReceiver.kind=controlling-hero`，在指令执行时读取既有控权流；施放者/来源继续保留，接收英雄单独记录。独立技能的attacker仍为原英雄，executor依目标1取当刻前台，不混同Self或Player。
- 技能索引事件用`targetEntityId`存储接收者，缺少对应技能时按当前C# GetSkill为空不执行；移除恢复写0。印记沿原团队库存，报告可保留`receiverActorId`和`sourceActorId`，不新建角色专属库存。
- 原`compileCnSkillIndexState`补接现有`playerSwitchExits`，clearType8使用实际`entityLeft/leftAtMs`及接收者元素更新阶段，记录`source-field-exit-dispose`和`fieldExitReference`，不将切人键时点当实际退场。
- 原报告的技能槽表同时显示无槽位的形态切换、移除恢复与离场清除，并新增来源折叠区；保留旧持续时间折叠区与原时间轴。不新增存档schema或第二套计算核心。

## 2026-10-27 连续动作报告的显示派生

- 原主技能生命周期表消费已有 `planningAdapter.actionPresentations.standardName/name`、语义输入映射、星携释放记录和 `actionCompletions`，标准名作主文字、风味名小字；明确的普攻控制输入单独标注。没有新增动作分类数据或持久化字段。
- 完整衔接不再显示为伤害打断，切人按现有尾段标记区别“尾段保留”与“命中完整”；真实漏伤仍保留打断标签。原始 `termination`、帧数、时点与全部计算输出保持不变，报告schema1、Project1、Draft19不变。

## 2026-10-27 直接动作驱散的报告记录

- 原 `compileCnCounterDispels.journal` 的已执行事件补充 `kind: native-counter-dispel`、`actorId`、`actionId`、`targetEntityId`、`timeMs`、`sourceSequencePath`、驱散源 `elementId` 与实际支持目标 `elementIds`；未支持目标不列入后者。报告沿原事件投影读取，schema1不变。
- 原工作台属性表合并 `effects.counterDispels` 与 `effects.layers`，显示同一真实驱散的时间/接收者/属性移除。移除后清理对应显示标签，后续空驱散不重复显示属性移除。只扩运行报告字段，无Project/Draft保存字段变化。
- AllLayer清除已支持的原生Overlying属性，复用原有实例/层数/顺序；未扩大SingleLayer或为清诊断改小玉Block专用路径。真实一/两层E→A→Q与同帧前后查询已有回归。

## 2026-10-18 全部可玩角色来源与通用核心输入（进行中）

- 新cn-native-playable-roster按当前hero.isUsable=1及原表顺序建立23角色/103固定场景输入，精确关联skill/skill_level行、控制与语言ID，第二被动显式uniformly-unwired；isCollect不作为排除主角/非图鉴可用角色的条件。无关奇波(skillId,level)重复保留，不静默覆盖；实际角色入口歧义列为具体缺口。
- hero_grade_effect.switchSkill按sourceSkillId#targetSkillId读取，保留定弦激活来源，替换技能不因被提取而常驻。修复寒悠悠与红宝石的源编译失败，不修改数值或运行激活顺序。
- 全角色来源缓存位于work/cn-all-characters/source-complete-fields，包含23角色852个形态程序与对象；通过现有NativeFields和object-schema-v9补齐已证实getter字段。build216表示机械布局缓存，dataBuild245及sourceSnapshotId表示当前来源，表内容缓存230的复用证据单独保留。静态source编译不标runtimeReady。
- 新createCnCharacterSourceInput组装已有canonical核心合同，保留原生公共skillId与controlId的区别、原始公式程序、当前source和显式静止默认命中参考面板。原Worker增加cn-character-source的timeline/full通道；目前是单动作来源验证，通用连段及网页23角色切换尚未接通。参考回能实例ID与客户端实际GUID明确区分。
- KeyFrame自身注入支持非零toOwnInterval，按当前GameAssembly.Initialize的Q16毫秒/1000及InjectToTargets的now-last比较执行；目标命中间隔独立，不把自身间隔误套到伤害次数。0间隔原路径保留。
- 项目保存仍v18。本阶段68/103入口可走完参考执行，但包含未处理分支，全部runtimeAccepted仍false；其余35明确拒绝。矩阵及后续范围见work/cn-all-characters/STATE.md，不代表全角色完成或发布。

## 2026-10-18 同层真实块宽与伤害完整性提示（rc.8）

- 项目仍v18。时间轴展示增加timelineName/shortName；当前来源角色动作统一timelineSlot=0，去除140px文字占位、138px伪块与最小动作显示时长，实际区间/拖动预览区间的长度决定块宽。短块仅用A1/E/Q等简写，名称、风味与结束状态留在悬浮详情；动作库风味小字保留。
- previewTimeline的displayFacts增加damageHitKeys：记录来源输入编译中已经执行的自然结束前缀的伤害事件身份，不新增模拟调用。actionCompletions按同一核心最终结算的enemyHpDamage hitKey逐一核对，包含归属原动作的弹体/独立尾段，不比较伤害总量或仅比较次数。已保留全部来源伤害的提前结束标complete-follow-through，确实少事件标damage-interrupted；缺少或形态不匹配的证据标unverified。
- mainSkillLifecycles.termination保留原始运行时含义，不改主技能的停止或伤害执行事实。界面不再将source-input-interruption一律翻译成“打断结束”：自然连段为“连段衔接 · 伤害完整”，完整出伤后的技能切换为“完整出伤后衔接”，真实缺失显示少几次伤害。过期/待确认的显示不亮当前打断警告。
- 完整报告可复用完全相同输入的displayFacts并用其自身结算重新核对；整组请求与普通完整请求key不同的情况，在Workbench只保留匹配当前已提交输入的证据。没有额外重跑完整轴来凑展示状态；原完整报告指纹、游戏公式及输入不变。无匹配证据保持待确认。
- 本条更新rc.6/rc.7的多行文字避让约定：同角色动作块始终一层，文字不能造成动作扩宽或分行。既有整组插入、多选、缩放滚动、取消和保存恢复仍需通过真实生产页面验收。

## 2026-10-18 标准动作名、整套普攻与编辑交互继承（rc.7）

- 当前编辑目录增加actionKind/standardName展示元数据；根据原生hero.attackSkill和skillList槽逐项核对skillId，当前3角色15条映射。风味name/sourceName不改，不能按文本或技能ID尾数猜其它角色类别。Xiaoyu动作展示缓存及其生成脚本同步保留该元数据。
- 项目仍v18。normalAttackMode仅为库内点击/拖放命令（chain或single），不写入战斗输入；完整连段生成后保存现有语义动作和generationBatch分组字段。复制批次重建ID，原剪贴板行为保留。
- previewTimeline增加normalContinuations，来自当前程序的实际ContinuousAttack桥更新时间、同一时钟与输入屏蔽检查。Worker以首个已观测可执行窗口逐段走同一核心，直到无后继或回到已见技能；由来源maxInputs限制长度。普通5段与强化3段自动选择，非法首落点/未解析续接不提交半套动作。正式full编译和伤害公式不增加编辑逻辑。
- normal-chain Worker请求是临时事务；成功才一次历史提交并整组选中，取消/修改输入/切方案隔离旧回包，快速连续输入和保存等待事务完成。已有动作仍由完整轴校验。
- 显示列表及Shift范围按实际时点排序；被选动作保持相对间隔，批次管理在CN使用20ms并接原选择/移动/复制/删除/对齐流程。Ctrl滚轮以指针为锚点，Shift滚轮横向平移；缩放时重建抓取锚点抵消scrollLeft像素取整。边缘滚动遵循拖动方向。

## 2026-10-18 按录屏修复跟手显示（rc.6）

- 同一核心的previewTimeline额外返回displayFacts：来自输入编译已执行前缀的真实自然停止观测，包含actionId/skillId/formIndex/naturalDurationMs。只收集预览，不新增模拟调用；正式compile/simulate及其合同、结果/指纹保持不变。完整报告缓存不能冒充含该事实的预览缓存。
- 显示投影新增displayNaturalDurationMs；拖动绘制单独使用displayDurationMs/displayTimingPending。后者按当前输入起点裁切且不超过观测自然停止，不改durationMs/sourceDurationMs、实际hit/尾段、剪贴板或保存字段。预览结果明确标待确认，未知自然结束不按配置帧数或旧占位编造。
- 被抓动作的行号在手势内固定，其他标签围绕固定行避让；移除宽度70ms过渡以免边缘追赶鼠标。显示裁切可逐帧进行，核心继续独立确认窗口/能量/真实占轴。
- 临时事务新增pendingError，表示上一位置检查所得冲突，当前计算尚未确认时仅显示上次检查提示；不能作为当前位置已拒绝。清空/换方案时一起丢弃。
- 项目仍v18，新增字段仅在内存显示与预览投影中。新增逐帧验收同时检查相邻边缘像素误差、抓取Y偏移与自然结束后的空隙；rAF帧率不再独立构成丝滑验收。
- 时点输入框增加独立文本缓冲，异步报告不能把尚未blur的输入盖回旧值；动作选择或已提交时点变化才同步缓冲，仍在change时一次提交语义编辑/历史。真实延迟Worker回包测试验证输入中途更新不会吞文字或后续追加。

## 2026-10-18 拖动中临时整轴投影（rc.5）

- 保存仍为v18。`cnTimelineGesturePreview`持有临时options/key/epoch及最新完成report；不写入project、草稿、撤销记录或完整计算报告。
- Workbench拖动时构造语义动作快照，复用既有窗口/冷却/培养校验与同一Worker的previewTimeline。保持一在途和一最新待算；连续移动期间也发布已完成快照，不等待mouseup。旧请求的错误不会覆盖新位置，取消后的回复按事务隔离。
- TimelineGridPreview新增可选planningPreview，仅参与显示动作/实际时长/分行及冲突提示。抓取锚点始终来自已提交actions，避免结果回包重复叠加位移；鼠标松开一次历史提交，精确匹配的完成结果可复用。普通工作台默认行为不变。
- 鼠标预览按requestAnimationFrame合并；拖动中暂停游标自动滚动，但保留手动滚动的内容坐标。Esc、失焦、pointercancel与基础文档改变撤回临时状态。CSS过渡仅用于占轴宽度和分行，减少动态效果设置可关闭。
- 不复制Endaxis的游戏数据或计算规则，不修改完整角色/实机验收状态。最终验证见work/cn-boss-release/live-drag-verification.json。

## 2026-10-17 占轴与交互性能分层（rc.4）

- 项目保存仍为v18，不写入缓存、线程或性能字段。原工作台仅将planning/actions/teamSlots/baseline/playerSwitches等小语义快照发送到常驻Worker；来源模板和装配目录在线程内加载一次，未开始的任务只保留最新输入，取消旧请求不反复销毁线程。
- 同一无头核心新增 `previewTimeline` 投影入口，复用同一个编译/输入许可验证/模拟执行函数；只返回实际动作与主技能生命周期，省略编辑不需要的完整trace/诊断指纹。它的kind为 `cn-headless-timeline-preview`，不保存为完整报告，也不能被工作台拿来直接打开完整报告。显式报告仍用原simulate，伤害/Buff/资源规则和完整canonical结果不变。
- `immutableRuntimeData` 仅共享经过本进程深冻结的静态定义。Worker拥有的模板中源对象表、公式、程序等只冻结一次，演员状态/资源/输入绑定仍逐次独立复制；普通未标记输入继续原structuredClone。WeakSet标记不属于JSON协议，不能由文件伪造。变更不改变定义值、来源身份或完整输入/结果指纹。
- 64位FNV实现改用精确双32位运算，算法标识和全部旧结果保持相同；合同不再和自身重复序列化比较，输入投影去掉一次重复canonicalize。编辑投影不运行HEAD/Ledger/哈希门禁，完整导出所需的诊断指纹按需保留。
- 线程入口先注册消息监听器，再动态加载有顶层await的资源模块，避免首条消息在初始化期间丢失。Worker关闭/错误/旧回复/待算替换均有测试。三测规划不再挂载旧按键映射加载器或预取不使用的旧奇波目录；普通工作台保持原入口。
- 新增独立性能验收，记录DOM更新、线程分阶段耗时、主线程长任务、重算期间真实拖拽帧间隔及保存恢复；范围仍为现有小玉固定Boss子集，未提高角色/实战成熟度。

## 2026-10-17 连续编辑与保存恢复修复（rc.3）

- 保存仍为v18。`cnAppendQueue`只暂存尚未排入的点击意图，等待同一核心完成后依次产生语义输入；保存、导出或手动计算会等待追加排完。取消、手动改轴、撤销及切换方案会清理剩余意图，避免旧异步任务向其他方案追加。
- 等待追加时暂不可手填上一条动作的时点，待新动作放入并选中后再开放；取消剩余追加会同时撤回延迟保存/导出，并明确提示仍有未保存改动。
- 剪贴板API新增可选`resolveActionDurationMs/minimumDurationMs/snapTimeMs`，普通调用默认行为保留；三测按核心投影计算片段跨度，直接使用20ms网格，不经过60fps二次吸附。剪贴板的原动作、项目文件均保留原始语义输入，不把派生形态/实际时长写成可编辑战斗事实。
- 原时间轴拖动以内容坐标计算偏移，支持按住期间横向滚动；松手再次读取坐标。全局快捷键与动作内微调均使用20ms、Shift四格80ms。
- 指针开始操作动作时显式同步键盘焦点且禁止焦点自动滚动，避免`preventDefault`让Delete/方向键继续作用于之前聚焦的动作。
- 三测主技能投影显示实际普通攻击段数；切换方案清除其他方案的旧结果。视图轴长自动容纳当前输入/占轴，缩轴检查采用三测投影；该视图调整不扩展核心支持的观察窗口。
- 独立浏览器验收矩阵扩为桌面1440/窄屏390各19项，共38项，另含快速连续点击、取消、滚动中拖拽、真实普攻连段、框选片段、跨方案培养/切人和JSON恢复。仍只表示限定场景的前端流程，完整角色和实战一致性保持未验收。

## 2026-10-17 占轴与输入交互投影修复

- 项目保存仍为v18。已有`actionDrafts[].durationMs`是历史编辑占位，不再用来渲染三测主技能占轴；真实显示由`cnPlanningTimeline`从同一核心`mainSkillLifecycles.stoppedAtMs`投影，不能用`report.actions.endMs`的观察边界替代。视图派生`sourceDurationMs`及`timing.status=computed/stale/pending`不写回项目，不产生第二套战斗规则。
- 后台占轴预览与手动报告复用同一输入适配器、worker和结果；仅在输入／培养装配／切人改变后取消旧任务并重算，拖动预览期间不持续重算。旧结果明确标待重算，当前语义输入保存／撤销规则不变。
- `cnPlanningActionPresentation.json`只存当前已确认复用的2302423表格来源名称和图标。保留原`sourceName/sourceIcon/sourceSkillId`，展示名去掉客户端`SkillN -`前缀；没有图标时仍保留文字所在内容列，不再挤进32px图标列。
- 拖拽按最终绝对时点对齐20ms；合法组保持相对间距，旧非网格时点再次拖动会对齐。方向键、右键步长、拖入、复制粘贴同步使用该网格；精确手填仍保留用户输入并由核心提示不合法，不暗改整轴。
- 很短的已计算动作只显示输入标签，实际区间宽度独立保留；可读性排版留白不改变战斗时长。来源动作不提供手工拉伸真实持续时间的操作。

## 2026-10-17 固定 Boss 限定发布投影

- 新增编译模式`cn-boss`，仍使用唯一Workbench、同一来源输入和无头核心，不增加平行数值规则。普通构建保留原功能；限定构建只开放小玉常规语义动作，反击／闪避／位移及空中输入被明确拒绝。
- 保存仍为v18；`projectTransport.cnBossScenario`可选保存`scopeId/ enemyMoves=false/ enemyAttacks=false/ defaultHit=true`。JSON与现有历史载体保留通用transport字段。示例只保存语义技能ID／开始时点和可编辑参考面板，不保存假计算结果。
- 输入`project.metadata.cnBossScenario`记录相同场景假定，现有`planningAdapter.scope`显示范围。范围包装保留原输入不变；实际窗口、形态、伤害、资源、Buff继续由同一核心决定。
- 限定版localStorage统一增加`cn-boss:`前缀，隔离普通编辑器草稿、预设和布局。加载样例通过既有多方案接口新建方案，不直接清空旧轴。
- 新增独立`cn-boss-preview-acceptance`报告，桌面1440／窄屏390各验5条限定流程。该报告只表示本场景可供用户验收，不替代完整角色／实战或通用production reporter的42项能力。

## 2026-07-07：新版项目领域模型

当前重构主线已从旧原型技能字段扩展，进入新版项目领域模型阶段。新模型入口位于 `src/domain/projectSchema.js`，第一条真实数据 fixture 位于 `src/domain/fixtures/firstVerticalSlice.js`。

### 新版 Project 最小结构

```javascript
{
  schemaVersion: 1,
  game: 'azur-promilia',
  id: 'fixture-first-vertical-slice',
  name: '首条垂直切片：末音普攻对迅狼',
  time: {
    unit: 'ms',
    durationMs: 30000,
    fps: 60
  },
  actors: [],
  enemy: {},
  actions: [],
  resources: [],
  buffs: [],
  loadouts: [],
  metadata: {}
}
```

### 当前约束

- 内部时间单位固定为 `ms`，旧 UI 可以继续显示秒或帧，但进入运行时前必须转换。
- `actors[].characterId`、`enemy.enemyId`、`actions[].skillId` 必须能对应 `src/data/generated/` 中的真实 AzPr 数据。
- 技能动作必须保留 `timing.needsTimingData` 和 `timing.source`，直到获得可靠 asset、运行时捕获或人工标注。
- 新版项目不再使用 `skillBlocks` 作为主模型；旧字段只作为迁移输入或旧 UI 兼容来源。

### 第一条垂直切片

- 角色：末音，`characterId = 109001`
- 技能：哈库茵剑舞，`skillId = 10900101`
- 敌人：迅狼，`enemyId = 300032`
- 用途：阶段 3 `src/simulation/` 的 compiler / engine / projection 输入样本。
- 当前快照文件：`src/data/generated/first-vertical-slice.json`。该文件由 `npm run data:generate` 输出，供工作台和测试读取，避免首屏加载全量生成数据。
- 当前工作台 seed：`src/data/generated/workbench-seed.json`。该文件由 `npm run data:generate` 输出，包含 20 个角色、120 个技能和 199 个带战斗属性的敌人，字段已裁剪到工作台与运行时当前需要的范围。
- 当前工作台选择状态：`selection` 包含 `characterId`、`secondaryCharacterId`、`skillId` 和 `enemyId`。`characterId` 是当前主角色，`secondaryCharacterId` 是切人动作和多 actor 雏形使用的默认副角色。
- 当前工作台 actor：`src/domain/workbenchProjectFactory.js` 会按主/副角色生成多个 `Project.actors[]`；技能等级按角色汇总到对应 actor 的 `skillLevels` 和 `metadata.sourceSkillIds`。
- 当前工作台动作草稿：`src/domain/workbenchProjectFactory.js` 使用 `actionDrafts[]` 生成新版 `Project.actions[]`。草稿按类型保留 `id`、`type`、`skillId`、`targetCharacterId`、`startMs`、`durationMs`、`level`、`resource`、`change`、`reason`、`eventType`、`note` 等字段；生成项目时再解析为 actor、targetActor、enemy target 和 runtime 事件。
- 当前工作台敌人配置：`enemyConfig` 包含 `level`、`hpMultiplier`、`defenseMultiplier`，通过 `createEnemyFromData()` 写入新版 `Project.enemy`。
- 当前工作台草稿存储：`src/domain/workbenchDraftStorage.js` 使用 `schemaVersion: 1` 的 `workbench-draft` 保存 `selection`、`enemyConfig`、`actionDrafts`、`selectedActionId` 和 `savedAt`。该草稿是新版 workbench 专用状态，不包含旧 `skillBlocks`。
- 当前工作台时间轴投影：`TimelineGridPreview` 接收 `scenario.actors[]`、`scenario.actions[]` 和 `simulationResult.damageTimeline[]` 后按 `actor.id` / `actorId` 生成角色轨道；无 actor 的动作进入 `system` 系统轨。该轨道归属目前是 UI 投影，不改变项目 JSON schema。

### 当前动作类型

`Project.actions[]` 当前已支持以下动作类型：

| 类型         | 用途                   | 当前运行时行为                                                                                      |
| ------------ | ---------------------- | --------------------------------------------------------------------------------------------------- |
| `skill`      | 真实角色技能动作       | 进入伤害投影、冷却、资源消耗和时序缺口日志                                                          |
| `wait`       | 排轴中的等待窗口       | 输出 `WAIT` 事件，记录 `durationMs` 和 `note`，不投射伤害                                           |
| `annotation` | 排轴备注/阶段标记      | 输出 `ANNOTATION` 事件，记录 `note`，不投射伤害                                                     |
| `resource`   | 手动资源变化           | 输出 `RESOURCE_CHANGE` 事件，记录 `resource`、`change`、`reason`、`note`，并进入 `resourceTimeline` |
| `enemyEvent` | 敌人/Boss 事件标记     | 输出 `ENEMY_EVENT` 事件，记录 `eventType` 和 `note`，不投射伤害                                     |
| `switch`     | 切换到另一个角色 actor | 输出 `SWITCH` 事件，记录来源 actor、目标 actor、`durationMs` 和 `note`，不投射伤害                  |

`switch` 当前只作为日志型非伤害动作，不改变后续技能的 actor 归属、Buff 归属或队伍资源；这些属于后续机制阶段。

## 2026-07-07：最小模拟运行时输出

阶段 3 新增 `src/simulation/`，当前输出结构如下：

```javascript
{
  schemaVersion: 1,
  scenario: {
    projectId: 'fixture-first-vertical-slice',
    projectName: '首条垂直切片：末音普攻对迅狼',
    durationMs: 30000,
    actorCount: 1,
    actionCount: 1,
    enemyId: 'enemy-300032',
    enemyName: '迅狼'
  },
  eventLog: [],
  damageTimeline: [],
  resourceTimeline: [],
  summary: {
    totalRawDamage: 0,
    projectedHitCount: 0,
    actionCount: 0,
    formulaVersion: 'stage3-raw-attack-multiplier-v1',
    confidence: 'low',
    timingMissingActionCount: 0,
    timingMissingActionIds: []
  },
  diagnostics: {
    validationWarnings: [],
    limitations: []
  }
}
```

当前 `damageTimeline` 是低置信度原始伤害投影，只使用角色 `ATK` 与技能等级倍率。最终防御、抗性、暴击、Buff、奇波、装备、灵子和精确命中帧尚未纳入。

当前 `resourceTimeline` 只收集 simulation engine 明确输出的资源事件，例如技能 `spCost` 或手动 `resource` 动作产生的 `RESOURCE_CHANGE`。UI 资源面板不得从动作列表或技能描述里另行推算资源。

## 1. 变更背景和目标

为了适应新的技能系统架构，提高技能数据的灵活性和扩展性，我们对角色和技能数据结构进行了系统性重构。本次重构的主要目标是：

- 为技能数据模型增加伤害判定帧属性，实现伤害判定的精确时间点记录
- 添加绑定buff机制，使技能能够关联并触发特定的buff效果
- 确保重构后的角色和技能数据结构与新技能系统架构完全兼容
- 建立数据迁移方案，确保现有数据的完整性和准确性

## 2. 数据结构变更内容

### 2.1 技能数据结构变更

#### 2.1.1 新增字段

| 字段名        | 类型  | 描述                                     | 示例                                                                                                                           |
| ------------- | ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `damageTicks` | Array | 伤害判定帧数组，记录技能的伤害判定时间点 | `[{"offset": 45, "multiplier": 2.5, "element": "fire", "hitType": "skill"}]`                                                   |
| `buffs`       | Array | 技能触发的buff效果数组                   | `[{"name": "水之守护", "type": "defense", "value": 0.2, "duration": 10, "trigger": "onHit", "target": "self"}]`                |
| `debuffs`     | Array | 技能触发的debuff效果数组                 | `[{"name": "岩元素减抗", "type": "resistanceReduction", "value": 0.2, "duration": 10, "trigger": "onHit", "target": "enemy"}]` |

#### 2.1.2 字段变更

| 旧字段           | 新字段        | 说明                                            |
| ---------------- | ------------- | ----------------------------------------------- |
| `judgmentPoints` | `damageTicks` | 重命名并调整结构，将`time`字段改为`offset`      |
| `buff`           | `buffs`       | 从单个对象改为数组，增加`trigger`和`target`字段 |
| `debuff`         | `debuffs`     | 从单个对象改为数组，增加`trigger`和`target`字段 |

### 2.2 伤害判定帧结构

```javascript
{
  "offset": 45,          // 判定时间点（帧）
  "multiplier": 2.5,     // 伤害倍率
  "element": "fire",     // 元素类型
  "hitType": "skill",    // 攻击类型
  "description": "技能伤害" // 伤害描述（可选）
}
```

### 2.3 Buff效果结构

```javascript
{
  "name": "水之守护",         // Buff名称
  "type": "defense",        // Buff类型
  "value": 0.2,             // Buff值
  "duration": 10,           // 持续时间（秒）
  "trigger": "onHit",       // 触发条件
  "target": "self"          // 目标
}
```

### 2.4 Debuff效果结构

```javascript
{
  "name": "岩元素减抗",         // Debuff名称
  "type": "resistanceReduction", // Debuff类型
  "value": 0.2,                  // Debuff值
  "duration": 10,                // 持续时间（秒）
  "trigger": "onHit",            // 触发条件
  "target": "enemy"             // 目标
}
```

## 3. 数据迁移方案

### 3.1 迁移工具

我们创建了专门的数据迁移工具 `src/utils/dataMigration.js`，用于将旧版本的技能数据结构转换为新版本。迁移工具支持以下功能：

- 将旧的 `judgmentPoints` 转换为新的 `damageTicks`
- 将旧的单个 `buff` 转换为新的 `buffs` 数组
- 将旧的单个 `debuff` 转换为新的 `debuffs` 数组
- 为没有 `damageTicks` 的技能添加默认值
- 保留旧字段以确保兼容性

### 3.2 迁移流程

1. 检查数据版本号，判断是否需要迁移
2. 对每个角色的每个技能执行迁移
3. 更新版本号和更新时间
4. 返回迁移后的数据

### 3.3 兼容性保证

- 迁移过程中保留旧字段，确保现有代码能够继续工作
- 新字段采用合理的默认值，确保即使没有迁移的旧数据也能正常显示
- 迁移工具能够处理各种边缘情况，如缺失字段、空数组等

## 4. 代码变更

### 4.1 组件更新

- **SkillBlock.vue**：更新以支持新的 `damageTicks` 和 `buffs` 数据结构
- **旧 Editor.vue（已移除）**：历史上曾负责拖放兼容；当前生产 Workbench 通过标准 action draft 和项目规范化处理数据结构

### 4.2 工具函数

- **dataMigration.js**：新增数据迁移工具，处理旧数据到新数据结构的转换

### 4.3 测试文件

- **dataMigration.test.js**：新增单元测试，验证数据迁移的正确性

## 5. 测试验证

### 5.1 单元测试

我们编写了 comprehensive 的单元测试，验证以下功能：

- 旧的 `judgmentPoints` 到新的 `damageTicks` 的转换
- 旧的单个 `buff` 到新的 `buffs` 数组的转换
- 旧的单个 `debuff` 到新的 `debuffs` 数组的转换
- 为没有 `damageTicks` 的技能添加默认值
- 版本号检查和迁移执行

### 5.2 测试结果

所有数据迁移相关的测试用例都已通过，确保了迁移工具的正确性和可靠性。

## 6. 兼容性说明

### 6.1 向后兼容

- 旧的 `judgmentPoints`、`buff` 和 `debuff` 字段仍然保留，确保现有代码能够继续工作
- 新代码应优先使用新的 `damageTicks`、`buffs` 和 `debuffs` 字段

### 6.2 向前兼容

- 对于没有迁移的旧数据，系统会自动为其添加默认的 `damageTicks`
- 新的技能数据结构已经完全集成到技能系统中，支持所有新功能

## 7. 后续建议

### 7.1 数据维护

- 建议在添加新角色或技能时，直接使用新的数据结构
- 定期检查数据版本，确保所有数据都已迁移到最新版本

### 7.2 功能扩展

- 可以基于新的数据结构，进一步扩展技能系统的功能，如：
  - 更复杂的 buff 效果（如叠加、刷新机制）
  - 更精确的伤害判定（如多段伤害的不同元素类型）
  - 技能间的交互和联动效果

### 7.3 性能优化

- 对于大型技能数据，可以考虑使用缓存机制，减少数据迁移的开销
- 可以优化伤害判定点的计算和渲染，提高时间轴的性能

## 8. 总结

本次数据结构重构成功实现了以下目标：

- 为技能数据模型增加了伤害判定帧属性，实现了伤害判定的精确时间点记录
- 添加了绑定 buff 机制，使技能能够关联并触发特定的 buff 效果
- 确保了重构后的角色和技能数据结构与新技能系统架构完全兼容
- 建立了数据迁移方案，确保了现有数据的完整性和准确性
- 编写了单元测试，验证了数据转换的正确性

这些变更为技能系统的进一步扩展和优化奠定了坚实的基础，同时保持了与现有代码的兼容性。

## 9. 2026-07-07 Workbench 动作倍率段选择补充

新版 `workbench` 动作草稿和项目动作新增 `damageSegmentIndex` 字段。

### 9.1 字段说明

```javascript
{
  "type": "skill",
  "skillId": 10900101,
  "level": 1,
  "damageSegmentIndex": 1
}
```

- `damageSegmentIndex` 表示当前技能动作选用 `damageSegments[index]` 中的哪一个倍率段。
- 默认值为 `0`，即继续保持过去“使用第一个可解析倍率段”的行为。
- 技能切换、动作归属切换导致技能变化时，该字段会重置为 `0`。
- 保存草稿时会保留该字段；生成项目和编译 scenario 时会透传到 action。

### 9.2 当前边界

- 该字段只代表“倍率段选择”，不代表真实命中帧、前后摇、取消窗口或动作帧。
- 倍率段仍来自技能描述/等级倍率表的解析结果，真实时序仍应通过 `TimingProfile` 或运行时捕获补足。
- 当索引超出当前技能等级可用段数时，workbench 归一化会 clamp 到有效范围内。

## 10. 2026-07-07 Workbench 技能段批量生成补充

本阶段没有新增持久化字段，而是确立了技能段批量生成的草稿写入约定。

### 10.1 写入形态

从技能等级倍率表批量拆分时，会生成多条普通 `skill` 动作，每条动作继续使用阶段 4-21 引入的 `damageSegmentIndex`：

```javascript
[
  {
    id: 'action-0003',
    type: 'skill',
    skillId: 10900101,
    level: 1,
    damageSegmentIndex: 0,
  },
  {
    id: 'action-0004',
    type: 'skill',
    skillId: 10900101,
    level: 1,
    damageSegmentIndex: 1,
  },
];
```

- 批量生成不会创建新的 `multiHitAction` 或嵌套子动作结构，避免在真实命中帧确认前提前固化错误模型。
- 每条生成动作仍走普通动作保存、编译和模拟路径，因此现有草稿恢复、时间轴诊断和伤害投影逻辑可直接复用。
- 若插入时同轨已有动作占用，生成动作会继续写入结构化 `insertion` 元信息。

### 10.2 当前边界

- 生成顺序来自当前等级表可解析倍率段顺序，不代表真实动画命中顺序一定可靠。
- 生成时间仍来自现有插入策略和默认动作时长，不代表真实帧数据。
- 后续若接入 `TimingProfile` 或运行时捕获，应优先在动作 timing 层补真实 hit frame，而不是把 `damageSegmentIndex` 升级成时序字段。

## 11. 2026-07-07 Workbench 拆段生成配置补充

Workbench 草稿新增可选 `segmentSplitOptions` 配置块，用于保存动作库“拆段”生成策略。

### 11.1 字段说明

```javascript
{
  "segmentSplitOptions": {
    "intervalMs": 1500,
    "startAfterSelectedAction": true,
    "skipExistingSegments": true
  }
}
```

- `intervalMs`：批量生成多个倍率段动作时，相邻段请求起始时间的间隔。默认 `2000`，归一化范围为 `100-10000`。
- `startAfterSelectedAction`：为 `true` 时，从当前选中动作的结束时间开始生成；为 `false` 时，继续从现有推荐插入点开始生成。
- `skipExistingSegments`：为 `true` 时，跳过当前轴中已有的同角色、同技能、同等级、同 `damageSegmentIndex` 技能动作。

### 11.2 兼容性

- 该字段只存在于 `workbench-draft` 草稿层，不进入通用 `Project` action 数据模型。
- 旧草稿缺少 `segmentSplitOptions` 时会自动使用默认配置，不需要迁移脚本。
- 若某一段因同轨冲突被自动推迟，后续段会按上一段实际落点继续计算间隔；真实落点仍以动作自身 `startMs` 和可选 `insertion` 元信息为准。

### 11.3 当前边界

- `segmentSplitOptions` 只影响新生成动作，不会回写或重排已经存在的动作。
- `intervalMs` 是编辑辅助间隔，不代表真实命中帧间隔。
- `skipExistingSegments` 只按当前草稿动作字段匹配，不做语义去重或真实连段判定。

## 12. 2026-07-07 Workbench 拆段预览状态说明

阶段 4-24 新增拆段生成预览，但没有新增持久化字段。

### 12.1 临时状态

`segmentSplitPreview` 仅存在于 `Workbench.vue` 运行时状态中，用于在确认前展示预计生成结果：

```javascript
{
  "skillId": 10900101,
  "generatedCount": 3,
  "skippedCount": 1,
  "autoDelayedCount": 0,
  "actions": [
    {
      "damageSegmentIndex": 1,
      "requestedStartMs": 1000,
      "resolvedStartMs": 1000
    }
  ]
}
```

- 该结构不会保存到 `workbench-draft`，刷新或重开后不会恢复。
- 取消预览不会改变 `actionDrafts`。
- 确认预览后才会生成普通 `skill` 动作，并继续使用 `damageSegmentIndex`、`startMs` 和可选 `insertion` 元信息保存真实写入结果。

### 12.2 当前边界

- 预览只模拟当前草稿状态下的预计插入结果；如果动作、角色、拆段配置或时间轴发生变化，旧预览会被清理。
- 预览中的 `resolvedStartMs` 是编辑器插入策略的预计落点，不代表真实游戏帧。

## 13. 2026-07-07 Workbench 拆段生成批次标记补充

确认拆段预览后生成的技能动作新增可选 `generationBatch` 元信息，用于表达“这些动作来自同一次拆段生成”。

### 13.1 字段说明

```javascript
{
  "id": "action-0003",
  "type": "skill",
  "skillId": 10900101,
  "damageSegmentIndex": 1,
  "generationBatch": {
    "batchId": "segment-batch-0001",
    "source": "skill-segment-split",
    "skillId": 10900101,
    "actorCharacterId": 109001,
    "level": 1,
    "segmentCount": 4,
    "createdAt": "2026-07-07T00:00:00.000Z"
  }
}
```

- `batchId`：同一次确认拆段生成的动作共享同一个批次 ID。
- `source`：当前固定为 `skill-segment-split`。
- `skillId`、`actorCharacterId`、`level`：记录批次来源上下文。
- `segmentCount`：记录本次确认实际生成的动作数量。
- `createdAt`：记录确认生成时间。

### 13.2 兼容性

- `generationBatch` 是可选字段，旧动作缺少该字段时按普通动作处理。
- 该字段会保存在 `workbench-draft.actionDrafts[]`，并透传到 Project skill action 和编译后的 scenario action。
- 复制单个生成动作时会清除 `generationBatch`，避免复制件误入原批次。

### 13.3 当前边界

- 批次标记只表达编辑器生成来源，不代表真实连段、命中帧、动画段或取消窗口。
- 当前批量管理只提供“删除同批次动作”入口；后续可在该字段基础上继续扩展批量选择、批量重排或撤销栈。

## 14. 2026-07-07 Workbench 拆段批次整体偏移补充

阶段 4-26 没有新增持久化字段，而是基于 `generationBatch.batchId` 对同批次动作批量修改 `startMs`。

### 14.1 行为说明

- 批次整体偏移会对同一 `generationBatch.batchId` 的所有动作应用同一个时间偏移。
- 批次内动作的相对间隔保持不变。
- 偏移会按场景时间范围夹紧，避免动作起点小于 `0` 或超出 `project.time.durationMs`。
- 若批次动作原本带有自动推迟 `insertion` 元信息，整体移动后会清理该元信息和系统自动推迟备注，避免旧插入原因误导。

### 14.2 当前边界

- 批次偏移只移动动作起始时间，不重新计算真实技能帧、命中帧或取消窗口。
- 偏移后若与同轨动作重叠，仍由现有时间轴诊断报告，不自动避让。
- 批次偏移不会改变 `generationBatch` 本身；保存草稿后动作的新 `startMs` 即为权威状态。

## 15. 2026-07-07 Workbench 批次任意偏移输入补充

阶段 4-27 没有新增持久化字段，而是为已有批次整体偏移增加任意数值输入。

### 15.1 行为说明

- 用户可为同一 `generationBatch.batchId` 输入任意 `offsetMs`，再一次性应用到同批次动作。
- 输入偏移复用阶段 4-26 的整体移动逻辑：
  - 保持批次内相对间隔。
  - 按场景时间范围夹紧。
  - 清理旧自动推迟 `insertion` 元信息和系统自动推迟备注。
  - 保存后仍只以各动作 `startMs` 作为权威时间。

### 15.2 当前边界

- 任意偏移输入是 UI 临时值，不保存到草稿。
- 该输入只表达编辑器偏移量，不代表真实技能帧偏移。
- 移动后如果造成同轨重叠，仍由时间轴诊断提示，不自动避让。

## 16. 2026-07-07 Workbench 批次目标起点输入补充

阶段 4-28 没有新增持久化字段，而是为已有批次整体偏移增加目标起点输入。

### 16.1 行为说明

- 用户可为同一 `generationBatch.batchId` 输入目标 `startMs`，让批次中最早的一条动作对齐到该时间。
- 目标起点输入会在运行时换算为 `targetStartMs - currentBatchMinStartMs`，再复用阶段 4-26 的整体移动逻辑。
- 因为底层复用整体移动逻辑，所以仍会：
  - 保持批次内相对间隔。
  - 按场景时间范围夹紧。
  - 清理旧自动推迟 `insertion` 元信息和系统自动推迟备注。
  - 保存后只以各动作 `startMs` 作为权威时间。

### 16.2 当前边界

- 目标起点输入是 UI 临时值，不保存到草稿。
- 该输入只表达编辑器对齐命令，不代表真实技能首帧、命中帧或取消窗口。
- 如果目标起点超出场景边界，最终保存的 `startMs` 以夹紧后的动作时间为准。
- 对齐后如果造成同轨重叠，仍由时间轴诊断提示，不自动避让。

## 17. 2026-07-07 Workbench 批次摘要/集中管理面板补充

阶段 4-29 没有新增持久化字段，而是在 UI 层从现有动作草稿派生批次摘要。

### 17.1 派生结构

批次摘要由 `actionDrafts[]` 中带 `generationBatch.batchId` 的动作即时聚合：

```javascript
{
  "batchId": "segment-batch-0001",
  "skillName": "哈库茵剑舞",
  "sourceLabel": "拆段生成",
  "count": 4,
  "minStartMs": 3500,
  "maxStartMs": 9500,
  "selected": true
}
```

- `batchId`：来自动作自身的 `generationBatch.batchId`。
- `skillName`：优先用 `generationBatch.skillId` 在当前技能列表中反查；找不到时回退到动作名称。
- `sourceLabel`：当前把 `skill-segment-split` 显示为“拆段生成”。
- `count`：同批次动作数量。
- `minStartMs` / `maxStartMs`：同批次动作当前起点范围。
- `selected`：当前选中的动作是否属于该批次。

### 17.2 行为说明

- 批次摘要不写入 `workbench-draft`；刷新后会从已保存的 `actionDrafts[]` 重新计算。
- 批次删除、固定偏移、任意偏移和目标起点对齐集中到摘要面板执行。
- 单动作卡不再重复显示批次级删除/移动/对齐控件，只保留动作自身复制/删除与批次来源说明。
- 摘要面板继续复用阶段 4-26 至 4-28 的批次移动与对齐逻辑，保存后仍只以各动作 `startMs` 作为权威时间。

### 17.3 当前边界

- 阶段 4-29 时摘要项只反映选中态，还不能点击摘要直接定位或选择整组动作。
- 批次摘要仍是编辑器辅助视图，不代表真实连段、动作帧、命中帧或取消窗口。

## 18. 2026-07-07 Workbench 批次定位/时间轴联动补充

阶段 4-30 没有新增持久化字段，而是在 UI 层增加批次定位和同批次高亮。

### 18.1 派生状态

- `firstActionId`：批次摘要从同批次动作的最小 `startMs` 派生，用于点击摘要后定位到该批次第一条动作。
- `selectedBatchId`：动作库和时间轴都从当前 `selectedActionId` 对应动作的 `generationBatch.batchId` 派生。
- `data-batch-highlight`：仅用于 UI 和测试的派生属性，标识当前动作或伤害标记是否属于选中批次。

### 18.2 行为说明

- 点击批次摘要会发出既有 `select-action` 事件，选中该批次的第一条动作。
- 摘要内删除、偏移、对齐等控制按钮会阻止冒泡，不会误触发摘要定位。
- 动作列表中与当前选中动作同批次的动作会显示同批次高亮。
- 时间轴动作块和对应伤害标记会根据 `selectedBatchId` 显示同批次高亮。
- 保存草稿时仍只保存 `selectedActionId`、`actionDrafts[]` 等既有字段；批次定位和高亮会在恢复后重新派生。

### 18.3 当前边界

- 当前仍不保存独立的“选中批次”状态；批次高亮由当前选中动作反推。
- 点击摘要只定位到批次第一条动作，还没有滚动到对应动作卡或时间轴位置。
- 这仍是编辑器辅助联动，不代表真实连段、动作帧、命中帧或取消窗口。

## 19. 2026-07-07 技能倍率段数据源适配补充

阶段 5-1 建立了 `skillDamageSegments` 适配层，用来把当前技能倍率段从普通 `labels/values` 解析结果升级为带来源和诊断的结构。

### 19.1 来源字段

当前工作台使用的技能倍率段来自本地 AzPr 聚合数据：

- 根目录：`C:\PC2\Codex\AzPr`
- 聚合文件：`BWiki/data/hero-modules/local-all/<characterId>.hero-module.local.json`
- 技能对象：`data.skillSystem.<skillId>`
- 标签字段：`skillSystem.<skillId>.skillLevel.name`
- 等级倍率字段：`skillSystem.<skillId>.skillLevel.values[<levelIndex>]`
- 描述字段：`skillSystem.<skillId>.skillDescribe`

`scripts/generate-azpr-data.mjs` 的 `compactSkill()` 现在会保留 `source.heroModule`，所以 `workbench-seed.json` 里的技能也能追溯到本地 hero-module 文件。

### 19.2 `damageModel` 结构

`createSkillAction()` 现在通过 `createSkillDamageModel(skill, level)` 生成 `damageModel`：

```javascript
{
  "source": "azpr-local-hero-module-skill-level",
  "sourceKind": "azpr-local-hero-module-skill-level",
  "sourcePath": "C:/PC2/Codex/AzPr/BWiki/data/hero-modules/local-all/109001.hero-module.local.json",
  "skillId": 10900101,
  "characterId": 109001,
  "fieldPaths": {
    "labels": "skillSystem.10900101.skillLevel.name",
    "values": "skillSystem.10900101.skillLevel.values[0]",
    "description": "skillSystem.10900101.skillDescribe",
    "sourceTable": "BWiki/data/hero-modules/local-all/<characterId>.hero-module.local.json"
  },
  "level": 1,
  "levelIndex": 0,
  "labels": ["普攻", "重击", "闪击", "跃击"],
  "values": ["649%", "190%", "40%", "136%"],
  "diagnostics": []
}
```

### 19.3 Segment 来源

`getSkillDamageSegments()` 和模拟编译后的 `selectedDamageSegment` 会保留单段来源：

```javascript
{
  "index": 0,
  "label": "普攻",
  "rawValue": "649%",
  "multiplier": 6.49,
  "source": {
    "kind": "azpr-local-hero-module-skill-level",
    "path": "C:/PC2/Codex/AzPr/BWiki/data/hero-modules/local-all/109001.hero-module.local.json",
    "skillId": 10900101,
    "characterId": 109001,
    "level": 1,
    "levelIndex": 0,
    "labelField": "skillSystem.10900101.skillLevel.name[0]",
    "valueField": "skillSystem.10900101.skillLevel.values[0][0]"
  }
}
```

`projectSimulationResult.damageTimeline[]` 现在保留完整 `segment`，因此投影结果也能追溯倍率来源。

### 19.4 诊断码

- `skill-missing`：技能对象不存在。
- `skill-source-missing`：技能缺少本地来源路径。
- `skill-level-values-missing`：技能缺少等级倍率表。
- `skill-level-row-missing`：当前等级缺少倍率行。
- `skill-level-label-value-mismatch`：标签数量与倍率值数量不一致。
- `skill-damage-multiplier-unparseable`：某个倍率值无法解析为数字倍率。

### 19.5 当前边界

- 当前来源是 BWiki hero-module 聚合数据，虽然来自本地 AzPr 数据树，但还未与 `Assets/ResourcesAssets/Config/NewTable/skill_level.json` 做字段级交叉校验。
- 当前只解决倍率段来源和解析诊断，不解决真实命中帧、动画帧、取消窗口或完整伤害公式。

## 20. 2026-07-07 NewTable 技能等级交叉校验补充

阶段 5-2 新增 `skill-level-crosscheck.json`，用于把 hero-module 聚合技能倍率与本地 `NewTable/skill_level.json` 逐等级交叉校验。

### 20.1 来源字段

交叉校验使用两张本地表：

- 原始等级表：`C:\PC2\Codex\AzPr\Assets\ResourcesAssets\Config\NewTable\skill_level.json`
- 简体中文语言表：`C:\PC2\Codex\AzPr\Assets\ResourcesLang\chs\Table\lang_skill_level.json`

`skill_level.json` 的 `name` 和 `value` 字段是 `|` 分隔的语言 ID；生成器会通过 `lang_skill_level.json` 还原为标签和倍率文本，再与 hero-module 聚合层的 `skillLevel.name` / `skillLevel.values` 比较。

### 20.2 生成文件

`src/data/generated/skill-level-crosscheck.json` 的单个技能结构：

```javascript
{
  "skillId": 10900101,
  "characterId": 109001,
  "status": "matched",
  "matchedLevelCount": 12,
  "levels": [
    {
      "level": 1,
      "levelIndex": 0,
      "rowId": 1657,
      "status": "matched",
      "fieldPaths": {
        "row": "skill_level.rows[id=1657]",
        "labels": "skill_level.rows[id=1657].name -> lang_skill_level",
        "values": "skill_level.rows[id=1657].value -> lang_skill_level",
        "description": "skill_level.rows[id=1657].skillDescribe -> lang_skill_level"
      },
      "labels": ["普攻", "重击", "闪击", "跃击"],
      "values": ["649%", "190%", "40%", "136%"],
      "labelIds": ["7116760813568", "7116760813569", "7116760813570", "7116760813571"],
      "valueIds": ["7116760813824", "7116760813825", "7116760813826", "7116760813827"],
      "matches": {
        "labels": true,
        "values": true
      },
      "diagnostics": []
    }
  ]
}
```

当前统计：

- `matchedSkills`: 118
- `missingSkills`: 0
- `mismatchedSkills`: 2
- `matchedLevels`: 998
- `missingLevels`: 0
- `mismatchedLevels`: 2

两个真实差异项是 `10800562`（卡塔露）和 `19900361`（诺诺），表现为 `lang_skill_level.json` 缺少对应语言 ID，导致 hero-module 聚合层仍保留语言 ID 文本。

### 20.3 `damageModel.crossCheck`

`createSkillDamageModel()` 现在会附带当前等级的 `crossCheck`：

```javascript
{
  "sourceKind": "azpr-newtable-skill-level-crosscheck",
  "status": "matched",
  "tablePath": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/NewTable/skill_level.json",
  "langTablePath": "C:/PC2/Codex/AzPr/Assets/ResourcesLang/chs/Table/lang_skill_level.json",
  "skillId": 10900101,
  "characterId": 109001,
  "level": 1,
  "levelIndex": 0,
  "rowId": 1657,
  "labels": ["普攻", "重击", "闪击", "跃击"],
  "values": ["649%", "190%", "40%", "136%"],
  "matches": {
    "labels": true,
    "values": true
  }
}
```

`selectedDamageSegment.source.crossCheck` 和 `damageTimeline[].segment.source.crossCheck` 会保留单段的 `rowId`、`labelId`、`valueId`、字段路径和匹配状态。

### 20.4 新增诊断码

- `skill-level-crosscheck-skill-missing`：缺少技能 ID，无法查交叉校验。
- `skill-level-crosscheck-entry-missing`：生成索引中缺少该技能。
- `skill-level-crosscheck-level-missing`：生成索引中缺少该等级。
- `skill-level-crosscheck-row-missing`：原始 `skill_level.json` 缺少该技能行。
- `skill-level-crosscheck-level-row-missing`：原始 `skill_level.json` 缺少该等级行。
- `skill-level-crosscheck-lang-missing`：`lang_skill_level.json` 缺少 `name` 或 `value` 引用的语言 ID。
- `skill-level-crosscheck-label-mismatch`：还原标签与 hero-module 聚合标签不一致。
- `skill-level-crosscheck-value-mismatch`：还原倍率与 hero-module 聚合倍率不一致。

### 20.5 当前边界

- 本阶段确认的是技能等级显示倍率字段可信度，不代表真实命中帧、动作帧、取消窗口或完整伤害公式已经接入。
- `skill_level.coolDown` / `spCost` 仍按显示层处理，真实技能时序和资源逻辑需要继续向 `skillsub_logic`、技能 asset 或运行时捕获推进。

## 21. 2026-07-07 技能逻辑字段来源索引补充

阶段 5-3 新增 `skill-logic-index.json`，用于把当前角色技能的 `skill_level.subSkillId` 映射到 `skillsub_logic.json` 和 `skillsub_ele_value.json`。

### 21.1 来源字段

本阶段使用三张本地 NewTable：

- 技能等级表：`C:\PC2\Codex\AzPr\Assets\ResourcesAssets\Config\NewTable\skill_level.json`
- 技能逻辑表：`C:\PC2\Codex\AzPr\Assets\ResourcesAssets\Config\NewTable\skillsub_logic.json`
- 技能元素数值表：`C:\PC2\Codex\AzPr\Assets\ResourcesAssets\Config\NewTable\skillsub_ele_value.json`

映射关系：

- `skill_level.skillId` 对应角色技能 ID。
- `skill_level.subSkillId` 对应 `skillsub_logic.skillId`。
- `skillsub_ele_value.skillId + level` 对应某个 `subSkillId` 在指定等级的数值参数。

### 21.2 生成文件

`src/data/generated/skill-logic-index.json` 的单个技能结构：

```javascript
{
  "skillId": 10900101,
  "characterId": 109001,
  "status": "mapped",
  "levelCount": 12,
  "subSkillIds": [10900101],
  "subSkills": [
    {
      "subSkillId": 10900101,
      "logic": {
        "cooldownMs": 0,
        "spCost": 0,
        "selfCooldownMs": 0,
        "publicCooldownMs": 0,
        "gcdMs": 0
      },
      "displayPairs": [
        {
          "cooldownMs": 0,
          "spCost": 0
        }
      ],
      "displayMatchesLogic": true
    }
  ],
  "levels": [
    {
      "level": 1,
      "skillLevelRowId": 1657,
      "subSkillId": 10900101,
      "display": {
        "cooldownMs": 0,
        "spCost": 0
      },
      "elementValues": [
        {
          "rowId": 973,
          "elementId": 109001081,
          "valueParam": "1#1600|7#10000"
        }
      ]
    }
  ]
}
```

当前统计：

- `mappedSkills`: 76
- `missingSkills`: 0
- `mismatchedSkills`: 44
- `subSkillIds`: 120
- `missingLogicRows`: 0
- `displayLogicMismatchSubSkills`: 44
- `levelRows`: 1000
- `elementValueRows`: 2808
- `levelsMissingElementValues`: 100
- `logicRowsWithNonZeroTiming`: 60

`displayLogicMismatchSubSkills` 是信息级诊断，不代表原表错误；它表示 `skill_level.coolDown/spCost` 与 `skillsub_logic.coolDown/spCost` 在字段语义上不同，排轴和模拟必须保留来源区别。

### 21.3 `logicModel` 结构

`createSkillAction()` 现在会附带 `logicModel`：

```javascript
{
  "sourceKind": "azpr-newtable-skill-logic-index",
  "status": "mapped",
  "skillId": 10900101,
  "level": 1,
  "subSkillId": 10900101,
  "skillLevelRowId": 1657,
  "display": {
    "sourceKind": "azpr-newtable-skill-level-display",
    "cooldownMs": 0,
    "spCost": 0,
    "fieldPaths": {
      "cooldownMs": "skill_level.rows[id=1657].coolDown",
      "spCost": "skill_level.rows[id=1657].spCost",
      "subSkillId": "skill_level.rows[id=1657].subSkillId"
    }
  },
  "logic": {
    "sourceKind": "azpr-newtable-skill-logic-index",
    "cooldownMs": 0,
    "spCost": 0,
    "selfCooldownMs": 0,
    "publicCooldownMs": 0,
    "gcdMs": 0,
    "fieldPaths": {
      "cooldownMs": "skillsub_logic.rows[skillId=10900101].coolDown",
      "spCost": "skillsub_logic.rows[skillId=10900101].spCost",
      "selfCooldownMs": "skillsub_logic.rows[skillId=10900101].selfCD",
      "gcdMs": "skillsub_logic.rows[skillId=10900101].GCD"
    }
  },
  "elementValues": [
    {
      "rowId": 973,
      "elementId": 109001081,
      "valueParam": "1#1600|7#10000",
      "params": [
        { "id": 1, "value": 1600 },
        { "id": 7, "value": 10000 }
      ]
    }
  ]
}
```

### 21.4 新增诊断码

- `skill-logic-skill-missing`：缺少技能 ID，无法解析逻辑字段。
- `skill-logic-entry-missing`：生成索引中缺少该技能。
- `skill-logic-level-missing`：生成索引中缺少该技能等级。
- `skill-logic-skill-level-missing`：`skill_level.json` 缺少该技能等级行。
- `skill-logic-row-missing`：`skillsub_logic.json` 缺少 `subSkillId` 对应逻辑行。
- `skill-display-logic-timing-mismatch`：显示层 `coolDown/spCost` 与逻辑层 `coolDown/spCost` 不一致。
- `skill-element-value-row-missing`：该等级没有 `skillsub_ele_value` 数值参数行。

### 21.5 当前边界

- 当前只建立字段来源和显示/逻辑区分，还没有把 `valueParam` 的参数 ID 解释为具体命中段、伤害类型、附着或资源效果。
- 真实命中帧、动画帧、取消窗口仍需继续从技能 asset、`skillsub_logic` 关联表或运行时捕获补齐。

## 22. 2026-07-07 Workbench 技能逻辑来源展示补充

阶段 5-4 没有新增草稿持久化字段，而是在 Workbench 动作详情中展示 `logicModel` 的派生信息。

### 22.1 展示字段

技能动作详情现在展示：

- `skill_level` 显示层：`display.cooldownMs`、`display.spCost`、`skillLevelRowId`。
- `skillsub_logic` 逻辑层：`logic.cooldownMs`、`logic.spCost`、`logic.selfCooldownMs`、`logic.gcdMs`。
- `skillsub_ele_value` 当前等级参数行：`rowId`、`elementId`、`valueParam`。
- `skill-display-logic-timing-mismatch`：当显示层与逻辑层冷却/能量不一致时，显示来源差异提示。

### 22.2 派生规则

- Workbench 草稿仍只保存 `actionDrafts[]` 中的技能 ID、等级、时间、伤害段等编辑字段。
- `logicModel` 会在 `createWorkbenchProject()` / `createSkillAction()` 时由当前技能和等级重新派生。
- 保存并恢复草稿后，逻辑来源展示会从重新编译的场景动作恢复，不写入 `workbench-draft`。

### 22.3 当前边界

- 本阶段只展示来源和差异，不解释 `valueParam` 参数 ID 的战斗语义。
- UI 中展示的逻辑层字段仍不代表真实命中帧、动画帧、取消窗口或完整伤害公式。

## 23. 2026-07-07 `valueParam` 与倍率段关联诊断补充

阶段 5-5 没有新增草稿持久化字段，而是在 `logicModel` 和倍率段来源中增加派生诊断信息。

### 23.1 `logicModel.valueParamSummary`

`createSkillLogicModel(skill, level, { damageModel })` 现在会解析当前等级 `skillsub_ele_value.valueParam`，并生成摘要：

```javascript
{
  "rowCount": 2,
  "paramCount": 4,
  "uniqueParamIds": [1, 7],
  "directMatchCount": 0,
  "linkedSegmentCount": 0,
  "unmatchedSegmentCount": 4,
  "unexplainedParamIds": [1, 7]
}
```

含义：

- `rowCount`：当前技能等级命中的 `skillsub_ele_value` 行数。
- `paramCount`：解析出的 `id#value` 参数对数量。
- `uniqueParamIds`：当前等级出现过的参数 ID。
- `directMatchCount`：与倍率段候选值直接匹配的参数数量。
- `linkedSegmentCount`：至少有一个直接参数匹配的倍率段数量。
- `unmatchedSegmentCount`：能解析倍率但没有直接参数匹配的倍率段数量。
- `unexplainedParamIds`：尚未被直接匹配解释的参数 ID。

### 23.2 `logicModel.damageParameterLinks[]`

每个倍率段会生成一条关联诊断：

```javascript
{
  "segmentIndex": 0,
  "label": "普攻",
  "rawValue": "649%",
  "multiplier": 6.49,
  "status": "unmatched",
  "candidates": [
    { "kind": "raw-number", "value": 649 },
    { "kind": "multiplier", "value": 6.49 },
    { "kind": "basis-points", "value": 64900 }
  ],
  "matches": [],
  "unmatchedParamIds": [1, 7]
}
```

当前候选值只做保守枚举：

- `raw-number`：去掉 `%` 后的原始数字，例如 `649`。
- `multiplier`：解析后的倍率，例如 `6.49`。
- `basis-points`：百分数字乘 100，例如 `64900`。
- `ten-thousand-ratio`：倍率乘 10000；与 `basis-points` 数值相同时会被去重。

只有 `valueParam` 参数值与上述候选值直接相等或近似相等时，`status` 才会变为 `matched`。当前首个技能 `10900101` 与差异技能 `10100712` 都是 `unmatched`，因此不能把 `valueParam` 直接作为倍率公式来源。

### 23.3 模拟与 UI 派生字段

模拟编译和投影会把当前伤害段的关联诊断挂到段来源上：

```javascript
{
  "valueParamLink": {
    "segmentIndex": 0,
    "rawValue": "649%",
    "status": "unmatched",
    "unmatchedParamIds": [1, 7]
  }
}
```

出现位置：

- `scenario.actions[].selectedDamageSegment.source.valueParamLink`
- `damageTimeline[].segment.source.valueParamLink`
- Workbench 技能逻辑来源区的当前倍率段关联提示

这些字段都由当前技能、等级、倍率段和 `logicModel` 派生，不写入 `workbench-draft`。

### 23.4 新增诊断码

- `skill-value-param-damage-segment-unmatched`：倍率段可解析，但没有与当前等级 `valueParam` 参数值建立直接数值匹配。
- `skill-value-param-damage-segment-unparseable`：倍率段无法解析为数值，无法参与直接匹配。

### 23.5 当前边界

- 本阶段只处理直接数值匹配，不解释参数 ID 的真实战斗语义。
- `unmatched` 是预期诊断，不代表数据错误；它提醒后续开发不能把未解释的 `valueParam` 写入伤害公式。
- 下一阶段需要建立参数 ID 词典，继续调查 `1`、`7` 等参数在本地表、技能描述和战斗逻辑中的来源含义。

## 24. 2026-07-07 `valueParam` 参数 ID 词典补充

阶段 5-6 新增一个小型生成索引，用于记录 `skillsub_ele_value.valueParam` 参数 ID 的公式槽位统计和当前语义状态。

### 24.1 新增生成文件

`src/data/generated/value-param-index.json`：

```javascript
{
  "sourceKind": "azpr-newtable-value-param-index",
  "source": {
    "skillLogicIndex": "skill-logic-index.json",
    "skillsubEleValueTable": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json",
    "elementFormulaTable": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/NewTable/element_formula.json"
  },
  "summary": {
    "parameterIds": 2,
    "observedParameterPairs": 5616,
    "observedElementValueRows": 2808,
    "observedSkills": 75,
    "formulaRows": 152,
    "unresolvedParameterIds": [1, 7],
    "constantParameterIds": [7]
  },
  "params": [
    {
      "id": 1,
      "variable": "A",
      "semanticStatus": "unresolved",
      "category": "varying-formula-slot"
    },
    {
      "id": 7,
      "variable": "G",
      "semanticStatus": "unresolved",
      "category": "constant-formula-slot",
      "isConstant": true
    }
  ]
}
```

`manifest.json` 新增：

```javascript
{
  "files": {
    "valueParamIndex": "value-param-index.json"
  },
  "counts": {
    "valueParamIndex": 2
  }
}
```

`validation-report.json` 新增 info 级提示：

- `skill-value-param-semantic-unresolved`：参数 ID 已建立公式槽位统计，但战斗语义仍未确认，不能直接写入伤害公式。

### 24.2 `logicModel.elementValues[].params[]`

参数解析结果现在会附带精简词典描述：

```javascript
{
  "id": 1,
  "value": 1600,
  "descriptor": {
    "sourceKind": "azpr-newtable-value-param-index",
    "id": 1,
    "variable": "A",
    "label": "参数 1 / A",
    "semanticStatus": "unresolved",
    "category": "varying-formula-slot",
    "roleHint": "当前技能范围内随技能和等级变化的公式槽位；战斗语义未确认。",
    "isConstant": false,
    "rowCount": 2808,
    "skillCount": 75,
    "elementCount": 234,
    "minValue": 200,
    "maxValue": 408450
  }
}
```

参数 `7` 的 `descriptor.category` 为 `constant-formula-slot`，`isConstant` 为 `true`，当前观测值恒为 `10000`。

### 24.3 `logicModel.valueParamSummary`

摘要新增：

```javascript
{
  "semanticStatusCounts": {
    "unresolved": 4
  },
  "unresolvedParamIds": [1, 7],
  "constantParamIds": [7]
}
```

这些字段由当前 `valueParam` 派生，不写入 `workbench-draft`。

### 24.4 Workbench 派生展示

Workbench 技能逻辑来源区现在会展示当前参数语义状态：

- `参数 1 / A：公式槽位，语义未确认`
- `参数 7 / G：恒定公式槽位，语义未确认`

### 24.5 当前边界

- `variable` 是基于 `element_formula.functionOutput` 中 A/G 等变量命名约定的槽位推断，不等同于已确认的战斗语义。
- `semanticStatus: "unresolved"` 是本阶段的安全默认值；后续只有找到 `elementId -> 公式/效果节点` 的证据后才能升级。
- 当前仍不能把参数 `1` 或 `7` 直接写入真实伤害公式。

## 25. 2026-07-07 角色当前数值面板补充

阶段 5-7 新增角色当前面板快照，先固定“技能倍率要乘哪个角色面板值”。

### 25.1 新增生成文件

`src/data/generated/character-attribute-panels.json`：

```javascript
{
  "sourceKind": "azpr-role-attribute-current-rank-panel",
  "source": {
    "referenceWorkbook": "C:/PC2/Codex/AzPr/BWiki/generated/spreadsheets/role-attribute-dynamic-current-rank.xlsx"
  },
  "policy": {
    "level": 80,
    "currentRank": 7,
    "currentRankRunes": "all-selected",
    "rankBonusIncludedThrough": 6
  },
  "summary": {
    "characters": 20,
    "attributesPerCharacter": 29,
    "panelRows": 580
  }
}
```

单角色条目包含：

- `core.attack`、`core.maxHp`、`core.physicalDefense`、`core.magicalDefense`、`core.tuningStrength`、`core.critRate`、`core.critDamage`、`core.damageAmplification`、`core.damageReduction`。
- `attributes[]`：完整 29 项展示属性，保留 `levelBase`、`starBase`、`fixedAdd`、`percentAddRaw`、`formulaRaw`、`fixedPanelValue`、`percentBonusValue`、`panelTotalValue`、`effectiveValue`、`displayText`。

`manifest.json` 新增：

```javascript
{
  "files": {
    "characterAttributePanels": "character-attribute-panels.json"
  },
  "counts": {
    "characterAttributePanels": 20
  }
}
```

`validation-report.json` 新增：

- `character-attribute-panel-missing`：正常时 `severity: "ok"`、`count: 0`。

### 25.2 Workbench seed 压缩面板

`workbench-seed.json.gameData.characters[].attributePanel` 只保留 UI 和当前 raw 投影需要的核心字段：

```javascript
{
  "level": 80,
  "currentRank": 7,
  "currentRankRunes": "all-selected",
  "rankBonusIncludedThrough": 6,
  "core": {
    "attack": {
      "name": "攻击",
      "effectiveValue": 1920,
      "displayText": "1920"
    }
  }
}
```

完整字段以 `character-attribute-panels.json` 为准，不在 seed 中重复展开。

### 25.3 Project / Actor / Simulation 字段

`createActorFromCharacter()` 新增：

```javascript
{
  "attributePanel": character.attributePanel ?? null
}
```

`compileActor().stats` 现在优先读取 `actor.attributePanel.core`：

```javascript
{
  "attack": 1920,
  "maxHp": 10748,
  "source": "character-attribute-panel-current-rank"
}
```

`damageTimeline[]` 新增：

```javascript
{
  "attack": 1920,
  "attackSource": "character-attribute-panel-current-rank"
}
```

当前 raw 投影公式版本改为：

```javascript
'stage5-current-panel-attack-multiplier-v1';
```

### 25.4 Workbench 展示

`PropertiesPanel` 新增“角色数值面板”派生展示：

- 来源：当前动作归属 actor 的 `attributePanel`。
- 展示：攻击、生命、物防、魔防、调谐、暴击率、暴击伤害、伤害增幅等核心属性。
- 不写入 `workbench-draft`。

### 25.5 当前边界

- 本阶段只解决角色面板值来源，不代表最终伤害公式完成。
- 当前排行口径固定为 80 级、临阶 7、当前阶星赐全选；后续配装/练度编辑需要新 schema。
- 防御、抗性、暴击、增伤、减伤、buff、装备、奇波、灵子仍需后续分层接入。

## 26. 2026-07-07 技能动作形态模型修正

本阶段修正技能倍率表语义：`skillLevel.name/value` 中的 `普攻`、`重击`、`闪击`、`跃击` 等不再视为“同一个技能的多段伤害”，而是技能可生成的动作形态。

### 26.1 Damage model 派生字段

`createSkillDamageModel()` 现在输出：

```javascript
{
  "sourceKind": "azpr-local-hero-module-skill-level-action-variant",
  "variants": [
    {
      "index": 0,
      "actionVariantIndex": 0,
      "kind": "normal-attack",
      "label": "普攻",
      "displayLabel": "普通攻击",
      "rawValue": "649%",
      "multiplier": 6.49,
      "hitModel": {
        "hitCount": 5,
        "distributionStatus": "total-only",
        "totalRawValue": "649%"
      }
    }
  ],
  "actionVariants": "<same as variants>",
  "segments": "<compat alias>"
}
```

兼容字段：

- `segments` 仍保留为 `variants` 的别名，避免旧编译和测试入口一次性断裂。
- `selectedDamageSegment` 仍保留为 `selectedActionVariant` 的兼容别名，后续可在项目 schema 版本升级时再清理命名。

### 26.2 草稿索引字段

技能动作草稿新增：

```javascript
{
  "actionVariantIndex": 1,
  "damageSegmentIndex": 1
}
```

- 新逻辑优先读取 `actionVariantIndex`。
- `damageSegmentIndex` 暂时保留并同步写入，用来兼容既有 `workbench-draft`。
- `skill-segment-split` 旧批次来源仍可读取；新生成批次来源为 `skill-action-variant-split`，并新增 `variantCount`，同时保留 `segmentCount`。

### 26.3 普攻段数来源

普攻多段不再来自 `skillLevel.values[0]` 的拆分，因为当前数据只有总倍率。

当前策略：

- 从技能描述的 `【普通攻击】` 段落解析 `进行至多五段的普通攻击`。
- 生成 `hitModel.hitCount = 5`。
- `hitModel.distributionStatus = "total-only"`，表示只有总倍率 `649%`，每段真实倍率仍未确认。
- 不编造 `普攻 1段` 至 `普攻 5段` 的单段倍率。

### 26.4 Workbench 展示

- 右侧属性面板从“伤害段”改为“动作形态”。
- 动作库批量入口从“拆段”改为“形态”，按 `variants` 生成动作。
- `valueParam` 关联提示从“倍率段”改为“动作形态倍率”。

### 26.5 当前边界

- 本阶段修正动作建模，不等于拿到了普攻每一段的真实倍率、命中帧或取消窗口。
- 当前 raw 投影仍使用所选动作形态的总倍率。
- 下一步真实伤害公式分层必须以 `actionVariantIndex + hitModel` 为输入，不能再把普攻、重击、闪击、跃击当成同一动作的多段命中。

## 27. 2026-07-07 Endaxis 风格动作目录与 60fps 时间基准

阶段 5-8B 新增 Workbench 交互适配层，目标是让动作库和时间轴颗粒度先对齐 Endaxis 的排轴体验。

### 27.1 时间基准

新增 `src/domain/timebase.js`：

```javascript
{
  "WORKBENCH_FPS": 60,
  "WORKBENCH_FRAME_MS": 16.666666666667
}
```

提供：

- `msToFrame(value)`：毫秒转最近帧数。
- `frameToMs(value)`：帧数转毫秒，并做浮点尾数规整。
- `snapMsToFrame(value)`：毫秒吸附到最近 1 帧。
- `formatFrameTime(value)`：显示为 `秒s帧f`，例如 `1s30f`。

Workbench 的新增动作、拖动吸附、持续时间编辑和批次快捷偏移都按该时间基准处理。

### 27.2 动作目录

新增 `src/domain/skillActionCatalog.js`，从 `getSkillActionVariants()` 派生可直接放入时间轴的动作目录：

```javascript
[
  '普通攻击',
  '重击',
  '闪击',
  '跃击',
  '星鸣技',
  '星结合击',
  '星决技',
  '星携技',
  '极限反击',
  '完美招架',
];
```

目录条目包含：

- `kind`：稳定动作类型，例如 `normal-attack`、`star-skill`。
- `label`：动作库显示名。
- `skillId`：底层真实技能 ID。
- `actionVariantIndex` / `damageSegmentIndex`：动作形态索引和兼容索引。
- `rawValue` / `multiplier` / `hitModel`：当前可用倍率与段数信息。
- `durationFrames` / `durationMs`：暂定默认动作长度。

### 27.3 过滤规则

动作目录只收录可进入时间轴的主动战斗动作。

不会列入动作库的项包括：

- 被动技能。
- 属性提升项，例如 `暴击率`、`攻击力`。
- 资源或蓄能提示项，例如 `星决蓄能`。
- 泛化效果项，例如 `伤害提升`。

### 27.4 当前边界

- `durationFrames` 只是交互占位默认值，不是正式动作帧、命中帧或取消窗口。
- 技能名仍作为底层数据来源保留，但动作库主显示以直接动作名为准。
- `damageSegmentIndex` 继续作为兼容字段保留，后续 schema 升级时再迁移到更干净的 action variant 命名。

## 28. 2026-07-07 伤害公式分层雏形

阶段 5-8C 将原先单一 `rawDamage = attack * multiplier` 投影改为结构化公式分层输出。当前仍是 raw 投影，但每一层是否已应用会明确记录。

### 28.1 公式版本

当前模拟公式版本：

```javascript
'stage5-damage-layer-breakdown-v1';
```

### 28.2 damageTimeline 字段

`damageTimeline[]` 新增：

```javascript
{
  "formulaVersion": "stage5-damage-layer-breakdown-v1",
  "formulaBreakdown": {
    "status": "partial",
    "expression": "round(baseAttack.value * actionMultiplier.value)",
    "result": 12461,
    "appliedLayerKeys": ["baseAttack", "actionMultiplier"],
    "unappliedLayerKeys": [
      "enemyDefense",
      "enemyResistance",
      "critical",
      "damageBonus"
    ],
    "layers": {
      "baseAttack": {
        "label": "角色当前攻击",
        "value": 1920,
        "source": "character-attribute-panel-current-rank",
        "applied": true
      },
      "actionMultiplier": {
        "label": "动作形态倍率",
        "value": 6.49,
        "rawValue": "649%",
        "actionVariantIndex": 0,
        "applied": true
      },
      "enemyDefense": {
        "label": "敌人防御",
        "applied": false,
        "status": "placeholder",
        "multiplier": 1,
        "defenseMultiplier": 1
      },
      "enemyResistance": {
        "applied": false,
        "status": "placeholder",
        "multiplier": 1
      },
      "critical": {
        "applied": false,
        "status": "placeholder",
        "multiplier": 1
      },
      "damageBonus": {
        "applied": false,
        "status": "placeholder",
        "multiplier": 1
      }
    }
  }
}
```

### 28.3 编译 stats 补充

`compileActor().stats` 新增：

```javascript
{
  "damageAmplification": 0,
  "damageReduction": 0
}
```

这两个字段来自角色当前面板 `attributePanel.core`，本阶段只进入 `damageBonus` 占位层，不参与最终伤害。

### 28.4 当前边界

- 只有 `baseAttack` 与 `actionMultiplier` 会参与当前 `rawDamage`。
- `enemyDefense.defenseMultiplier` 会保留 Workbench 敌人配置，但目前仍 `applied: false`。
- `enemyResistance`、`critical`、`damageBonus` 均是明确占位层，不得把它们解释为真实公式已完成。
- 下一步需要用本地数据证据确认敌人防御/抗性和 `elementId` 公式节点后，才能升级对应层的 `applied` 状态。

## 29. 2026-07-07 战斗公式证据索引

阶段 5-8D 新增 `src/data/generated/combat-formula-evidence.json`，用于把可确认的数据来源和仍缺失的公式链路分开记录。

### 29.1 新增生成文件

`manifest.json.files` 新增：

```javascript
{
  "combatFormulaEvidence": "combat-formula-evidence.json"
}
```

`validation-report.json.counts` 新增：

```javascript
{
  "combatFormulaEvidence": 152
}
```

`azprGenerated.js` 新增访问入口：

```javascript
getAzprCombatFormulaEvidence();
```

### 29.2 evidence summary

当前摘要：

```javascript
{
  "enemyCount": 208,
  "enemiesWithProperty": 199,
  "enemiesWithBaseDefense": 198,
  "enemiesWithElementDefense": 198,
  "enemiesWithWeakPointDamage": 198,
  "allElementValueRows": 13118,
  "currentSkillElementValueRows": 2808,
  "allUniqueElementIds": 1800,
  "currentSkillUniqueElementIds": 234,
  "elementFormulaRows": 152,
  "directAllElementFormulaIdMatches": 0,
  "directCurrentElementFormulaIdMatches": 0,
  "relationStatus": "no-direct-elementId-to-element_formula-id-match"
}
```

### 29.3 敌人属性证据链

敌人属性来源链：

```text
enemy.propertyId -> unit_property.baseAttributeId -> template_value.baseAttribute -> battle_info.attrVal
```

样例 `300032 迅狼`：

```javascript
{
  "baseDefenseValues": {
    "DEF": 9000,
    "MDEF": 9000
  },
  "elementDefenseValues": {
    "FIRE_DEFENSE": 0,
    "WIND_DEFENSE": 0,
    "WATER_DEFENSE": 0
  },
  "weakPointDamageValues": {
    "WDM_FIRE": 10000,
    "WDM_WATER": 10000,
    "WDM_DARK": 10000
  }
}
```

这证明敌人防御、元素减免和弱点倍率字段有本地表来源，但不证明最终伤害公式。

### 29.4 公式证据边界

`element_formula.json` 中已发现攻击/防御相关公式行，例如：

```javascript
[
  { id: 2, functionOutput: '(self.ATK[0]*A)/10000' },
  { id: 23, functionOutput: '(self.DEF[0]*A)/10000' },
  { id: 101, functionOutput: '(self.ATK[0]*A)/10000' },
];
```

但当前全量 `skillsub_ele_value.elementId` 与 `element_formula.id` 直接等值匹配数为 `0`，因此不能直接把这些公式行应用到技能伤害。

`validation-report.json` 新增 info 级诊断：

```javascript
{
  "code": "combat-formula-evidence-direct-link-missing",
  "severity": "info"
}
```

### 29.5 当前边界

- `combat-formula-evidence.json` 是证据索引，不是公式执行层。
- 当前 `formulaBreakdown.layers.enemyDefense` 和 `enemyResistance` 仍必须保持 `applied: false`。
- 下一步需要继续追踪 skill asset / effect node，把 `skillsub_ele_value.elementId` 连接到具体公式或效果节点。

## 30. 2026-07-07 公式证据 source 接入

阶段 5-8E 将 5-8D 的证据索引接入模拟结果，但不改变最终伤害公式。

### 30.1 `formulaBreakdown.layers.enemyDefense`

`enemyDefense.status` 从纯占位升级为：

```javascript
'evidence-found-formula-unmapped';
```

`enemyDefense.source` 由字符串升级为对象：

```javascript
{
  "kind": "azpr-combat-formula-evidence-index",
  "file": "src/data/generated/combat-formula-evidence.json",
  "status": "enemy-property-attributes-found",
  "formulaStatus": "formula-rows-found-without-elementId-direct-link",
  "relationStatus": "no-direct-elementId-to-element_formula-id-match",
  "sourceChain": "enemy.propertyId -> unit_property.baseAttributeId -> template_value.baseAttribute -> battle_info.attrVal",
  "propertyId": 300032,
  "baseAttributeId": 300032,
  "attributeValues": [
    { "key": "DEF", "value": 9000 },
    { "key": "MDEF", "value": 9000 }
  ]
}
```

`defenseMultiplier`、`physicalDefense`、`magicalDefense` 仍保留在 layer 顶层，且 `applied` 仍为 `false`。

### 30.2 `formulaBreakdown.layers.enemyResistance`

`enemyResistance.status` 同样为：

```javascript
'evidence-found-formula-unmapped';
```

`enemyResistance.source` 记录动作元素和敌人元素防御字段：

```javascript
{
  "kind": "azpr-combat-formula-evidence-index",
  "file": "src/data/generated/combat-formula-evidence.json",
  "elementValueStatus": "element-values-have-params-but-no-direct-formula-id-link",
  "actionElementId": 4,
  "attributeValues": [
    { "key": "NORMAL_DEFENSE", "value": 0 },
    { "key": "FIRE_DEFENSE", "value": 0 }
  ]
}
```

`actionElementId` 只记录动作元素，不代表已经确认应套用哪个元素防御字段。

### 30.3 兼容边界

- `source` 的类型从字符串变为对象，读取方应按对象处理；若旧逻辑只展示 source 文本，需要先做格式化。
- 最终伤害仍是 `round(baseAttack.value * actionMultiplier.value)`。
- `appliedLayerKeys` 仍只有 `baseAttack` 和 `actionMultiplier`；`enemyDefense` / `enemyResistance` 仍在 `unappliedLayerKeys`。
- 下一步应生成 skill asset / effect node 候选索引，继续追踪 `skillsub_ele_value.elementId` 到真实公式节点的链路。

## 31. 2026-07-07 技能资源证据索引

阶段 5-8F 新增 `src/data/generated/skill-asset-evidence.json`，用于把表格层技能引用、AzPr Assets 缺口和 AzPr Extractor Unity 技能控制资源连接起来。

### 31.1 新增生成文件

`manifest.json.files` 新增：

```javascript
{
  "skillAssetEvidence": "skill-asset-evidence.json"
}
```

`validation-report.json.counts` 新增：

```javascript
{
  "skillAssetEvidence": 116
}
```

### 31.2 `skill-asset-evidence.json` 摘要

```javascript
{
  "sourceKind": "azpr-skill-asset-evidence-index",
  "summary": {
    "skillTableRows": 3200,
    "currentSkillCount": 120,
    "currentSkillsWithSkillTableRow": 120,
    "currentSkillsWithExtractedSkillControl": 116,
    "currentSkillsMissingExtractedSkillControl": 4,
    "skillBytesPathOwnerRows": 646,
    "uniqueSkillBytesPaths": 682,
    "existingSkillBytesPathsInAzPrAssets": 0,
    "extractedSkillControlDirectories": 4134,
    "relationStatus": "skill-control-assets-found-in-azpr-extractor"
  }
}
```

### 31.3 路径探测规则

当前探测结果：

```javascript
{
  "azprSkillRoot": {
    "path": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/Battle/Skill",
    "exists": false
  },
  "azprSkillPreloadRoot": {
    "path": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/Battle/SkillPreload",
    "exists": false
  },
  "extractorSkillListRoot": {
    "path": "C:/Codex/AzPr Extractor/ExtractedAssets/Unity/default_package/ResourcesAssets/Config/Battle/SkillList",
    "exists": true
  }
}
```

因此后续规则为：

- 表格和 Lua 缺失时，使用 AzPr Extractor 的 `raw_nostreaming_package` 导出流程补 `C:/PC2/Codex/AzPr/Assets`。
- Unity 技能、动作、效果资源缺失时，使用 AzPr Extractor 的 Unity/default*package 导出结果，当前入口是 `SkillList/skill_control*\*.asset`。
- 不把 `skillBytesPath` 字符串当作已存在文件；必须检查实际路径或 Extractor 输出。

### 31.4 当前缺口

当前 4 个技能没有匹配到 `skill_control_*.asset`：

```javascript
[10101062, 10700262, 10800562, 11200262];
```

`skill_control` MonoBehaviour 样本已记录 `startFrame`、`endFrame`、`frameCount`、`eventType`、`eventID`、`elementList` 等候选字段，但尚未解析引用关系，也尚未确认这些节点与 `skillsub_ele_value.elementId` 或 `element_formula.id` 的最终映射。

### 31.5 数据入口

`src/data/azprGenerated.js` 新增：

```javascript
getAzprSkillAssetEvidence();
```

读取方应把它作为证据索引使用；在阶段 5-8G 之前，不应把其中的帧范围直接当成最终动作时长或命中帧。

## 32. 2026-07-07 每动作三值结果契约

阶段 5-8G 新增 `simulationResult.actionResultTimeline[]`，用于保证每个动作都同时追踪三类数值变化：

- 敌人 HP 伤害。
- 敌人韧性削减。
- 自身能量变化。

### 32.1 新增顶层字段

`projectSimulationResult()` 输出新增：

```javascript
{
  "actionResultTimeline": [
    {
      "actionId": "action-0001",
      "actionType": "skill",
      "hpDamage": {},
      "toughnessDamage": {},
      "selfEnergyChange": {}
    }
  ]
}
```

旧字段 `damageTimeline` 和 `resourceTimeline` 保留，作为兼容和专门视图使用；后续工作台分析面板应优先按 `actionResultTimeline` 展示动作级结果。

### 32.2 `hpDamage`

当前 HP 伤害沿用已有 raw 投影：

```javascript
{
  "value": 12461,
  "applied": true,
  "status": "raw-hp-projection",
  "formulaBreakdown": {
    "expression": "round(baseAttack.value * actionMultiplier.value)"
  }
}
```

这仍不是最终实战伤害公式；防御、抗性、暴击、增伤等层仍保持未应用。

### 32.3 `toughnessDamage`

当前削韧固定独立占位：

```javascript
{
  "value": 0,
  "applied": false,
  "status": "formula-unmapped",
  "formulaBreakdown": {
    "unappliedLayerKeys": [
      "actionToughnessValue",
      "enemyToughnessState",
      "weaknessOrBreakModifier"
    ]
  }
}
```

削韧公式不得从 HP 伤害公式直接推导；必须后续从 `skill_control`、效果节点、敌人韧性字段或相邻 battle 表中确认。

### 32.4 `selfEnergyChange`

当前自身能量变化会应用显式资源变化，例如技能 `spCost` 或手动资源动作：

```javascript
{
  "value": -30,
  "applied": true,
  "status": "explicit-cost-applied-charge-formula-unmapped",
  "formulaBreakdown": {
    "appliedLayerKeys": ["explicitResourceDelta"],
    "unappliedLayerKeys": [
      "actionChargeGain",
      "hitEnergyGain",
      "passiveEnergyModifiers"
    ]
  }
}
```

充能获取公式仍未确认；显式消耗和手动资源变化只是已知 delta，不能代表完整自身能量公式。

### 32.5 摘要字段

`summary` 新增：

```javascript
{
  "actionResultCount": 1,
  "totalProjectedToughnessDamage": 0,
  "totalSelfEnergyDelta": 0,
  "selfEnergyDeltaByActor": [
    {
      "actorId": "actor-109001",
      "actorName": "末音",
      "resource": "sp",
      "delta": 0
    }
  ]
}
```

当前 `totalProjectedToughnessDamage` 为占位汇总，后续解析削韧公式后才会有真实含义。

### 32.6 Endaxis 参考边界

这类结果曲线可以参考 Endaxis/终末地：

- `stagger` 作为失衡/韧性类指标。
- `spRecovery`、`spReturn` 作为角色 SP 变化指标。
- 时间轴上多条曲线、标签和命中点并行展示的方式。

但机制来源必须保持蓝色星原优先：

- 蓝色星原韧性值只可类比终末地失衡值，不可直接复用终末地公式。
- 自身能量类似 SP，但必须按角色 actor 独立记录。
- 削韧、充能和 HP 伤害需要分别从蓝原表、`skill_control`、效果节点或运行时证据确认。

## 33. 2026-07-07 skill_control 效果轨道候选分类

阶段 5-8H 在 `skill-asset-evidence.json` 中新增效果轨道候选字段，用于把 `skill_control` MonoBehaviour 样本先按用途分组，供下一阶段解引用行为链。

### 33.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "effectLaneCandidateSkills": {
    "hpDamage": 1,
    "toughnessDamage": 0,
    "selfEnergyChange": 1,
    "elementEffect": 3,
    "timingControl": 4,
    "presentation": 4
  },
  "hpDamageCandidateSkills": 1,
  "toughnessCandidateSkills": 0,
  "selfEnergyCandidateSkills": 1
}
```

这些计数表示“当前抽样中至少出现过该类候选轨道的当前技能数量”，不是完整技能覆盖率，也不是公式确认数。

### 33.2 技能证据项新增字段

`currentSkillControlEvidence[]` 的 `found` 项新增：

```javascript
{
  "effectLaneCandidateSummary": {
    "hpDamage": {
      "label": "敌人 HP 伤害",
      "count": 5
    },
    "toughnessDamage": {
      "label": "敌人韧性削减",
      "count": 0
    },
    "selfEnergyChange": {
      "label": "自身能量变化",
      "count": 0
    }
  },
  "effectLaneCandidates": [
    {
      "type": "timeline-control",
      "laneHints": ["hpDamage"],
      "laneHintSource": "name-trackName-string-pattern",
      "file": "MonoBehaviour_-2219364397070875723__-2219364397070875723.json",
      "name": "攻击碰撞",
      "trackName": "攻击碰撞",
      "startFrame": 19,
      "endFrame": 20,
      "behaviorListCount": 1
    }
  ]
}
```

### 33.3 分类维度

当前固定六类候选：

| key                | 含义                                               |
| ------------------ | -------------------------------------------------- |
| `hpDamage`         | 敌人 HP 伤害候选，例如 `攻击碰撞`、`damage`、`hit` |
| `toughnessDamage`  | 敌人韧性/失衡削减候选                              |
| `selfEnergyChange` | 自身能量/充能变化候选                              |
| `elementEffect`    | 元素或属性效果候选                                 |
| `timingControl`    | 动作、跳转、打断、连击、位移等时序控制候选         |
| `presentation`     | SFX、特效、镜头、VO、武器等表现资源候选            |

分类依据是 JSON 解析后的 `name`、`trackName` 和字符串字段模式匹配。直接文本搜索可能漏掉 Unity JSON 中转义的中文字段，因此不能作为唯一依据。

### 33.4 当前边界

- `effectLaneCandidates` 是追踪入口，不是最终命中帧、削韧帧、充能帧或公式节点。
- `laneHints` 可以多值，表示同一个 MonoBehaviour 候选可能同时命中多个分类模式。
- 下一阶段必须解引用 `behaviorList`、PathID、MonoBehaviour 引用和相邻资源，才能确认真实行为对象。
- 未出现 `toughnessDamage` 或 `selfEnergyChange` 候选不代表游戏没有削韧/充能机制，只表示当前抽样和当前模式尚未定位到明确字段。

## 34. 2026-07-07 skill_control 本地行为链解引用

阶段 5-8I 在 `skill-asset-evidence.json` 中新增本地行为链证据，用于记录 `timeline control -> behaviorList -> target MonoBehaviour` 的可解析链路。

### 34.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "behaviorReferenceResolvedSkills": 5,
  "hpDamageBehaviorReferenceResolvedSkills": 1,
  "externalElementBaseReferenceSkills": 1
}
```

这些计数表示当前抽样中：

- 至少有一个 `behaviorList` 引用能解到本地 MonoBehaviour 的当前技能数。
- 至少有一个 HP 伤害候选行为链能解到本地 MonoBehaviour 的当前技能数。
- 至少有一个行为对象包含外部 `elementBaseDatas` 引用的当前技能数。

### 34.2 技能证据项新增字段

`currentSkillControlEvidence[]` 的 `found` 项新增：

```javascript
{
  "behaviorReferenceSummary": {
    "behaviorListRefs": 36,
    "resolvedBehaviorListRefs": 36,
    "unresolvedBehaviorListRefs": 0,
    "externalElementBaseRefs": 13,
    "resolvedBehaviorRefsByLane": {
      "hpDamage": 5,
      "toughnessDamage": 0,
      "selfEnergyChange": 0,
      "elementEffect": 6,
      "timingControl": 5,
      "presentation": 20
    }
  },
  "effectLaneBehaviorChains": [
    {
      "laneHints": ["hpDamage"],
      "sourceFile": "MonoBehaviour_-2219364397070875723__-2219364397070875723.json",
      "sourceName": "攻击碰撞",
      "sourceStartFrame": 19,
      "sourceEndFrame": 20,
      "behaviorRefs": [
        {
          "fileId": 0,
          "pathId": "1081335820946113461",
          "roundedPathId": "1081335820946113400",
          "targetFile": "MonoBehaviour_1081335820946113461__1081335820946113461.json",
          "status": "resolved-local-monoBehaviour"
        }
      ],
      "resolvedBehaviors": [
        {
          "pathId": "1081335820946113461",
          "scriptPathId": "8289252000250858251",
          "startFrame": 19,
          "frameCount": 1,
          "collisionLayer": 5,
          "elementalType": 1023,
          "targetType": 1,
          "externalElementBaseRefCount": 3
        }
      ]
    }
  ]
}
```

### 34.3 PathID 精度规则

Unity `m_PathID` 是 64 位整数，JavaScript `JSON.parse` 会把它读成普通 `Number` 并丢失低位精度。因此新增字段遵循：

- `pathId`：从文件名或原始 JSON 文本中抽取的精确字符串，作为证据记录使用。
- `roundedPathId`：由 `JSON.parse` 后的 Number 转成字符串，仅用于说明本次匹配经历了 JS 精度折损。
- 生成器用 `roundedPathId` 反查同目录文件索引，但输出必须保留精确 `pathId`。

### 34.4 当前边界

- `resolved-local-monoBehaviour` 只说明 `behaviorList` 能解到同目录目标 MonoBehaviour，不说明目标行为已经等于伤害公式。
- `scriptPathId = 8289252000250858251` 是识别行为类型的强线索，但仍需脚本类型名、更多样本或 typetree 证据确认。
- `elementBaseDatas[].fileId = 2` 表示外部文件引用，当前不在同目录 JSON 中；下一阶段必须追 bundle 外部对象或 Extractor 索引。
- 削韧和自身能量仍未在本地行为链中确认，不得从 HP 碰撞行为推导。

## 35. 2026-07-07 elementBaseDatas 资源映射归属

阶段 5-8J 在 `skill-asset-evidence.json` 中新增 `skillResourceMapEvidence`，并把行为对象里的外部 `elementBaseDatas` 引用匹配回根 `skillResourceMaps[].elements`。

### 35.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "resourceMapMatchedElementBaseReferenceSkills": 1,
  "resourceMapUnmatchedElementBaseReferenceSkills": 0
}
```

含义：

- `resourceMapMatchedElementBaseReferenceSkills`：至少一个外部 `elementBaseDatas` 引用能匹配到根 `skillResourceMaps[].elements` 的当前技能数。
- `resourceMapUnmatchedElementBaseReferenceSkills`：至少一个外部 `elementBaseDatas` 引用仍无法匹配根资源映射的当前技能数。

### 35.2 技能证据项新增字段

`currentSkillControlEvidence[]` 的 `found` 项新增：

```javascript
{
  "skillResourceMapEvidence": {
    "status": "root-skillResourceMaps-found",
    "file": "skill_control_10900101__-2033047303768548289.json",
    "resourceMapCount": 2,
    "elementRefCount": 8,
    "resourceMaps": [
      {
        "index": 0,
        "skillIds": [10900101],
        "subSkillIds": [10900101],
        "stateNames": ["Skill0_1"],
        "hitEffects": ["11_109001_116"]
      },
      {
        "index": 1,
        "skillIds": [10900101],
        "subSkillIds": [109001011],
        "stateNames": ["Skill0_6"],
        "hitEffects": ["11_109001_133", "11_109001_005"]
      }
    ]
  }
}
```

`behaviorReferenceSummary` 新增：

```javascript
{
  "resourceMapMatchedElementBaseRefs": 13,
  "resourceMapUnmatchedElementBaseRefs": 0
}
```

`elementBaseDataRefs[]` 新增：

```javascript
{
  "fileId": 2,
  "pathId": "-5633710717881758712",
  "roundedPathId": "-5633710717881759000",
  "resourceMapMatchCount": 1,
  "resourceMapMatches": [
    {
      "resourceMapIndex": 1,
      "subSkillIds": [109001011],
      "stateNames": ["Skill0_6"],
      "hitEffects": ["11_109001_133", "11_109001_005"]
    }
  ]
}
```

### 35.3 当前边界

- `resourceMapMatches` 只证明外部 element 引用属于哪组 `skillResourceMaps`，不证明已经解析了 element 对象本体。
- `effects` / `hitEffects` 是资源名线索，不等同于伤害公式、削韧公式或充能公式。
- 这些资源映射帮助缩小追踪范围：下一步应沿 `subSkillId`、`stateName`、`hitEffects` 和 element PathID 继续找对象结构。
- 当前仍不能把 `elementBaseDatas` 直接映射到 `skillsub_ele_value.elementId` 或 `valueParam`。

## 36. 2026-07-07 行为脚本类型候选和 element 类型目录

阶段 5-8K 在 `skill-asset-evidence.json` 中新增行为脚本类型候选和 IL2CPP element 类型候选目录，用于继续追踪 HP 伤害、削韧和自身能量的真实效果节点。

### 36.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "scriptTypeCandidateSkills": 1,
  "elementTypeCatalogCandidates": 2
}
```

含义：

- `scriptTypeCandidateSkills`：至少一个已解出的行为对象带有 `scriptTypeCandidate` 的当前技能数。
- `elementTypeCatalogCandidates`：当前固化到 IL2CPP 类型目录中的候选类型数量。

### 36.2 顶层新增 elementTypeCatalogEvidence

```javascript
{
  "elementTypeCatalogEvidence": {
    "status": "il2cpp-element-type-candidates-found",
    "source": "C:/Codex/AzPr Extractor/outputs/il2cpp-dump/dump.cs",
    "elementTypes": [
      {
        "role": "self-energy-change",
        "className": "TSpElementParams",
        "label": "能量",
        "typeDefIndex": 9754,
        "baseType": "TElementParams",
        "evidenceKind": "config-element-params"
      },
      {
        "role": "hp-damage-runtime",
        "className": "DamageElement",
        "typeDefIndex": 6976,
        "baseType": "BaseElement",
        "evidenceKind": "runtime-element"
      }
    ]
  }
}
```

### 36.3 resolvedBehaviors 新增 scriptTypeCandidate

`effectLaneBehaviorChains[].resolvedBehaviors[]` 在字段签名吻合时新增：

```javascript
{
  "scriptPathId": "8289252000250858251",
  "scriptTypeCandidate": {
    "status": "field-signature-matched",
    "confidence": "medium",
    "className": "InjectToTargetKeyFrameBehaviorData",
    "typeDefIndex": 7239,
    "baseType": "SkillBehaviorData",
    "interfaces": ["IElementSkillBehaviourData"],
    "matchedFields": [
      "collisionLayer",
      "elementalType",
      "targetType",
      "elementBaseDatas",
      "toOwnElementBaseDatas",
      "damageEffectId"
    ]
  }
}
```

`behaviorReferenceSummary` 新增：

```javascript
{
  "scriptTypeCandidateBehaviorRefs": 5
}
```

### 36.4 当前边界

- `scriptTypeCandidate` 是 `scriptPathId` 加导出字段签名的候选，不是直接 MonoScript 资源名解析。
- `elementTypeCatalogEvidence` 只是后续查找对象体的类型目录，不证明 `m_FileID = 2` 外部对象已经被解析。
- 仍必须继续解析 bundle 外部对象表，才能确认 `elementId`、`valueParam`、削韧、充能或公式 ID。

## 37. 2026-07-07 external element 对象本体摘要

阶段 5-8L 在 `skill-asset-evidence.json` 中新增 `externalElementObjectEvidence`，用于把 `skill_control` 中的 `m_FileID = 2` external element PathID 解析到 `d_assets_resourcesassets_config_battle_element_assets` 共享对象池。

### 37.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "externalElementObjectResolvedSkills": 1,
  "externalElementObjectResolvedRefs": 8,
  "externalElementObjectUnresolvedRefs": 0
}
```

含义：

- `externalElementObjectResolvedSkills`：至少一个 external element 对象本体已解析的当前技能数。
- `externalElementObjectResolvedRefs`：已解析到对象本体的 PathID 数量。
- `externalElementObjectUnresolvedRefs`：仍未解析到对象本体的 PathID 数量。

### 37.2 顶层新增 externalElementObjectEvidence

```javascript
{
  "externalElementObjectEvidence": {
    "status": "element-objects-resolved",
    "summary": {
      "skillCount": 1,
      "resolvedSkills": 1,
      "requestedPathIds": 8,
      "resolvedPathIds": 8,
      "unresolvedPathIds": 0
    },
    "skills": [
      {
        "skillId": 10900101,
        "skillControlBundle": {
          "bundleIndex": 75402,
          "logicalName": "d_assets_resourcesassets_config_battle_skilllist_skill_control_10900101",
          "packName": "ypm6fu6ccxdszvz7zhuinq"
        },
        "elementAssetsBundle": {
          "bundleIndex": 74227,
          "logicalName": "d_assets_resourcesassets_config_battle_element_assets"
        },
        "scriptClassCounts": {
          "TDamageElementParams": 3,
          "TFxElementParams": 2,
          "TFreezeFrameElementParams": 2,
          "TBuffElementParams": 1
        }
      }
    ]
  }
}
```

### 37.3 对象摘要字段

`externalElementObjectEvidence.skills[].objects[]` 的关键字段：

```javascript
{
  "pathId": "-5633710717881758712",
  "status": "resolved-in-element-assets-bundle",
  "containerPath": "Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_109001251.asset",
  "scriptPathId": "3156599909451817364",
  "elementConfigId": 109001251,
  "scriptTypeCandidate": {
    "className": "TDamageElementParams",
    "typeDefIndex": 9720
  },
  "formulaParams": {
    "function_1": 1,
    "function_2": 2,
    "formulaParamValues": [1000, 3000, 0, 0, 0, 8500, 10000, 10000]
  },
  "damageFields": {
    "weakBreakDamageRate": 7000,
    "recoverSP": 5899,
    "petRecoverSP": 22999,
    "recoverInterval": 9999
  },
  "mediaPackNames": ["11_109001_133"]
}
```

### 37.4 当前边界

- 已解析对象本体，不等于已确认最终公式。
- `TDamageElementParams` 中的 `formulaParams`、`weakBreakDamageRate`、`recoverSP`、`petRecoverSP` 是 HP、削韧、充能三条计算链的候选字段。
- 下一阶段必须确认这些字段的缩放、触发次数、目标归属和与 `skillsub_ele_value` / `element_formula` 的关系。

## 38. 2026-07-07 TDamageElementParams 三值字段映射摘要

阶段 5-8M 在 `skill-asset-evidence.json` 中新增 `damageElementFieldMappingEvidence`，用于把已解析出的 `TDamageElementParams` 对象拆成 HP 伤害、敌人韧性削减、自身能量变化三条候选链。

### 38.1 summary 新增字段

`skill-asset-evidence.json.summary` 新增：

```javascript
{
  "damageElementFieldMappedSkills": 1,
  "damageElementFieldMappedObjects": 3,
  "hpDamageFieldCandidateRefs": 3,
  "toughnessDamageFieldCandidateRefs": 3,
  "selfEnergyFieldCandidateRefs": 3,
  "damageElementSkillLogicBridgeMatches": 2
}
```

含义：

- `damageElementFieldMappedSkills`：存在 `TDamageElementParams` 字段映射的当前技能数。
- `damageElementFieldMappedObjects`：已映射的 `TDamageElementParams` 对象数。
- `hpDamageFieldCandidateRefs`：HP 伤害候选字段引用数。
- `toughnessDamageFieldCandidateRefs`：敌人韧性削减候选字段引用数。
- `selfEnergyFieldCandidateRefs`：自身能量变化候选字段引用数。
- `damageElementSkillLogicBridgeMatches`：同 elementId 能桥接到 `skill-logic-index.json.levels.elementValues` 的对象数。

### 38.2 顶层新增 damageElementFieldMappingEvidence

```javascript
{
  "damageElementFieldMappingEvidence": {
    "status": "damage-element-field-candidates-found",
    "summary": {
      "skillCount": 1,
      "mappedSkills": 1,
      "damageElementObjects": 3,
      "hpDamageCandidateRefs": 3,
      "toughnessDamageCandidateRefs": 3,
      "selfEnergyCandidateRefs": 3,
      "skillsubElementBridgeMatchedObjects": 2,
      "skillsubElementBridgeMissingObjects": 1,
      "skillsubElementBridgeLevelRows": 24
    }
  }
}
```

### 38.3 fieldMappings 对象摘要

`damageElementFieldMappingEvidence.skills[].fieldMappings[]` 的关键字段：

```javascript
{
  "elementConfigId": 109001081,
  "hpDamage": {
    "status": "candidate-from-TDamageElementParams-formulaParams",
    "formulaFunctionIds": {
      "function_1": 1,
      "function_2": 2
    },
    "formulaSlotCandidates": [
      { "slot": 1, "variable": "A", "rawValue": 1000 },
      { "slot": 2, "variable": "B", "rawValue": 1900 },
      { "slot": 6, "variable": "F", "rawValue": 2500 },
      { "slot": 7, "variable": "G", "rawValue": 10000 }
    ]
  },
  "toughnessDamage": {
    "status": "candidate-from-TDamageElementParams-weak-break-fields",
    "weakBreakDamageRate": 7000,
    "hitType": 1,
    "knockBackId": 1,
    "knockBackForce": 1
  },
  "selfEnergyChange": {
    "status": "candidate-from-TDamageElementParams-recover-sp-fields",
    "recoverSP": 2700,
    "petRecoverSP": 10399,
    "recoverInterval": 9999
  }
}
```

### 38.4 skillLevelBridge 摘要

当 `elementConfigId` 能在当前技能等级值中找到同 elementId 时，`skillLevelBridge` 会记录等级桥接：

```javascript
{
  "status": "skillsub-element-level-bridge-found",
  "elementConfigId": 109001081,
  "levelRows": 12,
  "parameterIds": [1, 7],
  "varyingParameterIds": [1],
  "firstLevel": {
    "level": 1,
    "valueParam": "1#1600|7#10000"
  },
  "lastLevel": {
    "level": 12,
    "valueParam": "1#3360|7#10000"
  },
  "formulaParamAlignment": {
    "status": "same-element-id-found-slot-alignment-unverified",
    "firstLevelDirectSlotMatches": [7],
    "firstLevelMismatches": [
      {
        "id": 1,
        "variable": "A",
        "skillsubValue": 1600,
        "formulaParamValue": 1000
      }
    ]
  }
}
```

### 38.5 当前边界

- `damageElementFieldMappingEvidence` 是字段候选映射，不是最终公式。
- `skillsub_ele_value.valueParam` 已能桥接部分 elementId 的等级值，但 `valueParam` 与 `formulaParamValues` 的覆盖关系、缩放关系和公式输入顺序仍未确认。
- 下一阶段应把这些候选字段接入 `actionResultTimeline[]` source 层和 Workbench 展示层，保持未确认公式 `applied: false`，再继续验证 HP、削韧、充能三条最终计算链。

## 39. 2026-07-08 actionResultTimeline 三值 sourceEvidence 摘要

阶段 5-8N 把 `damageElementFieldMappingEvidence` 接入 `simulationResult.actionResultTimeline[]`。每个动作的 HP 伤害、敌人韧性削减、自身能量变化三槽都可以携带 `sourceEvidence`，用于说明当前动作能追溯到哪些 `TDamageElementParams` 候选字段。

### 39.1 hpDamage.sourceEvidence

```javascript
{
  "hpDamage": {
    "value": 12461,
    "applied": true,
    "status": "raw-hp-projection",
    "sourceEvidence": {
      "kind": "azpr-damage-element-field-mapping-evidence",
      "file": "src/data/generated/skill-asset-evidence.json",
      "status": "candidate-fields-found",
      "skillId": 10900101,
      "actionVariantIndex": 0,
      "actionVariantLabel": "普攻",
      "logicElementIds": [109001081, 109001306],
      "matchedElementConfigIds": [109001081, 109001306],
      "unbridgedElementConfigIds": [109001251],
      "candidateCount": 2,
      "bridgeMatchedLevelRows": 24
    }
  }
}
```

HP 槽仍使用当前 raw 投影值；`sourceEvidence` 只是候选字段来源。`hpDamage.formulaBreakdown.layers.damageElementFields` 会把这些候选字段作为未应用层记录。

### 39.2 toughnessDamage.sourceEvidence

```javascript
{
  "toughnessDamage": {
    "value": 0,
    "applied": false,
    "status": "candidate-fields-found-formula-unmapped",
    "sourceEvidence": {
      "status": "candidate-fields-found",
      "candidateCount": 2,
      "candidates": [
        {
          "elementConfigId": 109001081,
          "fieldCandidate": {
            "weakBreakDamageRate": 7000,
            "hitType": 1,
            "knockBackId": 1,
            "knockBackForce": 1
          }
        }
      ]
    }
  }
}
```

削韧槽找到候选字段后会从纯 `formula-unmapped` 升级为 `candidate-fields-found-formula-unmapped`，但仍保持 `applied: false` 和 `value: 0`。

### 39.3 selfEnergyChange.sourceEvidence

```javascript
{
  "selfEnergyChange": {
    "value": 0,
    "applied": false,
    "status": "candidate-fields-found-charge-formula-unmapped",
    "sourceEvidence": {
      "status": "candidate-fields-found",
      "candidateCount": 2,
      "candidates": [
        {
          "elementConfigId": 109001081,
          "fieldCandidate": {
            "recoverSP": 2700,
            "petRecoverSP": 10399,
            "recoverInterval": 9999
          }
        }
      ]
    }
  }
}
```

若动作同时有显式 SP 消耗，`selfEnergyChange.value` 仍只应用显式资源 delta，`sourceEvidence` 只说明后续充能公式候选字段。

### 39.4 Workbench 展示

Workbench 分析面板新增“三值来源”列表，当前展示：

- 每个动作的 HP / 削韧 / 充能候选数量。
- 已桥接的 elementId，例如 `109001081, 109001306`。
- 当前动作三值结果摘要，例如 `伤害 12,461 · 韧性 0 · 能量 0`。

### 39.5 当前边界

- `sourceEvidence` 不是最终公式结果，只证明动作级结果可以追溯到候选字段。
- 当前动作形态和 element 的匹配仍是 `skillId + logicModel.elementValues[].elementId` 级别，尚未精确到命中帧或动作段。
- 下一阶段需要验证 `valueParam` 和 `formulaParamValues` 的真实覆盖/缩放关系，再决定是否把候选字段推进到 applied 公式层。

## 40. 2026-07-08 valueParam / formulaParamValues 槽位关系诊断摘要

阶段 5-8O 在 `skill-asset-evidence.json.damageElementFieldMappingEvidence` 中增强 `skillLevelBridge.formulaParamAlignment`，用于记录 `skillsub_ele_value.valueParam` 与 `TDamageElementParams.formulaParamValues` 同编号槽位的候选关系。

### 40.1 summary 新增字段

```javascript
{
  "valueParamFormulaSlotDirectMatchObjects": 2,
  "valueParamFormulaSlotOverrideCandidateObjects": 2,
  "valueParamFormulaSlotUnresolvedObjects": 2
}
```

含义：

- `valueParamFormulaSlotDirectMatchObjects`：至少有一个参数在所有检查等级中与同编号 `formulaParamValues` 槽位直接匹配的对象数。
- `valueParamFormulaSlotOverrideCandidateObjects`：至少有一个参数显示出同编号槽位覆盖候选的对象数。
- `valueParamFormulaSlotUnresolvedObjects`：已桥接到技能等级值但仍未确认最终公式关系的对象数。

### 40.2 parameterSummaries

`skillLevelBridge.formulaParamAlignment.parameterSummaries[]` 新增参数级诊断：

```javascript
{
  "id": 1,
  "variable": "A",
  "formulaParamValue": 1000,
  "levelRows": 12,
  "minValue": 1600,
  "maxValue": 3360,
  "firstLevelValue": 1600,
  "lastLevelValue": 3360,
  "uniqueValues": [1600, 1760, 1920, 2080, 2240, 2400, 2560, 2720, 2880, 3040, 3200, 3360],
  "isConstantAcrossLevels": false,
  "directSlotMatchLevels": [],
  "mismatchLevels": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  "progression": {
    "status": "arithmetic-progression",
    "step": 160
  },
  "relationStatus": "level-scaling-override-candidate"
}
```

### 40.3 当前样本结论

末音 `10900101`：

- `109001081` / `109001306` 的参数 `1 / A`：`valueParam` 从 1 级 `1600` 到 12 级 `3360`，每级 +160；同编号 `formulaParamValues[0]` 固定为 `1000`，因此记录为 `level-scaling-override-candidate`。
- `109001081` / `109001306` 的参数 `7 / G`：`valueParam` 在 1-12 级恒为 `10000`，与 `formulaParamValues[6] = 10000` 全等级直连匹配，因此记录为 `constant-direct-slot-match`。
- `109001251`：仍无同 elementId 的技能等级桥接，不能检查槽位关系。

### 40.4 当前边界

- `level-scaling-override-candidate` 不是最终公式确认，只说明 `valueParam` 和同编号 `formulaParamValues` 槽存在强候选覆盖关系。
- `constant-direct-slot-match` 不是最终公式确认，只说明同编号槽位值一致。
- 下一阶段应把这些参数级关系接入动作级 `sourceEvidence` 和 Workbench 展示层，再继续追 `formulaParams.function_1/function_2` 的实际执行公式。

## 41. 2026-07-08 actionResultTimeline 公式槽位 sourceEvidence 摘要

阶段 5-8P 把 `formulaParamAlignment.parameterSummaries` 接入动作级 `sourceEvidence`，并在 Workbench 三值来源里显示未应用公式候选。

### 41.1 sourceEvidence.formulaSlotAlignmentSummary

`actionResultTimeline[].hpDamage.sourceEvidence` 新增：

```javascript
{
  "formulaSlotAlignmentSummary": [
    {
      "id": 1,
      "variable": "A",
      "relationStatus": "level-scaling-override-candidate",
      "formulaParamValue": 1000,
      "firstLevelValue": 1600,
      "lastLevelValue": 3360,
      "progression": {
        "status": "arithmetic-progression",
        "step": 160
      },
      "candidateCount": 2
    },
    {
      "id": 7,
      "variable": "G",
      "relationStatus": "constant-direct-slot-match",
      "formulaParamValue": 10000,
      "candidateCount": 2
    }
  ]
}
```

含义：

- `candidateCount`：当前动作桥接到的候选 element 中，有多少个给出相同参数关系。
- `relationStatus`：仍是未应用公式候选，不改变 `hpDamage.value`。

### 41.2 candidates[].skillLevelBridge.formulaSlotAlignment

每个候选 element 的 `skillLevelBridge` 新增 compact 字段：

```javascript
{
  "formulaSlotAlignment": {
    "status": "same-element-id-found-slot-alignment-unverified",
    "conclusion": "slot-override-candidate-unconfirmed",
    "directSlotMatchParamIds": [7],
    "overrideCandidateParamIds": [1],
    "parameterSummaries": []
  }
}
```

### 41.3 Workbench 展示

Workbench 分析面板三值来源当前会显示：

```text
公式候选 A 覆盖候选 1,600-3,360 / G 常量匹配 10,000
```

### 41.4 当前边界

- 这些字段只是把 5-8O 的槽位关系带入动作结果和 UI，不应用最终公式。
- 下一阶段需要继续确认 `function_1/function_2` 的公式入口和执行链，否则不能把 A/G 候选推进到 applied 层。

## 42. 2026-07-08 TDamageElementParams formulaFunctionEvidence

阶段 5-8Q 在 `skill-asset-evidence.json.damageElementFieldMappingEvidence` 中新增 `hpDamage.formulaFunctionEvidence`，用于记录 `TDamageElementParams.formulaParams.function_1/function_2` 到 `element_formula.id` 的候选公式行。

### 42.1 summary 新增字段

```javascript
{
  "formulaFunctionCheckedObjects": 3,
  "formulaFunctionDirectElementFormulaObjects": 3,
  "formulaFunctionRefs": 6,
  "formulaFunctionMatchedRefs": 6,
  "formulaFunctionUnmatchedRefs": 0,
  "formulaFunctionUniqueIds": [1, 2]
}
```

含义：

- `formulaFunctionCheckedObjects`：包含可检查 `function_1/function_2` 的 `TDamageElementParams` 对象数。
- `formulaFunctionRefs`：检查到的 function 引用条数；当前 3 个对象各 2 条，共 6 条。
- `formulaFunctionMatchedRefs` / `formulaFunctionUnmatchedRefs`：functionId 是否能在 `element_formula.id` 中找到同 ID 行。
- `formulaFunctionUniqueIds`：当前命中的唯一 functionId；末音 `10900101` 为 `[1, 2]`。

### 42.2 hpDamage.formulaFunctionEvidence

每个 `fieldMappings[].hpDamage` 新增：

```javascript
{
  "formulaFunctionEvidence": {
    "status": "direct-element-formula-id-candidates-found",
    "relationStatus": "function-id-matches-element_formula-id-candidate",
    "applied": false,
    "functionRefs": [
      {
        "field": "function_1",
        "functionId": 1,
        "status": "element_formula-row-found",
        "elementFormulaRow": {
          "id": 1,
          "functionOutput": "G/10000",
          "variables": ["G"]
        },
        "variableInputs": [
          {
            "variable": "G",
            "paramId": 7,
            "formulaParamSlot": 7,
            "formulaParamValue": 10000,
            "slotStatus": "formula-param-slot-found"
          }
        ],
        "applied": false
      },
      {
        "field": "function_2",
        "functionId": 2,
        "status": "element_formula-row-found",
        "elementFormulaRow": {
          "id": 2,
          "functionOutput": "(self.ATK[0]*A)/10000",
          "variables": ["A"]
        },
        "variableInputs": [
          {
            "variable": "A",
            "paramId": 1,
            "formulaParamSlot": 1,
            "formulaParamValue": 1000,
            "slotStatus": "formula-param-slot-found"
          }
        ],
        "applied": false
      }
    ],
    "matchedFunctionIds": [1, 2],
    "unmatchedFunctionIds": []
  }
}
```

### 42.3 IL2CPP 证据锚点

`runtimeEvidence[]` 当前记录：

- `FormulaParams.function_1/function_2/formulaParamValues`
- `DamageElement.ExecuteEffect/Execute/BaseExecute/Parse`
- `SkillElementInjector.OnExecuteDamageElement/ExecuteDamageElement`
- `BattleConfigManager.elementFormulaConfig`
- `ElementFormulaData`
- `TDElementFormula`

这些锚点说明 functionId 与公式配置存在候选关联，但仍不能证明 `DamageElement` 的最终组合顺序。

### 42.4 当前边界

- `formulaFunctionEvidence.applied` 必须保持 `false`，直到确认真实执行顺序和完整公式。
- 当前只确认 `function_1 = 1 -> G/10000`、`function_2 = 2 -> (self.ATK[0]*A)/10000` 的候选直连。
- 还未确认 `function_1/function_2` 是加法、乘法、兜底/主公式、前后处理，还是其他运行时分支。
- 下一阶段应把该证据接入动作级 `sourceEvidence` 和 Workbench 展示层，继续保持不参与数值计算。

## 43. 2026-07-08 actionResultTimeline 公式函数 sourceEvidence 摘要

阶段 5-8R 把 `hpDamage.formulaFunctionEvidence` 接入动作级 `sourceEvidence`，并在 Workbench 三值来源里显示未应用公式函数候选。

### 43.1 sourceEvidence.formulaFunctionSummary

`actionResultTimeline[].hpDamage.sourceEvidence` 新增：

```javascript
{
  "formulaFunctionSummary": [
    {
      "field": "function_1",
      "functionId": 1,
      "status": "element_formula-row-found",
      "relationStatus": "function-id-matches-element_formula-id-candidate",
      "functionOutput": "G/10000",
      "variables": ["G"],
      "variableInputs": [
        {
          "variable": "G",
          "paramId": 7,
          "formulaParamSlot": 7,
          "formulaParamValue": 10000,
          "slotStatus": "formula-param-slot-found",
          "candidateCount": 2
        }
      ],
      "candidateElementConfigIds": [109001081, 109001306],
      "candidateCount": 2,
      "applied": false
    },
    {
      "field": "function_2",
      "functionId": 2,
      "functionOutput": "(self.ATK[0]*A)/10000",
      "variables": ["A"],
      "variableInputs": [
        {
          "variable": "A",
          "paramId": 1,
          "formulaParamSlot": 1,
          "formulaParamValue": 1000,
          "slotStatus": "formula-param-slot-found",
          "candidateCount": 2
        }
      ],
      "candidateElementConfigIds": [109001081, 109001306],
      "candidateCount": 2,
      "applied": false
    }
  ]
}
```

含义：

- `field`：来自 `TDamageElementParams.formulaParams.function_1/function_2`。
- `functionOutput`：对应 `element_formula.id = functionId` 的公式输出文本。
- `variableInputs`：将公式变量按 A=1、G=7 等约定映射回 `formulaParamValues` 槽位。
- `candidateElementConfigIds` / `candidateCount`：当前动作桥接到多少个候选 damage element 支持同一条公式函数关系。
- `applied`：必须为 `false`，表示只展示证据，不参与数值。

### 43.2 candidates[].fieldCandidate.formulaFunctionEvidence

`sourceEvidence.candidates[].fieldCandidate` 会保留 compact `formulaFunctionEvidence`，用于从动作结果反查单个候选 element 的 functionId、公式行和变量槽位。

### 43.3 Workbench 展示

Workbench 分析面板三值来源当前会显示：

```text
公式函数候选 f1 G/10000 / f2 self.ATK[0]*A/10000
```

### 43.4 当前边界

- 该摘要只是动作级证据视图，不改变 `hpDamage.value`。
- 下一阶段需要把候选公式做成未应用数值预览，并与 `skill_level` 描述倍率 raw HP 投影做差异诊断。

## 44. 2026-07-08 actionResultTimeline 公式候选 preview

阶段 5-8S 在 `actionResultTimeline[].hpDamage.sourceEvidence` 中新增 `formulaCandidatePreview`，用于把 `element_formula` 候选公式代入当前动作上下文，和现有 raw HP 投影做差异诊断。

### 44.1 sourceEvidence.formulaCandidatePreview

示例：

```javascript
{
  "formulaCandidatePreview": {
    "status": "candidate-preview-computed-combination-unconfirmed",
    "applied": false,
    "baseAttack": {
      "key": "self.ATK[0]",
      "value": 1920,
      "source": "character-attribute-panel-current-rank"
    },
    "rawProjection": {
      "value": 12461,
      "expression": "round(baseAttack.value * actionMultiplier.value)",
      "actionMultiplier": 6.49,
      "rawMultiplier": "649%",
      "source": "current-skill-level-description-raw-projection"
    },
    "functionPreviews": [
      {
        "elementConfigId": 109001081,
        "field": "function_2",
        "functionId": 2,
        "functionOutput": "(self.ATK[0]*A)/10000",
        "formulaParamPreview": {
          "inputSource": "TDamageElementParams.formulaParamValues",
          "value": 192,
          "roundedValue": 192,
          "status": "computed"
        },
        "currentLevelPreview": {
          "inputSource": "skill_logic.currentLevel.valueParam",
          "valueParam": "1#1600|7#10000",
          "value": 307.2,
          "roundedValue": 307,
          "status": "computed"
        },
        "comparison": {
          "status": "compared-to-raw-projection",
          "rawProjectionValue": 12461,
          "previewRoundedValue": 307,
          "delta": -12154,
          "ratioToRawProjection": 0.0246,
          "differenceStatus": "large-difference"
        },
        "applied": false
      }
    ],
    "diagnostics": {
      "comparablePreviewCount": 2,
      "largeDifferenceCount": 2,
      "statuses": ["not-compared-scalar-candidate", "large-difference"]
    }
  }
}
```

### 44.2 输入来源

- `baseAttack`：当前模拟已应用的角色攻击，来自角色数值面板。
- `formulaParamPreview`：直接使用 `TDamageElementParams.formulaParamValues` 槽位。
- `currentLevelPreview`：优先使用当前动作 `logicModel.elementValues.valueParam` 的同编号槽位，用于验证技能等级覆盖候选。
- `rawProjection`：现有 `skill_level` 描述倍率 raw HP 投影，仍是当前 `hpDamage.value` 的来源。

### 44.3 Workbench 展示

Workbench 分析面板三值来源当前会显示：

```text
候选预览 f2 等级值 307 vs raw 12,461，约 2.5%
```

### 44.4 当前边界

- `formulaCandidatePreview.applied` 必须保持 `false`。
- 当前 f2 预览与 raw 投影差距巨大，不能把 `element_formula` 候选直接迁入最终公式。
- 下一阶段必须继续追 `DamageElement` function 组合顺序、命中段绑定、等级覆盖规则和动作描述倍率之间的关系。

## 45. 2026-07-08 formulaCandidatePreview 组合诊断矩阵

阶段 5-8T 在 `formulaCandidatePreview` 中新增 `combinationPreviews`，用于验证简单 function 组合是否能解释当前 raw HP 投影。

### 45.1 formulaCandidatePreview.combinationPreviews

示例：

```javascript
{
  "combinationPreviews": [
    {
      "elementConfigId": 109001081,
      "strategy": "function_2-current-level-value-param",
      "expression": "function_2",
      "inputSource": "skill_logic.currentLevel.valueParam",
      "functionValues": {
        "function_2": 307.2
      },
      "value": 307.2,
      "roundedValue": 307,
      "hitCount": 5,
      "comparison": {
        "status": "compared-to-raw-projection",
        "rawProjectionValue": 12461,
        "previewRoundedValue": 307,
        "delta": -12154,
        "ratioToRawProjection": 0.0246,
        "requiredScaleToRaw": 40.59,
        "requiredPerHitScaleToRaw": 8.12,
        "differenceStatus": "large-difference"
      },
      "status": "combination-preview-computed",
      "applied": false
    }
  ]
}
```

当前会生成以下简单组合：

- `function_2`
- `function_1 * function_2`
- `function_1 + function_2`

每组组合分别使用 `TDamageElementParams.formulaParamValues` 和当前等级 `skill_logic.currentLevel.valueParam` 两套输入。

### 45.2 diagnostics 新增字段

```javascript
{
  "combinationPreviewCount": 12,
  "combinationLargeDifferenceCount": 12
}
```

含义：

- `combinationPreviewCount`：当前动作所有候选 element 的简单组合预览条数。
- `combinationLargeDifferenceCount`：与 raw HP 投影差异超过阈值的组合条数。

### 45.3 Workbench 展示

Workbench 分析面板三值来源当前会显示：

```text
组合诊断 f2 需 ×40.6 才接近 raw / 每 hit ×8.1
```

### 45.4 当前边界

- `combinationPreviews` 只验证简单组合，不代表真实 `DamageElement` 运行顺序。
- 当前简单组合仍远低于 raw HP，说明下一步应扩大样本并继续追命中段绑定、运行时额外缩放和动作描述倍率之间的关系。

## 46. 2026-07-08 formulaCandidatePatternSummary 跨动作差异模式

阶段 5-8U 在仿真 `summary` 中新增 `formulaCandidatePatternSummary`，用于把多个动作的候选公式预览与 raw HP 投影做同口径比较。

### 46.1 summary.formulaCandidatePatternSummary

示例：

```javascript
{
  "formulaCandidatePatternSummary": {
    "status": "formula-candidate-patterns-found",
    "actionCount": 4,
    "comparableActionCount": 4,
    "preferredStrategy": "function_2-current-level-value-param",
    "strategies": ["function_2-current-level-value-param"],
    "requiredScaleMin": 2.5,
    "requiredScaleMax": 40.59,
    "requiredScaleRange": 38.09,
    "previewRoundedValueCount": 1,
    "previewRoundedValues": [307],
    "scaleSpreadStatus": "varies-by-action-variant",
    "previewValueStatus": "same-preview-across-actions",
    "missingRuntimeScaleStatus": "tracks-description-multiplier-before-runtime-hit-mapping",
    "applied": false
  }
}
```

含义：

- `preferredStrategy`：当前优先比较的候选组合，默认为 `function_2-current-level-value-param`。
- `requiredScaleMin` / `requiredScaleMax`：各动作候选值需要乘上的缩放范围，才能接近 raw HP 投影。
- `previewRoundedValues`：候选公式预览值集合；当前四动作样本均为 `307`。
- `scaleSpreadStatus`：判断所需缩放是否随动作形态明显变化。
- `missingRuntimeScaleStatus`：阶段性解释标签；当前表示候选值一致，但 raw 投影随描述倍率变化。
- `applied`：必须保持 `false`，该摘要只做证据诊断。

### 46.2 actionSummaries

每个动作保留一条可比较摘要：

```javascript
{
  "actionId": "action-segment-0",
  "actionName": "普通攻击",
  "actionVariantIndex": 0,
  "actionVariantLabel": "普攻",
  "rawMultiplier": "649%",
  "rawProjectionValue": 12461,
  "previewRoundedValue": 307,
  "requiredScaleToRaw": 40.59,
  "requiredPerHitScaleToRaw": 8.12,
  "damageFields": {
    "amp": 6553,
    "physicalRatio": 10000,
    "elementCalFactor": 10000,
    "formulaParamsCount": 0
  },
  "applied": false
}
```

注意：

- `damageFields` 保留 `TDamageElementParams` 原始缩放值，不在该层归一化。
- 当前 `formulaParamsCount = 0` 来自已压缩的 source evidence；若后续需要分析每个公式参数，应从 `formulaSlotAlignmentSummary` 或原始 generated evidence 补链。
- 四动作样本只证明 f2 候选值未随动作描述倍率变化，不证明 f2 无效。

### 46.3 Workbench 展示

Workbench 分析面板三值来源下会显示：

```text
候选模式 1 动作 · f2 缩放 ×40.6 / 每 hit ×8.1
```

多动作时会显示缩放范围，例如：

```text
候选模式 4 动作 · f2 缩放 ×2.5-×40.6 / 每 hit ×2.5-×11.9，随描述倍率变化
```

### 46.4 当前边界

- `formulaCandidatePatternSummary` 不参与 HP、削韧、充能计算。
- 不能把 `requiredScaleToRaw` 当作真实公式常量；它只是“候选预览值与当前 raw 投影之间缺多少”的诊断值。
- 下一阶段需要把这些差异与 `skill_control` 行为节点命中数量、命中帧、element 绑定和 hitEffects 关联。

## 47. 2026-07-08 skillControlBehaviorCorrelations 技能级行为节点关联

阶段 5-8V 在 `formulaCandidatePatternSummary` 中新增 `skillControlBehaviorCorrelations`，用于把 formula candidate 差异模式与当前技能级 `skill_control` 行为链证据关联。

### 47.1 summary.formulaCandidatePatternSummary.skillControlBehaviorCorrelations

示例：

```javascript
{
  "skillControlBehaviorCorrelations": [
    {
      "status": "skill-level-hp-behavior-candidates-found",
      "sourceKind": "azpr-skill-control-behavior-chain-evidence",
      "file": "src/data/generated/skill-asset-evidence.json",
      "scope": "skill-level-not-action-variant-bound",
      "skillId": 10900101,
      "skillName": "哈库茵剑舞",
      "hpLaneCandidateCount": 5,
      "resolvedHpBehaviorRefCount": 5,
      "externalElementBaseRefCount": 13,
      "resourceMapMatchedElementBaseRefCount": 13,
      "sampledHpBehaviorChainCount": 3,
      "sampledResolvedHpBehaviorCount": 3,
      "hitFrameStartFrames": [13, 16, 19],
      "resourceBindings": {
        "subSkillIds": [10900101, 109001011],
        "stateNames": ["Skill0_6", "Skill0_1"],
        "hitEffects": [
          "11_109001_133",
          "11_109001_005",
          "11_109001_116"
        ]
      },
      "correlationStatus": "skill-level-only-action-variant-binding-unresolved",
      "applied": false
    }
  ]
}
```

含义：

- `hpLaneCandidateCount`：当前技能 `skill_control` 中按 HP 伤害 lane 分类的行为候选数。
- `resolvedHpBehaviorRefCount`：HP lane 行为引用解到本地 MonoBehaviour 的数量。
- `externalElementBaseRefCount` / `resourceMapMatchedElementBaseRefCount`：外部 element 引用与根 `skillResourceMaps` 的匹配情况。
- `sampledHpBehaviorChainCount` / `sampledResolvedHpBehaviorCount`：当前 generated evidence 中实际保留的 HP 行为链样本数。
- `hitFrameStartFrames`：当前样本里已看到的行为开始帧，仍是采样值。
- `resourceBindings`：从行为节点的 `elementBaseDatas` 反查到的 `subSkillIds`、`stateNames`、`hitEffects`。
- `correlationStatus`：明确当前只是技能级关联，动作形态绑定尚未确认。

### 47.2 actionSummaries[].skillControlBehaviorCorrelation

每个动作摘要会保留精简版字段：

```javascript
{
  "skillControlBehaviorCorrelation": {
    "status": "skill-level-hp-behavior-candidates-found",
    "scope": "skill-level-not-action-variant-bound",
    "hpLaneCandidateCount": 5,
    "resolvedHpBehaviorRefCount": 5,
    "sampledHpBehaviorChainCount": 3,
    "hitFrameStartFrames": [13, 16, 19],
    "stateNames": ["Skill0_6", "Skill0_1"],
    "hitEffects": [
      "11_109001_133",
      "11_109001_005",
      "11_109001_116"
    ],
    "correlationStatus": "skill-level-only-action-variant-binding-unresolved",
    "applied": false
  }
}
```

该字段用于把每个动作的 f2 候选差异与同技能行为证据放在同一观察面板中，但不代表该动作已经绑定到这些行为节点。

### 47.3 Workbench 展示

Workbench 候选模式摘要会追加行为节点提示：

```text
候选模式 1 动作 · f2 缩放 ×40.6 / 每 hit ×8.1 / 行为节点 5 候选 · 帧 13f/16f/19f · Skill0_6/Skill0_1
```

### 47.4 当前边界

- `skillControlBehaviorCorrelations.applied` 必须保持 `false`。
- 当前字段只证明技能级行为候选和资源归属存在，不证明动作形态级绑定。
- 阶段 5-8W 已扩展 generated evidence 的采样策略，完整 HP 行为链样本见第 48 节。

## 48. 阶段 5-8W：动作形态级行为绑定候选

阶段 5-8W 把技能级 HP 行为节点继续推进到动作形态级候选绑定，但仍保持证据态，不参与实际伤害计算。

### 48.1 skillAssetEvidence.currentSkillControlEvidence[]

`src/data/generated/skill-asset-evidence.json` 在每个 current skill control item 中新增按 lane 保留的样本：

```javascript
{
  "effectLaneCandidatesByLane": {
    "hpDamage": [
      { "name": "攻击碰撞", "startFrame": 19, "endFrame": 20 },
      { "name": "普通-攻击碰撞", "startFrame": 13, "endFrame": 14 }
    ]
  },
  "effectLaneBehaviorChainsByLane": {
    "hpDamage": [
      {
        "sourceName": "普通-攻击碰撞",
        "sourceStartFrame": 12,
        "sourceEndFrame": 13,
        "resolvedBehaviors": [
          {
            "scriptTypeCandidate": {
              "className": "InjectToTargetKeyFrameBehaviorData"
            },
            "startFrame": 12,
            "frameCount": 1,
            "elementBaseDataRefs": [
              {
                "resourceMapMatches": [
                  {
                    "subSkillIds": [10900101],
                    "stateNames": ["Skill0_1"],
                    "hitEffects": ["11_109001_116"]
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```

含义：

- `effectLaneCandidatesByLane`：按 HP / toughness / energy 等 lane 分类保留的 effect node 候选样本。
- `effectLaneBehaviorChainsByLane`：按 lane 保留的已解引用行为链样本，包含原始行为节点帧、`resolvedBehaviors[]`、`elementBaseDataRefs[]`、`resourceMapMatches[]` 等证据。
- `stateName`、`subSkillId` 和 hitEffect 在 generated evidence 里来自 `resourceMapMatches[]`；仿真投影会再折叠为 `stateNames`、`subSkillIds` 和 `hitEffects` 便于界面展示。
- 当前阶段只对 HP lane 生成动作绑定候选；韧性和能量 lane 仍等待蓝色星原真实字段确认。

### 48.2 formulaCandidatePatternSummary.skillControlBehaviorCorrelations[]

仿真投影在技能级关联摘要中新增动作形态绑定候选：

```javascript
{
  "actionVariantBindingStatus": "action-variant-binding-candidates-generated-unconfirmed",
  "actionVariantBindingSummary": {
    "actionVariantCount": 4,
    "boundCandidateCount": 4,
    "confidenceLevels": ["medium", "low"],
    "statuses": ["action-variant-binding-candidates-found"]
  },
  "actionVariantBindingCandidates": [
    {
      "actionId": "action-0001",
      "actionLabel": "普攻",
      "confidence": "medium",
      "bindingStatus": "normal-action-name-state-candidate-unconfirmed",
      "candidateCount": 5,
      "topCandidates": [
        {
          "sourceName": "普通-攻击碰撞",
          "sourceStartFrame": 12,
          "sourceEndFrame": 13,
          "stateNames": ["Skill0_1"],
          "subSkillIds": [10900101],
          "hitEffects": ["11_109001_116"]
        }
      ],
      "applied": false
    }
  ]
}
```

### 48.3 actionSummaries[].skillControlBehaviorCorrelation

每个动作摘要会带上该动作自己的候选绑定精简视图：

```javascript
{
  "skillControlBehaviorCorrelation": {
    "actionVariantBindingStatus": "action-variant-binding-candidates-generated-unconfirmed",
    "actionVariantBindingCandidate": {
      "confidence": "medium",
      "bindingStatus": "normal-action-name-state-candidate-unconfirmed",
      "topCandidates": [
        {
          "sourceName": "普通-攻击碰撞",
          "sourceStartFrame": 12,
          "stateNames": ["Skill0_1"]
        }
      ],
      "applied": false
    }
  }
}
```

Workbench 候选模式摘要会追加动作绑定提示：

```text
候选模式 1 动作 · f2 缩放 ×40.6 / 每 hit ×8.1 / 行为节点 5 候选 · 帧 12f/13f/16f/19f · Skill0_6/Skill0_1 · 绑定候选 普攻->Skill0_1 12f/13f
```

### 48.4 当前边界

- 所有 `actionVariantBindingCandidates[].applied` 和 `actionVariantBindingCandidate.applied` 必须保持 `false`。
- 【普通攻击】当前只有中置信候选：`普通-攻击碰撞 / Skill0_1 / 12-13f, 13-14f`。
- 【重击 / 闪击 / 跃击】当前只是低置信共享候选：`攻击碰撞 / Skill0_6`。
- 下一阶段必须验证 `Skill0_1` / `Skill0_6` 与动作形态的真实对应关系，不能把候选直接写入最终伤害公式。

## 49. 阶段 5-8X-A：stateTimingEvidence

阶段 5-8X-A 新增状态/时序控制证据索引，用于继续验证 `Skill0_1` / `Skill0_6` 与动作形态的真实对应关系。

### 49.1 behavior script candidates

`skill-asset-evidence.json` 现在可识别三类行为脚本候选：

- `AnimationBehaviorData`：字段签名来自 `dump.cs:284907-284946`，关键字段包括 `selectedStateName`、`aniLength`、`aniStartFrame`、`aniEndFrame`。
- `EventBridgeBehaviorData`：字段签名来自 `dump.cs:285740-285783`，关键字段包括 `allowAttack`、`allowMove`、`allowJump`、`allowDodge`、`bridge`、`type`、`skillId`、`frameIndex`。
- `InjectToTargetKeyFrameBehaviorData`：阶段 5-8K 已接入的 HP 命中注入行为。

### 49.2 currentSkillControlEvidence[].stateTimingEvidence

新增字段示例：

```javascript
{
  "stateTimingEvidence": {
    "status": "state-timing-evidence-found-action-binding-unconfirmed",
    "sourceKind": "azpr-skill-control-state-timing-evidence",
    "scope": "skill-level-action-state-candidates",
    "hpStateWindowCount": 5,
    "timingControlChainCount": 5,
    "animationStateControlCount": 1,
    "eventBridgeControlCount": 4,
    "hpStateNames": ["Skill0_1", "Skill0_6"],
    "animationStateNames": ["Skill0_6"],
    "eventBridgeSkillIds": [0, 80102, 10900102],
    "stateFindings": [
      {
        "stateName": "Skill0_1",
        "status": "hp-state-resource-map-only-no-local-animation-control",
        "hpStartFrames": [12, 13],
        "animationControlCount": 0
      },
      {
        "stateName": "Skill0_6",
        "status": "hp-state-has-animation-control-candidate",
        "hpStartFrames": [13, 16, 19],
        "animationControlCount": 1
      }
    ],
    "bindingStatus": "state-timing-evidence-candidates-unconfirmed",
    "applied": false
  }
}
```

### 49.3 projection / Workbench

- `formulaCandidatePatternSummary.skillControlBehaviorCorrelations[].stateTimingEvidence`：保留技能级状态/时序证据摘要。
- `formulaCandidatePatternSummary.skillControlBehaviorCorrelations[].stateTimingEvidenceStatus`：快速状态字段。
- `actionSummaries[].skillControlBehaviorCorrelation.stateTimingFindings`：按动作主置信候选过滤的 state finding。
- Workbench 候选模式摘要会追加：

```text
状态证据 Skill0_1 仅资源命中 / Skill0_6 动画+命中
```

### 49.4 当前边界

- 这些字段仍为证据索引，所有 `applied` 必须保持 `false`。
- `Skill0_6` 有动画状态控制和 HP 命中窗口，但仍不能拆分重击、闪击、跃击。
- `Skill0_1` 只有 HP 资源映射命中，尚未在同一 `skill_control_10900101` 中找到动画状态控制；下一步需要追相关 `skill_control_10900102.asset`、`skill_control_80102.asset`、Yoo index 和 EventBridge runtime。

## 50. 阶段 5-8X-B：eventBridgeTargetSkillControlEvidence

阶段 5-8X-B 在 `stateTimingEvidence` 下新增 EventBridge 目标技能 skill_control 摘要，用于确认跳转/桥接目标是否仍属于同一普攻链。

### 50.1 stateTimingEvidence.eventBridgeTargetSkillControlEvidence

字段示例：

```javascript
{
  "eventBridgeTargetSkillControlEvidence": {
    "status": "event-bridge-target-skill-controls-indexed",
    "targetSkillIds": [80102, 10900102],
    "foundTargetSkillControlCount": 1,
    "missingTargetSkillControlCount": 1,
    "childSkillTargetIds": [10900102],
    "targetAnimationStateNames": ["Skill0_2"],
    "targetHpTrackNames": ["普攻-攻击碰撞"],
    "targetSkillControls": [
      {
        "skillId": 10900102,
        "status": "found",
        "skillTableStatus": "found",
        "parentSkill": 10900101,
        "relationToSourceSkill": "child-skill-of-source",
        "animationStateNames": ["Skill0_2"],
        "hpTimelineCandidateCount": 4,
        "eventBridgeSkillIds": [0, 10900103]
      },
      {
        "skillId": 80102,
        "status": "missing-skill-control-directory",
        "skillTableStatus": "missing-skill-table-row",
        "relationToSourceSkill": "unknown-target-not-in-skill-table"
      }
    ],
    "applied": false
  }
}
```

### 50.2 projection / Workbench

- `formulaCandidatePatternSummary.skillControlBehaviorCorrelations[].stateTimingEvidence.eventBridgeTargetSkillControlEvidence` 保留压缩摘要。
- Workbench 状态证据后追加目标技能摘要：

```text
目标技能 10900102->Skill0_2 / 80102缺失
```

### 50.3 当前边界

- 目标技能摘要只证明 EventBridge 目标 skill_control 的存在、状态名和候选 HP 轨道，不直接证明最终动作绑定。
- `10900102` 已确认是 `10900101` 的子技能，并继续桥接到 `10900103`；下一阶段应递归追完整普攻连段链。
- `80102` 暂不在 `SkillList` 和当前 `skill.json`，必须先确认它是否是非技能表 ID、枚举值或其他资源 ID，不能直接按技能控制处理。

## 51. 阶段 5-8X-C：递归普攻连段链候选

阶段 5-8X-C 将 `eventBridgeTargetSkillControlEvidence` 从单跳目标摘要扩展为递归目标链索引，并新增 `normalAttackChainCandidate`。本节覆盖并更新第 49 / 50 节中对末音 `10900101` 的旧样例：当前 `Skill0_1` 已通过直接 `AnimationBehaviorData` 补证为动画+命中候选，`EventBridge` 目标不再只停留在 `10900102` 单跳。

### 51.1 stateTimingEvidence 更新

`stateTimingEvidence` 现在同时合并：

- timingControl 行为链中解析出的 `AnimationBehaviorData` / `EventBridgeBehaviorData`。
- skill_control 目录顶层直接挂载的 `AnimationBehaviorData` / `EventBridgeBehaviorData`。

合并时优先保留 timingControl 链上的轨道名和帧窗，直接扫描只用于补缺口。当前末音 `10900101` 的摘要：

```javascript
{
  "animationStateControlCount": 2,
  "eventBridgeControlCount": 5,
  "animationStateNames": ["Skill0_1", "Skill0_6"],
  "stateFindings": [
    {
      "stateName": "Skill0_1",
      "status": "hp-state-has-animation-control-candidate",
      "hpStartFrames": [12, 13],
      "animationControlCount": 1
    },
    {
      "stateName": "Skill0_6",
      "status": "hp-state-has-animation-control-candidate",
      "hpStartFrames": [13, 16, 19],
      "animationControlCount": 1
    }
  ],
  "applied": false
}
```

### 51.2 eventBridgeTargetSkillControlEvidence 更新

新增或扩展字段：

- `directTargetSkillIds`：源 skill_control 直接 EventBridge 目标。
- `targetSkillIds`：递归追踪后见到的所有目标 ID。
- `chainDepthMax`：当前追踪到的最大跳数。
- `targetSkillControls[].discoveryDepth`：目标 skill_control 位于第几跳。
- `targetSkillControls[].discoveredFromSkillId`：由哪个 skill_control 桥接发现。
- `normalAttackChainCandidate`：同源 `parentSkill` 子 skill_control 组成的普攻连段候选。

末音 `10900101` 当前摘要：

```javascript
{
  "eventBridgeTargetSkillControlEvidence": {
    "status": "event-bridge-target-skill-controls-indexed",
    "directTargetSkillIds": [80102, 10900102],
    "targetSkillIds": [80102, 10900102, 10900103, 10900104, 10900105],
    "targetSkillControlCount": 5,
    "foundTargetSkillControlCount": 4,
    "missingTargetSkillControlCount": 1,
    "childSkillTargetIds": [10900102, 10900103, 10900104, 10900105],
    "chainDepthMax": 4,
    "targetAnimationStateNames": [
      "Skill0_2",
      "Skill0_3",
      "Skill0_4",
      "Skill0_5"
    ],
    "normalAttackChainCandidate": {
      "status": "normal-attack-child-skill-chain-candidate-unconfirmed",
      "chainSkillIds": [10900102, 10900103, 10900104, 10900105],
      "chainLength": 4,
      "animationStateNames": [
        "Skill0_2",
        "Skill0_3",
        "Skill0_4",
        "Skill0_5"
      ],
      "hpTimelineCandidateCount": 30,
      "bridgeTargetSkillIds": [0, 10900103, 10900104, 10900105],
      "applied": false
    },
    "applied": false
  }
}
```

### 51.3 projection / Workbench

- `compactEventBridgeTargetSkillControlEvidence()` 保留 `directTargetSkillIds`、`chainDepthMax`、`normalAttackChainCandidate`、`discoveryDepth`、`discoveredFromSkillId`。
- Workbench 状态证据后优先显示普攻链摘要：

```text
普攻链 10900102->Skill0_2 / 10900103->Skill0_3 / +2 · 目标缺失 80102
```

### 51.4 当前边界

- `normalAttackChainCandidate.applied` 必须保持 `false`。
- 当前只确认普攻连段 skill_control 链和 HP timeline 候选存在，还没有建立普通攻击第 1/2/3/4/5 段与每 hit 伤害/削韧/充能节点的最终绑定。
- `80102` 仍是缺失目标，不可直接按技能表行处理。
- 下一阶段应新增普通攻击多段/每 hit 候选字段，建议暂命名为 `normalAttackHitChainCandidate`。

## 52. 阶段 5-8Y：normalAttackHitChainCandidate

阶段 5-8Y 新增普通攻击多段 / 每 hit 候选字段。该字段仍是 evidence，不是最终公式输入。

### 52.1 stateTimingEvidence.normalAttackDescriptionEvidence

从技能描述【普通攻击】段落解析普通攻击段数：

```javascript
{
  "normalAttackDescriptionEvidence": {
    "status": "normal-attack-hit-count-found",
    "sourceKind": "azpr-skill-description-normal-attack-hit-count",
    "sectionTitle": "普通攻击",
    "expectedHitCount": 5,
    "sourceField": "skill.description.plain",
    "applied": false
  }
}
```

### 52.2 eventBridgeTargetSkillControlEvidence.normalAttackHitChainCandidate

字段示例：

```javascript
{
  "normalAttackHitChainCandidate": {
    "status": "normal-attack-hit-chain-candidates-found-unconfirmed",
    "sourceKind": "azpr-normal-attack-hit-chain-candidate",
    "bindingStatus": "normal-attack-hit-chain-candidates-unconfirmed",
    "expectedHitCount": 5,
    "expectedHitCountSource": "azpr-skill-description-normal-attack-hit-count",
    "descriptionSectionTitle": "普通攻击",
    "candidateHitGroupCount": 5,
    "coverageStatus": "matches-description-hit-count",
    "chainSkillIds": [10900102, 10900103, 10900104, 10900105],
    "animationStateNames": [
      "Skill0_1",
      "Skill0_2",
      "Skill0_3",
      "Skill0_4",
      "Skill0_5"
    ],
    "hpTimelineCandidateCount": 32,
    "hitGroups": [
      {
        "hitIndex": 1,
        "label": "普通攻击 1段",
        "candidateSource": "source-skill-control-hp-state-window",
        "skillId": 10900101,
        "discoveryDepth": 0,
        "animationStateNames": ["Skill0_1"],
        "hpTimelineCandidateCount": 2,
        "hpFrameStartFrames": [12, 13],
        "subSkillIds": [10900101],
        "hitEffects": ["11_109001_116"],
        "bindingStatus": "normal-attack-hit-candidate-unconfirmed",
        "applied": false
      },
      {
        "hitIndex": 2,
        "candidateSource": "event-bridge-child-skill-control-hp-timeline",
        "skillId": 10900102,
        "discoveryDepth": 1,
        "animationStateNames": ["Skill0_2"],
        "hpTimelineCandidateCount": 4,
        "hpFrameStartFrames": [6, 10, 14, 26],
        "bindingStatus": "normal-attack-hit-candidate-unconfirmed",
        "applied": false
      }
    ],
    "applied": false
  }
}
```

当前末音 `10900101` 五段候选的 HP timeline 数量为 `2 / 4 / 9 / 7 / 10`，总计 32。

### 52.3 projection / Workbench

- `compactEventBridgeTargetSkillControlEvidence()` 保留 `normalAttackHitChainCandidate` 压缩摘要。
- Workbench 普攻链摘要新增：

```text
命中候选 5/5段
```

### 52.4 当前边界

- 所有 `normalAttackHitChainCandidate` 与 `hitGroups[]` 仍为 `applied: false`。
- 第 1 段来自主 skill_control 的 HP state window，已带 `subSkillId` 和 hitEffect；第 2-5 段目前来自目标 skill_control HP timeline，尚未解析到 `behaviorList`、`elementBaseDatas` 或 `TDamageElementParams`。
- 下一阶段应把第 2-5 段也解析到外部 element 对象和 HP/削韧/充能三值字段。

## 53. 阶段 5-8Z：normalAttackHitChainCandidate 每 hit 三值字段候选

阶段 5-8Z 把普通攻击 5 段 hitGroup 继续向下解析到行为链、外部 element 引用和 `TDamageElementParams` 字段映射。该字段仍是 evidence，不是最终公式输入。

### 53.1 targetSkillControls[] 扩展

`eventBridgeTargetSkillControlEvidence.targetSkillControls[]` 新增：

- `skillResourceMapEvidence`：目标 skill_control 的 `skillResourceMaps[].elements` 归属证据。
- `behaviorReferenceSummary`：目标 skill_control 的 `behaviorList` 解引用摘要。
- `hpBehaviorChainCount` / `hpBehaviorChains`：目标 skill_control 的 HP 行为链样本。

### 53.2 hitGroups[] 扩展

`normalAttackHitChainCandidate.hitGroups[]` 新增：

- `behaviorChainCandidateCount`
- `resolvedBehaviorCount`
- `externalElementBaseRefCount`
- `resourceMapMatchedElementBaseRefCount`
- `resourceMapUnmatchedElementBaseRefCount`
- `elementBaseDataRefs[]`
- `damageElementFieldMappingStatus`
- `damageElementFieldMappingCount`
- `damageElementElementConfigIds[]`
- `damageElementPathIds[]`
- `damageElementFieldMappings[]`

### 53.3 候选级汇总

`normalAttackHitChainCandidate` 新增：

```javascript
{
  "damageElementFieldMappingStatus": "all-hit-groups-have-damage-element-field-mappings",
  "damageElementMappedHitGroupCount": 5,
  "damageElementFieldMappingCount": 12,
  "damageElementElementConfigIds": [
    109001018,
    109001021,
    109001081,
    109001117,
    109001134,
    109001135,
    109001137,
    109001280,
    109001285,
    109001306,
    109001313,
    109001328
  ],
  "applied": false
}
```

### 53.4 projection / Workbench

- `compactNormalAttackHitChainCandidate()` 保留候选级和 hitGroup 级三值字段摘要。
- Workbench 普攻链摘要新增：

```text
三值候选 5/5段
```

### 53.5 当前边界

- `damageElementFieldMappings[].applied` 必须保持 `false`。
- 这些字段只说明每段 hit 可以追到哪些 HP、削韧、自身能量候选字段；不能直接推导最终伤害、削韧或充能数值。
- 下一阶段应把这些候选接入 per-hit 三曲线预览，并继续显式记录未确认的公式组合顺序和执行条件。

## 54. 阶段 5-8AA：actionResultTimeline per-hit 三值候选预览

阶段 5-8AA 在仿真投影层新增每动作逐 hit 候选预览。该结构服务于后续曲线绘制和公式诊断，不改变当前实际投影值。

### 54.1 actionResultTimeline[].hitCandidateSummary

字段示例：

```javascript
{
  "hitCandidateSummary": {
    "status": "all-hit-candidates-have-damage-element-fields",
    "hitCandidateCount": 5,
    "mappedHitCandidateCount": 5,
    "damageElementFieldMappingCount": 12,
    "frameRate": 60,
    "primaryFrames": [12, 6, 12, 7, 4],
    "candidateElementConfigIds": [
      109001018,
      109001021,
      109001081,
      109001117,
      109001134,
      109001135,
      109001137,
      109001280,
      109001285,
      109001306,
      109001313,
      109001328
    ],
    "applied": false
  }
}
```

非普攻动作或缺少 hitChain 证据的动作返回：

```javascript
{
  "status": "no-per-hit-candidates",
  "hitCandidateCount": 0,
  "damageElementFieldMappingCount": 0,
  "mappedHitCandidateCount": 0,
  "applied": false
}
```

### 54.2 actionResultTimeline[].hitCandidates[]

单条 hit 候选字段：

- `sourceKind = azpr-normal-attack-per-hit-damage-element-candidate`
- `actionId` / `actionName` / `actionVariantIndex` / `actionVariantLabel`
- `skillId` / `hitSkillId` / `hitIndex`
- `frameRate` / `frameStartFrames` / `primaryFrame` / `timeMsCandidates` / `candidateTimeMs`
- `hpTimelineCandidateCount`
- `behaviorChainCandidateCount`
- `damageElementFieldMappingCount`
- `actionLevelElementMatchCount`
- `damageElementElementConfigIds`
- `hpDamage`
- `toughnessDamage`
- `selfEnergyChange`
- `candidates[]`
- `unresolved[]`
- `applied = false`

### 54.3 当前边界

- `hitCandidates[]` 可以作为曲线候选输入，但不是最终三值曲线。
- 当前 `candidateTimeMs` 仅使用动作开始时间加 hitGroup 相对帧点，尚未解析子 skill_control 串联时长、取消窗口或输入节奏。
- 第 2-5 段的 `actionLevelElementMatchCount` 目前可能为 0，因为它们的 damage element 不一定在源动作的 `skillsub_ele_value` 等级行中直接出现。

## 55. 阶段 5-8AB：candidateValueSeries 候选三曲线

阶段 5-8AB 在仿真投影顶层新增 `candidateValueSeries`。该结构把 `actionResultTimeline[].hitCandidates[]` 聚合成可绘制的 HP、削韧、自身能量候选曲线，服务于后续 Endaxis 式多曲线展示；当前仍不参与最终计算。

### 55.1 顶层结构

字段示例：

```javascript
{
  "candidateValueSeries": {
    "schemaVersion": 1,
    "sourceKind": "azpr-action-result-candidate-value-series",
    "status": "candidate-value-series-found-unapplied",
    "frameRate": 60,
    "summary": {
      "seriesCount": 3,
      "pointCount": 15,
      "hitCandidateCount": 5,
      "actionCount": 1,
      "applied": false
    },
    "series": [],
    "applied": false
  }
}
```

`summary.candidateValueSeriesSummary` 同步引用该摘要，便于统计面板读取。

### 55.2 series[]

当前固定输出三类候选曲线：

- `hpDamageFormulaParamCandidate`：HP 参数候选，`valueKind = TDamageElementParams.formulaParamValues`，`unit = raw-param`。
- `toughnessDamageCandidate`：削韧候选，`valueKind = TDamageElementParams.weakBreakDamageRate`，`unit = raw-field`。
- `selfEnergyCandidate`：自身能量候选，`valueKind = TDamageElementParams.recoverSP`，`unit = raw-field`。

单条曲线字段：

- `key` / `label` / `valueKind` / `unit`
- `status`
- `pointCount`
- `valueMin` / `valueMax` / `valueRange`
- `points[]`
- `applied = false`

### 55.3 points[]

单点字段：

- `actionId` / `actionName` / `actionVariantLabel`
- `skillId` / `hitSkillId` / `hitIndex`
- `sequenceIndex`
- `frameRate` / `primaryFrame` / `timeMs`
- `value` / `valueMin` / `valueMax` / `valueSamples`
- `candidateCount`
- `elementConfigIds`
- `sourceStatus`
- `applied = false`

当前末音 `10900101` 默认普攻样本：

- HP：`2500 / 4800 / 3000 / 5400 / 13000`。
- 削韧：`7000 / 7000 / 7000 / 7000 / 7000`。
- 能量：`2700 / 2599 / 2399 / 3000 / 2599`。

### 55.4 Workbench

Workbench 分析面板新增候选曲线列表：

```text
候选曲线 15
HP参数候选 5点 · 2,500-13,000 · raw-param
削韧候选 5点 · 7,000 · raw-field
能量候选 5点 · 2,399-3,000 · raw-field
```

### 55.5 当前边界

- `candidateValueSeries.applied` 必须保持 `false`。
- HP 曲线当前取每个 hit 候选参数的最大非零、非 `10000` 值作为预览点，不代表最终 HP 伤害公式。
- 削韧和能量曲线当前直接暴露字段候选值，尚未确认缩放、命中次数、间隔、目标归属或角色资源归属规则。
- 下一阶段应把这些点转换为时间轴绝对帧点或图表 marker，并继续追最终公式执行链。

## 56. 阶段 5-8AC：candidateValueSeries.chart 时间轴图表层

阶段 5-8AC 在 `candidateValueSeries` 内新增 `chart`，把候选曲线转换成 Workbench 可直接绘制的 60fps 图表点。该层仍属于未应用候选可视化。

### 56.1 candidateValueSeries.chart

字段示例：

```javascript
{
  "chart": {
    "schemaVersion": 1,
    "sourceKind": "azpr-candidate-value-series-chart",
    "status": "candidate-chart-found-unapplied",
    "durationMs": 30000,
    "frameRate": 60,
    "frameMs": 16.666667,
    "frameCount": 1800,
    "summary": {
      "seriesCount": 3,
      "pointCount": 15,
      "displayFrameAdjustmentCount": 12,
      "timeOrderStatus": "source-times-non-monotonic-display-adjusted",
      "applied": false
    },
    "series": [],
    "applied": false
  }
}
```

`candidateValueSeries.summary` 同步新增：

- `chartPointCount`
- `displayFrameAdjustmentCount`
- `timeOrderStatus`

### 56.2 chart.series[]

单条图表曲线字段：

- `key` / `label` / `valueKind` / `unit`
- `status`
- `pointCount`
- `valueMin` / `valueMax` / `valueRange`
- `frameMin` / `frameMax`
- `displayFrameAdjustmentCount`
- `timeOrderStatus`
- `polylinePoints`
- `points[]`
- `applied = false`

### 56.3 chart.points[]

单点字段：

- `actionId` / `actionName` / `actionVariantLabel`
- `skillId` / `hitSkillId` / `hitIndex` / `sequenceIndex`
- `sourceFrameIndex` / `sourceTimeMs`
- `displayFrameIndex` / `displayFrameLabel` / `displayTimeMs`
- `timeAdjustmentStatus`
- `xPercent` / `yPercent`
- `value` / `valueMin` / `valueMax` / `valueSamples`
- `candidateCount`
- `elementConfigIds`
- `sourceStatus`
- `applied = false`

### 56.4 当前样本

末音 `10900101` 默认普攻 HP 曲线：

- 源帧：`12 / 6 / 12 / 7 / 4f`。
- 显示帧：`0s12f / 0s13f / 0s14f / 0s15f / 0s16f`。
- 第 2-5 点 `timeAdjustmentStatus = sequence-display-frame-adjusted`。

Workbench 显示：

```text
候选时间曲线 15
60fps · 30s0f · 显示帧调整 12
```

### 56.5 当前边界

- `displayFrameIndex` 只是可视化帧，不应被当成已确认的运行时命中绝对帧。
- `timeOrderStatus = source-times-non-monotonic-display-adjusted` 表示存在子 `skill_control` 局部帧回退，必须继续追 EventBridge 和动画状态切换证据。
- 下一阶段应优先消除默认普攻样本中的 12 个显示帧调整，或把主时间轴 marker 明确标注为候选显示帧。

## 57. 阶段 5-8AD：normalAttackSequenceTimingEvidence 连段绝对帧候选

阶段 5-8AD 在仿真投影层新增普攻连段时序候选。该层使用上一段 `skill_control` 的 `EventBridgeBehaviorData` 指向下一段 skillId 的 `behaviorStartFrame` 累加连段起点，再叠加每段 HP timeline 本地命中帧，得到候选绝对帧。

### 57.1 actionResultTimeline[].hitCandidateSummary 扩展

新增字段：

- `absolutePrimaryFrames`
- `sequenceChainStartFrames`
- `sequenceTimingStatus`
- `sequenceTimingSourceKind`
- `sequenceTimingTransitionCount`
- `sequenceTimingResolvedTransitionCount`
- `sequenceTimingAbsoluteFrameStatus`
- `sequenceTimingTransitions[]`

当前默认样本：

```javascript
{
  "absolutePrimaryFrames": [12, 22, 63, 123, 184],
  "sequenceChainStartFrames": [0, 16, 51, 116, 180],
  "sequenceTimingStatus": "normal-attack-sequence-absolute-frame-candidates-found",
  "sequenceTimingTransitionCount": 4,
  "sequenceTimingResolvedTransitionCount": 4,
  "sequenceTimingAbsoluteFrameStatus": "absolute-hit-frames-strictly-increasing"
}
```

`sequenceTimingTransitions[]` 示例：

```javascript
[
  {
    fromSkillId: 10900101,
    toSkillId: 10900102,
    bridgeStartFrame: 16,
    chainStartFrame: 16,
  },
  {
    fromSkillId: 10900102,
    toSkillId: 10900103,
    bridgeStartFrame: 35,
    chainStartFrame: 51,
  },
  {
    fromSkillId: 10900103,
    toSkillId: 10900104,
    bridgeStartFrame: 65,
    chainStartFrame: 116,
  },
  {
    fromSkillId: 10900104,
    toSkillId: 10900105,
    bridgeStartFrame: 64,
    chainStartFrame: 180,
  },
];
```

### 57.2 actionResultTimeline[].hitCandidates[] 扩展

每条 hit 候选新增：

- `localCandidateTimeMs`
- `absolutePrimaryFrame`
- `absoluteFrameStartFrames`
- `absoluteCandidateTimeMs`
- `chainStartFrame`
- `sequenceTimingStatus`
- `sequenceTimingSourceStatus`
- `sequenceTiming`

第 2 段示例：

```javascript
{
  "hitIndex": 2,
  "hitSkillId": 10900102,
  "primaryFrame": 6,
  "localCandidateTimeMs": 100,
  "chainStartFrame": 16,
  "absolutePrimaryFrame": 22,
  "absoluteCandidateTimeMs": 366.666667,
  "candidateTimeMs": 366.666667
}
```

### 57.3 candidateValueSeries.chart 行为变化

`candidateValueSeries.chart` 现在优先使用 `absoluteCandidateTimeMs` 作为图表源时间。

当前默认样本：

- `displayFrameAdjustmentCount = 0`。
- `timeOrderStatus = source-times-monotonic`。
- HP / 削韧 / 能量三条曲线的 `frameMin = 12`，`frameMax = 184`。
- 图表帧范围显示为 `0s12f-3s4f`。

### 57.4 当前边界

- 绝对帧是 EventBridge 与 HP timeline 的中置信候选，不是最终 timing profile。
- `candidateTimeMs` 已从本地帧时间升级为绝对候选时间；本地时间保留在 `localCandidateTimeMs`。
- 仍需继续验证输入条件、取消窗口、桥接 `type/bridge/frameIndex` 语义和运行时实际命中触发。

## 58. 阶段 5-8AE：TimelineGrid 候选三值 marker

阶段 5-8AE 不改变项目 JSON 或仿真数据结构，只把 `candidateValueSeries.chart` 投影到主时间轴 UI。

### 58.1 TimelineGridPreview 输入

`TimelineGridPreview` 新增：

```vue
<TimelineGridPreview
  :candidate-value-chart="simulationResult.candidateValueSeries.chart"
/>
```

输入来源仍是 `candidateValueSeries.chart.series[].points[]`。

### 58.2 UI marker 投影

每个 chart point 生成一个时间轴候选 marker：

- `seriesKey`
- `seriesLabel`
- `valueKind`
- `unit`
- `actionId`
- `hitIndex`
- `timeMs = displayTimeMs || sourceTimeMs`
- `frameLabel`
- `value`

轨道归属沿用 action 归属：若 `actionId` 能找到对应 action，则使用 `resolveTimelineActionLaneId(action)`；否则进入系统轨。

### 58.3 稳定测试标记

候选 marker 使用独立测试标记：

```html
data-testid="workbench-timeline-candidate-value-marker"
data-series-key="hpDamageFormulaParamCandidate" data-hit-index="1"
data-frame-label="0s12f"
```

真实伤害 marker 仍使用：

```html
data-testid="workbench-timeline-damage-marker"
```

两者语义必须保持分离。

### 58.4 当前样本

默认末音普攻样本：

- 候选 marker 总数：15。
- 全部归属：`actor-109001`。
- HP 首点：`hitIndex = 1`，`frameLabel = 0s12f`。
- HP 末点：`hitIndex = 5`，`frameLabel = 3s4f`。

### 58.5 当前边界

- 时间轴当前是 marker 点，不是连续曲线轨。
- marker 值仍是未应用候选字段值。
- 下一阶段应补多曲线轨或悬浮提示，避免用户只能靠 marker 形状判断来源。

## 59. 阶段 5-8AF：TimelineGrid 候选多曲线轨与按帧提示

阶段 5-8AF 继续扩展主时间轴 UI 投影，不改变底层仿真 schema。输入仍来自 `candidateValueSeries.chart`。

### 59.1 curve track

每个含候选点的 lane 新增曲线轨：

```html
data-testid="workbench-timeline-candidate-value-curve-track"
```

当前默认样本只有 `actor-109001` 一条候选曲线轨。

### 59.2 curve line

每条候选曲线使用独立 polyline：

```html
data-testid="workbench-timeline-candidate-value-curve"
data-series-key="hpDamageFormulaParamCandidate" data-point-count="5"
```

当前默认样本：

- `hpDamageFormulaParamCandidate`
- `toughnessDamageCandidate`
- `selfEnergyCandidate`

### 59.3 marker 与 yPercent

候选 marker 不再按固定三行摆放，而是按 `candidateValueSeries.chart.points[].yPercent` 计算纵坐标，使 marker 与曲线线段对齐。

marker 继续保留：

```html
data-testid="workbench-timeline-candidate-value-marker"
data-series-key="hpDamageFormulaParamCandidate" data-hit-index="1"
data-frame-label="0s12f" data-marker-title="HP参数候选 0s12f hit1: 2,500
raw-param"
```

### 59.4 frame hotspot

同一 hit 帧的三条候选值合并为一个 hover hotspot：

```html
data-testid="workbench-timeline-candidate-value-frame-hotspot"
data-hit-index="1" data-frame-label="0s12f"
```

首帧提示：

```text
0s12f hit1: HP参数候选 2,500 raw-param / 削韧候选 7,000 raw-field / 能量候选 2,700 raw-field
```

### 59.5 当前边界

- hotspot 目前使用原生 `title` / `aria-label`，不是自定义浮层。
- 曲线显隐和来源详情暂未交互化。
- 后续多动作、多角色样本需要验证曲线密度和 hover 命中区域。

## 60. 阶段 5-8AG：TimelineGrid 候选曲线显隐与选中帧摘要

阶段 5-8AG 仍是 UI 投影层增强，不新增或迁移底层仿真 schema。输入继续来自 `candidateValueSeries.chart.series[].points[]`。

### 60.1 series visibility

时间轴标题区新增三枚曲线显隐开关：

```html
data-testid="workbench-candidate-value-toggle"
data-series-key="hpDamageFormulaParamCandidate"
```

开关只影响当前 `TimelineGridPreview` 内部可见性：

- curve line 渲染数量。
- candidate marker 渲染数量。
- frame hotspot 聚合值。
- selected frame summary 当前可见值。

不会改写 `candidateValueSeries.chart`，也不会改变 `applied = false` 的候选语义。

### 60.2 selected frame summary

选中按帧 hotspot 或候选 marker 后，时间轴下方显示：

```html
data-testid="workbench-candidate-value-frame-summary"
data-testid="workbench-candidate-value-frame-summary-values"
data-testid="workbench-candidate-value-frame-summary-source"
```

当前摘要读取并展示：

- `frameLabel`
- `hitIndex`
- 当前可见 series 的 `value` / `unit`
- `hitSkillId`
- `elementConfigIds`
- `sourceStatus`
- `timeAdjustmentStatus`

### 60.3 当前样本

默认末音普攻样本：

- 默认可见：3 条曲线、15 个 marker、5 个按帧 hotspot。
- 首帧值摘要：`HP 2,500 raw-param / 韧性 7,000 raw-field / 能量 2,700 raw-field`。
- 关闭 HP 后：2 条曲线、10 个 marker，首帧摘要不再显示 HP。

### 60.4 当前边界

- 这不是新的数据契约，只是把既有 chart point 字段投影到交互 UI。
- 选中帧来源摘要仍不是 per-element 全量详情；下一阶段应补 `valueSamples`、`candidateCount`、source/local/chain 帧等下钻信息。
- 多动作长轴的曲线密度控制仍未完成。

## 61. 阶段 5-8AH：TimelineGrid 候选来源详情与选中帧范围

阶段 5-8AH 继续使用既有 `candidateValueSeries.chart.series[].points[]`，没有新增底层仿真字段，也没有迁移 schema。

### 61.1 marker passthrough

`TimelineGridPreview` 的候选 marker 现在会透传 chart point 的更多来源字段：

- `valueMin`
- `valueMax`
- `valueSamples`
- `candidateCount`
- `sourceFrameIndex`
- `displayFrameIndex`
- `localFrameIndex`
- `chainStartFrame`
- `absoluteFrameIndex`
- `sourceTimeMs`
- `displayTimeMs`

这些字段只用于 UI 展示和测试断言，不改变 `candidateValueSeries.chart` 原始结构。

### 61.2 detail rows

选中帧摘要新增详情行：

```html
data-testid="workbench-candidate-value-frame-detail-row"
data-series-key="hpDamageFormulaParamCandidate" data-candidate-count="4"
data-source-frame-index="12"
```

当前每行展示：

- series label
- 当前值与单位
- `valueSamples` 和 `candidateCount`
- `sourceFrameIndex/displayFrameIndex/localFrameIndex/chainStartFrame/absoluteFrameIndex`
- `elementConfigIds`

### 61.3 display scope

候选曲线范围新增：

```html
data-testid="workbench-candidate-value-scope-option"
data-scope-key="selected-frame"
```

当前支持：

- `all`：显示当前可见 series 的全部候选点。
- `selected-frame`：仅显示已选中 hit 帧的候选点；未选中候选帧前禁用。

### 61.4 当前样本

默认末音普攻首帧：

- HP detail：`2,500 raw-param`
- HP samples：`1,000 / 1,800 / 1,900 / 2,500`
- HP candidateCount：`4`
- frame detail：`src12 / disp12 / local12 / chain0 / abs12`
- element：`109001081 / 109001306`

切换到 `selected-frame` 后：

- candidate marker：3
- candidate curve：3
- frame hotspot：1

### 61.5 当前边界

- 详情行仍是 chart point 级别，不是每个 `elementConfigId` 的原始字段拆解。
- `selected-frame` 是长轴密度控制的最小入口，尚未覆盖按 actor/action/series 组合过滤。

## 62. 阶段 5-8AI：candidateValueSeries per-element 详情与组合过滤

阶段 5-8AI 在 `candidateValueSeries.series[].points[]` 和 `candidateValueSeries.chart.series[].points[]` 上新增 `elementDetails[]`。该字段来自 `actionResultTimeline[].hitCandidates[].candidates[]`，用于 Workbench 选中帧详情，不参与最终公式计算。

### 62.1 elementDetails[]

每个候选曲线点新增：

```json
{
  "elementDetails": [
    {
      "elementConfigId": 109001306,
      "pathId": 123,
      "elementName": "TDamageElementParams",
      "hpDamage": {
        "rawFormulaParamValues": [1000, 1800, 2500],
        "formulaFunctionIds": [1, 2],
        "formulaFunctionMatchedIds": [1, 2]
      },
      "toughnessDamage": {
        "weakBreakDamageRate": 7000,
        "hitType": 1,
        "interruptPriority": 1,
        "useOneBreak": 0
      },
      "selfEnergyChange": {
        "recoverSP": 2700,
        "petRecoverSP": 10399,
        "recoverInterval": 9999,
        "ownerScope": "self"
      },
      "applied": false
    }
  ]
}
```

字段说明：

- `hpDamage.rawFormulaParamValues`：过滤掉 `10000` 常量槽后的 HP 参数候选。
- `toughnessDamage.weakBreakDamageRate`：削韧字段候选。
- `selfEnergyChange.recoverSP/petRecoverSP/recoverInterval`：自身能量相关字段候选。
- `applied` 必须保持 `false`，表示仍未应用为最终伤害、削韧或充能公式。

### 62.2 TimelineGrid filters

`TimelineGridPreview` 新增组合过滤入口：

```html
data-testid="workbench-candidate-value-actor-filter"
data-testid="workbench-candidate-value-action-filter"
```

当前可组合的过滤维度：

- 角色：按 actor lane 过滤。
- 动作：按 `actionId` 过滤。
- 曲线：沿用 HP / 韧性 / 能量 series 显隐。
- 范围：沿用 `all` / `selected-frame`。

### 62.3 当前样本

默认末音普攻首帧：

- `109001306`：HP `1,000 / 1,800 / 2,500`，韧性 `7,000`，能量 `2,700`，宠物能量 `10,399`，间隔 `9,999`。
- `109001081`：HP `1,000 / 1,900 / 2,500`，韧性 `7,000`，能量 `2,700`，宠物能量 `10,399`，间隔 `9,999`。

### 62.4 当前边界

- `elementDetails[]` 是候选字段明细，不代表执行顺序、同 hit 多候选组合方式或最终公式。
- 组合过滤已接入 UI，但当前默认 fixture 只有一个 actor 和一个 action；多动作验证需要后续样本。

## 63. 阶段 5-8AJ：per-element 公式函数 / 槽位详情

阶段 5-8AJ 扩展 `elementDetails[]`，把每 hit 的三值字段候选与动作级同 `elementConfigId` 的公式函数、`skillsub_ele_value` 等级槽位证据合并到同一详情对象中。该字段仍只服务 Workbench 候选详情展示，不进入最终公式计算。

### 63.1 elementDetails[].hpDamage

新增或继续透传：

```json
{
  "hpDamage": {
    "formulaFunctionRefs": [
      {
        "field": "function_1",
        "functionId": 1,
        "functionOutput": "G/10000",
        "variables": ["G"],
        "applied": false
      },
      {
        "field": "function_2",
        "functionId": 2,
        "functionOutput": "(self.ATK[0]*A)/10000",
        "variables": ["A"],
        "applied": false
      }
    ],
    "formulaFunctionEvidence": {
      "status": "formula-functions-matched",
      "applied": false
    }
  }
}
```

字段说明：

- `formulaFunctionRefs[]` 是每个 element 的轻量展示字段，来自 `TDamageElementParams.formulaParams.function_1/function_2 -> element_formula` 候选关系。
- `formulaFunctionEvidence` 保留更完整的证据摘要，供后续详情表或 tooltip 使用。
- `applied` 必须保持 `false`，不能据此直接计算最终 HP。

### 63.2 elementDetails[].skillLevelBridge

新增或继续透传：

```json
{
  "skillLevelBridge": {
    "status": "skillsub-element-level-bridge-found",
    "levelRows": 12,
    "parameterIds": [1, 7],
    "varyingParameterIds": [1],
    "formulaSlotAlignment": {
      "directSlotMatchParamIds": [7],
      "overrideCandidateParamIds": [1],
      "parameterSummaries": [
        {
          "id": 1,
          "variable": "A",
          "relationStatus": "level-scaling-override-candidate",
          "firstLevelValue": 1600,
          "lastLevelValue": 3360
        },
        {
          "id": 7,
          "variable": "G",
          "relationStatus": "constant-direct-slot-match",
          "formulaParamValue": 10000
        }
      ]
    }
  }
}
```

字段说明：

- `formulaSlotAlignment` 表示 `skillsub_ele_value.valueParam` 与 `TDamageElementParams.formulaParamValues` 的槽位候选关系。
- 默认末音普攻样本中，`A` 是等级覆盖候选 `1,600 -> 3,360`，`G` 是常量直连 `10,000`。
- 这仍不证明覆盖规则已经确认，只说明候选关系已能按 element 展示。

### 63.3 hit candidate merge

`createHitCandidatePreview()` 会按 `elementConfigId` 将：

- `normalAttackHitChainCandidate.hitGroups[].damageElementFieldMappings[]` 的每 hit 三值字段候选；
- `damageElementSource.candidates[]` 的动作级公式函数、槽位、等级桥接证据；

合并后再写入 `hitCandidates[].candidates[]`。这样 `candidateValueSeries.chart.points[].elementDetails[]` 可以同时展示 HP 参数、削韧、能量、公式函数和等级槽位。

### 63.4 多动作过滤 fixture

新增 `src/__tests__/features/TimelineGridPreview.test.js`，构造：

- 2 个 actor；
- 2 个 action；
- HP / 韧性 / 能量 3 条 candidate series；
- 每条 series 各 2 个点。

验证结果：

- 初始 marker 数为 6。
- 选择 `actor-b` 后为 3。
- 叠加 `action-a` 后为 0。
- 恢复全部 actor 且保留 `action-a` 后为 3。
- 再关闭 HP series 后为 2。

## 64. 阶段 5-8AK：候选帧 per-element 横向比较 UI 模型

阶段 5-8AK 不新增持久化 schema，也不改变 `candidateValueSeries.chart` 原始数据。`TimelineGridPreview` 在选中候选帧时，从当前 frame group 的可见 `values[].elementDetails[]` 派生 `selectedCandidateElementComparisonRows`，用于 UI 对比和原生 tooltip。

### 64.1 selectedCandidateElementComparisonRows

派生行按 `elementConfigId + pathId` 聚合：

```json
{
  "elementConfigId": 109001306,
  "pathId": "-4052262175632216603",
  "hpText": "1,000/1,800/2,500",
  "functionText": "f1:G/10000/f2:self.ATK[0]*A/10000",
  "slotText": "A覆盖1,600-3,360/G直连10,000",
  "toughnessText": "7,000",
  "energyText": "能量2,700/宠物10,399/间隔9,999",
  "statusText": "未应用 · function组合待验证 · 等级覆盖待验证:1 · 每hit倍率待分配"
}
```

字段说明：

- `hpText` 来自 `hpDamage.rawFormulaParamValues`。
- `functionText` 来自 `hpDamage.formulaFunctionRefs[]`。
- `slotText` 来自 `skillLevelBridge.formulaSlotAlignment.parameterSummaries[]`。
- `toughnessText` 来自 `toughnessDamage.weakBreakDamageRate`。
- `energyText` 来自 `selfEnergyChange.recoverSP/petRecoverSP/recoverInterval`。
- `statusText` 明确记录仍未应用公式、function 组合待验证、等级覆盖待验证和每 hit 倍率待分配。

### 64.2 DOM hooks

新增：

```html
data-testid="workbench-candidate-element-comparison"
data-testid="workbench-candidate-element-comparison-row"
data-element-config-id="109001306" data-status="未应用 · function组合待验证 ·
等级覆盖待验证:1 · 每hit倍率待分配"
```

每行 `title` 属性作为最小 tooltip，串联 element、HP、函数、槽位、削韧、能量和状态。

### 64.3 当前边界

- 这是前端派生比较模型，不是导出数据结构。
- 当前 tooltip 是原生 `title`，还不是完整交互详情面板。
- `statusText` 是诊断状态，不代表已经确认 `DamageElement` 的最终公式执行顺序。

## 65. 阶段 5-8AL：DamageElement 公式执行证据矩阵

阶段 5-8AL 在 `actionResultTimeline[].hpDamage.sourceEvidence` 下新增 `formulaExecutionEvidenceMatrix`。该字段由仿真投影层从动作级 `formulaCandidatePreview`、`sourceEvidence.candidates[]` 和逐 hit `hitCandidates[]` 派生，用于把公式执行顺序候选、等级槽位覆盖候选和每 hit 倍率缺口放到同一张 evidence-only 矩阵。

### 65.1 字段位置

```json
{
  "actionResultTimeline": [
    {
      "hpDamage": {
        "sourceEvidence": {
          "formulaExecutionEvidenceMatrix": {
            "status": "evidence-matrix-built-execution-unconfirmed",
            "applied": false
          }
        }
      }
    }
  ]
}
```

### 65.2 矩阵结构

```json
{
  "status": "evidence-matrix-built-execution-unconfirmed",
  "actionId": "action-0001",
  "actionName": "普通攻击",
  "skillId": 10900101,
  "actionVariantIndex": 0,
  "actionVariantLabel": "普攻",
  "hitCount": 5,
  "elementCount": 2,
  "rowCount": 2,
  "preferredStrategy": "function_2-current-level-value-param",
  "rows": [
    {
      "elementConfigId": 109001081,
      "hitIndexes": [1],
      "hitBindingStatus": "per-hit-candidate-bound",
      "preferredFunctionOrderCandidate": {
        "strategy": "function_2-current-level-value-param",
        "expression": "function_2",
        "inputSource": "skill_logic.currentLevel.valueParam",
        "roundedValue": 307,
        "comparisonStatus": "compared-to-raw-projection",
        "rawProjectionValue": 12461,
        "previewRoundedValue": 307,
        "differenceStatus": "large-difference",
        "applied": false
      },
      "slotOverrideCandidates": [
        {
          "id": 1,
          "variable": "A",
          "relationStatus": "level-scaling-override-candidate",
          "formulaParamValue": 1000,
          "firstLevelValue": 1600,
          "lastLevelValue": 3360,
          "applied": false
        }
      ],
      "directSlotMatches": [
        {
          "id": 7,
          "variable": "G",
          "relationStatus": "constant-direct-slot-match",
          "formulaParamValue": 10000,
          "firstLevelValue": 10000,
          "lastLevelValue": 10000,
          "applied": false
        }
      ],
      "perHitScaleGap": {
        "status": "requires-runtime-scale-or-hit-allocation",
        "requiredScaleToRaw": 40.58957654723127,
        "requiredPerHitScaleToRaw": 8.117915309446254,
        "hitCount": 5,
        "boundHitCount": 1,
        "differenceStatus": "large-difference",
        "applied": false
      },
      "unresolved": [
        "function-combination-order-unconfirmed",
        "level-override-application-point-unconfirmed",
        "per-hit-multiplier-allocation-unconfirmed"
      ],
      "applied": false
    }
  ],
  "diagnostics": {
    "functionCombinationOrderStatus": "unconfirmed",
    "levelOverrideApplicationStatus": "unconfirmed",
    "perHitMultiplierAllocationStatus": "unconfirmed",
    "rowsWithLargeDifference": 2,
    "rowsWithSlotOverrideCandidates": 2,
    "rowsWithHitBindings": 2
  },
  "applied": false
}
```

字段说明：

- `functionOrderCandidates[]` 是从 `formulaCandidatePreview.combinationPreviews[]` 按 element 分组后的组合候选，当前包括 f2、f1\*f2、f1+f2 等简单诊断组合。
- `preferredFunctionOrderCandidate` 优先选择 `function_2-current-level-value-param`；若不存在，则选择首个可与 raw 投影比较的组合。
- `slotOverrideCandidates[]` 记录等级值可能覆盖的变量槽，当前默认样本为 A 槽。
- `directSlotMatches[]` 记录常量直连槽，当前默认样本为 G 槽。
- `perHitScaleGap` 记录候选值与 raw HP 投影之间需要的缩放；该字段用于诊断运行时缺口，不参与计算。
- `hitIndexes[]` 来自逐 hit 候选中包含该 element 的 hit 编号。默认样本中两个动作级 element 均只绑定到 hit1，后续 hit 的 element 仍需要继续追等级值或运行时映射。

### 65.3 Workbench 摘要

`AnalysisPanel` 在三值来源中新增一行摘要：

```text
执行矩阵 2 element · function未确认 · A覆盖候选 2 · 缩放 ×40.6 / 每 hit ×8.1 · 差异 2/2
```

该摘要只用于提示当前证据矩阵和主要缺口，不替代后续完整详情面板。

### 65.4 当前边界

- `formulaExecutionEvidenceMatrix.applied` 必须保持 `false`，直到 `DamageElement` runtime 执行顺序确认。
- 该矩阵只接在 HP 伤害的 sourceEvidence 下；削韧和充能仍分别由各自 sourceEvidence 追踪候选字段。
- 下一阶段需要扩展到更多动作/技能样本，验证 `hitIndexes`、A 槽覆盖点和缩放缺口是否跨动作稳定。

## 66. 阶段 5-8AM：跨动作公式执行矩阵摘要

阶段 5-8AM 在 `simulation.summary` 下新增 `formulaExecutionMatrixSummary`，用于把多个动作的 `formulaExecutionEvidenceMatrix` 聚合为跨动作/跨 element 的诊断摘要。该字段仍然是 evidence-only，不参与 HP、削韧或充能计算。

### 66.1 字段位置

```json
{
  "summary": {
    "formulaExecutionMatrixSummary": {
      "status": "formula-execution-matrices-found",
      "applied": false
    }
  }
}
```

### 66.2 顶层摘要

四动作样本当前输出：

```json
{
  "status": "formula-execution-matrices-found",
  "actionCount": 4,
  "matrixActionCount": 4,
  "actionVariantCount": 4,
  "actionVariantLabels": ["普攻", "重击", "闪击", "跃击"],
  "rowCount": 8,
  "elementCount": 2,
  "preferredStrategy": "function_2-current-level-value-param",
  "requiredScaleMin": 2.501628664495114,
  "requiredScaleMax": 40.58957654723127,
  "requiredPerHitScaleMin": 2.501628664495114,
  "requiredPerHitScaleMax": 11.882736156351792,
  "scaleSpreadStatus": "varies-by-action-variant",
  "perHitScaleSpreadStatus": "varies-by-action-variant",
  "hitBindingCoverageStatus": "some-rows-missing-hit-bindings",
  "slotOverrideCoverageStatus": "all-rows-have-slot-override-candidates",
  "rowsWithLargeDifference": 8,
  "rowsWithSlotOverrideCandidates": 8,
  "rowsWithDirectSlotMatches": 8,
  "rowsWithHitBindings": 2,
  "applied": false
}
```

字段说明：

- `matrixActionCount`：有 `formulaExecutionEvidenceMatrix` 的动作数量。
- `rowCount`：所有矩阵行总数。
- `elementCount`：跨动作唯一 `elementConfigId` 数量。
- `requiredScaleMin/Max`：首选 function 组合候选对齐 raw HP 所需的缩放范围。
- `requiredPerHitScaleMin/Max`：按当前 hitCount 归一后的缩放范围。
- `hitBindingCoverageStatus`：矩阵行是否有逐 hit 绑定。
- `slotOverrideCoverageStatus`：矩阵行是否有 A 槽等级覆盖候选。

### 66.3 actionSummaries

`actionSummaries[]` 按动作聚合：

```json
{
  "actionId": "action-segment-1",
  "actionVariantLabel": "重击",
  "rawMultiplier": "190%",
  "rowCount": 2,
  "elementConfigIds": [109001081, 109001306],
  "requiredScaleMin": 11.882736156351792,
  "requiredScaleMax": 11.882736156351792,
  "rowsWithHitBindings": 0,
  "hitBindingCoverageStatus": "no-rows-have-hit-bindings",
  "slotOverrideCandidateCount": 2,
  "directSlotMatchCount": 2,
  "applied": false
}
```

当前含义：

- 【普通攻击】两行都有 hit 绑定。
- 【重击】【闪击】【跃击】都有动作级矩阵，但 `rowsWithHitBindings = 0`，说明还缺 hit 级 DamageElement 绑定证据。

### 66.4 elementSummaries

`elementSummaries[]` 按 element 聚合：

```json
{
  "elementConfigId": 109001081,
  "actionCount": 4,
  "actionVariantLabels": ["普攻", "重击", "闪击", "跃击"],
  "hitIndexes": [1],
  "rowCount": 4,
  "requiredScaleMin": 2.501628664495114,
  "requiredScaleMax": 40.58957654723127,
  "rowsWithHitBindings": 1,
  "hitBindingCoverageStatus": "some-rows-missing-hit-bindings",
  "slotOverrideCandidateVariables": ["A"],
  "directSlotMatchVariables": ["G"],
  "applied": false
}
```

该摘要用于判断同一 element 的缩放缺口是否跨动作稳定，以及某个 element 是否只在部分动作中能绑定 hit。

### 66.5 Workbench 摘要

`AnalysisPanel` 在三值来源顶部新增：

```text
执行矩阵摘要 4 动作 · 8 行 · 2 element · 缩放 ×2.5-×40.6 / 每 hit ×2.5-×11.9，随动作变化 · hit绑定 2/8
```

默认单动作样本显示：

```text
执行矩阵摘要 1 动作 · 2 行 · 2 element · 缩放 ×40.6 / 每 hit ×8.1 · hit绑定 2/2
```

### 66.6 当前边界

- `formulaExecutionMatrixSummary.applied` 必须保持 `false`。
- 该摘要不能证明 f2、f1\*f2 或 f1+f2 就是真实 `DamageElement` 执行顺序。
- 下一阶段应优先补非普攻动作的 hit 绑定来源，再判断缩放缺口是否来自 hit 分配、等级覆盖点、运行时常量或其他 `DamageElement` 逻辑。

## 67. 阶段 5-8AN：hit 绑定缺口与 skill_control 候选摘要

阶段 5-8AN 在 `summary.formulaExecutionMatrixSummary` 下新增 `hitBindingGapSummary`，并在 `actionSummaries[]` 下新增 `hitBindingGap`。该字段用于把缺 hit 级 `DamageElement` 绑定的动作形态，与已有 `formulaCandidatePatternSummary.skillControlBehaviorCorrelations[].actionVariantBindingCandidates[]` 对齐。

### 67.1 hitBindingGapSummary

四动作样本当前输出：

```json
{
  "status": "all-missing-hit-actions-have-skill-control-candidates",
  "actionCount": 4,
  "missingActionCount": 3,
  "missingRowCount": 6,
  "actionsWithBindingCandidates": 3,
  "actionVariantLabels": ["重击", "闪击", "跃击"],
  "candidateSourceNames": ["攻击碰撞"],
  "candidateStateNames": ["Skill0_6"],
  "candidateSubSkillIds": [109001011],
  "bindingStatuses": ["shared-action-family-candidate-unconfirmed"],
  "applied": false
}
```

字段说明：

- `missingActionCount`：存在矩阵行但缺 hit 绑定的动作数。
- `missingRowCount`：缺 hit 绑定的矩阵行数。
- `actionsWithBindingCandidates`：缺口动作中，已找到 skill_control 行为候选的动作数。
- `candidateSourceNames/stateNames/subSkillIds`：只聚合最高置信度候选，用于避免弱候选污染摘要。

### 67.2 actionSummaries[].hitBindingGap

重击样例：

```json
{
  "actionId": "action-segment-1",
  "actionVariantLabel": "重击",
  "status": "skill-control-binding-candidate-found-hit-elements-unresolved",
  "matrixRowCount": 2,
  "rowsWithHitBindings": 0,
  "missingRowCount": 2,
  "behaviorBindingStatus": "action-variant-binding-candidates-found",
  "behaviorBindingConfidence": "low",
  "behaviorBindingCandidateCount": 5,
  "sourceNames": ["攻击碰撞"],
  "sourceStartFrames": [13, 16, 19],
  "stateNames": ["Skill0_6"],
  "hitEffects": ["11_109001_133", "11_109001_005"],
  "subSkillIds": [109001011],
  "bindingStatuses": ["shared-action-family-candidate-unconfirmed"],
  "unresolved": [
    "hit-damage-element-binding-unresolved",
    "external-element-object-binding-unconfirmed"
  ],
  "applied": false
}
```

`behaviorBindingEvidence.candidates[]` 仍保留最多 5 条候选，其中包括较弱的普通攻击窗口；但摘要字段只使用最高置信度候选。

### 67.3 Workbench 摘要

当存在缺口时，`AnalysisPanel` 的跨动作矩阵摘要会追加：

```text
缺口候选 3/3
```

默认单动作普攻样本没有缺口，因此不显示该片段。

### 67.4 当前边界

- `hitBindingGapSummary` 证明“缺口动作有 skill_control 候选”，不证明该候选已绑定到最终 hit 或最终 `TDamageElementParams`。
- `shared-action-family-candidate-unconfirmed` 仍需继续追外部 element 对象、hitEffect、subSkill 与 IL2CPP runtime 执行顺序。
- 下一阶段应沿 `elementPathIds` / `elementRoundedPathIds` / `subSkillIds` 把非普攻动作候选推进到 hit 级三值字段映射。

## 68. 阶段 5-8AO：非普攻缺口外部 DamageElement 候选桥接

阶段 5-8AO 在 `actionSummaries[].hitBindingGap` 下新增 `externalElementBinding`，并在 `hitBindingGapSummary` 下新增 `externalElementBindingSummary`。该字段用于把缺 hit 绑定动作的 skill_control 行为候选，继续按 `skillId + elementPathIds[]` 桥接到外部 element 对象和 `TDamageElementParams` 字段映射。

### 68.1 actionSummaries[].hitBindingGap.externalElementBinding

重击样例：

```json
{
  "status": "damage-element-field-candidates-found-hit-binding-unconfirmed",
  "skillId": 10900101,
  "sourceCandidateCount": 3,
  "elementBaseRefCount": 9,
  "resolvedElementRefCount": 9,
  "uniqueExternalElementObjectCount": 3,
  "damageElementRefCount": 3,
  "damageElementCandidateCount": 1,
  "sourceNames": ["攻击碰撞"],
  "sourceStartFrames": [13, 16, 19],
  "stateNames": ["Skill0_6"],
  "hitEffects": ["11_109001_133", "11_109001_005"],
  "subSkillIds": [109001011],
  "scriptClassNames": [
    "TDamageElementParams",
    "TFreezeFrameElementParams",
    "TFxElementParams"
  ],
  "damageElementPathIds": ["-5633710717881758712"],
  "damageElementConfigIds": [109001251],
  "damageElementNames": ["ast_109001251"],
  "hpFormulaFunctionIds": [1, 2],
  "hpFormulaFunctionOutputs": ["G/10000", "(self.ATK[0]*A)/10000"],
  "weakBreakDamageRates": [7000],
  "recoverSPValues": [5899],
  "petRecoverSPValues": [22999],
  "skillLevelBridgeStatuses": ["skillsub-element-level-bridge-missing"],
  "applied": false
}
```

### 68.2 externalElementBinding.candidates[]

每个候选对应一个最高置信度 `behaviorBindingEvidence.candidates[]` 来源窗口。字段要点：

- `elementRefs[]`：候选窗口里的每个外部 element PathID。
- `elementRefs[].objectStatus`：是否在 `externalElementObjectEvidence.objects[]` 中解析到对象本体。
- `elementRefs[].scriptClassName`：外部对象脚本类型候选，例如 `TDamageElementParams`、`TFreezeFrameElementParams`、`TFxElementParams`。
- `elementRefs[].damageElementFieldMapping`：当 PathID 命中 `damageElementFieldMappingEvidence.fieldMappings[]` 时，嵌入 HP / 削韧 / 充能三值字段摘要。
- `damageElementFieldMapping.skillLevelBridge.status`：必须保留等级桥接状态；当前 `109001251` 为 `skillsub-element-level-bridge-missing`。

### 68.3 hitBindingGapSummary.externalElementBindingSummary

四动作样本当前输出：

```json
{
  "status": "all-candidate-gaps-have-damage-element-field-candidates",
  "gapCount": 3,
  "gapsWithExternalElementCandidates": 3,
  "gapsWithDamageElementCandidates": 3,
  "damageElementCandidateCount": 1,
  "damageElementConfigIds": [109001251],
  "damageElementPathIds": ["-5633710717881758712"],
  "sourceStartFrames": [13, 16, 19],
  "stateNames": ["Skill0_6"],
  "subSkillIds": [109001011],
  "hpFormulaFunctionIds": [1, 2],
  "weakBreakDamageRates": [7000],
  "recoverSPValues": [5899],
  "skillLevelBridgeStatuses": ["skillsub-element-level-bridge-missing"],
  "applied": false
}
```

### 68.4 Workbench 摘要

当存在缺口外部 DamageElement 候选时，`AnalysisPanel` 的跨动作矩阵摘要会追加：

```text
伤害元素候选 3/3
```

单个重击动作切换时会显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1
```

### 68.5 当前边界

- `externalElementBinding` 证明候选 PathID 能追到外部对象和 DamageElement 字段，不证明该 DamageElement 已绑定到最终 hit。
- `109001251` 与动作级矩阵当前使用的 `109001081 / 109001306` 不一致；下一阶段必须解释这条差异，不能直接把二者合并计算。
- `skillsub-element-level-bridge-missing` 表明 `109001251` 暂未找到当前等级 `valueParam` 覆盖点；最终公式仍保持 `applied: false`。

## 69. 阶段 5-8AP：action-level 与 skill_control element 来源差异摘要

阶段 5-8AP 在 HP source、hit 绑定缺口和跨动作摘要中补充 element 来源对齐信息。新增字段仍全部是 evidence-only，用于解释为什么当前动作级矩阵使用 `109001081 / 109001306`，而非普攻 skill_control 缺口候选落到 `109001251`。

### 69.1 hpDamage.sourceEvidence.actionLevelElementSource

`actionResultTimeline[].hpDamage.sourceEvidence` 新增：

```json
{
  "actionLevelElementSource": {
    "sourceKind": "skill_logic.currentLevel.elementValues",
    "sourcePath": "skill-logic-index.json.levels.elementValues",
    "skillsubEleValueTablePath": "C:/PC2/Codex/AzPr/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json",
    "skillId": 10900101,
    "level": 1,
    "levelIndex": 0,
    "subSkillId": 10900101,
    "skillLevelRowId": 1657,
    "elementConfigIds": [109001081, 109001306],
    "rowCount": 2,
    "rows": [
      {
        "rowId": 973,
        "elementConfigId": 109001081,
        "valueParam": "1#1600|7#10000"
      },
      {
        "rowId": 985,
        "elementConfigId": 109001306,
        "valueParam": "1#1600|7#10000"
      }
    ],
    "applied": false
  }
}
```

该字段只记录动作级 `skill_logic.currentLevel.elementValues` 的来源，不表示这些行已经绑定到每个 hit 或最终公式。

### 69.2 actionSummaries[].hitBindingGap.elementSourceAlignment

`summary.formulaExecutionMatrixSummary.actionSummaries[].hitBindingGap` 新增：

```json
{
  "elementSourceAlignment": {
    "status": "external-damage-elements-diverge-from-action-level-elements",
    "actionLevelSourceKind": "skill_logic.currentLevel.elementValues",
    "actionLevelSkillId": 10900101,
    "actionLevelSubSkillId": 10900101,
    "actionLevelElementConfigIds": [109001081, 109001306],
    "matrixElementConfigIds": [109001081, 109001306],
    "externalElementSourceKind": "skill_control.elementBaseDatas",
    "externalStateNames": ["Skill0_6"],
    "externalSubSkillIds": [109001011],
    "externalHitEffects": ["11_109001_133", "11_109001_005"],
    "externalDamageElementConfigIds": [109001251],
    "overlapElementConfigIds": [],
    "actionLevelOnlyElementConfigIds": [109001081, 109001306],
    "externalOnlyElementConfigIds": [109001251],
    "matrixMatchesActionLevel": true,
    "externalSkillLevelBridgeStatuses": [
      "skillsub-element-level-bridge-missing"
    ],
    "finding": "skill-control-subskill-damage-element-not-in-action-level-values",
    "unresolved": [
      "action-variant-element-selection-unconfirmed",
      "skill-control-subskill-to-skill-level-bridge-unconfirmed",
      "external-damage-element-level-bridge-missing",
      "runtime-parameter-inheritance-or-override-unconfirmed"
    ],
    "applied": false
  }
}
```

`status` 当前可见值：

- `external-damage-elements-diverge-from-action-level-elements`：外部 DamageElement 与动作级 element 均存在，但没有重叠。
- `external-damage-elements-overlap-action-level-elements`：两侧存在重叠。
- `external-damage-elements-match-action-level-elements`：外部 DamageElement 完全落在动作级 element 集合中。
- `action-level-or-external-element-source-missing`：缺少其中一侧来源。

### 69.3 hitBindingGapSummary.elementSourceAlignmentSummary

四动作样本当前输出：

```json
{
  "status": "all-candidate-gaps-have-action-level-external-element-divergence",
  "gapCount": 3,
  "alignedGapCount": 3,
  "divergentGapCount": 3,
  "overlappingGapCount": 0,
  "missingGapCount": 0,
  "actionLevelElementConfigIds": [109001081, 109001306],
  "matrixElementConfigIds": [109001081, 109001306],
  "externalDamageElementConfigIds": [109001251],
  "overlapElementConfigIds": [],
  "actionLevelOnlyElementConfigIds": [109001081, 109001306],
  "externalOnlyElementConfigIds": [109001251],
  "actionLevelSubSkillIds": [10900101],
  "externalSubSkillIds": [109001011],
  "externalStateNames": ["Skill0_6"],
  "externalHitEffects": ["11_109001_133", "11_109001_005"],
  "externalSkillLevelBridgeStatuses": ["skillsub-element-level-bridge-missing"],
  "findings": [
    "skill-control-subskill-damage-element-not-in-action-level-values"
  ],
  "unresolved": [
    "action-variant-element-selection-unconfirmed",
    "skill-control-subskill-to-skill-level-bridge-unconfirmed",
    "external-damage-element-level-bridge-missing",
    "runtime-parameter-inheritance-or-override-unconfirmed"
  ],
  "applied": false
}
```

### 69.4 Workbench 摘要

当存在来源分叉时，`AnalysisPanel` 的跨动作矩阵摘要会追加：

```text
来源差异 3/3
```

单个重击动作切换时会显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 来源差异 1/1
```

### 69.5 当前边界

- `elementSourceAlignment` 只解释两条证据链的来源差异，不决定最终 runtime 采用哪一组 element。
- 不能把 `109001251` 直接合并到 action-level 矩阵，也不能用 `109001081 / 109001306` 的 `valueParam` 直接覆盖 `109001251`。
- 下一阶段应追 `109001251` 的运行时参数来源：固定 `formulaParamValues`、继承 action-level `valueParam`、运行时覆盖或另一条等级配置链。

## 70. 阶段 5-8AQ：relatedElementLevelBridge 关联等级链候选

阶段 5-8AQ 在 `damageElementFieldMappingEvidence.fieldMappings[].skillLevelBridge` 下新增 `relatedElementLevelBridge`。该字段用于表达“当前 skill 直连等级桥接缺失，但同一个 `elementConfigId` 在全量 `skillsub_ele_value` 中存在关联 skill/subSkill 等级行”的证据。

### 70.1 skillLevelBridge.relatedElementLevelBridge

`109001251` 当前样例：

```json
{
  "status": "skillsub-element-level-bridge-missing",
  "elementConfigId": 109001251,
  "levelRows": 0,
  "relatedElementLevelBridge": {
    "status": "related-slot-skill-element-level-bridge-found",
    "source": "skillsub_ele_value.json.allRowsByElementId",
    "sourceSkillId": 10900101,
    "derivedSkillId": 10900125,
    "primarySkillId": 10900125,
    "primaryRelationStatus": "element-id-derived-skill-id",
    "candidateSkillIds": [10900125],
    "candidateCount": 1,
    "levelRows": 12,
    "parameterIds": [1, 7],
    "varyingParameterIds": [1],
    "firstLevel": {
      "level": 1,
      "skillLevelRowId": 1728,
      "subSkillId": 10900125,
      "rowId": 1261,
      "valueParam": "1#4500|7#10000"
    },
    "lastLevel": {
      "level": 12,
      "skillLevelRowId": null,
      "subSkillId": 10900125,
      "rowId": 1272,
      "valueParam": "1#9450|7#10000"
    },
    "inheritanceStatus": "related-skill-level-inheritance-unconfirmed",
    "applied": false
  }
}
```

### 70.2 relatedElementLevelBridge.candidates[]

每个 candidate 表示一个同 elementId 的 `skillsub_ele_value.skillId`：

```json
{
  "skillId": 10900125,
  "relationStatus": "element-id-derived-skill-id",
  "derivedFromElementId": true,
  "parentSkillId": 10900121,
  "skillType": 1,
  "skillDisplayType": 0,
  "skillModuleTag": 2,
  "characterSlotRefs": [
    {
      "characterId": 109001,
      "characterName": "末音",
      "group": "ground",
      "slot": 207
    }
  ],
  "skillLevelRowCount": 1,
  "skillLevelLevels": [1],
  "levelRows": 12,
  "parameterIds": [1, 7],
  "varyingParameterIds": [1],
  "applied": false
}
```

`skillLevelRowCount = 1` 但 `levelRows = 12` 是重要证据：当前只能确认 `skillsub_ele_value` 侧存在 12 级参数，不能确认这些参数如何跟随可升级技能等级。

### 70.3 formulaParamAlignment

`relatedElementLevelBridge.formulaParamAlignment` 复用既有槽位摘要：

- `A / 参数 1`：`4500 -> 9450`，12 级每级 +450，`relationStatus = level-scaling-override-candidate`。
- `G / 参数 7`：恒为 `10000`，与 `formulaParamValues[7]` 直连匹配。
- `conclusion = slot-override-candidate-unconfirmed`。

### 70.4 projection 与 Workbench 摘要

投影层会把该字段压缩到：

- `actionResultTimeline[].*.sourceEvidence.candidates[].skillLevelBridge.relatedElementLevelBridge`
- `hitBindingGap.externalElementBinding.candidates[].elementRefs[].damageElementFieldMapping.skillLevelBridge.relatedElementLevelBridge`
- `hitBindingGap.externalElementBinding.relatedSkillLevelBridgeStatuses`
- `hitBindingGapSummary.externalElementBindingSummary.relatedSkillLevelBridgeStatuses`

Workbench 摘要新增：

```text
关联等级链 3/3
```

单个重击动作切换时显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 来源差异 1/1
```

### 70.5 当前边界

- `relatedElementLevelBridge` 不是最终公式输入，只是参数来源候选。
- `skillLevelBridge.status` 仍保持直连缺失；只有 `relatedElementLevelBridge.status` 表示找到了关联链。
- 下一阶段需要验证 runtime 是否通过 `elementConfigId / 10`、`parentSkill`、角色 slot、`skillModuleTag` 或 `SkillElementInjector` 执行上下文选择 `10900125` 的等级参数。

## 71. 阶段 5-8AR：runtimeParameterSourceEvidence 运行时参数来源候选

阶段 5-8AR 在 `hitBindingGap.externalElementBinding` 下新增 `runtimeParameterSourceEvidence`。该字段用于把三条原本分散的证据合并到同一候选链：

- `skill_control` 行为候选：`Skill0_6 / subSkill 109001011 / hitEffects 11_109001_133, 11_109001_005`。
- 外部 DamageElement：`elementConfigId = 109001251`、`pathId = -5633710717881758712`、`TDamageElementParams`。
- 关联等级链：`derivedSkillId = 10900125`、末音 `ground slot 207`、12 行 `A/G` 参数。

### 71.1 hitBindingGap.externalElementBinding.runtimeParameterSourceEvidence

重击样例：

```json
{
  "status": "runtime-parameter-source-candidates-found-application-unconfirmed",
  "sourceKind": "azpr-runtime-parameter-source-candidate",
  "sourceSkillId": 10900101,
  "sourceStateNames": ["Skill0_6"],
  "sourceSubSkillIds": [109001011],
  "sourceHitEffects": ["11_109001_133", "11_109001_005"],
  "sourceStartFrames": [13, 16, 19],
  "damageElementConfigIds": [109001251],
  "damageElementPathIds": ["-5633710717881758712"],
  "relatedSkillIds": [10900125],
  "derivedSkillIds": [10900125],
  "characterSlotRefs": [
    {
      "characterId": 109001,
      "characterName": "末音",
      "group": "ground",
      "slot": 207
    }
  ],
  "candidateCount": 1,
  "relationFindings": [
    "skill-control-source-subskill-uses-external-damage-element",
    "skill-control-hit-effect-links-external-damage-element",
    "element-config-id-derived-related-skill-id",
    "related-bridge-primary-skill-matches-derived-skill-id",
    "related-skill-present-in-character-slot",
    "il2cpp-damage-element-parse-receives-skill-id",
    "il2cpp-skill-element-injector-executes-damage-element"
  ],
  "applied": false
}
```

### 71.2 runtimeMethodEvidence

`runtimeParameterSourceEvidence.runtimeMethodEvidence[]` 记录 IL2CPP 签名锚点：

- `DamageElement.Parse(TElementParams param, int skillId, CustomBattleVerifyInfo verifyInfo)`，说明 DamageElement 解析阶段具备 `skillId` 参数。
- `SkillElementInjector.ExecuteDamageElement(DamageElement element)`，说明 SkillElementInjector 确实执行 DamageElement。

当前 dump 只有签名，没有方法体；因此这些锚点只能证明运行时上下文可能携带 skillId / DamageElement，不能证明 `10900125` 的 A/G 参数已经被应用。

### 71.3 externalElementBindingSummary

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeParameterSourceStatuses`
- `runtimeParameterSourceCandidateCount`
- `runtimeParameterSourceSkillIds`
- `gapsWithRuntimeParameterSourceCandidates`

四动作样例当前为：

```json
{
  "runtimeParameterSourceStatuses": [
    "runtime-parameter-source-candidates-found-application-unconfirmed"
  ],
  "runtimeParameterSourceCandidateCount": 3,
  "runtimeParameterSourceSkillIds": [10900125],
  "gapsWithRuntimeParameterSourceCandidates": 3
}
```

### 71.4 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
参数来源候选 3/3
```

单个重击动作切换时显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 来源差异 1/1
```

### 71.5 当前边界

- `runtimeParameterSourceEvidence` 只是运行时参数来源候选，不是最终公式输入。
- `10900125` 的 `A = 4500-9450` 仍不能直接覆盖 `TDamageElementParams.formulaParamValues[1] = 1000`。
- HP、削韧、自身能量三条公式链仍保持 `applied: false`。
- 下一阶段应继续追 `DamageElement.Parse/Execute`、`FormulaUtility`、`RecoverSP` 和弱点击破相关执行点，确认参数覆盖顺序和三值应用点。

## 72. 阶段 5-8AS：runtimeApplicationTraceEvidence 三值运行时应用入口候选

阶段 5-8AS 在 `hitBindingGap.externalElementBinding` 下新增 `runtimeApplicationTraceEvidence`。该字段用于记录 HP、削韧、自身能量三条曲线在 IL2CPP dump 中能确认到的运行时入口和数据载体。

### 72.1 hitBindingGap.externalElementBinding.runtimeApplicationTraceEvidence

重击样例：

```json
{
  "status": "runtime-application-entrypoints-found-method-bodies-missing",
  "sourceKind": "azpr-runtime-application-trace-evidence",
  "damageElementConfigIds": [109001251],
  "damageElementPathIds": ["-5633710717881758712"],
  "trackedValueChainCount": 3,
  "methodBodyStatus": "il2cpp-dump-signatures-only",
  "parameterOverrideStatus": "related-skill-level-candidate-found-execution-override-order-unconfirmed",
  "applied": false
}
```

### 72.2 hpDamage

`runtimeApplicationTraceEvidence.hpDamage` 记录：

- 输入字段：`TDamageElementParams.formulaParams.function_1`、`function_2`、`formulaParamValues`。
- 当前函数 ID：`[1, 2]`。
- 入口方法：
  - `DamageElement.ExecuteEffect / Execute / BaseExecute / Parse`
  - `FormulaUtility.GetOutput / GetOutputDamage / Calculate / innerCalculate / GetFunctionParams / SkillDmgUp / WeaknessPointChange`
  - `FormulaUtility.OutputDamageData.outputDamage / realDamage / isCritical / isShield`

当前状态为 `formula-output-entrypoints-found-application-order-unconfirmed`。

### 72.3 toughnessDamage

`runtimeApplicationTraceEvidence.toughnessDamage` 记录：

- 输入字段：`TDamageElementParams.weakBreakDamageRate`、`TDamageElementParams.useOneBreak`。
- 当前样例值：`weakBreakDamageRates = [7000]`。
- 入口方法：
  - `FormulaUtility.GetOutputWeaknessDamage / WeaknessPointChange`
  - `WeakBreakSystem.OnTransmit / UpdateWeakState / WeakBreaking / WeakBreakEnding / WeakBreakEnd / WeaknessPointUpdate`

当前状态为 `weak-break-entrypoints-found-unit-scale-unconfirmed`。

### 72.4 selfEnergyChange

`runtimeApplicationTraceEvidence.selfEnergyChange` 记录：

- 输入字段：`TDamageElementParams.recoverSP`、`petRecoverSP`、`recoverInterval`。
- 当前样例值：`recoverSPValues = [5899]`、`petRecoverSPValues = [22999]`、`recoverIntervals = [9999]`。
- 入口方法/载体：
  - `DamageElement.RecoverSP`
  - `RecoverSPArgs.baseDelta / delta / interval / tagType / skillId / sharePercent / petSharePercent / petDelta / mainPetSharePercent`
  - `SPSystem.OnTransmit / RecoverSP / m_recoverTimerMap`

当前状态为 `recover-sp-entrypoints-found-owner-share-unconfirmed`。

### 72.5 externalElementBindingSummary

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeApplicationTraceStatuses`
- `runtimeApplicationTraceChainCount`
- `gapsWithRuntimeApplicationTraceEvidence`

四动作样例当前为：

```json
{
  "runtimeApplicationTraceStatuses": [
    "runtime-application-entrypoints-found-method-bodies-missing"
  ],
  "runtimeApplicationTraceChainCount": 9,
  "gapsWithRuntimeApplicationTraceEvidence": 3
}
```

### 72.6 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
应用入口候选 3/3
```

单个重击动作切换时显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 来源差异 1/1
```

### 72.7 当前边界

- `runtimeApplicationTraceEvidence` 只证明三条曲线存在运行时入口和数据载体，不证明最终公式已经确认。
- `methodBodyStatus = il2cpp-dump-signatures-only` 必须保留；当前没有方法体，不能确认覆盖顺序、单位和触发条件。
- `runtimeApplicationTraceEvidence.applied = false`，HP、削韧、自身能量最终公式仍不能应用。
- 下一阶段需要寻找方法体、native 符号/字符串交叉引用、反编译产物或运行时采样证据。

## 73. 阶段 5-8AT：nativeMethodSymbolEvidence 原生方法符号与方法体缺口证据

阶段 5-8AT 在 `runtimeApplicationTraceEvidence` 下新增方法体可用性和原生方法符号证据。该字段用于明确区分：

- 已找到：目标运行时入口的原生地址、签名、字段布局和字符串字面量。
- 未找到：可直接确认执行顺序的 C# 方法体、IDA/Ghidra 伪代码或运行时 hook 日志。

### 73.1 runtimeApplicationTraceEvidence 顶层新增字段

重击样例：

```json
{
  "methodBodyStatus": "native-addresses-and-signatures-found-method-bodies-not-extracted",
  "methodBodyAvailabilityStatus": "native-addresses-and-signatures-found-method-bodies-not-extracted",
  "runtimeNativeMethodSymbolCount": 27,
  "runtimeNativeMethodSymbolKeys": [
    "Lens.Gameplay.Modules.BigWorld.FormulaUtility$$GetOutputDamage@0x187F360",
    "Lens.Gameplay.Modules.BigWorld.WeakBreakSystem$$OnTransmit@0x14C05A0",
    "Lens.Gameplay.Modules.BigWorld.SPSystem$$RecoverSP@0x1483F40"
  ],
  "applied": false
}
```

### 73.2 runtimeApplicationTraceEvidence.nativeMethodSymbolEvidence

新增对象字段：

- `status`：当前为 `native-addresses-and-signatures-found-method-bodies-not-extracted`。
- `sourceKind`：`azpr-il2cpp-native-method-symbol-evidence`。
- `sourceFiles[]`：记录 `dump.cs`、`script.json`、`il2cpp.h`、`stringliteral.json` 和 `DummyDll/Assembly-CSharp.dll` 的可用状态。
- `availableEvidence[]`：记录当前已有签名、原生地址、字段布局和字符串证据。
- `missingEvidence[]`：记录仍缺 C# 方法体、IDA/Ghidra/C++ 伪代码和运行时 hook 调用顺序。
- `methodCount`：当前为 `27`，按 `qualifiedName@rva` 去重。
- `chainMethodCounts[]`：当前 HP `13`、削韧 `11`、充能 `4`。`FormulaUtility.WeaknessPointChange` 同时属于 HP 和削韧链，因此链路计数可大于去重总数。
- `targetMethods[]`：每个目标入口记录 `chains`、`className`、`method`、`qualifiedName`、`address`、`rva`、`signature`。
- `fieldLayoutEvidence[]`：记录 `RecoverSPArgs`、`FormulaUtility.OutputDamageData`、`DamageElement`、`SPSystem`、`WeakBreakSystem` 的关键字段布局。
- `stringLiteralEvidence[]`：记录 `SPSystem`、`GetOutputDamage`、`GetOutputWeaknessDamage`、`RecoverSP`、`WeakBreak`、`WeaknessPointChange`、`SkillDmgUp` 等字符串地址。
- `applied`：固定为 `false`。

### 73.3 三条曲线新增 nativeMethodSymbols

`runtimeApplicationTraceEvidence.hpDamage.nativeMethodSymbols[]` 当前覆盖：

- `AliveElementSystem.ExecuteDamageElement / OnExecuteDamageElement`
- `DamageElement.BaseExecute / ExecuteEffect / Execute / Parse`
- `FormulaUtility.Calculate / innerCalculate / GetFunctionParams / GetOutput / GetOutputDamage / SkillDmgUp / WeaknessPointChange`

`runtimeApplicationTraceEvidence.toughnessDamage.nativeMethodSymbols[]` 当前覆盖：

- `FormulaUtility.GetOutputWeaknessDamage / WeaknessPointChange`
- `WeakBreakSystem.OnSelfTakenDamage / OnTransmit / OnWeakPointChange / UpdateWeakState / WeakBreaking / WeakBreakEnding / WeakBreakEnd / WeaknessPointUpdate`

`runtimeApplicationTraceEvidence.selfEnergyChange.nativeMethodSymbols[]` 当前覆盖：

- `RecoverSPArgs..ctor`
- `DamageElement.RecoverSP`
- `SPSystem.OnTransmit / RecoverSP`

### 73.4 externalElementBindingSummary

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeMethodBodyStatuses`
- `runtimeNativeMethodSymbolStatuses`
- `runtimeNativeMethodSymbolCount`
- `gapsWithRuntimeNativeMethodSymbols`

四动作样例当前为：

```json
{
  "runtimeMethodBodyStatuses": [
    "native-addresses-and-signatures-found-method-bodies-not-extracted"
  ],
  "runtimeNativeMethodSymbolStatuses": [
    "native-addresses-and-signatures-found-method-bodies-not-extracted"
  ],
  "runtimeNativeMethodSymbolCount": 27,
  "gapsWithRuntimeNativeMethodSymbols": 3
}
```

### 73.5 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
原生入口 3/3
```

单个重击动作切换时显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 来源差异 1/1
```

### 73.6 当前边界

- `nativeMethodSymbolEvidence` 只证明目标入口可定位到原生地址，不证明方法体和执行顺序已经确认。
- `methodBodyStatus` 从阶段 5-8AS 的 `il2cpp-dump-signatures-only` 细化为 `native-addresses-and-signatures-found-method-bodies-not-extracted`。
- `runtimeApplicationTraceEvidence.applied = false`，HP、削韧、自身能量最终公式仍不能应用。
- 下一阶段需要围绕目标 RVA 生成方法体级证据或运行时采样证据。

## 74. 阶段 5-8AU：nativeDisassemblyEvidence 原生反汇编片段证据

阶段 5-8AU 在 `runtimeApplicationTraceEvidence` 下新增 `nativeDisassemblyEvidence`，并把方法体状态从“只有原生地址”推进到“已有目标反汇编片段但公式语义未确认”。

### 74.1 runtimeApplicationTraceEvidence 顶层字段变化

`runtimeApplicationTraceEvidence` 更新：

```json
{
  "status": "runtime-application-entrypoints-found-native-disassembly-snippets",
  "methodBodyStatus": "native-disassembly-snippets-extracted-formula-semantics-unconfirmed",
  "methodBodyAvailabilityStatus": "native-disassembly-snippets-extracted-formula-semantics-unconfirmed",
  "runtimeNativeDisassemblyFunctionCount": 7,
  "runtimeNativeDisassemblyFunctionKeys": [
    "FormulaUtility.GetOutputDamage@0x187F360",
    "DamageElement.Parse@0x138E5E0",
    "SPSystem.RecoverSP@0x1483F40"
  ],
  "nativeDisassemblyEvidence": {},
  "applied": false
}
```

`unresolved[]` 从 `native-method-body-decompilation-pending` 调整为：

- `native-disassembly-semantics-unconfirmed`
- `runtime-call-target-mapping-unconfirmed`
- `runtime-parameter-override-order-unconfirmed`
- `hp-toughness-energy-application-points-unconfirmed`

### 74.2 runtimeApplicationTraceEvidence.nativeDisassemblyEvidence

新增对象字段：

- `status`：当前为 `native-disassembly-snippets-extracted-formula-semantics-unconfirmed`。
- `sourceKind`：`azpr-il2cpp-native-disassembly-evidence`。
- `tool` / `toolPath`：当前使用 `dumpbin /disasm:nobytes /range`。
- `primaryBinary`：记录 TC `GameAssembly.dll` 路径、长度、metadata 长度、image base 和与 Extractor metadata 的匹配状态。
- `alternateBinaries[]`：记录 JP `GameAssembly.dll` 可用但非当前 TC dump 主来源。
- `managedDecompilerAudit`：记录 `DummyDll/Assembly-CSharp.dll` 只能反编译出 `[Address]` 与空方法 stub。
- `functionCount`：当前为 `7`。
- `targetFunctions[]`：每个目标函数记录 `chains`、`className`、`method`、`rva`、`va`、`disassemblyRange`、`observations[]`、`confirmed[]`、`unresolved[]`。
- `applied`：固定为 `false`。

当前 `targetFunctions[]` 覆盖：

- `FormulaUtility.GetOutputDamage`
- `FormulaUtility.GetOutputWeaknessDamage`
- `FormulaUtility.WeaknessPointChange`
- `DamageElement.Parse`
- `DamageElement.RecoverSP`
- `SPSystem.RecoverSP`
- `WeakBreakSystem.OnTransmit`

### 74.3 externalElementBinding 与 summary 新增字段

`hitBindingGap.externalElementBinding` 新增：

- `runtimeNativeDisassemblyStatuses`
- `runtimeNativeDisassemblyFunctionCount`
- `runtimeNativeDisassemblyFunctionKeys`

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeNativeDisassemblyStatuses`
- `runtimeNativeDisassemblyFunctionCount`
- `gapsWithRuntimeNativeDisassembly`

四动作样例当前为：

```json
{
  "runtimeNativeDisassemblyStatuses": [
    "native-disassembly-snippets-extracted-formula-semantics-unconfirmed"
  ],
  "runtimeNativeDisassemblyFunctionCount": 7,
  "gapsWithRuntimeNativeDisassembly": 3
}
```

### 74.4 已确认与仍未确认

已确认：

- `DamageElement.Parse` 会把 `TDamageElementParams+0x12C/0x130/0x134` 复制到 `DamageElement+0x240/0x244/0x248`，对应 `recoverSP/petRecoverSP/recoverInterval` 的运行时字段物化。
- `DamageElement.RecoverSP` 会用 `DamageElement+0x240` 的 `m_recoverSP` 做进入充能路径的门控。
- `SPSystem.RecoverSP` 中 `delta` 参与资源值累加路径。
- `WeakBreakSystem.OnTransmit` 存在 transmit type 分支，但具体削韧分支仍未命名。

仍未确认：

- `FormulaUtility` 下游间接调用目标、function 组合顺序和敌方属性应用顺序。
- `weakBreakDamageRate` 单位和对应 transmit type。
- `recoverSP/petRecoverSP/recoverInterval` 的共享比例、角色/宠物归属、冷却或间隔触发规则。
- `skillsub_ele_value.valueParam` 与 `TDamageElementParams.formulaParamValues` 的最终覆盖点。

### 74.5 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
反汇编片段 3/3
```

单个重击动作切换时显示：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 反汇编片段 1/1 · 来源差异 1/1
```

### 74.6 当前边界

- `nativeDisassemblyEvidence` 只证明已有目标原生片段和部分字段复制/门控事实，不等于完整公式反编译。
- `runtimeApplicationTraceEvidence.applied = false`，HP、削韧、自身能量最终公式仍不能应用。
- 下一阶段需要命名间接调用、字段偏移和 transmit type，再把充能链路推进到可测试公式探针。

## 75. 阶段 5-8AV：selfEnergyRuntimeFormulaProbe 充能运行时公式探针

阶段 5-8AV 新增充能公式探针，用于把 `recoverSP/petRecoverSP/recoverInterval` 的运行时字段复制、门控和资源更新路径结构化记录。该探针仍为证据层，不能参与最终能量计算。

### 75.1 action-level sourceEvidence

`selfEnergyChange.sourceEvidence` 新增：

```json
{
  "selfEnergyRuntimeFormulaProbe": {
    "status": "recover-sp-runtime-probe-built-unapplied",
    "sourceKind": "azpr-self-energy-runtime-formula-probe",
    "sourceStatus": "action-level-damage-element-candidates",
    "candidateCount": 2,
    "gateOpenCount": 2,
    "gateCondition": "DamageElement.m_recoverSP > 0",
    "recoverSPValues": [2700],
    "petRecoverSPValues": [10399],
    "recoverIntervals": [9999],
    "perTenThousandRecoverSPValues": [0.27],
    "perTenThousandPetRecoverSPValues": [1.0399],
    "perTenThousandRecoverIntervals": [0.9999],
    "applied": false
  }
}
```

`selfEnergyChange` 顶层同步新增快捷字段：

```json
{
  "runtimeFormulaProbe": {
    "status": "recover-sp-runtime-probe-built-unapplied",
    "applied": false
  }
}
```

### 75.2 hitCandidates[].selfEnergyChange

每 hit 候选摘要新增：

```json
{
  "selfEnergyChange": {
    "runtimeFormulaProbe": {
      "status": "recover-sp-runtime-probe-built-unapplied",
      "candidateCount": 2,
      "gateOpenCount": 2,
      "samples": [
        {
          "elementConfigId": 109001081,
          "recoverSP": 2700,
          "petRecoverSP": 10399,
          "recoverInterval": 9999,
          "gateOpen": true,
          "scaledCandidates": {
            "rawField": {
              "recoverSP": 2700,
              "petRecoverSP": 10399,
              "recoverInterval": 9999
            },
            "perTenThousand": {
              "recoverSP": 0.27,
              "petRecoverSP": 1.0399,
              "recoverInterval": 0.9999
            }
          },
          "applied": false
        }
      ],
      "applied": false
    }
  }
}
```

### 75.3 externalElementBinding

非普攻缺口 `hitBindingGap.externalElementBinding` 新增：

- `runtimeSelfEnergyFormulaProbe`
- `runtimeSelfEnergyFormulaProbeStatuses`
- `runtimeSelfEnergyFormulaProbeCandidateCount`
- `runtimeSelfEnergyFormulaProbeGateOpenCount`

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeSelfEnergyFormulaProbeStatuses`
- `runtimeSelfEnergyFormulaProbeCandidateCount`
- `runtimeSelfEnergyFormulaProbeGateOpenCount`
- `gapsWithRuntimeSelfEnergyFormulaProbe`

四动作样例当前为：

```json
{
  "runtimeSelfEnergyFormulaProbeStatuses": [
    "recover-sp-runtime-probe-built-unapplied"
  ],
  "runtimeSelfEnergyFormulaProbeCandidateCount": 3,
  "runtimeSelfEnergyFormulaProbeGateOpenCount": 3,
  "gapsWithRuntimeSelfEnergyFormulaProbe": 3
}
```

### 75.4 探针固定结构

`runtimeFieldMap[]` 固定记录：

- `recoverSP`: `TDamageElementParams+0x12C -> DamageElement+0x240`
- `petRecoverSP`: `TDamageElementParams+0x130 -> DamageElement+0x244`
- `recoverInterval`: `TDamageElementParams+0x134 -> DamageElement+0x248`

`runtimeChainSteps[]` 固定记录：

- `DamageElement.Parse@0x138E5E0`: 字段复制已确认。
- `DamageElement.RecoverSP@0x138EEE0`: `DamageElement.m_recoverSP > 0` 门控已确认。
- `SPSystem.RecoverSP@0x1483F40`: `delta` 进入资源更新路径已确认，单位仍未确认。

`unitHypotheses[]` 固定记录：

- `raw-field`: 原始字段值候选。
- `per-ten-thousand`: 万分比缩放候选。

### 75.5 当前边界

- `selfEnergyRuntimeFormulaProbe.applied = false`，最终自身能量值仍不能从候选字段直接计算。
- `baseDelta-vs-delta-role-unconfirmed`、`recover-tag-type-unconfirmed`、`pet-recover-sp-share-rule-unconfirmed`、`recover-interval-timebase-unconfirmed` 必须继续保留。
- 下一阶段应追 `RecoverSPArgs` 构造来源、`SPSystem.OnTransmit` 类型映射和 runtime hook 采样点。

## 76. 阶段 5-8AW：ownerShareIntervalProbe 归属/共享/间隔子探针

阶段 5-8AW 在 `selfEnergyRuntimeFormulaProbe` 下新增 `ownerShareIntervalProbe`，用于记录 `SPSystem.OnTransmit` 中 RecoverSPArgs type `0x12F` 的归属、共享和 interval 节流证据。该结构仍为证据层，不参与最终自身能量值计算。

### 76.1 selfEnergyRuntimeFormulaProbe

新增字段：

```json
{
  "recoverSpArgsFieldMap": [
    {
      "field": "baseDelta",
      "offset": "0x1C",
      "runtimeUse": "sp-system-recover-sp-argument"
    }
  ],
  "ownerShareIntervalProbe": {
    "status": "owner-share-interval-subprobe-built-unapplied",
    "sourceKind": "azpr-self-energy-owner-share-interval-subprobe",
    "sourceFunction": "SPSystem.OnTransmit@0x14837F0",
    "candidateCount": 2,
    "gateOpenCount": 2,
    "confirmedRuntimeRules": {},
    "candidateMappings": {},
    "samples": [],
    "applied": false
  }
}
```

### 76.2 recoverSpArgsFieldMap

固定记录 `RecoverSPArgs` 字段：

- `id@0x18`: interval timer map key。
- `baseDelta@0x1C`: `SPSystem.RecoverSP` 参数。
- `delta@0x20`: `SPSystem.RecoverSP` 参数与资源更新值。
- `interval@0x24`: 恢复节流间隔。
- `tagType@0x28`: `TSpElementParams.ERecoverTagType`。
- `skillId@0x2C`: 来源技能 ID 载体。
- `sharePercent@0x30`: 普通共享目标缩放。
- `petSharePercent@0x34`: pet 共享缩放。
- `petDelta@0x38`: pet 共享 delta 来源。
- `isAddition@0x3C`: 直接恢复路径选择。
- `additionId@0x40`: 恢复后 addition 记录。
- `mainPetSharePercent@0x44`: main pet 共享缩放。

### 76.3 confirmedRuntimeRules

`ownerShareIntervalProbe.confirmedRuntimeRules` 当前固定记录：

- `transmitType.value = 303`，`hex = "0x12F"`。
- `directRecoverCall.method = "SPSystem.RecoverSP@0x1483F40"`。
- 直接调用字段：`tagType@0x28`、`baseDelta@0x1C`、`delta@0x20`。
- interval 节流字段：`id@0x18`、`interval@0x24`、`SPSystem.m_recoverTimerMap@0x20`。
- 共享回传路径：`background-entity-share`、`pet-share`、`main-pet-share`，均重新发送 type `0x12F`。

### 76.4 externalElementBinding

非普攻缺口 `hitBindingGap.externalElementBinding` 新增：

- `runtimeSelfEnergyOwnerShareIntervalProbeStatuses`
- `runtimeSelfEnergyOwnerShareIntervalProbeCandidateCount`
- `runtimeSelfEnergyOwnerShareIntervalProbeGateOpenCount`

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeSelfEnergyOwnerShareIntervalProbeStatuses`
- `runtimeSelfEnergyOwnerShareIntervalProbeCandidateCount`
- `runtimeSelfEnergyOwnerShareIntervalProbeGateOpenCount`
- `gapsWithRuntimeSelfEnergyOwnerShareIntervalProbe`

四动作样例当前为：

```json
{
  "runtimeSelfEnergyOwnerShareIntervalProbeStatuses": [
    "owner-share-interval-subprobe-built-unapplied"
  ],
  "runtimeSelfEnergyOwnerShareIntervalProbeCandidateCount": 3,
  "runtimeSelfEnergyOwnerShareIntervalProbeGateOpenCount": 3,
  "gapsWithRuntimeSelfEnergyOwnerShareIntervalProbe": 3
}
```

### 76.5 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
归属探针 3/3
```

单动作切换到重击时可见：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 反汇编片段 1/1 · 充能探针 1/1 · 归属探针 1/1 · 来源差异 1/1
```

### 76.6 当前边界

- `ownerShareIntervalProbe.applied = false`。
- 已确认 `SPSystem.OnTransmit` 使用 `RecoverSPArgs` 字段的方式，但尚未确认 `DamageElement.RecoverSP` 如何构造这些 args。
- 下一阶段应追 `recoverSP -> baseDelta/delta`、`petRecoverSP -> petDelta`、`recoverInterval -> interval` 的 source-to-args 映射，并确认 `recoverTagType` 枚举与共享目标筛选。

## 77. 阶段 5-8AX：sourceToArgsProbe RecoverSPArgs 构造子探针

阶段 5-8AX 在 `selfEnergyRuntimeFormulaProbe` 下新增 `sourceToArgsProbe`，用于记录 `DamageElement.RecoverSP` 如何把 `DamageElement` 运行时字段写入 `RecoverSPArgs`。该结构仍为证据层，不参与最终自身能量值计算。

### 77.1 selfEnergyRuntimeFormulaProbe

新增字段：

```json
{
  "sourceToArgsProbe": {
    "status": "source-to-args-subprobe-built-unapplied",
    "sourceKind": "azpr-self-energy-source-to-args-subprobe",
    "sourceFunction": "DamageElement.RecoverSP@0x138EEE0",
    "argsResetFunction": "RecoverSPArgs.OnReset@0x1254070",
    "candidateCount": 2,
    "gateOpenCount": 2,
    "confirmedRuntimeRules": {},
    "candidateMappings": {},
    "samples": [],
    "applied": false
  }
}
```

### 77.2 confirmedRuntimeRules

`sourceToArgsProbe.confirmedRuntimeRules` 当前固定记录：

- `DamageElement.m_recoverSP@0x240 -> RecoverSPArgs.baseDelta@0x1C`：转 float 并除以 native 常量，当前作为 per-10000 候选。
- `DamageElement.m_recoverSP@0x240 -> RecoverSPArgs.delta@0x20`：由 `baseDelta * (nativeConstant + runtimeModifierA + runtimeModifierB)` 推导。
- `DamageElement.m_petRecoverSP@0x244 -> RecoverSPArgs.petDelta@0x38`：由 `petRecoverSP` 基础值走同一 modifier 路径推导。
- `DamageElement.m_recoverInterval@0x248 -> RecoverSPArgs.interval@0x24`：转 float 并除以 native 常量，divisor 仍未确认。
- `DamageElement.RecoverSP -> RecoverSPArgs.tagType@0x28 = 0`：当前路径对应 `AttackRecoverySp`。
- `RecoverSPArgs.OnReset@0x1254070`：清空 `id` 到 `mainPetSharePercent` 的 args 字段。

枚举证据：

```json
{
  "recoverTagType": [
    { "name": "AttackRecoverySp", "value": 0 },
    { "name": "AutoRecoverySp", "value": 1 },
    { "name": "Other", "value": 2 }
  ],
  "shareType": [
    { "name": "NoShare", "value": 0 },
    { "name": "ShareHalf", "value": 1 },
    { "name": "ShareAll", "value": 2 }
  ]
}
```

### 77.3 samples

样本结构：

```json
{
  "elementConfigId": 109001081,
  "pathId": "-5794772393213319773",
  "gateOpen": true,
  "argsConstructionCandidates": {
    "baseDelta": {
      "sourceField": 2700,
      "perTenThousandCandidate": 0.27,
      "status": "source-to-baseDelta-confirmed-unit-candidate"
    },
    "delta": {
      "sourceField": 2700,
      "baseDeltaCandidate": 0.27,
      "modifierStatus": "runtime-modifier-sources-unconfirmed"
    },
    "petDelta": {
      "sourceField": 10399,
      "basePetDeltaCandidate": 1.0399,
      "modifierStatus": "runtime-modifier-sources-unconfirmed"
    },
    "interval": {
      "sourceField": 9999,
      "divisorStatus": "native-divisor-unconfirmed"
    },
    "tagType": {
      "value": 0,
      "name": "AttackRecoverySp"
    }
  },
  "applied": false
}
```

### 77.4 externalElementBinding

非普攻缺口 `hitBindingGap.externalElementBinding` 新增：

- `runtimeSelfEnergySourceToArgsProbeStatuses`
- `runtimeSelfEnergySourceToArgsProbeCandidateCount`
- `runtimeSelfEnergySourceToArgsProbeGateOpenCount`

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeSelfEnergySourceToArgsProbeStatuses`
- `runtimeSelfEnergySourceToArgsProbeCandidateCount`
- `runtimeSelfEnergySourceToArgsProbeGateOpenCount`
- `gapsWithRuntimeSelfEnergySourceToArgsProbe`

四动作样例当前为：

```json
{
  "runtimeSelfEnergySourceToArgsProbeStatuses": [
    "source-to-args-subprobe-built-unapplied"
  ],
  "runtimeSelfEnergySourceToArgsProbeCandidateCount": 3,
  "runtimeSelfEnergySourceToArgsProbeGateOpenCount": 3,
  "gapsWithRuntimeSelfEnergySourceToArgsProbe": 3
}
```

### 77.5 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
构造探针 3/3
```

单动作切换到重击时可见：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 反汇编片段 1/1 · 充能探针 1/1 · 构造探针 1/1 · 归属探针 1/1 · 来源差异 1/1
```

### 77.6 当前边界

- `sourceToArgsProbe.applied = false`。
- 已确认 source-to-args 的主要字段写入路径，但 `delta` / `petDelta` 的 runtime modifier 来源仍未确认。
- `recoverInterval` native divisor、share config 来源对象、owner 选择和最终 SP 曲线仍未确认。

## 78. 阶段 5-8AY：runtimeModifierProbe 修正倍率与分享配置子探针

阶段 5-8AY 在 `selfEnergyRuntimeFormulaProbe` 下新增 `runtimeModifierProbe`，用于记录 `DamageElement.RecoverSP` 中 `delta/petDelta` 的修正倍率来源、interval divisor 地址和分享配置来源。该结构仍为证据层，不参与最终自身能量值计算。

### 78.1 selfEnergyRuntimeFormulaProbe

新增字段：

- `runtimeModifierProbe.status`：有候选时为 `runtime-modifier-subprobe-built-unapplied`。
- `runtimeModifierProbe.sourceKind`：固定为 `azpr-self-energy-runtime-modifier-subprobe`。
- `runtimeModifierProbe.sourceFunction`：固定为 `DamageElement.RecoverSP@0x138EEE0`。
- `runtimeModifierProbe.candidateCount` / `gateOpenCount`：沿用 `selfEnergyRuntimeFormulaProbe` 的候选数量和 `m_recoverSP > 0` 门控数量。
- `runtimeModifierProbe.confirmedRuntimeRules`：静态确认规则集合。
- `runtimeModifierProbe.modifierPropertyIds`：当前为 `[105, 228]`。
- `runtimeModifierProbe.samples[]`：每个 DamageElement 候选的修正公式预览。
- `runtimeModifierProbe.unresolved`：仍未确认的常量值、divisor 值、实时属性值和目标筛选。
- `runtimeModifierProbe.applied`：固定为 `false`。

### 78.2 confirmedRuntimeRules

`confirmedRuntimeRules` 当前包含：

- `deltaFormulaShape`：记录 `RecoverSPArgs.baseDelta@0x1C`、`delta@0x20`、`petDelta@0x38` 和公式形态 `scaledSource * (nativeConstant@0x189956B08 + SPGETUP + SPGETUP_ATK)`。
- `modifierSources[]`：
  - `SPGETUP`：`propertyId = 105 / 0x69`，来源枚举 `EBattlePropertyType.SPGETUP`。
  - `SPGETUP_ATK`：`propertyId = 228 / 0xE4`，来源枚举 `EBattlePropertyType.SPGETUP_ATK`。
  - 两者常规路径均使用 `AliveProperty.GetBattlePropertyCurrentValue@0x12A7EE0`，snapshot 路径使用 `SnapshotPropertyManager.GetBattlePropertyCurrentValue@0x181D240`，并经 `MyFloat.op_Implicit(float)@0x11B2AE0` 转 float。
- `intervalScale`：记录 `DamageElement.m_recoverInterval@0x248 -> RecoverSPArgs.interval@0x24`，divisor 地址为 `0x189956D8C`。
- `shareConfigSources[]`：
  - `RecoverSPArgs.sharePercent@0x30 <- BattleConfigData.shareEnergyPercent@0x108`
  - `RecoverSPArgs.petSharePercent@0x34 <- BattleConfigData.petShareEnergyPercent@0x10C`
  - `RecoverSPArgs.mainPetSharePercent@0x44 <- constant-1.0`

### 78.3 samples

样例结构：

```json
{
  "elementConfigId": 109001251,
  "pathId": "-5633710717881758712",
  "gateOpen": true,
  "deltaFormulaPreview": {
    "baseDeltaCandidate": 0.5899,
    "petBaseDeltaCandidate": 2.2999,
    "modifierPropertyIds": [105, 228],
    "formulaShape": "base * (nativeConstant@0x189956B08 + SPGETUP + SPGETUP_ATK)",
    "nativeConstantAddress": "0x189956B08",
    "status": "modifier-values-runtime-unapplied"
  },
  "intervalScaleCandidate": {
    "sourceField": 9999,
    "nativeDivisorAddress": "0x189956D8C",
    "status": "divisor-address-confirmed-value-unread"
  },
  "applied": false
}
```

### 78.4 externalElementBinding

非普攻缺口 `hitBindingGap.externalElementBinding` 新增：

- `runtimeSelfEnergyModifierProbeStatuses`
- `runtimeSelfEnergyModifierProbeCandidateCount`
- `runtimeSelfEnergyModifierProbeGateOpenCount`

`hitBindingGapSummary.externalElementBindingSummary` 新增：

- `runtimeSelfEnergyModifierProbeStatuses`
- `runtimeSelfEnergyModifierProbeCandidateCount`
- `runtimeSelfEnergyModifierProbeGateOpenCount`
- `gapsWithRuntimeSelfEnergyModifierProbe`

四动作样例当前为：

```json
{
  "runtimeSelfEnergyModifierProbeStatuses": [
    "runtime-modifier-subprobe-built-unapplied"
  ],
  "runtimeSelfEnergyModifierProbeCandidateCount": 3,
  "runtimeSelfEnergyModifierProbeGateOpenCount": 3,
  "gapsWithRuntimeSelfEnergyModifierProbe": 3
}
```

### 78.5 Workbench 摘要

Workbench 执行矩阵摘要新增：

```text
修正探针 3/3
```

单动作切换到重击时可见：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 反汇编片段 1/1 · 充能探针 1/1 · 构造探针 1/1 · 修正探针 1/1 · 归属探针 1/1 · 来源差异 1/1
```

### 78.6 当前边界

- `runtimeModifierProbe.applied = false`。
- 已确认两个 modifier 的属性来源与分享配置字段来源，但未读取 `nativeConstant@0x189956B08` 的实际值。
- `recoverInterval` divisor `0x189956D8C` 只确认地址，尚未确认实际值和时间单位。
- `SPGETUP/SPGETUP_ATK` 实时属性值、owner/share 目标筛选和最终 SP 曲线仍未确认。

## 79. 阶段 5-8AZ：nativeConstantReadEvidence 原生常量读取证据

阶段 5-8AZ 在充能证据层新增 `nativeConstantReadEvidence`，用于把 `DamageElement.RecoverSP` 中已定位的原生常量地址升级为可验证的 PE `.rdata` float32 读数。该结构仍为 evidence-only，不参与最终自身能量值计算。

### 79.1 nativeConstantReadEvidence

字段：

- `status`：当前为 `gameassembly-rdata-float32-values-read`。
- `sourceFile`：`C:/AP/AzurPromilia_TC/AzurPromilia_game/GameAssembly.dll`。
- `fileSize`：`222485544`。
- `imageBase`：`0x180000000`。
- `constants[]`：每个常量的 key、VA、RVA、section、fileOffset、float32、uint32Hex、usage 和 status。

当前读数：

```json
{
  "status": "gameassembly-rdata-float32-values-read",
  "sourceFile": "C:/AP/AzurPromilia_TC/AzurPromilia_game/GameAssembly.dll",
  "imageBase": "0x180000000",
  "constants": [
    {
      "key": "recover-sp-modifier-base",
      "va": "0x189956B08",
      "rva": "0x9956B08",
      "section": ".rdata",
      "fileOffset": "0x9954708",
      "float32": 1,
      "uint32Hex": "0x3F800000"
    },
    {
      "key": "recover-interval-divisor",
      "va": "0x189956D8C",
      "rva": "0x9956D8C",
      "section": ".rdata",
      "fileOffset": "0x995498C",
      "float32": 1000,
      "uint32Hex": "0x447A0000"
    },
    {
      "key": "recover-sp-per-ten-thousand-divisor",
      "va": "0x189956FB0",
      "rva": "0x9956FB0",
      "section": ".rdata",
      "fileOffset": "0x9954BB0",
      "float32": 10000,
      "uint32Hex": "0x461C4000"
    }
  ]
}
```

### 79.2 sourceToArgsProbe 更新

`SELF_ENERGY_SOURCE_TO_ARGS_RULES.nativeScaleFacts[]` 更新：

- `RecoverSPArgs.baseDelta@0x1C`：新增 `nativeDivisorAddress = 0x189956FB0`、`nativeDivisorValue = 10000`，状态升级为 `source-to-base-delta-divisor-confirmed`。
- `RecoverSPArgs.delta@0x20`：公式从 `nativeConstant + runtimeModifierA + runtimeModifierB` 细化为 `1 + SPGETUP + SPGETUP_ATK`。
- `RecoverSPArgs.petDelta@0x38`：新增 `nativeDivisorAddress = 0x189956FB0`、`nativeDivisorValue = 10000`、`nativeConstantValue = 1`。
- `RecoverSPArgs.interval@0x24`：新增 `nativeDivisorAddress = 0x189956D8C`、`nativeDivisorValue = 1000`，状态升级为 `source-to-interval-confirmed-divisor-confirmed`。

`sourceToArgsProbe.samples[].argsConstructionCandidates` 更新：

- `baseDelta.nativeDivisorValue = 10000`。
- `delta.modifierBaseConstantValue = 1`。
- `petDelta.nativeDivisorValue = 10000`。
- `interval.nativeDivisorValue = 1000`。
- `interval.intervalSecondsCandidate = recoverInterval / 1000`。

### 79.3 runtimeModifierProbe 更新

`runtimeModifierProbe.confirmedRuntimeRules.deltaFormulaShape` 更新：

```json
{
  "expression": "scaledSource * (1 + SPGETUP + SPGETUP_ATK)",
  "nativeConstantAddress": "0x189956B08",
  "nativeConstantValue": 1,
  "nativeConstantStatus": "value-confirmed-from-gameassembly-rdata"
}
```

`runtimeModifierProbe.samples[].deltaFormulaPreview` 更新：

- `formulaShape = base * (1 + SPGETUP + SPGETUP_ATK)`。
- `nativeConstantValue = 1`。
- `status = modifier-base-constant-confirmed-values-runtime-unapplied`。

`runtimeModifierProbe.samples[].intervalScaleCandidate` 更新：

- `nativeDivisorValue = 1000`。
- `intervalSecondsCandidate = recoverInterval / 1000`。
- `status = divisor-value-confirmed-time-unit-unapplied`。

### 79.4 当前边界

- `nativeConstantReadEvidence` 只证明二进制中的常量读数。
- `SPGETUP/SPGETUP_ATK` 实时属性值仍未确认。
- `intervalSecondsCandidate` 是基于 divisor 的候选单位；真实节流命中、share rebroadcast 顺序和最终每角色 SP 曲线仍需 runtime 样本验证。

## 80. 阶段 5-8BA：runtimeSamplingProbe runtime 采样契约

阶段 5-8BA 在 `selfEnergyRuntimeFormulaProbe` 下新增 `runtimeSamplingProbe`，用于把已确认的 `DamageElement.RecoverSP -> RecoverSPArgs -> SPSystem` 充能链路转成 runtime hook / 离线样本导入契约。该结构仍为 evidence-only，不参与最终自身能量值计算。

### 80.1 runtimeSamplingProbe

字段：

- `status`：当前为 `runtime-sampling-schema-built-awaiting-capture`。
- `sourceKind`：`azpr-self-energy-runtime-sampling-subprobe`。
- `sourceFunction`：`DamageElement.RecoverSP@0x138EEE0`。
- `candidateCount`：当前候选 DamageElement 数量。
- `gateOpenCount`：当前通过 `m_recoverSP > 0` gate 的候选数量。
- `importedRuntimeSampleCount`：已导入 runtime 样本数，当前为 `0`。
- `importStatus`：当前为 `runtime-samples-not-imported`。
- `sampleSchema`：引用 `SELF_ENERGY_RUNTIME_SAMPLE_SCHEMA`。
- `requiredEventTypes[]`：离线样本至少应覆盖的事件类型。
- `sampleExpectations[]`：按 element 建立的样本预期，包含 `expectedRecoverSpArgs`、`requiredRuntimeValues`、`correlationKeys` 和 `status`。
- `unresolved[]`：仍需 runtime 样本验证的缺口。
- `applied`：固定为 `false`。

`sampleExpectations[].expectedRecoverSpArgs` 当前记录：

- `baseDelta = recoverSP / 10000`。
- `deltaFormula = recoverSP / 10000 * (1 + SPGETUP + SPGETUP_ATK)`。
- `petDeltaFormula = petRecoverSP / 10000 * (1 + SPGETUP + SPGETUP_ATK)`。
- `intervalSecondsCandidate = recoverInterval / 1000`。
- `tagType = AttackRecoverySp`。

### 80.2 SELF_ENERGY_RUNTIME_SAMPLE_SCHEMA

`SELF_ENERGY_RUNTIME_SAMPLE_SCHEMA` 定义 runtime hook / 离线导入样本的共同契约：

- `status`：`runtime-sample-schema-ready-awaiting-capture`。
- `version`：`1`。
- `sourceKind`：`azpr-self-energy-runtime-sample-schema`。
- `hookPoints[]`：运行时建议采样点。
- `offlineImportShape`：离线 JSON 的根字段、关联键和事件类型。
- `validationChecks[]`：导入样本后必须跑的验证项。
- `unresolved[]`：schema 仍未解决的运行时缺口。
- `applied`：固定为 `false`。

当前 hook 点：

- `damage-element-recover-sp-args-built`：`DamageElement.RecoverSP@0x138EEE0`，在 `RecoverSPArgs` 字段写完、type `0x12F` 发送前采样。
- `alive-property-recover-sp-modifiers`：`AliveProperty.GetBattlePropertyCurrentValue@0x12A7EE0`，采样 id `105 / 228` 的 `SPGETUP / SPGETUP_ATK` 实时属性值。
- `snapshot-property-recover-sp-modifiers`：`SnapshotPropertyManager.GetBattlePropertyCurrentValue@0x181D240`，采样攻击者 snapshot 下的同两类属性值。
- `sp-system-ontransmit-12f`：`SPSystem.OnTransmit@0x14837F0`，采样 `0x12F` 分支的节流命中、share 目标和回传字段。
- `sp-system-recover-sp-applied`：`SPSystem.RecoverSP@0x1483F40`，采样每个角色最终应用前后的 SP 值。

离线导入事件类型：

- `recover-sp-args-built`
- `recover-sp-modifier-property-read`
- `recover-sp-ontransmit-12f`
- `recover-sp-applied`
- `recover-sp-share-rebroadcast`

建议关联键：

- `captureSessionId`
- `frameIndex`
- `sourceElementConfigId`
- `args.id`
- `roleEntityId`

验证项：

- `base-delta-scale`：`args.baseDelta == recoverSP / 10000`。
- `pet-delta-scale-and-modifier`：验证 `petRecoverSP / 10000` 与 modifier 后的 `petDelta`。
- `delta-scale-and-modifier`：验证 `recoverSP / 10000 * (1 + SPGETUP + SPGETUP_ATK)`。
- `interval-scale`：验证 `recoverInterval / 1000` 与 OnTransmit 节流时间。
- `final-sp-curve`：验证 `SPSystem.RecoverSP` 前后差值与最终每角色 SP 曲线。

### 80.3 外部缺口摘要字段

`hitBindingGap.externalElementBinding` 和 `externalElementBindingSummary` 新增字段：

- `runtimeSelfEnergySamplingProbeStatuses`：收集非普攻外部 DamageElement 的 `runtimeSamplingProbe.status`。
- `runtimeSelfEnergySamplingProbeCandidateCount`：汇总候选数。
- `runtimeSelfEnergySamplingProbeGateOpenCount`：汇总 gate 通过数。
- `gapsWithRuntimeSelfEnergySamplingProbe`：具备采样契约的缺口动作数量。

Workbench 执行矩阵摘要新增：

```text
采样契约 3/3
```

单动作切换到重击时可见：

```text
hit绑定 0/2 · 缺口候选 1/1 · 伤害元素候选 1/1 · 关联等级链 1/1 · 参数来源候选 1/1 · 应用入口候选 1/1 · 原生入口 1/1 · 反汇编片段 1/1 · 充能探针 1/1 · 构造探针 1/1 · 修正探针 1/1 · 归属探针 1/1 · 采样契约 1/1 · 来源差异 1/1
```

### 80.4 当前边界

- `runtimeSamplingProbe.applied = false`。
- `importedRuntimeSampleCount = 0`，当前还没有真实 runtime hook 样本导入。
- `SPGETUP/SPGETUP_ATK` 实时属性值、owner/share 目标筛选、interval 节流命中和最终每角色 SP 曲线仍未确认。
- 阶段 5-8BB 需要建立离线 runtime 样本导入/fixture 入口，再用真实 hook JSON 或手动整理样本驱动这些验证项。

## 81. 阶段 5-8BB：runtimeSampleCaptures 离线样本导入结构

阶段 5-8BB 新增 RecoverSP 离线 runtime 样本入口，用于把真实 hook JSON 或手动整理样本接入 `runtimeSamplingProbe` 的校验器。该结构仍为 evidence-only，不改变 `selfEnergyChange.value`。

### 81.1 项目 metadata 入口

`compileProject()` 会从项目 metadata 收集以下字段，并写入编译后 `scenario.runtimeSampleCaptures`：

- `metadata.runtimeSampleCaptures`
- `metadata.recoverSpRuntimeSampleCaptures`
- `metadata.runtimeSamples`

这些字段可以是单个 capture 对象，也可以是 capture 数组。推荐使用 `runtimeSampleCaptures`。

capture 根字段：

- `schemaVersion`
- `captureSessionId`
- `clientRegion`
- `clientBuild`
- `source`
- `events[]`

### 81.2 事件形状

每个事件通过 `eventType` 区分类型。兼容旧输入的 `type`，但规范输出统一为 `eventType`。

基础关联字段：

- `captureSessionId`
- `actionId`
- `actorId`
- `frameIndex`
- `timeMs`
- `sourceElementConfigId`
- `pathId`
- `args.id`

RecoverSP 事件类型：

- `recover-sp-args-built`
- `recover-sp-modifier-property-read`
- `recover-sp-ontransmit-12f`
- `recover-sp-applied`
- `recover-sp-share-rebroadcast`

`recover-sp-args-built.args` 推荐字段：

- `id`
- `baseDelta`
- `delta`
- `interval`
- `tagType`
- `skillId`
- `sharePercent`
- `petSharePercent`
- `petDelta`
- `mainPetSharePercent`

`recover-sp-modifier-property-read` 推荐字段：

- `ownerEntityId`
- `propertyId`
- `propertyName`
- `isRatio`
- `myFloatRaw`
- `floatValue`

`recover-sp-ontransmit-12f` 推荐字段：

- `receiverEntityId`
- `timerMapHit`
- `timerPreviousTime`
- `timerNextTime`
- `directRecoverCalled`
- `shareRebroadcastTargets`
- `petShareTargets`
- `mainPetShareTargets`

`recover-sp-applied` 推荐字段：

- `roleEntityId`
- `recoverTagType`
- `baseDelta`
- `delta`
- `spBefore`
- `spAfter`
- `spDeltaApplied`

### 81.3 runtimeSamplingProbe 新增输出

`runtimeSamplingProbe` 新增或升级字段：

- `importedRuntimeSampleCount`：当前导入的事件数量。
- `importStatus`：
  - `runtime-samples-not-imported`
  - `offline-runtime-samples-validated`
  - `offline-runtime-samples-matched-validation-incomplete`
  - `offline-runtime-samples-validation-failed`
  - `offline-runtime-samples-imported-no-matches`
- `sampleImportSummary`：导入摘要。
- `runtimeSampleCaptures`：capture 摘要，不包含完整事件 payload。
- `sampleExpectations[].runtimeSampleMatch`：单个候选 element 的事件匹配和校验结果。

`sampleImportSummary` 字段：

- `status`
- `captureCount`
- `importedRuntimeSampleCount`
- `importedEventTypes`
- `requiredEventTypes`
- `matchedSampleCount`
- `validatedSampleCount`
- `failedSampleCount`
- `missingSampleCount`
- `validationStatuses`

`runtimeSampleMatch` 字段：

- `status`
- `validationStatus`
- `matchedEventCount`
- `eventTypeCounts`
- `captureSessionIds`
- `correlationIds`
- `frameIndexes`
- `roleEntityIds`
- `modifierValues`
- `expectedRuntimeArgs`
- `observedRuntimeArgs`
- `onTransmit`
- `finalSpCurve`
- `shareRebroadcastEventCount`
- `validationResults[]`

`validationResults[].key` 当前覆盖：

- `base-delta-scale`
- `delta-scale-and-modifier`
- `pet-delta-scale-and-modifier`
- `interval-scale`
- `final-sp-curve`

### 81.4 手动 fixture

新增 fixture 文件：

```text
src/simulation/fixtures/recoverSpRuntimeSampleFixture.js
```

当前 fixture 覆盖 `109001081`：

```json
{
  "recoverSP": 2700,
  "petRecoverSP": 10399,
  "recoverInterval": 9999,
  "SPGETUP": 0.2,
  "SPGETUP_ATK": 0.05,
  "baseDelta": 0.27,
  "delta": 0.3375,
  "petDelta": 1.299875,
  "interval": 9.999
}
```

默认普通攻击 action-level 有 `109001081` 与 `109001306` 两个候选，因此当前导入此 fixture 后状态是部分验证：

```text
runtime-sampling-offline-samples-partially-validated
样本验证 1/2
```

### 81.5 当前边界

- 当前 fixture 是手动整理样本，不是真实 hook 结果。
- `runtimeSamplingProbe.applied = false`。
- `109001306`、`109001251`、share target、interval throttle 命中/未命中和最终每角色 SP 曲线仍需真实 capture 验证。

## 82. 阶段 5-8BC：寒悠悠 skill_control 中文命中轨与多字段元素引用

阶段 5-8BC 扩展 `skill-asset-evidence.json` 的证据生成逻辑，用于支持寒悠悠 `101003` 这类 skill_control 导出形态。该阶段仍是 evidence-only，不改变项目保存 schema，不把候选字段应用到最终 HP / 韧性 / 能量计算。

### 82.1 lane 识别扩展

`SKILL_EFFECT_LANES` 新增中文轨道名模式：

- HP 伤害候选新增 `攻击框`、`命中`。
- 韧性削减候选新增 `抗击`。

因此生成摘要中的候选数量会扩大：

```json
{
  "effectLaneCandidateSkills": {
    "hpDamage": 7,
    "toughnessDamage": 7
  },
  "hpDamageBehaviorReferenceResolvedSkills": 7
}
```

这些 lane 仍只是候选分类，不能单独证明最终命中、削韧或公式应用。

### 82.2 元素引用字段扩展

行为对象的元素引用来源从单一 `elementBaseDatas` 扩展为：

- `elementBaseDatas`
- `elementDataList`
- `elementIdDatas`
- `toOwnElementBaseDatas`
- `toOwnElementDatas`

`elementBaseDataRefs[]` 保持原字段名以兼容既有消费者，但现在可能来自多个 source key。每条引用新增：

```json
{
  "sourceKey": "elementDataList"
}
```

行为对象摘要新增：

```json
{
  "elementRefSourceCounts": {
    "elementDataList": 1,
    "elementIdDatas": 2
  }
}
```

消费者应把 `sourceKey` 视为可选字段；旧数据缺失该字段时仍按 `elementBaseDatas` 兼容处理。

### 82.3 寒悠悠当前证据结果

重导 `skill_control_101003*` 后，生成器可解析寒悠悠主要动作：

- `10100301 鸢回影`：159 帧，桥接 `10100302/03/04/05`，外部 DamageElement 包含 `101003087`。
- `10100312 花照夜`：180 帧，外部 DamageElement 包含 `101003033 / 101003108`。
- `10100313 沐星雨`：290 帧，外部 DamageElement 包含 `101003118 / 101003122`。
- `10100322 缚风烟`：191 帧，外部 DamageElement 包含 `101003071 / 101003074`。

全局外部 Element 解析摘要从 6 技能 43 引用扩展为 14 技能 89 引用，DamageElement 字段映射从 16 个对象扩展为 31 个对象。

### 82.4 当前边界

- `10100361` / `10100362` 仍没有可用动作轨 timing evidence。
- `10100301` 的普攻子技能链已经发现，但每段 hit 到 DamageElement 的绑定仍未闭合。
- 外部 Element 名称存在原始编码乱码，UI 和报告应优先显示 `elementConfigId`、PathID 和脚本类型。
- 本阶段不改变最终公式、运行时采样 schema 或 `selfEnergyChange.value` 的应用边界。

## 83. 阶段 5-8BD：末音 skill_control 清理重导后的报表语义

阶段 5-8BD 清理并重导 `skill_control_109001*`，属于源数据清洁和 evidence 报表更新，不改变项目保存 schema。

### 83.1 清理结果

旧目录中末音 MonoBehaviour JSON 曾混有真实对象与 `stubOnly` 壳对象。清理 27 个 `skill_control_109001*.asset` 目录并重新 manifest-sliced 导出后：

```json
{
  "candidateBundles": 27,
  "writtenFiles": 1437,
  "typeCounts": {
    "MonoBehaviour": 1437
  },
  "errorCount": 0,
  "stubOnly": 0
}
```

因此 `jsonFileCount` 现在表示干净导出的真实 MonoBehaviour 文件数，不再包含旧 stub。末音普攻 `10900101` 的 `jsonFileCount` 从旧混合目录的 `193` 变为 `97`。

### 83.2 末音外部引用闭环

重生成后的末音主技能外部 Element 引用没有未匹配项：

```json
[
  { "skillId": 10900101, "external": 14, "matched": 14, "unmatched": 0 },
  { "skillId": 10900112, "external": 9, "matched": 9, "unmatched": 0 },
  { "skillId": 10900113, "external": 25, "matched": 25, "unmatched": 0 },
  { "skillId": 10900121, "external": 1, "matched": 1, "unmatched": 0 },
  { "skillId": 10900161, "external": 1, "matched": 1, "unmatched": 0 }
]
```

这说明末音当前没有资源映射层面的外部 DamageElement 缺口。剩余问题不是找不到外部对象，而是抽样上限、动作 hit 绑定和运行时公式验证。

### 83.3 仍需保留的缺口标记

阶段 5-8BD 时 `SKILL_CONTROL_SAMPLE_FILE_LIMIT = 80` 仍会限制报表覆盖：

- `10900101`：97 个 JSON，解析 80 个，剩余 17 个未纳入当前报表。
- `10900113`：95 个 JSON，解析 80 个，剩余 15 个未纳入当前报表。
- `10900121`：104 个 JSON，解析 80 个，剩余 24 个未纳入当前报表。

消费者展示末音报表时应区分：

- `resourceMapUnmatchedElementBaseRefs = 0`：外部资源映射已闭环。
- `jsonFileCount > parsedJsonSampleFiles`：当前 evidence 仍是抽样解析，不是全量解析。
- `formulaFunctionEvidence.applied = false`：字段和公式 ID 已匹配，但最终 HP / 韧性 / 能量公式仍未应用。
- `selfEnergyChange` 主动作缺真实 runtime capture：仍需 hook 样本确认最终每角色能量曲线。

## 84. 阶段 5-8BE：skill_control 抽样上限提高到 200

阶段 5-8BE 将 `SKILL_CONTROL_SAMPLE_FILE_LIMIT` 从 80 提高到 200。该变更只扩大 `skill-asset-evidence.json` 的 MonoBehaviour 深度扫描范围，不改变项目保存 schema，也不改变最终公式应用边界。

### 84.1 覆盖率变化

重生成后当前技能覆盖率为：

```json
{
  "totalJson": 7170,
  "parsedCurrentSkillControlSampleFiles": 6694,
  "remainingBySampleLimit": 476,
  "cappedSkillCount": 4
}
```

对比阶段 5-8BD 的 80 上限：

- 解析数量从 5092 提高到 6694。
- 被上限截断的技能从 33 个降到 4 个。
- 末音 `109001*` 与寒悠悠 `101003*` 已全部覆盖。

### 84.2 目标角色影响

末音当前已全量解析：

```json
[
  { "skillId": 10900101, "json": 97, "parsed": 97 },
  { "skillId": 10900112, "json": 75, "parsed": 75 },
  { "skillId": 10900113, "json": 95, "parsed": 95 },
  { "skillId": 10900121, "json": 104, "parsed": 104 },
  { "skillId": 10900161, "json": 3, "parsed": 3 },
  { "skillId": 10900162, "json": 1, "parsed": 1 }
]
```

寒悠悠当前已全量解析：

```json
[
  { "skillId": 10100301, "json": 65, "parsed": 65 },
  { "skillId": 10100312, "json": 137, "parsed": 137 },
  { "skillId": 10100313, "json": 177, "parsed": 177 },
  { "skillId": 10100322, "json": 73, "parsed": 73 },
  { "skillId": 10100361, "json": 5, "parsed": 5 },
  { "skillId": 10100362, "json": 5, "parsed": 5 }
]
```

### 84.3 仍被截断的技能

当前仍超过 200 上限的技能只有：

- `11100101 疾风投羽`：431 / 200。
- `10300201 灵感的火花`：351 / 200。
- `10100712 蛟龙戏珠`：279 / 200。
- `10700212 浮茵`：215 / 200。

若这些技能进入重点分析，应使用目标技能全量解析或角色白名单全量解析，而不是继续全局盲目提高上限。

### 84.4 消费者注意

`jsonFileCount > parsedJsonSampleFiles` 仍表示 evidence 报表不是全量解析。`jsonFileCount === parsedJsonSampleFiles` 只表示 MonoBehaviour 扫描覆盖完整，不代表 HP / 韧性 / 能量公式已最终应用；公式应用仍以 `formulaFunctionEvidence.applied` 和 runtime capture 验证为准。

## 85. 阶段 5-8BF：寒悠悠普攻 resourceMap 子段绑定

阶段 5-8BF 扩展了 `skill-asset-evidence.json` 中普通攻击子段绑定的证据来源。EventBridge 目标技能即使没有 `behaviorReferenceSummary.resourceMapMatchedElementBaseRefs`，只要 `skillResourceMapEvidence.elementRefCount > 0`，也会进入外部 Element 解析队列。

### 85.1 生成器变化

- `externalElementObjectEvidence` 的目标技能筛选新增根级 `skillResourceMapEvidence.elementRefCount` 判断。
- `normalAttackHitChainCandidates.hitGroups[]` 新增或稳定输出 `resourceMapElementRefCount`，用于标记子技能 resourceMap fallback 引用数量。
- `hitGroups[].candidateSource` 可为 `event-bridge-child-skill-control-resource-map`，表示该 hit 候选来自目标子技能根级 resourceMap，而不是行为链 HP timeline。
- `hitGroups[].damageElementFieldMappingStatus` 新增 `resource-map-element-refs-found-damage-element-fields-missing`，表示 resourceMap 元素已解析，但没有命中 `TDamageElementParams` 字段。
- hit group 到 DamageElement 字段映射支持 `roundedPathId`，用来对齐 Unity 导出的 64 位 pathId 与 JS 数字侧的近似值。

### 85.2 Workbench 投影变化

`createHitCandidatePreview()` 输出新增：

- `resourceMapElementRefCount`
- `resourceMapUnmatchedElementBaseRefCount`
- `hasResourceMapElementRefs`

当没有 DamageElement 字段映射但存在 resourceMap 元素引用时，preview 状态从普通缺字段升级为 `per-hit-resource-map-elements-found-fields-missing`。这让 UI 可以把“资源引用已找到但类型未识别”和“完全没有候选”分开显示。

### 85.3 生成结果变化

重生成后全局摘要变化为：

```json
{
  "externalElementObjectResolvedSkills": 18,
  "externalElementObjectResolvedRefs": 97,
  "damageElementFieldMappedSkills": 15,
  "damageElementFieldMappedObjects": 33,
  "hpDamageFieldCandidateRefs": 33,
  "toughnessDamageFieldCandidateRefs": 33,
  "selfEnergyFieldCandidateRefs": 33,
  "damageElementFormulaFunctionMatchedRefs": 66
}
```

寒悠悠 `10100301` 普攻子链当前输出：

- `10100302`：`resourceMapElementRefCount = 2`，映射到 DamageElement `101003046`。
- `10100303`：`resourceMapElementRefCount = 1`，映射到 DamageElement `101003037`。
- `10100304`：`resourceMapElementRefCount = 2`，存在 resourceMap 元素但 DamageElement 字段未确认。
- `10100305`：`resourceMapElementRefCount = 3`，存在 resourceMap 元素但 DamageElement 字段未确认。

### 85.4 兼容性

该阶段只增加证据字段和缺口状态，不删除既有字段。消费者应将新状态视为比 `damage-element-field-mappings-missing` 更精确的中间态，而不是最终公式已应用。

## 86. 阶段 5-8BG：formulaParam buff 引用桥证据

阶段 5-8BG 在 `skill-asset-evidence.json` 中新增 formula 参数引用 buff 的结构化证据。该证据用于识别“Element 本身不是 DamageElement，但 formulaParams 指向 buff_info”的桥接对象。

### 86.1 新增输入表

生成器新增读取：

- `Assets/ResourcesAssets/Config/NewTable/buff_info.json`
- `Assets/ResourcesLang/chs/Table/lang_buff_info.json`

`lang_buff_info` 的 id 是超出 JS 安全整数范围的大数字，生成器会对该表建立局部 BigInt 近邻索引，避免 `433804921100305152` 这类语言 ID 被解析成近似数字后无法匹配。

### 86.2 externalElementObjectEvidence 新字段

当外部 Element 对象的 `formulaParams.formulaParamValues` 命中 `buff_info.id` 时，该对象新增：

- `formulaParamReferenceEvidence.status = "formula-param-buff-references-found"`
- `formulaParamReferenceEvidence.buffReferenceIds`
- `formulaParamReferenceEvidence.references[].formulaParamSlots`
- `formulaParamReferenceEvidence.references[].buffInfo`
- `formulaParamReferenceEvidence.references[].buffElementObject`
- `formulaParamBridgeCandidate.status = "formula-param-buff-reference-found"`
- `formulaParamBridgeCandidate.inferredRole = "buff-trigger-or-apply-bridge-candidate"`

`externalElementObjectEvidence.summary` 新增：

```json
{
  "formulaParamBuffReferenceObjects": 15,
  "formulaParamBuffReferences": 15,
  "formulaParamBuffReferenceResolvedObjects": 1,
  "unknownScriptBuffReferenceObjects": 7
}
```

### 86.3 normalAttackHitChainCandidate 新字段

`normalAttackHitChainCandidate.hitGroups[]` 新增：

- `externalElementObjectReferenceCount`
- `externalElementObjectReferences`
- `formulaParamBuffReferenceCount`
- `formulaParamBuffReferenceIds`
- `formulaParamBuffReferences`

当 hit group 没有 DamageElement 字段映射，但存在 formulaParam buff 引用时：

- `damageElementFieldMappingStatus = "resource-map-element-buff-reference-found-damage-element-fields-missing"`

顶层候选新增：

- `formulaParamBuffReferenceHitGroupCount`
- `formulaParamBuffReferenceIds`

### 86.4 Workbench 投影变化

`createHitCandidatePreview()` 新增：

- `externalElementObjectReferenceCount`
- `formulaParamBuffReferenceCount`
- `formulaParamBuffReferenceIds`
- `hasFormulaParamBuffReferences`
- `formulaParamBuffReferences`

当 per-hit 没有 DamageElement 字段映射，但存在 buff 引用桥时，preview 状态为：

- `per-hit-buff-reference-found-fields-missing`

### 86.5 寒悠悠当前样例

寒悠悠普攻第 5 段 `10100305` 当前为：

- `101003181 / scriptPathId 5576338162890961044`
- `formulaParamSlots = [2, 13]`
- `buffId = 101003079`
- `buffInfo.name = 焰火`
- `buffInfo.description = 受到特定伤害时触发爆炸`
- `buffElementObject.scriptTypeCandidate.className = TBuffElementParams`

该状态只证明第 5 段存在 buff 桥候选，不证明爆炸伤害 Element 已找到，也不应用最终 HP / 韧性 / 能量公式。

## 87. 阶段 5-8BH：TSummonElementParams 召唤桥字段

阶段 5-8BH 将 `scriptPathId = 5576338162890961044` 从 unknown Element 识别为 `TSummonElementParams`。该阶段仍只改变证据结构，不改变最终计算。

### 87.1 elementTypeCatalogEvidence 新增类型

`skill-asset-evidence.json.elementTypeCatalogEvidence.elementTypes[]` 新增：

```json
{
  "role": "summon-unit-or-trigger-bridge",
  "sourceLineRange": "dump.cs:396216-396258",
  "namespace": "Lens.Gameplay.Modules.BigWorld.Config",
  "className": "TSummonElementParams",
  "label": "召唤",
  "typeDefIndex": 9758,
  "baseType": "TElementParams",
  "evidenceKind": "config-element-params",
  "runtimeType": "Lens.Gameplay.Modules.BigWorld.SummonElement",
  "runtimeSourceLineRange": "dump.cs:275944-275984"
}
```

### 87.2 externalElementObjectEvidence 新增字段

当外部 Element 对象匹配 `TSummonElementParams` 时，该对象新增：

- `scriptTypeCandidate.className = "TSummonElementParams"`
- `scriptTypeCandidate.role = "summon-unit-or-trigger-bridge"`
- `summonFields`

`summonFields` 当前包含：

- `summonUnitId`
- `summonType`
- `summonPropertyType`
- `summonLifeTime`
- `summonCount`
- `summonTotalMaxCount`
- `dieWithOwner`
- `dieWithOutBattle`
- `dieWithChangeHero`
- `useFindPoint`
- `dieOutTimeSkill`
- `dieOutMaxCountSkill`
- `dieWithChangeHeroSkill`
- `dieWithOwnerSkill`
- `summonCountType`
- `summonPointType`
- `ground`
- `summonPositionType`
- `summonInheritType`
- `summonInheritTargetType`
- `rotOffset`
- `summonPoints`
- `attributeData`
- `effect`
- `isCombo`
- `capsuleHeight`
- `capsuleRadius`
- `isGetTargetList`

如果该召唤对象的 `formulaParams.formulaParamValues` 同时命中 buff id，`formulaParamBridgeCandidate` 会改为：

```json
{
  "status": "formula-param-buff-reference-found",
  "scriptTypeCandidateStatus": "script-type-candidate-found",
  "scriptTypeClassName": "TSummonElementParams",
  "inferredRole": "summon-element-buff-trigger-bridge-candidate",
  "confidence": "medium",
  "referencedBuffIds": [101003079],
  "summonFields": {}
}
```

这比阶段 5-8BG 的 `buff-trigger-or-apply-bridge-candidate` 更具体：对象语义已确认是召唤桥，而不是未知脚本桥。

### 87.3 normalAttackHitChainCandidate 变化

`normalAttackHitChainCandidate.hitGroups[].externalElementObjectReferences[]` 会在召唤对象上携带：

- `scriptTypeClassName = "TSummonElementParams"`
- `summonFields`
- 若存在 buff 引用，则继续携带 `formulaParamBridgeCandidate` 与 `formulaParamBuffReferenceIds`

寒悠悠当前样例：

- 第 4 段 `10100304 / 101003180`：`summonUnitId = 480059`，没有 DamageElement 字段或 buff 引用。
- 第 5 段 `10100305 / 101003181`：`summonUnitId = 480060`，继续引用 `101003079 / 焰火`。

### 87.4 兼容性

- `externalElementObjectEvidence.summary.unknownScriptBuffReferenceObjects` 从 `7` 下降到 `6`。
- `elementTypeCatalogCandidates` 从 `2` 增加到 `3`。
- `damageElementFieldMappedObjects`、HP 候选、削韧候选和充能候选计数不变。
- 读取方不能把 `TSummonElementParams` 当成 `TDamageElementParams`；它只说明下一跳应沿 `summonUnitId` 或 buff runtime 继续追踪。

## 88. 阶段 5-8BI：summonTargetSkillEvidence

阶段 5-8BI 新增 `skill-asset-evidence.json.summonTargetSkillEvidence`，用于记录召唤 Element 的二级目标 skill 和目标 DamageElement。

### 88.1 顶层字段

新增：

- `summonTargetSkillEvidence`
- `summary.summonTargetSkillCount`
- `summary.summonTargetDamageElementObjects`

当前生成摘要：

```json
{
  "summonTargetSkillCount": 2,
  "summonTargetDamageElementObjects": 4
}
```

`summonTargetSkillEvidence.summary` 当前为：

```json
{
  "summonSourceObjectCount": 2,
  "summonUnitCount": 2,
  "targetSkillCount": 2,
  "resolvedTargetSkillCount": 2,
  "targetSkillControlStubOnlySkillCount": 2,
  "requestedPathIds": 4,
  "resolvedPathIds": 4,
  "unresolvedPathIds": 0,
  "damageElementObjectCount": 4,
  "damageElementFieldMappingCount": 4
}
```

### 88.2 targets[]

`summonTargetSkillEvidence.targets[]` 每项表示一个 `summonUnitId`：

- `summonUnitId`
- `sourceObjects[]`：来源召唤 Element，例如 `101003180` 或 `101003181`
- `battlefieldItem`：`battlefield_item` 摘要
- `targetSkillIds`
- `targetSkills[]`
- `damageElementObjectCount`
- `damageElementConfigIds`
- `applied = false`

当前样例：

- `480059 -> 48005901 -> 101003156 / 101003182`
- `480060 -> 48006001 -> 101003157 / 101003179`

### 88.3 targetSkills[]

`targetSkills[]` 每项记录：

- `skillRow.parentSkill`
- `skillLevelRows`
- `skillsubLogicRow`
- `skillElementValueSummaries[]`
- `skillControlDirectory`
- `externalElementObjectStatus`
- `scriptClassCounts`
- `damageElementConfigIds`
- `damageElementObjects[]`
- `damageElementFieldMappings[]`

注意：当前 `skill_control_48005901.asset` 与 `skill_control_48006001.asset` 的落盘 MonoBehaviour JSON 都是：

- `skillControlDirectory.status = "skill-control-json-stub-only"`
- `jsonFileCount = 13`
- `stubOnlyJsonFiles = 13`

这表示落盘 JSON 不能确认行为轨、触发帧或命中次数；二级 DamageElement 来自 compact bundle preload 解析。

### 88.4 summon object 轻量引用

外部召唤对象新增：

- `summonTargetSkillEvidence.status`
- `summonTargetSkillEvidence.summonUnitId`
- `summonTargetSkillEvidence.targetSkillIds`
- `summonTargetSkillEvidence.damageElementObjectCount`
- `summonTargetSkillEvidence.damageElementConfigIds`
- `summonTargetSkillEvidence.applied = false`

`normalAttackHitChainCandidate.hitGroups[].externalElementObjectReferences[]` 也会携带这份轻量引用，方便第 4/5 段下钻。

### 88.5 兼容性与边界

- 该字段不改变主 `damageElementFieldMappingEvidence` 的 33 个当前技能 DamageElement 统计。
- 二级目标的 4 个 DamageElement 记录在 `summonTargetSkillEvidence.damageElementFieldMappingEvidence` 中。
- 消费方必须把这些二级 DamageElement 视为 nested candidate；在触发帧、命中次数、owner/target 和 runtime 条件确认前，不能并入最终 HP / 韧性 / 能量曲线。

## 89. 阶段 5-8BJ：per-hit summon target candidates

阶段 5-8BJ 将 5-8BI 的静态 `summonTargetSkillEvidence` 接入运行时投影和 Workbench 展示。该阶段仍不应用最终公式。

### 89.1 actionResultTimeline[].hitCandidates[]

`hitCandidates[]` 中若某 hit 来源为 `TSummonElementParams` 且能追到目标 item skill，会新增或更新：

- `damageElementFieldMappingCount`：包含直接 DamageElement 与召唤目标二级 DamageElement。
- `directDamageElementFieldMappingCount`
- `summonTargetDamageElementFieldMappingCount`
- `summonTargetEvidenceSummary`
- `damageElementElementConfigIds`：包含二级目标 DamageElement ids。
- `status = "per-hit-summon-target-candidate-fields-found-trigger-unconfirmed"`：仅召唤目标命中时使用。

`summonTargetEvidenceSummary` 结构：

```json
{
  "status": "summon-target-damage-element-candidates-linked-unapplied",
  "sourceKind": "azpr-summon-target-hit-candidate-summary",
  "sourceElementConfigIds": [101003180],
  "sourcePathIds": ["1572718271109451571"],
  "summonUnitIds": [480059],
  "targetSkillIds": [48005901],
  "damageElementConfigIds": [101003156, 101003182],
  "damageElementCandidateCount": 2,
  "triggerTimingStatus": "summon-target-trigger-frame-unconfirmed",
  "hitCountStatus": "summon-target-hit-count-unconfirmed",
  "runtimeOwnershipStatus": "summon-target-runtime-ownership-unconfirmed",
  "applied": false
}
```

### 89.2 candidates[]

召唤目标展开后的每个 `candidates[]` 项新增：

- `sourceKind = "azpr-summon-target-damage-element-candidate"`
- `sourceElementConfigId`
- `sourcePathId`
- `summonTarget`

`summonTarget` 记录：

- `summonUnitId`
- `targetSkillId`
- `battlefieldItemId`
- `battlefieldItemParam`
- `skillControlStatus`
- `triggerTimingStatus`
- `hitCountStatus`
- `runtimeOwnershipStatus`
- `calculationBoundary`
- `applied = false`

`skillLevelBridge` 会保留 `source = "summon-target-skill-element-values"`，并用目标 item skill 的 `skillElementValueSummaries[]` 扩展 12 级 A/G 槽位范围。例如：

- `101003156`：A 槽 `3500 -> 7350`，G 槽 `10000`。
- `101003182`：A 槽 `1500 -> 3150`，G 槽 `10000`。
- `101003157`：A 槽 `5000 -> 10500`，G 槽 `10000`。
- `101003179`：A 槽 `3000 -> 6300`，G 槽 `10000`。

### 89.3 hitCandidateSummary

`hitCandidateSummary` 新增：

- `summonTargetMappedHitCandidateCount`
- `summonTargetDamageElementFieldMappingCount`
- `summonTargetDamageElementConfigIds`
- `summonTargetSkillIds`
- `summonUnitIds`
- `summonTargetTriggerTimingStatuses`

寒悠悠普攻当前摘要：

```json
{
  "hitCandidateCount": 4,
  "mappedHitCandidateCount": 4,
  "damageElementFieldMappingCount": 6,
  "summonTargetMappedHitCandidateCount": 2,
  "summonTargetDamageElementFieldMappingCount": 4,
  "summonTargetDamageElementConfigIds": [101003156, 101003157, 101003179, 101003182],
  "summonTargetSkillIds": [48005901, 48006001],
  "summonUnitIds": [480059, 480060],
  "summonTargetTriggerTimingStatuses": ["summon-target-trigger-frame-unconfirmed"]
}
```

### 89.4 candidateValueSeries / Workbench

`candidateValueSeries` 和 `candidateValueSeries.chart.series[].points[]` 会透传：

- `summonTargetEvidenceSummary`
- `triggerTimingStatus`
- `elementDetails[].sourceKind`
- `elementDetails[].sourceElementConfigId`
- `elementDetails[].sourcePathId`
- `elementDetails[].summonTarget`

`TimelineGridPreview` 会在选中候选帧来源中显示 `召唤目标 {summonUnitId}->{targetSkillId} · 触发帧未确认`，并在 element 对比表状态中追加 `召唤触发待确认`。

### 89.5 兼容性与边界

- 该阶段只改变运行时投影和 Workbench 展示，不改变生成数据的 `summonTargetSkillEvidence` 静态结构。
- 第 4/5 段曲线点仍使用来源 hitGroup 的候选帧；目标 item skill 的真实触发帧未确认。
- `applied` 必须保持 `false`，不能把召唤目标二级 DamageElement 当成最终 HP / 韧性 / 能量公式结果。

## 90. 阶段 5-8BK：summon target skill_control frame candidates

阶段 5-8BK 通过 AzPr Extractor 聚焦 manifest-sliced 重导补齐 `skill_control_48005901/48006001` 的真实 MonoBehaviour JSON，并把目标 item skill_control 的行为轨候选写入生成数据和 Workbench。

### 90.1 skill-asset-evidence summonTargetSkillEvidence

`summonTargetSkillEvidence.summary.targetSkillControlStubOnlySkillCount` 从 `2` 变为 `0`。

`summonTargetSkillEvidence.targets[].targetSkills[].skillControlDirectory` 新增：

- `parsedReadableJsonFiles`
- `unreadableJsonFiles`
- `skillResourceMapEvidence`
- `timelineControlSampleCount`
- `behaviorNodeSampleCount`
- `frameCandidateSampleCount`
- `elementListCandidateSampleCount`
- `frameRange`
- `startFrameCandidates`
- `triggerFrameCandidateSummary`
- `effectLaneCandidateSummary`
- `behaviorReferenceSummary`
- `hpBehaviorChainCount`
- `hpBehaviorChains`
- `sampleNodeCandidates`

当前目标摘要：

```json
[
  {
    "skillId": 48005901,
    "jsonFileCount": 13,
    "stubOnlyJsonFiles": 0,
    "parsedReadableJsonFiles": 13,
    "timelineControlSampleCount": 6,
    "behaviorNodeSampleCount": 13,
    "startFrameCandidates": [0, 1, 4, 25, 34, 43],
    "frameRange": { "minStartFrame": 0, "maxEndFrame": 112 },
    "hpBehaviorChainCount": 4
  },
  {
    "skillId": 48006001,
    "jsonFileCount": 13,
    "stubOnlyJsonFiles": 0,
    "parsedReadableJsonFiles": 13,
    "timelineControlSampleCount": 6,
    "behaviorNodeSampleCount": 13,
    "startFrameCandidates": [0, 1, 5, 20, 29, 38],
    "frameRange": { "minStartFrame": 0, "maxEndFrame": 105 },
    "hpBehaviorChainCount": 4
  }
]
```

`triggerFrameCandidateSummary` 结构：

```json
{
  "status": "skill-control-trigger-frame-candidates-found-unconfirmed",
  "sourceKind": "azpr-summon-target-skill-control-frame-candidate-summary",
  "candidateStartFrames": [0, 1, 4, 25, 34, 43],
  "frameRange": { "minStartFrame": 0, "maxEndFrame": 112 },
  "timelineControlCount": 6,
  "behaviorNodeCount": 13,
  "applied": false
}
```

### 90.2 actionResultTimeline[].hitCandidateSummary

`hitCandidateSummary` 新增：

- `summonTargetTriggerFrameCandidates`

寒悠悠普攻当前值：

```json
{
  "summonTargetTriggerTimingStatuses": [
    "summon-target-trigger-frame-candidates-found-unconfirmed"
  ],
  "summonTargetTriggerFrameCandidates": [0, 1, 4, 5, 20, 25, 29, 34, 38, 43]
}
```

### 90.3 hitCandidates[].summonTargetEvidenceSummary

`summonTargetEvidenceSummary` 更新：

- `triggerTimingStatus` 可为 `summon-target-trigger-frame-candidates-found-unconfirmed`。
- 新增 `triggerFrameCandidates`。
- 新增 `triggerFrameCandidateSummaries[]`。

第 4 段当前候选：

```json
{
  "targetSkillIds": [48005901],
  "triggerTimingStatus": "summon-target-trigger-frame-candidates-found-unconfirmed",
  "triggerFrameCandidates": [0, 1, 4, 25, 34, 43]
}
```

### 90.4 candidates[].summonTarget

召唤目标 candidate 的 `summonTarget` 新增：

- `triggerFrameCandidates`
- `triggerFrameCandidateSummary`

`skillControlStatus` 现在可为 `skill-control-json-readable`，不再固定为 `skill-control-json-stub-only`。

### 90.5 Workbench

- `AnalysisPanel` 的逐 hit 摘要会显示 `触发候选 {frames}`。
- `TimelineGridPreview` 的候选帧来源会显示 `触发候选帧 {frames}`。
- element 对比状态在存在候选帧时显示 `召唤触发候选待确认`。

### 90.6 兼容性与边界

- `triggerFrameCandidates` 是 item skill_control 内部候选帧，不是最终战斗时间轴触发帧。
- 这些字段不能改变 `applied: false` 语义，也不能让二级 DamageElement 直接并入最终 HP / 韧性 / 能量曲线。
- 仍需后续用来源 hitGroup、`Delay#4`、buff runtime 条件和真实采样确认最终触发帧、命中次数和 owner/target。

## 91. 阶段 5-8BL：threeValueCurveFramework 框架优先摘要

阶段 5-8BL 将当前开发重心从“继续收敛每个技能的具体命中帧”调整为“先搭稳 HP / 韧性 / 能量三值曲线框架”。新增字段不改变现有候选曲线算法，也不把候选值推进为最终公式。

### 91.1 simulationResult.threeValueCurveFramework

模拟结果顶层新增：

```json
{
  "threeValueCurveFramework": {
    "schemaVersion": 1,
    "sourceKind": "azpr-three-value-curve-framework",
    "status": "three-value-curve-framework-ready-details-deferred",
    "developmentFocus": "framework-first-before-frame-perfecting",
    "frameRate": 60,
    "frameMs": 16.666667,
    "timebase": {
      "granularity": "one-frame",
      "frameRate": 60,
      "frameMs": 16.666667,
      "frameIndexBase": 0
    },
    "summary": {
      "trackCount": 3,
      "candidateTrackCount": 3,
      "candidatePointCount": 15,
      "chartPointCount": 15,
      "detailsDeferred": true,
      "applied": false
    },
    "tracks": [],
    "applied": false
  }
}
```

`developmentFocus = framework-first-before-frame-perfecting` 表示当前阶段允许细帧、命中次数、归属和 buff runtime 条件后补。读取方不应因为存在 `triggerFrameCandidates` 就要求唯一真实命中帧。

### 91.2 computationContract

`threeValueCurveFramework.computationContract` 记录框架输入层和未确认策略：

- `inputLayers`：`confirmed-action-result-values`、`candidate-hit-values`、`runtime-sample-captures`、`placeholder-values`。
- `curvePointPolicy`：候选点和采样点都可以进入曲线展示，但未应用候选不能改写最终 totals。
- `unresolvedTimingPolicy`：候选帧、来源帧和显示帧必须分离，直到技能细帧被确认。
- `valueApplicationPolicy`：只有显式 applied 的 result slot 能影响 totals。

### 91.3 tracks[]

固定三条轨道：

- `enemyHpDamage`：读取 `actionResultTimeline[].hpDamage`，候选 series 为 `hpDamageFormulaParamCandidate`。
- `enemyToughnessDamage`：读取 `actionResultTimeline[].toughnessDamage`，候选 series 为 `toughnessDamageCandidate`。
- `selfEnergyChange`：读取 `actionResultTimeline[].selfEnergyChange`，候选 series 为 `selfEnergyCandidate`，并保留 `projectedValueByActor[]`。

单条轨道字段：

```json
{
  "key": "enemyHpDamage",
  "label": "敌人HP伤害",
  "resultField": "hpDamage",
  "candidateSeriesKey": "hpDamageFormulaParamCandidate",
  "ownerScope": "enemy",
  "valueUnit": "raw-damage",
  "status": "track-ready-with-candidate-points",
  "resultSlotCount": 1,
  "projectedValue": 12461,
  "candidatePointCount": 5,
  "chartPointCount": 5,
  "timeOrderStatus": "source-times-monotonic",
  "applied": false
}
```

### 91.4 summary.threeValueCurveFrameworkSummary

`simulationResult.summary` 新增 `threeValueCurveFrameworkSummary`，用于面板快速显示：

```json
{
  "trackCount": 3,
  "candidateTrackCount": 3,
  "candidatePointCount": 15,
  "chartPointCount": 15,
  "actionResultCount": 1,
  "actionCount": 1,
  "actorCount": 2,
  "detailsDeferred": true,
  "applied": false
}
```

Workbench 分析面板显示：

```text
三值框架 3轨 · 曲线 3条/15点 · 细节后补
```

### 91.5 兼容性与边界

- `candidateValueSeries` 原结构不变，继续作为候选曲线输入。
- `threeValueCurveFramework.applied` 必须保持 `false`，它是框架摘要，不是最终公式。
- 现阶段不要为了填充该框架而继续深挖每个角色每个技能的逐帧动作；细帧应在框架稳定后作为可替换 evidence 或 runtime sample 接入。
- 下一阶段应新增 delta / cumulative 曲线层，让三值变化可以按帧积分显示。

## 92. 阶段 5-8BM：threeValueCurveFramework.stateCurves

阶段 5-8BM 在 `threeValueCurveFramework` 下新增 `stateCurves`，把三值曲线从“候选点集合”推进到可计算的 delta / cumulative 状态曲线框架。

### 92.1 stateCurves 顶层

```json
{
  "stateCurves": {
    "schemaVersion": 1,
    "sourceKind": "azpr-three-value-delta-cumulative-state-curves",
    "status": "state-curves-built-with-delta-cumulative-layers",
    "frameRate": 60,
    "frameMs": 16.666667,
    "layerKeys": ["applied", "candidate", "sampled", "placeholder"],
    "summary": {
      "trackCount": 3,
      "layerCount": 12,
      "pointCount": 16,
      "appliedPointCount": 1,
      "candidatePointCount": 15,
      "sampledPointCount": 0,
      "placeholderPointCount": 0,
      "cumulativeLayerCount": 4,
      "applied": false
    },
    "tracks": [],
    "applied": false
  }
}
```

### 92.2 曲线层语义

固定四层：

- `applied`：来自 `actionResultTimeline` 中 `applied = true` 的结果槽位，例如当前 raw HP 投影或显式资源 delta。
- `candidate`：来自 `candidateValueSeries.chart` 的候选点，保留 raw-param / raw-field 语义，累计值只用于诊断。
- `sampled`：预留真实 runtime sample 映射入口；有 capture 但未映射时保持 pending。
- `placeholder`：动作骨架存在但没有 applied/candidate/sampled 点时生成 0 delta 占位。

层之间必须隔离累计，不能把 `candidate.cumulative` 与 `applied.cumulative` 相加。

### 92.3 state curve track

单条 track：

```json
{
  "trackKey": "enemyHpDamage",
  "label": "敌人HP伤害",
  "ownerScope": "enemy",
  "valueUnit": "raw-damage",
  "status": "state-curve-track-ready",
  "pointCount": 6,
  "layers": [],
  "applied": false
}
```

默认三条轨道仍是：

- `enemyHpDamage`
- `enemyToughnessDamage`
- `selfEnergyChange`

### 92.4 layer point

点结构统一包含：

```json
{
  "sourceKind": "candidate-chart-point",
  "actionId": "action-0001",
  "frameIndex": 12,
  "frameLabel": "0s12f",
  "delta": 2500,
  "cumulative": 2500,
  "applied": false
}
```

`candidate` 点还会透传 `hitIndex`、`sourceFrameIndex`、`displayFrameIndex`、`localFrameIndex`、`chainStartFrame`、`valueSamples`、`elementConfigIds`、`triggerTimingStatus` 等候选来源字段。

### 92.5 当前样例

默认末音样本：

- `stateCurves.summary.pointCount = 16`
- `appliedPointCount = 1`
- `candidatePointCount = 15`
- HP applied layer：`delta = 12461`，`cumulative = 12461`
- HP candidate layer：5 点，累计序列 `2500 -> 7300 -> 10300 -> 15700 -> 28700`

寒悠悠样本：

- `stateCurves.summary.pointCount = 13`
- `appliedPointCount = 1`
- `candidatePointCount = 12`

### 92.6 Workbench

`summary.threeValueCurveFrameworkSummary` 新增：

- `stateCurvePointCount`
- `appliedStatePointCount`
- `candidateStatePointCount`
- `placeholderStatePointCount`

Workbench 分析面板摘要从：

```text
三值框架 3轨 · 曲线 3条/15点 · 细节后补
```

扩展为：

```text
三值框架 3轨 · 曲线 3条/15点 · 状态 16点 · 细节后补
```

### 92.7 兼容性与边界

- `candidateValueSeries` 与 `candidateValueSeries.chart` 原结构不变。
- `stateCurves.applied` 继续为 `false`，表示该结构本身不代表最终公式已应用。
- `applied` 层可以用于当前结果曲线；`candidate` / `sampled` / `placeholder` 层必须明确标识来源，不能直接进入最终 totals。
- 下一阶段应把 `stateCurves` 接入更明确的 Workbench 层级展示或过滤，而不是继续追单个技能的逐帧细节。

## 93. 阶段 5-8BN：stateCurves Workbench layer view

阶段 5-8BN 不改变 `threeValueCurveFramework.stateCurves` 的持久结构，只把它接入 Workbench 分析面板的紧凑展示与过滤层。

### 93.1 AnalysisPanel 输入

`AnalysisPanel` 新增 prop：

```vue
<AnalysisPanel
  :three-value-curve-framework="simulationResult.threeValueCurveFramework"
/>
```

该 prop 读取：

- `threeValueCurveFramework.stateCurves.summary`
- `threeValueCurveFramework.stateCurves.tracks[]`
- `tracks[].layers[]`

### 93.2 UI 层级过滤

分析面板新增“状态曲线”区块：

```text
状态曲线 16
已用 候选 采样 占位
敌人HP伤害 raw-damage · 2/2层 · 6点
已用 1点 Δ12,461 Σ12,461
候选 5点 Δ2,500-13,000 Σ28,700
```

默认层级：

- `applied = true`
- `candidate = true`
- `sampled = false`
- `placeholder = false`

关闭 `candidate` 后，默认末音样本只剩 HP applied 1 点，标题计数从 `16` 变为 `1`。

### 93.3 当前样例断言

默认末音样本：

- `workbench-state-curves` 存在。
- `workbench-state-curve-row` 为 3 行。
- 标题点数为 `16`。
- HP 行显示 `raw-damage · 2/2层 · 6点`。
- HP applied chip：`已用 1点 Δ12,461 Σ12,461`。
- HP candidate chip：`候选 5点 Δ2,500-13,000 Σ28,700`。

寒悠悠样本：

- 标题摘要仍显示 `三值框架 3轨 · 曲线 3条/12点 · 状态 13点 · 细节后补`。
- HP candidate chip 显示 `候选 4点 Δ6,400-18,000 Σ44,300`。

### 93.4 兼容性与边界

- 本阶段不修改 `candidateValueSeries.chart` 和主时间轴 marker。
- 该展示层只负责层级可见性和摘要，不改变模拟结果。
- `sampled` / `placeholder` 默认隐藏，是为了避免在没有真实点时制造噪音；后续可在样本导入和动作骨架视图成熟后默认开放。
- 下一阶段应优先让 runtime sample 或占位动作真正进入对应层，而不是继续追单个技能逐帧细节。

## 94. 阶段 5-8BO：RecoverSP sampled state curve 与 placeholder 骨架

阶段 5-8BO 扩展 `threeValueCurveFramework.stateCurves` 的输入来源，让 `sampled` 和 `placeholder` 不再只是空层。

### 94.1 runtimeSampleContext 输入

`projectSimulationResult()` 现在把 `runtimeSampleContext` 传给：

```js
buildThreeValueCurveFramework({
  scenario,
  actionResultTimeline,
  candidateValueSeries,
  runtimeSampleContext
});
```

并继续下传到 `buildThreeValueStateCurves()` / `createSampledStateCurveLayer()`。

### 94.2 sampled layer 映射

当前只映射自身能量轨：

- `track.key = selfEnergyChange`
- `eventType = recover-sp-applied`

映射为 state point：

```json
{
  "sourceKind": "runtime-recover-sp-applied-sample",
  "eventType": "recover-sp-applied",
  "actionId": "action-0001",
  "actorId": "actor-109001",
  "sourceElementConfigId": 109001081,
  "frameIndex": 12,
  "frameLabel": "0s12f",
  "delta": 0.3375,
  "cumulative": 0.3375,
  "spBefore": 10,
  "spAfter": 10.3375,
  "recoverTagType": 0,
  "applied": false
}
```

`sampled` layer 在有点时：

```json
{
  "status": "delta-cumulative-points-built",
  "mappingStatus": "runtime-samples-mapped-to-state-curve",
  "runtimeSampleCount": 1,
  "importedRuntimeSampleCount": 6,
  "pointCount": 1,
  "finalCumulative": 0.3375
}
```

### 94.3 summary 扩展

`summary.threeValueCurveFrameworkSummary` 新增：

- `sampledStatePointCount`

RecoverSP fixture 导入后当前摘要：

```json
{
  "stateCurvePointCount": 17,
  "appliedStatePointCount": 1,
  "candidateStatePointCount": 15,
  "sampledStatePointCount": 1,
  "placeholderStatePointCount": 0
}
```

### 94.4 placeholder 骨架验证

`placeholder` 层继续由未被 `applied` / `candidate` / `sampled` 占用的 action 生成 0 delta 点。本阶段新增测试覆盖手动资源/敌人事件：

```json
{
  "pointCount": 22,
  "appliedPointCount": 2,
  "candidatePointCount": 15,
  "sampledPointCount": 0,
  "placeholderPointCount": 5
}
```

其中 HP placeholder 层覆盖：

```json
["action-resource", "action-enemy"]
```

### 94.5 兼容性与边界

- sampled 点是 runtime evidence 层，仍不改写 `selfEnergyChange.value`。
- 当前 sampled 映射只覆盖 RecoverSP / 自身能量；HP 和韧性采样仍待后续补充。
- placeholder 点只表示“动作存在但该轨道没有已应用/候选/采样点”，不代表游戏中真实发生 0 值事件。
- 下一阶段应让 Workbench 对 sampled / placeholder 的存在更可见，例如层级控件计数、自动提示或按动作骨架下钻。

## 95. 阶段 5-8BP：stateCurves layer count UI

阶段 5-8BP 不修改 `threeValueCurveFramework.stateCurves` 的持久结构，只补充 Workbench 对现有四层的消费规则。

### 95.1 层级控件派生结构

`AnalysisPanel` 新增前端派生的 `stateCurveLayerOptions`：

```js
[
  { key: 'applied', label: '已用', pointCount: 1, trackCount: 1 },
  { key: 'candidate', label: '候选', pointCount: 15, trackCount: 3 },
  { key: 'sampled', label: '采样', pointCount: 0, trackCount: 0 },
  { key: 'placeholder', label: '占位', pointCount: 0, trackCount: 0 }
]
```

其中：

- `pointCount` 为所有 track 中同名 layer 的点数总和。
- `trackCount` 为该 layer 至少有 1 个点的 track 数。
- 该结构只存在于界面层，不写回模拟结果。

### 95.2 显示规则

状态曲线区块的入口条件从 `stateCurveTrackRows.length > 0` 调整为：

```js
stateCurveTotalPointCount > 0
```

这样当默认启用的 `applied / candidate` 层没有点，但 `sampled / placeholder` 有点时，用户仍能看到层级开关并手动展开。

轨道行的 `visibleLayers` 现在只保留：

```js
activeLayers.has(layer.key) && layer.pointCount > 0
```

因此 UI 不再显示 `0点` 空层，状态曲线标题中的数字表示当前启用层的可见点数。

### 95.3 小数显示

状态曲线 layer 摘要改用 `formatStateCurveNumber()`：

- 普通整数仍走千分位，例如 `12,461`。
- 非整数值保留最多 4 位小数，并去掉尾随 0。
- RecoverSP sampled fixture 的 `0.3375` 会显示为 `采样 1点 Δ0.3375 Σ0.3375`。

### 95.4 验证

新增 `AnalysisPanel` 组件级 fixture，覆盖：

- `selfEnergyChange.sampled.pointCount = 1`
- `enemyHpDamage.placeholder.pointCount = 1`
- applied / candidate 均为 0 点时，状态曲线区块仍显示。
- 勾选 sampled 后可见点数从 `0` 变为 `1`。
- 再勾选 placeholder 后可见点数变为 `2`。

阶段验收：

- `npm test -- --run src\__tests__\views\Workbench.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过。
- `npm run test -- --run`：通过。
- `npm run build`：通过。

下一阶段 5-8BQ 应把这些点级信息进一步接入下钻或时间轴提示，而不是改动 `stateCurves` 基础结构。

## 96. 阶段 5-8BQ：stateCurves point detail view

阶段 5-8BQ 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只在 Workbench 分析面板中新增点级消费视图。

### 96.1 前端派生点行

`AnalysisPanel` 通过 `createStateCurveVisiblePointRows(track, visibleLayers)` 从可见 layer 里派生点行：

```js
{
  ...point,
  rowKey,
  trackKey,
  layerKey,
  layerLabel,
  layerIndex,
  pointIndex,
  valueUnit
}
```

排序规则：

1. `frameIndex`
2. `timeMs`
3. `layerIndex`
4. `sequenceIndex`
5. `eventIndex`
6. `hitIndex`
7. `pointIndex`

这只是 UI 派生结构，不写回 `stateCurves`。

### 96.2 点级展示字段

每个可见点渲染为：

```text
0s12f
候选 Δ2,500 Σ2,500
普通攻击 · hit1 · element 109001306/109001081 · candidate-chart-point
```

对 RecoverSP sampled 点，可展示：

```text
0s12f
采样 Δ0.3375 Σ0.3375
action-sample · element 109001081 · recover-sp-applied · SP 10->10.3375 · runtime-recover-sp-applied-sample
```

对 placeholder 点，可展示：

```text
1s0f
占位 Δ0 Σ0
资源动作 · action-result-placeholder
```

### 96.3 数值格式

`formatStateCurveNumber()` 当前规则：

- 整数继续走 `formatNumber()` 千分位。
- 非整数保留最多 4 位小数并去掉尾随 0。
- 支持负数，例如 `-10.25`。

该规则用于 layer 摘要和 point 明细，避免 SP 曲线里的 `10.3375` 被显示为 `10`。

### 96.4 验证

新增 / 扩展 Workbench 测试覆盖：

- 默认末音 HP 状态曲线下有 6 个可见点：1 个 applied、5 个 candidate。
- 首个 applied 点显示 `0s0f / 已用 Δ12,461 Σ12,461 / 普通攻击`。
- 首个 candidate 点显示 `0s12f / 候选 Δ2,500 Σ2,500 / hit1 / 109001306 / 109001081`。
- 关闭 candidate 层后，HP 轨道只剩 1 个点。
- sampled fixture 展开后显示 `recover-sp-applied`、`element 109001081`、`SP 10->10.3375`。
- placeholder fixture 展开后显示 `1s0f`、`资源动作`、`action-result-placeholder`。

阶段验收：

- `npm test -- --run src\__tests__\views\Workbench.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过。

下一阶段 5-8BR 应把 state point 接入主时间轴轻量 marker 或提示，让分析面板明细和时间轴位置能互相对应。

## 97. 阶段 5-8BR：stateCurves timeline markers

阶段 5-8BR 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只在 `TimelineGridPreview` 中新增时间轴派生 marker。

### 97.1 输入

`Workbench.vue` 现在把完整三值曲线框架传给时间轴：

```vue
<TimelineGridPreview
  :three-value-curve-framework="simulationResult.threeValueCurveFramework"
/>
```

`TimelineGridPreview` 新增 prop：

```js
threeValueCurveFramework: {
  type: Object,
  default: () => ({
    stateCurves: {
      tracks: []
    }
  })
}
```

### 97.2 渲染层选择

当前时间轴 state marker 只消费：

```js
new Set(['applied', 'sampled', 'placeholder'])
```

原因：

- `candidate` 层已经由原有“候选三值”曲线、marker 和 frame hotspot 展示。
- `applied / sampled / placeholder` 是此前最容易在主时间轴上不可见的状态变化层。

### 97.3 派生 marker

`createStateCurveTimelineMarker()` 从 state point 派生：

```js
{
  id,
  trackKey,
  trackLabel,
  layerKey,
  layerLabel,
  valueUnit,
  actionId,
  actionName,
  actorId,
  frameIndex,
  frameLabel,
  timeMs,
  top,
  delta,
  cumulative,
  hitIndex,
  eventType,
  resultStatus,
  sourceKind,
  elementConfigIds,
  sourceElementConfigId,
  elementConfigId,
  spBefore,
  spAfter
}
```

lane 解析顺序：

1. 若 `actionId` 对应已有 action，沿 action lane。
2. 否则若 `actorId` 是 actor lane，沿 actor lane。
3. 否则进入 system lane。

### 97.4 tooltip

marker title 格式：

```text
状态点 敌人HP伤害 已用 0s0f: Δ12,461 Σ12,461 · 普通攻击 · action-result-applied-value
```

RecoverSP sampled marker 可包含：

```text
SP 10->10.3375
```

placeholder marker 可包含：

```text
action-result-placeholder
```

### 97.5 验证

扩展 Workbench 测试覆盖：

- 默认末音样例生成 1 个 state marker。
- 该 marker 位于 `actor-109001` lane，`trackKey = enemyHpDamage`，`layerKey = applied`，`frameLabel = 0s0f`。
- marker title 包含 `状态点 敌人HP伤害 已用 0s0f: Δ12,461 Σ12,461` 和 `普通攻击`。
- 添加资源/敌人事件后，placeholder marker 覆盖 `action-0002` 和 `action-0003`。
- placeholder marker title 均包含 `action-result-placeholder`。

阶段验收：

- `npm test -- --run src\__tests__\views\Workbench.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过。

下一阶段 5-8BS 应补状态点 marker 筛选、选中或与分析面板点级明细联动。

## 98. 阶段 5-8BS：stateCurvePointId selected-link

阶段 5-8BS 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只新增前端共享 ID 与选中状态。

### 98.1 共享 ID

新增文件：

```text
src/features/workbench/stateCurvePointIdentity.js
```

导出：

```js
createStateCurvePointId({
  trackKey,
  layerKey,
  point,
  pointIndex
})
```

ID 由以下字段组成：

```js
[
  trackKey,
  layerKey,
  point.actionId ?? point.eventType ?? 'point',
  point.frameIndex ?? point.timeMs ?? pointIndex,
  point.sequenceIndex ?? point.eventIndex ?? point.hitIndex ?? pointIndex
].join('|')
```

该 ID 只用于 Workbench 前端联动，不写回导出的模拟数据。

### 98.2 Workbench 选中状态

`Workbench.vue` 新增：

```js
const selectedStateCurvePointId = ref('');

function selectStateCurvePoint(pointId) {
  selectedStateCurvePointId.value = pointId || '';
}
```

并传给：

- `TimelineGridPreview`
- `AnalysisPanel`

两者都通过 `select-state-curve-point` 事件回传选中 ID。

### 98.3 时间轴 marker

`TimelineGridPreview` 的 state marker 新增：

```html
data-state-point-id
role="button"
selected class
```

点击、Enter、Space 都会触发：

```js
emit('select-state-curve-point', marker.statePointId)
```

### 98.4 分析面板点明细

`AnalysisPanel` 的 state point row 新增：

```html
data-state-point-id
role="button"
selected class
```

点击、Enter、Space 都会触发：

```js
emit('select-state-curve-point', point.statePointId)
```

### 98.5 验证

扩展 Workbench 测试覆盖：

- 时间轴 applied marker 和分析面板 applied point 共享同一个 `data-state-point-id`。
- 点击候选 state point 后，候选明细高亮，applied 时间轴 marker 不高亮。
- 再点击 applied 时间轴 marker 后，marker 与对应分析面板点同步高亮。

阶段验收：

- `npm test -- --run src\__tests__\views\Workbench.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过。

下一阶段 5-8BT 应补状态点 layer / track 筛选或 selected-only 焦点模式。

## 99. 阶段 5-8BT：stateCurveLayerFilters shared UI state

阶段 5-8BT 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只把 Workbench 对 state layer 的可见性改为共享前端状态，让分析面板和时间轴消费同一套过滤条件。

### 99.1 Workbench 共享状态

`Workbench.vue` 新增：

```js
const stateCurveLayerFilters = ref({
  applied: true,
  candidate: true,
  sampled: false,
  placeholder: false
});

function updateStateCurveLayerFilter({ layerKey, visible }) {
  stateCurveLayerFilters.value = {
    ...stateCurveLayerFilters.value,
    [layerKey]: Boolean(visible)
  };
}
```

并传给：

- `TimelineGridPreview`
- `AnalysisPanel`

两者都通过 `update-state-curve-layer-filter` 回传 layer 开关变化。

### 99.2 AnalysisPanel 受控过滤

`AnalysisPanel` 新增 prop：

```js
stateCurveLayerFilters
```

状态曲线 layer 开关从内部 `v-model` 改为：

```html
:checked="isStateCurveLayerVisible(layer.key)"
@change="setStateCurveLayerVisible(layer.key, $event.target.checked)"
```

`stateCurveTrackRows` 继续只按可见 layer 生成 `visibleLayers` 和 `visiblePointRows`。这仍是 UI 派生结构，不写回 `stateCurves`。

### 99.3 TimelineGridPreview layer toggle

`TimelineGridPreview` 新增时间轴层开关：

```html
data-testid="workbench-timeline-state-layer-toggle"
```

时间轴只列出会渲染为 marker 的层：

```js
applied
sampled
placeholder
```

`candidate` 层仍由候选三值曲线和分析面板明细负责，不重复生成状态点 marker。

`createStateCurveTimelineMarkers()` 新增过滤条件：

```js
STATE_CURVE_TIMELINE_LAYER_KEYS.has(layer.key) &&
isStateCurveTimelineLayerVisible(layer.key) &&
(layer.pointCount ?? 0) > 0
```

### 99.4 默认值与语义

默认可见性保持：

- `applied = true`
- `candidate = true`
- `sampled = false`
- `placeholder = false`

因此默认末音样本仍会显示 applied 状态点；手动资源/敌人事件产生的 placeholder 状态点需要显式打开“占位”层后才会在时间轴显示。

### 99.5 验证

扩展 Workbench 测试覆盖：

- 时间轴“已用”开关关闭后，applied 状态 marker 消失，分析面板 applied layer 同步关闭。
- 从分析面板重新打开 applied 后，时间轴 marker 同步恢复。
- 单测挂载 `AnalysisPanel` 时模拟父组件回传 `stateCurveLayerFilters`，验证 sampled / placeholder 仍可被打开。
- 资源动作和敌人事件测试显式打开 placeholder 后，再验证 placeholder 状态 marker。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BU 应补状态点 track 筛选或 selected-only 焦点模式。

## 100. 阶段 5-8BU：stateCurveTrackFilters shared UI state

阶段 5-8BU 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只新增 Workbench 前端共享的 track 可见性状态。它和阶段 5-8BT 的 `stateCurveLayerFilters` 并列，用于在状态点数量增加后按三值轨道过滤展示。

### 100.1 Workbench 共享状态

`Workbench.vue` 新增：

```js
const stateCurveTrackFilters = ref({});

function updateStateCurveTrackFilter({ trackKey, visible }) {
  stateCurveTrackFilters.value = {
    ...stateCurveTrackFilters.value,
    [trackKey]: Boolean(visible)
  };
}
```

默认语义是“未显式关闭即显示”：

```js
effectiveStateCurveTrackFilters[trackKey] !== false
```

这样后续如果新增三值轨道或调试轨道，不会因为默认过滤表缺少 key 而被隐藏。

### 100.2 AnalysisPanel track controls

`AnalysisPanel` 新增 prop：

```js
stateCurveTrackFilters
```

并新增轨道开关：

```html
data-testid="workbench-state-curve-track-toggle"
```

轨道选项来自：

```js
threeValueCurveFramework.stateCurves.tracks[]
```

当前默认样本会显示：

- `enemyHpDamage`：6 点
- `enemyToughnessDamage`：5 点
- `selfEnergyChange`：5 点

`stateCurveTrackRows` 同时满足 layer 可见与 track 可见后才生成 `visibleLayers` 和 `visiblePointRows`。

### 100.3 TimelineGridPreview track controls

`TimelineGridPreview` 新增 prop：

```js
stateCurveTrackFilters
```

并新增时间轴轨道开关：

```html
data-testid="workbench-timeline-state-track-toggle"
```

时间轴轨道选项只统计会渲染为 marker 的层：

```js
applied
sampled
placeholder
```

因此默认末音样本时间轴只出现 `enemyHpDamage 1`，因为默认只有 applied HP 状态点会渲染为 marker；candidate HP / 韧性 / 能量点继续由候选三值曲线显示。

`createStateCurveTimelineMarkers()` 新增 track gate：

```js
isStateCurveTrackVisible(track.trackKey)
```

### 100.4 验证

扩展 Workbench 测试覆盖：

- 分析面板显示 3 个状态曲线 track toggle，点数为 `6 / 5 / 5`。
- 时间轴默认显示 `enemyHpDamage 1` track toggle。
- 从分析面板关闭 `enemyHpDamage` 后，可见状态点数从 `16` 降为 `10`，HP row 消失，时间轴状态 marker 消失。
- 从时间轴重新打开 `enemyHpDamage` 后，分析面板 HP track toggle 和时间轴 marker 同步恢复。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BV 应补 selected-only 焦点模式或状态点导航。

## 101. 阶段 5-8BV：stateCurveFocusMode selected-only UI state

阶段 5-8BV 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只新增 Workbench 前端共享的焦点模式。该模式叠加在 `stateCurveLayerFilters` 和 `stateCurveTrackFilters` 之后，用于快速把状态曲线视图收窄到当前选中的 state point。

### 101.1 Workbench 共享状态

`Workbench.vue` 新增：

```js
const stateCurveFocusMode = ref('all');

function updateStateCurveFocusMode(mode) {
  if (mode === 'selected' && !selectedStateCurvePointId.value) {
    return;
  }
  stateCurveFocusMode.value = mode === 'selected' ? 'selected' : 'all';
}
```

`selectStateCurvePoint('')` 会把焦点模式恢复为 `all`，避免无选中点时停留在空焦点。

### 101.2 AnalysisPanel focus controls

`AnalysisPanel` 新增 prop：

```js
stateCurveFocusMode
```

并新增分段按钮：

```html
data-testid="workbench-state-curve-focus-all"
data-testid="workbench-state-curve-focus-selected"
```

有效焦点模式：

```js
props.stateCurveFocusMode === 'selected' && props.selectedStateCurvePointId
  ? 'selected'
  : 'all'
```

因此未选中 state point 时，“选中”按钮不可用，且视图保持 `all`。

### 101.3 点明细过滤

`createStateCurveVisiblePointRows()` 新增 selected-only gate：

```js
!isStateCurveSelectedFocusActive.value ||
point.statePointId === props.selectedStateCurvePointId
```

进入 selected-only 后：

- `stateCurveVisiblePointCount` 按 `visiblePointRows.length` 计算。
- `stateCurveTrackRows` 会过滤掉不包含选中点的轨道。
- 轨道摘要和 layer pill 只保留包含选中点的可见层。

### 101.4 时间轴 marker 过滤

`TimelineGridPreview` 新增 prop：

```js
stateCurveFocusMode
```

`createStateCurveTimelineMarkers()` 新增 marker gate：

```js
!isStateCurveSelectedFocusActive.value ||
marker.statePointId === props.selectedStateCurvePointId
```

注意：时间轴仍只渲染 `applied / sampled / placeholder` 状态 marker。若当前选中点属于 `candidate` 层，分析面板可以聚焦该候选点，但时间轴不会额外生成 candidate state marker；candidate 仍由原候选三值曲线负责。

### 101.5 验证

扩展 Workbench 测试覆盖：

- 选中默认 applied HP 状态点后，“选中”按钮可用。
- 点击“选中”后，状态曲线可见点数从 `16` 降为 `1`。
- 点明细只剩当前 `data-state-point-id` 对应的 applied HP 点。
- 时间轴 marker 同步保持 1 个当前选中点。
- 点击“全部”后，可见点数恢复为 `16`，点明细恢复 16 行。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BW 应补状态点邻近导航或同帧三值点切换。

## 102. 阶段 5-8BW：stateCurveNavigationPointRows

阶段 5-8BW 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只新增 `AnalysisPanel` 内的状态点导航派生序列。该序列用于在当前 layer / track 过滤结果内做上一点 / 下一点切换。

### 102.1 派生层拆分

`AnalysisPanel` 将原本直接生成 `stateCurveTrackRows` 的逻辑拆成两层：

```js
stateCurveBaseTrackRows
stateCurveTrackRows
```

- `stateCurveBaseTrackRows`：只应用 layer / track 过滤，保留完整可导航点序列。
- `stateCurveTrackRows`：在 base rows 上再叠加 selected-only 焦点过滤，用于实际展示。

这样进入 `stateCurveFocusMode = selected` 后，界面可以只显示当前点，但导航仍能基于完整过滤序列跳到相邻点。

### 102.2 导航序列

新增：

```js
stateCurveNavigationPointRows
selectedStateCurveNavigationIndex
stateCurveNavigationSummary
```

`stateCurveNavigationPointRows` 来自：

```js
stateCurveBaseTrackRows.value.flatMap(track => track.visiblePointRows)
```

并通过 `compareStateCurvePointRows` 排序。

### 102.3 排序规则

`compareStateCurvePointRows()` 新增 `trackIndex` 排序项：

```js
frameIndex
timeMs
trackIndex
layerIndex
sequenceIndex
eventIndex
hitIndex
pointIndex
```

这让同一帧的 HP / 韧性 / 能量点顺序稳定，为下一阶段同帧三值切换做准备。

### 102.4 UI 控件

`AnalysisPanel` 状态曲线标题新增：

```html
data-testid="workbench-state-curve-nav-prev"
data-testid="workbench-state-curve-nav-next"
data-testid="workbench-state-curve-nav-position"
```

导航按钮通过：

```js
selectAdjacentStateCurvePoint(direction)
```

触发原有：

```js
emit('select-state-curve-point', nextPoint.statePointId)
```

不会改变 layer / track / focus 设置。

### 102.5 candidate 边界

若导航跳到 `candidate` 层 state point：

- `AnalysisPanel` 可以在 selected-only 模式下只显示该 candidate 点。
- `TimelineGridPreview` 仍不会生成 candidate state marker。
- 候选层继续由候选三值曲线和候选 marker 负责。

### 102.6 验证

扩展 Workbench 测试覆盖：

- 选中 applied HP 点并进入 selected-only 后，导航位置为 `1/16`。
- “上一点”禁用，“下一点”可用。
- 点击“下一点”后，位置变为 `2/16`，点明细切到第一条 candidate HP 点。
- 因为 candidate 不生成 state marker，时间轴状态 marker 数量变为 0。
- 点击“上一点”后回到 applied HP 点，时间轴状态 marker 恢复为 1。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BX 应补同帧三值点切换或状态点分组导航。

## 103. 阶段 5-8BX：stateCurveFrameGroupRows

阶段 5-8BX 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只在 `AnalysisPanel` 中新增同帧状态点分组派生字段和 UI。该能力用于在同一动作 / 同一帧 / 同一 hit 或 event 的 HP、韧性、能量状态点之间直接切换。

### 103.1 frameGroupKey

`createStateCurveVisiblePointRows()` 为每个前端点行新增：

```js
frameGroupKey
trackLabel
```

`frameGroupKey` 由以下字段组成：

```js
[
  point.actionId ?? point.eventType ?? 'point',
  point.frameIndex ?? point.timeMs ?? point.frameLabel ?? 'time',
  point.hitIndex ?? point.eventIndex ?? point.sequenceIndex ?? point.eventType ?? 'event'
].join('|')
```

该 key 只用于 Workbench 前端分组，不写回模拟结果。

### 103.2 分组选项

新增：

```js
selectedStateCurveNavigationPoint
selectedStateCurveFrameGroupRows
```

`selectedStateCurveFrameGroupRows` 从 `stateCurveNavigationPointRows` 中筛选与当前选中点 `frameGroupKey` 相同的点。由于 `stateCurveNavigationPointRows` 已经应用 layer / track 过滤，分组选项不会绕过用户当前隐藏的层或轨道。

### 103.3 UI 控件

状态曲线标题新增：

```html
data-testid="workbench-state-curve-frame-group-controls"
data-testid="workbench-state-curve-frame-group-option"
```

当同组点数大于 1 时显示。按钮上写入：

```html
data-state-point-id
data-track-key
data-layer-key
data-frame-group-key
```

点击按钮触发：

```js
emit('select-state-curve-point', point.statePointId)
```

### 103.4 显示文案

分组按钮显示：

```text
HP 候选 Δ2,500
韧性 候选 Δ7,000
能量 候选 Δ2,700
```

轨道短标签当前映射：

- `enemyHpDamage` -> `HP`
- `enemyToughnessDamage` -> `韧性`
- `selfEnergyChange` -> `能量`

### 103.5 DOM 标记

状态点明细行新增：

```html
data-track-key
```

用于测试和人工调试当前选中点所属三值轨道。

### 103.6 验证

扩展 Workbench 测试覆盖：

- 从 applied HP 点进入 selected-only 后，点击下一点切到第一条 candidate HP 点。
- 同帧分组按钮出现 3 个选项，轨道顺序为 `enemyHpDamage / enemyToughnessDamage / selfEnergyChange`。
- 点击韧性选项后，导航位置变为 `3/16`，点明细的 `data-track-key` 为 `enemyToughnessDamage`。
- 点击 HP 选项后，导航位置回到 `2/16`，选中点恢复为第一条 candidate HP 点。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BY 应把状态点导航与候选三值曲线帧热点联动。

## 104. 阶段 5-8BY：candidate frame hotspot to state point link

阶段 5-8BY 不修改 `threeValueCurveFramework.stateCurves` 的模拟结果结构，只把候选三值曲线的 frame hotspot / marker 与现有状态点导航联动起来。

### 104.1 共享 frame group helper

`createStateCurveFrameGroupKey()` 从 `AnalysisPanel.vue` 移到：

```js
src/features/workbench/stateCurvePointIdentity.js
```

现在导出：

```js
createStateCurvePointId()
createStateCurveFrameGroupKey()
```

`AnalysisPanel` 与 `TimelineGridPreview` 共用该 helper，避免两边对“同动作 / 同帧 / 同 hit”产生不同解释。

### 104.2 Candidate frame group 补充帧字段

`TimelineGridPreview.createCandidateValueFrameGroups()` 的 group 派生对象新增：

```js
displayFrameIndex
sourceFrameIndex
```

用于生成和 state point 一致的 `frameGroupKey`。优先使用 `displayFrameIndex`，回退到 `sourceFrameIndex / timeMs / frameLabel`。

### 104.3 热点点击联动

以下入口现在会在保留原候选帧摘要行为的同时，尝试选择对应状态点：

```js
selectCandidateFrameGroup(group)
selectCandidateFrameGroupByMarker(marker)
```

新增流程：

```js
selectStateCurvePointForCandidateFrame(frame)
findCandidateStateCurvePointForFrame(frame)
```

匹配条件：

- state track 未被 `stateCurveTrackFilters` 隐藏。
- `candidate` layer 未被 `stateCurveLayerFilters` 隐藏。
- layer 有点。
- `createStateCurveFrameGroupKey(point)` 与候选帧 group key 相同。

匹配成功后：

```js
emit('select-state-curve-point', point.statePointId)
```

### 104.4 选择策略

当前按 `threeValueCurveFramework.stateCurves.tracks[]` 顺序搜索。默认样本中顺序为：

1. `enemyHpDamage`
2. `enemyToughnessDamage`
3. `selfEnergyChange`

因此点击同帧候选热点会优先选中 HP candidate state point，再由 5-8BX 的同帧分组按钮切换到韧性或能量。

### 104.5 边界

- 该联动不会生成 candidate state marker；时间轴 candidate 仍由候选曲线 / marker / frame hotspot 负责。
- 若用户隐藏 candidate layer 或对应 track，候选帧热点仍会显示候选摘要，但不会强行选中隐藏的 state point。
- 匹配不到 state point 时不抛错，只保留原候选帧选中行为。

### 104.6 验证

扩展 Workbench 测试覆盖：

- 点击 hit1 的 candidate frame hotspot 后，候选帧摘要仍显示。
- 状态点导航位置同步变为 `2/16`。
- 第一条 candidate HP state point 的明细行同步选中。
- 同帧分组中的 HP candidate 按钮同步 active。

阶段验收：

- `npm run test -- --run`：通过。

下一阶段 5-8BZ 应补候选三值曲线 selected-frame scope 与状态点焦点模式联动。

## 105. 阶段 5-8BZ：candidate selected-frame scope 与 state focus 联动

阶段 5-8BZ 不修改模拟输出结构，只调整 Workbench 前端的派生状态和事件链，让候选三值曲线的 `selected-frame` 范围与状态点的 selected-only 焦点保持一致。

### 105.1 新增事件链

`TimelineGridPreview` 新增 emit：

```js
update-state-curve-focus-mode
```

`src/views/Workbench.vue` 接入：

```vue
@update-state-curve-focus-mode="updateStateCurveFocusMode"
```

因此候选三值曲线内部的范围按钮可以复用 Workbench 已有的状态点焦点状态：

```js
stateCurveFocusMode
selectedStateCurvePointId
```

### 105.2 Candidate scope -> state focus

`setCandidateDisplayScope(scope)` 现在有联动语义：

```js
setCandidateDisplayScope('selected-frame')
```

会先通过现有流程选中同帧 candidate state point：

```js
selectStateCurvePointForCandidateFrame(selectedCandidateFrameGroup.value)
```

匹配成功后再 emit：

```js
emit('update-state-curve-focus-mode', 'selected')
```

切回：

```js
setCandidateDisplayScope('all')
```

会 emit：

```js
emit('update-state-curve-focus-mode', 'all')
```

### 105.3 State focus -> candidate scope

`TimelineGridPreview` 新增 `watch()`，监听：

```js
props.stateCurveFocusMode
props.selectedStateCurvePointId
props.threeValueCurveFramework
props.stateCurveLayerFilters
props.stateCurveTrackFilters
candidateSeriesVisibility
candidateActorFilter
candidateActionFilter
```

当 `stateCurveFocusMode = selected` 且选中点属于 `candidate` layer 时：

1. 通过 `findStateCurvePointById(pointId)` 在当前可见 state track / layer 中找到选中 state point。
2. 用 `createStateCurveFrameGroupKey(point)` 与当前可见候选 series 点匹配。
3. 匹配到同动作 / 同帧 / 同 hit 后，设置：

```js
selectedCandidateFrameGroupId = frameGroupId
candidateDisplayScope = 'selected-frame'
```

当状态点焦点切回 `all`，或 selected-only 选中点不是 `candidate` layer 时：

```js
candidateDisplayScope = 'all'
```

### 105.4 可见性边界

联动尊重当前过滤：

- candidate series visibility。
- candidate actor filter。
- candidate action filter。
- state layer filter。
- state track filter。

若用户主动隐藏对应 candidate series、action、actor、state layer 或 state track，联动不会强行显示隐藏内容。

### 105.5 与数据结构的关系

本阶段没有新增或修改以下数据：

```js
candidateValueSeries.chart
threeValueCurveFramework.stateCurves
actionResultTimeline
```

它只新增 Workbench 前端派生关系：

```txt
candidate selected-frame scope <-> stateCurveFocusMode(selected/all)
```

candidate state point 仍不作为时间轴 state marker 渲染，仍由候选曲线 / marker / frame hotspot 负责显示。

### 105.6 验证

扩展 Workbench 测试覆盖：

- 状态点导航从 applied 点移动到第一个 candidate HP 点时，候选 scope 自动变为 `selected-frame`。
- 同帧候选 marker 从 15 个收束为 3 个，frame hotspot 从 5 个收束为 1 个。
- 状态点焦点回到 applied 或 `all` 时，候选 scope 自动回到 `全部`。
- 点击候选 scope 的 `选中帧` 后，分析面板状态点焦点同步进入 selected-only，显示 1 个状态点。
- 点击候选 scope 的 `全部` 后，分析面板状态点焦点同步回到 all，显示 16 个状态点。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js src/__tests__/features/TimelineGridPreview.test.js`：通过。
- `npm run test -- --run`：通过。

下一阶段 5-8CA 方向调整为生成层 / 运行时层 / UI 层收束。

## 106. 阶段 5-8CA 路线收束：标准生成层合同

蓝色星原仍在测试阶段，平衡数值、最终倍率和公式细节可能继续调整；后续不再把最终数值考据作为当前主线阻塞项。现有 evidence / candidate / runtime sample 继续保留，但应折叠成运行时可消费的标准生成层输入。

### 106.1 目标合同

下一阶段优先定义最小稳定合同，形态围绕：

```txt
Action -> Hit -> ThreeValueDelta
```

每个三值 delta 至少需要能表达：

```js
{
  actionId,
  hitIndex,
  frame,
  timeMs,
  trackKey,
  layerKey,
  hpDelta,
  toughnessDelta,
  energyDelta,
  sourceKind,
  sourceIds,
  confidence
}
```

字段名可随实现微调，但语义应保持稳定：生成层负责归一化和来源标注，运行时层负责消费，UI 层负责展示。

### 106.2 分层边界

- 生成层读取 `candidateValueSeries.chart`、`threeValueCurveFramework.stateCurves`、`actionResultTimeline[].sourceEvidence`、`metadata.runtimeSampleCaptures` 等现有来源。
- 运行时层不继续追公式证据，只消费标准合同并输出 `simLog`、`stateCurves`、资源曲线和统计摘要。
- UI 层不再把 evidence 矩阵作为主路径，优先补资源监控、模拟日志、详情弹层和贡献拆分。
- evidence 层继续保留，用于解释 source / confidence 和后续替换真实公式。

### 106.3 当前阶段约束

5-8CA 允许新增生成层派生字段或内部 projection 字段，但暂不要求修改项目保存 schema。若后续标准合同需要落入项目文件，必须另开迁移记录并补导入导出兼容测试。

## 107. 阶段 5-8BZ2：candidate frame track focus UI state

阶段 5-8BZ2 是 5-8BZ selected-frame / state focus 联动后的 UI 收口，不改变模拟输出结构，也不改变项目保存 schema。

### 107.1 Track 与 candidate series 映射

`TimelineGridPreview` 新增两组前端常量：

```js
STATE_TRACK_TO_CANDIDATE_SERIES_KEY
CANDIDATE_SERIES_TO_STATE_TRACK_KEY
```

当前映射为：

```js
enemyHpDamage -> hpDamageFormulaParamCandidate
enemyToughnessDamage -> toughnessDamageCandidate
selfEnergyChange -> selfEnergyCandidate
```

该映射只用于 Workbench 候选层高亮，不作为公式或运行时合同。

### 107.2 选中 state point 派生候选焦点

新增派生状态：

```js
selectedStateCurvePoint
selectedCandidateFocusSeriesKey
```

当选中点属于 `candidate` layer 时，按 `trackKey` 找到对应候选 series；否则焦点为空。

### 107.3 DOM 测试属性

以下元素新增测试/调试属性：

```html
data-state-track-key
data-track-focused
```

覆盖位置：

- `workbench-candidate-value-frame-detail-row`
- `workbench-timeline-candidate-value-marker`
- `workbench-timeline-candidate-value-curve`

当同帧状态点从 HP 切到韧性或能量时，候选详情行、marker 和曲线的 `data-track-focused` 会同步转移到对应 series。

### 107.4 样式

新增 `track-focused` class：

- 候选帧详情行：边框、背景和左侧 inset 线高亮。
- 候选 marker：尺寸、边框和外发光增强。
- 候选曲线：线宽和不透明度增强。

### 107.5 边界

- 不新增 candidate state marker。
- 不改变 `candidateValueSeries.chart`。
- 不改变 `threeValueCurveFramework.stateCurves`。
- 不改变 `actionResultTimeline`。
- candidate element 对比区尚未做列级焦点。

### 107.6 验证

扩展 Workbench 测试覆盖：

- 状态点导航到 hit1 candidate HP 时，HP 详情行、HP marker、HP 曲线 `data-track-focused = true`。
- 切换同帧韧性状态点后，焦点转移到 `toughnessDamageCandidate`，HP 曲线 `data-track-focused = false`。
- 回到 applied 点后，不再存在 focused 候选详情行。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js src/__tests__/features/TimelineGridPreview.test.js`：通过。
- `npm run test -- --run`：通过。

下一阶段仍为 5-8CA：落地标准生成层合同最小版本。

## 108. 阶段 5-8CA：threeValueGenerationLayer 标准生成层合同

阶段 5-8CA 在 `simulationResult` 顶层新增内部 projection：

```js
threeValueGenerationLayer
```

该结构是运行时和 UI 后续消费的标准生成层输入，不是项目保存 schema；当前不需要导入导出迁移。

### 108.1 顶层结构

```js
{
  schemaVersion: 1,
  sourceKind: 'azpr-standard-three-value-generation-layer',
  status: 'standard-three-value-generation-layer-ready',
  contract: {
    name: 'Action -> Hit -> ThreeValueDelta',
    version: 1,
    frameRate: 60,
    frameMs: 16.666667,
    deltaFields: ['hpDelta', 'toughnessDelta', 'energyDelta'],
    requiredDeltaFields: [
      'actionId',
      'hitKey',
      'frameIndex',
      'timeMs',
      'trackKey',
      'layerKey',
      'delta',
      'sourceKind',
      'sourceIds',
      'confidence'
    ]
  },
  inputSources: [
    'threeValueCurveFramework.stateCurves.applied',
    'threeValueCurveFramework.stateCurves.candidate',
    'threeValueCurveFramework.stateCurves.sampled',
    'threeValueCurveFramework.stateCurves.placeholder'
  ],
  actions: [],
  deltas: [],
  summary: {},
  applied: false
}
```

### 108.2 ThreeValueDelta

`threeValueGenerationLayer.deltas[]` 是扁平运行时输入。每条 delta 当前包含：

```js
{
  id,
  actionId,
  actionName,
  actionType,
  actorId,
  actorName,
  hitKey,
  hitIndex,
  hitSkillId,
  frameIndex,
  frameLabel,
  timeMs,
  trackKey,
  trackLabel,
  layerKey,
  layerLabel,
  valueUnit,
  delta,
  hpDelta,
  toughnessDelta,
  energyDelta,
  sourceKind,
  sourceIds,
  confidence,
  sourceStatus,
  resultStatus,
  candidateCount,
  sequenceIndex,
  applied,
  replaceable
}
```

`hpDelta / toughnessDelta / energyDelta` 中只有当前 `trackKey` 对应字段有值，其他字段为 `null`。

### 108.3 Action / Hit 分组

`threeValueGenerationLayer.actions[]` 按动作聚合：

```js
{
  actionId,
  actionName,
  actionType,
  actorId,
  actorName,
  startMs,
  hitCount,
  deltaCount,
  hits: []
}
```

`hits[]` 按同一动作内的 `hitKey + frameIndex + timeMs` 聚合：

```js
{
  hitKey,
  hitIndex,
  hitSkillId,
  frameIndex,
  frameLabel,
  timeMs,
  layerKeys,
  trackKeys,
  deltaCount,
  deltas
}
```

这样同一 hit 的 HP / 韧性 / 能量候选可以作为一组输入被运行时或详情面板消费。

### 108.4 Summary

`summary.threeValueGenerationLayerSummary` 指向 `threeValueGenerationLayer.summary`，字段包括：

```js
{
  contractName: 'Action -> Hit -> ThreeValueDelta',
  actionCount,
  actionWithDeltaCount,
  hitCount,
  deltaCount,
  trackCount,
  appliedDeltaCount,
  candidateDeltaCount,
  sampledDeltaCount,
  placeholderDeltaCount,
  replaceableDeltaCount,
  frameMin,
  frameMax,
  applied: false
}
```

Workbench 分析面板通过该 summary 显示 `生成合同` 摘要。

### 108.5 验证

当前测试覆盖：

- 默认末音样例：`deltaCount = 16`，`hitCount = 6`，`appliedDeltaCount = 1`，`candidateDeltaCount = 15`。
- 默认末音 hit1：同帧聚合 3 条 candidate delta，分别为 HP `2500`、韧性 `7000`、能量 `2700`。
- 寒悠悠普攻样例：`deltaCount = 13`，`hitCount = 5`，`candidateDeltaCount = 12`，召唤目标候选也进入合同。
- RecoverSP 离线样本：`sampledDeltaCount = 1`，采样 delta 为 `selfEnergyChange / sampled / energyDelta = 0.3375`，并保留 `captureSessionId` 与 `elementConfigId`。
- Workbench 渲染 `生成合同 1动作/6命中 · Delta 16 · 候选 15 · 已用 1`。

阶段验收：

- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/views/Workbench.test.js`：通过。

下一阶段 5-8CB 应让运行时投影优先消费该标准合同，并保持现有 Workbench 可视化不倒退。

## 109. 阶段 5-8CB：threeValueRuntimeProjection 消费生成层合同

阶段 5-8CB 在 `simulationResult` 顶层新增内部 projection：

```js
threeValueRuntimeProjection
```

该结构是运行时消费层结果，不是项目保存 schema；当前不需要导入导出迁移。它的输入来源固定为：

```js
threeValueGenerationLayer.deltas[].applied === true
```

也就是说，`candidate / sampled / placeholder` delta 仍保留在生成层作为可替换来源和诊断依据，默认不进入运行时累计。

### 109.1 顶层结构

```js
{
  schemaVersion: 1,
  sourceKind: 'azpr-runtime-projection-from-three-value-generation-layer',
  status,
  inputContractName: 'Action -> Hit -> ThreeValueDelta',
  appliedOnly: true,
  enemyStateCurve,
  selfEnergyCurveByActor,
  simLog,
  summary,
  applied: true
}
```

### 109.2 enemyStateCurve

`enemyStateCurve` 当前聚合 `enemyHpDamage` 和 `enemyToughnessDamage` 的 applied delta：

```js
{
  sourceKind: 'three-value-generation-layer-applied-enemy-deltas',
  status,
  pointCount,
  frameMin,
  frameMax,
  hpDelta,
  toughnessDelta,
  points,
  applied: true
}
```

`points[]` 是 applied delta 的运行时点位，保留 `sourceDeltaId / actionId / hitKey / frameIndex / timeMs / trackKey / layerKey / hpDelta / toughnessDelta / energyDelta / confidence / sourceIds` 等字段，供后续敌人状态曲线和详情弹层消费。

### 109.3 selfEnergyCurveByActor

`selfEnergyCurveByActor[]` 按项目中的 actor 顺序输出，即使某个角色没有能量变化也保留 0 值：

```js
{
  actorId,
  actorName,
  resource: 'sp',
  delta,
  pointCount,
  points,
  applied: true
}
```

这保持了 `summary.selfEnergyDeltaByActor` 的旧输出形状，同时给后续资源监控曲线留下逐点数据。

### 109.4 simLog

`simLog[]` 当前是一条 applied delta 一条日志的最小版：

```js
{
  eventType: 'THREE_VALUE_DELTA_APPLIED',
  sequenceIndex,
  sourceDeltaId,
  timeMs,
  frameIndex,
  frameLabel,
  actionId,
  actionName,
  actorId,
  actorName,
  hitKey,
  hitIndex,
  trackKey,
  layerKey,
  delta,
  hpDelta,
  toughnessDelta,
  energyDelta,
  confidence,
  applied: true
}
```

后续 UI 层应直接消费该日志，而不是再回头读取 evidence 或候选矩阵。

### 109.5 Summary 与兼容字段

`summary.threeValueRuntimeProjectionSummary` 指向 `threeValueRuntimeProjection.summary`：

```js
{
  inputContractName,
  inputDeltaCount,
  appliedDeltaCount,
  enemyHpDelta,
  enemyToughnessDelta,
  selfEnergyDelta,
  selfEnergyActorCount,
  enemyStatePointCount,
  selfEnergyPointCount,
  simLogCount,
  source: 'threeValueGenerationLayer.applied-deltas',
  appliedOnly: true,
  applied: true
}
```

以下既有 summary 字段现在从 `threeValueRuntimeProjection` 派生：

```js
summary.totalRawDamage
summary.totalProjectedToughnessDamage
summary.totalSelfEnergyDelta
summary.selfEnergyDeltaByActor
```

这让旧 Workbench 指标保持可用，同时把真实运行时来源迁移到标准合同消费层。

### 109.6 验证

当前测试覆盖：

- 默认末音样例：运行时投影 `inputDeltaCount = 16`、`appliedDeltaCount = 1`、`enemyHpDelta = 12461`、`selfEnergyDelta = 0`、`simLogCount = 1`。
- RecoverSP 离线样本：生成层存在 sampled delta，但运行时投影仍只消费 applied delta。
- 寒悠悠 SP 技能样例：运行时投影包含 1 个 self energy point，寒悠悠自身能量变化等于技能 SP 消耗，队友保持 0。
- Workbench 渲染 `运行投影 HP 12,461 · 韧性 0 · 能量 0 · 日志 1`。

阶段验收：

- `npm run test -- --run`：通过，13 个测试文件、109 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CC 应围绕 `threeValueRuntimeProjection` 补 Endaxis 式资源监控、模拟日志和三值详情弹层最小骨架。

## 110. 阶段 5-8CC：Workbench 消费 threeValueRuntimeProjection

阶段 5-8CC 不修改项目保存 schema，也不修改 `threeValueRuntimeProjection` 的模拟结果结构。本阶段新增的是 Workbench UI 消费关系：

```vue
<ResourceMonitorPanel
  :runtime-projection="simulationResult.threeValueRuntimeProjection"
/>

<EventLogPanel
  :runtime-projection="simulationResult.threeValueRuntimeProjection"
/>
```

### 110.1 ResourceMonitorPanel

`ResourceMonitorPanel` 新增 prop：

```js
runtimeProjection
```

新增前端派生：

```js
runtimeSummary = runtimeProjection.summary
runtimeEnemyState = runtimeProjection.enemyStateCurve
runtimeActorEnergyRows = runtimeProjection.selfEnergyCurveByActor
```

新增测试入口：

```html
data-testid="workbench-runtime-resource-monitor"
data-testid="workbench-runtime-enemy-hp-delta"
data-testid="workbench-runtime-enemy-toughness-delta"
data-testid="workbench-runtime-sim-log-count"
data-testid="workbench-runtime-energy-list"
data-testid="workbench-runtime-energy-actor-row"
```

该面板仍保留原有 `resourceTimeline` 事件列表和 `workbench-resource-event-count / workbench-resource-sp-total / workbench-resource-empty` 测试入口。

### 110.2 EventLogPanel

`EventLogPanel` 新增 prop：

```js
runtimeProjection
```

新增前端派生：

```js
runtimeSimLogRows = runtimeProjection.simLog
selectedRuntimeLogIndex
selectedRuntimeLog
```

新增测试入口：

```html
data-testid="workbench-runtime-sim-log"
data-testid="workbench-runtime-sim-log-row"
data-testid="workbench-runtime-sim-log-detail"
```

`runtimeSimLogRows[]` 当前直接消费 5-8CB 的 `simLog[]`。点击或键盘选中一条日志后，详情区显示：

```js
actionName / actionId
hitKey
formatRuntimeDelta(row)
sourceDeltaId
```

### 110.3 验证

当前测试覆盖：

- 默认末音样例显示运行资源监控入口、敌人 HP `12,461`、敌人韧性 `0`、`1 日志`。
- 默认末音样例显示模拟日志入口，日志行文本包含 `普通攻击 · HP 12,461`。
- 默认末音样例的模拟日志详情包含 `action-0001|applied-frame-0-point-0`。
- 切换到有 SP 消耗的技能后，运行时日志数量变为 `2 日志`，角色能量行和模拟日志都包含 `SP -{spCost}`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、35 条测试。
- `npm run test -- --run`：通过，13 个测试文件、109 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CD 应把 runtime sim log 详情升级为可筛选的三值详情弹层或右侧详情面板，并开始接贡献拆分骨架。

## 111. 阶段 5-8CD：runtime sim log 筛选与详情派生

阶段 5-8CD 不修改项目保存 schema。本阶段包含一个 simulation projection 字段增强和一组 Workbench UI 派生字段。

### 111.1 Applied state point 来源增强

`createAppliedStateCurveLayer()` 生成的 applied point 新增字段：

```js
{
  actionType,
  targetId,
  targetName,
  skillId,
  elementConfigIds,
  sourceStatus
}
```

其中 `elementConfigIds` 从 `result.sourceEvidence` 中的 `matchedElementConfigIds / logicElementIds / candidates[].elementConfigId` 归并。该字段会被 `threeValueGenerationLayer.deltas[].sourceIds.elementConfigIds` 继承，再被 runtime point 的 `sourceIds` 暴露给 UI。

### 111.2 EventLogPanel 筛选状态

`EventLogPanel` 新增前端状态：

```js
runtimeTrackFilter // all | enemyHpDamage | enemyToughnessDamage | selfEnergyChange
runtimeActorFilter // all | actorId | system
runtimeActionFilter // all | actionId | system
selectedRuntimeLogIndex
```

新增派生：

```js
runtimePointByDeltaId
runtimeTrackFilterOptions
runtimeActorFilterOptions
runtimeActionFilterOptions
filteredRuntimeSimLogRows
selectedRuntimeLog
selectedRuntimeLogPoint
selectedRuntimeContributionRows
selectedRuntimeSourceRows
```

这些派生只消费：

```js
runtimeProjection.simLog
runtimeProjection.enemyStateCurve.points
runtimeProjection.selfEnergyCurveByActor[].points
```

不会回退读取 evidence 矩阵。

### 111.3 UI 测试入口

新增测试入口：

```html
data-testid="workbench-runtime-sim-log-filter-count"
data-testid="workbench-runtime-sim-log-filters"
data-testid="workbench-runtime-sim-log-track-filter"
data-testid="workbench-runtime-sim-log-actor-filter"
data-testid="workbench-runtime-sim-log-action-filter"
data-testid="workbench-runtime-sim-log-empty"
data-testid="workbench-runtime-sim-log-contribution"
data-testid="workbench-runtime-sim-log-contribution-row"
data-testid="workbench-runtime-sim-log-source"
data-testid="workbench-runtime-sim-log-source-row"
```

### 111.4 验证

当前测试覆盖：

- 默认末音样例的 runtime sim log 过滤计数为 `1/1`。
- 默认末音样例的 track filter 文案为 `全部1 / HP1 / 韧性0 / 能量0`。
- 默认末音样例的贡献详情为 `敌人 HP 12,461 / 敌人韧性 0 / 自身能量 0`。
- 默认末音样例的来源详情包含 `Skill 10900101` 与 `Element 109001081`。
- 切换到有 SP 消耗的技能后，点击 `selfEnergyChange` track filter，日志从 `2/2` 过滤为 `1/2`，详情贡献显示 `自身能量 -{spCost}`，来源详情包含该技能 ID。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、35 条测试。
- `npm run test -- --run`：通过，13 个测试文件、109 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CE 应把 runtime sim log 选中项与时间轴 / 状态点焦点联动，或优先补运行时资源监控的 HP / 韧性 / 能量多曲线图。

## 112. 阶段 5-8CE：runtime sim log 状态点联动

阶段 5-8CE 不修改项目保存 schema。本阶段只增强 simulation projection 字段，并新增 Workbench UI 事件联动。

### 112.1 Generation / runtime projection 字段

`threeValueGenerationLayer.deltas[]` 新增：

```js
{
  stateCurveSequenceIndex,
}
```

语义：保留源 `threeValueCurveFramework.stateCurves` 点在生成 `stateCurvePointId` 时使用的序号。它与 runtime log 的显示序号不同，后者可能按 applied delta 全局或按角色曲线重排。

`threeValueRuntimeProjection.simLog[]` 与 runtime point 新增：

```js
{
  stateCurveSequenceIndex,
}
```

该字段从 generation delta 继承，用于 UI 重新生成同一个 `stateCurvePointId`：

```js
createStateCurvePointId({
  trackKey,
  layerKey,
  point: {
    actionId,
    frameIndex,
    sequenceIndex: stateCurveSequenceIndex,
  },
  pointIndex: stateCurveSequenceIndex,
})
```

### 112.2 EventLogPanel 联动事件

`EventLogPanel` 新增事件：

```js
emit('select-runtime-state-point', stateCurvePointId)
```

触发时机：

- 点击 runtime sim log 行。
- 对 runtime sim log 行按 Enter。
- 对 runtime sim log 行按 Space。

新增派生：

```js
selectedRuntimeStatePointId
```

新增测试入口：

```html
data-testid="workbench-runtime-sim-log-state-point"
```

### 112.3 Workbench 焦点行为

`Workbench` 新增处理函数：

```js
selectRuntimeStatePoint(pointId)
```

行为：

- 复用 `selectStateCurvePoint(pointId)` 更新全局 `selectedStateCurvePointId`。
- 当 `pointId` 非空时，把 `stateCurveFocusMode` 切到 `selected`。
- 时间轴 state marker 和分析面板状态曲线继续消费同一个选中状态，不新增第二套日志专用焦点状态。

### 112.4 验证

当前测试覆盖：

- runtime sim log 详情中的 `状态点` 与时间轴 applied state marker 的 `data-state-point-id` 一致。
- 点击 runtime sim log 行后，状态曲线焦点按钮切到 `选中`。
- 点击 runtime sim log 行后，状态曲线可见点数从 `16` 收窄为 `1`。
- 点击 runtime sim log 行后，对应时间轴 state marker 包含 `selected` 类。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、36 条测试。
- `npm run test -- --run`：通过，13 个测试文件、110 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CF 应把 `ResourceMonitorPanel` 升级为 HP / 韧性 / 自身能量多曲线图，并复用本阶段建立的状态点焦点链路。

## 113. 阶段 5-8CF：runtime resource multi-curve

阶段 5-8CF 不修改项目保存 schema。本阶段新增 Workbench UI 派生结构和共享状态点 ID helper。

### 113.1 共享 runtime 状态点 ID

`src/features/workbench/stateCurvePointIdentity.js` 新增导出：

```js
createRuntimeStateCurvePointId(row, point)
```

输入可以是 `threeValueRuntimeProjection.simLog[]` 行，也可以是 runtime point。函数会按以下优先级恢复源状态曲线序号：

```js
row.stateCurveSequenceIndex
point.stateCurveSequenceIndex
hitKey 中的 -point-{index}
point.sequenceIndex
row.sequenceIndex
0
```

然后复用 `createStateCurvePointId()` 生成同一个 `stateCurvePointId`。`EventLogPanel` 与 `ResourceMonitorPanel` 都应使用该 helper，不要各自拼接 ID。

### 113.2 ResourceMonitorPanel 新增 props / event

`ResourceMonitorPanel` 新增输入：

```js
selectedStateCurvePointId: string
```

新增事件：

```js
emit('select-runtime-state-point', stateCurvePointId)
```

`Workbench` 将该事件接回现有 `selectRuntimeStatePoint()`，继续复用全局 `selectedStateCurvePointId` 和 `stateCurveFocusMode`。

### 113.3 Runtime resource curve 派生结构

`ResourceMonitorPanel` 从 projection 派生曲线序列，不写回 simulation result：

```js
runtimeCurveSourceSeries[]
runtimeCurveDomain
runtimeCurveSeries[]
runtimeCurveZeroY
```

当前序列：

```js
enemy-hp          // trackKey: enemyHpDamage, valueField: hpDelta
enemy-toughness   // trackKey: enemyToughnessDamage, valueField: toughnessDelta
self-energy-*     // trackKey: selfEnergyChange, valueField: energyDelta, per actor
```

每个曲线点包含：

```js
{
  delta,
  cumulative,
  statePointId,
  frameIndex,
  frameLabel,
  x,
  y
}
```

`cumulative` 是 UI 派生累计变化量，不代表敌人剩余 HP / 剩余韧性 / 角色当前能量。

### 113.4 新增测试入口

```html
data-testid="workbench-runtime-resource-chart"
data-testid="workbench-runtime-resource-chart-line"
data-testid="workbench-runtime-resource-chart-point"
data-testid="workbench-runtime-resource-chart-series"
```

曲线点暴露：

```html
data-series-key
data-track-key
data-actor-id
data-frame-label
data-value
data-delta
data-state-point-id
data-selected
```

### 113.5 验证

当前测试覆盖：

- 默认末音样例中，runtime resource chart 存在。
- legend 包含 `enemy-hp / enemy-toughness / self-energy-*` 序列。
- 默认 HP 曲线点的 `data-value` 为 `12461`，且 `data-state-point-id` 与 runtime sim log 的状态点一致。
- 点击曲线点后，状态曲线焦点切到 `选中`，对应时间轴 marker selected。
- 切换到有 SP 消耗的技能后，曲线点包含 `selfEnergyChange`，且 `data-delta` 等于 `-spCost`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、37 条测试。
- `npm run test -- --run`：通过，13 个测试文件、111 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CG 应建立统一的运行时三值选中详情入口，让 runtime sim log、资源曲线点、状态曲线点共享同一份 selected point 详情。

## 114. 阶段 5-8CG：runtime selected detail

阶段 5-8CG 不修改项目保存 schema。本阶段新增 Workbench UI 派生结构和一个详情展示组件。

### 114.1 统一详情派生

新增文件：

```text
src/features/workbench/runtimeSelectedDetail.js
```

主要导出：

```js
createRuntimeSelectedDetail({
  runtimeProjection,
  selectedStateCurvePointId,
})
```

返回值为 `null` 或详情对象：

```js
{
  statePointId,
  sourceDeltaId,
  actionId,
  actionName,
  actorId,
  actorName,
  hitKey,
  hitIndex,
  frameIndex,
  frameLabel,
  timeMs,
  trackKey,
  trackLabel,
  layerKey,
  valueUnit,
  delta,
  cumulative,
  hpDelta,
  toughnessDelta,
  energyDelta,
  status,
  confidence,
  sourceIds,
  contributionRows,
  sourceRows,
  simLogRow,
  point,
}
```

派生规则：

- 只从 `threeValueRuntimeProjection` 读取 applied runtime point 和 `simLog`。
- 使用 `createRuntimeStateCurvePointId()` 匹配 `selectedStateCurvePointId`。
- `delta / cumulative` 按运行时序列重新累计，其中 HP、韧性按敌人曲线累计，能量按角色 SP 曲线累计。
- 不从 evidence 矩阵回读，不写回 simulation result。

### 114.2 新增详情面板

新增组件：

```text
src/features/workbench/RuntimeSelectedDetailPanel.vue
```

输入：

```js
detail: Object | null
```

新增测试入口：

```html
data-testid="workbench-runtime-selected-detail"
data-testid="workbench-runtime-selected-detail-action"
data-testid="workbench-runtime-selected-detail-frame"
data-testid="workbench-runtime-selected-detail-track"
data-testid="workbench-runtime-selected-detail-status"
data-testid="workbench-runtime-selected-detail-delta"
data-testid="workbench-runtime-selected-detail-cumulative"
data-testid="workbench-runtime-selected-detail-contribution-row"
data-testid="workbench-runtime-selected-detail-source-delta"
data-testid="workbench-runtime-selected-detail-state-point"
data-testid="workbench-runtime-selected-detail-source-row"
```

`Workbench` 新增：

```js
runtimeSelectedDetail = computed(() =>
  createRuntimeSelectedDetail({
    runtimeProjection: simulationResult.value.threeValueRuntimeProjection,
    selectedStateCurvePointId: selectedStateCurvePointId.value,
  })
)
```

### 114.3 验证

当前测试覆盖：

- 点击 runtime sim log 行后，统一详情显示同一个状态点 ID、动作、delta、累计、贡献槽位和来源 element。
- 点击 runtime resource chart point 后，统一详情状态点 ID 与曲线点一致，HP 贡献槽激活。
- 点击 applied state curve point 后，统一详情状态点 ID 与状态曲线点一致，来源 delta 与 Skill 来源可见。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CH 应把全局 `selectedStateCurvePointId` 反向同步到 runtime sim log，让从资源曲线或状态曲线选中的点也能高亮对应日志行。

## 115. 阶段 5-8CH：runtime sim log selected sync

阶段 5-8CH 不修改项目保存 schema。本阶段只新增 Workbench UI prop、DOM 标记和筛选提示状态。

### 115.1 EventLogPanel 新增输入

`EventLogPanel` 新增：

```js
selectedStateCurvePointId: string
```

`Workbench` 将全局 `selectedStateCurvePointId` 传入 `EventLogPanel`。

### 115.2 日志行状态点标记

runtime sim log 行新增：

```html
data-state-point-id
```

行选中判断变为：

```js
isRuntimeLogRowSelected(row, index)
```

规则：

- 如果存在外部 `selectedStateCurvePointId`，优先比较日志行 `statePointId`。
- 如果没有外部选中点，保留原来的 `selectedRuntimeLogIndex === index` 行为。

当外部选中点在当前筛选结果内时：

```js
syncSelectedRuntimeLogIndexFromStatePoint(filteredRuntimeSimLogRows)
```

会把内部 `selectedRuntimeLogIndex` 同步到对应行。

### 115.3 筛选隐藏提示

新增派生：

```js
selectedRuntimeLogFilteredOut
```

条件：

- `selectedStateCurvePointId` 对应某条 runtime sim log；
- 但该日志行不在当前 `filteredRuntimeSimLogRows` 内。

新增测试入口：

```html
data-testid="workbench-runtime-sim-log-selection-filtered"
```

文案：

```text
选中三值点不在当前日志筛选内
```

该提示不重置 HP / 韧性 / 能量、actor、action 筛选。

### 115.4 验证

当前测试覆盖：

- 从 runtime resource chart point 选中 HP 点后，对应 runtime sim log 行 `data-selected="true"`。
- 从 applied state curve point 选中 HP 点后，对应 runtime sim log 行 `data-selected="true"`。
- 在 runtime sim log 筛选为 `selfEnergyChange` 时，从资源曲线选中 HP 点，筛选计数仍为 `1/2`，并显示隐藏提示。
- 切回 `全部` 筛选后，HP 日志行恢复高亮。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CI 应让 `EventLogPanel` 的内嵌三值详情消费 `RuntimeSelectedDetail` 派生结果，减少日志详情和右侧详情之间的重复逻辑。

## 116. 阶段 5-8CI：EventLogPanel detail consumes RuntimeSelectedDetail

阶段 5-8CI 不修改项目保存 schema。本阶段只新增 Workbench UI prop 和详情数据源标记。

### 116.1 EventLogPanel 新增输入

`EventLogPanel` 新增：

```js
runtimeSelectedDetail: Object | null
```

`Workbench` 将已有：

```js
runtimeSelectedDetail
```

传入 `EventLogPanel`。

### 116.2 日志详情数据源

runtime sim log 内嵌详情新增：

```html
data-detail-source="runtime-selected-detail | runtime-log-fallback"
```

规则：

- 当 `runtimeSelectedDetail.statePointId === selectedRuntimeStatePointId` 时，使用 `runtime-selected-detail`。
- 否则使用 `runtime-log-fallback`。

优先来自统一详情的字段：

```js
actionName / actionId
hitKey
trackLabel / trackKey
actorName / actorId
status
sourceDeltaId
statePointId
contributionRows
sourceRows
```

fallback 仍使用当前 `selectedRuntimeLog` 和 `selectedRuntimeLogPoint`。

### 116.3 验证

当前测试覆盖：

- 默认初始状态下，日志详情为 `data-detail-source="runtime-log-fallback"`。
- 点击 runtime sim log 行后，日志详情切到 `data-detail-source="runtime-selected-detail"`。
- 点击 runtime resource chart point 后，日志详情也使用 `runtime-selected-detail`。
- SP 技能场景中，筛选隐藏 HP 点再切回 `全部` 后，目标 HP 日志高亮，日志详情使用 `runtime-selected-detail`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CJ 应给 runtime sim log 的“选中点不在当前筛选内”提示增加一键显示当前选中日志的操作。

## 117. 阶段 5-8CJ：runtime sim log show selected action

阶段 5-8CJ 不修改项目保存 schema。本阶段只新增 Workbench UI 操作和筛选状态调整函数。

### 117.1 EventLogPanel 新增操作

在 `selectedRuntimeLogFilteredOut` 为 `true` 时，提示区新增按钮：

```html
data-testid="workbench-runtime-sim-log-show-selected"
```

按钮文案：

```text
显示日志
```

点击后调用：

```js
showSelectedRuntimeLog()
```

### 117.2 筛选调整规则

`showSelectedRuntimeLog()` 查找当前 `selectedStateCurvePointId` 对应的 runtime sim log 行。

调整规则：

- `runtimeTrackFilter` 为 `all` 或已等于目标 `trackKey` 时不改；否则改为目标 `trackKey`。
- `runtimeActorFilter` 为 `all` 或已等于目标 `actorId` 时不改；否则改为目标 `actorId`，缺省为 `system`。
- `runtimeActionFilter` 为 `all` 或已等于目标 `actionId` 时不改；否则改为目标 `actionId`，缺省为 `system`。

该操作不修改：

- `selectedStateCurvePointId`
- 时间轴选择
- 动作选择
- 项目保存 schema

### 117.3 验证

当前测试覆盖：

- SP 技能场景中，runtime sim log 筛选为 `selfEnergyChange` 时，从资源曲线选中 HP 点会显示隐藏提示。
- 点击 `显示日志` 后，筛选计数保持 `1/2`，但 active track filter 切到 `enemyHpDamage`。
- 点击后隐藏提示消失，对应 HP 日志行 `data-selected="true"`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CK 应补运行时三值状态基线，让 HP / 韧性 / 能量除了累计变化量外，开始具备“剩余/当前状态”字段和 UI 标注。

## 118. 阶段 5-8CK：runtime three-value state baselines

阶段 5-8CK 不修改项目保存 schema。本阶段只扩展 `runSimulation()` 返回的运行时投影派生字段，以及 Workbench 的展示字段。

### 118.1 敌人状态曲线新增字段

`threeValueRuntimeProjection.enemyStateCurve` 新增：

```js
baseline: {
  hp: {
    sourceKind: 'scenario-enemy-hp-baseline',
    sourceStatus: 'baseline-derived-from-scenario-enemy-max-hp',
    sourcePath: 'scenario.enemy.stats.maxHp * scenario.enemy.hpMultiplier',
    initialValue,
    baseValue,
    multiplier,
    valueUnit: 'hp',
    applied,
  },
  toughness: {
    sourceKind: 'scenario-enemy-toughness-baseline',
    sourceStatus: 'baseline-pending-azpr-enemy-toughness-state',
    sourcePath: 'pending enemy weak-break/toughness state evidence',
    initialValue: null,
    valueUnit: 'toughness',
    applied: false,
  },
}
```

并新增：

```js
stateMetrics: {
  hp: {
    key: 'hp',
    label: '敌人 HP',
    stateLabel: '剩余',
    initialValue,
    delta,
    rawCurrentValue,
    currentValue,
    overrunValue,
    remainingValue,
    deltaDirection: 'decrease',
    baselineConfirmed,
    baselineStatus,
    stateStatus,
  },
  toughness: {
    key: 'toughness',
    label: '敌人韧性',
    stateLabel: '剩余',
    initialValue: null,
    currentValue: null,
    baselineConfirmed: false,
    baselineStatus: 'baseline-pending-azpr-enemy-toughness-state',
  },
}
```

兼容字段：

```js
hpInitial
hpRemaining
hpBaselineStatus
toughnessInitial
toughnessRemaining
toughnessBaselineStatus
```

HP `currentValue` 按血条语义不小于 0；若累计 delta 超过初始值，差额记录在 `overrunValue`。

### 118.2 自身能量曲线新增字段

`threeValueRuntimeProjection.selfEnergyCurveByActor[]` 新增：

```js
baseline: {
  sourceKind: 'scenario-actor-self-energy-baseline',
  sourceStatus: 'baseline-pending-azpr-initial-self-energy',
  sourcePath: 'pending battle start/current SP evidence',
  initialValue: null,
  maxValue,
  maxValueSourceStatus,
  valueUnit: 'sp',
  applied: false,
}
stateMetric: {
  key: 'selfEnergy',
  label: '自身能量',
  stateLabel: '当前',
  initialValue: null,
  currentValue: null,
  delta,
  deltaDirection: 'increase',
  baselineConfirmed: false,
  baselineStatus: 'baseline-pending-azpr-initial-self-energy',
}
```

当前只读取 `maxSp` 作为上限证据，不把 `maxSp` 当成初始当前 SP。

### 118.3 摘要新增字段

`threeValueRuntimeProjection.summary` 新增：

```js
enemyHpInitial
enemyHpRemaining
enemyHpBaselineStatus
enemyToughnessInitial
enemyToughnessRemaining
enemyToughnessBaselineStatus
selfEnergyBaselineReadyActorCount
```

`summary.selfEnergyDeltaByActor[]` 新增：

```js
currentValue
baselineStatus
```

### 118.4 UI 派生字段

`createRuntimeSelectedDetail()` 现在为选中 runtime point 派生：

```js
stateLabel
stateValue
stateValueStatus
baselineStatus
baselineInitialValue
baselineMaxValue
baselineConfirmed
```

`ResourceMonitorPanel` 新增测试入口：

```html
data-testid="workbench-runtime-enemy-hp-state"
data-testid="workbench-runtime-enemy-toughness-state"
data-testid="workbench-runtime-energy-actor-state"
```

`RuntimeSelectedDetailPanel` 新增：

```html
data-testid="workbench-runtime-selected-detail-state-value"
```

### 118.5 验证

当前测试覆盖：

- 默认迅狼 HP 基线为 `8628`，累计 HP delta 为 `12461`，剩余 HP 为 `0`，`overrunValue` 为 `3833`。
- 敌人韧性基线保持 `baseline-pending-azpr-enemy-toughness-state`。
- 寒悠悠 SP 消耗场景中，自身能量初始/当前值保持 `null`，基线状态为 `baseline-pending-azpr-initial-self-energy`。
- Workbench 资源面板显示 HP `剩余 0`、韧性 `剩余待确认`、角色能量 `当前待确认`。
- 选中 runtime HP 点后，三值详情显示状态值 `0`。

阶段验收：

- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有既有 Windows 换行提示。

下一阶段 5-8CL 应让 runtime resource chart 支持“累计变化量 / 状态值”两种视图，并把基线来源状态、HP 溢出值放进 tooltip / 详情提示。

## 119. 阶段 5-8CL：runtime resource chart mode projection

阶段 5-8CL 不修改项目保存 schema。本阶段只扩展 Workbench 资源曲线的局部 UI 状态、DOM 测试入口和统一详情派生字段。

### 119.1 曲线模式

`ResourceMonitorPanel` 新增局部 UI 状态：

```js
runtimeCurveMode: 'delta' | 'state'
```

模式含义：

- `delta`：默认模式，沿用累计变化量曲线，`plotValue = cumulative`。
- `state`：状态值模式，使用 `stateMetrics` 派生，HP / 韧性为剩余值，自身能量为当前值。

模式切换入口：

```html
data-testid="workbench-runtime-resource-chart-mode"
data-mode="delta | state"
data-active="true | false"
```

### 119.2 曲线点新增 DOM 字段

runtime resource chart point 新增：

```html
data-curve-mode="delta | state"
data-value="plotValue"
data-cumulative="cumulativeDelta"
data-state-value="stateValue"
data-baseline-status="baselineStatus"
data-overrun="overrunValue"
```

兼容规则：

- `delta` 模式下 `data-value` 仍为累计变化量。
- `state` 模式下 `data-value` 为状态值。
- 基线未知时，状态值模式不绘制该点；图例仍显示待确认。

### 119.3 曲线图例新增 DOM 字段

runtime resource chart series 新增：

```html
data-source-point-count="sourcePointCount"
data-baseline-status="baselineStatus"
data-curve-mode="delta | state"
```

`data-point-count` 在当前模式下表示实际绘制点数量；`data-source-point-count` 表示该轨道来源点数量。

### 119.4 统一详情新增字段

`createRuntimeSelectedDetail()` 新增：

```js
rawStateValue
overrunValue
```

`RuntimeSelectedDetailPanel` 新增显示入口：

```html
data-testid="workbench-runtime-selected-detail-overrun"
data-testid="workbench-runtime-selected-detail-baseline-status"
```

### 119.5 验证

当前测试覆盖：

- 默认 runtime chart 模式为 `delta`，HP 点 `data-value=12461`。
- 切换到 `state` 后，HP 点 `data-value=0`、`data-cumulative=12461`、`data-state-value=0`、`data-overrun=3833`。
- 状态模式图例 HP 行显示 `剩余 0 / 溢出 3,833`。
- 自身能量基线未知时显示 `当前待确认`。
- 选中 runtime HP 点后，统一详情显示状态值 `0`、溢出 `3,833`、基线 `敌人面板`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CM 应抽出三值运行时公式适配器框架，让 HP / 韧性 / 自身能量 delta 的产生入口统一成可替换 calculator contract。

## 120. 阶段 5-8CM：three-value calculator contract

阶段 5-8CM 不修改项目保存 schema。本阶段扩展 `threeValueGenerationLayer`、`threeValueRuntimeProjection` 的派生字段。

### 120.1 Generation contract 新增 calculatorContract

`threeValueGenerationLayer.contract` 新增：

```js
calculatorContract: {
  name: 'ThreeValueDeltaCalculator',
  version: 1,
  outputFields: ['hpDelta', 'toughnessDelta', 'energyDelta'],
  requiredOutputs: [
    'delta',
    'status',
    'sourceIds',
    'confidence',
    'replaceable',
  ],
  calculatorKeys: [
    'azpr-hp-delta-calculator',
    'azpr-toughness-delta-calculator',
    'azpr-self-energy-delta-calculator',
  ],
  policy,
}
```

### 120.2 Delta 新增 calculator 字段

`threeValueGenerationLayer.deltas[]` 新增：

```js
calculator: {
  key,
  version,
  trackKey,
  outputField,
  kind,
  status,
  delta,
  deltaFieldValue,
  valueUnit,
  sourceKind,
  sourceIds,
  confidence,
  replaceable,
  appliedToRuntime,
  unresolved,
}
calculatorKey
calculatorVersion
calculationKind
calculationStatus
calculationReplaceable
```

语义：

- `replaceable`：沿用 state layer 语义，表示该 delta 所在 layer 是否可被替换。
- `calculationReplaceable`：表示该 calculator 输出是否可被最终 AzPr 公式替换。
- 当前阶段这两个字段可能不同，例如 applied HP delta 的 layer 已应用，但 formula adapter 仍 `calculationReplaceable=true`。

### 120.3 Runtime projection 透传字段

`threeValueRuntimeProjection.enemyStateCurve.points[]`、`selfEnergyCurveByActor[].points[]`、`simLog[]` 透传：

```js
calculator
calculatorKey
calculatorVersion
calculationKind
calculationStatus
calculationReplaceable
```

### 120.4 Summary 新增字段

`threeValueGenerationLayer.summary` 新增：

```js
calculatorCount
calculatorKeys
calculatorReplaceableDeltaCount
calculatorStatuses
calculatorSummary
```

`calculatorSummary` 包含：

```js
contractName
contractVersion
calculatorCount
calculatorKeys
calculatorReplaceableDeltaCount
statuses
outputFields
confidenceLevels
appliedToRuntimeCount
```

### 120.5 验证

当前测试覆盖：

- 默认样本 calculator contract 暴露三条 calculator key。
- 默认样本 `calculatorCount=3`，`calculatorReplaceableDeltaCount=16`。
- 默认 applied HP delta 使用 `azpr-hp-delta-calculator`，`calculationKind=raw-result-preview`，`calculationStatus=raw-hp-projection`。
- 候选 hit-1 的 HP / 韧性 / 自身能量 delta 分别使用三条对应 calculator。
- recover-sp runtime sample 使用 self-energy calculator，`calculationKind=recover-sp-runtime-sample`。
- 寒悠悠显式 SP 消耗使用 self-energy calculator，`calculationKind=explicit-resource-event-or-cost-preview`。

阶段验收：

- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有既有 Windows 换行提示。

下一阶段 5-8CN 应把 calculator 来源接入 Workbench 统一三值详情和 runtime sim log 详情。

## 121. 阶段 5-8CN：calculator source detail rows

阶段 5-8CN 不修改项目保存 schema。本阶段只扩展 Workbench 的运行时详情派生字段和 DOM 测试入口。

### 121.1 统一详情新增 calculatorRows

`createRuntimeSelectedDetail()` 新增：

```js
calculatorRows: [
  {
    key: 'calculator',
    label: '适配器',
    value,
    rawValue,
  },
  {
    key: 'kind',
    label: '来源',
    value,
    rawValue,
  },
  {
    key: 'replaceable',
    label: '替换',
    value,
    rawValue,
  },
  {
    key: 'status',
    label: '公式',
    value,
    rawValue,
  },
  {
    key: 'unresolved',
    label: '缺口',
    value,
    rawValue,
  },
]
```

`calculatorRows` 从 runtime point 的 `calculator` / `calculatorKey` / `calculationKind` / `calculationStatus` / `calculationReplaceable` 派生；缺失时可从 `simLogRow` 回退。

### 121.2 新增导出 helper

`runtimeSelectedDetail.js` 新增导出：

```js
createRuntimeDetailCalculatorRows(point, simLogRow)
```

用于 `RuntimeSelectedDetailPanel` 和 `EventLogPanel` 共享同一套 calculator 文案。

### 121.3 新增 DOM 测试入口

右侧三值详情新增：

```html
data-testid="workbench-runtime-selected-detail-calculator-row"
data-calculator-key="calculator | kind | replaceable | status | unresolved"
```

runtime sim log 内嵌详情新增：

```html
data-testid="workbench-runtime-sim-log-calculator"
data-testid="workbench-runtime-sim-log-calculator-row"
data-calculator-key="calculator | kind | replaceable | status | unresolved"
```

### 121.4 当前展示文案

默认 HP applied 点当前展示为：

```text
适配器 HP适配器
来源 HP预览
替换 可替换
公式 公式未确认
缺口 最终公式、防御抗性顺序、命中绑定
```

### 121.5 验证

当前测试覆盖：

- 默认 runtime sim log fallback 详情显示 calculator rows。
- 点击 runtime sim log 行后，统一三值详情显示同一套 calculator rows。
- 既有贡献、来源、状态值、基线与 HP 溢出断言继续通过。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CO 应把 calculator 定义、状态映射和未确认项整理到独立运行时 adapter 模块，并补 calculator 诊断摘要入口。

## 122. 阶段 5-8CO：three-value calculator adapter module

阶段 5-8CO 不修改项目保存 schema。本阶段整理 projection/runtime 派生结构和 adapter 模块边界。

### 122.1 新增 adapter 模块

新增：

```js
src/simulation/threeValueCalculatorAdapters.js
```

导出：

```js
THREE_VALUE_CALCULATOR_DEFINITIONS
getThreeValueCalculatorKeys()
createThreeValueCalculatorResult(args)
summarizeThreeValueCalculators(deltas)
createThreeValueCalculatorDisplayRows(point, simLogRow)
formatThreeValueCalculatorKey(calculatorKey, trackKey)
formatThreeValueCalculationKind(kind, trackKey)
formatThreeValueCalculationStatus(status)
formatThreeValueUnresolvedItems(items)
```

其中 calculator 定义仍为：

```text
azpr-hp-delta-calculator
azpr-toughness-delta-calculator
azpr-self-energy-delta-calculator
```

### 122.2 runtime projection summary 新增诊断字段

`threeValueRuntimeProjection.summary` 新增：

```js
calculatorCount
calculatorKeys
calculatorReplaceableDeltaCount
calculatorStatuses
calculatorSummary
```

字段语义与 generation layer summary 保持一致，但统计范围只包含 runtime projection 实际消费的 applied delta。

`calculatorSummary` 结构继续沿用：

```js
{
  contractName,
  contractVersion,
  calculatorCount,
  calculatorKeys,
  calculatorReplaceableDeltaCount,
  statuses,
  outputFields,
  confidenceLevels,
  appliedToRuntimeCount,
}
```

### 122.3 UI 派生字段复用

`runtimeSelectedDetail.js` 的：

```js
createRuntimeDetailCalculatorRows(point, simLogRow)
```

继续保留对外接口，但内部改为调用：

```js
createThreeValueCalculatorDisplayRows(point, simLogRow)
```

因此 Workbench 右侧三值详情和 runtime sim log 详情的 DOM 结构与保存 schema 均不变。

### 122.4 验证

当前测试覆盖：

- 默认样本 runtime summary 只统计 applied HP calculator。
- recover-sp sample 场景 generation 层仍保留 sampled self-energy calculator，runtime 层仍只统计 applied HP calculator。
- 寒悠悠显式 SP 消耗场景 runtime summary 同时统计 HP calculator 和 self-energy calculator。
- Workbench calculator rows 文案保持原行为。

阶段验收：

- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CP 应建立 Workbench 全局 calculator 诊断入口，把 generation/runtime 两层的 adapter 状态、状态分布和缺口集中展示。

## 123. 阶段 5-8CP：calculator diagnostics summary

阶段 5-8CP 不修改项目保存 schema。本阶段扩展 `calculatorSummary` 派生字段，并在 Workbench 中新增只读诊断入口。

### 123.1 calculatorSummary 新增统计字段

`summarizeThreeValueCalculators(deltas)` 现在额外输出：

```js
outputCount
calculatorKeyCounts
kindCounts
statusCounts
unresolvedItemCounts
layerCounts
trackCounts
```

其中 `calculatorKeyCounts[]` 的行结构为：

```js
{
  key,
  count,
  trackKeys,
  kinds,
  statuses,
  outputFields,
  unresolvedItems,
  replaceableCount,
  appliedToRuntimeCount,
}
```

通用计数行结构为：

```js
{
  kind | status | item | layerKey | trackKey,
  count,
}
```

这些字段同时出现在：

```js
threeValueGenerationLayer.summary.calculatorSummary
threeValueRuntimeProjection.summary.calculatorSummary
summary.threeValueGenerationLayerSummary.calculatorSummary
summary.threeValueRuntimeProjectionSummary.calculatorSummary
```

### 123.2 缺口排序规则

`unresolvedItemCounts` 先按 `count` 降序排序；同数时按固定缺口优先级排序：

```text
final-azpr-formula-confirmation
enemy-defense-resistance-critical-order
hit-to-damage-element-binding
weak-break-damage-rate-unit-scale
target-toughness-state-baseline
initial-current-sp-baseline
recover-sp-owner-share-and-throttle
```

这样默认 runtime HP 点会稳定显示为“最终公式、防御抗性顺序、命中绑定”。

### 123.3 Workbench 新增诊断 DOM

`AnalysisPanel` 在“三值来源”区域新增：

```html
data-testid="workbench-three-value-calculator-diagnostics"
data-testid="workbench-three-value-calculator-diagnostic-row"
data-calculator-scope="generation | runtime"
```

默认样本当前显示两行：

```text
生成适配器 3类/16条 · 可替换 16
运行适配器 1类/1条 · 可替换 1
```

### 123.4 验证

当前测试覆盖：

- generation `calculatorSummary.outputCount = 16`。
- 默认样本 HP / 韧性 / 自身能量 calculator 分布为 `6 / 5 / 5`。
- 默认样本候选 delta 的状态汇总为 `per-hit-candidate-fields-found-formula-unapplied = 15`。
- Workbench 全局诊断行稳定显示 generation/runtime 两层摘要、来源分布、状态分布和缺口分布。

阶段验收：

- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CQ 应把全局 calculator 诊断入口与现有三值曲线/日志筛选轻量联动。

## 124. 阶段 5-8CQ：calculator diagnostics focus bridge

阶段 5-8CQ 不修改项目保存 schema。本阶段新增 Workbench 内部 UI 状态与组件事件，用于把 calculator 诊断摘要联动到已有三值曲线和 runtime sim log 筛选。

### 124.1 AnalysisPanel 新增交互事件

`AnalysisPanel` 新增 prop：

```js
calculatorDiagnosticScope: String
```

calculator 诊断行新增：

```html
data-active="true | false"
```

并在点击时发出：

```js
focus-three-value-calculator-scope(scope)
```

其中 `scope` 当前为：

```text
generation
runtime
```

### 124.2 Workbench 新增内部状态

`Workbench.vue` 新增内部状态：

```js
calculatorDiagnosticScope
calculatorDiagnosticFocus
```

`calculatorDiagnosticFocus` 当前结构：

```js
{
  scope,
  sequence,
}
```

`sequence` 用于让子组件识别重复点击同一 scope 的外部 focus 请求。

### 124.3 scope 联动规则

点击 `generation`：

```js
stateCurveLayerFilters = {
  applied: false,
  candidate: true,
  sampled: true,
  placeholder: true,
}
stateCurveTrackFilters = {}
selectedStateCurvePointId = ''
stateCurveFocusMode = 'all'
```

点击 `runtime`：

```js
stateCurveLayerFilters = {
  applied: true,
  candidate: false,
  sampled: false,
  placeholder: false,
}
stateCurveTrackFilters = {}
selectedStateCurvePointId = first runtime sim log state point id
stateCurveFocusMode = selectedStateCurvePointId ? 'selected' : 'all'
```

### 124.4 EventLogPanel 外部 focus

`EventLogPanel` 新增 prop：

```js
calculatorDiagnosticFocus: Object | null
```

当 `calculatorDiagnosticFocus.scope === 'runtime'` 且 `sequence` 变化时：

```js
runtimeTrackFilter = 'all'
runtimeActorFilter = 'all'
runtimeActionFilter = 'all'
selectedRuntimeLogIndex = 0
```

### 124.5 验证

当前测试覆盖：

- 点击 generation calculator 诊断行后，`applied` 层关闭、`candidate` 层开启，默认样本状态曲线可见点为 15。
- 先把 runtime sim log 手动筛到能量导致 `0/1`，再点击 runtime calculator 诊断行，会恢复为 `1/1` 且轨道筛选为全部。
- 点击 runtime calculator 诊断行后，状态曲线进入 selected focus。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CR 应把三值曲线和模拟日志的当前视角反馈做得更清楚，补状态标签和空状态解释。

## 125. 阶段 5-8CR：three-value view feedback labels

阶段 5-8CR 不修改项目保存 schema。本阶段新增 Workbench 只读 UI 派生标签，用来解释当前三值曲线和模拟日志处于什么视角。

### 125.1 状态曲线视角摘要

`AnalysisPanel` 新增 DOM：

```html
data-testid="workbench-state-curve-view-summary"
data-calculator-scope="all | generation | runtime"
```

显示结构：

```text
{视角标签}{可见点/总点}点{当前层级} · {当前轨道} · {focus模式}
```

默认样本示例：

```text
全部视角16/16点已用/候选 · 全部轨道 · 全部三值点
生成视角15/16点候选/采样/占位 · 全部轨道 · 全部三值点
运行视角1/16点已用 · 全部轨道 · 选中三值点
```

### 125.2 模拟日志筛选摘要

`EventLogPanel` 新增 DOM：

```html
data-testid="workbench-runtime-sim-log-filter-summary"
data-calculator-scope="manual | runtime"
```

显示结构：

```text
{视角标签}{可见日志/总日志}条{轨道筛选} · {角色筛选} · {动作筛选}
```

默认样本示例：

```text
日志筛选1/1条全部 · 全部角色 · 全部动作
日志筛选0/1条能量 · 全部角色 · 全部动作
运行视角1/1条全部 · 全部角色 · 全部动作
```

### 125.3 验证

当前测试覆盖：

- 初始状态曲线视角摘要。
- 初始 runtime sim log 筛选摘要。
- generation calculator 诊断联动后的状态曲线视角摘要。
- 手动筛到能量后的 runtime sim log 空筛选摘要。
- runtime calculator 诊断联动后的状态曲线和 runtime sim log 视角摘要。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CS 应继续把 candidate/sample/applied 的参与范围说明清楚，减少用户把候选诊断误读为已应用结果的风险。

## 126. 阶段 5-8CS：three-value layer participation labels

阶段 5-8CS 不修改项目保存 schema。本阶段新增 Workbench 状态曲线的只读参与范围说明。

### 126.1 Layer role metadata

`AnalysisPanel` 内部 `STATE_CURVE_LAYER_OPTIONS` 新增 UI 派生字段：

```js
roleLabel
participationLabel
pointParticipationLabel
```

当前语义：

```text
applied     已应用    进曲线/日志    参与当前三值曲线和模拟日志
candidate   候选诊断  不进结果       候选诊断，不参与当前结果
sampled     采样诊断  不进结果       采样诊断，不参与当前结果
placeholder 缺口占位  不进结果       缺口占位，不参与当前结果
```

### 126.2 新增 DOM / attribute

状态曲线层级开关新增：

```html
data-testid="workbench-state-curve-layer-role"
```

状态曲线点新增：

```html
data-participation="已应用 | 候选诊断 | 采样诊断 | 缺口占位"
data-testid="workbench-state-curve-point-participation"
```

### 126.3 验证

当前测试覆盖：

- 默认样本四个层级开关显示 `进曲线/日志`、`不进结果`。
- 默认 applied HP 点显示 `参与当前三值曲线和模拟日志`。
- 默认 candidate HP 点显示 `候选诊断，不参与当前结果`。
- sampled fixture 显示 `采样诊断，不参与当前结果`。
- placeholder fixture 显示 `缺口占位，不参与当前结果`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CT 应把 runtime applied 三值点与 actionResultTimeline 动作级三值结果继续对齐，强化 delta 来源追踪。

## 127. 阶段 5-8CT：action result runtime point locator

阶段 5-8CT 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段新增 Workbench 前端派生定位关系，让动作级三值结果可以定位到 runtime applied 状态点和模拟日志。

### 127.1 AnalysisPanel 新增输入

`AnalysisPanel` 新增 prop：

```js
runtimeProjection
```

该 prop 只读消费：

```js
runtimeProjection.simLog[]
runtimeProjection.enemyStateCurve.points[]
runtimeProjection.selfEnergyCurveByActor[].points[]
```

用于按 `actionId` 建立动作结果到 runtime applied delta 的派生索引。

### 127.2 动作结果行新增派生 DOM

`workbench-action-result-source-row` 新增：

```html
data-action-id
data-has-runtime-trace
data-runtime-state-point-id
data-selected
data-source-delta-ids
```

并新增只读摘要：

```html
data-testid="workbench-action-result-runtime-trace"
```

默认样本当前显示：

```text
定位 1条运行结果 · HP 12,461 · Delta action-0001|applied-frame-0-point-0
```

### 127.3 Workbench / EventLogPanel 新增定位事件

`AnalysisPanel` 点击动作结果行时发出：

```js
select-runtime-state-point(statePointId)
```

`Workbench` 接收后：

```js
stateCurveLayerFilters = { applied: true, candidate: false, sampled: false, placeholder: false }
stateCurveTrackFilters = {}
stateCurveFocusMode = 'selected'
calculatorDiagnosticScope = 'runtime'
runtimeLogFocus = { source: 'action-result', statePointId, sequence }
```

`EventLogPanel` 新增 prop：

```js
runtimeLogFocus
```

当 `runtimeLogFocus.source === 'action-result'` 时，模拟日志筛选恢复为全部，并定位到相同 `statePointId` 对应的 runtime log。

### 127.4 验证

当前测试覆盖：

- 默认动作结果行携带 applied HP 状态点 ID 和 source delta ID。
- 动作结果行显示 runtime trace 摘要。
- 当模拟日志被筛到能量导致 `0/1` 后，点击动作结果行会恢复日志为 `1/1`。
- 状态曲线切到 `运行视角 1/16点 已用 · 全部轨道 · 选中三值点`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CU 应从结果定位继续推进到动作级贡献拆分面板入口，让用户能在不追最终公式的前提下看到 HP / 韧性 / 能量三条当前贡献。

## 128. 阶段 5-8CU：action contribution breakdown entry

阶段 5-8CU 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段新增 Workbench 前端派生贡献面板，来源仍是 `threeValueRuntimeProjection` 的 applied runtime delta。

### 128.1 贡献面板显示条件

`AnalysisPanel` 新增内部派生：

```js
selectedActionContribution
```

当 `selectedStateCurvePointId` 能在 `runtimeTraceByActionId` 中找到对应动作时显示贡献面板；选中 candidate / sampled / placeholder 诊断点时不会伪造动作贡献。

### 128.2 新增 DOM

新增面板：

```html
data-testid="workbench-action-contribution-panel"
data-action-id
```

新增贡献行：

```html
data-testid="workbench-action-contribution-row"
data-track-key="enemyHpDamage | enemyToughnessDamage | selfEnergyChange"
data-active="true | false"
data-count
data-delta
data-state-point-id
```

三条固定轨道为：

```text
敌人 HP
敌人韧性
自身能量
```

### 128.3 当前汇总规则

每条贡献行只汇总当前动作下 runtime applied delta：

```js
enemyHpDamage -> sum(row.hpDelta)
enemyToughnessDamage -> sum(row.toughnessDelta)
selfEnergyChange -> sum(row.energyDelta)
```

没有 applied delta 的轨道显示 `0` 和 `暂无已应用结果`。

默认样本当前显示：

```text
敌人 HP 12,461 已应用 1条 · action-0001|applied-frame-0-point-0
敌人韧性 0 暂无已应用结果
自身能量 0 暂无已应用结果
```

### 128.4 验证

当前测试覆盖：

- 点击动作结果定位 runtime applied 点后显示动作贡献拆分面板。
- 默认 `action-0001` 面板包含 HP / 韧性 / 能量三条贡献。
- HP 行携带 `data-count=1`、`data-delta=12461` 和 source delta 短 ID。
- 韧性/能量行在没有 applied delta 时显示 0 和暂无已应用结果。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CV 应把动作贡献拆分和右侧三值详情/模拟日志详情继续收束，形成更稳定的 Endaxis 式贡献详情入口。

## 129. 阶段 5-8CV：contribution breakdown detail focus

阶段 5-8CV 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只新增 Workbench 前端事件来源和日志筛选摘要，让动作贡献拆分、右侧三值详情和模拟日志详情使用同一个 runtime state point。

### 129.1 AnalysisPanel 新增事件

动作贡献行点击时不再复用普通 runtime 选择事件，而是发出：

```js
select-action-contribution-point(statePointId)
```

该事件用于表达“从动作贡献拆分入口定位到 runtime point”。

### 129.2 Workbench runtimeLogFocus 来源

`runtimeLogFocus.source` 当前可见值扩展为：

```text
action-result
action-contribution
```

两种来源都会让 Workbench：

```js
stateCurveLayerFilters = { applied: true, candidate: false, sampled: false, placeholder: false }
stateCurveTrackFilters = {}
stateCurveFocusMode = 'selected'
calculatorDiagnosticScope = 'runtime'
```

区别只在于日志筛选摘要来源标签。

### 129.3 EventLogPanel 新增摘要来源

`workbench-runtime-sim-log-filter-summary` 的 `data-calculator-scope` 现在可见：

```text
manual
runtime
action-result
action-contribution
```

当来源为 `action-contribution` 时显示：

```text
贡献定位 1/1条 全部 · 全部角色 · 全部动作
```

### 129.4 贡献行文案

当前选中的贡献行会在 meta 中显示：

```text
详情已同步 · 已应用 1条 · action-0001|applied-frame-0-point-0
```

该文案表示动作贡献拆分、右侧三值详情和模拟日志详情正在消费同一个 runtime state point。

### 129.5 验证

当前测试覆盖：

- 点击 HP 贡献行后，日志筛选摘要切换为 `贡献定位`。
- `RuntimeSelectedDetailPanel` 的状态点等于贡献行目标状态点。
- `EventLogPanel` 的日志状态点等于贡献行目标状态点。
- 日志详情来源为 `runtime-selected-detail`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CW 应继续把贡献拆分入口做成更完整的贡献详情区域，优先整合来源、适配器和状态点摘要，不引入最终公式。

## 130. 阶段 5-8CW：inline contribution detail summary

阶段 5-8CW 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段新增 `AnalysisPanel` 内的前端派生贡献详情摘要。

### 130.1 新增派生结构

`selectedActionContribution` 新增：

```js
detail: {
  trackKey,
  label,
  statePointId,
  rows: [
    { key, label, value, rawValue? }
  ],
}
```

`detail` 来源于当前选中贡献行对应的 runtime applied delta，优先匹配 `selectedStateCurvePointId`。

### 130.2 新增 DOM

新增详情容器：

```html
data-testid="workbench-action-contribution-detail"
data-track-key
data-state-point-id
```

新增详情行：

```html
data-testid="workbench-action-contribution-detail-row"
data-detail-key="statePoint | sourceDelta | sourceIds | calculator | kind | status | unresolved"
```

### 130.3 当前字段

默认 HP 贡献详情当前展示：

```text
状态点: <runtime state point id>
Delta: action-0001|applied-frame-0-point-0
来源: Skill 10900101 / Element 109001081
适配器: HP适配器
来源类型: HP预览
公式状态: 公式未确认
缺口: 最终公式、防御抗性顺序、命中绑定
```

缺口字段从 `calculator.unresolved` 派生，和统一三值详情/日志详情保持一致。

### 130.4 验证

当前测试覆盖：

- 贡献详情容器 track/state point 与当前 HP 贡献一致。
- `statePoint` / `sourceDelta` / `sourceIds` / `calculator` / `kind` / `status` / `unresolved` 详情行显示正确。
- `unresolved` 行包含最终公式、防御抗性顺序、命中绑定。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CX 应把贡献详情与 runtime resource curve / timeline marker 的焦点联动继续收束。

## 131. 阶段 5-8CX：contribution focus source on resource and timeline markers

阶段 5-8CX 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段新增 Workbench 前端焦点来源派生字段。

### 131.1 Workbench 新增派生状态

新增：

```js
runtimeFocusSource
```

派生规则：

```js
runtimeLogFocus.statePointId === selectedStateCurvePointId
  ? runtimeLogFocus.source
  : ''
```

当前来源值继续使用：

```text
action-result
action-contribution
```

普通 `selectRuntimeStatePoint()` 会清空 `runtimeLogFocus.source`，避免手动点击资源曲线或日志时保留旧来源。

### 131.2 ResourceMonitorPanel 新增 prop / DOM

新增 prop：

```js
runtimeFocusSource: String
```

`workbench-runtime-resource-chart-point` 新增：

```html
data-runtime-focus-source
```

只有当该点是当前 `selectedStateCurvePointId` 时写入来源，否则为空字符串。

### 131.3 TimelineGridPreview 新增 prop / DOM

新增 prop：

```js
runtimeFocusSource: String
```

`workbench-timeline-state-curve-marker` 新增：

```html
data-runtime-focus-source
```

同样只在 marker 对应当前选中 runtime state point 时写入来源。

### 131.4 验证

当前测试覆盖：

- 点击 HP 贡献行后，runtime resource chart point 的 `data-selected="true"`。
- 同一曲线点的 `data-runtime-focus-source="action-contribution"`。
- 对应 timeline marker 带 `selected` class。
- 同一 marker 的 `data-runtime-focus-source="action-contribution"`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。

下一阶段 5-8CY 应继续收束分析面板里的动作结果、贡献拆分和三值详情布局，减少跨面板跳读。

## 132. 阶段 5-8CY：inline runtime result detail in AnalysisPanel

阶段 5-8CY 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只把已有 `runtimeSelectedDetail` 派生结果接入 `AnalysisPanel`，用于主流程内的紧凑结果详情展示。

### 132.1 Workbench prop 接线

`Workbench` 向 `AnalysisPanel` 新增传入：

```vue
:runtime-selected-detail="runtimeSelectedDetail"
```

该对象仍由现有 `createRuntimeSelectedDetail()` 生成，来源是 `threeValueRuntimeProjection` 与 `selectedStateCurvePointId`。

### 132.2 AnalysisPanel 新增 prop

新增 prop：

```js
runtimeSelectedDetail: Object | null
```

新增本地派生：

```js
selectedRuntimeResultDetail
```

该派生仅返回当前 prop，不重新计算 runtime point，不改变 `runtimeTraceByActionId`、`selectedActionContribution` 或 state curve 逻辑。

### 132.3 新增 DOM / 测试锚点

`action-contribution-panel` 内新增紧凑结果详情区：

```html
data-testid="workbench-action-result-detail-panel"
data-action-id
data-state-point-id
data-track-key
```

详情行新增：

```html
data-testid="workbench-action-result-detail-row"
data-detail-key="frame|track|delta|cumulative|state|status"
```

当前展示字段全部来自 `runtimeSelectedDetail`：

- `actionName` / `actionId`
- `frameLabel` / `timeMs`
- `trackLabel` / `trackKey`
- `delta`
- `cumulative`
- `stateLabel` / `stateValue`
- `status`
- `sourceDeltaId`

### 132.4 验证

当前测试覆盖：

- 点击动作结果后，`workbench-action-result-detail-panel` 与当前 `appliedStatePointId` 一致。
- 结果详情区的 `data-action-id="action-0001"`、`data-track-key="enemyHpDamage"`。
- 默认 HP 样本显示 `Delta12,461`、`累计12,461`、`剩余0`、`状态raw-hp-projection`。
- 该区域与动作贡献拆分、右侧三值详情和模拟日志详情共用同一个 runtime state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、38 条测试。
- `npm run test -- --run`：通过，13 个测试文件、112 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8CZ 应继续贴近 Endaxis 主流程，优先改善结果定位后的动作编辑闭环。

## 133. 阶段 5-8CZ：action result focus selects source action

阶段 5-8CZ 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只新增 Workbench 前端事件，让动作结果定位同时同步源动作选择。

### 133.1 AnalysisPanel 新增事件

新增 emit：

```js
select-action-result
```

点击 `workbench-action-result-source-row` 时，`selectActionResultRuntimePoint(entry)` 不再只发出 state point，而是发出：

```js
{
  actionId: trace.actionId,
  statePointId: trace.firstStatePointId,
}
```

`select-runtime-state-point` 事件仍保留在声明中，避免影响组件未来复用；本阶段动作结果行走新事件。

### 133.2 Workbench 新增处理函数

新增：

```js
selectActionResult({ actionId, statePointId })
```

处理顺序：

1. 若 `actionId` 存在于 `actionDrafts`，先调用既有 `selectAction(actionId)`。
2. 再调用 `selectActionResultRuntimePoint(statePointId)`，沿用 `action-result` runtime 聚焦链路。

因此结果定位会同步：

- `selectedActionId`
- 时间轴动作块 selected class
- `PropertiesPanel.selectedAction`
- runtime selected state point
- runtime sim log `action-result` 焦点来源

### 133.3 验证

当前测试覆盖：

- 新建等待动作后，时间轴 `action-0002` 为选中，属性面板显示等待动作。
- 点击 `action-0001` 动作结果后，时间轴选中回到 `action-0001`。
- `action-0002` 不再选中。
- 属性面板回到技能动作编辑态，`workbench-level-input` 出现，`workbench-start-input` 回到 `0`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DA 应继续完善 Endaxis 式编辑闭环，优先让动作编辑后的结果区反馈更清楚。

## 134. 阶段 5-8DA：current action marker on result rows

阶段 5-8DA 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只把 Workbench 当前 `selectedActionId` 作为前端派生状态传入 `AnalysisPanel`，用于结果区标记当前编辑动作。

### 134.1 AnalysisPanel 新增 prop

新增：

```js
selectedActionId: String
```

由 `Workbench` 传入：

```vue
:selected-action-id="selectedActionId"
```

该字段来自既有工作台状态，不新增保存字段。

### 134.2 动作结果行新增 DOM 状态

`workbench-action-result-source-row` 新增：

```html
data-current-action
```

当 `entry.actionId === selectedActionId` 时：

- `data-current-action="true"`
- 追加 `current-action` class
- 显示 `workbench-action-result-current-action` 标签，文案为 `正在编辑`

### 134.3 结果详情区新增 DOM 状态

`workbench-action-result-detail-panel` 新增：

```html
data-current-action
```

当 `runtimeSelectedDetail.actionId === selectedActionId` 时：

- `data-current-action="true"`
- 标题摘要从 `Delta ...` 变为 `正在编辑 · Delta ...`

### 134.4 验证

当前测试覆盖：

- 选中等待动作 `action-0002` 时，`action-0001` 的结果行 `data-current-action="false"`。
- 点击 `action-0001` 动作结果后，结果行 `data-current-action="true"` 并显示 `正在编辑`。
- 结果详情区 `data-current-action="true"` 且文本包含 `正在编辑`。
- 时间轴和属性面板仍同步选回 `action-0001`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DB 应继续改善动作编辑后的结果反馈，优先在结果详情或动作结果行展示草稿变更状态。

## 135. 阶段 5-8DB：draft status on result rows

阶段 5-8DB 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只把 Workbench 既有 `draftStatus` 作为前端派生状态传入 `AnalysisPanel`，用于结果区显示草稿状态。

### 135.1 AnalysisPanel 新增 prop

新增：

```js
draftStatus: String
```

由 `Workbench` 传入：

```vue
:draft-status="draftStatus"
```

该字段来自既有工作台状态，不新增保存字段。

### 135.2 草稿状态归一化

新增派生：

```js
draftResultStatus
```

当前映射：

```text
有未保存改动 -> dirty / 草稿已变更 / dirty=true
已保存草稿 -> saved / 草稿已保存 / dirty=false
已恢复草稿 -> restored / 草稿已恢复 / dirty=false
已重置草稿 -> reset / 草稿已重置 / dirty=false
草稿不可用 -> unavailable / 草稿不可用 / dirty=false
其他 -> unsaved / 未保存草稿 / dirty=true
```

### 135.3 动作结果行新增 DOM 状态

`workbench-action-result-source-row` 新增：

```html
data-draft-status
data-draft-dirty
```

当前编辑动作结果行额外显示：

```html
data-testid="workbench-action-result-draft-status"
```

文案来自 `draftResultStatus.resultLabel`。

### 135.4 结果详情区新增 DOM 状态

`workbench-action-result-detail-panel` 新增：

```html
data-draft-status
data-draft-dirty
```

当详情对应当前编辑动作时，标题摘要格式为：

```text
正在编辑 · {草稿状态} · Delta ...
```

### 135.5 验证

当前测试覆盖：

- 新建等待动作后，`action-0001` 结果行 `data-draft-status="dirty"`、`data-draft-dirty="true"`。
- 点击 `action-0001` 动作结果后，当前编辑结果行显示 `草稿已变更`。
- 结果详情区同步 `data-draft-status="dirty"` 并包含 `草稿已变更`。
- 保存草稿后，同一结果行更新为 `data-draft-status="saved"`、`data-draft-dirty="false"`，标签显示 `草稿已保存`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DC 应继续改善动作编辑后的结果反馈，优先让动作字段变更后结果区明确提示“结果已随当前草稿刷新”。

## 136. 阶段 5-8DC：result refresh status on current draft

阶段 5-8DC 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段继续扩展 `draftResultStatus` 前端派生，用于说明当前结果是否已经随工作台草稿刷新。

### 136.1 draftResultStatus 新增字段

`draftResultStatus` 新增：

```js
refreshKey: String
refreshLabel: String
```

当前映射：

```text
dirty -> current-draft / 结果已随当前草稿刷新
saved -> saved-draft / 结果来自已保存草稿
restored -> restored-draft / 结果来自恢复草稿
reset -> reset-draft / 结果来自重置草稿
unavailable -> preview-only / 结果仅当前预览
unsaved -> unsaved-draft / 结果来自未保存草稿
```

### 136.2 动作结果行新增 DOM 状态

`workbench-action-result-source-row` 新增：

```html
data-result-refresh-status
```

当前编辑动作结果行额外显示：

```html
data-testid="workbench-action-result-refresh-status"
```

文案来自 `draftResultStatus.refreshLabel`。

### 136.3 结果详情区新增 DOM 状态

`workbench-action-result-detail-panel` 新增：

```html
data-result-refresh-status
```

当前编辑动作的标题摘要格式从：

```text
正在编辑 · 草稿状态 · Delta ...
```

扩展为：

```text
正在编辑 · 草稿状态 · 结果刷新状态 · Delta ...
```

### 136.4 验证

当前测试覆盖：

- dirty 草稿时，`action-0001` 结果行 `data-result-refresh-status="current-draft"`。
- 当前编辑结果行显示 `结果已随当前草稿刷新`。
- 结果详情区同步 `data-result-refresh-status="current-draft"` 并包含 `结果已随当前草稿刷新`。
- 保存草稿后，同一结果行更新为 `data-result-refresh-status="saved-draft"`，标签显示 `结果来自已保存草稿`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DD 应继续完善编辑反馈链路，优先提供最小字段变更来源入口。

## 137. 阶段 5-8DD：last action edit source on result rows

阶段 5-8DD 不修改项目保存 schema，也不修改 simulation 输出结构。本阶段只新增 Workbench 前端派生状态，用于把最近一次动作字段编辑来源展示到结果区。

### 137.1 Workbench 新增前端状态

新增：

```js
actionEditSource
```

结构：

```js
{
  actionId: string,
  fieldKey: string,
  label: string,
  sequence: number,
}
```

该状态不保存到 `workbench-draft`，恢复/重置草稿时清空。

### 137.2 字段来源映射

当前最小映射：

```text
startMs -> 开始时间变更
level -> 等级变更
actionVariantIndex / damageSegmentIndex -> 动作形态变更
durationMs -> 时长变更
actorCharacterId -> 动作归属变更
skillId -> 技能变更
laneId -> 轨道变更
change -> 资源变化变更
eventType -> 敌人事件变更
targetCharacterId -> 切换目标变更
resource -> 资源类型变更
reason -> 资源原因变更
note -> 备注变更
```

当前记录点：

- `updateAction(patch)`
- `updateActionTime({ actionId, startMs })`
- `updateActionDuration({ actionId, durationMs })`
- `updateActionLane({ actionId, laneId })`

### 137.3 AnalysisPanel 新增 prop

新增：

```js
actionEditSource: Object | null
```

由 `Workbench` 传入：

```vue
:action-edit-source="actionEditSource"
```

只有 `actionEditSource.actionId` 与结果行 / 结果详情对应动作一致时展示。

### 137.4 动作结果行新增 DOM 状态

`workbench-action-result-source-row` 新增：

```html
data-edit-source-field
data-edit-source-label
```

当前编辑动作结果行额外显示：

```html
data-testid="workbench-action-result-edit-source"
```

### 137.5 结果详情区新增 DOM 状态

`workbench-action-result-detail-panel` 新增：

```html
data-edit-source-field
data-edit-source-label
```

当前编辑动作的标题摘要会在刷新状态后追加最近编辑来源。

### 137.6 验证

当前测试覆盖：

- 尚未编辑字段时，`action-0001` 结果行 `data-edit-source-field=""`。
- 修改等级后，结果行 `data-edit-source-field="level"`、`data-edit-source-label="等级变更"`。
- 当前编辑动作结果行显示 `等级变更`。
- 结果详情区同步 `data-edit-source-field="level"` 并包含 `等级变更`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DE 应继续完善编辑闭环，优先让字段来源标签反向定位到对应编辑控件或时间轴入口。

## 138. 阶段 5-8DE：字段来源反向定位属性控件

阶段目标：

- 在不改变三值计算结果、不新增保存 schema 的前提下，让动作结果中的最近编辑来源能够反向定位到属性面板对应控件。

### 138.1 Workbench 新增前端派生状态

新增：

```js
actionEditFocus = {
  actionId: string,
  fieldKey: string,
  label: string,
  sequence: number,
}
```

用途：

- `AnalysisPanel` 点击最近编辑来源标签后发出 `focus-action-edit-source`。
- `Workbench` 接收来源后选中对应动作，并把字段聚焦目标传给 `PropertiesPanel`。
- `applyDraftState()` 会清空该派生状态。

该状态不写入 localStorage，不属于项目保存 schema。

### 138.2 PropertiesPanel 新增 prop

新增：

```js
actionEditFocus: Object | null
```

由 `Workbench` 传入：

```vue
:action-edit-focus="actionEditFocus"
```

### 138.3 属性控件新增 DOM 落点

属性面板动作字段控件新增：

```html
data-testid="workbench-action-edit-control"
data-edit-field
data-edit-focused
```

当前覆盖字段：

```text
skillId
startMs
level
durationMs
change
eventType
targetCharacterId
actorCharacterId
actionVariantIndex
resource
reason
note
```

字段归一：

```text
laneId -> actorCharacterId
damageSegmentIndex -> actionVariantIndex
```

### 138.4 AnalysisPanel 新增事件

新增 emit：

```js
focus-action-edit-source
```

`workbench-action-result-edit-source` 标签现在可点击；点击后只传递最近编辑来源，不改变 action result 的三值结果。

### 138.5 验证

当前测试覆盖：

- 修改 `action-0001` 等级后，结果行显示 `等级变更`。
- 点击 `等级变更` 后，属性面板 `data-edit-field="level"` 写入 `data-edit-focused="true"`。
- `startMs` 控件保持 `data-edit-focused="false"`。
- 来源动作仍保持选中。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DF 应继续完善编辑闭环，优先把来源反向定位扩展到时间轴入口高亮，或补字段级前后值摘要。

## 139. 阶段 5-8DF：字段来源反向定位时间轴入口

阶段目标：

- 复用 `actionEditFocus` 前端派生状态，让动作结果来源标签点击后同时定位属性面板控件和时间轴动作块。

### 139.1 TimelineGridPreview 新增 prop

新增：

```js
actionEditFocus: Object | null
```

由 `Workbench` 传入：

```vue
:action-edit-focus="actionEditFocus"
```

该 prop 只用于前端高亮，不写入 localStorage，不属于项目保存 schema。

### 139.2 时间轴动作块新增 DOM 状态

`workbench-timeline-action` 新增：

```html
data-edit-focused
data-edit-focus-field
data-edit-focus-label
```

字段归一保持与属性面板一致：

```text
laneId -> actorCharacterId
damageSegmentIndex -> actionVariantIndex
```

### 139.3 验证

当前测试覆盖：

- 点击 `等级变更` 前，时间轴来源动作 `data-edit-focused="false"`。
- 点击 `等级变更` 后，时间轴来源动作 `data-edit-focused="true"`。
- 时间轴来源动作同步写入 `data-edit-focus-field="level"` 和 `data-edit-focus-label="等级变更"`。
- 来源动作块带 `edit-focused` 样式并保持选中。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DG 应继续完善编辑闭环，优先为最近编辑来源补字段级前后值摘要。

## 140. 阶段 5-8DG：字段来源前后值摘要

阶段目标：

- 为最近编辑来源补轻量字段前后值摘要，让结果定位链路能说明“哪个字段从什么改成什么”。

### 140.1 actionEditSource / actionEditFocus 新增派生字段

新增：

```js
previousValue: string
nextValue: string
changeSummary: string
```

完整前端状态形态：

```js
{
  actionId: string,
  fieldKey: string,
  label: string,
  previousValue: string,
  nextValue: string,
  changeSummary: string,
  sequence: number,
}
```

该状态只存在于 Workbench 前端运行时，不写入 localStorage，不属于项目保存 schema。

### 140.2 记录来源

以下入口会取编辑前后的动作草稿并生成摘要：

```text
updateAction(patch)
updateActionTime({ actionId, startMs })
updateActionDuration({ actionId, durationMs })
updateActionLane({ actionId, laneId })
```

字段显示策略：

```text
startMs / durationMs -> 帧时间，例如 0s0f
level / actionVariantIndex / damageSegmentIndex -> 数字文本
skillId -> 技能名
actorCharacterId / laneId / targetCharacterId -> 角色名
change -> 带符号数字
resource / reason / eventType / note -> 原文本
```

### 140.3 DOM 状态

`AnalysisPanel` 结果行和结果详情区新增：

```html
data-edit-source-summary
```

`PropertiesPanel` 字段落点新增：

```html
data-edit-focus-summary
```

`TimelineGridPreview` 动作块新增：

```html
data-edit-focus-summary
```

### 140.4 验证

当前测试覆盖：

- 修改 `action-0001` 等级后，结果行 `data-edit-source-summary="1 -> 2"`。
- 来源标签显示 `等级变更 1 -> 2`。
- 结果详情区同步 `data-edit-source-summary="1 -> 2"`。
- 点击来源标签后，属性面板等级控件和时间轴来源动作块同步 `data-edit-focus-summary="1 -> 2"`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DH 应继续完善 Workbench 主流程编辑体验，优先把最近编辑摘要接入结果定位/对比的小面板或操作反馈区域。

## 141. 阶段 5-8DH：最近编辑集中反馈条

阶段目标：

- 在分析面板中集中展示最近动作字段编辑来源和前后值摘要，并提供统一定位入口。

### 141.1 AnalysisPanel 新增派生反馈

新增内部派生：

```js
actionEditFeedback
```

输入仍为既有 `actionEditSource` prop，不新增 Workbench 保存字段。

反馈内容：

```js
{
  actionId: string,
  actionName: string,
  fieldKey: string,
  label: string,
  changeSummary: string,
  display: string,
}
```

### 141.2 DOM 状态

新增反馈条：

```html
data-testid="workbench-action-edit-feedback"
data-action-id
data-edit-source-field
data-edit-source-label
data-edit-source-summary
```

新增定位按钮：

```html
data-testid="workbench-action-edit-feedback-focus"
```

点击按钮会发出既有事件：

```js
focus-action-edit-source
```

### 141.3 验证

当前测试覆盖：

- 修改 `action-0001` 等级后，反馈条 `data-action-id="action-0001"`。
- 反馈条 `data-edit-source-field="level"`。
- 反馈条 `data-edit-source-summary="1 -> 2"`。
- 反馈条文本包含 `等级变更 1 -> 2`。
- 点击 `workbench-action-edit-feedback-focus` 后，属性面板和时间轴来源聚焦状态同步更新。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DI 应继续完善结果定位体验，优先把最近编辑反馈与贡献拆分或曲线选中状态联动。

## 142. 阶段 5-8DI：最近编辑联动三值结果点

阶段目标：

- 让最近编辑反馈条能直接定位到该动作对应的三值 runtime state point，并复用现有贡献拆分与曲线选中链路。

### 142.1 actionEditFeedback 新增派生字段

新增内部派生：

```js
runtimeStatePointId: string
runtimeDeltaCount: number
```

来源：

- `runtimeTraceByActionId.get(actionEditSource.actionId)`
- `runtimeStatePointId` 取该 trace 的 `firstStatePointId`
- `runtimeDeltaCount` 取该 trace 的 `count`

这些字段只存在于 `AnalysisPanel` 运行时派生中，不写入 localStorage，不属于项目保存 schema。

### 142.2 DOM 状态

`workbench-action-edit-feedback` 新增：

```html
data-runtime-state-point-id
data-runtime-delta-count
```

新增结果定位按钮：

```html
data-testid="workbench-action-edit-feedback-result-focus"
data-runtime-state-point-id
```

点击按钮会发出既有事件：

```js
select-action-result
```

### 142.3 验证

当前测试覆盖：

- 修改 `action-0001` 等级后，反馈条携带 runtime state point。
- `workbench-action-edit-feedback-result-focus` 与反馈条携带同一个 state point。
- 点击结果定位按钮后，`workbench-state-curve-focus-selected` 进入 active。
- `workbench-action-contribution-panel` 定位到 `action-0001`。
- `workbench-runtime-selected-detail-state-point` 等于反馈条携带的 state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DJ 应继续完善结果定位体验，优先在最近编辑反馈条中标明当前结果定位状态。

## 143. 阶段 5-8DJ：最近编辑结果定位状态

阶段目标：

- 在最近编辑反馈条中标明该编辑对应的三值结果点是否已经是当前选中结果点。

### 143.1 actionEditFeedback 新增派生字段

新增内部派生：

```js
resultFocused: boolean
resultFocusStatus: 'focused' | 'available' | 'unavailable'
resultFocusLabel: string
```

派生规则：

```text
runtimeStatePointId 为空 -> unavailable / 无结果点
runtimeStatePointId 等于 selectedStateCurvePointId -> focused / 结果已定位
其他情况 -> available / 结果未定位
```

这些字段只存在于 `AnalysisPanel` 运行时派生中，不写入 localStorage，不属于项目保存 schema。

### 143.2 DOM 状态

`workbench-action-edit-feedback` 新增：

```html
data-result-focused
data-result-focus-status
```

新增状态标签：

```html
data-testid="workbench-action-edit-feedback-result-status"
```

当 `resultFocused=true` 时：

- `workbench-action-edit-feedback-result-focus` 显示 `结果已定位`。
- `workbench-action-edit-feedback-result-focus` 置为 disabled。

### 143.3 验证

当前测试覆盖：

- 最近编辑反馈条在 runtime point 已选中时写入 `data-result-focused="true"`。
- 最近编辑反馈条写入 `data-result-focus-status="focused"`。
- 状态标签显示 `结果已定位`。
- 结果定位按钮禁用且文本为 `结果已定位`。
- 贡献拆分和运行详情仍与反馈条 runtime state point 一致。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DK 应继续完善结果定位体验，优先让反馈条在用户选中其他结果点后清楚标记为未定位，并保留一键回到最近编辑结果点的路径。

## 144. 阶段 5-8DK：最近编辑结果回跳路径

阶段目标：

- 验证并固定最近编辑反馈条在用户切换到其他三值结果点后的未定位状态和回跳能力。

### 144.1 数据结构变化

本阶段不新增字段。

继续复用阶段 5-8DJ 的派生状态：

```js
resultFocused
resultFocusStatus
resultFocusLabel
runtimeStatePointId
runtimeDeltaCount
```

这些字段仍只存在于 `AnalysisPanel` 运行时派生中，不写入 localStorage，不属于项目保存 schema。

### 144.2 验证路径

当前测试覆盖：

- 最近编辑反馈条处于 `focused / 结果已定位`。
- 新增资源动作制造另一个 runtime state point。
- 选择资源曲线的其他 state point 后，最近编辑反馈条变为 `available / 结果未定位`。
- `workbench-action-edit-feedback-result-focus` 恢复可用并显示 `定位结果`。
- 点击该按钮后，运行详情回到最近编辑反馈条携带的 runtime state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DL 应继续完善 Workbench 主流程体验，优先减少最近编辑反馈、动作结果行、贡献拆分之间的重复信息。

## 145. 阶段 5-8DL：最近编辑摘要集中展示

阶段目标：

- 将最近编辑摘要的视觉展示集中到 `workbench-action-edit-feedback`，减少动作结果行和结果详情标题的重复文本。

### 145.1 数据结构变化

本阶段不新增字段。

继续复用：

```html
data-edit-source-field
data-edit-source-label
data-edit-source-summary
```

这些 DOM 状态仍保留在动作结果行和结果详情区，只是视觉摘要由集中反馈条承接。

### 145.2 展示规则

新增内部判断：

```js
shouldShowActionResultEditSource(entry)
isActionEditFeedbackForAction(actionId)
```

规则：

- 当 `actionEditFeedback.actionId === entry.actionId` 时，动作结果行不渲染 `workbench-action-result-edit-source`。
- 当 `actionEditFeedback.actionId === detail.actionId` 时，结果详情标题不再拼接编辑摘要。
- `workbench-action-edit-feedback` 继续显示 `formatActionEditSourceDisplay(source)` 并保留定位入口。

### 145.3 验证

当前测试覆盖：

- 动作结果行仍保留 `data-edit-source-summary="1 -> 2"`。
- 同一动作的 `workbench-action-result-edit-source` 不再渲染。
- 结果详情区仍保留 `data-edit-source-summary="1 -> 2"`。
- 结果详情标题不再重复显示 `等级变更 1 -> 2`。
- 最近编辑反馈条仍显示 `等级变更 1 -> 2`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DM 应继续完善 Workbench 主流程体验，优先检查贡献拆分与运行详情之间是否还有可收敛的重复摘要或状态标签。

## 146. 阶段 5-8DM：分析面板结果详情紧凑摘要

阶段目标：

- 减少分析面板内结果详情与独立“三值详情”面板之间的重复展示。

### 146.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

新增的是 `AnalysisPanel` 内部前端派生行：

```js
createCompactRuntimeResultRows(detail)
```

当前派生行 key：

```text
point
delta
cumulative
state-status
```

这些行只由 `selectedRuntimeResultDetail` 派生，用于分析面板紧凑展示。

### 146.2 DOM 状态

`workbench-action-result-detail-panel` 新增：

```html
data-detail-mode="compact"
data-full-detail-source="workbench-runtime-selected-detail"
```

含义：

- `compact` 表示分析面板内只展示定位摘要。
- `workbench-runtime-selected-detail` 表示完整运行明细由独立“三值详情”面板承接。

### 146.3 验证

当前测试覆盖：

- 动作结果详情面板写入 `data-detail-mode="compact"`。
- 动作结果详情面板写入 `data-full-detail-source="workbench-runtime-selected-detail"`。
- 紧凑摘要只保留 `point`、`delta`、`cumulative`、`state-status` 四类行。
- 贡献拆分和独立“三值详情”仍定位到同一个 runtime state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DN 应继续推进 Workbench 主流程 UI 的曲线交互和结果定位细节。

## 147. 阶段 5-8DN：资源曲线选中点摘要

阶段目标：

- 在资源曲线面板内补充当前选中三值点的就地摘要，减少用户在曲线、日志和独立详情面板之间来回确认的成本。

### 147.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

新增的是 `ResourceMonitorPanel` 内部前端派生：

```js
selectedRuntimeCurvePoint
selectedRuntimeCurvePointRows
```

派生来源：

```text
props.selectedStateCurvePointId
runtimeCurveSourceSeries
```

当前摘要行 key：

```text
point
action
delta
cumulative
state
```

这些行只用于资源曲线面板内的选中点摘要，不作为持久化数据。

### 147.2 DOM 状态

新增选中点摘要容器：

```html
data-testid="workbench-runtime-resource-chart-selection"
data-state-point-id
data-track-key
data-series-key
data-curve-mode
data-runtime-focus-source
```

`data-runtime-focus-source` 当前取值：

```text
manual
action-result
action-contribution
```

摘要行：

```html
data-testid="workbench-runtime-resource-chart-selection-row"
data-detail-key="point|action|delta|cumulative|state"
```

### 147.3 验证

当前测试覆盖：

- 点击运行资源曲线点后，选中点摘要出现并绑定同一个 `statePointId`。
- 手动曲线点选择时，摘要区写入 `data-runtime-focus-source="manual"`。
- 通过动作结果定位时，摘要区写入 `data-runtime-focus-source="action-result"`。
- 摘要区保留 `point`、`action`、`delta`、`cumulative`、`state` 五类行。
- 运行日志、资源曲线、时间轴 marker 和独立“三值详情”仍共享同一个选中 state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DO 应继续补曲线点前后切换或邻近点导航。

## 148. 阶段 5-8DO：资源曲线邻近点导航

阶段目标：

- 让用户能从当前选中三值点快速切换到前后邻近结果点，提升曲线巡检效率。

### 148.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

新增的是 `ResourceMonitorPanel` 内部前端派生：

```js
runtimeCurveNavigationPoints
selectedRuntimeCurvePointIndex
selectedRuntimeCurvePreviousPoint
selectedRuntimeCurveNextPoint
```

派生来源：

```text
runtimeCurveSourceSeries
props.selectedStateCurvePointId
```

排序规则：

```text
frameIndex -> sequenceIndex -> track order -> seriesIndex -> pointIndex
```

当前轨道顺序：

```text
enemyHpDamage -> enemyToughnessDamage -> selfEnergyChange
```

这些字段只用于资源曲线面板导航，不作为持久化数据。

### 148.2 DOM 状态

`workbench-runtime-resource-chart-selection` 新增：

```html
data-navigation-count
data-navigation-index
data-previous-state-point-id
data-next-state-point-id
```

新增按钮：

```html
data-testid="workbench-runtime-resource-chart-selection-prev"
data-testid="workbench-runtime-resource-chart-selection-next"
data-testid="workbench-runtime-resource-chart-selection-index"
```

按钮点击继续复用既有事件：

```js
select-runtime-state-point
```

### 148.3 验证

当前测试覆盖：

- 新增资源动作后，资源曲线存在多个 runtime state point。
- 选中第一个曲线点后，摘要区写入 `data-navigation-count > 1` 和 `data-navigation-index="0"`。
- 点击下一点后，资源曲线选中点、运行日志选中行和独立“三值详情”同步到 next state point。
- 点击上一点后，摘要区回到原 state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DP 应继续补从曲线点/三值详情反向定位对应动作和编辑控件的路径。

## 149. 阶段 5-8DP：三值结果反向定位动作

阶段目标：

- 从资源曲线选中点回到对应动作和编辑入口，让结果巡检能自然进入修轴。

### 149.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

新增的是前端事件和派生焦点：

```js
focus-runtime-action
focusRuntimeAction(payload)
```

事件 payload：

```js
{
  actionId: string,
  fieldKey: 'startMs',
  frameLabel: string,
  statePointId: string,
  trackKey: string
}
```

`Workbench` 会把该 payload 转换为既有 `actionEditFocus`：

```js
{
  actionId,
  fieldKey: 'startMs',
  label: '结果定位',
  changeSummary: '三值点 ... · 敌人 HP|敌人韧性|自身能量'
}
```

这些字段仍是前端派生焦点状态，不写入 localStorage，不属于项目保存 schema。

### 149.2 DOM 状态

`workbench-runtime-resource-chart-selection` 新增动作定位按钮：

```html
data-testid="workbench-runtime-resource-chart-selection-action-focus"
data-action-id
data-focus-field="startMs"
data-state-point-id
```

点击后现有组件会进入：

```html
workbench-timeline-action[data-edit-focused="true"]
workbench-action-edit-control[data-edit-field="startMs"][data-edit-focused="true"]
```

### 149.3 验证

当前测试覆盖：

- 选中资源曲线点后，动作定位按钮携带对应 `actionId` 和 `startMs` 焦点字段。
- 点击动作定位按钮后，时间轴对应动作进入选中和编辑焦点状态。
- 时间轴动作写入 `data-edit-focus-label="结果定位"`。
- 属性面板开始时间控件进入 `data-edit-focused="true"`，焦点摘要包含三值轨道。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DQ 应继续串起“定位动作 -> 修改字段 -> 结果回看”的编辑反馈闭环。

## 150. 阶段 5-8DQ：结果定位编辑反馈闭环

阶段目标：

- 标记从三值结果定位进入编辑后的最近编辑来源，并保留回看刷新后结果点的路径。

### 150.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`actionEditFocus` 新增前端派生字段：

```js
editOrigin: 'runtime-focus' | ''
originStatePointId: string
originTrackKey: string
originFrameLabel: string
```

`actionEditSource` 新增前端派生字段：

```js
editOrigin: 'runtime-focus' | ''
originLabel: string
originStatePointId: string
originTrackKey: string
originFrameLabel: string
```

派生规则：

```text
actionEditFocus.editOrigin === 'runtime-focus'
且 actionEditFocus.actionId === editedActionId
-> 最近编辑来源继承 runtime origin
```

这些字段只存在于 Workbench 前端状态，不写入 localStorage，不属于项目保存 schema。

### 150.2 DOM 状态

`workbench-action-edit-feedback` 新增：

```html
data-edit-origin
data-origin-state-point-id
data-origin-track-key
data-origin-frame-label
```

新增来源标签：

```html
data-testid="workbench-action-edit-feedback-origin"
```

刷新后结果点仍使用既有字段：

```html
data-runtime-state-point-id
```

### 150.3 验证

当前测试覆盖：

- 从资源曲线点点击 `定位动作` 后修改 `startMs`。
- 最近编辑反馈条写入 `data-edit-origin="runtime-focus"`。
- 最近编辑反馈条保留原始 `data-origin-state-point-id` 和 `data-origin-track-key`。
- 最近编辑反馈条显示 `来自结果定位`。
- 修改后 `data-runtime-state-point-id` 指向刷新后的结果点。
- 点击 `定位结果` 后，独立“三值详情”切到刷新后的 runtime state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DR 应补独立“三值详情”面板中的动作定位/编辑入口。

## 151. 阶段 5-8DR：三值详情动作定位入口

阶段目标：

- 让独立“三值详情”面板也能进入与资源曲线一致的修轴闭环。

### 151.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`RuntimeSelectedDetailPanel` 新增前端事件：

```js
focus-runtime-action
```

事件 payload 复用阶段 5-8DP：

```js
{
  actionId: string,
  fieldKey: 'startMs',
  frameLabel: string,
  statePointId: string,
  trackKey: string
}
```

`Workbench` 继续使用既有 `focusRuntimeAction()` 处理该事件。

### 151.2 DOM 状态

`RuntimeSelectedDetailPanel` 新增按钮：

```html
data-testid="workbench-runtime-selected-detail-action-focus"
data-action-id
data-focus-field="startMs"
data-state-point-id
```

点击后继续进入既有状态：

```html
workbench-timeline-action[data-edit-focused="true"]
workbench-action-edit-control[data-edit-field="startMs"][data-edit-focused="true"]
workbench-action-edit-feedback[data-edit-origin="runtime-focus"]
```

### 151.3 验证

当前测试覆盖：

- 运行日志选中结果点后，独立“三值详情”显示动作定位按钮。
- 点击三值详情动作定位按钮后，对应时间轴动作进入选中和编辑焦点状态。
- 属性面板开始时间控件进入编辑焦点状态。
- 修改开始时间后，最近编辑反馈条继续保留 `runtime-focus` origin 和原始 state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、39 条测试。
- `npm run test -- --run`：通过，13 个测试文件、113 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DS 应补事件日志详情中的动作定位入口。

## 152. 阶段 5-8DS：事件日志动作定位入口

阶段目标：

- 让事件日志详情也能进入与资源曲线和三值详情一致的修轴闭环。

### 152.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`EventLogPanel` 新增前端事件：

```js
focus-runtime-action
```

事件 payload 复用阶段 5-8DP：

```js
{
  actionId: string,
  fieldKey: 'startMs',
  frameLabel: string,
  statePointId: string,
  trackKey: string
}
```

payload 来源：

```text
matchedRuntimeSelectedDetail -> selectedRuntimeLog fallback
```

`Workbench` 继续使用既有 `focusRuntimeAction()` 处理该事件。

### 152.2 DOM 状态

`EventLogPanel` 运行日志详情新增按钮：

```html
data-testid="workbench-runtime-sim-log-action-focus"
data-action-id
data-focus-field="startMs"
data-state-point-id
```

点击后继续进入既有状态：

```html
workbench-timeline-action[data-edit-focused="true"]
workbench-action-edit-control[data-edit-field="startMs"][data-edit-focused="true"]
workbench-action-edit-feedback[data-edit-origin="runtime-focus"]
```

### 152.3 验证

当前测试覆盖：

- 运行日志详情显示动作定位按钮，并携带当前日志 state point。
- 点击事件日志详情动作定位按钮后，对应时间轴动作进入选中和编辑焦点状态。
- 属性面板开始时间控件进入编辑焦点状态。
- 修改开始时间后，最近编辑反馈条继续保留 `runtime-focus` origin 和原始 state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DT 应收敛属性面板内的编辑焦点提示与可操作控件。

## 153. 阶段 5-8DT：属性面板编辑焦点提示

阶段目标：

- 让属性面板内被结果定位命中的编辑控件更明确地显示自身来源和用途。

### 153.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`PropertiesPanel` 动作编辑控件新增前端 DOM 派生状态：

```html
data-edit-focus-label
data-edit-focus-origin
```

继续复用既有字段：

```html
data-edit-focused
data-edit-focus-summary
```

派生来源：

```text
props.actionEditFocus.label
props.actionEditFocus.editOrigin
props.actionEditFocus.changeSummary
```

### 153.2 展示规则

当控件满足：

```text
data-edit-focused="true"
```

控件通过统一 CSS 显示：

```text
{data-edit-focus-label} · {data-edit-focus-summary}
```

当：

```text
data-edit-focus-origin="runtime-focus"
```

提示使用 runtime 结果定位样式。

### 153.3 验证

当前测试覆盖：

- 从独立“三值详情”入口定位动作后，属性面板 `startMs` 控件写入 `data-edit-focus-label="结果定位"`。
- 同一控件写入 `data-edit-focus-origin="runtime-focus"`。
- 同一控件摘要包含三值轨道。
- 从事件日志详情入口定位动作后，也能得到同一组属性面板焦点状态。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DU 应补编辑后的结果回看提示，区分原始结果点和刷新后结果点。

## 154. 阶段 5-8DU：编辑反馈结果点映射

阶段目标：

- 在最近编辑反馈条中明确区分编辑来源的原始结果点和当前刷新后的结果点。

### 154.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`AnalysisPanel` 的 `actionEditFeedback` 新增前端派生字段：

```js
originPointDisplay: string
runtimePointDisplay: string
hasResultPointMap: boolean
```

派生来源：

```text
actionEditSource.originStatePointId
actionEditSource.originFrameLabel
actionEditSource.originTrackKey
runtimeTraceByActionId[actionId].firstStatePointId
runtimeTraceByActionId[actionId].count
resultFocusStatus
```

### 154.2 DOM 状态

`workbench-action-edit-feedback` 内新增结果点映射容器：

```html
data-testid="workbench-action-edit-feedback-result-map"
data-origin-state-point-id
data-runtime-state-point-id
```

映射行：

```html
data-testid="workbench-action-edit-feedback-result-map-row"
data-result-point-key="origin|runtime"
```

含义：

- `origin`：编辑前定位来源的原始结果点。
- `runtime`：当前动作刷新后的可定位结果点。

### 154.3 验证

当前测试覆盖：

- 从资源曲线点定位动作后修改 `startMs`。
- 最近编辑反馈条结果点映射保留原始 state point。
- 最近编辑反馈条结果点映射保留刷新后 state point。
- 原始 state point 与刷新后 state point 不同。
- 映射行显示 `原结果`、`刷新后` 和三值轨道/定位状态。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DV 应补刷新后结果点在资源曲线选中点摘要中的同步提示。

## 155. 阶段 5-8DV：资源曲线刷新后结果上下文

阶段目标：

- 让资源曲线选中点摘要同步最近编辑反馈条中的刷新后结果点状态。

### 155.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`Workbench` 新增前端派生的 `actionEditResultContext`，并传给 `ResourceMonitorPanel`：

```js
{
  status: 'refreshed-edit-result',
  actionId: string,
  fieldKey: string,
  label: string,
  changeSummary: string,
  originStatePointId: string,
  originTrackKey: string,
  originFrameLabel: string,
  runtimeStatePointId: string,
  runtimeTrackKey: string
}
```

派生来源：

```text
actionEditSource
threeValueRuntimeProjection.simLog[]
threeValueRuntimeProjection.enemyStateCurve.points[]
threeValueRuntimeProjection.selfEnergyCurveByActor[].points[]
```

`ResourceMonitorPanel` 内部新增 `selectedRuntimeCurveResultContext`，只在当前选中资源曲线点的 `statePointId` 等于 `actionEditResultContext.runtimeStatePointId` 时生效。

### 155.2 DOM 状态

资源曲线选中点摘要新增状态：

```html
data-testid="workbench-runtime-resource-chart-selection"
data-result-context-status="refreshed-edit-result"
data-result-context-action-id
data-result-context-origin-state-point-id
```

摘要来源标签新增：

```html
data-testid="workbench-runtime-resource-chart-selection-source"
data-result-context-active="true|false"
```

含义：

- `data-result-context-active="false"`：普通手动选择、动作结果定位或贡献拆分定位。
- `data-result-context-active="true"`：当前选中点是最近编辑后的刷新后结果点，来源标签显示 `刷新后结果`。

### 155.3 验证

当前测试覆盖：

- 手动选择资源曲线点时，摘要来源显示 `手动选择`。
- 从资源曲线定位动作后修改 `startMs`。
- 点击最近编辑反馈条 `定位结果` 后，资源曲线摘要选中刷新后的 state point。
- 刷新后结果摘要写入 `data-result-context-status="refreshed-edit-result"`。
- 刷新后结果摘要保留原始结果点 ID 和 action ID。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DW 应继续压缩结果定位后的编辑路径，让资源曲线、三值详情、模拟日志和动作属性面板之间的当前编辑上下文更紧凑一致。

## 156. 阶段 5-8DW：结果定位编辑焦点同步状态

阶段目标：

- 让三值详情、模拟日志和动作属性面板共享结果定位后的当前编辑焦点状态。

### 156.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`Workbench` 将已有的前端状态 `actionEditFocus` 传给：

```text
RuntimeSelectedDetailPanel
EventLogPanel
```

两个面板仅在以下条件同时满足时派生同步状态：

```text
actionEditFocus.editOrigin === "runtime-focus"
actionEditFocus.actionId === 当前详情 actionId
actionEditFocus.originStatePointId === 当前详情 statePointId
```

派生出的状态结构：

```js
{
  status: 'edit-focus-synced',
  actionId: string,
  fieldKey: string,
  label: string,
  statePointId: string,
  summary: string
}
```

### 156.2 DOM 状态

三值详情新增：

```html
data-testid="workbench-runtime-selected-detail-edit-context"
data-edit-context-status="edit-focus-synced"
data-action-id
data-edit-focus-field
data-edit-focus-label
data-state-point-id
```

模拟日志详情新增：

```html
data-testid="workbench-runtime-sim-log-edit-context"
data-edit-context-status="edit-focus-synced"
data-action-id
data-edit-focus-field
data-edit-focus-label
data-state-point-id
```

含义：

- 状态存在：当前详情或日志点已经把编辑焦点同步到动作属性面板。
- 状态不存在：尚未从该结果点进入动作编辑，或当前编辑焦点来自其他动作/其他 state point。

### 156.3 验证

当前测试覆盖：

- 三值详情点击 `定位动作` 前，不显示同步状态。
- 三值详情点击 `定位动作` 后，显示 `edit-focus-synced`。
- 模拟日志点击 `定位动作` 前，不显示同步状态。
- 模拟日志点击 `定位动作` 后，显示 `edit-focus-synced`。
- 两个入口仍会同步属性面板 `startMs` 控件的 `runtime-focus` 高亮。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DX 应补结果定位后的快捷往返，让编辑、结果回看和日志定位之间的切换更少。

## 157. 阶段 5-8DX：属性面板结果回看入口

阶段目标：

- 在动作属性面板提供结果定位后的快捷回看入口，减少编辑和结果点之间的往返成本。

### 157.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`PropertiesPanel` 新增 prop：

```js
actionEditResultContext: Object | null
```

该 prop 复用阶段 5-8DV 已有的前端派生状态。属性面板内部新增 `runtimeResultReturnContext`：

```js
{
  status: 'origin-result' | 'refreshed-edit-result',
  actionId: string,
  fieldKey: string,
  label: string,
  summary: string,
  originStatePointId: string,
  statePointId: string
}
```

派生规则：

```text
actionEditFocus.editOrigin === "runtime-focus"
actionEditFocus.actionId === selectedAction.id
```

当 `actionEditResultContext.runtimeStatePointId` 可用时：

```text
status = "refreshed-edit-result"
statePointId = actionEditResultContext.runtimeStatePointId
```

否则：

```text
status = "origin-result"
statePointId = actionEditFocus.originStatePointId
```

### 157.2 DOM 状态

属性面板动作编辑区新增：

```html
data-testid="workbench-action-edit-result-return"
data-return-status="origin-result|refreshed-edit-result"
data-action-id
data-origin-state-point-id
data-state-point-id
```

按钮：

```html
data-testid="workbench-action-edit-result-return-button"
data-state-point-id
```

点击按钮会向 `Workbench` 发出 `return-runtime-result`，由 Workbench 复用动作结果定位流程选中对应 runtime state point。

### 157.3 验证

当前测试覆盖：

- 未进入结果定位编辑时，属性面板不显示结果回看入口。
- 点击三值详情 `定位动作` 后，入口显示 `origin-result` 并指向来源 state point。
- 修改 `startMs` 后，入口切换为 `refreshed-edit-result` 并指向刷新后的 state point。
- 点击 `回到结果点` 后，三值详情选中刷新后的 runtime state point。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DY 应补结果回看后的当前动作/结果区域状态一致性，让用户更少依赖手动筛选或滚动确认当前位置。

## 158. 阶段 5-8DY：动作结果当前位置同步状态

阶段目标：

- 在结果回看后，让动作结果行和结果详情区明确显示当前 runtime state point 已经对齐。

### 158.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`AnalysisPanel` 复用已有：

```text
selectedStateCurvePointId
runtimeTraceByActionId[actionId].statePointIds
```

新增前端派生状态：

```js
getActionResultLocationStatus(entry): 'selected-result' | 'available'
getActionResultSelectedStatePointId(entry): string
```

当 `selectedStateCurvePointId` 属于当前动作 runtime trace 时：

```text
status = "selected-result"
selectedStatePointId = selectedStateCurvePointId
```

否则：

```text
status = "available"
selectedStatePointId = ""
```

### 158.2 DOM 状态

动作结果行新增：

```html
data-testid="workbench-action-result-source-row"
data-result-location-status="selected-result|available"
data-selected-state-point-id
```

当状态为 `selected-result` 时显示：

```html
data-testid="workbench-action-result-location-status"
```

结果详情区新增：

```html
data-testid="workbench-action-result-detail-panel"
data-result-location-status="selected-result"
data-selected-state-point-id
```

详情区状态标签：

```html
data-testid="workbench-action-result-detail-location-status"
```

含义：

- `selected-result`：当前选中的 runtime state point 已经映射到该动作结果行/详情。
- `available`：该动作有 runtime trace，但当前选中的 state point 不属于该动作结果。

### 158.3 验证

当前测试覆盖：

- 属性面板回看刷新后结果点后，动作结果行 `data-selected="true"`。
- 同一行写入 `data-result-location-status="selected-result"`。
- 同一行写入刷新后的 `data-selected-state-point-id`。
- 结果详情区写入同一状态和同一 selected state point。
- 两处都显示 `当前位置已同步`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8DZ 应补当前结果定位后的筛选/导航反馈，让日志、曲线和结果面板围绕同一 state point 工作时更可见。

## 159. 阶段 5-8DZ：模拟日志导航同步状态

阶段目标：

- 让模拟日志明确显示当前选中 runtime state point 是否已经进入当前日志筛选和导航位置。

### 159.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`EventLogPanel` 复用已有：

```text
selectedStateCurvePointId
runtimeProjection.simLog[]
filteredRuntimeSimLogRows
```

新增前端派生状态 `runtimeLogNavigationStatus`：

```js
{
  status: 'none' | 'synced' | 'filtered-out' | 'missing',
  label: string,
  detail: string,
  statePointId: string,
  navigationCount: number,
  navigationIndex: number,
  sourceCount: number,
  sourceIndex: number
}
```

状态含义：

- `none`：当前没有选中 runtime state point。
- `synced`：当前 state point 已进入当前日志筛选列表。
- `filtered-out`：当前 state point 存在于全量日志，但被当前筛选隐藏。
- `missing`：当前 state point 不在模拟日志中。

### 159.2 DOM 状态

模拟日志新增导航同步条：

```html
data-testid="workbench-runtime-sim-log-navigation"
data-navigation-status="synced|filtered-out|missing"
data-state-point-id
data-navigation-index
data-navigation-count
data-source-index
data-source-count
```

含义：

- `data-navigation-index`：当前筛选列表中的 0 基索引；筛选外或缺失时为 `-1`。
- `data-source-index`：全量模拟日志中的 0 基索引；缺失时为 `-1`。
- `data-state-point-id`：当前正在同步/追踪的 runtime state point。

### 159.3 验证

当前测试覆盖：

- 属性面板回看刷新后结果点后，模拟日志导航显示 `synced`。
- HP state point 被能量日志筛选隐藏后，模拟日志导航显示 `filtered-out`。
- 筛选外状态写入 `data-navigation-index="-1"`。
- 点击 `显示日志` 后，模拟日志导航切回 `synced`。
- 同步状态写入当前 state point 和当前筛选 index。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一阶段 5-8EA 应整理结果定位链路的主路径提示，减少重复状态标签，让当前动作、当前结果点和当前日志位置的关系更清楚。

## 160. 阶段 5-8EA：最近编辑定位链路摘要

阶段目标：

- 把最近编辑后的动作、结果点和详情同步状态压缩为一条主路径摘要。

### 160.1 数据结构变化

本阶段不新增保存字段，不变更 `Project` schema、simulation 输出或 localStorage 数据。

`AnalysisPanel` 的 `actionEditFeedback` 新增前端派生字段：

```js
locationChain: {
  status: 'synced' | 'pending' | 'unavailable',
  actionSynced: boolean,
  resultSynced: boolean,
  detailSynced: boolean,
  syncedCount: number,
  totalCount: number,
  label: string,
  detail: string
}
```

派生依据：

```text
selectedActionId
selectedStateCurvePointId
runtimeSelectedDetail.statePointId
actionEditFeedback.runtimeStatePointId
```

当前固定检查三项：

```text
动作是否已选中
刷新后结果点是否已定位
结果详情是否已同步
```

### 160.2 DOM 状态

最近编辑反馈条新增：

```html
data-testid="workbench-action-edit-feedback-location-chain"
data-chain-status="synced|pending|unavailable"
data-chain-synced-count
data-chain-total-count
data-action-synced="true|false"
data-result-synced="true|false"
data-detail-synced="true|false"
```

含义：

- `synced`：动作、结果点、结果详情三项全部同步。
- `pending`：存在刷新后结果点，但仍有至少一项未同步。
- `unavailable`：当前动作没有可用刷新后结果点。

### 160.3 验证

当前测试覆盖：

- 属性面板回看刷新后结果点后，定位链路显示 `synced`。
- 同步数为 `3/3`。
- 动作、结果、详情三个布尔状态都为 `true`。
- 摘要文字包含 `动作已选中`、`结果已定位`、`详情已同步`。

阶段验收：

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、40 条测试。
- `npm run test -- --run`：通过，13 个测试文件、114 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

后续不再继续 5-8EB/EC 这类微型状态标签阶段；下一步按生成层、运行时层、UI 主流程三个大能力块推进。

## 161. 生成层能力块：标准合同入口模块化

本阶段属于生成层。

### 161.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 161.2 新增模块

新增生成层入口：

```text
src/simulation/generation/threeValueGenerationLayer.js
```

该模块导出：

```js
createThreeValueGenerationLayer({ scenario, stateCurves })
compareThreeValueGenerationDeltas(left, right)
THREE_VALUE_DELTA_FIELD_BY_TRACK_KEY
THREE_VALUE_DELTA_FIELDS
```

`THREE_VALUE_DELTA_FIELDS` 当前固定为：

```js
['hpDelta', 'toughnessDelta', 'energyDelta']
```

`THREE_VALUE_DELTA_FIELD_BY_TRACK_KEY` 当前固定为：

```js
{
  enemyHpDamage: 'hpDelta',
  enemyToughnessDamage: 'toughnessDelta',
  selfEnergyChange: 'energyDelta'
}
```

### 161.3 接线变化

`projectSimulationResult()` 的生成层接线从 projection 内部函数改为：

```js
createThreeValueGenerationLayer({
  scenario,
  stateCurves: threeValueCurveFramework.stateCurves
})
```

runtime applied delta 排序改为复用 generation 模块：

```js
compareThreeValueGenerationDeltas
```

### 161.4 标准合同

生成层仍输出：

```text
Action -> Hit -> ThreeValueDelta
```

标准 delta 继续包含：

```text
actionId
hitKey
hitIndex
frameIndex
timeMs
trackKey
layerKey
delta
hpDelta
toughnessDelta
energyDelta
sourceKind
sourceIds
confidence
calculator
calculatorKey
calculationKind
calculationStatus
calculationReplaceable
applied
replaceable
```

### 161.5 验证

新增测试：

```text
src/__tests__/simulation/threeValueGenerationLayer.test.js
```

当前验证：

- 独立 generation 测试直接输入最小 state curve，并生成 action / hit / delta 标准分组。
- 既有 `firstVerticalSliceSimulation.test.js` 继续验证完整 simulation 结果、runtime projection 和三值曲线结果不变。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationLayer.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，2 个测试文件、14 条测试。
- `npm run test -- --run`：通过，14 个测试文件、115 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一步应进入运行时层能力块，把 runtime projection 的曲线、日志和 summary 继续模块化为只消费 generation layer applied deltas 的稳定入口。

## 162. 运行时层能力块：Runtime Projection 入口模块化

本阶段属于运行时层。

### 162.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 162.2 新增模块

新增运行时入口：

```text
src/simulation/runtime/threeValueRuntimeProjection.js
```

该模块导出：

```js
createThreeValueRuntimeProjection({
  scenario,
  threeValueGenerationLayer
})

createSelfEnergyDeltaSummaryByActor(selfEnergyCurveByActor)
```

### 162.3 接线变化

`projectSimulationResult()` 的运行时层接线从 projection 内部函数改为：

```js
createThreeValueRuntimeProjection({
  scenario,
  threeValueGenerationLayer
})
```

顶层 summary 的自身能量角色摘要继续由 runtime 输出派生：

```js
createSelfEnergyDeltaSummaryByActor(
  threeValueRuntimeProjection.selfEnergyCurveByActor
)
```

### 162.4 Runtime 消费边界

runtime projection 当前只消费 generation layer 中的 applied delta：

```text
threeValueGenerationLayer.deltas[].applied === true
```

runtime 输出仍保持：

```text
threeValueRuntimeProjection.enemyStateCurve
threeValueRuntimeProjection.selfEnergyCurveByActor
threeValueRuntimeProjection.simLog
threeValueRuntimeProjection.summary
```

其中 `candidate / sampled / placeholder` delta 仍停留在 generation layer，用于来源追溯和诊断，不进入 runtime 的曲线、日志和最终 summary。

### 162.5 验证

新增测试：

```text
src/__tests__/simulation/threeValueRuntimeProjection.test.js
```

当前验证：

- 独立 runtime 测试直接输入包含 applied 与 candidate 的 generation layer。
- 测试确认 runtime 只把 applied delta 写入 `enemyStateCurve`、`selfEnergyCurveByActor` 和 `simLog`。
- 测试确认 `summary.inputDeltaCount` 统计全部 generation delta，但 `summary.appliedDeltaCount`、曲线点和 simLog 只统计 applied delta。
- 测试确认 `createSelfEnergyDeltaSummaryByActor()` 继续从 runtime actor curve 派生顶层自身能量摘要。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/threeValueGenerationLayer.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，3 个测试文件、15 条测试。
- `npm run test -- --run`：通过，15 个测试文件、116 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一步应进入 UI 主流程能力块，围绕 Endaxis 式完整流程推进：排轴动作编辑 -> 运行模拟 -> 资源曲线监控 -> 日志/详情查看 -> 回到动作修改。

## 163. UI 主流程能力块：Workbench 主流程控制条

本阶段属于 UI 主流程。

### 163.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 163.2 新增组件

新增：

```text
src/features/workbench/WorkbenchFlowPanel.vue
```

该组件读取：

```text
selectedAction
threeValueRuntimeProjection
runtimeSelectedDetail
actionEditResultContext
```

该组件发出：

```text
open-runtime-results
focus-runtime-action
return-runtime-result
```

### 163.3 Workbench 接线

`Workbench.vue` 在 `ScenarioHeader` 和 `workbench-grid` 之间接入：

```vue
<WorkbenchFlowPanel
  :selected-action="selectedAction"
  :runtime-projection="simulationResult.threeValueRuntimeProjection"
  :runtime-selected-detail="runtimeSelectedDetail"
  :action-edit-result-context="actionEditResultContext"
/>
```

事件复用既有主路径函数：

```text
open-runtime-results -> focusThreeValueCalculatorScope('runtime')
focus-runtime-action -> focusRuntimeAction()
return-runtime-result -> returnRuntimeResultFromProperties()
```

### 163.4 DOM 状态

新增主流程面板：

```html
data-testid="workbench-flow-panel"
data-action-id
data-runtime-sim-log-count
data-runtime-detail-action-id
data-runtime-detail-state-point-id
data-edit-result-state-point-id
```

新增主流程按钮：

```html
data-testid="workbench-flow-open-runtime"
data-testid="workbench-flow-edit-runtime-action"
data-testid="workbench-flow-return-edit-result"
```

### 163.5 验证

Workbench 测试新增覆盖：

- 初始状态下主流程条显示当前动作和 runtime 日志数量。
- 初始状态下 `查看运行结果` 可用，`编辑结果动作` 与 `回到刷新结果` 在缺少对应上下文时禁用。
- 点击 `查看运行结果` 后选中 runtime state point。
- 点击 `编辑结果动作` 后，属性面板动作编辑焦点来源为 `runtime-focus`。
- 修改动作后，主流程条拿到刷新后的 runtime state point。
- 点击 `回到刷新结果` 后，runtime detail 和动作结果行同步到刷新后的 state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、41 条测试。
- `npm run test -- --run`：通过，15 个测试文件、117 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一步 UI 主流程能力块应继续围绕完整工作区节奏推进，不再拆成单个状态标签或提示文案阶段。

## 164. UI 主流程能力块：主流程运行结果导航

本阶段属于 UI 主流程。

### 164.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 164.2 WorkbenchFlowPanel 输入变化

`WorkbenchFlowPanel` 新增输入：

```text
selectedStateCurvePointId
```

该字段用于在主流程条内判断当前选中的 runtime state point 位于第几个 applied runtime 结果。

### 164.3 WorkbenchFlowPanel 事件变化

`WorkbenchFlowPanel` 新增事件：

```text
select-runtime-state-point
```

`Workbench.vue` 接线为：

```text
select-runtime-state-point -> selectRuntimeFlowStatePoint()
```

### 164.4 DOM 状态

`workbench-flow-panel` 新增：

```html
data-runtime-navigation-count
data-runtime-navigation-index
data-runtime-next-state-point-id
data-runtime-previous-state-point-id
```

新增主流程运行结果导航：

```html
data-testid="workbench-flow-runtime-navigation"
data-testid="workbench-flow-runtime-navigation-index"
data-testid="workbench-flow-runtime-previous"
data-testid="workbench-flow-runtime-next"
```

### 164.5 运行时点 ID

主流程条复用：

```js
createRuntimeStateCurvePointId(row, point)
```

输入来自：

```text
threeValueRuntimeProjection.simLog[]
threeValueRuntimeProjection.enemyStateCurve.points[]
threeValueRuntimeProjection.selfEnergyCurveByActor[].points[]
```

不新增独立 runtime point ID 规则。

### 164.6 验证

Workbench 测试新增覆盖：

- 默认单 runtime 结果时，导航数量为 1，未选中时索引为 `-/1`，前后按钮禁用。
- 添加资源动作后，主流程条 runtime 导航数量为 2。
- 点击下一个 runtime 结果后，`runtimeSelectedDetail.statePointId` 切到下一个 state point。
- 点击上一个 runtime 结果后，`runtimeSelectedDetail.statePointId` 回到上一个 state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

下一步 UI 主流程能力块应继续围绕完整工作区节奏和编辑体验推进，不再拆成单个状态标签或提示文案阶段。

## 165. UI 主流程能力块：运行结果同步当前动作

本阶段属于 UI 主流程。

### 165.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 165.2 Workbench 主流程接线变化

`WorkbenchFlowPanel` 的运行结果导航事件仍为：

```text
select-runtime-state-point
```

`Workbench.vue` 将主流程条来源的事件接到：

```text
selectRuntimeFlowStatePoint(pointId)
```

该函数先复用既有 `selectRuntimeStatePoint(pointId)` 更新当前 runtime state point，再调用 `selectActionFromRuntimeStatePoint(pointId)` 同步当前动作。

### 165.3 runtime state point 解析

新增 Workbench 内部派生函数：

```text
findRuntimeStatePointContextById(runtimeProjection, statePointId)
selectActionFromRuntimeStatePoint(pointId)
```

解析来源仍是：

```text
threeValueRuntimeProjection.simLog[]
threeValueRuntimeProjection.enemyStateCurve.points[]
threeValueRuntimeProjection.selfEnergyCurveByActor[].points[]
createRuntimeStateCurvePointId(row, point)
```

不新增 runtime point ID 规则，不改变 simulation 输出结构。

### 165.4 行为边界

- `openRuntimeResultsFlow()` 进入 runtime 视角后，会同步当前动作到首条 runtime 结果所属动作。
- 主流程条前后切换 runtime 结果时，会同步当前动作到目标 runtime sim log 的 `actionId`。
- 资源曲线、日志、状态曲线的普通选点仍使用既有 `selectRuntimeStatePoint()` 行为，不强制切换当前动作。

### 165.5 验证

Workbench 测试新增覆盖：

- 添加资源动作后，点击主流程条 `查看运行结果` 会把当前动作切到首条 runtime 结果所属动作。
- 点击主流程条下一个 runtime 结果后，当前动作切到第二条结果所属动作。
- 点击主流程条上一个 runtime 结果后，当前动作回到第一条结果所属动作。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 166. UI 主流程能力块：时间轴下方资源监控区

本阶段属于 UI 主流程。

### 166.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 166.2 Workbench DOM 布局变化

`Workbench.vue` 新增资源监控区域：

```html
data-testid="workbench-resource-area"
```

`ResourceMonitorPanel` 从右侧 `side-stack` 移到该区域中，仍消费原有输入：

```text
resourceTimeline
threeValueRuntimeProjection
selectedStateCurvePointId
runtimeFocusSource
actionEditResultContext
summary
diagnostics
```

事件接线保持不变：

```text
select-runtime-state-point -> selectRuntimeStatePoint()
focus-runtime-action -> focusRuntimeAction()
```

### 166.3 网格区域变化

`workbench-grid` 新增 `resources` grid area：

```text
actions timeline  analysis
actions resources analysis
actions events    analysis
```

窄屏布局也保留 `resources` 区域，移动端顺序为：

```text
actions -> timeline -> resources -> analysis -> events
```

### 166.4 验证

Workbench 测试新增覆盖：

- `workbench-resource-area` 存在。
- `workbench-resource-area` 内包含 `workbench-runtime-resource-monitor`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 167. UI 主流程能力块：日志详情回看刷新结果

本阶段属于 UI 主流程。

### 167.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 167.2 EventLogPanel 输入变化

`EventLogPanel` 新增输入：

```text
actionEditResultContext
```

该输入来自 `Workbench.vue` 的既有派生上下文，用于判断当前 runtime-focus 编辑是否已经产生刷新后的 runtime state point。

### 167.3 EventLogPanel 事件变化

`EventLogPanel` 新增事件：

```text
return-runtime-result
```

`Workbench.vue` 接线为：

```text
return-runtime-result -> returnRuntimeResultFromProperties()
```

该事件复用既有回看逻辑，不新增平行状态。

### 167.4 DOM 变化

事件日志详情新增回看按钮：

```html
data-testid="workbench-runtime-sim-log-return-result"
data-action-id
data-origin-state-point-id
data-return-status
data-state-point-id
```

当日志详情对应的动作处于 `runtime-focus` 编辑来源，并且 `actionEditResultContext.runtimeStatePointId` 可用时显示。

### 167.5 验证

Workbench 测试新增覆盖：

- 从模拟日志详情点击 `定位动作` 后，编辑焦点进入 `runtime-focus`。
- 修改开始时间后，日志详情回看按钮携带来源 state point 与刷新后 state point。
- 点击日志详情回看按钮后，`RuntimeSelectedDetailPanel` 和模拟日志导航同步到刷新后的 state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 168. UI 主流程能力块：三值详情回看刷新结果

本阶段属于 UI 主流程。

### 168.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 168.2 RuntimeSelectedDetailPanel 输入变化

`RuntimeSelectedDetailPanel` 新增输入：

```text
actionEditResultContext
```

该输入来自 `Workbench.vue` 的既有派生上下文，用于判断三值详情当前对应的 runtime-focus 编辑是否已经产生刷新后的 runtime state point。

### 168.3 RuntimeSelectedDetailPanel 事件变化

`RuntimeSelectedDetailPanel` 新增事件：

```text
return-runtime-result
```

`Workbench.vue` 接线为：

```text
return-runtime-result -> returnRuntimeResultFromProperties()
```

该事件复用既有回看逻辑，不新增平行状态。

### 168.4 DOM 变化

三值详情面板新增回看按钮：

```html
data-testid="workbench-runtime-selected-detail-return-result"
data-action-id
data-origin-state-point-id
data-return-status
data-state-point-id
```

当旧 runtime state point 已随动作编辑失效但刷新结果可用时，三值详情面板仍保留轻量回看上下文：

```html
data-testid="workbench-runtime-selected-detail-return-context"
data-action-id
data-origin-state-point-id
data-state-point-id
```

### 168.5 验证

Workbench 测试新增覆盖：

- 三值详情定位动作前不显示回看入口。
- 修改开始时间后，三值详情回看按钮携带来源 state point 与刷新后 state point。
- 点击三值详情回看按钮后，运行详情、动作结果行和模拟日志导航同步到刷新后的 state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 169. UI 主流程能力块：统一 runtime 回看上下文

本阶段属于 UI 主流程。

### 169.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 169.2 新增共享 helper

新增文件：

```text
src/features/workbench/runtimeResultReturnContext.js
```

导出：

```js
createRuntimeResultReturnContext({
  actionId,
  focus,
  resultContext,
  originStatePointId,
  allowOriginResult,
})
```

输入含义：

- `actionId`：当前入口对应动作。
- `focus`：Workbench 的 `actionEditFocus`。
- `resultContext`：Workbench 的 `actionEditResultContext`。
- `originStatePointId`：当前入口限定的来源 runtime state point；不传时使用 `focus.originStatePointId`。
- `allowOriginResult`：是否允许尚未产生刷新结果时返回来源结果。

返回值仍沿用现有字段：

```text
status
actionId
fieldKey
label
summary
originStatePointId
statePointId
```

### 169.3 接入面板

以下组件改为复用该 helper：

```text
PropertiesPanel.vue
EventLogPanel.vue
RuntimeSelectedDetailPanel.vue
```

`PropertiesPanel` 使用 `allowOriginResult: true`，保留来源结果回看。

`EventLogPanel` 与 `RuntimeSelectedDetailPanel` 只在刷新后结果可用时显示回看入口。

### 169.4 验证

Workbench 测试继续覆盖：

- 属性面板来源结果与刷新后结果回看。
- 日志详情刷新后结果回看。
- 三值详情刷新后结果回看。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 170. UI 主流程能力块：日志详情承接三值详情

本阶段属于 UI 主流程。

### 170.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 170.2 EventLogPanel 派生状态

新增 `runtimeLogDetailHandoff` computed，仅当 `matchedRuntimeSelectedDetail` 存在时返回：

```text
source
statePointId
label
detail
```

`source` 固定为 `runtime-selected-detail`，`statePointId` 来自 `matchedRuntimeSelectedDetail.statePointId`。

### 170.3 DOM 变化

`runtime-log-detail` 内新增：

```html
data-testid="workbench-runtime-sim-log-detail-handoff"
data-detail-source
data-state-point-id
```

当该承接条存在时，以下完整明细块不渲染：

```html
data-testid="workbench-runtime-sim-log-contribution"
data-testid="workbench-runtime-sim-log-source"
data-testid="workbench-runtime-sim-log-calculator"
```

fallback 模式仍保留这些块。

### 170.4 验证

Workbench 测试新增覆盖：

- fallback 模式没有 handoff，完整贡献、来源和适配器明细仍存在。
- runtime-selected-detail 模式显示 handoff，且 handoff state point 等于 selected runtime state point。
- runtime-selected-detail 模式下日志内重复贡献、来源和适配器块不显示。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，15 个测试文件、118 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 171. 生成层能力块：标准 delta 生成入口

本阶段属于生成层。

### 171.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 171.2 新增 generation input

新增文件：

```text
src/simulation/generation/threeValueDeltaGenerationInput.js
```

新增导出：

```js
AZPR_TIMELINE_FRAME_RATE
AZPR_TIMELINE_FRAME_MS
THREE_VALUE_DELTA_GENERATION_TRACK_DEFINITIONS
createThreeValueDeltaGenerationInput()
```

`createThreeValueDeltaGenerationInput()` 优先从以下输入生成标准轨道和层：

```text
actionResultTimeline.hpDamage
actionResultTimeline.toughnessDamage
actionResultTimeline.selfEnergyChange
candidateValueSeries.chart.series
runtimeSampleContext.events
actionResultTimeline.placeholders
```

### 171.3 generation input 结构

返回对象新增：

```text
schemaVersion
sourceKind
status
contractName
frameRate
frameMs
inputSources
sourcePriority
tracks
summary
applied
```

当传入 `actionResultTimeline` / `candidateValueSeries` / `runtimeSampleContext` 时，`sourceKind` 为：

```text
azpr-action-hit-three-value-delta-generation-input
```

没有这些标准输入时，仍可回退读取旧 `stateCurves.tracks`，`sourceKind` 为：

```text
azpr-state-curve-three-value-delta-generation-input
```

### 171.4 三值生成层变化

`createThreeValueGenerationLayer()` 新增标准输入参数：

```js
actionResultTimeline
candidateValueSeries
runtimeSampleContext
```

返回对象新增：

```text
generationInput
inputSourceKind
inputStatus
```

`actions / hits / deltas / summary` 现在由 `generationInput.tracks` 生成。`stateCurves` 只作为兼容回退，不再是 `projectSimulationResult()` 中生成层的主入口。

### 171.5 projection 接线变化

`projectSimulationResult()` 的生成层接线从：

```text
threeValueCurveFramework.stateCurves -> createThreeValueGenerationLayer()
```

改为：

```text
actionResultTimeline + candidateValueSeries + runtimeSampleContext -> createThreeValueGenerationLayer()
```

`threeValueCurveFramework` 继续保留展示、诊断和曲线摘要职责。

### 171.6 验证

新增和继续覆盖：

- 生成层可直接从 action result 与 candidate hit values 生成 applied / candidate / placeholder delta。
- 旧 `stateCurves` 输入仍可作为兼容回退生成标准 delta。
- 第一条真实数据垂直切片继续通过，三值数量和 runtime 汇总保持可用。
- runtime projection 继续只消费标准 generation deltas 的 applied 部分。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationLayer.test.js`：通过，1 个测试文件、2 条测试。
- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js`：通过，1 个测试文件、1 条测试。
- `npm run test -- --run`：通过，15 个测试文件、119 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 172. 运行时层能力块：标准 delta 消费边界

本阶段属于运行时层。

### 172.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 172.2 新增 runtime input

新增文件：

```text
src/simulation/runtime/threeValueRuntimeInput.js
```

新增导出：

```js
createThreeValueRuntimeInput()
```

输入：

```text
threeValueGenerationLayer
```

输出：

```text
schemaVersion
sourceKind
status
contractName
inputSourceKind
inputStatus
appliedOnly
deltas
appliedDeltas
ignoredDeltaCount
summary
applied
```

`appliedDeltas` 只包含 `threeValueGenerationLayer.deltas` 中 `applied === true` 的标准 delta，并在进入 runtime 前补 `runtimeSequenceIndex` 与数值归一化。

### 172.3 runtime projection 新字段

`createThreeValueRuntimeProjection()` 返回对象新增：

```text
runtimeInput
stateCurves
resourceCurves
```

兼容保留：

```text
enemyStateCurve
selfEnergyCurveByActor
simLog
summary
```

### 172.4 stateCurves / resourceCurves 结构

`stateCurves`：

```text
sourceKind
status
enemy
resources
summary
applied
```

其中：

```text
enemy = enemyStateCurve
resources = resourceCurves
```

`resourceCurves`：

```text
sourceKind
status
resourceKind
curvesByActor
summary
applied
```

其中：

```text
resourceKind = selfEnergy
curvesByActor = selfEnergyCurveByActor
```

### 172.5 summary 新增字段

`threeValueRuntimeProjection.summary` 新增：

```text
runtimeInputStatus
runtimeInputSourceKind
runtimeInputIgnoredDeltaCount
resourceCurveActorCount
activeResourceCurveActorCount
resourceCurvePointCount
runtimeInputSource
```

既有字段 `source = threeValueGenerationLayer.applied-deltas` 保留，用于兼容现有 UI 和测试。

### 172.6 simLog / point 新增字段

`simLog[]` 和 runtime point 新增：

```text
runtimeSequenceIndex
```

该字段来自 `runtimeInput.appliedDeltas[]`，用于标识 runtime 消费 applied delta 的顺序。

### 172.7 验证

新增和继续覆盖：

- runtime input 只消费 applied delta，candidate delta 进入 ignored 统计。
- `stateCurves` 汇总敌人 HP/韧性与资源曲线。
- `resourceCurves.curvesByActor` 与既有 `selfEnergyCurveByActor` 保持同源。
- `simLog[]` 暴露 `runtimeSequenceIndex`，且不包含 candidate delta。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js`：通过，1 个测试文件、1 条测试。
- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、55 条测试。

## 173. UI 主流程能力块：runtime 点位统一入口

本阶段属于 UI 主流程。

### 173.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 173.2 新增 Workbench helper

新增文件：

```text
src/features/workbench/runtimeProjectionPoints.js
```

导出：

```js
getRuntimeEnemyStateCurve()
getRuntimeResourceCurveRows()
createRuntimeProjectionPoints()
createRuntimePointByDeltaId()
```

### 173.3 runtime projection 读取优先级

敌人状态曲线读取顺序：

```text
runtimeProjection.stateCurves.enemy
runtimeProjection.enemyStateCurve
```

资源曲线读取顺序：

```text
runtimeProjection.resourceCurves.curvesByActor
runtimeProjection.selfEnergyCurveByActor
```

### 173.4 接入范围

以下 Workbench 模块改为复用该 helper：

```text
Workbench.vue
WorkbenchFlowPanel.vue
ResourceMonitorPanel.vue
RuntimeSelectedDetail runtimeSelectedDetail.js
EventLogPanel.vue
AnalysisPanel.vue
```

影响路径：

```text
主流程导航 state point
资源曲线点位
日志 state point 映射
分析 trace 映射
右侧三值详情点位
Workbench 顶层 runtime point 定位
```

### 173.5 验证

新增和继续覆盖：

- helper 优先消费 `stateCurves/resourceCurves`，旧字段只作为兼容回退。
- Workbench 主流程、资源曲线、日志详情、分析追踪和右侧三值详情继续通过既有主流程测试。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、43 条测试。
- `npm run test -- --run`：通过，16 个测试文件、120 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 174. UI 主流程能力块：当前动作优先打开运行结果

本阶段属于 UI 主流程。

### 174.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 174.2 Workbench 事件行为变化

`openRuntimeResultsFlow()` 的 runtime state point 选择顺序从：

```text
全局第一个 runtime simLog 点
```

调整为：

```text
当前 selectedActionId 对应的第一个 runtime state point
全局第一个 runtime simLog 点兜底
```

### 174.3 复用函数

优先查找当前动作结果使用既有：

```js
findFirstRuntimeStatePointForAction(runtimeProjection, actionId)
```

选中后继续复用：

```js
selectRuntimeFlowStatePoint(statePointId)
```

因此动作选择、state curve focus、runtime detail 和主流程导航仍走同一条路径。

### 174.4 验证

Workbench 测试更新覆盖：

- 选中追加的资源动作后，`查看运行结果` 直接定位到该动作的 runtime 点。
- 主流程前后导航仍会同步切换 selected action 和 runtime selected detail。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、42 条测试。
- `npm run test -- --run`：通过，16 个测试文件、120 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 175. UI 主流程能力块：无结果动作进入运行总览

本阶段属于 UI 主流程。

### 175.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 175.2 Workbench 事件行为变化

`openRuntimeResultsFlow()` 的选择策略调整为：

```text
当前 selectedActionId 有 runtime state point -> 选中该 state point
当前 selectedActionId 没有 runtime state point -> 进入 runtime 视角总览，保留 selectedActionId
```

无结果动作不再回退选中其他动作的第一个 runtime point。

### 175.3 focusThreeValueCalculatorScope 参数

`focusThreeValueCalculatorScope()` 新增可选参数：

```js
focusThreeValueCalculatorScope(scope, { selectFirstRuntimePoint = true } = {})
```

当：

```text
scope = runtime
selectFirstRuntimePoint = false
```

会启用 runtime 视角的 applied 层筛选，但不自动选择第一个 runtime state point。

### 175.4 验证

Workbench 测试新增覆盖：

- 选中等待动作后点击 `查看运行结果`，selected action 保持等待动作。
- runtime 导航保留结果总数，runtime detail 保持未选中。
- 当前动作有 runtime 结果时仍优先打开当前动作结果。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、43 条测试。
- `npm run test -- --run`：通过，16 个测试文件、121 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 176. UI 主流程能力块：运行总览结果巡检入口

本阶段属于 UI 主流程。

### 176.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 176.2 WorkbenchFlowPanel prop

`WorkbenchFlowPanel` 新增 prop：

```js
runtimeOverviewActive
```

Workbench 传入条件：

```text
calculatorDiagnosticScope === runtime
selectedStateCurvePointId 为空
```

### 176.3 DOM 标记

`workbench-flow-panel` 新增：

```html
data-runtime-overview-active
```

用于测试和主流程状态识别。

### 176.4 导航规则

普通选中态保持原规则：

```text
previous = 当前结果前一项
next = 当前结果后一项
```

runtime 总览态且未选中具体结果点时：

```text
previous = 最后一项 runtime navigation point
next = 第一项 runtime navigation point
```

非 runtime 总览态且未选中结果点时，仍不启用前后导航。

### 176.5 验证

Workbench 测试新增覆盖：

- 等待动作进入 runtime 总览后 `data-runtime-overview-active = true`。
- 总览态下一结果按钮可进入第一条 runtime state point。
- 进入具体结果后恢复普通 runtime 导航并同步 selected action。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、43 条测试。
- `npm run test -- --run`：通过，16 个测试文件、121 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 177. UI 主流程能力块：编辑后回到同类运行结果

本阶段属于 UI 主流程。

### 177.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 177.2 Runtime 点查找入口

`runtimeProjectionPoints.js` 新增统一查找入口：

```js
findFirstRuntimeStatePointForAction(runtimeProjection, actionId, {
  preferredTrackKey,
});
```

该入口按动作筛选 runtime simLog，并优先返回 `preferredTrackKey` 对应的 runtime point；偏好曲线不存在时回退到该动作按帧序排序后的第一个 runtime point。

### 177.3 Workbench 回跳规则

`createActionEditResultContext()` 会把运行结果编辑来源中的 `originTrackKey` 传给 runtime 点查找入口，使编辑后的“回到刷新结果”优先回到来源曲线类型。

### 177.4 验证

- runtime 点查找单元测试覆盖：默认第一个结果、优先匹配来源曲线、偏好缺失时回退。
- Workbench 测试覆盖：从资源动作自身能量结果进入编辑，修改开始时间后回到刷新后的自身能量结果。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js`：通过，1 个测试文件、2 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、44 条测试。
- `npm run test -- --run`：通过，16 个测试文件、123 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 178. UI 主流程能力块：再次模拟后巡检顺序刷新

本阶段属于 UI 主流程。

### 178.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 178.2 Runtime state point context

`runtimeProjectionPoints.js` 新增统一上下文入口：

```js
createRuntimeStatePointContexts(runtimeProjection);
```

返回项结构沿用现有运行结果点语义：

```js
{
  row,
  point,
  statePointId,
}
```

该入口从 `runtimeProjection.simLog` 和 runtime 曲线点创建可巡检的 state point context，并统一按 `frameIndex`、`sequenceIndex`、`sourceDeltaId` 排序。

### 178.3 消费方

- `WorkbenchFlowPanel` 的前后巡检直接消费 `createRuntimeStatePointContexts()`。
- `Workbench` 的 runtime 首点选择与 `statePointId` 反查也消费同一入口。
- `findFirstRuntimeStatePointForAction()` 改为复用该入口，再执行 action 和 `preferredTrackKey` 筛选。

### 178.4 验证

- runtime 点查找单元测试覆盖：乱序 `simLog` 会按帧序生成巡检上下文。
- Workbench 测试覆盖：两个 runtime 结果中，把第一个动作推迟到第二个动作之后，回到刷新结果时主流程导航位置更新为第 2 项。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js`：通过，1 个测试文件、3 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、45 条测试。
- `npm run test -- --run`：通过，16 个测试文件、125 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 179. UI 主流程能力块：跨面板结果回跳统一

本阶段属于 UI 主流程。

### 179.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 179.2 EventLogPanel 消费 runtime context

`EventLogPanel` 不再本地组合 `createRuntimeStateCurvePointId(row, point)`，而是通过：

```js
createRuntimeStatePointContexts(runtimeProjection)
```

取得 `row`、`point`、`statePointId`。模拟日志筛选、选中行、详情来源、日志导航、动作定位和结果回跳都复用同一份 runtime context。

编辑来源来自 runtime 结果时，日志回跳上下文优先使用 `actionEditResultContext.actionId`，避免再次模拟后日志顺序变化导致回跳入口丢失。

### 179.3 ResourceMonitorPanel 消费 runtime context

`ResourceMonitorPanel` 的曲线点 `statePointId` 优先从 runtime context 的 `sourceDeltaId` 映射取得；资源曲线前后巡检优先按 runtime context 顺序排序，再回退到曲线点自身排序。

### 179.4 验证

- Workbench 测试覆盖：从模拟日志第一条结果进入编辑，把动作推迟到第二个结果之后，回到刷新结果时日志导航和资源曲线导航都更新为第 2 项。
- 既有日志详情定位动作、资源曲线点定位详情/动作测试继续通过。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js`：通过，1 个测试文件、3 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、46 条测试。
- `npm run test -- --run`：通过，16 个测试文件、126 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 180. UI 主流程能力块：Action Result trace 统一

本阶段属于 UI 主流程。

### 180.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 180.2 AnalysisPanel runtime trace 来源

`AnalysisPanel` 的 Action Result runtime trace 改为从：

```js
createRuntimeStatePointContexts(runtimeProjection)
```

取得 `row`、`point`、`statePointId`，再按 `actionId` 分组生成 Action Result trace 和贡献拆分。`AnalysisPanel` 不再本地使用 `createRuntimePointByDeltaId()` 与 `createRuntimeStateCurvePointId()` 重建 runtime state point。

### 180.3 最近编辑反馈结果点

`AnalysisPanel` 新增消费 `actionEditResultContext`，最近编辑反馈的刷新后结果点优先使用 Workbench 已解析的 `runtimeStatePointId`，再回退到该动作 trace 的第一条结果。

### 180.4 验证

- Workbench 测试覆盖：从模拟日志进入编辑并触发再次模拟后，Action Result 行、贡献拆分行、贡献详情、日志导航、资源曲线和最近编辑反馈都指向同一个刷新后结果点。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、46 条测试。
- `npm run test -- --run`：通过，16 个测试文件、126 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 181. UI 主流程能力块：运行详情同源化

本阶段属于 UI 主流程。

### 181.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 181.2 RuntimeSelectedDetail 来源

`runtimeSelectedDetail.js` 改为通过：

```js
createRuntimeStatePointContexts(runtimeProjection)
```

确认当前选中 `statePointId` 对应的 runtime context，再用该 context 提供的 `row` 作为 `simLogRow`。详情面板仍保留每点累计值、状态值、溢出值等展示补全，但不再自行重建 simLog 与曲线点映射。

### 181.3 ResourceMonitorPanel 兜底收束

`ResourceMonitorPanel` 不再用 `createRuntimeStateCurvePointId(point, point)` 为资源曲线点兜底生成 runtime id；没有进入统一 runtime context 的点不会作为可选 runtime 结果点参与主流程巡检。

### 181.4 验证

- 新增 `runtimeSelectedDetail.test.js` 覆盖：乱序 `simLog` 下，三值详情通过统一 runtime context 解析正确状态点、simLog 行、累计值和状态值。
- 搜索确认主流程组件中直接拼接 runtime state point id 的调用已收敛到 `runtimeProjectionPoints.js` 统一入口。
- `npm run test -- --run src/__tests__/features/runtimeSelectedDetail.test.js`：通过，1 个测试文件、1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、46 条测试。
- `npm run test -- --run`：通过，17 个测试文件、127 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 182. UI 主流程能力块：详情编辑重排回跳闭环

本阶段属于 UI 主流程。

### 182.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 182.2 RuntimeSelectedDetailPanel 返回上下文

`RuntimeSelectedDetailPanel` 继续通过 `createRuntimeResultReturnContext()` 生成结果回跳上下文，但只在当前详情点仍等于编辑来源点时把 `detail.statePointId` 作为 `originStatePointId` 参与校验。编辑后如果 runtime 重新排序或刷新状态点，回跳上下文会回退到 `actionEditFocus.originStatePointId` 与 `actionEditResultContext.runtimeStatePointId` 的标准链路，避免旧详情点和刷新结果点互相打断。

### 182.3 验证

- Workbench 测试覆盖：两个 runtime 结果中，从第一条三值详情进入动作编辑，把动作推迟到第二条结果之后，再从详情面板回到刷新结果；主流程巡检、模拟日志、资源曲线和 Action Result 指向同一个刷新后 `statePointId`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "keeps runtime detail return synced"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、47 条测试。
- `npm run test -- --run`：通过，17 个测试文件、128 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 183. UI 主流程能力块：直接编辑结果入口统一

本阶段属于 UI 主流程。

### 183.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 183.2 Workbench actionEditResultContext 范围

`Workbench` 顶层 `createActionEditResultContext()` 不再只接受 `runtime-focus` 来源。只要 `actionEditSource.actionId` 有对应 runtime 结果，就会通过：

```js
findFirstRuntimeStatePointForAction(runtimeProjection, source.actionId)
```

解析刷新后的 `runtimeStatePointId`，供主流程条、资源曲线、日志/详情和分析面板共享。

### 183.3 AnalysisPanel 接线

`Workbench.vue` 显式把 `actionEditResultContext` 传入 `AnalysisPanel`。这样 AnalysisPanel 的最近编辑反馈优先使用 Workbench 顶层解析的结果点，不再只依赖自身 trace fallback。

### 183.4 验证

- Workbench 测试覆盖：未从 runtime 反向定位时，直接把当前动作等级从 1 改到 2，主流程条获得刷新后的 `runtimeStatePointId`；点击回到刷新结果后，三值详情和 Action Result 指向同一个 runtime state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "opens the refreshed runtime result"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、48 条测试。
- `npm run test -- --run`：通过，17 个测试文件、129 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 184. UI 主流程能力块：运行视角动作选择同步

本阶段属于 UI 主流程。

### 184.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 184.2 Workbench selectAction 运行视角策略

`Workbench.selectAction()` 新增可选参数：

```js
{ syncRuntimeResult = true }
```

当当前视角已经选中 runtime state point，或处于 runtime overview 时，用户直接选择另一个动作会调用 `findFirstRuntimeStatePointForAction()` 找到该动作的首个 runtime 结果，并同步主流程条、三值详情、资源曲线和模拟日志。

以下从 runtime state point 反向选中动作的路径显式传入 `syncRuntimeResult: false`，避免覆盖用户当前选中的结果点：

```js
selectActionResult()
returnRuntimeResultFromProperties()
focusRuntimeAction()
focusActionEditSource()
selectActionFromRuntimeStatePoint()
```

### 184.3 验证

- Workbench 测试覆盖：添加资源动作并进入运行结果视角后，点击时间轴上的第一个动作，主流程条、三值详情、资源曲线和模拟日志都同步到第一个动作的 runtime state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "syncs runtime detail when selecting"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、49 条测试。
- `npm run test -- --run`：通过，17 个测试文件、130 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 185. UI 主流程能力块：运行视角新增动作同步

本阶段属于 UI 主流程。

### 185.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 185.2 addInsertedAction 运行视角策略

`Workbench.addInsertedAction()` 在写入新动作前记录当前是否处于 runtime 结果视角。新动作插入并成为当前动作后，如果原本处于 runtime 结果视角，则调用：

```js
syncRuntimeResultForSelectedAction(nextAction.id)
```

这样新增有 runtime 结果的动作会直接同步到其结果点；新增等待、备注等无 runtime 结果动作时，会进入 runtime overview，并清掉旧动作的三值详情与资源曲线选点。

### 185.3 验证

- Workbench 测试覆盖：进入默认动作运行结果后新增等待动作，当前动作切到等待动作，主流程进入 runtime overview，旧三值详情和旧资源曲线选点被清空。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "clears stale runtime detail"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、50 条测试。
- `npm run test -- --run`：通过，17 个测试文件、131 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 186. UI 主流程能力块：运行视角删除动作同步

本阶段属于 UI 主流程。

### 186.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 186.2 deleteAction / deleteActionBatch 运行视角策略

`Workbench.deleteAction()` 和 `Workbench.deleteActionBatch()` 在删除前记录：

```js
shouldSyncRuntimeAfterDelete
selectedRuntimeActionId
selectedWasRemoved
selectedRuntimeWasRemoved
```

删除后，如果当前动作或当前 runtime 结果所属动作被移除，则调用：

```js
syncRuntimeResultForSelectedAction(selectedActionId.value)
```

这样主流程会切到新的当前动作结果；如果新动作没有 runtime 结果，则进入 runtime overview。

### 186.3 验证

- Workbench 测试覆盖：添加资源动作并进入第二个动作的运行结果后，删除该动作，主流程条、三值详情、资源曲线和模拟日志都会同步到剩余第一个动作的 runtime state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "syncs runtime detail after deleting"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、51 条测试。
- `npm run test -- --run`：通过，17 个测试文件、132 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 187. UI 主流程能力块：运行视角复制动作同步

本阶段属于 UI 主流程。

### 187.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 187.2 copyAction 运行视角策略

`Workbench.copyAction()` 在复制前记录当前是否处于 runtime 结果视角。副本动作写入并成为当前动作后，如果原本处于 runtime 结果视角，则调用：

```js
syncRuntimeResultForSelectedAction(nextAction.id)
```

这样复制出的动作会立即定位到自己的 runtime 结果点，主流程条、三值详情、资源曲线、模拟日志和 Action Result 使用同一个刷新后的 `statePointId`。

### 187.3 验证

- Workbench 测试覆盖：进入默认动作运行结果后复制该动作，当前动作切到 `action-0002`，runtime 巡检位置切到第 2 项，三值详情、资源曲线、模拟日志和 Action Result 都指向新副本的 runtime state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "syncs runtime detail after copying"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、52 条测试。
- `npm run test -- --run`：通过，17 个测试文件、133 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 188. UI 主流程能力块：运行视角批量动作移动同步

本阶段属于 UI 主流程。

### 188.1 保存结构

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

### 188.2 shiftActionBatch / alignActionBatch 运行视角策略

`Workbench.shiftActionBatch()` 在批量移动前记录：

```js
shouldSyncRuntimeAfterBatchShift
selectedRuntimeActionId
selectedActionInBatch
selectedRuntimeActionInBatch
```

批量动作整体偏移后，如果当前动作或当前 runtime 结果所属动作在该批次中，则调用：

```js
syncRuntimeResultForSelectedAction(actionId)
```

`Workbench.alignActionBatch()` 继续委托 `shiftActionBatch()`，因此批量对齐起点也复用同一套 runtime 同步规则。

### 188.3 验证

- Workbench 测试覆盖：通过草稿恢复生成批次后进入第一个动作运行结果，点击批次 `+30f`，当前动作起点变为 `500ms`，主流程条、三值详情、资源曲线、模拟日志和 Action Result 都同步到新的 runtime state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "syncs runtime detail after shifting"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、53 条测试。
- `npm run test -- --run`：通过，17 个测试文件、134 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 189. 生成层能力块：Action/Hit/Delta 标准合同入口

本阶段属于生成层。

### 189.1 结构变化

`threeValueGenerationLayer` 新增顶层字段：

```js
{
  standardContract,
  hits
}
```

`standardContract` 是生成层的统一消费入口，结构为：

```js
{
  schemaVersion: 1,
  sourceKind: 'azpr-action-hit-three-value-delta-standard-contract',
  status,
  name: 'Action -> Hit -> ThreeValueDelta',
  version: 1,
  topology: ['Action', 'Hit', 'ThreeValueDelta'],
  keyFields: {
    action: ['actionId'],
    hit: ['actionId', 'hitKey', 'frameIndex', 'timeMs'],
    delta: ['id']
  },
  deltaFields: ['hpDelta', 'toughnessDelta', 'energyDelta'],
  actions,
  hits,
  deltas,
  summary
}
```

`hits` 是从 `actions[].hits` 拉平出的命中列表，每个命中保留 `actionId`、`hitKey`、帧时间、层/轨道集合、`deltaIds` 和对应 `deltas`。

### 189.2 运行时消费策略

`createThreeValueRuntimeInput()` 现在优先读取：

```js
threeValueGenerationLayer.standardContract.deltas
```

如果旧结构没有 `standardContract`，则回退到既有 `threeValueGenerationLayer.deltas`，保持兼容。

runtime 仍只应用 `applied=true` 的 delta；candidate、sampled、placeholder 保留在合同中用于追溯和诊断，不改变运行总值。

### 189.3 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化影响的是模拟结果结构：调用方可以继续读取既有 `threeValueGenerationLayer.actions` / `deltas`，也可以改为读取新的 `standardContract` / `hits`。

### 189.4 验证

- 生成层测试覆盖：`standardContract` 暴露 Action/Hit/ThreeValueDelta 拓扑、keyFields、deltaFields，并复用同一组 actions/hits/deltas。
- runtime 测试覆盖：当顶层 `deltas` 为空但 `standardContract.deltas` 存在时，runtime input 仍能生成 simLog、stateCurves 和 summary。
- 第一纵切测试覆盖：真实 Workbench 模拟结果带有 1 动作、6 命中、16 delta 的标准合同；runtime 从合同接入后仍只应用 1 个 HP delta。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationLayer.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，3 个测试文件、17 条测试。

## 190. 生成层能力块：Generation Builder 收口

本阶段属于生成层。

### 190.1 结构变化

新增 `createThreeValueGenerationBundle()`，作为生成层统一 builder。模拟结果新增：

```js
{
  threeValueGenerationBundle,
  summary: {
    threeValueGenerationBundleSummary
  }
}
```

`threeValueGenerationBundle` 结构为：

```js
{
  schemaVersion: 1,
  sourceKind: 'azpr-three-value-generation-builder-bundle',
  status,
  contractName: 'Action -> Hit -> ThreeValueDelta',
  threeValueGenerationLayer,
  standardContract,
  runtimeInputSource,
  actions,
  hits,
  deltas,
  summary
}
```

其中 `runtimeInputSource` 只描述 runtime 应消费的标准合同入口：

```js
{
  sourceKind: 'azpr-runtime-input-source-from-generation-builder',
  contractName: 'Action -> Hit -> ThreeValueDelta',
  standardContract,
  deltas,
  summary
}
```

### 190.2 投影层接线

`projectSimulationResult` 现在调用：

```js
createThreeValueGenerationBundle(...)
```

再从 bundle 中取得：

```js
threeValueGenerationBundle.threeValueGenerationLayer
```

供现有 runtime projection 使用。这样投影层不再直接调用 `createThreeValueGenerationLayer()`，后续可以继续把 runtime 消费入口切到 `runtimeInputSource` / `standardContract`。

### 190.3 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化影响的是模拟结果结构：既有 `threeValueGenerationLayer` 仍保留；新增 `threeValueGenerationBundle` 用于后续运行时层和 UI 层收敛入口。

### 190.4 验证

- builder 测试覆盖：`createThreeValueGenerationBundle()` 同时返回 generation layer、standard contract、runtime input source、actions/hits/deltas，并保持引用一致。
- 第一纵切测试覆盖：真实 Workbench 模拟结果暴露 `threeValueGenerationBundle` 与 `threeValueGenerationBundleSummary`；三值结果仍为 1 动作、6 命中、16 delta，runtime 只应用 1 个 HP delta。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，2 个测试文件、14 条测试。

## 191. 运行时层能力块：runtimeInputSource 直连

本阶段属于运行时层。

### 191.1 结构变化

`createThreeValueRuntimeInput()` 新增一等输入：

```js
createThreeValueRuntimeInput({
  runtimeInputSource,
  threeValueGenerationLayer
})
```

`runtimeInputSource` 优先级高于 `threeValueGenerationLayer`。当它存在时，runtime input 返回：

```js
{
  sourceKind: 'azpr-runtime-input-from-generation-builder-source',
  runtimeInputSourceKind,
  runtimeInputSourceStatus,
  generationLayerSourceKind,
  generationLayerStatus,
  inputSourceKind,
  inputStatus,
  appliedDeltas,
  summary
}
```

`summary` 同步增加：

```js
{
  runtimeInputSourceKind,
  runtimeInputSourceStatus,
  generationLayerSourceKind,
  generationLayerStatus,
  standardContractSourceKind,
  standardContractStatus,
  inputDeltaCount,
  appliedDeltaCount
}
```

### 191.2 投影层接线

`createThreeValueRuntimeProjection()` 新增可选输入：

```js
createThreeValueRuntimeProjection({
  scenario,
  runtimeInputSource,
  threeValueGenerationLayer
})
```

当 `runtimeInputSource` 存在时，runtime projection 的来源变为：

```js
{
  sourceKind: 'azpr-runtime-projection-from-runtime-input-source',
  status: 'runtime-projection-ready-from-runtime-input-source',
  summary: {
    source: 'runtimeInputSource.applied-deltas'
  }
}
```

`projectSimulationResult` 现在传入：

```js
runtimeInputSource: threeValueGenerationBundle.runtimeInputSource
```

旧的 `threeValueGenerationLayer` 参数仍保留为兼容回退。

### 191.3 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化影响的是模拟结果结构和 runtime 输入路径：既有 `threeValueRuntimeProjection.runtimeInput.appliedDeltas` 仍保留；新增来源字段用于明确运行时来自 generation builder 的标准合同入口。

### 191.4 验证

- runtime 测试覆盖：当 `threeValueGenerationLayer.deltas` 为空但 `runtimeInputSource.deltas` 存在时，runtime projection 仍能输出 simLog、敌人状态曲线、资源曲线和 summary。
- 第一纵切测试覆盖：真实 Workbench 模拟结果的 runtime 来源已切到 `runtimeInputSource.applied-deltas`，三值结果仍为 1 动作、6 命中、16 delta，runtime 只应用 1 个 HP delta。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，2 个测试文件、16 条测试。

## 192. 运行时层能力块：Runtime Output Contract

本阶段属于运行时层。

### 192.1 结构变化

`threeValueRuntimeProjection` 新增：

```js
{
  outputContract
}
```

`outputContract` 结构为：

```js
{
  schemaVersion: 1,
  sourceKind: 'azpr-three-value-runtime-output-contract',
  status,
  inputContractName,
  inputSourceKind,
  runtimeInputSourceKind,
  outputNames: ['simLog', 'stateCurves', 'resourceCurves', 'summary'],
  outputs: {
    simLog,
    stateCurves,
    resourceCurves,
    summary
  },
  summary
}
```

`outputs.simLog` 声明运行日志输出的 key 字段、值字段和 calculator 字段。

`outputs.stateCurves` 声明敌人 HP/韧性状态曲线和资源状态曲线的输出边界。

`outputs.resourceCurves` 声明 `curvesByActor`、actor key、point key 和自身能量值字段。

`outputs.summary` 声明 runtime summary 的值字段、计数字段和来源字段。

### 192.2 summary 扩展

`threeValueRuntimeProjection.summary` 新增：

```js
{
  runtimeOutputContractSourceKind,
  runtimeOutputContractStatus,
  runtimeOutputContractOutputCount
}
```

### 192.3 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化影响的是模拟结果结构：既有 `simLog`、`stateCurves`、`resourceCurves`、`enemyStateCurve`、`selfEnergyCurveByActor`、`summary` 仍保留；新增 `outputContract` 供 UI 和后续运行时层按合同读取输出边界。

### 192.4 验证

- runtime 测试覆盖：output contract 暴露 `simLog`、`stateCurves`、`resourceCurves`、`summary` 四类输出，并记录关键字段、值字段、来源和计数摘要。
- 第一纵切测试覆盖：真实 Workbench 模拟结果暴露 runtime output contract；三值结果仍为 1 动作、6 命中、16 delta，runtime 只应用 1 个 HP delta。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，2 个测试文件、16 条测试。

## 193. UI 主流程能力块：Runtime Output Contract 读取入口

本阶段属于 UI 主流程。

### 193.1 结构变化

`runtimeProjectionPoints` 新增 UI 读取 helper：

```js
{
  getRuntimeOutputContract,
  getRuntimeOutputContractOutput,
  getRuntimeOutputSummary,
  getRuntimeSimLogRows,
  getRuntimeSimLogCount
}
```

这些 helper 让 Workbench UI 优先读取 `threeValueRuntimeProjection.outputContract` 的输出边界和计数摘要，再回退到既有字段：

```js
{
  summary,
  simLog,
  stateCurves.enemy,
  resourceCurves.curvesByActor,
  enemyStateCurve,
  selfEnergyCurveByActor
}
```

`WorkbenchFlowPanel` 和 `ResourceMonitorPanel` 已改为通过该 helper 读取 runtime summary / simLog count。状态曲线和资源曲线仍返回 runtime projection 的真实输出数据，不把 output contract 元数据当作曲线点使用。

### 193.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 UI 对 runtime projection 的读取入口：既有 `summary`、`simLog`、`stateCurves`、`resourceCurves` 和兼容字段仍可读取；新增 helper 作为后续 Workbench 主流程统一消费 runtime 输出合同的入口。

### 193.3 验证

- Workbench helper 测试覆盖：UI 计数优先读取 output contract，实际日志行和曲线点仍来自 runtime projection 输出。
- Workbench 视图测试覆盖：主流程面板和资源曲线面板在接入 helper 后保持现有行为。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、57 条测试。
- `npm run test -- --run`：通过，18 个测试文件、138 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 194. UI 主流程能力块：运行结果点定位动作

本阶段属于 UI 主流程。

### 194.1 结构变化

`Workbench` 的运行结果选择入口收敛为：

```js
selectRuntimeStatePoint(pointId)
```

该入口现在会同时执行：

```js
selectStateCurvePoint(pointId)
selectActionFromRuntimeStatePoint(pointId)
```

因此通过资源曲线、模拟日志、分析定位或 runtime 视角自动选择进入的 runtime state point，会同步选中该结果点来源动作。`selectRuntimeFlowStatePoint()` 不再单独重复执行动作同步。

`focusThreeValueCalculatorScope('runtime')` 在自动选择第一个运行结果时，也改为通过 `selectRuntimeStatePoint()` 进入同一套选择路径。

### 194.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 当前选择状态：`selectedStateCurvePointId` 和 `selectedActionId` 在 runtime 结果视角下保持同源，不改变模拟结果、三值计算或持久化项目文件。

### 194.3 验证

- Workbench 测试覆盖：当当前选中第二个动作时，点击第一个动作的运行曲线点会同步选中 `action-0001`；继续导航到下一个运行结果会同步选中 `action-0002`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "links runtime resource curve points"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、53 条测试。
- `npm run test -- --run`：通过，18 个测试文件、138 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 195. UI 主流程能力块：Workbench Flow Model

本阶段属于 UI 主流程。

### 195.1 结构变化

新增 `src/features/workbench/workbenchFlowModel.js`，提供：

```js
{
  WORKBENCH_FLOW_PHASES,
  createWorkbenchFlowModel
}
```

`createWorkbenchFlowModel()` 统一接收：

```js
{
  selectedAction,
  runtimeProjection,
  runtimeSelectedDetail,
  selectedStateCurvePointId,
  runtimeFocusSource,
  runtimeOverviewActive,
  actionEditResultContext
}
```

并输出：

```js
{
  phase,
  selectedActionId,
  selectedActionName,
  selectedStateCurvePointId,
  runtimeFocusSource,
  runtimeOverviewActive,
  runtimeSummary,
  runtimeSimLogCount,
  runtimeDetail,
  editResult,
  runtimeNavigation,
  controls
}
```

`phase` 当前用于区分：

```js
[
  'action-edit',
  'runtime-overview',
  'runtime-result',
  'edit-result-ready',
  'edit-result-review'
]
```

`Workbench.vue` 在页面层生成 `workbenchFlowModel` 并传入 `WorkbenchFlowPanel`。`WorkbenchFlowPanel` 现在优先消费 `flowModel`，只在未传入时回退本地构造。

### 195.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的主流程派生状态：运行导航、当前结果、刷新结果和控制可用性由统一 flow model 提供；模拟结果、三值计算、项目文件和 runtime projection 结构不变。

### 195.3 验证

- flow model 测试覆盖：主流程 phase、运行导航、当前 runtime 结果、编辑后刷新结果和按钮可用性。
- Workbench 视图测试覆盖：初始编辑态、打开运行结果、编辑后刷新结果、返回刷新结果时，主流程面板 phase 与现有 UI 闭环一致。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js -t "flow model|drives the edit-runtime-return loop|renders the first real-data"`：通过，2 个测试文件、5 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、53 条测试。
- `npm run test -- --run`：通过，19 个测试文件、141 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 196. UI 主流程能力块：Runtime Panels 接入 Flow Model

本阶段属于 UI 主流程。

### 196.1 结构变化

`createWorkbenchFlowModel()` 的输出继续扩展：

```js
{
  runtimeFocusSource,
  editResult: {
    source,
    status,
    actionId,
    statePointId,
    runtimeStatePointId,
    changeSummary,
    originStatePointId,
    originTrackKey,
    originFrameLabel,
    label,
    canReturn
  }
}
```

`runtimeStatePointId` 作为兼容字段保留，`statePointId` 作为 flow model 内部统一字段使用。

以下 Workbench 面板新增可选 `flowModel` prop，并优先消费 flow model：

```js
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
```

`ResourceMonitorPanel` 现在通过 flow model 读取：

```js
{
  selectedStateCurvePointId,
  runtimeFocusSource,
  editResult
}
```

用于资源曲线点选中、定位来源和刷新后结果匹配。

`EventLogPanel` 现在通过 flow model 读取：

```js
{
  selectedStateCurvePointId,
  runtimeFocusSource,
  editResult
}
```

用于日志筛选摘要、日志选中、导航状态和返回刷新结果。

`RuntimeSelectedDetailPanel` 现在通过 flow model 的 `editResult` 生成返回上下文。

`createRuntimeResultReturnContext()` 兼容 `resultContext.statePointId`，不再只接受旧的 `runtimeStatePointId`。

### 196.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的派生主流程状态：资源曲线、模拟日志和三值详情面板从同一个 flow model 获取当前 phase / state point / edit result 语义；模拟结果、三值计算、项目文件和 runtime projection 结构不变。

### 196.3 验证

- flow model 测试覆盖：`runtimeFocusSource` 和标准化 `editResult.statePointId/runtimeStatePointId` 保持一致。
- Workbench 视图测试覆盖：打开运行结果、编辑结果动作、返回刷新结果时，资源曲线、模拟日志、三值详情与主流程条处于同一 flow phase / state point。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js -t "flow model|drives the edit-runtime-return loop|links runtime resource curve points"`：通过，2 个测试文件、5 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、53 条测试。
- `npm run test -- --run`：通过，19 个测试文件、141 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 197. UI 主流程能力块：AnalysisPanel 接入 Flow Model

本阶段属于 UI 主流程。

### 197.1 结构变化

`AnalysisPanel` 新增可选 prop：

```js
{
  flowModel
}
```

内部新增派生入口：

```js
{
  flowPhase,
  flowSelectedStatePointId,
  flowRuntimeSelectedDetail,
  flowEditResult
}
```

这些入口优先读取 `workbenchFlowModel`，再回退到旧 props：

```js
{
  selectedStateCurvePointId,
  runtimeSelectedDetail,
  actionEditResultContext
}
```

`Workbench.vue` 现在把 `workbenchFlowModel` 传入 `AnalysisPanel`。

`AnalysisPanel` 的以下派生逻辑改为 flow model 优先：

```js
selectedActionContribution
selectedRuntimeResultDetail
effectiveStateCurveFocusMode
selectedStateCurveNavigationIndex
isActionResultRuntimeSelected()
getActionResultSelectedStatePointId()
createActionEditFeedback()
getActionEditFeedbackRuntimeStatePointId()
createActionEditFeedbackLocationChain()
createActionContributionRow()
createActionContributionDetail()
isStateCurvePointInFocus()
```

### 197.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的派生主流程状态：分析面板的结果定位、贡献拆分、编辑反馈定位链和状态曲线选中判断从同一个 flow model 获取当前 phase / state point / edit result 语义；模拟结果、三值计算、项目文件和 runtime projection 结构不变。

### 197.3 验证

- Workbench 视图测试覆盖：动作贡献拆分面板与 AnalysisPanel 根节点跟随 `runtime-result` phase 和同一个 state point。
- Workbench 视图测试覆盖：打开运行结果、编辑结果动作、返回刷新结果时，AnalysisPanel 与主流程条、资源曲线、模拟日志、三值详情处于同一 flow phase / state point。
- `npm run test -- --run src/__tests__/views/Workbench.test.js -t "action contribution|drives the edit-runtime-return loop"`：通过，1 条测试。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、53 条测试。
- `npm run test -- --run`：通过，19 个测试文件、141 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 198. UI 主流程能力块：Analysis Flow Actions

本阶段属于 UI 主流程。

### 198.1 结构变化

`src/features/workbench/workbenchFlowModel.js` 新增：

```js
WORKBENCH_FLOW_ACTION_KINDS
createWorkbenchFlowAction()
```

标准 flow action 形状：

```js
{
  kind,
  source,
  actionId,
  statePointId,
  fieldKey,
  payload,
  canRun,
  disabledReason
}
```

当前已接入的 action kind：

```js
select-runtime-result
select-contribution-point
focus-edit-source
```

`AnalysisPanel` 的以下入口改为先生成 flow action，再沿用既有事件输出：

```js
selectActionResultRuntimePoint()
selectActionContributionRow()
focusActionEditSource()
focusActionEditFeedback()
selectActionEditFeedbackResult()
```

相关 DOM 节点新增派生 `data-flow-action-*` 标识，用于测试和后续 Workbench 统一调度：

```js
workbench-action-result-source-row
workbench-action-contribution-row
workbench-action-edit-feedback-focus
workbench-action-edit-feedback-result-focus
```

### 198.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的派生主流程动作语义：结果定位、贡献定位、回到编辑来源继续发出原有事件；模拟结果、三值计算、项目文件和 runtime projection 结构不变。

### 198.3 验证

- flow model 测试覆盖：enabled / disabled flow action 的标准字段和禁用原因。
- Workbench 视图测试覆盖：动作结果行、贡献拆分行、编辑来源按钮、编辑结果回跳按钮携带标准 flow action 语义，并保持原有点击行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、57 条测试。
- `npm run test -- --run`：通过，19 个测试文件、142 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示和命令通道噪声。

## 199. UI 主流程能力块：Workbench Flow Action Dispatcher

本阶段属于 UI 主流程。

### 199.1 结构变化

`AnalysisPanel` 的父子事件出口收束为：

```js
dispatch-flow-action
```

原先由 `AnalysisPanel` 分别发出的以下事件不再作为该面板的主流程出口：

```js
select-action-result
select-action-contribution-point
focus-action-edit-source
```

`Workbench.vue` 新增统一调度入口：

```js
dispatchWorkbenchFlowAction(action)
```

当前 dispatcher 支持的动作：

```js
select-runtime-result       -> selectActionResult()
select-contribution-point   -> selectActionContributionRuntimePoint()
focus-edit-source           -> focusActionEditSource()
```

`AnalysisPanel` 的点击处理函数现在只生成并上报标准 flow action：

```js
dispatchAnalysisFlowAction(action)
```

Workbench 负责把 action kind 落到现有的状态更新函数，因此选中动作、选中 runtime state point、资源曲线焦点、日志筛选和编辑字段聚焦仍沿用原有稳定实现。

### 199.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的父子事件合同和派生主流程动作调度；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 199.3 验证

- Workbench 视图测试覆盖：`AnalysisPanel` 发出 `dispatch-flow-action` 后，Workbench 能聚焦回编辑来源字段。
- Workbench 视图测试覆盖：`select-runtime-result` flow action 能回到对应 runtime state point，并保持资源曲线、模拟日志和时间轴状态同步。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、57 条测试。
- `npm run test -- --run`：通过，19 个测试文件、142 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 200. UI 主流程能力块：Runtime Panels 接入 Flow Action Dispatcher

本阶段属于 UI 主流程。

### 200.1 结构变化

`WORKBENCH_FLOW_ACTION_KINDS` 新增：

```js
SELECT_RUNTIME_STATE_POINT: 'select-runtime-state-point'
FOCUS_RUNTIME_ACTION: 'focus-runtime-action'
RETURN_RUNTIME_RESULT: 'return-runtime-result'
```

`Workbench.vue` 的 `dispatchWorkbenchFlowAction(action)` 新增分支：

```js
select-runtime-state-point -> selectRuntimeStatePoint()
focus-runtime-action       -> focusRuntimeAction()
return-runtime-result      -> returnRuntimeResultFromProperties()
```

以下面板的父子事件出口改为统一 `dispatch-flow-action`：

```js
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
```

旧面板事件不再作为上述三个面板的主流程出口：

```js
select-runtime-state-point
focus-runtime-action
return-runtime-result
```

保留在其他尚未迁移面板中的旧事件仍按原有合同工作。

### 200.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的父子事件合同和派生主流程动作调度；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 200.3 验证

- flow model 测试覆盖新增 action kind。
- Workbench 视图测试覆盖：资源曲线点选择、日志行选择、三值详情定位动作、日志详情定位动作、三值详情返回结果、日志详情返回结果都会发出标准 flow action，并保持现有主流程状态同步。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、57 条测试。
- `npm run test -- --run`：通过，19 个测试文件、142 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 201. UI 主流程能力块：Flow/Properties 接入 Flow Action Dispatcher

本阶段属于 UI 主流程。

### 201.1 结构变化

以下面板的主流程事件出口改为统一 `dispatch-flow-action`：

```js
WorkbenchFlowPanel
PropertiesPanel
```

`WorkbenchFlowPanel` 内部动作映射：

```js
runtime navigation    -> select-runtime-state-point
edit runtime action   -> focus-runtime-action
return edit result    -> return-runtime-result
```

`PropertiesPanel` 内部动作映射：

```js
action edit result return -> return-runtime-result
```

`Workbench.vue` 对上述两个面板改为监听：

```js
@dispatch-flow-action="dispatchWorkbenchFlowAction"
```

不再直接监听上述两个面板的以下旧主流程事件：

```js
focus-runtime-action
return-runtime-result
select-runtime-state-point
```

### 201.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的父子事件合同和派生主流程动作调度；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 201.3 验证

- Workbench 视图测试覆盖：主流程条运行结果导航、主流程条编辑结果动作、主流程条回到刷新结果、属性面板回到结果点都会发出标准 flow action，并保持现有状态同步。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、57 条测试。
- `npm run test -- --run`：通过，19 个测试文件、142 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 202. UI 主流程能力块：Workbench Flow Controller

本阶段属于 UI 主流程。

### 202.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowController.js
```

新增导出：

```js
WORKBENCH_FLOW_CONTROLLER_HANDLERS
createWorkbenchFlowController()
```

`createWorkbenchFlowController(handlers)` 负责把标准 flow action 路由到 Workbench 提供的处理器：

```js
select-runtime-result       -> selectRuntimeResult
select-runtime-state-point  -> selectRuntimeStatePoint
select-contribution-point   -> selectContributionPoint
focus-runtime-action        -> focusRuntimeAction
focus-edit-source           -> focusEditSource
return-runtime-result       -> returnRuntimeResult
```

`Workbench.vue` 不再直接维护 `dispatchWorkbenchFlowAction()` 内的 action kind 分支，而是创建 controller：

```js
const workbenchFlowController = createWorkbenchFlowController(...)
```

然后由 `dispatchWorkbenchFlowAction(action)` 调用：

```js
workbenchFlowController.dispatch(action)
```

controller 的 `dispatch()` 会返回诊断结果：

```js
{
  handled,
  kind,
  source,
  handlerKey,
  reason,
  action
}
```

当前 `Workbench.vue` 只消费副作用，暂不展示该诊断结果。

### 202.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的主流程动作调度结构；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 202.3 验证

- 新增 `src/__tests__/features/workbenchFlowController.test.js`，覆盖每个 action kind 到对应 handler 的路由。
- controller 测试覆盖 disabled、unsupported 和 missing-handler action 不会误触发处理器。
- Workbench 视图测试继续覆盖 dispatcher 接入后的实际主流程行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、59 条测试。
- `npm run test -- --run`：通过，20 个测试文件、144 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 203. UI 主流程能力块：Runtime Entry Flow Action

本阶段属于 UI 主流程。

### 203.1 结构变化

`WORKBENCH_FLOW_ACTION_KINDS` 新增：

```js
OPEN_RUNTIME_RESULTS: 'open-runtime-results'
```

`WORKBENCH_FLOW_CONTROLLER_HANDLERS` 新增：

```js
OPEN_RUNTIME_RESULTS: 'openRuntimeResults'
```

`WorkbenchFlowPanel` 的“查看运行结果”入口不再发出专用父事件：

```js
open-runtime-results
```

改为发出标准 flow action：

```js
{
  kind: 'open-runtime-results',
  source: 'workbench-flow-panel',
  actionId,
  payload: {
    runtimeSimLogCount
  }
}
```

`Workbench.vue` 不再监听：

```js
@open-runtime-results="openRuntimeResultsFlow"
```

而是通过既有统一入口消费：

```js
@dispatch-flow-action="dispatchWorkbenchFlowAction"
```

controller 将 `open-runtime-results` 路由到：

```js
openRuntimeResultsFlow({ actionId })
```

### 203.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的主流程入口事件合同；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 203.3 验证

- flow model 测试覆盖新增 `open-runtime-results` action kind。
- controller 测试覆盖 `open-runtime-results` 路由到 `openRuntimeResults` handler。
- Workbench 视图测试覆盖：主流程条“查看运行结果”会发出标准 flow action，并保持原有运行结果打开、编辑动作、返回刷新结果闭环。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、59 条测试。
- `npm run test -- --run`：通过，20 个测试文件、144 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 204. UI 主流程能力块：Runtime Flow Plan

本阶段属于 UI 主流程。

### 204.1 结构变化

新增模块：

```js
src/features/workbench/workbenchRuntimeFlowPlan.js
```

新增导出：

```js
WORKBENCH_RUNTIME_FLOW_PLAN_KINDS
WORKBENCH_RUNTIME_FLOW_PLAN_MODES
createRuntimeEntryFlowPlan()
createRuntimePointFocusFlowPlan()
```

runtime flow plan 的主要字段：

```js
{
  kind,
  mode,
  actionId,
  statePointId,
  calculatorScope,
  pulseCalculatorFocus,
  selectFirstRuntimePoint,
  selectRuntimeStatePoint,
  clearRuntimeSelection,
  stateCurveFocusMode,
  stateCurveLayerFilters,
  stateCurveTrackFilters,
  runtimeLogFocusSource
}
```

`createRuntimeEntryFlowPlan()` 用于描述：

```js
runtime-entry -> runtime-result
runtime-entry -> runtime-overview
```

`createRuntimePointFocusFlowPlan()` 用于描述：

```js
runtime-point-focus -> runtime-result
runtime-point-focus -> runtime-point-empty
```

`Workbench.vue` 新增内部执行入口：

```js
applyRuntimeFlowPlan(plan)
```

以下 Workbench 主流程函数改为先创建 plan，再应用 plan：

```js
openRuntimeResultsFlow()
focusRuntimePointFromAnalysis()
syncRuntimeResultForSelectedAction()
```

### 204.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的运行主流程状态转换组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 204.3 验证

- 新增 `src/__tests__/features/workbenchRuntimeFlowPlan.test.js`，覆盖运行入口存在运行点、无运行点进入总览、运行点聚焦和空运行点聚焦。
- Workbench 视图测试继续覆盖主流程条打开运行结果、编辑结果动作、返回刷新结果的闭环行为。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、63 条测试。
- `npm run test -- --run`：通过，21 个测试文件、148 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 205. UI 主流程能力块：Action Edit Flow Plan

本阶段属于 UI 主流程。

### 205.1 结构变化

新增模块：

```js
src/features/workbench/workbenchActionEditFlowPlan.js
```

新增导出：

```js
WORKBENCH_ACTION_EDIT_FLOW_PLAN_KINDS
createRuntimeActionEditFocusPlan()
createEditSourceActionEditFocusPlan()
```

action edit flow plan 的主要字段：

```js
{
  kind,
  canApply,
  actionId,
  requiresExistingAction,
  actionEditFocus
}
```

`createRuntimeActionEditFocusPlan()` 用于描述：

```js
runtime-action-focus
```

其 `actionEditFocus` 保留运行结果定位所需的字段：

```js
{
  actionId,
  fieldKey,
  label,
  previousValue,
  nextValue,
  changeSummary,
  editOrigin,
  originStatePointId,
  originTrackKey,
  originFrameLabel,
  sequence
}
```

`createEditSourceActionEditFocusPlan()` 用于描述：

```js
edit-source-focus
```

`Workbench.vue` 新增内部执行入口：

```js
applyActionEditFlowPlan(plan)
```

以下 Workbench 主流程函数改为先创建 plan，再应用 plan：

```js
focusRuntimeAction()
focusActionEditSource()
```

### 205.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的动作编辑焦点状态转换组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 205.3 验证

- 新增 `src/__tests__/features/workbenchActionEditFlowPlan.test.js`，覆盖运行结果定位编辑焦点、分析编辑来源焦点和不完整 plan 禁用。
- Workbench 视图测试继续覆盖运行结果定位动作、编辑动作和回到刷新结果的闭环行为。
- `npm run test -- --run src/__tests__/features/workbenchActionEditFlowPlan.test.js src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、62 条测试。
- `npm run test -- --run`：通过，22 个测试文件、151 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 206. UI 主流程能力块：Runtime Result Return Plan

本阶段属于 UI 主流程。

### 206.1 结构变化

`WORKBENCH_RUNTIME_FLOW_PLAN_KINDS` 新增：

```js
RUNTIME_RESULT_RETURN: 'runtime-result-return'
```

`workbenchRuntimeFlowPlan.js` 新增导出：

```js
createRuntimeResultReturnFlowPlan()
```

runtime flow plan 新增字段：

```js
selectActionId
```

`createRuntimeResultReturnFlowPlan()` 用于描述：

```js
runtime-result-return -> runtime-result
runtime-result-return -> runtime-point-empty
```

其主要输出字段：

```js
{
  kind,
  mode,
  actionId,
  selectActionId,
  statePointId,
  calculatorScope,
  pulseCalculatorFocus,
  selectRuntimeStatePoint,
  clearRuntimeSelection,
  stateCurveFocusMode,
  stateCurveLayerFilters,
  stateCurveTrackFilters,
  runtimeLogFocusSource
}
```

`Workbench.vue` 的 `applyRuntimeFlowPlan(plan)` 新增：

```js
plan.selectActionId
```

用于在运行结果返回前选中目标动作。

以下 Workbench 主流程函数改为先创建 runtime result return plan，再应用 plan：

```js
selectActionResult()
returnRuntimeResultFromProperties()
```

### 206.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的运行结果返回状态转换组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 206.3 验证

- `src/__tests__/features/workbenchRuntimeFlowPlan.test.js` 新增覆盖运行结果返回到目标运行点，以及空运行点返回。
- Workbench 视图测试继续覆盖结果行定位、回到刷新结果、运行详情/曲线/日志同步。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、61 条测试。
- `npm run test -- --run`：通过，22 个测试文件、153 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 207. UI 主流程能力块：Workbench Flow Plan Controller

本阶段属于 UI 主流程。

### 207.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowPlanController.js
```

新增导出：

```js
WORKBENCH_FLOW_PLAN_CONTROLLER_METHODS
createWorkbenchFlowPlanController()
```

`createWorkbenchFlowPlanController()` 接收以下 getter：

```js
{
  getRuntimeProjection,
  getSelectedActionId,
  getActionEditFocusSequence
}
```

controller 统一提供以下 plan 生成方法：

```js
createRuntimeEntryPlan()
createRuntimePointFocusPlan()
createRuntimeResultReturnPlan()
createRuntimeActionEditFocusPlan()
createEditSourceActionEditFocusPlan()
```

`Workbench.vue` 不再直接导入以下具体 plan 构造器：

```js
createRuntimeEntryFlowPlan
createRuntimePointFocusFlowPlan
createRuntimeResultReturnFlowPlan
createRuntimeActionEditFocusPlan
createEditSourceActionEditFocusPlan
```

改为创建：

```js
const workbenchFlowPlanController = createWorkbenchFlowPlanController(...)
```

再通过 `WORKBENCH_FLOW_PLAN_CONTROLLER_METHODS` 获取对应 plan。

### 207.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的主流程 plan 生成组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 207.3 验证

- 新增 `src/__tests__/features/workbenchFlowPlanController.test.js`，覆盖运行入口、运行结果返回、运行点聚焦、运行结果定位编辑焦点和分析编辑来源焦点 plan 创建。
- Workbench 视图测试继续覆盖现有编辑、运行、查看、回改、回结果闭环行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchActionEditFlowPlan.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、64 条测试。
- `npm run test -- --run`：通过，23 个测试文件、155 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 208. UI 主流程能力块：Flow Controller Plan Handlers

本阶段属于 UI 主流程。

### 208.1 结构变化

`src/features/workbench/workbenchFlowController.js` 新增导出：

```js
createWorkbenchFlowPlanHandlers()
```

`createWorkbenchFlowPlanHandlers()` 接收：

```js
{
  flowPlanController,
  applyRuntimeFlowPlan,
  applyActionEditFlowPlan,
  selectRuntimeStatePoint
}
```

并为 `createWorkbenchFlowController()` 生成标准 handlers：

```js
openRuntimeResults
selectRuntimeResult
selectRuntimeStatePoint
selectContributionPoint
focusRuntimeAction
focusEditSource
returnRuntimeResult
```

其中：

```js
openRuntimeResults      -> createRuntimeEntryPlan -> applyRuntimeFlowPlan
selectRuntimeResult     -> createRuntimeResultReturnPlan -> applyRuntimeFlowPlan
selectContributionPoint -> createRuntimePointFocusPlan -> applyRuntimeFlowPlan
focusRuntimeAction      -> createRuntimeActionEditFocusPlan -> applyActionEditFlowPlan
focusEditSource         -> createEditSourceActionEditFocusPlan -> applyActionEditFlowPlan
returnRuntimeResult     -> createRuntimeResultReturnPlan -> applyRuntimeFlowPlan
selectRuntimeStatePoint -> selectRuntimeStatePoint
```

`Workbench.vue` 不再维护以下中转函数：

```js
openRuntimeResultsFlow()
selectActionResult()
returnRuntimeResultFromProperties()
focusRuntimeAction()
focusActionEditSource()
selectActionContributionRuntimePoint()
focusRuntimePointFromAnalysis()
```

`Workbench.vue` 改为：

```js
const workbenchFlowController = createWorkbenchFlowController(
  createWorkbenchFlowPlanHandlers(...)
)
```

### 208.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的 flow action 到 plan 的主流程接线方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 208.3 验证

- `src/__tests__/features/workbenchFlowController.test.js` 新增覆盖 flow action 到 plan controller 与 apply 函数的绑定。
- Workbench 视图测试继续覆盖现有编辑、运行、查看、回改、回结果闭环行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、58 条测试。
- `npm run test -- --run`：通过，23 个测试文件、156 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 209. UI 主流程能力块：Workbench Flow Runtime

本阶段属于 UI 主流程。

### 209.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowRuntime.js
```

新增导出：

```js
createWorkbenchFlowRuntime()
```

`createWorkbenchFlowRuntime()` 接收 Workbench 本地状态写入回调：

```js
{
  actionExists,
  selectAction,
  setActionEditFocus,
  focusCalculatorScope,
  setCalculatorScope,
  selectRuntimeStatePoint,
  clearRuntimeSelection,
  setStateCurveLayerFilters,
  setStateCurveTrackFilters,
  focusRuntimeLog
}
```

flow runtime 提供：

```js
applyActionEditFlowPlan(plan)
applyRuntimeFlowPlan(plan)
```

`Workbench.vue` 不再维护本地函数：

```js
applyActionEditFlowPlan()
applyRuntimeFlowPlan()
```

改为创建：

```js
const workbenchFlowRuntime = createWorkbenchFlowRuntime(...)
```

并把以下执行入口交给 `createWorkbenchFlowPlanHandlers()`：

```js
workbenchFlowRuntime.applyRuntimeFlowPlan
workbenchFlowRuntime.applyActionEditFlowPlan
```

`syncRuntimeResultForSelectedAction()` 也改为通过：

```js
workbenchFlowRuntime.applyRuntimeFlowPlan(...)
```

### 209.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的 flow plan 应用组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 209.3 验证

- 新增 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 action edit plan 应用、禁用 plan、缺失动作、runtime plan 应用、运行总览清空和 calculator focus。
- Workbench 视图测试继续覆盖现有编辑、运行、查看、回改、回结果闭环行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、60 条测试。
- `npm run test -- --run`：通过，24 个测试文件、160 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 210. UI 主流程能力块：Flow Runtime Scope State

本阶段属于 UI 主流程。

### 210.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowRuntimeScope.js
```

新增导出：

```js
WORKBENCH_FLOW_RUNTIME_SCOPES
createWorkbenchFlowRuntimeScopeState()
```

`createWorkbenchFlowRuntimeScopeState()` 输出：

```js
{
  calculatorScope,
  statePointId,
  selectRuntimeStatePoint,
  clearRuntimeSelection,
  stateCurveFocusMode,
  stateCurveLayerFilters,
  stateCurveTrackFilters,
  runtimeLogFocus
}
```

支持的 scope：

```js
runtime
generation
```

`Workbench.vue` 的 `focusThreeValueCalculatorScope()` 不再直接维护 runtime / generation 分支细节，改为：

```js
createWorkbenchFlowRuntimeScopeState(...)
applyCalculatorScopeFlowState(...)
```

新增内部应用函数：

```js
applyCalculatorScopeFlowState(scopeState)
```

### 210.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的 calculator scope 切换状态组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 210.3 验证

- 新增 `src/__tests__/features/workbenchFlowRuntimeScope.test.js`，覆盖 runtime 有首点、runtime 无首点、generation 三种视角切换。
- Workbench 视图测试继续覆盖 calculator scope 切换相关的资源曲线、日志和运行详情行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntimeScope.test.js src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、60 条测试。
- `npm run test -- --run`：通过，25 个测试文件、163 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 211. UI 主流程能力块：Flow Runtime Point Selection

本阶段属于 UI 主流程。

### 211.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowRuntimePointSelection.js
```

新增导出：

```js
createWorkbenchFlowRuntimePointSelectionState()
```

`createWorkbenchFlowRuntimePointSelectionState()` 输出：

```js
{
  statePointId,
  selectedStatePointId,
  stateCurveFocusMode,
  shouldSelectRuntimeAction,
  runtimeLogFocus
}
```

`Workbench.vue` 的 `selectRuntimeStatePoint()` 不再直接维护运行点选择分支，改为：

```js
createWorkbenchFlowRuntimePointSelectionState(...)
applyRuntimePointSelectionState(...)
```

新增内部应用函数：

```js
applyRuntimePointSelectionState(selectionState)
```

### 211.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 的运行点选择状态组织方式；模拟结果、三值计算、项目文件、runtime projection 结构不变。

### 211.3 验证

- 新增 `src/__tests__/features/workbenchFlowRuntimePointSelection.test.js`，覆盖运行点选中和运行点清空两条主流程。
- Workbench 视图测试继续覆盖动作编辑、运行结果查看、资源曲线和详情回跳行为。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntimePointSelection.test.js src/__tests__/features/workbenchFlowRuntimeScope.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、58 条测试。
- `npm run test -- --run`：通过，26 个测试文件、165 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 212. 生成层能力块：Action Hit ThreeValueDelta Generation Entry

本阶段属于生成层。

### 212.1 结构变化

新增模块：

```js
src/simulation/generation/actionHitThreeValueDeltaGeneration.js
```

新增导出：

```js
createActionHitThreeValueDeltaGeneration()
```

`createActionHitThreeValueDeltaGeneration()` 输出：

```js
{
  schemaVersion,
  sourceKind,
  status,
  contractName,
  inputSourceKind,
  inputStatus,
  inputSources,
  threeValueGenerationLayer,
  standardContract,
  actions,
  hits,
  deltas,
  summary,
  applied
}
```

其中 `summary` 明确记录：

```js
{
  contractName,
  generationLayerSourceKind,
  generationLayerStatus,
  standardContractSourceKind,
  standardContractStatus,
  inputSourceKind,
  inputStatus,
  topology,
  deltaFields,
  runtimeDeltaPolicy,
  actionCount,
  hitCount,
  deltaCount,
  appliedDeltaCount,
  candidateDeltaCount,
  sampledDeltaCount,
  placeholderDeltaCount,
  applied
}
```

`createThreeValueGenerationBundle()` 结构新增字段：

```js
actionHitThreeValueDeltaGeneration
```

`runtimeInputSource` 新增字段：

```js
generationEntrySourceKind
generationEntryStatus
```

bundle `summary` 新增字段：

```js
generationEntrySourceKind
generationEntryStatus
```

`src/simulation/index.js` 新增导出：

```js
createActionHitThreeValueDeltaGeneration
```

### 212.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响生成层 bundle / runtime input source 的中间结构；HP / 韧性 / 自身能量 delta 结果、runtime projection、UI 保存草稿结构不变。

### 212.3 验证

- 新增 `src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js`，覆盖 generation entry 的 topology、delta fields、runtime delta policy、标准合同引用关系和三值 delta 字段。
- 更新 `src/__tests__/simulation/threeValueGenerationBuilder.test.js`，确认 bundle 从 generation entry 取得 `standardContract`，并写入 generation entry 来源字段。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/threeValueGenerationLayer.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js`：通过，4 个测试文件、7 条测试。
- `npm run test -- --run`：通过，27 个测试文件、166 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 213. 运行时层能力块：Action Hit ThreeValueDelta Runtime Input

本阶段属于运行时层。

### 213.1 结构变化

新增模块：

```js
src/simulation/runtime/actionHitThreeValueRuntimeInput.js
```

新增导出：

```js
ACTION_HIT_THREE_VALUE_RUNTIME_INPUT_SOURCE
createActionHitThreeValueRuntimeInput()
```

`ACTION_HIT_THREE_VALUE_RUNTIME_INPUT_SOURCE` 固定为：

```js
threeValueRuntimeInput.appliedDeltas
```

`createActionHitThreeValueRuntimeInput()` 输入支持：

```js
{
  runtimeInputSource,
  actionHitThreeValueDeltaGeneration,
  threeValueGenerationLayer
}
```

`createActionHitThreeValueRuntimeInput()` 输出：

```js
{
  schemaVersion,
  sourceKind,
  status,
  contractName,
  appliedDeltaSource,
  inputSourceKind,
  inputStatus,
  runtimeInputSourceKind,
  runtimeInputSourceStatus,
  generationEntrySourceKind,
  generationEntryStatus,
  generationLayerSourceKind,
  generationLayerStatus,
  standardContractSourceKind,
  standardContractStatus,
  appliedOnly,
  deltas,
  appliedDeltas,
  ignoredDeltaCount,
  summary,
  applied
}
```

`summary` 新增或明确字段：

```js
{
  appliedDeltaSource,
  generationEntrySourceKind,
  generationEntryStatus,
  generationLayerSourceKind,
  generationLayerStatus,
  standardContractSourceKind,
  standardContractStatus,
  standardContractActionCount,
  standardContractHitCount,
  inputDeltaCount,
  appliedDeltaCount,
  ignoredDeltaCount,
  appliedTrackKeys,
  appliedLayerKeys,
  ignoredLayerCounts,
  appliedOnly,
  applied
}
```

`src/simulation/runtime/threeValueRuntimeInput.js` 变更为兼容导出层：

```js
createThreeValueRuntimeInput(options) -> createActionHitThreeValueRuntimeInput(options)
```

`createThreeValueRuntimeProjection()` 新增可选输入：

```js
actionHitThreeValueDeltaGeneration
```

runtime projection 输出来源调整：

```js
summary.source = 'threeValueRuntimeInput.appliedDeltas'
summary.runtimeInputSource = 'threeValueRuntimeInput.appliedDeltas'
outputContract.outputs.simLog.inputSource = 'threeValueRuntimeInput.appliedDeltas'
enemyStateCurve.sourceKind = 'three-value-runtime-input-applied-enemy-deltas'
runtime point sourceKind = 'three-value-runtime-input-applied-delta'
```

runtime projection summary 新增字段：

```js
runtimeGenerationEntrySourceKind
runtimeGenerationEntryStatus
```

`src/simulation/projection/projectSimulationResult.js` 现在把 bundle 里的 `actionHitThreeValueDeltaGeneration` 传给 runtime projection。

`src/simulation/index.js` 新增导出：

```js
ACTION_HIT_THREE_VALUE_RUNTIME_INPUT_SOURCE
createActionHitThreeValueRuntimeInput
createThreeValueRuntimeInput
```

### 213.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响运行时中间结构与来源追踪；HP / 韧性 / 自身能量 delta 数值、runtime projection 曲线结果、Workbench 草稿结构不变。

### 213.3 验证

- 新增 `src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js`，覆盖 runtime input 的 applied-only 筛选、运行时序号、三值字段归一化、ignored layer 统计和 generation entry 来源追踪。
- 更新 `src/__tests__/simulation/threeValueRuntimeProjection.test.js` 与 `src/__tests__/simulation/firstVerticalSliceSimulation.test.js`，确认 runtime 输出来源统一到 `threeValueRuntimeInput.appliedDeltas`。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，5 个测试文件、19 条测试。
- `npm run test -- --run`：通过，28 个测试文件、167 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 214. UI 主流程能力块：Workbench Flow Contract Context

本阶段属于 UI 主流程。

### 214.1 结构变化

新增模块：

```js
src/features/workbench/workbenchFlowContractContext.js
```

新增导出：

```js
createWorkbenchFlowContractContext()
```

`createWorkbenchFlowContractContext()` 输入：

```js
{
  generationBundle,
  runtimeProjection
}
```

`createWorkbenchFlowContractContext()` 输出：

```js
{
  contractName,
  generationEntry,
  standardContract,
  runtimeInput,
  runtimeOutput
}
```

其中 `generationEntry` 与 `standardContract` 统一包含：

```js
{
  sourceKind,
  status,
  actionCount,
  hitCount,
  deltaCount,
  appliedDeltaCount,
  ready
}
```

`runtimeInput` 包含：

```js
{
  sourceKind,
  status,
  runtimeInputSourceKind,
  generationEntrySourceKind,
  appliedDeltaSource,
  inputDeltaCount,
  appliedDeltaCount,
  ignoredDeltaCount,
  appliedOnly,
  ready
}
```

`runtimeOutput` 包含：

```js
{
  sourceKind,
  status,
  simLogInputSource,
  stateCurvesSourceKind,
  resourceCurvesSourceKind,
  outputCount,
  simLogCount,
  ready
}
```

`createWorkbenchFlowModel()` 新增输入：

```js
generationBundle
```

`createWorkbenchFlowModel()` 输出新增字段：

```js
contractContext
```

`controls.canOpenRuntimeResults` 现在要求：

```js
contractContext.runtimeOutput.ready && runtimeSimLogCount > 0
```

`WorkbenchFlowPanel` 新增主流程数据属性：

```html
data-contract-name
data-generation-entry-status
data-runtime-input-source
data-runtime-output-status
```

`Workbench.vue` 现在把 `simulationResult.threeValueGenerationBundle` 同时传入 `WorkbenchFlowPanel` 与 `createWorkbenchFlowModel()`。

### 214.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程模型与面板的数据上下文；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 214.3 验证

- 新增 `src/__tests__/features/workbenchFlowContractContext.test.js`，覆盖 generation entry、standard contract、runtime input、runtime output 的来源、状态和 ready 判断。
- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，确认 flow model 暴露 `contractContext`，并用 runtime output readiness 控制运行结果入口。
- 更新 `src/__tests__/views/Workbench.test.js`，确认真实 Workbench 主流程面板暴露合同名称、generation entry 状态、runtime input 来源和 runtime output 状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、58 条测试。
- `npm run test -- --run`：通过，29 个测试文件、168 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告，且本机 PowerShell/oh-my-posh 输出过非构建失败的通道噪声。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 215. UI 主流程能力块：Workbench Runtime Entry Route

本阶段属于 UI 主流程。

### 215.1 结构变化

`createRuntimeEntryFlowPlan()` 新增输入：

```js
fallbackToFirstRuntimePoint
```

`runtime entry` plan 新增字段：

```js
routeSource
```

可取值：

```js
selected-action-runtime-point
first-runtime-point
runtime-overview
```

行为规则：

```js
selectedActionRuntimePoint = findFirstRuntimeStatePointForAction(...)
fallbackRuntimePoint = fallbackToFirstRuntimePoint
  ? createRuntimeStatePointContexts(runtimeProjection)[0]
  : null
runtimePoint = selectedActionRuntimePoint ?? fallbackRuntimePoint
```

`createWorkbenchFlowPlanController().createRuntimeEntryPlan()` 透传：

```js
fallbackToFirstRuntimePoint
```

`createWorkbenchFlowController()` 对 `OPEN_RUNTIME_RESULTS` 透传 action payload。

`createWorkbenchFlowPlanHandlers().openRuntimeResults` 透传：

```js
fallbackToFirstRuntimePoint
```

`WorkbenchFlowPanel` 的 open runtime action payload 新增：

```js
fallbackToFirstRuntimePoint: true
```

### 215.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程动作路由；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 215.3 验证

- 更新 `src/__tests__/features/workbenchRuntimeFlowPlan.test.js`，覆盖 selected action runtime point、runtime overview、first runtime point fallback 三种 route source。
- 更新 `src/__tests__/features/workbenchFlowPlanController.test.js` 与 `src/__tests__/features/workbenchFlowController.test.js`，确认 fallback payload 能从主流程 action 进入 runtime entry plan。
- 更新 `src/__tests__/views/Workbench.test.js`，确认选中无结果动作后主动打开运行结果会定位首个运行点，并确认无结果动作自动同步仍会清空 stale runtime detail。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、66 条测试。
- `npm run test -- --run`：通过，29 个测试文件、170 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 216. UI 主流程能力块：Runtime Point Focus Route

本阶段属于 UI 主流程。

### 216.1 结构变化

`createWorkbenchFlowController()` 对 `SELECT_RUNTIME_STATE_POINT` 的 handler payload 从单个字符串：

```js
statePointId
```

调整为结构化对象：

```js
{
  actionId,
  statePointId,
  source
}
```

`createWorkbenchFlowPlanHandlers()` 对 `SELECT_RUNTIME_STATE_POINT` 不再直接调用 `selectRuntimeStatePoint()`，而是创建并应用：

```js
WORKBENCH_FLOW_PLAN_CONTROLLER_METHODS.RUNTIME_POINT_FOCUS
```

payload 为：

```js
{
  statePointId,
  source: source || 'runtime-state-point'
}
```

`Workbench.vue` 移除 `createWorkbenchFlowPlanHandlers()` 中的旧直连 `selectRuntimeStatePoint` 参数。运行点选择现在统一通过：

```text
flow action -> flow controller -> runtime point focus plan -> workbench flow runtime
```

### 216.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程路由；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 216.3 验证

- 更新 `src/__tests__/features/workbenchFlowController.test.js`，确认 `select-runtime-state-point` 进入 `runtime-point-focus` plan，并保留 flow action 来源。
- 更新 `src/__tests__/views/Workbench.test.js`，确认资源曲线点选择后的 runtime focus source 来自 `resource-runtime-curve`。
- `npm run test -- --run src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、63 条测试。
- `npm run test -- --run`：通过，29 个测试文件、170 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 217. UI 主流程能力块：State Curve Runtime Route

本阶段属于 UI 主流程。

### 217.1 结构变化

`createRuntimePointFocusFlowPlan()` 新增可选输入：

```js
preserveStateCurveFilters
```

默认值为 `false`。默认 runtime point focus 行为不变：进入 runtime 视角、选中 runtime point，并应用 applied-only 状态曲线过滤。

当 `preserveStateCurveFilters: true` 时，plan 仍会：

```js
{
  calculatorScope: 'runtime',
  selectRuntimeStatePoint: true,
  stateCurveFocusMode: 'selected',
  runtimeLogFocusSource
}
```

但不会覆盖当前：

```js
stateCurveLayerFilters
stateCurveTrackFilters
```

`createWorkbenchFlowPlanController().createRuntimePointFocusPlan()` 透传该参数。

`Workbench.vue` 的 `selectStateCurvePoint(pointId)` 现在先判断 `pointId` 是否存在于 `threeValueRuntimeProjection` 的 runtime state point contexts：

```text
runtime point -> createRuntimePointFocusPlan({ source: 'state-curve-point', preserveStateCurveFilters: true })
non-runtime point -> 保持原有 selectedStateCurvePointId 选择逻辑
empty point -> 清空选择并回到 all 视角
```

### 217.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程路由；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 217.3 验证

- 更新 `src/__tests__/features/workbenchRuntimeFlowPlan.test.js`，确认 runtime point focus 可以在保留曲线过滤的同时进入 runtime point。
- 更新 `src/__tests__/views/Workbench.test.js`，确认点击 applied 时间轴 marker 后进入 selected runtime 视角，并将 runtime focus source 标记为 `state-curve-point`。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、64 条测试。
- `npm run test -- --run`：通过，29 个测试文件、171 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 218. UI 主流程能力块：Runtime Result Source Route

本阶段属于 UI 主流程。

### 218.1 结构变化

`createWorkbenchFlowController()` 对以下 action 的 handler payload 新增 `source`：

```js
SELECT_RUNTIME_RESULT
RETURN_RUNTIME_RESULT
```

payload 从：

```js
{
  actionId,
  statePointId
}
```

扩展为：

```js
{
  actionId,
  statePointId,
  source
}
```

`createWorkbenchFlowPlanHandlers()` 创建 `RUNTIME_RESULT_RETURN` plan 时不再强制写死：

```js
source: 'action-result'
```

而是使用：

```js
source: source || 'action-result'
```

新增 `src/features/workbench/runtimeFocusSource.js`，集中维护 runtime result focus source 分类：

```js
isRuntimeResultFocusSource(source)
normalizeRuntimeLogFocusScope(source)
```

当前归为 result focus 的来源包括：

```text
action-result
analysis-action-result
analysis-edit-result
properties-panel
event-log-runtime-detail
runtime-detail
workbench-flow-panel
```

`EventLogPanel` 使用 `normalizeRuntimeLogFocusScope()` 继续把这些来源映射为既有 `action-result` 日志 scope。

`ResourceMonitorPanel` 使用 `isRuntimeResultFocusSource()` 继续把这些来源显示为既有“动作结果定位”语义；`refreshed-edit-result` 仍优先显示为“刷新后结果”。

### 218.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程路由来源；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 218.3 验证

- 新增 `src/__tests__/features/runtimeFocusSource.test.js`，覆盖结果入口 source 分类与日志 scope 归一。
- 更新 `src/__tests__/features/workbenchFlowController.test.js`，确认 `SELECT_RUNTIME_RESULT` / `RETURN_RUNTIME_RESULT` 的 source 进入 runtime result return plan。
- 更新 `src/__tests__/views/Workbench.test.js`，确认普通结果定位、日志回看和编辑反馈回看分别保留真实 `data-runtime-focus-source`。
- `npm run test -- --run src/__tests__/features/runtimeFocusSource.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、59 条测试。
- `npm run test -- --run`：通过，30 个测试文件、173 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 219. UI 主流程能力块：Runtime Action Edit Source Route

本阶段属于 UI 主流程。

### 219.1 结构变化

`createWorkbenchFlowController()` 对 `FOCUS_RUNTIME_ACTION` 不再直接把 `flowAction.payload` 交给 handler，而是先补齐 runtime action focus payload：

```js
{
  ...payload,
  actionId,
  statePointId,
  source
}
```

`createRuntimeActionEditFocusPlan()` 新增输入：

```js
source
```

并在 `actionEditFocus` 中写入：

```js
focusSource
```

`createEditSourceActionEditFocusPlan()` 也会保留传入 source 上的 `focusSource`，用于最近编辑反馈回到字段时不丢失来源链路。

Workbench 本地 `actionEditSource` / `actionEditFocus` 空状态新增：

```js
focusSource
```

`createActionEditOrigin()` 会在 runtime focus 产生的字段编辑中保留：

```js
{
  editOrigin: 'runtime-focus',
  focusSource,
  originStatePointId,
  originTrackKey,
  originFrameLabel
}
```

`createActionEditResultContext()` 继续把 `focusSource` 传给刷新后结果上下文。

前端派生属性新增：

```html
data-edit-focus-source
```

当前接入位置：

```text
TimelineGridPreview action block
PropertiesPanel action edit controls
AnalysisPanel action edit feedback
```

### 219.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench 主流程前端状态；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 219.3 验证

- 更新 `src/__tests__/features/workbenchActionEditFlowPlan.test.js`，确认 runtime action edit focus 写入 `focusSource`。
- 更新 `src/__tests__/features/workbenchFlowController.test.js` 与 `src/__tests__/features/workbenchFlowPlanController.test.js`，确认 `FOCUS_RUNTIME_ACTION` 的 source 能进入 action edit plan。
- 更新 `src/__tests__/views/Workbench.test.js`，确认主流程面板、运行详情、日志详情、资源曲线回到动作编辑后，时间轴、属性面板和最近编辑反馈保留对应 `data-edit-focus-source`。
- `npm run test -- --run src/__tests__/features/workbenchActionEditFlowPlan.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、62 条测试。
- `npm run test -- --run`：通过，30 个测试文件、173 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 220. UI 主流程能力块：Runtime Action Focus Flow Action Helper

本阶段属于 UI 主流程。

### 220.1 结构变化

新增：

```text
src/features/workbench/runtimeActionFocusFlowAction.js
```

提供统一入口：

```js
createRuntimeActionFocusFlowAction({
  source,
  detail,
  enabled,
  disabledReason
})
```

该 helper 统一生成：

```js
{
  kind: WORKBENCH_FLOW_ACTION_KINDS.FOCUS_RUNTIME_ACTION,
  source,
  actionId,
  statePointId,
  payload: {
    actionId,
    fieldKey,
    frameLabel,
    statePointId,
    trackKey
  },
  enabled,
  disabledReason
}
```

默认规则：

```js
fieldKey = detail?.fieldKey || 'startMs'
frameLabel = detail?.frameLabel ?? `${detail?.timeMs ?? 0}ms`
trackKey = detail?.trackKey ?? ''
enabled = enabled ?? Boolean(actionId)
disabledReason = 'missing-runtime-action'
```

已接入位置：

```text
WorkbenchFlowPanel -> source: workbench-flow-panel
RuntimeSelectedDetailPanel -> source: runtime-detail
EventLogPanel -> source: event-log-runtime-detail
ResourceMonitorPanel -> source: resource-runtime-curve
```

这些入口不再各自手写 `focus-runtime-action` payload，后续 runtime action focus 合同调整时只需要改共享 helper。

### 220.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程 action 拼装；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 220.3 验证

- 新增 `src/__tests__/features/runtimeActionFocusFlowAction.test.js`，覆盖共享 payload 合同、`frameLabel` fallback 和 `enabled` override。
- 更新四个 Workbench 面板，继续使用原有 source，并改为消费共享 `createRuntimeActionFocusFlowAction()`。
- `npm run test -- --run src/__tests__/features/runtimeActionFocusFlowAction.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、59 条测试。
- `npm run test -- --run`：通过，31 个测试文件、175 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。
- `git diff --check`：通过；仅有 Windows CRLF 提示。

## 221. UI 主流程能力块：Primary Flow Action Contract

本阶段属于 UI 主流程。

### 221.1 结构变化

`src/features/workbench/workbenchFlowModel.js` 新增：

```js
WORKBENCH_FLOW_PRIMARY_ACTION_KEYS
```

当前主操作 key：

```text
open-runtime-results
focus-runtime-action
return-runtime-result
```

`createWorkbenchFlowModel()` 输出新增：

```js
primaryAction: {
  key,
  kind,
  label,
  actionId,
  statePointId,
  enabled,
  disabledReason
}
```

当前阶段映射：

```text
action-edit / runtime-overview -> open-runtime-results
runtime-result -> focus-runtime-action
edit-result-ready -> return-runtime-result
edit-result-review -> focus-runtime-action
```

`WorkbenchFlowPanel` 根节点新增派生属性：

```html
data-flow-primary-kind
data-flow-primary-action-id
data-flow-primary-state-point-id
```

现有三个主流程按钮新增：

```html
data-primary-action="true|false"
```

并由 `primaryAction.kind` 决定哪一个按钮使用主操作样式。该变化只改变主流程按钮的模型合同和视觉优先级，不新增额外按钮。

### 221.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程状态；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 221.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖四种主流程阶段下的 `primaryAction` 合同。
- 更新 `src/__tests__/views/Workbench.test.js`，确认真实 Workbench 中主操作从 `open-runtime-results` 切到 `focus-runtime-action`，再切到 `return-runtime-result`，并保持原 dispatch 回路。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、58 条测试。
- `npm run test -- --run`：通过，31 个测试文件、175 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 222. UI 主流程能力块：Runtime Result Focus Flow Action Helper

本阶段属于 UI 主流程。

### 222.1 结构变化

新增：

```text
src/features/workbench/runtimeResultFocusFlowAction.js
```

提供两个统一入口。

运行点定位：

```js
createRuntimeStatePointFocusFlowAction({
  source,
  detail,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason
})
```

生成：

```js
{
  kind: WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_STATE_POINT,
  source,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason
}
```

默认 action 解析顺序：

```js
actionId || detail?.row?.actionId || detail?.actionId || ''
```

默认 state point 解析顺序：

```js
statePointId || detail?.statePointId || detail?.runtimeStatePointId || ''
```

运行结果定位：

```js
createRuntimeResultFocusFlowAction({
  source,
  detail,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason
})
```

生成：

```js
{
  kind: WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_RESULT,
  source,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason
}
```

已接入位置：

```text
WorkbenchFlowPanel runtime navigation -> createRuntimeStatePointFocusFlowAction()
ResourceMonitorPanel runtime curve point -> createRuntimeStatePointFocusFlowAction()
EventLogPanel runtime log row -> createRuntimeStatePointFocusFlowAction()
AnalysisPanel action result -> createRuntimeResultFocusFlowAction()
AnalysisPanel edit feedback result -> createRuntimeResultFocusFlowAction()
```

搜索确认 `SELECT_RUNTIME_STATE_POINT` / `SELECT_RUNTIME_RESULT` 的前端面板拼装已集中到该 helper。

### 222.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程运行结果定位 action 拼装；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 222.3 验证

- 新增 `src/__tests__/features/runtimeResultFocusFlowAction.test.js`，覆盖曲线/日志运行点定位、显式 statePointId 和刷新结果 disabled 状态。
- 更新 Workbench 主流程导航、资源曲线点、日志行、分析动作结果和刷新结果反馈，改为消费共享 helper。
- `rg -n "kind:\s*WORKBENCH_FLOW_ACTION_KINDS\.(SELECT_RUNTIME_RESULT|SELECT_RUNTIME_STATE_POINT)" src\features\workbench`：只剩 `runtimeResultFocusFlowAction.js` 内的集中生成点。
- `npm run test -- --run src/__tests__/features/runtimeResultFocusFlowAction.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、60 条测试。
- `npm run test -- --run`：通过，32 个测试文件、178 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 223. UI 主流程能力块：Runtime Action Edit Target Contract

本阶段属于 UI 主流程。

### 223.1 结构变化

`src/features/workbench/workbenchFlowModel.js` 新增并导出：

```js
createWorkbenchFlowRuntimeActionEditTarget(runtimeDetail)
```

该函数输出统一的运行结果回改目标：

```js
{
  actionId,
  fieldKey: 'startMs',
  frameLabel,
  statePointId,
  trackKey,
  trackLabel,
  label,
  canFocusAction
}
```

`createWorkbenchFlowModel()` 输出新增：

```js
runtimeActionEditTarget
```

来源为当前 `runtimeDetail`。当当前运行详情为空时，字段保持空值，`canFocusAction` 为 `false`。

已接入位置：

```text
WorkbenchFlowPanel edit runtime action button
RuntimeSelectedDetailPanel action focus button
ResourceMonitorPanel runtime curve selected point action focus
EventLogPanel runtime log action focus
```

这些入口会优先使用 `flowModel.runtimeActionEditTarget`；当状态点不匹配或没有 flow model 时，使用 `createWorkbenchFlowRuntimeActionEditTarget()` 从本地 detail / point / row 构造同形 fallback。

### 223.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程的运行结果回改目标；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 223.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 runtime result 与 edit result review 阶段的 `runtimeActionEditTarget`。
- 更新 WorkbenchFlowPanel、RuntimeSelectedDetailPanel、ResourceMonitorPanel、EventLogPanel，改为优先消费模型层回改目标。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/runtimeActionFocusFlowAction.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、60 条测试。
- `npm run test -- --run`：通过，32 个测试文件、178 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 224. UI 主流程能力块：Runtime Result Return Target Contract

本阶段属于 UI 主流程。

### 224.1 结构变化

`createWorkbenchFlowModel()` 输入新增：

```js
actionEditFocus
```

用于让 flow model 识别当前编辑是否来源于 runtime result focus。

`src/features/workbench/workbenchFlowModel.js` 新增并导出：

```js
createWorkbenchFlowRuntimeResultReturnTarget({
  actionEditFocus,
  editResult,
  runtimeActionEditTarget,
  selectedActionId
})
```

该函数复用既有 `createRuntimeResultReturnContext()`，输出：

```js
{
  status,
  actionId,
  fieldKey,
  label,
  summary,
  originStatePointId,
  statePointId
}
```

`createWorkbenchFlowModel()` 输出新增：

```js
runtimeResultReturnTarget
```

当 `actionEditFocus.editOrigin !== 'runtime-focus'`、action 不匹配、没有 origin state point，或没有刷新后 runtime state point 时，该字段为 `null`。

已接入位置：

```text
Workbench.vue -> createWorkbenchFlowModel({ actionEditFocus })
RuntimeSelectedDetailPanel -> flowModel.runtimeResultReturnTarget
EventLogPanel -> flowModel.runtimeResultReturnTarget
ResourceMonitorPanel -> flowModel.runtimeResultReturnTarget when selected point matches target statePointId
```

PropertiesPanel 保留原本 `allowOriginResult: true` 的本地来源结果 fallback，用于还未产生刷新结果时的“回到来源结果”入口。

### 224.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程的刷新结果回看目标；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 224.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 edit result ready 与 edit result review 阶段的 `runtimeResultReturnTarget`。
- 更新 RuntimeSelectedDetailPanel、EventLogPanel、ResourceMonitorPanel，改为优先消费模型层返回目标。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、61 条测试。
- `npm run test -- --run`：通过，32 个测试文件、178 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 225. UI 主流程能力块：Main Flow State Contract

本阶段属于 UI 主流程。

### 225.1 结构变化

`createWorkbenchFlowModel()` 输出新增：

```js
mainFlowState
```

`src/features/workbench/workbenchFlowModel.js` 新增并导出：

```js
createWorkbenchMainFlowState({
  phase,
  primaryAction,
  runtimeDetail,
  runtimeActionEditTarget,
  editResult,
  runtimeResultReturnTarget
})
```

`mainFlowState` 当前字段：

```js
{
  phase,
  primaryAction,
  runtimeDetail,
  runtimeActionEditTarget,
  editResult,
  runtimeResultReturnTarget,
  resultReturnTarget,
  nextTargetKind,
  currentRuntimeStatePointId,
  refreshedRuntimeStatePointId,
  actionEditStatePointId,
  returnStatePointId,
  canFocusRuntimeAction,
  canReturnRuntimeResult
}
```

`nextTargetKind` 当前映射：

```text
open-runtime-results -> runtime-results
focus-runtime-action -> runtime-action-edit
return-runtime-result -> runtime-result-return
```

`WorkbenchFlowPanel` 改为消费 `mainFlowState` 中的主操作、回改目标和结果返回目标，并暴露以下主流程定位字段：

```html
data-main-flow-next-target-kind
data-main-flow-action-edit-state-point-id
data-main-flow-return-state-point-id
```

### 225.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程状态合同；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 225.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 action edit、runtime result、edit result ready、edit result review 四种阶段的 `mainFlowState`。
- 更新 `src/__tests__/views/Workbench.test.js`，确认主流程面板在编辑、运行结果、刷新结果待回看、刷新结果已回看阶段暴露对应 `mainFlowState` 目标。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、58 条测试。
- `npm run test -- --run`：通过，32 个测试文件、178 条测试。
- `npm run build`：通过；仍有既有 Sass `@import` 弃用警告和 chunk 体积警告。

## 226. UI 主流程能力块：Shared Main Flow Targets

本阶段属于 UI 主流程。

### 226.1 结构变化

`src/features/workbench/workbenchFlowModel.js` 新增并导出：

```js
resolveWorkbenchMainFlowActionEditTarget({
  flowModel,
  fallbackTarget,
  statePointId
})

resolveWorkbenchMainFlowResultReturnTarget({
  flowModel,
  fallbackTarget,
  statePointId
})
```

两个解析函数优先读取：

```js
flowModel.mainFlowState.runtimeActionEditTarget
flowModel.mainFlowState.resultReturnTarget
```

当主流程目标不存在、缺少 `statePointId`，或与传入的 `statePointId` 不匹配时，才回退到调用方传入的 fallback。

已接入位置：

```text
PropertiesPanel -> flowModel.mainFlowState.resultReturnTarget
RuntimeSelectedDetailPanel -> main flow action edit / result return target
ResourceMonitorPanel -> selected curve point action edit / result context
EventLogPanel -> selected log action edit / result return target
```

`Workbench.vue` 传给 `PropertiesPanel` 的 props 新增：

```vue
:flow-model="workbenchFlowModel"
```

### 226.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程目标解析；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 226.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖主流程目标解析、状态点匹配和 fallback。
- 更新 `src/__tests__/views/Workbench.test.js`，确认主流程面板、属性面板、三值详情、资源曲线和日志详情共享同一个刷新结果返回点。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、58 条测试。

## 227. UI 主流程能力块：Shared Main Flow Actions

本阶段属于 UI 主流程。

### 227.1 结构变化

新增文件：

```text
src/features/workbench/workbenchMainFlowActions.js
```

该模块新增并导出：

```js
createWorkbenchOpenRuntimeResultsFlowAction({
  flowModel,
  source,
  enabled
})

createWorkbenchRuntimeStatePointFlowAction(options)

createWorkbenchRuntimeResultFlowAction(options)

createWorkbenchRuntimeActionEditFlowAction({
  source,
  target,
  enabled,
  disabledReason
})

createWorkbenchRuntimeResultReturnFlowAction({
  source,
  target,
  enabled,
  disabledReason
})
```

共享 action builder 统一生成以下 Workbench 主流程 action：

```text
open-runtime-results
select-runtime-state-point
select-runtime-result
focus-runtime-action
return-runtime-result
```

已接入位置：

```text
WorkbenchFlowPanel
PropertiesPanel
RuntimeSelectedDetailPanel
ResourceMonitorPanel
EventLogPanel
AnalysisPanel
```

`runtimeActionFocusFlowAction.js` 与 `runtimeResultFocusFlowAction.js` 仍作为底层 action payload 合同保留，面板层改为通过 `workbenchMainFlowActions.js` 消费。

### 227.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程 action 创建入口；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 227.3 验证

- 新增 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 open runtime、select runtime state point、select runtime result、focus runtime action、return runtime result。
- 继续运行 `src/__tests__/features/workbenchFlowModel.test.js` 与 `src/__tests__/views/Workbench.test.js`，确认主流程闭环行为不变。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、62 条测试。

## 228. UI 主流程能力块：Primary Flow Workspace Layout

本阶段属于 UI 主流程。

### 228.1 结构变化

`src/views/Workbench.vue` 的主界面布局由原先的同级 grid 区域：

```text
actions / timeline / resources / analysis / events
```

调整为：

```text
actions / mainflow / inspector
```

新增主流程容器：

```html
data-testid="workbench-main-flow-workspace"
data-testid="workbench-primary-flow"
data-testid="workbench-runtime-review-stack"
data-testid="workbench-side-inspector"
```

布局语义：

```text
workbench-main-flow-workspace
  actions: ActionLibraryPanel
  mainflow:
    TimelineGridPreview
    runtime-review-stack:
      ResourceMonitorPanel
      EventLogPanel
  inspector:
    PropertiesPanel
    EnemyPanel
    RuntimeSelectedDetailPanel
    AnalysisPanel
```

`workbench-main-flow-workspace` 与 `workbench-primary-flow` 暴露：

```html
data-flow-phase
data-main-flow-next-target-kind
```

`workbench-side-inspector` 暴露：

```html
data-flow-phase
```

### 228.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 布局结构；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 228.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，覆盖主流程工作区、主流程列、运行回看区域和右侧检查器的结构。
- 页面测试确认 action edit、runtime result、edit result ready、edit result review 阶段的布局状态跟随 `workbenchFlowModel` 更新。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、54 条测试。

## 229. UI 主流程能力块：Primary Flow Selection Contract

本阶段属于 UI 主流程。

### 229.1 结构变化

`src/features/workbench/workbenchFlowModel.js` 新增：

```js
WORKBENCH_MAIN_FLOW_REGIONS
```

当前值：

```js
{
  ACTION_EDIT: 'action-edit',
  RUNTIME_REVIEW: 'runtime-review'
}
```

`createWorkbenchFlowModel()` 输出新增：

```js
mainFlowSelection
```

新增并导出：

```js
createWorkbenchMainFlowSelection({
  phase,
  selectedAction,
  selectedStateCurvePointId,
  runtimeFocusSource,
  runtimeOverviewActive,
  runtimeDetail,
  editResult,
  mainFlowState
})
```

`mainFlowSelection` 当前字段：

```js
{
  phase,
  currentRegion,
  nextRegion,
  inspectorMode,
  selectedActionId,
  selectedActionName,
  selectedStateCurvePointId,
  selectedRuntimeStatePointId,
  pendingRuntimeStatePointId,
  refreshedRuntimeStatePointId,
  runtimeFocusSource,
  runtimeOverviewActive,
  hasRuntimeSelection,
  hasPendingRuntimeResult
}
```

`currentRegion` 表示当前主流程焦点在动作编辑区还是运行回看区。

`nextRegion` 由 `mainFlowState.nextTargetKind` 推导：

```text
runtime-results -> runtime-review
runtime-result-return -> runtime-review
runtime-action-edit -> action-edit
```

`inspectorMode` 当前取值：

```text
action-properties
edit-result
runtime-detail
```

`src/views/Workbench.vue` 的主流程布局容器新增消费字段：

```html
data-main-flow-current-region
data-main-flow-next-region
data-main-flow-selected-action-id
data-main-flow-selected-runtime-state-point-id
data-main-flow-pending-runtime-state-point-id
data-main-flow-inspector-mode
```

### 229.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、导入导出结构或 localStorage 数据。

该变化只影响 Workbench UI 主流程选择状态合同；三值计算、runtime projection 数值结果和草稿保存结构不变。

### 229.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 action edit、runtime result、edit result ready、edit result review 四种阶段的 `mainFlowSelection`。
- 更新 `src/__tests__/views/Workbench.test.js`，确认主流程布局容器同步当前区域、下一目标区域、选中运行点和待回看刷新点。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、58 条测试。

## 230. UI 主流程能力块：Main Flow Selection Consumers

### 230.1 结构变化

本阶段不变更保存数据、导入导出 schema 或 runtime 数值结构，只调整 Workbench 面板消费选择状态的 UI 合同。

`TimelineGridPreview` 新增可选输入：

```js
flowModel
```

当存在 `flowModel.mainFlowSelection` 时，时间轴优先使用：

```js
flowModel.mainFlowSelection.selectedActionId
flowModel.mainFlowSelection.selectedStateCurvePointId
flowModel.mainFlowSelection.runtimeFocusSource
```

缺省时继续回退到旧 props：

```js
selectedActionId
selectedStateCurvePointId
runtimeFocusSource
```

`ResourceMonitorPanel`、`EventLogPanel` 和 `AnalysisPanel` 的运行点选择也改为优先消费 `flowModel.mainFlowSelection.selectedStateCurvePointId`；`AnalysisPanel` 的当前动作判断改为优先消费 `flowModel.mainFlowSelection.selectedActionId`。

`TimelineGridPreview` 根节点新增诊断属性，用于 Workbench 主流程测试确认选择合同已经传入实际时间轴面板：

```html
data-flow-selected-action-id
data-flow-selected-state-curve-point-id
data-flow-runtime-focus-source
```

### 230.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、localStorage 草稿结构或任何游戏数据表结构。

该变化只影响 Workbench UI 面板消费主流程选择状态的方式；三值生成、runtime projection、simLog、stateCurves 和 summary 结果不变。

### 230.3 验证

- 更新 `src/__tests__/features/TimelineGridPreview.test.js`，覆盖时间轴在主流程选择合同与旧 props 冲突时优先采用 `mainFlowSelection`。
- 更新 `src/__tests__/views/Workbench.test.js`，确认 Workbench 中时间轴、资源曲线、事件日志和分析面板在 runtime result 与 edit result review 阶段同步到同一运行点。
- `npm run test -- --run src/__tests__/features/TimelineGridPreview.test.js src/__tests__/views/Workbench.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，3 个测试文件、60 条测试。
- `npm run test -- --run`：通过，33 个测试文件、183 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 231. UI 主流程能力块：State Curve Flow Entrypoints

### 231.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果，只扩展 Workbench UI flow action 的路由合同。

`select-runtime-state-point` action 的 `payload` 可以携带：

```js
{
  preserveStateCurveFilters: true
}
```

`workbenchFlowController` 在处理 `SELECT_RUNTIME_STATE_POINT` 时会把该字段透传给 `createRuntimePointFocusPlan`，使状态曲线入口可以聚焦运行点但保留当前曲线层/轨筛选。

`TimelineGridPreview` 新增 `dispatch-flow-action` 输出。点击已应用 runtime 状态点时，组件发出：

```js
{
  kind: 'select-runtime-state-point',
  source: 'state-curve-point',
  statePointId,
  payload: {
    preserveStateCurveFilters: true
  }
}
```

`AnalysisPanel` 的状态曲线列表、相邻点导航和同帧分组切换增加 runtime 点识别：当目标 `statePointId` 属于 runtime projection 时走 `select-runtime-state-point` 主流程 action；非 runtime 候选/采样/占位点继续使用原有 `select-state-curve-point` 本地选择事件。

### 231.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、localStorage 草稿结构或任何游戏数据表结构。

该变化只影响 Workbench UI 主流程 action 的入口路由；`simLog`、`stateCurves`、资源曲线、summary 和三值数值结果不变。

### 231.3 验证

- 更新 `src/__tests__/features/workbenchFlowController.test.js`，确认 `SELECT_RUNTIME_STATE_POINT` 可以把 `preserveStateCurveFilters` 送入 runtime point focus plan。
- 更新 `src/__tests__/views/Workbench.test.js`，确认时间轴 runtime 状态点点击发出主流程 action，并保持原有状态曲线导航范围。
- `npm run test -- --run src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、65 条测试。
- `npm run test -- --run`：通过，33 个测试文件、183 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 232. UI 主流程能力块：Main Flow Dispatch Result State

### 232.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果，只在 Workbench UI 层新增主流程 action 执行结果状态。

`src/views/Workbench.vue` 新增本地状态：

```js
workbenchFlowDispatchState
```

当前字段：

```js
{
  sequence,
  handled,
  kind,
  source,
  handlerKey,
  reason,
  actionId,
  statePointId
}
```

`dispatchWorkbenchFlowAction(action)` 现在会返回 `workbenchFlowController.dispatch(action)` 的结果，并把该结果规范化写入 `workbenchFlowDispatchState`。成功和失败都会被记录。

`workbench-main-flow-workspace` 新增诊断属性：

```html
data-main-flow-dispatch-sequence
data-main-flow-dispatch-handled
data-main-flow-dispatch-kind
data-main-flow-dispatch-source
data-main-flow-dispatch-handler-key
data-main-flow-dispatch-reason
data-main-flow-dispatch-action-id
data-main-flow-dispatch-state-point-id
```

### 232.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、localStorage 草稿结构或任何游戏数据表结构。

该变化只影响 Workbench UI 主流程 action 执行结果的运行时状态；`simLog`、`stateCurves`、资源曲线、summary 和三值数值结果不变。

### 232.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，确认初始状态、成功 action 和失败 action 都会在 Workbench 主流程工作区记录统一 dispatch result。
- `npm run test -- --run src/__tests__/views/Workbench.test.js src/__tests__/features/workbenchFlowController.test.js`：通过，2 个测试文件、58 条测试。
- `npm run test -- --run`：通过，33 个测试文件、184 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 233. UI 主流程能力块：Dispatch Result Flow Model Contract

### 233.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果，只把 Workbench UI 主流程 action 执行结果纳入 `WorkbenchFlowModel`。

`createWorkbenchFlowModel` 新增可选输入：

```js
flowDispatchState
```

模型新增输出：

```js
mainFlowDispatchResult
```

当前字段：

```js
{
  sequence,
  status,
  handled,
  hasResult,
  kind,
  source,
  handlerKey,
  reason,
  actionId,
  statePointId
}
```

`status` 当前取值：

```text
idle
handled
failed
```

`Workbench.vue` 将本地 `workbenchFlowDispatchState` 作为 `flowDispatchState` 输入传给 `createWorkbenchFlowModel`，主流程工作区改为读取 `workbenchFlowModel.mainFlowDispatchResult`。

`WorkbenchFlowPanel` 新增消费 `workbenchFlow.mainFlowDispatchResult`，用于让主流程面板和主流程工作区基于同一模型合同观察 action 执行状态。

### 233.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、localStorage 草稿结构或任何游戏数据表结构。

该变化只影响 Workbench UI 主流程模型的运行时状态；`simLog`、`stateCurves`、资源曲线、summary 和三值数值结果不变。

### 233.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 `mainFlowDispatchResult` 的 idle、handled、failed 规范化输出。
- 更新 `src/__tests__/views/Workbench.test.js`，确认 Workbench 主流程工作区和 `WorkbenchFlowPanel` 消费同一份 dispatch result。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，33 个测试文件、185 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 234. UI 主流程能力块：Main Flow Loop State Contract

### 234.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果，只在 `WorkbenchFlowModel` 中新增主流程闭环状态。

新增枚举：

```js
WORKBENCH_MAIN_FLOW_LOOP_STATUSES
WORKBENCH_MAIN_FLOW_LOOP_STEPS
```

`createWorkbenchFlowModel` 新增输出：

```js
mainFlowLoopState
```

当前字段：

```js
{
  step,
  status,
  recoveryNeeded,
  currentRegion,
  nextRegion,
  nextActionKind,
  nextTargetKind,
  canRunNextAction,
  targetActionId,
  targetStatePointId,
  lastDispatchStatus,
  lastDispatchKind,
  lastDispatchHandled,
  lastDispatchReason
}
```

`status` 当前取值：

```text
ready
advanced
blocked
```

`step` 当前取值：

```text
action-edit
runtime-overview
runtime-review
edit-result-ready
edit-result-review
```

`mainFlowLoopState` 由 `phase`、`mainFlowState`、`mainFlowSelection` 和 `mainFlowDispatchResult` 派生，用于描述主流程当前步骤、下一 action、下一目标区域和是否需要失败恢复。

`Workbench.vue` 与 `WorkbenchFlowPanel` 新增消费 `mainFlowLoopState` 的诊断属性，后续主流程 UI 可以基于同一模型合同驱动运行回看/回改/刷新回看闭环。

### 234.2 保存与迁移

本阶段不新增项目保存字段，不变更 `Project` schema、localStorage 草稿结构或任何游戏数据表结构。

该变化只影响 Workbench UI 主流程模型的运行时状态；`simLog`、`stateCurves`、资源曲线、summary 和三值数值结果不变。

### 234.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 action edit、edit result ready、edit result review，以及 handled/failed dispatch 下的 loop state。
- 更新 `src/__tests__/views/Workbench.test.js`，确认 Workbench 主流程工作区和 `WorkbenchFlowPanel` 消费同一份 loop state。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，33 个测试文件、185 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 235. UI 主流程能力块：Loop-Driven Primary Action

### 235.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchMainFlowActions` 导出函数：

```js
createWorkbenchMainFlowNextAction({
  flowModel,
  source,
  enabled
})
```

该函数读取：

```js
flowModel.mainFlowLoopState
flowModel.mainFlowState
```

并根据 `mainFlowLoopState.nextActionKind` 生成当前主流程下一步 action：

```text
open-runtime-results
focus-runtime-action
return-runtime-result
```

目标 action/state point 优先来自：

```js
mainFlowLoopState.targetActionId
mainFlowLoopState.targetStatePointId
```

若 loop state 没有下一步 action，则返回禁用 action：

```js
{
  canRun: false,
  disabledReason: 'missing-main-flow-next-action'
}
```

`WorkbenchFlowPanel` 的主动作按钮现在优先调用 `createWorkbenchMainFlowNextAction`；当按钮不是当前主动作时，仍使用原明确目标工厂，以保留辅助返回/编辑路径。

### 235.2 保存与迁移

本阶段只新增 UI 主流程 action 生成入口，不新增持久字段，不需要数据迁移。

### 235.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖三种主流程下一步 action 均由 loop state 生成。
- 复跑 `src/__tests__/views/Workbench.test.js`，确认主流程页面闭环仍可执行。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、61 条测试。
- `npm run test -- --run`：通过，33 个测试文件、187 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 236. UI 主流程能力块：Loop-Driven Recovery Action

### 236.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchMainFlowActions` 导出函数：

```js
createWorkbenchMainFlowRecoveryAction({
  flowModel,
  source,
  enabled
})
```

该函数读取：

```js
flowModel.mainFlowLoopState.recoveryNeeded
flowModel.mainFlowLoopState.nextActionKind
flowModel.mainFlowLoopState.canRunNextAction
flowModel.mainFlowLoopState.targetActionId
flowModel.mainFlowLoopState.targetStatePointId
```

当 `recoveryNeeded` 为 true 时，恢复 action 复用 `createWorkbenchMainFlowNextAction` 的生成逻辑，因此恢复路径与正常主流程下一步共享同一 action 合同。

当 `recoveryNeeded` 为 false 时，返回禁用 action：

```js
{
  canRun: false,
  disabledReason: 'main-flow-recovery-not-needed'
}
```

`WorkbenchFlowPanel` 新增内部恢复来源：

```js
workbench-flow-recovery
```

当当前按钮是主流程主动作且 `mainFlowLoopState.recoveryNeeded` 为 true 时，面板改用 `createWorkbenchMainFlowRecoveryAction` 派发；非 blocked 状态继续使用 `createWorkbenchMainFlowNextAction`。

### 236.2 保存与迁移

本阶段只新增 UI 主流程恢复 action 生成入口，不新增持久字段，不需要数据迁移。

### 236.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 blocked 状态生成 recovery action，以及非 blocked 状态禁用 recovery action。
- 更新 `src/__tests__/views/Workbench.test.js`，确认失败 dispatch 后可以通过主流程主动作恢复到运行结果，并把 loop state 从 blocked 推进到 advanced。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、63 条测试。
- `npm run test -- --run`：通过，33 个测试文件、189 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 237. UI 主流程能力块：Runtime Review Action Contract

### 237.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchMainFlowActions` 导出枚举：

```js
WORKBENCH_RUNTIME_REVIEW_FLOW_ACTION_KINDS
```

当前取值映射到既有 flow action kind：

```text
SELECT_STATE_POINT -> select-runtime-state-point
SELECT_RESULT -> select-runtime-result
FOCUS_ACTION -> focus-runtime-action
RETURN_RESULT -> return-runtime-result
```

新增统一入口：

```js
createWorkbenchRuntimeReviewFlowAction({
  kind,
  source,
  detail,
  target,
  context,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason
})
```

该入口按 `kind` 分发到既有 action 工厂：

```text
select-runtime-state-point -> createWorkbenchRuntimeStatePointFlowAction
select-runtime-result -> createWorkbenchRuntimeResultFlowAction
focus-runtime-action -> createWorkbenchRuntimeActionEditFlowAction
return-runtime-result -> createWorkbenchRuntimeResultReturnFlowAction
```

不支持的 `kind` 返回禁用 action：

```js
{
  canRun: false,
  disabledReason: 'unsupported-runtime-review-flow-action'
}
```

接入组件：

```text
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
```

这些组件的曲线点选择、日志行选择、详情动作编辑和返回刷新结果入口现在通过同一 runtime review action 合同派发。

### 237.2 保存与迁移

本阶段只新增 UI 主流程 action 生成入口，不新增持久字段，不需要数据迁移。

### 237.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 review 合同生成四类 action，以及不支持 `kind` 时返回禁用 action。
- 复跑 `src/__tests__/views/Workbench.test.js`，确认现有运行结果查看、曲线/日志/详情定位、回改与返回主流程仍可执行。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、65 条测试。
- `npm run test -- --run`：通过，33 个测试文件、191 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 238. UI 主流程能力块：Runtime Review Selection Model

### 238.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchFlowModel` 枚举：

```js
WORKBENCH_RUNTIME_REVIEW_SELECTION_STATUSES
```

当前取值：

```text
empty
overview
selected
pending-result
```

`createWorkbenchFlowModel` 新增输出：

```js
runtimeReviewSelection
```

当前字段：

```js
{
  phase,
  status,
  selectedActionId,
  selectedStatePointId,
  pendingActionId,
  pendingStatePointId,
  refreshedStatePointId,
  source,
  sourceKind,
  frameLabel,
  timeMs,
  trackKey,
  trackLabel,
  hasSelection,
  hasPendingResult,
  overviewActive,
  canFocusAction,
  canReturnResult,
  actionEditTargetActionId,
  actionEditTargetStatePointId,
  resultReturnActionId,
  resultReturnStatePointId,
  lastActionKind,
  lastActionSource,
  lastActionHandled,
  lastActionStatePointId
}
```

`runtimeReviewSelection` 由以下运行时输入派生：

```text
runtimeDetail
editResult
selectedStateCurvePointId
runtimeFocusSource
runtimeOverviewActive
runtimeActionEditTarget
runtimeResultReturnTarget
mainFlowDispatchResult
```

接入变化：

```text
Workbench.vue
ResourceMonitorPanel.vue
EventLogPanel.vue
```

Workbench 主工作区和运行结果栈新增 `data-runtime-review-*` 诊断属性；曲线与日志面板从 flow model 读取选择状态时优先消费 `runtimeReviewSelection`。

### 238.2 保存与迁移

本阶段只新增 Workbench UI 主流程模型的运行时选择状态，不新增持久字段，不需要数据迁移。

### 238.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 empty、selected、pending-result 三类 review selection 状态。
- 更新 `src/__tests__/views/Workbench.test.js`，确认初始、打开运行结果、失败恢复等主流程下的 review selection 属性随模型同步变化。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，33 个测试文件、191 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 241. UI 主流程能力块：Runtime Review Operation Flow Action

### 241.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增运行结果 review operation 到 flow action 的统一入口：

```js
createWorkbenchRuntimeReviewOperationFlowAction()
createWorkbenchRuntimeReviewPrimaryOperationFlowAction()
```

`createWorkbenchRuntimeReviewOperationFlowAction()` 当前输入核心字段：

```js
{
  operationKind,
  flowModel,
  source,
  target,
  context,
  enabled
}
```

当 `flowModel.runtimeReviewOperations` 存在时，会优先消费模型里的操作目标：

```text
runtimeReviewOperations.focusAction
runtimeReviewOperations.returnResult
```

当前映射关系：

```text
focus-runtime-action -> createWorkbenchRuntimeActionEditFlowAction()
return-runtime-result -> createWorkbenchRuntimeResultReturnFlowAction()
```

`createWorkbenchRuntimeReviewPrimaryOperationFlowAction()` 读取：

```text
runtimeReviewOperations.primaryOperationKind
runtimeReviewOperations.primaryOperationEnabled
```

并生成当前主操作对应的 flow action。

`runtimeReviewOperations.focusAction` 新增运行点上下文字段：

```js
{
  timeMs,
  trackKey,
  trackLabel
}
```

`runtimeActionFocusFlowAction` 的 payload 新增：

```js
trackLabel
```

`createRuntimeActionEditFocusPlan()` 新增输入与输出上下文：

```js
trackLabel
originTrackLabel
```

当 `trackKey` 缺失但 `trackLabel` 存在时，运行结果定位的编辑焦点摘要会使用 `trackLabel` 保持可读。

`RuntimeSelectedDetailPanel` 现在通过 `createWorkbenchRuntimeReviewOperationFlowAction()` 生成“定位动作”和“回到结果点”的 flow action。

### 241.2 保存与迁移

本阶段只调整 Workbench UI 主流程运行时合同和 action 生成入口，不新增持久字段，不需要数据迁移。

### 241.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 operation state 生成 focus、return、pending primary return action。
- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，确认 `runtimeReviewOperations.focusAction` 保留运行点轨道上下文。
- 更新 `src/__tests__/features/workbenchActionEditFlowPlan.test.js`，覆盖仅有 `trackLabel` 时的编辑焦点摘要。
- `npm run test -- --run src/__tests__/features/workbenchActionEditFlowPlan.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、76 条测试。
- `npm run test -- --run`：通过，33 个测试文件、194 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 242. UI 主流程能力块：Runtime Review Operation Consumers

### 242.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

运行结果 review operation 的消费组件扩展为：

```text
RuntimeSelectedDetailPanel
ResourceMonitorPanel
EventLogPanel
```

以下操作现在统一通过 `createWorkbenchRuntimeReviewOperationFlowAction()` 生成 flow action：

```text
RuntimeSelectedDetailPanel: focus-runtime-action
RuntimeSelectedDetailPanel: return-runtime-result
ResourceMonitorPanel: focus-runtime-action
EventLogPanel: focus-runtime-action
EventLogPanel: return-runtime-result
```

以下选择动作继续通过 `createWorkbenchRuntimeReviewFlowAction()` 生成，因为它们不是 review operation，而是运行点选择：

```text
ResourceMonitorPanel: select-runtime-state-point
EventLogPanel: select-runtime-state-point
```

`createWorkbenchRuntimeReviewOperationFlowAction()` 的消费语义不变：优先读取 `flowModel.runtimeReviewOperations` 中对应 operation 的标准目标，在没有 flow model 目标时回退到调用方传入的 `target` 或 `context`。

### 242.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action 生成入口，不新增持久字段，不需要数据迁移。

### 242.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，确认日志详情 focus action 保留 `trackKey/trackLabel`，日志详情 return action 保留 `originStatePointId/status`，曲线 focus action 保留 `trackKey/trackLabel`。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、67 条测试。
- `npm run test -- --run`：通过，33 个测试文件、194 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 243. UI 主流程能力块：Runtime Review Primary Dispatch

### 243.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`Workbench.vue` 运行结果 review 区新增主操作执行入口，直接读取：

```text
workbenchFlowModel.runtimeReviewOperations.primaryOperationKind
workbenchFlowModel.runtimeReviewOperations.primaryOperationEnabled
workbenchFlowModel.runtimeReviewOperations.focusAction
workbenchFlowModel.runtimeReviewOperations.returnResult
```

新增 dispatch source：

```text
runtime-review-primary
```

该入口通过以下 helper 生成 flow action：

```js
createWorkbenchRuntimeReviewPrimaryOperationFlowAction()
```

运行结果 review stack 新增诊断属性：

```text
data-runtime-review-primary-operation-kind
data-runtime-review-primary-operation-enabled
```

新增测试锚点：

```text
workbench-runtime-review-primary-bar
workbench-runtime-review-primary-operation
```

这些字段只描述 Workbench UI 主流程运行时状态，不进入草稿保存结构。

### 243.2 保存与迁移

本阶段只新增 Workbench runtime review 主操作 dispatch 入口，不新增持久字段，不需要数据迁移。

### 243.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，覆盖选中运行结果后从 review 主操作执行 `focus-runtime-action`。
- 更新 `src/__tests__/views/Workbench.test.js`，覆盖 pending 刷新结果后从 review 主操作执行 `return-runtime-result`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、57 条测试。
- `npm run test -- --run`：通过，33 个测试文件、196 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 244. UI 主流程能力块：Main Flow Uses Review Primary Operation

### 244.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowNextAction()` 的主流程 action 生成路径调整：

```text
focus-runtime-action
return-runtime-result
```

当 `flowModel.runtimeReviewOperations.primaryOperationKind` 与下一步 action kind 一致时，改为复用：

```js
createWorkbenchRuntimeReviewPrimaryOperationFlowAction()
```

fallback 规则保持不变：如果没有匹配的 `runtimeReviewOperations.primaryOperationKind`，继续使用：

```js
createWorkbenchRuntimeActionEditFlowAction()
createWorkbenchRuntimeResultReturnFlowAction()
```

因此顶部 `WorkbenchFlowPanel` 主流程按钮和 Workbench runtime review 区主操作现在共享同一套 review operation 目标解析，但 source 仍保留调用入口自身，例如：

```text
workbench-flow-panel
runtime-review-primary
```

### 244.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action 生成路径，不新增持久字段，不需要数据迁移。

### 244.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖主流程 focus / return 在存在 `runtimeReviewOperations` 时复用 review primary operation。
- 更新 `src/__tests__/views/Workbench.test.js`，确认顶部主流程 focus / return dispatch 保留 review primary 的轨道上下文和返回结果上下文。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、70 条测试。
- `npm run test -- --run`：通过，33 个测试文件、197 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 245. UI 主流程能力块：Runtime Review Primary Command Model

### 245.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`runtimeReviewOperations` 新增运行时 UI 合同字段：

```js
primaryOperation
```

当前结构：

```js
{
  kind,
  enabled,
  disabledReason,
  label,
  actionId,
  statePointId,
  sourceKind,
  target
}
```

字段来源：

```text
kind -> runtimeReviewOperations.primaryOperationKind
target -> focusAction 或 returnResult
enabled/actionId/statePointId/sourceKind -> target
label -> kind 映射
```

当前 label 映射：

```text
focus-runtime-action -> 定位动作
return-runtime-result -> 回到结果点
其他/空 -> 主操作
```

`Workbench.vue` 运行结果 review 区现在直接消费：

```text
workbenchFlowModel.runtimeReviewOperations.primaryOperation
```

页面层不再单独计算 primary operation target / label。

### 245.2 保存与迁移

本阶段只新增 Workbench flow model 的运行时 UI 合同字段，不新增持久字段，不需要数据迁移。

### 245.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 empty、selected、pending-result、edit-result-review 下的 `primaryOperation` 合同。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、62 条测试。
- `npm run test -- --run`：通过，33 个测试文件、197 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 239. UI 主流程能力块：Runtime Review Selection Consumers

### 239.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

本阶段继续消费既有运行时模型：

```js
flowModel.runtimeReviewSelection
```

新增消费组件：

```text
RuntimeSelectedDetailPanel
```

补齐同源消费组件：

```text
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
```

三处面板根节点现在都可以从同一 `runtimeReviewSelection` 暴露以下运行时状态：

```text
data-runtime-review-selection-status
data-runtime-review-selected-action-id
data-runtime-review-selected-state-point-id
data-runtime-review-source
data-runtime-review-source-kind
```

详情面板额外暴露：

```text
data-runtime-review-detail-synced
```

用于表示当前详情 `detail.statePointId` 是否与 `runtimeReviewSelection.selectedStatePointId` 同步。

### 239.2 保存与迁移

本阶段只调整 Workbench UI 主流程的运行时消费关系，不新增持久字段，不需要数据迁移。

### 239.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，覆盖日志行选择和资源曲线点选择两条路径下，资源面板、日志面板、详情面板消费同一个 `runtimeReviewSelection`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、55 条测试。
- `npm run test -- --run`：通过，33 个测试文件、191 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 240. UI 主流程能力块：Runtime Review Operation State

### 240.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchFlowModel` 枚举：

```js
WORKBENCH_RUNTIME_REVIEW_OPERATION_KINDS
```

当前取值：

```text
FOCUS_ACTION -> focus-runtime-action
RETURN_RESULT -> return-runtime-result
```

`createWorkbenchFlowModel` 新增输出：

```js
runtimeReviewOperations
```

当前字段：

```js
{
  primaryOperationKind,
  primaryOperationEnabled,
  canRunAnyOperation,
  selectionStatus,
  selectedStatePointId,
  pendingStatePointId,
  focusAction,
  returnResult
}
```

`focusAction`：

```js
{
  kind,
  enabled,
  disabledReason,
  actionId,
  statePointId,
  fieldKey,
  frameLabel,
  sourceKind
}
```

`returnResult`：

```js
{
  kind,
  enabled,
  disabledReason,
  actionId,
  statePointId,
  originStatePointId,
  status,
  sourceKind
}
```

`runtimeReviewOperations` 由 `runtimeReviewSelection`、`runtimeActionEditTarget` 和 `mainFlowState.resultReturnTarget` 派生。使用 `mainFlowState.resultReturnTarget` 是为了让直接编辑产生的 `editResult` 和运行点回改产生的 return context 共用同一返回结果操作合同。

`RuntimeSelectedDetailPanel` 现在消费 `flowModel.runtimeReviewOperations` 控制详情面板的定位动作/返回结果操作状态。

### 240.2 保存与迁移

本阶段只新增 Workbench UI 主流程模型的运行时操作状态，不新增持久字段，不需要数据迁移。

### 240.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 empty、selected、pending-result、edit-result-review 下的 operation 状态。
- 更新 `src/__tests__/views/Workbench.test.js`，确认详情面板在 pending 刷新结果、日志选中、曲线选中路径下消费同一 operation 状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，33 个测试文件、191 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 246. UI 主流程能力块：Workbench Flow Panel Primary Operation Consumer

### 246.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`WorkbenchFlowPanel` 顶部主流程按钮新增对以下运行时 UI 合同的消费：

```js
flowModel.runtimeReviewOperations.primaryOperation
```

适用按钮：

```text
workbench-flow-edit-runtime-action
workbench-flow-return-edit-result
```

当按钮对应的 action kind 是当前 `mainFlowState.primaryAction.kind`，且 `primaryOperation.kind` 与按钮 action kind 一致时，按钮的 actionId、statePointId 和 enabled 状态来自 `primaryOperation`。

没有匹配的 `primaryOperation` 时，保持旧 fallback：

```text
mainFlowState.runtimeActionEditTarget
mainFlowState.resultReturnTarget
mainFlowState.canFocusRuntimeAction
mainFlowState.canReturnRuntimeResult
```

新增测试文件：

```text
src/__tests__/features/WorkbenchFlowPanel.test.js
```

### 246.2 保存与迁移

本阶段只调整 Workbench 顶部主流程按钮的运行时 UI 消费关系，不新增持久字段，不需要数据迁移。

### 246.3 验证

- 新增 `src/__tests__/features/WorkbenchFlowPanel.test.js`，覆盖 fallback target 与 primaryOperation target 不一致时，按钮展示和 dispatch 均消费 `primaryOperation`。
- `npm run test -- --run src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、72 条测试。
- `npm run test -- --run`：通过，34 个测试文件、199 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 247. UI 主流程能力块：Runtime Detail Primary Operation Consumer

### 247.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`RuntimeSelectedDetailPanel` 的详情按钮新增对以下运行时 UI 合同的消费：

```js
flowModel.runtimeReviewOperations.primaryOperation
flowModel.runtimeReviewOperations.focusAction
flowModel.runtimeReviewOperations.returnResult
```

适用按钮：

```text
workbench-runtime-selected-detail-action-focus
workbench-runtime-selected-detail-return-result
```

解析顺序：

```text
primaryOperation.target
focusAction / returnResult
旧 fallback target
```

其中 `primaryOperation.target` 只在 `primaryOperation.kind` 与按钮操作类型一致，且 target 有内容时接管。空 operation 对象不会遮住旧 fallback。

同时修正 `runtimeDetailOriginStatePointId` 的空值判断：没有当前详情时，不再因为两个空 origin 值相等而读取空 detail。

新增测试文件：

```text
src/__tests__/features/RuntimeSelectedDetailPanel.test.js
```

### 247.2 保存与迁移

本阶段只调整 Workbench 详情面板的运行时 UI 消费关系，不新增持久字段，不需要数据迁移。

### 247.3 验证

- 新增 `src/__tests__/features/RuntimeSelectedDetailPanel.test.js`，覆盖 fallback target 与 primaryOperation target 不一致时，详情面板 focus / return 按钮展示和 dispatch 均消费 `primaryOperation.target`。
- `npm run test -- --run src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、74 条测试。
- `npm run test -- --run`：通过，35 个测试文件、201 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 248. UI 主流程能力块：Runtime Review Operation Consumer

### 248.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享 UI 消费入口：

```js
createWorkbenchRuntimeReviewOperationConsumer({
  operationKind,
  flowModel,
  source,
  target,
  context,
  enabled,
})
```

输出结构：

```js
{
  operationKind,
  source,
  target,
  context,
  enabled,
  disabledReason,
  action
}
```

解析顺序：

```text
runtimeReviewOperations.primaryOperation.target
runtimeReviewOperations.focusAction / returnResult
调用方 fallback target / context
disabled operation shape
```

接入面板：

```text
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
```

`createWorkbenchRuntimeReviewOperationFlowAction()` 继续保留，并改为内部复用 `createWorkbenchRuntimeReviewOperationConsumer().action`。

### 248.2 保存与迁移

本阶段只调整 Workbench UI 主流程的 operation 消费层，不新增持久字段，不需要数据迁移。

### 248.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 consumer 优先使用 `primaryOperation.target`，以及空 operation 不遮住 fallback target。
- `npm run test -- --run src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、76 条测试。
- `npm run test -- --run`：通过，35 个测试文件、203 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 249. UI 主流程能力块：Workbench Review Primary Consumer

### 249.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

Workbench 页面层新增运行时主操作 consumer：

```js
runtimeReviewPrimaryOperationConsumer
runtimeReviewPrimaryOperationTarget
runtimeReviewPrimaryOperationKind
```

来源：

```js
createWorkbenchRuntimeReviewOperationConsumer({
  flowModel: workbenchFlowModel.value,
  source: 'runtime-review-primary',
})
```

影响范围：

```text
workbench-runtime-review-primary-bar
workbench-runtime-review-primary-operation
dispatchRuntimeReviewPrimaryOperation()
```

review 主操作按钮的 actionId、statePointId、operationKind、disabled 状态和点击分发 action 现在来自同一份 `runtimeReviewPrimaryOperationConsumer`。

`createWorkbenchRuntimeReviewPrimaryOperationFlowAction()` 仍保留给 helper 和兼容路径使用，但 Workbench 页面主操作分发不再直接调用它。

### 249.2 保存与迁移

本阶段只调整 Workbench 页面层的 UI 主流程消费关系，不新增持久字段，不需要数据迁移。

### 249.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，补充 review primary bar 的 actionId、operationKind、statePointId 断言。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、72 条测试。
- `npm run test -- --run`：通过，35 个测试文件、203 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 250. UI 主流程能力块：Workbench Review Primary View Model

### 250.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

Workbench 页面层新增主操作 view model：

```js
runtimeReviewPrimaryOperationView
```

输出字段：

```js
{
  visible,
  operationKind,
  enabled,
  isFocusAction,
  actionId,
  statePointId,
  label,
  target,
  action
}
```

来源：

```js
createRuntimeReviewPrimaryOperationView({
  consumer: runtimeReviewPrimaryOperationConsumer.value,
  operations: workbenchFlowModel.value.runtimeReviewOperations,
})
```

影响范围：

```text
workbench-runtime-review-stack
workbench-runtime-review-primary-bar
workbench-runtime-review-primary-operation
dispatchRuntimeReviewPrimaryOperation()
```

模板主操作区域不再直接读取 `runtimeReviewOperations.primaryOperation*`，主操作显示与点击分发统一从 `runtimeReviewPrimaryOperationView` 读取。

### 250.2 保存与迁移

本阶段只调整 Workbench 页面层的 UI view model，不新增持久字段，不需要数据迁移。

### 250.3 验证

- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、57 条测试。
- `npm run test -- --run`：通过，35 个测试文件、203 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 251. UI 主流程能力块：Shared Review Primary View Model

### 251.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchRuntimeReviewPrimaryOperationView({
  flowModel,
  source,
  consumer,
  operations,
})
```

输出字段：

```js
{
  visible,
  operationKind,
  enabled,
  isFocusAction,
  actionId,
  statePointId,
  label,
  target,
  action
}
```

默认来源：

```js
createWorkbenchRuntimeReviewOperationConsumer({
  flowModel,
  source,
})
```

Workbench 页面层的 `runtimeReviewPrimaryOperationView` 现在直接调用共享函数：

```js
createWorkbenchRuntimeReviewPrimaryOperationView({
  flowModel: workbenchFlowModel.value,
  source: 'runtime-review-primary',
})
```

### 251.2 保存与迁移

本阶段只把 Workbench 页面层的 review 主操作 view model 下沉到共享模块，不新增持久字段，不需要数据迁移。

### 251.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖共享 view model 的 visible、operationKind、enabled、isFocusAction、actionId、statePointId、label、target 和 action。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、73 条测试。
- `npm run test -- --run`：通过，35 个测试文件、204 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示、chunk size 提示，以及本机 PowerShell `Import-Clixml` 通道噪声。

## 252. UI 主流程能力块：Main Flow Status View Model

### 252.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchMainFlowStatusView({
  flowModel,
  mainFlowDispatchResult,
  mainFlowLoopState,
})
```

输出结构：

```js
{
  dispatch: {
    sequence,
    status,
    handled,
    handledState,
    hasResult,
    hasResultState,
    kind,
    source,
    handlerKey,
    reason,
    actionId,
    statePointId,
  },
  loop: {
    step,
    status,
    recoveryNeeded,
    recoveryNeededState,
    nextActionKind,
    nextTargetKind,
    currentRegion,
    nextRegion,
  },
}
```

Workbench 页面层新增：

```js
mainFlowStatusView
```

来源：

```js
createWorkbenchMainFlowStatusView({
  flowModel: workbenchFlowModel.value,
})
```

`workbench-main-flow-workspace` 根节点的 dispatch/loop data 属性现在从 `mainFlowStatusView` 读取，不再直接拼 `mainFlowDispatchResult.*` 和 `mainFlowLoopState.*`。

### 252.2 保存与迁移

本阶段只调整 Workbench 页面层的主流程状态 view model，不新增持久字段，不需要数据迁移。

### 252.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 handled 与 failed 两种 dispatch/loop 状态下的 `createWorkbenchMainFlowStatusView()` 输出。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、63 条测试。
- `npm run test -- --run`：通过，35 个测试文件、205 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 253. UI 主流程能力块：Flow Panel Status View Consumer

### 253.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`WorkbenchFlowPanel` 新增共享状态 view 消费：

```js
mainFlowStatusView
```

来源：

```js
createWorkbenchMainFlowStatusView({
  flowModel: workbenchFlow.value,
})
```

影响范围：

```text
workbench-flow-panel
data-main-flow-dispatch-*
data-main-flow-loop-*
```

顶部主流程面板的 dispatch/loop data 属性现在从 `mainFlowStatusView` 读取，和 Workbench 主工作区根节点共用同一套状态 view model。

### 253.2 保存与迁移

本阶段只调整 `WorkbenchFlowPanel` 的主流程状态消费关系，不新增持久字段，不需要数据迁移。

### 253.3 验证

- 更新 `src/__tests__/features/WorkbenchFlowPanel.test.js`，覆盖 focus / return 两条 primary operation 路径下的 dispatch/loop data 属性。
- `npm run test -- --run src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、65 条测试。
- `npm run test -- --run`：通过，35 个测试文件、205 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 254. UI 主流程能力块：Main Flow Loop Action Helper

### 254.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchMainFlowLoopAction({
  flowModel,
  source,
  recoverySource,
  enabled,
})
```

行为：

```text
mainFlowLoopState.recoveryNeeded === true -> createWorkbenchMainFlowRecoveryAction({ source: recoverySource || source })
否则 -> createWorkbenchMainFlowNextAction({ source })
```

`WorkbenchFlowPanel` 的 primary action dispatch 现在调用 `createWorkbenchMainFlowLoopAction()`，不再本地判断 recovery 分支。

### 254.2 保存与迁移

本阶段只调整 Workbench 顶部主流程面板的 action 创建 helper，不新增持久字段，不需要数据迁移。

### 254.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 normal source 与 recovery source 两条 loop action 路径。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、76 条测试。
- `npm run test -- --run`：通过，35 个测试文件、206 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 255. UI 主流程能力块：Main Flow Button View Helper

### 255.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchMainFlowButtonView({
  flowModel,
  kind,
  fallbackTarget,
  fallbackEnabled,
  source,
})
```

输出结构：

```js
{
  kind,
  isPrimary,
  enabled,
  actionId,
  statePointId,
  target,
  action,
}
```

行为：

```text
当 kind 是当前 mainFlowState.primaryAction.kind，且 runtimeReviewOperations.primaryOperationKind 与 kind 一致：
  通过 createWorkbenchRuntimeReviewOperationConsumer() 解析 review primary operation target / enabled / action。
否则：
  使用 fallbackTarget 与 fallbackEnabled 生成按钮视图。
```

`WorkbenchFlowPanel` 的查看运行结果、编辑结果动作、回到刷新结果按钮现在消费 `createWorkbenchMainFlowButtonView()`，不再本地解析 primary operation target / enabled。

### 255.2 保存与迁移

本阶段只调整 Workbench 顶部主流程面板的按钮视图 helper，不新增持久字段，不需要数据迁移。

### 255.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 fallback target 与 wrapped review primary operation target 两类 button view。
- 更新 `src/__tests__/features/WorkbenchFlowPanel.test.js`，使用 wrapped target 验证按钮展示和 dispatch 仍能定位到真实 review operation 目标。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、77 条测试。
- `npm run test -- --run`：通过，35 个测试文件、207 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 256. UI 主流程能力块：Runtime Review Primary Command

### 256.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchRuntimeReviewPrimaryOperationCommand({
  flowModel,
  source,
  view,
  consumer,
  operations,
})
```

输出结构：

```js
{
  source,
  visible,
  operationKind,
  enabled,
  actionId,
  statePointId,
  label,
  target,
  view,
  action,
}
```

行为：

```text
通过 createWorkbenchRuntimeReviewPrimaryOperationView() 生成 view。
command.view 用于页面展示。
command.action 直接复用 view.action，作为页面层 dispatch 的唯一 action 来源。
```

Workbench 页面层的运行结果主操作按钮现在消费 `runtimeReviewPrimaryOperationCommand.view` 展示，并通过 `runtimeReviewPrimaryOperationCommand.action` 分发。

### 256.2 保存与迁移

本阶段只调整 Workbench 运行结果主操作的页面消费结构，不新增持久字段，不需要数据迁移。

### 256.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command 的 view/action 同源关系。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、76 条测试。
- `npm run test -- --run`：通过，35 个测试文件、208 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 257. UI 主流程能力块：Runtime Review Operation Command Consumers

### 257.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchRuntimeReviewOperationCommand({
  operationKind,
  flowModel,
  source,
  target,
  context,
  enabled,
  consumer,
})
```

输出结构：

```js
{
  operationKind,
  source,
  enabled,
  disabledReason,
  actionId,
  statePointId,
  target,
  context,
  action,
  view,
}
```

行为：

```text
通过 createWorkbenchRuntimeReviewOperationConsumer() 解析 operation target/context/enabled/action。
command.target / command.context 保留面板按钮读取的目标数据。
command.action 作为面板 dispatch 的统一 action 来源。
command.view 与 command.action 同源，供后续面板 view model 继续复用。
```

以下面板改为消费 `createWorkbenchRuntimeReviewOperationCommand()`：

```text
RuntimeSelectedDetailPanel：定位动作 / 回到结果点
EventLogPanel：定位动作 / 回到结果点
ResourceMonitorPanel：曲线点定位动作
```

### 257.2 保存与迁移

本阶段只调整运行结果区三个面板的 operation command 消费关系，不新增持久字段，不需要数据迁移。

### 257.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 operation command 的 context/action/view 同源关系。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、79 条测试。
- `npm run test -- --run`：通过，35 个测试文件、209 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 258. UI 主流程能力块：Runtime Review Panel Command View

### 258.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchRuntimeReviewPanelCommandView({
  flowModel,
  source,
  focusTarget,
  returnContext,
  focusCommand,
  returnCommand,
  focusEnabled,
  returnEnabled,
})
```

输出结构：

```js
{
  source,
  focus,
  returnResult,
  focusTarget,
  returnContext,
  canFocus,
  canReturn,
  actions: {
    focus,
    returnResult,
  },
}
```

行为：

```text
focusCommand 未传入时，通过 createWorkbenchRuntimeReviewOperationCommand(FOCUS_ACTION) 生成。
returnCommand 未传入时，通过 createWorkbenchRuntimeReviewOperationCommand(RETURN_RESULT) 生成。
focusTarget / returnContext / actions 均来自同一组 command，供运行结果面板统一消费。
```

以下面板改为消费 `createWorkbenchRuntimeReviewPanelCommandView()`：

```text
RuntimeSelectedDetailPanel：读取 view.focus / view.returnResult
ResourceMonitorPanel：读取 view.focus
EventLogPanel：读取 view.focus / view.returnResult；保留 focus seed command 以维持 return actionId 解析顺序
```

### 258.2 保存与迁移

本阶段只调整运行结果区面板 command view model，不新增持久字段，不需要数据迁移。

### 258.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 panel command view 同时输出 focus / returnResult 两类 command 与 actions。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、80 条测试。
- `npm run test -- --run`：通过，35 个测试文件、210 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 259. UI 主流程能力块：Runtime Review Flow View

### 259.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchRuntimeReviewFlowView({
  flowModel,
  mainFlowSelection,
  mainFlowState,
  runtimeReviewSelection,
  runtimeReviewOperations,
})
```

输出结构：

```js
{
  region: {
    currentRegion,
    nextRegion,
    nextTargetKind,
    inspectorMode,
    selectedActionId,
    selectedRuntimeStatePointId,
    pendingRuntimeStatePointId,
    refreshedRuntimeStatePointId,
  },
  selection: {
    status,
    selectedActionId,
    selectedStatePointId,
    pendingActionId,
    pendingStatePointId,
    refreshedStatePointId,
    source,
    sourceKind,
    lastActionKind,
    lastActionSource,
    hasSelection,
    hasSelectionState,
    hasPendingResult,
    hasPendingResultState,
    overviewActive,
    overviewActiveState,
  },
  operations: {
    primaryOperationKind,
    primaryOperationEnabled,
    primaryOperationEnabledState,
    canRunAnyOperation,
    canRunAnyOperationState,
    primaryActionId,
    primaryStatePointId,
    primaryLabel,
    focusActionEnabled,
    focusActionEnabledState,
    returnResultEnabled,
    returnResultEnabledState,
  },
}
```

`Workbench` 主工作区、primary flow、runtime review stack、side inspector 的运行结果选择和区域 data 属性现在从 `runtimeReviewFlowView` 读取，不再直接散读 `mainFlowSelection` / `runtimeReviewSelection`。

### 259.2 保存与迁移

本阶段只调整 Workbench 页面层的运行结果主流程 view model，不新增持久字段，不需要数据迁移。

### 259.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 selected runtime result 与 pending refreshed result 两种 `createWorkbenchRuntimeReviewFlowView()` 输出。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、64 条测试。
- `npm run test -- --run`：通过，35 个测试文件、211 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 260. UI 主流程能力块：Runtime Review Primary Uses Main Flow Button View

### 260.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowButtonView()` 的 primary 判断扩展为：

```text
mainFlowState.primaryAction.kind 存在时：按 primaryAction.kind === kind 判断。
mainFlowState.primaryAction.kind 不存在时：允许 runtimeReviewOperations.primaryOperationKind === kind 的运行结果 primary 场景被识别为 primary。
```

`createWorkbenchRuntimeReviewPrimaryOperationView()` 现在通过 `createWorkbenchMainFlowButtonView()` 解析：

```text
target
enabled
actionId
statePointId
action
```

新增输出字段：

```js
buttonView
```

`createWorkbenchRuntimeReviewPrimaryOperationCommand()` 的 `view.action` 与 `view.buttonView.action` 保持同源。

### 260.2 保存与迁移

本阶段只调整运行结果区 primary operation 与主流程按钮 view 的共享解析关系，不新增持久字段，不需要数据迁移。

### 260.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，确认 runtime review primary view/command 暴露并复用 `buttonView`，且 action 与 button view action 同源。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、80 条测试。
- `npm run test -- --run`：通过，35 个测试文件、211 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 261. UI 主流程能力块：Action Edit Result Return Command View

### 261.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`PropertiesPanel` 的刷新结果回看入口改为消费：

```js
createWorkbenchRuntimeReviewPanelCommandView({
  flowModel,
  source: 'properties-panel',
  returnContext,
})
```

其中 `returnResult` command 继续输出：

```js
{
  context,
  enabled,
  action,
}
```

用于按钮目标、可用状态和 dispatch。侧边栏原有显示 context 继续保留，只把实际 return action 创建收束到共享 runtime review command/view。

### 261.2 保存与迁移

本阶段只调整动作编辑侧边面板的 return command 消费关系，不新增持久字段，不需要数据迁移。

### 261.3 验证

- Workbench 页面测试确认从动作编辑侧边面板返回刷新后结果仍可分发并定位到 refreshed runtime state point。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、78 条测试。
- `npm run test -- --run`：通过，35 个测试文件、211 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 262. UI 主流程能力块：Main Flow Command Surface

### 262.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增共享函数：

```js
createWorkbenchMainFlowCommandSurface({
  flowModel,
  source,
  recoverySource,
  runtimeReviewPrimarySource,
})
```

输出结构：

```js
{
  source,
  recoverySource,
  openRuntimeResults,
  runtimeActionEdit,
  runtimeResultReturn,
  runtimeReviewPrimary,
  buttons: {
    openRuntimeResults,
    runtimeActionEdit,
    runtimeResultReturn,
  },
  actions: {
    openRuntimeResults,
    runtimeActionEdit,
    runtimeResultReturn,
    runtimeReviewPrimary,
  },
}
```

其中 `openRuntimeResults`、`runtimeActionEdit`、`runtimeResultReturn` 是 main flow button command：

```js
{
  ...buttonView,
  view,
  action,
}
```

primary 场景下 `action` 来自 `createWorkbenchMainFlowLoopAction()`；非 primary 场景下 `action` 来自对应 fallback action。`runtimeReviewPrimary` 继续复用 `createWorkbenchRuntimeReviewPrimaryOperationCommand()`，但由同一 command surface 暴露给 Workbench 页面层消费。

`WorkbenchFlowPanel` 与 `Workbench` 页面层现在改为消费 `createWorkbenchMainFlowCommandSurface()`，减少顶部主流程按钮和运行结果区 primary 操作之间的分散 action 创建。

### 262.2 保存与迁移

本阶段只调整主流程 command/view 消费关系，不新增持久字段，不需要数据迁移。

### 262.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 同时输出顶部按钮 action 与 runtime review primary action，并确认两类入口保持各自 source。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、81 条测试。
- `npm run test -- --run`：通过，35 个测试文件、212 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 263. UI 主流程能力块：FlowPanel Shares Page Command Surface

### 263.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`WorkbenchFlowPanel` 新增可选 prop：

```js
mainFlowCommandSurface: Object | null
```

消费规则：

```text
props.mainFlowCommandSurface 存在时：直接作为顶部主流程按钮的 command surface。
props.mainFlowCommandSurface 不存在时：继续通过 createWorkbenchMainFlowCommandSurface({ flowModel, source, recoverySource }) fallback 创建。
```

`Workbench` 页面层现在将页面级 `mainFlowCommandSurface` 传给 `WorkbenchFlowPanel`：

```vue
<WorkbenchFlowPanel
  :flow-model="workbenchFlowModel"
  :main-flow-command-surface="mainFlowCommandSurface"
/>
```

这样顶部主流程按钮与页面运行结果 primary 操作共享同一份 command surface 来源。

### 263.2 保存与迁移

本阶段只调整组件间 command surface 传递关系，不新增持久字段，不需要数据迁移。

### 263.3 验证

- 更新 `src/__tests__/features/WorkbenchFlowPanel.test.js`，覆盖注入的 command surface，确认按钮 view 和 dispatch action 均来自外部 surface。
- `npm run test -- --run src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，35 个测试文件、213 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 264. UI 主流程能力块：Runtime Panels Consume Main Flow Command Surface

### 264.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增两个绑定当前 `flowModel` 的工厂函数：

```js
{
  createRuntimeReviewOperationCommand(options),
  createRuntimeReviewPanelCommandView(options),
}
```

默认行为：

```text
options.flowModel 存在时：使用 options.flowModel。
options.flowModel 不存在时：使用 command surface 创建时绑定的 flowModel。
```

以下面板新增可选 `mainFlowCommandSurface` prop，并优先通过页面级 surface 生成运行结果操作命令：

```text
ResourceMonitorPanel
EventLogPanel
RuntimeSelectedDetailPanel
PropertiesPanel
```

`Workbench` 页面层现在将同一份 `mainFlowCommandSurface` 传给顶部 FlowPanel、资源曲线、日志、运行详情和动作属性面板。

### 264.2 保存与迁移

本阶段只调整主流程 command surface 与运行面板之间的消费关系，不新增持久字段，不需要数据迁移。

### 264.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 的 panel command view 工厂，并确认 focus/return action 继续按 runtime review operation 优先级解析。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、81 条测试。
- `npm run test -- --run`：通过，35 个测试文件、213 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 265. UI 主流程能力块：Runtime Selection Actions Consume Command Surface

### 265.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增 runtime selection action 工厂：

```js
{
  createRuntimeReviewFlowAction(options),
  createRuntimeStatePointFlowAction(options),
  createRuntimeResultFlowAction(options),
}
```

消费关系调整：

```text
WorkbenchFlowPanel：上一条/下一条运行结果导航使用 createRuntimeStatePointFlowAction。
ResourceMonitorPanel：曲线点选择使用 createRuntimeReviewFlowAction。
EventLogPanel：日志行选择使用 createRuntimeReviewFlowAction。
Workbench：state curve runtime 点选择使用 createRuntimeStatePointFlowAction。
```

这些入口仍生成原有 `select-runtime-state-point` / `select-runtime-result` 类 action，只是 action 创建入口收束到页面级 command surface。

### 265.2 保存与迁移

本阶段只调整运行结果选择 action 的创建入口，不新增持久字段，不需要数据迁移。

### 265.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 的 runtime review selection action 与 state point selection action 工厂。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、82 条测试。
- `npm run test -- --run`：通过，35 个测试文件、213 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 266. UI 主流程能力块：Analysis Timeline Selection Uses Command Surface

### 266.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

以下组件新增可选 `mainFlowCommandSurface` prop：

```text
AnalysisPanel
TimelineGridPreview
```

消费关系调整：

```text
AnalysisPanel：动作结果定位、最近编辑结果定位、状态曲线 runtime 点选择优先通过页面级 command surface 创建 action。
TimelineGridPreview：时间轴 runtime state marker 选择优先通过页面级 command surface 创建 action。
Workbench：向 AnalysisPanel 与 TimelineGridPreview 传入同一份 mainFlowCommandSurface。
```

这些入口仍生成原有 `select-runtime-state-point` / `select-runtime-result` action；本阶段只调整 action 创建入口。

### 266.2 保存与迁移

本阶段只调整分析面板和时间轴的 runtime selection action 创建入口，不新增持久字段，不需要数据迁移。

### 266.3 验证

- 更新 `src/__tests__/features/TimelineGridPreview.test.js`，确认注入的 command surface 会接管 runtime state marker 的 action 创建。
- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 的 runtime result selection action 工厂。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/TimelineGridPreview.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、82 条测试。
- `npm run test -- --run`：通过，35 个测试文件、214 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 267. UI 主流程能力块：Edit Source Actions Consume Command Surface

### 267.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增：

```js
createFocusEditSourceFlowAction({
  source,
  actionId,
  fieldKey,
  payload,
  enabled,
  disabledReason,
})
```

该工厂生成既有 `focus-edit-source` action。

`AnalysisPanel` 的编辑来源定位入口改为优先通过页面级 `mainFlowCommandSurface` 创建该 action；未传入 surface 时回退到本地 `createWorkbenchFlowAction()`。

### 267.2 保存与迁移

本阶段只调整编辑来源定位 action 的创建入口，不新增持久字段，不需要数据迁移。

### 267.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 的 edit source action 工厂。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、79 条测试。
- `npm run test -- --run`：通过，35 个测试文件、214 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 268. UI 主流程能力块：Contribution Actions Consume Command Surface

### 268.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增：

```js
createContributionPointFlowAction({
  source,
  actionId,
  statePointId,
  payload,
  enabled,
  disabledReason,
})
```

该工厂生成既有 `select-contribution-point` action。

`AnalysisPanel` 的动作贡献拆分行选择入口改为优先通过页面级 `mainFlowCommandSurface` 创建该 action；未传入 surface 时回退到本地 `createWorkbenchFlowAction()`。

### 268.2 保存与迁移

本阶段只调整贡献拆分定位 action 的创建入口，不新增持久字段，不需要数据迁移。

### 268.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 command surface 的 contribution point action 工厂。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、79 条测试。
- `npm run test -- --run`：通过，35 个测试文件、214 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 269. UI 主流程能力块：Contribution Flow Plan Payload

### 269.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`select-contribution-point` 进入 `workbenchFlowController` 后的 handler payload 从裸 `statePointId` 字符串调整为结构化对象：

```js
{
  actionId,
  statePointId,
  source,
  runtimeFocusSource,
  preserveStateCurveFilters,
}
```

`createWorkbenchFlowPlanHandlers()` 的贡献拆分 handler 继续生成既有 runtime point focus plan，其中实际 runtime 日志/曲线聚焦来源保持为 `action-contribution`。

### 269.2 保存与迁移

本阶段只调整 Workbench 主流程 controller 内部 payload 合同，不新增持久字段，不需要数据迁移。

### 269.3 验证

- 更新 `src/__tests__/features/workbenchFlowController.test.js`，覆盖贡献拆分 action 的结构化 payload 分发与 runtime point focus plan 生成。
- `npm run test -- --run src/__tests__/features/workbenchFlowController.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、60 条测试。
- `npm run test -- --run`：通过，35 个测试文件、214 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 270. UI 主流程能力块：Runtime Point Selection State In Flow Runtime

### 270.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调：

```js
applyRuntimePointSelectionState(selectionState)
```

并新增运行时方法：

```js
applyRuntimePointSelection({ statePointId })
```

`workbenchFlowRuntime` 现在负责调用 `createWorkbenchFlowRuntimePointSelectionState()` 创建 runtime 点选择状态；Workbench 页面层只接收并应用该状态。

### 270.2 保存与迁移

本阶段只调整 Workbench 主流程 runtime 的内部状态应用入口，不新增持久字段，不需要数据迁移。

### 270.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 runtime flow plan 选择点时输出共享选择状态，以及直接 `applyRuntimePointSelection()` 路径。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、62 条测试。
- `npm run test -- --run`：通过，35 个测试文件、215 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 271. UI 主流程能力块：Calculator Scope State In Flow Runtime

### 271.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调：

```js
getFirstRuntimeStatePointId()
applyCalculatorScopeState(scopeState)
```

并新增运行时方法：

```js
applyCalculatorScope({
  scope,
  selectFirstRuntimePoint,
})
```

`workbenchFlowRuntime` 现在负责调用 `createWorkbenchFlowRuntimeScopeState()` 创建 calculator scope / runtime overview 状态；Workbench 页面层只接收并应用该状态。

### 271.2 保存与迁移

本阶段只调整 Workbench 主流程 runtime 的内部状态应用入口，不新增持久字段，不需要数据迁移。

### 271.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖直接 calculator scope 切换输出共享 scope state，以及 runtime overview plan 的 pulsed scope state 入口。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、63 条测试。
- `npm run test -- --run`：通过，35 个测试文件、216 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 272. UI 主流程能力块：Runtime View State In Flow Runtime

### 272.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调：

```js
applyRuntimeViewState(viewState)
```

runtime flow plan 现在会被整理为内部 `RuntimeViewState`：

```js
{
  clearRuntimeSelection,
  stateCurveFocusMode,
  stateCurveLayerFilters,
  stateCurveTrackFilters,
  runtimeLogFocus,
}
```

Workbench 页面层从四个低层回调收束为一个 `applyRuntimeViewState()`；旧回调仍留在 `workbenchFlowRuntime` 内作为 fallback。

### 272.2 保存与迁移

本阶段只调整 Workbench 主流程 runtime 的内部 view state 应用入口，不新增持久字段，不需要数据迁移。

### 272.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 runtime result return 和 runtime overview plan 输出统一 view state。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、63 条测试。
- `npm run test -- --run`：通过，35 个测试文件、216 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 273. UI 主流程能力块：Action Edit State In Flow Runtime

### 273.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调：

```js
applyActionSelectionState(selectionState)
applyActionEditState(editState)
```

runtime flow plan 中的 action selection 会整理为内部 `ActionSelectionState`：

```js
{
  requestedActionId,
  actionId,
  shouldSelectAction,
  syncRuntimeResult,
}
```

action edit flow plan 会整理为内部 `ActionEditState`：

```js
{
  actionId,
  actionSelection,
  actionEditFocus,
}
```

Workbench 页面层从 `selectAction` / `setActionEditFocus` 两个低层回调收束为 `applyActionSelectionState()` / `applyActionEditState()`。

### 273.2 保存与迁移

本阶段只调整 Workbench 主流程 runtime 的内部 action state 应用入口，不新增持久字段，不需要数据迁移。

### 273.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 action edit plan 输出统一 edit state、runtime flow plan 输出统一 selection state，以及 optional edit-source focus 在动作不存在时仍能应用编辑焦点且不选择动作。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、64 条测试。
- `npm run test -- --run`：通过，35 个测试文件、217 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过。

## 274. UI 主流程能力块：Action Mutation Runtime Sync State

### 274.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调和状态查询：

```js
applyActionMutationRuntimeSyncState(syncState)
isRuntimeOverviewActive()
isRuntimeStatePointSelected()
```

动作新增、复制、删除、批量移动后的 runtime 回看同步会整理为内部 `ActionMutationRuntimeSyncState`：

```js
{
  requestedActionId,
  actionId,
  actionAvailable,
  shouldSyncRuntimeResult,
  mutationSelectedAction,
  mutationTouchedRuntimeAction,
  force,
}
```

Workbench 页面层新增 `captureActionMutationRuntimeReviewState()`，只负责在动作变更前采集当前回看快照；后续是否同步、同步哪个 action 由 `workbenchFlowRuntime.applyActionMutationRuntimeSync()` 统一处理。

### 274.2 保存与迁移

本阶段只调整 Workbench 主流程 runtime 的内部 action mutation sync state 应用入口，不新增持久字段，不需要数据迁移。

### 274.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 runtime overview、选中 runtime 点、变更前回看快照和未处于回看时跳过同步四类 action mutation sync 场景。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、68 条测试。
- `npm run test -- --run`：通过，35 个测试文件、221 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 284. UI 主流程能力块：Runtime Selection Action Surface

### 284.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增 runtime selection action surface：

```js
createWorkbenchRuntimeSelectionFlowAction(options)
createWorkbenchRuntimeSelectionFlowActionFromSurface(input)
createRuntimeSelectionFlowAction(options)
```

其中 `createRuntimeSelectionFlowAction()` 是 `createWorkbenchMainFlowCommandSurface()` 暴露的面板侧工厂。它生成的 flow action 仍为既有 `select-runtime-state-point`，只是把面板侧“选择运行时点”的语义入口从泛用 runtime review action kind 中抽出来。

`createWorkbenchRuntimeSelectionFlowActionFromSurface()` 的回退顺序为：

```js
mainFlowCommandSurface.createRuntimeSelectionFlowAction(options)
mainFlowCommandSurface.createRuntimeStatePointFlowAction(options)
createWorkbenchRuntimeSelectionFlowAction(options)
```

`ResourceMonitorPanel` 与 `EventLogPanel` 的运行点选择改为消费新的 selection surface，不再直接传 `WORKBENCH_RUNTIME_REVIEW_FLOW_ACTION_KINDS.SELECT_STATE_POINT`。

### 284.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action factory 暴露边界，不新增持久字段，不需要数据迁移。

### 284.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 runtime selection factory、command surface 注入路径和无 surface 回退路径。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、84 条测试。
- `npm run test -- --run`：通过，37 个测试文件、236 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 275. UI 主流程能力块：Result Return Command Surface

### 275.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增共享命令工厂：

```js
createRuntimeResultReturnCommand({
  source,
  target,
  context,
  enabled,
})
```

该工厂返回现有 runtime review operation command 形态：

```js
{
  operationKind,
  source,
  enabled,
  disabledReason,
  actionId,
  statePointId,
  target,
  context,
  action,
}
```

`createWorkbenchRuntimeReviewPanelCommandView()` 的 `returnResult` 分支改为通过 `createWorkbenchRuntimeResultReturnCommand()` 创建。返回结果命令会优先消费 `flowModel.runtimeReviewOperations.returnResult` / `primaryOperation`，再回退到调用方传入的 `context` 或 `target`。

### 275.2 保存与迁移

本阶段只调整 Workbench 主流程 command surface 的内部命令生成入口，不新增持久字段，不需要数据迁移。

### 275.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 surface 直接创建 return-result command，以及 helper 从共享 review return target 生成 action。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、85 条测试。
- `npm run test -- --run`：通过，35 个测试文件、222 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 276. UI 主流程能力块：Runtime Action Edit Command Surface

### 276.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchMainFlowCommandSurface()` 新增共享命令工厂：

```js
createRuntimeActionEditCommand({
  source,
  target,
  context,
  enabled,
})
```

该工厂返回现有 runtime review operation command 形态：

```js
{
  operationKind,
  source,
  enabled,
  disabledReason,
  actionId,
  statePointId,
  target,
  context,
  action,
}
```

`createWorkbenchRuntimeReviewPanelCommandView()` 的 `focus` 分支改为通过 `createWorkbenchRuntimeActionEditCommand()` 创建。动作编辑命令会优先消费 `flowModel.runtimeReviewOperations.focusAction` / `primaryOperation`，再回退到调用方传入的 `target` 或 `context`。

### 276.2 保存与迁移

本阶段只调整 Workbench 主流程 command surface 的内部动作编辑命令生成入口，不新增持久字段，不需要数据迁移。

### 276.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 surface 直接创建 action-edit command，以及 helper 从共享 review focus target 生成 action。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、86 条测试。
- `npm run test -- --run`：通过，35 个测试文件、223 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 277. UI 主流程能力块：Analysis Flow Action Factories

### 277.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增共享 action helper：

```js
createWorkbenchFocusEditSourceFlowAction(options)
createWorkbenchContributionPointFlowAction(options)
```

`createWorkbenchMainFlowCommandSurface()` 的以下工厂改为复用共享 helper：

```js
createFocusEditSourceFlowAction(options)
createContributionPointFlowAction(options)
```

`AnalysisPanel` 的独立 fallback 也改为使用这些 helper，不再直接调用 `createWorkbenchFlowAction()` 或读取底层 `WORKBENCH_FLOW_ACTION_KINDS`。

### 277.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action 工厂边界，不新增持久字段，不需要数据迁移。

### 277.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖编辑来源回跳和贡献定位两个共享 helper。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、82 条测试。
- `npm run test -- --run`：通过，35 个测试文件、224 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 278. UI 主流程能力块：Runtime Selection Surface Resolvers

### 278.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增 surface-aware resolver：

```js
createWorkbenchRuntimeReviewFlowActionFromSurface(input)
createWorkbenchRuntimeStatePointFlowActionFromSurface(input)
createWorkbenchRuntimeResultFlowActionFromSurface(input)
createWorkbenchFocusEditSourceFlowActionFromSurface(input)
createWorkbenchContributionPointFlowActionFromSurface(input)
```

输入结构统一为：

```js
{
  mainFlowCommandSurface,
  ...actionOptions
}
```

resolver 会先调用对应的 `mainFlowCommandSurface.create*` 工厂；如果当前组件独立挂载或没有页面级 surface，则回退到 `workbenchMainFlowActions` 内的共享 action helper。

### 278.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action 解析边界，不新增持久字段，不需要数据迁移。

### 278.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖有 command surface 时走 surface、无 command surface 时走共享 fallback 的 runtime selection resolver。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/TimelineGridPreview.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、87 条测试。
- `npm run test -- --run`：通过，35 个测试文件、226 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 279. UI 主流程能力块：Runtime Review Context View

### 279.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowModel()` 新增内部 UI view：

```js
runtimeReviewContextView
```

该 view 统一承载运行结果查看阶段的选择上下文：

```js
{
  status,
  selectedActionId,
  selectedStatePointId,
  pendingActionId,
  pendingStatePointId,
  refreshedStatePointId,
  source,
  sourceKind,
  hasSelection,
  hasSelectionState,
  hasPendingResult,
  hasPendingResultState,
  overviewActive,
  overviewActiveState,
  detailStatePointId,
  detailSynced,
  detailSyncedState,
}
```

`ResourceMonitorPanel`、`EventLogPanel`、`RuntimeSelectedDetailPanel` 改为读取该 view，而不是分别读取 `runtimeReviewSelection` 或自行判断详情同步状态。

### 279.2 保存与迁移

本阶段只调整 Workbench UI 主流程的运行结果查看上下文读取入口，不新增持久字段，不需要数据迁移。

### 279.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖共享 runtime review context view 的选中状态和详情同步状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、67 条测试。
- `npm run test -- --run`：通过，35 个测试文件、227 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 280. UI 主流程能力块：Runtime Review Context Consumers

### 280.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchRuntimeReviewContextView()` 的输入兼容范围扩大：当 `runtimeReviewSelection` 未提供完整选中点时，会从 `flowModel.mainFlowSelection` 读取：

```js
mainFlowSelection.selectedStateCurvePointId
mainFlowSelection.selectedRuntimeStatePointId
mainFlowSelection.selectedActionId
mainFlowSelection.runtimeFocusSource
```

`TimelineGridPreview` 与 `AnalysisPanel` 的当前状态点读取改为消费 `runtimeReviewContextView.selectedStatePointId`；时间轴的运行焦点来源改为优先读取 `runtimeReviewContextView.source`。

### 280.2 保存与迁移

本阶段只调整 Workbench UI 主流程消费者的运行结果上下文读取入口，不新增持久字段，不需要数据迁移。

### 280.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 context view 从 `mainFlowSelection` 和独立 `selectedStateCurvePointId` 回退读取。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/TimelineGridPreview.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、68 条测试。
- `npm run test -- --run`：通过，35 个测试文件、227 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 281. UI 主流程能力块：Runtime View State Apply Boundary

### 281.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增内部 UI 状态 helper：

```js
createWorkbenchRuntimePointSelectionApplyState(selectionState, context)
createWorkbenchRuntimeViewApplyState(viewState, context)
createWorkbenchCalculatorScopeApplyState(scopeState, context)
createWorkbenchRuntimeLogFocusState(input)
```

这些 helper 统一生成 Workbench 页面应用运行视图状态时需要的：

```js
selectedStatePointId
stateCurveFocusMode
stateCurveLayerFilters
stateCurveTrackFilters
runtimeLogFocus
```

`Workbench.vue` 的 runtime point selection、runtime view state、calculator scope state 应用逻辑改为消费上述 helper，保持现有 result-return / runtime-log focus 行为不变。

### 281.2 保存与迁移

本阶段只调整 Workbench UI 主流程的页面状态应用边界，不新增持久字段，不需要数据迁移。

### 281.3 验证

- 新增 `src/__tests__/features/workbenchRuntimeViewState.test.js`，覆盖运行点选择、运行视图日志 focus、calculator scope、独立 runtime log focus 的状态生成。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeViewState.test.js src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、72 条测试。
- `npm run test -- --run`：通过，36 个测试文件、231 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 282. UI 主流程能力块：Main Flow Plan Request Boundary

### 282.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增内部 UI 主流程 plan request 模块：

```js
createWorkbenchRuntimeEntryPlanRequest(input)
createWorkbenchRuntimeResultReturnPlanRequest(input)
createWorkbenchRuntimePointFocusPlanRequest(input)
createWorkbenchContributionPointFocusPlanRequest(input)
createWorkbenchRuntimeActionEditPlanRequest(input)
createWorkbenchEditSourceActionEditPlanRequest(input)
createWorkbenchFlowPlanFromRequest(input)
applyWorkbenchFlowPlanRequest(input)
```

Plan request 统一携带：

```js
{
  applicationKind,
  methodKey,
  payload,
}
```

其中 `applicationKind` 决定应用到 runtime flow 还是 action-edit flow；`methodKey` 指向 `createWorkbenchFlowPlanController()` 暴露的 plan 生成方法。

`workbenchFlowController` 的 plan handler 改为消费上述 request helper，不再直接拼 plan controller 方法名和 payload。`SELECT_RUNTIME_RESULT` 与 `RETURN_RUNTIME_RESULT` 均继续生成同一种 runtime-result-return request。

### 282.2 保存与迁移

本阶段只调整 Workbench UI 主流程的 plan request 生成边界，不新增持久字段，不需要数据迁移。

### 282.3 验证

- 新增 `src/__tests__/features/workbenchFlowPlanRequests.test.js`，覆盖 runtime / action-edit request 生成、plan 生成和应用分流。
- `npm run test -- --run src/__tests__/features/workbenchFlowPlanRequests.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、65 条测试。
- `npm run test -- --run`：通过，37 个测试文件、234 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 283. UI 主流程能力块：Flow Action Plan Request Resolver

### 283.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchFlowPlanRequests` 新增 flow action resolver：

```js
createWorkbenchFlowActionPlanRequest(action)
```

该 resolver 把完整 flow action 统一解析为：

```js
{
  supported,
  reason,
  flowAction,
  handlerKey,
  payload,
  request,
}
```

其中 `request` 仍为上一阶段定义的 plan request：

```js
{
  applicationKind,
  methodKey,
  payload,
}
```

`WORKBENCH_FLOW_CONTROLLER_HANDLERS` 移到 `workbenchFlowPlanRequests` 定义并由 `workbenchFlowController` 继续 re-export，保持外部导入兼容。

`workbenchFlowController.dispatch()` 改为调用 `createWorkbenchFlowActionPlanRequest()`，不再直接按 action kind 拼 handler payload。`createWorkbenchFlowPlanHandlers()` 在 controller dispatch 场景下优先消费 resolver 已生成的 `planRequest`，直接调用 handler 时保留原 fallback。

### 283.2 保存与迁移

本阶段只调整 Workbench UI 主流程的 flow action -> plan request 解析边界，不新增持久字段，不需要数据迁移。

### 283.3 验证

- 更新 `src/__tests__/features/workbenchFlowPlanRequests.test.js`，覆盖 open-runtime-results、return-runtime-result、focus-runtime-action 的 flow action request 解析，以及 disabled / unsupported action 的失败状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowPlanRequests.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、92 条测试。
- `npm run test -- --run`：通过，37 个测试文件、236 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 Git 换行转换提示。

## 285. UI 主流程能力块：Panel Action Surface Binding

### 285.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增面板侧 action surface 绑定器：

```js
createWorkbenchMainFlowActionSurface({
  mainFlowCommandSurface,
})
```

该绑定器返回一组已携带 `mainFlowCommandSurface` 的面板 action factory：

```js
{
  createRuntimeReviewFlowAction(options),
  createRuntimeSelectionFlowAction(options),
  createRuntimeStatePointFlowAction(options),
  createRuntimeResultFlowAction(options),
  createFocusEditSourceFlowAction(options),
  createContributionPointFlowAction(options),
}
```

这些 factory 仍复用既有 `createWorkbench*FromSurface()` 回退规则；本阶段只是把面板内重复的 `mainFlowCommandSurface + helper` 包装集中到共享入口。

`AnalysisPanel` 改为通过绑定后的 action surface 创建：

```js
analysis-action-result
analysis-edit-source
analysis-edit-result
analysis-action-contribution
analysis-state-curve / analysis-state-curve-nav / analysis-state-curve-frame-group
```

`TimelineGridPreview` 的 applied runtime state curve marker 选择也改为通过绑定后的 `createRuntimeSelectionFlowAction()` 创建。输出 flow action 类型保持为既有 runtime selection / result / edit-source / contribution point action。

### 285.2 保存与迁移

本阶段只调整 Workbench UI 主流程面板 action factory 消费边界，不新增持久字段，不需要数据迁移。

### 285.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖 panel action surface 对 runtime selection、runtime result、edit-source、contribution point 四类面板动作的 command surface 注入路径。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/TimelineGridPreview.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、88 条测试。
- `npm run test -- --run`：通过，37 个测试文件、237 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 286. UI 主流程能力块：Runtime View Patch Boundary

### 286.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchRuntimeViewState` 新增 runtime view patch helper：

```js
createWorkbenchRuntimePointSelectionViewPatch(selectionState, options)
createWorkbenchRuntimeFlowViewPatch(viewState, options)
createWorkbenchCalculatorScopeViewPatch(scopeState, options)
```

这些 helper 仍复用既有 apply state 规则，统一输出 Workbench 页面可应用的 patch：

```js
{
  changes: {
    selectedStatePointId,
    stateCurveFocusMode,
    stateCurveLayerFilters,
    stateCurveTrackFilters,
    runtimeLogFocus,
    calculatorScope,
  },
  pulseCalculatorFocus,
  selectRuntimeActionStatePointId,
  selectRuntimeStatePointId,
}
```

`changes` 只携带需要应用的字段；`selectRuntimeActionStatePointId` 和 `selectRuntimeStatePointId` 表示页面应用 patch 后需要继续执行的主流程操作。

`Workbench.vue` 新增页面内部 `applyRuntimeViewPatch()`，并将以下入口改为先生成 patch 再统一应用：

```js
applyRuntimePointSelectionState(selectionState)
applyRuntimeViewState(viewState)
applyCalculatorScopeFlowState(scopeState)
```

Calculator scope patch 保持旧行为优先级：当 `selectRuntimeStatePoint` 与 `clearRuntimeSelection` 同时存在时，runtime state point selection 优先，patch 不额外输出 clear selection change。

### 286.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime view 状态应用边界，不新增持久字段，不需要数据迁移。

### 286.3 验证

- 更新 `src/__tests__/features/workbenchRuntimeViewState.test.js`，覆盖 runtime point selection patch、runtime flow view patch、calculator scope patch，以及 runtime selection 优先于 clear selection 的边界。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeViewState.test.js src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、76 条测试。
- `npm run test -- --run`：通过，37 个测试文件、241 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 287. UI 主流程能力块：Flow Runtime View Patch Output

### 287.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`createWorkbenchFlowRuntime()` 新增可选回调：

```js
getCurrentRuntimeLogFocus()
applyRuntimeViewPatch(patch)
```

当调用方提供 `applyRuntimeViewPatch()` 时，flow runtime 会优先把以下中间状态转换为 runtime view patch 后输出：

```js
createWorkbenchFlowRuntimePointSelectionState(...)
createRuntimeViewState(...)
createWorkbenchFlowRuntimeScopeState(...)
```

对应转换继续复用上一阶段新增的 patch helper：

```js
createWorkbenchRuntimePointSelectionViewPatch(...)
createWorkbenchRuntimeFlowViewPatch(...)
createWorkbenchCalculatorScopeViewPatch(...)
```

`Workbench.vue` 的 `createWorkbenchFlowRuntime()` 配置改为只提供：

```js
getCurrentRuntimeLogFocus: () => runtimeLogFocus.value
applyRuntimeViewPatch: patch => applyRuntimeViewPatch(patch)
```

页面层不再提供以下三类中间态回调：

```js
applyCalculatorScopeState
applyRuntimePointSelectionState
applyRuntimeViewState
```

`workbenchFlowRuntime` 仍保留上述旧回调作为兼容回退路径，避免影响现有测试和潜在调用方。

### 287.2 保存与迁移

本阶段只调整 Workbench UI 主流程 flow runtime 到页面状态的内部合同，不新增持久字段，不需要数据迁移。

### 287.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 runtime flow plan 与 direct calculator scope 通过 `applyRuntimeViewPatch()` 输出 patch 的优先路径，并保留旧中间态回调兼容测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/features/workbenchRuntimeViewState.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、78 条测试。
- `npm run test -- --run`：通过，37 个测试文件、243 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 288. UI 主流程能力块：Runtime Focus Source Contract

### 288.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchFlowPlanRequests` 的 runtime view 相关 request payload 新增标准字段：

```js
runtimeLogFocusSource
```

适用入口：

```js
createWorkbenchRuntimePointFocusPlanRequest(...)
createWorkbenchRuntimeResultReturnPlanRequest(...)
createWorkbenchContributionPointFocusPlanRequest(...)
```

新增内部归一规则：

```js
createRuntimeViewFocusPlanPayload({
  statePointId,
  source,
  runtimeLogFocusSource,
  defaultRuntimeLogFocusSource,
})
```

该规则会保留调用来源 `source`，并单独计算运行日志/曲线焦点来源 `runtimeLogFocusSource`。当 `statePointId` 为空时，`runtimeLogFocusSource` 会输出为空，避免空结果点驱动日志焦点。

`workbenchFlowPlanController` 将 `runtimeLogFocusSource` 透传给 runtime flow plan：

```js
createRuntimePointFocusFlowPlan({
  statePointId,
  source,
  runtimeLogFocusSource,
  preserveStateCurveFilters,
})

createRuntimeResultReturnFlowPlan({
  actionId,
  statePointId,
  source,
  runtimeLogFocusSource,
})
```

`workbenchRuntimeFlowPlan` 继续兼容旧调用：如果未传 `runtimeLogFocusSource`，会回退使用 `source`，runtime result return 再回退到 `action-result`。

贡献点定位的 request payload 现在可以同时表达：

```js
{
  source: 'analysis-action-contribution',
  runtimeLogFocusSource: 'action-contribution',
}
```

### 288.2 保存与迁移

本阶段只调整 Workbench UI 主流程 request / plan 的内部来源字段，不新增持久字段，不需要数据迁移。

### 288.3 验证

- 更新 `src/__tests__/features/workbenchFlowPlanRequests.test.js`，覆盖 runtime point、runtime result、contribution point request payload 的 `runtimeLogFocusSource`。
- 更新 `src/__tests__/features/workbenchFlowController.test.js`，覆盖 flow action 到 plan request 后的 runtime focus source 透传。
- 更新 `src/__tests__/features/workbenchRuntimeFlowPlan.test.js`，覆盖 `runtimeLogFocusSource` 与 `source` 不一致时的 runtime flow plan 输出。
- `npm run test -- --run src/__tests__/features/workbenchFlowPlanRequests.test.js src/__tests__/features/workbenchFlowController.test.js src/__tests__/features/workbenchFlowPlanController.test.js src/__tests__/features/workbenchRuntimeFlowPlan.test.js src/__tests__/views/Workbench.test.js`：通过，5 个测试文件、77 条测试。
- `npm run test -- --run`：通过，37 个测试文件、245 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 289. UI 主流程能力块：Runtime Focus Source View

### 289.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`runtimeFocusSource` 新增共享 source view：

```js
createRuntimeFocusSourceView(source)
```

输出结构：

```js
{
  source,
  sourceKind,
  runtimeLogScope,
  runtimeLogLabel,
  curveSelectionLabel,
  isRuntimeResultFocus,
  isContributionFocus,
  isRuntimeLogFocusSource,
}
```

同步新增/改造 helper：

```js
isRuntimeLogFocusSource(source)
resolveRuntimeFocusSourceKind(source)
normalizeRuntimeLogFocusScope(source)
```

`workbenchFlowModel` 的 runtime review `sourceKind` 改为通过 `resolveRuntimeFocusSourceKind()` 获取。`action-contribution` 现在会归类为 `action-contribution`，而不是通用 `other`。

`EventLogPanel` 改为消费 `createRuntimeFocusSourceView()` 获取日志 scope 和 label；runtime log focus watcher 改为使用共享 `isRuntimeLogFocusSource()`。

`ResourceMonitorPanel` 的曲线选择来源显示改为消费 `createRuntimeFocusSourceView(source).curveSelectionLabel`。

### 289.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime focus source 的内部解释层，不新增持久字段，不需要数据迁移。

### 289.3 验证

- 更新 `src/__tests__/features/runtimeFocusSource.test.js`，覆盖结果定位、贡献定位、曲线/手动来源的 source view。
- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖贡献点来源的 `sourceKind: action-contribution`。
- `npm run test -- --run src/__tests__/features/runtimeFocusSource.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、68 条测试。
- `npm run test -- --run`：通过，37 个测试文件、246 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 290. UI 主流程能力块：Runtime Review Source View Context

### 290.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchFlowModel` 的 runtime review 派生结构新增共享 `sourceView` 引用：

```js
runtimeReviewSelection.sourceView
runtimeReviewContextView.sourceView
runtimeReviewFlowView.selection.sourceView
```

`sourceView` 复用 `createRuntimeFocusSourceView(source)` 的结构：

```js
{
  source,
  sourceKind,
  runtimeLogScope,
  runtimeLogLabel,
  curveSelectionLabel,
  isRuntimeResultFocus,
  isContributionFocus,
  isRuntimeLogFocusSource,
}
```

`runtimeReviewContextView.sourceKind` 与 `runtimeReviewFlowView.selection.sourceKind` 现在从 `sourceView.sourceKind` 派生。`EventLogPanel` 与 `ResourceMonitorPanel` 优先读取 `runtimeReviewContextView.sourceView`，仅在没有 flow model/context view 时回退到 `createRuntimeFocusSourceView(source)`。

### 290.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime review 的内部 view model，不新增持久字段，不需要数据迁移。

### 290.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 selection、context view、runtime review flow view 下发 `sourceView`。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/runtimeFocusSource.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、68 条测试。
- `npm run test -- --run`：通过，37 个测试文件、246 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 291. UI 主流程能力块：Runtime Review Panel View Model

### 291.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchFlowModel` 新增运行结果面板级 view model：

```js
runtimeReviewPanelView
```

输出结构：

```js
{
  context,
  operations,
  sourceView,
  status,
  selectedActionId,
  selectedStatePointId,
  source,
  sourceKind,
  detailSyncedState,
  primaryOperationKind,
  primaryOperationEnabled,
  primaryOperationEnabledState,
  focusActionEnabled,
  focusActionEnabledState,
  returnResultEnabled,
  returnResultEnabledState,
  canRunAnyOperation,
  canRunAnyOperationState,
}
```

`context` 复用 `runtimeReviewContextView`，`operations` 复用 `runtimeReviewOperations`，`sourceView` 复用 `createRuntimeFocusSourceView(source)`。`EventLogPanel`、`ResourceMonitorPanel`、`RuntimeSelectedDetailPanel` 改为优先消费 `flowModel.runtimeReviewPanelView`，没有 flow model 时通过 `createWorkbenchRuntimeReviewPanelView()` 生成兼容视图。

### 291.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime review 的内部 panel view model，不新增持久字段，不需要数据迁移。

### 291.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 `runtimeReviewPanelView` 的 source view 与 operation 状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、67 条测试。
- `npm run test -- --run`：通过，37 个测试文件、246 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 292. UI 主流程能力块：Runtime Review Panel Detail Context

### 292.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`runtimeReviewPanelView` 新增运行结果详情和回看 context 字段：

```js
{
  runtimeDetail,
  selectedDetail,
  selectedDetailStatePointId,
  hasSelectedDetail,
  hasSelectedDetailState,
  resultReturnContext,
  resultReturnActionId,
  resultReturnStatePointId,
  hasResultReturnContext,
  hasResultReturnContextState,
}
```

字段来源：

- `runtimeDetail` 来自 `workbenchFlowModel.runtimeDetail`。
- `selectedDetail` 来自 `runtimeDetail.source`，即完整 `runtimeSelectedDetail`。
- `resultReturnContext` 优先来自 `runtimeResultReturnTarget`；当 review context 处于 `hasPendingResult` 时，可以承接 `mainFlowState.resultReturnTarget`，用于编辑后待回看刷新结果。

消费方变化：

- `EventLogPanel` 优先通过 `runtimeReviewPanelView.selectedDetail` 匹配当前日志行详情，并通过 `runtimeReviewPanelView.resultReturnContext` 获取回看目标。
- `ResourceMonitorPanel` 优先匹配 `runtimeReviewPanelView.resultReturnContext`，仅当 `statePointId` 与当前曲线点一致时复用。
- `RuntimeSelectedDetailPanel` 优先消费 `runtimeReviewPanelView.resultReturnContext`，没有 panel view context 时再回退到本地 `createRuntimeResultReturnContext()`。

### 292.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime review 的内部 panel view model，不新增持久字段，不需要数据迁移。

### 292.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 `runtimeReviewPanelView` 下发 selected detail 和 result return context。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、67 条测试。
- `npm run test -- --run`：通过，37 个测试文件、246 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 293. UI 主流程能力块：Runtime Review Panel Command Target View

### 293.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`runtimeReviewPanelView` 新增面板命令目标 view：

```js
{
  commandView: {
    focus: {
      operationKind,
      enabled,
      enabledState,
      actionId,
      statePointId,
      fieldKey,
      target,
    },
    returnResult: {
      operationKind,
      enabled,
      enabledState,
      actionId,
      statePointId,
      context,
      target,
    },
  },
}
```

字段来源：

- `commandView.focus.target` 优先来自 `runtimeActionEditTarget`，再回退到 `mainFlowState.runtimeActionEditTarget`、`flowModel.runtimeActionEditTarget` 或既有 focus operation。
- `commandView.returnResult.context` 只携带真实 `resultReturnContext`；没有回看 context 时保持 `null`，避免把禁用 operation 误当成可回看上下文。
- `commandView.returnResult.target` 保留既有 return-result operation，用于后续 action surface 继续生成实际点击动作。

消费方变化：

- `EventLogPanel`、`ResourceMonitorPanel`、`RuntimeSelectedDetailPanel` 优先从 `runtimeReviewPanelView.commandView.focus.target` 读取动作回改目标，并按 `statePointId` 防止串用其它结果点。
- 三处运行结果面板优先从 `runtimeReviewPanelView.commandView.returnResult.context` 读取回看 context，再回退到 `runtimeReviewPanelView.resultReturnContext` 或本地兼容 context。
- 实际 flow action 仍由既有主流程 command surface / action factory 生成，本阶段只统一 panel view 的命令目标消费边界。

### 293.2 保存与迁移

本阶段只调整 Workbench UI 主流程的内部 panel view model，不新增持久字段，不需要数据迁移。

### 293.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 `runtimeReviewPanelView.commandView` 的 focus / returnResult 启用状态、目标状态点和回看 context。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、67 条测试。
- `npm run test -- --run`：通过，37 个测试文件、246 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 294. UI 主流程能力块：Runtime Review Surface Helpers

### 294.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchMainFlowActions` 新增共享 surface helper：

```js
createWorkbenchRuntimeReviewOperationCommandFromSurface(input)
createWorkbenchRuntimeReviewPanelCommandViewFromSurface(input)
```

输入合同：

```js
{
  mainFlowCommandSurface,
  flowModel,
  source,
  operationKind,
  target,
  context,
  focusTarget,
  returnContext,
  focusCommand,
  returnCommand,
}
```

解析规则：

- 当 `mainFlowCommandSurface` 提供对应方法时，优先调用页面级 command surface。
- 没有页面级 command surface 时，回退到 `createWorkbenchRuntimeReviewOperationCommand()` 或 `createWorkbenchRuntimeReviewPanelCommandView()`。
- `mainFlowCommandSurface` 本身不会传入底层 options；其余字段保持原样传递，方便面板只声明 source / target / context。

消费方变化：

- `EventLogPanel` 改为通过共享 `createWorkbenchRuntimeReviewOperationCommandFromSurface()` 生成日志详情 focus seed command。
- `EventLogPanel`、`ResourceMonitorPanel`、`RuntimeSelectedDetailPanel`、`PropertiesPanel` 改为通过共享 `createWorkbenchRuntimeReviewPanelCommandViewFromSurface()` 生成面板命令视图。
- 各面板不再保留本地 `createRuntimeReviewPanelCommandViewFromSurface()` 包装函数，运行结果区和属性面板的“定位动作 / 回到结果点”入口统一消费同一个 helper。

### 294.2 保存与迁移

本阶段只调整 Workbench UI 主流程 command surface 的内部消费边界，不新增持久字段，不需要数据迁移。

### 294.3 验证

- 更新 `src/__tests__/features/workbenchMainFlowActions.test.js`，覆盖共享 `FromSurface` helper 优先消费页面级 surface 的路径。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/RuntimeSelectedDetailPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、88 条测试。
- `npm run test -- --run`：通过，37 个测试文件、247 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 295. UI 主流程能力块：Workbench Root Action Surface

### 295.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`Workbench.vue` 新增页面级 action surface：

```js
mainFlowActionSurface = createWorkbenchMainFlowActionSurface({
  mainFlowCommandSurface,
})
```

根页面运行点选择路径从直接调用 command surface：

```js
mainFlowCommandSurface.createRuntimeStatePointFlowAction(...)
```

调整为通过 action surface：

```js
mainFlowActionSurface.createRuntimeSelectionFlowAction(...)
```

该变化让 Workbench 根页面与 `AnalysisPanel`、`TimelineGridPreview` 的 runtime state point 选择入口共用同一层 action surface。`source: 'state-curve-point'`、`statePointId` 和 `preserveStateCurveFilters` payload 保持不变。

### 295.2 保存与迁移

本阶段只调整 Workbench UI 主流程的内部 action 生成边界，不新增持久字段，不需要数据迁移。

### 295.3 验证

- 更新 `src/__tests__/views/Workbench.test.js`，覆盖根页面接收 runtime state point `select-state-curve-point` 事件后，通过主流程 dispatch 得到 `select-runtime-state-point`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/TimelineGridPreview.test.js`：通过，3 个测试文件、89 条测试。
- `npm run test -- --run`：通过，37 个测试文件、247 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 296. UI 主流程能力块：Runtime View Patch Applier

### 296.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchRuntimeViewState` 新增 runtime view patch 应用入口：

```js
applyWorkbenchRuntimeViewPatch(patch, handlers)
```

`patch` 沿用既有结构：

```js
{
  changes,
  pulseCalculatorFocus,
  selectRuntimeActionStatePointId,
  selectRuntimeStatePointId,
}
```

`handlers` 由调用方提供页面状态写入能力：

```js
{
  setSelectedStatePointId,
  setStateCurveFocusMode,
  setStateCurveLayerFilters,
  setStateCurveTrackFilters,
  setCalculatorScope,
  pulseCalculatorFocus,
  setRuntimeLogFocus,
  selectRuntimeActionStatePoint,
  selectRuntimeStatePoint,
}
```

应用规则：

- `changes.selectedStatePointId`、`stateCurveFocusMode`、`stateCurveLayerFilters`、`stateCurveTrackFilters`、`calculatorScope`、`runtimeLogFocus` 由 applier 统一识别后调用对应 handler。
- 对象型 changes 会在传给 handler 前浅拷贝，避免页面状态直接共享 patch 内部对象。
- `pulseCalculatorFocus`、`selectRuntimeActionStatePointId`、`selectRuntimeStatePointId` 保持原有顺序，在字段 changes 之后触发。

消费方变化：

- `Workbench.vue` 的 `applyRuntimeViewPatch()` 改为委托 `applyWorkbenchRuntimeViewPatch()`。
- Workbench 页面层不再直接判断 runtime view patch 的每个字段，只保留 Vue ref setter 和 runtime action / state point selection handler。

### 296.2 保存与迁移

本阶段只调整 Workbench UI 主流程 runtime view patch 的内部应用边界，不新增持久字段，不需要数据迁移。

### 296.3 验证

- 更新 `src/__tests__/features/workbenchRuntimeViewState.test.js`，覆盖共享 patch applier 的字段应用顺序、对象拷贝和选择副作用出口。
- `npm run test -- --run src/__tests__/features/workbenchRuntimeViewState.test.js src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、79 条测试。
- `npm run test -- --run`：通过，37 个测试文件、248 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 297. UI 主流程能力块：Action Mutation Runtime Sync Request

### 297.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`workbenchFlowRuntime` 新增 action mutation 到 runtime sync 的请求构造入口：

```js
createWorkbenchActionMutationRuntimeSyncRequest({
  actionId,
  fallbackActionId,
  runtimeReviewState,
  shouldSyncRuntimeResult,
  selectedActionChanged,
  affectedActionIds,
  mutationTouchedRuntimeAction,
  force,
})
```

输出结构保持为 `applyActionMutationRuntimeSync()` 可直接消费的请求：

```js
{
  actionId,
  shouldSyncRuntimeResult,
  mutationSelectedAction,
  mutationTouchedRuntimeAction,
  force,
}
```

解析规则：

- `shouldSyncRuntimeResult` 未显式传入时，从 `runtimeReviewState.shouldSyncRuntimeResult` 派生。
- `affectedActionIds` 命中 `runtimeReviewState.selectedRuntimeActionId` 时，自动标记 `mutationTouchedRuntimeAction = true`。
- 当未提供 `actionId`，且命中了当前 runtime action 时，优先使用 `selectedRuntimeActionId`；否则回退到 `fallbackActionId`。
- `selectedActionChanged` 映射为既有 `mutationSelectedAction`，保持 flow runtime 内部同步判定不变。

消费方变化：

- `Workbench.vue` 新增本地 `applyActionMutationRuntimeSyncRequest()`，只负责把共享 request 交给 `workbenchFlowRuntime.applyActionMutationRuntimeSync()`。
- 新增、复制、删除、批量删除、批量移动动作改为声明 `affectedActionIds` 和 `selectedActionChanged`，不再在页面层各自手算 `mutationTouchedRuntimeAction`。

### 297.2 保存与迁移

本阶段只调整 Workbench UI 主流程 action mutation runtime sync 的内部请求合同，不新增持久字段，不需要数据迁移。

### 297.3 验证

- 更新 `src/__tests__/features/workbenchFlowRuntime.test.js`，覆盖 action mutation runtime sync request 的新增/复制、批量移动 runtime action 优先、删除 fallback 三类场景。
- `npm run test -- --run src/__tests__/features/workbenchFlowRuntime.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、71 条测试。
- `npm run test -- --run`：通过，37 个测试文件、249 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 298. UI 主流程能力块：Action Edit Source Model

### 298.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 `workbenchActionEditSource` 模型入口：

```js
createWorkbenchActionEditSource({
  actionId,
  patch,
  previousAction,
  nextAction,
  previousSource,
  focus,
  resolveSkillName,
  resolveCharacterName,
})
```

输出结构保持为既有 UI 主流程消费的 `actionEditSource`：

```js
{
  actionId,
  fieldKey,
  label,
  previousValue,
  nextValue,
  changeSummary,
  editOrigin,
  focusSource,
  originLabel,
  originStatePointId,
  originTrackKey,
  originFrameLabel,
  sequence,
}
```

新增 refreshed edit result context 入口：

```js
createWorkbenchActionEditResultContext({
  source,
  runtimeProjection,
})
```

输出结构保持为既有面板消费的 `actionEditResultContext`：

```js
{
  status: 'refreshed-edit-result',
  actionId,
  fieldKey,
  label,
  changeSummary,
  originStatePointId,
  focusSource,
  originTrackKey,
  originFrameLabel,
  runtimeStatePointId,
  runtimeTrackKey,
}
```

解析规则：

- 字段优先级和中文 label 从 Workbench 页面内移入共享模型。
- `laneId` 仍通过动作的 `actorCharacterId` 归一为角色变化，保持换轨编辑来源语义不变。
- `damageSegmentIndex` 仍优先读取 `actionVariantIndex`，保持动作形态变化语义不变。
- 当 `focus.editOrigin === 'runtime-focus'` 且 action 一致时，编辑来源携带原 runtime 点位和轨道；刷新结果时优先在同一 `originTrackKey` 中寻找新运行时点。

消费方变化：

- `Workbench.vue` 的普通字段编辑、timeline 调时/调长度/换轨继续调用本地 `recordActionEditSource()`，但该函数只委托共享模型生成 `actionEditSource`。
- `Workbench.vue` 的 `actionEditResultContext` 改为委托 `createWorkbenchActionEditResultContext()`，页面层不再直接调用 runtime projection point 查找函数。

### 298.2 保存与迁移

本阶段只调整 Workbench UI 主流程中“动作编辑来源 -> 刷新后结果回看”的内部模型边界，不新增持久字段，不需要数据迁移。

### 298.3 验证

- 新增 `src/__tests__/features/workbenchActionEditSource.test.js`，覆盖时间字段变化、换轨角色名归一、runtime focus origin 透传、字段优先级、无效来源过滤和 preferred track 结果回看。
- `npm run test -- --run src/__tests__/features/workbenchActionEditSource.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、63 条测试。
- `npm run test -- --run`：通过，38 个测试文件、255 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 299. UI 主流程能力块：Main Flow Workspace View

### 299.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

新增 Workbench 主工作区视图入口：

```js
createWorkbenchMainFlowWorkspaceView({
  flowModel,
  mainFlowStatusView,
  runtimeReviewFlowView,
})
```

输出结构：

```js
{
  phase,
  region: {
    currentRegion,
    nextRegion,
    nextTargetKind,
    inspectorMode,
    selectedActionId,
    selectedRuntimeStatePointId,
    pendingRuntimeStatePointId,
    refreshedRuntimeStatePointId,
  },
  dispatch,
  loop,
  runtimeReview: {
    selection,
    operations,
  },
  reviewSelection,
  reviewOperations,
  inspector: {
    mode,
    currentRegion,
    nextRegion,
  },
}
```

聚合规则：

- `dispatch` 和 `loop` 复用 `createWorkbenchMainFlowStatusView()` 的既有输出。
- `region`、`reviewSelection`、`reviewOperations` 复用 `createWorkbenchRuntimeReviewFlowView()` 的既有输出。
- `runtimeReview.selection` 与 `reviewSelection` 指向同一对象；`runtimeReview.operations` 与 `reviewOperations` 指向同一对象，便于根页面和后续面板按完整主工作区视图消费状态。
- `inspector.mode` 使用 `region.inspectorMode`，让右侧编辑/详情/回看面板的主流程模式从同一视图读取。

消费方变化：

- `Workbench.vue` 根页面不再直接创建并消费 `mainFlowStatusView` / `runtimeReviewFlowView`。
- `workbench-main-flow-workspace`、`workbench-primary-flow`、`workbench-runtime-review-stack`、`workbench-side-inspector` 的主流程 data 状态都改为读取 `mainFlowWorkspaceView`。

### 299.2 保存与迁移

本阶段只调整 Workbench UI 主流程视图聚合边界，不新增持久字段，不需要数据迁移。

### 299.3 验证

- 更新 `src/__tests__/features/workbenchFlowModel.test.js`，覆盖 `mainFlowWorkspaceView` 在 runtime result 和 edit result ready 两个关键闭环状态下的区域、dispatch/loop、runtime review selection/operations 和 inspector mode。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、66 条测试。
- `npm run test -- --run`：通过，38 个测试文件、256 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 300. UI 主流程能力块：Analysis Runtime Review Panel View

### 300.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`AnalysisPanel` 的运行结果上下文入口从：

```js
props.flowModel?.runtimeReviewContextView ??
createWorkbenchRuntimeReviewContextView(...)
```

调整为：

```js
props.flowModel?.runtimeReviewPanelView ??
createWorkbenchRuntimeReviewPanelView(...)
```

消费规则：

- 选中运行点继续从 `runtimeReviewPanelView.context.selectedStatePointId` 读取。
- 选中运行结果详情优先从 `runtimeReviewPanelView.selectedDetail` 读取，再回退到 `flowModel.runtimeDetail.source` 和 `props.runtimeSelectedDetail`。
- `AnalysisPanel` 因此与 `ResourceMonitorPanel`、`EventLogPanel`、`RuntimeSelectedDetailPanel` 共享同一 runtime review panel view 入口。

### 300.2 保存与迁移

本阶段只调整 Workbench UI 主流程中分析面板的运行结果上下文消费边界，不新增持久字段，不需要数据迁移。

### 300.3 验证

- `npm run test -- --run src/__tests__/views/Workbench.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，2 个测试文件、66 条测试。
- `npm run test -- --run`：通过，38 个测试文件、256 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 301. UI 主流程可见闭环：Workbench End-to-End Loop

### 301.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

本阶段只新增 Workbench 可见闭环端到端测试，固定用户路径：

```text
查看运行结果
  -> 点击资源曲线运行点
  -> 点击对应日志行
  -> 在三值详情中回到动作编辑
  -> 修改动作开始时间
  -> 回到刷新后的运行结果
```

### 301.2 保存与迁移

不新增持久字段，不需要数据迁移。

### 301.3 验证

- 新增 `src/__tests__/views/Workbench.test.js` 用例 `supports the visible workbench loop across curve, log, detail, edit, and refreshed result`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、58 条测试。
- `npm run test -- --run`：通过，38 个测试文件、257 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 302. UI 主流程可见编辑体验：60fps Frame Timing Controls

### 302.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`PropertiesPanel` 新增前端帧级编辑入口：

```text
开始帧 -> startMs = frameToMs(frame)
持续帧 -> durationMs = frameToMs(frame)
```

消费规则：

- 帧控件使用 `WORKBENCH_FPS = 60` 和 `frameToMs()` / `msToFrame()` 与现有毫秒字段互相映射。
- 用户修改开始帧或持续帧后，仍通过现有 `update-action` 事件写回 `startMs` / `durationMs`。
- 动作编辑后的刷新结果定位继续复用既有 `actionEditResultContext` / runtime result return 链路。

### 302.2 保存与迁移

不新增持久字段，不需要数据迁移。现有草稿仍只保存 `startMs`、`durationMs` 等原字段。

### 302.3 验证

- Workbench 可见闭环测试改为通过“开始帧”修改动作后回到刷新后的运行结果。
- 新增 `src/__tests__/views/Workbench.test.js` 用例覆盖 60fps 帧控件将 `30` 帧保存为 `500ms`、`45` 持续帧保存为 `750ms`。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、59 条测试。
- `npm run test -- --run`：通过，38 个测试文件、258 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 303. UI 主流程布局效率：Runtime Detail First Inspector

### 303.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`Workbench.vue` 的右侧检查区为四个既有面板增加外层布局容器：

```text
properties
enemy
runtime-detail
analysis
```

消费规则：

- `mainFlowWorkspaceView.inspector.mode === 'runtime-detail'` 时，`runtime-detail` 容器视觉顺序为 `0`，属性面板顺序为 `1`。
- 其他模式保持属性面板顺序为 `0`，三值详情顺序为 `2`。
- 该顺序只影响 Workbench 右侧检查区布局，不写入项目草稿。

### 303.2 保存与迁移

不新增持久字段，不需要数据迁移。

### 303.3 验证

- 新增 `src/__tests__/views/Workbench.test.js` 用例覆盖动作编辑态属性优先、运行查看态三值详情优先。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、60 条测试。
- `npm run test -- --run`：通过，38 个测试文件、259 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 304. UI 主流程结果详情：Contribution Summary

### 304.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`RuntimeSelectedDetailPanel` 新增前端派生摘要：

```text
runtimeContributionSummary = first active row from detail.contributionRows
```

消费规则：

- 摘要只读取既有 `runtimeSelectedDetail.contributionRows`。
- `active` 的贡献行作为“本点贡献”主显示；原有 HP / 韧性 / 能量三条贡献明细仍保留。
- 该摘要只服务 Workbench 右侧三值详情展示，不写回项目草稿。

### 304.2 保存与迁移

不新增持久字段，不需要数据迁移。

### 304.3 验证

- Workbench 页面测试覆盖资源曲线选中运行点后三值详情显示贡献摘要，且 HP 贡献为当前活跃项。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、60 条测试。
- `npm run test -- --run`：通过，38 个测试文件、259 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 305. UI 主流程结果详情：Detail Navigation

### 305.1 结构变化

本阶段不变更保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

`RuntimeSelectedDetailPanel` 新增前端导航视图：

```text
runtimeDetailNavigation = flowModel.runtimeNavigation
```

消费规则：

- 当 `runtimeNavigation.count > 1` 时，三值详情面板显示上一条/下一条运行结果按钮。
- 点击按钮通过 `createWorkbenchRuntimeSelectionFlowActionFromSurface()` 复用现有 `select-runtime-state-point` 主流程 action。
- 导航来源标记为 `runtime-detail-navigation`，只用于 UI 主流程追踪。

### 305.2 保存与迁移

不新增持久字段，不需要数据迁移。

### 305.3 验证

- Workbench 页面测试覆盖三值详情面板内的上一条/下一条运行结果导航，并确认主流程选中动作和详情状态点同步更新。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、61 条测试。
- `npm run test -- --run`：通过，38 个测试文件、260 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 306. 运行时层标准输出入口：Runtime Outputs Envelope

### 306.1 结构变化

`threeValueRuntimeProjection` 新增只读输出封套：

```text
threeValueRuntimeProjection.runtimeOutputs = {
  outputContract,
  simLog,
  stateCurves,
  resourceCurves,
  resources,
  summary,
  outputs,
  outputSummary
}
```

`projectSimulationResult` 顶层同步暴露：

```text
result.runtimeOutputs = result.threeValueRuntimeProjection.runtimeOutputs
result.summary.runtimeOutputsSummary = result.runtimeOutputs.outputSummary
```

消费规则：

- `runtimeOutputs.simLog` 指向既有 `threeValueRuntimeProjection.simLog`。
- `runtimeOutputs.stateCurves` 指向既有 `threeValueRuntimeProjection.stateCurves`。
- `runtimeOutputs.resourceCurves` 和 `runtimeOutputs.resources` 都指向既有 `threeValueRuntimeProjection.resourceCurves`。
- `runtimeOutputs.summary` 指向既有 `threeValueRuntimeProjection.summary`。
- `runtimeOutputs.outputContract` 指向既有 `threeValueRuntimeProjection.outputContract`。
- `runtimeOutputs.outputAliases.resources = "resourceCurves"`，供后续消费者使用更贴近日常表达的 resources 名称。

### 306.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

旧字段全部保留；新增封套只是运行结果的统一消费入口。

### 306.3 验证

- `threeValueRuntimeProjection.test.js` 覆盖 `runtimeOutputs` 的合同字段、四类输出和 `resources -> resourceCurves` 别名。
- `firstVerticalSliceSimulation.test.js` 覆盖真实项目运行后的顶层 `result.runtimeOutputs`，并确认它与 `threeValueRuntimeProjection.runtimeOutputs` 是同一份输出。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，2 个测试文件、16 条测试。
- `npm run test -- --run`：通过，38 个测试文件、266 条测试。
- `npm run test:e2e`：通过，4 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 307. UI 主流程可见闭环：Runtime Outputs Flow Boundary

### 307.1 结构变化

本阶段不新增保存数据、导入导出 schema、runtime projection 输出结构或三值计算结果。

Workbench 主流程消费边界调整为：

```text
createWorkbenchFlowModel({
  runtimeProjection,
  runtimeOutputs
})

flowModel.runtimeProjection = runtimeProjection
flowModel.runtimeOutputs = runtimeOutputs
```

`WorkbenchFlowPanel` 新增只读 prop：

```text
runtimeOutputs
```

消费规则：

- `runtimeProjection` 继续保留完整运行投影，用于追踪 `runtimeInput` 和旧字段 fallback。
- `runtimeOutputs` 作为主流程运行输出读取入口，用于导航点、日志数量、输出摘要和 output contract 上下文。
- `workbenchFlowContractContext` 从完整 projection 读取 runtime input，从 `runtimeOutputs` 读取 runtime output。
- 该边界只影响 Workbench 主流程消费方式，不写入项目草稿。

### 307.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

### 307.3 验证

- 新增 Playwright 场景覆盖：动作编辑进入运行结果、点击资源曲线点、点击日志行、从三值详情回到动作编辑、再查看刷新后的结果定位。
- `WorkbenchFlowPanel.test.js` 覆盖 fallback flow model 从 `runtimeOutputs` 读取运行日志和导航。
- `workbenchFlowModel.test.js` 覆盖 flow model 同时暴露完整 projection 与输出封套。
- `workbenchFlowContractContext.test.js` 覆盖 runtime input 来自完整 projection、runtime output 来自 `runtimeOutputs`。
- `Workbench.test.js` 覆盖主页面向 FlowPanel 传入同一份 `runtimeOutputs`。
- `npm run test -- --run`：通过，38 个测试文件、268 条测试。
- `npm run test:e2e`：通过，5 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 LF/CRLF 提示。

## 308. 生成层标准输出入口：Generation Outputs Envelope

### 308.1 结构变化

`threeValueGenerationBundle` 新增只读输出封套：

```text
threeValueGenerationBundle.generationOutputs = {
  standardContract,
  actions,
  hits,
  deltas,
  runtimeInputSource,
  runtimeInput,
  outputs,
  summary,
  outputSummary
}
```

`projectSimulationResult` 顶层同步暴露：

```text
result.generationOutputs = result.threeValueGenerationBundle.generationOutputs
result.summary.threeValueGenerationOutputsSummary = result.generationOutputs.outputSummary
```

消费规则：

- `generationOutputs.standardContract` 指向既有 `threeValueGenerationBundle.standardContract`。
- `generationOutputs.actions / hits / deltas` 指向同一份 `Action -> Hit -> ThreeValueDelta` 标准合同内容。
- `generationOutputs.runtimeInputSource` 和 `generationOutputs.runtimeInput` 都指向既有 `threeValueGenerationBundle.runtimeInputSource`。
- `createThreeValueRuntimeProjection()` 可以直接接收 `generationOutputs`，并从其中解析运行时输入源。
- 旧字段全部保留；新增封套只是生成层给运行时和后续 UI 的统一消费入口。

### 308.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变 HP、韧性、自身能量计算结果，不改变公式、倍率或证据字段。

### 308.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖 `generationOutputs` 的标准合同、动作、命中、delta、runtime input source 同源关系。
- `actionHitThreeValueRuntimeInput.test.js` 覆盖只传 `generationOutputs` 时仍能生成 applied delta runtime input。
- `firstVerticalSliceSimulation.test.js` 覆盖真实项目运行后的顶层 `result.generationOutputs`，并确认 runtime input 由该封套接入。
- `npm run test -- --run`：通过，38 个测试文件、269 条测试。
- `npm run test:e2e`：通过，5 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `git diff --check`：通过；仅有 LF/CRLF 提示。

## 309. 生成层动作/命中三值聚合：Action / Hit Three Value Delta Aggregate

### 309.1 结构变化

`Action -> Hit -> ThreeValueDelta` 标准合同中的 action 与 hit 节点新增只读聚合字段：

```text
action.threeValueDeltaAggregate
hit.threeValueDeltaAggregate
```

字段结构：

```text
threeValueDeltaAggregate = {
  schemaVersion: 1,
  sourceKind: "azpr-action-hit-three-value-delta-aggregate",
  status,
  deltaFields: ["hpDelta", "toughnessDelta", "energyDelta"],
  deltaCount,
  layerKeys,
  trackKeys,
  layers: {
    applied?: { layerKey, runtimeApplied, deltaCount, trackKeys, hpDelta, toughnessDelta, energyDelta },
    candidate?: { ... },
    sampled?: { ... },
    placeholder?: { ... }
  }
}
```

`standardContract` 与 `threeValueGenerationLayer.contract` 同步声明：

```text
aggregateFields = ["hpDelta", "toughnessDelta", "energyDelta"]
aggregateLayerKeys = ["applied", "candidate", "sampled", "placeholder"]
```

消费规则：

- 聚合只按当前 action 或 hit 下已有 delta 求和，不生成新的 delta。
- `layers` 按 `applied / candidate / sampled / placeholder` 分层汇总，避免把候选值、采样值、占位值混入 runtime applied 总值。
- 三值轨道顺序固定为 HP、韧性、自身能量，便于后续 UI 或 runtime 按槽位直接展示。
- `runtimeApplied` 仅在 `applied` 层为 `true`；candidate、sampled、placeholder 仍是诊断层。

### 309.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变 HP、韧性、自身能量计算结果，不改变公式、倍率或证据字段。

### 309.3 验证

- `threeValueGenerationLayer.test.js` 覆盖 action / hit 聚合字段、标准合同聚合字段声明，以及同一 hit 下 applied 与 candidate 分层汇总。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/threeValueGenerationLayer.test.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，6 个测试文件、24 条测试。
- `npm run test -- --run`：通过，38 个测试文件、272 条测试。
- `npm run test:e2e`：通过，12 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

- `npx prettier --check PROJECT_MANUAL.md src/simulation/runtime/actionHitThreeValueRuntimeInput.js src/simulation/runtime/threeValueRuntimeProjection.js src/features/workbench/runtimeSelectedDetail.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/features/runtimeSelectedDetail.test.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。
- `npx prettier --check PROJECT_MANUAL.md src/simulation/generation/threeValueGenerationLayer.js src/__tests__/simulation/threeValueGenerationLayer.test.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 310. 运行时消费动作/命中三值聚合：Runtime Aggregate Propagation

### 310.1 结构变化

`createActionHitThreeValueRuntimeInput()` 现在会从标准合同的 `actions[] / hits[]` 查找聚合，并挂到每条 applied delta：

```text
appliedDelta.actionThreeValueDeltaAggregate
appliedDelta.hitThreeValueDeltaAggregate
```

`threeValueRuntimeProjection` 继续把这两个字段透传到：

```text
simLog[].actionThreeValueDeltaAggregate
simLog[].hitThreeValueDeltaAggregate
enemyStateCurve.points[].actionThreeValueDeltaAggregate
enemyStateCurve.points[].hitThreeValueDeltaAggregate
resourceCurves.curvesByActor[].points[].actionThreeValueDeltaAggregate
resourceCurves.curvesByActor[].points[].hitThreeValueDeltaAggregate
```

`outputContract.outputs.simLog` 新增：

```text
aggregateFields = [
  "actionThreeValueDeltaAggregate",
  "hitThreeValueDeltaAggregate"
]
```

`runtimeSelectedDetail` 新增同名字段，并且 `contributionRows` 优先从 `hitThreeValueDeltaAggregate.layers.applied` 读取 HP / 韧性 / 自身能量三值贡献；没有聚合时回退旧的单点 delta 逻辑。

### 310.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变 HP、韧性、自身能量计算结果，不改变公式、倍率或证据字段。

### 310.3 验证

- `actionHitThreeValueRuntimeInput.test.js` 覆盖标准合同 action / hit 聚合进入 runtime applied delta。
- `threeValueRuntimeProjection.test.js` 覆盖 simLog output contract 声明聚合字段，并确认 simLog 与 enemy state point 透传 hit 聚合。
- `runtimeSelectedDetail.test.js` 覆盖三值详情贡献行优先读取 hit applied 聚合。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/features/runtimeSelectedDetail.test.js`：通过，3 个测试文件、7 条测试。
- `npm run test -- --run`：通过，38 个测试文件、272 条测试。
- `npm run test:e2e`：通过，12 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。

## 311. UI 主流程日志详情消费 hit 三值聚合：Event Log Hit Aggregate Contributions

### 311.1 结构变化

`EventLogPanel` 的模拟日志贡献行现在优先读取：

```text
selectedRuntimeLog.hitThreeValueDeltaAggregate.layers.applied
```

并在每一行贡献上暴露：

```text
data-contribution-key
data-contribution-source
data-value
```

`data-contribution-source` 取值：

- `hit-aggregate`：来自当前日志行的 hit applied 聚合。
- `runtime-row`：没有 hit 聚合时，回退到旧的单条 runtime log row。
- `runtime-selected-detail`：来自右侧三值详情派生结果且没有 hit 聚合。

### 311.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变 HP、韧性、自身能量计算结果，不改变公式、倍率或证据字段。

### 311.3 验证

- 新增 `EventLogPanel.test.js`，覆盖一条 HP runtime log 通过 hit aggregate 显示同一命中的 HP、韧性、自身能量贡献。
- `Workbench.test.js` 更新星鸣技能量日志断言，确认能量日志中的贡献行来自 `hit-aggregate`，并显示同一命中的 HP 与能量变化。
- `npm run test -- --run src/__tests__/features/EventLogPanel.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/views/Workbench.test.js`：通过，4 个测试文件、73 条测试。
- `npm run test -- --run`：通过，39 个测试文件、273 条测试。
- `npm run test:e2e`：通过，12 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `npx prettier --check PROJECT_MANUAL.md src/features/workbench/EventLogPanel.vue src/__tests__/features/EventLogPanel.test.js src/__tests__/views/Workbench.test.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 312. 运行时输出一致性摘要：Runtime Output Consistency Summary

### 312.1 结构变化

`threeValueRuntimeProjection.summary` 新增：

```text
stateCurvePointCount
```

`threeValueRuntimeProjection.stateCurves.summary` 新增：

```text
stateCurvePointCount
```

`threeValueRuntimeProjection.runtimeOutputs` 新增：

```text
outputConsistency = {
  sourceKind: "azpr-runtime-output-consistency",
  status,
  simLogCount,
  enemyStatePointCount,
  resourceCurvePointCount,
  stateCurvePointCount,
  resourceActorPointCount,
  checks,
  consistent,
  applied
}
```

`runtimeOutputs.outputSummary` 新增：

```text
stateCurvePointCount
outputConsistencyStatus
outputConsistent
```

`outputContract.summary` 同步新增：

```text
stateCurvePointCount
```

`outputContract.outputs.stateCurves.summaryFields` 同步声明：

```text
stateCurvePointCount
```

`outputContract.outputs.summary.countFields` 同步声明：

```text
stateCurvePointCount
```

`createWorkbenchFlowContractContext().runtimeOutput` 新增：

```text
enemyStatePointCount
stateCurvePointCount
resourceCurvePointCount
outputConsistencyStatus
outputConsistent
```

### 312.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变 HP、韧性、自身能量计算结果，不改变公式、倍率或证据字段；新增字段只用于 runtime outputs、summary 与 Workbench 主流程合同的同源一致性检查。

### 312.3 验证

- `threeValueRuntimeProjection.test.js` 覆盖 `runtimeOutputs.outputConsistency`、`stateCurvePointCount`、`outputConsistencyStatus`、`outputConsistent`。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切结果中的 `threeValueRuntimeProjectionSummary` 与 `runtimeOutputsSummary` 同步暴露状态点计数和一致性状态。
- `workbenchFlowContractContext.test.js` 覆盖 Workbench 主流程合同可读取 runtime output 一致性字段。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过，3 个测试文件、19 条测试。
- `npm run test -- --run`：通过，39 个测试文件、273 条测试。
- `npm run test:e2e`：通过，12 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `npx prettier --check PROJECT_MANUAL.md src/simulation/runtime/threeValueRuntimeProjection.js src/features/workbench/workbenchFlowContractContext.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 313. Workbench 主流程 runtime 输出一致性视图：Workbench Runtime Output Consistency View

### 313.1 结构变化

`createWorkbenchFlowModel()` 新增：

```text
runtimeOutputConsistency = {
  status,
  sourceStatus,
  consistent,
  consistentState,
  simLogCount,
  runtimeSimLogCount,
  simLogCountSynced,
  simLogCountSyncedState,
  enemyStatePointCount,
  stateCurvePointCount,
  resourceCurvePointCount,
  runtimeNavigationPointCount,
  stateCurveNavigationSynced,
  stateCurveNavigationSyncedState
}
```

`createWorkbenchMainFlowStatusView()` 新增：

```text
runtimeOutput
```

该字段复用 `runtimeOutputConsistency`，作为主流程状态视图的 runtime 输出诊断入口。

`WorkbenchFlowPanel` 新增 data 属性：

```text
data-runtime-output-consistency-status
data-runtime-output-consistent
data-runtime-output-sim-log-count
data-runtime-output-state-curve-point-count
data-runtime-output-navigation-synced
```

### 313.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段不改变三值计算结果、公式、倍率、证据字段或 runtime output 原始结构；新增字段只让 Workbench 主流程直接消费上一阶段的 `runtimeOutputs.outputConsistency`。

### 313.3 验证

- `workbenchFlowModel.test.js` 覆盖 `runtimeOutputConsistency` 与主流程模型读取 runtime output 一致性字段。
- `WorkbenchFlowPanel.test.js` 覆盖主流程面板 data 属性暴露一致性状态。
- `workbench-continuous-edit.spec.js` 覆盖真实 Workbench 页面运行结果打开后，主流程面板显示 runtime output consistent 且导航同步。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js`：通过，2 个测试文件、13 条测试。
- `npm run test:e2e -- --grep "runs the visible curve-log-detail edit loop end to end"`：通过，1 条浏览器级主流程测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过，3 个测试文件、15 条测试。
- `npm run test -- --run`：通过，39 个测试文件、273 条测试。
- `npm run test:e2e`：通过，12 条浏览器级烟测。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `npx prettier --check PROJECT_MANUAL.md src/features/workbench/workbenchFlowModel.js src/features/workbench/WorkbenchFlowPanel.vue src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js e2e/workbench-continuous-edit.spec.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 314. 生成层 generation input 一等输出：Generation Input Output Member

### 314.1 结构变化

`createActionHitThreeValueDeltaGeneration()` 新增：

```text
generationInput
summary.inputPointCount
summary.inputAppliedPointCount
summary.inputCandidatePointCount
summary.inputSampledPointCount
summary.inputPlaceholderPointCount
```

`createThreeValueGenerationBundle()` 新增：

```text
generationInput
summary.generationInputSourceKind
summary.generationInputStatus
summary.generationInputPointCount
```

`generationOutputs` 新增一等输出成员：

```text
generationInput
outputs.generationInput
outputNames += generationInput
summary.generationInputSourceKind
summary.generationInputStatus
summary.generationInputPointCount
summary.generationInputAppliedPointCount
summary.generationInputCandidatePointCount
summary.generationInputSampledPointCount
summary.generationInputPlaceholderPointCount
```

因此 `generationOutputs.summary.outputCount` 从 `6` 增加为 `7`。新增输出成员与既有 `standardContract`、`runtimeInputSource` 指向同一条生成链路；三值结果、runtime applied delta 和保存数据不变。

`createWorkbenchFlowContractContext().generationEntry` 新增：

```text
generationInputSourceKind
generationInputStatus
generationInputPointCount
generationInputAppliedPointCount
generationInputCandidatePointCount
generationInputSampledPointCount
generationInputPlaceholderPointCount
```

### 314.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只把已有 `threeValueGenerationLayer.generationInput` 暴露为生成层标准输出成员，便于后续真实倍率、削韧、充能接入时追踪输入来源；不改变公式、倍率、证据字段或 runtime 数值。

### 314.3 验证

- `actionHitThreeValueDeltaGeneration.test.js` 覆盖 generation entry 暴露 `generationInput` 引用和输入点数摘要。
- `threeValueGenerationBuilder.test.js` 覆盖 generation bundle / generation outputs 的 `generationInput` 一等输出、outputCount=7 和输入来源摘要。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切结果中的 generation input 输出、16 个输入点和 summary 同步。
- `workbenchFlowContractContext.test.js` 覆盖 Workbench 主流程合同可读取 generation input 来源和点数摘要。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过，4 个测试文件、17 条测试。
- `npm run test -- --run`：通过，39 个测试文件、273 条测试。
- `npm run build`：通过；保留既有 Sass `@import` 弃用提示和 chunk size 提示。
- `npx prettier --check PROJECT_MANUAL.md src/simulation/generation/actionHitThreeValueDeltaGeneration.js src/simulation/generation/threeValueGenerationBuilder.js src/features/workbench/workbenchFlowContractContext.js src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 315. 运行时输出消费合同：Runtime Output Consumer Contract

### 315.1 结构变化

`runtimeOutputs` 新增：

```text
outputConsumerContract
consumerContract
outputSummary.outputConsumerContractSourceKind
outputSummary.outputConsumerContractStatus
```

`outputConsumerContract` 是 UI/Workbench 消费 runtime 输出的稳定合同，当前包含：

```text
schemaVersion
sourceKind = azpr-three-value-runtime-output-consumer-contract
status
contractSourceKind
contractStatus
canonicalOutputNames = simLog, stateCurves, resourceCurves, summary
aliases.resources = resourceCurves
outputs.simLog
outputs.stateCurves
outputs.resourceCurves
outputs.summary
summary
applied
```

其中 `outputs.*` 记录 canonical output 名称、数据路径、原 output contract 路径、来源状态和关键计数字段；`summary` 记录输出数量、applied delta 数量、日志数量、状态曲线点数、资源曲线点数、三值 delta 汇总和 output consistency 状态。

新增运行时消费工具：

```text
src/simulation/runtime/threeValueRuntimeOutputConsumer.js
```

该工具提供 `createThreeValueRuntimeOutputConsumerView()` 和配套 getter。Workbench 侧的 `runtimeProjectionPoints` 保持原有对外函数名，但内部改为通过该消费视图读取 `simLog`、敌人状态曲线和资源曲线。

`createWorkbenchFlowContractContext().runtimeOutput` 新增：

```text
consumerContractSourceKind
consumerContractStatus
```

### 315.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只新增 runtime outputs 的消费合同和读取入口；不改变三值计算结果、公式、倍率、证据字段、运行日志行或曲线数值。

### 315.3 验证

- `threeValueRuntimeProjection.test.js` 覆盖 `runtimeOutputs.outputConsumerContract`、canonical output、路径、计数、no-applied-delta 状态和 consistency 状态。
- `runtimeProjectionPoints.test.js` 覆盖 Workbench 运行点解析通过 runtime consumer view 消费 `runtimeOutputs`。
- `workbenchFlowContractContext.test.js` 覆盖主流程合同上下文暴露 consumer contract 来源和状态。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过，3 个测试文件、12 条测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、77 条测试。
- `npx prettier --check src/simulation/runtime/threeValueRuntimeOutputConsumer.js src/simulation/runtime/threeValueRuntimeProjection.js src/features/workbench/runtimeProjectionPoints.js src/features/workbench/workbenchFlowContractContext.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/workbenchFlowContractContext.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 316. Workbench 运行输出消费视图：Workbench Runtime Output Consumer View

### 316.1 结构变化

`runtimeProjectionPoints` 新增 Workbench-facing view：

```text
createWorkbenchRuntimeOutputConsumerView(runtimeProjection)
```

返回值基于 `createThreeValueRuntimeOutputConsumerView()`，并额外提供：

```text
sourceKind = workbench-runtime-output-consumer-view
runtimeConsumerSourceKind
projectionPoints
pointByDeltaId
statePointContexts
statePointContextByDeltaId
statePointContextById
statePointOrderById
outputPanelSummary
```

其中：

- `projectionPoints` 是敌人状态曲线点与资源曲线点合并后的运行点列表。
- `pointByDeltaId` 是按 `sourceDeltaId` 建立的曲线点索引。
- `statePointContexts` 是模拟日志行与曲线点绑定后的 Workbench 运行点上下文。
- `statePointContextByDeltaId` / `statePointContextById` / `statePointOrderById` 是面板联动、日志定位和曲线导航使用的索引。
- `outputPanelSummary` 在 runtime output summary 基础上补充 `statePointContextCount` 和 `projectionPointCount`。

原有导出函数继续保留：

```text
getRuntimeOutputSummary
getRuntimeSimLogRows
getRuntimeSimLogCount
getRuntimeEnemyStateCurve
getRuntimeResourceCurveRows
createRuntimeProjectionPoints
createRuntimePointByDeltaId
createRuntimeStatePointContexts
findFirstRuntimeStatePointForAction
```

这些函数内部改为复用 `createWorkbenchRuntimeOutputConsumerView()`，作为旧调用方的兼容入口。

### 316.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只改变 Workbench 前端读取 runtime outputs 的消费视图；不改变 runtime output 原始数据、三值计算结果、公式、倍率、证据字段、运行日志行或曲线数值。

### 316.3 验证

- `runtimeProjectionPoints.test.js` 覆盖 Workbench runtime output view 的 `projectionPoints`、`pointByDeltaId`、`statePointContexts` 和面板摘要。
- `runtimeSelectedDetail.test.js` 覆盖三值详情优先从 `runtimeOutputs` envelope 解析，而不是读取旧 projection 字段。
- `workbenchFlowContractContext.test.js` 继续覆盖主流程合同上下文读取 runtime outputs 状态。
- `Workbench.test.js` 继续覆盖资源曲线、模拟日志、分析面板、三值详情与主流程联动。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/features/workbenchFlowContractContext.test.js`：通过，3 个测试文件、9 条测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，2 个测试文件、76 条测试。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/views/Workbench.test.js`：通过，5 个测试文件、85 条测试。
- `npx prettier --check src/features/workbench/runtimeProjectionPoints.js src/features/workbench/ResourceMonitorPanel.vue src/features/workbench/EventLogPanel.vue src/features/workbench/AnalysisPanel.vue src/features/workbench/runtimeSelectedDetail.js src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 317. 主流程运行输出一致性：Main Flow Runtime Output Consistency

### 317.1 结构变化

`createWorkbenchFlowModel()` 返回值新增：

```text
runtimeOutputView
```

该字段为 `createWorkbenchRuntimeOutputConsumerView(resolvedRuntimeOutputs)` 的结果。主流程模型内部的运行导航、运行日志计数和 runtime output consistency 均改为读取该 view。

`createWorkbenchRuntimeOutputConsistencyView()` 新增输入：

```text
runtimeOutputView
```

返回值新增：

```text
consumerViewSourceKind
consumerViewReady
consumerViewReadyState
outputConsumerContractStatus
statePointContextCount
statePointContextSynced
statePointContextSyncedState
projectionPointCount
projectionPointCountSynced
projectionPointCountSyncedState
```

同步语义：

- `statePointContextSynced`：`runtimeOutput.simLogCount` 与 Workbench runtime output view 的 `statePointContextCount` 对齐，表示模拟日志行可绑定到 Workbench 运行点上下文。
- `projectionPointCountSynced`：`runtimeOutput.stateCurvePointCount` 与 Workbench runtime output view 的 `projectionPointCount` 对齐，表示 state/resource 曲线点已进入统一 projection point 列表。
- `stateCurveNavigationSynced`：现在由 `statePointContextSynced && projectionPointCountSynced` 得出，替代旧的单一 navigation count 比较。

`WorkbenchFlowPanel` 新增 data 属性：

```text
data-runtime-output-consumer-view-source
data-runtime-output-consumer-ready
data-runtime-output-consumer-contract-status
data-runtime-output-state-point-context-count
data-runtime-output-state-point-context-synced
data-runtime-output-projection-point-count
data-runtime-output-projection-synced
```

`createThreeValueRuntimeOutputConsumerView()` 的 `ready` 判定调整为必须存在 runtime output source；空源不再因为 no-applied-delta 状态字符串包含 `ready` 而被误判为 ready。

### 317.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只增强 Workbench 主流程对 runtime output view 的一致性判断和验收数据；不改变 runtime output 原始数据、三值计算结果、公式、倍率、证据字段、运行日志行或曲线数值。

### 317.3 验证

- `workbenchFlowModel.test.js` 覆盖 `runtimeOutputView` 被主流程持有，以及 consistency view 新增 consumer/projection 同步字段。
- `WorkbenchFlowPanel.test.js` 覆盖主流程面板新增 data 属性。
- `workbenchFlowContractContext.test.js` 覆盖空 runtime output source 不会被判定 ready。
- `workbench-continuous-edit.spec.js` 覆盖浏览器闭环中 consumer view ready、state point context count/sync、projection point count/sync。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js`：通过，5 个测试文件、22 条测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/views/Workbench.test.js`：通过，6 个测试文件、89 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "runs the visible curve-log-detail edit loop end to end"`：通过，1 条浏览器级闭环测试。
- `npx prettier --check src/simulation/runtime/threeValueRuntimeOutputConsumer.js src/features/workbench/workbenchFlowModel.js src/features/workbench/WorkbenchFlowPanel.vue src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowContractContext.test.js e2e/workbench-continuous-edit.spec.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 318. 结果区主入口：Runtime Review Primary Entry

### 318.1 结构变化

`createWorkbenchRuntimeReviewPrimaryOperationView()` 的视图语义扩展：

```text
isOpenRuntime
```

当 runtime review 当前没有选中结果、也没有刷新结果待返回时，结果区主操作会复用主流程 `primaryAction` 的 `open-runtime-results` 动作，作为结果区的“运行模拟”入口。

`createWorkbenchRuntimeReviewPrimaryOperationCommand()` 的返回结构不改名、不新增持久字段，但在 overview 状态下其 `operationKind` / `action.kind` 可能为：

```text
open-runtime-results
```

选中运行结果时仍使用 `focus-runtime-action`；有刷新结果待返回时仍使用 `return-runtime-result`。

### 318.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只改变 Workbench 结果区主操作入口；不改变 runtime output 原始数据、三值计算结果、公式、倍率、证据字段、运行日志行或曲线数值。

### 318.3 验证

- `workbenchMainFlowActions.test.js` 覆盖无结果选中时 runtime review primary operation 复用 `open-runtime-results`。
- `Workbench.test.js` 覆盖初始 overview 结果区主操作显示“运行模拟”并可作为主入口。
- `workbench-continuous-edit.spec.js` 的完整曲线-日志-详情-编辑-刷新结果闭环改为从结果区主入口开始。
- `npm run test -- --run src/__tests__/features/workbenchMainFlowActions.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/views/Workbench.test.js`：通过，3 个测试文件、101 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "runs the visible curve-log-detail edit loop end to end"`：通过，1 条浏览器级闭环测试。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 319. Workbench 会话级编辑历史：Undo / Redo State

### 319.1 结构变化

`Workbench.vue` 新增运行期历史栈：

```text
undoHistoryStack
redoHistoryStack
workbenchHistoryView
```

历史快照覆盖当前会话内的编辑上下文：

```text
selection
enemyConfig
segmentSplitOptions
actionDrafts
selectedActionId
selectedStateCurvePointId
stateCurveFocusMode
stateCurveLayerFilters
stateCurveTrackFilters
calculatorDiagnosticScope
runtimeLogFocus
actionLibraryCharacterId
actionEditSource
actionEditFocus
workbenchFlowDispatchState
```

顶部导航新增 UI 入口：

```text
workbench-undo-edit
workbench-redo-edit
```

### 319.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

撤销/重做历史只存在于当前 Workbench 会话内；保存草稿仍使用 `workbench-draft:v1` 原结构。三值计算结果、公式、倍率、证据字段、运行日志行和曲线数值均不改变。

### 319.3 验证

- `Workbench.test.js` 覆盖导航栏撤销/重做按钮启停，以及技能等级编辑后的撤销/重做恢复。
- `workbench-continuous-edit.spec.js` 覆盖运行结果 -> 编辑动作 -> 撤销 -> 重做 -> 查看刷新结果的浏览器级闭环。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、68 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "keeps undo and redo tied to refreshed runtime results"`：通过，1 条浏览器级闭环测试。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 320. Workbench 键盘编辑快捷键：Keyboard Editing Shortcuts

### 320.1 结构变化

`Workbench.vue` 新增根节点引用与键盘事件处理：

```text
workbenchRoot
handleWorkbenchKeyboardShortcut
copySelectedActionFromShortcut
isWorkbenchKeyboardShortcutTargetEditable
```

当前快捷键：

```text
Ctrl/Meta+Z -> undoWorkbenchEdit
Ctrl/Meta+Y -> redoWorkbenchEdit
Ctrl/Meta+Shift+Z -> redoWorkbenchEdit
Ctrl/Meta+D -> copyAction(selectedActionId)
```

快捷键处理只在当前 Workbench 根节点仍连接到页面时生效，并跳过 `input`、`textarea`、`select`、`contenteditable` 和 `role="textbox"` 目标，避免干扰字段编辑。

顶部撤销/重做按钮补充 `aria-keyshortcuts`，但不新增可见状态字段。

### 320.2 保存与迁移

不新增项目草稿字段，不改变导入导出 schema，不需要数据迁移。

本阶段只新增 Workbench 运行期键盘交互；复制动作仍使用既有 `copyAction()`，撤销/重做仍使用既有会话级历史栈。三值计算结果、公式、倍率、证据字段、运行日志行和曲线数值均不改变。

### 320.3 验证

- `Workbench.test.js` 覆盖 `Ctrl+D -> Ctrl+Z -> Ctrl+Y`，以及输入框内 `Ctrl+D` 不触发动作复制。
- `workbench-continuous-edit.spec.js` 覆盖键盘复制、撤销、重做后继续运行复制动作并进入运行结果复盘。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、69 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "keeps keyboard edit shortcuts tied to runtime review flow"`：通过，1 条浏览器级闭环测试。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 321. Workbench 批次复制：Generated Batch Copy

### 321.1 结构变化

`ActionLibraryPanel.vue` 的批次管理新增 UI 事件：

```text
copy-action-batch(batchId)
```

`Workbench.vue` 新增运行期批次复制入口：

```text
copyActionBatch(batchId)
createCopiedGenerationBatch(sourceBatch, actionCount)
createNextActionIdFromUsedIds(usedActionIds)
```

复制出的动作继续使用 `generationBatch` 记录批次关系，并新增/约定以下批次元数据：

```text
generationBatch.source = "batch-copy"
generationBatch.copiedFromBatchId = 原批次 batchId
```

复制批次会创建新的 `segment-batch-000N`，保留原动作字段、技能动作形态和组内相对时间，并把运行时选中动作切换到新批次第一条动作。

### 321.2 保存与迁移

不新增草稿顶层字段，不改变 `workbench-draft:v1` schema，不需要迁移。

`generationBatch.copiedFromBatchId` 是可选追溯字段；旧草稿没有该字段时保持兼容。三值计算结果、公式、倍率、证据字段、运行日志行和曲线数值均不改变。

### 321.3 验证

- `Workbench.test.js` 覆盖从 runtime view 复制生成批次后，新批次、选中动作、运行详情、曲线选择、日志选择和结果来源行同步到复制出的第一条动作。
- `workbench-continuous-edit.spec.js` 覆盖运行模拟 -> 复制生成批次 -> 定位复制批次结果 -> 编辑动作 -> 回到刷新后的结果定位。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、70 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "keeps runtime result flow usable after copying a generated action batch"`：通过，1 条浏览器级闭环测试。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 322. Workbench 批次结果入口：Batch Runtime Result Entry

### 322.1 结构变化

`Workbench.vue` 新增运行期动作结果映射：

```text
runtimeActionResults
createRuntimeActionResultMap(runtimeProjection)
```

映射结构：

```text
runtimeActionResults[actionId] = {
  actionId,
  statePointId
}
```

`ActionLibraryPanel.vue` 新增 prop：

```text
runtimeActionResults
```

批次摘要在运行期派生以下字段，用于把批次卡片连接到结果复盘：

```text
firstResultActionId
firstResultStatePointId
firstResultStartMs
hasRuntimeResult
```

新增批次结果入口：

```text
workbench-summary-view-action-batch-result
source = "action-batch-summary-result"
kind = "select-runtime-result"
```

### 322.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要迁移。

本阶段只增加 Workbench 运行期 UI 入口和 action -> statePoint 映射。三值计算结果、公式、倍率、证据字段、运行日志行和曲线数值均不改变。

### 322.3 验证

- `Workbench.test.js` 覆盖从批次“查看结果”进入 runtime result 后，再删除该生成批次，结果详情、曲线、日志和贡献拆分回退到可用动作。
- `workbench-continuous-edit.spec.js` 覆盖浏览器级路径：载入批次 -> 批次查看结果 -> 删除批次 -> 查看回退结果 -> 编辑动作 -> 回到刷新后的结果定位。
- `npm run test -- --run src/__tests__/views/Workbench.test.js`：通过，1 个测试文件、70 条测试。
- `npx playwright test e2e/workbench-continuous-edit.spec.js -g "keeps runtime result flow usable after deleting a generated action batch"`：通过，1 条浏览器级闭环测试。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 323. Runtime Output 读取来源诊断：Runtime Output Read Sources

### 323.1 结构变化

`createThreeValueRuntimeOutputConsumerView(runtimeProjection)` 新增运行期诊断字段：

```text
runtimeOutputSourceResolution
outputReadSources
```

`runtimeOutputSourceResolution` 描述本次 runtime 输出根来源：

```text
sourcePath
sourceTier
sourceKind
status
hasRuntimeOutputsEnvelope
directRuntimeOutputs
legacyProjectionFallback
ready
```

`outputReadSources` 描述 `simLog`、`stateCurves`、`resourceCurves`、`summary` 的实际读取来源：

```text
outputReadSources.root
outputReadSources.outputs[outputName].sourceKey
outputReadSources.outputs[outputName].sourcePath
outputReadSources.outputs[outputName].sourceTier
outputReadSources.outputs[outputName].fallback
outputReadSources.outputs[outputName].standardOutputPresent
outputReadSources.outputs[outputName].legacyProjectionFallback
outputReadSources.standardOutputNames
outputReadSources.fallbackOutputNames
outputReadSources.usesLegacyProjectionFallback
```

读取优先级保持为：标准 `runtimeOutputs.outputs.*` 优先，其次兼容 `runtimeOutputs` 直接字段、alias 字段和 legacy projection 字段。`summary` 继续保留既有多来源 merge 逻辑，并记录 `mergeSourcePaths`。

### 323.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增运行期诊断结构；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 323.3 验证

- `runtimeProjectionPoints.test.js` 覆盖标准 `runtimeOutputs.outputs.*` 与旧字段冲突时，Workbench 运行输出 view 优先读取标准输出。
- `runtimeProjectionPoints.test.js` 覆盖纯 legacy projection 输入时，`outputReadSources` 标记 `legacy-projection-field` fallback。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/runtimeSelectedDetail.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，4 个测试文件、18 条测试。
- `npm run test:e2e:workbench-flow`：通过，5 条浏览器级主流程测试。
- `npx prettier --check src/simulation/runtime/threeValueRuntimeOutputConsumer.js src/__tests__/features/runtimeProjectionPoints.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 324. Runtime Input 生成层读取来源诊断：Generation Read Sources

### 324.1 结构变化

`createActionHitThreeValueRuntimeInput()` 返回的 runtime input 新增运行期诊断字段：

```text
generationReadSources
```

`generationReadSources` 描述 runtime input 从生成层读取以下三类输入的实际来源：

```text
generationReadSources.inputs.runtimeInputSource
generationReadSources.inputs.standardContract
generationReadSources.inputs.deltas
```

每个输入来源包含：

```text
inputName
sourceKey
sourcePath
sourceTier
aliasFor
present
fallback
standardOutputPresent
legacyGenerationFallback
```

汇总字段：

```text
generationReadSources.standardOutputNames
generationReadSources.fallbackInputNames
generationReadSources.standardOutputCount
generationReadSources.fallbackInputCount
generationReadSources.usesLegacyGenerationFallback
```

读取优先级调整为：

```text
显式 runtimeInputSource 参数
generationOutputs.outputs.*
generationOutputs 旧直挂字段
runtimeInputSource 内部字段
generation entry / generation layer fallback
```

其中显式 `runtimeInputSource` 参数保持最高优先级；仅传入 `generationOutputs` 时，标准 `generationOutputs.outputs.runtimeInputSource`、`generationOutputs.outputs.standardContract`、`generationOutputs.outputs.deltas` 优先于旧直挂字段。

`createWorkbenchFlowContractContext().runtimeInput` 新增运行期合同字段：

```text
generationReadSourcesStatus
generationReadStandardOutputCount
generationReadFallbackInputCount
generationReadUsesLegacyFallback
generationRuntimeInputSourcePath
generationStandardContractSourcePath
generationDeltasSourcePath
```

### 324.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增运行期诊断结构和生成层输入读取优先级；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 324.3 验证

- `actionHitThreeValueRuntimeInput.test.js` 覆盖标准 `generationOutputs.outputs.*` 与旧字段冲突时，runtime input 优先读取标准输出。
- `workbenchFlowContractContext.test.js` 覆盖 Workbench 合同上下文承接 runtime input 的生成层读取来源状态和来源路径。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，4 个测试文件、19 条测试。
- `npm run test:e2e:workbench-flow`：通过，5 条浏览器级主流程测试。
- `npx prettier --check src/simulation/runtime/actionHitThreeValueRuntimeInput.js src/features/workbench/workbenchFlowContractContext.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/features/workbenchFlowContractContext.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 325. Runtime Projection 生成入口摘要：Generation Read Summary

### 325.1 结构变化

runtime projection 的 summary 结构新增生成层读取来源摘要字段：

```text
runtimeInputGenerationReadSourcesStatus
runtimeInputGenerationReadStandardOutputCount
runtimeInputGenerationReadFallbackInputCount
runtimeInputGenerationReadUsesLegacyFallback
runtimeInputGenerationRuntimeInputSourcePath
runtimeInputGenerationStandardContractPath
runtimeInputGenerationDeltasPath
```

这些字段同步出现在：

```text
threeValueRuntimeProjection.summary
threeValueRuntimeProjection.outputContract.summary
threeValueRuntimeProjection.runtimeOutputs.outputSummary
projectSimulationResult.summary.threeValueRuntimeProjectionSummary
projectSimulationResult.summary.runtimeOutputsSummary
```

字段来自 `runtimeInput.generationReadSources`，用于在 projection / output summary 层直接判断 runtime input 是否来自标准 `generationOutputs.outputs.*`，以及是否发生 legacy generation fallback。

### 325.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增运行期 summary 诊断字段；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 325.3 验证

- `threeValueRuntimeProjection.test.js` 覆盖标准 `generationOutputs.outputs.*`、旧 generationOutputs 字段和 runtime input source 内部字段冲突时，projection summary 与 runtime output summary 均记录标准 outputs 来源。
- `firstVerticalSliceSimulation.test.js` 覆盖完整 `projectSimulationResult()` 输出的 runtime projection summary 和 runtime outputs summary 承接标准生成入口来源路径。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js`：通过，1 个测试文件、6 条测试。
- `npm run test -- --run src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，1 个测试文件、13 条测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，2 个测试文件、11 条测试。
- `npm run test -- --run src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js --pool=threads`：通过，4 个测试文件、30 条测试。
- `npm run test:e2e:workbench-flow`：通过，5 条浏览器级主流程测试。
- `npx prettier --check src/simulation/runtime/threeValueRuntimeProjection.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 326. Workbench Runtime 合同边界：Runtime Contract Boundary

### 326.1 结构变化

`createWorkbenchFlowContractContext()` 新增顶层运行期诊断对象：

```text
runtimeContractBoundary
```

`runtimeContractBoundary` 将 runtime input 的 generation read source 与 runtime output 的 output read source 合并为一条 Workbench 运行时合同边界：

```text
schemaVersion
sourceKind
status
ready
readyState
standardBoundaryReady
standardBoundaryReadyState
generationStandardReady
generationStandardReadyState
runtimeOutputStandardReady
runtimeOutputStandardReadyState
simLogConnectedToAppliedDeltas
simLogConnectedToAppliedDeltasState
usesLegacyFallback
usesLegacyFallbackState
fallbackCount
generationReadSourcesStatus
runtimeOutputReadSourcesStatus
generationReadStandardOutputCount
runtimeOutputReadStandardOutputCount
generationReadFallbackInputCount
runtimeOutputReadFallbackOutputCount
generationDeltasSourcePath
runtimeSimLogSourcePath
runtimeSummarySourcePath
```

`createWorkbenchFlowContractContext().runtimeOutput` 同步新增 runtime output 读取来源摘要：

```text
outputReadSourcesStatus
outputReadStandardOutputCount
outputReadFallbackOutputCount
outputReadUsesLegacyFallback
outputReadSimLogSourcePath
outputReadStateCurvesSourcePath
outputReadResourceCurvesSourcePath
outputReadSummarySourcePath
```

`createWorkbenchRuntimeOutputConsistencyView()` 新增运行期边界状态字段：

```text
runtimeContractBoundaryStatus
runtimeContractBoundaryReady
runtimeContractBoundaryReadyState
runtimeContractStandardBoundaryReady
runtimeContractStandardBoundaryReadyState
runtimeContractUsesLegacyFallback
runtimeContractUsesLegacyFallbackState
```

### 326.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增 Workbench 运行期合同诊断结构；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 326.3 验证

- `workbenchFlowContractContext.test.js` 覆盖标准 generation outputs + 标准 runtime outputs 时，`runtimeContractBoundary.status = workbench-runtime-contract-boundary-standard`。
- `workbenchFlowContractContext.test.js` 覆盖缺少 runtime output 时，`runtimeContractBoundary.status = workbench-runtime-contract-boundary-incomplete`。
- `workbenchFlowModel.test.js` 覆盖主流程模型的 runtime consistency view 承接 runtime contract boundary 状态。
- `npm run test -- --run src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，2 个测试文件、11 条测试。
- `npm run test -- --run src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js`：通过，3 个测试文件、15 条测试。
- `npm run test:e2e:workbench-flow`：通过，5 条浏览器级主流程测试。
- `npx prettier --check src/features/workbench/workbenchFlowContractContext.js src/features/workbench/workbenchFlowModel.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js PROJECT_MANUAL.md`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 327. Workbench 主流程合同边界验收：Runtime Contract Boundary E2E Gate

### 327.1 结构变化

`WorkbenchFlowPanel.vue` 根节点新增非可见 data 属性，用于主流程回归验收 runtime contract boundary：

```text
data-runtime-contract-boundary-status
data-runtime-contract-boundary-ready
data-runtime-contract-standard-boundary-ready
data-runtime-contract-uses-legacy-fallback
```

这些属性来自 `createWorkbenchMainFlowStatusView().runtimeOutput`，分别映射：

```text
runtimeContractBoundaryStatus
runtimeContractBoundaryReadyState
runtimeContractStandardBoundaryReadyState
runtimeContractUsesLegacyFallbackState
```

`e2e/workbench-continuous-edit.spec.js` 的 `expectRuntimeOutputConsistent(page)` 新增 runtime contract boundary 验收：

```text
data-runtime-contract-boundary-status = workbench-runtime-contract-boundary-standard
data-runtime-contract-boundary-ready = true
data-runtime-contract-standard-boundary-ready = true
data-runtime-contract-uses-legacy-fallback = false
```

### 327.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增 Workbench 主流程非可见验收属性和浏览器级回归断言；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 327.3 验证

- `WorkbenchFlowPanel.test.js` 覆盖面板根节点暴露 runtime contract boundary 的 data 属性。
- `workbench-continuous-edit.spec.js` 覆盖核心 Workbench 主流程中 runtime output consistency 与 runtime contract boundary 同时保持标准状态。
- `npm run test -- --run src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，3 个测试文件、15 条测试。
- `npm run test:e2e:workbench-flow`：通过，5 条浏览器级主流程测试。
- `npx prettier --check src/features/workbench/WorkbenchFlowPanel.vue src/__tests__/features/WorkbenchFlowPanel.test.js e2e/workbench-continuous-edit.spec.js`：通过。
- `git diff --check`：通过，仅有 LF/CRLF 提示。

## 328. 生成层标准入口输出：Generation Entry Standard Output

### 328.1 结构变化

`createThreeValueGenerationBundle()` 新增一等生成入口：

```text
generationEntry
```

该入口也会作为标准输出暴露在：

```text
generationOutputs.generationEntry
generationOutputs.outputs.generationEntry
```

`generationEntry` 聚合 `Action -> Hit -> ThreeValueDelta` 的统一生成合同入口：

```text
sourceKind = azpr-action-hit-three-value-delta-standard-generation-entry
status = action-hit-three-value-delta-standard-generation-entry-ready | action-hit-three-value-delta-standard-generation-entry-empty
generationInput
standardContract
actions
hits
deltas
runtimeInputSource
outputs.generationInput
outputs.standardContract
outputs.actions
outputs.hits
outputs.deltas
outputs.runtimeInputSource
```

`generationOutputs.outputNames` 新增 `generationEntry`，`generationOutputs.outputAliases` 新增：

```text
actionHitThreeValueDeltaGeneration -> generationEntry
```

`createActionHitThreeValueRuntimeInput()` 的标准读取路径优先级调整为：

```text
generationOutputs.outputs.generationEntry.runtimeInputSource
generationOutputs.outputs.generationEntry.standardContract
generationOutputs.outputs.generationEntry.deltas
```

旧的直出路径仍保留为兼容后备：

```text
generationOutputs.outputs.runtimeInputSource
generationOutputs.outputs.standardContract
generationOutputs.outputs.deltas
generationOutputs.runtimeInputSource
generationOutputs.standardContract
generationOutputs.deltas
```

### 328.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只改变运行期生成输出结构和 runtime input 的读取优先级；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 328.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖 `generationEntry` 标准输出、别名和 outputCount = 8。
- `actionHitThreeValueRuntimeInput.test.js` 覆盖 runtime input 优先从 `generationOutputs.outputs.generationEntry.*` 读取。
- `threeValueRuntimeProjection.test.js`、`firstVerticalSliceSimulation.test.js`、`workbenchFlowContractContext.test.js` 和 `workbenchFlowModel.test.js` 覆盖投影、纵切和 Workbench 合同上下文仍保持标准边界。

## 329. 生成层标准入口校验：Generation Entry Contract Validation

### 329.1 结构变化

`generationEntry` 新增运行期合同校验对象：

```text
generationEntry.contractValidation
```

结构为：

```text
schemaVersion = 1
sourceKind = azpr-action-hit-three-value-delta-generation-entry-contract-validation
status = generation-entry-contract-valid | generation-entry-contract-invalid
contractName
topology
outputNames
actionCount
hitCount
deltaCount
checkCount
issueCount
issueKeys
checks[]
valid
applied = false
```

`checks[]` 当前覆盖：

```text
contract-name
topology
output-names
standard-contract-actions-reference
standard-contract-hits-reference
standard-contract-deltas-reference
runtime-input-source-contract-reference
runtime-input-source-deltas-reference
outputs-standard-contract-reference
outputs-actions-reference
outputs-hits-reference
outputs-deltas-reference
summary-action-count
summary-hit-count
summary-delta-count
summary-applied-delta-count
delta-required-fields
deltas-linked-to-actions
deltas-linked-to-hits
deltas-listed-by-hits
```

`generationEntry.status` 在校验失败时会进入：

```text
action-hit-three-value-delta-standard-generation-entry-contract-invalid
```

现有 ready / empty 状态保持不变：

```text
action-hit-three-value-delta-standard-generation-entry-ready
action-hit-three-value-delta-standard-generation-entry-empty
```

新增 summary 字段：

```text
generationEntry.summary.contractValidationStatus
generationEntry.summary.contractValidationIssueCount
generationOutputs.summary.generationEntryContractValidationStatus
generationOutputs.summary.generationEntryContractValidationIssueCount
threeValueGenerationBundle.summary.standardGenerationEntryContractValidationStatus
threeValueGenerationBundle.summary.standardGenerationEntryContractValidationIssueCount
```

`src/simulation/index.js` 新增导出：

```text
validateStandardGenerationEntryContract()
```

### 329.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增运行期生成入口校验边界；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 329.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖有效 `generationEntry` 的合同校验结果。
- `threeValueGenerationBuilder.test.js` 覆盖故意打散 `generationEntry.deltas` 引用时，校验会在 runtime 消费前报告 contract drift。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js`：通过，7 个测试文件、36 条测试。

## 330. 运行时消费生成入口校验：Runtime Generation Entry Validation Boundary

### 330.1 结构变化

`createActionHitThreeValueRuntimeInput()` 的 `generationReadSources.inputs` 从 3 类扩展为 5 类：

```text
generationReadSources.inputs.generationEntry
generationReadSources.inputs.runtimeInputSource
generationReadSources.inputs.standardContract
generationReadSources.inputs.deltas
generationReadSources.inputs.contractValidation
```

标准读取路径新增：

```text
generationOutputs.outputs.generationEntry
generationOutputs.outputs.generationEntry.contractValidation
```

因此标准生成输入满足完整入口时：

```text
generationReadSources.standardOutputNames = [
  generationEntry,
  runtimeInputSource,
  standardContract,
  deltas,
  contractValidation,
]
generationReadSources.standardOutputCount = 5
```

`runtimeInput` 新增字段：

```text
standardGenerationEntrySourceKind
standardGenerationEntryStatus
generationEntryContractValidation
generationEntryContractValidationSourceKind
generationEntryContractValidationStatus
generationEntryContractValidationIssueCount
generationEntryContractValidationValid
```

`runtimeInput.summary` 同步新增：

```text
standardGenerationEntrySourceKind
standardGenerationEntryStatus
generationEntryContractValidationSourceKind
generationEntryContractValidationStatus
generationEntryContractValidationIssueCount
generationEntryContractValidationValid
```

`generationReadSources` 新增：

```text
generationEntryContractValidationStatus
generationEntryContractValidationIssueCount
generationEntryContractValidationValid
generationEntryContractValidationValidState
standardGenerationBoundaryReady
standardGenerationBoundaryReadyState
```

当 `generationEntry.contractValidation.valid = false` 时，runtime input 状态为：

```text
runtime-input-invalid-generation-entry-contract
```

runtime projection summary / runtime output summary 新增：

```text
runtimeInputGenerationStandardBoundaryReady
runtimeInputGenerationEntryContractValidationStatus
runtimeInputGenerationEntryContractValidationIssueCount
runtimeInputGenerationEntryContractValidationValid
runtimeInputGenerationEntryPath
runtimeInputGenerationContractValidationPath
```

Workbench runtime contract boundary 新增：

```text
generationEntryContractValidationStatus
generationEntryContractValidationIssueCount
generationEntryContractValidationValid
generationEntryContractValidationValidState
generationEntrySourcePath
generationContractValidationSourcePath
```

Workbench 的 generation 标准边界现在要求：

```text
generationReadStandardOutputCount >= 5
generationEntryContractValidationValid = true
generationReadUsesLegacyFallback = false
```

### 330.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只改变运行期诊断合同和标准边界判断；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 330.3 验证

- `actionHitThreeValueRuntimeInput.test.js` 覆盖 runtime input 从 5 类标准生成输入读取，并在 `contractValidation.valid = false` 时进入 invalid boundary 状态。
- `threeValueRuntimeProjection.test.js` 和 `firstVerticalSliceSimulation.test.js` 覆盖 runtime projection / runtime output summary 继续传递标准生成入口校验状态。
- `workbenchFlowContractContext.test.js`、`workbenchFlowModel.test.js` 和 `WorkbenchFlowPanel.test.js` 覆盖 Workbench 主流程合同边界仍保持 standard，且标准边界以生成入口校验有效为条件。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js`：通过，6 个测试文件、38 条测试。

## 331. 运行时输出消费边界：Runtime Output Consumer Boundary

### 331.1 结构变化

`createThreeValueRuntimeOutputConsumerView()` 新增：

```text
outputConsumerBoundary
```

结构为：

```text
schemaVersion = 1
sourceKind = azpr-three-value-runtime-output-consumer-boundary
status = runtime-output-consumer-boundary-standard | runtime-output-consumer-boundary-ready-with-fallbacks | runtime-output-consumer-boundary-missing
ready
readyState
standardBoundaryReady
standardBoundaryReadyState
sourcePath
sourceTier
runtimeOutputsSourceKind
runtimeOutputsStatus
outputConsumerContractSourceKind
outputConsumerContractStatus
outputReadSourcesStatus
standardOutputNames
fallbackOutputNames
standardOutputCount
fallbackOutputCount
usesLegacyProjectionFallback
usesLegacyProjectionFallbackState
applied = true
```

标准 runtime output consumer 边界要求：

```text
outputConsumerContract.status contains ready
outputReadSources.standardOutputCount >= 4
outputReadSources.usesLegacyProjectionFallback = false
```

`createThreeValueRuntimeOutputConsumerView().summary` 新增：

```text
outputConsumerBoundaryStatus
outputConsumerBoundaryReady
outputConsumerBoundaryStandardReady
outputConsumerBoundaryUsesLegacyFallback
```

Workbench runtime output context 新增：

```text
outputConsumerBoundaryStatus
outputConsumerBoundaryReady
outputConsumerBoundaryStandardReady
outputConsumerBoundaryUsesLegacyFallback
outputConsumerBoundaryStandardOutputCount
outputConsumerBoundaryFallbackOutputCount
```

Workbench runtime contract boundary 新增：

```text
runtimeOutputConsumerBoundaryStatus
runtimeOutputConsumerBoundaryReady
runtimeOutputConsumerBoundaryReadyState
runtimeOutputConsumerBoundaryStandardReady
runtimeOutputConsumerBoundaryStandardReadyState
runtimeOutputConsumerBoundaryStandardOutputCount
runtimeOutputConsumerBoundaryFallbackOutputCount
```

Workbench 的 runtime output 标准边界现在优先读取：

```text
runtimeOutput.outputConsumerBoundaryStandardReady
```

旧的 `outputReadStandardOutputCount >= 4 && !outputReadUsesLegacyFallback` 保留为兼容后备。

### 331.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只新增运行时输出消费边界和 Workbench 内部合同字段；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值和 UI 文案均不改变。

### 331.3 验证

- `runtimeProjectionPoints.test.js` 覆盖 Workbench runtime output consumer view 从 runtime outputs envelope 生成 `outputConsumerBoundary`，并确认 4 类标准输出全部来自标准边界。
- `workbenchFlowContractContext.test.js` 覆盖 Workbench runtime contract boundary 优先透出 runtime output consumer boundary 状态。
- `workbenchFlowModel.test.js`、`WorkbenchFlowPanel.test.js`、`threeValueRuntimeProjection.test.js` 和 `firstVerticalSliceSimulation.test.js` 覆盖主流程、投影和纵切仍保持 standard runtime output 边界。
- `npm run test -- --run src/__tests__/features/runtimeProjectionPoints.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，6 个测试文件、39 条测试。

## 332. 生成入口聚合校验：Generation Entry Aggregate Validation

### 332.1 结构变化

`generationEntry.contractValidation` 新增聚合一致性校验：

```text
aggregateValidation
```

`aggregateValidation` 结构：

```text
schemaVersion = 1
sourceKind = azpr-action-hit-three-value-delta-generation-entry-aggregate-validation
status = generation-entry-aggregate-valid | generation-entry-aggregate-invalid
actionCount
hitCount
checkCount
issueCount
issueKeys
checks[]
valid
applied = false
```

`generationEntry.contractValidation.checks[]` 新增 4 个检查项：

```text
action-aggregate-delta-counts
hit-aggregate-delta-counts
action-aggregate-layer-fields
hit-aggregate-layer-fields
```

这些检查会从标准 `Action -> Hit -> ThreeValueDelta` 合同中的原始 `deltas` 重新计算 action / hit 两层的 `threeValueDeltaAggregate`：

```text
deltaCount
layerKeys
layers[].deltaCount
layers[].trackKeys
layers[].hpDelta
layers[].toughnessDelta
layers[].energyDelta
```

若 action 或 hit 聚合与底层 deltas 不一致，`contractValidation.status` 会变为：

```text
generation-entry-contract-invalid
```

生成层 summary 新增以下派生字段：

```text
generationEntry.summary.aggregateValidationStatus
generationEntry.summary.aggregateValidationIssueCount
generationOutputs.summary.generationEntryAggregateValidationStatus
generationOutputs.summary.generationEntryAggregateValidationIssueCount
threeValueGenerationBundle.summary.standardGenerationEntryAggregateValidationStatus
threeValueGenerationBundle.summary.standardGenerationEntryAggregateValidationIssueCount
```

### 332.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只增强生成层标准入口的派生合同校验；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值、UI 文案和项目保存结构均不改变。

### 332.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖正常生成入口的 `generation-entry-aggregate-valid` 状态。
- `threeValueGenerationBuilder.test.js` 覆盖篡改 hit aggregate 后，`contractValidation` 在运行时消费前变为 invalid。
- `actionHitThreeValueRuntimeInput.test.js`、`threeValueRuntimeProjection.test.js` 和 `firstVerticalSliceSimulation.test.js` 覆盖运行时输入、投影和纵切仍保持原三值结果。
- `npm run test -- --run src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，4 个测试文件、26 条测试。

## 333. 运行时聚合可信边界：Runtime Aggregate Validation Boundary

### 333.1 结构变化

`createActionHitThreeValueRuntimeInput()` 现在会从 `generationEntry.contractValidation.aggregateValidation` 读取聚合校验，并在 runtime input 顶层透出：

```text
generationEntryAggregateValidation
generationEntryAggregateValidationSourceKind
generationEntryAggregateValidationStatus
generationEntryAggregateValidationIssueCount
generationEntryAggregateValidationValid
```

`runtimeInput.generationReadSources` 新增：

```text
generationEntryAggregateValidationStatus
generationEntryAggregateValidationIssueCount
generationEntryAggregateValidationValid
generationEntryAggregateValidationValidState
standardGenerationAggregateBoundaryReady
standardGenerationAggregateBoundaryReadyState
```

`runtimeInput.summary` 新增：

```text
generationEntryAggregateValidationSourceKind
generationEntryAggregateValidationStatus
generationEntryAggregateValidationIssueCount
generationEntryAggregateValidationValid
```

`threeValueRuntimeProjection.summary`、`runtimeProjection.outputContract.summary` 和 `runtimeOutputs.outputSummary` 新增：

```text
runtimeInputGenerationEntryAggregateValidationStatus
runtimeInputGenerationEntryAggregateValidationIssueCount
runtimeInputGenerationEntryAggregateValidationValid
runtimeInputGenerationAggregateBoundaryReady
runtimeInputGenerationAggregateValidationPath
```

`Workbench` runtime contract context 新增：

```text
runtimeInput.generationAggregateBoundaryReady
runtimeInput.generationEntryAggregateValidationStatus
runtimeInput.generationEntryAggregateValidationIssueCount
runtimeInput.generationEntryAggregateValidationValid
runtimeInput.generationAggregateValidationSourcePath
runtimeContractBoundary.generationAggregateReady
runtimeContractBoundary.generationAggregateReadyState
runtimeContractBoundary.generationEntryAggregateValidationStatus
runtimeContractBoundary.generationEntryAggregateValidationIssueCount
runtimeContractBoundary.generationEntryAggregateValidationValid
runtimeContractBoundary.generationEntryAggregateValidationValidState
runtimeContractBoundary.generationAggregateValidationSourcePath
```

Workbench 标准运行时边界现在要求：

```text
runtimeInput.generationStandardBoundaryReady = true
runtimeInput.generationAggregateBoundaryReady = true
runtimeOutput.outputConsumerBoundaryStandardReady = true
simLog input source connected to applied deltas
```

换句话说，“标准入口有效”和“贡献聚合可信”会被分开记录，但都必须通过，Workbench 才会把运行时合同判定为标准边界。

### 333.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只把生成入口聚合校验继续传递到运行时和 Workbench 合同边界；三值计算结果、公式、倍率、证据字段、运行日志行、曲线数值、UI 文案和项目保存结构均不改变。

### 333.3 验证

- `actionHitThreeValueRuntimeInput.test.js` 覆盖 runtime input 从 generation entry 读取 aggregate validation，并在 aggregate invalid 时降级标准边界。
- `threeValueRuntimeProjection.test.js` 覆盖 runtime projection / output contract / runtime outputs summary 透出 aggregate validation 状态。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切路径的 runtime input 具备 `standardGenerationAggregateBoundaryReady`。
- `workbenchFlowContractContext.test.js` 和 `workbenchFlowModel.test.js` 覆盖 Workbench runtime contract boundary 将 aggregate validation 纳入标准边界。
- `npm run test -- --run src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js src/__tests__/features/workbenchFlowContractContext.test.js src/__tests__/features/workbenchFlowModel.test.js src/__tests__/features/WorkbenchFlowPanel.test.js`：通过，6 个测试文件、39 条测试。

## 334. 生成层可替换数值来源槽位：Generation Value Source Slots

### 334.1 结构变化

标准 `Action -> Hit -> ThreeValueDelta` 生成层新增 `valueSourceSlots`，用于把 HP / 韧性 / 自身能量三条轨道在 `applied / candidate / sampled / placeholder` 四层中的数值来源固定为可替换槽位。

`threeValueGenerationLayer.contract` 新增：

```text
valueSourceSlotContract
```

该合同描述：

```text
name = ThreeValueReplaceableSourceSlot
keyFields = trackKey, layerKey
runtimeEligibleLayerKey = applied
replaceableLayerKeys = candidate, sampled, placeholder
```

`threeValueGenerationLayer`、`standardContract`、`generationEntry`、`generationOutputs` 和 `runtimeInputSource` 新增：

```text
valueSourceSlots
```

`generationOutputs.outputs` 新增标准输出：

```text
outputs.valueSourceSlots
```

因此 `generationOutputs.outputNames` 从：

```text
generationEntry
generationInput
standardContract
actions
hits
deltas
runtimeInputSource
runtimeInput
```

扩展为：

```text
generationEntry
generationInput
standardContract
actions
hits
deltas
valueSourceSlots
runtimeInputSource
runtimeInput
```

每个 `ThreeValueDelta` 新增：

```text
valueField
valueSourceKey
valueSource
```

`valueSource` 结构包含：

```text
key
trackKey
trackLabel
layerKey
layerLabel
valueField
valueUnit
valueSourceKind
valueSourceStatus
sourceIds
confidence
calculatorKey
calculationStatus
runtimeEligible
replaceable
replacementScope
```

`valueSourceSlots[]` 每项包含：

```text
key
trackKey
trackLabel
layerKey
layerLabel
valueField
valueUnit
inputSourceKind
inputStatus
pointCount
deltaCount
appliedDeltaCount
replaceableDeltaCount
sourceKinds
calculatorKeys
confidenceKeys
runtimeEligible
replaceable
replacementPolicy
```

生成层、标准入口、generation outputs 和 runtime input source 的 summary 新增：

```text
valueSourceSlotCount
runtimeValueSourceSlotCount
replaceableValueSourceSlotCount
readyValueSourceSlotCount
```

其中 `readyValueSourceSlotCount` 只在 `threeValueGenerationLayer.summary` 直接记录。

`validateStandardGenerationEntryContract()` 新增引用一致性检查：

```text
standard-contract-value-source-slots-reference
runtime-input-source-value-source-slots-reference
outputs-value-source-slots-reference
```

### 334.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只增强生成层标准入口的可替换来源合同；三值计算结果、公式、倍率、运行时 applied delta 筛选、运行日志行、曲线数值、UI 文案和项目保存结构均不改变。

### 334.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖 `valueSourceSlots` 标准输出、`ThreeValueDelta.valueSource`、以及 generation entry / generation outputs 的 slot 计数。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切路径中 12 个来源槽位、3 个 runtime eligible 槽位、9 个 replaceable 槽位，并确认 `generationOutputs.outputs.valueSourceSlots` 与标准合同同源。
- `actionHitThreeValueRuntimeInput.test.js` 和 `threeValueRuntimeProjection.test.js` 覆盖新增标准输出不改变 runtime applied delta 消费结果。
- `npm run test -- --run src\__tests__\simulation\threeValueGenerationBuilder.test.js`：通过，1 个测试文件、3 条测试。
- `npm run test -- --run src\__tests__\simulation\actionHitThreeValueRuntimeInput.test.js src\__tests__\simulation\threeValueRuntimeProjection.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过，3 个测试文件、24 条测试。
- `npm run test:e2e:workbench-flow`：通过，16 条 `@workbench-main-flow` 主流程回归全部通过。

## 335. 运行时可替换数值来源槽位摘要：Runtime Value Source Slot Summary

### 335.1 字段变化

`threeValueRuntimeInput` 新增标准读取项：

```text
generationReadSources.inputs.valueSourceSlots
```

在新版 generation outputs 中，该项优先读取：

```text
generationOutputs.outputs.generationEntry.valueSourceSlots
```

旧输入或手写测试数据缺少该字段时，可回落到 `runtimeInputSource.valueSourceSlots` 或 `standardContract.valueSourceSlots`，但该项作为可选诊断输入，不会让原本有效的 runtime boundary 失效。

`threeValueRuntimeInput` 新增：

```text
valueSourceSlots
```

`threeValueRuntimeInput.summary`、`threeValueRuntimeProjection.summary`、`runtimeOutputs.summary`、`runtimeOutputs.outputSummary` 和 `runtimeOutputContract.summary` 新增：

```text
valueSourceSlotCount
runtimeValueSourceSlotCount
replaceableValueSourceSlotCount
runtimeInputGenerationValueSourceSlotsPath
runtimeInputGenerationValueSourceSlotsSourceTier
runtimeInputGenerationValueSourceSlotsStandardOutputPresent
```

`runtimeOutputContract.outputs.summary.countFields` 新增：

```text
valueSourceSlotCount
runtimeValueSourceSlotCount
replaceableValueSourceSlotCount
```

`runtimeOutputContract.outputs.summary.sourceFields` 新增：

```text
runtimeInputGenerationValueSourceSlotsPath
runtimeInputGenerationValueSourceSlotsSourceTier
```

### 335.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只把生成层的 `valueSourceSlots` 摘要接入运行时合同；三值计算结果、公式、倍率、applied delta 筛选、运行日志行、曲线数值和 UI 文案均不改变。

### 335.3 验证

- `actionHitThreeValueRuntimeInput.test.js` 覆盖 runtime input 从标准 generation output 读取 `valueSourceSlots`，并把来源 path 与 slot 计数写入 summary。
- `threeValueRuntimeProjection.test.js` 覆盖旧式手写 generation outputs 缺少 `valueSourceSlots` 时不会破坏原本的标准运行时边界。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切路径中 runtime input、runtime projection summary、runtime outputs summary 均透出 12 个来源槽位、3 个 runtime eligible 槽位、9 个 replaceable 槽位。
- `npm run test -- --run src\__tests__\simulation\actionHitThreeValueRuntimeInput.test.js src\__tests__\simulation\threeValueRuntimeProjection.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过，3 个测试文件、24 条测试。

## 336. Workbench 来源槽位摘要消费：Workbench Value Source Slot Summary Context

### 336.1 字段变化

`createWorkbenchFlowContractContext()` 的 `runtimeInput` 新增只读摘要字段：

```text
valueSourceSlotCount
runtimeValueSourceSlotCount
replaceableValueSourceSlotCount
generationValueSourceSlotsSourcePath
generationValueSourceSlotsSourceTier
generationValueSourceSlotsStandardOutputPresent
```

这些字段优先来自 `runtimeInput.summary` 和 `runtimeInput.generationReadSources.inputs.valueSourceSlots`，并以 `runtimeProjection.summary` 作为兼容回退。

`createWorkbenchFlowContractContext()` 的 `runtimeOutput` 新增只读摘要字段：

```text
valueSourceSlotCount
runtimeValueSourceSlotCount
replaceableValueSourceSlotCount
valueSourceSlotsSourcePath
valueSourceSlotsSourceTier
valueSourceSlotsStandardOutputPresent
```

这些字段优先来自 `runtimeOutputs.outputSummary`，并以 `runtimeProjection.summary` 作为兼容回退。

`runtimeContractBoundary` 和 `createWorkbenchRuntimeOutputConsistencyView()` 同步透出上述 Workbench 只读字段，供 UI 主流程和诊断视图消费 runtime 边界摘要。

### 336.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只改变 Workbench 对 runtime summary / output summary 的只读消费边界；三值计算结果、公式、倍率、applied delta 筛选、运行日志行、曲线数值和 UI 文案均不改变。

### 336.3 验证

- `workbenchFlowContractContext.test.js` 覆盖 runtime input、runtime output 和 contract boundary 从 runtime summary / generation read sources 读取来源槽位摘要。
- `workbenchFlowModel.test.js` 覆盖 runtime output consistency view 继续透出来源槽位摘要，供 Workbench 后续诊断消费。
- `npm run test -- --run src\__tests__\features\workbenchFlowContractContext.test.js src\__tests__\features\workbenchFlowModel.test.js`：通过，2 个测试文件、11 条测试。

## 337. 生成层标准输出边界：Generation Standard Output Boundary

### 337.1 字段变化

`createThreeValueGenerationBundle()` 产出的 `generationOutputs` 新增只读边界对象：

```text
generationOutputs.standardOutputBoundary
generationOutputs.outputBoundary
```

其中 `outputBoundary` 是 `standardOutputBoundary` 的别名，不新增额外数据源。边界对象用于固定 `Action -> Hit -> ThreeValueDelta` 标准生成入口，核心字段包括：

```text
sourceKind = azpr-action-hit-three-value-generation-output-boundary
status
ready
entryPath
runtimeInputSourcePath
standardContractPath
deltasPath
valueSourceSlotsPath
contractValidationPath
aggregateValidationPath
standardOutputNames
standardOutputCount
issueCount
issueKeys
checks[]
usesLegacyFallback
```

`generationOutputs.summary` / `generationOutputs.outputSummary` 新增：

```text
generationOutputBoundaryStatus
generationOutputBoundaryReady
generationOutputBoundaryPath
generationOutputBoundaryEntryPath
generationOutputBoundaryRuntimeInputSourcePath
generationOutputBoundaryStandardContractPath
generationOutputBoundaryDeltasPath
generationOutputBoundaryValueSourceSlotsPath
generationOutputBoundaryContractValidationPath
generationOutputBoundaryStandardOutputCount
generationOutputBoundaryIssueCount
```

`threeValueGenerationBundle.summary` 新增：

```text
generationOutputBoundaryStatus
generationOutputBoundaryReady
generationOutputBoundaryIssueCount
```

`threeValueRuntimeInput` 顶层与 `summary` 新增同名只读字段：

```text
generationOutputBoundary
generationOutputBoundarySourceKind
generationOutputBoundaryStatus
generationOutputBoundaryReady
generationOutputBoundaryPath
generationOutputBoundaryEntryPath
generationOutputBoundaryRuntimeInputSourcePath
generationOutputBoundaryStandardContractPath
generationOutputBoundaryDeltasPath
generationOutputBoundaryValueSourceSlotsPath
generationOutputBoundaryContractValidationPath
generationOutputBoundaryStandardOutputCount
generationOutputBoundaryIssueCount
```

`threeValueRuntimeInput.generationReadSources` 新增：

```text
generationOutputBoundaryStatus
generationOutputBoundaryReady
generationOutputBoundaryReadyState
generationOutputBoundaryPath
generationOutputBoundaryEntryPath
generationOutputBoundaryRuntimeInputSourcePath
generationOutputBoundaryStandardContractPath
generationOutputBoundaryDeltasPath
generationOutputBoundaryValueSourceSlotsPath
generationOutputBoundaryContractValidationPath
generationOutputBoundaryStandardOutputCount
generationOutputBoundaryIssueCount
```

`threeValueRuntimeProjection.summary` / `runtimeOutputs.summary` 继续透出为：

```text
runtimeInputGenerationOutputBoundaryStatus
runtimeInputGenerationOutputBoundaryReady
runtimeInputGenerationOutputBoundaryPath
runtimeInputGenerationOutputBoundaryEntryPath
runtimeInputGenerationOutputBoundaryRuntimeInputSourcePath
runtimeInputGenerationOutputBoundaryStandardContractPath
runtimeInputGenerationOutputBoundaryDeltasPath
runtimeInputGenerationOutputBoundaryValueSourceSlotsPath
runtimeInputGenerationOutputBoundaryContractValidationPath
runtimeInputGenerationOutputBoundaryStandardOutputCount
runtimeInputGenerationOutputBoundaryIssueCount
```

### 337.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只让生成层标准入口、runtime input 和 projection summary 可明确报告同一条 `generationOutputs.outputs.generationEntry -> runtimeInputSource -> standardContract/deltas/valueSourceSlots` 边界；三值计算结果、公式、倍率、applied delta 筛选、运行日志行、曲线数值和 UI 文案均不改变。

### 337.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖 `standardOutputBoundary` ready 状态、标准 path、引用自检和 `outputBoundary` 别名。
- `actionHitThreeValueRuntimeInput.test.js` 覆盖 runtime input 从 `generationOutputs.standardOutputBoundary` 读取边界摘要，并继续确认不使用旧回退。
- `threeValueRuntimeProjection.test.js` 覆盖 runtime projection 保持标准 generation outputs 消费路径。
- `firstVerticalSliceSimulation.test.js` 覆盖真实纵切路径中 generation outputs、generation bundle summary 和 runtime summary 均透出标准输出边界。
- `npm run test -- --run src\__tests__\simulation\threeValueGenerationBuilder.test.js src\__tests__\simulation\actionHitThreeValueRuntimeInput.test.js src\__tests__\simulation\threeValueRuntimeProjection.test.js src\__tests__\simulation\firstVerticalSliceSimulation.test.js`：通过，4 个测试文件、27 条测试。

## 338. 运行时与 Workbench 标准生成边界消费：Runtime Generation Boundary Consumption

### 338.1 字段变化

`runtimeOutputs.outputSummary` 现在直接透出 runtime projection summary 中的生成边界字段：

```text
runtimeInputGenerationOutputBoundaryStatus
runtimeInputGenerationOutputBoundaryReady
runtimeInputGenerationOutputBoundaryPath
runtimeInputGenerationOutputBoundaryEntryPath
runtimeInputGenerationOutputBoundaryRuntimeInputSourcePath
runtimeInputGenerationOutputBoundaryStandardContractPath
runtimeInputGenerationOutputBoundaryDeltasPath
runtimeInputGenerationOutputBoundaryValueSourceSlotsPath
runtimeInputGenerationOutputBoundaryContractValidationPath
runtimeInputGenerationOutputBoundaryStandardOutputCount
runtimeInputGenerationOutputBoundaryIssueCount
```

`runtimeOutputContract.outputs.summary.countFields` 新增：

```text
runtimeInputGenerationOutputBoundaryStandardOutputCount
runtimeInputGenerationOutputBoundaryIssueCount
```

`runtimeOutputContract.outputs.summary.sourceFields` 新增：

```text
runtimeInputGenerationOutputBoundaryStatus
runtimeInputGenerationOutputBoundaryPath
runtimeInputGenerationOutputBoundaryEntryPath
runtimeInputGenerationOutputBoundaryRuntimeInputSourcePath
runtimeInputGenerationOutputBoundaryStandardContractPath
runtimeInputGenerationOutputBoundaryDeltasPath
runtimeInputGenerationOutputBoundaryValueSourceSlotsPath
runtimeInputGenerationOutputBoundaryContractValidationPath
```

`createThreeValueRuntimeOutputConsumerContract().summary` 新增同名字段，用于 runtime output consumer view 的标准输出摘要。

`createWorkbenchFlowContractContext()` 的 `runtimeInput` 新增只读字段：

```text
generationOutputBoundaryStatus
generationOutputBoundaryReady
generationOutputBoundaryPath
generationOutputBoundaryEntryPath
generationOutputBoundaryRuntimeInputSourcePath
generationOutputBoundaryStandardContractPath
generationOutputBoundaryDeltasPath
generationOutputBoundaryValueSourceSlotsPath
generationOutputBoundaryContractValidationPath
generationOutputBoundaryStandardOutputCount
generationOutputBoundaryIssueCount
```

`createWorkbenchFlowContractContext()` 的 `runtimeOutput` 和 `runtimeContractBoundary` 新增同名只读字段。`runtimeContractBoundary.standardBoundaryReady` 在存在 generation output boundary 时会要求该 boundary ready；旧 runtime summary 没有该字段时仍按原兼容逻辑判断。

`createWorkbenchRuntimeOutputConsistencyView()` 新增：

```text
runtimeContractGenerationOutputBoundaryStatus
runtimeContractGenerationOutputBoundaryReady
runtimeContractGenerationOutputBoundaryReadyState
runtimeContractGenerationOutputBoundaryPath
runtimeContractGenerationOutputBoundaryEntryPath
runtimeContractGenerationOutputBoundaryRuntimeInputSourcePath
runtimeContractGenerationOutputBoundaryStandardContractPath
runtimeContractGenerationOutputBoundaryDeltasPath
runtimeContractGenerationOutputBoundaryValueSourceSlotsPath
runtimeContractGenerationOutputBoundaryContractValidationPath
runtimeContractGenerationOutputBoundaryStandardOutputCount
runtimeContractGenerationOutputBoundaryIssueCount
```

### 338.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只让 runtime output 与 Workbench contract context 消费上一阶段生成的标准输出边界摘要；三值计算结果、公式、倍率、applied delta 筛选、运行日志行、曲线数值和 UI 文案均不改变。

### 338.3 验证

- `workbenchFlowContractContext.test.js` 覆盖 runtime input、runtime output 和 Workbench runtime contract boundary 对 generation output boundary 的消费。
- `workbenchFlowModel.test.js` 覆盖 runtime output consistency view 继续透出 generation output boundary。
- `threeValueRuntimeProjection.test.js` 覆盖 runtime projection / runtime outputs 标准摘要仍可正常构建。
- `npm run test -- --run src\__tests__\features\workbenchFlowContractContext.test.js src\__tests__\features\workbenchFlowModel.test.js src\__tests__\simulation\threeValueRuntimeProjection.test.js`：通过，3 个测试文件、17 条测试。

## 339. 生成层标准入口边界：Generation Entry Boundary

### 339.1 字段变化

`generationEntry` 新增标准入口边界摘要：

```text
generationEntry.standardEntryBoundary
generationEntry.entryBoundary
```

其中 `entryBoundary` 是 `standardEntryBoundary` 的别名。边界对象用于固定 `Action -> Hit -> ThreeValueDelta` 标准入口本体的输入输出合同，核心字段包括：

```text
sourceKind = azpr-action-hit-three-value-delta-standard-generation-entry-boundary
status = standard-generation-entry-boundary-ready | standard-generation-entry-boundary-invalid
entryPath
generationInputPath
standardContractPath
actionsPath
hitsPath
deltasPath
valueSourceSlotsPath
runtimeInputSourcePath
contractValidationPath
aggregateValidationPath
standardOutputNames
standardOutputCount
checkCount
issueCount
issueKeys
checks
ready
```

`generationEntry.summary` 新增：

```text
entryBoundaryStatus
entryBoundaryReady
entryBoundaryIssueCount
```

`generationOutputs.summary` 新增：

```text
generationEntryBoundaryStatus
generationEntryBoundaryReady
generationEntryBoundaryIssueCount
```

`threeValueGenerationBundle.summary` 新增：

```text
standardGenerationEntryBoundaryStatus
standardGenerationEntryBoundaryReady
standardGenerationEntryBoundaryIssueCount
```

### 339.2 保存与迁移

不新增草稿字段，不改变 `workbench-draft:v1` schema，不需要数据迁移。

本阶段只让生成层标准入口本体可直接报告 `generationInput -> standardContract/actions/hits/deltas/valueSourceSlots -> runtimeInputSource -> contractValidation` 是否完整且引用一致；三值计算结果、公式、倍率、applied delta 筛选、运行日志行、曲线数值和 UI 文案均不改变。

### 339.3 验证

- `threeValueGenerationBuilder.test.js` 覆盖 `standardEntryBoundary` ready 状态、标准 path、引用自检和 `entryBoundary` 别名。
- `threeValueGenerationBuilder.test.js` 覆盖 bundle summary、generation entry summary 和 generation outputs summary 均透出标准入口边界状态。
- `npm run test -- src/__tests__/simulation/threeValueGenerationBuilder.test.js src/__tests__/simulation/actionHitThreeValueDeltaGeneration.test.js src/__tests__/simulation/actionHitThreeValueRuntimeInput.test.js src/__tests__/simulation/threeValueRuntimeProjection.test.js src/__tests__/simulation/firstVerticalSliceSimulation.test.js`：通过，5 个测试文件、28 条测试。
- `npx prettier --check src/simulation/generation/threeValueGenerationBuilder.js src/__tests__/simulation/threeValueGenerationBuilder.test.js PROJECT_MANUAL.md`：通过。

## 340. Workbench JSON 项目文件：Workbench Project File

### 340.1 字段变化

`src/domain/workbenchDraftStorage.js` 新增 Workbench 项目文件导出/导入 helper：

```text
WORKBENCH_PROJECT_FILE_TYPE = workbench-project
WORKBENCH_PROJECT_FILE_EXTENSION = promilia-workbench.json
createWorkbenchProjectFileSnapshot()
serializeWorkbenchProjectFile()
parseWorkbenchProjectFile()
createWorkbenchProjectFileName()
```

Workbench JSON 项目文件复用 `workbench-draft:v1` 的主体结构：

```text
schemaVersion = 1
game = azur-promilia
type = workbench-project
exportedAt
savedAt
selection
enemyConfig
segmentSplitOptions
actionDrafts
selectedActionId
```

导入时会把 `workbench-project` 规范化为现有 `workbench-draft` 快照；同时兼容导入旧的 `type = workbench-draft` 文件。

### 340.2 保存与迁移

不改变 `workbench-draft:v1` localStorage schema，不需要迁移现有草稿。

Workbench 导入 JSON 后会复用 `saveWorkbenchDraft()` 写回当前草稿，以保证导入后刷新页面仍能恢复同一项目。

### 340.3 验证

- `workbenchDraftStorage.test.js` 覆盖 `workbench-project` 文件序列化、导入为 draft、旧 `workbench-draft` 文件兼容和文件名生成。
- `workbench-continuous-edit.spec.js` 覆盖真实浏览器导出 JSON、重置、从文件导入、恢复敌人配置/动作轴/当前选中动作，并重新运行模拟。

## 341. Workbench 项目分享码：Workbench Project Share Code

### 341.1 字段变化

`src/domain/workbenchDraftStorage.js` 新增 Workbench 项目分享 helper：

```text
WORKBENCH_PROJECT_SHARE_PARAM = workbenchProject
createWorkbenchProjectShareCode()
parseWorkbenchProjectShareCode()
```

分享码内容为 `workbench-project` JSON 文件快照的 base64url 编码结果，不新增独立项目
schema。

Workbench 分享 URL 使用 hash route query：

```text
#/workbench?workbenchProject=<base64url workbench-project snapshot>
```

### 341.2 保存与迁移

不改变 `workbench-draft:v1` localStorage schema，不需要迁移现有草稿。

打开分享链接后会把分享码解析为 `workbench-draft` 快照，并复用
`saveWorkbenchDraft()` 写回当前草稿；URL 中的 `workbenchProject` 参数会在成功导入后移除。

### 341.3 验证

- `workbenchDraftStorage.test.js` 覆盖分享码 round-trip 和非法分享码拒绝。
- `workbench-continuous-edit.spec.js` 覆盖真实浏览器生成分享链接、重置、从 URL 恢复项目并重新运行模拟。

## 342. Workbench v2 参战角色配置：Actor Config And Loadout

### 342.1 草稿字段

`workbench-draft` / `workbench-project` 从 `schemaVersion = 1` 升级为 `schemaVersion = 2`，新增：

```text
actorConfigs[]
  characterId
  level
  loadout
    kiboId
    equipment.weapon
    equipment.top
    equipment.bottom
    equipment.earring
    equipment.ring
    soulessenceId
```

`actorConfigs` 始终按当前主角色、次角色规范化为两个配置项。培养项 ID 来自本地生成的 `kibos.json`、`equipment.json` 和 `soulessences.json`；装备 ID 同时校验槽位类型。

### 342.2 项目与运行时边界

`createWorkbenchProject()` 把 `actorConfigs` 投影到 `actors[].level`、`actors[].loadout` 和 `project.loadouts`。编译后的 scenario 保留这些字段，但当前三值 calculator 不读取培养项；项目 metadata 使用 `loadoutCalculationStatus = project-config-only` 固定该边界。

角色、敌人和角色数值面板继续参与当前模拟。奇波、装备和魂灵当前属于可保存、可分享、可追溯的项目配置，不改变现有 HP、韧性和自身能量结果。

### 342.3 迁移

- 当前 localStorage key 为 `promilia-axis-tool:workbench-draft:v2`。
- 读取仍兼容 `promilia-axis-tool:workbench-draft:v1`、v1 JSON 项目和 v1 分享快照；缺少 `actorConfigs` 时按当前两名角色补空 loadout。
- 重置草稿会同时清理 v2 和旧 v1 key。

### 342.4 验证

- `workbenchProjectFactory.test.js` 覆盖真实 AzPr 培养项投影、双角色规范化和装备槽位错误。
- `workbenchDraftStorage.test.js` 覆盖 v2 round-trip、v1 文件/本地草稿迁移和双 key 清理。
- `Workbench.test.js` 与 Workbench E2E 覆盖培养配置保存、导出、重置和导入恢复。

## 343. Workbench v3 敌人韧性基线：Enemy Toughness Baseline

### 343.1 数据源与项目字段

Workbench 敌人访问层从早期 `workbench-seed.json` 裁剪列表切到完整 `enemies.json` 生成表。当前生成表 208 个敌人中，198 个存在有效 `WEAKNESS_POINT_MAX`，其余敌人保持缺失状态。

`createEnemyFromData()` 新增项目配置字段：

```text
enemy.toughnessMultiplier
enemy.initialToughnessRatio
```

编译后的 scenario 新增：

```text
enemy.stats.maxToughness
enemy.stats.initialToughness
enemy.toughness
  sourceKind = azpr-enemy-WEAKNESS_POINT_MAX
  sourceStatus
  sourcePath
  baseMax
  maxMultiplier
  initialRatio
  maxValue
  initialValue
  applied
```

计算关系仅用于状态基线：

```text
maxToughness = WEAKNESS_POINT_MAX * toughnessMultiplier
initialToughness = maxToughness * initialToughnessRatio
remainingToughness = max(0, initialToughness - appliedToughnessDelta)
```

这不确认或改变 `appliedToughnessDelta` 的生成公式。

### 343.2 草稿迁移

`workbench-draft` / `workbench-project` 升级为 `schemaVersion = 3`，`enemyConfig` 新增：

```text
toughnessMultiplier
initialToughnessRatio
```

- 当前 localStorage key 为 `promilia-axis-tool:workbench-draft:v3`。
- 读取兼容 v1、v2 本地草稿、JSON 项目和分享快照；旧快照缺少字段时迁移为 `1` 和 `1`。
- 重置草稿同时清理 v3、v2 和 v1 key。

### 343.3 运行时状态

有真实表值时，韧性 baseline status 为 `baseline-derived-from-scenario-enemy-WEAKNESS_POINT_MAX`，runtime state metric 输出 `initialValue`、`maxValue`、`currentValue` 和 `remainingValue`。缺少表值时使用 `baseline-pending-missing-WEAKNESS_POINT_MAX`，状态值保持 `null`。

### 343.4 验证

- `workbenchProjectFactory.test.js` 覆盖真实表值与项目配置编译。
- `threeValueRuntimeProjection.test.js` 覆盖韧性 delta 扣减后的剩余状态。
- `workbenchDraftStorage.test.js` 覆盖 v1/v2 到 v3 迁移。
- `Workbench.test.js` 与 Workbench E2E 覆盖用户编辑、保存、导出、重置和导入恢复。

## 344. Workbench v4 敌人元素伤害减免配置：Enemy Element Defense Config

### 344.1 数据源与映射

Workbench 元素访问层切到完整 `elements.json` 生成表。敌人 `baseAttributes` 中以下 10 项按元素 ID 映射：

```text
0  NORMAL_DEFENSE
1  FIRE_DEFENSE
2  WIND_DEFENSE
3  EARTH_DEFENSE
4  WOOD_DEFENSE
5  ICE_DEFENSE
6  WATER_DEFENSE
7  ELEC_DEFENSE
8  LIGHT_DEFENSE
9  DARK_DEFENSE
```

当前 `enemies.json` 的 208 个敌人中，198 个具有完整字段，10 个缺失；当前可见实际表值均为 `0`。字段标记为 `isRatio`，Workbench 以百分比编辑，项目内部继续保存原始比例值。

### 344.2 项目与编译结构

`enemyConfig` 和项目敌人新增：

```text
elementDefenseOverrides
  [attributeKey]: ratioValue
```

未覆盖的 key 不写入对象。编译后的 scenario 新增：

```text
enemy.elementDefenses[]
  elementId
  elementName
  elementAbbrName
  color
  attributeId
  attributeKey
  attributeName
  isRatio
  baseValue
  overrideValue
  effectiveValue
  sourceStatus
  appliedToDamage = false

enemy.elementDefenseConfig
  sourceKind = azpr-enemy-element-defense-base-attributes
  sourceStatus
  sourcePath
  overrideCount
  formulaStatus = project-config-only
  appliedToDamage = false
```

`effectiveValue = overrideValue ?? baseValue`。当前 damage calculator 不读取 `effectiveValue`；元素绑定、抗性公式和计算顺序留给 P3 adapter，P2-C 不改变三值结果。

### 344.3 草稿迁移

`workbench-draft` / `workbench-project` 升级为 `schemaVersion = 4`：

- 当前 localStorage key 为 `promilia-axis-tool:workbench-draft:v4`。
- 读取兼容 v1、v2、v3 本地草稿、JSON 项目和分享快照；缺少字段时迁移为空对象。
- 重置草稿同时清理 v4、v3、v2 和 v1 key。

### 344.4 验证

- `projectSchema.test.js` 覆盖非法 key 和非有限值拒绝。
- `workbenchProjectFactory.test.js` 覆盖实际表值、项目覆盖值、有效值和公式未应用边界。
- `workbenchDraftStorage.test.js` 覆盖 v3 到 v4 迁移以及 JSON/分享 round-trip。
- `Workbench.test.js` 与 Workbench E2E 覆盖显示、编辑、保存、导出、重置和导入恢复。

## 345. Workbench v5 项目队伍槽位：Project Team Slots

### 345.1 草稿与项目字段

`workbench-draft` / `workbench-project` 升级为 `schemaVersion = 5`，新增：

```text
teamSlots[]
  slotId
  position
  characterId
```

当前固定提供两个稳定槽位：

```text
team-slot-1 / position 0
team-slot-2 / position 1
```

`selection.characterId` 和 `selection.secondaryCharacterId` 继续输出，作为旧 Workbench 代码与 v1-v4 快照的兼容镜像；v5 规范化时由 `teamSlots` 决定这两个值，不再把 selection 作为队伍事实标准。

内部项目新增：

```text
project.team.slots[]
  slotId
  position
  characterId
```

编译场景新增：

```text
scenario.team.slots[]
  slotId
  position
  characterId
  actorId
  actorName
```

项目校验要求槽位 ID 唯一、角色 ID 唯一、每个槽位角色存在对应 actor，并且槽位数与 actor 数一致。

### 345.2 编辑行为

- 槽位替换：该槽位原角色的技能、资源和切换动作改绑到新角色，并按新角色技能表规范化；旧角色培养配置不会错误转移给新角色。
- 槽位互换：选择另一槽位当前角色时交换两个槽位；动作按槽位同步互换角色归属，角色培养配置继续跟随角色本身。
- 槽位变化进入 Workbench 撤销/重做历史，并随草稿、JSON 项目和分享链接持久化。

### 345.3 迁移

- 当前 localStorage key 为 `promilia-axis-tool:workbench-draft:v5`。
- v1-v4 快照缺少 `teamSlots` 时，从兼容 selection 的两个角色 ID 生成稳定槽位。
- 重置草稿同时清理 v5、v4、v3、v2 和 v1 key。

### 345.4 验证

- `projectSchema.test.js` 覆盖槽位角色缺少对应 actor 的拒绝路径。
- `workbenchProjectFactory.test.js` 覆盖槽位唯一化、项目 team 与编译场景 team 投影。
- `workbenchDraftStorage.test.js` 覆盖 v4 到 v5 迁移以及 JSON/分享 round-trip。
- `Workbench.test.js` 覆盖槽位互换、动作重绑定和草稿保存。
- Workbench E2E 覆盖替换队员、导出、重置、导入恢复和重新运行模拟。

## 346. 标准三值机制上下文：AzPrThreeValueMechanismContext

### 346.1 合同结构

`ThreeValueDelta` 与 calculator result 新增同一份 `mechanismContext`：

```text
mechanismContext
  schemaVersion = 1
  contractName = AzPrThreeValueMechanismContext
  sourceKind
  status
  ready
  formulaStatus
  action
    actionId
    actionType
    skillId
    actorId
    targetId
  hit
    hitKey
    hitIndex
    hitSkillId
    frameIndex
    timeMs
    elementConfigIds[]
  timing
    source
    needsTimingData
    accuracy
    animationTimeMs
    pointFrameSource
  sourceActor
    actorId
    characterId
    teamSlotId
    teamPosition
    level
    stats
    statsSource
    energy
  targetEnemy
    targetId
    enemyId
    level
    stats
    toughness
    elementDefenses[]
    elementDefenseFormulaStatus
  ownership
    valueTargetKind
    valueTargetId
    energyOwnerActorId
    targetEnemyId
  sourcePaths
```

`sourceActor.stats` 只投影 calculator 需要的角色面板字段；`targetEnemy.stats`、`toughness` 和 `elementDefenses` 来自编译后的 scenario。角色当前/初始 SP 在 P3-A 保持 `null`，状态为 `initial-current-sp-baseline-pending`，由后续运行时状态阶段补齐。

### 346.2 生成与运行时传递

- 标准生成合同与 calculator 合同升级为 v2。
- generation layer 为每个 delta 创建机制上下文，并把同一对象传给 calculator adapter。
- generation builder 新增 `delta-mechanism-context-contract` 校验，要求合同名正确，且 delta 与 calculator 引用同一上下文对象。
- runtime input 和 runtime projection 原样携带上下文，并在 summary 统计 ready/missing 数量与状态。
- 缺少来源角色或目标敌人时输出缺失状态，不伪造机制输入。

### 346.3 计算边界

本结构只统一公式输入来源、作用对象与时序元数据。P3-A 不改变现有 HP、韧性、自身能量 delta，也不应用敌人元素减免或未确认的防御公式；calculator 继续标记为可替换。

### 346.4 验证

- generation layer 测试覆盖完整/缺失机制上下文与合同 v2 摘要。
- first vertical slice 测试覆盖角色面板、敌人防御、元素减免、韧性基线和三值所有权。
- runtime input/projection 测试覆盖上下文从 generation 到 runtime 的无损传递。
- generation builder 校验保证 calculator 不使用另一份复制或临时上下文。

## 347. 运行时三值状态快照：AzPrThreeValueRuntimeStateSnapshot

### 347.1 快照结构

每个 runtime applied delta 生成一个状态快照：

```text
stateSnapshot
  schemaVersion = 1
  contractName = AzPrThreeValueRuntimeStateSnapshot
  sourceDeltaId
  runtimeSequenceIndex
  actionId
  hitKey
  frameIndex
  timeMs
  trackKey
  primaryMetricKey
  changedMetricKeys[]
  energyOwnerActorId
  targetEnemyId
  mechanismContextStatus
  baselineConfirmed
  before
    enemyHp
    enemyToughness
    selfEnergy
  delta
    enemyHp
    enemyToughness
    selfEnergy
  after
    enemyHp
    enemyToughness
    selfEnergy
```

`before` / `after` 的每项状态包含：

```text
actorId
initialValue
maxValue
currentValue
rawCurrentValue
cumulativeDelta
overrunValue
baselineConfirmed
baselineStatus
```

HP 与韧性按 decrease 方向推进并在 `currentValue` 下限裁剪到 `0`，`rawCurrentValue` / `overrunValue` 保留溢出信息；SP 按 increase 方向推进。该方向只描述已有 delta 如何作用于状态，不改变 delta 的生成公式。

### 347.2 baseline 与所有权

- 敌人 HP baseline 继续来自 `scenario.enemy.stats.maxHp * hpMultiplier`。
- 敌人韧性 baseline 继续来自 `scenario.enemy.stats.initialToughness` 与 P2-B 韧性配置。
- 每个角色建立独立 SP state；初始值读取 scenario actor 已有的 `initialSp` / `initialEnergy` / resource state，最大值读取 `MAXSP`。
- 能量所有者优先读取 `mechanismContext.ownership.energyOwnerActorId`，再兼容旧 delta 的 `actorId`。
- 初始 SP 缺失时，绝对 `currentValue` 保持 `null`，但 `cumulativeDelta` 继续累计，状态为 pending。

### 347.3 runtime 输出关系

```text
runtimeProjection.runtimeStateSnapshots
runtimeOutputs.stateSnapshots
stateCurves.snapshots
```

以上三处引用同一快照集合；`runtimeOutputs.stateSnapshots` 是 `stateCurves.snapshots` 的别名，不增加 canonical runtime output 数量。每条 sim log、敌人曲线点和角色资源曲线点的 `stateSnapshot` 都引用对应 `sourceDeltaId` 的同一对象。

summary 新增：

```text
stateSnapshotCount
stateSnapshotReadyCount
stateSnapshotPendingBaselineCount
```

输出一致性检查会验证日志和曲线没有复制、错配或遗漏快照。

### 347.4 验证

- runtime projection 测试覆盖敌人 HP/韧性逐条推进、两名角色 SP 独立累计与最终 summary。
- pending SP baseline 测试覆盖 `currentValue = null` 时仍保留累计 delta。
- output consistency 测试覆盖 sim log、敌人曲线和资源曲线共享同一快照引用。
- Workbench 全量单元测试、构建和浏览器主流程保持通过，现有三值结果不变。

## 348. 运行时 calculator 调用：ThreeValueRuntimeCalculatorInvocation

### 348.1 调用合同

每个 runtime applied delta 在状态推进前新增一次调用：

```text
runtimeCalculatorInvocation
  schemaVersion = 1
  contractName = ThreeValueRuntimeCalculatorInvocation
  status
  sourceDeltaId
  trackKey
  outputField
  adapter
    key
    version
    sourceKind
    custom
    replaceable
  input
    sourceDeltaId
    trackKey
    outputField
    generatedDelta
      delta
      hpDelta
      toughnessDelta
      energyDelta
    mechanismContext
    stateBefore
    sourceCalculatorResult
    sourceDelta
  output
    delta
    hpDelta
    toughnessDelta
    energyDelta
    status
    sourceKind
    sourceCalculationStatus
    fallbackReason
  validation
  changed
  preservesGeneratedDelta
  fallbackReason
```

`input.mechanismContext` 与 generation delta 的 P3-A 上下文保持同一引用；`input.stateBefore` 与对应 P3-B snapshot 的 `before` 保持同一引用。adapter 因此可以在不读取 UI 的情况下获得来源、目标和当前运行时状态。

### 348.2 默认与替换行为

- 默认 adapter 按 track 使用透传模式，output 与 generation delta 相同。
- `createThreeValueRuntimeProjection` 可通过 `runtimeCalculatorAdapters[trackKey]` 注入函数或带 `calculate` 的 adapter 定义。
- adapter 只能替换当前 track 对应的 delta 字段；generation input 保持不变。
- 非有限输出或 adapter 异常会回退到 generation delta，并记录 `runtime-calculator-invocation-ready-with-fallback`。

runtime 新增：

```text
runtimeProjection.runtimeAppliedDeltas[]
  runtimeCalculatorInvocation
  runtimeCalculatorAdapterKey
  runtimeCalculatorInvocationStatus
  runtimeCalculationChanged
```

### 348.3 输出传递与摘要

同一 invocation 引用进入：

```text
stateSnapshot.runtimeCalculatorInvocation
simLog[].runtimeCalculatorInvocation
enemyStateCurve.points[].runtimeCalculatorInvocation
resourceCurves.curvesByActor[].points[].runtimeCalculatorInvocation
```

summary 新增 invocation 总数、透传数、替换数、fallback 数、自定义 adapter 调用数、adapter keys 和状态集合。output consistency 验证日志、曲线点与快照没有复制或错配 invocation。

### 348.4 计算边界

P3-C 只建立 runtime 公式调用和替换边界。默认 adapter 不改变 HP、韧性或自身能量值；测试 adapter 仅用于证明状态感知替换能力，不进入生产默认配置。

### 348.5 验证

- 独立 invocation 测试覆盖默认透传、非法输出回退和异常回退。
- runtime projection 测试覆盖自定义 HP adapter 读取敌人变更前 HP、替换 runtime delta 并保持 generation delta 不变。
- 日志、状态曲线、资源曲线和 summary 测试覆盖 invocation 引用与数量一致性。

## 349. Workbench v6 角色初始 SP：Actor Initial SP

### 349.1 项目字段

Workbench actor config 新增可空字段：

```text
actorConfigs[]
  characterId
  level
  initialSp = number | null
  loadout
```

该值投影到：

```text
project.actors[].initialSp
scenario.actors[].initialSp
mechanismContext.sourceActor.energy.initialValue
runtimeStateSnapshots.baseline.selfEnergyByActor[].baseline.initialValue
```

`initialSp = null` 表示项目没有确认初始 SP；系统不会自动写入 `0`。有限数值按角色 `baseAttributes[MAXSP]` 限制在 `0..MAXSP`，project schema 同时拒绝绕过 Workbench 规范化写入的非法值。

### 349.2 机制上下文与 runtime

已配置时，P3-A energy context 输出：

```text
initialValue = actor.initialSp
currentValue = null
status = initial-sp-project-configured-runtime-current-pending
```

`currentValue` 不在 generation context 中冒充运行时状态；实际逐命中当前值继续来自 P3-B `stateSnapshot.before/after.selfEnergy`。runtime baseline 状态为 `baseline-derived-from-scenario-actor-self-energy`，并按角色独立推进。

### 349.3 Workbench 与持久化

- `TeamLoadoutPanel` 为每个参战角色提供初始 SP 数值输入，使用 scenario actor 的 `stats.maxSp` 作为上限。
- 修改进入 Workbench 历史，可撤销/重做。
- `workbench-draft` / `workbench-project` 升级为 `schemaVersion = 6`。
- 当前 localStorage key 为 `promilia-axis-tool:workbench-draft:v6`。
- v1-v5 草稿、JSON 项目和分享快照缺少 `initialSp` 时迁移为 `null`。
- 重置草稿同时清理 v6 以及 v1-v5 storage keys。

### 349.4 验证

- project factory 测试覆盖两名角色独立初始 SP 进入 project、scenario、机制上下文和 runtime baseline。
- project schema 测试覆盖 `MAXSP` 越界拒绝。
- draft storage 测试覆盖 v5 到 v6 迁移、JSON 与分享 round-trip。
- Workbench 单元测试覆盖输入约束、撤销/重做、保存、恢复和重置。
- Workbench E2E 覆盖真实浏览器编辑、JSON 导出、重置、导入恢复和继续模拟。

## 350. RuntimeSelectedDetail 三值状态投影

### 350.1 详情来源

Workbench 选中曲线点或日志行后，`createRuntimeSelectedDetail` 直接读取该结果点共享的 `stateSnapshot`，不再从累计曲线临时推导完整三值状态。详情新增：

```text
RuntimeSelectedDetail
  stateSnapshot
  threeValueStateRows[]
    key = enemyHp | enemyToughness | selfEnergy
    label
    unit
    actorId
    actorName
    beforeValue
    rawDelta
    delta
    afterValue
    initialValue
    maxValue
    baselineConfirmed
    baselineStatus
    primary
    changed
```

### 350.2 显示语义

- `rawDelta` 保留 runtime 合同中的原始应用值。
- `delta` 是状态变化方向：HP 与韧性用 `after - before` 显示为减少，自身能量保留实际增减方向。
- baseline 已确认时优先由 snapshot 的 `before.currentValue` / `after.currentValue` 得到变化；baseline 未确认时按该状态既有的 increase/decrease 方向投影，不把空值转为 `0`。
- 自身能量行通过 `energyOwnerActorId` 和 runtime 角色资源行解析所属角色名称。

本节只新增 Workbench 详情 view model；`AzPrThreeValueRuntimeStateSnapshot`、逐 delta 结果、曲线和计算公式均未改变。

## 351. 运行时命中事务：AzPrThreeValueRuntimeHitTransaction

### 351.1 命中级合同

runtime 新增版本化命中事务：

```text
AzPrThreeValueRuntimeHitTransaction
  schemaVersion = 1
  transactionId
  actionId / actionName / actionType
  actorId / actorName
  hitKey / hitIndex
  frameIndex / frameLabel / timeMs
  runtimeSequenceStart / runtimeSequenceEnd
  sourceDeltaIds[]
  trackKeys[]
  affectedMetricKeys[]
  changedMetricKeys[]
  energyOwnerActorId / energyOwnerActorIds[]
  targetEnemyId / targetEnemyIds[]
  before
  delta
    enemyHp
    enemyToughness
    selfEnergy
  stateChange
    enemyHp
    enemyToughness
    selfEnergy
  after
  baselineConfirmed
  baselineConfirmedByMetric
  stateSnapshots[]
  runtimeCalculatorInvocations[]
  actionThreeValueDeltaAggregate
  hitThreeValueDeltaAggregate
  validation
```

事务身份由 `actionId + hitKey + frameIndex + timeMs` 构成。同一事务按 `runtimeSequenceIndex` 排序，`before` 引用首条快照的变更前状态，`after` 引用末条快照的变更后状态；`delta` 保留 runtime 原始应用值，`stateChange` 表示状态实际增减方向。

### 351.2 输出与共享引用

```text
runtimeProjection.hitTransactions
runtimeOutputs.hitTransactions
runtimeOutputs.outputs.hitTransactions
outputContract.outputs.hitTransactions
runtime output consumer view.hitTransactions
```

以上命中事务集合共享同一对象。每条 `simLog[]`、敌人曲线点和角色资源曲线点新增 `hitTransaction`，按 `sourceDeltaId` 引用所属事务；事务内 `stateSnapshots[]` 继续引用 P3-B 的 canonical snapshot。

runtime output contract 与 runtime outputs 升级为 `schemaVersion = 2`，标准输出名变为：

```text
simLog
hitTransactions
stateCurves
resourceCurves
summary
```

consumer 根据 output contract 的 `outputNames` 识别 v1 四输出或 v2 五输出；旧 runtime projection 不需要伪造空事务即可继续读取。

### 351.3 完整性校验

`runtimeOutputs.outputConsistency.checks` 新增：

```text
summaryHitTransactionCount
outputContractSummaryHitTransactionCount
hitTransactionSourceDeltasComplete
simLogHitTransactionsShared
stateCurveHitTransactionsShared
hitTransactionStateSnapshotsShared
hitTransactionDeltaTotalsMatch
```

事务自身校验 delta 是否连续、快照数量是否匹配、能量所有者和目标敌人是否唯一。校验异常只改变 transaction status，不改写已有 delta、快照、日志或曲线数值。

## 352. Workbench 命中级复盘投影

### 352.1 RuntimeHitReviewRow

Workbench 新增从 P3-E transaction 到日志交互行的派生模型：

```text
RuntimeHitReviewRow
  eventType = THREE_VALUE_HIT_TRANSACTION_APPLIED
  reviewUnit = hit-transaction
  transactionId
  sourceDeltaId
  sourceDeltaIds[]
  statePointId
  statePointIds[]
  actionId / actionName / actionType
  actorId / actorName
  energyOwnerActorId
  targetEnemyId
  hitKey / hitIndex
  frameIndex / frameLabel / timeMs
  trackKey = hitTransaction
  trackKeys[]
  deltaCount
  delta
  stateChange
  hpDelta / toughnessDelta / energyDelta
  hitTransaction
  anchorRow
  anchorPoint
```

`statePointId` 使用事务首条 delta 作为默认选择锚点；当曲线或明细日志已选择事务内其他 delta 时，命中行使用 `statePointIds[]` 保留该状态点，不把选择强制跳回首条 delta。

### 352.2 日志复盘模式

EventLog 新增两个非持久化显示模式：

```text
hit   -> runtimeHitReviewRows
delta -> runtimeStatePointContexts[].row
```

命中模式按 `trackKeys[]` 参与 HP、韧性、能量筛选；明细模式继续按单条 `trackKey` 筛选。模式切换不改变 runtime output、project schema、草稿或选择合同。

### 352.3 RuntimeSelectedDetail 事务字段

详情新增：

```text
reviewUnit = hit-transaction | delta
reviewStatus
hitTransaction
transactionId
transactionDeltaCount
sourceDeltaIds[]
transactionDelta
transactionStateChange
```

存在 `hitTransaction` 时，`threeValueStateRows[]` 使用事务的 `before / delta / stateChange / after`；`status` 继续保留原 delta 的 calculator/result 诊断，`reviewStatus` 单独记录事务状态。旧 projection 没有 transaction 时仍回退到 P3-B 单快照详情。

## 353. 标准状态效果运行时合同

### 353.1 项目动作 effectCommands

项目 action 新增可选字段；空数组不会写入 action，因此旧项目结构保持不变：

```text
action.effectCommands[]
  id
  effectId
  effectName
  operation = apply | refresh | remove
  targetKind = actor | enemy
  targetId = string | null
  offsetMs
  durationMs = number | null
  stackMode = refresh | stack | replace
  stackDelta
  maxStacks
  tags[]
  sourceStatus
  modifiers[]
  appliedToCalculators = false
```

`targetId = null` 时，编译器按 `targetKind` 使用动作来源角色或动作目标敌人。编译后 command 新增来源动作/角色、目标名称、绝对 `timeMs` 和 `commandIndex`。

项目 schema 仍为 v1；该字段为向后兼容的可选扩展。校验器检查 effect/command 身份、目标、操作、时序、叠层和 modifiers，并拒绝 `appliedToCalculators = true`。

### 353.2 ActionEffectRuntimeInput

```text
ActionEffectRuntimeInput
  schemaVersion = 1
  contractName = AzPrActionEffectCommand
  commands[]
    commandId
    sourceActionId / sourceActionName
    sourceActorId / sourceActorName
    effectId / effectName
    operation
    targetKind / targetId / targetName
    instanceKey
    timeMs / frameIndex
    durationMs
    stackMode / stackDelta / maxStacks
    tags[] / modifiers[]
    appliedToCalculators = false
  validation
  summary
```

效果实例身份为 `targetKind + targetId + effectId`。输入按绝对时间、动作顺序和 command 顺序稳定排序；非法 command 留在 validation issues，不进入状态推进。

### 353.3 EffectRuntimeTimeline

```text
EffectRuntimeTimeline
  schemaVersion = 1
  contractName = AzPrEffectRuntimeTimeline
  input
  events[]
    eventId
    type = EFFECT_APPLIED | EFFECT_REFRESHED | EFFECT_REMOVED | EFFECT_EXPIRED
    timeMs / frameIndex / runtimeSequenceIndex
    actionId / actorId
    targetKind / targetId
    effectId / effectName / instanceKey
    stackBefore / stackAfter / stackChange
    before / after
    ownership
    modifiers[]
    appliedToCalculators = false
  activeEffects[]
  summary
```

刷新可以续时，`stack` 按 `maxStacks` 累加，`replace` 重置层数，`refresh` 保留层数。到期事件在同一时刻的新 command 之前结算；永久效果 `expiresAtMs = null`，场景结束后仍保留在 `activeEffects[]`。

### 353.4 runtime output v3

runtime output contract 升级为 `schemaVersion = 3`，标准输出为：

```text
simLog
hitTransactions
effectTimeline
stateCurves
resourceCurves
summary
```

新增 summary 字段：`effectCommandCount`、`effectEventCount`、各事件类型数量、`activeEffectCount`、`peakActiveEffectCount` 和 `effectCalculatorAppliedCount`。output consistency 校验 timeline 事件/active 数量与 summary、contract 一致，并确保全部 effect event 未接入 calculator。

## 354. Workbench 状态效果配置与复盘

### 354.1 WorkbenchEffectCommandDraft

`actionDrafts[]` 新增持久化字段：

```text
actionDraft.effectCommands[]
  id
  effectId / effectName
  operation
  targetKind / targetId
  offsetMs / durationMs
  stackMode / stackDelta / maxStacks
  tags[] / modifiers[]
  sourceStatus
  appliedToCalculators = false
```

Workbench 规范化层补齐稳定 command ID、非空 effect ID/名称、合法操作/目标/叠层枚举和 calculator 隔离字段。生成 project action 时，敌人目标统一解析为当前 enemy instance；角色目标不存在于当前队伍时回退到动作来源角色。

### 354.2 Workbench 草稿 v7

```text
WORKBENCH_DRAFT_SCHEMA_VERSION = 7
WORKBENCH_DRAFT_STORAGE_KEY = promilia-axis-tool:workbench-draft:v7
```

v7 将 `actionDraft.effectCommands[]` 纳入草稿快照，因此本地保存、撤销/重做、JSON 项目和 URL 分享使用同一份效果配置。`v1-v6` 存储键与项目文件继续通过现有规范化入口迁移；旧动作缺少该字段时规范化为 `effectCommands = []`。

### 354.3 RuntimeEffectReview

Workbench 从标准 `EffectRuntimeTimeline` 派生只读复盘模型：

```text
RuntimeEffectReview
  status
  reviewTimeMs
  selectedEventId
  selectedEvent
  events[]
  activeEffects[]
  summary
    eventCount
    activeEffectCount
    reviewEventIndex
    followsRuntimeStatePoint
    appliedToCalculators = false
```

复盘器按 `runtimeSequenceIndex` 重放事件：`event.after` 写入 active map，移除/到期事件删除实例。用户选择效果事件时返回该事件后的状态；选择三值状态点时包含该时间点及以前的全部效果事件。效果复盘选择仅为组件本地视图状态，不写入项目、草稿或 runtime output。

## 355. 统一排轴规则诊断合同

### 355.1 ActionRuleDiagnostics

模拟引擎在处理动作事件前建立独立规则结果：

```text
ActionRuleDiagnostics
  schemaVersion = 1
  contractName = AzPrActionRuleDiagnostics
  sourceKind = azpr-scenario-action-rule-diagnostics
  status
  executable
  diagnostics[]
  summary
  appliedToSimulationResults = false
```

`projectSimulationResult` 新增顶层 `actionRuleDiagnostics`，并把同一对象暴露为 `diagnostics.actionRules`；`summary.actionRuleDiagnosticsSummary` 引用其 summary。规则结果不进入三值 canonical runtime outputs，也不改变 event、delta、curve 或 calculator 数值。

### 355.2 ActionRuleDiagnostic

```text
ActionRuleDiagnostic
  id
  code
  ruleKey
  status = violated | unresolved
  severity = error | warning
  actionId / actionIds[] / actionName
  actorId / actorName
  blockingActionId / blockingActionName
  timeMs
  message
  suggestedStartMs = number | null
  editFieldKey
  source
  appliedToSimulationResults = false
```

当前规则代码：

```text
action-lane-overlap
skill-cooldown-active
skill-sp-precondition-unresolved
```

`action-lane-overlap` 只检查有角色所有权且会占用动作时间的 `skill / switch`。`skill-cooldown-active` 使用 `action.logicModel.logic.cooldownMs / cooldownCount` 和对应 `skillsub_logic` field path，以可用次数和按时间排序的 recharge queue 推进技能状态；可用次数耗尽时使用最早恢复项生成 `readyAtMs`，违反冷却的动作不进入队列。`skill-sp-precondition-unresolved` 保留原始 `spCost`、角色 `initialSp / maxSp` 和单位缺口，不生成资源不足错误。

### 355.3 Workbench 规则修正入口

Workbench 新增只读 `ActionRuleDiagnosticsPanel`，以 `actionId` 关联动作选择，以 `editFieldKey` 定位属性编辑控件。存在 `suggestedStartMs` 时，面板通过现有 `updateAction({ startMs })` 入口应用修正，因此撤销/重做、草稿脏状态和运行结果同步沿用既有主流程，不引入第二套动作修改协议。

动作库的冷却/SP 展示优先读取 `action.logicModel.logic`，冷却同时显示可用次数；模拟事件 `COOLDOWN_START` 同样优先使用逻辑层冷却。SP 消耗事件仍保持原有应用边界，直到资源单位 adapter 可确认换算关系。

## 356. 动作可执行状态与冷却窗口合同

### 356.1 AzPrActionReadinessTimeline

`ActionRuleDiagnostics` 新增 `readinessTimeline`，`projectSimulationResult` 同时暴露顶层 `actionReadinessTimeline` 和对应 summary：

```text
ActionReadinessTimeline
  schemaVersion = 1
  contractName = AzPrActionReadinessTimeline
  sourceKind = azpr-action-readiness-timeline
  status
  actions[]
  cooldownWindows[]
  summary
  appliedToSimulationResults = false
```

逐动作状态行结构为：

```text
ActionReadinessState
  sourceKind = azpr-action-readiness-state
  status = ready | blocked | ready-with-unresolved-conditions
  executable
  actionId / actionName / actionType / actionIndex
  actorId / actorName / skillId
  startMs / frameIndex
  diagnosticIds[]
  violationCodes[]
  unresolvedCodes[]
  cooldown = ActionCooldownReadiness | null
  appliedToSimulationResults = false
```

确定违反规则的动作状态为 `blocked`；仅有 SP 单位等未确认条件时为 `ready-with-unresolved-conditions`，仍保持 `executable = true`。

### 356.2 ActionCooldownReadiness 与 cooldown window

每个带逻辑冷却的技能动作记录施放时的 charge 快照：

```text
ActionCooldownReadiness
  sourceKind = azpr-action-cooldown-readiness
  status = cooldown-charge-consumed | blocked-no-charge-ready
  cooldownMs / cooldownCount
  availableBefore / availableAfter
  consumedChargeIndex
  nextReadyAtMs
  chargesBefore[] / chargesAfter[]
  windowId
  source
  appliedToSimulationResults = false
```

每个 charge slot 独立保存 `chargeIndex / readyAtMs / sourceActionId / sourceActionName`。合法施放选择当前可用的最低 charge index，更新该 slot 并生成：

```text
SkillCooldownWindow
  sourceKind = azpr-skill-cooldown-window
  windowId
  actionId / actionName
  actorId / actorName
  skillId / chargeIndex / cooldownCount
  startMs / endMs / durationMs
  source
  appliedToSimulationResults = false
```

没有可用 charge 的动作只生成 `blocked-no-charge-ready` 快照和规则诊断，不创建冷却窗口，也不改变任一 slot 的恢复时间。

### 356.3 Workbench 消费边界

动作库按 `actionId` 展示 readiness 和执行前后可用次数；时间轴按 `actorId + actionId` 绘制冷却窗口；运行详情按当前 runtime action 读取同一 readiness 行。三处均为标准合同消费者，不重复计算技能冷却。

P5-B 仍不把规则状态应用到 generation/runtime 数值。下一阶段 P5-C 将新增规则驱动执行计划，明确区分确定阻塞动作和仍允许执行的待确认动作，再由生成层与运行时统一消费。

## 357. 规则驱动动作执行计划

### 357.1 AzPrActionExecutionPlan

模拟引擎在规则诊断和 readiness 时间线之后生成：

```text
ActionExecutionPlan
  schemaVersion = 1
  contractName = AzPrActionExecutionPlan
  sourceKind = azpr-action-execution-plan
  status
  actions[]
  executedActionIds[]
  skippedActionIds[]
  unresolvedExecutedActionIds[]
  summary
  appliedToSimulationResults = true
```

动作条目结构为：

```text
ActionExecutionPlanEntry
  sourceKind = azpr-action-execution-plan-entry
  status = scheduled
         | scheduled-with-unresolved-conditions
         | skipped-rule-blocked
  execute
  actionId / actionName / actionType
  actionIndex / executionIndex
  actorId / actorName / skillId
  startMs / durationMs
  readinessStatus
  diagnosticIds[]
  violationCodes[]
  unresolvedCodes[]
  skipReason = confirmed-action-rule-violation | null
  readiness
  appliedToSimulationResults = true
```

`executionIndex` 只对实际执行动作连续编号。`blocked` readiness 变成 `skipped-rule-blocked`；`ready-with-unresolved-conditions` 保持 `execute = true`，避免在 SP 单位未闭合时伪造资源不足。

### 357.2 引擎与效果边界

模拟引擎对跳过动作只生成：

```text
ACTION_SKIPPED
  actionId / actorId / timeMs
  payload.reason
  payload.executionStatus
  payload.readinessStatus
  payload.diagnosticIds[]
  payload.violationCodes[]
```

跳过动作不生成 `ACTION_START`、`RESOURCE_CHANGE`、`COOLDOWN_START`、`DAMAGE_PROJECTED` 或 `DAMAGE_SKIPPED`。`ActionEffectRuntimeInput` 先按执行计划过滤 command，并新增 `executableInputCommandCount / blockedCommandCount`；被阻塞 command 不进入效果状态机。

### 357.3 Generation 与 Runtime 消费

`buildActionResultTimeline` 只为 `execute = true` 的动作创建结果，并为结果附加：

```text
executionStatus
readinessStatus
executionPlanEntry
```

Generation layer 再次按 `executedActionIds[]` 约束 scenario action、ActionResult、候选点和 fallback state point，作为标准入口的防御性边界。生成 summary 新增执行计划总数、执行数和跳过数。

Runtime projection 保留同一 `actionExecutionPlan` 引用，summary、output contract summary 和 output consistency 同步检查执行总数。由于被阻塞动作没有 Generation delta，其 sim log、hit transaction、状态曲线和资源曲线自然不存在对应点，不需要 UI 二次过滤。

### 357.4 Workbench 可见语义

`ScenarioHeader` 在 `skippedActionCount > 0` 时显示 `executedActionCount/actionCount`，没有跳过动作时保持原总数显示。动作库和时间轴继续使用 P5-B readiness；分析结果、运行导航、曲线和日志只展示执行计划中实际运行的动作。修正规则会重建整个计划并恢复对应结果。

下一阶段 P6-A 转向 PNG 项目快照与元数据回导，不继续增加规则状态碎片；执行计划后续扩展只在确认新的蓝色星原规则时增加 adapter 或规则来源。

## 358. PNG 项目快照与元数据合同

### 358.1 PNG tEXt chunk

新增通用 `pngMetadata` 工具，接受 `Blob / ArrayBuffer / Uint8Array`，写入标准 PNG `tEXt` chunk：

~~~text
PNG signature
IHDR / IDAT / other chunks
tEXt
  key = PromiliaAxisToolData
  separator = 0x00
  value = Latin-1-safe JSON envelope
IEND
~~~

读取和写入均验证 PNG 签名、chunk 长度边界、IEND 位置和每个 chunk 的 CRC32。元数据在 IEND 前插入，不修改已有图像 chunk。`isPngSource()` 允许导入入口在文件名和 MIME 不可靠时通过签名识别。

### 358.2 WorkbenchProjectPngMetadata

~~~text
WorkbenchProjectPngMetadata
  schemaVersion = 1
  game = azur-promilia
  type = workbench-project-png
  exportedAt
  projectSchemaVersion
  actionCount
  payloadEncoding = base64url-json
  payload
~~~

`payload` 由现有 `createWorkbenchProjectShareCode()` 生成，内部仍是 Workbench v7 project snapshot。PNG 反导入通过 `parseWorkbenchProjectShareCode()` 回到同一规范化入口，不复制角色、敌人、动作、效果或培养配置 schema。

文件命名为：

~~~text
promilia-workbench-YYYY-MM-DD-{actionCount}actions.png
~~~

### 358.3 Workbench 快照渲染

新增 `@zumer/snapdom` 作为运行依赖，与 Endaxis 的图片导出技术路线一致。导出时临时渲染固定 1600px 的只读快照面，包含项目摘要和现有 `TimelineGridPreview`；交互控件在快照模式隐藏，原 Workbench DOM 和选中状态不被改写。

生成顺序为：

~~~text
Workbench draft state
  -> WorkbenchProjectPngMetadata
Timeline export surface
  -> snapdom PNG Blob
PNG Blob + metadata
  -> CRC-valid tEXt chunk
  -> downloadable PNG project
~~~

### 358.4 导入边界

统一文件入口按 MIME、扩展名或 PNG 签名识别图片。PNG 解析成功后调用现有 `applyImportedProjectDraft()`，因此会：

~~~text
normalize selection/team/actor/enemy/action/effect
clear runtime selection and transient filters
clear undo/redo history
save normalized draft
rebuild project/compiler/simulation/runtime
~~~

无元数据、错误 envelope、损坏 share payload 或 CRC 不匹配时返回 `null`，不会应用部分状态。Workbench draft schema 保持 v7。

下一阶段 P7-A 回到真实机制适配：优先让标准 Hit 的韧性和角色能量 delta 消费可追溯的 AzPr 本地数据或 runtime sample，不继续扩展导出层。

## 359. P7-A ValidatedRuntimeSample 机制 adapter

### 359.1 标准 adapter 输出

新增 `threeValueMechanismSampleAdapter`：

```text
ValidatedRuntimeSample -> ThreeValueDelta
  key = azpr-three-value-mechanism-sample-adapter
  version = 1
  trackKey
  status
  pointCount
  promotedEventKeys[]
  points[]
```

Generation input 为每条三值轨调用同一 adapter。验证通过的 point 并入既有 `applied` layer，使用 `azpr-validated-runtime-mechanism-sample` 来源；`promotedEventKeys[]` 用于从 `sampled` layer 排除同一事件，避免 runtime 重复计数。

### 359.2 RecoverSP 晋级合同

能量采样必须先由 action result 中既有 `runtimeSamplingProbe` 判定为 `offline-runtime-sample-validated`，再满足：

```text
eventType = recover-sp-applied
actionId / actorId 与动作结果一致
captureSessionId 属于已验证匹配
elementConfigId 或 pathId 与候选一致
roleEntityId 与 finalSpCurve 一致
recoverTagType = 0
frameIndex 或 timeMs 存在
spAfter - spBefore = spDeltaApplied = validated finalSpCurve delta
```

晋级点使用 `recover-sp-runtime-sample-confirmed` 和 `runtime-final-confirmed-recover-sp-sample`；该次采样 delta 固定为不可替换的实测结果，但不会把它反推成其他动作可复用的最终公式。

### 359.3 削韧晋级合同

新增离线事件 `toughness-damage-applied`，字段为：

```text
actionId
actorId
targetId
targetEntityId
sourceElementConfigId 或 pathId
frameIndex / timeMs
toughnessBefore
toughnessAfter
toughnessDeltaApplied
```

仅当动作、角色、敌人实例、来源和时间完整，且 `toughnessBefore - toughnessAfter = toughnessDeltaApplied > 0` 时晋级。验证失败但含可读 delta 的事件保留为 `runtime-toughness-damage-applied-sample` 诊断点，固定 `applied = false`。

### 359.4 Runtime 消费边界

晋级点继续走现有标准链：

```text
Generation applied layer
  -> ThreeValueDelta calculator
  -> runtime input
  -> state snapshot
  -> enemyStateCurve / selfEnergyCurveByActor
  -> resourceCurves / simLog / summary
```

静态 `weakBreakDamageRate`、`recoverSP`、未验证 capture 和手工 fixture 不会直接改变默认项目。fixture 只用于验证合同，不能作为蓝色星原真实数值证据。

下一阶段 P7-B 增加独立 capture JSON 导入、合并、项目持久化和动作/实体映射；P7-A adapter 本身保持纯数据入口，不读取 UI 临时状态。

## 360. P7-B Workbench runtime capture 文件与持久化合同

### 360.1 RuntimeSampleCaptureFile

新增标准 envelope：

```text
RuntimeSampleCaptureFile
  schemaVersion = 1
  game = azur-promilia
  type = runtime-sample-captures
  captures[]
  summary
    captureCount
    eventCount
    captureSessionIds[]
    eventTypes[]
```

解析器同时接受单个含 `events[]` 的 capture、capture 数组和 `runtimeSampleCaptures[]` 包装。每个 capture 必须有 `captureSessionId` 和至少一个事件；每个事件必须有 `eventType` 或兼容字段 `type`。任一 capture/事件无效时返回 `null`，不导入可用子集。

### 360.2 Workbench 绑定结构

导入后 capture 增加：

```text
capture.actionId
capture.workbenchBinding
  status = bound-to-workbench-project
  actionId
  actorId
  targetId
  skillId
  sourceActionIds[]
  sourceSkillIds[]
```

每个事件写入当前项目 `actionId / actorId / targetId`，原值保存在：

```text
event.sourceWorkbenchBinding
  actionId
  actorId
  targetId
```

一个 capture 只允许绑定一个 Workbench 动作。精确匹配当前 action ID 时直接绑定；单个外部 action ID 回退到所选动作；多个未知 action ID、多个已知 Workbench 动作或 `args.skillId` 与所选技能不一致时拒绝。

### 360.3 Draft schema v8

Workbench draft 从 v7 升级为 v8：

```text
WorkbenchDraftV8
  ...V7 fields
  runtimeSampleCaptures[]
```

存储键更新为 `promilia-axis-tool:workbench-draft:v8`，v7 加入 legacy key 列表。`createWorkbenchDraftSnapshot()` 统一规范化采样，因此本地草稿、历史快照、项目 JSON、分享码和 PNG `PromiliaAxisToolData` 继续复用同一项目载荷。v1-v7 缺少字段时规范化为 `[]`。

相同 `captureSessionId` 再次导入会原位替换；新 session 追加。导入绑定若包含任何拒绝 capture，Workbench 不应用整批内容。

### 360.4 Runtime 刷新与数值精度

`createWorkbenchProject()` 把 draft capture 写入 `project.metadata.runtimeSampleCaptures`，编译器和 P7-A adapter 沿用既有入口。导入成功后记录撤销快照、清理 transient runtime selection、重建 simulation，并持久化 v8 草稿。

实测 SP 可能是小数，Workbench runtime 摘要、命中日志和详情的有符号数值改为最多 6 位小数；hit transaction 内部聚合精度也由 3 位提高到 6 位。HP/韧性现有整数展示不变。

下一阶段 P7-C 建立实际 hook/Extractor JSON 或 JSONL 到 `RuntimeSampleCaptureFile` 的产出与规范化链，并用非 fixture 样本验证来源元数据、事件关联和最终曲线。

## 361. P7-C 受控 runtime capture 产出合同

### 361.1 RuntimeCaptureHookManifest

新增生成文件 `src/data/generated/runtime-capture-hook-manifest.json`：

```text
RuntimeCaptureHookManifest
  schemaVersion = 1
  game = azur-promilia
  kind = runtime-capture-hook-manifest
  manifestId
  source
    path / size / lastWriteTime / sha256
    clientRegion / clientSnapshot
    moduleName / imageBase
    module
      path / size / lastWriteTime / sha256
  methods[]
    key / className / methodName
    hookMoments[] / eventTypes[]
    rva / offset / va / signature
  fields[]
    key / className / fieldName / fieldType / offset / declaration
  eventContracts[]
  runtimeRequirements
```

生成器从 TC `dump.cs` 流式提取 9 个目标方法和 27 个字段，覆盖 RecoverSP 的两个修正属性读取入口、三个充能入口、两个最终状态写入口和两个削韧入口；字段覆盖 BaseElement 来源 element/skill/entity 身份、RecoverSPArgs、DamageElement、SPSystem 以及 AliveProperty 的 `m_sp/m_weaknessPoint`。属性入口通过 `captureWhen.id = 105/228` 限定为 `SPGETUP / SPGETUP_ATK`。生成时任一目标缺失即失败；manifest 同时固定 `dump.cs` 与实际 `GameAssembly.dll` SHA-256，客户端更新后旧地址不得继续使用。

### 361.2 RuntimeCaptureJsonLines

JSONL 接受两类记录：

```text
CaptureSessionRecord
  recordType = capture-session
  captureSessionId
  clientRegion / clientBuild / source
  captureTool

CaptureEventRecord
  recordType = event
  captureSessionId
  eventType
  frameIndex 或 timeMs
  sourceElementConfigId 或 pathId
  ...event payload
```

解析器按首次出现顺序归并 `captureSessionId`，会话元数据合入对应 capture，事件保持文件顺序。重复会话头、未知 `recordType`、无 session ID 或无效 JSON 行会使整份输入失败；成功后转换为既有 `RuntimeSampleCaptureFile`，因此不新增第二套 Workbench 项目结构。

### 361.3 ProductionCaptureAudit

规范化输出新增：

```text
provenanceAudit
  schemaVersion = 1
  status
  captureCount
  productionEligibleCaptureCount
  realCaptureClaimAllowed
  captureAudits[]
    source / clientRegion / clientBuild
    eventTypes[] / requiredEventTypes[] / missingEventTypes[]
    recoverSpSequenceOrdered
    checks
    productionEligible
  applied = false
```

生产资格要求来源不是 fixture/synthetic/template/mock/example/manual/self-test，且包含客户端区域、build、采集工具版本、hook manifest 标识、事件时间和 DamageElement/PathID 身份。RecoverSP 的五类必需事件必须齐全，并按“modifier -> args -> OnTransmit -> applied -> share”保持调用先后顺序；削韧至少包含 `toughness-damage-applied`。审计只声明来源合同是否完整，不会把采样反推为通用公式。

### 361.4 规范化与消费边界

`runtime-capture:normalize` 支持 JSON/JSONL 输入，输出标准 envelope、输入文件路径/大小/SHA-256 和审计结果。`--require-production` 在审计失败时以退出码 2 停止且不写输出。

Workbench 文件入口新增 `.jsonl/.ndjson` MIME/扩展名，解析后继续走 P7-B 绑定、v8 草稿和 P7-A adapter。当前没有非 fixture capture；manifest 的 `realRuntimeCaptureAvailable = false`，P7-C 真实数据验收仍未完成。

下一阶段继续 P7-C：在明确授权、人工控制且不绕过反作弊的客户端环境中产出首份真实 JSONL，并通过 production audit、adapter、三值曲线、日志和项目回导验收。

## 362. P7-C 显式受控 Frida capture host

### 362.1 Host 启动合同

新增 `scripts/capture-azpr-runtime.py`，游戏采集必须显式提供：

```text
--pid
--output
--action-id
--actor-id
--target-id
--confirm-controlled-session
```

缺少确认标志时在调用 `frida.attach()` 前失败。host 不寻找或启动游戏，不提供关闭/绕过反作弊的选项；`--duration 0` 只表示由操作者按 Ctrl+C 结束已确认会话。

附加后 host 先通过 agent RPC 读取进程内 `GameAssembly.dll` 路径，对文件大小和 SHA-256 与 manifest 做严格匹配；验证成功后才安装 Interceptor。session header 自动写入 manifest ID/hash、模块路径/hash、客户端区域/build 和进程 ID，每个 event 写入后立即 flush。

### 362.2 Agent runtime correlation

新增 `runtime-capture/frida/azpr-runtime-capture-agent.js`，按线程维护四类嵌套上下文：

```text
DamageElement.RecoverSP source stack
SPSystem.OnTransmit stack
SPSystem.RecoverSP stack
FormulaUtility.WeaknessPointChange stack
```

能量链读取 BaseElement `elementId/skillId/entityId/uniqueId`、DamageElement 三个 recover 字段、两个 modifier 的 MyFloat 返回值、RecoverSPArgs 全字段，并在 `AliveProperty.SetSp` 前后读取 `m_sp`。削韧链在 `WeaknessPointChange` 上下文中拦截 `AliveProperty.SetWeaknessPoint`，读取 `m_weaknessPoint` 前后值。MyFloat 按 IL2CPP `int64 / 65536` 转换，同时保留 raw 值。

### 362.3 受控 transport 自检

`--self-test` 只启动仓库控制的 Python 子进程并拦截 `kernel32!Sleep`，不读取 manifest、不接触游戏。当前自检捕获 4 个 native 调用，证明 PID attach、agent RPC、Interceptor、消息回传和 JSONL flush 可工作。

self-test session 使用 `source = controlled-frida-self-test`；production audit 明确拒绝 `self-test` 标记，测试数据不能晋级为真实游戏证据。

当前没有运行中的游戏进程，也没有非 fixture capture；本节证明采集执行端已经就绪，不证明游戏内 hook 已执行。下一阶段仍需人工启动获准客户端并完成第一份真实 capture 验收。

## 363. WorkbenchPresetLibrary v1

### 363.1 本地持久化合同

新增本地键 `promilia-axis-tool:workbench-presets:v1`：

```text
WorkbenchPresetLibrary
  schemaVersion = 1
  game = azur-promilia
  type = workbench-preset-library
  updatedAt
  presets[]
  summary
    presetCount / readyCount / migratedCount / incompatibleCount
    tags[]

WorkbenchPreset
  schemaVersion = 1
  id / name / description / tags[]
  createdAt / updatedAt
  sourceProjectSchemaVersion
  compatibilityStatus
  summary
    actionCount / characterIds[] / actorNames[]
    enemyId / enemyName / durationMs
    effectCommandCount / runtimeSampleCaptureCount
  projectFile: WorkbenchProjectFile
```

`projectFile` 始终复用当前 Workbench 项目快照，不复制 selection、team/loadout、enemy、action/effect 或 runtime capture 字段定义。保存预设不会提升 Workbench draft schema；当前仍为 v8。

### 363.2 兼容与迁移

读取时同时识别旧键 `promilia_presets` 的数组结构。能够由 `parseWorkbenchProjectFile` 读取的 v1-v7 项目会重新生成 v8 快照并标记 `migrated-project-schema`；当前 v8 标记 `ready`；无法解析的条目标记 `incompatible-project-schema`，保留名称、标签和摘要，但禁止加载和复制。

新增、复制或删除后只写入 v1 新键，后续读取优先使用新键。预设加载继续调用 Workbench 现有导入恢复入口，因此草稿保存、临时复盘状态清理和运行时重算保持与 JSON、PNG、分享链接一致。

## 364. 发布审计报告合同

### 364.1 ProductionImportAudit v1

`reports/production-import-audit.json` 记录：

```text
schemaVersion = 1
kind = production-import-audit
entrypoints
  production[] / tests[]
summary
  sourceCodeFileCount
  productionReachableCount
  testOnlyCount / allowedTestOnlyCount / unexpectedTestOnlyCount
  unreferencedCount
  *ByArea
productionReachableFiles[]
testOnlyFiles[] / allowedTestOnlyFiles[] / unexpectedTestOnlyFiles[]
unreferencedFiles[]
limitations[]
```

审计解析相对路径和 `@/` 别名的静态或字符串动态 import。领域 fixture、runtime sample fixture 与无 UI `src/simulation/index.js` 是明确允许的 test-only 模块；其他 test-only 或无引用源码会使 `audit:production-imports:check` 失败。

### 364.2 WorkbenchLongAxisBenchmark v1

`reports/long-axis-benchmark.json` 记录固定动作规模、环境、迭代次数、预算、数量一致性验证、compile/simulation/total 的 min/median/p95/max、峰值 heap 和每次样本。

编译测量包含 Workbench draft -> Project -> Scenario；模拟测量包含执行计划、generation、calculator runtime、状态曲线、日志和 projection。报告不改变项目或运行时 schema，只作为发布性能守门；`--assert-budget` 在数量不一致或 p95 超预算时失败。

## 365. BundleCompositionAudit v1

`reports/bundle-composition.json` 记录一次 Vite 生产构建的模块组成：

```text
schemaVersion = 1
kind = bundle-composition-audit
budgets
  initialEntryGzipBytes
  workbenchGzipBytes
  totalJavaScriptGzipBytes
budgetStatus
projectionGuard
  workbenchUsesProductionDataProjection
  skillDiagnosticsLazyChunkPresent
  forbiddenModules[] / detectedForbiddenModules[]
  skillDiagnosticsChunk
summary
  javaScriptChunkCount / assetCount
  totalJavaScriptBytes / totalJavaScriptGzipBytes
  totalAssetBytes / totalAssetGzipBytes
javaScriptChunks[]
  fileName / name / facadeModuleId
  isEntry / isDynamicEntry
  imports[] / dynamicImports[]
  bytes / gzipBytes / moduleCount
  modules[]
assets[]
topModules[]
packageTotals[]
```

模块路径统一为仓库相对路径，第三方依赖按 package 聚合。当前默认 gzip 预算为首屏入口 120KB、Workbench 370KB、全部 JavaScript 740KB；`audit:bundle:check` 在入口缺失、任一预算超限、诊断数据没有形成独立动态 chunk，或 Workbench 重新引入完整目录/技能证据表时失败。该报告不改变 Workbench 项目、生成数据或运行时 schema。

## 366. WorkbenchProductionDataProjection v2

`src/data/generated/workbench-seed.json` 从编辑样例 seed 升级为生产目录投影：

```text
schemaVersion = 2
purpose = workbench-production-data-projection
generatedAt / source
sources
  characters / skills / enemies / elements
  equipment / kibos / soulessences
defaults
  characterId / skillId / enemyId
counts
  characters / skills / enemies / elements
  equipment / kibos / soulessences
gameData
  characters[] / skills[] / enemies[] / elements[]
  equipment[] / kibos[] / soulessences[]
```

投影保持 20 个角色、120 个技能、208 个敌人、10 个元素、137 件装备、122 个奇波和 62 个魂灵与完整生成目录一一对应。敌人只保留身份、元素、图标、HP/攻击/双防、`WEAKNESS_POINT_MAX` 和 10 类元素防御；装备保留 `id/name/type/rarity`，奇波保留 `id/name/element/stage`，魂灵保留 `id/name/rarity`。字段集合覆盖当前选择、项目校验、配置记录、Scenario 编译和三值运行时，不承载图鉴说明或完整诊断证据。

`workbenchProjectFactory.js` 只消费该 v2 合同，完整拆表继续由 `azprGenerated.js` 暴露给数据审计。单元守门会比较投影 ID、数量和关键字段与完整目录；项目保存 schema 仍为 v8，本节不改变 JSON/PNG/分享/预设格式。

## 367. WorkbenchSkillRuntimeProjection v1

本合同已由第 369 节的核心/诊断拆分合同取代；本节保留为从单文件投影迁移的历史记录。

`src/data/generated/workbench-skill-runtime.json` 由四份完整审计数据生成：

```text
schemaVersion = 1
kind = workbench-skill-runtime-projection
generatedAt / sourceKind
sources
counts
skillLogicIndex
  sourceKind / source / summary / items[]
skillLevelCrossCheck
  sourceKind / source / summary / items[]
valueParamIndex
  sourceKind / source / summary / params[]
skillAssetEvidence
  externalElementObjectEvidence
  summonTargetSkillEvidence
  damageElementFieldMappingEvidence
  currentSkillControlEvidence[]
```

逻辑项保留每级 display/elementValue、子技能 logic 和诊断；等级校验保留每级标签、倍率、语言 ID、匹配状态和来源；valueParam 保留 runtime 描述需要的语义字段。Skill Control 证据只保留 HP lane、行为引用摘要、动作状态/事件桥控制和普通攻击命中链，DamageElement 映射、外部对象与召唤目标关系保持完整。

`skillLogicModel.js`、`skillLevelCrossCheck.js` 和 `projectSimulationResult.js` 统一消费该合同。完整 `skill-logic-index.json`、`skill-level-crosscheck.json`、`value-param-index.json` 和 `skill-asset-evidence.json` 继续用于审计，不再进入 Workbench 生产 chunk；本节不修改 calculator 或三值结果合同。

## 368. WorkbenchProductionDataAudit v1

本报告合同已升级为第 370 节的 v2；本节保留 v1 字段和迁移来源。

`reports/workbench-production-data-audit.json` 记录：

```text
schemaVersion = 1
kind = workbench-production-data-audit
status
  seedProjectionMatches
  skillRuntimeProjectionMatches
  manifestMatches
seedAudit
  checks / counts
skillRuntimeAudit
  checks / counts / size
manifestAudit
gameCatalogSize
```

审计从完整生成 JSON 重建 v2 目录投影和 v1 技能运行投影，并做深度结构比较；同时核对 manifest 注册、完整/投影字节数和缩减比例。当前目录投影相对完整目录减少 77.12%，技能运行投影相对四份完整证据减少 33.83%；`audit:workbench-data:check` 在任一映射不一致时失败。

## 369. WorkbenchSkillRuntimeProjection v2

原 `workbench-skill-runtime.json` 拆分为两个生成合同：

```text
workbench-skill-core.json
  schemaVersion = 1
  kind = workbench-skill-core-projection
  sources / counts
  skillLogicIndex
  skillLevelCrossCheck
  valueParamIndex

workbench-skill-diagnostics.json
  schemaVersion = 1
  kind = workbench-skill-diagnostics-projection
  sources / counts
  skillAssetEvidence
```

domain、compiler 和首轮 simulation 只静态消费核心合同。`workbenchSkillDiagnosticsLoader.js` 动态读取诊断合同，`installProjectSimulationSkillDiagnostics()` 将候选证据安装到结果投影；打开运行复盘、导入原始 runtime capture，或恢复包含 capture 的 JSON/PNG/分享/预设/草稿时才触发加载。诊断安装前后，已应用 HP、韧性、角色能量、状态快照和日志数值保持一致；候选层与来源诊断允许由空变为完整。

## 370. WorkbenchProductionDataAudit v2

`reports/workbench-production-data-audit.json` 的 `schemaVersion` 升级为 2，状态拆为：

```text
status
  seedProjectionMatches
  skillCoreProjectionMatches
  skillDiagnosticsProjectionMatches
  manifestMatches
```

审计从四份完整技能证据分别重建核心与诊断投影，逐字段比较两个生成文件，并核对 manifest 的 `workbenchSkillCore` / `workbenchSkillDiagnostics` 注册。`skillRuntimeAudit.size` 额外记录 `coreBytes`、`diagnosticsBytes` 和合计体积；任一映射或注册不一致都会使 `audit:workbench-data:check` 失败。

## 371. ProductionPreviewAcceptance v1

`reports/production-preview-acceptance.json` 由 production Playwright reporter 生成：

```text
schemaVersion = 1
kind = production-preview-acceptance
generatedAt
environment
  platform / node / server / source
commands
decision
  status = trial-ready | blocked
  trialReady / reason
summary
  requiredCapabilityCount / passedCapabilityCount
  testCount / passedTestCount / playwrightStatus / durationMs
capabilities[]
  capability / status / testCount
tests[]
  capability / title / status / durationMs / retry / errors[]
limitations[]
```

必需能力固定为 production 路由与哈希资源、诊断动态加载、JSON 项目交换、PNG 项目交换、多动作编辑、动作关系交换、状态效果区间复盘、方案对比、循环区段复盘、多方案工作区和 390px 窄屏主流程。只有 Playwright 整体通过且十一项能力全部存在并通过时，报告才输出 `trial-ready`；缺项或失败均输出 `blocked`。该报告只证明本地 `dist` + Vite preview 可试用，不代表远程 CDN/托管、最终蓝原公式或非 fixture 真实采样已验收。

## 372. WorkbenchActionClipboard v1（仅编辑会话）

`workbenchActionClipboard.js` 定义 Workbench 内存动作剪贴板：

```text
schemaVersion = 1
kind = promilia-workbench-action-clipboard
sourceActionIds[]
baseStartMs / baseEndMs / durationMs
actions[]
relations[]
nextPasteStartMs
```

`actions[]` 是所选动作的深拷贝，`relations[]` 只包含两个端点都在所选组内的关系。粘贴时按 `baseStartMs` 还原相对帧差，按动作组总跨度限制时间轴边界，重建 action、effect command 与 relation ID，并清除旧 `insertion` / `generationBatch`。多选状态由 `selectedActionIds[] + primaryActionId + actionSelectionAnchorId` 表示，历史快照会保存这些字段以恢复撤销/重做。

该合同严格属于 Workbench transient editing state：不会写入 `WorkbenchDraftSnapshot v11`、项目 JSON、分享链接、PNG 元数据或预设。持久化的是每条方案自身的 `actionRelations[]`，不是剪贴板；导入、重置和方案切换会清理剪贴板，避免跨方案携带失效动作来源。

## 373. WorkbenchProjectFile v9 / ActionRelation v1

Workbench 草稿与项目文件从 v8 升级为 v9，新增：

```text
actionRelations[]
  id
  kind = sequence
  fromActionId / toActionId
  sourceAnchor = end
  targetAnchor = start
  gapMs
```

`workbenchActionRelations.js` 负责规范化关系、剔除失效端点和重复边、阻止有向环，并按 `to.startMs - (from.startMs + from.durationMs)` 重新计算帧对齐的 `gapMs`。关系随动作组复制、粘贴、移动、删除、批次复制和撤销/重做保持一致；删除动作时清理所有关联边。

`actionRelations[]` 与 `actionDrafts[]` 一同写入本地草稿、JSON、分享链接、PNG 元数据和预设项目。v1-v8 文件继续由同一解析器接受并迁移为空关系数组。当前关系只表达编辑器中的前后编排语义，simulation 和 `Action -> Hit -> ThreeValueDelta` 不读取该字段，因此三值结果合同没有变化。

## 374. EffectIntervalProjection v1（仅运行时投影）

`projectEffectIntervals.js` 从 `AzPrEffectRuntimeTimeline.events[]` 生成：

```text
schemaVersion = 1
sourceKind = azpr-effect-interval-projection
contractName = AzPrEffectIntervalProjection
durationMs / frameRate
intervals[]
  intervalId / instanceKey
  effectId / effectName
  targetKind / targetId / targetName
  startMs / endMs / durationMs
  startFrame / endFrame
  sourceActionId / sourceActionIds[] / sourceActorIds[]
  lifecycleEventIds[] / lifecycleEvents[] / selectionEventId
  terminationEventId / terminationType
  initialStacks / finalStacks / peakStacks / maxStacks / refreshCount
  activeAtScenarioEnd / persistent
  appliedToCalculators = false
summary
```

同一 effect instance 从 `EFFECT_APPLIED` 开始，`EFFECT_REFRESHED` 继续写入当前区间，`EFFECT_REMOVED` 或 `EFFECT_EXPIRED` 结束区间；场景结束仍生效的实例裁切到项目时长并保留 active/persistent 状态。重复施加生成递增但稳定的 `interval-N`，便于动作时间变化后维持 UI 选择。

该合同不写入 WorkbenchProjectFile，也不新增项目迁移。角色目标由时间轴投影到对应角色轨，敌人目标进入独立敌人效果轨；区间、生命周期事件和来源动作只服务可见复盘，现有 effect command、runtime event、active snapshot 和 `appliedToCalculators = false` 边界均未改变。

## 375. WorkbenchScenarioComparison v1（仅编辑会话投影）

`projectScenarioComparison.js` 接收当前与基准两套独立 simulation 结果：

```text
schemaVersion = 1
sourceKind = azpr-workbench-scenario-comparison
contractName = AzPrWorkbenchScenarioComparison
status = scenario-comparison-awaiting-baseline | scenario-comparison-ready
current / baseline
  label / sourceKind / projectId / projectName
  metrics
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
    durationMs / effectCoverageMs
  actors[]
  actions[]
  effects[]
metrics[]
  key / label / unit
  current / baseline / delta / changed
actors[]
  currentActorId / baselineActorId / name
  currentValue / baselineValue / delta / changed
actions[]
  currentActionId / baselineActionId
  currentName / baselineName / actorName
  metrics / changed
effects[]
  name / targetName / duration / intervals / changed
summary
  metricCount / actorCount / actionCount / changedActionCount
  effectCount / changedEffectCount
  readsRuntimeOutputsOnly = true
  appliedToCalculators = false
```

总 HP、韧性和能量直接读取各方案 `runtimeOutputs.summary`；角色能量读取 `resourceCurves.curvesByActor`；动作贡献聚合 `hitTransactions.transactions` 并读取 `effectTimeline.events`；效果覆盖读取各方案的 `AzPrEffectIntervalProjection`。排轴时长只取 Scenario 动作的最晚结束时间。该投影不调用 calculator，也不建立第二套三值公式。

基准可来自其他工作区方案、WorkbenchPreset、JSON/PNG 项目或当前草稿快照，但 `comparisonBaselineDraft`、当前选择的基准来源和投影结果都属于 Workbench transient state，不写入 WorkbenchProjectFile v11、本地草稿、分享链接、PNG 元数据或预设。工作区方案自身作为 `scenarioWorkspace` 持久化；选择它作基准只创建第二套 Project/Scenario/simulation，不覆盖当前编辑或历史栈。

## 376. WorkbenchProjectFile v10 / CycleBoundary v1

Workbench 草稿与项目文件从 v9 升级为 v10，新增：

```text
cycleBoundaries[]
  id
  timeMs
```

`workbenchCycleBoundaries.js` 负责把边界吸附到 60fps，限制在 `(0, project.durationMs)` 内，并清理重复 ID、重复时间和无效值。边界按 `timeMs` 稳定排序，新增时使用递增 `cycle-boundary-NNNN` ID；拖动只提交松手后的最终帧，删除和选中状态进入 Workbench 历史快照。

`cycleBoundaries[]` 与动作和关系一同写入本地草稿、JSON、分享链接、PNG 元数据和预设项目。v1-v9 文件继续由同一解析器接受并迁移为空边界数组。compiler 只把边界复制到 Scenario 供投影读取；execution plan、generation 和 calculator 不读取边界，因此现有三值结果不变。

## 377. CycleSectionProjection v1（仅运行时投影）

`projectCycleSections.js` 从 Scenario 边界和现有 runtime output 生成：

```text
schemaVersion = 1
sourceKind = azpr-cycle-section-projection
contractName = AzPrCycleSectionProjection
durationMs / frameRate / boundaries[]
sections[]
  sectionId / label
  startMs / endMs / durationMs
  startBoundaryId / endBoundaryId
  metrics
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
    effectCoverageMs
  actors[]
  actions[]
  effects[]
summary
  readsRuntimeOutputsOnly = true
  appliedToCalculators = false
```

命中 transaction 和 effect lifecycle event 按发生时间进入区段，恰好位于边界的事件进入后一区段；效果覆盖按 interval 与区段的实际重叠时长聚合。动作行只聚合已经存在的 HP、韧性、能量、命中和效果事件，角色行只聚合现有 self-energy transaction。该投影不写入项目文件，不调用 calculator，不复制动作，也不自动推算循环次数。

## 378. WorkbenchProjectFile v11 / ScenarioWorkspace v1

Workbench 草稿与项目文件从 v10 升级为 v11，新增：

```text
scenarioWorkspace
  schemaVersion = 1
  activeScenarioId
  scenarios[] (max 14)
    id
    name
    draft
      selection / teamSlots / actorConfigs / enemyConfig
      segmentSplitOptions
      actionDrafts / actionRelations / cycleBoundaries
      runtimeSampleCaptures / selectedActionId
```

根级 Workbench 草稿字段始终镜像 `activeScenarioId` 指向的方案，继续作为 `createWorkbenchProject()` 和全部 simulation 的唯一输入；inactive scenario 只保存在工作区合同中，不并行运行。`workbenchScenarioWorkspace.js` 负责稳定 ID、48 字符名称、深拷贝、14 方案上限、至少保留一个方案，以及新增、复制、重命名、切换和删除。

切换前把当前活动草稿写回方案，切换后加载目标 draft 并清理跨方案临时焦点、动作剪贴板和撤销/重做栈。完整工作区随本地草稿、JSON、分享链接、PNG 元数据和预设交换；v1-v10 文件迁移为 `scenario-0001 / 方案 1`。工作区结构不进入 Project schema、compiler、generation 或 calculator，因此不改变三值结果。

## 379. WorkbenchProjectFile v12 / InitialRuntimeState v1 / CycleBoundaryInheritanceProjection v1

Workbench 草稿与项目文件从 v11 升级为 v12；根级活动草稿与每条 `scenarioWorkspace.scenarios[].draft` 新增：

```text
initialRuntimeState
  schemaVersion = 1
  sourceKind = azpr-initial-runtime-state
  contractName = AzPrInitialRuntimeState
  source
    sourceScenarioId / sourceScenarioName
    boundaryId / boundaryTimeMs
  enemy
    enemyId
    hp.currentValue / maxValue
    toughness.currentValue / maxValue
  selfEnergyByActor[]
    actorId / characterId / actorName
    currentValue / maxValue
  activeEffects[]
    instanceKey / effectId / targetKind / targetId
    remainingDurationMs / stacks / maxStacks
    tags[] / modifiers[]
```

`Project` 和编译后的 `Scenario` 显式携带规范化初始状态。三值 runtime 仅在敌人实例、角色身份匹配时使用继承 HP、韧性和自身能量作为 baseline；效果 runtime 把合法目标的继承效果转换为 0 帧 `EFFECT_INHERITED`，按剩余时长继续刷新、移除或到期。`EffectIntervalProjection` 将继承事件视为新区间起点，calculator 仍不读取效果修正。

`AzPrCycleBoundaryInheritanceProjection` 读取 `runtimeOutputs.stateSnapshots` 与 `effectTimeline.events`。只有 `timeMs < boundaryTimeMs` 的三值快照进入继承状态；恰好在边界发生的 apply/refresh 与动作留给新方案，恰好在边界到期或移除的效果不继承。边界后动作整体平移，只有两端均保留的关系进入新方案，后续边界同步平移，runtime sample capture 清空以避免绝对帧误用。

v1-v11 项目继续由统一解析器接收并迁移为 `initialRuntimeState = null`。v12 状态随本地草稿、JSON、分享链接、PNG 元数据和预设交换；没有新增倍率、伤害/削韧/充能公式或自动循环外推。

## 380. WorkbenchLayout v1（独立浏览器偏好）

阶段 8-H 新增独立工作区布局合同：

```text
schemaVersion = 1
mode = balanced | edit | review | custom
leftPanelWidth / rightPanelWidth
leftPanelCollapsed / rightPanelCollapsed
```

`src/domain/workbenchLayout.js` 负责默认值、边界约束、模式切换、折叠、指针拖动、键盘步进和 localStorage 读写；`WorkbenchLayoutBar.vue` 只发送布局命令，`Workbench.vue` 将结果映射为 CSS grid 轨道。持久化 key 为 `promilia-axis-tool:workbench-layout:v1`。

该合同不属于 WorkbenchProjectFile v12，也不写入当前草稿、方案工作区、JSON、分享链接、PNG 元数据、预设或撤销历史。Project、Scenario、generation、runtime 和 calculator 均不读取布局状态，因此项目交换与三值结果保持不变。760px 以下由 CSS 强制显示全部面板，避免桌面折叠偏好造成窄屏内容缺失。

## 381. WorkbenchProjectFileReceiveResult v1（临时导入合同）

阶段 8-I 新增统一文件接收结果：

```text
kind = project | runtime-capture | invalid
sourceKind = json | png
fileName
draft? / captures?
reason? / statusText
```

`workbenchProjectFileReceiver.js` 先按 PNG MIME、扩展名或文件签名识别 PNG，并复用 `parseWorkbenchProjectPng()` 校验 `PromiliaAxisToolData`；文本文件复用 `parseWorkbenchProjectFile()`，必要时再尝试 `parseWorkbenchRuntimeSampleCaptureFile()`。文件选择入口允许对浏览器临时无扩展名文件做内容解析回退，外部拖放严格限制 JSON/JSONL/NDJSON 或 PNG。窗口拖放控制器只在 `dataTransfer.types` 含 `Files` 时接管事件，并向 Workbench 提交一次文件列表。

合法项目仍由 `applyImportedProjectDraft()` 负责规范化、历史清理、草稿保存和 runtime 刷新；runtime capture 仍走既有绑定与 adapter。无效结果、多文件和解析异常只更新导入状态，不应用 draft。该合同不改变 WorkbenchProjectFile v12、Project、Scenario、generation、runtime 或 calculator。

## 382. WorkbenchProjectFile v13 / ConfigurationLibrary v1 / ConfigurationSelection v1

Workbench 草稿与项目文件从 v12 升级为 v13。项目根级新增共享配置库：

```text
configurationLibrary
  schemaVersion = 1
  actorInstances[] (max 48)
    id / name / characterId
    actorConfig
  enemyInstances[] (max 24)
    id / name / enemyId
    enemyConfig
```

根级活动草稿与每条 `scenarioWorkspace.scenarios[].draft` 新增：

```text
configurationSelection
  schemaVersion = 1
  actorInstanceIds[]
    characterId / instanceId
  enemyInstanceId
```

`workbenchConfigurationLibrary.js` 负责实例 ID、名称、上限、复制、重命名、选择、删除和方案解析。角色实例直接保存既有 `normalizeWorkbenchActorConfig()` 结果，敌人实例直接保存既有 `normalizeWorkbenchEnemyConfig()` 结果；选择配置或切换方案后，所选实例解析回活动草稿的 `actorConfigs` / `enemyConfig`。Project、Scenario、generation、runtime 和 calculator 仍只消费解析后的既有配置字段，不读取实例库，也没有新增公式或平行培养模型。

v1-v12 项目继续由统一解析器接收。迁移时从活动方案及各非活动方案现有 `actorConfigs` / `enemyConfig` 建立或复用配置实例，并为每条方案写入对应选择；相同实体和配置内容共用实例，不同内容保留为独立实例。v13 配置库与选择随本地草稿、JSON、分享链接、PNG 元数据、预设和撤销/重做交换。

## 383. ThreeValueMechanismConfiguration v1 / MechanismContext v2 / Calculator v3

阶段 8-K 在编译后的 Scenario 新增运行时来源合同：

```text
mechanismConfiguration
  schemaVersion = 1
  sourceKind / contractName / status / ready
  actors[]
    actorId / characterId / configurationInstanceId
    sourceStatus / sourcePaths / ready
    level / initialSp / loadout
    application.stats / initialEnergy / loadout
  enemy
    targetId / enemyId / configurationInstanceId
    sourceStatus / sourcePaths / ready
    level / hpMultiplier / defenseMultiplier
    toughnessMultiplier / initialToughnessRatio
    elementDefense.overrides
    application.hpBaseline / defensePreview / toughnessBaseline
    application.level / elementDefense
  policy / summary
```

Workbench Project metadata 新增规范化 `configurationSelection` 镜像，只包含活动方案的 actor/enemy 实例 ID；它不是第二份配置值，也不会携带整个 `configurationLibrary`。compiler 继续以 Project actor/enemy 和 metadata 中已解析的 `actorConfigs` / `enemyConfig` 为数值输入，实例 ID 只用于来源追踪。

`AzPrThreeValueMechanismContext` 从 v1 升级为 v2，新增 `configuration`、`configurationReady` 和 `configurationStatus`。`Action -> Hit -> ThreeValueDelta` 及 `ThreeValueDeltaCalculator` 从 v2 升级为 v3；delta/calculator summary 新增配置 readiness、状态、来源类型和实例 ID。`ThreeValueRuntimeCalculatorInvocation` 从 v1 升级为 v2，新增显式 `input.mechanismConfiguration` 及引用保持校验，runtime state/projection summary 同步汇总调用次数和实例 ID。

这些字段只声明来源身份和当前应用策略。已有 HP、韧性、能量 delta、baseline、曲线和日志保持不变；loadout 效果、敌人等级公式和元素防御公式仍标记为 unconfirmed/unapplied。该合同不写回 WorkbenchProjectFile v13，也不新增项目迁移。

## 384. ThreeValueMechanicsAdapter v1 / Action-Hit-Delta v4 / RuntimeInvocation v3

阶段 8-L 新增统一三轨机制调用合同：

```text
mechanicsAdapterRequest
  schemaVersion = 1
  contractName = AzPrThreeValueMechanicsAdapter
  contractVersion = 1
  trackKey / outputField
  action
  hit
  mechanismConfiguration
  sourceValue
    value
    hpDelta / toughnessDelta / energyDelta
    sourceKind / sourceIds / confidence / status
  stateBefore = null
  bindingStatus = generation-inputs-bound-runtime-state-pending

runtimeCalculatorInvocation.input
  contractName = AzPrThreeValueMechanicsAdapter
  action / hit
  mechanismConfiguration
  sourceValue
  stateBefore
  generationRequest
  mechanismContext / sourceDelta
```

`Action -> Hit -> ThreeValueDelta` 从 v3 升级为 v4，并把 `mechanicsAdapterRequest` 加入必需 delta 字段；generation entry validation 校验 action、hit、配置引用和 source value 与原 delta 一致。`ThreeValueRuntimeCalculatorInvocation` 从 v2 升级为 v3，统一由 mechanics registry 解析三轨或 `default` 注册项，再注入 runtime snapshot 的前状态。

`createThreeValueMechanicsAdapterRegistry()` 和 `registerThreeValueMechanicsAdapter()` 返回无 UI 注册表；`simulateScenario(scenario, { threeValueMechanicsAdapterRegistry })` 是顶层注入边界。旧 `runtimeCalculatorAdapters` 参数继续作为兼容来源。默认 adapter、异常回退、HP/韧性/能量 delta、曲线、日志和 summary 数值保持不变；本阶段没有新增真实公式或启用未确认培养效果。

## 385. ThreeValueMechanicsOperands v1 / Adapter v2 / Action-Hit-Delta v5

阶段 8-M 在 `mechanicsAdapterRequest.sourceValue` 下新增可计算 operands：

```text
sourceValue.operands
  schemaVersion = 1
  contractName = AzPrThreeValueMechanicsOperands
  contractVersion = 1
  trackKey / sourceKind
  kind / operation / status / ready
  expectedDelta
  inputs

kind = hp-raw-preview-product
  operation = round-clamped-product
  inputs.baseAttack / actionMultiplier / minimum

kind = explicit-self-energy-event-sum
  operation = sum
  inputs.eventDeltas[]

kind = validated-toughness-before-after
  operation = before-minus-after
  inputs.before / after / reportedDelta

kind = validated-self-energy-before-after
  operation = after-minus-before
  inputs.before / after / reportedDelta

kind = source-value-identity
  operation = identity
  inputs.value
```

`AzPrThreeValueMechanicsAdapter` 从 v1 升级为 v2，内置 adapter 不再默认返回 `sourceValue.value`，而是调用 `calculateThreeValueMechanicsOperands()`。runtime invocation 同时保存 `operandsCalculation`，校验 operands 是否存在、可算并与 `expectedDelta` 一致；runtime state、projection 和 consumer summary 汇总 ready、missing、mismatch、calculated 数量及 kinds。无效计算仍回退 generation delta。

`Action -> Hit -> ThreeValueDelta` 从 v4 升级为 v5，generation entry validation 要求每条 source value 携带 operands 合同且 `expectedDelta` 与 delta 一致；`ThreeValueRuntimeCalculatorInvocation` 从 v3 升级为 v4。HP raw preview、显式能量变化和已验证削韧/能量样本现在由内置 adapter 从原操作数重算；本阶段没有新增公式、启用候选值或改变三值结果。

## 386. AzPrMechanicsProfile v1 / Adapter v3 / Action-Hit-Delta v6

阶段 8-N 在编译后的 Scenario 新增 profile 选择：

```text
scenario.mechanicsProfile
  schemaVersion = 1
  contractName = AzPrMechanicsProfile
  contractVersion = 1
  profileId / profileVersion
  sourceKind / status / ready
  operandKinds[kind]
    operation
    trackKeys[]
    status / applied
  supportedOperandKinds[]
  tracks[trackKey]
    outputField
    appliedLayers[]
    unappliedLayers[]
  policy
  summary

scenario.mechanicsProfileSelection
  requestedProfileId
  resolvedProfileId / resolvedProfileVersion
  fallback / fallbackReason
```

默认 profile ID 为 `azpr-three-value-preview-v1`，支持 HP raw product、显式能量求和、已验证削韧/能量前后值和兼容 identity。它只把当前已有层标记 applied；敌人防御、抗性、暴击、增伤、动作削韧、充能、培养项和等级机制继续列为 unapplied。

`compileProject(project, gameData, { threeValueMechanicsProfile })` 可以绑定其他合法 profile。`AzPrThreeValueMechanismContext` 从 v2 升级为 v3，generation request 与 runtime input 保持同一 profile 引用；`AzPrThreeValueMechanicsAdapter` 从 v2 升级为 v3，operands evaluator 通过 profile capability 的 operation 分派计算，不再按 operand kind 写死计算分支。unsupported kind、轨道或 operation 会记录 capability fallback 并使用 generation delta。

`Action -> Hit -> ThreeValueDelta` 从 v5 升级为 v6，`ThreeValueRuntimeCalculatorInvocation` 从 v4 升级为 v5。runtime state、projection 和 consumer summary 新增 profile IDs、versions、statuses、profile fallback 数和 capability ready/missing 数。默认 profile 与上一阶段三值结果完全一致，本阶段没有启用任何未确认机制层。

## 387. MechanicsLayerInputs v1 / Adapter v4 / Action-Hit-Delta v7

阶段 8-O 为每种 profile operand capability 增加 `layerKeys[]`，并在 generation request 新增版本化 `AzPrThreeValueMechanicsLayerInputs v1`：

```text
mechanicsAdapterRequest.mechanicsLayerInputs
  contractName / contractVersion
  layers
    applied[] / unapplied[] / required[]
    inputKeys[layerKey] -> inputs key
  inputs[inputKey]
    value / source / ready
  missingRequiredCount

inputs
  actorStats
  actionMultiplier
  enemyDefense
  enemyElementDefense
  cultivationConfiguration
  operands
  initialEnergy
  stateBefore
```

generation 绑定除 `stateBefore` 外的全部实际值与来源；runtime 以同一合同副本绑定当前 snapshot 的 `stateBefore`。`required[]` 只包含当前 operand capability 真正使用的 applied 层，其他 profile applied 层保持非本次必需，unapplied 层只追踪输入、不参与计算。runtime invocation 校验 `missingRequiredCount === 0`，但默认 adapter 仍按既有 profile operation 与 operands 计算。

`AzPrThreeValueMechanicsAdapter` 从 v3 升级为 v4，`Action -> Hit -> ThreeValueDelta` 从 v6 升级为 v7，`ThreeValueRuntimeCalculatorInvocation` 从 v5 升级为 v6。默认 HP、韧性、角色能量、曲线、日志和 summary 数值不变；本阶段没有启用防御、元素防御、暴击、培养或等级公式。

## 388. MechanicsEvaluation v1 / Adapter v5 / Action-Hit-Delta v8

阶段 8-P 新增 runtime 主计算结果：

```text
runtimeCalculatorInvocation.mechanicsEvaluation
  contractName = AzPrThreeValueMechanicsEvaluation
  contractVersion = 1
  status / ready
  operandsKind / operation
  requiredLayerKeys[]
  usedLayers[]
    layerKey / inputKey / source / ready
  allRequiredInputsReady
  intermediate
  delta / expectedDelta / matchesExpected
  profileId / profileVersion / capabilityStatus
```

内置 adapter 不再调用独立 operands calculator，而是从 `mechanicsLayerInputs` 解析 required 层并执行当前 profile operation。operands 仍保存在 generation source value 和 layer inputs 的来源槽中，用于来源追溯、expected delta 比较及 evaluation 失败时的 generation fallback；runtime 不再保存 `operandsCalculation`、`calculatedFromOperands` 或 operands ready/mismatch/calculated 汇总。

`AzPrThreeValueMechanicsAdapter` 从 v4 升级为 v5，`Action -> Hit -> ThreeValueDelta` 从 v7 升级为 v8，`ThreeValueRuntimeCalculatorInvocation` 从 v6 升级为 v7。旧 `runtimeCalculatorAdapters` 参数从 projection、state snapshot、invocation 和 adapter resolver 删除，替换调用只接受 `threeValueMechanicsAdapterRegistry`。默认三值结果不变，缺失 required layer、unsupported capability 和 adapter 无效输出继续回退 generation delta。

## 389. MechanicsEvaluation v2 / Adapter v6 / Action-Hit-Delta v9

阶段 8-Q 把 profile capability 的单个 `operation / layerKeys` 改为有序步骤：

```text
mechanicsProfile.operandKinds[kind].steps[]
  key
  operation
  layerKeys[]

runtimeCalculatorInvocation.mechanicsEvaluation
  contractName = AzPrThreeValueMechanicsEvaluation
  contractVersion = 2
  status / ready / capabilityReady / delta
  stepResults[]
    key / operation
    usedLayers[]
      layerKey / inputKey / source / ready
    delta / ready / status
```

`AzPrThreeValueMechanicsAdapterRegistry` 新增纯函数 `operationHandlers` 注册入口。evaluation 按 profile 顺序执行 step，向后续 handler 提供 `previousDelta`；默认 product、sum、before-minus-after、after-minus-before 与 identity 已全部迁入内置 handler。handler 缺失、异常或 layer input 不完整时停止步骤链，并继续使用 generation delta 回退。

operands v1 不再携带重复的 operation；operation 只由 profile step 决定。`AzPrThreeValueMechanicsAdapter` 从 v5 升级为 v6，`Action -> Hit -> ThreeValueDelta` 从 v8 升级为 v9，`ThreeValueRuntimeCalculatorInvocation` 从 v7 升级为 v8。默认 HP、韧性、角色能量、曲线和日志结果不变，本阶段没有启用未确认机制层。

## 390. StateEffectProposal v1 / MechanicsProfile v2 / RuntimeSnapshot v2

阶段 8-R 为 profile track 增加标准状态作用描述，step 只声明负责的轨道：

```text
mechanicsProfile.tracks[trackKey].stateEffect
  readMetric / writeMetric
  target = targetEnemy | energyOwner
  applyMode = decrease | increase

mechanicsProfile.operandKinds[kind].steps[].stateEffectTrackKeys[]

runtimeCalculatorInvocation.stateEffectProposal
  contractName = AzPrThreeValueStateEffectProposal
  contractVersion = 1
  status / ready / failureReason
  sourceStepKey / trackKey
  readMetric / writeMetric
  targetKind / targetId
  applyMode / delta
  hitKey / frameIndex
```

`AzPrThreeValueMechanicsEvaluation v3` 输出实际负责 state effect 的 step key。runtime invocation 用受信任的 track 定义校验目标、读取状态和最终 delta；`AzPrThreeValueRuntimeStateSnapshot v2` 只把 ready proposal 写入对应 accumulator。HP/韧性固定作用于目标敌人，能量固定作用于 energy owner；无目标或未知轨道不会修改状态。

`AzPrMechanicsProfile` 从 v1 升级为 v2，`AzPrThreeValueMechanicsAdapter` 从 v6 升级为 v7，`Action -> Hit -> ThreeValueDelta` 从 v9 升级为 v10，`ThreeValueRuntimeCalculatorInvocation` 从 v8 升级为 v9。旧三值字段继续供曲线、日志与兼容消费，默认三值结果不变；本阶段没有新增伤害、防御、抗性或培养公式。

## 391. ConfigurationSource v1 / MechanismConfiguration v2 / RuntimeBinding v1

阶段 8-S 在 Workbench Project 构建边界新增派生合同：

```text
project.metadata.configurationSourceContract
  contractName = AzPrWorkbenchConfigurationSource
  schemaVersion = 1
  status / ready / sourceKind
  replayIdentity
  actors[] / enemy
    entityKind / entityId
    requestedInstanceId / configurationInstanceId
    sourceStatus / ready / selectionVerified
    resolvedConfig
    resolvedConfigFingerprint / instanceConfigFingerprint
  selectionIntegrity
    ready
    requestedInstanceCount / verifiedInstanceCount / issueCount
  policy / summary
```

来源合同同时读取活动方案选择、共享配置库和已解析模拟配置。实例必须匹配实体且实例配置 fingerprint 与 resolved config fingerprint 一致，才能写入正式 `configurationInstanceId`；缺失或错配只保留 requested ID 和诊断状态。`replayIdentity` 由选中实例身份与实际模拟配置稳定生成，排除配置显示名称和导出时间，因此本地草稿、JSON、分享码与 PNG 可以独立重建并比较。

`AzPrThreeValueMechanismConfiguration` 从 v1 升级为 v2，新增 `sourceContract / configurationReplayIdentity / runtimeBinding`：

```text
scenario.mechanismConfiguration.runtimeBinding
  contractName = AzPrThreeValueConfigurationRuntimeBinding
  schemaVersion = 1
  status / ready
  configurationSource
    contractName / schemaVersion / replayIdentity / replaceable
  mechanicsProfile
    profileId / profileVersion / replaceable
  runtimeConsumer = ThreeValueRuntimeCalculatorInvocation
```

runtime context、invocation summary、snapshot summary 和 projection summary 均传播 replay identity 与 binding ready/missing 数。四载体集成测试会对重新 compile/simulate 后的来源合同、binding、state effect proposals 及完整 `runtimeOutputs` 做等价比较。本阶段不改变 WorkbenchProjectFile v13，不新增公式，也不让未确认培养字段参与计算。

## 392. WorkbenchProjectFile v14 / MechanicsProfileSelection v1

阶段 8-T 将 Workbench 草稿与项目文件从 v13 升级为 v14，每条 `WorkbenchScenarioDraft` 新增：

```text
mechanicsProfileSelection
  contractName = AzPrWorkbenchMechanicsProfileSelection
  schemaVersion = 1
  profileId
  profileVersion
```

根级字段继续镜像活动方案；本地草稿、JSON、分享码、PNG、预设、方案复制与撤销/重做均通过统一 draft snapshot 交换。v1-v13 项目或缺失该字段的方案自动迁移到 `azpr-three-value-preview-v1@1`，当前本地 storage key 更新为 `promilia-axis-tool:workbench-draft:v14`，v13 key 进入兼容读取列表。

compiler 新增 `threeValueMechanicsProfiles` 受控 registry 输入，按持久化 ID 与版本精确匹配 profile。Scenario 的 `AzPrScenarioMechanicsProfileSelection v1` 和 `AzPrThreeValueConfigurationRuntimeBinding v1` 同时记录：

```text
selectionSourceKind
requestedProfileId / requestedProfileVersion
resolvedProfileId / resolvedProfileVersion
fallback / fallbackReason
```

未注册或无效 profile 不会从项目载荷执行任意逻辑，而是回退内置默认 profile；合法注册 profile 继续是纯数据，operation 只能通过既有受控 handler registry 执行。四种项目载体的集成测试同时重放两个选择不同 profile 的方案，并比较 binding、proposal、曲线与日志。

为恢复发布余量，skill core 生产投影对 `matches.labels/values = true` 的交叉校验行省略重复 labels/values，读取端从角色技能表恢复同值；不匹配行仍保留原值与 diagnostics。空 diagnostics 不再落盘。该变化由 projection audit 守门，不改变技能逻辑或三值结果。

## 393. MechanicsProfileCatalog v1 / ProfileCompatibilityReport v1

阶段 8-U 新增只包含受信任 profile 的生产 catalog：

```text
AzPrThreeValueMechanicsProfileCatalog v1
  catalogId / catalogVersion
  status / ready / issues[]
  defaultSelection
  entries[]
    profileId / profileVersion / sourceKind
    valid / validationStatus / validationIssues[]
  profiles[]
  summary
```

只有 `validateThreeValueMechanicsProfile()` 通过的 profile 会进入可解析 `profiles[]`；重复键、无效 profile 或默认 profile 缺失会使 catalog invalid。项目载荷只提供 `mechanicsProfileSelection`，不能把 profile 对象、operation handler 或函数注入生产 catalog。compiler 默认消费生产 catalog，兼容的 `threeValueMechanicsProfiles` 参数会先构造受校验的临时 catalog。

项目级报告覆盖工作区全部方案：

```text
AzPrWorkbenchProfileCompatibilityReport v1
  status / compatible / importAllowed
  catalog
    catalogId / catalogVersion / ready
  scenarios[]
    scenarioId / scenarioName
    status = exact | missing | invalid
    resolutionStatus = exact | fallback
    requestedProfileId / requestedProfileVersion
    resolvedProfileId / resolvedProfileVersion
    fallback / fallbackReason
  summary
    scenarioCount / exactCount / fallbackCount
    missingCount / invalidCount
```

所有方案都 exact 且 catalog ready 时才允许导入。Workbench 本地恢复、分享链接、JSON/PNG、预设和对比基准在修改当前状态前执行同一门禁；不兼容导入保留当前项目。Scenario 顶层输出 catalog 与 compatibility 摘要，`AzPrThreeValueConfigurationRuntimeBinding` 同步记录 catalog ID/版本和兼容性状态。production preview 将 `profile-compatibility-gate` 列为必需能力。本阶段不新增 profile 公式或 UI 控件。

## 394. WorkbenchProjectFile v15 / GameDataCatalog 与 GameDataReference v1

阶段 8-V 将 Workbench 草稿和项目文件从 v14 升级到 v15，根级新增：

```text
gameDataBinding
  contractName = AzPrWorkbenchGameDataBinding
  schemaVersion = 1
  catalogId / catalogVersion
  dataVersion
  sourceKind
```

`AzPrWorkbenchGameDataCatalog v1` 以 `workbench-seed.json` 为生产来源，统一索引 characters、enemies、equipment、kibos 和 soulessences，并为每张表保留本地 source、记录数与同一生成数据版本。项目兼容性报告覆盖工作区全部方案及共享配置库：

```text
AzPrWorkbenchGameDataCompatibilityReport v1
  status / compatible / importAllowed
  catalog / binding
  scenarios[]
    status = exact | missing | invalid
    references[]
      tableName / kind / requestedId / id
      expectedType / resolvedType
      status / compatible / path / source
      catalogId / catalogVersion / dataVersion
  configurationLibrary
  summary
```

解析器在 draft normalizer 之前生成报告，避免未知 ID 被回退或置空后丢失诊断。当前 binding 必须精确匹配；无 binding 的 v1-v14 项目在所有引用可解析时以 `legacy` 状态迁移；stale、missing 或 invalid 项目不能替换当前 Workbench。本地草稿、JSON、分享码、PNG、预设和对比基准共用该规则。

活动配置另生成 `AzPrWorkbenchGameDataReference v1`，角色、敌人和 loadout 引用包含实际 catalog `record`、来源、版本与稳定 `referenceIdentity`。`AzPrThreeValueMechanismConfiguration` 从 v2 升级为 v3，`AzPrThreeValueConfigurationRuntimeBinding` 从 v1 升级为 v2，并新增 `gameData` binding。已解析的装备、奇波和灵子记录仅用于来源追溯，`loadoutEffectsAppliedToCalculators=false`，不改变现有三值结果。

## 395. ActionSkillReference / MechanismContext v4 / GenerationContract v7

阶段 8-W 将 skills 加入 `AzPrWorkbenchGameDataCatalog v1`。每条 skill action 在兼容性报告和活动引用合同中新增：

```text
AzPrWorkbenchGameDataReference.actions[]
  actionId
  skillId / actorCharacterId / actionVariantIndex
  status / ready / failureReason
  skill
    record
    source / catalogId / catalogVersion / dataVersion
    expectedCharacterId / allowedCharacterIds / resolvedCharacterId
    variantCount
    variant
      index / kind / label / displayLabel / source
```

导入前按原始 action draft 区分 `skill-not-found`、`skill-actor-character-missing`、`skill-actor-character-not-in-team`、`skill-actor-character-mismatch` 和 `skill-action-variant-invalid`。这些问题不会先经 `normalizeWorkbenchActionDrafts()` 回退为默认技能或合法索引；兼容性报告保留原始 requested 值并禁止替换当前 Workbench。

compiler 把引用绑定到 `scenario.actions[].gameDataReference`，并用引用中的技能 record 构造 action source。`AzPrThreeValueMechanismContext` 从 v3 升级为 v4，标准 `Action -> Hit -> ThreeValueDelta` generation contract 从 v6 升级为 v7；generation Action、Hit、Delta 与 adapter request 传播相同引用，并汇总 skill reference ready/missing action 数。项目 schema 继续为 v15，现有倍率、动作时长、命中帧和三值结果不变。

## 396. GameDataReference v2 / HpOperandSourceBinding v1 / MechanicsOperands v2

阶段 8-X 为每个已解析技能动作增加两个稳定身份：`referenceIdentity` 标识动作实例与施放角色，`skillVariantReferenceIdentity` 标识 catalog、数据版本、技能、动作变体、倍率原始值和来源字段。`AzPrWorkbenchGameDataReference` 从 v1 升级为 v2，动作 variant 现在保留 `rawValue / multiplier / source`。

compiler 为可计算技能动作生成：

```text
AzPrHpOperandSourceBinding v1
  action
    actionId / skillId / actorId / actorCharacterId / actionVariantIndex
  skillVariantReference
    identity / actionReferenceIdentity / ready
    catalogId / catalogVersion / dataVersion
    skillId / characterId / actionVariantIndex
    rawValue / multiplier / sourceIdentity
  operands
    baseAttack
      value / source / actorId / characterId
    actionMultiplier
      value / rawValue / actionVariantIndex / sourceIdentity
  validation
    ready / status / issueCodes / issues
```

`AzPrThreeValueMechanicsOperands` 从 v1 升级为 v2。`hp-raw-preview-product` 保存 `sourceBindingRequired / sourceBindingReady / sourceBindingStatus / sourceBinding / sourceBindingValidation`；generation delta 和 runtime summary 汇总 ready/invalid 数。adapter evaluation 从 v3 升级为 v4，adapter 从 v7 升级为 v8，runtime invocation 从 v9 升级为 v10，标准 generation contract 从 v7 升级为 v8。

正常 binding 仍执行原 `round(baseAttack * actionMultiplier)` 并保持同一 HP delta。skill/variant identity、角色、倍率、来源字段、layer input 或 expected delta 漂移时，evaluation 保留明确 issue code，invocation validation 标记无效，但不会静默改用另一技能或倍率来源。项目 schema 继续为 v15，未接入防御、抗性、暴击、装备、奇波或灵子公式。

## 397. ThreeValueAppliedSourceBinding v1 / MechanicsOperands v3

阶段 8-Y 新增 `AzPrThreeValueAppliedSourceBinding v1`，用于 HP 之外的已应用来源：

```text
AzPrThreeValueAppliedSourceBinding v1
  kind = explicit-self-energy-events | validated-runtime-sample
  trackKey / sourceKind / identity / expectedDelta
  sources
    events[]
      eventIndex / eventType / actionId / actorId / timeMs
      resource / change / reason / confidence
    sample
      runtimeSampleEventKey / captureSessionId / eventIndex / eventType
      actionId / actorId / targetId
      roleEntityId / targetEntityId
      sourceElementConfigId / elementConfigId / pathId
      frameIndex / timeMs / before / after / delta
  ready / status / issueCodes / issues
```

`RESOURCE_CHANGE` 投影保留动作、角色、时间和事件序号；validated sample binding 直接来自已经通过 `threeValueMechanismSampleAdapter` 的 point。`AzPrThreeValueMechanicsOperands` 从 v2 升级为 v3，四类已应用 operand kind 共用 `sourceBindingRequired / Ready / Status / Kind / Identity / Validation`。

generation delta 新增 `appliedSourceBindingState`，取值为 `bound-ready / compatible-unbound / bound-drift`，并在 generation、runtime invocation、state snapshot 和 projection summary 汇总 ready、invalid、compatible-unbound 与 binding kinds。正式 binding 的事件、capture、作用实体、Element/path、帧位、before/after 或 delta 漂移会留下 issue code；旧 fixture 没有新身份时明确进入兼容未绑定，不误报为正式 binding 漂移。

`AzPrThreeValueMechanicsAdapter` 从 v8 升级为 v9，evaluation 从 v4 升级为 v5，runtime invocation 从 v10 升级为 v11，标准 generation contract 从 v8 升级为 v9。项目 schema 继续为 v15，现有 HP、韧性、角色能量、曲线和日志结果不变；没有新增倍率、公式或培养效果。

## 398. Applied source production guard / compact source ID ranges

阶段 8-Z 没有升级项目 schema 或三值合同版本。新增 `applied-source-binding-audit` 报告，按 applied delta 记录 `trackKey / state / kind / identity / status / issueCodes`，并把三轨缺失、`bound-drift` 和无法解释的 `compatible-unbound` 作为生产阻断条件。

`workbench-skill-core.json` 中连续的 `labelIds[] / valueIds[]` 改为紧凑投影：

```text
labelIdRange = [firstId, count]
valueIdRange = [firstId, count]
```

`resolveSkillLevelCrossCheck()` 在领域访问层恢复原字符串 ID 数组；非连续或旧投影仍兼容原数组字段。完整 `skill-level-crosscheck.json` 不变，动作倍率来源、skill variant source identity 和运行结果不变。

## 399. WorkbenchTimelineTopology v1 / fixed three-slot team

Stage 9-A 新增派生合同 `AzPrWorkbenchTimelineTopology v1`。项目 schema 继续为 v15，拓扑存放在运行时 Project 的 `metadata.timelineTopology`，无需为持久化文件复制一份可漂移结构；本地草稿、JSON、分享链接和 PNG 仍持久化 `teamSlots / actorConfigs / enemyConfig`，回导后重新生成并比较同一拓扑。

```text
timelineTopology
  actorGroups[3]
    slotId / position / characterId / actorId
    actionLane { laneId, kind = actor-action, editable }
    kiboLane { laneId, kind = actor-kibo, kiboId, appliedToCalculators = false }
    energyCurve { laneId, kind = actor-energy-curve, trackKey, actorId }
  enemyGroup
    eventLane { laneId = enemy-events, kind = enemy-event }
    hpCurve { laneId = enemy-hp-curve, trackKey = enemyHpDamage }
    toughnessCurve { laneId = enemy-toughness-curve, trackKey = enemyToughnessDamage }
  policy / summary
```

`normalizeWorkbenchTeamSlots()` 与 `normalizeWorkbenchActorConfigs()` 现在固定输出 3 个唯一、可解析角色；旧双角色项目在导入时补齐第三槽和对应空配置实例，现有主副角色 selection 字段继续兼容。敌人事件的冲突轨道从 `system` 改为 `enemy-events`，annotation 仍保留在 `system`。奇波配置只决定关联轨的显示与来源边界，未确认效果仍不参与三值计算。

## 400. Runtime state curves to timeline step geometry

Stage 9-B 不升级项目 schema 或 runtime 合同。`TimelineGridPreview` 新增只读 `runtimeStateCurves` 输入，Workbench 和 PNG 导出都传入既有 `simulationResult.runtimeOutputs.stateCurves`；曲线几何是运行时派生视图，不进入本地草稿、JSON、分享链接或 PNG 元数据，因此项目载体仍只保存动作和配置来源，回放后由标准 runtime 重建同一结果。

```text
runtimeStateCurves
  enemy
    stateMetrics.hp / stateMetrics.toughness
    points[] { trackKey, timeMs, frameIndex, stateSnapshot.after }
  resources.curvesByActor[]
    actorId / stateMetric
    points[] { trackKey, timeMs, frameIndex, stateSnapshot.after.selfEnergy }

timeline curve view
  initialValue / currentValue / maxValue
  breakpoints[] { actionId, timeMs, frameIndex, currentValue, xPercent, yPercent }
  stepPoints = 0 -> event horizontal -> event vertical -> ... -> 100
```

只有 runtime 的 applied points 参与阶跃线；候选、采样诊断和 placeholder marker 继续使用原有独立图层，不改变实际状态。HP/韧性使用 runtime 已有的零值下限，角色能量保留 runtime 当前值；三者不新增公式。刻度 viewport 与轨道 viewport 共享 zoom width 并同步 `scrollLeft`，所以动作、命中、断点和网格使用同一横向坐标。

## 401. Workbench timeline-first layout contract

Stage 9-C 不升级项目 schema、timeline topology 或 runtime 合同。Workbench 的可见布局改为两层：`primary-flow` 独占全宽首行并持续承载 `TimelineGridPreview`，`review-workspace` 与动作库、检查区位于第二行；运行结果阶段不再改变时间轴与复盘区的先后顺序。1180px 以下切为两列，760px 以下依次展开 `primary-flow -> review-workspace -> action-library -> side-stack`。

轨道高度仍是派生视图状态：角色动作轨默认 64px，奇波轨 36px，状态曲线 40px，轨间距 4px；动作重叠槽、效果区间和候选诊断会通过现有 lane layout 计算增加高度。该密度信息不写入本地草稿、JSON、分享链接或 PNG 元数据，因此不同载体仍由同一动作、配置、`timelineTopology` 和 `runtimeStateCurves` 重建布局与结果。

## 402. Project schema v16 / WorkbenchTimelineEntry v1 / KiboEvent

Stage 10-A 将 Workbench 项目 schema 从 v15 升级为 v16，并新增 tracking-only `kiboEvent` 动作。旧 v15 本地草稿继续作为迁移输入读取，新草稿使用 `promilia-axis-tool:workbench-draft:v16`；JSON、分享链接和 PNG 元数据统一输出 v16。

```text
kiboEvent action
  type = kiboEvent
  actorCharacterId / actorId
  kiboId
  eventType / note
  appliedToCalculators = false

WorkbenchTimelineEntry v1
  actionType / label / source
  legalLaneKind
    skill | switch | resource -> actor-action
    kiboEvent -> actor-kibo
    enemyEvent -> enemy-event
```

`workbenchTimelineEntry` 是时间轴编排源和合法落轨判断的统一领域入口。角色动作只可在角色动作轨之间重绑，奇波事件只可在奇波轨之间重绑并随目标角色解析当前 `kiboId`，敌人事件只进入敌人事件轨。compiler 和 runtime 会保留奇波事件的角色、奇波和来源身份，并输出 `KIBO_EVENT` 日志；该事件不生成 Hit 或 `ThreeValueDelta`，所以不会改变角色能量、敌人 HP 或敌人韧性。五种项目载体仍以持久化动作和配置重建 `timelineTopology` 与 runtime curves，不持久化 UI 拖放状态。

## 403. WorkbenchTimelineBatchLaneMovePlan / atomic multi-track edits

Stage 10-B 不升级项目 schema、runtime 或三值合同。`workbenchTimelineEntry` 新增派生的批量换轨计划：

```text
WorkbenchTimelineBatchLaneMovePlan
  actionIds / primaryActionId
  sourceOwnerId / targetOwnerId / changesOwner
  targetLaneId / targetLaneKind
  entries[]
    actionId / laneKind / sourceOwnerId

move-selected-actions request
  actionIds / primaryActionId
  offsetMs / targetLaneId
```

换轨计划要求所有选中动作都属于同一个角色，且每项都为 `actor-action` 或 `actor-kibo`；目标轨种类必须匹配主拖动动作。这样角色动作和奇波事件可一起迁移到目标角色的配对轨道，而敌人事件、多来源角色选择和 system 动作不会被误重绑。水平偏移和角色重绑在 Workbench 中一次提交并只生成一个历史快照；动作关系由现有 gap synchronizer 在提交后重建相同相对间隔。

批量计划与框选状态均为 UI/领域派生状态，不进入持久化格式。剪贴板继续保存选中动作和组内关系，方案复制、本地草稿、JSON、分享链接和 PNG 回放从 v16 动作与配置重建同一拓扑、关系和 runtime outputs。奇波事件仍为 tracking-only，批量换轨不会使装备、奇波、灵子或其他未确认效果进入 calculator。

## 404. Timeline frame cursor / runtime point review

Stage 10-C 不升级项目 schema、runtime 或三值合同。Workbench 新增受控的瞬态 `timelineCursorFrameIndex`，并由 60fps 帧索引派生 `timeMs`。该状态不写入本地草稿、JSON、分享链接或 PNG 元数据，项目回放仍由持久化动作、配置和标准 runtime outputs 重建。

```text
timeline cursor view
  frameIndex / timeMs
  source = grid | cursor | action | state-point | runtime-log
  stateAtFrame
    actorEnergy[3]
    enemyHp
    enemyToughness
```

`TimelineGridPreview` 消费既有 `runtimeStateCurves` 和 state point context，将每条曲线的 initial value 与 `frameIndex <= cursorFrameIndex` 的最后一个 applied point 合成为该帧状态。动作选择定位动作起始帧，曲线断点和 runtime 日志通过 state point identity 定位准确事件帧；空白网格和游标拖动只改变瞬态帧位置，并清除不再匹配的 runtime point 选中状态。编辑动作后 runtime outputs 更新，帧游标位置不变，五条曲线按新的事件位置重新求值。

游标、动作块、命中/状态点、曲线断点和时间网格继续使用同一个 track width 与帧百分比坐标。缩放和横向滚动只改变派生视图，未改变动作、状态点或项目载体内容；候选值、未应用奇波效果及其他诊断层不参与该帧状态计算。

## 405. Timeline playback view state / cycle range

Stage 10-D 不升级项目 schema、runtime 或三值合同。Workbench 在既有 `timelineCursorFrameIndex` 上增加纯瞬态播放状态：

```text
timeline playback view
  running
  rate = 0.5 | 1 | 2
  rangeMode = axis | section
  range
    startFrame
    endFrame
    lastFrame
    loop
    sectionId
```

全轴范围为 `0..durationFrame`，抵达 `durationFrame` 后暂停。区段范围由既有 `AzPrCycleSectionProjection` 的 `startMs/endMs` 转换为 `[startFrame, endFrame)`，逐帧和连续播放使用同一正模运算回绕。时钟通过 `requestAnimationFrame` 按 `elapsedMs * scenario.fps * rate` 累计完整帧，并保留不足一帧的余数；任何手动游标定位都会暂停播放。

`EventLogPanel` 仅按 `cursorFrameIndex` 派生 `data-cursor-current`，不会改写 runtime 选中点或 sim log。播放状态在项目应用、重置与组件卸载时清除，不进入本地草稿、JSON、分享链接、PNG 或预设；cycle boundaries 仍是唯一持久化范围来源，五条状态曲线继续只消费 applied runtime outputs。

## 406. Workbench skill core projection v2 / implied defaults

Stage 10-E 只升级生产内部 `workbench-skill-core.json` 为 schema v2，不改变 Workbench 项目、runtime 或三值合同。完整生成源表保持原结构；core 投影对规范等级行省略可无歧义恢复的默认字段：

```text
skillLogicIndex.items[].levels[index]
  level       := index + 1
  levelIndex  := index
  subSkillId  := items[].subSkills[0].subSkillId when exactly one exists

skillLevelCrossCheck.items[].levels[index]
  level       := index + 1
  levelIndex  := index
  status      := matched
  matches     := { labels: true, values: true }
```

非规范 level/index、多 subSkill 映射、非 matched 状态和任一 false match 继续显式写入。`skillLogicModel` 与 `skillLevelCrossCheck` 是唯一默认恢复入口；下游仍获得原有 `level/levelIndex/subSkillId/status/matches`，字段路径、倍率、HP operands、诊断和 runtime outputs 不变。数据投影审计从完整源文件重新生成 v2 并要求深度一致，bundle audit 的总 JS gzip 硬门槛从 740,000B 收紧到 735,000B。

长轴浏览器报告新增播放守门字段：`playback.startFrame/endFrame/advancedFrames`、滚动起止与差值、速度、推进预算，以及 rAF requested/canceled/active。它们是测试报告，不进入任何项目或运行时合同。

## 407. Contribution window projection v2 / runtime point anchors

Stage 11-A 将内部 `AzPrCycleSectionProjection` 升级为 schema v2，并声明共享的 `AzPrContributionWindowProjection`。项目 schema、runtime output 和三值 calculator 合同不变；窗口分析只筛选和分组现有 applied hit transactions。

```text
AzPrCycleSectionProjection v2
  fullAxis
  sections[]
  windows = [fullAxis, ...sections]

ContributionWindow
  windowId / kind = axis | section
  startMs / endMs / durationMs
  metrics
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
  actors[]
    actorId / characterId
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
    transactionCount / actionCount
  actions[]
    actionId / actorId
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
    hitCount / effectEventCount
    statePointId / frameIndex / timeMs
```

HP 与韧性贡献归属 transaction actor；能量贡献归属 `energyOwnerActorId`，缺失时回退到 transaction actor。动作的 `statePointId` 由 transaction `sourceDeltaIds` 与既有 runtime state point contexts 关联，用于统一帧游标、曲线、日志和动作编辑定位。这些窗口、聚合与锚点均为响应式派生视图，不写入本地草稿、JSON、分享链接、PNG 或预设；回放后由同一项目与 runtime outputs 重建。

## 408. Scenario comparison v2 / paired contribution windows

Stage 11-B 将内部 `AzPrWorkbenchScenarioComparison` 升级为 schema v2。Workbench 项目仍为 v16，runtime outputs、三值 calculator、本地草稿和交换载体均不升级；比较结果由两份 `AzPrContributionWindowProjection` 派生。

```text
AzPrWorkbenchScenarioComparison v2
  requestedWindowId / windowId
  windows[]
    windowId / kind / label
    currentAvailable / baselineAvailable / comparable
    currentRange / baselineRange
  current / baseline
    sourceKind / sourceId
    window
    metrics / actors / actions / effects
  actors[].metrics
    enemyHpDelta / enemyToughnessDelta / selfEnergyDelta
      current / baseline / delta / changed
  actions[]
    currentActionId / baselineActionId
    currentStatePointId / baselineStatePointId
    currentFrameIndex / baselineFrameIndex
    metrics
```

可选窗口取两侧窗口 identity 的并集，只有双方都存在时 `comparable=true`；请求不可比较窗口时回退到双方共有的全轴。无 cycle boundary 的 `AzPrContributionWindowProjection.windows` 现在只包含 `full-axis`，内部 `sections[0]` 仍保留供 cycle playback 兼容，但不再暴露为重复的“循环 1”分析窗口。

当前侧定位继续使用活动项目；工作区基准侧通过既有 scenario switch 恢复其持久化 draft，快照/预设/导入基准则通过 `addWorkbenchScenarioFromDraft` 形成独立方案。切换后 state point identity 和 frame 由目标方案自己的标准 runtime 重建，不把比较结果写回项目，也不把 candidate/unapplied 数据升级为 applied 输入。

## 409. Workbench skill core projection v3 / inter-level ID series

Stage 11-C 只升级生产内部 `workbench-skill-core.json`。Workbench 项目继续使用 v16，runtime output、三值 calculator、完整 `skill-level-crosscheck.json` 与诊断证据均不改变。对于跨等级呈稳定等差变化的 ID 范围，core v3 在技能项上保存序列定义：

```text
skillLevelCrossCheck.items[]
  labelIdSeries = [baseId, stride, defaultCount?]
  valueIdSeries = [baseId, stride, defaultCount?]

skillLevelCrossCheck.items[].levels[]
  labelIdCount?  # 仅当该级数量偏离序列默认值
  valueIdCount?  # 仅当该级数量偏离序列默认值
```

读取层按等级位置恢复 `labelIdRange/valueIdRange`；单等级技能和不能由等差序列表达的范围继续保留直接 range。v2 的直接 `labelIdRange/valueIdRange` 仍可读取，生成审计从完整源重新投影并深比较等级 1、等级 12 与 mismatch 结果。该压缩不进入本地草稿、JSON、分享链接、PNG 或预设，也不改变任何 applied delta、状态曲线或来源绑定。

## 410. Workbench analysis report v1 / frozen applied runtime snapshot

Stage 12-A 新增独立交换合同 `workbench-analysis-report` v1。它不是 Workbench 项目 schema，也不会写入本地草稿、分享链接、项目 PNG 或 runtime output；报告通过统一文件接收器单独分流。

```text
WorkbenchAnalysisReport v1
  game = azur-promilia
  type = workbench-analysis-report
  analysisKind = contribution-window | scenario-comparison
  exportedAt / title
  project
    schemaVersion / id / name / fps / durationMs
  calculationBoundary
    sourceKind = applied-runtime-outputs
    readsRuntimeOutputsOnly = true
    appliedToCalculators = false
    excludedSourceKinds = [candidate, unapplied]
  sources[]
    role = current | baseline
    label / sourceKind / sourceId
    projectId / projectName / windowId
    scenarioDraft
  appliedSourceBindings[]
    role
    transactions[]
      transactionId / actionId / hitId
      actorId / energyOwnerActorId
      frameIndex / timeMs
      sourceDeltaIds[]
      delta.enemyHp / enemyToughness / selfEnergy
  analysis
    window | comparison
  summary
```

创建器只复制既有贡献窗口、方案比较和 applied hit transactions，不重新聚合或计算三值。解析器要求角色来源唯一且完整，规范化嵌入的 `scenarioDraft`，并验证分析动作与每条 transaction 的 `actionId` 均存在于对应来源草稿、`sourceDeltaIds` 非空且 transaction/source-delta identity 不重复；任一引用漂移都会拒绝整个报告。合法报告的来源通过 `addWorkbenchScenarioFromDraft` 加入当前工作区，再由标准 compiler/runtime 重建 state point 与曲线，冻结报告本身不作为 calculator 输入。

## 411. Workbench analysis report PNG metadata v1

Stage 12-B 新增独立 PNG 元数据类型 `workbench-analysis-report-png` v1，使用 tEXt key `PromiliaAxisAnalysisReport`。它与项目 PNG 的 `PromiliaAxisToolData` 并存但不共享类型判定；统一文件接收器先尝试项目元数据，再尝试分析报告元数据。

```text
WorkbenchAnalysisReportPngMetadata v1
  game = azur-promilia
  type = workbench-analysis-report-png
  exportedAt
  reportSchemaVersion = 1
  reportType = workbench-analysis-report
  analysisKind = contribution-window | scenario-comparison
  sourceCount / actionReferenceCount
  payloadEncoding = base64url-json
  payload
```

`payload` 是经 UTF-8 base64url 编码的完整、已规范化 `WorkbenchAnalysisReport` v1。读取 PNG 时先验证 PNG signature、chunk 边界和 CRC，再验证元数据 envelope，解码 payload 后重新调用 `validateWorkbenchAnalysisReport`；任一环节失败都返回无效文件，不恢复部分来源。项目分享码与报告 PNG 现共用 `src/utils/base64Url.js` 的 UTF-8 编解码实现，但各自 schema、metadata key 和解析入口保持独立。PNG 画面只是报告的可视交付层，不进入项目、runtime 或 calculator 合同。

## 412. Workbench analysis report reproducibility audit v1

Stage 12-C 新增只读 `AzPrWorkbenchAnalysisReportReproducibilityAudit v1`。它不是报告 schema 的新版本，也不写回 JSON/PNG 元数据；每次打开报告时由当前生产游戏数据、profile catalog、compiler、runtime 和窗口投影即时生成。

```text
AzPrWorkbenchAnalysisReportReproducibilityAudit v1
  status = exact | drift | incompatible
  analysisKind / reportSchemaVersion
  reasonCode / reason / failedRole
  sources[]
    role / sourceId / windowId
    requestedProfileId / resolvedProfileId
    profileStatus / gameDataStatus
    actionCount / appliedTransactionCount
  differences[]
    path
    kind = value-changed | type-changed | missing-current | unexpected-current
    expected / actual
  summary
    sourceCount
    differenceCount / reportedDifferenceCount / omittedDifferenceCount
    frozenAppliedTransactionCount / replayedAppliedTransactionCount
  calculationBoundary
    readsEmbeddedSourceDrafts = true
    readsCurrentRuntimeOutputs = true
    writesProjectState = false
    overwritesFrozenReport = false
    appliedToCalculators = false
```

审计先重新验证 `WorkbenchAnalysisReport v1`，再对每个来源执行 profile/game-data exact 门禁和标准 compile/runtime。贡献报告重建相同 `windowId` 的 `ContributionWindow`；方案比较重建双方同一比较窗口。仅比较冻结 `analysis`、`appliedSourceBindings` 与派生 `summary`，完全一致为 `exact`；可重放但字段不同为 `drift`，记录完整差异计数并最多返回 12 条最小路径；来源、profile、游戏数据或窗口无法精确解析时为 `incompatible`，不接受 fallback 结果。审计对象不进入项目载体、runtime state 或 calculator 输入。

## 413. Workbench timeline topology v2 / six independent energy owners

M1-B 将派生的 `AzPrWorkbenchTimelineTopology` 升级到 v2。Workbench 项目继续使用 v16；角色、奇波和敌人选择仍由既有 `teamSlots / actorConfigs / selection` 持久化，拓扑在项目构建时重建，因此旧项目不需要迁移。

```text
timelineTopology.actorGroups[]
  actionLane
  energyCurve
    trackKey = selfEnergyChange
    actorId
  kiboLane
    kiboId / kiboName
  kiboEnergyCurve
    trackKey = kiboEnergyChange
    slotId / actorId / characterId
    kiboId / kiboName
    trackingOnly = true
    appliedToCalculators = false

runtimeOutputs.resources
  curvesByActor[]  # 3 role energy owners
  curvesByKibo[]   # 3 kibo energy owners
  summary
    actorCount / kiboCount
    energyCurveCount = 6
```

`curvesByKibo` 当前由 `AzPrKiboEnergyRuntimeCurves v1` 生成独立零值基线。未确认奇波机制不会生成 applied point，也不会进入三值 calculator、state snapshot 或 sim log；时间轴仍绘制从 0 到轴末的完整平线。敌人 HP 与韧性沿用既有独立曲线，因此 Workbench 当前总状态曲线数为 8。五载体回放测试比较同一 topology、奇波所有者和 runtime resource curves。

## 414. Action library pointer drag / existing timeline entry contract

M1-C 没有升级 Workbench 项目 v16，也没有新增持久化或 calculator 字段。动作库拖拽先把技能、资源、奇波事件或敌人事件规范化为既有 `WorkbenchTimelineEntry`，Workbench 仅在一次指针操作期间保存临时拖拽状态：

```text
ActionLibraryPointerDrag (transient only)
  entry: WorkbenchTimelineEntry
  pointerId / startX / startY
  active / targetLaneId
```

落点继续由 `resolveWorkbenchTimelineLaneTarget` 和 `isWorkbenchTimelineEntryAllowedInLane` 校验，再调用既有 `insertTimelineEntry({ entry, laneId, startMs })`。`startMs` 使用 60fps 帧吸附；后续动作草稿、runtime outputs、六条能量轴、敌人 HP/韧性、日志和项目交换均沿用原合同。因此本阶段不需要 schema migration，指针状态也不会进入本地草稿、JSON、分享链接或 PNG。

## 415. Built-in M1 demo / existing Workbench v16 contracts

M1-D 没有升级 Workbench 项目 schema。`createDefaultWorkbenchDemoDraftState()` 使用现有 v16 草稿、方案工作区、动作、角色配置和 runtime sample capture 合同生成首次打开时的示例；重置或新建方案仍使用基础草稿，不会重复注入示例。

```text
DefaultWorkbenchDemoDraft (Workbench v16)
  scenario name = 示例方案 · 预览数据
  actorConfigs[3].loadout.kiboId
  actionDrafts
    actor skill actions
    explicit actor resource action
    kibo event
    enemy event
  runtimeSampleCaptures
    built-in preview toughness event
```

示例资源动作只写入所属角色的既有 `selfEnergyChange`；3 条奇波能量轴继续来自 `curvesByKibo` 的 tracking-only 零值基线。内置韧性事件的来源明确包含 `example/preview`，因此不能通过 production capture 真实性门禁，也不会成为新的机制证据。方案复制、本地草稿、JSON、分享链接和 PNG 直接序列化现有字段，无新增迁移或兼容分支。

## 416. Six-energy runtime point accounting

M1 后置一致性收口没有升级项目或运行时 schema，只为既有可选 summary 增加角色/奇波事件点数拆分：

```text
runtimeOutputs.resourceCurves.summary
  actorPointCount
  kiboPointCount
  pointCount = actorPointCount + kiboPointCount

runtimeOutputs.summary / outputContract.summary / consumer.summary
  resourceCurveActorPointCount
  resourceCurveKiboPointCount
  resourceCurvePointCount
```

`outputConsistency` 现在分别核对角色与奇波点数，并把 `curvesByKibo[].points` 纳入统一状态点引用审计。旧载体没有这些拆分字段时仍由 consumer 从两组曲线计算，不需要迁移；当前 tracking-only 奇波曲线的 `kiboPointCount` 为 0。

## 417. Kibo energy runtime semantics v2

`AzPrKiboEnergyRuntimeCurves` 从 v1 升级为 v2，但项目仍为 Workbench v16，数值与曲线点不变。每条奇波曲线新增只读来源语义：

```text
curvesByKibo[]
  resource = kibo-energy
  semanticResource = pet-ultimate-readiness
  sourceSemantics
    sourceKind = azpr-pet-ultimate-cooldown-observation
    status = observable-contract-confirmed-values-unresolved
    observation
      api = PetUltimateCdTime
      remainingValue = cdTime
      totalValue = totalTime
      readyWhen = cdTime <= 0
      uiFillExpression = cdTime / totalTime
      valueUnit = seconds
    initialValueSourceStatus = unresolved
    totalValueSourceStatus = unresolved
    eventValueSourceStatus = unresolved
    trackingOnly = true
    appliedToCalculators = false
```

时间轴拓扑的 `kiboEnergyCurve` 同步记录 `semanticResource` 与 `valueSourceStatus`，但不持久化新的战斗数值。旧项目重建拓扑和 runtime 时会自动获得这些字段，无需迁移；在真实 `totalTime` 与事件来源接入前，奇波轴仍保持 0 基线、0 点和平线。

## 418. Workbench kibo action catalog v1

生成层从 `pet.json` 与 AzPr Extractor 导出的 Skill Control root 建立完整奇波动作映射。`kibos.json` 保留来源审计所需的原始技能集合、源帧数、源帧率、源时长、60fps 规范时长和提取文件；生产 Workbench 使用独立静态目录，避免把完整审计字段打进主 JS：

```text
workbench-seed.json schema v3
  catalogs.kiboActions = workbench-kibo-action-catalog.json

workbench-kibo-action-catalog.json v1
  kind = workbench-kibo-action-catalog
  items[]
    kiboId
    actions[3]
      skillId
      kind = signature | active | break
      name
      durationFrames  # normalized to Workbench 60fps

WorkbenchActionDraft v16-compatible optional fields
  name
  timingSource
  needsTimingData
```

Workbench 项目 schema 仍为 v16；新增动作字段均为可选字段，旧项目缺失时继续按原奇波事件回退。新目录只负责动作身份与已确认时长，不提供能量或战斗效果；`createKiboEventAction`、compiler 和 sim log 只有在存在 `timingSource` 时才携带真实 `skillId`。因此目录加载失败不会把未知时序伪装成已确认数据，奇波动作仍保持 `appliedToCalculators = false`，六条能量轴结果不变。

## 419. Unified Workbench action visual identity

动作目录与运行时动作新增可选视觉身份字段，项目仍为 Workbench v16，无 schema migration：

```text
workbench-kibo-action-catalog.json v1
  items[].actions[]
    icon  # official Texture2D filename

WorkbenchActionDraft / RuntimeSkillAction / WorkbenchTimelineEntry
  icon?       # kibo drafts persist this field; role actions derive it from skill data
  actionKind? # role action semantic kind

WorkbenchActionVisualIdentity (derived, not persisted as a second model)
  name
  typeLabel
  durationFrames
  iconUrl = /assets/actions/{icon}
```

`scripts/sync-workbench-action-icons.mjs` 从 AzPr Extractor 的官方 `SkillIcon` 目录把生成数据实际引用的文件复制到 `public/assets/actions/`；文件名必须是不含路径分隔符的 `.png`，避免项目载体写入任意资源路径。奇波动作在复制、本地草稿、JSON、分享链接和 PNG 中保留可选 `icon`，旧载体缺失时使用通用动作图标；角色动作从正式技能目录按 `skillId` 重新获得图标和类型。该合同只影响展示身份，不进入 compiler/calculator，不改变六条能量轴、敌人 HP/韧性或 applied/unapplied 结果。

## 420. Runtime timeline event projection

本阶段没有修改 Workbench v16 schema，也没有新增 runtime output contract。时间轴只从现有 `runtimeStatePointContexts` 派生瞬态事件投影：

```text
RuntimeTimelineEventMarker (derived, not persisted)
  actionId
  kind = hit | resource
  frameIndex
  statePointIds[]
  title
```

同一动作、同一准确帧的 HP、韧性与能量 state point 按 `actionId + frameIndex` 聚合为一个命中节点；独立资源 state point 继续按自身 identity 形成资源节点。点击节点复用既有 `select-runtime-state-point` 主流程，统一驱动帧游标、曲线断点选中和检查器详情，不引入第二套选择状态或帧归一化。

`AnalysisPanel` 不再显示重复的逐段 `damageTimeline` 原始列表，但 simulation 仍保留该输出供兼容 consumer 和 summary 使用。`runtimeOutputs.resourceCurves` 的 3 条角色能量曲线与 3 条奇波能量曲线均未变化；本阶段没有新增 mechanics、calculator 或 applied delta。

## 421. Runtime event collision layout

`RuntimeTimelineEventMarker` 仍是非持久化投影，字段和 runtime contract 均未变化。仅布局阶段由“同帧计数”改为按准确帧百分比与当前 `timelineZoom` 分配最低可用层级：默认缩放下像素可能重叠的相邻事件进入不同 `timelineEventSlot`，放大后间距足够则复用同一层级。

该布局只影响事件按钮的 `top` 与轨道所需显示高度，不改变 `frameIndex`、`statePointIds`、曲线点、日志、项目交换或 6 条能量轴。点击仍通过既有 `select-runtime-state-point` 合同选择准确 state point。

## 422. Workbench viewport-preserving runtime review

本阶段没有修改 Workbench v16、runtime output、选择状态或项目交换 schema。`EventLogPanel` 在同步选中日志时只调整 `.runtime-log-list.scrollTop`；Workbench 侧边检查器只调整自身滚动位置。动作编辑仍复用既有 `workbenchActionEditSource` 与 runtime sync request，但定位编辑控件后恢复文档原滚动坐标，避免复盘流程离开时间轴主视口。

该变化只约束 UI 容器的滚动所有权，不改变 `statePointId`、`frameIndex`、日志顺序、曲线断点、五载体回放或 6 条能量轴。

## 423. Fixed-slot character identity migration

本阶段没有升级 Workbench v16 或新增持久化字段。`teamSlots[]` 继续以 `slotId = team-slot-1/2/3` 作为稳定位置身份；用户替换或交换角色时，Workbench 从变更前后槽位建立瞬态 `oldCharacterId -> newCharacterId` 映射，并统一迁移：

```text
actionDraft.actorCharacterId
switchAction.targetCharacterId
actionLibraryCharacterId
```

迁移后的动作继续进入既有 `normalizeWorkbenchActionDrafts(actionDrafts, selection, teamSlots)`，因此技能、轨道与 runtime 均按新角色合法化。映射不写入项目文件；本地草稿、JSON、分享链接和 PNG 仍只保存现有 `teamSlots` 与 action draft。3 条角色能量轴和 3 条奇波能量轴继续从槽位拓扑派生，总数与所有者合同不变。

## 424. Explicit empty action list

Workbench v16 项目 schema 未升级，但草稿归一化现在区分“显式空列表”与“旧数据缺失字段”：

```text
actionDrafts = []              # 合法空方案，原样保留
actionDrafts = missing/non-array # 兼容旧草稿，生成一个默认动作
selectedActionId = ""          # 空方案无选中动作
```

`createWorkbenchProject()` 接受 `actions: []`，compiler 与 runtime 输出零动作、零事件以及完整初始状态曲线。删除单个动作、多选动作或整个生成批次都可以产生空列表；无选中动作时，新增入口从当前动作库角色与方案选择推导首个动作的默认上下文。

本地草稿、JSON、分享链接和 PNG 继续使用现有字段，因此无需迁移。3 条角色能量轴、3 条奇波能量轴与敌人 HP/韧性在空方案中均保持全长初始平线；奇波能量仍为 `tracking-only / unapplied`。

## 425. Controlled actor state and runtime timeline

`AzPrInitialRuntimeState` 从 v1 升级为 v2，新增显式初始前台；旧草稿或导入项目缺失该字段时，由固定队伍槽位 1 合成兼容值：

```text
initialRuntimeState.controlledActor
  actorId
  characterId
  actorName
  baselineStatus = baseline-project-initial-controlled-actor
                 | baseline-inherited-from-cycle-boundary
```

运行时新增补充合同 `AzPrControlledActorTimeline` v1：

```text
controlledActorTimeline
  initialActor / finalActor
  transitions[]
    actionId
    frameIndex / timeMs
    sourceActor / beforeActor / targetActor / afterActor
    status
    applied
  intervals[]
    actorId / characterId
    startFrameIndex / endFrameIndex
    sourceTransitionId
```

`AzPrThreeValueRuntimeOutputs` 从 v3 升级为 v4，并通过 `supplementalOutputNames = [controlledActorTimeline]` 暴露该时间状态；既有六项 canonical output、三值 delta、6 条能量轴和 output count 均不改变。切人只更新控制身份，不写入 HP、韧性或能量轨道。

循环边界使用 `strictlyBefore` 读取边界前一刻的受控角色，避免把恰好位于边界的切人同时应用到上下游。方案复制、本地草稿、JSON、分享链接和 PNG 继续序列化现有 `initialRuntimeState` 与 action draft，旧载体由 normalization 自动迁移，无需新增项目 schema 版本。

## 426. Action/effect relation graph v1

Workbench 项目仍为 v16；没有新增持久化关系字段。compiler 现把既有 `project.actionRelations` 带入 scenario，运行时再把它与 `actions[].effectCommands`、效果时间线和动作执行计划组合为统一补充输出：

```text
AzPrActionEffectRelationGraph v1
  nodes[]
    endpointKind = action | effect
    actionId? / instanceKey? / effectId? / targetKind? / targetId?
  edges[]
    edgeId
    kind = sequence | effect-trigger | effect-refresh | effect-consume
    sourceEndpoint / targetEndpoint
    commandActionId? / effectCommandId? / runtimeEventId?
    sourceActionIds[]
    sourceTimeMs / targetTimeMs
    status = satisfied | unsatisfied | blocked | invalid
    diagnosticCode
    appliedToCalculators = false
```

`AzPrThreeValueRuntimeOutputs` 与 consumer schema 从 v4 升级为 v5，并把 `actionEffectRelationGraph` 加入 `supplementalOutputNames`；既有 canonical outputs、项目载体和 calculator 输入不变。效果事件携带 `relationId / relationKind`，时间轴、效果复盘和日志因此可以共享同一选择身份。

关系图是从现有项目字段确定性派生的，不作为第二份持久化真相。本地草稿、JSON、分享链接和 PNG 恢复后会重建同一 sequence/trigger/refresh/consume 图；旧关系缺失 `kind` 时继续按 `sequence` 兼容。3 条角色能量曲线和 3 条奇波能量曲线仍分别位于 `resourceCurves.curvesByActor / curvesByKibo`，总计 6 条，关系图不会写入任何能量、HP 或韧性轨道。

## 427. Kibo readiness runtime observations

`AzPrKiboEnergyRuntimeCurves` 从 v2 升级为 v3。项目 schema 与持久化字段不变；既有 `metadata.runtimeSampleCaptures[].events[]` 可新增以下观测事件：

```text
eventType = pet-ultimate-cooldown-observed
slotId / actorId / kiboId
petEntityId / petEntityPointer
api = PetUltimateCdTime
frameIndex? / timeMs?
cdTime / totalTime / ready
```

运行时只接受与当前 `timelineTopology.actorGroups[]` 完全匹配、具有实际 PetEntity 身份且冷却值自洽的事件；同一帧保留最后一次观测。曲线点使用 `trackKey = kiboEnergyChange`，保存原始冷却，并通过 `stateSnapshot.after.kiboEnergy.currentValue = totalTime - clamp(cdTime, 0, totalTime)` 给时间轴提供绝对状态。观测只应用于 tracking 曲线，`appliedToCalculators = false`；`RecoverSPArgs.petDelta` 不会被转换为奇波曲线点。

受控 hook manifest 从 v1 升级为 v2，新增 `PetEntity.PetUltimateCdTime`、`PetEntity.data`、`BaseData.configId/entityId`。旧 runtime capture 仍可导入；没有新事件时三条奇波曲线保持原有零值 tracking baseline。

## 428. Resource-owner locked runtime sample binding

`bindWorkbenchRuntimeSampleCaptures()` 的持久化输入格式不变。包含 `pet-ultimate-cooldown-observed` 的 capture 在动作身份重绑定前，必须与 `project.metadata.timelineTopology.actorGroups[]` 的 `slotId / actorId / kiboId` 完全一致，且绑定动作必须属于同一角色。

拒绝结果可新增 `reason = runtime-sample-resource-owner-mismatch | runtime-sample-resource-owner-topology-missing` 与 `resourceOwnerIssues[]`，用于指出 `slot-not-found / actor-mismatch / kibo-mismatch / action-owner-mismatch / timeline-topology-missing`。这些字段只属于导入结果，不写入项目载体；没有奇波观测的旧角色 SP capture 继续沿用原兼容绑定行为。

## 429. Six-resource capture batch binding

已绑定 capture 的 `workbenchBinding` 可新增 `resolutionKind = source-action-id | resource-owner-action | selected-action-fallback`。旧 capture 缺少该字段时继续兼容；项目 schema 与 `runtime-sample-captures` schemaVersion 不升级。绑定汇总可新增 `bindingKinds[]`，拒绝项可新增 `resourceOwnerActorIds[] / candidateActionIds[]`，用于区分唯一 owner 绑定与动作歧义。

`runtime-capture:normalize` 标识升级为 `promilia-axis-tool/runtime-capture-normalizer-v2`。重复 `--input` 时，输出按输入顺序合并 `captures[]` 并新增 `sourceFiles[]`；单输入同时保留旧 `sourceFile`。任何重复 `captureSessionId` 都会拒绝生成，不执行覆盖或去重。以上来源字段不参与 runtime 计算。

## 430. Controlled runtime capture scope

`capture-session` 元数据可新增 `captureKind = all | role-sp | kibo-energy | toughness` 与 `binding`。`binding` 保存采集时显式传入的 `actionId / actorId / targetId / slotId / kiboId / sourceElementConfigId`，只用于来源追溯和 owner 核对，不直接写入三值。旧 JSONL 缺少两字段时继续按 `all` 兼容导入，但不能通过新版 `--require-production`。

Frida agent 的 `startcapture` 配置同步新增 `captureKind`。`role-sp` 只安装 RecoverSP 链，`kibo-energy` 只安装 `PetEntity.PetUltimateCdTime`，`toughness` 只安装 WeaknessPoint 链；`all` 保留旧行为。该变化不升级 `runtime-sample-captures` 或 Workbench 项目 schema，也不改变已导入 capture 的数值计算。

Production provenance audit 新增 `captureScopeDeclared / captureScopeMatchesEvents / captureBindingComplete`。生产声明必须使用单一范围、完整 owner binding，并且事件只能来自对应资源族；`all`、范围缺失或跨资源污染均保持可查看但不可声明为真实生产采样。

## 431. Six-resource runtime capture plan v1

新增独立于 Workbench 项目 schema 的离线编排文件：

```text
six-resource-runtime-capture-plan v1
  planId / targetId / durationSeconds / outputDirectory
  template
  projectBinding?
    projectType / projectSchemaVersion / savedAt
    selectedCharacterIds[3] / selectedKiboIds[3] / selectedEnemyId
  sessions[6]
    captureSessionId
    captureKind = role-sp | kibo-energy
    slotId = team-slot-1 | team-slot-2 | team-slot-3
    actionId / actorId / outputFile
    kiboId? / sourceElementConfigId? / durationSeconds?
```

计划固定每个槽位恰好一份 `role-sp` 与一份 `kibo-energy`，同槽双方必须使用同一 `actorId`；会话、动作、输出文件和奇波身份不得重复。`outputFile` 只能是单层 `.jsonl` 文件名，防止计划越过指定输出目录。计划只生成命令并检查已有 capture，不持久化到项目、不进入 runtime/calculator，也不改变六条能量轴结果。

已有文件只有在单会话解析、production provenance、`captureKind` 以及 `binding.actionId / actorId / targetId / slotId / kiboId / sourceElementConfigId` 全部匹配时才标记为完成。六份完成后，计划 CLI 调用既有 normalizer v2 与 `--require-production` 生成批次；任一 owner drift 或来源缺口都会阻断，不覆盖原采样文件。

`--from-project` 接受当前支持的 Workbench project/draft v1-v16，从 `teamSlots`、`actorConfigs[].loadout.kiboId`、`selection.enemyId` 和 `actionDrafts` 生成同一计划格式。角色会话优先使用 skill，只有没有 skill 时才使用 resource；奇波会话只使用同角色且 `kiboId` 兼容的 `kiboEvent`。候选不是唯一时必须通过 `--role-action / --kibo-action team-slot-N=ACTION_ID` 显式选择，不能按数组顺序静默绑定。该桥接只复制项目身份，不读取模拟结果或改变项目 schema。

## 432. Workbench loadout detail catalog v1

新增独立生成文件 `workbench-loadout-detail-catalog.json`，`kind = workbench-loadout-detail-catalog`、`schemaVersion = 1`。它按设备、奇波和灵子 ID 提供真实名称、静态图标文件名及数据源可直接支持的展示摘要，并固定声明 `loadoutEffectsAppliedToCalculators = false`、`displayValuesAreSourceRecords = true`。Workbench 通过独立静态资源按需读取该目录；它不并入 `workbench-seed.json`，不改变 calculator、runtime 或六条能量轴合同。

项目敌人实例可选新增 `enemy.icon`，值直接来自既有敌人目录，用于配置面板显示真实身份图。旧项目缺少该字段时继续兼容，重新按敌人 ID 构建项目即可恢复；Workbench project/draft schemaVersion 不升级。角色、奇波、五件装备与灵子仍使用既有 `teamSlots` 和 `actorConfigs[].loadout` 持久化字段，因此本地草稿、JSON、分享链接和 PNG 无需迁移即可恢复 M2 配置。

## 433. Action status generation catalog v1

新增生成文件 `workbench-action-status-catalog.json`，只保存真实动作目录中可结构化确认的 CD、效果身份、动作变体绑定、触发帧、生命周期和来源 identity。目录策略禁止描述文本推断；证据不足的候选保持 tracking-only，叠层未知时只声明 `unconfirmed-single-instance-runtime-projection`，所有自动效果固定 `appliedToCalculators = false`。

Workbench v16 动作可选新增 `statusGeneration`；自动 `effectCommands[]` 可选携带 `icon / confidence / trackingStatus / sourceIdentity`。这些字段由动作 ID、技能、变体与生成目录确定性重建，不形成第二套 UI 真相。compiler、effect runtime、`AzPrEffectIntervalProjection` 和 `AzPrActionEffectRelationGraph` 透传同一来源字段；循环边界的 `initialRuntimeState.activeEffects[]` 也保留它们及剩余时长。

项目 schemaVersion 不升级。旧项目缺少 `statusGeneration` 时在 normalization 中自动生成；动作变体改变、复制、移动、删除或载体回放后都会重建生成命令并移除旧 identity。手工 `effectCommands` 继续兼容，且不会被误标为目录生成项。该新增不改变 HP、韧性、3 条角色资源或 3 条奇波资源的 calculator 输入。

## 434. Action status cooldown catalog v2 and independent status lanes

`workbench-kibo-action-catalog.json` 与 `workbench-action-status-catalog.json` 升级为 schema v2。奇波动作目录新增标准战斗与奇波对战冷却来源字段；状态目录新增奇波/技能冷却覆盖统计及可同步生成的奇波 CD 索引：

```text
kibo action
  cooldownMs / cooldownCount / cooldownDefaultMs
  kiboVersusCooldownMs / kiboVersusCooldownDefaultMs

action status summary
  logicCooldownSkillCount
  displayCooldownFallbackSkillCount
  ultimateDisplayCooldownFallbackSkillCount
  kiboConfirmedCooldownActionCount

kiboCooldowns[]
  kiboId / skillId / cooldownMs / cooldownCount
  cooldownDefaultMs / kiboVersusCooldownMs / kiboVersusCooldownDefaultMs
```

角色技能 CD 优先使用正值 `skillsub_logic.coolDown`；仅当该值为 0 且 `skill_level.coolDown` 为正值时，使用后者并记录 `confirmed-display-cooldown-logic-zero`。两处均为 0 时返回无可信 CD，不生成零长度条。奇波 runtime readiness 使用标准战斗 `coolDown`，并以 `ownerKind = kibo`、`ownerId = kiboId` 与角色同 skill ID 空间隔离；奇波对战字段只作来源诊断。

时间轴不增加持久化字段。每条轨道在视图投影阶段分别计算 `cooldownSlot` 和效果 `timelineSlot`，只有时间范围重叠的条块才占用不同垂直槽；Buff 区仍位于动作上方，CD 区仍位于动作下方。项目 schema、五载体、HP/韧性/六资源 calculator 输入及所有 `appliedToCalculators` 边界不变。

## 435. Action cooldown evaluation v1 and exact Kibo action identity

新增非持久化 `AzPrActionCooldownEvaluation` 与 `AzPrActionCooldownEvaluationAdapter` v1。每次可执行性检查先保留目录给出的 `base.durationMs / chargeCount / sourceIdentity`，再由可替换 adapter 生成 `effective.durationMs / chargeCount`、`modifiers[]`、adapter identity 和 fallback 状态；冲突队列、冷却窗口和 `COOLDOWN_START` 统一消费 effective 值。adapter 请求保留动作、owner、场景、既有窗口以及后续 runtime effect state 接入口；当前默认实现只透传 base，未确认技能/Buff 修正不参与计算。

`ActionCooldownReadiness` 与 `SkillCooldownWindow` 新增只读 `base/effective` 冷却、owner、Kibo、修正数量和 evaluation 追溯字段。冲突 identity 固定为 `ownerKind + ownerId + skillId`：角色技能按角色隔离，奇波技能按 `kiboId` 隔离；被阻塞动作不生成窗口、冷却事件、效果或三值结果。

Workbench 奇波拖入条目和动作草稿可选保留精确 `kiboId`。目录查询优先使用 `kiboId + skillId`，只有 skill ID 在全目录唯一时才允许缺 owner 回退；多个奇波共用的 skill ID 不再静默绑定。旧项目中的奇波事件若没有真实 skill ID，会保持 `null` 而不会继承角色默认技能；当前装备奇波仍由角色配置解析，因此旧项目和五载体无需升级 schema。该变化不修改 HP、韧性、六资源曲线或任何战斗公式。

## 436. Workbench timeline fragment v1

新增独立于完整项目预设和 Workbench project schema 的局部编排合同：

```text
AzPrWorkbenchTimelineFragment v1
  id / name / description / tags / createdAt / updatedAt
  durationMs
  source
    sourceActionIds[]
    expandedFromSelection
    runtimeOutputsIncluded = false
  actions[]
    fragmentActionId
    relativeStartMs
    lane
      kind = actor-action | actor-kibo | enemy-event | system
      slotId? / position?
    sourceIdentity
    source
  relations[]
    fragmentRelationId
    fromFragmentActionId / toFragmentActionId
    kind / sourceAnchor / targetAnchor / gapMs
  requirements
    fixedTeamSlots = true
    teamSlots[]
      slotId / position / characterId / kiboId?
```

保存动作时会沿现有关系图扩展为完整关系组，并以最早动作归零。片段动作的 `source` 只保留可重新构造草稿的动作输入；动作实例 ID、绝对起点、`insertion`、`generationBatch`、`statusGeneration`、目录自动生成的效果命令以及 CD/Buff/曲线/日志/calculator 输出均不保存。手工效果命令保留输入语义但移除旧命令 ID，后续插入时重新分配。

本地库使用 `workbench-timeline-fragment-library v1` 和独立 storage key `promilia-axis-tool:timeline-fragments:v1`，支持单一 JSON 库导入导出、命名、标签、复制与删除。兼容检查要求涉及的固定队伍槽保持同一角色，奇波动作还要求同一奇波及真实来源动作；目录尚未加载时只标为 `unresolved`，身份或来源确定不匹配时标为 `blocked`。该合同不进入项目五载体，不改变项目 schema、M3 runtime 或 HP/韧性/六资源 calculator 输入。

## 437. Timeline fragment instantiation v1

新增非持久化 `workbench-timeline-fragment-instantiation` 结果。输入片段、当前三人固定槽、角色配置、奇波动作目录、目标起点及已有动作/关系 ID；输出新动作、新关系、选中组和兼容问题。只有兼容状态为 `valid`、所有动作均成功重建且关系数量完整时 `committable = true`。角色或奇波身份不匹配、来源动作缺失、目录尚未加载、关系端点损坏或循环关系都不会生成可提交的部分结果。

实例化使用现有 `createWorkbenchActionDraft` 重新构造每个动作，并为动作、手工效果命令和关系分配新 ID。相对帧差、固定槽位和关系 gap 保持不变；`statusGeneration`、目录效果命令、CD/Buff 区间、曲线和日志继续从当前数据目录与 M3 runtime 重建。Workbench 将完整实例化结果作为一个 M4 放置提议处理：轴末或其他确定阻塞整组拒绝，自由模式保持请求起点，辅助模式整组应用建议偏移；提交只写入一次历史快照并沿既有运行时同步链刷新。实例化结果本身不进入项目 schema，成功后的标准动作与关系继续由原五载体保存。

## 438. Verified combat mechanics package v1

新增生成文件 `verified-combat-mechanics-package.json`，`kind = azpr-verified-combat-mechanics-package`、`schemaVersion = 1`。它由 `scripts/sync-verified-combat-mechanics.mjs` 从受控知识库复算器、机器证据、真实等级样例和完整 Battle 资源生成，保存 `packageId / packageVersion / packageHash / region / clientBuild / evidenceDate`、逐文件哈希、18/18 验证结果、已确认 finding、已知缺口、策略、`actionBindings[] / controlBindings[] / ownerProfiles` 与覆盖汇总。生产运行只读取仓库内静态资源，不依赖外部绝对路径。

动作 binding identity 由 `ownerKind + ownerId + sourceSkillId + actionVariantIndex + controlSkillId` 组成；只有动作和 control 链均唯一、命中字段完整时 `applied = true`。当前包包含 619 个候选动作、224 个 applied 动作 binding 和 1763 个 applied hit binding。`ownerProfiles.enemy[]` 另保存 `maxWeakness`、物理/法术/元素倍率、Weakness 最小/最大值、普通恢复延迟/速率、Break/结束时长、Break 承伤倍率和来源 identity，并与 `template_value` 的 201-221 属性交叉校验；208 个 profile 中 204 个 applied，4 个 unresolved。包通过异步静态资源加载并在会话内缓存；包未安装、identity 缺失、control 缺失或输入不完整时返回 `unresolved / unapplied`，不会回退到描述推断或旧 preview 数值。同步器同时生成 `verifiedCombatFormulaRuntime.js`，并由 `audit:verified-combat` 对来源漂移、包内容与 18/18 复算执行发布守门。

## 439. Verified mechanics profile and combat runtime v1

mechanics profile catalog 新增 `azpr-three-value-verified-tc-20260718` v1。新建 Workbench 方案选择 verified profile；旧本地草稿、JSON、分享链接和 PNG 保留其已保存的 profile，导入时不静默改写。verified profile 使用 `source-value-identity` 把运行时已计算的 HP、韧性和角色 SP 写入既有 standard delta，仍由现有 adapter、hit transaction、runtime snapshot、曲线、日志和 summary 消费；不建立平行 UI 结果模型。

新增非持久化 `AzPrVerifiedCombatRuntime` v1：

```text
packageId / packageHash
actionResolutionById
initialState / finalState
hitEvents[] / resourceEvents[] / kiboResourceEvents[]
eventLog[] / summary
```

命中事件保留动作、hit、formula、source identity、帧、before/delta/after 与 trace，并按 verified Q16.16 路线处理普通/失序/真实伤害、数值盾/次数盾、普通削韧、纯 Weakness 和 Break。`weakness-state-tick` 与资源事件都使用 100ms 固定步长；前者生成 `VERIFIED_TOUGHNESS_STATE_CHANGE`，区分普通韧性恢复、Break 线性恢复、结束等待和退出，并以同一来源动作 identity 写入敌人韧性曲线，后者组合前后台自动回能、`recoverSP / petRecoverSP / recoverInterval`、后台分享、动作消耗和 `[0, MAXSP]` 裁剪。随机分支只消费持久化结果。被 execution plan 阻塞的动作、未解析动作或缺输入命中不生成 applied 事件。`AzPrThreeValueRuntimeProjection` 只新增 `verifiedCombatRuntime` 补充输出，既有八曲线、五载体和项目 schemaVersion 不升级。

## 440. Initial runtime state v3 for verified inheritance

`AzPrInitialRuntimeState` 从 v2 升级为 v3。新增 `kiboEnergyBySlot[]`，以 `slotId / actorId / characterId / kiboId / currentValue / maxValue` 保存三个奇波 SP owner；敌人初始状态新增 `inBreak / breakElapsedMs / recoveryDelayRemainingMs / valueShields[] / hitCountShields[] / lastToughnessSourceActionId / lastToughnessSourceActorId`。旧 v1/v2 数据缺少这些字段时按空列表、非 Break 和无来源锚点兼容，不伪造盾或奇波资源。

循环边界现从 verified 资源曲线读取边界前一刻的三条奇波 SP，并与既有三角色 SP、敌人 HP/韧性、Break 已经过时长、普通恢复剩余时间、盾、韧性来源锚点、受控角色和 active effects 一起生成下一周期初始状态；边界事件使用严格“小于边界”语义，避免同帧事件被前后周期重复消费。`curvesByKibo` 在 verified runtime 就绪时改用真实 kibo SP 事件、`semanticResource = kibo-sp` 与 `appliedToCalculators = true`；旧 capture 的 `PetUltimateCdTime` 观测路径继续保留为 tracking-only。项目、草稿、JSON、分享链接和 PNG 仍使用现有 v16 载体结构，无需项目 schema 迁移。

## 441. Normal attack input timing contract v2

`verified-combat-mechanics-package.json` 升级为 package v5。角色 normal-attack mapping 的 `attackInputSegments[]` 在既有 `sequenceIndex / sequenceTotal / controlSkillId / selectedHitIdentities` 基础上，将完整动画证据与有效排轴时序分离：

```text
animationDurationFrames / animationDurationStatus / animationDurationSourceIdentity
hitEndFrame / hitEndSourceIdentity
effectiveDurationFrames / effectiveDurationStatus
durationFrames / durationStatus / durationBasis / durationSourceIdentity
linkWindow / linkWindows[] / linkTimingStatus / linkTimingReasons[]
```

生成器沿 `skillPlayer -> skillTrackData -> behaviorlineControl -> EventBridgeBehaviorData` 解析指向下一 control 的输入窗口或末段重新开放普攻窗口，并保留 `Immediately / Wait` 模式与来源 identity。有效占轴取输入窗口起点与末次命中帧中的较晚者；窗口在末次命中前结束或没有唯一来源时，状态保持 `unresolved`，`durationFrames` 只提供覆盖已知命中的未决显示范围，不声明为真实连段时长。

Workbench action 继续使用现有项目 schema，只持久化实际采用的 `linkWindow`、有效/动画/末次命中帧和原有逐段 identity；完整候选窗口与来源审计留在按需公式包。五种载体因此恢复同一采用窗口、块宽和逐段三值结果，无需升级项目版本。旧 M7-R1 分段动作在来源唯一且仍保持原始连续排布时会刷新元数据、时长并紧凑重排；已移动、删除或自定义时长的动作保留用户编辑。旧聚合普攻仍按既有唯一解析或 `legacy-unresolved` 规则处理。

## 442. Verified input trigger and timeline operation projection v1

`verified-combat-mechanics-package.json` 升级为 package v6。角色与奇波 action mapping，以及角色普攻 `attackInputSegments[]`，可选新增由 `skillsub_logic.inputTriggerType / holdTriggerTime` 直接生成的 `inputTrigger`：

```text
inputTrigger
  triggerType / triggerTypeName
  mode = press | hold
  holdTriggerTimeMs
  sourceKind / sourceIdentity / status / confidence / applied
```

`holdTriggerTimeMs` 只表示客户端确认的按住时长，不使用完整动画、动作块时长或命中尾长代替。没有可靠触发字段时保持缺失；生成器不从描述文本或命中数量推断输入。

新增非持久化 `AzPrTimelineOperationInputProjection` v1，由当前标准 action、换人事件、上述 `inputTrigger` 与单一蓝色星原 PC 键位 profile 派生 `command / mode / keyCode / keyLabel / startMs / endMs / actionId / relatedActionIds / switchTransitionId / source identity`。奇波 Q 输入还读取同一 verified control binding 的 `controlLogic.spCost`，只有正消耗动作才生成；角色星结合击与当前装备奇波的合击只有在同一 60fps 帧时才投影一个共享 F，`relatedActionIds` 保留双方 identity。配对合法性由既有 action readiness/runtime diagnostics 消费，未装备、缺失或错帧均阻止执行。碰撞行和像素宽度只属于视图布局。操作 marker 不进入 Workbench project、草稿、JSON、分享链接或 PNG 元数据；五载体回载后从同一动作和队伍槽重新投影，因此项目 schemaVersion 不升级，也不改变八曲线或 calculator 输入。

## 443. Simultaneous joint-attack relation

`actionRelations[]` 新增可选 `kind = simultaneous`，其唯一合法锚点合同为 `sourceAnchor = start / targetAnchor = start / gapMs = 0`。该关系只表达两个独立 action instance 必须同帧开始，不改变动作各自的持续时间、命中、CD、状态或三值来源；既有 `sequence` 仍保持 `end -> start` 语义。编译期效果关系图只消费 `sequence`，同步关系由 Workbench 放置与编辑事务消费，因此不会被误当成 Buff/效果传播边。

角色星结合击与已装备奇波合击通过统一生成入口组成一条 `simultaneous` 关系。两块仍各自保存 owner、skill/control identity、轨道和运行时输入，但插入、时间移动、复制、删除及撤销/重做按完整关系组提交；跨角色槽重新绑定被阻止。项目 schemaVersion 不升级，方案复制、本地草稿、JSON、分享链接和 PNG 均沿现有 `actionRelations[]` 保存并恢复该关系；旧项目没有该字段时继续按原规则读取。

## 444. Verified static property catalog and loadout inputs v1

`verified-combat-mechanics-package.json` 升级为 package v7，新增 `mechanismEvidence` 和 `staticPropertyCatalog`。前者记录统一知识索引、6 份机器事实快照及其版本、来源 identity、SHA256、字节数和结构验证；后者保存角色等级/星赐/好感度、灵子、饰品装备、属性定义，以及奇波物种/成长/爱好/悟性/亲密度/继承的静态来源。`identityAudit` 独立记录 Workbench 与 verified 集合的并集分类，未暴露或非当前公开身份不会被删除或补造 profile。

Workbench 角色配置新增可选 `cultivation.starGiftRank / favorabilityLevel`；loadout 新增 `soulessenceLevel / soulessenceRank / equipmentLevels` 及 `kiboConfig.level / hobbyId / intimacyLevel / comprehensionByAttribute`。旧项目缺少字段时由现有规范化入口补默认配置，项目 schemaVersion 不升级；方案复制、本地草稿、JSON、分享链接和 PNG 保存这些输入。`AzPrVerifiedStaticProperties` 编译结果、逐来源明细和角色到奇波继承均为运行时派生值，不写入项目载体。灵子 effect 与饰品套装技能继续标为动态 `unapplied`，不会混入战前静态 EB/EP/EE。

## 445. Verified Battle effect graph and dynamic property runtime v1

`verified-combat-mechanics-package.json` 升级为 package v8。新增全局 `battleEffectCatalog.nodes[]`，以 `controlSkillId + nodeIdentity` 保存完整 Battle Damage、PropertyChange、Sp、Heal/Shield、Inject、Pack、Judgment、Stack 关系节点；`controlBindings[].effectGraph[]` 只保存稳定 `nodeIdentities`，动作 mapping 通过 `selectedEffectIdentities` 选择运行时绑定，避免复制图节点。每个绑定按伤害、韧性、SP、生命、护盾、动态属性和印记逐维记录 `applied / verified-zero / unresolved`、来源字段与原因。

新增非持久化 `AzPrVerifiedBattleEffectGeneration`，从标准 action 与 execution plan 派生 verified effect commands 和直接 SP/生命/护盾事件；`AzPrEffectRuntimeTimeline` 仅允许 `verified-battle-effect-generated` 且来源 identity 完整的命令进入 calculator，并使用独立 `verified-calculator` instance scope 与手工追踪状态隔离。`AzPrVerifiedCombatRuntime` 在命中时查询活动效果，按客户端动态 Force 或 `((S+DB)*(1+DP)+DE)*ratio` 顺序读取属性；命中局部参数不回写面板。派生 generation、效果状态、动态属性 trace 和计算结果不进入项目 schema，五载体继续保存动作与配置真相并在回载时重建。

## 446. Effect interval timeline display authority

`AzPrEffectIntervalProjection` 新增 `timelineIntervals[]`，并继续由 `intervals[]` 保存完整运行时审计集合。队伍调谐印记为了作用于各角色而展开的 calculator 目标副本使用 `tuning-mark-resource-mirror` tag；这些副本保留在 `intervals[]`、效果 runtime 和来源溯源中，但不进入 `timelineIntervals[]`，其唯一时间轴显示事实由 `AzPrVerifiedTuningMarkCurveProjection` 的队伍印记资源轴承担。独立 Buff、减益、持有效果和敌人效果仍进入两套集合。该投影不持久化，项目 schema 与五载体格式不升级。

## 447. Verified action variant and special resource runtime v1

`verified-combat-mechanics-package.json` 升级为 package v11，新增 `actionVariantControlBindings[]`、`actionVariantGraph` 与 `specialResourceCatalog`。变体边记录 source/target control 与 subskill、relation type、输入命令、决策帧、条件、持续窗口及唯一 Battle source identity；资源 profile 和 operation 记录 owner、element、容量、初值、gain/consume/clear/transform/expire、触发帧、等级值与 applied/unresolved 原因。公开动作分母不因 support control 扩大，缺失静态 element identity、包装关系或运行时碰撞帧不会被写成 0 或默认动作。

新增非持久化 `AzPrVerifiedActionVariantRuntime`。它按 execution plan 和时间顺序读取当前资源与活动状态，在输入决策帧选择唯一实际 subskill，并把选择结果交给既有 Battle effect generation 与 verified combat runtime；资源不足或变体歧义在命中、CD、效果和三值结算前阻止执行。特殊资源事件声明 `appliedToActionVariantRuntime = true`、`appliedToCalculators = false`，不会被误计入角色/奇波 SP 或直接改写 HP/韧性。

`AzPrInitialRuntimeState` 升级为 v5，新增 `specialResourcesByActor[]` 及其剩余 active state duration。循环边界使用严格边界前语义继承资源值和状态剩余时间；方案复制、本地草稿、JSON、分享链接与 PNG 仍只保存既有项目输入并由运行时确定性重建。`runtimeOutputs.resourceCurves`、`resources` 与 `stateCurves.resources` 共享 `curvesBySpecialResource[]` 投影；只有队伍中存在已确认 profile 时生成对应阶梯轴，项目 schemaVersion 不升级。

## 448. Semantic Battle effect catalog and formula registry v1

`verified-combat-mechanics-package.json` 升级为 package v12。完整同步审计先把 raw Battle graph 归一为 `semanticEffects[]`，每条记录稳定保存 `semanticIdentity / controlSkillId / mapIndex / pathId / relationPath / trigger / target / lifecycle / formulaIdentity / rawEffectIdentities / publicActions / classification / reasons`；wrapper、条件边和逐目标计算副本不再与最终玩法效果共用分母。完整 3,122 条语义记录保留在覆盖报告，生产包只发布当前可安全运行的精简目录，不能用精简数量代替覆盖结论。

公式参数按 `controlSkillId + mapIndex + pathId` 生成唯一 `formulaIdentity`，并使用 `parameterSets[] / levelParameterSetIndices[]` 去重 1-12 级向量。`AzPrVerifiedBattleEffectFormulaRegistry` 当前只执行机器证据确认的 `function_2=5` 字面 A 与公共 G 比例的 Q16.16 路线；调谐函数委托既有 M8 状态机，其余函数族返回结构化 unresolved。运行时由动作当前实际变体的 `selectedEffectIdentities` 反查语义效果，按静态 target 展开实际接收者，再交给原有 effect timeline；该投影不新增项目字段，五载体仍从动作、队伍和 verified package 重建。

## 449. Verified public runtime coverage report v1

唯一 verified-combat 同步入口新增 `reports/verified-public-runtime-coverage.json` 与同名 Markdown 摘要。报告不进入生产运行包，也不升级项目 schema；它把现有动作、时长、效果、变体与特殊资源覆盖聚合到固定的 562 个公开动作、20 名角色和 122 只奇波分母。每个动作保存 owner/action/control identity、运行状态、占轴来源、变体与特殊资源状态，以及敌人 HP/韧性、角色 SP、奇波 SP、治疗、护盾、动态属性和印记逐维计数。

未解析动作只允许归为 `runtime-dependent / static-evidence-gap / runtime-and-evidence-gap`，出现未分类原因会让 `audit:verified-combat` 失败。非零回能元素另按 `applied-current-public-action / current-public-action-unresolved / public-unselected-control-variant / outside-current-public-action-catalog` 分账，目录外元素与未选变体不再计入当前产品动作缺口。该报告只保存可从 verified package 与覆盖审计重建的派生事实，不持久化运行时曲线或项目结果。

## 450. Semantic action input selection v1

`actionVariantGraph` 升级为 v2，并以 `derivedControlContracts[]` 覆盖公开角色动作的多 player、subskill、resourceMap 与 EventBridge 候选。合同分别保存 input/resource/state/automatic/combined 控制源、输入决策帧、可选档位、资源和状态条件、来源 identity 与解析状态；客户端默认 subskill 只作为来源事实，不等于动作实例的实际选择。

Workbench skill/kibo action 新增可选 `variantInputSelection`：`schemaVersion / selectorIdentity / selectorKind / publicVariantIndex / chargeTier / mode`。它只持久化用户选择的输入语义，不复制 subskill 来源图或运行时结果；实际 subskill、时长、命中和效果由当前 verified package 在输入帧重建。旧项目继续读取 `controlSubSkillIndex` 作为兼容输入，新写入使用稳定 selector identity；方案、草稿、片段、JSON、分享链接和 PNG 均沿既有载体保存该字段，项目 schemaVersion 不升级。

## 451. Exact-frame switch event contract v1

Workbench 切人记录统一为精确帧事件：`type/kind = switch`、`startFrame == endFrame`、`durationFrames = 0`、`durationMs = 0`。切人只在该帧改变受控角色，不保存 `effectCommands`，不占普通动作区间，也不进入动作轨碰撞、CD、HP、韧性、SP 或 Buff 生成。两个切人落在同一帧时按稳定 action identity 排序，只接受第一项并对其余项产生确定诊断，不能依赖数组顺序漂移。

旧项目中的 600ms 切人由同一 project/draft 规范化入口迁移为零时长，保留原 `startFrame`，且不因时长归零移动任何后续动作。方案复制、本地草稿、JSON、分享链接和 PNG 继续保存同一事件真相；片段和历史命令也保留零时长合同。时间轴上的目标角色头像、帧标签、向下指针和固定点击热区属于非持久化 UI 投影，缩放和横向滚动后仍从事件帧重新定位。

## 452. Switch-triggered star-carry generation v1

`verified-combat-mechanics-package.json` 升级为 package v13，新增 `switchTriggerCatalog.profiles[]`。每个角色 profile 保存 `triggerPhase = on-enter | on-exit`、技能槽、公开技能与 control identity、触发帧偏移、条件、来源 identity 和 `applied / static-evidence-gap` 状态；当前 20 名角色全部进入目录，17 条可应用，3 条保持动作映射缺口。只由切人触发的星携技不再作为普通动作库条目。

新增非持久化切人子动作生成：项目仍只保存零时长父切人事件；compiler 根据切人前后的受控角色，在同一帧生成退场角色的 `on-exit` 与入场角色的 `on-enter` 子动作。子动作使用稳定的父事件/阶段/owner identity，保留自身真实偏移、占轴、命中、CD、状态与三值来源，并标记为只读；移动、复制或删除父事件后统一重建，不会在五载体中重复持久化或产生孤儿。初始前台不生成入场子动作，同帧冲突沿父切人事件的稳定顺序拒绝。

动作 readiness 的冷却状态键改为优先使用来源 control/subskill identity。公开技能根包含星携技、极限反击或完美招架等多个动作时，各变体读取自身 verified cooldown；明确为 0 的变体不再误继承根技能或星携技 CD。该调整不新增项目字段，也不改变未安装 verified package 时的原有状态生成回退。

## 453. Tuning mark shared decay runtime v2 / InitialRuntimeState v6

`AzPrVerifiedTuningMarkGeneration` 从 v1 升级为 v2。每个属性印记运行时由逐层 `layers[].expiresAtMs` 改为容器级共享衰减状态：

```text
runtime mark state
  layers[]
    id / acquiredAtMs / acquisitionSequence
    sourceActionId / sourceActorId / sourceIdentity
  decayDueAtMs
  decayRevision
  heldReadyAtMs

mark event
  before / delta / after / layerIds[]
  decayDueAtMs / decayRemainingMs
  runtimeSequenceIndex
```

同属性获得事件始终刷新 `decayDueAtMs`，即使 5 层封顶且 `delta = 0`；每个排队的自然衰减任务携带 revision，只有当前 revision 可减少一层。自然衰减后若仍有层数，以该时刻加 `layerDurationMs` 安排下一次衰减；部分主动消费保留当前截止时刻，全部消费清空截止时刻并递增 revision。层对象只承担来源和确定性 FIFO 审计，不再声称拥有独立寿命。

`AzPrInitialRuntimeState` 从 v5 升级为 v6，`tuningMarks[]` 规范化为：

```text
tuningMarks[]
  markId / profileKey / elementName
  decayRemainingMs
  heldReadyRemainingMs
  layers[]
    sourceActionId / sourceActorId / sourceIdentity
```

旧项目若仍保存 `layers[].remainingDurationMs`，统一解析器保留正剩余时间的层，并取其中最大值作为 `decayRemainingMs`；该值对应旧记录中最近一次获得所形成的共享截止时刻。新写入不再输出逐层剩余时间。`AzPrCycleBoundaryInheritanceProjection` 按 `runtimeSequenceIndex` 重放事件后的 `decayDueAtMs`；恰好发生在边界的被动 `expire` 会先减少一层并继承下一段计时，而边界上的动作获得/消费仍留给新方案。

WorkbenchProjectFile 继续使用现有项目版本；本地草稿、JSON、分享链接、PNG 和预设中的嵌套初始状态经统一 normalizer 升级为 v6，无需复制运行时绝对截止时间。印记曲线把满层重施保留为零数值变化语义节点，但阶梯值不产生假变化。

## 454. Character combat compiler v3 / Target state runtime

角色声明式编译器升级为 v3，并在 owner contract 与 verified package 的 `actionVariantGraph` 中增加四组通用记录：

```text
targetStateProfiles[]
  stateIdentity / ownerId / targetKind
  elementId / durationMs / maxStacks / expiryMode

targetStateTransactions[]
  transactionIdentity / stateIdentity
  controlSkillId / subSkillIndex / triggerFrame
  operation / amount / durationMs / requiresHitElementId

conditionalHitGroups[]
  groupIdentity / sourceControlSkillId / sourceSubSkillIndex
  controlSkillId / subSkillIndex / triggerFrames / decisionFrame
  stateIdentity / minimumStacks / consumeBands / fallbackConsumeAll
  formulaNormalization / tuningMark

runtimeEffectBindings[]
  bindingIdentity / triggerKind / conditionalGroupIdentity
  controlSkillId / subSkillIndex / triggerFrame / targetKind
  modifiers[] / directSp / durationMs / stackMode / maxStacks
```

`AzPrVerifiedTargetStateRuntime` 在模拟过程中按稳定 state/transaction/group identity 维护目标状态层、独立到期任务、条件命中组与消费结果；命中未发生时不生成依赖交易或后续效果。条件组应用后再由现有动态属性、调谐印记和 SP 运行时消费 `runtimeEffectBindings`，不建立角色专用旁路。`actionMappings` 另可从声明式 `inputVariantSelectors` 和 `single-control-verified-occupancy` 生成选定 control/subskill 与权威占轴；完整动画、命中包络和规划时长仍分离保存。

这些记录均由 recipe 和原始 Battle 证据重新生成，不持久化到用户项目；本地草稿、JSON、分享链接、PNG 和循环回放只保存动作意图，刷新后从同一 verified package 确定性重建目标状态与效果结果。
## 455. Canonical headless combat core v1 / Critical scenario v1

`createCanonicalHeadlessCombatCore()` is the single UI-independent entry point for combat compilation and simulation. It exposes `catalog`, `compile`, `validate`, `simulate`, `evaluate`, and `explain`; all six consume the same normalized project/scenario input and emit a stable run envelope:

```text
CanonicalHeadlessCombatRun
  contractName / schemaVersion
  inputHash / traceHash / dataIdentityHash
  validation
  compiledScenario / executionPlan
  canonicalTrace
  simulation / evaluation / explanation
```

`canonicalTrace` is a compact semantic projection of the authoritative simulation result. It preserves stable action, hit, effect, resource, target-state, and diagnostic identities without UI coordinates or DOM state. Workbench calls the same core for authoritative compile/simulate, comparison baselines, and placement compilation; browser-only state is outside the contract. Project document timestamps are excluded from `inputHash`, while mechanics-relevant action timing, loadout, initial state, hit overrides, and combat scenario fields remain included.

`combatScenario.critical` uses `AzPrCombatCriticalScenario` schema v1:

```text
critical
  contractName = AzPrCombatCriticalScenario
  schemaVersion = 1
  policy = sampled | expected | critical | non-critical
  seed
  randomAlgorithm = seeded-xorshift32-stream-v1

action.hitOverrides[hitIdentity]
  willHit
  criticalPolicy = inherit | sampled | expected | critical | non-critical
```

All runtime SP, HP, toughness, Buff, resource, and critical results continue to use the existing simulation trace; no result is persisted as a UI projection. `sampled` consumes one deterministic xorshift32 value per eligible hit in normalized event order and records seed, stream index, roll, threshold, and outcome. `expected` computes weighted damage without emitting a fake critical event; if a critical branch would alter Buff, resource, shield, or later state, validation returns an explicit branch-required diagnostic. `critical` and `non-critical` force only the critical decision and do not bypass hit eligibility or other mechanics.

Old projects without `combatScenario.critical` normalize to explicit `non-critical`, preserving the three M10 golden baselines. Existing `hitOverrides[].criticalRoll` remains readable for compatibility; new writes use the scenario contract and `criticalPolicy`. Local drafts, project JSON, share links, PNG metadata, scheme copies, undo/redo, and reload all preserve the same normalized critical input. No Workbench project schema version bump is required because the new fields are optional and handled by the shared normalizers.

## 456. Canonical critical stream R1 / Analysis replay

`validateCombatCriticalScenario(value, { actions })` 现在同时扫描场景策略和逐 hit 覆盖。只要任一可达 hit 的有效策略为 `sampled`，输入就必须带显式 seed，并在预检与最终结算分别创建同 seed 的独立确定性随机源；最终规范 trace 的首个采样索引始终从 0 开始，预检结果不得消费正式序列。

暴击分支在命中时读取来源 `CRI` 与目标属性 102 `CRI_DEFENSE`，并按 `clamp(CRI - CRI_DEFENSE, 0, 10000)` 生成 `criticalThreshold`。分支 trace 保留 `sourceCriticalRate`、`sourceCriticalRateBasisPoints`、`targetCriticalRateDefense`、`targetCriticalRateDefenseBasisPoints`、`criticalThreshold`、roll 与 stream index，便于重放和解释命中时动态属性变化。

Workbench 分析报告复现通过 `WORKBENCH_HEADLESS_COMBAT_CORE` 重建并保存 canonical input/trace hash、暴击 policy 与 seed，不再直接调用底层 `compileProject` 或 `simulateScenario`。报告的 action source bindings 只冻结带 `actionId` 的动作交易；自动回能等系统交易仍完整保留在 canonical trace，避免把系统事件错误归入某个动作来源。

## 457. 敌人等级属性 Profile / Enemy Level Stat Construction

生成目录新增 `enemy-level-profiles.json`（kind `azpr-enemy-level-profile-catalog`）。该文件由 `enemy_pack.json`、`enemy.json`、`unit_property.json`、`template_value.json` 与 `template_difficulty.json` 投影，保存客户端运行时所需的最小结构：

```text
EnemyLevelProfileCatalog
  attributeDefinitions[]
    key / attributeId / divisor
  profiles[]
    templateId / source
    levels[]
      level / templateValueId / coefficients[]
  templateDifficultyLinks[]
  evidence

Enemy.levelProfile
  status
  enemyPackId / templateId / levelPolicy / levelParameter
  profileId / source
```

`attributeDefinitions` 固定覆盖 `ATK / MAXHP / DEF / MDEF / WEAKNESS_POINT_MAX` 和 10 项元素抗性。GameAssembly 的 `FormulaUtility.CalculateAttribute` 证明属性 ID `1/3/4/5/201/229` 使用除数 `10000`，其他属性使用除数 `1`。`Enemy.levelProfile.status` 只有在默认 enemy pack、template 与生成 profile 均可唯一解析时为 `ready`；缺失时保留精确状态，不任意选择同敌人的其他 pack。

`resolveEnemyLevelStats({ enemy, level, enemyLevelProfiles })` 是 compiler/headless/Workbench 的公共纯解析入口。它要求精确等级行，输出：

```text
EnemyLevelStatResolution
  status / ready
  rawTemplateStats
  stats
  attributeAudit[]
    baseValue / coefficient / divisor / finalValue
  source
    enemyPackId / templateId / templateValueId
    levelPolicy / levelParameter
    targetLevelAppliedToStats = false
    sceneAttributeScaleApplied = false
```

编译后 `levelScaling.stats` 保存完整客户端等级成长基线。为兼容既有 runtime 合同，`scenario.enemy.stats` 的 HP/双防仍是等级成长基线，由 verified runtime 再应用 `hpMultiplier / defenseMultiplier`；韧性上限和初始值则继续在编译时应用 `toughnessMultiplier`。新增 `effectiveStats` 统一表示最终 Workbench 面板：HP、双防和韧性均已应用各自最终倍率。`effectiveStats` 只供面板与审计消费，不重复进入伤害结算。

`scenario.enemy.level` 同时保留为 verified damage runtime 的 `targetLevel`；它对防御因子与等级压制的影响和属性成长是两条独立消费链。缺 profile、缺默认 pack 或等级越界时，解析器令 `stats / effectiveStats` 的各数值字段为 `null`，Workbench 显示缺证据状态，compiler 不回退原始模板面板、不插值、不外推。WorkbenchProjectFile schemaVersion 不升级；项目仍只持久化 enemy ID、level 与最终倍率，profile 由生成 game data 在导入、canonical、Machine Axis、cycle 和草稿 round-trip 时重新解析。

## 458. Machine Axis primary objective / enemy profile / healing contracts

Machine Axis 新增严格、版本化的 `AzPrMachineAxisObjectiveContract` 与 `AzPrMachineAxisObjectivePolicy`。每个 objective 保存 `objectiveId/classification/formalEligible/scoring/proofRequirements/targetPolicy/objectiveHash`；三项 primary 与三项 legacy-diagnostic 的定义、默认值和目标政策进入 scenario policy 与 canonical input/data/trace/build hash。

`scenario.enemy.profile` 使用 `AzPrEnemyProfile` consumer contract，保存 enemyId、level、profileHash、来源 identity/hash/status、实际 maxHp/DEF/MDEF/maxToughness/元素防御与 break rules。该结构不重复计算等级成长；合并后的 enemy-level pipeline 负责构造权威输入。

`AzPrMachineAxisFastestKill` v1 输出首次致死 proof：`lethalFrame/timeMs/cursor/sourceActorId/sourceActionId/hitIdentity/requestedHpDamage/effectiveHpDamage/overkill`。未击杀候选不生成正式 TTK；首次致死 cursor 后的 HP 或 toughness settlement 仅进入 `stopAfterDeath` 与 warning 诊断，不改变 kill 可行性或 TTK。

canonical damage event 增加 `preDefenseValue/requestedHpDamage/effectiveHpDamage/overkill/inBreakForHpDamage/hpDamageMultiplier/toughnessBefore/toughnessAfter/breakTriggered/deathTriggered/deathState/settlementCursor`。Cycle 报告保存逐包 settlement 与敌人状态迁移，边界包括 HP/韧性、defeated、break phase、恢复计时与 profile 来源。

batch/search/cycle/kill 的 `metrics.healing` 统一为 requested/effective healing、overhealing、effectiveHps、settlementCount 与 source actor/action 聚合。只消费 canonical 实际治疗 settlement；shield、suppressed 和 vital damage 均明确排除。

## 459. Enemy toughness client settlement evidence / capture v3

新增来源驱动的 `AzPrEnemyToughnessSettlementClientRuntimeEvidence` 与冻结报告。artifact 同时绑定 TC `GameAssembly.dll / dump.cs / script.json` 的 bytes、SHA-256，25 个方法 RVA/签名、字段/枚举、17 个 PE basic-block range bytes/SHA 和 8 个直接 callsite；生成器从外部文件与 PE 重算，`--assert-clean` 不接受只存在不匹配的文件。

`runtime-capture-hook-manifest` 升为 `azpr-tc-20260709-three-value-runtime-capture-v3`，新增普通/真实/纯韧性 output、HP/韧性 setter、weak-state getter/setter、WeakBreakSystem local/remote update 与 Unity frame/deltaTime hook。真实记录统一增加 `captureSequence / clientFrameCount / clientDeltaTimeSeconds / threadId`，并可保存包内 HP、韧性、weakState、outputDamage/realDamage 前后值；self-test、synthetic 或 runtime 自身输出不能关闭客户端 evidence blocker。

verified damage packet 新增：

```text
settlementOrder = [
  hp-output-calculated-from-pre-break-state,
  toughness-settled,
  break-state-transitioned,
  hp-settled
]
```

该数组进入 canonical damage、cycle settlement packet、kill proof 与对应 hash。普通和调谐伤害都先以 packet 前 weak state 计算 HP output，再结算韧性/破韧状态，最后结算 HP，匹配已闭合的客户端单包调用顺序。

`m12-enemy-settlement-runtime-v2` 新增顶层 `formalScoring`，字段为 `formalReady/formalStatus/scoreAuthority/scoreBasis/clientParityStatus/clientParityRequiredForCurrentFormalScore/replacementPolicy`；`evidence` 改为独立的 `clientParityReady/pendingCode/leavesOpen/scoreSensitiveLeavesOpen/nonBlockingLeavesOpen`。当前 `formalReady=true` 只授权版本化无头 runtime 分数，`clientParityReady=false` 仍要求真实受控 capture。`semantics` 还固定 `formalScenarioExecutionPath=local-controlled` 与 `fastestKillScoreBoundary=first-lethal-settlement-cursor-inclusive-tail-non-scoring`。该完整合同及 hash 进入 cycle/kill proof 与确定性 hash。

## 460. Enemy toughness controlled capture integrity / preflight

`runtime-capture` 的 toughness 记录增加三层稳定关联：全会话单调 `captureSequence`，每个 `DamageElement.Execute` 的 `eventIdentity / damagePacketSequence / sourceSequencePath`，以及每次 native hook 调用的 `hookInvocationIdentity / hookMethodKey`。每条事件同时保存客户端 `clientFrameCount / clientDeltaTimeSeconds / threadId`，从而可以区分同帧跨包顺序、嵌套调用、线程切换和状态机 update。

JSONL 会话以唯一 `capture-session-end` 结束：

```text
capture-session-end
  status = capture-complete
  agentEmittedEventCount / hostReceivedEventCount
  finalCaptureSequence
  damagePacketCount / hookInvocationCount
  openThreadStateCount
  diagnosticCount / diagnostics[]
  completedAt
```

Workbench production audit 对 toughness capture 强制检查 sequence 从 1 连续、frame/delta/thread 完整、hook invocation entry/exit 成对且无重复、同 packet/invocation 不跨线程、agent/host 数量一致、无未清栈与 agent diagnostic。缺失结束记录、丢包、重复 hook、线程漂移或帧号缺失均 fail closed。normalizer v3 移除非确定性生成时间、本机 PID、模块路径/基址和输入绝对路径，重复运行逐字节一致；结果按原始 bytes 绑定精确大小与 SHA-256。synthetic/self-test 只可验证工具，不可成为客户端证据。

`runtime-capture:preflight` 仅核对 manifest、GameAssembly/dump/script 身份并枚举可附加进程，不启动或附加客户端。新输出将 `formalScoringPolicy` 与 `clientParityGate` 分开：前者绑定 `m12-enemy-settlement-runtime-v2` 且明确 preflight 不计算分数，后者保留四条 `leavesOpen`、112001 所需观察接口和最小 operator steps。已提交的 2026-08-09 blocked 报告中的旧 `formalReady=false/formalScore=null` 是政策变更前的 evidence-gate 快照，不能反向把 runtime-baseline 分数描述成已取得客户端 capture。

## 461. Machine Axis optimization diagnostics projection

Machine Axis run 新增只读派生结构 `AzPrMachineAxisOptimizationDiagnostics` v1。它不改变项目保存 schema、动作执行、伤害公式、cycle/kill 判分或现有 canonical input/data/trace hash；`simulate` 额外发布 `optimizationDiagnostics` 及其 hash，`batch/cycle/kill` 在各自评分窗口复用同一投影。

```text
optimizationDiagnostics
  scope
    kind / interval / startTimeMs / endTimeMs / endCursor
  damage
    totalRawDamage / totalEffectiveHpDamage / totalToughnessDamage / hitCount
    byActor[] / byAction[] / bySourceKind[] / byElement[]
    tuning
      overlimitDamage / overlimitShare
      heldTuningDamage / heldTuningShare
      totalTuningDamage / totalTuningShare
      damageOverTime / damageOverTimeShare
  energy
    overall
    actors[] / kibos[]
      startValue / recoveredAmount / spentAmount / endValue / maximum
      utilizationRatio / endingFillRatio / capUptimeRatio
      recoveryByReason[] / spendByReason[]
    insufficientActions[]
  tuningMarks
    overall
    profiles[]
      start/acquired/consumed/expired/end/availableStacks
      consumptionRatio / expiryWasteRatio
      coverageRatio / capCoverageRatio / averageStacks / maxStacksObserved
  recommendations[]
  diagnosticsHash
```

Damage runtime/canonical projection 同步补充 `elementalType/sourceKiboId/passiveSkillId/battleEffectDot/kiboPassiveDerivedDot/tuningKind/tuningProfileKey/tuningMarkId/tuningMarkCount`，使元素分布、来源分类和超限占比不再依赖效果配置 ID 或字符串猜测。元素名称来自生成数据的 element catalog。

能量利用率口径为 `spent / (scopeStart + appliedRecovery)`；由于满能状态下未发生的理论回复不进入 runtime event，本投影不伪造 overflow 数值，而独立输出 time-weighted `capUptimeRatio`。印记利用率同时保留消费率、自然衰减浪费率和时间覆盖率，避免把依赖持有收益但不消费的轴误判为零利用。Cycle 使用 `[loop.start, loop.end)`，kill 使用首个 lethal runtime cursor inclusive，保证诊断窗口与评分窗口一致。

## 462. Cycle eventual-periodic operation and metric closure

Cycle 输入仍是显式半开区间 `[startFrame,endFrame)`，但边界不再被解释为“每圈 Buff、DoT、韧性和伤害必须完全相等”的人工干净相位。`machineAxisCycleEvaluator` 将同一输入按固定相对帧自适应重放 4/8/12 圈，最多允许 32 圈；动作可跨输入区间边界，只要后续重复调度没有真实 occupancy/readiness 冲突。

输出新增 `stabilization`，每个 seed 记录：

```text
policy = eventual-periodic-operation-and-metrics-v1
replayCount
operationPeriod
resourcePeriod
metricPeriod
scoreStatePeriod
```

`operationPeriod` 要求所有重复输入实际执行且解析为同一 public/control/subskill/normal-input form；`resourcePeriod` 独立检查角色 SP、奇波能量和特殊资源在稳定周期中不净亏；`metricPeriod` 记录自动剔除的 `transientCycleCount`、周期圈数、逐相位伤害及平均伤害；`scoreStatePeriod` 对会影响后续结算的语义状态做周期确认，避免仅凭连续几个相同数字忽略延迟事件。任一动作在第 N 圈因 CD、SP、占用、普攻链或形态变化失效都会 fail closed。

`metricPeriod` 的 hash 使用 cycle-local semantic identity：replay 派生动作先映射到同一 phase/source action identity，`cycle-N:` 实例前缀不进入比较；held/overlimit 等 synthetic damage hit 中的绝对时钟改投影为循环内相对帧。结算包仍保留 action/hit 来源、循环内帧位、伤害、韧性、break flag 与顺序，因此只消除“第几圈/全局几点发生”的实例噪声，不会把不同来源、不同相位或不同结算合并。`observedCycles[]` 继续保留原始绝对 trace 供审计。

正式 `metrics.loopHpDamage`、`cycleDps`、贡献与 `optimizationDiagnostics` 改为稳定周期的每圈平均值。伤害/治疗/命中/回能/印记等可加量除以周期圈数；伤害占比、能量利用率、印记消费率/覆盖率等比例保留由完整稳定周期总量计算的加权结果，不对逐圈百分比做算术平均。`observedCycles[]` 保留全部探测圈，`steadyCycle` 保存正式每圈平均，旧 `firstCycle/secondCycle` 继续作为稳定期代表圈兼容诊断消费者。

普通攻击 phase label 仍不单独充当边界门；`idle` 与 `reopen-window` 只要在所有稳定圈把同一左击解析为相同实际形态即可。A1→跨边界解析成 A2 或后续圈 cooldown/resource 失败继续拒绝。一次性暖机 Buff 只计入 `observedCycles` transient，不再抬高正式循环分数；双圈交替伤害按完整周期平均。

## 463. Switch-exit projectile materialization lineage

`AzPrVerifiedSwitchExitTailPolicy` 的 packet evidence 新增 `referenceKind / materializationKind / materializationSourceIdentity / materializationSourceBindingIdentity`。脱手尾包只接受两种确定性来源：带明确 `launchFrame/materializationFrame` 的 projectile，或 `referenceKind=bulletElements` 且绑定单一已应用 `landed-hit-cardinality` 触发帧的生成弹体；普通 `bulletElements`、未知多帧触发或缺失谱系仍 fail closed。

组合蓄力释放现在同步平移 `frame/startFrame/launchFrame/materializationFrame/impactFrame/endFrame` 及嵌套 activation condition，并保持原本无 trigger 的 catalog/effect graph 节点为无 trigger，避免把预载或未应用节点伪造成 owner-bound 时间线事件。切人早于弹体物化时取消后续包，晚于物化时保留完整脱手生命周期，恰好同帧且没有 phase/source-order 证据时继续返回 `actor-switch-exit-tail-order-unresolved`。该变化不修改项目保存 schema，但会改变 switch-tail policy/runtime assessment/settlement hash，旧 search authority 必须失效并重建。
# 2026-09-10：客户端接入侧产物与摘要去门禁

- 新增 `azpr-client-intake`、`azpr-client-catalog`、`azpr-client-semantic-diff`、`azpr-client-code-index`、`azpr-client-candidate-database` 与 `azpr-client-mechanics-plan`，均 `schemaVersion=1`。这是独立快照/开发侧协议，不改变 Project 保存 schema。
- 原始表保留 `fields/rows`；超过 JS 安全整数范围的 int64 使用十进制字符串。Unity 导出保留 serialized file、PathID、外部引用和完整 type tree；不可直接编码的字符串使用 JSON Unicode escape，二进制字段用 base64。protobuf 仅解析 wire 层并保留原文，不自动推定字段业务语义。
- 候选映射使用 `collections.<name>.items[].values/raw/source`，新增培养字段无需先修改二测 Actor 模型。所有候选保持 `runtimeReady=false`，不作为 Workbench 当前数据。
- 数据库验证增加 advisory `warnings` 和现场 `contentHash`，摘要缺失/漂移不影响结构校验。搜索 `authorityHead` 仅记录；运行内容摘要现场计算，续跑继续检查实际输入一致，避免跨机制混算。
- 当前运行时包接受可选 `rulesetId=legacy-tc-cb2`，显式新客户端或 `runtimeReady=false` 会返回 `client-ruleset-not-implemented`。旧包的哈希字段可用于追溯，但不再要求为加载而重签。
- `AzPrMachineAxis` v1 的 `dataIdentity.verifiedMechanicsPackageHash` 改为可选且允许 null，兼容旧文件；机器轴和外层模板不再以此拒绝执行，仍校验实际 package ID/profile 和动作、资源、配置合法性。
# 2026-09-10 客户端动作候选与引用缓存

新增独立导出合同 `azpr-client-action-candidates` v1、按 owner/control 分文件的源动作候选、`azpr-action-mechanism-tasks` 和离线检查页草稿 `azpr-client-action-draft` v1。它们由 `scripts/client/action_intake.py` 从本次客户端快照生成；保留源表行、跨 CAB 对象身份、原始字段、时间线分支、条件跳转和独立召唤物执行者。

候选 `runtimeReady=false`，草稿 `simulationReady=false`；源时间线长度与有效动作占用分开，伤害与弹道命中未确认时保持 null。预加载资源不作为已执行效果。未改变 Workbench 项目保存 schema 或现有生产计算规则。

manifest 导出增加 `dependencyIds`（asset dependency pool）；它与原有 `referenceIds` 方向不同。`ingest --unity` 与动作补充依赖共用机制路径过滤，非机制媒体记录在 deferred 列表。SQLite 索引是可重建缓存，不是认证或准入凭据。

## 2026-09-10 源输入窗口合同与 Machine Axis 绑定

新增 `azpr-client-action-runtime` v1，包含 profileResolution、每个 form 的 inputWindows/temporalEvents/capabilities；代码索引保留嵌套 enum 的完整名称。输入规则、事件观察与伤害能力分开记录。草稿 `azpr-client-action-draft` 可使用 `startFrame` 或 `input` 描述源窗口输入关系。

绑定结果输出既有 `AzPrMachineAxis` v1，没有修改其 schema 或 Workbench 保存 schema。规则适配器对源客户端版本负责，已绑定的动作仍需通过既有核心校验；工具在模拟后核对 resolvedControlSkillId/resolvedSubSkillIndex/startFrame。publicVariantIndex 由公开 actionKind 解析；`intent.semanticVariant` 只用于实际存在的语义选择器，不能拿普通 UI 变体索引代替。

## 2026-09-11 批量回放诊断合同

新增独立 `azpr-client-action-coverage` v1：rows 按 owner/form 记录 sourceReachability、绑定/前置/回放状态、issues、结算及 runnability；summary 区分核心调用记录与来源记录，`allSelectedRecordsReplayed` 仅指本次筛选范围。filters 保留 owner/form 范围；ownerSourceIssues 保留来源问题。合并报告每行的 casePath 指向原始证据，不依赖各分轮 case ID 全局唯一。

各 case 保存实际使用的 draft/axis、初始状态、主控角色与槽位调整记录；完整 simulation 采用 gzip JSON 保存。原始失败和历史分轮不覆盖。该合同不进入 Workbench 项目持久化 schema。

TC 输入 profile 增加 continuousCommands / continuousCommandEvidence，编译窗口增加 commandEvidence。ContinuousAttack 命令不再从 InterruptSkill 的 allow 标志推导；枚举编号仍按本次 code-index 读取，语义适用范围仍是当前 TC build。

## 2026-09-13 草稿蓄力输入

`azpr-client-action-draft.actions[]` 增加可选 physicalInput，支持 mode=hold、pressFrame、releaseFrame、executionFrame 和 sourceKind；绑定后进入既有 Machine Axis intent.physicalInput，无项目保存 schema 变更。executionFrame 必须等于动作实际安排帧；releaseFrame 是上一轮物理输入释放边界，不是复合蓄力此次松手时间。

报告成功判定统一使用动作身份、执行数量、runnability 与合法性证明。多轮覆盖报告合并保留既有 casePath/sourceReport，并检查每个证据文件存在；递归统计分轮核心调用，避免把已合并报告误当有独立 cases 目录。

## 2026-09-13 复合蓄力窗口与执行身份

客户端输入产物增加 chargingWindows（源范围、执行目标、sourceOrder、source、ready），Charging 枚举按本次 code-index 读取。草稿增加可选 releaseInputFrame，相对蓄力入口起始帧；绑定器从已存在且与新源窗口一致的释放合同推导 semanticVariant，不接受任意 UI 变体索引。

绑定 resolutions 新增 executionForm 和 chargingRelease；sourceForm 继续表示源入口，executionForm 是本次松手应执行的目标，不能互相覆盖。chargingRelease 记录实际选择窗口、语义 selector、释放帧及预计组合占用，模拟结果逐项复核。现有 Machine Axis 与 Workbench 项目保存 schema 不变。

### 2026-09-13 效果编译与联携草稿

独立效果中间层 schemaVersion=1：effects.nodes 按实际 CAB/pathId 标识，保存 class/kind、原字段、公式引用、参数双声明、生命周期/目标声明、引用边、来源与问题；form-effects.forms 保存源事件和效果闭包关联。闭包成员不意味着执行，runtimeReady=false；未知类型与冲突参数不自动映射旧机制。

输入 profile 增加 bufferClock、bufferClockEvidence、continuousIgnoresInterruptBehavior；仅当前客户端证据覆盖的规则适配器使用。联携草稿仍使用已有两项 public-action，不扩展 Machine Axis 保存结构。新增专项场景显式携带现有 jointAttackRuntime、低韧性及击破条件。

### 等级覆盖与源切人草稿

新增独立parameter-overrides schemaVersion=1，entries键为elementId:skillId:level，值保留所有源行候选、1起始参数位置、问题和行路径。resolved-parameters.contexts记录确定上下文的values和逐位置provenance；ready只表示参数解析，runtimeReady仍为false。

客户端草稿新增kind=switch条目（owner/targetOwner/startFrame），编译为已有Machine Axis switch intent，不改其保存schema。binding.resolutions中switch项保留预期children，核对核心trace.derivation、variants.selections、帧数和总执行数。自动覆盖场景对on-enter被测角色保留后台起始位置；显式初始状态继续保持原样。

### 场景事件、派生招架与控制器补编译

Machine Axis v1增量增加intent.kind=scenario-event和eventType=successful-parry，限定system持有、零时长。旧intent不增加空eventType字段，不改变旧输入规范化结构。工作台草稿及createEnemyEventAction支持明确零时长，旧事件默认时长保持；canonical事件payload保留eventType。工作台导入导出支持该事件，运行分类明确标注场景假设。

binding新增wrapperExecution，入口sourceForm与实际executionForm分开记录，校验包装入口恢复帧、派生目标源时间线及实际占用。控制器补编译报告kind=azpr-client-control-supplement，带sourceCandidates/sourceSnapshot/controls；输入和效果编译器支持同源supplement，输入包带sourceSupplement。源SQLite以只读方式打开。

输入profile增加interruptBehaviorEnum、members.castSkill及directCastExecution，枚举从本次code-index读取。仅无需动态输入重映射的直接施放窗口可参与调度。

## 2026-09-15 国服客户端来源格式
新增 binary-name manifest 分支，保留 binaryName/fileId 并使用同版本 BuildinCatalog 定位；sliceCrc32 验证所读数据与当前清单一致。LRGB支持5至8字节long。自动选择NewTableMmap/VString原始容器，但未解码内容保持partial。当前输出独立位于work/cb3-cn-0306，不改变项目保存schema或生产机制包。

## 2160028原生MMap解码
新增mmap_codec.py和mmap_tables.py、client-mmap-tables.py：AES密钥表解包、按物理位置XOR、VString引用、fixed-row LRGB导出。实际headerBytes=4120，原生offset保持明确基准；导出保留fields/rows/source，不修改项目保存schema或生产公式。

## AzurConfig原生对象目录
新增azur_objects.py，按source UObjectId(localId,pathId)、动态VType和absolute pointer索引；允许同对象在基类/派生类目录等值重复，拒绝冲突，检查packed buckets/数组/指针范围。源控制器导出保留轨道null引用与未展开字段，不改变项目保存schema或生产运行合同。

## 原生行为字段读取
新增NativeFields读取器，验证getter reader与类型一致，保留逐字段issues、enum原值、VString原ID和sourcePointer；循环和未知值型不猜值。行为occurrences与唯一对象分开保存，效果ID索引保留多来源候选。未改变项目保存schema或生产运行合同。

## 内联getter与MyFloat读取
NativeFields接受显式reader别名列表；MyFloat输出_serializedValue十进制字符串和fractionalBits16，保留int64精度。当前schema补充只覆盖真实原生offset分支，旧schema和输出保留，不修改项目持久化模型。

## Vector3及曲线读取
NativeFields新增显式Vector3 reader、32字节MyCurveKeyframe布局、last-curve-key-time派生读取。定点时间/数值仍使用原始64位字符串；schema仅记录当前原生证据，不改变项目保存或生产公式。

## 显式缓存事件状态
共享输入模块新增currentFrame/bufferUntilFrame/ready状态步进接口，OnEvent严格大于阈值消费、Update严格等于阈值消费。不修改保存schema，既有输入接口保持，当前CN实例路由尚待接入。

## 输入实例状态
新增instanceId/active/buffer状态及显式initialReady，end/reset停止该实例派发并保留原buffer用于审计。不修改项目保存schema，不推定native对象池ready清零。
### 三测预输入更新阶段（2026-09-15）
输入瞬时实例可显式携带consumeAttackPreInputOnUpdate；首次更新期间使用pendingUpdateFrame保留帧并等待真实路由事件，finish后移除。缺少显式标志不能启动新阶段接口；字段不进入项目保存schema。尚未安装CN生产合同。


### 2026-09-15 技能文本错位修复
当前原生table_data含独立语言目录，旧raw语言包不能与其配套使用。导出器已补齐完整目录及连续载荷校验，最新快照为work/cb3-cn-0306/tables-2160028-native-language，入口为owner-entries-2160028-native-language。506 CHS语言表与独立导出一致；11201技能等级行的描述引用全部解析，4435等级name标签引用明确缺失。1881配置表和287 owner动作绑定不变。Python73/73通过；详细影响见work/cb3-cn-0306/skill-language-impact/report.json。当前未安装CN生产包，不将文本修复等同完整模拟可用。


### 2026-09-15 可复用技能文本编译
scripts/client/skill_text.py已接入原生表导出，亦可通过scripts/client-skill-texts.py独立运行。最新快照skill-texts.json含11201等级记录，按精确技能ID匹配并保留空参数槽；显示参数不作为战斗公式。与此前修正文本全量一致，新增报告269主表缺行及101显示参数槽不足，未补猜测值。Python77/77通过。详见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-15 当前客户端描述格式化
当前2160028重新提取的Lua确认描述按当前等级value替换，遇缺号停止收集，空值保留占位符。新增显式--preview-cn-0306适配；11201行的普通/详细描述共22344字段完整、58字段保留占位符，未宣称实际客户端UI已验证。Python80/80通过。来源及限制见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 普攻路由
依据当前客户端新增共享普攻路由选择：前置检查通过后，连续攻击优先（EvadeBoostAttack槽207例外），再打断桥，最后直接施放。状态必须在前置通知回调后读取；尚未实现完整前置及生产CN合同连接。专项32/32、构建/引用审计通过。详见work/cb3-cn-0306/STATE.md。


### 2026-09-16 养成装配来源接入
新增scripts/client-cultivation.py同源培养目录及现有静态属性入口的显式CN分支。支持rank等级限制、grade/hero_break独立来源、灵子培养行、装备完整主属性组与套装件数选择。当前只完成来源/限制层，ready=false，未计算完整CN面板或执行套装效果，也未安装生产UI。用户已要求优先完成这一部分，下一步和缺口见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 角色与灵子数值组件
现有静态属性入口加入当前客户端角色基础模板乘算和灵子等级+突破累计属性组件。121真实来源案例、4394值与独立Decimal计算一致；空数值属性明确保留缺失，不作0。当前仅staticComponents，尚未汇总最终面板、应用职业/装备/定弦/套装效果，ready仍false。来源与后续见work/cb3-cn-0306/STATE.md。


### 2026-09-16 分组属性与装备主属性聚合
复用现有aggregateStaticAttributes，按当前battle_info分组生成knownSourcePanel，加入完整装备主属性组。143装备最低/最高等级286案例、2002分组数值经独立Decimal核对；旧角色/灵子数值未变。该字段为已声明来源的部分面板，complete/appliedToCombat=false，不改变最终stats或项目保存schema。副词条、培养技能、职业条件及套装执行仍待接入。


### 2026-09-16 三测三值和通用印记基础API
现有运行时导出CN普通/超限进盾前伤害、独立BREAK_VALUE削韧、分支回能与共享计算；印记生成模块导出九属性持有和消耗效果定义。54专项回归通过，构建/引用审计通过。尚未完成生产时间轴切换、最终扣血/真实伤害和印记Buff调度，定义不是已经执行的效果。详见work/cb3-cn-0306/STATE.md末尾。


### 2026-09-16 显式CN时间轴合同接入
simulateScenario可接cnCombatContract，复用原三值适配器、状态累加器和Buff时间轴。已跑通无盾扣血/保底生命、独立削韧回能，以及持有印记Buff施加与移除。合同缺失或错误直接拒绝，不回退二测预估。当前只有显式编译合同入口；源动作自动编译、工作台默认CN包、有盾结算及印记周期/消耗附加事件仍待接入。cnCombatContract是模拟调用选项，不是新增项目保存字段。

### 2026-09-16 CN合同派生扩展（非保存schema变更）

- cnCombatContract新增scheduling=native-packets、initialShields、shieldPolicy=native-ordered、markConsumptions、markPeriodicWindows；packet保留实际源叶身份和triggerSourceIdentity，伤害带原生类型/元素/穿透覆写。
- scenario内部派生cnScheduledPackets/cnReplaceScheduledPackets进入同一threeValueGenerationLayer，原三值运行时与状态累加器复用；result新增cnShieldSettlement.history/finalState，calculator output可携带calculationTrace。
- 周期窗口必须绑定firstTickTimeMs/endTimeMs/includeEndTick及native sourceSequencePath，未知时序拒绝；不新增UI持久化字段，不默认安装CN包。
- scripts/client-cn-contracts.py输出全员来源合同、共享复合身份对象图、公式与覆写；runtimeReady保持false，不能按源图可达性自行生成命中。

### 2026-09-16 CN真实与原生timer输入（派生合同）
markConsumptions.light新增realDamage独立上下文，编997+996；fire可提供timerUpdates[{timeMs,elapsedRawQ16,active,canTrigger}]，新实例Count=0，时钟倒退拒绝。无保存schema变更。real stage为before-hp-protection-integerization，持盾场景暂不支持。

### 2026-09-16 CN消耗实例调度
消耗Buff使用每次事件独立effectId，以目标+原生效果身份管理Cover/Coexist并生成显式remove命令；不按sourceActorId分割目标上的共存容量。generatedMarkKind识别可取消的火future packet。仅派生合同，无持久化schema变更。

### 2026-09-16 来源公式与控制规则合同
来源formulas.json新增compilation(AST/parameters/functions/runtimeSymbols/contextDependencies/syntaxReady/runtimeReady)和nativeProgram/nativeProgramReady，formula-source.json单列当前物理来源。control-rules.json包含当前配置百分比/时间窗与敌人diminishingReturns。全部为离线/派生数据，不改变保存schema、不自动安装默认生产包。

### 2026-09-16 CN packet原生基础公式
packet.damage新增可选nativeFormula(build/id/formula)、formulaParameters(已解析最终参数)、formulaContext(selfActorId/sourceActorId/sourceHeroGrade)。与baseDamage或attackRatioBasisPoints互斥；runtime trace新增native-base-formula含逐指令栈深度/值与诊断。非保存schema变更。

### 2026-09-16 三测装备持久化字段
actor.loadout.nativeEquipment可选数组[{id,level,quality,grade}]，与旧equipment槽字典及equipmentLevels分离，创建/规范化/JSON保存保留新字段，不按旧+9限制截断。CN显式合同新增nativeEquipment(catalog/baseAttributesByActor)及damage.attackSource=native-equipment-panel，禁止与显式attack重复输入，result.cnEquipmentPanels追溯。品阶技能或套装执行未完成时拒绝完整面板，旧工作台不静默应用。UI目录cn-equipment-catalog.json按需加载。

### 2026-09-16 装備词条合级与套装静态属性
nativeEquipment结果增加mergedSkillEntries、setActivations.attributes/dynamic与完整来源；普通词条合级封顶，特殊条目多来源mergeReady=false。compileCnEquipmentPanel接additionalSkillEntries并返回deltaByAttribute，CN合同支持additionalSkillEntriesByActor。基础属性输入须排除装备及共享词条，避免重复。无新增保存字段。离线schema-v6支持内联UObjectId，来源合同现v5、效果导出现v6。

### 2026-09-16 CN装备事件合同
contract.nativeEquipment.events增加显式原生事件输入（事件类型、来源actor/action、时钟/源序、命中与条件/目标上下文），可选effectCatalog默认为当前生成子集；result.cnEquipmentEvents为匹配journal。compileCnEquipmentPanel内部handledDynamicSetSkills由已注册事件编译器提供，非默认放行。共享effectTimeline的strict-source-sequence支持sourceIdentity.sourceSequencePath及显式remove顺序。无新增保存字段；UI目录语言名称改为按表查找。

### 2026-09-16 CN装备冷却与叠层
生成规则新增cooldownMs/initialLastTriggerSeconds/counterLimit/sourceFrequency/registrationTargetType、效果stackMode/maxStacks及modifier.scaleWithStacks。有冷却的nativeEquipment.events须battleTimeSeconds，Source2注册须elementSourceActorId；BeforeDamage/BeforeCriticalDamage须hitKey和前置源序。无新增项目保存字段，仍由显式CN合同消费。


### 2026-09-16 CN动态品阶等级profile
cn-equipment-event-effects增加gradeSkills（仅支持项）及gradeProfileCoverage；每项绑定skillEntryId/entryRowId/skillId/level/subSkillId/controlSource，完整待解析记录在work/cb3-cn-0306/equipment-grade-profile-audit.json。compileCnEquipmentPanel新增内部handledDynamicGradeSkills和gradeActivations，CN适配器把品阶与套装激活项一起送入同一事件编译器，按精确等级匹配，Buff来源带skillEntryId/skillLevel。无新增项目保存字段，原始equipment.complete仍反映纯属性解析尚有动态部分；事件执行证据见cnEquipmentEvents/effectTimeline。


### 2026-09-16 品阶参数覆盖与初始化
gradeSkills保留overrides及控制来源；新增initialEffects表示已验证的永久属性叶。nativeEquipment.events允许kind='skill-initialization'的语义初始化输入，必需skillEntryId、ownerActorId/sourceActionId、timeMs、sourceSequencePath且无eventType；每个已装备常驻profile需一次明确初始化，缺失/重复/错配拒绝。永久效果仅在模拟窗口内投影，sourceIdentity.nativeDurationMs=null，覆盖来源记录overrideRowIds。没有新增项目保存字段，也不自动推定原生技能加载时刻。


### 2026-09-16 固定ATK百分比叠层
gradeSkills规则新增固定formula3/Percent2/ATK1的stack模式，复用已有scaleWithStacks、maxStacks、cooldownMs和共享Buff生命周期，不增加保存字段。编译器拒绝当前未绑定的事件类型（例如受击4），防止仅属性形态可解析就误标完整支持。当前生成支持47个动态等级配置。


### 2026-09-16 装备直接SP生成
equipment rule新增clearOnExitBattle及条件elementSources；AfterGetElement10事件必需eventElement:{id,asset,localId}。direct-sp效果包含amount，不生成长期Buff。compileCnEquipmentEvents返回packets，适配器统一注册并加入生产调度/消费完整性检查，保留generatedEquipmentEvent及等级覆盖来源。复用既有能量计算和上限；项目保存schema无新增字段。


### 2026-09-16 小数属性公式及raw会心输入
modifier可含nativeFormula/formulaParameters/requiresRawPropertyBaseline，编译事件时复用当前公式VM，valueRaw存MyFloat转换后的原值，保留formulaTrace。CN damage包可选masteryCriticalChanceRaw，与masteryCriticalChance互斥；公式3+Extra231激活的超限命中必须使用raw基线，按Q16属性汇总/ratio10000读取。新增native-mastery-critical-property计算trace。项目保存schema不变。


### 2026-09-16 原生受击记录绑定
nativeEquipment可含receivedHits数组：hitKey、receiverActorId、attackerEnemyId、timeMs、sourceSequencePath、sourceIdentity及stage='after-receive-damage'。AfterReceiveDamage4事件必须以receivedHitKey引用同一承伤人同一时刻的记录，并在其源序之后；禁止重复消费或遗漏事件。该记录表示已结算的外部原生事件，不生成角色HP/盾轨道。Buff来源/journal保留受击记录键及来源。项目保存schema未变。


### 2026-09-16 离线sourceBranches诊断
离线equipment-grade-profile-audit的每个profile新增sourceBranches，含triggerKind/eventType/eventCounter/timerFrequency/intervalTimes/durationMs/firstFrame/conditions/effects/pendingCapabilities。条件可带原生公式、参数及entityOperands的负customInt参数引用解析。此字段不进入生产gradeSkills；无保存schema和运行时合同变更。


### 2026-09-16 原生Block属性叶
客户端combineType5编译为既有stackMode='block'；未新增保存字段或第二种时间轴。事件编译器active索引在新命令被阻挡时保留原实例来源/到期，与共享时间轴BLOCKED语义一致。离线分支诊断以combineAdmission='block-existing-instance'标明已核实准入组件，不代表所属技能全部就绪。


### 2026-09-16 有限触发与定时条件
规则增加triggerKind及deleteChildrenOnReset，counterLimit0归一为1。events新增kind='trigger-reset'（完成后的显式清理）与kind='timer-attempt'（实际定时尝试），两者以triggerSource复合身份绑定；timer-attempt另需从0连续attemptIndex，禁止混带数值eventType。条件可携带nativeFormula/formulaParameters/layerQueries，限定Self层数查询并通过共享Buff时间轴求值。生成诊断区分未实现能力与requiredNativeInputs；无项目保存schema改变。


### 2026-09-16 CN动态shieldEvents
CN合同可含shieldEvents数组，必须native-ordered：id、operation(grant/remove)、timeMs、sourceSequencePath、targetKind='enemy'、targetId；grant携combineMode='cover'和既有shield结构，remove携shieldId。共享shieldSettlement增加grant/remove并在history标operation；finalState保留实例身份及剩余量。严格同帧源序，尾部事件由assertComplete收口。当前不接受actor目标或自动计算护盾授予数值。无项目保存schema改变。


### 2026-09-16 CN角色HP目标扩展
CN合同新增actorHpBaselines和initialActorShields，shieldEvents可路由有基线的actor。packets新增incomingDamage，actorId/targetId为承伤者，attackerEnemyId为敌人，actionId要求独立annotation；与同包damage/weakness/energy互斥。运行时新增actorHpDamage→actorHpDelta→actorHp状态提案和hpTargetActorId，source ownership显式分开attackerEnemyId/targetEnemyId。场景内部cnActorHpBaselines不进入项目保存schema。结果增加runtimeStateSnapshots.actorHpByActor及cnActorShieldSettlement；旧默认profile仍使用原三轨，工作台可视化待接。


### 2026-09-16 afterApply生息反应与原生盾排序
当前grade profile可带actorHpReaction；actorHpDamage adapter在共享状态应用后的同步afterApply读取after.actorHp。incomingDamage包可带afterReceiveDamage：emitted；为true时带battleTimeSeconds/sourceSequencePath；条件需要时带externalElementLayers和shieldPropertyValues(122/123/124)，混盾时shieldOrder提供endTimeQ16/instanceId。反应输出盾事件与标记命令共享现有轨道，保留causedByHitKey。
盾结构可带nativeOrder:{endTimeQ16字符串,elementId,instanceId}，用于动态授盾原生排序，不能代替实际endTimeMs过期字段。CN动态时间轴与投影共用对象，因果图纳入结算后生成命令；无项目保存schema改动。


## 2026-09-16 装备来源分支父子关系

离线equipment-grade-profile-audit的sourceBranches新增injectedByControl（无控制证据为null）、parentTriggerEdges（source/phase/effectOrdinal）、registrationTargetType、triggerParam1/2及combine/clear/exitBattle/deleteChildren字段。身份使用assetPath+localId；normal/zero/finish引用均保留，不将子监听器升级为常驻根。此为来源诊断，不改项目保存schema或生产效果合同，也不增加supported等级。


## 2026-09-16 CN定时尝试时钟合同修正

装备循环rule新增timerIntervalMs/ timerFirstFrame，来自triggerParam2/ timeExeFirstFrame；cooldownMs仍来自triggerInv。显式timer-attempt新增必填timerElapsedSeconds（原生元素duration），按Q16严格大于attemptIndex×周期判定，并检查单调性及范围；条件失败同样消耗尝试计数。不从动作起点推算，不改项目保存schema。旧缺时钟的输入现在报错。离线sourceBranches新增timerIntervalMs及native-element-elapsed-clock所需输入标记。


## 2026-09-16 触发器Reset的执行器范围

修正CN有限trigger-reset的子Buff删除范围：在匹配触发器来源后，还必须目标等于触发器自身执行器；其他角色/敌人上的效果保留自身生命周期。依据原生FreeElementByUniqueID(uniqueId,executorID)的定向实体分发。无合同字段或项目schema变化。


## 2026-09-16 挫锋临时监听器合同

CN装备rule增加temporaryListener及父级enemy-break-listener effect。父timer-attempt成功时读取listenerInstanceId/registeredEnemyIds；event27使用同一listenerInstanceId及weakBreakEvent(id,selfEnemyId,attackerActorId,sourceIdentity)，由持有者annotation锚定。窗口1100ms、严格源序、Cover换实例，记录listener-cover journal；减防仍为现有enemy battle-property命令并进入原有HP结算。effect sourceIdentity增加listenerInstanceId/weakBreakEvent。生成gradeSkills从74增至80；项目保存schema未变。


## 2026-09-16 单角色三测来源包

新增离线cn-hero-intake-bundle：hero、cultivation原行、skills/origins/levels精确文本联接、controls、issues、pending及summary；runtimeReady=false，executableActionCount=0，不把行为出现次数当动作数量。附objects.jsonl.gz按compound source保留原始对象。仅用于接入和审计，不改项目保存schema。


## 2026-09-16 小玉来源包的形态/等级绑定

离线control.rootOccurrences增加formIndices/trackGroupIndex/trackLabel/trackMuted；skill level增加damageBindings，含compound source、formulaParameters及精确overrideRows。没有生成自动命中帧，runtimeReady仍false。项目保存schema不变。


## 2026-09-16 小玉向量补充来源

离线hero bundle新增可选vectorSupplement(schema,addedFields)，对象仅补由RET有界getter验证的Vector3字段；旧字段冲突拒绝。无项目保存schema或运行时合同改变。


## 2026-09-16 原生命中回能准入

CN packet.energy可提供nativeRecovery(id,battleTimeSeconds,intervalMs,lockGetTimerSeconds)，限定mode=hit、与intervalAllowed互斥。id对应原生sourceParam/RecoverSPArgs.id，按actor接收者隔离；准入写时间先于回能锁检查。新增native-sp-admission trace。现有手工合同保留；没有项目保存schema改变。


## 2026-09-16 三测能量精度策略

CN selfEnergyChange注册/结果/状态proposal增加numericPrecision=exact，共享基线与累加器依此不做六位舍入；其他默认策略不变。calculateCnSp(hit)输出float32生成量，adapter在当前SP上加、夹限后Q16再产出实际delta，trace增加receiver-add-cap-q16。项目保存schema不变；最终状态可包含完整Q16小数。


## 2026-09-16 CN碰撞候选准入

CN合同增加可选nativeCollisions(instances,updates,candidates)，其中实例保存实际behavior来源，updates是已过滤的原生接触记录；经次数/间隔准入的包进入已有native-packets调度。结果cnCollisionAdmission为来源/准入日志，packet sourceIdentity增加collisionInstanceId/collisionUpdateId/collisionBehaviorSource。不是几何检测或保存schema变更。


## 2026-09-16 碰撞行为窗口合同

CN nativeCollisions实例新增必填occurrence/formIndex/startedAtFrame，update新增必填frameIndex；验证原生形态、行为来源及闭区间活动窗口，日志记录localFrame。旧无窗口的碰撞候选合同须补显式原生帧，不回退timeMs×60；保存schema不变。


## 2026-09-16 CN恒定箱体查询

nativeCollisions.update可提供geometry(pose.position/rotation/scale,targets sphere.center/radius/hitKeys)取代contacts，二者互斥。miss候选不触发次数/接触时钟；新增box-query/geometry-miss日志。仅恒定箱体/零附加角/单球目标子集；项目保存schema不变。


## 2026-09-16 冻结曲线请求

nativeCollisions实例可含freezeElements原生对象；通过的接触产生结果cnFreezeRequests，保留曲线/双方冻结及时间缩放标志，appliedToClock=false。新增区间内warpMode2 Q16曲线求值，不是完整冻结控制器，不改保存schema。


## 2026-09-16 CN帧预算合同

nativeCollisions实例可含actionClock(frameIndex,remainderSeconds)，update以nativeClock(deltaSeconds,entityScale)替代frameIndex。由原生Q16/float余量算法推帧；0步产出no-action-frame日志，大于1步暂拒绝，需中间姿态。新增action-frame-budget日志；无保存schema改变。


## 2026-09-16 命中冻结反馈模式

nativeCollisions增加freezeClock:{controlEffects:none}；updates允许freeze-tick/release实体事件，动作nativeClock要求globalScale及实体ignore flags，禁用手工entityScale。计数状态驱动实际action预算，freezeRequests含admissions并在此模式appliedToClock=true。明确原生phase输入，不改项目保存schema。


## 2026-09-16 小玉伤害源语义补齐

离线bundle的vectorSupplement更名fieldSupplement（现涵盖Vector3及bool/float/long）；每级damageBindings增加sourceFields/unresolvedSourceFields。schema v8保留v7输入并补类型已验证reader分支。源数据增强，不改项目保存schema，不增加可执行动作数。


## 2026-09-16 CN动作属性窗口

合同增加actionPropertyWindows(id/build/actorId/actionId/behavior/startMs/endMs/startPath/endPath/propertyState)，要求属性存在/只读状态在End前稳定；普通ChangeProperty编译共享apply/remove命令，force override未接。按真实结束顺序清理，保存schema不变。


## 2026-09-16 CN连续输入桥接合同

新增actionBridges及结果cnActionBridges。绑定原生behavior/occurrence/form/Start时间/initialReady与有序预输入事件；可声明successorActionId/skillId验证唯一真实请求。只复用现有输入实例算法，不自动生成完整后继技能，不改保存schema。


## 2026-09-16 角色单位和碰撞体来源

离线intake增加unitBinding(unit/collider/sources/pending)，按hero.unitId和unit.colliderId联接，保留原始colliderList；不是几何已解析/运行就绪，不改项目保存schema。


## 2026-09-16 原生子技能等级解析

离线skills新增levelResolution和effectiveDamageLevels，不生成伪造skill_level行。CN合同nativeSkillBindings提供current catalog及complete ownedByActor等级表，damage.useNativeSkillLevel自动绑定child ID对应有效等级参数，输出levelSourceSkillId/overrideRowIds；禁止与手填等级参数混用。保存schema不变。


## 2026-09-16 小玉子弹来源图

新增离线bullet-graph.json：种子行为→BulletConfig→条件/动作→元素来源与子元素闭包；每条保留runtimeReady=false。reader支持原生uint而非有符号替代，schema v9验证bulletId与资源身份。保存schema不变。


## 2026-09-16 子弹等级来源合并

离线controls增加projectileSources，damageLeaves/effectiveDamageLevels保留projectileOrigins（条件、delay、maxCount等）；source对象包纳入子弹注入元素。--bullet-graph显式启用且校验owner/build，runtimeReady仍false，保存schema未改。

## 2026-09-16 小玉动作来源程序
离线 hero intake 新增 actionProgramFile 指向 action-programs.json；按 controlId/formIndex 保存来源指令、注入双方复合引用、源字段和解析缺口。帧域为 authored-action-frame，runtimeReady=false。未修改用户项目保存 schema，也未将诊断全集加入前端首屏。

## 2026-09-16 CN 层数注入运行输入
当前 CN 合同新增 layerInjections：带复合来源的 LayerControl 事件、目标 Buff、原生公式、selfHeroGrade 与 randomSample。适配器产出共享 Buff 命令，模拟结果新增 cnLayerInjections 诊断日志。暂为内部编译输入，不改变用户项目保存结构；尚未自动展开完整动作。

## 2026-09-16 动作层数绑定
内部 CN 合同新增 actionLayerBindings（来源程序、对象、公式、执行回执、角色定弦和随机样本），自动降低到 layerInjections；模拟结果新增 cnUnhandledActionEffects 保留尚待处理的自身注入。未变更用户保存格式。

## 2026-09-16 目标注入三值编译
CN内部合同新增targetInjections（objects/formulas/events/contextsByActor），以nativeSkillBindings解等级，生成共享三值包。模拟结果新增cnUnhandledTargetEffects；未改用户项目保存结构。

## 2026-09-16 动作程序运行编译
内部合同actionProgramRuns接来源程序/已选指令/帧样本/实例上下文，自动汇入targetInjections和actionLayerBindings。模拟输出cnActionProgramRuns保存执行诊断与未处理行为；用户保存格式未改变。

## 2026-09-16 动作运行时钟
actionProgramRuns增加clock（initialFrame/remainderSeconds/ticks），与frames互斥；输出cnActionProgramRuns.clocks记录预算。缩放仍显式绑定，尚无自动冻结反馈；不改变用户保存结构。

## 2026-09-16 动作时钟冻结反馈
内部clock.freezeFeedback绑定源对象、实体flags和显式更新/释放顺序，生成cnActionProgramRuns.freezeRequests及含freezeTicks的clocks诊断。当前仅单run；用户保存结构未改。

## 2026-09-16 计数元素清理
内部合同counterDispels描述已准入SpecificElement/DispelExist/AllLayer事件；结果cnCounterDispels保留执行记录和未处理目标。不改变用户保存格式。

## 2026-09-16 技能索引状态
内部skillIndexEvents描述已准入/技能可用的SwitchSkillIndex添加；指定源全层清理可生成remove-source。结果cnSkillIndices保留源序日志；未变更用户保存结构。

## 2026-09-17 子弹注入运行输入
内部bulletRuns将已绑定条件/tick下的Action0汇入targetInjections；cnBulletRuns记录分支请求和未执行动作。尚不自动生成完整运动/碰撞轨迹；保存格式不变。

## 2026-09-17 发射与出生绑定
内部bulletBirths绑定spawns到当前bullet catalog及已提供出生记录；不允许覆盖源actor/action/skill，更新请求pending状态。不改变用户保存格式。

## 2026-09-18 三测无头输入 envelope
标准无头输入新增可选 cnCombatContract（内部运行合同，非Project保存字段）；编译身份增加cnCombat版本，trace增加可选cnCombat三值与cn*诊断投影。旧运行结构不变，详见work/cb3-cn-0306/HEADLESS_INPUT.md。

## 2026-09-18 当前CN来源目录编译
gameData支持kind=cn-headless-source、rulesetId、build、heroBundles；明确基线project通过compileCnProject编译。scenario增加rulesetId/build，三测输入阶段不读旧普攻规则。此入口并未改变Workbench保存格式，接口限制见work/cb3-cn-0306/HEADLESS_INPUT.md。

## 2026-09-22 原生等级基础攻击
CN无头actor支持staticScope=native-actor-base和零档cultivation，gameData提供nativeCultivationCatalog；编译actor保存cnStaticProperties来源，内部damage.attackSource=native-actor-base取确认ATK。非完整养成/属性面板，不改变Workbench保存格式。

## 2026-09-22 自动动作程序时钟
内部CN合同新增automaticActionPrograms={build,scenePolicy,stepMs,templates}，从compiled actions生成actionProgramRuns，二者不能混用。模板包含ownerKey/skillId/program/selectedOrdinals/recoveryIdsBySource及可选initialOwnClockByOrdinal/freezeFeedback/interruptAtEnd；不改变Workbench保存格式。

## 2026-09-22 场景动作等级绑定
内部nativeSkillBindings支持levelSource=scenario-actions，生成actionLevelsById；不得混手写等级map。当前限定事件技能与动作精确相同，父子技能继承保留原owned-skill-map路径。无Workbench保存格式变更。

## 2026-09-22 程序属性窗口自动绑定
内部automaticActionProperties.statesByActor使程序观测的Start/End生成既有actionPropertyWindows；禁止已生成窗口与手工窗口混用。程序未处理操作新增timeMs/sourceSequencePath/executionAllowed诊断，不改变Project保存格式。

## 2026-09-22 程序连击桥输入
内部automaticActionBridges={initialReady,inputs:[{actionId,ordinal,timeMs}]}绑定观测程序连续输入桥；不再手填事件帧阶段，不改变Project保存格式。结果仍cnActionBridges.requests/journal，尚不自动生成后续动作。

## 2026-09-22 CN连击后续动作派生
内部automaticActionBridges.successors声明sourceActionId/actionId/durationMs/skillLevel；编译器从实际桥请求取后续技能、form与起点，裁前驱后重新编译，原始project不变。scenario与trace新增cnBridgeDerivations用于因果追踪。Workbench保存格式未改变。

## 2026-09-22 角色拥有技能级别绑定
CN内部actor.nativeOwnedSkills={complete,levels}可经nativeSkillBindings.levelSource=actor-owned-skills进入原生父子级别解析；与合同ownedByActor不可混用。动作skillLevel仍对应实际控制源行。未改变Workbench保存格式。

## 2026-09-22 多层连击展开
automaticActionBridges.successors支持引用此前声明的后续动作，不要求数组按依赖排序；按前驱实际存在顺序解析并检测未知输入/循环依赖。字段不变，原project不改写。

## 2026-09-22 子弹逻辑启用时序
内部bulletBirths.births[]/bulletRuns[]可带activation={timeMs,sourceSequencePath}；早期tick输出awaiting-running-state，spawns补runningTimeMs。未提供activation保留原已就绪实例语义；无Workbench保存结构变更。

## 2026-09-22 子弹寿命时钟
内部birth/run.lifetimeClock.initialSeconds开启自动寿命，tick.lifetimeSteps/fixedDeltaSeconds声明有效固定更新数；禁止混lifeTimeSeconds。cnBulletRuns.lifetimeSamples记录前后值，Workbench保存结构不变。

## 2026-09-22 子弹逻辑时钟
内部birth/run.logicClock={initialSeconds,intervalSeconds}生成逐固定步逻辑准入与delta；需lifetimeClock与单步tick，不能混手填logicUpdateAllowed/deltaSeconds。cnBulletRuns新增logicSamples。Project保存格式未变更。

## 2026-09-22 子弹固定步输入编译
内部birth/run.fixedClock提供预算更新，生成逐固定步ticks；不能混手工ticks。fixedClockPlans是生成输入计划，真实执行看lifetimeSamples/logicSamples/movementSamples。Project保存格式不变。

## 2026-09-22 动态球接触参考输入
内部collision.geometry带当前碰撞关键帧；birth/run.contactGeometry指定参考策略、独立初始时间和静止目标。cnBulletRuns.geometrySamples记录采样，仍区别于PhysX/sweep，Project保存格式不变。

## 2026-09-22 预加载参考子弹输入生成
内部automaticBulletBirths={policy,stepMs,catalog,templates}生成出生/激活与固定预算输入；当前policy仅preloaded-stationary-reference，spawns.scenarioPolicy保留假设。与手工bulletBirths互斥。无Workbench保存格式变更。

## 2026-09-22 子弹召唤动作
导出branches.actions中type3新增summon源字段；cnBulletRuns.spawns记录嵌套发射请求及parentBulletInstanceId。当前仅单发零delay layout1/2非link配置，出生/pose pending保留。无Project保存变更。

## 2026-09-22 风印记已准入获取绑定
内部automaticWindMarks要求短于首个衰减、初始0及admissionById显式准入；从own receipt生成windGains，trace.cnWindMarkGains保留已接受/拒绝和层数。当前不是自动获取判定或完整衰减/消费系统。Project保存未变。

## 2026-09-22 印记衰减更新输入
automaticWindMarks新增policy=admitted-acquisition-with-decay-updates，updates提供id/timeMs/sourceSequencePath/deltaSeconds/admitted。与已准入获取源序合并，trace journal记录Q16计时和层数；获取限制与消费仍分开。无Project保存变更。

## 2026-09-22 风印记持有量与消费联动
已有markConsumptions的wind事件进入automaticWindMarks状态流，生成持有层数转移和消费journal；拒绝超持有量，消耗不刷新衰减计时。接口字段沿用，无Project保存格式变更。

## 2026-09-22 源消费请求
内部windConsumeRequests提供consumeElement及执行上下文，无count；wind状态生成resolvedConsumptions后复用mark事件编译。当前仅已核对101010210单风源，自动数量不代表触发自动化。Project保存格式不变。

## 2026-09-22 程序消费回执绑定
内部automaticWindConsumption.damageByActor提供超限上下文，将源101010210 own receipt转换为共享windConsumeRequests；时间/actor/action来自程序，不再手写。Q完整SP/动作尚未准入，Project保存未改变。

## 2026-09-22 来源基础动作成本
内部actionCosts.policy=source-base-sp-cost允许编译nativeSpCost，转换为当前三值负SP包，sourceKind区分计算策略。能量不足simulate失败而非返回跳过轴；普通spCost保持0以免旧路径重复扣除。Project保存未变。

## 2026-09-22 小玉源攻击被动
内部automaticActorProperties与actionLayerBindings的gradeByActor/formulas将207自身注入编译为属性Buff；trace.cnActorPropertyEffects保留公式结果/来源。当前仅207子集，Project保存格式未改变。

## 2026-09-22 父Buff技能索引子生命周期
内部automaticBuffSkillIndices从129回执派生SwitchSkillIndex应用/清理，trace.cnBuffSkillIndices含events/journal/unhandled；目前apply-partial，未处理其它子效果与自动动作形态路由。Project保存格式未变。

## 2026-09-22 父Buff属性子效果
cnBuffSkillIndices新增commands，现支持225超限强度动态百分比，关联父实例清理并进入既有属性时间轴。unhandled仍保留其它子效果。Project保存格式不变。

## 2026-09-22 结缘培养条件属性
父Buff子效果编译读取gradeByActor/formulas，对213条件求值后生成通用增伤；journal新增child-condition含求值证据。缺grade保留unhandled，配置grade却缺源公式拒绝。Project保存结构不变。

## 2026-09-22 源索引形态路由
automaticActionPrograms.formRouting=skill-index-state为已支持状态选择模板form；trace.cnActionProgramRuns.formSelections记录策略/来源。派生请求明确的targetSkillIndex优先。当前只支持按时序非重叠动作，无Project保存格式变更。

## 2026-09-22 Q一次性全层清理
Specific/DispelExist/AllLayer事件支持destroySelf1，journal记录disposedAfterSweep；仍分别处理counter/index/父Buff已支持子效果，未扩大为全部免疫实现。Project保存格式不变。

## 2026-09-22 结缘六弦标签属性
父Buff子属性支持224条件及propertyTags[307]，保留原native条件求值和标签匹配；不改变增伤池/Project结构。命中标签尚需显式上下文。

## 2026-09-22 元素来源标签
内部targetInjections.propertyTagSource=element-types及markPropertyTags源对象可自动绑定damage.propertyTags；sourceIdentity/计算trace标记解析来源。不可混手工标签，不按伤害mode补标签。Project保存格式未变。
## 2026-09-22 CN结缘计时合同
cnCombatContract可选bondTimers={policy:'explicit-native-updates',updatesByApplication:{[parentApplicationId]:[{timeMs,elapsedRawQ16,sourceSequencePath}]}}。父ID来自cnBuffSkillIndices.journal的apply-partial项；需automaticBuffSkillIndices及当前216/217源、gradeByActor和120001公式。elapsedRawQ16为相对该触发器初始化的实际原生Q16时长，非固定墙钟毫秒换算；每个实例timeMs严格递增，流可包含父关闭后的更新但不再触发。不接收调用方的canTrigger/active覆盖。低弦或未激活实例的流报错。cnBuffSkillIndices增加packets和timer-sp journal，仍保留未处理子效果；此为计算合同扩展，不变更项目保存schema。
## 2026-09-22 自动结缘参考时钟
cnCombatContract.bondTimers新增互斥模式{policy:'stationary-unscaled-reference',stepMs:20}，stepMs允许整数1..1000，禁止updatesByApplication混入。固定全局网格、首次应用后更新、同帧动作先于计时器、不缩放/冻结；每步Q16累加，适用于明确静止默认命中参考场景。cnBuffSkillIndices.journal新增timer-clock，packet源身份增加timingPolicy；不是项目保存schema改版，不宣称客户端实时帧复现。
## 2026-09-22 CN免疫新元素窗口
cnBuffSkillIndices输出增加immunityWindows：parentId/actorId/startMs/startSourceSequencePath/endMs/endSourceSequencePath/reason/targetAsset/targetLocalId/sourceAsset/sourceLocalId。仅由已验证当前208源生成，结束边界expiry无源序、dispel按显式源序。compileCnLayerInjections内部消费该窗口，拒绝新增115时journal.reason=immune-new-element，不创建counter apply命令，不移除已有层。无项目保存schema变更。
## 2026-09-22 父Buff持久印记事件
cnBuffSkillIndices新增commonMarkGains输出、内部persistentWindGains选项。automaticWindMarks开启时适配器启用，读取当前notDelElementDataList并校验750，ID为父应用ID:persistent-mark:索引，源序为父源序+[1,索引]。不合并重复引用；与own印记共用admissionById和共享状态。不是保存schema变更，亦不表示通用准入已经自动编译。
## 2026-09-22 CN阈值触发绑定
cnCombatContract.counterTriggers={listeners,events,objects,formulas,catalog}。listener含id/element/actorId/startMs/endMs/lastTriggerTimeSeconds/ownedSkillControls；event含id/listenerId/actorId/eventType/timeMs/battleTimeSeconds/sourceSequencePath。按时间源序调度共享层数查询，输出cnCounterTriggers={journal,requests,pendingExecutions}。pendingExecutions.executionPending=true仅为源程序解析，未执行且不产生额外伤害；同actor产生cast后若仍有触发事件报待执行错误，避免把缺少派生的时间轴当闭环。当前非项目保存schema变更。
## 2026-09-22 触发索引清理合同
counterTriggers.executeIndexDispel=true启用当前114注入执行，objects须含114及113、event须含属于该actor的actionId。成功后requests.executionStatus=applied-index-dispel，counterDispels记录single-cover-index，skillIndices包含源序清理。cast的pendingExecutions仍未执行，不代表动作展开完成。无保存schema变更。
## 2026-09-22 阈值派生动作展开合同
counterTriggers可选successors:[{eventId,actionId,durationMs,skillLevel}]，要求automaticActionPrograms与executeIndexDispel=true。编译后scenario.cnCounterDerivations记录actor/skill/form/time/sourceSequencePath；程序选择basis=counter-trigger。源请求重验证且程序执行后requests.executionStatus=expanded-action、actionId记录派生ID，不再列pending。原项目不变，不支持与桥successors混合展开；不允许截断后残留显式源事件。不是保存schema改版。
## 2026-09-22 自动满层监听生命周期
counterTriggers.listenerSource='action-own-receipts'从actionLayerBindings识别当前118的own回执，自动构造listeners，需ownedSkillControlsByActor、lastTriggerTimeSecondsByActor，不可混入listeners或event.listenerId。返回cnCounterTriggers.listeners包含源时窗/elementId/timingPolicy。events仍是明确的原生获取事件，窗口外有诊断不触发，重复/非法事件拒绝。此为运行合同扩展，无保存schema变更。
## 2026-09-22 监听器冷却初始化
counterTriggers.cooldownInitialization='native-reset'可与listenerSource='action-own-receipts'使用，将生成监听器LastTriggerTime初始化为原生OnReset的-1秒，不得同时指定lastTriggerTimeSecondsByActor。输出listeners保留cooldownInitialization；未选择时保留显式初值路径。此不等于自动还原所有获取事件或恢复中监听器状态，无保存schema变更。
## 2026-09-22 自动监听获取事件
counterTriggers.eventSource='listener-acquisition'配合listenerSource='action-own-receipts'自动生成118自身AfterGetElement事件，不可再填events。事件ID为监听应用ID:after-get，时钟来自源回执、源序为监听源序+[0]，acquiredElementId=101010118；cnCounterTriggers.events供追溯和successors定位。未覆盖其它元素获取/合并。项目保存schema不变。
## 2026-09-22 层数参考随机输入
actionLayerBindings.randomSource={policy:'seeded-reference',seed:12345}可替代randomSamples，seed为1..0xffffffff整数，禁止混用；按LayerControl绑定遍历顺序xorshift32并映射[0,10000)样本。layer journal增加randomSource诊断，显式样本标explicit-native-sample。此非客户端PRNG声明，不改变项目保存schema。
## 2026-09-22 瞬时触发来源
展开器内部cnInstantCounterSources与action.cnInstantCounterSource保留开场触发的零时长来源，仅CN派生编译使用，effective timeline/occupancy保持0占用。原项目正时长要求未改变；cnActionProgramRuns增加receipts用于验证来源frame0与后续截断。预编译counterPreviewEventId不是运行合同字段，最终运行仍全量源重验。无项目保存schema改版。
## 2026-09-22 满层派生动作选择器
counterTriggers.successors条目可用{sourceActionId,actionId,durationMs,skillLevel}替代eventId条目，sourceActionId/eventId必须二选一。请求trace/派生记录补sourceActionId；生成时仍记录实际eventId，最终来源重验未省略。持续时间和等级仍明确，不改项目保存schema。
## 2026-09-22 来源注入选择
automaticActionPrograms.templates可选selectionPolicy:'source-injections'，从program.instructions取inject-own/inject-window全部ordinal，与selectedOrdinals互斥；原手工模式仍可用。未选择其它native-behavior，不等于动作全部就绪。初始own时钟、recovery身份与目标/自身源绑定仍需明确。无项目保存schema变更。
## 2026-09-22 E光消费合同
cnCombatContract.automaticLightConsumption={contextsByActor:{actorId:{damage:overlimitContext,realDamage:realContext}}}自动绑定209回执，从markTransitions的源序光库存派生消费与库存变更；不可混手工light markConsumptions。输出cnLightConsumptions。光耗尽裁剪周期窗口，剩余正数需匹配周期分段；同帧周期/消费尚需原生phase split。periodic允许首tick晚于end产生合法空窗口。无项目保存schema改版。
## 2026-09-22 动态光持有窗口
markPeriodicWindows可使用countsFromState:true、ticks:[{timeMs,sourceSequencePath}]、endTimeMs，仍需初始transitionId/timeMs/count及伤害上下文。compileCnMarkEvents新增lightStateTransitions输入，生产自动包含E消费生成的变化，每tick取严格在其源位置之前的实时库存。0层不生成包；重复或与变化重合的tick位置拒绝。显式ticks不是自动计时相位声明，无保存schema改版。
## 2026-09-22 自动光获取合同
cnCombatContract.automaticLightMarks={policy:'admitted-acquisition-before-first-decay',initialLightCount:0,admissionById}启用Q221→950生成，需actionLayerBindings当前221/950源、gradeByActor及120001。获取ID为receiptId:light:ownIndex，条件诊断在cnLightConsumptions.conditions，journal记录gain与consume。禁止混手工光markTransitions，当前scenario<40000ms。markPeriodicWindows仍显式，未改项目保存schema。
## 2026-09-22 光持有AfterDamage修订
countsFromState窗口可提供additionalHitClock={source:当前950对象,initialIntervalSeconds,initialReady,steps}替代ticks。step为update(timeMs/sourceSequencePath/deltaSeconds)或after-damage(timeMs/sourceSequencePath/damageEventId/targetId)。初始状态明确，ready刷新不造成伤害；只有AfterDamage准入产出tick。固定光间隔窗口必须timingPolicy=fixed-interval-reference，domain.periodic现在描述after-damage/readinessRefreshMs/autonomousDamage=false。cnLightConsumptions.additionalHitSchedules为诊断输出，非保存schema改版。
## 2026-09-22 自动光结算回调
cnCombatContract.lightAfterDamage={policy:'positive-normal-hp-damage-reference',windowId,source:950对象,initialIntervalSeconds,initialReady,updates}。窗口须countsFromState:true/ticks:[]，native-packets且shieldPolicy:none；根据源ignoreDamageEvent=false的普通hit实际正扣血后触发，预排951候选回填准入倍率。trace cnLightConsumptions.settledHitSchedule，未准入候选delta0并标no-light-additional-hit。不支持窗口内新增/重建印记，须分窗；并非全客户端事件分支声明。无保存schema变更。
## 2026-09-22 同实例光合并
lightAfterDamage窗口允许库存正→更大正数，保留既有ready/interval/命中去重状态；原先笼统gain分窗限制改为仅0→正数recreated instance分窗。基于当前Combine只清0x258的源证据，不是放宽未知初始状态。无新保存字段。
## 2026-09-22 光回调实例数组
lightAfterDamage可为既有单对象或对象数组，各windowId独立steps/updateCursor/计时资格及去重状态。cnLightConsumptions.settledHitSchedulesByWindow输出所有实例；单实例继续保留settledHitSchedule。窗口同actor不得重叠或共边界，初始状态仍必填，不改变保存schema。
## 2026-09-22 光实例源边界
markPeriodicWindows可选endSourceSequencePath；lightAfterDamage在源位置严格位于start之后/end之前时归属实例。明确旧end<=新start时支持同毫秒窗口接替，无边界保留旧重叠拒绝。updates、库存变化、候选回调及显式tick按边界校验。不是保存schema变更。
## 2026-09-22 自动光实例合同
automaticLightAfterDamage={policy:'positive-normal-hp-damage-reference',actorId,source:950对象,damage:超限上下文,initialIntervalSeconds,initialReady,updates}从光transitions自动产生markPeriodicWindows及lightAfterDamage实例；禁止同时手填这两项。输出cnLightConsumptions.instances，ID基于开始transition，结束带源序。初始状态/更新增量仍明确，无保存schema变更。
## 2026-09-22 自动光更新时钟
automaticLightAfterDamage.clock={policy:'stationary-unscaled-reference',stepMs:20}与updates互斥；stepMs整数1..1000。每实例首网格更新使用从获得时刻起的部分delta，之后固定步长，float32累计由既有Stack回调调度完成。instances.clock记录源序假设、初始ready/interval；不是客户端精确帧同步声明，不改变保存schema。
## 2026-09-22 光衰减输入
automaticLightMarks.policy='admitted-acquisition-with-decay-updates'配decaySource:当前950和updates[{id,timeMs,sourceSequencePath,deltaSeconds,admitted}]支持长于40秒。初始空、无手工光snapshots；Q16累计、>=40减一清零，获取合并重置、部分消费保留。cnLightConsumptions.journal增加decay-update及elapsedSeconds，transitions包含decay:id。无保存schema变更。
## 2026-09-22 光衰减参考clock
automaticLightMarks在admitted-acquisition-with-decay-updates模式允许clock:{policy:'stationary-unscaled-reference',stepMs:20}替代updates，依然要求当前950 decaySource。按获取时点裁剪首delta，逐步float32→Q16，输出clock诊断。禁止其它policy或与updates混用。未修改项目保存schema。
## 2026-09-22 Q来源闭包集成fixture
fixtures/client-intake/cn-xiaoyu-q-injection-objects-2160028.json保存当前Q注入引用递归闭包41对象，供跨Q/E统一源绑定；新增完整时间窗口生产测试，无新运行合同/保存schema。Q后半段自身209消费需与E共享光库存，不可重复计入四弦起手光。
## 2026-09-22 组级冻结反馈
cnCombatContract.automaticActionPrograms.freezeFeedback提供整组模板共享配置，内容同原模板freezeFeedback；不得与任一模板级配置混用。编译器统一向tick填全局/局部增量并交由既有冻结反馈执行器消费，原模板路径兼容。无项目保存schema改版。
## 2026-09-22 角色grade条件投影
CN明确面板入口允许actor.cultivation={grade:0..6}；cnCombatContract.actorGradeSource='scenario-actors'将其投影到已接actionLayer与damage formulaContext，显式重复绑定冲突拒绝、原输入不改。静态完整属性编译scope约束不变，无新保存schema版本；已有cultivation字段的CN支持范围扩展。
## 2026-09-22 定弦默认行为更新
声明任意actor.cultivation.grade后默认启用scenario-actors绑定，队伍每actor需明确grade；actorGradeSource仍可显式写同策略但不再必填。目标注入/原生公式packet缺formulaContext时从owner补self/source及grade，不改原对象，冲突报错。无新保存字段或schema版本。
## 2026-09-22 基础战斗属性来源
packet.damage.masterySource:'native-actor-base'（仅overlimit）和packet.weakness.breakValueSource:'native-actor-base'分别绑定已编译基础组件229/230。要求actor.staticScope、有效catalog和明确已解属性，不可再手填对应值。targetInjections.contextsByActor可传相同字段进入统一packet解析。无新保存schema版本。
## 2026-09-22 暴击属性来源
damage.criticalStatsSource:'native-actor-base'绑定已确认7/8原始属性除10000，要求mode:normal与criticalRandom[0,1]，禁止手填critical/criticalChance/criticalDamage。当前基础培养范围不变，无保存schema版本变化。
## 2026-09-22 CN catalog培养选项
存在同版本nativeCultivationCatalog时，catalog.characters[].cultivation增加levels/rankLevelLimits[{rank,maximumLevel,sourceRowId}]/sourceTables及source-extracted/runtimeReady:false。未新增保存schema，不自动放开非零rank战斗面板；实际template_hero映射决定基础曲线行。
## 2026-09-22 热更索引路径
安装布局索引会读取Data/.res/<package>/ManifestFiles并默认选最新数字版本，records.packageDir/file记录匹配的实际payload位置，可指向BundleFiles或内置目录。physicalNameSource可为size-crc32-installed-roots。普通未知目录多清单保留歧义诊断，显式选择优先；不新增战斗门禁，不改变项目保存schema。
## 2026-09-22 CN源快照描述
gameData.sourceSnapshot={id,rulesetId,dataBuild,mechanicsBuild,packageBuilds,characterIds,evidence,scope}可将实际资源版本与已验证实现profile分开。mechanicsBuild必须等于既有gameData.build，raw_base/raw_streaming包版本与dataBuild一致；角色声明sourceSnapshotId须匹配。scenario.sourceSnapshot、角色/动作source.dataBuild/sourceSnapshotId、catalog和dataIdentity/cnCombat.identity新增来源字段。合同可显式sourceSnapshotId做一致性检查，不读取FS、不构造新哈希门禁；未声明不改变旧路径。
## 2026-09-22 快照一致性补充
带sourceSnapshotId的bundle缺gameData.sourceSnapshot现在明确报错；快照id为非空字符串、characterIds为唯一正整数、evidence为非空字符串引用。仍不做文件认证或哈希门禁，仅校验输入一致性；旧无来源标签路径不变。
## 2026-09-23 CN CLI输入输出
新增client:simulate --input <json> --out <json>，输入顶层gameData/project/cnCombatContract，输出canonical run JSON；不接受输入输出同路径。使用esbuild加载当前生产代码，未创建第二计算器。无项目保存schema变更。
## 2026-09-23 CLI结果投影
client:simulate输出改为schemaVersion1/kind:cn-headless-result-report，包含identity/actions/totals/appliedTotals/deltas/snapshots/effects/unhandled/pendingCounterCasts/inputPath/hash。totals是运行delta合计，appliedTotals反映实际裁剪后状态变化；输入合同文件另存不重复嵌入。仅CLI输出格式变化，不改核心或项目保存schema。
## 2026-09-23 CLI诊断投影扩展
cn-headless-result-report新增instructionCoverage（按动作/形态列选择数、总数、未选元信息），effects补layers/counterTriggers/counterDispels/equipment，unhandled补counterDispels/bullets。诊断按子系统保留，可能描述同一部分支持节点的不同缺口，不合并成伪完成度；不改变项目schema或计算逻辑。
## 2026-09-23 源Buff生命周期合同
automaticBuffLifecycles:true启用已验证510005/510008/510009/510010的Cover状态命令；cnSourceBuffLifecycles记录命令，原unhandled保留lifecycleApplied及未完成原因。CLI effects.sourceBuffs新增展示，不改变项目schema，不表示表现/observer events已经执行。
## 2026-09-23 源Buff事件合同
counterTriggers.eventSource新增supported-own-acquisitions，要求action-own-receipts与automaticBuffLifecycles，合并监听器自身及510xxx已执行Buff的AfterGet事件。cnSourceBuffAcquisitions/CLI effects.sourceBuffAcquisitions保留id/actor/action/time/source序/elementId；其它observer未恢复，无保存schema变更。
## 2026-09-23 跳过输入诊断
cnSkippedSourceInputs及CLI skippedSourceInputs包含runs/ownReceipts/targetEvents数组，记录id/actionId/sourceIndex/reason。对应明确跳过动作的输入不进入执行器；不改变保存schema或其它手工birth输入语义。
## 2026-09-23 工作台文件接收CN报告
workbenchProjectFileReceiver新增cn-report结果类型与onCnReport回调。parseCnHeadlessReport验证紧凑报告最小结构，当前仅单角色；Workbench按独立报告引用打开查看对话框，不写project/localStorage。不改报告/项目schema；多角色原生编辑和重算仍待接入。
## 2026-09-23 报告effects格式与观察
CN报告导入检查effects为事件数组字典及有效非负timeMs；查看器根据snapshot.timeMs关联已导出effects，显示真实before/after差值（展示计算，不是战斗重算）。报告替换重置游标，无schema版本变更。
## 2026-09-23 工作台CN输入接收与worker
workbenchProjectFileReceiver新增cn-input/onCnInput，识别gameData/project/cnCombatContract单角色envelope；后续结构/来源/机制由canonical核心验证。worker返回共享cn-headless-result-report，错误不伪装结果。CLI投影模块改为src共享模块的re-export；无需项目schema升级，既有项目存储未改。
## 2026-09-23 文件接收并发控制
processWorkbenchProjectFile新增可选isCurrent回调，异步读取后失效则不派发、不覆盖状态；Workbench维护导入序号，与worker计算序号分别控制。未改输入/项目schema。

## 2026-09-23 显式协议属性合同
CN actor.staticScope新增protocol-attributes，actor.protocolAttributes={kind:cn-fight-attribute-modules,source,modules:[{moduleType,subModules:[{id,attributes:[{attrId,attrVal}],skills:[{skillId,skillLv}]}]}]}。定义及技能行来自匹配的nativeCultivationCatalog；编译结果actor.cnProtocolAttributes包含分桶/journal，只有ATK含已核实effectiveValue。damage.attackSource同值选择该ATK。紧凑报告新增protocolAttributes数组，保留actorId及装配结果。新增字段属于CN输入与投影，不将legacy项目编辑器宣告为支持该配置。

## 2026-09-23 协议属性消费扩展
cnProtocolAttributes.attributes中的1/229/230提供effectiveValue，使用分别转换后的Q16桶做定点乘加、下限0。damage.masterySource与weakness.breakValueSource新增protocol-attributes，要求匹配actor.staticScope且不能混手工值；暴击来源保持原有范围。报告结构不变。

## 2026-09-23 协议暴击字段
cnProtocolAttributes.attributes的7.effectiveValue为原始暴击点数，8.effectiveValue为原生Q16比例倍率。damage.criticalStatsSource支持protocol-attributes，要求normal、criticalRandom在0..1且不混手工critical/criticalChance/criticalDamage。输出仍沿用现有紧凑报告字段，无项目保存schema变更。

## 2026-09-23 子弹后代合同
automaticBulletBirths.descendants={maxDepth,maxInstances}启用后代闭包，复用catalog/templates及preloaded-stationary-reference。子弹spawns已绑定项更新birthTimePending/poseBindingPending/instanceId等，子事件追加至同一cnBulletRuns。非15碰撞条件使用contactGeometry.target.entityTypeMask明确目标类别。超限或缺模板拒绝整次计算，不返回截断成功。无legacy项目schema变更。

## 2026-09-23 默认接触模板与发射报告
automaticBulletBirths.templates[].contactPolicy=source-condition-reference使用显式conditions生成固定更新，不生成pose/motion/contactGeometry，不将姿态标为已绑定。适用于已声明接触条件的参考场景。cn-headless-result-report新增bulletSpawns，保留根/后代请求、父instance、actor/action/skill、时刻、源序、出生和姿态待绑定标志；不复制shooter完整配置。

## 2026-09-23 A4来源覆盖扩展
既有buffLifecycles支持源510003，继续验证孤立Cover结构并保留表现/observer未完成项。build-a4-input.mjs增加formIndex参数并生成普通/增强两个形态、两个父普攻等级的CN envelope；仍使用既有合同，无schema变更。增强形态保留未选独立技能及显式形态选择范围。

## 2026-09-23 独立技能请求投影
V2 journal新增kind=independent-skill-request，保存id/actorId/actionId/skillId/formIndex/independentSkillGroup/startFrame/timeMs/sourceKey/sourceSequencePath/instancePending/sourceScope。紧凑报告新增independentSkillRequests，存在pending时scope提示独立尾段未验收；原unhandled保留实体初始化缺口。不是已执行的独立技能伤害。

## 2026-09-23 独立请求成员
independentSkillRequests新增independentInstructionOrdinals，按同来源program中independentUse=true且independentSkillGroup匹配筛选，不受主动作selectedOrdinals掩盖。仅描述应归属独立实例的成员，instancePending继续为true。

## 2026-09-23 独立实例参考合同
independentPrograms={policy:preloaded-static-panel-reference,stepMs}启用单动作固定面板子run。内部clock.initialFramePolicy=independent-source-frame可从非零帧启动，不能跳过所选指令起点；普通动作仍默认0。独立请求完成参考执行后增加instanceId/executionPolicy/creationPanel/scope且instancePending=false；target packet.sourceIdentity保留independentInstanceId，伤害归actor。未改legacy保存schema。

## 2026-09-23 独立实例lifecycle投影
independentSkillRequests.lifecycle记录观察时刻、实际finalFrame、最后选中endFrame、完成布尔/时间及entityDestructionPending。该完成只针对已选source程序，提前截断时完成时间为null；未输出伪造entityDestroyed。scope同步提示实体销毁缺口。

## 2026-09-23 独立停止帧合同
独立参考要求catalog.controls[].players[formIndex].frameCountDict中的key0来源帧数。内部clock.stopAfterFrame仅允许independent-source-frame模式，停止后不再推进。lifecycle新增配置/实际总帧数、停止帧与是否达到/首次达到时间；entityDestructionPending继续单独保留。

## 2026-09-27 可视化优先规划：无数据结构实现变更
本次仅制定产品路线、能力差距和编辑/合法性/计算状态边界；没有修改 `src/`、`scripts/`、`schemas/`、任何项目文件/草稿/导入导出格式、CN envelope、runtime trace、报告 projection 或迁移代码，**没有新增或升级 schemaVersion**。现行 Workbench 草稿实际为 `src/domain/workbenchDraftStorage.js` 中 v17；三测 `cn-headless-source` 仍须外部提供完整 envelope，现阶段不能把它当作可由当前页面自动构造的新保存格式。后续若引入原生页面选择或三态状态的持久字段，应另行设计版本、兼容迁移、各载体回放和测试；纯 UI 派生提示不得误写为项目 schema 变更。

## 2026-09-27 P0-A 草稿 v18 规划模式接线（实施中，待独立验收）
草稿 key 升至 `promilia-axis-tool:workbench-draft:v18`；读取顺序先 v18 再 v17..v1，未来 >18 拒绝。每个 `scenarioWorkspace.scenarios[].draft` 与活动草稿新增 `cnPlanning={mode:'legacy-preview'|'cn-current-source-planning',source?}`，source 是结构化 sourceSnapshotId/rulesetId/dataBuild/mechanicsBuild/packageBuilds{raw_base_package,raw_streaming_package,raw_nostreaming_package,default_package}/fixturePath。旧 v17 缺字段归一化成 legacy-preview，不做二次 SP 单位迁移（SP 迁移仅 <17）。规划动作仍复用 actionDrafts 既有 skillId/actorCharacterId/startMs/timingSourceIdentity/timingStatus/needsTimingData/sourceEvidenceStatus，规划长度仅编辑宽度而非占轴事实。编辑可用、合法性未验证、数值未计算是 UI 派生状态，未作为持久枚举。
五载体：localStorage、项目 JSON、分享 URL(base64url JSON)、PNG 的 PromiliaAxisToolData(分享码)、预设的完整项目快照均以统一 draft snapshot 为源；新 v18 预设 sourceProjectSchemaVersion 须为18，旧 v17 项目仍可导入/迁移但旧预设“可直接加载”兼容标识需单独复核；新 v18 在旧 v17 reader 中超过上限并拒绝。来源损坏时项目 JSON 解析拒绝而非降为二测，已持久 v18 来源不匹配时 UI 分项诊断不回落。此段属于实现记录而非五载体验收结论；执行证据见 work/visual-p0a/。

## 2026-10-04 多轨规划、版本目录与参考计算

- 保持草稿/项目schema v18，无新增顶层必填字段。当前CN目录使用2302423轻量投影，历史2243147目录独立保留，resolveCnPlanningSource按sourceSnapshotId及各包/机制标识解析，不静默迁移旧稿；未知或混合来源仍拒绝。
- 规划分支沿用teamSlots/selection/actionDrafts，但使用专门正规化保留空角色槽、当前来源技能ID/owner/时点/来源身份，避免legacy seed补默认角色或换技能。现有history/方案工作区、草稿、JSON、URL、PNG及预设均消费同一快照；未新增并行存储。动作跨owner移动不改写语义。
- 既有可扩展projectTransport内新增可选cnPlanningReferenceBaseline：attack/targetDefense/maxHp/skillLevel，缺字段回填明确参考默认值，null/非法值保持计算缺口；与整个项目、历史和五载体一起恢复。参考培养参数只用于已支持小玉E场景，不等于培养装配系统完成。
- cnPlanningCalculation将该支持子集投影为CN envelope：保留action ID/整数毫秒开始时点，使用模板参考执行窗口，与编辑占位分别记录。报告可选planningAdapter含actionId/sourceIdentity/editingDurationMs/referenceExecutionWindowMs/scope，来自sourceProject.metadata，不改变战斗合同或整角accepted标记；legacy/CN导入报告无该字段仍兼容。
- PNG新增规划渲染分支，沿用既有PromiliaAxisToolData元数据，不创建新图像文件格式。未知数值不画伪零曲线，完整横轴通过扩展真实布局宽度导出。新JSON模板按需外置资源，未扩大首屏目录或重建旧资格签名。
- 2026-10-04：独立技能生命周期补充（不改变草稿v18或报告schemaVersion1）。`independentSkillRequests[].lifecycle`新增`lifecycleSource`、`playerStopApplied`、`playerStoppedAtMs`、`playerStateAfterStop`、`stopRequest`、`entityRemovalEligible`、`entityRemoval`；来源合同为`cnIndependentLifecycleSource.json`，由同一编译器消费。`finalFrame`保留参考时钟终点269，`playerStateAfterStop.frameIndex`为原生Stop后复位0，两者语义不同。世界更新/移除未建模时`requestObserved=false`、`entityDestructionPending=true`不提升；未知时点为null而非0。报告导入器对可选实例数组和生命周期时间范围校验。历史证据读入的verifiedElementFormula/verifiedLocalization/verifiedSources是实际归档位置投影，不更新原始reviewed记录或验收签名。

## 2026-10-16 页面多E输入映射
当前规划目录calculationSupport补cooldownMs=16000（源skill_level）及referenceExecutionWindowMs=4800（明确参考策略），适配器与实际模板字段逐次核对。planningAdapter.actions保留各动作ID/来源/编辑宽度/参考窗口，cooldownMs记录来源冷却；输入动作按时间排序但不改原草稿，状态不重置。仍使用既有v18保存字段，无新保存schema。

## 2026-10-16 Q/E页面合同映射
参考面板新增initialEnergy（历史保存缺省0），仍沿用v18的projectTransport.cnPlanningReferenceBaseline。calculationSupport.skillProfiles按技能给出来源cooldown/spCost与明确参考窗口，适配器逐行核对模板。含Q时按需加载cnPlanningSupportedQE.json，Q印记准入键依编辑actionId重建，actor上下文分别重映射；planningAdapter.actions增加skillId/cooldownMs。不伪造真实占轴，不改既有项目schema。

## 2026-10-16 页面普通连段映射
calculationSupport.normalChain记录已接输入数与明确参考窗口。页面重复10101001语义输入通过automaticActionBridges.inputs/successors生成后续内部技能，project仅保留根动作，原编辑ID供派生动作沿用。actor.nativeOwnedSkills保存父普攻等级，内部子技能行不伪造高等级。新增cnPlanningSupportedNormal.json按现有外置JSON策略按需加载，保存schema仍v18。

## 2026-10-16 普攻子弹来源扩展
normalChain.maxInputs增至4，模板包含A1..A4当前技能行及真实程序/子弹/元素。automaticBulletBirths使用既有显式静态参考，A3恢复ID7003，A4派生沿原生source顺序。未改v18保存schema；页面第五段不进入计算，仍显示缺口。

## 2026-10-16 MyVector3来源字段
NativeFields对MyVector3输出x/y/z各轴{_serializedValue:string,fractionalBits:16}，使用独立reader身份检查，避免24字节类型错读或大整数精度丢失。schema新增hidden-return-myvector3-ret-bounded来源补充及retBoundedFixedVectorSupplements；既有JSON项目schema不变，旧fixture不静默重写。

## 2026-10-16 独立自身注入归属
独立子run receipts增加injectionTargetActorId、injectionOwnerRouting=native-owner-or-self、ownElementCount，保持actorId为拥有者，independentInstanceId为执行实体。层绑定校验目标与owner一致。effects.independentOwnInjections只输出有实际ownElements的回执，保留源序和帧，不将阶段回执视为最终印记准入。无项目保存schema变更。

## 2026-10-16 风库存作用域
compileCnWindMarkGains结果与journal新增storageScope=team；binding可选storageScope只允许team，gain需关联实际actor/action。紧凑报告事件保留storageScope，既有计数/准入布尔语义不变。独立回执injectionTargetActorId仅为第一跳owner，与最终共享库存不是同一层。

## 2026-10-16 终段独立策略
independentPrograms.policy新增preloaded-terminal-tail-reference，保持原preloaded-static-panel-reference单动作语义。新模式校验单拥有者、不重叠主动作、最后动作单实例和创建前冻结释放；request.scope标记sequential-actions-terminal-independent-reference。不改项目保存schema，不自动赋予风印记准入。
# 2026-10-16 特殊重击风消费请求

规划计算新增normalHeavyChain（五次语义普攻后一次语义重击），复用共享世界与创建属性快照，新增按需cnPlanningSupportedNormalHeavy.json。编辑草稿保持10101001/10101010，内部派生不回写保存数据；20ms参考网格和40秒范围显式校验。保存schema不变。

共享策略增加attributeSnapshotPolicy=creation-actor-battle-properties；独立请求记录attributeSnapshot/creationPanelMeaning，trace与报告增加cnIndependentAttributeSnapshots及effects.independentAttributeSnapshots。独立伤害/削韧读取创建时修饰，回能保留接收者当前路径，敌方属性仍按命中时刻。保存schema不变。

independentPrograms新增preloaded-shared-world-reference策略（stepMs/maxInstances/entityOrder必需），内部共用独立来源/停止准备。完整trace增加worldClock，紧凑报告增加independentWorldClock摘要及参考边界说明。后继窗口观察只执行已确定前缀，最终重叠校验不变；项目保存schema未改。

内部API新增createCnSharedFreezeWorld与会话advance的worldPhase参数，世界阶段具有实例/时刻一致性校验与单次冻结推进记录。现有批量输出与保存schema不变，尚未启用公开并行策略。

内部执行API新增createCnFeedbackProgramSession的advance/drain/snapshot/finish；原批量输出合同保持一致。会话记录实际推进时点，拒绝重复时钟位置；这不是并行调度或项目保存schema变更。

normalChain.maxInputs提升至5，普通模板包含A5独立来源。五输入时绑定实际A5编辑ID的一次风准入、终段独立策略和6500ms尾段观察；少于五输入移除这些绑定。草稿仍保存语义普攻，不写入内部段ID，保存schema不变。

动作生命周期修正V2/EventBridge的PostFrameUpdate结束顺序：非零长度窗口末帧先End，不再Update；零长度保留原生显式一次更新。结束回执增加beforePostUpdate；打断窗口投影增加observedUpdateFrames。A5假第二回执及其手工拒绝配置失效，项目保存schema不变。

页面heavyChain扩展至Q前置，新增按需cnPlanningSupportedQHeavy.json；bindHeavyInterrupt共用E/Q编辑ID与状态映射。打断请求新增inputObservationCount/inputDispatch，允许同来源同形态同刻多更新但只派发一次。规划保存schema不变。

页面计算新增heavyChain识别和cnPlanningSupportedEHeavy按需来源模板，将既有10101010编辑输入派生为42，保持草稿语义ID不变。弹体模板新增stationary-assumed-contact-reference及entityTypeMask，只假设接触，强制保留repeatTime/repeatCount准入。规划保存schema不变；旧固定条件造成的重击过量命中结果无效。

automaticActionBridges增加cooldownSources（build/dataBuild/skillRows/logicRows/levelRows）。打断请求新增cooldownResolution，来源验证为no-op才关闭cooldownResetPending；不修改现有E冷却窗口。其余动态CD仍待绑定，无项目保存schema变更。

automaticActionBridges.inputs支持skillEventType=3/inputType=2的固定CastSkill重击打断请求，分开于ContinuousAttack=0。请求携带requestKind/stopNormalAttack/lockSkillCast/cooldownResetPending，并复用后继展开。报告增加interruptRequests及unhandled.interruptCooldownResets；实际后继存在时窗口标注successorActionId。保存schema不变。

cnActionProgramRuns与紧凑报告新增interruptWindows，保留实际Start/Update/End时间及来源许可。successorExecutionPending固定true，表示仅窗口投影而非已执行派生；原未处理诊断不删除。工作台复盘可查看，项目保存schema不变。

修复simulateScenario投影遗漏：cnBulletRuns现在保留此前已生成的ownEvents/colliderChanges，使生产完整运行报告可追踪这些事件。没有新项目保存字段。

弹体来源branches动作9增加colliderModification；运行结果增加colliderChanges（timeMs/sourceSequencePath/enabled/geometryReplaced/actionIndex）。当前绑定关闭碰撞且不替换几何的来源分支，其余修改拒绝。项目保存schema不变。

refundObserver新增clock={policy:stationary-unscaled-reference,stepMs,phaseOrder:after-source-events}与controllingActorPolicy=single-actor-reference。前者自动生成世界阶段参考事件，后者仅允许单角色且不得混手写映射。结果/紧凑报告保留refundClock及场景假设说明，项目保存schema不变。

计算合同增加automaticBulletOwnInjections（admissionById、可选catalog），自身绑定增加bulletOwnEvents/bulletCatalog/bulletOwnAdmissionById，输出refundListenerApplications进入同一风观察器生命周期。来源branch/action和元素顺序必须匹配；成功绑定事件状态为bound-to-own-effect-handlers，不代表其所有表现子效果均已完成。项目保存schema不变。

弹体结果新增ownEvents数组，独立于对敌events；包含ownElements、bulletInstanceId、bulletId、branchIndex/actionIndex及原生来源顺序。暂保留own-element-binding-pending及对应unhandled，避免误作完成结算。仅运行时输出，无项目保存schema变更。

refundObserver.lifecycleEvents增加listener-update与listener-late-update：前者携带actorId/admitted/deltaSeconds/timeScale，按float32累计并标记pendingRemoval；后者执行注销。运行时journal增加listener-updated/listener-expired，不改变项目保存schema。实际世界更新流仍由上层提供。

refundObserverJournal新增listener-covered记录，含replacementId/discardedEffectCount。同一角色的219再次应用按Cover替换并重置effectCount；非CopyTo继承。仅运行时追踪字段，无项目保存schema变更。

refundObserver增加injectionPolicy=native-synchronous-execute及admissionByTriggerId，可生成同一时刻的子来源路径注入回执，与手写injectionReceipts互斥。不自动推断准入，也不修改工作台保存schema。

refundObserver新增stackSource及injectionReceipts（id/triggerId/timeMs/sourceSequencePath/admitted）。触发状态可从pending-element-injection变为injected或injection-rejected，记录injectionReceiptId/injectionTimeMs；成功入账进入统一风transitions/journal。报告unhandled只保留待注入项，项目保存schema不变。

automaticWindMarks.refundObserver新增运行时观察输入：lifecycleEvents（listener-apply/listener-remove）和controllingActorByConsumptionId；风状态输出refundTriggers及refundObserverJournal。触发只表示待元素注入，报告同时列入effects.windRefundTriggers和unhandled.windRefundInjections，不转换为已获层。这不是项目保存schema变更。

导出链新增retBoundedIdentitySupplements及hidden-return-uobject-id-ret-bounded来源模式，自动识别UObjectId结构返回字段。只改变字段解析覆盖与来源审计，不改变项目保存schema或既有运行时准入结论。

运行时 windConsumeRequests 对来源101010218/101010220增加 grade、formulas，结果附 gradeCondition 原生公式求值记录。101010210保持原单枚语义；共享库存仍统一扣减。此变更为计算合同，不改工作台保存schema。当前不包含219累计监听或自动返还，不代表完整六弦支持。

## 2026-10-16 增强普攻规划适配
新增按需计算模板cnPlanningSupportedQNormal.json与适配标志enhancedNormalChain。工作台继续保存Q及语义普攻输入，不保存内部增强段作为用户动作；计算时按结缘、来源续接窗口与创建属性快照生成A1→A4→A5。未改变项目保存schema。共享独立策略仅在creation-actor-battle-properties启用时允许automaticBuffSkillIndices；装备与staticScope限制保留。

增强三段接重击新增enhancedNormalHeavyChain适配标志及按需模板cnPlanningSupportedQNormalHeavy.json；它属于enhancedNormalChain的带重击分支。保存仍使用语义10101010，内部42形态1由来源窗口派生，弹体准入ID随编辑动作ID重绑定。不改变项目保存schema。

## 2026-10-16 轨道组条件来源解码
NativeFields支持经12字节布局验证的ConfigArray<Vector3Int>，输出{x,y,z}有符号整数；角色fieldSupplement可补conditions并清除对应未解析issue。新增导出保留TrackGroupSelect条件三元组，尚不代表轨道选择进入执行。现用页面模板和保存schema未变。

运行器现接受trackGroupSelection.formulas/resolveProperty，输出track-group-selection日志及原生公式求值trace；生命周期snapshot新增forbiddenGroupMask。该接口尚待动作编译器自动绑定实时元素查询，不能保存函数到项目JSON；项目保存schema未变。

编译模板新增trackGroupSelection='prior-bond-lifecycle'显式策略，仅绑定增强42的101010129总层数查询。Buff编译输出elementWindows供选择时点查询，含actorId、elementId、layerCount、startMs/endMs及来源顺序；同刻变更暂拒绝。运行器解析函数由编译生成，不序列化到项目。主页面模板尚未启用该续接。

cnPlanningSupportedQNormalHeavy模板现已启用轨道查询，enhancedNormalHeavyChain扩展到5..8条编辑动作（重击后0..3次语义普攻）。沿用原保存schema与语义动作ID，后续动作由来源桥派生；普通分支尚不作为当前页面支持范围。

automaticActionBridges.inputs新增routing='active-continuous-bridge'（不得同时指定ordinal），由编译时观察到的唯一连续桥决定内部技能及形态。QNormalHeavy模板补入普通A3/A4/A5及其弹体/获风来源，现支持普通与增强自动分支；编辑保存schema不变。

重击语义输入新增routing='active-cast-skill'，仍须skillEventType=3/inputType=2且不得指定ordinal；只选实际活动、允许重击的CastSkill窗口。含Q混合链可重复使用，普通/增强重击自身注入准入映射到各编辑ID。来源时长/窗口、独立实例上限等仍由核心验证，保存schema不变。

普通重击新增隔离来源构建build-ordinary-heavy-input.mjs，包含101010010两枚弹体的own资源注入及三个10101010形态。未改变生产模板/保存schema；该构建需实际观察own事件后绑定准入并选择实际触发请求，不能作为已验收页面循环直接发布。

新增cnPlanningSupportedOrdinaryHeavy外置模板及ordinaryHeavyChain适配标志（1..3语义重击输入）。自动爆发作为核心派生动作，不写入编辑动作列表。counter展开允许单末端桥接前驱，重编译保留两类派生证据；非末端未来输入仍拒绝。项目保存schema不变。

interruptWindows新增inputPermissions（来源显式布尔字段）、dispatchKind（stop-current-skill/cast-source-skill/unbound）、nextSkillFromWindow。区分停止许可与指定后继施放；不新增执行或保存语义。普通重击模板包含爆发后64帧的输入许可投影。

新增计算合同postCounterInputs（policy=standing-source-permission-reference、单个type1普通输入），counter展开后按实际许可截断并施放角色attackSkill；scenario记录cnPostCounterInputDerivations，紧凑报告投影为postCounterInputs。编辑仍保存原语义普攻输入，未改变项目保存schema；不支持一般控制状态和任意后继图。

postCounterInputs.inputs现支持有序线性链：首个type1输入从爆发许可施放角色普攻，后续type1/type2进入既有连续桥/重击桥。scenario.cnPostCounterBridgeInputs保存本阶段生成的桥输入供最终重放复核；后继重编译保留counter及已有bridge派生证据。普通重击页面模板包含后续动作及独立快照来源。保存schema不变，任意跨多次counter图尚未接入。

postCounterInputs现按实际触发时间自动插入后续counter派生，保留累计cnCounterDerivations与输入起手来源；同刻输入/触发仍拒绝。普通重击循环模板增加普通A5回10晚窗口。该模式的independentPrograms.maxInstances由来源每动作最大请求数与当前输入数量推导，属于执行预算而非原生上限。仍只处理已绑定的站立线性语义输入，保存schema不变。

## 2026-10-16 等级星赋培养静态来源与持久化
- projectTransport.cnPlanningReferenceBaseline新增nativePanel（默认0）、characterLevel（50）、talentRank（5）、talentRunes（[]）；v18草稿保持版本，旧草稿默认手填，JSON/分享码往返和浏览器保存恢复已验证。切换星赋阶段清空本阶段节点选择，等级不静默截断。
- gameData.nativeCultivationCatalog新增kind=cn-planning-cultivation-catalog的当前角色精简目录，dataBuild=2302423/build=2160028，独立外置cnXiaoyuCultivation.json，保留实际源表指针/文件信息。角色staticScope='native-cultivation'，cultivation含当前talent rank/grade0/break0/runeIds；输出cnCultivationAttributes与原生属性桶，不使用旧hero_rank替代talent_rank。
- 运行时静态context解析记录damage.basePanelBinding；创建属性快照模式允许已编译的native-cultivation基础面板，装备/其他静态来源限制保留。紧凑报告新增cultivationAttributes供来源检查。
- automaticActionBridges.successors可指定skillLevelSource='actor-owned'，目标为直接拥有技能时使用其真实拥有等级，内部子技能仍按原生父技能绑定求值；爆发后的普攻起手同样取拥有等级。不能关掉原有等级冲突校验。

## 2026-10-16 普通起手统一队列和一弦状态
- 新增cnCombatContract.sourceInputSequence（standing-source-input-sequence、counterDurationMs、线性语义inputs），从角色表槽2普通重击根动作开始展开；与旧预声明bridge/counter/post输入互斥，内部复用已有队列与计算器。
- 普通重击规划不再保存“第三次必爆发”的假定，源阈值实际触发时产生自动动作。projectTransport.cnPlanningReferenceBaseline新增grade（默认0），目前0/1可计算，JSON/分享码及浏览器保存往返通过；v18版本不变。
- 当前培养目录增加hero_grade/hero_grade_effect实际来源；仅在两级静态/映射为空且已知动态源覆盖的范围开放0/1，actor grade同时绑定公式及效果上下文。更高定弦继续明确拒绝，第二被动仍未接线。

## 2026-10-16 二弦入场技与效果复盘
- 2302423规划目录新增小玉源槽203的10101021（conditional-entry-candidate、explicit-entry-reference）；calculationSupport.entryReference声明4000ms参考窗口和切人前置假定满足。新增外置cnPlanningSupportedEntry.json，单次入场按编辑动作ID/时间与角色ID映射给同一核心，不宣称实际切人调度完成。
- projectTransport.cnPlanningReferenceBaseline.grade与native-cultivation开放0..2；仍验证对应hero_grade属性及技能映射为空，不开放三至六弦。星赋skillSystem索引3解析到拥有技能10101021，界面改为“入场技”。保存schema仍为18。
- cnEntryGradeConditions记录215条件求值与准入；214的Layers来源通过actorPropertyEvents.layerControl传递一次初始层数，cnActorPropertyEffects保留layerCount/layerEvaluation/layerControlSource。短期215与永久注入的207/750生命周期分离，未处理项不补零。
- 紧凑报告effects增加entryConditions、entryLifecycle，按事件保留实际层数变化与到期时点，工作台可查看不与三值结算同刻的入场效果。sourceBuffs继续记录原Buff包来源和durationMs。弹体条件12仅按原生实现检查实体类型，删除无来源依据的campType门禁。

## 2026-10-16 三至五弦静态属性进入生产包
- 新增cnGradeAttributes，按cumulative-unlocked-source-rows投影当前小玉0..5弦条目，保存源行、moduleType10及serverModuleCompared=false。native-cultivation将其并入培养组件与精通；显式手填面板仅编译cnGradeAttributes。六弦含gradeSkill222/226，尚需初始元素绑定，不静默放行。
- packet.damage.elementType在源字段已解析时由DamageElement.damageElementalType绑定；与ElementType枚举字段分开。bindCnGradeDamagePacket按来源属性类型匹配53/59，真实伤害不应用普通增伤；通用/元素增量通过原生Q16比率换算，231保留masteryCriticalChanceRaw，防止提前丢失原始单位。gradeAttributeBinding记录已应用基线，拒绝重复绑定。
- native-cultivation静态模块拆为0与10，cnCultivationAttributes新增gradeAttributes；cnHeadlessResultReport新增gradeAttributes并在每次HP结算trace保留source-grade-static-attributes。既有effects.bond计时事件直接进入SP生产状态，无额外UI公式。
- projectTransport.cnPlanningReferenceBaseline.grade开放0..5，持久化schema仍为18。报告可见定弦属性及参考边界；四弦静止计时器沿用既有合同，未改变全局原生同刻顺序声明。

## 2026-10-17 六弦初始元素和计算后、扣血前事件
- cnXiaoyuCultivation目录新增gradeElementObjects、gradeElementFormulas与gradeElementFormulaSource，后两项直接来自当前2302423 ElementFormulaConfig的AST1/5。cnGradeAttributes保留initialElementIds／Objects／Formulas，gradeSkill列的元素ID不混作拥有技能ID。
- 新合同initialHeroGradeElements使用preloaded-source-declared-reference，逐角色给出initializedAtMs=0、controlled与来源声明元素；缺少该前置时完整六弦入口拒绝计算。此策略不表示取得服务器初始回执，亦不使用IsBattleSimulator入口替代生产来源。
- cnHeroGradeElements在同一计算器的输出已生成、HP尚未应用时处理222→223，追加统一effectTimeline命令；触发击不追溯，新效果仅供后续计算读取。时间轴更新后按创建时刻重建独立实例快照，保留已结束／未开始效果边界，刷新到期不保留旧的伪到期事件。
- 风返还观察器可指定admissionPolicy=no-extra-immunity-reference，不能与逐触发覆盖准入混用；原显式准入合同继续支持。当前参考场景只支持单角色主控，未放宽实际多角色切换条件。
- 紧凑报告effects新增heroGradeElements／heroGradeLifecycle，包含damageElementId、calculationPhase、affectsTriggeringOutput=false及初始回执未观察声明；另投影observationEndMs与activeHeroGradeEffects以区分已发生到期和观察窗口外的计划到期。gradeElements未处理项保留226表现和源解析问题。
- baseline.grade开放0..6，仍沿用v18保存载体，六弦JSON／分享码与页面重载按现有配置重建合同。新增标记账本为报告投影，不另存一份库存或伤害真相。

## 2026-10-17 分技能基础等级与来源行映射
- calculationSupport.skillLevelSlots从当前hero.skillSystem前四槽和skill_level行生成，保留skillId、systemIndex、语义标签、来源名、可用等级与等级行ID。CN参考不再只有E的全局等级集合，派生技能不进入独立等级选项。
- projectTransport.cnPlanningReferenceBaseline新增skillBaseLevels（默认空对象）：按拥有技能ID覆盖基础等级，未覆盖项沿用旧skillLevel。v18不变，旧草稿行为不变；各技能来源范围和星赋加级后的上限分别校验，不静默截断或接受内部重击等级。
- cnPlanningSkillLevels集中解析基础、各槽星赋增量与最终拥有等级，培养和手填路径均经同一最终适配再交给核心。自动后继直接拥有技能取拥有等级，内部子技能保持原始等级1并使用父技能源绑定。普通重击根修复为保留模板真实原始等级，不再把统一基础等级写入只有level1的控制器。
- planningAdapter.skillConfiguration新增baseLevels、levels、runeBonuses、independent及来源slots。该配置为计算报告投影，工作台显示而不另算。基础等级配置已验证JSON／分享码／PNG／预设往返与真实页面重载。
## 2026-10-17 三测静态装配与客户端属性单位

- v18保存schema不变。`projectTransport.cnPlanningReferenceBaseline`新增`nativeLoadout`、`nativeEquipment`及`soulessenceId/soulessenceLevel/soulessenceRank/soulessenceGrade`；旧草稿默认关闭装配。各载体沿现有transport通路保留字段；手填面板不混用来源装配属性。
- 新增按需加载的`cnPlanningLoadoutCatalog.json`，显式记录`dataBuild=2302423`、实现`build=2160028`和`sourceSnapshotId=cn-pc-2302423-planning`。来自当前表和CHS文本，`isValid`等原字段保留，不将表内条目当服务器库存或获取资格证明。
- `compileCnClientAttributeModules`接收`kind=cn-client-attribute-modules`，数值为client-raw float32；与整数协议`compileCnProtocolAttributes`共用同一分桶聚合器，避免把品质小数塞入整型协议或提前取整。培养、灵子、装备和定弦分别使用显式module0/1/2/10，未改变原服务器协议单位。
- 仅`staticScope=native-cultivation`可携带本阶段来源装配；输入通过`gameData.nativeLoadoutCatalog`绑定当前目录。未支持的动态技能、冷却或削韧标签必须保持issues并拒绝计算，不能由调用者手填complete绕过。灵子技能按`soulessence_grade -> skill_entry -> skill_level`引用，不误用技能名字表行。
- 运行报告沿`cultivationAttributes[].loadout`展示实际选择；逐击`source-cultivation-static-attributes`记录来源及实际攻击／精通，独立尾击继续沿原创建快照调度。新增字段是CN合同与报告扩展，不是另建计算引擎或保存schema升级。

## 2026-10-17 三测装配自动事件与生命周期报告

- 新增按需加载的`cnPlanningLoadoutEffects.json`，与装配属性目录具有同一2302423来源；表达式支持与`automaticSupported/automaticIssues`分开，不能把已编译表达式当作原生事件流已接入。源数值及解析警告保留。
- `compileCnLoadoutAttributes`按合并后的真实等级／`skill_entry`行／`skill_level.subSkillId`绑定`resolvedEffects`，灵子仍经过当前定位与等级／突破／叠加检查；完整性只由来源与已执行机制确定，不由调用者手填complete。
- CN输入新增可选`cnCombatContract.automaticLoadoutElements`，显式声明初始化、时钟、独立事件归属参考及当前效果目录。`createCnEquipmentEventRuntime`是原批量编译器和新自动输入共用的执行器；触发生成的命令仍进入原`effectTimeline`，并重建独立创建快照。
- 原生伤害事件包从真实对象保留`sourceIdentity.elementConfigId`和types；条件13的damage-element绑定核对完整来源身份。BeforeDamage显式标记`calculationPhase=after-output-before-hp`，不能让新属性倒算当前已生成伤害。
- 报告新增`activeLoadoutEffects`和`effects.loadoutLifecycle`，设备触发保留`eventType/passed/sourcePolicy`；生命周期只展示观察窗口内已发生的事件，剩余持续效果单列计划结束。新增字段是CN输入／投影扩展，v18保存schema不变。

## 2026-10-17 来源窗口通用输入与精确毫秒

- 新增按需加载的`cnPlanningSupportedFreeInput.json`，由当前已验证来源模板合并；不引入另一套计算核心。新的`sourceInputSequence.policy=standing-general-source-input-sequence`允许输入槽1／2／3／4，仍保留有界观察与共享世界参考。
- `expandCnPostCounterInputs`共用现有连续桥、CastSkill和反向计数派生，再新增源许可释放。模式0从`hero.attackSkill/skillList`和真实拥有等级确定目标，不使用窗口展示提示当技能；Source permission记录沿`cnPostCounterInputDerivations`兼容报告，新增`inputType/inputDispatch`，不改保存schema。
- `createWorkbenchActionDraft`对`timingSource=cn-current-source-planning`保留原始开始毫秒；普通编辑路径不变。精确时间输入向移动处理显式传递`exactTime`，避免再次60fps吸附；拖拽仍使用既有吸附。原始整数毫秒和20ms参考网格由计算适配器分别校验，不静默舍入。
- 计算报告的`planningAdapter`增加`sourceInputPolicy/inputSkillNames`以显示来源许可续接；输入名称来自当前规划目录，完整来源仍保留在可展开记录中。项目v18的JSON／分享／PNG／预设仍共用原载体。

## 2026-10-17 主技能生命周期与待机续接

- CN合同新增可选`mainSkillLifecycle`，声明`source-configured-main-frame-count-reference`与`equal-declared-groups-reference`；控制器／形态的配置帧数仍从当前源目录读取。未请求策略的旧程序编译入口行为保持兼容。
- 由源绑定生成的主时钟使用`initialFramePolicy=main-source-frame`、`stopAfterFrame=配置帧数-1`及`mainPlayerLifetime`；独立实例删除继承的主绑定，保留原独立帧数规则。没有把主角帧数等同最后一个行为末帧，也不把播放停止等同实体移除。
- 共享执行输出及报告新增`mainSkillLifecycles`：包括配置／最终帧、停止时点、配置阈值或源输入打断、播放清空状态，主角色`entityRemovalApplicable=false`。待机输入沿兼容的许可派生记录增加`standing-main-player-stopped-reference`、`predecessorStoppedAtMs/stopSource`。
- 生产显式请求`inputPolicy=source-windows`，四类已支持单／多动作进入同一通用输入；旧保存载体v18不变，CLI的auto兼容不建立第二套公式。动作结束时间在源停止证据后归一，间隙仍由同一共享世界推进独立实例。
- 通用模板保留已核对的完整对象，不让旧窄模板覆盖已补充UID；源准入ID按冒号分隔的动作身份token完整映射，包含召唤链内部重复出现的父动作身份，不改源结果或默认放行缺失准入。

## 2026-10-17 初始入场与后续来源输入

- `cnPlanningSupportedFreeInput.json`合并已有Entry来源，当前16模板、976对象、248公式、10弹体；与普攻／重击／E／Q共用原调度、源准入与伤害核心。
- `sourceInputSequence`新增可选`initialEntry={policy:'explicit-preconditions-satisfied-reference',sourceSlot:203}`。只允许源角色入场槽作为第一个动作；普通后续语义输入仍为1／2／3／4，不能用203输入模拟未接的切人。
- 生产`inputPolicy=source-windows`将单次初始入场与入场后混排纳入统一流程；历史CLI单次auto兼容保留。初始前置假设沿`planningAdapter.initialEntry`显式投影到报告，包含`prerequisitesAssumedSatisfied`与未验收实际切人的说明。
- 所有新字段属于CN运行合同或计算结果投影，不新增用户保存字段，JSON／分享／PNG／预设继续使用v18。入场按当前配置绑定主技能停止；二弦攻击Buff、风与弹体继续沿原效果生命周期运行。

## 2026-10-17 技能镜头与来源输入屏蔽

- 新增可选CN合同`inputControls`，固定`source-skill-timeline-input-reference`、同来源快照、单角色控制与非奇波对战参考；镜头分别声明`source-timeline-immediate-reference`或`disabled-skill-timeline-reference`，不宣称实测异步接管。
- 来源模板完整选择`ConfigInputIgnoreData`和`ConfigSkillTimelineData`；同一执行操作投影镜头/输入屏蔽窗口，终帧与取消在同一动作时钟清理。缺失选择会拒绝；通用语义输入和直接桥路由使用同一原生输入类型映射核对。
- `cnInputControlSource.json`保存当前原生映射、字段和方法来源；不可变`cn-input-ignore-routing-2302423.json`捕获80字节跳转表与目标分支机器码。普攻对应3，重击/战技对应5，星决对应6；不按名称或窗口展示技能猜分类。
- `cnPlanningReferenceBaseline.skillTimelineEnabled`新增可选0/1，缺省1，保存在既有不透明`projectTransport`对象中；载体schema仍v18。JSON/分享/PNG/预设均复核0值保留。
- 结果报告新增可选`inputControls`，含来源、镜头窗口及屏蔽类型/首次末次时点/解除时点。报告导入校验该结构，UI显示当前镜头假设；已执行的InputIgnore不继续列作未处理操作，镜头渲染仍保留未处理边界。

## 2026-10-17 Lua导出质量与旧缓存修复

- 客户端导出记录可新增`diagnosticOutputs`，失败主文本保存在`Diagnostics/Lua`，不混入可用Lua输出；有效备用记录保留`primaryDecompilerError`与`decompiler=java-unluac`。未初始化局部变量立即调用属于已观察到的主反编译器假成功，不能仅凭退出0认定可用源码。
- resume按当前作用范围检查缓存小文本，对已知无效结果定向解码；没有强制重建全部缓存或引入全包哈希准入。两个反编译器均无效时仍partial、字节码保留。新字段只属于客户端提取报告，不变更排轴项目v18。
- 新245独立快照的四MMap容器与230逐字节一致，记录在decoded/report.json；安装分包版本与旧计算快照身份分开，生产身份迁移尚待完成。

## 2026-10-17 245来源描述与内容缓存投影

- 新增`cnPlanningSourceProfiles.json`保存当前与历史来源描述，由`client-planning-source.mjs`读取已核对的probe/decoded报告生成。记录各包真实版本、模板缓存身份与四容器内容复用范围，不作为全客户端或完整角色验收。
- 新默认`cn-pc-2451868-planning`复用230内容缓存，default_package保持2302423；`CN_2302423_PLANNING_CATALOG`保留旧目录。旧草稿来源不自动改写，v18载体字段不变。
- `projectCnPlanningSourceData`只更新显式来源元数据，保留原始表出处；WeakSet防止同一bundle/目录实例重复更新，真实初始混源仍拒绝。相同来源与跨版本调用均保证请求隔离，避免冗余深拷贝。
- 报告增加可选`sourceContentReuse`，导入验证其结构；当前清单与解析缓存分别展示。原生培养/定弦/装配按同一描述核对dataBuild、实现版本和snapshotId，未新增另一套公式或角色规则。

## 2026-10-17 地面闪避次数与实际派生

- 来源动作目录增加槽101／102的10101014／24，保存仍是普通语义动作，项目v18不变。内部闪避攻击10101015不开放为无条件独立输入；由活动地面闪避中的普攻选择槽204，原始等级1、伤害按parentSkill继承拥有的普攻等级。
- `sourceInputSequence`支持语义输入7及显式`sourceSlot:101|102`；不是把mode0的10900115／10800115提示值当实际技能。报告派生保留真实槽、方向参考与形态来源，连续桥固定index0和待机读当前index分开处理。
- 新增同来源合同`groundDodge`，声明地面点按、无来袭／WitchTime／空中冲刺标记、初始闲置Hint状态及20ms先更新冷却参考。`cnPlanningDodgeSource.json`保存三程序、三逻辑表与原生方法证据；FreeInput由生成器扩至19模板，不复制元素或建立平行公式。
- 同一adapter在预览和最终执行中编译两槽Hint次数与冷却，遵守执行计划跳过项；结果可选`groundDodge`包含来源、每次扣除的两槽快照、固定窗口重开与Q16恢复日志。CLI与页面使用同一结果投影，导入验证结构，页面显示连续使用次数而非普通Charge充能。
- 报告导入还逐项检查两槽定义、唯一性、实际技能ID、次数上下界、有限时间及最终快照；损坏的嵌套数组不能进入查看器。原有报告缺少可选`groundDodge`仍按原格式读取，不改变项目载体schema。

## 2026-10-17 客户端热更代码解析输出

- 新增`azpr-managed-code-intake`报告，记录独立probe、源切片、实际build、自动发现的原生VM位置、程序集与CPMV对应关系、元数据／CIL恢复状态和按类型导出的C#诊断。成功仅表示`restored-for-static-inspection`；`codeExecuted=false`、`runtimeReady=false`始终保留，失败为partial并留下原字节及问题。
- 恢复报告分清声明方法与独立共享方法体，逐体保留RVA、头长、码长、异常表与指令数。PE外壳为静态工具重建，原CLR token／RVA保留，不能当作客户端替换包。类型引用缺失的C#不作为无诊断源码。
- 这批热更代码来源不并入“四MMap相同”的复用声明，不改变排轴项目v18或自动提高角色成熟度。客户端代码解析变更沿现有直接验证器的Python集成检查，不新增HEAD／哈希／Ledger门禁。

## 2026-10-17 可选玩家切人状态合同与报告

- 新增`cnCombatContract.playerSwitches`，策略`source-declared-player-switch-state-reference`，显式记录当前来源、普通世界图／无额外玩家属性策略、初始主控／资源／两套CD、槽位／实体／角色／可选actor绑定、20ms时钟及完整外部状态快照。不是服务器状态的默认补值。
- `sourceInputSequence.initialEntry.policy`增加`source-player-switch-qualified-reference`。现有显式前置满足参考保留；新路径必须有且仅有一次通过的玩家切入，并与实际入场角色／动作ID／时间／拥有槽203一致，不能把资格报告附在任意动作旁。
- 同一adapter在前缀预览与最终执行中校验该合同，输出可选`playerSwitchState`，含requests、releases、journal、final和来源。报告的initialEntry相应标记`prerequisitesAssumedSatisfied=false`、`validatedPlayerStateReference=true`、`serverReceiptObserved=false`；完整角色状态不变。
- 报告查看器展示主控实体变化、资格、资源与状态CD，并注明外部条件与时钟参考；旧报告无该字段仍可读。当前生产挂接只覆盖首次入场，完整多角色编排仍待接，不改变项目保存v18或另立计算规则。

## 2026-10-17 可选切出与动态主控投影

- `playerSwitches`增加可选`exitPolicy=source-hero-main-no-leave-skill-reference`、`worldUpdatePhase=after-main-before-independent-reference`和`pendingSkillPolicy=none-between-observed-inputs-reference`，覆盖普通世界无离场槽、首次切入后切出到范围外实体。重入／未建模前置不以默认值补齐。
- 来源包`cnPlayerSwitchSource.json`增加源图节点／延时／合轴枚举及当前C#证据；FreeInput选择实际SwapCancel指令。已有共享世界编译器执行主技能停止与后台等待，不另建独立尾击或数值计算器。
- 可选报告`playerSwitchExits`包含切出时刻、合轴状态、等待结束／离场时刻和状态变化日志；未知完成时刻保留未到达。`mainSkillLifecycles`增加`termination=source-player-switch-stop`与`playerSwitchStop`，记录图停止或Idle停止来源。
- `playerSwitchState`增加`roster`与可选更新阶段，`resolveCnPlayerControlAt`按实体／actor与共享阶段解析实际主控。六弦初始化的`controlPolicy`、风返还的`controllingActorPolicy`可显式选择`source-player-switch-state-reference`，范围外主控保留真实entityId和null actorId，不能与未知主控混用。
- 报告保留`inheritElementClearPending`、`beforeSwitchStayEffectsPending`及`entityDestroyed=false`边界；查看器展示后台续招与明确待接项。旧字段继续可选，项目保存v18不变，不提高整角成熟度。

## 2026-10-17 受控角色重入、原生切人事件和编辑记录

- `playerSwitches.actionPolicy=source-controlled-hero-actions-reference`允许连续多次拥有的入场释放及初始已在场；空切人输入数组仅在此模式支持。`sourceInputSequence.inputs`的语义输入11需`sourceSlot=203`和`switchRequestId`，最终与实际入场动作逐项核对，不经旧技能许可窗口虚构入场。
- `playerSwitchExits.switchEvents`记录34／15／35的源请求、owner、时刻、源顺序及可空`sourceActionId`。待机切出可无先前技能，但不能没有真实源事件。受控模式独立实例用source phase4，系统切人用phase3；旧模式的phase3不变。
- 自动装配合同增加可选`switchEventPolicy`及事件来源`source-actions-damage-and-player-switch`，与实际玩家状态和事件记录绑定。当前源数据新增`controlledAutomaticSupported/controlledAutomaticIssues/controlledInheritedSources`，未启用切人模式的原支持判定不变；actor的`playerSwitchPolicy`只用于当前源上下文，不替代切人执行证据。
- 保存`projectTransport.cnPlayerSwitchPlan={enabled,initialControlled,externalCharacterId,exits:[{id,timeMs}]}`。切入由实际入场草稿派生，避免双份时点漂移；外部角色不计算其动作与效果。现有项目载体v18与无头报告schemaVersion1保持，旧缺字段方案走原路径。
- 工作台新增切出标记和配置列表，报告增加友方名称及`switchRequestId`因果来源；JSON/历史沿用原载体深拷贝，不重写旧客户端来源或引入新哈希门禁。

## 2026-10-18 当前可玩角色目录与按需来源缓存

- 新增`cnPlayablePlanningRoster.json`轻目录：原生`hero.isUsable`角色、公开固定场景动作、第二被动禁用策略、技能等级槽及`normalChain`来源图。完整连段依据`skillId/formIndex`和原生续接窗口选择，`missingTargets`阻止不完整的整套提交；目录不代表机制验收。
- `generated/cn-character-sources/cnCharacterSource_<id>.json`保存每角色bundle/programs/objects/formulas/弹体/sourceTables与来源身份，仅原Worker选择该角色时加载一次。对象定义冻结复用，战斗状态每次独立创建；23份缓存不进入主线程首轮加载。
- 当前目录合入245来源，旧来源目录仍独立。`defaultCharacterId=101010`维持小玉默认选择，不用角色列表第一项隐含默认值。原项目保存v18和语义动作结构不变。
- 非小玉报告可选`planningAdapter.genericCharacter=true`及`scope`明确部分接入；支持显式参考面板或当前角色原生等级/星赋面板，正定弦、装配效果和实际切人请求仍拒绝。`wholeCharacterAccepted=false`不因可选目录或参考执行而改变。

## 2026-10-18 共享培养目录、来源定弦与弹体实例条件

- `cnCharacterCultivationCatalog.json`包含23角色各自的原生培养投影及当前来源身份/内容复用声明，仍走`compileCnCultivationAttributes`。工作台以本角色技能槽和星赋行计算技能加级，在选择动作模板前写入实际拥有等级；其它角色目前仅零弦，第二被动策略不变。
- `projectTransport.cnPlanningReferenceBaseline.actorDefense`为可选参考防御，工作台默认显式参考1000。旧v18草稿按现有基线合并默认值；原生面板启用时改用来源属性3，参考值不覆盖原生值。项目与报告schema版本不变；防御缩放的命中包使用`damage.actorDefense`，与`targetDefense`独立。
- 层控制事件可选`sourceActorId/sourceHeroGrade`单独绑定原生targetType=3来源定弦。已有targetType=1读取自身定弦，不用自身值填补缺失的来源值。
- 自动弹体模板可声明`conditionState='source-bullet-instance'`，按出生实例记录目标元素注入次数。无坐标的`motion.clockOnly=true`只声明当前移动时钟，不声明世界坐标、轨迹或碰撞还原。当前移动计时独立于总出生时长，切换移动参数后归零。
- 默认重叠假设下可判定的空间布尔分支保留`passed:null`的未知谓词与unhandled说明；整条分支无法判定则抛出缺口。旧手动条件和坐标路径继续沿用原行为；原始保存动作不加入这些派生状态。

## 2026-10-18 原生层数状态、查询依赖与头像地址

- 通用角色`actionLayerBindings.nativeLayerState`声明`policy='declared-empty-source-effect-reference'`、当前`sourceSnapshotId`和`actorIds`；开场被动及外来效果不以默认数据补齐。`cnNativeLayerState`将已接纳的普通Buff、层控制和已有驱散命令送入原效果时间线，查询按原生源顺序读取存活层数。
- `nativeBuffApplications`及同帧／共享世界receipt只属于编译过程，未写入动作保存。未知元素及其子效果可能影响查询时继续拒绝；`GetElementTotalLayer`可查询非Buff元素，并按实际存活实例的元素ID求和，不因同ID资源定义重复而产生实例。
- 新`layer-query-dependencies.json`记录公式ID、负自定义参数索引、数值元素ID及其当前客户端候选定义；新源缓存目录`source-with-native-layers`包含此闭包。运行缓存生成器默认使用该目录，`normalChain.evidence`指向实际源目录，来源身份仍为当前245。
- 新`cnCharacterPortraits.json`只保存当前角色ID到图片URL的映射；21个原图来自当前default_package 230，两个主角暂为文字SVG占位。`cnCharacterPortraits.js`供四处原组件统一解析，旧未映射ID保留既有URL规则。无项目／报告schema变更，头像源证据和旧图备份留在work目录。

## 2026-10-18 原始技能槽替换、计时复原与碰撞开关

- `skillIndexTimers={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId}`为通用角色声明未额外变速的原生float32更新参考。`switchOriginalSkill=true`从实际actor.source.character读取初始槽，不按技能ID推断；输入许可路径先解析当前槽，再由同一核心选择形态。到期/驱散还原初始槽并清目标index，不复活其它来源的旧值。
- 索引输出保留`slot/baseSkillId/sourcePolicy`，计时输出保留`durationMs/expiresAtMs/stepMs/phase/totalSeconds`等来源；报告新增原工作台内的替换/复原表。4000ms配置在当前20ms float32累加参考中到4020ms更新点才到期，后置更新与未额外变速均为明确参考边界。
- 位置未绑定的`motion.clockOnly`可支持原生type3抛物线弹体的通用当前移动计时，不声称其空间轨迹。碰撞运行时读取原生初始开关；动作9开启在后续逻辑更新生效，关闭清接触重复记录、保留元素注入计数，关闭时忽略geometry修改参数。真正geometry replacement仍保留缺口。
- 普通父Buff可独立生成已知生命周期；未执行的子效果按其精确依赖保留unhandled。已解析InjectElement触发器使用真实子图，未解析施法仍保守污染查询，不能把未执行的印记/overdrive包当成已接通。原动作保存及schema版本不变。

## 2026-10-19 条件切换、属性层注入与None频次Buff

- `skillIndexEvents.admission`及报告同名派生字段保留`admitted/randomSample/randomSource/probability/formulaId`，用于区分没有触发与没有实现。公式仍由原解释器执行，来源定弦与自身定弦不混用；当前只接已绑定的定弦实体操作数。
- LayerControl运行事件增加`targetRandomSamples`作为各属性子元素的独立参考样本。纯加算属性按原生ChangeProperty的条件/数值公式、`defaultPropertyTags`、组合上限和时长生成原效果命令，`stackDelta`为来源注入层数。`BaseElement.types`不被误用作属性过滤标签。
- 属性叠层日志增加`kind=native-property-layer-injection`、`elementId/effectName/attributeId/layerCount/applied/valueRaw`；仍在原报告`effects.layers`中，原Workbench报告表显示来源名称、层数与结果。实际生命扣减消费同一效果命令，界面不重算机制。
- `frequencyType=None`的正frequency父Buff可在原生战斗事件参考中建立已知生命周期；非None计次与外部Lua事件没有伪装成已接通。备用同ID对象仍只是查询候选，不产生额外存活实例。
- 上述均为临时编译合同、来源fixture和报告派生字段，不写入动作保存，不改变项目schema或草稿格式；所有第二被动仍统一未接线，通用角色正定弦/装配仍待完整支持。

## 2026-10-19 V2 InjectOnce及来源Stack风印记

- 原V2单目标执行器接受原生`injectType=0/2`，共同消费已准入的重叠目标；`maxTargetCount=0`保留原生不限量语义，type1/3继续明确拒绝。源指令及输入时序模型不变。
- `compileCnLayerInjections`增加`commonMarkGains`输出，实际风Stack目的元素750按来源层数进入原`compileCnWindMarkGains`，不生成假的Buff资源计数。Stack子元素和属性子元素一样保留独立参考样本；其它Stack目的元素没有泛化为风。
- 通用来源增加`automaticWindMarks.ownAdmissionPolicy='source-own-receipts-no-extra-immunity-reference'`，显式声明不附加手填准入；`nativeLayerState.initialWindCount=0`是共享空库存参考。来源metadata同时声明获取增强未纳入本参考，不能提升完整养成/实机一致性。
- 原资源账本负责持有属性、同帧可见性与五层上限；Native层数查询复用该账本。未知施法/消费影响Stack时继续标未知。原报告`effects.wind`及现有印记库存表直接显示新增记录，最终能量结算消费同一持有属性。
- 未改变项目保存schema、动作字段或草稿格式；全部新增均为编译过程、来源fixture及报告派生记录。

## 2026-10-19 通用自身属性、父子属性及来源寿命

- `actionLayerBindings`生成`nativePropertyApplications`临时列表，记录真实own occurrence的独立参考样本和自身/来源定弦。纯加算属性支持Coexist(1)、Cover(3)、Overlying(4)，不支持的条件、清除或互斥规则不伪装成已执行。
- Cover父Buff可按`injectElementDataList`持有永久Cover子属性，父过期/驱散会清除；`notDelElementDataList`属性按自己的寿命保留。propertyChildSamples区分列表和索引，避免复用父样本。派生记录保留`parentElementId/acquisitionKind/combineType`。
- `nativeLayerState.updateClock`声明`source-unscaled-grid-reference/20ms`，`cnElementReferenceLifetime`保留`sourceDurationMs/totalSeconds/expiresAtMs/firstUpdate/phase`等参考依据。到期以源顺序remove表示，刷新使旧expiry失效；源Buff报告的`durationMs`仍是来源寿命，`runtimeHoldDurationMs`只解释显式remove实现所需的临时观察窗。
- `cnBattlePropertyDisplay.json`由当前属性表及CHS语言表生成，保留来源快照/容器复用证据；`generate-cn-property-display.mjs --tables ... --roster ...`可在新客户端更新时重建。主显示使用实际属性和数值，`sourceEffectName`保留内部调试名，避免出现实际ATK+4%却显示“减防”的情况。
- 通用参考伤害上下文明确`criticalPolicy='non-critical-reference'`并继承到后续输入，保持原限定场景不暴击；暴击Buff本身仍进入状态，非参考模式缺少概率/样本时继续拒绝。无项目保存schema变更，未启用任何第二被动。

## 2026-10-19 第一被动首帧预载来源

- `cnPlanningReferenceBaseline.firstPassiveStartup`为0/1验收开关，当前默认0保留旧无预置效果参考；项目原有baseline扩展对象保存该选择，无动作schema变更。后续全角色完整验收仍需实现自动/默认启用，不能把临时关闭默认当成最终范围。
- 新`passiveStartup`编译合同记录源快照、主控/存活声明、第一被动skillId/level/control/form及原生有效性条件。首帧receipt使用`kind=native-first-passive-startup`且`actionId=null`，不生成或借用普通动作；同一Binder/NativeLayerState处理可绑定的源效果。
- 小玉原适配可补充当前源的小型P1 catalog/objects/formulas而不替换活跃技能与养成逻辑。`compileCnSeparatePassivePreload`仍复用同一源与效果编译器；固定主控参考暂不与切人模式组合。
- 报告`passiveStartup`独立列出来源、条件及pendingCount；`unhandled.passiveStartup`区分指向Player实体的未实现效果。艾妮丝target15不重映射成Hero，第二被动继续统一未接线；未支持的其他效果仍在原诊断中。
- `cnElementProbability`按MyFloat Q16阈值执行显式样本准入，保留0样本边界及高于1的源结果。`nativeTriggerApplications`先验证BeforeExecute准入；确实未解锁的监听器不会被错误当作有效未知修改源。
- 通用伤害从原生Element.types绑定属性标签，限定被动属性按真实命中标签筛选。被动预载时间是声明的参考，并未转换为实测开场/客户端一致性结论。

## 2026-10-19 来源BeforeSkill与火库存

- 通用`actionLayerBindings`补充`simpleCommonAcquisition/skillLogicRows`及`nativeLayerState.initialFireCount=0`。`simpleCommonMarks`声明初始空火库存、40秒内首衰减前的来源参考，不扩大到光周期、风消耗或其他未绑定印记。
- `cnBeforeSkillTriggers`解析来源永久自身event5监听器和condition11技能标签，只接受已绑定实际ast_150|0的支持效果；零弦／解锁分支仍由原生BeforeExecute概率准入选择。初始化使用原生MyFloat(-1111)，与Context/EventHandler重置的-1区分。
- NativeLayerState的BeforeSkill参考排在共享世界phase0更新之后、phase1新动作Start之前；输出有序gain，使用原`compileCnSimpleMarkAcquisitions/createCnMarkCommands`进入三值计算。火层查询复用同一账本与五层上限，不创建假动作，不把备用同ID定义实例化。
- 派生报告`effects.commonMarks`记录element/before/after/amount/storageScope，原报告印记库存表显示火。层事件保留`triggerCount`；驱散记录保留`layerPolicy/sourceDispelCount`。没有项目动作或保存schema变更。
- 旧记录将103002049公式A20解释为清除数量，现撤回：原生Parse把`destroySelf=1`写入扣层计数，公式2计算20ms寿命。支持的纯永久Over计数现按实际数量逐次部分清除；SingleLayer的Cover技能形态按一层移除，沿用原重置与旧实例到期失效规则；不把PrioritySingleLayer等未知模式一并放行。

## 2026-10-19 有限资源连射与层数投影

- 角色连段元数据补充`repeatCounters`（源元素/容量/清除源/数量）及由当前`skillsub_logic`普通攻击标签和程序得到的`normalSkillIds`。`maxInputs`是来源有限预算，不是固定段数；红宝石预算22、实际零弦库存6或12时应产生对应6或12次射击。原技能/公式内容不变，第二被动不启用。
- `normalChainAuto`仅用于工作台控制器请求，转为同一核心`sourceInputSequence.autoNormalChain`，固定输入身份、当前来源普通攻击集合与资源清除引用。核心逐次通过真实输入许可、当前槽位/形态与扣层状态生成下一输入；不按技能后缀或描述文字决定执行目标。
- 预览`nativeCounters`与完整报告`effects.counters`共享`elementId/before/after/maxStacks/timeMs/sourceSequencePath`等派生事件；原报告新增资源与状态层数表。真实库存由效果时间线生成，未另存资源值，没有项目保存schema变更。
- 整套动作仍作为一个`generationBatch`写入原动作模型，撤销、拖动、复制及保存恢复沿用旧工作台；自动请求不写入用户保存动作。已开始连射但余库存未闭合时明确失败，不返回标作完整的部分链。

## 2026-10-19 默认命中下的空间事件边界与数字ID查找

- `cnBulletConditions`保持未知距离结果为null，不默认填true/false。仅在固定假定命中的参考中，对整个观察窗口核对所有投递事件均早于首次可能的空间停止；按完整sourceSequencePath区分同毫秒多个FixedUpdate。未知改速还必须排在投递之后、且同一次逻辑tick有独立已知停止。晚发/重复伤害、晚发自身注入和子弹体依赖不作同类放行。
- `spatialProjections`记录该限定证明，明确spatialOutcomeResolved/trajectoryAccepted/entityBehaviorAccepted均false。空间轨迹、销毁与召唤实体行为仍未还原；原报告显示“空间条件仍未求解”，仅说明本次已接入数值事件的边界。
- 寒悠悠首段发射修复为当前ParallelBullet=1、count1/slot0的单发路径。Native ParallelBulletShoot的横偏移为((1-count)/2+slot)*horDistance，本例为0；旧执行器只支持SectorBullet=2导致首段漏发0伤害，不能拿这种0作为正常参考。非零延迟和多发配置仍需继续接入。
- 未实现召唤或发射会生成`pendingDamageActions`，原时间轴对应动作标unverified及具体待接原因，不把自然结束等同完整伤害，也不误报打断；纯FX不触发此标记。未绑定的bullet-own召唤仍保留原事件，未映射成已执行的实体战斗。
- 数字元素ID经原生SkillConfigManager.GetElement的格式路径加载root对象；导出器选择`Config/Battle/Element/Assets/ast_{id}.asset`对应全路径/local0，保留candidateSources和lookup依据，原UID引用不变。字符串literal 0x1020AD88及GetElement 1BE4130已从当前二进制/转储交叉核对，没有按候选顺序或同ID猜定义。

## 2026-10-19 延迟与批次发射

- 通用来源的`automaticBulletBirths.shooterClock`声明下一世界更新参考相位、float32全局时钟、owner存活、camp/entity全局scale1与原生单步延后规则。不是把delayTime直接加到动作起点；零延迟在代理Init立即执行。
- 多born按当前配置数组逐项生成，保留bornIndex/shootSlotId和唯一发射身份；bulletCount不再与条目数相乘。每条出生记录保留`shooterEmission`的原创建时点、延迟阈值、原生固定步数和参考相位声明。几何模式不接受一份固定姿态代表整批偏移。
- 完整报告新增`bulletShooters`和`bulletEmissions`，占轴预览仅保留紧凑时钟摘要；`hostPhaseObserved=false`明确全局宿主更新顺序尚未实测。新数据来自同一核心，未新增前端时序算法。
- `pendingDamageActions`新增`bullet-firing-observation-incomplete`，短观察窗或未发完的配置保持unverified；时间轴及报告显示“观察窗口内未发完”。召唤实体依然独立标待接入，不能因其触发弹体已支持而消失。以上都是派生计算字段，没有用户项目保存schema变更。

## 2026-10-19 原生控制选择与旧草稿兼容

- 来源技能等级绑定的`controlId`改由当前活动技能ID定义，`controlLookup`记录native-skill-id-definition、原生方法及legacySubSkillId，原始sourceRow保持不动；纯属性技能为programKind=attribute-group、controlId=null，保留attributeGroupId供属性编译，不借用活动控制。
- 规范化动作增加`source.controlId/controlLookup`。原始`source.skill.subSkillId`继续保留等级行含义，程序、BeforeSkill标签、装配触发不再从该列猜控制。预览和完整报告的`controlBindings`共享同一投影；原工作台提供折叠来源详情。
- 默认正常连段的枫糖是四次语义普攻输入，实际派生19900801／02／03／04，不能在保存层硬写内部段号。旧导出器留下的同来源、同角色、同技能且恰好匹配legacySubSkillId的标签可按当前控制重算，错误控制、未知来源和缺失来源保持拒绝。未修改保存schema或恢复旧计算结果。
- 弹体PlayEffect7保留presentation参数，按继承的normal优先级调度并记录未渲染表现，不伪造为伤害或已渲染效果。默认生成链为source→source-with-bullets→source-with-native-layers→角色缓存；候选目录可通过CLI参数验证后同步，原始客户端表不改。

## 2026-10-19 显式目标查询与碰撞时间

- 弹体运行／出生绑定可携带`targetAcquisition`，策略为`explicit-filtered-sphere-query-reference`，包含初始锁及按世界时点绑定的查询结果。候选距离为原生owner相对Q16输入，不能以缺失值0或默认命中代替球查询。目标排除名单在动作间保留，失败时按当前锁重置再搜，严格小于999的距离哨兵及等距首项规则保持。
- 目标改变记录进入同一弹体journal，带queryPolicy、锁前后、名单、重搜及collisionTimeRemoved，geometryObserved=false。仅绑定状态未等同绑定轨迹；无查询或缺少真实几何运动的目标更新时仍拒绝。
- `removeCollisionTime`仅删除目标时间，repeatCount保留；null无操作，关闭碰撞的原clear仍清整份记录。移动切换允许来源常速或原曲线，不改来源速度值。以上均为运行时／合同派生字段，没有用户项目保存schema变更。

## 2026-10-19 召唤物实例与2米参考场景

- 按角色来源缓存新增可选`summonSource`，保存实际battlefield_item行、技能/控制/对象与当前图资源定位；生成链增加`client-summoned-items.py`，复用解码缓存，不重复提取原始资源。该子树与其他定义一样冻结共享，不把大数据往返传到UI线程。
- `automaticSummonedItems`只用于核心派生实例，不加入主角色公开动作或owned技能表。`instanceOwnedById`保存生成时原技能等级；伤害包的`summonedItemInstanceId`解析实例等级，不能再次从owner的普攻等级回退。
- 预览/完整报告新增`summonedItems`，带来源动作、unit/skill、生成/销毁/技能停止时间、容量、停止原因及属性快照。淘汰时只保留销毁前帧与伤害；`summoned-item-observation-incomplete`单独标记观察不足。属性快照增加kind，item只保留无标签属性，SP105/228从生成时实例面板读取、由owner收取。
- `cnBossScenario.initialDistanceMeters=2`记录用户选择的固定参考距离，新方案和运行时投影保留；旧方案缺省可恢复。只增已有metadata中的场景字段，语义动作和保存schema版本不变，未绑定几何仍明确未验证。

## 2026-10-19 目标元素状态与条件伤害

- 通用角色合同新增`targetInjections.elementState`，声明当前来源、空目标状态、更新相位、参考随机流及概率抗性基线；`damagePropertySource`从真实`damageElementalType/elementCalFactor`绑定51+type的增伤、61+type的抗性。当前245托管共享公式与初始化值已核对，不依赖技能文本或猜ID。
- `cnTargetElementJournal`与`cnRejectedTargetDamageHits`为同一核心派生结果。完整报告增加`effects.targetElements`和`rejectedDamageHits`，预览只带所需的拒绝receipt；`actionCompletions.conditionRejectedHitCount`区分来源未准入与真正打断。原工作台折叠查看目标状态，不改变动作保存格式或schema版本。
- Native属性源支持当前元素增伤/抗性及228；`frequency<=0`不触发次数移除，有限正寿命的owned属性仍由自身及父Buff到期控制。召唤物传入独立`executionInstanceId`生成事件标识，保留原actorId/actionId归属，避免同一动作多次出生发生ID碰撞。

## 2026-10-19 召唤伤后触发与实际动作展示

- 原生Buff/属性施加新增可选targetEntityId作为接收者，actorId保留来源角色。owned清理按接收者分组；召唤物Self与角色同ID子元素不再互相覆盖。派生cnSummonTriggers及effects.summonTriggers记录实例、触发条件、角色/实例目标和效果，不改变用户保存格式。
- 角色运行时懒加载数据新增可选actionPresentations，planningAdapter传给原时间轴投影。第二段实际10100341显示重击，保存仍是触发它的语义普攻。生成器按原生标签唯一匹配，不靠ID后缀猜测；23份缓存除该展示字段外逐文件JSON比较不变。
- 属性显示表补源表51..70及228的官方名称与isRatio，52以百分比显示。以上为来源缓存或结果投影扩展，项目保存schema版本不变。

## 2026-10-19 弹体自身条件SP

- 通用来源绑定增加ownSpRecovery的显式主角色参考策略与锁定基线。弹体own事件保留recoveryIdsBySource及ownReceiverPolicy，独立实例/子弹体未证明接收者时不按主角处理。这些字段为核心派生或来源合同，不写入用户动作。
- 原Binder可返回nativeSpApplications，记录真实receipt、公式、样本、时点与来源顺序；energy.nativeOwnElement到运行时再求值，不用静态0当实际结果。默认未声明策略的调用保持旧路径。
- cnOwnSpRecovery/effects.ownSpRecovery增加条件、概率、准入原因、生成amount与实际delta。报告沿用原页面和表格；保存schema、语义普攻及固定2米场景均不改变。

## 2026-10-19 来源发射姿态与距离条件

- fixedBoss核心合同的automaticBulletBirths可增加fixedOwnerFrame，包含当前sourceSnapshotId、单位缩放/静止角色坐标策略和用户选择的2米初距。该字段只为来源和场景绑定，不扩增用户可输入动作，也不改变保存schema。
- 派生birth/run增加sourcePoseReference，带来源出生点/方向及按branch:index索引的配置距离点；消费现有pose/motion字段，并按原生条件type7读取当前推进位置。动态真实目标、骨骼或其他未表达的矩阵不猜测。
- 同一cnBulletRuns补投影conditionSamples；完整报告新增bulletPoses、bulletSpatialConditions、bulletStops，原工作台折叠查看。不会把距离未求解或空间参考结果标成实机碰撞验收。

## 2026-10-19 独立发射坐标、追踪状态与查询参考点

- 固定场景合同fixedOwnerFrame增加targetPoint（明确策略、ID、位置、存活/可选声明）。它只参与参考选敌与追踪，不是实际NPC碰撞体或HitPoint证据，原默认命中策略保持。
- 纯发射/表现独立组可派生independentOwnerFrame，经原shared/static Independent编译器随spawns传递；sourcePoseReference.emitterOwner保存实例归属。用户项目语义动作、保存schema和草稿v18不变。
- 原运动快照增加nativeTracking路径的trackMode/trackState、bornPosition、controllerMoveDistance及curMoveDistance。target-acquisition journal保留逐次查询中心/半径/候选、排除前后及移动目标更新；完整报告增加bulletTargetQueries，原页面同一折叠详情显示，未新增平行编辑器。

## 2026-10-19 固定向量数组与专用恢复球来源

- NativeFields支持显式24字节stride的ConfigArray<MyVector3>，每分量继续存`_serializedValue`字符串与fractionalBits=16；不先转float，保留大整数精度。补值器只新增已证明字段并核对旧值，未知stride仍拒绝。
- client-summoned-items新增recovery-only/schema参数，复用原技能槽编译链生成专用实体来源，空槽不创建技能。输出沿用summon-source结构并增加nativeRecovery，记录实际agent、召唤源、unit/碰撞源表及runtimeIntegrated=false。当前工作目录产物尚未替换角色运行时缓存，用户项目schema和草稿不变。
- 新的接触算法只接受明确的盒体、变换和角色胶囊参数，不提供默认人体尺寸；尚未作为已接通的拾取时间轴或完整治疗结果发布。

## 2026-10-19 恢复球运行时与自身生命参考

- 正式107002来源缓存增加`summonSource`专用恢复球树，原其它字段逐项保持；`nativeRecovery.sourceOnly=true`表示来源本身不认证执行能力，替代前阶段的导出器`runtimeIntegrated=false`。480041由107002214生成、480042由107002220生成，均空技能槽。
- 核心合同增加可选`automaticRecoveryBalls`，包含来源、随机流及明确站立场景；输出`cnRecoveryBallItems`/`cnRecoveryBallPickups`，完整报告相应为`recoveryItems`/`recoveryPickups`。容量拒绝、寿命/尸体及参考接触分别投影，不新增玩家动作。
- 同一原生层解释器输出`healingApplications`，治疗包/日志进入同一核心，报告增加`effects.actorHealing`。既有`actorHpBaselines`可从真实培养属性5建立；治疗记录保留生成/请求/实际/过量与前后HP。
- `cnPlanningReferenceBaseline`增加可选`actorMaxHp`（手动参考默认10000，培养模式按源表面板），经现有通用基线历史/保存链处理，不复用Boss.maxHp。新字段缺省仍兼容现有v18草稿，不升级用户项目schema。

## 2026-10-19 全角色公共装配入口

- `cnPlanningLoadoutCatalog.tables.hero`由1条扩为当前23角色；保留原小玉首条及所有旧字段，其它表和源元数据完全相同。现有`build-planning-loadout.mjs`支持明确输出路径，晋升前逐项核对；不改写来源版本字符串。
- 通用规划入口接受现有`loadoutCatalog`，与小玉复用原培养/装配合同。`planningAdapter`增加同一套培养、技能配置和装配来源投影；用户仍保存原`nativeEquipment`/灵子字段，语义动作和v18草稿格式不变。
- 原装配面板新增观察`characterId`属性用于按真实定位筛选；不是新页面或第二套装备规则。未支持的效果依然通过原issues阻止计算，条件不满足的已支持效果作为实际结果显示。
- 两个既有全角色普查脚本增加可选`--baseline-file`，仅接受同来源快照的明确验收配置；结果保留样例范围及`wholeRosterAccepted=false`，不把配置样例当作配装搜索结果或全组合证明。

## 2026-10-19 全角色定弦来源和运行时投影

- canonical角色缓存新增`gradeSource`，只追加该子树并保留原字段及召唤树；生成器从工作源目录同名文件恢复。其`sourceOnly=true`不认证执行能力。全角色来源导出工具为`client-all-character-grades.py`。
- `cnGradeAttributes`增加本级初始列表、`skillReplacements`与初始化驱动声明；培养目录可按角色提供`gradeSourcesByHero`，来源树随当前角色加载，不进入用户动作模型。
- 原own回执新增`native-grade-initialization`来源种类，直接携带真实元素引用，无伪造技能程序或玩家动作。分组元素沿原效果状态，动作运行输入可带`initialTrackGroups`的掩码/锁及来源。
- 原报告`effects.heroGradeElements`兼容新增初始化请求；`declared`与实际元素准入分开。`gradeAttributes.attributeDisplay`由原属性显示工具投影名称和单位，旧报告仍保留原展示兼容。用户项目/草稿v18格式不变。
- 本级列表可编辑不等于完整机制可计算；当前未接的替换与触发仍明确阻断对应计算。所有P2统一未接线。

## 2026-10-19 定弦技能替换配置与充能报告

- 无头输入`gameData.nativeSkillLogicRows`携带当前角色实际控制冷却来源；`sourceSkillCooldown`明确声明20ms、闲置回满及无额外CD修正参考。没有把Ruby43配置行的0冷却作为运行时冷却。
- 编译动作可保留`requestedSkillId`及`source.gradeSkillReplacement`；其实际`skillId`为映射目标。`skillLevel`仍表示实际配置行，伤害包的`sourceIdentity.skillLevel/levelSourceSkillId`表示真正拥有的父级成长，二者可以不同。
- 无头报告增加可选`gradeSkillReplacements[]`，含公开/实际技能ID、配置/成长等级、充能前后/上限、真实恢复周期与未观察服务器初态声明；旧报告无该字段仍可读。工作台仅显示投影。
- 未新增用户持久化字段，不升级项目schema或v18草稿。保存恢复仍为原公开语义输入，内部43和充能结果由同一核心重建。

## 2026-10-19 命中触发主技能与只读指令

- `NativeFields`在明确的Int32枚举数组布局声明下新增`ConfigArray<ESkillSlotType>`，每项保留`enumType/rawValue`；芃芃来源缓存及对应工作源只补4个`canInterruptSkillSlotTypes`字段，旧已解码值保持。
- 运行合同增加`automaticSkillCasts`，编译场景增加`cnTriggeredSkillDerivations`；原伤害包仍保留真实后继技能和父级成长身份。未知字段、其它触发类型和未闭合跨输入归属不能按默认空效果接纳。
- 报告增加可选`triggeredSkillCasts[]/triggeredSkillGroups[]`，供原时间轴显示原输入的主技能组合、占轴与hit证据；内部`auto-hit-*`不进入用户v18草稿。旧报告缺这些字段仍可读。
- 预览性能信息可带`extendedInputPrefix`，Worker可带`extendedInputPreviews`；仅作内部验证，不增加用户设置或持久化字段。指令定义只读，操作记录自身仍为独立状态对象。

## 2026-10-19 跨输入追击的因果与占轴分离

- `cnTriggeredSkillDerivations.semanticActionId`保留监听来源的语义根，新增`interruptedSemanticActionId`。原`triggeredSkillGroups.sourceActionIds`用于伤害证据，新增`occupancyActionIds`只合并同一输入的连续主技能。
- 报告增加可选`triggeredSkillFragments[]`，包含实际后继、来源输入、被打断动作与核心起止时点。原时间轴按此增加只读可视片段；新输入时点改变后片段会消失或恢复，实际模型和v18保存仍只含原输入。
- 片段带展示标志`sourceTriggeredFragment/sourceInputActionId`，只读选择、键盘和拖动预览归回来源输入，不新增用户动作类型、源技能或持久化schema。前缀复用额外核对新输入晚于已编译后继的起点，避免复用错误的主技能顺序。

## 2026-10-19 来源消费包的共享库存与报告（尚未更新预览）

- 实际KeyFrame自身回执携带运行时`consumePackCanConsume`，Binder生成`nativeConsumePackApplications`。当前声明空初态的来源合同可带`nativeLayerState.sourceConsumePacks`，仅绑定风750／雷250、有序共享消费；250原生资源对象补入法兰塔来源闭包。参数缺失、未知来源或载荷不静默补零。
- NativeLayerState增加`commonMarkConsumptions`、`markExecutions`、`consumePackEvents`；分别记录实际扣层、Count>0后的共同包执行、普通伤害／属性载荷。运行消费关闭时，后两者仍可发生，库存不变。继续复用原风／简单印记库存、通用印记伤害与目标元素编译器。
- 三值报告增加可选`effects.consumePacks[]`，包含选择前库存、所选元素、选中数量、实际扣除、运行权限与真实注入元素ID；旧报告缺字段仍可读。无子效果的Block标记使用同一效果时间轴，重复注入不刷新旧到期时间。
- 以上为运行合同和报告字段，v18用户保存模型仍只记录原配置与输入。336→337的引爆反馈及完整一弦连段仍待接通，不能据此视为完整角色验收。

## 2026-10-20 源执行事件与命中后空Buff标记

- `nativeLayerState.sourceConsumePacks.damageEventPolicy`明确声明当前本人共同包、存活默认命中目标及无额外免疫参考。NativeLayerState只对完整已解码的有限AfterDamage、自身AND标签条件和空Buff标记解释；其它形态继续待接。
- `sourceDamageEvents`记录源实际准入共同包的执行事件，带实际hitKey、目标、元素标签和包／事件两级来源顺序。`nativeConsumePackApplications.controlId`携带已验证的来源控制，避免前缀形态查询依赖重复receipt集合。
- 报告增加`effects.sourceDamageEvents`及`effects.afterDamageTriggers`；后者保留触发命中、所发Buff和名称。共同伤害包明确携带`sourceDamageEventsEnabled`，Adapter核对完整对应关系并保留原最终结算要求。没有正扣血触发条件，来源AfterDamage与AfterReceiveDamageActually分开。
- 原工作台报告补“印记消费与分支”“命中后触发”表，沿用原资源表和同层时间轴。v18仍只保存配置与用户输入。
- 构建将已有`cn-equipment-event-effects.json`加入既有外置JSON加载清单，完整数据未裁剪，Node/CLI仍读取原JSON；硬预算保持120000/500000/920000。

## 2026-10-20 本人盾与元素获取／失去事件（候选）

- SourceInput可声明`nativeLayerState.actorSourceEvents`，当前接永久自身event2/10/12、精确SkillId/Tag/ElementId条件及Q16间隔。571拥有的监听随父效果释放，独立注入属性不错误继承父寿命。
- 原程序回放增加过去目标执行回执通道；普通常量准入伤害与共同包都保留实际技能和包身份，供同一NativeLayerState发源事件。KeyFrame自身回执源顺序改为目标阶段之后，符合当前客户端先全部目标后自身的代码；不改变用户动作／保存模型。
- NativeLayerState可输出`shieldEvents`供原有actorShieldSettlement结算；盾值与装备反应共享resolveCnShieldCapacity。当前仅永久Cover且无来袭场景，遇来袭明确待接；值来自培养与当前属性，原配置isLasting=false不掩盖ShieldElement.Parse的true覆盖。
- 属性222的动态值进入原削韧倍率；培养投影保留`skillMultiplierRaw`，与动态值合并后只做一次Q16归一化。普通目标伤害包显式携带原生damageType供原盾类型筛选。
- 报告增加`actorShields`真实历史／末态，原报告对话框增加角色护盾表，仍使用v18用户输入和原时间轴。Node/CLI来源文件格式保持原样；构建仅将cnPlanningDodgeSource.json加入既有原样JSON外置机制。

## 2026-10-20 普通自身回能与普通共鸣获取（候选）

- 来源缓存增加`sourceTables.skillsub_ele_value`（当前SpElement相关原始覆盖行；空数组与缺源分开）、`battle_info`的20个元素增伤/抗性原始属性行。生成器与当前缓存均保留；原始对象/技能值未重生成替换。
- `ownSpRecovery.ordinaryPolicy/parameterRows/skillDefinitions`用于普通自身注入。等级复用当前拥有映射及直接父链接，实际子技能仍使用自身覆盖空间；报告ownSpRecovery记录`levelBinding`、覆盖行、零间隔不透明身份参考。瞬时Cover按原非lasting路径执行，不套持久Buff语义；减CD仍单独待接。
- 单角色分享仅在`sharingPolicy=single-observed-hero-no-external-allies-reference`下用已有soleActorSharingReference，未计算其它成员/奇波。主显示“技能额外回能”，原资源名保留sourceEffectName，避免把“每hit0.7”等风味文字当作实际参数。
- 通用Stack来源按真实资产/元素标签/上限/衰减形态绑定；火雷冰暗木地水获取经原Simple共享库存，风保持原风状态，光仍待原追加伤害回调。`initialCommonCounts/initialCounts`记录明确空初态，39秒观察窗早于第一次40秒衰减。
- 直接自身、LayerControl、独立Buff子注入可发通用获取；持有属性复用原公式和效果命令，暗属性十项ID来自当前battle_info并与真实嵌套源参数对照。用户v18保存格式没有增加派生动作或新公式。

## 2026-10-20 非消费共享印记检查（候选）

- `nativeLayerState.sourceConsumePacks.policy=source-shared-common-pack-reference`保留原双资源模式，`ownChecksPolicy=source-shared-common-check-reference`接当前七个非光Self/Source检查；实际本人控制回执记录`sourceEntityId/receiverPolicy`，独立物品、弹体和SourcePlayer查询仍不借用该参考。V2自身回执补当前源实际`consumePackCanConsume=true`。
- 生成器按同批资产路径补消费包引用但本角色未获取的公共Stack父节点；当前7文件新增8节点，备份和逐项保持证明在immune/shared-check-stack-enrichment.json。相同elementId的聚合对象不能覆盖ast_ID.asset|0。
- Native层保存源选择时写入的`consumePackElementCount`供公式`typeInt=-15`查询，选中不等于实际消费。报告消费事件保留`executeTarget/targetEntityId/receiverPolicy`；依赖尚未实现消耗的检查保留`native-common-check-resource-unimplemented`及来源，不发猜测分支。
- 属性222的dynamicPercent与既有dynamicExtra、raw基线进入同一Q16削韧倍率；诺诺Buff按原选中计数计算。项目v18保存schema未变，原报告标题改为“印记检查、消费与分支”。
- 末次等级核对发现噜噜卡108002012有当前Q等级覆盖，新增检查不能只用原Sp-only参数子表。缓存同一个skillsub_ele_value现按全部source/grade元素投影，并以skillsub_ele_valueScope=all-source-elements明确范围；原行保留。新检查ownedParameters复用原SP绑定器的generic导出，沿实际拥有等级和子技能命名空间绑定父包、Buff与子属性，报告记录levelBinding；缺完整表继续待接。当前012为暴击率7的dynamicExtra，一级1000、三级1200，不是攻击属性。

## 2026-10-20 目标型共享检查（源码阶段）

- KeyFrame/V2单目标回执新增consumePackTargetAdmitted；保留V2本轮目标注入被间隔拒绝但自身阶段仍执行的实际区别。nativeLayerState.sourceConsumePacks.targetChecksPolicy只接已解析的普通Damage分支，不开启CastSkill/P2。
- 共鸣空初态包含light。真实950获取尚未接线的依赖继续阻断需要该库存的检查，不以0冒充；已确定更优先资源满足阈值时，原选择器可通过resolveCount按实际顺序短路读取，返回observed inventory与unreadElementIds，不伪造未读库存。
- Target载荷进入同一TargetInjectionPackets/场景技能等级绑定/最终三值。报告投影补hasExecutedTarget、resolvedBranchElementIds、executeTarget、receiverPolicy、unreadElementIds；无执行目标不生成伤害，仍记录原生选中计数。
- 原报告区分“印记不足”与“无印记”。佩佩Q先在ordinal19得1地，ordinal20检查2层，所以空场Q也应显示库存1但未达阈值。v18用户保存schema不变。

## 2026-10-20 实际共享消耗与通用载荷（实现中）

- consumptionPolicy=source-common-consumption-reference沿同一源选择器处理实际扣层，保留runtime canConsume和本轮目标事实；P2非零Cast不开放。普通载荷复用原TargetInjectionPackets，九类共鸣包装由当前源图识别；选择计数与实际移除继续分开。
- 雷/木Source属性进原Native状态，地/暗/水真实目标属性进原TargetState；后者支持属性Coexist独立实例/容量与源生命周期。extraPropertiesSourceBound使旧Mark编译器不重复生成抽象属性。
- 火按原198源时钟生成严格Q16阈值的更新，每跳从Source最近consumePackElementCount读取；更早未知写入可被后续明确写入覆盖，仍未决的后续消费不能用旧值代替。原持久属性Inject0仍在注入时定值。
- 冰394状态在395伤害之前，显式假想固定目标控制参考、不启用额外免疫和衰减；报告scope说明它不是具体Boss配置。Block不刷新。光997/996分别保留真实AfterDamage，950获取/持有回调尚待接，未知光库存仍阻断需要该分支的消费。
- 增加cnCommonMarkPackets和report.effects.commonMarkHits，直接连接原已结算delta，展示通用引爆、六跳周期与回能。用单遍索引连接，不在UI重算伤害或解析hitKey猜类型。用户v18保存schema不变。
- 完整回归发现纯检查的未知写集合过宽：consume=false且无Cast仅传播实际注入图的库存变化，所选计数-15单独保留未知写入，不再阻断无关后续消费。独立Own只有已有native-owner-or-self与明确targetActorId匹配英雄时才开放；实际Item/弹体或缺归属证据者继续待接。v18仍不保存运行时回执。

## 2026-10-20 光追加所需原生技能身份（实现中）

- automaticActionPrograms.skillIdentityByActor携当前源gradeReplacements；resolveCnNativeSkillIdentity按客户端顺序逆skin再逆grade，不与parentSkill等级继承混为一谈。
- 程序run、目标events和直接Own/KeyFrame/V2自身回执新增nativeSkillId，保留既有skillId/实际动作信息。此阶段不改变已验收普通伤害等级命名空间，原始参数查询与原生SkillInfo的后续统一仍须源级审计；光951需要950获取时原生身份。
- 新字段仅运行时来源投影，v18保存schema不变；尚未构建/更新本批，原工作台仍915412B。

## 2026-10-20 原生光获取与伤害事件（候选）

- NativeLayerState.sourceLight=source-native-after-damage-reference沿真实Own950/Stack子载荷获取。显式单观察英雄、全新零计时和事件后更新参考，950原生SkillId与触发action分别记录；保留已有正HP普通伤害旧参考，不偷换其覆盖范围。
- 原Light状态机可逐步推进，首次就绪、Combine不重置、5秒float更新、清零到Player更新前复活和跨更新重建均沿同一实现。Native捕获注册序广播快照，子回调新950不追溯父命中；951事件不关闭，零层回调也保留。
- ActorSourceTrigger支持有限寿命/次数/每N次、SkillTag11及Stack子载荷，仍由原控制器处理；光有限监听不是角色专用规则。普通伤害准入账本传到TargetState按元素下标验证并复用，同一伤害不二次抽样；条件拒绝命中不消费光就绪。
- MarkEventCompiler.holdingExecutions走原951超限包和最后扣血，倍率直接读当前951参数8。顶层report.sourceLight记录参考policy/源命中，effects.sourceLightHits保持数组合同；commonMarkHits.sourceIdentity增加获取身份、原生技能、因果命中。报告scope明确参考时钟。
- 用户v18保存结构不变。当前候选918595B预算通过；尚未更新原工作台，相关浏览器/完整回归以STATE记录为准。

### 2026-10-20 光持有检查与子代射手

- Native状态新增派生nativeSpApplications，检查包实际成功分支中的自身Sp载荷汇入原ownSpPackets；保留owned level、恢复control ID与接收者，不新增保存字段。
- 复杂子弹召唤请求暂带firingPending，经原compileCnBulletShootRequests生成出生条目后移除。子代延迟与批次发射继续使用同一全局网格参考；输出shooters并入原programRuns.bulletShooters，报告bulletEmissions包含子代，未完成发射仍参与pendingDamageActions。
- v18项目保存结构不变；光/地库存、24秒Buff与301标签增幅仍消费原运行时与最终扣血，不在前端追加公式。

### 原始技能参数空间修复

- 派生skillBindings.gradeReplacementsByActor取已编译actor的当前定弦替换。伤害仍以实际动作技能解析拥有等级，但取逆映射原始ID的现有effectiveDamageLevels profile；没有映射时保持原路径。
- 映射伤害sourceIdentity并列nativeSkillId/parameterSkillId与真实原始覆盖行；skillId保留实际动作，levelSourceSkillId仍表示等级来源。这些都是派生运行字段，v18保存结构不变。

### SourcePlayer共享盾（实现中）

- 自动程序sourcePlayerReceiver声明单观察主控Player；Player15指令回执新增injectionReceiver，binder输出nativePlayerBuffApplications，进入原Native有序队列。Player包装Buff与共享盾的持有历史独立于Hero属性状态，物理shieldEvents仍使用真实角色目标。
- Native返回sourcePlayerElements，Adapter/engine/report新增顶层sourcePlayer（policy/elements），原护盾详情可检查持有与到期。effects内部仍全部是数组，v18项目保存结构不变。
- 当前支持来源中Coexist上限1的无快照值盾、50ms纯条件NoDel包装与SourcePlayer层数查询，有限/永久寿命、替换与旧到期失效均有序处理；外部主控角色间转移保持未接。不是通用Player所有元素的完整实现。
- 构建继续复用既有JSON资源机制，完整cnPlayablePlanningRoster.json原样外置，字节一致；未改Node/CLI数据或放宽预算。

### 冷却接入（工作中，未更新预览）

- 角色缓存sourceTables.cooldown_game原样保存当前game.SKILL_MIN_CD_PER一行，23角均已增补并保留原始备份，生成器同步。sourceSkillCooldown在有真实配置时声明modifierPolicy/minimumCooldownBasisPoints，旧无配置合同维持原模式。
- binder新增nativeCooldownApplications，Native求值后输出cooldownModifications；prefix释放准入按当前槽位和拥有技能使用同一Default/Charge池，effects.cooldownModifications为数组。该通路不生成能量packet。
- 属性118按native dynamicExtra比率读取；115/118名称由当前表/语言生成，显示单位同步。通用事件控制器支持条件7与OR、明确单观察英雄的AllHero CD载荷。
- 未接的ConfigSummonBehaviorData现在进入pendingDamageActions，原因summoned-behavior-combat-unimplemented，避免零伤害被误认完整。v18项目结构不变。

- 冷却控制器支持一次回放后网格搜索nextReadyAtMs；Adapter→engine→时间轴预览/完整报告新增cooldownReadiness数组，保留inputSkillId、实际skillId、槽位、池状态和观察窗内候选。只投影公开E/Q，不复制角色规则。
- Workbench追加建议仅消费当前输入对应的核心候选；精确拖入/移动仍保留用户时点，窗内无恢复时点击追加给出提示。没有新增持久化字段，v18不变。

### 行为召唤与原恢复物共用执行

- 原程序 journal 新增 summon-behavior-request，仅真实开始且许可执行的 ConfigSummonBehaviorData 发出；保留原始指令和来源顺序。原通用 Item 编译器同时消费该请求与旧 Element 出生，实例等级来自创建技能的有效拥有等级，不能使用其配置行等级或强行套用 Item 表 parent。
- 派生 summonedItems 增加 counterType、capacityDeathSkillPending；计数类型与 counterId 共同区分池。纯 ControllingHero 标记进入原 Native 有序队列，销毁后的未发生伤害和标记均裁剪。未实现的超限死亡技能继续产生 pending，不提升 wholeCharacterAccepted。
- 原恢复球编译器同时接收米砂 Q 的 SelfPoint/Linear 三点请求，记录 counterType、counterDetached、removedAtMs，将超限即时释放计数与尸体延迟移除分开；旧 Element 的随机点、满容量截断和同一 Native/SP/治疗通路保持原行为。
- 角色缓存由原生成器补齐 Behavior 向量与 Item 技能/控制/参数闭包；v18 项目保存结构不变，无平行前端或第二套角色计算。

### 队伍切人与前台窗口（验收中）

- 继续使用原 actionDrafts 的 switch 类型，零占轴，并保留可选 timingSource/timingSourceIdentity；旧瞬时事件无时序合同的行为不变。cnPlayerSwitchPlan 增加可选 mode=team、initialCharacterId，旧单观察 exits 计划保留。
- projectTransport 增加可选 cnPlanningBaselinesByCharacter，按角色ID保存原有面板/培养/装配字段；目标防御、Boss HP及镜头开关仍取场景共享值。未配置时按旧全局面板兼容，当前动作库选中角色决定编辑哪位角色的配置。
- 原 canonical 核心以同一世界组合多Actor来源；runtime目录新增 ownerKeysByActorId/heroesByActorId，原完整heroBundles不改写。前台区间复用 controlledActorTimeline，普通输入的释放时点必须处于所属区间，派生201/203技能按其父切人源单独验证。
- 输出新增顶层 teamSwitches：foregroundWindows、requests、releases及实际释放时点。时间轴入退星携为只读视图，sourceInputActionId指向父切人，sourceSwitchTriggerPhase区分入/退；不另存进动作草稿。
- 原共享世界支持留场等待、201晚相位启动与完成后离场；原单观察无201支路仍0.45秒。星携自己的CD不阻塞主控切换，普通短切人CD与目标离场资格仍独立校验。后台主动追击新增rejected-background-owner，201和被动按当前StartSkill例外处理。
- 第一被动按当前CheckCastPassiveSkill和3|4条件在前台变化重启，tag200例外；切入下一20ms为声明参考，宿主相位未实测。全部第二被动统一未接。当前扩展未改变v18必须字段或另起编辑器，未达到整队完整机制验收。

### 队伍恢复物、跨接收者结算与Player盾转移

- runtime的automaticRecoveryBalls.teamReference显式声明活动角色站立胶囊参考，按每角色unitBinding.collider及实际前台/退场区间扫描，来源Owner与pickupActorId分离；geometryObserved仍false。源ShareAll=2逐角色回能，不使用soleActorSharingReference冒充多角色。
- 原生治疗/SP包可带sourceActorId，原动作归属仍严格校验来源者，packet.actorId指真正资源接收者。治疗分别取来源MAXHP和治疗加成、接收者HP与受治疗加成。手动面板的actorMaxHp按各角色补入runtime基线，不新增项目保存必填字段。
- NativeLayerState新增显式source-team-controlled-player-no-incoming-reference。共享盾的逻辑instanceId保持，物理physicalId、targetActorId随真实切人更新；先移除旧物理盾，再发送受盾事件并创建新盾，保留原盾量，原生效果到期时移除当前物理盾。原单角色参考与保护分支保留，不接Boss攻击或消耗后盾转移。
- client-summoned-items增加--coffin-only/--coffin-projectiles供来源补齐。work-only输出新增nativeCoffin元数据和Item弹体闭包，明确runtimeIntegrated=false；未改角色生产缓存、未宣称CoffinItem或Enemy310283已完成运行时接入。

### 莉莉原生跟随光环与多拥有者召唤来源

- runtime的automaticSummonedItems按sourcesByActorId保留各角色真实图和物件来源，沿同一事件排序、实例计数器、原runSummonedSkill执行，不合并成错误的单一graphSource。旧单角色source字段仍兼容。
- 新原生FollowedItem使用显式partyMoves=false/enemyAttacks=false站立重叠参考，逐活动角色复用V2注入计时。实际出生位置与宿主阶段仍是声明参考，不冒充实机空间验证。
- Native层新增有限指定元素免疫及过滤预算；Cover父的原子替换先释放旧子，再执行新子。共存属性子实例有独立ID并由其父控制生命周期，不跨刷新累加，不伪造Cover的AfterLost事件。
- 原生属性22允许进入效果时间轴，按属性表解释为伤害减免，仍不影响对敌伤害。属性报告增加levelBinding及有限免疫移除/剩余信息；召唤记录保留nativeAgent、receiverPolicy和geometryObserved。界面用现有playerSwitchState.roster显示真实接收者姓名。
- 原生成器增加按角色/Item真实图提取、完整召唤补缓存及来源表参数（Enemy仍记为enemy，不能假作Item）。补缓存只扩指定角色原生数据，不改v18保存必填字段，不添加第二被动或平行前端。

### 友方KeyFrame治疗、AllHero受治疗事件及原生执行者身份

- 原友方召唤Lowerer共用V2/KeyFrame注入器，增加nativeHealingApplications/nativeTargetSpApplications/nativeTriggerApplications；应用显式带selfEntityId、sourceEntityId、targetEntityId，避免把物件条件、Owner定弦与接收者属性混为一个实体。旧请求无这些字段的语义保持。
- createCnActorSourceTrigger在显式partyHealReference下支持当前事件17及AllHero11；同一Item的监听器在全部接收者间共用Q16冷却/计数，真实销毁时截止。原Native队列在治疗条件成功后排17，包含过量治疗；专用监听不再次进入普通/light分发。
- 原healingPackets增加recipient-MAXHP公式路径，仍进入同一HP结算；旧米砂source-MAXHP路径保留。原SP队列保留实际执行者/来源/接收者及条件，零间隔直接恢复沿原SP计算。报告增加治疗和SP的实际接收角色列，未新建页面。
- 原召唤来源生成器复用既有依赖闭包，补Item公式间接引用定义；补入108002291定义不等于启动P2。友方请求沿既有seeded-reference，不能用固定sample0将原生p=0边界误作失败。仅投影/运行时与指定角色缓存扩展，项目v18保存结构不变。

### CoffinItem原生生命周期与待执行槽请求

- compileCnSummonedItemCasts新增派生nativeCoffinApplications，保留原实例/Owner/创建技能、真实类型5、声明资源回调、原容量和寿命。Adapter将其送入既有Native队列，由cnCoffinItemAgent逐20ms和Owner元素事件查询同一effect timeline；不新增玩家动作或独立Buff库存。
- Native生命周期注入保留Item攻击者、Owner来源与接收者；原指定元素清理增加DispelExist/AllLayer分支，该分支不注册后续免疫。槽请求nativeCoffinCasts传至layerInjections，executionPending仍true时输出明确未处理原因，原summon-behavior-request不标handled。
- 原报告事件投影增加可选instanceId/skillLevel/executionPending/resourceCallbackObserved/geometryObserved。101014补缓存增加nativeCoffin和实际弹体/生命周期对象，生成器按原引用补key/references而不覆盖已有角色字段。均为来源和派生运行字段，项目v18保存结构不变。

### CoffinItem共享程序、弹体与创建属性

- 原runSummonedSkill抽到cnSummonedSkillProgram，Common默认行为保持；cnCoffinSkillProgram只消费当前真实程序/帧数并调用同一runner。Native派生nativeCoffinPrograms/nativeCoffinBulletRuns，原Adapter将目标事件、发射器、根/子代、空间证明及未处理项送回既有管线，不另存为用户动作。
- 创建实例沿原属性快照生成器，保持物理Item身份；instanceOwnedById对Coffin新增由真实来源声明的skillIds集合及逐技能继承等级，旧单技能约束保持。实际等级来自创建者nativeOwnedSkills；原弹体恢复ID模板改用完整targetObjects闭包，避免新Item伤害缺少回能身份。
- 技能Own与生命周期分别保留真实Attacker/Owner/当前前台。当前direct3已确认AllHero；超限裁剪依据时点和来源顺序，已发出弹体依据真实发射根判断，不因旧技能结束而一并删除后续命中。
- 原Native层扩父stack4→owned属性stack4及NotDel Buff子项；独立子Buff自身层数为1、Source按Attacker保留。DispelExist/AllLayer清零会发真实AfterLost供新旧Agent观察，Cover仍不制造该事件。均为运行派生字段，项目v18保存结构不变。

### 物件AfterSkill与全队资源接收者

- createCnActorSourceTrigger新增显式coffinSkillReference，当前源允许Item Self/Event6/技能ID条件与AllHero SP；0次间隔阈值仅在该已核对参考开放，原其它触发器的限制保持。仍共用原Q16冷却、次数和条件执行。
- Native事件增加可选eventEntityId区分Item的停止事件与记伤Owner；按实际物件接收者注册监听。自然结束、主动停止共用一次发送标记，死亡技能结束后注销，避免旧回调重发或旧实例监听新实例。
- 子SP逐成员进入原actor-sp/恢复准入/最终上限，保留Source、物件与接收者。未创建持久化动作，项目v18结构不变；Item130是定弦效果，角色P2不会因此启动。

### 伤害后目标效果重放与圆形发射计数

- createCnActorSourceTrigger新增显式coffinDamageReference，支持当前源condition13 OR/Target属性及共存监听。Native返回每个真实接收实体的监听历史，记录覆盖/释放范围；该类监听不再进入普通Owner预编译伤害分发，改由原HP后回调执行。
- Adapter在实际扣血后区分Item及Owner接收者，新增目标注入与原目标事件统一重放，替换原目标commands/journal并刷新原effectTimeline。保留原包准入集合；不为减防维护平行层数表，不把目标属性写到Owner。技能021共存实例有独立ID，022仍由原目标层数上限/刷新/到期处理。
- 原射击时钟允许Circle布局3的一槽一出生记录；自动birth只在无几何/默认命中参考放行该布局，真实空间姿态继续明确未绑定，Ring4保持未接。沿原Descendant生成末级009、真实HP和资源，不另起发射管线。
- 均为派生运行状态与报告数据，项目v18保存结构不变；六弦是定弦机制，角色第二被动仍统一未接。

### 专用物件冻结反馈、控制参考与完成边界

- 共享召唤runner增加内部可选feedbackClock，沿原SharedFreezeWorld/FeedbackProgramSession推进实际executionEntityId；Coffin Agent接收该实体delta，原Common默认执行保持。物件周期与技能使用同一尺度，全局寿命不随其自身冻结延长；源/目标冻结请求合入原报告。
- 目标控制参考扩到已解码的固定时长、零冻结曲线、相机类视觉派生，保留明确的无额外免疫/无递减条件；Block与原到期流共用，视觉未渲染仍明确记录。
- nativeCoffinOutcomes区分mechanicsComplete与observationIncomplete。原行为只有在实际源执行/效果已接后消耗未接标记，短观察窗保留对应pending；未新增持久化动作或版本门禁，项目v18不变。
- 优化场景策略和中英本地化JSON沿原Vite插件外置为字节相同资产，保留同一默认导出/数据；三个源文件及全部预算未修改，不改游戏数值、语言选择或项目保存。

### 英雄子弹Own消费与固定目标位移参考

- 原子弹派生请求保留已经绑定的main-hero-owner；Item及独立执行实体保持原归属。Own回执增加实际canConsume与触发当刻接触目标，延迟执行复用原scheduler的payload快照。
- 真实Hero子弹Own由原action-layer binder统一处理消费包、Buff与资源；不再只放行SP。原未实现子效果仍显式进入报告，没有第二份印记库存。
- 固定Boss场景派生displacementReference，原目标状态记录Line位移生命周期和来源，但positionApplied/geometryObserved均false；未显式声明的其它场景保留未接。0类CameraShake只记录表现来源，presentationRendered=false。原工作台报告显示固定位置说明。
- 均为内部派生运行数据，项目v18保存格式不变，不新增可编辑的入场/退场动作副本。

### 璐璐卡E召唤物预帧追踪与实例等级

后续Q生产接线使用独立enemySources/nativeEnemyApplications，实例身份、源技能等级与Enemy初始1级分开；原Native队列执行出生/更新/销毁及出生程序，姿态事件按时应用。新增派生summonedEnemies报告及未接范围，项目v18保存不变。cnEnemyAttributes按真实模板和六项Owner覆盖建立快照，原生暴击伤害15000不误用视图1.5；未接DoMove/普通技能/子效果/弹体/最终HP前保留pending与aiBlocked，本阶段未部署。

- 原V2ProgramRunner增加内部可选entityMotion：先推进旧行为的PreFrame移动，再处理当前帧开始/结束与PostFrame命中；原无运动调用不变。runCnSummonedSkill沿同一时钟创建受支持的FollowTarget消费者，复用原Q16 MyCurve与向量运算。
- 480061来自实际10800212 E的第30帧召唤，不能按内部“普攻5”名字建立公开A5。参考姿态由源SelfPoint+spawnVector3s、Target继承及不清锁的Flow Position施法推导；真实地形/骨骼/碰撞未代入，明确平地无障碍、默认命中参考。
- 召唤记录增加派生motionReference/motionJournal/finalPose，超限销毁按原来源顺序截止，报告解析验证基本形状。原报告增加可折叠位移表及范围说明，不新增编辑动作、保存字段或独立结算器，项目v18不变。
- 原Item来源编译器为实际实例创建等级补候选；无parentSkill的48006101允许原拥有者技能表中实际等级候选，运行时仍凭实例owned map选取，并在子技能原命名空间查询倍率。108002现缓存只扩该技能effectiveDamageLevels 1→1..12，既有字段逐项保持。
- 六个现有CN静态元数据JSON沿原Vite资产插件外置，内容逐字节保持；失败920758B留档，外置后918468B通过原920000预算，未提高阈值或隐藏警告。

### Q的源移动参数、任务取反与切人后实例状态

- 108002的enemySources[310283]新增派生movementSource，保留当前World playable速度、预制体offset、MonsterFSM AI Translate分支及37/38/45属性来源。旧角色、Item及Enemy技能字段逐项保持，详见work/cn-team-switch/luluka-Q-movement-source-preservation.json。
- 原Enemy Agent新增Run处理器状态到summonedEnemies.state.movement，并记录实际继承玩家阵营；原Native队列继续驱动。字段geometryObserved/animatorPhaseObserved均false，不把参考运动/朝向写成实测。
- ConditionTask按当前序列化`_invert`取反；原SignedAngle向量工具供同一AI使用。当前回放aiBlocked=false仅表示未遇到缺失节点，mechanicsComplete/combatWorldIntegrated与伤害pending独立保留。
- 新5秒切人回放中，原Q动作endMs=5000、mainSkillLifecycle终止原因为source-player-switch-stop，前台窗口变更与Enemy Owner/实时Master分离；未复制可编辑入退场技能、未改变动作/项目保存结构，项目v18不变。详细验收见work/cn-team-switch/LULUKA_Q_MOVEMENT_ACCEPTANCE.md。

### Q出生Own、区域与嘲讽的派生运行数据

- 显式UID闭包现在同时遍历初始对象的真实引用，当前Enemy只补108002103控制定义；不重新导出其它角色，不替换相同数值ID的其它路径对象。
- 原Native队列新增Enemy Own分发和区域消费者，输出summonedEnemies.ownEffects/areas与state.aiAdmission。executionEntityId、attacker/selfEntityId、sourceEntityId分别保留NPC、按useSelfSource选择的攻击者、固定Owner；Source不随useSelfSource变为NPC。
- nativeEnemyTargetEvents只作为内部派生事件送原目标状态，新增Taunt控制来源、Cover/2020ms参考时长、区域归属清理。事件保留sourceAreaInstanceId/nativeEnemyInstanceId及默认命中重叠策略，geometryObserved/hostPhaseObserved为false；普通AI准入仍单独按源检查。
- 510010沿原Buff生命周期，区域时钟沿原Native实体更新，不新增伤害计算器、前端规则或第二份库存。所有新增字段均为来源缓存/运行投影，项目v18保存结构不变；完整Q伤害仍pending，详见work/cn-team-switch/LULUKA_Q_AREA_NEXT.md。

### Enemy直接命中、独立属性与伤害后监听

- nativeSkillBindings新增派生enemyOwnedById，和Item的instanceOwnedById分离，实际初始技能1级不走Owner定弦替换。包来源保留nativeEnemyInstanceId/nativeEnemyCastId/executionEntityId与真实attacker/source，actorId仅作玩家归因。
- cnEnemyAttributes将真实创建快照适配同一原三值包，普通属性按NPC自身读取；Owner培养/装备/定弦回调和动态Owner效果不重复应用。非零NPC回能仍拒绝，当前NPC四个伤害定义的回能/削韧为0。cast.directDamage仅记录已绑定/属性待解析事件和实际settledHits，不自动清全部伤害pending。
- cnBeforeSkillTriggers增加真实Enemy伤害后分支与空AND语义，enemyDamageListeners沿原Native注册；最终HP回调统一调度原目标属性回放。六弦读OwnerGrade，子效果Source身份沿origin保留；不伪装为Item，不启用第二被动。
- Enemy错误状态改为原事件同步记录列表，逐帧检查不再构造全snapshot扫描累计日志，最终快照内容不变。上述均为内部合同/结果投影，项目v18保存结构不变。详见work/cn-team-switch/LULUKA_Q_ENEMY_DAMAGE_NEXT.md。

### Enemy旋转、发射姿态与普通弹体绑定

- 原entityMotion消费者增加FixedSpeed地面旋转；pose增加forward与orientationApplied，原Native时序应用姿态。原V2 runner仅对带entityMotion的发射请求派生executionPose，无运动调用保持原形状。
- 原角色默认弹体声明原样抽到cnBulletReferenceBinding，Enemy复用同一Shoot/Birth/Descendants/Injection；派生nativeEnemyBulletRuns与projectileExecution记录根发射、未接与观察状态。已发射根按发射时刻过滤技能中断，实例销毁后的事件仍明确待确认，不假装完整。
- Enemy源技能/控制只补真实弹体damageLeaves/projectileSources与原表等级覆盖，原03的108002101由原attach_projectile_damage编译；源保持报告luluka-Q-projectile-level-preservation.json。未新增持久化动作或前端计算，项目v18不变，完整Q仍未验收。

## 2026-10-21：根运动参考与Own派生记录

- 原Enemy movementSource增加registeredCapsules、engageBlend和skillRootMotionSpeeds（当前单段位置曲线及动画起始、渐入、循环信息）；可选sceneReference.npcCombatFrame仅用于明确声明的AI目标查询参考，未修改默认值。旧角色及Item字段保持，持久化项目v18不变。
- 原Bullet Target事件增加bulletInstanceId，Enemy派生rootBulletInstanceId取实际parentBulletInstanceId链；Native报告包含根出生，保持玩家归因与NPC执行身份分离。未增加伤害公式。
- 原Own绑定结果增加nativeFxApplications/nativeTimedFilterApplications。相机来源在原layers报告保留presentationKind/presentationRendered/numericalSideEffects/controllingActorId；有限免疫沿原计时和共享预算。它们都是派生字段，不写项目保存schema。
- 小玉六弦声明无论来自独立gradeSource还是旧同源培养缓存，都复用curated-before-damage消费者；团队contract.initialHeroGradeElements.controlPolicy使用已有source-player-switch-state-reference。其他角色的Native初始化和P2未接边界保持。
- Enemy完整日志聚合改为迭代追加，修复68015参数一次展开导致的浏览器栈溢出；事件内容、顺序与输出结构不变，未截断日志或新增保存字段。修正后28文件175项与原工作台5项实址流程通过。

## 2026-10-21：Sif父子状态、长轴观察与Stack源时钟

- 原Native过滤器扩AllLayer与父Buff归属，已失效/被Cover的controller不再过滤；父到期/实际Hero离场清理随附132/262/281，独立750不随父删除。原playerSwitchExits派生快照进Native，清理记录kind=native-executor-exit-buff-clear，保存count/effectName；原报告增加只读表。
- 属性消费者支持有308标签限制的21 dynamicPercent，原最终HP公式按base*(1+percent)+extra接入；条件子属性事件ID加入条件列表索引，避免同一父内重复源产生相同ID。模型表现记录ownDeadRemove/presentationRendered=false，不宣称实际渲染。
- 共同库存新增source-admitted-with-stack-decay-reference与clock，原Native查询新增截止sourceSequencePath；Q16稀疏跳tick只压缩不变库存更新，与原逐tick等价。新报告保留allLayers/ownDeadRemove派生字段；旧显式updates及旧policy兼容。
- observationMs为执行选项，Generic默认仍39000，UI由既有轴长派生并进入Worker输入key。预览/完整普攻追加使用同一核心与原默认尾窗预计算，最终数值按所选轴长；没有新增持久化字段或项目版本，v18保持。

## 2026-10-21：主角退场动态Stack与Own施加条件

- 角色来源缓存增加runtimeElementDependencies：当前game记录表、Stack枚举、407前置和精确default UID查询边。Collector补真实动态GetElement闭包，生产只增加两主角各63对象，原对象/技能/等级/公式保持，来源缓存不等于运行验收。
- actionLayerBindings.nativeLayerState.runtimeElementCatalog和nativeSpecialStackApplications均为派生合同；source-special-stack journal记录最近Add、比较层数、候选和固定参考随机结果，复用原common-mark/Light。随机补层skillId=0，原类型补层recordPlayerResonance=false；新字段由原报告投影，v18保存结构不变。
- 原elementFilterJournal增加source-own-before-execute-rejected：只覆盖当前原Hero inject-window的Target1/Enemy1且本人接收，在实际BeforeExecute阵营检查拒绝。记录attacker/executor身份、原类型与physicsExecuted=false；不执行Boss位移或宣称碰撞已还原。原复盘增加两张只读表，没有新增前端计算器。

### 共享光与团队追加优化

- SourceLight仅保留一份Player实例/计时，sourceLightHits增加acquisitionActorId，actorId始终是本次实际触发者。951保留初次获取技能（包括0），面板与动作归因按实际触发队员；报告区分两者，计时资格由原5秒更新恢复。
- snapshotRuntimeDefinition沿既有私有WeakSet复用已深冻结配置，可变/浅冻结输入仍独立快照；生命周期和冻结配置只共享定义，运行游标/状态不共享。团队Worker用原prepareDefinitions准备静态定义。
- 私有timelinePrefix扩展到同角色末尾普攻追加；既有切人、Actor与合同参数须相同，其他角色主技能须已结束，观察窗口不能缩短。改早期输入/配置等走原全算。新增输入与全部战斗仍在同一核心重放，没有新的排轴时间表、缩短观察或项目持久化字段，v18不变。

## 2026-10-21：Trigger Zero即时派生和P2消费抑制

- 原automaticSkillCasts消费者接受source-triggered-main-skill-cast-reference，继续兼容旧after-damage合同。Native即时回执为immediateSkillCasts，triggerPhase=zero、causedByOwnEventId绑定实际Own来源；真实重新验证后派生auto-zero动作，沿原semanticActionId合并占轴，派生不写保存，v18保持。
- Zero的HasElementId条件沿原Native存在性查询，条件不通过仍按实际短寿命保留原元素。原报告只增加触发方式与正确的非前台拒绝说明，不增加UI计算规则。
- sourceConsumePacks增加按Actor的suppressedPassiveSkillsByActor，来源为统一未接的第二被动声明；仅明确列出的技能分支可跳过调用，消耗/注入仍走原执行器。报告记录suppressedPassiveSkillId/suppressionPolicy，零库存或施加拒绝不虚构抑制调用。
- 配置等级与拥有等级仍是既有字段；只有原resolveCnSkillConfiguration核实的fallbackLevel=1允许两者不同，有效伤害等级按实际owned/parent选择。没有增加项目字段或另一份等级表。

## 2026-10-21：ElfItem逐帧与自主三值（开发中，未部署）

- Sif召唤来源增加nativeElf描述，数值从当前ElfItem C#常量取得；原Item技能/子弹等级绑定沿原生成器补齐。旧角色非召唤字段和已有子弹对象严格保持；没有项目schema修改，v18不变。
- 原runCnSummonedSkill/runCnCoffinSkillProgram增加incremental选项，直接复用现有反馈会话。Native Item按实际tick推进，finish可接interruptSample记录真实取消时点；Coffin原全算路径保持。
- 只有真实P1创建的Item实例可声明instanceOwnedById.origin；原目标注入与packet注册共同核对所有者和已拥有技能，生成packet.autonomousSource。原三值生成器据此调度actionId=null的自主事件，不制造编辑动作或错误归给E。
- 未知空间分支允许表现action7参加原输出不变性证明，仍检查整个观察窗口的目标/Own/子生成，不默认空间条件通过、不接受仍会改变数值的分支。位置、正常客户端切人销毁与部分触发仍未接，不能据此升级整角成熟度。

## 2026-10-21：召唤目标参考选择、Elf运动和报告恢复

- 用户已明确选择常规默认到位、面向Boss。原参考接口继续使用 `npcCombatFrame.policy=stationary-assumed-arrival-facing-target-reference`；`baseline.npcCombatFrame` 数字1/0沿既有项目transport保存，默认1，明确保存0保持严格点几何。这是共享场景设置，队伍切换角色不改变它；项目仍为v18。
- Elf沿原实体运动接Rotate、固定距离/角度/高度曲线和跟随点复位；`motionReference/motionJournal/finalPose`沿原召唤报告投影，`cameraRotationReference=identity-unobserved-reference`及`geometryObserved=false`保持。HideModel8只有表现记录，不改数值；实际中断会结束当前运动段。
- mode0印记条件包允许当前源真实checkTarget2，Item库存取所有者Player，执行接收者仍保留原实例/目标。158的四次检查不消耗印记，按实际0或不少于3层风选择138/159；伤害沿原目标编译和三值结算。
- 报告新增 `summonedItemSettlements[]`，只汇总已结算delta中匹配独立实例和所有者的自主事件，包含三值合计、次数和首末时点，不新增战斗公式或保存动作。小精灵自主伤害不归入E，不占前台轴。
- 原报告读取支持由真实P1启动记录引用的无actionId Elf实例，以及相应弹体、空间证明和运动。Zero触发验证使用实际Own事件身份，命中触发仍使用hitKey。导入报告只查看，不覆盖项目；`lifecyclePending`在原面板明确显示为切人观察截断，不能当真实消失。

### 本轮实机观察与直接核心性能补充

- 用户已补充小精灵切人立即消失。固定Boss参考增加 `elfOwnerSwitchLifecycle` 声明，`lifecycleEvidence.kind=user-playtest-observation`；匹配本人切出的接受请求，`destructionReason=observed-owner-switch`、`lifecyclePending=false`，沿原Native死亡/施法终止/运动结束路径处理。未声明该观察的其它输入仍保留旧pending，不能将本项观察当普通客户端C#或服务器全路径已还原。
- 已实际覆盖40ms和2800ms切走；后者在镜头锁2760ms结束后、前冲2480..2940ms之内，真实终止运动并取消后两次尚未执行的158检查。3000ms已在前冲结束之后，之前要求该时点有运动中断记录的测试预期错误，诊断记录保留。
- `cnRuntimeDefinitions`来自原Worker的定义准备函数，直接Core与Worker共用静态字段选择。Core扩输入与最终执行现使用同一份准备后的定义；可变输入/状态仍独立，未增加跨请求缓存或哈希门禁，60秒观察不缩短。36.08→19.07秒采样的动作、所有delta、主生命周期、退场和预览逐字段全等。

本批已在原5186原位更新并验收，记录work/cn-team-switch/ELF_MOTION_MODE_ACCEPTANCE.md。报告窄屏自主表只加表内横滚，未更改动作模型、三值公式或保存schema；最终源与原址资源一致，所有整角/全队完成标志继续false。

## 2026-10-21：属性数组与目标刷新顺序（开发中）

- `cnActorPropertyEffects`沿原生概率、公式和属性桶支持同一ChangeProperty元素的无条件属性数组：按当前C#默认项后逐条处理，空条件计数1，仍共享元素叠层、Cover和到期。条件数组／伤害时检查／特殊属性仍明确未接。None默认项只有实际输出为0才记为忽略，不生成属性0修饰项。
- 原属性编译结果的可选 `journal.properties[]` 保留每项index、attributeId、calculateType、valueRaw、源公式求值与显示名。目标状态及原报告分别保留这份投影；原角色/召唤物属性与目标属性面板可展开分项。仅为运行/报告投影，不写入前台动作或项目保存，项目v18与报告schema1保持。
- 目标移除命令现在将`sourceIdentity.sourceSequencePath`更新为真实移除路径，与命令自身路径一致；覆盖刷新或到期不得沿用旧施加路径，提前消掉同帧更早命中应享有的旧效果。通用伤害公式未改。
- 当前C# BattleProperty分支不读取playerProperty；移除这一无关字段造成的拒绝，让898水减防走原统一防御属性3。属性4仍按原ID记录，当前输出公式不另设魔法防御乘区；不将4映射为3。
- 23人同一E→完整普攻→Q复核中，只有男女主角HP3213→3842，其余21人HP、全23人技能/时点/削韧/SP保持。璐璐卡1项伤害pending及其它32自身/16目标唯一来源仍待接，不能据此宣称整角/全角色完成。

本批已在原5186原位更新并实址验收，见work/cn-team-switch/TARGET_PROPERTY_ACCEPTANCE.md。最终三列目标表仅收紧列宽，不改变数据/动作模型；报告的properties为可选运行投影，未增加持久化派生Buff，v18/schema1保持。

## 2026-10-21 冻结帧执行身份与报告投影

程序编译沿既有冻结配置增加运行期owner/执行实体/当前控制参考；自身与direct目标冻结共用原时钟消费者。`effects.freeze`保留实际作用对象与`actorId`、`actionId`、`elementId`、`injectionKind`、忽略全局标志和源序，`effects.freezeAdmissions`记录实际attacker/executor及控制许可。新字段仅属计算和报告投影，项目保存版本仍v18，旧报告缺少这些字段仍可查看。

三个历史参考合同仅更新已观测的新桥输入时点；角色/动作/倍率/来源对象均未替换。弹体尚未反馈同一世界，不将direct接通等同全来源接通。

## 2026-10-21 弹体共享时钟接线（开发候选）

内部弹体执行支持持续advance/drain/finish，自动出生绑定可只建立当前实例而不生成未来更新。主／独立世界返回已执行的弹体结果给原Adapter；普通手工弹体合同仍保留既有路线。自动弹体fixedClock增加明确maxFixedUpdateFrame上下文，区分当前BulletEntity调用的UpdateSkillFrame递延与旧无max的UpdateBullet参考。

冻结报告增加可选sourceEntityId/creatorEntityId和bullet-target注入方式，kind支持bullet自身。原表格显示“弹体命中／弹体”，不建立新页面或保存派生Buff；项目保存v18、报告schema1不变。Native宿主和真实实体销毁相位尚未全接，不将此变化视为全角色完成。

## 2026-10-21 Native Coffin／Elf／Enemy 当前帧投影

Native宿主施法与弹体复用原持续会话和共享弹体运行器。Enemy弹体投影保留nativeEnemyInstanceId／nativeEnemyCastId／rootBulletInstanceId及实际根发射来源；逐帧程序的sourceSequencePath增加Native program子相位。它们只属于运行结果和因果记录，不写入动作草稿或派生Buff。

Native Enemy的直注及弹体冻结请求进入原effects.freeze与freezeAdmissions报告；原召唤物表按实际实体归因显示。西芙莉雅小精灵的切人立即移除标明用户实机观察依据。项目保存v18、报告schema1均不变；没有把Enemy尚待接的完整结算改为已验。

## 2026-10-21 角色技能结束事件与原槽恢复

反馈程序的clockJournal保留当前实际sourceSequencePath；mainSkillLifecycles在确实停止时新增可选stopSourceSequencePath。原Native队列据此产生AfterSkill事件，记录实际skillId、可解析的释放skillSlot和termination，观察边界不生成技能结束。以上均为运行投影，旧报告缺少这些字段仍可读取。

Native驱散器生成的skillIndexResets进入原skillIndexState；单层Cover清理复用原逻辑，支持已绑定的技能替换与属性效果。当前客户端先映射nextSkillId再触发AfterSkill，因此回调不改写同帧已接受的下一技能。项目保存仍v18，报告schema1，没有持久化派生Buff或新增编辑器字段。

## 2026-10-22 目标击破、召唤结算与高星赋节点

原基线新增可选targetToughness，旧存档缺省10000，队伍使用同一全局值。cnWeakBreakReference由同一培养导出器派生当前23基础模板共有217..221，显式标为假想Boss参考；原三值accumulator接受可选advanceState绝对韧性回执，报告可选targetWeakBreak含真实状态转换、恢复点和参考参数，不另建韧性资源。

手填ATK/DEF/HP通过actor.cnReferenceAttributes提供明确创建时属性，Enemy继承仍走原创建属性查询。召唤报告可选referenceDamageIntegrated与damageReadiness只表示当前观察窗的实际目标包已进入最终HP；mechanicsComplete、combatWorldIntegrated及整角标志保持原含义。cast.directDamage保留expectedHitKeys、unsettledHitKeys、实际属性绑定和HP回执。旧报告缺少新投影仍可读，schema1不变。

talentRunes仍使用原数组，允许次数不超过当前阶段来源节点数的重复ID。当前Lua按ipairs逐项累加，第11/12阶段的同ID节点不能去重；原界面把这类节点合并显示点亮数量，普通节点仍复用复选框。保存v18不变，不保存派生击破或召唤结算状态。

原compileCnCounterDispels新增默认false的allowCoverTriggers；仅Specific/AllLayer/Cover目标产生可选内部triggerRemovals回执。Native原消费者同时清除actorSource/beforeSkill/afterDamage监听与对应到期记录，并沿原effects.layers投影记录native-source-listener-dispel；不引入新的项目保存字段或第二套事件引擎。当前Boss不来袭时卡塔露防御动作三值0保留，未把暂缓反击变成自动出伤。

普通Actor混合目标伤后属性通过内部actorDamageListeners交给原HP消费者，Effect保留effectTargetType并区分Self/Target/AllHero。TargetState暴露历史元素读取，仍用原定义、未知依赖和真实效果时间线；不以全窗口结束状态冒充过去。BeforeSkill沿原事件/回调队列，SP复用actor-sp消费者。

队伍编译在瞬态teamInputs增加resolvedSkillId，skillId仍为原公开输入；Boss范围绑定Actor/action/公开输入和该次编译结果，允许合法定弦替换并拒绝他人技能。该字段不改变v18项目保存，报告仍schema1。本批仅源码/核心已验证，未据此宣称当前网页或全角色完成。

上述Actor路由已通过候选与原5186真实网页验证并原位交付。伤后事件ID沿原命名追加listener.order，区分同一命中的多个真实监听；效果名显示实际Self/Target/AllHero属性。以上仍是计算回执及显示投影，不增加保存字段，不改变v18/schema1。完整角色与未处理效果边界保持原义。

None默认属性允许记录当前真实非零输出，但因属性0未注册保持ignored，不生成modifier。properties中的reason为native-none-property-unregistered，原valueRaw／evaluation保留；不把原始输出改成0。该调整是原计算回执语义修复，项目v18、报告schema1保持，旧回执仍可读取。

Native当前到期记录保存真实elementId/targetEntityId，实际到期在原source队列派发AfterLost12；被刷新取代的到期保持跳过。原counter-dispel回执补既有kind/actor/action/time/elementId/elementIds/targetEntityId，表示实际指定来源清除操作。原属性表只根据这些已记录事件追加“来源驱散／到期结束”行，以原属性施加名称作显示标签；不在UI重算Buff、伤害或寿命。属性原始pre投影保持兼容。保存v18、报告schema1不变，本批尚待网页/原址验收。

上述结束回执与显示已完成候选/原5186各8项实际网页验收并原位交付901854B。仅按真实记录作显示，旧报告缺少结束字段继续正常展示原施加记录；没有持久化派生属性状态。整角、所有移除分支与宿主相位仍需分别验收。

共享冷却来源复用现有SourcePlayer引用。Native冷却修改记录actorId为实际接收者，sourceActorId保留施加者；按来源Self先、同一声明Player其余观察英雄后写入原槽位冷却池，不建立新资源。SourcePlayer声明仅在当前参考的所选英雄范围有效，外部单位未据此接入。原报告冷却表显示施加者/对象，旧记录缺sourceActorId按自身显示。源事件投影保留既有causedByHitKey，供与commonMarkHits的真实packet源序关联；不从ID猜时序。保存v18、报告schema1保持，本批尚未部署。

上述阿比链已通过原址9项实际网页流程、真实双人CD/首击反事实和全644格重验并交付902127B。共享CD/回能/完整性仍使用原核心；特殊形态从当前输入桥自动解析，草稿保持公开重击skillId，不持久化内部form4。旧报告可缺新增可选因果/施加者字段。

卡塔露盾增益沿原Player元素事件分发：HasElementId查询实际Player库存，获得OR与失去NOR保留原逻辑，效果目标分清当前前台与全队。Source2 Buff在原控制变化时复制，保留施加者及绝对期限，旧角色实际退场清理原父子和监听。effects.layers可选native-source-element-inherited的fromActorId/inheritType、原护盾lifetimeReference，以及native-owned-property-remove的elementId/targetEntityId；原属性表据真实清理回执显示“来源移除”。这些均为回执投影，项目v18、报告schema1不变，旧记录仍可读。

AfterGet→AllHero冷却效果按每个真实英雄执行stopSharing=true载荷，actorId为冷却接收者、sourceActorId保留施加者，不再把全队效果压成自身或二次共享。battle_info抗性行的elementType为零，元素选择改沿当前CombatNumericalCalculationEnv的51/61基址与元素枚举；通用印记包按实际伤害叶绑定属性，覆盖父技能上下文的旧元素选择。使用原伤害与冷却消费者，不增加第二套公式或保存字段。当前核心已验证，网页/原址验收以专门状态记录为准。

时间轴临时displayFacts增加可选damageHitTimings（实际packet的hitKey/timeMs）；不改变动作、包时点或伤害公式。Worker从最终报告传入observationEndMs，actionCompletions增加可选outsideObservationHitCount/outsideObservationHitKeys/observationEndMs，expectedHitCount及missingHitKeys只对有时点证据的窗内命中计算。真实窗内缺失仍报打断；停止后的尾段尚在窗外时保持unverified，pendingReason为damage-outside-observation-window。旧事实没有时点则保留原身份检查，不猜测或删除未知命中。原报告显示窗外数量，项目v18与报告schema1保持兼容。

忒拉拉计时机制复用原计算器阶段和HP afterApply快照；内部timedActorListeners只保存已编译监听与生命周期，HP仍来自原actorHp累计器。TimeEvent循环按原float32更新/严格阈值执行，Block属性重复施加保留已有实例，不更新原寿命。计时存在性查询沿用原unknown依赖检查。原effects.layers增加可选blocked/hp/maxHp/checks/attempted回执；属性表每实例仅展示首条重复Block，其余回执保留在来源详情，不把尝试次数当属性叠层。

一次TimeEvent零延迟CastSkill沿原自动主技能展开器产生triggerPhase=time的own事件，继续使用causedByOwnEventId和既有派生分组；公开草稿仍保存原重击，不保存硬设内部form。普通重击缺少真实标记时不派生。即时SP支持来源combine4，按当前SpElement.Combine执行incoming载荷，不乘元素层数。伤后/获取/失去的自身Buff注入交回原Buff子图，子项样本和来源/接收者仍由同一Native处理；NPC/外来拥有者不误归源英雄。保存v18和报告schema1不变，当前阶段尚待原址验收。

末音累计消耗接入沿原Native队列、效果时间线和HP/SP消费者。effects.layers增加可选native-accumulated-listener及native-accumulated-consume记录：counted/consumedCount/totalCount/credit、controlledActorId、causedByConsumptionId/consumingActorId/consumingActionId。记录器的actorId与actionId保留实际施加来源，不改记为消费动作；原属性记录保留相同因果字段。BeforeDamage事件投影保留calculationPhase=after-output-before-hp和affectsTriggeringOutput=false，不能回溯当前已计算输出。报告增加累计消耗表及原属性到期展示，仍为同一Workbench。

原NativeFields及定弦导出器支持已核实的Int32 clearTypes枚举数组，并可定向使用当前decoded/characterIds；当前2451868末音三个数组均为空，未臆造切人重置。队伍合并先核对单观察玩家声明的本人/空初态，再沿原团队normalization统一实际Player及前台时序；不持久化本地玩家别名或运行时计数。项目保存仍v18，报告schema1；旧报告缺少新增可选字段仍可打开。完整原址验收状态见MOYIN_GRADE_STATE.md。

夏儿的checkType2（OnCalculateDamage）属性继续使用原battle-property modifier，新增可选calculationCondition={policy:source-target-element-count-on-damage,elementId,maxChangeCount}。仅在当前HP输出检查实际目标元素；初始applied表示元素准入，原报告明确显示“按目标条件生效”，逐击记录native-damage-property-condition保留conditionElementId/count/passed，不将其误算为常驻面板。当前支持的普通独立实例出生快照排除这种计算时临时属性，静态属性复制保持原规则。

cnWeakBreakReference新增可选weakPointElement，来自当前Unity全局配置weakPointInjectElement和当前MMap子图；原培养导出器支持--weak-point-source，在同一sourceSnapshot重导时保留已有验证引用。原韧性时钟额外投影elementTransitions/pointElementActive：破绽随原生表现更新出现、被实际技能标签消费，通用击破增伤仍使用独立状态。消费43/41经原目标属性/固定目标控制免疫消费者施加与到期。原报告将击破状态、破绽存在及逐击条件分开显示。项目v18和报告schema1保持，旧报告缺新增可选字段可继续读取；此处不宣称动态外部监听或真实宿主次序已还原。

姬瑟贝露二弦的BeforeSkill→AfterDamage子监听复用原pending-trigger、native-owner-listener、native-owner-event-trigger及属性／Buff生命周期记录；不增加项目或报告必填字段。有限子监听与可叠层的自身Buff沿原sourceSequencePath、事件计数、持续时间和接收者处理，窗口结束不等于撤销其独立子Buff。项目保存仍v18，报告schema1，既有保存恢复与原工作台可直接消费。

艾妮丝治疗接线增加运行时Own回执的injectionReceiver.kind=all-heroes及真实playerId／actorIds，仅用于当前场景编译，不持久化。原治疗packet／effects.actorHealing增加可选sourceActorId、levelBinding、healingSnapshotPolicy，区分来源、受疗者及即时执行快照；旧报告缺这些字段时按原角色回退显示。原Native事件层新增native-after-heal-event，保留44→17、causedByHitKey／sourceListenerId；最终HP是否封顶不抹去成功执行通知。

AllHero层控制复用原事件的targetEntityId与原属性命令，sourceActorId保留施加者。未处理AllHero载荷为所有真实接收者登记未知依赖；不能把未实现状态查询当0。属性配置上限保持原值，运行时maxStacks表达首次真实注入或已有超上限层数，之后按原生Combine限制新增；配置0默认首层仍存在。保存v18、报告schema1保持，无新必填字段或第二计算器。

诺诺六弦沿原AfterDamage增加可选damageType／damageElementalType、Self／Source和sourceListenerId／admissionCondition因果投影；条件4只读实际伤害包。原Native层数查询可传当前effectTimeline用于HP后属性准入，默认准备路径不变。HP后属性记录标注source-after-hp-property-injection；原运行时时间线真实EXPIRED可补投影为结束行，标注source-effect-runtime-expired-projection，并按实际最后应用序、接收者及源去重。没有按每次注入猜固定结束，也不新增运行时扣血或Buff算法。项目v18／报告schema1保持，旧报告缺可选字段仍可读。

2026-10-23枫糖逻辑追击：修复hero_bundle.py将skillType2一律视作属性组的分类，按当前实际skillId控制查找；旧subSkillId仅保留来源。当前19900842定向补原控制/程序/对象，P2身份排除不变。actionLayerBindings的可选triggeredPassivePrograms/passiveFreezeFeedback只承载当前源程序、逻辑行、帧数和原冻结配置，不进入项目保存。

原程序时钟增加passive-source-frame及passivePlayerLifetime.configuredFrameCount：被动按float预算/原全局maxFixedUpdateFrame更新，停止于frameCount；主技能原Q16/frameCount-1规则保持。当前时点状态查询复用既有前缀截窗，活动被动才调度后续更新，空闲冻结状态仍通过原共享world推进，不保存第二份轴或时钟。

原目标包支持EDamageType6，复用已有real公式与HP路径，不套普通防御/会心乘区。nativePassiveCastId绑定该次实际施放者的passiveOwnedById及真实加载1级，triggerSourceActorId/sourceListenerId/causedByHitKey保留原效果来源。运行时并行追击不插入主动作、不改变主占轴；原报告effects.layers新增可选native-passive-skill-start/stop记录及实际终止/帧数/观察字段，原Dialog按真实HP deltas统计命中。新增native-passive-program-observation-incomplete原因明确表示未覆盖完整观察窗。项目v18、报告schema1不变，无新必填持久化字段。

2026-10-23目标减防：固定Boss编译增加可选elementState.battleLifecycleReference，声明当前固定目标/存活来源/战斗未退出，供sourceDead|ExitBattle清除66的有限场景处理；不持久化、不在未知来源/泛化战斗中默认为真。原Native队列按观察窗边界停止，避免前缀查询执行队友未来P1预载，不移除实际未来事件或重排原许可。

目标Overlying Buff允许真实子注入并继续走原属性/层数/到期算法；原targetElements可选增加effectId/sourceKey及父级移除原因parentRemovalReason，原Dialog用真实应用/移除记录配对显示层数、Cover及到期，保留结束时被清除的两层。旧报告缺effectId时仍按原元素身份回退显示。项目v18/报告schema1保持，无新必填字段或第二伤害公式。

2026-10-23艾妮丝095冻结：消费者按实际Source分支检查插值，配置interpolateFrameCount2因freezeSource=false不执行；目标/creator弹体实际均-1。报告冻结请求增加可选configuredInterpolateFrameCount/interpolateFrameCount，原时钟及曲线不另造。

共享弹体target/own事件新增可选controlSourceSequencePath表示本次真实共享world阶段，原sourceSequencePath保留出生/分支因果。原own绑定器传给Native应用，同帧回调沿用真实阶段；控制读取不再拿旧出生序替代当前阶段，Maple逻辑被动首次更新亦按真实触发阶段选择本帧/下帧。新增字段只用于编译/运行/投影，不进入项目保存。原Dialog显示前台资格拒绝数量，v18/schema1及旧报告兼容保持。

2026-10-23固定目标位移与表现：elementState.displacementReference可选声明entityType=Monster、movementStateApplied=false；只用于既定固定位置参考，不进入项目保存。原目标位移日志增加displacementType/sourceEntityFilter/interruptPriority/movementStateApplied，短前缀的未到期不补null时点移除；Line配置未用KeyFrame数组不再误挡。目标/小玉优化回退路径共用有限target-presentation-source投影，保留presentationKind/presentationRendered=false/executed=false/numericalSideEffects=false及真实来源；仅识别CameraShake0/Flash1，未声明渲染或其它控制Fx。原Dialog沿用报告增加两项说明。项目v18、报告schema1保持，旧报告缺可选字段仍可读。

审计侧action-cultivation-matrix明确历史unknownEffects的实际范围是target-effects-only（旧ownEffects字段不存在），另存真实unhandledActionEffects；这不是生产报告或保存结构变更，不将目标归零冒充自身效果归零。current-first-passive-coverage另外记录23人真实actionEffects/P1预载与其它诊断来源。

2026-10-23艾妮丝自身血量链：原baseline增加可选actorInitialHpPercent（默认100，旧数据未填保持满血），按当前培养/装配的最大HP生成原actorHpBaselines；初始值向下取整、至少1。沿用原工作台全局/各角色baseline保存，v18不新增必填字段。原afterActorHp将真实before/after和已结算hit/source顺序交给有限HP监听；HP不变不发事件，不建立第二HP池。source HP事件日志可选增加beforeHp/causedByActionId，治疗记录可选增加receivedHealingForceRaw。

属性24的calculateType0有限接入原dynamicForce桶：当前源128是固定受治疗值3000，不能与base/extra相加。只扩未标签的受治疗属性，不泛化其它Force形状；显示“固定为30%”。HP/计时监听遵守真实开始/结束源序，Cover重建后不再由旧监听响应，也不让未来预载提前响应。原效果时间线在同帧保留实际ms及明确来源顺序，旧无来源路径命令相对顺序保持；旧owned移除不继承开场初始化豁免标志。

治疗的44/17通知为HP结算后的后续阶段，真实AllHero接收者为同层兄弟执行路径。原治疗表增加可折叠血量条件/周期移除依据，窄屏通过横向滚动查看实际回血/过量。项目v18、报告schema1保持，Player129与独立Fx097仍未接，不因自身HP链接通宣称完整第一被动或角色完成。

2026-10-23全队属性/Buff载荷：原nativePropertyApplications/nativeBuffApplications支持有限直接AllHero逐接收者分发。沿用actorId标识施放者，可选targetEntityId标识实际队友，selfEntityId/sourceEntityId保留规范化施放来源；每位接收者有独立有序sourceSequencePath及准入/子采样。仅接当前证实的元素掩码0/1023和原生属性/Buff形状，未知过滤/子项继续保留未知。

原属性journal可选acquisitionKind为direct-all-hero-property、receiverPolicy为source-direct-own-all-heroes-reference，拒绝的应用也保留targetEntityId。原报告投影可选透传receiverPolicy，实际接收者显示复用原属性表。Buff AfterGet的事件Self明确设为接收者，Source保持施放者；不改属性公式的Self/Source绑定，不新增属性或Buff结算器。以上为运行时/报告可选来源元数据，项目保存v18、报告schema1及旧草稿兼容保持，无新增必填持久化字段。

审计all-hero-current-P1-E-inventory.json仅投影同一644格矩阵中23个零弦P1开启单E，明确保留自身未处理项；全量测试与修正文件复验分别记录，不把目标归零、合并测试覆盖或本批全队属性验收当整角色完成。后续周期SP及零触发仍从原Native事件/资源/技能槽路径接入。

2026-10-23米蒂周期资源：原时间profile新增内部nativeResourceTime标识，仅支持已证实的纯SP/空AND等有限形状，由原Native队列推进一次，不进入HP后处理重复计时。仍使用actor-sp/nativeSpApplications、原等级绑定、概率、SP接收限制和资源池；sourceKey标识164实际子项，监听163另记于sourceTimeTrigger。

原SP包sourceIdentity可选timeTrigger，原ownSpRecovery报告可选sourceActorId/sourceListenerId/timeTrigger（elementId、listenerId、count、elapsedSeconds、effectTargetType、phase、policy）。actorId仍为实际接收者，技能等级为施放来源；原表小字显示来源及次数。全部为可选运行时/报告元数据，无新增必填保存字段，v18/schema1保持，不建第二SP池或资源公式。

依据当前AliveElementSystem的Update先于寿命清理，SP及原HP计时采用phase4的更新子阶段0，原清理子阶段1；保留自然到期当帧，显式Cover/移除仍按真实源序关闭。sourceTimeTrigger.phase=update-before-lifetime-removal。10000ms输入不能借同帧较晚SP更新，10020ms可用已进原池的最后一次回能，属于事件时序修正而非新面板假设。

审计新增全目录6440培养边界及高培养644动作（0..6弦四常规动作单次），当前阶节点选择由原编译器自动加上已完成阶，范围不等于完整连段/全部变体/装配配队或合法零伤。保留首次9次模型被当前源否定的证据，最终只引用miti-periodic-corrected-*。
# 2026-10-23 枫糖基础 Buff 链投影（不变更保存结构）

既有报告 schema 1 的 `effects.sourceDamageEvents` 保留可选 `skillId`、`sourceListenerId`、`triggerElementId`、`acquisitionActionId`，用于区分监听取得时的技能与实际触发命中，均来自原运行时因果数据。既有 `cooldownModifications` 支持原索引元素产生的 `setCurrent` / `useBasePeriod` / 显式 `skillId`，原冷却池直接处理，工作台显示设置剩余冷却或恢复原始冷却。保存 schema v18 不变，沿用原导入、草稿与恢复。
## 2026-10-24 枫糖定弦继承／跨角色追加伤害投影

既有报告schema1的`effects.sourceDamageEvents`新增可选`triggerActorId`、`triggerActionId`、`causedByHitKey`。追加伤害保留原施放者；跨角色触发时用取得监听的原动作承载，触发者／动作另存，既有actor-action身份校验保持。新旧携带者的AllHero监听可以重叠，追加事件ID带监听实例后缀，未合并两条实际伤害或放宽唯一性约束。

原复盘的并行追击表改为本体命中／伤害和直接因果关联的追加次数／伤害分别显示，派生`extraHitCount`／`extraHpDamage`不写入项目保存。保存v18不变。Source基础攻击查询沿现有协议面板读取baseValue（外部基础×(1+外部百分比)+外部固定），不把动态Buff当基础或按接收者攻击反推。详work/cn-team-switch/MAPLE_GRADE_CHAIN_ACCEPTANCE.md。

## 2026-10-24 弹体自身反馈与角色区域投影

现有共享时钟接弹体Hero owner的自身冻结，`injectionKind=bullet-own`与原attacker／executor／source身份来自同一执行链；未另设占轴值。报告schema1既有`effects.layers`可选增加`sourceAreaInstanceId`、`areaGeometryPolicy`、`targetIds`、`checkOrdinal`、`geometryObserved`，仅投影原区域检查与施加记录。原复盘增加角色区域成员表与可横滚来源检查，独立WithoutDelete子项仍显示在原属性表，不改伤害／属性公式或项目保存。

当前角色来源JSON仅补已验证312的ElementParamsUID／refs与真实313对象，并记录runtimeElementDependencies provenance；既有schema-v9保留，当前getter补充另存world-effects schema。保存v18与报告schema1保持，未引入UI专用规则。详work/cn-team-switch/MAPLE_WORLD_EFFECTS_ACCEPTANCE.md。

## 2026-10-24 佩佩形态条件／元素失去投影

原主生命周期增加只读startedAtMs／startSourceSequencePath，前缀与动态轨道查询消费同一实际主Player记录（会话运行中提供open记录），不将未来草稿或独立Player当作本人FSM。原生AfterLost队列内部保留eventTargetActorId，当前Hero-owned路径来自旧Buff的Attacker；事件报告schema1可选增加eventElementId、targetInSkill、logicalStatePolicy、nativeLossPhase，并保留真实来源名称。原复盘新增技能／状态条件表，未满足结果与触发分开；这不是保存结构变更。

共享世界技能槽查询使用原phase1，不提前读取phase4到期；非共享旧路径保持。原横向滚轮漏处理只扩既有同步分支，未添加第二个滚动器或UI计算。保存v18／报告schema1保持；core级别事实与最后小范围前端修复的回归时点在PEPE_MODE_CHAIN_ACCEPTANCE中分别标注。

## 2026-10-24 当前场景受伤监听／owned Force属性投影

原报告schema1的effects.layers新增native-deferred-receive-listener状态记录及可选configuredDurationMs、deferredSkillIds、deferredSustainElementId、executionDeferred。原owner-event表同时显示配置/实际时长与“受伤/反击暂缓”，不写passed=true或捏造反击。监听独立于100ms父，时间与概率取实际来源；非声明场景不全局开放。

113 Force只在已有属性桶扩展；379非零clear通过真实owned、父94覆盖子74且同源自身上下文委托，源clear字段不改，记录sourcePolicy和parentElementId，清理用原ownedChildren。内部函数可选传ownedParent，不改项目保存或新增UI真相。24=受治疗加成、5=MAXHP、113=基础打断优先级，显示依当前属性表；保存v18/报告schema1保持。详LILY_SUMMER_CURRENT_SCENE_ACCEPTANCE。

## 2026-10-24 独立执行身份、全队周期SP与普通队伍连段

内部独立receipt可带independentOwnExecution（ownerActorId、attackerEntityId、executorEntityId、sourceEntityId、creatorEntityId），只由直接Hero程序的实际独立创建上下文生成；静态与共享两条旧编译路径共用解析。原注入目标投影不改。报告schema1的表现事件可保留上述身份和independentInstanceId，097只标明来源/是否前台，不渲染或改数值；SelfSource/Item/嵌套不误认Hero。

AllHero时间触发分别保留source/self为施放者、target/executor为接收Hero，每个接收者独立计数和到期顺序。deleteChildElement例外只覆盖瞬时SP，不开放持续Buff；SP仍走原等级/共享/锁定/上限账本。当前107为常数10次×1；Self/Executor等级公式仅用于身份反事实测试，不是新客户端倍率。

内部teamNormalChain增加source-window-bounded-normal-inputs策略：普通连段使用原normal输入路由、真实skill/form访问集和原maxInputs，资源重复策略保留。普通静态normalSkillIds目录不作为未完整路由的准入表。Worker性能可附normalChainPreviews（prepareInputMs/compileMs/simulateMs/extendedInputPrefix），不写项目保存。

Client.cancel新增可选terminateActive，仅手势clear显式启用，取消自己的active并立即执行最新pending；默认软取消保持。连续普通输入不再重复全轴显示观测，但按原动作顺序合并已有事实，切人/未完成退场/末段照旧。无新前端真相/时序表/HP或SP池；项目schema v18、报告schema1均不变。详AENISS_NATIVE_ACCEPTANCE。

## 2026-10-24 周期回血来源与实例关系

沿用原角色 HP 账本、原生时间队列和 Buff 注入。内部时间配置新增 `nativeBuffTime`，仅接入已核实的无条件自身治疗 Buff 子链；子 Buff 的 `sourceIdentity.ownedTriggerApplicationId` 区分所属触发器应用，结合现有实例记录避免父释放误删同配置的新 Buff。

治疗结果的 `actorHealing[]` 可选增加 `timeTrigger` 与 `parentElementId`，记录周期来源、次数及父 Buff；`levelBinding` 保留实际来源技能等级。原工作台治疗表显示周期次数，新增 `data-heal-element-id` / `data-time-trigger-id` 只用于实际可见行定位。保存格式仍为 v18、结果 schemaVersion 仍为1，没有新增保存字段或第二生命池。验证进度见 `work/cn-team-switch/AENISS_PERIODIC_HEAL_STATE.md`。

同一编译内静态元素来源新增按 `elementConfigId` 分组的索引，保留全部匹配对象及原顺序；层数、未知依赖和同帧事件仍按原逻辑实时读取。索引不进入项目保存或结果合同。优化后的644/280/28、候选/原址各21及动作/生命周期/显示/窗口、四弦完整结果等价对照通过；详 `AENISS_PERIODIC_HEAL_ACCEPTANCE.md`。

## 2026-10-24 Self继承身份与可视化投影

原生继承沿既有事件保存实际inheritType；Self1重绑attacker/executor/self/source/creator至新前台，子元素从其拥有技能取级，未拥有原技能或nativeSkillId0按原生默认1。复制父保留原配置参数，子Parse独立重读；Source2身份保持，所有非None在旧Hero实际退出清理。复制结束仍使用原绝对到期，不新增一套Buff寿命。内部copiedParentParameters只抑制复制父的等级覆盖，不抑制其新子项。

报告schema1已有effects.layers的native-source-element-inherited记录可选带inheritType、attackerEntityId、executorEntityId、sourceEntityId、effectName及expiresAtMs。原报告新增继承来源表，显示时间/效果/从/到/添加者/到期；属性结果仍由同一核心属性桶计算。项目保存v18、结果schema1保持，无新保存字段。候选/原址各13真实流程与四份可视JSON验证，详MITI_Q_BUFF_ACCEPTANCE。

## 2026-10-24 单次分组条件求值内部上下文

内部trackGroupSelection可选createPropertyResolver(context)，同一次同步selector求值惰性建立精确前缀读取器供多个实体操作数复用；下一次selector/frame创建新读取器，原resolveProperty回调兼容路径保留。上下文的receipt/targetEvent/sourceSequence和activeMainPlayer来自原执行器，不进入项目、Worker消息或结果保存，没有跨帧Buff值缓存。项目v18/报告schema1保持。

Ruby真实1014双操作数及下一帧资源0→1测试、原来源组路由等4文件20项过；整14MB结果严格等价。当前只证实计算改善，原5186未构建部署，完整回归/真实网页仍待；详RUBY_CHAIN_PERFORMANCE_STATE。

后续静态索引复用只读取原不可变数据准备器的realm内WeakSet标记，不新增序列化字段或门禁；可变调用仍支持。顿帧和Native注入/层数的sourceKey索引只在已准备资源数组间共享，动态状态保持每次独立；Native相同ID全部来源顺序与原重复key校验不变。8文件58项和280培养通过，完整实际结果对照仍运行，尚未构建部署；保存v18/报告schema1保持。

## 2026-10-24 姬瑟贝露破绽伤后条件

原cnWeakBreakRuntime增加readElementCountAt({elementId,timeMs,sourceSequencePath})，从同一elementTransitions读取Target原始存在性；elementCount继续仅表达可消费active。消费/自然结束置free后，本帧来源动作到LateUpdate参考清理前仍可被existElements条件查到，下一帧消失；保持hostOrderObserved=false。伤后监听及原计算时Target属性条件复用该查询，不新增第二套状态、报告字段或项目持久化字段。

原actorDamage白名单仅增加属性8，271→272继续走原全队属性/独立Add/15秒生命周期与报告投影。项目保存v18、报告schema1和Worker消息结构均不变；默认不暴击参考保持，明确暴击样本只用于因果测试。源码定向27项通过，网页与完整回归尚待，详GISELLE_BREAK_STATE。

## 2026-10-24 Charging输入、持有时长与保存v19（源码待网页验收）

技能动作新增可选chargeDurationMs，非负整数毫秒；缺省/null为自动来源末段。CN运行合同automaticChargingInputs按语义actionId携带durationMs，显式值须20ms网格，界面编辑时对齐。当前非蓄力形态不改变原动作。该字段已贯通draft factory、项目动作映射、拖动/复制所用规范化及JSON/分享/PNG/预设载体，输入缓存key包含它。

2026-10-25补充：Charging4可能用于提前收招，有限程序自身也可能继续执行真正满蓄档。当前实际control/form为有限程序、来源定义包含本体伤害或弹体时，自动模式保留本体执行；纯蓄力或Loop仍按来源末段桥接。报告可选mode=automatic-source-hold、status=source-hold-body及实际stoppedAtMs，不承诺伤害完整性；未选轨道不会因此启用，完整性仍由原命中账本判断。显式时长继续真实松键，不能自动保留伤害。修复分别由阿比f4→f3丢失真实水包/CD、璐璐卡提前停在f2丢失满蓄减防235的反事实回归证明，未改倍率/印记/CD公式；首版误查unhandled中已处理伤害失败，随后已改读当前来源程序并保留失败。

## 2026-10-25 一次Buff计时与元素事件派生

内部nativeBuffTime复用原队列增加nativeOneShot，strict elapsed > interval后释放；实际Buff父子关系用可选sourceBuffParent/ownedBuffApplicationId保存精确应用身份，父释放不误删新实例。只在已验证的有限标记树路径启用拥有子Buff。无来袭场景增加受伤后4的源形监听，实际受击执行仍暂缓，不模拟来袭。

主技能派生新增triggerPhase=event、policy=source-owner-element-event-main-skill-cast-reference、sourceEventId与triggeringElementId。Coexist保持独立监听；存在性走原hasExecutedElement并保留未知依赖检查，零弦没有表内定弦标记定义时不要求凭空补一行。事件请求与Zero/Time/伤后请求共用主技能后继、等级/前台/形态和重验路径，报告解析同步支持time与event的OwnEvent凭据。

effects.layers中的新事件记录可选conditionMode/conditionElementIds，只对新事件施放投影，用于原报告显示需持有/未持有条件标记、实际触发或未满足；监听移除与计时触发也沿原报告可见。草稿v19、Project/报告schema1保持，不新建UI规则或游戏状态。验证详情见KAT_SUMMER_ACCEPTANCE.md。

## 2026-10-25 玩家共享Stack与普通Item队伍接收者

SourcePlayer的已解析常规非光共同Stack复用nativeStackApplications/common-mark；可选receiverPolicy=source-player-common-stack-reference、playerId保留实际玩家身份，gain继续用原Hero/action归属，全队共同池负责容量/衰减/持有/消费。按sourceKey识别常规配置，不按同ID合并异源定义；光追加仍沿既有独立策略。

普通Item在明确本地闭合队伍/静止参考下，可按原触发效果的Self Item/ControllingHero/AllHero/AllyHero映射实际接收者。新队伍应用保留独立ID、接收者顺序、sourceListenerId/causedByHitKey及receiverPolicy=source-summon-after-damage-local-party-reference；出生属性快照和原Item时钟不变。只有真正handled的receipt/source清除重复自身残项；通用Own绑定标签不再豁免未执行召唤的pending，沿用summoned-combat-unimplemented原因。

保存v19、Project/报告schema1保持，无新伤害/印记池或平行工作台。当前验证与已观察边界见PLAYER_ICE_HAN_STATE.md，暂不宣称整角/全角色完成。

持有时长是实际保存语义，旧v18页面无法保留该字段。因此Workbench草稿升v19、storage key为promilia-axis-tool:workbench-draft:v19；保留v18为首个旧键，旧方案读入时未指定时长则自动，旧记录不删除。旧版本通过既有版本检查拒绝v19，避免静默丢参数。通用Project schema1和CN报告schema1保持，以下是可选运行/投影扩展。

原bridge/输入状态机增加Charging4路由；cnTriggeredSkillDerivations增加triggerPhase=charging，仍由同一主技能后继编译器解析等级/形态和语义组，来源由Charging桥验证，不伪造伤害监听。Count Loop只在声明蓄力的实际源程序启用，帧回跳保持世界时间递增；重复起始生成loop occurrence身份，原技能恢复计时命名空间保持。跨活跃注入的ISkillLoopListener.ResetTime尚未接线时明确拒绝，不静默跳过。

报告/时间轴预览增加chargingInputs：mode为automatic-source-final-stage或explicit-duration；status为source-release-resolved、source-release-unresolved、cancelled-before-release，记录实际松开/后继时刻和目标形态。未解析释放进入pendingDamageActions的新charging-source-release-unresolved原因。取消由原完成度投影产生charging-cancelled，轴显示“蓄力取消”，不冒充自然结束或少命中的打断。来源字段/枚举已同步解析器。

42项原生合同/Loop回归、公开入口与旧队伍/Sif24项、界面模型94项分阶段通过；当前版本迁移及更广动作矩阵继续验证，尚未构建/部署本批源码。原5186仍Giselle验收版，详CHARGING_IMPLEMENTATION_STATE。

## 2026-10-25 玩家共享冰与本地队伍召唤回调

璐璐卡Q的SourcePlayer常规Stack复用既有原生印记池，不新增玩家持久化资源或平行计算。内部 `nativeStackApplications`/实际获得事件增加 `playerId` 与 `receiverPolicy=source-player-common-stack-reference`，同时保留原actor/action/UID；同ID异源通过实际assetPath/localId和来源结构区分。消费与衰减仍由原common-mark路径决定。

寒悠悠炸弹的原伤后回调允许明确的闭合本地队伍：按Self、实际当前ControllingHero、完整本地AllHero/AllyHero映射接收者。实际注入保留独立接收者的id与sourceSequencePath、源Hero/Item与executor身份，增加 `sourceListenerId`、`causedByHitKey`、`receiverPolicy=source-summon-after-damage-local-party-reference` 用于因果复核；不把施放者当作切人后的前台。只有确实处理过的源回执才能消除对应未实现诊断。

本批不新增用户输入/保存字段；草稿v19继续兼容原v18，Project/结果报告schema1保持。这里是运行时接线与投影补充，不是新的保存schema。当前验收进度见 `work/cn-team-switch/PLAYER_ICE_HAN_STATE.md`，不能由基础矩阵或局部机制推导整角色完成。

## 2026-10-25 六弦自身伤后、有限松键与周期替换来源

原actorDamage触发器对已闭合来源支持真实计数阈值0，时间间隔仍独立计算。纯Self数值子先由同一工厂确认支持后接入实际HP后回调，未支持的属性子保留原处理路径；红宝石288→408实际为属性8/type1/3000及12秒覆盖，不在UI另外计算暴击。

`chargingInputs`新增派生状态 `source-release-ignored`，只用于显式时长、已观测配置结束的非Loop伤害本体、同一dispatcher确认无活动Charging窗口。保留 `requestedReleaseMs`、实际 `inputTimeMs`、`stoppedAtMs` 和 `reason=no-active-source-window`。无后继请求；循环/观察不足/未解析来源继续原待确认，源切人限制及取消规则保持。原报告显示松开输入与“松开未触发衔接”。

原火周期删除未来包的位置新增 `supersededDamageHits` 来源记录，字段为精确 `hitKey`、原actor/action/target、计划时间/来源序/UID，`reason=source-fire-timer-replaced`，以及 `replacement` 的事件id、actor/action、施加时间/来源序/UID。模拟透传为 `cnSupersededDamageHits`；timeline/full报告共用顶层 `supersededDamageHits`，解析器校验实际动作/施放者与时间。此处没有恢复或新增伤害包。

完整性仅排除核心确证被替换的命中，新增独立 `supersededHitCount`，与条件拒绝、观察窗外和真实漏伤分别记录；`expectedHitCount`为本轴仍有效的来源命中。原报告可见“被后续效果覆盖的周期命中”及因果来源，正常覆盖不再误报动作打断。红宝石三人两种定弦的修正前后各135条deltas及135条snapshots逐字段相同，见 `work/cn-team-switch/dot-replacement-numeric-equivalence.json`，不扩大为全角色等价证明。

本批无保存输入变更，草稿v19/Project1/报告1保持；原Workbench和单一无头核心沿用。最新运行/验收范围见 `work/cn-team-switch/RUBY6_STATE.md`，完整角色及全角色仍未验收。

## 2026-10-25 KeyFrame自身冻结与AllHero反馈来源

原反馈时钟现消费普通Hero Main的KeyFrame Own回执，沿用目标命中数/间隔准入与同一Q16冻结曲线；按原生顺序先目标元素再同一窗口的ToOwn。不借用Hero身份处理尚未绑定的Independent/Item，控制资格拒绝仍记录真实原因。只有确实消费或明确源拒绝的Own回执才增加 `clockHandledFreezeSources`，没有按元素名清诊断。

当前Ruby145将重击主技能结束3360→3500ms、入场5960→6100ms，实际六弦消费首帧2980→3100ms、到期14980→15100ms；不能用总时长差猜每个事件时点。原脚本中的真实Source窗口与时点已按同一核心更新，不改变技能倍率或补造重击伤害。Falan321六弦整组普通输入的许可时点也使用同一时钟。

AllHero CameraShake沿原 `nativeFxApplications` 逐存活本地Hero记录，增加接收者 `targetEntityId` / `executorEntityId`、原施放者 `sourceEntityId` 与 `receiverPolicy=source-direct-own-all-heroes-reference`；事件actor仍为原施放者，前台资格也检查attacker。`native-presentation-source` 保留 `presentationRendered=false` / `numericalSideEffects=false`，原报告增加全队反馈来源表，不能把来源记录当作实际震屏渲染完成。

本批没有保存输入/schema改动，草稿v19/Project1/报告1保持。源引用与阶段验证见 `work/cn-team-switch/RUBY_SELF_FREEZE_REUSE.md`、`ALL_HERO_CAMERA_REUSE.md`、`RUBY_SELF_FREEZE_STATE.md`。角色整体与全角色验收仍未完成。

## 2026-10-25 静止方向输入的普攻CastSkill与直线距离条件

generic来源合同的`automaticActionBridges.scenePolicy=stationary-single-target-assumed-hit`明确允许当前场景的零方向输入。原CastSkill请求在baseOnInput时按当前C#取目标：inputToIndex=true取form4，否则skillId加4/form0；没有显式静止声明仍拒绝。仅该分支追加`inputTargetReference`（零向量与选择方式），固定目标旧请求保持。没有新增玩家方向输入或位移攻击。

`normalContinuations`增加可选kind `source-interrupt-normal-continuation`，使用真实观察到的CastSkill/normal权限窗口并保留来源和已选skill/form。`normal_chain`生成函数同样纳入这些静止边；当前缓存差分候选为Sif1→3、Ruby22→23、Falan11→14最大输入上界，实际输入数量仍由同一核心选择，不是固定塞入这些段数。具体落盘与验收状态见SIF_STANDING_NORMAL_STATE.md。

可证明的恒速、free-space直线弹且无控制器变化，在原position-free movement clock中增加`lineDistanceReference=true`，按原固定步累加`curMoveDistance`并供Normal移动距离条件使用。样本使用`source-free-space-line-distance-reference`、`trajectoryAccepted=false`；运动快照仍position=null/trajectoryPending=true，不能当成实际轨迹或碰撞几何。未知条件、手动谓词覆盖、Track与控制器变更保持原拒绝/未接边界。

本批仅新增内部来源/投影字段，保存输入不变，草稿v19/Project1/报告1保持。原工作台不另建前端/RC/ZIP；整体和全角色验收仍未完成。

追加实际回归修正：已执行的Bullet PlayEffect（actionType7）来源记录增加`kind=native-bullet-presentation-source`、`presentationKind=bullet-effect`、`presentationRendered=false`、`numericalSideEffects=false`。原Coffin/Elf完整性判定仅在实际actionType7和这些明确标记齐全时，将其归为表现待渲染；来源记录仍保留，未知弹体机制不因此放行。Sif E的330条delta、全部状态快照、主技能生命周期及三值与修正前逐字段相同，不能把该诊断误报当成新漏伤。

## 2026-10-25 连续动作的共享SP与结束槽位

内部团队合同的actionLayerBindings.ownSpRecovery.sharingPolicy新增source-player-observed-team-heroes-reference，成员取已有nativeLayerState.sourcePlayer.actorIds。源SP元素只抽一次准入样本；原接收者与共享成员各自按原资源账本封顶。NoShare不扩散，缺玩家/旧single声明/未绑定ShareHalf仍未接，不新增持久化开关。

报告schema1的effects.ownSpRecovery仅对本次普通Own ShareAll可选增加teamSharingReference、sourceActorId、executorActorId、resourceReceiverActorId，保留实际施放者与接收者；不把已有拾取物执行者误写成来源角色。effects.layers可选投影skillSlot，0表示原生未分配槽的真实后继，缺来源不以0填补。旧报告没有字段仍可读。

原CnCombatReportDialog增加共享来源小字、回能来源与技能结束事件的折叠详情。Project1/Draft19及语义动作保存格式不变，未创建平行工作台。源码/验证进度见work/cn-team-switch/CONTINUOUS_SP_SLOT_STATE.md。

## 2026-10-25 owned属性来源离场与普攻Buff治疗（本批已交付）

属性编译内部增加`sourceExitReference`能力参数：仅原生运行时负责实际离场清理时，接纳真实owned Source2父元素的clear74属性子项。`sourceIdentity.clearPolicy=owned-source-field-exit-reference`与`clearSourceActorId`记录真正来源；复用已有`ownedChildren`、`expiryApplications`及接收者元素更新队列，不增加第二属性池。旧夏儿父清除委托不变。

报告schema1的`effects.layers`增加可选事件`kind=native-source-exit-property-clear`，该事件可选投影`clearTrigger`、`sourceActorId`，并保留现有接收者、时点和来源顺序。原属性表显示“来源离场”，不误写成自然到期。Project1/Draft19保存格式不变。

普通Own Buff复用现有治疗样本、`actorHealing`和治疗回调；共存Buff支持改为随`nativeLayerState`启用，避免受其它回血球资源存在与否影响。009普通治疗不套用周期治疗标识，不按编辑名扩成全队。这些均为内部绑定或已有报告字段，不新增用户开关、持久化输入或独立计算核心。本批已完成完整回归和原址网页验收并原位更新；详细范围与未完成主线见`work/cn-team-switch/BUFF_CHILD_STATE.md`。
# 2026-10-25 伤后追击的目标标记条件

当前法兰塔入场监听111001125复用原AfterDamage技能派生，新增内部可选`targetElementConditionIds`和`native-after-damage-skill-condition`层事件（实际目标、判定时点、逐项层数与passed）。数值目标状态仍读原目标元素账本，缺来源/未接入仍拒绝。原复盘的技能派生区同时展示未满足条件的原因。它们属于派生运行报告，不改变项目schema1、Draft19或报告schema1。

客户端闭包导出增加conditionParam1=10的数值元素ID依赖；它不是UObject指针或公式参数。当前补入111001111定义及真实可打断槽[1,2]，不创建任何活跃目标标记，也不改变原有解析值。

## 2026-10-25 纯切人世界与友方V2投影

队伍只有切人输入时仍推进原共享世界/退出图，不引入虚假技能。友方V2使用同版本的源胶囊参考，经实际在场/未离场筛选产生内部`native-v2-friendly-overlap`接收回执，Boss目标元素保持为空。新报告层`native-friendly-overlap`包含真实Actor名单、Box和`bossAdmitted=false`；互斥事件保留双方原生float32截止。`nativeEndTimeSeconds`区别未来有限到期与观察窗外null，Source继承保留截止，Self继承重读新Source拥有技能等级。友方Buff/子属性读取当前技能等级参数表，原报告区域及属性表消费同一结果。

这些字段属于内部合同与派生报告；Project1、Draft19、报告1均保持。本批Hero边界的历史验收不代表全部友方实体或全配队完成；后续Native Enemy接收见下条。

## 2026-10-25 Native Enemy召唤实例接收友方属性

实例局部复用原Target元素状态与EffectRuntimeTimeline，不向Project Actor添加NPC。`native-friendly-overlap`新增`targetEntityInstanceIds`及注册胶囊参考`entityContacts`；原属性表消费同一`native-property-layer-injection`/`native-owned-property-remove`，targetEntityId保持真实实例ID，Owner独立归属。

Native Enemy outcome新增`propertyEffects`，包含同一状态机的journal/commands/pending。出生`state.attributeSnapshot`保持不可变；非快照目标事件与包携带`nativeEnemyPropertyReference`（真实实例、timeMs、sourceSequencePath、当前modifiers），经原`bindCnEnemyDamagePacket`与`resolveCnEnemyAttribute`按已有原生percent/extra桶取值。真实根弹体来源时点/源序/ID保留到`sourceIdentity.projectileOriginTimeMs`/`projectileOriginSequencePath`/`rootBulletInstanceId`，用于区分发射与命中跨界。

互斥Buff的原生截止比较由Hero与局部Target共用；局部状态支持显式实体更新序与销毁清除。实际只接已核的三种友方加攻载荷、当前Native Enemy非快照伤害，Coffin/未核实体与快照时点仍保留明确缺口。以上均为内部运行/派生报告；Project1、Draft19、报告1保持，不新增保存字段。
## 2026-10-26 Coffin友方属性与实际释放时点

当前101014生成源及原Coffin缓存仅新增nativeCoffin.friendlyCollisionSource，保留原字节与字段值，记录当前实际注册Box/父变换及未观测动画姿态。编译出的Coffin请求可带friendlyPlacementReference，保存Self初始/回退、实际数组点与原生半径2迭代的静止平地候选范围；只在所有候选都相交/都分离时确定接触，不虚构NavMesh成功点。

Native Buff/属性仍走现存Item实例targetId与原出生/后续属性计算；receiverElementUpdateOrder绑定世界中实际实例注册次序，不添加项目Actor。实际释放时复用原native-expiry/clearOwned清友方根与子属性，sourcePolicy=source-native-item-release-reference。原死亡技起点destroyedAtMs保持；outcome/召唤派生报告新增releasedAtMs、releaseSourceSequencePath、friendlyPlacementReference，原报告区分开始死亡技与实际退场。Project1/Draft19/报告1版本保持，未新增保存字段。
## 2026-10-26 施法Item对战斗NPC的友方接收（验证中）

召唤编译增加nativeFriendlyItemRequests，将NPC范围查询延迟到原Native源序队列；保留Hero既有路径、真实施法Item/source Owner/Item拥有技能等级。Box与连续Sphere按当前源字段/KF采样，NPC使用真实注册胶囊/Box，棺材候选跨界则native-friendly-placement-result-required，未捏造位置。

NPC治疗在明确无来袭参考下由出生MAXHP满血初始化独立实体HP，调用同一calculateCnHealing和原公式求值，结果并入原actorHealing派生展示，带targetEntityId、nativeEntityKind、sourceInstanceId、hpPolicy、levelBinding、实际/过量等字段；没有项目Actor或保存字段。healingPropertyDefaults从当前完整battle_info取23/24默认，未将动作包的缺省表当作0。全局NPC属性并入原Enemy取值，真实释放/死亡复用同一根清理。新增native-item-friendly-overlap派生源记录及原区域表显示，报告区分NPC接收者。

以上仅内部/派生数据，Project1/Draft19/报告1不变；当前定向83/83、形态/报告70/70及两类NPC×四定弦×两培养16格数值对照已过，完整回归在跑。默认/候选构建与引用检查已过，原址尚未更新，不能以字段存在宣称全实体/整角通过。

同批补查107001的nativeElf.friendlyCollisionSource：当前实际预制体541对象/0失败，无Collider且ModelControl.triggerCallbacks为空，原生InitCollider不会给Item补默认胶囊。元数据以source-registered-prefab-empty-reference记录0个注册碰撞体及实际资源来源；原Box/Sphere查询对此返回明确不接触，缺少来源的实体仍拒绝。原始提取内容未改，生成源和原合并源保留旧字段/字节，prepare-sif可复用相同来源回执。该字段仍是内部来源描述，不是项目保存字段。

3892项首轮完整在该分支发现前通过，保留为before-elf；真实切入西芙莉雅曾报范围来源错误，修复后Hero接收7次治疗/Elf0次、E后Elf59命中3264伤害。相关五文件66/66、最终候选/原址各33/33及各26来源/8图、最终完整565文件3895/3895均通过，包含新增三例及NPC报告JSON往返读取断言。原址首轮30过/1浏览器ERR_NO_BUFFER_SPACE/2未跑保留，新浏览器按同源码/输入/超时完整通过，未推断其底层原因。

公开CLI仅把同一生产报告与核心纳入已有临时bundle，修复Node启动解析；实际序列化三人/双人合同与原API的命中、治疗、属性和来源逐字段相同，新临时bundle残留0，不新增持久格式或第二套计算。原5186/进程保持、12HTTP资产等候选。本批完整索引见FRIENDLY_ITEM_ACCEPTANCE.md及friendly-item-verification.json。所有新字段仍是内部来源/派生报告，Project1/Draft19/报告1不变，全角色目标继续。

## 2026-10-26 目标计时伤害的内部来源与报告派生

目标元素运行状态新增可选timeRuntime，复用共用原生loop clock与原目标元素覆盖、寿命及源序清理。有限、无条件、受支持目标的真实damage子元素按源序重新准入并走现存包结算，不存入Project/Draft。

sourceIdentity.sourceTimeTrigger及target-time-damage-packet journal保留父/子元素、sourceListenerId、hitKey、原actionId/actorId、触发次数/上限、elapsedSeconds及技能等级来源。report.effects.targetTimeHits为可选派生数组：用该hitKey连接真实enemyHpDamage、enemyToughnessDamage、selfEnergyChange，并由结算前后HP生成appliedHpDamage。父结束仍读取原effects.targetElements中的target-element-remove，而非独立计时数据真相。

原CnCombatReportDialog展示上述派生行及结束时点。Project1/Draft19/报告1不变，保存动作不新增字段。当前相关80/80及候选7/7通过，原址验收和完整回归状态见TARGET_TIME_DAMAGE_STATE.md，不能以新增字段宣称整角或全角色完成。

## 2026-10-26 未来护盾事件的短观察范围

createCnCombatTimelinePreview对原合同shieldEvents建立本次观察范围的临时副本：合法整数时间超过当前scenario.time.durationMs的事件留在原合同，供后续更长前缀及最终结算使用，不在早期预览生效。非法时间仍交原校验；最终createCnCombatTimelineAdapter保持完整事件的范围/身份/源序校验。只修原合同内部观察流程，Project1/Draft19/报告1不变，不新增网页盾编辑字段。

实际Pepe整轴、严格最终越界与预览数值测试最终23/23；同一API参考盾四类路径及越界拒绝通过。完整566/3899在本六行修复前通过，后续原位候选/原址进度见FUTURE_SHIELD_PREVIEW_STATE.md，不能把参考合成敌方盾称作当前Boss实机盾。

## 2026-10-26 纯输入控制结束的派生分类

mainSkillLifecycle绑定在源控制引用完整、无damageLeaf、单player且程序只有一个明确全长None/Interrupt输入桥时附可选sourceControlOnly=true。该描述随原mainSkillLifecycles传递，不按角色ID、粗提取runtimeReady或所有0伤动作判定。

原actionCompletions在匹配源事实0命中、实际0命中、真实输入/切人停止且无pending时保留既有complete-follow-through状态，并附completionKind=source-control-ended；缺事实、错形态、有真实载荷或pending保留原判定。原时间轴仅把该派生类型显示为“控制结束”，保留标准动作名和真实占轴。Project1/Draft19/报告1不变，无持久化字段或新动作语义。

当前真实0/6弦红例2已修、最终六文件45/45通过，默认/候选/引用检查通过；新增网页0/6弦×桌面/390四条与旧七条正在候选验收，尚未部署该分类，见PEPE_CONTROL_END_STATE.md。不能以源标记或0伤推广为其它Buff/召唤准备动作完成。

## 2026-10-26 当前世界时间缩放（工作树部分接线，未部署）

新增当前CIL规则的cnWorldTimeScale：优先桶/最新匹配、per-entity过滤、缓存global localScale、TimeManager.localTime、忽略集合及结束残余曲线。原生MyCurve仍用cnNativeCurve的Q16采样。源操作须有实际executionAllowed，观察结束不伪造行为终止。

Owner与Target的局部updateClock可带localTimeScaleAt/localTimeAt函数，当前只在运行时克隆binding内使用，不写输入合同或保存。寿命引用可附elementTimeScalePolicy；原生触发上下文可附elementTimeSeconds以对应TimeManager.localTime。programRuns.worldTimeScale只保存纯数据来源/scale变化，scope明确实体/弹体/召唤等尚待联通，尚未投影为新前端效果。

实际双Q周期SP红例及切人+Q目标四追击红例已修；65相关/22前缀/9最新各阶段过且有重叠，不合并数量。Project1/Draft19/report1保持，未构建/重编API/部署该时钟，不宣称完整世界时钟或全角色验收。当前状态以CULL_WORLD_CLOCK_STATE.md新顶为准。

## 2026-10-26 世界时钟后续接线与原报告投影（候选验收中）

同一cnWorldTimeScaleSession已用于实时共享动作/独立尾段/弹体和后续元素重放；Freeze使用上一提交的localDelta，弹体/Item播放器使用真实camp/type因子，shooter只读SkillOwner global因子，普通技能CD保持raw delta。Native Item/Enemy/被动反馈世界复用完成态时钟。CommonSummonAgent的float32剩余寿命与Item施放时钟分开；观察窗后的单位delta续算只作参考，summonLifetimeReference.expiresAtMs=null不冒充实际退场。

原公共印记Q16衰减、火周期、光再装填、击破恢复/结束期、原技能槽位持续时间和互斥Buff剩余寿命接同一参考。新的寿命引用可含nativeStartedAtMs；互斥比较使用查询时刻的localTime+(total-duration)，仍遵守当前来源动作先于元素的参考顺序，宿主真实相位未验证。

原simulateScenario结果增加纯数据worldTimeScale，再由cnHeadlessResultReport投影policy/sourceSnapshotId/sources/localScaleChanges/connectedTimeDomains/cooldownPolicy/hostOrderObserved；parseCnHeadlessReport拒绝无对应动作的来源、无效倍率和越界时点。原CnCombatReportDialog显示这些来源与倍率，无新页面。运行时clock callbacks未进入报告/保存，Project1、Draft19、report1保持。

本阶段最终五文件64/64相关通过，含真实报告结构克隆、JSON往返和伪造来源拒绝；此前各阶段测试数量有重叠。默认与同一候选正在构建，新8条原工作台拖入/组移/缩放/保存恢复仅--list确认，尚未运行；完整回归、原址更新与网页验收尚未完成。继续以CULL_WORLD_CLOCK_STATE.md顶为当前状态。

## 2026-10-26 世界时钟最终交付

RecoveryBall 另接 Item 扫描时间、cached localDelta 召唤寿命、Q16 实体死亡阶段时间；只保存纯数据 clockPolicy。召唤生命周期可附 summonLifetimeReference，观察窗后预测续算不冒充实际到期。队伍 planningAdapter.actionPresentations 合并原角色展示元数据，原报告以标准动作名为主、风味名小字并显示作用对象；同一动作的两条阵营过滤不会再看起来像重复施放。

时间戳断言按当前客户端的原生时钟校准，原技能时间、事件量、归属、置零对照与 SP 资格保留；没有通过改回原始时间掩盖失败。568文件3928项分批覆盖、候选／原址各21流程和各21源、20代表图、HTTP124资源已验收并原位更新5186。Project1／Draft19／report1不变，完整角色／全角色标记仍false，详细边界见CULL_WORLD_CLOCK_ACCEPTANCE.md。

## 2026-10-26 公开普攻纯控制起手的短按派生

沿现有 `generationBatch.source=cn-normal-input-chain` 识别公开普攻宏；高级单次输入保持 Down。新增运行合同 `normalInputGestures`（policy、sourceSnapshotId、stepMs、inputs.actionId），仅对来源严格识别的纯控制起手补一次合同采样后松开的参考。实际技能槽、输入门槛、许可、冷却、等级、形态和后继均由原编译器决定。

内部主技能派生增加 `triggerPhase=input-press`，与伤害监听和 Charging 分开校验，继续共用原语义动作组。报告可选派生数组 `normalInputGestures` 记录成功 Press 的 actionId、pressActionId、actorId、skillId、formIndex、timeMs、stepMs 与 Down/Press/Charging 事件；它不是完整物理键盘日志。原报告和时间轴均消费相同投影，读取端校验实际动作引用与事件序列，旧报告缺此字段仍可读取。

Project 1、Draft 19、报告 1 保持；不新增保存字段，不保存运行回调。既有公开批次重新编译时获得完整短按，高级单次输入及显式 H 的历史语义保持。原唯一开发 API 路径和 53 个已有导出保持。验收进度见 `work/cn-team-switch/PEPE_NORMAL_TAP_STATE.md`，本条不代表原址已部署或全角色完成。

## 2026-10-26 完整短按连段与独立输入意图

修正首击阶段的批次耦合：新增可选保存字段 `normalInputMode: tap | down`，在 Workbench Draft、Project SkillAction、复制与片段/文件往返中保留。当前代码兼容读取旧 CN 普攻批次并迁移为 tap；原高级单次输入缺省仍为 Down。输入意图与分组拆开，复制清除 generationBatch 后仍保持同一含义。Project1/Draft19/报告1保持，字段是可选扩展；不声明旧代码能理解新输入意图。

佩佩 E 模式后续普攻按真实 Heavy Cast 窗口进入42/form1至3，再零持续释放到02/03/04，继续复用原技能桥接与Charging。Down被拒绝时只记输入回执，语义动作块从实际Press开始，无空技能。`normalPressContinuations`是从同一适配器的私有槽状态派生的纯DTO；函数不进入报告或保存。

实际控制42/form1表示连段第二阶段，显示采用末端普攻的来源序号，避免误标强化。三个提前衔接动作按完整伤害判为完整出伤，保留真实主技能停止与目标追击来源。当前进度见PEPE_NORMAL_TAP_STATE.md；此前570/3941分批只对应首击阶段，当前四段另有定向验证，不沿用为新整仓通过。

本批完整四段已按PEPE_NORMAL_CHAIN_ACCEPTANCE.md原址验收。当前字段往返、同源计算与网页流程通过，完整整仓标记仍false；发布预算不放宽。

## 2026-10-27 KeyFrame Own治疗与Self ATK

原治疗准入扩当前KeyFrame命中Own列表，由实际回执决定自身注入次数和源序。healing packet内部formulaOperandPolicy从仅称MAXHP改为source-owner-properties-at-immediate-execution，允许已核Self ATK与原MAXHP；攻击力读当帧同一属性/Buff，不保存派生倍率或回调。

既有effects.actorHealing、deltas及HP快照容纳新增真实治疗，没有新增保存/报告字段，Project1/Draft19/报告1保持。忒拉拉16次治疗、切人停止、生命阈值反馈及新Worker JSON重放已按TERARA_HEAVY_HEAL_ACCEPTANCE.md原址验收；不是整角色或全名录完成。

## 2026-10-27 派生Charging的语义输入起点与所选分支

已有chargeDurationMs保存语义保持。原chargingInputs报告可选增加semanticActionId、semanticInputStartMs，连接实际派生Charging播放器和公开输入起点；读取端核同一演员/动作与起点，避免从派生时刻重新计算持有时长。没有新增Project/Draft字段或保存运行回调。

显示事实的source可为executed-charging-release-source-prefix，其命中期望来自实际所选分支的原packets，包含此前已发出的尾段，不按时间简单裁切。actionCompletions可选completionKind=source-charging-release只用于已确认衔接且完整执行的prefix；真实漏包、未知和pending仍保留。取消通过semanticActionId传给公开输入。

报告按既有已完整结束的triggeredSkillGroups显示根行完整衔接，内部停止原因与帧/时点保留。Project1/Draft19/报告1保持。新Worker完整JSON、原工作台时长编辑/保存恢复按TERARA_RELEASE_ACCEPTANCE.md验收，仍不是全角色完成。

# 2026-10-27 姬瑟贝露自动后继与已弃用目标属性

报告schema仍1、项目保存版本及chargeDurationMs不变。chargingInputs的既有source-release-ignored新增reason=source-followup-started-before-release，以及sourceFollowupActionId/sourceFollowupStartedAtMs：记录同语义组自动后继在松手前已开始的真实身份/时点，不冒充松手施法。解析器验证同角色、同组和时序；旧no-active-source-window记录保持兼容。原报告显示“已自动衔接”及真实开始时间，真正取消仍显示“蓄力取消”；对实际保留至自然结束的本体，主技能结束表另显示“留场结束，松手取消”。

cnBattlePropertyDisplay的203新增obsolete/sourceAttributeName元数据，来自当前battle_info.isObsolete与WDM_MAGIC，客户端中文“-”改用枚举语义显示“旧魔法削韧倍率（已弃用）”。原属性层接受203状态，283复用条件/叠层/到期；当前削韧仍读202，不恢复203数值乘区。来源见work/cn-team-switch/GISELLE_OBSOLETE_PROPERTY_SOURCE.md；已沿原工作台原位交付，候选/原址独立各20通过，范围与边界见GISELLE_HEAVY_FORMS_ACCEPTANCE.md。

# 2026-10-28 动作完成事实区分程序命中与即时条件附伤

运行展示事实新增可选damageHitScope=source-program-with-contextual-after-damage、programDamageHitKeys、contextualDamageHitKeys。原damageHitKeys和damageHitTimings继续保留前缀参考的全部HP包。只有明确triggerElementId/causedByHitKey且与已记录原因命中同刻的即时附伤，以及同刻触发的光持有附伤单列；延时/周期、主动印记消耗、主控和并行程序本体仍是程序必出。不能按ID字符串含after-damage过滤，也不能把未知原因时间默认成即时。

带有效新分类的actionCompletions中，expectedHitCount/observedHitCount比较程序必出；referenceHitCount记录原前缀全部参考，totalObservedHitCount记录实际全部HP包，contextualReferenceHitCount/contextualObservedHitCount记录即时条件附伤。实际伤害、事件ID、Buff与时间轴时点不变；原数据仍可查看，不能将完成标记当全角色数值/机制验收。旧事实无分类继续原严格比较；非法分类、源失配和pending不据此放行。

这些字段只在计算/展示投影生成，不进入项目持久化，不改变保存版本或报告schema1。来源与真实失败见work/cn-team-switch/MAPLE_NORMAL_COMPLETION_REUSE.md；源码与原页验收结果以对应STATE/ACCEPTANCE为准，文档本身不代表已部署。

# 2026-10-28 小玉Q通用入口周期回能与清理回执

cnCharacterSourceInput的通用合同补已有bondTimers政策stationary-unscaled-reference、stepMs=20，队伍合并沿原入口。使用现有216四弦条件和217每次直接3SP，不增加第二套周期算法；0～3弦仍不触发，单人/队伍四弦在10秒爆发内10次、合计30SP。该时钟仍为明确的网格参考，不冒充实机宿主采样。

compileCnBuffSkillIndices内部新增dispelReceipts，记录实际Self129清理的eventId/index/sourceKey/actorId/timeMs/removedApplicationId，无旧实例时后者为null。Adapter在原CounterDispel源校验后，且automaticBuffSkillIndices=true时，仅按该回执过滤同一目标的重复未接诊断，不扩大通用Block支持，不改变实际清理/HP/削韧/时点。其它目标或未绑定处理器继续保留诊断。

没有新增项目持久化字段，Project/Draft及报告schema1保持。新增回能沿现有包/结算快照和effects.bond计时记录显示；内部清理回执不增加新的前端流程。当前源码及相关71项分轮检查已过，API/网页交付以work/cn-team-switch/XIAOYU_Q_TIMER_RECONNECT_STATE.md最新状态为准，本文不代表已发布。

# 2026-10-28 独立英雄弹体的原生持有者引用

prepareCnIndependentRun复用现有heroOwnerId，新增内部bulletOwnerReference：policy=native-independent-bullet-owner-reference、instanceId、ownerActorId。只有已由直接Hero创建的实例生成；共享/单动作编译路径在spawns携带可选independentBulletOwner。此引用与仅供空间的independentOwnerFrame分开，不更改独立程序Own Self的执行者。

bindCnBulletBirths仅在该政策、实例和原actor匹配时，按当前AliveData.SetOwner的独立持有者展开规则使用既有main-hero-owner；后继仍须继承已确定的原政策。缺失/错实例/错actor、Item/NPC/未明确嵌套继续未知。Bullet Own创建者仍由既有bulletInstanceId保留，来源关联不替代执行者。

米蒂Q的两次250在2520ms沿原通用库存进入0→1→2；允许的镜头跳过分支中主Q在2000ms停止后，仍给原米蒂而非当前队友。默认镜头限制保留。Project/Draft和报告schema1不变，不新增前端页面或另一套印记算法；交付状态见MITI_Q_BULLET_OWN_STATE.md。

# 2026-10-28 艾妮丝静止Line转Track的来源绑定

resolveCnStaticShooterPose沿既有固定角色坐标参考增加源偏航，并接入初始零速Line、后续均为SkillTarget Track的明确配置。复用原targetPoint、bulletPoses和移动时钟字段；所有9类新增匹配弹体当前均属艾妮丝。不是新增用户距离选择或真实Boss碰撞模型。

createCnBulletMovementClock容纳已绑定目标的初始自由空间Line；ChangeMoveType按当前原生方法把当前position作为新bornPosition，再重建移动控制器，避免回到最初出生点。Project/Draft与报告schema不变，已有工作台来源面板直接显示新姿态。源码相关12文件68项已过，七弦Q后三连每次12发姿态与0轨迹残项；一弦完整数值/效果/动作控制与修前严格同。Player129仍未接，交付以AENISS_NORMAL_TRAJECTORY_STATE.md为准。
# 2026-10-28 重击非零速度与曲线Line的来源位姿

cnBulletShootClock.resolveCnStaticShooterPose的原Line→Track来源过滤补充已有的非零常速／曲线速度；继续复用原bulletPoses、targetPoint、sourcePoseReference和移动时钟字段，不增加Project／Draft／报告schema字段。当前23角色直接发射器净新增小玉H0/H1四发射点和兰香子H一个发射点，完整命中／伤害／Buff／资源／时点均保持。

兰香子首发之后的三个101014033子弹仍有原轨迹／表现诊断，不能因首发已绑定而清掉。原工作台无需新页面即可显示来源，原PID和存档保持；验收见work/cn-team-switch/LAN_HEAVY_TRAJECTORY_ACCEPTANCE.md。

独立验收工具probe-team-normal-roster增加coreReference.bytes／modifiedAt／loadedAt作为输出阶段记录，避免同一路径API原位更新后把历史矩阵错写成新版本；它不进入产品存档，也不构成新哈希门禁。
# 2026-10-28 父弹Sector出生与移动切换的附加投影

原createCnBulletReferenceBinding继续从完整ConfigBullet补移动参数，只新增内部initialRotation三个原生字段用于判定可复用的初始Line旋转。bindCnBulletBirths保留源发射Euler，既有分裂请求新增可选parentShootFrame（父实例/actor/action/时间/快照/curPos/上次Transform/初始Euler/锁目标）。仅在明确不变Line参考中生成，不补未知追踪旋转。

sourcePoseReference对这类子弹增加emitterOwner.kind=bullet与movementOwnerFrame，仍由同一来源姿态解析器、出生校验和移动器消费；None与SkillTarget均按实际锁目标处理，丢失目标后的shooterOffset用原拥有者矩阵变换。World固定帧内区分移动前的上次LateUpdate位置与本次curPos，避免技能目标逆变换错用同一个位置。

报告schema1增加可选bulletMovementChanges，投影目标/移动类型、切换速度、trajectoryPending及referenceState，不复制整条曲线配置；原来源面板以moves读取，旧报告缺字段按空数组显示。Project/Draft与保存版本不变，无新编辑器或第二伤害核心。验收见work/cn-team-switch/LAN_CHILD_ACCEPTANCE.md。
# 2026-10-28 HP条件的受击回执路由

沿原observeHp入口保留HP快照更新给周期条件，但匹配事件4的HP条件监听必须额外收到packet.afterReceiveDamage.emitted=true、原生时钟与结算后源顺序；回血/普通HP变化不替代4，无回执拒绝，同HP的真实受击不再被跳过。同帧顺序检查复用原受击反应守卫，避免状态反应跨过下一包。

新journal.kind为native-owner-receive-damage-trigger，显式eventType4；属性获得acquisitionKind为source-after-receive-damage-property。历史hpEvent内部字段名未改，含义是“受击后检查HP条件”，并非事件13；旧native-owner-hp-trigger只在报告兼容读取。报告schema和Project/Draft保存版本不变，原来源面板说明同步纠正。

当前来源枚举4/13/17和真实调用者由当前DLL核实；Player仍独立，不增加Hero别名或默认PlayerHP。验收及与历史断言差异见work/cn-team-switch/AENISS_RECEIVE_EVENT_ACCEPTANCE.md。

# 2026-10-28 第一被动的独立Player监听注册

compileCnPassiveStartup接现有nativeLayerState.sourcePlayer声明，将真实target15注入沿playerOwn路由；层绑定增加内部nativePlayerTriggerApplications，复用原监听表和同源替换。source-player-trigger仅在明确静止不受击参考下注册真实129配置；触发条件和PlayerHP没有用Hero替代，执行仍暂缓。

报告schema1增加可选playerReceiveListeners，来自已有原始层日志，含独立playerId/targetEntityId、eventType4、注册时间、conditionEvaluationDeferred与executionDeferred。原报告组件显示独立接收者和执行边界，并排除将其放入Hero事件表。Project/Draft/存档版本不变；旧报告无字段时不显示。验收见work/cn-team-switch/PLAYER_RECEIVE_BINDING_ACCEPTANCE.md。

# 2026-10-29 队伍公共装配目录、分级profile与Item事件

队伍组合保留同一来源nativeLoadoutCatalog，避免按skillId合并配置表等级行；automaticLoadoutElements的gradeSkills使用skillEntryId/entryRowId/skillId/level/subSkillId，sets包含setId/pieces/level身份。绑定沿已有source-actions-damage-and-player-switch与真实受控2/3人状态，不创建平行团队核心。

自动装备器接当前nativeSkillBindings，在既有Item实例身份/技能等级校验基础上识别actionId=null的自主Item输出。伤前/伤后继续转给owner，条件标签取实际Item控制器，保持原HP结算顺序；不以生成它的Hero动作代替。报告equipment事件增加可选damageSkillId/skillTags，与装备自身skillId区分。

报告schema1的loadoutLifecycle补已有targetId/targetKind/ownership/modifiers/sourceIdentity/appliedToCalculators，activeLoadoutEffects补sourceActorId。原表格新增来源和受益者列，常驻行按effectId+targetId分键；旧summary选择器保持唯一。Project/Draft/存档版本及用户装配字段不变。当前验收入口为work/cn-team-switch/TEAM_LOADOUT_ACCEPTANCE.md，原址复验终态见final-health。

# 2026-10-29 队伍受控上下文与装备常驻预载

inspect/create角色接口增加仅内部使用的actorContext，队伍准备传已有CN_CONTROLLED_HERO_ACTION_POLICY至培养解析。单人未声明控制仍按原限制；最终仍验证实际队伍窗口与native切人回执。该上下文不进入用户保存字段，不改装备profile flags或伪造单人切人状态。

自动装备常驻初始化复用原time0预载声明，sourceActionId为null、sourcePolicy为preloaded-source-declared-reference；装备运行器只为这种真实已激活profile允许无动作初始化。prefix和idle不再要求虚构首次攻击，原显式带动作初始化仍兼容。报告沿用现有lifecycle/actionId/sourceIdentity字段，Project/Draft/schema不升级。完整范围与原址状态见CONTROLLED_LOADOUT_ACCEPTANCE.md及controlled-loadout-preload-final-health.json。

## 2026-10-29 可选普通暴击参考与派生结果

现有cnPlanningReferenceBaseline及逐角色覆盖增加可选ordinaryCritical（0默认不暴击参考/1来源属性逐命中采样）与ordinaryCriticalSeed（uint32，默认12345）；种子按全局共享设置传给各角色，模式保留逐角色选择。沿原语义配置历史/导入导出/localStorage保存，旧草稿缺省兼容，不升级保存schema。采样按种子和实际hitKey复现，不声明客户端随机流。

原运行时包增加可选ordinaryCriticalSample、ordinaryCriticalChanceRaw、ordinaryCriticalDamageRaw，均为来源面板派生，不写玩家动作；Hero与实际Enemy分别按自己的属性读取。事件25允许before-critical-multiplier阶段及真实criticalOutcome，只在普通实际暴击分支自动派发；1/2仍原有阶段。报告增加可选ordinaryCriticalHits逐命中诊断，包含actorId、实际receiverEntityId、种子/样本/概率、判定、25分发及Q16读取的暴伤前后；非暴击不使用该暴伤倍率。独立快照不被当前Owner新增Buff反写。

cnPlanningLoadoutEffects仅重投影当前已实现25能力，保留盘上230来源元数据及既有245内容复用；set9错误调试名改为暴伤，原文sourceDebugName保留。其它未接条件和生命周期原因继续存在，不将supported与automaticSupported混用。详情见work/cn-team-switch/ORDINARY_CRITICAL_ACCEPTANCE.md。

## 2026-10-29 事件计数能力投影及旧单人时钟

cnPlanningLoadoutEffects按TriggerCounter的实际触发类型区分计数：事件规则的sourceFrequency非0不再自动列为finite，仍保留真实counterLimit、事件、属性及其它未接原因。当前五灵子25等级的automatic/controlled能力已投影；源元数据与当前245内容复用方式不变，无新增用户存档字段。

旧createCnPlanningCalculationInput在现有合同字段skillIndexTimers缺省时补同一20ms来源参考；技能索引退场只排除显式null的外部未建模Actor，未知非空身份仍被校验。没有新增Actor、伪造切人输入或绕过真正退场回执。角色Player监听断言更新与存档格式无关；P2统一未接保持。详情见work/cn-team-switch/TRIGGER_FREQUENCY_ACCEPTANCE.md。

## 2026-10-29 派生治疗事件与真实效果显示

现有native-after-heal-event增加派生elementSource、nativeSkillId、healerEntityId/kind、healingReceiverKind；沿真实准入后44流驱动原装备状态机，Map只在同一运行时内消费，不写存档、不跨UI传函数。回复球保留actual ownSkillId，原生目标释放增加派生事件并使绑定在该实例上的装备Buff移除；清理不计为新治疗或条件触发。

原报告equipment诊断包含实际治疗实体、技能/标签、接收者，lifecycle sourceIdentity可带nativeTargetReleasedAtMs；原始effectName仍保留。旧工作台按同一报告的真实modifier与effectReference显示友好名称/数值，active效果从已有生命周期取绑定值，不增加另一套计算。来源满血HP声明移出回复球专用条件，已有actorHpBaselines字段服务所有通用手动参考；无存档schema升级。

Worker仅在来源对象或培养/装配定义有无变化时切到匹配上下文，解决既有冷上下文缺目录；没有新增缓存架构、哈希门禁或第二计算核心。详情见work/cn-team-switch/AFTER_HEAL_ACCEPTANCE.md。

## 2026-10-29 伤害前相位与装备目标条件（已原位验收）

装备事件的派生报告增加targetElementChecks数组，记录elementId、targetId、count、passed。自动事件从原TargetElementState及WeakBreak状态读取实际命中目标在该时点的元素；显式参考事件列表接口保留，未知目标状态继续报错。查询委托仅在无头运行时传递，不进入project或存档。

事件1的calculationPhase现为before-output，原生和六弦记录的affectsTriggeringOutput反映该生效时机，实际准入仍看passed/admitted。参考packet内部相位分别容纳原生1、六弦1、装备1及25；基础式、削韧、SP在各自原生阶段读取原EffectTimeline。25仍位于基础式之后、暴伤倍率之前。旧无来源序号且无同帧歧义的合法输入保持，无Source签名或Hash门禁。

报告在原工作台按实际事件显示目标0/1层和结果，多个装备来源采用不同的行身份；六弦说明同步为触发当次参与会心判定。当前装备能力投影保留原来源元数据，仅更新已接入的目标账本能力，其它属性/有限生命周期等原因不清除。project保存schema和原动作、批次、撤销、保存恢复格式均未改变。验收接续见work/cn-team-switch/BEFORE_DAMAGE_ORDER_STATE.md。

## 2026-10-29 SkillInfo与削韧装配：派生字段及显示

沿原核心增加resolveCnNativeSkillInfo，使用实际包skillId（包含0）；完整skillTagsByControlId的已注册空列表与null SkillInfo区分，部分skillLogicRows缺失实际非零技能仍报来源未闭合。装备damageSkillId/skillTags字段形状不变，语义改为伤害包实际身份，缺省旧包才使用已绑定controlId，不把0当缺省或借UI动作名。

编译后weakness.nativeSkillInfoBinding包含skillId/hasSkillInfo/skillTags，派生calculationTrace增加source-weakness-skill-info，静态/动态222按实际Info存在读取。不是新的Project输入/存档字段，不要求迁移保存格式。既有Item实际实例/所有者校验保留。

报告activeLoadoutEffects增加可选targetKind，来自既有EffectTimeline实体种类；生命周期表以此显示敌方目标，列名改作用目标。cnBattlePropertyDisplay.json仅增加当前来源202（弱点伤害倍率、isRatio=true、sourceNameId867583394816），modifier3000显示+30%，来源与其他条目保全。cnPlanningLoadoutEffects.json仅set13/14能力字段改变，原2302423数据复用元数据保留，不伪造新来源。

无Project schema/version变更，无第二核心/新存储或缓存架构。相应16文件212检查、46参考格和四个明确工作台流程有证据；枫糖两整段及晚段网页30秒缺口保留，不能按核心通过宣称网页完成，正式预算与全角色成熟度均未升级。详work/cn-team-switch/THREE_VALUE_SETS_ACCEPTANCE.md。

## 2026-10-29 召唤SkillInfo补表：元数据闭包修复

四个独立角色源（101003、102001、103002、107001）的sourceTables.skill/skill_level/skillsub_logic仅追加其现有summonSource.skills/controls所需真实原表行；原行、其他表及其他所有源字段保留，sourceSnapshotId和声明的内容一致复用不变。11条拥有者引用含共享48012501，按各角色来源保留，未复制战斗规则或伪造空标签。

client-all-character-runtime-data.py的增量supplement_summon_cache现在复用complete_summon_skill_tables；补充--complete-summon-skill-tables、--characters及--tables用于已有缓存的定向修复。首次整包导出原有同类合并保持；真实行冲突拒绝，缺少实际原表仍报告缺口，不当成空SkillInfo。小精灵48005601实际标签0与Hero普通1区分，运行时查询仍按实际包技能ID。

没有Project输入/保存schema、UI页面、战斗算法或API导出变化。原唯一API53/89654244B；角色元数据独立加载。低韧审计用probe的targetReferenceOverride和targetReferenceWitness记录声明目标HP/韧性及实际击破，属于测试/证据字段，不进入Project。动作审计userDeferred只单列用户搁置两项，不改变运行时能力或用候选数量判完成率。

47相关JS与3Python检查通过，四变更角色8格新验及38未变源保留口径见low-break-skill-info-coverage.json；Boss HP1000000/韧性1是机制控制参考。EEntityTypeFilter宽枚举误读仍单列，尚未修改其格式或批量重导，不声称表现/空间/服务器CD已接通。整角/全角色/正式发布资格未升级。

## 2026-10-29 实体筛选宽枚举：精确源格式

NativeFields对已声明Int64EnumTypes且实际long getter吻合的枚举，沿既有<q读8字节并将rawValue序列化为十进制字符串；现声明当前DLL证实的EEntityTypeFilter。Int32枚举仍为数字，未知或错reader仍显式失败，未无条件扩展数组或其它枚举。对应两个既有导出入口共享此契约。

create_native_reader从原create_context提取同一构造，旧context继续原弹体/元素组装；既有supplement_vectors增加only_field_types用于精准补宽枚举，不触及未核其它字段。现有Reader简化协议保持兼容，55个Python相邻检查和28个JS通过，旧Reader兼容失败日志保留。

23角色缓存2461处仅补实际读出的EEntityTypeFilter字段及其对应source issue，原其它字段逐项相同：2389处0、72处2305843043256233294字符串。101010226 offset0八字节为0，offset8数据字段为-1，未将两者混用。没有Project输入/保存schema、游戏算法或API导出变化，表现/空间/服务器CD资格不因source issue消失而升级。全46 E后完整普通控制格的动作/三值总量/结算/击破/pending与修复前一致。

原工作台本轮只沿既有Sif/小玉六弦四流程核对，实际Worker请求用于同一CLI复算；没有并行前端、Source Hash/HEAD门禁或新权威流水。接续与最终验收见work/cn-team-switch/INT64_ENUM_STATE.md及INT64_ENUM_ACCEPTANCE.md，未完成范围保持。

## 2026-10-29：Enemy召唤物SkillInfo使用实际实例来源

cnCombatTimelineAdapter的222技能信息绑定和破绽消费改为按packet.sourceIdentity.nativeEnemyInstanceId选择既有nativeEnemyById中的Enemy本地sourceTables.skillsub_logic；英雄/Item仍取原来源。复用resolveCnNativeSkillInfo，不复制Enemy表到Hero、不借拥有者当前动作标签，也不把缺失标签默认为空。璐璐卡31028304原表真实tag=0，修复前因取错范围在Q实际击破后报错。

无Project输入/保存schema、导出数据或游戏公式变化，唯一API53个导出保持。原工作台验收保留六弦Q后10800242水柱及下一套普攻三段的来源区别，不以固定块数代替完整连段。65项相邻回归通过；当前原址交付状态见ENEMY_SKILL_INFO_STATE.md，整角/全队列未因此升级。

## 2026-10-29：伤后回调沿原削韧结算钩子分派（验收中）

cnCombatTimelineAdapter保留原HP→削韧→SP累加路径与已有数值读点；HP结算暂存带weakness包的实际HP结果，在原削韧afterApply执行击破通知后，才调用同包Enemy/Item/装配/光附加伤后的既有处理，再继续SP。无weakness包仍在HP后直接处理；完整性检查拒绝遗留未结算回调。没有新保存字段、导出表、第二核心或新的事件系统。

真实Falan/set13调用观察已由旧2→27变为27→2，11文件107回归通过。源修改不等于已部署：当前API被冻结的115矩阵仍旧版，网页候选/原址与同API对照状态以AFTER_DAMAGE_PHASE_STATE.md为准。

## 2026-10-29：真伤绕过普通护盾（源码已接，工作台待验）

当前GetOutputRealDamage和实体SetHp链确认real不经过ShieldHitValue/ShieldOutputValue。原统一settleHp仅对非real调用现有盾吸收，保留HP限制与普通伤害顺序；移除旧两处未取证时的real+shield拒绝。不改变盾容量/排序/普通过滤或免疫，不新建公式/盾模块，尚无保存schema变更。

实际卡塔露/枫糖199008302真伤＋Boss数值盾、通用次数盾、反应后角色盾均有回归证据。10文件81不同测试当前分文件通过，原错误light-real观测及旧拒绝预期失败保留。API/原工作台仍上一版；接续REAL_SHIELD_STATE.md补共享参考盾参数和保存恢复后再交付。161无盾基础场景已完成版本化对照，不以该结果代替新有盾网页验收。

## 2026-10-29：共享目标参考盾参数与报告投影（候选验收中）

cnPlanningReferenceBaseline新增可选targetShieldValue非负安全整数，默认0；延用ProjectTransport已有JSON保存，不提升原Project schema版本，旧存档补默认无盾。队伍从全局baseline共享，角色覆盖不得创建另一份敌盾；cnCharacterSourceInput中的同一参考盾构造被通用和原source-windows入口复用。

原参考面板加入目标数值盾输入，原报告增加enemyShields（核心现有盾终态/历史的只读投影）及敌方剩余盾显示。该投影不是新保存字段，不在UI另算伤害。14文件167不同检查已有分阶段通过证据，API原址53/89656227B，候选构建/实际网页状态见REAL_SHIELD_STATE.md；未通过前不算已交付或全角色完成。

本批已完成原址范围验收：当前viewport候选/原址各4一次通过、8同API请求复算、全23有盾46格及167不同检查证据齐；窄屏两列表复用min-width0样式，盾值实际可见。原址969512B/PID50312不变，无新schema版本或平行页面。详REAL_SHIELD_ACCEPTANCE.md，未完成总目标与其余边界继续保留。
# 2026-10-29 SpecialState整数元素及窗口投影

角色源objects增量保留SpecialState.GetElement(int)默认根与其UID/原公式层数查询依赖；佩佩211～214和诺诺013共5根，加佩佩206定义，不改gradeSource初始化或P2策略。增量只追加对象，保持其它字段和未提交工作；使用既有native_layer_dependencies闭包，缺真实源仍报错。

运行时回执kind=native-special-state-element，携带nativeBehaviorWindow的sourceKey/endMs/endSourceSequencePath/endReason；仍绑定原生SpecialState指令，不伪装InjectToOwn。effects.layers保留nativeBehaviorWindow，显式实例释放kind=native-behavior-element-free，报告原属性表显示“动作窗口结束”。这是运行时来源/报告字段，不是Project存档schema版本变更。属性35移动速度加入现有显示表与native dynamicPercent支持，取当前battle_info语言，不添加静止场景伤害规则。

## 2026-10-30 层数控制回执的动作与时点

compileCnLayerInjections的回执统一携actorId/actionId/timeMs/sourceSequencePath/layerControlSource；控制汇总kind=native-layer-control，记录elementId/sourceKey与有序layerTargets（sourceKey/elementId/effectName）。只排队子Buff的请求也标记已处理，子元素仍走自己的准入；数量、命令、随机与库存算法保持。原报告资源区域展示请求层数与实际状态两种记录，避免将装填本体0HP当漏伤，或把请求量冒充库存增加。

layerTargets为报告投影字段，非Project持久化schema变更。新元数据对数值/时序的覆盖和当前交付状态见LAYER_CONTROL_RECEIPTS_STATE.md；没有以161基线或row.ok认定全角色完成。

## 2026-10-30 条件逻辑被动的延迟伤害归属

动作自然参考的damage facts可附conditionalDamageGroups：castId、actorId、actionId、skillId、startedAtMs、causedByHitKey与hitKeys，均来自原native-passive-skill-start及nativePassiveCastId来源绑定，不解析hit字符串推断触发。完整轴中明确没有该条件实例时，其参考包不参与原动作漏伤比较；实际已触发同一实例时仍逐hit检查，缺实际实例清单的旧调用保持原严格比较。

actionCompletions可附inactiveConditionalHitCount/inactiveConditionalCastIds；effects.sourceDamageEvents保留原运行时已有的nativePassiveCastId。实际三值、技能/被动调度、冷却、随机与Buff未改。这些均为派生来源/报告字段，不是Project保存schema变更。当前三人回归、工作台验收及剩余边界见THREE_ACTOR_ROTATION_STATE.md。

同批另修开场0ms切人的第一被动与区域初始化：sourceTransitionId存在的0ms前台窗口按已有入场规则在下一20ms更新启动P1，初始区域在场查询显式声明world phase0、早于phase3切换。其它时点与P2排除不变；这是既有参考时序的分支修复，没有新增Project字段或声称实际客户端宿主相位已实测。

## 2026-10-30 后排充能归属与末尾切人自然参考

gradeSkillReplacements沿nativeSkillBindings.catalog.heroesByActorId[actor.id]读取实际角色skillList，单角仍用原hero；避免第二次后排替换E重算已有充能时用首队位槽位。字段、CD公式/最小比例guard与Project保存格式不变。

末尾语义事件为switch时，在最终退场已解析的世界重新采集已自然结束的displayFacts，更新召唤后续参考；仅影响自然参考的命中集合/完成元数据，真正被打断的原反事实保留。Lan6原18个切人后不匹配消失，原实际逐击与全部46格三值/主生命周期保持，详OPENING_PASSIVE_ROSTER_FINDINGS.md。没有新增Project字段、第二算法或来源权威门禁。

## 2026-10-30 Ring源配置与发射参考

自动弹体参考的shooterClock可声明ringReference：seeded-per-emitter-local-ring-reference、seed、worldPoseObserved=false、randomStateObserved=false。该布局从ringShootDataConfig读取真正子ID、总轮次及间隔，普通born数组的0占位不作子ID。仍沿原发射钟、共享世界、出生/移除实现，不修改三种既有布局。

发射回执shooterEmission.ring记录roundIndex/pointIndex/angleIndex/localPoint/attempts/randomDraws及参考政策；Ring的bornIndex为顺序shotIndex，shootSlotId为null，出生ID附ring-born序号。bulletShooters.ring包含实际轮次/数量/存活间距点及未实测声明，bornCount为源计划上限。子弹世界姿态未绑定时poseBindingPending仍true，禁止将局部点位作为已实测世界姿态。Project语义输入、保存schema未改；旧语义存档重建当前源合同即可使用，未提供Ring参考的裸合同继续保留边界错误。

原报告只增加环形执行计数和参考说明，没有声称还原Unity全局随机、真实世界矩阵、全部Lua/服务端回调或播放弹体表现。当前源递归bullet_ids已正确含199008013，无须重写导出器。具体来源和验收见RING_SHOOT_*。

## 2026-10-30 创建者回追的碰撞体来源与状态

bundle.unitBinding可补runtimeCollider（按unitId读取unit_collider_runtime原行）和modelColliderSource（当前默认模型无预置Collider/初始triggerCallbacks为空的实际源记录）。旧unit/collider与colliderRuntimeReady保留，未将局部中心绑定当完整碰撞运行时。导出器的bind_hero_unit接受可选运行时表，缺/歧义不默认成另一单位。当前小玉增量仅这两个键，其它完整字段逐项保持。

automaticBulletBirths.creatorTargetsByActorId按实际actorId携带source-stationary-creator-collider-reference，包含unitId/colliderIndex/localCenter/形状与来源；不是Project保存字段。resolveCnStaticShooterPose仅在当前来源、拥有者、空模型Collider和单位缩放匹配时允许Creator3，未知来源仍保持轨迹待绑定。原动态追踪回调按实际目标类型取点，不将Creator误用成Boss锁定。

共享弹体仍沿原时钟和离场Runtime更新。新增原离场Runtime的isActorOnField查询，不另编切人状态机；Creator碰撞体状态在原明确世界phase读取。实际离场节点禁用Collider后，有效owner的GetTarget仍有效，空bounds中心为zero，弹体继续自己的寿命。bulletCreatorTargets是状态变化回执，保留valid/colliderEnabled/position/来源相位、geometryObserved=false和hostPhaseObserved=false；原报告展示说明及这些记录，不新建页面或实机几何结论。

当前38项源/连段/退场、55报告及15Python检查通过，零/六弦完整五段和三段后切人四格的原逐击、三值、生命周期及所有其它报告章节保持。真实网页状态与未完成边界以CREATOR_TARGET_STATE.md为准，尚未交付前不据源码通过认定前端完成。Project语义输入、保存schema和53个API导出未变。

本批现已原址范围验收：补44时间轴检查及真实焦点修复，最终候选4/原址4、8同API/16图/96HTTP与原50312均核过。原址974650B/唯一53导出89680182B；详情见CREATOR_TARGET_ACCEPTANCE.md。仍为静止单位参考与开发预览，不代表全角色/完整碰撞/正式预算通过。

## 2026-10-31：共同印记消费容器与动态222装配

原compileCnMarkEvents将已实际创建的共同消费父Buff记录为原EffectRuntimeTimeline命令，沿实际asset/localId身份查询目标元素；不从共享库存或长效子Buff推断299/499存在。父实例使用独立effectId，源100ms寿命沿现有float32世界钟，在目标元素更新phase显式移除；创建前、相同源时点、到期更新前后、并存与暂停均可区分。子图仍由既有通路计算，未重复生成伤害/削韧/回能。

cnCombatTimelineAdapter向通用编译器传既有元素时钟与目标更新序；没有Project持久化字段、存档版本、UI输入格式或API导出变更。原生成器nativePropertyIds补222，当前cnPlanningLoadoutEffects仅1901040五级的自动/受控能力字段更新，所有来源/规则/倍率和其它profile保全。动态222沿原Q16与SkillInfo绑定读取，事件2新增效果不回算已生成削韧。

本批机制58项与相邻160项已通过，唯一API仍53导出（89682804B）；原工作台候选四个两宽实拖流程正在验收，交付结论以work/cn-team-switch/GISELLE_SOUL_STATE.md及后续验收记录为准。无新核心/页面/RC/ZIP，整角色与全角色尚未验收。

本批现已原址范围验收：候选4/原址4、八同API完整报告、16实看图及12HTTP/旧5入口均核。原5186已975123B、唯一53导出/89682804B；详GISELLE_SOUL_ACCEPTANCE.md/final-health。此前“正在验收”由此段覆盖，不扩大为整角色/全23/整仓或正式预算通过。


## 2026-10-31：原生治疗回执派生装备SP包

cnAutomaticLoadoutElements把既有治疗回执收集抽为唯一helper，源完整/无条件/纯44/Self直接SP的profile使用原EquipmentEventRuntime编译，主属性运行时排除已编译profile。生成包带resourceOrigin，保留healingEventId/causedByHitKey/healerEntityId/receiverEntityId；null动作只有本次编译的真实来源才能进入注册与原native调度，不伪造玩家动作或新建资源池。不是Project保存字段或新API：原53导出和保存schema不变。

直接SP的sourceIdentity补elementConfigId/effectName；治疗回能沿原Q16接收者封顶，报告ownSpRecovery新增kind=native-equipment-sp，记录生成量/实际delta及治疗因果，沿原回能表呈现。当前已声明的零锁/参考时钟及服务器写入边界保留。源profile仅1901150五级的能力字段改变，全部规则、数值、来源保全。

本批214不同检查、候选4/原址4及八完整同API/16实看图/14HTTP均核过，原5186已975957B、唯一53导出89687972B。详AFTER_HEAL_SP_ACCEPTANCE.md与final-health，仅本批范围，不升级为整角/全23/整仓/正式发布完成。

## 2026-10-31：共享获取回执与原生装配属性

cnNativeLayerState新增真实native-element-get-event回执及只派元数据的已记账commonMarkGains观察项，区分holder/source/action/config/tags/front状态。共享1000/1001先向Player、后各Hero复制派发10，库存只由原通路记一次。原cnCharacterSourceInput根据实际Stack标签声明既有SourcePlayer上下文，不为灵子造玩家。真实事件Map校验允许合法跨角色/null原因动作；旧显式事件的动作归属与复合元素来源校验保持。

纯10属性profile复用原EquipmentEventRuntime在原Native模拟中执行，返回命令进入同一admit/生命周期/属性时间轴，编译前缀及召唤重放传同一装配绑定；主装配阶段排除已执行profile。新四份当前原始定义带source元数据；455档与10套既有规则/数值/来源保全，仅16个profile能力字段变化（10ready，6旧SP仍pending）。生成器update入口消费当前源重读文件，历史full入口明确来源并可再生定义，不静默将旧资源变当前权威。

报告equipment投影保留nativeElementEventId、holderEntityId、sourceActorId、elementId/types、holderOnField与复制来源；真实native-element-expiry才显示EXPIRED并保留sourceEventType，观察窗未覆盖的结束为null，UI不当0秒或永久。原报告增加折叠获取表及一梦前台文案差异提示；无Project持久化/schema或API导出变化。399非负源寿命沿既有世界时钟/目标更新相位处理，子图及原三值通路不重复计算。

详AFTER_GET_ELEMENT_ACCEPTANCE.md：272不同检查、30旧请求保持、候选4/原址4、八同API完整报告/16实看图/14HTTP及原50312保持，原5186已978226B内部预览、唯一53导出89712096B。整角/全23/整仓/正式发布仍false。

## 2026-10-31：原完整连段流程的内部查询复用（验收中）

Workbench沿原core的batchTeamNormals执行固定普通输入；新autoNormalChain seed始终独立展开。Team私有preview仅保留最近一份同scenario/合同引用、同观察时点的结果，输入或合同变化就重算，不跨请求或时点复用世界。

原effectRuntimeTimeline增加snapshotEffectRuntimeQueryCommand，借既有snapshotRuntimeDefinition保存每个已追加命令的JSON来源只读快照；私有WeakMap只用于查询命令来源复用。默认完整输入仍逐次深复制，未标记输入也保持原隔离。JSON的undefined/非有限数/日期语义、数值字段重新规范化和事件重放已有直接测试。内部captureEventEvidence=false不返回input/summary，因而省其未使用的报表计数，排序/验证/观察窗裁剪仍运行。

没有Project持久化、动作输入、存档schema或53项API导出变化。当前78相关检查及实际请求完整报告保持，原41网页仍未完成、原址未更新；详RUBY41_UNBLOCK_STATE.md，不以此段宣称整角或全23完成。

## 2026-11-02：共享世界内部延迟形态与只读来源

compileCnActionProgramInputs新增内部可选deferSharedSourcePrefixes，默认false保持低层完整runs；仅已确定由原shared world执行的两个生产调用点选入。内部run.resolveSourcePrefixRun在实际open前执行原模板绑定；私有sourcePrefixContext携带已执行回执/目标事件/时钟操作/已关闭生命周期/冻结和退场快照，有活跃主技能或未结束退场时保守回原路径。轨道组与子独立技能继承实际根完整程序，不使用主播放器过滤后的指令集替代。

原同编译observedSourceReads仅保存有限数值读数，sourceContext未知函数/存取器/循环继续原算，完整动态上下文变化失效，编译退出退休；不保存可变世界。回执和已关闭生命周期只读封存按内容驻留，当前主技能、角色状态、待处理请求不封存。recoveryIdsBySource属于既有源定义，在原定义准备器内只读共享，实际应用状态仍独立。preview模拟有独立同步作用域，统计以performance.simulatedSourceReads区分于编译，不改变完整simulate接口。

没有Project、Action保存字段、存档schema或53项API导出变化。当前最终候选980268B，工作台实际验收与全23完成边界见专门STATE；正式总JS预算未通过，未生成新发布包。

形态查询回退另分起点/未来两份只读前缀；只有目标不依赖prior-bond的当前形态读取使用起点，强化重击未来Buff、初始轨道组及后续属性继续旧完整窗口。最终统一19文件98项与实际完整报告保持；候选现980306B，原址独立验收状态以专门STATE/health为准，不改变保存数据或对外API。

本批最终原址范围accepted，唯一API现场实际54导出（旧53计数过期），所需接口和原17完整报告直接验证。没有为恢复旧计数修改模块或重建门禁；Project/Action持久化与保存恢复保持，详SHARED_SOURCE_PREFIX_ACCEPTANCE.md。

## 2026-11-02：同次展开的前缀形态／操作数事实及原报告渲染

原Linear内部维护已执行前缀，working合同及Actor/装配定义在该同步展开中固定；只记录自己的原formSelections与原公式trace的有限f32属性读数。只在旧身份/序号/skillLevel/control、时间/帧/完整来源路径、实体、参数和公式操作数坐标严格相同且早于最早变更边界/观察窗时使用。单形态短轴不承担无用追踪，动态前缀可以含同样已执行的E/Q事实；源派生、future-bond、未知数据回调等回原逻辑。原公式/分支/锁组/动作/三值与Buff执行不变。observedProgramPrefix及readObservedProperty均内部选项，不进入Project/Action或保存JSON，不跨请求保存世界，不新增权威门禁或计算核心。

原CnCombatReportDialog静态来源按整份report复用VNode，动态nearbyEffects保持更新；曲线路径computed、数字格式器同规则单实例。新report原watch仍重置游标并刷新来源/曲线，原22.6MB来源不隐藏。172不同检查、候选3/原址3、六份完整同API/12图/31HTTP与原50312均核，见RUBY_FULL41_ACCEPTANCE.md。原5186 982209B/唯一API54导出89735840B，正式总预算false，无新持久化schema或发布包，完整全23仍未完成。

## 2026-11-02：常驻元素伤害灵子来源增量

沿既有gradeSkills/initialEffects表达8种元素伤害灵子五档，未增加Project/Actor/Action、灵子选择或报告schema字段。新增的是生成来源元数据source.persistentProperties（当前245控制图与profile审计位置），原230内容缓存及既有SourceProfiles投影声明保持。40个profile接入，其他415及10套装逐项保持；clear74的45个profile继续未接，不能解释成无条件永久增益。

原报告已经支持常驻、单层、来源/受益者与属性标签，无新前端计算或平行核心。原工作台两宽完整动作、拖拽与保存恢复、窄屏最右列，以及八实际网页报告同API和属性归零因果均已收口，见PERSISTENT_SOUL_ACCEPTANCE.md。唯一API89735567B/54导出保持，原5186为982199B开发预览；完整全23/整角/整仓/正式发布仍未完成。

## 2026-11-02：装配来源离场事件与清理参考

将既有真实退出图投影抽为cnPlayerSwitchExit内部共享函数，Native及装配均消费实际entityLeft/leftAtMs；不新增Project/Action字段，不把输入切人35替代实际离场。装配执行器新增内部nativeFieldExitEvents，来源策略显式绑定时在接收英雄更新相位移除。生成来源增量可保留clear74、sourceClearPolicy与sourceLifetimeReference，但45档尚未写入产品数据，不能当支持标记。

该阶段154不同检查、R7实际内存流程与旧四完整报告保持，见CLEAR_SOUL_CORE_PROGRESS.md。API89739617B/54；没有新报告根schema、保存版本、UI或原址部署。来源/服务器未实机边界继续，完整目标仍未完成。

## 2026-11-02：来源清理灵子产品增量与实际装配显示

九种五档45profile保留sourceClearPolicy及sourceLifetimeReference，按来源实体匹配实际离场，再在原接收者更新相位移除；原已出生独立体属性快照保持。没有Project／Action持久化、保存版本或报告根schema变更。其余410profile／10套装与原8种来源历史保持。

原报告装配段按全队实际resolvedEffects／equipment／生命周期决定显示，修复首队员无装配摘要时隐藏后续队员来源的问题；新增客户端来源清理及固定超限样本说明，无前端计算。45＋10／280相关检查／12网页整报及21图验收详CLEAR_SOUL_ACCEPTANCE.md。API89753161B／54，原5186为983267B开发预览；完整目标和正式预算尚未完成。

## 2026-11-02：原主技能停止回执供装配复用（验收中）

cnBeforeSkillTriggers的内部resolveCnActorAfterSkillEvents从原mainSkillLifecycles筛选playerStopApplied，Native与Automatic共用实际stoppedAtMs／stopSourceSequencePath／skillId／槽位；观察窗截断不生成AfterSkill。原装配运行时通过内部nativeSkillEvents绑定事件6和实际SkillInfo，保留原属性桶、标签、叠层、刷新与到期。没有第二时钟、Project／Action持久化或保存版本变化。

原报告在effects.equipment增量保留stoppedSkillId／stoppedSkillSlot／skillTermination／nativeSkillStopPolicy；Buff原sourceIdentity保留nativeSkillStopEventId等回执身份。source.afterSkillProperties记录两条当前245控制图的有限编译；只增10profile，其余445与10套保持。根报告schema1不变，原组件按实际回执显示技能结束条件，无前端计算。最终验收状态见AFTER_SKILL_SOUL_STATE.md，当前全23及正式发布尚未完成。

## 2026-11-02：真实切人停止交回原退场运行时

cnSharedIndependentPrograms仅对本帧已接受的来源切出请求暂缓按有效endMs预关闭；原exitRuntime根据实际swap和退场图调用stopMainSkill，原finishCnMainSkillLifetime产生playerSwitchStop／playerStopApplied／stoppedAtMs／stopSourceSequencePath。新接入的装配与原角色AfterSkill共享该事实，没有按切人输入制造结束，也没有第二时钟或解释器。

无新Project／Action保存字段，保存v19和报告根schema1保持；原生命周期字段现在正确承载强制切出，E后摇切走／重击留场的伤害完整性另由原命中证据决定。258检查、两场景两宽候选4／原址4、八严格整报和18新图均完成，见AFTER_SKILL_SWITCH_ACCEPTANCE.md。当前原5186为984108B／唯一API89757563B，正式总预算false，完整目标尚未完成。

## 2026-11-08：BeforeSkill精通百分比叠层的有限来源增量

源编译器沿既有battle-property表达放行属性229的百分比叠层；当前厨房的秘密1900450五档保留dynamicPercent、scaleWithStacks、12000ms、上限3及实际Tag3条件。原事件/属性/超限公式/刷新时钟复用，不新增运行时模块或前端数值计算。

原有限event-profiles增量支持已绑定的BeforeSkill5，按单一事件类型分档合并；`source.beforeSkillProperties`记录245完整图、各档覆盖、有限审计路径与source-owner-before-skill-reference，不覆盖既有source.afterSkillProperties。只更新5个profile，其余450/10套装保持。保存v19、Project/Action和报告根schema1均无变更。

228不同检查/7文件、四次候选/原址实际网页流程及完整JSON同核心、6图和130HTTP资源验收见KITCHEN_SOUL_ACCEPTANCE.md。原5186已984096B，唯一API89755210B/54；开发预览通过本范围，完整全23和正式总预算仍未完成。

## 2026-11-08：装配父子Buff交回原生元素队列

源编译保留nativeOwnedBuff完整图标记（rootSource、elementSources、实际skillDefinition），规则效果kind为native-owned-buff，包含有限父寿命与子属性描述；运行时不把描述另算一遍。原有nativeElementDefinitions增添此图3定义，保留原4定义及其来源，新增nativeOwnedBuffDefinitionsSource与source.beforeSkillOwnedBuffs审计元数据。只合并1900110五档，其余450/10套保持。

原cnNativeLayerState声明预载注册触发器、在实际BeforeSkill回调执行原owned父子队列；等级参数仍用原owned覆盖工具逐接收者绑定。cnAutomaticLoadoutElements排除此图避免重复执行；自然到期/Cover沿原实例与expiry校验，source74沿真实Hero离场后的接收者更新清理。规则新增有限ownerBuffReference支持，不扩未知触发图。

报告equipment可选保留nativeOwnedBuffEventId、triggeringSkillId、skillEntryId、level；Buff来源可选保留nativeLoadoutPolicy、nativeSourceClearFlags、nativeDurationMs及实际技能/档位/覆盖行。原生命周期投影识别这些原生父/子效果，按真实到期回执显示到期，来源退场显示移除；根监听器不冒充限时Buff。原报告显示实际星携与子效果清理说明，不计算数值。无Project/Action持久化、保存v19或报告schema1变化。

271相关检查/15文件、8网页完整报告同核心/仅子参数归零、12图及130HTTP资源已范围验收；原5186为985126B/唯一API89774058B/54，见ENTRY_BUFF_SOUL_ACCEPTANCE.md。整仓原作业28934仍在运行，存在一项待核的低层轨迹断言，不宣称整仓或全23完成。

## 2026-11-08：装配公式复用实际技能停止时的原生Self库存

功夫是这样的！1900530五档保留nativeOwnerQuerySources／nativeOwnerEffectSources；公式条件的nativeOwnerQueries绑定实际操作数及当前650原始定义，source.afterSkillOwnerQueries和nativeOwnerConditionDefinitionsSource记录有限来源。原nativeElementDefinitions增2项、原7项和450其他profile／10套装保持。投影器保留未变化的旧owned定义来源，避免写成不含旧图的新证据文件。

cnNativeLayerState复用当前共享印记／resolveProperty，按实际AfterSkill回执时点与源序读取Self；属性命令交原Native队列、Cover／expiry与原生时钟。cnAutomaticLoadoutElements排除这类原生条件profile的外层执行，避免双触发。报告equipment可选新增ownerElementChecks（elementId、count、conditionFormula、formulaValue、passed等）及nativeOwnerConditionEventId，用于区分印记公式满足与整个规则触发；实际Buff期限仍由原生寿命给出。

原报告仅投影新增“装配的共享印记条件”表，无前端公式或第二库存。召唤物子属性源预检仅在临时actor副本清空resolvedEffects，避免在缺少事件绑定的预检世界启动真实装配；不改正式actor或其静态面板。无Project／Action保存字段、v19或报告schema1变化。本项267相关检查／13文件、候选4／原址4实际流程、8严格同版本完整报告与攻击归零、12图及130HTTP已范围验收，见KUNG_FU_SOUL_ACCEPTANCE.md。全部本批作业终态；上节旧整仓28934亦已终态并完成分轮补充，见FULL_REGRESSION_SUPPLEMENT_REVIEW.md，不作为本项变更后的新整仓通过证明。

## 2026-11-08：伤后属性与共享目标定义的有限增量

1900120五档新增nativeAfterDamageProperty（policy、elementSources、targetElementSources及skillDefinition），保留原sourceLifetimeReference；目标引用同时带elementId与原始source。source.afterDamageProperties／nativeAfterDamagePropertyDefinitionsSource记录19001108，nativeTargetConditionDefinitionsSource另记599／899的当前245原始Marker定义。nativeElementDefinitions只增这3项，450其他profile／10套／原9定义及旧来源保持。

原装配AfterHp仍是唯一触发点；新属性命令带nativeAfterDamagePropertyEventId／causedByHitKey，交已有nativePropertyApplications重放，原ownedLevelParameters逐实例覆盖。Native来源元数据识别直接伤后policy，不再假定每个清除属性都有父Buff；原SourceExit遍历活动expiryApplications统一清除直接／owned属性。目标目录只为已装备的有限targetElementSources补定义，不创建持有实例，缺源明确拒绝，不转为假0。

原报告把新policy属性投影为装配生命周期，保留原生期限；目标条件继续用既有targetElementChecks，无Project／Action字段、v19或报告schema1变化。15场景、192相关检查／11文件及默认构建通过，本项网页仍待验，整仓78709在跑；见CAN_EAT_SOUL_STATE.md，不称整角／全23完成。

网页首轮发现共享窗口只能显示元素ID，现targetElementChecks可选保留当前有限定义的原始name；原报告组件将“属性overdrive”格式化为“印记消耗窗口”。这只补来源名称，不修改条件或数值；旧无name记录仍沿原名称回退。65组件／6条件／7领域共78补测通过，合前述去重257项／12文件；整仓原作业始于名称补充前，需与该定向结果分清。

最终范围验收已完成，另含Worker预算复验为261检查／13文件；候选6／原址6配置、12严格报告／原生参数归零、18图、130HTTP均已核，见CAN_EAT_SOUL_ACCEPTANCE.md。原址中断前3＋恢复后3由workbench-browser-coverage逐回执合并，未修改Playwright原结果。服务恢复只改变进程身份，保存v19／报告schema1／源数据结构不变；原50312→恢复39640已如实记录。整仓原终态与当前分轮补充见CAN_EAT_SOUL_FULL_REGRESSION.md。

## 2026-11-08 修行中：伤后原生父子Buff

既有nativeOwnedBuff新增有限policy `source-self-owned-buff-after-damage-reference`，沿AfterHp生成仅作原生队列申请的命令，元数据可含nativeAfterDamageOwnedBuffEventId／causedByHitKey，子项采样、ownedLevelParameters、Cover和父期限继续原处理。nativeOwnedBuff的children可保留frequency／frequencyType／countEventPolicy；本项9999／None不增加周期调度或叠层。

编译器保留条件8未读取的param3，不擅自添加第二个机械约束。只有限更新1901010五档，原BeforeSkill／clear74和直接伤后属性路径保持；源码目录新增独立afterDamageOwnedBuffs与nativeAfterDamageOwnedBuffDefinitionsSource来源字段，旧历史不覆盖。原生定义12→15。原报告将新policy投影为装配生命周期，并明确切人保留；无Project／Action、保存v19或报告schema1变更。

最终13数值／249相关检查、候选4／原址4、八严格整报及仅原生参数归零、14实看图／130HTTP已范围验收，见TRAINING_SOUL_ACCEPTANCE.md。双穿戴者同一原生定义保持各自2400／4800与独立到期，佩佩到期时夏儿最新实例仍有效。全23／整仓／正式发布仍未完成；保存字段与报告schema版本保持不变，新增信息在既有来源元数据中表达。

## 2026-11-08 羽夜的思念：原生伤前短属性

新增有限nativeBeforeDamageProperty元数据（source-before-damage-self-property-reference），实际BeforeDamage命令带nativeBeforeDamagePropertyEventId／causedByHitKey，沿原Native属性回放、owned等级、Stack上限及更新网格执行。Native增加当前Self共同库存的只读端口，回放后同步该闭包；不产生第二个库存或计时器。源目录新增beforeDamageProperties／nativeBeforeDamagePropertyDefinitionsSource，Self共同定义扩为650／950／850；旧定义与来源历史保持，不错误改指缺少旧定义的新导出。

原报告的loadoutOwnerChecks派生值保留eventType／hitKey／damageSkillId，展示伤前或实际停止时点；行key包含真实触发源及元素ID，避免同一命中两条条件的重复key。保存v19／Project／Action及报告schema1保持，新增仅为来源元数据和组件派生信息。

最终15数值／274检查、候选4／原址4／八严格整报及原生参数归零、12实看图／130HTTP已范围验收，见FEATHER_SOUL_ACCEPTANCE.md。真实消费2水→1水后重读当前库存、两个条件同时成立的1层上限及每次当前伤害收益均核实；不将该机制完成写成整角／全23或正式发布完成。

## 2026-11-08 林间舞会：技能前全队属性与治疗

源表达新增有限native-heal描述及nativeBeforeSkillEffects完整单根三叶元数据，来源记beforeSkillPartyEffects／nativeBeforeSkillEffectDefinitionsSource。原Native初始化兼容完整程序，实际技能事件逐接收英雄注入属性与actor-heal；公式108读取受疗方MAXHP，沿原等级、时钟、上限和AfterHeal／ReceiveHeal通知，不新增治疗器。

来源身份可含nativeBeforeSkillEffectsEventId，原报告保留它及实际triggeringSkillId；治疗包标明装配来源。保存v19／Project／Action及报告schema1保持。14数值／166检查已过，旧几何诊断完整保留，网页仍验收中，见DANCE_SOUL_STATE.md。

最终范围验收已收口：DANCE_SOUL_ACCEPTANCE.md，候选4／原址4、八完整报告及仅攻击归零、14图／130HTTP通过，原5186更新988334B。四位当前只有退场技能，按真实技能开始触发，不因切回或未好CD刷新；治疗依受疗方MAXHP、保留满血0与最低1点语义。原有两类几何诊断保留，不将其写成全几何／整角／全23完成；没有新增保存字段或更改报告schema。

## 2026-11-08 来者何人：空目标根与原生伤前全队属性

源profile新增rootInjectionBranches，仅在存在已证实的零卡位mask分支时记录原始行为身份、目标18、卡位mask0／阵营与selectedTargetCount0；实际initialElementSources只含Self有效根，保留完整双根来源，不复制为两个Self。nativeBeforeDamageProperty沿用现有字段并增加source-before-damage-party-property-reference有限形状；新来源历史beforeDamagePartyProperties与nativeBeforeDamagePartyPropertyDefinitionsSource独立记录，不覆盖旧Self来源。

原onNativePropertyCommands向实际本队接收者注入，保留来源角色、接收者更新顺序、owned档位与原生Cover／时间／AfterGet／Lost事件。新policy属性命令补真实elementConfigId，允许外部完整定义未预装到角色绑定目录时仍正确到期；旧policy报告元数据保持。原报告识别新policy生命周期并说明冰伤、全队调谐和6秒刷新。保存v19、Project／Action及报告schema1不变。

只合并5profile／1定义，450其他／10套／原21定义和旧来源保持，16场景／177检查已通过；本项网页候选在验，见VISITOR_SOUL_STATE.md。十个场景原有几何诊断及非数值程序未处理项仍保留，不称全23、完整几何或正式发布完成。

## 2026-11-09 纯常量伤前流：执行计划与透明回退

沿原createCnEquipmentEventRuntime／Native参数覆盖编译有资格的常量229事件流，所有实际HP回调仍按身份／内容／顺序检查，概率确定为1且没有Get／Lost或其他Native owned依赖才使用；实际随机采样时点保持。未匹配事件或漏回调使同一原引擎以原逐次方式重跑，不是源数据准入门禁。占轴预览默认开启，完整模拟默认原路径，外部有状态的随机／冷却适配器不使用该计划。

新增仅为内部simulation的cnConstantBeforeDamagePlanStatistics及preview.performance.constantBeforeDamagePlan；不进入伤害来源、Project／Action保存或完整报告schema。v19／完整报告schema1保持；新增计划没有启用旧Native前缀缓存、缩轴或放宽30秒。8项完整字段／随机／回退对照已过，候选网页在收口，见VISITOR_NATIVE_PLAN_STATE.md。

## 2026-11-09 AfterSkill全队属性与治疗有限预览

唤灵1900340和药草大丰收1900350的当前12对象完整图形成10档preview，新增可选profile.nativeAfterSkillEffects，policy为source-after-skill-party-effects-reference，保存原根、三元素来源及技能定义。新增来源历史afterSkillPartyEffects与nativeAfterSkillEffectDefinitionsSource，不覆盖旧BeforeSkill或其他机制来源；当前仅preview，尚未合并生产数据。

原技能停止回执AfterSkill6交同一Native队列，全队属性与治疗保留引用顺序、档位和来源。新增可选nativeAfterSkillEffectsEventId连到原回调、属性生命周期和治疗来源；公式104读取治疗来源MAXHP，108读取受疗者MAXHP，继续复用原生命上限／过量治疗／最低1点／治疗后通知。原BeforeSkill报告字段保持。保存v19、Project／Action与报告schema1不变；这两个条目的正文和原生图差异不由UI猜补。

当前已合并10profile／6定义，其他445／10套／原22定义及旧来源历史保持，总28；产品等于preview。新AfterSkill同步触发日志带真实stoppedSkillId／stoppedSkillSlot／skillTermination／nativeSkillStopPolicy，原结果弹窗可显示技能停止来源。143相关检查、34核心场景与实际Worker／A0已过，网页候选在验；原入口尚未更新。完整Worker对照证据沿原probe复用并压缩为json.gz，未新增运行时存档格式或Project字段。

本批后续已完成原址范围验收：8份实际网页完整JSON及双A0、20实看图和原服务身份收口，原5186为991064B、API89950440B／54。保存v19／报告schema1保持；详情HEALING_SOUL_ACCEPTANCE.md。下一两份五谷／宵祝preview只为独立配置审计，尚未更改生产结构或当前验收版本，远古slot条件缺口明确保留。

## 2026-11-09 通用灵子：实际停止槽位条件与回放日志归属

编译器／有限合并器仅在AfterSkill6允许条件类型6（非负整数技能槽），原装配事件从已验证nativeSkillEvents映射取真实slot。保留原conditionMode，远古原图为slot4 OR Tag4；没有新增条件执行器或Project字段。三条preview仍未合并，原工作台未更新它们。

新增组合核对发现Native回放整体替换journal会抹掉计算器期HP／时间观察器追加行。原回放现在追踪自身行的对象归属，替换自身行并保留外部已结算回执；不改三值公式、执行计划资格或时点。真实完整JSON／连续计数回归在验。保存v19、报告schema1保持；修复可能补回此前遗漏的周期来源记录，不把“数值相同”当旧日志完整。

三通用后续已范围验收：12份候选／原址严格整报及属性消融、24实看图、130HTTP及原服务身份通过。COMMON_SOUL_ACCEPTANCE.md／final-health为范围依据，原5186为991454B；不改变保存或报告schema，也不代表全23完成。

## 2026-11-09 装配实际主控条件与多根累计消费

仅在AfterGet10允许条件14参数0。原Native接收者回执把holderOnField（实际主控）传入既有事件器；需要此条件的携带者另带holderAlive，读取现有actorHpBaselines／原生初始HP／培养面板满血参考。本场景无来袭与死亡转换，不将未知状态当true，未装备该条件的旧报告不增加此生命字段。

有限来源profile增加可选nativeAccumulatedConsume（policy、rootSources、elementSources、skillDefinition），把装配独立根交现有cnAccumulatedConsume监听共享Player真实印记爆发。原生根与子属性沿同一ownedLevelParameters应用等级覆盖，子来源增加causedByConsumptionId／consumingActorId／consumingActionId；不另建计数、时钟或伤害公式。有限编译器逐一核实际Self根，未绑定累计消费根的月下不再被单个已编译Trigger误报supported。

本轮preview15档／4定义尚未合并或网页验收。现有Project／Action保存v19及报告schema1保持；新增元数据属于当前装配来源与结果因果信息，不是用户必须填写的排轴字段。

后续源Worker核查补充nativeAfterSkillProperty（policy、elementSources、skillDefinition）：将月下／恶作剧的普通实际停止属性也交既有Native停止观察器，沿resolveCnElementReferenceLifetime累计世界缩放时间。当前preview新增定义为8、总36，旧28保持；真实5秒属性在Q缩放期间可延至6920ms，不再由通用事件器按固定墙上5000ms到期。结果继续用原sourceIdentity.elementLifetime，不新增存档字段。两条原生停止五档与两个源Worker回归已过，产品与网页尚未更新。

本批现已合并15profile／8定义，24参考场景与完整Q上下文27普通已过；其余440profile／10套／旧28定义保持。只有实际source-controlled-hero-shared-consume-reference记录器且原生sourceDurationMs=-1时，activeLoadoutEffects.permanent修正为true，其他Native policy的原判断保持。记录器在原装配生命周期表明确显示“开始记录”，常驻记录与5秒／15秒属性增益分别说明；当前统计对象／存档schema保持，不新增用户参数。

## 2026-11-09：独立累计消耗装配

1901110／1901160各五档接入既有 `nativeAccumulatedConsume`；纯记录器图保留空 `rules`，不合成虚假的施法事件。当前产品只增4个原生定义（总40）及 `source.accumulatedConsumeProperties` 来源项；其他445品阶、10套装、原36定义保持。装配生命周期继续沿既有 `causedByConsumptionId`、实际接收者与原生寿命投影。报告标题按灵子、携带者和消费因果去重；向三名角色施加仍是一次触发。保存v19和报告schema1均保持。

## 2026-11-09：有序目标准入与重击开始装配

在运行时将现有 `targetInjections.elementState` 及世界元素时钟传给有序准入，使用同一目标元素执行器在实际作用顺序下读取Boss层数。现有 `sourceAdmissions` 形状不变，最终结算用当时真实目标层数核对回执，不重新抽样。风语之愿启用 `nativeBeforeSkillEffects` 的自身重击属性来源，五档及19006000／19006001两个原生定义接入，原450档、10套、40定义保留。保存v19和报告schema1均保持。

唯一API89993608B／54，cn-boss候选992460B；原站未更新，本批网页完整范围尚未收口。首轮准备脚本计数与窄屏测试表定位错误均按实际前端行为修正；保留35输入／27普通与原时限，月下整移超时证据保留，不把迟到回执或源数值通过记成网页通过。

## 2026-11-09：技能开始的队伍属性共用原生结算

装配 `nativeBeforeSkillEffects` 复用原角色 BeforeSkill 监听器、AllHero 接收者和原生属性生命周期；当前允许来自完整图的平坦全队属性配置，技能 Tag 读取实际 control，角色技能 ID 条件维持原语义。未来之星五档、复奏之章四件套的绑定由现有生成器按形状产生。装配来源可在效果报告 `sourceIdentity.setId` 标识四件套；技能开始治疗有可选 `actorHealing[].nativeBeforeSkillEffectsEventId` 以区分实际治疗。保存v19与报告schema1不变。

## 2026-11-09：获取元素回能与同刻运行期结算

`nativeAfterGetEffects` 从当前完整图绑定普通SP叶到同一个原生监听器。实际Hero获取回执包含元素标签、主控及来源；普通SP沿现有`actor-sp`的公式、时钟、Q16封顶和同池扣费。报告 `effects.ownSpRecovery` 对这类回能附实际 `nativeElementGet`、`sourceActorId` 和可空 `causedByHitKey`，接收者仍为 `actorId`。

原生三值 `afterApply` 可以返回已登记、同刻且有父包身份的普通SP；复用初始包到delta的转换，在父HP/削韧结算后即时入原队列。按真实获取/监听身份避免重放重复。无运行期插入的旧事件顺序和ID保持。召唤火印记准入和同一账本使用共同衰减能力约束，保留无衰减声明的短窗限制。保存v19、报告schema1不变。

## 2026-11-09：技能开始的短时 owned 属性和共享盾

`nativeOwnedBuff`复用现有BeforeSkill和Add型父子执行。精打细算的永久子属性仍归有限时父Buff，等父到期清除，不写入静态面板。耕种之时通过 `nativeBeforeSkillEffects` 的共享盾形状启用有序盾事件；实际Player实例按受盾者面板计算增量、按原施法者面板和原档位计算上限。原盾账本新增仅由实际原生事件发出的 `overlie`，保留同一物理实例并更新排序时刻；切人继续走原移除/转入。层报告记录施法来源、实际受盾者、叠加增量/上限及转移前后盾ID。保存v19、报告schema1不变。

## 2026-11-09：技能开始及伤后槽位的削韧属性

`nativeBeforeSkillEffects` 的Self属性可复用已核 `sourceLifetimeReference` 的clear74实际退场清理。`nativeAfterDamageProperty` 可按实际已结算伤害的原生技能槽/标签绑定无离场清除的时限属性，沿同一AfterDamage回调、原生时钟和叠层，不改触发包。报告 `effects.equipment` 的可选 `damageSlotChecks` 保留来源技能、槽位、期望值和结果；旧AfterSkill槽位检查仍走独立的停止回执。保存v19、报告schema1不变。

## 2026-11-09：普通技能属性图

`nativeSkillProperties` 记录已验证原生监听根、完整属性叶引用及拥有技能定义。生成器由实际控制、根注入、条件和目标发现，档位覆盖在原生载荷执行时绑定。原属性执行器支持同元素内多个无条件属性行；队伍收件人按实际本地角色成员和存活参考。报告重用技能开始/停止回执 ID，套装回执可带 `setId`；属性生命周期仍读原元素时钟。保存v19、报告schema1不变。

## 2026-11-09：固定场景装配投影

`nativeFixedSceneEffects` 保留完整原生定义引用、可达根和空分支依据；仅随现有固定Boss声明参与装配，原全局支持位保持。运行时用同一监听/属性队列处理保留分支，拒绝越过当前场景约束的来袭与实际弹反回执。报告已解析效果可附 `scopeNotice`，界面明确条件；无额外保存字段。保存v19、报告schema1不变。

## 2026-11-09：独立 Pet 搭档和停技回执

固定Boss Worker可选输入 `petDeployments` 与 `petCommands`，编译至同一合约的 `nativePetCommands`。共享世界按实际Pet实体执行205/206，输出在 `nativePets` 保留指挥/能量/停技及来源；仅实际Pet命中的三值行附独立 `sourceIdentity`。角色和奇波可在同一元素队列读取彼此停技，Pet(9)、SelfPet(13)、Self(0)和ControllingHero(3)按实际目标执行。保留所有无出战及未实现场景限制。保存v19、报告schema1不变。

## 2026-11-09：工作台奇波指挥草稿

复用 `projectTransport` 持久化可选 `cnPlanningPetByCharacter`（奇波ID、等级、初始能量）；指挥仍是已有 `skill` 草稿。Worker从已准入Hero槽5起手生成独立Pet指挥回执，回执可附 `heroActionId`，保留Hero主动作和Pet停技的两套事实。周期按实际SelfPet接收者及原元素时钟，属性来源记录 `clearExecutorEntityId` 和原clear80。旧存档不含该字段时默认不出战。保存v19、报告schema1不变。

## 2026-11-09：Pet留场与消隐回执

`nativePets.fieldEvents` 记录已接的普通Pet留场、真实停技后的退场和消隐；与Hero切人动作及停止事实独立。普通Pet消隐只改变显示/碰撞，不构造 `ExitBattleField`，元素执行者与清除标记保留。保存v19、报告schema1不变。

## 2026-11-09：治疗后装配效果的来源与回执

`nativeAfterHealEffects` 只绑定原生监听根、载荷引用和拥有技能定义。三类技能通过共同的施疗方事件 44 分发，按实际受疗目标或施疗方执行。装配报告带 `nativeAfterHealEventId` 与实际治疗 `hitKey`；回能记录 `kind: native-after-heal-sp`，可追溯施疗实体、实际受疗者和结算值。原存档 v19、报告 schema1 不变。

## 2026-11-09：切入属性来源

`nativeSwitchProperties` 绑定装配中完整的切入根与属性叶，可与同一套装的其它伤害规则共存。报告的装配事件和属性 `sourceIdentity` 记录 `nativeSwitchEventId`、`switchRequestId`。成功切人但无实际星携施法时，切入效果 `actionId` 可为空。原存档 v19、报告 schema1 不变。

## 2026-11-09：共享属性接收者

共享属性的运行回执可带 `teamProperty`，以同一个来项 ID 区分 Player 实际结算和各英雄复制。效果保留原施加者、接收者及独立寿命，Player 不作为可操作角色。原存档 v19、报告 schema1 不变。

## 2026-11-09：元素获取效果来源

`nativeAfterGetEffects` 增加普通属性的来源形状，包含监听根、元素引用及拥有技能定义。属性命令和报告沿用 `nativeElementEventId`，能追溯实际取得元素的英雄和原始施加者；全队分发按每个真实接收者的更新顺序到期。原生回能入口和保存 v19、报告 schema1 保持。

## 2026-11-09：会心属性图和实际回执

`nativeCriticalProperties` 绑定原生会心监听、属性叶与拥有技能定义。装配触发和属性寿命带同一个 `nativeBeforeCriticalEventId`，属性来源另含 `causedByHitKey` 与 `calculationPhase: before-critical-multiplier`。仍使用保存 v19 和报告 schema1。

## 2026-11-09：普通伤害属性图

`nativeDamageProperties` 记录来源图的伤前／伤后根、属性叶、拥有技能及根清除旗标。混合装配只接已绑定的根；条件回执保留实际目标层数与技能槽。报告用 `nativeDamagePropertyEventId` 和 `causedByHitKey` 关联触发与属性变化，`calculationPhase` 区分本击前及当前 HP／削韧后。保存 v19 和报告 schema1 保持。

## 2026-11-09：奇波命中回能报告

`nativePets.hitRecovery` 按实际命中、恢复 ID 和接收搭档记录共享、原始 `petRecoverSp`、生成／实际入账量和能量前后值；`nativePets.instances` 增加 `initialSp`，`remainingSp` 为命中回能及实际费用结算后的余量。用于指挥判断的已结算前缀是内部运行证据，不由存档声明。保存 v19、报告 schema1 保持。

## 2026-11-09：混合属性根与直接拥有等级

`nativeSkillProperties` 与 `nativeDamageProperties` 可共存，根分别保留原始引用，注册时按同一控制的注入顺序分配身份。没有独立 `skill` 行且有同版精确等级时，图可带 `directSkillLevel`（`id`、`skillId`、`level`、`subSkillId`）作为直接参数来源。仍使用原施法／伤前回执和寿命字段；保存 v19、报告 schema1 保持。

## 2026-11-09：实际伤后目标属性

需要敌方库存的 `nativeDamageProperties` 增加 `requiresTargetState`。固定场景已声明当前目标和来源存活时，以实际伤后回执向原目标库存注入属性，报告保留 `nativeDamagePropertyEventId`、`causedByHitKey`、清除旗标和目标到期原因。到期仍显示为到期，覆盖和移除按真实目标库存事件记录。保存 v19、报告 schema1 保持。

## 2026-11-09：佩戴者登记的有限敌方击破监听

`nativeTimedTargetBreak` 保存原计时根、短监听及目标属性定义，按固定 Boss 声明准入。佩戴者队列给目标事件传递真实登记窗口，报告以 `nativeTargetBreakEventId`、`targetBreakListenerId` 和 `causedByHitKey` 连接实际击破、监听实例及属性寿命。保存 v19、报告 schema1 保持。

## 2026-11-09：计时读取佩戴者的技能属性层数

`nativeTimedProperty.propertyLayerSources` 保留对同一控制内原技能属性叶的引用，可与 `nativeSkillProperties` 共用一个装配激活。报告区分施法和计时的回执，有限计数耗尽时保留实际父子清理原因。保存 v19、报告 schema1 保持。

## 2026-11-09：受击词条的场景装配投影

`nativeFixedSceneEffects` 可附在有原显式受击规则的词条上。新增投影只说明固定无来袭范围的可达性；保留旧 `rules`、`actorHpReaction`、原始参数及自动支持位。保存 v19、报告 schema1 保持。

## 2026-11-09：伤害监听来源与编译审计

现有 `nativeDamageProperties` 可引用按实际佩戴者 `Source(2)` 登记的原根；监听对象与接收目标分别来自原图和实际回执。生成审计新增 `teamRootShapeCoverage`，按原始事件、登记对象、条件类型及效果目标和种类统计档位根绑定。它只用于批量发现，不参与产品准入。保存 v19、报告 schema1 保持。

## 2026-11-09：奇波普通施法候选回执

固定 Boss 合同显式选择 `ordinaryCastReference` 时，候选报告的 `nativePets` 可包含 `native-pet-ordinary-response`、槽 1 起停及 `pendingProjectiles`。普通施法以 `nativePetResponseId` 与实际 `heroSourceActionId` 关联；待验证的弹体发射不创建 HP 包。默认工作台不启用该候选，保存 v19、报告 schema1 保持。

## 2026-11-09：实际奇波普通弹体与命中来源

默认火灵仔来源带当前固定场景的 `runtimeReady` 及点接触策略。`nativePets.projectiles` 记录实际世界出生，命中来源保留 `nativePetBulletInstanceId`、`nativePetProjectileRequestId`、`projectileOriginTimeMs` 及 `heroSourceActionId`；独立奇波命中仍不把触发的英雄动作当伤害执行者。保存 v19、报告 schema1 保持。

## 2026-11-09：原生固定属性的叠层实例来源

符合源形状的 Overlying 属性命令可带 `sourceIdentity.stackPayloadPolicy`，生效实例保留首次应用的属性及来源，之后的回执仍保留实际触发者。装配生命周期刷新行的可选 `activeStack` 描述实际使用的来源、档位、属性和到期；原 `sourceIdentity`、`modifiers` 继续表示触发来项。保存 v19、报告 schema1 保持。

## 2026-11-09：技能根与独立累计消费根可共存

同一等级投影可同时引用已有 `nativeSkillProperties` 和 `nativeAccumulatedConsume`，按当前控制图覆盖不同根。普通停技属性迁移后移除同一根的旧 `nativeAfterSkillProperty` 绑定；其回执使用已有 `nativeAfterSkillEffectsEventId`，独立消费仍用实际消费回执。技能原始数值、覆盖行与公开存档字段不变，保存 v19、报告 schema1 保持。

## 2026-11-09：技能持有条件的回执

`nativeSkillProperties` 可绑定已有 `nativeOwnerQueries`（共享印记）或同控制图的 `layerQueries`（实际持有属性）条件。报告 `ownerElementChecks` 保留实际读取的层数和公式结果；普通属性条目可带 `attributeId`／`calculateType`。因技能标签不符而未运行公式时不生成读层回执。保存 v19、报告 schema1 保持。

## 2026-11-09：技能属性的固定战斗寿命

`nativeSkillProperties.requiresBattleLifecycle` 标记已编译的清除位 66 属性图，只有已声明在战及来源存活才启用原生时钟。应用回执保留 `clearType`、`clearPolicy`、`clearSourceActorId` 和原 `elementLifetime`，普通角色退场不会合成死亡或战斗退出。保存 v19、报告 schema1 保持。

## 2026-11-10：伤害属性的实际目标条件

`nativeDamageProperties.targetElementSources` 是派生的目标元素定义引用；固定战斗中的实际持有层数从已有目标状态读取，引用自身不创建印记。装配报告用同一实际命中的 `nativeDamagePropertyEventId`，并分别保留每个来源根的回执和目标条件名称。普通属性的接收者、叠层、到期和来源退场仍沿原生效果调度。保存 v19、报告 schema1 保持。

## 2026-11-10：伤前持有层数与召唤行为随机参考

伤前原生属性回执可带已有 `ownerElementChecks`，记录实际佩戴者、当前持有层数及公式判定；不满足前置技能标签的命中不制造查库记录。固定场景的召唤 AI 参考抽样与英雄元素准入分别推进，不新增用户输入或存档字段。保存 v19、报告 schema1 保持。

## 2026-11-10：伤前全队属性和没有接收系统的回能回执

原生伤害属性的来源可带 `nativeDamageEffectTargetType`，供报告结合已有伤前相位展示全队调谐强度。固定范围内的已知召唤实体若通过普通回能元素的准入但无实际接收系统，原生层可记录 `source-recover-sp-no-receiver-system`，没有任何英雄资源包。预排统计仍是运行时内部信息。保存 v19、报告 schema1 保持。

## 2026-11-10：共用印记包的目标回能回执

目标侧 `effects.targetElements` 可带 `target-sp-no-receiver-system`，保留实际固定 Monster 的 `targetId`、通过准入的来源和尝试值。此项没有生成回能轨道包；消耗库存及其它同包载荷独立结算。保存 v19、报告 schema1 保持。

## 2026-11-10：常驻装配属性的原生开场来源

等级投影可带 `nativeInitialProperties`，引用实际 Self 属性根和拥有等级来源。原生世界在开场登记，旧显式输入仍使用原 `initialEffects`；同一自动作用域只执行一份。报告用现有 `sourceIdentity` 记录 `source-preloaded-owner-property-reference`、等级覆盖与原始清除标志。原始寿命 -1 保留为常驻，标志 74 的实际离场按原生移除回执展示。保存 v19、报告 schema1 保持。

## 2026-11-10：伤后自有 Buff 与已结算命中关联

现有 `nativeOwnedBuff` 原始根可在原生层登记伤后自有 Buff。报告 `effects.equipment` 中相应触发携带 `nativeAfterDamageOwnedBuffEventId`（即实际伤后回执 ID）及 `hitKey`；Buff 来源沿用同一回执与实际拥有等级，清理沿父子实例。回放用最新原生记录替换上一次，显式旧记录仍按原入口。保存 v19、报告 schema1 保持。

## 2026-11-10：伤后回执的实际接收者阶段

同一 Item 命中的 `sourceSequencePath` 在原伤后阶段中区分实际攻击实体与转发 Source，前者全部处理完才进入后者。报告继续用同一 `hitKey` 关联盾、HP、物件载荷及主人装备回执。保存 v19、报告 schema1 保持。

## 2026-11-10：原层数及实际奇波的共享属性回执

原 `effects.layers` 的 `teamProperty` 可有 `copiedToPet:true`，实际接收者仍用 `targetEntityId`，与 Hero 副本使用同一 Player 来项 ID。来自层数控制的属性继续记录 `layerControlSource` 与实际 `layerCount`。保存 v19、报告 schema1 保持。

## 2026-11-10：共享父 Buff 来项与归属

报告 `effects.layers` 可有 `native-team-buff-application`，携带实际父层数、期限与可选 `teamBuff`（来项 ID、Player ID、是否 Hero 副本）。属性子项及到期沿同一来项与真实接收者追溯。保存 v19、报告 schema1 保持。

## 2026-11-10：瞬时队伍回能的来项与接收者

报告 `effects.ownSpRecovery` 及相应 `effects.layers` 可携带 `teamSpCopy`（来项 ID 和 Player ID）。`native-team-sp-player-execution` 记录原来项的 Player 执行，普通 SP 只按各 Hero 的实际执行者和接收者入账；原请求量与封顶后的实际变更分别记录。百分比共享继续用原 `teamSharingReference`。保存 v19、报告 schema1 保持。

## 2026-11-10：共享治疗与父项来路

报告 `effects.actorHealing` 的实际英雄治疗及相应 `effects.layers` 回执可携带 `teamBuff` 和 `parentElementId`。`native-player-heal-execution` 记录原来项在声明零生命容量的 Player 上实际入账 0，并产生 `healingReceiverKind: 'player'` 的 AfterHeal；Player 不列入英雄治疗账本。英雄行保留实际施疗者、受疗者、封顶和过量。保存 v19、报告 schema1 保持。

## 2026-11-10：共享父项的继承结果与副本状态

报告 `effects.layers` 的 `native-team-buff-application` 记录准入；由切人参考重发时，`teamBuff.inheritedFromTeamBuffId` 追溯上一次来项，新 Hero 副本的 `inheritType` 是实际执行时的状态。未通过准入的切人记为 `native-team-buff-inherit-rejected`，不列作继承成功。已有原生来源、属性与到期字段继续区分实际接收者。保存 v19、报告 schema1 保持。

## 2026-11-10：条件独立共享属性的层数与来源

实际条件独立共享属性行可带 `stackAfter`（实际结算后层数），`layerCount` 仍为来层。`teamProperty.parentTeamBuffId` 关联父项来项，`teamProperty.receivedFromEntityId` 记录该次执行子项的 Player 或 Hero；属性仍按其实际接收者与自己的到期执行。报告层数列在有 `stackAfter` 时显示该值。保存 v19、报告 schema1 保持。

## 2026-11-10：共享父项的拥有属性层数

共享父项下的 Overlying 属性也可带 `stackAfter`，用于棺材升层后实际生效的队员层数。零弦的拥有子项有独立截止，六弦由父项清理；两者都以现有 `teamBuff`、`parentElementId` 和 `lifetime` 追溯。报告列名使用「层数」，保留来层字段与保存 v19、报告 schema1。

## 2026-11-10：拾取共享治疗的原接收者

拾取共享治疗使用 `teamBuff.receivedFromActorId` 表示实际拾取者；`sourceActorId` 仍是施疗者，治疗行的 `actorId` 是各 Hero 实际接收者。同帧两次独立实体拾取分别有各自 `teamBuff.id`。仍用现有生成、入账、过量和 `parentElementId` 字段，保存 v19、报告 schema1 保持。

## 2026-11-25：公测来源与伤害规则

现有 v19 草稿的 `cnPlanning.source` 可记录 `cn-pc-3217420-planning`，报告 schema1 的 `identity` 同时记录公测数据与计算版本。无头输入用同版本 `nativeDamageGameTable` 编译场景内的 `cnDamageProfile`。该数值规则属于运行时派生数据，草稿继续保存动作输入与来源身份。

## 2026-11-25 轨道持有 Buff 的免疫与表现投影

`effects.layers` 的标签免疫回执用 `immunityTagIds` 记录来源标签，生效行的 `dispelExisting` 区分两种原生免疫方式。子项解除行沿用原元素、来源动作与实际时点，并带相同标签供原工作台显示。轨道持有 Buff 的应用与移除归入 `effects.sourceBuffs`，`sourceIdentity.nativeBehaviorWindow` 记录行为结束，实际解除按 `remove` 行读取。武器流光等单位专属表现来源行可带 `presentationUnitId`。这些字段属于报告 schema1 的派生记录。

## 2026-11-25 公测动态调谐来源

托管布局导出用 `runtimeEnums.EStackElementType` 保存原生枚举值。角色运行缓存以 `runtimeElementDependencies` 记录调谐常量、枚举和默认元素依赖，并按 `build`、`sourceSnapshotId` 与本次计算绑定。队伍最近调谐和两类增强回能沿用报告现有的印记与 `ownSpRecovery` 回执。

## 2026-11-25 本人伤害过滤与拥有属性

自身伤害被动作免疫拦截时，`effects.layers` 的 `native-timed-element-filtered` 回执保留伤害元素和本人接收者，并带 `filteredByElementId`、`immunityTagIds` 与来源键供工作台显示。拥有的 Cover 属性记录 `ownedBuffApplicationId`，便于父项按其实际子实例解绑。队伍属性沿用原技能等级覆盖与效果回执。

## 2026-11-25 原生击破接收与基础调谐强度

敌方实际进入击破状态后，已登记的英雄监听通过同一个队伍效果队列接收事件 27。属性行保留原施放动作、实际接收者、技能等级覆盖和击破命中来源。公测手填参考属性的 229 取自本来用于伤害计算的调谐强度参考值，供来源基本值查询。棺木武器图与召唤物实例一同装配，冻结来源可记录 `disablesPetCatch` 标记。

## 公测奇波来源与指挥

动作目录和出战奇波按 `sourceSnapshotId` 取对应来源。3217420 的奇波合同携带同版本 `fieldSource`，供现有奇波实例、切人时钟及回能重放读取。草稿沿用 `cnPlanningPetByCharacter` 记录 `petId`、`petLevel` 和 `initialSp`，战报沿用 `nativePets` 保留施技及能量回执。

普通响应的 `ordinaryBulletGraph` 由当前奇波槽 1 控制闭合弹体与伤害叶。`fieldSource.ordinaryProjectilePoses` 绑定同版 prefab、动画状态和入场偏移。报告的 `nativePets.projectiles` 保留实际出生时点，扣血流水通过 `nativePetBulletInstanceId` 与出生记录对应。

## 公测目标合击窗口

共享草稿基线以可选的 `targetJointStrikeEnemyId` 指向当期敌人表来源。运行时把该敌人的百分比阈值和局部计时加入现有击破参考。战报的 `targetWeakBreak.jointStrike` 记录来源、窗口类型、实际韧性阈值和开放、关闭时点。

星结合击沿用技能草稿。编译结果在 `postCounterInputs[].jointStrike` 保存实际采用的窗口、英雄与奇波身份、输入时点和配对起手时点。英雄与奇波命中沿用原伤害流水，奇波 601 保留独立施法实例。目标状态变化以 `little-breaking`、`little-ending` 表示小击破及结束期。

## 公测奇波多来源与箱形弹体

公测奇波缓存位于 `src/data/generated/cn-pet-sources/cn-pc-3217420-planning`，按出战奇波 ID 独立加载。队伍中的每只奇波从对应缓存读取 `ordinaryProjectilePoses` 与实际伤害元素。箱形弹体的几何绑定携带原生碰撞尺寸、旋转和补偿字段。角斗蜥的固定目标体积来自相同版本 prefab 登记的胶囊体。

## 公测角色与奇波双轴

草稿继续保存原有的指挥及星结合击技能输入。公测工作台将指挥转为现有奇波调度队列的 `commands`，保留原输入 ID、所属角色和时点。占轴预览新增 `nativePets.receipts`、`nativePets.stops` 及合击配对的 `postCounterInputs`，供原时间轴显示实际奇波施法。自动跟招和合击的奇波侧动作由这批回执派生，合击两侧共用一个可编辑输入 ID。

## 公测奇波批量来源

`normal-companion-source-slot-catalogue` 保存原表编排后的技能槽、当期各档位行、共享弹体图和 AI 选槽来源。`aiSource` 绑定固定目标可施法参考中的原生检测节点，运行时用实际冷却组、响应标签和优先级选槽。奇波的直接元素回执沿用队伍属性、Buff、印记和治疗队列。工作台目录通过批量回放回执生成，草稿继续以奇波 ID、等级和初始能量保存选装。

## 公测奇波连线弹体

链接及端点的出生回执在 `bulletSpawns[].nativeLinkShot` 记录发射器、源链接 ID 和 `role`。端点记录 `shotIndex`，链接记录 `startId` 与 `targetIds`，结算沿用奇波的 `nativePetBulletInstanceId` 关联实际扣血。时间轴仍从奇波施法回执派生自动跟招，草稿恢复后按原输入重放链接与命中。

## 公测奇波弹道与同帧停弹回执

`spatialProjections[].proof.sameTickMotionSwitchAfterChildEmission` 记录固定命中参考中已先发射独立子弹、同帧存在独立停弹条件的证明。`childSpawnCount`、`knownStopMs` 与 `bulletSpawns`、`bulletStops` 对应。射线状态未绑定时，`spatialOutcomeResolved` 保持 `false`。草稿沿用现有动作输入。

`bulletPoses` 可记录奇波子弹采用的父弹体当前矩阵、已同步 Transform 和发射器初始化矩阵。`bulletControllerContacts` 记录会改变弹体运行状态的 Boss 盒形接触，`initialLogic` 标记首次移动前的查询。`bulletSpatialConditions` 保留已执行的胶囊射线及其起点、方向、距离和结果。默认命中伤害叶继续通过 `nativePetBulletInstanceId` 对应实际的派生弹体。

圆柱条件在 `bulletSpatialConditions` 保留来源坐标、轴向及径向距离、成功次数和当次接收者。子发射的 `nativeRangeTargetId` 对应条件收集的实际目标。`bulletRangeLinks` 保留同一收集结果触发的单目标连线及其子元素回执。`bulletPoses.launchRoot` 可引用同版位移曲线及发射帧，草稿继续保存原有动作输入。

已绑定范围目标的恒定半径球形弹体可产生 `bulletSweptContacts`，记录固定参考中实际通过的扫掠对象及发生时点。目标瞄准点 `hitPoint` 源于同版 prefab，圆柱选敌仍读取单位原点。奇波自身恢复沿用 `actorHealing`，通过 `nativePetHealingInstanceId` 绑定实际施疗实例，并在 `targetEntityId` 保存受治疗实例。

奇波固定参考的 `unitCapsules` 可附带 `additionalCapsules`。同时注册的普通和精确命中胶囊参与同次查询，按目标实体归并接触。具有验证过的发射位姿的移动友方球形弹体复用 `bulletSweptContacts` 及 `nativePets.friendlyContacts`，之后沿用友方治疗和属性队列。固定场景的 `controllingHeroPosition` 供读取前台英雄方向的发射来源使用。

`bulletTerrainContacts` 记录地表接触的球体扫掠、逻辑时点和弹体来源。`nativePets.terrainDeployments` 归并同次触地的派生链、实际友方接收者和逻辑停止状态，供战报显示到期或仍待结算的弹体。友方弹体的直接回能继续进入原奇波和角色资源账本。

奇波弹体的 `effects.consumePacks` 回执保存实际奇波、施法、弹体实例，派生伤害保留同一来源链。印记选择与扣除沿用玩家共享库存，风印直接回能沿用奇波资源账本。

奇波战报按实例展示现有 `nativePets.formEvents` 里的形态切换时间和形态序号。定时切换沿用来源技能的定时元素，下一次对应槽位施法按当时选中的来源播放器执行。草稿沿用现有奇波与动作输入。

目标冻结的施加与结束进入 `effects.targetElements`，共用控制事件 ID。来源解冻攻击在扣血行保留 `sourceIdentity.sourceControlRelease`，记录实际冻结、解除原因及原施法归属。原生 Zero 类型保留攻击事件，扣血为零。

贴地跟踪弹的 `source-shooter-pose-reference` 保留发射点矩阵。受控制分支使用的球形碰撞记录进入 `bulletControllerContacts`，保留上一查询球心、当前关键帧球心和半径。累计行程与条件结果进入 `bulletSpatialConditions`，通过同一弹体实例和逻辑时点关联扣血来源。

返程奇波弹体的 `bulletSpatialConditions` 增加 `source-pet-owner-capsule-probe` 通过记录，包含弹体实例、原生分支、逻辑时点及胶囊目标。战报按弹体显示首次回程接触。混合阵营弹体按实际接触先登记原生触发次数，`bullet-element-recipient-filter` 记录接收者掩码拦截的元素与实际接触目标。敌方进入 `effects.targetElements`，友方进入 `effects.elementFilters`。暴击伤害沿用既有队伍属性和定时增益账本，草稿继续使用已有奇波与动作输入。

`bulletRotationResets` 记录原生重置动作的弹体实例、所属分支、发生时点、旋转与正向，子发射继承当时的弹体位姿。`bulletSpatialConditions` 记录平地射线的采样位置、方向、地面高度与交点距离。所有者距离条件使用弹体出生时由施法者局部偏移生成的坐标，贴地抛物线的累计距离按装饰器实际提交的位移递增。

`nativePets.banishEvents` 按奇波实例和施法记录原生不可选中、碰撞禁用及恢复。固定区域的属性和治疗沿用同一元素队列，区域清理按来源实例释放各接收者的子效果。奇波合击槽可携带来源 `spCost`，实际起手的扣费记入现有 `energyBefore` 和 `energyAfter`。

公测奇波的通用施技召唤物经同一 `summoned-item-cast` 路径执行。该类 `origin` 记录原施法回执、奇波实例和施法 ID，`attributeSnapshot` 记录无标签出生属性及来源实体。V2 `useSelfSource=false` 时，命中 `sourceIdentity.executionEntityId` 指向施技的 Item，`attackerEntityId` 和 `sourceEntityId` 指向奇波，伤害沿用奇波命中时的属性。`summonedItemSettlements.sourceEntityId` 供战报显示召唤者。图 `Finished` 后的延迟终点记录为 `graphDestroyAtMs`，并与源配置寿命比较得到固定参考内的实际结束时点。

公测固定 Boss 的 `sourceSkillCooldown.localCooldownReference` 记录客户端来源、无服务端冷却回写的取值范围及静态装备属性 ID。该引用进入冷却可用时间回执和相关装配战报，装备原值保留在原有装配属性组。字段属于计算合同与只读报告投影。旧草稿按各自的来源恢复。

公测方案的 `projectTransport.cnPlanningReferenceBaseline.targetEnemyPreset` 可保存 `{ enemyId, packId, level }`。未选择时沿用手填目标。生产目录 `cn3217420EnemyCatalog.json` 保存按敌人链接的配置包、基础模板、等级成长和分段权重。恢复方案和开始计算时均按来源重新解析。`targetEnemyPreset` 战报投影标注实际使用的生命、防御、初始韧性和模板行，手填目标参数不随预设选择改写。

## 2026-12-02 公测轴上复盘投影

- 公测规划的完整 Worker 战报附带 timelineReview。投影从同次结算读取命中身份、实扣与上限裁剪后的三值、Buff 实例事件，以及角色冷却池和奇波技能自身冷却写入。时间归一为工作台原有的毫秒时标。
- Buff 区间按实例与目标分段。同刻只绘制该时刻最后一个有效层数，详情保留逐条收据。入账曲线使用实际状态，奇波能量按出战实例归属。冷却展示实际恢复边界或轴末续存。
- 复盘选择和数据随已提交输入匹配。改轴、换目标或改装配后，需要按当前输入计算复盘。占轴拖动仍使用轻量预览。草稿与项目保存合同沿用原字段。

## 2026-12-02 公测队伍槽位视图

公测工作台将草稿的三个 `teamSlots` 传入时间轴视图。每组按草稿中的槽位顺序绘制角色和奇波两条轨道。空轨使用槽位标识，实际动作、奇波部署与复盘继续按已出战角色归属。草稿仍保存原有的队伍槽、奇波配置和语义动作。

## 2026-12-03 公测六轴拖放

动作库指针拖动在视图内分别记录来源角色、悬停轨道和可放置轨道。指针越过错误轨道时，可放置轨道清空并取消上一处的占轴预览。落点时间和提交共用既有毫秒网格。草稿及导出仍使用原有角色、动作、起点和切人目标字段。

## 公测排轴选区与冲突定位

队伍输入检查的 `actionIssues` 将可定位的原始校验消息、简明原因与 `actionId` 一起传给时间轴投影。奇波指挥从当前结算回执读取拒绝原因。轴上按轨道和起始毫秒归并警告标记。修改整组起点、重复选区和草稿保存均沿用原动作与编辑历史格式。

## 公测固定 Boss 战报统计

完整 3217420 战报可带 `fixedBossMetrics`。`fixedWindowDps.windows` 按 `[0, durationMs)` 汇总实扣生命并以同一时长计算 DPS。`singleBarKill` 记录击杀、未击杀或无法计时，致死时附该笔 `firstLethal` 的时间、命中身份及快照下标。竞速 `appliedTotals` 取有序结算截至该笔的扣血、削韧与回能。固定窗口选项属于本次工作台会话，草稿和项目仍沿用原有保存格式。

已配置多血条时，`fixedBossMetrics.hpBars` 含各条容量、换条回执与当前条剩余生命。`multiBarKill` 使用相同的首致死结构，时间取最后一条归零。`enemyHp.currentValue` 表示总剩余生命，扣血快照的 `enemyHpBar` 记录前后各自的 `index`、`maxHp` 和 `remainingHp`。血条序号从 0 开始。原先只计算首条的报告仍可读取。

实验室本地导入合同的 `kind` 为 `cn-official-battle-log`、`schemaVersion` 为 1。文件声明 `source.region` 为 `cn`、`source.channel` 为 `official-server`，并提供 `dataBuild`、`encounterId`、`observationMs` 和 `target.enemyId`。可带 `target.packId`、`target.level`、`target.hpBars`、`target.initialBarIndex`。只有已确认事件完整时填写 `source.complete: true`。JSON 将有序回执放入 `events`，JSONL 第一行是表头，后续逐行记录回执。回执使用 `sequence`、`timeMs` 和 `type`。

| 事件 | 数据字段 |
|---|---|
| `damage` | `hpDamage`，可带 `hpBefore`、`hpAfter`、`barIndex`、`skillId`、`characterId` |
| `toughness` | `before`、`after` |
| `break-state` | `state`，沿用运行态破韧状态名 |
| `hp-bar` | `fromIndex`、`toIndex`、`remainingHp` |
| `defeat` | 终局回执身份与时间 |

实验室也支持蓝色星原采集记录恢复格式 `format: promilia-battle-recovery`、`schemaVersion: 1`。读取 `battle` 的服务器通关耗时，按 `configurationSnapshot.participants` 的十进制字符串实例编号关联 `timeline`，保留来源行与包内条目。服务器方向 `hurt_info.expanded.hp_change` 为负时计实际扣血。`SCPlayerDmgInfoSync` 的单人累计值用于核对敌方实扣。韧性取 `SCFightBreak`，换条看 `SCObjBattlePhaseInfoSync` 的已知阶段变化，死亡须 `SCObjBattleInfoSync` 同时确认生命归零和死亡状态。表内到包偏移与服务器通关耗时独立使用。

恢复报告与规范化回执均从本地文件解析。历史战斗构建未确认时只显示配置参照版本。未经确认的客户端上报不计实扣。

### 国服战报恢复排轴

`promilia-battle-recovery` 的 `timeline` 投影仍保留 `captureOffsetMs`、原行、条目和方向。工作台轴优先使用可用的协议时间，相对开战换算成 `axisMs`。缺时间的记录取到包经过时间。逐击的包内时间精度为包。`campaign` 停表开始和恢复的同步回执生成闭合标注，轴仍用经过时间。

新增可选 `projectTransport.cnRecoveredBattle`。它保存本地 `captureId`、观察占轴与停表标注。可编辑输入沿用 `actionDrafts` 的技能和切人合同。源回执、双向观测及 Buff 压缩字段落在浏览器 IndexedDB，项目导出保留动作及标注。其它浏览器打开导出的项目时，本地原始明细需要从原战报读取。


## 2026-12-07 桌面战斗录制接入

- 恢复战报 v1 增量支持 `battle.mode=recording` 和有效 `recording.startOffset/endOffset/id`；野外或半场录制可没有 dungeon/stage ID，不伪造关卡编号。既有副本导入校验保持。
- 复用既有 `createCnRecoveredBattleAxis` 与过程复盘路径，缺失停止/属性继续待确认；项目保存 schema 不变。

### 日渡尘影录制分轮

- `SceneModeChange` 界定录制轮次。每轮从 `SCBatchObjAppear` 和 `SCHeroAttrInfoSync` 获取单位实际身份，原实例编号可能在下一轮复用。
- `targetEnemyPreset.abyssRoomId` 绑定已核对的房间和刷怪对象。匹配敌人、配置包和等级后计算属性修正，固定助益接入弱点属性 221。
- 日志分轮证据和原始事件沿用 IndexedDB；工程仍只保存引用和可编辑动作。计算请求带独立的施放时刻、可用离场结束及经技能消耗校验的能量前后回执。计算轨迹记录模拟预估能量与回执的差额。
- 四间已核对房间可按刷怪对象解析预设。只读审计请求的 `recordedPropertyEffects` 保留实例、目标、等级覆盖和来源顺序，沿用队伍效果命令与属性读取。已录制命中的结算另投影为 `recordedDamageAudit`，记录原伤害行、复算值、差额和未复算原因。工程保存格式沿用既有字段。

### 公测手排的实战配置

- `projectTransport.cnPlanningPetByCharacter` 的出战条目可声明 `signatureLevel` 和以原生属性 ID 索引的 `combatAttributes`。属性使用战斗面板单位，逐属性覆盖同一奇波的模板。旧方案中的奇波等级和初始能量照常可读。
- 深渊继续使用 `targetEnemyPreset.abyssRoomId` 和 `spawnObjectId`。目标预设投影新增 `restraintByElement`，房间开场属性进入统一效果时间轴。
- 已确认相连的蓄力和松手恢复成一个带 `chargeDurationMs` 的普通动作。复盘块的可选 `chargeReleaseOf` 记录实测松手对应的编辑动作。

### 逐击伤害账本与来源图

- `cnHitProvenanceProjection.js` 为右栏和完整战报提供同一只读视图。定位键含发布版本、HP 轨、命中键、目标与原快照下标。索引按报告对象持有原记录引用，旧版和多解分别返回状态。
- 账本从同次回执读取基础、乘区、护盾及生命结算、直接归属。数值保留原值、单位、可用性和证据位置。来源图只按当前选中的命中投影，节点和边保留来源引用，筛选保留有证连接路径。
- `calculationTrace[].factor` 记录乘法步骤实际使用的 float32 操作数，保底裁剪步骤没有 `factor`。账本 `steps[].factor` 保留原值和证据引用。`skill-multiplier` 的只读基础行使用同次原生公式与已求值参数，显示整数万分比或比例；固定值、原生零伤害与非单一线性公式标为 `not-applicable`，旧报缺证标为 `missing`。
- 这些字段属于投影视图，项目保存 schema 与原战报序列化合同沿用既有格式。

### 夏儿复合重击和核心状态投影

- `cn3217420HandoffCatalog` 的可选 `compound` 记录输入控制和形态、末段控制和形态、前驱及其间隔、定弦、按住时长和有证普攻窗口。`tailStartDeltaMs`、自然长、截尾和所有转移时点均相对手输动作起点。普通连段的 `normalStage` 按实际控制及形态区分夏儿 A2/A3。
- 工作台动作投影可读 `compoundHandoff`、`display.variantName`、`display.variantKey`、`display.stage`、`display.badge` 和 `display.evidence`。复合重击使用一个手输动作，完整结算时长在 `sourceDurationMs`，占轴截尾在 `displayDurationMs`。上下文缺证时可读 `handoffVerification: 'unverified-derived-handoff'`。
- 衔接指南的 `actionId` 是手输根动作，`executingActionId` 是有回执时的末段。`status: 'verified'` 的 `safe` 是真实保伤点。`uncertainInputAtMs` 标记同刻顺序未证的绝对时点，`skipVerification` 表示保留静态候选或自然结束。未证刻度的 `snapEligible` 为 `false`。

### 非伤害动作的保效果证据

- `effectSafe` 是与 `safe` 同形的只读衔接点。它与保伤状态独立，空伤害集合继续返回 `safe: null`。`preservedEffects` 提供 `status`（`preserved` 或 `changed`）、`evidence` 和 `effects[]`。每项带实际来源、目标、触发时刻及已记录的值、层数或技能槽资格。可证明的原生寿命一并提供。
- 静态目录的 `effectSafeDeltaMs` 和效果时点均相对手输动作起点。`witnessReceiptId` 引用离线见证，运行时重放使用 `receiptId`。冷却对齐、未测手势或搭档、观察窗不足均不给静态保效果吸附点。
- 标尺项 `kind: 'effectSafe'` 使用「保效果」，追加建议使用 `source: 'effect-safe'`。角色的保伤截尾仍只读取已核验 HP 证据。项目保存与第二被动合同沿用现有版本。
- `timelineOverlays.buffBars` 可选 `isCoreBuff` 和 `coreBuffRole`，当前角色态为 `core-stance`，条件增益为 `core-buff`。两者保留各自原生 `elementId`、实例、时窗与结束原因，读取 `label` 和 `effectSummary` 显示。项目保存格式沿用既有字段。

### 复合动作的前缀与蓄力证据

- `compound.phases` 保留同一手输动作下各执行段的 `controlId`、`formIndex` 与相对起点 `startDeltaMs`。新见证覆盖 A、H、E、R 和切人，分别给出实测许可、保伤或保效果状态。需要上下文区分的 `inputWitness` 记录依次执行的输入技能、相对时刻、普攻手势和明确按住时长。未结算轴仅使用对应的已观测前缀。夏儿第二次投枪的见证按定弦绑定完整前缀。
- `later-input-verified` 表示保伤点经单点重放确认。若同时有 `uncertainInputAtMs`，它仍指向更早的未定序候选。
- 静态复合动作接 R 的已核验刻度要求当前前缀有可施放的 SP 证据。`static-handoff-ultimate-sp-unproved` 表示缺少该证据，刻度不可吸附。技能冷却修正只影响其记录的技能或槽位。
- 重击的只读投影新增 `effectiveHoldDurationMs` 与 `effectiveHoldEvidence`。证据对象包含 `inputActionId`、`actorId`、`inputSkillId`、`inputStartMs`、`source`。已结算先读本次真实按住和松手回执。静态使用 `compound.effectiveHoldDurationMs` 中核验的松手时长，来源为 `static-verified-release`。普通重击无证据时 `effectiveHoldDurationMs` 为 `null`，同帧未定序的衔接保留待核。样式占轴、自然结束与存档内的 `chargeDurationMs` 各自保留原有语义。

### 有序普攻路线

- `resolveCnStaticNormalChainPlan` 的 `ready` 回执包含按原生输入顺序排列的 `route`。每步包含 `actionId`、`startMs`、`skillId`、`controlId`、`formIndex`、`routeKind` 及可选展示形态和占轴证据。`presentationHints` 与 `actions` 按相同顺序对齐。重复控制保留各自位置，例如法兰塔末段再次执行 04。
- `normal` 是常规 A，`normal-replacement` 是仍属于连段的替换输入，`follow-up` 是由 A 许可接出的追击。`followingPhases` 可包含 `forced-auto` 子阶段，`deltaMs` 相对父输入，子阶段为只读展示。遇明确 `charged` 时在重击之前结束；该重击占据所选起手时，返回 `blocked` 与已验证的 `nextReadyMs`。`unknown` 表示执行阶段的输入语义缺证。
- 空轴支持冻结版本的各弦级路线。前置单 H/E/R 的路线按实跑弦级、入招时间、原输入与 SP 绑定。`null` 表示需要原生路径核验。显式放置维持请求的起点。路线和阶段均为静态预览字段，草稿仍保存用户的 A 输入。
