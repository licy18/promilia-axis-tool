# 三测客户端快速接入

## 国服公测 3217420 迁移

公测独立来源、动作编译和共享基础计算的进度见 [公测排轴迁移记录](work/cn-open-beta-3217420/STATE.md)。以下原有段落记录三测各阶段的接入过程与历史基线。

## 2026-10-04 当前已接入快照与运行边界

权威安装源仍为国服 `C:\AP\AzurPromilia\AzurPromilia_Game\AzurPromilia_Data`，实际五包热更清单现为2302423。独立快照在 `work/cb3-cn-2302423/`：probe无issues，四MMap逻辑切片size/CRC及解码验证通过，配置/chs表导出2387张618605行、零失败。与2243147比较，仅words/lang_words各新增一行，其余2385表及AzurConfig/SoData相同。

当前规划目录已使用2302423；codec常量和经相同配置内容复用的mechanicsBuild仍明确保留2160028，不通过全局改build字符串伪造新机制还原。旧2243147草稿按其原目录恢复。Unity媒体payload、完整原生运行顺序与客户端实机parity未证明。

本轮复现入口：`work/cb3-cn-2302423/{decode-installed,compare-tables,build-planning-catalog,build-supported-e}.py`，每次源版本变化先新目录probe/解码/差异检查，不覆盖已保存快照。完整来源与接续见同目录STATE.md及 `work/visual-continuation/STATE.md`。

Workbench可直接编排三角色12基础动作并恢复五载体；页面单小玉E可把当前轴和明确参考面板交给同一CN核心计算（技能1..12），其余范围给出缺口。编辑可用、部分参考计算、完整角色/真实占轴/优化就绪仍分别标记，runtimeReady不因导出或单个参考样本升级。

下方2026-09-15、1938420/2160028与TC命令是保留的历史接入过程；历史“最新”“规则未实现”等描述只适用于当时阶段，不能替代本节当前状态。

## 2026-09-15 当前来源

**最新解码结果：** 同一客户端已下发2160028热更新；1938420仅为内置快照。当前有效原生表在 `work/cb3-cn-0306/tables-2160028-final/`，四个解码容器在 `decoded-2160028-v2/`。下述旧snapshot续跑命令仅处理内置版本，不代表热更新接入。

从已验证同版本解码容器导出表（输出选择新的空目录）：

```powershell
python scripts/client-mmap-tables.py --input work/cb3-cn-0306/decoded-2160028-v2 --out work/cb3-cn-0306/tables-next
```

当前容器解码入口及来源核验记录为 `work/cb3-cn-0306/decode_current_mmap.py`；从本次metadata恢复AES字段，MMap解码器在 `scripts/client/mmap_codec.py`。对象schema解析与战斗实现仍是独立步骤，不把表导出成功视为runtimeReady。

国服 `C:\AP\AzurPromilia\AzurPromilia_Game\AzurPromilia_Data`，版本0.3.0.6、资源构建1938420。当前进度以 `work/cb3-cn-0306/STATE.md` 为准；下文TC演练仅作历史参考。

```powershell
python scripts/client-intake.py ingest --input C:\AP\AzurPromilia\AzurPromilia_Game\AzurPromilia_Data --out work/cb3-cn-0306/snapshot --client-id cn-0.3.0.6-1938420 --extractor "C:\Codex\AzPr Extractor" --unity --unity-profile scripts/client/profiles/cn-0306-format.json --resume
```

该目录已有成功输出，续跑仅用于同一来源。新的二进制manifest依赖同包同版本BuildinCatalog进行文件定位并检查slice CRC；缺少catalog不能套用旧文件名布局。四个NewTableMmap/VString容器仍未解码，CLI退出2是明确的部分完成，不是可以安装的三测运行包。

2026-09-10 起，新客户端接入以原始客户端为入口，取消发布/搜索前的 HEAD 哈希准入与重复建权。下发时间为 **2026-09-15 15:00**，开测时间为 **2026-09-17 11:00**，均为北京时间，接入窗口 **44 小时**。

技能变化、取消物理/魔法乘区、装备重做、新增英雄与奇波培养维度是待核实情报。它们用于安排解析优先级，不能直接转换成计算规则。

## 已拆开的边界

