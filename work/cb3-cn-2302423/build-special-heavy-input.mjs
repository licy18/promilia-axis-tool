import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {isDeepStrictEqual} from 'node:util';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));

export async function loadSpecialHeavyCooldownSources() {
  const base='work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/';
  const [skills,logic,levels]=await Promise.all(['skill','skillsub_logic','skill_level'].map(n=>read(`${base}${n}.json`)));
  return {build:'2160028',dataBuild:'2302423',sourceSnapshotId:'cn-pc-2302423-planning',skillRows:skills.rows.filter(r=>[10101012,10101013,10101005,10101025].includes(r.id)),
    logicRows:logic.rows.filter(r=>r.skillId===10101042),levelRows:levels.rows.filter(r=>r.skillId===10101042)};
}

export async function buildQHeavyReferenceInput() {
  const input=await read('src/data/cnPlanningSupportedQE.json'),heavy=await buildSpecialHeavyInput(1);
  const wind=await read('fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json');
  const c=input.cnCombatContract,h=heavy.cnCombatContract;
  input.gameData.heroBundles=heavy.gameData.heroBundles;c.nativeSkillBindings=h.nativeSkillBindings;
  input.project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:1,10101012:1,10101013:1}};
  input.project.actors[0].initialEnergy=100;
  input.project.actions=input.project.actions.filter(a=>a.skillId===10101013);
  input.project.time.durationMs=14000;
  const q=c.automaticActionPrograms.templates.find(t=>t.skillId===10101013);
  const bridge=q.program.instructions.find(i=>i.fields?.skillId===10101042&&i.fields.bridge?.rawValue===3);
  q.selectedOrdinals=[...q.program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal),bridge.ordinal];
  q.interruptAtEnd=true;
  delete q.selectionPolicy;
  c.automaticActionPrograms.templates.push(h.automaticActionPrograms.templates[0]);
  c.automaticActionPrograms.formRouting='skill-index-state';
  c.actionLayerBindings.catalog.programs.push(h.automaticActionPrograms.templates[0].program);
  const objects=[...new Map([...c.actionLayerBindings.objects,...h.actionLayerBindings.objects,...wind.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;
  c.actionLayerBindings.formulas=h.actionLayerBindings.formulas;c.targetInjections.formulas=h.targetInjections.formulas;
  c.automaticBulletBirths=h.automaticBulletBirths;
  c.automaticActionBridges={initialReady:false,inputs:[],successors:[],cooldownSources:await loadSpecialHeavyCooldownSources()};
  c.automaticWindMarks.refundObserver={injectionPolicy:'native-synchronous-execute',admissionByTriggerId:{},
    stackSource:wind.objects.find(o=>o.data.fields.elementConfigId===750),controllingActorPolicy:'single-actor-reference',
    clock:{policy:'stationary-unscaled-reference',phaseOrder:'after-source-events',stepMs:20}};
  input.project.metadata={scope:'Q打断派生增强特殊重击的核心参考，非完整循环验收',
    assumptions:['初始能量100，零弦，技能等级1','固定目标接触且保留原生重复命中间隔','结缘获风沿原Q模板的显式准入','重击4000ms窗口为参考值']};
  return input;
}

export async function buildNormalHeavyReferenceInput() {
  const x=await read('src/data/cnPlanningSupportedNormal.json'),heavy=await buildSpecialHeavyInput(0);
  const wind=await read('fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json'),c=x.cnCombatContract,h=heavy.cnCombatContract;
  x.gameData.heroBundles=heavy.gameData.heroBundles;c.nativeSkillBindings=h.nativeSkillBindings;
  x.project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:1}};
  x.project.time.durationMs=10000;
  c.automaticActorProperties=true;
  c.independentPrograms={policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:4,
    entityOrder:'main-before-independent-birth-order',attributeSnapshotPolicy:'creation-actor-battle-properties'};
  c.automaticActionPrograms.templates.push(h.automaticActionPrograms.templates[0]);
  c.actionLayerBindings.catalog.programs.push(h.automaticActionPrograms.templates[0].program);
  const a5=c.automaticActionPrograms.templates.find(t=>t.skillId===10101005);
  a5.selectedOrdinals.push(a5.program.instructions.find(i=>i.fields?.skillId===10101042&&i.fields.bridge?.rawValue===3).ordinal);
  const objects=[...new Map([...h.actionLayerBindings.objects,...c.actionLayerBindings.objects,...wind.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
  c.actionLayerBindings.formulas=h.actionLayerBindings.formulas;c.targetInjections.formulas=h.targetInjections.formulas;
  c.automaticBulletBirths.catalog.bullets.push(...h.automaticBulletBirths.catalog.bullets);
  c.automaticBulletBirths.templates.push(...h.automaticBulletBirths.templates);
  c.automaticBulletBirths.descendants={maxDepth:4,maxInstances:16};
  c.automaticActionBridges.cooldownSources=await loadSpecialHeavyCooldownSources();
  const times=[0,600,1500,2600,3500];
  for(let i=1;i<5;i++) {
    const parent=c.automaticActionPrograms.templates.find(t=>t.skillId===10101000+i);
    const bridge=parent.program.instructions.find(o=>o.behaviorType==='ConfigEventBridgeBehaviorData'&&o.fields.bridge.rawValue===0);
    c.automaticActionBridges.inputs.push({actionId:`A${i}`,ordinal:bridge.ordinal,timeMs:times[i]});
    c.automaticActionBridges.successors.push({sourceActionId:`A${i}`,actionId:`A${i+1}`,durationMs:3600,skillLevel:1});
  }
  c.automaticWindConsumption={damageByActor:{xiaoyu:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}};
  c.automaticWindMarks.refundObserver={injectionPolicy:'native-synchronous-execute',admissionByTriggerId:{},
    stackSource:wind.objects.find(o=>o.data.fields.elementConfigId===750),controllingActorPolicy:'single-actor-reference',
    clock:{policy:'stationary-unscaled-reference',phaseOrder:'after-source-events',stepMs:20}};
  return x;
}

export async function buildQEnhancedNormalReferenceInput() {
  const x=await read('src/data/cnPlanningSupportedQE.json'),all=await buildSpecialHeavyInput(1),c=x.cnCombatContract;
  x.gameData.heroBundles=all.gameData.heroBundles;c.nativeSkillBindings=all.cnCombatContract.nativeSkillBindings;
  x.project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:1,10101013:1}};
  x.project.actors[0].initialEnergy=100;
  x.project.actions=x.project.actions.filter(a=>a.skillId===10101013);
  x.project.actions.push({...x.project.actions[0],id:'enhanced-a1',skillId:10101001,startMs:9500,durationMs:3600});
  x.project.time.durationMs=24000;
  const full=await read('work/cb3-cn-0306/xiaoyu-101010/action-programs.json');
  const programs=full.programs.filter(p=>[10101001,10101004,10101005].includes(p.controlId)&&p.formIndex===1);
  const refs=new Set(programs.flatMap(p=>p.instructions.flatMap(i=>[...(i.ownElements??[]),...(i.targetElements??[])].map(r=>r.sourceKey))));
  const own=gunzipSync(await readFile(resolve(root,'work/cb3-cn-0306/xiaoyu-101010/objects.jsonl.gz'))).toString('utf8').trim().split('\n').map(JSON.parse).filter(o=>refs.has(o.key));
  const objects=[...new Map([...c.actionLayerBindings.objects,...own].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
  c.actionLayerBindings.formulas=all.cnCombatContract.actionLayerBindings.formulas;c.targetInjections.formulas=c.actionLayerBindings.formulas;
  c.actionLayerBindings.catalog.programs.push(...programs);
  c.automaticActionPrograms.templates.push(...programs.map(program=>({ownerKey:'hero:101010',skillId:program.controlId,program,
    selectedOrdinals:program.instructions.filter(i=>['inject-own','inject-window','spawn-bullets'].includes(i.opcode)||
      i.behaviorType==='ConfigIndependentSkillBehaviorData'||i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge.rawValue===0).map(i=>i.ordinal),
    interruptAtEnd:true,initialOwnClockByOrdinal:Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
    recoveryIdsBySource:Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,String(7000+program.controlId-10101000)]))})));
  c.automaticActionPrograms.templates.find(t=>t.skillId===10101013).interruptAtEnd=true;
  c.automaticActionPrograms.formRouting='skill-index-state';
  c.automaticActionBridges={initialReady:false,inputs:[],successors:[]};
  c.independentPrograms={policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:4,
    entityOrder:'main-before-independent-birth-order',attributeSnapshotPolicy:'creation-actor-battle-properties'};
  x.project.metadata={scope:'Q后增强A1→A4→A5来源参考，非完整循环验收',assumptions:[
    '初始能量100、零弦、固定基础面板','静止单目标默认命中，位移不模拟','共享世界20ms网格及显式实体顺序','独立实例复制创建时属性']};
  return x;
}

