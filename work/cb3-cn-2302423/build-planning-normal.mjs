import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {gunzipSync} from 'node:zlib';
import {buildA4Input} from '../cb3-cn-2243147/build-a4-input.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const input=await read('src/data/cnPlanningSupportedE.json');
const [a1,a2,rows]=await Promise.all([read('fixtures/client-intake/cn-xiaoyu-a1-program-2160028.json'),
  read('fixtures/client-intake/cn-xiaoyu-a2-program-2160028.json'),read('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/skill_level.json')]);
const bundle=await read('work/cb3-cn-0306/xiaoyu-101010/intake.json');
const fullPrograms=await read('work/cb3-cn-0306/xiaoyu-101010/action-programs.json');
const graph=await read('work/cb3-cn-0306/xiaoyu-101010/bullet-graph.json');
const a5=await read('fixtures/client-intake/cn-xiaoyu-a5-program-2160028.json');
if(!isDeepStrictEqual(bundle.hero,input.gameData.heroBundles[0].hero))throw new Error('Normal source hero differs');
bundle.skills=bundle.skills.filter(s=>s.skillId>=10101001&&s.skillId<=10101005);
bundle.controls=bundle.controls.filter(s=>s.skillId>=10101001&&s.skillId<=10101005);
for(const skill of bundle.skills)for(const level of skill.levels)
  if(!isDeepStrictEqual(level.sourceRow,rows.rows.find(r=>r.id===level.sourceRow.id)))throw new Error('Normal source skill row differs');
bundle.sourceSnapshotId=input.gameData.sourceSnapshot.id;
input.gameData.heroBundles=[bundle];
input.gameData.sourceSnapshot.scope='当前同内容普通A1→A5来源参考；A5为固定面板独立终段，未验收完整角色或增强链';
input.gameData.sourceSnapshot.evidence.push('work/cb3-cn-2302423/build-planning-normal.mjs');
const c=input.cnCombatContract;
const programs=fullPrograms.programs.filter(p=>p.controlId>=10101001&&p.controlId<=10101005&&p.formIndex===0);
const refs=new Set(programs.flatMap(p=>p.instructions.flatMap(i=>[...(i.ownElements??[]),...(i.targetElements??[])].map(e=>e.sourceKey))));
const own=gunzipSync(await readFile(resolve(root,'work/cb3-cn-0306/xiaoyu-101010/objects.jsonl.gz'))).toString('utf8').trim().split('\n').map(JSON.parse).filter(o=>refs.has(o.key));
const objects=[...new Map([...a1.objects,...a2.objects,...own,...graph.elementSources,...a5.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
c.nativeSkillBindings={catalog:bundle,levelSource:'actor-owned-skills'};
c.targetInjections.objects=objects;c.targetInjections.events=[];
c.actionLayerBindings.objects=objects;c.actionLayerBindings.catalog.programs=programs;
c.automaticBuffLifecycles=true;
c.automaticActionPrograms.templates=programs.map(program=>({ownerKey:'hero:101010',skillId:program.controlId,program,
  selectedOrdinals:program.instructions.filter(i=>['inject-own','inject-window','spawn-bullets'].includes(i.opcode)||
    program.controlId===10101005&&i.ordinal===7||
    i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge.rawValue===0).map(i=>i.ordinal),interruptAtEnd:true,
  initialOwnClockByOrdinal:Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
  recoveryIdsBySource:Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,String(7000+program.controlId-10101000)]))}));
c.automaticActionPrograms.formRouting='skill-index-state';
c.automaticActionPrograms.freezeFeedback={controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',objects,enemyId:input.project.enemy.id,
  entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
c.automaticActionBridges={initialReady:false,inputs:[],successors:[]};
c.independentPrograms={policy:'preloaded-terminal-tail-reference',stepMs:20};
c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{'A5:frame:31:instruction:8:own:0:mark:0':true}};
c.automaticBulletBirths=(await buildA4Input(1)).cnCombatContract.automaticBulletBirths;
const {data,...a3Bullet}=graph.bullets.find(b=>b.bulletId===101010003);
c.automaticBulletBirths.catalog.bullets.push(a3Bullet);
const child=c.automaticBulletBirths.templates.find(t=>t.bulletId===101010002);
child.pose.position={x:0,y:1.5,z:5};child.contactGeometry.target.center={x:0,y:1.5,z:5};
c.automaticBulletBirths.templates.push({bulletId:101010003,logicIntervalSeconds:.05,
  pose:{position:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}},motion:{phaseOrder:'before-logic',targetPosition:{x:0,y:0,z:0}},
  contactGeometry:{policy:'stationary-sphere-overlap-reference',initialSeconds:0,target:{shape:'sphere',center:{x:0,y:1.5,z:5},radius:.5}},
  recoveryIdsBySource:Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7003'])),conditions:{'2:1':false}});
input.project.actions=[{...input.project.actions[0],id:'A1',skillId:10101001,startMs:0,durationMs:3600}];
input.project.time.durationMs=3800;
input.project.metadata={scope:'普通A1→A5来源输入参考，非完整小玉验收',assumptions:['A3固定球形目标接触参考','A4父弹默认接触、子弹固定目标位置','A5固定面板独立终段，31帧风注入按无额外免疫准入','位移等未支持效果保留诊断']};
await writeFile(resolve(root,'src/data/cnPlanningSupportedNormal.json'),JSON.stringify(input)+'\n');