| 层 | 输入 / 输出 | 完成的含义 |
| --- | --- | --- |
| 探查 | 客户端 → manifest、逻辑包、物理文件与偏移目录 | 找到资源及缺包；没有执行游戏 |
| 解码 | 原始包 → LRGB/JSON、Lua 字节码/文本、Unity type tree | 资源可供读取；保留未知字段与失败原文 |
| 差异 | 两份快照 → 增删表/行/字段、Unity/Lua 变化 | 确定需要复查的范围；不能单凭字段名判定公式 |
| 投影 | 显式字段映射 → candidate database、五类机制任务 | 保留完整 raw；没有套用旧装备槽位或培养公式 |
| 运行时 | 当前实现的规则 → 事件/三值/资源/贡献 | 需要真实语义实现和行为测试；候选导出不能直接安装 |
| 发布验证 | 当前工作树 → 测试、结构、引用、构建、preview 结果 | 只报告实际执行结果，不申请或重签旧权威 |

当前运行时仍是二测 `legacy-tc-cb2`。三测规则尚未实现，`runtimeReady=false` 的候选包不能被当成生产包。这里的规则版本选择是防止误用旧公式；不要求新客户端符合某个历史二进制摘要。

## 1. 下发后先探查

在仓库根目录执行。`--input` 支持安装目录、`*_Data`、`.res`、包目录或单份 manifest。输出使用独立新目录，不会覆盖现有 Assets、BWiki 或生成数据库。

```powershell
npm run client:probe -- --input "D:\CB3\AzurPromilia_Data" --out "work\cb3\probe"
```

查看 `probe.json` 和 `needed-pack-files.json`。manifest 有多份时使用 `--manifest <文件名或绝对路径>` 明确选择，工具不默认选第一份或混用两版。只有 manifest 时仍能生成所需物理文件清单。

当前适配器支持 AzPr compact YooAsset 2.3.1、LRGB1001、单字节 XOR 的格式探测。未知版本写入失败清单，不会按旧布局强读；在 `scripts/client/formats.py` 新增格式解析器。文件格式支持与战斗机制支持是两个问题。

## 2. 导出战斗资源

```powershell
npm run client:ingest -- --input "D:\CB3\AzurPromilia_Data" --out "work\cb3\client-0915" --client-id "cb3-20260915" --extractor "C:\Codex\AzPr Extractor" --unity
```

Python 需要 `UnityPy` 才能导出 Unity 资源；`--extractor` 仅定位可选 Lua 反编译器，不读取旧客户端数据。也可用 `--unluac <exe>` 指定工具。

若资源缺少 Unity 版本或使用专有容器参数，可通过 `--unity-profile <json>` 提供解码参数。`scripts/client/profiles/cb2-format.json` 是现有二测的演练配置，包含版本、容器 signature 与解码参数；三测必须核对实际格式。配置被选中不等于其战斗规则适用于该客户端。

默认完整保存 Lua 字节码，优先反编译 `configShell` 与 `src` 下含 battle/combat/damage/buff/formula/skill 的逻辑；大型静态表和世界/剧情配置不会挡住战斗解析。`--lua-filter <正则>` 可缩小或扩展优先范围；`--lua-mode all` 做全量反编译，`--lua-mode bytecode` 只保存字节码。每个文件有超时，失败保留字节码；计数分别列出 `decompiled`、`deferred-by-scope`、`failed`。优先使用本机最新文件名版本的 unluac-rs，失败时可回退到 Extractor 自带 Java/unluac.jar，分别记录结果。

`--unity` 默认选择战斗配置与 control/element 资源，按 manifest 的 `offset + size` 读取逻辑包，避免把合包中的第一个 UnityFS 当作整包。模型、场景、纹理和音频不属于这条快速链；需要扩展时使用 `--battle-filter <正则>`。Unity 导出保留 `serializedFile + pathId + externalFiles + raw data`，不写死旧 `TypeDefIndex`、脚本 PathID 或角色白名单。

输出：

| 文件 / 目录 | 用途 |
| --- | --- |
| `Assets/ResourcesAssets/Config/NewTable` | 原始表，包含字段类型、注释、全部行 |
| `Assets/ResourcesLang/<源语言>/Table` | 语言表，不强制改成 chs |
| `Assets/Unmapped`、`Assets/Conflicts` | 新路径或冲突映射，保持可见 |
| `Lua` | 字节码与已反编译源码 |
| `Unity` | 战斗对象 type tree 及外部引用表 |
| `Proto` | protobuf descriptor 解码原文与 wire 结构，不推定业务语义 |
| `Unresolved` | 未识别数据或无法读取的逻辑包原文 |
| `catalog.json` | 所有原始表、字段、行数和检索分类 |
| `projection/MECHANICS.md` | 技能、伤害、装备、英雄培养、奇波培养接入清单 |
| `progress.json` | 每个资源的来源、结果、输出与续跑进度 |
| `report.json` | 总计、部分失败、耗时与尚未实现的运行时状态 |

