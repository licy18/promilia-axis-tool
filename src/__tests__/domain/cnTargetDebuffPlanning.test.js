import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import moyin from '../../data/generated/cn-character-sources/cnCharacterSource_109001.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100,targetDefense:1000,maxHp:1000000};
const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const options=(characterId,actions,grade=0)=>({planning,teamSlots:[{characterId}],baseline:{...baseline,grade},actions,observationMs:65000});
const neutral=(source,elementId)=>{const raw=structuredClone(source);for(const object of [...raw.objects,...raw.gradeSource.objects])if(object.data.fields.elementConfigId===elementId){
  object.data.fields.formulaParams.fields.formulaParamValues[0]=0;object.data.fields.functionParams[0]=0;}return raw;};
const run=(source,opts)=>{const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(opts,source));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
const hp=(report,id)=>report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&(!id||delta.actionId===id)).reduce((sum,delta)=>sum+delta.delta,0);

it('applies the real Luluka water defense reduction on a public heavy and restores later damage after expiry',()=>{
  const actions=[action('water-H',108002,10800210,0),action('A-active',108002,10800201,8000),action('A-expired',108002,10800201,40000)];
  const opts=options(108002,actions),actual=run(luluka,opts),control=run(neutral(luluka,108002235),opts);
  writeFileSync('work/cn-team-switch/target-buff-luluka-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
  const properties=actual.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===108002235);
  expect(properties).toHaveLength(4);expect(properties.every(row=>row.after===1)).toBe(true);
  expect(hp(actual,'water-H')).toBeGreaterThan(hp(control,'water-H'));expect(hp(actual,'A-active')).toBeGreaterThan(hp(control,'A-active'));
  expect(hp(actual,'A-expired')).toBe(hp(control,'A-expired'));
  expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
  expect(actual.wholeCharacterAccepted).toBe(false);
},120000);

it('executes Misa chord-one thorn defense stacks, caps at two and keeps the capped refresh for its full lifetime',()=>{
  const actions=[0,8000,16000].map((time,index)=>action(`thorn-${index}`,107002,10700210,time));actions.push(action('A-expired',107002,10700201,50000));
  const opts=options(107002,actions,1),actual=run(misa,opts),control=run(neutral(misa,107002297),opts);
  writeFileSync('work/cn-team-switch/target-buff-misa-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
  const props=actual.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===107002297);
  expect(props.map(row=>row.after)).toEqual([1,2,2]);
  const neutralHp=new Map(control.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>[row.hitKey,row.delta]));
  const triggering=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='thorn-0'&&row.timeMs<=props[0].timeMs);
  expect(triggering).toHaveLength(3);expect(triggering.every(row=>row.delta===neutralHp.get(row.hitKey))).toBe(true);
  expect(actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='thorn-0'&&row.timeMs>props[0].timeMs)
    .every(row=>row.delta>neutralHp.get(row.hitKey))).toBe(true);
  expect(hp(actual)).toBeGreaterThan(hp(control));expect(hp(actual,'A-expired')).toBe(hp(control,'A-expired'));
  expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
},120000);

it('retains Luluka target reduction after switching and benefits the actual zero-grade teammate',()=>{
  const actions=[action('water-H',108002,10800210,0),createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:108002,targetCharacterId:101008,startMs:6000}),
    action('ally-H',101008,10100810,12000)];
  const opts={...options(108002,actions),teamSlots:[{characterId:108002},{characterId:101008}],baselinesByCharacter:{108002:baseline,101008:baseline}};
  const simulate=source=>{const input=applyCnBossReleaseScope(createCnTeamPlanningInput(opts,[source,pepe]));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
  const actual=simulate(luluka),control=simulate(neutral(luluka,108002235));
  writeFileSync('work/cn-team-switch/target-buff-party-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-pepe',accepted:true}));
  expect(hp(actual,'ally-H')).toBeGreaterThan(hp(control,'ally-H'));expect(actual.mainSkillLifecycles).toEqual(control.mainSkillLifecycles);
},120000);

