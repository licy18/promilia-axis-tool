# 国服 35102511 数据编译

`cn-pc-35102511-planning` 使用 raw 三包 **35102511**、default **35089360**、static **2868078**。来源核验与冻结数据变更应分别检查。现有新建方案的版本选择沿用工作台当前设置。

## 复跑

从仓库根运行以下 PowerShell 命令。使用空的工作区内暂存目录，保留已核验的客户端分析与图像导出。各步骤的失败应先解决，再运行后续步骤。

```powershell
$stage35102511 = '../wave1a-35102511-rebuild'
$research35102511 = '../research-35102511'
$archive35102511 = 'C:/PC2/Codex/AzPr/work/cn-live-20261217'
$visual35102511 = 'C:/PC2/Codex/AzPr/work/visual-cn-35102511-20261217/images'
$generator35102511 = 'work/cn-live-35102511'

python -B -X utf8 "$generator35102511/prepare.py" --research $research35102511 --archive $archive35102511 --out $stage35102511
python -B -X utf8 "$generator35102511/graphs.py" $stage35102511 $archive35102511
python -B -X utf8 "$generator35102511/compile.py" --scratch $stage35102511 heroes
python -B -X utf8 "$generator35102511/compile.py" --scratch $stage35102511 pets
python -B -X utf8 "$generator35102511/compile.py" --scratch $stage35102511 summons
python -B -X utf8 "$generator35102511/loadout.py" $stage35102511 prepare
python -B -X utf8 "$generator35102511/compile.py" --scratch $stage35102511 loadout
python -B -X utf8 "$generator35102511/loadout.py" $stage35102511 build
python -B -X utf8 "$generator35102511/catalogs.py" $stage35102511
python -B -X utf8 "$generator35102511/lifecycle.py" $research35102511
python -B -X utf8 "$generator35102511/runtime.py" $stage35102511
python -B -X utf8 "$generator35102511/geometry.py" $stage35102511 $archive35102511
python -B -X utf8 "$generator35102511/pet_genes.py" --scratch $stage35102511
node "$generator35102511/build-panel-cultivation-catalog.mjs" $stage35102511
python -B -X utf8 "$generator35102511/publish.py" $stage35102511 $archive35102511 $visual35102511
```

- [source-manifest.json](source-manifest.json) 记录生效清单、原始表容器和 VString 的 SHA-256，以及公式、全局配置和基础行为树的切片证据。
- [lifecycle-evidence.json](lifecycle-evidence.json) 记录两版恢复的 Assembly-CSharp 摘要和 11 个方法的规范化指令比较。比较覆盖分支、常量和解析到名称的成员，保留类型和成员的版本内 token 编号差异。
- `cn35102511LoadoutNativeSources.json` 保留 101 个控制及其实际图对象。运行时支持状态独立于静态装配目录和原生图覆盖。通用生成器当前可执行 353/468 个档位，含新三件灵子的 15/15 档。95 个公测中有专门绑定的旧档仍待新版运行时核接。
- 20 组固定奇波挂点从当期 prefab、World Playable 和 AnimationClip 重新读取，并核对普通及派生发射控制。固定 Boss 的命中锚经实际父链变换求得。
- 木棺与璐璐卡召唤使用新默认包图及新等级表。璐璐卡的 `480184` 是无技能表的可被攻击道具，留在未绑定出生诊断。
- `cn35102511OfficialAssets.json` 记录 15 张官方图像的源资源、Bundle CRC 和 PNG SHA-256。新版图像路径为 `public/assets/35102511/`。

```powershell
npm.cmd run test -- --run --maxWorkers=1 --testTimeout=60000 src/__tests__/data/cn35102511DataSnapshot.test.js src/__tests__/simulation/cnSourceSnapshot.test.js src/__tests__/data/cnEnemyPresets.test.js src/__tests__/scripts/clientEquipmentEffects.test.js
npm.cmd run audit:production-imports:check
npm.cmd run audit:workbench-data:check
git -c core.safecrlf=false diff --check
git -c core.safecrlf=false diff --exit-code abadf59d -- 'src/data/*3217420*' 'src/data/generated/*3217420*' 'src/data/generated/cn-character-sources/cn-pc-3217420-planning' 'src/data/generated/cn-pet-sources/cn-pc-3217420-planning'
```