退出码 `0` 表示本命令所选资源处理完成，`2` 表示部分成功，`1` 表示调用或输入失败。`0` 不表示战斗机制正确，也不代表所有 Lua 都已反编译。失败资源可以在同一源版本上用 `--resume` 重试；已有成功资源依据文件状态复用，复用是解码缓存，不是验证证明。源文件、manifest 或客户端版本变更使用新输出目录。

## 3. 获取当前二进制入口

已有本次客户端的 dump：

```powershell
npm run client:code -- --dump "work\cb3\dump\dump.cs" --out "work\cb3\code-index"
```

或从当前二进制执行已安装的 Il2CppDumper：

```powershell
npm run client:code -- --binary "D:\CB3\GameAssembly.dll" --metadata "D:\CB3\AzurPromilia_Data\il2cpp_data\Metadata\global-metadata.dat" --dumper "C:\Codex\AzPr Extractor\tools\Il2CppDumper-v6.7.46\Il2CppDumper.exe" --out "work\cb3\code"
```

`code-index.json` 与 `CODE_TARGETS.md` 提供本次 dump 的类、字段、enum、方法及 RVA/offset。Dumper 若不支持新 metadata，保留日志并返回部分失败。下一步按 FormulaUtility、伤害类型、属性合并、装备/培养刷新等调用入口反汇编确认，不能把方法名或旧 RVA 当作新公式证明。

## 4. 比较与投影

```powershell
npm run client:diff -- --before "work\cb3-intake\rehearsal-tc-20260910" --after "work\cb3\client-0915" --out "work\cb3\diff"
```

表优先按唯一 ID 比较；无唯一 ID 时明确标记按位置比较。保留新增/删除行和逐行变化字段，新增培养维度自动出现在字段目录中。Unity JSON 提供变化字段路径；Lua 比较原始字节/文本。原始表内容完整保留，差异样例上限不会伪装成完整差异总量。

需要业务字段投影时，显式建立映射，例如：

```json
{
  "collections": {
    "equipment": {
      "table": "ResourcesAssets/Config/NewTable/new_equipment.json",
      "fields": { "id": "id", "slot": "slotType" }
    }
  }
}
```

```powershell
npm run client:project -- --input "work\cb3\client-0915" --mapping "work\cb3\mapping.json" --out "work\cb3\candidate"
```

不存在的表/字段直接报错；不填入旧默认值。`values` 保存映射值，`raw` 保存原行，`source` 保存表与行号。尚未编写映射也可生成完整原始目录和机制清单。

## 4.1 自动生成角色 / 奇波动作候选

```powershell
npm run client:actions -- --input "work\cb3\client-0915" --out "work\cb3\actions-0915" --code-index "work\cb3\code-index\code-index.json"
```

当前 `ingest --unity` 会包含 MonoScripts，并沿 manifest 的 asset dependency pool 补充战斗/子技能依赖。旧快照可在 `client:actions` 添加 `--resolve-dependencies --unity-profile <本次解码配置>`，从其 `probe.json` 记录的原始客户端补充这些资源，输出到动作目录的 `dependencies/`，不覆盖快照。依赖解析验证源文件仍与快照相符；原客户端不可访问时可用 `--dependencies <同版 Unity 导出目录>` 指定补充资源。

这条管线不读取人工角色配方、旧生成角色目录或历史 RVA。它从 hero/pet/skill/skill_level/skillsub_logic 表发现记录；保留 slot 原值、技能等级映射、后台/被动/固定/奇波对战候选来源。新增表布局通过 `--mapping <json>` 显式指定，缺表不会偷偷回退到旧数据库。

输出包括：

- `action-catalog.json`：来源角色/奇波与控制资源目录，不将资源表记录数认定为公开可玩人数。
- `owners/*.json`：入口声明、源表行、条件跳转、循环和召唤物依赖。
- `controls/*.json`：每个子技能的帧率、原始时间线长度、事件、输入窗口、效果/弹道引用；未知字段保留。
- `mechanism-tasks.json`：按共用组件聚合受影响形态和角色，附原始对象定位和可选代码索引入口。
- `unassigned-control-inventory.json`：本次客户端存在、尚未找到入口归属的控制资源；不按 ID 前缀猜角色，不自动加入公共动作库。
- `source-index.sqlite`：跨 CAB 对象与引用缓存，使用文件状态减少重复解码，不作哈希准入。
- `action-review.html`：直接离线打开，筛选角色、检查事件/跳转、编排并导出候选草稿。
- `report.json`、`ACTIONS.md`：发现数量、未解决项、本次处理与复用数量。

