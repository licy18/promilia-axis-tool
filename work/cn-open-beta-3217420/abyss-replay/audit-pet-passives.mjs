import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';

const args=process.argv.slice(2);
const flags=new Set(args.filter(arg=>arg.startsWith('--')));
const stage=args.find(arg=>!arg.startsWith('--'))??'pet-passives-batch';
const output=args.filter(arg=>!arg.startsWith('--'))[1]??'stage1-pet-passives-summary.json';
const scanAll=flags.has('--all');
const writeVerified=flags.has('--write')||flags.has('--write-verified');
const writeCleanOnly=flags.has('--write-clean');
const allowSkillFlag=args.find(arg=>arg.startsWith('--allow-partial-skills='))?.slice(23);
const allowedPartialSkills=new Set(allowSkillFlag?allowSkillFlag.split(',').map(Number).filter(Boolean):[5101201,5101102]);
const forceProperty=Number(args.find(arg=>arg.startsWith('--force-property='))?.slice(17));
const root=new URL('../../../',import.meta.url);
const sourceRoot=new URL('src/data/generated/cn-pet-sources/cn-pc-3217420-planning/',root);
const candidateRoot=new URL(`${stage}/`,import.meta.url);
const read=(dir,file)=>JSON.parse(readFileSync(new URL(file,dir),'utf8'));
const pairs=(original,additions,key)=>{
  const result=new Map(original.map(row=>[key(row),row]));
  for(const row of additions)if(!result.has(key(row)))result.set(key(row),row);
  return [...result.values()];
};

function collectReachableKeys(refs,objByKey){
  const seen=new Set();
  const visit=key=>{
    if(!key||seen.has(key))return;
    const obj=objByKey.get(key);
    if(!obj)return;
    seen.add(key);
    const walk=val=>{
      if(!val||typeof val!=='object')return;
      if(val.assetPath&&val.localId!=null&&!val.null){
        visit(`${val.assetPath}|${val.localId}`);
      }
      if(Array.isArray(val))for(const item of val)walk(item);
      else for(const child of Object.values(val))walk(child);
    };
    walk(obj.data?.fields);
  };
  for(const key of refs)visit(key);
  return seen;
}

