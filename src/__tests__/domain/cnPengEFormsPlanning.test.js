import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import nonoRaw from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import teraraRaw from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const source=createImmutableRuntimeSource(raw,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.actionPresentations,d.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const records=[];
function setup({grade=0,high=false,passive=1,team=false}={}){
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:passive,initialEnergy:100,grade,
  ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===101007&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
 const options={planning,teamSlots:[{characterId:101007},...(team?[{characterId:107002}]:[])],observationMs:60000,actions:[],baseline,
  ...(team?{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,grade:0,initialEnergy:100}}}:{})};
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101007?source:misaRaw});return{options,make,runtime:make()};
}
const e=(id,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:101007,skillId:10100712,startMs});
async function normal(c,actions=[],startMs=0,label='A'){
 const r=await c.runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...c.options,actions,
  normalChain:{characterId:101007,startMs,ids:Array.from({length:9},(_,i)=>`${label}${i+1}`)}}});expect(r.ok,r.error).toBe(true);
 expect(r.report.normalChainPlan.actions).toHaveLength(9);
 return{actions:r.report.normalChainPlan.actions,end:Math.max(...r.report.mainSkillLifecycles.map(l=>l.stoppedAtMs).filter(Number.isSafeInteger))};
}
async function full(c,actions,label,replay=false){
 const options={...c.options,actions},p=await c.runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(p.ok,p.error).toBe(true);
 const result=await c.runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const r=result.report;
 expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 expect(r.passiveStartup.some(p=>p.skillId===raw.roster.characters[0].skillSystem[5]||p.controlId===raw.roster.characters[0].skillSystem[5])).toBe(false);
 if(replay){const worker=c.make(),saved=JSON.parse(JSON.stringify(options)),preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(preview.ok,preview.error).toBe(true);
  const fresh=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(fresh.ok,fresh.error).toBe(true);expect(fresh.report).toEqual(r);}
 records.push({label,sourceSnapshotId:raw.sourceSnapshotId,actions,mainSkillLifecycles:r.mainSkillLifecycles,indices:r.effects.skillIndices,
  filters:r.effects.layers.filter(e=>e.elementId===101007131),deltas:r.deltas,completions:r.actionCompletions,exits:r.playerSwitchExits});
 writeFileSync('work/cn-team-switch/peng-e-forms-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');return r;
}
it('uses the native E1 dispel when selecting the later ordinary E',async()=>{
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
 const options={planning,teamSlots:[{characterId:101007}],observationMs:60000,actions:[],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}};
 const chain=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
  normalChain:{characterId:101007,startMs:0,ids:Array.from({length:9},(_,i)=>`A${i+1}`)}}});expect(chain.ok,chain.error).toBe(true);
 const actions=[...chain.report.normalChainPlan.actions,...[[11620,'enhanced-E'],[35620,'ordinary-E']].map(([startMs,id])=>
  createCnPlanningActionDraft({catalog,id,characterId:101007,skillId:10100712,startMs}))];
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...options,actions}});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions}});expect(result.ok,result.error).toBe(true);const r=result.report;
 writeFileSync('work/cn-team-switch/peng-e-reset-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,actions,
  mainSkillLifecycles:r.mainSkillLifecycles,indices:r.effects.skillIndices,filters:r.effects.layers.filter(e=>e.elementId===101007131),
  deltas:r.deltas,completions:r.actionCompletions,unhandled:r.unhandled.actionEffects,wholeCharacterAccepted:false},null,2)+'\n');
 expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100712).map(l=>l.formIndex)).toEqual([1,0]);
 expect(r.effects.skillIndices).toEqual(expect.arrayContaining([expect.objectContaining({skillId:10100712,index:0,timeMs:11620,applied:true})]));
},120000);