export async function buildQNormalHeavyReferenceInput() {
  const x=await read('src/data/cnPlanningSupportedQNormal.json'),heavy=await buildQHeavyReferenceInput();
  const normal=await read('src/data/cnPlanningSupportedNormal.json'),n=normal.cnCombatContract;
  const normalHeavy=await read('src/data/cnPlanningSupportedNormalHeavy.json'),nh=normalHeavy.cnCombatContract;
  const c=x.cnCombatContract,h=heavy.cnCombatContract;
  const template=h.automaticActionPrograms.templates.find(t=>t.skillId===10101042);
  const decoded=await read('work/visual-continuation/xiaoyu-track-groups-20261016/action-programs.json');
  const decodedProgram=decoded.programs.find(p=>p.controlId===10101042&&p.formIndex===1);
  if(!decodedProgram?.instructions.find(i=>i.ordinal===38)?.fields.conditions)throw new Error('Decoded heavy track selection missing');
  template.program=decodedProgram;
  template.selectedOrdinals.push(38,39,40);
  template.trackGroupSelection='prior-bond-lifecycle';
  c.automaticActionPrograms.templates.push(template);
  c.actionLayerBindings.catalog.programs.push(template.program);
  const normalTemplates=n.automaticActionPrograms.templates.filter(t=>[10101003,10101004,10101005].includes(t.skillId));
  c.automaticActionPrograms.templates.push(...normalTemplates);
  c.actionLayerBindings.catalog.programs.push(...normalTemplates.map(t=>t.program));
  const plainHeavy=nh.automaticActionPrograms.templates.find(t=>t.skillId===10101042&&t.program.formIndex===0);
  plainHeavy.selectedOrdinals.push(...plainHeavy.program.instructions.filter(i=>i.fields?.bridge?.rawValue===0).map(i=>i.ordinal));
  c.automaticActionPrograms.templates.push(plainHeavy);c.actionLayerBindings.catalog.programs.push(plainHeavy.program);
  const plainA5=normalTemplates.find(t=>t.skillId===10101005);
  plainA5.selectedOrdinals.push(plainA5.program.instructions.find(i=>i.fields?.skillId===10101042&&i.fields.bridge?.rawValue===3).ordinal);
  const a5=c.automaticActionPrograms.templates.find(t=>t.skillId===10101005&&t.program.formIndex===1);
  const bridge=a5.program.instructions.find(i=>i.fields?.skillId===10101042&&i.fields.bridge?.rawValue===3&&i.fields.interruptBehavior?.rawValue===1);
  // Only the CastSkill window is executable; the earlier hint window is not a cast.
  if(!bridge)throw new Error('Enhanced A5 CastSkill bridge missing');
  a5.selectedOrdinals.push(bridge.ordinal);
  const objects=[...new Map([...n.actionLayerBindings.objects,...h.actionLayerBindings.objects,...c.actionLayerBindings.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
  c.automaticBulletBirths=h.automaticBulletBirths;
  c.automaticBulletBirths.catalog.bullets.push(...n.automaticBulletBirths.catalog.bullets);
  c.automaticBulletBirths.templates.push(...n.automaticBulletBirths.templates);
  const heavyIds=new Set(c.automaticBulletBirths.catalog.bullets.map(b=>b.bulletId));
  c.automaticBulletBirths.catalog.bullets.push(...nh.automaticBulletBirths.catalog.bullets.filter(b=>!heavyIds.has(b.bulletId)));
  c.automaticBulletBirths.templates.push(...nh.automaticBulletBirths.templates.filter(b=>!heavyIds.has(b.bulletId)));
  Object.assign(c.automaticWindMarks.admissionById,n.automaticWindMarks.admissionById);
  c.automaticBulletBirths.descendants={maxDepth:4,maxInstances:16};
  c.automaticActionBridges.cooldownSources=h.automaticActionBridges.cooldownSources;
  c.automaticWindMarks.refundObserver=h.automaticWindMarks.refundObserver;
  x.project.time.durationMs=24000;
  return x;
}

export async function buildSpecialHeavyInput(formIndex=0) {
  if(![0,1].includes(formIndex))throw new Error('Special-heavy form must be 0 or 1');
  const input=await read('src/data/cnPlanningSupportedE.json');
  const bundle=await read('work/cb3-cn-0306/xiaoyu-101010/intake.json');
  const rows=await read('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/skill_level.json');
  if(!isDeepStrictEqual(bundle.hero,input.gameData.heroBundles[0].hero))throw new Error('Current hero differs from special-heavy source');
  for(const skill of bundle.skills)for(const level of skill.levels)
    if(!isDeepStrictEqual(level.sourceRow,rows.rows.find(r=>r.id===level.sourceRow.id)))throw new Error('Current skill row differs');
  bundle.sourceSnapshotId=input.gameData.sourceSnapshot.id;
  input.gameData.heroBundles=[bundle];
  const all=await read('work/cb3-cn-0306/xiaoyu-101010/action-programs.json');
  const program=all.programs.find(p=>p.controlId===10101042&&p.formIndex===formIndex);
  const graph=await read('work/cb3-cn-0306/xiaoyu-101010/bullet-graph.json');
  const sourceObjects=gunzipSync(await readFile(resolve(root,'work/cb3-cn-0306/xiaoyu-101010/objects.jsonl.gz')))
    .toString('utf8').trim().split('\n').map(JSON.parse);
  const refs=new Set(program.instructions.flatMap(i=>[...(i.ownElements??[]),...(i.targetElements??[])].map(r=>r.sourceKey)));
  const objects=[...new Map([...sourceObjects.filter(o=>refs.has(o.key)),...graph.elementSources].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  const c=input.cnCombatContract;
  const recoveryIdsBySource=Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7042']));
  c.nativeSkillBindings={catalog:bundle,levelSource:'actor-owned-skills'};
  c.actionLayerBindings.objects=objects;c.actionLayerBindings.catalog.programs=[program];
  c.actionLayerBindings.formulas=(await read('work/cb3-cn-0306/current-formula-native/objects.json'))[0].data.array.map(p=>({...p,build:'2160028'}));
  c.targetInjections.objects=objects;c.targetInjections.formulas=c.actionLayerBindings.formulas;
  c.automaticActionPrograms.templates=[{ownerKey:'hero:101010',skillId:10101042,program,
    selectedOrdinals:program.instructions.filter(i=>['inject-own','inject-window','spawn-bullets'].includes(i.opcode)).map(i=>i.ordinal),
    interruptAtEnd:true,recoveryIdsBySource}];
  c.automaticBuffLifecycles=true;c.automaticActorProperties=true;
  const ids=formIndex===0?[101010015,101010017]:[101010016,101010018];
  const bullets=graph.bullets.filter(b=>ids.includes(b.bulletId)).map(b=>{
    for(const branch of b.branches)for(const action of branch.actions)if(action.actionType===9)
      action.colliderModification=b.data.fields.bulletLogicObjects[branch.index].fields.actionObjects[action.ordinal].fields.actionModifyCollider.fields;
    const {data,...definition}=b;return definition;
  });
  c.automaticBulletBirths={policy:'preloaded-stationary-reference',stepMs:20,
    descendants:{maxDepth:2,maxInstances:4},catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets},
    templates:bullets.map(b=>({bulletId:b.bulletId,contactPolicy:'stationary-assumed-contact-reference',conditions:{},entityTypeMask:1,
      logicIntervalSeconds:.02,recoveryIdsBySource}))};
  input.project.actions=[{...input.project.actions[0],id:'special-heavy',skillId:10101042,durationMs:4000}];
  input.project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:1}};
  input.project.time.durationMs=6000;
  input.project.name=`小玉特殊重击形态${formIndex}来源参考`;
  input.project.metadata={scope:'特殊重击动作至前后段弹体来源参考，非完整角色验收',
    assumptions:['固定面板、单目标条件默认命中','动作从10101042起步，前置重击资源链未在此输入验收','弹体自身元素待实际准入绑定','4000ms主动作窗口为参考值']};
  input.gameData.sourceSnapshot.scope=input.project.metadata.scope;
  return input;
}
