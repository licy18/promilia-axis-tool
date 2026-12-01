import {readFile} from 'node:fs/promises';
import {buildOrdinaryHeavyReferenceInput} from './build-ordinary-heavy-input.mjs';
import {buildQHeavyReferenceInput} from './build-special-heavy-input.mjs';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
export async function buildEntryReferenceInput(grade=0) {
  const x=await buildOrdinaryHeavyReferenceInput(),c=x.cnCombatContract;
  const q=await buildQHeavyReferenceInput();
  const source=await read('../visual-continuation/xiaoyu-track-groups-20261016/action-programs.json');
  const program=source.programs.find(p=>p.controlId===10101021&&p.formIndex===0);
  if(!x.gameData.heroBundles[0].hero.skillList.split('|').includes('203#10101021'))throw new Error('Current EnterSkill slot mismatch');
  const objects=c.actionLayerBindings.objects,recoveryIdsBySource=Object.fromEntries(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7021']));
  c.actionLayerBindings.catalog.programs=[program];c.actionLayerBindings.gradeByActor={xiaoyu:grade};
  c.automaticActionPrograms.templates=[{ownerKey:'hero:101010',skillId:10101021,program,
    selectedOrdinals:program.instructions.filter(i=>['inject-own','inject-window','spawn-bullets'].includes(i.opcode)||i.fields?.bridge?.rawValue===3).map(i=>i.ordinal),
    recoveryIdsBySource,interruptAtEnd:true}];
  c.automaticActionBridges={initialReady:false,inputs:[],successors:[]};delete c.counterTriggers;
  const graph=await read('../cb3-cn-0306/xiaoyu-101010/bullet-graph.json');
  const bullets=graph.bullets.filter(b=>[101010211,101010212].includes(b.bulletId)).map(b=>{
    for(const branch of b.branches)for(const action of branch.actions)if(action.actionType===9)
      action.colliderModification=b.data.fields.bulletLogicObjects[branch.index].fields.actionObjects[action.ordinal].fields.actionModifyCollider.fields;
    const {data,...definition}=b;return definition;
  });
  c.automaticBulletBirths={policy:'preloaded-stationary-reference',stepMs:20,descendants:{maxDepth:2,maxInstances:4},
    catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets},
    templates:bullets.map(b=>({bulletId:b.bulletId,contactPolicy:'stationary-assumed-contact-reference',conditions:{},entityTypeMask:1,
      logicIntervalSeconds:.02,recoveryIdsBySource}))};
  c.automaticWindConsumption=q.cnCombatContract.automaticWindConsumption;
  const own=program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010215));
  const ownIndex=own.ownElements.findIndex(e=>e.elementId===101010215);
  c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,
    admissionById:{[`entry:start:${own.ordinal}:entry-wind:${ownIndex}:1`]:true}};
  x.project.actors[0].cultivation={grade};
  x.project.actors[0].nativeOwnedSkills={complete:true,levels:{10101001:1,10101021:1}};
  x.project.actions=[{...x.project.actions[0],id:'entry',skillId:10101021,startMs:0,durationMs:4000}];
  x.project.time.durationMs=5000;
  x.project.metadata={scope:'入场技显式调用参考；切人前置假定满足，尚非切人合法性验收',
    assumptions:['静止单目标默认接触，保留原生弹体命中间隔','4000ms执行窗口为参考','当前输入不证明队伍切人资格或调度']};
  return x;
}