it.each([0,6])('does not unlock E1 before the actual normal finisher at grade%i',async grade=>{
 const c=setup({grade}),r=await full(c,[e('E',0)],`ordinary-${grade}`);
 expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100712).map(l=>l.formIndex)).toEqual([0]);
},90000);
it.each([0,6])('uses E1 once and re-acquires it through a new normal finisher at grade%i',async grade=>{
 const c=setup({grade}),a=await normal(c),time=a.end+20,first=[...a.actions,e('E1',time)],r1=await full(c,first,`first-${grade}`);
 const end=r1.mainSkillLifecycles.find(l=>l.actionId==='E1').stoppedAtMs,b=await normal(c,first,end+20,'B');
 const r=await full(c,[...first,...b.actions,e('renewed-E',Math.max(time+24000,b.end+20))],`renewed-${grade}`);
 expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100712).map(l=>l.formIndex)).toEqual([1,1]);
 expect(r.effects.skillIndices.filter(i=>i.skillId===10100712&&i.applied).map(i=>i.index)).toEqual([1,0,1,0]);
 const filters=r.effects.layers.filter(e=>e.kind==='native-timed-specific-filter'&&e.elementId===101007131);
 expect(filters).toHaveLength(2);expect(filters.every(f=>f.removedLayers===1&&f.lifetime.sourceDurationMs===60&&f.destroyCount===-1)).toBe(true);
},180000);

const pengId=101007,nonoId=199003,teraraId=108001;
const pengPartySources=[nonoRaw,teraraRaw].map(s=>createImmutableRuntimeSource(s,d=>
 [d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.actionPresentations,d.runtimeElementDependencies]));
const pengPartyBuffIds=[101007405,101007406],pengEnemyDownIds=[101007407,101007408];
const pengPartyAction=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const pengPartySwitch=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
const pengPartyActions=[
 ...[0,820,1440,1660,2280,2880,3480,4080,5480].map((time,i)=>pengPartyAction(`peng-a${i+1}`,pengId,10100701,time)),
 pengPartyAction('peng-enhanced-e',pengId,10100712,11620),
 pengPartySwitch('to-earth',pengId,nonoId,18000),
 pengPartyAction('earth-active',nonoId,19900312,20400),
 pengPartySwitch('to-fire',nonoId,teraraId,23500),
 pengPartyAction('fire-active',teraraId,10800101,26100),
 pengPartyAction('fire-party-only',teraraId,10800101,32100),
 pengPartyAction('fire-expired',teraraId,10800101,43000)
];
const pengPartyAxis=({grade=4,zero=[],actions=pengPartyActions,initialEnergy=20,observationMs=60000,captureP1Stacks=false,
  withoutParentShare=false,allyPassive=1,sourceData=source,captureDamageLeaves=false}={})=>{
 const matched=new Set();
 const selected=zero.length||withoutParentShare?{...sourceData,objects:sourceData.objects.map(o=>{
   const id=o.data.fields.elementConfigId,strip=withoutParentShare&&id===101007157,neutral=zero.includes(id);
   if(!strip&&!neutral)return o;
   const copy=structuredClone(o),f=copy.data.fields;
   if(strip)f.types=f.types.filter(tag=>tag!==1001);
   if(neutral){f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;matched.add(id);}
   return copy;
 })}:sourceData;
 expect([...matched].sort()).toEqual([...zero].sort());
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy,
   grade:0,ordinaryCritical:0,targetDefense:1000,targetToughness:100000,maxHp:1000000};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,observationMs,
   baselinesByCharacter:{[pengId]:{...baseline,grade},[nonoId]:{...baseline,firstPassiveStartup:allyPassive},
    [teraraId]:{...baseline,firstPassiveStartup:allyPassive}},teamSlots:[pengId,nonoId,teraraId].map(characterId=>({characterId})),actions},
   [selected,...pengPartySources]));
 const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 const result=core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true}));
 const firstTargetHits=result.trace.cnCombat.threeValue.snapshots.filter(row=>row.actionId==='peng-a3'&&row.trackKey==='enemyHpDamage')
   .map(row=>({timeMs:row.timeMs,hitKey:row.hitKey,elementStage:row.runtimeCalculatorInvocation?.output?.calculationTrace?.find(s=>s.name==='element')?.value}));
 const p1Stacks=captureP1Stacks?result.simulation.effectTimeline.events.filter(event=>/ast_101007(?:226|404)\.asset/.test(event.effectId??''))
   .map(({targetId,type,timeMs,commandId,stackBefore,stackAfter,after})=>({targetId,type,timeMs,commandId,stackBefore,stackAfter,
     expiresAtMs:after?.sourceIdentity?.elementLifetime?.expiresAtMs})):undefined;
 const damageLeaves=captureDamageLeaves?new Map(createCnCombatTimelineAdapter({scenario:result.compilation.scenario,
   contract:result.compilation.input.cnCombatContract}).packets.filter(p=>p.damage&&p.sourceIdentity.skillId===10100712)
   .map(p=>[p.hitKey,Number(/\/ast_(\d+)\.asset$/.exec(p.sourceIdentity.asset)?.[1])])):undefined;
 return {...createCnResultReport(result),firstTargetHits,p1Stacks,damageLeaves};
};
const pengPartyGrants=r=>r.effects.layers.filter(e=>pengPartyBuffIds.includes(e.elementId));
const pengDownRows=r=>r.effects.targetElements.filter(e=>pengEnemyDownIds.includes(e.elementId));
const pengPartyHp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage');
const pengPartyDamage=(r,id)=>pengPartyHp(r,id).reduce((total,hit)=>total+hit.delta,0);
const pengHeroIds=[pengId,nonoId,teraraId].map(id=>`actor-${id}`);
function capturePengParty(report,name,actions=pengPartyActions){
 if(!process.env.PROMILIA_CAPTURE_PENG_PARTY)return;
 writeFileSync(`work/cn-team-switch/peng-party-${name}.json`,JSON.stringify({
   sourceSnapshotId:raw.sourceSnapshotId,actions,team:report.teamSwitches,
   lives:report.mainSkillLifecycles.map(l=>({actionId:l.actionId,controlId:l.controlId,formIndex:l.formIndex,startedAtMs:l.startedAtMs,stoppedAtMs:l.stoppedAtMs})),
   grants:pengPartyGrants(report),resistance:pengDownRows(report),targetUnknown:report.unhandled.targetEffects,
   ultimate:report.effects.layers.filter(e=>[101007409,101007410].includes(e.elementId)),
   earth:report.effects.commonMarks.filter(e=>e.element==='earth'),
   unhandled:report.unhandled.actionEffects,
   firstTargetHits:report.firstTargetHits,
   hp:report.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>[d.actionId,d.timeMs,d.delta,d.hitKey]),
   pending:report.pendingDamageActions,totals:report.totals,wholeRosterAccepted:false},null,2)+'\n');
}