同一输出目录续跑加 `--resume`；只重读变化的 Unity JSON，并重新编译依赖变化、缺失引用刚补齐或输出被编辑的控制。源表/代码变化会刷新相应结果，解析器缓存格式变化时使用新输出目录。单角色排查可加 `--owner hero:101003` 或 `--owner kibo:500001`。这些筛选 ID 仅为命令示例，没有写入生成规则。

**动作候选不是生产动作包。** `frameCountDict` 表示源时间线长度，`effectiveOccupancyFrames` 与伤害尚不自动填值；多形态、输入条件和弹道命中保留待确认。检查页导出的 `azpr-client-action-draft` 使用所选源时间线长度，`simulationReady=false`，不是 Workbench 保存文件。预加载资源不自动当作已触发效果，召唤物保留独立执行者。

如需验证导出链能复现旧静态字段，可在生成完成后独立对照：

```powershell
npm run client:actions:compare -- --input "work\cb3\actions-0915" --baseline "src\data\generated\verified-combat-mechanics-package.json" --out "work\cb3\actions-comparison"
```

此对照只比较重叠形态的帧率、playerSkillId 和源时间线长度；三测发生差异是待分析结果，不要求它重现二测行为，也不会据此修改新候选或签发权威。

## 4.2 编译输入调度并进入既有模拟核心

`client:compile-actions` 将动作候选转换为输入窗口合同，读取本次 code-index 中完整的 enum 名称与成员值。它与现有角色合同编译器、运行时共用 `src/domain/actionInputSemantics.js` 的立即/缓存执行规则。输入窗口采用 `[start,end)`；缓存目标帧没有明确来源时保持未解决。

现有 TC 客户端演练：

```powershell
npm run client:compile-actions -- --input "work\cb3-intake\rehearsal-actions-final-cold" --out "work\cb3\input-runtime" --profile "scripts\client\profiles\cb2-actions.json" --code-index "work\cb3-intake\rehearsal-input-code-v2\code-index.json"
```

输出 `action-runtime.json` 和 `report.json`。`inputSchedulingReady` 指本次源帧窗口规则可用；`unconditionalAttackReopenFrame` 与具体连段窗口分开，不能被当作所有后续动作通用的占用时长。效果和弹道仍保留事件观察形式，未自动转换成伤害。

`cb2-actions.json` 描述已实现的 TC build 1484109 与 `legacy-tc-cb2` 规则适用范围。三测仍先完成解析/候选导出，再建立对应规则适配器；不会因 enum 名称相似而自动把二测计算装给另一客户端。此边界没有二进制哈希、HEAD 或重建权威要求。

`client:run-draft` 自动把源 form 绑定到现有公开动作。提供明确的三人队伍、培养和敌人场景（完整 Machine Axis 文件或其 scenario 对象），工具保留草稿时间，使用原模拟器计算实际占用、命中、伤害及资源。不会自动填队伍或敌人，也不会把不支持的动作删掉后声称全轴通过。

```powershell
npm run client:run-draft -- --runtime "work\cb3\input-runtime\action-runtime.json" --draft "work\cb3\draft.json" --scenario "work\cb3\scenario.json" --out "work\cb3\runtime-run"
```

草稿支持从前一动作的真实输入窗口安排下一条动作，例如：

```json
{
  "kind": "azpr-client-action-draft",
  "actions": [
    { "owner": "hero:101003", "form": "10100301:0", "startFrame": 0 },
    { "owner": "hero:101003", "form": "10100302:0", "input": { "actionIndex": 0, "frame": 18 } }
  ]
}
```

`input.actionIndex` 是前序草稿动作的零基索引，`frame` 是相对前序动作的输入帧；可用 `command` 明确输入类型，缓存型窗口还可显式提供已确认的 `bufferUntilFrame`。窗口外、多个候选窗口、未解决激活条件或与显式开始时间冲突时拒绝绑定。原检查页的 `startSeconds` 草稿仍可使用，时间必须落在运行时帧上。

生成的 `machine-axis.json` 可以继续交给现有 CLI；`simulation.json` 是该核心实际执行结果。`binding.json` 记录源 form 到公开动作的映射，`report.json` 核对实际回放的 Control、子技能与开始帧是否仍匹配。整个流程只调用一次现有 `simulate`，不重新生成全套数据或签名；不匹配、运行时拒绝等情况返回退出码 2 并保留诊断。

