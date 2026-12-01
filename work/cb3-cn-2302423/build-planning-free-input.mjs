import {readFile,writeFile} from 'node:fs/promises';
const read=async name=>JSON.parse(await readFile(new URL(`../../src/data/cnPlanningSupported${name}.json`,import.meta.url),'utf8'));
const sources=await Promise.all(['OrdinaryHeavy','QE','Normal','Entry'].map(read));
const dodge=JSON.parse(await readFile(new URL('../../src/data/cnPlanningDodgeSource.json',import.meta.url),'utf8'));
if(sources.some(s=>s.gameData.sourceSnapshot?.id!=='cn-pc-2302423-planning'))throw new Error('Current source templates required');
const input=structuredClone(sources[0]),c=input.cnCombatContract;
const union=(arrays,key)=>[...new Map(arrays.flat().map(row=>[key(row),row])).values()];
const objectKey=o=>`${o.source.assetPath}|${o.source.localId}`;
// OrdinaryHeavy carries reviewed scalar/UID supplements (including 219 ->
// 750). Later narrow templates may contain the same object before that review;
// they can add new identities but must not erase a reviewed decoded object.
const objectMap=new Map();
for(const object of sources.flatMap(s=>[s.cnCombatContract.actionLayerBindings.objects,s.cnCombatContract.targetInjections.objects]).flat())
  if(!objectMap.has(objectKey(object)))objectMap.set(objectKey(object),object);
const objects=[...objectMap.values()];
const formulas=union(sources.flatMap(s=>[s.cnCombatContract.actionLayerBindings.formulas,s.cnCombatContract.targetInjections.formulas]),r=>r.id);
const templates=new Map();
for(const source of sources)for(const original of source.cnCombatContract.automaticActionPrograms.templates) {
  const t=structuredClone(original),key=`${t.skillId}|${t.program.formIndex}`;
  const selected=t.selectionPolicy==='source-injections'?t.program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal):t.selectedOrdinals;
  delete t.selectionPolicy;
  t.interruptAtEnd=true;
  t.selectedOrdinals=[...new Set([...selected,...t.program.instructions.filter(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&
    (i.fields.bridge?.rawValue===0||i.fields.bridge?.rawValue===3&&[0,1].includes(i.fields.interruptBehavior?.rawValue))||
    ['ConfigInputIgnoreData','ConfigSkillTimelineData'].includes(i.behaviorType)||
    i.behaviorType==='ConfigSpecialStateBehaviorData'&&i.fields.specialStateType?.rawValue===28).map(i=>i.ordinal)])];
  if(templates.has(key)) {
    const previous=templates.get(key);
    if(JSON.stringify(previous.program)!==JSON.stringify(t.program))throw new Error('Conflicting current source program: '+key);
    previous.selectedOrdinals=[...new Set([...previous.selectedOrdinals,...t.selectedOrdinals])];
  } else templates.set(key,t);
}
for(const program of dodge.programs) {
  const selectedOrdinals=program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)||
    ['ConfigTrackGroupSelectBehaviorData','ConfigDodgeBehaviorData','ConfigEventBridgeBehaviorData'].includes(i.behaviorType)).map(i=>i.ordinal);
  const recoveryIdsBySource={...sources[0].cnCombatContract.automaticActionPrograms.templates[0].recoveryIdsBySource};
  const initialOwnClockByOrdinal=Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1]));
  templates.set(`${program.controlId}|${program.formIndex}`,{ownerKey:'hero:101010',skillId:program.controlId,program,
    selectedOrdinals,initialOwnClockByOrdinal,recoveryIdsBySource,interruptAtEnd:true,
    ...(program.instructions.some(i=>i.behaviorType==='ConfigTrackGroupSelectBehaviorData')?{trackGroupSelection:'ground-dodge-marker-reference'}:{})});
}
c.automaticActionPrograms.templates=[...templates.values()];
c.actionLayerBindings.catalog.programs=c.automaticActionPrograms.templates.map(t=>t.program);
c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;c.counterTriggers.objects=objects;c.automaticActionPrograms.freezeFeedback.objects=objects;
c.actionLayerBindings.formulas=formulas;c.targetInjections.formulas=formulas;c.counterTriggers.formulas=formulas;
for(const [actor,map] of Object.entries(c.actionLayerBindings.skillAvailabilityByActor))for(const id of [10101001,10101010,10101012,10101013,10101014,10101024,10101015,10101021,10101042])map[id]=true;
const bulletSources=sources.map(s=>s.cnCombatContract.automaticBulletBirths).filter(Boolean);
c.automaticBulletBirths.catalog.bullets=union(bulletSources.map(b=>b.catalog.bullets),b=>b.bulletId);
c.automaticBulletBirths.templates=union(bulletSources.map(b=>b.templates),b=>b.bulletId);
c.automaticBulletBirths.descendants={maxDepth:Math.max(...bulletSources.map(b=>b.descendants.maxDepth)),maxInstances:Math.max(...bulletSources.map(b=>b.descendants.maxInstances))};
for(const field of ['skillRows','logicRows','levelRows'])c.automaticActionBridges.cooldownSources[field]=union(sources.map(s=>s.cnCombatContract.automaticActionBridges?.cooldownSources?.[field]??[]),r=>field==='logicRows'?r.skillId:r.id);
c.automaticActionBridges.cooldownSources.logicRows=union([c.automaticActionBridges.cooldownSources.logicRows,dodge.logicRows],r=>r.skillId);
c.groundDodge={policy:'source-ground-tap-dodge-reference',sourceSnapshotId:'cn-pc-2302423-planning',grounded:true,witchTime:false,
  incomingAttacks:false,heldSprint:false,initialMarkerCount:0,initialHintState:'idle-ready-reference',
  clockPolicy:'unscaled-global-grid-before-input-reference',stepMs:20};
for(const field of ['automaticWindMarks','automaticLightMarks','automaticBulletOwnInjections']) {
  const maps=sources.map(s=>s.cnCombatContract[field]?.admissionById??{});
  c[field]={...c[field],admissionById:Object.assign({},...maps)};
}
c.automaticActionBridges.inputs=[];c.automaticActionBridges.successors=[];c.counterTriggers.successors=[];
c.actionCosts={policy:'source-base-sp-cost'};
c.mainSkillLifecycle={policy:'source-configured-main-frame-count-reference',sourceSnapshotId:'cn-pc-2302423-planning',
  frameGroupPolicy:'equal-declared-groups-reference'};
c.inputControls={policy:'source-skill-timeline-input-reference',sourceSnapshotId:'cn-pc-2302423-planning',
  controllingActorPolicy:'single-actor-reference',inKiBoBattle:false,cameraPolicy:'source-timeline-immediate-reference'};
input.project.actions=[{...sources[1].project.actions[0],id:'free-root',actorId:input.project.actors[0].id}];
input.project.actors[0].initialEnergy=100;
input.project.time.durationMs=15000;
input.project.metadata={scope:'当前来源语义输入与真实窗口参考，含显式初始入场后的续接；不代表切人或完整角色验收'};
await writeFile(new URL('../../src/data/cnPlanningSupportedFreeInput.json',import.meta.url),JSON.stringify(input)+'\n');
console.log(JSON.stringify({templates:templates.size,objects:objects.length,formulas:formulas.length,bullets:c.automaticBulletBirths.catalog.bullets.length}));
