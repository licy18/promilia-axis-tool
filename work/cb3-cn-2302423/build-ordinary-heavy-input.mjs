import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {buildSpecialHeavyInput,buildQHeavyReferenceInput} from './build-special-heavy-input.mjs';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
export async function buildOrdinaryHeavyReferenceInput() {
  const x=await buildSpecialHeavyInput(0),q=await buildQHeavyReferenceInput(),c=x.cnCombatContract;
  const decoded=await read('../visual-continuation/xiaoyu-track-groups-20261016/action-programs.json');
  const programs=decoded.programs.filter(p=>p.controlId===10101010);
  const graph=await read('../cb3-cn-0306/xiaoyu-101010/bullet-graph.json');
  const source=gunzipSync(await readFile(new URL('../cb3-cn-0306/xiaoyu-101010/objects.jsonl.gz',import.meta.url))).toString('utf8').trim().split('\n').map(JSON.parse);
  const objects=[...new Map([...source,...graph.elementSources].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  const recoveryIdsBySource=Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7010']));
  c.actionLayerBindings={...c.actionLayerBindings,objects,catalog:{...c.actionLayerBindings.catalog,programs},
    skillAvailabilityByActor:q.cnCombatContract.actionLayerBindings.skillAvailabilityByActor,
    gradeByActor:{xiaoyu:0},randomSource:{policy:'seeded-reference',seed:12345}};
  c.targetInjections.objects=objects;c.automaticBuffSkillIndices=true;
  c.bondTimers=q.cnCombatContract.bondTimers;
  c.automaticActionPrograms.templates=programs.map(program=>({ownerKey:'hero:101010',skillId:10101010,program,
    selectedOrdinals:program.instructions.filter(i=>['inject-own','inject-window','spawn-bullets'].includes(i.opcode)||
      i.fields?.bridge?.rawValue===3).map(i=>i.ordinal),
    initialOwnClockByOrdinal:Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
    recoveryIdsBySource,interruptAtEnd:true}));
  c.automaticActionPrograms.formRouting='skill-index-state';
  const table='../cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/';
  const [skills,logic,levels]=await Promise.all(['skill','skillsub_logic','skill_level'].map(name=>read(table+name+'.json')));
  c.automaticActionBridges={initialReady:false,inputs:[],successors:[],cooldownSources:{build:'2160028',dataBuild:'2302423',
    skillRows:skills.rows.filter(r=>r.id===10101010),logicRows:logic.rows.filter(r=>r.skillId===10101010),levelRows:levels.rows.filter(r=>r.skillId===10101010)}};
  c.automaticActionPrograms.freezeFeedback={...q.cnCombatContract.automaticActionPrograms.freezeFeedback,objects};
  const bullet=graph.bullets.find(b=>b.bulletId===101010010),{data,...definition}=bullet;
  c.automaticBulletBirths={policy:'preloaded-stationary-reference',stepMs:20,
    catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets:[definition]},
    templates:[{bulletId:101010010,contactPolicy:'stationary-assumed-contact-reference',conditions:{'0:0':false,'2:0':false},entityTypeMask:1,
      logicIntervalSeconds:.02,recoveryIdsBySource}]};
  c.counterTriggers={executeIndexDispel:true,objects,formulas:c.actionLayerBindings.formulas,catalog:c.actionLayerBindings.catalog,
    listenerSource:'action-own-receipts',eventSource:'listener-acquisition',cooldownInitialization:'native-reset',
    ownedSkillControlsByActor:{xiaoyu:{10101010:10101010}},
    successors:[]};
  x.project.actions=Array.from({length:3},(_,i)=>({...x.project.actions[0],id:`ordinary-heavy-${i+1}`,skillId:10101010,startMs:i*5000,durationMs:4000}));
  x.project.time.durationMs=24000;
  x.project.metadata={scope:'普通重击含弹体资源来源参考，尚非合法输入循环',assumptions:[
    '三次显式根施放，4000ms参考窗口','静止默认接触、随机种子12345','距离条件0:0及2:0显式为false，未模拟弹体移动，接触分支保留原生命中准入',
    '调用方需按实际own事件绑定准入并选择实际触发的爆发请求']};
  return x;
}
