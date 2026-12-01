# 三测队伍效果：共用接收者与结算顺序

当前范围：国服 PC 2451868，固定 Boss 2 米、无来袭、默认命中。继续使用原工作台、无头核心和同一份来源数据。整角色及整队覆盖按已有验收边界分别统计。

## 以后接入的单位

1. 从客户端图绑定实际拥有者、根元素、事件、条件、目标、载荷和清除；定弦、灵子叠数、套装件数和装备品阶在这一步决定激活和参数覆盖。沿用 `TEAM_SETTLEMENT_BATCH_BINDING.md` 的批量发现和预览，已有形状直接由表生成，不在运行时代码加灵子、套装或角色 ID 分支。
2. 实际施法、命中、治疗、获得元素或切人提供本次回执。角色、灵子、套装共用原生监听和队伍接收者；`Self`、`Source`、实际目标、前台英雄、存活队伍和共享复制保持不同语义。
3. 属性、Buff、生命、削韧、能量等交给原来的结算器。只在出现未支持的原始触发、选目标或载荷规则时扩展能力；先用真实可触发的轴核正例、归零与失效条件，再批量绑定同形状来源。

## 本次统一的入口

- `resolveCnLocalHeroRecipients` 服务实际动作注入、角色／装配事件、累计消费、周期载荷和实际伤后的队伍接收者。显式 AllHero 选择存活的队伍英雄，不依据前台、来源分类或装配名缩小目标。
- `planLocalTeamElementCopies` 服务原生属性、限时父 Buff 与瞬时回能。同一个来项以 Player 为原始接收者，再按来源声明的队伍顺序复制。Tag1001 复制 Hero，已接形状的 Tag1000 还复制实际奇波。入场、离场、刷新、父项清理和 SP 账本仍由对应载荷负责。保留单人旧兼容入口、显式逐人分发和 `SPSystem.sharePercent` 的原有区别。
- 原生依据见 `aeniss-p1-source/TriggerTargetHelper-current.cs` 的 `GetAllHero`，`aeniss-p1-source/AliveElementSystem-current.cs` 的 `CheckTeamElement` / `AfterTeamElement`，以及 `aeniss-independent-source/EntityManager-current.cs` 的 `GetAllLocalHeroes`。前者选择存活 Hero，后者给出已登记的本机 Hero，分别使用不同的接收范围。
- 艾妮丝真实 112002407 印记检查送出 Tag1001 的瞬时 112002421：`SpElement-current.cs` 把普通回能送给实际执行者；`PlayerEntity-current.cs` 没有普通 SP 池，Hero 才有。Player 记分发回执，每个 Hero 按自己的上限结算。原能力没有 `sharePercent`，也不增加奇波资源。原生证据见 `aeniss-p1-source/`、`pet-current-runtime-source/`。

## 本次验收

- 真实混合队伍：枫糖在第二槽起手，同一 4.00 秒星鸣给前后台各发角色 199008314（800）、未来之星 19009602（350）和复奏之章 199999183（2000）。三条显式效果先结算，然后该帧的六弦父项 199008409 以一个来项登记 Player 并复制两人；两份 199008410 子属性各为 100，各自的父项于 24.00 秒到期。后续切到米砂有实际伤害，无待结算动作。叠数/单项归零的既有对照保留。见 `team-routing-mixed-proof.json`。
- 拾取归属：小玉实际拾取米砂产生的回复物后，风／木共享属性 480041003／480041002 各自沿 Player 来项分给两人，米砂自己的 107002286／107002292 没有生效。旧测试把两种来源合在一起，误要求后台米砂不能收到共享属性；现按各来项与实际接收者核对，见 `kat-misa-pickup-receiver-proof.json`。
- 艾妮丝：旧实现 8.74 秒只有本人 +8。现艾妮丝／佩佩／兰香子原始值都为 8，实际到账 8／8／3；没有 Player 资源项。佩佩 18.00 秒切入后能花 100 SP 放出星决，保持原轴其它回能，只归零 421 的 8 点即因 SP 不足拒绝；五弦、无印记均无本项。见 `aeniss-tagged-sp-red.log` 及 `aeniss-tagged-sp-{actual,can-cast,grade5,no-mark}.json`。
- 核心 8 个相关文件共 54 个不同用例：首轮 52 过，混合队伍的同帧断言及米砂拾取的旧断言修正后两项复验通过（`team-routing-core.log`、`team-routing-focused-final.log`）。奇波 Tag1000、独立的比例回能及其它现有接收形状均在相关回归内。生产引用检查及固定 Boss 候选构建通过。
- 原工作台 1440px 三来源实拖、切人、整移与保存重载通过；图中未来之星／复奏之章给两人各发一份，分别在 19.40／16.40 秒到期。390px 艾妮丝队伍四输入实拖、切人、整移与保存重载通过；三人 9.14 秒实际到账 8／8／3，佩佩 18.40 秒扣 100 SP，星决实际扣血 14360。首次窄屏的数值断言已过，截图步骤因同一区有两个折叠标题失败，定位修正后在同一构建通过。见 `team-routing-browser.json`、`team-routing-narrow-browser.json` 与对应截图，两张已实看。临时 5187 退出并清除本轮构建，无发布包。
