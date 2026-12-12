import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';

const args=process.argv.slice(2);
const flags=new Set(args.filter(arg=>arg.startsWith('--')));
const positional=args.filter(arg=>!arg.startsWith('--'));
const stage=positional[0]??'../../../src/data/generated/cn-pet-sources/cn-pc-3217420-planning';
const output=args.find(arg=>arg.startsWith('--output='))?.slice(9)??positional[1]??
  pathToFileURL(`${tmpdir()}/azpr-3217420-pet-passives-${process.pid}.json`).href;
const scanAll=flags.has('--all');
const writeCleanOnly=flags.has('--write-clean');
const writeVerified=writeCleanOnly||flags.has('--write')||flags.has('--write-verified');
const forceProperty=Number(args.find(arg=>arg.startsWith('--force-property='))?.slice(17));
const root=new URL('../../../',import.meta.url);
const sourceRoot=new URL('src/data/generated/cn-pet-sources/cn-pc-3217420-planning/',root);
const candidateRoot=isAbsolute(stage)?pathToFileURL(stage+'/'):new URL(`${stage}/`,import.meta.url);
const read=(dir,file)=>JSON.parse(readFileSync(new URL(file,dir),'utf8'));
const pairs=(original,additions,key)=>{
  const result=new Map(original.map(row=>[key(row),row]));
  for(const row of additions)if(!result.has(key(row)))result.set(key(row),row);
  return [...result.values()];
};
const sourceKey=object=>`${object.source.assetPath}|${object.source.localId}`;
const formKey=form=>`${form.skillId}|${form.requestedSkillIndex}|${form.controlId}`;
const instructionsOf=controls=>controls.flatMap(ctrl=>ctrl.program?.instructions??[]);
const elementKeysOf=instructions=>instructions.flatMap(ins=>[...(ins.ownElements??[]),...(ins.targetElements??[])]
  .flatMap(ref=>ref.sourceKey?[ref.sourceKey]:[]));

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
  const candidateGraph=candidate.bulletGraph;
  const candObjByKey=new Map([...(candidateGraph?.elementSources??[]),...(candidate.objects??[])].map(o=>[sourceKey(o),o]));
  const seedKeys=elementKeysOf(instructionsOf(mergedControls));
  const passiveKeys=collectReachableKeys(seedKeys,candObjByKey);
  const ownedSkills=new Set(Object.values(source.slots??{}).map(row=>row.skillId));
  const switchForms=new Set([...passiveKeys].map(key=>candObjByKey.get(key))
    .filter(node=>node?.source.type==='ConfigTSwitchSkillIndexElementParams')
    .map(node=>node.data.fields).filter(row=>ownedSkills.has(row.skillID))
    .map(row=>`${row.skillID}|${row.subSkillIndex}`));
  const mergedForms=(candidate.alternateForms??[]).filter(row=>switchForms.has(`${row.skillId}|${row.requestedSkillIndex}`));
  const formInstructions=instructionsOf(mergedForms);
  seedKeys.push(...elementKeysOf(formInstructions));
  for(const form of mergedForms)for(const level of form.levels??[])
    seedKeys.push(...(level.bindings??[]).map(binding=>binding.sourceKey));
  const bulletIds=new Set(formInstructions.flatMap(ins=>(ins.projectileSources??[]).map(projectile=>projectile.bulletId)));
  const bulletById=new Map((candidateGraph?.bullets??[]).map(bullet=>[bullet.bulletId,bullet]));
  for(const id of bulletIds){
    const bullet=bulletById.get(id);
    assert.ok(bullet,`Pet ${source.pet.id} form projectile ${id} has no native graph`);
    for(const child of bullet.referencedBulletIds)bulletIds.add(child);
    for(const branch of bullet.branches)for(const action of branch.actions)for(const element of action.elements??[])
      for(const ref of element.sources??[])seedKeys.push(`${ref.assetPath}|${ref.localId}`);
  }
  const reachableKeys=collectReachableKeys(seedKeys,candObjByKey);
  const mergedObjects=(candidate.objects??[]).filter(o=>reachableKeys.has(sourceKey(o)));
  const mergedLogic=(candidate.sourceTables?.skillsub_logic??[]).filter(row=>skillIds.has(row.skillId)||controlIds.has(row.skillId));
  const mergedEleValues=(candidate.sourceTables?.skillsub_ele_value??[]).filter(row=>skillIds.has(row.skillId));
  return {
    ...source,
    linkedSkills:pairs(source.linkedSkills??[],candidatePassives,row=>`${row.slot}|${row.skillId}`),
    controls:pairs(source.controls??[],mergedControls,row=>row.controlId),
    objects:pairs(source.objects??[],mergedObjects,sourceKey),
    ...(mergedForms.length?{alternateForms:pairs(source.alternateForms??[],mergedForms,formKey)}:{}),
    ...(bulletIds.size?{bulletGraph:{
      ...candidateGraph,...source.bulletGraph,
      bullets:pairs(source.bulletGraph?.bullets??[],[...bulletIds].map(id=>bulletById.get(id)),row=>row.bulletId),
      seeds:{...source.bulletGraph?.seeds,...Object.fromEntries([...bulletIds].map(id=>[
        id,[...new Set([...(source.bulletGraph?.seeds?.[id]??[]),...(candidateGraph.seeds?.[id]??[])
          .filter(key=>formInstructions.some(ins=>ins.sourceKey===key))])],
      ]).filter(([,keys])=>keys.length))},
      elementSources:pairs(source.bulletGraph?.elementSources??[],
        (candidateGraph.elementSources??[]).filter(node=>reachableKeys.has(sourceKey(node))),sourceKey),
    }}:{}),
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

export function withSlot2InitiallyCooling(source){
  assert.equal(source.pet.id,500609);
  const controlled=structuredClone(source),skillId=controlled.slots[2].skillId;
  const [logic]=controlled.sourceTables.skillsub_logic.filter(row=>row.skillId===skillId);
  assert.ok(logic&&logic.coolDownDefault===0);
  logic.coolDownDefault=1000;
  return controlled;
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
  const committedHits=new Set((after.evidenceHits??[]).map(row=>row.hitKey));
  const coveredActiveDots=(before.hits??[]).flatMap(hit=>{
    const identity=hit.sourceIdentity;
    if(committedHits.has(hit.hitKey)||!identity?.nativePetCastId||!identity.nativePetInstanceId||
        identity.sourceTimeTrigger?.policy!=='source-target-dot-loop-reference')return [];
    const removal=after.targetElements?.find(row=>row.kind==='target-element-remove'&&
      row.reason==='cover-replaced'&&row.id===`${identity.sourceListenerId}:cover-replaced`&&
      row.elementId===identity.elementConfigId&&row.timeMs<hit.timeMs);
    if(!removal)return [];
    const application=after.targetElements.find(row=>row.kind==='target-dot-apply'&&row.effectId===removal.effectId&&
      row.timeMs===removal.timeMs&&row.elementId===removal.elementId&&row.nativePetCastId&&row.nativePetInstanceId&&
      JSON.stringify(row.sourceSequencePath)===JSON.stringify(removal.sourceSequencePath)&&committedHits.has(row.causedByHitKey));
    return application?[{hitKey:hit.hitKey,hitTimeMs:hit.timeMs,elementId:removal.elementId,
      coveredAtMs:removal.timeMs,removalId:removal.id,applicationId:application.id,
      nativePetCastId:identity.nativePetCastId,replacingPetCastId:application.nativePetCastId,causeHitKey:application.causedByHitKey}]:[];
  });
  const coveredHitKeys=new Set(coveredActiveDots.map(row=>row.hitKey));
  const beforeHitsBySkill=new Map();
  for(const h of before.hits??[])if(!coveredHitKeys.has(h.hitKey))beforeHitsBySkill.set(h.skillId,(beforeHitsBySkill.get(h.skillId)??0)+1);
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
    if((after.hitCount??0)<(before.hitCount??0)-coveredActiveDots.length)
      reasons.push(`active-hit-count-dropped:${before.hitCount}->${after.hitCount}`);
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
    coveredActiveDots,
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

const fixedSceneBoundaries=new Map([
  [5101210,{reason:'cross-boundary-leech-31-no-healing-settlement',elements:[]}],
  [5101109,{reason:'fixed-boss-no-pet-hp-threshold-crossing',elements:[510110902,510110903,510110905]}],
  [5101102,{reason:'fixed-boss-no-pet-incoming-attack',elements:[510110201]}],
  [5101602,{reason:'fixed-boss-no-incoming-matching-element',elements:[]}],
  [5101314,{reason:'fixed-boss-no-pet-received-element-tag-312',elements:[510131402]}],
  [520184,{reason:'fixed-boss-no-low-hp-lock-event',elements:[]}],
  [500111,{reason:'fixed-boss-no-pet-incoming-hp-change',elements:[400011159]}],
]);

export function evaluatePassiveSlot({slot,started,pending,petMods,layers,spDeltas,healEffects,targetElements=[],hits=[],reachable,probeEffects=[]}){
  const slotPrefix=`:pet-initial-passive:${slot.skillId}:${slot.slot}:`;
  const castIds=new Set(slot.nativePetCastIds??[]);
  const owned=row=>{
    const identity=row.sourceIdentity??row;
    const cast=identity.nativePetCastId??identity.nativePetHealingCastId;
    return castIds.has(cast)||String(cast??'').endsWith(slotPrefix.slice(0,-1))||
      [row.id,row.eventId,row.receiptId,row.hitKey].some(id=>typeof id==='string'&&
        (id.includes(slotPrefix)||[...castIds].some(castId=>id.startsWith(castId+':'))));
  };
  const slotPending=pending.filter(p=>owned(p)||!p.nativePetCastId&&!p.receiptId&&
    reachable.rootObjects.some(node=>sourceKey(node)===p.sourceKey));
  const matchedModsRaw=petMods.filter(owned);
  const matchedSp=spDeltas.filter(d=>d.delta>0&&owned(d));
  const matchedHeals=healEffects.filter(h=>owned(h)&&(h.generated>0||h.requestedHealing>0||h.overHeal>0));
  const leechOnlyMods=matchedModsRaw.filter(m=>
    (m.modifiers?.length??0)>0&&m.modifiers.every(mod=>mod.attributeId===31));
  const matchedMods=matchedModsRaw.filter(m=>
    matchedHeals.length>0||!(m.modifiers?.length>0&&m.modifiers.every(mod=>mod.attributeId===31)));
  const matchedTargets=targetElements.filter(t=>
    ['target-property-apply','target-dot-apply','target-control-reference','target-buff-apply','target-specific-immunity'].includes(t.kind)&&
    owned(t)&&reachable.elementIds.has(t.elementId));
  const matchedHits=hits.filter(h=>h.damage>0&&owned(h)&&reachable.elementIds.has(h.elementId));
  const matchedLayers=layers.filter(l=>owned(l)&&l.passed!==false&&l.applied!==false&&[
    'native-source-shield','native-source-player-shield','native-player-property-execution','native-property-layer-injection',
    'native-pet-hp-lock-fixed-scene','native-timed-tag-filter','native-timed-type-filter',
    'native-pet-switch-property','native-team-buff-application','native-pet-skill-form-request',
  ].includes(l.kind)&&(l.kind!=='native-pet-skill-form-request'||l.formAvailable===true));
  const effectCount=matchedMods.length+matchedSp.length+matchedHeals.length+matchedTargets.length+matchedHits.length+
    matchedLayers.filter(l=>l.kind!=='native-pet-hp-lock-fixed-scene').length+probeEffects.length;
  const evidence={mods:matchedMods.length,sp:matchedSp.length,heals:matchedHeals.length,targets:matchedTargets.length,
    hits:matchedHits.length,layers:matchedLayers.length,probes:probeEffects,
    healingOverflow:matchedHeals.reduce((sum,row)=>sum+(row.overHeal??0),0)};
  const boundary=fixedSceneBoundaries.get(slot.skillId);
  if(started&&boundary&&slotPending.every(row=>boundary.elements.includes(row.elementId))){
    const registration=layers.filter(row=>owned(row)&&reachable.elementIds.has(row.elementId)&&
      ['native-owner-listener','native-deferred-receive-listener','native-pet-hp-lock-fixed-scene'].includes(row.kind));
    if(effectCount||registration.length||leechOnlyMods.length)
      return {...slot,started,clean:false,allowedPartial:true,status:'inactive-with-evidence',pending:[],
        boundary:{reason:boundary.reason,registration:registration.map(row=>[row.kind,row.elementId]),
          deferred:slotPending,leechModifiers:leechOnlyMods.length},effectCount,evidence};
  }
  if(!started){
    return {...slot,started,clean:false,allowedPartial:false,status:'pending',pending:slotPending.length?slotPending:[{reason:'passive-not-started'}],
      effectCount,evidence};
  }
  if(slotPending.length>0){
    return {...slot,started,clean:false,allowedPartial:false,status:'pending',pending:slotPending,
      effectCount,evidence};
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
    ...slot,started,clean:true,allowedPartial:false,status:'applied',pending:[],effectCount,evidence,
  };
}

export async function main(){
const catalogPetFiles=readdirSync(sourceRoot).filter(f=>f.startsWith('pet-source-')&&f.endsWith('.json')).sort();
const nativePetTable=args.find(arg=>arg.startsWith('--native-pets='))?.slice(14)??
  'C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables/delivery/ResourcesAssets/Config/NewTable/pet.json';
const addedDeclarations=new Set(['500815:101','500816:101','500640:102']);
const declaredSlotsByPet=scanAll?new Map(JSON.parse(readFileSync(nativePetTable,'utf8')).rows.map(row=>[
  row.id,(row.fPropertyskillList??'').split('|').filter(Boolean).map(pair=>pair.split('#').slice(0,2).map(Number)),
])):null;
const petIds=scanAll
  ?catalogPetFiles.map(f=>Number(f.slice('pet-source-'.length,-'.json'.length)))
  :positional.slice(2).map(Number);
if(!scanAll&&(petIds.length===0||petIds.some(id=>!Number.isSafeInteger(id)||id<=0))){
  throw new Error('请指定 --all 或有效奇波 ID，禁止空跑退出 0');
}

const vite=await createServer({
  mode:'cn-boss-public-beta',configFile:false,appType:'custom',server:{middlewareMode:true,hmr:false,watch:null,ws:false},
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
  const runSeededNebula=async(source,petDeployments,seed)=>{
    const [{createCnCharacterPlanningInput},{loadCnCharacterRuntimeSource},{applyCnBossReleaseScope},
      {prepareCnRuntimeDefinitions}]=await Promise.all([
      load('domain/cnCharacterPlanning.js'),load('data/cnCharacterRuntimeSource.js'),
      load('domain/cnBossRelease.js'),load('domain/cnRuntimeDefinitions.js'),
    ]);
    const hero=await loadCnCharacterRuntimeSource(characterId,catalog.sourceSnapshotId);
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({
      actions:[actions[0]],planning,teamSlots,baseline,observationMs:18000,petDeployments,petCatalogue:[source.pet],
    },hero),{deployments:petDeployments,commands:[],sources:[source]});
    const binding=input.cnCombatContract.actionLayerBindings;
    return createCnPlanningWorkerRuntime()({kind:'cn-compiled-passive-audit',input:prepareCnRuntimeDefinitions({
      ...input,cnCombatContract:{...input.cnCombatContract,
        actionLayerBindings:{...binding,randomSource:{...binding.randomSource,seed}}},
    })});
  };
  const petResults=[];
  for(const petId of petIds){
    const file=`pet-source-${petId}.json`;
    const original=read(sourceRoot,file),candidateFile=read(candidateRoot,file);
    const activeBaseline=stripPassivesFromSource(original);
    const candidate=mergePassivesBySlot(original,candidateFile);
    const boundPassives=(candidate.linkedSkills??[]).filter(row=>row.initialPassive);
    const declared=declaredSlotsByPet?.get(petId)??boundPassives.map(row=>[row.slot,row.skillId]);
    const passiveSlots=declared.map(([slot,skillId])=>{
      const row=boundPassives.find(candidate=>candidate.slot===slot&&candidate.skillId===skillId);
      const controlId=row?.levels?.[0]?.controlId??skillId;
      return {slot,skillId,name:row?.levels?.[0]?.sourceRow?.skillName??String(skillId),controlId,bound:!!row,
        validity:candidate.sourceTables.skillsub_logic.find(row=>row.skillId===controlId)?.skillValidityCondition??null};
    });
    const petDeployments=[{ownerActorId:`actor-${characterId}`,petId,petLevel:34,initialSp:100,
      signatureLevel:1,combatAttributes:{1:340,3:75,5:6000,229:260,230:120}}];
    const defaultBaseline=passiveSlots.some(slot=>slot.skillId===5101206)?
      {...baseline,nativePanel:1,ordinaryCritical:1,ordinaryCriticalSeed:12345}:baseline;
    const runWith=(source,{customActions=actions,customCharId=characterId,customTeam=teamSlots,initialActorId=undefined,obsMs=22000,customBaseline=defaultBaseline,combatAttrs=petDeployments[0].combatAttributes}={})=>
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
      const activeCasts=new Set(activeStarts.map(row=>row.nativePetCastId));
      const evidenceHits=report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId)
        .map(row=>({timeMs:row.timeMs,hitKey:row.hitKey,damage:row.delta,skillId:row.sourceIdentity.skillId,
          elementId:row.sourceIdentity.elementConfigId,sourceIdentity:row.sourceIdentity}));
      const hits=evidenceHits.filter(row=>activeCasts.has(row.sourceIdentity.nativePetCastId));
      const tagPending=[...(report.unhandled?.actionEffects??[]),...(report.unhandled?.targetEffects??[])];
      const pending=tagPending.map(row=>({
        elementId:row.elementId??null,reason:row.reason,type:row.type,receiptId:row.receiptId,sourceKey:row.sourceKey,
        id:row.id,eventId:row.eventId,nativePetCastId:row.nativePetCastId,
      }));
      const petMods=report.effects?.petModifiers??[];
      const layers=[...(report.effects?.layers??[]),...receipts.filter(row=>row.kind==='native-pet-hp-lock-fixed-scene')];
      const spDeltas=report.deltas.filter(d=>d.trackKey==='selfEnergyChange');
      const healEffects=report.effects?.actorHealing??[];
      const targetElements=report.effects?.targetElements??[];
      return {
        ok:true,
        instance:report.nativePets?.instances?.[0],
        passiveStarts,
        passiveStartCount:passiveStarts.length,
        activeStartSkills:activeStarts.map(r=>({slot:r.slot,skillId:r.skillId,timeMs:r.timeMs,formIndex:r.formIndex,
          nativePetCastId:r.nativePetCastId})),
        formEvents:report.nativePets?.formEvents??[],
        activeSlotCount:Object.keys(report.nativePets?.instances?.[0]?.slots??{}).filter(s=>['1','2','205','206','601'].includes(s)).length,
        hits,
        evidenceHits,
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
    if(petId===500609&&before.ok&&after.ok&&activeCheck.unverifiedPrimarySlots.includes(1)){
      const trace=async source=>{
        const run=summarize(await runWith(withSlot2InitiallyCooling(source),{obsMs:4000,customActions:[actions[0]]}),source,[]);
        const start=run.activeStartSkills?.find(row=>row.slot===1&&row.timeMs===0);
        const hits=run.hits?.filter(row=>row.sourceIdentity.nativePetCastId===start?.nativePetCastId&&
          row.sourceIdentity.nativePetBulletInstanceId)??[];
        return {ok:run.ok,error:run.error,start,hits:hits.map(({timeMs,elementId,damage})=>({timeMs,elementId,damage})),passed:!!start&&hits.some(row=>row.damage>0)};
      };
      const beforeProbe=await trace(activeBaseline),afterProbe=await trace(candidate);
      activeCheck.controlledPrimaryWitness={slot:1,slot2InitialCooldownMs:1000,naturalFirstSlot:after.activeStartSkills[0]?.slot,
        before:beforeProbe,after:afterProbe};
      if(beforeProbe.passed&&afterProbe.passed){
        activeCheck.verifiedPrimarySlots=activeCheck.expectedPrimary.filter(slot=>slot===1||activeCheck.verifiedPrimarySlots.includes(slot));
        activeCheck.unverifiedPrimarySlots=activeCheck.unverifiedPrimarySlots.filter(slot=>slot!==1);
      }
    }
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

    const auditSlot=(view,slot)=>{
      if(!view.ok||!slot.bound)return {...slot,started:false,clean:false,allowedPartial:false,status:'rejected',
        pending:[{reason:slot.bound?view.error:'declared-passive-missing-from-source'}],effectCount:0};
      const reachable=collectSlotReachableElements(candidate,slot);
      const starts=view.passiveStarts.filter(r=>r.skillId===slot.skillId&&r.slot===slot.slot);
      return evaluatePassiveSlot({
        slot:{...slot,nativePetCastIds:starts.map(r=>r.nativePetCastId)},
        started:starts.length>0,pending:view.pending,petMods:view.petMods,layers:view.layers,
        spDeltas:view.spDeltas,healEffects:view.healEffects,targetElements:view.targetElements,hits:view.evidenceHits,reachable,
        probeEffects:probeMap.get(`${slot.slot}|${slot.skillId}`)??[],
      });
    };
    let slotAudits=passiveSlots.map(slot=>auditSlot(after,slot));
    if(petId===500220&&slotAudits.some(slot=>slot.skillId===5101604&&slot.status==='pending')){
      for(const seed of [12804,12800,12805,12801]){
        const probe=summarize(await runSeededNebula(candidate,petDeployments,seed),candidate,passiveSlots);
        assert.ok(probe.ok,probe.error);
        const witness=auditSlot(probe,passiveSlots.find(slot=>slot.skillId===5101604));
        if(witness.status==='applied'){
          const selection=probe.layers.find(row=>row.kind==='native-pet-fixed-target-selection'&&row.slot===witness.slot&&
            witness.nativePetCastIds.some(castId=>row.id.startsWith(castId+':')));
          assert.ok(selection,'Chaos Nebula requires a native weighted-selection receipt');
          const {timeMs,sourceKey,randomSample,elementIds}=selection;
          const nativePetCastId=witness.nativePetCastIds.find(id=>selection.id.startsWith(id+':'));
          slotAudits=slotAudits.map(slot=>slot.skillId!==5101604?slot:{...witness,witness:{
            kind:'ordinary-stop-and-native-random',seed,timeMs,sourceKey,randomSample,elementIds,
            nativePetInstanceId:probe.passiveStarts.find(row=>row.nativePetCastId===nativePetCastId).nativePetInstanceId,nativePetCastId,
          }});
          break;
        }
      }
    }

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
        coveredActiveDots:activeCheck.coveredActiveDots??[],
        ...(activeCheck.controlledPrimaryWitness?{controlledPrimaryWitness:activeCheck.controlledPrimaryWitness}:{}),
      },
      slots:slotAudits,
      beforeHits:before.hitCount??0,
      afterHits:after.hitCount??0,
      beforePendingCount:before.pending?.length??0,
      afterPendingCount:after.pending?.length??0,
      pending:slotPendingList,
      runtimeUnhandled:after.pending??[],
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
    if(writeVerified&&petId!==500537){
      if(allSlotsCertified&&passiveSlots.length>0){
        assert.ok(before.ok&&after.ok&&allSlotsStarted&&!activeRegression&&allPrimaryVerified);
        const merged=mergePassivesBySlot(original,candidateFile,
          new Set(slotAudits.filter(slot=>slot.clean||!writeCleanOnly&&slot.allowedPartial).map(slot=>slot.slot)));
        if(JSON.stringify(merged)!==JSON.stringify(original)){
          const sourceUrl=new URL(file,sourceRoot),text=readFileSync(sourceUrl,'utf8');
          writeFileSync(sourceUrl,JSON.stringify(merged,null,text.startsWith('{\n')?2:0)+'\n','utf8');
          result.mergedWritten=true;
        }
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
    legacyDeclaredSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(slot=>!addedDeclarations.has(`${r.petId}:${slot.slot}`)).length,0),
    cleanSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.clean).length,0),
    pendingSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.status==='pending').length,0),
    inactiveWithEvidenceSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.status==='inactive-with-evidence').length,0),
    rejectedSlots:petResults.reduce((sum,r)=>sum+r.slots.filter(s=>s.status==='rejected').length,0),
    pets:petResults,
  };
  writeFileSync(isAbsolute(output)?output:new URL(output,import.meta.url),JSON.stringify(summary,null,2)+'\n','utf8');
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
    legacyDeclaredSlots:summary.legacyDeclaredSlots,
    cleanSlots:summary.cleanSlots,
    pendingSlots:summary.pendingSlots,
    inactiveWithEvidenceSlots:summary.inactiveWithEvidenceSlots,
    rejectedSlots:summary.rejectedSlots,
  }));
  if(scanAll){
    assert.equal(summary.totalPets,216,'public-beta Pet source coverage');
    assert.equal(summary.totalSlots,239,'public-beta fixed passive declaration coverage');
    assert.equal(summary.legacyDeclaredSlots,236,'legacy fixed passive declaration coverage');
    assert.equal(summary.loadRejections+summary.rejectedSlots+summary.pendingSlots,0,'all fixed passive slots must be explained');
    assert.equal(summary.activeRegressions,0,'active source regression');
    assert.equal(summary.verifiedPrimaryActiveEntries,648,'primary active entry coverage');
    assert.equal(summary.expectedSlot2Entries,195,'declared second active slot coverage');
    assert.equal(summary.verifiedSlot2Entries,195,'second active slot coverage');
  }
}finally{await vite.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await main();
}