此入口复用已安装规则和已经支持的动作，不代表所有候选已经获得伤害语义或新客户端实测一致性。TC 演练的零距离等场景假设仍在 simulation.validation 中明确列出。

### 4.3 逐角色批量回放与定向复跑

```powershell
npm run client:coverage -- --runtime work/cb3-intake/rehearsal-input-runtime-continuous-v2/action-runtime.json --scenario fixtures/client-intake/coverage-scenario.json --initial-kibo-energy 100 --out work/cb3-intake/rehearsal-my-coverage
```

该命令一次加载生产 core，按来源 owner/form 与已安装绑定的并集逐项调用 `simulate`。普攻会从 A1 自动生成完整前缀，使用源目标窗口安排后续输入；不按动画长度推算连段。失败的记录保留诊断，不会阻断其他记录。

示例场景为 1 级、角色初始 SP 100、零距离、无限 HP、关闭韧性。每个被测 owner 的角色置于队伍第一位作为主控；显式初始 runtime 状态存在时不更改。`--initial-kibo-energy 100` 是诊断者明确设置的奇波初始能量，省略时不注入。该选项仅适用于二测；不能用此场景证明实战、全部初始状态、等级和队伍组合都正确。

同一命令加 `--owners hero:101003 --forms 10100304:0` 可只复跑寒悠悠 A4，仍自动生成 A1→A4；两个筛选参数都支持逗号分隔。每次使用新的输出目录，避免覆盖已有回放证据。

- `COVERAGE.md`：按 owner 列出通过数量和失败类别，以及共用缺口计数。
- `coverage.json`：每条记录的 owner、form、case ID、状态、实际结算与假设。
- `cases/case-xxxxx.json`：完整 draft/axis、前置输入、实际 form 映射和拒绝原因。
- `cases/case-xxxxx.simulation.json.gz`：核心返回的完整 trace，包括被复核拒绝的运行结果。
- `progress.json`：running/complete/failed 和已处理记录数。命令正常完成但存在缺口时返回退出码 2。

来源记录包含未公开条目、被动、派生和奇波自动动作，不是公开玩家动作的总数。`replayed` 只表示指定场景中的实际形态、开始帧、动作执行数与合法性都通过，`clientParityVerified` 仍为 false。

本次修复了 ContinuousAttack 窗口按 `allowAttack` 错误过滤普攻的问题；当前客户端该分支直接强制接收 Attack/Move。寒悠悠 A1→A4 已实跑通过，A4→A5 的 Wait/interruptBehavior/frameIndex 组合仍保留缺口。最新汇总见 `work/cb3-intake/rehearsal-coverage-final/COVERAGE.md`。

### 4.4 蓄力输入诊断

对已有二测蓄力机制且不需要额外蓄力释放形态选择的动作，`client:coverage` 复用生产 `verifiedChargedInputAuthority` 的调度函数，先按住再执行；60 FPS 的当前保守安排是 0F 按下、16F 执行。这里没有从源动画长度猜蓄力时间，也没有扩展到未知客户端。

草稿可以显式携带 `physicalInput: { mode: "hold", pressFrame: 0, releaseFrame: null, executionFrame: 16 }`，同时指定 `startFrame: 16`。帧为场景绝对帧；`releaseFrame` 指前一次输入的释放边界，必须早于此次 pressFrame，并非这次蓄力松手释放的时间。没有选择松手时机的复合蓄力入口保持 `charged-release-context-required`，显式选择方法见第 4.5 节。

单草稿与批量入口现在共用 `verifyRuntimeExecution`。除形态、开始帧之外，还核对执行数、跳过数、runnability 和 actionLegalityProof；核心返回计算结果但合法性失败时仍输出 runtime-rejected / exit 2。不能用子进程 exit 0 代替动作执行成功。

2026-09-13 定向诊断新增 7 条通过，最新汇总为 `work/cb3-intake/rehearsal-coverage-delivery-20260913/COVERAGE.md`。男女主角的请求形态 0 实际解析为形态 1，仍保留不匹配，未强行覆盖源目标。

### 4.5 复合蓄力松手与派生形态

重新运行 `client:compile-actions` 后，产物包含 Charging 事件的 `chargingWindows`，保留来源注册顺序。`client:coverage` 会从已实现释放绑定的窗口边界求出有效分段，为各释放目标生成草稿；不按窗口开始帧直接假定档位，也不把蓄力入口和释放执行形态混为一个 ID。