it('settles the real first-chord multiplier on both Peng E forms without changing the team effects',()=>{
 const enhanced='peng-enhanced-e',ordinary='peng-ordinary-e',
   actions=[...pengPartyActions.slice(0,12),pengPartySwitch('return-peng',nonoId,pengId,28000),e(ordinary,35620)],
   args={grade:1,actions,observationMs:48000,captureDamageLeaves:true,captureP1Stacks:true},
   actual=pengPartyAxis(args),level=actual.actions.find(a=>a.id===enhanced).skillLevel,
   leafIds=[101007086,101007087,101007122,101007141,101007144,101007220],neutral=structuredClone(raw),
   bindings=neutral.bundle.skills.find(s=>s.skillId===10100712).effectiveDamageLevels.find(l=>l.effectiveLevel===level).bindings
     .filter(b=>leafIds.includes(b.elementId));
 expect(bindings.map(b=>b.elementId).sort()).toEqual(leafIds);
 for(const b of bindings){
   expect(b.overrideRows.some(r=>r.valueParam.split('|').includes('17#800'))).toBe(true);
   expect(b.formulaParameters[16]).toBe(800);b.formulaParameters[16]=0;
 }
 const control=pengPartyAxis({...args,sourceData:neutral}),
   hits=(r,id)=>pengPartyHp(r,id).filter(d=>leafIds.includes(r.damageLeaves.get(d.hitKey))).map(d=>({
     hitKey:d.hitKey,timeMs:d.timeMs,elementId:r.damageLeaves.get(d.hitKey),hp:d.delta,
   })),
   forms=[{id:enhanced,index:1,leaves:[101007141,101007144,101007220]},{id:ordinary,index:0,leaves:[101007086,101007087,101007122]}],
   team=r=>r.effects.layers.filter(l=>[101007157,101007404,...pengPartyBuffIds,...pengEnemyDownIds].includes(l.elementId));
 if(process.env.PROMILIA_CAPTURE_PENG_CHORD_DAMAGE==='1')
   writeFileSync('work/cn-team-switch/peng-first-chord-E-forms-proof.json',JSON.stringify({actions,level,forms,
     variants:[actual,control].map(r=>({life:r.mainSkillLifecycles.filter(l=>forms.some(f=>f.id===l.actionId)),
       hits:forms.map(f=>hits(r,f.id)),allyHp:pengPartyDamage(r,'earth-active'),stacks:r.p1Stacks,
       marks:r.effects.commonMarks,team:team(r),switches:r.teamSwitches.requests,pending:r.pendingDamageActions})),
   },null,2)+'\n');
 for(const r of [actual,control]){
   expect(r.pendingDamageActions).toEqual([]);
   expect(r.teamSwitches.requests.map(e=>[e.id,e.accepted])).toEqual([['to-earth',true],['return-peng',true]]);
   for(const {id,index} of forms){
     expect(r.actions.find(a=>a.id===id).skillLevel).toBe(level);
     expect(r.mainSkillLifecycles.find(l=>l.actionId===id)).toMatchObject({controlId:10100712,formIndex:index});
   }
 }
 for(const {id,leaves} of forms){
   const a=hits(actual,id),z=hits(control,id);
   expect([...new Set(a.map(h=>h.elementId))].sort()).toEqual(leaves);
   expect(a.map(h=>h.hitKey)).toEqual(z.map(h=>h.hitKey));
   expect(a.every((h,i)=>h.hp>z[i].hp)).toBe(true);
 }
 const changed=new Set(forms.flatMap(f=>hits(actual,f.id).map(h=>h.hitKey))),
   other=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!changed.has(d.hitKey));
 expect(other(actual)).toEqual(other(control));
 expect(pengPartyDamage(actual,'earth-active')).toBeGreaterThan(0);
 expect(actual.p1Stacks.length).toBeGreaterThan(0);expect(actual.p1Stacks).toEqual(control.p1Stacks);
 expect(team(actual)).toEqual(team(control));
 expect(actual.effects.commonMarks).toEqual(control.effects.commonMarks);
 expect(actual.effects.commonMarkHits).toEqual(control.effects.commonMarkHits);
},120000);

