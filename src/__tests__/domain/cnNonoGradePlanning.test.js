import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import allySource from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:199003,skillId,startMs});
const options=actions=>({planning,teamSlots:[{characterId:199003}],baseline,actions});
const build=(actions,raw=source)=>applyCnBossReleaseScope(createCnCharacterPlanningInput(options(actions),raw));
const simulate=(actions,raw=source)=>{const input=build(actions,raw);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
const neutral=()=>{const raw=structuredClone(source);for(const row of [...raw.objects,...raw.gradeSource.objects])if(row.data.fields.elementConfigId===199003410){
 row.data.fields.formulaParams.fields.formulaParamValues[0]=0;row.data.fields.functionParams[0]=0;}return raw;};
async function sequence(){
 const actions=[action('nono-E',19900312,0)],input=build(actions),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 const preview=opts=>{const value=applyCnBossReleaseScope(createCnCharacterPlanningInput(opts,source));return core.previewTimeline(value).report;};
 const report=preview(options(actions)),startMs=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),
  skillId:19900301,cooldownReadiness:report.cooldownReadiness});
 const count=catalog.characters.find(hero=>hero.characterId===199003).normalChain.maxInputs;
 const normals=await planCnNormalChain({options:options(actions),request:{characterId:199003,startMs,ids:Array.from({length:count},(_,i)=>`nono-A-${i}`)},preview});
 actions.push(...normals.normalChainPlan.actions);
 const after=preview(options(actions)),qTime=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:after,current:true}),
  skillId:19900313,cooldownReadiness:after.cooldownReadiness});
 actions.push(action('nono-Q',19900313,qTime));return actions;
}
it('uses a real public E / whole-normal / Q axis and the actual earth overlimit after HP before granting chord-six attack',async()=>{
 const actions=await sequence(),actual=simulate(actions),control=simulate(actions,neutral());
 writeFileSync('work/cn-team-switch/nono-six-real-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
 expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
 const triggers=actual.effects.layers.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===199003409&&row.passed);
 expect(triggers.length).toBeGreaterThan(0);expect(triggers.every(row=>row.damageElementalType===3&&row.damageElementId===697)).toBe(true);
 expect(actual.totals.enemyHpDamage).toBeGreaterThan(control.totals.enemyHpDamage);
 expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
 const neutralHp=new Map(control.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>[row.hitKey,row.delta]));
 expect(actual.deltas.find(row=>row.hitKey===triggers[0].causedByHitKey&&row.trackKey==='enemyHpDamage')?.delta).toBe(neutralHp.get(triggers[0].causedByHitKey));
 expect(actual.wholeCharacterAccepted).toBe(false);
},120000);

const nonoId=199003,misaId=107002,nonoActor='actor-199003';
const chordAction=(id,skillId,startMs,chargeDurationMs)=>createCnPlanningActionDraft({
 catalog,id,characterId:Math.floor(skillId/100),skillId,startMs,...(chargeDurationMs==null?{}:{chargeDurationMs}),
 ...(skillId%100===1?{normalInputMode:'tap'}:{}),
});
const chordSwap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
function zeroNonoChord(...ids){
 const raw=structuredClone(source);
 for(const row of [...raw.objects,...raw.gradeSource.objects])if(ids.includes(row.data.fields.elementConfigId)){
  const f=row.data.fields;f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
 }
 return raw;
}
async function nonoChordAxis({actions,grade=4,raw=source,team=false,observationMs=27000,firstPassiveStartup=1}){
 const panel={...baseline,grade,firstPassiveStartup,maxHp:100000000,targetToughness:100000},options={planning,actions,observationMs,baseline:panel,
  teamSlots:[{characterId:nonoId},...(team?[{characterId:misaId}]:[])],
  ...(team?{baselinesByCharacter:{[misaId]:{...panel,grade:0,firstPassiveStartup:0}}}:{})};
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===nonoId?raw:misa});
 const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
 if(!timeline.ok)return timeline;
 return runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
}
function nonoChordReceipts(r){
 return {cooldowns:r.effects.cooldownModifications.filter(e=>e.elementId===199003407),
  property:r.effects.layers.filter(e=>e.elementId===199003413),ready:r.cooldownReadiness.find(e=>e.actorId===nonoActor&&e.inputSkillId===19900312),
  lives:r.mainSkillLifecycles.map(e=>({actionId:e.actionId,actorId:e.actorId,controlId:e.controlId,formIndex:e.formIndex,
    startedAtMs:e.startedAtMs,stoppedAtMs:e.stoppedAtMs})),
  charges:r.chargingInputs,switches:r.teamSwitches?.requests,exits:r.playerSwitchExits?.exits};
}
const saveNonoChord=(name,data)=>{if(process.env.PROMILIA_CAPTURE_NONO_CHORD==='1')
 writeFileSync(`work/cn-team-switch/nono-chord4-${name}.json`,JSON.stringify(data,null,2)+'\n');};