export function mergePassivesBySlot(source,candidate,selectedSlots=null){
  assert.equal(source.sourceSnapshotId,candidate.sourceSnapshotId);
  assert.equal(source.pet.id,candidate.pet.id);
  const candidatePassives=(candidate.linkedSkills??[]).filter(row=>
    row.initialPassive&&(!selectedSlots||selectedSlots.has(row.slot)));
  if(!candidatePassives.length)return structuredClone(source);
  const skillIds=new Set(candidatePassives.map(row=>row.skillId));
  const controlIds=new Set(candidatePassives.flatMap(row=>(row.levels??[]).map(lvl=>lvl.controlId)).filter(Boolean));
  const mergedControls=(candidate.controls??[]).filter(ctrl=>controlIds.has(ctrl.controlId));
  const seedKeys=[];
  for(const ctrl of mergedControls){
    for(const ins of ctrl.program?.instructions??[]){
      for(const list of [ins.ownElements??[],ins.targetElements??[]]){
        for(const ref of list)if(ref?.sourceKey)seedKeys.push(ref.sourceKey);
      }
    }
  }
  const candObjByKey=new Map((candidate.objects??[]).map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
  const reachableKeys=collectReachableKeys(seedKeys,candObjByKey);
  const mergedObjects=(candidate.objects??[]).filter(o=>reachableKeys.has(`${o.source.assetPath}|${o.source.localId}`));
  const mergedLogic=(candidate.sourceTables?.skillsub_logic??[]).filter(row=>skillIds.has(row.skillId)||controlIds.has(row.skillId));
  const mergedEleValues=(candidate.sourceTables?.skillsub_ele_value??[]).filter(row=>skillIds.has(row.skillId));
  return {
    ...source,
    linkedSkills:pairs(source.linkedSkills??[],candidatePassives,row=>`${row.slot}|${row.skillId}`),
    controls:pairs(source.controls??[],mergedControls,row=>row.controlId),
    objects:pairs(source.objects??[],mergedObjects,row=>row.key??`${row.source.assetPath}|${row.source.localId}`),
    sourceTables:{
      ...source.sourceTables,
      skillsub_logic:pairs(source.sourceTables?.skillsub_logic??[],mergedLogic,row=>row.skillId),
      skillsub_ele_value:pairs(source.sourceTables?.skillsub_ele_value??[],mergedEleValues,row=>row.id),
    },
    ...(candidate.unresolvedLinkedSkills?{unresolvedLinkedSkills:candidate.unresolvedLinkedSkills}:{}),
  };
}

export function stripPassivesFromSource(source,{dropEmptyLinkedSkills=true}={}){
  const passiveLinks=(source.linkedSkills??[]).filter(row=>row.initialPassive);
  if(!passiveLinks.length){
    if(dropEmptyLinkedSkills&&Array.isArray(source.linkedSkills)&&source.linkedSkills.length===0){
      const copy={...source};
      delete copy.linkedSkills;
      return copy;
    }
    return structuredClone(source);
  }
  const activeLinks=(source.linkedSkills??[]).filter(row=>!row.initialPassive);
  const activeCtrlIds=new Set();
  for(const slotRow of Object.values(source.slots??{}))for(const lv of slotRow.levels??[])if(lv.controlId)activeCtrlIds.add(lv.controlId);
  for(const af of source.alternateForms??[])for(const lv of af.levels??[])if(lv.controlId)activeCtrlIds.add(lv.controlId);
  for(const row of activeLinks)for(const lv of row.levels??[])if(lv.controlId)activeCtrlIds.add(lv.controlId);
  const passiveSkillIds=new Set(passiveLinks.map(row=>row.skillId));
  const passiveCtrlIds=new Set(passiveLinks.flatMap(row=>(row.levels??[]).map(lv=>lv.controlId)).filter(id=>!activeCtrlIds.has(id)));
  const activeSeedKeys=[];
  for(const ctrl of source.controls??[])if(!passiveCtrlIds.has(ctrl.controlId)){
    for(const ins of ctrl.program?.instructions??[]){
      for(const list of [ins.ownElements??[],ins.targetElements??[]]){
        for(const ref of list)if(ref?.sourceKey)activeSeedKeys.push(ref.sourceKey);
      }
    }
  }
  const objByKey=new Map((source.objects??[]).map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
  const activeReachable=collectReachableKeys(activeSeedKeys,objByKey);
  const passiveSeedKeys=[];
  for(const ctrl of source.controls??[])if(passiveCtrlIds.has(ctrl.controlId)){
    for(const ins of ctrl.program?.instructions??[]){
      for(const list of [ins.ownElements??[],ins.targetElements??[]]){
        for(const ref of list)if(ref?.sourceKey)passiveSeedKeys.push(ref.sourceKey);
      }
    }
  }
  const passiveOnlyKeys=new Set([...collectReachableKeys(passiveSeedKeys,objByKey)].filter(k=>!activeReachable.has(k)));
  const next={
    ...source,
    controls:(source.controls??[]).filter(c=>!passiveCtrlIds.has(c.controlId)),
    objects:(source.objects??[]).filter(o=>!passiveOnlyKeys.has(`${o.source.assetPath}|${o.source.localId}`)),
    sourceTables:{
      ...source.sourceTables,
      skillsub_logic:(source.sourceTables?.skillsub_logic??[]).filter(r=>!passiveSkillIds.has(r.skillId)&&!passiveCtrlIds.has(r.skillId)),
      skillsub_ele_value:(source.sourceTables?.skillsub_ele_value??[]).filter(r=>!passiveSkillIds.has(r.skillId)),
    },
  };
  if(activeLinks.length>0)next.linkedSkills=activeLinks;
  else if(dropEmptyLinkedSkills)delete next.linkedSkills;
  else next.linkedSkills=[];
  return next;
}

export function collectSlotReachableElements(source,slot){
  const ls=(source.linkedSkills??[]).find(row=>row.skillId===slot.skillId&&row.slot===slot.slot);
  const controlIds=new Set((ls?.levels??[]).map(lv=>lv.controlId).filter(Boolean));
  if(!controlIds.size&&slot.controlId)controlIds.add(slot.controlId);
  const seedKeys=[];
  for(const ctrl of source.controls??[])if(controlIds.has(ctrl.controlId)){
    for(const ins of ctrl.program?.instructions??[]){
      for(const list of [ins.ownElements??[],ins.targetElements??[]]){
        for(const ref of list)if(ref?.sourceKey)seedKeys.push(ref.sourceKey);
      }
    }
  }
  const objByKey=new Map((source.objects??[]).map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
  const keys=collectReachableKeys(seedKeys,objByKey);
  const objects=[...keys].map(k=>objByKey.get(k)).filter(Boolean);
  return {
    keys,
    objects,
    assets:new Set(objects.map(o=>o.source.assetPath)),
    elementIds:new Set(objects.map(o=>o.data?.fields?.elementConfigId).filter(id=>Number.isSafeInteger(id))),
    names:new Set(objects.map(o=>o.data?.fields?.elementNameVS?.value).filter(Boolean)),
    rootObjects:seedKeys.map(k=>objByKey.get(k)).filter(Boolean),
  };
}

export function computeActiveComparison(before,after,source,{allowTimedFormSlots=false}={}){
  const expectedPrimary=[1,205,206];
  const expectedSlots=[...expectedPrimary,...(source?.slots?.['2']?[2]:[])];
  if(!before?.ok||!after?.ok){
    return {
      baselineLoadFailed:!before?.ok,
      candidateLoadFailed:!after?.ok,
      activeRegression:true,
      expectedPrimary,
      expectedSlots,
      verifiedPrimarySlots:[],
      unverifiedPrimarySlots:expectedPrimary,
      verifiedSlot2:false,
      reasons:[!before?.ok?`baseline-load-failed:${before?.error??'unknown'}`:`candidate-load-failed:${after?.error??'unknown'}`],
    };
  }
  const beforeSig=before.activeStartSkills.map(s=>`${s.slot}:${s.skillId}`).join('|');
  const afterSig=after.activeStartSkills.map(s=>`${s.slot}:${s.skillId}`).join('|');
  const beforeStarted=new Set(before.activeStartSkills.map(s=>s.slot));
  const afterStarted=new Set(after.activeStartSkills.map(s=>s.slot));
  const beforeHitsBySkill=new Map();
  for(const h of before.hits??[])beforeHitsBySkill.set(h.skillId,(beforeHitsBySkill.get(h.skillId)??0)+1);
  const afterHitsBySkill=new Map();
  for(const h of after.hits??[])afterHitsBySkill.set(h.skillId,(afterHitsBySkill.get(h.skillId)??0)+1);

  const reasons=[];
  if(before.activeStartSkills.length===0)reasons.push('baseline-no-active-starts');
  const missingFromAfter=[...beforeStarted].filter(slot=>!afterStarted.has(slot));
  if(missingFromAfter.length)reasons.push(`after-missing-active-slots:${missingFromAfter.join(',')}`);
  if(allowTimedFormSlots){
    const allowed206Ids=new Set([...before.activeStartSkills.filter(s=>s.slot===206).map(s=>s.skillId),
      ...(source.alternateForms??[]).map(af=>af.skillId)]);
    const bNo206=before.activeStartSkills.filter(s=>s.slot!==206).map(s=>`${s.slot}:${s.skillId}`).join('|');
    const aNo206=after.activeStartSkills.filter(s=>s.slot!==206).map(s=>`${s.slot}:${s.skillId}`).join('|');
    if(bNo206!==aNo206)reasons.push('non-206-active-sequence-mismatch');
    const bad206=after.activeStartSkills.filter(s=>s.slot===206&&!allowed206Ids.has(s.skillId));
    if(bad206.length)reasons.push('unexpected-206-form-skill');
    for(const [skillId,count]of beforeHitsBySkill.entries()){
      if(allowed206Ids.has(skillId))continue;
      const afterCount=afterHitsBySkill.get(skillId)??0;
      if(afterCount<count)reasons.push(`skill-${skillId}-hits-dropped:${count}->${afterCount}`);
    }
    const beforeNon206Hits=(before.hits??[]).filter(h=>!allowed206Ids.has(h.skillId)).length;
    const afterNon206Hits=(after.hits??[]).filter(h=>!allowed206Ids.has(h.skillId)).length;
    if(afterNon206Hits<beforeNon206Hits)reasons.push(`non-206-hit-count-dropped:${beforeNon206Hits}->${afterNon206Hits}`);
    const before206Hits=(before.hits??[]).filter(h=>allowed206Ids.has(h.skillId)).length;
    const after206Hits=(after.hits??[]).filter(h=>allowed206Ids.has(h.skillId)).length;
    if(before206Hits>0&&after206Hits===0)reasons.push(`slot-206-hits-missing:${before206Hits}->0`);
  }else{
    if(beforeSig!==afterSig)reasons.push(`active-start-sequence-changed:${beforeSig}=>${afterSig}`);
    if((after.hitCount??0)<(before.hitCount??0))reasons.push(`active-hit-count-dropped:${before.hitCount}->${after.hitCount}`);
    for(const [skillId,count]of beforeHitsBySkill.entries()){
      const afterCount=afterHitsBySkill.get(skillId)??0;
      if(afterCount<count)reasons.push(`skill-${skillId}-hits-dropped:${count}->${afterCount}`);
    }
  }
  const verifiedPrimarySlots=expectedPrimary.filter(slot=>beforeStarted.has(slot)&&afterStarted.has(slot));
  const unverifiedPrimarySlots=expectedPrimary.filter(slot=>!verifiedPrimarySlots.includes(slot));
  const verifiedSlot2=Boolean(source?.slots?.['2']&&beforeStarted.has(2)&&afterStarted.has(2));
  return {
    baselineLoadFailed:false,
    candidateLoadFailed:false,
    activeRegression:reasons.length>0,
    expectedPrimary,
    expectedSlots,
    verifiedPrimarySlots,
    unverifiedPrimarySlots,
    verifiedSlot2,
    reasons,
  };
}

export function evaluateAfterCritControl({afterSummary,critWithResult,critWithoutResult,reachable,slot}){
  const slotPrefix=`:pet-initial-passive:${slot.skillId}:${slot.slot}:`;
  const nonCritFired=(afterSummary?.layers??[]).some(l=>l.kind==='native-owner-event-trigger'&&l.eventType===25&&reachable.elementIds.has(l.elementId))||
    (afterSummary?.petMods??[]).some(m=>String(m.nativePetCastId??'').endsWith(`:pet-initial-passive:${slot.skillId}:${slot.slot}`)||
      [...reachable.assets].some(a=>String(m.eventId??'').includes(a)));
  if(nonCritFired||!critWithResult?.ok||!critWithoutResult?.ok)return {passed:false,reason:nonCritFired?'non-crit-fired':'crit-run-failed'};
  const slotPendingCrit=(critWithResult.report.unhandled?.actionEffects??[]).some(row=>
    (row.receiptId??'').includes(slotPrefix)||reachable.keys.has(row.sourceKey??'')||reachable.elementIds.has(row.elementId));
  if(slotPendingCrit)return {passed:false,reason:'crit-unhandled-effect'};
  const petDeltas=(report,trackKey)=>report.deltas.filter(d=>d.trackKey===trackKey&&d.sourceIdentity?.nativePetInstanceId);
  const withHp=petDeltas(critWithResult.report,'enemyHpDamage');
  const withoutHp=petDeltas(critWithoutResult.report,'enemyHpDamage');
  const withBreak=petDeltas(critWithResult.report,'enemyToughnessDamage');
  const withoutBreak=petDeltas(critWithoutResult.report,'enemyToughnessDamage');
  const sameHpHitKeys=withHp.length>0&&withHp.length===withoutHp.length&&withHp.every((d,i)=>d.hitKey===withoutHp[i].hitKey);
  const sameBreakHitKeys=withBreak.length===withoutBreak.length&&withBreak.every((d,i)=>d.hitKey===withoutBreak[i].hitKey);
  if(!sameHpHitKeys||!sameBreakHitKeys)return {passed:false,reason:'crit-control-hit-keys-mismatch'};
  const propAttrIds=new Set(reachable.objects
    .filter(o=>o.source?.type==='ConfigTChangePropertyElementParams')
    .map(o=>o.data?.fields?.attributeID?.rawValue)
    .filter(Number.isSafeInteger));
  const targetsBreak=propAttrIds.has(222)||propAttrIds.has(230);
  const breakIncreased=withBreak.length>0&&withBreak.every((d,i)=>d.delta>=withoutBreak[i].delta)&&withBreak.some((d,i)=>d.delta>withoutBreak[i].delta);
  const hpIncreased=withHp.every((d,i)=>d.delta>=withoutHp[i].delta)&&withHp.some((d,i)=>d.delta>withoutHp[i].delta);
  const critTrig=(critWithResult.report.effects?.layers??[]).filter(l=>l.kind==='native-owner-event-trigger'&&l.eventType===25&&l.passed&&reachable.elementIds.has(l.elementId)).length;
  const critProps=(critWithResult.report.effects?.layers??[]).filter(l=>l.kind==='native-property-layer-injection'&&l.applied&&reachable.elementIds.has(l.elementId)).length;
  const critMods=(critWithResult.report.effects?.petModifiers??[]).filter(m=>
    String(m.nativePetCastId??'').endsWith(`:pet-initial-passive:${slot.skillId}:${slot.slot}`)||
    [...reachable.assets].some(a=>String(m.eventId??'').includes(a))).length;
  const outcomeProven=targetsBreak?breakIncreased:(hpIncreased||breakIncreased);
  if(!outcomeProven||critTrig===0||critProps===0||critMods===0){
    return {
      passed:false,
      reason:!outcomeProven?(targetsBreak?'no-toughness-break-gain-under-crit-control':'no-damage-gain-under-crit-control'):'missing-crit-injection-receipts',
      critTrig,critProps,critMods,sameHpHitKeys,sameBreakHitKeys,breakIncreased,hpIncreased,
    };
  }
  return {
    passed:true,
    probe:{
      kind:'after-crit-25',critTrig,critProps,critMods,
      sameHitKeys:true,
      withoutHpTotal:withoutHp.reduce((s,d)=>s+d.delta,0),
      withHpTotal:withHp.reduce((s,d)=>s+d.delta,0),
      withoutBreakTotal:withoutBreak.reduce((s,d)=>s+d.delta,0),
      withBreakTotal:withBreak.reduce((s,d)=>s+d.delta,0),
    },
  };
}

export function evaluatePassiveSlot({slot,started,pending,petMods,layers,spDeltas,healEffects,targetElements=[],reachable,probeEffects=[],allowedPartialSkills}){
  const slotPrefix=`:pet-initial-passive:${slot.skillId}:${slot.slot}:`;
  const slotPending=pending.filter(p=>(p.receiptId??'').includes(slotPrefix)||
    reachable.keys.has(p.sourceKey??'')||
    (p.elementId!=null&&reachable.elementIds.has(p.elementId)));
  const matchedModsRaw=petMods.filter(m=>
    String(m.nativePetCastId??'').endsWith(`:pet-initial-passive:${slot.skillId}:${slot.slot}`)||
    [...reachable.assets].some(asset=>String(m.eventId??'').includes(asset)));
  const matchedSp=spDeltas.filter(d=>d.delta>0&&(
    String(d.id??'').includes(slotPrefix)||
    [...reachable.elementIds].some(id=>String(d.id??'').includes(`:${id}`))));
  const matchedHeals=healEffects.filter(h=>
    String(h.id??'').includes(slotPrefix)||
    reachable.elementIds.has(h.sourceIdentity?.elementConfigId)||
    [...reachable.assets].some(asset=>String(h.sourceIdentity?.asset??'').includes(asset)));
  const leechOnlyMods=matchedModsRaw.filter(m=>
    (m.modifiers?.length??0)>0&&m.modifiers.every(mod=>mod.attributeId===31));
  const matchedMods=matchedModsRaw.filter(m=>
    matchedHeals.length>0||!(m.modifiers?.length>0&&m.modifiers.every(mod=>mod.attributeId===31)));
  const matchedTargets=targetElements.filter(t=>
    t.kind==='target-property-apply'&&String(t.id??'').includes(slotPrefix)&&reachable.elementIds.has(t.elementId));
  const matchedLayers=layers.filter(l=>
    [...reachable.assets].some(asset=>String(l.effectId??'').includes(asset))||
    (l.effectName&&reachable.names.has(l.effectName)&&l.timeMs===20000));
  const effectCount=matchedMods.length+matchedSp.length+matchedHeals.length+matchedTargets.length+matchedLayers.length+probeEffects.length;
  if(!started){
    return {...slot,started,clean:false,allowedPartial:false,status:'not-started',pending:slotPending,
      effectCount,evidence:{mods:matchedMods.length,sp:matchedSp.length,heals:matchedHeals.length,targets:matchedTargets.length,layers:matchedLayers.length,probes:probeEffects}};
  }
  if(slotPending.length>0){
    const allowedPartial=Boolean(allowedPartialSkills?.has(slot.skillId))&&effectCount>0;
    return {...slot,started,clean:false,allowedPartial,status:allowedPartial?'partial-verified':'pending',pending:slotPending,
      effectCount,evidence:{mods:matchedMods.length,sp:matchedSp.length,heals:matchedHeals.length,targets:matchedTargets.length,layers:matchedLayers.length,probes:probeEffects}};
  }
  if(effectCount===0){
    const root=reachable.rootObjects[0],f=root?.data?.fields;
    const p1=f?.triggerType?.rawValue===1?f.triggerParam1:null;
    const reason=leechOnlyMods.length>0&&matchedHeals.length===0?'cross-boundary-leech-31-no-healing-settlement':
      p1===25?'cross-boundary-pet-after-crit-not-dispatched':
      p1===1?'cross-boundary-pet-before-damage-not-dispatched':
      p1===10&&f?.triggerTargetType?.rawValue===0?'out-of-scope-pet-after-element-get-no-trigger':
      root?.source?.type==='ConfigTImmuneElementParams'?'out-of-scenario-immunity-no-incoming-trigger':
      'no-positive-end-to-end-evidence';
    return {
      ...slot,started,clean:false,allowedPartial:false,status:'pending',
      pending:[{
        elementId:f?.elementConfigId??slot.skillId,
        reason,
        type:root?.source?.type??'unknown',
        receiptId:slotPrefix,
        sourceKey:root?`${root.source.assetPath}|${root.source.localId}`:null,
      }],
      effectCount:0,
      evidence:{mods:0,sp:0,heals:0,targets:0,layers:0,probes:[],...(leechOnlyMods.length?{leechUnsettledMods:leechOnlyMods.length}:{})},
    };
  }
  return {
    ...slot,started,clean:true,allowedPartial:false,status:'clean',pending:[],effectCount,
    evidence:{mods:matchedMods.length,sp:matchedSp.length,heals:matchedHeals.length,targets:matchedTargets.length,layers:matchedLayers.length,probes:probeEffects},
  };
}

export async function main(){
const PRE_STAGE1B_PROTECTED_PETS=new Set([500293,500294,500295,500755,500933,500399,500370,500537,500185]);
const catalogPetFiles=readdirSync(sourceRoot).filter(f=>f.startsWith('pet-source-')&&f.endsWith('.json')).sort();
const petIds=scanAll
  ?catalogPetFiles.map(f=>Number(f.slice('pet-source-'.length,-'.json'.length)))
  :args.filter(arg=>!arg.startsWith('--')).slice(2).map(Number);
if(!scanAll&&(petIds.length===0||petIds.some(id=>!Number.isSafeInteger(id)||id<=0))){
  throw new Error('请指定 --all 或有效奇波 ID，禁止空跑退出 0');
}

const vite=await createServer({
  mode:'cn-boss-public-beta',appType:'custom',server:{middlewareMode:true,hmr:false,watch:null,ws:false},
});
try{
  const load=file=>vite.ssrLoadModule(`/src/${file}`);
  const [
    {createCurrentCnPlanning,createCnPlanningActionDraft,createCnPlanningSwitchDraft,resolveCnPlanningSource},
    {CN_PLANNING_REFERENCE_BASELINE:defaults},{createCnPlanningWorkerRuntime},{getCnPetCommandAction},
    {default:roster},
  ]=await Promise.all([
    load('domain/cnPlanningDraft.js'),load('domain/cnPlanningCalculation.js'),
    load('features/workbench/cnPlanningWorkerRuntime.js'),load('domain/cnPetPlanning.js'),
    load('data/cnPlayablePlanningRoster.json'),
  ]);
  const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
  const characterId=199008,teamSlots=[{characterId}],baseline={...defaults,initialEnergy:50,maxHp:10000000};
  const normSkill=roster.characters.find(c=>c.characterId===characterId).actions.find(a=>a.actionKind==='normal-attack').skillId;
  const cmdSkill=getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId;
  const actions=[
    createCnPlanningActionDraft({id:'N',catalog,characterId,skillId:normSkill,startMs:0}),
    createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
    createCnPlanningActionDraft({id:'command',catalog,characterId,skillId:cmdSkill,startMs:7900}),
  ];
  const petResults=[];
  for(const petId of petIds){
    const file=`pet-source-${petId}.json`;
    const original=read(sourceRoot,file),candidateFile=read(candidateRoot,file);
    const activeBaseline=stripPassivesFromSource(original);
    const candidate=mergePassivesBySlot(activeBaseline,candidateFile);
    const passiveSlots=(candidate.linkedSkills??[]).filter(row=>row.initialPassive).map(row=>({
      slot:row.slot,skillId:row.skillId,name:row.levels?.[0]?.sourceRow?.skillName??String(row.skillId),
      controlId:row.levels?.[0]?.controlId??row.skillId,
    }));
    const petDeployments=[{ownerActorId:`actor-${characterId}`,petId,petLevel:34,initialSp:100,
      signatureLevel:1,combatAttributes:{1:340,3:75,5:6000,229:260,230:120}}];
    const runWith=(source,{customActions=actions,customCharId=characterId,customTeam=teamSlots,initialActorId=undefined,obsMs=22000,customBaseline=baseline,combatAttrs=petDeployments[0].combatAttributes}={})=>
      createCnPlanningWorkerRuntime({loadPetSource:async id=>{
        assert.equal(id,petId);
        return source;
      }})({kind:'cn-planning',bossScope:true,resultMode:'full',options:{
        actions:customActions,planning,teamSlots:customTeam,
        ...(initialActorId?{initialActorId}:{}),
        baseline:customBaseline,observationMs:obsMs,
        petDeployments:[{...petDeployments[0],ownerActorId:`actor-${customCharId}`,combatAttributes:combatAttrs}],
      }});
    const summarize=(result,sourceObj,expectedSlots)=>{
      if(!result.ok)return {ok:false,error:result.error};
      const report=result.report;
      const receipts=report.nativePets?.receipts??[];
      const passiveStarts=receipts.filter(r=>r.kind==='native-pet-passive-start');
      const activeStarts=receipts.filter(r=>r.kind==='native-pet-skill-start');
      const hits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId)
        .map(row=>({timeMs:row.timeMs,hitKey:row.hitKey,damage:row.delta,skillId:row.sourceIdentity.skillId,elementId:row.sourceIdentity.elementConfigId}));
      const pending=(report.unhandled?.actionEffects??[]).map(row=>({
        elementId:row.elementId??null,reason:row.reason,type:row.type,receiptId:row.receiptId,sourceKey:row.sourceKey,
      }));
      const petMods=report.effects?.petModifiers??[];
      const layers=report.effects?.layers??[];
      const spDeltas=report.deltas.filter(d=>d.trackKey==='selfEnergyChange');
      const healEffects=report.effects?.actorHealing??[];
      const targetElements=report.effects?.targetElements??[];
      return {
        ok:true,
        instance:report.nativePets?.instances?.[0],
        passiveStarts,
        passiveStartCount:passiveStarts.length,
        activeStartSkills:activeStarts.map(r=>({slot:r.slot,skillId:r.skillId,timeMs:r.timeMs,formIndex:r.formIndex})),
        activeSlotCount:Object.keys(report.nativePets?.instances?.[0]?.slots??{}).filter(s=>['1','2','205','206','601'].includes(s)).length,
        hits,
        hitCount:hits.length,
        totalDamage:hits.reduce((sum,row)=>sum+row.damage,0),
        petMods,
        layers,
        spDeltas,
        healEffects,
        targetElements,
        pending,
        expectedSlots,
        sourceObj,
      };
    };
    const before=summarize(await runWith(activeBaseline),activeBaseline,[]);
    const after=summarize(await runWith(candidate),candidate,passiveSlots);
    let activeCheck=computeActiveComparison(before,after,candidate);
    if(before.ok&&after.ok&&activeCheck.unverifiedPrimarySlots.length>0){
      const beforeLong=summarize(await runWith(activeBaseline,{obsMs:60000}),activeBaseline,[]);
      const afterLong=summarize(await runWith(candidate,{obsMs:60000}),candidate,passiveSlots);
      const longCheck=computeActiveComparison(beforeLong,afterLong,candidate);
      activeCheck={
        ...activeCheck,
        activeRegression:activeCheck.activeRegression||longCheck.activeRegression,
        verifiedPrimarySlots:activeCheck.expectedPrimary.filter(slot=>
          activeCheck.verifiedPrimarySlots.includes(slot)||longCheck.verifiedPrimarySlots.includes(slot)),
        unverifiedPrimarySlots:longCheck.unverifiedPrimarySlots,
        verifiedSlot2:activeCheck.verifiedSlot2||longCheck.verifiedSlot2,
        reasons:[...new Set([...activeCheck.reasons,...longCheck.reasons])],
      };
    }

    // Run targeted normal-entry probes only for slots with special trigger conditions
    const probeMap=new Map();
    if(after.ok){
      for(const slot of passiveSlots){
        const reach=collectSlotReachableElements(candidate,slot);
        const probes=[];
        const isTimedFormSlot=(candidate.alternateForms??[]).some(af=>af.controlId===candidate.slots?.['206']?.skillId)&&
          reach.objects.some(o=>o.source?.type==='ConfigTSwitchSkillIndexElementParams');
        if(isTimedFormSlot){
          const r21=await runWith(candidate,{obsMs:25000,customActions:[
            createCnPlanningActionDraft({id:'cmd21',catalog,characterId,skillId:cmdSkill,startMs:21000}),
          ]});
          const r41=await runWith(candidate,{obsMs:45000,customActions:[
            createCnPlanningActionDraft({id:'cmd41',catalog,characterId,skillId:cmdSkill,startMs:41000}),
          ]});
          const s21=r21.ok&&r21.report.nativePets.receipts.find(x=>x.kind==='native-pet-skill-start'&&x.slot===206);
          const s41=r41.ok&&r41.report.nativePets.receipts.find(x=>x.kind==='native-pet-skill-start'&&x.slot===206);
          const af1=(candidate.alternateForms??[]).find(af=>af.program?.formIndex===1);
          const af2=(candidate.alternateForms??[]).find(af=>af.program?.formIndex===2);
          if(s21?.formIndex===1&&s41?.formIndex===2&&s21.skillId===af1?.skillId&&s41.skillId===af2?.skillId){
            probes.push({kind:'timed-alternate-form-20s-40s',form1SkillId:s21.skillId,form2SkillId:s41.skillId});
          }
        }
        const hasSwitchEnter=reach.rootObjects.some(o=>o.data?.fields?.triggerType?.rawValue===1&&o.data?.fields?.triggerParam1===34);
        if(hasSwitchEnter){
          const rSw=await runWith(candidate,{
            customTeam:[{characterId:108005},{characterId:199008}],initialActorId:'actor-108005',
            customActions:[
              createCnPlanningActionDraft({id:'k-E',catalog,characterId:108005,skillId:10800512,startMs:0}),
              createCnPlanningSwitchDraft({catalog,id:'enter-199008',actorCharacterId:108005,targetCharacterId:199008,startMs:3000}),
              createCnPlanningActionDraft({id:'m-E',catalog,characterId:199008,skillId:19900812,startMs:5000}),
            ],
          });
          if(rSw.ok){
            const swMods=(rSw.report.effects?.petModifiers??[]).filter(m=>[...reach.assets].some(a=>String(m.eventId??'').includes(a)));
            if(swMods.length>0)probes.push({kind:'switch-enter-34',modCount:swMods.length});
          }
        }
        const needsWater850=reach.rootObjects.some(o=>o.data?.fields?.triggerType?.rawValue===1&&o.data?.fields?.triggerParam1===10&&
          o.data?.fields?.triggerTargetType?.rawValue===8&&o.data?.fields?.triggerConditionList?.some(c=>c.fields.conditionParam1===13&&c.fields.conditionParam2===850));
        if(needsWater850){
          const cW=107003;
          const eW=roster.characters.find(x=>x.characterId===cW).actions.find(a=>!['normal-attack','charged-attack'].includes(a.actionKind));
          const rW=await runWith(candidate,{
            customCharId:cW,customTeam:[{characterId:cW}],
            customActions:[createCnPlanningActionDraft({id:'w-E',catalog,characterId:cW,skillId:eW.skillId,startMs:0})],
          });
          if(rW.ok){
            const wMods=(rW.report.effects?.petModifiers??[]).filter(m=>[...reach.assets].some(a=>String(m.eventId??'').includes(a)));
            if(wMods.length>0)probes.push({kind:'water-mark-850-get',hero:cW,modCount:wMods.length});
          }
        }
        const hasAfterCrit25=reach.rootObjects.some(o=>o.data?.fields?.triggerType?.rawValue===1&&o.data?.fields?.triggerParam1===25);
        if(hasAfterCrit25){
          const otherSlots=new Set(passiveSlots.filter(s=>!(s.slot===slot.slot&&s.skillId===slot.skillId)).map(s=>s.slot));
          const withoutSlot=mergePassivesBySlot(activeBaseline,candidateFile,otherSlots);
          const critBaseline={...baseline,nativePanel:true,ordinaryCritical:1};
          const critAttrs={...petDeployments[0].combatAttributes,7:10000};
          const [rCritWith,rCritWithout]=await Promise.all([
            runWith(candidate,{customBaseline:critBaseline,combatAttrs:critAttrs}),
            runWith(withoutSlot,{customBaseline:critBaseline,combatAttrs:critAttrs}),
          ]);
          const evalCrit=evaluateAfterCritControl({
            afterSummary:after,
            critWithResult:rCritWith,
            critWithoutResult:rCritWithout,
            reachable:reach,
            slot,
          });
          if(evalCrit.passed)probes.push(evalCrit.probe);
        }
        probeMap.set(`${slot.slot}|${slot.skillId}`,probes);
      }
    }

    const slotAudits=after.ok?passiveSlots.map(slot=>{
      const reachable=collectSlotReachableElements(candidate,slot);
      const started=after.passiveStarts.some(r=>r.skillId===slot.skillId&&r.slot===slot.slot);
      return evaluatePassiveSlot({
        slot,started,pending:after.pending,petMods:after.petMods,layers:after.layers,
        spDeltas:after.spDeltas,healEffects:after.healEffects,targetElements:after.targetElements,reachable,
        probeEffects:probeMap.get(`${slot.slot}|${slot.skillId}`)??[],
        allowedPartialSkills,
      });
    }):[];

    const activeRegression=activeCheck.activeRegression;
    const allPrimaryVerified=activeCheck.unverifiedPrimarySlots.length===0;
    const allSlotsStarted=after.ok&&slotAudits.length===passiveSlots.length&&slotAudits.every(s=>s.started);
    const allSlotsClean=after.ok&&passiveSlots.length>0&&slotAudits.length===passiveSlots.length&&
      slotAudits.every(s=>s.clean)&&!activeRegression&&allPrimaryVerified;
    const allSlotsCertified=after.ok&&passiveSlots.length>0&&slotAudits.length===passiveSlots.length&&
      slotAudits.every(s=>s.clean||(!writeCleanOnly&&s.allowedPartial))&&!activeRegression&&allPrimaryVerified;
    const slotPendingList=slotAudits.flatMap(s=>s.pending);
    const result={
      petId,
      name:candidate.pet.name,
      slotCount:passiveSlots.length,
      beforeOk:before.ok,
      beforeError:before.error??null,
      afterOk:after.ok,
      afterError:after.error??null,
      allSlotsStarted,
      allSlotsClean,
      allSlotsCertified,
      activeRegression,
      activeCheck:{
        verifiedPrimarySlots:activeCheck.verifiedPrimarySlots,
        unverifiedPrimarySlots:activeCheck.unverifiedPrimarySlots,
        verifiedSlot2:activeCheck.verifiedSlot2,
        reasons:activeCheck.reasons,
      },
      slots:slotAudits,
      beforeHits:before.hitCount??0,
      afterHits:after.hitCount??0,
      beforePendingCount:before.pending?.length??0,
      afterPendingCount:after.pending?.length??0,
      pending:slotPendingList.length?slotPendingList:(after.pending??[]),
      mergedWritten:false,
      rolledBack:false,
    };
    if(forceProperty&&after.ok){
      const forced=structuredClone(candidate);
      const source=forced.objects.find(row=>row.data.fields.elementConfigId===forceProperty).data.fields;
      source.functionParams[6]=source.formulaParams.fields.formulaParamValues[6]=10000;
      const neutral=structuredClone(forced);
      const zero=neutral.objects.find(row=>row.data.fields.elementConfigId===forceProperty).data.fields;
      zero.functionParams[0]=zero.formulaParams.fields.formulaParamValues[0]=0;
      for(const row of neutral.sourceTables.skillsub_ele_value.filter(row=>row.elementId===forceProperty))
        row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
      const on=await runWith(forced),off=await runWith(neutral);
      assert.ok(on.ok&&off.ok);
      const onHits=summarize(on,forced,passiveSlots).hits,offHits=summarize(off,neutral,passiveSlots).hits;
      assert.deepEqual(onHits.map(row=>row.hitKey),offHits.map(row=>row.hitKey));
      assert.ok(onHits.some((row,index)=>row.damage>offHits[index].damage));
      result.propertyControl={elementId:forceProperty,normalChanceUnchanged:true};
    }
    if(writeVerified){
      if(allSlotsCertified&&passiveSlots.length>0){
        assert.ok(before.ok&&after.ok&&allSlotsStarted&&!activeRegression&&allPrimaryVerified);
        writeFileSync(new URL(file,sourceRoot),JSON.stringify(candidate)+'\n','utf8');
        result.mergedWritten=true;
      }else if(!PRE_STAGE1B_PROTECTED_PETS.has(petId)&&(original.linkedSkills?.some(l=>l.initialPassive)||Array.isArray(original.linkedSkills)&&original.linkedSkills.length===0)){
        writeFileSync(new URL(file,sourceRoot),JSON.stringify(activeBaseline)+'\n','utf8');
        result.rolledBack=true;
      }
    }
    petResults.push(result);
    if(!scanAll||!after.ok||!allSlotsClean||petIds.length<=20||activeRegression){
      console.log(JSON.stringify({
        petId,name:result.name,ok:after.ok,err:after.error??null,
        activeReg:activeRegression,unvActive:activeCheck.unverifiedPrimarySlots,
        slots:result.slots.map(s=>`${s.slot}:${s.skillId}:${s.status}(${s.effectCount})`),
        pending:result.pending.map(p=>[p.elementId,p.reason]),
        written:result.mergedWritten,rolledBack:result.rolledBack,
      }));
    }
  }
  const summary={
    sourceSnapshotId:'cn-pc-3217420-planning',
    totalPets:petResults.length,
    petsWithPassives:petResults.filter(r=>r.slotCount>0).length,
    petsWithoutPassives:petResults.filter(r=>r.slotCount===0).map(r=>r.petId),
    baselineLoadFailures:petResults.filter(r=>!r.beforeOk).length,
    loadRejections:petResults.filter(r=>!r.afterOk).length,
    allSlotsStartedPets:petResults.filter(r=>r.allSlotsStarted).length,
    cleanPets:petResults.filter(r=>r.allSlotsClean).length,
    certifiedPets:petResults.filter(r=>r.allSlotsCertified).length,
    mergedPetsWritten:petResults.filter(r=>r.mergedWritten).length,
    rolledBackPets:petResults.filter(r=>r.rolledBack).length,
    activeRegressions:petResults.filter(r=>r.activeRegression).length,
    expectedPrimaryActiveEntries:petResults.length*3,
    verifiedPrimaryActiveEntries:petResults.reduce((s,r)=>s+r.activeCheck.verifiedPrimarySlots.length,0),
    unverifiedPrimaryActiveSlots:petResults.flatMap(r=>r.activeCheck.unverifiedPrimarySlots.map(slot=>`${r.petId}:${slot}`)),
    expectedSlot2Entries:petResults.filter(r=>r.activeCheck.verifiedSlot2||read(sourceRoot,`pet-source-${r.petId}.json`).slots?.['2']).length,
    verifiedSlot2Entries:petResults.filter(r=>r.activeCheck.verifiedSlot2).length,
    totalSlots:petResults.reduce((sum,r)=>sum+r.slotCount,0),
    cleanSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.clean).length,0),
    partialVerifiedSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.status==='partial-verified').length,0),
    pendingSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.status==='pending').length,0),
    pets:petResults,
  };
  writeFileSync(new URL(output,import.meta.url),JSON.stringify(summary,null,2)+'\n','utf8');
  console.log('SUMMARY:',JSON.stringify({
    totalPets:summary.totalPets,
    petsWithPassives:summary.petsWithPassives,
    petsWithoutPassives:summary.petsWithoutPassives,
    baselineLoadFailures:summary.baselineLoadFailures,
    loadRejections:summary.loadRejections,
    allSlotsStartedPets:summary.allSlotsStartedPets,
    cleanPets:summary.cleanPets,
    certifiedPets:summary.certifiedPets,
    mergedPetsWritten:summary.mergedPetsWritten,
    rolledBackPets:summary.rolledBackPets,
    activeRegressions:summary.activeRegressions,
    expectedPrimaryActiveEntries:summary.expectedPrimaryActiveEntries,
    verifiedPrimaryActiveEntries:summary.verifiedPrimaryActiveEntries,
    unverifiedPrimaryActiveSlots:summary.unverifiedPrimaryActiveSlots,
    expectedSlot2Entries:summary.expectedSlot2Entries,
    verifiedSlot2Entries:summary.verifiedSlot2Entries,
    totalSlots:summary.totalSlots,
    cleanSlots:summary.cleanSlots,
    partialVerifiedSlots:summary.partialVerifiedSlots,
    pendingSlots:summary.pendingSlots,
  }));
}finally{await vite.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await main();
}