it.each([[0,101007226,3],[1,101007404,6]])('executes each actual parent copy and caps Peng party heavy damage at grade %i', (grade,elementId,cap)=>{
 const actions=[...pengPartyActions.slice(0,3),pengPartySwitch('to-nono',pengId,nonoId,5000),
  pengPartyAction('ally-heavy',nonoId,19900310,8000),pengPartyAction('ally-late',nonoId,19900310,30000)];
 const args={grade,actions,captureP1Stacks:true,observationMs:38000,allyPassive:0};
 const report=pengPartyAxis(args),control=pengPartyAxis({...args,withoutParentShare:true});
 const ids=[101007226,101007404],player='cn-source-player:actor-101007',receivers=[player,...pengHeroIds],
   grants=report.effects.layers.filter(e=>ids.includes(e.elementId)&&e.applied&&e.kind==='native-property-layer-injection'),
   parents=report.effects.layers.filter(e=>e.elementId===101007157&&e.kind==='native-team-buff-application');
 const chargedDamage=(r,inputId)=>{
   const release=r.chargingInputs.find(e=>e.actionId===inputId&&e.status==='source-release-resolved');
   expect(release).toBeTruthy();
   const life=r.mainSkillLifecycles.find(e=>e.actorId===release.actorId&&e.controlId===release.targetSkillId&&e.startedAtMs===release.timeMs);
   expect(life).toBeTruthy();return pengPartyDamage(r,life.actionId);
 };
 const hp=['ally-heavy','ally-late'].map(id=>[chargedDamage(report,id),chargedDamage(control,id)]);
 if(process.env.PROMILIA_CAPTURE_PENG_NESTED==='1')writeFileSync(`work/cn-team-switch/peng-nested-p1-grade-${grade}.json`,JSON.stringify({
  actions,grants,parents,stacks:report.p1Stacks,controlStacks:control.p1Stacks,pending:report.pendingDamageActions,
  switch:report.teamSwitches.requests,hp},null,2)+'\n');
 expect(parents.map(e=>[e.timeMs,e.targetEntityId])).toEqual([1560,1620].flatMap(time=>receivers.map(id=>[time,id])));
 expect(grants).toHaveLength(24);expect(grants.every(e=>e.elementId===elementId&&e.valueRaw===1600&&e.actorId==='actor-101007')).toBe(true);
 for(const id of receivers){
   const stacks=report.p1Stacks.filter(e=>e.targetId===id),first=stacks.filter(e=>e.timeMs===1560),second=stacks.filter(e=>e.timeMs===1620);
   expect(first.map(e=>e.stackAfter)).toEqual([1,2,3,Math.min(4,cap)]);
   expect(second.map(e=>e.stackAfter)).toEqual([5,6,6,6].map(n=>Math.min(n,cap)));
   expect(second[0].expiresAtMs).toBeGreaterThan(first[0].expiresAtMs);
   expect(stacks.at(-1)).toMatchObject({timeMs:second.at(-1).expiresAtMs,stackBefore:cap,stackAfter:0});
   expect(stacks.at(-1).timeMs).toBeGreaterThan(8000);expect(stacks.at(-1).timeMs).toBeLessThan(30000);
   expect(control.p1Stacks.filter(e=>e.targetId===id&&[1560,1620].includes(e.timeMs)).map(e=>e.stackAfter)).toEqual([1,2]);
   if(id===player)continue;
   const actual=grants.filter(e=>e.targetEntityId===id);
   expect(actual.map(e=>e.teamProperty.receivedFromEntityId)).toEqual([...receivers,...receivers]);
   expect(actual.map(e=>e.stackAfter)).toEqual(stacks.slice(0,-1).map(e=>e.stackAfter));
 }
 expect(hp[0][0]).toBeGreaterThan(hp[0][1]);expect(hp[1][0]).toBe(hp[1][1]);expect(hp[1][0]).toBeGreaterThan(0);
 const nonHp=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage').map(({id,...row})=>row);
 expect(nonHp(report)).toEqual(nonHp(control));
 expect(report.pendingDamageActions).toEqual([]);expect(control.pendingDamageActions).toEqual([]);
},120000);