const chordHp=(r,id)=>r.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((n,e)=>n+e.delta,0);
const nonHp=r=>r.deltas.filter(e=>['enemyToughnessDamage','selfEnergyChange'].includes(e.trackKey)).map(e=>[e.trackKey,e.hitKey,e.timeMs,e.delta]);

const fullChargePartyAttack=r=>r.effects.layers.filter(e=>e.elementId===199003171&&e.kind==='native-property-layer-injection'&&e.applied);
const fullChargePartyBuff=r=>r.effects.layers.filter(e=>e.elementId===199003173);
const fullChargeProof=(name,value)=>{if(process.env.PROMILIA_CAPTURE_NONO_PARTY_ATTACK==='1')
 writeFileSync(`work/cn-team-switch/nono-full-charge-party-${name}.json`,JSON.stringify(value,null,2)+'\n');};

it('settles the actual Nono first-chord multiplier at all three inherited heavy levels without changing the party attack',async()=>{
 const releases=[[0,19900341,2],[900,19900342,3],[1600,19900343,4]],
   actions=[...releases.map(([hold],i)=>chordAction(`H${i}`,19900310,i*8000,hold)),
     chordSwap('leave',nonoId,misaId,24000),chordAction('ally-active',10700201,28000),chordAction('ally-expired',10700201,46000)],
   play=async(grade,raw)=>{
     const result=await nonoChordAxis({actions,grade,raw,team:true,observationMs:52000});
     expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);
     return result.report;
   };
 const actual=await play(1),neutral=structuredClone(source),owned=actual.planningAdapter.skillConfiguration.levels,
   rows=releases.map(([,skillId,count])=>{
     const skill=neutral.bundle.skills.find(s=>s.skillId===skillId),parent=skill.levelResolution.parentSkillId,level=owned[parent];
     expect(parent).toBe(19900301);
     const bindings=skill.effectiveDamageLevels.find(l=>l.effectiveLevel===level).bindings.filter(b=>
       b.overrideRows.some(r=>r.valueParam.split('|').includes('17#2000')));
     expect(bindings).toHaveLength(count);
     for(const b of bindings){expect(b.formulaParameters[16]).toBe(2000);b.formulaParameters[16]=0;}
     return {skillId,parent,level,leafIds:bindings.map(b=>b.elementId)};
   });
 const control=await play(1,neutral),below=await play(0),
   evidence=r=>({stages:releases.map(([,skillId],i)=>{
     const release=r.chargingInputs.find(e=>e.actionId===`H${i}`&&e.status==='source-release-resolved');
     expect(release).toMatchObject({targetSkillId:skillId,targetSkillIndex:0});
     const life=r.mainSkillLifecycles.find(e=>e.controlId===skillId&&e.startedAtMs===release.timeMs);
     expect(life).toBeTruthy();
     return {release,life,hits:r.deltas.filter(d=>d.actionId===life.actionId&&d.trackKey==='enemyHpDamage'&&d.delta>0)};
   }),ally:['ally-active','ally-expired'].map(id=>chordHp(r,id)),buff:fullChargePartyAttack(r),switches:r.teamSwitches.requests}),
   [a,z,l]=[actual,control,below].map(evidence);
 if(process.env.PROMILIA_CAPTURE_NONO_CHORD==='1')writeFileSync('work/cn-team-switch/nono-first-chord-three-stage-proof.json',
   JSON.stringify({actions,rows,variants:[a,z,l]},null,2)+'\n');
 const changed=new Set(),trace=hits=>hits.map(e=>[e.hitKey,e.timeMs,e.delta]);
 for(const [i,stage] of a.stages.entries()){
   const base=z.stages[i].hits;
   expect(base.map(e=>e.hitKey)).toEqual(stage.hits.map(e=>e.hitKey));
   expect(stage.hits.every((h,j)=>h.delta>=base[j].delta)).toBe(true);
   const increases=stage.hits.filter((h,j)=>h.delta>base[j].delta);
   expect(increases.length).toBeGreaterThan(0);
   for(const h of increases)changed.add(h.hitKey);
   expect(trace(base)).toEqual(trace(l.stages[i].hits));
 }
 expect(a.switches).toContainEqual(expect.objectContaining({id:'leave',accepted:true}));
 expect(a.buff.map(e=>e.targetEntityId)).toEqual([nonoActor,'actor-107002',nonoActor,'actor-107002']);
 expect(a.ally.every(v=>v>0)).toBe(true);expect(z.ally).toEqual(a.ally);expect(z.buff).toEqual(a.buff);
 const other=r=>r.deltas.filter(d=>d.trackKey!=='enemyHpDamage'||!changed.has(d.hitKey));
 expect(other(actual)).toEqual(other(control));
 expect(actual.effects.commonMarkHits).toEqual(control.effects.commonMarkHits);
},120000);

