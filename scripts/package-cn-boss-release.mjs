import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CN_BOSS_ACCEPTANCE_CASES } from './cn-boss-preview-reporter.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const readJson=async name=>JSON.parse(await readFile(path.join(root,name),'utf8'));
const argument=(key,fallback)=>{const index=process.argv.indexOf(key);if(index<0)return fallback;const value=process.argv[index+1];if(!value||value.startsWith('--'))throw new Error(`缺少参数：${key}`);return value;};
const version=argument('--version','0.1.0-rc.8');
if(!/^[0-9A-Za-z.-]+$/.test(version))throw new Error('无效发布版本');
const bundle=await readJson(argument('--bundle','reports/cn-boss-bundle-rc8.json'));
const browser=await readJson(argument('--browser','work/cn-boss-release/single-lane/browser-original-accepted.json'));
const verification=await readJson(argument('--verification','work/cn-boss-release/single-lane/verification.json'));
if(!Object.values(bundle.budgetStatus).every(Boolean)||!['workbenchUsesProductionDataProjection','skillDiagnosticsLazyChunkPresent','largeWorkbenchCatalogsExternalized'].every(k=>bundle.projectionGuard[k]))
  throw new Error('发布包体或数据投影检查尚未通过');
const requiredChecks=CN_BOSS_ACCEPTANCE_CASES.flatMap(id=>[1440,390].map(width=>({id,width})));
if(browser.decision.readyForUserReview!==true||browser.checks.length!==requiredChecks.length||
  requiredChecks.some(check=>!browser.checks.some(row=>row.id===check.id&&row.width===check.width&&row.passed===true)))
  throw new Error(`固定 Boss 桌面／窄屏及连续排轴${requiredChecks.length}项流程尚未全部通过`);
if(verification.unitTests?.status!=='pass'||verification.affectedTests?.status!=='pass'||verification.visualRegression?.status!=='pass'||verification.productionImports?.status!=='pass'||verification.workbenchData?.status!=='pass')throw new Error('发布回归与引用／数据检查尚未完成');
if(['0.1.0-rc.4','0.1.0-rc.5','0.1.0-rc.6','0.1.0-rc.7','0.1.0-rc.8'].includes(version)&&verification.performance?.status!=='pass')throw new Error('占轴响应与拖拽性能验收尚未通过');
if(['0.1.0-rc.5','0.1.0-rc.6','0.1.0-rc.7','0.1.0-rc.8'].includes(version)&&verification.liveDragging?.status!=='pass')throw new Error('按住鼠标期间的占轴与冲突验收尚未通过');
if(['0.1.0-rc.6','0.1.0-rc.7','0.1.0-rc.8'].includes(version)&&verification.smoothMotion?.status!=='pass')throw new Error('逐帧边缘误差和抓取行稳定验收尚未通过');
if(['0.1.0-rc.7','0.1.0-rc.8'].includes(version)&&verification.editorContinuity?.status!=='pass')throw new Error('整套连段与多选缩放流程尚未通过');
if(version==='0.1.0-rc.8'&&verification.singleLane?.status!=='pass')throw new Error('单层真实宽度及伤害衔接提示尚未通过');
const releaseName=`AzPr-Xiaoyu-FixedBoss-${version}-${new Date().toISOString().replace(/[-:]/g,'').slice(0,13)}`;
const output=path.join(root,'releases',releaseName);
const site=path.resolve(root,argument('--site','dist-cn-boss-rc8-final'));
if(path.relative(root,site).startsWith('..'))throw new Error('发布目录必须位于当前工程');
const allowedRoots=new Set(['index.html','assets','gamedata']);
const allowedExtensions=new Set(['.html','.js','.css','.json','.png']);
for(const entry of await readdir(site))if(!allowedRoots.has(entry))throw new Error(`发布目录包含未允许的条目：${entry}`);
async function inspectFiles(directory){
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const filename=path.join(directory,entry.name);
    if(entry.isDirectory())await inspectFiles(filename);
    else if(!entry.isFile()||!allowedExtensions.has(path.extname(entry.name)))throw new Error(`发布文件类型未允许：${filename}`);
  }
}
await inspectFiles(site);
await mkdir(output,{recursive:true});
await cp(site,path.join(output,'web'),{recursive:true,errorOnExist:true,force:false});
await cp(path.join(root,'scripts/release-static-server.mjs'),path.join(output,'serve.mjs'));
const manifest={schemaVersion:1,kind:'cn-boss-review-release',version,createdAt:new Date().toISOString(),
  scopeId:browser.scopeId,readyForUserReview:true,wholeCharacterAccepted:false,
  scene:{bossFixed:true,bossAttacks:false,defaultHit:true,observedCharacter:'涂山小玉'},
  source:{rawBuild:'2451868',defaultPackageBuild:'2302423',numericProfileBuild:'2160028'},
  limits:{inputStepMs:20,observationWindow:'短于40秒并包含尾段',ordinaryCritical:'不暴击参考',secondPassive:'所有角色统一未接线'},
  deferred:['反击','闪避／位移攻击','空中攻击','完整队友和奇波联动','完整实战一致性'],
  evidence:{unitTests:verification.unitTests,affectedTests:verification.affectedTests,visualRegression:verification.visualRegression,browserCases:browser.checks.length,budgets:bundle.budgetStatus,
    javaScriptGzipBytes:bundle.summary.totalJavaScriptGzipBytes,...(verification.performance?{performance:verification.performance}:{}),
    ...(verification.liveDragging?{liveDragging:verification.liveDragging}:{}),...(verification.smoothMotion?{smoothMotion:verification.smoothMotion}:{}),
    ...(verification.editorContinuity?{editorContinuity:verification.editorContinuity}:{}),...(verification.singleLane?{singleLane:verification.singleLane}:{})},
  entry:'http://127.0.0.1:5186/#/workbench'};