it('applies Miti chord-two lightning vulnerability from the real exit bullet only for its lifetime',()=>{
  const owner=108003,lightning=109001,wind=107002,elementId=108003171,
    swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs}),
    actions=[action('miti-A',owner,10800301,0),swap('to-moyin',owner,lightning,6000),action('lightning-active',lightning,10900112,10000),
      swap('to-misa',lightning,wind,16000),action('wind-active',wind,10700212,20000),
      swap('moyin-return',wind,lightning,36000),action('lightning-expired',lightning,10900112,40000)];
  const base={...baseline,ordinaryCritical:0,maxHp:10000000,targetToughness:100000},
    simulate=(grade,source=miti)=>{
      const opts={planning,observationMs:48000,teamSlots:[owner,lightning,wind].map(characterId=>({characterId})),baseline:base,actions,
        baselinesByCharacter:{[owner]:{...base,grade},[lightning]:{...base,firstPassiveStartup:0},[wind]:{...base,firstPassiveStartup:0}}};
      const input=applyCnBossReleaseScope(createCnTeamPlanningInput(opts,[source,moyin,misa]));
      return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
    };
  const zero=neutral(miti,elementId);
  for(const o of zero.bulletGraph.elementSources)if(o.data.fields.elementConfigId===elementId){
    o.data.fields.formulaParams.fields.formulaParamValues[0]=o.data.fields.functionParams[0]=0;
  }
  const actual=simulate(2),low=simulate(1),control=simulate(2,zero),ids=['lightning-active','wind-active','lightning-expired'],
    entries=r=>r.effects.targetElements.filter(e=>e.elementId===elementId),
    applications=r=>entries(r).filter(e=>e.kind==='target-property-apply'),
    release=actual.teamSwitches.releases.find(e=>e.switchActionId==='to-moyin'&&e.triggerPhase==='on-exit'),
    births=r=>r.bulletSpawns.filter(e=>e.actionId===release?.actionId&&[10800322,10800323,10800324].includes(e.bulletId));
  if(process.env.PROMILIA_CAPTURE_MITI_TEAM_CHARGE==='1')writeFileSync('work/cn-team-switch/miti-chord2-exit-vulnerability-proof.json',JSON.stringify({
    actions,release,ids,exits:actual.playerSwitchExits.exits,variants:[actual,low,control].map(r=>({births:births(r),properties:entries(r),hp:ids.map(id=>hp(r,id)),pending:r.pendingDamageActions,
      unhandled:r.unhandled.targetEffects.filter(e=>e.elementId===elementId)})),
  },null,2)+'\n');
  expect(actual.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  expect(release).toMatchObject({skillId:10800322,actorId:'actor-108003',triggered:true});
  expect(births(actual).some(e=>e.bulletId===10800324)).toBe(true);
  expect(births(low).some(e=>e.bulletId===10800324)).toBe(false);
  expect(applications(low)).toEqual([]);
  const applied=applications(actual),expiry=entries(actual).find(e=>e.reason==='source-lifetime');
  expect(applied.length).toBeGreaterThan(1);
  expect(applied[0].before).toBe(0);
  for(const [index,event] of applied.entries()){
    expect(event).toMatchObject({actorId:'actor-108003',actionId:release.actionId,attributeId:68,valueRaw:-800,before:index===0?0:1,after:1,
      lifetime:{sourceDurationMs:24000}});
    if(index>0)expect(event.timeMs).toBeGreaterThan(applied[index-1].timeMs);
  }
  expect(entries(actual).filter(e=>e.reason==='cover-replaced').map(e=>e.timeMs)).toEqual(applied.slice(1).map(e=>e.timeMs));
  expect(applications(control).map(e=>[e.timeMs,e.valueRaw])).toEqual(applied.map(e=>[e.timeMs,0]));
  expect(expiry?.timeMs).toBe(applied.at(-1).lifetime.expiresAtMs);
  const hits=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage');
  for(const id of ids){
    const damage=hits(actual,id);expect(damage.length).toBeGreaterThan(0);
    expect(damage.every(d=>d.timeMs>applied[0].timeMs&&(d.timeMs>=expiry.timeMs)===(id==='lightning-expired'))).toBe(true);
    expect(damage.map(d=>d.hitKey)).toEqual(hits(control,id).map(d=>d.hitKey));
  }
  expect(hp(actual,'lightning-active')).toBeGreaterThan(hp(control,'lightning-active'));
  for(const id of ids.slice(1))expect(hp(actual,id)).toBe(hp(control,id));
  for(const r of [actual,low,control]){
    expect(r.pendingDamageActions).toEqual([]);
    expect(r.unhandled.targetEffects.filter(e=>e.elementId===elementId)).toEqual([]);
  }
  expect(actual.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(control.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
},120000);