it('grants the actual first-passive full-charge attack to both local heroes before switching',async()=>{
 const actions=[chordAction('H',19900310,0,1600),chordSwap('leave',nonoId,misaId,6500),
  chordAction('ally-early',10700201,8000),chordAction('ally-late',10700201,32000)];
 const options={actions,grade:0,team:true,observationMs:39000};
 const result=await nonoChordAxis(options),zero=await nonoChordAxis({...options,raw:zeroNonoChord(199003171)});
 expect(result.ok,result.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const r=result.report,z=zero.report,properties=fullChargePartyAttack(r),buffs=fullChargePartyBuff(r);
 const hp=['ally-early','ally-late'].map(id=>[chordHp(r,id),chordHp(z,id)]);
 fullChargeProof('actual',{actions,properties,buffs,hp,switches:r.teamSwitches.requests,pending:r.pendingDamageActions});
 expect(r.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',targetSkillId:19900343,status:'source-release-resolved'}));
 expect(properties.map(e=>[e.timeMs,e.targetEntityId,e.valueRaw,e.actorId])).toEqual([
  [2920,nonoActor,800,nonoActor],[2920,'actor-107002',800,nonoActor],
  [3440,nonoActor,800,nonoActor],[3440,'actor-107002',800,nonoActor]]);
 const player=buffs.filter(e=>e.kind==='native-team-buff-application'&&!e.teamBuff.copiedToHero);
 expect(player).toHaveLength(2);expect(player.every(e=>e.admission.probability>1&&e.admission.admitted)).toBe(true);
 expect(buffs).toContainEqual(expect.objectContaining({kind:'native-team-buff-inherit-rejected',timeMs:6500,targetEntityId:'actor-107002',applied:false}));
 expect(buffs.filter(e=>e.kind==='native-inherited-owner-exit-clear').map(e=>e.targetEntityId)).toEqual([nonoActor]);
 expect(buffs.filter(e=>e.kind==='native-element-expiry').map(e=>[e.timeMs,e.targetEntityId])).toEqual([
  [27440,'actor-107002'],[27440,'cn-source-player:actor-199003']]);
 expect(hp).toEqual([[66,60],[60,60]]);expect(nonHp(r)).toEqual(nonHp(z));
 expect(r.pendingDamageActions).toEqual([]);
},120000);

it.each([[1600,0,19900343],[900,1,19900342]])('does not grant party attack for hold %i and P1 state %i',async(hold,firstPassiveStartup,release)=>{
 const result=await nonoChordAxis({actions:[chordAction('H',19900310,0,hold)],grade:0,team:true,firstPassiveStartup});
 expect(result.ok,result.error).toBe(true);
 expect(result.report.chargingInputs).toContainEqual(expect.objectContaining({actionId:'H',targetSkillId:release,status:'source-release-resolved'}));
 expect(fullChargePartyAttack(result.report)).toEqual([]);
},90000);

it('keeps return-to-marker timing separate on the Player and Hero copies in the fresh-clone reference',async()=>{
 const actions=[chordAction('H',19900310,0,1600),chordSwap('leave',nonoId,misaId,6500),
  chordAction('ally-early',10700201,8000),chordSwap('return',misaId,nonoId,11500),
  chordAction('nono-A',19900301,14000),chordSwap('leave-again',nonoId,misaId,18000),
  chordAction('ally-fresh-copy',10700201,28000),chordAction('ally-expired',10700201,36500)];
 const result=await nonoChordAxis({actions,grade:0,team:true,observationMs:43000});
 expect(result.ok,result.error).toBe(true);
 const r=result.report,buffs=fullChargePartyBuff(r),properties=fullChargePartyAttack(r),
  rebuilt=buffs.filter(e=>e.kind==='native-team-buff-application'&&e.teamBuff.inheritedFromTeamBuffId);
 fullChargeProof('return-reference',{actions,buffs,properties,hp:['ally-early','ally-fresh-copy','ally-expired'].map(id=>chordHp(r,id)),
  switches:r.teamSwitches.requests,pending:r.pendingDamageActions});
 expect(r.teamSwitches.requests.map(e=>[e.id,e.accepted])).toEqual([['leave',true],['return',true],['leave-again',true]]);
 expect(rebuilt.map(e=>[e.timeMs,e.targetEntityId,e.inheritType])).toEqual([
  [11500,'cn-source-player:actor-199003',undefined],[11500,nonoActor,0],[11500,'actor-107002',0]]);
 const original=buffs.find(e=>e.kind==='native-team-buff-application'&&e.targetEntityId==='actor-107002'&&e.teamBuff.id===rebuilt[0].teamBuff.inheritedFromTeamBuffId);
 expect(rebuilt[0].lifetime.expiresAtMs).toBe(original.lifetime.expiresAtMs);
 expect(rebuilt[0].lifetime.expiresAtMs).toBeLessThan(28000);
 expect(rebuilt[1].lifetime.expiresAtMs).toBe(rebuilt[2].lifetime.expiresAtMs);
 expect(rebuilt[2].lifetime.expiresAtMs).toBeGreaterThan(28000);
 expect(rebuilt[2].lifetime.expiresAtMs).toBeLessThan(36500);
 expect(buffs.filter(e=>e.kind==='native-source-element-inherited')).toEqual([
  expect.objectContaining({timeMs:11500,fromActorId:'actor-107002',targetEntityId:nonoActor,applied:true,
   policy:'source-fresh-inherit-copy-without-running-team-id-reference'})]);
 expect(buffs.filter(e=>e.kind==='native-inherited-owner-exit-clear').map(e=>e.targetEntityId)).toEqual([nonoActor]);
 expect(chordHp(r,'ally-fresh-copy')).toBeGreaterThan(chordHp(r,'ally-expired'));
 expect(r.pendingDamageActions).toEqual([]);
},120000);

it('checks the actual Nono fourth-chord value on all three release stages without boosting ordinary attacks',async()=>{
 const raw=zeroNonoChord(199003413);
 for(const [hold,skill] of [[0,19900341],[900,19900342],[1600,19900343]]){
  const actions=[chordAction('H',19900310,0,hold),chordAction('ordinary-A',19900301,9000)],
   actual=await nonoChordAxis({actions}),zero=await nonoChordAxis({actions,raw});
  expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
  const r=actual.report,z=zero.report,receipt=nonoChordReceipts(r),life=receipt.lives.find(e=>e.controlId===skill),
   effect=receipt.property.filter(e=>e.kind==='native-property-layer-injection'),
   hp={heavy:[chordHp(r,life.actionId),chordHp(z,life.actionId)],normal:[chordHp(r,'ordinary-A'),chordHp(z,'ordinary-A')]};
  saveNonoChord(`hold-${hold}`,{actions,receipt,hp});
  expect(receipt.charges).toContainEqual(expect.objectContaining({actionId:'H',targetSkillId:skill,targetSkillIndex:0,status:'source-release-resolved'}));
  expect(effect).toEqual([expect.objectContaining({actorId:nonoActor,valueRaw:1500,attributeId:21,
    timeMs:life.startedAtMs,lifetime:expect.objectContaining({sourceDurationMs:15000})})]);
  expect(effect[0].targetEntityId??effect[0].actorId).toBe(nonoActor);
  expect(receipt.cooldowns).toEqual(hold===1600?[expect.objectContaining({actorId:nonoActor,slot:3,value:-1,timeMs:life.startedAtMs})]:[]);
  expect(hp.heavy[0]).toBeGreaterThan(hp.heavy[1]);expect(hp.heavy[1]).toBeGreaterThan(0);
  expect(hp.normal[0]).toBe(hp.normal[1]);expect(hp.normal[0]).toBeGreaterThan(0);
  expect(nonHp(r)).toEqual(nonHp(z));expect(r.pendingDamageActions).toEqual([]);
 }
},120000);

it('keeps the Nono fourth-chord grants absent below the threshold or if the held heavy never releases',async()=>{
 const full=[chordAction('H',19900310,0,1600)],cancel=[...full,chordSwap('leave-before-release',nonoId,misaId,1000),
  chordAction('partner-A',10700201,8000)];
 for(const [name,grade,actions,team]of [['three',3,full,false],['cancelled',4,cancel,true]]){
  const result=await nonoChordAxis({actions,grade,team});expect(result.ok,result.error).toBe(true);
  const r=result.report,receipt=nonoChordReceipts(r);
  saveNonoChord(name,{actions,receipt});
  expect(receipt.charges).toContainEqual(expect.objectContaining({actionId:'H',
    status:name==='three'?'source-release-resolved':'cancelled-before-release'}));
  expect(receipt.cooldowns).toEqual([]);expect(receipt.property.filter(e=>e.applied)).toEqual([]);
  expect(receipt.lives.some(l=>[19900341,19900342,19900343].includes(l.controlId))).toBe(name==='three');
  expect(r.pendingDamageActions).toEqual([]);
 }
},60000);

it('applies the real E-into-ordinary-key heavy cooldown and spends it after Nono actually returns',async()=>{
 const actions=[chordAction('first-E',19900312,0),chordAction('heavy-from-A',19900301,2360),
  chordSwap('out',nonoId,misaId,6500),chordAction('partner-A',10700201,7200),chordSwap('back',misaId,nonoId,9500)],
  raw=zeroNonoChord(199003407),actual=await nonoChordAxis({actions,team:true}),zero=await nonoChordAxis({actions,team:true,raw});
 if(!actual.ok||!zero.ok)saveNonoChord('return-probe-rejected',{actions,error:actual.error,neutral:zero.error});
 expect(actual.ok,actual.error).toBe(true);expect(zero.ok,zero.error).toBe(true);
 const a=nonoChordReceipts(actual.report),z=nonoChordReceipts(zero.report),when=a.ready.nextReadyAtMs;
 saveNonoChord('return-probe',{actions,actual:a,zero:z,when});
 expect(a.lives.find(e=>e.actionId==='heavy-from-A')).toMatchObject({controlId:19900343,formIndex:1});
 expect(a.cooldowns).toEqual([expect.objectContaining({actorId:nonoActor,sourceActorId:nonoActor,slot:3,
  value:-1,timeMs:2360,actionId:'heavy-from-A'})]);
 expect(a.property.filter(e=>e.kind==='native-property-layer-injection')).toEqual([expect.objectContaining({actorId:nonoActor,
  valueRaw:1500,applied:true,actionId:'heavy-from-A'})]);
 expect(a.property.filter(e=>e.applied).every(e=>(e.targetEntityId??e.actorId)===nonoActor)).toBe(true);
 expect(a.switches.every(e=>e.accepted)).toBe(true);
 expect(z.ready.nextReadyAtMs-when).toBe(1000);
 const finish=[...actions,chordAction('earlier-E',19900312,when)],
  cast=await nonoChordAxis({actions:finish,team:true}),rejected=await nonoChordAxis({actions:finish,team:true,raw});
 saveNonoChord('return-edge',{actions:finish,when,zeroReady:z.ready.nextReadyAtMs,error:rejected.error,
  hp:cast.ok?chordHp(cast.report,'earlier-E'):null});
 expect(cast.ok,cast.error).toBe(true);expect(rejected.ok).toBe(false);expect(rejected.error).toMatch(/冷却|cooldown/i);
 expect(chordHp(cast.report,'earlier-E')).toBeGreaterThan(0);expect(cast.report.pendingDamageActions).toEqual([]);
},120000);

it('grants the real zero-grade teammate attack after Nono triggers an earth overlimit, retaining the original caster',async()=>{
 const actions=await sequence();actions.push(createCnPlanningSwitchDraft({catalog,id:'nono-to-ally',actorCharacterId:199003,targetCharacterId:101008,startMs:20000}));
 const make=raw=>applyCnBossReleaseScope(createCnTeamPlanningInput({...options(actions),teamSlots:[{characterId:199003},{characterId:101008}],
  baselinesByCharacter:{199003:baseline,101008:{...baseline,grade:0}}},[raw,allySource]));
 const before=make(source),preview=createCanonicalHeadlessCombatCore({gameData:before.gameData}).previewTimeline(before).report;
 const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:preview,current:true}),
  skillId:10100810,cooldownReadiness:preview.cooldownReadiness});
 actions.push(createCnPlanningActionDraft({catalog,id:'ally-heavy',characterId:101008,skillId:10100810,startMs}));
 const run=raw=>{const input=make(raw);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
 const actual=run(source),control=run(neutral());
 writeFileSync('work/cn-team-switch/nono-team-real-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'nono-to-ally',accepted:true}));
 const applications=actual.effects.layers.filter(row=>row.elementId===199003410&&row.kind==='native-property-layer-injection');
 expect(applications.map(row=>row.targetEntityId)).toEqual(['actor-199003','actor-101008']);
 expect(applications.every(row=>row.actorId==='actor-199003'&&row.selfEntityId==='actor-199003'&&row.admission.probability===1&&row.admission.admitted)).toBe(true);
 const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actorId==='actor-101008').reduce((sum,row)=>sum+row.delta,0);
 expect(hp(actual)).toBeGreaterThan(hp(control));
 expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
},120000);

