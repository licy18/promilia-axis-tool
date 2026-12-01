import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {CN_DEFAULT_SOURCE_OBSERVATION_MS} from '../../domain/cnCharacterSourceInput';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const sources=new Map([pepe,miti,misa].map(source=>[source.bundle.hero.id,source]));
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100};
async function run(characterId,durationMs=null,party=false,follow=false,cancel=false,downFirst=false,grade=null){
 const normalStartMs=characterId===101008?6080:2780,startMs=normalStartMs+(downFirst?20:0);
 const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const actions=[draft('E',characterId*100+12,0),...(downFirst?[draft('A-down',characterId*100+1,normalStartMs)]:[]),
   {...draft('H',characterId*100+10,startMs),chargeDurationMs:durationMs}];
 if(follow)actions.push(draft('A-after-charge',characterId*100+1,11000));
 if(cancel)actions.push(createCnPlanningSwitchDraft({catalog,id:'switch-during-charge',actorCharacterId:characterId,targetCharacterId:107002,startMs:startMs+2000}));
 const options={planning,actions,observationMs:20000,teamSlots:party?[{characterId},{characterId:107002}]:[{characterId}],baseline:grade==null?baseline:{...baseline,grade},
  baselinesByCharacter:{107002:{...baseline,firstPassiveStartup:0}}};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const preview=await runtime({id:'charging-display',kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 if(!preview.ok&&cancel){
  const native=applyCnBossReleaseScope(createCnTeamPlanningInput({...options,observationMs:Math.max(options.observationMs,
   Math.max(...actions.map(action=>action.startMs))+CN_DEFAULT_SOURCE_OBSERVATION_MS)},[sources.get(characterId),misa]));
  try{createCanonicalHeadlessCombatCore({gameData:native.gameData}).previewTimeline(native);}
  catch(error){writeFileSync('work/cn-team-switch/charging-cancel-diagnostic.json',JSON.stringify({message:error.message,stack:error.stack,details:error.details},null,2)+'\n');}
 }
 expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({id:'charging-full',kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);expect(parseCnHeadlessReport(result.report)).toBe(result.report);
 return result.report;
}
it.each([0,6])('completes the actual pure source input bridge after a short H release, grade %i',async grade=>{
 const report=await run(101008,0,false,false,false,true,grade);
 writeFileSync(`work/cn-team-switch/pepe-control-ended-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
 expect(report.actionCompletions.find(row=>row.actionId==='A-down')).toMatchObject({status:'complete-follow-through',
   completionKind:'source-control-ended',expectedHitCount:0,observedHitCount:0,missingHitKeys:[]});
 expect(report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',durationMs:0,status:'source-release-resolved',targetSkillId:10100801,timeMs:6120}));
 expect(report.actionCompletions.find(row=>row.actionId==='H')).toMatchObject({status:'natural-end',expectedHitCount:1,observedHitCount:1,missingHitKeys:[]});
 const control=createCnPlanningActionDraft({catalog,id:'A-down',characterId:101008,skillId:10100801,startMs:6080});
 const view=projectCnPlanningTimeline({planning,actions:[control],report,current:true}).find(action=>action.id==='A-down');
 expect(view).toMatchObject({durationMs:20,inputSkillId:10100801,completion:{status:'complete-follow-through',completionKind:'source-control-ended',label:'控制结束'}});
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);
it.each([[101008,'auto',null,false,10100843],[101008,'held',5000,false,10100843],[101008,'zero',0,false,10100801],
 [108003,'auto',null,false,10800342],[108003,'short',200,false,10800310],[108003,'auto-team',null,true,10800342]])(
 'routes public heavy %i %s through the production Worker',async(characterId,label,durationMs,party,targetSkillId)=>{
 const report=await run(characterId,durationMs,party);
 writeFileSync('work/cn-team-switch/charging-semantic-'+characterId+'-'+label+'-proof.json',JSON.stringify(report,null,2)+'\n');
 expect(report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',status:'source-release-resolved',targetSkillId}));
 const group=report.triggeredSkillGroups.find(group=>group.actionId==='H');expect(group).toBeDefined();
 expect(report.deltas.some(delta=>group.sourceActionIds.includes(delta.actionId)&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
 expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('accepts the next actual normal after the whole charged source chain',async()=>{
 const report=await run(101008,null,false,true);
 expect(report.actions).toContainEqual(expect.objectContaining({id:'A-after-charge'}));
 expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
 expect(report.pendingDamageActions).toEqual([]);
},60000);

it('cancels the pending release on a real foreground switch instead of generating an off-field shot',async()=>{
 const report=await run(101008,5000,true,false,true);
 expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch-during-charge',accepted:true}));
 expect(report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',status:'cancelled-before-release'}));
 expect(report.actionCompletions.find(row=>row.actionId==='H').status).toBe('charging-cancelled');
 expect(report.triggeredSkillGroups.some(group=>group.actionId==='H')).toBe(false);
 expect(report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/charging-semantic-cancel-proof.json',JSON.stringify(report,null,2)+'\n');
},60000);

const mitiChargeRoots=new Set([10800311,10800317,10800320,10800321]);
async function runMitiSplit({label,grade,starter,heavyTimes,source=miti}){
 const characterId=108003,
   draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),
   actions=[draft('starter',starter,0),...heavyTimes.map((startMs,i)=>draft(`heavy-${i}`,10800310,startMs))],
   options={planning,actions,observationMs:28000,teamSlots:[{characterId}],
     baseline:{...baseline,grade,initialEnergy:starter===10800313?100:40,ordinaryCritical:0,maxHp:10000000,targetToughness:100000,targetDefense:1000}};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===characterId?source:sources.get(id)});
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);
 const {report}=result,buffs=report.effects.layers.filter(e=>[108003167,108003168,108003169,108003170].includes(e.elementId)),
   starterAction=report.actions.find(e=>e.id==='starter'),starterDeltas=report.deltas.filter(e=>e.actionId==='starter'),
   heavy=actions.slice(1).map(({id})=>{
     const group=report.triggeredSkillGroups.find(e=>e.actionId===id),sourceId=group?.finalActionId,
       hits=report.deltas.filter(e=>e.actionId===sourceId&&e.trackKey==='enemyHpDamage'&&e.delta>0),
       toughness=report.deltas.filter(e=>e.actionId===sourceId&&e.trackKey==='enemyToughnessDamage'),
       energy=report.effects.ownSpRecovery.filter(e=>e.actionId===sourceId&&e.elementId===108003165),
       settledEnergy=report.deltas.filter(e=>e.trackKey==='selfEnergyChange'&&energy.some(g=>e.hitKey===g.id));
     return {id,group,release:report.chargingInputs.find(e=>e.actionId===id&&e.status==='source-release-resolved'),
       completion:report.actionCompletions.find(e=>e.actionId===id),
       roots:report.bulletSpawns.filter(e=>e.actionId===sourceId&&mitiChargeRoots.has(e.bulletId)),
       hits,toughness,energy,settledEnergy,hp:hits.reduce((sum,e)=>sum+e.delta,0)};
   });
 if(process.env.PROMILIA_CAPTURE_MITI_TEAM_CHARGE==='1')
   writeFileSync(`work/cn-team-switch/miti-chord1-split-${label}-proof.json`,JSON.stringify({actions,buffs,starterAction,starterDeltas,heavy,
     pending:report.pendingDamageActions},null,2)+'\n');
 expect(report.pendingDamageActions).toEqual([]);
 for(const row of heavy){
   expect(row.release).toMatchObject({targetSkillId:10800342,targetSkillIndex:0});
   expect(row.completion).toMatchObject({status:'natural-end',missingHitKeys:[]});
   expect(row.hits.length).toBeGreaterThan(0);
 }
 return {buffs,heavy,starterAction,starterDeltas};
}

const assertMitiSplitEnergy=(row,split)=>{
 const expected=split?[2,2,2]:[];
 expect(row.energy.map(e=>e.amount)).toEqual(expected);
 expect(row.energy.map(e=>e.delta)).toEqual(expected);
 expect(row.settledEnergy.map(e=>e.delta)).toEqual(expected);
 expect(row.energy.every(e=>e.admitted&&e.actorId==='actor-108003')).toBe(true);
 expect(row.energy.every(e=>row.hits.some(d=>d.timeMs===e.timeMs))).toBe(true);
};

it('uses the actual E-fed split at chords zero and one, then consumes only the heavy track',async()=>{
 const play=(grade,source,label=`E-grade${grade}`)=>runMitiSplit({label,grade,starter:10800312,heavyTimes:[2780,8400],source});
 const zero=await play(0),one=await play(1),level=one.starterAction.skillLevel;
 expect(zero.starterAction.skillLevel).toBe(level);
 const neutral=structuredClone(miti),rows=neutral.sourceTables.skillsub_ele_value.filter(r=>r.skillId===10800312&&r.level===level&&
   [108003133,108003134,108003155].includes(r.elementId));
 expect(rows).toHaveLength(3);
 for(const r of rows){
   const pairs=r.valueParam.split('|');expect(pairs).toContain('17#800');
   r.valueParam=pairs.map(p=>p==='17#800'?'17#0':p).join('|');
 }
 // The Worker reads the compiled level binding, which has its own copy of the table row.
 const skill=neutral.bundle.skills.find(r=>r.skillId===10800312);
 for(const bindings of [skill.levels.find(r=>r.sourceRow.level===level).damageBindings,
   skill.effectiveDamageLevels.find(r=>r.effectiveLevel===level).bindings]){
   expect(bindings.map(b=>b.elementId).sort()).toEqual(rows.map(r=>r.elementId).sort());
   for(const b of bindings){
     expect(b.formulaParameters[16]).toBe(800);b.formulaParameters[16]=0;
     for(const row of b.overrideRows)row.valueParam=rows.find(r=>r.id===row.id).valueParam;
   }
 }
 const control=await play(1,neutral,'E-grade1-neutral'),
   [base,baseAfter]=zero.heavy,[enhanced,after]=one.heavy;
 expect(control.starterAction.skillLevel).toBe(level);
 const ids=row=>row.roots.map(e=>e.bulletId);
 expect(ids(base)).toEqual([10800311,10800317,10800317]);
 expect(ids(enhanced)).toEqual([10800320,10800321,10800321]);
 expect(ids(baseAfter)).toEqual([10800311]);expect(ids(after)).toEqual([10800311]);
 const trace=rows=>rows.map(e=>[e.timeMs,e.delta]);
 expect(trace(enhanced.hits)).toEqual(trace(base.hits));
 expect(trace(enhanced.toughness)).toEqual(trace(base.toughness));
 const starterHp=r=>r.starterDeltas.filter(e=>e.trackKey==='enemyHpDamage'&&e.delta>0);
 expect(starterHp(one).length).toBeGreaterThan(0);
 expect(starterHp(one).map(e=>e.hitKey)).toEqual(starterHp(control).map(e=>e.hitKey));
 expect(starterHp(one).every((e,i)=>e.delta>starterHp(control)[i].delta)).toBe(true);
 expect(trace(starterHp(control))).toEqual(trace(starterHp(zero)));
 expect(one.starterDeltas.filter(e=>e.trackKey!=='enemyHpDamage')).toEqual(control.starterDeltas.filter(e=>e.trackKey!=='enemyHpDamage'));
 expect(trace(enhanced.hits)).toEqual(trace(control.heavy[0].hits));
 expect(enhanced.hits.length).toBeGreaterThan(after.hits.length);
 assertMitiSplitEnergy(enhanced,true);
 for(const r of [base,baseAfter,after])assertMitiSplitEnergy(r,false);
 const child=one.buffs.find(e=>e.elementId===108003169&&e.kind==='native-track-group-element'),
   removal=one.buffs.find(e=>e.elementId===108003169&&e.kind==='native-owned-property-remove'),
   expiry=one.buffs.find(e=>e.elementId===108003170&&e.kind==='native-element-expiry');
 expect(child?.timeMs).toBeLessThan(enhanced.release.timeMs);
 expect(removal?.timeMs).toBeGreaterThanOrEqual(enhanced.roots[0].requestTimeMs);
 expect(removal.timeMs).toBeLessThan(after.release.timeMs);
 expect(after.release.timeMs).toBeLessThan(expiry?.timeMs);
 expect(zero.buffs.some(e=>[108003169,108003170].includes(e.elementId))).toBe(false);
},120000);

it.each([['within',6000,true],['expired',16000,false]])('selects the real Q-fed chord-one split only while the source track survives: %s',async(label,heavyAt,split)=>{
 const {buffs,heavy:[heavy]}=await runMitiSplit({label:`Q-${label}`,grade:1,starter:10800313,heavyTimes:[heavyAt]});
 const child=buffs.find(e=>e.elementId===108003169&&e.kind==='native-track-group-element'),
   expiry=buffs.find(e=>e.elementId===108003170&&e.kind==='native-element-expiry');
 expect(child?.actionId).toBe('starter');
 expect(child.timeMs).toBeLessThan(heavy.release.timeMs);
 expect(heavy.release.timeMs<expiry?.timeMs).toBe(split);
 expect(heavy.roots.map(e=>e.bulletId)).toEqual(split?[10800320,10800321,10800321]:[10800311]);
 assertMitiSplitEnergy(heavy,split);
},90000);

it('keeps a frame-zero release on the new foreground when returning with exit cooldown still running',async()=>{
 const characterId=108003;
 const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId,skillId:10800312,startMs:0}),
  ...[[3000,108003,107002],[7000,107002,108003],[11000,108003,107002],[15000,107002,108003]].map(([startMs,actorCharacterId,targetCharacterId],i)=>
   createCnPlanningSwitchDraft({catalog,id:'switch-'+i,startMs,actorCharacterId,targetCharacterId})),
  createCnPlanningActionDraft({catalog,id:'H',characterId,skillId:10800310,startMs:15000,chargeDurationMs:0})];
 const options={planning,actions,observationMs:25000,teamSlots:[{characterId},{characterId:107002}],baseline,
  baselinesByCharacter:{107002:{...baseline,firstPassiveStartup:0}}};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
 expect(full.report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch-3',accepted:true}));
 expect(full.report.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'switch-3',triggerPhase:'on-exit',triggered:false,reason:'star-carry-cooldown'}));
 expect(full.report.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'switch-3',triggerPhase:'on-enter',triggered:false,reason:'no-owned-star-carry-slot'}));
 expect(full.report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',inputTimeMs:15000,timeMs:15020,status:'source-release-resolved'}));
 expect(full.report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/charging-zero-return-proof.json',JSON.stringify(full.report,null,2)+'\n');
},60000);

it.each([3,4])('keeps the Q charge selection through a cancelled hold and a team return at Miti chord %i',async grade=>{
 const characterId=108003,partner=107002,heavy=(id,startMs,chargeDurationMs)=>
   createCnPlanningActionDraft({catalog,id,characterId,skillId:10800310,startMs,chargeDurationMs}),
   actions=[
     createCnPlanningActionDraft({catalog,id:'Q',characterId,skillId:10800313,startMs:0}),
     heavy('cancelled-H',9000,1600),
     createCnPlanningSwitchDraft({catalog,id:'to-partner',actorCharacterId:characterId,targetCharacterId:partner,startMs:9300}),
     createCnPlanningActionDraft({catalog,id:'partner-E',characterId:partner,skillId:10700212,startMs:11500}),
     createCnPlanningSwitchDraft({catalog,id:'return-Miti',actorCharacterId:partner,targetCharacterId:characterId,startMs:17000}),
     heavy('first-H',20000,600),heavy('second-H',26000,600),
   ],
   options={planning,actions,observationMs:36000,teamSlots:[{characterId},{characterId:partner}],
     baseline:{...baseline,grade},baselinesByCharacter:{[partner]:{...baseline,grade:0}}};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),
   timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 expect(timeline.ok,timeline.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
 expect(result.ok,result.error).toBe(true);
 const {report}=result,charging=report.chargingInputs,completions=report.actionCompletions.filter(row=>actions.some(a=>a.id===row.actionId)),
   life=report.effects.sourceBuffs.filter(row=>row.effectId.includes('ast_108003189.asset')),
   layerFacts=report.effects.layers.filter(r=>[108003180,108003188,108003189,108003190].includes(r.elementId)),
   sharedStrength=report.effects.layers.filter(r=>r.elementId===108003191&&r.kind==='native-property-layer-injection'),
   groups=report.triggeredSkillGroups.filter(g=>['cancelled-H','first-H','second-H'].includes(g.actionId));
 if(process.env.PROMILIA_CAPTURE_MITI_TEAM_CHARGE==='1')
   writeFileSync(`work/cn-team-switch/miti-team-charge-chord${grade}-proof.json`,JSON.stringify({
     charging,life,completions,groups,requests:report.teamSwitches.requests,exits:report.playerSwitchExits.exits,
     layerFacts,sharedStrength,
     hp:report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&groups.some(g=>g.sourceActionIds.includes(d.actionId))),
     pending:report.pendingDamageActions,diagnosticCounts:Object.fromEntries(Object.entries(report.unhandled).map(([key,rows])=>[key,rows.length]))},null,2)+'\n');
 expect(report.teamSwitches.requests.map(r=>[r.id,r.accepted])).toEqual([['to-partner',true],['return-Miti',true]]);
 expect(charging.find(row=>row.actionId==='cancelled-H')).toMatchObject({status:'cancelled-before-release'});
 expect(groups.some(g=>g.actionId==='cancelled-H')).toBe(false);
 expect(charging.find(row=>row.actionId==='first-H')).toMatchObject({status:'source-release-resolved',
   targetSkillId:grade===4?10800342:10800341,inputTimeMs:20600});
 expect(charging.find(row=>row.actionId==='second-H')).toMatchObject({status:'source-release-resolved',
   targetSkillId:10800341,inputTimeMs:26600});
 if(grade===4){
   expect(life).toEqual([expect.objectContaining({operation:'apply',timeMs:0,targetId:'actor-108003',sourceActorId:'actor-108003'})]);
   expect(layerFacts.filter(row=>row.elementId===108003188)).toEqual([
     expect.objectContaining({kind:'native-track-group-element',timeMs:0}),
     expect.objectContaining({kind:'native-owned-property-remove',timeMs:20620}),
   ]);
   const release=charging.find(row=>row.actionId==='first-H'),native=report.mainSkillLifecycles.find(row=>row.controlId===10800342);
   expect(native).toMatchObject({startedAtMs:release.timeMs,formIndex:0});
   expect(sharedStrength.map(row=>[row.targetEntityId,row.timeMs,row.valueRaw])).toEqual([
     ['actor-108003',release.timeMs,80],['actor-107002',release.timeMs,80],
   ]);
   expect(sharedStrength.every(row=>row.actionId===native.actionId&&row.actorId==='actor-108003'&&row.applied&&
     row.attributeId===229&&row.teamProperty?.copiedToHero&&row.lifetime?.sourceDurationMs===24000)).toBe(true);
   expect(new Set(sharedStrength.map(row=>row.teamProperty.id)).size).toBe(1);
 }else{expect(life).toEqual([]);expect(layerFacts).toEqual([]);expect(sharedStrength).toEqual([]);}
 for(const id of ['first-H','second-H']){
   expect(completions.find(row=>row.actionId===id)).toMatchObject({missingHitKeys:[]});
   const group=groups.find(g=>g.actionId===id);
   expect(report.deltas.some(d=>d.trackKey==='enemyHpDamage'&&d.delta>0&&group.sourceActionIds.includes(d.actionId))).toBe(true);
 }
 expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.counterDispels).toEqual([]);
},90000);

it.each([['active',14000,true],['expired',36000,false]])('settles the real Misa overload with Miti chord-four strength %s',async(label,allyAt,boosted)=>{
 const owner=108003,ally=107002,elementId=108003191,
   cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
   actions=[cast('miti-Q',owner,13,0),{...cast('miti-H',owner,10,6000),chargeDurationMs:600},
     createCnPlanningSwitchDraft({catalog,id:'to-misa',actorCharacterId:owner,targetCharacterId:ally,startMs:11000}),
     cast('misa-Q',ally,13,allyAt)];
 const reference={...baseline,ordinaryCritical:0,maxHp:10000000,targetToughness:100000,targetDefense:1000},
   options={planning,actions,observationMs:44000,teamSlots:[{characterId:owner},{characterId:ally}],
     baseline:{...reference,grade:4},baselinesByCharacter:{[ally]:{...reference,grade:0,firstPassiveStartup:0}}};
 const neutral=structuredClone(miti),leaves=[...neutral.objects,...neutral.gradeSource.objects].filter(o=>o.data.fields.elementConfigId===elementId);
 expect(leaves.length).toBeGreaterThan(0);
 for(const {data:{fields}} of leaves)fields.functionParams[0]=fields.formulaParams.fields.formulaParamValues[0]=0;
 const run=async source=>{
   const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===owner?source:sources.get(id)});
   const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
   expect(result.ok,result.error).toBe(true);return result.report;
 };
 const actual=await run(miti),zero=await run(neutral),
   burst=r=>r.effects.commonMarkHits.filter(e=>e.kind==='consumed'&&e.actionId==='misa-Q'&&e.actorId==='actor-107002'&&e.enemyHpDamage>0),
   grants=actual.effects.layers.filter(e=>e.elementId===elementId&&e.kind==='native-property-layer-injection'&&e.applied),
   expiries=actual.effects.layers.filter(e=>e.elementId===elementId&&e.kind==='native-element-expiry'),
   release=actual.chargingInputs.find(e=>e.actionId==='miti-H'&&e.status==='source-release-resolved'),
   active=burst(actual),control=burst(zero);
 if(process.env.PROMILIA_CAPTURE_MITI_TEAM_CHARGE==='1')
   writeFileSync(`work/cn-team-switch/miti-chord4-strength-${label}-proof.json`,JSON.stringify({actions,release,grants,expiries,active,control,
     switches:actual.teamSwitches.requests,hp:[actual,zero].map(r=>r.deltas.filter(d=>d.actionId==='misa-Q'&&d.trackKey==='enemyHpDamage')),
     pending:[actual.pendingDamageActions,zero.pendingDamageActions]},null,2)+'\n');
 expect(release).toMatchObject({targetSkillId:10800342});
 expect(grants.map(e=>[e.targetEntityId,e.timeMs,e.valueRaw])).toEqual([
   ['actor-108003',release.timeMs,80],['actor-107002',release.timeMs,80],
 ]);
 expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-misa',accepted:true}));
 for(const r of [actual,zero])expect(r.pendingDamageActions).toEqual([]);
 expect(active).toHaveLength(1);expect(active[0]).toMatchObject({element:'wood'});
 expect(control.map(e=>[e.hitKey,e.timeMs,e.element])).toEqual(active.map(e=>[e.hitKey,e.timeMs,e.element]));
 const settled=(r,hit)=>r.deltas.find(d=>d.hitKey===hit.hitKey&&d.trackKey==='enemyHpDamage')?.delta;
 expect(settled(actual,active[0])).toBe(active[0].enemyHpDamage);
 expect(settled(zero,control[0])).toBe(control[0].enemyHpDamage);
 const expiry=expiries.find(e=>e.targetEntityId==='actor-107002');
 expect(expiry?.timeMs).toBeGreaterThan(release.timeMs);
 expect(active[0].timeMs<expiry.timeMs).toBe(boosted);
 if(boosted)expect(active[0].enemyHpDamage).toBeGreaterThan(control[0].enemyHpDamage);
 else expect(active[0].enemyHpDamage).toBe(control[0].enemyHpDamage);
 const other=r=>r.deltas.filter(d=>!boosted||d.hitKey!==active[0].hitKey||d.trackKey!=='enemyHpDamage');
 expect(other(actual)).toEqual(other(zero));
},90000);