it('settles Peng fourth chord target stacks and second chord copies on the same real three-hero axis',()=>{
 const r=pengPartyAxis(),noParty=pengPartyAxis({zero:pengPartyBuffIds}),noDown=pengPartyAxis({zero:pengEnemyDownIds});
 for(const [name,report] of [['actual',r],['zero-party',noParty],['zero-resistance',noDown]])capturePengParty(report,name);
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='peng-enhanced-e')).toMatchObject({controlId:10100712,formIndex:1});
 expect(r.teamSwitches.requests.map(e=>e.accepted)).toEqual([true,true]);
 for(const report of [r,noParty,noDown]){
   expect(report.pendingDamageActions).toEqual([]);
   expect(report.unhandled.actionEffects).toEqual([]);
   expect(report.unhandled.targetEffects).toEqual([]);
   expect(report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 }
 for(const elementId of pengPartyBuffIds){
   const copies=pengPartyGrants(r).filter(e=>e.elementId===elementId&&e.applied&&e.teamProperty?.copiedToHero);
   expect(copies).toHaveLength(6); // two actual incoming effects, each copied once to each Hero
   expect(new Set(copies.map(e=>e.targetEntityId))).toEqual(new Set(pengHeroIds));
   expect(copies.every(e=>e.valueRaw===800&&e.timeMs===11620&&e.lifetime.expiresAtMs===36540)).toBe(true);
   expect(new Set(pengPartyGrants(r).filter(e=>e.elementId===elementId&&e.kind==='native-element-expiry')
     .map(e=>e.timeMs))).toEqual(new Set([36540]));
 }
 for(const elementId of pengEnemyDownIds){
   const applications=pengDownRows(r).filter(e=>e.elementId===elementId&&e.kind==='target-property-apply');
   expect(applications).toHaveLength(27);
   expect(applications.slice(0,8).map(e=>e.after)).toEqual([1,2,3,4,5,6,7,8]);
   expect(applications.slice(8).every(e=>e.before===8&&e.after===8&&e.valueRaw===-200)).toBe(true);
   expect(pengDownRows(r).filter(e=>e.elementId===elementId&&e.kind==='target-element-remove')
     .map(e=>[e.timeMs,e.reason])).toEqual([[29520,'source-lifetime']]);
   expect(r.effects.layers.some(e=>e.elementId===elementId&&e.applied)).toBe(false);
 }
 expect(r.firstTargetHits).toHaveLength(2);
 expect(r.firstTargetHits[0].elementStage).toBeGreaterThan(0);
 expect(r.firstTargetHits[0]).toEqual(noDown.firstTargetHits[0]);
 // At this panel the second hit also rounds to 7; the element phase still
 // has to read the first real stack before rounding final HP.
 expect(r.firstTargetHits[1].elementStage).toBeGreaterThan(noDown.firstTargetHits[1].elementStage);
 for(const id of ['earth-active','fire-active']){
   expect(pengPartyDamage(r,id)).toBeGreaterThan(pengPartyDamage(noParty,id));
   expect(pengPartyDamage(r,id)).toBeGreaterThan(pengPartyDamage(noDown,id));
 }
 expect(pengPartyHp(r,'fire-party-only')).toEqual(pengPartyHp(noDown,'fire-party-only'));
 expect(pengPartyDamage(r,'fire-party-only')).toBeGreaterThan(pengPartyDamage(noParty,'fire-party-only'));
 expect(pengPartyHp(r,'fire-expired')).toEqual(pengPartyHp(noParty,'fire-expired'));
 expect(pengPartyHp(r,'fire-expired')).toEqual(pengPartyHp(noDown,'fire-expired'));
},150000);