### 4.6 联携上下文与缓存时钟

`client:coverage` 对角色 `star-combo` 和奇波 `break` 自动查找当前装备的另一侧源形态，生成同帧相邻的两项输入。它不替换队伍中的奇波，不自动清空敌人韧性或伪造资源。默认场景不具备联携条件时仍会失败。

专项诊断可显式使用 `fixtures/client-intake/joint-coverage-scenario.json`：敌人初始韧性比例 0.01、启用韧性与击破、保留现有二测联携条件假设。`--initial-kibo-energy 100` 仍是独立显式选项。`rehearsal-joint-coverage/` 的 137 次核心调用有 136 条通过、1 条缺阈值输入；这些结果不能冒充默认场景通过率。

当前 TC profile 新增有来源支持的缓存时钟声明。ContinuousAttack 的 `interruptBehavior` 不控制该分支输入，`frameIndex=0` 且窗口开始帧大于 0 时，输入已经晚于阈值。寒悠悠 A1→A5 实际执行帧为 0/18/56/88/139。其它 14 条普通前置缺口涉及源链与旧序号映射不一致或条件形态，尚未解决。

### 4.7 伤害／Buff／资源效果中间层

```powershell
npm run client:effects -- --input "work\cb3-intake\rehearsal-actions-final-cold" --out "work\cb3\effect-declarations"
```

该命令只读已建立的 SQLite 对象索引及快照中的 `element_formula`，批量输出 `effects.json`、`form-effects.json`、`formulas.json` 和 `EFFECTS.md`。保留真实对象引用、公式路径、两套参数声明、持续时间与叠层等原字段、动作注入和发射事件。相同 ID 的不同 CAB 对象不会合并；冲突参数与缺失公式会列入诊断。

**这是完整来源关系的编译中间层，尚不是完整伤害／Buff 运行编译器。** 公式参数选择、取整、碰撞命中、条件触发、目标和生命周期顺序仍须接入原核心验证，`runtimeReadyEffects` 因此保持 0。不能用来源连接成功或闭包成员数代替运行实现完成。

当前二测还可显式添加 `--profile "scripts\client\profiles\cb2-effects.json"`，按已追踪的运行读取路径生成 `selectedParameterTemplate`。它选择基础 functionParams，保留 `requiresSkillLevelOverrides=true`；不代表已计算等级覆盖。不同构建会拒绝该 profile，未知客户端先不加此选项。

### 4.8 等级参数与切人触发（2026-09-13 后续）

`client:effects` 现在还输出 `parameter-overrides.json`：按 `(elementId, skillId, level)` 保存源表行与从1开始的参数编号。显式二测效果 profile 可进一步生成 `resolved-parameters.json`，每个位置保留基础值／等级覆盖／客户端越界零值的来源。明确的零值参与覆盖；缺少精确三元组时保留基础值，不借用相邻等级。重复键、重复位置和非法整数不选择候选。

此阶段实跑解析出16,792个参数上下文；8,147个旧目录中可明确按A系数比较的上下文一致。该检查只覆盖参数，不等于伤害、Buff生命周期或客户端数值一致性。

草稿支持真实切人：

```json
{"kind":"azpr-client-action-draft","actions":[{"kind":"switch","owner":"hero:102001","targetOwner":"hero:101010","startFrame":0}]}
```

双方必须在场景中唯一存在。绑定器核对源星携形态与已安装配置，再由核心生成入场／退场子动作；复核每个子动作的形态、开始帧、占用和执行数。`client:coverage` 的星携记录会自动构造父切人，入场被测角色从后台切入。原5项缺少切人触发的星携专项均通过。

普攻前缀改为遍历源文件声明的目标输入窗口，允许非线性后继并防止循环；不会把无目标恢复窗口当后继。路径存在仍须经核心验证：芃芃源链已能构造，但既有核心的对应动作占用仍未解决，不能记为回放通过。

### 4.9 场景招架事件与按需补编译

机器轴新增 `scenario-event` intent，目前支持 `successful-parry`，由 `system` 持有，发生在明确帧且不占用时间。来源草稿可写：

```json
{"kind":"azpr-client-action-draft","actions":[
  {"kind":"scenario-event","eventType":"successful-parry","startFrame":0},
  {"owner":"hero:101010","form":"10101027:0","startFrame":0}
]}
```