it('ends the real after-HP attack gain after its 24-second source lifetime',()=>{
 const actions=[action('E-early',19900312,0)],input=build(actions),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 const append=(id,skillId)=>{const value=build(actions),report=core.previewTimeline(value).report;
  const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId,cooldownReadiness:report.cooldownReadiness});
  actions.push(action(id,skillId,startMs));};
 append('Q-early',19900313);append('A-active',19900301);
 actions.push(action('A-expired',19900301,32000));
 const actual=simulate(actions),control=simulate(actions,neutral());
 writeFileSync('work/cn-team-switch/nono-expiry-real-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
 const applied=actual.effects.layers.find(row=>row.elementId===199003410&&row.kind==='native-property-layer-injection');
 expect(applied?.lifetime.expiresAtMs).toBeLessThan(32000);
 expect(actual.effects.layers.filter(row=>row.elementId===199003410&&row.kind==='native-element-expiry')).toEqual([
  expect.objectContaining({timeMs:applied.lifetime.expiresAtMs,recordPolicy:'source-effect-runtime-expired-projection',applied:true})]);
 const hp=(report,id)=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId===id).reduce((sum,row)=>sum+row.delta,0);
 expect(hp(actual,'A-active')).toBeGreaterThan(hp(control,'A-active'));expect(hp(actual,'A-expired')).toBe(hp(control,'A-expired'));
},120000);