it.each([1,3])('keeps each Peng team effect behind its own actual chord threshold at grade %i',grade=>{
 const actions=pengPartyActions.slice(0,10),r=pengPartyAxis({grade,actions,observationMs:45000});
 capturePengParty(r,`grade-${grade}`,actions);
 expect(r.pendingDamageActions).toEqual([]);
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='peng-enhanced-e')).toMatchObject({formIndex:1});
 expect(pengPartyGrants(r).some(e=>e.applied&&e.teamProperty?.copiedToHero)).toBe(grade>=2);
 expect(pengDownRows(r).some(e=>e.kind==='target-property-apply')).toBe(false);
},90000);

it('settles the real Peng sixth chord ultimate follow-through into the actual team and shared earth pool',()=>{
 const actions=[pengPartyAction('peng-q',pengId,10100713,0),pengPartySwitch('q-to-earth',pengId,nonoId,7000),
   pengPartyAction('nono-q',nonoId,19900313,11000),pengPartyAction('nono-after',nonoId,19900301,35500)];
 const options={actions,initialEnergy:100,observationMs:42000};
 const r=pengPartyAxis({grade:6,...options}),noAttack=pengPartyAxis({grade:6,zero:[101007410],...options}),
   five=pengPartyAxis({grade:5,...options});
 for(const [name,report] of [['sixth',r],['sixth-zero-attack',noAttack],['fifth',five]]){
   capturePengParty(report,name,actions);expect(report.pendingDamageActions).toEqual([]);
   expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
 }
 expect(r.teamSwitches.requests[0].accepted).toBe(true);
 const copies=r.effects.layers.filter(e=>e.elementId===101007410&&e.applied&&e.teamProperty?.copiedToHero);
 expect(copies).toHaveLength(3);
 expect(new Set(copies.map(e=>e.targetEntityId))).toEqual(new Set(pengHeroIds));
 expect(copies.every(e=>e.timeMs===4360&&e.valueRaw===1500&&e.lifetime.expiresAtMs===30120)).toBe(true);
 expect(five.effects.layers.some(e=>e.elementId===101007410&&e.applied)).toBe(false);
 const earth=report=>report.effects.commonMarks.filter(e=>e.element==='earth');
 const gains=report=>earth(report).filter(e=>e.actionId==='peng-q'&&e.kind==='gain').map(e=>[e.timeMs,e.before,e.after]);
 expect(gains(r)).toEqual([[2620,0,1],[2860,1,2],[4360,2,3]]);
 expect(gains(five)).toEqual(gains(r).slice(0,2));
 const consumed=report=>earth(report).find(e=>e.actionId==='nono-q'&&e.kind==='consume');
 expect(consumed(r)).toMatchObject({before:4,count:3,after:1});
 expect(consumed(five)).toMatchObject({before:3,count:3,after:0});
 expect(earth(r)).toEqual(earth(noAttack));
 expect(pengPartyHp(r,'peng-q')).toEqual(pengPartyHp(noAttack,'peng-q'));
 expect(pengPartyDamage(r,'nono-q')).toBeGreaterThan(pengPartyDamage(noAttack,'nono-q'));
 expect(pengPartyHp(r,'nono-after')).toEqual(pengPartyHp(noAttack,'nono-after'));
 expect(r.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(noAttack.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
},90000);
it('requires the source cooldown after enhanced E instead of resetting it on dispel',async()=>{
 const c=setup(),a=await normal(c),time=a.end+20,first=[...a.actions,e('E1',time)],r=await full(c,first,'cooldown-prefix');
 const end=r.mainSkillLifecycles.find(l=>l.actionId==='E1').stoppedAtMs;
 const denied=await c.runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...c.options,actions:[...first,e('too-early-E',end+20)]}});
 expect(denied.ok).toBe(false);expect(denied.error).toMatch(/冷却|cooldown/i);
},120000);
it('uses the normal finisher unlock with P1 startup disabled',async()=>{
 const c=setup({passive:0}),a=await normal(c),r=await full(c,[...a.actions,e('E',a.end+20)],'p1-off');
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='E')).toMatchObject({controlId:10100712,formIndex:1});
},120000);
it.each([[0,101007226],[6,101007404]])('applies the owned first-passive property from the complete normal chain at grade %i',async(grade,elementId)=>{
 const c=setup({grade}),chain=await normal(c);
 const heavy=createCnPlanningActionDraft({catalog,id:'follow-H',characterId:101007,skillId:10100710,startMs:chain.end+20});
 const actions=[...chain.actions,heavy];
 const replay=async firstPassiveStartup=>{
  const r=await c.runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...c.options,actions,
    baseline:{...c.options.baseline,firstPassiveStartup}}});
  expect(r.ok,r.error).toBe(true);return r.report;
 };
 const on=await replay(1),off=await replay(0);
 const property=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&[101007226,101007404].includes(e.elementId)&&e.applied);
 const gains=property(on);expect(gains.length).toBeGreaterThan(0);expect(property(off)).toEqual([]);
 expect(gains.every(e=>e.elementId===elementId&&e.attributeId===21&&e.valueRaw===1600)).toBe(true);
 expect(gains.filter(e=>e.timeMs===gains[0].timeMs).map(e=>e.stackAfter)).toEqual([1,2]);
 expect(gains.some(e=>e.timeMs<heavy.startMs)).toBe(true);
 const hp=r=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage');
 expect(hp(on).filter(d=>d.timeMs<gains[0].timeMs)).toEqual(hp(off).filter(d=>d.timeMs<gains[0].timeMs));
 const total=r=>hp(r).reduce((n,d)=>n+d.delta,0);
 expect(total(on)).toBeGreaterThan(total(off));
 expect(on.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(off.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 expect(on.pendingDamageActions).toEqual([]);expect(off.pendingDamageActions).toEqual([]);
 writeFileSync(`work/cn-team-switch/peng-p1-grade-${grade}-causal-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
  actions,gains,actual:on.totals,withoutP1:off.totals},null,2)+'\n');
},150000);
it('retains the constant index through source field exit and consumes it on return',async()=>{
 const c=setup({team:true}),a=await normal(c),leave=a.end+20,back=leave+6000;
 const r=await full(c,[...a.actions,createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:101007,targetCharacterId:107002,startMs:leave}),
  createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:107002,targetCharacterId:101007,startMs:back}),e('returned-E',back+4000)],'switch');
 expect(r.playerSwitchExits.exits.find(x=>x.actorId==='actor-101007').entityLeft).toBe(true);
 expect(r.effects.skillIndices.some(i=>i.skillId===10100712&&i.operation==='source-field-exit-dispose')).toBe(false);
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='returned-E')).toMatchObject({controlId:10100712,formIndex:1});
},150000);
it('binds both E variants to the highest actual E level and restores a fresh Worker report',async()=>{
 const c=setup({grade:6,high:true}),a=await normal(c),time=a.end+20,actions=[...a.actions,e('E1',time),e('E0',time+24000)];
 const r=await full(c,actions,'highest',true);expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100712).map(l=>l.formIndex)).toEqual([1,0]);
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({...c.options,actions},source)),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract}),packets=adapter.packets.filter(p=>p.damage&&['E1','E0'].includes(p.actionId));
 expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10100712)).toBe(true);
 writeFileSync('work/cn-team-switch/peng-e-high-level-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,parentSkillId:10100712,level:12,
  packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity})),totals:r.totals},null,2)+'\n');
},180000);