这是调用方给定的场景条件。事件缺失或错帧时反击仍被核心拒绝；工作台导入、导出保留事件身份。批量专项可显式使用 `--parry-event-frame 0`，只给完美招架候选增加同帧事件，默认不增加。

若派生执行形态已导出但没有进入候选目录，可直接复用只读索引：

```powershell
npm run client:controls -- --input "work\cb3-intake\rehearsal-actions-final-cold" --out "work\cb3\extra-controls" --control 10101049
```

在 `client:compile-actions` 或 `client:effects` 命令后附加 `--supplement "work\cb3\extra-controls"` 即可消费。只允许同一候选目录和快照的补编译结果，拒绝越界路径、重复形态及混源。小玉的10101049控制器补编译约1秒，无需重新导出客户端。

当前TC profile支持不带baseOnInput/inputToIndex动态重映射的CastSkill；动态输入继续保留未解。普通链优先连续攻击窗口，直接Cast只作为当前公开链的下一输入，不能拿A1中的终结技目标当跳到A5的捷径。法兰塔完整A1→A5已实跑0/21/63/112/159F通过。

```json
{
  "kind": "azpr-client-action-draft",
  "actions": [{
    "owner": "hero:108003",
    "form": "10800310:0",
    "startFrame": 16,
    "physicalInput": { "mode": "hold", "pressFrame": 0, "releaseFrame": null, "executionFrame": 16 },
    "releaseInputFrame": 29
  }]
}
```

此例 0F 按下，16F 开始蓄力入口，入口开始后 29F（场景绝对 45F）松手。现有核心选择米蒂中蓄力 `10800341:0`，组合动作占用为 29+25=54F。`releaseInputFrame` 表示此次松手，`physicalInput.releaseFrame` 仍表示前一次物理输入释放边界。

当前源窗口 [0,29)、[25,67)、[52,209) 存在重叠；按客户端已确认的来源优先级，实际分段是 [0,29)、[29,67)、[67,209)。窗口、来源顺序、目标时间线或优先级不匹配时拒绝绑定，209F 不在可用范围内。

`binding.json` 的 resolutions 分别保留 sourceForm、executionForm 与 chargingRelease；模拟后核对实际形态、selector、松手帧与组合占用。三档的自动回放可使用 `--owners hero:108003 --forms 10800310:1,10800341:0,10800342:0`。输入 `--runtime` 必须指向本次重新编译、包含 chargingWindows 的文件。

本轮完整重评估的输入文件为 `work/cb3-intake/rehearsal-composite-runtime-delivery/action-runtime.json`，报告为 `work/cb3-intake/rehearsal-composite-coverage-delivery/COVERAGE.md`：1988 条来源记录中 312 条在指定场景回放通过，不代表全部公开动作已可用。

## 5. 44 小时接入安排

| 北京时间 | 工作与交付 |
| --- | --- |
| 9/15 15:00–17:00 | 获取完整客户端；探查、原始表导出；列出缺包/格式变化；开始当前二进制 dump |
| 9/15 17:00–23:00 | 确定伤害调用链、技能控制结构、装备实体与新培养表；按差异清单登记受影响模块 |
| 9/15 23:00–9/16 12:00 | 实现三测伤害/装备/培养适配器；完成公共技能生成与最小队伍端到端模拟 |
| 9/16 12:00–21:00 | 扩展目标角色与奇波；做状态顺序、资源/CD、动作形态、同帧和循环的行为反例 |
| 9/16 21:00–9/17 07:00 | Workbench 配装与培养 UI 适配、保存/导入迁移、无头/网页同源回放；明确暂缺动作 |
| 9/17 07:00–10:00 | 单轮发布验证，修复具体失败；生产 preview 人工检查；生成发布说明与已知边界 |
| 9/17 10:00–11:00 | 完成部署和访问检查，保留一小时缓冲；未验证功能明示范围，不输出伪造数值 |

这是执行安排，客户端尚未下发，当前不能保证未知机制能在窗口内全部实现。三测适配的完成条件是目标动作和培养范围真实可算、结构/引用完整、端到端可回放；解析产物数量不能替代这些条件。

## 验证与消融后的默认命令

```powershell
npm run test:smart -- --file src/data/verifiedCombatMechanicsPackage.js
npm run test:smart -- --dry-run
npm run release:verify
```

`test:smart` 有明确源码文件时使用 Vitest related，无文件或变更无法分类时运行全量。`release:verify` 与 `test:trial-release` 使用同一直接执行器：单次全量测试（含 Python intake 测试）→ 数据库结构/引用 → 生产引用 → Workbench 数据边界 → 一次构建与包体审计 → 同一 dist 的 production preview。失败即记录并停止，没有内嵌 release、Ledger 重签或重复构建。