await writeFile(path.join(output,'release.json'),JSON.stringify(manifest,null,2)+'\n','utf8');
await writeFile(path.join(output,'验收说明.txt'),`小玉固定 Boss 网页验收版 ${version}

启动：安装 Node.js 后双击“启动验收.cmd”，或在本目录运行 node serve.mjs。
浏览器打开 http://127.0.0.1:5186/#/workbench 。端口被占用时可运行 node serve.mjs --port 5188 并访问对应端口。
静态部署：将 web 目录内容整体放到网站根目录，保留 assets 与图标目录。网页无需游戏客户端或后端数据库。

验收场景：Boss 固定、不攻击，单目标、默认命中，仅计算小玉。
可用动作：普通及增强普攻、重击、E、Q、入场、切出再入场。
暂缓：反击、闪避／位移攻击、空中攻击；完整队友和奇波联动。所有角色第二被动统一未接线。
当前使用 20ms 输入网格，含尾段观察的轴长须短于 40 秒。普通伤害为不暴击参考；实战一致性与完整角色尚未验收。

操作：
1. 首次进入已放置 E→Q 样例，点击“计算支持子集并查看报告”。参考面板 ATK1000、技能1级、零弦、能量100、目标防御0，伤害应为7904。
2. 可新建混合样例，参考伤害15605；二弦切人样例为23503。以上仅用于复现本参考条件，改变培养装配会改变结果。
3. 点击动作后修改开始毫秒；培养、灵子、装备及品阶在计算面板配置。未支持效果会阻止计算并列出原因。
4. 保存草稿后刷新；可撤销、导出项目JSON、重新导入。验收版存储与普通编辑器隔离。加载样例新建方案，原方案保留。
5. 报告可选择结算事件，查看HP、削韧、能量、印记、Buff与独立尾击；导入旧报告只查看，不冒充重新计算。

编辑体验修复：
- 复用原Workbench布局、动作库、时间轴、分隔条和右键／键盘操作；上方场景与样例说明可折叠。
- 同角色动作块在同一层，长度对应同一核心主技能实际占轴，没有最小显示宽度；短块使用A1/E/Q等简写，完整名称和风味在悬浮详情中。独立尾段不冒充主技能占轴。
- 修改后自动重算，灰色旧结果明确标待重算。不能手工拉伸来源动作的真实时长；可移动后续输入，让核心重新判断打断与实际占轴。
- 拖入、移动、多选、方向键和右键微调统一20ms网格；旧非网格输入再次拖动时按最终时点对齐。Escape取消拖动保留原多选。

连续编辑修复：快速点击等待同一核心结果后依次追加，可取消；保存/导出会等待追加完成。剪贴板采用实际占轴，原始语义输入不会写入派生时长。滚动中拖动按内容坐标落点，全局与动作内微调均为20ms/Shift 80ms。实际普攻段数可见，轴长自动容纳动作并拒绝截断动作。

性能修复：沿用原工作台，计算线程常驻；主线程只传语义输入，静态定义加载和冻结一次，战斗状态每次独立创建。占轴走同一核心的轻量投影，完整报告按需生成；取消/快速修改只保留最新待算位置。具体前后耗时及拖拽帧间隔见checks/verification.json。

拖动实时预览：按住动作时即可看到自身和相邻动作的显示区间变化、行内排开与冲突警告。鼠标位置即时跟随，核心持续发布临时整轴结果；虚线为待确认的显示区间，高亮为受影响动作。拖回合法位置会解除警告，Esc或窗口失焦取消，松手只提交一次历史。拖入动作库的动作同样支持预览。保存仍只记录语义输入。

跟手修复：显示边界按当前输入位置逐帧裁切，以同一核心前缀观测的自然结束为上限；预览区间不替代实际执行时长或保存内容。同角色动作固定同一层，取消宽度动画造成的追赶。冲突待确认时保留“上次检查”提示，不冒充当前位置结论。验收同时检查边缘像素误差和纵向跳动，不再只用页面rAF帧率判断丝滑。

原编辑约定恢复：动作以普攻、重击、星鸣技、星决技等标准名为主，风味技能名在动作库作小字、在轴上放入悬浮详情。普攻一次点击或拖入整套，当前小玉普通五段/强化三段由实际衔接窗口规划；保留“单次普攻”细调入口。整套成功后自动多选，一次撤销，保存/导出会等待生成完成，可取消。
Ctrl+点击切换多选，Shift+点击按时间先后选择范围；原批次选择/复制/删除/移动/对齐已接回。Ctrl+滚轮围绕鼠标缩放，Shift+滚轮横向滚动，拖到边缘继续滚动；缩放时保持语义时点和组内间隔，低倍率缩短文字而不扩宽或分层。相关24条编辑流程与既有实时拖动检查见checks/verification.json。

伤害衔接：提前结束主技能不等于打断伤害。自然连段、完整出伤后切换及已生成尾段仍完整结算时不标打断；按同一核心的来源伤害事件身份核对，真实少伤害时才显示红色提示，悬浮详情说明缺失次数。尚未确认或上次结果不冒充当前结论。

发布包已核对桌面1440／窄屏390的${requiredChecks.length}项流程，包含真实鼠标拖拽、多选、取消、键盘、复制粘贴删除、连续排轴、跨方案及保存/JSON恢复。具体检查见release.json；本包是限定场景用户验收候选，不表示全角色或实机验收完成。
`,'utf8');
await writeFile(path.join(output,'启动验收.cmd'),'@echo off\r\nchcp 65001 >nul\r\ncd /d "%~dp0"\r\necho 请打开 http://127.0.0.1:5186/#/workbench\r\nnode serve.mjs\r\npause\r\n','utf8');
await mkdir(path.join(output,'checks'));
await writeFile(path.join(output,'checks/browser-acceptance.json'),JSON.stringify(browser,null,2)+'\n','utf8');
await writeFile(path.join(output,'checks/verification.json'),JSON.stringify(verification,null,2)+'\n','utf8');
await writeFile(path.join(root,argument('--manifest-output','work/cn-boss-release/package-rc8.json')),JSON.stringify({releaseName,output,manifest},null,2)+'\n','utf8');
console.log(JSON.stringify({output,version:manifest.version,readyForUserReview:true}));