仅修改 `scripts/client` 或 `client-intake.py` 时，`test:smart -- --file <path>` 会直接运行 intake 集成测试。旧轴缺失/过期的 package hash 不再阻断计算，编译仍校验实际 package ID、profile、动作合法性和配置引用；计算结果使用当前安装数据。

旧 gate 模块与历史报告保留供追溯，三个旧脚本的直接执行入口也转入新执行器。`search:authority:verify` 是兼容命令名，只执行开发验证，不再产出权威凭证。运行中和续跑的结果仍检查实际输入一致性，避免把不同计算内容的结果拼在一起；HEAD 仅记录，实际摘要现场计算，无需先运行任何生产者签名命令。

二测 BWiki 生成器使用 `npm run data:generate:legacy`。`npm run data:generate -- ...` 已改为新客户端 ingest，不再隐式读取 `C:\PC2\Codex\AzPr`。修改战斗公式需沿生成器/规则实现的单一来源同步，不能把此次去门禁理解为允许两个计算真相。

## 本机演练结果（2026-09-10）

最终无缓存演练用 88.647 秒导出 12453 项资源，零失败：1251 张表、493971 行，6516 个 Unity 包/135954 个对象、18 份 protobuf descriptor；Lua 767 份源码已反编译，3901 份字节码按范围延后。与旧 TC Assets 的 1250 张表逐字段/行对照一致，另新增一份旧工具未导出的配置 JSON。比较时仅规范化路径大小写和声明为 int64 的数字/十进制字符串表示，列名和业务值仍严格比较。

当前构建与新增解析测试通过，发布尚有两项原有问题：JavaScript gzip 包体超过 920000 字节预算；寒悠悠 Buff 显示的一个生产 preview 断言与当前二测数据不一致。两项均通过原始代码基线复核，未通过改数值、放宽预算或删除用例来制造通过。详细证据和后续入口见 `work/cb3-intake/STATE.md`。
## 2026-09-22 当前热更探查
client:probe已支持安装Data/.res的热更新清单与BundleFiles，默认按包选择最新数字版本并联合内置目录找payload；不要再只看StreamingAssets内的1938420。已验证raw2243147/default2230156索引，计算核心迁移仍待依赖diff。

## 2026-10-19 当前活动控制与可重复生成

当前热更`SkillUtility.LoadSkillConfigWithFallback/LoadSkill`先按mapped／grade／original技能ID取控制，随后才读技能等级；不能把`skill_level.subSkillId`当活动控制ID。属性型技能的该列仍是属性组来源，不能全局替换。当前代码复核输出在`work/cn-all-characters/native-control/managed-SkillUtility.cs`，对应AOT调用链在同目录上级的bridge-routing探针文件。

默认生成链已对齐：`client-playable-roster.py` → `client-all-hero-sources.py` → `client-all-hero-bullets.py` → `client-all-hero-layer-dependencies.py` → `client-all-character-runtime-data.py`。不再默认读取历史source-complete-fields中间快照；原生字段补全由当前源程序编译器执行。原始表与旧客户端不改，生成缓存同步前保留旧版本。

候选生成可用`--roster/--source/--out`隔离目录；角色缓存生成器另有`--roster-out/--report`，两种census支持`--runtime-data/--roster`，能够用原Worker检验候选而不先替换网页数据。名单、完整输入生成和整角数值接受继续分别记录，第二被动统一未接线。

## 2026-10-17 当前C#热更代码直接解析

新增`npm run client:managed-code -- --probe <本次probe.json> --out <独立输出目录>`，直接处理本次清单中的CDPH v1热更程序集与CPMV版本文件；可加`--decompile-type <完整顶层类型名>`导出指定C#。同源GameAssembly中的算术VM通过CDPH读取／校验调用自动定位，不绑定旧RVA。解码只在隔离内存中模拟数据变换，不加载或执行游戏程序集。

当前245实际提取5份程序集，主程序集24962类型／201685方法、197132个有体方法均经CIL和token范围检查；完整CLI含两类型C#导出62.477秒通过，Python131项通过。四MMap一致的复用声明不能覆盖代码，最新热更实现可能改变AOT方法路径；C#缺失类型引用仍保留诊断并要求CIL核对。源代码恢复不提升角色成熟度或实战／发布验收。详见`work/cb3-cn-2451868/HOTFIX_CODE.md`。
